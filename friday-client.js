const $f = id => document.getElementById(id);
let pending = null, undoSnapshot = null, undoHabitsSnapshot = null, undoExtrasSnapshot = null, lastUndoLabel = '', lastMentioned = null, builtInAiReady = false;
const isSignedIn = () => Boolean(window.DIARY75?.getUid?.());
const historyKey = () => `diary75_friday_history_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const threadsKey = () => `diary75_friday_threads_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const activeThreadKey = () => `diary75_friday_active_thread_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const deletedThreadsKey = () => `diary75_friday_deleted_threads_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const memoryKey = () => `diary75_friday_memory_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const memoryMetaKey = () => `diary75_friday_memory_meta_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const speakKey = () => `diary75_friday_speak_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const MODE_KEY = 'diary75_friday_mode';
const endpointKey = 'diary75_friday_endpoint';
const endpoint = () => localStorage.getItem(endpointKey) || '';

function migrateLegacyMemoryIfNeeded() {
  if (!isSignedIn()) return;
  try {
    if (!localStorage.getItem(memoryKey()) && localStorage.getItem('diary75_friday_memory')) {
      localStorage.setItem(memoryKey(), localStorage.getItem('diary75_friday_memory'));
      localStorage.removeItem('diary75_friday_memory');
    }
  } catch {}
}
function readMemoryMeta() {
  if (!isSignedIn()) return {};
  try {
    const v = JSON.parse(localStorage.getItem(memoryMetaKey()) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}
function saveMemoryMeta(meta) {
  if (!isSignedIn()) return;
  try { localStorage.setItem(memoryMetaKey(), JSON.stringify(meta || {})); } catch {}
}
function readDeletedThreads() {
  if (!isSignedIn()) return {};
  try {
    const v = JSON.parse(localStorage.getItem(deletedThreadsKey()) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}
function saveDeletedThreads(map) {
  if (!isSignedIn()) return;
  try { localStorage.setItem(deletedThreadsKey(), JSON.stringify(map || {})); } catch {}
}

function readMemory() {
  if (!isSignedIn()) return [];
  migrateLegacyMemoryIfNeeded();
  try {
    const v = JSON.parse(localStorage.getItem(memoryKey()) || '[]');
    return Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.trim()).slice(0, 80) : [];
  } catch {
    return [];
  }
}
function saveMemory(list, silent = false) {
  if (!isSignedIn()) return [];
  const clean = [...new Set((Array.isArray(list) ? list : []).map(x => String(x || '').trim().slice(0, 220)).filter(Boolean))].slice(0, 80);
  try { localStorage.setItem(memoryKey(), JSON.stringify(clean)); } catch {}
  renderMemoryList();
  if (!silent) window.dispatchEvent(new CustomEvent('diary75:extras-changed'));
  return clean;
}
function applyMemoryUpdates(updates) {
  if (!isSignedIn() || !Array.isArray(updates) || !updates.length) return [];
  let list = readMemory();
  const meta = readMemoryMeta();
  const now = Date.now();
  const noted = [];
  for (const u of updates) {
    if (!u || typeof u.fact !== 'string') continue;
    const fact = u.fact.trim().slice(0, 220);
    if (!fact) continue;
    const lower = fact.toLowerCase();
    if (u.op === 'add' && !list.some(x => x.toLowerCase() === lower)) {
      list.push(fact);
      meta[lower] = { updatedAt: now, deletedAt: 0 };
      noted.push(fact);
    } else if (u.op === 'update') {
      const oldLower = String(u.oldFact || '').trim().toLowerCase();
      const idx = oldLower
        ? list.findIndex(x => x.toLowerCase() === oldLower || x.toLowerCase().includes(oldLower))
        : -1;
      if (idx >= 0) {
        const replacedKey = list[idx].toLowerCase();
        if (replacedKey !== lower) meta[replacedKey] = { updatedAt: Number(meta[replacedKey]?.updatedAt || 0), deletedAt: now };
        list[idx] = fact;
      } else if (!list.some(x => x.toLowerCase() === lower)) {
        list.push(fact);
      }
      meta[lower] = { updatedAt: now, deletedAt: 0 };
      noted.push(`Updated: ${fact}`);
    } else if (u.op === 'remove') {
      const removed = list.filter(x => x.toLowerCase() === lower || x.toLowerCase().includes(lower));
      if (removed.length) {
        removed.forEach(r => {
          const rk = r.toLowerCase();
          meta[rk] = { updatedAt: Number(meta[rk]?.updatedAt || 0), deletedAt: now };
        });
        list = list.filter(x => x.toLowerCase() !== lower && !x.toLowerCase().includes(lower));
        noted.push(`Forgot: ${fact}`);
      }
    }
  }
  saveMemoryMeta(meta);
  saveMemory(list, false);
  return noted;
}

function readDecisionMode() {
  const m = localStorage.getItem(MODE_KEY) || 'balanced';
  return ['balanced', 'coach', 'gentle', 'direct'].includes(m) ? m : 'balanced';
}
function setDecisionMode(mode) {
  const m = ['balanced', 'coach', 'gentle', 'direct'].includes(mode) ? mode : 'balanced';
  try { localStorage.setItem(MODE_KEY, m); } catch {}
  document.querySelectorAll('[data-friday-mode]').forEach(btn => {
    const active = btn.dataset.fridayMode === m;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

function readThreads() {
  if (!isSignedIn()) return [];
  try {
    const v = JSON.parse(localStorage.getItem(threadsKey()) || '[]');
    if (Array.isArray(v) && v.length) {
      return v.filter(t => t && typeof t.id === 'string' && Array.isArray(t.messages)).slice(0, 25);
    }
  } catch {}
  // Migrate legacy single history into first thread seamlessly
  let legacy = [];
  try {
    const raw = JSON.parse(localStorage.getItem(historyKey()) || '[]');
    if (Array.isArray(raw)) legacy = raw.slice(-12);
  } catch {}
  const first = { id: 'main', title: 'Main chat', updatedAt: legacy.length ? Date.now() : 0, messages: legacy };
  return [first];
}
function saveThreads(threads, silent = false) {
  if (!isSignedIn()) return [];
  const clean = (Array.isArray(threads) ? threads : []).slice(0, 25).map(t => ({
    id: String(t.id || 'main').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) || 'main',
    title: String(t.title || 'New chat').slice(0, 60),
    updatedAt: t.updatedAt === 0 ? 0 : (Number(t.updatedAt) || Date.now()),
    messages: Array.isArray(t.messages) ? t.messages.slice(-24).filter(x => x && ['user', 'assistant'].includes(x.role) && typeof x.text === 'string').map(x => ({ role: x.role, text: x.text.slice(0, 4000), time: typeof x.time === 'string' ? x.time : '' })) : []
  }));
  if (!clean.length) clean.push({ id: 'main', title: 'Main chat', updatedAt: 0, messages: [] });
  try { localStorage.setItem(threadsKey(), JSON.stringify(clean)); } catch {}
  if (!silent) window.dispatchEvent(new CustomEvent('diary75:extras-changed'));
  return clean;
}
function getActiveThreadId(threads = readThreads()) {
  if (!threads.length) return 'main';
  const saved = localStorage.getItem(activeThreadKey()) || '';
  if (saved && threads.some(t => t.id === saved)) return saved;
  return threads[0]?.id || 'main';
}
function setActiveThreadId(id) {
  try { localStorage.setItem(activeThreadKey(), id); } catch {}
}
function createNewThread(title = 'New chat') {
  if (!isSignedIn()) return 'main';
  const threads = readThreads();
  const id = `th_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  const del = readDeletedThreads();
  if (del[id]) { delete del[id]; saveDeletedThreads(del); }
  const next = [{ id, title, updatedAt: Date.now(), messages: [] }, ...threads].slice(0, 25);
  saveThreads(next);
  setActiveThreadId(id);
  pending = null;
  renderProposal([]);
  restoreHistory();
  return id;
}
function switchThread(id) {
  if (!isSignedIn()) return;
  const threads = readThreads();
  if (!threads.some(t => t.id === id)) return;
  setActiveThreadId(id);
  pending = null;
  renderProposal([]);
  restoreHistory();
}
function deleteThread(id) {
  if (!isSignedIn()) return;
  const del = readDeletedThreads();
  del[id] = Date.now();
  saveDeletedThreads(del);
  const threads = readThreads().filter(t => t.id !== id);
  const saved = saveThreads(threads);
  if (getActiveThreadId(saved) === id || !saved.some(t => t.id === localStorage.getItem(activeThreadKey()))) {
    setActiveThreadId(saved[0].id);
  }
  pending = null;
  renderProposal([]);
  restoreHistory();
  window.DIARY75Sync?.pushExtrasNow?.();
}

function renderThreadsBar() {
  const bar = $f('fridayThreadList');
  if (!bar) return;
  if (!isSignedIn()) { bar.innerHTML = ''; return; }
  const threads = readThreads();
  const activeId = getActiveThreadId(threads);
  bar.innerHTML = threads.map(t => {
    const isActive = t.id === activeId;
    return `<div class="thread-pill${isActive ? ' active' : ''}">
      <button type="button" class="thread-pill-btn" data-thread-switch="${escapeText(t.id)}">${escapeText(t.title || 'Chat')}</button>
      ${threads.length > 1 ? `<button type="button" class="thread-pill-del" data-thread-del="${escapeText(t.id)}" aria-label="Delete ${escapeText(t.title)}">×</button>` : ''}
    </div>`;
  }).join('');
  bar.querySelectorAll('[data-thread-switch]').forEach(btn => btn.addEventListener('click', () => switchThread(btn.dataset.threadSwitch)));
  bar.querySelectorAll('[data-thread-del]').forEach(btn => btn.addEventListener('click', e => {
    e.stopPropagation();
    deleteThread(btn.dataset.threadDel);
  }));
}

function renderMemoryList() {
  const box = $f('fridayMemoryList');
  if (!box) return;
  if (!isSignedIn()) { box.innerHTML = ''; return; }
  const mem = readMemory();
  if (!mem.length) {
    box.innerHTML = '<div class="taskmeta">FRIDAY will remember key facts & preferences you share across all your devices.</div>';
    return;
  }
  box.innerHTML = mem.map((fact, idx) => `<div class="memory-chip">
    <span>${escapeText(fact)}</span>
    <button type="button" class="memory-del" data-mem-idx="${idx}" aria-label="Forget memory">×</button>
  </div>`).join('');
  box.querySelectorAll('[data-mem-idx]').forEach(btn => btn.addEventListener('click', () => {
    const idx = Number(btn.dataset.memIdx);
    const current = readMemory();
    const removed = current[idx];
    if (removed) {
      const meta = readMemoryMeta();
      const k = removed.toLowerCase();
      meta[k] = { updatedAt: Number(meta[k]?.updatedAt || 0), deletedAt: Date.now() };
      saveMemoryMeta(meta);
    }
    const next = current.filter((_, i) => i !== idx);
    saveMemory(next);
    window.DIARY75Sync?.pushExtrasNow?.();
  }));
}

function computeFridayAnalytics() {
  const data = window.DIARY75?.getData?.() || { tasks: [], events: [], assessments: [], journal: [], goals: [], workouts: [], resources: [] };
  const habits = (() => { try { return JSON.parse(localStorage.getItem('diary75_habits') || '[]'); } catch { return []; } })();
  const intentions = (() => { try { return JSON.parse(localStorage.getItem('diary75_intentions') || '{}'); } catch { return {}; } })();
  const focus = (() => { try { return JSON.parse(localStorage.getItem('diary75_focus') || '{}'); } catch { return {}; } })();
  const today = localToday();
  const addDays = window.DIARY75Core?.addLocalDays || (d => d);
  const last7 = addDays(today, -6);
  const next7 = addDays(today, 6);
  const last30 = addDays(today, -29);

  const tasks7 = (data.tasks || []).filter(t => t.date >= last7 && t.date <= today);
  const done7 = tasks7.filter(t => t.done).length;
  const completion7d = tasks7.length ? Math.round((done7 / tasks7.length) * 100) : 0;

  const tasks30 = (data.tasks || []).filter(t => t.date >= last30 && t.date <= today);
  const done30 = tasks30.filter(t => t.done).length;
  const completion30d = tasks30.length ? Math.round((done30 / tasks30.length) * 100) : 0;

  const overdueCount = (data.tasks || []).filter(t => !t.done && t.date && t.date < today).length;
  const upcomingUni = (data.assessments || []).filter(a => !a.done && a.date >= today && a.date <= addDays(today, 14)).sort((a, b) => a.date.localeCompare(b.date));

  let weightedSum = 0, weightTotal = 0;
  for (const a of (data.assessments || [])) {
    const w = Number(a.weight), s = Number(a.score);
    if (w > 0 && a.score !== '' && a.score !== undefined && Number.isFinite(s)) {
      weightedSum += w * s; weightTotal += w;
    }
  }
  const currentWeightedAvg = weightTotal > 0 ? Math.round((weightedSum / weightTotal) * 10) / 10 : null;

  let busiestDay = null, busiestCount = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(today, i);
    const c = (data.tasks || []).filter(t => !t.done && t.date === d).length +
      (data.events || []).filter(e => e.date === d).length +
      (data.assessments || []).filter(a => !a.done && a.date === d).length;
    if (c > busiestCount) { busiestCount = c; busiestDay = d; }
  }

  let focusSessions7d = 0;
  for (let i = 0; i < 7; i++) focusSessions7d += Number(focus[addDays(today, -i)]) || 0;
  const workouts7d = (data.workouts || []).filter(w => w.date >= last7 && w.date <= today).length;
  const habitsTotal = habits.length;
  const habitsDoneToday = habits.filter(h => h?.days?.[today]).length;
  const moodCounts = {};
  const moodTimeline = [];
  for (const j of (data.journal || []).filter(x => x.date >= last30)) {
    if (j.mood) {
      moodCounts[j.mood] = (moodCounts[j.mood] || 0) + 1;
      if (j.date >= addDays(today, -13)) moodTimeline.push({ date: j.date, mood: j.mood, source: 'journal' });
    }
  }
  for (const [d, entry] of Object.entries(intentions)) {
    if (d >= last30 && entry?.mood) {
      moodCounts[entry.mood] = (moodCounts[entry.mood] || 0) + 1;
      if (d >= addDays(today, -13)) moodTimeline.push({ date: d, mood: entry.mood, source: 'intention' });
    }
  }
  moodTimeline.sort((a, b) => String(a.date).localeCompare(String(b.date)));

  const tagCounts = {};
  const recentJournals = (data.journal || []).filter(x => x.date >= addDays(today, -13));
  for (const j of recentJournals) {
    for (const tag of (j.tags || [])) {
      const t = String(tag || '').trim().toLowerCase();
      if (t) tagCounts[t] = (tagCounts[t] || 0) + 1;
    }
  }
  const journalThemes = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([tag, count]) => ({ tag, count }));

  const wellness = (() => { try { return JSON.parse(localStorage.getItem('diary75_wellness') || '{}'); } catch { return {}; } })();
  const recentWellness = Object.entries(wellness)
    .filter(([d]) => d >= last7 && d <= today)
    .map(([, w]) => w)
    .filter(Boolean);
  const wellnessTrend = recentWellness.length ? {
    daysLogged7d: recentWellness.length,
    avgWater: Math.round((recentWellness.reduce((s, w) => s + (Number(w.water) || 0), 0) / recentWellness.length) * 10) / 10,
    avgSleep: Math.round((recentWellness.reduce((s, w) => s + (Number(w.sleep) || 0), 0) / recentWellness.length) * 10) / 10,
    latestEnergy: recentWellness[recentWellness.length - 1]?.energy || ''
  } : null;

  const sortedWorkouts = (data.workouts || []).filter(w => w.date).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const lastWorkoutDate = sortedWorkouts[0]?.date || null;
  const openTasksAll = (data.tasks || []).filter(t => !t.done).length;
  const emptyPlanner = openTasksAll === 0 && (data.events || []).length === 0 && (data.assessments || []).filter(a => !a.done).length === 0;
  const nudgeSignals = {
    emptyPlanner,
    zeroWorkouts7d: workouts7d === 0,
    zeroFocus7d: focusSessions7d === 0,
    journalEntries14d: recentJournals.length,
    lastWorkoutDate
  };

  const topMood = Object.entries(moodCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  const stalledGoals = (data.goals || []).filter(g => g.status !== 'Done' && g.status !== 'Paused' && Number(g.progress || 0) < 25).length;

  return {
    completion7d,
    completion30d,
    overdueCount,
    upcomingUniCount: upcomingUni.length,
    nextUni: upcomingUni[0] ? { title: upcomingUni[0].title, date: upcomingUni[0].date, weight: upcomingUni[0].weight || '' } : null,
    currentWeightedAvg,
    busiestDay: busiestDay ? { date: busiestDay, items: busiestCount } : null,
    focusSessions7d,
    focusMinutes7d: focusSessions7d * 25,
    workouts7d,
    habitsDoneToday,
    habitsTotal,
    topMood,
    moodCounts,
    moodTimeline: moodTimeline.slice(-10),
    journalThemes,
    wellnessTrend,
    nudgeSignals,
    stalledGoals,
    next7End: next7
  };
}

function buildSmartSuggestions(a) {
  const suggestions = [];
  const nextPrayer = window.DIARY75Companion?.getNextPrayer?.() || null;
  const h = new Date().getHours();
  if (a.overdueCount > 0) {
    suggestions.push({
      label: `Rescue ${a.overdueCount} overdue task${a.overdueCount === 1 ? '' : 's'}`,
      prompt: `I have ${a.overdueCount} overdue task${a.overdueCount === 1 ? '' : 's'}. Help me triage them honestly—what gets done today, moved, or dropped?`
    });
  }
  if (a.stalledGoals > 0) {
    suggestions.push({
      label: `Unfreeze 1 of ${a.stalledGoals} stalled goal${a.stalledGoals === 1 ? '' : 's'}`,
      prompt: `I have ${a.stalledGoals} stalled goal${a.stalledGoals === 1 ? '' : 's'} under 25%. Pick the highest-leverage one and break it into 3 tiny steps this week.`
    });
  }
  if (a.nudgeSignals?.zeroWorkouts7d) {
    suggestions.push({
      label: nextPrayer ? `20m workout before ${nextPrayer.label}` : 'Schedule a 20m workout',
      prompt: `I haven't logged a workout this week. Find the calmest conflict-free 20-minute slot${nextPrayer ? ` (keep ${nextPrayer.label} at ${nextPrayer.time} clear)` : ''} and propose a workout + alarm.`
    });
  }
  if (a.nudgeSignals?.zeroFocus7d) {
    suggestions.push({
      label: 'Start a 25m focus sprint',
      prompt: "I have zero focus sessions logged this week. Pick my single highest-impact task right now and design one gentle 25-minute sprint for me."
    });
  }
  if (a.nextUni) {
    suggestions.push({
      label: `Prep for ${String(a.nextUni.title).slice(0, 26)}`,
      prompt: `Help me build a smart prep plan for ${a.nextUni.title} due ${a.nextUni.date}${a.nextUni.weight ? ` (${a.nextUni.weight}% weight)` : ''}.`
    });
  }
  suggestions.push({
    label: h < 12 ? 'Morning briefing & top 3' : h < 17 ? 'Afternoon reset' : 'Evening wrap-up',
    prompt: h < 12
      ? "Give me a crisp morning briefing: top 3 priorities today, any clashes or overdue load, prayer buffer, and one gentle win."
      : h < 17
        ? "Quick afternoon reset—based on my progress so far, what actually matters before tonight and what can slide?"
        : "Help me wrap up today gently and pick tomorrow's calm top 3."
  });
  suggestions.push({
    label: '3amla eh? (Franco chat)',
    prompt: "Hey FRIDAY! 3amla eh? Check on my week in Franco-Arab / light English and tell me honestly what I should focus on."
  });
  return suggestions.slice(0, 6);
}

function renderSmartSuggestions(analytics = null) {
  const box = $f('fridaySmartSuggestions');
  if (!box) return;
  const a = analytics || computeFridayAnalytics();
  const items = buildSmartSuggestions(a);
  box.innerHTML = '';
  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'friday-smart-chip';
    btn.textContent = item.label;
    btn.addEventListener('click', () => {
      const input = $f('fridayPrompt');
      const form = $f('fridayForm');
      if (input && form) {
        input.value = item.prompt;
        form.requestSubmit();
      }
    });
    box.append(btn);
  }
}

function renderFridayAnalytics() {
  const el = $f('fridayAnalytics');
  const a = computeFridayAnalytics();
  renderSmartSuggestions(a);
  if (!el) return;
  const rows = [
    ['7-day completion', `${a.completion7d}%`],
    ['Focus (7 days)', `${a.focusMinutes7d}m`],
    ['Workouts (7 days)', `${a.workouts7d}`],
    ['Stalled goals', `${a.stalledGoals}`],
    ['Top mood (30d)', a.topMood || '—']
  ];
  if (a.currentWeightedAvg !== null) rows.push(['Weighted Uni avg', `${a.currentWeightedAvg}%`]);
  const callout = a.overdueCount > 0
    ? `${a.overdueCount} overdue task${a.overdueCount === 1 ? '' : 's'} — let's triage what stays and what moves.`
    : a.stalledGoals >= 3
      ? `${a.stalledGoals} stalled goals under 25% — pick just one to unfreeze today.`
      : (a.nudgeSignals?.zeroWorkouts7d && a.nudgeSignals?.zeroFocus7d)
        ? 'No workouts or focus sprints logged this week — tap a shortcut below for a tiny reset.'
        : a.busiestDay && a.busiestDay.items >= 4
          ? `Heaviest day ahead: ${a.busiestDay.date} (${a.busiestDay.items} items).`
          : a.nudgeSignals?.zeroWorkouts7d
            ? 'Zero workouts logged this week — even a 15-minute stretch counts.'
            : 'Rhythm looks wonderfully balanced right now.';
  el.innerHTML = rows.map(([l, v]) => `<div class="friday-stat-row"><span>${escapeText(l)}</span><strong>${escapeText(v)}</strong></div>`).join('') +
    `<div class="friday-next-deadline">${escapeText(callout)}</div>`;
}

let isSending = false;
async function probeBuiltInAi() {
  try {
    const r = await fetch('/api/friday/status', { headers: { Accept: 'application/json' } });
    if (!r.ok) { builtInAiReady = false; }
    else {
      const s = await r.json();
      builtInAiReady = Boolean(s?.configured);
    }
  } catch {
    builtInAiReady = false;
  }
  updateFridayStatus();
  return builtInAiReady;
}
const builtInAiProbe = probeBuiltInAi();

function localToday() {
  return window.DIARY75Core?.localDateString?.() || (
    new Date().getFullYear() + '-' +
    String(new Date().getMonth() + 1).padStart(2, '0') + '-' +
    String(new Date().getDate()).padStart(2, '0')
  );
}

function nowTime() {
  try {
    return new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

function readHistory() {
  const threads = readThreads();
  const activeId = getActiveThreadId(threads);
  const found = threads.find(t => t.id === activeId) || threads[0];
  const v = found?.messages || [];
  return Array.isArray(v)
    ? v.slice(-12).filter(x => x && ['user', 'assistant'].includes(x.role) && typeof x.text === 'string').map(x => ({ role: x.role, text: x.text.slice(0, 4000), time: typeof x.time === 'string' ? x.time : '' }))
    : [];
}

function saveHistory(items) {
  const trimmed = items.slice(-12);
  try { localStorage.setItem(historyKey(), JSON.stringify(trimmed)); } catch {}
  const threads = readThreads();
  const activeId = getActiveThreadId(threads);
  const idx = threads.findIndex(t => t.id === activeId);
  const firstUser = items.find(x => x.role === 'user' && x.text)?.text || '';
  const autoTitle = firstUser ? firstUser.slice(0, 28) + (firstUser.length > 28 ? '…' : '') : 'New chat';
  if (idx >= 0) {
    threads[idx].messages = items.slice(-24);
    threads[idx].updatedAt = Date.now();
    if (!threads[idx].title || ['Main chat', 'New chat'].includes(threads[idx].title)) {
      if (firstUser) threads[idx].title = autoTitle;
    }
  } else {
    threads.unshift({ id: activeId, title: autoTitle, updatedAt: Date.now(), messages: items.slice(-24) });
  }
  saveThreads(threads);
  renderThreadsBar();
}

function escapeText(value = '') {
  return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderFridayMarkdown(raw = '') {
  // Always escape HTML first so no untrusted markup can ever execute
  const esc = escapeText(raw);
  const codeBlocks = [];
  let text = esc.replace(/```([\s\S]*?)```/g, (_, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<pre class="friday-code"><code>${code.replace(/^\n+|\n+$/g, '')}</code></pre>`);
    return `\u0000CODE${idx}\u0000`;
  });
  const lines = text.split('\n');
  const out = [];
  let inList = false;
  let listTag = 'ul';
  const closeList = () => { if (inList) { out.push(`</${listTag}>`); inList = false; } };
  const inlineFmt = s => s
    .replace(/`([^`\n]+)`/g, '<code class="friday-inline-code">$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');

  for (const line of lines) {
    const t = line.trim();
    if (!t) { closeList(); continue; }
    const cm = t.match(/^\u0000CODE(\d+)\u0000$/);
    if (cm) { closeList(); out.push(codeBlocks[Number(cm[1])]); continue; }
    const h = t.match(/^#{1,3}\s+(.+)$/);
    if (h) { closeList(); out.push(`<div class="friday-md-h">${inlineFmt(h[1])}</div>`); continue; }
    const ul = t.match(/^[-*•]\s+(.+)$/);
    if (ul) {
      if (!inList || listTag !== 'ul') { closeList(); out.push('<ul class="friday-md-list">'); inList = true; listTag = 'ul'; }
      out.push(`<li>${inlineFmt(ul[1])}</li>`); continue;
    }
    const ol = t.match(/^\d+[.)]\s+(.+)$/);
    if (ol) {
      if (!inList || listTag !== 'ol') { closeList(); out.push('<ol class="friday-md-list">'); inList = true; listTag = 'ol'; }
      out.push(`<li>${inlineFmt(ol[1])}</li>`); continue;
    }
    closeList();
    out.push(`<p dir="auto">${inlineFmt(t)}</p>`);
  }
  closeList();
  return out.join('');
}

function saveFridayReplyToJournal(text) {
  const d = window.DIARY75?.getData?.();
  if (!d) return;
  const firstLine = String(text || '').split('\n').map(x => x.replace(/^[#*\-\s]+/, '').trim()).find(Boolean) || 'Note from FRIDAY';
  const next = JSON.parse(JSON.stringify(d));
  next.journal = Array.isArray(next.journal) ? next.journal : [];
  next.journal.push({
    id: `frj_${Date.now().toString(36)}`,
    title: firstLine.slice(0, 72),
    body: String(text || '').slice(0, 6000),
    mood: 'Focused',
    tags: ['friday'],
    date: localToday(),
    created: new Date().toISOString()
  });
  window.DIARY75.replaceData(next);
  if (typeof window.toast === 'function') window.toast('Saved to your Journal. ♡');
}

function buildAssistantActionsEl(text) {
  if (!text || !text.trim()) return null;
  const actions = document.createElement('div');
  actions.className = 'friday-msg-actions';
  const listenBtn = document.createElement('button');
  listenBtn.type = 'button';
  listenBtn.className = 'friday-mini-act';
  listenBtn.textContent = '▶ Listen';
  listenBtn.addEventListener('click', () => {
    unlockAudioPlayer();
    speakFridayReply(text, true, listenBtn);
  });
  actions.append(listenBtn);
  if (text.length > 20) {
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'friday-mini-act';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', () => {
      navigator.clipboard?.writeText(text).then(() => { copyBtn.textContent = 'Copied!'; setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1400); }).catch(() => {});
    });
    const jBtn = document.createElement('button');
    jBtn.type = 'button';
    jBtn.className = 'friday-mini-act';
    jBtn.textContent = '＋ Save to Journal';
    jBtn.addEventListener('click', () => {
      saveFridayReplyToJournal(text);
      jBtn.textContent = 'Saved ✓';
      jBtn.disabled = true;
    });
    actions.append(copyBtn, jBtn);
  }
  return actions;
}

function buildMsgEl(who, text, time = nowTime()) {
  const el = document.createElement('div');
  el.className = who === 'YOU' ? 'friday-msg friday-msg-user' : 'friday-msg friday-msg-assistant';
  const head = document.createElement('div');
  head.className = 'friday-msg-head';
  const title = document.createElement('strong');
  title.textContent = who;
  head.append(title);
  if (time) {
    const stamp = document.createElement('span');
    stamp.className = 'friday-msg-time';
    stamp.textContent = time;
    head.append(stamp);
  }
  el.append(head);
  if (who === 'YOU') {
    const p = document.createElement('p');
    p.setAttribute('dir', 'auto');
    p.textContent = text;
    el.append(p);
  } else {
    const body = document.createElement('div');
    body.className = 'friday-md';
    body.setAttribute('dir', 'auto');
    body.innerHTML = renderFridayMarkdown(text);
    el.append(body);
    const actions = buildAssistantActionsEl(text);
    if (actions) el.append(actions);
  }
  return el;
}

function createStreamingBubbles(time = nowTime()) {
  const box = $f('fridayMessages');
  const qbox = $f('fridayQuickMessages');
  const pairs = [];
  for (const container of [box, qbox]) {
    if (!container) continue;
    const el = buildMsgEl('FRIDAY', '', time);
    container.append(el);
    container.scrollTop = container.scrollHeight;
    pairs.push({ container, el, body: el.querySelector('.friday-md') });
  }
  return {
    update(markdownText) {
      const html = renderFridayMarkdown(markdownText);
      for (const p of pairs) {
        if (p.body) p.body.innerHTML = html;
        p.container.scrollTop = p.container.scrollHeight;
      }
    },
    finalize(finalText, sources = []) {
      const html = renderFridayMarkdown(finalText);
      for (const p of pairs) {
        if (p.body) p.body.innerHTML = html;
        p.el.querySelectorAll('.friday-msg-actions, .friday-sources').forEach(n => n.remove());
        const actions = buildAssistantActionsEl(finalText);
        if (actions) p.el.append(actions);
        appendSearchSources(p.el, sources);
        p.container.scrollTop = p.container.scrollHeight;
      }
    },
    remove() {
      pairs.forEach(p => p.el.remove());
    }
  };
}

function bubble(who, text, time = nowTime(), sources = []) {
  const box = $f('fridayMessages');
  if (!box) return;
  const el = buildMsgEl(who, text, time);
  if (who !== 'YOU' && Array.isArray(sources) && sources.length) appendSearchSources(el, sources);
  box.append(el);
  el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  const qbox = $f('fridayQuickMessages');
  if (qbox) {
    const qel = buildMsgEl(who, text, time);
    if (who !== 'YOU' && Array.isArray(sources) && sources.length) appendSearchSources(qel, sources);
    qbox.append(qel);
    qbox.scrollTop = qbox.scrollHeight;
  }
  return el;
}

function appendSearchSources(msgEl, sources) {
  if (!msgEl || !Array.isArray(sources) || !sources.length) return;
  const wrap = document.createElement('div');
  wrap.className = 'friday-sources';
  const label = document.createElement('span');
  label.className = 'friday-sources-label';
  label.textContent = 'Sources:';
  wrap.append(label);
  for (const s of sources.slice(0, 6)) {
    const url = String(s?.url || '').trim();
    if (!/^https:\/\//i.test(url)) continue;
    const a = document.createElement('a');
    a.className = 'friday-source-link';
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = String(s?.title || url).slice(0, 60);
    wrap.append(a);
  }
  if (wrap.children.length > 1) msgEl.append(wrap);
}

function renderFollowUps(items) {
  const list = Array.isArray(items) ? items.filter(x => typeof x === 'string' && x.trim()).slice(0, 3) : [];
  const targets = [$f('fridayMessages'), $f('fridayQuickMessages')].filter(Boolean);
  for (const box of targets) {
    box.querySelectorAll('.friday-followups').forEach(n => n.remove());
    if (!list.length) continue;
    const row = document.createElement('div');
    row.className = 'friday-followups';
    for (const q of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'friday-followup-chip';
      btn.textContent = q;
      btn.addEventListener('click', () => {
        const input = $f('fridayPrompt');
        const form = $f('fridayForm');
        if (input && form) {
          input.value = q;
          form.requestSubmit();
        }
      });
      row.append(btn);
    }
    box.append(row);
    box.scrollTop = box.scrollHeight;
  }
}

function showTypingBubble() {
  const nodes = [];
  const makeNode = () => {
    const el = document.createElement('div');
    el.className = 'friday-msg friday-msg-assistant';
    el.innerHTML = `<div class="friday-msg-head"><strong>FRIDAY</strong></div><div class="friday-typing" aria-label="FRIDAY is thinking"><i></i><i></i><i></i></div>`;
    return el;
  };
  const box = $f('fridayMessages');
  if (box) {
    const el = makeNode();
    box.append(el);
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    nodes.push(el);
  }
  const qbox = $f('fridayQuickMessages');
  if (qbox) {
    const qel = makeNode();
    qbox.append(qel);
    qbox.scrollTop = qbox.scrollHeight;
    nodes.push(qel);
  }
  return {
    remove() { nodes.forEach(n => n.remove()); }
  };
}

function syncAuthGate() {
  const signedIn = isSignedIn();
  if ($f('fridayAuthGate')) $f('fridayAuthGate').hidden = signedIn;
  if ($f('fridayDeskMain')) $f('fridayDeskMain').hidden = !signedIn;
  if ($f('fridayQuickLock')) $f('fridayQuickLock').hidden = signedIn;
  if ($f('fridayQuickMessages')) $f('fridayQuickMessages').hidden = !signedIn;
  if ($f('fridayQuickForm')) $f('fridayQuickForm').hidden = !signedIn;
  if (!signedIn) {
    pending = null;
    if ($f('fridayMessages')) $f('fridayMessages').innerHTML = '';
    if ($f('fridayQuickMessages')) $f('fridayQuickMessages').innerHTML = '';
    if ($f('fridayProposal')) $f('fridayProposal').hidden = true;
    if ($f('fridayQuickProposal')) $f('fridayQuickProposal').hidden = true;
    if ($f('fridayThreadList')) $f('fridayThreadList').innerHTML = '';
    if ($f('fridayMemoryList')) $f('fridayMemoryList').innerHTML = '';
    if ($f('fridayContext')) $f('fridayContext').innerHTML = '';
    if ($f('fridayAnalytics')) $f('fridayAnalytics').innerHTML = '';
    stopAllVoiceEngines();
  }
  syncSpeakButtonUI();
  syncVoiceControlsUI();
  updateFridayStatus();
}

function restoreHistory() {
  syncAuthGate();
  if (!isSignedIn()) return;
  const box = $f('fridayMessages');
  const qbox = $f('fridayQuickMessages');
  if (!box) return;
  box.innerHTML = '';
  if (qbox) qbox.innerHTML = '';
  const history = readHistory();
  if (!history.length) {
    const a = computeFridayAnalytics();
    const opening = a.nudgeSignals?.emptyPlanner && a.nudgeSignals?.zeroWorkouts7d && a.nudgeSignals?.zeroFocus7d
      ? "Hey, it's me! Okay, quick affectionate call-out: your planner is completely blank, with zero workouts and zero focus sessions logged this week. Either you're deep in builder mode keeping everything in your head, or you're taking a real breather—which one is it?"
      : a.overdueCount > 0
        ? `Hey, it's me. Before we get rolling, you've got ${a.overdueCount} overdue task${a.overdueCount === 1 ? '' : 's'} lingering behind you${a.nextUni ? ` and **${a.nextUni.title}** due ${a.nextUni.date}` : ''}. Tell me what's actually realistic today and I'll give you my honest take.`
        : "Hey, it's me. Tell me what's actually on your plate today—or drop in a syllabus PDF or messy brain dump—and I'll give you my honest take before we touch a single box.";
    bubble('FRIDAY', opening, '');
  } else {
    for (const item of history) bubble(item.role === 'user' ? 'YOU' : 'FRIDAY', item.text, item.time || '');
  }
  updateFridayStatus();
  renderFridayContext();
  renderThreadsBar();
  renderMemoryList();
  renderFridayAnalytics();
}

function snapshot() {
  const d = window.DIARY75.getData();
  return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.map(x => ({ ...x }))]));
}

function updateFridayStatus() {
  const badge = $f('fridayModeStatus');
  const qbadge = $f('fridayQuickStatus');
  const hasEndpoint = !!endpoint();
  const signedIn = isSignedIn();
  let label = 'Private assistant · sign in to unlock FRIDAY';
  let mode = 'local';
  if (!signedIn) {
    label = 'Locked · sign in to unlock FRIDAY';
    mode = 'local';
  } else if (hasEndpoint) {
    label = 'Connected to secure FRIDAY Worker · synced';
    mode = 'cloud';
  } else if (builtInAiReady) {
    label = 'Live FRIDAY AI active · cross-device memory synced';
    mode = 'cloud';
  } else {
    label = 'Signed-in smart assistant · synced across your devices';
    mode = 'local';
  }
  if (badge) { badge.textContent = label; badge.dataset.mode = mode; }
  if (qbadge) {
    qbadge.textContent = !signedIn
      ? 'Locked · sign in to chat'
      : mode === 'cloud'
        ? 'Live AI · cross-device memory active'
        : 'Synced helper · previews every change';
  }
}

function renderFridayContext() {
  const target = $f('fridayContext');
  if (!target || !window.DIARY75?.getData) return;
  const data = window.DIARY75.getData();
  const today = localToday();
  const openTasks = data.tasks.filter(t => !t.done);
  const dueToday = openTasks.filter(t => t.date === today);
  const overdue = openTasks.filter(t => t.date && t.date < today);
  const upcomingUni = data.assessments.filter(a => !a.done && a.date && a.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const activeGoals = data.goals.filter(g => g.status !== 'Done');
  const weekStart = window.DIARY75Core?.startOfLocalWeek?.(today) || today;
  const overloaded = [];
  if (window.DIARY75Core?.addLocalDays) {
    for (let i = 0; i < 7; i++) {
      const d = window.DIARY75Core.addLocalDays(weekStart, i);
      const count = openTasks.filter(t => t.date === d).length + data.events.filter(e => e.date === d).length + data.assessments.filter(a => !a.done && a.date === d).length;
      if (count >= 4) overloaded.push(d);
    }
  }

  const lines = [
    ['Open today', dueToday.length],
    ['Overdue', overdue.length],
    ['Uni deadlines', upcomingUni.length],
    ['Active goals', activeGoals.length],
    ['Workouts logged', (data.workouts || []).length]
  ];
  const sync = window.DIARY75Integrations?.getSyncState?.();
  const integrationNote = sync?.googleConnected
    ? 'Google Calendar & Drive connected'
    : 'Google Calendar/Drive not connected this session';

  target.innerHTML = lines.map(([label, count]) =>
    `<div class="friday-stat-row"><span>${escapeText(label)}</span><strong>${count}</strong></div>`
  ).join('') + (overloaded.length
    ? `<div class="friday-next-deadline">Busy day${overloaded.length > 1 ? 's' : ''}: <strong>${escapeText(overloaded.join(', '))}</strong></div>`
    : '') + (upcomingUni.length
    ? `<div class="friday-next-deadline">Next Uni: <em>${escapeText(upcomingUni[0].title)}</em> · ${escapeText(upcomingUni[0].date)}</div>`
    : `<div class="friday-next-deadline">No upcoming Uni deadlines.</div>`) +
    `<div class="friday-next-deadline">${escapeText(integrationNote)}</div>`;
}

function syncProposalControls() {
  const textEl = $f('fridayProposalText');
  const applyBtn = $f('fridayApply');
  const toggleBtn = $f('fridayToggleAll');
  if (!textEl) return;
  const all = [...textEl.querySelectorAll('.proposal-check')];
  const checked = all.filter(cb => cb.checked).length;
  if (applyBtn) {
    applyBtn.disabled = checked === 0;
    applyBtn.textContent = checked === 0 ? 'Select a change' : checked === 1 ? 'Approve 1 change' : `Approve selected (${checked})`;
  }
  if (toggleBtn) {
    toggleBtn.hidden = all.length < 2;
    toggleBtn.textContent = checked === all.length ? 'None' : 'Select all';
  }
}

function renderProposal(actions) {
  const card = $f('fridayProposal');
  const textEl = $f('fridayProposalText');
  const applyBtn = $f('fridayApply');
  const toggleBtn = $f('fridayToggleAll');
  const qcard = $f('fridayQuickProposal');
  const qlist = $f('fridayQuickProposalList');
  const qapply = $f('fridayQuickApply');
  if (!actions || !actions.length) {
    if (card) card.hidden = true;
    if (textEl) textEl.innerHTML = '';
    if (applyBtn) applyBtn.textContent = 'Approve changes';
    if (toggleBtn) toggleBtn.hidden = true;
    if (qcard) qcard.hidden = true;
    if (qlist) qlist.innerHTML = '';
    return;
  }
  const hasDelete = actions.some(a => a.op === 'delete');
  const markup = actions.map((a, idx) => {
    const label = a.op.toUpperCase();
    const detail = [
      a.collection,
      a.title || a.id,
      a.date || '',
      a.time || '',
      a.weight !== undefined ? `${a.weight}% wt` : '',
      a.category || a.area || '',
      a.type || '',
      a.minutes ? `${a.minutes}m` : '',
      a.progress !== undefined ? `${a.progress}%` : '',
      a.priority && a.priority !== 'Normal' ? a.priority : '',
      a.subject || ''
    ].filter(Boolean).join(' · ');
    return `<label class="proposal-row${a.op === 'delete' ? ' is-destructive' : ''}">
      <input type="checkbox" class="check proposal-check" data-proposal-index="${idx}" checked>
      <span><strong>${escapeText(label)}</strong> · ${escapeText(detail)}</span>
    </label>`;
  }).join('') + (hasDelete ? `<div class="proposal-warning">Includes deletion(s). Uncheck any item you want to keep.</div>` : '');
  if (textEl && card) {
    textEl.innerHTML = markup;
    card.hidden = false;
    textEl.querySelectorAll('.proposal-check').forEach(cb => cb.addEventListener('change', syncProposalControls));
  }
  if (qlist && qcard) {
    qlist.innerHTML = actions.map((a, idx) => {
      const label = a.op.toUpperCase();
      const detail = [a.collection, a.title || a.id, a.date || '', a.minutes ? `${a.minutes}m` : ''].filter(Boolean).join(' · ');
      return `<label class="proposal-row${a.op === 'delete' ? ' is-destructive' : ''}">
        <input type="checkbox" class="check quick-proposal-check" data-proposal-index="${idx}" checked>
        <span><strong>${escapeText(label)}</strong> · ${escapeText(detail)}</span>
      </label>`;
    }).join('');
    qcard.hidden = false;
    if (qapply) qapply.textContent = `Approve (${actions.length})`;
  }
  syncProposalControls();
}

$f('fridayToggleAll')?.addEventListener('click', () => {
  const checks = [...document.querySelectorAll('.proposal-check')];
  if (!checks.length) return;
  const shouldCheck = checks.some(cb => !cb.checked);
  checks.forEach(cb => { cb.checked = shouldCheck; });
  syncProposalControls();
});

function parseRelativeDate(text, todayStr) {
  const lower = text.toLowerCase();
  const addDays = window.DIARY75Core?.addLocalDays;
  if (!addDays) return todayStr;
  const iso = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (iso && window.DIARY75Core?.parseLocalDate?.(iso[1])) return iso[1];
  if (/\bday after tomorrow\b/.test(lower)) return addDays(todayStr, 2);
  if (/\btomorrow\b/.test(lower)) return addDays(todayStr, 1);
  if (/\btoday\b|\btonight\b/.test(lower)) return todayStr;
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const todayDate = window.DIARY75Core.parseLocalDate(todayStr);
  if (!todayDate) return todayStr;
  for (let i = 0; i < days.length; i++) {
    const re = new RegExp(`\\b(?:next\\s+|on\\s+|this\\s+)?${days[i]}\\b`);
    if (re.test(lower)) {
      let diff = (i - todayDate.getDay() + 7) % 7;
      if (diff === 0 && /\bnext\b/.test(lower)) diff = 7;
      else if (/\bnext\b/.test(lower) && diff < 3) diff += 7;
      return addDays(todayStr, diff);
    }
  }
  return null;
}

function dayLabel(iso) {
  const d = window.DIARY75Core?.parseLocalDate?.(iso);
  if (!d) return iso;
  return `${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} (${iso})`;
}

function stripDatePhrases(text) {
  return text
    .replace(/\b(?:on|for|by|due|to)\s+(?:today|tonight|tomorrow|day\s+after\s+tomorrow|next\s+\w+|this\s+\w+|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d{2}-\d{2})\b/gi, '')
    .replace(/\b(?:today|tonight|tomorrow|day\s+after\s+tomorrow|\d{4}-\d{2}-\d{2})\b/gi, '')
    .replace(/\b(high\s+priority|urgent|low\s+priority)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function findMatchingItem(data, query, collections, onlyOpen = false) {
  const q = query.toLowerCase().trim();
  if (!q) return null;
  if (['it', 'that', 'this', 'last one'].includes(q) && lastMentioned && collections.includes(lastMentioned.collection)) {
    const found = (data[lastMentioned.collection] || []).find(x => x.id === lastMentioned.id);
    if (found) return { collection: lastMentioned.collection, item: found };
  }
  let best = null;
  for (const collection of collections) {
    for (const item of (data[collection] || [])) {
      if (onlyOpen && item.done) continue;
      const title = String(item.title || '').toLowerCase();
      if (!title) continue;
      if (title === q) return { collection, item };
      if (!best && (title.includes(q) || q.includes(title))) best = { collection, item };
    }
  }
  return best;
}

function hasDuplicate(data, collection, title, date) {
  const norm = String(title || '').trim().toLowerCase();
  return (data[collection] || []).some(x => String(x.title || '').trim().toLowerCase() === norm && (!date || x.date === date));
}

async function handleLiveIntegrationQuery(message) {
  const lower = message.toLowerCase();
  const integ = window.DIARY75Integrations;

  // Google Calendar read / conflict check
  if (/\b(google\s+calendar|calendar\s+conflict|calendar\s+events|check\s+(?:my\s+)?calendar)\b/.test(lower)) {
    if (!integ?.hasGoogleToken?.()) {
      return {
        reply: "I can't read your Google Calendar right now because Google isn't connected in this session. Open Settings → Cloud sync → Continue with Google to grant Calendar access, then ask me again.",
        actions: []
      };
    }
    try {
      const { events, conflicts } = await integ.findCalendarConflicts(14);
      if (!events.length) {
        return { reply: "I checked your Google Calendar for the next 14 days and found no upcoming events.", actions: [] };
      }
      const lines = [`I checked ${events.length} Google Calendar event${events.length === 1 ? '' : 's'} for the next 14 days:`];
      events.slice(0, 6).forEach(ev => lines.push(`• ${ev.date} (${ev.time}): ${ev.title}`));
      if (conflicts.length) {
        lines.push(`\nPossible overlaps with your DIARY75 planner:`);
        conflicts.slice(0, 4).forEach(c => lines.push(`• ${c.date}: "${c.calendarEvent}" shares the day with ${c.plannerItems.map(i => i.title).join(', ')}.`));
      } else {
        lines.push("\nNo busy-day conflicts spotted with your DIARY75 deadlines.");
      }
      return { reply: lines.join('\n'), actions: [] };
    } catch (err) {
      return { reply: `I couldn't reach Google Calendar: ${err.message}`, actions: [] };
    }
  }

  // Google Drive file search
  if (/\b(google\s+drive|in\s+drive|drive\s+files?|lecture\s+notes\s+in\s+drive)\b/.test(lower)) {
    if (!integ?.hasGoogleToken?.()) {
      return {
        reply: "I can't search your Google Drive right now because Google isn't connected in this session. Open Settings → Cloud sync → Continue with Google to grant Drive access, then ask me again.",
        actions: []
      };
    }
    const q = lower
      .replace(/\b(search|find|locate|look\s+for|show|list|check|my|in|on|from|for|google|drive|files?|documents?|notes?|the|a|an)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    try {
      const files = await integ.searchDriveFiles(q);
      if (!files.length) {
        return { reply: q ? `I searched your accessible Google Drive files and found nothing matching "${q}".` : "No accessible Google Drive files were found yet (only files created or shared with DIARY75 appear under Drive file scope).", actions: [] };
      }
      const lines = [`Found ${files.length} Google Drive file${files.length === 1 ? '' : 's'}:`];
      files.slice(0, 6).forEach(f => lines.push(`• ${f.name} — ${f.webViewLink}`));
      lines.push("\nTo save any of these into DIARY75 Resources, open Settings → Cloud sync → Search Drive.");
      return { reply: lines.join('\n'), actions: [] };
    } catch (err) {
      return { reply: `Google Drive search failed: ${err.message}`, actions: [] };
    }
  }

  return null;
}

function localFridayReply(message) {
  const data = window.DIARY75.getData();
  const today = localToday();
  const addDays = window.DIARY75Core?.addLocalDays || (d => d);
  const startWeek = window.DIARY75Core?.startOfLocalWeek || (d => d);
  const lower = message.toLowerCase().trim();
  const mode = readDecisionMode();
  const actions = [];

  // 0. Casual human greetings & emotional check-ins
  if (/^(hi|hey|hello|heyy+|hii+|good\s*(morning|afternoon|evening)|how\s+are\s+you|what'?s\s+up|wyd)\b[!?. ]*$/i.test(lower)) {
    const todOpen = data.tasks.filter(t => !t.done && t.date === today);
    const soonUni = data.assessments.filter(a => !a.done && a.date >= today).sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    if (mode === 'direct') {
      return {
        reply: todOpen.length
          ? `Hey. You've got ${todOpen.length} open task${todOpen.length === 1 ? '' : 's'} today${soonUni[0] ? ` and ${soonUni[0].title} coming up ${soonUni[0].date}` : ''}. Tell me what you actually want done first and let's cut the rest.`
          : `Hey. Today's board is clear—rare and gorgeous. Want to get ahead on something or leave it quiet?`,
        actions: []
      };
    }
    if (mode === 'gentle') {
      return {
        reply: `Hey love. Glad you checked in—${todOpen.length ? `you've got ${todOpen.length} thing${todOpen.length === 1 ? '' : 's'} on today, and honestly we don't have to force all of them` : "your page is nice and calm today"}. How's your energy actually feeling?`,
        actions: []
      };
    }
    return {
      reply: todOpen.length
        ? `Hey! Honestly, looking at your day: you have ${todOpen.length} open task${todOpen.length === 1 ? '' : 's'}${soonUni[0] ? ` (and **${soonUni[0].title}** is creeping up on ${soonUni[0].date})` : ''}. My two cents? Pick one anchor thing first before touching little errands.`
        : `Hey! Your day actually has breathing room right now—love to see it. Tell me what's on your mind, or we can map out the week over coffee.`,
      actions: []
    };
  }

  if (/\b(i'?m\s+(?:so\s+)?(?:stressed|overwhelmed|tired|exhausted|anxious|burnt\s*out|behind|unmotivated)|feeling\s+(?:lost|stuck|overwhelmed|down)|too\s+much\s+to\s+do)\b/i.test(lower)) {
    const todOpen = data.tasks.filter(t => !t.done && t.date === today);
    const movable = todOpen.filter(t => t.priority !== 'High').slice(0, 3);
    const tom = addDays(today, 1);
    const draft = movable.map(t => ({ op: 'update', collection: 'tasks', id: t.id, date: tom }));
    return {
      reply: mode === 'direct'
        ? `Okay, pause. When everything feels loud, the move isn't pushing harder—it's cutting half the list. ${draft.length ? `I drafted moving ${draft.length} non-urgent task${draft.length === 1 ? '' : 's'} to tomorrow so you only carry what genuinely matters today.` : 'Pick one 15-minute task, finish it, and close the laptop after.'}`
        : `Hey, take a breath—seriously. You don't owe anyone perfection today. ${draft.length ? `Here's my honest call: let's push ${draft.length} lower-priority task${draft.length === 1 ? '' : 's'} to tomorrow so today actually feels survivable. Approve below if you want that relief.` : "Nothing good comes from white-knuckling a huge list. Pick one tiny thing—or honestly, take water and 20 minutes off first."}`,
      actions: draft
    };
  }

  // 0a. What haven't I finished this week?
  if (/\b(haven'?t\s+(?:i\s+)?finished|unfinished|still\s+open|left\s+to\s+do|remaining)\b/.test(lower) && /\b(week|today|tasks?)\b/.test(lower)) {
    const ws = startWeek(today);
    const we = addDays(ws, 6);
    const scope = /\btoday\b/.test(lower)
      ? data.tasks.filter(t => !t.done && t.date === today)
      : data.tasks.filter(t => !t.done && t.date >= ws && t.date <= we);
    const uni = data.assessments.filter(a => !a.done && a.date >= ws && a.date <= we);
    if (!scope.length && !uni.length) {
      return { reply: /\btoday\b/.test(lower) ? "You've finished everything scheduled for today!" : "Nothing unfinished is left on this week's page.", actions: [] };
    }
    const lines = [/\btoday\b/.test(lower) ? "Still open today:" : "Still unfinished this week:"];
    if (uni.length) lines.push(`• Uni deadlines: ${uni.map(a => `${a.title} (${a.date})`).join(', ')}`);
    if (scope.length) lines.push(`• Tasks (${scope.length}): ${scope.slice(0, 6).map(t => `${t.title}${t.date ? ` (${t.date})` : ''}`).join(', ')}`);
    return { reply: lines.join('\n'), actions: [] };
  }

  // 0b. What should I focus on today?
  if (/\b(what\s+should\s+i\s+focus\s+on|focus\s+today|top\s+priorit(?:y|ies))\b/.test(lower)) {
    const todayOpen = data.tasks.filter(t => !t.done && t.date === today)
      .sort((a, b) => (a.priority === 'High' ? 0 : 1) - (b.priority === 'High' ? 0 : 1));
    const overdue = data.tasks.filter(t => !t.done && t.date && t.date < today);
    const soonUni = data.assessments.filter(a => !a.done && a.date >= today && a.date <= addDays(today, 5))
      .sort((a, b) => a.date.localeCompare(b.date));
    const lines = [
      mode === 'direct'
        ? "My verdict for today—do these in order and ignore the noise:"
        : mode === 'gentle'
          ? "If you want my gentle take, don't try to conquer everything at once—just start here:"
          : "Honestly? Here's where I'd put your energy today so you feel a real weight lift:"
    ];
    if (soonUni.length) lines.push(`1. **${soonUni[0].title}** (due ${soonUni[0].date}) — knocking even 25 minutes off this will pay you back most.`);
    if (todayOpen.length) lines.push(`${soonUni.length ? '2' : '1'}. From today's list: **${todayOpen.slice(0, 3).map(t => `${t.title}${t.priority === 'High' ? ' [High]' : ''}`).join(', ')}**.`);
    if (overdue.length) lines.push(`• Also, real talk: ${overdue.length} overdue task${overdue.length === 1 ? ' is' : 's are'} lingering behind you—say *"tidy overdue tasks"* and we'll pull them into today or cut what's stale.`);
    if (!soonUni.length && !todayOpen.length && !overdue.length) {
      return { reply: "Today's page is completely clear! Honestly, don't invent busywork just to feel productive—enjoy the space.", actions: [] };
    }
    return { reply: lines.join('\n'), actions: [] };
  }

  // 0c. Break an assignment or task into smaller steps
  if (/\bbreak\s+(?:down\s+)?(?:this\s+|my\s+)?(assignment|project|essay|task|exam)\b/i.test(lower)) {
    const openUni = data.assessments.filter(a => !a.done).sort((a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999')));
    const target = openUni[0];
    if (!target) {
      return { reply: "I don't see an open assignment to break down yet. Tell me its title and due date, and I'll draft manageable steps for you.", actions: [] };
    }
    const due = target.date && window.DIARY75Core?.parseLocalDate?.(target.date) ? target.date : addDays(today, 5);
    const s1Date = today;
    const s2Date = addDays(today, 1) <= due ? addDays(today, 1) : today;
    const s3Date = addDays(due, -1) >= today ? addDays(due, -1) : due;
    const draft = [
      { op: 'create', collection: 'tasks', title: `${target.title}: outline & requirements`, date: s1Date, category: 'Uni', priority: 'High', notes: `Step 1 for ${target.title}` },
      { op: 'create', collection: 'tasks', title: `${target.title}: main draft / core work`, date: s2Date, category: 'Uni', priority: 'Normal', notes: `Step 2 for ${target.title}` },
      { op: 'create', collection: 'tasks', title: `${target.title}: review & final check`, date: s3Date, category: 'Uni', priority: 'High', notes: `Final check before ${due}` }
    ].filter(a => !hasDuplicate(data, 'tasks', a.title, a.date));
    if (!draft.length) return { reply: `Those breakdown steps for "${target.title}" are already in your planner.`, actions: [] };
    return {
      reply: `I broke down "${target.title}" (due ${due}) into ${draft.length} manageable steps. Uncheck any you've already handled, then approve below:`,
      actions: draft
    };
  }

  // 1. Quiz / exam + linked "remind me to revise X days before"
  const quizRemind = message.match(/\b(quiz|exam|test|assignment|deadline)\b.*?\bremind\s+me\s+to\s+(.+?)\s+(\d+|one|two|three|four|five)\s+days?\s+before/i);
  if (quizRemind) {
    const numMap = { one: 1, two: 2, three: 3, four: 4, five: 5 };
    const kindWord = quizRemind[1].toLowerCase();
    const remindAction = quizRemind[2].trim();
    const daysBefore = numMap[quizRemind[3].toLowerCase()] || Number(quizRemind[3]) || 2;
    const dueDate = parseRelativeDate(message, today);
    if (!dueDate) {
      return { reply: `I'd love to schedule that ${kindWord} and the revision reminder ${daysBefore} day(s) before—which day is the ${kindWord}?`, actions: [] };
    }
    const remindDate = addDays(dueDate, -daysBefore);
    const type = kindWord === 'exam' ? 'Exam' : kindWord === 'quiz' ? 'Quiz' : kindWord === 'assignment' ? 'Assignment' : 'Deadline';
    const topicMatch = message.match(/\b(?:a|an|my)\s+([A-Za-z0-9 &_-]{2,40}?)\s+(?:quiz|exam|test|assignment)\b/i);
    const subject = topicMatch ? topicMatch[1].trim() : '';
    const title = subject ? `${subject} ${type}` : `${type}`;
    const remindTitle = `${remindAction.charAt(0).toUpperCase() + remindAction.slice(1)}${subject ? ` (${subject})` : ''}`;
    if (!hasDuplicate(data, 'assessments', title, dueDate)) {
      actions.push({ op: 'create', collection: 'assessments', title, date: dueDate, type, subject, notes: '' });
    }
    if (!hasDuplicate(data, 'tasks', remindTitle, remindDate)) {
      actions.push({ op: 'create', collection: 'tasks', title: remindTitle, date: remindDate, category: 'Uni', priority: 'High', notes: `Scheduled ${daysBefore} day(s) before ${title}.` });
    }
    if (!actions.length) {
      return { reply: `Both "${title}" and its reminder are already on your planner for those dates.`, actions: [] };
    }
    return {
      reply: `I set up ${actions.length === 2 ? 'both items' : 'the missing item'} for you:\n• ${title} on ${dayLabel(dueDate)}\n• Reminder task "${remindTitle}" on ${dayLabel(remindDate)} (${daysBefore} day${daysBefore === 1 ? '' : 's'} earlier)\n\nReview and approve below.`,
      actions
    };
  }

  // 2. Find saved resources
  if (/\b(resource|link|bookmark|saved)\b/.test(lower) && /\b(find|show|where|have|search|list|my)\b/.test(lower)) {
    const q = lower.replace(/\b(find|show|where|is|are|do|i|have|a|an|the|my|any|for|about|saved|resource|resources|link|links|bookmark|bookmarks)\b/g, ' ').replace(/\s+/g, ' ').trim();
    const list = (data.resources || []).filter(r => !q || `${r.title || ''} ${r.category || ''} ${r.notes || ''} ${r.url || ''}`.toLowerCase().includes(q));
    if (!list.length) {
      return { reply: q ? `I checked your Resources and didn't find anything matching "${q}".` : "You haven't saved any resources yet. You can add links in the Resources chapter.", actions: [] };
    }
    const formatted = list.slice(0, 6).map(r => `• ${r.title}${r.category ? ` [${r.category}]` : ''}${r.url ? ` — ${r.url}` : ''}`).join('\n');
    return { reply: `Here ${list.length === 1 ? 'is the resource' : 'are the resources'} I found:\n${formatted}`, actions: [] };
  }

  // 3. Goals & breaking goals into actionable steps
  if (/\b(goal|goals|back on track|break down|milestone|stuck)\b/.test(lower)) {
    const activeGoals = (data.goals || []).filter(g => g.status !== 'Done').sort((a, b) => (Number(a.progress) || 0) - (Number(b.progress) || 0));
    if (!activeGoals.length) {
      return { reply: "You don't have any active goals yet. Add one in Goals & projects, and I'll gladly break it into calm weekly steps.", actions: [] };
    }
    const goal = activeGoals[0];
    const progress = Number(goal.progress) || 0;
    const step1 = { op: 'create', collection: 'tasks', title: `${goal.title}: choose next small step`, date: today, category: goal.area === 'Uni' ? 'Uni' : 'Personal', priority: 'High', notes: `First milestone to lift "${goal.title}" from ${progress}%.` };
    const step2 = { op: 'create', collection: 'tasks', title: `${goal.title}: 25-min focused session`, date: addDays(today, 2), category: goal.area === 'Uni' ? 'Uni' : 'Personal', priority: 'Normal', notes: `Follow-up momentum block for "${goal.title}".` };
    const step3 = { op: 'create', collection: 'tasks', title: `${goal.title}: quick progress check-in`, date: addDays(today, 4), category: goal.area === 'Uni' ? 'Uni' : 'Personal', priority: 'Normal', notes: `Update progress percentage in Goals.` };
    return {
      reply: `Your quietest goal right now is "${goal.title}" (${progress}% complete). Rather than trying to finish it all at once, here are three gentle steps spread across this week—approve whichever ones fit:`,
      actions: [step1, step2, step3]
    };
  }

  // 4. Workouts scheduling / moving
  if (/\bworkout|exercise|pilates|gym|walk|movement\b/.test(lower)) {
    if (/\b(move|reschedule|shift)\b/.test(lower)) {
      const targetDate = parseRelativeDate(message, today);
      if (!targetDate) return { reply: "Which day would you like to move your workout to?", actions: [] };
      const workoutTask = data.tasks.find(t => !t.done && /workout|gym|pilates|run|walk|exercise/i.test(`${t.title} ${t.category}`));
      if (workoutTask) {
        return {
          reply: `I found "${workoutTask.title}" on ${workoutTask.date || 'no date'}. Want me to move it to ${dayLabel(targetDate)}?`,
          actions: [{ op: 'update', collection: 'tasks', id: workoutTask.id, date: targetDate }]
        };
      }
      return {
        reply: `I didn't see an existing workout task to move, so I drafted a fresh workout session for ${dayLabel(targetDate)}.`,
        actions: [{ op: 'create', collection: 'tasks', title: 'Workout session', date: targetDate, category: 'Wellness', priority: 'Normal', notes: '' }]
      };
    }
    const targetDate = parseRelativeDate(message, today) || today;
    return {
      reply: `I drafted a movement session for ${dayLabel(targetDate)}. You've logged ${(data.workouts || []).length} workout${(data.workouts || []).length === 1 ? '' : 's'} so far—keep it gentle and sustainable.`,
      actions: [{ op: 'create', collection: 'tasks', title: 'Workout session', date: targetDate, category: 'Wellness', priority: 'Normal', notes: '' }]
    };
  }

  // 5. Prioritise assignments / what to work on first
  if (/\b(what should i work on first|prioriti[sz]e|assignments? due|three assignments|which first|triage)\b/.test(lower)) {
    const openUni = (data.assessments || []).filter(a => !a.done).sort((a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999')));
    const openHigh = (data.tasks || []).filter(t => !t.done && t.priority === 'High').sort((a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999')));
    if (!openUni.length && !openHigh.length) {
      return { reply: "You don't have open assessments or high-priority tasks competing right now. Tell me what assignments are due and their dates, and I'll help rank them.", actions: [] };
    }
    const lines = ["Here's the calmest order to tackle what's open (earliest deadline & highest priority first):"];
    openUni.slice(0, 4).forEach((a, idx) => lines.push(`${idx + 1}. ${a.title}${a.subject ? ` (${a.subject})` : ''} — due ${a.date || 'unscheduled'}`));
    if (openHigh.length) lines.push(`\nAlso flagged High priority: ${openHigh.slice(0, 3).map(t => `${t.title}${t.date ? ` (${t.date})` : ''}`).join(', ')}.`);
    const top = openUni[0];
    const proposed = top
      ? [{ op: 'create', collection: 'tasks', title: `Focus block: ${top.title}`, date: today, category: 'Uni', priority: 'High', notes: `Working ahead on due date ${top.date || 'soon'}.` }]
      : [];
    if (top) lines.push(`\nStarting with "${top.title}" gives you the most breathing room. Approve below if you'd like a focus block added for today.`);
    return { reply: lines.join('\n'), actions: proposed };
  }

  // 6. Organise week / detect overloaded days & conflicts
  if (/\b(organi[sz]e my week|overload|overloaded|conflict|rebalance|reorgani[sz]e|too much)\b/.test(lower)) {
    const ws = startWeek(today);
    const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
    const counts = days.map(d => ({
      date: d,
      openTasks: data.tasks.filter(t => !t.done && t.date === d),
      events: data.events.filter(e => e.date === d),
      uni: data.assessments.filter(a => !a.done && a.date === d)
    })).map(x => ({ ...x, load: x.openTasks.length + x.events.length + x.uni.length }));

    const heavy = counts.filter(c => c.load >= 4);
    const light = counts.filter(c => c.load <= 1 && c.date >= today).sort((a, b) => a.load - b.load);
    const overdue = data.tasks.filter(t => !t.done && t.date && t.date < today);

    const lines = [`Week overview (${dayLabel(ws)} – ${dayLabel(addDays(ws, 6))}):`];
    if (heavy.length) {
      lines.push(`• Overloaded day${heavy.length > 1 ? 's' : ''}: ${heavy.map(h => `${dayLabel(h.date)} (${h.load} items)`).join(', ')}.`);
      for (const h of heavy) {
        const movable = h.openTasks.filter(t => t.priority !== 'High');
        if (movable.length && light.length) {
          const dest = light[0];
          actions.push({ op: 'update', collection: 'tasks', id: movable[0].id, date: dest.date });
          dest.load += 1;
          light.sort((a, b) => a.load - b.load);
        }
      }
    } else {
      lines.push("• No overloaded days this week—your schedule looks nicely paced.");
    }
    if (overdue.length) {
      lines.push(`• ${overdue.length} overdue task${overdue.length === 1 ? '' : 's'} still open (say "tidy overdue tasks" to pull them into today).`);
    }
    if (actions.length) {
      lines.push(`\nI proposed gently shifting ${actions.length} flexible task${actions.length === 1 ? '' : 's'} onto lighter days so no single day feels crowded.`);
    } else {
      lines.push("\nNo reshuffling needed right now.");
    }
    return { reply: lines.join('\n'), actions };
  }

  // 7. Reflection / progress patterns
  if (/\b(reflect|reflection|pattern|how did i do|progress|summarise my progress|summarize my progress)\b/.test(lower)) {
    const ws = startWeek(today);
    const we = addDays(ws, 6);
    const weekTasks = data.tasks.filter(t => t.date >= ws && t.date <= we);
    const doneCount = weekTasks.filter(t => t.done).length;
    const pct = weekTasks.length ? Math.round((doneCount / weekTasks.length) * 100) : 0;
    const jCount = (data.journal || []).filter(j => j.date >= ws && j.date <= we).length;
    const wCount = (data.workouts || []).filter(w => w.date >= ws && w.date <= we).length;
    const lines = [
      `Gentle reflection for this week:`,
      `• Tasks completed: ${doneCount} of ${weekTasks.length} (${pct}%).`,
      `• Journal entries written: ${jCount}.`,
      `• Workouts logged: ${wCount}.`,
      pct >= 70
        ? "You've shown lovely consistency this week. What gave you the most energy?"
        : "Every small step still counts—no guilt for unfinished boxes. What's one thing you'd like to carry lightly into tomorrow?"
    ];
    return { reply: lines.join('\n'), actions: [] };
  }

  // 8. What's planned on [date / tomorrow / weekday]?
  if (/\b(what'?s on|what do i have|planned|schedule for)\b/.test(lower)) {
    const targetDate = parseRelativeDate(message, today);
    if (!targetDate) {
      return { reply: "Which day should I check for you—today, tomorrow, or a weekday like Thursday?", actions: [] };
    }
    const ts = data.tasks.filter(t => t.date === targetDate && !t.done);
    const ev = data.events.filter(e => e.date === targetDate);
    const as = data.assessments.filter(a => a.date === targetDate && !a.done);
    if (!ts.length && !ev.length && !as.length) {
      return { reply: `${dayLabel(targetDate)} is completely clear—plenty of breathing room!`, actions: [] };
    }
    const lines = [`Here's what's on ${dayLabel(targetDate)}:`];
    if (as.length) lines.push(`• Uni deadlines: ${as.map(a => a.title).join(', ')}`);
    if (ev.length) lines.push(`• Events: ${ev.map(e => e.title).join(', ')}`);
    if (ts.length) lines.push(`• Tasks: ${ts.map(t => `${t.title}${t.priority === 'High' ? ' [High]' : ''}`).join(', ')}`);
    return { reply: lines.join('\n'), actions: [] };
  }

  // 9. Clean up completed tasks
  if (/\b(clean|clear|remove|delete)\s+(all\s+)?(completed|done|finished)\s+tasks?\b/.test(lower)) {
    const doneTasks = data.tasks.filter(t => t.done).slice(0, 8);
    if (!doneTasks.length) {
      return { reply: "You don't have any completed tasks to clear right now.", actions: [] };
    }
    for (const t of doneTasks) {
      actions.push({ op: 'delete', collection: 'tasks', id: t.id });
    }
    return {
      reply: `I found ${doneTasks.length} completed task${doneTasks.length === 1 ? '' : 's'} you can clear. Review and uncheck any you want to keep.`,
      actions
    };
  }

  // 10. Complete / mark done
  const completeMatch = message.match(/^\s*(?:please\s+)?(?:complete|finish|tick\s+off|check\s+off|mark\s+(?:as\s+)?done)\s+(.+?)(?:\s+done)?\s*$/i)
    || message.match(/^\s*mark\s+(.+?)\s+(?:as\s+)?done\s*$/i);
  if (completeMatch) {
    const rawQuery = completeMatch[1].replace(/\b(the|my|task|assessment|deadline)\b/gi, '').trim();
    const hit = findMatchingItem(data, rawQuery, ['tasks', 'assessments'], true);
    if (!hit) {
      return { reply: `I couldn't find an open task or assessment matching "${rawQuery}". Which exact title should I mark complete?`, actions: [] };
    }
    lastMentioned = { collection: hit.collection, id: hit.item.id };
    return {
      reply: `Ready to mark "${hit.item.title}" as completed. Approve below to check it off.`,
      actions: [{ op: 'complete', collection: hit.collection, id: hit.item.id }]
    };
  }

  // 11. Delete / remove single item
  const deleteMatch = message.match(/^\s*(?:please\s+)?(?:delete|remove)\s+(?:the\s+|my\s+)?(?:(task|event|assessment|deadline)\s+)?(.+)$/i);
  if (deleteMatch) {
    const colMap = { task: ['tasks'], event: ['events'], assessment: ['assessments'], deadline: ['assessments'] };
    const cols = colMap[(deleteMatch[1] || '').toLowerCase()] || ['tasks', 'events', 'assessments'];
    const rawQuery = deleteMatch[2].trim();
    const hit = findMatchingItem(data, rawQuery, cols, false);
    if (!hit) {
      return { reply: `I couldn't find an entry matching "${rawQuery}" to remove. Could you share its exact name?`, actions: [] };
    }
    return {
      reply: `I found "${hit.item.title}" in ${hit.collection}. Confirm below if you want to delete it.`,
      actions: [{ op: 'delete', collection: hit.collection, id: hit.item.id }]
    };
  }

  // 12. Move / reschedule existing item
  const moveMatch = message.match(/^\s*(?:please\s+)?(?:move|reschedule|push|postpone|shift)\s+(.+?)\s+(?:to|for|until)\s+(.+)$/i);
  if (moveMatch && !/overdue/.test(lower)) {
    const rawQuery = moveMatch[1].replace(/\b(the|my|task|event|assessment|deadline)\b/gi, '').trim();
    const targetDate = parseRelativeDate(moveMatch[2], today);
    if (!targetDate) {
      return { reply: `I'd be happy to move "${rawQuery}"—what date or weekday would you like to move it to?`, actions: [] };
    }
    const hit = findMatchingItem(data, rawQuery, ['tasks', 'events', 'assessments'], false);
    if (!hit) {
      return { reply: `I couldn't find "${rawQuery}" in your planner. Try using part of its exact title.`, actions: [] };
    }
    lastMentioned = { collection: hit.collection, id: hit.item.id };
    return {
      reply: `I'll move "${hit.item.title}" to ${dayLabel(targetDate)}. Approve below when ready.`,
      actions: [{ op: 'update', collection: hit.collection, id: hit.item.id, date: targetDate }]
    };
  }

  // 13. Update priority on an existing task
  const priorityMatch = message.match(/^\s*(?:please\s+)?(?:mark|set|make)\s+(.+?)\s+(?:as\s+)?(high|low|normal)(?:\s+priority)?\s*$/i);
  if (priorityMatch) {
    const rawQuery = priorityMatch[1].replace(/\b(the|my|task)\b/gi, '').trim();
    const prio = priorityMatch[2][0].toUpperCase() + priorityMatch[2].slice(1).toLowerCase();
    const hit = findMatchingItem(data, rawQuery, ['tasks'], false);
    if (!hit) {
      return { reply: `I couldn't find a task matching "${rawQuery}".`, actions: [] };
    }
    lastMentioned = { collection: 'tasks', id: hit.item.id };
    return {
      reply: `I drafted updating "${hit.item.title}" to ${prio} priority.`,
      actions: [{ op: 'update', collection: 'tasks', id: hit.item.id, priority: prio }]
    };
  }

  // 14. Add / create / schedule (supports comma-separated batch tasks & subject extraction!)
  const addMatch = message.match(/^\s*(?:please\s+)?(?:add|create|schedule)\s+(?:a\s+|an\s+)?(tasks?|events?|assessments?|deadlines?|uni\s+deadlines?|exams?|quizzes?|assignments?|revision\s+sessions?|study\s+sessions?)\s*(.*)$/i);
  if (addMatch) {
    const kindWord = addMatch[1].toLowerCase().replace(/s$/, '');
    const rawRest = (addMatch[2] || '').trim();
    if (!rawRest) {
      return { reply: `What should I title this ${kindWord}, and which day would you like it on?`, actions: [] };
    }
    const globalDate = parseRelativeDate(rawRest, today) || today;
    const isHigh = /\b(high\s+priority|urgent)\b/i.test(rawRest);
    const isLow = /\blow\s+priority\b/i.test(rawRest);

    if (kindWord === 'event') {
      const cleanedTitle = stripDatePhrases(rawRest) || rawRest;
      actions.push({ op: 'create', collection: 'events', title: cleanedTitle.slice(0, 160), date: globalDate, notes: '' });
    } else if (['assessment', 'deadline', 'uni deadline', 'exam', 'quizze', 'quiz', 'assignment'].includes(kindWord)) {
      const type = kindWord === 'exam' ? 'Exam' : (kindWord === 'quiz' || kindWord === 'quizze') ? 'Quiz' : kindWord === 'assignment' ? 'Assignment' : 'Deadline';
      let body = stripDatePhrases(rawRest) || rawRest;
      let subject = '';
      const forMatch = body.match(/\s+for\s+([A-Za-z0-9 &_-]{2,40})$/i);
      if (forMatch) {
        subject = forMatch[1].trim();
        body = body.slice(0, forMatch.index).trim();
      }
      actions.push({ op: 'create', collection: 'assessments', title: body.slice(0, 160), date: globalDate, type, subject, notes: '' });
    } else {
      const isStudy = /revision|study/.test(kindWord);
      const parts = rawRest.split(/\s*(?:,|;|\band\b)\s*/i).map(p => p.trim()).filter(Boolean).slice(0, 6);
      for (const part of parts) {
        const partDate = parseRelativeDate(part, today) || globalDate;
        const rawTitle = stripDatePhrases(part) || part;
        const title = isStudy && !/revision|study/i.test(rawTitle) ? `${kindWord.charAt(0).toUpperCase() + kindWord.slice(1)}: ${rawTitle}` : rawTitle;
        if (!title) continue;
        actions.push({
          op: 'create',
          collection: 'tasks',
          title: title.slice(0, 160),
          date: partDate,
          category: isStudy || /\b(uni|lecture|essay|exam|study|revision|assignment|notes|database)\b/i.test(title) ? 'Uni' : 'Personal',
          priority: isHigh ? 'High' : isLow ? 'Low' : 'Normal',
          notes: ''
        });
      }
    }
    return {
      reply: actions.length === 1
        ? `I drafted that ${actions[0].collection.slice(0, -1)} for ${dayLabel(actions[0].date)}. Review and approve it below.`
        : `I drafted ${actions.length} tasks for you. Uncheck any you'd like to skip, then approve below.`,
      actions
    };
  }

  // 15. Overdue tidy proposal
  if (/\b(overdue|tidy|move overdue|catch up)\b/.test(lower)) {
    const overdue = data.tasks.filter(t => !t.done && t.date && t.date < today).slice(0, 6);
    if (!overdue.length) {
      return { reply: "You have no overdue tasks right now. Everything looks calm and up to date.", actions: [] };
    }
    for (const t of overdue) {
      actions.push({ op: 'update', collection: 'tasks', id: t.id, date: today });
    }
    return {
      reply: `I found ${overdue.length} overdue task${overdue.length === 1 ? '' : 's'}. You can move the ones you want to handle today below.`,
      actions
    };
  }

  // 16. Uni deadlines overview
  if (/\b(uni|deadline|assessment|exam|quiz|assignment)\b/.test(lower)) {
    const upcoming = data.assessments.filter(a => !a.done).sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    if (!upcoming.length) {
      return { reply: "No open Uni deadlines are on your page right now. Try \"I have a quiz next Monday. Remind me to revise two days before.\"", actions: [] };
    }
    const list = upcoming.slice(0, 6).map(a => `• ${a.title}${a.subject ? ` (${a.subject})` : ''} — ${a.date || 'no date'}`).join('\n');
    return { reply: `Here are your open Uni deadlines:\n${list}`, actions: [] };
  }

  // 17. Warm, human conversational fallback (never robotic "0 open, 0 done" readout)
  const weekStart = startWeek(today);
  const weekEnd = addDays(weekStart, 6);
  const weekTasks = data.tasks.filter(t => !t.done && t.date >= weekStart && t.date <= weekEnd);
  const doneWeek = data.tasks.filter(t => t.done && t.date >= weekStart && t.date <= weekEnd);
  const dueToday = data.tasks.filter(t => !t.done && t.date === today);
  const weekUni = data.assessments.filter(a => !a.done && a.date >= weekStart && a.date <= weekEnd);
  const a = computeFridayAnalytics();

  if (a.nudgeSignals?.emptyPlanner && a.nudgeSignals?.zeroWorkouts7d && a.nudgeSignals?.zeroFocus7d) {
    return {
      reply: mode === 'direct'
        ? "Your board is completely empty—no open tasks, no workouts, no focus blocks. Drop what's actually bouncing around in your head and let's put 2–3 real things on paper."
        : "Wait—I'm peeking at your week and it's a total blank canvas right now (zero tasks, zero workouts, zero focus sessions). Either you're deep in builder mode living out of your head, or you're taking a well-earned quiet week. What's actually on your mind today?",
      actions: []
    };
  }

  const lines = [];
  if (dueToday.length) {
    lines.push(`Honestly? You've got ${dueToday.length} thing${dueToday.length === 1 ? '' : 's'} on today (${dueToday.slice(0, 3).map(t => t.title).join(', ')})${doneWeek.length ? ` and you've already knocked out ${doneWeek.length} this week` : ''}.`);
  } else if (weekTasks.length || weekUni.length) {
    lines.push(`Today's actually open, with ${weekTasks.length} task${weekTasks.length === 1 ? '' : 's'}${weekUni.length ? ` and **${weekUni[0].title}** (${weekUni[0].date})` : ''} coming up later this week.`);
  } else {
    lines.push("Your page looks super calm right now—plenty of breathing room.");
  }
  if (a.workouts7d === 0 && a.focusSessions7d === 0) {
    lines.push("Quick bestie nudge: zero workouts and zero focus timers logged this week—even a 20-minute walk or one Pomodoro counts.");
  }
  lines.push("Tell me what you want to untangle, vent about, or put on your week—I'm right here.");

  return { reply: lines.join('\n\n'), actions: [] };
}


$f('fridayClear')?.addEventListener('click', async () => {
  const ok = window.diaryConfirm
    ? await window.diaryConfirm('Clear this conversation thread?', { title: 'Clear chat', confirmLabel: 'Clear' })
    : confirm('Clear this conversation thread?');
  if (!ok) return;
  const threads = readThreads();
  const activeId = getActiveThreadId(threads);
  const target = threads.find(t => t.id === activeId);
  if (target) { target.messages = []; target.title = 'New chat'; target.updatedAt = Date.now(); saveThreads(threads); }
  localStorage.removeItem(historyKey());
  pending = null;
  lastMentioned = null;
  renderProposal([]);
  restoreHistory();
});

const voicePrefsKey = () => `diary75_friday_voice_prefs_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const FRIDAY_SINGLE_VOICE = 'Zephyr';
const fridayAudio = typeof Audio !== 'undefined' ? new Audio() : null;
let sharedAudioCtx = null;
let activeAudioSource = null;
let activeSpeakAbort = null;
let isFridaySpeaking = false;
let wakeRecognition = null;
let wakeRuntimeArmed = false;
let talkRecognition = null;
let talkLoopActive = false;
let nextVoiceTurnFlag = false;

function readVoicePrefs() {
  const fallback = { voice: FRIDAY_SINGLE_VOICE, speakReplies: true, wakeWordEnabled: false, updatedAt: 0 };
  if (!isSignedIn()) return fallback;
  try {
    const v = JSON.parse(localStorage.getItem(voicePrefsKey()) || '{}');
    const legacySpeak = localStorage.getItem(speakKey()) === 'true';
    return {
      voice: FRIDAY_SINGLE_VOICE,
      speakReplies: typeof v.speakReplies === 'boolean' ? v.speakReplies : legacySpeak,
      wakeWordEnabled: Boolean(v.wakeWordEnabled),
      updatedAt: Number(v.updatedAt) || 0
    };
  } catch {
    return fallback;
  }
}
function saveVoicePrefs(patch, silent = false) {
  if (!isSignedIn()) return readVoicePrefs();
  const cur = readVoicePrefs();
  const next = {
    voice: FRIDAY_SINGLE_VOICE,
    speakReplies: typeof patch?.speakReplies === 'boolean' ? patch.speakReplies : cur.speakReplies,
    wakeWordEnabled: typeof patch?.wakeWordEnabled === 'boolean' ? patch.wakeWordEnabled : cur.wakeWordEnabled,
    updatedAt: patch?.updatedAt !== undefined ? Number(patch.updatedAt) : Date.now()
  };
  try {
    localStorage.setItem(voicePrefsKey(), JSON.stringify(next));
    localStorage.setItem(speakKey(), next.speakReplies ? 'true' : 'false');
  } catch {}
  syncSpeakButtonUI();
  syncVoiceControlsUI();
  if (!silent) {
    window.dispatchEvent(new CustomEvent('diary75:extras-changed'));
    window.DIARY75Sync?.pushExtrasNow?.();
  }
  return next;
}

function unlockAudioPlayer() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      if (!sharedAudioCtx) sharedAudioCtx = new AC();
      if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => {});
    }
  } catch {}
}

function playWakeChime() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AC();
    if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => {});
    const now = sharedAudioCtx.currentTime;
    const playTone = (freq, start, dur) => {
      const osc = sharedAudioCtx.createOscillator();
      const gain = sharedAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(0.11, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
      osc.connect(gain);
      gain.connect(sharedAudioCtx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    };
    playTone(784, 0, 0.14);
    playTone(1046.5, 0.11, 0.2);
  } catch {}
}

function isSpeakEnabled() {
  return isSignedIn() && readVoicePrefs().speakReplies;
}
function syncSpeakButtonUI() {
  const btn = $f('fridaySpeakToggle');
  if (!btn) return;
  const on = isSpeakEnabled();
  btn.classList.toggle('active', on);
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  btn.textContent = on ? '🔊 Speaking' : '🔈 Speak';
}

let callModeActive = false;
let callSeconds = 0;
let callTimerId = null;
let callTranscript = [];

// Live bidirectional WebSocket voice call state (/ws/friday-live)
let liveWs = null;
let liveCallMode = false; // true when /ws/friday-live session is active or connecting
let liveMicStream = null;
let liveMicProcessor = null;
let liveMicSource = null;
let liveMicMuted = false;
let lastCallMicError = '';
let livePlayNextTime = 0;
let livePlaySources = [];
let liveUserBuf = '';
let liveBotBuf = '';
let callMediaRecorder = null;
let callMediaChunks = [];

function b64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function bytesToB64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function float32ToPcm16Resampled(float32, inRate, outRate = 16000) {
  const ratio = inRate / outRate;
  const outLen = Math.max(1, Math.floor(float32.length / ratio));
  const pcm = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const idx = Math.min(float32.length - 1, Math.floor(i * ratio));
    const s = Math.max(-1, Math.min(1, float32[idx]));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
  }
  return new Uint8Array(pcm.buffer);
}

function clearLiveAudioQueue() {
  for (const src of livePlaySources) {
    try { src.onended = null; src.stop(); } catch {}
  }
  livePlaySources = [];
  livePlayNextTime = 0;
  isFridaySpeaking = false;
}

function enqueueLivePcmChunk(b64) {
  if (!sharedAudioCtx) unlockAudioPlayer();
  if (!sharedAudioCtx) return;
  if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => {});
  const bytes = b64ToBytes(b64);
  const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  if (!int16.length) return;
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 32768;
  const buf = sharedAudioCtx.createBuffer(1, float32.length, 24000);
  buf.getChannelData(0).set(float32);
  const src = sharedAudioCtx.createBufferSource();
  src.buffer = buf;
  src.connect(sharedAudioCtx.destination);
  const startAt = Math.max(sharedAudioCtx.currentTime + 0.02, livePlayNextTime);
  livePlayNextTime = startAt + buf.duration;
  livePlaySources.push(src);
  isFridaySpeaking = true;
  if (callModeActive) updateCallState('speaking', 'FRIDAY is speaking · tap orb to interrupt');
  src.onended = () => {
    livePlaySources = livePlaySources.filter(s => s !== src);
    if (!livePlaySources.length) {
      isFridaySpeaking = false;
      if (callModeActive && liveCallMode) {
        updateCallState('listening', 'Live voice connected — speak naturally');
      }
    }
  };
  src.start(startAt);
}

function flushLiveTurn(who) {
  if (who === 'user' && liveUserBuf.trim()) {
    recordCallTurn('user', liveUserBuf.trim());
    liveUserBuf = '';
  } else if (who === 'assistant' && liveBotBuf.trim()) {
    recordCallTurn('assistant', liveBotBuf.trim());
    liveBotBuf = '';
  }
}

function stopLiveVoiceCall() {
  liveCallMode = false;
  flushLiveTurn('user');
  flushLiveTurn('assistant');
  if (liveMicProcessor) { try { liveMicProcessor.disconnect(); liveMicProcessor.onaudioprocess = null; } catch {} liveMicProcessor = null; }
  if (liveMicSource) { try { liveMicSource.disconnect(); } catch {} liveMicSource = null; }
  if (liveMicStream) { try { liveMicStream.getTracks().forEach(t => t.stop()); } catch {} liveMicStream = null; }
  if (liveWs) {
    try {
      if (liveWs.readyState === 1) liveWs.send(JSON.stringify({ type: 'stop' }));
      liveWs.onopen = null; liveWs.onmessage = null; liveWs.onerror = null; liveWs.onclose = null;
      liveWs.close();
    } catch {}
    liveWs = null;
  }
  clearLiveAudioQueue();
}

function stopCallMediaRecorder() {
  if (callMediaRecorder && callMediaRecorder.state !== 'inactive') {
    try { callMediaRecorder.stop(); } catch {}
  }
  callMediaRecorder = null;
  callMediaChunks = [];
}

async function startRecordedCallTurn() {
  if (!callModeActive || !isSignedIn()) return;
  if (callMediaRecorder && callMediaRecorder.state === 'recording') {
    try { callMediaRecorder.stop(); } catch {}
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    updateCallState('idle', 'Microphone recording is unavailable in this browser');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    callMediaChunks = [];
    const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '');
    const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    callMediaRecorder = rec;
    rec.ondataavailable = ev => { if (ev.data?.size > 0) callMediaChunks.push(ev.data); };
    rec.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      callMediaRecorder = null;
      const blob = new Blob(callMediaChunks, { type: rec.mimeType || 'audio/webm' });
      callMediaChunks = [];
      if (!callModeActive || blob.size < 450) {
        updateCallState('idle', 'Tap the orb to speak');
        return;
      }
      updateCallState('thinking', 'Transcribing…');
      try {
        const b64 = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onloadend = () => resolve(String(r.result || '').split(',')[1] || '');
          r.onerror = () => reject(new Error('Could not read audio'));
          r.readAsDataURL(blob);
        });
        const doTr = async (refresh) => {
          const token = await window.DIARY75.getIdToken(refresh);
          return fetch('/api/friday/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ audioBase64: b64, mimeType: blob.type || 'audio/webm' })
          });
        };
        let resp = await doTr(false);
        if (resp.status === 401) resp = await doTr(true);
        const tr = await resp.json().catch(() => ({}));
        if (!resp.ok || !tr.transcript) throw new Error(tr.error || 'Could not catch those words.');
        updateCallCaptions('user', tr.transcript);
        submitVoicePromptToFriday(tr.transcript);
      } catch (err) {
        updateCallState('idle', err.message || 'Tap the orb to try again');
      }
    };
    rec.start();
    updateCallState('listening', 'Recording — tap the orb when finished');
  } catch (err) {
    updateCallState('idle', err?.name === 'NotAllowedError' ? 'Allow microphone access to call FRIDAY' : 'Tap the orb to speak');
  }
}

function syncCallMuteUI() {
  const btn = $f('fridayCallMuteBtn');
  if (!btn) return;
  btn.classList.toggle('is-muted', liveMicMuted);
  btn.setAttribute('aria-pressed', liveMicMuted ? 'true' : 'false');
  btn.textContent = liveMicMuted ? '🔇 Muted' : '🎙️ Mic on';
}

async function startLiveVoiceCall(allowTokenRetry = true) {
  if (!callModeActive || !isSignedIn()) return false;
  lastCallMicError = '';
  if (!builtInAiReady || navigator.onLine === false || typeof WebSocket === 'undefined' || !navigator.mediaDevices?.getUserMedia || !window.DIARY75?.getIdToken) {
    return false;
  }
  unlockAudioPlayer();
  if (!sharedAudioCtx) return false;
  if (sharedAudioCtx.state === 'suspended') {
    try { await sharedAudioCtx.resume(); } catch {}
  }
  updateCallState('thinking', 'Connecting live voice…');
  let micStream;
  try {
    micStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    });
  } catch (err) {
    const inFrame = (() => { try { return window.self !== window.top; } catch { return true; } })();
    lastCallMicError = err?.name === 'NotAllowedError'
      ? (inFrame ? 'Microphone blocked inside preview — type below or open DIARY75 in Chrome/Edge' : 'Allow microphone permission to speak, or type below')
      : 'Microphone unavailable — type below or check device mic';
    return false;
  }
  if (!callModeActive) {
    micStream.getTracks().forEach(t => t.stop());
    return false;
  }
  liveMicStream = micStream;
  liveCallMode = true;
  liveUserBuf = '';
  liveBotBuf = '';

  const token = await window.DIARY75.getIdToken(!allowTokenRetry).catch(() => '');
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${proto}//${location.host}/ws/friday-live?token=${encodeURIComponent(token)}`;

  const ok = await new Promise((resolve) => {
    let settled = false;
    let readyReceived = false;
    const finishInit = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const ws = new WebSocket(wsUrl);
    liveWs = ws;
    const timeout = setTimeout(() => {
      if (!readyReceived) {
        stopLiveVoiceCall();
        finishInit(false);
      }
    }, 9000);

    ws.onopen = async () => {
      if (!callModeActive) { clearTimeout(timeout); stopLiveVoiceCall(); finishInit(false); return; }
      const data = window.DIARY75.getData();
      const tKey = localToday();
      const planner = buildCompactPlanner(data, tKey, false);
      let calendarContext = [];
      try {
        if (window.DIARY75Integrations?.hasGoogleToken?.()) {
          calendarContext = (await Promise.race([
            window.DIARY75Integrations.fetchCalendarEvents(7),
            new Promise(r => setTimeout(() => r([]), 1500))
          ])) || [];
        }
      } catch {}
      if (!callModeActive || ws.readyState !== 1) return;
      ws.send(JSON.stringify({
        type: 'init',
        today: tKey,
        decisionMode: readDecisionMode(),
        planner,
        memory: readMemory(),
        calendarContext
      }));
    };

    ws.onmessage = (ev) => {
      if (!callModeActive) return;
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.type === 'ready') {
        readyReceived = true;
        clearTimeout(timeout);
        try {
          if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => {});
          liveMicSource = sharedAudioCtx.createMediaStreamSource(micStream);
          liveMicProcessor = sharedAudioCtx.createScriptProcessor(4096, 1, 1);
          const muteGain = sharedAudioCtx.createGain();
          muteGain.gain.value = 0;
          liveMicProcessor.onaudioprocess = (audioEv) => {
            if (!liveCallMode || liveMicMuted || !liveWs || liveWs.readyState !== 1) return;
            const input = audioEv.inputBuffer.getChannelData(0);
            const pcmBytes = float32ToPcm16Resampled(input, sharedAudioCtx.sampleRate, 16000);
            liveWs.send(JSON.stringify({ type: 'audio', data: bytesToB64(pcmBytes) }));
          };
          liveMicSource.connect(liveMicProcessor);
          liveMicProcessor.connect(muteGain);
          muteGain.connect(sharedAudioCtx.destination);
          updateCallState(liveMicMuted ? 'idle' : 'listening', liveMicMuted ? 'Mic muted · tap Mic on or type below' : 'Live voice connected — speak naturally');
          finishInit(true);
        } catch {
          stopLiveVoiceCall();
          finishInit(false);
        }
        return;
      }
      if (msg.type === 'input_transcript' && msg.text) {
        flushLiveTurn('assistant');
        liveUserBuf += (liveUserBuf ? ' ' : '') + msg.text.trim();
        updateCallCaptions('user', liveUserBuf);
      } else if (msg.type === 'output_transcript' && msg.text) {
        flushLiveTurn('user');
        liveBotBuf += (liveBotBuf ? ' ' : '') + msg.text.trim();
        updateCallCaptions('assistant', liveBotBuf);
      } else if (msg.type === 'audio' && msg.data) {
        enqueueLivePcmChunk(msg.data);
      } else if (msg.type === 'interrupted') {
        clearLiveAudioQueue();
        flushLiveTurn('assistant');
        updateCallState(liveMicMuted ? 'idle' : 'listening', liveMicMuted ? 'Mic muted · tap Mic on' : 'Live voice connected — speak naturally');
      } else if (msg.type === 'proposed_actions' && Array.isArray(msg.actions)) {
        const valid = [];
        for (const a of msg.actions) {
          try { valid.push(window.DIARY75FridayActions.validatePlannerAction(a)); } catch {}
        }
        if (valid.length) {
          pending = [...(pending || []), ...valid];
          renderProposal(pending);
        }
      } else if (msg.type === 'memory_updates' && Array.isArray(msg.memoryUpdates)) {
        applyMemoryUpdates(msg.memoryUpdates);
      } else if (msg.type === 'error') {
        if (!readyReceived) {
          clearTimeout(timeout);
          stopLiveVoiceCall();
          finishInit(false);
        } else {
          updateCallState('idle', msg.error || 'Live voice link hiccuped');
        }
      } else if (msg.type === 'closed') {
        if (!readyReceived) {
          clearTimeout(timeout);
          stopLiveVoiceCall();
          finishInit(false);
        }
      }
    };

    ws.onerror = () => {
      if (!readyReceived) {
        clearTimeout(timeout);
        stopLiveVoiceCall();
        finishInit(false);
      }
    };
    ws.onclose = () => {
      clearTimeout(timeout);
      if (!readyReceived) {
        stopLiveVoiceCall();
        finishInit(false);
      } else if (callModeActive && liveCallMode) {
        stopLiveVoiceCall();
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SR) {
          talkLoopActive = true;
          startTalkTurn();
        } else {
          updateCallState('idle', 'Live link ended — tap the orb to talk');
        }
      }
    };
  });
  if (!ok && allowTokenRetry && callModeActive && !lastCallMicError) {
    return startLiveVoiceCall(false);
  }
  return ok;
}

function recordCallTurn(role, text) {
  if (!callModeActive) return;
  const clean = String(text || '').replace(/\n*_Memory synced:[\s\S]*$/i, '').replace(/\n*_Auto-logged:[\s\S]*$/i, '').trim();
  if (!clean) return;
  callTranscript.push({ role: role === 'user' ? 'user' : 'assistant', text: clean.slice(0, 4000), time: nowTime() });
}

function formatCallTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function updateCallState(state, statusText) {
  const orb = $f('fridayCallOrb');
  const st = $f('fridayCallStatus');
  const talkBtn = $f('fridayCallTalkBtn');
  if (orb) {
    orb.classList.remove('is-listening', 'is-thinking', 'is-speaking');
    if (state === 'listening' || state === 'thinking' || state === 'speaking') orb.classList.add(`is-${state}`);
  }
  if (st && statusText) st.textContent = statusText;
  if (talkBtn) {
    if (state === 'speaking') talkBtn.textContent = '◉ Interrupt';
    else if (state === 'thinking') talkBtn.textContent = 'Thinking…';
    else if (state === 'listening') talkBtn.textContent = callMediaRecorder ? '■ Send audio' : (liveCallMode ? '◉ Live' : 'Listening…');
    else talkBtn.textContent = '◉ Speak';
  }
  syncCallMuteUI();
}

function updateCallCaptions(who, text) {
  const clean = String(text || '').replace(/\n*_Memory synced:[\s\S]*$/i, '').replace(/\n*_Auto-logged:[\s\S]*$/i, '').replace(/[*_`#>]/g, '').trim();
  if (who === 'user') {
    const el = $f('fridayCallUserCap');
    if (el) el.textContent = clean;
  } else if (who === 'assistant') {
    const el = $f('fridayCallBotCap');
    if (el) el.textContent = clean || ' ';
  }
}

async function openCallMode() {
  if (!isSignedIn()) {
    if (typeof window.toast === 'function') window.toast('Sign in first to call FRIDAY.');
    if (typeof window.go === 'function') window.go('friday');
    $f('fridayLockGoogleBtn')?.focus?.();
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const overlay = $f('fridayCallOverlay');
  if (!overlay) return;
  unlockAudioPlayer();
  pauseWakeRecognition();
  callModeActive = true;
  liveMicMuted = false;
  lastCallMicError = '';
  callSeconds = 0;
  callTranscript = [];
  const timerEl = $f('fridayCallTimer');
  if (timerEl) timerEl.textContent = '00:00';
  if (callTimerId) clearInterval(callTimerId);
  callTimerId = setInterval(() => {
    callSeconds++;
    const t = $f('fridayCallTimer');
    if (t) t.textContent = formatCallTime(callSeconds);
  }, 1000);
  overlay.hidden = false;
  document.body.classList.add('call-mode-open');
  updateCallCaptions('user', '');
  updateCallCaptions('assistant', "Hey darling, I'm right here — talk to me.");
  syncCallMuteUI();
  $f('fridayCallOrb')?.focus?.();
  playWakeChime();

  await builtInAiProbe;
  const liveStarted = await startLiveVoiceCall();
  if (!callModeActive) return;
  if (liveStarted) {
    syncVoiceControlsUI();
    return;
  }
  if (lastCallMicError) {
    syncVoiceControlsUI();
    updateCallState('idle', lastCallMicError);
    return;
  }
  if (SR) {
    talkLoopActive = true;
    syncVoiceControlsUI();
    updateCallState('listening', 'Listening — speak naturally');
    startTalkTurn();
  } else if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
    syncVoiceControlsUI();
    updateCallState('idle', 'Tap the orb to record a voice message');
  } else {
    syncVoiceControlsUI();
    updateCallState('idle', 'Voice input unavailable here — type below to talk');
  }
}

function closeCallMode() {
  stopLiveVoiceCall();
  stopCallMediaRecorder();
  const savedTurns = callTranscript.slice();
  callTranscript = [];
  callModeActive = false;
  if (callTimerId) { clearInterval(callTimerId); callTimerId = null; }
  const overlay = $f('fridayCallOverlay');
  if (overlay) overlay.hidden = true;
  document.body.classList.remove('call-mode-open');
  talkLoopActive = false;
  if (talkRecognition) {
    try { talkRecognition.onend = null; talkRecognition.onerror = null; talkRecognition.abort(); } catch {}
    talkRecognition = null;
  }
  stopFridayVoice();
  if (savedTurns.length && isSignedIn()) {
    const stamp = new Date().toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const id = `call_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const threads = readThreads();
    saveThreads([{ id, title: `Voice call · ${stamp}`, updatedAt: Date.now(), messages: savedTurns }, ...threads].slice(0, 25));
    renderThreadsBar();
    window.DIARY75Sync?.pushExtrasNow?.();
    if (typeof window.toast === 'function') window.toast('Voice call saved to your chat history. ♡');
  }
  liveMicMuted = false;
  syncCallMuteUI();
  syncVoiceControlsUI();
  updateCallState('idle', 'Tap the orb or speak naturally');
  if (isSignedIn() && readVoicePrefs().wakeWordEnabled && wakeRuntimeArmed) startWakeRecognition();
}

function canSupportAudioWake() {
  return Boolean(
    typeof window !== 'undefined' &&
    ((window.SpeechRecognition || window.webkitSpeechRecognition) ||
     (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'))
  );
}

function syncVoiceControlsUI() {
  const prefs = readVoicePrefs();
  const signedIn = isSignedIn();
  const wakeBtn = $f('fridayWakeToggle');
  const armBtn = $f('fridayWakeArmBtn');
  const wakeStatus = $f('fridayWakeStatus');
  const fab = $f('fridayFab');
  const hasWake = canSupportAudioWake();

  if (wakeBtn) {
    const active = signedIn && prefs.wakeWordEnabled && wakeRuntimeArmed;
    wakeBtn.classList.toggle('is-armed', active);
    wakeBtn.setAttribute('aria-pressed', prefs.wakeWordEnabled ? 'true' : 'false');
    wakeBtn.textContent = active ? '🎙️ Listening: "Hey FRIDAY"' : prefs.wakeWordEnabled ? '🎙️ Hey FRIDAY (On)' : '🎙️ Hey FRIDAY';
  }
  if (armBtn) {
    armBtn.hidden = !(signedIn && prefs.wakeWordEnabled && !wakeRuntimeArmed && hasWake);
  }
  if (fab) {
    fab.classList.toggle('is-wake-listening', signedIn && (wakeRuntimeArmed || talkLoopActive || liveCallMode));
  }
  if (wakeStatus) {
    if (!hasWake) {
      wakeStatus.hidden = false;
      wakeStatus.textContent = 'Voice wake requires Chrome/Edge/Safari';
    } else if (talkLoopActive || liveCallMode) {
      wakeStatus.hidden = false;
      wakeStatus.textContent = isFridaySpeaking ? 'Speaking…' : 'Listening…';
    } else if (prefs.wakeWordEnabled && wakeRuntimeArmed) {
      wakeStatus.hidden = false;
      wakeStatus.textContent = wakeFallbackActive
        ? 'Smart audio wake armed · say “Hey FRIDAY”'
        : 'Armed · say “Hey FRIDAY”';
    } else if (prefs.wakeWordEnabled) {
      wakeStatus.hidden = false;
      wakeStatus.textContent = 'Tap “Tap to arm mic” on this device';
    } else {
      wakeStatus.hidden = true;
      wakeStatus.textContent = '';
    }
  }
  if (callModeActive && !liveCallMode && !callMediaRecorder) {
    if (isFridaySpeaking) updateCallState('speaking', 'FRIDAY is speaking · tap orb to interrupt');
    else if (isSending) updateCallState('thinking', 'Thinking…');
    else if (talkLoopActive) updateCallState('listening', 'Listening — speak naturally');
    else updateCallState('idle', lastCallMicError || 'Tap the orb to speak');
  }
  ['fridayVoiceLoopBtn', 'fridayQuickTalkBtn'].forEach(id => {
    const b = $f(id);
    if (!b) return;
    b.classList.toggle('is-talking', signedIn && talkLoopActive);
    b.setAttribute('aria-pressed', talkLoopActive ? 'true' : 'false');
    b.textContent = talkLoopActive ? '■ Stop' : '💬 Talk';
  });
}

function stopFridayVoice() {
  stopBargeInMonitor();
  ttsSentenceQueueId += 1;
  if (activeSpeakAbort) { try { activeSpeakAbort.abort(); } catch {} activeSpeakAbort = null; }
  if (activeAudioSource) {
    try { activeAudioSource.onended = null; activeAudioSource.stop(); } catch {}
    activeAudioSource = null;
  }
  clearLiveAudioQueue();
  if (fridayAudio) {
    try { fridayAudio.pause(); fridayAudio.currentTime = 0; } catch {}
  }
  try { window.speechSynthesis?.cancel?.(); } catch {}
  isFridaySpeaking = false;
}

function pauseWakeRecognition() {
  if (wakeRestartTimer) { clearTimeout(wakeRestartTimer); wakeRestartTimer = null; }
  if (wakeRecognition) {
    try { wakeRecognition.onend = null; wakeRecognition.onerror = null; wakeRecognition.abort(); } catch {}
    wakeRecognition = null;
  }
  stopAudioClipWakeListener();
}

let ttsSentenceQueueId = 0;
let bargeInStream = null;
let bargeInTimer = null;
let bargeInActive = false;

function stopBargeInMonitor() {
  bargeInActive = false;
  if (bargeInTimer) { clearInterval(bargeInTimer); bargeInTimer = null; }
  if (bargeInStream) {
    try { bargeInStream.getTracks().forEach(t => t.stop()); } catch {}
    bargeInStream = null;
  }
}

async function startBargeInMonitor() {
  if (bargeInActive || liveCallMode || !isFridaySpeaking || (!talkLoopActive && !callModeActive) || document.hidden) return;
  if (!navigator.mediaDevices?.getUserMedia) return;
  unlockAudioPlayer();
  if (!sharedAudioCtx) return;
  bargeInActive = true;
  try {
    if (sharedAudioCtx.state === 'suspended') await sharedAudioCtx.resume();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    });
    if (!bargeInActive || !isFridaySpeaking || liveCallMode) {
      stream.getTracks().forEach(t => t.stop());
      return;
    }
    bargeInStream = stream;
    const src = sharedAudioCtx.createMediaStreamSource(stream);
    const analyser = sharedAudioCtx.createAnalyser();
    analyser.fftSize = 1024;
    src.connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const armedAt = Date.now() + 420;
    let hotFrames = 0;
    bargeInTimer = setInterval(() => {
      if (!bargeInActive || !isFridaySpeaking) { stopBargeInMonitor(); return; }
      if (Date.now() < armedAt) return;
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (let i = 0; i < samples.length; i++) {
        const v = (samples[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / samples.length);
      if (rms > 0.068) {
        hotFrames += 1;
        if (hotFrames >= 2) {
          stopFridayVoice();
          syncVoiceControlsUI();
          if (callModeActive) updateCallState('listening', 'Listening — interrupted cleanly');
          const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
          if (SR) {
            talkLoopActive = true;
            syncVoiceControlsUI();
            startTalkTurn();
          } else if (callModeActive && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
            startRecordedCallTurn();
          }
        }
      } else {
        hotFrames = 0;
      }
    }, 120);
  } catch {
    stopBargeInMonitor();
  }
}

function stopAllVoiceEngines() {
  stopLiveVoiceCall();
  stopCallMediaRecorder();
  stopBargeInMonitor();
  if (callModeActive) {
    callModeActive = false;
    callTranscript = [];
    if (callTimerId) { clearInterval(callTimerId); callTimerId = null; }
    const overlay = $f('fridayCallOverlay');
    if (overlay) overlay.hidden = true;
    document.body.classList.remove('call-mode-open');
  }
  talkLoopActive = false;
  wakeRuntimeArmed = false;
  pauseWakeRecognition();
  if (talkRecognition) {
    try { talkRecognition.onend = null; talkRecognition.onerror = null; talkRecognition.abort(); } catch {}
    talkRecognition = null;
  }
  stopFridayVoice();
}

function cleanSpeechText(raw) {
  return String(raw || '')
    .replace(/\n*_Memory synced:[\s\S]*$/i, '')
    .replace(/\n*_Auto-logged:[\s\S]*$/i, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`#>♡♥✿✧🎀🦢🐱🏎️🌷🌺🌸💻🌙💖🍒⭐☕🧸🦋🍓🩰💌🫧🎵🫶📞🎙️🔊🔈💬◉⊕⌁▦🧹]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 950);
}

function resumeListeningAfterSpeech() {
  stopBargeInMonitor();
  isFridaySpeaking = false;
  syncVoiceControlsUI();
  if (!isSignedIn()) return;
  if (talkLoopActive && !liveCallMode) {
    setTimeout(() => { if (talkLoopActive && !isFridaySpeaking && !isSending) startTalkTurn(); }, 280);
  } else if (readVoicePrefs().wakeWordEnabled && wakeRuntimeArmed && !callModeActive) {
    setTimeout(() => { if (readVoicePrefs().wakeWordEnabled && wakeRuntimeArmed && !isFridaySpeaking && !talkLoopActive && !callModeActive) startWakeRecognition(); }, 350);
  }
}

async function streamSpeakSegment(segmentText, signal, mode = readDecisionMode()) {
  const clean = cleanSpeechText(segmentText);
  if (!clean || signal?.aborted || !builtInAiReady || navigator.onLine === false || !window.DIARY75?.getIdToken) return false;
  unlockAudioPlayer();
  if (!sharedAudioCtx) return false;
  if (sharedAudioCtx.state === 'suspended') {
    try { await sharedAudioCtx.resume(); } catch {}
  }

  const doStreamReq = async (forceRefresh) => {
    const token = await window.DIARY75.getIdToken(forceRefresh);
    return fetch('/api/friday/speak-stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ text: clean, decisionMode: mode }),
      signal
    });
  };
  let resp = await doStreamReq(false);
  if (resp.status === 401) resp = await doStreamReq(true);
  if (!resp.ok || !resp.body) return false;

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  let gotAudio = false;
  while (true) {
    if (signal?.aborted) { try { await reader.cancel(); } catch {} break; }
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop() || '';
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith('data:')) continue;
      const raw = t.slice(5).trim();
      if (!raw || raw === '{}') continue;
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.data) {
          gotAudio = true;
          enqueueLivePcmChunk(parsed.data);
        }
      } catch {}
    }
  }
  return gotAudio;
}

function createSentenceTtsStreamer() {
  const qId = ++ttsSentenceQueueId;
  let spokenLength = 0;
  let started = false;
  let finished = false;
  let anyAudioPlayed = false;
  const queue = [];
  let running = false;
  const controller = new AbortController();

  const waitUntilAudioIdle = () => new Promise((resolve) => {
    const check = () => {
      if (ttsSentenceQueueId !== qId || controller.signal.aborted || !livePlaySources.length) {
        resolve();
        return;
      }
      setTimeout(check, 90);
    };
    check();
  });

  const pump = async () => {
    if (running) return;
    running = true;
    try {
      while ((queue.length || !finished) && ttsSentenceQueueId === qId && !controller.signal.aborted) {
        if (!queue.length) {
          await new Promise(r => setTimeout(r, 60));
          continue;
        }
        const nextSeg = queue.shift();
        if (!nextSeg) continue;
        if (!started) {
          started = true;
          stopFridayVoice();
          ttsSentenceQueueId = qId;
          pauseWakeRecognition();
          isFridaySpeaking = true;
          syncVoiceControlsUI();
          if (talkLoopActive || callModeActive) startBargeInMonitor();
        }
        const ok = await streamSpeakSegment(nextSeg, controller.signal).catch(() => false);
        if (ok) anyAudioPlayed = true;
      }
      if (started && ttsSentenceQueueId === qId && !controller.signal.aborted) {
        await waitUntilAudioIdle();
        if (ttsSentenceQueueId === qId && isFridaySpeaking) resumeListeningAfterSpeech();
      }
    } finally {
      running = false;
    }
  };

  return {
    get didStreamAudio() { return anyAudioPlayed; },
    pushDelta(fullMarkdown) {
      if (ttsSentenceQueueId !== qId || controller.signal.aborted) return;
      const clean = cleanSpeechText(fullMarkdown);
      if (clean.length <= spokenLength) return;
      const unseen = clean.slice(spokenLength);
      const match = unseen.match(/^([\s\S]{14,}?[.!?؟]+)(?:\s+|$)/);
      if (match) {
        const sentence = match[1].trim();
        spokenLength += match[0].length;
        if (sentence) {
          queue.push(sentence);
          pump();
        }
      }
    },
    finish(fullReply) {
      if (ttsSentenceQueueId !== qId || controller.signal.aborted) { finished = true; return false; }
      const clean = cleanSpeechText(fullReply);
      const tail = clean.slice(spokenLength).trim();
      spokenLength = clean.length;
      if (tail) queue.push(tail);
      finished = true;
      if (queue.length || started) {
        pump();
        return true;
      }
      return false;
    },
    abort() {
      finished = true;
      queue.length = 0;
      if (ttsSentenceQueueId === qId) ttsSentenceQueueId += 1;
      try { controller.abort(); } catch {}
    }
  };
}

async function speakFridayReply(text, forceSpeak = false, triggerBtn = null) {
  if (!isSignedIn()) return;
  if (!forceSpeak && !isSpeakEnabled() && !talkLoopActive) return;
  const clean = cleanSpeechText(text);
  if (!clean) { resumeListeningAfterSpeech(); return; }

  stopFridayVoice();
  pauseWakeRecognition();
  const qId = ++ttsSentenceQueueId;
  isFridaySpeaking = true;
  syncVoiceControlsUI();
  if (talkLoopActive || callModeActive) startBargeInMonitor();

  const origLabel = triggerBtn?.textContent;
  if (triggerBtn) { triggerBtn.disabled = true; triggerBtn.textContent = '🔊…'; }

  const finish = () => {
    if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = origLabel || '▶ Listen'; }
    if (ttsSentenceQueueId === qId) resumeListeningAfterSpeech();
  };

  await builtInAiProbe;
  if (builtInAiReady && navigator.onLine !== false && window.DIARY75?.getIdToken) {
    let timedOut = false;
    const speakTimer = setTimeout(() => {
      timedOut = true;
      try { activeSpeakAbort?.abort(); } catch {}
    }, 12000);
    try {
      activeSpeakAbort = new AbortController();
      // Prefer real-time streaming PCM TTS first so speech starts almost immediately
      const streamed = await streamSpeakSegment(clean, activeSpeakAbort.signal).catch(() => false);
      if (streamed && ttsSentenceQueueId === qId && isFridaySpeaking) {
        const waitQueue = () => {
          if (ttsSentenceQueueId !== qId || !isFridaySpeaking || !livePlaySources.length) {
            finish();
            return;
          }
          setTimeout(waitQueue, 90);
        };
        clearTimeout(speakTimer);
        waitQueue();
        return;
      }

      const doFetch = async (forceRefresh) => {
        const token = await window.DIARY75.getIdToken(forceRefresh);
        return fetch('/api/friday/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ text: clean, decisionMode: readDecisionMode() }),
          signal: activeSpeakAbort.signal
        });
      };
      let resp = await doFetch(false);
      if (resp.status === 401) resp = await doFetch(true);
      if (resp.ok) {
        const data = await resp.json();
        if (data?.audioBase64) {
          if (sharedAudioCtx) {
            try {
              if (sharedAudioCtx.state === 'suspended') await sharedAudioCtx.resume();
              const bytes = b64ToBytes(data.audioBase64);
              const decodedBuf = await sharedAudioCtx.decodeAudioData(bytes.buffer.slice(0));
              if (!isFridaySpeaking || ttsSentenceQueueId !== qId) return;
              const src = sharedAudioCtx.createBufferSource();
              src.buffer = decodedBuf;
              src.connect(sharedAudioCtx.destination);
              activeAudioSource = src;
              src.onended = () => {
                if (activeAudioSource === src) activeAudioSource = null;
                finish();
              };
              src.start(0);
              return;
            } catch {}
          }
          if (fridayAudio) {
            fridayAudio.src = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
            fridayAudio.onended = finish;
            fridayAudio.onerror = () => speakBrowserFallback(clean, finish);
            await fridayAudio.play();
            return;
          }
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError' && !timedOut) {
        stopBargeInMonitor();
        if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = origLabel || '▶ Listen'; }
        isFridaySpeaking = false;
        syncVoiceControlsUI();
        return;
      }
    } finally {
      clearTimeout(speakTimer);
      activeSpeakAbort = null;
    }
  }
  speakBrowserFallback(clean, finish);
}

function speakBrowserFallback(clean, onDone) {
  if (typeof window.speechSynthesis === 'undefined') { onDone?.(); return; }
  try {
    window.speechSynthesis.cancel();
    const voices = window.speechSynthesis.getVoices() || [];
    const hasArabic = /[\u0600-\u06FF]/.test(clean);
    const malePattern = /\b(daniel|david|george|oliver|arthur|thomas|mark|james|alex|fred|paul|richard|ryan|guy|male|man)\b/i;
    const femalePattern = /\b(libby|sonia|serena|hazel|kate|emma|martha|amy|female|woman|girl|samantha|victoria|karen|moira|aria|zira|fiona|catherine|hoda|salma|laila|zeina|mageda)\b/i;
    let pick = null;
    if (hasArabic) {
      pick = voices.find(v => v.lang.startsWith('ar') && femalePattern.test(v.name) && !malePattern.test(v.name)) ||
             voices.find(v => v.lang.startsWith('ar') && !malePattern.test(v.name)) ||
             voices.find(v => v.lang.startsWith('ar'));
    } else {
      pick = voices.find(v => /en[-_]gb/i.test(v.lang) && femalePattern.test(v.name) && !malePattern.test(v.name)) ||
             voices.find(v => /en[-_]gb/i.test(v.lang) && !malePattern.test(v.name)) ||
             voices.find(v => v.lang.startsWith('en') && femalePattern.test(v.name) && !malePattern.test(v.name)) ||
             voices.find(v => v.lang.startsWith('en') && !malePattern.test(v.name));
    }
    const u = new SpeechSynthesisUtterance(clean);
    if (pick) u.voice = pick;
    u.lang = hasArabic ? 'ar-EG' : 'en-GB';
    u.rate = 0.99;
    u.pitch = 1.0;
    u.onend = () => onDone?.();
    u.onerror = () => onDone?.();
    window.speechSynthesis.speak(u);
  } catch {
    onDone?.();
  }
}

function parseWakeTranscript(rawText) {
  const t = String(rawText || '').trim();
  if (!t) return null;
  const m1 = t.match(/(?:^|\b)(?:hey|hi|ok(?:ay)?|yo|hello|a)\s+(?:friday|frieda|frida|freddy|fridy)(?:\s*,?\s*(?:please\s+)?wake\s+up)?\b[,\s:.!?-]*(.*)$/i);
  if (m1) return { remainder: (m1[1] || '').trim() };
  const m2 = t.match(/(?:^|\b)(?:friday\s*,?\s*wake\s+up|wake\s+up\s*,?\s*friday|friday\s+please)\b[,\s:.!?-]*(.*)$/i);
  if (m2) return { remainder: (m2[1] || '').trim() };
  const m3 = t.match(/(?:^|[\s,])(?:يا|هاي|اهلا|أهلا)?\s*(?:فرايدي|فرايداي)[,\s:،.!؟-]*(.*)$/);
  if (m3) return { remainder: (m3[1] || '').trim() };
  return null;
}

function ensureFridayVisibleForVoice() {
  const fridayPage = $f('page-friday');
  const onFullPage = fridayPage && fridayPage.classList.contains('active');
  if (!onFullPage && typeof window.toggleFridayDrawer === 'function') {
    window.toggleFridayDrawer(true);
  }
}

function isStopVoicePhrase(text) {
  return /\b(stop listening|go to sleep|bye friday|goodbye friday|stop talking|that'?s all friday)\b/i.test(String(text || '').trim());
}

function submitVoicePromptToFriday(spokenText) {
  const text = String(spokenText || '').trim();
  if (!text) return;
  if (isStopVoicePhrase(text)) {
    talkLoopActive = false;
    syncVoiceControlsUI();
    speakFridayReply("Okay, resting until you say Hey FRIDAY!", true);
    return;
  }
  const full = $f('fridayPrompt');
  const form = $f('fridayForm');
  if (full && form) {
    nextVoiceTurnFlag = true;
    full.value = text;
    form.requestSubmit();
  }
}

function startTalkTurn() {
  if (!isSignedIn() || !talkLoopActive || isFridaySpeaking || isSending || liveCallMode) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    talkLoopActive = false;
    syncVoiceControlsUI();
    if (callModeActive && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      startRecordedCallTurn();
      return;
    }
    if (typeof window.toast === 'function') window.toast('Speech recognition is not supported in this browser.');
    return;
  }
  pauseWakeRecognition();
  if (talkRecognition) {
    try { talkRecognition.onend = null; talkRecognition.abort(); } catch {}
    talkRecognition = null;
  }
  const rec = new SR();
  talkRecognition = rec;
  rec.lang = navigator.language || 'en-US';
  rec.interimResults = true;
  rec.continuous = false;
  let captured = '';
  let sent = false;
  let fatalError = '';

  rec.onresult = ev => {
    let txt = '';
    for (let i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript + ' ';
    captured = txt.trim();
    const q = $f('fridayQuickPrompt'), f = $f('fridayPrompt');
    if (q) q.value = captured;
    if (f) f.value = captured;
    if (callModeActive) updateCallCaptions('user', captured);
    if (ev.results[ev.results.length - 1]?.isFinal && captured && !sent) {
      sent = true;
      try { rec.stop(); } catch {}
      if (q) q.value = '';
      submitVoicePromptToFriday(captured);
    }
  };
  rec.onerror = ev => {
    talkRecognition = null;
    const code = ev?.error || '';
    if (code === 'not-allowed' || code === 'service-not-allowed') {
      fatalError = 'Allow microphone access to talk with FRIDAY.';
      talkLoopActive = false;
      syncVoiceControlsUI();
      if (callModeActive) updateCallState('idle', fatalError);
      else if (typeof window.toast === 'function') window.toast(fatalError);
    } else if (code === 'audio-capture' || code === 'network' || code === 'not-supported') {
      talkLoopActive = false;
      syncVoiceControlsUI();
      if (callModeActive && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
        updateCallState('idle', 'Recording audio mode — tap the orb to speak');
        startRecordedCallTurn();
        return;
      }
      fatalError = code === 'network'
        ? 'Browser speech recognition blocked — tap ◉ next to Send to record instead'
        : 'Microphone was busy or unavailable';
      if (callModeActive) updateCallState('idle', fatalError);
      else if (typeof window.toast === 'function') window.toast(fatalError);
    }
  };
  rec.onend = () => {
    talkRecognition = null;
    if (!sent && captured && talkLoopActive) {
      sent = true;
      const q = $f('fridayQuickPrompt');
      if (q) q.value = '';
      submitVoicePromptToFriday(captured);
      return;
    }
    if (!sent && !fatalError && talkLoopActive && !isFridaySpeaking && !isSending) {
      setTimeout(() => { if (talkLoopActive && !isFridaySpeaking && !isSending) startTalkTurn(); }, 450);
    } else if (!talkLoopActive && !callModeActive && readVoicePrefs().wakeWordEnabled && wakeRuntimeArmed) {
      startWakeRecognition();
    }
  };
  try {
    syncVoiceControlsUI();
    rec.start();
  } catch {
    talkRecognition = null;
    talkLoopActive = false;
    syncVoiceControlsUI();
    if (callModeActive && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      startRecordedCallTurn();
    }
  }
}

let wakeRetryDelay = 450;
let wakeRestartTimer = null;
let wakeFallbackActive = false;
let wakeNetErrors = 0;
let wakeAudioStream = null;
let wakeAudioTimer = null;
let wakeClipRecorder = null;
let wakeClipBusy = false;

function stopAudioClipWakeListener() {
  wakeFallbackActive = false;
  if (wakeAudioTimer) { clearInterval(wakeAudioTimer); wakeAudioTimer = null; }
  if (wakeClipRecorder && wakeClipRecorder.state !== 'inactive') {
    try { wakeClipRecorder.onstop = null; wakeClipRecorder.stop(); } catch {}
  }
  wakeClipRecorder = null;
  wakeClipBusy = false;
  if (wakeAudioStream) {
    try { wakeAudioStream.getTracks().forEach(t => t.stop()); } catch {}
    wakeAudioStream = null;
  }
}

function triggerWakeWordHit(hit) {
  playWakeChime();
  ensureFridayVisibleForVoice();
  if (hit.remainder && hit.remainder.length > 2 && !/^(wake up|please)$/i.test(hit.remainder)) {
    talkLoopActive = true;
    syncVoiceControlsUI();
    submitVoicePromptToFriday(hit.remainder);
  } else {
    talkLoopActive = true;
    syncVoiceControlsUI();
    speakFridayReply("Hey, I'm up! Talk to me—what's going on?", true);
  }
}

async function startAudioClipWakeListener() {
  if (!isSignedIn() || !readVoicePrefs().wakeWordEnabled || !wakeRuntimeArmed || isFridaySpeaking || talkLoopActive || callModeActive || document.hidden) return;
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return;
  stopAudioClipWakeListener();
  unlockAudioPlayer();
  if (!sharedAudioCtx) return;
  try {
    if (sharedAudioCtx.state === 'suspended') await sharedAudioCtx.resume();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    if (!wakeRuntimeArmed || !readVoicePrefs().wakeWordEnabled || talkLoopActive || callModeActive || document.hidden) {
      stream.getTracks().forEach(t => t.stop());
      return;
    }
    wakeAudioStream = stream;
    wakeFallbackActive = true;
    syncVoiceControlsUI();

    const source = sharedAudioCtx.createMediaStreamSource(stream);
    const analyser = sharedAudioCtx.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '');

    wakeAudioTimer = setInterval(() => {
      if (!wakeRuntimeArmed || wakeClipBusy || isFridaySpeaking || talkLoopActive || callModeActive || document.hidden) return;
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (let i = 0; i < samples.length; i++) {
        const v = (samples[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / samples.length);
      if (rms < 0.035) return;

      wakeClipBusy = true;
      const chunks = [];
      try {
        const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
        wakeClipRecorder = rec;
        rec.ondataavailable = ev => { if (ev.data?.size > 0) chunks.push(ev.data); };
        rec.onstop = async () => {
          wakeClipRecorder = null;
          try {
            const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
            if (blob.size < 900 || !wakeRuntimeArmed || talkLoopActive || callModeActive) return;
            await builtInAiProbe;
            if (!builtInAiReady || !window.DIARY75?.getIdToken) return;
            const b64 = await new Promise((resolve) => {
              const r = new FileReader();
              r.onloadend = () => resolve(String(r.result || '').split(',')[1] || '');
              r.onerror = () => resolve('');
              r.readAsDataURL(blob);
            });
            if (!b64) return;
            const token = await window.DIARY75.getIdToken(false).catch(() => '');
            if (!token) return;
            const resp = await fetch('/api/friday/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify({ audioBase64: b64, mimeType: blob.type || 'audio/webm' })
            });
            if (!resp.ok) return;
            const tr = await resp.json().catch(() => ({}));
            const hit = parseWakeTranscript(tr.transcript || '');
            if (hit && wakeRuntimeArmed) {
              stopAudioClipWakeListener();
              triggerWakeWordHit(hit);
            }
          } catch {}
          finally {
            wakeClipBusy = false;
          }
        };
        rec.start();
        setTimeout(() => { if (rec.state === 'recording') { try { rec.stop(); } catch {} } }, 2200);
      } catch {
        wakeClipBusy = false;
      }
    }, 150);
  } catch (err) {
    stopAudioClipWakeListener();
    if (err?.name === 'NotAllowedError') {
      wakeRuntimeArmed = false;
      saveVoicePrefs({ wakeWordEnabled: false }, false);
      if (typeof window.toast === 'function') window.toast('Allow microphone permission to use "Hey FRIDAY".');
    }
    syncVoiceControlsUI();
  }
}

/* duplicate pauseWakeRecognition cleaned */

function startWakeRecognition() {
  if (!isSignedIn() || !readVoicePrefs().wakeWordEnabled || !wakeRuntimeArmed || isFridaySpeaking || talkLoopActive || callModeActive || document.hidden) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR || wakeNetErrors >= 2) {
    startAudioClipWakeListener();
    return;
  }
  if (wakeRestartTimer) { clearTimeout(wakeRestartTimer); wakeRestartTimer = null; }
  pauseWakeRecognition();
  const rec = new SR();
  wakeRecognition = rec;
  rec.lang = navigator.language || 'en-US';
  rec.interimResults = true;
  rec.continuous = true;
  let triggered = false;

  rec.onresult = ev => {
    wakeRetryDelay = 450;
    wakeNetErrors = 0;
    if (triggered || isFridaySpeaking || talkLoopActive) return;
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const seg = ev.results[i][0]?.transcript || '';
      const hit = parseWakeTranscript(seg);
      if (hit) {
        triggered = true;
        try { rec.onend = null; rec.abort(); } catch {}
        wakeRecognition = null;
        triggerWakeWordHit(hit);
        break;
      }
    }
  };
  rec.onerror = ev => {
    wakeRecognition = null;
    if (ev?.error === 'not-allowed' || ev?.error === 'service-not-allowed') {
      wakeRuntimeArmed = false;
      saveVoicePrefs({ wakeWordEnabled: false }, false);
      if (typeof window.toast === 'function') window.toast('Allow microphone permission to use "Hey FRIDAY".');
    } else if (ev?.error === 'network' || ev?.error === 'audio-capture') {
      wakeNetErrors += 1;
      wakeRetryDelay = Math.min(8000, wakeRetryDelay * 2);
      if (wakeNetErrors >= 2 && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
        startAudioClipWakeListener();
      }
    }
  };
  rec.onend = () => {
    wakeRecognition = null;
    if (!triggered && !wakeFallbackActive && isSignedIn() && readVoicePrefs().wakeWordEnabled && wakeRuntimeArmed && !isFridaySpeaking && !talkLoopActive && !callModeActive && !document.hidden) {
      wakeRestartTimer = setTimeout(startWakeRecognition, wakeRetryDelay);
    }
  };
  try {
    rec.start();
    syncVoiceControlsUI();
  } catch {
    wakeRecognition = null;
    wakeRetryDelay = Math.min(8000, wakeRetryDelay * 2);
    syncVoiceControlsUI();
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pauseWakeRecognition();
  } else if (isSignedIn() && readVoicePrefs().wakeWordEnabled && wakeRuntimeArmed && !isFridaySpeaking && !talkLoopActive && !callModeActive) {
    wakeRetryDelay = 450;
    startWakeRecognition();
  }
});

$f('fridaySpeakToggle')?.addEventListener('click', () => {
  if (!isSignedIn()) {
    window.toast?.('Sign in first to unlock FRIDAY voice.');
    $f('fridayLockGoogleBtn')?.focus?.();
    return;
  }
  unlockAudioPlayer();
  const next = !isSpeakEnabled();
  saveVoicePrefs({ speakReplies: next });
  if (!next) stopFridayVoice();
});

$f('fridayWakeToggle')?.addEventListener('click', () => {
  if (!isSignedIn()) {
    window.toast?.('Sign in first to use "Hey FRIDAY".');
    $f('fridayLockGoogleBtn')?.focus?.();
    return;
  }
  if (!canSupportAudioWake()) {
    window.toast?.('Wake-word listening requires Chrome, Edge, or Safari.');
    return;
  }
  unlockAudioPlayer();
  wakeNetErrors = 0;
  const cur = readVoicePrefs().wakeWordEnabled;
  if (cur && wakeRuntimeArmed) {
    wakeRuntimeArmed = false;
    pauseWakeRecognition();
    saveVoicePrefs({ wakeWordEnabled: false });
    window.toast?.('"Hey FRIDAY" wake word turned off.');
  } else {
    wakeRuntimeArmed = true;
    saveVoicePrefs({ wakeWordEnabled: true });
    playWakeChime();
    startWakeRecognition();
    window.toast?.('Listening for "Hey FRIDAY" ♡');
  }
});

$f('fridayWakeArmBtn')?.addEventListener('click', () => {
  if (!isSignedIn()) {
    window.toast?.('Sign in first to arm the microphone.');
    $f('fridayLockGoogleBtn')?.focus?.();
    return;
  }
  unlockAudioPlayer();
  wakeNetErrors = 0;
  wakeRuntimeArmed = true;
  playWakeChime();
  startWakeRecognition();
  syncVoiceControlsUI();
});

function handleTalkToggle() {
  if (!isSignedIn()) {
    window.toast?.('Sign in first to talk with FRIDAY.');
    if (typeof window.go === 'function') window.go('friday');
    $f('fridayLockGoogleBtn')?.focus?.();
    return;
  }
  unlockAudioPlayer();
  if (talkLoopActive) {
    talkLoopActive = false;
    if (talkRecognition) { try { talkRecognition.onend = null; talkRecognition.abort(); } catch {} talkRecognition = null; }
    stopFridayVoice();
    syncVoiceControlsUI();
    if (readVoicePrefs().wakeWordEnabled && wakeRuntimeArmed) startWakeRecognition();
  } else {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      openCallMode();
      return;
    }
    talkLoopActive = true;
    playWakeChime();
    ensureFridayVisibleForVoice();
    syncVoiceControlsUI();
    startTalkTurn();
  }
}
$f('fridayVoiceLoopBtn')?.addEventListener('click', handleTalkToggle);
$f('fridayQuickTalkBtn')?.addEventListener('click', handleTalkToggle);

function handleCallOrbTap() {
  if (!isSignedIn()) return;
  unlockAudioPlayer();
  if (liveCallMode) {
    if (livePlaySources.length || isFridaySpeaking) {
      clearLiveAudioQueue();
      flushLiveTurn('assistant');
      updateCallState(liveMicMuted ? 'idle' : 'listening', liveMicMuted ? 'Mic muted · tap Mic on to speak' : 'Live voice connected — speak naturally');
    } else if (liveMicMuted) {
      liveMicMuted = false;
      syncCallMuteUI();
      updateCallState('listening', 'Live voice connected — speak naturally');
    } else {
      updateCallState('listening', 'Live voice connected — speak naturally');
    }
    return;
  }
  if (isFridaySpeaking) {
    stopFridayVoice();
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      talkLoopActive = true;
      syncVoiceControlsUI();
      updateCallState('listening', 'Listening — speak naturally');
      startTalkTurn();
    } else if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      startRecordedCallTurn();
    } else {
      updateCallState('idle', 'Type below to keep talking');
    }
    return;
  }
  if (isSending) return;
  if (callMediaRecorder && callMediaRecorder.state === 'recording') {
    startRecordedCallTurn();
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR || lastCallMicError) {
    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      startRecordedCallTurn();
    } else {
      updateCallState('idle', 'Voice input unavailable — use the text box below');
      $f('fridayCallTextInput')?.focus?.();
    }
    return;
  }
  talkLoopActive = true;
  syncVoiceControlsUI();
  updateCallState('listening', 'Listening — speak naturally');
  startTalkTurn();
}
$f('fridayCallBtn')?.addEventListener('click', openCallMode);
$f('fridayCallOrb')?.addEventListener('click', handleCallOrbTap);
$f('fridayCallTalkBtn')?.addEventListener('click', handleCallOrbTap);
$f('fridayCallMuteBtn')?.addEventListener('click', () => {
  if (!callModeActive) return;
  unlockAudioPlayer();
  if (liveCallMode) {
    liveMicMuted = !liveMicMuted;
    syncCallMuteUI();
    if (!isFridaySpeaking) {
      updateCallState(liveMicMuted ? 'idle' : 'listening', liveMicMuted ? 'Mic muted · tap Mic on to speak' : 'Live voice connected — speak naturally');
    }
  } else if (callMediaRecorder && callMediaRecorder.state === 'recording') {
    stopCallMediaRecorder();
    updateCallState('idle', 'Stopped recording — tap the orb to speak');
  } else if (talkLoopActive) {
    talkLoopActive = false;
    if (talkRecognition) { try { talkRecognition.onend = null; talkRecognition.abort(); } catch {} talkRecognition = null; }
    syncVoiceControlsUI();
    updateCallState('idle', 'Paused — tap the orb to resume');
  } else {
    handleCallOrbTap();
  }
});
$f('fridayCallTextForm')?.addEventListener('submit', e => {
  e.preventDefault();
  const inp = $f('fridayCallTextInput');
  const text = inp?.value?.trim();
  if (!text || !callModeActive) return;
  inp.value = '';
  unlockAudioPlayer();
  updateCallCaptions('user', text);
  if (liveCallMode && liveWs && liveWs.readyState === 1) {
    recordCallTurn('user', text);
    liveUserBuf = '';
    updateCallState('thinking', 'Thinking…');
    try { liveWs.send(JSON.stringify({ type: 'text', text })); } catch {}
  } else {
    submitVoicePromptToFriday(text);
  }
});
$f('fridayCallEndBtn')?.addEventListener('click', closeCallMode);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && callModeActive) closeCallMode();
});

$f('fridaySyncNowBtn')?.addEventListener('click', async e => {
  const btn = e.currentTarget;
  if (!isSignedIn() || !window.DIARY75Sync?.syncNow) return;
  const orig = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Syncing…';
  try {
    await window.DIARY75Sync.syncNow();
    btn.textContent = 'Synced ✓';
    setTimeout(() => { btn.textContent = orig; }, 1600);
  } catch (err) {
    btn.textContent = orig;
    if (typeof window.toast === 'function') window.toast(err.message || 'Sync failed.');
  } finally {
    btn.disabled = false;
  }
});

async function handleGateAuth(actionFn, btn) {
  const statusEl = $f('fridayLockStatus');
  const qStatusEl = $f('fridayQuickStatus');
  if (!actionFn) return;
  if (btn) btn.disabled = true;
  if (statusEl) { statusEl.textContent = 'Connecting your account…'; statusEl.style.color = ''; }
  if (qStatusEl) qStatusEl.textContent = 'Connecting your account…';
  try {
    await actionFn();
  } catch (err) {
    const msg = err?.message || 'Sign-in failed. Please try again.';
    if (statusEl) { statusEl.textContent = msg; statusEl.style.color = '#b42355'; }
    if (qStatusEl) qStatusEl.textContent = msg;
    window.toast?.(msg);
  } finally {
    if (btn) btn.disabled = false;
  }
}
$f('fridayLockGoogleBtn')?.addEventListener('click', e => handleGateAuth(() => window.DIARY75AuthActions?.signInGoogle?.(), e.currentTarget));
$f('fridayQuickGoogleBtn')?.addEventListener('click', e => handleGateAuth(() => window.DIARY75AuthActions?.signInGoogle?.(), e.currentTarget));
$f('fridayLockSignInBtn')?.addEventListener('click', e => handleGateAuth(() => window.DIARY75AuthActions?.signInEmail?.($f('fridayLockEmail')?.value, $f('fridayLockPass')?.value), e.currentTarget));
$f('fridayLockCreateBtn')?.addEventListener('click', e => handleGateAuth(() => window.DIARY75AuthActions?.createAccount?.($f('fridayLockEmail')?.value, $f('fridayLockPass')?.value), e.currentTarget));
$f('fridayLockPass')?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $f('fridayLockSignInBtn')?.click(); } });

$f('fridayNewThreadBtn')?.addEventListener('click', () => {
  if (!isSignedIn()) { window.toast?.('Sign in first to start a new chat.'); return; }
  createNewThread('New chat');
});
$f('fridayMemoryForm')?.addEventListener('submit', e => {
  e.preventDefault();
  if (!isSignedIn()) { window.toast?.('Sign in first to save FRIDAY memories.'); return; }
  const inp = $f('fridayMemoryInput');
  const val = inp?.value.trim();
  if (!val) return;
  const meta = readMemoryMeta();
  meta[val.toLowerCase()] = { updatedAt: Date.now(), deletedAt: 0 };
  saveMemoryMeta(meta);
  saveMemory([...readMemory(), val]);
  window.DIARY75Sync?.pushExtrasNow?.();
  if (inp) inp.value = '';
});
document.querySelectorAll('[data-friday-mode]').forEach(btn => {
  btn.addEventListener('click', () => setDecisionMode(btn.dataset.fridayMode));
});
setDecisionMode(readDecisionMode());

// Voice dictation (Web Speech API with MediaRecorder + Gemini transcription fallback)
function attachVoiceDictation(btnId, inputId) {
  const btn = $f(btnId);
  const inp = $f(inputId);
  if (!btn || !inp) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, listening = false, mediaRec = null, mediaChunks = [];

  const stopMediaDictation = () => {
    if (mediaRec && mediaRec.state === 'recording') {
      try { mediaRec.stop(); } catch {}
    }
  };

  const startMediaDictation = async () => {
    if (!isSignedIn() || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      if (typeof window.toast === 'function') window.toast('Voice input is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaChunks = [];
      const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '');
      const mRec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      mediaRec = mRec;
      listening = true;
      btn.classList.add('is-listening');
      btn.setAttribute('aria-pressed', 'true');
      mRec.ondataavailable = ev => { if (ev.data?.size > 0) mediaChunks.push(ev.data); };
      mRec.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        mediaRec = null;
        listening = false;
        btn.classList.remove('is-listening');
        btn.setAttribute('aria-pressed', 'false');
        const blob = new Blob(mediaChunks, { type: mRec.mimeType || 'audio/webm' });
        mediaChunks = [];
        if (blob.size < 450) return;
        const origPlaceholder = inp.placeholder;
        inp.placeholder = 'Transcribing voice note…';
        try {
          const b64 = await new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onloadend = () => resolve(String(r.result || '').split(',')[1] || '');
            r.onerror = () => reject(new Error('Could not read audio'));
            r.readAsDataURL(blob);
          });
          const doTr = async (refresh) => {
            const token = await window.DIARY75.getIdToken(refresh);
            return fetch('/api/friday/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify({ audioBase64: b64, mimeType: blob.type || 'audio/webm' })
            });
          };
          let resp = await doTr(false);
          if (resp.status === 401) resp = await doTr(true);
          const tr = await resp.json().catch(() => ({}));
          if (!resp.ok || !tr.transcript) throw new Error(tr.error || 'Could not transcribe voice note.');
          inp.value = (inp.value ? inp.value.trim() + ' ' : '') + tr.transcript.trim();
          inp.dispatchEvent(new Event('input'));
        } catch (err) {
          if (typeof window.toast === 'function') window.toast(err.message || 'Voice transcription failed.');
        } finally {
          inp.placeholder = origPlaceholder;
        }
      };
      mRec.start();
    } catch {
      listening = false;
      btn.classList.remove('is-listening');
      btn.setAttribute('aria-pressed', 'false');
      if (typeof window.toast === 'function') window.toast('Allow microphone permission to dictate.');
    }
  };

  btn.addEventListener('click', () => {
    if (listening) {
      if (rec) { try { rec.stop(); } catch {} }
      stopMediaDictation();
      return;
    }
    if (!SR) {
      startMediaDictation();
      return;
    }
    rec = new SR();
    rec.lang = navigator.language || 'en-US';
    rec.interimResults = true;
    rec.continuous = false;
    const base = inp.value ? inp.value.trim() + ' ' : '';
    listening = true;
    btn.classList.add('is-listening');
    btn.setAttribute('aria-pressed', 'true');
    rec.onresult = ev => {
      let transcript = '';
      for (let i = 0; i < ev.results.length; i++) transcript += ev.results[i][0].transcript;
      inp.value = base + transcript.trim();
      inp.dispatchEvent(new Event('input'));
    };
    rec.onerror = ev => {
      listening = false;
      rec = null;
      btn.classList.remove('is-listening');
      btn.setAttribute('aria-pressed', 'false');
      if (ev?.error === 'network' || ev?.error === 'not-supported' || ev?.error === 'service-not-allowed') {
        startMediaDictation();
      }
    };
    rec.onend = () => {
      listening = false;
      rec = null;
      btn.classList.remove('is-listening');
      btn.setAttribute('aria-pressed', 'false');
    };
    try { rec.start(); } catch { listening = false; rec = null; btn.classList.remove('is-listening'); startMediaDictation(); }
  });
}
attachVoiceDictation('fridayVoiceBtn', 'fridayPrompt');
attachVoiceDictation('fridayQuickVoiceBtn', 'fridayQuickPrompt');

window.DIARY75Friday = {
  getMemory: () => readMemory(),
  setMemory: (list, silent = true) => saveMemory(list, silent),
  getMemoryMeta: () => readMemoryMeta(),
  setMemoryMeta: meta => saveMemoryMeta(meta),
  getThreads: () => readThreads(),
  setThreads: (list, silent = true) => { const s = saveThreads(list, silent); renderThreadsBar(); restoreHistory(); return s; },
  getDeletedThreads: () => readDeletedThreads(),
  setDeletedThreads: map => saveDeletedThreads(map),
  getVoicePrefs: () => readVoicePrefs(),
  setVoicePrefs: (prefs, silent = true) => {
    const local = readVoicePrefs();
    if (Number(prefs?.updatedAt || 0) >= Number(local.updatedAt || 0)) {
      return saveVoicePrefs(prefs, silent);
    }
    return local;
  },
  computeAnalytics: () => computeFridayAnalytics(),
  attachExternalFile: async (att) => {
    if (!att || !att.name) return;
    if (pendingAttachments.length >= 3) {
      if (typeof window.toast === 'function') window.toast('Maximum 3 attachments per message.');
      return;
    }
    pendingAttachments.push(att);
    renderAttachmentChip();
    if (typeof window.go === 'function') window.go('friday');
  },
  openCallMode: () => openCallMode(),
  closeCallMode: () => closeCallMode(),
  speakGreeting: (text) => speakFridayReply(text || "I'm awake, darling. Tell me what we're sorting out.", true),
  askPrompt: (text) => {
    if (!text) return;
    if (!isSignedIn()) {
      if (typeof window.toast === 'function') window.toast('Sign in first to unlock FRIDAY.');
      if (typeof window.go === 'function') window.go('friday');
      return;
    }
    if (typeof window.go === 'function') window.go('friday');
    const input = $f('fridayPrompt');
    const form = $f('fridayForm');
    if (input && form) {
      input.value = String(text);
      form.requestSubmit();
    }
  },
  askGamePlan: () => {
    if (!isSignedIn()) {
      if (typeof window.toast === 'function') window.toast('Sign in first to unlock FRIDAY.');
      if (typeof window.go === 'function') window.go('friday');
      return;
    }
    if (typeof window.go === 'function') window.go('friday');
    const prompt = "Build my smartest game plan for today: weigh my overdue tasks, today's priorities, upcoming Uni deadlines, sleep/hydration, and next prayer window, and tell me the exact best order to tackle things.";
    const input = $f('fridayPrompt');
    const form = $f('fridayForm');
    if (input && form) {
      input.value = prompt;
      form.requestSubmit();
    }
  },
  askSundayBriefing: summaryText => {
    if (!isSignedIn()) {
      if (typeof window.toast === 'function') window.toast('Sign in first to unlock FRIDAY.');
      if (typeof window.go === 'function') window.go('friday');
      return;
    }
    const prompt = `Here is my Sunday Reset weekly snapshot. Please give me a warm, insightful weekly briefing: celebrate what went well, spot one pattern from my week, and suggest a gentle top-3 focus for next week.\n\n${summaryText}`;
    if (typeof window.toggleFridayDrawer === 'function') window.toggleFridayDrawer(true);
    const full = $f('fridayPrompt'), form = $f('fridayForm');
    if (full && form) { full.value = prompt; form.requestSubmit(); }
  }
};

const promptEl = $f('fridayPrompt');
if (promptEl) {
  promptEl.addEventListener('input', () => {
    promptEl.style.height = 'auto';
    promptEl.style.height = Math.min(promptEl.scrollHeight, 150) + 'px';
  });
  promptEl.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      $f('fridayForm')?.requestSubmit?.();
    }
  });
}

document.querySelectorAll('[data-friday-prompt]').forEach(btn => {
  btn.addEventListener('click', () => {
    const prompt = btn.dataset.fridayPrompt || '';
    const input = $f('fridayPrompt');
    if (!input) return;
    input.value = prompt;
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 150) + 'px';
    $f('fridayForm')?.requestSubmit?.();
  });
});

let pendingAttachments = [];
function renderAttachmentChip() {
  const chip = $f('fridayAttachmentChip');
  if (!chip) return;
  if (!pendingAttachments.length) { chip.hidden = true; chip.innerHTML = ''; return; }
  chip.hidden = false;
  chip.innerHTML = pendingAttachments.map((a, idx) =>
    `<span class="att-pill">◷ ${escapeText(a.name)} <button type="button" class="att-del" data-att-idx="${idx}" aria-label="Remove attachment">×</button></span>`
  ).join('');
  chip.querySelectorAll('[data-att-idx]').forEach(btn => btn.addEventListener('click', () => {
    pendingAttachments.splice(Number(btn.dataset.attIdx), 1);
    renderAttachmentChip();
  }));
}
function readAttachmentFile(file) {
  return new Promise((resolve, reject) => {
    const mime = (file.type || '').toLowerCase();
    if (mime.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          const maxW = 1400, scale = Math.min(1, maxW / Math.max(img.width, 1));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * scale);
          c.height = Math.round(img.height * scale);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          const outMime = mime === 'image/png' ? 'image/png' : 'image/jpeg';
          const dataUrl = c.toDataURL(outMime, 0.84);
          resolve({ name: file.name, mimeType: outMime, data: dataUrl.split(',')[1] || '' });
        };
        img.onerror = () => reject(new Error('Could not read that image.'));
        img.src = ev.target.result;
      };
      reader.onerror = () => reject(new Error('Could not read file.'));
      reader.readAsDataURL(file);
    } else {
      if (file.size > 7 * 1024 * 1024) { reject(new Error('Please choose a file under 7 MB for instant FRIDAY analysis (larger files can go straight to Google Drive).')); return; }
      const reader = new FileReader();
      reader.onload = ev => {
        const res = String(ev.target.result || '');
        const b64 = res.split(',')[1] || '';
        const outMime = mime || (/\.pdf$/i.test(file.name) ? 'application/pdf' : /\.mp3$/i.test(file.name) ? 'audio/mpeg' : /\.wav$/i.test(file.name) ? 'audio/wav' : /\.csv$/i.test(file.name) ? 'text/csv' : 'application/octet-stream');
        resolve({ name: file.name, mimeType: outMime, data: b64 });
      };
      reader.onerror = () => reject(new Error('Could not read file.'));
      reader.readAsDataURL(file);
    }
  });
}
$f('fridayFileInput')?.addEventListener('change', async e => {
  const files = [...(e.target.files || [])].slice(0, 3);
  for (const f of files) {
    try {
      if (pendingAttachments.length >= 3) break;
      const att = await readAttachmentFile(f);
      pendingAttachments.push(att);
    } catch (err) {
      if (typeof window.toast === 'function') window.toast(err.message);
    }
  }
  e.target.value = '';
  renderAttachmentChip();
});

restoreHistory();
window.addEventListener('diary75:auth-changed', restoreHistory);
window.addEventListener('diary75:data-changed', () => { renderFridayContext(); renderFridayAnalytics(); });

function isCasualChatMessage(message, attached) {
  if (attached && attached.length) return false;
  const trimmed = String(message || '').trim();
  if (!trimmed || trimmed.length > 90) return false;
  return !/\b(task|tasks|event|events|uni|exam|quiz|assignment|deadline|syllabus|goal|goals|workout|habit|habits|resource|resources|calendar|drive|schedule|reschedule|move|delete|remove|complete|add|create|organi[sz]e|rebalance|prioriti[sz]e|overdue|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|break down)\b/i.test(trimmed);
}

function buildCompactPlanner(data, tKey, casualOnly = false) {
  const habits = (() => { try { return JSON.parse(localStorage.getItem('diary75_habits') || '[]'); } catch { return []; } })();
  const intentions = (() => { try { return JSON.parse(localStorage.getItem('diary75_intentions') || '{}'); } catch { return {}; } })();
  const focusStats = (() => { try { return JSON.parse(localStorage.getItem('diary75_focus') || '{}'); } catch { return {}; } })();
  const companion = window.DIARY75Companion?.exportState?.() || {};
  const faithSummary = companion.faith ? { city: companion.faith.cityLabel, prayersDoneToday: Object.keys(companion.faith.prayersDone?.[tKey] || {}).filter(k => companion.faith.prayersDone[tKey][k]) } : null;
  const activeAlarms = Array.isArray(companion.alarms) ? companion.alarms.filter(a => a && a.enabled).slice(0, 10).map(a => ({ id: a.id, title: a.title, time: a.time, category: a.category, repeat: a.repeat })) : [];
  const addDays = window.DIARY75Core?.addLocalDays || (d => d);
  const weekAhead = addDays(tKey, 7);
  const overdueCount = (data.tasks || []).filter(t => !t.done && t.date && t.date < tKey).length;
  const upcomingAssessments7d = (data.assessments || []).filter(a => !a.done && a.date && a.date >= tKey && a.date <= weekAhead).length;
  const nextPrayer = window.DIARY75Companion?.getNextPrayer?.() || null;
  const enrichedFaith = faithSummary ? { ...faithSummary, nextPrayer } : (nextPrayer ? { nextPrayer } : null);

  const rawGoals = Array.isArray(data.goals) ? data.goals : [];
  const activeGoalsRanked = rawGoals
    .filter(g => g.status !== 'Done' && g.status !== 'Paused')
    .sort((a, b) => (Number(b.progress) || 0) - (Number(a.progress) || 0));
  const pausedGoalsList = rawGoals.filter(g => g.status === 'Paused');
  const stalledGoalsList = activeGoalsRanked.filter(g => (Number(g.progress) || 0) < 25);
  const goalSummary = {
    activeCount: activeGoalsRanked.length,
    pausedCount: pausedGoalsList.length,
    stalledCount: stalledGoalsList.length,
    top3Active: activeGoalsRanked.slice(0, 3).map(g => ({ id: g.id, title: g.title, area: g.area || '', progress: Number(g.progress) || 0 })),
    stalledSample: stalledGoalsList.slice(0, 8).map(g => ({ id: g.id, title: g.title, area: g.area || '', progress: Number(g.progress) || 0 }))
  };

  if (casualOnly) {
    const openToday = (data.tasks || []).filter(t => !t.done && t.date === tKey).map(t => t.title).slice(0, 6);
    const nextUni = (data.assessments || []).filter(a => !a.done && a.date >= tKey).sort((a, b) => String(a.date).localeCompare(String(b.date)))[0];
    return {
      casualSnapshot: true,
      openTasksToday: openToday,
      openTasksTotal: (data.tasks || []).filter(t => !t.done).length,
      overdueCount,
      upcomingAssessments7d,
      nextUni: nextUni ? { title: nextUni.title, date: nextUni.date, weight: nextUni.weight || '' } : null,
      goalSummary,
      habitsTotal: habits.length,
      habitsDoneToday: habits.filter(h => h?.days?.[tKey]).length,
      todayIntention: intentions[tKey] || null,
      focusSessionsToday: Number(focusStats[tKey]) || 0,
      faith: enrichedFaith,
      alarms: activeAlarms
    };
  }
  const recentCutoff = addDays(tKey, -14);
  const futureCutoff = addDays(tKey, 60);

  const tasks = (data.tasks || [])
    .filter(t => !t.done || (t.date && t.date >= recentCutoff))
    .slice(0, 65)
    .map(t => ({
      id: t.id, title: t.title, date: t.date, time: t.time || '',
      category: t.category, priority: t.priority, repeat: t.repeat || 'none',
      done: Boolean(t.done),
      subtasks: Array.isArray(t.subtasks) ? t.subtasks.slice(0, 8).map(s => ({ title: s.title, done: Boolean(s.done) })) : []
    }));
  const events = (data.events || [])
    .filter(e => !e.date || (e.date >= recentCutoff && e.date <= futureCutoff))
    .slice(0, 40)
    .map(e => ({ id: e.id, title: e.title, date: e.date, time: e.time || '', notes: (e.notes || '').slice(0, 120) }));
  const assessments = (data.assessments || [])
    .filter(a => !a.done || (a.date && a.date >= recentCutoff))
    .slice(0, 35)
    .map(a => ({ id: a.id, title: a.title, subject: a.subject || '', date: a.date, type: a.type || '', weight: a.weight || '', score: a.score || '', done: Boolean(a.done) }));
  const orderedGoals = [
    ...activeGoalsRanked,
    ...pausedGoalsList,
    ...rawGoals.filter(g => g.status === 'Done')
  ];
  const goals = orderedGoals
    .slice(0, 35)
    .map((g, idx) => ({
      id: g.id, title: g.title, area: g.area || '', status: g.status || '',
      progress: Number(g.progress) || 0,
      paused: g.status === 'Paused',
      stalled: g.status !== 'Done' && g.status !== 'Paused' && (Number(g.progress) || 0) < 25,
      focusRank: g.status !== 'Done' && g.status !== 'Paused' && idx < 3 ? idx + 1 : null,
      milestones: Array.isArray(g.milestones) ? g.milestones.slice(0, 6).map(m => ({ title: m.title, done: Boolean(m.done) })) : []
    }));

  return {
    tasks,
    events,
    assessments,
    goals,
    goalSummary,
    overdueCount,
    upcomingAssessments7d,
    workouts: (data.workouts || []).slice(-10).map(w => ({ id: w.id, name: w.name, date: w.date, type: w.type, minutes: w.minutes })),
    resources: (data.resources || []).slice(0, 18).map(r => ({ title: r.title, category: r.category, subject: r.subject || '', status: r.status || 'Saved', pinned: r.pinned === 'Yes', url: r.url })),
    journal: (data.journal || []).slice(-6).map(j => ({ date: j.date, title: j.title, mood: j.mood || '', tags: j.tags || [], excerpt: String(j.body || '').slice(0, 200) })),
    habits: habits.slice(0, 15).map(h => ({ id: h.id, title: h.title, doneToday: Boolean(h.days?.[tKey]) })),
    todayIntention: intentions[tKey] || null,
    focusSessionsToday: Number(focusStats[tKey]) || 0,
    faith: enrichedFaith,
    alarms: activeAlarms
  };
}

async function fetchJsonWithTimeout(fetchUrl, options, timeoutMs) {
  const attempt = async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('Sorry—my connection lagged for a moment. Send that again?')), timeoutMs);
    try {
      const response = await fetch(fetchUrl, { ...options, signal: controller.signal });
      const raw = await response.text();
      let parsed = null;
      try { parsed = raw ? JSON.parse(raw) : {}; } catch { parsed = null; }
      if (!response.ok) {
        const fallbackMsg = response.status === 429
          ? 'Whoa, lots of traffic on my line right now—give me a few seconds and try again.'
          : response.status >= 500
            ? 'Ugh, my connection hiccuped right as I was typing back. Try sending that again?'
            : 'That message tripped me up on the line—mind sending it one more time?';
        const err = new Error(parsed?.error || fallbackMsg);
        err.status = response.status;
        throw err;
      }
      if (!parsed || typeof parsed !== 'object') throw new Error('Got a scrambled line back—mind trying that again?');
      return parsed;
    } finally {
      clearTimeout(timer);
    }
  };
  try {
    return await attempt();
  } catch (err) {
    const status = Number(err?.status) || 0;
    const retriable = status === 0 || status >= 500 || err?.name === 'AbortError';
    if (!retriable) throw err;
    await new Promise(r => setTimeout(r, 350));
    return await attempt();
  }
}

function findRelevantPastContext(message, activeId) {
  const words = [...new Set(String(message || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff\s]/gi, ' ').split(/\s+/).filter(w => w.length >= 3 && !/^(the|and|for|with|that|this|what|how|you|are|can|from|have|about|when|why)$/.test(w)))];
  const scored = [];
  if (isSignedIn()) {
    for (const t of readThreads()) {
      if (t.id === activeId || !Array.isArray(t.messages) || !t.messages.length) continue;
      for (const m of t.messages) {
        const hay = `${t.title || ''} ${m.text || ''}`.toLowerCase();
        const hits = words.reduce((acc, w) => acc + (hay.includes(w) ? 1 : 0), 0);
        if (hits > 0 || !words.length) {
          scored.push({ score: hits * 10 + (Number(t.updatedAt || 0) / 1e13), text: `[Thread "${String(t.title || 'Chat').slice(0, 32)}"] ${String(m.role || 'user').toUpperCase()}: ${String(m.text || '').slice(0, 220)}` });
        }
      }
    }
  }
  const data = window.DIARY75?.getData?.() || {};
  for (const j of (data.journal || []).slice(-30)) {
    const hay = `${j.title || ''} ${j.body || ''} ${(j.tags || []).join(' ')}`.toLowerCase();
    const hits = words.reduce((acc, w) => acc + (hay.includes(w) ? 1 : 0), 0);
    if (hits > 0) {
      scored.push({ score: hits * 12, text: `[Journal ${j.date || ''}] ${String(j.title || 'Entry').slice(0, 40)}: ${String(j.body || '').slice(0, 210)}` });
    }
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, 6).map(x => x.text);
}

function buildCrossThreadContext(activeId) {
  if (!isSignedIn()) return [];
  return readThreads()
    .filter(t => t.id !== activeId && Array.isArray(t.messages) && t.messages.length > 0)
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
    .slice(0, 3)
    .map(t => ({
      title: String(t.title || 'Chat').slice(0, 50),
      snippets: t.messages.slice(-4).map(m => `${String(m.role || 'user').toUpperCase()}: ${String(m.text || '').slice(0, 260)}`)
    }));
}

$f('fridayForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  if (isSending) return;
  const signedIn = isSignedIn();
  if (!signedIn || !window.DIARY75?.getIdToken) {
    syncAuthGate();
    if (typeof window.toast === 'function') window.toast('Sign in to unlock FRIDAY.');
    $f('fridayLockGoogleBtn')?.focus?.();
    return;
  }
  unlockAudioPlayer();
  const isVoiceTurn = nextVoiceTurnFlag || talkLoopActive;
  nextVoiceTurnFlag = false;
  const wantsSpokenOut = Boolean(isVoiceTurn || isSpeakEnabled() || callModeActive);
  const rawMessage = $f('fridayPrompt').value.trim();
  const attached = pendingAttachments.slice();
  if (!rawMessage && !attached.length) return;
  isSending = true;
  const message = rawMessage || `Please read the attached ${attached.map(a => a.name).join(', ')} and extract all dated Uni exams, assignments and deadlines (with subject and weight %) into proposed assessments, plus a brief summary.`;
  const displayMessage = attached.length ? `${rawMessage || 'Uploaded file for FRIDAY'}\n[Attached: ${attached.map(a => a.name).join(', ')}]` : rawMessage;
  const button = $f('fridaySend');
  const qbutton = $f('fridayQuickSend');
  if (button) { button.disabled = true; button.textContent = 'Thinking…'; }
  if (qbutton) { qbutton.disabled = true; qbutton.textContent = '…'; }
  const userTime = nowTime();
  bubble('YOU', displayMessage, userTime);
  const history = readHistory();
  history.push({ role: 'user', text: displayMessage, time: userTime });
  saveHistory(history);
  $f('fridayPrompt').value = '';
  $f('fridayPrompt').style.height = 'auto';
  pendingAttachments = [];
  renderAttachmentChip();
  pending = null;
  renderProposal([]);
  const typingEl = showTypingBubble();
  if (callModeActive) {
    updateCallCaptions('user', rawMessage || 'Shared an attachment');
    recordCallTurn('user', rawMessage || displayMessage);
    updateCallState('thinking', 'Thinking…');
  }

  const url = endpoint();
  let sentenceTts = null;

  try {
    await builtInAiProbe;
    let result = await handleLiveIntegrationQuery(message);
    let liveStreamBubbles = null;
    if (!result && url && signedIn && window.DIARY75?.getIdToken) {
      const data = window.DIARY75.getData();
      const planner = buildCompactPlanner(data, localToday(), isCasualChatMessage(message, attached));
      const doCustom = async (refresh) => {
        const token = await window.DIARY75.getIdToken(refresh);
        return fetchJsonWithTimeout(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization:`Bearer ${token}` },
          body: JSON.stringify({
            message,
            planner,
            history:history.slice(-10),
            today: localToday()
          })
        }, 36000);
      };
      try {
        result = await doCustom(false);
      } catch (e) {
        if (Number(e?.status) === 401) result = await doCustom(true);
        else throw e;
      }
      if (typeof result.reply !== 'string' || !Array.isArray(result.actions)) throw Error('Got a scrambled reply back—mind trying that again?');
    } else if (!result && builtInAiReady) {
      const data = window.DIARY75.getData();
      const tKey = localToday();
      const casual = isCasualChatMessage(message, attached);
      const planner = buildCompactPlanner(data, tKey, casual);
      const activeId = getActiveThreadId();
      const timeoutMs = attached.length ? 60000 : 36000;
      const reqPayload = {
        message,
        planner,
        attachments: attached,
        memory: readMemory(),
        crossThreadContext: buildCrossThreadContext(activeId),
        relevantPastContext: findRelevantPastContext(message, activeId),
        analytics: computeFridayAnalytics(),
        decisionMode: readDecisionMode(),
        localHour: new Date().getHours(),
        voiceMode: wantsSpokenOut,
        history: history.slice(-10),
        today: tKey
      };
      if (wantsSpokenOut && !liveCallMode && navigator.onLine !== false) {
        sentenceTts = createSentenceTtsStreamer();
      }
      let token = await window.DIARY75.getIdToken(false);
      const runStream = async (tok) => fetchFridayStream(reqPayload, tok, partial => {
        if (typingEl && typingEl.parentNode) { typingEl.remove(); }
        if (callModeActive) updateCallCaptions('assistant', partial);
        if (!liveStreamBubbles) {
          liveStreamBubbles = createStreamingBubbles(nowTime());
        }
        liveStreamBubbles.update(partial);
        sentenceTts?.pushDelta(partial);
      }, timeoutMs);
      try {
        try {
          result = await runStream(token);
        } catch (streamErr) {
          if (Number(streamErr?.status) === 401 && !liveStreamBubbles) {
            token = await window.DIARY75.getIdToken(true);
            result = await runStream(token);
          } else {
            throw streamErr;
          }
        }
      } catch (err) {
        sentenceTts?.abort();
        sentenceTts = null;
        if (!liveStreamBubbles) {
          try {
            result = await fetchJsonWithTimeout('/api/friday', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify(reqPayload)
            }, timeoutMs);
          } catch (fbErr) {
            if (Number(fbErr?.status) === 401) {
              token = await window.DIARY75.getIdToken(true);
              result = await fetchJsonWithTimeout('/api/friday', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify(reqPayload)
              }, timeoutMs);
            } else {
              throw fbErr;
            }
          }
        } else {
          liveStreamBubbles.remove();
          liveStreamBubbles = null;
          throw err?.message ? err : Error('Streaming connection dropped. Mind asking again?');
        }
      }
      if (typeof result.reply !== 'string' || !Array.isArray(result.actions)) throw Error('Got a scrambled reply back—mind trying that again?');
    } else if (!result) {
      await new Promise(r => setTimeout(r, 150));
      result = localFridayReply(message);
    }
    if (typingEl && typingEl.parentNode) typingEl.remove();
    const replyTime = nowTime();
    const validActions = [];
    let skippedInvalid = 0;
    for (const raw of (result.actions || [])) {
      try { validActions.push(window.DIARY75FridayActions.validatePlannerAction(raw)); }
      catch { skippedInvalid++; }
    }
    const isTinyAutoLogAction = a => {
      if (!a || a.op === 'delete') return false;
      if (a.collection === 'wellness' && ['create', 'update'].includes(a.op)) return true;
      if (a.collection === 'habits' && ['create', 'complete'].includes(a.op)) return true;
      if (a.collection === 'alarms' && a.op === 'create') return true;
      return false;
    };
    const autoLogActions = validActions.filter(isTinyAutoLogAction);
    const approvalActions = validActions.filter(a => !isTinyAutoLogAction(a));

    let autoLogNote = '';
    if (autoLogActions.length) {
      try {
        undoSnapshot = snapshot();
        undoHabitsSnapshot = window.DIARY75?.readHabits ? JSON.parse(JSON.stringify(window.DIARY75.readHabits())) : [];
        const curExtras = window.DIARY75Extras?.exportExtras ? window.DIARY75Extras.exportExtras() : {};
        undoExtrasSnapshot = JSON.parse(JSON.stringify({
          wellness: curExtras.wellness || {},
          timetable: curExtras.timetable || [],
          studyDecks: curExtras.studyDecks || [],
          alarms: curExtras.alarms || []
        }));
        const autoSummary = [];
        const autoHabits = autoLogActions.filter(a => a.collection === 'habits');
        const autoExtras = autoLogActions.filter(a => a.collection === 'wellness' || a.collection === 'alarms');
        if (autoHabits.length && window.DIARY75FridayActions.applyHabitActions && window.DIARY75?.saveHabits) {
          const hr = window.DIARY75FridayActions.applyHabitActions(undoHabitsSnapshot, autoHabits, localToday());
          window.DIARY75.saveHabits(hr.habits);
          hr.changes.forEach(c => autoSummary.push(c.title || c.label || `habit ${c.op}`));
        }
        if (autoExtras.length && window.DIARY75FridayActions.applyExtraActions && window.DIARY75Extras?.applyExtrasChanges) {
          const er = window.DIARY75FridayActions.applyExtraActions(curExtras, autoExtras, localToday());
          window.DIARY75Extras.applyExtrasChanges(er.state);
          er.changes.forEach(c => autoSummary.push(c.title || c.label || `${c.collection} updated`));
        }
        if (autoSummary.length) {
          autoLogNote = `\n\n_Auto-logged: ${autoSummary.join(' · ')} (tap Undo anytime)_`;
          lastUndoLabel = `Undo ${autoSummary.length} auto-log${autoSummary.length === 1 ? '' : 's'}`;
          if ($f('fridayUndo')) {
            $f('fridayUndo').disabled = false;
            $f('fridayUndo').textContent = `↶ ${lastUndoLabel}`;
          }
          window.dispatchEvent(new CustomEvent('diary75:data-changed'));
        }
      } catch {
        // If auto-log ever fails, fall back cleanly to approval list
        approvalActions.unshift(...autoLogActions);
      }
    }

    const remembered = applyMemoryUpdates(result.memoryUpdates || []);
    const memNote = remembered.length ? `\n\n_Memory synced: ${remembered.join(' · ')}_` : '';
    const finalReply = (skippedInvalid
      ? `${result.reply}\n\n(${skippedInvalid} malformed proposed action${skippedInvalid === 1 ? ' was' : 's'} skipped for safety.)`
      : result.reply) + memNote + autoLogNote;
    if (liveStreamBubbles) {
      liveStreamBubbles.finalize(finalReply);
    } else {
      bubble('FRIDAY', finalReply, replyTime);
    }
    if (callModeActive) {
      updateCallCaptions('assistant', result.reply);
      recordCallTurn('assistant', result.reply);
    }
    const handledBySentenceStream = sentenceTts ? sentenceTts.finish(result.reply) : false;
    if (!handledBySentenceStream) {
      speakFridayReply(result.reply, isVoiceTurn);
    }
    renderFollowUps(result.followUps || []);
    history.push({ role: 'assistant', text: finalReply, time: replyTime });
    saveHistory(history);
    window.DIARY75Sync?.pushExtrasNow?.();
    pending = approvalActions.length ? approvalActions : null;
    renderProposal(approvalActions);
  } catch (error) {
    if (typingEl && typingEl.parentNode) typingEl.remove();
    const rawErr = String(error?.message || '');
    const messageText = error.name === 'AbortError'
      ? "Sorry, I got held up on the line for a second—mind nudging me again?"
      : /Settings > Secrets|API key/i.test(rawErr)
        ? rawErr
        : /HTTP client error|Failed to fetch|NetworkError/i.test(rawErr)
          ? "Ugh, my connection blinked right as I was replying. Try sending that again in a second?"
          : (rawErr || "My connection hiccuped for a sec—mind trying that again?");
    const errTime = nowTime();
    bubble('FRIDAY', messageText, errTime);
    if (callModeActive) updateCallCaptions('assistant', messageText);
    const failed = readHistory();
    failed.push({ role: 'assistant', text: messageText, time: errTime });
    saveHistory(failed);
  } finally {
    isSending = false;
    if (button) { button.disabled = false; button.textContent = 'Send'; }
    if (qbutton) { qbutton.disabled = false; qbutton.textContent = 'Send'; }
    if (callModeActive) syncVoiceControlsUI();
    renderFridayContext();
  }
});

async function fetchFridayStream(payload, token, onDelta, timeoutMs = 36000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('FRIDAY stream timed out.')), timeoutMs);
  try {
    const res = await fetch('/api/friday/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const err = new Error(errBody.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    const reader = res.body?.getReader();
    if (!reader) throw new Error('No stream body');
    const decoder = new TextDecoder();
    let buffer = '';
    let result = null;
    let accumulated = '';
    let currentEvent = 'message';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) { currentEvent = 'message'; continue; }
        if (trimmed.startsWith('event:')) {
          currentEvent = trimmed.slice(6).trim();
          continue;
        }
        if (trimmed.startsWith('data:')) {
          const raw = trimmed.slice(5).trim();
          if (!raw) continue;
          let data;
          try {
            data = JSON.parse(raw);
          } catch {
            continue;
          }
          if (currentEvent === 'error' || data.error) {
            throw new Error(data.error || 'Streaming error');
          }
          if (currentEvent === 'result' || typeof data.reply === 'string') {
            if (typeof data.reply === 'string') result = data;
          } else if (typeof data.text === 'string' && data.text) {
            accumulated += data.text;
            onDelta(accumulated);
          }
        }
      }
    }
    if (result) return result;
    if (accumulated.trim()) return { reply: accumulated.trim(), actions: [], memoryUpdates: [], followUps: [] };
    throw new Error('Stream ended without reply.');
  } finally {
    clearTimeout(timer);
  }
}

async function applySelectedActions(selected) {
  if (!selected.length) return;
  const destructive = selected.some(a => a.op === 'delete');
  const summary = selected.map(a => `${a.op} ${a.collection}: ${a.title || a.id}`).join('\n');
  const ok = window.diaryConfirm
    ? await window.diaryConfirm(`Apply these changes to your planner?\n\n${summary}${destructive ? '\n\nThis includes deletion(s).' : ''}`, { title: 'Approve FRIDAY changes', confirmLabel: 'Apply' })
    : confirm(`Apply these changes to your planner?\n\n${summary}${destructive ? '\n\nThis includes deletion(s).' : ''}`);
  if (!ok) return;
  try {
    undoSnapshot = snapshot();
    undoHabitsSnapshot = window.DIARY75?.readHabits ? JSON.parse(JSON.stringify(window.DIARY75.readHabits())) : [];
    const curExtrasSnap = window.DIARY75Extras?.exportExtras ? window.DIARY75Extras.exportExtras() : {};
    undoExtrasSnapshot = JSON.parse(JSON.stringify({
      wellness: curExtrasSnap.wellness || {},
      timetable: curExtrasSnap.timetable || [],
      studyDecks: curExtrasSnap.studyDecks || [],
      alarms: curExtrasSnap.alarms || []
    }));
    const extraCollections = ['wellness', 'timetable', 'studyDecks', 'alarms'];
    const habitActions = selected.filter(a => a.collection === 'habits');
    const extraActions = selected.filter(a => extraCollections.includes(a.collection));
    const nonHabitActions = selected.filter(a => !extraCollections.includes(a.collection) && a.collection !== 'habits');
    const result = window.DIARY75FridayActions.applyPlannerActions(undoSnapshot, nonHabitActions);
    let habitChanges = [];
    if (habitActions.length && window.DIARY75FridayActions.applyHabitActions && window.DIARY75?.saveHabits) {
      const hr = window.DIARY75FridayActions.applyHabitActions(undoHabitsSnapshot, habitActions, localToday());
      window.DIARY75.saveHabits(hr.habits);
      habitChanges = hr.changes;
    }
    let extraChanges = [];
    if (extraActions.length && window.DIARY75FridayActions.applyExtraActions && window.DIARY75Extras) {
      const curExtras = window.DIARY75Extras.exportExtras ? window.DIARY75Extras.exportExtras() : {};
      const er = window.DIARY75FridayActions.applyExtraActions(curExtras, extraActions, localToday());
      if (window.DIARY75Extras.applyExtrasChanges) {
        window.DIARY75Extras.applyExtrasChanges(er.state);
      }
      extraChanges = er.changes;
    }
    if (nonHabitActions.length) {
      window.DIARY75.replaceData(result.data);
      for (const c of result.changes) {
        if (c.op === 'deleted' && ['tasks', 'events', 'assessments'].includes(c.collection)) {
          window.dispatchEvent(new CustomEvent('diary75:item-deleted', { detail: { collection: c.collection, id: c.id } }));
        }
      }
    }
    // Verify applied changes & updated field values against live planner data
    const live = window.DIARY75.getData();
    const verifiedPlanner = result.changes.filter((c, i) => {
      const list = live[c.collection] || [];
      if (c.op === 'deleted') return !list.some(x => x.id === c.id);
      const found = list.find(x => x.id === c.id);
      if (!found) return false;
      if (c.op === 'completed') return c.collection === 'goals' ? found.progress === 100 : Boolean(found.done);
      const src = nonHabitActions[i];
      if (src?.op === 'update') {
        if (src.date && found.date !== src.date) return false;
        if (src.title && (found.title !== src.title && found.name !== src.title)) return false;
        if (src.priority && found.priority !== src.priority) return false;
      }
      return true;
    }).length;
    const totalChanges = result.changes.length + habitChanges.length + extraChanges.length;
    const verifiedTotal = verifiedPlanner + habitChanges.length + extraChanges.length;
    if (result.changes.length) {
      const last = result.changes[result.changes.length - 1];
      if (last.op !== 'deleted') lastMentioned = { collection: last.collection, id: last.id };
    }
    lastUndoLabel = `Undo ${totalChanges} change${totalChanges === 1 ? '' : 's'}`;
    if ($f('fridayUndo')) {
      $f('fridayUndo').disabled = false;
      $f('fridayUndo').textContent = `↶ ${lastUndoLabel}`;
    }
    bubble('FRIDAY', verifiedTotal === totalChanges
      ? `Done and verified (${verifiedTotal}/${totalChanges} saved to your planner). You can undo this batch anytime with one tap.`
      : `Applied ${totalChanges} change(s), verified ${verifiedTotal}/${totalChanges}. Please refresh or review your planner before continuing.`);
    pending = null;
    renderProposal([]);
  } catch (error) {
    if (undoSnapshot) {
      try { window.DIARY75.replaceData(undoSnapshot); } catch {}
    }
    if (undoHabitsSnapshot && window.DIARY75?.saveHabits) {
      try { window.DIARY75.saveHabits(undoHabitsSnapshot); } catch {}
    }
    if (undoExtrasSnapshot && window.DIARY75Extras?.applyExtrasChanges) {
      try { window.DIARY75Extras.applyExtrasChanges(undoExtrasSnapshot); } catch {}
    }
    bubble('FRIDAY', `Nothing was saved: ${error.message}`);
  }
}

$f('fridayApply')?.addEventListener('click', () => {
  if (!pending?.length) return;
  const checks = [...document.querySelectorAll('.proposal-check')];
  const selected = checks.length
    ? pending.filter((_, i) => checks[i]?.checked)
    : pending;
  applySelectedActions(selected);
});

$f('fridayQuickApply')?.addEventListener('click', () => {
  if (!pending?.length) return;
  const checks = [...document.querySelectorAll('.quick-proposal-check')];
  const selected = checks.length
    ? pending.filter((_, i) => checks[i]?.checked)
    : pending;
  applySelectedActions(selected);
});

$f('fridayQuickCancel')?.addEventListener('click', () => {
  pending = null;
  renderProposal([]);
  bubble('FRIDAY', 'No changes made.');
});

$f('fridayQuickForm')?.addEventListener('submit', e => {
  e.preventDefault();
  const qp = $f('fridayQuickPrompt');
  const text = qp?.value.trim();
  if (!text) return;
  const full = $f('fridayPrompt');
  const form = $f('fridayForm');
  if (full && form) {
    full.value = text;
    if (qp) qp.value = '';
    form.requestSubmit();
  }
});

$f('fridayCancel')?.addEventListener('click', () => {
  pending = null;
  renderProposal([]);
  bubble('FRIDAY', 'No changes made.');
});

$f('fridayUndo')?.addEventListener('click', async () => {
  if (!undoSnapshot && !undoHabitsSnapshot && !undoExtrasSnapshot) return;
  const ok = window.diaryConfirm
    ? await window.diaryConfirm('Undo the last FRIDAY change batch?', { title: 'Undo FRIDAY changes', confirmLabel: 'Undo' })
    : confirm('Undo the last FRIDAY change batch?');
  if (!ok) return;
  if (undoSnapshot) {
    const current = snapshot();
    const prev = undoSnapshot;
    window.DIARY75.replaceData(prev);
    // Clear tombstones for items restored by undo so next cloud sync preserves them.
    for (const col of ['tasks', 'events', 'assessments']) {
      const currentIds = new Set((current[col] || []).map(x => x.id));
      for (const item of (prev[col] || [])) {
        if (!currentIds.has(item.id)) {
          window.dispatchEvent(new CustomEvent('diary75:item-restored', { detail: { collection: col, id: item.id } }));
        }
      }
    }
  }
  if (undoHabitsSnapshot && window.DIARY75?.saveHabits) {
    window.DIARY75.saveHabits(undoHabitsSnapshot);
  }
  if (undoExtrasSnapshot && window.DIARY75Extras?.applyExtrasChanges) {
    window.DIARY75Extras.applyExtrasChanges(undoExtrasSnapshot);
  }
  undoSnapshot = null;
  undoHabitsSnapshot = null;
  undoExtrasSnapshot = null;
  lastUndoLabel = '';
  if ($f('fridayUndo')) {
    $f('fridayUndo').disabled = true;
    $f('fridayUndo').textContent = '↶ Undo last FRIDAY change';
  }
  bubble('FRIDAY', 'The last approved change batch has been undone.');
});

$f('fridayWebSearchBtn')?.addEventListener('click', async () => {
  if (isSending) return;
  if (!isSignedIn() || !window.DIARY75?.getIdToken) {
    syncAuthGate();
    if (typeof window.toast === 'function') window.toast('Sign in to use FRIDAY web search.');
    return;
  }
  const input = $f('fridayPrompt');
  const query = input?.value.trim() || '';
  if (!query) {
    if (typeof window.toast === 'function') window.toast('Type a question first, then tap ⊕ Web.');
    input?.focus();
    return;
  }
  unlockAudioPlayer();
  isSending = true;
  const webBtn = $f('fridayWebSearchBtn');
  const sendBtn = $f('fridaySend');
  if (webBtn) { webBtn.disabled = true; webBtn.textContent = 'Searching…'; }
  if (sendBtn) sendBtn.disabled = true;
  const userTime = nowTime();
  bubble('YOU', `⊕ Web: ${query}`, userTime);
  const history = readHistory();
  history.push({ role: 'user', text: `⊕ Web: ${query}`, time: userTime });
  saveHistory(history);
  if (input) { input.value = ''; input.style.height = 'auto'; }
  const typingEl = showTypingBubble();
  try {
    const city = window.DIARY75Companion?.getNextPrayer?.()?.city || '';
    const doSearch = async (refresh) => {
      const token = await window.DIARY75.getIdToken(refresh);
      return fetchJsonWithTimeout('/api/friday/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ query, today: localToday(), city }),
      }, 45000);
    };
    let data;
    try {
      data = await doSearch(false);
    } catch (e) {
      if (Number(e?.status) === 401) data = await doSearch(true);
      else throw e;
    }
    if (typingEl?.parentNode) typingEl.remove();
    const replyTime = nowTime();
    bubble('FRIDAY', data.reply, replyTime, data.sources || []);
    const updated = readHistory();
    updated.push({ role: 'assistant', text: data.reply, time: replyTime });
    saveHistory(updated);
    speakFridayReply(data.reply, false);
  } catch (err) {
    if (typingEl?.parentNode) typingEl.remove();
    bubble('FRIDAY', err?.message || 'Web search hiccuped—mind trying again?');
  } finally {
    isSending = false;
    if (webBtn) { webBtn.disabled = false; webBtn.textContent = '⊕ Web'; }
    if (sendBtn) sendBtn.disabled = false;
  }
});

/* ===== Proactive FRIDAY Nudges & 1-Tap Weekly Triage ===== */
const NUDGE_DISMISS_KEY = 'diary75_friday_nudge_dismissed';
const PRAYER_TOAST_KEY = 'diary75_friday_prayer_toast';

function parseClockMinutes(timeStr) {
  const m = String(timeStr || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function computeProactiveNudge() {
  const data = window.DIARY75?.getData?.();
  if (!data) return null;
  const a = computeFridayAnalytics();
  const nextPrayer = window.DIARY75Companion?.getNextPrayer?.() || null;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  if (nextPrayer?.time && nextPrayer?.label) {
    const targetMin = parseClockMinutes(nextPrayer.time);
    const diff = targetMin !== null ? targetMin - nowMin : null;
    if (diff !== null && diff >= 4 && diff <= 35) {
      return {
        id: `prayer_${nextPrayer.label}_${localToday()}`,
        kicker: `Next prayer · ${nextPrayer.label} at ${nextPrayer.time}`,
        text: `Heads up—${nextPrayer.label} is in ${diff} min (${nextPrayer.time}). Want me to keep that window calm or pause focus cleanly?`,
        actionLabel: 'Set backup alarm',
        showTriage: a.stalledGoals >= 3 || a.overdueCount >= 3,
        onAction: () => {
          window.DIARY75Friday?.askPrompt?.(`Heads up, ${nextPrayer.label} is at ${nextPrayer.time}. Help me wrap what I am doing now with a calm buffer and set a prayer backup alarm if helpful.`);
        }
      };
    }
  }

  if (a.nudgeSignals?.zeroWorkouts7d && a.nudgeSignals?.zeroFocus7d) {
    return {
      id: `drift_${localToday()}`,
      kicker: 'FRIDAY gentle nudge',
      text: 'Zero workouts and zero focus timers logged this week—want me to slot a tiny 20-minute reset today?',
      actionLabel: 'Plan 20m reset',
      showTriage: a.stalledGoals >= 2 || a.overdueCount >= 2,
      onAction: () => {
        window.DIARY75Friday?.askPrompt?.('I have zero workouts and zero focus sessions logged this week. Pick one gentle 20-minute slot today (clear of prayer times) and propose a workout + focus step.');
      }
    };
  }

  if (a.stalledGoals >= 3 || a.overdueCount >= 3) {
    return {
      id: `triage_${localToday()}`,
      kicker: 'FRIDAY cleanup pitch',
      text: `${a.stalledGoals} stalled goals & ${a.overdueCount} overdue tasks sitting open—let me triage the clutter so only your real priorities stay active.`,
      actionLabel: '🧹 1-tap Weekly triage',
      showTriage: false,
      onAction: () => runOneTapWeeklyTriage()
    };
  }

  const hr = now.getHours();
  if (hr >= 5 && hr < 12) {
    const dueToday = (data.tasks || []).filter(t => !t.done && t.date === localToday()).length;
    return {
      id: `morning_${localToday()}`,
      kicker: 'Morning rundown',
      text: dueToday
        ? `Morning! You have ${dueToday} priority item${dueToday === 1 ? '' : 's'} today${nextPrayer ? ` and ${nextPrayer.label} at ${nextPrayer.time}` : ''}. Want your crisp top-3 game plan?`
        : "Morning! Today's page is wide open—want a 2-minute game plan around your Uni deadlines and prayer rhythm?",
      actionLabel: 'Morning briefing',
      showTriage: a.stalledGoals >= 2,
      onAction: () => window.DIARY75Friday?.askGamePlan?.()
    };
  }
  return null;
}

let activeNudgeObj = null;
function renderProactiveNudge() {
  const banner = $f('fridayNudgeBanner');
  if (!banner) return;
  const nudge = computeProactiveNudge();
  let dismissed = {};
  try { dismissed = JSON.parse(localStorage.getItem(NUDGE_DISMISS_KEY) || '{}'); } catch {}
  if (!nudge || dismissed[nudge.id]) {
    banner.hidden = true;
    activeNudgeObj = null;
    return;
  }
  activeNudgeObj = nudge;
  if ($f('fridayNudgeKicker')) $f('fridayNudgeKicker').textContent = nudge.kicker;
  if ($f('fridayNudgeText')) $f('fridayNudgeText').textContent = nudge.text;
  if ($f('fridayNudgeAction')) $f('fridayNudgeAction').textContent = nudge.actionLabel;
  if ($f('fridayNudgeTriageBtn')) $f('fridayNudgeTriageBtn').hidden = !nudge.showTriage;
  banner.hidden = false;
}

function checkProactivePrayerToast() {
  const nextPrayer = window.DIARY75Companion?.getNextPrayer?.() || null;
  if (!nextPrayer?.time || !nextPrayer?.label) return;
  const now = new Date();
  const diff = parseClockMinutes(nextPrayer.time) - (now.getHours() * 60 + now.getMinutes());
  if (diff < 5 || diff > 20) return;
  const key = `${nextPrayer.label}_${localToday()}`;
  try {
    const sent = JSON.parse(localStorage.getItem(PRAYER_TOAST_KEY) || '{}');
    if (sent[key]) return;
    sent[key] = Date.now();
    localStorage.setItem(PRAYER_TOAST_KEY, JSON.stringify(sent));
  } catch {}
  window.toast?.(`🕌 ${nextPrayer.label} in ${diff}m (${nextPrayer.time}) — wrap up cleanly for wudu & prayer.`);
}

function runOneTapWeeklyTriage() {
  if (!isSignedIn()) {
    window.toast?.('Sign in first so FRIDAY can prepare your weekly triage.');
    window.go?.('friday');
    $f('fridayLockGoogleBtn')?.focus?.();
    return;
  }
  const data = window.DIARY75?.getData?.();
  if (!data) return;
  const tKey = localToday();
  const addDays = window.DIARY75Core?.addLocalDays || (d => d);
  const actions = [];
  const notes = [];

  // 1. Focus top 3 active goals and pause excess stalled goals (<25%)
  const activeGoals = (data.goals || [])
    .filter(g => g.status !== 'Done' && g.status !== 'Paused')
    .sort((a, b) => (Number(b.progress) || 0) - (Number(a.progress) || 0));
  const keepTop3 = activeGoals.slice(0, 3);
  const excessStalled = activeGoals.slice(3).filter(g => (Number(g.progress) || 0) < 25).slice(0, 10);
  for (const g of excessStalled) {
    actions.push({ op: 'update', collection: 'goals', id: g.id, status: 'Paused' });
  }
  if (excessStalled.length) {
    notes.push(`Pause **${excessStalled.length}** extra stalled goal${excessStalled.length === 1 ? '' : 's'} so your Top 3 stay front & center (${keepTop3.map(g => g.title).join(', ') || 'clean slate'}).`);
  }

  // 2. Rescue up to 3 high/urgent overdue tasks into today, and clear stale done tasks older than 14d
  const overdueOpen = (data.tasks || []).filter(t => !t.done && t.date && t.date < tKey)
    .sort((a, b) => (a.priority === 'High' ? 0 : 1) - (b.priority === 'High' ? 0 : 1))
    .slice(0, 4);
  for (const t of overdueOpen) {
    actions.push({ op: 'update', collection: 'tasks', id: t.id, date: tKey });
  }
  if (overdueOpen.length) {
    notes.push(`Pull **${overdueOpen.length}** overdue task${overdueOpen.length === 1 ? '' : 's'} onto today's page.`);
  }

  const staleDoneCutoff = addDays(tKey, -14);
  const staleDone = (data.tasks || []).filter(t => t.done && t.date && t.date < staleDoneCutoff).slice(0, 6);
  for (const t of staleDone) {
    actions.push({ op: 'delete', collection: 'tasks', id: t.id });
  }
  if (staleDone.length) {
    notes.push(`Archive **${staleDone.length}** completed task${staleDone.length === 1 ? '' : 's'} older than 2 weeks.`);
  }

  // 3. Zero-workout week check
  const a = computeFridayAnalytics();
  if (a.nudgeSignals?.zeroWorkouts7d && !hasDuplicate(data, 'tasks', '20-min movement reset', tKey)) {
    actions.push({ op: 'create', collection: 'tasks', title: '20-min movement reset', date: tKey, category: 'Wellness', priority: 'Normal', notes: 'Gentle reset drafted by FRIDAY Weekly Triage.' });
    notes.push('Add one gentle **20-min movement reset** for today.');
  }

  window.go?.('friday');
  if (!actions.length) {
    bubble('FRIDAY', "Honestly? Your board is already spotless—no dead goals or overdue pileups to sweep! Focus on your top priority and protect your peace.");
    return;
  }
  pending = actions;
  renderProposal(actions);
  bubble('FRIDAY', `Here is your **1-tap Weekly Triage** plan:\n${notes.map(n => `• ${n}`).join('\n')}\n\nUncheck anything you want to keep as-is, then tap **Approve selected** below.`);
  $f('fridayProposal')?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
}

$f('fridayNudgeAction')?.addEventListener('click', () => activeNudgeObj?.onAction?.());
$f('fridayNudgeTriageBtn')?.addEventListener('click', () => runOneTapWeeklyTriage());
$f('fridayTriageBtn')?.addEventListener('click', () => runOneTapWeeklyTriage());
$f('fridayNudgeDismiss')?.addEventListener('click', () => {
  if (!activeNudgeObj) return;
  try {
    const dismissed = JSON.parse(localStorage.getItem(NUDGE_DISMISS_KEY) || '{}');
    dismissed[activeNudgeObj.id] = Date.now();
    localStorage.setItem(NUDGE_DISMISS_KEY, JSON.stringify(dismissed));
  } catch {}
  if ($f('fridayNudgeBanner')) $f('fridayNudgeBanner').hidden = true;
});

if (window.DIARY75Friday) {
  window.DIARY75Friday.runWeeklyTriage = runOneTapWeeklyTriage;
  window.DIARY75Friday.refreshProactiveNudge = renderProactiveNudge;
}

renderProactiveNudge();
window.addEventListener('diary75:data-changed', renderProactiveNudge);
window.addEventListener('diary75:auth-changed', renderProactiveNudge);
setInterval(() => {
  renderProactiveNudge();
  checkProactivePrayerToast();
}, 90000);
setTimeout(checkProactivePrayerToast, 4000);
