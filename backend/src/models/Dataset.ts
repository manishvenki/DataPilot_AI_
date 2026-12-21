import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IDataset extends Document {
  ownerId: Types.ObjectId;
  name: string;
  description: string;
  sourceType: 'upload' | 'column_template' | 'synthetic' | 'manual';
  originalFileName?: string;
  fileFormat?: 'csv' | 'xlsx' | 'xls' | 'json' | 'template';
  fileSizeBytes?: number;
  activeVersionId?: Types.ObjectId;
  versionCount: number;
  totalColumns: number;
  totalRecords: number;
  ignoredColumns: string[];
  tags: string[];
  retentionDays: number;
  isArchived: boolean;
  lastScannedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const DatasetSchemaDef = new Schema<IDataset>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, index: true },
    description: { type: String, default: '' },
    sourceType: {
      type: String,
      enum: ['upload', 'column_template', 'synthetic', 'manual'],
      default: 'upload',
    },
    originalFileName: { type: String },
    fileFormat: { type: String, enum: ['csv', 'xlsx', 'xls', 'json', 'template'] },
    fileSizeBytes: { type: Number },
    activeVersionId: { type: Schema.Types.ObjectId, ref: 'DatasetVersion' },
    versionCount: { type: Number, default: 1 },
    totalColumns: { type: Number, default: 0 },
    totalRecords: { type: Number, default: 0 },
    ignoredColumns: { type: [String], default: [] },
    tags: { type: [String], default: [] },
    retentionDays: { type: Number, default: 365 },
    isArchived: { type: Boolean, default: false, index: true },
    lastScannedAt: { type: Date },
  },
  { timestamps: true, collection: 'Datasets' }
);

DatasetSchemaDef.index({ ownerId: 1, createdAt: -1 });
DatasetSchemaDef.index({ name: 'text', description: 'text', tags: 'text' });

export const Dataset = mongoose.model<IDataset>('Dataset', DatasetSchemaDef);
