export const PWA_OFFLINE_READY_EVENT = 'ectode-pwa-offline-ready';

export function shouldRegisterServiceWorker(
  isNativePlatform: boolean,
  hasServiceWorkerSupport: boolean
): boolean {
  return !isNativePlatform && Boolean(hasServiceWorkerSupport);
}

export function detectIosUserAgent(userAgent: string): boolean {
  return /iphone|ipad|ipod/i.test(userAgent || '');
}

export function isStandaloneDisplayMode(params: {
  matchMediaStandalone: boolean;
  navigatorStandalone?: boolean;
}): boolean {
  return Boolean(params.matchMediaStandalone || params.navigatorStandalone);
}

export function shouldShowPwaInstallControl(params: {
  isNativePlatform: boolean;
  isInstalled: boolean;
  hasDeferredPrompt: boolean;
  isIOS: boolean;
}): boolean {
  if (params.isNativePlatform || params.isInstalled) {
    return false;
  }
  return Boolean(params.hasDeferredPrompt || params.isIOS);
}
