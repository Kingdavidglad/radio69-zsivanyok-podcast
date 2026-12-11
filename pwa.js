/* Rádió69 PWA + tartós rádiólejátszó betöltése. */
(() => {
  'use strict';

  if (window.__radio69PwaBootstrapInstalled) return;
  window.__radio69PwaBootstrapInstalled = true;

  const TURBO_URL = 'https://cdn.jsdelivr.net/npm/@hotwired/turbo@8.0.23/dist/turbo.es2017-umd.js';
  const PLAYER_URL = '/radio69-stream-player.js?v=20261211-persistent-audio';
  const isEditorPage = /(?:cikk-szerkeszto|admin-hozzaszolasok|admin-uzenetek)/i.test(location.pathname);

  function loadScript(id, src) {
    return new Promise((resolve, reject) => {
      const existing = document.getElementById(id);
      if (existing) {
        if (existing.dataset.r69Loaded === 'true') return resolve();
        existing.addEventListener('load', resolve, { once: true });
        existing.addEventListener('error', reject, { once: true });
        return;
      }
      const script = document.createElement('script');
      script.id = id;
      script.src = src;
      script.async = true;
      script.onload = () => {
        script.dataset.r69Loaded = 'true';
        resolve();
      };
      script.onerror = () => reject(new Error(`Nem sikerült betölteni: ${src}`));
      document.head.appendChild(script);
    });
  }

  if (!isEditorPage) {
    // Az index.html már tartalmazza a lejátszó scriptjét: annak URL-jét frissítjük.
    // A többi nyilvános oldalon ugyanazt a közös lejátszót töltjük be.
    const existingPlayer = document.querySelector('script[src*="radio69-stream-player.js"]');
    if (existingPlayer) existingPlayer.src = PLAYER_URL;

    loadScript('radio69TurboDrive', TURBO_URL)
      .then(() => {
        if (existingPlayer || window.__radio69PersistentPlayerInstalled) return null;
        return loadScript('radio69PersistentPlayerScript', PLAYER_URL);
      })
      .catch(error => console.warn('A folyamatos oldalváltás vagy a rádiólejátszó nem töltődött be.', error));
  }

  if ('serviceWorker' in navigator) {
    const register = () => {
      navigator.serviceWorker.register('/service-worker.js')
        .catch(error => console.warn('A Rádió69 offline támogatása nem kapcsolható be.', error));
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }
})();
