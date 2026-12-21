import mongoose, { Schema, Document } from 'mongoose';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: 'admin' | 'analyst' | 'viewer';
  preferredLanguage: string;
  organization: string;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['admin', 'analyst', 'viewer'], default: 'analyst' },
    preferredLanguage: { type: String, default: 'en' },
    organization: { type: String, default: 'MAYA Enterprise' },
  },
  { timestamps: true, collection: 'Users' }
);

export const User = mongoose.model<IUser>('User', UserSchema);
