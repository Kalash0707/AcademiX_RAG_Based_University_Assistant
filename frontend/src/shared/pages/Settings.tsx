import {
  Globe,
  Moon,
  ChevronRight,
  CheckCircle2,
  Sliders,
  Sparkles,
  ShieldCheck
} from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '../../utils/helpers';
import { useLanguage } from '../../context/LanguageContext';
import { useAppStore, AppLanguage, normalizeAppLanguage } from '../../store/useAppStore';
import { authService } from '../../services/authService';
import { toast } from 'sonner';

export default function SettingsPage() {
  const {
    darkMode, toggleDarkMode,
    language, setLanguage,
    compactMode, toggleCompactMode,
    autoNeuralSync, toggleAutoNeuralSync
  } = useAppStore();

  const { t } = useLanguage();

  const handleLanguageChange = async (next: string) => {
    const normalized: AppLanguage = normalizeAppLanguage(next);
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

  const ToggleSwitch = ({ on, onToggle }: { on: boolean; onToggle: () => void }) => (
    <button
      onClick={onToggle}
      className={cn(
        'w-11 h-6 rounded-full relative transition-all focus:outline-none p-0.5 cursor-pointer',
        on ? 'bg-accent' : 'bg-surface-medium border border-border'
      )}
    >
      <div
        className={cn(
          'w-5 h-5 bg-white rounded-full shadow-sm transition-all duration-200',
          on ? 'translate-x-5' : 'translate-x-0'
        )}
      />
    </button>
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6 px-4 py-8">
      <div>
        <div className="flex items-center gap-2 mb-1.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-pastel-pink-soft border border-pastel-pink/45 text-pastel-pink-ink text-[11px] font-semibold tracking-wide">
            <Sparkles size={11} />
            Preferences & Configuration
          </span>
        </div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-text-primary tracking-tight">{t('settings')}</h1>
        <p className="text-xs md:text-sm text-text-secondary mt-0.5">{t('appPreferences')}</p>
      </div>

      <div className="grid md:grid-cols-4 gap-6">
        {/* Sidebar Tabs */}
        <div className="space-y-1.5">
          <div className="w-full flex items-center gap-2.5 px-4 py-2.5 rounded-2xl text-xs font-bold bg-pastel-pink-soft text-pastel-pink-ink border border-pastel-pink/45">
            <Sliders size={16} />
            <span>General</span>
          </div>
          <div className="w-full flex items-center gap-2.5 px-4 py-2.5 rounded-2xl text-xs font-semibold text-text-muted hover:text-text-primary hover:bg-bg-elevated transition-all cursor-pointer">
            <ShieldCheck size={16} />
            <span>Privacy & Storage</span>
          </div>
        </div>

        {/* Content Area */}
        <div className="md:col-span-3 space-y-4">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="bb-premium-card p-6 space-y-4"
          >
            <div className="space-y-3">
              {/* Dark Mode */}
              <div className="flex items-center justify-between p-4 bg-surface-subtle rounded-2xl border border-border">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-pastel-lavender-soft border border-pastel-lavender/45 flex items-center justify-center text-pastel-lavender-ink">
                    <Moon size={18} />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-text-primary">{t('darkMode')}</p>
                    <p className="text-[11px] text-text-dim">{t('darkModeDesc')}</p>
                  </div>
                </div>
                <ToggleSwitch on={darkMode} onToggle={toggleDarkMode} />
              </div>

              {/* Compact Mode */}
              <div className="flex items-center justify-between p-4 bg-surface-subtle rounded-2xl border border-border">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-pastel-mint-soft border border-pastel-mint/70 flex items-center justify-center text-pastel-mint-ink">
                    <ChevronRight size={18} />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-text-primary">{t('compactView')}</p>
                    <p className="text-[11px] text-text-dim">{t('compactViewDesc')}</p>
                  </div>
                </div>
                <ToggleSwitch on={compactMode} onToggle={toggleCompactMode} />
              </div>

              {/* Auto Sync */}
              <div className="flex items-center justify-between p-4 bg-surface-subtle rounded-2xl border border-border">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-pastel-pink-soft border border-pastel-pink/45 flex items-center justify-center text-pastel-pink-ink">
                    <CheckCircle2 size={18} />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-text-primary">{t('autoAnalyze')}</p>
                    <p className="text-[11px] text-text-dim">{t('autoAnalyzeDesc')}</p>
                  </div>
                </div>
                <ToggleSwitch on={autoNeuralSync} onToggle={toggleAutoNeuralSync} />
              </div>

              {/* Language Selector */}
              <div className="flex items-center justify-between p-4 bg-surface-subtle rounded-2xl border border-border">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-pastel-peach-soft border border-pastel-peach/80 flex items-center justify-center text-pastel-peach-ink">
                    <Globe size={18} />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-text-primary">{t('language')}</p>
                    <p className="text-[11px] text-text-dim">{t('languageDesc')}</p>
                  </div>
                </div>
                <select
                  value={language}
                  onChange={(e) => handleLanguageChange(e.target.value)}
                  className="bg-bg-elevated border border-border text-text-primary rounded-full px-3.5 py-2 text-xs font-semibold outline-none focus:ring-2 focus:ring-pastel-pink/50 transition-all cursor-pointer"
                >
                  <option value="English (US)">English (US)</option>
                  <option value="Spanish">Spanish (Español)</option>
                  <option value="French">French (Français)</option>
                  <option value="German">German (Deutsch)</option>
                  <option value="Hindi">Hindi (हिंदी)</option>
                </select>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
