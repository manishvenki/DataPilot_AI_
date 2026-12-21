import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IConversation extends Document {
  ownerId: Types.ObjectId;
  datasetId?: Types.ObjectId;
  versionId?: Types.ObjectId;
  title: string;
  mode: 'dataset' | 'global';
  language: string;
  messageCount: number;
  lastMessageAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ConversationSchema = new Schema<IConversation>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    datasetId: { type: Schema.Types.ObjectId, ref: 'Dataset', index: true },
    versionId: { type: Schema.Types.ObjectId, ref: 'DatasetVersion' },
    title: { type: String, required: true, default: 'New Conversation' },
    mode: { type: String, enum: ['dataset', 'global'], default: 'dataset' },
    language: { type: String, default: 'en' },
    messageCount: { type: Number, default: 0 },
    lastMessageAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: 'Conversations' }
);

ConversationSchema.index({ ownerId: 1, lastMessageAt: -1 });

export const Conversation = mongoose.model<IConversation>('Conversation', ConversationSchema);
