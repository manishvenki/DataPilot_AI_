import Groq, { toFile } from 'groq-sdk';
import { getEnv } from '../../config/env.js';
import { getLanguageInfo, SpeechToTextProvider, TranscriptionResult } from './aiProvider.js';

let groqClient: Groq | null = null;

function getGroqClient(): Groq {
  const { GROQ_API_KEY } = getEnv();
  if (!GROQ_API_KEY) {
    throw new Error('Speech recognition service is not configured on this server.');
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
    if (!buffer || buffer.length < 100) {
      throw new Error('Audio recording is empty or too short. Please try speaking again.');
    }

    const groq = getGroqClient();
    const { GROQ_WHISPER_MODEL } = getEnv();
    const model = GROQ_WHISPER_MODEL || 'whisper-large-v3-turbo';
    const langConfig = getLanguageInfo(language);

    const safeName = filename && filename.includes('.') ? filename : 'voice-recording.webm';
    const file = await toFile(buffer, safeName, { type: mimeType || 'audio/webm' });

    // IMPORTANT: Always use /audio/transcriptions (NOT /audio/translations) so the
    // original spoken language is preserved and never silently translated to English.
    const params: {
      file: Awaited<ReturnType<typeof toFile>>;
      model: string;
      response_format: 'verbose_json';
      language?: string;
      prompt?: string;
    } = {
      file,
      model,
      response_format: 'verbose_json',
    };

    if (language && language !== 'auto' && langConfig.whisperExplicitLanguage) {
      params.language = langConfig.whisperCode;
    } else if (langConfig.code === 'la') {
      // Guide Whisper gently toward Latin orthography without forcing an unsupported language tag
      params.prompt = 'Lingua Latina. Quot columnae in dataset sunt?';
    }

    try {
      const result = await groq.audio.transcriptions.create(params);
      const verbose = result as unknown as { text?: string; language?: string };
      const text = (verbose.text || '').trim();

      return {
        text,
        detectedLanguage: verbose.language || langConfig.code,
        requestedLanguage: langConfig.code,
        locale: langConfig.recognitionLocale,
        provider: `groq:${model}`,
      };
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 401 || status === 403) {
        throw new Error('Speech recognition credentials are invalid. Please contact your administrator.');
      }
      if (status === 429) {
        throw new Error('Speech recognition rate limit reached. Please wait a moment and try again.');
      }
      throw new Error('Speech transcription failed. Please check your connection and try again.');
    }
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
