import { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useDocuments } from '../shared/hooks/useDocuments';
import { documentService } from '../shared/services/api/documentService';
import { DocumentComparisonResult } from '../types/api';
import { useLanguage } from '../context/LanguageContext';
import { useAppStore } from '../store/useAppStore';
import { cn } from '../utils/helpers';
import { toast } from 'sonner';
import {
  GitCompare,
  Check,
  FileText,
  Loader2,
  AlertTriangle,
  Lightbulb,
  Table,
  Sparkles,
  BookOpen,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Layers,
  SearchCheck,
  Zap,
  CheckCircle2,
  Target,
  FlaskConical,
  BarChart3,
  ShieldCheck,
  ShieldAlert,
  Quote,
  Scale
} from 'lucide-react';

export default function ComparePage() {
  const { t, language } = useLanguage();
  const { documentsVersion } = useAppStore();
  const location = useLocation();
  const { data: documents, loading: docsLoading, hasLoaded, error: docsError, actions } = useDocuments();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<DocumentComparisonResult | null>(null);
  const [comparing, setComparing] = useState(false);
  const [compareProgress, setCompareProgress] = useState(0);
  const [compareStage, setCompareStage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorRetryable, setErrorRetryable] = useState(false);
  const inFlightRef = useRef(false);

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    overview: true,
    summaries: true,
    topics: true,
    similarities: true,
    differences: true,
    dimensions: true,
    strengthsLimits: true,
    analysis: true,
    table: true,
    references: true,
  });

  useEffect(() => {
    actions.fetchDocuments(1, 50);
  }, [actions.fetchDocuments, documentsVersion]);

  useEffect(() => {
    const state = location.state as { documentIds?: string[] } | null;
    if (state?.documentIds && state.documentIds.length >= 2) {
      setSelectedIds(new Set(state.documentIds));
    }
  }, [location.state]);

  const toggleSelection = (id: string) => {
    if (comparing) return;
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        if (next.size >= 5) {
          toast.error(t('maxSelectionReached') || 'You can compare up to 5 documents at a time');
          return prev;
        }
        next.add(id);
      }
      return next;
    });
  };

  const clearSelection = () => {
    if (comparing) return;
    setSelectedIds(new Set());
  };

  const handleCompare = async () => {
    if (inFlightRef.current || comparing) return;
    if (selectedIds.size < 2) {
      toast.error(t('selectAtLeastTwo') || 'Select at least 2 documents to compare');
      return;
    }

    inFlightRef.current = true;
    setComparing(true);
    setCompareProgress(10);
    setCompareStage('Validating selected documents...');
    setError(null);
    setErrorRetryable(false);

    try {
      const data = await documentService.compareDocuments(
        Array.from(selectedIds),
        language,
        (pct, stageLabel) => {
          setCompareProgress(pct);
          if (stageLabel) setCompareStage(stageLabel);
        }
      );
      setResult(data as DocumentComparisonResult);
      setCompareProgress(100);
      toast.success(t('comparisonComplete') || 'Comparison report generated');
    } catch (err: any) {
      const detail = err?.response?.data?.detail || err?.message || 'Comparison failed';
      setError(detail);
      setErrorRetryable(err?.retryable === true || (err?.response?.status ?? 0) >= 500);
      toast.error(detail);
    } finally {
      inFlightRef.current = false;
      setComparing(false);
    }
  };

  const toggleSection = (key: string) => {
    setExpandedSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const SectionHeader = ({
    title,
    icon: Icon,
    sectionKey,
    count,
    badge,
    tone = 'pink',
  }: {
    title: string;
    icon: any;
    sectionKey: string;
    count?: number;
    badge?: string;
    tone?: 'pink' | 'lavender' | 'mint' | 'peach';
  }) => {
    const toneClass = {
      pink: 'bg-pastel-pink-soft text-pastel-pink-ink border-pastel-pink/40',
      lavender: 'bg-pastel-lavender-soft text-pastel-lavender-ink border-pastel-lavender/45',
      mint: 'bg-pastel-mint-soft text-pastel-mint-ink border-pastel-mint/70',
      peach: 'bg-pastel-peach-soft text-pastel-peach-ink border-pastel-peach/80',
    }[tone];

    return (
      <button
        type="button"
        onClick={() => toggleSection(sectionKey)}
        className="w-full flex items-center justify-between p-4 md:p-5 bg-surface-subtle hover:bg-surface-light transition-all rounded-t-2xl border-b border-border text-left cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center border shrink-0", toneClass)}>
            <Icon size={16} />
          </div>
          <h3 className="text-sm font-bold text-text-primary tracking-tight truncate">{title}</h3>
          {count !== undefined && count > 0 && (
            <span className={cn("px-2.5 py-0.5 text-[10px] font-mono font-bold rounded-full border", toneClass)}>
              {count}
            </span>
          )}
          {badge && (
            <span className="px-2.5 py-0.5 bg-surface-light text-text-muted text-[10px] font-mono font-bold rounded-full border border-border">
              {badge}
            </span>
          )}
        </div>
        <div className="p-1.5 rounded-full text-text-dim hover:text-accent transition-colors shrink-0">
          {expandedSections[sectionKey] ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </div>
      </button>
    );
  };

  const overviewText = result?.overview || result?.summary || '';
  const commonTopics = result?.commonTopics?.length ? result.commonTopics : (result?.commonThemes || []);
  const keyDifferences = result?.keyDifferences?.length ? result.keyDifferences : (result?.conflictingFindings || []);
  const finalConclusion = result?.finalConclusion || result?.overallConclusion || '';
  const comparedDocs = result?.documents || [];

  return (
    <div className="h-full overflow-y-auto p-4 md:p-8 space-y-8 bg-bg-primary pb-16 custom-scrollbar">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-pastel-lavender-soft border border-pastel-lavender/45 text-pastel-lavender-ink text-[11px] font-semibold tracking-wide">
                <Sparkles size={11} />
                Comparative Analysis
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-bg-elevated border border-border text-text-muted text-[11px] font-mono">
                Output: {language}
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-text-primary tracking-tight">
              {t('compareDocuments') || 'Compare Research Documents'}
            </h1>
            <p className="text-xs md:text-sm text-text-secondary mt-0.5">
              {t('compareDesc') || 'Select 2 to 5 uploaded documents to generate a structured, source-grounded AI comparison report.'}
            </p>
          </div>

          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
              <span className="text-xs font-semibold text-text-secondary bg-bg-elevated border border-border px-3.5 py-2 rounded-full shadow-2xs">
                <strong className="text-accent">{selectedIds.size}</strong> selected
              </span>
              <button
                type="button"
                onClick={clearSelection}
                disabled={comparing}
                className="text-xs font-semibold text-text-muted hover:text-rose-500 px-3 py-2 rounded-full hover:bg-rose-500/10 transition-colors disabled:opacity-40 cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={handleCompare}
                disabled={comparing || selectedIds.size < 2}
                className={cn(
                  "bg-gradient-to-r from-[#D66D92] to-[#BA8FD3] hover:brightness-[0.97] text-white px-5 py-2.5 rounded-full font-bold text-xs tracking-wide transition-all shadow-sm shadow-accent/25 flex items-center gap-2 active:scale-95 cursor-pointer",
                  (comparing || selectedIds.size < 2) && "opacity-50 cursor-not-allowed grayscale"
                )}
              >
                {comparing ? <Loader2 size={15} className="animate-spin" /> : <GitCompare size={15} />}
                <span>{comparing ? `Comparing (${compareProgress}%)` : 'Run Comparison'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Document Selector */}
        <div className="bb-premium-card p-5 md:p-6 space-y-5">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-pastel-pink-soft border border-pastel-pink/45 flex items-center justify-center text-pastel-pink-ink">
                <BookOpen size={18} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-text-primary tracking-tight">
                  {t('selectDocuments') || 'Select Documents to Compare'}
                </h2>
                <p className="text-xs text-text-dim">Choose 2 to 5 documents from your indexed knowledge base</p>
              </div>
            </div>
            {selectedIds.size < 2 && (
              <span className="text-[11px] text-pastel-peach-ink bg-pastel-peach-soft border border-pastel-peach/80 px-3 py-1 rounded-full font-semibold">
                Select at least 2 documents
              </span>
            )}
          </div>

          {docsLoading && documents.length === 0 ? (
            <div className="flex items-center justify-center h-36">
              <Loader2 className="animate-spin text-accent" size={28} />
            </div>
          ) : docsError && documents.length === 0 ? (
            <div className="text-center py-10 bg-rose-50 dark:bg-rose-500/10 rounded-2xl border border-rose-200 dark:border-rose-500/25 space-y-3">
              <AlertTriangle size={28} className="mx-auto text-rose-500" />
              <p className="text-rose-600 dark:text-rose-400 font-semibold text-xs">{docsError}</p>
              <button
                type="button"
                onClick={() => actions.fetchDocuments(1, 50)}
                className="px-5 py-2 rounded-full bg-accent text-accent-foreground text-xs font-bold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : hasLoaded && documents.length === 0 ? (
            <div className="text-center py-12 bg-surface-subtle rounded-2xl border border-dashed border-pastel-pink/50">
              <FileText size={32} className="mx-auto text-pastel-pink mb-2" />
              <p className="text-text-muted font-semibold text-xs">{t('noDocumentsToCompare') || 'No documents available. Upload documents first.'}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {documents.map(doc => {
                const isSelected = selectedIds.has(doc.id);
                return (
                  <div
                    key={doc.id}
                    onClick={() => toggleSelection(doc.id)}
                    className={cn(
                      "relative cursor-pointer rounded-2xl border p-4 transition-all duration-200 group flex flex-col justify-between",
                      isSelected
                        ? "border-accent bg-pastel-pink-soft/65 shadow-sm ring-2 ring-pastel-pink/40"
                        : "border-border bg-surface-subtle hover:border-pastel-pink hover:bg-bg-elevated",
                      comparing && "pointer-events-none opacity-75"
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <div className={cn(
                        "w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition-all",
                        isSelected
                          ? "bg-accent border-accent text-accent-foreground shadow-2xs"
                          : "border-border-light bg-bg-elevated group-hover:border-accent"
                      )}>
                        {isSelected && <Check size={12} strokeWidth={3} />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className={cn("font-bold text-xs line-clamp-2 leading-snug tracking-tight", isSelected ? "text-pastel-pink-ink" : "text-text-primary")}>
                          {doc.title || t('untitled')}
                        </p>
                        <p className="text-[11px] text-text-dim mt-1 truncate">
                          {(doc.authors || []).join(', ') || t('unknownAuthor')}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-border-subtle text-[10px] text-text-dim font-mono">
                      <span>{doc.year || '2026'}</span>
                      {doc.status === 'completed' ? (
                        <span className="px-2 py-0.5 rounded-full bg-pastel-mint-soft text-pastel-mint-ink font-semibold">Indexed</span>
                      ) : doc.status === 'error' ? (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-500 font-semibold">Failed</span>
                      ) : (
                        <span className="text-accent flex items-center gap-1">
                          <Loader2 size={10} className="animate-spin" /> Processing
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Processing Progress Banner */}
        {comparing && (
          <div className="bb-premium-card p-6 border-pastel-pink/60 bg-gradient-to-r from-pastel-pink-soft/60 via-bg-elevated to-pastel-lavender-soft/60 space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-bg-elevated border border-pastel-pink/40 flex items-center justify-center">
                  <Loader2 size={18} className="animate-spin text-accent shrink-0" />
                </div>
                <div>
                  <p className="text-sm font-bold text-text-primary">Generating Structured Comparison Report</p>
                  <p className="text-xs text-text-secondary mt-0.5">{compareStage || 'Processing documents...'}</p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-bg-elevated border border-pastel-pink/45 text-xs font-mono font-bold text-pastel-pink-ink">
                {compareProgress}%
              </span>
            </div>
            <div className="w-full h-2.5 bg-surface-medium rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#E9A5B8] via-[#D66D92] to-[#C9B8E8] transition-all duration-500 rounded-full"
                style={{ width: `${Math.min(100, Math.max(8, compareProgress))}%` }}
              />
            </div>
          </div>
        )}

        {/* Specific Error State */}
        {error && !comparing && (
          <div className="bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-rose-600 dark:text-rose-400">
            <div className="flex items-start gap-3">
              <AlertTriangle size={20} className="shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider mb-1">Comparison Could Not Be Completed</p>
                <p className="text-xs text-text-primary leading-relaxed">{error}</p>
              </div>
            </div>
            {errorRetryable && (
              <button
                type="button"
                onClick={handleCompare}
                className="flex items-center gap-2 px-4 py-2 rounded-full bg-accent text-accent-foreground text-xs font-bold hover:bg-accent-hover transition-all shrink-0 self-start sm:self-auto cursor-pointer"
              >
                <RefreshCw size={13} />
                <span>Retry Comparison</span>
              </button>
            )}
          </div>
        )}

        {/* Complete 13-Section Comparison Report */}
        {result && !comparing && (
          <div className="space-y-6" data-testid="comparison-report">
            {/* Report Header Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold text-text-primary flex items-center gap-2.5 tracking-tight">
                  <Sparkles size={20} className="text-accent" />
                  <span>{t('comparisonResults') || 'Comparative Research Report'}</span>
                </h2>
                {comparedDocs.length > 0 && (
                  <p className="text-xs text-text-muted mt-1">
                    Comparing: {comparedDocs.map(d => `${d.sourceTag}: ${d.title}`).join(' • ')}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {result.language && (
                  <span className="px-3 py-1 bg-bg-elevated text-text-secondary text-[11px] font-mono font-semibold rounded-full border border-border">
                    {result.language}
                  </span>
                )}
                <span className="px-3 py-1 bg-pastel-mint-soft text-pastel-mint-ink text-[11px] font-semibold rounded-full border border-pastel-mint/70 flex items-center gap-1.5">
                  <Sparkles size={11} /> AI Synthesized
                </span>
                <button
                  type="button"
                  onClick={handleCompare}
                  disabled={comparing}
                  className="p-2 text-text-muted hover:text-accent hover:bg-pastel-pink-soft rounded-full transition-all border border-border hover:border-pastel-pink cursor-pointer"
                  title={t('recompare') || 'Regenerate Comparison'}
                >
                  <RefreshCw size={15} className={cn(comparing && "animate-spin")} />
                </button>
              </div>
            </div>

            {/* 1. Comparison Overview */}
            <div className="bb-premium-card overflow-hidden">
              <SectionHeader title="1. Comparison Overview" icon={Layers} sectionKey="overview" tone="pink" />
              {expandedSections.overview && (
                <div className="p-6">
                  <p className="text-text-primary leading-relaxed text-sm whitespace-pre-wrap">
                    {overviewText}
                  </p>
                </div>
              )}
            </div>

            {/* 2. Individual Document Summaries */}
            {result.documentSummaries && result.documentSummaries.length > 0 && (
              <div className="bb-premium-card overflow-hidden">
                <SectionHeader
                  title="2. Individual Document Summaries"
                  icon={FileText}
                  sectionKey="summaries"
                  count={result.documentSummaries.length}
                  tone="lavender"
                />
                {expandedSections.summaries && (
                  <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                    {result.documentSummaries.map((item, idx) => (
                      <div key={idx} className="p-4 rounded-2xl bg-surface-subtle border border-border space-y-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-pastel-lavender-soft text-pastel-lavender-ink border border-pastel-lavender/45 text-[10px] font-mono font-bold">
                            {item.sourceTag || `Doc ${idx + 1}`}
                          </span>
                          <h4 className="text-xs font-bold text-text-primary truncate">{item.title}</h4>
                        </div>
                        <p className="text-xs text-text-secondary leading-relaxed whitespace-pre-wrap">{item.summary}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 3. Common Topics & 4. Similarities */}
            {(commonTopics.length > 0 || (result.similarities && result.similarities.length > 0)) && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {commonTopics.length > 0 && (
                  <div className="bb-premium-card overflow-hidden">
                    <SectionHeader title="3. Common Topics" icon={SearchCheck} sectionKey="topics" count={commonTopics.length} tone="lavender" />
                    {expandedSections.topics && (
                      <div className="p-6 flex flex-wrap gap-2">
                        {commonTopics.map((topic, i) => (
                          <span
                            key={i}
                            className="px-3 py-1.5 bg-pastel-lavender-soft text-pastel-lavender-ink text-xs font-semibold rounded-full border border-pastel-lavender/45"
                          >
                            {topic}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {result.similarities && result.similarities.length > 0 && (
                  <div className="bb-premium-card overflow-hidden">
                    <SectionHeader title="4. Similarities" icon={CheckCircle2} sectionKey="similarities" count={result.similarities.length} tone="mint" />
                    {expandedSections.similarities && (
                      <div className="p-6 space-y-2.5">
                        {result.similarities.map((sim, i) => (
                          <div key={i} className="flex items-start gap-2.5 p-3.5 bg-pastel-mint-soft/75 border border-pastel-mint/75 rounded-2xl">
                            <CheckCircle2 size={15} className="text-pastel-mint-ink shrink-0 mt-0.5" />
                            <p className="text-xs text-text-primary leading-relaxed">{sim}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 5. Key Differences */}
            {keyDifferences.length > 0 && (
              <div className="bb-premium-card overflow-hidden">
                <SectionHeader title="5. Key Differences" icon={Scale} sectionKey="differences" count={keyDifferences.length} tone="peach" />
                {expandedSections.differences && (
                  <div className="p-6 space-y-3">
                    {keyDifferences.map((diff, i) => (
                      <div key={i} className="flex items-start gap-3 p-4 bg-pastel-peach-soft/75 border border-pastel-peach/80 rounded-2xl">
                        <AlertTriangle size={16} className="text-pastel-peach-ink shrink-0 mt-0.5" />
                        <p className="text-xs text-text-primary leading-relaxed">{diff}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 6. Objectives, 7. Methodology, 8. Findings & Results Comparison */}
            {(result.objectivesComparison || result.methodologyComparison || result.findingsComparison) && (
              <div className="bb-premium-card overflow-hidden">
                <SectionHeader title="6–8. Objectives, Methodology & Findings Comparison" icon={FlaskConical} sectionKey="dimensions" tone="pink" />
                {expandedSections.dimensions && (
                  <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-5">
                    {result.objectivesComparison && (
                      <div className="p-4 rounded-2xl bg-pastel-pink-soft/45 border border-pastel-pink/35 space-y-2">
                        <h4 className="text-xs font-bold text-pastel-pink-ink uppercase tracking-wider flex items-center gap-1.5">
                          <Target size={14} /> 6. Objectives Comparison
                        </h4>
                        <p className="text-xs text-text-secondary leading-relaxed whitespace-pre-wrap">
                          {result.objectivesComparison}
                        </p>
                      </div>
                    )}
                    {result.methodologyComparison && (
                      <div className="p-4 rounded-2xl bg-pastel-lavender-soft/50 border border-pastel-lavender/40 space-y-2">
                        <h4 className="text-xs font-bold text-pastel-lavender-ink uppercase tracking-wider flex items-center gap-1.5">
                          <FlaskConical size={14} /> 7. Methodology Comparison
                        </h4>
                        <p className="text-xs text-text-secondary leading-relaxed whitespace-pre-wrap">
                          {result.methodologyComparison}
                        </p>
                      </div>
                    )}
                    {result.findingsComparison && (
                      <div className="p-4 rounded-2xl bg-pastel-mint-soft/55 border border-pastel-mint/70 space-y-2">
                        <h4 className="text-xs font-bold text-pastel-mint-ink uppercase tracking-wider flex items-center gap-1.5">
                          <BarChart3 size={14} /> 8. Findings & Results Comparison
                        </h4>
                        <p className="text-xs text-text-secondary leading-relaxed whitespace-pre-wrap">
                          {result.findingsComparison}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 9. Strengths & 10. Limitations of Each Document */}
            {((result.strengthsByDocument && result.strengthsByDocument.length > 0) ||
              (result.limitationsByDocument && result.limitationsByDocument.length > 0)) && (
              <div className="bb-premium-card overflow-hidden">
                <SectionHeader title="9–10. Strengths & Limitations of Each Document" icon={ShieldCheck} sectionKey="strengthsLimits" tone="mint" />
                {expandedSections.strengthsLimits && (
                  <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {result.strengthsByDocument && result.strengthsByDocument.length > 0 && (
                      <div className="space-y-3">
                        <h4 className="text-xs font-bold text-pastel-mint-ink uppercase tracking-wider flex items-center gap-1.5">
                          <ShieldCheck size={14} /> 9. Strengths by Document
                        </h4>
                        {result.strengthsByDocument.map((entry, idx) => (
                          <div key={idx} className="p-4 rounded-2xl bg-pastel-mint-soft/65 border border-pastel-mint/75 space-y-2">
                            <p className="text-xs font-bold text-text-primary">
                              <span className="text-pastel-mint-ink font-mono mr-1.5">[{entry.sourceTag}]</span>
                              {entry.title}
                            </p>
                            <ul className="list-disc pl-4 space-y-1 text-xs text-text-secondary">
                              {(entry.strengths || []).map((s, si) => (
                                <li key={si} className="leading-relaxed">{s}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}

                    {result.limitationsByDocument && result.limitationsByDocument.length > 0 && (
                      <div className="space-y-3">
                        <h4 className="text-xs font-bold text-pastel-peach-ink uppercase tracking-wider flex items-center gap-1.5">
                          <ShieldAlert size={14} /> 10. Limitations by Document
                        </h4>
                        {result.limitationsByDocument.map((entry, idx) => (
                          <div key={idx} className="p-4 rounded-2xl bg-pastel-peach-soft/65 border border-pastel-peach/80 space-y-2">
                            <p className="text-xs font-bold text-text-primary">
                              <span className="text-pastel-peach-ink font-mono mr-1.5">[{entry.sourceTag}]</span>
                              {entry.title}
                            </p>
                            <ul className="list-disc pl-4 space-y-1 text-xs text-text-secondary">
                              {(entry.limitations || []).map((l, li) => (
                                <li key={li} className="leading-relaxed">{l}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Structural Comparison Table */}
            {result.comparisonTable && result.comparisonTable.length > 0 && (
              <div className="bb-premium-card overflow-hidden">
                <SectionHeader
                  title={t('comparisonTable') || 'Structural Comparison Matrix'}
                  icon={Table}
                  sectionKey="table"
                  count={result.comparisonTable.length}
                  tone="lavender"
                />
                {expandedSections.table && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="bg-surface-subtle border-b border-border text-[11px] font-bold text-text-muted uppercase tracking-wider">
                          <th className="px-5 py-3.5 min-w-[140px]">{t('dimension') || 'Dimension'}</th>
                          {comparedDocs.length >= 2 ? (
                            comparedDocs.map((docMeta, idx) => (
                              <th key={docMeta.id || idx} className="px-5 py-3.5 min-w-[180px]">
                                <span className="text-pastel-pink-ink font-mono mr-1">[{docMeta.sourceTag}]</span>
                                {docMeta.title}
                              </th>
                            ))
                          ) : (
                            <>
                              <th className="px-5 py-3.5">Document 1</th>
                              <th className="px-5 py-3.5">Document 2</th>
                            </>
                          )}
                          <th className="px-5 py-3.5 min-w-[200px]">Comparative Synthesis</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle text-xs">
                        {result.comparisonTable.map((row, i) => (
                          <tr key={i} className="hover:bg-surface-light/60 transition-colors align-top">
                            <td className="px-5 py-4 font-bold text-pastel-pink-ink">{row.dimension}</td>
                            {comparedDocs.length >= 2 ? (
                              comparedDocs.map((docMeta, dIdx) => {
                                const cellVal =
                                  row.values?.[docMeta.sourceTag] ||
                                  row.values?.[docMeta.title] ||
                                  (dIdx === 0 ? row.paperA : dIdx === 1 ? row.paperB : '—');
                                return (
                                  <td key={docMeta.id || dIdx} className="px-5 py-4 text-text-secondary leading-relaxed">
                                    {cellVal || '—'}
                                  </td>
                                );
                              })
                            ) : (
                              <>
                                <td className="px-5 py-4 text-text-secondary leading-relaxed">{row.paperA}</td>
                                <td className="px-5 py-4 text-text-secondary leading-relaxed">{row.paperB}</td>
                              </>
                            )}
                            <td className="px-5 py-4 text-text-primary font-medium leading-relaxed bg-pastel-pink-soft/25">
                              {row.comparison}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* 11. Overall Analysis & 12. Final Conclusion */}
            {(result.overallAnalysis || finalConclusion || (result.researchGaps && result.researchGaps.length > 0)) && (
              <div className="bb-premium-card overflow-hidden">
                <SectionHeader title="11–12. Overall Analysis & Final Conclusion" icon={Lightbulb} sectionKey="analysis" tone="peach" />
                {expandedSections.analysis && (
                  <div className="p-6 space-y-5">
                    {result.overallAnalysis && (
                      <div className="space-y-1.5">
                        <h4 className="text-xs font-bold text-text-muted uppercase tracking-wider">11. Overall Analysis</h4>
                        <p className="text-sm text-text-primary leading-relaxed whitespace-pre-wrap">
                          {result.overallAnalysis}
                        </p>
                      </div>
                    )}

                    {finalConclusion && (
                      <div className="p-5 rounded-2xl bg-gradient-to-r from-pastel-pink-soft/75 to-pastel-lavender-soft/75 border border-pastel-pink/40 space-y-1.5">
                        <h4 className="text-xs font-bold text-pastel-pink-ink uppercase tracking-wider">12. Final Conclusion</h4>
                        <p className="text-sm text-text-primary leading-relaxed whitespace-pre-wrap">
                          {finalConclusion}
                        </p>
                      </div>
                    )}

                    {((result.researchGaps && result.researchGaps.length > 0) ||
                      (result.novelOpportunities && result.novelOpportunities.length > 0)) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                        {result.researchGaps && result.researchGaps.length > 0 && (
                          <div className="p-4 rounded-2xl bg-pastel-lavender-soft/50 border border-pastel-lavender/45 space-y-2">
                            <h4 className="text-xs font-bold text-pastel-lavender-ink uppercase tracking-wider">Identified Research Gaps</h4>
                            <ul className="list-disc pl-4 space-y-1 text-xs text-text-secondary">
                              {result.researchGaps.map((g, gi) => <li key={gi}>{g}</li>)}
                            </ul>
                          </div>
                        )}
                        {result.novelOpportunities && result.novelOpportunities.length > 0 && (
                          <div className="p-4 rounded-2xl bg-pastel-mint-soft/65 border border-pastel-mint/75 space-y-2">
                            <h4 className="text-xs font-bold text-pastel-mint-ink uppercase tracking-wider flex items-center gap-1.5">
                              <Zap size={13} /> Future Opportunities
                            </h4>
                            <ul className="list-disc pl-4 space-y-1 text-xs text-text-secondary">
                              {result.novelOpportunities.map((o, oi) => <li key={oi}>{o}</li>)}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 13. Source References & Citations */}
            {result.sourceReferences && result.sourceReferences.length > 0 && (
              <div className="bb-premium-card overflow-hidden">
                <SectionHeader
                  title="13. Source References & Citations"
                  icon={Quote}
                  sectionKey="references"
                  count={result.sourceReferences.length}
                  tone="pink"
                />
                {expandedSections.references && (
                  <div className="p-6 space-y-2.5">
                    {result.sourceReferences.map((ref, idx) => (
                      <div key={idx} className="flex items-start gap-3 p-3.5 rounded-2xl bg-surface-subtle border border-border">
                        <span className="px-2.5 py-0.5 rounded-full bg-pastel-pink-soft text-pastel-pink-ink border border-pastel-pink/40 text-[10px] font-mono font-bold shrink-0 mt-0.5">
                          {ref.sourceTag || `Doc ${idx + 1}`}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-text-primary">{ref.title}</p>
                          <p className="text-[11px] text-text-secondary mt-0.5 leading-relaxed">{ref.citationNote}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
