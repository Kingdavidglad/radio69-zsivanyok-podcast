/* Rádió69 × Zsiványok Podcast – Remix + Hits élő webes lejátszó.
 * A főoldal #friss (Olvasnivalók) szekciója elé illeszti be magát.
 * Az automatikus hangindítást megkísérli; a böngésző autoplay-szabályai felülírhatják.
 */
(() => {
  'use strict';

  const readingSection = document.querySelector('#friss');
  if (!readingSection || document.querySelector('[data-radio69-web-player]')) return;

  const channels = {
    remix: {
      name: 'Rádió69 Remix',
      shortName: 'REMIX',
      url: 'https://s03.diazol.hu:7162/stream'
    },
    hits: {
      name: 'Rádió69 Hits',
      shortName: 'HITS',
      url: 'https://s03.diazol.hu:7162/teszt'
    }
  };

  const style = document.createElement('style');
  style.id = 'radio69-web-player-styles';
  style.textContent = `
    .radio69-live-card audio { display: none !important; }
    .radio69-live-section {
      margin-top: clamp(34px, 5vw, 58px);
      margin-bottom: 0;
    }
    #friss { padding-top: clamp(42px, 5vw, 58px); }
    .radio69-live-card {
      --r69-purple: #b58aff;
      --r69-cyan: #62e9f1;
      position: relative;
      isolation: isolate;
      display: grid;
      grid-template-columns: minmax(210px, .76fr) minmax(0, 1.24fr);
      align-items: center;
      gap: clamp(24px, 4vw, 52px);
      overflow: hidden;
      padding: clamp(24px, 4vw, 42px);
      border: 1px solid rgba(181, 138, 255, .36);
      border-radius: 27px;
      background:
        radial-gradient(ellipse at 2% 100%, rgba(124, 58, 237, .25), transparent 46%),
        radial-gradient(ellipse at 100% 0%, rgba(6, 182, 212, .16), transparent 42%),
        linear-gradient(118deg, #19142a 0%, #111322 58%, #101a26 100%);
      box-shadow: 0 24px 70px rgba(0,0,0,.24), inset 0 1px 0 rgba(255,255,255,.045);
    }
    .radio69-live-card::before,
    .radio69-live-card::after {
      content: "";
      position: absolute;
      z-index: -1;
      pointer-events: none;
      border: 1px solid rgba(98,233,241,.12);
      border-radius: 50%;
    }
    .radio69-live-card::before {
      width: 360px; height: 360px; right: -170px; bottom: -240px;
      box-shadow: 0 0 0 28px rgba(98,233,241,.025), 0 0 0 58px rgba(181,138,255,.025);
    }
    .radio69-live-card::after {
      width: 230px; height: 230px; left: -150px; top: -160px;
      border-color: rgba(181,138,255,.13);
    }
    .radio69-live-visual {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 235px;
      gap: 20px;
    }
    .radio69-live-disc {
      position: relative;
      display: grid;
      place-items: center;
      width: clamp(148px, 16vw, 190px);
      aspect-ratio: 1;
      border: 1px solid rgba(181,138,255,.48);
      border-radius: 50%;
      background:
        radial-gradient(circle, rgba(98,233,241,.13) 0%, rgba(124,58,237,.18) 49%, rgba(8,9,18,.96) 71%),
        #090912;
      box-shadow: 0 0 0 12px rgba(181,138,255,.055), 0 0 0 25px rgba(98,233,241,.035), 0 16px 55px rgba(0,0,0,.35), 0 0 42px rgba(124,58,237,.2);
    }
    .radio69-live-disc::before,
    .radio69-live-disc::after {
      content: ""; position: absolute; inset: 9px; border: 1px solid rgba(98,233,241,.18); border-radius: 50%;
    }
    .radio69-live-disc::after { inset: 20px; border-color: rgba(181,138,255,.17); }
    .radio69-live-disc img {
      position: relative; z-index: 1; width: 65%; height: 65%; object-fit: contain;
      filter: drop-shadow(0 0 15px rgba(181,138,255,.26));
    }
    .radio69-live-pill {
      display: inline-flex; align-items: center; gap: 8px;
      padding: 7px 11px; border: 1px solid rgba(98,233,241,.25); border-radius: 999px;
      color: #b9f5f6; background: rgba(6,182,212,.075);
      font: 850 9px/1 var(--font-body, sans-serif); letter-spacing: 1.45px;
    }
    .radio69-live-pill i {
      width: 7px; height: 7px; flex: 0 0 7px; border-radius: 50%;
      background: var(--r69-cyan); box-shadow: 0 0 11px rgba(98,233,241,.9);
    }
    .radio69-live-copy { min-width: 0; }
    .radio69-live-eyebrow {
      display: inline-flex; align-items: center; gap: 9px; margin-bottom: 12px;
      color: #a9eaf0; font-size: 9px; font-weight: 900; letter-spacing: 1.9px; text-transform: uppercase;
    }
    .radio69-live-eyebrow::before {
      content: ""; width: 7px; height: 7px; border-radius: 50%;
      background: var(--r69-cyan); box-shadow: 0 0 13px rgba(98,233,241,.85);
    }
    .radio69-live-title {
      margin: 0; color: #fff; max-width: 650px;
      font: 800 clamp(28px, 3.2vw, 43px)/1.04 var(--font-head, Outfit, sans-serif);
      letter-spacing: -1.6px;
    }
    .radio69-live-title span {
      background: linear-gradient(100deg, #c8a5ff 5%, #a78bfa 48%, #67e8f9 100%);
      -webkit-background-clip: text; background-clip: text; color: transparent;
    }
    .radio69-live-description {
      max-width: 620px; margin: 13px 0 21px; color: #b9b6ca;
      font-size: 12px; line-height: 1.85;
    }
    .radio69-live-channels {
      display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 10px; margin-bottom: 12px;
    }
    .radio69-live-channel {
      display: inline-flex; align-items: center; justify-content: center; gap: 9px;
      min-height: 46px; padding: 10px 14px; border: 1px solid rgba(255,255,255,.13);
      border-radius: 12px; color: #c9c5d8; background: rgba(255,255,255,.035);
      font: 850 10px/1 var(--font-body, sans-serif); letter-spacing: 1.25px;
      cursor: pointer; transition: transform .2s ease, border-color .2s ease, background .2s ease, color .2s ease;
    }
    .radio69-live-channel:hover { transform: translateY(-1px); border-color: rgba(181,138,255,.65); color: #fff; }
    .radio69-live-channel[aria-pressed="true"] {
      color: #fff; border-color: rgba(181,138,255,.82);
      background: linear-gradient(110deg, rgba(124,58,237,.42), rgba(6,182,212,.15));
      box-shadow: inset 0 0 18px rgba(181,138,255,.08), 0 7px 22px rgba(124,58,237,.14);
    }
    .radio69-live-channel-dot {
      width: 7px; height: 7px; flex: 0 0 7px; border-radius: 50%; background: #77758e;
    }
    .radio69-live-channel[aria-pressed="true"] .radio69-live-channel-dot {
      background: var(--r69-cyan); box-shadow: 0 0 10px rgba(98,233,241,.8);
    }
    .radio69-live-controls {
      display: grid; grid-template-columns: auto minmax(0,1fr) minmax(105px,.55fr);
      align-items: center; gap: 14px; padding: 13px 14px;
      border: 1px solid rgba(255,255,255,.09); border-radius: 15px;
      background: rgba(5,7,15,.43);
    }
    .radio69-live-toggle {
      display: inline-flex; align-items: center; justify-content: center; gap: 9px;
      min-width: 112px; min-height: 43px; padding: 10px 14px;
      border: 1px solid rgba(181,138,255,.55); border-radius: 11px;
      color: #fff; background: linear-gradient(110deg, #7040b8, #4a3e8b);
      box-shadow: 0 7px 20px rgba(124,58,237,.2);
      font: 850 10px/1 var(--font-body, sans-serif); letter-spacing: .5px;
      cursor: pointer; transition: transform .2s ease, box-shadow .2s ease;
    }
    .radio69-live-toggle:hover { transform: translateY(-1px); box-shadow: 0 10px 24px rgba(124,58,237,.3); }
    .radio69-live-toggle:focus-visible,
    .radio69-live-channel:focus-visible,
    .radio69-live-volume input:focus-visible { outline: 2px solid #67e8f9; outline-offset: 3px; }
    .radio69-live-toggle__icon { font-size: 14px; line-height: 1; }
    .radio69-live-track { min-width: 0; }
    .radio69-live-track strong,
    .radio69-live-status { display: block; }
    .radio69-live-track strong { color: #f8f7ff; font-size: 11px; line-height: 1.4; overflow-wrap: anywhere; }
    .radio69-live-status { margin-top: 4px; color: #9995ae; font-size: 9px; line-height: 1.45; }
    .radio69-live-status[data-state="playing"] { color: #8be8d0; }
    .radio69-live-status[data-state="error"] { color: #f4a4b8; }
    .radio69-live-status[data-state="blocked"] { color: #f5d28f; }
    .radio69-live-volume { display: flex; align-items: center; gap: 8px; min-width: 0; color: #aaa6bd; }
    .radio69-live-volume span { font-size: 15px; line-height: 1; }
    .radio69-live-volume input { width: 100%; min-width: 0; accent-color: #b58aff; cursor: pointer; }
    .radio69-live-hint { margin: 9px 2px 0; color: #88849c; font-size: 9px; line-height: 1.55; }
    .radio69-live-hint strong { color: #c9b8ee; font-weight: 750; }
    .radio69-live-card[data-playing="true"] .radio69-live-disc {
      animation: radio69-live-pulse 3s ease-in-out infinite;
    }
    .radio69-live-card[data-playing="true"] .radio69-live-pill i { animation: radio69-live-blink 1.3s ease-in-out infinite; }
    @keyframes radio69-live-pulse {
      0%, 100% { box-shadow: 0 0 0 12px rgba(181,138,255,.055), 0 0 0 25px rgba(98,233,241,.035), 0 16px 55px rgba(0,0,0,.35), 0 0 42px rgba(124,58,237,.2); }
      50% { box-shadow: 0 0 0 16px rgba(181,138,255,.07), 0 0 0 33px rgba(98,233,241,.045), 0 16px 55px rgba(0,0,0,.35), 0 0 58px rgba(124,58,237,.28); }
    }
    @keyframes radio69-live-blink { 50% { opacity: .48; } }
    @media (max-width: 820px) {
      .radio69-live-card { grid-template-columns: minmax(155px,.55fr) minmax(0,1fr); gap: 23px; padding: 25px; }
      .radio69-live-controls { grid-template-columns: auto minmax(0,1fr); }
      .radio69-live-volume { grid-column: 1 / -1; max-width: 210px; }
    }
    @media (max-width: 640px) {
      .radio69-live-section { margin-top: 32px; }
      #friss { padding-top: 42px; }
      .radio69-live-card { grid-template-columns: minmax(0,1fr); gap: 20px; padding: 22px 18px; border-radius: 21px; }
      .radio69-live-visual { min-height: 0; flex-direction: row; justify-content: flex-start; gap: 17px; }
      .radio69-live-disc { width: 88px; flex: 0 0 88px; }
      .radio69-live-disc::before { inset: 5px; }
      .radio69-live-disc::after { inset: 12px; }
      .radio69-live-title { font-size: 31px; letter-spacing: -1.2px; }
      .radio69-live-description { font-size: 11px; margin: 11px 0 17px; }
      .radio69-live-pill { font-size: 8px; }
      .radio69-live-channels { gap: 8px; }
      .radio69-live-channel { min-height: 44px; padding-inline: 8px; font-size: 9px; }
      .radio69-live-controls { grid-template-columns: auto minmax(0,1fr); gap: 11px; padding: 11px; }
      .radio69-live-toggle { min-width: 103px; padding-inline: 11px; }
      .radio69-live-volume { grid-column: 1 / -1; max-width: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      .radio69-live-channel, .radio69-live-toggle { transition: none; }
      .radio69-live-channel:hover, .radio69-live-toggle:hover { transform: none; }
      .radio69-live-card[data-playing="true"] .radio69-live-disc,
      .radio69-live-card[data-playing="true"] .radio69-live-pill i { animation: none; }
    }
  `;
  document.head.appendChild(style);

  const player = document.createElement('section');
  player.className = 'page-width radio69-live-section';
  player.id = 'radio69-player';
  player.dataset.radio69WebPlayer = '';
  player.setAttribute('aria-labelledby', 'radio69LiveTitle');
  player.innerHTML = `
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
          <button class="radio69-live-channel" type="button" data-channel="remix" aria-pressed="true"><span class="radio69-live-channel-dot" aria-hidden="true"></span> REMIX</button>
          <button class="radio69-live-channel" type="button" data-channel="hits" aria-pressed="false"><span class="radio69-live-channel-dot" aria-hidden="true"></span> HITS</button>
        </div>
        <div class="radio69-live-controls">
          <button class="radio69-live-toggle" type="button" data-player-toggle aria-label="Rádió69 lejátszás indítása">
            <span class="radio69-live-toggle__icon" data-toggle-icon aria-hidden="true">▶</span>
            <span data-toggle-label>Indítás</span>
          </button>
          <div class="radio69-live-track">
            <strong data-channel-name>Rádió69 Remix</strong>
            <span class="radio69-live-status" data-player-status data-state="loading" role="status" aria-live="polite">Automatikus indítás megkísérlése…</span>
          </div>
          <label class="radio69-live-volume" aria-label="Hangerő beállítása">
            <span aria-hidden="true">🔊</span>
            <input type="range" min="0" max="100" value="80" step="1" data-volume aria-label="Hangerő">
          </label>
        </div>
        <p class="radio69-live-hint" data-autoplay-hint>Az oldal megnyitásakor megpróbáljuk automatikusan elindítani az adást. <strong>Ha a böngésző letiltja, nyomd meg az Indítás gombot.</strong></p>
        <audio preload="auto" playsinline aria-label="Rádió69 élő hangfolyam"></audio>
      </div>
    </div>
  `;
  readingSection.parentNode.insertBefore(player, readingSection);

  const oldNote = document.querySelector('#radio69 .radio-world-note');
  if (oldNote) oldNote.textContent = 'A Rádió69 élő adása a főoldali lejátszóban hallgatható.';

  const card = player.querySelector('.radio69-live-card');
  const audio = player.querySelector('audio');
  const status = player.querySelector('[data-player-status]');
  const channelName = player.querySelector('[data-channel-name]');
  const toggleButton = player.querySelector('[data-player-toggle]');
  const toggleLabel = player.querySelector('[data-toggle-label]');
  const toggleIcon = player.querySelector('[data-toggle-icon]');
  const volumeControl = player.querySelector('[data-volume]');
  const channelButtons = Array.from(player.querySelectorAll('[data-channel]'));
  let activeChannel = 'remix';

  const setStatus = (message, state = 'idle') => {
    status.textContent = message;
    status.dataset.state = state;
  };

  const updatePlayButton = () => {
    const playing = !audio.paused && !audio.ended;
    card.dataset.playing = String(playing);
    toggleLabel.textContent = playing ? 'Szünet' : 'Indítás';
    toggleIcon.textContent = playing ? 'Ⅱ' : '▶';
    toggleButton.setAttribute('aria-label', playing ? 'Rádió69 lejátszás szüneteltetése' : 'Rádió69 lejátszás indítása');
  };

  const startPlayback = async (source = 'manual') => {
    setStatus(source === 'autoplay' ? 'Automatikus indítás…' : 'Kapcsolódás az élő adáshoz…', 'loading');
    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') await playPromise;
      updatePlayButton();
    } catch (error) {
      updatePlayButton();
      if (error && error.name === 'NotAllowedError') {
        setStatus('A böngésző letiltotta az automatikus hangindítást. Nyomd meg az Indítás gombot!', 'blocked');
      } else {
        setStatus('Nem sikerült elindítani az adást. Ellenőrizd a kapcsolatot, majd próbáld újra.', 'error');
      }
    }
  };

  const selectChannel = async (channelId, userInitiated = false) => {
    const next = channels[channelId];
    if (!next) return;

    if (channelId === activeChannel) {
      if (audio.paused || audio.ended) await startPlayback(userInitiated ? 'manual' : 'autoplay');
      return;
    }

    activeChannel = channelId;
    channelButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.channel === channelId));
    });
    channelName.textContent = next.name;
    audio.pause();
    audio.src = next.url;
    audio.load();
    updatePlayButton();
    setStatus(`${next.name} kiválasztva. Kapcsolódás…`, 'loading');

    // A csatornagomb kattintása felhasználói művelet, így a böngésző
    // autoplay-tiltása esetén is megpróbálhatjuk azonnal indítani az új adást.
    if (userInitiated || !audio.paused) await startPlayback('manual');
    else await startPlayback('autoplay');
  };

  channelButtons.forEach((button) => {
    button.addEventListener('click', () => selectChannel(button.dataset.channel, true));
  });

  toggleButton.addEventListener('click', async () => {
    if (audio.paused || audio.ended) {
      await startPlayback('manual');
    } else {
      audio.pause();
      updatePlayButton();
      setStatus('A lejátszás szünetel.', 'idle');
    }
  });

  volumeControl.addEventListener('input', () => {
    audio.volume = Math.max(0, Math.min(1, Number(volumeControl.value) / 100));
  });

  audio.volume = 0.8;
  audio.src = channels.remix.url;
  audio.autoplay = true;
  audio.addEventListener('playing', () => {
    updatePlayButton();
    setStatus('Élő adás szól.', 'playing');
  });
  audio.addEventListener('play', updatePlayButton);
  audio.addEventListener('pause', updatePlayButton);
  audio.addEventListener('waiting', () => setStatus('Kapcsolódás az élő adáshoz…', 'loading'));
  audio.addEventListener('stalled', () => setStatus('Az adatátvitel átmenetileg megakadt. Várakozás…', 'loading'));
  audio.addEventListener('error', () => {
    updatePlayButton();
    setStatus(`A ${channels[activeChannel].name} stream jelenleg nem érhető el. Próbáld újra később.`, 'error');
  });
  audio.addEventListener('volumechange', () => {
    const value = Math.round(audio.volume * 100);
    if (Number(volumeControl.value) !== value) volumeControl.value = String(value);
  });

  updatePlayButton();
  // Hangos automatikus indítási kísérlet az oldal betöltésekor.
  // A modern böngészők ezt felhasználói előzmény vagy kattintás nélkül megtilthatják.
  startPlayback('autoplay');
})();
