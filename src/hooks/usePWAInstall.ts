import { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  detectIosUserAgent,
  isStandaloneDisplayMode,
  shouldShowPwaInstallControl,
} from '../utils/pwa';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const isNative = Capacitor.isNativePlatform();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const matchMediaStandalone = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
    const navigatorStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    return isStandaloneDisplayMode({ matchMediaStandalone, navigatorStandalone });
  });
  const [isIOS] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return detectIosUserAgent(window.navigator.userAgent);
  });

  useEffect(() => {
    if (isNative || typeof window === 'undefined') return;

    const mediaQuery = window.matchMedia?.('(display-mode: standalone)');
    const syncStandaloneState = () => {
      const matchMediaStandalone = mediaQuery?.matches ?? false;
      const navigatorStandalone =
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
      setIsInstalled(isStandaloneDisplayMode({ matchMediaStandalone, navigatorStandalone }));
    };

    syncStandaloneState();

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    mediaQuery?.addEventListener?.('change', syncStandaloneState);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mediaQuery?.removeEventListener?.('change', syncStandaloneState);
    };
  }, [isNative]);

  const install = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  const isInstallable = Boolean(deferredPrompt);
  const canShowInstall = shouldShowPwaInstallControl({
    isNativePlatform: isNative,
    isInstalled,
    hasDeferredPrompt: isInstallable,
    isIOS,
  });

  return {
    isNative,
    isInstallable,
    isInstalled,
    isIOS,
    canShowInstall,
    install,
  };
}
