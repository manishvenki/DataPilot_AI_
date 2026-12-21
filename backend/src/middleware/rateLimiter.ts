import rateLimit from 'express-rate-limit';
import { getEnv } from '../config/env.js';

export function createApiRateLimiter() {
  const { RATE_LIMIT_WINDOW_MS, RATE_LIMIT_MAX_REQUESTS } = getEnv();
  return rateLimit({
    windowMs: RATE_LIMIT_WINDOW_MS,
    max: RATE_LIMIT_MAX_REQUESTS,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Too many requests from this client. Please wait a moment and try again.',
    },
  });
}

export function createAiRateLimiter() {
  return rateLimit({
    windowMs: 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'AI request rate limit reached. Please pause briefly before sending more queries.',
    },
  });
}
