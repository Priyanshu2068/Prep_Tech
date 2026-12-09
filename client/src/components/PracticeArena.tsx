import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Filter,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { useTextSelection } from '../hooks/useTextSelection';
import type {
  ProgressEntry,
  Question,
  QuestionType,
  ReviewQuestion,
  StudySession,
  SubjectiveEvaluation,
} from '../types';
import { FloatingAskPopover } from './FloatingAskPopover';
import { McqCard } from './McqCard';
import { SubjectiveCard } from './SubjectiveCard';

interface PracticeArenaProps {
  mode: 'session' | 'review';
  session: StudySession | null;
  isStreaming?: boolean;
  reviewQueue: ReviewQuestion[];
  attemptsByQuestionId: Record<string, ProgressEntry>;
  onBackToDashboard: () => void;
  onActiveQuestionChange: (q: Question | null) => void;
  onAskGeminiSnippet: (snippet: string, q: Question) => void;
  onUpdateProgress: (payload: {
    questionId: string;
    sessionId?: string;
    isCorrect?: boolean;
    userSelectedOption?: number;
    userWrittenAnswer?: string;
    topicTag?: string;
    isBookmarked?: boolean;
    score?: number;
    evaluation?: SubjectiveEvaluation;
    toggleBookmarkOnly?: boolean;
  }) => Promise<void>;
}

export function PracticeArena({
  mode,
  session,
  isStreaming = false,
  reviewQueue,
  attemptsByQuestionId,
  onBackToDashboard,
  onActiveQuestionChange,
  onAskGeminiSnippet,
  onUpdateProgress,
}: PracticeArenaProps) {
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const { selection, clearSelection } = useTextSelection(arenaRef);

  const [typeFilter, setTypeFilter] = useState<'ALL' | QuestionType>('ALL');
  const [currentIndex, setCurrentIndex] = useState(0);

  // In review mode, track retry overrides locally until the user selects a new option
  const [reviewRetryIds, setReviewRetryIds] = useState<Record<string, boolean>>({});

  const baseQuestions: (Question & { sessionId?: string })[] = useMemo(() => {
    if (mode === 'review') {
      return reviewQueue;
    }
    return (session?.questions || []).map((q) => ({ ...q, sessionId: session?.id }));
  }, [mode, reviewQueue, session]);

  const filteredQuestions = useMemo(() => {
    if (typeFilter === 'ALL') return baseQuestions;
    return baseQuestions.filter((q) => q.type === typeFilter);
  }, [baseQuestions, typeFilter]);

  useEffect(() => {
    setCurrentIndex(0);
    setReviewRetryIds({});
  }, [mode, session?.id, typeFilter]);

  const safeIndex = Math.min(currentIndex, Math.max(0, filteredQuestions.length - 1));
  const currentQuestion = filteredQuestions[safeIndex] || null;

  useEffect(() => {
    onActiveQuestionChange(currentQuestion);
  }, [currentQuestion, onActiveQuestionChange]);

  // Keyboard arrow navigation when not typing in textarea/input
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['TEXTAREA', 'INPUT', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'ArrowRight' && safeIndex < filteredQuestions.length - 1) {
        setCurrentIndex((i) => i + 1);
      } else if (e.key === 'ArrowLeft' && safeIndex > 0) {
        setCurrentIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [safeIndex, filteredQuestions.length]);

  const hasMcq = baseQuestions.some((q) => q.type === 'MCQ');
  const hasSubjective = baseQuestions.some((q) => q.type === 'SUBJECTIVE');

  const getDisplayProgress = (q: Question): ProgressEntry | undefined => {
    if (mode === 'review' && reviewRetryIds[q.id]) {
      const orig = attemptsByQuestionId[q.id];
      return orig
        ? { ...orig, isAttempted: false, userSelectedOption: null }
        : undefined;
    }
    return attemptsByQuestionId[q.id];
  };

  const title =
    mode === 'review'
      ? 'Review Mistakes & Bookmarked Queue'
      : session?.title || 'Study Session';

  return (
    <div ref={arenaRef} className="space-y-5 relative">
      {/* Floating "Ask Gemini" Popover on text highlight */}
      <FloatingAskPopover
        selection={selection}
        onAsk={(snippet) => {
          if (currentQuestion) {
            onAskGeminiSnippet(snippet, currentQuestion);
          }
          clearSelection();
          window.getSelection()?.removeAllRanges();
        }}
      />

      {/* Arena Top Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 px-4 py-3.5 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                {title}
              </h1>
              {isStreaming && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-300">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>Syncing remaining pages...</span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Highlight any text in a question or explanation to ask Gemini directly
            </p>
          </div>
        </div>

        {/* Question type filter */}
        {hasMcq && hasSubjective && (
          <div className="flex items-center gap-1.5 self-start md:self-auto">
            <Filter className="h-3.5 w-3.5 text-slate-400 mr-1" />
            {(['ALL', 'MCQ', 'SUBJECTIVE'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setTypeFilter(tab)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                  typeFilter === tab
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab === 'ALL' ? 'All' : tab === 'MCQ' ? 'MCQs' : 'Subjective'}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Question Navigator Strip */}
      {filteredQuestions.length > 0 && (
        <div className="flex items-center justify-between gap-3 flex-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {filteredQuestions.map((q, idx) => {
              const entry = getDisplayProgress(q);
              const isCurrent = idx === safeIndex;
              let pillColor =
                'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-transparent';
              if (entry?.isAttempted) {
                pillColor = entry.isCorrect
                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                  : 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/40';
              } else if (entry?.isBookmarked) {
                pillColor =
                  'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40';
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-8 min-w-8 rounded-lg border px-2 font-mono text-xs font-semibold transition cursor-pointer ${pillColor} ${
                    isCurrent ? 'ring-2 ring-indigo-500 ring-offset-1 dark:ring-offset-slate-950' : ''
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          {mode === 'review' && currentQuestion?.type === 'MCQ' && (
            <button
              type="button"
              onClick={() =>
                setReviewRetryIds((prev) => ({
                  ...prev,
                  [currentQuestion.id]: true,
                }))
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-indigo-500/50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Retry Question</span>
            </button>
          )}
        </div>
      )}

      {/* Active Question Card */}
      {!currentQuestion ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-10 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            No questions match this view right now.
          </p>
        </div>
      ) : currentQuestion.type === 'MCQ' ? (
        <McqCard
          question={currentQuestion}
          index={safeIndex}
          total={filteredQuestions.length}
          progress={getDisplayProgress(currentQuestion)}
          onSelectOption={async (optIdx) => {
            setReviewRetryIds((prev) => {
              const next = { ...prev };
              delete next[currentQuestion.id];
              return next;
            });
            await onUpdateProgress({
              questionId: currentQuestion.id,
              sessionId: currentQuestion.sessionId || session?.id,
              isCorrect: optIdx === currentQuestion.correctOptionIndex,
              userSelectedOption: optIdx,
              topicTag: currentQuestion.topicTag,
            });
          }}
          onToggleBookmark={async () => {
            const currentBookmarked = Boolean(attemptsByQuestionId[currentQuestion.id]?.isBookmarked);
            await onUpdateProgress({
              questionId: currentQuestion.id,
              sessionId: currentQuestion.sessionId || session?.id,
              topicTag: currentQuestion.topicTag,
              isBookmarked: !currentBookmarked,
              toggleBookmarkOnly: true,
            });
          }}
          onAskAboutQuestion={(snippet) =>
            onAskGeminiSnippet(snippet || '', currentQuestion)
          }
        />
      ) : (
        <SubjectiveCard
          question={currentQuestion}
          index={safeIndex}
          total={filteredQuestions.length}
          progress={attemptsByQuestionId[currentQuestion.id]}
          onEvaluated={async (userAnswer, evaluation) => {
            await onUpdateProgress({
              questionId: currentQuestion.id,
              sessionId: currentQuestion.sessionId || session?.id,
              isCorrect: evaluation.score >= 6,
              userWrittenAnswer: userAnswer,
              score: evaluation.score,
              evaluation,
              topicTag: currentQuestion.topicTag,
            });
          }}
          onToggleBookmark={async () => {
            const currentBookmarked = Boolean(attemptsByQuestionId[currentQuestion.id]?.isBookmarked);
            await onUpdateProgress({
              questionId: currentQuestion.id,
              sessionId: currentQuestion.sessionId || session?.id,
              topicTag: currentQuestion.topicTag,
              isBookmarked: !currentBookmarked,
              toggleBookmarkOnly: true,
            });
          }}
          onAskAboutQuestion={(snippet) =>
            onAskGeminiSnippet(snippet || '', currentQuestion)
          }
        />
      )}

      {/* Prev / Next Footer */}
      {filteredQuestions.length > 1 && (
        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            disabled={safeIndex === 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:border-indigo-500/50 transition cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Previous</span>
          </button>

          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {safeIndex + 1} of {filteredQuestions.length}
          </span>

          <button
            type="button"
            disabled={safeIndex >= filteredQuestions.length - 1}
            onClick={() =>
              setCurrentIndex((i) => Math.min(filteredQuestions.length - 1, i + 1))
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs sm:text-sm font-semibold text-white disabled:opacity-40 transition cursor-pointer"
          >
            <span>Next Question</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
