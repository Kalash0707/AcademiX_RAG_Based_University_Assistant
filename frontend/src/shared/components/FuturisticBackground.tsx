import React from 'react';

export const FuturisticBackground: React.FC = () => {
  return (
    <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
      {/* Subtle dotted stationery texture */}
      <div className="absolute inset-0 grid-bg-overlay opacity-45" />

      {/* Soft Pastel Watercolor Ambience */}
      <div
        className="absolute -top-24 -left-24 w-[420px] h-[420px] rounded-full blur-[110px] opacity-40 dark:opacity-20"
        style={{ background: 'radial-gradient(circle, var(--pastel-pink) 0%, transparent 72%)' }}
      />
      <div
        className="absolute top-1/3 -right-24 w-[460px] h-[460px] rounded-full blur-[120px] opacity-35 dark:opacity-20"
        style={{ background: 'radial-gradient(circle, var(--pastel-lavender) 0%, transparent 72%)' }}
      />
      <div
        className="absolute -bottom-24 left-1/3 w-[380px] h-[380px] rounded-full blur-[120px] opacity-30 dark:opacity-15"
        style={{ background: 'radial-gradient(circle, var(--pastel-peach) 0%, transparent 72%)' }}
      />
    </div>
  );
};
