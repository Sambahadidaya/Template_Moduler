'use client';

import { useEffect, useState } from 'react';
import { Network } from '@capacitor/network';

export function useNetworkStatus() {
  const [isOnline, setIsOnline] = useState(true);
  const [connectionType, setConnectionType] = useState('wifi');

  useEffect(() => {
    let mounted = true;
    let listenerHandle = null;

    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
      setIsOnline(navigator.onLine);
    }

    const handleOnline = () => mounted && setIsOnline(true);
    const handleOffline = () => mounted && setIsOnline(false);

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
    }

    Network.getStatus()
      .then((status) => {
        if (mounted) {
          setIsOnline(Boolean(status.connected));
          setConnectionType(status.connectionType || 'unknown');
        }
      })
      .catch(() => {});

    Network.addListener('networkStatusChange', (status) => {
      if (mounted) {
        setIsOnline(Boolean(status.connected));
        setConnectionType(status.connectionType || 'unknown');
      }
    })
      .then((handle) => {
        listenerHandle = handle;
      })
      .catch(() => {});

    return () => {
      mounted = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
      if (listenerHandle && typeof listenerHandle.remove === 'function') {
        listenerHandle.remove();
      }
    };
  }, []);

  return { isOnline, connectionType };
}
