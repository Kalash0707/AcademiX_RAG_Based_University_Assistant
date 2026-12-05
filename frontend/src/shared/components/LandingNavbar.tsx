import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, ArrowRight, Shield, Zap, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../../utils/helpers';
import Logo, { LOGO_URL } from './Logo';

const NAV_LINKS = [
  { label: 'System & Legal', href: '/system', type: 'route' },
  { label: 'Documentation', href: '/documentation/api-reference', type: 'route' },
  { label: 'Support', href: '/support', type: 'route' },
] as const;

export default function LandingNavbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  const NavLink = ({
    link,
    mobile = false,
  }: {
    link: (typeof NAV_LINKS)[number];
    mobile?: boolean;
  }) => {
    const active = location.pathname === link.href;

    const base = mobile
      ? 'flex items-center gap-3 w-full px-5 py-3.5 rounded-xl text-sm font-semibold transition-all duration-200'
      : 'relative group px-4 py-2 text-[13px] font-semibold transition-all duration-200 rounded-xl';

    const colors = active
      ? mobile
        ? 'bg-accent/15 text-accent border border-accent/25'
        : 'text-accent'
      : mobile
        ? 'text-text-secondary hover:bg-surface-light hover:text-text-primary'
        : 'text-text-secondary hover:text-accent';

    return (
      <Link to={link.href} className={cn(base, colors)}>
        {link.label}
        {!mobile && active && (
          <motion.div
            layoutId="nav-active-glow"
            className="absolute inset-0 bg-accent/10 border border-accent/20 rounded-xl -z-10 shadow-sm"
          />
        )}
      </Link>
    );
  };

  return (
    <>
      <motion.header
        initial={{ y: -60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className={cn(
          "fixed top-0 left-0 right-0 z-[100] transition-all duration-300 px-4 md:px-6",
          scrolled ? "pt-3" : "pt-6"
        )}
      >
        <div className={cn(
          "max-w-7xl mx-auto rounded-2xl transition-all duration-300 relative overflow-hidden border",
          scrolled
            ? "bg-bg-elevated/85 backdrop-blur-2xl border-border shadow-xl py-2.5 px-6"
            : "bg-bg-elevated/40 backdrop-blur-lg border-border/60 py-3.5 px-6"
        )}>
          <div className="flex items-center justify-between">
            {/* Logo */}
            <Link to="/dashboard">
              <Logo size="sm" showText={true} showBadge={true} badgeText="Open Access" />
            </Link>

            {/* Desktop Nav */}
            <nav className="hidden lg:flex items-center gap-1">
              {NAV_LINKS.map((link) => (
                <NavLink key={link.href} link={link} />
              ))}
            </nav>

            {/* Actions */}
            <div className="flex items-center gap-4">
              <button
                onClick={() => setMobileOpen(!mobileOpen)}
                className="lg:hidden p-2.5 rounded-xl bg-surface-light border border-border text-text-primary hover:bg-surface-hover transition-all"
              >
                {mobileOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Menu */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="absolute top-full left-4 right-4 mt-3 bg-bg-elevated/95 backdrop-blur-2xl border border-border rounded-2xl p-6 shadow-2xl lg:hidden z-50 space-y-4"
            >
              <div className="space-y-1">
                {NAV_LINKS.map((link) => (
                  <NavLink key={link.href} link={link} mobile />
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.header>

      {/* Spacer */}
      <div className="h-20" />
    </>
  );
}
