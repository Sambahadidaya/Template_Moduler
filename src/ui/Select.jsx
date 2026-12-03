'use client';

import { cn } from '@/lib/cn';

export function Select({
  label,
  id,
  options = [],
  error,
  hint,
  className = '',
  containerClassName = '',
  ...props
}) {
  const selectId = id || props.name;
  return (
    <div className={cn('flex flex-col gap-1', containerClassName)}>
      {label && (
        <label htmlFor={selectId} className="text-xs font-medium text-text-secondary">
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={cn(
          'h-9 w-full rounded-md border bg-surface px-3 text-sm text-text-primary transition-colors focus:border-accent focus:outline-none',
          error ? 'border-danger' : 'border-border-strong',
          className
        )}
        {...props}
      >
        {options.map((opt) => (
          <option key={String(opt.value)} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {hint && !error && <p className="text-[11px] text-text-muted">{hint}</p>}
      {error && <p className="text-[11px] font-medium text-danger">{error}</p>}
    </div>
  );
}
