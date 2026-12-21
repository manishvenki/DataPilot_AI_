import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import multer from 'multer';

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    if (process.env.NODE_ENV !== 'test') {
      console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} ${res.statusCode} (${duration}ms)`);
    }
  });
  next();
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    const tooLarge = err.code === 'LIMIT_FILE_SIZE';
    res.status(tooLarge ? 413 : 400).json({
      error: tooLarge
        ? process.env.VERCEL
          ? 'Uploaded file exceeds the 4.2 MB cloud upload limit. Please use a smaller file.'
          : 'Uploaded file exceeds maximum allowed size.'
        : err.message,
    });
    return;
  }

  if (err instanceof Error) {
    const status = (err as Error & { statusCode?: number }).statusCode || 500;
    const isInternalDriverError = /mongo|mongoose|cast to objectid|econnrefused|enotfound|api_key|jwt/i.test(err.message);
    const message =
      status >= 500 && (process.env.NODE_ENV === 'production' || isInternalDriverError)
        ? 'Something went wrong while processing your request. Please try again.'
        : err.message;
    if (status >= 500 && process.env.NODE_ENV !== 'test') {
      console.error('[MAYA Error]', err.message);
    }
    res.status(status).json({ error: message });
    return;
  }

  res.status(500).json({ error: 'An unexpected error occurred.' });
}
