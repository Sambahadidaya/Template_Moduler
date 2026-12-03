'use client';

import { Icon } from '@ui/Icon';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';

export function OfflineBanner() {
  const { isOnline } = useNetworkStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="flex shrink-0 items-center justify-center gap-2 border-b border-border-strong bg-surface-muted px-4 py-1.5 text-xs font-medium text-text-primary"
    >
      <Icon name="CloudOff" size={14} />
      <span>
        Mode offline aktif — perubahan disimpan ke WatermelonDB lokal dan disinkronkan saat daring.
      </span>
    </div>
  );
}
