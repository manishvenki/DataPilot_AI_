import multer from 'multer';
import path from 'path';
import { getEnv } from '../config/env.js';

const ALLOWED_DATASET_EXTENSIONS = new Set(['.csv', '.xlsx', '.xls', '.json']);
const ALLOWED_AUDIO_EXTENSIONS = new Set(['.webm', '.wav', '.mp3', '.m4a', '.ogg', '.flac', '.mp4', '.mpeg']);

export function createDatasetUploadMiddleware() {
  const { MAX_FILE_SIZE_MB } = getEnv();
  const limitMb = process.env.VERCEL ? Math.min(MAX_FILE_SIZE_MB, 4.2) : MAX_FILE_SIZE_MB;
  return multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: Math.floor(limitMb * 1024 * 1024),
      files: 1,
    },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (!ALLOWED_DATASET_EXTENSIONS.has(ext)) {
        cb(new Error('Unsupported dataset file format. Allowed formats: CSV, XLSX, XLS, JSON.'));
        return;
      }
      cb(null, true);
    },
  });
}

export function createAudioUploadMiddleware() {
  const maxAudioBytes = process.env.VERCEL ? Math.floor(4.2 * 1024 * 1024) : 20 * 1024 * 1024;
  return multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxAudioBytes,
      files: 1,
    },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '.webm').toLowerCase();
      if (file.mimetype.startsWith('audio/') || file.mimetype === 'video/webm' || ALLOWED_AUDIO_EXTENSIONS.has(ext)) {
        cb(null, true);
        return;
      }
      cb(new Error('Unsupported audio format for speech transcription.'));
    },
  });
}
