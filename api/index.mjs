import { createApp } from '../backend/dist/app.js';

const globalForApp = globalThis;
if (!globalForApp.__mayaExpressApp) {
  process.env.VERCEL = process.env.VERCEL || '1';
  globalForApp.__mayaExpressApp = createApp();
}

export default function handler(req, res) {
  return globalForApp.__mayaExpressApp(req, res);
}
