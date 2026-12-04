/* Rádió69 × Zsiványok Podcast – kétcsatornás online rádiólejátszó.
 * Telepítés: az index.html végén, a </body> elé töltsd be ezt a fájlt.
 */
(() => {
  'use strict';

  const mount = document.querySelector('#radio69 .radio-world-panel');
  if (!mount || document.querySelector('[data-radio69-web-player]')) return;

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
    .radio69-web-player {
      --r69-player-purple: #b58aff;
      --r69-player-cyan: #62e9f1;
      display: grid;
      grid-template-columns: minmax(0, .9fr) minmax(280px, 1.1fr);
      align-items: center;
      gap: 28px;
      margin-top: 18px;
      padding: clamp(22px, 3.2vw, 34px);
      border: 1px solid rgba(181, 138, 255, .30);
      border-radius: 24px;
      background:
        radial-gradient(ellipse at 2% 100%, rgba(124, 58, 237, .18), transparent 48%),
        radial-gradient(ellipse at 100% 0%, rgba(6, 182, 212, .10), transparent 44%),
        linear-gradient(118deg, #171323, #10121d 76%);
      box-shadow: 0 18px 48px rgba(0,0,0,.18);
    }
    .radio69-web-player__eyebrow {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      margin-bottom: 10px;
      color: #8debf2;
      font-size: 9px;
      font-weight: 900;
      letter-spacing: 1.7px;
      text-transform: uppercase;
    }
    .radio69-web-player__eyebrow::before {
      content: "";
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--r69-player-cyan);
      box-shadow: 0 0 13px rgba(98,233,241,.8);
    }
    .radio69-web-player__title {
      margin: 0;
      color: #fff;
      font: 750 clamp(22px, 2.5vw, 31px)/1.12 var(--font-head, Outfit, sans-serif);
      letter-spacing: -.7px;
    }
    .radio69-web-player__description {
      margin: 10px 0 0;
      color: #a8a6bd;
      font-size: 12px;
      line-height: 1.8;
    }
    .radio69-web-player__right { min-width: 0; }
    .radio69-web-player__channels {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 15px;
    }
    .radio69-web-player__channel {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 9px;
      min-height: 47px;
      padding: 10px 14px;
      border: 1px solid rgba(255,255,255,.13);
      border-radius: 12px;
      color: #c9c5d8;
      background: rgba(255,255,255,.035);
      font: 850 11px/1 var(--font-body, sans-serif);
      letter-spacing: 1px;
      transition: background .2s ease, border-color .2s ease, color .2s ease, transform .2s ease;
      cursor: pointer;
    }
    .radio69-web-player__channel:hover { transform: translateY(-1px); border-color: rgba(181,138,255,.62); color: #fff; }
    .radio69-web-player__channel[aria-pressed="true"] {
      color: #fff;
      border-color: rgba(181,138,255,.78);
      background: linear-gradient(110deg, rgba(124,58,237,.36), rgba(6,182,212,.13));
      box-shadow: inset 0 0 18px rgba(181,138,255,.08), 0 7px 22px rgba(124,58,237,.12);
    }
    .radio69-web-player__channel-dot {
      width: 7px;
      height: 7px;
      flex: 0 0 7px;
      border-radius: 50%;
      background: #77758e;
    }
    .radio69-web-player__channel[aria-pressed="true"] .radio69-web-player__channel-dot {
      background: var(--r69-player-cyan);
      box-shadow: 0 0 10px rgba(98,233,241,.8);
    }
    .radio69-web-player__now-playing {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
      margin-bottom: 11px;
      padding: 12px 14px;
      border: 1px solid rgba(255,255,255,.09);
      border-radius: 12px;
      background: rgba(5,7,15,.38);
    }
    .radio69-web-player__mark {
      display: grid;
      place-items: center;
      width: 37px;
      height: 37px;
      flex: 0 0 37px;
      border: 1px solid rgba(98,233,241,.25);
      border-radius: 11px;
      color: #9cecf1;
      background: rgba(6,182,212,.09);
      font-size: 17px;
    }
    .radio69-web-player__track { min-width: 0; }
    .radio69-web-player__track strong,
    .radio69-web-player__status { display: block; }
    .radio69-web-player__track strong { color: #f8f7ff; font-size: 12px; line-height: 1.35; }
    .radio69-web-player__status { margin-top: 3px; color: #9693ac; font-size: 10px; line-height: 1.45; }
    .radio69-web-player__status[data-state="playing"] { color: #8be8d0; }
    .radio69-web-player__status[data-state="error"] { color: #f4a4b8; }
    .radio69-web-player__audio { display: block; width: 100%; min-width: 0; height: 42px; accent-color: #a78bfa; }
    .radio69-web-player__hint { margin: 8px 0 0; color: #77758e; font-size: 9px; line-height: 1.5; }
    @media (max-width: 760px) {
      .radio69-web-player { grid-template-columns: minmax(0,1fr); gap: 18px; margin-top: 14px; padding: 21px 18px; border-radius: 19px; }
      .radio69-web-player__title { font-size: 25px; }
      .radio69-web-player__description { font-size: 11px; }
      .radio69-web-player__channels { gap: 8px; }
      .radio69-web-player__channel { min-height: 45px; padding-inline: 9px; font-size: 10px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .radio69-web-player__channel { transition: none; }
      .radio69-web-player__channel:hover { transform: none; }
    }
  `;
  document.head.appendChild(style);

  const player = document.createElement('section');
  player.className = 'radio69-web-player';
  player.dataset.radio69WebPlayer = '';
  player.setAttribute('aria-label', 'Rádió69 online rádiólejátszó');
  player.innerHTML = `
    <div class="radio69-web-player__copy">
      <span class="radio69-web-player__eyebrow">ÉLŐ ONLINE RÁDIÓ</span>
      <h3 class="radio69-web-player__title">Tekerj rá a hangulatra!</h3>
      <p class="radio69-web-player__description">Válaszd ki, melyik Rádió69-csatornát szeretnéd hallgatni. A lejátszás indításához nyomd meg a lejátszás gombot.</p>
    </div>
    <div class="radio69-web-player__right">
      <div class="radio69-web-player__channels" role="group" aria-label="Rádiócsatorna kiválasztása">
        <button class="radio69-web-player__channel" type="button" data-channel="remix" aria-pressed="true"><span class="radio69-web-player__channel-dot" aria-hidden="true"></span> REMIX</button>
        <button class="radio69-web-player__channel" type="button" data-channel="hits" aria-pressed="false"><span class="radio69-web-player__channel-dot" aria-hidden="true"></span> HITS</button>
      </div>
      <div class="radio69-web-player__now-playing">
        <span class="radio69-web-player__mark" aria-hidden="true">♫</span>
        <span class="radio69-web-player__track">
          <strong data-channel-name>Rádió69 Remix</strong>
          <span class="radio69-web-player__status" data-player-status data-state="idle" role="status" aria-live="polite">A Remix csatorna kiválasztva.</span>
        </span>
      </div>
      <audio class="radio69-web-player__audio" controls preload="none" playsinline aria-label="Rádió69 élő adás"></audio>
      <p class="radio69-web-player__hint">A lejátszás a gomb megnyomása után indul. A csatornaváltás közben az adás megszakadhat néhány másodpercre.</p>
    </div>
  `;
  mount.insertAdjacentElement('afterend', player);

  // A régi megjegyzés még azt írta, hogy az oldalon nincs rádiólejátszó.
  const oldNote = mount.querySelector('.radio-world-note');
  if (oldNote) oldNote.textContent = 'Élő online adás · Remix és Hits';

  const audio = player.querySelector('audio');
  const status = player.querySelector('[data-player-status]');
  const channelName = player.querySelector('[data-channel-name]');
  const buttons = Array.from(player.querySelectorAll('[data-channel]'));
  let activeChannel = 'remix';

  const setStatus = (message, state = 'idle') => {
    status.textContent = message;
    status.dataset.state = state;
  };

  const selectChannel = async (channelId) => {
    const next = channels[channelId];
    if (!next || channelId === activeChannel) return;

    const resumePlayback = !audio.paused && !audio.ended;
    audio.pause();
    activeChannel = channelId;
    buttons.forEach((button) => {
      const selected = button.dataset.channel === channelId;
      button.setAttribute('aria-pressed', String(selected));
    });
    channelName.textContent = next.name;
    audio.src = next.url;
    audio.load();
    setStatus(`${next.name} kiválasztva.`, 'idle');

    if (resumePlayback) {
      try {
        await audio.play();
      } catch (_) {
        setStatus('A lejátszás nem indult el. Nyomd meg a lejátszás gombot.', 'error');
      }
    }
  };

  buttons.forEach((button) => {
    button.addEventListener('click', () => selectChannel(button.dataset.channel));
  });

  audio.src = channels.remix.url;
  audio.addEventListener('playing', () => setStatus('Élő adás szól.', 'playing'));
  audio.addEventListener('waiting', () => setStatus('Kapcsolódás az élő adáshoz…', 'idle'));
  audio.addEventListener('stalled', () => setStatus('A stream adatátvitele átmenetileg megakadt…', 'idle'));
  audio.addEventListener('pause', () => {
    if (audio.error) return;
    setStatus('A lejátszás szünetel.', 'idle');
  });
  audio.addEventListener('error', () => {
    setStatus(`A ${channels[activeChannel].name} stream jelenleg nem érhető el. Próbáld újra később.`, 'error');
  });
})();
