/* Rádió69 – tartós Remix/Hits lejátszó és élő hallgatószám.
 * A Turbo Drive belső navigációja mellett ugyanaz az audio elem marad életben.
 */
(() => {
  'use strict';

  if (window.__radio69PersistentPlayerInstalled) return;
  let root = document.getElementById('radio69PersistentPlayer');
  if (!root) {
    root = document.createElement('div');
    root.id = 'radio69PersistentPlayer';
    root.setAttribute('data-turbo-permanent', '');
    document.body.appendChild(root);
  }
  root.setAttribute('data-turbo-permanent', '');
  window.__radio69PersistentPlayerInstalled = true;

  const channels = {
    remix: { name: 'Rádió69 Remix', shortName: 'REMIX', url: 'https://s03.diazol.hu:7162/stream' },
    hits: { name: 'Rádió69 Hits', shortName: 'HITS', url: 'https://s03.diazol.hu:7162/teszt' }
  };
  const statusUrl = 'https://s03.diazol.hu:7162/status-json.xsl';
  let activeChannel = 'remix';
  let statusMessage = 'Az élő adás indításra kész.';
  let statusState = 'idle';
  let listenerCount = null;
  let listenerState = 'loading';
  let lastCountUpdate = 0;
  let countRequestActive = false;

  root.innerHTML = `
    <audio id="radio69PersistentAudio" preload="none" playsinline aria-label="Rádió69 élő hangfolyam"></audio>
    <div class="r69-mini-player" role="region" aria-label="Rádió69 élő lejátszó">
      <img class="r69-mini-logo" src="/assets/radio69-logo.png" alt="Rádió69">
      <div class="r69-mini-info">
        <strong data-r69-name>Rádió69 Remix</strong>
        <span data-r69-status role="status" aria-live="polite">Az élő adás indításra kész.</span>
      </div>
      <div class="r69-mini-count" title="A kiválasztott csatorna aktuális hallgatószáma">
        <span class="r69-mini-count-dot" aria-hidden="true"></span>
        <strong data-r69-listeners>—</strong>
        <small>ÉLŐ HALLGATÓ</small>
      </div>
      <div class="r69-mini-actions">
        <button type="button" class="r69-mini-play" data-r69-toggle aria-label="Rádió69 lejátszás indítása">▶</button>
        <button type="button" data-r69-channel="remix" aria-pressed="true">REMIX</button>
        <button type="button" data-r69-channel="hits" aria-pressed="false">HITS</button>
      </div>
    </div>`;

  const audio = root.querySelector('#radio69PersistentAudio');
  audio.volume = 0.8;
  audio.src = channels[activeChannel].url;

  const style = document.createElement('style');
  style.id = 'radio69-persistent-player-styles';
  style.textContent = `
    #radio69PersistentPlayer audio{position:absolute!important;width:1px!important;height:1px!important;opacity:0!important;pointer-events:none!important;left:-10000px!important;}
    .r69-mini-player{position:fixed;z-index:9999;left:50%;bottom:calc(14px + env(safe-area-inset-bottom));transform:translateX(-50%);width:min(920px,calc(100% - 28px));display:flex;align-items:center;gap:14px;padding:11px 14px;border:1px solid rgba(181,138,255,.4);border-radius:17px;background:linear-gradient(115deg,rgba(23,19,40,.97),rgba(12,21,31,.97));box-shadow:0 12px 42px rgba(0,0,0,.42),inset 0 1px 0 rgba(255,255,255,.06);backdrop-filter:blur(16px);color:#f7f6fc;font-family:var(--font-body,'DM Sans',sans-serif)}
    body.radio69-home-player .r69-mini-player{display:none}
    body:not(.radio69-home-player){padding-bottom:94px}
    .r69-mini-logo{width:42px;height:42px;object-fit:contain;flex:0 0 42px}
    .r69-mini-info{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px}
    .r69-mini-info strong{font-size:12px;line-height:1.35;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .r69-mini-info span{font-size:10px;line-height:1.35;color:#aaa6bd;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .r69-mini-info span[data-state="playing"]{color:#8be8d0}
    .r69-mini-info span[data-state="error"],.r69-mini-info span[data-state="blocked"]{color:#f5c2a8}
    .r69-mini-count{min-width:78px;display:grid;grid-template-columns:8px 1fr;column-gap:5px;align-items:center}
    .r69-mini-count-dot{grid-row:1/3;width:7px;height:7px;border-radius:50%;background:#62e9f1;box-shadow:0 0 9px rgba(98,233,241,.75)}
    .r69-mini-count strong{font:800 15px/1 var(--font-head,'Outfit',sans-serif);color:#fff;font-variant-numeric:tabular-nums}
    .r69-mini-count small{font-size:7px;line-height:1.25;color:#aaa6bd;letter-spacing:1px;font-weight:800}
    .r69-mini-actions{display:flex;align-items:center;gap:6px;flex-shrink:0}
    .r69-mini-actions button{min-height:34px;padding:0 10px;border:1px solid rgba(255,255,255,.14);border-radius:9px;color:#d4d0e2;background:rgba(255,255,255,.04);font-size:9px;font-weight:900;letter-spacing:.6px;cursor:pointer}
    .r69-mini-actions button[aria-pressed="true"]{color:#fff;border-color:rgba(181,138,255,.7);background:linear-gradient(110deg,rgba(124,58,237,.4),rgba(6,182,212,.16))}
    .r69-mini-actions .r69-mini-play{width:39px;padding:0;color:#fff;border-color:rgba(181,138,255,.7);background:linear-gradient(110deg,#7040b8,#4a3e8b);font-size:14px}
    .radio69-live-section{margin-top:clamp(34px,5vw,58px);margin-bottom:0}
    #friss{padding-top:clamp(42px,5vw,58px)}
    .radio69-live-card{--r69-purple:#b58aff;--r69-cyan:#62e9f1;position:relative;isolation:isolate;display:grid;grid-template-columns:minmax(210px,.76fr) minmax(0,1.24fr);align-items:center;gap:clamp(24px,4vw,52px);overflow:hidden;padding:clamp(24px,4vw,42px);border:1px solid rgba(181,138,255,.36);border-radius:27px;background:radial-gradient(ellipse at 2% 100%,rgba(124,58,237,.25),transparent 46%),radial-gradient(ellipse at 100% 0%,rgba(6,182,212,.16),transparent 42%),linear-gradient(118deg,#19142a 0%,#111322 58%,#101a26 100%);box-shadow:0 24px 70px rgba(0,0,0,.24),inset 0 1px 0 rgba(255,255,255,.045)}
    .radio69-live-visual{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:235px;gap:20px}
    .radio69-live-disc{display:grid;place-items:center;width:clamp(148px,16vw,190px);aspect-ratio:1;border:1px solid rgba(181,138,255,.48);border-radius:50%;background:radial-gradient(circle,rgba(98,233,241,.13),rgba(124,58,237,.18) 49%,rgba(8,9,18,.96) 71%);box-shadow:0 0 0 12px rgba(181,138,255,.055),0 0 0 25px rgba(98,233,241,.035),0 16px 55px rgba(0,0,0,.35),0 0 42px rgba(124,58,237,.2)}
    .radio69-live-disc img{width:65%;height:65%;object-fit:contain;filter:drop-shadow(0 0 15px rgba(181,138,255,.26))}
    .radio69-live-pill{display:inline-flex;align-items:center;gap:8px;padding:7px 11px;border:1px solid rgba(98,233,241,.25);border-radius:999px;color:#b9f5f6;background:rgba(6,182,212,.075);font:850 9px/1 var(--font-body,sans-serif);letter-spacing:1.45px}
    .radio69-live-pill i{width:7px;height:7px;border-radius:50%;background:#62e9f1;box-shadow:0 0 11px rgba(98,233,241,.9)}
    .radio69-live-copy{min-width:0}
    .radio69-live-eyebrow{display:inline-flex;align-items:center;gap:9px;margin-bottom:12px;color:#a9eaf0;font-size:9px;font-weight:900;letter-spacing:1.9px;text-transform:uppercase}
    .radio69-live-title{margin:0;color:#fff;max-width:650px;font:800 clamp(28px,3.2vw,43px)/1.04 var(--font-head,Outfit,sans-serif);letter-spacing:-1.6px}
    .radio69-live-title span{background:linear-gradient(100deg,#c8a5ff 5%,#a78bfa 48%,#67e8f9 100%);-webkit-background-clip:text;background-clip:text;color:transparent}
    .radio69-live-description{max-width:620px;margin:13px 0 21px;color:#b9b6ca;font-size:12px;line-height:1.85}
    .radio69-live-channels{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:12px}
    .radio69-live-channel{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:46px;padding:10px 14px;border:1px solid rgba(255,255,255,.13);border-radius:12px;color:#c9c5d8;background:rgba(255,255,255,.035);font:850 10px/1 var(--font-body,sans-serif);letter-spacing:1.25px;cursor:pointer}
    .radio69-live-channel[aria-pressed="true"]{color:#fff;border-color:rgba(181,138,255,.82);background:linear-gradient(110deg,rgba(124,58,237,.42),rgba(6,182,212,.15))}
    .radio69-live-controls{display:grid;grid-template-columns:auto minmax(0,1fr) minmax(105px,.55fr);align-items:center;gap:14px;padding:13px 14px;border:1px solid rgba(255,255,255,.09);border-radius:15px;background:rgba(5,7,15,.43)}
    .radio69-live-toggle{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-width:112px;min-height:43px;padding:10px 14px;border:1px solid rgba(181,138,255,.55);border-radius:11px;color:#fff;background:linear-gradient(110deg,#7040b8,#4a3e8b);font:850 10px/1 var(--font-body,sans-serif);cursor:pointer}
    .radio69-live-track{min-width:0}.radio69-live-track strong,.radio69-live-status{display:block}.radio69-live-track strong{color:#f8f7ff;font-size:11px;line-height:1.4;overflow-wrap:anywhere}.radio69-live-status{margin-top:4px;color:#9995ae;font-size:9px;line-height:1.45}.radio69-live-status[data-state="playing"]{color:#8be8d0}.radio69-live-status[data-state="error"],.radio69-live-status[data-state="blocked"]{color:#f5c2a8}
    .radio69-live-volume{display:flex;align-items:center;gap:8px;min-width:0;color:#aaa6bd}.radio69-live-volume span{font-size:15px}.radio69-live-volume input{width:100%;min-width:0;accent-color:#b58aff;cursor:pointer}
    .radio69-listener-counter{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:12px;padding:12px 14px;border:1px solid rgba(98,233,241,.17);border-radius:12px;background:rgba(6,182,212,.055)}
    .radio69-listener-counter span{font-size:9px;font-weight:900;letter-spacing:1.2px;color:#aaa6bd}.radio69-listener-counter strong{font:850 18px/1 var(--font-head,Outfit,sans-serif);color:#b9f5f6;font-variant-numeric:tabular-nums}.radio69-listener-counter small{font-size:9px;color:#858198}
    .radio69-live-hint{margin:9px 2px 0;color:#88849c;font-size:9px;line-height:1.55}.radio69-live-hint strong{color:#c9b8ee}
    .radio69-live-card[data-playing="true"] .radio69-live-disc{animation:r69-live-pulse 3s ease-in-out infinite}
    @keyframes r69-live-pulse{50%{box-shadow:0 0 0 16px rgba(181,138,255,.07),0 0 0 33px rgba(98,233,241,.045),0 16px 55px rgba(0,0,0,.35),0 0 58px rgba(124,58,237,.28)}}
    @media(max-width:820px){.radio69-live-card{grid-template-columns:minmax(155px,.55fr) minmax(0,1fr);gap:23px;padding:25px}.radio69-live-controls{grid-template-columns:auto minmax(0,1fr)}.radio69-live-volume{grid-column:1/-1;max-width:210px}}
    @media(max-width:640px){.r69-mini-player{gap:9px;padding:9px 10px;width:calc(100% - 16px);bottom:calc(8px + env(safe-area-inset-bottom));border-radius:13px}.r69-mini-logo{width:34px;height:34px;flex-basis:34px}.r69-mini-info strong{font-size:10px}.r69-mini-info span{font-size:8px;max-width:110px}.r69-mini-count{min-width:48px;column-gap:3px}.r69-mini-count strong{font-size:13px}.r69-mini-count small{font-size:6px;letter-spacing:.6px}.r69-mini-actions{gap:4px}.r69-mini-actions button{min-height:30px;padding:0 6px;font-size:8px}.r69-mini-actions .r69-mini-play{width:32px}.radio69-live-section{margin-top:32px}#friss{padding-top:42px}.radio69-live-card{grid-template-columns:minmax(0,1fr);gap:20px;padding:22px 18px;border-radius:21px}.radio69-live-visual{min-height:0;flex-direction:row;justify-content:flex-start;gap:17px}.radio69-live-disc{width:88px;flex:0 0 88px}.radio69-live-title{font-size:31px;letter-spacing:-1.2px}.radio69-live-description{font-size:11px;margin:11px 0 17px}.radio69-live-controls{grid-template-columns:auto minmax(0,1fr);gap:11px;padding:11px}.radio69-live-toggle{min-width:103px;padding-inline:11px}.radio69-live-volume{grid-column:1/-1;max-width:none}.radio69-listener-counter{padding:10px 11px}}
    @media(max-width:390px){.r69-mini-count{display:none}.r69-mini-info span{max-width:88px}.r69-mini-actions button{padding:0 5px}}
    @media(prefers-reduced-motion:reduce){.radio69-live-card[data-playing="true"] .radio69-live-disc{animation:none}}
  `;
  document.head.appendChild(style);

  function updateUi() {
    const playing = !audio.paused && !audio.ended;
    document.querySelectorAll('[data-r69-name]').forEach(node => { node.textContent = channels[activeChannel].name; });
    document.querySelectorAll('[data-r69-status]').forEach(node => {
      node.textContent = statusMessage;
      node.dataset.state = statusState;
    });
    document.querySelectorAll('[data-r69-toggle]').forEach(button => {
      button.textContent = button.classList.contains('radio69-live-toggle')
        ? (playing ? 'Ⅱ Szünet' : '▶ Indítás')
        : (playing ? 'Ⅱ' : '▶');
      button.setAttribute('aria-label', playing ? 'Rádió69 lejátszás szüneteltetése' : 'Rádió69 lejátszás indítása');
    });
    document.querySelectorAll('[data-r69-channel]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.r69Channel === activeChannel));
    });
    const shownCount = listenerState === 'ready' && Number.isFinite(listenerCount)
      ? listenerCount.toLocaleString('hu-HU') : '—';
    document.querySelectorAll('[data-r69-listeners]').forEach(node => {
      node.textContent = shownCount;
      node.title = listenerState === 'ready'
        ? 'A kiválasztott csatorna aktuális hallgatóinak száma'
        : 'A hallgatószám jelenleg nem kérdezhető le a stream szerverről.';
    });
    document.querySelectorAll('.radio69-live-card').forEach(card => { card.dataset.playing = String(playing); });
    document.querySelectorAll('[data-r69-counter-note]').forEach(node => {
      node.textContent = listenerState === 'ready'
        ? 'A stream szerver élő adata.'
        : (listenerState === 'loading' ? 'Élő adat lekérése…' : 'A hallgatószám most nem érhető el.');
    });
  }

  function setStatus(message, state) {
    statusMessage = message;
    statusState = state || 'idle';
    updateUi();
  }

  async function startPlayback(source) {
    setStatus(source === 'autoplay' ? 'Automatikus indítás megkísérlése…' : 'Kapcsolódás az élő adáshoz…', 'loading');
    try {
      const promise = audio.play();
      if (promise && typeof promise.then === 'function') await promise;
      setStatus('Élő adás szól.', 'playing');
    } catch (error) {
      if (error?.name === 'NotAllowedError') {
        setStatus('A böngésző letiltotta az automatikus hangindítást. Nyomd meg az Indítás gombot!', 'blocked');
      } else {
        setStatus('Nem sikerült elindítani az adást. Ellenőrizd a kapcsolatot, majd próbáld újra.', 'error');
      }
    }
  }

  async function selectChannel(channelId, userInitiated) {
    if (!channels[channelId]) return;
    if (channelId === activeChannel) {
      if (audio.paused || audio.ended) await startPlayback(userInitiated ? 'manual' : 'autoplay');
      return;
    }
    activeChannel = channelId;
    listenerCount = null;
    listenerState = 'loading';
    audio.pause();
    audio.src = channels[channelId].url;
    audio.load();
    setStatus(`${channels[channelId].name} kiválasztva. Kapcsolódás…`, 'loading');
    updateListenerCount();
    await startPlayback(userInitiated ? 'manual' : 'autoplay');
  }

  async function updateListenerCount() {
    if (countRequestActive) return;
    countRequestActive = true;
    const requestedChannel = activeChannel;
    listenerState = 'loading';
    updateUi();
    try {
      const response = await fetch(statusUrl, { cache: 'no-store', mode: 'cors' });
      if (!response.ok) throw new Error(`Státusz HTTP ${response.status}`);
      const payload = await response.json();
      const sourceValue = payload?.icestats?.source ?? payload?.source ?? null;
      const sources = Array.isArray(sourceValue) ? sourceValue : (sourceValue ? [sourceValue] : []);
      const wantedPath = new URL(channels[requestedChannel].url).pathname;
      const source = sources.find(item => {
        const candidates = [item?.listenurl, item?.listen_url, item?.mount].filter(Boolean);
        return candidates.some(value => {
          try { return new URL(value, statusUrl).pathname.replace(/\/$/, '') === wantedPath.replace(/\/$/, ''); }
          catch { return String(value).endsWith(wantedPath); }
        });
      }) || (sources.length === 1 ? sources[0] : null);
      const rawCount = source?.listeners ?? source?.listener_count;
      const value = Number(rawCount);
      if (!source || rawCount === null || rawCount === undefined || rawCount === '' || !Number.isFinite(value) || value < 0) throw new Error('A kiválasztott csatorna hallgatószáma nem található a státuszadatban.');
      if (requestedChannel !== activeChannel) return;
      listenerCount = Math.floor(value);
      listenerState = 'ready';
      lastCountUpdate = Date.now();
    } catch (error) {
      if (requestedChannel === activeChannel) {
        listenerCount = null;
        listenerState = 'unavailable';
      }
    } finally {
      countRequestActive = false;
      updateUi();
      if (requestedChannel !== activeChannel) updateListenerCount();
    }
  }

  function renderPage() {
    const readingSection = document.querySelector('#friss');
    const isHome = Boolean(readingSection);
    document.body.classList.toggle('radio69-home-player', isHome);
    let card = document.querySelector('[data-radio69-web-player]');
    if (isHome && !card) {
      card = document.createElement('section');
      card.className = 'page-width radio69-live-section';
      card.id = 'radio69-player';
      card.dataset.radio69WebPlayer = '';
      card.setAttribute('aria-labelledby', 'radio69LiveTitle');
      card.innerHTML = `
        <div class="radio69-live-card" data-playing="false">
          <div class="radio69-live-visual" aria-hidden="true">
            <div class="radio69-live-disc"><img src="/assets/radio69-logo.png" alt="" decoding="async"></div>
            <span class="radio69-live-pill"><i></i> ÉLŐ ONLINE ADÁS</span>
          </div>
          <div class="radio69-live-copy">
            <span class="radio69-live-eyebrow">RÁDIÓ69 · HALLGASD ÉLŐBEN</span>
            <h2 class="radio69-live-title" id="radio69LiveTitle">Tekerj rá a <span>hangulatra!</span></h2>
            <p class="radio69-live-description">Válaszd ki a kedvenc csatornádat, és hallgasd a Rádió69-et közvetlenül az oldalról – Remix vagy Hits, egyetlen lejátszóban.</p>
            <div class="radio69-live-channels" role="group" aria-label="Rádiócsatorna kiválasztása">
              <button class="radio69-live-channel" type="button" data-r69-channel="remix" aria-pressed="true">REMIX</button>
              <button class="radio69-live-channel" type="button" data-r69-channel="hits" aria-pressed="false">HITS</button>
            </div>
            <div class="radio69-live-controls">
              <button class="radio69-live-toggle" type="button" data-r69-toggle aria-label="Rádió69 lejátszás indítása">▶ Indítás</button>
              <div class="radio69-live-track"><strong data-r69-name>Rádió69 Remix</strong><span class="radio69-live-status" data-r69-status data-state="loading" role="status" aria-live="polite">Élő adás indításra kész.</span></div>
              <label class="radio69-live-volume" aria-label="Hangerő beállítása"><span aria-hidden="true">🔊</span><input type="range" min="0" max="100" value="80" step="1" data-r69-volume aria-label="Hangerő"></label>
            </div>
            <div class="radio69-listener-counter"><span>AKTUÁLIS HALLGATÓK</span><strong data-r69-listeners>—</strong><small data-r69-counter-note>Élő adat lekérése…</small></div>
            <p class="radio69-live-hint">Az automatikus hangindítást a böngésző engedélyezheti vagy letilthatja. <strong>Első alkalommal előfordulhat, hogy az Indítás gombra kell kattintanod.</strong></p>
          </div>
        </div>`;
      readingSection.parentNode.insertBefore(card, readingSection);
    } else if (!isHome && card) {
      card.remove();
    }
    const oldNote = document.querySelector('#radio69 .radio-world-note');
    if (oldNote) oldNote.textContent = 'A Rádió69 élő adása a főoldali lejátszóban és az alsó lejátszósávban hallgatható.';
    updateUi();
  }

  document.addEventListener('click', event => {
    const toggle = event.target.closest?.('[data-r69-toggle]');
    if (toggle) {
      event.preventDefault();
      if (audio.paused || audio.ended) startPlayback('manual');
      else audio.pause();
      return;
    }
    const channelButton = event.target.closest?.('[data-r69-channel]');
    if (channelButton) {
      event.preventDefault();
      selectChannel(channelButton.dataset.r69Channel, true);
    }
  });

  document.addEventListener('input', event => {
    if (event.target.matches?.('[data-r69-volume]')) {
      audio.volume = Math.max(0, Math.min(1, Number(event.target.value) / 100));
      document.querySelectorAll('[data-r69-volume]').forEach(input => { if (input !== event.target) input.value = event.target.value; });
    }
  });

  audio.addEventListener('playing', () => setStatus('Élő adás szól.', 'playing'));
  audio.addEventListener('waiting', () => setStatus('Kapcsolódás az élő adáshoz…', 'loading'));
  audio.addEventListener('stalled', () => setStatus('Az adatátvitel átmenetileg megakadt. Várakozás…', 'loading'));
  audio.addEventListener('pause', updateUi);
  audio.addEventListener('play', updateUi);
  audio.addEventListener('error', () => setStatus(`${channels[activeChannel].name} stream jelenleg nem érhető el. Próbáld újra később.`, 'error'));
  audio.addEventListener('volumechange', () => {
    document.querySelectorAll('[data-r69-volume]').forEach(input => { input.value = String(Math.round(audio.volume * 100)); });
  });

  // A következő oldal HTML-jébe is beteszünk egy azonosított állandó helyőrzőt.
  // Így a Turbo a mostani audio elemet megtartja, nem tölti újra az oldallal együtt.
  document.addEventListener('turbo:before-render', event => {
    const nextBody = event.detail?.newBody;
    if (!nextBody || nextBody.querySelector('#radio69PersistentPlayer')) return;
    const placeholder = document.createElement('div');
    placeholder.id = 'radio69PersistentPlayer';
    placeholder.setAttribute('data-turbo-permanent', '');
    nextBody.appendChild(placeholder);
  });

  document.addEventListener('turbo:load', renderPage);
  document.addEventListener('DOMContentLoaded', renderPage, { once: true });
  if (document.readyState !== 'loading') renderPage();

  updateListenerCount();
  window.setInterval(() => {
    if (Date.now() - lastCountUpdate >= 25000) updateListenerCount();
  }, 30000);
  // Az oldal első megnyitásakor megpróbálja elindítani a kiválasztott adást.
  // Az oldalakon belüli Turbo navigációkor nem indítja újra, így a stream nem szakad meg.
  startPlayback('autoplay');
})();
