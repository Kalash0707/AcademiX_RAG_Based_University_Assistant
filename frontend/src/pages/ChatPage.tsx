import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Send,
  Link as LinkIcon,
  Plus,
  BookOpen,
  Trash2,
  Loader2,
  ShieldCheck,
  Menu,
  X,
  Layers,
  Bot,
  User,
  ArrowUpRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../utils/helpers';
import { useChat } from '../shared/hooks/useChat';
import { useDocuments } from '../shared/hooks/useDocuments';
import MarkdownRenderer from '../shared/components/MarkdownRenderer';
import { useAppStore } from '../store/useAppStore';
import { useNavigate } from 'react-router-dom';

const SUGGESTED_PROMPTS = [
  "Summarize key findings & methodology across my library",
  "What are the main research gaps identified in these papers?",
  "Extract the core empirical contributions & datasets used",
  "Provide a comparative critique of theoretical assumptions"
];

export default function ChatPage() {
  const navigate = useNavigate();
  const { documentsVersion } = useAppStore();
  const [input, setInput] = useState('');
  const [selectedDocId, setSelectedDocId] = useState<string | undefined>(undefined);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const { messages, loading, isTyping, sendMessageStream, clearHistory } = useChat(selectedDocId);
  const { data: documents, actions } = useDocuments();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    actions.fetchDocuments(1, 50);
  }, [actions.fetchDocuments, documentsVersion]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  const handleSend = async (contentToSend?: string) => {
    const content = (contentToSend || input).trim();
    if (!content || loading || isTyping) return;
    setInput('');
    await sendMessageStream(content);
  };

  const activeDoc = documents.find(d => d.id === selectedDocId);

  return (
    <div className="h-full flex bg-bg-primary relative overflow-hidden flex-col lg:flex-row">
      {/* Mobile Sidebar Overlay */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-overlay backdrop-blur-sm z-[100] lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar: Chat Context Selector */}
      <motion.aside
        className={cn(
          "fixed inset-y-0 left-0 w-80 border-r border-border flex flex-col p-5 space-y-5 bg-bg-sidebar z-[101] lg:z-10 lg:relative lg:translate-x-0 transition-transform duration-300 select-none",
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex items-center justify-between lg:hidden pb-2 border-b border-border">
          <span className="text-xs font-bold text-text-primary uppercase tracking-wider">Context Selector</span>
          <button onClick={() => setIsSidebarOpen(false)} className="p-1.5 text-text-muted hover:text-accent rounded-full">
            <X size={18} />
          </button>
        </div>

        <button
          onClick={() => { clearHistory(); setIsSidebarOpen(false); }}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-gradient-to-r from-[#D66D92] to-[#BA8FD3] hover:brightness-[0.97] text-white rounded-full text-xs font-bold tracking-wide shadow-sm shadow-accent/25 transition-all active:scale-[0.98] cursor-pointer"
        >
          <Plus size={15} />
          <span>New Session</span>
        </button>

        <div className="flex-1 space-y-5 overflow-y-auto custom-scrollbar pr-1">
          {/* Scope selection */}
          <div className="space-y-2">
            <p className="text-[11px] font-bold text-text-dim uppercase tracking-wider px-1">
              Context Scope
            </p>

            <div className="space-y-2">
              <button
                onClick={() => { setSelectedDocId(undefined); setIsSidebarOpen(false); }}
                className={cn(
                  "w-full p-3 rounded-2xl border text-left transition-all flex items-center gap-3 group cursor-pointer",
                  !selectedDocId
                    ? "bg-bg-elevated border-pastel-pink text-pastel-pink-ink shadow-xs"
                    : "bg-bg-elevated/60 border-border-subtle text-text-secondary hover:bg-bg-elevated hover:border-border hover:text-text-primary"
                )}
              >
                <div className={cn(
                  "w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all border",
                  !selectedDocId
                    ? "bg-pastel-pink-soft border-pastel-pink/50 text-pastel-pink-ink"
                    : "bg-surface-subtle border-border text-text-dim group-hover:text-accent"
                )}>
                  <Layers size={15} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold truncate">Global Library</p>
                  <p className="text-[10px] text-text-dim truncate font-mono">All vectorized sources</p>
                </div>
              </button>

              {documents.filter(d => d.status === 'completed').map(doc => (
                <button
                  key={doc.id}
                  onClick={() => { setSelectedDocId(doc.id); setIsSidebarOpen(false); }}
                  className={cn(
                    "w-full p-3 rounded-2xl border text-left transition-all flex items-center gap-3 group cursor-pointer",
                    selectedDocId === doc.id
                      ? "bg-bg-elevated border-pastel-lavender text-pastel-lavender-ink shadow-xs"
                      : "bg-bg-elevated/60 border-border-subtle text-text-secondary hover:bg-bg-elevated hover:border-border hover:text-text-primary"
                  )}
                >
                  <div className={cn(
                    "w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all border",
                    selectedDocId === doc.id
                      ? "bg-pastel-lavender-soft border-pastel-lavender/50 text-pastel-lavender-ink"
                      : "bg-surface-subtle border-border text-text-dim group-hover:text-accent"
                  )}>
                    <BookOpen size={15} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold truncate">{doc.title}</p>
                    <p className="text-[10px] text-text-dim truncate font-mono">Single document focus</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sidebar Footer */}
        <div className="pt-3 border-t border-border flex items-center justify-between text-[11px] text-text-dim">
          <div className="flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-pastel-mint-ink" />
            <span>Zero data retention</span>
          </div>
          <span className="font-mono text-[10px]">RAG v4.2</span>
        </div>
      </motion.aside>

      {/* Main: Chat Area */}
      <div className="flex-1 flex flex-col relative z-10 w-full min-w-0 bg-bg-primary">
        {/* Chat Header */}
        <div className="h-16 border-b border-border flex items-center justify-between px-4 lg:px-8 bg-bg-elevated/90 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="lg:hidden p-2 text-text-secondary hover:text-accent rounded-full hover:bg-surface-light transition-colors"
            >
              <Menu size={20} />
            </button>

            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#E9A5B8] to-[#C9B8E8] flex items-center justify-center text-white shadow-xs shrink-0">
              <Bot size={19} />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-text-primary tracking-tight">AcademiX Assistant</h2>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-pastel-mint-ink bg-pastel-mint-soft border border-pastel-mint/70 px-2.5 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-pastel-mint-ink" />
                  RAG Engine
                </span>
              </div>
              <p className="text-[11px] text-text-dim truncate font-medium">
                Scope: <span className="text-text-secondary font-semibold">{selectedDocId ? activeDoc?.title || 'Selected Paper' : 'Full Knowledge Library'}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={clearHistory}
              title="Clear conversation history"
              className="p-2 text-text-dim hover:text-rose-500 hover:bg-rose-500/10 rounded-full transition-all cursor-pointer"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>

        {/* Message List */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 lg:p-8 space-y-6 custom-scrollbar pb-36">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-6 max-w-xl mx-auto py-10">
              <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-pastel-pink-soft to-pastel-lavender-soft border border-pastel-pink/45 flex items-center justify-center text-pastel-pink-ink shadow-[var(--shadow-soft)]">
                <Sparkles size={28} />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-extrabold text-text-primary tracking-tight">Interactive Research Reasoning</h3>
                <p className="text-xs md:text-sm text-text-secondary leading-relaxed">
                  Ask cross-paper questions, request methodological critiques, or extract citations. Answers are grounded in your uploaded documents.
                </p>
              </div>

              {/* Suggested Prompts */}
              <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                {SUGGESTED_PROMPTS.map((prompt, i) => (
                  <button
                    key={i}
                    onClick={() => handleSend(prompt)}
                    className="p-4 text-left rounded-2xl bg-bg-elevated border border-border hover:border-pastel-pink hover:shadow-[var(--shadow-soft)] text-xs text-text-secondary hover:text-text-primary transition-all group flex items-start justify-between gap-2.5 cursor-pointer"
                  >
                    <span className="line-clamp-2 leading-relaxed">{prompt}</span>
                    <ArrowUpRight size={14} className="text-text-dim group-hover:text-accent shrink-0 mt-0.5 transition-colors" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-4xl mx-auto space-y-6">
              {messages.map((msg, i) => {
                const isLastMessage = i === messages.length - 1;
                const isStreamingThis = isTyping && isLastMessage && msg.role === 'assistant';
                return (
                  <motion.div
                    key={msg.id || i}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={cn(
                      "flex gap-3.5",
                      msg.role === 'assistant' ? "items-start" : "items-start flex-row-reverse"
                    )}
                  >
                    <div className={cn(
                      "w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 border transition-all text-xs font-bold mt-0.5",
                      msg.role === 'assistant'
                        ? "bg-pastel-lavender-soft border-pastel-lavender/50 text-pastel-lavender-ink"
                        : "bg-gradient-to-br from-[#D66D92] to-[#BA8FD3] text-white border-transparent shadow-xs"
                    )}>
                      {msg.role === 'assistant' ? <Bot size={16} /> : <User size={15} />}
                    </div>

                    <div className={cn(
                      "space-y-2.5 min-w-0",
                      msg.role === 'assistant' ? "max-w-[92%] sm:max-w-[88%] flex-1" : "max-w-[82%] flex flex-col items-end"
                    )}>
                      <div className={cn(
                        "rounded-3xl border min-w-0 overflow-hidden",
                        msg.role === 'assistant'
                          ? "px-6 py-4.5 bg-bg-elevated text-text-primary border-border shadow-[var(--shadow-soft)] rounded-tl-lg"
                          : "px-5 py-3.5 text-xs md:text-sm leading-relaxed whitespace-pre-wrap break-words bg-gradient-to-r from-[#D66D92] to-[#C288C8] text-white border-transparent shadow-sm shadow-accent/25 font-medium rounded-tr-lg"
                      )}>
                        {msg.role === 'user' ? (
                          msg.content
                        ) : msg.content ? (
                          <MarkdownRenderer content={msg.content} isStreaming={isStreamingThis} />
                        ) : isStreamingThis ? (
                          <div className="flex items-center gap-2 py-1.5">
                            <span className="w-2 h-2 rounded-full bg-pastel-pink animate-bounce" />
                            <span className="w-2 h-2 rounded-full bg-pastel-lavender animate-bounce [animation-delay:0.18s]" />
                            <span className="w-2 h-2 rounded-full bg-pastel-peach animate-bounce [animation-delay:0.36s]" />
                          </div>
                        ) : null}
                      </div>

                      {msg.role === 'assistant' && msg.citations && msg.citations.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {msg.citations.map((cite, ci) => {
                            const citedDoc = documents.find(d => d.id === cite.documentId || d.documentId === cite.documentId);
                            const docTitle = citedDoc?.title || cite.title;
                            return (
                              <button
                                type="button"
                                key={ci}
                                onClick={() => cite.documentId && navigate(`/analytics/${cite.documentId}`)}
                                className="inline-flex items-center gap-1.5 px-3 py-1 bg-pastel-pink-soft border border-pastel-pink/40 rounded-full text-[11px] font-mono font-semibold text-pastel-pink-ink hover:bg-surface-medium transition-all cursor-pointer max-w-[280px]"
                                title={docTitle ? `Open ${docTitle}` : `Source ${cite.index ?? ci + 1}`}
                              >
                                <LinkIcon size={10} className="text-accent shrink-0" />
                                <span className="truncate">
                                  Source [{cite.index ?? ci + 1}]
                                  {docTitle ? ` · ${docTitle}` : ''}
                                  {cite.pageNumber ? ` (p.${cite.pageNumber})` : ''}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })}

              {isTyping && messages[messages.length - 1]?.role === 'user' && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-3 items-center">
                  <div className="w-9 h-9 rounded-2xl bg-pastel-lavender-soft border border-pastel-lavender/50 text-pastel-lavender-ink flex items-center justify-center">
                    <Loader2 size={16} className="animate-spin" />
                  </div>
                  <div className="p-3.5 px-5 rounded-3xl bg-bg-elevated border border-border shadow-xs flex items-center gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-pastel-pink animate-pulse" />
                    <span className="text-xs text-text-secondary font-medium">AcademiX is reasoning with document vectors...</span>
                  </div>
                </motion.div>
              )}
            </div>
          )}
        </div>

        {/* Input Bar */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 w-full max-w-4xl px-4">
          <form onSubmit={(e) => { e.preventDefault(); handleSend(); }} className="relative group">
            <div className="relative flex items-center">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={loading || isTyping}
                placeholder={selectedDocId ? `Ask about "${activeDoc?.title || 'this paper'}"...` : "Ask any research question across your documents..."}
                className="w-full bg-bg-elevated border border-border rounded-full py-3.5 pl-5 pr-14 text-xs md:text-sm text-text-primary placeholder:text-text-dim focus:outline-none focus:ring-2 focus:ring-pastel-pink/55 focus:border-accent transition-all shadow-[var(--shadow-hover)] disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading || isTyping}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center bg-gradient-to-r from-[#D66D92] to-[#BA8FD3] hover:brightness-[0.97] text-white rounded-full transition-all shadow-sm shadow-accent/25 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Send size={16} />
              </button>
            </div>
          </form>
          <p className="text-[11px] text-center text-text-dim mt-2">
            AcademiX grounds responses with verified neural chunks and page citations.
          </p>
        </div>
      </div>
    </div>
  );
}
