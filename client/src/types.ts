export type QuestionType = 'MCQ' | 'SUBJECTIVE';
export type DocumentType = 'MCQ_PAPER' | 'SUBJECTIVE_PAPER' | 'LECTURE_NOTES';
export type Difficulty = 'Easy' | 'Medium' | 'Hard';

export interface Question {
  id: string;
  type: QuestionType;
  topicTag: string;
  difficulty: Difficulty;
  questionText: string;
  options: string[];
  correctOptionIndex: number;
  shortExplanation: string;
  modelAnswer: string;
  rubricPoints: string[];
}

export interface StudySession {
  id: string;
  title: string;
  fileName: string;
  documentType: DocumentType;
  detectedTopics: string[];
  summary: string;
  questions: Question[];
  createdAt: string;
  updatedAt: string;
}

export interface SessionSummary {
  id: string;
  title: string;
  fileName: string;
  documentType: DocumentType;
  detectedTopics: string[];
  summary: string;
  createdAt: string;
  updatedAt: string;
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  weakCount: number;
  completionPct: number;
  accuracyPct: number;
}

export interface SubjectiveEvaluation {
  score: number;
  missingKeywords: string[];
  misconceptions: string[];
  detailedCritique: string;
  improvedVersion: string;
}

export interface ProgressEntry {
  questionId: string;
  sessionId: string;
  topicTag: string;
  isAttempted: boolean;
  isCorrect: boolean;
  userSelectedOption: number | null;
  userWrittenAnswer: string;
  score: number | null;
  evaluation: SubjectiveEvaluation | null;
  isBookmarked: boolean;
  updatedAt: string;
}

export interface TopicStat {
  topicTag: string;
  total: number;
  attempted: number;
  correct: number;
  accuracy: number;
}

export interface ReviewQuestion extends Question {
  sessionId: string;
  sessionTitle: string;
  progress: ProgressEntry | null;
}

export interface ProgressSummary {
  totalQuestions: number;
  totalSolved: number;
  correctCount: number;
  accuracy: number;
  topicBreakdown: TopicStat[];
  reviewQueue: ReviewQuestion[];
  sessionSummaries: SessionSummary[];
  attemptsByQuestionId: Record<string, ProgressEntry>;
}

export interface HealthStatus {
  ok: boolean;
  hasApiKey: boolean;
  model: string;
}

export type BackendStatus = 'checking' | 'ready' | 'missing_key' | 'unreachable';

export interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  selectedText?: string;
  timestamp: string;
}

export interface AgentWorkerStatus {
  index: number;
  startPage: number;
  endPage: number;
  status: 'running' | 'done' | 'failed';
  questionCount: number;
}

export interface MultiAgentStatus {
  totalPages: number;
  totalAgents: number;
  agents: AgentWorkerStatus[];
}
