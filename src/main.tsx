import {Suspense} from 'react';
import {Capacitor} from '@capacitor/core';
import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {RyuxyLoader} from './components/RyuxyLoader';
import './index.css';
import {applyStoredDisplayScaleOnBoot} from './services/appMeta';

applyStoredDisplayScaleOnBoot();

if (Capacitor.isNativePlatform() || !import.meta.env.PROD) {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
  }
} else {
  registerSW({
    immediate: true,
  });
}

createRoot(document.getElementById('root')!).render(
  <Suspense fallback={<RyuxyLoader variant="fullscreen" caption="Syncing your vault…" />}>
    <App />
  </Suspense>
);
