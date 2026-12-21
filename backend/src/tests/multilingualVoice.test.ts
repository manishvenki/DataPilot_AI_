import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import {
  SUPPORTED_LANGUAGES,
  getLanguageInfo,
  isSupportedLanguage,
  buildLanguageResponseDirective,
} from '../config/languages.js';
import { buildMayaSystemInstruction } from '../services/ai/aiProvider.js';
import { pcm16MonoToWav, serverTtsService } from '../services/ai/ttsService.js';
import { formatTextForSpeech } from '../services/ai/mayaAssistant.js';
import { User } from '../models/User.js';
import * as dbModule from '../config/db.js';
import { createApp } from '../app.js';
import { getEnv } from '../config/env.js';

describe('MAYA Multilingual Voice Config & TTS Backend', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('defines all 9 required languages with exact locales and fallback strategies', () => {
    const expected = [
      ['en', 'en-US'],
      ['ta', 'ta-IN'],
      ['te', 'te-IN'],
      ['hi', 'hi-IN'],
      ['ml', 'ml-IN'],
      ['zh', 'zh-CN'],
      ['la', 'la'],
      ['es', 'es-ES'],
      ['ru', 'ru-RU'],
    ];
    expect(SUPPORTED_LANGUAGES.map((l) => [l.code, l.locale])).toEqual(expected);

    // Lookup works by code, locale, or full name
    expect(getLanguageInfo('ta-IN').code).toBe('ta');
    expect(getLanguageInfo('Telugu').locale).toBe('te-IN');
    expect(isSupportedLanguage('hi')).toBe(true);
    expect(isSupportedLanguage('xx-INVALID')).toBe(false);
  });

  it('builds strict multilingual system instructions without English auto-switching', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const instruction = buildMayaSystemInstruction(lang.code);
      expect(instruction).toContain('Never automatically switch to English unless the user explicitly requests it.');
      expect(instruction).toContain(lang.name);
      expect(instruction).toContain(lang.locale);
      const directive = buildLanguageResponseDirective(lang);
      expect(directive).toContain(lang.locale);
    }
  });

  it('wraps raw 24kHz mono 16-bit PCM into a valid WAV container', () => {
    const pcm = Buffer.alloc(4800, 0); // 0.1s of silence at 24kHz 16-bit mono
    const wav = pcm16MonoToWav(pcm, 24000);
    expect(wav.length).toBe(44 + pcm.length);
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
    expect(wav.toString('ascii', 8, 12)).toBe('WAVE');
    expect(wav.toString('ascii', 12, 16)).toBe('fmt ');
    expect(wav.readUInt32LE(24)).toBe(24000);
    expect(wav.readUInt16LE(22)).toBe(1);
    expect(wav.readUInt16LE(34)).toBe(16);
    expect(wav.toString('ascii', 36, 40)).toBe('data');
    expect(wav.readUInt32LE(40)).toBe(pcm.length);
  });

  it('preserves multilingual Unicode characters and punctuation in speech text sanitizer', () => {
    expect(formatTextForSpeech('**எண்ணிக்கை:** `60`')).toBe('எண்ணிக்கை: 60');
    expect(formatTextForSpeech('నా డేటాసెట్‌లో **60** కాలమ్‌లు ఉన్నాయి.')).toBe('నా డేటాసెట్‌లో 60 కాలమ్‌లు ఉన్నాయి.');
    expect(formatTextForSpeech('എന്റെ ഡാറ്റാസെറ്റിൽ **60** കോളങ്ങളുണ്ട്.')).toBe('എന്റെ ഡാറ്റാസെറ്റിൽ 60 കോളങ്ങളുണ്ട്.');
    expect(formatTextForSpeech('¿Cuántas columnas? **60**.')).toBe('¿Cuántas columnas? 60.');
    expect(formatTextForSpeech('Quot columnae sunt? **60**.')).toBe('Quot columnae sunt? 60.');
  });

  it('exposes TTS status and rejects unsupported languages on /api/assistant/tts/speak without leaking secrets', async () => {
    vi.spyOn(dbModule, 'connectDatabase').mockResolvedValue({} as never);
    vi.spyOn(User, 'findById').mockResolvedValue({
      _id: '000000000000000000000001',
      email: 'test@maya.local',
      role: 'analyst',
      name: 'Test User',
      preferredLanguage: 'en',
    } as never);

    const app = createApp();
    const token = jwt.sign(
      {
        sub: '000000000000000000000001',
        email: 'test@maya.local',
        role: 'analyst',
        name: 'Test User',
      },
      getEnv().JWT_SECRET
    );

    const statusRes = await request(app)
      .get('/api/assistant/tts/status')
      .set('Authorization', `Bearer ${token}`);

    expect(statusRes.status).toBe(200);
    expect(statusRes.body.supportedLanguages.length).toBe(9);
    expect(JSON.stringify(statusRes.body)).not.toContain('AIza');
    expect(JSON.stringify(statusRes.body)).not.toContain('gsk_');
    expect(statusRes.body.available).toBe(serverTtsService.isConfigured());

    const invalidRes = await request(app)
      .post('/api/assistant/tts/speak')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Hello', language: 'xx-nope' });

    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error).toContain('Unsupported language');
  });
});
