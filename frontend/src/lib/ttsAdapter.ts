import {
  getLanguageConfig,
  isSupportedLanguageCode,
  normalizeLocaleTag,
  stripMarkdownForSpeech,
  type LanguageOption,
} from '../i18n/languages';
import { api } from './api';

export type TtsSource = 'browser' | 'backend' | 'custom' | 'none';

export interface TtsSpeakOptions {
  language?: string;
  rate?: number;
  pitch?: number;
  preferBackend?: boolean;
  onStart?: (meta?: { source: TtsSource; voiceName?: string; locale: string }) => void;
  onEnd?: () => void;
  onError?: (err: string) => void;
}

export interface TextToSpeechProvider {
  readonly name: string;
  isSupported(): boolean;
  speak(text: string, options?: TtsSpeakOptions): void | Promise<void>;
  stop(): void;
  isSpeaking(): boolean;
}

export interface BrowserVoiceMatch {
  voice: SpeechSynthesisVoice;
  matchType: 'exact_locale' | 'lang_prefix';
}

export interface VoiceAvailabilityInfo {
  languageCode: string;
  languageName: string;
  locale: string;
  browserSupported: boolean;
  browserVoiceAvailable: boolean;
  browserVoiceName?: string;
  browserVoiceLang?: string;
  backendAvailable: boolean;
  backendChecked: boolean;
  activeSource: TtsSource;
  status: 'browser_ready' | 'backend_ready' | 'loading' | 'unavailable';
  requiresExternalProvider: boolean;
  label: string;
  detail: string;
}

export interface ServerTtsStatusPayload {
  available: boolean;
  provider: string;
  message: string;
}

/**
 * Matches a browser SpeechSynthesisVoice strictly for the requested language.
 * NEVER falls back to an English voice when a non-English language is requested.
 */
export function matchBrowserVoiceForLanguage(
  voices: SpeechSynthesisVoice[],
  lang: LanguageOption
): BrowserVoiceMatch | null {
  if (!voices || voices.length === 0) return null;

  const targetLocale = normalizeLocaleTag(lang.synthesisLocale);
  const targetCode = lang.code.toLowerCase();

  const scoreVoice = (voice: SpeechSynthesisVoice): number => {
    const name = voice.name.toLowerCase();
    let score = 0;
    if (/natural|neural|online|google|microsoft/.test(name)) score += 10;
    for (const hint of lang.preferredVoiceHints) {
      if (name.includes(hint.toLowerCase())) {
        score += 20;
        break;
      }
    }
    if (voice.localService) score += 2;
    return score;
  };

  // 1. Exact locale match (e.g. ta-IN == ta-IN)
  const exactMatches = voices
    .filter((v) => normalizeLocaleTag(v.lang) === targetLocale)
    .sort((a, b) => scoreVoice(b) - scoreVoice(a));

  if (exactMatches.length > 0) {
    return { voice: exactMatches[0], matchType: 'exact_locale' };
  }

  // 2. Primary language subtag match (e.g. ta-LK or ta matches ta)
  const prefixMatches = voices
    .filter((v) => normalizeLocaleTag(v.lang).split('-')[0] === targetCode)
    .sort((a, b) => scoreVoice(b) - scoreVoice(a));

  if (prefixMatches.length > 0) {
    return { voice: prefixMatches[0], matchType: 'lang_prefix' };
  }

  // STRICT: Return null instead of falling back to English!
  return null;
}

/**
 * Splits long text on sentence boundaries across English, Indic (।), Chinese (。),
 * Spanish, Russian, and Latin punctuation so browser SpeechSynthesis won't stall.
 */
function chunkTextForBrowserSpeech(text: string, maxChunkLen = 220): string[] {
  if (text.length <= maxChunkLen) return [text];

  const sentences = text.match(/[^.!?।。！？]+[.!?।。！？]*/g) || [text];
  const chunks: string[] = [];
  let current = '';

  for (const raw of sentences) {
    const sentence = raw.trim();
    if (!sentence) continue;
    if (current && current.length + sentence.length + 1 > maxChunkLen) {
      chunks.push(current.trim());
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current.trim()) chunks.push(current.trim());

  return chunks.length > 0 ? chunks : [text];
}

export class BrowserSpeechSynthesisProvider implements TextToSpeechProvider {
  readonly name = 'browser-speech-synthesis';
  private speaking = false;
  private cachedVoices: SpeechSynthesisVoice[] = [];
  private activeToken = 0;
  private listenersBound = false;
  private voiceListeners = new Set<() => void>();

  constructor() {
    this.bindVoicesChanged();
  }

  private bindVoicesChanged(): void {
    if (this.listenersBound || !this.isSupported()) return;
    this.listenersBound = true;
    try {
      this.cachedVoices = window.speechSynthesis.getVoices() || [];
      window.speechSynthesis.addEventListener?.('voiceschanged', () => {
        this.cachedVoices = window.speechSynthesis.getVoices() || [];
        this.voiceListeners.forEach((cb) => cb());
      });
    } catch {
      // Ignore listener failures in restricted environments
    }
  }

  onVoicesChanged(listener: () => void): () => void {
    this.bindVoicesChanged();
    this.voiceListeners.add(listener);
    return () => {
      this.voiceListeners.delete(listener);
    };
  }

  isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  }

  getVoices(): SpeechSynthesisVoice[] {
    if (!this.isSupported()) return [];
    const live = window.speechSynthesis.getVoices?.() || [];
    if (live.length > 0) {
      this.cachedVoices = live;
    }
    return this.cachedVoices;
  }

  async waitForVoices(timeoutMs = 1200): Promise<SpeechSynthesisVoice[]> {
    if (!this.isSupported()) return [];
    const current = this.getVoices();
    if (current.length > 0) return current;

    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        unsubscribe();
        resolve(this.getVoices());
      };
      const unsubscribe = this.onVoicesChanged(done);
      const timer = setTimeout(done, timeoutMs);
    });
  }

  findCompatibleVoice(languageCode?: string): BrowserVoiceMatch | null {
    const lang = getLanguageConfig(languageCode);
    return matchBrowserVoiceForLanguage(this.getVoices(), lang);
  }

  speak(text: string, options: TtsSpeakOptions = {}): void {
    if (!this.isSupported()) {
      options.onError?.('Browser speech synthesis is not supported in this environment.');
      return;
    }

    const lang = getLanguageConfig(options.language);
    const cleanText = stripMarkdownForSpeech(text);
    if (!cleanText) {
      options.onEnd?.();
      return;
    }

    const match = this.findCompatibleVoice(lang.code);
    if (!match) {
      options.onError?.(
        `No compatible browser voice is installed for ${lang.name} (${lang.synthesisLocale}).`
      );
      return;
    }

    this.stop();
    const token = ++this.activeToken;
    const chunks = chunkTextForBrowserSpeech(cleanText);
    let idx = 0;

    const speakNext = () => {
      if (token !== this.activeToken) return;
      if (idx >= chunks.length) {
        this.speaking = false;
        options.onEnd?.();
        return;
      }

      const utterance = new SpeechSynthesisUtterance(chunks[idx]);
      utterance.voice = match.voice;
      utterance.lang = match.voice.lang || lang.synthesisLocale;
      utterance.rate = options.rate ?? 1.0;
      utterance.pitch = options.pitch ?? 1.0;

      utterance.onstart = () => {
        if (token !== this.activeToken) return;
        if (idx === 0) {
          this.speaking = true;
          options.onStart?.({
            source: 'browser',
            voiceName: match.voice.name,
            locale: utterance.lang,
          });
        }
      };

      utterance.onend = () => {
        if (token !== this.activeToken) return;
        idx += 1;
        speakNext();
      };

      utterance.onerror = (event) => {
        if (token !== this.activeToken) return;
        const errCode = (event as SpeechSynthesisErrorEvent)?.error;
        this.speaking = false;
        if (errCode === 'canceled' || errCode === 'interrupted') {
          options.onEnd?.();
          return;
        }
        options.onError?.(
          errCode === 'language-unavailable' || errCode === 'voice-unavailable'
            ? `Browser voice for ${lang.name} (${lang.synthesisLocale}) is unavailable on this device.`
            : `Speech playback failed for ${lang.name}.`
        );
      };

      window.speechSynthesis.speak(utterance);
    };

    speakNext();
  }

  stop(): void {
    this.activeToken += 1;
    if (this.isSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
    this.speaking = false;
  }

  isSpeaking(): boolean {
    return this.speaking || (this.isSupported() && Boolean(window.speechSynthesis.speaking));
  }
}

export class BackendApiTtsProvider implements TextToSpeechProvider {
  readonly name = 'backend-neural-tts';
  private audioEl: HTMLAudioElement | null = null;
  private activeUrl: string | null = null;
  private abortController: AbortController | null = null;
  private speaking = false;
  private cache = new Map<string, Blob>();
  private activeToken = 0;

  isSupported(): boolean {
    return typeof window !== 'undefined' && typeof Audio !== 'undefined';
  }

  private getCacheKey(langCode: string, text: string): string {
    return `${langCode}:${text.length}:${text.slice(0, 120)}:${text.slice(-60)}`;
  }

  private trimCache(): void {
    while (this.cache.size > 16) {
      const oldest = this.cache.keys().next().value;
      if (!oldest) break;
      this.cache.delete(oldest);
    }
  }

  private cleanupAudio(): void {
    if (this.audioEl) {
      this.audioEl.onplay = null;
      this.audioEl.onended = null;
      this.audioEl.onerror = null;
      try {
        this.audioEl.pause();
        this.audioEl.src = '';
      } catch {
        // Ignore audio cleanup issues
      }
      this.audioEl = null;
    }
    if (this.activeUrl) {
      URL.revokeObjectURL(this.activeUrl);
      this.activeUrl = null;
    }
  }

  async speak(text: string, options: TtsSpeakOptions = {}): Promise<void> {
    if (!this.isSupported()) {
      options.onError?.('Audio playback is not supported in this browser.');
      return;
    }

    const lang = getLanguageConfig(options.language);
    const cleanText = stripMarkdownForSpeech(text);
    if (!cleanText) {
      options.onEnd?.();
      return;
    }

    this.stop();
    const token = ++this.activeToken;
    const controller = new AbortController();
    this.abortController = controller;

    try {
      const cacheKey = this.getCacheKey(lang.code, cleanText);
      let blob = this.cache.get(cacheKey);
      let providerLabel = 'MAYA Neural Voice';

      if (!blob) {
        const res = await api.synthesizeSpeech(cleanText, lang.code, controller.signal);
        blob = res.blob;
        // Keep user-facing voice label clean (avoid exposing raw model identifiers)
        providerLabel = 'MAYA Neural Voice';
        this.cache.set(cacheKey, blob);
        this.trimCache();
      }

      if (token !== this.activeToken || controller.signal.aborted) {
        return;
      }

      const objectUrl = URL.createObjectURL(blob);
      const audio = new Audio(objectUrl);
      audio.playbackRate = options.rate ?? 1.0;

      this.activeUrl = objectUrl;
      this.audioEl = audio;

      audio.onplay = () => {
        if (token !== this.activeToken) return;
        this.speaking = true;
        options.onStart?.({
          source: 'backend',
          voiceName: providerLabel,
          locale: lang.synthesisLocale,
        });
      };

      audio.onended = () => {
        if (token !== this.activeToken) return;
        this.speaking = false;
        this.cleanupAudio();
        options.onEnd?.();
      };

      audio.onerror = () => {
        if (token !== this.activeToken) return;
        this.speaking = false;
        this.cleanupAudio();
        options.onError?.(`Audio playback failed for ${lang.name} (${lang.synthesisLocale}).`);
      };

      await audio.play();
    } catch (err: unknown) {
      if (token !== this.activeToken || controller.signal.aborted) {
        return;
      }
      this.speaking = false;
      this.cleanupAudio();

      const resp = err as { response?: { data?: Blob | { error?: string }; status?: number }; message?: string };
      let friendlyMsg = `Unable to generate ${lang.name} (${lang.synthesisLocale}) speech right now.`;

      if (resp?.response?.data instanceof Blob) {
        try {
          const txt = await resp.response.data.text();
          const parsed = JSON.parse(txt) as { error?: string };
          if (parsed?.error) friendlyMsg = parsed.error;
        } catch {
          // Keep default friendly message
        }
      } else if (resp?.response?.data && typeof resp.response.data === 'object' && 'error' in resp.response.data) {
        friendlyMsg = String(resp.response.data.error);
      } else if (resp?.message && /network/i.test(resp.message)) {
        friendlyMsg = 'Network error while requesting voice audio. Please check your connection.';
      }

      options.onError?.(friendlyMsg);
    } finally {
      if (this.abortController === controller) {
        this.abortController = null;
      }
    }
  }

  stop(): void {
    this.activeToken += 1;
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.cleanupAudio();
    this.speaking = false;
  }

  isSpeaking(): boolean {
    return this.speaking || Boolean(this.audioEl && !this.audioEl.paused && !this.audioEl.ended);
  }
}

class TtsServiceManager {
  private browserProvider = new BrowserSpeechSynthesisProvider();
  private backendProvider = new BackendApiTtsProvider();
  private provider: TextToSpeechProvider = this.browserProvider;
  private isCustomProvider = false;
  private lastSpokenText = '';
  private lastLanguage = 'en';
  private serverStatus: ServerTtsStatusPayload | null = null;
  private serverStatusPromise: Promise<ServerTtsStatusPayload> | null = null;
  private activeToken = 0;

  setProvider(customProvider: TextToSpeechProvider): void {
    this.stop();
    this.provider = customProvider;
    this.isCustomProvider = customProvider !== this.browserProvider;
  }

  resetToDefaultProvider(): void {
    this.stop();
    this.provider = this.browserProvider;
    this.isCustomProvider = false;
  }

  getProviderName(): string {
    return this.provider.name;
  }

  isSupported(): boolean {
    return this.provider.isSupported() || this.backendProvider.isSupported();
  }

  onVoicesChanged(listener: () => void): () => void {
    return this.browserProvider.onVoicesChanged(listener);
  }

  async refreshServerStatus(force = false): Promise<ServerTtsStatusPayload> {
    if (this.serverStatus && !force) return this.serverStatus;
    if (this.serverStatusPromise && !force) return this.serverStatusPromise;

    this.serverStatusPromise = api
      .getTtsStatus()
      .then((res) => {
        const payload: ServerTtsStatusPayload = {
          available: Boolean(res?.available),
          provider: String(res?.provider || 'none'),
          message: String(res?.message || ''),
        };
        this.serverStatus = payload;
        return payload;
      })
      .catch(() => {
        const payload: ServerTtsStatusPayload = {
          available: false,
          provider: 'none',
          message: 'External TTS service status could not be verified.',
        };
        this.serverStatus = payload;
        return payload;
      })
      .finally(() => {
        this.serverStatusPromise = null;
      });

    return this.serverStatusPromise;
  }

  getLanguageVoiceStatus(languageCode?: string): VoiceAvailabilityInfo {
    const lang = getLanguageConfig(languageCode);
    const browserSupported = this.browserProvider.isSupported();
    const browserMatch = browserSupported ? this.browserProvider.findCompatibleVoice(lang.code) : null;
    const backendChecked = this.serverStatus !== null;
    const backendAvailable = Boolean(this.serverStatus?.available);

    if (this.isCustomProvider) {
      return {
        languageCode: lang.code,
        languageName: lang.name,
        locale: lang.synthesisLocale,
        browserSupported,
        browserVoiceAvailable: Boolean(browserMatch),
        backendAvailable,
        backendChecked,
        activeSource: 'custom',
        status: 'backend_ready',
        requiresExternalProvider: false,
        label: this.provider.name,
        detail: `Using custom TTS provider (${this.provider.name}) for ${lang.name}.`,
      };
    }

    // Latin should prefer backend neural TTS if available because browser Latin voices rarely exist or mispronounce
    if (lang.voiceSelectionStrategy === 'backend_first_then_exact_locale') {
      if (backendAvailable) {
        return {
          languageCode: lang.code,
          languageName: lang.name,
          locale: lang.synthesisLocale,
          browserSupported,
          browserVoiceAvailable: Boolean(browserMatch),
          browserVoiceName: browserMatch?.voice.name,
          browserVoiceLang: browserMatch?.voice.lang,
          backendAvailable,
          backendChecked,
          activeSource: 'backend',
          status: 'backend_ready',
          requiresExternalProvider: true,
          label: `Neural Voice (${lang.synthesisLocale})`,
          detail: lang.availabilityNote || `Using neural backend TTS for ${lang.name}.`,
        };
      }
      if (browserMatch) {
        return {
          languageCode: lang.code,
          languageName: lang.name,
          locale: lang.synthesisLocale,
          browserSupported,
          browserVoiceAvailable: true,
          browserVoiceName: browserMatch.voice.name,
          browserVoiceLang: browserMatch.voice.lang,
          backendAvailable,
          backendChecked,
          activeSource: 'browser',
          status: 'browser_ready',
          requiresExternalProvider: false,
          label: `Browser Voice (${browserMatch.voice.lang})`,
          detail: `Using local voice: ${browserMatch.voice.name}.`,
        };
      }
      return {
        languageCode: lang.code,
        languageName: lang.name,
        locale: lang.synthesisLocale,
        browserSupported,
        browserVoiceAvailable: false,
        backendAvailable,
        backendChecked,
        activeSource: 'none',
        status: backendChecked ? 'unavailable' : 'loading',
        requiresExternalProvider: true,
        label: backendChecked ? 'No Voice Available' : 'Checking Voice...',
        detail:
          lang.availabilityNote ||
          `No compatible ${lang.name} (${lang.synthesisLocale}) voice is available on this device. Configure an external TTS provider to enable ${lang.name} speech.`,
      };
    }

    if (browserMatch) {
      return {
        languageCode: lang.code,
        languageName: lang.name,
        locale: lang.synthesisLocale,
        browserSupported,
        browserVoiceAvailable: true,
        browserVoiceName: browserMatch.voice.name,
        browserVoiceLang: browserMatch.voice.lang,
        backendAvailable,
        backendChecked,
        activeSource: 'browser',
        status: 'browser_ready',
        requiresExternalProvider: false,
        label: `Browser Voice (${browserMatch.voice.lang})`,
        detail: `Native compatible voice: ${browserMatch.voice.name} (${browserMatch.voice.lang}).`,
      };
    }

    if (backendAvailable) {
      return {
        languageCode: lang.code,
        languageName: lang.name,
        locale: lang.synthesisLocale,
        browserSupported,
        browserVoiceAvailable: false,
        backendAvailable: true,
        backendChecked,
        activeSource: 'backend',
        status: 'backend_ready',
        requiresExternalProvider: true,
        label: `Neural Voice (${lang.synthesisLocale})`,
        detail: `No local ${lang.name} browser voice detected. Using MAYA neural TTS provider (${lang.synthesisLocale}).`,
      };
    }

    return {
      languageCode: lang.code,
      languageName: lang.name,
      locale: lang.synthesisLocale,
      browserSupported,
      browserVoiceAvailable: false,
      backendAvailable: false,
      backendChecked,
      activeSource: 'none',
      status: backendChecked ? 'unavailable' : 'loading',
      requiresExternalProvider: true,
      label: backendChecked ? 'No Compatible Voice' : 'Checking Voice...',
      detail: `No compatible ${lang.name} (${lang.synthesisLocale}) voice is installed in this browser, and no external TTS provider is active. MAYA will not substitute an English voice.`,
    };
  }

  speak(text: string, options: TtsSpeakOptions = {}): void {
    const requestedLang = options.language || 'en';
    this.lastSpokenText = text;
    this.lastLanguage = requestedLang;

    // If a custom provider was injected (e.g. via setProvider in tests/overrides), delegate directly
    if (this.isCustomProvider) {
      this.stop();
      this.provider.speak(text, { ...options, language: requestedLang });
      return;
    }

    this.stop();
    const token = ++this.activeToken;

    if (requestedLang && !isSupportedLanguageCode(requestedLang)) {
      options.onError?.(`Language "${requestedLang}" is not supported for voice output.`);
      return;
    }

    const lang = getLanguageConfig(requestedLang);

    // Run async resolution without blocking UI clicks
    void (async () => {
      // Check voices & backend availability cleanly
      if (this.browserProvider.isSupported()) {
        await this.browserProvider.waitForVoices(900);
      }
      if (token !== this.activeToken) return;

      const browserMatch = this.browserProvider.isSupported()
        ? this.browserProvider.findCompatibleVoice(lang.code)
        : null;

      const wantBackendFirst =
        Boolean(options.preferBackend) ||
        lang.voiceSelectionStrategy === 'backend_first_then_exact_locale';

      if (wantBackendFirst) {
        const status = await this.refreshServerStatus();
        if (token !== this.activeToken) return;
        if (status.available) {
          await this.backendProvider.speak(text, { ...options, language: lang.code });
          return;
        }
        if (browserMatch) {
          this.browserProvider.speak(text, { ...options, language: lang.code });
          return;
        }
        options.onError?.(
          lang.code === 'la'
            ? 'Natural Latin speech is not available in this browser, and the neural voice service is currently unavailable. Please contact your administrator to enable it.'
            : `No compatible ${lang.name} (${lang.synthesisLocale}) voice is available right now. MAYA will not read ${lang.name} responses with an English voice.`
        );
        return;
      }

      // Standard strategy: native compatible browser voice first (fast, free, zero quota),
      // then secure backend neural TTS fallback — NEVER silent English fallback!
      if (browserMatch) {
        this.browserProvider.speak(text, {
          ...options,
          language: lang.code,
          onError: async (browserErr) => {
            if (token !== this.activeToken) return;
            const status = await this.refreshServerStatus();
            if (token !== this.activeToken) return;
            if (status.available) {
              await this.backendProvider.speak(text, { ...options, language: lang.code });
            } else {
              options.onError?.(browserErr);
            }
          },
        });
        return;
      }

      const status = await this.refreshServerStatus();
      if (token !== this.activeToken) return;

      if (status.available) {
        await this.backendProvider.speak(text, { ...options, language: lang.code });
        return;
      }

      options.onError?.(
        `No compatible ${lang.name} (${lang.synthesisLocale}) voice is installed on this device, and no external TTS provider is active. MAYA will not fall back to an English voice.`
      );
    })();
  }

  replay(options?: TtsSpeakOptions): void {
    if (this.lastSpokenText) {
      this.speak(this.lastSpokenText, {
        language: this.lastLanguage,
        ...options,
      });
    }
  }

  stop(): void {
    this.activeToken += 1;
    this.browserProvider.stop();
    this.backendProvider.stop();
    if (this.isCustomProvider) {
      this.provider.stop();
    }
  }

  isSpeaking(): boolean {
    if (this.isCustomProvider) return this.provider.isSpeaking();
    return this.browserProvider.isSpeaking() || this.backendProvider.isSpeaking();
  }
}

export const ttsService = new TtsServiceManager();
