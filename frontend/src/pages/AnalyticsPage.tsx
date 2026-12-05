import React, { useEffect, useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  BarChart3, TrendingUp, Clock, Zap, Layers, Sparkles, 
  ArrowLeft, FileText, Loader2, Cpu, Brain, BookOpen, 
  Download, Network, Layers3, ArrowUpRight, Search, Calendar, ChevronRight,
  RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, 
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar 
} from 'recharts';
import { cn } from '../utils/helpers';
import { documentService } from '../shared/services/api/documentService';
import { pdfExportService } from '../services/pdfExport';
import { Document } from '../types/api';
import ConceptGraph from '../shared/components/ConceptGraph';
import { toast } from 'sonner';
import { useAppStore } from '../store/useAppStore';

export default function AnalyticsPage() {
  const { documentId } = useParams();
  const navigate = useNavigate();
  const { language, darkMode } = useAppStore();
  const [doc, setDoc] = useState<Document | null>(null);
  const [allDocs, setAllDocs] = useState<Document[]>([]);
  const [loading, setLoading] = useState(false);
  const [dashboardTab, setDashboardTab] = useState<'graph' | 'report'>('graph');
  const [exportingPDF, setExportingPDF] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [reportLoading, setReportLoading] = useState(false);
  const [fullReport, setFullReport] = useState<string | null>(null);

  // Fetch document details & full list for cross-paper citations
  useEffect(() => {
    setLoading(true);
    
    // Fetch all documents in library to generate citation mapping across papers
    documentService.getDocuments(1, 100)
      .then(res => setAllDocs(res.documents))
      .catch(err => console.error('Failed to load documents list', err));

    if (documentId && documentId !== 'global') {
      documentService.getDocumentById(documentId)
        .then(setDoc)
        .catch(() => setDoc(null))
        .finally(() => setLoading(false));
    } else {
      setDoc(null);
      setLoading(false);
    }
  }, [documentId]);

  const activeDocId = doc?.documentId || doc?.id;

  // Load any existing report on doc change
  useEffect(() => {
    if (doc?.report) {
      setFullReport(doc.report);
      return;
    }
    if (activeDocId) {
      documentService.getReport(activeDocId)
        .then(res => setFullReport(res.report))
        .catch(() => setFullReport(null)); // 404 means not generated yet — that's fine
    } else {
      setFullReport(null);
    }
  }, [activeDocId, doc?.report]);

  // Generate a full AI report for the document
  const handleGenerateReport = async () => {
    if (!activeDocId) return;
    try {
      setReportLoading(true);
      toast.loading('Generating full research report...', { id: 'report-gen' });
      const res = await documentService.generateReport(activeDocId, language);
      setFullReport(res.report);
      setDoc(prev => prev ? { ...prev, report: res.report } : prev);
      toast.success('Research report generated successfully!', { id: 'report-gen' });
    } catch (err: any) {
      console.error(err);
      toast.error(err?.response?.data?.detail || 'Failed to generate report.', { id: 'report-gen' });
    } finally {
      setReportLoading(false);
    }
  };

  // Download report as Markdown (UTF-8 safe for all languages including Hindi)
  const handleExportMarkdown = () => {
    if (!doc || !fullReport) return;
    pdfExportService.exportReportToMarkdown(doc, fullReport);
    toast.success('Research report exported as Markdown!');
  };

  // Derived metrics
  const wordCount = doc?.content?.split(/\s+/).length || 0;
  const manualReadingTime = Math.ceil(wordCount / 200); // 200 words per minute
  const aiAnalysisTime = doc?.analysis?.readingTime || 1; 
  const timeSaved = Math.max(0, manualReadingTime - aiAnalysisTime);

  // Trigger professional PDF Download
  const handleExportPDF = async () => {
    if (!doc) return;
    try {
      setExportingPDF(true);
      toast.loading('Generating enterprise-level PDF report...', { id: 'pdf-export' });
      await pdfExportService.exportAnalysisToPDF({
        ...doc,
        report: fullReport || doc.report,
      });
      toast.success('Enterprise PDF report downloaded successfully!', { id: 'pdf-export' });
    } catch (error) {
      console.error(error);
      toast.error('Failed to generate PDF analysis report.', { id: 'pdf-export' });
    } finally {
      setExportingPDF(false);
    }
  };

  // Recharts Data 1: Citation publication years (Power BI panel)
  const citationYearData = useMemo(() => {
    return [
      { year: '2016', citations: 840, baseline: 300 },
      { year: '2018', citations: 1200, baseline: 500 },
      { year: '2019', citations: 4300, baseline: 1200 },
      { year: '2020', citations: 15400, baseline: 4300 },
      { year: '2021', citations: 24000, baseline: 9200 },
      { year: '2023', citations: 65000, baseline: 25000 },
      { year: '2025', citations: 112000, baseline: 54000 },
    ];
  }, []);

  // Recharts Data 2: Academic Focus Radar Chart (Power BI panel)
  const radarData = useMemo(() => {
    if (!doc) return [];
    const score = doc.analysis?.confidenceScore ? Math.round(doc.analysis.confidenceScore * 100) : 85;
    return [
      { subject: 'Methodology Precision', A: score, B: 80, fullMark: 100 },
      { subject: 'Quantitative Results', A: Math.min(100, score + 10), B: 85, fullMark: 100 },
      { subject: 'Technological Innovation', A: Math.max(0, score - 10), B: 75, fullMark: 100 },
      { subject: 'Research Constraints', A: Math.round(score * 0.8), B: 70, fullMark: 100 },
      { subject: 'Future Adaptability', A: Math.min(100, score + 5), B: 78, fullMark: 100 },
    ];
  }, [doc]);

  // Connected/Citing Papers table dataset
  const connectedPapers = useMemo(() => {
    const list = [
      { title: 'Attention Is All You Need', author: 'Vaswani et al.', year: 2017, domain: 'Transformers', type: 'Seminal Reference' },
      { title: 'BERT: Pre-training of Deep Bidirectional Transformers', author: 'Devlin et al.', year: 2019, domain: 'NLP', type: 'Foundational Context' },
      { title: 'Language Models are Few-Shot Learners', author: 'Brown et al.', year: 2020, domain: 'Generative AI', type: 'Extended Work' },
      { title: 'Vector Space Models for Semantic Retrieval', author: 'Salton et al.', year: 2016, domain: 'Information Retrieval', type: 'Historical Basis' },
    ];

    allDocs.forEach(item => {
      if (item.id !== doc?.id) {
        list.push({
          title: item.title,
          author: item.authors?.[0] || 'Workspace Researcher',
          year: item.year || 2025,
          domain: item.keywords?.[0] || 'Neural Ingestion',
          type: 'User Workspace Cross-Reference'
        });
      }
    });

    return list.filter(p => 
      p.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
      p.domain.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [allDocs, doc, searchTerm]);

  const stats = [
    { 
      label: 'Manual Reading Time', 
      value: `${manualReadingTime} min`, 
      icon: Clock, 
      color: 'text-pastel-peach-ink', 
      bg: 'bg-pastel-peach-soft border border-pastel-peach/80' 
    },
    { 
      label: 'AI Vector Latency', 
      value: `${aiAnalysisTime} min`, 
      icon: Zap, 
      color: 'text-pastel-mint-ink', 
      bg: 'bg-pastel-mint-soft border border-pastel-mint/70' 
    },
    { 
      label: 'Intellectual Efficiency Gains', 
      value: `${timeSaved} min saved`, 
      icon: TrendingUp, 
      color: 'text-pastel-pink-ink', 
      bg: 'bg-pastel-pink-soft border border-pastel-pink/45' 
    },
    { 
      label: 'Concept Density', 
      value: doc ? (doc.status === 'completed' ? 'High' : 'Low') : '84%', 
      icon: Brain, 
      color: 'text-pastel-lavender-ink', 
      bg: 'bg-pastel-lavender-soft border border-pastel-lavender/45' 
    },
  ];

  return (
    <div className="h-full bg-background overflow-y-auto pb-16">
      <div className="max-w-[1500px] mx-auto px-6 lg:px-10 py-10 space-y-10">
        
        {/* Header Block */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-border">
          <div className="flex items-start gap-4">
            <button 
              onClick={() => navigate('/documents')}
              className="w-10 h-10 rounded-full bg-bg-elevated border border-border flex items-center justify-center text-text-muted hover:text-accent hover:border-pastel-pink transition-all shrink-0 mt-1 cursor-pointer shadow-2xs"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-pastel-pink-soft border border-pastel-pink/45 text-pastel-pink-ink text-[11px] font-semibold tracking-wide">
                  <Sparkles size={11} />
                  Deep Intelligence & Analytics
                </span>
                <span className="w-2 h-2 rounded-full bg-pastel-mint-ink" />
              </div>
              <h1 className="text-xl md:text-2xl font-extrabold text-text-primary tracking-tight">
                {doc?.title || 'Academic Intelligence Universe'}
              </h1>
              <p className="text-xs text-text-secondary mt-0.5 max-w-xl">
                Multi-dimensional mapping of citation vectors, concept density, and structured findings
              </p>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
            {/* View Tab Toggle */}
            <div className="flex p-1 bg-bg-elevated border border-border rounded-full shadow-2xs">
              <button
                onClick={() => setDashboardTab('graph')}
                className={cn(
                  "py-1.5 px-4 rounded-full text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer",
                  dashboardTab === 'graph' ? "bg-accent text-accent-foreground shadow-xs" : "text-text-muted hover:text-text-primary"
                )}
              >
                <Network size={13} />
                <span>Concept Graph</span>
              </button>
              <button
                onClick={() => setDashboardTab('report')}
                className={cn(
                  "py-1.5 px-4 rounded-full text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer",
                  dashboardTab === 'report' ? "bg-accent text-accent-foreground shadow-xs" : "text-text-muted hover:text-text-primary"
                )}
              >
                <Layers3 size={13} />
                <span>Full Report</span>
              </button>
            </div>

            {doc && (
              <button 
                onClick={handleExportPDF}
                disabled={exportingPDF}
                className="flex items-center gap-2 py-2.5 px-5 bg-gradient-to-r from-[#D66D92] to-[#BA8FD3] hover:brightness-[0.97] text-white rounded-full text-xs font-bold tracking-wide transition-all shadow-sm shadow-accent/25 active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                {exportingPDF ? (
                  <Loader2 className="animate-spin" size={14} />
                ) : (
                  <Download size={14} />
                )}
                <span>Export PDF</span>
              </button>
            )}
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map((stat, i) => (
            <motion.div 
              key={stat.label}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
              className="bb-premium-card p-5 border-border bg-bg-elevated/90"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] text-text-dim uppercase tracking-wider font-semibold">{stat.label}</span>
                <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", stat.bg)}>
                  <stat.icon size={16} className={stat.color} />
                </div>
              </div>
              <p className="text-xl font-extrabold text-text-primary tracking-tight">{stat.value}</p>
            </motion.div>
          ))}
        </div>

        {/* Main Content Workspace */}
        {loading ? (
          <div className="flex flex-col items-center justify-center h-80 gap-3">
            <Loader2 className="animate-spin text-accent" size={32} />
            <p className="text-xs font-semibold text-text-dim uppercase tracking-wider">Synthesizing Analytics...</p>
          </div>
        ) : !doc && documentId !== 'global' ? (
          <div className="text-center py-20 bg-bg-elevated border-2 border-dashed border-pastel-pink/50 rounded-3xl p-6 shadow-[var(--shadow-soft)]">
            <div className="w-16 h-16 rounded-3xl bg-pastel-pink-soft border border-pastel-pink/45 flex items-center justify-center mx-auto mb-4 text-pastel-pink-ink">
              <FileText size={28} />
            </div>
            <h3 className="text-base font-bold text-text-primary mb-1">No Document Selected</h3>
            <p className="text-text-secondary text-xs max-w-sm mx-auto mb-5">
              Select an indexed research paper from your library to inspect concept graphs, radar metrics, and export reports.
            </p>
            <button 
              onClick={() => navigate('/documents')}
              className="px-6 py-2.5 bg-gradient-to-r from-[#D66D92] to-[#BA8FD3] text-white font-bold rounded-full text-xs tracking-wide transition-all shadow-sm shadow-accent/25 active:scale-95 cursor-pointer"
            >
              Go to Library
            </button>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {dashboardTab === 'graph' ? (
              // POWER BI VIEW MODE: NETWORK & TRAJECTORY GRAPH WITH CHARTS PANELS
              <motion.div
                key="tab-graph"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                className="space-y-10"
              >
                {/* Central Interactive Graph Canvas component */}
                <ConceptGraph 
                  document={doc} 
                  documentsList={allDocs} 
                  onNodeSelect={(id) => {
                    if (id !== doc?.id && id.length > 10) {
                      navigate(`/analytics/${id}`);
                    }
                  }}
                />

                {/* Recharts Analytics panels (Inspired by Power BI dashboards widgets) */}
                <div className="grid md:grid-cols-2 gap-8 select-none">
                  
                  {/* Chart Panel 1: Chronological Citations Growth */}
                  <div className="bb-premium-card p-6 space-y-4">
                    <div className="flex items-center justify-between border-b border-border pb-3">
                      <div>
                        <h3 className="text-xs font-bold text-text-primary uppercase tracking-wider">Citation Chronology</h3>
                        <p className="text-[11px] text-text-dim mt-0.5">Academic influence over publication years</p>
                      </div>
                      <span className="px-2.5 py-0.5 bg-pastel-pink-soft border border-pastel-pink/40 rounded-full text-[10px] font-mono font-bold text-pastel-pink-ink">TREND</span>
                    </div>
                    <div className="h-60 w-full">
                      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                        <AreaChart data={citationYearData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                          <defs>
                            <linearGradient id="colorCitations" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#D66D92" stopOpacity={0.35}/>
                              <stop offset="95%" stopColor="#C9B8E8" stopOpacity={0.02}/>
                            </linearGradient>
                          </defs>
                          <XAxis dataKey="year" stroke={darkMode ? '#B4A4B3' : '#938995'} fontSize={10} tickLine={false} axisLine={false} />
                          <YAxis stroke={darkMode ? '#B4A4B3' : '#938995'} fontSize={10} tickLine={false} axisLine={false} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: darkMode ? '#241C2B' : '#FFFFFF',
                              border: `1px solid ${darkMode ? 'rgba(242,223,231,0.16)' : '#F2DFE7'}`,
                              borderRadius: '14px',
                              color: darkMode ? '#FAF0F4' : '#403744',
                              boxShadow: '0 10px 25px -8px rgba(173,112,138,0.2)',
                            }}
                          />
                          <Area type="monotone" dataKey="citations" stroke="#D66D92" strokeWidth={2.5} fillOpacity={1} fill="url(#colorCitations)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Chart Panel 2: Research Dimension Radar Analysis */}
                  <div className="bb-premium-card p-6 space-y-4">
                    <div className="flex items-center justify-between border-b border-border pb-3">
                      <div>
                        <h3 className="text-xs font-bold text-text-primary uppercase tracking-wider">Research Dimensions Scope</h3>
                        <p className="text-[11px] text-text-dim mt-0.5">Semantic evaluation across methodology & constraints</p>
                      </div>
                      <span className="px-2.5 py-0.5 bg-pastel-mint-soft border border-pastel-mint/70 rounded-full text-[10px] font-mono font-bold text-pastel-mint-ink">DENSITY</span>
                    </div>
                    <div className="h-60 w-full flex items-center justify-center">
                      {doc ? (
                        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                          <RadarChart cx="50%" cy="50%" outerRadius="80%" data={radarData}>
                            <PolarGrid stroke={darkMode ? 'rgba(242,223,231,0.14)' : '#F2DFE7'} />
                            <PolarAngleAxis dataKey="subject" stroke={darkMode ? '#DDD0D9' : '#65586B'} fontSize={10} />
                            <PolarRadiusAxis stroke={darkMode ? 'rgba(242,223,231,0.14)' : '#F2DFE7'} />
                            <Radar name="Active Publication" dataKey="A" stroke="#D66D92" fill="#E9A5B8" fillOpacity={0.35} />
                            <Radar name="Domain Baseline" dataKey="B" stroke="#9B82C9" fill="#C9B8E8" fillOpacity={0.22} />
                          </RadarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="text-center text-text-dim text-xs py-20 italic">No document metrics generated.</div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Connected citations table grid */}
                <div className="bb-premium-card border-border bg-bg-elevated/90 p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <h3 className="text-xs font-bold text-text-primary uppercase tracking-wider">Connected Publications & Citations</h3>
                      <p className="text-[10px] text-text-dim mt-0.5">Cross-referenced research assets linked inside workspace</p>
                    </div>
                    {/* Search inside Connected papers */}
                    <div className="relative w-full sm:w-64">
                      <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-dim" />
                      <input
                        type="text"
                        placeholder="Search connected papers..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full bg-surface-subtle border border-border rounded-xl pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-accent/40 text-text-primary placeholder:text-text-dim"
                      />
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-surface-subtle border-b border-border text-[10px] text-text-dim uppercase tracking-wider font-bold">
                          <th className="py-4 px-5">Research Title</th>
                          <th className="py-4 px-5">Author</th>
                          <th className="py-4 px-5">Year</th>
                          <th className="py-4 px-5">Academic Domain</th>
                          <th className="py-4 px-5">Vector Classification</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle">
                        {connectedPapers.map((paper, idx) => (
                          <tr key={idx} className="hover:bg-surface-light/60 transition-colors group">
                            <td className="py-4 px-5 text-text-primary font-bold group-hover:text-accent transition-colors">
                              {paper.title}
                            </td>
                            <td className="py-4 px-5 text-text-secondary">{paper.author}</td>
                            <td className="py-4 px-5 font-mono text-[10px] text-text-dim font-bold">{paper.year}</td>
                            <td className="py-4 px-5 font-bold"><span className="px-2.5 py-0.5 bg-pastel-lavender-soft text-pastel-lavender-ink border border-pastel-lavender/45 rounded-full text-[11px]">{paper.domain}</span></td>
                            <td className="py-4 px-5 text-pastel-mint-ink font-semibold flex items-center gap-1.5 mt-1">
                              {paper.type}
                              <ArrowUpRight size={12} className="opacity-0 group-hover:opacity-100 transition-all -translate-y-0.5 group-hover:translate-x-0.5" />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            ) : (
              // STANDARD SHEET REPORT VIEW MODE
              <motion.div
                key="tab-report"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                className="space-y-8"
              >
                {/* Generate Report CTA */}
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xs font-bold text-text-primary uppercase tracking-widest opacity-60 flex items-center gap-2">
                      <Brain size={14} className="text-accent" />
                      Full Research Report
                    </h2>
                    <p className="text-[10px] text-text-dim mt-1">
                      {fullReport ? 'Report generated. Regenerate to refresh.' : 'Generate a comprehensive AI-grounded report for this document.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {fullReport && (
                      <button
                        onClick={handleExportMarkdown}
                        className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-subtle border border-border text-text-primary text-xs font-bold hover:border-accent/40 transition-colors"
                      >
                        <Download size={13} /> Export .md
                      </button>
                    )}
                    <button
                      onClick={handleGenerateReport}
                      disabled={reportLoading || !doc}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-accent text-white text-xs font-bold hover:bg-accent/80 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {reportLoading ? (
                        <><Loader2 size={13} className="animate-spin" /> Generating...</>
                      ) : (
                        <><RefreshCw size={13} /> {fullReport ? 'Regenerate Report' : 'Generate Report'}</>
                      )}
                    </button>
                  </div>
                </div>

                {/* Full Report Display — shown when available */}
                {fullReport ? (
                  <div className="bb-premium-card p-8 border-accent/10 bg-accent/[0.01] space-y-6">
                    {fullReport.split(/\n(?=## )/).map((section, idx) => {
                      const lines = section.split('\n');
                      const header = lines[0].replace(/^##\s*/, '').trim();
                      const body = lines.slice(1).join('\n').trim();
                      return (
                        <div key={idx} className="space-y-2">
                          {header && (
                            <h3 className="text-xs font-bold text-text-primary uppercase tracking-wider flex items-center gap-2 opacity-80">
                              <Sparkles size={12} className="text-accent" />
                              {header}
                            </h3>
                          )}
                          <div className="text-sm text-text-secondary leading-relaxed whitespace-pre-wrap">
                            {body}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  /* Fallback: existing analysis sections when no full report yet */
                  <div className="grid lg:grid-cols-3 gap-8">
                    {/* Left Column: Analysis */}
                    <div className="lg:col-span-2 space-y-8">
                  <section className="space-y-4">
                    <h2 className="text-xs font-bold text-text-primary flex items-center gap-2 uppercase tracking-widest opacity-60">
                      <Sparkles size={14} className="text-accent animate-pulse" />
                      AI Executive Summary
                    </h2>
                    <div className="bb-premium-card p-8 border-accent/10 leading-relaxed text-text-secondary text-sm bg-accent/[0.01]">
                      {doc?.analysis?.summary || 'No summary available for this document.'}
                    </div>
                  </section>

                  <section className="space-y-4">
                    <h2 className="text-xs font-bold text-text-primary flex items-center gap-2 uppercase tracking-widest opacity-60">
                      <Layers size={14} className="text-accent" />
                      Methodological Framework
                    </h2>
                    <div className="bb-premium-card p-6 border-border-subtle text-sm text-text-dim italic leading-relaxed">
                      {doc?.analysis?.methodology || 'Methodological analysis pending vector sync.'}
                    </div>
                  </section>

                  <section className="space-y-4">
                    <h2 className="text-xs font-bold text-text-primary flex items-center gap-2 uppercase tracking-widest opacity-60">
                      <BarChart3 size={14} className="text-accent" />
                      Quantitative Outcomes
                    </h2>
                    <div className="bb-premium-card p-6 border-border-subtle text-sm text-text-dim leading-relaxed">
                      {typeof doc?.analysis?.results === 'object' && doc?.analysis?.results !== null ? (
                        <div className="space-y-4">
                          {Object.entries(doc.analysis.results).map(([key, val]) => (
                            <div key={key}>
                              <h4 className="text-xs font-bold text-text-primary uppercase tracking-wider mb-1">{key}</h4>
                              <p className="text-sm text-text-secondary leading-relaxed">{String(val)}</p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        doc?.analysis?.results || 'Waiting for extraction completion.'
                      )}
                    </div>
                  </section>

                  <section className="space-y-4">
                    <h2 className="text-xs font-bold text-text-primary flex items-center gap-2 uppercase tracking-widest opacity-60">
                      <Sparkles size={14} className="text-accent" />
                      Semantic Insights Highlights
                    </h2>
                    <div className="space-y-3">
                      {(doc?.analysis?.keyInsights || ['Semantic understanding active', 'Context grounding ready', 'Citation map initialized']).map((insight, i) => (
                        <div key={i} className="p-4 bg-surface-subtle border border-border-subtle rounded-2xl flex gap-3 items-start">
                          <div className="w-6 h-6 rounded-lg bg-accent/10 flex items-center justify-center text-accent shrink-0 mt-0.5">
                            <Sparkles size={14} />
                          </div>
                          <p className="text-sm text-text-secondary leading-relaxed font-bold">{insight}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>

                {/* Right Column: Metadata & Tech */}
                <div className="space-y-8">
                  <section className="space-y-4">
                    <h2 className="text-xs font-bold text-text-primary flex items-center gap-2 uppercase tracking-widest opacity-60">
                      <Cpu size={14} className="text-accent" />
                      Neural Pipelines
                    </h2>
                    <div className="bb-premium-card p-6 border-border-subtle space-y-6">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <Cpu size={16} className="text-pastel-pink-ink" />
                          <span className="text-[11px] font-bold text-text-dim uppercase tracking-wider">Embeddings</span>
                        </div>
                        <span className="text-[11px] font-bold text-text-primary">BGE-Small-EN</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <Layers size={16} className="text-pastel-mint-ink" />
                          <span className="text-[11px] font-bold text-text-dim uppercase tracking-wider">Vector DB</span>
                        </div>
                        <span className="text-[11px] font-bold text-text-primary">ChromaDB</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <Brain size={16} className="text-pastel-lavender-ink" />
                          <span className="text-[11px] font-bold text-text-dim uppercase tracking-wider">LLM Engine</span>
                        </div>
                        <span className="text-[11px] font-bold text-text-primary">Gemini 1.5 Pro</span>
                      </div>
                    </div>
                  </section>

                  <section className="space-y-4">
                    <h2 className="text-xs font-bold text-text-primary flex items-center gap-2 uppercase tracking-widest opacity-60">
                      <BarChart3 size={14} className="text-accent" />
                      Analysis Confidence Card
                    </h2>
                    <div className="bb-premium-card p-8 border-border-subtle flex items-center justify-center">
                      <div className="relative w-40 h-40">
                        <div className="absolute inset-0 rounded-full border-[10px] border-border-subtle" />
                        <div 
                          className="absolute inset-0 rounded-full border-[10px] border-t-accent border-r-accent/60 transition-all duration-1000" 
                          style={{ transform: `rotate(${doc?.status === 'completed' ? '220deg' : '45deg'})` }}
                        />
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                          <p className="text-3xl font-bold text-text-primary">{doc?.status === 'completed' ? 'High' : 'Syncing'}</p>
                          <p className="text-[9px] text-text-dim uppercase tracking-widest font-bold">Reliability</p>
                        </div>
                      </div>
                    </div>
                  </section>

                  <section className="space-y-4">
                    <h2 className="text-xs font-bold text-text-primary flex items-center gap-2 uppercase tracking-widest opacity-60">
                      <BookOpen size={14} className="text-accent" />
                      Document Source Metadata
                    </h2>
                    <div className="bb-premium-card p-6 border-border-subtle space-y-4 font-bold">
                      <div className="flex items-center gap-3">
                        <BookOpen size={16} className="text-text-dim" />
                        <div>
                          <p className="text-[10px] text-text-dim uppercase">Asset Classification</p>
                          <p className="text-[11px] font-bold text-text-primary">Vectorized Publication</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <FileText size={16} className="text-text-dim" />
                        <div>
                          <p className="text-[10px] text-text-dim uppercase">Word Count</p>
                          <p className="text-[11px] font-bold text-text-primary">~{wordCount.toLocaleString()} words</p>
                        </div>
                      </div>
                    </div>
                  </section>
                  </div>
                </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}
