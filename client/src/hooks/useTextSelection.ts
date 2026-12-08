import { useCallback, useEffect, useState, type RefObject } from 'react';

export interface SelectionState {
  text: string;
  x: number;
  y: number;
}

/**
 * Listens for mouseup events inside a study container and tracks non-empty
 * text selections so a floating "Ask Gemini" popover can appear above them.
 */
export function useTextSelection(containerRef: RefObject<HTMLElement | null>) {
  const [selection, setSelection] = useState<SelectionState | null>(null);

  const clearSelection = useCallback(() => {
    setSelection(null);
  }, []);

  useEffect(() => {
    const handleMouseUp = () => {
      // Slight delay allows browser selection state to settle after mouseup
      requestAnimationFrame(() => {
        const container = containerRef.current;
        const winSel = window.getSelection();
        if (!container || !winSel || winSel.isCollapsed) {
          setSelection(null);
          return;
        }

        const text = winSel.toString().trim();
        if (text.length < 2) {
          setSelection(null);
          return;
        }

        const anchorNode = winSel.anchorNode;
        const focusNode = winSel.focusNode;
        if (!anchorNode || !focusNode) {
          setSelection(null);
          return;
        }

        const anchorInside = container.contains(anchorNode);
        const focusInside = container.contains(focusNode);
        if (!anchorInside && !focusInside) {
          setSelection(null);
          return;
        }

        // Ignore selections inside textareas/inputs
        const anchorEl =
          anchorNode.nodeType === Node.ELEMENT_NODE
            ? (anchorNode as HTMLElement)
            : anchorNode.parentElement;
        if (anchorEl?.closest('textarea, input')) {
          setSelection(null);
          return;
        }

        const range = winSel.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        if (!rect || (rect.width === 0 && rect.height === 0)) {
          setSelection(null);
          return;
        }

        const clampedX = Math.max(80, Math.min(window.innerWidth - 80, rect.left + rect.width / 2));
        const clampedY = Math.max(56, rect.top - 10);

        setSelection({
          text: text.slice(0, 1200),
          x: clampedX,
          y: clampedY,
        });
      });
    };

    const handleKeyOrScroll = () => {
      const winSel = window.getSelection();
      if (!winSel || winSel.isCollapsed) {
        setSelection(null);
      }
    };

    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('keyup', handleKeyOrScroll);
    window.addEventListener('scroll', handleKeyOrScroll, true);

    return () => {
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('keyup', handleKeyOrScroll);
      window.removeEventListener('scroll', handleKeyOrScroll, true);
    };
  }, [containerRef]);

  return { selection, clearSelection };
}
