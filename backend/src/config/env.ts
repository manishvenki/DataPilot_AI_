import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const envSchema = z.object({
  GEMINI_API_KEY: z.string().min(1, 'GEMINI_API_KEY is required for MAYA primary AI').optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  GEMINI_TTS_MODEL: z.string().default('gemini-2.5-flash-preview-tts'),
  GEMINI_TTS_VOICE: z.string().default('Kore'),
  EXTERNAL_TTS_PROVIDER: z.enum(['gemini', 'none']).default('gemini'),
  GROQ_API_KEY: z.string().optional().default(''),
  GROQ_WHISPER_MODEL: z.string().default('whisper-large-v3-turbo'),
  GROQ_CHAT_MODEL: z.string().default('openai/gpt-oss-20b'),
  PIPER_VOICE_MODEL_PATH: z.string().default('./models/en_US-lessac-medium.onnx'),
  MONGODB_URI: z.string().optional().default(''),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters').default('maya-datapilot-default-dev-secret-2026'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  MAX_FILE_SIZE_MB: z.coerce.number().positive().default(25),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().positive().default(900000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().positive().default(300),
});

export type EnvConfig = z.infer<typeof envSchema>;

let cachedEnv: EnvConfig | null = null;

export function getEnv(): EnvConfig {
  if (cachedEnv) return cachedEnv;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const missing = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    console.error(`[MAYA Config] Invalid or missing environment configuration:\n${missing}`);
    throw new Error(`Invalid environment configuration:\n${missing}`);
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

export function validateStartupEnv(): EnvConfig {
  const cfg = getEnv();
  const warnings: string[] = [];
  if (!cfg.MONGODB_URI) {
    warnings.push('MONGODB_URI is not configured. Database-backed features will be unavailable until set.');
  }
  if (!cfg.GEMINI_API_KEY) {
    warnings.push('GEMINI_API_KEY is not configured. Primary Gemini intelligence will be limited.');
  }
  if (!cfg.GROQ_API_KEY) {
    warnings.push('GROQ_API_KEY is not configured. Whisper speech-to-text and Groq fast inference will be unavailable.');
  }
  if (cfg.JWT_SECRET === 'maya-datapilot-default-dev-secret-2026' && cfg.NODE_ENV === 'production') {
    warnings.push('Default JWT_SECRET detected in production. Set a strong JWT_SECRET in backend/.env.');
  }
  if (warnings.length > 0) {
    console.warn('[MAYA Config] Startup warnings:\n' + warnings.map((w) => `  - ${w}`).join('\n'));
  }
  return cfg;
}
