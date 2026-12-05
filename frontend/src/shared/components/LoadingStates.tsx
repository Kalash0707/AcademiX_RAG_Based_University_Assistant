import React from 'react';
import { cn } from '../../utils/helpers';

interface SkeletonProps {
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({ className }) => {
  return (
    <div className={cn("animate-pulse bg-surface-medium/70 rounded-xl", className)} />
  );
};

export const CardSkeleton: React.FC = () => (
  <div className="bg-bg-elevated p-6 rounded-2xl border border-border shadow-sm space-y-4">
    <div className="flex items-center justify-between">
      <Skeleton className="w-11 h-11 rounded-2xl" />
      <Skeleton className="w-14 h-5 rounded-full" />
    </div>
    <Skeleton className="w-3/4 h-4" />
    <Skeleton className="w-1/2 h-3.5" />
    <div className="pt-3 border-t border-border-subtle flex items-center justify-between">
      <Skeleton className="w-20 h-3" />
      <Skeleton className="w-16 h-5 rounded-full" />
    </div>
  </div>
);

export const TableRowSkeleton: React.FC = () => (
  <tr className="animate-pulse">
    <td className="px-6 py-4">
      <div className="flex items-center gap-3">
        <Skeleton className="w-10 h-10 rounded-xl" />
        <Skeleton className="w-48 h-4" />
      </div>
    </td>
    <td className="px-6 py-4"><Skeleton className="w-32 h-4" /></td>
    <td className="px-6 py-4"><Skeleton className="w-12 h-4" /></td>
    <td className="px-6 py-4"><Skeleton className="w-24 h-4" /></td>
    <td className="px-6 py-4"><Skeleton className="w-20 h-6 rounded-full" /></td>
    <td className="px-6 py-4 text-right"><Skeleton className="w-8 h-8 rounded-xl ml-auto" /></td>
  </tr>
);

export const Loader: React.FC<{ size?: number; className?: string }> = ({ size = 24, className }) => (
  <div className={cn("flex items-center justify-center", className)}>
    <div
      className="animate-spin rounded-full border-2 border-accent border-t-transparent"
      style={{ width: size, height: size }}
    />
  </div>
);
