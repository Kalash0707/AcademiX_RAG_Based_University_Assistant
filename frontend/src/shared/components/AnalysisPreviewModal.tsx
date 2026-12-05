import React, { useState, useEffect } from 'react';
import { X, Sparkles, AlertCircle, FileText, Loader2, CheckCircle2, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AnalysisResult } from '../../types/api';
import { analysisService } from '../../shared/services/api/analysisService';

interface AnalysisPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentId: string | null;
  documentTitle?: string;
}

export default function AnalysisPreviewModal({ isOpen, onClose, documentId, documentTitle }: AnalysisPreviewModalProps) {
  const [loading, setLoading] = useState(true);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // For visual loading effect
  const [loadingStep, setLoadingStep] = useState(0);

  useEffect(() => {
    if (!isOpen || !documentId) {
      setAnalysis(null);
      setError(null);
      setLoading(true);
      setLoadingStep(0);
      return;
    }

    let isActive = true;
    let pollInterval: number;

    const fetchAnalysis = async (isPolling: boolean = false) => {
      try {
        const result = await analysisService.getDocumentAnalysis(documentId);
        if (isActive) {
          setAnalysis(result);
          setLoading(false);
          setError(null);
          if (pollInterval) clearInterval(pollInterval);
        }
      } catch (err: any) {
        if (!isActive) return;
        
        // If it's a 404, it might mean analysis hasn't started or isn't finished.
        if (err.response?.status === 404) {
          if (!isPolling) {
             // First time 404, let's trigger it.
             try {
               await analysisService.startAnalysis(documentId);
               // Start polling
               pollInterval = setInterval(() => fetchAnalysis(true), 3000);
             } catch (startErr: any) {
               setError('Failed to start document analysis.');
               setLoading(false);
             }
          }
        } else {
          setError(err.response?.data?.error || 'Failed to load document analysis.');
          setLoading(false);
          if (pollInterval) clearInterval(pollInterval);
        }
      }
    };

    fetchAnalysis();

    // Fake loading steps for UX
    const stepsInterval = setInterval(() => {
        if (isActive) {
           setLoadingStep(prev => (prev < 3 ? prev + 1 : prev));
        }
    }, 2000);

    return () => {
      isActive = false;
      if (pollInterval) clearInterval(pollInterval);
      clearInterval(stepsInterval);
    };
  }, [isOpen, documentId]);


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
            className="relative w-full max-w-3xl flex flex-col bg-bg-elevated border border-border rounded-3xl shadow-2xl overflow-hidden max-h-[85vh] z-10"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-surface-subtle z-10 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 bg-accent/15 rounded-xl text-accent shrink-0">
                  <Sparkles size={18} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-text-primary truncate">
                    Neural Intelligence Synthesis
                  </h3>
                  <p className="text-xs text-text-dim truncate">
                    {documentTitle || 'Document Analysis'}
                  </p>
                </div>
              </div>

              <button
                onClick={onClose}
                className="p-2 text-text-muted hover:text-text-primary hover:bg-surface-light rounded-xl transition-all"
              >
                <X size={18} />
              </button>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-y-auto p-6 md:p-8 bg-bg-primary relative custom-scrollbar">
              {loading && !error && (
                <div className="flex flex-col items-center justify-center py-16 px-6 h-full">
                  <div className="relative mb-6">
                     <div className="absolute inset-0 bg-accent/20 blur-xl rounded-full" />
                     <Loader2 className="w-10 h-10 text-accent animate-spin relative z-10" />
                  </div>
                  
                  <h4 className="text-base font-bold text-text-primary mb-5">Synthesizing Document Vectors...</h4>
                  
                  <div className="w-full max-w-sm space-y-3 bg-surface-subtle p-5 rounded-2xl border border-border">
                     <div className={`flex items-center gap-3 text-xs font-semibold transition-colors ${loadingStep >= 0 ? 'text-accent' : 'text-text-dim'}`}>
                        {loadingStep > 0 ? <CheckCircle2 size={15} /> : <Loader2 size={15} className={loadingStep === 0 ? "animate-spin" : ""} />}
                        <span>Extracting structured sections</span>
                     </div>
                     <div className={`flex items-center gap-3 text-xs font-semibold transition-colors ${loadingStep >= 1 ? 'text-accent' : 'text-text-dim'}`}>
                        {loadingStep > 1 ? <CheckCircle2 size={15} /> : <Loader2 size={15} className={loadingStep === 1 ? "animate-spin" : ""} />}
                        <span>Generating multi-dimensional embeddings</span>
                     </div>
                     <div className={`flex items-center gap-3 text-xs font-semibold transition-colors ${loadingStep >= 2 ? 'text-accent' : 'text-text-dim'}`}>
                        {loadingStep > 2 ? <CheckCircle2 size={15} /> : <Loader2 size={15} className={loadingStep === 2 ? "animate-spin" : ""} />}
                        <span>Synthesizing key insights & methodology</span>
                     </div>
                     <div className={`flex items-center gap-3 text-xs font-semibold transition-colors ${loadingStep >= 3 ? 'text-accent' : 'text-text-dim'}`}>
                        {loadingStep > 3 ? <CheckCircle2 size={15} /> : <Loader2 size={15} className={loadingStep === 3 ? "animate-spin" : ""} />}
                        <span>Finalizing intelligence report</span>
                     </div>
                  </div>
                </div>
              )}

              {error && (
                <div className="flex flex-col items-center justify-center py-16 h-full">
                  <AlertCircle className="w-10 h-10 text-rose-400 mb-3" />
                  <h4 className="text-base font-bold text-rose-400 mb-1">Analysis Notice</h4>
                  <p className="text-text-secondary text-xs max-w-md text-center">{error}</p>
                </div>
              )}

              {!loading && !error && analysis && (
                <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="space-y-6"
                >
                  <section className="bg-surface-subtle border border-accent/20 rounded-2xl p-6 shadow-sm relative overflow-hidden">
                     <div className="flex items-center gap-2 mb-2">
                       <span className="px-2 py-0.5 rounded-md bg-accent/15 text-accent text-[10px] font-mono font-bold uppercase tracking-wider">
                         Executive Summary
                       </span>
                     </div>
                     <p className="text-text-primary leading-relaxed text-sm">
                        {analysis.summary || 'No summary available.'}
                     </p>
                  </section>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <section className="bg-surface-subtle border border-border rounded-2xl p-5">
                         <h4 className="text-xs font-bold text-text-dim uppercase tracking-wider mb-3">Key Findings & Insights</h4>
                         <ul className="space-y-2.5">
                            {Array.isArray(analysis.keyInsights) && analysis.keyInsights.length > 0 ? (
                                analysis.keyInsights.map((insight: any, idx: number) => (
                                    <li key={idx} className="flex items-start gap-2.5">
                                        <div className="w-1.5 h-1.5 rounded-full bg-accent mt-1.5 shrink-0" />
                                        <span className="text-xs text-text-secondary leading-relaxed">{insight}</span>
                                    </li>
                                ))
                            ) : (
                                <li className="text-xs text-text-dim italic">No key insights extracted.</li>
                            )}
                         </ul>
                      </section>

                      <section className="bg-surface-subtle border border-border rounded-2xl p-5">
                         <h4 className="text-xs font-bold text-text-dim uppercase tracking-wider mb-3">Methodology & Constraints</h4>
                         <div className="text-xs text-text-secondary leading-relaxed mb-3">
                            <span className="font-semibold text-text-primary block mb-0.5">Methodology:</span> 
                            {analysis.methodology || 'Standard experimental analysis.'}
                         </div>
                         <div className="text-xs text-text-secondary leading-relaxed">
                            <span className="font-semibold text-text-primary block mb-1">Limitations:</span>
                            <ul className="space-y-1">
                                {Array.isArray(analysis.limitations) && analysis.limitations.length > 0 ? (
                                    analysis.limitations.map((limit: any, idx: number) => (
                                        <li key={idx} className="flex items-start gap-2">
                                            <div className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                                            <span className="text-xs text-text-dim">{limit}</span>
                                        </li>
                                    ))
                                ) : (
                                    <li className="text-xs text-text-dim italic">No limitations noted.</li>
                                )}
                            </ul>
                         </div>
                      </section>
                  </div>
                </motion.div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

