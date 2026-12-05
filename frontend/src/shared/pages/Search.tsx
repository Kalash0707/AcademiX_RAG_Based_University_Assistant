import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search as SearchIcon, Link as LinkIcon, ArrowUpRight, Loader2, Info, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../../utils/helpers';
import { searchService } from '../services/api/searchService';
import { SearchResult } from '../../types/api';
import { toast } from 'sonner';

const SAMPLE_QUERIES = [
  "Self-attention mechanism in transformers",
  "Zero-shot reasoning evaluation",
  "Diffusion model noise schedule",
  "Vector database indexing latency"
];

export default function SearchPage() {
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const [query, setQuery] = useState(initialQuery);
  const [isSearching, setIsSearching] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const handleSearch = async (e?: React.FormEvent, nextQuery?: string) => {
    e?.preventDefault();
    const q = (nextQuery ?? query).trim();
    if (!q || isSearching) return;

    if (nextQuery) setQuery(nextQuery);
    setIsSearching(true);
    setError(null);
    setHasSearched(true);
    try {
      const data = await searchService.search(q, undefined, 1, 10);
      setResults(data);
      if (data.length === 0) {
        toast.info('No relevant passages found in your library.');
      }
    } catch (err) {
      setResults([]);
      setError('Retrieval failed. Check that documents are uploaded and the server is running.');
      toast.error('Retrieval failed. Ensure your knowledge base is synchronized.');
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    if (initialQuery) {
      handleSearch(undefined, initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  return (
    <div className="h-full bg-bg-primary overflow-y-auto custom-scrollbar">
      <div className="max-w-4xl mx-auto px-4 md:px-8 py-8 space-y-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-pastel-peach-soft border border-pastel-peach/80 text-pastel-peach-ink text-[11px] font-semibold tracking-wide">
              <Sparkles size={11} />
              Semantic Neural Retrieval
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-text-primary tracking-tight">Semantic Vector Search</h1>
          <p className="text-xs md:text-sm text-text-secondary leading-relaxed max-w-2xl">
            Query your indexed research library using high-dimensional cosine similarity. AcademiX ranks verified passages with precision.
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <SearchIcon size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-dim" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search concepts, findings, methodologies, or theorems..."
              className="w-full bg-bg-elevated border border-border rounded-full py-3 pl-11 pr-4 text-xs md:text-sm text-text-primary placeholder:text-text-dim focus:outline-none focus:ring-2 focus:ring-pastel-pink/50 focus:border-accent shadow-2xs transition-all"
            />
          </div>
          <button
            type="submit"
            disabled={!query.trim() || isSearching}
            className="h-[46px] px-6 bg-gradient-to-r from-[#D66D92] to-[#BA8FD3] hover:brightness-[0.97] text-white rounded-full font-bold text-xs tracking-wide transition-all shadow-sm shadow-accent/25 active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {isSearching ? <Loader2 size={14} className="animate-spin" /> : <SearchIcon size={14} />}
            <span>Retrieve</span>
          </button>
        </form>

        {!hasSearched && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-bold text-text-dim uppercase tracking-wider">Suggested:</span>
            {SAMPLE_QUERIES.map((sample, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleSearch(undefined, sample)}
                className="px-3 py-1.5 rounded-full bg-bg-elevated border border-border hover:border-pastel-pink hover:bg-pastel-pink-soft/50 text-xs text-text-secondary hover:text-pastel-pink-ink transition-all text-left cursor-pointer"
              >
                {sample}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between text-[11px] text-text-dim font-mono pt-1">
          <span>Dense embeddings · cosine ranking · top 10 chunks</span>
          {hasSearched && !isSearching && (
            <span className="font-bold text-accent">{results.length} result{results.length === 1 ? '' : 's'}</span>
          )}
        </div>

        <div className="space-y-3.5 pb-12">
          <AnimatePresence>
            {isSearching ? (
              <div className="py-16 flex flex-col items-center justify-center gap-3">
                <Loader2 className="animate-spin text-accent" size={28} />
                <p className="text-xs text-text-muted font-semibold uppercase tracking-wider">Scanning vector index...</p>
              </div>
            ) : error ? (
              <div className="py-12 text-center space-y-2 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 rounded-3xl p-6">
                <Info className="mx-auto text-rose-500" size={24} />
                <h3 className="text-sm font-bold text-text-primary">Could not complete search</h3>
                <p className="text-xs text-text-secondary max-w-md mx-auto">{error}</p>
              </div>
            ) : results.length > 0 ? (
              results.map((result, i) => (
                <motion.div
                  key={`${result.documentId}-${result.chunkIndex}-${i}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                  onClick={() => navigate(`/documents?highlight=${result.documentId}`)}
                  className="bb-premium-card p-5 space-y-3 cursor-pointer group transition-all duration-200"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={cn(
                        "px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase border shrink-0",
                        result.relevanceScore > 0.8
                          ? "bg-pastel-mint-soft text-pastel-mint-ink border-pastel-mint/70"
                          : "bg-pastel-peach-soft text-pastel-peach-ink border-pastel-peach/80"
                      )}>
                        {(result.relevanceScore * 100).toFixed(1)}% match
                      </span>
                      <span className="text-xs md:text-sm font-bold text-text-primary truncate group-hover:text-accent transition-colors">{result.title}</span>
                    </div>
                    <ArrowUpRight size={15} className="text-text-dim group-hover:text-accent transition-colors shrink-0" />
                  </div>

                  <p className="text-xs md:text-[13px] text-text-secondary leading-relaxed line-clamp-5">
                    {result.fullText || result.snippet}
                  </p>

                  <div className="pt-2.5 border-t border-border-subtle flex items-center justify-between text-[11px] text-text-dim font-mono">
                    <div className="flex items-center gap-1.5">
                      <LinkIcon size={12} className="text-accent" />
                      <span>Chunk {(result.chunkIndex ?? 0) + 1}</span>
                    </div>
                    {result.pageNumber && (
                      <span className="px-2 py-0.5 rounded-full bg-pastel-pink-soft text-pastel-pink-ink font-semibold">Page {result.pageNumber}</span>
                    )}
                  </div>
                </motion.div>
              ))
            ) : hasSearched ? (
              <div className="py-16 text-center space-y-2 bg-bg-elevated border-2 border-dashed border-pastel-pink/50 rounded-3xl p-6">
                <div className="w-12 h-12 rounded-2xl bg-pastel-pink-soft flex items-center justify-center mx-auto text-pastel-pink-ink mb-2">
                  <Info size={20} />
                </div>
                <h3 className="text-sm font-bold text-text-primary">No matches found</h3>
                <p className="text-xs text-text-secondary max-w-sm mx-auto">
                  AcademiX found no matching passages. Try another query or verify documents in your library.
                </p>
              </div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
