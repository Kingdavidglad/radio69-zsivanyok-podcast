/* Rádió69 – központi heti műsorrend és eszközönkénti push értesítések. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const scheduleGrid = $('scheduleGrid');
  if (!scheduleGrid) return;
  const statusNode = $('pushStatus');
  const selectedCountNode = $('selectedCount');
  const clearButton = $('clearNotifications');
  const streamsNode = $('continuousStreams');
  const DAYS = [
    { value: 1, name: 'Hétfő' }, { value: 2, name: 'Kedd' }, { value: 3, name: 'Szerda' },
    { value: 4, name: 'Csütörtök' }, { value: 5, name: 'Péntek' }, { value: 6, name: 'Szombat' },
    { value: 0, name: 'Vasárnap' }
  ];
  const TZ = 'Europe/Budapest';
  const pushConfig = window.RADIO69_SHOW_PUSH_CONFIG || {};
  const supabaseConfig = window.RADIO69_SUPABASE_CONFIG || {};
  const functionBase = /^https:\/\/.+\.supabase\.co$/.test(supabaseConfig.url || '')
    ? `${supabaseConfig.url.replace(/\/$/, '')}/functions/v1` : '';
  const publishableKey = String(supabaseConfig.publishableKey || '');
  const STORAGE_KEY = 'radio69-show-push-selection-v1';
  let scheduleData = null;
  let currentSubscription = null;
  let serviceWorkerRegistration = null;
  let selectedShowIds = new Set(readLocalSelection());
  let busyShowIds = new Set();

  function readLocalSelection() {
    try { const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); return Array.isArray(value) ? value.filter(v => typeof v === 'string') : []; }
    catch (_) { return []; }
  }
  function saveLocalSelection() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(selectedShowIds))); } catch (_) { /* storage is optional */ }
  }
  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function setStatus(message, state = 'info') {
    if (!statusNode) return;
    statusNode.textContent = message;
    statusNode.dataset.state = state;
  }
  function seasonIsActive(season, date = new Date()) {
    if (!season?.start || !season?.end) return true;
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, month: '2-digit', day: '2-digit' }).formatToParts(date);
    const values = Object.fromEntries(parts.map(p => [p.type, p.value]));
    const current = `${values.month}-${values.day}`;
    return season.start <= season.end ? current >= season.start && current <= season.end : current >= season.start || current <= season.end;
  }
  async function fetchCentralSchedule() {
    if (!/^https:\/\/.+\.supabase\.co$/.test(supabaseConfig.url || '') || !publishableKey) {
      throw new Error('A központi műsorrend adatbázis-kapcsolata nem érhető el.');
    }
    const baseUrl = supabaseConfig.url.replace(/\/$/, '');
    const headers = { apikey: publishableKey, Accept: 'application/json' };
    if (publishableKey.startsWith('eyJ')) headers.Authorization = `Bearer ${publishableKey}`;
    async function getRows(table, select, order) {
      const query = new URLSearchParams({ select, is_active: 'eq.true', order });
      const response = await fetch(`${baseUrl}/rest/v1/${table}?${query}`, { headers });
      if (!response.ok) throw new Error(`A központi műsorrend lekérése sikertelen (${response.status}).`);
      return response.json();
    }
    const [showRows, slotRows] = await Promise.all([
      getRows('radio69_shows', 'id,title,host,description,season_start,season_end,season_label,is_active,reminder_enabled,reminder_lead_minutes,sort_order', 'sort_order.asc,title.asc'),
      getRows('radio69_schedule_slots', 'id,show_id,day_of_week,start_time,end_time,is_repeat,is_active,sort_order', 'day_of_week.asc,start_time.asc,sort_order.asc')
    ]);
    const shows = {};
    for (const show of showRows || []) {
      shows[show.id] = {
        title: show.title, host: show.host || '', description: show.description || '',
        season: show.season_start && show.season_end ? { start: show.season_start, end: show.season_end, label: show.season_label || '' } : null,
        reminderEnabled: show.reminder_enabled !== false,
        reminderLeadMinutes: Number(show.reminder_lead_minutes ?? 15)
      };
    }
    const activeSlots = (slotRows || []).filter(slot => shows[slot.show_id]);
    if (!activeSlots.length) throw new Error('A központi heti műsorrend még üres.');
    const days = DAYS.map(day => ({
      day: day.value === 0 ? 7 : day.value, name: day.name,
      entries: activeSlots.filter(slot => Number(slot.day_of_week) === day.value).map(slot => ({
        id: slot.id, time: String(slot.start_time).slice(0, 5), showId: slot.show_id, repeat: Boolean(slot.is_repeat)
      }))
    }));
    return { timezone: TZ, shows, days, continuousStreams: [
      { title: 'Rádió 69 Hits', description: 'Folyamatos zenei kínálat, fix műsorkezdési időpont nélkül.' },
      { title: 'Rádió 69 Remix', description: 'Folyamatosan frissülő remix- és zenei kínálat, fix műsorkezdési időpont nélkül.' }
    ] };
  }
  function updateSelectionUi() {
    const count = selectedShowIds.size;
    if (selectedCountNode) selectedCountNode.textContent = `${count} kiválasztott műsor`;
    if (clearButton) clearButton.hidden = count === 0 && !currentSubscription;
    scheduleGrid.querySelectorAll('[data-toggle-show]').forEach(button => {
      const id = button.dataset.toggleShow;
      const isSelected = selectedShowIds.has(id);
      button.setAttribute('aria-pressed', String(isSelected));
      button.classList.toggle('is-selected', isSelected);
      button.disabled = busyShowIds.has(id);
      button.innerHTML = isSelected ? '<span class="bell" aria-hidden="true">✓</span> Értesítés aktív' : '<span class="bell" aria-hidden="true">♧</span> Értesítést kérek';
    });
  }
  function renderSchedule(data) {
    const shows = data.shows || {};
    scheduleGrid.innerHTML = (data.days || []).map(day => {
      const entries = (day.entries || []).map(entry => {
        const show = shows[entry.showId];
        if (!show) return '';
        const notes = [show.host ? `Műsorvezető: ${show.host}` : '', show.description || ''].filter(Boolean);
        const badges = [];
        if (entry.repeat) badges.push('<span class="schedule-entry-badge repeat">Ismétlés</span>');
        if (show.season) badges.push(`<span class="schedule-entry-badge season">Szezonális · ${esc(show.season.label || '')}</span>`);
        if (!seasonIsActive(show.season)) notes.push('Jelenleg szezonon kívül');
        const reminderAllowed = show.reminderEnabled !== false;
        const lead = Math.max(0, Number(show.reminderLeadMinutes ?? 15));
        const reminderButton = reminderAllowed
          ? `<button class="schedule-reminder-toggle${selectedShowIds.has(entry.showId) ? ' is-selected' : ''}" type="button" data-toggle-show="${esc(entry.showId)}" aria-pressed="${String(selectedShowIds.has(entry.showId))}"><span class="bell" aria-hidden="true">${selectedShowIds.has(entry.showId) ? '✓' : '♧'}</span> ${selectedShowIds.has(entry.showId) ? 'Értesítés aktív' : 'Értesítést kérek'}</button>`
          : '<small class="schedule-entry-copy">Értesítés nem engedélyezett</small>';
        const safeId = `${day.name}-${entry.time}-${entry.showId}`.toLowerCase().replace(/[^a-z0-9áéíóöőúüű-]/g, '-');
        return `<li class="schedule-entry" id="${esc(safeId)}"><time class="schedule-entry-time">${esc(entry.time)}</time><div class="schedule-entry-copy"><strong>${esc(show.title)}</strong>${notes.length ? `<small>${esc(notes.join(' · '))}</small>` : ''}${badges.length ? `<div class="schedule-entry-badges">${badges.join('')}</div>` : ''}</div><div class="schedule-reminder-wrap" data-lead="${lead}">${reminderButton}</div></li>`;
      }).join('');
      return `<article class="schedule-day-card"><header class="schedule-day-heading"><h3>${esc(day.name)}</h3><span>${(day.entries || []).length} műsorblokk</span></header><ul class="schedule-entry-list">${entries}</ul></article>`;
    }).join('');
    if (streamsNode) streamsNode.innerHTML = (data.continuousStreams || []).map(stream => `<article class="schedule-stream-card"><span class="schedule-stream-icon" aria-hidden="true">♫</span><div><strong>${esc(stream.title)}</strong><p>${esc(stream.description)}</p></div></article>`).join('');
    updateSelectionUi();
  }
  function base64UrlToUint8Array(value) {
    const base64 = String(value).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
    return Uint8Array.from(raw, c => c.charCodeAt(0));
  }
  function capabilityMessage() {
    if (!window.isSecureContext) return 'Az értesítések csak biztonságos HTTPS-kapcsolaton használhatók.';
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'Ez a böngésző nem támogatja a háttérben érkező webes push értesítéseket.';
    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    if (isIOS && !isStandalone) return 'iPhone-on vagy iPaden először add a Rádió69 oldalt a Főképernyőhöz, majd a megnyitott ikonról kapcsold be az értesítéseket.';
    if (!/^[A-Za-z0-9_-]{80,100}$/.test(pushConfig.vapidPublicKey || '')) return 'A push értesítés szerveroldali kulcsainak beállítása még hátravan.';
    if (!functionBase || !publishableKey) return 'A Supabase értesítési végpont nincs megfelelően beállítva.';
    return '';
  }
  async function getServiceWorkerRegistration() {
    if (serviceWorkerRegistration?.active?.state === 'activated') return serviceWorkerRegistration;
    const registration = await navigator.serviceWorker.register('/radio69-show-push/service-worker.js', { scope: '/radio69-show-push/' });
    const worker = registration.installing || registration.waiting || registration.active;
    if (!worker) throw new Error('A műsorértesítések háttérszolgáltatása nem indult el.');
    if (worker.state !== 'activated' && registration.active?.state !== 'activated') {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => { worker.removeEventListener('statechange', onStateChange); reject(new Error('A háttérszolgáltatás nem aktiválódott.')); }, 15000);
        function onStateChange() {
          if (worker.state === 'activated' || registration.active?.state === 'activated') { clearTimeout(timeout); worker.removeEventListener('statechange', onStateChange); resolve(); }
          else if (worker.state === 'redundant') { clearTimeout(timeout); worker.removeEventListener('statechange', onStateChange); reject(new Error('A háttérszolgáltatás nem indult el.')); }
        }
        worker.addEventListener('statechange', onStateChange); onStateChange();
      });
    }
    if (!registration.active) throw new Error('A műsorértesítések háttérszolgáltatása nem aktív.');
    serviceWorkerRegistration = registration; return registration;
  }
  async function getOrCreateSubscription() {
    const issue = capabilityMessage(); if (issue) throw new Error(issue);
    let permission = Notification.permission;
    if (permission !== 'granted') permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('Az értesítési engedélyt nem kaptuk meg.');
    const registration = await getServiceWorkerRegistration();
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToUint8Array(pushConfig.vapidPublicKey) });
    currentSubscription = subscription; return subscription;
  }
  async function callSubscriptionApi(payload) {
    const response = await fetch(`${functionBase}/radio69-show-subscriptions`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: publishableKey }, body: JSON.stringify(payload) });
    let result = {}; try { result = await response.json(); } catch (_) { /* empty response */ }
    if (!response.ok) throw new Error(result.error || `A szerver ${response.status} hibát jelzett.`);
    return result;
  }
  async function toggleShow(showId) {
    if (!scheduleData?.shows?.[showId] || busyShowIds.has(showId)) return;
    const next = new Set(selectedShowIds); const enabling = !next.has(showId);
    if (enabling) next.add(showId); else next.delete(showId);
    busyShowIds.add(showId); updateSelectionUi();
    try {
      let subscription = currentSubscription;
      if (enabling) subscription = await getOrCreateSubscription();
      if (subscription) await callSubscriptionApi({ action: 'save', subscription: subscription.toJSON(), showIds: Array.from(next) });
      else if (next.size) throw new Error('Nem sikerült létrehozni a böngésző push-előfizetését.');
      selectedShowIds = next; saveLocalSelection();
      const show = scheduleData.shows[showId]; const lead = Math.max(0, Number(show.reminderLeadMinutes ?? 15));
      setStatus(enabling ? `Bekapcsolva: ${show.title}. A jelzés ${lead} perccel az adás kezdése előtt érkezik ezen az eszközön.` : `Kikapcsoltuk a(z) ${show.title} értesítéseit ezen az eszközön.`, 'success');
    } catch (error) { setStatus(error?.message || 'Nem sikerült elmenteni az értesítési beállítást.', 'error'); }
    finally { busyShowIds.delete(showId); updateSelectionUi(); }
  }
  async function clearAllNotifications() {
    if (!selectedShowIds.size && !currentSubscription) return;
    clearButton.disabled = true;
    try {
      let subscription = currentSubscription;
      if (!subscription && 'serviceWorker' in navigator) { const registration = await getServiceWorkerRegistration(); subscription = await registration.pushManager.getSubscription(); }
      if (subscription) { await callSubscriptionApi({ action: 'remove', endpoint: subscription.endpoint }); try { await subscription.unsubscribe(); } catch (_) { /* already removed on server */ } }
      currentSubscription = null; selectedShowIds.clear(); saveLocalSelection(); updateSelectionUi(); setStatus('Az összes műsorértesítést kikapcsoltuk ezen az eszközön.', 'success');
    } catch (error) { setStatus(error?.message || 'Nem sikerült kikapcsolni az értesítéseket.', 'error'); }
    finally { clearButton.disabled = false; }
  }
  async function restoreExistingSelection() {
    const issue = capabilityMessage();
    if (issue && !/kulcsainak beállítása|végpont nincs/i.test(issue)) { setStatus(issue, 'info'); return; }
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !functionBase || !publishableKey) { setStatus(issue || 'Az értesítési szolgáltatás beállítása folyamatban van.', 'info'); return; }
    try {
      const registration = await getServiceWorkerRegistration(); currentSubscription = await registration.pushManager.getSubscription();
      if (!currentSubscription) { setStatus('Válaszd ki a kedvenc műsoraidat, és engedélyezd az értesítéseket.', 'info'); updateSelectionUi(); return; }
      const saved = await callSubscriptionApi({ action: 'load', endpoint: currentSubscription.endpoint });
      if (saved.found) selectedShowIds = new Set((saved.showIds || []).filter(id => scheduleData.shows[id]));
      else if (selectedShowIds.size) await callSubscriptionApi({ action: 'save', subscription: currentSubscription.toJSON(), showIds: Array.from(selectedShowIds) });
      saveLocalSelection(); const count = selectedShowIds.size;
      setStatus(count ? `${count} műsor értesítése aktív ezen az eszközön. A jelzések a műsorokhoz beállított előidővel érkeznek.` : 'A push értesítések engedélyezve vannak. Lent válaszd ki, mely műsorokról kérsz jelzést.', 'success');
      updateSelectionUi();
    } catch (_) { setStatus('A műsorrend megtekinthető, de az értesítési beállításokat most nem sikerült lekérni.', 'info'); }
  }
  scheduleGrid.addEventListener('click', event => { const button = event.target.closest('[data-toggle-show]'); if (button) toggleShow(button.dataset.toggleShow); });
  clearButton?.addEventListener('click', clearAllNotifications);
  (async () => {
    try { scheduleData = await fetchCentralSchedule(); renderSchedule(scheduleData); await restoreExistingSelection(); }
    catch (error) { scheduleGrid.innerHTML = '<div class="schedule-loading">A heti műsorrendet most nem sikerült betölteni. Frissítsd az oldalt, vagy próbáld meg később.</div>'; setStatus(error?.message || 'Hiba történt a műsorrend betöltésekor.', 'error'); }
  })();
})();
