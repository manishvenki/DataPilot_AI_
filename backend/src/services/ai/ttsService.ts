import crypto from 'crypto';
import { getEnv } from '../../config/env.js';
import {
  getLanguageInfo,
  SUPPORTED_LANGUAGES,
  type LanguageConfig,
} from '../../config/languages.js';
import { getCandidateGeminiTtsModels, getGeminiClient } from './geminiService.js';
import { formatTextForSpeech } from './mayaAssistant.js';

export interface TtsSynthesizeOptions {
  voice?: string;
}

export interface TtsSynthesizeResult {
  audioBuffer: Buffer;
  mimeType: string;
  provider: string;
  language: string;
  locale: string;
  truncated: boolean;
  cached: boolean;
}

export interface ServerTtsStatus {
  available: boolean;
  provider: string;
  supportedLanguages: Array<{
    code: string;
    name: string;
    locale: string;
    available: boolean;
    note?: string;
  }>;
  message: string;
}

export interface ServerTtsProvider {
  readonly name: string;
  isConfigured(): boolean;
  getStatus(): ServerTtsStatus;
  synthesize(text: string, languageCode: string, options?: TtsSynthesizeOptions): Promise<TtsSynthesizeResult>;
}

const MAX_TTS_CHARS = 2400;
const MAX_CACHE_ENTRIES = 24;

function parsePcmSampleRate(mimeType?: string): number {
  if (!mimeType) return 24000;
  const match = mimeType.match(/rate=(\d+)/i);
  const parsed = match ? parseInt(match[1], 10) : NaN;
  return Number.isFinite(parsed) && parsed >= 8000 && parsed <= 48000 ? parsed : 24000;
}

/**
 * Wraps raw signed 16-bit little-endian mono PCM audio in a standard RIFF WAV container
 * so HTML5 <audio> can play it natively in every browser without external dependencies.
 */
export function pcm16MonoToWav(pcmBuffer: Buffer, sampleRate = 24000): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);

  return Buffer.concat([header, pcmBuffer]);
}

function buildTtsPrompt(lang: LanguageConfig, text: string): string {
  if (lang.code === 'la') {
    return `Read the following Latin text aloud clearly with natural ecclesiastical/classical Latin pronunciation. Do not translate or add any commentary:\n\n${text}`;
  }
  return `Say exactly the following ${lang.name} text aloud naturally in ${lang.name} (${lang.locale}). Do not translate or add commentary:\n\n${text}`;
}

export class GeminiServerTtsProvider implements ServerTtsProvider {
  readonly name = 'gemini-tts';
  private cache = new Map<string, Omit<TtsSynthesizeResult, 'cached'>>();

  isConfigured(): boolean {
    const env = getEnv();
    return env.EXTERNAL_TTS_PROVIDER === 'gemini' && Boolean(env.GEMINI_API_KEY);
  }

  getStatus(): ServerTtsStatus {
    const available = this.isConfigured();
    return {
      available,
      provider: available ? this.name : 'none',
      supportedLanguages: SUPPORTED_LANGUAGES.map((l) => ({
        code: l.code,
        name: l.name,
        locale: l.locale,
        available,
        note: l.availabilityNote,
      })),
      message: available
        ? 'Neural multilingual TTS fallback is ready for all 9 supported languages.'
        : 'External backend TTS is not configured. Browser-installed voices will be used when available.',
    };
  }

  private trimCache(): void {
    while (this.cache.size > MAX_CACHE_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (!oldestKey) break;
      this.cache.delete(oldestKey);
    }
  }

  async synthesize(
    text: string,
    languageCode: string,
    options: TtsSynthesizeOptions = {}
  ): Promise<TtsSynthesizeResult> {
    if (!this.isConfigured()) {
      throw new Error('External speech synthesis provider is not configured on the server.');
    }

    const lang = getLanguageInfo(languageCode);
    const cleaned = formatTextForSpeech(text);
    if (!cleaned) {
      throw new Error('No speakable text provided for speech synthesis.');
    }

    const truncated = cleaned.length > MAX_TTS_CHARS;
    const speakText = truncated ? `${cleaned.slice(0, MAX_TTS_CHARS).trim()}...` : cleaned;
    const env = getEnv();
    const voiceName = options.voice || lang.geminiTtsVoiceName || env.GEMINI_TTS_VOICE || 'Kore';

    const cacheKey = crypto
      .createHash('sha256')
      .update(`${lang.code}:${voiceName}:${speakText}`)
      .digest('hex');

    const cached = this.cache.get(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const ai = getGeminiClient();
    const prompt = buildTtsPrompt(lang, speakText);
    const candidateModels = getCandidateGeminiTtsModels();
    let lastErr: unknown = null;
    let sawRateLimit = false;

    for (const model of candidateModels) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [{ parts: [{ text: prompt }] }],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        });

        const inlinePart = response.candidates?.[0]?.content?.parts?.find(
          (p) => p.inlineData?.data
        )?.inlineData;

        if (!inlinePart?.data) {
          throw new Error('TTS model returned an empty audio payload.');
        }

        const rawAudio = Buffer.from(inlinePart.data, 'base64');
        const rawMime = (inlinePart.mimeType || 'audio/L16;codec=pcm;rate=24000').toLowerCase();

        let audioBuffer: Buffer;
        let mimeType: string;

        if (rawMime.includes('wav')) {
          audioBuffer = rawAudio;
          mimeType = 'audio/wav';
        } else if (rawMime.includes('mpeg') || rawMime.includes('mp3')) {
          audioBuffer = rawAudio;
          mimeType = 'audio/mpeg';
        } else if (rawMime.includes('ogg')) {
          audioBuffer = rawAudio;
          mimeType = 'audio/ogg';
        } else {
          // Default Gemini TTS output is signed 16-bit little-endian mono PCM
          const sampleRate = parsePcmSampleRate(inlinePart.mimeType);
          audioBuffer = pcm16MonoToWav(rawAudio, sampleRate);
          mimeType = 'audio/wav';
        }

        const result: Omit<TtsSynthesizeResult, 'cached'> = {
          audioBuffer,
          mimeType,
          provider: `gemini-tts:${model}`,
          language: lang.code,
          locale: lang.locale,
          truncated,
        };

        this.cache.set(cacheKey, result);
        this.trimCache();

        return { ...result, cached: false };
      } catch (err: unknown) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (/429|quota|rate limit|resource_exhausted/i.test(msg)) {
          sawRateLimit = true;
        }
      }
    }

    if (sawRateLimit) {
      const rateErr = new Error(
        `Voice synthesis rate limit reached for ${lang.name}. Please wait a few seconds and try again.`
      );
      (rateErr as Error & { statusCode?: number }).statusCode = 429;
      throw rateErr;
    }

    const detail = lastErr instanceof Error ? lastErr.message : '';
    if (/401|403|api key/i.test(detail)) {
      const authErr = new Error('Voice synthesis provider authentication failed. Please check server configuration.');
      (authErr as Error & { statusCode?: number }).statusCode = 502;
      throw authErr;
    }

    const fallbackErr = new Error(
      `Unable to generate ${lang.name} (${lang.locale}) speech right now. Please try again later or install a local ${lang.name} browser voice.`
    );
    (fallbackErr as Error & { statusCode?: number }).statusCode = 502;
    throw fallbackErr;
  }
}

export const serverTtsService: ServerTtsProvider = new GeminiServerTtsProvider();
