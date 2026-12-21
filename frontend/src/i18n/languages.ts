export type SupportedLanguageCode = 'en' | 'ta' | 'te' | 'hi' | 'ml' | 'zh' | 'la' | 'es' | 'ru';

export type VoiceSelectionStrategy =
  | 'exact_locale_then_lang_prefix_then_backend'
  | 'backend_first_then_exact_locale';

export type FallbackStrategy = 'backend_gemini_tts' | 'none_with_warning';

export interface LanguageOption {
  code: SupportedLanguageCode;
  name: string;
  nativeName: string;
  locale: string;
  /** Alias preserved for backwards compatibility */
  speechLocale: string;
  translationSupported: boolean;
  recognitionLocale: string;
  synthesisLocale: string;
  voiceSelectionStrategy: VoiceSelectionStrategy;
  fallbackStrategy: FallbackStrategy;
  preferredVoiceHints: string[];
  availabilityNote?: string;
  sampleQuestion: string;
}

export const LANGUAGES: LanguageOption[] = [
  {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    locale: 'en-US',
    speechLocale: 'en-US',
    translationSupported: true,
    recognitionLocale: 'en-US',
    synthesisLocale: 'en-US',
    voiceSelectionStrategy: 'exact_locale_then_lang_prefix_then_backend',
    fallbackStrategy: 'backend_gemini_tts',
    preferredVoiceHints: ['google us english', 'microsoft aria', 'microsoft zira', 'samantha', 'natural'],
    sampleQuestion: 'How many columns are in my dataset?',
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
    voiceSelectionStrategy: 'exact_locale_then_lang_prefix_then_backend',
    fallbackStrategy: 'backend_gemini_tts',
    preferredVoiceHints: ['google தமிழ்', 'pallavi', 'valluvar', 'tamil', 'ta-in'],
    availabilityNote: 'Uses native Tamil voice (ta-IN) when available, or MAYA neural TTS fallback.',
    sampleQuestion: 'என்னுடைய dataset-ல் எத்தனை columns இருக்கின்றன?',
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
    voiceSelectionStrategy: 'exact_locale_then_lang_prefix_then_backend',
    fallbackStrategy: 'backend_gemini_tts',
    preferredVoiceHints: ['google తెలుగు', 'shruti', 'mohan', 'telugu', 'te-in'],
    availabilityNote: 'Uses native Telugu voice (te-IN) when available, or MAYA neural TTS fallback.',
    sampleQuestion: 'నా డేటాసెట్‌లో ఎన్ని కాలమ్‌లు ఉన్నాయి?',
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
    voiceSelectionStrategy: 'exact_locale_then_lang_prefix_then_backend',
    fallbackStrategy: 'backend_gemini_tts',
    preferredVoiceHints: ['google हिन्दी', 'swara', 'madhur', 'kalpana', 'hemant', 'hindi', 'hi-in'],
    availabilityNote: 'Uses native Hindi voice (hi-IN) when available, or MAYA neural TTS fallback.',
    sampleQuestion: 'मेरे डेटासेट में कितने कॉलम हैं?',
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
    voiceSelectionStrategy: 'exact_locale_then_lang_prefix_then_backend',
    fallbackStrategy: 'backend_gemini_tts',
    preferredVoiceHints: ['google മലയാളം', 'sobhana', 'midhun', 'malayalam', 'ml-in'],
    availabilityNote: 'Uses native Malayalam voice (ml-IN) when available, or MAYA neural TTS fallback.',
    sampleQuestion: 'എന്റെ ഡാറ്റാസെറ്റിൽ എത്ര കോളങ്ങളുണ്ട്?',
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
    voiceSelectionStrategy: 'exact_locale_then_lang_prefix_then_backend',
    fallbackStrategy: 'backend_gemini_tts',
    preferredVoiceHints: ['google 普通话', 'xiaoxiao', 'yunxi', 'huihui', 'yaoyao', 'ting-ting', 'chinese', 'zh-cn'],
    availabilityNote: 'Uses native Mandarin voice (zh-CN) when available, or MAYA neural TTS fallback.',
    sampleQuestion: '我的数据集中有多少列？',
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
    voiceSelectionStrategy: 'backend_first_then_exact_locale',
    fallbackStrategy: 'backend_gemini_tts',
    preferredVoiceHints: ['latin', 'latina'],
    availabilityNote:
      'Most browsers do not ship a native Latin voice. MAYA uses its neural TTS provider when configured and warns clearly if unavailable.',
    sampleQuestion: 'Quot columnae in dataset meo sunt?',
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
    voiceSelectionStrategy: 'exact_locale_then_lang_prefix_then_backend',
    fallbackStrategy: 'backend_gemini_tts',
    preferredVoiceHints: ['google español', 'elvira', 'alvaro', 'helena', 'monica', 'spanish', 'es-es'],
    availabilityNote: 'Uses native Spanish voice (es-ES) when available, or MAYA neural TTS fallback.',
    sampleQuestion: '¿Cuántas columnas tiene mi conjunto de datos?',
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
    voiceSelectionStrategy: 'exact_locale_then_lang_prefix_then_backend',
    fallbackStrategy: 'backend_gemini_tts',
    preferredVoiceHints: ['google русский', 'svetlana', 'dmitry', 'irina', 'milena', 'russian', 'ru-ru'],
    availabilityNote: 'Uses native Russian voice (ru-RU) when available, or MAYA neural TTS fallback.',
    sampleQuestion: 'Сколько столбцов в моём наборе данных?',
  },
];

export function normalizeLocaleTag(tag?: string): string {
  return (tag || '').trim().toLowerCase().replace(/_/g, '-');
}

export function findLanguageConfig(codeOrLocale?: string): LanguageOption | undefined {
  if (!codeOrLocale) return undefined;
  const normalized = normalizeLocaleTag(codeOrLocale);
  const primary = normalized.split('-')[0];
  return (
    LANGUAGES.find((l) => l.code === normalized) ||
    LANGUAGES.find((l) => normalizeLocaleTag(l.locale) === normalized) ||
    LANGUAGES.find((l) => l.name.toLowerCase() === normalized) ||
    LANGUAGES.find((l) => l.code === primary)
  );
}

export function isSupportedLanguageCode(codeOrLocale?: string): boolean {
  return Boolean(findLanguageConfig(codeOrLocale));
}

export function getLanguageConfig(codeOrLocale?: string): LanguageOption {
  return findLanguageConfig(codeOrLocale) || LANGUAGES[0];
}

export function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/[#*>|~]+/g, ' ')
    .replace(/\s+([.,;:!?।。！？])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}
