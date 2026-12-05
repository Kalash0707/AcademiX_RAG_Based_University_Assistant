import React, { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import CodeBlock from './CodeBlock';
import { preprocessAiMarkdown, TABLE_LINE_BREAK_SENTINEL } from '../../utils/markdownPreprocessor';

interface MarkdownRendererProps {
  content: string;
  isStreaming?: boolean;
}

const CITATION_REGEX = /(\[(?:Source|Doc)\s*\d+(?:,\s*Page\s*\d+)?(?:\s*;\s*(?:Source|Doc)\s*\d+(?:,\s*Page\s*\d+)?)*\])/gi;

/**
 * Recursively enhances plain text children inside prose/tables:
 *  - Splits table-safe \u2028 line-break sentinels into real <br /> elements.
 *  - Renders inline [Source N] / [Source N, Page X] / [Doc N, Page X] markers as crisp badges.
 */
function renderEnhancedText(text: string): React.ReactNode {
  if (!text.includes(TABLE_LINE_BREAK_SENTINEL) && !CITATION_REGEX.test(text)) {
    return text;
  }
  CITATION_REGEX.lastIndex = 0;

  const lines = text.split(TABLE_LINE_BREAK_SENTINEL);
  return lines.map((line, lineIdx) => {
    const tokens = line.split(CITATION_REGEX);
    const renderedLine = tokens.map((tok, tokIdx) => {
      if (tokIdx % 2 === 1) {
        return (
          <span
            key={`c-${lineIdx}-${tokIdx}`}
            className="inline-flex items-center px-2 py-0.5 mx-0.5 rounded-full bg-pastel-pink-soft border border-pastel-pink/40 text-pastel-pink-ink text-[11px] font-mono font-semibold align-baseline whitespace-nowrap"
          >
            {tok}
          </span>
        );
      }
      return tok;
    });

    return (
      <React.Fragment key={`l-${lineIdx}`}>
        {renderedLine}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

function enhanceChildren(children: React.ReactNode): React.ReactNode {
  return React.Children.map(children, (child) => {
    if (typeof child === 'string') {
      return renderEnhancedText(child);
    }
    return child;
  });
}

export default function MarkdownRenderer({ content, isStreaming = false }: MarkdownRendererProps) {
  const processedContent = useMemo(
    () => preprocessAiMarkdown(content, isStreaming),
    [content, isStreaming]
  );

  return (
    <div className="academix-markdown text-[13.5px] md:text-[14px] leading-[1.7] text-text-primary break-words min-w-0">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-lg md:text-xl font-extrabold text-text-primary tracking-tight mt-5 mb-2.5 first:mt-0 pb-1.5 border-b border-border">
              {enhanceChildren(children)}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-base md:text-[17px] font-bold text-text-primary tracking-tight mt-5 mb-2 first:mt-0 pb-1 border-b border-border-subtle">
              {enhanceChildren(children)}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-[14.5px] md:text-[15px] font-bold text-text-primary tracking-tight mt-4 mb-1.5 first:mt-0">
              {enhanceChildren(children)}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="text-[13.5px] md:text-sm font-bold text-text-primary mt-3.5 mb-1 first:mt-0">
              {enhanceChildren(children)}
            </h4>
          ),
          h5: ({ children }) => (
            <h5 className="text-xs font-bold uppercase tracking-wider text-text-secondary mt-3 mb-1 first:mt-0">
              {enhanceChildren(children)}
            </h5>
          ),
          h6: ({ children }) => (
            <h6 className="text-xs font-semibold text-text-muted mt-3 mb-1 first:mt-0">
              {enhanceChildren(children)}
            </h6>
          ),
          p: ({ children }) => (
            <p className="my-2.5 first:mt-0 last:mb-0 leading-[1.7] text-text-primary">
              {enhanceChildren(children)}
            </p>
          ),
          strong: ({ children }) => (
            <strong className="font-bold text-text-primary">
              {enhanceChildren(children)}
            </strong>
          ),
          em: ({ children }) => (
            <em className="italic text-text-secondary">
              {enhanceChildren(children)}
            </em>
          ),
          del: ({ children }) => (
            <del className="line-through text-text-muted">
              {enhanceChildren(children)}
            </del>
          ),
          ul: ({ children }) => (
            <ul className="my-2.5 pl-5 list-disc space-y-1.5 marker:text-accent/80 [&_ul]:my-1.5 [&_ol]:my-1.5">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="my-2.5 pl-5 list-decimal space-y-1.5 marker:text-accent marker:font-semibold [&_ul]:my-1.5 [&_ol]:my-1.5">
              {children}
            </ol>
          ),
          li: ({ children }) => (
            <li className="leading-[1.65] text-text-primary pl-0.5">
              {enhanceChildren(children)}
            </li>
          ),
          blockquote: ({ children }) => (
            <blockquote className="my-3.5 pl-4 pr-3 py-2.5 border-l-[3px] border-pastel-lavender bg-pastel-lavender-soft/55 rounded-r-2xl text-text-secondary italic [&>p]:my-1">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-4 border-t border-border" />,
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent hover:text-accent-hover underline decoration-accent/40 underline-offset-2 break-all transition-colors"
            >
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="my-4 w-full overflow-x-auto rounded-xl border border-border bg-bg-primary/60 shadow-sm custom-scrollbar">
              <table className="w-full text-left border-collapse text-xs md:text-[13px]">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-surface-subtle border-b border-border text-[11px] font-bold uppercase tracking-wider text-text-secondary">
              {children}
            </thead>
          ),
          tbody: ({ children }) => (
            <tbody className="divide-y divide-border-subtle">{children}</tbody>
          ),
          tr: ({ children }) => (
            <tr className="hover:bg-surface-subtle/60 transition-colors">{children}</tr>
          ),
          th: ({ children }) => (
            <th className="px-3.5 py-2.5 font-bold text-text-primary whitespace-nowrap align-top">
              {enhanceChildren(children)}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-3.5 py-2.5 text-text-secondary leading-relaxed align-top">
              {enhanceChildren(children)}
            </td>
          ),
          pre: ({ children }) => {
            // Every fenced code block in Markdown is wrapped in <pre><code>...</code></pre>.
            // Extract the inner <code> element safely so single-line and language-less
            // fenced blocks always render as a styled CodeBlock.
            const childArray = React.Children.toArray(children);
            const codeEl = childArray.find((c) => React.isValidElement(c)) as React.ReactElement<any> | undefined;
            if (codeEl && codeEl.props) {
              const className = codeEl.props?.className || '';
              const match = /language-([\w+-]+)/.exec(className);
              const rawChildren = codeEl.props?.children;
              const rawCode = (
                Array.isArray(rawChildren) ? rawChildren.join('') : String(rawChildren ?? '')
              ).replace(/\n$/, '');
              return <CodeBlock value={rawCode} language={match?.[1] || 'text'} />;
            }
            return <pre className="my-3 overflow-x-auto rounded-xl p-3 bg-bg-primary border border-border">{children}</pre>;
          },
          code: ({ className, children, ...props }) => {
            // Inline code spans (fenced blocks are handled by `pre` above)
            return (
              <code
                className="px-1.5 py-0.5 mx-0.5 rounded-md bg-surface-medium border border-border text-accent font-mono text-[12px] break-words"
                {...props}
              >
                {children}
              </code>
            );
          },
        }}
      >
        {processedContent}
      </ReactMarkdown>
    </div>
  );
}
