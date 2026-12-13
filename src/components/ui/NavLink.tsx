import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function NavLink({
  active,
  onClick,
  children,
  className,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'focus-ring flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
        active
          ? 'bg-accent/10 text-white ring-1 ring-inset ring-accent/20'
          : 'text-slate-400 hover:bg-cockpit-800/80 hover:text-slate-200',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function NavChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'touch-target flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
        active
          ? 'border-accent/40 bg-accent/10 text-accent-soft'
          : 'border-cockpit-700 bg-cockpit-850 text-slate-400',
      )}
    >
      {children}
    </button>
  );
}
