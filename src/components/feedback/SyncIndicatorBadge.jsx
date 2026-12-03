'use client';

import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { useSyncController } from '@/hooks/useSyncController';

export function SyncIndicatorBadge() {
  const { isOnline, syncState, triggerSync } = useSyncController();

  if (!isOnline || syncState === 'offline') {
    return (
      <Badge variant="warning">
        <Icon name="WifiOff" size={12} />
        <span>Mode Offline</span>
      </Badge>
    );
  }

  if (syncState === 'syncing') {
    return (
      <Badge variant="primary">
        <Icon name="RefreshCw" size={12} className="animate-spin" />
        <span>Menyinkronkan</span>
      </Badge>
    );
  }

  return (
    <button
      type="button"
      onClick={triggerSync}
      title="Klik untuk menyinkronkan data lokal"
      className="cursor-pointer"
    >
      <Badge variant="success">
        <Icon name="Wifi" size={12} />
        <span className="hidden sm:inline">Tersinkron</span>
      </Badge>
    </button>
  );
}
