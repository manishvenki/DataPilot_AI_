import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { authenticate, AuthRequest } from '../middleware/auth.js';
import { createDatasetUploadMiddleware } from '../middleware/upload.js';
import { createAiRateLimiter } from '../middleware/rateLimiter.js';
import { Dataset } from '../models/Dataset.js';
import { DatasetVersion } from '../models/DatasetVersion.js';
import { DatasetSchema, IColumnDefinition } from '../models/DatasetSchema.js';
import { DatasetRecord } from '../models/DatasetRecord.js';
import { GenerationJob } from '../models/GenerationJob.js';
import { Report } from '../models/Report.js';
import { AuditLog } from '../models/AuditLog.js';
import { parseColumnListText, parseUploadedFile } from '../services/parserService.js';
import { inferSchemaFromParsedData } from '../services/schemaService.js';
import {
  executeBatchedGeneration,
  extractSafePatternsFromExistingRecords,
  generateDeterministicSyntheticRows,
  requestJobCancellation,
  validateRecordAgainstSchema,
} from '../services/generatorService.js';
import { exportRecordsToCsv, exportRecordsToXlsx } from '../services/exportService.js';

const router = Router();
const upload = createDatasetUploadMiddleware();

router.use(authenticate);

// Step 1 of Workflow A: Analyze pasted column names OR uploaded empty template CSV/XLSX
router.post('/analyze-columns', upload.single('file'), async (req: AuthRequest, res, next) => {
  try {
    let parsed;
    if (req.file) {
      parsed = parseUploadedFile(req.file.buffer, req.file.originalname);
    } else if (typeof req.body?.columnsText === 'string' && req.body.columnsText.trim()) {
      parsed = parseColumnListText(req.body.columnsText);
    } else {
      res.status(400).json({ error: 'Provide either a template file or a list of column names.' });
      return;
    }

    if (parsed.columns.length === 0) {
      res.status(400).json({ error: 'No valid columns detected.' });
      return;
    }

    const { schemaColumns, detectedRelationships } = inferSchemaFromParsedData(parsed.columns, parsed.rows);
    res.json({
      fileName: req.file?.originalname || 'column_template.csv',
      totalColumns: schemaColumns.length,
      ignoredColumns: parsed.ignoredColumns,
      columns: schemaColumns,
      detectedRelationships,
    });
  } catch (err) {
    next(err);
  }
});

// Workflow A: Column-only synthetic data generation
router.post('/column-only', createAiRateLimiter(), async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      columns: z.array(z.any()).min(1, 'At least one column is required'),
      count: z.coerce.number().int().min(1).max(500).default(25),
      mode: z.enum(['realistic', 'diverse', 'stress_test', 'balanced']).default('realistic'),
      dateRange: z.object({ start: z.string().optional(), end: z.string().optional() }).optional(),
      missingValuePolicy: z.enum(['none', 'low', 'realistic']).default('none'),
    });
    const body = schema.parse(req.body);
    const columns = body.columns as IColumnDefinition[];
    const ownerId = new Types.ObjectId(req.user!.id);

    const job = await GenerationJob.create({
      ownerId,
      workflow: 'column_only',
      status: 'queued',
      requestedCount: body.count,
      config: { mode: body.mode, dateRange: body.dateRange, missingValuePolicy: body.missingValuePolicy },
      columnsSnapshot: columns,
    });

    const result = await executeBatchedGeneration(String(job._id), columns, {
      count: body.count,
      mode: body.mode,
      dateRange: body.dateRange,
      missingValuePolicy: body.missingValuePolicy,
    });

    await AuditLog.create({
      ownerId,
      action: 'synthetic_data_generated_column_only',
      resourceType: 'generation',
      resourceId: String(job._id),
      details: {
        requestedCount: body.count,
        generatedCount: result.records.length,
        validCount: result.validCount,
        columnsCount: columns.length,
        aiProvider: result.aiProvider,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      jobId: String(job._id),
      status: result.status,
      requestedCount: body.count,
      generatedCount: result.records.length,
      validCount: result.validCount,
      invalidCount: result.invalidCount,
      aiProvider: result.aiProvider,
      columns,
      records: result.records,
    });
  } catch (err) {
    next(err);
  }
});

// Workflow B: Generate additional synthetic records from an existing dataset (strictly no real PII copied!)
router.post('/from-existing', createAiRateLimiter(), async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      datasetId: z.string().min(1),
      versionId: z.string().optional(),
      count: z.coerce.number().int().min(1).max(500).default(25),
      mode: z.enum(['realistic', 'diverse', 'stress_test', 'balanced']).default('realistic'),
      dateRange: z.object({ start: z.string().optional(), end: z.string().optional() }).optional(),
      missingValuePolicy: z.enum(['none', 'low', 'realistic']).default('none'),
      categoryOverrides: z.record(z.array(z.string())).optional(),
    });
    const body = schema.parse(req.body);
    const ownerId = new Types.ObjectId(req.user!.id);

    const dataset = await Dataset.findOne({ _id: body.datasetId, ownerId });
    if (!dataset) {
      res.status(404).json({ error: 'Source dataset not found.' });
      return;
    }

    const versionId = body.versionId || String(dataset.activeVersionId);
    const schemaDoc = await DatasetSchema.findOne({ datasetId: dataset._id, versionId: new Types.ObjectId(versionId) })
      .sort({ createdAt: -1 })
      .lean();
    if (!schemaDoc || schemaDoc.columns.length === 0) {
      res.status(400).json({ error: 'Source dataset schema not found.' });
      return;
    }

    const existingRecords = await DatasetRecord.find({ datasetId: dataset._id, versionId: new Types.ObjectId(versionId) })
      .limit(500)
      .select('data')
      .lean();

    // Extract ONLY non-PII categorical & numeric patterns
    const safePatterns = extractSafePatternsFromExistingRecords(
      schemaDoc.columns,
      existingRecords.map((r) => ({ data: r.data as Record<string, unknown> }))
    );

    const mergedCategories = { ...safePatterns.categoryDistribution, ...(body.categoryOverrides || {}) };

    const job = await GenerationJob.create({
      ownerId,
      datasetId: dataset._id,
      workflow: 'existing_data',
      status: 'queued',
      requestedCount: body.count,
      config: {
        mode: body.mode,
        dateRange: body.dateRange,
        missingValuePolicy: body.missingValuePolicy,
        piiStripped: true,
      },
      columnsSnapshot: schemaDoc.columns,
    });

    const result = await executeBatchedGeneration(String(job._id), schemaDoc.columns, {
      count: body.count,
      mode: body.mode,
      dateRange: body.dateRange,
      missingValuePolicy: body.missingValuePolicy,
      categoryDistribution: mergedCategories,
      numericRanges: safePatterns.numericRanges,
    });

    await AuditLog.create({
      ownerId,
      action: 'synthetic_data_generated_from_existing',
      resourceType: 'generation',
      resourceId: String(job._id),
      details: {
        datasetId: String(dataset._id),
        datasetName: dataset.name,
        generatedCount: result.records.length,
        aiProvider: result.aiProvider,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      jobId: String(job._id),
      datasetId: String(dataset._id),
      status: result.status,
      requestedCount: body.count,
      generatedCount: result.records.length,
      validCount: result.validCount,
      invalidCount: result.invalidCount,
      aiProvider: result.aiProvider,
      columns: schemaDoc.columns,
      records: result.records,
    });
  } catch (err) {
    next(err);
  }
});

// Get job status
router.get('/jobs/:jobId', async (req: AuthRequest, res, next) => {
  try {
    const job = await GenerationJob.findOne({ _id: req.params.jobId, ownerId: req.user!.id }).lean();
    if (!job) {
      res.status(404).json({ error: 'Generation job not found.' });
      return;
    }
    res.json({ job });
  } catch (err) {
    next(err);
  }
});

// Cancel running generation job (persisted in MongoDB so cancellation works across serverless instances)
router.post('/jobs/:jobId/cancel', async (req: AuthRequest, res, next) => {
  try {
    const job = await GenerationJob.findOne({ _id: req.params.jobId, ownerId: req.user!.id });
    if (!job) {
      res.status(404).json({ error: 'Generation job not found.' });
      return;
    }
    requestJobCancellation(String(job._id));
    if (job.status === 'queued' || job.status === 'running') {
      job.status = 'cancelled';
      await job.save();
    }
    res.json({ cancelling: true, jobId: String(job._id) });
  } catch (err) {
    next(err);
  }
});

// Regenerate invalid records in a job
router.post('/jobs/:jobId/regenerate-invalid', async (req: AuthRequest, res, next) => {
  try {
    const job = await GenerationJob.findOne({ _id: req.params.jobId, ownerId: req.user!.id });
    if (!job) {
      res.status(404).json({ error: 'Generation job not found.' });
      return;
    }

    const columns = job.columnsSnapshot as unknown as IColumnDefinition[];
    const currentRecords = (req.body.records || job.generatedRecordsPreview || []) as Array<{
      tempId: string;
      data: Record<string, unknown>;
      validationStatus: 'valid' | 'invalid';
      validationErrors: string[];
    }>;

    const invalidIndices = currentRecords
      .map((r, idx) => (r.validationStatus === 'invalid' ? idx : -1))
      .filter((idx) => idx >= 0);

    if (invalidIndices.length === 0) {
      res.json({ records: currentRecords, regeneratedCount: 0 });
      return;
    }

    const replacements = generateDeterministicSyntheticRows(
      columns,
      invalidIndices.length,
      { count: invalidIndices.length },
      Math.floor(Math.random() * 10000)
    );

    const updated = [...currentRecords];
    invalidIndices.forEach((rowIdx, i) => {
      const { sanitized, valid, errors } = validateRecordAgainstSchema(columns, replacements[i], false);
      updated[rowIdx] = {
        tempId: updated[rowIdx].tempId,
        data: sanitized,
        validationStatus: valid ? 'valid' : 'invalid',
        validationErrors: errors,
      };
    });

    job.generatedRecordsPreview = updated;
    job.validCount = updated.filter((r) => r.validationStatus === 'valid').length;
    job.invalidCount = updated.length - job.validCount;
    await job.save();

    res.json({
      records: updated,
      regeneratedCount: invalidIndices.length,
      validCount: job.validCount,
      invalidCount: job.invalidCount,
    });
  } catch (err) {
    next(err);
  }
});

// Save generated records to MongoDB Atlas (as a new Dataset OR as a new DatasetVersion on an existing dataset)
router.post('/jobs/:jobId/save', async (req: AuthRequest, res, next) => {
  try {
    const bodySchema = z.object({
      datasetName: z.string().min(1).max(160).optional(),
      targetDatasetId: z.string().optional(),
      appendToExisting: z.boolean().default(false),
      records: z.array(z.record(z.unknown())).min(1),
      columns: z.array(z.any()).optional(),
    });
    const body = bodySchema.parse(req.body);
    const ownerId = new Types.ObjectId(req.user!.id);

    const job = await GenerationJob.findOne({ _id: req.params.jobId, ownerId });
    if (!job) {
      res.status(404).json({ error: 'Generation job not found.' });
      return;
    }

    const columns = (body.columns && body.columns.length > 0 ? body.columns : job.columnsSnapshot) as IColumnDefinition[];

    // Case 1: Save as a new version of an existing dataset
    const existingDatasetId = body.targetDatasetId || (job.datasetId ? String(job.datasetId) : undefined);
    if (existingDatasetId) {
      const dataset = await Dataset.findOne({ _id: existingDatasetId, ownerId });
      if (!dataset) {
        res.status(404).json({ error: 'Target dataset not found.' });
        return;
      }

      const nextVersionNum = dataset.versionCount + 1;
      const baseRecords = body.appendToExisting
        ? await DatasetRecord.find({ datasetId: dataset._id, versionId: dataset.activeVersionId })
            .sort({ rowIndex: 1 })
            .lean()
        : [];

      const newVersion = await DatasetVersion.create({
        datasetId: dataset._id,
        ownerId,
        versionNumber: nextVersionNum,
        label: body.appendToExisting
          ? `v${nextVersionNum} — Augmented (+${body.records.length} synthetic)`
          : `v${nextVersionNum} — Synthetic Only (${body.records.length} rows)`,
        sourceType: body.appendToExisting ? 'augmented' : 'synthetic',
        parentVersionId: dataset.activeVersionId,
        recordCount: baseRecords.length + body.records.length,
        originalRecordCount: baseRecords.filter((r) => r.recordSource === 'original').length,
        syntheticRecordCount:
          baseRecords.filter((r) => r.recordSource === 'synthetic').length + body.records.length,
        manualRecordCount: baseRecords.filter((r) => r.recordSource === 'manual').length,
        notes: `Saved from synthetic generation job ${job._id}`,
      });

      const newSchema = await DatasetSchema.create({
        datasetId: dataset._id,
        versionId: newVersion._id,
        ownerId,
        columns,
        ignoredColumns: [],
        headerRowIndices: [0],
        detectedRelationships: [],
      });

      newVersion.schemaId = newSchema._id as Types.ObjectId;
      await newVersion.save();

      const allDocs = [
        ...baseRecords.map((r, idx) => ({
          datasetId: dataset._id,
          versionId: newVersion._id,
          ownerId,
          rowIndex: idx,
          data: r.data,
          recordSource: r.recordSource,
          isSynthetic: r.isSynthetic,
          validationStatus: r.validationStatus,
          validationErrors: r.validationErrors,
          searchText: r.searchText,
        })),
        ...body.records.map((rec, idx) => {
          const { sanitized, valid, errors } = validateRecordAgainstSchema(columns, rec, false);
          return {
            datasetId: dataset._id,
            versionId: newVersion._id,
            ownerId,
            rowIndex: baseRecords.length + idx,
            data: sanitized,
            recordSource: 'synthetic' as const,
            isSynthetic: true,
            generationJobId: job._id,
            validationStatus: valid ? ('valid' as const) : ('warning' as const),
            validationErrors: errors,
            searchText: Object.values(sanitized).filter(Boolean).map(String).join(' ').slice(0, 1200),
          };
        }),
      ];

      for (let i = 0; i < allDocs.length; i += 500) {
        await DatasetRecord.insertMany(allDocs.slice(i, i + 500), { ordered: false });
      }

      dataset.versionCount = nextVersionNum;
      dataset.activeVersionId = newVersion._id as Types.ObjectId;
      dataset.totalRecords = newVersion.recordCount;
      await dataset.save();

      job.targetVersionId = newVersion._id as Types.ObjectId;
      await job.save();

      res.status(201).json({ dataset, version: newVersion, schema: newSchema });
      return;
    }

    // Case 2: Save as a brand new synthetic Dataset
    const name = body.datasetName?.trim() || `Synthetic Dataset (${new Date().toISOString().slice(0, 10)})`;
    const dataset = await Dataset.create({
      ownerId,
      name,
      description: `AI-generated synthetic dataset (${body.records.length} records, ${columns.length} columns)`,
      sourceType: 'synthetic',
      fileFormat: 'template',
      versionCount: 1,
      totalColumns: columns.length,
      totalRecords: body.records.length,
      tags: ['synthetic'],
    });

    const version = await DatasetVersion.create({
      datasetId: dataset._id,
      ownerId,
      versionNumber: 1,
      label: `v1 — Synthetic Generation (${body.records.length} rows)`,
      sourceType: 'synthetic',
      recordCount: body.records.length,
      originalRecordCount: 0,
      syntheticRecordCount: body.records.length,
      manualRecordCount: 0,
      notes: `Generated via MAYA Workflow A (Job ${job._id})`,
    });

    const schemaDoc = await DatasetSchema.create({
      datasetId: dataset._id,
      versionId: version._id,
      ownerId,
      columns,
      ignoredColumns: [],
      headerRowIndices: [0],
      detectedRelationships: [],
    });

    version.schemaId = schemaDoc._id as Types.ObjectId;
    await version.save();
    dataset.activeVersionId = version._id as Types.ObjectId;
    await dataset.save();

    const docs = body.records.map((rec, idx) => {
      const { sanitized, valid, errors } = validateRecordAgainstSchema(columns, rec, false);
      return {
        datasetId: dataset._id,
        versionId: version._id,
        ownerId,
        rowIndex: idx,
        data: sanitized,
        recordSource: 'synthetic' as const,
        isSynthetic: true,
        generationJobId: job._id,
        validationStatus: valid ? ('valid' as const) : ('warning' as const),
        validationErrors: errors,
        searchText: Object.values(sanitized).filter(Boolean).map(String).join(' ').slice(0, 1200),
      };
    });

    for (let i = 0; i < docs.length; i += 500) {
      await DatasetRecord.insertMany(docs.slice(i, i + 500), { ordered: false });
    }

    job.datasetId = dataset._id as Types.ObjectId;
    job.targetVersionId = version._id as Types.ObjectId;
    await job.save();

    await AuditLog.create({
      ownerId,
      action: 'synthetic_dataset_saved',
      resourceType: 'dataset',
      resourceId: String(dataset._id),
      details: { name: dataset.name, recordCount: body.records.length },
      ipAddress: req.ip,
    });

    res.status(201).json({ dataset, version, schema: schemaDoc });
  } catch (err) {
    next(err);
  }
});

// Export generated preview directly to CSV or XLSX
router.post('/export-preview', async (req: AuthRequest, res, next) => {
  try {
    const columns = (req.body.columns || []) as IColumnDefinition[];
    const records = (req.body.records || []) as Array<Record<string, unknown>>;
    const format = (req.body.format || 'csv') as 'csv' | 'xlsx';
    const fileName = String(req.body.fileName || 'maya_synthetic_dataset').replace(/[^a-zA-Z0-9_-]+/g, '_');

    await Report.create({
      ownerId: new Types.ObjectId(req.user!.id),
      title: `${fileName} (${format.toUpperCase()})`,
      reportType: 'dataset_export',
      format,
      language: 'en',
      content: `Downloaded ${records.length} synthetic records (${columns.length} columns).`,
      metadata: { rowCount: records.length, columnCount: columns.length, synthetic: true },
    });

    if (format === 'xlsx') {
      const buf = exportRecordsToXlsx(columns, records, fileName);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}.xlsx"`);
      res.send(buf);
      return;
    }

    const csv = exportRecordsToCsv(columns, records);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

export default router;
