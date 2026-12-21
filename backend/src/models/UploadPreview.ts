import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IUploadPreview extends Document {
  previewId: string;
  ownerId: Types.ObjectId;
  fileName: string;
  fileSizeBytes: number;
  parsed: Record<string, unknown>;
  schemaColumns: Array<Record<string, unknown>>;
  detectedRelationships: Array<{ sourceField: string; targetField: string; relationship: string }>;
  expiresAt: Date;
  createdAt: Date;
}

const UploadPreviewSchema = new Schema<IUploadPreview>(
  {
    previewId: { type: String, required: true, unique: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    fileName: { type: String, required: true },
    fileSizeBytes: { type: Number, required: true },
    parsed: { type: Schema.Types.Mixed, required: true },
    schemaColumns: { type: Schema.Types.Mixed, default: [] },
    detectedRelationships: { type: Schema.Types.Mixed, default: [] },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, collection: 'UploadPreviews' }
);

// Automatically expire temporary upload preview sessions after 30 minutes
UploadPreviewSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const UploadPreview = mongoose.model<IUploadPreview>('UploadPreview', UploadPreviewSchema);
