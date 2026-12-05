import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../utils/helpers';

interface FuturisticCardProps {
  children: React.ReactNode;
  className?: string;
  glowColor?: string;
  delay?: number;
}

export const FuturisticCard: React.FC<FuturisticCardProps> = ({ 
  children, 
  className, 
  glowColor = "var(--color-accent-glow)",
  delay = 0 
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.7, delay, ease: [0.16, 1, 0.3, 1] }}
      className={cn("bb-premium-card group", className)}
    >
      {/* Light Sweep Effect on Hover */}
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none overflow-hidden">
        <motion.div 
          className="absolute inset-0 bg-gradient-to-r from-transparent via-accent/10 to-transparent -skew-x-12 translate-x-[-100%]"
          whileHover={{ translateX: '200%' }}
          transition={{ duration: 1.2, ease: "easeInOut" }}
        />
      </div>

      <div className="relative z-10">
        {children}
      </div>
    </motion.div>
  );
};

export const NeonBadge: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className }) => (
  <span className={cn(
    "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider border border-accent/25 text-accent bg-accent/10 shadow-[0_0_15px_var(--color-accent-glow)] backdrop-blur-md",
    className
  )}>
    {children}
  </span>
);

export const SectionDivider: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn("relative w-full h-px bg-gradient-to-r from-transparent via-accent/25 to-transparent my-20", className)}>
    <motion.div 
      animate={{ 
        left: ['0%', '100%'],
        opacity: [0, 1, 0]
      }}
      transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
      className="absolute top-1/2 -translate-y-1/2 w-20 h-[2px] bg-accent blur-[1px]" 
    />
    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-accent shadow-[0_0_12px_var(--accent)]" />
  </div>
);

export const HolographicPanel: React.FC<{ children: React.ReactNode; title?: string; className?: string }> = ({ children, title, className }) => (
  <div className={cn("hud-glass rounded-2xl p-6 md:p-8 relative overflow-hidden border border-border shadow-2xl bg-bg-elevated/85", className)}>
    {/* Background Pattern */}
    <div className="absolute inset-0 grid-bg-overlay opacity-5 pointer-events-none" />
    
    {title && (
      <div className="mb-6 flex items-center justify-between relative z-10 border-b border-border pb-3">
        <h3 className="text-xs font-mono font-bold text-accent uppercase tracking-[0.25em]">{title}</h3>
        <div className="flex gap-1.5">
          <div className="w-2 h-2 rounded-full bg-accent/60 animate-pulse" />
          <div className="w-2 h-2 rounded-full bg-accent/25" />
        </div>
      </div>
    )}
    
    <div className="relative z-10">
      {children}
    </div>
  </div>
);

export const FuturisticHeading: React.FC<{ children: React.ReactNode; subtitle?: string; align?: 'left' | 'center' }> = ({ children, subtitle, align = 'center' }) => (
  <div className={cn("mb-16", align === 'center' ? 'text-center' : 'text-left')}>
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
    >
      {subtitle && <NeonBadge className="mb-4">{subtitle}</NeonBadge>}
      <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight text-text-primary mb-6 leading-tight">
        {children}
      </h2>
      <div className={cn("h-1 bg-gradient-to-r from-accent to-transparent rounded-full", align === 'center' ? 'w-20 mx-auto' : 'w-24')} />
    </motion.div>
  </div>
);

