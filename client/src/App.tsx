import { useCallback, useEffect, useState } from 'react';
import {
  Cpu,
  GraduationCap,
  Loader2,
  Moon,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  deleteSession,
  fetchHealth,
  fetchProgress,
  fetchSessionById,
  updateProgress,
} from './api';
import { AiTutorDrawer } from './components/AiTutorDrawer';
import { Dashboard } from './components/Dashboard';
import { PracticeArena } from './components/PracticeArena';
import type {
  BackendStatus,
  HealthStatus,
  ProgressSummary,
  Question,
  StudySession,
  SubjectiveEvaluation,
} from './types';

type AppView = 'dashboard' | 'session' | 'review';

const PROGRESS_CACHE_KEY = 'preptech-progress-cache';

function readCachedProgress(): ProgressSummary | null {
  try {
    const raw = localStorage.getItem(PROGRESS_CACHE_KEY);
    return raw ? (JSON.parse(raw) as ProgressSummary) : null;
  } catch {
    return null;
  }
}

export function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('preptech-theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const [view, setView] = useState<AppView>('dashboard');
  const [health, setHealth] = useState<HealthStatus>({
    ok: true,
    hasApiKey: false,
    model: 'gemini-2.5-flash',
  });
  const [backendStatus, setBackendStatus] = useState<BackendStatus>('checking');
  const [progress, setProgress] = useState<ProgressSummary | null>(() => readCachedProgress());
  const [activeSession, setActiveSession] = useState<StudySession | null>(null);
  const [isStreamingSession, setIsStreamingSession] = useState(false);
  const [activeQuestion, setActiveQuestion] = useState<Question | null>(null);

  // AI Tutor Drawer state
  const [isTutorOpen, setIsTutorOpen] = useState(false);
  const [attachedSnippet, setAttachedSnippet] = useState('');

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('preptech-theme', theme);
  }, [theme]);

  const saveProgress = useCallback((next: ProgressSummary | null) => {
    setProgress(next);
    try {
      if (next) {
        localStorage.setItem(PROGRESS_CACHE_KEY, JSON.stringify(next));
      } else {
        localStorage.removeItem(PROGRESS_CACHE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const loadInitialData = useCallback(async () => {
    setBackendStatus('checking');
    const maxAttempts = 10;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const healthRes = await fetchHealth();
        setHealth(healthRes);
        setBackendStatus(healthRes.hasApiKey ? 'ready' : 'missing_key');

        const progressRes = await fetchProgress().catch(() => null);
        if (progressRes) saveProgress(progressRes);
        return;
      } catch {
        if (attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 4000));
        }
      }
    }

    setBackendStatus('unreachable');
  }, [saveProgress]);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  const handleOpenSession = async (sessionId: string) => {
    try {
      const { session } = await fetchSessionById(sessionId);
      setActiveSession(session);
      setIsStreamingSession(false);
      setView('session');
    } catch (err) {
      console.error('Failed to load session:', err);
    }
  };

  const handleSessionCreated = async (session: StudySession) => {
    setActiveSession(session);
    setIsStreamingSession(false);
    setView('session');
    const updatedProgress = await fetchProgress().catch(() => null);
    if (updatedProgress) saveProgress(updatedProgress);
  };

  const handleStreamSessionReady = useCallback((session: StudySession) => {
    setActiveSession(session);
    setIsStreamingSession(true);
    setView('session');
  }, []);

  const handleStreamQuestionsAdded = useCallback((session: StudySession) => {
    setActiveSession((prev) => (prev?.id === session.id ? session : prev));
  }, []);

  const handleStreamComplete = useCallback(
    async (session: StudySession) => {
      setActiveSession((prev) => (prev?.id === session.id ? session : prev));
      setIsStreamingSession(false);
      const updatedProgress = await fetchProgress().catch(() => null);
      if (updatedProgress) saveProgress(updatedProgress);
    },
    [saveProgress]
  );

  const handleStreamError = useCallback(() => {
    setIsStreamingSession(false);
  }, []);

  const handleDeleteSession = async (sessionId: string) => {
    try {
      await deleteSession(sessionId);
      if (activeSession?.id === sessionId) {
        setActiveSession(null);
        setIsStreamingSession(false);
        setView('dashboard');
      }
      const updatedProgress = await fetchProgress().catch(() => null);
      if (updatedProgress) saveProgress(updatedProgress);
    } catch (err) {
      console.error('Failed to delete session:', err);
    }
  };

  const handleUpdateProgress = async (payload: {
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
  }) => {
    const { progress: nextProgress } = await updateProgress(payload);
    saveProgress(nextProgress);
  };

  const handleAskGeminiSnippet = useCallback((snippet: string, q: Question) => {
    setActiveQuestion(q);
    if (snippet.trim()) {
      setAttachedSnippet(snippet.trim());
    }
    setIsTutorOpen(true);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/90 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 py-3">
          <button
            type="button"
            onClick={() => setView('dashboard')}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm sm:text-base font-bold tracking-tight">PrepTech CS</span>
                <span className="hidden sm:inline-block rounded-full bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-300">
                  AKTU / MCA • UGC NET
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block">
                Local-First AI Exam Prep & Interactive Study Arena
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Gemini / Backend status pill */}
            {backendStatus === 'checking' ? (
              <div className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>Waking Backend...</span>
              </div>
            ) : backendStatus === 'ready' ? (
              <div className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                <Cpu className="h-3 w-3" />
                <span>{health.model} Ready</span>
              </div>
            ) : backendStatus === 'missing_key' ? (
              <div className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                <Cpu className="h-3 w-3" />
                <span>API Key Missing</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void loadInitialData()}
                className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-300 transition cursor-pointer"
              >
                <Cpu className="h-3 w-3" />
                <span>Backend Offline • Retry</span>
              </button>
            )}

            {/* Theme toggle */}
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="Toggle color theme"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-indigo-500/50 transition cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Persistent AI Tutor Drawer Toggle */}
            <button
              type="button"
              onClick={() => setIsTutorOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                isTutorOpen
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI Tutor</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main
        className={`mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-8 transition-all ${
          isTutorOpen ? 'lg:pr-[450px]' : ''
        }`}
      >
        {view === 'dashboard' ? (
          <Dashboard
            backendStatus={backendStatus}
            onRetryBackend={() => void loadInitialData()}
            progress={progress}
            onSessionCreated={handleSessionCreated}
            onStreamSessionReady={handleStreamSessionReady}
            onStreamQuestionsAdded={handleStreamQuestionsAdded}
            onStreamComplete={handleStreamComplete}
            onStreamError={handleStreamError}
            onOpenSession={handleOpenSession}
            onDeleteSession={handleDeleteSession}
            onStartReviewQueue={() => setView('review')}
          />
        ) : (
          <PracticeArena
            mode={view === 'review' ? 'review' : 'session'}
            session={activeSession}
            isStreaming={isStreamingSession}
            reviewQueue={progress?.reviewQueue || []}
            attemptsByQuestionId={progress?.attemptsByQuestionId || {}}
            onBackToDashboard={() => {
              setView('dashboard');
              setActiveQuestion(null);
            }}
            onActiveQuestionChange={setActiveQuestion}
            onAskGeminiSnippet={handleAskGeminiSnippet}
            onUpdateProgress={handleUpdateProgress}
          />
        )}
      </main>

      {/* Persistent Right-hand AI Tutor Drawer */}
      <AiTutorDrawer
        isOpen={isTutorOpen}
        onClose={() => setIsTutorOpen(false)}
        sessionId={activeSession?.id}
        sessionTitle={activeSession?.title}
        activeQuestion={activeQuestion}
        attachedSnippet={attachedSnippet}
        onClearSnippet={() => setAttachedSnippet('')}
        backendStatus={backendStatus}
      />
    </div>
  );
}

export default App;
