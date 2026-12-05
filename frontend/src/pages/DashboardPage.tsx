import React, { useEffect } from 'react';
import {
  FileText,
  MessageSquare,
  Search,
  Sparkles,
  Plus,
  ArrowRight,
  Loader2,
  ShieldCheck,
  Database,
  Cpu,
  Quote,
  Layers,
  ArrowUpRight
} from 'lucide-react';
import { useDocuments } from '../shared/hooks/useDocuments';
import { useNavigate, Link } from 'react-router-dom';
import { MetricCard, ActionCard } from '../shared/components/ui/DashboardComponents';
import { useAppStore } from '../store/useAppStore';
import { useLanguage } from '../context/LanguageContext';
import { FuturisticBackground } from '../shared/components/FuturisticBackground';

export function DashboardPage() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const { data: documents, total, completedCount, loading, hasLoaded, error, actions } = useDocuments();
  const { setUploadModalOpen, activeCollectionName, documentsVersion } = useAppStore();

  useEffect(() => {
    actions.fetchDocuments(1, 10);
  }, [actions.fetchDocuments, documentsVersion]);

  const recentDocs = documents.slice(0, 5);

  return (
    <div className="min-h-full bg-bg-primary pb-12 relative overflow-hidden">
      <FuturisticBackground />

      <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 space-y-8 relative z-10">

        {/* Pastel Welcome Banner */}
        <div className="relative p-6 md:p-8 rounded-3xl bg-gradient-to-r from-pastel-pink-soft via-bg-elevated to-pastel-lavender-soft border border-border overflow-hidden shadow-[var(--shadow-soft)]">
          {/* Subtle decorative pastel bloom */}
          <div className="absolute -right-10 -top-10 w-44 h-44 rounded-full bg-pastel-peach/35 blur-2xl pointer-events-none" />
          <div className="absolute right-24 -bottom-12 w-36 h-36 rounded-full bg-pastel-lavender/30 blur-2xl pointer-events-none" />

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
            <div className="space-y-2.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-bg-elevated border border-pastel-pink/50 text-pastel-pink-ink text-[11px] font-semibold tracking-wide shadow-2xs">
                  <Sparkles size={12} />
                  Intelligence Workspace
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-pastel-mint-ink bg-pastel-mint-soft border border-pastel-mint/70 px-2.5 py-1 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-pastel-mint-ink" />
                  RAG Active
                </span>
              </div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-text-primary tracking-tight">
                {t('researchControlCenter')}
              </h1>
              <p className="text-xs md:text-sm text-text-secondary leading-relaxed">
                {t('researchWelcome')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                onClick={() => setUploadModalOpen(true)}
                className="flex items-center gap-2 px-5 py-3 rounded-full bg-gradient-to-r from-[#D66D92] to-[#BA8FD3] hover:brightness-[0.97] text-white text-xs font-bold tracking-wide shadow-sm shadow-accent/25 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
              >
                <Plus size={16} />
                <span>Ingest Source</span>
              </button>
              <Link
                to="/chat"
                className="flex items-center gap-2 px-5 py-3 rounded-full bg-bg-elevated hover:bg-surface-light border border-border hover:border-pastel-pink text-text-primary text-xs font-semibold transition-all shadow-2xs"
              >
                <MessageSquare size={15} className="text-accent" />
                <span>Start AI Chat</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Metric Cards Grid */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
          <MetricCard
            label={t('knowledgeSources')}
            value={total}
            subtext={t('papersInLibrary')}
            icon={FileText}
            color="pink"
            trendValue="+12% this week"
            delay={0.05}
          />
          <MetricCard
            label={t('activeCollections')}
            value="4"
            subtext={activeCollectionName || t('contextGroups')}
            icon={Layers}
            color="lavender"
            delay={0.1}
          />
          <MetricCard
            label={t('neuralIndices')}
            value={completedCount}
            subtext={t('vectorizedChunks')}
            icon={Database}
            color="mint"
            delay={0.15}
          />
          <MetricCard
            label={t('systemHealth')}
            value="99.9%"
            subtext={t('ragEngineActive')}
            icon={ShieldCheck}
            color="peach"
            delay={0.2}
          />
        </section>

        {/* Workflow Launchpad and Recent Activity */}
        <div className="grid lg:grid-cols-12 gap-6 md:gap-8">

          {/* Primary Workflows Launchpad (7/12) */}
          <section className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-text-primary tracking-tight">
                  {t('launchWorkflow')}
                </h2>
                <p className="text-xs text-text-dim">Accelerate discovery with specialized AI tooling</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <ActionCard
                title={t('neuralIngestion')}
                description={t('uploadVectorize')}
                icon={Plus}
                onClick={() => setUploadModalOpen(true)}
                gradient="bg-pastel-pink-soft text-pastel-pink-ink border border-pastel-pink/45"
                delay={0.08}
              />
              <ActionCard
                title={t('knowledgeLibrary')}
                description={t('manageAnalyzeSources')}
                icon={FileText}
                onClick={() => navigate('/documents')}
                gradient="bg-pastel-lavender-soft text-pastel-lavender-ink border border-pastel-lavender/45"
                delay={0.12}
              />
              <ActionCard
                title={t('contextManagement')}
                description={t('organizePapers')}
                icon={Layers}
                onClick={() => navigate('/collections')}
                gradient="bg-pastel-mint-soft text-pastel-mint-ink border border-pastel-mint/70"
                delay={0.16}
              />
              <ActionCard
                title={t('semanticRetrieval')}
                description={t('findSimilarConcepts')}
                icon={Search}
                onClick={() => navigate('/search')}
                gradient="bg-pastel-peach-soft text-pastel-peach-ink border border-pastel-peach/80"
                delay={0.2}
              />
              <div className="sm:col-span-2">
                <ActionCard
                  title={t('interactiveReasoning')}
                  description={t('chatWithDocs')}
                  icon={MessageSquare}
                  onClick={() => navigate('/chat')}
                  gradient="bg-gradient-to-br from-pastel-pink-soft to-pastel-lavender-soft text-pastel-pink-ink border border-pastel-pink/45"
                  delay={0.24}
                />
              </div>
            </div>
          </section>

          {/* Recent Ingestions (5/12) */}
          <section className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-text-primary tracking-tight">
                  {t('recentIngestions')}
                </h2>
                <p className="text-xs text-text-dim">Recently indexed knowledge sources</p>
              </div>
              <button
                onClick={() => navigate('/documents')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline cursor-pointer"
              >
                <span>View all</span>
                <ArrowRight size={13} />
              </button>
            </div>

            <div className="bb-premium-card p-5 min-h-[320px] flex flex-col justify-between">
              {loading && recentDocs.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3 py-12">
                  <Loader2 className="animate-spin text-accent" size={24} />
                  <p className="text-text-muted text-xs font-medium">{t('scanningRepository')}</p>
                </div>
              ) : error && recentDocs.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center space-y-3 py-8 text-center">
                  <p className="text-xs text-rose-500 font-semibold">{error}</p>
                  <button
                    onClick={() => actions.fetchDocuments(1, 10)}
                    className="bg-pastel-pink-soft hover:bg-accent text-pastel-pink-ink hover:text-accent-foreground border border-pastel-pink/45 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              ) : hasLoaded && recentDocs.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center space-y-4 py-8 text-center">
                  <div className="w-14 h-14 rounded-2xl bg-pastel-pink-soft border border-pastel-pink/45 flex items-center justify-center text-pastel-pink-ink">
                    <FileText size={24} />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-text-primary">{t('libraryEmpty')}</h3>
                    <p className="text-xs text-text-dim max-w-[220px] mx-auto leading-relaxed">
                      {t('initResearch')}
                    </p>
                  </div>
                  <button
                    onClick={() => setUploadModalOpen(true)}
                    className="bg-gradient-to-r from-[#D66D92] to-[#BA8FD3] text-white px-5 py-2.5 rounded-full text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer"
                  >
                    {t('addSource')}
                  </button>
                </div>
              ) : (
                <div className="w-full divide-y divide-border-subtle">
                  {recentDocs.map((doc, idx) => {
                    const iconStyles = [
                      'bg-pastel-pink-soft text-pastel-pink-ink border-pastel-pink/40',
                      'bg-pastel-lavender-soft text-pastel-lavender-ink border-pastel-lavender/45',
                      'bg-pastel-peach-soft text-pastel-peach-ink border-pastel-peach/75',
                      'bg-pastel-mint-soft text-pastel-mint-ink border-pastel-mint/70',
                    ];
                    return (
                      <div
                        key={doc.id}
                        className="flex items-center gap-3.5 py-3 group cursor-pointer hover:bg-surface-light px-2.5 -mx-1 rounded-2xl transition-all"
                        onClick={() => navigate(`/analytics/${doc.id}`)}
                      >
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border group-hover:scale-105 transition-transform ${iconStyles[idx % iconStyles.length]}`}>
                          <FileText size={16} />
                        </div>
                        <div className="flex-1 text-left min-w-0">
                          <p className="text-xs font-bold text-text-primary truncate group-hover:text-accent transition-colors">{doc.title}</p>
                          <p className="text-[10px] text-text-dim font-mono mt-0.5">{t('indexed')} {new Date(doc.uploadDate).toLocaleDateString()}</p>
                        </div>
                        <ArrowUpRight size={15} className="text-text-dim group-hover:text-accent group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="pt-3 mt-2 border-t border-border-subtle flex items-center justify-between text-[11px] text-text-dim">
                <span>Auto-sync enabled</span>
                <span className="font-mono">{total} sources loaded</span>
              </div>
            </div>
          </section>
        </div>

        {/* Feature Capability Status Bar */}
        <footer className="pt-6 border-t border-border flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-text-dim">
          <div className="flex items-center gap-3">
            <Quote size={15} className="text-pastel-pink shrink-0" />
            <p className="italic text-text-secondary font-serif text-[13px]">
              "The goal of research is not just to discover, but to understand and connect."
              <span className="ml-2 text-accent font-sans font-semibold not-italic text-xs">— AcademiX</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 md:gap-2.5">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-pastel-mint-soft border border-pastel-mint/70">
              <div className="w-1.5 h-1.5 rounded-full bg-pastel-mint-ink" />
              <span className="text-[11px] font-semibold text-pastel-mint-ink">{t('ragEnabled')}</span>
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-pastel-lavender-soft border border-pastel-lavender/45">
              <Database size={12} className="text-pastel-lavender-ink" />
              <span className="text-[11px] font-semibold text-pastel-lavender-ink">{t('vectorDB')}</span>
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-pastel-peach-soft border border-pastel-peach/80">
              <Cpu size={12} className="text-pastel-peach-ink" />
              <span className="text-[11px] font-semibold text-pastel-peach-ink">{t('localInference')}</span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default DashboardPage;
