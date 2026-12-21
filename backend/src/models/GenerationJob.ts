import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IGenerationJob extends Document {
  ownerId: Types.ObjectId;
  datasetId?: Types.ObjectId;
  targetVersionId?: Types.ObjectId;
  workflow: 'column_only' | 'existing_data' | 'direct_insert';
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  requestedCount: number;
  generatedCount: number;
  validCount: number;
  invalidCount: number;
  batchSize: number;
  completedBatches: number;
  totalBatches: number;
  config: Record<string, unknown>;
  columnsSnapshot: Array<Record<string, unknown>>;
  generatedRecordsPreview: Array<{
    tempId: string;
    data: Record<string, unknown>;
    validationStatus: 'valid' | 'invalid';
    validationErrors: string[];
  }>;
  errorMessage?: string;
  aiProvider: string;
  startedAt?: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const GenerationJobSchema = new Schema<IGenerationJob>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    datasetId: { type: Schema.Types.ObjectId, ref: 'Dataset', index: true },
    targetVersionId: { type: Schema.Types.ObjectId, ref: 'DatasetVersion' },
    workflow: {
      type: String,
      enum: ['column_only', 'existing_data', 'direct_insert'],
      required: true,
    },
    status: {
      type: String,
      enum: ['queued', 'running', 'completed', 'failed', 'cancelled'],
      default: 'queued',
      index: true,
    },
    requestedCount: { type: Number, required: true },
    generatedCount: { type: Number, default: 0 },
    validCount: { type: Number, default: 0 },
    invalidCount: { type: Number, default: 0 },
    batchSize: { type: Number, default: 25 },
    completedBatches: { type: Number, default: 0 },
    totalBatches: { type: Number, default: 1 },
    config: { type: Schema.Types.Mixed, default: {} },
    columnsSnapshot: { type: Schema.Types.Mixed, default: [] },
    generatedRecordsPreview: { type: Schema.Types.Mixed, default: [] },
    errorMessage: { type: String },
    aiProvider: { type: String, default: 'gemini' },
    startedAt: { type: Date },
    completedAt: { type: Date },
  },
  { timestamps: true, collection: 'GenerationJobs' }
);

GenerationJobSchema.index({ ownerId: 1, createdAt: -1 });

export const GenerationJob = mongoose.model<IGenerationJob>('GenerationJob', GenerationJobSchema);
