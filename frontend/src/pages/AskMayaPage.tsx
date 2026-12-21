import React, { useState, useRef, useEffect } from 'react';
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
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { api, DashboardWidget } from '../lib/api';
import { ttsService } from '../lib/ttsAdapter';
import { DynamicChart } from '../components/DynamicChart';
import { LANGUAGES } from '../i18n/translations';

interface ChatMsg {
  _id: string;
  role: 'user' | 'assistant';
  content: string;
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
  'Explain this dataset in simple English and create a summary report.',
];

const GLOBAL_PROMPTS = [
  'What are best practices for evaluating synthetic data fidelity?',
  'Explain IQR vs Z-score methods for detecting numeric outliers.',
  'How should multi-row Excel headers be normalized in enterprise ETL pipelines?',
];

export const AskMayaPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { activeDatasetId, activeDataset, activeVersionId, language, pushNotification, t } = useApp();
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
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [generatingReport, setGeneratingReport] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!activeDatasetId && mode === 'dataset') {
      setMode('global');
    }
  }, [activeDatasetId, mode]);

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
      .catch(() => {});
  }, [conversationId]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    return () => {
      ttsService.stop();
    };
  }, []);

  const speakText = (msgId: string, text: string, langCode: string) => {
    ttsService.speak(text, {
      language: langCode,
      onStart: () => setSpeakingMsgId(msgId),
      onEnd: () => setSpeakingMsgId(null),
      onError: () => setSpeakingMsgId(null),
    });
  };

  const stopSpeaking = () => {
    ttsService.stop();
    setSpeakingMsgId(null);
  };

  const sendQuestion = async (questionText: string, source: 'text' | 'voice' = 'text') => {
    const trimmed = questionText.trim();
    if (!trimmed || sending) return;

    const effectiveMode = mode === 'dataset' && activeDatasetId ? 'dataset' : 'global';
    const tempUserMsg: ChatMsg = {
      _id: `tmp_${Date.now()}`,
      role: 'user',
      content: trimmed,
      language,
      mode: effectiveMode,
      inputSource: source,
      createdAt: new Date().toISOString(),
    };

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
        language,
        inputSource: source,
      });

      if (!conversationId && res.conversation?._id) {
        setConversationId(res.conversation._id);
      }

      const assistantMsg: ChatMsg = res.assistantMessage;
      setMessages((prev) => [...prev.slice(0, -1), res.userMessage, assistantMsg]);
      refetchConvs();

      if ((source === 'voice' || autoSpeak) && assistantMsg?.content) {
        speakText(assistantMsg._id, assistantMsg.content, assistantMsg.language || language);
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Could not process query.';
      pushNotification('MAYA Error', msg, 'error');
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setSending(false);
    }
  };

  const startVoiceRecording = async () => {
    setVoiceError('');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setVoiceError('Microphone recording is not supported in this browser environment.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size < 200) {
          setVoiceError('Recording was too short. Please speak clearly and try again.');
          return;
        }
        setTranscribing(true);
        try {
          const result = await api.transcribeVoice(blob, language);
          if (result.text) {
            setVoicePreview(result.text);
          } else {
            setVoiceError('No speech was detected in the recording.');
          }
        } catch (err: unknown) {
          const msg =
            (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
            'Speech transcription failed.';
          setVoiceError(msg);
        } finally {
          setTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setVoiceError('Microphone access was denied. Please grant microphone permissions in your browser settings.');
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  const handleTranslateMessage = async (msg: ChatMsg, targetLang: string) => {
    setTranslatingId(msg._id);
    try {
      const res = await api.translateText(msg.content, targetLang);
      setMessages((prev) =>
        prev.map((m) => (m._id === msg._id ? { ...m, content: res.translatedText, language: targetLang } : m))
      );
      pushNotification('Translated', `Message translated to ${LANGUAGES.find((l) => l.code === targetLang)?.name || targetLang}.`, 'success');
    } catch {
      pushNotification('Translation Error', 'Could not translate message.', 'error');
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
      setConversationId(null);
      setMessages([]);
    }
    refetchConvs();
  };

  const activeLangObj = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];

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
                onClick={() => setConversationId(c._id)}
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
                if (speakingMsgId) stopSpeaking();
                setAutoSpeak((v) => !v);
              }}
              className="btn-secondary py-1.5 text-xs"
              title="Toggle spoken responses"
            >
              {autoSpeak ? <Volume2 className="w-3.5 h-3.5 text-[#D6A84B]" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{autoSpeak ? 'Voice On' : 'Muted'}</span>
            </button>

            {speakingMsgId && (
              <button type="button" onClick={stopSpeaking} className="btn-danger py-1.5 text-xs">
                <Square className="w-3 h-3 fill-current" /> {t('tts_stop')}
              </button>
            )}
          </div>
        </div>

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
                    ? 'Every dataset answer is computed from verified backend queries — zero invented numbers.'
                    : 'Ask general analytics, data engineering, or business intelligence questions.'}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {(mode === 'dataset' ? DATASET_PROMPTS : GLOBAL_PROMPTS).map((prompt) => (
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
            messages.map((msg) => (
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
                      <span>{msg.mode === 'dataset' ? 'Dataset Grounded' : 'Global Knowledge'}</span>
                      {msg.inputSource === 'voice' && <span>• Voice</span>}
                    </span>
                    <span>{new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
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
                        onClick={() => speakText(msg._id, msg.content, msg.language || language)}
                        className="btn-ghost py-1 px-2 text-[11px]"
                      >
                        <RotateCcw className="w-3 h-3 text-[#D6A84B]" /> {t('tts_replay')}
                      </button>

                      {speakingMsgId === msg._id && (
                        <button type="button" onClick={stopSpeaking} className="btn-ghost py-1 px-2 text-[11px] text-[#F5A3A9]">
                          <Square className="w-3 h-3 fill-current" /> {t('tts_stop')}
                        </button>
                      )}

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
            ))
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="bg-[#14161A] border border-[#2A2D35] rounded-lg px-4 py-3 text-xs text-[#A6AAB3] flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#D6A84B] animate-pulse" />
                MAYA is computing analytics and composing response...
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
                  Recording voice input... speak clearly
                </span>
                <button type="button" onClick={stopVoiceRecording} className="btn-danger py-1 px-2.5 text-xs">
                  <Square className="w-3 h-3 fill-current" /> {t('voice_stop')}
                </button>
              </div>
            )}
            {transcribing && (
              <div className="text-xs text-[#A6AAB3]">{t('voice_transcribing')}</div>
            )}
            {voiceError && (
              <div className="text-xs text-[#F5A3A9]">{voiceError}</div>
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
                  <Send className="w-3.5 h-3.5" /> Send Voice Question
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
            title={recording ? t('voice_stop') : t('voice_start')}
            aria-label={recording ? t('voice_stop') : t('voice_start')}
          >
            {recording ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-4 h-4" />}
          </button>

          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              mode === 'dataset'
                ? 'Ask MAYA about columns, missing values, distributions, or reports...'
                : 'Ask MAYA any general analytics or knowledge question...'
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
