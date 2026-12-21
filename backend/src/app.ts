import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { getEnv } from './config/env.js';
import { getDatabaseStatus } from './config/db.js';
import { createApiRateLimiter } from './middleware/rateLimiter.js';
import { errorHandler, requestLogger } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import datasetRoutes from './routes/datasetRoutes.js';
import scanRoutes from './routes/scanRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import generateRoutes from './routes/generateRoutes.js';
import assistantRoutes from './routes/assistantRoutes.js';
import historyRoutes from './routes/historyRoutes.js';

export function createApp() {
  const env = getEnv();
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        const allowed = env.CLIENT_URL.split(',').map((s) => s.trim());
        if (allowed.includes(origin) || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
          return cb(null, true);
        }
        return cb(new Error('Not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));
  app.use(requestLogger);
  app.use('/api', createApiRateLimiter());

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'MAYA – AI DataPilot',
      database: getDatabaseStatus(),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/datasets', datasetRoutes);
  app.use('/api/scans', scanRoutes);
  app.use('/api/dashboards', dashboardRoutes);
  app.use('/api/generate', generateRoutes);
  app.use('/api/assistant', assistantRoutes);
  app.use('/api/history', historyRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Requested resource was not found.' });
  });

  app.use(errorHandler);
  return app;
}
