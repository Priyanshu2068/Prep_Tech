import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';

interface MarkdownContentProps {
  content: string;
  className?: string;
}

export function MarkdownContent({ content, className = '' }: MarkdownContentProps) {
  return (
    <div
      className={`prose-study max-w-none text-sm sm:text-[15px] leading-relaxed break-words ${className}`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{
          p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
          ul: ({ children }) => (
            <ul className="mb-3 list-disc pl-5 space-y-1 last:mb-0">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="mb-3 list-decimal pl-5 space-y-1 last:mb-0">{children}</ol>
          ),
          h1: ({ children }) => (
            <h3 className="text-base font-semibold mt-3 mb-1.5">{children}</h3>
          ),
          h2: ({ children }) => (
            <h4 className="text-sm font-semibold mt-3 mb-1.5">{children}</h4>
          ),
          h3: ({ children }) => (
            <h5 className="text-sm font-semibold mt-2.5 mb-1">{children}</h5>
          ),
          pre: ({ children }) => (
            <pre className="my-3 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-950/90 p-3.5 text-xs sm:text-[13px] leading-relaxed">
              {children}
            </pre>
          ),
          code: ({ className: codeClass, children, ...props }) => {
            const isBlock = Boolean(codeClass && codeClass.includes('language-'));
            if (isBlock) {
              return (
                <code className={`${codeClass} font-mono`} {...props}>
                  {children}
                </code>
              );
            }
            return (
              <code
                className="rounded bg-slate-200/80 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[0.86em] text-indigo-700 dark:text-indigo-300"
                {...props}
              >
                {children}
              </code>
            );
          },
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-slate-100 dark:bg-slate-800/80 font-semibold">{children}</thead>
          ),
          th: ({ children }) => (
            <th className="border-b border-slate-200 dark:border-slate-700 px-3 py-2">{children}</th>
          ),
          td: ({ children }) => (
            <td className="border-b border-slate-200/70 dark:border-slate-800 px-3 py-2">
              {children}
            </td>
          ),
          blockquote: ({ children }) => (
            <blockquote className="my-2.5 border-l-2 border-indigo-500 pl-3 italic text-slate-600 dark:text-slate-300">
              {children}
            </blockquote>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
