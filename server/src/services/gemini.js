import { GoogleGenAI, Type, createPartFromUri } from '@google/genai';

export const GEMINI_MODEL = 'gemini-2.5-flash';

const TRANSIENT_STATUS_CODES = new Set([429, 500, 502, 503, 504]);

function extractErrorDetails(err) {
  const status = err?.status ?? err?.statusCode ?? err?.code;
  const rawMsg = typeof err?.message === 'string' ? err.message : '';

  try {
    if (rawMsg.trim().startsWith('{')) {
      const parsed = JSON.parse(rawMsg);
      const inner = parsed?.error || parsed;
      return {
        status: Number(inner?.code) || Number(status) || 500,
        apiStatus: inner?.status || '',
        message: inner?.message || rawMsg,
      };
    }
  } catch {
    // Fall back to raw error fields
  }

  return {
    status: Number(status) || 500,
    apiStatus: '',
    message: rawMsg || 'Unexpected Gemini API error.',
  };
}

function isTransientGeminiError(err) {
  const { status, apiStatus, message } = extractErrorDetails(err);
  if (TRANSIENT_STATUS_CODES.has(status)) return true;
  if (['UNAVAILABLE', 'RESOURCE_EXHAUSTED', 'INTERNAL'].includes(apiStatus)) return true;
  return /high demand|overloaded|temporarily unavailable|rate limit|quota/i.test(message);
}

/**
 * Retries transient Gemini 503/429 spikes with exponential backoff + jitter.
 */
async function withGeminiRetry(fn, maxAttempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (!isTransientGeminiError(err) || attempt === maxAttempts) {
        throw err;
      }
      const delayMs = 800 * 2 ** (attempt - 1) + Math.floor(Math.random() * 300);
      console.warn(
        `[Gemini Retry] Attempt ${attempt}/${maxAttempts} failed with transient error. Retrying in ${delayMs}ms...`
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

export function formatGeminiError(err) {
  const { status, apiStatus, message } = extractErrorDetails(err);
  if (status === 503 || apiStatus === 'UNAVAILABLE' || /high demand/i.test(message)) {
    return {
      statusCode: 503,
      code: 'GEMINI_UNAVAILABLE',
      message:
        'Gemini 2.5 Flash is temporarily experiencing high demand on Google servers. Please try again in a few seconds.',
    };
  }
  if (status === 429 || apiStatus === 'RESOURCE_EXHAUSTED') {
    return {
      statusCode: 429,
      code: 'GEMINI_RATE_LIMITED',
      message: 'Gemini API rate limit or quota exceeded. Please wait a moment and try again.',
    };
  }
  return {
    statusCode: status >= 400 && status < 600 ? status : 500,
    code: 'GEMINI_ERROR',
    message,
  };
}

export class MissingApiKeyError extends Error {
  constructor() {
    super(
      'GEMINI_API_KEY is missing or not configured in server/.env. Add a valid Google Gemini API key and restart the server.'
    );
    this.name = 'MissingApiKeyError';
    this.statusCode = 503;
    this.code = 'MISSING_API_KEY';
  }
}

export class UnreadablePdfError extends Error {
  constructor(reason) {
    super(
      reason ||
        'The uploaded PDF appears to be empty, corrupted, or an unreadable scan. Please upload a clearer or text-searchable PDF.'
    );
    this.name = 'UnreadablePdfError';
    this.statusCode = 422;
    this.code = 'UNREADABLE_PDF';
  }
}

/**
 * Returns an initialized GoogleGenAI client or throws MissingApiKeyError.
 */
export function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    throw new MissingApiKeyError();
  }
  return new GoogleGenAI({ apiKey });
}

const PDF_EXTRACTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    isReadable: {
      type: Type.BOOLEAN,
      description:
        'True if the PDF contains readable text, questions, formulas, code, or diagrams. False if blank, empty, or an illegible scan.',
    },
    unreadableReason: {
      type: Type.STRING,
      description: 'If isReadable is false, brief explanation of why the PDF could not be processed.',
    },
    documentType: {
      type: Type.STRING,
      enum: ['MCQ_PAPER', 'SUBJECTIVE_PAPER', 'LECTURE_NOTES'],
      description:
        'Detected category: MCQ_PAPER if it contains multiple-choice questions, SUBJECTIVE_PAPER if descriptive/open-ended exam questions without MCQs, or LECTURE_NOTES if textbook/notes without questions.',
    },
    title: {
      type: Type.STRING,
      description: 'Concise, descriptive title inferred from the PDF (e.g. AKTU Operating Systems 2024 or UGC NET CS Algorithms).',
    },
    summary: {
      type: Type.STRING,
      description: '1-2 sentence summary of the document contents and exam focus.',
    },
    detectedTopics: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'List of 2-8 core Computer Science topic tags found in the document.',
    },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: {
            type: Type.STRING,
            enum: ['MCQ', 'SUBJECTIVE'],
          },
          topicTag: {
            type: Type.STRING,
            description: 'Specific CS topic tag such as Deadlocks, Normalization, Turing Machines, Dynamic Programming.',
          },
          difficulty: {
            type: Type.STRING,
            enum: ['Easy', 'Medium', 'Hard'],
          },
          questionText: {
            type: Type.STRING,
            description:
              'Full question text in Markdown. Preserve code blocks with fenced ```language blocks, tables, and formulas accurately.',
          },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exactly 4 option strings for MCQ questions (without A/B/C/D prefix). Empty array for SUBJECTIVE.',
          },
          correctOptionIndex: {
            type: Type.INTEGER,
            description: '0-based index (0-3) of the correct option for MCQ, or -1 for SUBJECTIVE.',
          },
          shortExplanation: {
            type: Type.STRING,
            description: 'Concise, accurate explanation of why the correct option is right and key concept involved.',
          },
          modelAnswer: {
            type: Type.STRING,
            description: 'Structured Markdown model answer for SUBJECTIVE questions; empty string for MCQ.',
          },
          rubricPoints: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Key grading rubric points expected in a full-marks subjective answer; empty array for MCQ.',
          },
        },
        required: [
          'type',
          'topicTag',
          'difficulty',
          'questionText',
          'options',
          'correctOptionIndex',
          'shortExplanation',
          'modelAnswer',
          'rubricPoints',
        ],
      },
    },
  },
  required: [
    'isReadable',
    'unreadableReason',
    'documentType',
    'title',
    'summary',
    'detectedTopics',
    'questions',
  ],
};

const SUBJECTIVE_EVAL_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    score: {
      type: Type.NUMBER,
      description: 'Numeric score out of 10 (e.g. 7.5).',
    },
    missingKeywords: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Important technical terms or concepts missing from the student answer.',
    },
    misconceptions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Any factual errors or misconceptions found in the student answer (empty if none).',
    },
    detailedCritique: {
      type: Type.STRING,
      description: 'Constructive, exam-focused critique in Markdown explaining strengths and gaps.',
    },
    improvedVersion: {
      type: Type.STRING,
      description: 'A polished, full-marks exam-ready version of the answer in Markdown.',
    },
  },
  required: ['score', 'missingKeywords', 'misconceptions', 'detailedCritique', 'improvedVersion'],
};

/**
 * Waits for an uploaded Gemini file to reach ACTIVE state before inference.
 */
async function waitForFileActive(ai, initialFile) {
  let current = initialFile;
  if (current.state === 'ACTIVE') return current;

  let attempts = 0;
  while (current.state === 'PROCESSING' && attempts < 30) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    current = await ai.files.get({ name: current.name });
    attempts += 1;
  }
  if (current.state === 'FAILED') {
    throw new UnreadablePdfError('Gemini File API could not process this PDF file.');
  }
  return current;
}

/**
 * Uploads a local PDF to Gemini File API, runs structured extraction/generation,
 * and deletes the remote file afterward.
 */
export async function processPdfWithGemini({ filePath, originalName }) {
  const ai = getGeminiClient();
  let uploadedFile = null;

  try {
    uploadedFile = await ai.files.upload({
      file: filePath,
      config: {
        mimeType: 'application/pdf',
        displayName: originalName,
      },
    });

    const activeFile = await waitForFileActive(ai, uploadedFile);
    const pdfPart = createPartFromUri(activeFile.uri, activeFile.mimeType || 'application/pdf');

    const prompt = `You are an expert Computer Science professor preparing students for AKTU / MCA university exams and UGC NET CS competitive exams.

Analyze the attached PDF carefully, including any diagrams, code snippets, mathematical formulas, and tables.

First verify readability:
- If the PDF is blank, corrupted, has no legible content, or is an unreadable scan, set "isReadable": false and explain why in "unreadableReason" with an empty questions array.

Otherwise set "isReadable": true and classify the document into one of 3 cases:
1. Case A ("MCQ_PAPER"): The PDF is a Previous Year Question Paper or MCQ test paper.
   - Extract ALL MCQs verbatim (preserving code blocks in fenced markdown \`\`\`c, \`\`\`python, \`\`\`sql, etc., tables in Markdown, and math formulas clearly).
   - Determine the exact 0-based "correctOptionIndex" (0 to 3) and provide 4 clean option strings in "options" (strip leading "A.", "(a)", etc.).
   - Write a concise, accurate "shortExplanation". Set "modelAnswer": "" and "rubricPoints": [].
2. Case B ("SUBJECTIVE_PAPER"): The PDF contains descriptive/open-ended university or model exam questions without MCQs.
   - Extract the open-ended questions verbatim with "type": "SUBJECTIVE".
   - Set "options": [], "correctOptionIndex": -1, "shortExplanation": "".
   - Generate a well-structured Markdown "modelAnswer" and 3-5 concise "rubricPoints".
3. Case C ("LECTURE_NOTES"): The PDF is lecture notes, slides, or a textbook chapter without exam questions.
   - Extract the key topics and generate 6-10 high-yield, exam-oriented questions strictly grounded in the document: a mix of MCQs (type: "MCQ") and Descriptive questions (type: "SUBJECTIVE") appropriate for AKTU/MCA and UGC NET CS.
   - Ensure every generated MCQ has 4 options, exact correctOptionIndex, and shortExplanation; and every SUBJECTIVE question has modelAnswer and rubricPoints.`;

    const response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [pdfPart, prompt],
        config: {
          responseMimeType: 'application/json',
          responseSchema: PDF_EXTRACTION_SCHEMA,
          temperature: 0.2,
          thinkingConfig: { thinkingBudget: 0 },
        },
      })
    );

    const rawText = response.text;
    if (!rawText) {
      throw new Error('Gemini returned an empty response while analyzing the PDF.');
    }

    const parsed = JSON.parse(rawText);
    if (!parsed.isReadable || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      throw new UnreadablePdfError(
        parsed.unreadableReason || 'No readable exam content or questions could be extracted from this PDF.'
      );
    }

    return parsed;
  } finally {
    if (uploadedFile?.name) {
      // Delete remote Gemini file in background so response isn't delayed
      void ai.files.delete({ name: uploadedFile.name }).catch((cleanupErr) => {
        console.warn('Warning: failed to delete remote Gemini file:', cleanupErr.message);
      });
    }
  }
}

/**
 * Answers a student follow-up doubt using highlighted text and question context.
 */
export async function askAiTutor({ selectedText, questionContext, userPrompt, sessionMeta, history = [] }) {
  const ai = getGeminiClient();

  const contextParts = [];
  if (sessionMeta) {
    contextParts.push(
      `Study Session: "${sessionMeta.title}" (Topics: ${(sessionMeta.detectedTopics || []).join(', ')})`
    );
  }
  if (questionContext) {
    contextParts.push(`Current Question Context:\n${questionContext}`);
  }
  if (selectedText) {
    contextParts.push(`Highlighted Snippet by Student:\n"${selectedText}"`);
  }

  const recentHistory = Array.isArray(history)
    ? history
        .slice(-6)
        .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content}`)
        .join('\n\n')
    : '';

  const prompt = `${contextParts.join('\n\n')}

${recentHistory ? `Recent Conversation:\n${recentHistory}\n\n` : ''}Student Request:
${userPrompt || 'Explain the highlighted snippet clearly in the context of this Computer Science question.'}`;

  const response = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction:
          'You are an encouraging, crystal-clear Computer Science exam tutor helping students prepare for AKTU/MCA university exams and UGC NET CS. Use Markdown with fenced code blocks, complexity analysis, and step-by-step derivations where helpful. Keep explanations focused, accurate, and easy to revise.',
        temperature: 0.35,
        thinkingConfig: { thinkingBudget: 0 },
      },
    })
  );

  return response.text || 'I could not generate an explanation. Please try rephrasing your question.';
}

/**
 * Evaluates a student's written subjective response against the model answer and rubric.
 */
export async function evaluateSubjectiveAnswer({ questionText, modelAnswer, userAnswer, rubricPoints = [] }) {
  const ai = getGeminiClient();

  const prompt = `Grade the student's Computer Science exam answer out of 10.

Question:
${questionText}

Reference Model Answer:
${modelAnswer || 'N/A'}

${rubricPoints.length > 0 ? `Key Rubric Points:\n- ${rubricPoints.join('\n- ')}\n` : ''}
Student's Written Answer:
${userAnswer}

Be fair, rigorous like an AKTU/MCA & UGC NET CS examiner, identify missing technical keywords, highlight any misconceptions, give constructive feedback, and write a clean improved full-marks version.`;

  const response = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: SUBJECTIVE_EVAL_SCHEMA,
        temperature: 0.2,
        thinkingConfig: { thinkingBudget: 0 },
      },
    })
  );

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Gemini returned an empty evaluation.');
  }
  return JSON.parse(rawText);
}
