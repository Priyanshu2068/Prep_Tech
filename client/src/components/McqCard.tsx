import { Bookmark, CheckCircle2, Lightbulb, Sparkles, XCircle } from 'lucide-react';
import type { ProgressEntry, Question } from '../types';
import { MarkdownContent } from './MarkdownContent';

interface McqCardProps {
  question: Question;
  index: number;
  total: number;
  progress: ProgressEntry | undefined;
  onSelectOption: (optionIndex: number) => void;
  onToggleBookmark: () => void;
  onAskAboutQuestion: (snippet?: string) => void;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'];

export function McqCard({
  question,
  index,
  total,
  progress,
  onSelectOption,
  onToggleBookmark,
  onAskAboutQuestion,
}: McqCardProps) {
  const isAttempted = Boolean(progress?.isAttempted && progress.userSelectedOption !== null);
  const selectedOption = progress?.userSelectedOption ?? null;
  const isBookmarked = Boolean(progress?.isBookmarked);

  return (
    <div
      data-selectable-study-area="true"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 shadow-sm space-y-6"
    >
      {/* Question Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">
            Q{index + 1} / {total}
          </span>
          <span className="rounded-full bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-0.5 text-xs font-medium text-indigo-600 dark:text-indigo-300">
            {question.topicTag}
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
              question.difficulty === 'Hard'
                ? 'bg-rose-500/10 text-rose-600 dark:text-rose-300'
                : question.difficulty === 'Easy'
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                  : 'bg-amber-500/10 text-amber-600 dark:text-amber-300'
            }`}
          >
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
            aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark question'}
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

      {/* Question Body (selectable for floating Ask Gemini popover) */}
      <div className="text-slate-900 dark:text-slate-100">
        <MarkdownContent content={question.questionText} />
      </div>

      {/* Option Cards */}
      <div className="space-y-3">
        {question.options.map((option, optIdx) => {
          const isCorrectOption = optIdx === question.correctOptionIndex;
          const isSelectedOption = selectedOption === optIdx;

          let cardStyle =
            'border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-950/50 hover:border-indigo-500/60 hover:bg-indigo-500/5';
          let badgeStyle =
            'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200';

          if (isAttempted) {
            if (isCorrectOption) {
              cardStyle = 'bg-emerald-500/20 border-emerald-500 text-slate-900 dark:text-white';
              badgeStyle = 'bg-emerald-500 border-emerald-500 text-white';
            } else if (isSelectedOption && !isCorrectOption) {
              cardStyle = 'bg-rose-500/20 border-rose-500 text-slate-900 dark:text-white';
              badgeStyle = 'bg-rose-500 border-rose-500 text-white';
            } else {
              cardStyle =
                'border-slate-200/70 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 opacity-65';
            }
          }

          return (
            <button
              key={optIdx}
              type="button"
              disabled={isAttempted}
              onClick={() => onSelectOption(optIdx)}
              className={`w-full flex items-start gap-3.5 rounded-xl border p-4 text-left transition ${cardStyle} ${
                isAttempted ? 'cursor-default' : 'cursor-pointer'
              }`}
            >
              <span
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-bold transition ${badgeStyle}`}
              >
                {OPTION_LABELS[optIdx] || optIdx + 1}
              </span>

              <div className="flex-1 min-w-0 pt-0.5">
                <MarkdownContent content={option} />
              </div>

              {isAttempted && isCorrectOption && (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500 mt-0.5" />
              )}
              {isAttempted && isSelectedOption && !isCorrectOption && (
                <XCircle className="h-5 w-5 shrink-0 text-rose-500 mt-0.5" />
              )}
            </button>
          );
        })}
      </div>

      {/* Instant Explanation Panel */}
      {isAttempted && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 dark:bg-emerald-950/20 p-4 sm:p-5 space-y-2.5 animate-in fade-in duration-200">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              <Lightbulb className="h-4 w-4" />
              <span>Explanation</span>
            </div>
            <button
              type="button"
              onClick={() => onAskAboutQuestion(question.shortExplanation)}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Ask Gemini to elaborate →
            </button>
          </div>
          <div className="text-slate-700 dark:text-slate-200">
            <MarkdownContent
              content={
                question.shortExplanation ||
                `Correct answer is Option ${OPTION_LABELS[question.correctOptionIndex] || question.correctOptionIndex + 1}.`
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
