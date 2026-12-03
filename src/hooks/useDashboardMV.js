'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { refreshDashboardViewAction } from '@/actions/dashboard-mv.action';

/**
 * Mengelola siklus Materialized View Dashboard:
 * 1. Auto-refresh non-blocking saat halaman pertama kali dibuka (sekali per sesi view)
 * 2. Tombol refresh manual dengan proteksi cooldown 20 detik
 */
export function useDashboardMV(viewName, initialRefreshedAt = null, onRefreshed = null) {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState(initialRefreshedAt);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const hasAutoTriggered = useRef(false);

  useEffect(() => {
    if (cooldownLeft <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldownLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownLeft]);

  const triggerRefresh = useCallback(
    async (isSilentAuto = false) => {
      if (isRefreshing || (!isSilentAuto && cooldownLeft > 0)) return;
      setIsRefreshing(true);
      setStatusMessage('');

      try {
        const res = await refreshDashboardViewAction({ viewName });
        if (res?.ok) {
          if (res.lastRefreshedAt) {
            setLastRefreshedAt(res.lastRefreshedAt);
          }
          setCooldownLeft(res.cooldownSeconds || 20);
          if (res.throttled && !isSilentAuto) {
            setStatusMessage('Data sudah mutakhir (dalam masa jeda proteksi server).');
          }
          if (typeof onRefreshed === 'function') {
            onRefreshed(res);
          }
        } else if (!isSilentAuto && res?.error) {
          setStatusMessage(res.error);
        }
      } catch {
        if (!isSilentAuto) {
          setStatusMessage('Gagal memperbarui tampilan saat ini.');
        }
      } finally {
        setIsRefreshing(false);
      }
    },
    [viewName, isRefreshing, cooldownLeft, onRefreshed]
  );

  useEffect(() => {
    if (hasAutoTriggered.current) return;
    hasAutoTriggered.current = true;

    if (typeof window !== 'undefined') {
      const sessionKey = `wm1_mv_init_${viewName}`;
      if (!window.sessionStorage.getItem(sessionKey)) {
        window.sessionStorage.setItem(sessionKey, '1');
        triggerRefresh(true);
      }
    }
  }, [viewName, triggerRefresh]);

  return {
    isRefreshing,
    lastRefreshedAt,
    cooldownLeft,
    statusMessage,
    triggerManualRefresh: () => triggerRefresh(false),
  };
}
