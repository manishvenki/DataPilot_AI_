import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { getEnv } from './config/env.js';
import { connectDatabase, getDatabaseStatus } from './config/db.js';
import { createApiRateLimiter } from './middleware/rateLimiter.js';
import { errorHandler, requestLogger } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import datasetRoutes from './routes/datasetRoutes.js';
import scanRoutes from './routes/scanRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import generateRoutes from './routes/generateRoutes.js';
import assistantRoutes from './routes/assistantRoutes.js';
import historyRoutes from './routes/historyRoutes.js';

function getAllowedOrigins(clientUrl: string): Set<string> {
  const origins = new Set<string>();
  for (const raw of clientUrl.split(',')) {
    const trimmed = raw.trim().replace(/\/+$/, '');
    if (trimmed) origins.add(trimmed);
  }
  const vercelHosts = [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ];
  for (const host of vercelHosts) {
    if (host) {
      const normalized = host.startsWith('http') ? host : `https://${host}`;
      origins.add(normalized.replace(/\/+$/, ''));
    }
  }
  return origins;
}

export function createApp() {
  const env = getEnv();
  const app = express();

  // Required behind Vercel / reverse proxies so rate limiting reads client IP accurately
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = getAllowedOrigins(env.CLIENT_URL);

  app.use(
    cors({
      origin: (origin, cb) => {
        // Allow same-origin / server-to-server requests with no Origin header
        if (!origin) return cb(null, true);
        const normalized = origin.replace(/\/+$/, '');
        if (allowedOrigins.has(normalized)) {
          return cb(null, true);
        }
        // Only allow localhost origins in non-production environments
        if (
          env.NODE_ENV !== 'production' &&
          (normalized.startsWith('http://localhost:') || normalized.startsWith('http://127.0.0.1:'))
        ) {
          return cb(null, true);
        }
        return cb(new Error('Not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: process.env.VERCEL ? '4mb' : '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: process.env.VERCEL ? '4mb' : '25mb' }));
  app.use(requestLogger);
  app.use('/api', createApiRateLimiter());

  app.get('/api/health', async (_req, res) => {
    let dbStatus = getDatabaseStatus();
    if (dbStatus !== 'connected') {
      try {
        await connectDatabase();
        dbStatus = getDatabaseStatus();
      } catch {
        dbStatus = 'disconnected';
      }
    }
    const isHealthy = dbStatus === 'connected';
    res.status(isHealthy ? 200 : 503).json({
      status: isHealthy ? 'ok' : 'degraded',
      service: 'MAYA – AI DataPilot',
      database: dbStatus,
      environment: process.env.VERCEL ? 'vercel-serverless' : env.NODE_ENV,
      aiConfigured: Boolean(env.GEMINI_API_KEY),
      voiceConfigured: Boolean(env.GROQ_API_KEY),
      ttsFallbackConfigured: env.EXTERNAL_TTS_PROVIDER === 'gemini' && Boolean(env.GEMINI_API_KEY),
      timestamp: new Date().toISOString(),
    });
  });

  // Ensure MongoDB connection is active before handling API routes (serverless-safe cached pool)
  app.use('/api', async (_req, res, next) => {
    try {
      await connectDatabase();
      next();
    } catch (err) {
      console.error('[MAYA DB] Connection unavailable:', err instanceof Error ? err.message : 'Unknown error');
      res.status(503).json({ error: 'Unable to load your saved data right now. Please try again shortly.' });
    }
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
