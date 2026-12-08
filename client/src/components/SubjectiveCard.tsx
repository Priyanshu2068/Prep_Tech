import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Send,
  Sparkles,
} from 'lucide-react';
import { evaluateSubjective } from '../api';
import type { ProgressEntry, Question, SubjectiveEvaluation } from '../types';
import { MarkdownContent } from './MarkdownContent';

interface SubjectiveCardProps {
  question: Question;
  index: number;
  total: number;
  progress: ProgressEntry | undefined;
  onEvaluated: (userAnswer: string, evaluation: SubjectiveEvaluation) => void;
  onToggleBookmark: () => void;
  onAskAboutQuestion: (snippet?: string) => void;
}

export function SubjectiveCard({
  question,
  index,
  total,
  progress,
  onEvaluated,
  onToggleBookmark,
  onAskAboutQuestion,
}: SubjectiveCardProps) {
  const [answer, setAnswer] = useState(progress?.userWrittenAnswer || '');
  const [evaluation, setEvaluation] = useState<SubjectiveEvaluation | null>(
    progress?.evaluation || null
  );
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showModelAnswer, setShowModelAnswer] = useState(false);

  useEffect(() => {
    setAnswer(progress?.userWrittenAnswer || '');
    setEvaluation(progress?.evaluation || null);
    setError(null);
    setShowModelAnswer(false);
  }, [question.id, progress?.userWrittenAnswer, progress?.evaluation]);

  const trimmed = answer.trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
  const charCount = answer.length;
  const isBookmarked = Boolean(progress?.isBookmarked);

  const handleEvaluate = async () => {
    if (!trimmed) return;
    setError(null);
    setIsEvaluating(true);
    try {
      const { evaluation: result } = await evaluateSubjective({
        questionText: question.questionText,
        modelAnswer: question.modelAnswer,
        userAnswer: trimmed,
        rubricPoints: question.rubricPoints,
      });
      setEvaluation(result);
      onEvaluated(trimmed, result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to evaluate answer.');
    } finally {
      setIsEvaluating(false);
    }
  };

  return (
    <div
      data-selectable-study-area="true"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 shadow-sm space-y-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">
            Q{index + 1} / {total}
          </span>
          <span className="rounded-full bg-purple-500/10 border border-purple-500/20 px-2.5 py-0.5 text-xs font-medium text-purple-600 dark:text-purple-300">
            Subjective
          </span>
          <span className="rounded-full bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-0.5 text-xs font-medium text-indigo-600 dark:text-indigo-300">
            {question.topicTag}
          </span>
          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            {question.difficulty}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onAskAboutQuestion()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-indigo-500/50 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-300 transition cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
            <span>Ask AI</span>
          </button>

          <button
            type="button"
            onClick={onToggleBookmark}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              isBookmarked
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-amber-500'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
            <span>{isBookmarked ? 'Bookmarked' : 'Bookmark'}</span>
          </button>
        </div>
      </div>

      {/* Question Prompt */}
      <div className="text-slate-900 dark:text-slate-100">
        <MarkdownContent content={question.questionText} />
      </div>

      {/* Writing Area */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <label htmlFor={`subjective-${question.id}`} className="font-medium">
            Your Descriptive Answer (supports prose, formulas, or code)
          </label>
          <span className="font-mono">
            {wordCount} {wordCount === 1 ? 'word' : 'words'} • {charCount} chars
          </span>
        </div>

        <textarea
          id={`subjective-${question.id}`}
          rows={8}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="Write your structured answer here... Include definitions, key properties, complexity/algorithms, or pseudocode."
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-950 focus:outline-none leading-relaxed"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => setShowModelAnswer((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 cursor-pointer"
          >
            {showModelAnswer ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
            <span>{showModelAnswer ? 'Hide Model Answer & Rubric' : 'View Model Answer & Rubric'}</span>
          </button>

          <button
            type="button"
            disabled={!trimmed || isEvaluating}
            onClick={handleEvaluate}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm disabled:opacity-45 transition cursor-pointer"
          >
            {isEvaluating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Evaluating with Gemini...</span>
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                <span>Submit & Evaluate with Gemini</span>
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* AI Evaluation Feedback Card */}
      {evaluation && (
        <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 dark:bg-indigo-950/20 p-5 space-y-4 animate-in fade-in duration-200">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-500/20 pb-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-indigo-500" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Gemini Examiner Evaluation
              </h3>
            </div>
            <span
              className={`rounded-full px-3 py-1 font-mono text-xs font-bold ${
                evaluation.score >= 7
                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                  : evaluation.score >= 4.5
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40'
                    : 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/40'
              }`}
            >
              Score: {evaluation.score} / 10
            </span>
          </div>

          {evaluation.missingKeywords.length > 0 && (
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300 mb-1.5">
                Missing Technical Keywords
              </div>
              <div className="flex flex-wrap gap-1.5">
                {evaluation.missingKeywords.map((kw, i) => (
                  <span
                    key={i}
                    className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-800 dark:text-amber-200"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            </div>
          )}

          {evaluation.misconceptions.length > 0 && (
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300 mb-1">
                Misconceptions to Fix
              </div>
              <ul className="list-disc pl-5 text-xs sm:text-sm text-rose-700 dark:text-rose-200 space-y-1">
                {evaluation.misconceptions.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Detailed Critique
            </div>
            <MarkdownContent content={evaluation.detailedCritique} />
          </div>

          {evaluation.improvedVersion && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/70 p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1.5">
                Improved Full-Marks Version
              </div>
              <MarkdownContent content={evaluation.improvedVersion} />
            </div>
          )}
        </div>
      )}

      {/* Collapsible Model Answer & Rubric */}
      {showModelAnswer && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-5 space-y-4">
          {question.rubricPoints.length > 0 && (
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                Key Examiner Rubric Points
              </div>
              <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                {question.rubricPoints.map((pt, i) => (
                  <li key={i}>{pt}</li>
                ))}
              </ul>
            </div>
          )}
          {question.modelAnswer && (
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Reference Model Answer
              </div>
              <MarkdownContent content={question.modelAnswer} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
