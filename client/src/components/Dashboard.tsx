import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  FileCode2,
  Flame,
  Layers,
  RotateCcw,
  Target,
  Trash2,
} from 'lucide-react';
import type { BackendStatus, DocumentType, ProgressSummary, StudySession } from '../types';
import { PdfUploader } from './PdfUploader';

interface DashboardProps {
  backendStatus: BackendStatus;
  onRetryBackend: () => void;
  progress: ProgressSummary | null;
  onSessionCreated: (session: StudySession) => void;
  onStreamSessionReady?: (session: StudySession) => void;
  onStreamQuestionsAdded?: (session: StudySession) => void;
  onStreamComplete?: (session: StudySession) => void;
  onStreamError?: () => void;
  onOpenSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onStartReviewQueue: () => void;
}

const DOC_TYPE_LABEL: Record<DocumentType, { label: string; color: string }> = {
  MCQ_PAPER: {
    label: 'MCQ Paper',
    color: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border-indigo-500/20',
  },
  SUBJECTIVE_PAPER: {
    label: 'Subjective Paper',
    color: 'bg-purple-500/10 text-purple-600 dark:text-purple-300 border-purple-500/20',
  },
  LECTURE_NOTES: {
    label: 'Lecture Notes',
    color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 border-emerald-500/20',
  },
};

export function Dashboard({
  backendStatus,
  onRetryBackend,
  progress,
  onSessionCreated,
  onStreamSessionReady,
  onStreamQuestionsAdded,
  onStreamComplete,
  onStreamError,
  onOpenSession,
  onDeleteSession,
  onStartReviewQueue,
}: DashboardProps) {
  const totalSolved = progress?.totalSolved ?? 0;
  const totalQuestions = progress?.totalQuestions ?? 0;
  const accuracy = progress?.accuracy ?? 0;
  const topicBreakdown = progress?.topicBreakdown ?? [];
  const reviewQueue = progress?.reviewQueue ?? [];
  const sessionSummaries = progress?.sessionSummaries ?? [];

  return (
    <div className="space-y-6">
      {/* Stats Ribbon */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Questions Solved</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-slate-900 dark:text-white">{totalSolved}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">/ {totalQuestions}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Overall Accuracy</span>
            <Target className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-bold text-slate-900 dark:text-white">{accuracy}%</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Topics Covered</span>
            <Layers className="h-4 w-4 text-purple-500" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-white">
              {topicBreakdown.length}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Review Queue</span>
            <Flame className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-white">
              {reviewQueue.length}
            </span>
          </div>
        </div>
      </div>

      {/* PDF Uploader */}
      <PdfUploader
        backendStatus={backendStatus}
        onRetryBackend={onRetryBackend}
        onSessionCreated={onSessionCreated}
        onStreamSessionReady={onStreamSessionReady}
        onStreamQuestionsAdded={onStreamQuestionsAdded}
        onStreamComplete={onStreamComplete}
        onStreamError={onStreamError}
      />

      {/* Weak / Review Queue Banner */}
      {reviewQueue.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-300">
              <RotateCcw className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Next Study Phase: {reviewQueue.length}{' '}
                {reviewQueue.length === 1 ? 'Question' : 'Questions'} Ready for Review
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Includes questions you answered incorrectly and items you bookmarked for revision.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onStartReviewQueue}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-2.5 text-xs sm:text-sm font-semibold shadow-sm transition shrink-0 cursor-pointer"
          >
            <span>Practice Weak / Wrong Questions</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main Content Split: Saved Sessions & Topic Mastery */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Saved PDF Sessions */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-indigo-500" />
              <span>Saved Study Sessions</span>
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {sessionSummaries.length} {sessionSummaries.length === 1 ? 'session' : 'sessions'}
            </span>
          </div>

          {sessionSummaries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40 p-10 text-center">
              <FileCode2 className="mx-auto h-9 w-9 text-slate-400 mb-3" />
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No study sessions yet
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Upload a CS question paper or lecture notes PDF above, or click{' '}
                <strong>Load Sample CS Paper</strong> to start practicing immediately.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5">
              {sessionSummaries.map((session) => {
                const badge = DOC_TYPE_LABEL[session.documentType] || DOC_TYPE_LABEL.MCQ_PAPER;
                return (
                  <div
                    key={session.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-sm hover:border-indigo-500/40 transition space-y-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badge.color}`}
                          >
                            {badge.label}
                          </span>
                          <span className="text-[11px] font-mono text-slate-400 truncate max-w-[200px]">
                            {session.fileName}
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {session.title}
                        </h3>
                        {session.summary && (
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                            {session.summary}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteSession(session.id)}
                        title="Delete session"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500 transition shrink-0 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Topic tags */}
                    {session.detectedTopics.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {session.detectedTopics.slice(0, 5).map((topic, i) => (
                          <span
                            key={i}
                            className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-300"
                          >
                            {topic}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Completion bar & actions */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                      <div className="flex-1 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-500 dark:text-slate-400">
                            {session.attemptedCount} / {session.totalQuestions} solved ({session.completionPct}%)
                          </span>
                          <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                            Accuracy: {session.accuracyPct}%
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                            style={{ width: `${session.completionPct}%` }}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenSession(session.id)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 text-white px-4 py-2 text-xs font-semibold transition shrink-0 cursor-pointer"
                      >
                        <span>{session.attemptedCount > 0 ? 'Resume' : 'Start Practice'}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Topic Mastery Breakdown */}
        <div className="space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Award className="h-4 w-4 text-emerald-500" />
            <span>Topic-wise Mastery</span>
          </h2>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 space-y-4">
            {topicBreakdown.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                Solve questions to unlock your CS topic mastery breakdown.
              </p>
            ) : (
              topicBreakdown.map((topic) => (
                <div key={topic.topicTag} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {topic.topicTag}
                    </span>
                    <span className="font-mono text-slate-500 dark:text-slate-400 shrink-0">
                      {topic.correct}/{topic.attempted || 0} ({topic.accuracy}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        topic.accuracy >= 75
                          ? 'bg-emerald-500'
                          : topic.accuracy >= 45
                            ? 'bg-amber-500'
                            : 'bg-indigo-500'
                      }`}
                      style={{
                        width: `${topic.attempted > 0 ? Math.max(8, topic.accuracy) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
