import React from 'react';
import { cn } from '../../../utils/helpers';
import { cva, type VariantProps } from 'class-variance-authority';

const buttonVariants = cva(
  'inline-flex items-center justify-center rounded-full text-sm font-semibold ring-offset-background transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] select-none cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-accent hover:bg-accent-hover text-accent-foreground shadow-sm shadow-accent/25 hover:shadow-md hover:shadow-accent/30',
        destructive: 'bg-destructive/90 text-white hover:bg-destructive shadow-sm shadow-destructive/20',
        outline: 'border border-border bg-bg-elevated text-text-primary hover:bg-surface-light hover:border-pastel-pink',
        secondary: 'bg-pastel-pink-soft text-pastel-pink-ink hover:bg-surface-medium border border-pastel-pink/30',
        ghost: 'text-text-secondary hover:text-text-primary hover:bg-surface-light',
        gradient: 'bg-gradient-to-r from-[#D66D92] to-[#B68FD4] text-white shadow-sm shadow-accent/25 hover:brightness-[0.97] hover:shadow-md',
        link: 'text-accent underline-offset-4 hover:underline p-0 h-auto rounded-none',
      },
      size: {
        default: 'h-10 px-5 py-2',
        sm: 'h-8 px-3.5 text-xs',
        lg: 'h-12 px-7 text-base',
        icon: 'h-10 w-10 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { Button, buttonVariants };
