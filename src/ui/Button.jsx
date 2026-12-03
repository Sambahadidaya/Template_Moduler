'use client';

import { cn } from '@/lib/cn';

const VARIANT_CLASSES = {
  primary:
    'bg-accent text-accent-contrast hover:bg-accent-hover border border-accent',
  secondary:
    'bg-surface text-text-primary hover:bg-surface-muted border border-border-strong',
  ghost:
    'bg-transparent text-text-secondary hover:bg-surface-muted hover:text-text-primary border border-transparent',
  danger:
    'bg-surface text-danger hover:bg-surface-muted border border-border-strong',
  success:
    'bg-accent text-accent-contrast hover:bg-accent-hover border border-accent',
};

const SIZE_CLASSES = {
  sm: 'h-8 px-2.5 text-xs gap-1.5',
  md: 'h-9 px-3.5 text-xs gap-2',
  lg: 'h-10 px-4 text-sm gap-2',
  icon: 'h-8 w-8 p-0 justify-center',
};

export function Button({
  children,
  type = 'button',
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  className = '',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center rounded-md font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        className
      )}
      {...props}
    >
      {loading && (
        <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {children}
    </button>
  );
}
