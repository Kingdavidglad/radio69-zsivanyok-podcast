/* Rádió69 PWA + tartós rádiólejátszó + két külön stream hallgatószáma. */
(() => {
  'use strict';

  if (window.__radio69PwaBootstrapInstalled) return;
  window.__radio69PwaBootstrapInstalled = true;

  const TURBO_URL = 'https://cdn.jsdelivr.net/npm/@hotwired/turbo@8.0.23/dist/turbo.es2017-umd.js';
  const PLAYER_URL = '/radio69-stream-player.js?v=20261211-persistent-audio-v2';
  const COUNTS_URL = '/radio69-listener-counts.js?v=20261211-dual-mount-counts-5s';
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

  async function loadRadioFeatures() {
    await loadScript('radio69TurboDrive', TURBO_URL);

    const existingPlayer = document.querySelector('script[src*="radio69-stream-player.js"]');
    if (existingPlayer && !window.__radio69PersistentPlayerInstalled) existingPlayer.remove();
    if (!window.__radio69PersistentPlayerInstalled) {
      await loadScript('radio69PersistentPlayerScript', PLAYER_URL);
    }
    await loadScript('radio69ListenerCountsScript', COUNTS_URL);
  }

  if (!isEditorPage) {
    loadRadioFeatures().catch(error => {
      console.warn('A folyamatos oldalváltás, a rádiólejátszó vagy a hallgatószám-kijelzés nem töltődött be.', error);
    });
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
