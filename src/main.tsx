import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { isNativePlatform } from './utils/nativeAndroid';
import './index.css';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  if (isNativePlatform()) {
    // Inside Capacitor native WebView, local assets are already bundled in the APK.
    // Unregister any previously registered Service Worker to prevent stale cache loops.
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
      if ('caches' in window) {
        caches
          .keys()
          .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
          .catch(() => {});
      }
    });
  } else {
    let refreshing = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js')
        .then((registration) => {
          registration.update().catch(() => {});

          if (registration.waiting) {
            window.dispatchEvent(new CustomEvent('shajareh:sw-update-ready'));
          }

          registration.addEventListener('updatefound', () => {
            const newWorker = registration.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                window.dispatchEvent(new CustomEvent('shajareh:sw-update-ready'));
              }
            });
          });
        })
        .catch(() => {
          // Ignore SW registration failure in unsupported contexts
        });
    });
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
