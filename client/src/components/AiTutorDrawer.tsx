import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { askAiTutor } from '../api';
import type { BackendStatus, Question, TutorMessage } from '../types';
import { MarkdownContent } from './MarkdownContent';

interface AiTutorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  sessionId?: string;
  sessionTitle?: string;
  activeQuestion: Question | null;
  attachedSnippet: string;
  onClearSnippet: () => void;
  backendStatus: BackendStatus;
}

const QUICK_CHIPS = [
  'Explain simply',
  'Give an example',
  'Why are other options wrong?',
];

export function AiTutorDrawer({
  isOpen,
  onClose,
  sessionId,
  sessionTitle,
  activeQuestion,
  attachedSnippet,
  onClearSnippet,
  backendStatus,
}: AiTutorDrawerProps) {
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const buildQuestionContext = () => {
    if (!activeQuestion) return '';
    const parts = [
      `Topic: ${activeQuestion.topicTag} (${activeQuestion.difficulty})`,
      `Question: ${activeQuestion.questionText}`,
    ];
    if (activeQuestion.type === 'MCQ' && activeQuestion.options.length > 0) {
      const formattedOptions = activeQuestion.options
        .map((opt, i) => `${String.fromCharCode(65 + i)}. ${opt}`)
        .join('\n');
      parts.push(`Options:\n${formattedOptions}`);
      if (activeQuestion.shortExplanation) {
        parts.push(`Explanation: ${activeQuestion.shortExplanation}`);
      }
    } else if (activeQuestion.modelAnswer) {
      parts.push(`Model Answer Reference:\n${activeQuestion.modelAnswer}`);
    }
    return parts.join('\n\n');
  };

  const handleSend = async (promptOverride?: string) => {
    const promptText = (promptOverride ?? input).trim();
    if (!promptText && !attachedSnippet.trim()) return;

    const userMsg: TutorMessage = {
      id: `${Date.now()}-user`,
      role: 'user',
      content: promptText || `Explain this snippet: "${attachedSnippet}"`,
      selectedText: attachedSnippet || undefined,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!promptOverride) setInput('');
    setError(null);
    setIsLoading(true);

    try {
      const { reply } = await askAiTutor({
        selectedText: attachedSnippet,
        questionContext: buildQuestionContext(),
        userPrompt: userMsg.content,
        sessionId,
        history: messages.map((m) => ({ role: m.role, content: m.content })),
      });

      const assistantMsg: TutorMessage = {
        id: `${Date.now()}-ai`,
        role: 'assistant',
        content: reply,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to reach AI Tutor.';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <aside className="fixed inset-y-0 right-0 z-40 w-full sm:w-[430px] flex flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              AI Study Tutor
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {sessionTitle || 'Gemini 2.5 Flash • CS Exam Mentor'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              title="Clear conversation"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Tutor Drawer"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* API Key Notice */}
      {backendStatus === 'missing_key' && (
        <div className="mx-4 mt-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            Add <code className="font-mono font-semibold">GEMINI_API_KEY</code> in{' '}
            <code className="font-mono">server/.env</code> to enable live Gemini responses.
          </span>
        </div>
      )}

      {/* Attached Context Cards */}
      {(attachedSnippet || activeQuestion) && (
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 px-4 py-2.5 space-y-2">
          {activeQuestion && (
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span className="truncate">
                Context: <strong className="text-slate-700 dark:text-slate-200">{activeQuestion.topicTag}</strong>
              </span>
              <span className="shrink-0 rounded bg-slate-200/80 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px]">
                {activeQuestion.type}
              </span>
            </div>
          )}

          {attachedSnippet && (
            <div className="flex items-start justify-between gap-2 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-2">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-0.5">
                  Highlighted Snippet
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200 line-clamp-3 italic">
                  “{attachedSnippet}”
                </p>
              </div>
              <button
                type="button"
                onClick={onClearSnippet}
                title="Remove highlighted snippet"
                className="shrink-0 rounded p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-10 px-3">
            <div className="h-11 w-11 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center mb-3">
              <Bot className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Ask any CS exam doubt
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
              Highlight any term, formula, or code line in the study arena to attach it here, or use a quick action below.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm ${
                  msg.role === 'user'
                    ? 'bg-indigo-600 text-white rounded-br-sm'
                    : 'bg-slate-100 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700/70 rounded-bl-sm'
                }`}
              >
                {msg.selectedText && msg.role === 'user' && (
                  <div className="mb-1.5 rounded bg-white/15 px-2 py-1 text-[11px] italic line-clamp-2">
                    “{msg.selectedText}”
                  </div>
                )}
                {msg.role === 'user' ? (
                  <p className="whitespace-pre-wrap text-xs sm:text-sm">{msg.content}</p>
                ) : (
                  <MarkdownContent content={msg.content} />
                )}
              </div>
            </div>
          ))
        )}

        {isLoading && (
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
            <span>Gemini is thinking through the CS concepts...</span>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
            {error}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Quick Prompt Chips + Input */}
      <div className="border-t border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5 bg-slate-50/50 dark:bg-slate-950/40">
        <div className="flex flex-wrap gap-1.5">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={isLoading}
              onClick={() => handleSend(chip)}
              className="rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:border-indigo-500/60 hover:text-indigo-600 dark:hover:text-indigo-300 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 transition disabled:opacity-50 cursor-pointer"
            >
              {chip}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-end gap-2"
        >
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Ask for a derivation, dry run, or complexity proof..."
            className="flex-1 resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={isLoading || (!input.trim() && !attachedSnippet.trim())}
            aria-label="Send message"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40 transition cursor-pointer"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </aside>
  );
}
