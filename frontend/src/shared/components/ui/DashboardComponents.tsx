import React from 'react';
import { motion } from 'framer-motion';
import { LucideIcon, ArrowRight, TrendingUp } from 'lucide-react';
import { cn } from '../../../utils/helpers';

interface MetricCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon: LucideIcon;
  color: string;
  delay?: number;
  trend?: 'up' | 'down';
  trendValue?: string;
}

export function MetricCard({
  label,
  value,
  subtext,
  icon: Icon,
  color,
  delay = 0,
  trendValue
}: MetricCardProps) {
  const tone = color.includes('accent') || color.includes('pink')
    ? {
        iconBox: 'bg-pastel-pink-soft border-pastel-pink/40 text-pastel-pink-ink',
        tint: 'from-pastel-pink-soft/60 via-transparent to-transparent',
        stroke: 'var(--pastel-pink)',
      }
    : color.includes('blue') || color.includes('lavender')
    ? {
        iconBox: 'bg-pastel-lavender-soft border-pastel-lavender/45 text-pastel-lavender-ink',
        tint: 'from-pastel-lavender-soft/60 via-transparent to-transparent',
        stroke: 'var(--pastel-lavender)',
      }
    : color.includes('emerald') || color.includes('mint')
    ? {
        iconBox: 'bg-pastel-mint-soft border-pastel-mint/70 text-pastel-mint-ink',
        tint: 'from-pastel-mint-soft/60 via-transparent to-transparent',
        stroke: 'var(--pastel-mint-ink)',
      }
    : {
        iconBox: 'bg-pastel-peach-soft border-pastel-peach/80 text-pastel-peach-ink',
        tint: 'from-pastel-peach-soft/60 via-transparent to-transparent',
        stroke: 'var(--pastel-peach-ink)',
      };

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -3 }}
      className="bb-premium-card p-5 md:p-6 relative overflow-hidden group"
    >
      <div className={cn('absolute inset-0 bg-gradient-to-br opacity-50 pointer-events-none', tone.tint)} />
      <div className="flex items-start justify-between relative z-10 gap-2">
        <div className="space-y-4 min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className={cn(
              'w-11 h-11 rounded-2xl border flex items-center justify-center transition-transform duration-300 group-hover:scale-105',
              tone.iconBox
            )}>
              <Icon size={20} />
            </div>
            {trendValue && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-pastel-mint-ink bg-pastel-mint-soft border border-pastel-mint/70 px-2.5 py-0.5 rounded-full">
                <TrendingUp size={11} />
                {trendValue}
              </span>
            )}
          </div>
          <div>
            <h3 className="text-3xl font-extrabold text-text-primary tracking-tight leading-none">{value}</h3>
            <p className="text-[11px] font-bold text-text-muted mt-2 uppercase tracking-wider">{label}</p>
            {subtext && <p className="text-xs text-text-dim mt-1 font-medium truncate">{subtext}</p>}
          </div>
        </div>

        {/* Soft Sparkline Detail */}
        <div className="w-16 h-11 self-end opacity-40 group-hover:opacity-75 transition-opacity shrink-0">
          <svg viewBox="0 0 100 40" className="w-full h-full fill-none" style={{ color: tone.stroke }}>
            <path d="M0,32 Q20,28 40,20 T70,18 T100,8" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M0,32 Q20,28 40,20 T70,18 T100,8 V40 H0 Z" fill="currentColor" fillOpacity="0.14" />
          </svg>
        </div>
      </div>
    </motion.div>
  );
}

interface ActionCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  onClick: () => void;
  gradient: string;
  delay?: number;
}

export function ActionCard({ title, description, icon: Icon, onClick, gradient, delay = 0 }: ActionCardProps) {
  return (
    <motion.button
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.99 }}
      onClick={onClick}
      className="w-full text-left bb-premium-card p-5 flex items-center gap-4 group transition-all duration-200 cursor-pointer"
    >
      <div className={cn(
        'shrink-0 w-12 h-12 rounded-2xl flex items-center justify-center transition-transform duration-300 group-hover:scale-105',
        gradient
      )}>
        <Icon size={20} />
      </div>
      <div className="flex-1 min-w-0">
        <h4 className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors flex items-center justify-between tracking-tight">
          <span className="truncate">{title}</span>
          <ArrowRight size={15} className="text-accent opacity-0 -translate-x-1.5 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 shrink-0 ml-2" />
        </h4>
        <p className="text-xs text-text-secondary leading-relaxed mt-0.5 line-clamp-1">{description}</p>
      </div>
    </motion.button>
  );
}

interface FeatureCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  tag: string;
  delay?: number;
  children?: React.ReactNode;
}

export function FeatureCard({ title, description, icon: Icon, tag, delay = 0, children }: FeatureCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay }}
      whileHover={{ y: -3 }}
      className="bb-premium-card p-6 flex gap-6 overflow-hidden relative group"
    >
      <div className="flex-1 min-w-0 flex flex-col justify-between relative z-10">
        <div>
          <div className="w-11 h-11 rounded-2xl bg-pastel-pink-soft border border-pastel-pink/40 flex items-center justify-center text-pastel-pink-ink mb-5 group-hover:scale-105 transition-all">
            <Icon size={21} />
          </div>
          <h4 className="text-lg font-bold text-text-primary mb-2 tracking-tight">{title}</h4>
          <p className="text-xs text-text-secondary leading-relaxed mb-5">{description}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-semibold tracking-wide px-3 py-1 rounded-full bg-pastel-lavender-soft text-pastel-lavender-ink border border-pastel-lavender/40">
            {tag}
          </span>
          <ArrowRight size={14} className="text-accent opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
        </div>
      </div>

      <div className="w-36 h-full hidden md:flex items-center justify-center opacity-40 group-hover:opacity-70 transition-opacity">
        {children || (
          <div className="w-full h-full bg-pastel-pink-soft/50 rounded-2xl border border-border" />
        )}
      </div>
    </motion.div>
  );
}

interface InsightItemProps {
  title: string;
  description: string;
  icon: LucideIcon;
  color: string;
  delay?: number;
}

export function InsightItem({ title, description, icon: Icon, color, delay = 0 }: InsightItemProps) {
  return (
    <motion.div
      initial={{ opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay }}
      className="p-3.5 rounded-2xl bg-surface-subtle border border-border-subtle hover:bg-surface-light hover:border-border transition-all flex items-start gap-3.5 group"
    >
      <div className={cn('p-2 rounded-xl shrink-0 transition-transform group-hover:scale-105 bg-pastel-pink-soft border border-pastel-pink/35', color)}>
        <Icon size={16} />
      </div>
      <div className="space-y-0.5 min-w-0 flex-1">
        <h5 className="text-xs font-bold text-text-primary truncate">{title}</h5>
        <p className="text-[11px] text-text-muted leading-relaxed line-clamp-2">{description}</p>
      </div>
    </motion.div>
  );
}
