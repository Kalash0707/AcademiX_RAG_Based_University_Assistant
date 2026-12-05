import React from 'react';
import { Layers, FileText, ArrowRight, ShieldCheck, Database, Cpu, CheckCircle2, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '../../utils/helpers';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../../store/useAppStore';

export default function CollectionsPage() {
  const { activeCollectionId, setActiveCollection } = useAppStore();
  const navigate = useNavigate();

  const collections = [
    { id: '1', name: 'LLM Architectures', count: 6, description: 'Papers focusing on Transformer variants, attention heads, and scaling laws.', tone: 'pink' as const },
    { id: '2', name: 'Neural Retrieval', count: 9, description: 'Dense vs Sparse retrieval methods, hybrid systems, and vector databases.', tone: 'lavender' as const },
    { id: '3', name: 'Biomedical AI', count: 7, description: 'Applications of large multimodal models in clinical trials and healthcare.', tone: 'mint' as const },
    { id: '4', name: 'Reinforcement Learning', count: 4, description: 'Policy optimization, RLHF, and reward modeling for alignment.', tone: 'peach' as const },
  ];

  const handleActivate = (id: string, name: string) => {
    setActiveCollection(id, name);
    toast.success(`Context activated: ${name}`);
  };

  const toneStyles = {
    pink: 'bg-pastel-pink-soft text-pastel-pink-ink border-pastel-pink/45',
    lavender: 'bg-pastel-lavender-soft text-pastel-lavender-ink border-pastel-lavender/45',
    mint: 'bg-pastel-mint-soft text-pastel-mint-ink border-pastel-mint/70',
    peach: 'bg-pastel-peach-soft text-pastel-peach-ink border-pastel-peach/80',
  };

  return (
    <div className="h-full bg-bg-primary overflow-y-auto custom-scrollbar">
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-pastel-lavender-soft border border-pastel-lavender/45 text-pastel-lavender-ink text-[11px] font-semibold tracking-wide">
              <Sparkles size={11} />
              Context Management
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-text-primary tracking-tight">Research Contexts & Collections</h1>
          <p className="text-xs md:text-sm text-text-secondary mt-0.5 max-w-2xl">
            Group research papers into thematic workspaces to ground your AI reasoning sessions within specific academic corpora.
          </p>
        </div>

        {/* Feature Banner Pills */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bb-premium-card p-4 flex gap-3.5 items-center">
            <div className="w-10 h-10 rounded-2xl bg-pastel-pink-soft border border-pastel-pink/40 flex items-center justify-center text-pastel-pink-ink shrink-0">
              <ShieldCheck size={18} />
            </div>
            <div>
              <p className="text-xs font-bold text-text-primary">Isolated Retrieval</p>
              <p className="text-[11px] text-text-dim mt-0.5">Restrict RAG queries strictly to the active collection</p>
            </div>
          </div>
          <div className="bb-premium-card p-4 flex gap-3.5 items-center">
            <div className="w-10 h-10 rounded-2xl bg-pastel-mint-soft border border-pastel-mint/70 flex items-center justify-center text-pastel-mint-ink shrink-0">
              <Database size={18} />
            </div>
            <div>
              <p className="text-xs font-bold text-text-primary">Knowledge Density</p>
              <p className="text-[11px] text-text-dim mt-0.5">High cross-paper semantic density and citation overlap</p>
            </div>
          </div>
          <div className="bb-premium-card p-4 flex gap-3.5 items-center">
            <div className="w-10 h-10 rounded-2xl bg-pastel-lavender-soft border border-pastel-lavender/45 flex items-center justify-center text-pastel-lavender-ink shrink-0">
              <Cpu size={18} />
            </div>
            <div>
              <p className="text-xs font-bold text-text-primary">Fast In-Memory Cache</p>
              <p className="text-[11px] text-text-dim mt-0.5">Rapid sub-50ms vector query execution</p>
            </div>
          </div>
        </div>

        {/* Collection Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 pb-12">
          {collections.map((col) => {
            const isActive = activeCollectionId === col.id;
            return (
              <motion.div
                key={col.id}
                whileHover={{ y: -3 }}
                className={cn(
                  "bb-premium-card p-6 space-y-5 group cursor-pointer relative overflow-hidden transition-all duration-200 flex flex-col justify-between",
                  isActive && "border-accent ring-2 ring-pastel-pink/45"
                )}
                onClick={() => handleActivate(col.id, col.name)}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className={cn(
                      "w-12 h-12 rounded-2xl flex items-center justify-center border transition-all",
                      isActive
                        ? "bg-accent text-accent-foreground border-accent shadow-xs"
                        : toneStyles[col.tone]
                    )}>
                      <Layers size={20} />
                    </div>

                    {isActive ? (
                      <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-pastel-pink-soft border border-pastel-pink/45 text-pastel-pink-ink text-[10px] font-bold uppercase tracking-wider">
                        <CheckCircle2 size={12} /> Active
                      </span>
                    ) : (
                      <span className="text-[11px] text-text-dim font-medium group-hover:text-accent transition-colors">
                        Click to activate
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-text-primary group-hover:text-accent transition-colors">{col.name}</h3>
                    <p className="text-xs text-text-secondary leading-relaxed mt-1.5 line-clamp-2">{col.description}</p>
                  </div>
                </div>

                <div className="pt-4 border-t border-border-subtle flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 text-text-dim font-mono text-[11px]">
                    <FileText size={13} className="text-accent" />
                    <span>{col.count} sources indexed</span>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(`/documents?collection=${encodeURIComponent(col.name)}`);
                    }}
                    className="flex items-center gap-1.5 text-accent hover:text-accent-hover font-bold text-xs group-hover:translate-x-0.5 transition-all cursor-pointer"
                  >
                    <span>View papers</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
