'use client';

import { useEffect } from 'react';
import { Icon } from './Icon';
import { Button } from './Button';
import { cn } from '@/lib/cn';

export function Modal({
  open = false,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidthClass = 'max-w-xl',
}) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape' && typeof onClose === 'function') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-text-primary/40 p-4"
    >
      <div
        className={cn(
          'w-full rounded-md border border-border-strong bg-elevated text-text-primary',
          maxWidthClass
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
            {description && <p className="mt-0.5 text-xs text-text-muted">{description}</p>}
          </div>
          {onClose && (
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Tutup dialog">
              <Icon name="X" size={16} />
            </Button>
          )}
        </div>
        <div className="max-h-[78vh] overflow-y-auto px-4 py-4">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-border-subtle px-4 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
