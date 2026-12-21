import Groq, { toFile } from 'groq-sdk';
import { getEnv } from '../../config/env.js';
import { SpeechToTextProvider, TranscriptionResult } from './aiProvider.js';

let groqClient: Groq | null = null;

function getGroqClient(): Groq {
  const { GROQ_API_KEY } = getEnv();
  if (!GROQ_API_KEY) {
    throw new Error('GROQ_API_KEY is not configured.');
  }
  if (!groqClient) {
    groqClient = new Groq({ apiKey: GROQ_API_KEY });
  }
  return groqClient;
}

export class GroqWhisperProvider implements SpeechToTextProvider {
  async transcribe(
    buffer: Buffer,
    filename: string,
    mimeType: string,
    language?: string
  ): Promise<TranscriptionResult> {
    const groq = getGroqClient();
    const { GROQ_WHISPER_MODEL } = getEnv();

    const safeName = filename && filename.includes('.') ? filename : 'voice-recording.webm';
    const file = await toFile(buffer, safeName, { type: mimeType || 'audio/webm' });

    const params: {
      file: Awaited<ReturnType<typeof toFile>>;
      model: string;
      response_format: 'verbose_json';
      language?: string;
    } = {
      file,
      model: GROQ_WHISPER_MODEL || 'whisper-large-v3-turbo',
      response_format: 'verbose_json',
    };

    // Only pass language hint if not Latin (Whisper handles Latin best with auto-detect or explicit if supported)
    if (language && language !== 'auto' && language !== 'la') {
      params.language = language;
    }

    const result = await groq.audio.transcriptions.create(params);
    const verbose = result as unknown as { text?: string; language?: string };

    return {
      text: (verbose.text || '').trim(),
      detectedLanguage: verbose.language || language || 'en',
      provider: `groq:${GROQ_WHISPER_MODEL || 'whisper-large-v3-turbo'}`,
    };
  }
}

export const speechToTextService: SpeechToTextProvider = new GroqWhisperProvider();

export async function groqFastInference(prompt: string, systemPrompt?: string): Promise<string> {
  const groq = getGroqClient();
  const { GROQ_CHAT_MODEL } = getEnv();
  const response = await groq.chat.completions.create({
    model: GROQ_CHAT_MODEL || 'openai/gpt-oss-20b',
    messages: [
      ...(systemPrompt ? [{ role: 'system' as const, content: systemPrompt }] : []),
      { role: 'user' as const, content: prompt },
    ],
    temperature: 0.2,
    max_tokens: 1024,
  });
  return (response.choices[0]?.message?.content || '').trim();
}

export async function groqTestConnection(): Promise<{ ok: boolean; whisperAvailable: boolean; error?: string }> {
  try {
    const groq = getGroqClient();
    const { GROQ_WHISPER_MODEL } = getEnv();
    const models = await groq.models.list();
    const whisperAvailable = models.data.some((m) => m.id === (GROQ_WHISPER_MODEL || 'whisper-large-v3-turbo'));
    return { ok: true, whisperAvailable };
  } catch (err) {
    return { ok: false, whisperAvailable: false, error: err instanceof Error ? err.message : 'Unknown Groq error' };
  }
}
