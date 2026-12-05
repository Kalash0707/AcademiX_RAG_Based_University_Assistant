import React from 'react';
import { cn } from '../../../utils/helpers';

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          'flex h-11 w-full rounded-2xl border border-border bg-bg-elevated px-4 py-2.5 text-sm text-text-primary placeholder:text-text-dim ring-offset-background transition-all duration-200 file:border-0 file:bg-transparent file:text-sm file:font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pastel-pink/50 focus-visible:border-accent disabled:cursor-not-allowed disabled:opacity-50 shadow-xs',
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = 'Input';

export { Input };
