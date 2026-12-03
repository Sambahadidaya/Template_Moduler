'use client';

import { useCallback, useEffect, useState } from 'react';
import { runOfflineSyncEngine } from '@db/sync-engine';
import { useNetworkStatus } from './useNetworkStatus';

export function useSyncController() {
  const { isOnline } = useNetworkStatus();
  const [syncState, setSyncState] = useState('idle'); // 'idle' | 'syncing' | 'synced' | 'offline' | 'error'
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const triggerSync = useCallback(async () => {
    if (!isOnline) {
      setSyncState('offline');
      return;
    }

    setSyncState('syncing');
    const result = await runOfflineSyncEngine();
    if (result.status === 'synced') {
      setSyncState('synced');
      setLastSyncedAt(result.syncedAt);
    } else if (result.status === 'unavailable') {
      setSyncState('idle');
    } else {
      setSyncState('error');
    }
  }, [isOnline]);

  useEffect(() => {
    if (!isOnline) {
      setSyncState('offline');
      return;
    }
    triggerSync();
  }, [isOnline, triggerSync]);

  return {
    isOnline,
    syncState,
    lastSyncedAt,
    triggerSync,
  };
}
