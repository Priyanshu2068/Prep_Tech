import { Sparkles } from 'lucide-react';
import type { SelectionState } from '../hooks/useTextSelection';

interface FloatingAskPopoverProps {
  selection: SelectionState | null;
  onAsk: (text: string) => void;
}

export function FloatingAskPopover({ selection, onAsk }: FloatingAskPopoverProps) {
  if (!selection) return null;

  return (
    <div
      style={{
        left: `${selection.x}px`,
        top: `${selection.y}px`,
      }}
      className="fixed z-50 -translate-x-1/2 -translate-y-full pointer-events-auto animate-in fade-in zoom-in-95 duration-150"
    >
      <button
        type="button"
        onMouseDown={(e) => {
          // Prevent clearing window selection before click fires
          e.preventDefault();
          e.stopPropagation();
        }}
        onClick={(e) => {
          e.stopPropagation();
          onAsk(selection.text);
        }}
        className="flex items-center gap-1.5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white px-3.5 py-1.5 text-xs font-semibold shadow-lg shadow-indigo-950/40 ring-1 ring-white/20 transition cursor-pointer"
      >
        <Sparkles className="h-3.5 w-3.5 text-amber-300" />
        <span>✨ Ask Gemini</span>
      </button>
    </div>
  );
}
