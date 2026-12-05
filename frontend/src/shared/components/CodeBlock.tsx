import { useState, useCallback } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import oneDark from 'react-syntax-highlighter/dist/esm/styles/prism/one-dark';
import oneLight from 'react-syntax-highlighter/dist/esm/styles/prism/one-light';
import { useAppStore } from '../../store/useAppStore';

interface CodeBlockProps {
  language?: string;
  value: string;
}

export default function CodeBlock({ language, value }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const darkMode = useAppStore((s) => s.darkMode);

  const copyToClipboard = useCallback(() => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [value]);

  const displayLang = (language || 'text').toLowerCase();

  return (
    <div className="my-3.5 rounded-xl overflow-hidden border border-border bg-bg-primary shadow-sm">
      <div className="flex items-center justify-between px-3.5 py-2 bg-surface-subtle border-b border-border">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-text-muted uppercase tracking-wider">
          <Terminal size={12} className="text-accent" />
          {displayLang}
        </span>
        <button
          type="button"
          onClick={copyToClipboard}
          className="flex items-center gap-1.5 text-[11px] font-medium text-text-muted hover:text-text-primary transition-colors px-2 py-1 rounded-lg hover:bg-surface-light"
          title="Copy code"
        >
          {copied ? (
            <>
              <Check size={12} className="text-emerald-500" />
              <span className="text-emerald-500">Copied</span>
            </>
          ) : (
            <>
              <Copy size={12} />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <div className="overflow-x-auto custom-scrollbar">
        <SyntaxHighlighter
          language={displayLang === 'text' ? 'plaintext' : displayLang}
          style={darkMode ? oneDark : oneLight}
          customStyle={{
            margin: 0,
            padding: '0.9rem 1rem',
            background: 'transparent',
            fontSize: '12.5px',
            lineHeight: '1.6',
            fontFamily: 'var(--font-mono)',
          }}
          codeTagProps={{
            style: {
              fontFamily: 'var(--font-mono)',
            },
          }}
          wrapLongLines={false}
        >
          {value}
        </SyntaxHighlighter>
      </div>
    </div>
  );
}
