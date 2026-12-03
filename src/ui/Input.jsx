'use client';

import { cn } from '@/lib/cn';

export function Input({
  label,
  id,
  error,
  hint,
  className = '',
  containerClassName = '',
  ...props
}) {
  const inputId = id || props.name;
  return (
    <div className={cn('flex flex-col gap-1', containerClassName)}>
      {label && (
        <label htmlFor={inputId} className="text-xs font-medium text-text-secondary">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={cn(
          'h-9 w-full rounded-md border bg-surface px-3 text-sm text-text-primary placeholder:text-text-muted transition-colors focus:border-accent focus:outline-none',
          error ? 'border-danger' : 'border-border-strong',
          className
        )}
        {...props}
      />
      {hint && !error && <p className="text-[11px] text-text-muted">{hint}</p>}
      {error && <p className="text-[11px] font-medium text-danger">{error}</p>}
    </div>
  );
}
