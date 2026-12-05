import { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { X, Upload, FileText, Loader2, CheckCircle, Sparkles, Link as LinkIcon, Type, ArrowRight, ShieldCheck } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useAppStore } from "../../store/useAppStore";
import { documentService } from "../../shared/services/api/documentService";
import { cn } from "../../utils/helpers";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

export default function UploadModal() {
  const { uploadModalOpen, setUploadModalOpen, activeCollectionName, bumpDocumentsVersion } = useAppStore();
  const [uploadMethod, setUploadMethod] = useState<'pdf' | 'url' | 'text'>('pdf');
  const [files, setFiles] = useState<File[]>([]);
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState("");
  const [selectedCollection, setSelectedCollection] = useState<string>(activeCollectionName || 'LLM Architectures');
  const [uploading, setUploading] = useState(false);
  const [uploadStage, setUploadStage] = useState('');
  const [uploadedDoc, setUploadedDoc] = useState<any>(null);
  const navigate = useNavigate();

  const collections = [
    'LLM Architectures',
    'Neural Retrieval',
    'Biomedical AI',
    'General Research'
  ];

  const onDrop = useCallback((accepted: File[], rejected: any[]) => {
    if (rejected && rejected.length > 0) {
      const isDoc = rejected.some((r: any) => r.file?.name?.toLowerCase().endsWith('.doc'));
      if (isDoc) {
        toast.error("Legacy .doc files are not supported. Please save or convert your document to .docx or .pdf.");
      } else {
        toast.error("Please upload a .pdf or .docx document.");
      }
    }
    setFiles((prev) => [...prev, ...accepted]);
    setUploadedDoc(null);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 
      "application/pdf": [".pdf"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"]
    },
    maxSize: 50 * 1024 * 1024,
  });

  const handleUploadPDF = async () => {
    if (files.length === 0) return;
    setUploading(true);
    setUploadStage('Uploading...');
    try {
      const file = files[0];
      const doc = await documentService.uploadDocument(
        file, 
        title || file.name.replace(/\.(pdf|docx)$/i, ""),
        author || "Unknown Author",
        selectedCollection,
        (progress, stage) => {
          if (stage) {
            const stageLabel = stage === 'extracting' ? 'Extracting text' :
                               stage === 'vectorizing' ? 'Vectorizing embeddings' :
                               stage === 'analyzing' ? 'Running AI analysis' : stage;
            setUploadStage(`${stageLabel} (${progress}%)`);
          } else {
            setUploadStage(`Processing (${progress}%)`);
          }
        }
      );
      setUploadedDoc(doc);
      setFiles([]);
      setTitle("");
      setAuthor("");
      bumpDocumentsVersion();
      toast.success("Document uploaded successfully");
    } catch (err: any) {
      toast.error(err.message || "Upload failed");
    } finally {
      setUploading(false);
      setUploadStage('');
    }
  };

  const handleUploadURL = async () => {
    if (!url.trim()) return;
    setUploading(true);
    setUploadStage('Fetching URL...');
    try {
      const doc = await documentService.uploadFromUrl(
        url, 
        title || undefined, 
        selectedCollection,
        (progress, stage) => {
          if (stage) {
            const stageLabel = stage === 'extracting' ? 'Fetching & extracting' :
                               stage === 'vectorizing' ? 'Vectorizing embeddings' :
                               stage === 'analyzing' ? 'Running AI analysis' : stage;
            setUploadStage(`${stageLabel} (${progress}%)`);
          } else {
            setUploadStage(`Processing (${progress}%)`);
          }
        }
      );
      setUploadedDoc(doc);
      setUrl("");
      setTitle("");
      bumpDocumentsVersion();
      toast.success("URL ingested successfully");
    } catch (err: any) {
      toast.error(err.message || "URL ingestion failed");
    } finally {
      setUploading(false);
      setUploadStage('');
    }
  };

  const handleUploadText = async () => {
    if (!text.trim()) return;
    setUploading(true);
    setUploadStage('Processing text...');
    try {
      const doc = await documentService.uploadFromText(
        text, 
        title || "Pasted Content", 
        selectedCollection,
        (progress, stage) => {
          if (stage) {
            const stageLabel = stage === 'vectorizing' ? 'Vectorizing embeddings' :
                               stage === 'analyzing' ? 'Running AI analysis' : stage;
            setUploadStage(`${stageLabel} (${progress}%)`);
          } else {
            setUploadStage(`Processing (${progress}%)`);
          }
        }
      );
      setUploadedDoc(doc);
      setText("");
      setTitle("");
      bumpDocumentsVersion();
      toast.success("Text ingested successfully");
    } catch (err: any) {
      toast.error(err.message || "Text ingestion failed");
    } finally {
      setUploading(false);
      setUploadStage('');
    }
  };

  const handleUpload = () => {
    if (uploadMethod === 'pdf') handleUploadPDF();
    else if (uploadMethod === 'url') handleUploadURL();
    else handleUploadText();
  };

  const handleClose = () => {
    setUploadModalOpen(false);
    setFiles([]);
    setUrl("");
    setText("");
    setTitle("");
    setAuthor("");
    setUploadStage("");
    setUploadedDoc(null);
    setUploadMethod('pdf');
  };

  const methods = [
    { key: 'pdf' as const, label: 'Upload PDF', icon: Upload },
    { key: 'url' as const, label: 'Web URL', icon: LinkIcon },
    { key: 'text' as const, label: 'Raw Text', icon: Type },
  ];

  return (
    <AnimatePresence>
      {uploadModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-overlay backdrop-blur-md"
            onClick={handleClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-xl bg-bg-elevated border border-border rounded-3xl shadow-2xl z-10 flex flex-col max-h-[90vh] overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-border bg-gradient-to-r from-pastel-pink-soft/55 via-bg-elevated to-pastel-lavender-soft/55">
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-bg-elevated border border-pastel-pink/45 text-pastel-pink-ink text-[10px] font-bold uppercase tracking-wider">
                    <Sparkles size={10} />
                    Neural Ingestion
                  </span>
                  <span className="w-2 h-2 rounded-full bg-pastel-mint-ink" />
                </div>
                <h2 className="text-xl font-extrabold text-text-primary tracking-tight">Ingest Knowledge Source</h2>
                <p className="text-xs text-text-muted mt-0.5">Upload papers for AI chunking, vector indexing & RAG</p>
              </div>
              <button 
                onClick={handleClose} 
                className="p-2 rounded-full bg-bg-elevated border border-border text-text-muted hover:text-accent hover:border-pastel-pink transition-all cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Method Tabs */}
            <div className="flex p-2.5 gap-2 bg-surface-subtle border-b border-border">
              {methods.map((m) => (
                <button
                  key={m.key}
                  onClick={() => { setUploadMethod(m.key); setUploadedDoc(null); }}
                  className={cn(
                    "flex-1 flex items-center justify-center gap-2 py-2.5 rounded-full text-xs font-semibold transition-all duration-200 cursor-pointer",
                    uploadMethod === m.key
                      ? "bg-accent text-accent-foreground shadow-sm shadow-accent/25"
                      : "text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
                  )}
                >
                  <m.icon size={15} />
                  <span>{m.label}</span>
                </button>
              ))}
            </div>

            {/* Body */}
            <div className="p-6 md:p-8 overflow-y-auto space-y-5 custom-scrollbar">
              {!uploadedDoc ? (
                <>
                  {/* Common Metadata Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-text-secondary">Document Title</label>
                      <input 
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Optional custom title"
                        className="w-full bg-bg-primary border border-border rounded-xl py-2.5 px-3.5 text-xs text-text-primary placeholder:text-text-dim focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent/50 transition-all shadow-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-text-secondary">Target Context</label>
                      <select
                        value={selectedCollection}
                        onChange={(e) => setSelectedCollection(e.target.value)}
                        className="w-full bg-bg-primary border border-border rounded-xl py-2.5 px-3.5 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent/50 transition-all shadow-sm cursor-pointer"
                      >
                        {collections.map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* PDF Upload */}
                  {uploadMethod === 'pdf' && (
                    <div className="space-y-4">
                      <div
                        {...getRootProps()}
                        className={cn(
                          "border-2 border-dashed rounded-3xl p-8 text-center cursor-pointer transition-all relative group overflow-hidden",
                          isDragActive
                            ? "border-accent bg-pastel-pink-soft/75"
                            : "border-pastel-pink/60 hover:border-accent bg-surface-subtle hover:bg-pastel-pink-soft/35"
                        )}
                      >
                        <input {...getInputProps()} />
                        <div className="relative z-10 space-y-3">
                          <div className="w-14 h-14 rounded-2xl bg-pastel-pink-soft flex items-center justify-center text-pastel-pink-ink mx-auto border border-pastel-pink/45 group-hover:scale-105 transition-transform">
                            <Upload size={24} />
                          </div>
                          <div>
                            <p className="text-sm text-text-primary font-bold">
                              {isDragActive ? "Drop PDF or DOCX to vectorize" : "Drag & drop PDF or DOCX here, or browse"}
                            </p>
                            <p className="text-xs text-text-dim mt-1">Supports PDF and DOCX files up to 50MB</p>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-text-secondary">Primary Author</label>
                        <input 
                          type="text"
                          value={author}
                          onChange={(e) => setAuthor(e.target.value)}
                          placeholder="e.g. Dr. Vaswani et al."
                          className="w-full bg-bg-primary border border-border rounded-xl py-2.5 px-3.5 text-xs text-text-primary placeholder:text-text-dim focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent/50 transition-all shadow-sm"
                        />
                      </div>

                      {files.length > 0 && (
                        <div className="space-y-2">
                          {files.map((file, i) => (
                            <div key={i} className="flex items-center gap-3 p-3 bg-surface-light rounded-xl border border-border shadow-sm">
                              <div className="w-9 h-9 rounded-lg bg-accent/15 flex items-center justify-center text-accent shrink-0">
                                <FileText size={18} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-bold text-text-primary truncate">{file.name}</p>
                                <p className="text-[10px] text-text-dim font-mono">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                              </div>
                              <button 
                                onClick={(e) => { e.stopPropagation(); setFiles((prev) => prev.filter((_, idx) => idx !== i)); }} 
                                className="p-1.5 text-text-dim hover:text-rose-400 rounded-lg hover:bg-rose-500/10 transition-colors"
                              >
                                <X size={15} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* URL Ingestion */}
                  {uploadMethod === 'url' && (
                    <div className="space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-text-secondary">Document / Web URL</label>
                        <div className="relative">
                          <LinkIcon size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-dim" />
                          <input 
                            type="url"
                            value={url}
                            onChange={(e) => setUrl(e.target.value)}
                            placeholder="https://arxiv.org/abs/2301.00001"
                            className="w-full bg-bg-primary border border-border rounded-xl py-2.5 pl-10 pr-3.5 text-xs text-text-primary placeholder:text-text-dim focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent/50 transition-all shadow-sm"
                          />
                        </div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-accent/5 border border-accent/15 flex gap-3 items-start">
                         <Sparkles size={16} className="text-accent shrink-0 mt-0.5" />
                         <p className="text-xs text-text-secondary leading-relaxed">
                           Our scraper will parse the main text, extract structural headings, and produce neural chunks for your library.
                         </p>
                      </div>
                    </div>
                  )}

                  {/* Text Ingestion */}
                  {uploadMethod === 'text' && (
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-text-secondary">Content & Notes</label>
                      <textarea 
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        placeholder="Paste research excerpts, paper abstracts, or raw text findings..."
                        rows={7}
                        className="w-full bg-bg-primary border border-border rounded-xl py-3 px-3.5 text-xs text-text-primary placeholder:text-text-dim focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent/50 transition-all shadow-sm resize-none custom-scrollbar leading-relaxed"
                      />
                    </div>
                  )}
                </>
              ) : (
                /* Success State */
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="py-8 text-center space-y-5"
                >
                  <div className="w-16 h-16 rounded-3xl bg-pastel-mint-soft flex items-center justify-center text-pastel-mint-ink mx-auto border border-pastel-mint/75 shadow-sm">
                    <CheckCircle size={32} />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-text-primary">Source Vectorized & Indexed</h3>
                    <p className="text-xs text-text-muted max-w-sm mx-auto leading-relaxed">
                      "{uploadedDoc.title}" is now ready for semantic retrieval, RAG chat, and automated comparative intelligence.
                    </p>
                  </div>
                  
                  <button 
                    onClick={() => {
                       handleClose();
                       navigate(`/analytics/${uploadedDoc.id}`);
                    }}
                    className="w-full bg-gradient-to-r from-[#D66D92] to-[#BA8FD3] hover:brightness-[0.97] text-white py-3 rounded-full font-bold text-xs tracking-wide transition-all shadow-sm shadow-accent/25 flex items-center justify-center gap-2 cursor-pointer"
                  >
                     <Sparkles size={16} />
                     <span>Launch Document Analytics</span>
                     <ArrowRight size={14} />
                  </button>
                </motion.div>
              )}
            </div>

            {/* Footer */}
            {!uploadedDoc && (
              <div className="p-4 md:p-5 border-t border-border bg-surface-subtle flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 text-[11px] text-text-dim">
                  <ShieldCheck size={14} className="text-pastel-mint-ink" />
                  <span>Local miniLM-L6 embedding</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleClose}
                    className="px-4 py-2 text-xs font-semibold text-text-secondary hover:text-text-primary rounded-full transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleUpload}
                    disabled={uploading || (uploadMethod === 'pdf' && files.length === 0) || (uploadMethod === 'url' && !url.trim()) || (uploadMethod === 'text' && !text.trim())}
                    className={cn(
                      "px-5 py-2.5 rounded-full text-xs font-bold tracking-wide transition-all shadow-sm cursor-pointer",
                      !uploading && ((uploadMethod === 'pdf' && files.length > 0) || (uploadMethod === 'url' && url.trim()) || (uploadMethod === 'text' && text.trim()))
                        ? "bg-gradient-to-r from-[#D66D92] to-[#BA8FD3] text-white shadow-accent/25 hover:brightness-[0.97] active:scale-[0.98]"
                        : "bg-surface-light text-text-dim cursor-not-allowed border border-border shadow-none"
                    )}
                  >
                    {uploading ? (
                      <span className="flex items-center gap-2">
                        <Loader2 size={13} className="animate-spin" />
                        {uploadStage || "Vectorizing..."}
                      </span>
                    ) : (
                      "Ingest Source"
                    )}
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
