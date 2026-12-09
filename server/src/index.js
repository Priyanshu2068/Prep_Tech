import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { getDb } from './db.js';
import {
  GEMINI_MODEL,
  MissingApiKeyError,
  UnreadablePdfError,
  askAiTutor,
  evaluateSubjectiveAnswer,
  formatGeminiError,
} from './services/gemini.js';
import { processPdfMultiAgent } from './services/pdfAgents.js';
import { computeProgressSummary } from './services/progress.js';
import { createSampleSession } from './services/sampleSession.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = path.resolve(__dirname, '../uploads');
const PORT = Number(process.env.PORT) || 5000;

await fs.mkdir(UPLOADS_DIR, { recursive: true });

const app = express();
const allowedOrigins = (process.env.CLIENT_ORIGIN || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : true,
  })
);
app.use(express.json({ limit: '2mb' }));

const upload = multer({
  dest: UPLOADS_DIR,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50 MB
  },
  fileFilter: (_req, file, cb) => {
    const isPdf =
      file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      cb(new Error('Only PDF files (.pdf) are supported.'));
      return;
    }
    cb(null, true);
  },
});

function hasConfiguredApiKey() {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'your_gemini_api_key_here');
}

function handleApiError(res, err) {
  console.error('[API Error]', err);
  if (err instanceof MissingApiKeyError || err instanceof UnreadablePdfError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
    });
  }
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      error: 'PDF exceeds the 50 MB upload limit.',
      code: 'FILE_TOO_LARGE',
    });
  }
  const message = err?.message || 'An unexpected server error occurred.';
  if (message.includes('Only PDF files')) {
    return res.status(400).json({
      error: message,
      code: 'INVALID_FILE_TYPE',
    });
  }
  const formatted = formatGeminiError(err);
  return res.status(formatted.statusCode).json({
    error: formatted.message,
    code: formatted.code,
  });
}

// Health & configuration check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hasApiKey: hasConfiguredApiKey(),
    model: GEMINI_MODEL,
  });
});

// List all saved study sessions + aggregated summaries
app.get('/api/sessions', async (_req, res, next) => {
  try {
    const db = await getDb();
    const summary = computeProgressSummary(db.data);
    res.json({
      sessions: db.data.sessions,
      sessionSummaries: summary.sessionSummaries,
    });
  } catch (err) {
    next(err);
  }
});

// Get single session by ID
app.get('/api/sessions/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const session = db.data.sessions.find((s) => s.id === req.params.id);
    if (!session) {
      return res.status(404).json({ error: 'Study session not found.' });
    }
    res.json({ session });
  } catch (err) {
    next(err);
  }
});

// Delete a study session and its progress entries
app.delete('/api/sessions/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const idx = db.data.sessions.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Study session not found.' });
    }
    const [removed] = db.data.sessions.splice(idx, 1);
    for (const q of removed.questions || []) {
      delete db.data.progress[q.id];
    }
    await db.write();
    res.json({ deletedId: req.params.id });
  } catch (err) {
    next(err);
  }
});

// Load a built-in CS sample session for instant exploration
app.post('/api/sessions/sample', async (_req, res, next) => {
  try {
    const db = await getDb();
    const session = createSampleSession();
    db.data.sessions.unshift(session);
    await db.write();
    res.status(201).json({ session });
  } catch (err) {
    next(err);
  }
});

function buildSessionFromParsed({ sessionId, originalName, parsed, createdAt }) {
  const now = new Date().toISOString();
  const normalizedQuestions = (parsed.questions || []).map((q, index) => ({
    id: `${sessionId}-${q.idKey || `q-${index + 1}`}`,
    type: q.type === 'SUBJECTIVE' ? 'SUBJECTIVE' : 'MCQ',
    topicTag: q.topicTag || parsed.detectedTopics?.[0] || 'Computer Science',
    difficulty: ['Easy', 'Medium', 'Hard'].includes(q.difficulty) ? q.difficulty : 'Medium',
    questionText: q.questionText,
    options: q.type === 'MCQ' ? (q.options || []).slice(0, 4) : [],
    correctOptionIndex:
      q.type === 'MCQ' && typeof q.correctOptionIndex === 'number'
        ? Math.max(0, Math.min(3, q.correctOptionIndex))
        : -1,
    shortExplanation: q.shortExplanation || '',
    modelAnswer: q.modelAnswer || '',
    rubricPoints: Array.isArray(q.rubricPoints) ? q.rubricPoints : [],
  }));

  return {
    id: sessionId,
    title: parsed.title || originalName.replace(/\.pdf$/i, ''),
    fileName: originalName,
    documentType: parsed.documentType,
    detectedTopics: Array.isArray(parsed.detectedTopics) ? parsed.detectedTopics : [],
    summary: parsed.summary || '',
    questions: normalizedQuestions,
    createdAt: createdAt || now,
    updatedAt: now,
  };
}

// Smart PDF ingestion via Parallel Multi-Agent pipeline
app.post('/api/upload', upload.single('pdf'), async (req, res) => {
  const uploadedFile = req.file;
  try {
    if (!uploadedFile) {
      return res.status(400).json({
        error: 'No PDF file was uploaded. Please attach a .pdf file under field name "pdf".',
        code: 'NO_FILE',
      });
    }

    if (uploadedFile.size === 0) {
      throw new UnreadablePdfError('The uploaded PDF file is empty (0 bytes).');
    }

    const parsed = await processPdfMultiAgent({
      filePath: uploadedFile.path,
      originalName: uploadedFile.originalname,
    });

    const sessionId = crypto.randomUUID();
    const session = buildSessionFromParsed({
      sessionId,
      originalName: uploadedFile.originalname,
      parsed,
    });

    const db = await getDb();
    db.data.sessions.unshift(session);
    await db.write();

    res.status(201).json({ session });
  } catch (err) {
    handleApiError(res, err);
  } finally {
    if (uploadedFile?.path) {
      await fs.unlink(uploadedFile.path).catch(() => {});
    }
  }
});

// Progressive SSE PDF ingestion via Parallel Multi-Agent pipeline
app.post('/api/upload/stream', upload.single('pdf'), async (req, res) => {
  const uploadedFile = req.file;

  const sendSse = (event, data) => {
    if (res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    if (!uploadedFile) {
      return res.status(400).json({
        error: 'No PDF file was uploaded. Please attach a .pdf file under field name "pdf".',
        code: 'NO_FILE',
      });
    }

    if (uploadedFile.size === 0) {
      throw new UnreadablePdfError('The uploaded PDF file is empty (0 bytes).');
    }

    if (!hasConfiguredApiKey()) {
      throw new MissingApiKeyError();
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sessionId = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    let currentSession = null;

    const finalParsed = await processPdfMultiAgent({
      filePath: uploadedFile.path,
      originalName: uploadedFile.originalname,
      onStatus: (statusPayload) => {
        sendSse('status', statusPayload);
      },
      onPartialReady: async (partialParsed) => {
        currentSession = buildSessionFromParsed({
          sessionId,
          originalName: uploadedFile.originalname,
          parsed: partialParsed,
          createdAt,
        });
        const db = await getDb();
        db.data.sessions.unshift(currentSession);
        await db.write();
        sendSse('session_ready', { session: currentSession });
      },
      onPartialUpdate: async (updatedParsed) => {
        currentSession = buildSessionFromParsed({
          sessionId,
          originalName: uploadedFile.originalname,
          parsed: updatedParsed,
          createdAt,
        });
        const db = await getDb();
        const idx = db.data.sessions.findIndex((s) => s.id === sessionId);
        if (idx !== -1) {
          db.data.sessions[idx] = currentSession;
        } else {
          db.data.sessions.unshift(currentSession);
        }
        await db.write();
        sendSse('questions_added', { session: currentSession });
      },
    });

    currentSession = buildSessionFromParsed({
      sessionId,
      originalName: uploadedFile.originalname,
      parsed: finalParsed,
      createdAt,
    });
    const db = await getDb();
    const idx = db.data.sessions.findIndex((s) => s.id === sessionId);
    if (idx !== -1) {
      db.data.sessions[idx] = currentSession;
    } else {
      db.data.sessions.unshift(currentSession);
    }
    await db.write();

    sendSse('complete', { session: currentSession });
    res.end();
  } catch (err) {
    if (!res.headersSent) {
      handleApiError(res, err);
    } else {
      const formatted =
        err instanceof MissingApiKeyError || err instanceof UnreadablePdfError
          ? { error: err.message, code: err.code }
          : formatGeminiError(err);
      sendSse('error', {
        error: formatted.error || formatted.message || 'PDF processing failed.',
        code: formatted.code,
      });
      res.end();
    }
  } finally {
    if (uploadedFile?.path) {
      await fs.unlink(uploadedFile.path).catch(() => {});
    }
  }
});

// Interactive AI Tutor (highlight-to-ask + persistent drawer)
app.post('/api/ask-ai', async (req, res) => {
  try {
    const { selectedText = '', questionContext = '', userPrompt = '', sessionId, history = [] } =
      req.body || {};

    if (!userPrompt.trim() && !selectedText.trim()) {
      return res.status(400).json({
        error: 'Provide either a question prompt or highlighted text.',
        code: 'INVALID_INPUT',
      });
    }

    let sessionMeta = null;
    if (sessionId) {
      const db = await getDb();
      sessionMeta = db.data.sessions.find((s) => s.id === sessionId) || null;
    }

    const reply = await askAiTutor({
      selectedText: selectedText.trim(),
      questionContext: questionContext.trim(),
      userPrompt: userPrompt.trim(),
      sessionMeta,
      history,
    });

    res.json({ reply });
  } catch (err) {
    handleApiError(res, err);
  }
});

// Subjective Answer Grading Endpoint
app.post('/api/evaluate-subjective', async (req, res) => {
  try {
    const { questionText = '', modelAnswer = '', userAnswer = '', rubricPoints = [] } =
      req.body || {};

    if (!questionText.trim() || !userAnswer.trim()) {
      return res.status(400).json({
        error: 'Both questionText and userAnswer are required for evaluation.',
        code: 'INVALID_INPUT',
      });
    }

    const evaluation = await evaluateSubjectiveAnswer({
      questionText: questionText.trim(),
      modelAnswer: modelAnswer.trim(),
      userAnswer: userAnswer.trim(),
      rubricPoints: Array.isArray(rubricPoints) ? rubricPoints : [],
    });

    res.json({ evaluation });
  } catch (err) {
    handleApiError(res, err);
  }
});

// Aggregated Progress & Review Queue
app.get('/api/progress', async (_req, res, next) => {
  try {
    const db = await getDb();
    const summary = computeProgressSummary(db.data);
    res.json(summary);
  } catch (err) {
    next(err);
  }
});

// Update progress for an attempted or bookmarked question
app.post('/api/progress/update', async (req, res, next) => {
  try {
    const {
      questionId,
      sessionId,
      isCorrect,
      userSelectedOption,
      userWrittenAnswer,
      topicTag,
      isBookmarked,
      score,
      evaluation,
      toggleBookmarkOnly,
    } = req.body || {};

    if (!questionId) {
      return res.status(400).json({ error: 'questionId is required.' });
    }

    const db = await getDb();
    const existing = db.data.progress[questionId] || {
      questionId,
      sessionId: sessionId || '',
      topicTag: topicTag || 'Computer Science',
      isAttempted: false,
      isCorrect: false,
      userSelectedOption: null,
      userWrittenAnswer: '',
      score: null,
      evaluation: null,
      isBookmarked: false,
    };

    const now = new Date().toISOString();

    const updated = {
      ...existing,
      sessionId: sessionId ?? existing.sessionId,
      topicTag: topicTag ?? existing.topicTag,
      isBookmarked: typeof isBookmarked === 'boolean' ? isBookmarked : existing.isBookmarked,
      updatedAt: now,
    };

    if (!toggleBookmarkOnly) {
      updated.isAttempted = true;
      if (typeof isCorrect === 'boolean') updated.isCorrect = isCorrect;
      if (typeof userSelectedOption === 'number') updated.userSelectedOption = userSelectedOption;
      if (typeof userWrittenAnswer === 'string') updated.userWrittenAnswer = userWrittenAnswer;
      if (typeof score === 'number') updated.score = score;
      if (evaluation !== undefined) updated.evaluation = evaluation;
    }

    db.data.progress[questionId] = updated;

    if (sessionId) {
      const session = db.data.sessions.find((s) => s.id === sessionId);
      if (session) session.updatedAt = now;
    }

    await db.write();
    const summary = computeProgressSummary(db.data);
    res.json({ entry: updated, progress: summary });
  } catch (err) {
    next(err);
  }
});

// Global error handler (including multer file filter errors)
app.use((err, _req, res, _next) => {
  handleApiError(res, err);
});

app.listen(PORT, () => {
  console.log(`PrepTech server listening on http://localhost:${PORT}`);
  console.log(`Gemini model: ${GEMINI_MODEL} | API key configured: ${hasConfiguredApiKey()}`);
});
