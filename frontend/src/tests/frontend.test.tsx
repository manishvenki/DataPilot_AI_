import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LANGUAGES, translateUI, getLanguageConfig, stripMarkdownForSpeech } from '../i18n/translations';
import { ttsService, matchBrowserVoiceForLanguage } from '../lib/ttsAdapter';
import { ConfirmDialog } from '../components/ConfirmDialog';

function makeVoice(name: string, lang: string, localService = true): SpeechSynthesisVoice {
  return {
    name,
    lang,
    localService,
    default: false,
    voiceURI: `${name}-${lang}`,
  } as SpeechSynthesisVoice;
}

describe('MAYA Frontend Core Verification', () => {
  afterEach(() => {
    ttsService.resetToDefaultProvider();
  });

  it('supports all 9 required languages with exact locales and metadata', () => {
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

    expect(LANGUAGES.map((l) => [l.code, l.locale])).toEqual(expected);
    for (const lang of LANGUAGES) {
      expect(lang.recognitionLocale).toBe(lang.locale);
      expect(lang.synthesisLocale).toBe(lang.locale);
      expect(lang.translationSupported).toBe(true);
      expect(lang.sampleQuestion.length).toBeGreaterThan(5);
    }

    expect(translateUI('en', 'nav_overview')).toBe('Overview');
    expect(translateUI('ta', 'nav_overview')).toBe('கண்ணோட்டம்');
    expect(translateUI('la', 'nav_overview')).toBe('Conspectus');
    expect(translateUI('hi', 'nav_assistant')).toBe('MAYA से पूछें');
    expect(translateUI('ru', 'nav_history')).toBe('История и отчёты');
  });

  it('NEVER falls back to an English voice for regional languages or Latin', () => {
    const englishOnlyVoices = [
      makeVoice('Microsoft David Desktop', 'en-US'),
      makeVoice('Microsoft Zira Desktop', 'en-US'),
      makeVoice('Microsoft Hazel Desktop', 'en-GB'),
    ];

    for (const code of ['ta', 'te', 'hi', 'ml', 'zh', 'la', 'es', 'ru']) {
      const match = matchBrowserVoiceForLanguage(englishOnlyVoices, getLanguageConfig(code));
      expect(match).toBeNull();
    }

    // English itself matches en-US cleanly
    const enMatch = matchBrowserVoiceForLanguage(englishOnlyVoices, getLanguageConfig('en'));
    expect(enMatch?.voice.lang).toBe('en-US');
    expect(enMatch?.matchType).toBe('exact_locale');
  });

  it('prefers exact locale matches and neural/Google regional voices when available', () => {
    const mixedVoices = [
      makeVoice('Microsoft David Desktop', 'en-US'),
      makeVoice('Tamil Fallback', 'ta-LK'),
      makeVoice('Google தமிழ்', 'ta-IN', false),
      makeVoice('Microsoft Swara Online (Natural)', 'hi-IN', false),
      makeVoice('Hindi Basic', 'hi-IN', true),
    ];

    const taMatch = matchBrowserVoiceForLanguage(mixedVoices, getLanguageConfig('ta'));
    expect(taMatch?.voice.name).toBe('Google தமிழ்');
    expect(taMatch?.matchType).toBe('exact_locale');

    const hiMatch = matchBrowserVoiceForLanguage(mixedVoices, getLanguageConfig('hi'));
    expect(hiMatch?.voice.name).toBe('Microsoft Swara Online (Natural)');
    expect(hiMatch?.matchType).toBe('exact_locale');
  });

  it('strips markdown while preserving multilingual Unicode scripts', () => {
    expect(stripMarkdownForSpeech('**மொத்த** நெடுவரிசைகள்: `60` [link](https://example.com)')).toBe(
      'மொத்த நெடுவரிசைகள்: 60 link'
    );
    expect(stripMarkdownForSpeech('### कुल कॉलम: **60**')).toBe('कुल कॉलम: 60');
    expect(stripMarkdownForSpeech('**数据集中有 60 列。**')).toBe('数据集中有 60 列。');
    expect(stripMarkdownForSpeech('Сколько **столбцов**? `60`')).toBe('Сколько столбцов? 60');
  });

  it('exposes modular provider-independent TTS adapter', () => {
    expect(ttsService.getProviderName()).toBe('browser-speech-synthesis');
    const mockProvider = {
      name: 'custom-external-tts',
      isSupported: () => true,
      speak: vi.fn(),
      stop: vi.fn(),
      isSpeaking: () => false,
    };
    ttsService.setProvider(mockProvider);
    expect(ttsService.getProviderName()).toBe('custom-external-tts');
    ttsService.speak('Your dataset has 60 columns', { language: 'en' });
    expect(mockProvider.speak).toHaveBeenCalledTimes(1);
    ttsService.replay();
    expect(mockProvider.speak).toHaveBeenCalledTimes(2);
  });

  it('renders ConfirmDialog and requires explicit confirmation before destructive action', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmDialog
        open
        title="Delete Dataset"
        description="Confirm permanent deletion."
        confirmLabel="Confirm Delete"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    expect(screen.getByText('Delete Dataset')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Confirm Delete'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('Cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
