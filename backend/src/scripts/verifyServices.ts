import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';
import { GoogleGenAI } from '@google/genai';
import Groq from 'groq-sdk';

async function check() {
  console.log('--- 1. MongoDB Atlas ---');
  try {
    await mongoose.connect(process.env.MONGODB_URI!, { serverSelectionTimeoutMS: 8000 });
    console.log('MongoDB CONNECTED! DB:', mongoose.connection.name);
    await mongoose.disconnect();
  } catch (e: unknown) {
    console.error('MongoDB FAILED:', (e as Error).message);
  }

  console.log('--- 2. Gemini API ---');
  for (const mode of ['vertex', 'ai_studio'] as const) {
    for (const model of [process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash']) {
      try {
        const ai = mode === 'vertex'
          ? new GoogleGenAI({ vertexai: true, apiKey: process.env.GEMINI_API_KEY })
          : new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        const res = await ai.models.generateContent({ model, contents: 'Reply with OK only.' });
        console.log('Gemini SUCCESS:', mode, model, '->', (res.text || '').trim());
        break;
      } catch (e: unknown) {
        const err = e as { status?: number; message?: string };
        console.log('Gemini attempt failed:', mode, model, '->', err.status || '', (err.message || '').slice(0, 160));
      }
    }
  }

  console.log('--- 3. Groq API ---');
  try {
    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
    const chat = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      messages: [{ role: 'user', content: 'Reply with OK only.' }],
      max_tokens: 10,
    });
    console.log('Groq Chat SUCCESS:', chat.choices[0]?.message?.content?.trim());
    const models = await groq.models.list();
    const hasWhisper = models.data.some((m) => m.id === (process.env.GROQ_WHISPER_MODEL || 'whisper-large-v3-turbo'));
    console.log('Groq Whisper available:', hasWhisper);
  } catch (e: unknown) {
    console.error('Groq FAILED:', (e as Error).message);
  }
  process.exit(0);
}

check();
