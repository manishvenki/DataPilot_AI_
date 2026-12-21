import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Send,
  Mic,
  Square,
  Volume2,
  VolumeX,
  RotateCcw,
  Globe,
  Database,
  Plus,
  Trash2,
  Languages,
  FileText,
  Sparkles,
  MessageSquare,
  AlertCircle,
  Loader2,
  Play,
  X,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { api, DashboardWidget } from '../lib/api';
import { ttsService, type VoiceAvailabilityInfo } from '../lib/ttsAdapter';
import { DynamicChart } from '../components/DynamicChart';
import { getLanguageConfig, LANGUAGES } from '../i18n/translations';

interface ChatMsg {
  _id: string;
  role: 'user' | 'assistant';
  content: string;
  spokenText?: string;
  language: string;
  mode: 'dataset' | 'global';
  inputSource: 'text' | 'voice';
  chartData?: DashboardWidget;
  toolsUsed?: string[];
  createdAt: string;
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-[#F2F3F5]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-[#24272E] border border-[#323640] text-[#D6A84B] font-mono text-[12px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-[#A6AAB3]">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const FormattedMessage: React.FC<{ content: string }> = ({ content }) => {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-[#E2E4E9]">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1.5" />;
        if (line.startsWith('### ')) {
          return (
            <h4 key={idx} className="text-sm font-semibold text-[#D6A84B] pt-2">
              {renderInlineMarkdown(line.slice(4))}
            </h4>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h3 key={idx} className="text-base font-semibold text-[#F2F3F5] pt-2">
              {renderInlineMarkdown(line.slice(3))}
            </h3>
          );
        }
        if (line.startsWith('# ')) {
          return (
            <h2 key={idx} className="text-base font-semibold text-[#F2F3F5] pt-2">
              {renderInlineMarkdown(line.slice(2))}
            </h2>
          );
        }
        if (/^[-*]\s+/.test(line)) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#D6A84B] shrink-0" />
              <span>{renderInlineMarkdown(line.replace(/^[-*]\s+/, ''))}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineMarkdown(line)}</p>;
      })}
    </div>
  );
};

const DATASET_PROMPTS = [
  'How many columns are there and how many rows are available?',
  'Find all missing values and duplicate records in this dataset.',
  'Show payment status distribution chart.',
  'What is the average stamp duty and pending amount?',
  'Explain this dataset in simple terms and create a summary report.',
];

const GLOBAL_PROMPTS = [
  'What are best practices for evaluating synthetic data fidelity?',
  'Explain IQR vs Z-score methods for detecting numeric outliers.',
  'How should multi-row Excel headers be normalized in enterprise ETL pipelines?',
];

export const AskMayaPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const {
    activeDatasetId,
    activeDataset,
    activeVersionId,
    language,
    setLanguage,
    pushNotification,
    t,
  } = useApp();
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<'dataset' | 'global'>(activeDatasetId ? 'dataset' : 'global');
  const [conversationId, setConversationId] = useState<string | null>(searchParams.get('conversationId'));
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  // Voice recording & TTS state
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voicePreview, setVoicePreview] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const [ttsError, setTtsError] = useState('');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [preparingMsgId, setPreparingMsgId] = useState<string | null>(null);
  const [activeVoiceMeta, setActiveVoiceMeta] = useState<string>('');
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<VoiceAvailabilityInfo>(() =>
    ttsService.getLanguageVoiceStatus(language)
  );

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const lastAutoSpokenIdRef = useRef<string | null>(null);
  const languageRef = useRef<string>(language);
  const autoSpeakRef = useRef<boolean>(autoSpeak);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    autoSpeakRef.current = autoSpeak;
  }, [autoSpeak]);

  useEffect(() => {
    if (!activeDatasetId && mode === 'dataset') {
      setMode('global');
    }
  }, [activeDatasetId, mode]);

  const refreshVoiceStatus = useCallback((langCode: string) => {
    setVoiceStatus(ttsService.getLanguageVoiceStatus(langCode));
  }, []);

  // Load backend TTS capability and subscribe to browser voiceschanged events
  useEffect(() => {
    let mounted = true;
    ttsService.refreshServerStatus().then(() => {
      if (mounted) refreshVoiceStatus(languageRef.current);
    });
    const unsubscribe = ttsService.onVoicesChanged(() => {
      if (mounted) refreshVoiceStatus(languageRef.current);
    });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [refreshVoiceStatus]);

  // Immediately stop any active speech & refresh voice status whenever language changes
  useEffect(() => {
    ttsService.stop();
    setSpeakingMsgId(null);
    setPreparingMsgId(null);
    setActiveVoiceMeta('');
    setTtsError('');
    setVoiceError('');
    refreshVoiceStatus(language);
  }, [language, refreshVoiceStatus]);

  const { data: convListData, refetch: refetchConvs } = useQuery({
    queryKey: ['conversations'],
    queryFn: () => api.listConversations(),
  });

  useEffect(() => {
    if (!conversationId) return;
    api
      .getConversationMessages(conversationId)
      .then((res) => {
        setMessages(res.messages || []);
        if (res.conversation?.mode) setMode(res.conversation.mode);
      })
      .catch(() => {
        pushNotification('Conversation Error', 'Could not load conversation history.', 'error');
      });
  }, [conversationId, pushNotification]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    return () => {
      ttsService.stop();
    };
  }, []);

  const stopSpeaking = useCallback(() => {
    ttsService.stop();
    setSpeakingMsgId(null);
    setPreparingMsgId(null);
    setActiveVoiceMeta('');
  }, []);

  const speakText = useCallback(
    (msgId: string, text: string, langCode: string) => {
      const targetLang = getLanguageConfig(langCode);
      setTtsError('');
      setPreparingMsgId(msgId);
      setSpeakingMsgId(null);
      setActiveVoiceMeta('');

      ttsService.speak(text, {
        language: targetLang.code,
        onStart: (meta) => {
          setPreparingMsgId(null);
          setSpeakingMsgId(msgId);
          setActiveVoiceMeta(
            meta?.source === 'backend'
              ? `MAYA Neural Voice · ${targetLang.name}`
              : `${meta?.voiceName || 'Browser Voice'} · ${targetLang.name}`
          );
        },
        onEnd: () => {
          setPreparingMsgId(null);
          setSpeakingMsgId(null);
          setActiveVoiceMeta('');
        },
        onError: (errMsg) => {
          setPreparingMsgId(null);
          setSpeakingMsgId(null);
          setActiveVoiceMeta('');
          setTtsError(errMsg);
          pushNotification(`Voice Unavailable (${targetLang.name})`, errMsg, 'warning');
        },
      });
    },
    [pushNotification]
  );

  const sendQuestion = async (questionText: string, source: 'text' | 'voice' = 'text') => {
    const trimmed = questionText.trim();
    if (!trimmed || sending) return;

    const requestLang = language;
    const effectiveMode = mode === 'dataset' && activeDatasetId ? 'dataset' : 'global';
    const tempUserMsg: ChatMsg = {
      _id: `tmp_${Date.now()}`,
      role: 'user',
      content: trimmed,
      language: requestLang,
      mode: effectiveMode,
      inputSource: source,
      createdAt: new Date().toISOString(),
    };

    // Stop any previous speech before sending a new question
    stopSpeaking();
    setTtsError('');
    setMessages((prev) => [...prev, tempUserMsg]);
    setInput('');
    setVoicePreview('');
    setSending(true);

    try {
      const res = await api.chatWithMaya({
        question: trimmed,
        mode: effectiveMode,
        datasetId: effectiveMode === 'dataset' ? activeDatasetId || undefined : undefined,
        versionId: effectiveMode === 'dataset' ? activeVersionId || undefined : undefined,
        conversationId: conversationId || undefined,
        language: requestLang,
        inputSource: source,
      });

      if (!conversationId && res.conversation?._id) {
        setConversationId(res.conversation._id);
      }

      const assistantMsg: ChatMsg = {
        ...res.assistantMessage,
        spokenText: res.spokenText || res.assistantMessage?.content,
        language: res.assistantMessage?.language || requestLang,
      };
      setMessages((prev) => [...prev.slice(0, -1), res.userMessage, assistantMsg]);
      refetchConvs();

      // Auto-speak only if not already spoken, user didn't switch language mid-request,
      // and either voice input was used or autoSpeak is enabled.
      const shouldSpeak =
        assistantMsg?._id &&
        assistantMsg.content &&
        lastAutoSpokenIdRef.current !== assistantMsg._id &&
        languageRef.current === assistantMsg.language &&
        (source === 'voice' || autoSpeakRef.current);

      if (shouldSpeak) {
        lastAutoSpokenIdRef.current = assistantMsg._id;
        speakText(assistantMsg._id, assistantMsg.spokenText || assistantMsg.content, assistantMsg.language);
      }
    } catch (err: unknown) {
      const resp = err as { response?: { data?: { error?: string } }; message?: string };
      const msg =
        resp?.response?.data?.error ||
        (resp?.message && /network/i.test(resp.message)
          ? 'Network connection failed. Please check your connection and try again.'
          : 'Could not generate a response from MAYA right now.');
      pushNotification('MAYA Error', msg, 'error');
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setSending(false);
    }
  };

  const startVoiceRecording = async () => {
    setVoiceError('');
    stopSpeaking();

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setVoiceError('Microphone recording is not supported in this browser environment.');
        return;
      }
      if (typeof MediaRecorder === 'undefined') {
        setVoiceError('Audio recording is not supported by this browser.');
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const recordingLang = language;
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(audioChunksRef.current, { type: mimeType || 'audio/webm' });
        if (blob.size < 200) {
          setVoiceError('Recording was too short. Please speak clearly and try again.');
          return;
        }
        setTranscribing(true);
        try {
          const result = await api.transcribeVoice(blob, recordingLang);
          const transcribed = (result?.text || '').trim();
          if (transcribed) {
            setVoicePreview(transcribed);
          } else {
            setVoiceError('No speech was detected in the recording. Please try speaking closer to the microphone.');
          }
        } catch (err: unknown) {
          const resp = err as { response?: { data?: { error?: string } }; message?: string };
          const msg =
            resp?.response?.data?.error ||
            (resp?.message && /network/i.test(resp.message)
              ? 'Network error during speech transcription. Please check your connection.'
              : 'Speech transcription failed. Please try again.');
          setVoiceError(msg);
        } finally {
          setTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch (err: unknown) {
      const name = (err as { name?: string })?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setVoiceError(
          'Microphone permission was denied. Please allow microphone access in your browser site settings and try again.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setVoiceError('No microphone was found on this device. Please connect a microphone and try again.');
      } else {
        setVoiceError('Could not access the microphone. Please check your browser audio permissions.');
      }
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  const handleTranslateMessage = async (msg: ChatMsg, targetLang: string) => {
    if (speakingMsgId === msg._id || preparingMsgId === msg._id) {
      stopSpeaking();
    }
    setTranslatingId(msg._id);
    setTtsError('');
    try {
      const res = await api.translateText(msg.content, targetLang);
      const targetObj = getLanguageConfig(targetLang);
      setMessages((prev) =>
        prev.map((m) =>
          m._id === msg._id
            ? { ...m, content: res.translatedText, spokenText: res.translatedText, language: targetObj.code }
            : m
        )
      );
      pushNotification(
        'Translated',
        `Message translated to ${targetObj.name} (${targetObj.locale}). Click Speak to hear it in ${targetObj.name}.`,
        'success'
      );
    } catch {
      pushNotification('Translation Error', 'Could not translate message. Please try again.', 'error');
    } finally {
      setTranslatingId(null);
    }
  };

  const handleGenerateReport = async () => {
    if (!activeDatasetId) return;
    setGeneratingReport(true);
    try {
      const res = await api.generateExecutiveReport(activeDatasetId, language, activeVersionId || undefined);
      queryClient.invalidateQueries({ queryKey: ['history'] });
      setMessages((prev) => [
        ...prev,
        {
          _id: `rep_${Date.now()}`,
          role: 'assistant',
          content: res.report.content,
          spokenText: res.report.content,
          language,
          mode: 'dataset',
          inputSource: 'text',
          createdAt: new Date().toISOString(),
        },
      ]);
      pushNotification('Executive Report Saved', 'Report generated and stored in History & Reports.', 'success');
    } catch {
      pushNotification('Report Error', 'Unable to generate executive report.', 'error');
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleDeleteConversation = async (id: string) => {
    await api.deleteConversation(id);
    if (conversationId === id) {
      stopSpeaking();
      setConversationId(null);
      setMessages([]);
    }
    refetchConvs();
  };

  const activeLangObj = getLanguageConfig(language);

  const voiceBadgeStyles =
    voiceStatus.status === 'browser_ready'
      ? 'bg-[#172824] border-[#28473F] text-[#7FC4AF]'
      : voiceStatus.status === 'backend_ready'
        ? 'bg-[#282217] border-[#4A3B21] text-[#D6A84B]'
        : voiceStatus.status === 'unavailable'
          ? 'bg-[#3B1E22] border-[#5C2B31] text-[#F5A3A9]'
          : 'bg-[#191B20] border-[#2E323B] text-[#A6AAB3]';

  const voiceBadgeText =
    voiceStatus.status === 'browser_ready'
      ? `${t('voice_ready_browser')} (${activeLangObj.locale})`
      : voiceStatus.status === 'backend_ready'
        ? `${t('voice_ready_backend')} (${activeLangObj.locale})`
        : voiceStatus.status === 'unavailable'
          ? `${t('voice_unavailable')} (${activeLangObj.locale})`
          : `Checking voice...`;

  const localizedPrompts =
    mode === 'dataset'
      ? [activeLangObj.sampleQuestion, ...DATASET_PROMPTS.filter((p) => p !== activeLangObj.sampleQuestion).slice(0, 3)]
      : [activeLangObj.sampleQuestion, ...GLOBAL_PROMPTS];

  return (
    <div className="h-[calc(100vh-7.5rem)] flex flex-col lg:flex-row gap-5">
      {/* Left Sidebar: Conversations */}
      <div className="w-full lg:w-72 matte-card flex flex-col overflow-hidden shrink-0 max-h-56 lg:max-h-none">
        <div className="p-3.5 border-b border-[#2A2D35] flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#A6AAB3]">
            Conversations
          </span>
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              setConversationId(null);
              setMessages([]);
            }}
            className="btn-secondary py-1 px-2 text-xs"
          >
            <Plus className="w-3.5 h-3.5" /> New
          </button>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-[#24272E]">
          {(convListData?.conversations || []).length === 0 ? (
            <div className="p-5 text-center text-xs text-[#7A7F8A]">
              Your MAYA conversations will appear here.
            </div>
          ) : (
            convListData.conversations.map((c: any) => (
              <div
                key={c._id}
                onClick={() => {
                  stopSpeaking();
                  setConversationId(c._id);
                }}
                className={`p-3 cursor-pointer flex items-start justify-between gap-2 transition-colors ${
                  conversationId === c._id ? 'bg-[#24272E] border-l-2 border-[#D6A84B]' : 'hover:bg-[#24272E]/50'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-[#F2F3F5] truncate">{c.title}</div>
                  <div className="text-[10px] text-[#7A7F8A] mt-1 flex items-center gap-1.5">
                    <span className="uppercase">{c.mode}</span>
                    <span>•</span>
                    <span>{c.language?.toUpperCase()}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteConversation(c._id);
                  }}
                  className="text-[#7A7F8A] hover:text-[#F5A3A9] p-1"
                  aria-label="Delete conversation"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Main Conversational Workspace */}
      <div className="flex-1 matte-card flex flex-col overflow-hidden min-h-0">
        {/* Top Assistant Mode Bar */}
        <div className="px-5 py-3.5 border-b border-[#2A2D35] flex flex-wrap items-center justify-between gap-3 bg-[#14161A]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-[#24272E] border border-[#D6A84B]/50 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-[#D6A84B]" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-[#F2F3F5]">{t('ask_maya_title')}</h1>
              <p className="text-[11px] text-[#A6AAB3]">
                {mode === 'dataset' && activeDataset
                  ? `Grounded on: ${activeDataset.name} (${activeDataset.totalColumns} cols · ${activeDataset.totalRecords} rows)`
                  : 'Global Knowledge Mode — General AI Analytics Assistant'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Voice Availability Status Indicator */}
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium ${voiceBadgeStyles}`}
              title={voiceStatus.detail}
              aria-label={`Voice status: ${voiceStatus.detail}`}
            >
              {voiceStatus.status === 'unavailable' ? (
                <AlertCircle className="w-3 h-3 shrink-0" />
              ) : voiceStatus.status === 'loading' ? (
                <Loader2 className="w-3 h-3 shrink-0 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3 h-3 shrink-0" />
              )}
              <span>{voiceBadgeText}</span>
            </div>

            {/* Active Conversation Language Selector (synced globally) */}
            <select
              aria-label="Assistant Language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="bg-[#101114] border border-[#2E323B] rounded-md px-2 py-1 text-xs text-[#F2F3F5] focus:outline-none focus:border-[#D6A84B]"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name} ({l.nativeName})
                </option>
              ))}
            </select>

            {/* Explicit Mode Switch */}
            <div className="inline-flex rounded-md bg-[#101114] border border-[#2E323B] p-0.5">
              <button
                type="button"
                disabled={!activeDatasetId}
                onClick={() => setMode('dataset')}
                className={`px-2.5 py-1 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  mode === 'dataset'
                    ? 'bg-[#D6A84B] text-[#101114]'
                    : 'text-[#A6AAB3] hover:text-[#F2F3F5] disabled:opacity-40'
                }`}
              >
                <Database className="w-3 h-3" /> {t('mode_dataset')}
              </button>
              <button
                type="button"
                onClick={() => setMode('global')}
                className={`px-2.5 py-1 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  mode === 'global' ? 'bg-[#D6A84B] text-[#101114]' : 'text-[#A6AAB3] hover:text-[#F2F3F5]'
                }`}
              >
                <Globe className="w-3 h-3" /> {t('mode_global')}
              </button>
            </div>

            {activeDatasetId && mode === 'dataset' && (
              <button
                type="button"
                disabled={generatingReport}
                onClick={handleGenerateReport}
                className="btn-secondary py-1.5 text-xs"
              >
                <FileText className="w-3.5 h-3.5 text-[#D6A84B]" />
                {generatingReport ? 'Generating...' : 'Summary Report'}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (speakingMsgId || preparingMsgId) stopSpeaking();
                setAutoSpeak((v) => !v);
              }}
              className="btn-secondary py-1.5 text-xs"
              title="Toggle automatic spoken responses"
              aria-label={autoSpeak ? t('voice_muted') : t('voice_on')}
            >
              {autoSpeak ? <Volume2 className="w-3.5 h-3.5 text-[#D6A84B]" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{autoSpeak ? t('voice_on') : t('voice_muted')}</span>
            </button>

            {(speakingMsgId || preparingMsgId) && (
              <button type="button" onClick={stopSpeaking} className="btn-danger py-1.5 text-xs">
                <Square className="w-3 h-3 fill-current" /> {t('tts_stop')}
              </button>
            )}
          </div>
        </div>

        {/* Latin / Voice Provider Notice */}
        {(activeLangObj.code === 'la' || voiceStatus.status === 'unavailable') && (
          <div className="px-5 py-2 border-b border-[#2A2D35] bg-[#191B20] flex items-center justify-between gap-2 text-[11px] text-[#A6AAB3]">
            <div className="flex items-center gap-2">
              <Info className="w-3.5 h-3.5 text-[#D6A84B] shrink-0" />
              <span>{voiceStatus.detail}</span>
            </div>
          </div>
        )}

        {/* TTS Error Banner */}
        {ttsError && (
          <div className="px-5 py-2.5 border-b border-[#5C2B31] bg-[#3B1E22]/70 flex items-center justify-between gap-3 text-xs text-[#F5A3A9]">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{ttsError}</span>
            </div>
            <button
              type="button"
              onClick={() => setTtsError('')}
              className="text-[#F5A3A9] hover:text-white p-0.5"
              aria-label="Dismiss voice notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active Playback Status Strip */}
        {(speakingMsgId || preparingMsgId) && (
          <div className="px-5 py-1.5 border-b border-[#2A2D35] bg-[#191B20] flex items-center justify-between text-[11px] text-[#D6A84B]">
            <span className="flex items-center gap-2">
              {preparingMsgId ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  {t('tts_synthesizing')} ({activeLangObj.locale})
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5 animate-pulse" />
                  Speaking {activeVoiceMeta ? `via ${activeVoiceMeta}` : `in ${activeLangObj.name}`}
                </>
              )}
            </span>
            <button type="button" onClick={stopSpeaking} className="text-[#F5A3A9] hover:underline">
              {t('tts_stop')}
            </button>
          </div>
        )}

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-8 text-center space-y-5">
              <div className="w-12 h-12 rounded-lg bg-[#24272E] border border-[#D6A84B]/40 flex items-center justify-center mx-auto">
                <MessageSquare className="w-6 h-6 text-[#D6A84B]" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#F2F3F5]">
                  Ask MAYA in {activeLangObj.name} ({activeLangObj.nativeName})
                </h2>
                <p className="text-xs text-[#A6AAB3] mt-1">
                  {mode === 'dataset'
                    ? `Speaking and responding in ${activeLangObj.name} (${activeLangObj.nativeName}).`
                    : `Global Knowledge Mode · Text and voice set to ${activeLangObj.name} (${activeLangObj.nativeName}).`}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {localizedPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendQuestion(prompt, 'text')}
                    className="p-3 rounded-md bg-[#14161A] border border-[#2A2D35] hover:border-[#D6A84B]/60 text-xs text-[#F2F3F5] transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const msgLangObj = getLanguageConfig(msg.language || language);
              const isThisSpeaking = speakingMsgId === msg._id;
              const isThisPreparing = preparingMsgId === msg._id;
              return (
                <div key={msg._id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[88%] lg:max-w-[78%] rounded-lg p-4 space-y-3 ${
                      msg.role === 'user'
                        ? 'bg-[#24272E] border border-[#383C46] text-[#F2F3F5]'
                        : 'bg-[#14161A] border border-[#2A2D35] text-[#F2F3F5]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 text-[10px] uppercase tracking-wider text-[#A6AAB3]">
                      <span className="flex items-center gap-1.5">
                        <span className={msg.role === 'assistant' ? 'text-[#D6A84B] font-semibold' : ''}>
                          {msg.role === 'assistant' ? 'MAYA Analyst' : 'You'}
                        </span>
                        <span>•</span>
                        <span>{msgLangObj.locale}</span>
                        <span>•</span>
                        <span>{msg.mode === 'dataset' ? 'Dataset Grounded' : 'Global Knowledge'}</span>
                        {msg.inputSource === 'voice' && <span>• Voice</span>}
                      </span>
                      <span>
                        {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    {msg.role === 'assistant' ? (
                      <FormattedMessage content={msg.content} />
                    ) : (
                      <div className="text-sm leading-relaxed whitespace-pre-wrap text-[#F2F3F5]">{msg.content}</div>
                    )}

                    {msg.chartData && (
                      <div className="pt-2">
                        <DynamicChart widget={msg.chartData} height={240} compact />
                      </div>
                    )}

                    {msg.role === 'assistant' && (
                      <div className="pt-2 border-t border-[#24272E] flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            isThisSpeaking || isThisPreparing
                              ? stopSpeaking()
                              : speakText(msg._id, msg.spokenText || msg.content, msgLangObj.code)
                          }
                          className="btn-ghost py-1 px-2 text-[11px]"
                          aria-label={isThisSpeaking || isThisPreparing ? t('tts_stop') : `${t('tts_speak')} in ${msgLangObj.name}`}
                        >
                          {isThisPreparing ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin text-[#D6A84B]" /> {t('tts_synthesizing')}
                            </>
                          ) : isThisSpeaking ? (
                            <>
                              <Square className="w-3 h-3 fill-current text-[#F5A3A9]" /> {t('tts_stop')}
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3 text-[#D6A84B]" /> {t('tts_speak')} ({msgLangObj.code.toUpperCase()})
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => speakText(msg._id, msg.spokenText || msg.content, msgLangObj.code)}
                          className="btn-ghost py-1 px-2 text-[11px]"
                          aria-label={`${t('tts_replay')} in ${msgLangObj.name}`}
                        >
                          <RotateCcw className="w-3 h-3 text-[#D6A84B]" /> {t('tts_replay')}
                        </button>

                        <div className="inline-flex items-center gap-1 ml-auto">
                          <Languages className="w-3 h-3 text-[#A6AAB3]" />
                          <select
                            aria-label="Translate message"
                            disabled={translatingId === msg._id}
                            defaultValue=""
                            onChange={(e) => {
                              if (e.target.value) handleTranslateMessage(msg, e.target.value);
                              e.target.value = '';
                            }}
                            className="bg-[#101114] border border-[#2E323B] rounded px-2 py-0.5 text-[11px] text-[#A6AAB3] focus:outline-none focus:border-[#D6A84B]"
                          >
                            <option value="">
                              {translatingId === msg._id ? 'Translating...' : `${t('translate_btn')}...`}
                            </option>
                            {LANGUAGES.map((l) => (
                              <option key={l.code} value={l.code}>
                                {l.name} ({l.nativeName})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="bg-[#14161A] border border-[#2A2D35] rounded-lg px-4 py-3 text-xs text-[#A6AAB3] flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#D6A84B] animate-pulse" />
                MAYA is computing analytics and responding in {activeLangObj.name} ({activeLangObj.locale})...
              </div>
            </div>
          )}
          <div ref={scrollEndRef} />
        </div>

        {/* Voice Transcription Preview & Errors */}
        {(recording || transcribing || voicePreview || voiceError) && (
          <div className="px-5 py-3 border-t border-[#2A2D35] bg-[#14161A] space-y-2">
            {recording && (
              <div className="flex items-center justify-between text-xs text-[#D6A84B]">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                  {t('voice_recording')} ({activeLangObj.name} · {activeLangObj.recognitionLocale})
                </span>
                <button type="button" onClick={stopVoiceRecording} className="btn-danger py-1 px-2.5 text-xs">
                  <Square className="w-3 h-3 fill-current" /> {t('voice_stop')}
                </button>
              </div>
            )}
            {transcribing && (
              <div className="text-xs text-[#A6AAB3] flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D6A84B]" />
                {t('voice_transcribing')} ({activeLangObj.recognitionLocale})
              </div>
            )}
            {voiceError && (
              <div className="flex items-center justify-between gap-2 text-xs text-[#F5A3A9]">
                <span className="flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {voiceError}
                </span>
                <button type="button" onClick={() => setVoiceError('')} aria-label="Dismiss error">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {voicePreview && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  value={voicePreview}
                  onChange={(e) => setVoicePreview(e.target.value)}
                  className="matte-input flex-1 text-xs"
                  aria-label="Transcription preview"
                />
                <button
                  type="button"
                  onClick={() => sendQuestion(voicePreview, 'voice')}
                  className="btn-primary py-1.5 text-xs shrink-0"
                >
                  <Send className="w-3.5 h-3.5" /> {t('voice_send')}
                </button>
                <button
                  type="button"
                  onClick={() => setVoicePreview('')}
                  className="btn-secondary py-1.5 text-xs shrink-0"
                  aria-label="Discard transcription"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(input, 'text');
          }}
          className="p-4 border-t border-[#2A2D35] bg-[#14161A] flex items-center gap-2.5"
        >
          <button
            type="button"
            onClick={recording ? stopVoiceRecording : startVoiceRecording}
            disabled={transcribing}
            className={`p-2.5 rounded-md border transition-colors ${
              recording
                ? 'bg-[#3B1E22] border-[#5C2B31] text-[#F5A3A9]'
                : 'bg-[#191B20] border-[#2E323B] text-[#D6A84B] hover:border-[#D6A84B]'
            }`}
            title={
              recording
                ? t('voice_stop')
                : `${t('voice_start')} (${activeLangObj.name} · ${activeLangObj.recognitionLocale})`
            }
            aria-label={recording ? t('voice_stop') : t('voice_start')}
          >
            {recording ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-4 h-4" />}
          </button>

          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              mode === 'dataset'
                ? `Ask MAYA about your dataset in ${activeLangObj.name} (${activeLangObj.locale})...`
                : `Ask MAYA a global question in ${activeLangObj.name} (${activeLangObj.locale})...`
            }
            className="matte-input flex-1"
          />

          <button type="submit" disabled={sending || !input.trim()} className="btn-primary">
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">{t('send_message')}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
