import { Router } from 'express';
import { Types } from 'mongoose';
import { authenticate, AuthRequest } from '../middleware/auth.js';
import { Dataset } from '../models/Dataset.js';
import { DatasetVersion } from '../models/DatasetVersion.js';
import { DatasetSchema } from '../models/DatasetSchema.js';
import { DatasetRecord } from '../models/DatasetRecord.js';
import { Dashboard } from '../models/Dashboard.js';
import { DashboardSnapshot } from '../models/DashboardSnapshot.js';
import { Report } from '../models/Report.js';
import { AuditLog } from '../models/AuditLog.js';
import { computeDashboardAnalytics, DashboardFilterOptions } from '../services/analyticsService.js';

const router = Router();
router.use(authenticate);

// Compute dynamic Overview Dashboard from actual MongoDB data
router.get('/:datasetId', async (req: AuthRequest, res, next) => {
  try {
    const dataset = await Dataset.findOne({ _id: req.params.datasetId, ownerId: req.user!.id });
    if (!dataset) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }

    const versionId = typeof req.query.versionId === 'string' && req.query.versionId
      ? req.query.versionId
      : String(dataset.activeVersionId);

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
      .select('data recordSource validationStatus updatedAt')
      .lean();

    const filters: DashboardFilterOptions = {
      dateField: typeof req.query.dateField === 'string' ? req.query.dateField : undefined,
      startDate: typeof req.query.startDate === 'string' ? req.query.startDate : undefined,
      endDate: typeof req.query.endDate === 'string' ? req.query.endDate : undefined,
      filterField: typeof req.query.filterField === 'string' ? req.query.filterField : undefined,
      filterValue: typeof req.query.filterValue === 'string' ? req.query.filterValue : undefined,
      recordSource: typeof req.query.recordSource === 'string' ? req.query.recordSource : undefined,
    };

    const analytics = computeDashboardAnalytics(
      columns,
      records.map((r) => ({
        data: r.data as Record<string, unknown>,
        recordSource: r.recordSource,
        validationStatus: r.validationStatus,
        updatedAt: r.updatedAt,
      })),
      filters,
      dataset.updatedAt
    );

    const dashboard = await Dashboard.findOneAndUpdate(
      { datasetId: dataset._id, versionId: version._id, ownerId: new Types.ObjectId(req.user!.id) },
      {
        title: `${dataset.name} — Intelligence Dashboard`,
        kpis: analytics.kpis,
        widgets: analytics.widgets,
        appliedFilters: filters,
        lastRefreshedAt: new Date(),
      },
      { upsert: true, new: true }
    );

    res.json({
      dashboardId: String(dashboard._id),
      dataset: {
        id: String(dataset._id),
        name: dataset.name,
        versionNumber: version.versionNumber,
        versionLabel: version.label,
      },
      ...analytics,
    });
  } catch (err) {
    next(err);
  }
});

// Save a dashboard snapshot & exportable report
router.post('/:datasetId/snapshot', async (req: AuthRequest, res, next) => {
  try {
    const dataset = await Dataset.findOne({ _id: req.params.datasetId, ownerId: req.user!.id });
    if (!dataset) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }

    const versionId = req.body.versionId || String(dataset.activeVersionId);
    const dashboard = await Dashboard.findOne({ datasetId: dataset._id, versionId: new Types.ObjectId(versionId) });
    const ownerId = new Types.ObjectId(req.user!.id);

    const snapshot = await DashboardSnapshot.create({
      ownerId,
      dashboardId: dashboard?._id,
      datasetId: dataset._id,
      versionId: new Types.ObjectId(versionId),
      title: req.body.title || `${dataset.name} Dashboard Snapshot`,
      kpis: req.body.kpis || dashboard?.kpis || {},
      widgets: req.body.widgets || dashboard?.widgets || [],
      filters: req.body.filters || {},
    });

    const report = await Report.create({
      ownerId,
      datasetId: dataset._id,
      versionId: new Types.ObjectId(versionId),
      title: snapshot.title,
      reportType: 'dashboard_export',
      format: 'json',
      language: req.body.language || 'en',
      content: JSON.stringify({ kpis: snapshot.kpis, widgets: snapshot.widgets }, null, 2),
      metadata: { snapshotId: String(snapshot._id) },
    });

    await AuditLog.create({
      ownerId,
      action: 'dashboard_snapshot_saved',
      resourceType: 'dashboard',
      resourceId: String(snapshot._id),
      details: { datasetName: dataset.name },
      ipAddress: req.ip,
    });

    res.status(201).json({ snapshot, report });
  } catch (err) {
    next(err);
  }
});

export default router;
