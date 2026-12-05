import React, { useState, useEffect } from 'react';
import { X, FileText, Download, Loader2, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { DocumentViewMetadata } from '../../types/api';
import { documentService } from '../services/api/documentService';
import { API_BASE_URL } from '../../shared/services/api/client';

interface DocumentViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentId: string | null;
}

export default function DocumentViewerModal({ isOpen, onClose, documentId }: DocumentViewerModalProps) {
  const [loading, setLoading] = useState(true);
  const [metadata, setMetadata] = useState<DocumentViewMetadata | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !documentId) {
      setMetadata(null);
      setTextContent(null);
      setError(null);
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
        setBlobUrl(null);
      }
      return;
    }

    const fetchDocument = async () => {
      setLoading(true);
      setError(null);
      try {
        // 1. Get Metadata
        const data = await documentService.getViewMetadata(documentId);
        setMetadata(data);

        if (data.isTextSource) {
          // 2. Fetch full document content for text sources
          const doc = await documentService.getDocumentById(documentId);
          setTextContent(doc.content || "No content found for this source.");
        } else {
          // 3. Get Blob for secure PDF viewing
          const blob = await documentService.getDocumentBlob(documentId);
          const pdfBlob = new Blob([blob], { type: 'application/pdf' });
          const url = URL.createObjectURL(pdfBlob);
          setBlobUrl(url);
        }
      } catch (err: any) {
        console.error('Failed to load document:', err);
        setError('Failed to load document view safely.');
      } finally {
        setLoading(false);
      }
    };

    fetchDocument();

    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [isOpen, documentId]);

  const viewUrl = blobUrl;

  const handleDownload = () => {
    if (documentId) {
       const cleanBase = API_BASE_URL.replace(/\/$/, '');
       window.open(`${cleanBase}/documents/${documentId}/download?sessionId=${localStorage.getItem('scholarai_session_id') || 'public'}`, '_blank');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-overlay backdrop-blur-md"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-5xl h-[88vh] flex flex-col bg-bg-elevated border border-border rounded-3xl shadow-2xl overflow-hidden z-10"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-gradient-to-r from-pastel-pink-soft/50 via-bg-elevated to-pastel-lavender-soft/50 z-10">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 bg-pastel-pink-soft border border-pastel-pink/45 rounded-xl text-pastel-pink-ink shrink-0">
                  <FileText size={18} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-text-primary truncate">
                    {metadata?.name || 'Document Reader'}
                  </h3>
                  <p className="text-[11px] text-text-dim mt-0.5 uppercase tracking-wider font-mono">
                    {metadata?.mimeType || 'Loading Document...'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {metadata && (
                  <button
                    onClick={handleDownload}
                    className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-text-secondary hover:text-accent bg-bg-elevated hover:bg-surface-light border border-border hover:border-pastel-pink rounded-full transition-all shadow-2xs cursor-pointer"
                  >
                    <Download size={15} />
                    <span className="hidden sm:inline">Download</span>
                  </button>
                )}
                <button
                  onClick={onClose}
                  className="p-2 text-text-muted hover:text-accent hover:bg-surface-light rounded-full transition-all cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Content Area */}
            <div className="flex-1 relative bg-bg-primary/60 overflow-hidden flex items-center justify-center">
              {loading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-bg-elevated/70 backdrop-blur-sm z-10">
                  <Loader2 className="w-8 h-8 text-accent animate-spin" />
                  <p className="text-xs font-semibold text-text-secondary">Decrypting & loading source content...</p>
                </div>
              )}

              {error && (
                <div className="text-center max-w-md p-6 bg-rose-500/10 border border-rose-500/20 rounded-2xl">
                  <X className="w-10 h-10 text-rose-400 mx-auto mb-3" />
                  <h4 className="text-base font-bold text-rose-400 mb-1">Viewer Notice</h4>
                  <p className="text-text-secondary text-xs">{error}</p>
                </div>
              )}

              {metadata?.isTextSource && !loading && !error && (
                <div className="w-full h-full p-6 md:p-10 overflow-y-auto custom-scrollbar bg-bg-primary">
                  <div className="max-w-3xl mx-auto space-y-6">
                    <div className="p-5 rounded-2xl bg-surface-subtle border border-border">
                      <span className="text-[10px] font-mono font-bold text-accent uppercase tracking-wider block mb-1">Source: {metadata.mimeType}</span>
                      <h2 className="text-xl font-bold text-text-primary tracking-tight">{metadata.name}</h2>
                    </div>
                    
                    <div className="p-6 rounded-2xl bg-surface-light border border-border">
                       <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-text-primary bg-transparent border-none p-0">
                         {textContent}
                       </pre>
                    </div>
                  </div>
                </div>
              )}

              {!metadata?.isTextSource && viewUrl && !error && (
                <object
                  data={viewUrl}
                  type="application/pdf"
                  className="w-full h-full bg-white"
                >
                  <div className="flex flex-col items-center justify-center h-full p-8 text-center bg-bg-primary">
                    <FileText className="w-14 h-14 text-text-muted mb-4" />
                    <h4 className="text-lg font-bold text-text-primary mb-1">PDF Direct Stream</h4>
                    <p className="text-xs text-text-secondary mb-6 max-w-sm">
                      Your browser preview plugin is unavailable. You can download the source file directly.
                    </p>
                    <button
                      onClick={handleDownload}
                      className="px-5 py-2.5 bg-gradient-to-r from-[#D66D92] to-[#BA8FD3] text-white rounded-full text-xs font-bold transition-all shadow-sm cursor-pointer"
                    >
                      Download Document
                    </button>
                  </div>
                </object>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

