export type SupportedLanguageCode = 'en' | 'ta' | 'te' | 'hi' | 'ml' | 'zh' | 'la' | 'es' | 'ru';

export type VoiceSelectionStrategy =
  | 'exact_locale_then_lang_prefix_then_backend'
  | 'backend_first_then_exact_locale';

export type FallbackStrategy = 'backend_gemini_tts' | 'none_with_warning';

export interface LanguageConfig {
  code: SupportedLanguageCode;
  name: string;
  nativeName: string;
  locale: string;
  /** Alias preserved for backwards compatibility with existing routes/clients */
  speechLocale: string;
  translationSupported: boolean;
  recognitionLocale: string;
  synthesisLocale: string;
  whisperCode: string;
  /** Whether to explicitly pass `language` to Groq Whisper transcriptions */
  whisperExplicitLanguage: boolean;
  voiceSelectionStrategy: VoiceSelectionStrategy;
  fallbackStrategy: FallbackStrategy;
  preferredVoiceHints: string[];
  geminiTtsVoiceName: string;
  availabilityNote?: string;
}

export const SUPPORTED_LANGUAGES: LanguageConfig[] = [
  {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    locale: 'en-US',
    speechLocale: 'en-US',
    translationSupported: true,
    recognitionLocale: 'en-US',
    synthesisLocale: 'en-US',
    whisperCode: 'en',
    whisperExplicitLanguage: true,
    voiceSelectionStrategy: 'exact_locale_then_lang_prefix_then_backend',
    fallbackStrategy: 'backend_gemini_tts',
    preferredVoiceHints: ['google us english', 'microsoft aria', 'microsoft zira', 'samantha', 'natural'],
    geminiTtsVoiceName: 'Kore',
  },
  {
    code: 'ta',
    name: 'Tamil',
    nativeName: 'தமிழ்',
    locale: 'ta-IN',
    speechLocale: 'ta-IN',
    translationSupported: true,
    recognitionLocale: 'ta-IN',
    synthesisLocale: 'ta-IN',
    whisperCode: 'ta',
    whisperExplicitLanguage: true,
    voiceSelectionStrategy: 'exact_locale_then_lang_prefix_then_backend',
    fallbackStrategy: 'backend_gemini_tts',
    preferredVoiceHints: ['google தமிழ்', 'pallavi', 'valluvar', 'tamil', 'ta-in'],
    geminiTtsVoiceName: 'Kore',
    availabilityNote: 'Uses native browser Tamil voice when available, or MAYA neural TTS fallback (ta-IN).',
  },
  {
    code: 'te',
    name: 'Telugu',
    nativeName: 'తెలుగు',
    locale: 'te-IN',
    speechLocale: 'te-IN',
    translationSupported: true,
    recognitionLocale: 'te-IN',
    synthesisLocale: 'te-IN',
    whisperCode: 'te',
    whisperExplicitLanguage: true,
    voiceSelectionStrategy: 'exact_locale_then_lang_prefix_then_backend',
    fallbackStrategy: 'backend_gemini_tts',
    preferredVoiceHints: ['google తెలుగు', 'shruti', 'mohan', 'telugu', 'te-in'],
    geminiTtsVoiceName: 'Kore',
    availabilityNote: 'Uses native browser Telugu voice when available, or MAYA neural TTS fallback (te-IN).',
  },
  {
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    locale: 'hi-IN',
    speechLocale: 'hi-IN',
    translationSupported: true,
    recognitionLocale: 'hi-IN',
    synthesisLocale: 'hi-IN',
    whisperCode: 'hi',
    whisperExplicitLanguage: true,
    voiceSelectionStrategy: 'exact_locale_then_lang_prefix_then_backend',
    fallbackStrategy: 'backend_gemini_tts',
    preferredVoiceHints: ['google हिन्दी', 'swara', 'madhur', 'kalpana', 'hemant', 'hindi', 'hi-in'],
    geminiTtsVoiceName: 'Kore',
    availabilityNote: 'Uses native browser Hindi voice when available, or MAYA neural TTS fallback (hi-IN).',
  },
  {
    code: 'ml',
    name: 'Malayalam',
    nativeName: 'മലയാളം',
    locale: 'ml-IN',
    speechLocale: 'ml-IN',
    translationSupported: true,
    recognitionLocale: 'ml-IN',
    synthesisLocale: 'ml-IN',
    whisperCode: 'ml',
    whisperExplicitLanguage: true,
    voiceSelectionStrategy: 'exact_locale_then_lang_prefix_then_backend',
    fallbackStrategy: 'backend_gemini_tts',
    preferredVoiceHints: ['google മലയാളം', 'sobhana', 'midhun', 'malayalam', 'ml-in'],
    geminiTtsVoiceName: 'Kore',
    availabilityNote: 'Uses native browser Malayalam voice when available, or MAYA neural TTS fallback (ml-IN).',
  },
  {
    code: 'zh',
    name: 'Chinese',
    nativeName: '中文',
    locale: 'zh-CN',
    speechLocale: 'zh-CN',
    translationSupported: true,
    recognitionLocale: 'zh-CN',
    synthesisLocale: 'zh-CN',
    whisperCode: 'zh',
    whisperExplicitLanguage: true,
    voiceSelectionStrategy: 'exact_locale_then_lang_prefix_then_backend',
    fallbackStrategy: 'backend_gemini_tts',
    preferredVoiceHints: ['google 普通话', 'xiaoxiao', 'yunxi', 'huihui', 'yaoyao', 'ting-ting', 'chinese', 'zh-cn'],
    geminiTtsVoiceName: 'Kore',
    availabilityNote: 'Uses native browser Mandarin Chinese voice when available, or MAYA neural TTS fallback (zh-CN).',
  },
  {
    code: 'la',
    name: 'Latin',
    nativeName: 'Latina',
    locale: 'la',
    speechLocale: 'la',
    translationSupported: true,
    recognitionLocale: 'la',
    synthesisLocale: 'la',
    whisperCode: 'la',
    whisperExplicitLanguage: false,
    voiceSelectionStrategy: 'backend_first_then_exact_locale',
    fallbackStrategy: 'backend_gemini_tts',
    preferredVoiceHints: ['latin', 'latina'],
    geminiTtsVoiceName: 'Kore',
    availabilityNote:
      'Most browsers lack a native Latin voice. MAYA uses neural backend TTS for Latin pronunciation when available, and clearly warns if unavailable.',
  },
  {
    code: 'es',
    name: 'Spanish',
    nativeName: 'Español',
    locale: 'es-ES',
    speechLocale: 'es-ES',
    translationSupported: true,
    recognitionLocale: 'es-ES',
    synthesisLocale: 'es-ES',
    whisperCode: 'es',
    whisperExplicitLanguage: true,
    voiceSelectionStrategy: 'exact_locale_then_lang_prefix_then_backend',
    fallbackStrategy: 'backend_gemini_tts',
    preferredVoiceHints: ['google español', 'elvira', 'alvaro', 'helena', 'monica', 'spanish', 'es-es'],
    geminiTtsVoiceName: 'Kore',
    availabilityNote: 'Uses native browser Spanish voice when available, or MAYA neural TTS fallback (es-ES).',
  },
  {
    code: 'ru',
    name: 'Russian',
    nativeName: 'Русский',
    locale: 'ru-RU',
    speechLocale: 'ru-RU',
    translationSupported: true,
    recognitionLocale: 'ru-RU',
    synthesisLocale: 'ru-RU',
    whisperCode: 'ru',
    whisperExplicitLanguage: true,
    voiceSelectionStrategy: 'exact_locale_then_lang_prefix_then_backend',
    fallbackStrategy: 'backend_gemini_tts',
    preferredVoiceHints: ['google русский', 'svetlana', 'dmitry', 'irina', 'milena', 'russian', 'ru-ru'],
    geminiTtsVoiceName: 'Kore',
    availabilityNote: 'Uses native browser Russian voice when available, or MAYA neural TTS fallback (ru-RU).',
  },
];

export function findLanguageConfig(codeOrLocale?: string): LanguageConfig | undefined {
  if (!codeOrLocale) return undefined;
  const normalized = codeOrLocale.trim().toLowerCase().replace(/_/g, '-');
  const primary = normalized.split('-')[0];
  return (
    SUPPORTED_LANGUAGES.find((l) => l.code === normalized) ||
    SUPPORTED_LANGUAGES.find((l) => l.locale.toLowerCase() === normalized) ||
    SUPPORTED_LANGUAGES.find((l) => l.name.toLowerCase() === normalized) ||
    SUPPORTED_LANGUAGES.find((l) => l.code === primary)
  );
}

export function isSupportedLanguage(codeOrLocale?: string): boolean {
  return Boolean(findLanguageConfig(codeOrLocale));
}

export function getLanguageInfo(codeOrLocale?: string): LanguageConfig {
  return findLanguageConfig(codeOrLocale) || SUPPORTED_LANGUAGES[0];
}

export function buildLanguageResponseDirective(lang: LanguageConfig): string {
  if (lang.code === 'en') {
    return `Selected language: English (en-US). Respond entirely in natural, clear, conversational English. Ensure the response is well suited for both reading and speech.`;
  }
  if (lang.code === 'la') {
    return `Selected language: Latin (Latina, locale: la). Respond entirely in natural, clear Classical/Neo-Latin. Avoid unnecessary English words unless referring to exact technical identifiers, column names, numbers, dates, or proper names. Keep text and spoken output aligned with natural conversational clarity.`;
  }
  return `Selected language: ${lang.name} (${lang.nativeName}, locale: ${lang.locale}). Respond entirely in natural, fluent ${lang.name}. Avoid unnecessary English words when communicating in ${lang.name}, except exact dataset column names, proper names, dates, numbers, and unavoidable technical terms. Never automatically switch to English unless the user explicitly asks you to. Use natural conversational phrasing instead of robotic word-for-word translation.`;
}
