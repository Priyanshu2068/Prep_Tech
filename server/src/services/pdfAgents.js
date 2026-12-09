import fs from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import {
  GEMINI_MODEL,
  PDF_EXTRACTION_SCHEMA,
  UnreadablePdfError,
  createPdfContentPart,
  getGeminiClient,
  withGeminiRetry,
} from './gemini.js';

const MAX_PARALLEL_AGENTS = 4;

/**
 * Splits a PDF buffer into up to MAX_PARALLEL_AGENTS balanced page chunks.
 * Falls back to a single chunk if the PDF is <= 3 pages or cannot be parsed by pdf-lib.
 */
async function splitPdfIntoChunks(pdfBuffer) {
  try {
    const srcDoc = await PDFDocument.load(pdfBuffer, { ignoreEncryption: true });
    const totalPages = srcDoc.getPageCount();

    if (totalPages <= 3) {
      return {
        totalPages,
        chunks: [{ index: 0, startPage: 1, endPage: totalPages, buffer: pdfBuffer }],
      };
    }

    const agentCount =
      totalPages <= 5 ? 2 : totalPages <= 8 ? 3 : MAX_PARALLEL_AGENTS;
    const baseSize = Math.floor(totalPages / agentCount);
    const remainder = totalPages % agentCount;

    const chunks = [];
    let cursor = 0;

    for (let i = 0; i < agentCount; i += 1) {
      const count = baseSize + (i < remainder ? 1 : 0);
      const pageIndices = [];
      for (let p = 0; p < count; p += 1) {
        pageIndices.push(cursor + p);
      }

      const subDoc = await PDFDocument.create();
      const copiedPages = await subDoc.copyPages(srcDoc, pageIndices);
      copiedPages.forEach((page) => subDoc.addPage(page));
      const chunkBytes = await subDoc.save();

      chunks.push({
        index: i,
        startPage: cursor + 1,
        endPage: cursor + count,
        buffer: Buffer.from(chunkBytes),
      });
      cursor += count;
    }

    return { totalPages, chunks };
  } catch (err) {
    console.warn('[PDF Splitter] Falling back to single-agent mode:', err.message);
    return {
      totalPages: 1,
      chunks: [{ index: 0, startPage: 1, endPage: 1, buffer: pdfBuffer }],
    };
  }
}

function buildChunkPrompt({ chunkIndex, totalChunks, startPage, endPage }) {
  const scopeNote =
    totalChunks > 1
      ? `This is section ${chunkIndex + 1} of ${totalChunks} (pages ${startPage}-${endPage}) of a larger Computer Science exam PDF.`
      : 'Analyze the attached Computer Science PDF carefully, including diagrams, code snippets, math formulas, and tables.';

  const metadataRule =
    chunkIndex === 0
      ? `Set "title", "summary", "documentType", and "detectedTopics" accurately from this section.`
      : `Provide a placeholder "title" and "summary" (can be brief), "documentType", and "detectedTopics" found in these pages.`;

  const notesTarget =
    totalChunks > 1
      ? 'generate 3-4 high-yield, exam-oriented questions strictly from these pages (mix of MCQ and SUBJECTIVE)'
      : 'generate 6-10 high-yield, exam-oriented questions strictly from this document (mix of MCQ and SUBJECTIVE)';

  return `You are an expert Computer Science professor preparing students for AKTU / MCA university exams and UGC NET CS competitive exams.

${scopeNote}
Keep explanations crisp and direct (1-2 sentences for MCQ shortExplanation) so processing is fast.

First verify readability:
- If these pages are completely blank, corrupted, or an illegible scan, set "isReadable": false and explain in "unreadableReason" with "questions": [].
- If these pages are only a cover page, instructions, or index without exam questions, set "isReadable": true and "questions": [].

Otherwise set "isReadable": true and classify the document into one of 3 cases:
1. Case A ("MCQ_PAPER"): Previous Year Question Paper / MCQ test.
   - Extract ALL MCQs in these pages verbatim (preserve code blocks in fenced markdown \`\`\`c, \`\`\`python, \`\`\`sql, tables in Markdown, and math formulas).
   - Provide 4 clean option strings in "options" (strip "A.", "(a)", etc.) and exact 0-based "correctOptionIndex" (0-3).
   - Write a crisp 1-2 sentence "shortExplanation". Set "modelAnswer": "" and "rubricPoints": [].
2. Case B ("SUBJECTIVE_PAPER"): Descriptive/open-ended exam questions without MCQs.
   - Extract open-ended questions verbatim with "type": "SUBJECTIVE", "options": [], "correctOptionIndex": -1, "shortExplanation": "".
   - Generate a structured Markdown "modelAnswer" and 3-4 concise "rubricPoints".
3. Case C ("LECTURE_NOTES"): Lecture notes, slides, or textbook chapter without exam questions.
   - Extract key topics and ${notesTarget} for AKTU/MCA & UGC NET CS.

${metadataRule}`;
}

function mergeChunkResults(resultsByChunk, totalChunks, fallbackName) {
  const orderedChunks = [];
  for (let i = 0; i < totalChunks; i += 1) {
    if (resultsByChunk[i]) {
      orderedChunks.push(resultsByChunk[i]);
    }
  }

  const primary = resultsByChunk[0] || orderedChunks[0];
  if (!primary) return null;

  const seenQuestionKeys = new Set();
  const mergedQuestions = [];

  for (let chunkIdx = 0; chunkIdx < totalChunks; chunkIdx += 1) {
    const chunkRes = resultsByChunk[chunkIdx];
    if (!chunkRes || !Array.isArray(chunkRes.questions)) continue;
    for (let localIdx = 0; localIdx < chunkRes.questions.length; localIdx += 1) {
      const q = chunkRes.questions[localIdx];
      const normalizedKey = (q.questionText || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 140)
        .toLowerCase();
      if (!normalizedKey || seenQuestionKeys.has(normalizedKey)) continue;
      seenQuestionKeys.add(normalizedKey);
      mergedQuestions.push({
        ...q,
        idKey: `c${chunkIdx}-q${localIdx + 1}`,
      });
    }
  }

  const topicSet = new Set();
  for (const chunkRes of orderedChunks) {
    for (const t of chunkRes.detectedTopics || []) {
      if (t?.trim()) topicSet.add(t.trim());
    }
  }

  const anyReadable = orderedChunks.some((c) => c.isReadable);
  const unreadableReasons = orderedChunks
    .map((c) => c.unreadableReason)
    .filter(Boolean)
    .join(' ');

  return {
    isReadable: anyReadable,
    unreadableReason: unreadableReasons,
    documentType: primary.documentType || 'MCQ_PAPER',
    title: primary.title || fallbackName.replace(/\.pdf$/i, ''),
    summary: primary.summary || '',
    detectedTopics: Array.from(topicSet).slice(0, 10),
    questions: mergedQuestions,
  };
}

/**
 * Runs a single PDF chunk through Gemini with direct inlineData (<=14MB) or File API fallback.
 */
async function runExtractorAgent(ai, { chunk, totalChunks, originalName }) {
  const { part, cleanup } = await createPdfContentPart(ai, {
    buffer: chunk.buffer,
    displayName: `${originalName}-part-${chunk.index + 1}.pdf`,
  });

  try {
    const prompt = buildChunkPrompt({
      chunkIndex: chunk.index,
      totalChunks,
      startPage: chunk.startPage,
      endPage: chunk.endPage,
    });

    const response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [part, prompt],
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
      throw new Error(`Extractor agent ${chunk.index + 1} returned an empty response.`);
    }

    return JSON.parse(rawText);
  } finally {
    if (cleanup) cleanup();
  }
}

/**
 * Parallel Multi-Agent PDF Pipeline:
 * 1. Splits multi-page PDFs into up to 4 page chunks via pdf-lib.
 * 2. Launches concurrent Gemini agents in parallel (Promise.allSettled).
 * 3. Emits progressive updates as soon as Agent 1 (and subsequent agents) complete.
 */
export async function processPdfMultiAgent({
  filePath,
  originalName,
  onStatus,
  onPartialReady,
  onPartialUpdate,
}) {
  const ai = getGeminiClient();
  const pdfBuffer = await fs.readFile(filePath);
  const { totalPages, chunks } = await splitPdfIntoChunks(pdfBuffer);
  const totalChunks = chunks.length;

  onStatus?.({
    phase: 'agents_started',
    totalPages,
    totalAgents: totalChunks,
    agents: chunks.map((c) => ({
      index: c.index,
      startPage: c.startPage,
      endPage: c.endPage,
      status: 'running',
      questionCount: 0,
    })),
  });

  const resultsByChunk = new Array(totalChunks).fill(null);
  let hasEmittedInitial = false;
  let completedCount = 0;

  // Serialize progressive emission checks cleanly
  let updateChain = Promise.resolve();

  const agentPromises = chunks.map(async (chunk) => {
    try {
      const parsed = await runExtractorAgent(ai, {
        chunk,
        totalChunks,
        originalName,
      });
      resultsByChunk[chunk.index] = parsed;
      completedCount += 1;

      onStatus?.({
        phase: 'agent_done',
        agentIndex: chunk.index,
        status: 'done',
        startPage: chunk.startPage,
        endPage: chunk.endPage,
        questionCount: Array.isArray(parsed.questions) ? parsed.questions.length : 0,
        completedAgents: completedCount,
        totalAgents: totalChunks,
      });

      // Emit progressive session as soon as Chunk 0 (or any chunk with questions once Chunk 0 is done) finishes
      updateChain = updateChain.then(async () => {
        const merged = mergeChunkResults(resultsByChunk, totalChunks, originalName);
        if (!merged) return;

        if (!hasEmittedInitial && resultsByChunk[0] && merged.questions.length > 0) {
          hasEmittedInitial = true;
          await onPartialReady?.(merged);
        } else if (hasEmittedInitial) {
          await onPartialUpdate?.(merged);
        }
      });

      await updateChain;
      return { ok: true, index: chunk.index };
    } catch (err) {
      completedCount += 1;
      onStatus?.({
        phase: 'agent_failed',
        agentIndex: chunk.index,
        status: 'failed',
        startPage: chunk.startPage,
        endPage: chunk.endPage,
        error: err.message,
        completedAgents: completedCount,
        totalAgents: totalChunks,
      });
      return { ok: false, index: chunk.index, error: err };
    }
  });

  const outcomes = await Promise.all(agentPromises);
  await updateChain;

  const finalMerged = mergeChunkResults(resultsByChunk, totalChunks, originalName);
  if (!finalMerged) {
    const firstErr = outcomes.find((o) => !o.ok)?.error;
    throw firstErr || new Error('All extractor agents failed to process the PDF.');
  }

  if (!finalMerged.isReadable || finalMerged.questions.length === 0) {
    throw new UnreadablePdfError(
      finalMerged.unreadableReason ||
        'No readable exam content or questions could be extracted from this PDF.'
    );
  }

  if (!hasEmittedInitial) {
    // e.g., Chunk 0 was an index page with 0 questions while Chunk 1+ had questions
    hasEmittedInitial = true;
    await onPartialReady?.(finalMerged);
  }

  return finalMerged;
}
