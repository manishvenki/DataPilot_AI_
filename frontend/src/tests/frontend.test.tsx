import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LANGUAGES, translateUI } from '../i18n/translations';
import { ttsService } from '../lib/ttsAdapter';
import { ConfirmDialog } from '../components/ConfirmDialog';

describe('MAYA Frontend Core Verification', () => {
  it('supports all 9 required languages including Tamil and Latin', () => {
    const codes = LANGUAGES.map((l) => l.code);
    expect(codes).toEqual(['en', 'ta', 'te', 'hi', 'ml', 'zh', 'la', 'es', 'ru']);

    expect(translateUI('en', 'nav_overview')).toBe('Overview');
    expect(translateUI('ta', 'nav_overview')).toBe('கண்ணோட்டம்');
    expect(translateUI('la', 'nav_overview')).toBe('Conspectus');
    expect(translateUI('hi', 'nav_assistant')).toBe('MAYA से पूछें');
    expect(translateUI('ru', 'nav_history')).toBe('История и отчёты');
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
