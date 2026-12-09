import type {
  AgentWorkerStatus,
  HealthStatus,
  MultiAgentStatus,
  ProgressSummary,
  StudySession,
  SubjectiveEvaluation,
  TutorMessage,
} from './types';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch (err) {
    const isNetworkErr = err instanceof TypeError;
    if (isNetworkErr) {
      throw new Error(
        'Could not reach the backend server (network/CORS error or Render free tier is waking up — wait ~30s and retry).'
      );
    }
    throw err;
  }
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = (data as { error?: string }).error || `Request failed (${res.status})`;
    const err = new Error(message) as Error & { code?: string; status?: number };
    err.code = (data as { code?: string }).code;
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await apiFetch(apiUrl('/api/health'));
  return parseJsonResponse<HealthStatus>(res);
}

export async function fetchSessions(): Promise<{ sessions: StudySession[] }> {
  const res = await apiFetch(apiUrl('/api/sessions'));
  return parseJsonResponse<{ sessions: StudySession[] }>(res);
}

export async function fetchSessionById(id: string): Promise<{ session: StudySession }> {
  const res = await apiFetch(apiUrl(`/api/sessions/${encodeURIComponent(id)}`));
  return parseJsonResponse<{ session: StudySession }>(res);
}

export async function deleteSession(id: string): Promise<{ deletedId: string }> {
  const res = await apiFetch(apiUrl(`/api/sessions/${encodeURIComponent(id)}`), { method: 'DELETE' });
  return parseJsonResponse<{ deletedId: string }>(res);
}

export async function createSampleSession(): Promise<{ session: StudySession }> {
  const res = await apiFetch(apiUrl('/api/sessions/sample'), { method: 'POST' });
  return parseJsonResponse<{ session: StudySession }>(res);
}

export async function uploadPdf(file: File): Promise<{ session: StudySession }> {
  const formData = new FormData();
  formData.append('pdf', file);
  const res = await apiFetch(apiUrl('/api/upload'), {
    method: 'POST',
    body: formData,
  });
  return parseJsonResponse<{ session: StudySession }>(res);
}

export interface UploadStreamHandlers {
  onStatus?: (status: MultiAgentStatus) => void;
  onSessionReady?: (session: StudySession) => void;
  onQuestionsAdded?: (session: StudySession) => void;
  onComplete?: (session: StudySession) => void;
}

/**
 * Streams multi-agent PDF processing progress and progressive question batches via SSE.
 */
export async function uploadPdfStream(
  file: File,
  handlers: UploadStreamHandlers
): Promise<StudySession> {
  const formData = new FormData();
  formData.append('pdf', file);

  const res = await apiFetch(apiUrl('/api/upload/stream'), {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    await parseJsonResponse(res);
  }

  if (!res.body) {
    throw new Error('Streaming is not supported in this browser.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let agentState: MultiAgentStatus | null = null;
  let finalSession: StudySession | null = null;

  const processEventBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    let eventName = 'message';
    const dataLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;
    const payload = JSON.parse(dataLines.join('\n'));

    if (eventName === 'status') {
      if (payload.phase === 'agents_started') {
        agentState = {
          totalPages: payload.totalPages,
          totalAgents: payload.totalAgents,
          agents: payload.agents,
        };
        handlers.onStatus?.(agentState);
      } else if (
        (payload.phase === 'agent_done' || payload.phase === 'agent_failed') &&
        agentState
      ) {
        const updatedAgents: AgentWorkerStatus[] = agentState.agents.map((a) =>
          a.index === payload.agentIndex
            ? {
                ...a,
                status: payload.status,
                questionCount: payload.questionCount ?? a.questionCount,
              }
            : a
        );
        agentState = { ...agentState, agents: updatedAgents };
        handlers.onStatus?.(agentState);
      }
    } else if (eventName === 'session_ready') {
      finalSession = payload.session;
      handlers.onSessionReady?.(payload.session);
    } else if (eventName === 'questions_added') {
      finalSession = payload.session;
      handlers.onQuestionsAdded?.(payload.session);
    } else if (eventName === 'complete') {
      finalSession = payload.session;
      handlers.onComplete?.(payload.session);
    } else if (eventName === 'error') {
      throw new Error(payload.error || 'PDF processing failed.');
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() || '';
    for (const block of blocks) {
      if (block.trim()) {
        processEventBlock(block);
      }
    }
  }

  if (buffer.trim()) {
    processEventBlock(buffer);
  }

  if (!finalSession) {
    throw new Error('PDF processing ended before producing questions.');
  }
  return finalSession;
}

export async function fetchProgress(): Promise<ProgressSummary> {
  const res = await apiFetch(apiUrl('/api/progress'));
  return parseJsonResponse<ProgressSummary>(res);
}

export async function updateProgress(payload: {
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
}): Promise<{ progress: ProgressSummary }> {
  const res = await apiFetch(apiUrl('/api/progress/update'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{ progress: ProgressSummary }>(res);
}

export async function askAiTutor(payload: {
  selectedText?: string;
  questionContext?: string;
  userPrompt: string;
  sessionId?: string;
  history?: Pick<TutorMessage, 'role' | 'content'>[];
}): Promise<{ reply: string }> {
  const res = await apiFetch(apiUrl('/api/ask-ai'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{ reply: string }>(res);
}

export async function evaluateSubjective(payload: {
  questionText: string;
  modelAnswer: string;
  userAnswer: string;
  rubricPoints?: string[];
}): Promise<{ evaluation: SubjectiveEvaluation }> {
  const res = await apiFetch(apiUrl('/api/evaluate-subjective'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{ evaluation: SubjectiveEvaluation }>(res);
}
