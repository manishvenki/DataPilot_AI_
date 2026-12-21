import { validateStartupEnv } from './config/env.js';
import { connectDatabase } from './config/db.js';
import { createApp } from './app.js';

async function bootstrap() {
  const env = validateStartupEnv();
  await connectDatabase();
  const app = createApp();

  app.listen(env.PORT, () => {
    console.log(`[MAYA] AI DataPilot backend running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });
}

bootstrap().catch((err) => {
  console.error('[MAYA] Fatal startup error:', err);
  process.exit(1);
});
