import {Capacitor} from '@capacitor/core';
import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

const disableServiceWorker =
  Capacitor.isNativePlatform() || import.meta.env.VITE_CAPACITOR_BUILD === 'true';

if (disableServiceWorker) {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
  }
  if (typeof caches !== 'undefined') {
    void caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => /workbox|precache|anilist-media|jikan-api|fonts-cache/i.test(k))
            .map((k) => caches.delete(k))
        )
      )
      .catch(() => {});
  }
} else {
  registerSW({
    immediate: true,
  });
}

createRoot(document.getElementById('root')!).render(<App />);
