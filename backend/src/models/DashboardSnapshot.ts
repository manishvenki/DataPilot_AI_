import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IDashboardSnapshot extends Document {
  ownerId: Types.ObjectId;
  dashboardId?: Types.ObjectId;
  datasetId: Types.ObjectId;
  versionId: Types.ObjectId;
  title: string;
  kpis: Record<string, unknown>;
  widgets: Array<Record<string, unknown>>;
  filters: Record<string, unknown>;
  createdAt: Date;
}

const DashboardSnapshotSchema = new Schema<IDashboardSnapshot>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    dashboardId: { type: Schema.Types.ObjectId, ref: 'Dashboard' },
    datasetId: { type: Schema.Types.ObjectId, ref: 'Dataset', required: true, index: true },
    versionId: { type: Schema.Types.ObjectId, ref: 'DatasetVersion', required: true },
    title: { type: String, required: true },
    kpis: { type: Schema.Types.Mixed, default: {} },
    widgets: { type: Schema.Types.Mixed, default: [] },
    filters: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, collection: 'DashboardSnapshots' }
);

DashboardSnapshotSchema.index({ ownerId: 1, createdAt: -1 });

export const DashboardSnapshot = mongoose.model<IDashboardSnapshot>('DashboardSnapshot', DashboardSnapshotSchema);
