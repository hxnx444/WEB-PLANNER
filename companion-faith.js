/* DIARY75 Companion Mode, Faith & Madina Athan, Azkar, Alarms, Aesthetic Collage & File Organizer */
(function () {
  'use strict';

  const FAITH_KEY = 'diary75_faith_state';
  const ALARMS_KEY = 'diary75_alarms_v1';
  const COLLAGE_KEY = 'diary75_home_collage_v1';
  const DEVICE_MODE_KEY = 'diary75_device_mode';
  const INSTALL_CHECK_KEY = 'diary75_install_checks_v1';
  const ATHAN_DB_NAME = 'diary75_media_db';
  const ATHAN_STORE = 'audio';
  const ATHAN_KEY = 'madina_athan_mp3';

  const CITIES = {
    cairo: { name: 'Cairo, Egypt', lat: 30.0444, lng: 31.2357, tz: 2, method: 'egypt' },
    alex: { name: 'Alexandria, Egypt', lat: 31.2001, lng: 29.9187, tz: 2, method: 'egypt' },
    makkah: { name: 'Makkah, Saudi Arabia', lat: 21.3891, lng: 39.8579, tz: 3, method: 'makkah' },
    madinah: { name: 'Madinah, Saudi Arabia', lat: 24.5247, lng: 39.5692, tz: 3, method: 'makkah' },
    riyadh: { name: 'Riyadh, Saudi Arabia', lat: 24.7136, lng: 46.6753, tz: 3, method: 'makkah' },
    dubai: { name: 'Dubai, UAE', lat: 25.2048, lng: 55.2708, tz: 4, method: 'mwl' },
    amman: { name: 'Amman, Jordan', lat: 31.9454, lng: 35.9284, tz: 3, method: 'mwl' },
    doha: { name: 'Doha, Qatar', lat: 25.2854, lng: 51.5310, tz: 3, method: 'makkah' },
    istanbul: { name: 'Istanbul, Türkiye', lat: 41.0082, lng: 28.9784, tz: 3, method: 'mwl' },
    london: { name: 'London, UK', lat: 51.5074, lng: -0.1278, tz: 0, method: 'mwl' },
    ny: { name: 'New York, USA', lat: 40.7128, lng: -74.0060, tz: -5, method: 'isna' },
    kl: { name: 'Kuala Lumpur, Malaysia', lat: 3.1390, lng: 101.6869, tz: 8, method: 'mwl' },
  };

  const METHODS = {
    egypt: { label: 'Egyptian General Authority', fajr: 19.5, isha: 17.5 },
    makkah: { label: 'Umm al-Qura (Makkah / Madinah)', fajr: 18.5, ishaMin: 90 },
    mwl: { label: 'Muslim World League', fajr: 18, isha: 17 },
    isna: { label: 'ISNA (North America)', fajr: 15, isha: 15 },
    karachi: { label: 'Karachi (Hanafi)', fajr: 18, isha: 18 },
  };

  const PRAYERS = [
    { key: 'fajr', label: 'Fajr', ar: 'الفجر' },
    { key: 'dhuhr', label: 'Dhuhr', ar: 'الظهر' },
    { key: 'asr', label: 'Asr', ar: 'العصر' },
    { key: 'maghrib', label: 'Maghrib', ar: 'المغرب' },
    { key: 'isha', label: 'Isha', ar: 'العشاء' },
  ];

  const AZKAR = {
    morning: [
      { id: 'm1', target: 1, ar: 'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ', en: 'We have entered the morning and the dominion belongs to Allah; all praise is for Allah.' },
      { id: 'm2', target: 3, ar: 'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ', en: 'In the name of Allah, with whose name nothing can cause harm on earth or in heaven.' },
      { id: 'm3', target: 3, ar: 'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ ﷺ نَبِيًّا', en: 'I am pleased with Allah as my Lord, Islam as my faith, and Muhammad ﷺ as His Prophet.' },
      { id: 'm4', target: 3, ar: 'اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي', en: 'O Allah, grant me wellness in my body, hearing, and sight.' },
      { id: 'm5', target: 1, ar: 'يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ أَصْلِحْ لِي شَأْنِي كُلَّهُ وَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ', en: 'O Ever-Living, O Sustainer, in Your mercy I seek relief — set all my affairs right.' },
    ],
    evening: [
      { id: 'e1', target: 1, ar: 'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ', en: 'We have entered the evening and the dominion belongs to Allah.' },
      { id: 'e2', target: 3, ar: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ', en: 'I seek refuge in the perfect words of Allah from the evil of what He created.' },
      { id: 'e3', target: 3, ar: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، عَدَدَ خَلْقِهِ وَرِضَا نَفْسِهِ وَزِنَةَ عَرْشِهِ وَمِدَادَ كَلِمَاتِهِ', en: 'Glory and praise be to Allah as many times as His creation.' },
      { id: 'e4', target: 1, ar: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَافِيَةَ فِي الدُّنْيَا وَالْآخِرَةِ', en: 'O Allah, I ask You for peace and well-being in this life and the next.' },
    ],
    after: [
      { id: 'a1', target: 3, ar: 'أَسْتَغْفِرُ اللَّهَ', en: 'I seek forgiveness from Allah.' },
      { id: 'a2', target: 1, ar: 'اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ', en: 'O Allah, You are Peace and from You comes peace.' },
      { id: 'a3', target: 33, ar: 'سُبْحَانَ اللَّهِ', en: 'Glory be to Allah.' },
      { id: 'a4', target: 33, ar: 'الْحَمْدُ لِلَّهِ', en: 'All praise is due to Allah.' },
      { id: 'a5', target: 34, ar: 'اللَّهُ أَكْبَرُ', en: 'Allah is the Greatest.' },
      { id: 'a6', target: 1, ar: 'اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ', en: 'O Allah, help me remember You, thank You, and worship You well.' },
    ],
  };

  const DEFAULT_COLLAGE = [
    { id: 'c1', src: './assets/pink-porsche.jpg', caption: 'soft life & big drives', tag: 'pink porsche', alt: 'Blush pink Porsche coupe beside cherry blossoms' },
    { id: 'c2', src: './assets/collage-sassy-cat.jpg', caption: 'unbothered & iconic', tag: 'sassy cat', alt: 'Fluffy white sassy cat with pink satin bow and oval sunglasses' },
  ];

  const localDateKey = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  const todayKey = () => (window.DIARY75Core?.localDateString?.() || localDateKey(new Date()));
  const $c = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ===== Safe State Helpers ===== */
  function defaultFaith() {
    return {
      cityKey: 'cairo',
      lat: CITIES.cairo.lat,
      lng: CITIES.cairo.lng,
      tz: CITIES.cairo.tz,
      method: 'egypt',
      cityLabel: CITIES.cairo.name,
      reminders: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true },
      prayersDone: {}, // { 'YYYY-MM-DD': { fajr: true, ... } }
      azkarCounts: {}, // { 'YYYY-MM-DD': { m1: 1, ... } }
      tasbih: { phrase: 'SubhanAllah', count: 0, target: 33 },
      athanName: '',
      updatedAt: 0,
    };
  }
  function readFaith() {
    try {
      const raw = JSON.parse(localStorage.getItem(FAITH_KEY) || '{}');
      return { ...defaultFaith(), ...raw, reminders: { ...defaultFaith().reminders, ...(raw.reminders || {}) }, tasbih: { ...defaultFaith().tasbih, ...(raw.tasbih || {}) } };
    } catch { return defaultFaith(); }
  }
  function saveFaith(next, silent = false) {
    const out = { ...next, updatedAt: silent ? (Number(next.updatedAt) || Date.now()) : Date.now() };
    try { localStorage.setItem(FAITH_KEY, JSON.stringify(out)); } catch {}
    if (!silent) markDirty();
    renderFaith();
    return out;
  }
  function readAlarms() {
    try {
      const arr = JSON.parse(localStorage.getItem(ALARMS_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }
  function saveAlarms(list, silent = false) {
    try { localStorage.setItem(ALARMS_KEY, JSON.stringify(list)); } catch {}
    if (!silent) markDirty();
    renderAlarms();
    renderCompanionViews();
  }
  function readCollage() {
    try {
      const arr = JSON.parse(localStorage.getItem(COLLAGE_KEY) || 'null');
      if (Array.isArray(arr) && arr.length === 2) return arr;
    } catch {}
    return DEFAULT_COLLAGE.map((x) => ({ ...x }));
  }
  function saveCollage(list, silent = false) {
    try { localStorage.setItem(COLLAGE_KEY, JSON.stringify(list)); } catch {}
    if (!silent) markDirty();
    renderHomeCollage();
  }
  function markDirty() {
    try { localStorage.setItem('diary75_extras_updated_at', String(Date.now())); } catch {}
    window.dispatchEvent(new CustomEvent('diary75:extras-changed'));
  }

  /* ===== Astronomical Prayer Time Engine (pure JS, offline-ready) ===== */
  const d2r = (d) => (d * Math.PI) / 180;
  const r2d = (r) => (r * 180) / Math.PI;
  const fixAngle = (a) => a - 360 * Math.floor(a / 360);
  function julianDay(year, month, day) {
    let y = year, m = month;
    if (m <= 2) { y -= 1; m += 12; }
    const A = Math.floor(y / 100);
    const B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5;
  }
  function sunPosition(jd) {
    const D = jd - 2451545.0;
    const g = fixAngle(357.529 + 0.98560028 * D);
    const q = fixAngle(280.459 + 0.98564736 * D);
    const L = fixAngle(q + 1.915 * Math.sin(d2r(g)) + 0.020 * Math.sin(d2r(2 * g)));
    const e = 23.439 - 0.00000036 * D;
    const RA = r2d(Math.atan2(Math.cos(d2r(e)) * Math.sin(d2r(L)), Math.cos(d2r(L)))) / 15;
    const decl = r2d(Math.asin(Math.sin(d2r(e)) * Math.sin(d2r(L))));
    const eqT = q / 15 - (RA - 24 * Math.floor(RA / 24));
    return { decl, eqT };
  }
  function hourAngleForAlt(lat, decl, alt) {
    const cosH = (Math.sin(d2r(alt)) - Math.sin(d2r(lat)) * Math.sin(d2r(decl))) / (Math.cos(d2r(lat)) * Math.cos(d2r(decl)));
    if (cosH > 1) return 0;
    if (cosH < -1) return 12;
    return r2d(Math.acos(cosH)) / 15;
  }
  function fmtHM(hours) {
    const hNorm = ((hours % 24) + 24) % 24;
    let totalMin = Math.round(hNorm * 60);
    if (totalMin >= 1440) totalMin = 0;
    const hh = Math.floor(totalMin / 60);
    const mm = totalMin % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }
  function calculatePrayerTimes(dateObj, lat, lng, tz, methodKey) {
    const method = METHODS[methodKey] || METHODS.egypt;
    const jd = julianDay(dateObj.getFullYear(), dateObj.getMonth() + 1, dateObj.getDate());
    const { decl, eqT } = sunPosition(jd);
    let noon = 12 + tz - lng / 15 - eqT;
    while (noon < 0) noon += 24;
    while (noon >= 24) noon -= 24;
    const fajrH = noon - hourAngleForAlt(lat, decl, -method.fajr);
    const sunriseH = noon - hourAngleForAlt(lat, decl, -0.833);
    const asrAlt = r2d(Math.atan(1 / (1 + Math.tan(d2r(Math.abs(lat - decl))))));
    const asrH = noon + hourAngleForAlt(lat, decl, asrAlt);
    const maghribH = noon + hourAngleForAlt(lat, decl, -0.833);
    const ishaH = method.ishaMin ? maghribH + method.ishaMin / 60 : noon + hourAngleForAlt(lat, decl, -method.isha);
    return {
      fajr: fmtHM(fajrH),
      sunrise: fmtHM(sunriseH),
      dhuhr: fmtHM(noon),
      asr: fmtHM(asrH),
      maghrib: fmtHM(maghribH),
      isha: fmtHM(ishaH),
    };
  }
  function fmt12(hm) {
    if (!hm || !/^\d{2}:\d{2}$/.test(hm)) return hm || '';
    const [h, m] = hm.split(':').map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
  }
  function getNextPrayer(times) {
    const now = new Date();
    const curMin = now.getHours() * 60 + now.getMinutes();
    for (const p of PRAYERS) {
      const [h, m] = times[p.key].split(':').map(Number);
      const pm = h * 60 + m;
      if (pm > curMin) return { ...p, time: times[p.key], minsLeft: pm - curMin };
    }
    const [fh, fm] = times.fajr.split(':').map(Number);
    return { ...PRAYERS[0], time: times.fajr, minsLeft: 1440 - curMin + fh * 60 + fm, tomorrow: true };
  }

  /* ===== IndexedDB Madina Athan Storage (offline, never bloats Firestore) ===== */
  let athanAudioEl = null;
  let activeAthanUrl = null;
  function openAthanDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('IndexedDB unavailable')); return; }
      const req = indexedDB.open(ATHAN_DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(ATHAN_STORE)) req.result.createObjectStore(ATHAN_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function storeAthanBlob(file) {
    const db = await openAthanDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(ATHAN_STORE, 'readwrite');
      tx.objectStore(ATHAN_STORE).put(file, ATHAN_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }
  async function loadAthanBlob() {
    try {
      const db = await openAthanDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(ATHAN_STORE, 'readonly');
        const req = tx.objectStore(ATHAN_STORE).get(ATHAN_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch { return null; }
  }
  async function removeAthanBlob() {
    const db = await openAthanDb();
    return new Promise((resolve) => {
      const tx = db.transaction(ATHAN_STORE, 'readwrite');
      tx.objectStore(ATHAN_STORE).delete(ATHAN_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  }
  function playGentleChime() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const notes = [523.25, 659.25, 783.99, 659.25];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const t = ctx.currentTime + i * 0.28;
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.exponentialRampToValueAtTime(0.16, t + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(t); osc.stop(t + 0.7);
      });
    } catch {}
  }
  async function playAthanOrChime(isPrayer = true) {
    stopAthan();
    try {
      if (navigator.vibrate) navigator.vibrate([220, 120, 220]);
    } catch {}
    if (isPrayer) {
      const blob = await loadAthanBlob();
      if (blob) {
        try {
          activeAthanUrl = URL.createObjectURL(blob);
          athanAudioEl = new Audio(activeAthanUrl);
          athanAudioEl.onended = stopAthan;
          await athanAudioEl.play();
          return 'athan';
        } catch {
          playGentleChime();
          return 'chime';
        }
      }
    }
    playGentleChime();
    return 'chime';
  }
  function stopAthan() {
    if (athanAudioEl) { try { athanAudioEl.pause(); athanAudioEl.currentTime = 0; } catch {} athanAudioEl = null; }
    if (activeAthanUrl) { try { URL.revokeObjectURL(activeAthanUrl); } catch {} activeAthanUrl = null; }
  }

  /* ===== Alarm / Prayer Ring Banner & Scheduler ===== */
  const firedStamp = new Set();
  function showRingBanner(title, subtitle, isPrayer, isBriefing = false) {
    let banner = $c('diaryAlarmBanner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'diaryAlarmBanner';
      banner.className = 'alarm-ring-banner';
      banner.setAttribute('role', 'alertdialog');
      banner.setAttribute('aria-live', 'assertive');
      document.body.appendChild(banner);
    }
    banner.innerHTML = `
      <div class="alarm-ring-body">
        <strong>${isPrayer ? '🕌' : isBriefing ? '✧' : '⏰'} ${esc(title)}</strong>
        <span>${esc(subtitle)}</span>
      </div>
      <div class="alarm-ring-actions">
        ${isBriefing ? '<button type="button" class="btn small primary" id="alarmBriefBtn">Brief me</button>' : ''}
        <button type="button" class="btn small soft" id="alarmSnoozeBtn">Snooze 5m</button>
        <button type="button" class="btn small ${isBriefing ? 'soft' : 'primary'}" id="alarmDismissBtn">Dismiss</button>
      </div>`;
    banner.hidden = false;
    $c('alarmBriefBtn')?.addEventListener('click', () => { stopAthan(); banner.hidden = true; window.DIARY75Friday?.askGamePlan?.(); });
    $c('alarmDismissBtn')?.addEventListener('click', () => { stopAthan(); banner.hidden = true; });
    $c('alarmSnoozeBtn')?.addEventListener('click', () => {
      stopAthan();
      banner.hidden = true;
      setTimeout(() => {
        playAthanOrChime(isPrayer);
        showRingBanner(title, 'Snoozed reminder', isPrayer, isBriefing);
      }, 5 * 60 * 1000);
    });
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try { new Notification(title, { body: subtitle, icon: './icon-192.png' }); } catch {}
    }
  }
  function checkSchedules() {
    try {
      const now = new Date();
      const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const dKey = todayKey();
      const dow = now.getDay(); // 0=Sun..6=Sat
      const isWeekday = dow >= 1 && dow <= 5;

      const faith = readFaith();
      const times = calculatePrayerTimes(now, faith.lat, faith.lng, faith.tz, faith.method);
      for (const p of PRAYERS) {
        const stamp = `prayer:${dKey}:${p.key}`;
        if (faith.reminders[p.key] && times[p.key] === hm && !firedStamp.has(stamp)) {
          firedStamp.add(stamp);
          playAthanOrChime(true);
          showRingBanner(`${p.label} Prayer (${p.ar})`, `${fmt12(times[p.key])} · ${faith.cityLabel}`, true);
        }
      }
      const alarms = readAlarms();
      for (const al of alarms) {
        if (!al || !al.enabled || al.time !== hm) continue;
        if (al.repeat === 'weekdays' && !isWeekday) continue;
        const stamp = `alarm:${dKey}:${al.id}:${hm}`;
        if (!firedStamp.has(stamp)) {
          firedStamp.add(stamp);
          const isBriefing = al.category === 'briefing' || /morning briefing/i.test(String(al.title || ''));
          playAthanOrChime(al.category === 'prayer');
          showRingBanner(al.title || 'Reminder', `${fmt12(al.time)} · ${isBriefing ? 'FRIDAY daily check-in' : (al.category || 'custom')}`, al.category === 'prayer', isBriefing);
          if (al.repeat === 'once') {
            al.enabled = false;
            saveAlarms(alarms, false);
          }
        }
      }
    } catch {
      /* never throw inside background scheduler */
    }
  }
  function toggleMorningBriefingAlarm() {
    const alarms = readAlarms();
    const existing = alarms.find((a) => a && (a.category === 'briefing' || a.id === 'morning_briefing_default'));
    if (existing) {
      existing.enabled = !existing.enabled;
      saveAlarms(alarms);
      window.toast?.(existing.enabled ? `Morning briefing alarm on for ${fmt12(existing.time)}.` : 'Morning briefing alarm paused.');
    } else {
      alarms.push({ id: 'morning_briefing_default', title: 'Morning briefing with FRIDAY', time: '08:00', category: 'briefing', repeat: 'daily', enabled: true });
      saveAlarms(alarms);
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
      window.toast?.('Morning briefing alarm set for 8:00 AM daily. ✧');
    }
  }

  /* ===== Companion Mode (Laptop = Full Studio, Redmi 13 = Simplified Tracker) ===== */
  function getDeviceModePref() {
    try { return localStorage.getItem(DEVICE_MODE_KEY) || 'auto'; } catch { return 'auto'; }
  }
  function isCompanionActive() {
    const pref = getDeviceModePref();
    if (pref === 'companion') return true;
    if (pref === 'full') return false;
    return window.innerWidth <= 820;
  }
  function applyDeviceMode() {
    const active = isCompanionActive();
    document.body.classList.toggle('companion-mode', active);
    const sel = $c('deviceModeSelect');
    if (sel) sel.value = getDeviceModePref();
    renderCompanionViews();
    const curActivePage = document.querySelector('.page.active')?.id?.replace('page-', '') || 'home';
    if (active && !['companion', 'faith', 'track', 'friday', 'settings'].includes(curActivePage)) {
      if (typeof window.go === 'function') window.go('companion');
    } else if (!active && ['companion', 'track'].includes(curActivePage)) {
      if (typeof window.go === 'function') window.go('home');
    }
  }

  /* ===== Render Faith Page ===== */
  let activeAzkarTab = 'morning';
  function computePrayerStreak(prayersDone, dKey) {
    if (!prayersDone || typeof prayersDone !== 'object') return 0;
    const isFullDay = (k) => PRAYERS.every((p) => Boolean(prayersDone[k]?.[p.key]));
    const shift = (base, delta) => {
      const dt = new Date(`${base}T12:00:00`);
      dt.setDate(dt.getDate() + delta);
      return localDateKey(dt);
    };
    let streak = 0;
    let cur = isFullDay(dKey) ? dKey : shift(dKey, -1);
    while (isFullDay(cur) && streak < 365) {
      streak++;
      cur = shift(cur, -1);
    }
    return streak;
  }

  function computeQiblaBearing(lat, lng) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const toDeg = (rad) => (rad * 180) / Math.PI;
    const kLat = toRad(21.4225), kLng = toRad(39.8262);
    const uLat = toRad(Number(lat) || 30.0444), uLng = toRad(Number(lng) || 31.2357);
    const dLng = kLng - uLng;
    const y = Math.sin(dLng);
    const x = Math.cos(uLat) * Math.tan(kLat) - Math.sin(uLat) * Math.cos(dLng);
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
  }

  let qiblaSensorActive = false;
  let lastQiblaBearing = 136;

  function renderFaith() {
    const faith = readFaith();
    const dKey = todayKey();
    const now = new Date();
    const times = calculatePrayerTimes(now, faith.lat, faith.lng, faith.tz, faith.method);
    const next = getNextPrayer(times);
    const doneMap = faith.prayersDone?.[dKey] || {};
    const azkarDay = faith.azkarCounts?.[dKey] || {};
    const prayedToday = PRAYERS.filter((p) => doneMap[p.key]).length;
    const prayerStreak = computePrayerStreak(faith.prayersDone, dKey);

    const streakEl = $c('faithPrayerStreak');
    if (streakEl) {
      streakEl.textContent = prayerStreak
        ? `${prayedToday}/5 prayed today · ${prayerStreak}-day full streak ♡`
        : `${prayedToday}/5 prayed today`;
    }

    const nextEl = $c('faithNextPrayer');
    if (nextEl) {
      const hrs = Math.floor(next.minsLeft / 60);
      const mins = next.minsLeft % 60;
      nextEl.innerHTML = `
        <div class="faith-next-kicker">Next prayer · ${esc(faith.cityLabel)}</div>
        <div class="faith-next-main">
          <strong>${esc(next.label)} <span class="ar-label" dir="rtl">${esc(next.ar)}</span></strong>
          <span class="faith-next-time">${fmt12(next.time)}</span>
        </div>
        <div class="faith-next-count">${next.tomorrow ? 'Tomorrow · ' : ''}in ${hrs ? `${hrs}h ` : ''}${mins}m · Sunrise ${fmt12(times.sunrise)}</div>`;
    }

    const listEl = $c('faithPrayerList');
    if (listEl) {
      listEl.innerHTML = PRAYERS.map((p) => {
        const isDone = Boolean(doneMap[p.key]);
        const remOn = Boolean(faith.reminders[p.key]);
        return `<div class="prayer-row${isDone ? ' is-done' : ''}">
          <label class="prayer-check-wrap">
            <input class="check" type="checkbox" ${isDone ? 'checked' : ''} data-prayer-done="${p.key}" aria-label="Mark ${p.label} prayed">
            <span class="prayer-name"><strong>${p.label}</strong> <span class="ar-label" dir="rtl">${p.ar}</span></span>
          </label>
          <span class="prayer-time">${fmt12(times[p.key])}</span>
          <button type="button" class="prayer-bell-btn${remOn ? ' is-on' : ''}" data-prayer-bell="${p.key}" aria-pressed="${remOn}" aria-label="Toggle ${p.label} Athan reminder">${remOn ? '🔔' : '🔕'}</button>
        </div>`;
      }).join('');
      listEl.querySelectorAll('[data-prayer-done]').forEach((cb) => {
        cb.addEventListener('change', (e) => {
          const f = readFaith();
          f.prayersDone = f.prayersDone || {};
          f.prayersDone[dKey] = { ...(f.prayersDone[dKey] || {}), [e.target.dataset.prayerDone]: e.target.checked };
          saveFaith(f);
        });
      });
      listEl.querySelectorAll('[data-prayer-bell]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const f = readFaith();
          const k = btn.dataset.prayerBell;
          f.reminders[k] = !f.reminders[k];
          saveFaith(f);
          if (f.reminders[k] && typeof Notification !== 'undefined' && Notification.permission === 'default') {
            Notification.requestPermission().catch(() => {});
          }
        });
      });
    }

    // Azkar list & visual progress ring
    const azkarEl = $c('faithAzkarList');
    if (azkarEl) {
      const items = AZKAR[activeAzkarTab] || AZKAR.morning;
      const doneAzkar = items.filter((z) => Number(azkarDay[z.id] || 0) >= z.target).length;
      const totalAzkar = Math.max(1, items.length);
      const circ = 113.1;
      const arc = $c('faithAzkarRingArc');
      const rTxt = $c('faithAzkarRingText');
      if (arc) arc.style.strokeDashoffset = String(circ * (1 - doneAzkar / totalAzkar));
      if (rTxt) rTxt.textContent = `${doneAzkar}/${items.length}`;
      azkarEl.innerHTML = items.map((z) => {
        const count = Number(azkarDay[z.id] || 0);
        const complete = count >= z.target;
        return `<article class="azkar-card${complete ? ' is-done' : ''}" data-azkar-id="${z.id}" data-azkar-target="${z.target}">
          <p class="azkar-ar" dir="rtl" lang="ar">${esc(z.ar)}</p>
          <p class="azkar-en">${esc(z.en)}</p>
          <div class="azkar-foot">
            <span class="meta-text">${count} / ${z.target}</span>
            <button type="button" class="btn small ${complete ? 'soft' : 'primary'}" data-azkar-tap="${z.id}">${complete ? '✓ Completed' : 'Count ＋1'}</button>
          </div>
        </article>`;
      }).join('');
      azkarEl.querySelectorAll('[data-azkar-tap]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const f = readFaith();
          const id = btn.dataset.azkarTap;
          const card = btn.closest('[data-azkar-target]');
          const target = Number(card?.dataset.azkarTarget || 1);
          f.azkarCounts = f.azkarCounts || {};
          const day = { ...(f.azkarCounts[dKey] || {}) };
          day[id] = Math.min(target, (Number(day[id]) || 0) + 1);
          f.azkarCounts[dKey] = day;
          if (navigator.vibrate) try { navigator.vibrate(15); } catch {}
          saveFaith(f);
        });
      });
    }

    // Quran bookmark & daily goal
    const qState = faith.quran && typeof faith.quran === 'object' ? faith.quran : { page: 1, dailyGoal: 4, log: {} };
    const qPage = Math.max(1, Math.min(604, Number(qState.page) || 1));
    const qGoal = Math.max(1, Math.min(100, Number(qState.dailyGoal) || 4));
    const qToday = Math.max(0, Number(qState.log?.[dKey]) || 0);
    const qJuz = Math.min(30, Math.ceil(qPage / 20));
    const qPct = Math.round((qPage / 604) * 100);
    if ($c('quranPageLabel')) $c('quranPageLabel').textContent = `Page ${qPage} / 604`;
    if ($c('quranJuzMeta')) $c('quranJuzMeta').textContent = `Juz ${qJuz} · ${qPct}%`;
    if ($c('quranTodayMeta')) $c('quranTodayMeta').textContent = `${qToday} / ${qGoal} pages today`;
    if ($c('quranTodayBar')) $c('quranTodayBar').style.width = `${Math.min(100, Math.round((qToday / qGoal) * 100))}%`;
    if ($c('quranPageInput')) $c('quranPageInput').value = String(qPage);
    if ($c('quranGoalSelect')) $c('quranGoalSelect').value = String(qGoal);

    // Qibla compass bearing
    lastQiblaBearing = Math.round(computeQiblaBearing(faith.lat, faith.lng));
    if ($c('qiblaBearingLabel')) $c('qiblaBearingLabel').textContent = `${lastQiblaBearing}° from North`;
    if ($c('qiblaCityHint') && !qiblaSensorActive) {
      $c('qiblaCityHint').textContent = `${faith.cityLabel || 'Current location'} · Tap Live compass on phone to rotate.`;
    }
    if (!qiblaSensorActive && $c('qiblaNeedle')) {
      $c('qiblaNeedle').style.transform = `rotate(${lastQiblaBearing}deg)`;
    }

    // Tasbih
    const tPhrase = $c('tasbihPhrase'), tCount = $c('tasbihCount');
    if (tPhrase) tPhrase.textContent = faith.tasbih?.phrase || 'SubhanAllah';
    if (tCount) tCount.textContent = `${Number(faith.tasbih?.count || 0)} / ${Number(faith.tasbih?.target || 33)}`;

    // City & Method selects
    const citySel = $c('faithCitySelect'), methodSel = $c('faithMethodSelect'), athanLabel = $c('faithAthanStatus');
    if (citySel && CITIES[faith.cityKey]) citySel.value = faith.cityKey;
    if (methodSel) methodSel.value = faith.method || 'egypt';
    if (athanLabel) {
      athanLabel.textContent = faith.athanName
        ? `Offline Madina Athan ready: ${faith.athanName}`
        : 'Using soft built-in chime · upload your Madina Athan MP3 below for offline playback.';
    }

    // Home Next Prayer glance card
    const hfg = $c('homeFaithGlanceBody');
    if (hfg) {
      const doneCount = PRAYERS.filter((p) => doneMap[p.key]).length;
      const hrs = Math.floor(next.minsLeft / 60), mins = next.minsLeft % 60;
      const leftStr = `${hrs ? `${hrs}h ` : ''}${mins}m`;
      hfg.innerHTML = `<strong>${esc(next.label)} · ${fmt12(next.time)}</strong><span class="meta-text">in ${leftStr} · ${esc(faith.cityLabel)} · ${doneCount}/5 prayed</span>`;
    }

    renderCompanionViews();
  }

  /* ===== Render Alarms ===== */
  function renderAlarms() {
    const alarms = readAlarms().sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
    const html = alarms.length
      ? alarms.map((al) => {
          const safeId = esc(al.id);
          return `<div class="alarm-row${al.enabled ? '' : ' is-off'}">
            <div class="alarm-info">
              <strong>${fmt12(al.time)}</strong>
              <span>${esc(al.title)} · ${esc(al.category || 'custom')} · ${esc(al.repeat || 'daily')}</span>
            </div>
            <div class="alarm-row-actions">
              <button type="button" class="btn small ${al.enabled ? 'primary' : 'soft'}" data-alarm-toggle="${safeId}" aria-pressed="${Boolean(al.enabled)}">${al.enabled ? 'On' : 'Off'}</button>
              <button type="button" class="iconbtn" data-alarm-del="${safeId}" aria-label="Delete alarm ${esc(al.title)}">✕</button>
            </div>
          </div>`;
        }).join('')
      : '<div class="empty">No alarms yet. Add a workout reminder, Fajr backup, or study sprint below.</div>';

    ['faithAlarmList', 'companionAlarmList'].forEach((id) => {
      const el = $c(id);
      if (!el) return;
      el.innerHTML = html;
      el.querySelectorAll('[data-alarm-toggle]').forEach((b) => {
        b.addEventListener('click', () => {
          const list = readAlarms();
          const hit = list.find((x) => x.id === b.dataset.alarmToggle);
          if (hit) { hit.enabled = !hit.enabled; saveAlarms(list); }
        });
      });
      el.querySelectorAll('[data-alarm-del]').forEach((b) => {
        b.addEventListener('click', () => {
          saveAlarms(readAlarms().filter((x) => x.id !== b.dataset.alarmDel));
        });
      });
    });
    const briefBtn = $c('morningBriefingAlarmBtn');
    if (briefBtn) {
      const ba = alarms.find((a) => a && (a.category === 'briefing' || a.id === 'morning_briefing_default'));
      const on = Boolean(ba?.enabled);
      briefBtn.classList.toggle('primary', on);
      briefBtn.classList.toggle('soft', !on);
      briefBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      briefBtn.textContent = on ? '✧ 8:00 AM briefing on' : '＋ 8:00 AM briefing';
    }
  }

  /* ===== Render Redmi 13 Simplified Companion Hub ===== */
  function renderCompanionViews() {
    const data = window.DIARY75?.getData?.() || { tasks: [], events: [], assessments: [], workouts: [] };
    const dKey = todayKey();
    const faith = readFaith();
    const times = calculatePrayerTimes(new Date(), faith.lat, faith.lng, faith.tz, faith.method);
    const next = getNextPrayer(times);

    // Mini next-prayer banner on Companion Today
    const mp = $c('companionPrayerStrip');
    if (mp) {
      const hrs = Math.floor(next.minsLeft / 60), mins = next.minsLeft % 60;
      mp.innerHTML = `<div><strong>${next.label} · ${fmt12(next.time)}</strong><span>in ${hrs ? `${hrs}h ` : ''}${mins}m · ${esc(faith.cityLabel)}</span></div><button type="button" class="btn small soft" onclick="go('faith')">Faith →</button>`;
    }

    // Upcoming FRIDAY events & tasks (next 7 days)
    const upEl = $c('companionUpcomingList');
    if (upEl) {
      const addDays = window.DIARY75Core?.addLocalDays || ((d) => d);
      const end = addDays(dKey, 7);
      const items = [
        ...(data.tasks || []).filter((t) => !t.done && (!t.date || (t.date >= dKey && t.date <= end))).map((t) => ({ kind: 'Task', title: t.title, date: t.date || dKey, time: t.time || '', id: t.id, done: false })),
        ...(data.events || []).filter((e) => e.date >= dKey && e.date <= end).map((e) => ({ kind: 'Event', title: e.title, date: e.date, time: e.time || '', id: e.id })),
        ...(data.assessments || []).filter((a) => !a.done && a.date >= dKey && a.date <= end).map((a) => ({ kind: 'Uni', title: a.title, date: a.date, time: '', id: a.id })),
      ].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)).slice(0, 8);
      upEl.innerHTML = items.length
        ? items.map((it) => `<div class="companion-item-row">
            <div>
              <strong>${esc(it.title)}</strong>
              <span class="meta-text">${it.kind} · ${esc(it.date)}${it.time ? ` · ${fmt12(it.time)}` : ''}</span>
            </div>
            ${it.kind === 'Task' ? `<button type="button" class="btn small soft" onclick="toggleTask('${esc(it.id)}')">✓</button>` : ''}
          </div>`).join('')
        : '<div class="empty">Clear skies ahead — use Quick Capture above or ask FRIDAY.</div>';
    }

    // Companion Track page + Today mini-habits + water count
    const wMeta = $c('compWaterMeta');
    if (wMeta) {
      let curWater = 0;
      try { curWater = Number(JSON.parse(localStorage.getItem('diary75_wellness') || '{}')[dKey]?.water) || 0; } catch {}
      wMeta.textContent = `${Math.max(0, Math.min(8, curWater))} / 8 cups`;
    }
    const habitTargets = [$c('companionHabitsList'), $c('companionTodayHabits')].filter(Boolean);
    if (habitTargets.length && window.DIARY75?.readHabits) {
      const habits = window.DIARY75.readHabits() || [];
      const hHtml = habits.length
        ? habits.map((h) => {
            const done = Boolean(h?.days?.[dKey]);
            return `<button type="button" class="companion-habit-btn${done ? ' is-done' : ''}" data-comp-habit="${esc(h.id)}">
              <span>${done ? '✓' : '○'}</span>
              <span>${esc(h.title)}</span>
            </button>`;
          }).join('')
        : '<div class="empty">Add a daily habit in Track or on your laptop.</div>';
      habitTargets.forEach((el) => {
        el.innerHTML = el.id === 'companionTodayHabits' && habits.length > 4
          ? habits.slice(0, 4).map((h) => {
              const done = Boolean(h?.days?.[dKey]);
              return `<button type="button" class="companion-habit-btn${done ? ' is-done' : ''}" data-comp-habit="${esc(h.id)}"><span>${done ? '✓' : '○'}</span><span>${esc(h.title)}</span></button>`;
            }).join('')
          : hHtml;
        el.querySelectorAll('[data-comp-habit]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const list = window.DIARY75.readHabits() || [];
            const h = list.find((x) => x.id === btn.dataset.compHabit);
            if (!h) return;
            h.days = h.days || {};
            h.days[dKey] = !h.days[dKey];
            window.DIARY75.saveHabits(list);
            if (navigator.vibrate) try { navigator.vibrate(12); } catch {}
            renderCompanionViews();
          });
        });
      });
    }

    // Companion Mood selection sync
    let curMood = '';
    try { curMood = JSON.parse(localStorage.getItem('diary75_intentions') || '{}')[dKey]?.mood || ''; } catch {}
    document.querySelectorAll('[data-comp-mood]').forEach((b) => {
      b.classList.toggle('active', b.dataset.compMood === curMood);
    });
  }

  /* ===== Render Home Aesthetic Photo Collage ===== */
  function renderHomeCollage() {
    const grid = $c('homeCollageGrid');
    if (!grid) return;
    const tiles = readCollage();
    grid.innerHTML = tiles.map((t, idx) => `
      <figure class="collage-tile collage-tile-${idx + 1}" data-collage-idx="${idx}">
        <div class="collage-img-wrap">
          <img src="${esc(t.src)}" alt="${esc(t.alt || t.caption || 'Aesthetic collage frame')}" loading="lazy">
          <button type="button" class="collage-swap-btn no-print" data-collage-swap="${idx}" aria-label="Replace collage photo ${idx + 1}" title="Swap with your own photo">✎</button>
        </div>
        <figcaption class="collage-cap">
          <span class="handwritten-note">${esc(t.caption)}</span>
          <span class="collage-meta">${esc(t.tag || '')}</span>
        </figcaption>
      </figure>`).join('');
    grid.querySelectorAll('[data-collage-swap]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.collageSwap);
        openCollageEditor(idx);
      });
    });
  }
  function openCollageEditor(idx) {
    const tiles = readCollage();
    const cur = tiles[idx] || DEFAULT_COLLAGE[idx];
    const modal = $c('collageEditModal');
    if (!modal) return;
    modal.dataset.idx = String(idx);
    if ($c('collageCapInput')) $c('collageCapInput').value = cur.caption || '';
    if ($c('collageTagInput')) $c('collageTagInput').value = cur.tag || '';
    modal.classList.add('show');
  }

  /* ===== Universal File Upload, Camera Attach & FRIDAY AI Organizer ===== */
  let pendingOrgTarget = 'resources';
  let activeDrivePickerTarget = 'resources';

  async function fileToBase64Resized(file) {
    return new Promise((resolve, reject) => {
      const mime = (file.type || '').toLowerCase();
      if (mime.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = (ev) => {
          const img = new Image();
          img.onload = () => {
            const maxW = 1400, scale = Math.min(1, maxW / Math.max(img.width, 1));
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            const outMime = mime === 'image/png' ? 'image/png' : 'image/jpeg';
            const dataUrl = canvas.toDataURL(outMime, 0.84);
            resolve({ name: file.name || 'camera-note.jpg', mimeType: outMime, data: dataUrl.split(',')[1] || '' });
          };
          img.onerror = () => reject(new Error('Could not read that image.'));
          img.src = ev.target.result;
        };
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      } else {
        if (file.size > 7 * 1024 * 1024) { reject(new Error('Keep instant analysis files under 7 MB (or upload larger files directly to Google Drive).')); return; }
        const reader = new FileReader();
        reader.onload = (ev) => resolve({
          name: file.name || 'document',
          mimeType: mime || 'application/octet-stream',
          data: String(ev.target.result || '').split(',')[1] || '',
        });
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      }
    });
  }

  function buildLocalFileOrganizerPrefill(att) {
    const rawName = String(att?.name || 'Uploaded file').trim();
    const baseTitle = rawName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || rawName;
    const lower = rawName.toLowerCase();
    const category = /\b(syllabus|lecture|exam|quiz|assignment|lab|uni|course|notes|study)\b/.test(lower)
      ? 'Uni'
      : /\b(cv|resume|cover|career|job|portfolio)\b/.test(lower)
        ? 'Career'
        : /\b(inspo|mood|vision|design)\b/.test(lower)
          ? 'Inspiration'
          : 'Other';
    let summary = 'Opened in local file organizer (server AI file extraction is disabled in Cloudflare Worker free mode — edit details below or tap "Ask FRIDAY about this" to attach in chat).';
    try {
      const isText = /^text\/|json|csv|markdown/i.test(String(att?.mimeType || '')) || /\.(txt|md|csv|json)$/i.test(lower);
      if (isText && att?.data) {
        const decoded = atob(String(att.data).slice(0, 12000)).replace(/\s+/g, ' ').trim().slice(0, 260);
        if (decoded) summary = `${decoded}${decoded.length >= 260 ? '…' : ''}`;
      }
    } catch {}
    return {
      title: baseTitle.slice(0, 120),
      category,
      subject: '',
      folder: '',
      tags: [],
      summary,
      keyPoints: ['Local organizer prefill only (server AI file extraction is unavailable on free Cloudflare Worker).'],
      extractedDeadlines: [],
    };
  }

  async function analyzeAndOrganizeFile(att, rawFile = null, driveLink = '') {
    const modal = $c('fileOrganizerModal');
    const body = $c('fileOrganizerBody');
    if (!modal || !body) return;
    body.innerHTML = `<div class="empty">✧ FRIDAY is reading <strong>${esc(att.name)}</strong> (even non-text media)…</div>`;
    modal.classList.add('show');

    try {
      const serverSt = window.DIARY75Friday?.getServerStatus?.() || null;
      const workerNoAnalyze = Boolean(serverSt?.workerMode || serverSt?.mode === 'worker' || serverSt?.analyzeFileReady === false);
      let result;
      if (workerNoAnalyze) {
        result = buildLocalFileOrganizerPrefill(att);
      } else {
        const callAnalyze = async (forceRefresh = false) => {
          const token = await window.DIARY75.getIdToken(forceRefresh);
          const analyzeUrl = window.DIARY75Core?.fridayApiUrl?.('/api/friday/analyze-file') || '/api/friday/analyze-file';
          return fetch(analyzeUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ name: att.name, mimeType: att.mimeType, data: att.data }),
          });
        };
        let resp = await callAnalyze(false);
        if (resp.status === 401) resp = await callAnalyze(true);
        result = await resp.json().catch(() => ({}));
        if (!resp.ok) throw new Error(result?.error || 'Could not analyze file right now.');
      }

      const dlHtml = (result.extractedDeadlines || []).length
        ? `<div class="org-deadlines"><strong>Extracted Uni deadlines (${result.extractedDeadlines.length})</strong>${result.extractedDeadlines.map((d) => `<div class="meta-text">• ${esc(d.title)} — ${esc(d.date)} (${esc(d.type || 'Deadline')})</div>`).join('')}</div>`
        : '';
      const ptsHtml = (result.keyPoints || []).length
        ? `<ul class="org-points">${result.keyPoints.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`
        : '';

      body.innerHTML = `
        <div class="org-result">
          <label class="sub">Title<input class="field" id="orgTitleInput" value="${esc(result.title || att.name)}"></label>
          <div class="formgrid">
            <label class="sub">Category
              <select class="field" id="orgCatInput">
                ${['Uni', 'Learning', 'Career', 'Inspiration', 'Tools', 'Personal', 'Drive', 'Other'].map((c) => `<option value="${c}"${c === result.category ? ' selected' : ''}>${c}</option>`).join('')}
              </select>
            </label>
            <label class="sub">Subject / Folder<input class="field" id="orgFolderInput" value="${esc(result.subject || result.folder || '')}"></label>
          </div>
          <label class="sub">Tags (comma separated)<input class="field" id="orgTagsInput" value="${esc((result.tags || []).join(', '))}"></label>
          <label class="sub">FRIDAY Summary &amp; Notes<textarea class="field" id="orgNotesInput" rows="3">${esc(result.summary || '')}</textarea></label>
          ${ptsHtml}
          ${dlHtml}
          <div class="modalactions" style="justify-content:space-between;flex-wrap:wrap">
            <button type="button" class="btn soft" id="orgSendFridayBtn">Ask FRIDAY about this</button>
            <div class="toolbar">
              ${rawFile && window.DIARY75Integrations?.hasGoogleToken?.() ? `<button type="button" class="btn soft" id="orgSaveDriveBtn">Save to Drive + Resources</button>` : ''}
              <button type="button" class="btn primary" id="orgSaveResBtn">Save to Resources</button>
            </div>
          </div>
        </div>`;

      const commitResource = (urlOverride = '') => {
        const data = window.DIARY75.getData();
        const item = {
          id: `res_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          title: ($c('orgTitleInput')?.value || att.name).trim(),
          category: $c('orgCatInput')?.value || 'Other',
          subject: ($c('orgFolderInput')?.value || '').trim(),
          folder: ($c('orgFolderInput')?.value || '').trim(),
          tags: ($c('orgTagsInput')?.value || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 8),
          url: window.DIARY75Core?.safeExternalUrl?.(urlOverride || driveLink || '') || '',
          status: 'Saved',
          pinned: 'No',
          notes: ($c('orgNotesInput')?.value || '').trim(),
          source: driveLink ? 'drive' : 'upload',
          updatedAt: Date.now(),
        };
        data.resources.push(item);
        const existingAssessmentKeys = new Set(
          (data.assessments || []).map((a) => `${String(a.title || '').trim().toLowerCase()}|${String(a.date || '').trim()}`)
        );
        let addedDeadlines = 0;
        for (const d of (result.extractedDeadlines || [])) {
          const cleanTitle = String(d?.title || '').trim().slice(0, 140);
          const cleanDate = String(d?.date || '').trim();
          const key = `${cleanTitle.toLowerCase()}|${cleanDate}`;
          if (cleanTitle && /^\d{4}-\d{2}-\d{2}$/.test(cleanDate) && !existingAssessmentKeys.has(key)) {
            existingAssessmentKeys.add(key);
            data.assessments.push({
              id: `ass_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
              title: cleanTitle,
              subject: String(d.subject || item.subject || '').slice(0, 80),
              date: cleanDate,
              type: ['Exam', 'Quiz', 'Assignment', 'Project', 'Deadline'].includes(d.type) ? d.type : 'Deadline',
              done: false,
              notes: `Extracted by FRIDAY from ${item.title}`,
              updatedAt: Date.now(),
            });
            addedDeadlines++;
          }
        }
        window.DIARY75.replaceData(data);
        modal.classList.remove('show');
        if (typeof window.toast === 'function') window.toast(`Saved "${item.title}" to Resources${addedDeadlines ? ` + ${addedDeadlines} Uni deadline(s)` : ''}.`);
      };

      $c('orgSaveResBtn')?.addEventListener('click', () => commitResource());
      $c('orgSaveDriveBtn')?.addEventListener('click', async () => {
        try {
          const uploaded = await window.DIARY75Integrations.uploadFileToDrive(rawFile);
          commitResource(uploaded?.file?.webViewLink || '');
        } catch (err) {
          if (typeof window.toast === 'function') window.toast(err.message);
        }
      });
      $c('orgSendFridayBtn')?.addEventListener('click', () => {
        modal.classList.remove('show');
        window.DIARY75Friday?.attachExternalFile?.(att);
      });
    } catch (err) {
      body.innerHTML = `<div class="empty">${esc(err.message || 'Sign in first so FRIDAY can analyze and organize files.')}<div style="margin-top:12px"><button type="button" class="btn soft" id="orgFallbackAttachBtn">Attach directly to FRIDAY</button></div></div>`;
      $c('orgFallbackAttachBtn')?.addEventListener('click', () => {
        modal.classList.remove('show');
        window.DIARY75Friday?.attachExternalFile?.(att);
      });
    }
  }

  async function openDrivePicker(target = 'resources') {
    activeDrivePickerTarget = target;
    const modal = $c('drivePickerModal');
    const list = $c('drivePickerList');
    if (!modal || !list) return;
    modal.classList.add('show');
    if (!window.DIARY75Integrations?.hasGoogleToken?.()) {
      list.innerHTML = `<div class="empty">Connect Google Drive first to browse your files.<div style="margin-top:12px"><button type="button" class="btn primary" id="drivePickerConnectBtn">Connect Google</button></div></div>`;
      $c('drivePickerConnectBtn')?.addEventListener('click', async () => {
        try {
          await window.DIARY75Integrations.connectGoogle();
          openDrivePicker(target);
        } catch (err) {
          list.innerHTML = `<div class="empty">${esc(err.message)}</div>`;
        }
      });
      return;
    }
    list.innerHTML = '<div class="empty">Loading your Google Drive files…</div>';
    try {
      const q = $c('drivePickerSearch')?.value || '';
      const files = await window.DIARY75Integrations.searchDriveFiles(q);
      if (!files.length) {
        list.innerHTML = '<div class="empty">No matching Drive files found.</div>';
        return;
      }
      list.innerHTML = files.map((f) => `<div class="drive-pick-row">
        <div>
          <strong>${esc(f.name)}</strong>
          <span class="meta-text">${esc((f.mimeType || '').replace(/^application\/vnd\.google-apps\./, 'Google '))}</span>
        </div>
        <button type="button" class="btn small primary" data-pick-id="${esc(f.id)}" data-pick-name="${esc(f.name)}" data-pick-mime="${esc(f.mimeType || '')}" data-pick-url="${esc(f.webViewLink || '')}">${activeDrivePickerTarget === 'friday' ? 'Attach' : 'Organize'}</button>
      </div>`).join('');
      list.querySelectorAll('[data-pick-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          btn.disabled = true; btn.textContent = 'Reading…';
          try {
            const payload = await window.DIARY75Integrations.downloadDriveFileBase64(btn.dataset.pickId, btn.dataset.pickMime);
            const att = { name: btn.dataset.pickName, mimeType: payload.mimeType, data: payload.data };
            modal.classList.remove('show');
            if (activeDrivePickerTarget === 'friday') window.DIARY75Friday?.attachExternalFile?.(att);
            else analyzeAndOrganizeFile(att, null, btn.dataset.pickUrl);
          } catch (err) {
            if (typeof window.toast === 'function') window.toast(err.message);
            btn.disabled = false; btn.textContent = 'Retry';
          }
        });
      });
    } catch (err) {
      list.innerHTML = `<div class="empty">${esc(err.message)}</div>`;
    }
  }

  /* ===== Installation Guide Checkboxes ===== */
  function initInstallGuide() {
    let checks = {};
    try { checks = JSON.parse(localStorage.getItem(INSTALL_CHECK_KEY) || '{}'); } catch {}
    document.querySelectorAll('[data-install-check]').forEach((cb) => {
      const k = cb.dataset.installCheck;
      cb.checked = Boolean(checks[k]);
      cb.addEventListener('change', () => {
        checks[k] = cb.checked;
        try { localStorage.setItem(INSTALL_CHECK_KEY, JSON.stringify(checks)); } catch {}
      });
    });
    document.querySelectorAll('[data-install-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.installTab;
        document.querySelectorAll('[data-install-tab]').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('[data-install-panel]').forEach((p) => { p.hidden = p.dataset.installPanel !== target; });
      });
    });
  }

  /* ===== Wire UI Events ===== */
  function initEvents() {
    // Device mode toggle
    $c('deviceModeSelect')?.addEventListener('change', (e) => {
      try { localStorage.setItem(DEVICE_MODE_KEY, e.target.value); } catch {}
      applyDeviceMode();
    });
    window.addEventListener('resize', () => {
      if (getDeviceModePref() === 'auto') applyDeviceMode();
    });

    // Faith controls
    $c('faithCitySelect')?.addEventListener('change', (e) => {
      const c = CITIES[e.target.value];
      if (!c) return;
      const f = readFaith();
      Object.assign(f, { cityKey: e.target.value, cityLabel: c.name, lat: c.lat, lng: c.lng, tz: c.tz, method: c.method });
      saveFaith(f);
    });
    $c('faithMethodSelect')?.addEventListener('change', (e) => {
      const f = readFaith(); f.method = e.target.value; saveFaith(f);
    });
    $c('faithGpsBtn')?.addEventListener('click', () => {
      if (!navigator.geolocation) { window.toast?.('Location unavailable on this browser.'); return; }
      navigator.geolocation.getCurrentPosition((pos) => {
        const f = readFaith();
        f.lat = Number(pos.coords.latitude.toFixed(4));
        f.lng = Number(pos.coords.longitude.toFixed(4));
        f.tz = Math.round(-new Date().getTimezoneOffset() / 60);
        f.cityLabel = `My location (${f.lat}, ${f.lng})`;
        saveFaith(f);
        window.toast?.('Prayer times updated for your location.');
      }, () => window.toast?.('Location permission denied — pick a city from the dropdown instead.'));
    });
    $c('faithAthanInput')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 15 * 1024 * 1024) { window.toast?.('Please choose an MP3 under 15 MB.'); e.target.value = ''; return; }
      try {
        await storeAthanBlob(file);
        const f = readFaith(); f.athanName = file.name; saveFaith(f);
        window.toast?.(`Saved "${file.name}" offline on this device for Madina Athan reminders.`);
      } catch {
        window.toast?.('Could not store audio file on this browser.');
      }
      e.target.value = '';
    });
    $c('faithTestAthanBtn')?.addEventListener('click', () => playAthanOrChime(true));
    $c('faithStopAthanBtn')?.addEventListener('click', stopAthan);
    $c('faithResetAthanBtn')?.addEventListener('click', async () => {
      stopAthan();
      await removeAthanBlob();
      const f = readFaith(); f.athanName = ''; saveFaith(f);
    });

    // Azkar tabs
    document.querySelectorAll('[data-azkar-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeAzkarTab = btn.dataset.azkarTab;
        document.querySelectorAll('[data-azkar-tab]').forEach((b) => b.classList.toggle('active', b === btn));
        renderFaith();
      });
    });

    // Tasbih
    $c('tasbihTapBtn')?.addEventListener('click', () => {
      const f = readFaith();
      f.tasbih.count = (Number(f.tasbih.count) || 0) + 1;
      if (f.tasbih.count === Number(f.tasbih.target || 33) && navigator.vibrate) try { navigator.vibrate([60, 40, 60]); } catch {}
      else if (navigator.vibrate) try { navigator.vibrate(14); } catch {}
      saveFaith(f);
      const btn = $c('tasbihTapBtn');
      if (btn) { btn.classList.remove('tasbih-pop'); void btn.offsetWidth; btn.classList.add('tasbih-pop'); }
    });
    $c('tasbihResetBtn')?.addEventListener('click', () => {
      const f = readFaith(); f.tasbih.count = 0; saveFaith(f);
    });
    $c('tasbihPhraseSelect')?.addEventListener('change', (e) => {
      const f = readFaith(); f.tasbih.phrase = e.target.value; f.tasbih.count = 0; saveFaith(f);
    });

    // Quran bookmark controls
    const bumpQuranPages = (delta) => {
      const f = readFaith();
      const dKey = todayKey();
      const q = f.quran && typeof f.quran === 'object' ? { ...f.quran } : { page: 1, dailyGoal: 4, log: {} };
      q.log = { ...(q.log || {}) };
      q.page = Math.max(1, Math.min(604, (Number(q.page) || 1) + delta));
      q.log[dKey] = Math.max(0, (Number(q.log[dKey]) || 0) + delta);
      f.quran = q;
      saveFaith(f);
      window.toast?.(`Quran bookmark updated: Page ${q.page}.`);
    };
    $c('quranPlus1Btn')?.addEventListener('click', () => bumpQuranPages(1));
    $c('quranPlus5Btn')?.addEventListener('click', () => bumpQuranPages(5));
    $c('quranSavePageBtn')?.addEventListener('click', () => {
      const f = readFaith();
      const val = Math.max(1, Math.min(604, Number($c('quranPageInput')?.value) || 1));
      const q = f.quran && typeof f.quran === 'object' ? { ...f.quran } : { page: 1, dailyGoal: 4, log: {} };
      q.page = val;
      f.quran = q;
      saveFaith(f);
      window.toast?.(`Bookmarked Page ${val}.`);
    });
    $c('quranGoalSelect')?.addEventListener('change', (e) => {
      const f = readFaith();
      const q = f.quran && typeof f.quran === 'object' ? { ...f.quran } : { page: 1, dailyGoal: 4, log: {} };
      q.dailyGoal = Math.max(1, Math.min(100, Number(e.target.value) || 4));
      f.quran = q;
      saveFaith(f);
    });

    // Qibla live compass sensor
    const onDeviceOrientation = (ev) => {
      const heading = typeof ev.webkitCompassHeading === 'number'
        ? ev.webkitCompassHeading
        : (typeof ev.alpha === 'number' ? (360 - ev.alpha) % 360 : null);
      if (heading === null) return;
      const needle = $c('qiblaNeedle');
      if (needle) needle.style.transform = `rotate(${Math.round((lastQiblaBearing - heading + 360) % 360)}deg)`;
    };
    $c('qiblaSensorBtn')?.addEventListener('click', async () => {
      const btn = $c('qiblaSensorBtn');
      if (qiblaSensorActive) {
        qiblaSensorActive = false;
        window.removeEventListener('deviceorientation', onDeviceOrientation);
        if (btn) btn.textContent = 'Live compass';
        renderFaith();
        return;
      }
      if (typeof DeviceOrientationEvent === 'undefined') {
        window.toast?.('Live compass sensor unavailable on this device — showing North-up angle.');
        return;
      }
      try {
        if (typeof DeviceOrientationEvent.requestPermission === 'function') {
          const perm = await DeviceOrientationEvent.requestPermission();
          if (perm !== 'granted') { window.toast?.('Compass permission denied.'); return; }
        }
        qiblaSensorActive = true;
        window.addEventListener('deviceorientation', onDeviceOrientation);
        if (btn) btn.textContent = 'Stop compass';
        if ($c('qiblaCityHint')) $c('qiblaCityHint').textContent = 'Point the red arrow toward the Kaaba.';
      } catch {
        window.toast?.('Could not start compass sensor.');
      }
    });

    // Alarm forms
    document.querySelectorAll('.alarm-add-form').forEach((form) => {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const title = form.querySelector('[name="alarmTitle"]')?.value?.trim();
        const time = form.querySelector('[name="alarmTime"]')?.value || '07:00';
        const category = form.querySelector('[name="alarmCat"]')?.value || 'workout';
        const repeat = form.querySelector('[name="alarmRepeat"]')?.value || 'daily';
        if (!title) return;
        const list = readAlarms();
        list.push({ id: `al_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`, title, time, category, repeat, enabled: true, createdAt: Date.now() });
        saveAlarms(list);
        form.reset();
        if (typeof Notification !== 'undefined' && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
        window.toast?.(`Alarm set for ${fmt12(time)} (${title}).`);
      });
    });

    // Companion quick capture & mood
    $c('companionQuickForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $c('companionQuickInput');
      const title = input?.value?.trim();
      if (!title) return;
      const d = window.DIARY75.getData();
      d.tasks.push({ id: `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`, title, date: todayKey(), category: 'Personal', priority: 'Normal', done: false, notes: '', updatedAt: Date.now() });
      window.DIARY75.replaceData(d);
      input.value = '';
      renderCompanionViews();
      window.toast?.('Added & synced across devices.');
    });
    document.querySelectorAll('[data-comp-mood]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mood = btn.dataset.compMood;
        const dKey = todayKey();
        let all = {};
        try { all = JSON.parse(localStorage.getItem('diary75_intentions') || '{}'); } catch {}
        all[dKey] = { ...(all[dKey] || {}), mood, updatedAt: Date.now() };
        try { localStorage.setItem('diary75_intentions', JSON.stringify(all)); } catch {}
        markDirty();
        renderCompanionViews();
        if (typeof window.renderMoodPixels === 'function') window.renderMoodPixels();
        window.toast?.(`Mood saved: ${mood}`);
      });
    });

    // Companion voice wake & one-tap quick check-ins
    $c('companionWakeBtn')?.addEventListener('click', () => {
      if (typeof window.DIARY75Friday?.openCallMode === 'function') {
        window.DIARY75Friday.openCallMode();
        return;
      }
      if (typeof window.go === 'function') window.go('friday');
      window.DIARY75Friday?.speakGreeting?.("I'm right here, darling — what are we sorting out?");
    });
    $c('compWaterBtn')?.addEventListener('click', () => {
      const dKey = todayKey();
      let all = {};
      try { all = JSON.parse(localStorage.getItem('diary75_wellness') || '{}'); } catch {}
      const cur = Math.max(0, Math.min(8, Number(all[dKey]?.water) || 0));
      const next = cur >= 8 ? 8 : cur + 1;
      all[dKey] = { ...(all[dKey] || {}), water: next, updatedAt: Date.now() };
      try { localStorage.setItem('diary75_wellness', JSON.stringify(all)); } catch {}
      markDirty();
      if (typeof window.renderWellness === 'function') window.renderWellness();
      if (navigator.vibrate) try { navigator.vibrate(14); } catch {}
      renderCompanionViews();
      window.toast?.(next >= 8 ? '8/8 cups complete — hydrated queen! ♡' : `Water logged: ${next} / 8 cups`);
    });
    $c('compWorkoutBtn')?.addEventListener('click', () => {
      const d = window.DIARY75?.getData?.();
      if (!d || !window.DIARY75?.replaceData) return;
      d.workouts = d.workouts || [];
      const id = window.DIARY75Core?.makeId?.('w') || `w_${Date.now()}`;
      d.workouts.push({ id, name: 'Quick 20m movement', date: todayKey(), type: 'Light movement', minutes: 20, notes: 'Logged from Companion Today', updatedAt: Date.now() });
      window.DIARY75.replaceData(d);
      if (navigator.vibrate) try { navigator.vibrate(18); } catch {}
      renderCompanionViews();
      window.toast?.('20m workout logged & synced. ♡');
    });

    // Collage modal save
    $c('collageEditForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const modal = $c('collageEditModal');
      const idx = Number(modal?.dataset.idx || 0);
      const tiles = readCollage();
      const next = { ...tiles[idx], caption: $c('collageCapInput')?.value?.trim() || '', tag: $c('collageTagInput')?.value?.trim() || '' };
      const file = $c('collageFileInput')?.files?.[0];
      if (file) {
        try {
          const att = await fileToBase64Resized(file);
          next.src = `data:${att.mimeType};base64,${att.data}`;
        } catch (err) { window.toast?.(err.message); return; }
      }
      tiles[idx] = next;
      saveCollage(tiles);
      modal.classList.remove('show');
      if ($c('collageFileInput')) $c('collageFileInput').value = '';
    });
    $c('collageResetBtn')?.addEventListener('click', () => {
      saveCollage(DEFAULT_COLLAGE.map((x) => ({ ...x })));
      $c('collageEditModal')?.classList.remove('show');
    });

    // Universal Resource upload / camera / Drive buttons
    $c('resDeviceUpload')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
      try { const att = await fileToBase64Resized(f); analyzeAndOrganizeFile(att, f); } catch (err) { window.toast?.(err.message); }
    });
    $c('resCameraUpload')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
      try { const att = await fileToBase64Resized(f); analyzeAndOrganizeFile(att, f); } catch (err) { window.toast?.(err.message); }
    });
    $c('resDrivePickBtn')?.addEventListener('click', () => openDrivePicker('resources'));

    // FRIDAY camera & Drive attach buttons
    $c('fridayCameraInput')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
      try { const att = await fileToBase64Resized(f); window.DIARY75Friday?.attachExternalFile?.(att); } catch (err) { window.toast?.(err.message); }
    });
    $c('fridayDrivePickBtn')?.addEventListener('click', () => openDrivePicker('friday'));

    // Drive picker search
    $c('drivePickerSearchForm')?.addEventListener('submit', (e) => { e.preventDefault(); openDrivePicker(activeDrivePickerTarget); });

    initInstallGuide();
    $c('morningBriefingAlarmBtn')?.addEventListener('click', toggleMorningBriefingAlarm);
    window.addEventListener('diary75:data-changed', renderCompanionViews);
  }

  /* ===== Global Bridge for Cloud Sync & Extras ===== */
  window.DIARY75Companion = {
    exportState: () => ({ faith: readFaith(), alarms: readAlarms(), collage: readCollage() }),
    mergeState: (remote) => {
      if (remote?.faith && typeof remote.faith === 'object') {
        const local = readFaith();
        if (Number(remote.faith.updatedAt || 0) >= Number(local.updatedAt || 0)) saveFaith(remote.faith, true);
      }
      if (Array.isArray(remote?.alarms)) {
        saveAlarms(remote.alarms, true);
      }
      if (Array.isArray(remote?.collage) && remote.collage.length === 2) {
        saveCollage(remote.collage, true);
      }
    },
    applyAlarmsFromFriday: (alarmsList) => {
      if (Array.isArray(alarmsList)) saveAlarms(alarmsList, false);
    },
    refresh: () => { renderFaith(); renderAlarms(); renderHomeCollage(); renderCompanionViews(); },
    openDrivePicker,
    toggleMorningBriefingAlarm,
    getNextPrayer: () => {
      const faith = readFaith();
      const times = calculatePrayerTimes(new Date(), faith.lat, faith.lng, faith.tz, faith.method);
      const next = getNextPrayer(times);
      return { label: next.label, time: fmt12(next.time), minsLeft: next.minsLeft, city: faith.cityLabel };
    },
  };

  function boot() {
    initEvents();
    renderHomeCollage();
    renderFaith();
    renderAlarms();
    applyDeviceMode();
    checkSchedules();
    setInterval(checkSchedules, 20000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
