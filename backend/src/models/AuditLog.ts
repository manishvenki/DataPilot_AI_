import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IAuditLog extends Document {
  ownerId?: Types.ObjectId;
  action: string;
  resourceType:
    | 'user'
    | 'dataset'
    | 'version'
    | 'record'
    | 'scan'
    | 'generation'
    | 'dashboard'
    | 'conversation'
    | 'export'
    | 'report';
  resourceId?: string;
  details: Record<string, unknown>;
  ipAddress?: string;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    action: { type: String, required: true, index: true },
    resourceType: {
      type: String,
      enum: ['user', 'dataset', 'version', 'record', 'scan', 'generation', 'dashboard', 'conversation', 'export', 'report'],
      required: true,
    },
    resourceId: { type: String },
    details: { type: Schema.Types.Mixed, default: {} },
    ipAddress: { type: String },
  },
  { timestamps: true, collection: 'AuditLogs' }
);

AuditLogSchema.index({ ownerId: 1, createdAt: -1 });

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);
