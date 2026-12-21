import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IDatasetVersion extends Document {
  datasetId: Types.ObjectId;
  ownerId: Types.ObjectId;
  versionNumber: number;
  label: string;
  sourceType: 'original' | 'synthetic' | 'augmented' | 'cleaned' | 'manual_edit';
  parentVersionId?: Types.ObjectId;
  schemaId?: Types.ObjectId;
  recordCount: number;
  originalRecordCount: number;
  syntheticRecordCount: number;
  manualRecordCount: number;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const DatasetVersionSchema = new Schema<IDatasetVersion>(
  {
    datasetId: { type: Schema.Types.ObjectId, ref: 'Dataset', required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    versionNumber: { type: Number, required: true },
    label: { type: String, required: true },
    sourceType: {
      type: String,
      enum: ['original', 'synthetic', 'augmented', 'cleaned', 'manual_edit'],
      default: 'original',
    },
    parentVersionId: { type: Schema.Types.ObjectId, ref: 'DatasetVersion' },
    schemaId: { type: Schema.Types.ObjectId, ref: 'DatasetSchema' },
    recordCount: { type: Number, default: 0 },
    originalRecordCount: { type: Number, default: 0 },
    syntheticRecordCount: { type: Number, default: 0 },
    manualRecordCount: { type: Number, default: 0 },
    notes: { type: String, default: '' },
  },
  { timestamps: true, collection: 'DatasetVersions' }
);

DatasetVersionSchema.index({ datasetId: 1, versionNumber: -1 }, { unique: true });

export const DatasetVersion = mongoose.model<IDatasetVersion>('DatasetVersion', DatasetVersionSchema);
