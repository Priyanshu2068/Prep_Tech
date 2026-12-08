import type {
  HealthStatus,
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
