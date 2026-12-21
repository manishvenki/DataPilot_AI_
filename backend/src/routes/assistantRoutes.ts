import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { authenticate, AuthRequest } from '../middleware/auth.js';
import { createAudioUploadMiddleware } from '../middleware/upload.js';
import { createAiRateLimiter } from '../middleware/rateLimiter.js';
import { Conversation } from '../models/Conversation.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { Report } from '../models/Report.js';
import { AuditLog } from '../models/AuditLog.js';
import {
  getLanguageInfo,
  isSupportedLanguage,
  SUPPORTED_LANGUAGES,
} from '../services/ai/aiProvider.js';
import { askMayaAssistant } from '../services/ai/mayaAssistant.js';
import { geminiTranslateText } from '../services/ai/geminiService.js';
import { speechToTextService } from '../services/ai/groqService.js';
import { serverTtsService } from '../services/ai/ttsService.js';

const router = Router();
const audioUpload = createAudioUploadMiddleware();

router.use(authenticate);

// Supported languages metadata (including voice & recognition config)
router.get('/languages', (_req, res) => {
  res.json({
    languages: SUPPORTED_LANGUAGES,
    ttsStatus: serverTtsService.getStatus(),
  });
});

// Backend multilingual TTS capability status (never exposes secrets)
router.get('/tts/status', (_req, res) => {
  res.json(serverTtsService.getStatus());
});

// Synthesize speech via secure backend multilingual TTS provider (fallback when browser lacks regional voice)
router.post('/tts/speak', createAiRateLimiter(), async (req: AuthRequest, res) => {
  try {
    const body = z
      .object({
        text: z.string().min(1, 'Text is required for speech synthesis.').max(12000),
        language: z.string().min(2).max(16).default('en'),
        voice: z.string().max(40).optional(),
      })
      .parse(req.body);

    if (!isSupportedLanguage(body.language)) {
      res.status(400).json({
        error: `Unsupported language "${body.language}". Supported languages: ${SUPPORTED_LANGUAGES.map((l) => l.name).join(', ')}.`,
      });
      return;
    }

    const result = await serverTtsService.synthesize(body.text, body.language, {
      voice: body.voice,
    });

    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('X-TTS-Provider', result.provider);
    res.setHeader('X-TTS-Language', result.language);
    res.setHeader('X-TTS-Locale', result.locale);
    res.setHeader('X-TTS-Truncated', result.truncated ? 'true' : 'false');
    res.setHeader('X-TTS-Cached', result.cached ? 'true' : 'false');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(result.audioBuffer);
  } catch (err: unknown) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: 'Invalid speech synthesis request.' });
      return;
    }
    const statusCode = (err as { statusCode?: number })?.statusCode || 503;
    const message =
      err instanceof Error && statusCode < 500
        ? err.message
        : err instanceof Error
          ? err.message
          : 'Speech synthesis service is currently unavailable.';
    res.status(statusCode).json({ error: message });
  }
});

// List user conversations
router.get('/conversations', async (req: AuthRequest, res, next) => {
  try {
    const conversations = await Conversation.find({ ownerId: req.user!.id })
      .sort({ lastMessageAt: -1 })
      .limit(40)
      .lean();
    res.json({ conversations });
  } catch (err) {
    next(err);
  }
});

// Get messages for a conversation
router.get('/conversations/:id/messages', async (req: AuthRequest, res, next) => {
  try {
    const conv = await Conversation.findOne({ _id: req.params.id, ownerId: req.user!.id }).lean();
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const messages = await ChatMessage.find({ conversationId: conv._id }).sort({ createdAt: 1 }).lean();
    res.json({ conversation: conv, messages });
  } catch (err) {
    next(err);
  }
});

// Delete a conversation
router.delete('/conversations/:id', async (req: AuthRequest, res, next) => {
  try {
    const conv = await Conversation.findOneAndDelete({ _id: req.params.id, ownerId: req.user!.id });
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    await ChatMessage.deleteMany({ conversationId: conv._id });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// Chat with MAYA (Dataset Mode or Global Mode)
router.post('/chat', createAiRateLimiter(), async (req: AuthRequest, res, next) => {
  try {
    const bodySchema = z.object({
      question: z.string().min(1).max(4000),
      mode: z.enum(['dataset', 'global']).default('dataset'),
      datasetId: z.string().optional(),
      versionId: z.string().optional(),
      conversationId: z.string().optional(),
      language: z.string().default('en'),
      inputSource: z.enum(['text', 'voice']).default('text'),
    });
    const body = bodySchema.parse(req.body);
    const ownerId = new Types.ObjectId(req.user!.id);
    const langInfo = getLanguageInfo(body.language);

    const effectiveMode = body.mode === 'dataset' && body.datasetId ? 'dataset' : 'global';

    let conversation;
    if (body.conversationId) {
      conversation = await Conversation.findOne({ _id: body.conversationId, ownerId });
    }
    if (!conversation) {
      conversation = await Conversation.create({
        ownerId,
        datasetId: body.datasetId ? new Types.ObjectId(body.datasetId) : undefined,
        versionId: body.versionId ? new Types.ObjectId(body.versionId) : undefined,
        title: body.question.slice(0, 68),
        mode: effectiveMode,
        language: langInfo.code,
        messageCount: 0,
        lastMessageAt: new Date(),
      });
    }

    const recentMessages = await ChatMessage.find({ conversationId: conversation._id })
      .sort({ createdAt: -1 })
      .limit(6)
      .lean();

    const userMsg = await ChatMessage.create({
      conversationId: conversation._id,
      ownerId,
      role: 'user',
      content: body.question,
      language: langInfo.code,
      mode: effectiveMode,
      inputSource: body.inputSource,
    });

    const response = await askMayaAssistant({
      question: body.question,
      mode: effectiveMode,
      datasetId: body.datasetId,
      versionId: body.versionId,
      language: langInfo.code,
      conversationHistory: recentMessages.reverse().map((m) => ({ role: m.role, content: m.content })),
    });

    const assistantMsg = await ChatMessage.create({
      conversationId: conversation._id,
      ownerId,
      role: 'assistant',
      content: response.answer,
      language: response.language,
      mode: response.mode,
      inputSource: 'text',
      chartData: response.chartData,
      computedMetrics: response.computedMetrics,
      toolsUsed: response.toolsUsed,
      aiProvider: response.aiProvider,
    });

    conversation.messageCount += 2;
    conversation.lastMessageAt = new Date();
    conversation.language = langInfo.code;
    conversation.mode = effectiveMode;
    await conversation.save();

    res.json({
      conversation,
      userMessage: userMsg,
      assistantMessage: assistantMsg,
      spokenText: response.spokenText,
      locale: response.locale,
      suggestedAction: response.suggestedAction,
    });
  } catch (err) {
    next(err);
  }
});

// Speech-to-text transcription via Groq Whisper Large V3 Turbo (preserves original spoken language)
router.post('/voice/transcribe', createAiRateLimiter(), audioUpload.single('audio'), async (req: AuthRequest, res) => {
  try {
    if (!req.file || !req.file.buffer || req.file.buffer.length < 100) {
      res.status(400).json({ error: 'No valid audio recording was received. Please try speaking again.' });
      return;
    }
    const languageHint = typeof req.body?.language === 'string' ? req.body.language : undefined;
    const result = await speechToTextService.transcribe(
      req.file.buffer,
      req.file.originalname || 'recording.webm',
      req.file.mimetype || 'audio/webm',
      languageHint
    );
    res.json(result);
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Speech transcription failed. Please try again.';
    res.status(502).json({ error: message });
  }
});

// Translate text, messages, or reports into any of the 9 supported languages (including Latin)
router.post('/translate', createAiRateLimiter(), async (req: AuthRequest, res) => {
  try {
    const body = z
      .object({
        text: z.string().min(1).max(20000),
        targetLanguage: z.string().min(2).max(15),
      })
      .parse(req.body);

    if (!isSupportedLanguage(body.targetLanguage)) {
      res.status(400).json({
        error: `Unsupported target language "${body.targetLanguage}".`,
      });
      return;
    }

    const result = await geminiTranslateText(body.text, body.targetLanguage);
    res.json(result);
  } catch (err: unknown) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: 'Invalid translation request.' });
      return;
    }
    res.status(502).json({ error: 'Translation failed. Please check your connection and try again.' });
  }
});

// Generate and persist a structured executive summary report (with multilingual support)
router.post('/report', createAiRateLimiter(), async (req: AuthRequest, res, next) => {
  try {
    const body = z
      .object({
        datasetId: z.string().min(1),
        versionId: z.string().optional(),
        language: z.string().default('en'),
      })
      .parse(req.body);

    const langInfo = getLanguageInfo(body.language);

    const response = await askMayaAssistant({
      question:
        'Create a comprehensive executive summary report for this dataset covering dataset structure, KPIs, key category distributions, numeric summaries, data quality findings, and actionable recommendations.',
      mode: 'dataset',
      datasetId: body.datasetId,
      versionId: body.versionId,
      language: langInfo.code,
    });

    const ownerId = new Types.ObjectId(req.user!.id);
    const report = await Report.create({
      ownerId,
      datasetId: new Types.ObjectId(body.datasetId),
      versionId: body.versionId ? new Types.ObjectId(body.versionId) : undefined,
      title: `Executive Summary Report (${langInfo.code.toUpperCase()})`,
      reportType: 'executive_summary',
      format: 'markdown',
      language: langInfo.code,
      content: response.answer,
      metadata: {
        computedMetrics: response.computedMetrics,
        toolsUsed: response.toolsUsed,
        locale: langInfo.locale,
      },
    });

    await AuditLog.create({
      ownerId,
      action: 'executive_report_generated',
      resourceType: 'report',
      resourceId: String(report._id),
      details: { datasetId: body.datasetId, language: langInfo.code },
      ipAddress: req.ip,
    });

    res.status(201).json({ report });
  } catch (err) {
    next(err);
  }
});

export default router;
