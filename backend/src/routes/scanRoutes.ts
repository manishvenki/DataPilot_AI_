import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { authenticate, AuthRequest } from '../middleware/auth.js';
import { Dataset } from '../models/Dataset.js';
import { DatasetVersion } from '../models/DatasetVersion.js';
import { DatasetSchema } from '../models/DatasetSchema.js';
import { DatasetRecord } from '../models/DatasetRecord.js';
import { ScanReport } from '../models/ScanReport.js';
import { AuditLog } from '../models/AuditLog.js';
import { applyApprovedCorrectionsToRecords, runDatasetScan } from '../services/scannerService.js';

const router = Router();
router.use(authenticate);

// Run Data Scanning Engine on a dataset version
router.post('/:datasetId', async (req: AuthRequest, res, next) => {
  try {
    const dataset = await Dataset.findOne({ _id: req.params.datasetId, ownerId: req.user!.id });
    if (!dataset) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }

    const versionId = (req.body?.versionId as string) || String(dataset.activeVersionId);
    const version = await DatasetVersion.findOne({ _id: versionId, datasetId: dataset._id });
    if (!version) {
      res.status(404).json({ error: 'Dataset version not found.' });
      return;
    }

    const schemaDoc = await DatasetSchema.findOne({ datasetId: dataset._id, versionId: version._id })
      .sort({ createdAt: -1 })
      .lean();
    const columns = schemaDoc?.columns || [];

    const records = await DatasetRecord.find({ datasetId: dataset._id, versionId: version._id })
      .sort({ rowIndex: 1 })
      .select('rowIndex data')
      .lean();

    const analysis = runDatasetScan(
      columns,
      records.map((r) => ({ rowIndex: r.rowIndex, data: r.data as Record<string, unknown> }))
    );

    const report = await ScanReport.create({
      ownerId: new Types.ObjectId(req.user!.id),
      datasetId: dataset._id,
      versionId: version._id,
      ...analysis,
    });

    dataset.lastScannedAt = new Date();
    await dataset.save();

    await AuditLog.create({
      ownerId: new Types.ObjectId(req.user!.id),
      action: 'dataset_scanned',
      resourceType: 'scan',
      resourceId: String(report._id),
      details: {
        datasetName: dataset.name,
        issuesFound: analysis.issues.length,
        completenessPercent: analysis.completenessPercent,
        qualityScore: analysis.qualityScore,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({ scanReport: report });
  } catch (err) {
    next(err);
  }
});

// List scan reports for a dataset
router.get('/:datasetId', async (req: AuthRequest, res, next) => {
  try {
    const reports = await ScanReport.find({
      datasetId: req.params.datasetId,
      ownerId: req.user!.id,
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    res.json({ scanReports: reports });
  } catch (err) {
    next(err);
  }
});

// Approve & apply selected corrections — ALWAYS creates a new DatasetVersion (never mutates original)
router.post('/:scanId/apply', async (req: AuthRequest, res, next) => {
  try {
    const body = z
      .object({
        approvedIssueIds: z.array(z.string()).min(1, 'Select at least one issue to apply.'),
      })
      .parse(req.body);

    const scanReport = await ScanReport.findOne({ _id: req.params.scanId, ownerId: req.user!.id });
    if (!scanReport) {
      res.status(404).json({ error: 'Scan report not found.' });
      return;
    }

    const dataset = await Dataset.findOne({ _id: scanReport.datasetId, ownerId: req.user!.id });
    if (!dataset) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }

    const sourceVersion = await DatasetVersion.findById(scanReport.versionId);
    const schemaDoc = await DatasetSchema.findOne({ datasetId: dataset._id, versionId: scanReport.versionId })
      .sort({ createdAt: -1 })
      .lean();
    const columns = schemaDoc?.columns || [];

    const records = await DatasetRecord.find({ datasetId: dataset._id, versionId: scanReport.versionId })
      .sort({ rowIndex: 1 })
      .lean();

    const approvedSet = new Set(body.approvedIssueIds);
    const approvedIssues = scanReport.issues.filter((i) => approvedSet.has(i.issueId));

    const cleanedRecords = applyApprovedCorrectionsToRecords(
      columns,
      records.map((r) => ({
        rowIndex: r.rowIndex,
        data: r.data as Record<string, unknown>,
        recordSource: r.recordSource,
        isSynthetic: r.isSynthetic,
      })),
      approvedIssues
    );

    const ownerId = new Types.ObjectId(req.user!.id);
    const nextVersionNumber = dataset.versionCount + 1;

    const newVersion = await DatasetVersion.create({
      datasetId: dataset._id,
      ownerId,
      versionNumber: nextVersionNumber,
      label: `v${nextVersionNumber} — Cleaned (${approvedIssues.length} fixes applied)`,
      sourceType: 'cleaned',
      parentVersionId: sourceVersion?._id,
      recordCount: cleanedRecords.length,
      originalRecordCount: cleanedRecords.filter((r) => r.recordSource === 'original').length,
      syntheticRecordCount: cleanedRecords.filter((r) => r.recordSource === 'synthetic').length,
      manualRecordCount: cleanedRecords.filter((r) => r.recordSource === 'manual').length,
      notes: `Applied approved scan corrections from scan ${scanReport._id}`,
    });

    const newSchema = await DatasetSchema.create({
      datasetId: dataset._id,
      versionId: newVersion._id,
      ownerId,
      columns,
      ignoredColumns: schemaDoc?.ignoredColumns || [],
      headerRowIndices: schemaDoc?.headerRowIndices || [0],
      detectedRelationships: schemaDoc?.detectedRelationships || [],
    });

    newVersion.schemaId = newSchema._id as Types.ObjectId;
    await newVersion.save();

    const CHUNK_SIZE = 500;
    for (let i = 0; i < cleanedRecords.length; i += CHUNK_SIZE) {
      const slice = cleanedRecords.slice(i, i + CHUNK_SIZE);
      const docs = slice.map((r, offset) => ({
        datasetId: dataset._id,
        versionId: newVersion._id,
        ownerId,
        rowIndex: i + offset,
        data: r.data,
        recordSource: r.recordSource,
        isSynthetic: r.isSynthetic,
        validationStatus: 'valid' as const,
        validationErrors: [],
        searchText: Object.values(r.data)
          .filter((v) => v !== null && v !== undefined)
          .map(String)
          .join(' ')
          .slice(0, 1200),
      }));
      if (docs.length > 0) await DatasetRecord.insertMany(docs, { ordered: false });
    }

    dataset.versionCount = nextVersionNumber;
    dataset.activeVersionId = newVersion._id as Types.ObjectId;
    dataset.totalRecords = newVersion.recordCount;
    await dataset.save();

    scanReport.issues = scanReport.issues.map((i) => ({
      ...i,
      approved: approvedSet.has(i.issueId) ? true : i.approved,
      applied: approvedSet.has(i.issueId) ? true : i.applied,
    }));
    scanReport.appliedVersionId = newVersion._id as Types.ObjectId;
    await scanReport.save();

    await AuditLog.create({
      ownerId,
      action: 'scan_corrections_applied',
      resourceType: 'version',
      resourceId: String(newVersion._id),
      details: {
        datasetName: dataset.name,
        appliedCount: approvedIssues.length,
        newVersionNumber: nextVersionNumber,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({ newVersion, scanReport, dataset });
  } catch (err) {
    next(err);
  }
});

export default router;
