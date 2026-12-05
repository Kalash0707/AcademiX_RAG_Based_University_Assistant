import {
  LayoutDashboard, FileText, Layers, Search as SearchIcon,
  MessageSquare, GitCompare, BarChart3, Sparkles, Plus,
  ShieldCheck, ChevronRight
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useLanguage } from "../../context/LanguageContext";
import { useAppStore } from "../../store/useAppStore";
import { cn } from "../../utils/helpers";
import Logo from "./Logo";

export default function AppSidebar() {
  const { t } = useLanguage();
  const location = useLocation();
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

  return (
    <aside className="hidden xl:flex w-[268px] shrink-0 h-full flex-col border-r border-border bg-bg-sidebar z-30 select-none">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-border/80">
        <Logo size="sm" showText={true} showBadge={true} badgeText="v4.2" />
        <Sparkles size={14} className="text-pastel-pink opacity-80" />
      </div>

      {/* Active Context Banner */}
      <div className="px-4 pt-5 pb-3">
        <Link
          to="/collections"
          className="group flex items-center justify-between p-3 rounded-2xl border border-pastel-lavender/45 bg-bg-elevated hover:border-pastel-pink hover:shadow-sm transition-all duration-200"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-pastel-lavender-soft border border-pastel-lavender/40 flex items-center justify-center text-pastel-lavender-ink shrink-0">
              <Layers size={15} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-pastel-lavender-ink uppercase tracking-wider">Active Context</p>
              <p className="text-xs font-semibold text-text-primary truncate mt-0.5">
                {activeCollectionName || "General Research"}
              </p>
            </div>
          </div>
          <ChevronRight size={15} className="text-text-dim group-hover:text-accent group-hover:translate-x-0.5 transition-all shrink-0" />
        </Link>
      </div>

      {/* Navigation Sections */}
      <div className="flex-1 px-3.5 py-2 space-y-6 overflow-y-auto custom-scrollbar">
        {/* Workspace Section */}
        <div>
          <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.15em] text-text-dim">
            Workspace
          </p>
          <div className="space-y-1">
            {workspaceItems.map((item) => {
              const active = location.pathname === item.path || location.pathname.startsWith(item.path + "/");
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={cn(
                    "flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-[13px] font-medium transition-all duration-200 relative group",
                    active
                      ? "bg-accent text-accent-foreground font-semibold shadow-sm shadow-accent/25"
                      : "text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <item.icon
                      size={18}
                      className={cn(
                        "shrink-0 transition-colors",
                        active ? "text-accent-foreground" : "text-text-muted group-hover:text-accent"
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className={cn(
                      "px-2 py-0.5 text-[9px] font-bold rounded-full uppercase tracking-wider",
                      active ? "bg-white/25 text-accent-foreground" : "bg-pastel-pink-soft text-pastel-pink-ink border border-pastel-pink/40"
                    )}>
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>

        {/* Intelligence Engine Section */}
        <div>
          <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.15em] text-text-dim flex items-center justify-between">
            <span>Intelligence</span>
            <span className="w-2 h-2 rounded-full bg-pastel-mint-ink/80" />
          </p>
          <div className="space-y-1">
            {intelligenceItems.map((item) => {
              const active = location.pathname === item.path || location.pathname.startsWith(item.path + "/");
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={cn(
                    "flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-[13px] font-medium transition-all duration-200 relative group",
                    active
                      ? "bg-accent text-accent-foreground font-semibold shadow-sm shadow-accent/25"
                      : "text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <item.icon
                      size={18}
                      className={cn(
                        "shrink-0 transition-colors",
                        active ? "text-accent-foreground" : "text-text-muted group-hover:text-accent"
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className={cn(
                      "px-2 py-0.5 text-[9px] font-bold rounded-full uppercase tracking-wider font-mono",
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

      {/* Quick Action & System Footer */}
      <div className="p-4 border-t border-border/80 space-y-3">
        <button
          onClick={() => setUploadModalOpen(true)}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-gradient-to-r from-[#D66D92] to-[#BA8FD3] hover:brightness-[0.97] text-white rounded-full text-xs font-bold tracking-wide transition-all shadow-sm shadow-accent/25 active:scale-[0.98] cursor-pointer"
        >
          <Plus size={16} />
          <span>Ingest Source</span>
        </button>

        <div className="p-3 rounded-2xl border border-border bg-bg-elevated flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-xl bg-pastel-mint-soft border border-pastel-mint/70 flex items-center justify-center text-pastel-mint-ink shrink-0">
              <ShieldCheck size={14} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-text-primary truncate">RAG Engine Online</p>
              <p className="text-[10px] text-text-dim font-mono truncate">MiniLM-L6 • ChromaDB</p>
            </div>
          </div>
          <span className="w-2 h-2 rounded-full bg-pastel-mint-ink shrink-0" />
        </div>
      </div>
    </aside>
  );
}
