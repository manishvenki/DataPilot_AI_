import { LANGUAGES } from '../i18n/translations';

export interface TtsSpeakOptions {
  language?: string;
  rate?: number;
  pitch?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (err: string) => void;
}

export interface TextToSpeechProvider {
  readonly name: string;
  isSupported(): boolean;
  speak(text: string, options?: TtsSpeakOptions): void;
  stop(): void;
  isSpeaking(): boolean;
}

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[#*_~>|]/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export class BrowserSpeechSynthesisProvider implements TextToSpeechProvider {
  readonly name = 'browser-speech-synthesis';
  private speaking = false;

  isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  speak(text: string, options: TtsSpeakOptions = {}): void {
    if (!this.isSupported()) {
      options.onError?.('Speech synthesis is not supported in this browser.');
      return;
    }

    this.stop();

    const cleanText = stripMarkdownForSpeech(text);
    if (!cleanText) return;

    const langObj = LANGUAGES.find((l) => l.code === options.language) || LANGUAGES[0];
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = langObj.speechLocale;
    utterance.rate = options.rate ?? 1.0;
    utterance.pitch = options.pitch ?? 1.0;

    const voices = window.speechSynthesis.getVoices();
    const matchedVoice =
      voices.find((v) => v.lang.toLowerCase() === langObj.speechLocale.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(langObj.code.toLowerCase())) ||
      voices.find((v) => v.lang.startsWith('en'));

    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    utterance.onstart = () => {
      this.speaking = true;
      options.onStart?.();
    };
    utterance.onend = () => {
      this.speaking = false;
      options.onEnd?.();
    };
    utterance.onerror = () => {
      this.speaking = false;
      options.onEnd?.();
    };

    window.speechSynthesis.speak(utterance);
  }

  stop(): void {
    if (this.isSupported()) {
      window.speechSynthesis.cancel();
    }
    this.speaking = false;
  }

  isSpeaking(): boolean {
    return this.speaking || (this.isSupported() && window.speechSynthesis.speaking);
  }
}

class TtsServiceManager {
  private provider: TextToSpeechProvider = new BrowserSpeechSynthesisProvider();
  private lastSpokenText = '';
  private lastLanguage = 'en';

  setProvider(customProvider: TextToSpeechProvider): void {
    this.provider.stop();
    this.provider = customProvider;
  }

  getProviderName(): string {
    return this.provider.name;
  }

  isSupported(): boolean {
    return this.provider.isSupported();
  }

  speak(text: string, options?: TtsSpeakOptions): void {
    this.lastSpokenText = text;
    this.lastLanguage = options?.language || 'en';
    this.provider.speak(text, options);
  }

  replay(options?: TtsSpeakOptions): void {
    if (this.lastSpokenText) {
      this.provider.speak(this.lastSpokenText, {
        language: this.lastLanguage,
        ...options,
      });
    }
  }

  stop(): void {
    this.provider.stop();
  }

  isSpeaking(): boolean {
    return this.provider.isSpeaking();
  }
}

export const ttsService = new TtsServiceManager();
