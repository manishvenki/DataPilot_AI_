import { Router } from 'express';
import { Types } from 'mongoose';
import { authenticate, AuthRequest } from '../middleware/auth.js';
import { Dataset } from '../models/Dataset.js';
import { DatasetVersion } from '../models/DatasetVersion.js';
import { GenerationJob } from '../models/GenerationJob.js';
import { ScanReport } from '../models/ScanReport.js';
import { DashboardSnapshot } from '../models/DashboardSnapshot.js';
import { Conversation } from '../models/Conversation.js';
import { Report } from '../models/Report.js';
import { AuditLog } from '../models/AuditLog.js';

const router = Router();
router.use(authenticate);

// Unified History & Reports feed
router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const ownerId = new Types.ObjectId(req.user!.id);

    const [
      datasets,
      versions,
      generationJobs,
      scanReports,
      dashboardSnapshots,
      conversations,
      reports,
      manualInsertLogs,
      recentAuditLogs,
    ] = await Promise.all([
      Dataset.find({ ownerId, isArchived: false }).sort({ updatedAt: -1 }).limit(50).lean(),
      DatasetVersion.find({ ownerId }).sort({ createdAt: -1 }).limit(80).lean(),
      GenerationJob.find({ ownerId })
        .select('-generatedRecordsPreview')
        .sort({ createdAt: -1 })
        .limit(40)
        .lean(),
      ScanReport.find({ ownerId }).sort({ createdAt: -1 }).limit(40).lean(),
      DashboardSnapshot.find({ ownerId }).sort({ createdAt: -1 }).limit(30).lean(),
      Conversation.find({ ownerId }).sort({ lastMessageAt: -1 }).limit(40).lean(),
      Report.find({ ownerId }).sort({ createdAt: -1 }).limit(50).lean(),
      AuditLog.find({ ownerId, action: 'record_manual_insert' }).sort({ createdAt: -1 }).limit(40).lean(),
      AuditLog.find({ ownerId }).sort({ createdAt: -1 }).limit(60).lean(),
    ]);

    res.json({
      datasets,
      versions,
      uploads: datasets.filter((d) => d.sourceType === 'upload'),
      generationJobs,
      scanReports,
      dashboardSnapshots,
      conversations,
      reports,
      exports: reports.filter((r) => r.reportType === 'dataset_export' || r.reportType === 'dashboard_export'),
      manualInserts: manualInsertLogs,
      auditLogs: recentAuditLogs,
    });
  } catch (err) {
    next(err);
  }
});

// Get single report by ID
router.get('/reports/:id', async (req: AuthRequest, res, next) => {
  try {
    const report = await Report.findOne({ _id: req.params.id, ownerId: req.user!.id }).lean();
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    res.json({ report });
  } catch (err) {
    next(err);
  }
});

export default router;
