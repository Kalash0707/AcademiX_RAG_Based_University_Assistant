import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../../utils/helpers';

const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-all duration-200 focus:outline-none select-none',
  {
    variants: {
      variant: {
        default: 'border-pastel-pink/40 bg-pastel-pink-soft text-pastel-pink-ink',
        secondary: 'border-pastel-lavender/40 bg-pastel-lavender-soft text-pastel-lavender-ink',
        success: 'border-pastel-mint/70 bg-pastel-mint-soft text-pastel-mint-ink',
        warning: 'border-pastel-peach/80 bg-pastel-peach-soft text-pastel-peach-ink',
        destructive: 'border-rose-300/60 bg-rose-50 text-rose-700 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-300',
        outline: 'border-border text-text-primary bg-transparent',
        pill: 'rounded-full px-3 py-1 text-[11px] font-semibold tracking-wide bg-pastel-pink-soft text-pastel-pink-ink border border-pastel-pink/40',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
