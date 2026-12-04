'use client';

import { useEffect, useRef, useState } from 'react';
import { verifySessionAction } from '@/actions/auth.action';

const VISIBILITY_RECHECK_MIN_INTERVAL_MS = 10_000;

/**
 * Defense-in-Depth Client Session Guard (OWASP Session Management):
 * 1. Mendeteksi pemulihan halaman dari BFCache (event `pageshow` dengan `event.persisted === true`).
 * 2. Mendeteksi navigasi Back/Forward (`popstate`) dan tab aktif kembali (`visibilitychange`).
 * 3. Memverifikasi sesi langsung ke server via Server Action `verifySessionAction()` (Zero REST API).
 * 4. Jika sesi sudah kedaluwarsa/invalid, segera tutup tampilan dan lakukan hard redirect ke `/login?next=...`.
 */
export function SessionGuard() {
  const [blockingOverlay, setBlockingOverlay] = useState(false);
  const checkingRef = useRef(false);
  const lastCheckAtRef = useRef(0);

  useEffect(() => {
    const redirectToLogin = () => {
      const currentPath = `${window.location.pathname}${window.location.search || ''}`;
      const safeNext =
        currentPath.startsWith('/') && !currentPath.startsWith('//') && !currentPath.startsWith('/login')
          ? currentPath
          : '/';
      window.location.replace(`/login?next=${encodeURIComponent(safeNext)}`);
    };

    const revalidateSession = async ({ force = false, obscureWhileChecking = false } = {}) => {
      if (checkingRef.current) return;
      const now = Date.now();
      if (!force && now - lastCheckAtRef.current < VISIBILITY_RECHECK_MIN_INTERVAL_MS) {
        return;
      }

      checkingRef.current = true;
      lastCheckAtRef.current = now;
      if (obscureWhileChecking) {
        setBlockingOverlay(true);
      }

      try {
        const res = await verifySessionAction();
        if (!res?.authenticated) {
          setBlockingOverlay(true);
          redirectToLogin();
          return;
        }
        if (obscureWhileChecking) {
          setBlockingOverlay(false);
        }
      } catch {
        // Jika offline/jaringan putus sementara, jangan memutus mode offline-first secara keliru
        if (obscureWhileChecking) {
          setBlockingOverlay(false);
        }
      } finally {
        checkingRef.current = false;
      }
    };

    const handlePageShow = (event) => {
      if (event.persisted) {
        revalidateSession({ force: true, obscureWhileChecking: true });
      }
    };

    const handlePopState = () => {
      revalidateSession({ force: true, obscureWhileChecking: false });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        revalidateSession({ force: false, obscureWhileChecking: false });
      }
    };

    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('popstate', handlePopState);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('popstate', handlePopState);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  if (!blockingOverlay) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-canvas/95 backdrop-blur-xs"
    >
      <div className="rounded-md border border-border-strong bg-elevated px-5 py-3 text-xs font-medium text-text-secondary shadow-md">
        Memverifikasi sesi autentikasi...
      </div>
    </div>
  );
}
