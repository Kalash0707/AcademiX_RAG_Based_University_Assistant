import { useEffect } from 'react';
import {
  X, LayoutDashboard, FileText, Layers, Search as SearchIcon,
  MessageSquare, GitCompare, BarChart3, Plus, ChevronRight, LogOut
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { cn } from '../../utils/helpers';
import { useLanguage } from '../../context/LanguageContext';
import { useAppStore } from '../../store/useAppStore';
import { useAuth } from '../../context/AuthContext';
import Logo from './Logo';

interface MobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function MobileDrawer({ isOpen, onClose }: MobileDrawerProps) {
  const { t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { activeCollectionName, setUploadModalOpen } = useAppStore();

  const workspaceItems = [
    { icon: LayoutDashboard, label: t('dashboard'), path: "/dashboard", badge: undefined },
    { icon: FileText, label: t('library'), path: "/documents", badge: undefined },
    { icon: Layers, label: t('contextManagement'), path: "/collections", badge: undefined },
    { icon: SearchIcon, label: t('semanticRetrieval'), path: "/search", badge: undefined },
  ];

  const intelligenceItems = [
    { icon: MessageSquare, label: t('aiChat'), path: "/chat", badge: "RAG" },
    { icon: GitCompare, label: t('compare'), path: "/compare", badge: undefined },
    { icon: BarChart3, label: t('analytics'), path: "/analytics", badge: "Pro" },
  ];

  const handleLogout = () => {
    onClose();
    logout();
    navigate('/login');
  };

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Soft Plum Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-overlay backdrop-blur-sm z-[200] xl:hidden"
            onClick={onClose}
          />

          {/* Drawer */}
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 240 }}
            className="fixed left-0 top-0 bottom-0 w-80 bg-bg-sidebar border-r border-border z-[201] xl:hidden flex flex-col shadow-2xl select-none"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b border-border bg-bg-elevated/60">
              <Logo size="sm" showText={true} showBadge={true} badgeText="v4.2" />
              <button
                onClick={onClose}
                className="p-2 rounded-full bg-surface-light text-text-muted hover:text-accent hover:bg-surface-medium transition-all"
              >
                <X size={18} />
              </button>
            </div>

            {/* Active Context Banner */}
            <div className="px-4 pt-4 pb-2">
              <Link
                to="/collections"
                onClick={onClose}
                className="group flex items-center justify-between p-3 rounded-2xl border border-pastel-lavender/45 bg-bg-elevated hover:border-pastel-pink transition-all"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-pastel-lavender-soft border border-pastel-lavender/40 flex items-center justify-center text-pastel-lavender-ink shrink-0">
                    <Layers size={14} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-pastel-lavender-ink uppercase tracking-wider">Active Context</p>
                    <p className="text-xs font-semibold text-text-primary truncate">
                      {activeCollectionName || "General Research"}
                    </p>
                  </div>
                </div>
                <ChevronRight size={14} className="text-text-dim" />
              </Link>
            </div>

            {/* Links Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-6 custom-scrollbar">
              <div>
                <p className="text-[10px] font-bold text-text-dim uppercase tracking-[0.15em] mb-2 px-2">
                  Workspace
                </p>
                <div className="space-y-1">
                  {workspaceItems.map((item) => {
                    const active = location.pathname === item.path;
                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        onClick={onClose}
                        className={cn(
                          "flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-[13px] font-medium transition-all",
                          active
                            ? "bg-accent text-accent-foreground font-semibold shadow-sm shadow-accent/25"
                            : "text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <item.icon size={18} className={active ? "text-accent-foreground" : "text-text-muted"} />
                          <span>{item.label}</span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-[10px] font-bold text-text-dim uppercase tracking-[0.15em] mb-2 px-2 flex items-center justify-between">
                  <span>Intelligence Engine</span>
                  <span className="w-2 h-2 rounded-full bg-pastel-mint-ink" />
                </p>
                <div className="space-y-1">
                  {intelligenceItems.map((item) => {
                    const active = location.pathname === item.path;
                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        onClick={onClose}
                        className={cn(
                          "flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-[13px] font-medium transition-all",
                          active
                            ? "bg-accent text-accent-foreground font-semibold shadow-sm shadow-accent/25"
                            : "text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <item.icon size={18} className={active ? "text-accent-foreground" : "text-text-muted"} />
                          <span>{item.label}</span>
                        </div>
                        {item.badge && (
                          <span className={cn(
                            "px-2 py-0.5 text-[9px] font-mono font-bold rounded-full uppercase",
                            active ? "bg-white/25 text-accent-foreground" : "bg-pastel-lavender-soft text-pastel-lavender-ink border border-pastel-lavender/45"
                          )}>
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-border space-y-3 bg-bg-elevated/70">
              {user && (
                <div className="flex items-center justify-between px-1">
                  <div className="min-w-0 pr-2">
                    <p className="text-xs font-bold text-text-primary truncate">{user.fullName}</p>
                    <p className="text-[10px] text-text-dim truncate">{user.email}</p>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0 cursor-pointer"
                  >
                    <LogOut size={14} />
                    <span>Log Out</span>
                  </button>
                </div>
              )}

              <button
                onClick={() => { onClose(); setUploadModalOpen(true); }}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-gradient-to-r from-[#D66D92] to-[#BA8FD3] text-white rounded-full text-xs font-bold shadow-sm shadow-accent/25"
              >
                <Plus size={15} />
                <span>Ingest New Source</span>
              </button>

              <div className="flex items-center justify-between px-2 pt-1 text-[11px] text-text-dim">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-pastel-mint-ink" />
                  <span>RAG Engine Ready</span>
                </div>
                <span className="font-mono text-[10px]">v4.2 PRO</span>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
