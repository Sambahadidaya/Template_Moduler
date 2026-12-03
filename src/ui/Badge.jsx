import { cn } from '@/lib/cn';

/**
 * Badge Netral Monokrom + Titik Indikator Kecil:
 * - valid / primary / success -> titik biru aksen (<= 5%)
 * - pending / warning / neutral -> titik abu netral
 * - danger -> titik merah (hanya untuk ditolak / error)
 */
const DOT_TONES = {
  neutral: 'bg-text-muted',
  warning: 'bg-text-muted',
  primary: 'bg-accent',
  success: 'bg-accent',
  danger: 'bg-danger',
};

export function Badge({ children, variant = 'neutral', showDot = true, className = '' }) {
  const isDanger = variant === 'danger';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded border border-border-subtle bg-surface px-2 py-0.5 text-[11px] font-medium tracking-tight',
        isDanger ? 'text-danger' : 'text-text-secondary',
        className
      )}
    >
      {showDot && (
        <span
          aria-hidden="true"
          className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT_TONES[variant] || DOT_TONES.neutral)}
        />
      )}
      {children}
    </span>
  );
}
