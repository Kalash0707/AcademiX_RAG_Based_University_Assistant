import React, { useEffect, useState } from 'react';
import {
  FileText,
  Search,
  Plus,
  ExternalLink,
  Calendar,
  Clock,
  Loader2,
  CheckCircle2,
  Eye,
  Layers,
  AlertTriangle,
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { useDocuments } from '../hooks/useDocuments';
import DocumentViewerModal from '../components/DocumentViewerModal';
import { CardSkeleton } from '../components/LoadingStates';
import { useAppStore } from '../../store/useAppStore';
import { cn } from '../../utils/helpers';
import { motion } from 'framer-motion';
import { useNavigate, useSearchParams } from 'react-router-dom';

export default function DocumentsPage() {
  const { data: documents, loading, hasLoaded, error, actions } = useDocuments();
  const { setUploadModalOpen, documentsVersion } = useAppStore();
  const [search, setSearch] = useState('');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const highlightId = searchParams.get('highlight');
  const [viewerDocumentId, setViewerDocumentId] = useState<string | null>(null);

  useEffect(() => {
    if (highlightId) {
      setViewerDocumentId(highlightId);
    }
  }, [highlightId]);

  const filteredDocs = documents.filter(doc =>
    doc.title?.toLowerCase().includes(search.toLowerCase()) ||
    (doc.authors && Array.isArray(doc.authors) && doc.authors.some((a: string) => a.toLowerCase().includes(search.toLowerCase())))
  );

  useEffect(() => {
    actions.fetchDocuments(1, 50);
  }, [actions.fetchDocuments, documentsVersion]);

  const hasProcessing = documents.some(d => d.status === 'processing' || d.status === 'pending');
  useEffect(() => {
    if (!hasProcessing) return;
    const interval = setInterval(() => {
      actions.fetchDocuments(1, 50, true);
    }, 5000);
    return () => clearInterval(interval);
  }, [hasProcessing, actions.fetchDocuments]);

  useEffect(() => {
    if (highlightId && documents.length > 0) {
      setTimeout(() => {
        const el = document.getElementById(`doc-${highlightId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 500);
    }
  }, [highlightId, documents.length]);

  const getFileTypeBadge = (doc: any) => {
    const src = (doc.fileUrl || doc.title || '').toLowerCase();
    if (src.endsWith('.docx')) return { label: 'DOCX', cls: 'bg-pastel-lavender-soft text-pastel-lavender-ink border-pastel-lavender/45' };
    if (src.startsWith('http')) return { label: 'WEB', cls: 'bg-pastel-peach-soft text-pastel-peach-ink border-pastel-peach/80' };
    return { label: 'PDF', cls: 'bg-pastel-pink-soft text-pastel-pink-ink border-pastel-pink/45' };
  };

  return (
    <div className="min-h-full bg-bg-primary pb-12 overflow-y-auto">
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 space-y-7">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-pastel-pink-soft border border-pastel-pink/45 text-pastel-pink-ink text-[11px] font-semibold tracking-wide">
                <Sparkles size={11} />
                Knowledge Repository
              </span>
              <span className="text-xs text-text-dim">• {documents.length} sources indexed</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-text-primary tracking-tight">Research Library & Sources</h1>
            <p className="text-xs md:text-sm text-text-secondary mt-0.5">Ingest, manage, and explore vectorized research documents</p>
          </div>
          <button
            onClick={() => setUploadModalOpen(true)}
            className="flex items-center justify-center gap-2 bg-gradient-to-r from-[#D66D92] to-[#BA8FD3] hover:brightness-[0.97] text-white px-5 py-2.5 rounded-full text-xs font-bold tracking-wide transition-all shadow-sm shadow-accent/25 active:scale-[0.98] self-start sm:self-auto cursor-pointer"
          >
            <Plus size={16} />
            <span>Ingest Source</span>
          </button>
        </div>

        {/* Stats & Search */}
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full group">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-dim group-focus-within:text-accent transition-colors" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title, author, or keywords..."
              className="w-full bg-bg-elevated border border-border rounded-full py-2.5 pl-11 pr-4 text-xs md:text-sm text-text-primary placeholder:text-text-dim focus:outline-none focus:ring-2 focus:ring-pastel-pink/50 focus:border-accent transition-all shadow-2xs"
            />
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="px-4 py-2.5 bg-bg-elevated border border-border rounded-full text-xs font-semibold text-text-secondary flex items-center gap-2 shadow-2xs">
              <Layers size={14} className="text-pastel-lavender-ink" />
              <span>Showing {filteredDocs.length} of {documents.length}</span>
            </div>
          </div>
        </div>

        {/* Document Grid */}
        {loading && documents.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[...Array(6)].map((_, i) => <CardSkeleton key={i} />)}
          </div>
        ) : error && documents.length === 0 ? (
          <div className="bb-premium-card py-20 flex flex-col items-center justify-center text-center border-rose-300/60 p-6">
            <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-500/15 flex items-center justify-center text-rose-500 mb-4 border border-rose-200 dark:border-rose-500/30">
              <AlertTriangle size={26} />
            </div>
            <h3 className="text-base font-bold text-text-primary mb-1">Unable to load documents</h3>
            <p className="text-xs text-text-secondary max-w-md mb-6 leading-relaxed">{error}</p>
            <button
              onClick={() => actions.fetchDocuments(1, 50)}
              className="flex items-center gap-2 bg-accent hover:bg-accent-hover text-accent-foreground px-5 py-2.5 rounded-full text-xs font-bold tracking-wide transition-all shadow-sm cursor-pointer"
            >
              <RefreshCw size={14} />
              <span>Retry</span>
            </button>
          </div>
        ) : hasLoaded && filteredDocs.length === 0 ? (
          <div className="bb-premium-card py-24 flex flex-col items-center justify-center text-center border-dashed border-2 border-pastel-pink/50 p-6">
            <div className="w-16 h-16 rounded-3xl bg-pastel-pink-soft flex items-center justify-center text-pastel-pink-ink mb-4 border border-pastel-pink/45">
              <FileText size={28} />
            </div>
            <h3 className="text-base font-bold text-text-primary mb-1">No documents found</h3>
            <p className="text-xs text-text-secondary max-w-sm mb-6 leading-relaxed">
              {search ? `No results for "${search}". Try searching for another keyword or author.` : "Begin by uploading research papers for neural vector indexing."}
            </p>
            {!search && (
              <button
                onClick={() => setUploadModalOpen(true)}
                className="bg-gradient-to-r from-[#D66D92] to-[#BA8FD3] text-white px-6 py-2.5 rounded-full text-xs font-bold tracking-wide transition-all shadow-sm active:scale-95 cursor-pointer"
              >
                Add Your First Source
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredDocs.map((doc: any) => {
              const fileBadge = getFileTypeBadge(doc);
              return (
                <motion.div
                  key={doc.id}
                  id={`doc-${doc.id}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={{ y: -3 }}
                  className={cn(
                    "bb-premium-card group p-5 space-y-4 cursor-pointer transition-all duration-200 flex flex-col justify-between",
                    doc.id === highlightId && "border-accent ring-2 ring-pastel-pink/50"
                  )}
                  onClick={() => navigate(`/analytics/${doc.id}`)}
                >
                  <div className="space-y-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className={cn(
                          "w-11 h-11 rounded-2xl flex items-center justify-center border transition-all shrink-0",
                          doc.status === 'completed'
                            ? "bg-pastel-mint-soft border-pastel-mint/70 text-pastel-mint-ink"
                            : doc.status === 'processing'
                            ? "bg-pastel-pink-soft border-pastel-pink/50 text-pastel-pink-ink animate-pulse"
                            : "bg-pastel-lavender-soft border-pastel-lavender/45 text-pastel-lavender-ink"
                        )}>
                          {doc.status === 'completed' ? <CheckCircle2 size={20} /> :
                           doc.status === 'processing' ? <Loader2 size={20} className="animate-spin" /> :
                           <FileText size={20} />}
                        </div>
                        <span className={cn("px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border", fileBadge.cls)}>
                          {fileBadge.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setViewerDocumentId(doc.id);
                          }}
                          className="p-2 text-text-muted hover:text-accent hover:bg-pastel-pink-soft rounded-full transition-all cursor-pointer"
                          title="View Document"
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            window.open(doc.fileUrl, '_blank');
                          }}
                          className="p-2 text-text-muted hover:text-pastel-lavender-ink hover:bg-pastel-lavender-soft rounded-full transition-all cursor-pointer"
                          title="Open Source URL"
                        >
                          <ExternalLink size={15} />
                        </button>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-text-primary line-clamp-2 leading-snug group-hover:text-accent transition-colors">
                        {doc.title || 'Untitled Source'}
                      </h3>
                      <p className="text-xs text-text-muted mt-1 truncate">
                        {doc.authors?.join(', ') || 'Unknown Author'}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3.5 border-t border-border-subtle space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] text-text-dim">
                      <div className="flex items-center gap-1.5">
                        <Calendar size={12} className="text-pastel-pink-ink" />
                        <span>{doc.year || '2025'}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono">
                        <Clock size={12} />
                        <span>{new Date(doc.uploadDate).toLocaleDateString()}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                      <span className="px-2.5 py-0.5 bg-surface-subtle border border-border rounded-full text-[10px] font-mono font-semibold text-text-muted uppercase">
                        OCR Ready
                      </span>
                      {doc.status === 'completed' ? (
                        <span className="px-2.5 py-0.5 bg-pastel-mint-soft border border-pastel-mint/70 rounded-full text-[10px] font-mono font-bold text-pastel-mint-ink uppercase">
                          Vectorized
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 bg-pastel-peach-soft border border-pastel-peach/80 rounded-full text-[10px] font-mono font-bold text-pastel-peach-ink uppercase animate-pulse">
                          Indexing...
                        </span>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      <DocumentViewerModal
        isOpen={!!viewerDocumentId}
        onClose={() => setViewerDocumentId(null)}
        documentId={viewerDocumentId}
      />
    </div>
  );
}
