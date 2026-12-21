import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IScanIssue {
  issueId: string;
  columnFieldId: string;
  columnLabel: string;
  issueType:
    | 'missing_values'
    | 'null_values'
    | 'duplicate_rows'
    | 'duplicate_identifiers'
    | 'invalid_email'
    | 'invalid_phone'
    | 'invalid_date'
    | 'unexpected_numeric'
    | 'inconsistent_category'
    | 'numeric_outlier'
    | 'payment_mismatch'
    | 'suspicious_relationship';
  severity: 'low' | 'medium' | 'high' | 'critical';
  affectedRowCount: number;
  affectedRowIndices: number[];
  exampleValues: string[];
  description: string;
  recommendedCorrection: string;
  correctionAction?: string;
  approved?: boolean;
  applied?: boolean;
}

export interface IScanReport extends Document {
  ownerId: Types.ObjectId;
  datasetId: Types.ObjectId;
  versionId: Types.ObjectId;
  totalRowsScanned: number;
  totalColumnsScanned: number;
  totalMissingCells: number;
  duplicateRowCount: number;
  validRowCount: number;
  completenessPercent: number;
  qualityScore: number;
  issues: IScanIssue[];
  summary: string;
  appliedVersionId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const ScanIssueSchema = new Schema<IScanIssue>(
  {
    issueId: { type: String, required: true },
    columnFieldId: { type: String, required: true },
    columnLabel: { type: String, required: true },
    issueType: { type: String, required: true },
    severity: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'medium' },
    affectedRowCount: { type: Number, required: true },
    affectedRowIndices: { type: [Number], default: [] },
    exampleValues: { type: [String], default: [] },
    description: { type: String, required: true },
    recommendedCorrection: { type: String, required: true },
    correctionAction: { type: String },
    approved: { type: Boolean, default: false },
    applied: { type: Boolean, default: false },
  },
  { _id: false }
);

const ScanReportSchema = new Schema<IScanReport>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    datasetId: { type: Schema.Types.ObjectId, ref: 'Dataset', required: true, index: true },
    versionId: { type: Schema.Types.ObjectId, ref: 'DatasetVersion', required: true, index: true },
    totalRowsScanned: { type: Number, required: true },
    totalColumnsScanned: { type: Number, required: true },
    totalMissingCells: { type: Number, default: 0 },
    duplicateRowCount: { type: Number, default: 0 },
    validRowCount: { type: Number, default: 0 },
    completenessPercent: { type: Number, default: 100 },
    qualityScore: { type: Number, default: 100 },
    issues: { type: [ScanIssueSchema], default: [] },
    summary: { type: String, default: '' },
    appliedVersionId: { type: Schema.Types.ObjectId, ref: 'DatasetVersion' },
  },
  { timestamps: true, collection: 'ScanReports' }
);

ScanReportSchema.index({ datasetId: 1, createdAt: -1 });

export const ScanReport = mongoose.model<IScanReport>('ScanReport', ScanReportSchema);
