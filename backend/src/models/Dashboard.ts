import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IDashboard extends Document {
  ownerId: Types.ObjectId;
  datasetId: Types.ObjectId;
  versionId: Types.ObjectId;
  title: string;
  widgets: Array<Record<string, unknown>>;
  kpis: Record<string, unknown>;
  appliedFilters: Record<string, unknown>;
  lastRefreshedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const DashboardSchema = new Schema<IDashboard>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    datasetId: { type: Schema.Types.ObjectId, ref: 'Dataset', required: true, index: true },
    versionId: { type: Schema.Types.ObjectId, ref: 'DatasetVersion', required: true },
    title: { type: String, required: true },
    widgets: { type: Schema.Types.Mixed, default: [] },
    kpis: { type: Schema.Types.Mixed, default: {} },
    appliedFilters: { type: Schema.Types.Mixed, default: {} },
    lastRefreshedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: 'Dashboards' }
);

export const Dashboard = mongoose.model<IDashboard>('Dashboard', DashboardSchema);
