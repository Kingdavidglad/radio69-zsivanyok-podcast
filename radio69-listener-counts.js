/* Rádió69 – külön Remix és Hits élő hallgatószám.
 * Az Icecast /status-json.xsl válaszából a két mountpoint listener mezőjét
 * külön keresi ki. Ismeretlen adat esetén „—”-t mutat, nem találgat.
 */
(() => {
  'use strict';

  if (window.__radio69DualListenerCountsInstalled) return;
  window.__radio69DualListenerCountsInstalled = true;

  const STATUS_URL = 'https://s03.diazol.hu:7162/status-json.xsl';
  const CHANNELS = {
    remix: { label: 'REMIX', path: '/stream' },
    hits: { label: 'HITS', path: '/teszt' }
  };
  const values = { remix: null, hits: null };
  let requestActive = false;

  const style = document.createElement('style');
  style.id = 'radio69-dual-listener-count-styles';
  style.textContent = `
    .r69-mini-count.r69-dual-counts {
      min-width: 124px;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
      align-items: center;
    }
    .r69-mini-dual-item {
      min-width: 0;
      display: grid;
      grid-template-columns: 1fr;
      gap: 3px;
      padding-left: 8px;
      border-left: 1px solid rgba(255,255,255,.13);
    }
    .r69-mini-dual-item span {
      color: #aaa6bd;
      font: 850 7px/1 var(--font-body, sans-serif);
      letter-spacing: 1px;
    }
    .r69-mini-dual-item strong {
      color: #fff;
      font: 850 14px/1 var(--font-head, Outfit, sans-serif);
      font-variant-numeric: tabular-nums;
    }
    .radio69-listener-counter.r69-dual-counter {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
      align-items: stretch;
    }
    .r69-dual-card {
      min-width: 0;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 7px 12px;
      padding: 12px 14px;
      border: 1px solid rgba(98,233,241,.15);
      border-radius: 11px;
      background: rgba(6,182,212,.045);
    }
    .r69-dual-card span {
      color: #aaa6bd;
      font-size: 9px;
      font-weight: 900;
      letter-spacing: 1.2px;
    }
    .r69-dual-card strong {
      color: #b9f5f6;
      font: 850 19px/1 var(--font-head, Outfit, sans-serif);
      font-variant-numeric: tabular-nums;
    }
    .r69-dual-card small {
      grid-column: 1 / -1;
      color: #858198;
      font-size: 8px;
      line-height: 1.3;
    }
    @media (max-width: 640px) {
      .r69-mini-count.r69-dual-counts { min-width: 94px; gap: 4px; }
      .r69-mini-dual-item { padding-left: 5px; }
      .r69-mini-dual-item span { font-size: 6px; }
      .r69-mini-dual-item strong { font-size: 12px; }
      .radio69-listener-counter.r69-dual-counter { gap: 7px; }
      .r69-dual-card { padding: 10px 9px; gap: 6px; }
      .r69-dual-card span { font-size: 8px; }
      .r69-dual-card strong { font-size: 17px; }
    }
    @media (max-width: 390px) {
      .r69-mini-count.r69-dual-counts { display: grid !important; min-width: 76px; }
      .r69-mini-dual-item { padding-left: 4px; }
      .r69-mini-dual-item span { letter-spacing: .5px; }
    }
  `;
  document.head.appendChild(style);

  function miniMarkup() {
    return Object.entries(CHANNELS).map(([key, channel]) => `
      <span class="r69-mini-dual-item" title="${channel.label} aktuális hallgatószáma">
        <span>${channel.label}</span>
        <strong data-r69-dual-count="${key}">—</strong>
      </span>`).join('');
  }

  function homeMarkup() {
    return Object.entries(CHANNELS).map(([key, channel]) => `
      <div class="r69-dual-card">
        <span>${channel.label} HALLGATÓK</span>
        <strong data-r69-dual-count="${key}">—</strong>
        <small data-r69-dual-note="${key}">Élő adat lekérése…</small>
      </div>`).join('');
  }

  function decorate() {
    const mini = document.querySelector('.r69-mini-player .r69-mini-count');
    if (mini && mini.dataset.r69DualCounts !== 'true') {
      mini.dataset.r69DualCounts = 'true';
      mini.classList.add('r69-dual-counts');
      mini.removeAttribute('title');
      mini.innerHTML = miniMarkup();
    }

    const home = document.querySelector('.radio69-listener-counter');
    if (home && home.dataset.r69DualCounts !== 'true') {
      home.dataset.r69DualCounts = 'true';
      home.classList.add('r69-dual-counter');
      home.innerHTML = homeMarkup();
    }
    paint();
  }

    function paint() {
    for (const [key, count] of Object.entries(values)) {
      const display = count === null ? '—' : count.toLocaleString('hu-HU');
      const title = count === null
        ? `${CHANNELS[key].label}: a szerver nem adott külön hallgatószámot ehhez a csatolási ponthoz.`
        : `${CHANNELS[key].label}: ${display} aktív hallgató`;

      document.querySelectorAll(`[data-r69-dual-count="${key}"]`).forEach(node => {
        if (node.textContent !== display) node.textContent = display;
        if (node.title !== title) node.title = title;
      });

      const note = count === null
        ? 'Az adat most nem érhető el.'
        : 'A stream szerver élő adata.';

      document.querySelectorAll(`[data-r69-dual-note="${key}"]`).forEach(node => {
        if (node.textContent !== note) node.textContent = note;
      });
    }
  }

  function listSources(payload) {
    const root = payload?.icestats || payload?.iceStats || payload;
    const candidates = root?.source ?? root?.sources ?? payload?.source ?? payload?.sources ?? null;
    if (Array.isArray(candidates)) return candidates.filter(item => item && typeof item === 'object');
    if (candidates && typeof candidates === 'object') return [candidates];
    return [];
  }

  function normalizePath(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    const raw = value.trim();
    try {
      const url = new URL(raw, STATUS_URL);
      return decodeURIComponent(url.pathname).replace(/\/+$/, '') || '/';
    } catch (_) {
      return raw.startsWith('/') ? raw.replace(/\/+$/, '') : `/${raw.replace(/\/+$/, '')}`;
    }
  }

  function sourcePath(source) {
    const fields = [
      source?.listenurl,
      source?.listen_url,
      source?.listenUrl,
      source?.mount,
      source?.mountpoint,
      source?.mount_point,
      source?.stream_url,
      source?.streamurl,
      source?.url,
      source?.path
    ];
    for (const value of fields) {
      const path = normalizePath(value);
      if (path) return path;
    }
    return '';
  }

  function listenerValue(source) {
    const fields = [
      source?.listeners,
      source?.listener_count,
      source?.currentlisteners,
      source?.current_listeners,
      source?.currentListeners
    ];
    for (const raw of fields) {
      if (raw === null || raw === undefined || raw === '') continue;
      const value = Number(raw);
      if (Number.isFinite(value) && value >= 0) return Math.floor(value);
    }
    return null;
  }

  async function refresh() {
    if (requestActive) return;
    requestActive = true;
    try {
      const response = await fetch(STATUS_URL, {
        method: 'GET',
        mode: 'cors',
        cache: 'no-store',
        headers: { accept: 'application/json' }
      });
      if (!response.ok) throw new Error(`Státusz HTTP ${response.status}`);
      const payload = await response.json();
      const sources = listSources(payload);

      for (const [key, channel] of Object.entries(CHANNELS)) {
        const source = sources.find(item => sourcePath(item) === channel.path);
        values[key] = source ? listenerValue(source) : null;
      }
    } catch (_) {
      values.remix = null;
      values.hits = null;
    } finally {
      requestActive = false;
      decorate();
    }
  }

  const observer = new MutationObserver(() => decorate());
  observer.observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('turbo:load', decorate);
  document.addEventListener('DOMContentLoaded', decorate, { once: true });
  decorate();
  refresh();
  window.setInterval(refresh, 5000);
})();
