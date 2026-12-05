import {
  Search, Sun, Command, Settings, Moon, Menu,
  LogOut, ChevronDown, FileText, Loader2,
  Layers, ArrowRight
} from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { useAppStore } from "../../store/useAppStore";
import { useLanguage } from "../../context/LanguageContext";
import { useNavigate } from "react-router-dom";
import { cn } from "../../utils/helpers";
import Logo, { LOGO_URL } from "./Logo";
import { searchService } from "../services/api/searchService";
import { SearchResult } from "../../types/api";
import { toast } from "sonner";
import { useAuth } from "../../context/AuthContext";

export default function DashboardNavbar() {
  const { user, logout } = useAuth();
  const { setSettingsOpen, setMobileDrawerOpen, darkMode, toggleDarkMode, resetStore } = useAppStore();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
        setSearchOpen(true);
      }
      if (e.key === "Escape") {
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const runSearch = async (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      setResults([]);
      setSearchError(null);
      return;
    }
    setIsSearching(true);
    setSearchError(null);
    try {
      const data = await searchService.search(trimmed, undefined, 1, 6);
      setResults(data);
      setSearchOpen(true);
    } catch {
      setResults([]);
      setSearchError("Search failed. Please try again.");
      setSearchOpen(true);
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    const handle = window.setTimeout(() => {
      if (query.trim()) {
        runSearch(query);
      } else {
        setResults([]);
        setSearchError(null);
      }
    }, 350);
    return () => window.clearTimeout(handle);
  }, [query]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    await runSearch(trimmed);
    navigate(`/search?q=${encodeURIComponent(trimmed)}`);
    setSearchOpen(false);
  };

  const handleLogout = () => {
    try {
      resetStore();
      logout();
      sessionStorage.removeItem('scholarai_session_id');
      localStorage.removeItem('scholarai_session_id');
      toast.success("Successfully logged out.");
      navigate("/login");
    } catch (error) {
      console.error("Logout failed:", error);
      resetStore();
      logout();
      sessionStorage.removeItem('scholarai_session_id');
      localStorage.removeItem('scholarai_session_id');
      navigate("/login");
    }
  };

  return (
    <nav className="h-16 border-b border-border bg-bg-elevated/90 backdrop-blur-md z-40 flex items-center justify-between px-4 lg:px-7 shrink-0 select-none">
      {/* Mobile Menu & Logo */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={() => setMobileDrawerOpen(true)}
          className="xl:hidden p-2 rounded-xl text-text-muted hover:text-accent hover:bg-surface-light transition-all cursor-pointer"
        >
          <Menu size={20} />
        </button>
        <Logo size="sm" showText={true} showBadge={true} badgeText="v4.2" onClick={() => navigate('/dashboard')} className="cursor-pointer xl:hidden" />
      </div>

      {/* Center / Search & Quick Actions */}
      <div className="flex items-center gap-3">
        {/* Global Command Search Box */}
        <div className="relative hidden md:block w-[min(430px,38vw)]" ref={searchBoxRef}>
          <form onSubmit={handleSearchSubmit}>
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-dim" />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setSearchOpen(true); }}
              onFocus={() => setSearchOpen(true)}
              placeholder={t('searchPlaceholder')}
              className="w-full border border-border bg-bg-primary/80 focus:bg-bg-elevated rounded-full py-2 pl-10 pr-14 text-[13px] text-text-primary placeholder:text-text-dim focus:outline-none focus:ring-2 focus:ring-pastel-pink/50 focus:border-accent transition-all duration-200"
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 px-2 py-0.5 rounded-full border border-border bg-bg-elevated">
              {isSearching ? (
                <Loader2 size={11} className="animate-spin text-accent" />
              ) : (
                <>
                  <Command size={10} className="text-text-dim" />
                  <span className="text-[10px] font-mono font-semibold text-text-dim">K</span>
                </>
              )}
            </div>
          </form>

          {/* Quick Search Autocomplete Results Dropdown */}
          <AnimatePresence>
            {searchOpen && query.trim() && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.99 }}
                transition={{ duration: 0.15 }}
                className="absolute top-full left-0 right-0 mt-2 rounded-2xl border border-border bg-bg-elevated shadow-[var(--shadow-hover)] overflow-hidden z-[120]"
              >
                {isSearching && results.length === 0 && !searchError ? (
                  <div className="px-4 py-8 text-center text-sm text-text-muted flex items-center justify-center gap-2">
                    <Loader2 size={16} className="animate-spin text-accent" />
                    <span>Searching research library…</span>
                  </div>
                ) : searchError ? (
                  <div className="px-4 py-6 text-center text-sm text-rose-500 font-medium">{searchError}</div>
                ) : results.length === 0 ? (
                  <div className="px-4 py-8 text-center text-sm text-text-muted">
                    No matching passages found. Try another concept.
                  </div>
                ) : (
                  <div className="max-h-80 overflow-y-auto py-1.5 custom-scrollbar">
                    {results.map((result, i) => (
                      <button
                        key={`${result.documentId}-${result.chunkIndex}-${i}`}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          navigate(`/documents?highlight=${result.documentId}`);
                        }}
                        className="w-full text-left px-4 py-3 hover:bg-surface-light transition-colors border-b border-border-subtle last:border-0 group"
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <FileText size={13} className="text-accent shrink-0" />
                          <p className="text-[13px] font-semibold text-text-primary truncate group-hover:text-accent transition-colors">{result.title}</p>
                          <span className="ml-auto text-[10px] font-mono font-semibold text-pastel-pink-ink px-2 py-0.5 rounded-full bg-pastel-pink-soft border border-pastel-pink/35 shrink-0">
                            {Math.round((result.relevanceScore || 0) * 100)}% match
                          </span>
                        </div>
                        <p className="text-[12px] text-text-muted line-clamp-2 leading-relaxed">
                          {result.snippet || result.fullText}
                        </p>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        navigate(`/search?q=${encodeURIComponent(query.trim())}`);
                        setSearchOpen(false);
                      }}
                      className="w-full px-4 py-2.5 text-[12px] font-bold text-accent hover:bg-surface-light transition-colors flex items-center justify-center gap-1.5"
                    >
                      <span>Open full semantic search results</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Action Buttons & Theme Toggle */}
        <div className="flex items-center gap-1.5 border-x border-border px-2.5 h-8">
          <button
            onClick={toggleDarkMode}
            className="p-2 rounded-full text-text-muted hover:text-accent hover:bg-surface-light transition-all duration-200 cursor-pointer"
            title={darkMode ? "Switch to Pastel Light Mode" : "Switch to Plum Dark Mode"}
          >
            {darkMode ? <Sun size={17} className="text-pastel-peach" /> : <Moon size={17} className="text-pastel-lavender-ink" />}
          </button>
          <button
            onClick={() => setSettingsOpen(true)}
            className="p-2 rounded-full text-text-muted hover:text-accent hover:bg-surface-light transition-all duration-200 cursor-pointer"
            title={t('settings')}
          >
            <Settings size={17} />
          </button>
        </div>

        {/* User Profile Popover */}
        <div className="flex items-center relative" ref={dropdownRef}>
          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className={cn(
              "flex items-center gap-2 p-1 pr-3 rounded-full border border-transparent transition-all duration-200 cursor-pointer",
              dropdownOpen ? "bg-surface-light border-border" : "hover:bg-surface-light hover:border-border"
            )}
          >
            <div className="w-8 h-8 rounded-full bg-pastel-pink-soft border border-pastel-pink/50 flex items-center justify-center overflow-hidden shadow-xs">
              <img src={LOGO_URL} alt="Profile" className="w-full h-full object-cover" />
            </div>
            <span className="hidden sm:block text-xs font-semibold text-text-primary truncate max-w-[120px]">
              {user?.fullName || "Researcher"}
            </span>
            <ChevronDown size={13} className={cn("text-text-dim transition-transform duration-200", dropdownOpen && "rotate-180")} />
          </button>

          <AnimatePresence>
            {dropdownOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.98 }}
                transition={{ duration: 0.15 }}
                className="absolute top-full right-0 mt-2 w-60 bg-bg-elevated rounded-2xl overflow-hidden shadow-[var(--shadow-hover)] z-[100] p-2 border border-border"
              >
                <div className="px-3.5 py-3 mb-1.5 rounded-xl bg-surface-subtle border border-border-subtle">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-[10px] font-bold text-pastel-pink-ink uppercase tracking-wider font-mono">Workspace Pro</p>
                    <span className="w-2 h-2 rounded-full bg-pastel-mint-ink" />
                  </div>
                  <p className="text-sm font-bold text-text-primary truncate">{user?.fullName || "AcademiX Researcher"}</p>
                  <p className="text-[11px] text-text-dim truncate mt-0.5">{user?.email || "researcher@local.ai"}</p>
                </div>

                <button
                  onClick={() => { setDropdownOpen(false); navigate("/collections"); }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium text-text-secondary hover:text-text-primary hover:bg-surface-light transition-all cursor-pointer"
                >
                  <Layers size={15} className="text-pastel-lavender-ink" />
                  Manage Contexts
                </button>

                <button
                  onClick={() => { setDropdownOpen(false); setSettingsOpen(true); }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium text-text-secondary hover:text-text-primary hover:bg-surface-light transition-all cursor-pointer"
                >
                  <Settings size={15} className="text-text-muted" />
                  System Settings
                </button>

                <div className="my-1.5 border-t border-border-subtle" />

                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-all cursor-pointer"
                >
                  <LogOut size={15} />
                  Log Out
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </nav>
  );
}
