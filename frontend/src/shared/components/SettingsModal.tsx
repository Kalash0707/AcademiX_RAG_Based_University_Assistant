import { X, Moon, Globe, Monitor, Zap, LayoutTemplate, ShieldCheck, Cpu } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useAppStore, normalizeAppLanguage, AppLanguage } from "../../store/useAppStore";
import { useLanguage } from "../../context/LanguageContext";
import { authService } from "../../services/authService";
import { toast } from "sonner";
import { cn } from "../../utils/helpers";

export default function SettingsModal() {
  const { 
    settingsOpen, 
    setSettingsOpen, 
    toggleDarkMode, 
    darkMode,
    compactMode,
    toggleCompactMode,
    autoNeuralSync,
    toggleAutoNeuralSync
  } = useAppStore();
  
  const { language, setLanguage, t } = useLanguage();

  const handleLanguageChange = async (lang: string) => {
    const normalized: AppLanguage = normalizeAppLanguage(lang);
    setLanguage(normalized);
    const token = localStorage.getItem('scholarai_auth_token');
    if (token) {
      try {
        await authService.updatePreferences(normalized);
      } catch (err: any) {
        toast.error(err?.response?.data?.detail || 'Failed to save language preference');
      }
    } else {
      localStorage.setItem('scholarai_guest_language', normalized);
    }
  };

  const Toggle = ({ on, onToggle, disabled }: { on: boolean; onToggle: () => void; disabled?: boolean }) => (
    <button 
      onClick={onToggle} 
      disabled={disabled}
      type="button"
      className={cn(
        "w-11 h-6 rounded-full relative transition-all duration-200 focus:outline-none p-0.5 cursor-pointer", 
        on ? "bg-accent shadow-sm shadow-accent/30" : "bg-surface-medium border border-border",
        disabled && "opacity-40 cursor-not-allowed"
      )}
    >
      <div className={cn(
        "w-5 h-5 bg-white rounded-full shadow-md transition-all duration-200", 
        on ? "translate-x-5" : "translate-x-0"
      )} />
    </button>
  );

  return (
    <AnimatePresence>
      {settingsOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }} 
            onClick={() => setSettingsOpen(false)} 
            className="fixed inset-0 bg-overlay backdrop-blur-md" 
          />
          <motion.div 
            initial={{ opacity: 0, scale: 0.96, y: 16 }} 
            animate={{ opacity: 1, scale: 1, y: 0 }} 
            exit={{ opacity: 0, scale: 0.96, y: 16 }} 
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative bg-bg-elevated border border-border rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh] z-10"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-border bg-gradient-to-r from-pastel-pink-soft/55 via-bg-elevated to-pastel-lavender-soft/55">
              <div>
                 <div className="flex items-center gap-2 mb-1.5">
                   <span className="px-2.5 py-0.5 rounded-full bg-bg-elevated border border-pastel-pink/45 text-pastel-pink-ink text-[10px] font-bold uppercase tracking-wider">
                     Configuration
                   </span>
                 </div>
                 <h2 className="text-xl font-extrabold text-text-primary tracking-tight">System Preferences</h2>
                 <p className="text-xs text-text-muted mt-0.5">Customize your research environment & AI pipeline</p>
              </div>
              <button 
                onClick={() => setSettingsOpen(false)} 
                className="p-2 rounded-full bg-bg-elevated border border-border text-text-muted hover:text-accent hover:border-pastel-pink transition-all cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
              
              {/* Visual Section */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-text-dim uppercase tracking-wider px-1">Visual Interface</h3>
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between p-3.5 bg-surface-subtle border border-border rounded-2xl hover:bg-surface-light transition-all">
                    <div className="flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-xl bg-pastel-lavender-soft flex items-center justify-center text-pastel-lavender-ink border border-pastel-lavender/45">
                        <Moon size={17} />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-text-primary">Plum Dark Mode</p>
                        <p className="text-[11px] text-text-dim">Switch between soft blush & deep muted plum</p>
                      </div>
                    </div>
                    <Toggle on={darkMode} onToggle={toggleDarkMode} />
                  </div>

                  <div className="flex items-center justify-between p-3.5 bg-surface-subtle border border-border rounded-2xl hover:bg-surface-light transition-all">
                    <div className="flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-xl bg-pastel-mint-soft flex items-center justify-center text-pastel-mint-ink border border-pastel-mint/70">
                        <LayoutTemplate size={17} />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-text-primary">Compact Density</p>
                        <p className="text-[11px] text-text-dim">Increase information density across widgets</p>
                      </div>
                    </div>
                    <Toggle on={compactMode} onToggle={toggleCompactMode} />
                  </div>
                </div>
              </div>

              {/* AI & Logic Section */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-text-dim uppercase tracking-wider px-1">AI & Vector Pipeline</h3>
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between p-3.5 bg-surface-subtle border border-border rounded-2xl hover:bg-surface-light transition-all">
                    <div className="flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-xl bg-pastel-pink-soft flex items-center justify-center text-pastel-pink-ink border border-pastel-pink/45">
                        <Zap size={17} />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-text-primary">Auto-Vectorize on Ingestion</p>
                        <p className="text-[11px] text-text-dim">Automatically generate embeddings upon upload</p>
                      </div>
                    </div>
                    <Toggle on={autoNeuralSync} onToggle={toggleAutoNeuralSync} />
                  </div>

                  <div className="flex items-center justify-between p-3.5 bg-surface-subtle border border-border rounded-2xl opacity-70">
                    <div className="flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-xl bg-pastel-peach-soft flex items-center justify-center text-pastel-peach-ink border border-pastel-peach/80">
                        <ShieldCheck size={17} />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-text-primary">Local Storage Encryption</p>
                        <p className="text-[11px] text-text-dim">Encrypt all IndexedDB chunk caches (Enterprise)</p>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono font-bold text-pastel-peach-ink bg-pastel-peach-soft px-2.5 py-0.5 rounded-full border border-pastel-peach/80 uppercase">
                      Enterprise
                    </span>
                  </div>
                </div>
              </div>

              {/* Language Selection */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-text-dim uppercase tracking-wider px-1">Localization</h3>
                <div className="flex items-center justify-between p-3.5 bg-surface-subtle border border-border rounded-2xl">
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-pastel-lavender-soft flex items-center justify-center text-pastel-lavender-ink border border-pastel-lavender/45">
                      <Globe size={17} />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-text-primary">Interface Language</p>
                      <p className="text-[11px] text-text-dim">Multi-language UI & AI output</p>
                    </div>
                  </div>
                  <select 
                    value={language} 
                    onChange={(e) => handleLanguageChange(e.target.value)} 
                    className="bg-bg-elevated border border-border text-text-primary rounded-full px-3.5 py-2 text-xs font-semibold outline-none focus:ring-2 focus:ring-pastel-pink/50 focus:border-accent transition-all cursor-pointer"
                  >
                    <option value="English (US)">English (US)</option>
                    <option value="Spanish">Spanish (Español)</option>
                    <option value="French">French (Français)</option>
                    <option value="German">German (Deutsch)</option>
                    <option value="Hindi">Hindi (हिंदी)</option>
                  </select>
                </div>
              </div>
            </div>
            
            {/* Footer */}
            <div className="px-6 py-4 border-t border-border bg-surface-subtle flex items-center justify-between">
              <div className="flex items-center gap-2 text-text-dim text-xs">
                 <Cpu size={14} className="text-accent" />
                 <span className="font-mono text-[11px]">AcademiX v4.2 PRO</span>
              </div>
              <p className="text-[11px] text-text-dim">
                Settings persist automatically
              </p>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}


