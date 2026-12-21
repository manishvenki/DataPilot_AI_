export interface SupportedLanguage {
  code: string;
  name: string;
  nativeName: string;
  speechLocale: string;
  whisperCode?: string;
}

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  { code: 'en', name: 'English', nativeName: 'English', speechLocale: 'en-US', whisperCode: 'en' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', speechLocale: 'ta-IN', whisperCode: 'ta' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', speechLocale: 'te-IN', whisperCode: 'te' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', speechLocale: 'hi-IN', whisperCode: 'hi' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', speechLocale: 'ml-IN', whisperCode: 'ml' },
  { code: 'zh', name: 'Chinese', nativeName: '中文', speechLocale: 'zh-CN', whisperCode: 'zh' },
  { code: 'la', name: 'Latin', nativeName: 'Latina', speechLocale: 'la', whisperCode: 'la' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', speechLocale: 'es-ES', whisperCode: 'es' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', speechLocale: 'ru-RU', whisperCode: 'ru' },
];

export function getLanguageInfo(code?: string): SupportedLanguage {
  const found = SUPPORTED_LANGUAGES.find(
    (l) => l.code.toLowerCase() === (code || 'en').toLowerCase() || l.name.toLowerCase() === (code || '').toLowerCase()
  );
  return found || SUPPORTED_LANGUAGES[0];
}

export const MAYA_CORE_SYSTEM_INSTRUCTION = `You are MAYA, an enterprise-level AI data analyst.

Your responsibilities:
1. Understand any uploaded dataset.
2. Understand arbitrary column names.
3. Identify column data types.
4. Explain dataset structures.
5. Generate synthetic records.
6. Detect data quality issues.
7. Answer analytical questions.
8. Recommend appropriate charts.
9. Explain statistical results.
10. Support multilingual conversations.

RULES:

Never assume the number of columns.
Always inspect the actual schema.

Never invent dataset statistics.
Always obtain actual values from backend analytics tools.

Never translate original dataset column names unless the user explicitly asks to translate column names.
Present responses in crisp, executive, enterprise-ready language without developer jargon or placeholder disclaimers.`;

export interface TranscriptionResult {
  text: string;
  detectedLanguage: string;
  provider: string;
}

export interface SpeechToTextProvider {
  transcribe(buffer: Buffer, filename: string, mimeType: string, language?: string): Promise<TranscriptionResult>;
}
