// PWA: registers the service worker (offline copy) and keeps the browser's
// offer to install the app for the button in Settings (Setup, App).
const PWA = (() => {
  let deferred = null;
  const listeners = new Set();
  const notify = () => listeners.forEach(fn => fn(status()));

  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  function status() {
    return {
      installed: installed(),
      canInstall: !!deferred,
      offlineReady: !!(navigator.serviceWorker && navigator.serviceWorker.controller),
      supported: 'serviceWorker' in navigator && window.isSecureContext && location.protocol !== 'file:',
    };
  }

  if (status().supported) {
    // after the page itself has loaded, so the two don't share a slow line
    const start = () => setTimeout(() => navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(notify)
      .catch(e => console.warn('Offline mode unavailable:', e.message)), 1500);
    if (document.readyState === 'complete') start(); else addEventListener('load', start);
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      notify();
      if (had && typeof UI !== 'undefined') UI.toast('New version saved: you get it on the next page you open', 5000, { icon: 'check' });
    });
  }

  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; notify(); });
  addEventListener('appinstalled', () => { deferred = null; notify(); if (typeof UI !== 'undefined') UI.toast('Hangar-X installed'); });

  async function install() {
    if (!deferred) return false;
    deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null; notify();
    return outcome === 'accepted';
  }

  return { status, install, onChange: fn => { listeners.add(fn); fn(status()); return () => listeners.delete(fn); } };
})();
