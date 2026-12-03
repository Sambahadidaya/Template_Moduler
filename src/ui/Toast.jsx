'use client';

import { useEffect } from 'react';
import { Icon } from './Icon';
import { Button } from './Button';
import { cn } from '@/lib/cn';

/**
 * Komponen Pop-up / Toast Notifikasi menggunakan token tema (tanpa warna hex mentah).
 */
export function Toast({
  open = false,
  type = 'success', // 'success' | 'error' | 'info'
  title = '',
  message = '',
  action = null,
  autoHideMs = 5000,
  onClose,
}) {
  useEffect(() => {
    if (!open || !autoHideMs || typeof onClose !== 'function') return undefined;
    const timer = setTimeout(() => {
      onClose();
    }, autoHideMs);
    return () => clearTimeout(timer);
  }, [open, autoHideMs, onClose]);

  if (!open) return null;

  const isError = type === 'error';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-4 bottom-4 z-50 w-full max-w-sm rounded-md border border-border-strong bg-elevated p-4 text-text-primary shadow-lg"
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border',
            isError
              ? 'border-danger text-danger bg-surface'
              : 'border-accent text-accent bg-surface'
          )}
        >
          <Icon name={isError ? 'AlertCircle' : 'CheckCircle2'} size={14} />
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          {title && (
            <p className={cn('text-xs font-semibold', isError ? 'text-danger' : 'text-text-primary')}>
              {title}
            </p>
          )}
          {message && <p className="text-xs text-text-secondary break-words">{message}</p>}
          {action && <div className="pt-1.5">{action}</div>}
        </div>

        {onClose && (
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Tutup notifikasi">
            <Icon name="X" size={14} />
          </Button>
        )}
      </div>
    </div>
  );
}
