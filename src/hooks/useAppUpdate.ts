import { useCallback, useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export type UpdateCheckStatus = 'idle' | 'checking' | 'up-to-date' | 'available' | 'error';

const UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000;

export function useAppUpdate() {
  const regRef = useRef<ServiceWorkerRegistration | null>(null);
  const [checkStatus, setCheckStatus] = useState<UpdateCheckStatus>('idle');
  const [dismissed, setDismissed] = useState(false);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      regRef.current = registration || null;
      if (registration) {
        // Proactively check shortly after boot when online
        if (navigator.onLine) {
          void registration.update().catch(() => {});
        }
      }
    },
    onRegisterError(err) {
      console.warn('Service worker registration error:', err);
    },
  });

  useEffect(() => {
    if (needRefresh) {
      setCheckStatus('available');
      setDismissed(false);
    }
  }, [needRefresh]);

  const checkForUpdates = useCallback(async () => {
    if (!navigator.onLine) {
      setCheckStatus('error');
      return 'offline' as const;
    }
    setCheckStatus('checking');
    try {
      const reg =
        regRef.current ||
        (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
          ? await navigator.serviceWorker.getRegistration()
          : null);
      if (!reg) {
        setCheckStatus('up-to-date');
        return 'up-to-date' as const;
      }
      regRef.current = reg;
      await reg.update();
      if (reg.waiting || reg.installing) {
        setCheckStatus('available');
        setDismissed(false);
        return 'available' as const;
      }
      setCheckStatus('up-to-date');
      return 'up-to-date' as const;
    } catch {
      setCheckStatus('error');
      return 'error' as const;
    }
  }, []);

  // Automatically check for new versions when online, on focus, or every 15 minutes
  useEffect(() => {
    const triggerSilentCheck = () => {
      if (!navigator.onLine) return;
      const reg = regRef.current;
      if (reg) void reg.update().catch(() => {});
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') triggerSilentCheck();
    };

    const interval = window.setInterval(triggerSilentCheck, UPDATE_CHECK_INTERVAL_MS);
    window.addEventListener('online', triggerSilentCheck);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('online', triggerSilentCheck);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const applyUpdate = useCallback(async () => {
    try {
      await updateServiceWorker(true);
    } catch {
      window.location.reload();
    }
  }, [updateServiceWorker]);

  const dismissUpdate = useCallback(() => {
    setDismissed(true);
  }, []);

  const dismissOfflineReady = useCallback(() => {
    setOfflineReady(false);
  }, [setOfflineReady]);

  return {
    updateAvailable: needRefresh,
    showUpdateBanner: needRefresh && !dismissed,
    offlineReady,
    checkStatus,
    checkForUpdates,
    applyUpdate,
    dismissUpdate,
    dismissOfflineReady,
    clearUpdateFlag: () => setNeedRefresh(false),
  };
}
