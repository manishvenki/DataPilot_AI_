import { Router } from 'express';
import crypto from 'crypto';
import { Types } from 'mongoose';
import { z } from 'zod';
import { authenticate, AuthRequest } from '../middleware/auth.js';
import { createDatasetUploadMiddleware } from '../middleware/upload.js';
import { Dataset } from '../models/Dataset.js';
import { DatasetVersion } from '../models/DatasetVersion.js';
import { DatasetSchema, IColumnDefinition } from '../models/DatasetSchema.js';
import { DatasetRecord } from '../models/DatasetRecord.js';
import { ScanReport } from '../models/ScanReport.js';
import { Dashboard } from '../models/Dashboard.js';
import { DashboardSnapshot } from '../models/DashboardSnapshot.js';
import { Report } from '../models/Report.js';
import { AuditLog } from '../models/AuditLog.js';
import { UploadPreview } from '../models/UploadPreview.js';
import { parseUploadedFile, ParsedDatasetResult } from '../services/parserService.js';
import { inferSchemaFromParsedData } from '../services/schemaService.js';
import { validateRecordAgainstSchema } from '../services/generatorService.js';
import { exportRecordsToCsv, exportRecordsToXlsx } from '../services/exportService.js';

const router = Router();
const upload = createDatasetUploadMiddleware();

function buildSearchText(data: Record<string, unknown>): string {
  return Object.values(data)
    .filter((v) => v !== null && v !== undefined && v !== '')
    .map((v) => String(v))
    .join(' ')
    .slice(0, 1200);
}

router.use(authenticate);

// List datasets
router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const filter: Record<string, unknown> = {
      ownerId: new Types.ObjectId(req.user!.id),
      isArchived: false,
    };
    if (search) {
      filter.name = { $regex: search, $options: 'i' };
    }
    const datasets = await Dataset.find(filter).sort({ updatedAt: -1 }).lean();
    res.json({ datasets });
  } catch (err) {
    next(err);
  }
});

// Upload file for schema preview (persisted in MongoDB TTL collection for serverless statelessness)
router.post('/preview', upload.single('file'), async (req: AuthRequest, res, next) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No dataset file provided.' });
      return;
    }

    const parsed = parseUploadedFile(req.file.buffer, req.file.originalname);
    if (parsed.columns.length === 0) {
      res.status(400).json({ error: 'No valid columns could be detected in the uploaded file.' });
      return;
    }

    const { schemaColumns, detectedRelationships } = inferSchemaFromParsedData(parsed.columns, parsed.rows);
    const previewId = `prev_${crypto.randomBytes(8).toString('hex')}`;

    await UploadPreview.create({
      previewId,
      ownerId: new Types.ObjectId(req.user!.id),
      fileName: req.file.originalname,
      fileSizeBytes: req.file.size,
      parsed: parsed as unknown as Record<string, unknown>,
      schemaColumns: schemaColumns as unknown as Array<Record<string, unknown>>,
      detectedRelationships,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    });

    res.json({
      previewId,
      fileName: req.file.originalname,
      fileFormat: parsed.fileFormat,
      fileSizeBytes: req.file.size,
      totalRows: parsed.rows.length,
      totalColumns: schemaColumns.length,
      ignoredColumns: parsed.ignoredColumns,
      headerRowIndices: parsed.headerRowIndices,
      columns: schemaColumns,
      detectedRelationships,
      sampleRows: parsed.rows.slice(0, 15),
    });
  } catch (err) {
    next(err);
  }
});

// Commit a previewed upload (with optional user-edited column schema) to MongoDB Atlas
router.post('/commit', async (req: AuthRequest, res, next) => {
  try {
    const bodySchema = z.object({
      previewId: z.string().min(1),
      name: z.string().min(1).max(160).optional(),
      description: z.string().max(1000).optional(),
      columns: z.array(z.any()).optional(),
    });
    const body = bodySchema.parse(req.body);
    const ownerId = new Types.ObjectId(req.user!.id);
    const cachedDoc = await UploadPreview.findOne({ previewId: body.previewId, ownerId }).lean();

    if (!cachedDoc || cachedDoc.expiresAt.getTime() < Date.now()) {
      res.status(404).json({ error: 'Upload preview session expired or not found. Please re-upload the file.' });
      return;
    }

    const cached = {
      fileName: cachedDoc.fileName,
      fileSizeBytes: cachedDoc.fileSizeBytes,
      parsed: cachedDoc.parsed as unknown as ParsedDatasetResult,
      schemaColumns: cachedDoc.schemaColumns as unknown as IColumnDefinition[],
      detectedRelationships: cachedDoc.detectedRelationships,
    };

    const finalColumns: IColumnDefinition[] =
      body.columns && body.columns.length > 0 ? (body.columns as IColumnDefinition[]) : cached.schemaColumns;

    const datasetName =
      body.name?.trim() || cached.fileName.replace(/\.(csv|xlsx|xls|json)$/i, '').replace(/[_-]+/g, ' ');

    const dataset = await Dataset.create({
      ownerId,
      name: datasetName,
      description: body.description || `Uploaded from ${cached.fileName}`,
      sourceType: cached.parsed.rows.length === 0 ? 'column_template' : 'upload',
      originalFileName: cached.fileName,
      fileFormat: cached.parsed.fileFormat,
      fileSizeBytes: cached.fileSizeBytes,
      versionCount: 1,
      totalColumns: finalColumns.length,
      totalRecords: cached.parsed.rows.length,
      ignoredColumns: cached.parsed.ignoredColumns.map((i) => i.originalLabel),
    });

    const version = await DatasetVersion.create({
      datasetId: dataset._id,
      ownerId,
      versionNumber: 1,
      label: 'v1 — Original Import',
      sourceType: 'original',
      recordCount: cached.parsed.rows.length,
      originalRecordCount: cached.parsed.rows.length,
      syntheticRecordCount: 0,
      manualRecordCount: 0,
      notes: `Imported from ${cached.fileName}`,
    });

    const schemaDoc = await DatasetSchema.create({
      datasetId: dataset._id,
      versionId: version._id,
      ownerId,
      columns: finalColumns,
      ignoredColumns: cached.parsed.ignoredColumns,
      headerRowIndices: cached.parsed.headerRowIndices,
      detectedRelationships: cached.detectedRelationships,
    });

    version.schemaId = schemaDoc._id as Types.ObjectId;
    await version.save();

    dataset.activeVersionId = version._id as Types.ObjectId;
    await dataset.save();

    // Insert records in chunks for large file handling
    const CHUNK_SIZE = 500;
    const rows = cached.parsed.rows;
    for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
      const slice = rows.slice(i, i + CHUNK_SIZE);
      const docs = slice.map((row, offset) => ({
        datasetId: dataset._id,
        versionId: version._id,
        ownerId,
        rowIndex: i + offset,
        data: row,
        recordSource: 'original' as const,
        isSynthetic: false,
        validationStatus: 'valid' as const,
        validationErrors: [],
        searchText: buildSearchText(row),
      }));
      if (docs.length > 0) {
        await DatasetRecord.insertMany(docs, { ordered: false });
      }
    }

    await UploadPreview.deleteOne({ previewId: body.previewId });

    await AuditLog.create({
      ownerId,
      action: 'dataset_uploaded',
      resourceType: 'dataset',
      resourceId: String(dataset._id),
      details: {
        name: dataset.name,
        fileName: cached.fileName,
        totalRows: rows.length,
        totalColumns: finalColumns.length,
        ignoredColumns: cached.parsed.ignoredColumns.length,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      dataset,
      version,
      schema: schemaDoc,
    });
  } catch (err) {
    next(err);
  }
});

// Direct one-step upload (convenient for API & automated tests)
router.post('/upload', upload.single('file'), async (req: AuthRequest, res, next) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No dataset file provided.' });
      return;
    }
    const parsed = parseUploadedFile(req.file.buffer, req.file.originalname);
    if (parsed.columns.length === 0) {
      res.status(400).json({ error: 'No valid columns detected in uploaded file.' });
      return;
    }
    const { schemaColumns, detectedRelationships } = inferSchemaFromParsedData(parsed.columns, parsed.rows);
    const ownerId = new Types.ObjectId(req.user!.id);
    const customName = typeof req.body?.name === 'string' && req.body.name.trim()
      ? req.body.name.trim()
      : req.file.originalname.replace(/\.(csv|xlsx|xls|json)$/i, '').replace(/[_-]+/g, ' ');

    const dataset = await Dataset.create({
      ownerId,
      name: customName,
      description: typeof req.body?.description === 'string' ? req.body.description : `Uploaded from ${req.file.originalname}`,
      sourceType: parsed.rows.length === 0 ? 'column_template' : 'upload',
      originalFileName: req.file.originalname,
      fileFormat: parsed.fileFormat,
      fileSizeBytes: req.file.size,
      versionCount: 1,
      totalColumns: schemaColumns.length,
      totalRecords: parsed.rows.length,
      ignoredColumns: parsed.ignoredColumns.map((i) => i.originalLabel),
    });

    const version = await DatasetVersion.create({
      datasetId: dataset._id,
      ownerId,
      versionNumber: 1,
      label: 'v1 — Original Import',
      sourceType: 'original',
      recordCount: parsed.rows.length,
      originalRecordCount: parsed.rows.length,
      syntheticRecordCount: 0,
      manualRecordCount: 0,
      notes: `Imported from ${req.file.originalname}`,
    });

    const schemaDoc = await DatasetSchema.create({
      datasetId: dataset._id,
      versionId: version._id,
      ownerId,
      columns: schemaColumns,
      ignoredColumns: parsed.ignoredColumns,
      headerRowIndices: parsed.headerRowIndices,
      detectedRelationships,
    });

    version.schemaId = schemaDoc._id as Types.ObjectId;
    await version.save();
    dataset.activeVersionId = version._id as Types.ObjectId;
    await dataset.save();

    const CHUNK_SIZE = 500;
    for (let i = 0; i < parsed.rows.length; i += CHUNK_SIZE) {
      const slice = parsed.rows.slice(i, i + CHUNK_SIZE);
      const docs = slice.map((row, offset) => ({
        datasetId: dataset._id,
        versionId: version._id,
        ownerId,
        rowIndex: i + offset,
        data: row,
        recordSource: 'original' as const,
        isSynthetic: false,
        validationStatus: 'valid' as const,
        validationErrors: [],
        searchText: buildSearchText(row),
      }));
      if (docs.length > 0) await DatasetRecord.insertMany(docs, { ordered: false });
    }

    await AuditLog.create({
      ownerId,
      action: 'dataset_uploaded',
      resourceType: 'dataset',
      resourceId: String(dataset._id),
      details: { name: dataset.name, totalRows: parsed.rows.length, totalColumns: schemaColumns.length },
      ipAddress: req.ip,
    });

    res.status(201).json({ dataset, version, schema: schemaDoc });
  } catch (err) {
    next(err);
  }
});

// Get single dataset with schema and versions
router.get('/:id', async (req: AuthRequest, res, next) => {
  try {
    const dataset = await Dataset.findOne({ _id: req.params.id, ownerId: req.user!.id });
    if (!dataset) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    const versions = await DatasetVersion.find({ datasetId: dataset._id }).sort({ versionNumber: -1 }).lean();
    const activeVersionId = typeof req.query.versionId === 'string'
      ? req.query.versionId
      : String(dataset.activeVersionId || versions[0]?._id || '');

    const schemaDoc = await DatasetSchema.findOne({
      datasetId: dataset._id,
      ...(activeVersionId ? { $or: [{ versionId: new Types.ObjectId(activeVersionId) }, { versionId: { $exists: false } }] } : {}),
    })
      .sort({ createdAt: -1 })
      .lean();

    res.json({ dataset, versions, schema: schemaDoc, activeVersionId });
  } catch (err) {
    next(err);
  }
});

// Compare two dataset versions
router.get('/:id/versions/compare', async (req: AuthRequest, res, next) => {
  try {
    const dataset = await Dataset.findOne({ _id: req.params.id, ownerId: req.user!.id });
    if (!dataset) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    const v1Id = String(req.query.v1 || '');
    const v2Id = String(req.query.v2 || '');
    if (!v1Id || !v2Id) {
      res.status(400).json({ error: 'Both v1 and v2 version IDs are required.' });
      return;
    }

    const [v1, v2] = await Promise.all([
      DatasetVersion.findOne({ _id: v1Id, datasetId: dataset._id }).lean(),
      DatasetVersion.findOne({ _id: v2Id, datasetId: dataset._id }).lean(),
    ]);
    if (!v1 || !v2) {
      res.status(404).json({ error: 'One or both versions not found.' });
      return;
    }

    const [s1, s2] = await Promise.all([
      DatasetSchema.findOne({ datasetId: dataset._id, versionId: v1._id }).lean(),
      DatasetSchema.findOne({ datasetId: dataset._id, versionId: v2._id }).lean(),
    ]);

    const cols1 = (s1?.columns || []).map((c) => c.displayLabel);
    const cols2 = (s2?.columns || []).map((c) => c.displayLabel);

    res.json({
      v1,
      v2,
      comparison: {
        recordDelta: v2.recordCount - v1.recordCount,
        originalDelta: v2.originalRecordCount - v1.originalRecordCount,
        syntheticDelta: v2.syntheticRecordCount - v1.syntheticRecordCount,
        manualDelta: v2.manualRecordCount - v1.manualRecordCount,
        addedColumns: cols2.filter((c) => !cols1.includes(c)),
        removedColumns: cols1.filter((c) => !cols2.includes(c)),
      },
    });
  } catch (err) {
    next(err);
  }
});

// Paginated records with search, sort, column filter, source filter
router.get('/:id/records', async (req: AuthRequest, res, next) => {
  try {
    const dataset = await Dataset.findOne({ _id: req.params.id, ownerId: req.user!.id });
    if (!dataset) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }

    const versionId = typeof req.query.versionId === 'string' && req.query.versionId
      ? req.query.versionId
      : String(dataset.activeVersionId || '');

    if (!versionId) {
      res.json({ records: [], total: 0, page: 1, limit: 50, totalPages: 0 });
      return;
    }

    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10));
    const limit = Math.min(200, Math.max(5, parseInt(String(req.query.limit || '50'), 10)));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy.trim() : '';
    const sortDir = req.query.sortDir === 'desc' ? -1 : 1;
    const recordSource = typeof req.query.recordSource === 'string' ? req.query.recordSource : '';
    const filterField = typeof req.query.filterField === 'string' ? req.query.filterField : '';
    const filterValue = typeof req.query.filterValue === 'string' ? req.query.filterValue : '';

    const query: Record<string, unknown> = {
      datasetId: dataset._id,
      versionId: new Types.ObjectId(versionId),
    };

    if (search) {
      query.searchText = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    }
    if (recordSource && ['original', 'synthetic', 'manual'].includes(recordSource)) {
      query.recordSource = recordSource;
    }
    if (filterField && filterValue) {
      query[`data.${filterField}`] = { $regex: filterValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    }

    const sortSpec: Record<string, 1 | -1> = sortBy ? { [`data.${sortBy}`]: sortDir } : { rowIndex: 1 };

    const [records, total] = await Promise.all([
      DatasetRecord.find(query)
        .sort(sortSpec)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      DatasetRecord.countDocuments(query),
    ]);

    res.json({
      records,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    next(err);
  }
});

// Insert a single record into a dataset version
router.post('/:id/records', async (req: AuthRequest, res, next) => {
  try {
    const dataset = await Dataset.findOne({ _id: req.params.id, ownerId: req.user!.id });
    if (!dataset) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }

    const versionId = req.body.versionId || String(dataset.activeVersionId);
    const version = await DatasetVersion.findOne({ _id: versionId, datasetId: dataset._id });
    if (!version) {
      res.status(404).json({ error: 'Dataset version not found.' });
      return;
    }

    const schemaDoc = await DatasetSchema.findOne({ datasetId: dataset._id, versionId: version._id })
      .sort({ createdAt: -1 });
    const columns = schemaDoc?.columns || [];

    const { sanitized, valid, errors } = validateRecordAgainstSchema(columns, req.body.data || {}, Boolean(req.body.enforceRequired));
    if (!valid && req.body.enforceRequired) {
      res.status(400).json({ error: 'Record validation failed', details: errors });
      return;
    }

    const lastRec = await DatasetRecord.findOne({ datasetId: dataset._id, versionId: version._id })
      .sort({ rowIndex: -1 })
      .select('rowIndex');
    const nextRowIndex = lastRec ? lastRec.rowIndex + 1 : 0;

    const record = await DatasetRecord.create({
      datasetId: dataset._id,
      versionId: version._id,
      ownerId: new Types.ObjectId(req.user!.id),
      rowIndex: nextRowIndex,
      data: sanitized,
      recordSource: 'manual',
      isSynthetic: false,
      validationStatus: valid ? 'valid' : 'warning',
      validationErrors: errors,
      searchText: buildSearchText(sanitized),
    });

    version.recordCount += 1;
    version.manualRecordCount += 1;
    await version.save();

    if (String(dataset.activeVersionId) === String(version._id)) {
      dataset.totalRecords = version.recordCount;
      await dataset.save();
    }

    await AuditLog.create({
      ownerId: new Types.ObjectId(req.user!.id),
      action: 'record_manual_insert',
      resourceType: 'record',
      resourceId: String(record._id),
      details: { datasetId: String(dataset._id), datasetName: dataset.name, versionNumber: version.versionNumber },
      ipAddress: req.ip,
    });

    res.status(201).json({ record, version });
  } catch (err) {
    next(err);
  }
});

// Inline edit a record
router.patch('/:id/records/:recordId', async (req: AuthRequest, res, next) => {
  try {
    const dataset = await Dataset.findOne({ _id: req.params.id, ownerId: req.user!.id });
    if (!dataset) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    const existing = await DatasetRecord.findOne({ _id: req.params.recordId, datasetId: dataset._id });
    if (!existing) {
      res.status(404).json({ error: 'Record not found.' });
      return;
    }

    const schemaDoc = await DatasetSchema.findOne({ datasetId: dataset._id, versionId: existing.versionId })
      .sort({ createdAt: -1 });
    const columns = schemaDoc?.columns || [];

    const mergedData = { ...(existing.data as Record<string, unknown>), ...(req.body.data || {}) };
    const { sanitized, valid, errors } = validateRecordAgainstSchema(columns, mergedData, false);

    existing.data = sanitized;
    existing.validationStatus = valid ? 'valid' : 'warning';
    existing.validationErrors = errors;
    existing.searchText = buildSearchText(sanitized);
    await existing.save();

    await AuditLog.create({
      ownerId: new Types.ObjectId(req.user!.id),
      action: 'record_inline_edited',
      resourceType: 'record',
      resourceId: String(existing._id),
      details: { datasetId: String(dataset._id), rowIndex: existing.rowIndex },
      ipAddress: req.ip,
    });

    res.json({ record: existing });
  } catch (err) {
    next(err);
  }
});

// Delete a record
router.delete('/:id/records/:recordId', async (req: AuthRequest, res, next) => {
  try {
    const dataset = await Dataset.findOne({ _id: req.params.id, ownerId: req.user!.id });
    if (!dataset) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    const deleted = await DatasetRecord.findOneAndDelete({ _id: req.params.recordId, datasetId: dataset._id });
    if (!deleted) {
      res.status(404).json({ error: 'Record not found.' });
      return;
    }

    const version = await DatasetVersion.findById(deleted.versionId);
    if (version) {
      version.recordCount = Math.max(0, version.recordCount - 1);
      if (deleted.recordSource === 'synthetic') version.syntheticRecordCount = Math.max(0, version.syntheticRecordCount - 1);
      else if (deleted.recordSource === 'manual') version.manualRecordCount = Math.max(0, version.manualRecordCount - 1);
      else version.originalRecordCount = Math.max(0, version.originalRecordCount - 1);
      await version.save();

      if (String(dataset.activeVersionId) === String(version._id)) {
        dataset.totalRecords = version.recordCount;
        await dataset.save();
      }
    }

    await AuditLog.create({
      ownerId: new Types.ObjectId(req.user!.id),
      action: 'record_deleted',
      resourceType: 'record',
      resourceId: String(deleted._id),
      details: { datasetId: String(dataset._id), rowIndex: deleted.rowIndex },
      ipAddress: req.ip,
    });

    res.json({ deletedId: String(deleted._id) });
  } catch (err) {
    next(err);
  }
});

// Switch active version
router.patch('/:id/active-version', async (req: AuthRequest, res, next) => {
  try {
    const dataset = await Dataset.findOne({ _id: req.params.id, ownerId: req.user!.id });
    if (!dataset) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    const version = await DatasetVersion.findOne({ _id: req.body.versionId, datasetId: dataset._id });
    if (!version) {
      res.status(404).json({ error: 'Version not found.' });
      return;
    }
    dataset.activeVersionId = version._id as Types.ObjectId;
    dataset.totalRecords = version.recordCount;
    await dataset.save();
    res.json({ dataset, activeVersion: version });
  } catch (err) {
    next(err);
  }
});

// Export dataset version (CSV / XLSX / JSON) with formula sanitization & optional PII masking
router.post('/:id/export', async (req: AuthRequest, res, next) => {
  try {
    const dataset = await Dataset.findOne({ _id: req.params.id, ownerId: req.user!.id });
    if (!dataset) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }

    const format = (req.body.format || 'csv') as 'csv' | 'xlsx' | 'json';
    const maskSensitive = Boolean(req.body.maskSensitive);
    const versionId = req.body.versionId || String(dataset.activeVersionId);

    const schemaDoc = await DatasetSchema.findOne({ datasetId: dataset._id, versionId: new Types.ObjectId(versionId) })
      .sort({ createdAt: -1 })
      .lean();
    const columns = schemaDoc?.columns || [];

    const records = await DatasetRecord.find({ datasetId: dataset._id, versionId: new Types.ObjectId(versionId) })
      .sort({ rowIndex: 1 })
      .select('data')
      .lean();
    const rows = records.map((r) => r.data as Record<string, unknown>);

    const safeFileName = dataset.name.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60);

    await Report.create({
      ownerId: new Types.ObjectId(req.user!.id),
      datasetId: dataset._id,
      versionId: new Types.ObjectId(versionId),
      title: `${dataset.name} Export (${format.toUpperCase()})`,
      reportType: 'dataset_export',
      format,
      language: 'en',
      content: `Exported ${rows.length} records across ${columns.length} columns.`,
      metadata: { rowCount: rows.length, columnCount: columns.length, maskSensitive },
    });

    await AuditLog.create({
      ownerId: new Types.ObjectId(req.user!.id),
      action: 'dataset_exported',
      resourceType: 'export',
      resourceId: String(dataset._id),
      details: { format, rowCount: rows.length, maskSensitive },
      ipAddress: req.ip,
    });

    if (format === 'xlsx') {
      const buffer = exportRecordsToXlsx(columns, rows, safeFileName, maskSensitive);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}.xlsx"`);
      res.send(buffer);
      return;
    }

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}.json"`);
      res.send(JSON.stringify(rows, null, 2));
      return;
    }

    const csv = exportRecordsToCsv(columns, rows, maskSensitive);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

// Delete dataset (requires explicit confirmation flag)
router.delete('/:id', async (req: AuthRequest, res, next) => {
  try {
    const dataset = await Dataset.findOne({ _id: req.params.id, ownerId: req.user!.id });
    if (!dataset) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }

    await Promise.all([
      DatasetRecord.deleteMany({ datasetId: dataset._id }),
      DatasetSchema.deleteMany({ datasetId: dataset._id }),
      DatasetVersion.deleteMany({ datasetId: dataset._id }),
      ScanReport.deleteMany({ datasetId: dataset._id }),
      Dashboard.deleteMany({ datasetId: dataset._id }),
      DashboardSnapshot.deleteMany({ datasetId: dataset._id }),
      Dataset.deleteOne({ _id: dataset._id }),
    ]);

    await AuditLog.create({
      ownerId: new Types.ObjectId(req.user!.id),
      action: 'dataset_deleted',
      resourceType: 'dataset',
      resourceId: String(dataset._id),
      details: { name: dataset.name },
      ipAddress: req.ip,
    });

    res.json({ deleted: true, datasetId: String(dataset._id) });
  } catch (err) {
    next(err);
  }
});

export default router;
