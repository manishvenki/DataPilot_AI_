import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IDatasetRecord extends Document {
  datasetId: Types.ObjectId;
  versionId: Types.ObjectId;
  ownerId: Types.ObjectId;
  rowIndex: number;
  data: Record<string, unknown>;
  recordSource: 'original' | 'synthetic' | 'manual';
  isSynthetic: boolean;
  generationJobId?: Types.ObjectId;
  validationStatus: 'valid' | 'warning' | 'invalid';
  validationErrors: string[];
  searchText: string;
  createdAt: Date;
  updatedAt: Date;
}

const DatasetRecordSchema = new Schema<IDatasetRecord>(
  {
    datasetId: { type: Schema.Types.ObjectId, ref: 'Dataset', required: true, index: true },
    versionId: { type: Schema.Types.ObjectId, ref: 'DatasetVersion', required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rowIndex: { type: Number, required: true },
    data: { type: Schema.Types.Mixed, required: true, default: {} },
    recordSource: {
      type: String,
      enum: ['original', 'synthetic', 'manual'],
      default: 'original',
      index: true,
    },
    isSynthetic: { type: Boolean, default: false, index: true },
    generationJobId: { type: Schema.Types.ObjectId, ref: 'GenerationJob' },
    validationStatus: {
      type: String,
      enum: ['valid', 'warning', 'invalid'],
      default: 'valid',
    },
    validationErrors: { type: [String], default: [] },
    searchText: { type: String, default: '' },
  },
  { timestamps: true, collection: 'DatasetRecords' }
);

DatasetRecordSchema.index({ datasetId: 1, versionId: 1, rowIndex: 1 });
DatasetRecordSchema.index({ versionId: 1, recordSource: 1 });
DatasetRecordSchema.index({ searchText: 'text' });

export const DatasetRecord = mongoose.model<IDatasetRecord>('DatasetRecord', DatasetRecordSchema);
