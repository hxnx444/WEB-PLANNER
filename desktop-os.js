/* ===== DIARY75 Editorial Pink Chapter & Backdrop Engine ===== */
(function initDiary75Chapters(global) {
  'use strict';

  const PREFS_KEY = 'diary75_desktop_prefs_v1';
  const AUDIO_DB_NAME = 'diary75_desktop_audio_db';
  const AUDIO_STORE = 'tracks';

  const DEFAULT_PREFS = {
    wallpaper: 'hearts',
    customWallpaper: '',
    accentTone: '#E11D48',
    clock24h: false,
    washiPattern: 'sakura',
    washiStamp: 'bow',
    showWidgets: {
      music: true
    }
  };

  const CHAPTERS = {
    home: { label: 'Dashboard', page: 'home' },
    week: { label: 'Weekly Folio · 2×4', page: 'week' },
    calendar: { label: 'Calendar', page: 'calendar' },
    uni: { label: 'Uni Desk', page: 'uni' },
    work: { label: 'Work', page: 'folder-work' },
    projects: { label: 'Projects', page: 'folder-projects' },
    coding: { label: 'Coding', page: 'folder-coding' },
    future: { label: 'Future', page: 'folder-future' },
    apps: { label: 'All Chapters', page: 'folder-apps' },
    personal: { label: 'Personal', page: 'folder-personal' },
    journal: { label: 'My Diary', page: 'journal' },
    goals: { label: 'Vision & Goals', page: 'goals' },
    workouts: { label: 'Workouts', page: 'workouts' },
    resources: { label: 'Resources', page: 'resources' },
    challenge75: { label: '75-Day Tracker', page: 'challenge75' },
    scrapbook: { label: 'Gallery', page: 'scrapbook' },
    faith: { label: 'Mood & Faith', page: 'faith' },
    friday: { label: 'FRIDAY Assistant', page: 'friday' },
    settings: { label: 'Settings & Sync', page: 'settings' },
    ring2027: { label: '2027 Pearl Ring', page: 'home' }
  };

  const WALLPAPER_THEMES = {
    hearts: { label: 'Pink Hearts (Default)', className: 'wp-hearts' },
    cherry: { label: 'Cherry Love', className: 'wp-cherry' },
    blush: { label: 'Baby Blush Silk', className: 'wp-blush' },
    gingham: { label: 'Strawberry Check', className: 'wp-gingham' },
    custom: { label: 'Custom Photo', className: 'wp-custom' }
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function cloneDefaults() {
    return JSON.parse(JSON.stringify(DEFAULT_PREFS));
  }

  function readPrefs() {
    const base = cloneDefaults();
    try {
      const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
      if (raw && typeof raw === 'object') {
        if (WALLPAPER_THEMES[raw.wallpaper]) base.wallpaper = raw.wallpaper;
        if (typeof raw.customWallpaper === 'string' && raw.customWallpaper.startsWith('data:image/')) {
          base.customWallpaper = raw.customWallpaper;
        }
        if (typeof raw.accentTone === 'string' && /^#[0-9a-f]{6}$/i.test(raw.accentTone)) {
          base.accentTone = raw.accentTone;
        }
        if (typeof raw.clock24h === 'boolean') base.clock24h = raw.clock24h;
        if (['sakura', 'gingham', 'starlight', 'sage'].includes(raw.washiPattern)) base.washiPattern = raw.washiPattern;
        if (['bow', 'rose', 'pearl', 'heart'].includes(raw.washiStamp)) base.washiStamp = raw.washiStamp;
        if (raw.showWidgets && typeof raw.showWidgets === 'object') {
          base.showWidgets = { ...base.showWidgets, music: raw.showWidgets.music !== false };
        }
      }
    } catch {}
    return base;
  }

  function savePrefs(next, silent = false) {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      if (!silent && typeof global.markExtrasDirty === 'function') global.markExtrasDirty();
    } catch {}
    applyEditorialPrefs(next);
    return next;
  }

  function resolveChapter(key) {
    const clean = String(key || '').replace(/^page-/, '');
    if (CHAPTERS[clean]) return { id: clean, ...CHAPTERS[clean] };
    for (const [k, v] of Object.entries(CHAPTERS)) {
      if (v.page === clean) return { id: k, ...v };
    }
    return null;
  }

  function refreshChapterRenderer(id) {
    if (id === 'work') renderFolderWork();
    if (id === 'projects') renderFolderProjects();
    if (id === 'coding') renderFolderCoding();
    if (id === 'apps') renderFolderApps();
    if (id === 'personal') renderFolderPersonal();
    if (id === 'future') renderFolderFuture();
    if (id === 'uni' && typeof global.renderUni === 'function') global.renderUni();
    if (id === 'journal' && typeof global.renderJournal === 'function') global.renderJournal();
    if (id === 'week' && typeof global.renderWeek === 'function') global.renderWeek();
    if (id === 'calendar' && typeof global.renderCalendar === 'function') global.renderCalendar();
    if (id === 'goals' && typeof global.renderGoals === 'function') global.renderGoals();
    if (id === 'workouts' && typeof global.renderWorkouts === 'function') global.renderWorkouts();
    if (id === 'resources' && typeof global.renderResources === 'function') global.renderResources();
    if (id === 'challenge75' && global.DIARY75Challenge?.init) global.DIARY75Challenge.init();
    if (id === 'track' && typeof global.renderRadialHabitTracker === 'function') global.renderRadialHabitTracker();
    if (id === 'scrapbook' && global.DIARY75Scrapbook?.init) global.DIARY75Scrapbook.init();
    if (id === 'faith' && global.DIARY75Companion?.renderFaith) global.DIARY75Companion.renderFaith();
    if (id === 'settings') renderBackdropSettingsControls();
  }

  function navigateToChapter(key) {
    const meta = resolveChapter(key);
    if (!meta) return false;
    if (typeof global.go === 'function') {
      global.go(meta.page);
    }
    refreshChapterRenderer(meta.id);
    if (meta.id === 'ring2027') {
      $('yearRing2027Section')?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    }
    return true;
  }

  /* ===== Sidebar Audio Mini-Player (Real File Audio + Soft Lo-Fi Chords) ===== */
  let audioDbPromise = null;
  function getAudioDb() {
    if (!global.indexedDB) return Promise.resolve(null);
    if (audioDbPromise) return audioDbPromise;
    audioDbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(AUDIO_DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(AUDIO_STORE)) {
            db.createObjectStore(AUDIO_STORE, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return audioDbPromise;
  }

  async function loadStoredAudioTracks() {
    const db = await getAudioDb();
    if (!db) return [];
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(AUDIO_STORE, 'readonly');
        const req = tx.objectStore(AUDIO_STORE).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  async function saveStoredAudioTrack(rec) {
    const db = await getAudioDb();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(AUDIO_STORE, 'readwrite');
        tx.objectStore(AUDIO_STORE).put(rec);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  const SYNTH_TRACK = {
    id: 'builtin_pink_lofi',
    title: 'Pink Hour Lo-Fi',
    artist: 'Soft Desk Audio',
    kind: 'synth',
    duration: 180
  };

  let playlist = [SYNTH_TRACK];
  let trackIdx = 0;
  let isPlaying = false;
  let htmlAudio = null;
  let synthCtx = null;
  let synthTimer = null;
  let synthMaster = null;
  let synthElapsed = 0;
  let synthStartedAt = 0;
  let musicRafId = null;

  function fmtAudioSec(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function currentTrack() {
    return playlist[trackIdx] || SYNTH_TRACK;
  }

  function getAudioProgress() {
    const tr = currentTrack();
    if (tr.kind === 'file' && htmlAudio) {
      const cur = Number(htmlAudio.currentTime) || 0;
      const dur = Number.isFinite(htmlAudio.duration) && htmlAudio.duration > 0 ? htmlAudio.duration : (tr.duration || 0);
      return { cur, dur };
    }
    const elapsed = isPlaying && synthStartedAt ? synthElapsed + (Date.now() - synthStartedAt) / 1000 : synthElapsed;
    const dur = tr.duration || 180;
    return { cur: elapsed % dur, dur };
  }

  function stopSynthAudio() {
    if (synthTimer) { clearInterval(synthTimer); synthTimer = null; }
    if (synthStartedAt) {
      synthElapsed += (Date.now() - synthStartedAt) / 1000;
      synthStartedAt = 0;
    }
    if (synthMaster && synthCtx) {
      try {
        synthMaster.gain.setTargetAtTime(0.0001, synthCtx.currentTime, 0.06);
      } catch {}
    }
  }

  function playSynthChord(ctx, master, freqs, when, dur) {
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, when);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(0.032, when + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(when);
      osc.stop(when + dur + 0.05);
    }
  }

  function startSynthAudio() {
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return false;
    if (!synthCtx) {
      synthCtx = new AC();
      synthMaster = synthCtx.createGain();
      synthMaster.gain.value = 0.25;
      synthMaster.connect(synthCtx.destination);
    }
    if (synthCtx.state === 'suspended') {
      synthCtx.resume().catch(() => {});
    }
    synthMaster.gain.setTargetAtTime(0.25, synthCtx.currentTime, 0.08);
    const chords = [
      [261.63, 329.63, 392.00, 493.88],
      [220.00, 261.63, 329.63, 392.00],
      [174.61, 220.00, 261.63, 329.63],
      [196.00, 246.94, 293.66, 392.00]
    ];
    let step = 0;
    const trigger = () => {
      if (!isPlaying || currentTrack().kind !== 'synth') return;
      playSynthChord(synthCtx, synthMaster, chords[step % chords.length], synthCtx.currentTime + 0.02, 2.5);
      step += 1;
    };
    trigger();
    if (synthTimer) clearInterval(synthTimer);
    synthTimer = setInterval(trigger, 2600);
    synthStartedAt = Date.now();
    return true;
  }

  function stopCurrentPlayback() {
    isPlaying = false;
    stopSynthAudio();
    if (htmlAudio) {
      try { htmlAudio.pause(); } catch {}
    }
    if (musicRafId) { cancelAnimationFrame(musicRafId); musicRafId = null; }
    syncMusicUI();
  }

  function syncMusicUI() {
    const tr = currentTrack();
    const prog = getAudioProgress();
    const pct = prog.dur > 0 ? Math.max(0, Math.min(100, (prog.cur / prog.dur) * 100)) : 0;
    const card = $('desktopMusicWidget');
    if (!card) return;
    card.classList.toggle('is-playing', isPlaying);
    const tEl = card.querySelector('[data-music-title]');
    const aEl = card.querySelector('[data-music-artist]');
    const tmEl = card.querySelector('[data-music-time]');
    const barEl = card.querySelector('[data-music-fill]');
    const playBtn = card.querySelector('[data-music-toggle]');
    if (tEl) tEl.textContent = tr.title;
    if (aEl) aEl.textContent = tr.artist;
    if (tmEl) tmEl.textContent = `${fmtAudioSec(prog.cur)} / ${fmtAudioSec(prog.dur)}`;
    if (barEl) barEl.style.width = `${pct.toFixed(1)}%`;
    if (playBtn) {
      playBtn.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
      playBtn.setAttribute('aria-label', isPlaying ? 'Pause music' : 'Play music');
      playBtn.textContent = isPlaying ? '❚❚' : '▶';
    }
  }

  function tickMusicLoop() {
    if (!isPlaying) return;
    syncMusicUI();
    musicRafId = requestAnimationFrame(tickMusicLoop);
  }

  function startPlayback() {
    const tr = currentTrack();
    if (tr.kind === 'file') {
      stopSynthAudio();
      if (!htmlAudio) {
        htmlAudio = new Audio();
        htmlAudio.addEventListener('ended', () => nextTrack(true));
        htmlAudio.addEventListener('timeupdate', syncMusicUI);
      }
      if (htmlAudio.src !== tr.url) htmlAudio.src = tr.url;
      isPlaying = true;
      htmlAudio.play().catch(() => {
        isPlaying = false;
        syncMusicUI();
      });
    } else {
      if (htmlAudio) try { htmlAudio.pause(); } catch {}
      isPlaying = startSynthAudio();
    }
    syncMusicUI();
    if (isPlaying) {
      if (musicRafId) cancelAnimationFrame(musicRafId);
      musicRafId = requestAnimationFrame(tickMusicLoop);
    }
  }

  function toggleMusicPlay() {
    if (isPlaying) stopCurrentPlayback();
    else startPlayback();
  }

  function nextTrack(autoAdvance = false) {
    const wasPlaying = isPlaying || autoAdvance;
    stopCurrentPlayback();
    trackIdx = (trackIdx + 1) % playlist.length;
    synthElapsed = 0;
    if (htmlAudio && currentTrack().kind === 'file') htmlAudio.currentTime = 0;
    syncMusicUI();
    if (wasPlaying) startPlayback();
  }

  async function addAudioFiles(fileList) {
    const files = [...(fileList || [])].filter((f) => f && f.type.startsWith('audio/'));
    if (!files.length) return;
    for (const file of files) {
      const id = `trk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const cleanName = String(file.name || 'Audio track').replace(/\.[^.]+$/, '').slice(0, 40);
      const url = URL.createObjectURL(file);
      playlist.push({ id, title: cleanName, artist: 'Your Library', kind: 'file', url, duration: 0 });
      saveStoredAudioTrack({ id, title: cleanName, artist: 'Your Library', blob: file });
    }
    trackIdx = playlist.length - 1;
    startPlayback();
    if (typeof global.toast === 'function') global.toast(`Added ${files.length} audio track${files.length === 1 ? '' : 's'} ♡`);
  }

  async function initStoredPlaylist() {
    const stored = await loadStoredAudioTracks();
    for (const rec of stored) {
      if (rec?.blob && rec?.title) {
        const url = URL.createObjectURL(rec.blob);
        playlist.push({ id: rec.id, title: rec.title, artist: rec.artist || 'Your Library', kind: 'file', url, duration: 0 });
      }
    }
    syncMusicUI();
  }

  /* ===== Curated Projects & Chapter Workspace Renderers ===== */
  function seedCuratedProjectsIfNeeded() {
    const d = global.DIARY75?.getData?.();
    if (!d || !Array.isArray(d.goals)) return;
    const hasDiary75 = d.goals.some((g) => /diary75/i.test(`${g.title || ''} ${g.notes || ''}`));
    const hasAura = d.goals.some((g) => /\baura\b/i.test(`${g.title || ''} ${g.notes || ''}`));
    let changed = false;
    const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    if (!hasDiary75) {
      d.goals.push({
        id: 'proj_diary75_' + uid(),
        title: 'Project DIARY75',
        area: 'Creative',
        progress: 75,
        status: 'In progress',
        focused: true,
        notes: '[Projects] Pink editorial planner, 2027 pearl ring & FRIDAY assistant.',
        milestones: [
          { id: uid(), title: 'Pink editorial workspace & hearts backdrop', done: true },
          { id: uid(), title: '2027 Pearl Ring (365 dots)', done: true },
          { id: uid(), title: 'FRIDAY voice & workspace automation', done: false }
        ]
      });
      changed = true;
    }
    if (!hasAura) {
      d.goals.push({
        id: 'proj_aura_' + uid(),
        title: 'Project AURA',
        area: 'Career',
        progress: 30,
        status: 'In progress',
        focused: true,
        notes: '[Projects][Future] AI entrepreneurship venture — product vision, MVP & launch roadmap.',
        milestones: [
          { id: uid(), title: 'Define core MVP & problem statement', done: true },
          { id: uid(), title: 'Design interactive prototype & brand identity', done: false },
          { id: uid(), title: 'Validate with early testers', done: false }
        ]
      });
      changed = true;
    }
    if (changed && typeof global.save === 'function') {
      global.save(true);
    }
  }

  function renderFolderWork() {
    const host = $('folderWorkBody');
    const d = global.DIARY75?.getData?.();
    if (!host || !d) return;
    const workTasks = (d.tasks || []).filter((t) => t.category === 'Work' || /\bwork\b|\[work\]/i.test(`${t.notes || ''} ${t.title || ''}`));
    const openWork = workTasks.filter((t) => !t.done);
    const doneWork = workTasks.filter((t) => t.done);
    const workEvents = (d.events || []).filter((e) => /\b(work|shift|meeting|interview|intern|client|office)\b/i.test(`${e.title || ''} ${e.notes || ''}`));

    host.innerHTML = `
      <div class="desktop-ws-grid">
        <article class="card">
          <div class="cardhead">
            <h3>Work Tasks &amp; Shifts</h3>
            <span class="meta-text">${openWork.length} open · ${doneWork.length} done</span>
          </div>
          <form class="quickform" id="workQuickAddForm" style="margin-bottom:12px">
            <input class="field" id="workQuickInput" dir="auto" placeholder="Add work task, shift, or deliverable…" required>
            <button class="btn primary" type="submit">＋ Add</button>
          </form>
          <div>
            ${workTasks.length ? workTasks.map((t) => global.taskHTML(t)).join('') : '<div class="empty">No work tasks yet — add a shift or deliverable above.</div>'}
          </div>
        </article>
        <article class="card">
          <div class="cardhead">
            <h3>Work Schedule &amp; Events</h3>
            <button class="btn small soft" type="button" onclick="openModal('event', today())">＋ Event</button>
          </div>
          <div>
            ${workEvents.length ? workEvents.map((e) => `
              <div class="listitem listitem-row">
                <div><strong>${esc(e.title)}</strong><div class="taskmeta">${e.date ? esc(e.date) : ''}${e.time ? ' · ' + esc(e.time) : ''}</div></div>
                <button class="iconbtn" type="button" onclick="openModal('event', null, '${esc(e.id)}')" aria-label="Edit">✎</button>
              </div>
            `).join('') : '<div class="empty">No work meetings or shifts scheduled yet.</div>'}
          </div>
        </article>
      </div>
    `;
    $('workQuickAddForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = $('workQuickInput');
      const title = (inp?.value || '').trim();
      if (!title) return;
      d.tasks.unshift({ id: global.uid(), title, date: global.today(), category: 'Work', priority: 'Normal', done: false, repeat: 'none' });
      global.save();
      if (inp) inp.value = '';
      renderFolderWork();
      if (typeof global.toast === 'function') global.toast('Work task added ♡');
    });
  }

  function renderFolderProjects() {
    const host = $('folderProjectsBody');
    const d = global.DIARY75?.getData?.();
    if (!host || !d) return;
    seedCuratedProjectsIfNeeded();

    const projects = (d.goals || []).filter((g) =>
      /diary75|\baura\b|project|\[projects\]|build|app|saas/i.test(`${g.title || ''} ${g.notes || ''} ${g.area || ''}`)
    );
    const projTasks = (d.tasks || []).filter((t) => /diary75|aura|\[projects\]|project/i.test(`${t.title || ''} ${t.notes || ''}`));

    host.innerHTML = `
      <div class="desktop-ws-toolbar">
        <button type="button" class="btn primary" onclick="openModal('goal')">＋ New project</button>
        <button type="button" class="btn soft" onclick="DIARY75Desktop.askFridayFromFolder('Review my active projects DIARY75 and Project AURA and suggest my highest-leverage next step.')">Ask FRIDAY ✧</button>
      </div>
      <div class="desktop-proj-cards">
        ${projects.map((g) => {
          const gid = esc(g.id);
          const pct = Math.max(0, Math.min(100, Number(g.progress) || 0));
          const ms = Array.isArray(g.milestones) ? g.milestones : [];
          return `
            <article class="card desktop-proj-card">
              <div class="cardhead">
                <div>
                  <span class="meta-text">${esc(g.area || 'Projects')} · ${pct}% complete</span>
                  <h3>${esc(g.title)}</h3>
                </div>
                <button class="btn small soft" type="button" onclick="openModal('goal', null, '${gid}')">Edit</button>
              </div>
              <p class="sub">${esc(String(g.notes || '').replace(/\[Projects\]|\[Future\]/gi, '').trim() || 'Active build track')}</p>
              <div class="progress"><i style="width:${pct}%"></i></div>
              <div class="desktop-ms-list">
                ${ms.map((m) => `
                  <label class="taskrow">
                    <input type="checkbox" class="check" ${m.done ? 'checked' : ''} onchange="toggleMilestone('${gid}','${esc(m.id)}');DIARY75Desktop.refresh('projects')">
                    <span class="tasktext${m.done ? ' done' : ''}">${esc(m.title)}</span>
                  </label>
                `).join('')}
              </div>
              <form class="quickform desktop-ms-form" data-proj-id="${gid}" style="margin-top:10px">
                <input class="field" placeholder="Add milestone…" required>
                <button class="btn small soft" type="submit">＋</button>
              </form>
            </article>
          `;
        }).join('') || '<div class="card empty">No projects found yet — create Project AURA or DIARY75 above.</div>'}
      </div>
      <article class="card" style="margin-top:16px">
        <div class="cardhead">
          <h3>Project Next Actions</h3>
          <button class="btn small soft" type="button" onclick="openModal('task', today())">＋ Action</button>
        </div>
        ${projTasks.length ? projTasks.map((t) => global.taskHTML(t)).join('') : '<div class="empty">Add any task mentioning DIARY75 or AURA to track it here.</div>'}
      </article>
    `;

    host.querySelectorAll('.desktop-ms-form').forEach((form) => {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const gid = form.dataset.projId;
        const inp = form.querySelector('input');
        const title = (inp?.value || '').trim();
        if (!title) return;
        const g = d.goals.find((x) => x.id === gid);
        if (!g) return;
        if (!Array.isArray(g.milestones)) g.milestones = [];
        g.milestones.push({ id: global.uid(), title, done: false });
        if (typeof global.recalcGoalProgress === 'function') global.recalcGoalProgress(g);
        global.save();
        renderFolderProjects();
      });
    });
  }

  function renderFolderCoding() {
    const host = $('folderCodingBody');
    const d = global.DIARY75?.getData?.();
    if (!host || !d) return;
    const codingTasks = (d.tasks || []).filter((t) => /\b(code|coding|python|js|react|ai|ml|llm|git|repo|api|leetcode|algo|debug|build)\b/i.test(`${t.title || ''} ${t.notes || ''}`));
    const codingRes = (d.resources || []).filter((r) => r.category === 'Learning' || r.category === 'Tools' || /\b(code|ai|ml|python|docs|github|dev|api)\b/i.test(`${r.title || ''} ${r.subject || ''} ${r.notes || ''}`));
    const repoStat = $('fridayRepoStatus')?.textContent || 'Open FRIDAY Insights to index any GitHub repo or folder.';

    host.innerHTML = `
      <div class="desktop-ws-grid">
        <article class="card">
          <div class="cardhead">
            <h3>AI Engineering &amp; Coding Queue</h3>
            <span class="meta-text">${codingTasks.filter((t) => !t.done).length} open</span>
          </div>
          <form class="quickform" id="codingQuickForm" style="margin-bottom:12px">
            <input class="field" id="codingQuickInput" dir="auto" placeholder="Add coding / AI engineering task (e.g. Build RAG pipeline)…" required>
            <button class="btn primary" type="submit">＋ Add</button>
          </form>
          <div>
            ${codingTasks.length ? codingTasks.map((t) => global.taskHTML(t)).join('') : '<div class="empty">Add a coding sprint, PyTorch lab, or API feature above.</div>'}
          </div>
        </article>
        <div style="display:grid;gap:16px;align-content:start">
          <article class="card">
            <div class="cardhead">
              <h3>Repo &amp; FRIDAY Codebase</h3>
              <button class="btn small primary" type="button" onclick="go('friday')">Ask FRIDAY</button>
            </div>
            <p class="sub">${esc(repoStat)}</p>
            <div class="toolbar" style="margin-top:10px">
              <button class="btn small soft" type="button" onclick="go('uni');switchUniTab('decks')">Study Flashcards</button>
              <button class="btn small soft" type="button" onclick="openFocusTimer()">◷ 50m Deep Coding</button>
            </div>
          </article>
          <article class="card">
            <div class="cardhead">
              <h3>Technical Docs &amp; Links</h3>
              <button class="btn small soft" type="button" onclick="go('resources')">All Resources</button>
            </div>
            ${codingRes.length ? codingRes.slice(0, 6).map((r) => `
              <div class="listitem listitem-row">
                <div><strong>${esc(r.title)}</strong><div class="taskmeta">${esc(r.category || 'Learning')}${r.subject ? ' · ' + esc(r.subject) : ''}</div></div>
                ${r.url ? `<a class="btn small soft" href="${esc(r.url)}" target="_blank" rel="noopener">Open ↗</a>` : ''}
              </div>
            `).join('') : '<div class="empty">Save coding docs or AI papers in Resources.</div>'}
          </article>
        </div>
      </div>
    `;
    $('codingQuickForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = $('codingQuickInput');
      const title = (inp?.value || '').trim();
      if (!title) return;
      d.tasks.unshift({ id: global.uid(), title, date: global.today(), category: 'Personal', priority: 'High', done: false, notes: 'Coding & AI Engineering' });
      global.save();
      if (inp) inp.value = '';
      renderFolderCoding();
      if (typeof global.toast === 'function') global.toast('Coding task saved ♡');
    });
  }

  function renderFolderApps() {
    const host = $('folderAppsBody');
    if (!host) return;
    const apps = [
      { id: 'home', name: '2027 Pearl Ring', desc: '365 interactive pearl dots & 6 daily growth areas', meta: 'Daily Anchor' },
      { id: 'week', name: 'Weekly Folio', desc: 'Classic 2×4 editorial spread & Sunday reset', meta: 'Planning' },
      { id: 'calendar', name: 'Monthly Calendar', desc: 'Events, deadlines & day breakdown', meta: 'Planning' },
      { id: 'challenge75', name: '75-Day Tracker', desc: 'Daily stamps, chapters & photo check-ins', meta: 'Habits' },
      { id: 'focus', name: 'Study Sanctuary', desc: 'Pomodoro timer, ambient sound & keepsakes', meta: 'Focus', action: () => global.openFocusTimer?.() },
      { id: 'faith', name: 'Mood & Faith', desc: 'Prayer times, Madina Athan, Quran & Tasbih', meta: 'Devotion' },
      { id: 'workouts', name: 'Workouts', desc: 'Soft strength sessions, rhythm & timer', meta: 'Body' },
      { id: 'scrapbook', name: 'Gallery', desc: 'Saved visual inspo & album masonry', meta: 'Keepsakes' },
      { id: 'resources', name: 'Resources Shelf', desc: 'Saved links, Google Drive files & handouts', meta: 'Library' },
      { id: 'goals', name: 'Vision & Goals', desc: 'Goals & drag-and-drop Vision Board', meta: 'Vision' },
      { id: 'friday', name: 'FRIDAY Assistant', desc: 'Voice call, memory, repo index & triage', meta: 'AI Companion' },
      { id: 'settings', name: 'Settings & Sync', desc: 'Backdrop themes, Google Drive & backup', meta: 'Preferences' }
    ];

    host.innerHTML = `
      <div class="desktop-apps-grid">
        ${apps.map((a) => `
          <button type="button" class="desktop-app-tile" data-app-launch="${esc(a.id)}">
            <span class="meta-text">${esc(a.meta)}</span>
            <strong>${esc(a.name)}</strong>
            <small>${esc(a.desc)}</small>
          </button>
        `).join('')}
      </div>
    `;
    host.querySelectorAll('[data-app-launch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hit = apps.find((x) => x.id === btn.dataset.appLaunch);
        if (hit?.action) hit.action();
        else if (hit) navigateToChapter(hit.id);
      });
    });
  }

  function renderFolderPersonal() {
    const host = $('folderPersonalBody');
    const d = global.DIARY75?.getData?.();
    if (!host || !d) return;
    const yr = typeof global.readYearRing === 'function' ? global.readYearRing() : { ticks: [], areas: [] };
    const tKey = typeof global.today === 'function' ? global.today() : new Date().toISOString().slice(0, 10);
    const todayDots = (yr.ticks || []).filter((t) => t.date === tKey).length;
    const personalTasks = (d.tasks || []).filter((t) => ['Personal', 'Wellness', 'Errands', 'CARE'].includes(t.category || 'Personal'));
    const curInt = typeof global.readIntentions === 'function' ? (global.readIntentions()[tKey] || {}) : {};
    const well = typeof global.readWellness === 'function' ? (global.readWellness()[tKey] || {}) : {};

    host.innerHTML = `
      <div class="desktop-ws-grid">
        <article class="card">
          <div class="cardhead">
            <div>
              <span class="meta-text">2027 Pearl Ring</span>
              <h3>${(yr.ticks || []).length} / 365 pearls lit</h3>
            </div>
            <button type="button" class="btn primary" onclick="go('home')">View Ring ✧</button>
          </div>
          <p class="sub">${todayDots} / 6 growth areas checked off today.</p>
          <div class="prompt-chips" style="margin-top:10px">
            ${(yr.areas || []).map((a) => {
              const done = (yr.ticks || []).some((t) => t.date === tKey && t.areaId === a.id);
              return `<button type="button" class="chip-btn${done ? ' active' : ''}" onclick="toggleYearRingGoal('${esc(a.id)}');DIARY75Desktop.refresh('personal')">${done ? '✓ ' : '○ '}${esc(a.name)}</button>`;
            }).join('')}
          </div>
        </article>
        <article class="card">
          <div class="cardhead">
            <h3>Today's Check-in</h3>
            <span class="meta-text">Water ${Number(well.water) || 0}/8</span>
          </div>
          <div class="prompt-chips" style="margin-bottom:10px">
            ${['Calm', 'Soft', 'Bright', 'Focused', 'Low'].map((m) => `
              <button type="button" class="chip-btn${curInt.mood === m ? ' active' : ''}" onclick="setPinkHourMood('${m}');DIARY75Desktop.refresh('personal')">${m}</button>
            `).join('')}
          </div>
          <div class="toolbar">
            <button class="btn small soft" type="button" onclick="toggleWaterCup(${Math.min(8, (Number(well.water) || 0) + 1)});DIARY75Desktop.refresh('personal')">💧 +1 Cup</button>
            <button class="btn small soft" type="button" onclick="go('challenge75')">◇ 75-Day Tracker</button>
          </div>
        </article>
      </div>
      <article class="card" style="margin-top:16px">
        <div class="cardhead">
          <h3>Personal &amp; Self-Care List</h3>
          <button class="btn small primary" type="button" onclick="openModal('task', today())">＋ Task</button>
        </div>
        ${personalTasks.length ? personalTasks.slice(0, 12).map((t) => global.taskHTML(t)).join('') : '<div class="empty">A calm blank slate for today.</div>'}
      </article>
    `;
  }

  function renderFolderFuture() {
    const host = $('folderFutureBody');
    const d = global.DIARY75?.getData?.();
    if (!host || !d) return;
    seedCuratedProjectsIfNeeded();
    const futureGoals = (d.goals || []).filter((g) => g.area === 'Career' || /future|aura|ai\b|finance|wealth|career|startup|venture|\[future\]/i.test(`${g.title || ''} ${g.notes || ''}`));

    host.innerHTML = `
      <div class="desktop-ws-toolbar">
        <button type="button" class="btn primary" onclick="openModal('goal')">＋ Add long-term goal</button>
        <button type="button" class="btn soft" onclick="go('goals');switchGoalsTab('vision')">Open Vision Board ✧</button>
      </div>
      <div class="desktop-future-tracks">
        <div class="card desktop-track-card">
          <span class="meta-text">01 · Engineering</span>
          <h3>AI Engineering Roadmap</h3>
          <p class="sub">Systems thinking, LLM tooling, applied ML &amp; shipping real AI software.</p>
          <button class="btn small soft" type="button" onclick="go('folder-coding')">Open Coding →</button>
        </div>
        <div class="card desktop-track-card">
          <span class="meta-text">02 · Venture</span>
          <h3>Entrepreneurship &amp; Project AURA</h3>
          <p class="sub">Founder mindset, product strategy &amp; turning personal builds into ventures.</p>
          <button class="btn small soft" type="button" onclick="go('folder-projects')">Open Projects →</button>
        </div>
        <div class="card desktop-track-card">
          <span class="meta-text">03 · Freedom</span>
          <h3>Financial Independence</h3>
          <p class="sub">Income skills, intentional saving &amp; long-term freedom milestones.</p>
          <button class="btn small soft" type="button" onclick="openModal('goal')">＋ Set Finance Milestone</button>
        </div>
      </div>
      <article class="card" style="margin-top:16px">
        <div class="cardhead">
          <h3>Future &amp; Career Milestones</h3>
          <span class="meta-text">${futureGoals.length} active</span>
        </div>
        ${futureGoals.length ? futureGoals.map((g) => `
          <div class="listitem listitem-row">
            <div>
              <strong>${esc(g.title)}</strong>
              <div class="taskmeta">${esc(g.area || 'Career')} · ${Number(g.progress) || 0}% complete</div>
            </div>
            <button class="btn small soft" type="button" onclick="openModal('goal', null, '${esc(g.id)}')">Edit</button>
          </div>
        `).join('') : '<div class="empty">Add your AI engineering, AURA, and financial independence goals above.</div>'}
      </article>
    `;
  }

  /* ===== Backdrop Personalization & Home Check-in ===== */
  function applyEditorialPrefs(prefs = readPrefs()) {
    const html = document.documentElement;
    html.classList.add('pink-editorial-world');
    html.dataset.desktopWallpaper = prefs.wallpaper;
    html.dataset.washiPattern = prefs.washiPattern || 'sakura';
    html.dataset.washiStamp = prefs.washiStamp || 'bow';

    document.querySelectorAll('[data-washi-pat]').forEach((b) => {
      b.classList.toggle('active', b.dataset.washiPat === html.dataset.washiPattern);
    });
    document.querySelectorAll('[data-washi-stamp]').forEach((b) => {
      b.classList.toggle('active', b.dataset.washiStamp === html.dataset.washiStamp);
    });

    const bgEl = $('desktopWallpaperLayer');
    if (bgEl) {
      Object.values(WALLPAPER_THEMES).forEach((t) => bgEl.classList.remove(t.className));
      bgEl.classList.add((WALLPAPER_THEMES[prefs.wallpaper] || WALLPAPER_THEMES.hearts).className);
      if (prefs.wallpaper === 'custom' && prefs.customWallpaper) {
        bgEl.style.backgroundImage = `url("${prefs.customWallpaper}")`;
      } else if (prefs.wallpaper === 'hearts') {
        bgEl.style.backgroundImage = "url('./assets/pink-hearts-wallpaper.png'), url('/assets/aistudio/pink_hearts_vector_3840x2400_0e718d90.png')";
      } else {
        bgEl.style.backgroundImage = '';
      }
    }

    const musicEl = $('desktopMusicWidget');
    if (musicEl) {
      musicEl.hidden = prefs.showWidgets?.music === false;
    }

    if (typeof global.updateY2kPixelClock === 'function') global.updateY2kPixelClock();
    renderBackdropSettingsControls();
  }

  function renderBackdropSettingsControls() {
    const prefs = readPrefs();
    document.querySelectorAll('[data-wp-pick]').forEach((b) => {
      b.classList.toggle('active', b.dataset.wpPick === prefs.wallpaper);
    });
    const c24 = $('deskClock24Toggle');
    if (c24) c24.checked = Boolean(prefs.clock24h);
    document.querySelectorAll('[data-desk-widget-toggle]').forEach((chk) => {
      if (chk.dataset.deskWidgetToggle === 'music') {
        chk.checked = prefs.showWidgets?.music !== false;
      }
    });
  }

  function getChapterContextSummary() {
    const d = global.DIARY75?.getData?.();
    if (!d) return null;
    const workOpen = (d.tasks || []).filter((t) => !t.done && (t.category === 'Work' || /\bwork\b|\[work\]/i.test(`${t.notes || ''} ${t.title || ''}`))).length;
    const codingOpen = (d.tasks || []).filter((t) => !t.done && /\b(code|coding|python|js|react|ai|ml|llm|git|repo|api|leetcode|algo|debug|build)\b/i.test(`${t.title || ''} ${t.notes || ''}`)).length;
    const projects = (d.goals || [])
      .filter((g) => /diary75|\baura\b|project|\[projects\]/i.test(`${g.title || ''} ${g.notes || ''}`))
      .slice(0, 6)
      .map((g) => {
        const ms = Array.isArray(g.milestones) ? g.milestones : [];
        const nextMs = ms.find((m) => !m.done)?.title || '';
        return {
          title: g.title,
          progress: Math.max(0, Math.min(100, Number(g.progress) || 0)),
          status: g.status || 'In progress',
          nextMilestone: nextMs
        };
      });
    return { workOpen, codingOpen, projects };
  }

  function renderHomeFridayQuickChips(d, tKey, yr) {
    const box = $('homeFridayQuickChips');
    if (!box) return;
    const overdue = (d.tasks || []).filter((t) => !t.done && t.date && t.date < tKey).length;
    const openToday = (d.tasks || []).filter((t) => t.date === tKey && !t.done).length;
    const nextUni = (d.assessments || []).filter((a) => !a.done && a.date >= tKey)
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))[0];
    const todayPearls = (yr.ticks || []).filter((t) => t.date === tKey).length;
    const hr = new Date().getHours();

    const chips = [];
    if (overdue > 0) {
      chips.push({ label: `Tidy ${overdue} overdue`, prompt: 'Tidy my overdue tasks calmly and suggest what belongs today.' });
    } else if (openToday > 0) {
      chips.push({ label: 'Next 2h plan', prompt: 'Give me a focused, time-blocked plan for my next 2 hours based on my open tasks and energy.' });
    }
    if (nextUni) {
      const shortTitle = String(nextUni.title || 'Next exam').slice(0, 18);
      chips.push({ label: `Uni: ${shortTitle}`, prompt: `Check my upcoming Uni deadline "${nextUni.title}" and suggest my smartest prep step.` });
    }
    if (hr >= 18) {
      chips.push({ label: 'Evening wrap-up', prompt: 'Review how today went and give me a gentle evening wind-down and pearl check.' });
    } else if (todayPearls < 6) {
      chips.push({ label: `Pearl Ring (${todayPearls}/6)`, prompt: 'Check my 2027 Pearl Ring areas and tell me which pearl makes the most sense to light today.' });
    }
    if (chips.length < 3) {
      chips.push({ label: '1% Better Step', prompt: 'Give me my 1% improvement step for today based on my consistency and growth review.' });
    }
    if (chips.length < 3) {
      chips.push({ label: 'Grill me ✦', prompt: 'Grill me on my priorities and hold me accountable.' });
    }
    if (chips.length < 3) {
      chips.push({ label: 'Next 2h plan', prompt: 'Give me a focused, time-blocked plan for my next 2 hours based on my open tasks and energy.' });
    }

    const picked = [];
    const seen = new Set();
    for (const c of chips) {
      if (seen.has(c.label)) continue;
      seen.add(c.label);
      picked.push(c);
      if (picked.length === 3) break;
    }

    box.innerHTML = picked.map((c) => `
      <button type="button" class="hfc-quick-chip" data-home-chip-prompt="${esc(c.prompt)}">${esc(c.label)}</button>
    `).join('');
    box.querySelectorAll('[data-home-chip-prompt]').forEach((btn) => {
      btn.addEventListener('click', () => askHomeFriday(btn.dataset.homeChipPrompt || ''));
    });
  }

  let cachedGrowthReview = null;

  function renderHomeGrowthHub() {
    const hub = $('homeGrowthHub');
    if (!hub) return;
    const d = global.DIARY75?.getData?.() || {};
    const yr = typeof global.readYearRing === 'function' ? global.readYearRing() : null;
    const tKey = typeof global.today === 'function' ? global.today() : (global.DIARY75Core?.localDateString?.() || new Date().toISOString().slice(0, 10));
    let focusMap = {};
    let habits = [];
    try { focusMap = JSON.parse(localStorage.getItem('diary75_focus') || '{}'); } catch {}
    try { habits = JSON.parse(localStorage.getItem('diary75_habits') || '[]'); } catch {}

    const reviewData = {
      ...d,
      yearRing: yr,
      focus: focusMap,
      habits
    };

    const review = global.DIARY75Core?.computeGrowthReview
      ? global.DIARY75Core.computeGrowthReview(reviewData, { today: tKey })
      : null;

    if (!review) return;
    cachedGrowthReview = review;

    if ($('hghStreakDays')) $('hghStreakDays').textContent = String(review.streakDays);
    if ($('hghConsistency7d')) $('hghConsistency7d').textContent = `${review.consistencyScore7d}%`;
    if ($('hghFocusMin')) $('hghFocusMin').textContent = `${review.focusMinutes7d}m`;
    if ($('hghTasksRate')) $('hghTasksRate').textContent = `${review.tasksVelocity.rate}%`;
    if ($('hghNeglectedArea')) {
      $('hghNeglectedArea').textContent = review.neglectedArea ? review.neglectedArea.name : 'Balanced';
      $('hghNeglectedArea').title = review.neglectedArea ? `${review.neglectedArea.ticks7d}/7 days active` : 'All areas touched';
    }
    const fmtDelta = (val, unit = '') => {
      const n = Number(val) || 0;
      if (n === 0) return 'steady vs last wk';
      return `${n > 0 ? '+' : ''}${n}${unit} vs last wk`;
    };
    const setDelta = (id, val, unit = '') => {
      const el = $(id);
      if (!el) return;
      const n = Number(val) || 0;
      el.textContent = fmtDelta(n, unit);
      el.classList.toggle('is-up', n > 0);
      el.classList.toggle('is-down', n < 0);
    };
    if (review.deltas) {
      setDelta('hghConsistencyDelta', review.deltas.consistency, '%');
      setDelta('hghFocusDelta', review.deltas.focusMinutes, 'm');
      setDelta('hghTasksDelta', review.deltas.tasksRate, '%');
    }
    const trendHost = $('hghTrend30d');
    if (trendHost && Array.isArray(review.dailySeries30d)) {
      trendHost.innerHTML = review.dailySeries30d.map((pt) => {
        const cls = pt.score >= 3 ? 'is-high' : (pt.score === 2 ? 'is-mid' : (pt.score === 1 ? 'is-low' : ''));
        const tip = `${pt.date}: ${pt.active ? `${pt.focusMinutes}m focus · ${pt.tasksDone} done` : 'rest day'}`;
        return `<span class="hgh-trend-bar ${cls}" style="--bar-lvl:${Math.max(18, pt.score * 32)}%" title="${esc(tip)}" aria-hidden="true"></span>`;
      }).join('');
    }
    const trendMeta = $('hghTrend30dMeta');
    if (trendMeta) {
      trendMeta.textContent = `${review.activeDays30d}/30 active days (${review.consistencyScore30d}%)`;
    }
    if ($('hghActionStep')) $('hghActionStep').textContent = review.onePercentStep;
    if ($('hghActionTag')) {
      const tagLabels = { area: 'Balance', focus: 'Deep Work', tasks: 'Priority', wellness: 'Recovery', planning: 'Vision' };
      $('hghActionTag').textContent = tagLabels[review.onePercentCategory] || '1% Better';
    }
    if ($('hghActionPrimaryBtn')) {
      if (review.onePercentCategory === 'focus') {
        $('hghActionPrimaryBtn').textContent = 'Start 25m Focus ⏱';
      } else if (review.onePercentCategory === 'area') {
        $('hghActionPrimaryBtn').textContent = review.neglectedArea ? `Light ${review.neglectedArea.name} ✧` : 'Open 2027 Ring ✧';
      } else if (review.onePercentCategory === 'tasks') {
        $('hghActionPrimaryBtn').textContent = 'Open Today\'s List ✎';
      } else {
        $('hghActionPrimaryBtn').textContent = 'Start 25m Focus ⏱';
      }
    }

    const pillsHost = $('hghAreaPills');
    if (pillsHost && Array.isArray(review.areaBreakdown)) {
      pillsHost.innerHTML = review.areaBreakdown.map((a) => {
        const isStrong = review.strongestArea && review.strongestArea.id === a.id && a.ticks7d > 0;
        const isNeg = review.neglectedArea && review.neglectedArea.id === a.id && a.ticks7d === 0;
        const cls = isStrong ? 'hgh-area-item is-strong' : (isNeg ? 'hgh-area-item is-neglected' : 'hgh-area-item');
        return `<button type="button" class="${cls} hgh-area-btn" data-area-id="${esc(a.id)}" onclick="window.DIARY75Desktop?.toggleAreaFromHub?.('${esc(a.id)}')" aria-label="Toggle ${esc(a.name)} dot for today"><span class="hgh-area-dot"></span><strong>${esc(a.name)}</strong> · <span class="tabular-nums">${a.ticks7d}/7d</span></button>`;
      }).join('');
    }
  }

  function toggleAreaFromHub(areaId) {
    if (typeof global.toggleYearRingGoal === 'function') {
      global.toggleYearRingGoal(areaId);
      renderHomeGrowthHub();
    }
  }

  function refreshGrowthHubWithFeedback() {
    const btn = $('hghRefreshBtn');
    if (btn) {
      btn.classList.add('is-spinning');
      setTimeout(() => btn.classList.remove('is-spinning'), 600);
    }
    renderHomeGrowthHub();
    if (typeof global.toast === 'function') {
      global.toast('Growth metrics refreshed ♡');
    }
  }

  function handleGrowthAction(type) {
    if (type === 'coach') {
      const prompt = cachedGrowthReview?.coachingPrompts?.[0] || 'How can I make a 1% improvement today and stay consistent?';
      askHomeFriday(prompt);
      return;
    }
    if (type === 'primary') {
      const cat = cachedGrowthReview?.onePercentCategory || 'focus';
      if (cat === 'focus') {
        if (typeof global.openFocusTimer === 'function') global.openFocusTimer('Focus sprint', 'sprint', 'sprint', 25);
      } else if (cat === 'area') {
        if (cachedGrowthReview?.neglectedArea && typeof global.toggleYearRingGoal === 'function') {
          global.toggleYearRingGoal(cachedGrowthReview.neglectedArea.id);
          renderHomeGrowthHub();
        } else if (typeof global.openYearRingModal === 'function') {
          global.openYearRingModal();
        }
      } else if (cat === 'tasks') {
        if (typeof global.setHomeViewMode === 'function') global.setHomeViewMode('today');
        requestAnimationFrame(() => {
          const inp = $('phRitualInput');
          if (inp) {
            inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
            inp.focus();
          }
        });
      } else {
        if (typeof global.openFocusTimer === 'function') global.openFocusTimer('Focus sprint', 'sprint', 'sprint', 25);
      }
    }
  }

  function updateHomeFridaySummary() {
    const line = $('homeFridaySummary');
    const d = global.DIARY75?.getData?.();
    if (!d) return;
    const tKey = typeof global.today === 'function' ? global.today() : new Date().toISOString().slice(0, 10);
    const open = (d.tasks || []).filter((t) => t.date === tKey && !t.done).length;
    const uni = (d.assessments || []).filter((a) => !a.done && a.date >= tKey).length;
    const yr = typeof global.readYearRing === 'function' ? global.readYearRing() : { ticks: [] };
    const todayPearls = (yr.ticks || []).filter((t) => t.date === tKey).length;
    if (line) line.textContent = `${open} open today · ${uni} upcoming uni · ${todayPearls}/6 pearls`;
    renderHomeFridayQuickChips(d, tKey, yr);
    renderHomeGrowthHub();
  }

  /* ===== Natural Navigation & Quick Chapter Command Bridge for FRIDAY ===== */
  function executeNaturalChapterCommand(rawText) {
    const raw = String(rawText || '').trim();
    const msg = raw.toLowerCase();
    if (!msg) return null;

    if (/\b(grill me|quiz me|test me|hold me accountable|interrogate me)\b/i.test(msg)) {
      renderHomeGrowthHub();
      const d = global.DIARY75?.getData?.() || {};
      const tKey = typeof global.today === 'function' ? global.today() : new Date().toISOString().slice(0, 10);
      const openTasks = (d.tasks || []).filter((t) => t.date === tKey && !t.done);
      const overdue = (d.tasks || []).filter((t) => t.date && t.date < tKey && !t.done);
      const nextUni = (d.assessments || []).filter((a) => !a.done && a.date >= tKey)
        .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))[0];
      const yr = typeof global.readYearRing === 'function' ? global.readYearRing() : { ticks: [] };
      const doneTodayPearls = new Set((yr.ticks || []).filter((t) => t.date === tKey).map((t) => t.areaId)).size;
      const rev = cachedGrowthReview;

      let reply = `**Right. You asked for it, Hana — zero excuses, pure accountability.**\n\n`;
      if (overdue.length > 0) {
        reply += `1. **The Overdue Reality**: You have **${overdue.length} overdue task${overdue.length === 1 ? '' : 's'}** lingering on your board. What is the actual blocker, and will you tackle "${overdue[0].title}" or scrap it?\n`;
      } else if (openTasks.length > 0) {
        reply += `1. **Today's Execution**: You have **${openTasks.length} open task${openTasks.length === 1 ? '' : 's'}** scheduled. Which single one moves the needle most, and why haven't you started a 25m sprint on it?\n`;
      } else {
        reply += `1. **Daily Priorities**: Your daily task list is completely empty. Are you actually resting, or avoiding planning tomorrow's commitments?\n`;
      }

      if (nextUni) {
        reply += `2. **Uni & Academic Target**: Your next deadline is **"${nextUni.title}"** (due ${nextUni.date}). Can you explain the core concept or write the draft outline right now without looking at your notes?\n`;
      } else if (rev?.neglectedArea) {
        reply += `2. **Neglected Life Area**: You haven't touched **${rev.neglectedArea.name}** all week. What 15-minute action will you commit to before tonight ends?\n`;
      } else {
        reply += `2. **Momentum**: ${doneTodayPearls}/6 Pearl Ring areas logged today. What is the missing anchor for tonight?\n`;
      }

      reply += `3. **Active Recall Challenge**: Pick one concept from your studies or Project AURA and summarize it in two concise sentences. No passive rereading.\n\n` +
        `_Reply with your answers or click "Start 25m Focus" below to prove it._`;

      return { action: 'grill', reply };
    }

    if (/\b(help me improve|how (?:can|do) i improve|growth review|1% better|coach me|consistency rate|my progress|how am i doing)\b/i.test(msg)) {
      renderHomeGrowthHub();
      const rev = cachedGrowthReview;
      if (rev) {
        const reply = `**Your Growth & Consistency Review, Hana**\n\n` +
          `• **7-day consistency**: ${rev.consistencyScore7d}% (${rev.activeDays7d}/7 days active)\n` +
          `• **Current streak**: ${rev.streakDays} day${rev.streakDays === 1 ? '' : 's'}\n` +
          `• **Deep focus**: ${rev.focusMinutes7d}m logged this week\n` +
          `• **Strongest area**: ${rev.strongestArea ? rev.strongestArea.name : 'Balanced'}\n` +
          (rev.neglectedArea ? `• **Needs love**: ${rev.neglectedArea.name} (${rev.neglectedArea.ticks7d} ticks this week)\n\n` : '\n') +
          `**Your 1% Better Step for Today:**\n${rev.onePercentStep}`;
        return { action: 'growth', reply };
      }
    }

    const pearlTick = raw.match(/^(?:please\s+)?(?:tick|light|complete|check\s*off|mark)\s+(?:the\s+|my\s+)?(?:pearl(?:\s+ring)?\s+(?:area\s+|goal\s+)?|2027\s+pearl\s+)?(.+?)(?:\s+pearl|\s+done)?\s*$/i);
    if (pearlTick && /\b(pearl|2027\s+ring|life\s+area)\b/i.test(raw) && typeof global.readYearRing === 'function' && typeof global.toggleYearRingGoal === 'function') {
      const q = pearlTick[1].replace(/\b(the|my|pearl|ring|goal|area|for|today|done)\b/gi, '').trim().toLowerCase();
      const state = global.readYearRing();
      const hit = (state.areas || []).find((a) => {
        const nm = String(a.name || '').toLowerCase();
        const id = String(a.id || '').toLowerCase();
        const dg = String(a.dailyGoal || '').toLowerCase();
        return q && (id === q || nm === q || nm.includes(q) || q.includes(nm) || dg.includes(q));
      });
      if (hit) {
        const tKey = typeof global.today === 'function' ? global.today() : new Date().toISOString().slice(0, 10);
        const already = (state.ticks || []).some((t) => t.date === tKey && t.areaId === hit.id);
        if (already) {
          return { action: 'yearRing', reply: `Your **${hit.name}** pearl is already lit for today, Hana.` };
        }
        global.toggleYearRingGoal(hit.id);
        const nextTotal = (state.ticks || []).length + 1;
        return { action: 'yearRing', reply: `Lit dot **#${nextTotal}** for **${hit.name}** in your 2027 Pearl Ring.` };
      }
    }

    if (/^(?:please\s+)?start\s+(?:a\s+)?(?:(\d+)\s*[- ]?(?:min|minute)\s+)?focus(?:\s+(?:sprint|timer|session))?\b/i.test(msg)) {
      const m = msg.match(/\b(\d+)\s*[- ]?(?:min|minute)\b/);
      const mins = m ? Math.max(5, Math.min(90, Number(m[1]))) : 25;
      if (typeof global.startFocusSprint === 'function') global.startFocusSprint('Focus sprint', mins);
      else if (typeof global.openFocusTimer === 'function') global.openFocusTimer('Focus sprint', 'sprint', 'sprint', mins);
      return { action: 'focus', reply: `Started a **${mins}-minute** focus sprint for you, Hana.` };
    }

    if (!/\b(open|show|launch|go\s+to|switch\s+to)\b/.test(msg)) return null;

    const targets = [
      { re: /\b(uni|university|classes|exams|assessments|study)\b/, id: 'uni', label: 'Uni Desk' },
      { re: /\b(work|shift|shifts)\b/, id: 'work', label: 'Work' },
      { re: /\b(aura|diary75|projects?)\b/, id: 'projects', label: 'Projects' },
      { re: /\b(coding|code|dev|github|ai\s+engineering)\b/, id: 'coding', label: 'Coding' },
      { re: /\b(future|career|roadmap|finance|entrepreneur)\b/, id: 'future', label: 'Future' },
      { re: /\b(personal|habits|self[- ]?care|check[- ]?in)\b/, id: 'personal', label: 'Personal' },
      { re: /\b(journal|diary)\b/, id: 'journal', label: 'My Diary' },
      { re: /\b(week|weekly|spread|folio)\b/, id: 'week', label: 'Weekly Folio' },
      { re: /\b(calendar|month)\b/, id: 'calendar', label: 'Calendar' },
      { re: /\b(2027|pearl\s+ring|year\s+ring|365)\b/, id: 'ring2027', label: '2027 Pearl Ring' },
      { re: /\b(75|challenge)\b/, id: 'challenge75', label: '75-Day Tracker' },
      { re: /\b(faith|prayer|azkar|quran)\b/, id: 'faith', label: 'Mood & Faith' },
      { re: /\b(workout|workouts|fitness)\b/, id: 'workouts', label: 'Workouts' },
      { re: /\b(gallery|scrapbook|photos)\b/, id: 'scrapbook', label: 'Gallery' },
      { re: /\b(resources|reading|shelf)\b/, id: 'resources', label: 'Resources' },
      { re: /\b(goals|vision\s+board)\b/, id: 'goals', label: 'Vision & Goals' },
      { re: /\b(settings|wallpaper|sync|backup)\b/, id: 'settings', label: 'Settings & Sync' },
      { re: /\b(home|dashboard)\b/, id: 'home', label: 'Dashboard' }
    ];

    for (const t of targets) {
      if (t.re.test(msg)) {
        navigateToChapter(t.id);
        return { action: t.id, reply: `Opening **${t.label}** for you, Hana.` };
      }
    }
    return null;
  }

  function formatHomeFridayText(text) {
    const safe = esc(String(text || '').trim());
    return safe
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/_(.+?)_/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\n{2,}/g, '<br><br>')
      .replace(/\n/g, '<br>');
  }

  let stagedHomeActions = [];

  function approveHomeStagedActions() {
    if (!stagedHomeActions || !stagedHomeActions.length) {
      if (typeof global.go === 'function') global.go('friday');
      return;
    }
    const acts = stagedHomeActions;
    stagedHomeActions = [];
    const propBox = $('homeFridayProposalNote');
    if (propBox) propBox.hidden = true;

    const fa = global.DIARY75FridayActions;
    if (typeof fa?.applyPlannerActions === 'function') {
      const d = global.DIARY75?.getData?.() || {};
      const extraKeys = ['wellness', 'timetable', 'studyDecks', 'alarms'];
      const nonExtra = acts.filter((a) => ![...extraKeys, 'focus', 'yearRing', 'habits'].includes(a.collection));
      const habitActs = acts.filter((a) => a.collection === 'habits');
      const extraActs = acts.filter((a) => extraKeys.includes(a.collection));
      const yrActs = acts.filter((a) => a.collection === 'yearRing');
      const focusActs = acts.filter((a) => a.collection === 'focus');
      const tKey = typeof global.today === 'function' ? global.today() : new Date().toISOString().slice(0, 10);
      let appliedCount = 0;

      if (nonExtra.length) {
        const res = fa.applyPlannerActions(d, nonExtra);
        if (res?.data && typeof global.DIARY75?.replaceData === 'function') {
          global.DIARY75.replaceData(res.data);
        }
        appliedCount += Array.isArray(res?.changes) ? res.changes.length : 0;
      }
      if (habitActs.length && typeof fa.applyHabitActions === 'function' && typeof global.DIARY75?.readHabits === 'function' && typeof global.DIARY75?.saveHabits === 'function') {
        const hr = fa.applyHabitActions(global.DIARY75.readHabits(), habitActs, tKey);
        if (hr?.changes?.length) {
          global.DIARY75.saveHabits(hr.habits);
          appliedCount += hr.changes.length;
        }
      }
      if (extraActs.length && typeof fa.applyExtraActions === 'function' && global.DIARY75Extras?.applyExtrasChanges) {
        const curExtras = global.DIARY75Extras.exportExtras ? global.DIARY75Extras.exportExtras() : {};
        const er = fa.applyExtraActions(curExtras, extraActs, tKey);
        if (er?.changes?.length) {
          global.DIARY75Extras.applyExtrasChanges(er.state);
          appliedCount += er.changes.length;
        }
      }
      if (yrActs.length && typeof fa.applyYearRingActions === 'function' && typeof global.readYearRing === 'function' && typeof global.saveYearRing === 'function') {
        const yr = global.readYearRing();
        const yrRes = fa.applyYearRingActions(yr, yrActs, tKey);
        if (yrRes && yrRes.changes && yrRes.changes.length) {
          global.saveYearRing(yrRes.state);
          if (typeof global.renderYearRing2027 === 'function') global.renderYearRing2027(yrRes.newestIndex);
          appliedCount += yrRes.changes.length;
        }
      }
      for (const f of focusActs) {
        const mins = Number(f.minutes) || 25;
        if (typeof global.startFocusSprint === 'function') global.startFocusSprint(f.title || 'Focus sprint', mins);
        else if (typeof global.openFocusTimer === 'function') global.openFocusTimer(f.title || 'Focus sprint', 'sprint', 'sprint', mins);
        appliedCount += 1;
      }

      if (typeof global.save === 'function') global.save();
      if (typeof global.renderAll === 'function') global.renderAll();
      if (typeof global.renderRadialHabitTracker === 'function') global.renderRadialHabitTracker();
      if (typeof global.toast === 'function') {
        global.toast(appliedCount > 0
          ? `Applied ${appliedCount} planner update${appliedCount === 1 ? '' : 's'} ♡`
          : 'No matching changes needed applying.');
      }
      updateHomeFridaySummary();
    } else if (typeof global.go === 'function') {
      global.go('friday');
    }
  }

  function renderHomeFridayInline({ text = '', meta = '', actions = [], loading = false } = {}) {
    const box = $('homeFridayReplyBox');
    const body = $('homeFridayReplyText');
    const metaEl = $('homeFridayReplyMeta');
    const propBox = $('homeFridayProposalNote');
    const propSum = $('homeFridayProposalSummary');
    const sendBtn = $('homeFridaySendBtn');
    if (!box || !body) return;
    box.hidden = false;
    box.classList.toggle('is-loading', Boolean(loading));
    if (metaEl) metaEl.textContent = meta || '';
    body.innerHTML = loading
      ? '<span class="hfr-thinking">Thinking…</span>'
      : formatHomeFridayText(text || 'Ready whenever you are.');
    if (sendBtn) {
      sendBtn.disabled = Boolean(loading);
      sendBtn.textContent = loading ? '…' : 'Ask ↗';
    }

    if (propBox && propSum) {
      const n = Array.isArray(actions) ? actions.length : 0;
      stagedHomeActions = Array.isArray(actions) ? actions : [];
      if (n > 0 && !loading) {
        propBox.hidden = false;
        propSum.textContent = `${n} planner change${n === 1 ? '' : 's'} staged for your approval.`;
      } else {
        propBox.hidden = true;
        propSum.textContent = '';
      }
    }
  }

  function askHomeFriday(modeOrText) {
    const isGamePlan = modeOrText === 'gameplan';
    const prompt = isGamePlan
      ? "Build my smartest game plan for today: weigh my overdue tasks, today's priorities, upcoming Uni deadlines, sleep/hydration, and next prayer window, and tell me the exact best order to tackle things."
      : String(modeOrText || '').trim();
    if (!prompt) return;

    const navHit = executeNaturalChapterCommand(prompt);
    if (navHit) {
      renderHomeFridayInline({ text: navHit.reply, meta: 'Navigated', actions: [] });
      return;
    }

    if (typeof global.DIARY75Friday?.askInline === 'function') {
      global.DIARY75Friday.askInline(prompt, {
        onStart: () => renderHomeFridayInline({ meta: 'Thinking…', loading: true }),
        onStream: (partial) => renderHomeFridayInline({ text: partial, meta: 'Live', loading: false }),
        onFinal: (res) => {
          const reply = res?.cleanReply || res?.reply || '';
          const meta = res?.localOnly ? 'Local check-in' : 'Just now';
          renderHomeFridayInline({ text: reply, meta, actions: res?.actions || [], loading: false });
        },
        onError: (errMsg) => renderHomeFridayInline({ text: errMsg || 'Could not reach FRIDAY right now.', meta: 'Connection issue', loading: false })
      });
      return;
    }

    if (typeof global.go === 'function') global.go('friday');
  }

  function wireControls() {
    document.querySelectorAll('[data-music-toggle]').forEach((b) => b.addEventListener('click', toggleMusicPlay));
    document.querySelectorAll('[data-music-next]').forEach((b) => b.addEventListener('click', () => nextTrack(false)));
    $('desktopAudioFileInput')?.addEventListener('change', (e) => {
      addAudioFiles(e.target.files);
      e.target.value = '';
    });

    $('homeFridayForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = $('homeFridayInput');
      const q = (inp?.value || '').trim();
      if (!q) return;
      inp.value = '';
      askHomeFriday(q);
    });

    $('homeFridayReplyClose')?.addEventListener('click', () => {
      const box = $('homeFridayReplyBox');
      if (box) box.hidden = true;
    });

    document.querySelectorAll('[data-wp-pick]').forEach((b) => {
      b.addEventListener('click', () => {
        const p = readPrefs();
        p.wallpaper = b.dataset.wpPick;
        savePrefs(p);
      });
    });

    $('deskCustomWallpaperInput')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      try {
        const src = typeof global.compressImageFile === 'function'
          ? await global.compressImageFile(f, 1920, 0.84)
          : await new Promise((res, rej) => {
              const r = new FileReader();
              r.onload = () => res(r.result);
              r.onerror = rej;
              r.readAsDataURL(f);
            });
        const p = readPrefs();
        p.wallpaper = 'custom';
        p.customWallpaper = String(src || '');
        savePrefs(p);
        global.toast?.('Custom wallpaper applied ♡');
      } catch {
        global.toast?.('Could not read wallpaper image.');
      }
    });

    $('deskClock24Toggle')?.addEventListener('change', (e) => {
      const p = readPrefs();
      p.clock24h = Boolean(e.target.checked);
      savePrefs(p);
    });

    document.querySelectorAll('[data-desk-widget-toggle]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const p = readPrefs();
        p.showWidgets[chk.dataset.deskWidgetToggle] = chk.checked;
        savePrefs(p);
      });
    });

    $('deskResetLayoutBtn')?.addEventListener('click', () => {
      savePrefs(cloneDefaults());
      global.toast?.('Backdrop settings reset ♡');
    });
  }

  function wrapCoreGoAndRender() {
    if (typeof global.go === 'function' && !global.go.__editorialWrapped) {
      const origGo = global.go;
      const wrappedGo = function (page) {
        origGo(page);
        refreshChapterRenderer(String(page || '').replace(/^folder-/, ''));
        if (page === 'home') updateHomeFridaySummary();
      };
      wrappedGo.__editorialWrapped = true;
      global.go = wrappedGo;
    }

    if (typeof global.renderAll === 'function' && !global.renderAll.__editorialWrapped) {
      const origRenderAll = global.renderAll;
      const wrappedRenderAll = function () {
        origRenderAll();
        updateHomeFridaySummary();
        const activeFolder = document.querySelector('.desktop-folder-page.active');
        if (activeFolder) {
          refreshChapterRenderer(activeFolder.id.replace(/^page-folder-/, ''));
        }
      };
      wrappedRenderAll.__editorialWrapped = true;
      global.renderAll = wrappedRenderAll;
    }
  }

  let activeBriefingMode = '';
  function syncBriefingButton() {
    const dailyBtn = $('hghAudioBriefBtn');
    const weeklyBtn = $('hghWeeklyReviewBtn');
    if (dailyBtn) {
      const on = activeBriefingMode === 'daily';
      dailyBtn.textContent = on ? '⏹ Stop Briefing' : '🔊 Audio Briefing';
      dailyBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      dailyBtn.classList.toggle('is-speaking', on);
    }
    if (weeklyBtn) {
      const on = activeBriefingMode === 'weekly';
      weeklyBtn.textContent = on ? '⏹ Stop Review' : '🎧 Weekly Review';
      weeklyBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      weeklyBtn.classList.toggle('is-speaking', on);
    }
  }

  function speakBriefingText(mode, text, toastLabel) {
    if (typeof window.speechSynthesis === 'undefined') {
      if (typeof global.toast === 'function') global.toast('Speech synthesis not supported in this browser.');
      return;
    }
    if (activeBriefingMode === mode || (activeBriefingMode && window.speechSynthesis.speaking)) {
      const wasSame = activeBriefingMode === mode;
      window.speechSynthesis.cancel();
      activeBriefingMode = '';
      syncBriefingButton();
      if (wasSame) {
        if (typeof global.toast === 'function') global.toast('Audio briefing stopped.');
        return;
      }
    }

    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.96;
    utter.pitch = 1.0;
    const voices = window.speechSynthesis.getVoices();
    const ukVoice = voices.find((v) => /en[-_]GB|British|UK/i.test(v.name));
    if (ukVoice) utter.voice = ukVoice;

    utter.onstart = () => {
      activeBriefingMode = mode;
      syncBriefingButton();
      if (typeof global.toast === 'function') global.toast(toastLabel);
    };
    utter.onend = () => {
      activeBriefingMode = '';
      syncBriefingButton();
    };
    utter.onerror = () => {
      activeBriefingMode = '';
      syncBriefingButton();
    };
    activeBriefingMode = mode;
    syncBriefingButton();
    window.speechSynthesis.speak(utter);
  }

  function playAudioBriefing() {
    const d = global.DIARY75?.getData?.() || {};
    const tKey = typeof global.today === 'function' ? global.today() : new Date().toISOString().slice(0, 10);
    const openToday = (d.tasks || []).filter((t) => t.date === tKey && !t.done).length;
    const nextUni = (d.assessments || [])
      .filter((a) => !a.done && a.date >= tKey)
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))[0];
    const rev = cachedGrowthReview;

    const parts = [
      'Good day, Hana. Here is your live briefing.',
      openToday > 0
        ? `You have ${openToday} open task${openToday === 1 ? '' : 's'} scheduled today.`
        : 'Your task list is clear for today.',
    ];
    if (nextUni) {
      parts.push(`Next uni deadline is ${nextUni.title}, due ${nextUni.date}.`);
    }
    if (rev) {
      parts.push(`Your 7-day consistency is ${rev.consistencyScore7d} percent with a ${rev.streakDays}-day streak and ${rev.focusMinutes7d} focus minutes logged.`);
      if (rev.neglectedArea?.name) {
        parts.push(`The area needing the most love this week is ${rev.neglectedArea.name}.`);
      }
      if (rev.onePercentStep) {
        parts.push(`Your 1 percent better step today is: ${rev.onePercentStep}`);
      }
    }
    speakBriefingText('daily', parts.join(' '), 'Playing audio morning briefing');
  }

  function playWeeklyReviewBriefing() {
    renderHomeGrowthHub();
    const rev = cachedGrowthReview;
    if (!rev) {
      if (typeof global.toast === 'function') global.toast('Growth metrics are still loading.');
      return;
    }
    const cDelta = Number(rev.deltas?.consistency) || 0;
    const fDelta = Number(rev.deltas?.focusMinutes) || 0;
    const parts = [
      'Here is your weekly review, Hana.',
      `This week your consistency is ${rev.consistencyScore7d} percent, ${cDelta === 0 ? 'matching last week' : `${Math.abs(cDelta)} percent ${cDelta > 0 ? 'up' : 'down'} from last week`}.`,
      `You logged ${rev.focusMinutes7d} focus minutes, ${fDelta === 0 ? 'steady with last week' : `${Math.abs(fDelta)} minutes ${fDelta > 0 ? 'more' : 'less'} than last week`}, and completed ${rev.tasksVelocity.completed} of ${rev.tasksVelocity.scheduled} scheduled tasks.`,
    ];
    if (rev.overdueTasksCount > 0) {
      const sample = rev.slippedTasks?.length ? `, starting with ${rev.slippedTasks[0]}` : '';
      parts.push(`You have ${rev.overdueTasksCount} slipped overdue task${rev.overdueTasksCount === 1 ? '' : 's'}${sample}.`);
    } else {
      parts.push('Zero overdue tasks lingering on your board.');
    }
    if (rev.strongestArea?.name) {
      parts.push(`Your strongest life area was ${rev.strongestArea.name}.`);
    }
    if (rev.neglectedArea?.name) {
      parts.push(`For next week, give extra love to ${rev.neglectedArea.name}.`);
    }
    if (rev.onePercentStep) {
      parts.push(`Top next move: ${rev.onePercentStep}`);
    }
    speakBriefingText('weekly', parts.join(' '), 'Playing weekly review briefing');
  }

  function openWashiModal() {
    const m = $('washiStickerModal');
    if (!m) return;
    const prefs = readPrefs();
    document.querySelectorAll('[data-washi-pat]').forEach((b) => {
      b.classList.toggle('active', b.dataset.washiPat === (prefs.washiPattern || 'sakura'));
    });
    document.querySelectorAll('[data-washi-stamp]').forEach((b) => {
      b.classList.toggle('active', b.dataset.washiStamp === (prefs.washiStamp || 'bow'));
    });
    m.hidden = false;
    m.classList.add('show');
  }

  function closeWashiModal() {
    const m = $('washiStickerModal');
    if (!m) return;
    m.classList.remove('show');
    m.hidden = true;
  }

  function setWashiPattern(pat) {
    if (!['sakura', 'gingham', 'starlight', 'sage'].includes(pat)) return;
    const prefs = readPrefs();
    prefs.washiPattern = pat;
    savePrefs(prefs);
    if (typeof global.toast === 'function') global.toast(`Applied ${pat} washi tape ♡`);
  }

  function setWashiStamp(stamp) {
    if (!['bow', 'rose', 'pearl', 'heart'].includes(stamp)) return;
    const prefs = readPrefs();
    prefs.washiStamp = stamp;
    savePrefs(prefs);
    if (typeof global.toast === 'function') global.toast('Collectible stamp updated ♡');
  }

  function boot() {
    wireControls();
    applyEditorialPrefs();
    wrapCoreGoAndRender();
    initStoredPlaylist();
    updateHomeFridaySummary();
    global.addEventListener('diary75:data-changed', updateHomeFridaySummary);
  }

  global.DIARY75Desktop = {
    openWindow: navigateToChapter,
    goChapter: navigateToChapter,
    closeWindow: () => {},
    minimizeWindow: () => {},
    focusWindow: () => {},
    showDesktop: () => navigateToChapter('home'),
    refresh: refreshChapterRenderer,
    refreshHomeSummary: updateHomeFridaySummary,
    renderGrowthHub: renderHomeGrowthHub,
    refreshGrowthHub: refreshGrowthHubWithFeedback,
    toggleAreaFromHub,
    handleGrowthAction,
    approveHomeStagedActions,
    playAudioBriefing,
    playWeeklyReviewBriefing,
    openWashiModal,
    closeWashiModal,
    setWashiPattern,
    setWashiStamp,
    getGrowthReview: () => cachedGrowthReview,
    getChapterContextSummary,
    executeCommand: executeNaturalChapterCommand,
    getOpenWindows: () => [],
    exportPrefs: () => readPrefs(),
    mergePrefs: (remote) => {
      if (remote && typeof remote === 'object') savePrefs({ ...readPrefs(), ...remote }, true);
    },
    askFridayFromFolder: (prompt) => {
      if (typeof global.go === 'function') global.go('friday');
      setTimeout(() => global.DIARY75Friday?.askPrompt?.(prompt), 120);
    },
    askHomeFriday
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
