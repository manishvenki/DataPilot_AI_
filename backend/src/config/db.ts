import mongoose from 'mongoose';
import { getEnv } from './env.js';

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

const globalForMongoose = globalThis as typeof globalThis & {
  __mayaMongooseCache?: MongooseCache;
};

const cache: MongooseCache = globalForMongoose.__mayaMongooseCache ?? {
  conn: null,
  promise: null,
};
globalForMongoose.__mayaMongooseCache = cache;

export async function connectDatabase(): Promise<typeof mongoose> {
  if (cache.conn && mongoose.connection.readyState === 1) {
    return cache.conn;
  }

  if (mongoose.connection.readyState === 1) {
    cache.conn = mongoose;
    return cache.conn;
  }

  if (!cache.promise) {
    const { MONGODB_URI } = getEnv();
    if (!MONGODB_URI) {
      throw new Error('MONGODB_URI is not configured.');
    }
    mongoose.set('strictQuery', true);

    cache.promise = mongoose
      .connect(MONGODB_URI, {
        serverSelectionTimeoutMS: 12000,
        socketTimeoutMS: 45000,
        maxPoolSize: process.env.VERCEL ? 5 : 20,
        bufferCommands: false,
      })
      .then((m) => {
        cache.conn = m;
        m.connection.on('error', (err) => {
          console.error('[MAYA DB] MongoDB connection error:', err.message);
        });
        m.connection.on('disconnected', () => {
          cache.conn = null;
          cache.promise = null;
        });
        return m;
      })
      .catch((err) => {
        cache.conn = null;
        cache.promise = null;
        throw err;
      });
  }

  cache.conn = await cache.promise;
  return cache.conn;
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  cache.conn = null;
  cache.promise = null;
}

export function getDatabaseStatus(): string {
  const states: Record<number, string> = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return states[mongoose.connection.readyState] || 'unknown';
}
