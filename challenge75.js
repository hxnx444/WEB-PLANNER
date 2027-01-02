/* DIARY75 · 75-Day Challenge Tracker (75 Soft / 75 Hard / Custom 75)
   Local-first persistence (localStorage for structured logs + IndexedDB for optional private
   on-device progress photos). Links directly with DIARY75's Focus Timer and FRIDAY awareness. */
(function () {
  'use strict';

  const STORAGE_KEY = 'diary75_challenge75_v1';
  const PHOTO_DB = 'diary75_challenge_photos_v1';
  const PHOTO_STORE = 'photos';

  const MODES = {
    soft: {
      id: 'soft',
      name: '75 Soft',
      tagline: 'Gentle, sustainable consistency — no restart penalty.',
      waterTargetMl: 3000,
      pagesTarget: 10,
      bookHint: 'Any book (fiction or non-fiction)',
      strictRestart: false,
      rules: [
        { id: 'diet', label: 'Eat well & balanced meals', hint: 'Whole foods focus · social treats ok' },
        { id: 'workout1', label: '45-min workout (or 1 active recovery day/wk)', hint: 'Gym, Pilates, walk, run, or stretch', timerMins: 45 },
        { id: 'water', label: 'Drink 3 L of water', kind: 'water' },
        { id: 'read', label: 'Read 10 pages of any book', kind: 'read', timerMins: 20 },
      ],
    },
    hard: {
      id: 'hard',
      name: '75 Hard',
      tagline: 'Strict mental toughness — miss a task and restart Day 1.',
      waterTargetMl: 3800,
      pagesTarget: 10,
      bookHint: 'Non-fiction book only (no audiobooks)',
      strictRestart: true,
      rules: [
        { id: 'diet', label: 'Follow your chosen diet (zero cheats)', hint: 'Zero alcohol · no cheat meals' },
        { id: 'workout1', label: '45-min workout #1 (indoors or out)', hint: 'Separate from workout #2', timerMins: 45 },
        { id: 'workout2', label: '45-min outdoor workout #2', hint: 'Must be outdoors in any weather', timerMins: 45 },
        { id: 'water', label: 'Drink 1 gallon (3.8 L) of water', kind: 'water' },
        { id: 'read', label: 'Read 10 pages of non-fiction', kind: 'read', timerMins: 20 },
        { id: 'photo', label: 'Take daily progress photo', kind: 'photo' },
      ],
    },
    custom: {
      id: 'custom',
      name: 'Custom 75',
      tagline: 'Design your own gentle 75-day rhythm around your life.',
      waterTargetMl: 2500,
      pagesTarget: 10,
      bookHint: 'Any book or study reading',
      strictRestart: false,
      rules: [
        { id: 'workout1', label: 'Move my body for 30–45 min', hint: 'Walk, Pilates, gym, or stretching', timerMins: 35 },
        { id: 'water', label: 'Drink 2.5 L of water', kind: 'water' },
        { id: 'read', label: 'Read 10 pages', kind: 'read', timerMins: 20 },
        { id: 'faith', label: 'Daily Azkar or quiet gratitude', hint: 'Morning or evening calm' },
        { id: 'study', label: 'Deep focus study block', hint: 'Link with the Focus timer', timerMins: 25 },
      ],
    },
  };

  const MILESTONES = [
    { day: 7, label: 'Week 1', note: 'First soft ribbon unlocked.' },
    { day: 15, label: 'Day 15', note: 'Habit groove locked in.' },
    { day: 30, label: 'Day 30', note: 'A full month of showing up.' },
    { day: 50, label: 'Day 50', note: 'Final stretch ahead.' },
    { day: 75, label: 'Day 75', note: 'You finished the whole 75!' },
  ];

  let state = null;
  let selectedDate = '';
  let photoDbPromise = null;
  let activePhotoUrl = '';
  let restartPending = false;
  let initialized = false;
  let radialView = false;

  function renderRadialMandalaHtml() {
    const rules = getActiveRules();
    const numDays = 31;
    const numRings = Math.max(1, rules.length);
    const cx = 250;
    const cy = 228;
    const minR = 54;
    const maxR = 176;
    const stepR = (maxR - minR) / numRings;
    const labelX = 24;
    const labelW = cx - labelX;
    const rad = Math.PI / 180;
    const todayKey = todayStr();

    let rows = '';
    let sectors = '';
    let labels = '';

    for (let rIdx = 0; rIdx < numRings; rIdx++) {
      // Outermost ring aligns with row 0 (top), moving down to innermost ring.
      const rule = rules[rIdx];
      const rOuter = maxR - rIdx * stepR;
      const rInner = rOuter - stepR;
      const yTop = cy - rOuter;
      const rowH = stepR;
      const shortName = String(rule.label || '').length > 26
        ? `${String(rule.label).slice(0, 25)}…`
        : String(rule.label || '');

      rows += `<g class="radial-habit-label-row">
        <rect x="${labelX}" y="${yTop.toFixed(2)}" width="${labelW}" height="${rowH.toFixed(2)}" fill="var(--card, #FFF8FB)" stroke="var(--line, rgba(225,29,72,0.28))" stroke-width="1"/>
        <text x="${(labelX + 10).toFixed(1)}" y="${(yTop + rowH / 2).toFixed(2)}" dominant-baseline="central" font-size="${numRings > 6 ? 10.5 : 11.5}" font-weight="600" fill="var(--ink, #2D121D)">${esc(shortName)}</text>
      </g>`;

      for (let d = 1; d <= numDays; d++) {
        const ds = addDays(state.startDate, d - 1);
        const log = state.logs[ds];
        const done = log ? isRuleComplete(rule, log) : false;
        const isToday = ds === todayKey;
        const startAngle = -90 + ((d - 1) * 270) / numDays;
        const endAngle = -90 + (d * 270) / numDays;

        const x1 = cx + rOuter * Math.cos(startAngle * rad);
        const y1 = cy + rOuter * Math.sin(startAngle * rad);
        const x2 = cx + rOuter * Math.cos(endAngle * rad);
        const y2 = cy + rOuter * Math.sin(endAngle * rad);
        const x3 = cx + rInner * Math.cos(endAngle * rad);
        const y3 = cy + rInner * Math.sin(endAngle * rad);
        const x4 = cx + rInner * Math.cos(startAngle * rad);
        const y4 = cy + rInner * Math.sin(startAngle * rad);

        const pathData = `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${rOuter.toFixed(2)} ${rOuter.toFixed(2)} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L ${x3.toFixed(2)} ${y3.toFixed(2)} A ${rInner.toFixed(2)} ${rInner.toFixed(2)} 0 0 0 ${x4.toFixed(2)} ${y4.toFixed(2)} Z`;

        sectors += `<path d="${pathData}" class="radial-sector c75-mandala-cell${done ? ' is-done' : ''}${isToday ? ' is-today' : ''}" data-c75-mandala-day="${ds}" data-c75-rule-id="${esc(rule.id)}" role="button" tabindex="0" aria-label="Day ${d} ${esc(rule.label)} ${done ? 'completed' : 'open'}"><title>Day ${d} (${fmtShortDate(ds)}) · ${esc(rule.label)}: ${done ? 'Done' : 'Open'}</title></path>`;
      }
    }

    for (let d = 1; d <= numDays; d++) {
      const ds = addDays(state.startDate, d - 1);
      const isToday = ds === todayKey;
      const angle = -90 + ((d - 0.5) * 270) / numDays;
      const lx = cx + (maxR + 15) * Math.cos(angle * rad);
      const ly = cy + (maxR + 15) * Math.sin(angle * rad);
      labels += `<text x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" text-anchor="middle" dominant-baseline="central" class="radial-day-num${isToday ? ' is-today' : ''}">${String(d).padStart(2, '0')}</text>`;
    }

    const petals = Array.from({ length: 6 }, (_, i) => {
      const rot = i * 60;
      return `<ellipse cx="0" cy="-16" rx="7.5" ry="15" transform="rotate(${rot})" fill="var(--rose, #E11D48)"/>`;
    }).join('');

    return `<div class="c75-mandala-wrap radial-tracker-stage">
      <div class="radial-motto">“Our habits shape who we are.”</div>
      <svg viewBox="0 0 468 446" class="radial-tracker-svg" role="group" aria-label="31-day radial challenge tracker">
        <circle cx="${cx}" cy="${cy}" r="${(minR - 2).toFixed(2)}" fill="var(--blush, #FFF0F6)" stroke="var(--line, rgba(225,29,72,0.22))" stroke-width="1"/>
        <g transform="translate(${cx}, ${cy})"><g class="radial-blossom-spin">${petals}<circle cx="0" cy="0" r="5" fill="var(--blush, #FFF0F6)"/></g></g>
        <g class="radial-rows-layer">${rows}</g>
        <g class="radial-sectors-layer">${sectors}</g>
        <g class="radial-days-layer">${labels}</g>
      </svg>
      <div class="taskmeta" style="text-align:center;margin-top:6px">Days 01–31 · Click any arc segment to stamp complete</div>
    </div>`;
  }

  function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  function addDays(dateStr, delta) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, (d || 1) + delta);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }
  function diffDays(startStr, endStr) {
    const [y1, m1, d1] = startStr.split('-').map(Number);
    const [y2, m2, d2] = endStr.split('-').map(Number);
    const a = new Date(y1, (m1 || 1) - 1, d1 || 1);
    const b = new Date(y2, (m2 || 1) - 1, d2 || 1);
    return Math.floor((b - a) / 86400000);
  }
  function fmtShortDate(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function notify(msg) {
    if (typeof window.toast === 'function') window.toast(msg);
  }

  function defaultState() {
    return {
      active: false,
      openOnLaunch: true,
      mode: 'soft',
      startDate: todayStr(),
      waterTargetMl: MODES.soft.waterTargetMl,
      pagesTarget: 10,
      bookTitle: '',
      strictRestart: false,
      customRules: MODES.custom.rules.map(r => ({ ...r })),
      restarts: 0,
      logs: {}, // { 'YYYY-MM-DD': { checks: {}, waterMl: 0, pages: 0, note: '', hasPhoto: false } }
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.mode) {
          return { ...defaultState(), ...parsed, logs: parsed.logs || {} };
        }
      }
    } catch {}
    return defaultState();
  }
  function saveState() {
    try {
      state.updatedAt = Date.now();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (typeof window.markExtrasDirty === 'function') window.markExtrasDirty();
    } catch {}
  }

  function exportState() {
    if (!state) state = loadState();
    return JSON.parse(JSON.stringify(state));
  }

  function mergeRemoteState(remote) {
    if (!remote || typeof remote !== 'object' || !remote.mode) return;
    if (!state) state = loadState();
    const remoteTs = Number(remote.updatedAt) || 0;
    const localTs = Number(state.updatedAt) || 0;
    const base = remoteTs >= localTs ? { ...defaultState(), ...state, ...remote } : { ...defaultState(), ...remote, ...state };
    const mergedLogs = { ...(remote.logs || {}) };
    for (const [d, localLog] of Object.entries(state.logs || {})) {
      const remLog = mergedLogs[d];
      if (!remLog) {
        mergedLogs[d] = localLog;
      } else {
        const mergedChecks = { ...(remLog.checks || {}), ...(localLog.checks || {}) };
        mergedLogs[d] = {
          checks: mergedChecks,
          waterMl: Math.max(Number(remLog.waterMl) || 0, Number(localLog.waterMl) || 0),
          pages: Math.max(Number(remLog.pages) || 0, Number(localLog.pages) || 0),
          note: (localLog.note || '').length >= (remLog.note || '').length ? (localLog.note || '') : (remLog.note || ''),
          hasPhoto: Boolean(localLog.hasPhoto), // private photo lives on-device only
        };
      }
    }
    state = { ...base, logs: mergedLogs, updatedAt: Math.max(localTs, remoteTs) };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
    renderAll();
  }

  function recordWorkout(label = '', minutes = 0) {
    if (!state) state = loadState();
    if (!state.active) return null;
    const today = todayStr();
    const log = getDayLog(today);
    const rules = getActiveRules();
    const lower = String(label || '').toLowerCase();
    const prefersOutdoor = /out|walk|run|jog|hike|park|bike|cycle/.test(lower);
    let target = null;
    if (prefersOutdoor) {
      target = rules.find(r => r.id === 'workout2' && !isRuleComplete(r, log))
        || rules.find(r => r.id === 'workout1' && !isRuleComplete(r, log));
    } else {
      target = rules.find(r => r.id === 'workout1' && !isRuleComplete(r, log))
        || rules.find(r => r.id === 'workout2' && !isRuleComplete(r, log));
    }
    if (!target) return null;
    log.checks[target.id] = true;
    saveState();
    renderAll();
    notify(`75 Challenge auto-checked: ${target.label}${minutes ? ` (${minutes}m)` : ''} ♡`);
    return target.id;
  }

  function recordFocusCompletion(label = '', minutes = 0) {
    if (!state) state = loadState();
    if (!state.active) return null;
    const today = todayStr();
    const log = getDayLog(today);
    const rules = getActiveRules();
    const lower = String(label || '').toLowerCase();
    let checked = null;

    if (/read|book|page|chapter|novel|kindle/.test(lower)) {
      const readRule = rules.find(r => r.kind === 'read' || r.id === 'read');
      if (readRule) {
        const needed = Number(state.pagesTarget) || 10;
        log.pages = Math.max(Number(log.pages) || 0, needed);
        log.checks[readRule.id] = true;
        checked = readRule;
      }
    } else if (/workout|walk|run|pilates|gym|stretch|yoga|exercise/.test(lower)) {
      const res = recordWorkout(label, minutes);
      return res;
    } else if (minutes >= 15) {
      const studyRule = rules.find(r => r.id === 'study' && !isRuleComplete(r, log));
      if (studyRule) {
        log.checks[studyRule.id] = true;
        checked = studyRule;
      }
    }
    if (checked) {
      saveState();
      renderAll();
      notify(`75 Challenge auto-checked: ${checked.label} ♡`);
      return checked.id;
    }
    return null;
  }

  function getActiveRules() {
    if (!state) return MODES.soft.rules;
    if (state.mode === 'custom' && Array.isArray(state.customRules) && state.customRules.length) {
      return state.customRules;
    }
    return (MODES[state.mode] || MODES.soft).rules;
  }

  function getDayLog(dateStr) {
    if (!state.logs[dateStr]) {
      state.logs[dateStr] = { checks: {}, waterMl: 0, pages: 0, note: '', hasPhoto: false };
    }
    return state.logs[dateStr];
  }

  function isRuleComplete(rule, log) {
    if (!log) return false;
    if (rule.kind === 'water') return (Number(log.waterMl) || 0) >= (Number(state.waterTargetMl) || 3000) || Boolean(log.checks?.[rule.id]);
    if (rule.kind === 'read') return (Number(log.pages) || 0) >= (Number(state.pagesTarget) || 10) || Boolean(log.checks?.[rule.id]);
    if (rule.kind === 'photo') return Boolean(log.hasPhoto || log.checks?.[rule.id]);
    return Boolean(log.checks?.[rule.id]);
  }

  function computeDayStats(dateStr) {
    const rules = getActiveRules();
    const log = state.logs[dateStr] || null;
    if (!rules.length) return { done: 0, total: 0, pct: 0, complete: false };
    const done = rules.filter(r => isRuleComplete(r, log)).length;
    return {
      done,
      total: rules.length,
      pct: Math.round((done / rules.length) * 100),
      complete: done === rules.length,
    };
  }

  function getSummary() {
    if (!state) state = loadState();
    const today = todayStr();
    const rawDay = diffDays(state.startDate || today, today) + 1;
    const currentDay = Math.max(1, Math.min(75, rawDay));
    let completedDays = 0;
    for (let i = 0; i < 75; i++) {
      const ds = addDays(state.startDate || today, i);
      if (computeDayStats(ds).complete) completedDays++;
    }
    const todayStats = computeDayStats(today);
    const modeObj = MODES[state.mode] || MODES.soft;
    const todayLog = state.logs[today] || null;
    const incompleteRules = getActiveRules().filter(r => !isRuleComplete(r, todayLog)).map(r => r.label);
    return {
      active: Boolean(state.active),
      openOnLaunch: state.openOnLaunch !== false,
      strictRestart: Boolean(state.strictRestart),
      mode: state.mode,
      modeName: modeObj.name,
      currentDay,
      completedDays,
      daysLeft: Math.max(0, 75 - currentDay),
      todayDone: todayStats.done,
      todayTotal: todayStats.total,
      todayPct: todayStats.pct,
      todayComplete: todayStats.complete,
      incompleteRules,
      waterMl: Number(todayLog?.waterMl) || 0,
      waterTargetMl: Number(state.waterTargetMl) || modeObj.waterTargetMl,
      pagesToday: Number(todayLog?.pages) || 0,
      bookTitle: state.bookTitle || '',
      restarts: Number(state.restarts) || 0,
    };
  }

  function syncTakeoverUI() {
    if (!state) state = loadState();
    const html = document.documentElement;
    const isActive = Boolean(state.active);
    if (isActive) {
      html.dataset.challenge75 = state.mode || 'soft';
    } else {
      delete html.dataset.challenge75;
    }

    const summary = getSummary();
    const today = todayStr();
    const todayLog = getDayLog(today);
    const rules = getActiveRules();

    // 1. Sidebar & mobile nav live day badge
    document.querySelectorAll('[data-page="challenge75"]').forEach(btn => {
      let badge = btn.querySelector('.c75-nav-badge');
      if (isActive) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'c75-nav-badge';
          btn.appendChild(badge);
        }
        badge.textContent = `D${summary.currentDay}`;
      } else if (badge) {
        badge.remove();
      }
    });

    // 2. Persistent app-wide top takeover ribbon
    const banner = document.getElementById('c75GlobalBanner');
    if (banner) {
      if (!isActive) {
        banner.hidden = true;
        banner.innerHTML = '';
      } else {
        banner.hidden = false;
        const left = summary.todayTotal - summary.todayDone;
        const strictHint = summary.strictRestart && !summary.todayComplete
          ? ' · Miss a task → Day 1'
          : '';
        banner.innerHTML = `
          <div class="c75-banner-info">
            <span class="c75-banner-mode">${esc(summary.modeName)}</span>
            <strong>Day ${summary.currentDay} / 75</strong>
            <span class="c75-banner-meta">${summary.todayComplete ? 'All tasks stamped today! ♡' : `${left} left today${strictHint}`}</span>
          </div>
          <div class="c75-banner-progress" aria-hidden="true"><span style="width:${summary.todayPct}%"></span></div>
          <div class="c75-banner-actions">
            <button type="button" class="c75-banner-btn is-primary" id="c75BannerOpenBtn">Check off</button>
            <button type="button" class="c75-banner-btn" id="c75BannerPauseBtn" title="Pause app takeover">Pause</button>
          </div>`;
        document.getElementById('c75BannerOpenBtn')?.addEventListener('click', () => {
          if (typeof window.go === 'function') window.go('challenge75');
        });
        document.getElementById('c75BannerPauseBtn')?.addEventListener('click', () => {
          setChallengeActive(false);
        });
      }
    }

    // 3. Home page takeover command card
    const homeSlot = document.getElementById('c75HomeTakeover');
    if (homeSlot) {
      if (!isActive) {
        homeSlot.hidden = true;
        homeSlot.innerHTML = '';
      } else {
        homeSlot.hidden = false;
        const waterL = ((Number(todayLog.waterMl) || 0) / 1000).toFixed(2).replace(/\.?0+$/, '') || '0';
        const targetL = ((Number(state.waterTargetMl) || 3000) / 1000).toFixed(1).replace(/\.0$/, '');
        const quickRules = rules.map(r => {
          const done = isRuleComplete(r, todayLog);
          return `<button type="button" class="c75-home-chip${done ? ' is-done' : ''}" data-c75-home-toggle="${esc(r.id)}" aria-pressed="${done ? 'true' : 'false'}">
            <span class="c75-home-tick">${done ? '✓' : ''}</span>
            <span>${esc(r.label)}</span>
          </button>`;
        }).join('');
        homeSlot.innerHTML = `
          <div class="c75-home-head">
            <div>
              <div class="c75-home-kicker">${esc(summary.modeName)} takeover active${summary.strictRestart ? ' · Strict mode' : ''}</div>
              <h3>Day ${summary.currentDay} of 75 <span>${summary.todayPct}% today</span></h3>
            </div>
            <div class="c75-home-head-actions">
              <button type="button" class="c75-mini-btn is-add" id="c75HomeWaterBtn">+250ml (${waterL}/${targetL}L)</button>
              <button type="button" class="btn small primary" id="c75HomeOpenBtn">Full board</button>
              <button type="button" class="btn small soft" id="c75HomePauseBtn">Pause</button>
            </div>
          </div>
          <div class="c75-home-bar" aria-hidden="true"><span style="width:${summary.todayPct}%"></span></div>
          <div class="c75-home-chips">${quickRules}</div>`;

        homeSlot.querySelectorAll('[data-c75-home-toggle]').forEach(btn => {
          btn.addEventListener('click', () => {
            const id = btn.dataset.c75HomeToggle;
            const rule = rules.find(r => r.id === id);
            if (!rule) return;
            const wasDone = isRuleComplete(rule, todayLog);
            if (rule.kind === 'water') {
              todayLog.waterMl = wasDone ? 0 : (state.waterTargetMl || 3000);
              todayLog.checks[id] = !wasDone;
            } else if (rule.kind === 'read') {
              todayLog.pages = wasDone ? 0 : (state.pagesTarget || 10);
              todayLog.checks[id] = !wasDone;
            } else {
              todayLog.checks[id] = !wasDone;
            }
            saveState();
            renderAll();
          });
        });
        document.getElementById('c75HomeWaterBtn')?.addEventListener('click', () => {
          todayLog.waterMl = Math.min(8000, (Number(todayLog.waterMl) || 0) + 250);
          if (todayLog.waterMl >= (state.waterTargetMl || 3000)) todayLog.checks.water = true;
          saveState();
          renderAll();
        });
        document.getElementById('c75HomeOpenBtn')?.addEventListener('click', () => {
          if (typeof window.go === 'function') window.go('challenge75');
        });
        document.getElementById('c75HomePauseBtn')?.addEventListener('click', () => {
          setChallengeActive(false);
        });
      }
    }
  }

  function setChallengeActive(on) {
    if (!state) state = loadState();
    state.active = Boolean(on);
    saveState();
    renderAll();
    const modeName = (MODES[state.mode] || MODES.soft).name;
    notify(state.active
      ? `${modeName} is now running the app! Day ${getSummary().currentDay}/75. ♡`
      : 'Takeover paused — your progress is safely saved.');
  }

  /* ===== Optional private on-device progress photo storage (IndexedDB) ===== */
  function openPhotoDb() {
    if (photoDbPromise) return photoDbPromise;
    photoDbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { reject(new Error('No IndexedDB')); return; }
      const req = indexedDB.open(PHOTO_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PHOTO_STORE)) db.createObjectStore(PHOTO_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return photoDbPromise;
  }
  async function saveDayPhoto(dateStr, dataUrl) {
    const db = await openPhotoDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(PHOTO_STORE, 'readwrite');
      tx.objectStore(PHOTO_STORE).put(dataUrl, dateStr);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  async function loadDayPhoto(dateStr) {
    try {
      const db = await openPhotoDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(PHOTO_STORE, 'readonly');
        const req = tx.objectStore(PHOTO_STORE).get(dateStr);
        req.onsuccess = () => resolve(req.result || '');
        req.onerror = () => reject(req.error);
      });
    } catch { return ''; }
  }
  function compressPhoto(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Read error'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Image error'));
        img.onload = () => {
          const maxDim = 900;
          const sc = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round((img.naturalWidth || 1) * sc));
          c.height = Math.max(1, Math.round((img.naturalHeight || 1) * sc));
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.82));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  /* ===== Rendering ===== */
  async function renderAll() {
    syncTakeoverUI();
    const root = document.getElementById('c75Root');
    if (!root || !state) return;
    if (!selectedDate) selectedDate = todayStr();

    const modeObj = MODES[state.mode] || MODES.soft;
    const summary = getSummary();
    const selStats = computeDayStats(selectedDate);
    const selLog = getDayLog(selectedDate);
    const dayNum = Math.max(1, Math.min(75, diffDays(state.startDate, selectedDate) + 1));
    const waterPct = Math.min(100, Math.round(((Number(selLog.waterMl) || 0) / Math.max(1, state.waterTargetMl || modeObj.waterTargetMl)) * 100));
    const waterL = ((Number(selLog.waterMl) || 0) / 1000).toFixed(2).replace(/\.?0+$/, '');
    const targetL = ((Number(state.waterTargetMl) || modeObj.waterTargetMl) / 1000).toFixed(1).replace(/\.0$/, '');
    const rules = getActiveRules();

    activePhotoUrl = selLog.hasPhoto ? await loadDayPhoto(selectedDate) : '';

    const modeSwitch = Object.values(MODES).map(m =>
      `<button type="button" class="seg-btn${state.mode === m.id ? ' active' : ''}" data-c75-mode="${m.id}">${m.name}</button>`
    ).join('');

    const ringCirc = 263.89;
    const ringOffset = (ringCirc * (1 - summary.currentDay / 75)).toFixed(2);

    const rulesHtml = rules.map(r => {
      const done = isRuleComplete(r, selLog);
      const timerBtn = r.timerMins
        ? `<button type="button" class="c75-timer-chip" data-c75-timer="${r.timerMins}" data-c75-timer-label="${esc(r.label)}" title="Start ${r.timerMins}m timer">◷ ${r.timerMins}m</button>`
        : '';
      const delCustom = state.mode === 'custom' && rules.length > 1
        ? `<button type="button" class="c75-del-rule" data-c75-del-rule="${esc(r.id)}" aria-label="Remove rule">×</button>`
        : '';
      let extra = '';
      if (r.kind === 'water') {
        extra = `<div class="c75-inline-widget">
          <div class="c75-water-bar"><span style="width:${waterPct}%"></span></div>
          <div class="c75-water-row">
            <span class="c75-water-readout">${waterL || '0'} / ${targetL} L (${waterPct}%)</span>
            <div class="c75-water-btns">
              <button type="button" class="c75-mini-btn" data-c75-water="-250">−250</button>
              <button type="button" class="c75-mini-btn is-add" data-c75-water="250">+250ml</button>
              <button type="button" class="c75-mini-btn is-add" data-c75-water="500">+500ml</button>
            </div>
          </div>
        </div>`;
      } else if (r.kind === 'read') {
        extra = `<div class="c75-inline-widget c75-read-row">
          <input type="text" class="c75-book-input" id="c75BookTitle" placeholder="${esc(modeObj.bookHint)}" value="${esc(state.bookTitle || '')}" maxlength="64" aria-label="Current book title">
          <div class="c75-pages-ctrl">
            <button type="button" class="c75-mini-btn" data-c75-pages="-5">−5</button>
            <span class="c75-pages-val">${Number(selLog.pages) || 0} / ${state.pagesTarget || 10} pg</span>
            <button type="button" class="c75-mini-btn is-add" data-c75-pages="5">+5</button>
          </div>
        </div>`;
      } else if (r.kind === 'photo') {
        extra = `<div class="c75-inline-widget c75-photo-row">
          <label class="c75-mini-btn is-add c75-photo-label" for="c75PhotoInput">${activePhotoUrl ? 'Replace photo' : '+ Private photo'}</label>
          <input type="file" id="c75PhotoInput" accept="image/*" hidden>
          <span class="c75-photo-hint">Stays private on this device only</span>
          ${activePhotoUrl ? `<img src="${esc(activePhotoUrl)}" class="c75-photo-thumb" alt="Progress photo for ${esc(selectedDate)}">` : ''}
        </div>`;
      }

      return `<div class="c75-rule-card${done ? ' is-done' : ''}">
        <div class="c75-rule-top">
          <button type="button" class="c75-check-btn${done ? ' is-done' : ''}" data-c75-toggle="${esc(r.id)}" aria-pressed="${done ? 'true' : 'false'}" aria-label="Toggle ${esc(r.label)}">
            ${done ? '✓' : ''}
          </button>
          <div class="c75-rule-copy">
            <strong>${esc(r.label)}</strong>
            ${r.hint ? `<span>${esc(r.hint)}</span>` : ''}
          </div>
          <div class="c75-rule-actions">${timerBtn}${delCustom}</div>
        </div>
        ${extra}
      </div>`;
    }).join('');

    const customEditor = state.mode === 'custom'
      ? `<form class="c75-add-rule-form" id="c75AddRuleForm">
          <input class="field" id="c75NewRuleLabel" placeholder="Add your own daily rule (e.g. Skincare, 10k steps)…" maxlength="60" required>
          <button type="submit" class="btn small primary">+ Add</button>
        </form>
        <div class="c75-custom-targets">
          <label>Water goal (L) <input type="number" id="c75WaterTarget" min="1" max="6" step="0.5" value="${((state.waterTargetMl || 2500) / 1000).toFixed(1)}"></label>
          <label>Daily pages <input type="number" id="c75PagesTarget" min="1" max="100" step="1" value="${state.pagesTarget || 10}"></label>
        </div>`
      : '';

    const today = todayStr();
    const gridHtml = Array.from({ length: 75 }, (_, i) => {
      const ds = addDays(state.startDate, i);
      const st = computeDayStats(ds);
      const isToday = ds === today;
      const isSel = ds === selectedDate;
      const isFuture = ds > today;
      const isMilestone = MILESTONES.some(m => m.day === i + 1);
      const cls = [
        'c75-day-cell',
        st.complete ? 'is-complete' : (st.done > 0 ? 'is-partial' : ''),
        isToday ? 'is-today' : '',
        isSel ? 'is-selected' : '',
        isFuture ? 'is-future' : '',
        isMilestone ? 'is-milestone' : '',
      ].filter(Boolean).join(' ');
      return `<button type="button" class="${cls}" data-c75-date="${ds}" title="Day ${i + 1} · ${fmtShortDate(ds)} (${st.done}/${st.total})">
        <span>${i + 1}</span>
      </button>`;
    }).join('');

    const milestonesHtml = MILESTONES.map(m => {
      const reached = summary.completedDays >= m.day;
      return `<div class="c75-milestone${reached ? ' is-reached' : ''}">
        <strong>${m.label}</strong>
        <span>${reached ? '✓ Earned' : `${summary.completedDays}/${m.day}`}</span>
      </div>`;
    }).join('');

    const restartBanner = restartPending
      ? `<div class="c75-restart-confirm">
          <span>Restart back to <strong>Day 1</strong> starting today? (Past checkmarks stay archived? No — fresh 75-day slate.)</span>
          <div class="toolbar">
            <button type="button" class="btn small primary" id="c75ConfirmRestart">Yes, restart Day 1</button>
            <button type="button" class="btn small soft" id="c75CancelRestart">Cancel</button>
          </div>
        </div>`
      : '';

    root.innerHTML = `
      <div class="c75-hero card${state.active ? ' is-takeover-on' : ''}">
        <div class="c75-hero-left">
          <div class="c75-hero-top-row">
            <div class="segmented c75-mode-switch" role="group" aria-label="Challenge mode">${modeSwitch}</div>
            <button type="button" class="btn small ${state.active ? 'soft' : 'primary'} c75-activate-btn" id="c75ToggleActiveBtn" aria-pressed="${state.active ? 'true' : 'false'}">
              ${state.active ? '● Takeover Active · Pause' : '✦ Activate Challenge'}
            </button>
          </div>
          <p class="c75-tagline">${esc(modeObj.tagline)}</p>
          <label class="c75-launch-opt">
            <input type="checkbox" id="c75OpenOnLaunch"${state.openOnLaunch !== false ? ' checked' : ''}>
            <span>Open straight to 75 Challenge when I launch the app (while active)</span>
          </label>
          <div class="c75-hero-stats">
            <div><strong>Day ${summary.currentDay}</strong><span>of 75</span></div>
            <div><strong>${summary.completedDays}</strong><span>completed</span></div>
            <div><strong>${summary.todayPct}%</strong><span>today</span></div>
            <div><strong>${summary.daysLeft}</strong><span>days left</span></div>
          </div>
        </div>
        <div class="c75-hero-ring">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle class="c75-ring-track" cx="50" cy="50" r="42"></circle>
            <circle class="c75-ring-fill" cx="50" cy="50" r="42" stroke-dasharray="${ringCirc}" stroke-dashoffset="${ringOffset}"></circle>
          </svg>
          <div class="c75-ring-center">
            <strong>${summary.currentDay}</strong>
            <span>/ 75</span>
          </div>
        </div>
      </div>

      ${restartBanner}

      <div class="c75-layout">
        <div class="card c75-checklist-card">
          <div class="c75-card-head">
            <div>
              <h3>Day ${dayNum} · ${selectedDate === today ? 'Today' : fmtShortDate(selectedDate)}</h3>
              <span class="c75-sub">${selStats.done} of ${selStats.total} done${selStats.complete ? ' — full day stamped! ♡' : ''}</span>
            </div>
            <div class="toolbar">
              ${selectedDate !== today ? `<button type="button" class="btn small soft" id="c75JumpToday">Today</button>` : ''}
              <button type="button" class="btn small soft" id="c75RestartBtn" title="Reset challenge to Day 1">${state.strictRestart ? 'Restart Day 1' : 'Reset start'}</button>
            </div>
          </div>
          <div class="c75-rules-list">${rulesHtml}</div>
          ${customEditor}
          <div class="c75-note-wrap">
            <input class="field" id="c75DayNote" placeholder="Quick reflection for Day ${dayNum}…" value="${esc(selLog.note || '')}" maxlength="160">
          </div>
        </div>

        <div class="c75-side-col">
          <div class="card c75-board-card">
            <div class="c75-card-head">
              <div>
                <h3>75-Day Stamp Board</h3>
                <span class="c75-sub">Started ${fmtShortDate(state.startDate)}</span>
              </div>
              <div class="toolbar">
                <button type="button" class="btn small ${!radialView ? 'primary' : 'soft'}" id="c75GridModeBtn">Grid</button>
                <button type="button" class="btn small ${radialView ? 'primary' : 'soft'}" id="c75MandalaModeBtn">Mandala ❀</button>
              </div>
            </div>
            ${radialView ? renderRadialMandalaHtml() : `<div class="c75-stamp-grid">${gridHtml}</div>`}
            <div class="c75-milestones">${milestonesHtml}</div>
          </div>
        </div>
      </div>`;

    bindEvents(root, selLog);
  }

  function bindEvents(root, selLog) {
    document.getElementById('c75ToggleActiveBtn')?.addEventListener('click', () => {
      setChallengeActive(!state.active);
    });
    document.getElementById('c75OpenOnLaunch')?.addEventListener('change', e => {
      state.openOnLaunch = Boolean(e.target.checked);
      saveState();
    });

    root.querySelectorAll('[data-c75-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.c75Mode;
        if (nextMode === state.mode) return;
        state.mode = nextMode;
        const m = MODES[nextMode] || MODES.soft;
        if (nextMode !== 'custom') {
          state.waterTargetMl = m.waterTargetMl;
          state.pagesTarget = m.pagesTarget;
        }
        state.strictRestart = m.strictRestart;
        restartPending = false;
        saveState();
        renderAll();
        notify(`Switched to ${m.name}. ♡`);
      });
    });

    root.querySelectorAll('[data-c75-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.c75Toggle;
        const log = getDayLog(selectedDate);
        const rules = getActiveRules();
        const rule = rules.find(r => r.id === id);
        if (!rule) return;
        const wasDone = isRuleComplete(rule, log);
        if (rule.kind === 'water') {
          log.waterMl = wasDone ? 0 : (state.waterTargetMl || 3000);
          log.checks[id] = !wasDone;
        } else if (rule.kind === 'read') {
          log.pages = wasDone ? 0 : (state.pagesTarget || 10);
          log.checks[id] = !wasDone;
        } else {
          log.checks[id] = !wasDone;
        }
        saveState();
        renderAll();
        if (computeDayStats(selectedDate).complete && !wasDone) {
          notify(`Day complete! Every ${MODES[state.mode]?.name || '75'} task stamped. ♡`);
        }
      });
    });

    root.querySelectorAll('[data-c75-water]').forEach(btn => {
      btn.addEventListener('click', () => {
        const delta = Number(btn.dataset.c75Water) || 0;
        const log = getDayLog(selectedDate);
        log.waterMl = Math.max(0, Math.min(8000, (Number(log.waterMl) || 0) + delta));
        if (log.waterMl >= (state.waterTargetMl || 3000)) log.checks.water = true;
        else delete log.checks.water;
        saveState();
        renderAll();
      });
    });

    root.querySelectorAll('[data-c75-pages]').forEach(btn => {
      btn.addEventListener('click', () => {
        const delta = Number(btn.dataset.c75Pages) || 0;
        const log = getDayLog(selectedDate);
        log.pages = Math.max(0, Math.min(500, (Number(log.pages) || 0) + delta));
        if (log.pages >= (state.pagesTarget || 10)) log.checks.read = true;
        else delete log.checks.read;
        saveState();
        renderAll();
      });
    });

    document.getElementById('c75BookTitle')?.addEventListener('input', e => {
      state.bookTitle = e.target.value;
      saveState();
    });
    document.getElementById('c75DayNote')?.addEventListener('input', e => {
      getDayLog(selectedDate).note = e.target.value;
      saveState();
    });

    document.getElementById('c75PhotoInput')?.addEventListener('change', async e => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      try {
        const url = await compressPhoto(f);
        await saveDayPhoto(selectedDate, url);
        const log = getDayLog(selectedDate);
        log.hasPhoto = true;
        log.checks.photo = true;
        saveState();
        renderAll();
        notify('Saved private progress photo on this device. ♡');
      } catch {
        notify('Could not save that photo.');
      }
    });

    root.querySelectorAll('[data-c75-timer]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mins = Number(btn.dataset.c75Timer) || 25;
        const label = btn.dataset.c75TimerLabel || '75 Challenge';
        if (typeof window.openFocusTimer === 'function') {
          window.openFocusTimer(label, 'sprint', 'c75', mins);
        }
      });
    });

    root.querySelectorAll('[data-c75-date]').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedDate = btn.dataset.c75Date;
        renderAll();
      });
    });

    document.getElementById('c75GridModeBtn')?.addEventListener('click', () => {
      radialView = false;
      renderAll();
    });
    document.getElementById('c75MandalaModeBtn')?.addEventListener('click', () => {
      radialView = true;
      renderAll();
    });

    root.querySelectorAll('[data-c75-mandala-day]').forEach(cell => {
      const toggleMandalaCell = () => {
        const ds = cell.dataset.c75MandalaDay;
        const ruleId = cell.dataset.c75RuleId;
        if (!ds || !ruleId) return;
        if (!state.logs[ds]) state.logs[ds] = { checks: {}, waterMl: 0, pages: 0, note: '', hasPhoto: false };
        const log = state.logs[ds];
        const rules = getActiveRules();
        const rule = rules.find(r => r.id === ruleId);
        if (!rule) return;
        const wasDone = isRuleComplete(rule, log);
        if (rule.kind === 'water') {
          log.waterMl = wasDone ? 0 : (state.waterTargetMl || 3000);
          log.checks[ruleId] = !wasDone;
        } else if (rule.kind === 'read') {
          log.pages = wasDone ? 0 : (state.pagesTarget || 10);
          log.checks[ruleId] = !wasDone;
        } else {
          log.checks[ruleId] = !wasDone;
        }
        saveState();
        renderAll();
      };
      cell.addEventListener('click', toggleMandalaCell);
      cell.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleMandalaCell();
        }
      });
    });

    document.getElementById('c75JumpToday')?.addEventListener('click', () => {
      selectedDate = todayStr();
      renderAll();
    });
    document.getElementById('c75RestartBtn')?.addEventListener('click', () => {
      restartPending = true;
      renderAll();
    });
    document.getElementById('c75CancelRestart')?.addEventListener('click', () => {
      restartPending = false;
      renderAll();
    });
    document.getElementById('c75ConfirmRestart')?.addEventListener('click', () => {
      state.startDate = todayStr();
      state.logs = {};
      state.restarts = (Number(state.restarts) || 0) + 1;
      selectedDate = todayStr();
      restartPending = false;
      saveState();
      renderAll();
      notify('Fresh start — Day 1 begins now. You got this! ♡');
    });

    document.getElementById('c75AddRuleForm')?.addEventListener('submit', e => {
      e.preventDefault();
      const input = document.getElementById('c75NewRuleLabel');
      const label = (input?.value || '').trim();
      if (!label) return;
      if (!Array.isArray(state.customRules)) state.customRules = MODES.custom.rules.map(r => ({ ...r }));
      state.customRules.push({ id: 'r_' + Date.now().toString(36), label });
      saveState();
      renderAll();
    });
    root.querySelectorAll('[data-c75-del-rule]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.c75DelRule;
        state.customRules = (state.customRules || []).filter(r => r.id !== id);
        saveState();
        renderAll();
      });
    });
    document.getElementById('c75WaterTarget')?.addEventListener('change', e => {
      const l = Math.max(1, Math.min(6, Number(e.target.value) || 2.5));
      state.waterTargetMl = Math.round(l * 1000);
      saveState();
      renderAll();
    });
    document.getElementById('c75PagesTarget')?.addEventListener('change', e => {
      state.pagesTarget = Math.max(1, Math.min(100, Math.round(Number(e.target.value) || 10)));
      saveState();
      renderAll();
    });
  }

  function initChallenge75(fromBoot = false) {
    if (!state) state = loadState();
    if (!selectedDate) selectedDate = todayStr();
    initialized = true;
    renderAll();
    if (fromBoot && state.active && state.openOnLaunch !== false && typeof window.go === 'function') {
      window.go('challenge75');
    }
  }

  window.DIARY75Challenge = {
    init: initChallenge75,
    render: renderAll,
    syncTakeover: syncTakeoverUI,
    setActive: setChallengeActive,
    recordWorkout,
    recordFocusCompletion,
    exportState,
    mergeRemoteState,
    getSummary,
    getDayStates: () => {
      if (!state) state = loadState();
      const map = {};
      const start = state.startDate || todayStr();
      for (let i = 0; i < 75; i++) {
        const ds = addDays(start, i);
        const st = computeDayStats(ds);
        map[ds] = { done: st.done, total: st.total, pct: st.pct, complete: st.complete };
      }
      return map;
    },
  };

  if (typeof document !== 'undefined') {
    const boot = () => initChallenge75(true);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else setTimeout(boot, 0);
  }
})();
