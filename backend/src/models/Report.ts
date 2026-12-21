import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IReport extends Document {
  ownerId: Types.ObjectId;
  datasetId?: Types.ObjectId;
  versionId?: Types.ObjectId;
  title: string;
  reportType: 'executive_summary' | 'dashboard_export' | 'scan_report' | 'dataset_export' | 'ai_analysis';
  format: 'json' | 'csv' | 'xlsx' | 'markdown';
  language: string;
  content: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const ReportSchema = new Schema<IReport>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    datasetId: { type: Schema.Types.ObjectId, ref: 'Dataset', index: true },
    versionId: { type: Schema.Types.ObjectId, ref: 'DatasetVersion' },
    title: { type: String, required: true },
    reportType: {
      type: String,
      enum: ['executive_summary', 'dashboard_export', 'scan_report', 'dataset_export', 'ai_analysis'],
      required: true,
    },
    format: { type: String, enum: ['json', 'csv', 'xlsx', 'markdown'], default: 'markdown' },
    language: { type: String, default: 'en' },
    content: { type: String, default: '' },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, collection: 'Reports' }
);

ReportSchema.index({ ownerId: 1, createdAt: -1 });

export const Report = mongoose.model<IReport>('Report', ReportSchema);
