import {createRoot} from 'react-dom/client';
import {Capacitor} from '@capacitor/core';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import {PWA_OFFLINE_READY_EVENT, shouldRegisterServiceWorker} from './utils/pwa';

if (
  shouldRegisterServiceWorker(
    Capacitor.isNativePlatform(),
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator
  )
) {
  registerSW({
    immediate: true,
    onOfflineReady() {
      window.dispatchEvent(new CustomEvent(PWA_OFFLINE_READY_EVENT));
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
