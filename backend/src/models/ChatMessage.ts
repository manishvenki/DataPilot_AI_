import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IChatMessage extends Document {
  conversationId: Types.ObjectId;
  ownerId: Types.ObjectId;
  role: 'user' | 'assistant' | 'system';
  content: string;
  originalContent?: string;
  language: string;
  mode: 'dataset' | 'global';
  inputSource: 'text' | 'voice';
  chartData?: Record<string, unknown>;
  computedMetrics?: Record<string, unknown>;
  toolsUsed: string[];
  aiProvider?: string;
  createdAt: Date;
}

const ChatMessageSchema = new Schema<IChatMessage>(
  {
    conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['user', 'assistant', 'system'], required: true },
    content: { type: String, required: true },
    originalContent: { type: String },
    language: { type: String, default: 'en' },
    mode: { type: String, enum: ['dataset', 'global'], default: 'dataset' },
    inputSource: { type: String, enum: ['text', 'voice'], default: 'text' },
    chartData: { type: Schema.Types.Mixed },
    computedMetrics: { type: Schema.Types.Mixed },
    toolsUsed: { type: [String], default: [] },
    aiProvider: { type: String },
  },
  { timestamps: true, collection: 'ChatMessages' }
);

ChatMessageSchema.index({ conversationId: 1, createdAt: 1 });

export const ChatMessage = mongoose.model<IChatMessage>('ChatMessage', ChatMessageSchema);
