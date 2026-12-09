import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { createSampleSession, uploadPdfStream } from '../api';
import type { BackendStatus, MultiAgentStatus, StudySession } from '../types';

interface PdfUploaderProps {
  backendStatus: BackendStatus;
  onRetryBackend: () => void;
  onSessionCreated: (session: StudySession) => void;
  onStreamSessionReady?: (session: StudySession) => void;
  onStreamQuestionsAdded?: (session: StudySession) => void;
  onStreamComplete?: (session: StudySession) => void;
  onStreamError?: () => void;
}

type UploadStage = 'idle' | 'uploading' | 'analyzing';

export function PdfUploader({
  backendStatus,
  onRetryBackend,
  onSessionCreated,
  onStreamSessionReady,
  onStreamQuestionsAdded,
  onStreamComplete,
  onStreamError,
}: PdfUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [stage, setStage] = useState<UploadStage>('idle');
  const [selectedFileName, setSelectedFileName] = useState('');
  const [agentStatus, setAgentStatus] = useState<MultiAgentStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoadingSample, setIsLoadingSample] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setAgentStatus(null);

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Please select a valid PDF (.pdf) file.');
      return;
    }

    setSelectedFileName(file.name);
    setStage('uploading');

    const stageTimer = window.setTimeout(() => {
      setStage((curr) => (curr === 'uploading' ? 'analyzing' : curr));
    }, 900);

    let openedEarly = false;

    try {
      const finalSession = await uploadPdfStream(file, {
        onStatus: (status) => {
          setStage('analyzing');
          setAgentStatus(status);
        },
        onSessionReady: (session) => {
          openedEarly = true;
          onStreamSessionReady?.(session);
        },
        onQuestionsAdded: (session) => {
          onStreamQuestionsAdded?.(session);
        },
        onComplete: (session) => {
          onStreamComplete?.(session);
        },
      });
      if (!openedEarly) {
        onSessionCreated(finalSession);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF processing failed.';
      setError(msg);
      onStreamError?.();
    } finally {
      window.clearTimeout(stageTimer);
      setStage('idle');
      setAgentStatus(null);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleLoadSample = async () => {
    setError(null);
    setIsLoadingSample(true);
    try {
      const { session } = await createSampleSession();
      onSessionCreated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sample session.');
    } finally {
      setIsLoadingSample(false);
    }
  };

  const isProcessing = stage !== 'idle';

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <UploadCloud className="h-5 w-5 text-indigo-500" />
            <span>Smart PDF Ingestion</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Upload AKTU/MCA papers, UGC NET CS PYQs, or lecture notes. Gemini preserves code, diagrams & tables.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLoadSample}
          disabled={isProcessing || isLoadingSample}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 px-3.5 py-2 text-xs font-semibold text-indigo-600 dark:text-indigo-300 transition disabled:opacity-50 shrink-0 cursor-pointer"
        >
          {isLoadingSample ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          <span>Load Sample CS Paper</span>
        </button>
      </div>

      {backendStatus === 'checking' && (
        <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-3 text-xs sm:text-sm text-indigo-700 dark:text-indigo-300">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          <span>
            Waking up the Render backend server (free tier takes ~20–40s after idle)...
          </span>
        </div>
      )}

      {backendStatus === 'unreachable' && (
        <div className="mb-4 flex items-center justify-between gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Could not reach the backend server yet. If Render is still starting up, wait a few seconds and retry.
            </span>
          </div>
          <button
            type="button"
            onClick={onRetryBackend}
            className="shrink-0 rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {backendStatus === 'missing_key' && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs sm:text-sm text-amber-800 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">GEMINI_API_KEY is not configured.</span> Add your key to{' '}
            <code className="font-mono rounded bg-amber-500/15 px-1 py-0.5">server/.env</code> (or Render Environment Variables) and restart the backend to enable PDF analysis. You can still test the full arena using{' '}
            <strong>Load Sample CS Paper</strong>.
          </div>
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!isProcessing) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (!isProcessing) {
            const file = e.dataTransfer.files?.[0];
            handleFile(file);
          }
        }}
        onClick={() => !isProcessing && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isProcessing) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition ${
          isProcessing
            ? 'border-indigo-500/50 bg-indigo-500/5 cursor-wait'
            : isDragging
              ? 'border-indigo-500 bg-indigo-500/10 cursor-pointer'
              : 'border-slate-300 dark:border-slate-700 hover:border-indigo-500/60 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />

        {isProcessing ? (
          <div className="space-y-4 max-w-md w-full">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-500">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {stage === 'uploading'
                  ? 'Uploading PDF...'
                  : agentStatus
                    ? `Running ${agentStatus.totalAgents} parallel AI ${agentStatus.totalAgents === 1 ? 'agent' : 'agents'} across ${agentStatus.totalPages} pages...`
                    : 'Splitting PDF & launching parallel AI agents...'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                {selectedFileName}
              </p>
            </div>

            {/* Parallel Multi-Agent Status Chips */}
            {agentStatus ? (
              <div className="flex flex-wrap items-center justify-center gap-2 text-[11px]">
                {agentStatus.agents.map((agent) => (
                  <span
                    key={agent.index}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium border ${
                      agent.status === 'done'
                        ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                        : agent.status === 'failed'
                          ? 'border-rose-500/30 bg-rose-500/15 text-rose-600 dark:text-rose-300'
                          : 'border-indigo-500/30 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                    }`}
                  >
                    {agent.status === 'done' && <CheckCircle2 className="h-3 w-3" />}
                    {agent.status === 'running' && <Loader2 className="h-3 w-3 animate-spin" />}
                    <span>
                      Agent {agent.index + 1} (p.{agent.startPage}
                      {agent.endPage > agent.startPage ? `-${agent.endPage}` : ''})
                    </span>
                  </span>
                ))}
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2 text-[11px]">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ${
                    stage === 'uploading'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {stage === 'analyzing' && <CheckCircle2 className="h-3 w-3" />}
                  1. Uploading PDF
                </span>
                <span className="text-slate-400">→</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ${
                    stage === 'analyzing'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  2. Parallel Agents
                </span>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              <FileText className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Drag and drop your PDF here, or{' '}
              <span className="text-indigo-600 dark:text-indigo-400 font-semibold">browse files</span>
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Auto-detects MCQ Papers, Subjective Papers, or Lecture Notes (up to 50 MB)
            </p>
          </>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
