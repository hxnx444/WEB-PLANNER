const $f = id => document.getElementById(id);
let pending = null, undoSnapshot = null, undoHabitsSnapshot = null, undoExtrasSnapshot = null, undoYearRingSnapshot = null, lastUndoLabel = '', lastMentioned = null, builtInAiReady = false;
const isSignedIn = () => Boolean(window.DIARY75?.getUid?.());
const historyKey = () => `diary75_friday_history_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const threadsKey = () => `diary75_friday_threads_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const activeThreadKey = () => `diary75_friday_active_thread_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const deletedThreadsKey = () => `diary75_friday_deleted_threads_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const memoryKey = () => `diary75_friday_memory_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const memoryMetaKey = () => `diary75_friday_memory_meta_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const memoryArchiveKey = () => `diary75_friday_memory_archive_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const speakKey = () => `diary75_friday_speak_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const MODE_KEY = 'diary75_friday_mode';
const endpointKey = 'diary75_friday_endpoint';
const endpoint = () => {
  const raw = String(localStorage.getItem(endpointKey) || '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && isLocal)) return parsed.toString();
  } catch {}
  return '';
};
const apiUrl = (pathname) => window.DIARY75Core?.fridayApiUrl ? window.DIARY75Core.fridayApiUrl(pathname) : pathname;
const isBackendOriginMissing = () => !endpoint() && Boolean(window.DIARY75Core?.isBackendOriginMissing?.());
const isWorkerBackend = () => Boolean(lastServerStatus?.workerMode || lastServerStatus?.mode === 'worker');
const isWorkerVoiceTurnMode = () => Boolean(isWorkerBackend() || lastServerStatus?.liveVoiceReady === false);
const isWorkerRouteUnsupported = (feature) => {
  if (!lastServerStatus) return false;
  if (feature === 'search') return Boolean(isWorkerBackend() || lastServerStatus.searchReady === false);
  if (feature === 'connectors') return lastServerStatus.connectorsReady === true ? false : Boolean(isWorkerBackend() || lastServerStatus.connectorsReady === false);
  if (feature === 'transcribe') return Boolean(isWorkerBackend() || lastServerStatus.transcribeReady === false);
  if (feature === 'analyzeFile') return Boolean(isWorkerBackend() || lastServerStatus.analyzeFileReady === false);
  if (feature === 'liveVoice') return Boolean(isWorkerBackend() || lastServerStatus.liveVoiceReady === false);
  return isWorkerBackend();
};
const wsEndpoint = (pathname) => {
  if (window.DIARY75Core?.fridayWsUrl) return window.DIARY75Core.fridayWsUrl(pathname);
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}${pathname}`;
};
const makeMessageId = () => `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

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
let memoryArchiveCache = null;
function hydrateArchiveFromIdb() {
  const st = window.DIARY75Storage;
  if (!isSignedIn() || !st?.idbGet) return;
  const k = memoryArchiveKey();
  st.idbGet(k).then((val) => {
    if (Array.isArray(val) && val.length) {
      memoryArchiveCache = val.slice(0, 240);
      return;
    }
    try {
      const legacy = JSON.parse(localStorage.getItem(k) || '[]');
      if (Array.isArray(legacy) && legacy.length) {
        memoryArchiveCache = legacy.slice(0, 240);
        st.idbSet(k, memoryArchiveCache).then((ok) => {
          if (ok) try { localStorage.removeItem(k); } catch {}
        });
      }
    } catch {}
  });
}
function readMemoryArchive() {
  if (!isSignedIn()) return [];
  if (Array.isArray(memoryArchiveCache)) return memoryArchiveCache.slice(0, 240);
  try {
    const v = JSON.parse(localStorage.getItem(memoryArchiveKey()) || '[]');
    return Array.isArray(v) ? v.slice(0, 240) : [];
  } catch {
    return [];
  }
}
function saveMemoryArchive(list) {
  if (!isSignedIn()) return [];
  const clean = (Array.isArray(list) ? list : []).slice(0, 240);
  memoryArchiveCache = clean;
  const k = memoryArchiveKey();
  const st = window.DIARY75Storage;
  if (st?.idbSet) {
    st.idbSet(k, clean).then((ok) => {
      if (ok) {
        try { localStorage.removeItem(k); } catch {}
      } else {
        try { localStorage.setItem(k, JSON.stringify(clean)); } catch {}
      }
    });
  } else {
    try { localStorage.setItem(k, JSON.stringify(clean)); } catch {}
  }
  return clean;
}
hydrateArchiveFromIdb();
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

const behaviorKey = () => `diary75_friday_behavior_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const embedCacheKey = () => `diary75_friday_embed_cache_${window.DIARY75?.getUid?.() || 'signed-out'}`;
let embedCacheMem = null;
let lastEmbedWarmAt = 0;

function readBehaviorProfile() {
  if (!isSignedIn()) return { approved: {}, dismissed: {}, totalApproved: 0, totalDismissed: 0, totalUndone: 0, byHour: {}, lastUpdated: 0 };
  try {
    const v = JSON.parse(localStorage.getItem(behaviorKey()) || '{}');
    return {
      approved: v.approved && typeof v.approved === 'object' ? v.approved : {},
      dismissed: v.dismissed && typeof v.dismissed === 'object' ? v.dismissed : {},
      totalApproved: Number(v.totalApproved) || 0,
      totalDismissed: Number(v.totalDismissed) || 0,
      totalUndone: Number(v.totalUndone) || 0,
      byHour: v.byHour && typeof v.byHour === 'object' ? v.byHour : {},
      lastUpdated: Number(v.lastUpdated) || 0
    };
  } catch {
    return { approved: {}, dismissed: {}, totalApproved: 0, totalDismissed: 0, totalUndone: 0, byHour: {}, lastUpdated: 0 };
  }
}
function saveBehaviorProfile(profile) {
  if (!isSignedIn()) return;
  try { localStorage.setItem(behaviorKey(), JSON.stringify(profile || {})); } catch {}
}
function recordProposalFeedback(actions, outcome = 'approved') {
  if (!isSignedIn() || !Array.isArray(actions) || !actions.length) return;
  const p = readBehaviorProfile();
  const bucketMap = outcome === 'dismissed' ? p.dismissed : p.approved;
  for (const a of actions) {
    if (!a || !a.collection) continue;
    const key = `${a.op || 'update'}:${a.collection}`;
    bucketMap[key] = (Number(bucketMap[key]) || 0) + 1;
  }
  if (outcome === 'dismissed') p.totalDismissed += actions.length;
  else p.totalApproved += actions.length;
  const hr = String(new Date().getHours());
  p.byHour[hr] = (Number(p.byHour[hr]) || 0) + 1;
  p.lastUpdated = Date.now();
  saveBehaviorProfile(p);
  for (const a of actions) {
    if (!a || !a.collection) continue;
    logTelemetryEvent({ type: 'proposal_outcome', outcome, collection: a.collection, op: a.op || 'update' });
  }
}
function recordUndoFeedback(count = 1, collection = '') {
  if (!isSignedIn()) return;
  const p = readBehaviorProfile();
  p.totalUndone += Math.max(1, Number(count) || 1);
  p.lastUpdated = Date.now();
  saveBehaviorProfile(p);
  logTelemetryEvent({ type: 'proposal_outcome', outcome: 'undone', collection: collection || 'mixed' });
}

// Functional self-awareness storage (strictly separated from user memories & per-UID isolated)
const selfModelApi = () => window.DIARY75FridaySelfModel || null;
const telemetryKey = () => `diary75_friday_telemetry_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const backlogKey = () => `diary75_friday_backlog_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const devHistoryKey = () => `diary75_friday_devhist_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const lessonsKey = () => `diary75_friday_lessons_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const deletedLessonsKey = () => `diary75_friday_deleted_lessons_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const emitContinuityChanged = () => {
  try { window.dispatchEvent(new CustomEvent('diary75:continuity-changed')); } catch {}
};
let backendProbed = false;
let lastServerStatus = null;
let lastServerProbeAt = 0;
let lastMicPermission = 'unknown';
let lastSwActive = null;
let lastEvaluationAt = 0;
let lastProactiveEvalAt = 0;
let selfSheetOpen = false;
let selfSheetTab = 'systems';
let lastSelfNotice = '';
let githubRepoStatus = null;
let githubRepairHistory = [];
let githubStatusBusy = false;

function readTelemetryEvents() {
  if (!isSignedIn()) return [];
  try {
    const v = JSON.parse(localStorage.getItem(telemetryKey()) || '[]');
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}
function logTelemetryEvent(rawEvent) {
  const api = selfModelApi();
  if (!isSignedIn() || !api) return;
  try {
    const next = api.appendTelemetryEvent(readTelemetryEvents(), rawEvent, Date.now());
    localStorage.setItem(telemetryKey(), JSON.stringify(next));
  } catch {}
}
function clearTelemetryEvents() {
  if (!isSignedIn()) return;
  try { localStorage.removeItem(telemetryKey()); } catch {}
}
function readBacklog() {
  if (!isSignedIn()) return [];
  try {
    const v = JSON.parse(localStorage.getItem(backlogKey()) || '[]');
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}
function saveBacklog(list, silent = false) {
  if (!isSignedIn()) return;
  const clean = (Array.isArray(list) ? list : []).slice(0, 20);
  try { localStorage.setItem(backlogKey(), JSON.stringify(clean)); } catch {}
  if (!silent) emitContinuityChanged();
}
function readUserDevHistory() {
  if (!isSignedIn()) return [];
  try {
    const v = JSON.parse(localStorage.getItem(devHistoryKey()) || '[]');
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}
function saveUserDevHistory(list, silent = false) {
  if (!isSignedIn()) return;
  const clean = (Array.isArray(list) ? list : []).slice(0, 25);
  try { localStorage.setItem(devHistoryKey(), JSON.stringify(clean)); } catch {}
  if (!silent) emitContinuityChanged();
}
function readLessons() {
  if (!isSignedIn()) return [];
  try {
    const v = JSON.parse(localStorage.getItem(lessonsKey()) || '[]');
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}
function saveLessons(list, silent = false) {
  if (!isSignedIn()) return;
  const clean = (Array.isArray(list) ? list : []).slice(0, 40);
  try { localStorage.setItem(lessonsKey(), JSON.stringify(clean)); } catch {}
  if (!silent) emitContinuityChanged();
}
function readDeletedLessons() {
  if (!isSignedIn()) return {};
  try {
    const v = JSON.parse(localStorage.getItem(deletedLessonsKey()) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch { return {}; }
}
function saveDeletedLessons(map) {
  if (!isSignedIn()) return;
  const entries = Object.entries(map && typeof map === 'object' ? map : {})
    .filter(([, ts]) => Number.isFinite(Number(ts)) && Number(ts) > 0)
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, 40);
  try { localStorage.setItem(deletedLessonsKey(), JSON.stringify(Object.fromEntries(entries))); } catch {}
}
async function queryMicAndSwState() {
  try {
    if (navigator.permissions?.query) {
      const st = await navigator.permissions.query({ name: 'microphone' });
      lastMicPermission = st?.state || 'unknown';
    }
  } catch {
    lastMicPermission = 'unknown';
  }
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      lastSwActive = Boolean(reg?.active);
    } else {
      lastSwActive = false;
    }
  } catch {
    lastSwActive = null;
  }
}
function evaluateSelfModelNow(forceRefresh = false) {
  const api = selfModelApi();
  if (!api) return null;
  const now = Date.now();
  const events = readTelemetryEvents();
  const metrics = api.computeMetrics(events, 7, now);
  const memList = readMemory();
  const lessons = readLessons();
  const memoryStats = {
    count: memList.length,
    cap: window.DIARY75FridayMemory?.MAX_MEMORIES || 80,
    lessonsCount: lessons.length,
  };
  const syncState = window.DIARY75Integrations?.getSyncState?.() || null;
  const activeGoals = (window.DIARY75?.getData?.()?.goals || [])
    .filter(g => g && g.status !== 'Done' && g.status !== 'Paused')
    .slice(0, 3)
    .map(g => g.title);
  const live = captureLiveAwareness();
  const backlog = readBacklog();
  const model = api.buildSelfModel({
    now,
    online: navigator.onLine !== false,
    backendChecked: backendProbed,
    backendOk: Boolean(lastServerStatus),
    serverStatus: lastServerStatus,
    workerOverride: Boolean(endpoint()),
    apiOrigin: window.DIARY75Core?.resolveApiOrigin?.() || '',
    apiOriginMissing: isBackendOriginMissing(),
    syncState,
    metrics,
    micPermission: lastMicPermission,
    memoryStats,
    swActive: lastSwActive,
    connectorsCount: isSignedIn() ? readConnectors().filter(c => c.enabled).length : 0,
    liveWsState: liveWs ? (liveWs.readyState === 1 ? 'open' : liveWs.readyState === 0 ? 'connecting' : 'closed') : 'idle',
    streamInFlight: Boolean(activeChatAbort),
    ttsPlaying: Boolean(isFridaySpeaking),
    syncInProgress: Boolean(syncState?.syncInProgress),
    focusTimerActive: Boolean(live.focusTimer),
    workoutTimerActive: Boolean(live.workoutTimer),
    activeGoals,
    toneMode: readDecisionMode(),
    telemetryEvents: events,
    userHistory: readUserDevHistory(),
    backlog,
    lastProbeAt: lastServerProbeAt,
  });
  const investigations = api.investigateIssues(metrics, model.operationalState.capabilities, memoryStats, syncState);
  if (isSignedIn() && (forceRefresh || now - lastEvaluationAt > 5 * 60_000)) {
    const updatedBacklog = api.mergeRecommendations(investigations, backlog, now);
    const changed = JSON.stringify(backlog) !== JSON.stringify(updatedBacklog);
    saveBacklog(updatedBacklog, !changed);
    lastEvaluationAt = now;
    return { model, investigations, backlog: updatedBacklog, metrics, lessons };
  }
  return { model, investigations, backlog, metrics, lessons };
}
window.addEventListener('diary75:sync-telemetry', (ev) => {
  const d = ev?.detail || {};
  logTelemetryEvent({
    type: 'sync_result',
    ok: Boolean(d.ok),
    latencyMs: Number(d.latencyMs) || 0,
    extrasFallbackUsed: Boolean(d.extrasFallbackUsed),
    errorCode: d.errorCode || '',
  });
  if (typeof updateFridayStatus === 'function') updateFridayStatus();
});
window.addEventListener('diary75:sync-conflict', (ev) => {
  const d = ev?.detail || {};
  logTelemetryEvent({
    type: 'sync_conflict',
    collection: String(d.collection || '').slice(0, 32),
    count: Number(d.count) || 0,
    resolutions: Array.isArray(d.resolutions) ? d.resolutions.slice(0, 6).join(',') : '',
  });
});
window.addEventListener('diary75:sync-state-changed', () => {
  if (typeof updateFridayStatus === 'function') updateFridayStatus();
});
window.addEventListener('online', () => {
  if (typeof updateFridayStatus === 'function') updateFridayStatus();
});
window.addEventListener('offline', () => {
  if (typeof updateFridayStatus === 'function') updateFridayStatus();
});
function summarizeBehaviorForPrompt() {
  const p = readBehaviorProfile();
  const total = p.totalApproved + p.totalDismissed;
  if (!total && !p.totalUndone) return null;
  const topApproved = Object.entries(p.approved).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k}(${v})`);
  const topDismissed = Object.entries(p.dismissed).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k}(${v})`);
  const activeHours = Object.entries(p.byHour).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([h]) => `${h}:00`);
  return {
    approvalRate: total ? Math.round((p.totalApproved / total) * 100) : 100,
    totalApproved: p.totalApproved,
    totalDismissed: p.totalDismissed,
    undoCount: p.totalUndone,
    preferredOps: topApproved,
    avoidedOps: topDismissed,
    activeHours
  };
}

const LOCAL_VECTOR_DB = 'diary75_local_vectors';
const LOCAL_VECTOR_STORE = 'vectors';
const localVectorIndex = new Map();
let localVectorDbPromise = null;

function openLocalVectorDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (localVectorDbPromise) return localVectorDbPromise;
  localVectorDbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(LOCAL_VECTOR_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(LOCAL_VECTOR_STORE)) {
          const store = db.createObjectStore(LOCAL_VECTOR_STORE, { keyPath: 'id' });
          store.createIndex('byUid', 'uid', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return localVectorDbPromise;
}

function getLocalVectorStats() {
  const uid = window.DIARY75?.getUid?.() || '';
  if (!uid) return { count: 0, geminiCached: 0 };
  const prefix = `${uid}::`;
  let count = 0;
  let geminiCached = 0;
  for (const [k, v] of localVectorIndex.entries()) {
    if (!k.startsWith(prefix)) continue;
    count++;
    if (Array.isArray(v?.vec) && v.vec.length) geminiCached++;
  }
  const memKeys = Object.keys(embedCacheMem || {}).length;
  return { count: Math.max(count, memKeys), geminiCached: Math.max(geminiCached, memKeys) };
}

function updateVectorStatsUi() {
  const el = $f('fridayVectorStatsMeta');
  if (!el) return;
  if (!isSignedIn()) {
    el.textContent = 'Sign in to activate local vector recall & cron alerts';
    return;
  }
  const { count, geminiCached } = getLocalVectorStats();
  el.textContent = count
    ? `${count} vectors indexed locally (${geminiCached} cloud-enriched) · instant recall`
    : 'Local vector index ready · 0ms instant recall';
}

function indexLocalVectorText(text, geminiVec = null, ts = Date.now()) {
  const uid = window.DIARY75?.getUid?.() || '';
  if (!uid) return null;
  const clean = String(text || '').trim().slice(0, 600);
  const k = clean.toLowerCase();
  if (!k) return null;
  const mapKey = `${uid}::${k}`;
  const prev = localVectorIndex.get(mapKey);
  const localVec = prev?.localVec || window.DIARY75FridayMemory?.localSemanticVector?.(clean) || null;
  const vec = Array.isArray(geminiVec) && geminiVec.length ? geminiVec : (prev?.vec || null);
  const entry = { id: mapKey, uid, key: k, vec, localVec, ts };
  localVectorIndex.set(mapKey, entry);
  openLocalVectorDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(LOCAL_VECTOR_STORE, 'readwrite');
      const store = tx.objectStore(LOCAL_VECTOR_STORE);
      store.put(entry);
      const idx = store.index('byUid');
      const allReq = idx.getAll(uid);
      allReq.onsuccess = () => {
        const rows = Array.isArray(allReq.result) ? allReq.result : [];
        if (rows.length > 500) {
          rows.sort((a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0));
          for (const drop of rows.slice(0, rows.length - 500)) {
            store.delete(drop.id);
            localVectorIndex.delete(drop.id);
          }
        }
      };
    } catch {}
  });
  return entry;
}

function indexAllLocalVectors() {
  if (!isSignedIn()) return;
  const now = Date.now();
  for (const m of readMemory().slice(0, 80)) {
    indexLocalVectorText(m, null, now);
  }
  const data = window.DIARY75?.getData?.() || {};
  for (const j of (data.journal || []).slice(-40)) {
    const txt = `${j.title || ''} ${j.body || ''}`.trim().slice(0, 300);
    if (txt) indexLocalVectorText(txt, null, now);
  }
  for (const a of (data.assessments || []).slice(0, 40)) {
    const txt = `${a.subject || ''} ${a.title || ''} ${a.notes || ''}`.trim().slice(0, 300);
    if (txt) indexLocalVectorText(txt, null, now);
  }
  for (const r of (data.resources || []).slice(0, 40)) {
    const txt = `${r.subject || ''} ${r.title || ''} ${r.notes || ''}`.trim().slice(0, 300);
    if (txt) indexLocalVectorText(txt, null, now);
  }
  for (const t of readThreads().slice(0, 12)) {
    for (const m of (t.messages || []).slice(-6)) {
      const txt = `${t.title || ''} ${m.text || ''}`.trim().slice(0, 300);
      if (txt) indexLocalVectorText(txt, null, Number(t.updatedAt) || now);
    }
  }
  updateVectorStatsUi();
}

async function hydrateLocalVectorStore() {
  const uid = window.DIARY75?.getUid?.() || '';
  if (!uid) {
    updateVectorStatsUi();
    return;
  }
  const cache = readEmbedCache();
  for (const [k, v] of Object.entries(cache)) {
    if (v?.vec) indexLocalVectorText(k, v.vec, Number(v.ts) || Date.now());
  }
  const db = await openLocalVectorDb();
  if (db) {
    await new Promise((resolve) => {
      try {
        const tx = db.transaction(LOCAL_VECTOR_STORE, 'readonly');
        const req = tx.objectStore(LOCAL_VECTOR_STORE).index('byUid').getAll(uid);
        req.onsuccess = () => {
          const rows = Array.isArray(req.result) ? req.result : [];
          for (const row of rows) {
            if (!row || !row.key) continue;
            localVectorIndex.set(`${uid}::${row.key}`, row);
            if (Array.isArray(row.vec) && row.vec.length && !cache[row.key]?.vec) {
              cache[row.key] = { vec: row.vec, ts: Number(row.ts) || Date.now() };
            }
          }
          resolve();
        };
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  indexAllLocalVectors();
}

function readEmbedCache() {
  if (!isSignedIn()) return {};
  if (embedCacheMem) return embedCacheMem;
  try {
    const raw = JSON.parse(localStorage.getItem(embedCacheKey()) || '{}');
    embedCacheMem = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    embedCacheMem = {};
  }
  return embedCacheMem;
}
function saveEmbedCache(cacheObj) {
  if (!isSignedIn() || !cacheObj || typeof cacheObj !== 'object') return;
  const entries = Object.entries(cacheObj).filter(([, v]) => v && Array.isArray(v.vec));
  if (entries.length > 120) {
    entries.sort((a, b) => (Number(b[1].ts) || 0) - (Number(a[1].ts) || 0));
    cacheObj = Object.fromEntries(entries.slice(0, 120));
  }
  embedCacheMem = cacheObj;
  try { localStorage.setItem(embedCacheKey(), JSON.stringify(cacheObj)); } catch {}
  for (const [k, v] of entries) {
    indexLocalVectorText(k, v.vec, Number(v.ts) || Date.now());
  }
  updateVectorStatsUi();
}
async function requestEmbeddings(texts, taskType = 'RETRIEVAL_DOCUMENT', token = '') {
  if (!isSignedIn() || !Array.isArray(texts) || !texts.length || navigator.onLine === false) return {};
  const cache = readEmbedCache();
  const cleanTexts = [...new Set(texts.map(t => String(t || '').trim().slice(0, 600)).filter(Boolean))].slice(0, 16);
  const out = {};
  const missing = [];
  for (const t of cleanTexts) {
    const k = t.toLowerCase();
    if (cache[k]?.vec) {
      out[k] = cache[k].vec;
    } else {
      missing.push(t);
    }
  }
  if (!missing.length) return out;
  const tok = token || await window.DIARY75?.getIdToken?.(false).catch(() => '');
  if (!tok) return out;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3200);
  try {
    const res = await fetch(apiUrl('/api/friday/embed'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
      body: JSON.stringify({ texts: missing, taskType }),
      signal: ctrl.signal
    });
    if (!res.ok) return out;
    const data = await res.json().catch(() => ({}));
    const embs = Array.isArray(data.embeddings) ? data.embeddings : [];
    const now = Date.now();
    let dirty = false;
    missing.forEach((orig, idx) => {
      if (Array.isArray(embs[idx]) && embs[idx].length) {
        const k = orig.toLowerCase();
        out[k] = embs[idx];
        cache[k] = { vec: embs[idx], ts: now };
        dirty = true;
      }
    });
    if (dirty) saveEmbedCache(cache);
  } catch {}
  finally {
    clearTimeout(timer);
  }
  return out;
}
async function warmEmbeddingsInBackground(token = '') {
  if (!isSignedIn() || !builtInAiReady || navigator.onLine === false) return;
  const now = Date.now();
  if (now - lastEmbedWarmAt < 30000) return;
  lastEmbedWarmAt = now;
  const cache = readEmbedCache();
  const candidates = [];
  for (const m of readMemory().slice(0, 24)) {
    const k = m.trim().toLowerCase().slice(0, 600);
    if (k && !cache[k]?.vec) candidates.push(m);
  }
  const data = window.DIARY75?.getData?.() || {};
  for (const j of (data.journal || []).slice(-6)) {
    const txt = `${j.title || ''} ${j.body || ''}`.trim().slice(0, 300);
    if (txt && !cache[txt.toLowerCase()]?.vec) candidates.push(txt);
  }
  for (const a of (data.assessments || []).slice(0, 6)) {
    const txt = `${a.subject || ''} ${a.title || ''} ${a.notes || ''}`.trim().slice(0, 300);
    if (txt && !cache[txt.toLowerCase()]?.vec) candidates.push(txt);
  }
  if (!candidates.length) return;
  await requestEmbeddings(candidates.slice(0, 14), 'RETRIEVAL_DOCUMENT', token);
}
function getOpenLoops() {
  if (!isSignedIn()) return [];
  return window.DIARY75FridayMemory?.buildOpenLoops?.(
    window.DIARY75?.getData?.() || {},
    readMemory(),
    readMemoryMeta(),
    localToday()
  ) || [];
}
function recordEpisodicSessionMemory(messages, sourceLabel = 'Chat') {
  if (!isSignedIn() || !Array.isArray(messages) || messages.length < 3) return [];
  const memEngine = window.DIARY75FridayMemory;
  const digest = memEngine?.extractEpisodicDigest?.(messages, localToday(), sourceLabel);
  if (!digest || !digest.fact) return [];
  const existing = readMemory();
  const dLow = digest.fact.toLowerCase();
  if (existing.some(x => x.toLowerCase() === dLow)) return [];
  return applyMemoryUpdates([digest]);
}

const mindStateKey = () => `diary75_friday_mind_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const LIVE_EVENTS_SESSION_KEY = 'diary75_friday_live_events';
let liveEventsMem = null;
let lastNonFridayPage = '';
let lastDataDiffSig = null;

function readConsciousMind() {
  const def = {
    tone: 'sharp & protective',
    workingHypothesis: '',
    unfinishedConcern: '',
    noticedPatterns: [],
    interactionCount: 0,
    lastTurnAt: 0,
    updatedAt: 0
  };
  if (!isSignedIn()) return def;
  try {
    const raw = JSON.parse(localStorage.getItem(mindStateKey()) || '{}');
    return {
      tone: typeof raw.tone === 'string' && raw.tone.trim() ? raw.tone.trim().slice(0, 60) : def.tone,
      workingHypothesis: typeof raw.workingHypothesis === 'string' ? raw.workingHypothesis.trim().slice(0, 180) : '',
      unfinishedConcern: typeof raw.unfinishedConcern === 'string' ? raw.unfinishedConcern.trim().slice(0, 180) : '',
      noticedPatterns: Array.isArray(raw.noticedPatterns) ? raw.noticedPatterns.filter(x => typeof x === 'string' && x.trim()).slice(0, 5) : [],
      interactionCount: Number(raw.interactionCount) || 0,
      lastTurnAt: Number(raw.lastTurnAt) || 0,
      updatedAt: Number(raw.updatedAt) || Number(raw.lastTurnAt) || 0,
      lastRewardUnlocked: raw.lastRewardUnlocked && typeof raw.lastRewardUnlocked === 'object' && raw.lastRewardUnlocked.title
        ? {
            id: String(raw.lastRewardUnlocked.id || '').slice(0, 40),
            title: String(raw.lastRewardUnlocked.title).slice(0, 60),
            milestone: Number(raw.lastRewardUnlocked.milestone) || 0,
            note: String(raw.lastRewardUnlocked.note || '').slice(0, 140),
            unlockedAt: Number(raw.lastRewardUnlocked.unlockedAt) || 0
          }
        : null
    };
  } catch {
    return def;
  }
}
function saveConsciousMind(mind, silent = false) {
  if (!isSignedIn() || !mind) return;
  const payload = { ...mind, updatedAt: Number(mind.updatedAt) || Date.now() };
  try { localStorage.setItem(mindStateKey(), JSON.stringify(payload)); } catch {}
  if (!silent) emitContinuityChanged();
}
function applyMindUpdate(mindUpdate, bumpTurn = false) {
  if (!isSignedIn()) return readConsciousMind();
  const cur = readConsciousMind();
  if (mindUpdate && typeof mindUpdate === 'object') {
    if (typeof mindUpdate.workingHypothesis === 'string' && mindUpdate.workingHypothesis.trim()) {
      cur.workingHypothesis = mindUpdate.workingHypothesis.trim().slice(0, 180);
    }
    if (typeof mindUpdate.unfinishedConcern === 'string' && mindUpdate.unfinishedConcern.trim()) {
      cur.unfinishedConcern = mindUpdate.unfinishedConcern.trim().slice(0, 180);
    }
    if (typeof mindUpdate.tone === 'string' && mindUpdate.tone.trim()) {
      cur.tone = mindUpdate.tone.trim().slice(0, 60);
    }
    if (typeof mindUpdate.noticedPattern === 'string' && mindUpdate.noticedPattern.trim()) {
      const pat = mindUpdate.noticedPattern.trim().slice(0, 120);
      const pLow = pat.toLowerCase();
      cur.noticedPatterns = [pat, ...cur.noticedPatterns.filter(x => x.toLowerCase() !== pLow)].slice(0, 5);
    }
  }
  if (bumpTurn) {
    cur.interactionCount = (Number(cur.interactionCount) || 0) + 1;
    cur.lastTurnAt = Date.now();
  }
  cur.updatedAt = Date.now();
  saveConsciousMind(cur, false);
  if (typeof renderFridayMind === 'function') renderFridayMind();
  return cur;
}

function compactContinuityBacklogItem(item) {
  if (!item || typeof item !== 'object' || !item.id) return null;
  const out = {
    id: String(item.id).slice(0, 64),
    title: String(item.title || '').slice(0, 120),
    severity: String(item.severity || 'P2').slice(0, 8),
    status: String(item.status || 'open').slice(0, 20),
    symptom: String(item.symptom || '').slice(0, 220),
    rootCauseHypothesis: String(item.rootCauseHypothesis || '').slice(0, 200),
    expectedOutcome: String(item.expectedOutcome || '').slice(0, 180),
    actualOutcome: String(item.actualOutcome || '').slice(0, 180),
    createdAt: Number(item.createdAt) || 0,
    updatedAt: Number(item.updatedAt) || 0,
    decidedAt: Number(item.decidedAt) || 0,
    verifiedAt: Number(item.verifiedAt) || 0,
  };
  if (item.baseline && typeof item.baseline === 'object') {
    out.baseline = item.baseline;
  }
  return out;
}

function exportFridayContinuity() {
  if (!isSignedIn()) return null;
  const mind = readConsciousMind();
  const lessons = readLessons().slice(0, 40);
  const deletedLessons = readDeletedLessons();
  const devHistory = readUserDevHistory().slice(0, 25);
  const backlog = readBacklog().slice(0, 20).map(compactContinuityBacklogItem).filter(Boolean);
  return {
    schemaVersion: 1,
    mind: {
      tone: mind.tone,
      workingHypothesis: mind.workingHypothesis,
      unfinishedConcern: mind.unfinishedConcern,
      noticedPatterns: (mind.noticedPatterns || []).slice(0, 5),
      interactionCount: Number(mind.interactionCount) || 0,
      lastTurnAt: Number(mind.lastTurnAt) || 0,
      updatedAt: Number(mind.updatedAt) || 0,
    },
    lessons,
    deletedLessons,
    devHistory,
    backlog,
  };
}

function mergeFridayContinuity(remote) {
  if (!isSignedIn() || !remote || typeof remote !== 'object') return false;
  let changed = false;

  if (remote.mind && typeof remote.mind === 'object') {
    const localMind = readConsciousMind();
    const rMind = remote.mind;
    const rUpdated = Number(rMind.updatedAt || rMind.lastTurnAt || 0);
    const lUpdated = Number(localMind.updatedAt || localMind.lastTurnAt || 0);
    const pickRemote = rUpdated > lUpdated;
    const mergedPatterns = [];
    const seenPat = new Set();
    for (const p of [...(pickRemote ? (rMind.noticedPatterns || []) : (localMind.noticedPatterns || [])), ...(pickRemote ? (localMind.noticedPatterns || []) : (rMind.noticedPatterns || []))]) {
      if (typeof p !== 'string' || !p.trim()) continue;
      const clean = p.trim().slice(0, 120);
      if (seenPat.has(clean.toLowerCase())) continue;
      seenPat.add(clean.toLowerCase());
      mergedPatterns.push(clean);
      if (mergedPatterns.length >= 5) break;
    }
    const mergedMind = {
      tone: (pickRemote ? rMind.tone : localMind.tone) || localMind.tone || 'sharp & protective',
      workingHypothesis: (pickRemote ? (rMind.workingHypothesis || localMind.workingHypothesis) : (localMind.workingHypothesis || rMind.workingHypothesis)) || '',
      unfinishedConcern: (pickRemote ? (rMind.unfinishedConcern || localMind.unfinishedConcern) : (localMind.unfinishedConcern || rMind.unfinishedConcern)) || '',
      noticedPatterns: mergedPatterns,
      interactionCount: Math.max(Number(localMind.interactionCount) || 0, Number(rMind.interactionCount) || 0),
      lastTurnAt: Math.max(Number(localMind.lastTurnAt) || 0, Number(rMind.lastTurnAt) || 0),
      updatedAt: Math.max(lUpdated, rUpdated),
    };
    saveConsciousMind(mergedMind, true);
    changed = true;
  }

  if (Array.isArray(remote.lessons) || (remote.deletedLessons && typeof remote.deletedLessons === 'object')) {
    const combinedDel = { ...readDeletedLessons() };
    for (const [id, ts] of Object.entries(remote.deletedLessons || {})) {
      if (!id) continue;
      combinedDel[id] = Math.max(Number(combinedDel[id] || 0), Number(ts || 0));
    }
    saveDeletedLessons(combinedDel);
    const byKey = new Map();
    for (const item of [...readLessons(), ...(Array.isArray(remote.lessons) ? remote.lessons : [])]) {
      if (!item || typeof item !== 'object' || !item.text) continue;
      const id = String(item.id || '').trim();
      const createdAt = Number(item.createdAt) || 0;
      if (id && Number(combinedDel[id] || 0) >= createdAt) continue;
      const key = String(item.text).trim().toLowerCase();
      if (!key) continue;
      const prev = byKey.get(key);
      if (!prev || createdAt >= Number(prev.createdAt || 0)) {
        byKey.set(key, {
          id: id || `lsn_${Date.now().toString(36)}`,
          text: String(item.text).trim().slice(0, 200),
          category: String(item.category || 'workflow').slice(0, 24),
          createdAt,
        });
      }
    }
    const mergedLessons = [...byKey.values()].sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0)).slice(0, 40);
    saveLessons(mergedLessons, true);
    changed = true;
  }

  if (Array.isArray(remote.devHistory)) {
    const byId = new Map();
    for (const h of [...readUserDevHistory(), ...remote.devHistory]) {
      if (!h || typeof h !== 'object' || !h.id) continue;
      const prev = byId.get(h.id);
      if (!prev || Number(h.ts || 0) >= Number(prev.ts || 0)) byId.set(h.id, h);
    }
    const mergedHist = [...byId.values()].sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0)).slice(0, 25);
    saveUserDevHistory(mergedHist, true);
    changed = true;
  }

  if (Array.isArray(remote.backlog)) {
    const stampOf = (b) => Math.max(Number(b?.verifiedAt) || 0, Number(b?.decidedAt) || 0, Number(b?.updatedAt) || 0, Number(b?.createdAt) || 0);
    const byId = new Map();
    for (const raw of [...readBacklog(), ...remote.backlog]) {
      const b = compactContinuityBacklogItem(raw);
      if (!b) continue;
      const prev = byId.get(b.id);
      if (!prev || stampOf(b) >= stampOf(prev)) byId.set(b.id, b);
    }
    const mergedBacklog = [...byId.values()].sort((a, b) => stampOf(b) - stampOf(a)).slice(0, 20);
    saveBacklog(mergedBacklog, true);
    changed = true;
  }

  if (changed && typeof renderFridayMind === 'function') renderFridayMind();
  return changed;
}

function readLiveEvents() {
  if (liveEventsMem) return liveEventsMem;
  try {
    const raw = JSON.parse(sessionStorage.getItem(LIVE_EVENTS_SESSION_KEY) || '[]');
    liveEventsMem = Array.isArray(raw) ? raw.filter(x => x && typeof x.label === 'string' && Number.isFinite(x.ts)).slice(0, 8) : [];
  } catch {
    liveEventsMem = [];
  }
  return liveEventsMem;
}
function recordLiveEvent(label) {
  const clean = String(label || '').trim().slice(0, 95);
  if (!clean) return;
  const events = readLiveEvents();
  const now = Date.now();
  if (events[0] && events[0].label === clean && now - events[0].ts < 15000) return;
  liveEventsMem = [{ label: clean, ts: now }, ...events].slice(0, 8);
  try { sessionStorage.setItem(LIVE_EVENTS_SESSION_KEY, JSON.stringify(liveEventsMem)); } catch {}
}
function snapshotLiveActivityState() {
  const data = window.DIARY75?.getData?.() || {};
  const tKey = localToday();
  const tasks = Array.isArray(data.tasks) ? data.tasks : [];
  const doneIds = tasks.filter(t => t.done).map(t => t.id);
  const openCount = tasks.filter(t => !t.done).length;
  const workoutsCount = Array.isArray(data.workouts) ? data.workouts.length : 0;
  const journalsCount = Array.isArray(data.journal) ? data.journal.length : 0;
  const assessmentsCount = Array.isArray(data.assessments) ? data.assessments.length : 0;
  const wToday = (() => { try { return JSON.parse(localStorage.getItem('diary75_wellness') || '{}')[tKey] || null; } catch { return null; } })();
  return {
    doneIds,
    doneSet: new Set(doneIds),
    openCount,
    workoutsCount,
    journalsCount,
    assessmentsCount,
    sleep: wToday?.sleep || '',
    water: Number(wToday?.water) || 0,
    cycle: wToday?.cycle || ''
  };
}
function initLiveAwarenessObservers() {
  try { lastDataDiffSig = snapshotLiveActivityState(); } catch {}
  document.addEventListener('click', (ev) => {
    const btn = ev.target?.closest?.('[data-page]');
    const p = btn?.dataset?.page;
    if (!p) return;
    if (p !== 'friday') {
      lastNonFridayPage = p;
      recordLiveEvent(`Opened ${p} chapter`);
    }
  }, { passive: true });
  window.addEventListener('diary75:data-changed', () => {
    try {
      const prev = lastDataDiffSig;
      const next = snapshotLiveActivityState();
      lastDataDiffSig = next;
      if (!prev) return;
      const data = window.DIARY75?.getData?.() || {};
      const newlyDoneId = next.doneIds.find(id => !prev.doneSet.has(id));
      if (newlyDoneId) {
        const task = (data.tasks || []).find(t => t.id === newlyDoneId);
        recordLiveEvent(`Checked off task: ${String(task?.title || 'Task').slice(0, 55)}`);
      } else if (next.workoutsCount > prev.workoutsCount) {
        const w = (data.workouts || [])[data.workouts.length - 1];
        recordLiveEvent(`Logged workout: ${String(w?.title || w?.type || 'Workout').slice(0, 48)}`);
      } else if (next.journalsCount > prev.journalsCount) {
        recordLiveEvent('Saved a new journal entry');
      } else if (next.assessmentsCount > prev.assessmentsCount) {
        recordLiveEvent('Added Uni assessment/deadline');
      } else if (next.sleep !== prev.sleep || next.water !== prev.water || next.cycle !== prev.cycle) {
        const parts = [];
        if (next.sleep) parts.push(`sleep ${next.sleep}`);
        if (next.water) parts.push(`water ${next.water}/8`);
        if (next.cycle) parts.push(next.cycle);
        if (parts.length) recordLiveEvent(`Updated wellness (${parts.join(', ')})`);
      }
    } catch {}
  });
}
initLiveAwarenessObservers();

function captureLiveAwareness() {
  const activeEl = document.querySelector('.page.active');
  const activePage = activeEl?.id ? activeEl.id.replace(/^page-/, '') : (lastNonFridayPage || 'home');
  const focusLabel = document.getElementById('topbarFocusLabel')?.textContent?.trim() || '';
  const focusLinked = document.getElementById('focusLinkedLabel')?.textContent?.trim() || '';
  const focusActive = Boolean(focusLabel && /^\d{1,2}:\d{2}$/.test(focusLabel));
  const workoutStatus = document.getElementById('workoutTimerStatus')?.textContent?.trim() || '';
  const workoutDisplay = document.getElementById('workoutTimerDisplay')?.textContent?.trim() || '';
  const workoutActive = /moving nicely/i.test(workoutStatus);
  const mind = readConsciousMind();
  const now = Date.now();
  const hoursSinceLastChat = mind.lastTurnAt
    ? Math.round(((now - mind.lastTurnAt) / 3600000) * 10) / 10
    : null;
  const recentEvents = readLiveEvents().slice(0, 6).map(ev => {
    const mins = Math.max(0, Math.round((now - ev.ts) / 60000));
    const age = mins < 1 ? 'just now' : mins < 60 ? `${mins}m ago` : `${Math.round(mins / 60)}h ago`;
    return `${ev.label} (${age})`;
  });
  const focusProg = (() => {
    try {
      const fStats = JSON.parse(localStorage.getItem('diary75_focus') || '{}');
      return window.DIARY75Core?.computeFocusProgress ? window.DIARY75Core.computeFocusProgress(fStats, localToday()) : null;
    } catch { return null; }
  })();
  const lr = mind.lastRewardUnlocked;
  const lastUnlockedReward = lr && lr.title && (now - Number(lr.unlockedAt || 0) < 24 * 3600_000)
    ? {
        id: lr.id,
        title: lr.title,
        milestone: lr.milestone,
        note: lr.note,
        minutesAgo: Math.max(0, Math.round((now - Number(lr.unlockedAt || 0)) / 60000))
      }
    : null;
  const energyContext = (() => {
    try {
      const tKey = localToday();
      const wellnessAll = JSON.parse(localStorage.getItem('diary75_wellness') || '{}');
      const wToday = (wellnessAll && wellnessAll[tKey]) || {};
      const intentionsAll = JSON.parse(localStorage.getItem('diary75_intentions') || '{}');
      const mToday = (intentionsAll && intentionsAll[tKey]) || {};
      const pData = window.DIARY75?.getData?.() || {};
      const addDays = window.DIARY75Core?.addLocalDays || (d => d);
      const in3d = addDays(tKey, 3);
      const openTasksToday = (Array.isArray(pData.tasks) ? pData.tasks : []).filter(t => t && !t.done && t.date === tKey).length;
      const examsSoon = (Array.isArray(pData.assessments) ? pData.assessments : []).filter(a => a && !a.done && a.date >= tKey && a.date <= in3d).length;
      const sleep = String(wToday.sleep || '');
      const water = Math.max(0, Math.min(8, Number(wToday.water) || 0));
      const cycle = String(wToday.cycle || '');
      const mood = String(mToday.mood || '');
      const isLowEnergy = Boolean(
        sleep === '<6h' ||
        cycle === 'Luteal' ||
        cycle === 'Menstrual' ||
        mood === 'Low' ||
        openTasksToday >= 6
      );
      return { sleep, water, cycle, mood, openTasksToday, examsSoon, isLowEnergy };
    } catch {
      return null;
    }
  })();
  return {
    activePage: activePage === 'friday' && lastNonFridayPage ? `friday (came from ${lastNonFridayPage})` : activePage,
    focusTimer: focusActive ? { remaining: focusLabel, target: focusLinked.replace(/^Focusing on:\s*/i, '').slice(0, 60) } : null,
    focusRewards: focusProg ? { unlockedCount: focusProg.unlockedCount, totalRewards: focusProg.totalRewards, streakDays: focusProg.streakDays, nextTitle: focusProg.next?.title || null } : null,
    lastUnlockedReward,
    energyContext,
    challenge75: (() => {
      try {
        const s = window.DIARY75Challenge?.getSummary?.();
        return s ? {
          active: s.active,
          strictRestart: s.strictRestart,
          modeName: s.modeName,
          currentDay: s.currentDay,
          completedDays: s.completedDays,
          todayDone: s.todayDone,
          todayTotal: s.todayTotal,
          todayPct: s.todayPct,
          incompleteRules: s.incompleteRules,
        } : null;
      } catch { return null; }
    })(),
    workoutTimer: workoutActive ? { remaining: workoutDisplay } : null,
    hoursSinceLastChat,
    recentEvents
  };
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
  const memEngine = window.DIARY75FridayMemory;
  if (memEngine?.applyUpdates) {
    const res = memEngine.applyUpdates(readMemory(), readMemoryMeta(), updates, Date.now(), readMemoryArchive());
    saveMemoryMeta(res.meta);
    if (Array.isArray(res.archive)) saveMemoryArchive(res.archive);
    saveMemory(res.list, false);
    return res.noted || [];
  }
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
        if (replacedKey !== lower) {
          meta[replacedKey] = { updatedAt: Number(meta[replacedKey]?.updatedAt || 0), deletedAt: now };
          logTelemetryEvent({ type: 'memory_conflict', op: 'update', detail: 'Superseded older memory entry' });
        }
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
    source: typeof t.source === 'string' ? t.source.slice(0, 20) : 'web',
    schemaVersion: 2,
    ...(t.pinned ? { pinned: true } : {}),
    ...(typeof t.summary === 'string' && t.summary.trim() ? { summary: t.summary.trim().slice(0, 900) } : {}),
    messages: Array.isArray(t.messages)
      ? t.messages
          .slice(-40)
          .filter(x => x && ['user', 'assistant', 'model'].includes(String(x.role || '').toLowerCase()) && typeof x.text === 'string')
          .map(x => {
            const role = String(x.role || '').toLowerCase() === 'model' ? 'assistant' : String(x.role || '').toLowerCase();
            const msg = {
              id: (typeof x.id === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(x.id)) ? x.id : makeMessageId(),
              role,
              text: x.text.slice(0, 4000),
              time: typeof x.time === 'string' ? x.time : '',
              createdAt: Number.isFinite(Number(x.createdAt)) && Number(x.createdAt) > 0 ? Math.floor(Number(x.createdAt)) : Date.now(),
            };
            if (Array.isArray(x.attachmentsMeta) && x.attachmentsMeta.length) {
              msg.attachmentsMeta = x.attachmentsMeta.slice(0, 6).map(a => ({
                name: String(a?.name || 'file').slice(0, 140),
                mimeType: String(a?.mimeType || 'application/octet-stream').slice(0, 80),
                ...(Number.isFinite(Number(a?.size)) && Number(a?.size) >= 0 ? { size: Math.floor(Number(a.size)) } : {}),
                ...(typeof a?.driveFileId === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(a.driveFileId) ? { driveFileId: a.driveFileId } : {}),
              }));
            }
            return msg;
          })
      : []
  }));
  if (!clean.length) clean.push({ id: 'main', title: 'Main chat', updatedAt: 0, source: 'web', schemaVersion: 2, messages: [] });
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
  const prevId = getActiveThreadId(threads);
  if (prevId && prevId !== id) {
    const prevThread = threads.find(t => t.id === prevId);
    if (prevThread && Array.isArray(prevThread.messages) && prevThread.messages.length >= 4) {
      recordEpisodicSessionMemory(prevThread.messages, prevThread.title || 'Chat');
    }
  }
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

function togglePinThread(id) {
  if (!isSignedIn()) return;
  const threads = readThreads();
  const next = threads.map(t => t.id === id ? { ...t, pinned: !t.pinned } : t);
  saveThreads(next);
  renderThreadsBar();
  window.DIARY75Sync?.pushExtrasNow?.();
}

function renderThreadsBar() {
  const bar = $f('fridayThreadList');
  if (!bar) return;
  if (!isSignedIn()) { bar.innerHTML = ''; return; }
  const threads = [...readThreads()].sort((a, b) => ((b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)) || ((Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0)));
  const activeId = getActiveThreadId(threads);
  bar.innerHTML = threads.map(t => {
    const isActive = t.id === activeId;
    const isPinned = Boolean(t.pinned);
    return `<div class="thread-pill${isActive ? ' active' : ''}${isPinned ? ' is-pinned' : ''}">
      <button type="button" class="thread-pill-btn" data-thread-switch="${escapeText(t.id)}">${escapeText(t.title || 'Chat')}</button>
      <button type="button" class="thread-pill-pin${isPinned ? ' is-pinned' : ''}" data-thread-pin="${escapeText(t.id)}" aria-label="${isPinned ? 'Unpin' : 'Pin'} ${escapeText(t.title || 'Chat')}" title="${isPinned ? 'Unpin chat' : 'Pin chat'}">${isPinned ? '★' : '☆'}</button>
      ${threads.length > 1 ? `<button type="button" class="thread-pill-del" data-thread-del="${escapeText(t.id)}" aria-label="Delete ${escapeText(t.title)}">×</button>` : ''}
    </div>`;
  }).join('');
  bar.querySelectorAll('[data-thread-switch]').forEach(btn => btn.addEventListener('click', () => {
    switchThread(btn.dataset.threadSwitch);
    if ($f('fridayMenu')) $f('fridayMenu').open = false;
  }));
  bar.querySelectorAll('[data-thread-pin]').forEach(btn => btn.addEventListener('click', e => {
    e.stopPropagation();
    togglePinThread(btn.dataset.threadPin);
  }));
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
  const meta = readMemoryMeta();
  const infer = window.DIARY75FridayMemory?.inferLayer;
  const BUCKETS = [
    { key: 'about', label: 'About you', match: (l) => l === 'PERSONAL' },
    { key: 'uni', label: 'Uni & goals', match: (l) => l === 'DOMAIN' || l === 'LONG_TERM' },
    { key: 'focus', label: 'Current focus', match: (l) => l === 'WORKING' },
    { key: 'recent', label: 'Recent', match: (l) => l === 'EPISODIC' },
  ];
  const entries = mem.map((fact, idx) => {
    const k = fact.toLowerCase();
    const m = meta[k] || {};
    const layer = m.layer || (infer ? infer(fact) : 'LONG_TERM');
    return {
      idx,
      fact,
      layer,
      pinned: Boolean(m.pinned),
      updatedAt: Number(m.updatedAt || 0),
    };
  });

  const groupsHtml = BUCKETS.map((bucket) => {
    const items = entries
      .filter((e) => bucket.match(e.layer))
      .sort((a, b) => (Number(b.pinned) - Number(a.pinned)) || (b.updatedAt - a.updatedAt));
    if (!items.length) return '';
    return `<div class="memory-group-block" data-mem-group="${bucket.key}">
      <div class="memory-group-head">
        <span>${escapeText(bucket.label)}</span>
        <span class="memory-group-count">${items.length}</span>
      </div>
      <div class="memory-group-list">
        ${items.map((item) => `<div class="memory-chip-v2${item.pinned ? ' is-pinned' : ''}" data-mem-row="${item.idx}">
          <span class="memory-chip-text" dir="auto">${escapeText(item.fact)}</span>
          <div class="memory-chip-actions">
            <button type="button" class="memory-act-btn${item.pinned ? ' is-active' : ''}" data-mem-pin="${item.idx}" title="${item.pinned ? 'Unpin memory' : 'Pin memory'}" aria-label="${item.pinned ? 'Unpin' : 'Pin'} memory" aria-pressed="${item.pinned ? 'true' : 'false'}">📌</button>
            <button type="button" class="memory-act-btn" data-mem-edit="${item.idx}" title="Edit memory" aria-label="Edit memory">✎</button>
            <button type="button" class="memory-act-btn memory-del" data-mem-idx="${item.idx}" title="Forget memory" aria-label="Forget memory">×</button>
          </div>
        </div>`).join('')}
      </div>
    </div>`;
  }).filter(Boolean).join('');

  box.innerHTML = `<div class="memory-groups-wrap">${groupsHtml}</div>`;

  box.querySelectorAll('[data-mem-pin]').forEach(btn => btn.addEventListener('click', () => {
    const idx = Number(btn.dataset.memPin);
    const current = readMemory();
    const target = current[idx];
    if (!target) return;
    const nextMeta = readMemoryMeta();
    const k = target.toLowerCase();
    const prev = nextMeta[k] || {};
    nextMeta[k] = {
      ...prev,
      layer: prev.layer || (infer ? infer(target) : 'LONG_TERM'),
      updatedAt: Number(prev.updatedAt || Date.now()),
      deletedAt: 0,
      pinned: !prev.pinned,
    };
    saveMemoryMeta(nextMeta);
    renderMemoryList();
    window.dispatchEvent(new CustomEvent('diary75:extras-changed'));
    window.DIARY75Sync?.pushExtrasNow?.();
  }));

  box.querySelectorAll('[data-mem-edit]').forEach(btn => btn.addEventListener('click', () => {
    const idx = Number(btn.dataset.memEdit);
    const row = box.querySelector(`[data-mem-row="${idx}"]`);
    const textEl = row?.querySelector('.memory-chip-text');
    const current = readMemory();
    const orig = current[idx];
    if (!orig || !textEl || textEl.querySelector('input')) return;
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'ph-inline-edit';
    inp.value = orig;
    inp.maxLength = 220;
    inp.setAttribute('aria-label', 'Edit remembered fact');
    textEl.textContent = '';
    textEl.appendChild(inp);
    inp.focus();
    inp.select();
    let closed = false;
    const finish = (commit) => {
      if (closed) return;
      closed = true;
      const val = inp.value.trim().slice(0, 220);
      if (commit && val && val !== orig) {
        const nextMeta = readMemoryMeta();
        const oldKey = orig.toLowerCase();
        const newKey = val.toLowerCase();
        const oldMeta = nextMeta[oldKey] || {};
        if (oldKey !== newKey) {
          nextMeta[oldKey] = { ...oldMeta, updatedAt: Number(oldMeta.updatedAt || 0), deletedAt: Date.now() };
        }
        nextMeta[newKey] = {
          layer: oldMeta.layer || (infer ? infer(val) : 'LONG_TERM'),
          updatedAt: Date.now(),
          deletedAt: 0,
          explicit: true,
          ...(oldMeta.pinned ? { pinned: true } : {}),
        };
        saveMemoryMeta(nextMeta);
        const nextList = current.map((f, i) => (i === idx ? val : f));
        saveMemory(nextList);
        window.DIARY75Sync?.pushExtrasNow?.();
      } else {
        renderMemoryList();
      }
    };
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    });
    inp.addEventListener('blur', () => finish(true), { once: true });
  }));

  box.querySelectorAll('[data-mem-idx]').forEach(btn => btn.addEventListener('click', () => {
    const idx = Number(btn.dataset.memIdx);
    const current = readMemory();
    const removed = current[idx];
    if (removed) {
      const nextMeta = readMemoryMeta();
      const k = removed.toLowerCase();
      nextMeta[k] = { updatedAt: Number(nextMeta[k]?.updatedAt || 0), deletedAt: Date.now() };
      saveMemoryMeta(nextMeta);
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
  const sleepToHours = (val) => {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    const s = String(val || '').trim();
    if (!s) return 0;
    if (s === '<6h') return 5.5;
    if (s === '6-7h') return 6.5;
    if (s === '7-8h') return 7.5;
    if (s === '8h+') return 8.5;
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
  };
  const sleepEntries = recentWellness.map(w => sleepToHours(w.sleep)).filter(n => n > 0);
  const wellnessTrend = recentWellness.length ? {
    daysLogged7d: recentWellness.length,
    avgWater: Math.round((recentWellness.reduce((s, w) => s + (Number(w.water) || 0), 0) / recentWellness.length) * 10) / 10,
    avgSleep: sleepEntries.length ? Math.round((sleepEntries.reduce((s, n) => s + n, 0) / sleepEntries.length) * 10) / 10 : null,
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

  const focusProgress = window.DIARY75Core?.computeFocusProgress
    ? window.DIARY75Core.computeFocusProgress(focus, today)
    : null;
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
    focusSessionsTotal: focusProgress?.totalSessions ?? focusSessions7d,
    focusStreakDays: focusProgress?.streakDays ?? 0,
    focusRewardsUnlocked: focusProgress ? focusProgress.unlocked.map(r => r.title) : [],
    focusNextReward: focusProgress?.next ? { title: focusProgress.next.title, remaining: focusProgress.next.remaining } : null,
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
  try {
    if (isSignedIn()) {
      const h = new Date().getHours();
      const period = h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
      const tKey = localToday();
      const dismissKey = `diary75_briefing_dismissed_${window.DIARY75?.getUid?.() || 'u'}_${tKey}_${period}`;
      if (!sessionStorage.getItem(dismissKey)) {
        const data = window.DIARY75?.getData?.() || {};
        const openCount = (data.tasks || []).filter(t => !t.done && t.date === tKey).length;
        const nextAssess = (data.assessments || []).filter(x => !x.done && x.date && x.date >= tKey).sort((x, y) => String(x.date).localeCompare(String(y.date)))[0];
        if (openCount > 0 || nextAssess) {
          const card = document.createElement('div');
          card.className = 'friday-briefing-bar';
          card.style.cssText = 'display:flex;align-items:center;gap:8px;width:100%;padding:6px 10px;border:1px solid var(--border);border-radius:10px;font-size:12px;margin-bottom:4px;';
          const summary = period === 'morning'
            ? `Morning briefing ready · ${openCount} today${nextAssess ? ` · next: ${escapeText(String(nextAssess.title || '').slice(0, 24))}` : ''}`
            : period === 'afternoon'
              ? `Afternoon check-in · ${openCount} left today`
              : `Evening wrap-up ready · plan tomorrow's calm top 3`;
          card.innerHTML = `<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${summary}</span><button type="button" class="btn small soft" data-briefing-open="1">Open</button><button type="button" class="btn small ghost" data-briefing-dismiss="1" aria-label="Dismiss briefing">×</button>`;
          card.querySelector('[data-briefing-open]')?.addEventListener('click', () => {
            const input = $f('fridayPrompt');
            const form = $f('fridayForm');
            if (input && form) {
              input.value = period === 'morning'
                ? 'Give me a calm morning briefing: top 3 priorities today, any deadlines close by, and one gentle win.'
                : period === 'afternoon'
                  ? 'Give me a quick afternoon reset: what matters most before tonight and what can wait.'
                  : 'Help me wrap up today gently and choose tomorrow\'s calm top 3.';
              form.requestSubmit();
            }
          });
          card.querySelector('[data-briefing-dismiss]')?.addEventListener('click', () => {
            try { sessionStorage.setItem(dismissKey, '1'); } catch {}
            card.remove();
          });
          box.append(card);
        }
      }
      const tk = window.DIARY75FridayToolkit;
      if (tk?.synthesizeWeeklyMoodPatterns) {
        const syn = tk.synthesizeWeeklyMoodPatterns(window.DIARY75?.getData?.() || {}, tKey);
        const nudgeKey = `diary75_mood_nudge_dismissed_${window.DIARY75?.getUid?.() || 'u'}_${tKey}`;
        if (syn.nudge && !sessionStorage.getItem(nudgeKey)) {
          const nCard = document.createElement('div');
          nCard.className = 'friday-briefing-bar friday-mood-nudge-bar';
          nCard.style.cssText = 'display:flex;align-items:center;gap:8px;width:100%;padding:6px 10px;border:1px solid var(--border);border-radius:10px;font-size:12px;margin-bottom:4px;';
          nCard.innerHTML = `<span style="flex:1;min-width:0">${escapeText(syn.nudge)}</span><button type="button" class="btn small soft" data-mood-open="1">Reset</button><button type="button" class="btn small ghost" data-mood-dismiss="1" aria-label="Dismiss pacing note">×</button>`;
          nCard.querySelector('[data-mood-open]')?.addEventListener('click', () => {
            const input = $f('fridayPrompt');
            const form = $f('fridayForm');
            if (input && form) {
              input.value = `I've noticed this pattern lately (${syn.alerts.join('; ') || syn.summary}). Help me unwind gently and trim tomorrow down to a calm top 2.`;
              form.requestSubmit();
            }
          });
          nCard.querySelector('[data-mood-dismiss]')?.addEventListener('click', () => {
            try { sessionStorage.setItem(nudgeKey, '1'); } catch {}
            nCard.remove();
          });
          box.append(nCard);
        }
      }
    }
  } catch {}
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
let activeTurnId = 0;
let activeChatAbort = null;
let activeSentenceTts = null;
let callTextResponseTimer = null;
let serverVoiceStatus = { ttsProvider: 'unknown', elevenLabsConfigured: false, elevenLabsModel: null, fallbackModel: 'gemini-3.5-flash-lite' };
let lastTtsProvider = '';
let lastTtsFallback = '';
let browserFallbackToastShown = false;
let browserFallbackLastToastAt = 0;
let browserFallbackLastReason = '';

let workerTtsUnsupportedUntil = 0;
let workerTtsRateLimitUntil = 0;
let consecutiveTtsFailures = 0;
let lastAutoVoiceHealAt = 0;
let lastSelfRepairAt = 0;
let talkResumeTimer = null;
let lastFridaySpeechEndedAt = 0;
const recentFridaySpeechLog = [];
const activeDictationPauseCbs = new Set();
let lastSubmittedVoicePrompt = { norm: '', at: 0 };

function normalizeVoiceEchoText(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\u0600-\u06ff\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function recordRecentFridaySpeech(rawText) {
  const clean = cleanSpeechText(rawText);
  const norm = normalizeVoiceEchoText(clean);
  if (!norm || norm.length < 6) return;
  const now = Date.now();
  const prev = recentFridaySpeechLog[recentFridaySpeechLog.length - 1];
  if (prev && prev.norm === norm && now - prev.at < 2500) {
    prev.at = now;
    return;
  }
  const tokens = norm.split(' ').filter(Boolean);
  recentFridaySpeechLog.push({ norm, tokens, at: now });
  while (recentFridaySpeechLog.length > 10 || (recentFridaySpeechLog.length && now - recentFridaySpeechLog[0].at > 30000)) {
    recentFridaySpeechLog.shift();
  }
}

function isLikelyFridaySelfEcho(rawTranscript) {
  const tNorm = normalizeVoiceEchoText(rawTranscript);
  if (!tNorm) return false;
  const tTokens = tNorm.split(' ').filter(Boolean);
  if (tTokens.length < 2 && tNorm.length < 12) return false;
  const now = Date.now();
  const maxAgeMs = isFridaySpeaking ? 35000 : 18000;
  const candidates = recentFridaySpeechLog.filter(entry => now - entry.at <= maxAgeMs);
  if (isFridaySpeaking || (now - lastFridaySpeechEndedAt < 6500)) {
    try {
      const hist = typeof readHistory === 'function' ? readHistory() : [];
      for (let i = hist.length - 1; i >= Math.max(0, hist.length - 3); i--) {
        if (hist[i]?.role === 'assistant' && hist[i]?.text) {
          const cNorm = normalizeVoiceEchoText(cleanSpeechText(hist[i].text));
          if (cNorm && !candidates.some(c => c.norm === cNorm)) {
            candidates.push({ norm: cNorm, tokens: cNorm.split(' ').filter(Boolean), at: now });
          }
        }
      }
    } catch {}
  }
  for (const c of candidates) {
    if (!c.norm) continue;
    if (tNorm === c.norm) return true;
    if ((c.norm.includes(tNorm) || tNorm.includes(c.norm)) && (tNorm.length >= 16 || tTokens.length >= 4)) {
      return true;
    }
    if (tTokens.length >= 4 && c.tokens.length >= 4) {
      const cSet = new Set(c.tokens);
      let hits = 0;
      for (const tok of tTokens) {
        if (cSet.has(tok)) hits += 1;
      }
      if (hits / tTokens.length >= 0.68) return true;
    }
  }
  return false;
}

function pauseAllSpeechCapture() {
  if (talkResumeTimer) {
    clearTimeout(talkResumeTimer);
    talkResumeTimer = null;
  }
  pauseWakeRecognition();
  if (talkRecognition) {
    try {
      talkRecognition.onresult = null;
      talkRecognition.onerror = null;
      talkRecognition.onend = null;
      talkRecognition.abort();
    } catch {}
    talkRecognition = null;
  }
  for (const pauseFn of activeDictationPauseCbs) {
    try { pauseFn(); } catch {}
  }
}

function updateVoiceProviderStatus(provider = '', fallbackReason = '') {
  if (
    provider &&
    lastTtsProvider &&
    lastTtsProvider !== provider &&
    fallbackReason &&
    fallbackReason !== 'worker_browser_voice' &&
    fallbackReason !== 'elevenlabs_not_configured'
  ) {
    logTelemetryEvent({ type: 'tts_fallback', from: lastTtsProvider, to: provider, reason: fallbackReason });
  }
  if (provider) lastTtsProvider = provider;
  if (fallbackReason !== undefined) lastTtsFallback = fallbackReason;
  const el = $f('fridayVoiceEngineStatus');
  if (!el) return;
  const active = lastTtsProvider || serverVoiceStatus.ttsProvider || 'unknown';
  let text = 'Checking voice engine…';
  if (active === 'elevenlabs') {
    text = `ElevenLabs British voice active (${serverVoiceStatus.elevenLabsModel || 'eleven_flash_v2_5'})`;
  } else if (active === 'gemini') {
    const voiceLabel = serverVoiceStatus.ttsVoice || 'Zephyr';
    text = lastServerStatus?.workerMode
      ? `Gemini Studio TTS (${voiceLabel} British voice) via Cloudflare Worker`
      : (!lastTtsFallback || lastTtsFallback === 'elevenlabs_not_configured' || !serverVoiceStatus.elevenLabsConfigured
        ? `Gemini Studio TTS (${voiceLabel} British voice) active`
        : `Gemini TTS fallback (${lastTtsFallback})`);
  } else if (active === 'browser') {
    text = lastTtsFallback === 'worker_tts_redeploy_needed'
      ? 'Browser British voice active · redeploy Cloudflare Worker to enable Gemini Zephyr studio voice on GitHub Pages'
      : (lastServerStatus?.workerMode || lastTtsFallback === 'worker_browser_voice'
        ? 'Browser British speech active (Cloudflare Worker fallback)'
        : `Browser speech fallback (${lastTtsFallback || 'studio TTS unavailable'})`);
  } else if (serverVoiceStatus.elevenLabsConfigured) {
    text = `ElevenLabs British voice ready (${serverVoiceStatus.elevenLabsModel || 'eleven_flash_v2_5'})`;
  } else if (builtInAiReady) {
    text = `Gemini Studio TTS ready (${serverVoiceStatus.ttsVoice || 'Zephyr'})`;
  }
  el.textContent = text;
}

function syncApiOriginSettingsUi() {
  const input = $f('fridayApiOriginInput');
  const note = $f('fridayApiOriginStatus');
  const stored = (() => { try { return localStorage.getItem('diary75_api_origin') || ''; } catch { return ''; } })();
  const resolved = window.DIARY75Core?.resolveApiOrigin?.() || '';
  if (input && document.activeElement !== input) input.value = stored;
  if (note) {
    if (resolved) {
      note.textContent = stored
        ? `Using custom HTTPS backend: ${resolved}`
        : `Using deployed backend: ${resolved}`;
    } else if (isBackendOriginMissing()) {
      note.textContent = 'Backend origin not configured for GitHub Pages. Enter your HTTPS Cloudflare Worker URL to enable live AI.';
    } else {
      note.textContent = 'Using same-origin backend (local or hosted server).';
    }
  }
}

async function probeBuiltInAi() {
  if (isBackendOriginMissing()) {
    backendProbed = true;
    lastServerProbeAt = Date.now();
    lastServerStatus = null;
    builtInAiReady = false;
    serverVoiceStatus = { ttsProvider: 'browser', elevenLabsConfigured: false, elevenLabsModel: null, fallbackModel: 'gemini-3.5-flash-lite' };
    syncApiOriginSettingsUi();
    updateFridayStatus();
    const el = $f('fridayVoiceEngineStatus');
    if (el) el.textContent = 'Backend origin not configured — set your HTTPS Cloudflare Worker URL below for AI chat and voice.';
    renderFridayMind();
    return false;
  }
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const tm = ctrl ? setTimeout(() => ctrl.abort(), 4500) : null;
  try {
    const r = await fetch(apiUrl('/api/friday/status'), { headers: { Accept: 'application/json' }, ...(ctrl ? { signal: ctrl.signal } : {}) });
    backendProbed = true;
    lastServerProbeAt = Date.now();
    if (!r.ok) { builtInAiReady = false; lastServerStatus = null; }
    else {
      const s = await r.json();
      lastServerStatus = s;
      builtInAiReady = Boolean(s?.configured);
      serverVoiceStatus = {
        ttsProvider: s?.ttsProvider || (s?.elevenLabsConfigured ? 'elevenlabs' : (s?.configured ? 'gemini' : 'browser')),
        ttsReady: Boolean(s?.ttsReady || s?.elevenLabsConfigured || (!s?.workerMode && s?.configured)),
        ttsVoice: s?.ttsVoice || 'Zephyr',
        elevenLabsConfigured: Boolean(s?.elevenLabsConfigured),
        elevenLabsModel: s?.elevenLabsModel || null,
        fallbackModel: s?.fallbackModel || 'gemini-3.5-flash-lite'
      };
    }
  } catch {
    backendProbed = true;
    lastServerProbeAt = Date.now();
    lastServerStatus = null;
    builtInAiReady = false;
  } finally {
    if (tm) clearTimeout(tm);
  }
  syncApiOriginSettingsUi();
  queryMicAndSwState().catch(() => {});
  updateFridayStatus();
  updateVoiceProviderStatus();
  return builtInAiReady;
}
const builtInAiProbe = probeBuiltInAi();
let builtInAiRefreshInFlight = null;
async function ensureBuiltInAiReady() {
  if (builtInAiReady) return true;
  await builtInAiProbe;
  if (builtInAiReady || (typeof navigator !== 'undefined' && navigator.onLine === false)) return builtInAiReady;
  if (!builtInAiRefreshInFlight) {
    builtInAiRefreshInFlight = probeBuiltInAi().finally(() => { builtInAiRefreshInFlight = null; });
  }
  return builtInAiRefreshInFlight;
}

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

const MAX_THREAD_MESSAGES = 40;
const MAX_PROMPT_HISTORY = 20;

const FILLER_TURN_RE = /^(ok|okay|k|kk|cool|nice|great|thanks|thx|ty|yup|yep|yes|yeah|no|nope|got it|sure|alright|bet|lol|haha|تمام|ماشي|حاضر|شكرا|شكراً|ايوه|أيوه|لا|طيب|اوك|أوك)[.!?؟!،]*$/i;

function optimizeHistoryForPrompt(history = []) {
  if (!Array.isArray(history) || !history.length) return [];
  const total = history.length;
  const recentFloor = Math.max(0, total - 4);
  const out = [];
  for (let i = 0; i < total; i++) {
    const item = history[i];
    if (!item || typeof item !== 'object') continue;
    const isRecent = i >= recentFloor;
    let text = String(item.text || '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (!text) continue;
    if (!isRecent && text.length <= 24 && FILLER_TURN_RE.test(text)) {
      continue;
    }
    if (!isRecent) {
      text = text.replace(/```([a-zA-Z0-9_+#.-]*)\n([\s\S]{900,}?)```/g, (_, lang) => `\`\`\`${lang || ''}\n[code omitted for length]\n\`\`\``);
    }
    const maxLen = isRecent ? 2400 : 1400;
    if (text.length > maxLen) {
      text = `${text.slice(0, maxLen - 18).trimEnd()}\n…[trimmed]`;
    }
    const prev = out[out.length - 1];
    if (prev && prev.role === item.role && prev.text === text) continue;
    out.push({ ...item, text });
  }
  return out;
}

function buildRollingThreadSummary(prevSummary = '', evicted = []) {
  const parts = [];
  if (typeof prevSummary === 'string' && prevSummary.trim()) parts.push(prevSummary.trim());
  for (const m of (Array.isArray(evicted) ? evicted : [])) {
    if (!m || typeof m.text !== 'string') continue;
    const clean = m.text.replace(/```[\s\S]*?```/g, '[code]').replace(/\s+/g, ' ').trim();
    if (clean.length < 6) continue;
    const label = m.role === 'user' ? 'She asked' : 'FRIDAY';
    parts.push(`${label}: ${clean.slice(0, 110)}`);
  }
  const combined = parts.join(' | ');
  return combined.length > 900 ? combined.slice(-900) : combined;
}

function weakSpotsStorageKey() {
  const uid = window.DIARY75?.getUid?.() || 'anon';
  return `diary75_friday_weakspots_v1_${uid}`;
}

function readStudyWeakSpots() {
  try {
    const raw = localStorage.getItem(weakSpotsStorageKey());
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list)
      ? list.filter(x => x && typeof x.topic === 'string' && x.topic.trim())
      : [];
  } catch {
    return [];
  }
}

function recordStudyWeakSpot(topic, subject = '', note = '') {
  const cleanTopic = String(topic || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  if (cleanTopic.length < 3) return readStudyWeakSpots();
  const cleanSubject = String(subject || '').replace(/\s+/g, ' ').trim().slice(0, 48);
  const cleanNote = String(note || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  const norm = cleanTopic.toLowerCase();
  const list = readStudyWeakSpots();
  const existing = list.find(x => String(x.topic || '').toLowerCase() === norm);
  const now = Date.now();
  if (existing) {
    existing.count = Math.min(99, Number(existing.count || 1) + 1);
    existing.updatedAt = now;
    if (cleanSubject) existing.subject = cleanSubject;
    if (cleanNote) existing.note = cleanNote;
  } else {
    list.unshift({
      id: `ws_${now.toString(36)}`,
      topic: cleanTopic,
      subject: cleanSubject,
      note: cleanNote,
      count: 1,
      updatedAt: now
    });
  }
  const capped = list
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
    .slice(0, 25);
  try {
    localStorage.setItem(weakSpotsStorageKey(), JSON.stringify(capped));
  } catch {}
  return capped;
}

function maybeCaptureStudyWeakSpotFromMessage(message = '') {
  const text = String(message || '').trim();
  if (!text || text.length > 500) return;
  const enMatch = text.match(/(?:i(?:'m| am)?\s+(?:weak|struggling|stuck|confused|rusty|bad)\s+(?:at|with|on)|i\s+keep\s+(?:forgetting|missing|mixing up))\s+([^.!?\n,;]{3,70})/i);
  const arMatch = text.match(/(?:مش فاهم(?:ة)?|صعب عليا|بنسى دايما|بنسى|متلخبط(?:ة)? في)\s+([^.!؟\n،؛]{3,60})/);
  const captured = (enMatch?.[1] || arMatch?.[1] || '').trim();
  if (!captured) return;
  const subjMatch = text.match(/\b(os|operating systems?|db|database|sql|ai|ml|networks?|algorithms?|data structures?|discrete|calc(?:ulus)?|linear algebra|physics|oop|java|python|c\+\+|security|compilers?)\b/i);
  recordStudyWeakSpot(captured, subjMatch ? subjMatch[1].toUpperCase() : '', '');
}

function getActiveThreadSummary() {
  const threads = readThreads();
  const activeId = getActiveThreadId(threads);
  const found = threads.find(t => t.id === activeId) || threads[0];
  return typeof found?.summary === 'string' ? found.summary.trim() : '';
}

function readHistory() {
  const threads = readThreads();
  const activeId = getActiveThreadId(threads);
  const found = threads.find(t => t.id === activeId) || threads[0];
  const v = found?.messages || [];
  return Array.isArray(v)
    ? v.slice(-MAX_THREAD_MESSAGES).filter(x => x && ['user', 'assistant'].includes(x.role) && typeof x.text === 'string').map(x => ({
        ...(typeof x.id === 'string' ? { id: x.id } : {}),
        role: x.role,
        text: x.text.slice(0, 4000),
        time: typeof x.time === 'string' ? x.time : '',
        ...(Number.isFinite(Number(x.createdAt)) && Number(x.createdAt) > 0 ? { createdAt: Math.floor(Number(x.createdAt)) } : {}),
      }))
    : [];
}

function saveHistory(items) {
  const full = Array.isArray(items) ? items : [];
  const evicted = full.length > MAX_THREAD_MESSAGES ? full.slice(0, full.length - MAX_THREAD_MESSAGES) : [];
  const kept = full.slice(-MAX_THREAD_MESSAGES);
  try { localStorage.setItem(historyKey(), JSON.stringify(kept.slice(-24))); } catch {}
  const threads = readThreads();
  const activeId = getActiveThreadId(threads);
  const idx = threads.findIndex(t => t.id === activeId);
  const firstUser = full.find(x => x.role === 'user' && x.text)?.text || '';
  const autoTitle = firstUser ? firstUser.slice(0, 28) + (firstUser.length > 28 ? '…' : '') : 'New chat';
  if (idx >= 0) {
    if (evicted.length) {
      threads[idx].summary = buildRollingThreadSummary(threads[idx].summary || '', evicted);
    }
    threads[idx].messages = kept;
    threads[idx].updatedAt = Date.now();
    if (!threads[idx].title || ['Main chat', 'New chat'].includes(threads[idx].title)) {
      if (firstUser) threads[idx].title = autoTitle;
    }
  } else {
    threads.unshift({
      id: activeId,
      title: autoTitle,
      updatedAt: Date.now(),
      ...(evicted.length ? { summary: buildRollingThreadSummary('', evicted) } : {}),
      messages: kept
    });
  }
  saveThreads(threads);
  renderThreadsBar();
}

function escapeText(value = '') {
  return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function runSandboxedJs(code) {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || !document.body) {
      resolve({ ok: false, output: 'Sandbox iframe unavailable in this environment.', ms: 0 });
      return;
    }
    const started = performance.now();
    const token = `sb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.style.cssText = 'display:none;width:0;height:0;border:0;';
    let settled = false;
    const cleanup = () => {
      window.removeEventListener('message', onMsg);
      clearTimeout(timer);
      try { iframe.remove(); } catch {}
    };
    const finish = (ok, output) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ ok, output, ms: Math.max(0, Math.round(performance.now() - started)) });
    };
    const onMsg = (ev) => {
      const d = ev?.data;
      if (!d || d.token !== token) return;
      finish(Boolean(d.ok), String(d.output || '').slice(0, 4000));
    };
    window.addEventListener('message', onMsg);
    const timer = setTimeout(() => finish(false, 'Execution timed out after 1500ms (infinite loop guard).'), 1500);
    const safeUserCode = JSON.stringify(String(code || ''));
    iframe.srcdoc = `<!doctype html><script>
      (function(){
        const TOKEN = ${JSON.stringify(token)};
        const logs = [];
        const fmt = v => { try { return typeof v === 'string' ? v : JSON.stringify(v); } catch { return String(v); } };
        const fakeConsole = {
          log: (...a) => logs.push(a.map(fmt).join(' ')),
          warn: (...a) => logs.push('[warn] ' + a.map(fmt).join(' ')),
          error: (...a) => logs.push('[error] ' + a.map(fmt).join(' '))
        };
        try {
          const fn = new Function('console', ${safeUserCode});
          const ret = fn(fakeConsole);
          if (ret !== undefined) logs.push('→ ' + fmt(ret));
          parent.postMessage({ token: TOKEN, ok: true, output: logs.join('\\n') || '(ran cleanly — no output)' }, '*');
        } catch (err) {
          parent.postMessage({ token: TOKEN, ok: false, output: (logs.length ? logs.join('\\n') + '\\n' : '') + (err && err.message ? err.message : String(err)) }, '*');
        }
      })();
    <\/script>`;
    document.body.appendChild(iframe);
  });
}

function runLocalSqlQuery(sql) {
  const clean = String(sql || '').trim().replace(/;+\s*$/, '');
  const m = clean.match(/^SELECT\s+([\s\S]+?)\s+FROM\s+([a-zA-Z_][a-zA-Z0-9_]*)(?:\s+WHERE\s+([\s\S]+?))?(?:\s+ORDER\s+BY\s+([a-zA-Z_][a-zA-Z0-9_]*)(?:\s+(ASC|DESC))?)?(?:\s+LIMIT\s+(\d+))?$/i);
  if (!m) {
    return { ok: false, error: 'Read-only sandbox supports SELECT <cols|COUNT(*)> FROM <tasks|events|assessments|goals|workouts|journal|resources> [WHERE ...] [ORDER BY ...] [LIMIT n].' };
  }
  const [, rawCols, rawTable, rawWhere, orderCol, orderDir, limitStr] = m;
  const allowedTables = { tasks: 'tasks', events: 'events', assessments: 'assessments', goals: 'goals', workouts: 'workouts', journal: 'journal', journals: 'journal', resources: 'resources' };
  const tableKey = allowedTables[rawTable.toLowerCase()];
  if (!tableKey) {
    return { ok: false, error: `Unknown table "${rawTable}". Available planner tables: tasks, events, assessments, goals, workouts, journal, resources.` };
  }
  const data = window.DIARY75?.getData?.() || {};
  let rows = Array.isArray(data[tableKey]) ? data[tableKey].slice() : [];
  if (rawWhere) {
    const clauses = rawWhere.split(/\s+AND\s+/i);
    rows = rows.filter(row => clauses.every(cl => {
      const c = cl.trim();
      const nullM = c.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s+IS\s+(NOT\s+)?NULL$/i);
      if (nullM) {
        const v = row[nullM[1]];
        return nullM[2] ? (v !== null && v !== undefined && v !== '') : (v === null || v === undefined || v === '');
      }
      const opM = c.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*(=|!=|<>|<=|>=|<|>|LIKE)\s*(?:'([^']*)'|"([^"]*)"|([^\s]+))$/i);
      if (!opM) return true;
      const [, col, opRaw, q1, q2, bare] = opM;
      const rhsRaw = q1 ?? q2 ?? bare ?? '';
      const lhs = row[col];
      const op = opRaw.toUpperCase();
      if (op === 'LIKE') {
        const pat = rhsRaw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
        return new RegExp(`^${pat}$`, 'i').test(String(lhs ?? ''));
      }
      const lBool = typeof lhs === 'boolean' ? String(lhs) : lhs;
      const rBool = /^(true|false)$/i.test(rhsRaw) ? (rhsRaw.toLowerCase() === 'true') : rhsRaw;
      const ln = Number(lhs);
      const rn = Number(rhsRaw);
      const cmpNum = Number.isFinite(ln) && Number.isFinite(rn) && rhsRaw !== '';
      if (op === '=') return cmpNum ? ln === rn : String(lBool ?? '').toLowerCase() === String(rBool).toLowerCase();
      if (op === '!=' || op === '<>') return cmpNum ? ln !== rn : String(lBool ?? '').toLowerCase() !== String(rBool).toLowerCase();
      if (op === '<') return cmpNum ? ln < rn : String(lhs ?? '') < String(rhsRaw);
      if (op === '>') return cmpNum ? ln > rn : String(lhs ?? '') > String(rhsRaw);
      if (op === '<=') return cmpNum ? ln <= rn : String(lhs ?? '') <= String(rhsRaw);
      if (op === '>=') return cmpNum ? ln >= rn : String(lhs ?? '') >= String(rhsRaw);
      return true;
    }));
  }
  const aggM = rawCols.trim().match(/^(COUNT|SUM|AVG|MIN|MAX)\(\s*(\*|[a-zA-Z_][a-zA-Z0-9_]*)\s*\)$/i);
  if (aggM) {
    const fn = aggM[1].toUpperCase();
    const field = aggM[2];
    const nums = field === '*' ? [] : rows.map(r => Number(r[field])).filter(Number.isFinite);
    let val = 0;
    if (fn === 'COUNT') val = field === '*' ? rows.length : rows.filter(r => r[field] !== undefined && r[field] !== null && r[field] !== '').length;
    else if (fn === 'SUM') val = nums.reduce((a, b) => a + b, 0);
    else if (fn === 'AVG') val = nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100 : 0;
    else if (fn === 'MIN') val = nums.length ? Math.min(...nums) : null;
    else if (fn === 'MAX') val = nums.length ? Math.max(...nums) : null;
    return { ok: true, cols: [`${fn}(${field})`], rows: [[val]], total: 1 };
  }
  if (orderCol) {
    const dir = String(orderDir || 'ASC').toUpperCase() === 'DESC' ? -1 : 1;
    rows.sort((a, b) => String(a[orderCol] ?? '').localeCompare(String(b[orderCol] ?? ''), undefined, { numeric: true }) * dir);
  }
  const limit = Math.min(25, Math.max(1, Number(limitStr) || 12));
  const sliced = rows.slice(0, limit);
  const cols = rawCols.trim() === '*'
    ? [...new Set(sliced.flatMap(r => Object.keys(r)).filter(k => k !== 'notes' && k !== 'body').slice(0, 6))]
    : rawCols.split(',').map(c => c.trim().replace(/^"|"$/g, '')).filter(Boolean).slice(0, 8);
  return {
    ok: true,
    cols: cols.length ? cols : ['id'],
    rows: sliced.map(r => (cols.length ? cols : ['id']).map(c => {
      const v = r[c];
      if (v === null || v === undefined) return '';
      if (typeof v === 'object') return JSON.stringify(v).slice(0, 80);
      return String(v).slice(0, 80);
    })),
    total: rows.length,
  };
}

function wireFridayCodeButtons(rootEl) {
  if (!rootEl || !rootEl.querySelectorAll) return;
  for (const btn of rootEl.querySelectorAll('.friday-code-copy')) {
    if (btn.dataset.wired) continue;
    btn.dataset.wired = '1';
    btn.addEventListener('click', () => {
      const codeEl = btn.closest('.friday-code-wrap')?.querySelector('pre code');
      const codeText = codeEl ? codeEl.textContent || '' : '';
      if (!codeText) return;
      navigator.clipboard?.writeText(codeText).then(() => {
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = 'Copy code'; }, 1400);
      }).catch(() => {});
    });
  }
  for (const btn of rootEl.querySelectorAll('.friday-table-copy')) {
    if (btn.dataset.wired) continue;
    btn.dataset.wired = '1';
    btn.addEventListener('click', () => {
      const table = btn.closest('.friday-table-wrap')?.querySelector('table');
      if (!table) return;
      const rows = [...table.querySelectorAll('tr')].map(tr =>
        [...tr.querySelectorAll('th, td')].map(cell => (cell.textContent || '').replace(/\s+/g, ' ').trim()).join('\t')
      ).join('\n');
      if (!rows) return;
      navigator.clipboard?.writeText(rows).then(() => {
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = 'Copy table'; }, 1400);
      }).catch(() => {});
    });
  }
  for (const btn of rootEl.querySelectorAll('.friday-cmd-approve')) {
    if (btn.dataset.wired) continue;
    btn.dataset.wired = '1';
    btn.addEventListener('click', () => {
      const codeEl = btn.closest('.friday-cmd-wrap')?.querySelector('pre code');
      const cmdText = codeEl ? codeEl.textContent || '' : '';
      if (!cmdText) return;
      navigator.clipboard?.writeText(cmdText).then(() => {
        btn.textContent = 'Approved & copied';
        setTimeout(() => { btn.textContent = 'Approve & copy'; }, 1800);
      }).catch(() => {});
    });
  }
  for (const btn of rootEl.querySelectorAll('.friday-cmd-run')) {
    if (btn.dataset.wired) continue;
    btn.dataset.wired = '1';
    btn.addEventListener('click', () => {
      const wrap = btn.closest('.friday-cmd-wrap');
      const codeEl = wrap?.querySelector('pre code');
      const outEl = wrap?.querySelector('.friday-sandbox-out');
      const cmdText = codeEl ? codeEl.textContent || '' : '';
      if (!outEl || !cmdText.trim()) return;
      const tk = window.DIARY75FridayToolkit;
      const res = tk?.runVirtualRepoCommand ? tk.runVirtualRepoCommand(readRepoIndex(), cmdText) : { ok: false, output: 'Toolkit unavailable.' };
      outEl.hidden = false;
      outEl.className = `friday-sandbox-out ${res.ok ? 'is-ok' : 'is-err'}`;
      outEl.textContent = res.output;
    });
  }
  for (const btn of rootEl.querySelectorAll('.friday-code-run')) {
    if (btn.dataset.wired) continue;
    btn.dataset.wired = '1';
    btn.addEventListener('click', async () => {
      const wrap = btn.closest('.friday-code-wrap');
      const codeEl = wrap?.querySelector('pre code');
      const outEl = wrap?.querySelector('.friday-sandbox-out');
      const lang = String(btn.dataset.lang || '').toLowerCase();
      const rawCode = codeEl ? codeEl.textContent || '' : '';
      if (!outEl || !rawCode.trim()) return;
      outEl.hidden = false;
      outEl.textContent = 'Running in sandbox…';
      const attachFixErrorBtn = (errText) => {
        const fixBtn = document.createElement('button');
        fixBtn.type = 'button';
        fixBtn.className = 'friday-fix-err-btn';
        fixBtn.textContent = '✦ Fix this error';
        fixBtn.addEventListener('click', () => {
          const inp = $f('fridayPrompt');
          const form = $f('fridayForm');
          if (!inp || !form) return;
          inp.value = `This ${lang.toUpperCase()} snippet failed in the sandbox. Fix the exact bug and explain the root cause briefly:\n\n\`\`\`${lang}\n${rawCode.slice(0, 1800)}\n\`\`\`\n\nError:\n${String(errText || '').slice(0, 600)}`;
          inp.dispatchEvent(new Event('input'));
          form.requestSubmit();
        });
        outEl.append(document.createElement('br'), fixBtn);
      };
      if (lang === 'js' || lang === 'javascript') {
        const res = await runSandboxedJs(rawCode);
        outEl.className = `friday-sandbox-out ${res.ok ? 'is-ok' : 'is-err'}`;
        outEl.textContent = `${res.output}\n(${res.ms}ms · isolated iframe sandbox)`;
        if (!res.ok) attachFixErrorBtn(res.output);
        logTelemetryEvent({ type: 'sandbox_run', lang: 'js', ok: res.ok, ms: res.ms });
      } else if (lang === 'sql') {
        const res = runLocalSqlQuery(rawCode);
        logTelemetryEvent({ type: 'sandbox_run', lang: 'sql', ok: res.ok });
        if (!res.ok) {
          outEl.className = 'friday-sandbox-out is-err';
          outEl.textContent = res.error;
          attachFixErrorBtn(res.error);
        } else {
          outEl.className = 'friday-sandbox-out is-ok';
          const thead = `<thead><tr>${res.cols.map(c => `<th>${escapeText(c)}</th>`).join('')}</tr></thead>`;
          const tbody = `<tbody>${res.rows.map(r => `<tr>${r.map(v => `<td>${escapeText(v)}</td>`).join('')}</tr>`).join('')}</tbody>`;
          outEl.innerHTML = `<div class="friday-sql-meta">${res.total} matching row(s) (read-only planner snapshot)</div><div class="friday-sql-scroll"><table class="friday-sql-table">${thead}${tbody}</table></div>`;
        }
      } else if (lang === 'json') {
        try {
          const parsed = JSON.parse(rawCode);
          outEl.className = 'friday-sandbox-out is-ok';
          outEl.textContent = `Valid JSON (${Array.isArray(parsed) ? `${parsed.length} items` : `${Object.keys(parsed || {}).length} keys`})\n${JSON.stringify(parsed, null, 2).slice(0, 2000)}`;
        } catch (err) {
          outEl.className = 'friday-sandbox-out is-err';
          const msg = `Invalid JSON: ${err?.message || 'parse error'}`;
          outEl.textContent = msg;
          attachFixErrorBtn(msg);
        }
      }
    });
  }
  for (const tw of rootEl.querySelectorAll('.friday-widget-timer')) {
    if (tw.dataset.wired) continue;
    tw.dataset.wired = '1';
    const totalSec = Math.max(10, Math.min(10800, Number(tw.dataset.seconds) || 1500));
    let left = totalSec;
    let iv = null;
    const display = tw.querySelector('.friday-timer-clock');
    const startBtn = tw.querySelector('[data-timer="toggle"]');
    const resetBtn = tw.querySelector('[data-timer="reset"]');
    const fmtClock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    const render = () => { if (display) display.textContent = fmtClock(left); };
    render();
    startBtn?.addEventListener('click', () => {
      if (iv) {
        clearInterval(iv); iv = null;
        startBtn.textContent = 'Start';
      } else {
        if (left <= 0) left = totalSec;
        startBtn.textContent = 'Pause';
        iv = setInterval(() => {
          left = Math.max(0, left - 1);
          render();
          if (left === 0) {
            clearInterval(iv); iv = null;
            startBtn.textContent = 'Start';
            window.toast?.(`⏱ Timer complete: ${tw.dataset.label || 'Focus block'}`);
          }
        }, 1000);
      }
    });
    resetBtn?.addEventListener('click', () => {
      if (iv) { clearInterval(iv); iv = null; }
      left = totalSec;
      if (startBtn) startBtn.textContent = 'Start';
      render();
    });
  }
}

function renderFridayDiffWidget(rawEscapedCode) {
  const lines = String(rawEscapedCode || '').replace(/^\n+|\n+$/g, '').split('\n');
  let adds = 0, dels = 0;
  const rows = lines.map((line) => {
    let cls = 'diff-ctx';
    if (line.startsWith('+') && !line.startsWith('+++')) { cls = 'diff-add'; adds++; }
    else if (line.startsWith('-') && !line.startsWith('---')) { cls = 'diff-del'; dels++; }
    else if (line.startsWith('@@')) cls = 'diff-hunk';
    return `<div class="friday-diff-line ${cls}">${line || '&nbsp;'}</div>`;
  }).join('');
  return `<div class="friday-widget friday-diff-wrap"><div class="friday-code-head"><span class="friday-code-lang">DIFF · +${adds} −${dels}</span></div><div class="friday-diff-body">${rows}</div></div>`;
}

function renderFridayTimerWidget(rawCode) {
  const unesc = String(rawCode || '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();
  let minutes = 25;
  let label = 'Focus block';
  try {
    if (unesc.startsWith('{')) {
      const obj = JSON.parse(unesc);
      if (Number(obj.minutes) > 0) minutes = Number(obj.minutes);
      if (obj.label) label = String(obj.label).slice(0, 60);
    } else {
      const mm = unesc.match(/(\d{1,3})\s*(m|min|mins|minutes|s|sec)?/i);
      if (mm) minutes = /^s/i.test(mm[2] || '') ? Math.max(10 / 60, Number(mm[1]) / 60) : Number(mm[1]);
      const rest = unesc.replace(/^\d{1,3}\s*(m|min|mins|minutes|s|sec)?\s*[-–:]?\s*/i, '').trim();
      if (rest) label = rest.slice(0, 60);
    }
  } catch {}
  const seconds = Math.round(Math.max(10, Math.min(10800, minutes * 60)));
  return `<div class="friday-widget friday-widget-timer" data-seconds="${seconds}" data-label="${escapeText(label)}">
    <div class="friday-timer-info"><span class="friday-timer-label">${escapeText(label)}</span><strong class="friday-timer-clock">${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}</strong></div>
    <div class="friday-timer-btns"><button type="button" class="btn small soft" data-timer="toggle">Start</button><button type="button" class="btn small ghost" data-timer="reset">Reset</button></div>
  </div>`;
}

function renderFridayScheduleWidget(rawCode) {
  const unesc = String(rawCode || '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();
  let items = [];
  try {
    const parsed = JSON.parse(unesc);
    if (Array.isArray(parsed)) items = parsed.slice(0, 12);
  } catch {}
  if (!items.length) return null;
  const rows = items.map((it) => {
    const time = escapeText(String(it.time || it.start || '—').slice(0, 20));
    const title = escapeText(String(it.title || it.label || 'Block').slice(0, 70));
    const dur = it.duration ? `<span class="friday-sched-dur">${escapeText(String(it.duration).slice(0, 16))}</span>` : '';
    const conflict = it.conflict ? ' is-conflict' : '';
    return `<div class="friday-sched-row${conflict}"><span class="friday-sched-time">${time}</span><span class="friday-sched-title">${title}</span>${dur}</div>`;
  }).join('');
  return `<div class="friday-widget friday-sched-wrap"><div class="friday-code-head"><span class="friday-code-lang">SCHEDULE TIMELINE · ${items.length} block(s)</span></div><div class="friday-sched-body">${rows}</div></div>`;
}

function renderFridayMarkdown(raw = '') {
  // Always escape HTML first so no untrusted markup can ever execute
  const esc = escapeText(raw);
  const codeBlocks = [];
  let text = esc.replace(/```([a-zA-Z0-9_+#.-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    const cleanLang = (lang || '').trim().slice(0, 24) || 'code';
    const lowerLang = cleanLang.toLowerCase();
    if (lowerLang === 'diff') {
      codeBlocks.push(renderFridayDiffWidget(code));
      return `\u0000CODE${idx}\u0000`;
    }
    if (lowerLang === 'timer') {
      codeBlocks.push(renderFridayTimerWidget(code));
      return `\u0000CODE${idx}\u0000`;
    }
    if (lowerLang === 'schedule') {
      const schedHtml = renderFridayScheduleWidget(code);
      if (schedHtml) {
        codeBlocks.push(schedHtml);
        return `\u0000CODE${idx}\u0000`;
      }
    }
    const rawTrimmed = code.replace(/^\n+|\n+$/g, '');
    if (['sh', 'bash', 'shell', 'zsh', 'terminal', 'console', 'cmd'].includes(lowerLang)) {
      const unescCmd = rawTrimmed.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
      const cls = window.DIARY75FridayToolkit?.classifyShellCommand
        ? window.DIARY75FridayToolkit.classifyShellCommand(unescCmd)
        : { level: 'caution', label: 'REVIEW BEFORE RUNNING', reasons: [], isVirtualRepoCmd: false };
      const runRepoBtn = cls.isVirtualRepoCmd
        ? `<button type="button" class="friday-cmd-run">▶ Preview on repo</button>`
        : '';
      const reasonLine = cls.reasons?.length
        ? `<div class="friday-cmd-note">${escapeText(cls.reasons.join(' · '))}</div>`
        : '';
      codeBlocks.push(
        `<div class="friday-cmd-wrap is-${cls.level}"><div class="friday-cmd-head"><div class="friday-cmd-meta"><span class="friday-code-lang">${cleanLang}</span><span class="friday-cmd-badge is-${cls.level}">${escapeText(cls.label)}</span></div><div class="friday-code-btns">${runRepoBtn}<button type="button" class="friday-cmd-approve">Approve &amp; copy</button></div></div>${reasonLine}<pre class="friday-code"><code>${rawTrimmed}</code></pre><div class="friday-sandbox-out" hidden></div></div>`
      );
      return `\u0000CODE${idx}\u0000`;
    }
    const runnable = ['js', 'javascript', 'sql', 'json'].includes(lowerLang);
    const runBtn = runnable
      ? `<button type="button" class="friday-code-run" data-lang="${escapeText(lowerLang)}">▶ Run</button>`
      : '';
    codeBlocks.push(
      `<div class="friday-code-wrap"><div class="friday-code-head"><span class="friday-code-lang">${cleanLang}</span><div class="friday-code-btns">${runBtn}<button type="button" class="friday-code-copy">Copy code</button></div></div><pre class="friday-code"><code>${rawTrimmed}</code></pre><div class="friday-sandbox-out" hidden></div></div>`
    );
    return `\u0000CODE${idx}\u0000`;
  });
  const lines = text.split('\n');
  const out = [];
  let inList = false;
  let listTag = 'ul';
  const closeList = () => { if (inList) { out.push(`</${listTag}>`); inList = false; } };
  const inlineFmt = s => s
    .replace(/\[([^\]]+)\]\((https:\/\/[^\s)<>"']+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/`([^`\n]+)`/g, '<code class="friday-inline-code">$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');

  const splitPipeRow = (rowStr) => {
    let s = String(rowStr || '').trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|')) s = s.slice(0, -1);
    return s.split('|').map(c => c.trim());
  };
  const isTableSep = (rowStr) => {
    const t = String(rowStr || '').trim();
    if (!t.includes('|') || !t.includes('-')) return false;
    const cells = splitPipeRow(t);
    return cells.length >= 2 && cells.every(c => /^:?-{2,}:?$/.test(c));
  };

  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t) { closeList(); continue; }
    const cm = t.match(/^\u0000CODE(\d+)\u0000$/);
    if (cm) { closeList(); out.push(codeBlocks[Number(cm[1])]); continue; }
    if (t.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      closeList();
      const headers = splitPipeRow(t);
      i += 2;
      const bodyRows = [];
      while (i < lines.length) {
        const rt = lines[i].trim();
        if (!rt || !rt.includes('|') || /^\u0000CODE(\d+)\u0000$/.test(rt)) { i -= 1; break; }
        bodyRows.push(splitPipeRow(rt));
        i += 1;
      }
      const thead = `<thead><tr>${headers.map(h => `<th>${inlineFmt(h)}</th>`).join('')}</tr></thead>`;
      const tbody = bodyRows.length
        ? `<tbody>${bodyRows.map(r => `<tr>${headers.map((_, idx) => `<td>${inlineFmt(r[idx] || '')}</td>`).join('')}</tr>`).join('')}</tbody>`
        : '';
      out.push(`<div class="friday-table-wrap"><div class="friday-table-head"><span class="friday-code-lang">TABLE · ${bodyRows.length} row(s)</span><button type="button" class="friday-table-copy">Copy table</button></div><div class="friday-table-scroll"><table class="friday-md-table">${thead}${tbody}</table></div></div>`);
      continue;
    }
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

const OFFLINE_NOTE_DB = 'diary75_offline_queue';
const OFFLINE_NOTE_STORE = 'notes';
const OFFLINE_NOTE_LS_KEY = 'diary75_offline_notes_v1';

function openOfflineNoteDb() {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') { resolve(null); return; }
      const req = indexedDB.open(OFFLINE_NOTE_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(OFFLINE_NOTE_STORE)) {
          db.createObjectStore(OFFLINE_NOTE_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function queueOfflineNote(entry) {
  if (!entry || !entry.id) return false;
  const db = await openOfflineNoteDb();
  if (db) {
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(OFFLINE_NOTE_STORE, 'readwrite');
        tx.objectStore(OFFLINE_NOTE_STORE).put(entry);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
      return true;
    } catch {}
  }
  try {
    const raw = localStorage.getItem(OFFLINE_NOTE_LS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = Array.isArray(list) ? list.filter(x => x?.id !== entry.id) : [];
    next.push(entry);
    localStorage.setItem(OFFLINE_NOTE_LS_KEY, JSON.stringify(next.slice(-50)));
    return true;
  } catch {
    return false;
  }
}

async function readOfflineNoteQueue() {
  const out = [];
  const db = await openOfflineNoteDb();
  if (db) {
    try {
      const items = await new Promise((resolve) => {
        const tx = db.transaction(OFFLINE_NOTE_STORE, 'readonly');
        const req = tx.objectStore(OFFLINE_NOTE_STORE).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      });
      out.push(...items);
    } catch {}
  }
  try {
    const raw = localStorage.getItem(OFFLINE_NOTE_LS_KEY);
    const lsItems = raw ? JSON.parse(raw) : [];
    if (Array.isArray(lsItems)) out.push(...lsItems);
  } catch {}
  const seen = new Set();
  return out.filter(it => {
    if (!it || !it.id || seen.has(it.id)) return false;
    seen.add(it.id);
    return true;
  });
}

async function clearOfflineNoteIds(ids = []) {
  if (!ids.length) return;
  const db = await openOfflineNoteDb();
  if (db) {
    try {
      await new Promise((resolve) => {
        const tx = db.transaction(OFFLINE_NOTE_STORE, 'readwrite');
        const store = tx.objectStore(OFFLINE_NOTE_STORE);
        for (const id of ids) store.delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch {}
  }
  try {
    const raw = localStorage.getItem(OFFLINE_NOTE_LS_KEY);
    const lsItems = raw ? JSON.parse(raw) : [];
    if (Array.isArray(lsItems)) {
      const idSet = new Set(ids);
      const keep = lsItems.filter(it => it && !idSet.has(it.id));
      if (keep.length) localStorage.setItem(OFFLINE_NOTE_LS_KEY, JSON.stringify(keep));
      else localStorage.removeItem(OFFLINE_NOTE_LS_KEY);
    }
  } catch {}
}

let flushingOfflineNotes = false;
async function flushOfflineNoteQueue() {
  if (flushingOfflineNotes || navigator.onLine === false) return 0;
  const d = window.DIARY75?.getData?.();
  if (!d) return 0;
  flushingOfflineNotes = true;
  try {
    const queued = await readOfflineNoteQueue();
    if (!queued.length) return 0;
    const next = JSON.parse(JSON.stringify(d));
    next.journal = Array.isArray(next.journal) ? next.journal : [];
    const existingIds = new Set(next.journal.map(j => j?.id).filter(Boolean));
    let added = 0;
    const syncedIds = [];
    for (const entry of queued) {
      syncedIds.push(entry.id);
      if (!existingIds.has(entry.id)) {
        next.journal.push(entry);
        existingIds.add(entry.id);
        added += 1;
      }
    }
    if (added > 0) window.DIARY75.replaceData(next);
    await clearOfflineNoteIds(syncedIds);
    if (added > 0 && typeof window.toast === 'function') {
      window.toast(`Synced ${added} offline journal note${added === 1 ? '' : 's'}.`);
    }
    return added;
  } catch {
    return 0;
  } finally {
    flushingOfflineNotes = false;
  }
}

try {
  window.addEventListener('online', () => { flushOfflineNoteQueue(); });
} catch {}

function saveFridayReplyToJournal(text) {
  const firstLine = String(text || '').split('\n').map(x => x.replace(/^[#*\-\s]+/, '').trim()).find(Boolean) || 'Note from FRIDAY';
  const entry = {
    id: `frj_${Date.now().toString(36)}`,
    title: firstLine.slice(0, 72),
    body: String(text || '').slice(0, 6000),
    mood: 'Focused',
    tags: ['friday'],
    date: localToday(),
    created: new Date().toISOString()
  };
  const d = window.DIARY75?.getData?.();
  if (!d || navigator.onLine === false) {
    queueOfflineNote(entry).then((ok) => {
      if (typeof window.toast === 'function') {
        window.toast(ok ? 'Saved offline — will sync when back online.' : 'Could not save journal note right now.');
      }
    });
    return;
  }
  try {
    const next = JSON.parse(JSON.stringify(d));
    next.journal = Array.isArray(next.journal) ? next.journal : [];
    next.journal.push(entry);
    window.DIARY75.replaceData(next);
    if (typeof window.toast === 'function') window.toast('Saved to your Journal. ♡');
  } catch {
    queueOfflineNote(entry).then((ok) => {
      if (typeof window.toast === 'function') {
        window.toast(ok ? 'Saved offline — will sync when back online.' : 'Could not save journal note right now.');
      }
    });
  }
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
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'friday-mini-act';
    retryBtn.textContent = '↻ Retry';
    retryBtn.title = 'Regenerate reply';
    retryBtn.addEventListener('click', () => {
      if (isSending) return;
      const history = readHistory();
      const lastUser = [...history].reverse().find(m => m.role === 'user');
      if (lastUser && lastUser.text) {
        const inp = $f('fridayPrompt');
        if (inp) {
          inp.value = lastUser.text.replace(/\n\[Attached:.*?\]$/s, '');
          inp.focus();
        }
        $f('fridayForm')?.requestSubmit?.();
      }
    });
    const toneWrap = document.createElement('span');
    toneWrap.className = 'friday-tone-retry';
    for (const [modeKey, label] of [['coach', 'Study'], ['gentle', 'Cozy'], ['direct', 'Direct']]) {
      const tBtn = document.createElement('button');
      tBtn.type = 'button';
      tBtn.className = 'friday-tone-chip';
      tBtn.textContent = label;
      tBtn.title = `Regenerate in ${label} tone`;
      tBtn.addEventListener('click', () => {
        if (isSending) return;
        const history = readHistory();
        const lastUser = [...history].reverse().find(m => m.role === 'user');
        if (lastUser && lastUser.text) {
          setDecisionMode(modeKey);
          const inp = $f('fridayPrompt');
          if (inp) {
            inp.value = lastUser.text.replace(/\n\[Attached:.*?\]$/s, '');
            inp.focus();
          }
          $f('fridayForm')?.requestSubmit?.();
        }
      });
      toneWrap.append(tBtn);
    }
    const taskBtn = document.createElement('button');
    taskBtn.type = 'button';
    taskBtn.className = 'friday-mini-act';
    taskBtn.textContent = '＋ Task';
    taskBtn.title = 'Turn this reply into a task for today';
    taskBtn.addEventListener('click', () => {
      const firstLine = String(text || '')
        .replace(/[`*_#>-]+/g, ' ')
        .split('\n')
        .map(s => s.trim())
        .find(Boolean) || 'Follow up with FRIDAY';
      const title = firstLine.length > 90 ? firstLine.slice(0, 87).trim() + '…' : firstLine;
      if (typeof window.DIARY75?.getData === 'function' && typeof window.addPinkHourRitual === 'function') {
        const inp = document.getElementById('phRitualInput');
        if (inp) {
          inp.value = title;
          window.addPinkHourRitual();
          taskBtn.textContent = 'Added ✓';
          taskBtn.disabled = true;
          return;
        }
      }
      navigator.clipboard?.writeText(title).catch(() => {});
      taskBtn.textContent = 'Copied ✓';
      taskBtn.disabled = true;
    });
    actions.append(copyBtn, taskBtn, jBtn, retryBtn, toneWrap);
  }
  const st = window.DIARY75Storage;
  if (st?.detectCasualDeadlineChips) {
    try {
      const history = readHistory();
      const lastUser = [...history].reverse().find(m => m.role === 'user');
      const chips = lastUser?.text ? st.detectCasualDeadlineChips(lastUser.text, localToday()) : [];
      if (chips.length) {
        const chipRow = document.createElement('div');
        chipRow.className = 'friday-inline-chips';
        for (const chip of chips) {
          const cb = document.createElement('button');
          cb.type = 'button';
          cb.className = 'friday-inline-chip';
          cb.textContent = chip.label;
          cb.addEventListener('click', () => {
            const d = window.DIARY75?.getData?.();
            if (!d) return;
            const next = JSON.parse(JSON.stringify(d));
            if (chip.kind === 'uni') {
              next.assessments = Array.isArray(next.assessments) ? next.assessments : [];
              next.assessments.push({ id: `frq_${Date.now().toString(36)}`, title: chip.title, subject: '', type: 'Quiz', date: chip.date, done: false });
              window.DIARY75.replaceData(next);
              window.toast?.(`Added "${chip.title}" to Uni deadlines.`);
            } else {
              next.tasks = Array.isArray(next.tasks) ? next.tasks : [];
              next.tasks.push({ id: `frt_${Date.now().toString(36)}`, title: chip.title, date: chip.date, priority: 'Normal', done: false });
              window.DIARY75.replaceData(next);
              window.toast?.(`Added task "${chip.title}" for ${chip.date}.`);
            }
            cb.textContent = 'Added ✓';
            cb.disabled = true;
          });
          chipRow.append(cb);
        }
        actions.append(chipRow);
      }
    } catch {}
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
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'friday-msg-edit-btn';
    editBtn.textContent = 'Edit';
    editBtn.title = 'Edit and resend this message';
    editBtn.addEventListener('click', () => {
      const inp = $f('fridayPrompt');
      if (!inp) return;
      inp.value = String(text || '').replace(/\n\[Attached:.*?\]$/s, '');
      inp.focus();
      inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    head.append(editBtn);
    const p = document.createElement('p');
    p.setAttribute('dir', 'auto');
    p.textContent = text;
    el.append(p);
  } else {
    const body = document.createElement('div');
    body.className = 'friday-md';
    body.setAttribute('dir', 'auto');
    body.innerHTML = renderFridayMarkdown(text);
    wireFridayCodeButtons(body);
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
  let latestText = '';
  let rafId = 0;
  let closed = false;
  const nearBottom = (el) => (el.scrollHeight - el.scrollTop - el.clientHeight) < 140;
  const stripLeakedActionBlocks = (txt) => String(txt || '')
    .replace(/```(?:json)?\s*\{\s*"actions"\s*:[\s\S]*?```/gi, '')
    .replace(/```(?:json)?\s*\{\s*"actions"\s*:[\s\S]*$/i, '')
    .trim();
  const flush = () => {
    rafId = 0;
    if (closed) return;
    const html = renderFridayMarkdown(stripLeakedActionBlocks(latestText));
    for (const p of pairs) {
      const stick = nearBottom(p.container);
      if (p.body) p.body.innerHTML = html;
      if (stick) p.container.scrollTop = p.container.scrollHeight;
    }
  };
  return {
    update(markdownText) {
      if (closed || !markdownText) return;
      latestText = markdownText;
      if (!rafId) {
        rafId = typeof requestAnimationFrame === 'function'
          ? requestAnimationFrame(flush)
          : setTimeout(flush, 16);
      }
    },
    finalize(finalText, sources = []) {
      closed = true;
      if (rafId) {
        try {
          if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
          else clearTimeout(rafId);
        } catch {}
        rafId = 0;
      }
      const cleanFinal = stripLeakedActionBlocks(finalText) || finalText;
      const html = renderFridayMarkdown(cleanFinal);
      for (const p of pairs) {
        const stick = nearBottom(p.container);
        if (p.body) {
          p.body.innerHTML = html;
          wireFridayCodeButtons(p.body);
        }
        p.el.querySelectorAll('.friday-msg-actions, .friday-sources').forEach(n => n.remove());
        const actions = buildAssistantActionsEl(cleanFinal);
        if (actions) p.el.append(actions);
        appendSearchSources(p.el, sources);
        if (stick) p.container.scrollTop = p.container.scrollHeight;
      }
    },
    remove() {
      closed = true;
      if (rafId) {
        try {
          if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
          else clearTimeout(rafId);
        } catch {}
        rafId = 0;
      }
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
  const deskEl = $f('fridayDeskMain');
  if (deskEl && who === 'YOU') deskEl.dataset.hasConvo = 'true';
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

function removeAllTypingBubbles() {
  for (const container of [$f('fridayMessages'), $f('fridayQuickMessages')]) {
    container?.querySelectorAll?.('.friday-typing').forEach(dot => dot.closest('.friday-msg')?.remove());
  }
}

function showTypingBubble(initialStage = 'Preparing context…') {
  const nodes = [];
  const makeNode = () => {
    const el = document.createElement('div');
    el.className = 'friday-msg friday-msg-assistant';
    el.innerHTML = `<div class="friday-msg-head"><strong>FRIDAY</strong><span class="friday-msg-time friday-typing-stage">${escapeText(initialStage)}</span></div><div class="friday-typing" aria-label="FRIDAY is thinking"><i></i><i></i><i></i></div>`;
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
    setStage(label) {
      const txt = String(label || '').trim();
      if (!txt) return;
      nodes.forEach(n => {
        const st = n.querySelector('.friday-typing-stage');
        if (st) st.textContent = txt;
      });
    },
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
  const deskMain = $f('fridayDeskMain');
  if (deskMain) deskMain.dataset.hasConvo = history.length > 0 ? 'true' : 'false';
  if (!history.length) {
    const loops = getOpenLoops();
    const live = captureLiveAwareness();
    const epLoop = loops.find(l => l.kind === 'episodic')?.text;
    const deadlineLoop = loops.find(l => l.kind === 'deadline' && l.urgent)?.text;
    const epHint = epLoop ? ` Last time we touched on ${epLoop.replace(/^\d{4}-\d{2}-\d{2}\s+/, '').slice(0, 72)}.` : '';
    const deadlineHint = deadlineLoop ? ` Heads-up: ${deadlineLoop}.` : '';
    const hr = new Date().getHours();
    const greet = hr < 12 ? 'Good morning, Hana' : hr < 17 ? 'Good afternoon, Hana' : hr < 22 ? 'Good evening, Hana' : 'Late-night check-in, Hana';
    const gapHint = live.hoursSinceLastChat !== null && live.hoursSinceLastChat >= 12
      ? ' Lovely to have you back.'
      : '';
    const energyHint = live.energyContext?.isLowEnergy
      ? " Looks like a softer-energy day — we can keep things light."
      : '';
    const opening = `${greet}.${gapHint}${deadlineHint || epHint || energyHint || " What's on your mind today?"}`;
    const welcomeEl = bubble('FRIDAY', opening, '');
    if (welcomeEl) {
      welcomeEl.classList.add('friday-welcome-card');
      const starters = live.energyContext?.isLowEnergy
        ? [
            ['20m gentle reset', 'Give me one calm 20-minute reset I can start right now.'],
            ['Lighten today', 'Look at today and help me trim anything non-essential so I can protect my rest.'],
            ['Uni deadlines', 'Check my upcoming uni deadlines and tell me what matters most next.'],
            ['Just talk', 'Hey FRIDAY, I just want to chat for a minute.'],
          ]
        : [
            ['Plan my day', 'Help me make a realistic, gentle plan for today based on what is open.'],
            ['20m gentle reset', 'Give me one calm 20-minute reset I can start right now.'],
            ['Uni deadlines', 'Check my upcoming uni deadlines and tell me what matters most next.'],
            ['Just talk', 'Hey FRIDAY, I just want to chat for a minute.'],
          ];
      const chipRow = document.createElement('div');
      chipRow.className = 'friday-starter-row';
      for (const [label, prompt] of starters) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'friday-starter-chip';
        b.textContent = label;
        b.addEventListener('click', () => {
          const inp = $f('fridayPrompt');
          if (!inp || isSending) return;
          inp.value = prompt;
          inp.focus();
          $f('fridayForm')?.requestSubmit?.();
        });
        chipRow.append(b);
      }
      welcomeEl.append(chipRow);
    }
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
  const sync = window.DIARY75Integrations?.getSyncState?.() || null;
  const online = (typeof navigator === 'undefined' || navigator.onLine !== false) && sync?.online !== false;
  const syncErr = String(sync?.lastContinuityError || sync?.lastSyncError || '').trim();
  const isSyncing = Boolean(sync?.syncInProgress || sync?.continuitySyncInProgress);
  const isSynced = Boolean(sync?.continuityConfirmed && online && !syncErr);
  const isPaused = Boolean(sync && sync.autoSync === false && !sync.continuityConfirmed);

  let label = 'Private assistant · sign in to unlock FRIDAY';
  let qlabel = 'Locked · sign in to chat';
  let mode = 'local';
  let syncStateAttr = 'local';

  if (!signedIn) {
    label = 'Locked · sign in to unlock FRIDAY';
    qlabel = 'Locked · sign in to chat';
    mode = 'local';
    syncStateAttr = 'signed_out';
  } else {
    let prefix = 'Signed-in smart assistant';
    if (hasEndpoint) {
      prefix = 'Connected to secure FRIDAY Worker';
      mode = 'cloud';
    } else if (isWorkerBackend() && lastServerStatus?.ownerLocked === false) {
      prefix = 'Worker owner access not configured (403 fail-closed)';
      mode = 'local';
    } else if (builtInAiReady) {
      prefix = isWorkerBackend() ? 'Live FRIDAY Worker AI active' : 'Live FRIDAY AI active';
      mode = 'cloud';
    }

    let syncNote = 'checking cross-device memory…';
    if (!online) {
      syncStateAttr = 'offline';
      syncNote = 'offline (changes saved locally)';
      qlabel = 'Offline · saved on this device';
    } else if (isSyncing) {
      syncStateAttr = 'syncing';
      syncNote = 'syncing cross-device memory…';
      qlabel = mode === 'cloud' ? 'Live AI · syncing memory…' : 'Syncing memory…';
    } else if (syncErr) {
      syncStateAttr = 'error';
      syncNote = `sync failed: ${syncErr}`;
      qlabel = `Sync error: ${syncErr}`;
    } else if (isSynced) {
      syncStateAttr = 'synced';
      syncNote = 'cross-device memory synced';
      qlabel = mode === 'cloud' ? 'Live AI · cross-device memory synced' : 'Synced helper · cross-device memory synced';
    } else if (isPaused) {
      syncStateAttr = 'paused';
      syncNote = 'auto-sync paused (saved locally)';
      qlabel = mode === 'cloud' ? 'Live AI · auto-sync paused' : 'Local helper · auto-sync paused';
    } else {
      syncStateAttr = 'pending';
      syncNote = 'checking cross-device memory…';
      qlabel = mode === 'cloud' ? 'Live AI · checking memory sync…' : 'Smart helper · checking memory sync…';
    }

    label = `${prefix} · ${syncNote}`;
  }

  if (badge) {
    badge.textContent = label;
    badge.dataset.mode = mode;
    badge.dataset.syncState = syncStateAttr;
    badge.style.color = syncStateAttr === 'error' ? '#b42355' : '';
  }
  if (qbadge) {
    qbadge.textContent = qlabel;
    qbadge.style.color = syncStateAttr === 'error' ? '#b42355' : '';
  }
  const webBtn = $f('fridayWebSearchBtn');
  if (webBtn) {
    const searchBlocked = isWorkerRouteUnsupported('search');
    webBtn.hidden = searchBlocked;
    webBtn.disabled = searchBlocked;
  }
  if (typeof renderConnectorsList === 'function') renderConnectorsList();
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

  const focusProg = (() => {
    try {
      const fs = JSON.parse(localStorage.getItem('diary75_focus') || '{}');
      return window.DIARY75Core?.computeFocusProgress ? window.DIARY75Core.computeFocusProgress(fs, today) : null;
    } catch { return null; }
  })();
  const lines = [
    ['Open today', dueToday.length],
    ['Overdue', overdue.length],
    ['Uni deadlines', upcomingUni.length],
    ['Active goals', activeGoals.length],
    ['Workouts logged', (data.workouts || []).length],
    ...(focusProg ? [['Focus keepsakes', `${focusProg.unlockedCount}/${focusProg.totalRewards}`]] : []),
    ...((() => { try { const c = window.DIARY75Challenge?.getSummary?.(); return c ? [[`${c.modeName}`, `Day ${c.currentDay}/75 (${c.todayDone}/${c.todayTotal})`]] : []; } catch { return []; } })())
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
    : `<div class="friday-next-deadline">No upcoming Uni deadlines.</div>`) + (focusProg?.next
    ? `<div class="friday-next-deadline">Next charm: <em>${escapeText(focusProg.next.title)}</em> (${focusProg.next.remaining} left)</div>`
    : '') +
    `<div class="friday-next-deadline">${escapeText(integrationNote)}</div>`;
  renderFridayMind();
}

function stateClassForHealth(status) {
  switch (status) {
    case 'HEALTHY': return 's-healthy';
    case 'DEGRADED': return 's-degraded';
    case 'UNAVAILABLE': return 's-unavailable';
    case 'PERMISSION REQUIRED': return 's-permission';
    case 'NOT CONFIGURED': return 's-notconf';
    default: return '';
  }
}

function decideRecommendation(id, decision) {
  const api = selfModelApi();
  if (!api || !isSignedIn() || !id) return [];
  const status = decision === 'approved' ? 'approved' : 'rejected';
  const cur = readBacklog();
  const target = cur.find(item => item && item.id === id);
  const next = api.setRecommendationStatus(cur, id, status, Date.now());
  saveBacklog(next);
  if (target) {
    const hist = api.recordHistoryEntry(readUserDevHistory(), {
      id: `dec_${id}_${status}`,
      category: 'decision',
      title: `${status === 'approved' ? 'Approved' : 'Rejected'}: ${target.title}`,
      summary: target.symptom || '',
      status,
      outcome: status === 'approved'
        ? 'Awaiting implementation and measurable verification.'
        : 'User chose not to pursue this recommendation.',
    });
    saveUserDevHistory(hist);
  }
  lastSelfNotice = target
    ? `${status === 'approved' ? 'Approved' : 'Rejected'} "${target.title}".`
    : 'Updated recommendation status.';
  renderFridayMind();
  return next;
}

function verifyRecommendation(id) {
  const api = selfModelApi();
  if (!api || !isSignedIn() || !id) return { verified: false, reason: 'Sign in required.' };
  const evalRes = evaluateSelfModelNow(false);
  const cur = evalRes?.backlog || readBacklog();
  const target = cur.find(item => item && item.id === id);
  if (!target) return { verified: false, reason: 'Recommendation not found.' };
  const syncState = window.DIARY75Integrations?.getSyncState?.() || null;
  const result = api.verifyImprovement(target, evalRes?.metrics || {}, {
    memoryCount: readMemory().length,
    micPermission: lastMicPermission,
    extrasFallbackUsed: Boolean(syncState?.extrasFallbackUsed),
  });
  if (result.verified) {
    const next = api.setRecommendationStatus(cur, id, 'completed', Date.now(), result.actualOutcome || result.reason);
    saveBacklog(next);
    const hist = api.recordHistoryEntry(readUserDevHistory(), {
      id: `ver_${id}`,
      category: 'verified_outcome',
      title: `Verified: ${target.title}`,
      summary: target.expectedOutcome || '',
      status: 'completed',
      outcome: result.actualOutcome || result.reason,
    });
    saveUserDevHistory(hist);
    lastSelfNotice = `Verified "${target.title}": ${result.actualOutcome || result.reason}`;
  } else {
    lastSelfNotice = `Not verified yet: ${result.reason}`;
  }
  renderFridayMind();
  return result;
}

function addLessonFromClient(text, category = 'workflow') {
  const api = selfModelApi();
  if (!api || !isSignedIn()) return [];
  const next = api.addLesson(readLessons(), text, category);
  saveLessons(next);
  logTelemetryEvent({ type: 'user_correction', detail: category });
  lastSelfNotice = 'Saved interaction lesson (separate from personal memory).';
  renderFridayMind();
  return next;
}

function removeLessonFromClient(id) {
  const api = selfModelApi();
  if (!api || !isSignedIn()) return [];
  if (id) {
    const del = readDeletedLessons();
    del[id] = Date.now();
    saveDeletedLessons(del);
  }
  const next = api.removeLesson(readLessons(), id);
  saveLessons(next);
  renderFridayMind();
  return next;
}

const patchDraftsKey = () => `diary75_friday_patches_${window.DIARY75?.getUid?.() || 'anon'}`;
function readPatchDrafts() {
  if (!isSignedIn()) return [];
  try {
    const raw = JSON.parse(localStorage.getItem(patchDraftsKey()) || '[]');
    return Array.isArray(raw) ? raw.filter(p => p && p.id && p.summary) : [];
  } catch {
    return [];
  }
}
function savePatchDrafts(list) {
  if (!isSignedIn()) return [];
  const next = (Array.isArray(list) ? list : []).slice(0, 12);
  try { localStorage.setItem(patchDraftsKey(), JSON.stringify(next)); } catch {}
  return next;
}

function buildBridgeCommandForPatch(patchId) {
  const safeId = String(patchId || 'patch').replace(/[^a-zA-Z0-9_-]/g, '');
  return `node scripts/friday-patch-bridge.mjs apply friday-${safeId}.json`;
}

function downloadPatchBundle(patchId) {
  const patch = readPatchDrafts().find(p => p && p.id === patchId);
  if (!patch) { lastSelfNotice = 'Patch draft not found.'; renderFridayMind(); return; }
  const blob = new Blob([JSON.stringify(patch, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `friday-${patch.id}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  lastSelfNotice = `Downloaded friday-${patch.id}.json. Run: ${buildBridgeCommandForPatch(patch.id)}`;
  renderFridayMind();
}

async function draftSelfPatch({ id = '', title = '', symptom = '', file = '' } = {}) {
  if (!isSignedIn() || navigator.onLine === false || !window.DIARY75?.getIdToken) {
    lastSelfNotice = 'Sign in and go online to draft a repo code patch.';
    renderFridayMind();
    return null;
  }
  const backlogItem = id ? readBacklog().find(b => b && b.id === id) : null;
  const payload = {
    title: title || backlogItem?.title || 'Fix DIARY75 issue',
    symptom: symptom || backlogItem?.symptom || backlogItem?.proportionateFix || title,
    file: file || (Array.isArray(backlogItem?.dependencies) ? String(backlogItem.dependencies[0] || '').split(/\s+/)[0] : ''),
  };
  const doReq = async (refresh) => {
    const token = await window.DIARY75.getIdToken(refresh);
    return fetchJsonWithTimeout(apiUrl('/api/friday/self-patch/draft'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }, 24000);
  };
  let draft;
  try {
    draft = await doReq(false);
  } catch (err) {
    if (Number(err?.status) === 401) draft = await doReq(true);
    else {
      lastSelfNotice = err?.message || 'Could not draft code patch right now.';
      renderFridayMind();
      return null;
    }
  }
  if (draft && draft.id) {
    const cur = readPatchDrafts().filter(p => p.id !== draft.id);
    savePatchDrafts([draft, ...cur]);
    selfSheetOpen = true;
    selfSheetTab = 'upgrades';
    lastSelfNotice = `Drafted patch "${draft.summary}" (${(draft.edits || []).length} edit${(draft.edits || []).length === 1 ? '' : 's'}). Review below before applying.`;
    renderFridayMind();
  }
  return draft;
}

async function checkServerGithubConnection() {
  if (isBackendOriginMissing()) {
    githubRepoStatus = {
      configured: false,
      connected: false,
      repo: 'hxnx444/WEB-PLANNER',
      error: 'Worker origin is not configured for GitHub Pages. Set your Cloudflare Worker URL in Settings → Wake links & Worker origin.',
    };
    lastSelfNotice = githubRepoStatus.error;
    renderFridayMind();
    return githubRepoStatus;
  }
  if (!isSignedIn() || navigator.onLine === false || !window.DIARY75?.getIdToken) {
    githubRepoStatus = {
      configured: false,
      connected: false,
      repo: 'hxnx444/WEB-PLANNER',
      error: 'Sign in and go online to verify server-side GitHub authorization.',
    };
    renderFridayMind();
    return githubRepoStatus;
  }
  githubStatusBusy = true;
  renderFridayMind();
  const doGet = async (refresh, url) => {
    const token = await window.DIARY75.getIdToken(refresh);
    return fetchJsonWithTimeout(apiUrl(url), {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }, 12000);
  };
  try {
    let status;
    try {
      status = await doGet(false, '/api/friday/github/status');
    } catch (err) {
      if (Number(err?.status) === 401) status = await doGet(true, '/api/friday/github/status');
      else throw err;
    }
    githubRepoStatus = status && typeof status === 'object' ? status : { configured: false, connected: false, repo: 'hxnx444/WEB-PLANNER', error: 'Invalid status response.' };
    try {
      const rep = await doGet(false, '/api/friday/github/repairs');
      githubRepairHistory = Array.isArray(rep?.repairs) ? rep.repairs : [];
    } catch {}
    lastSelfNotice = githubRepoStatus.connected
      ? `GitHub verified: ${githubRepoStatus.repo}${githubRepoStatus.canRepairBranches ? ' (isolated branches enabled).' : ' (read-only).'}`
      : (githubRepoStatus.error || githubRepoStatus.message || 'GitHub secret is not configured on the server.');
  } catch (err) {
    githubRepoStatus = {
      configured: false,
      connected: false,
      repo: 'hxnx444/WEB-PLANNER',
      error: err?.message || 'Could not reach server GitHub status endpoint.',
    };
    lastSelfNotice = githubRepoStatus.error;
  } finally {
    githubStatusBusy = false;
    renderFridayMind();
  }
  return githubRepoStatus;
}

async function rollbackServerRepairBranch(repairId) {
  if (!repairId || !isSignedIn() || !window.DIARY75?.getIdToken || isBackendOriginMissing()) return null;
  const doPost = async (refresh) => {
    const token = await window.DIARY75.getIdToken(refresh);
    return fetchJsonWithTimeout(apiUrl('/api/friday/github/repairs/rollback'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ repairId }),
    }, 12000);
  };
  try {
    let res;
    try { res = await doPost(false); }
    catch (err) {
      if (Number(err?.status) === 401) res = await doPost(true);
      else throw err;
    }
    if (res?.repair) {
      githubRepairHistory = githubRepairHistory.map(r => r && r.repairId === repairId ? res.repair : r);
      lastSelfNotice = `Rolled back isolated branch ${res.repair.branchName}. Main branch untouched.`;
      renderFridayMind();
    }
    return res;
  } catch (err) {
    lastSelfNotice = err?.message || 'Could not roll back repair branch.';
    renderFridayMind();
    return null;
  }
}

async function pushPatchToRepairBranch(patchId) {
  const patch = readPatchDrafts().find(p => p && p.id === patchId);
  if (!patch || !Array.isArray(patch.edits) || patch.edits.length === 0) {
    lastSelfNotice = 'This patch draft has no edits to push to a repair branch.';
    renderFridayMind();
    return null;
  }
  if (!isSignedIn() || navigator.onLine === false || !window.DIARY75?.getIdToken || isBackendOriginMissing()) {
    lastSelfNotice = 'Sign in and go online to create an isolated GitHub repair branch.';
    renderFridayMind();
    return null;
  }
  const doPost = async (refresh) => {
    const token = await window.DIARY75.getIdToken(refresh);
    return fetchJsonWithTimeout(apiUrl('/api/friday/github/repair-branch'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        summary: patch.summary,
        rootCause: patch.rootCause,
        reportedProblem: patch.summary,
        edits: patch.edits,
      }),
    }, 18000);
  };
  try {
    let res;
    try { res = await doPost(false); }
    catch (err) {
      if (Number(err?.status) === 401) res = await doPost(true);
      else throw err;
    }
    if (res?.repair) {
      const updated = readPatchDrafts().map(p => (p && p.id === patchId ? { ...p, pushedBranch: res.repair.branchName } : p));
      savePatchDrafts(updated);
      githubRepairHistory = [res.repair, ...githubRepairHistory.filter(r => r && r.repairId !== res.repair.repairId)];
      lastSelfNotice = `Created isolated branch ${res.repair.branchName} on ${res.repair.repo || 'hxnx444/WEB-PLANNER'}. Main branch untouched.`;
      renderFridayMind();
    }
    return res;
  } catch (err) {
    lastSelfNotice = err?.message || 'Could not create isolated repair branch.';
    renderFridayMind();
    return null;
  }
}

async function runFridaySelfRepair({ silent = false, scope = 'all' } = {}) {
  const repaired = [];
  const verified = [];

  // 1. Unstick local audio / speech state & transient cooldowns
  if (scope === 'all' || scope === 'voice') {
    const hadCooldown = workerTtsUnsupportedUntil > Date.now() || workerTtsRateLimitUntil > Date.now() || consecutiveTtsFailures > 0;
    if (isFridaySpeaking && !livePlaySources.length && !activeAudioSource) {
      stopFridayVoice();
      repaired.push('Cleared wedged speaking lock.');
    }
    try { window.speechSynthesis?.cancel?.(); } catch {}
    workerTtsUnsupportedUntil = 0;
    workerTtsRateLimitUntil = 0;
    consecutiveTtsFailures = 0;
    browserFallbackToastShown = false;
    browserFallbackLastReason = '';
    if (hadCooldown) repaired.push('Cleared client TTS rate-limit / timeout cooldowns.');
    if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
      try {
        await sharedAudioCtx.resume();
        if (sharedAudioCtx.state === 'running') repaired.push('Resumed suspended Web AudioContext.');
      } catch {}
    }
    if (liveCallMode && (!liveWs || liveWs.readyState > 1)) {
      stopLiveVoiceCall();
      repaired.push('Closed stalled Live Voice WebSocket handle.');
    }
  }

  // 2. Service Worker waiting-cache activation
  if (scope === 'all' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          repaired.push('Activated waiting Service Worker update cache.');
        } else {
          await reg.update().catch(() => {});
        }
      }
    } catch {}
  }

  // 3. Backend auth token refresh, status probe & server self-repair probe
  if (navigator.onLine !== false && isSignedIn() && window.DIARY75?.getIdToken) {
    try { await window.DIARY75.getIdToken(true); } catch {}
    if (scope === 'all' || !backendProbed) {
      await probeBuiltInAi().catch(() => {});
    }
    try {
      const token = await window.DIARY75.getIdToken(false);
      const res = await fetchJsonWithTimeout(apiUrl('/api/friday/self-repair'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ scope, voice: readVoicePrefs().voice, probeVoice: !silent || scope === 'voice' }),
      }, 10000);
      if (Array.isArray(res?.repaired)) {
        for (const r of res.repaired) {
          if (r && !repaired.includes(r)) repaired.push(r);
        }
      }
      if (res?.ttsOk) {
        updateVoiceProviderStatus(res.ttsProvider || 'gemini', '');
      }
    } catch {}
  }

  // 4. Sync recovery if last sync errored
  if (scope === 'all') {
    const syncState = window.DIARY75Integrations?.getSyncState?.();
    if (navigator.onLine !== false && syncState?.signedIn && (syncState?.lastSyncError || syncState?.lastContinuityError) && typeof window.DIARY75Integrations?.syncNow === 'function') {
      try {
        await window.DIARY75Integrations.syncNow();
        repaired.push('Triggered cloud sync retry after previous sync error.');
      } catch {}
    }
    await queryMicAndSwState().catch(() => {});
  }

  // 5. Evaluate self-model and auto-verify any resolved backlog items
  const evalRes = evaluateSelfModelNow(true);
  const api = selfModelApi();
  if (api && evalRes) {
    const syncStateNow = window.DIARY75Integrations?.getSyncState?.() || null;
    let curBacklog = readBacklog();
    let changed = false;
    for (const item of curBacklog) {
      if (!item || (item.status !== 'open' && item.status !== 'approved')) continue;
      const v = api.verifyImprovement(item, evalRes.metrics || {}, {
        memoryCount: readMemory().length,
        micPermission: lastMicPermission,
        extrasFallbackUsed: Boolean(syncStateNow?.extrasFallbackUsed),
      });
      if (v?.verified) {
        curBacklog = api.setRecommendationStatus(curBacklog, item.id, 'completed', Date.now(), v.actualOutcome || v.reason);
        verified.push(`${item.title}: ${v.actualOutcome || v.reason}`);
        changed = true;
      }
    }
    if (changed) saveBacklog(curBacklog);
  }

  lastSelfRepairAt = Date.now();
  logTelemetryEvent({ type: 'self_repair', detail: repaired.slice(0, 2).join('; ') || 'runtime_check', ok: true });
  const finalEval = evaluateSelfModelNow(false);
  if (!silent) {
    lastSelfNotice = repaired.length
      ? `Self-repair complete: ${repaired[0]}${repaired.length > 1 ? ` (+${repaired.length - 1} more)` : ''}`
      : 'Self-repair verified all runtime voice and backend subsystems healthy.';
    renderFridayMind();
  }
  return { ok: true, repaired, verified, evalRes: finalEval };
}

function renderSelfSheetMarkup(evalRes) {
  if (!evalRes || !evalRes.model) return '';
  const op = evalRes.model.operationalState || {};
  const caps = Array.isArray(op.capabilities) ? op.capabilities : [];
  const metrics = evalRes.metrics || op.metrics || {};
  const backlog = Array.isArray(evalRes.backlog) ? evalRes.backlog : [];
  const lessons = Array.isArray(evalRes.lessons) ? evalRes.lessons : [];
  const devHistory = Array.isArray(evalRes.model.developmentHistory) ? evalRes.model.developmentHistory : [];

  const healthyCount = caps.filter(c => c.status === 'HEALTHY').length;
  const issueCount = caps.filter(c => c.status === 'UNAVAILABLE').length;
  const openCount = backlog.filter(b => b.status === 'open' || b.status === 'approved').length;
  const dotClass = issueCount > 0 ? 'is-bad' : (op.degradedCount > 0 || openCount > 0 ? 'is-warn' : (healthyCount === 0 ? 'is-muted' : ''));
  const summaryText = `${healthyCount} healthy · ${openCount} suggestion${openCount === 1 ? '' : 's'}`;

  let panelHtml = '';
  if (selfSheetTab === 'systems') {
    panelHtml = `
      <div class="friday-self-list">
        ${caps.map(c => `
          <div class="friday-self-row">
            <div class="friday-self-row-head">
              <span class="friday-self-row-title">${escapeText(c.label)}</span>
              <span class="friday-self-state ${stateClassForHealth(c.status)}">${escapeText(c.status)}</span>
            </div>
            <div class="friday-self-row-detail">${escapeText(c.detail)}</div>
          </div>
        `).join('')}
      </div>
      <div class="friday-self-actions">
        <button type="button" class="friday-self-mini-btn primary" data-self-action="run-check">Run check</button>
        <button type="button" class="friday-self-mini-btn" data-self-action="auto-fix">Auto-fix now</button>
      </div>
      <p class="friday-self-note">Functional monitoring &amp; safe live self-healing. Code changes always ask approval.</p>
    `;
  } else if (selfSheetTab === 'insights') {
    const recentErrs = Array.isArray(metrics.recentErrors) ? metrics.recentErrors : [];
    const wsLabel = metrics.wsFallbackRate !== null && metrics.wsFallbackRate !== undefined
      ? `${Math.round(metrics.wsFallbackRate * 100)}%`
      : 'n/a';
    const acceptLabel = metrics.proposalAcceptRate !== null && metrics.proposalAcceptRate !== undefined
      ? `${Math.round(metrics.proposalAcceptRate * 100)}%`
      : 'n/a';
    panelHtml = `
      <div class="friday-self-metrics">
        <div class="friday-self-metric">7d API errors<strong>${escapeText(String(metrics.apiErrorCount || 0))}</strong></div>
        <div class="friday-self-metric">WS fallback<strong>${escapeText(wsLabel)}</strong></div>
        <div class="friday-self-metric">TTS fallbacks<strong>${escapeText(String(metrics.ttsFallbackCount || 0))}</strong></div>
        <div class="friday-self-metric">Accept rate<strong>${escapeText(acceptLabel)}</strong></div>
      </div>
      <div class="friday-self-subhead">Recent sanitized errors (${recentErrs.length})</div>
      <div class="friday-self-list">
        ${recentErrs.length
          ? recentErrs.slice(0, 4).map(e => `
            <div class="friday-self-row">
              <div class="friday-self-row-head">
                <span class="friday-self-row-title">${escapeText(e.errorCode || 'error')}</span>
                <span class="friday-self-row-detail">${escapeText(e.route || 'unknown')}</span>
              </div>
              ${e.reason ? `<div class="friday-self-row-detail">${escapeText(e.reason)}</div>` : ''}
            </div>
          `).join('')
          : '<div class="friday-self-row"><div class="friday-self-row-detail">No API errors logged in the last 7 days.</div></div>'}
      </div>
      <div class="friday-self-actions">
        <button type="button" class="friday-self-mini-btn" data-self-action="clear-logs">Clear logs</button>
      </div>
      <div class="friday-self-subhead">Interaction lessons (${lessons.length}) · Separate from personal memory</div>
      <div class="friday-self-list">
        ${lessons.length
          ? lessons.slice(0, 8).map(l => `
            <div class="friday-self-row">
              <div class="friday-self-row-head">
                <span class="friday-self-row-detail">${escapeText(l.text)}</span>
                <button type="button" class="friday-self-mini-btn" data-self-action="remove-lesson" data-lesson-id="${escapeText(l.id)}">Remove</button>
              </div>
            </div>
          `).join('')
          : '<div class="friday-self-row"><div class="friday-self-row-detail">No interaction lessons recorded yet.</div></div>'}
      </div>
      <form class="friday-self-form" data-self-form="add-lesson">
        <input type="text" class="friday-self-input" name="lesson" maxlength="200" placeholder="Add a workflow lesson for FRIDAY…" ${isSignedIn() ? '' : 'disabled'}>
        <button type="submit" class="friday-self-mini-btn primary" ${isSignedIn() ? '' : 'disabled'}>Save</button>
      </form>
    `;
  } else {
    const patches = readPatchDrafts();
    const gh = githubRepoStatus;
    const ghBadge = !gh
      ? 'UNCHECKED'
      : gh.connected
        ? (gh.canRepairBranches ? 'CONNECTED' : 'READ ONLY')
        : (gh.configured ? 'AUTH ERROR' : 'NOT CONFIGURED');
    const ghBadgeClass = !gh
      ? ''
      : gh.connected
        ? (gh.canRepairBranches ? 's-healthy' : 's-degraded')
        : (gh.configured ? 's-unavailable' : 's-notconf');
    const ghRepoName = gh?.repo || 'hxnx444/WEB-PLANNER';
    const ghDetail = !gh
      ? 'Verify server-side GITHUB_TOKEN secret (never stored in browser code or localStorage).'
      : (gh.error || gh.message || (gh.connected ? 'Repository access verified.' : 'Server secret GITHUB_TOKEN not set.'));
    const ghPermText = gh?.connected
      ? `Permissions: pull=${gh.permissions?.pull ? 'yes' : 'no'}, push=${gh.permissions?.push ? 'yes' : 'no'}, main merge=locked, protected files=locked`
      : 'Least privilege: fine-grained PAT for hxnx444/WEB-PLANNER only (Contents: Read & Write).';
    panelHtml = `
      <div class="friday-self-subhead">GitHub repository (server secret only)</div>
      <div class="friday-self-list">
        <div class="friday-self-row">
          <div class="friday-self-row-head">
            <span class="friday-self-row-title">${escapeText(ghRepoName)}</span>
            <span class="friday-self-state ${ghBadgeClass}">${escapeText(ghBadge)}</span>
          </div>
          <div class="friday-self-row-detail">${escapeText(ghDetail)}</div>
          <div class="friday-self-row-detail">${escapeText(ghPermText)}</div>
          <div class="friday-self-actions">
            <button type="button" class="friday-self-mini-btn primary" data-self-action="check-github" ${githubStatusBusy ? 'disabled' : ''}>${githubStatusBusy ? 'Checking…' : 'Check connection'}</button>
          </div>
        </div>
      </div>
      ${githubRepairHistory.length ? `
        <div class="friday-self-subhead">Isolated repair branches (${githubRepairHistory.length})</div>
        <div class="friday-self-list">
          ${githubRepairHistory.slice(0, 6).map(r => `
            <div class="friday-self-row">
              <div class="friday-self-row-head">
                <span class="friday-self-row-title">${escapeText(r.branchName || r.repairId)}</span>
                <span class="friday-self-state">${escapeText(r.mergeStatus || r.approvalStatus || 'unmerged')}</span>
              </div>
              <div class="friday-self-row-detail">${escapeText(r.summary || '')}${Array.isArray(r.filesAffected) && r.filesAffected.length ? ` · ${escapeText(r.filesAffected.join(', '))}` : ''}</div>
              ${r.rollbackAvailable && r.mergeStatus !== 'rolled_back'
                ? `<div class="friday-self-actions"><button type="button" class="friday-self-mini-btn" data-self-action="rollback-repair" data-repair-id="${escapeText(r.repairId)}">Rollback branch</button></div>`
                : ''}
            </div>
          `).join('')}
        </div>
      ` : ''}
      <div class="friday-self-subhead">Improvement backlog (${backlog.length}) · Approval required</div>
      <div class="friday-self-list">
        ${backlog.length
          ? backlog.slice(0, 8).map(item => `
            <div class="friday-self-row">
              <div class="friday-self-row-head">
                <span class="friday-self-row-title">[${escapeText(item.severity || 'P2')}] ${escapeText(item.title)}</span>
                <span class="friday-self-state">${escapeText(item.status || 'open')}</span>
              </div>
              <div class="friday-self-row-detail">${escapeText(item.symptom || '')}</div>
              <div class="friday-self-row-detail">Hypothesis (${escapeText(item.confidence || 'low')}): ${escapeText(item.rootCauseHypothesis || '')}</div>
              ${item.actualOutcome ? `<div class="friday-self-row-detail">Outcome: ${escapeText(item.actualOutcome)}</div>` : ''}
              <div class="friday-self-actions">
                ${item.status === 'open' ? `<button type="button" class="friday-self-mini-btn primary" data-self-action="approve-rec" data-rec-id="${escapeText(item.id)}">Approve</button>` : ''}
                ${(item.status === 'open' || item.status === 'approved') ? `<button type="button" class="friday-self-mini-btn" data-self-action="reject-rec" data-rec-id="${escapeText(item.id)}">Reject</button>` : ''}
                ${item.status === 'approved' ? `<button type="button" class="friday-self-mini-btn primary" data-self-action="verify-rec" data-rec-id="${escapeText(item.id)}">Verify</button>` : ''}
                <button type="button" class="friday-self-mini-btn" data-self-action="draft-patch" data-rec-id="${escapeText(item.id)}" ${isSignedIn() ? '' : 'disabled'}>Draft patch</button>
              </div>
            </div>
          `).join('')
          : '<div class="friday-self-row"><div class="friday-self-row-detail">No evidence-backed upgrade suggestions yet.</div></div>'}
      </div>
      <div class="friday-self-subhead">Code patch bridge (${patches.length}) · Review before applying</div>
      <form class="friday-self-form" data-self-form="draft-patch">
        <input type="text" class="friday-self-input" name="issue" maxlength="160" placeholder="Ask FRIDAY to draft a code fix…" ${isSignedIn() ? '' : 'disabled'}>
        <button type="submit" class="friday-self-mini-btn primary" ${isSignedIn() ? '' : 'disabled'}>Draft</button>
      </form>
      <div class="friday-self-list" style="margin-top:6px;">
        ${patches.length
          ? patches.slice(0, 4).map(p => `
            <div class="friday-self-row">
              <div class="friday-self-row-head">
                <span class="friday-self-row-title">${escapeText(p.summary)}</span>
                <span class="friday-self-state">${escapeText(`${(p.edits || []).length} edit${(p.edits || []).length === 1 ? '' : 's'}`)}</span>
              </div>
              <div class="friday-self-row-detail">${escapeText(p.rootCause || '')}</div>
              ${p.pushedBranch ? `<div class="friday-self-row-detail">Isolated branch: ${escapeText(p.pushedBranch)} (main untouched)</div>` : ''}
              ${(p.edits || []).slice(0, 2).map(ed => `<pre class="friday-self-patch">${escapeText(ed.file)}: ${escapeText(ed.rationale || '')}</pre>`).join('')}
              <div class="friday-self-actions">
                <button type="button" class="friday-self-mini-btn primary" data-self-action="push-repair-branch" data-patch-id="${escapeText(p.id)}" ${isSignedIn() && (p.edits || []).length ? '' : 'disabled'}>${p.pushedBranch ? 'Push new branch' : 'Create repair branch'}</button>
                <button type="button" class="friday-self-mini-btn" data-self-action="download-patch" data-patch-id="${escapeText(p.id)}">Download JSON</button>
                <button type="button" class="friday-self-mini-btn" data-self-action="copy-bridge" data-patch-id="${escapeText(p.id)}">Copy CLI cmd</button>
                <button type="button" class="friday-self-mini-btn" data-self-action="dismiss-patch" data-patch-id="${escapeText(p.id)}">Dismiss</button>
              </div>
            </div>
          `).join('')
          : '<div class="friday-self-row"><div class="friday-self-row-detail">No drafted code patches yet. Draft one above, then click Create repair branch to stage it on an isolated <code>friday/repair_*</code> branch.</div></div>'}
      </div>
      <div class="friday-self-subhead">Development history (${devHistory.length})</div>
      <div class="friday-self-list">
        ${devHistory.slice(0, 8).map(h => `
          <div class="friday-self-row">
            <div class="friday-self-row-head">
              <span class="friday-self-row-title">${escapeText(h.title)}</span>
              <span class="friday-self-state">${escapeText(h.status || 'logged')}</span>
            </div>
            <div class="friday-self-row-detail">${escapeText(h.outcome || h.summary || '')}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  return `
    <details class="friday-self-sheet"${selfSheetOpen ? ' open' : ''}>
      <summary class="friday-self-summary">
        <span class="friday-self-summary-left"><span class="friday-self-dot ${dotClass}"></span>System &amp; Growth</span>
        <span class="friday-self-summary-meta">${escapeText(summaryText)}</span>
      </summary>
      <div class="friday-self-panel">
        <div class="friday-self-tabs" role="tablist">
          <button type="button" class="friday-self-tab${selfSheetTab === 'systems' ? ' active' : ''}" data-self-tab="systems">Systems</button>
          <button type="button" class="friday-self-tab${selfSheetTab === 'insights' ? ' active' : ''}" data-self-tab="insights">Insights</button>
          <button type="button" class="friday-self-tab${selfSheetTab === 'upgrades' ? ' active' : ''}" data-self-tab="upgrades">Upgrades</button>
        </div>
        ${lastSelfNotice ? `<div class="friday-self-notice">${escapeText(lastSelfNotice)}</div>` : ''}
        ${panelHtml}
      </div>
    </details>
  `;
}

function bindFridaySelfSheetEvents(target) {
  if (!target || target.dataset.selfSheetBound === '1') return;
  target.dataset.selfSheetBound = '1';
  target.addEventListener('toggle', (ev) => {
    if (ev.target && ev.target.classList?.contains('friday-self-sheet')) {
      selfSheetOpen = Boolean(ev.target.open);
    }
  }, true);
  target.addEventListener('click', async (ev) => {
    const tabBtn = ev.target?.closest?.('[data-self-tab]');
    if (tabBtn) {
      selfSheetOpen = true;
      selfSheetTab = String(tabBtn.getAttribute('data-self-tab') || 'systems');
      lastSelfNotice = '';
      renderFridayMind();
      return;
    }
    const actBtn = ev.target?.closest?.('[data-self-action]');
    if (!actBtn) return;
    selfSheetOpen = true;
    const action = actBtn.getAttribute('data-self-action');
    if (action === 'run-check') {
      actBtn.disabled = true;
      actBtn.textContent = 'Checking…';
      if (navigator.onLine !== false) await probeBuiltInAi();
      await queryMicAndSwState();
      evaluateSelfModelNow(true);
      lastSelfNotice = 'System checks refreshed from real local probes.';
      renderFridayMind();
    } else if (action === 'auto-fix') {
      actBtn.disabled = true;
      actBtn.textContent = 'Fixing…';
      await runFridaySelfRepair({ silent: false, scope: 'all' });
    } else if (action === 'clear-logs') {
      clearTelemetryEvents();
      lastSelfNotice = 'Local sanitized telemetry cleared for this account.';
      renderFridayMind();
    } else if (action === 'remove-lesson') {
      removeLessonFromClient(actBtn.getAttribute('data-lesson-id'));
    } else if (action === 'approve-rec') {
      decideRecommendation(actBtn.getAttribute('data-rec-id'), 'approved');
    } else if (action === 'reject-rec') {
      decideRecommendation(actBtn.getAttribute('data-rec-id'), 'rejected');
    } else if (action === 'verify-rec') {
      verifyRecommendation(actBtn.getAttribute('data-rec-id'));
    } else if (action === 'draft-patch') {
      actBtn.disabled = true;
      actBtn.textContent = 'Drafting…';
      await draftSelfPatch({ id: actBtn.getAttribute('data-rec-id') });
    } else if (action === 'download-patch') {
      downloadPatchBundle(actBtn.getAttribute('data-patch-id'));
    } else if (action === 'copy-bridge') {
      const cmd = buildBridgeCommandForPatch(actBtn.getAttribute('data-patch-id'));
      navigator.clipboard?.writeText(cmd).then(() => {
        lastSelfNotice = `Copied: ${cmd}`;
        renderFridayMind();
      }).catch(() => {
        lastSelfNotice = `Bridge command: ${cmd}`;
        renderFridayMind();
      });
    } else if (action === 'dismiss-patch') {
      const pid = actBtn.getAttribute('data-patch-id');
      savePatchDrafts(readPatchDrafts().filter(p => p && p.id !== pid));
      renderFridayMind();
    } else if (action === 'check-github') {
      await checkServerGithubConnection();
    } else if (action === 'push-repair-branch') {
      actBtn.disabled = true;
      actBtn.textContent = 'Pushing…';
      await pushPatchToRepairBranch(actBtn.getAttribute('data-patch-id'));
    } else if (action === 'rollback-repair') {
      actBtn.disabled = true;
      actBtn.textContent = 'Rolling back…';
      await rollbackServerRepairBranch(actBtn.getAttribute('data-repair-id'));
    }
  });
  target.addEventListener('submit', async (ev) => {
    const lessonForm = ev.target?.closest?.('[data-self-form="add-lesson"]');
    if (lessonForm) {
      ev.preventDefault();
      selfSheetOpen = true;
      const input = lessonForm.querySelector('input[name="lesson"]');
      const val = String(input?.value || '').trim();
      if (!val) return;
      addLessonFromClient(val, 'workflow');
      return;
    }
    const patchForm = ev.target?.closest?.('[data-self-form="draft-patch"]');
    if (patchForm) {
      ev.preventDefault();
      selfSheetOpen = true;
      const input = patchForm.querySelector('input[name="issue"]');
      const val = String(input?.value || '').trim();
      if (!val) return;
      const btn = patchForm.querySelector('button[type="submit"]');
      if (btn) { btn.disabled = true; btn.textContent = 'Drafting…'; }
      await draftSelfPatch({ title: val, symptom: val });
    }
  });
}

function renderFridayMind() {
  const target = $f('fridayMindBody');
  if (!target) return;
  bindFridaySelfSheetEvents(target);
  const mind = readConsciousMind();
  const live = captureLiveAwareness();
  const tKey = localToday();
  const intentions = (() => { try { return JSON.parse(localStorage.getItem('diary75_intentions') || '{}'); } catch { return {}; } })();
  const intentionToday = intentions[tKey] || '';

  const hypothesis = mind.workingHypothesis || 'Calibrating to your pace and goals';
  const concern = mind.unfinishedConcern || 'No hidden traps or clashes spotted';
  const patterns = Array.isArray(mind.noticedPatterns) && mind.noticedPatterns.length
    ? mind.noticedPatterns.slice(0, 3)
    : ['Learning your task, sleep & focus habits'];

  const timerLine = live.focusTimer
    ? `Focus: ${escapeText(live.focusTimer.target || 'sprint')} (${escapeText(live.focusTimer.remaining)} left)`
    : live.workoutTimer
      ? `Workout: ${escapeText(live.workoutTimer.remaining)}`
      : 'All quiet right now';

  const selfSheetHtml = renderSelfSheetMarkup(evaluateSelfModelNow(false));

  target.innerHTML = `
    <div class="friday-mind-block">
      <div class="friday-mind-label">Working Hypothesis</div>
      <div class="friday-mind-val">${escapeText(hypothesis)}</div>
    </div>
    <div class="friday-mind-block">
      <div class="friday-mind-label">Quiet Watchdog</div>
      <div class="friday-mind-val">${escapeText(concern)}</div>
    </div>
    <div class="friday-mind-block">
      <div class="friday-mind-label">Noticed Patterns</div>
      <ul class="friday-mind-patterns">
        ${patterns.map(p => `<li>${escapeText(p)}</li>`).join('')}
      </ul>
    </div>
    <div class="friday-mind-footer">
      <span class="friday-mind-live-indicator"><span class="friday-pulse-dot"></span> ${timerLine}</span>
      ${live.challenge75?.active ? `<div class="taskmeta" style="margin-top:4px">${escapeText(live.challenge75.modeName)} · Day <strong>${live.challenge75.currentDay}/75</strong> · ${live.challenge75.todayDone}/${live.challenge75.todayTotal} done today${live.challenge75.incompleteRules?.length ? ` · Left: ${escapeText(live.challenge75.incompleteRules.slice(0, 2).join(', '))}` : ' · All checked!'}</div>` : ''}
      ${live.lastUnlockedReward ? `<div class="taskmeta" style="margin-top:4px">New keepsake: <strong>${escapeText(live.lastUnlockedReward.title)}</strong> (${live.lastUnlockedReward.minutesAgo < 1 ? 'just now' : `${live.lastUnlockedReward.minutesAgo}m ago`})${live.focusRewards?.nextTitle ? ` · Next: ${escapeText(live.focusRewards.nextTitle)}` : ''}</div>` : ''}
      ${intentionToday ? `<div class="taskmeta" style="margin-top:4px">Daily intention: "${escapeText(intentionToday.slice(0, 50))}"</div>` : ''}
    </div>
    ${selfSheetHtml}
  `;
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

function isProposalConfirmationMessage(rawText) {
  const clean = String(rawText || '').trim().toLowerCase().replace(/[!.,?]+$/g, '').replace(/^(?:hey\s+)?friday[,:\s]+/i, '').trim();
  if (!clean || clean.length > 72) return false;
  return /^(?:yes|yeah|yep|yup|ya|ys|sure|ok|okay|k|bet|approve|approved|apply|confirm|confirmed|save|save them|save all|save it|add them|add all|add those|add it|do it|go ahead|lock it in|put them in|looks good|sounds good|perfect|proceed|please do|yes please|yep please|yeah do it|yes approve|ok approve|okay approve|approve it|approve them|approve all|approve those|approve changes|apply changes|apply all)(?:\s+(?:please|plz|friday|now|all|them|those|it|tasks|events|changes|thanks|thx|tysm))?$/i.test(clean);
}

function isProposalDismissMessage(rawText) {
  const clean = String(rawText || '').trim().toLowerCase().replace(/[!.,?]+$/g, '').replace(/^(?:hey\s+)?friday[,:\s]+/i, '').trim();
  if (!clean || clean.length > 48) return false;
  return /^(?:no|nope|nah|cancel|skip|skip them|dismiss|never mind|nevermind|don't add|dont add|forget it|not now|drop it|no thanks)$/i.test(clean);
}

function isProposalLocateQuery(rawText) {
  const clean = String(rawText || '').trim().toLowerCase();
  if (!clean || clean.length > 140) return false;
  return /\b(?:where(?:'s|\s+is|\s+are)?|can'?t\s+find|cannot\s+find|don'?t\s+see|no|missing|show(?:\s+me)?)\s+(?:the\s+)?approve(?:\s+(?:button|actions?|changes?|card|box))?\b/i.test(clean) ||
    /\bapprove\s+(?:button|actions?)\s+(?:is\s+not|isn'?t|missing|not\s+showing|where)\b/i.test(clean);
}

function replySuggestsPendingApproval(replyText) {
  const txt = String(replyText || '');
  if (!txt || /^\[(?:Connection issue|System|Offline)/i.test(txt)) return false;
  if (/friday\/repair_|System\s*(?:&amp;|&)\s*Growth|Create repair branch/i.test(txt)) return false;
  return /\b(?:approve\s+(?:below|above|it|this|these|them|all|changes)|tap\s+approve|click\s+approve|hit\s+approve|ready\s+(?:to|for)\s+(?:save|apply|approval)|(?:drafted|proposed)\s+(?:this|these|those|\d+|the\s+(?:tasks?|events?|exams?|assessments?|goals?|workouts?|plan|changes?|schedule))|(?:want|would you like|shall)\s+me\s+(?:to\s+)?(?:add|save|schedule|lock\s+(?:it|them|this|these)\s+in|check\s+(?:it|them)\s+off|move|delete))\b/i.test(txt);
}

function extractEmbeddedActionBlocks(replyText) {
  const extracted = [];
  const str = String(replyText || '');
  const re = /```(?:json)?\s*(\{\s*"actions"\s*:[\s\S]*?\})\s*```/gi;
  let match;
  while ((match = re.exec(str)) !== null) {
    try {
      const parsed = JSON.parse(match[1]);
      if (Array.isArray(parsed?.actions)) extracted.push(...parsed.actions);
    } catch {}
  }
  return extracted;
}

function normalizeClientAction(raw, plannerData = null) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const opAlias = {
    add: 'create', new: 'create', insert: 'create', schedule: 'create', book: 'create', log: 'create',
    edit: 'update', modify: 'update', change: 'update', move: 'update', reschedule: 'update', shift: 'update', postpone: 'update', rename: 'update',
    done: 'complete', finish: 'complete', check: 'complete', tick: 'complete',
    remove: 'delete', cancel: 'delete', clear: 'delete',
  };
  const colAlias = {
    task: 'tasks', todo: 'tasks', todos: 'tasks',
    event: 'events', calendar: 'events', meeting: 'events',
    assessment: 'assessments', exam: 'assessments', exams: 'assessments', quiz: 'assessments', quizzes: 'assessments', assignment: 'assessments', assignments: 'assessments', deadline: 'assessments', deadlines: 'assessments', project: 'assessments',
    goal: 'goals', workout: 'workouts', exercise: 'workouts', habit: 'habits',
    note: 'journal', diary: 'journal', entry: 'journal',
    resource: 'resources', link: 'resources',
    alarm: 'alarms', reminder: 'alarms', reminders: 'alarms',
    deck: 'studyDecks', flashcard: 'studyDecks', flashcards: 'studyDecks', studydeck: 'studyDecks', studydecks: 'studyDecks',
    sprint: 'focus', timer: 'focus', pomodoro: 'focus',
    water: 'wellness', sleep: 'wellness', cycle: 'wellness',
    pearl: 'yearRing', pearls: 'yearRing', yearring: 'yearRing', ring: 'yearRing', '6goals': 'yearRing',
  };
  const a = { ...raw };
  const rawOp = String(a.op || '').trim().toLowerCase();
  if (rawOp) a.op = opAlias[rawOp] || rawOp;
  const rawCol = String(a.collection || '').trim();
  if (rawCol) a.collection = colAlias[rawCol.toLowerCase()] || rawCol;
  if (typeof a.priority === 'string') {
    const pl = a.priority.trim().toLowerCase();
    if (pl === 'urgent' || pl === 'high') a.priority = 'High';
    else if (pl === 'low') a.priority = 'Low';
    else if (pl === 'medium' || pl === 'normal') a.priority = 'Normal';
  }
  if (a.collection === 'yearRing' && a.op === 'complete') {
    const yr = typeof window.readYearRing === 'function' ? window.readYearRing() : { areas: [] };
    const areas = Array.isArray(yr?.areas) ? yr.areas : [];
    const curId = String(a.id || a.areaId || '').trim().toLowerCase();
    const q = String(a.title || a.name || a.area || curId || '').trim().toLowerCase();
    const hit = areas.find(ar => String(ar.id || '').toLowerCase() === curId)
      || (q ? areas.find(ar => {
        const nm = String(ar.name || '').toLowerCase();
        const dg = String(ar.dailyGoal || '').toLowerCase();
        return nm === q || nm.includes(q) || q.includes(nm) || dg.includes(q);
      }) : null);
    if (hit) {
      a.id = String(hit.id);
      if (!a.title) a.title = String(hit.name || hit.id);
    }
    return a;
  }
  if (a.op !== 'create' && a.collection !== 'wellness') {
    const data = plannerData || window.DIARY75?.getData?.() || {};
    let items = Array.isArray(data[a.collection]) ? data[a.collection] : [];
    if (!items.length && a.collection === 'habits' && window.DIARY75?.readHabits) {
      items = window.DIARY75.readHabits() || [];
    } else if (!items.length && a.collection === 'alarms') {
      items = window.DIARY75Companion?.exportState?.()?.alarms || [];
    }
    const curId = typeof a.id === 'string' ? a.id.trim() : '';
    const idExists = curId && (!items.length || items.some(it => String(it?.id || '') === curId));
    if (!idExists && items.length) {
      const q = String(a.title || a.name || a.subject || curId || '').trim().toLowerCase();
      if (q) {
        const hit = items.find(it => String(it?.title || it?.subject || '').trim().toLowerCase() === q)
          || items.find(it => {
            const t = String(it?.title || it?.subject || '').trim().toLowerCase();
            return t && (t.includes(q) || q.includes(t));
          });
        if (hit?.id) a.id = String(hit.id);
      }
    }
  }
  return a;
}

function removeInlineProposalBars() {
  document.querySelectorAll('.friday-inline-approval').forEach(el => el.remove());
}

async function stageApprovalActionsFromDraft(draftReplyText, triggerBtn) {
  if (!isSignedIn() || navigator.onLine === false || !window.DIARY75?.getIdToken || isBackendOriginMissing()) {
    window.toast?.('Sign in online to prepare structured planner actions.');
    return;
  }
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.textContent = 'Preparing…';
  }
  try {
    const data = window.DIARY75.getData();
    const tKey = localToday();
    const planner = buildCompactPlanner(data, tKey, false);
    const activeId = getActiveThreadId();
    const history = readHistory();
    let token;
    try { token = await window.DIARY75.getIdToken(false); }
    catch { token = await window.DIARY75.getIdToken(true); }
    const res = await fetchJsonWithTimeout(apiUrl('/api/friday'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        message: `Convert the concrete planner changes proposed in your last reply into structured DIARY75 actions so the Approve & save button appears right away:\n${String(draftReplyText || '').slice(0, 1400)}`,
        planner,
        memory: readMemory(),
        memoryMeta: readMemoryMeta(),
        mindState: readConsciousMind(),
        history: optimizeHistoryForPrompt(history.slice(-8)),
        decisionMode: readDecisionMode(),
        localHour: new Date().getHours(),
        voiceMode: false,
        today: tKey,
        crossThreadContext: buildCrossThreadContext(activeId),
      }),
    }, 22000);
    const rawList = Array.isArray(res?.actions) ? res.actions : [];
    const staged = [];
    for (const raw of rawList) {
      try {
        staged.push(window.DIARY75FridayActions.validatePlannerAction(normalizeClientAction(raw, data)));
      } catch {}
    }
    if (staged.length) {
      pending = staged;
      renderProposal(staged);
      $f('fridayProposal')?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
      window.toast?.(`Staged ${staged.length} change${staged.length === 1 ? '' : 's'} for your approval.`);
    } else {
      window.toast?.('No concrete planner items were found to stage yet—tell FRIDAY the specific item or date to add.');
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = 'Prepare Approve button';
      }
    }
  } catch (err) {
    window.toast?.(err?.message || 'Could not prepare approval buttons right now.');
    if (triggerBtn) {
      triggerBtn.disabled = false;
      triggerBtn.textContent = 'Prepare Approve button';
    }
  }
}

function renderFallbackApprovalExtractorBar(replyText) {
  removeInlineProposalBars();
  const targets = [$f('fridayMessages'), $f('fridayQuickMessages')].filter(Boolean);
  for (const box of targets) {
    const msgs = box.querySelectorAll('.friday-msg-assistant');
    const host = msgs.length ? msgs[msgs.length - 1] : null;
    if (!host) continue;
    const bar = document.createElement('div');
    bar.className = 'friday-inline-approval';
    const info = document.createElement('div');
    info.className = 'friday-inline-approval-info';
    const title = document.createElement('strong');
    title.textContent = 'Approve & save changes';
    const sub = document.createElement('span');
    sub.textContent = 'Load the checklist for these proposed changes so you can approve with one tap.';
    info.append(title, sub);
    const btns = document.createElement('div');
    btns.className = 'friday-inline-approval-btns';
    const prepBtn = document.createElement('button');
    prepBtn.type = 'button';
    prepBtn.className = 'btn small primary friday-inline-approve-btn';
    prepBtn.textContent = 'Prepare Approve button';
    prepBtn.addEventListener('click', () => stageApprovalActionsFromDraft(replyText, prepBtn));
    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'btn small ghost friday-inline-skip-btn';
    dismissBtn.textContent = 'Dismiss';
    dismissBtn.addEventListener('click', () => removeInlineProposalBars());
    btns.append(prepBtn, dismissBtn);
    bar.append(info, btns);
    host.append(bar);
    box.scrollTop = box.scrollHeight;
  }
}

function renderInlineProposalBar(actions) {
  removeInlineProposalBars();
  if (!actions || !actions.length) return;
  const hasDelete = actions.some(a => a.op === 'delete');
  const count = actions.length;
  const preview = actions.slice(0, 3).map(a => a.title || a.id || a.collection).filter(Boolean).join(', ');
  const more = count > 3 ? ` +${count - 3} more` : '';
  const targets = [$f('fridayMessages'), $f('fridayQuickMessages')].filter(Boolean);
  for (const box of targets) {
    const msgs = box.querySelectorAll('.friday-msg-assistant');
    const host = msgs.length ? msgs[msgs.length - 1] : null;
    if (!host) continue;
    const bar = document.createElement('div');
    bar.className = `friday-inline-approval${hasDelete ? ' is-destructive' : ''}`;
    const info = document.createElement('div');
    info.className = 'friday-inline-approval-info';
    const title = document.createElement('strong');
    title.textContent = hasDelete
      ? `${count} proposed change${count === 1 ? '' : 's'} (includes deletion)`
      : `${count} change${count === 1 ? '' : 's'} ready to add`;
    info.append(title);
    if (preview) {
      const sub = document.createElement('span');
      sub.textContent = preview + more;
      info.append(sub);
    }
    const btns = document.createElement('div');
    btns.className = 'friday-inline-approval-btns';
    const approveBtn = document.createElement('button');
    approveBtn.type = 'button';
    approveBtn.className = 'btn small primary friday-inline-approve-btn';
    approveBtn.textContent = count === 1 ? 'Approve & save' : `Approve all (${count})`;
    approveBtn.addEventListener('click', () => {
      if (!pending?.length) return;
      const checkSelector = box.id === 'fridayQuickMessages' ? '.quick-proposal-check' : '.proposal-check';
      const checks = [...document.querySelectorAll(checkSelector)];
      const selected = checks.length
        ? pending.filter((_, i) => checks[i]?.checked)
        : pending;
      applySelectedActions(selected.length ? selected : pending, { skipConfirm: true });
    });
    const reviewBtn = document.createElement('button');
    reviewBtn.type = 'button';
    reviewBtn.className = 'btn small soft friday-inline-review-btn';
    reviewBtn.textContent = 'Review';
    reviewBtn.addEventListener('click', () => {
      const target = box.id === 'fridayQuickMessages' ? $f('fridayQuickProposal') : $f('fridayProposal');
      if (target) {
        target.hidden = false;
        target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.className = 'btn small ghost friday-inline-skip-btn';
    skipBtn.textContent = 'Skip';
    skipBtn.addEventListener('click', () => {
      if (pending?.length) recordProposalFeedback(pending, 'dismissed');
      pending = null;
      renderProposal([]);
      bubble('FRIDAY', 'No changes made.');
    });
    btns.append(approveBtn, reviewBtn, skipBtn);
    bar.append(info, btns);
    host.append(bar);
    box.scrollTop = box.scrollHeight;
    try { bar.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch {}
  }
}

function analyzeProposalConflicts(actions) {
  const perIndex = new Map();
  const warnings = [];
  const pData = window.DIARY75?.getData?.() || {};
  const timetable = (() => { try { const v = JSON.parse(localStorage.getItem('diary75_timetable') || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } })();
  const parseMins = (hhmm) => {
    const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };
  const existingTasks = Array.isArray(pData.tasks) ? pData.tasks : [];
  const existingEvents = Array.isArray(pData.events) ? pData.events : [];
  const existingAssess = Array.isArray(pData.assessments) ? pData.assessments : [];
  const dayNamesShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const proposedAddsByDate = {};
  const seenKeys = new Map();

  const flag = (idx, text) => {
    if (!perIndex.has(idx)) perIndex.set(idx, []);
    const list = perIndex.get(idx);
    if (!list.includes(text)) list.push(text);
  };

  actions.forEach((a, idx) => {
    if (!a || typeof a !== 'object') return;
    const op = String(a.op || 'add').toLowerCase();
    if (op === 'delete') return;
    const date = String(a.date || '').trim();
    const normTitle = String(a.title || '').trim().toLowerCase();
    if (date && (op === 'add' || op === 'create')) {
      proposedAddsByDate[date] = (proposedAddsByDate[date] || 0) + 1;
    }
    if (date && normTitle && (op === 'add' || op === 'create')) {
      const dupKey = `${String(a.collection || 'tasks').toLowerCase()}|${date}|${normTitle}`;
      if (seenKeys.has(dupKey)) {
        flag(idx, `Duplicate proposal on ${date}`);
        warnings.push(`Duplicate item "${a.title}" proposed for ${date}.`);
      } else {
        seenKeys.set(dupKey, idx);
      }
      const inPlanner = [...existingTasks, ...existingEvents, ...existingAssess].some(
        x => x && x.date === date && String(x.title || '').trim().toLowerCase() === normTitle
      );
      if (inPlanner) {
        flag(idx, `Already exists on ${date}`);
        warnings.push(`"${a.title}" already exists on ${date}.`);
      }
    }
    const mins = parseMins(a.time);
    if (date && mins !== null) {
      const clashItem = [...existingTasks, ...existingEvents].find(x => {
        if (!x || x.date !== date || x.done || x.id === a.id) return false;
        const xm = parseMins(x.time);
        return xm !== null && Math.abs(xm - mins) < 45;
      });
      if (clashItem) {
        flag(idx, `Clashes with ${clashItem.time} "${clashItem.title}"`);
        warnings.push(`${a.time} on ${date} overlaps with "${clashItem.title}" (${clashItem.time}).`);
      }
      const dt = Date.parse(`${date}T12:00:00Z`);
      if (Number.isFinite(dt)) {
        const dow = dayNamesShort[new Date(dt).getUTCDay()];
        const ttClash = timetable.find(c => c && c.day === dow && parseMins(c.time) !== null && Math.abs(parseMins(c.time) - mins) < 50);
        if (ttClash) {
          flag(idx, `Overlaps ${dow} class (${ttClash.subject || ttClash.time})`);
          warnings.push(`${a.time} overlaps with your ${dow} ${ttClash.subject || 'class'} at ${ttClash.time}.`);
        }
      }
      actions.forEach((other, j) => {
        if (j <= idx || !other || String(other.op || 'add').toLowerCase() === 'delete') return;
        if (other.date === date && parseMins(other.time) !== null && Math.abs(parseMins(other.time) - mins) < 45) {
          flag(idx, `Clashes with "${other.title || 'item'}" (${other.time})`);
          flag(j, `Clashes with "${a.title || 'item'}" (${a.time})`);
          warnings.push(`"${a.title || 'Item'}" and "${other.title || 'item'}" overlap around ${a.time} on ${date}.`);
        }
      });
    }
  });

  Object.entries(proposedAddsByDate).forEach(([date, addCount]) => {
    const existingOpen = existingTasks.filter(t => t && t.date === date && !t.done).length + existingEvents.filter(e => e && e.date === date).length;
    const total = existingOpen + addCount;
    const hasExam = existingAssess.some(as => as && !as.done && as.date === date);
    if (total >= 6 || (hasExam && total >= 4)) {
      const note = hasExam ? `Heavy day (${total} items + exam)` : `Heavy day (${total} items)`;
      warnings.push(`${date} looks overloaded (${total} items${hasExam ? ' alongside an assessment' : ''}).`);
      actions.forEach((a, idx) => {
        if (a && a.date === date && String(a.op || 'add').toLowerCase() !== 'delete') flag(idx, note);
      });
    }
  });

  return { perIndex, warnings: [...new Set(warnings)].slice(0, 4) };
}

function renderProposal(actions) {
  const card = $f('fridayProposal');
  const textEl = $f('fridayProposalText');
  const applyBtn = $f('fridayApply');
  const toggleBtn = $f('fridayToggleAll');
  const qcard = $f('fridayQuickProposal');
  const qlist = $f('fridayQuickProposalList');
  const qapply = $f('fridayQuickApply');
  const safeActions = Array.isArray(actions) ? actions.filter(a => a && typeof a === 'object') : [];
  if (!safeActions.length) {
    removeInlineProposalBars();
    if (card) card.hidden = true;
    if (textEl) textEl.innerHTML = '';
    if (applyBtn) applyBtn.textContent = 'Approve changes';
    if (toggleBtn) toggleBtn.hidden = true;
    if (qcard) qcard.hidden = true;
    if (qlist) qlist.innerHTML = '';
    return;
  }
  const hasDelete = safeActions.some(a => a.op === 'delete');
  const conflicts = analyzeProposalConflicts(safeActions);
  const conflictBanner = conflicts.warnings.length
    ? `<div class="proposal-conflict-banner"><strong>Heads-up before approving:</strong>${conflicts.warnings.map(w => `<span>· ${escapeText(w)}</span>`).join('')}</div>`
    : '';
  const markup = conflictBanner + safeActions.map((a, idx) => {
    const op = String(a.op || 'add').toLowerCase();
    const opLabel = op.toUpperCase();
    const opCls = op === 'delete' ? 'is-del' : op === 'update' ? 'is-upd' : 'is-add';
    const title = a.title || a.id || a.collection || 'Change';
    const metaParts = [
      a.collection || '',
      a.date || '',
      a.time || '',
      a.weight !== undefined ? `${a.weight}% wt` : '',
      a.category || a.area || '',
      a.type || '',
      a.minutes ? `${a.minutes}m` : '',
      a.progress !== undefined ? `${a.progress}%` : '',
      a.priority && a.priority !== 'Normal' ? a.priority : '',
      a.subject || ''
    ].filter(Boolean);
    const rowNotes = conflicts.perIndex.get(idx) || [];
    const hasRowConflict = rowNotes.length > 0;
    return `<label class="proposal-row proposal-card-v2${op === 'delete' ? ' is-destructive' : ''}${hasRowConflict ? ' has-conflict' : ''}">
      <input type="checkbox" class="check proposal-check" data-proposal-index="${idx}" checked>
      <div class="proposal-card-body">
        <div class="proposal-card-top">
          <span class="proposal-op-pill ${opCls}">${escapeText(opLabel)}</span>
          <strong class="proposal-card-title">${escapeText(title)}</strong>
        </div>
        <div class="proposal-card-meta">${metaParts.map(m => `<span class="proposal-meta-chip">${escapeText(m)}</span>`).join('')}</div>
        ${hasRowConflict ? `<span class="proposal-conflict-pill">⚠ ${escapeText(rowNotes[0])}</span>` : ''}
      </div>
    </label>`;
  }).join('') + (hasDelete ? `<div class="proposal-warning">Includes deletion(s). Uncheck any item you want to keep.</div>` : '');
  if (textEl && card) {
    textEl.innerHTML = markup;
    card.hidden = false;
    textEl.querySelectorAll('.proposal-check').forEach(cb => cb.addEventListener('change', syncProposalControls));
  }
  if (qlist && qcard) {
    qlist.innerHTML = conflictBanner + safeActions.map((a, idx) => {
      const label = String(a.op || 'add').toUpperCase();
      const detail = [a.collection, a.title || a.id, a.date || '', a.minutes ? `${a.minutes}m` : ''].filter(Boolean).join(' · ');
      const rowNotes = conflicts.perIndex.get(idx) || [];
      return `<label class="proposal-row${a.op === 'delete' ? ' is-destructive' : ''}${rowNotes.length ? ' has-conflict' : ''}">
        <input type="checkbox" class="check quick-proposal-check" data-proposal-index="${idx}" checked>
        <span><strong>${escapeText(label)}</strong> · ${escapeText(detail)}${rowNotes.length ? ` <em style="color:#B45309">(⚠ ${escapeText(rowNotes[0])})</em>` : ''}</span>
      </label>`;
    }).join('');
    qcard.hidden = false;
    if (qapply) qapply.textContent = `Approve (${safeActions.length})`;
  }
  syncProposalControls();
  renderInlineProposalBar(safeActions);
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

  // Pasted terminal CLI commands (never pretend to execute shell commands inside chat)
  if (/^\s*(?:node\s+scripts\/friday-patch-bridge\.mjs|npm\s+(?:run|test|install)|git\s+(?:push|commit|checkout|merge|pull))\b/i.test(message)) {
    return {
      reply: "I can't run terminal commands directly from chat (`node scripts/...` runs in your local project shell if applying a downloaded JSON patch locally). To have me stage code fixes directly on GitHub without using a terminal, open **Insights → System & Growth → Upgrades**, draft a patch, and click **Create repair branch** (which creates an isolated `friday/repair_*` branch while keeping `main` locked).",
      actions: [],
    };
  }

  // Real toggle for automatic spoken replies when asked in chat
  const wantsAutoSpeakOff = /\b(turn\s+off|disable|stop|mute)\b[\s\S]{0,30}\b(auto[\s-]?speak|speaking\s+automatically|reading\s+replies|voice\s+replies|speak\s+mode)\b/i.test(lower);
  const wantsAutoSpeakOn = !wantsAutoSpeakOff && (
    /\b(speak|read)\b[\s\S]{0,30}\b(automatically|once\s+(?:u|you)\s+send|every\s+(?:reply|message)|replies\s+aloud|aloud)\b/i.test(lower) ||
    /\b(turn\s+on|enable)\s+(?:auto[\s-]?speak|voice\s+replies|speak\s+mode)\b/i.test(lower)
  );
  if (wantsAutoSpeakOn || wantsAutoSpeakOff) {
    if (!isSignedIn()) {
      return { reply: 'Sign in first so I can save your automatic voice-reply preference.', actions: [] };
    }
    const enable = Boolean(wantsAutoSpeakOn);
    saveVoicePrefs({ speakReplies: enable });
    if (!enable) stopFridayVoice();
    return {
      reply: enable
        ? "Done—automatic voice replies are now **ON**. I'll read my replies aloud right as they arrive (you can toggle **Speak** anytime under **••• → Voice**)."
        : 'Automatic voice replies are now **OFF**.',
      actions: [],
    };
  }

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

  // Custom API workflow connectors triggered by explicit command or hint
  if (isSignedIn()) {
    const connectors = readConnectors().filter(c => c.enabled);
    if (connectors.length) {
      let matched = null;
      const explicitCmd = lower.match(/^(?:\/workflow|run|trigger|fire|ping|sync)\s+(.+)$/i);
      if (explicitCmd) {
        const target = explicitCmd[1].trim();
        matched = connectors.find(c =>
          target.includes(c.name.toLowerCase()) ||
          (c.triggerHint && target.includes(c.triggerHint.toLowerCase()))
        );
      }
      if (!matched) {
        matched = connectors.find(c => c.triggerHint && c.triggerHint.length >= 3 && lower.includes(c.triggerHint.toLowerCase()));
      }
      if (matched) {
        const res = await runWorkflowConnector(matched.id, { note: message });
        if (!res.ok) {
          return { reply: `Tried running your **${matched.name}** connector, but it came back with an error: ${res.error || `HTTP ${res.status || 'failed'}`}.`, actions: [] };
        }
        return {
          reply: `Fired **${matched.name}** (${matched.method} → HTTP ${res.status} in ${res.latencyMs}ms).${res.preview ? `\n\nResponse:\n\`\`\`\n${res.preview.slice(0, 500)}\n\`\`\`` : ' Done.'}`,
          actions: []
        };
      }
    }
  }

  // Live GitHub self-maintenance queries inside chat (uses Worker /api/friday/github/*)
  if (isSignedIn() && navigator.onLine !== false && !isBackendOriginMissing()) {
    if (/^\s*(?:check|verify|test)\s+(?:the\s+|my\s+)?github(?:\s+connection|\s+status|\s+repo)?\s*[?!.]*$/i.test(lower)) {
      const gh = await checkServerGithubConnection();
      if (gh?.connected) {
        return {
          reply: `GitHub verified on **${gh.repo}** (\`${gh.defaultBranch || 'main'}\` · pull=${gh.permissions?.pull ? 'yes' : 'no'}, push=${gh.permissions?.push ? 'yes' : 'no'}). ${githubRepairHistory.length ? `Active isolated repair branches: **${githubRepairHistory.length}** (${githubRepairHistory.slice(0, 3).map(r => `\`${r.branchName}\``).join(', ')}).` : 'No pending `friday/repair_*` branches right now.'}`,
          actions: [],
        };
      }
      return { reply: `GitHub check returned: ${gh?.error || gh?.message || 'not connected'}.`, actions: [] };
    }
    if (/^\s*(?:list|show)\s+(?:the\s+)?(?:github\s+)?repair[\s_-]?branches\s*[?!.]*$/i.test(lower)) {
      const rep = await fetchWorkerGithubJson('/api/friday/github/repairs');
      if (rep?.ok) {
        const list = Array.isArray(rep.repairs) ? rep.repairs : [];
        if (!list.length) {
          return { reply: `Checked **${rep.repo || 'hxnx444/WEB-PLANNER'}** — there are currently **0** open \`friday/repair_*\` branches.`, actions: [] };
        }
        const lines = [`Found **${list.length}** isolated repair branch${list.length === 1 ? '' : 'es'} on **${rep.repo || 'hxnx444/WEB-PLANNER'}**:`];
        list.slice(0, 6).forEach(r => lines.push(`• \`${r.branchName}\` — ${r.summary || 'Repair branch'}${r.filesAffected?.length ? ` (${r.filesAffected.join(', ')})` : ''}`));
        return { reply: lines.join('\n'), actions: [] };
      }
    }
    if (/^\s*(?:list|show)\s+(?:the\s+)?(?:repo|repository|github)\s+(?:files|tree)\s*[?!.]*$/i.test(lower)) {
      const tree = await fetchWorkerGithubJson('/api/friday/github/tree');
      if (tree?.ok && Array.isArray(tree.files)) {
        const patchable = tree.files.filter(f => f.patchable).map(f => `\`${f.path}\``);
        const total = tree.files.length;
        return {
          reply: `Connected to **${tree.repo}** (\`${tree.branch || 'main'}\` · **${total}** tracked files).\n\nPatchable files: ${patchable.join(', ') || 'none listed'}. Protected Firebase/workflow files remain locked.`,
          actions: [],
        };
      }
    }
  }

  return null;
}

async function fetchWorkerGithubJson(apiPath, timeoutMs = 6000) {
  if (!isSignedIn() || navigator.onLine === false || !window.DIARY75?.getIdToken || isBackendOriginMissing()) return null;
  const doGet = async (refresh) => {
    const token = await window.DIARY75.getIdToken(refresh);
    return fetchJsonWithTimeout(apiUrl(apiPath), {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }, timeoutMs);
  };
  try {
    try { return await doGet(false); }
    catch (err) {
      if (Number(err?.status) === 401) return await doGet(true);
      return null;
    }
  } catch {
    return null;
  }
}

function shouldAttachGithubContextForChat(message) {
  return /\b(github|repo|repository|pushed|commit|commits|branch|branches|repair[\s_-]?branch|audit|codebase|diff|latest\s+changes|what\s+did\s+(?:i|we)\s+update|worker\/index\.js|friday-[a-z-]+\.js|planner-core\.js|server\.js|index\.html|sw\.js|stationery\.css)\b/i.test(String(message || ''));
}

async function gatherGithubContextForChat(message) {
  if (!shouldAttachGithubContextForChat(message)) return { summary: null, snippets: [] };
  if (!isSignedIn() || navigator.onLine === false || isBackendOriginMissing()) return { summary: null, snippets: [] };

  const [statusRes, repairsRes, treeRes] = await Promise.all([
    fetchWorkerGithubJson('/api/friday/github/status', 5000),
    fetchWorkerGithubJson('/api/friday/github/repairs', 5000),
    fetchWorkerGithubJson('/api/friday/github/tree', 5000),
  ]);
  if (!statusRes?.connected && !treeRes?.ok && !repairsRes?.ok) {
    return { summary: null, snippets: [] };
  }

  const repairs = Array.isArray(repairsRes?.repairs) ? repairsRes.repairs : [];
  const files = Array.isArray(treeRes?.files) ? treeRes.files : [];
  const snippets = [];
  snippets.push(
    `[GitHub hxnx444/WEB-PLANNER live]: connected=${Boolean(statusRes?.connected)}, defaultBranch=${statusRes?.defaultBranch || treeRes?.branch || 'main'}, canRepairBranches=${Boolean(statusRes?.canRepairBranches)}, files=${files.length}, repairs=${repairs.length}`.slice(0, 275)
  );
  if (files.length) {
    const keyFiles = files.filter(f => f.patchable).map(f => f.path).slice(0, 12).join(', ');
    if (keyFiles) snippets.push(`[GitHub patchable files]: ${keyFiles}`.slice(0, 275));
  }
  if (repairs.length) {
    const repText = repairs.slice(0, 3).map(r => `${r.branchName} (${r.headSha || 'HEAD'}): ${r.summary || ''}`).join(' | ');
    snippets.push(`[GitHub repair branches]: ${repText}`.slice(0, 275));
  }

  const knownFiles = ['worker/index.js', 'friday-client.js', 'friday-persona.js', 'friday-self-model.js', 'planner-core.js', 'index.html', 'sw.js', 'server.js', 'stationery.css'];
  const lower = String(message || '').toLowerCase();
  const mentioned = knownFiles.filter(f => lower.includes(f.toLowerCase())).slice(0, 2);
  if (mentioned.length) {
    const fileResults = await Promise.all(mentioned.map(p => fetchWorkerGithubJson(`/api/friday/github/file?path=${encodeURIComponent(p)}`, 5000)));
    fileResults.forEach((fRes, idx) => {
      if (fRes?.ok && typeof fRes.content === 'string') {
        snippets.push(`[GitHub ${mentioned[idx]} head sha=${String(fRes.sha || '').slice(0, 8)}]: ${fRes.content.slice(0, 210).replace(/\s+/g, ' ')}`.slice(0, 275));
      }
    });
  }

  return {
    summary: {
      repo: 'hxnx444/WEB-PLANNER',
      connected: Boolean(statusRes?.connected),
      canRepairBranches: Boolean(statusRes?.canRepairBranches),
      defaultBranch: String(statusRes?.defaultBranch || treeRes?.branch || 'main'),
      filesCount: files.length,
      repairsCount: repairs.length,
      recentRepairs: repairs.slice(0, 2).map(r => ({ branch: r.branchName, summary: String(r.summary || '').slice(0, 60) })),
    },
    snippets: snippets.slice(0, 5),
  };
}

function localFridayReply(message, history = []) {
  const smApi = selfModelApi();
  const diagIntent = smApi?.matchDiagnosticCommand?.(message, history);
  if (diagIntent) {
    const snap = evaluateSelfModelNow(true);
    if (snap) {
      logTelemetryEvent({ type: 'diagnostic_run', detail: diagIntent });
      return {
        reply: smApi.formatDiagnosticReply(diagIntent, snap.model, snap.investigations, snap.backlog, snap.lessons, history),
        actions: []
      };
    }
  }
  const data = window.DIARY75.getData();
  const today = localToday();
  const addDays = window.DIARY75Core?.addLocalDays || (d => d);
  const startWeek = window.DIARY75Core?.startOfLocalWeek || (d => d);
  const lower = message.toLowerCase().trim();
  const mode = readDecisionMode();
  const actions = [];

  // Editorial chapter quick navigation commands
  const deskRes = window.DIARY75Desktop?.executeCommand?.(message);
  if (deskRes) {
    return { reply: deskRes.reply, actions: [] };
  }

  // 0. Casual human greetings & emotional check-ins (Phase 5: natural, composed British persona with zero unsolicited stats)
  if (/^(?:hi|hey|hello|heyy+|hii+|good\s*(?:morning|afternoon|evening)|how\s+are\s+you|how\s+r\s+u|what'?s\s+up|wyd|how\s+are\s+things)(?:\s+(?:friday|there|darling|babe))?\b[!?. ]*$/i.test(lower)) {
    if (/how\s+(are\s+you|r\s+u|are\s+things)/i.test(lower)) {
      return {
        reply: mode === 'direct'
          ? "All systems operational and in fine order, thank you. What are we focusing on?"
          : mode === 'coach'
          ? "Running at full capacity and ready to roll. What's on your radar today?"
          : mode === 'gentle'
          ? "I'm doing well, thank you for asking. I hope you're having a calm and steady day. How are you feeling?"
          : "All systems running smoothly and feeling quite sharp today, thank you. How's everything with you?",
        actions: []
      };
    }
    if (mode === 'direct') {
      return {
        reply: "Standing by. All systems online and responsive. What's on the agenda?",
        actions: []
      };
    }
    if (mode === 'gentle') {
      return {
        reply: "Good to hear from you. I hope you're having a smooth, gentle start. What's on your mind today?",
        actions: []
      };
    }
    if (mode === 'coach') {
      return {
        reply: "Good day. Ready for action whenever you are—what are we tackling today?",
        actions: []
      };
    }
    return {
      reply: "Good to see you. Ready whenever you are—what's on your mind today?",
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

  // 0a-1. Quick hydration logging
  const waterLogMatch = message.match(/^\s*(?:please\s+)?(?:log|add|had|drank)?\s*(?:(\d+)\s*)?(?:cups?|glasses?)?\s*(?:of\s+)?water\b.*$/i);
  if (waterLogMatch && /\b(log|add|had|drank|cup|cups|glass|glasses|water)\b/i.test(lower) && !/\bhow\s+much|status|target\b/i.test(lower)) {
    const well = window.DIARY75Extras?.exportExtras?.()?.wellness?.[today] || {};
    const curWater = Number(well.water) || 0;
    const delta = waterLogMatch[1] ? Math.max(1, Math.min(8, Number(waterLogMatch[1]))) : 1;
    const nextWater = Math.min(8, curWater + delta);
    return {
      reply: `Logged **${nextWater}/8 cups** of water for today${nextWater >= 8 ? ' — full hydration goal hit ♡' : '.'}`,
      actions: [{ op: 'create', collection: 'wellness', date: today, water: nextWater }]
    };
  }

  // 0a-2. 2027 Pearl Ring status & instant completion
  if (/\b(2027\s+(?:pearl\s+)?ring|pearl\s+ring|pearls|6\s+areas|life\s+areas)\b/i.test(lower) && typeof window.readYearRing === 'function') {
    const yr = window.readYearRing();
    const areas = Array.isArray(yr?.areas) ? yr.areas : [];
    const todayIds = new Set((yr?.ticks || []).filter(t => t.date === today).map(t => t.areaId));
    const wantsTick = /\b(tick|light|complete|mark|check\s*off)\b/i.test(lower);
    if (wantsTick) {
      const cleaned = lower.replace(/\b(please|tick|light|complete|mark|check|off|my|the|pearl|ring|area|goal|for|today|done|2027)\b/g, ' ').replace(/\s+/g, ' ').trim();
      const hit = cleaned
        ? areas.find(a => {
            const nm = String(a.name || '').toLowerCase();
            const dg = String(a.dailyGoal || '').toLowerCase();
            return a.id.toLowerCase() === cleaned || nm.includes(cleaned) || cleaned.includes(nm) || dg.includes(cleaned);
          })
        : areas.find(a => !todayIds.has(a.id));
      if (hit && !todayIds.has(hit.id)) {
        return {
          reply: `Lighting your **${hit.name}** pearl for today (${todayIds.size + 1}/6 done today).`,
          actions: [{ op: 'complete', collection: 'yearRing', id: hit.id, title: hit.name, date: today }]
        };
      }
      if (hit && todayIds.has(hit.id)) {
        return { reply: `Your **${hit.name}** pearl is already lit for today (${todayIds.size}/6 done).`, actions: [] };
      }
    }
    const openAreas = areas.filter(a => !todayIds.has(a.id));
    const doneAreas = areas.filter(a => todayIds.has(a.id));
    if (!openAreas.length && areas.length) {
      return { reply: `All **6 / 6 pearls** are lit today (${(yr.ticks || []).length} / 365 total)! Enjoy the glow, Hana.`, actions: [] };
    }
    const lines = [
      `**2027 Pearl Ring:** **${(yr.ticks || []).length} / 365** pearls lit (**${todayIds.size} / 6** today).`,
      doneAreas.length ? `• Lit today: ${doneAreas.map(a => a.name).join(', ')}` : '',
      openAreas.length ? `• Still waiting: **${openAreas.map(a => `${a.name} (${a.dailyGoal})`).join(' · ')}**.` : '',
      openAreas[0] ? `Want the quickest win? Start with **${openAreas[0].name}** — or tell me _"light ${openAreas[0].name} pearl"_ and I'll dot it for you.` : ''
    ].filter(Boolean);
    return { reply: lines.join('\n'), actions: [] };
  }

  // 0a-3. Time-blocked "Next 2 hours" tactical sprint
  if (/\b(next\s*(?:2|two)\s*(?:h|hr|hrs|hours?)|time[- ]?block)\b/i.test(lower)) {
    const nowDt = new Date();
    const fmtClock = (minsOffset) => {
      const d = new Date(nowDt.getTime() + minsOffset * 60000);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };
    const todayOpen = data.tasks.filter(t => !t.done && t.date === today)
      .sort((a, b) => (a.priority === 'High' ? 0 : 1) - (b.priority === 'High' ? 0 : 1));
    const overdue = data.tasks.filter(t => !t.done && t.date && t.date < today);
    const soonUni = data.assessments.filter(a => !a.done && a.date >= today)
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))[0];
    const primary = todayOpen[0]?.title || (soonUni ? `Prep: ${soonUni.title}` : (overdue[0]?.title || 'High-leverage chapter milestone'));
    const secondary = todayOpen[1]?.title || (overdue[0] && overdue[0].title !== primary ? overdue[0].title : 'Quick inbox / tidy + water check');
    const nxtPrayer = window.DIARY75Companion?.getNextPrayer?.();
    const lines = [
      `**Your Next 2 Hours (${fmtClock(0)} – ${fmtClock(120)}):**`,
      `• **${fmtClock(0)} – ${fmtClock(45)} (Deep Block):** ${primary}`,
      `• **${fmtClock(45)} – ${fmtClock(55)} (Reset):** Step away, stretch & drink water`,
      `• **${fmtClock(55)} – ${fmtClock(100)} (Second Sprint):** ${secondary}`,
      `• **${fmtClock(100)} – ${fmtClock(120)} (Wrap & Pearl):** Tick one open Pearl Ring area + jot what's next.`
    ];
    if (nxtPrayer?.name && nxtPrayer?.time) {
      lines.push(`_Prayer head's-up: ${nxtPrayer.name} is at ${nxtPrayer.time}._`);
    }
    return { reply: lines.join('\n'), actions: [] };
  }

  // 0a-4. Project DIARY75, Project AURA, Coding & Work chapter digest
  if (/\b(aura|diary75|project\s+status|projects\s+progress|coding\s+queue|work\s+tasks)\b/i.test(lower)) {
    const chap = window.DIARY75Desktop?.getChapterContextSummary?.();
    if (chap) {
      const lines = ["Here's where your active tracks stand right now:"];
      for (const p of (chap.projects || [])) {
        lines.push(`• **${p.title}** (${p.progress}%)${p.nextMilestone ? ` — next milestone: _${p.nextMilestone}_` : ''}`);
      }
      lines.push(`• **Coding & AI queue:** ${chap.codingOpen} open task${chap.codingOpen === 1 ? '' : 's'} · **Work folder:** ${chap.workOpen} open.`);
      const auraProj = (chap.projects || []).find(p => /\baura\b/i.test(p.title)) || chap.projects?.[0];
      if (auraProj?.nextMilestone) {
        lines.push(`My verdict: lock in 40 focused minutes on **${auraProj.nextMilestone}** for **${auraProj.title}** before touching minor admin.`);
      }
      return { reply: lines.join('\n'), actions: [] };
    }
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
  if (/\b(what\s+should\s+i\s+focus\s+on|focus\s+today|top\s+priorit(?:y|ies)|game\s+plan)\b/.test(lower)) {
    const todayOpen = data.tasks.filter(t => !t.done && t.date === today)
      .sort((a, b) => (a.priority === 'High' ? 0 : 1) - (b.priority === 'High' ? 0 : 1));
    const overdue = data.tasks.filter(t => !t.done && t.date && t.date < today);
    const soonUni = data.assessments.filter(a => !a.done && a.date >= today && a.date <= addDays(today, 5))
      .sort((a, b) => a.date.localeCompare(b.date));
    const yr = typeof window.readYearRing === 'function' ? window.readYearRing() : null;
    const yrToday = yr ? (yr.ticks || []).filter(t => t.date === today).length : null;
    const lines = [
      mode === 'direct'
        ? "My verdict for today—do these in order and ignore the noise:"
        : mode === 'gentle'
          ? "If you want my gentle take, don't try to conquer everything at once—just start here:"
          : "Honestly? Here's where I'd put your energy today so you feel a real weight lift:"
    ];
    if (soonUni.length) lines.push(`1. **${soonUni[0].title}** (due ${soonUni[0].date}) — knocking even 25 minutes off this will pay you back most.`);
    if (todayOpen.length) lines.push(`${soonUni.length ? '2' : '1'}. From today's list: **${todayOpen.slice(0, 3).map(t => `${t.title}${t.priority === 'High' ? ' [High]' : ''}`).join(', ')}**.`);
    if (yrToday !== null && yrToday < 6) lines.push(`• **2027 Pearl Ring:** ${yrToday}/6 pearls lit today — pick 1 light win to keep the ring warm.`);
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
        ? "Zero tasks, zero workouts, zero focus timers—your board is basically in witness protection. Give me the top two things living rent-free in your head and let's pin them down."
        : "Wait—I just peeked at your week and it's a total blank canvas (zero tasks, zero workouts, zero focus sessions). Either you're deep in offline genius mode or quietly dodging your planner—tell me what's actually going on today!",
      actions: []
    };
  }

  const lines = [];
  if (dueToday.length) {
    lines.push(`Honestly? You've got ${dueToday.length} thing${dueToday.length === 1 ? '' : 's'} on today (${dueToday.slice(0, 3).map(t => t.title).join(', ')})${doneWeek.length ? `—and credit where it's due, you've already cleared ${doneWeek.length} this week` : ''}. My take: finish your sharpest one first and let the low-stakes stuff wait.`);
  } else if (weekTasks.length || weekUni.length) {
    lines.push(`Today's actually clear, though ${weekTasks.length} task${weekTasks.length === 1 ? '' : 's'}${weekUni.length ? ` and **${weekUni[0].title}** (${weekUni[0].date})` : ''} are queued up later this week. Quiet opinion: steal 25 minutes on **${weekUni[0]?.title || weekTasks[0]?.title || 'your biggest task'}** today so Future You owes us a coffee.`);
  } else {
    lines.push("Your page looks suspiciously peaceful right now—either you've mastered life or you haven't written today down yet.");
  }
  if (a.workouts7d === 0 && a.focusSessions7d === 0) {
    lines.push("Gentle side-eye: zero workouts and zero focus timers logged all week. Even a 20-minute walk counts—don't make me schedule it for you.");
  }
  lines.push("Tell me what you're debating, putting off, or stressing over—I've got opinions ready.");

  return { reply: lines.join('\n\n'), actions: [] };
}


$f('fridayClear')?.addEventListener('click', async () => {
  const ok = window.diaryConfirm
    ? await window.diaryConfirm('Clear this conversation thread?', { title: 'Clear chat', confirmLabel: 'Clear' })
    : false;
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
const FRIDAY_SINGLE_VOICE = window.DIARY75FridayPersona?.FRIDAY_TTS_VOICE || 'Zephyr';
const FRIDAY_ALLOWED_VOICES = Array.isArray(window.DIARY75FridayPersona?.FRIDAY_ALLOWED_VOICES)
  ? window.DIARY75FridayPersona.FRIDAY_ALLOWED_VOICES
  : [
      { id: 'Zephyr', label: 'Zephyr · Warm & airy (Default)' },
      { id: 'Aoede', label: 'Aoede · Smooth & breezy' },
      { id: 'Kore', label: 'Kore · Firm & composed' },
      { id: 'Leda', label: 'Leda · Bright & youthful' },
      { id: 'Callirrhoe', label: 'Callirrhoe · Easygoing & calm' },
      { id: 'Despina', label: 'Despina · Smooth & gentle' },
      { id: 'Erinome', label: 'Erinome · Clear & crisp' },
      { id: 'Autonoe', label: 'Autonoe · Bright & articulate' },
      { id: 'Vindemiatrix', label: 'Vindemiatrix · Soft & warm' },
      { id: 'Sulafat', label: 'Sulafat · Rich & reassuring' },
    ];
function normalizeStudioVoice(val) {
  const clean = String(val || '').trim();
  return FRIDAY_ALLOWED_VOICES.some(v => v.id === clean) ? clean : FRIDAY_SINGLE_VOICE;
}
function normalizeVoiceName(val) {
  return typeof val === 'string' ? val.trim().slice(0, 120) : '';
}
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

function normalizeVadSensitivity(val) {
  return ['low', 'balanced', 'sensitive'].includes(val) ? val : 'balanced';
}
function readVoicePrefs() {
  const fallback = {
    voice: FRIDAY_SINGLE_VOICE,
    browserVoiceName: '',
    arabicBrowserVoiceName: '',
    lockToneStyle: true,
    speakReplies: true,
    wakeWordEnabled: false,
    vadSensitivity: 'balanced',
    playbackRate: 1.0,
    updatedAt: 0
  };
  if (!isSignedIn()) return fallback;
  try {
    const v = JSON.parse(localStorage.getItem(voicePrefsKey()) || '{}');
    const legacySpeak = localStorage.getItem(speakKey()) === 'true';
    const rate = [1.0, 1.15, 1.25].includes(Number(v.playbackRate)) ? Number(v.playbackRate) : 1.0;
    return {
      voice: normalizeStudioVoice(v.voice),
      browserVoiceName: normalizeVoiceName(v.browserVoiceName),
      arabicBrowserVoiceName: normalizeVoiceName(v.arabicBrowserVoiceName),
      lockToneStyle: typeof v.lockToneStyle === 'boolean' ? v.lockToneStyle : true,
      speakReplies: typeof v.speakReplies === 'boolean' ? v.speakReplies : legacySpeak,
      wakeWordEnabled: Boolean(v.wakeWordEnabled),
      vadSensitivity: normalizeVadSensitivity(v.vadSensitivity),
      playbackRate: rate,
      updatedAt: Number(v.updatedAt) || 0
    };
  } catch {
    return fallback;
  }
}
function saveVoicePrefs(patch, silent = false) {
  if (!isSignedIn()) return readVoicePrefs();
  const cur = readVoicePrefs();
  const nextRate = [1.0, 1.15, 1.25].includes(Number(patch?.playbackRate)) ? Number(patch.playbackRate) : cur.playbackRate;
  const next = {
    voice: patch?.voice !== undefined ? normalizeStudioVoice(patch.voice) : cur.voice,
    browserVoiceName: patch?.browserVoiceName !== undefined ? normalizeVoiceName(patch.browserVoiceName) : cur.browserVoiceName,
    arabicBrowserVoiceName: patch?.arabicBrowserVoiceName !== undefined ? normalizeVoiceName(patch.arabicBrowserVoiceName) : cur.arabicBrowserVoiceName,
    lockToneStyle: typeof patch?.lockToneStyle === 'boolean' ? patch.lockToneStyle : cur.lockToneStyle,
    speakReplies: typeof patch?.speakReplies === 'boolean' ? patch.speakReplies : cur.speakReplies,
    wakeWordEnabled: typeof patch?.wakeWordEnabled === 'boolean' ? patch.wakeWordEnabled : cur.wakeWordEnabled,
    vadSensitivity: patch?.vadSensitivity !== undefined ? normalizeVadSensitivity(patch.vadSensitivity) : cur.vadSensitivity,
    playbackRate: nextRate,
    updatedAt: patch?.updatedAt !== undefined ? Number(patch.updatedAt) : Date.now()
  };
  try {
    localStorage.setItem(voicePrefsKey(), JSON.stringify(next));
    localStorage.setItem(speakKey(), next.speakReplies ? 'true' : 'false');
  } catch {}
  syncSpeakButtonUI();
  syncVoiceControlsUI();
  syncVoiceSpeedUI();
  if (!silent) {
    window.dispatchEvent(new CustomEvent('diary75:extras-changed'));
    window.DIARY75Sync?.pushExtrasNow?.();
  }
  return next;
}

function setSpeakingState(speaking) {
  const wasSpeaking = Boolean(isFridaySpeaking);
  isFridaySpeaking = Boolean(speaking);
  if (wasSpeaking && !isFridaySpeaking) {
    lastFridaySpeechEndedAt = Date.now();
  }
  const wave = $f('fridayVoiceWave');
  if (wave) wave.hidden = !speaking;
  const bar = document.querySelector('.friday-voice-bar');
  if (bar) bar.classList.toggle('is-speaking', Boolean(speaking));
  if (typeof window.__setFridayOrbState === 'function') {
    window.__setFridayOrbState(speaking ? 'speaking' : (isSending ? 'thinking' : (talkLoopActive || liveCallMode ? 'listening' : 'idle')));
  }
}

function syncVoiceSpeedUI() {
  const btn = $f('fridayVoiceSpeedBtn');
  if (!btn) return;
  const rate = readVoicePrefs().playbackRate || 1.0;
  btn.textContent = `${rate}x`;
  btn.title = `FRIDAY voice speed: ${rate}x (tap to change)`;
}

function unlockAudioPlayer() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      if (!sharedAudioCtx) sharedAudioCtx = new AC();
      if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => {});
      const silent = sharedAudioCtx.createBuffer(1, 1, 22050);
      const src = sharedAudioCtx.createBufferSource();
      src.buffer = silent;
      src.connect(sharedAudioCtx.destination);
      src.start(0);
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
let lastLiveWsError = '';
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
  const ratio = Math.max(1, inRate / outRate);
  const outLen = Math.max(1, Math.floor(float32.length / ratio));
  const pcm = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(float32.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
    let acc = 0;
    for (let j = start; j < end; j++) acc += float32[j];
    const avg = acc / (end - start);
    const s = Math.max(-0.98, Math.min(0.98, avg));
    pcm[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7FFF);
  }
  return new Uint8Array(pcm.buffer);
}

let voiceMasterLimiter = null;
let activeTurnGain = null;
let liveSpeakingStartedAt = 0;
let liveBargeSuppressUntil = 0;

function getVoiceLimiter() {
  if (!sharedAudioCtx) unlockAudioPlayer();
  if (!sharedAudioCtx) return null;
  if (!voiceMasterLimiter || voiceMasterLimiter.context !== sharedAudioCtx) {
    try {
      const comp = sharedAudioCtx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-2.5, sharedAudioCtx.currentTime);
      comp.knee.setValueAtTime(6, sharedAudioCtx.currentTime);
      comp.ratio.setValueAtTime(12, sharedAudioCtx.currentTime);
      comp.attack.setValueAtTime(0.002, sharedAudioCtx.currentTime);
      comp.release.setValueAtTime(0.06, sharedAudioCtx.currentTime);
      comp.connect(sharedAudioCtx.destination);
      voiceMasterLimiter = comp;
    } catch {
      return sharedAudioCtx.destination;
    }
  }
  return voiceMasterLimiter;
}

function getActiveTurnGain() {
  if (!sharedAudioCtx) unlockAudioPlayer();
  if (!sharedAudioCtx) return null;
  if (!activeTurnGain || activeTurnGain.context !== sharedAudioCtx) {
    const dest = getVoiceLimiter() || sharedAudioCtx.destination;
    const g = sharedAudioCtx.createGain();
    const now = sharedAudioCtx.currentTime;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(1.0, now + 0.008);
    g.connect(dest);
    activeTurnGain = g;
  }
  return activeTurnGain;
}

function duckVoiceOutput(targetGain = 0.28, rampMs = 24) {
  if (!sharedAudioCtx || !activeTurnGain) return;
  try {
    const now = sharedAudioCtx.currentTime;
    const g = activeTurnGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.001, g.value), now);
    g.linearRampToValueAtTime(Math.max(0.05, Math.min(1, targetGain)), now + rampMs / 1000);
  } catch {}
}

function restoreVoiceOutput(rampMs = 110) {
  if (!sharedAudioCtx || !activeTurnGain) return;
  try {
    const now = sharedAudioCtx.currentTime;
    const g = activeTurnGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.001, g.value), now);
    g.linearRampToValueAtTime(1.0, now + rampMs / 1000);
  } catch {}
}

function fadeAndDetachTurnGain(fadeMs = 32) {
  const oldGain = activeTurnGain;
  activeTurnGain = null;
  if (!oldGain || !sharedAudioCtx) return 0;
  const fadeSec = Math.max(0.008, Math.min(0.08, (Number(fadeMs) || 0) / 1000));
  try {
    const now = sharedAudioCtx.currentTime;
    oldGain.gain.cancelScheduledValues(now);
    oldGain.gain.setValueAtTime(Math.max(0.001, oldGain.gain.value), now);
    oldGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
    setTimeout(() => { try { oldGain.disconnect(); } catch {} }, Math.ceil(fadeSec * 1000) + 35);
    return fadeSec;
  } catch {
    try { oldGain.disconnect(); } catch {}
    return 0;
  }
}

function clearLiveAudioQueue({ fadeMs = 32 } = {}) {
  const oldSources = livePlaySources.slice();
  livePlaySources = [];
  livePlayNextTime = 0;
  setSpeakingState(false);
  liveSpeakingStartedAt = 0;
  const fadeSec = fadeMs > 0 ? fadeAndDetachTurnGain(fadeMs) : (fadeAndDetachTurnGain(0), 0);
  const stopAt = sharedAudioCtx && fadeSec > 0 ? sharedAudioCtx.currentTime + fadeSec + 0.005 : 0;
  for (const src of oldSources) {
    try {
      src.onended = null;
      if (stopAt > 0) src.stop(stopAt);
      else src.stop();
    } catch {}
  }
}

function enqueueLivePcmChunk(b64) {
  if (!sharedAudioCtx) unlockAudioPlayer();
  if (!sharedAudioCtx) return;
  if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => {});
  const bytes = b64ToBytes(b64);
  const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  if (!int16.length) return;
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    const sample = int16[i] / 32768;
    float32[i] = Math.abs(sample) > 0.92 ? Math.tanh(sample) * 0.97 : sample;
  }
  const buf = sharedAudioCtx.createBuffer(1, float32.length, 24000);
  buf.getChannelData(0).set(float32);
  const src = sharedAudioCtx.createBufferSource();
  src.buffer = buf;
  const rate = readVoicePrefs().playbackRate || 1.0;
  if (rate && rate !== 1.0) {
    try { src.playbackRate.setValueAtTime(rate, 0); } catch {}
  }
  const dest = getActiveTurnGain() || sharedAudioCtx.destination;
  src.connect(dest);
  const effectiveDur = buf.duration / (rate || 1.0);
  const startAt = Math.max(sharedAudioCtx.currentTime + 0.015, livePlayNextTime);
  livePlayNextTime = startAt + effectiveDur;
  const wasSpeaking = isFridaySpeaking;
  livePlaySources.push(src);
  setSpeakingState(true);
  if (!wasSpeaking) liveSpeakingStartedAt = Date.now();
  if (callModeActive && !wasSpeaking) updateCallState('speaking', 'FRIDAY is speaking · speak or tap orb to interrupt');
  src.onended = () => {
    livePlaySources = livePlaySources.filter(s => s !== src);
    if (!livePlaySources.length) {
      setSpeakingState(false);
      liveSpeakingStartedAt = 0;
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

let liveMicWorklet = null;
const loadedMicWorklets = typeof WeakSet !== 'undefined' ? new WeakSet() : null;
async function createLiveMicWorkletNode(audioCtx) {
  if (!audioCtx?.audioWorklet || typeof AudioWorkletNode === 'undefined' || typeof Blob === 'undefined' || !URL?.createObjectURL) {
    return null;
  }
  if (!loadedMicWorklets?.has(audioCtx)) {
    const code = `
      class FridayMicProcessor extends AudioWorkletProcessor {
        constructor() {
          super();
          this.buf = new Float32Array(2048);
          this.offset = 0;
        }
        process(inputs) {
          const ch = inputs?.[0]?.[0];
          if (!ch || !ch.length) return true;
          for (let i = 0; i < ch.length; i++) {
            this.buf[this.offset++] = ch[i];
            if (this.offset >= this.buf.length) {
              const out = this.buf.slice();
              let mean = 0;
              for (let j = 0; j < out.length; j++) mean += out[j];
              mean /= out.length;
              let sum = 0;
              for (let j = 0; j < out.length; j++) {
                const d = out[j] - mean;
                sum += d * d;
              }
              const rms = Math.sqrt(sum / out.length);
              this.port.postMessage({ samples: out, rms }, [out.buffer]);
              this.offset = 0;
            }
          }
          return true;
        }
      }
      registerProcessor('friday-mic-worklet', FridayMicProcessor);
    `;
    const blobUrl = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
    try {
      await audioCtx.audioWorklet.addModule(blobUrl);
      loadedMicWorklets?.add(audioCtx);
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  }
  return new AudioWorkletNode(audioCtx, 'friday-mic-worklet', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
}

function stopLiveVoiceCall() {
  liveCallMode = false;
  liveBargeSuppressUntil = 0;
  flushLiveTurn('user');
  flushLiveTurn('assistant');
  if (liveMicWorklet) { try { liveMicWorklet.port.onmessage = null; liveMicWorklet.disconnect(); } catch {} liveMicWorklet = null; }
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
          return fetch(apiUrl('/api/friday/transcribe'), {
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
  if (isWorkerVoiceTurnMode()) return false;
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
  lastLiveWsError = '';
  liveUserBuf = '';
  liveBotBuf = '';

  let token = await window.DIARY75.getIdToken(!allowTokenRetry).catch(() => '');
  if (!token && allowTokenRetry) {
    token = await window.DIARY75.getIdToken(true).catch(() => '');
  }
  if (!token) {
    stopLiveVoiceCall();
    lastCallMicError = 'Sign-in session paused — tap Sign in again or type below';
    return false;
  }
  if (isBackendOriginMissing()) {
    stopLiveVoiceCall();
    lastLiveWsError = 'Backend origin not configured — set your Cloudflare Worker HTTPS URL in Settings.';
    lastCallMicError = lastLiveWsError;
    return false;
  }
  const wsUrl = wsEndpoint(`/ws/friday-live?token=${encodeURIComponent(token)}`);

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
            new Promise(r => setTimeout(() => r([]), 600))
          ])) || [];
        }
      } catch {}
      if (!callModeActive || ws.readyState !== 1) return;
      const vpInit = readVoicePrefs();
      ws.send(JSON.stringify({
        type: 'init',
        today: tKey,
        decisionMode: readDecisionMode(),
        voice: vpInit.voice,
        lockToneStyle: vpInit.lockToneStyle,
        planner,
        memory: readMemory(),
        mindState: readConsciousMind(),
        selfModel: selfModelApi()?.summarizeSelfModelForPrompt?.(evaluateSelfModelNow(false)?.model) || '',
        liveAwareness: captureLiveAwareness(),
        behaviorProfile: summarizeBehaviorForPrompt(),
        openLoops: getOpenLoops(),
        relevantPastContext: findRelevantPastContext('live voice call', getActiveThreadId()),
        calendarContext
      }));
    };

    ws.onmessage = async (ev) => {
      if (!callModeActive) return;
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.type === 'ready') {
        readyReceived = true;
        clearTimeout(timeout);
        logTelemetryEvent({ type: 'ws_lifecycle', outcome: 'connected' });
        try {
          if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => {});
          liveMicSource = sharedAudioCtx.createMediaStreamSource(micStream);
          const muteGain = sharedAudioCtx.createGain();
          muteGain.gain.value = 0;
          let liveAmbientFloor = 0.014;
          let liveHotFrames = 0;
          let liveDucked = false;
          let liveInterruptedAt = 0;
          const handleMicFrame = (input, preRms = null) => {
            if (!liveCallMode || liveMicMuted || !liveWs || liveWs.readyState !== 1) return;
            const rms = Number.isFinite(preRms) ? preRms : computeDcCorrectedRmsFloat(input);
            const cfg = getVadThresholdParams();
            const now = Date.now();
            if (isFridaySpeaking && liveSpeakingStartedAt && now - liveSpeakingStartedAt >= cfg.graceMs && now - liveInterruptedAt > 450) {
              const liveThreshold = Math.max(cfg.minFloor, liveAmbientFloor * cfg.mult);
              const softThreshold = Math.max(cfg.minFloor * 0.78, liveAmbientFloor * cfg.softMult);
              const reqFrames = cfg.onsetFrames <= 2 ? 1 : 2;
              if (rms > liveThreshold) {
                liveHotFrames += 1;
                if (!liveDucked && activeTurnGain) {
                  liveDucked = true;
                  duckVoiceOutput(cfg.duckGain, 24);
                }
                if (liveHotFrames >= reqFrames) {
                  liveHotFrames = 0;
                  liveDucked = false;
                  liveInterruptedAt = now;
                  liveBargeSuppressUntil = now + 450;
                  clearLiveAudioQueue({ fadeMs: cfg.fadeMs });
                  flushLiveTurn('assistant');
                  try { liveWs.send(JSON.stringify({ type: 'interrupt' })); } catch {}
                  updateCallState('listening', 'Listening — interrupted cleanly');
                }
              } else if (rms > softThreshold) {
                if (!liveDucked && activeTurnGain) {
                  liveDucked = true;
                  duckVoiceOutput(cfg.duckGain, 24);
                }
              } else {
                liveAmbientFloor = liveAmbientFloor * 0.95 + Math.min(rms, liveThreshold * 0.55) * 0.05;
                liveHotFrames = Math.max(0, liveHotFrames - 1);
                if (liveDucked && liveHotFrames === 0) {
                  liveDucked = false;
                  restoreVoiceOutput(100);
                }
              }
            } else {
              liveHotFrames = 0;
              liveDucked = false;
              if (!isFridaySpeaking) {
                liveAmbientFloor = liveAmbientFloor * 0.92 + Math.min(rms, 0.04) * 0.08;
              }
            }
            if (liveWs.bufferedAmount > 512 * 1024) return;
            const pcmBytes = float32ToPcm16Resampled(input, sharedAudioCtx.sampleRate, 16000);
            liveWs.send(JSON.stringify({ type: 'audio', data: bytesToB64(pcmBytes) }));
          };
          let workletAttached = false;
          try {
            liveMicWorklet = await createLiveMicWorkletNode(sharedAudioCtx);
            if (liveMicWorklet && callModeActive && liveCallMode) {
              liveMicWorklet.port.onmessage = (wEv) => {
                if (wEv.data?.samples) handleMicFrame(wEv.data.samples, wEv.data.rms);
              };
              liveMicSource.connect(liveMicWorklet);
              liveMicWorklet.connect(muteGain);
              muteGain.connect(sharedAudioCtx.destination);
              workletAttached = true;
            }
          } catch {
            liveMicWorklet = null;
          }
          if (!workletAttached) {
            // 2048 samples (~42.6ms @ 48kHz) fallback when AudioWorklet is unsupported
            liveMicProcessor = sharedAudioCtx.createScriptProcessor(2048, 1, 1);
            liveMicProcessor.onaudioprocess = (audioEv) => handleMicFrame(audioEv.inputBuffer.getChannelData(0));
            liveMicSource.connect(liveMicProcessor);
            liveMicProcessor.connect(muteGain);
            muteGain.connect(sharedAudioCtx.destination);
          }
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
        if (callTextResponseTimer) { clearTimeout(callTextResponseTimer); callTextResponseTimer = null; }
        liveBargeSuppressUntil = 0;
        flushLiveTurn('user');
        liveBotBuf += (liveBotBuf ? ' ' : '') + msg.text.trim();
        updateCallCaptions('assistant', liveBotBuf);
      } else if (msg.type === 'audio' && msg.data) {
        if (callTextResponseTimer) { clearTimeout(callTextResponseTimer); callTextResponseTimer = null; }
        if (Date.now() < liveBargeSuppressUntil) return;
        enqueueLivePcmChunk(msg.data);
      } else if (msg.type === 'interrupted') {
        if (callTextResponseTimer) { clearTimeout(callTextResponseTimer); callTextResponseTimer = null; }
        liveBargeSuppressUntil = 0;
        clearLiveAudioQueue({ fadeMs: getVadThresholdParams().fadeMs });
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
        if (callTextResponseTimer) { clearTimeout(callTextResponseTimer); callTextResponseTimer = null; }
        const providerMsg = String(msg.error || 'Live voice provider unavailable.').slice(0, 140);
        if (!readyReceived) {
          lastLiveWsError = `Live voice provider failure: ${providerMsg}`;
          clearTimeout(timeout);
          stopLiveVoiceCall();
          finishInit(false);
        } else {
          updateCallState('idle', `Live voice provider failure: ${providerMsg}`);
        }
      } else if (msg.type === 'closed') {
        if (callTextResponseTimer) { clearTimeout(callTextResponseTimer); callTextResponseTimer = null; }
        if (!readyReceived) {
          if (!lastLiveWsError) lastLiveWsError = 'WebSocket connection failure: live voice session closed before ready.';
          clearTimeout(timeout);
          stopLiveVoiceCall();
          finishInit(false);
        }
      }
    };

    ws.onerror = () => {
      if (!readyReceived) {
        if (!lastLiveWsError) lastLiveWsError = 'WebSocket connection failure: could not reach /ws/friday-live.';
        clearTimeout(timeout);
        stopLiveVoiceCall();
        finishInit(false);
      }
    };
    ws.onclose = (ev) => {
      clearTimeout(timeout);
      if (!readyReceived) {
        const code = Number(ev?.code) || 0;
        logTelemetryEvent({ type: 'ws_lifecycle', outcome: 'fallback_to_http', closeCode: code, reason: code === 1008 ? 'auth_or_origin' : 'ws_closed' });
        if (!lastLiveWsError) {
          lastLiveWsError = code === 1008
            ? 'Authentication or origin rejected for live voice.'
            : `WebSocket connection failure${code ? ` (code ${code})` : ''}.`;
        }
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
  callTranscript.push({ id: makeMessageId(), role: role === 'user' ? 'user' : 'assistant', text: clean.slice(0, 4000), time: nowTime(), createdAt: Date.now() });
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
  if (callModeActive) return;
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
  const callLiveCtx = captureLiveAwareness();
  const callHr = new Date().getHours();
  const freshReward = callLiveCtx.lastUnlockedReward && callLiveCtx.lastUnlockedReward.minutesAgo <= 120
    ? callLiveCtx.lastUnlockedReward
    : null;
  const activeC75 = callLiveCtx.challenge75?.active ? callLiveCtx.challenge75 : null;
  const callOpenLine = callLiveCtx.focusTimer
    ? `Live on comms—looks like you've got ${callLiveCtx.focusTimer.remaining} left on your focus timer. Talk to me.`
    : freshReward
      ? `Live on comms — and well done on unlocking the ${freshReward.title} keepsake.${callLiveCtx.focusRewards?.nextTitle ? ` Next charm up is ${callLiveCtx.focusRewards.nextTitle}.` : ''} Talk to me.`
      : activeC75
        ? (activeC75.todayDone >= activeC75.todayTotal
          ? `Live on comms — you swept ${activeC75.modeName} Day ${activeC75.currentDay} today. Talk to me.`
          : `Live on comms — Day ${activeC75.currentDay} of ${activeC75.modeName} is sitting at ${activeC75.todayDone}/${activeC75.todayTotal}. Talk to me.`)
        : (callHr >= 0 && callHr <= 4
          ? "Still awake past midnight? Alright, comms are live—keep it sharp with me."
          : "Hey darling, comms are live — talk to me.");
  updateCallCaptions('assistant', callOpenLine);
  syncCallMuteUI();
  $f('fridayCallOrb')?.focus?.();
  playWakeChime();

  await builtInAiProbe;
  if (!callModeActive) return;
  if (isWorkerVoiceTurnMode()) {
    if (SR) {
      talkLoopActive = true;
      syncVoiceControlsUI();
      updateCallState('listening', 'Listening — speak naturally');
      startTalkTurn();
    } else {
      syncVoiceControlsUI();
      updateCallState('idle', 'Browser voice recognition unavailable — type below during this call');
      $f('fridayCallTextInput')?.focus?.();
    }
    return;
  }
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
    updateCallState('listening', lastLiveWsError ? `Listening (voice fallback) — ${lastLiveWsError}` : 'Listening — speak naturally');
    startTalkTurn();
  } else if (!isWorkerRouteUnsupported('transcribe') && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
    syncVoiceControlsUI();
    updateCallState('idle', lastLiveWsError ? `Tap orb to record — ${lastLiveWsError}` : 'Tap the orb to record a voice message');
  } else {
    syncVoiceControlsUI();
    updateCallState('idle', lastLiveWsError ? `${lastLiveWsError} — type below to talk` : 'Voice input unavailable here — type below to talk');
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
    if (savedTurns.length >= 3) {
      const epAdded = recordEpisodicSessionMemory(savedTurns, 'Voice call');
      const lastUser = [...savedTurns].reverse().find(m => m.role === 'user')?.text || '';
      applyMindUpdate({
        workingHypothesis: epAdded[0] ? epAdded[0].slice(0, 160) : (lastUser ? `Voice call focus: ${lastUser.slice(0, 120)}` : '')
      }, true);
    } else if (savedTurns.length >= 1) {
      applyMindUpdate(null, true);
    }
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
      wakeStatus.hidden = true;
      wakeStatus.textContent = '';
    } else {
      wakeStatus.hidden = true;
      wakeStatus.textContent = '';
    }
  }
  const liveOrbState = isFridaySpeaking
    ? 'speaking'
    : (isSending
      ? 'thinking'
      : ((talkLoopActive || liveCallMode || Boolean(callMediaRecorder)) ? 'listening' : 'idle'));
  if (typeof window.__setFridayOrbState === 'function') {
    window.__setFridayOrbState(liveOrbState);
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
  const vadSel = $f('fridayVadSensitivity');
  if (vadSel && vadSel.value !== prefs.vadSensitivity) vadSel.value = prefs.vadSensitivity;
  const studioSel = $f('fridayStudioVoiceSelect');
  if (studioSel && studioSel.value !== prefs.voice) studioSel.value = prefs.voice;
  const lockChk = $f('fridayLockVoiceTone');
  if (lockChk && lockChk.checked !== prefs.lockToneStyle) lockChk.checked = prefs.lockToneStyle;
  populateVoicePickers();
  const hint = $f('fridayVoiceConfigHint');
  if (hint) {
    const enLabel = prefs.browserVoiceName || 'Auto (locked on first speak)';
    const arLabel = prefs.arabicBrowserVoiceName || 'Auto (Arabic only)';
    hint.textContent = `Studio: ${prefs.voice} · Tone ${prefs.lockToneStyle ? 'locked' : 'follows mode'} · Fallback: ${enLabel} · Arabic: ${arLabel}`;
  }
  updateVoiceProviderStatus();
  syncVoiceSpeedUI();
}

function stopFridayVoice({ fadeMs = 32 } = {}) {
  stopBargeInMonitor();
  ttsSentenceQueueId += 1;
  livePlayNextTime = 0;
  if (activeSpeakAbort) { try { activeSpeakAbort.abort(); } catch {} activeSpeakAbort = null; }
  const oldSrc = activeAudioSource;
  activeAudioSource = null;
  clearLiveAudioQueue({ fadeMs });
  if (oldSrc) {
    try {
      oldSrc.onended = null;
      const stopDelay = fadeMs > 0 && sharedAudioCtx ? sharedAudioCtx.currentTime + Math.min(0.08, fadeMs / 1000) + 0.005 : 0;
      if (stopDelay > 0) oldSrc.stop(stopDelay);
      else oldSrc.stop();
    } catch {}
  }
  if (fridayAudio) {
    try { fridayAudio.pause(); fridayAudio.currentTime = 0; } catch {}
  }
  try { window.speechSynthesis?.cancel?.(); } catch {}
  setSpeakingState(false);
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
let lastBargeInAt = 0;
let preSpeechRmsBuffer = [];

function getVadThresholdParams(sensitivity = readVoicePrefs().vadSensitivity) {
  if (sensitivity === 'sensitive') {
    return { pollMs: 25, mult: 2.15, minFloor: 0.024, softMult: 1.65, spikeFloor: 0.085, onsetFrames: 2, silenceMs: 420, graceMs: 180, duckGain: 0.25, fadeMs: 28 };
  }
  if (sensitivity === 'low') {
    return { pollMs: 25, mult: 3.6, minFloor: 0.050, softMult: 2.5, spikeFloor: 0.145, onsetFrames: 4, silenceMs: 620, graceMs: 260, duckGain: 0.35, fadeMs: 36 };
  }
  return { pollMs: 25, mult: 2.75, minFloor: 0.034, softMult: 2.05, spikeFloor: 0.11, onsetFrames: 3, silenceMs: 500, graceMs: 220, duckGain: 0.28, fadeMs: 32 }; // balanced: 75ms onset @ 25ms frame
}

function computeDcCorrectedRmsFromBytes(samples) {
  const n = samples.length || 1;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += samples[i];
  mean /= n;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = (samples[i] - mean) / 128;
    sum += v * v;
  }
  return Math.sqrt(sum / n);
}

function computeDcCorrectedRmsFloat(float32) {
  const n = float32.length || 1;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += float32[i];
  mean /= n;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = float32[i] - mean;
    sum += v * v;
  }
  return Math.sqrt(sum / n);
}

function stopBargeInMonitor() {
  bargeInActive = false;
  preSpeechRmsBuffer = [];
  if (bargeInTimer) { clearInterval(bargeInTimer); bargeInTimer = null; }
  if (bargeInStream) {
    try { bargeInStream.getTracks().forEach(t => t.stop()); } catch {}
    bargeInStream = null;
  }
}

function triggerInstantBargeIn({ fadeMs = getVadThresholdParams().fadeMs } = {}) {
  const now = Date.now();
  if (now - lastBargeInAt < 380) return;
  lastBargeInAt = now;
  activeTurnId += 1;
  if (activeChatAbort) {
    try { activeChatAbort.abort(); } catch {}
    activeChatAbort = null;
  }
  if (liveWs && liveWs.readyState === 1) {
    try { liveWs.send(JSON.stringify({ type: 'interrupt' })); } catch {}
  }
  stopFridayVoice({ fadeMs });
  syncVoiceControlsUI();
  if (callModeActive) updateCallState('listening', 'Listening — interrupted cleanly');
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) {
    talkLoopActive = true;
    syncVoiceControlsUI();
    startTalkTurn();
  } else if (callModeActive && !isWorkerRouteUnsupported('transcribe') && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
    startRecordedCallTurn();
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
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.22;
    src.connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const cfg = getVadThresholdParams();
    const startedAt = Date.now();
    // Adaptive short echo guard (180–260ms) so initial playback transient doesn't false-trigger
    const calibrateUntil = startedAt + cfg.graceMs;
    let ambientFloor = 0.016;
    let hotFrames = 0;
    let softDucked = false;
    let speechDetected = false;
    let lastVoiceAt = 0;
    preSpeechRmsBuffer = [];
    // Poll every 25ms: 2–4 frames = 50–100ms onset + soft ducking on first hot frame for clip-free barge-in
    bargeInTimer = setInterval(() => {
      if (!bargeInActive || !isFridaySpeaking) { stopBargeInMonitor(); return; }
      analyser.getByteTimeDomainData(samples);
      const rms = computeDcCorrectedRmsFromBytes(samples);
      preSpeechRmsBuffer.push(rms);
      if (preSpeechRmsBuffer.length > 10) preSpeechRmsBuffer.shift();
      const now = Date.now();
      if (now < calibrateUntil) {
        ambientFloor = ambientFloor * 0.72 + Math.min(rms, 0.05) * 0.28;
        return;
      }
      const threshold = Math.max(cfg.minFloor, ambientFloor * cfg.mult);
      const softThreshold = Math.max(cfg.minFloor * 0.76, ambientFloor * cfg.softMult);
      const spikeHit = rms >= cfg.spikeFloor;
      if (rms > threshold || spikeHit) {
        hotFrames += spikeHit ? 1.5 : 1;
        lastVoiceAt = now;
        if (!softDucked) {
          softDucked = true;
          duckVoiceOutput(cfg.duckGain, 24);
        }
        if (!speechDetected && hotFrames >= cfg.onsetFrames) {
          speechDetected = true;
          triggerInstantBargeIn({ fadeMs: cfg.fadeMs });
        }
      } else if (rms > softThreshold) {
        lastVoiceAt = now;
        if (!softDucked) {
          softDucked = true;
          duckVoiceOutput(cfg.duckGain, 24);
        }
      } else {
        ambientFloor = ambientFloor * 0.96 + Math.min(rms, threshold * 0.55) * 0.04;
        if (speechDetected && now - lastVoiceAt >= cfg.silenceMs) {
          speechDetected = false;
          hotFrames = 0;
        } else if (!speechDetected) {
          hotFrames = Math.max(0, hotFrames - 0.5);
          if (softDucked && hotFrames === 0 && now - lastVoiceAt > 130) {
            softDucked = false;
            restoreVoiceOutput(110);
          }
        }
      }
    }, cfg.pollMs);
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
    .replace(/https?:\/\/[^\s)]+/gi, '')
    .replace(/[*_`#>♡♥✿✧🎀🦢🐱🏎️🌷🌺🌸💻🌙💖🍒⭐☕🧸🦋🍓🩰💌🫧🎵🫶📞🎙️🔊🔈💬◉⊕⌁▦🧹]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 950);
}

function splitSpeechChunks(text, maxLen = 240) {
  const clean = String(text || '').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];
  const chunks = [];
  let rest = clean;
  while (rest.length > maxLen) {
    const slice = rest.slice(0, maxLen + 1);
    let cut = -1;
    const punct = slice.match(/^[\s\S]*[.!?؟](?=\s|$)/);
    if (punct && punct[0].length >= 40) {
      cut = punct[0].length;
    } else {
      const pause = slice.match(/^[\s\S]*[,;:—](?=\s)/);
      if (pause && pause[0].length >= 45) cut = pause[0].length;
      else cut = slice.lastIndexOf(' ');
    }
    if (cut < 30) cut = maxLen;
    const piece = rest.slice(0, cut).trim();
    if (piece) chunks.push(piece);
    rest = rest.slice(cut).trim();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

function resumeListeningAfterSpeech() {
  stopBargeInMonitor();
  setSpeakingState(false);
  syncVoiceControlsUI();
  if (!isSignedIn()) return;
  if (talkResumeTimer) {
    clearTimeout(talkResumeTimer);
    talkResumeTimer = null;
  }
  if (talkLoopActive && !liveCallMode) {
    talkResumeTimer = setTimeout(() => {
      talkResumeTimer = null;
      if (talkLoopActive && !isFridaySpeaking && !isSending && Date.now() - lastFridaySpeechEndedAt >= 600) {
        startTalkTurn();
      }
    }, 700);
  } else if (readVoicePrefs().wakeWordEnabled && wakeRuntimeArmed && !callModeActive) {
    talkResumeTimer = setTimeout(() => {
      talkResumeTimer = null;
      if (readVoicePrefs().wakeWordEnabled && wakeRuntimeArmed && !isFridaySpeaking && !talkLoopActive && !callModeActive) {
        startWakeRecognition();
      }
    }, 750);
  }
}

async function streamSpeakSegment(segmentText, signal, mode = readDecisionMode()) {
  const clean = cleanSpeechText(segmentText);
  if (!clean || signal?.aborted || !builtInAiReady || navigator.onLine === false || !window.DIARY75?.getIdToken) return false;
  if (serverVoiceStatus.elevenLabsConfigured) return false;
  unlockAudioPlayer();
  if (!sharedAudioCtx) return false;
  if (sharedAudioCtx.state === 'suspended') {
    try { await sharedAudioCtx.resume(); } catch {}
  }

  const segController = new AbortController();
  const onCallerAbort = () => segController.abort(signal?.reason);
  if (signal) {
    if (signal.aborted) return false;
    signal.addEventListener('abort', onCallerAbort, { once: true });
  }
  let segTimer = null;
  const armStallTimer = (ms) => {
    if (segTimer) clearTimeout(segTimer);
    segTimer = setTimeout(() => segController.abort(new Error('tts_segment_timeout')), ms);
  };
  armStallTimer(11000);
  try {
    const doStreamReq = async (forceRefresh) => {
      const token = await window.DIARY75.getIdToken(forceRefresh);
      const vp = readVoicePrefs();
      return fetch(apiUrl('/api/friday/speak-stream'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ text: clean, decisionMode: mode, voice: vp.voice, lockToneStyle: vp.lockToneStyle }),
        signal: segController.signal
      });
    };
    let resp = await doStreamReq(false);
    if (resp.status === 401) resp = await doStreamReq(true);
    const provHeader = resp.headers?.get?.('X-Friday-TTS-Provider') || '';
    const fbHeader = resp.headers?.get?.('X-Friday-TTS-Fallback') || '';
    if (resp.status === 204 && provHeader === 'elevenlabs') {
      serverVoiceStatus.elevenLabsConfigured = true;
      updateVoiceProviderStatus('elevenlabs', '');
      return false;
    }
    if (!resp.ok || !resp.body) {
      if (resp.status === 429) workerTtsRateLimitUntil = Date.now() + 3 * 60 * 1000;
      return false;
    }
    if (provHeader) updateVoiceProviderStatus(provHeader, fbHeader);
    armStallTimer(10000);

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    let gotAudio = false;
    while (true) {
      if (segController.signal.aborted) { try { await reader.cancel(); } catch {} break; }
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
            browserFallbackToastShown = false;
            armStallTimer(12000);
            enqueueLivePcmChunk(parsed.data);
          } else if (parsed?.error && !gotAudio) {
            return false;
          }
        } catch {}
      }
    }
    return gotAudio;
  } finally {
    if (segTimer) clearTimeout(segTimer);
    if (signal) signal.removeEventListener('abort', onCallerAbort);
  }
}

function createSentenceTtsStreamer(onStreamFailed = null) {
  const qId = ++ttsSentenceQueueId;
  let spokenLength = 0;
  let started = false;
  let finished = false;
  let anyAudioPlayed = false;
  const queue = [];
  const failedTailSegments = [];
  let streamCutToFallback = false;
  let running = false;
  let wakeWaiter = null;
  let workerDecodeChain = Promise.resolve();
  const controller = new AbortController();

  const notifyQueue = () => {
    if (wakeWaiter) {
      const fn = wakeWaiter;
      wakeWaiter = null;
      fn();
    }
  };

  const waitForNext = () => new Promise((resolve) => {
    wakeWaiter = resolve;
  });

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

  const findNaturalSentenceEnd = (text) => {
    const minBreakLen = lastServerStatus?.workerMode ? 140 : 12;
    if (text.length < Math.max(14, minBreakLen)) return -1;
    const re = /[.!?؟؛]+(?:\s+|$)/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const endPos = m.index + m[0].length;
      const beforePunct = text.slice(0, m.index).trim();
      if (beforePunct.length < minBreakLen) continue;
      // Avoid breaking inside decimals or common abbreviations
      if (m[0].startsWith('.') && /\b(?:dr|mr|mrs|ms|prof|st|vs|etc|e\.g|i\.e|\d)$/i.test(beforePunct)) continue;
      return endPos;
    }
    if (text.length >= 165) {
      const clauseRe = /(?:\n|[;:—]\s+|,\s+)/g;
      let lastCut = -1;
      let cm;
      while ((cm = clauseRe.exec(text)) !== null) {
        const endPos = cm.index + cm[0].length;
        if (endPos >= 70 && endPos <= 230) lastCut = endPos;
      }
      if (lastCut > 0) return lastCut;
      const spaceCut = text.lastIndexOf(' ', 220);
      if (spaceCut >= 90) return spaceCut + 1;
    }
    return -1;
  };

  const fetchAndScheduleWorkerWav = async (seg, signal) => {
    const clean = cleanSpeechText(seg);
    if (!clean || !sharedAudioCtx || signal?.aborted) return false;
    const segCtrl = new AbortController();
    const onOuterAbort = () => segCtrl.abort(signal?.reason);
    if (signal) signal.addEventListener('abort', onOuterAbort, { once: true });
    const segTimeout = setTimeout(() => segCtrl.abort(new Error('tts_segment_timeout')), 13000);
    try {
      const doReq = async (forceRefresh) => {
        const token = await window.DIARY75.getIdToken(forceRefresh);
        const vp = readVoicePrefs();
        return fetch(apiUrl('/api/friday/speak'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ text: clean.slice(0, 600), decisionMode: readDecisionMode(), voice: vp.voice, lockToneStyle: vp.lockToneStyle }),
          signal: segCtrl.signal
        });
      };
      let resp = await doReq(false);
      if (resp.status === 401) resp = await doReq(true);
      if (resp.status === 404 && lastServerStatus?.workerMode) {
        workerTtsUnsupportedUntil = Date.now() + 5 * 60 * 1000;
        return false;
      }
      if (resp.status === 429) {
        workerTtsRateLimitUntil = Date.now() + 3 * 60 * 1000;
        return false;
      }
      if (!resp.ok) return false;
      const data = await resp.json().catch(() => ({}));
      if (!data?.audioBase64 || signal?.aborted || ttsSentenceQueueId !== qId) return false;
      updateVoiceProviderStatus(data?.provider || 'gemini', data?.fallbackReason || '');
      if (sharedAudioCtx.state === 'suspended') await sharedAudioCtx.resume();
      const bytes = b64ToBytes(data.audioBase64);
      const scheduleTask = workerDecodeChain.then(async () => {
        if (signal?.aborted || ttsSentenceQueueId !== qId) return false;
        const decodedBuf = await sharedAudioCtx.decodeAudioData(bytes.buffer.slice(0));
        if (signal?.aborted || ttsSentenceQueueId !== qId) return false;
        const src = sharedAudioCtx.createBufferSource();
        src.buffer = decodedBuf;
        const rate = readVoicePrefs().playbackRate || 1.0;
        if (rate && rate !== 1.0) {
          try { src.playbackRate.setValueAtTime(rate, 0); } catch {}
        }
        src.connect(getActiveTurnGain() || sharedAudioCtx.destination);
        const effectiveDur = decodedBuf.duration / (rate || 1.0);
        const startAt = Math.max(sharedAudioCtx.currentTime + 0.015, livePlayNextTime);
        livePlayNextTime = startAt + effectiveDur;
        livePlaySources.push(src);
        browserFallbackToastShown = false;
        src.onended = () => {
          livePlaySources = livePlaySources.filter(s => s !== src);
          if (!livePlaySources.length && ttsSentenceQueueId === qId && finished && !queue.length && !failedTailSegments.length) {
            setSpeakingState(false);
            liveSpeakingStartedAt = 0;
          }
        };
        if (signal?.aborted || ttsSentenceQueueId !== qId) {
          livePlaySources = livePlaySources.filter(s => s !== src);
          return false;
        }
        src.start(startAt);
        return true;
      }).catch(() => false);
      workerDecodeChain = scheduleTask.then(() => {});
      return await scheduleTask;
    } catch {
      return false;
    } finally {
      clearTimeout(segTimeout);
      if (signal) signal.removeEventListener('abort', onOuterAbort);
    }
  };

  const pump = async () => {
    if (running) return;
    running = true;
    try {
      while ((queue.length || !finished) && ttsSentenceQueueId === qId && !controller.signal.aborted) {
        if (!queue.length) {
          await waitForNext();
          continue;
        }
        const nextSeg = queue.shift();
        if (!nextSeg) continue;
        if (!started) {
          started = true;
          stopFridayVoice();
          ttsSentenceQueueId = qId;
          pauseAllSpeechCapture();
          setSpeakingState(true);
          syncVoiceControlsUI();
          if (talkLoopActive || callModeActive) startBargeInMonitor();
        }
        recordRecentFridaySpeech(nextSeg);
        if (streamCutToFallback || Date.now() < workerTtsRateLimitUntil) {
          streamCutToFallback = true;
          failedTailSegments.push(nextSeg);
          if (queue.length) failedTailSegments.push(...queue.splice(0));
          if (!anyAudioPlayed || finished) break;
          continue;
        }
        const useWorkerWav = Boolean(lastServerStatus?.workerMode && serverVoiceStatus.ttsProvider === 'gemini' && Date.now() >= workerTtsUnsupportedUntil);
        const ok = useWorkerWav
          ? await fetchAndScheduleWorkerWav(nextSeg, controller.signal)
          : await streamSpeakSegment(nextSeg, controller.signal).catch(() => false);
        if (ok) {
          anyAudioPlayed = true;
        } else {
          failedTailSegments.push(nextSeg);
          if (Date.now() < workerTtsRateLimitUntil) {
            streamCutToFallback = true;
            if (queue.length) failedTailSegments.push(...queue.splice(0));
            if (!anyAudioPlayed || finished) break;
          }
        }
      }
      if (started && ttsSentenceQueueId === qId && !controller.signal.aborted) {
        if (anyAudioPlayed) {
          await waitUntilAudioIdle();
          if (ttsSentenceQueueId === qId && !controller.signal.aborted) {
            const remainingText = cleanSpeechText(failedTailSegments.join(' '));
            if (remainingText) {
              speakBrowserFallback(remainingText, () => {
                if (ttsSentenceQueueId === qId) resumeListeningAfterSpeech();
              }, Date.now() < workerTtsRateLimitUntil ? 'rate_limit' : 'voice_failure');
            } else if (isFridaySpeaking) {
              resumeListeningAfterSpeech();
            }
          }
        } else if (typeof onStreamFailed === 'function') {
          onStreamFailed();
        } else if (ttsSentenceQueueId === qId) {
          resumeListeningAfterSpeech();
        }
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
      const cutAt = findNaturalSentenceEnd(unseen);
      if (cutAt > 0) {
        const sentence = unseen.slice(0, cutAt).trim();
        spokenLength += cutAt;
        if (sentence) {
          if (streamCutToFallback) failedTailSegments.push(sentence);
          else queue.push(sentence);
          notifyQueue();
          pump();
        }
      }
    },
    finish(fullReply) {
      if (ttsSentenceQueueId !== qId || controller.signal.aborted) { finished = true; notifyQueue(); return false; }
      const clean = cleanSpeechText(fullReply);
      const tail = clean.slice(spokenLength).trim();
      spokenLength = clean.length;
      if (tail) {
        if (streamCutToFallback) failedTailSegments.push(tail);
        else queue.push(tail);
      }
      finished = true;
      notifyQueue();
      if (queue.length || failedTailSegments.length || started) {
        pump();
        return true;
      }
      return false;
    },
    abort() {
      finished = true;
      queue.length = 0;
      failedTailSegments.length = 0;
      if (ttsSentenceQueueId === qId) ttsSentenceQueueId += 1;
      notifyQueue();
      try { controller.abort(); } catch {}
    }
  };
}

async function speakFridayReply(text, forceSpeak = false, triggerBtn = null, skipStream = false) {
  if (!isSignedIn()) return;
  if (!forceSpeak && !isSpeakEnabled() && !talkLoopActive) return;
  const clean = cleanSpeechText(text);
  if (!clean) { resumeListeningAfterSpeech(); return; }

  stopFridayVoice();
  pauseAllSpeechCapture();
  recordRecentFridaySpeech(clean);
  const qId = ++ttsSentenceQueueId;
  setSpeakingState(true);
  syncVoiceControlsUI();
  if (talkLoopActive || callModeActive) startBargeInMonitor();

  const origLabel = triggerBtn?.textContent;
  if (triggerBtn) { triggerBtn.disabled = true; triggerBtn.textContent = '🔊…'; }

  const finish = () => {
    if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = origLabel || '▶ Listen'; }
    if (ttsSentenceQueueId === qId) resumeListeningAfterSpeech();
  };

  let fallbackReason = 'voice_service_unavailable';
  await ensureBuiltInAiReady();
  const workerTtsCoolingDown = Boolean(lastServerStatus?.workerMode && Date.now() < workerTtsUnsupportedUntil);
  const workerTtsRateLimited = Date.now() < workerTtsRateLimitUntil;
  const workerBrowserVoice = Boolean(
    lastServerStatus?.workerMode &&
    (serverVoiceStatus.ttsProvider === 'browser' || workerTtsCoolingDown) &&
    !serverVoiceStatus.elevenLabsConfigured
  );
  if (workerTtsRateLimited) {
    fallbackReason = 'rate_limit';
  } else if (workerBrowserVoice) {
    fallbackReason = workerTtsCoolingDown ? 'worker_tts_redeploy_needed' : 'worker_browser_voice';
  } else if ((builtInAiReady || serverVoiceStatus.elevenLabsConfigured) && navigator.onLine !== false && window.DIARY75?.getIdToken) {
    let timedOut = false;
    let speakTimer = null;
    const mySpeakAbort = new AbortController();
    activeSpeakAbort = mySpeakAbort;
    try {
      // Prefer real-time chunked streaming PCM TTS on full Node server mode (Worker uses chunked unary /api/friday/speak WAV)
      if (!skipStream && !serverVoiceStatus.elevenLabsConfigured && !lastServerStatus?.workerMode) {
        const segs = splitSpeechChunks(clean, 240);
        let streamedAny = false;
        const streamFailedTail = [];
        for (let idx = 0; idx < segs.length; idx++) {
          const seg = segs[idx];
          if (mySpeakAbort.signal.aborted || ttsSentenceQueueId !== qId || !isFridaySpeaking) break;
          const ok = streamFailedTail.length ? false : await streamSpeakSegment(seg, mySpeakAbort.signal).catch(() => false);
          if (ok) {
            streamedAny = true;
            consecutiveTtsFailures = 0;
          } else if (!streamedAny) {
            break;
          } else {
            streamFailedTail.push(seg);
          }
        }
        if (mySpeakAbort.signal.aborted) throw mySpeakAbort.signal.reason || Object.assign(new Error('Aborted'), { name: 'AbortError' });
        if (streamedAny && ttsSentenceQueueId === qId && isFridaySpeaking) {
          browserFallbackToastShown = false;
          const waitQueue = () => {
            if (ttsSentenceQueueId !== qId || !isFridaySpeaking || !livePlaySources.length) {
              const tailText = cleanSpeechText(streamFailedTail.join(' '));
              if (tailText && ttsSentenceQueueId === qId) {
                speakBrowserFallback(tailText, finish, 'voice_failure');
              } else {
                finish();
              }
              return;
            }
            setTimeout(waitQueue, 90);
          };
          waitQueue();
          return;
        }
      }

      // Chunk long replies into ~240-char segments when synthesizing unary WAV so audio begins fast without timing out on huge blocks
      const unarySegments = (clean.length > 260 && sharedAudioCtx) ? splitSpeechChunks(clean, 240) : [clean];
      if (unarySegments.length > 1 && sharedAudioCtx) {
        let playedAnyWav = false;
        const wavFailedTail = [];
        for (const seg of unarySegments) {
          if (mySpeakAbort.signal.aborted || ttsSentenceQueueId !== qId || !isFridaySpeaking) break;
          if (wavFailedTail.length) { wavFailedTail.push(seg); continue; }
          const segAbort = new AbortController();
          const onOuter = () => segAbort.abort(mySpeakAbort.signal.reason);
          mySpeakAbort.signal.addEventListener('abort', onOuter, { once: true });
          const segTimer = setTimeout(() => segAbort.abort(new Error('tts_timeout')), 13000);
          let segOk = false;
          try {
            const doSegFetch = async (forceRefresh) => {
              const token = await window.DIARY75.getIdToken(forceRefresh);
              const vp = readVoicePrefs();
              return fetch(apiUrl('/api/friday/speak'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ text: seg, decisionMode: readDecisionMode(), voice: vp.voice, lockToneStyle: vp.lockToneStyle }),
                signal: segAbort.signal,
              });
            };
            let sResp = await doSegFetch(false);
            if (sResp.status === 401) sResp = await doSegFetch(true);
            if (sResp.ok) {
              const sData = await sResp.json();
              updateVoiceProviderStatus(sData?.provider || 'gemini', sData?.fallbackReason || '');
              if (sData?.audioBase64) {
                if (sharedAudioCtx.state === 'suspended') await sharedAudioCtx.resume();
                const bytes = b64ToBytes(sData.audioBase64);
                const decodedBuf = await sharedAudioCtx.decodeAudioData(bytes.buffer.slice(0));
                if (ttsSentenceQueueId === qId && isFridaySpeaking) {
                  const src = sharedAudioCtx.createBufferSource();
                  src.buffer = decodedBuf;
                  const rate = readVoicePrefs().playbackRate || 1.0;
                  if (rate && rate !== 1.0) { try { src.playbackRate.setValueAtTime(rate, 0); } catch {} }
                  src.connect(getActiveTurnGain() || sharedAudioCtx.destination);
                  const effDur = decodedBuf.duration / (rate || 1.0);
                  const startAt = Math.max(sharedAudioCtx.currentTime + 0.015, livePlayNextTime);
                  livePlayNextTime = startAt + effDur;
                  livePlaySources.push(src);
                  src.onended = () => { livePlaySources = livePlaySources.filter(s => s !== src); };
                  src.start(startAt);
                  segOk = true;
                  playedAnyWav = true;
                  consecutiveTtsFailures = 0;
                  browserFallbackToastShown = false;
                }
              }
            } else if (sResp.status === 429) {
              workerTtsRateLimitUntil = Date.now() + 35 * 1000;
              fallbackReason = 'rate_limit';
            } else {
              const errBody = await sResp.json().catch(() => ({}));
              fallbackReason = errBody?.errorCode || `tts_http_${sResp.status}`;
            }
          } catch {
            segOk = false;
            if (fallbackReason !== 'rate_limit') fallbackReason = 'tts_timeout';
          } finally {
            clearTimeout(segTimer);
            mySpeakAbort.signal.removeEventListener('abort', onOuter);
          }
          if (!segOk) {
            if (!playedAnyWav) {
              if (!fallbackReason || fallbackReason === 'voice_service_unavailable') fallbackReason = 'tts_timeout';
              break;
            }
            wavFailedTail.push(seg);
          }
        }
        if (playedAnyWav && ttsSentenceQueueId === qId && isFridaySpeaking) {
          const waitWavQueue = () => {
            if (ttsSentenceQueueId !== qId || !isFridaySpeaking || !livePlaySources.length) {
              const tailText = cleanSpeechText(wavFailedTail.join(' '));
              if (tailText && ttsSentenceQueueId === qId) {
                speakBrowserFallback(tailText, finish, 'voice_failure');
              } else {
                finish();
              }
              return;
            }
            setTimeout(waitWavQueue, 90);
          };
          waitWavQueue();
          return;
        }
        // Do not double-send the entire full-length block right after segment 0 failed with 429/timeout.
        if (!playedAnyWav) {
          if (mySpeakAbort.signal.aborted || ttsSentenceQueueId !== qId || !isFridaySpeaking) {
            if (activeSpeakAbort === mySpeakAbort) activeSpeakAbort = null;
            return;
          }
          if (fallbackReason === 'tts_timeout' || fallbackReason === 'voice_failure' || fallbackReason === 'server_unavailable') {
            consecutiveTtsFailures += 1;
            if (consecutiveTtsFailures >= 2 && Date.now() - lastAutoVoiceHealAt > 120_000) {
              lastAutoVoiceHealAt = Date.now();
              runFridaySelfRepair({ silent: true, scope: 'voice' }).catch(() => {});
            }
          }
          if (activeSpeakAbort === mySpeakAbort) activeSpeakAbort = null;
          speakBrowserFallback(clean, finish, fallbackReason);
          return;
        }
      }

      speakTimer = setTimeout(() => {
        timedOut = true;
        try { mySpeakAbort.abort(new Error('tts_timeout')); } catch {}
      }, 24000);
      const doFetch = async (forceRefresh) => {
        const token = await window.DIARY75.getIdToken(forceRefresh);
        const vp = readVoicePrefs();
        return fetch(apiUrl('/api/friday/speak'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ text: clean, decisionMode: readDecisionMode(), voice: vp.voice, lockToneStyle: vp.lockToneStyle }),
          signal: mySpeakAbort.signal
        });
      };
      let resp = await doFetch(false);
      if (resp.status === 401) resp = await doFetch(true);
      const provHeader = resp.headers?.get?.('X-Friday-TTS-Provider') || '';
      const fbHeader = resp.headers?.get?.('X-Friday-TTS-Fallback') || '';
      if (resp.ok) {
        const data = await resp.json();
        const usedProvider = data?.provider || provHeader || 'gemini';
        const usedFallback = data?.fallbackReason || fbHeader || '';
        updateVoiceProviderStatus(usedProvider, usedFallback);
        if (data?.audioBase64) {
          consecutiveTtsFailures = 0;
          browserFallbackToastShown = false;
          if (sharedAudioCtx) {
            try {
              if (sharedAudioCtx.state === 'suspended') await sharedAudioCtx.resume();
              const bytes = b64ToBytes(data.audioBase64);
              const decodedBuf = await sharedAudioCtx.decodeAudioData(bytes.buffer.slice(0));
              if (!isFridaySpeaking || ttsSentenceQueueId !== qId) return;
              const src = sharedAudioCtx.createBufferSource();
              src.buffer = decodedBuf;
              const rate = readVoicePrefs().playbackRate || 1.0;
              if (rate && rate !== 1.0) {
                try { src.playbackRate.setValueAtTime(rate, 0); } catch {}
              }
              src.connect(getActiveTurnGain() || sharedAudioCtx.destination);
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
            const rate = readVoicePrefs().playbackRate || 1.0;
            if (rate) { try { fridayAudio.playbackRate = rate; } catch {} }
            fridayAudio.onended = finish;
            fridayAudio.onerror = () => speakBrowserFallback(clean, finish, 'audio_playback_failed');
            await fridayAudio.play();
            return;
          }
        }
      } else {
        const errBody = await resp.json().catch(() => ({}));
        if (lastServerStatus?.workerMode && resp.status === 404) {
          workerTtsUnsupportedUntil = Date.now() + 5 * 60 * 1000;
          fallbackReason = 'worker_tts_redeploy_needed';
        } else if (resp.status === 429 || errBody?.errorCode === 'rate_limit') {
          workerTtsRateLimitUntil = Date.now() + 35 * 1000;
          fallbackReason = 'rate_limit';
        } else {
          fallbackReason = errBody?.errorCode || `tts_http_${resp.status}`;
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError' && !timedOut) {
        stopBargeInMonitor();
        if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = origLabel || '▶ Listen'; }
        setSpeakingState(false);
        syncVoiceControlsUI();
        return;
      }
      fallbackReason = timedOut ? 'tts_timeout' : 'voice_failure';
    } finally {
      if (speakTimer) clearTimeout(speakTimer);
      if (activeSpeakAbort === mySpeakAbort) activeSpeakAbort = null;
    }
    if (fallbackReason === 'tts_timeout' || fallbackReason === 'voice_failure' || fallbackReason === 'server_unavailable') {
      consecutiveTtsFailures += 1;
      if (consecutiveTtsFailures >= 2 && Date.now() - lastAutoVoiceHealAt > 120_000) {
        lastAutoVoiceHealAt = Date.now();
        runFridaySelfRepair({ silent: true, scope: 'voice' }).catch(() => {});
      }
    }
  } else if (navigator.onLine === false) {
    fallbackReason = 'no_internet';
  }
  speakBrowserFallback(clean, finish, fallbackReason);
}

const INTRO_STUDIO_CLIP_KEYS = {
  act1: 'friday_intro_studio_clip_v1',
  act3: 'friday_intro_studio_clip_act3_v1'
};
let introPreviewAudio = null;
let introPreviewSource = null;
let introAnalyzerRaf = 0;
let introClipEndedCb = null;

function notifyIntroClipEnded() {
  const cb = introClipEndedCb;
  introClipEndedCb = null;
  try { cb?.(); } catch {}
}

function isIntroClipPlaying() {
  if (introPreviewSource) return true;
  if (introPreviewAudio && !introPreviewAudio.paused && !introPreviewAudio.ended) return true;
  return false;
}

function stopIntroStudioClip() {
  if (introAnalyzerRaf) { cancelAnimationFrame(introAnalyzerRaf); introAnalyzerRaf = 0; }
  if (introPreviewSource) {
    try { introPreviewSource.onended = null; introPreviewSource.stop(); introPreviewSource.disconnect(); } catch {}
    introPreviewSource = null;
  }
  if (introPreviewAudio) {
    try { introPreviewAudio.pause(); introPreviewAudio.currentTime = 0; } catch {}
    introPreviewAudio = null;
  }
  introClipEndedCb = null;
  try { window.__setCinemaVoiceBands?.(null); } catch {}
  setSpeakingState(false);
}

function startIntroLiveVisualizer(analyser) {
  if (introAnalyzerRaf) cancelAnimationFrame(introAnalyzerRaf);
  const bins = new Uint8Array(analyser.frequencyBinCount);
  const barOrder = [6, 4, 2, 1, 0, 1, 2, 4, 6];
  const tick = () => {
    if (!introPreviewSource) {
      introAnalyzerRaf = 0;
      try { window.__setCinemaVoiceBands?.(null); } catch {}
      return;
    }
    analyser.getByteFrequencyData(bins);
    const bands = barOrder.map((idx, i) => {
      const a = bins[Math.min(bins.length - 1, idx + 1)] || 0;
      const b = bins[Math.min(bins.length - 1, idx + 3)] || 0;
      const norm = Math.min(1, ((a * 0.65 + b * 0.35) / 215) * (i === 4 ? 1.12 : 0.95));
      return Number(norm.toFixed(3));
    });
    try { window.__setCinemaVoiceBands?.(bands); } catch {}
    introAnalyzerRaf = requestAnimationFrame(tick);
  };
  introAnalyzerRaf = requestAnimationFrame(tick);
}

async function playIntroClipBase64(audioBase64, mimeType, onEnded = null) {
  if (!audioBase64) return false;
  stopIntroStudioClip();
  introClipEndedCb = typeof onEnded === 'function' ? onEnded : null;
  const rate = readVoicePrefs().playbackRate || 1.0;

  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      if (!sharedAudioCtx) sharedAudioCtx = new AC();
      if (sharedAudioCtx.state === 'suspended') {
        try { await Promise.race([sharedAudioCtx.resume(), new Promise(r => setTimeout(r, 45))]); } catch {}
      }
      if (sharedAudioCtx.state === 'running') {
        const bytes = b64ToBytes(audioBase64);
        const decoded = await sharedAudioCtx.decodeAudioData(bytes.buffer.slice(0));
        const src = sharedAudioCtx.createBufferSource();
        const analyser = sharedAudioCtx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.72;
        src.buffer = decoded;
        if (rate && rate !== 1.0) { try { src.playbackRate.setValueAtTime(rate, 0); } catch {} }
        src.connect(analyser);
        analyser.connect(sharedAudioCtx.destination);
        introPreviewSource = src;
        setSpeakingState(true);
        src.onended = () => {
          if (introPreviewSource === src) {
            introPreviewSource = null;
            if (introAnalyzerRaf) { cancelAnimationFrame(introAnalyzerRaf); introAnalyzerRaf = 0; }
            try { window.__setCinemaVoiceBands?.(null); } catch {}
            setSpeakingState(false);
            notifyIntroClipEnded();
          }
        };
        src.start(0);
        startIntroLiveVisualizer(analyser);
        return true;
      }
    }
  } catch {}

  if (typeof Audio === 'undefined') { introClipEndedCb = null; return false; }
  try {
    const a = new Audio(`data:${mimeType || 'audio/wav'};base64,${audioBase64}`);
    introPreviewAudio = a;
    if (rate && rate !== 1.0) { try { a.playbackRate = rate; } catch {} }
    setSpeakingState(true);
    a.onended = () => {
      if (introPreviewAudio === a) introPreviewAudio = null;
      try { window.__setCinemaVoiceBands?.(null); } catch {}
      setSpeakingState(false);
      notifyIntroClipEnded();
    };
    a.onerror = () => {
      if (introPreviewAudio === a) introPreviewAudio = null;
      try { window.__setCinemaVoiceBands?.(null); } catch {}
      setSpeakingState(false);
      notifyIntroClipEnded();
    };
    await a.play();
    return true;
  } catch {
    introClipEndedCb = null;
    setSpeakingState(false);
    return false;
  }
}

async function waitForIntroAuth(maxWaitMs = 1800) {
  if (isSignedIn()) return true;
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    await new Promise(r => setTimeout(r, 120));
    if (isSignedIn()) return true;
  }
  return isSignedIn();
}

async function speakIntroStudioClip(text, cacheSlot = 'act1', opts = {}) {
  const clean = cleanSpeechText(text);
  if (!clean) return { started: false, reason: 'empty' };
  const vp = readVoicePrefs();
  const st = window.DIARY75Storage;
  const key = INTRO_STUDIO_CLIP_KEYS[cacheSlot] || INTRO_STUDIO_CLIP_KEYS.act1;
  try {
    const cached = await st?.idbGet?.(key);
    if (cached?.audioBase64 && cached.text === clean && cached.voice === vp.voice) {
      if (opts?.prefetchOnly) return { started: false, cached: true, reason: 'cached' };
      const ok = await playIntroClipBase64(cached.audioBase64, cached.mimeType, opts?.onEnded);
      return { started: ok, reason: ok ? 'studio_cache' : 'autoplay_blocked' };
    }
  } catch {}
  if (navigator.onLine === false) return { started: false, reason: 'offline' };
  const signed = await waitForIntroAuth(1800);
  if (!signed || !window.DIARY75?.getIdToken) return { started: false, reason: 'unauthenticated' };
  try {
    const doFetch = async (forceRefresh) => {
      const token = await window.DIARY75.getIdToken(forceRefresh);
      return fetch(apiUrl('/api/friday/speak'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ text: clean, decisionMode: readDecisionMode(), voice: vp.voice, lockToneStyle: vp.lockToneStyle })
      });
    };
    let resp = await doFetch(false);
    if (resp.status === 401) resp = await doFetch(true);
    if (!resp.ok) return { started: false, reason: `http_${resp.status}` };
    const data = await resp.json().catch(() => null);
    if (!data?.audioBase64) return { started: false, reason: 'no_audio' };
    const clip = { text: clean, voice: vp.voice, mimeType: data.mimeType || 'audio/wav', audioBase64: data.audioBase64, savedAt: Date.now() };
    try { await st?.idbSet?.(key, clip); } catch {}
    if (opts?.prefetchOnly) return { started: false, cached: true, reason: 'prefetched' };
    const ok = await playIntroClipBase64(clip.audioBase64, clip.mimeType, opts?.onEnded);
    return { started: ok, reason: ok ? 'studio_live' : 'autoplay_blocked' };
  } catch {
    return { started: false, reason: 'fetch_failed' };
  }
}

function selectConsistentBrowserVoice(voices, speechLang, prefs) {
  const list = Array.isArray(voices) ? voices : [];
  const hasArabic = String(speechLang || '').startsWith('ar');
  const pinnedName = hasArabic ? prefs?.arabicBrowserVoiceName : prefs?.browserVoiceName;
  if (pinnedName) {
    const exact = list.find(v => v && String(v.name || '') === pinnedName);
    if (exact) return { voice: exact, autoPicked: false };
  }
  const malePattern = /\b(daniel|david|george|oliver|arthur|thomas|mark|james|alex|fred|paul|richard|ryan|guy|male|man)\b/i;
  const premiumFemalePattern = /\b(libby|sonia|serena|hazel|kate|emma|martha|amy|samantha|victoria|karen|moira|aria|fiona|catherine|susan|stephanie|charlotte|alice|clara|georgina|olivia|zoe|lucy|ruby|hoda|salma|laila|zeina|mageda|zira|natural|online|enhanced)\b/i;
  let bestVoice = null;
  let bestScore = -999;
  for (const v of list) {
    let score = 0;
    const name = String(v?.name || '').toLowerCase();
    const lang = String(v?.lang || '').toLowerCase();
    if (hasArabic) {
      if (lang.startsWith('ar')) score += 50;
      else score -= 80;
      if (premiumFemalePattern.test(name)) score += 30;
      if (malePattern.test(name)) score -= 120;
      if (v?.localService) score += 10;
    } else {
      if (/en[-_]gb/i.test(lang)) score += 80;
      else if (lang.startsWith('en')) score += 30;
      else score -= 50;
      if (premiumFemalePattern.test(name)) score += 40;
      if (malePattern.test(name)) score -= 200;
      if (/natural|enhanced|neural|online|premium/i.test(name)) score += 25;
      if (v?.localService) score += 10;
    }
    if (score > bestScore) {
      bestScore = score;
      bestVoice = v;
    }
  }
  return { voice: bestVoice, autoPicked: Boolean(bestVoice && !pinnedName) };
}

function speakBrowserFallback(cleanText, onDone, reason = 'studio_voice_unavailable') {
  pauseAllSpeechCapture();
  stopBargeInMonitor();
  recordRecentFridaySpeech(cleanText);
  updateVoiceProviderStatus('browser', reason);
  const now = Date.now();
  const shouldToast = reason !== 'worker_browser_voice' && (!browserFallbackToastShown || (reason !== browserFallbackLastReason && now - browserFallbackLastToastAt > 5 * 60 * 1000));
  if (shouldToast) {
    browserFallbackToastShown = true;
    browserFallbackLastToastAt = now;
    browserFallbackLastReason = reason;
    const friendly = reason === 'worker_tts_redeploy_needed'
      ? 'Worker redeploy needed'
      : reason === 'rate_limit'
        ? 'studio voice resting briefly'
        : reason === 'no_internet'
          ? 'offline'
          : reason;
    window.toast?.(`Voice fallback: using browser speech (${friendly}).`);
  }
  if (typeof window.speechSynthesis === 'undefined') { onDone?.(); return; }
  const startUtterance = (voices) => {
    const speechLang = window.DIARY75Storage?.detectSpeechLang ? window.DIARY75Storage.detectSpeechLang(cleanText) : ((String(cleanText || '').match(/[\u0600-\u06FF]/g) || []).length >= 4 && (String(cleanText || '').match(/[\u0600-\u06FF]/g) || []).length >= (String(cleanText || '').match(/[A-Za-z]/g) || []).length * 0.35 ? 'ar-EG' : 'en-GB');
    const hasArabic = speechLang.startsWith('ar');
    const prefs = readVoicePrefs();
    const picked = selectConsistentBrowserVoice(voices, speechLang, prefs);
    const bestVoice = picked.voice;
    // Pin the auto-chosen browser voice once loaded so subsequent sentences never jump voices
    if (picked.autoPicked && bestVoice?.name && isSignedIn()) {
      saveVoicePrefs(hasArabic ? { arabicBrowserVoiceName: bestVoice.name } : { browserVoiceName: bestVoice.name }, true);
    }

    setSpeakingState(true);

    const refinedText = String(cleanText || '')
      .replace(/[–—]/g, ', ')
      .replace(/\s+/g, ' ')
      .trim();

    const u = new SpeechSynthesisUtterance(refinedText);
    if (bestVoice) u.voice = bestVoice;
    u.lang = bestVoice?.lang || (hasArabic ? 'ar-EG' : 'en-GB');

    const rate = Number.isFinite(Number(prefs.playbackRate)) ? Number(prefs.playbackRate) : 1.0;
    u.rate = Math.max(0.7, Math.min(1.6, 0.94 * rate));
    u.pitch = 1.02;

    let doneFired = false;
    let safetyTimer = null;
    const maxWaitMs = Math.max(5000, Math.min(32000, Math.round((refinedText.length * 90) / (u.rate || 1))));
    const cleanupFallback = () => {
      if (doneFired) return;
      doneFired = true;
      if (safetyTimer) { clearTimeout(safetyTimer); safetyTimer = null; }
      setSpeakingState(false);
      onDone?.();
    };
    u.onend = cleanupFallback;
    u.onerror = cleanupFallback;
    safetyTimer = setTimeout(cleanupFallback, maxWaitMs);
    window.speechSynthesis.speak(u);
  };
  try {
    const capturedQueueId = ttsSentenceQueueId;
    window.speechSynthesis.cancel();
    const voices = window.speechSynthesis.getVoices() || [];
    if (voices.length > 0 || typeof window.speechSynthesis.addEventListener !== 'function') {
      startUtterance(voices);
    } else {
      let launched = false;
      const launchOnce = () => {
        if (launched || ttsSentenceQueueId !== capturedQueueId) return;
        launched = true;
        try { window.speechSynthesis.removeEventListener?.('voiceschanged', launchOnce); } catch {}
        startUtterance(window.speechSynthesis.getVoices() || []);
      };
      window.speechSynthesis.addEventListener('voiceschanged', launchOnce, { once: true });
      setTimeout(launchOnce, 180);
    }
  } catch {
    setSpeakingState(false);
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
  if (isLikelyFridaySelfEcho(text)) {
    if (talkLoopActive && !isFridaySpeaking && !isSending) {
      if (talkResumeTimer) clearTimeout(talkResumeTimer);
      talkResumeTimer = setTimeout(() => {
        talkResumeTimer = null;
        if (talkLoopActive && !isFridaySpeaking && !isSending) startTalkTurn();
      }, 500);
    }
    return;
  }
  const norm = normalizeVoiceEchoText(text);
  const now = Date.now();
  if (norm && lastSubmittedVoicePrompt.norm === norm && now - lastSubmittedVoicePrompt.at < 3000) {
    return;
  }
  lastSubmittedVoicePrompt = { norm, at: now };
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
  if (talkResumeTimer) {
    clearTimeout(talkResumeTimer);
    talkResumeTimer = null;
  }
  if (!isSignedIn() || !talkLoopActive || isFridaySpeaking || isSending || liveCallMode) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    talkLoopActive = false;
    syncVoiceControlsUI();
    if (callModeActive && !isWorkerRouteUnsupported('transcribe') && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      startRecordedCallTurn();
      return;
    }
    if (callModeActive) {
      updateCallState('idle', 'Browser voice recognition unavailable — type below during this call');
      $f('fridayCallTextInput')?.focus?.();
    } else if (typeof window.toast === 'function') {
      window.toast('Speech recognition is not supported in this browser.');
    }
    return;
  }
  pauseWakeRecognition();
  if (talkRecognition) {
    try { talkRecognition.onresult = null; talkRecognition.onerror = null; talkRecognition.onend = null; talkRecognition.abort(); } catch {}
    talkRecognition = null;
  }
  const rec = new SR();
  talkRecognition = rec;
  const navLang = typeof navigator !== 'undefined' ? navigator.language : '';
  rec.lang = navLang && navLang.startsWith('ar') ? 'ar-EG' : (navLang && /^en/i.test(navLang) ? navLang : 'en-GB');
  rec.interimResults = true;
  rec.continuous = false;
  let captured = '';
  let sent = false;
  let fatalError = '';

  rec.onresult = ev => {
    startTalkTurn._retriedNet = false;
    if (talkRecognition !== rec || sent) return;
    if (isFridaySpeaking) {
      try { rec.onresult = null; rec.onend = null; rec.abort(); } catch {}
      talkRecognition = null;
      return;
    }
    let txt = '';
    for (let i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript + ' ';
    captured = txt.trim();
    if (isLikelyFridaySelfEcho(captured)) {
      captured = '';
      return;
    }
    const q = $f('fridayQuickPrompt'), f = $f('fridayPrompt');
    if (q) q.value = captured;
    if (f) f.value = captured;
    if (callModeActive) updateCallCaptions('user', captured);
    if (ev.results[ev.results.length - 1]?.isFinal && captured && !sent) {
      sent = true;
      try { rec.onresult = null; rec.stop(); } catch {}
      if (q) q.value = '';
      submitVoicePromptToFriday(captured);
    }
  };
  rec.onerror = ev => {
    if (talkRecognition === rec) talkRecognition = null;
    const code = ev?.error || '';
    if (code === 'not-allowed' || code === 'service-not-allowed') {
      fatalError = 'Allow microphone access to talk with FRIDAY.';
      talkLoopActive = false;
      syncVoiceControlsUI();
      if (callModeActive) updateCallState('idle', fatalError);
      else if (typeof window.toast === 'function') window.toast(fatalError);
    } else if (code === 'network' && !startTalkTurn._retriedNet && talkLoopActive) {
      startTalkTurn._retriedNet = true;
      fatalError = 'network_retry';
      setTimeout(() => {
        if (talkLoopActive && !isFridaySpeaking && !isSending) startTalkTurn();
      }, 650);
    } else if (code === 'audio-capture' || code === 'network' || code === 'not-supported') {
      startTalkTurn._retriedNet = false;
      talkLoopActive = false;
      syncVoiceControlsUI();
      if (callModeActive && !isWorkerRouteUnsupported('transcribe') && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
        updateCallState('idle', 'Recording audio mode — tap the orb to speak');
        startRecordedCallTurn();
        return;
      }
      fatalError = code === 'network'
        ? (isWorkerRouteUnsupported('transcribe') ? 'Browser speech recognition blocked — type below during this call' : 'Browser speech recognition blocked — tap ◉ next to Send to record instead')
        : 'Microphone was busy or unavailable';
      if (callModeActive) updateCallState('idle', fatalError);
      else if (typeof window.toast === 'function') window.toast(fatalError);
    }
  };
  rec.onend = () => {
    if (talkRecognition === rec) talkRecognition = null;
    if (!sent && captured && talkLoopActive && !isFridaySpeaking && !isLikelyFridaySelfEcho(captured)) {
      sent = true;
      const q = $f('fridayQuickPrompt');
      if (q) q.value = '';
      submitVoicePromptToFriday(captured);
      return;
    }
    if (!sent && !fatalError && talkLoopActive && !isFridaySpeaking && !isSending) {
      if (talkResumeTimer) clearTimeout(talkResumeTimer);
      talkResumeTimer = setTimeout(() => {
        talkResumeTimer = null;
        if (talkLoopActive && !isFridaySpeaking && !isSending) startTalkTurn();
      }, 520);
    } else if (!talkLoopActive && !callModeActive && readVoicePrefs().wakeWordEnabled && wakeRuntimeArmed && !isFridaySpeaking) {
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
    if (callModeActive && !isWorkerRouteUnsupported('transcribe') && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      startRecordedCallTurn();
    } else if (callModeActive) {
      updateCallState('idle', 'Browser voice recognition unavailable — type below during this call');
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

let wakeLastHitAt = 0;

function canKeepWakeInBackground() {
  try {
    const coarse = window.matchMedia?.('(pointer: coarse)')?.matches;
    const small = window.innerWidth < 768;
    const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    return !coarse && !small && !mobileUa;
  } catch {
    return false;
  }
}

function triggerWakeWordHit(hit) {
  const now = Date.now();
  if (now - wakeLastHitAt < 2500) return;
  wakeLastHitAt = now;
  if (document.hidden) {
    try { window.focus?.(); } catch {}
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        const n = new Notification('FRIDAY is awake', {
          body: hit?.remainder ? `Heard: "${hit.remainder.slice(0, 80)}"` : 'Tap to jump back into DIARY75.',
          icon: './icon-192.png',
          tag: 'friday-wake'
        });
        n.onclick = () => { try { window.focus?.(); n.close(); } catch {} };
      }
    } catch {}
  }
  playWakeChime();
  ensureFridayVisibleForVoice();
  if (hit.remainder && /\b(call me|open (?:a )?call|live call|voice call)\b/i.test(hit.remainder)) {
    openCallMode();
    return;
  }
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
  // Zero-cost free-tier protection: avoid continuous background audio-clip uploads to /api/friday/transcribe
  stopAudioClipWakeListener();
  wakeFallbackActive = false;
  wakeRuntimeArmed = false;
  saveVoicePrefs({ wakeWordEnabled: false }, false);
  if (typeof window.toast === 'function') {
    window.toast('Hands-free "Hey FRIDAY" wake listening requires browser SpeechRecognition in Chrome or Edge.');
  }
  syncVoiceControlsUI();
}

/* duplicate pauseWakeRecognition cleaned */

function startWakeRecognition() {
  if (!isSignedIn() || !readVoicePrefs().wakeWordEnabled || !wakeRuntimeArmed || isFridaySpeaking || talkLoopActive || callModeActive || (document.hidden && !canKeepWakeInBackground())) return;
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
      const alt = ev.results[i][0];
      const conf = typeof alt?.confidence === 'number' ? alt.confidence : 1;
      if (conf > 0 && conf < 0.35) continue;
      const seg = alt?.transcript || '';
      if (isLikelyFridaySelfEcho(seg)) continue;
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
    if (!triggered && !wakeFallbackActive && isSignedIn() && readVoicePrefs().wakeWordEnabled && wakeRuntimeArmed && !isFridaySpeaking && !talkLoopActive && !callModeActive && (!document.hidden || canKeepWakeInBackground())) {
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
    stopBargeInMonitor();
    if (!canKeepWakeInBackground()) pauseWakeRecognition();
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

$f('fridayVoiceSpeedBtn')?.addEventListener('click', () => {
  unlockAudioPlayer();
  const cur = readVoicePrefs().playbackRate || 1.0;
  const nextRate = cur === 1.0 ? 1.15 : (cur === 1.15 ? 1.25 : 1.0);
  saveVoicePrefs({ playbackRate: nextRate });
  if (typeof window.toast === 'function') window.toast(`FRIDAY voice speed: ${nextRate}x`);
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
      liveBargeSuppressUntil = Date.now() + 450;
      clearLiveAudioQueue({ fadeMs: 28 });
      flushLiveTurn('assistant');
      if (liveWs && liveWs.readyState === 1) {
        try { liveWs.send(JSON.stringify({ type: 'interrupt' })); } catch {}
      }
      updateCallState(liveMicMuted ? 'idle' : 'listening', liveMicMuted ? 'Mic muted · tap Mic on to speak' : 'Listening — interrupted cleanly');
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
    triggerInstantBargeIn({ fadeMs: 28 });
    return;
  }
  if (isSending) return;
  if (callMediaRecorder && callMediaRecorder.state === 'recording') {
    startRecordedCallTurn();
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR || lastCallMicError) {
    if (!isWorkerRouteUnsupported('transcribe') && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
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
$f('fridayCallTextForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  const inp = $f('fridayCallTextInput');
  const text = inp?.value?.trim();
  if (!text || !callModeActive) return;
  inp.value = '';
  unlockAudioPlayer();
  updateCallCaptions('user', text);
  const smApi = selfModelApi();
  const callHistory = readHistory();
  const diagIntent = smApi?.matchDiagnosticCommand?.(text, callHistory);
  if (diagIntent) {
    recordCallTurn('user', text);
    if (diagIntent === 'self_repair') {
      updateCallState('thinking', 'Running self-repair…');
      const rep = await runFridaySelfRepair({ silent: true, scope: 'all' });
      const repReply = smApi?.formatSelfRepairReply?.(rep, rep?.evalRes?.model) || 'Self-repair complete.';
      const tNow = nowTime();
      bubble('YOU', text, tNow);
      bubble('FRIDAY', repReply, tNow);
      callHistory.push({ role: 'user', text, time: tNow }, { role: 'assistant', text: repReply, time: tNow });
      saveHistory(callHistory);
      updateCallCaptions('assistant', repReply);
      recordCallTurn('assistant', repReply);
      speakFridayReply(repReply, true);
      return;
    }
    updateCallState('thinking', 'Running self-diagnostic…');
    if (navigator.onLine !== false && (!backendProbed || Date.now() - lastServerProbeAt > 60_000)) {
      await probeBuiltInAi().catch(() => {});
    }
    await queryMicAndSwState().catch(() => {});
    const snap = evaluateSelfModelNow(true);
    if (snap) {
      logTelemetryEvent({ type: 'diagnostic_run', detail: diagIntent });
      const diagReply = smApi.formatDiagnosticReply(diagIntent, snap.model, snap.investigations, snap.backlog, snap.lessons, callHistory);
      const tNow = nowTime();
      bubble('YOU', text, tNow);
      bubble('FRIDAY', diagReply, tNow);
      callHistory.push({ role: 'user', text, time: tNow }, { role: 'assistant', text: diagReply, time: tNow });
      saveHistory(callHistory);
      updateCallCaptions('assistant', diagReply);
      recordCallTurn('assistant', diagReply);
      speakFridayReply(diagReply, true);
      return;
    }
  }
  if (liveCallMode && liveWs && liveWs.readyState === 1) {
    recordCallTurn('user', text);
    liveUserBuf = '';
    updateCallState('thinking', 'Thinking…');
    if (callTextResponseTimer) { clearTimeout(callTextResponseTimer); callTextResponseTimer = null; }
    callTextResponseTimer = setTimeout(() => {
      callTextResponseTimer = null;
      if (!callModeActive || !liveCallMode) return;
      logTelemetryEvent({ type: 'ws_lifecycle', outcome: 'fallback_to_http', reason: 'live_text_timeout' });
      stopLiveVoiceCall();
      updateCallState('thinking', 'Live stream timed out — switching to standard reply…');
      submitVoicePromptToFriday(text);
    }, 12000);
    try {
      liveWs.send(JSON.stringify({ type: 'text', text }));
    } catch {
      if (callTextResponseTimer) { clearTimeout(callTextResponseTimer); callTextResponseTimer = null; }
      submitVoicePromptToFriday(text);
    }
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
    if (isWorkerRouteUnsupported('transcribe')) {
      window.toast?.('Voice dictation requires browser SpeechRecognition in Chrome or Edge on Cloudflare Worker free mode.');
      return;
    }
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
            return fetch(apiUrl('/api/friday/transcribe'), {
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

  const pauseDictation = () => {
    if (rec) {
      try { rec.onresult = null; rec.onerror = null; rec.onend = null; rec.abort(); } catch {}
      rec = null;
    }
    if (mediaRec && mediaRec.state === 'recording') {
      try { mediaRec.onstop = null; mediaRec.stop(); } catch {}
      mediaRec = null;
    }
    listening = false;
    btn.classList.remove('is-listening');
    btn.setAttribute('aria-pressed', 'false');
  };
  activeDictationPauseCbs.add(pauseDictation);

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
    rec.continuous = true;
    const base = inp.value ? inp.value.trim() + ' ' : '';
    listening = true;
    btn.classList.add('is-listening');
    btn.setAttribute('aria-pressed', 'true');
    rec.onresult = ev => {
      if (isFridaySpeaking) return;
      let transcript = '';
      for (let i = 0; i < ev.results.length; i++) transcript += ev.results[i][0].transcript;
      if (isLikelyFridaySelfEcho(transcript)) return;
      inp.value = base + transcript.trim();
      inp.dispatchEvent(new Event('input'));
    };
    rec.onerror = ev => {
      listening = false;
      rec = null;
      btn.classList.remove('is-listening');
      btn.setAttribute('aria-pressed', 'false');
      if (ev?.error === 'network' || ev?.error === 'not-supported' || ev?.error === 'service-not-allowed') {
        if (!isWorkerRouteUnsupported('transcribe')) startMediaDictation();
        else window.toast?.('Browser speech recognition was blocked or unavailable — type your message instead.');
      }
    };
    rec.onend = () => {
      listening = false;
      rec = null;
      btn.classList.remove('is-listening');
      btn.setAttribute('aria-pressed', 'false');
    };
    try { rec.start(); } catch {
      listening = false; rec = null; btn.classList.remove('is-listening');
      if (!isWorkerRouteUnsupported('transcribe')) startMediaDictation();
    }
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
  getActiveThreadId: () => getActiveThreadId(),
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
  getServerStatus: () => lastServerStatus,
  getTtsStatus: () => ({ ...serverVoiceStatus, activeProvider: lastTtsProvider || serverVoiceStatus.ttsProvider, fallbackReason: lastTtsFallback }),
  getMemoryLayers: () => {
    const engine = window.DIARY75FridayMemory;
    return engine?.parseRecords ? engine.parseRecords(readMemory(), readMemoryMeta()) : readMemory().map(fact => ({ fact, layer: 'LONG_TERM' }));
  },
  exportFridayContinuity: () => exportFridayContinuity(),
  mergeFridayContinuity: (remote) => mergeFridayContinuity(remote),
  recordStudyWeakSpot: (topic, subject, note) => recordStudyWeakSpot(topic, subject, note),
  readStudyWeakSpots: () => readStudyWeakSpots(),
  queueOfflineNote: (entry) => queueOfflineNote(entry),
  flushOfflineNoteQueue: () => flushOfflineNoteQueue(),
  optimizeHistoryForPrompt: (hist) => optimizeHistoryForPrompt(hist),
  getRepoIndex: () => readRepoIndex(),
  clearRepoIndex: () => clearRepoIndex(),
  indexGithubRepo: (slug) => indexGithubRepo(slug),
  getMoodSynthesis: () => window.DIARY75FridayToolkit?.synthesizeWeeklyMoodPatterns?.(window.DIARY75?.getData?.() || {}, localToday()) || null,
  renderMoodSynthesis: () => renderMoodSynthesisCard(),
  formatQuickNote: (text, kind) => window.DIARY75FridayToolkit?.formatDictationToMarkdownDraft?.(text, kind, localToday()) || null,
  refreshStorageHealth: () => renderStorageHealth(),
  getStorageHealth: () => window.DIARY75Storage?.getStorageHealth?.({ repoIndex: readRepoIndex(), archiveCount: readMemoryArchive().length }) || null,
  renderMind: () => renderFridayMind(),
  getMind: () => readConsciousMind(),
  setVoiceSpeed: (rate) => {
    const val = [1.0, 1.15, 1.25].includes(rate) ? rate : 1.0;
    return saveVoicePrefs({ playbackRate: val });
  },
  setSpeakingState: (speaking) => setSpeakingState(speaking),
  isSpeaking: () => isFridaySpeaking,
  setVadSensitivity: (level) => saveVoicePrefs({ vadSensitivity: normalizeVadSensitivity(level) }),
  setVoiceConfig: (patch) => saveVoicePrefs(patch || {}),
  testVoice: () => {
    stopFridayVoice();
    unlockFridayAudio();
    const vp = readVoicePrefs();
    speakFridayReply(`Hi, I'm Friday using my locked ${vp.voice} voice. Everything sounds steady and consistent now.`, true);
  },
  copyWakeLink: (mode = 'call') => {
    const url = `${location.origin}${location.pathname}?wake=${encodeURIComponent(mode === 'talk' ? 'talk' : 'call')}`;
    navigator.clipboard?.writeText(url).then(() => window.toast?.('Wake link copied! Pin it as a desktop or Home-screen shortcut.')).catch(() => {});
    return url;
  },
  unlockAudio: () => unlockAudioPlayer(),
  speakIntroClip: (text, slot = 'act1', onEnded = null) => speakIntroStudioClip(text || 'Hi Hana! Wiring the circuits right now.', slot, { onEnded }),
  prefetchIntroClip: (text, slot = 'act3') => speakIntroStudioClip(text, slot, { prefetchOnly: true }),
  isIntroClipPlaying: () => isIntroClipPlaying(),
  stopIntroClip: () => stopIntroStudioClip(),
  speakGreeting: (text) => {
    unlockAudioPlayer();
    return speakFridayReply(text || "I'm awake, darling. Tell me what we're sorting out.", true);
  },
  localReply: (msg, hist) => localFridayReply(msg, hist),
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
  askInline: async (text, callbacks = {}) => {
    const clean = String(text || '').trim();
    if (!clean) return { reply: '', actions: [] };
    if (!isSignedIn() || !window.DIARY75?.getIdToken) {
      callbacks.onStart?.();
      const localRes = localFridayReply(clean, readHistory());
      const out = {
        reply: localRes?.reply || "I'm ready whenever you sign in for full AI & cloud sync.",
        cleanReply: localRes?.reply || "I'm ready whenever you sign in for full AI & cloud sync.",
        actions: Array.isArray(localRes?.actions) ? localRes.actions : [],
        localOnly: true
      };
      callbacks.onFinal?.(out);
      return out;
    }
    const input = $f('fridayPrompt');
    const form = $f('fridayForm');
    if (!input || !form) return null;
    inlineObserver = callbacks || null;
    callbacks.onStart?.();
    input.value = clean;
    form.requestSubmit();
    return { pending: true };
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
  },
  runSelfRepair: (opts) => runFridaySelfRepair(opts),
  draftSelfPatch: (opts) => draftSelfPatch(opts),
  getPatchDrafts: () => readPatchDrafts(),
};

const promptEl = $f('fridayPrompt');
let inlineObserver = null;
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
          const maxW = 1280, scale = Math.min(1, maxW / Math.max(img.width, 1));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * scale);
          c.height = Math.round(img.height * scale);
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          let outMime = mime === 'image/png' && file.size <= 350 * 1024 ? 'image/png' : 'image/jpeg';
          let dataUrl = c.toDataURL(outMime, 0.82);
          let b64 = dataUrl.split(',')[1] || '';
          if (b64.length > 1_100_000) {
            outMime = 'image/jpeg';
            dataUrl = c.toDataURL(outMime, 0.68);
            b64 = dataUrl.split(',')[1] || '';
          }
          resolve({ name: file.name, mimeType: outMime, data: b64 });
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
      if (/\.ics$/i.test(f.name) && window.DIARY75FridayToolkit?.parseIcsEvents) {
        const rawIcs = await f.text();
        const events = window.DIARY75FridayToolkit.parseIcsEvents(rawIcs);
        const inp = $f('fridayPrompt');
        if (inp && !inp.value.trim() && events.length) {
          inp.value = window.DIARY75FridayToolkit.buildStudyDraftPrompt({ sourceName: f.name, events });
          inp.dispatchEvent(new Event('input'));
          window.toast?.(`Parsed ${events.length} event(s) from ${f.name} — hit Send to draft your study plan.`);
        }
      }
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

let repoIndexCache = null;
let sessionGithubToken = '';
function repoIndexStorageKey() {
  const uid = window.DIARY75?.getUid?.() || 'anon';
  return `diary75_friday_repo_index_v1_${uid}`;
}
function hydrateRepoIndexFromIdb() {
  const st = window.DIARY75Storage;
  const k = repoIndexStorageKey();
  if (!st?.idbGet) return;
  st.idbGet(k).then((val) => {
    if (val && Array.isArray(val.files)) {
      repoIndexCache = val;
      renderRepoStatus();
      return;
    }
    try {
      const legacy = JSON.parse(localStorage.getItem(k) || 'null');
      if (legacy && Array.isArray(legacy.files)) {
        repoIndexCache = legacy;
        st.idbSet(k, legacy).then((ok) => {
          if (ok) try { localStorage.removeItem(k); } catch {}
        });
        renderRepoStatus();
      }
    } catch {}
  });
}
function readRepoIndex() {
  if (repoIndexCache && Array.isArray(repoIndexCache.files)) return repoIndexCache;
  try {
    const raw = localStorage.getItem(repoIndexStorageKey());
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && Array.isArray(parsed.files)) {
      repoIndexCache = parsed;
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
function saveRepoIndex(idx) {
  repoIndexCache = idx && Array.isArray(idx.files) ? idx : null;
  const k = repoIndexStorageKey();
  const st = window.DIARY75Storage;
  if (st?.idbSet) {
    st.idbSet(k, repoIndexCache).then((ok) => {
      if (ok) {
        try { localStorage.removeItem(k); } catch {}
      } else if (repoIndexCache) {
        try { localStorage.setItem(k, JSON.stringify(repoIndexCache)); } catch {}
      }
      renderStorageHealth();
    });
  } else {
    try {
      if (!repoIndexCache) localStorage.removeItem(k);
      else localStorage.setItem(k, JSON.stringify(repoIndexCache));
    } catch {
      window.toast?.('Repo index is too large for browser storage — try a smaller subfolder.');
    }
  }
  return repoIndexCache;
}
function clearRepoIndex() {
  saveRepoIndex(null);
  renderRepoStatus();
}
function renderRepoStatus() {
  const el = $f('fridayRepoStatus');
  const clearBtn = $f('fridayRepoClearBtn');
  if (!el) return;
  const idx = readRepoIndex();
  if (!idx || !idx.files?.length) {
    el.textContent = 'No repo indexed yet. Index a local folder or GitHub repo for cross-file bug tracing.';
    if (clearBtn) clearBtn.hidden = true;
    return;
  }
  const depsCount = idx.files.reduce((s, f) => s + (Array.isArray(f.imports) ? f.imports.length : 0), 0);
  el.textContent = `${idx.name} · ${idx.fileCount} files · ${depsCount} import link(s) stored in IndexedDB.`;
  if (clearBtn) clearBtn.hidden = false;
}
function renderStorageHealth() {
  const el = $f('storageHealthText');
  const st = window.DIARY75Storage;
  if (!el || !st?.getStorageHealth) return;
  const h = st.getStorageHealth({ repoIndex: readRepoIndex(), archiveCount: readMemoryArchive().length });
  el.textContent = `Storage: ${h.label} · localStorage ${h.usedKb} KB (${h.quotaPct}% of 5 MB) · ${h.archiveCount} archived memories · ${h.repoFiles} indexed repo files (${h.repoKb} KB in IndexedDB).`;
}
async function indexLocalRepoFiles(fileList) {
  const tk = window.DIARY75FridayToolkit;
  if (!tk?.buildRepoIndex) return null;
  const arr = [...(fileList || [])];
  if (!arr.length) return null;
  const firstRel = String(arr[0].webkitRelativePath || arr[0].name || 'Local project');
  const rootName = firstRel.includes('/') ? firstRel.split('/')[0] : 'Local project';
  const collected = [];
  for (const f of arr) {
    const rel = String(f.webkitRelativePath || f.name || '');
    if (!rel || /(?:node_modules|\.git|dist|build)\//i.test(rel)) continue;
    if (f.size > 160000) continue;
    if (!/\.(?:js|mjs|cjs|jsx|ts|tsx|py|java|kt|go|rs|rb|php|c|cc|cpp|h|hpp|cs|sql|html?|css|scss|json|ya?ml|toml|md|sh|bash|txt)$/i.test(rel)) continue;
    if (collected.length >= 100) break;
    try {
      const content = await f.text();
      collected.push({ path: rel.replace(/^[^/]+\//, ''), content });
    } catch {}
  }
  const idx = tk.buildRepoIndex(collected, rootName);
  const saved = saveRepoIndex(idx);
  renderRepoStatus();
  if (saved) window.toast?.(`Indexed ${saved.fileCount} file(s) from ${saved.name}.`);
  return saved;
}
async function indexGithubRepo(rawInput = '') {
  const tk = window.DIARY75FridayToolkit;
  if (!tk?.buildRepoIndex) return null;
  const cleaned = String(rawInput || '').trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/');
  if (parts.length < 2 || !parts[0] || !parts[1]) {
    window.toast?.('Enter a GitHub repo like owner/repo.');
    return null;
  }
  const slug = `${parts[0]}/${parts[1]}`;
  const statusEl = $f('fridayRepoStatus');
  if (statusEl) statusEl.textContent = `Indexing ${slug}…`;
  const tokInp = $f('fridayRepoTokenInput');
  if (tokInp && tokInp.value.trim()) sessionGithubToken = tokInp.value.trim();
  const headers = sessionGithubToken ? { Authorization: `Bearer ${sessionGithubToken}` } : {};
  try {
    const treeResp = await fetch(`https://api.github.com/repos/${slug}/git/trees/HEAD?recursive=1`, { headers });
    if (!treeResp.ok) throw new Error(`GitHub returned ${treeResp.status} (add a session token for private repos)`);
    const treeData = await treeResp.json();
    const blobs = (Array.isArray(treeData.tree) ? treeData.tree : [])
      .filter(n => n.type === 'blob' && n.path && n.size < 90000 && !/(?:node_modules|\.git|dist|build)\//i.test(n.path))
      .filter(n => /\.(?:js|mjs|cjs|jsx|ts|tsx|py|go|rs|java|sql|html?|css|json|md|sh|toml|ya?ml)$/i.test(n.path))
      .slice(0, 28);
    const branch = treeData.sha ? 'HEAD' : 'main';
    const collected = [];
    for (const b of blobs) {
      try {
        const rawUrl = sessionGithubToken
          ? `https://api.github.com/repos/${slug}/contents/${b.path}`
          : `https://raw.githubusercontent.com/${slug}/${branch}/${b.path}`;
        const rawResp = await fetch(rawUrl, sessionGithubToken ? { headers: { ...headers, Accept: 'application/vnd.github.raw+json' } } : {});
        if (rawResp.ok) {
          collected.push({ path: b.path, content: await rawResp.text() });
        }
      } catch {}
    }
    const idx = tk.buildRepoIndex(collected, slug);
    const saved = saveRepoIndex(idx);
    renderRepoStatus();
    if (saved) window.toast?.(`Indexed ${saved.fileCount} file(s) from ${slug}.`);
    return saved;
  } catch (err) {
    renderRepoStatus();
    window.toast?.(err?.message || 'Could not index GitHub repo.');
    return null;
  }
}
function renderMoodSynthesisCard() {
  const el = $f('fridayMoodSynthesisBody');
  const tk = window.DIARY75FridayToolkit;
  if (!el || !tk?.synthesizeWeeklyMoodPatterns) return;
  const syn = tk.synthesizeWeeklyMoodPatterns(window.DIARY75?.getData?.() || {}, localToday());
  el.innerHTML = '';
  const p = document.createElement('div');
  p.textContent = syn.summary;
  el.append(p);
  if (syn.alerts?.length || syn.nudge) {
    const a = document.createElement('div');
    a.className = 'friday-mood-alert';
    a.textContent = syn.nudge || syn.alerts.join(' · ');
    el.append(a);
  }
}
$f('fridayRepoIndexBtn')?.addEventListener('click', () => {
  $f('fridayAttachMenu')?.removeAttribute('open');
  $f('fridayRepoFolderInput')?.click();
});
$f('fridayRepoFolderBtn')?.addEventListener('click', () => $f('fridayRepoFolderInput')?.click());
$f('fridayRepoFolderInput')?.addEventListener('change', async (e) => {
  await indexLocalRepoFiles(e.target.files);
  e.target.value = '';
});
$f('fridayRepoGhForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const inp = $f('fridayRepoGhInput');
  if (!inp || !inp.value.trim()) return;
  await indexGithubRepo(inp.value);
});
$f('fridayRepoClearBtn')?.addEventListener('click', () => {
  clearRepoIndex();
  sessionGithubToken = '';
  const tokInp = $f('fridayRepoTokenInput');
  if (tokInp) tokInp.value = '';
  window.toast?.('Repo index cleared.');
});
$f('fridayDraftPlanBtn')?.addEventListener('click', () => {
  $f('fridayAttachMenu')?.removeAttribute('open');
  $f('fridaySyllabusInput')?.click();
});
$f('fridaySyllabusInput')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file || !window.DIARY75FridayToolkit) return;
  try {
    const isPdf = /\.pdf$/i.test(file.name);
    const isIcs = /\.ics$/i.test(file.name);
    let raw = '';
    if (isPdf && window.DIARY75Storage?.extractPdfTextSimple) {
      raw = await window.DIARY75Storage.extractPdfTextSimple(await file.arrayBuffer());
      if (!raw || raw.length < 40) {
        if (pendingAttachments.length < 3) {
          const att = await readAttachmentFile(file);
          pendingAttachments.push(att);
          renderAttachmentChip();
        }
        const inp = $f('fridayPrompt');
        if (inp) {
          inp.value = `Read the attached syllabus PDF "${file.name}" and draft a weekly study schedule plus one starter flashcard deck (as approval-gated proposals).`;
          inp.dispatchEvent(new Event('input'));
          inp.focus();
        }
        window.toast?.(`Attached ${file.name} directly for FRIDAY (scanned/compressed PDF).`);
        return;
      }
    } else {
      raw = await file.text();
    }
    const events = isIcs ? window.DIARY75FridayToolkit.parseIcsEvents(raw) : [];
    const signals = isIcs ? { deadlines: [], topics: [] } : window.DIARY75FridayToolkit.extractSyllabusSignals(raw);
    const draftPrompt = window.DIARY75FridayToolkit.buildStudyDraftPrompt({
      sourceName: file.name,
      events,
      signals,
      rawSnippet: raw.slice(0, 1400)
    });
    const inp = $f('fridayPrompt');
    if (inp) {
      inp.value = draftPrompt;
      inp.dispatchEvent(new Event('input'));
      inp.focus();
      window.toast?.(`Ready to draft study schedule & flashcards from ${file.name}.`);
    }
  } catch {
    window.toast?.('Could not parse that syllabus or calendar file.');
  }
});
$f('fridayQuickNoteBtn')?.addEventListener('click', () => {
  $f('fridayAttachMenu')?.removeAttribute('open');
  const inp = $f('fridayPrompt');
  const bar = $f('fridayQuickNoteBar');
  const tk = window.DIARY75FridayToolkit;
  if (!inp || !tk?.formatDictationToMarkdownDraft) return;
  const raw = inp.value.trim();
  if (!raw) {
    window.toast?.('Dictate (◉) or type a quick thought first, then tap Quick note.');
    inp.focus();
    return;
  }
  const taskDraft = tk.formatDictationToMarkdownDraft(raw, 'tasks', localToday());
  const noteDraft = tk.formatDictationToMarkdownDraft(raw, 'note', localToday());
  if (!bar) {
    saveFridayReplyToJournal(`${noteDraft.title}\n\n${noteDraft.body}`);
    inp.value = '';
    inp.dispatchEvent(new Event('input'));
    renderMoodSynthesisCard();
    return;
  }
  bar.hidden = false;
  bar.innerHTML = `<span style="flex:1;min-width:140px">Save this dictation as:</span><button type="button" class="btn small soft" data-qn="journal">Journal note</button><button type="button" class="btn small primary" data-qn="tasks">Draft tasks</button><button type="button" class="btn small ghost" data-qn="cancel">×</button>`;
  bar.querySelector('[data-qn="journal"]')?.addEventListener('click', () => {
    saveFridayReplyToJournal(`${noteDraft.title}\n\n${noteDraft.body}`);
    inp.value = '';
    inp.dispatchEvent(new Event('input'));
    bar.hidden = true;
    renderMoodSynthesisCard();
  });
  bar.querySelector('[data-qn="tasks"]')?.addEventListener('click', () => {
    inp.value = `Turn this quick dictation into approval-gated tasks for today/tomorrow:\n${taskDraft.body}`;
    inp.dispatchEvent(new Event('input'));
    bar.hidden = true;
    $f('fridayForm')?.requestSubmit?.();
  });
  bar.querySelector('[data-qn="cancel"]')?.addEventListener('click', () => { bar.hidden = true; });
});
hydrateRepoIndexFromIdb();
renderRepoStatus();
renderMoodSynthesisCard();
renderStorageHealth();

let lastRenderedAuthUid = window.DIARY75?.getUid?.() || null;
restoreHistory();
window.addEventListener('diary75:auth-changed', (ev) => {
  const nextUid = ev?.detail?.uid || window.DIARY75?.getUid?.() || null;
  // Do not wipe live chat DOM or drop active voice/requests when Firebase emits a refresh for the same signed-in user
  if (nextUid && nextUid === lastRenderedAuthUid) {
    syncAuthGate();
    return;
  }
  if (!nextUid && isSending) {
    syncAuthGate();
    return;
  }
  lastRenderedAuthUid = nextUid;
  // Reset account-specific cached UI & self-awareness drawer state when switching accounts
  selfSheetOpen = false;
  selfSheetTab = 'systems';
  lastSelfNotice = '';
  lastEvaluationAt = 0;
  lastProactiveEvalAt = 0;
  lastTtsProvider = '';
  lastTtsFallback = '';
  pending = null;
  undoSnapshot = null;
  undoHabitsSnapshot = null;
  undoExtrasSnapshot = null;
  undoYearRingSnapshot = null;
  lastUndoLabel = '';
  lastMentioned = null;
  if (typeof renderProposal === 'function') renderProposal([]);
  restoreHistory();
  renderFridayContext();
  renderFridayMind();
  renderFridayAnalytics();
});
window.addEventListener('diary75:data-changed', () => { renderFridayContext(); renderFridayAnalytics(); });

function isCasualChatMessage(message, attached) {
  if (attached && attached.length) return false;
  const trimmed = String(message || '').trim();
  if (!trimmed || trimmed.length > 90) return false;
  return !/\b(task|tasks|event|events|uni|exam|quiz|assignment|deadline|syllabus|goal|goals|workout|habit|habits|resource|resources|calendar|drive|schedule|reschedule|move|delete|remove|complete|add|create|organi[sz]e|rebalance|prioriti[sz]e|overdue|tomorrow|today|week|monday|tuesday|wednesday|thursday|friday|saturday|sunday|break down|deck|flashcard|study|timetable|lecture|class|water|sleep|cycle|wellness|journal|diary|mood|alarm|remind|prayer|fajr|dhuhr|asr|maghrib|isha|quran|azkar|streak|bokra|naharda|yes|yeah|yep|yup|ok|okay|sure|approve|apply|confirm|save|go ahead|do it|lock it|draft|suggest|review|focus|sprint|revise|catch up|fix|push|swap|split|pearl|pearls|ring|aura|diary75|project|coding|milestone|time[- ]?block|evening wrap)\b|امتحان|مذاكرة|مهام|جدول|صلاة/i.test(trimmed);
}

function isTechnicalChatMessage(message, attached) {
  const trimmed = String(message || '').trim();
  if (!trimmed) return false;
  const mentionsPlannerOps = /\b(task|tasks|event|events|calendar|schedule|reschedule|move|delete|remove|overdue|workout|habit|alarm|timetable|week plan|sunday reset|crunch)\b/i.test(trimmed);
  if (mentionsPlannerOps) return false;
  const hasCodeCue =
    /```|`[^`]+`|=>|\b(function|const|let|var|async|await|class|import|export|SELECT|INSERT|UPDATE|WHERE|JOIN|def |return |try|catch|throw)\b/i.test(trimmed) ||
    /\b(code|debug|bug|error|exception|stack ?trace|typeerror|syntaxerror|algorithm|big-?o|complexity|recursion|linked list|binary tree|graph|dp|dynamic programming|sql|postgres|python|javascript|typescript|react|node\.?js|next\.?js|html|css|tailwind|regex|api|endpoint|docker|git|c\+\+|java|cs)\b/i.test(trimmed);
  if (!hasCodeCue) return false;
  if (attached && attached.length) {
    return attached.every(a => /\.(js|ts|jsx|tsx|py|java|c|cpp|h|sql|html|css|json|md|txt)$/i.test(String(a?.name || '')) || /^text\//i.test(String(a?.mimeType || '')));
  }
  return true;
}

function computeIntelligenceDigest(data, tKey, extras = {}) {
  const addDays = window.DIARY75Core?.addLocalDays || (d => d);
  const dayCodeFor = (iso) => {
    try { return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }).slice(0, 3); }
    catch { return ''; }
  };
  const daysBetween = (fromIso, toIso) => {
    const a = Date.parse(`${fromIso}T12:00:00Z`);
    const b = Date.parse(`${toIso}T12:00:00Z`);
    return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 86400000) : null;
  };
  const toMin = (hhmm) => {
    const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };

  const openTasks = (data.tasks || []).filter(t => !t.done);
  const events = Array.isArray(data.events) ? data.events : [];
  const assessments = (data.assessments || []).filter(a => !a.done);
  const goals = Array.isArray(data.goals) ? data.goals : [];
  const resources = Array.isArray(data.resources) ? data.resources : [];
  const timetable = Array.isArray(extras.timetable) ? extras.timetable : [];
  const studyDecks = Array.isArray(extras.studyDecks) ? extras.studyDecks : [];
  const wellnessMap = (extras.wellness && typeof extras.wellness === 'object') ? extras.wellness : {};

  // 1. Detect schedule conflicts over the next 14 days (tasks + events + timetable classes)
  const scheduleConflicts = [];
  const horizon14 = addDays(tKey, 14);
  const timedItemsByDate = new Map();
  const pushTimed = (date, time, label, kind) => {
    const min = toMin(time);
    if (!date || min === null || date < tKey || date > horizon14) return;
    if (!timedItemsByDate.has(date)) timedItemsByDate.set(date, []);
    timedItemsByDate.get(date).push({ min, time, label: String(label || '').slice(0, 48), kind });
  };
  for (const t of openTasks) pushTimed(t.date, t.time, t.title, 'task');
  for (const ev of events) pushTimed(ev.date, ev.time, ev.title, 'event');
  for (let i = 0; i <= 14; i++) {
    const d = addDays(tKey, i);
    const wd = dayCodeFor(d);
    for (const cls of timetable) {
      if (cls && cls.day && String(cls.day).slice(0, 3).toLowerCase() === wd.toLowerCase()) {
        pushTimed(d, cls.time, cls.subject || 'Class', 'class');
      }
    }
  }
  for (const [date, list] of timedItemsByDate.entries()) {
    list.sort((a, b) => a.min - b.min);
    for (let i = 0; i < list.length - 1; i++) {
      const a = list[i];
      const b = list[i + 1];
      if (Math.abs(b.min - a.min) < 45) {
        scheduleConflicts.push({ date, gapMin: Math.abs(b.min - a.min), a: `${a.time} ${a.label} (${a.kind})`, b: `${b.time} ${b.label} (${b.kind})` });
        if (scheduleConflicts.length >= 6) break;
      }
    }
    if (scheduleConflicts.length >= 6) break;
  }

  // 2. Crunch days in the next 14 days
  const crunchDays = [];
  for (let i = 0; i < 14; i++) {
    const d = addDays(tKey, i);
    const dayTasks = openTasks.filter(t => t.date === d);
    const dayEvents = events.filter(e => e.date === d);
    const dayAssess = assessments.filter(a => a.date === d);
    const weightScore = dayAssess.reduce((s, a) => s + Math.max(2, Math.round((Number(a.weight) || 10) / 5)), 0);
    const score = dayTasks.length + dayEvents.length * 1.5 + weightScore;
    if (score >= 3) {
      crunchDays.push({
        date: d,
        weekday: dayCodeFor(d),
        score: Math.round(score * 10) / 10,
        tasks: dayTasks.length,
        events: dayEvents.length,
        assessments: dayAssess.length,
        topItems: [...dayAssess.map(a => a.title), ...dayEvents.map(e => e.title), ...dayTasks.map(t => t.title)].slice(0, 4).map(x => String(x || '').slice(0, 40)),
      });
    }
  }
  crunchDays.sort((a, b) => b.score - a.score);

  // 3. Deadline risk matrix (next 30 days undone assessments + whether any prep task exists)
  const taskBlob = openTasks.map(t => `${t.title || ''} ${t.category || ''} ${t.notes || ''}`.toLowerCase());
  const deadlineRisk = assessments
    .filter(a => a.date && a.date >= tKey)
    .map(a => {
      const daysLeft = daysBetween(tKey, a.date);
      if (daysLeft === null || daysLeft > 30) return null;
      const weight = Number(a.weight) || 0;
      const subj = String(a.subject || '').trim().toLowerCase();
      const titleTokens = String(a.title || '').toLowerCase().split(/[^a-z0-9\u0600-\u06FF]+/).filter(w => w.length >= 4);
      const hasPrepTask = taskBlob.some(txt => (subj && subj.length >= 2 && txt.includes(subj)) || titleTokens.some(tok => txt.includes(tok)));
      let riskLevel = 'ok';
      if ((daysLeft <= 3 && !hasPrepTask) || (daysLeft <= 2 && weight >= 15)) riskLevel = 'critical';
      else if ((daysLeft <= 7 && !hasPrepTask) || (daysLeft <= 5 && weight >= 20)) riskLevel = 'high';
      else if (daysLeft <= 10 && !hasPrepTask) riskLevel = 'watch';
      return { title: String(a.title || '').slice(0, 50), subject: a.subject || '', date: a.date, daysLeft, weight: weight || '', hasPrepTask, riskLevel };
    })
    .filter(Boolean)
    .sort((a, b) => {
      const rank = { critical: 0, high: 1, watch: 2, ok: 3 };
      return (rank[a.riskLevel] - rank[b.riskLevel]) || (a.daysLeft - b.daysLeft);
    })
    .slice(0, 8);

  // 4. Goal lifecycle breakdown + active goals with no supporting tasks
  const completedCount = goals.filter(g => g.status === 'Done').length;
  const pausedCount = goals.filter(g => g.status === 'Paused').length;
  const abandonedCount = goals.filter(g => /abandoned|dropped|archived/i.test(String(g.status || ''))).length;
  const activeGoals = goals.filter(g => g.status !== 'Done' && g.status !== 'Paused' && !/abandoned|dropped|archived/i.test(String(g.status || '')));
  const orphanActiveGoals = activeGoals
    .filter(g => {
      const tokens = String(g.title || '').toLowerCase().split(/[^a-z0-9\u0600-\u06FF]+/).filter(w => w.length >= 4);
      return tokens.length > 0 && !taskBlob.some(txt => tokens.some(tok => txt.includes(tok)));
    })
    .slice(0, 5)
    .map(g => String(g.title || '').slice(0, 48));

  // 5. Cross-entity subject links (Uni subjects -> assessments, resources, decks, open tasks)
  const subjects = new Set();
  for (const a of assessments) if (a.subject) subjects.add(String(a.subject).trim());
  for (const r of resources) if (r.subject) subjects.add(String(r.subject).trim());
  for (const d of studyDecks) if (d.subject) subjects.add(String(d.subject).trim());
  const studyLinks = [...subjects].slice(0, 8).map(subj => {
    const key = subj.toLowerCase();
    return {
      subject: subj.slice(0, 36),
      assessments: assessments.filter(a => String(a.subject || '').trim().toLowerCase() === key).length,
      resources: resources.filter(r => String(r.subject || '').trim().toLowerCase() === key).length,
      studyDecks: studyDecks.filter(d => String(d.subject || '').trim().toLowerCase() === key).length,
      openTasks: taskBlob.filter(txt => txt.includes(key)).length,
    };
  });

  const todayCode = dayCodeFor(tKey).toLowerCase();
  const timetableToday = timetable
    .filter(c => c && c.day && String(c.day).slice(0, 3).toLowerCase() === todayCode)
    .map(c => ({ subject: c.subject || '', time: c.time || '', notes: String(c.notes || '').slice(0, 40) }))
    .slice(0, 8);
  const wToday = wellnessMap[tKey] || null;
  const wellnessToday = wToday ? { water: Number(wToday.water) || 0, sleep: wToday.sleep || '', cycle: wToday.cycle || '' } : null;

  return {
    scheduleConflicts,
    crunchDays: crunchDays.slice(0, 4),
    deadlineRisk,
    goalVelocity: { completedCount, activeCount: activeGoals.length, pausedCount, abandonedCount, orphanActiveGoals },
    studyLinks,
    timetableToday,
    wellnessToday,
  };
}

function buildLifeChapterSummary(data, tKey) {
  const yr = typeof window.readYearRing === 'function' ? window.readYearRing() : null;
  const yrAreas = Array.isArray(yr?.areas) ? yr.areas : [];
  const yrTicks = Array.isArray(yr?.ticks) ? yr.ticks : [];
  const todaySet = new Set(yrTicks.filter(t => t.date === tKey).map(t => t.areaId));
  const yearRing = yr ? {
    totalTicks: yrTicks.length,
    target: 365,
    todayCount: todaySet.size,
    openAreas: yrAreas.filter(a => !todaySet.has(a.id)).map(a => ({ id: a.id, name: a.name, dailyGoal: a.dailyGoal })),
    completedToday: yrAreas.filter(a => todaySet.has(a.id)).map(a => a.name),
  } : null;

  const ch75 = (() => {
    try {
      const raw = JSON.parse(localStorage.getItem('diary75_challenge75_v1') || 'null');
      if (!raw || typeof raw !== 'object') return null;
      const daysLogged = raw.days && typeof raw.days === 'object' ? Object.keys(raw.days).length : 0;
      return { startDate: raw.startDate || '', daysLogged };
    } catch { return null; }
  })();

  const deskChap = window.DIARY75Desktop?.getChapterContextSummary?.() || null;
  const fallbackWorkOpen = (data.tasks || []).filter(t => !t.done && (t.category === 'Work' || /\bwork\b/i.test(t.title || ''))).length;
  const fallbackCodingOpen = (data.tasks || []).filter(t => !t.done && /\b(code|coding|python|js|react|ai|ml|llm|git|repo|api)\b/i.test(`${t.title || ''} ${t.notes || ''}`)).length;

  const growthReview = (() => {
    try {
      if (typeof window.DIARY75Core?.computeGrowthReview !== 'function') return null;
      const yrState = yr || (typeof window.readYearRing === 'function' ? window.readYearRing() : null);
      const focusMap = JSON.parse(localStorage.getItem('diary75_focus') || '{}');
      const habits = JSON.parse(localStorage.getItem('diary75_habits') || '[]');
      return window.DIARY75Core.computeGrowthReview({ ...data, yearRing: yrState, focus: focusMap, habits }, { today: tKey });
    } catch { return null; }
  })();

  return {
    yearRing,
    challenge75: ch75,
    workOpen: deskChap ? deskChap.workOpen : fallbackWorkOpen,
    codingOpen: deskChap ? deskChap.codingOpen : fallbackCodingOpen,
    projects: deskChap ? deskChap.projects : [],
    growthReview,
  };
}

function buildCompactPlanner(data, tKey, snapshotMode = false) {
  const habits = (() => { try { return JSON.parse(localStorage.getItem('diary75_habits') || '[]'); } catch { return []; } })();
  const intentions = (() => { try { return JSON.parse(localStorage.getItem('diary75_intentions') || '{}'); } catch { return {}; } })();
  const focusStats = (() => { try { return JSON.parse(localStorage.getItem('diary75_focus') || '{}'); } catch { return {}; } })();
  const companion = window.DIARY75Companion?.exportState?.() || {};
  const extras = window.DIARY75Extras?.exportExtras ? window.DIARY75Extras.exportExtras() : {};
  const faithSummary = companion.faith ? { city: companion.faith.cityLabel, prayersDoneToday: Object.keys(companion.faith.prayersDone?.[tKey] || {}).filter(k => companion.faith.prayersDone[tKey][k]) } : null;
  const activeAlarms = Array.isArray(companion.alarms) ? companion.alarms.filter(a => a && a.enabled).slice(0, 10).map(a => ({ id: a.id, title: a.title, time: a.time, category: a.category, repeat: a.repeat })) : [];
  const addDays = window.DIARY75Core?.addLocalDays || (d => d);
  const weekAhead = addDays(tKey, 7);
  const overdueCount = (data.tasks || []).filter(t => !t.done && t.date && t.date < tKey).length;
  const upcomingAssessments7d = (data.assessments || []).filter(a => !a.done && a.date && a.date >= tKey && a.date <= weekAhead).length;
  const nextPrayer = window.DIARY75Companion?.getNextPrayer?.() || null;
  const enrichedFaith = faithSummary ? { ...faithSummary, nextPrayer } : (nextPrayer ? { nextPrayer } : null);
  const intelligenceDigest = computeIntelligenceDigest(data, tKey, extras);
  const lifeChapterSummary = buildLifeChapterSummary(data, tKey);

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

  if (snapshotMode === 'tech') {
    const nextUni = (data.assessments || []).filter(a => !a.done && a.date >= tKey).sort((a, b) => String(a.date).localeCompare(String(b.date)))[0];
    return {
      techFocusSnapshot: true,
      openTasksToday: (data.tasks || []).filter(t => !t.done && t.date === tKey).map(t => t.title).slice(0, 5),
      overdueCount,
      upcomingAssessments7d,
      nextUni: nextUni ? { title: nextUni.title, subject: nextUni.subject || '', date: nextUni.date } : null,
      intelligenceDigest: {
        timetableToday: intelligenceDigest.timetableToday,
        wellnessToday: intelligenceDigest.wellnessToday,
      },
      lifeChapterSummary,
      resources: (data.resources || []).slice(0, 8).map(r => ({ title: r.title, subject: r.subject || '', category: r.category })),
      faith: enrichedFaith,
    };
  }

  if (snapshotMode === true || snapshotMode === 'casual') {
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
      intelligenceDigest: {
        conflictsCount: intelligenceDigest.scheduleConflicts.length,
        topDeadlineRisk: intelligenceDigest.deadlineRisk.slice(0, 2),
        timetableToday: intelligenceDigest.timetableToday,
        wellnessToday: intelligenceDigest.wellnessToday,
      },
      lifeChapterSummary,
      habitsTotal: habits.length,
      habitsDoneToday: habits.filter(h => h?.days?.[tKey]).length,
      todayIntention: intentions[tKey] || null,
      focusSessionsToday: Number(focusStats[tKey]) || 0,
      ...(window.DIARY75Core?.computeFocusProgress ? (() => {
        const fp = window.DIARY75Core.computeFocusProgress(focusStats, tKey);
        const featId = (() => { try { return localStorage.getItem('diary75_focus_featured') || ''; } catch { return ''; } })();
        const feat = fp.unlocked.find(r => r.id === featId) || fp.unlocked[fp.unlocked.length - 1] || null;
        return {
          focusSessionsTotal: fp.totalSessions,
          focusMinutesTotal: fp.totalMinutes,
          focusStreakDays: fp.streakDays,
          focusUnlockedRewards: fp.unlocked.map(r => `${r.title} (${r.milestone})`),
          focusNextReward: fp.next ? { title: fp.next.title, milestone: fp.next.milestone, remaining: fp.next.remaining } : null,
          focusFeaturedReward: feat ? feat.title : null,
        };
      })() : {}),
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
    intelligenceDigest,
    lifeChapterSummary,
    overdueCount,
    upcomingAssessments7d,
    workouts: (data.workouts || []).slice(-10).map(w => ({ id: w.id, name: w.name, date: w.date, type: w.type, minutes: w.minutes })),
    resources: (data.resources || []).slice(0, 18).map(r => ({ title: r.title, category: r.category, subject: r.subject || '', status: r.status || 'Saved', pinned: r.pinned === 'Yes', url: r.url })),
    journal: (data.journal || []).slice(-6).map(j => ({ date: j.date, title: j.title, mood: j.mood || '', tags: j.tags || [], excerpt: String(j.body || '').slice(0, 200) })),
    habits: habits.slice(0, 15).map(h => ({ id: h.id, title: h.title, doneToday: Boolean(h.days?.[tKey]) })),
    todayIntention: intentions[tKey] || null,
    focusSessionsToday: Number(focusStats[tKey]) || 0,
    ...(window.DIARY75Core?.computeFocusProgress ? (() => {
      const fp = window.DIARY75Core.computeFocusProgress(focusStats, tKey);
      const featId = (() => { try { return localStorage.getItem('diary75_focus_featured') || ''; } catch { return ''; } })();
      const feat = fp.unlocked.find(r => r.id === featId) || fp.unlocked[fp.unlocked.length - 1] || null;
      return {
        focusSessionsTotal: fp.totalSessions,
        focusMinutesTotal: fp.totalMinutes,
        focusStreakDays: fp.streakDays,
        focusUnlockedRewards: fp.unlocked.map(r => `${r.title} (${r.milestone})`),
        focusNextReward: fp.next ? { title: fp.next.title, milestone: fp.next.milestone, remaining: fp.next.remaining } : null,
        focusFeaturedReward: feat ? feat.title : null,
      };
    })() : {}),
    timetable: (extras.timetable || []).slice(0, 20).map(c => ({ day: c.day, time: c.time, subject: c.subject, notes: String(c.notes || '').slice(0, 40) })),
    studyDecks: (extras.studyDecks || []).slice(0, 8).map(d => ({
      title: String(d.title || '').slice(0, 48),
      subject: String(d.subject || '').slice(0, 36),
      cardCount: Array.isArray(d.cards) ? d.cards.length : 0,
      sampleCards: Array.isArray(d.cards) ? d.cards.slice(0, 6).map(c => ({ q: String(c.q || '').slice(0, 90), a: String(c.a || '').slice(0, 90) })) : []
    })),
    faith: enrichedFaith,
    alarms: activeAlarms
  };
}

async function fetchJsonWithTimeout(fetchUrl, options, timeoutMs, externalSignal = null) {
  const errCodes = window.DIARY75FridayPersona?.ERROR_CODES || {};
  const attempt = async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const offlineErr = new Error('No internet connection detected.');
      offlineErr.errorCode = errCodes.NO_INTERNET || 'no_internet';
      offlineErr.status = 0;
      throw offlineErr;
    }
    const controller = new AbortController();
    const onExternalAbort = () => controller.abort(externalSignal?.reason || new Error('Request cancelled.'));
    if (externalSignal) {
      if (externalSignal.aborted) onExternalAbort();
      else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const timer = setTimeout(() => {
      const timeoutErr = new Error('Request timed out waiting for FRIDAY server.');
      timeoutErr.errorCode = errCodes.SERVER_UNAVAILABLE || 'server_unavailable';
      controller.abort(timeoutErr);
    }, timeoutMs);
    try {
      const response = await fetch(fetchUrl, { ...options, signal: controller.signal });
      const raw = await response.text();
      let parsed = null;
      try { parsed = raw ? JSON.parse(raw) : {}; } catch { parsed = null; }
      if (!response.ok) {
        const defaultMsg = response.status === 429
          ? 'Rate limit reached on the AI service. Please wait for the quota window to reset.'
          : response.status === 401
            ? 'Your sign-in session expired. Please sign in again.'
            : response.status >= 500
              ? `FRIDAY server returned HTTP ${response.status}.`
              : `Request rejected (HTTP ${response.status}).`;
        const err = new Error(parsed?.error || defaultMsg);
        err.status = response.status;
        err.errorCode = parsed?.errorCode || (response.status === 429 ? (errCodes.RATE_LIMIT || 'rate_limit') : response.status === 401 ? (errCodes.EXPIRED_TOKEN || 'expired_token') : response.status === 403 ? (errCodes.INVALID_AUTH || 'invalid_auth') : response.status >= 500 ? (errCodes.SERVER_UNAVAILABLE || 'server_unavailable') : (errCodes.MALFORMED_RESPONSE || 'malformed_response'));
        err.errorReason = parsed?.reason || (response.status === 403 && /origin not allowed/i.test(err.message) ? 'origin_not_allowed' : '');
        err.retryable = Boolean(parsed?.retryable);
        throw err;
      }
      if (!parsed || typeof parsed !== 'object') {
        const badErr = new Error('Received malformed JSON from server.');
        badErr.errorCode = errCodes.MALFORMED_RESPONSE || 'malformed_response';
        throw badErr;
      }
      return parsed;
    } finally {
      clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    }
  };
  try {
    return await attempt();
  } catch (err) {
    if (externalSignal?.aborted || err?.name === 'AbortError') throw err;
    const status = Number(err?.status) || 0;
    const retriable = err?.errorCode !== 'no_internet' && status !== 504 && (status === 0 || status >= 500);
    if (!retriable) throw err;
    await new Promise(r => setTimeout(r, 350));
    if (externalSignal?.aborted) throw err;
    return await attempt();
  }
}

function findRelevantPastContext(message, activeId, queryVector = null) {
  const shortAllow = new Set(['cs', 'os', 'ai', 'ml', 'db', 'ui', 'ux', 'js', 'ts', 'py', 'go', 'c#', 'vm', 'qa', 'hr', 'uk']);
  const tokList = (txt) => [...new Set(
    String(txt || '')
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06ff#\s]/gi, ' ')
      .split(/\s+/)
      .filter(w => (/\d/.test(w) || shortAllow.has(w) || w.length >= 3) && !/^(the|and|for|with|that|this|what|how|you|are|can|from|have|about|when|why)$/.test(w))
  )];
  const words = tokList(message);
  const memEngine = window.DIARY75FridayMemory;
  const conceptSet = memEngine?.expandSemanticTokens ? memEngine.expandSemanticTokens(words) : new Set();
  const cache = readEmbedCache();
  const uid = window.DIARY75?.getUid?.() || '';
  const itemVectors = {};
  const localItemVectors = {};
  for (const [k, v] of Object.entries(cache)) {
    if (v?.vec) itemVectors[k] = v.vec;
  }
  if (uid) {
    const prefix = `${uid}::`;
    for (const [mapKey, entry] of localVectorIndex.entries()) {
      if (!mapKey.startsWith(prefix)) continue;
      if (entry.vec && !itemVectors[entry.key]) itemVectors[entry.key] = entry.vec;
      if (entry.localVec) localItemVectors[entry.key] = entry.localVec;
    }
  }
  const localQueryVector = memEngine?.localSemanticVector ? memEngine.localSemanticVector(message) : null;
  const scoreHaystack = (hay, cacheLookup = '') => {
    const hTokens = tokList(hay);
    const hSet = new Set(hTokens);
    let hits = 0;
    for (const w of words) {
      if (hSet.has(w)) hits += 1.25;
      else if (w.length >= 4 && hay.includes(w)) hits += 0.85;
    }
    if (conceptSet.size) {
      let cHits = 0;
      for (const ht of hTokens) {
        if (!words.includes(ht) && conceptSet.has(ht)) cHits += 1;
      }
      hits += Math.min(2.0, cHits * 0.65);
    }
    if (cacheLookup && memEngine?.cosineSimilarity) {
      const k = cacheLookup.trim().toLowerCase().slice(0, 600);
      const vec = itemVectors[k];
      if (queryVector && vec) {
        hits += Math.max(0, memEngine.cosineSimilarity(queryVector, vec)) * 2.8;
      } else if (localQueryVector) {
        const lVec = localItemVectors[k] || memEngine.localSemanticVector?.(cacheLookup);
        if (lVec) hits += Math.max(0, memEngine.cosineSimilarity(localQueryVector, lVec)) * 1.9;
      }
    }
    return hits;
  };
  const scored = [];
  if (isSignedIn()) {
    if (memEngine?.scoreAndSelectRelevant) {
      for (const rec of memEngine.scoreAndSelectRelevant(message, readMemory(), readMemoryMeta(), 6, { queryVector, localQueryVector, itemVectors, localItemVectors })) {
        scored.push({ score: 17, text: `[Memory ${rec.layer}] ${rec.fact}` });
      }
    }
    if (memEngine?.searchArchive) {
      const archived = memEngine.searchArchive(message, readMemoryArchive(), 3, { queryVector, localQueryVector, itemVectors, localItemVectors });
      for (const rec of archived) {
        scored.push({ score: 14, text: `[Archive ${rec.layer}] ${rec.fact}` });
      }
    }
    for (const t of readThreads()) {
      if (t.id === activeId || !Array.isArray(t.messages) || !t.messages.length) continue;
      for (const m of t.messages) {
        const rawKey = `${t.title || ''} ${m.text || ''}`.trim().slice(0, 300);
        const hay = rawKey.toLowerCase();
        const hits = scoreHaystack(hay, rawKey);
        if (hits > 0 || !words.length) {
          scored.push({ score: hits * 10 + (Number(t.updatedAt || 0) / 1e13), text: `[Thread "${String(t.title || 'Chat').slice(0, 32)}"] ${String(m.role || 'user').toUpperCase()}: ${String(m.text || '').slice(0, 220)}` });
        }
      }
    }
  }
  const data = window.DIARY75?.getData?.() || {};
  for (const j of (data.journal || []).slice(-30)) {
    const rawKey = `${j.title || ''} ${j.body || ''}`.trim().slice(0, 300);
    const hay = `${j.title || ''} ${j.body || ''} ${(j.tags || []).join(' ')}`.toLowerCase();
    const hits = scoreHaystack(hay, rawKey);
    if (hits > 0) {
      scored.push({ score: hits * 12, text: `[Journal ${j.date || ''}] ${String(j.title || 'Entry').slice(0, 40)}: ${String(j.body || '').slice(0, 210)}` });
    }
  }
  for (const r of (data.resources || []).slice(0, 50)) {
    const hay = `${r.title || ''} ${r.subject || ''} ${r.folder || ''} ${r.notes || ''} ${(r.tags || []).join(' ')}`.toLowerCase();
    const hits = scoreHaystack(hay);
    if (hits > 0) {
      scored.push({ score: hits * 11, text: `[Resource ${r.subject || r.category || 'Saved'}] ${String(r.title || '').slice(0, 48)}${r.notes ? ': ' + String(r.notes).slice(0, 150) : ''}` });
    }
  }
  for (const a of (data.assessments || []).slice(0, 40)) {
    const rawKey = `${a.subject || ''} ${a.title || ''} ${a.notes || ''}`.trim().slice(0, 300);
    const hay = `${a.title || ''} ${a.subject || ''} ${a.type || ''} ${a.notes || ''}`.toLowerCase();
    const hits = scoreHaystack(hay, rawKey);
    if (hits > 0) {
      scored.push({ score: hits * 11, text: `[Assessment ${a.date || ''}] ${a.subject ? a.subject + ' — ' : ''}${String(a.title || '').slice(0, 48)}${a.notes ? ': ' + String(a.notes).slice(0, 140) : ''}` });
    }
  }
  if (memEngine?.extractWorkflowPatterns) {
    const patterns = memEngine.extractWorkflowPatterns(data, localToday());
    for (const p of patterns) {
      if (/\b(week|pattern|habit|focus|pace|peak|day|cluster|workload|schedule|uni|exam|workout)\b/i.test(message)) {
        scored.push({ score: 13, text: `[Workflow Pattern] ${p}` });
      }
    }
  }
  if (/\b(study|revise|revision|quiz|exam|midterm|final|chapter|lecture|weak|stuck|forget|practice|os|db|sql|ai|ml|algo|uni)\b|مذاكرة|امتحان|مراجعة|شابتر|محاضرة/i.test(message)) {
    for (const ws of readStudyWeakSpots().slice(0, 4)) {
      const wsHay = `${ws.subject || ''} ${ws.topic || ''} ${ws.note || ''}`.toLowerCase();
      const wsHits = words.length ? scoreHaystack(wsHay) : 0.5;
      if (wsHits > 0 || !words.length || /\b(weak|revise|quiz|practice)\b/i.test(message)) {
        scored.push({ score: 13.5 + wsHits * 2, text: `[Study Weak Spot] ${ws.subject ? `${ws.subject}: ` : ''}${ws.topic}${ws.count > 1 ? ` (flagged ${ws.count}x)` : ''}` });
      }
    }
  }
  const tk = window.DIARY75FridayToolkit;
  if (tk?.queryRepoIndex) {
    const repoIdx = readRepoIndex();
    if (repoIdx?.files?.length) {
      const mentionsFile = repoIdx.files.some(f => message.toLowerCase().includes(f.path.split('/').pop().toLowerCase()));
      if (mentionsFile || /\b(repo|codebase|project|file|import|export|dependenc|bug|error|trace|function|class|architecture|script|module)\b/i.test(message)) {
        for (const snippet of tk.queryRepoIndex(repoIdx, message, 3)) {
          scored.push({ score: 16, text: snippet });
        }
      }
    }
  }
  if (tk?.synthesizeWeeklyMoodPatterns && /\b(mood|journal|burnout|tired|exhausted|late|sleep|stress|week|reflect|pacing|pattern|energy)\b|تعبان|مضغوط|مرهق|مزاج|يوميات/i.test(message)) {
    const syn = tk.synthesizeWeeklyMoodPatterns(data, localToday());
    if (syn.hasSignal) {
      scored.push({ score: 14.5, text: `[Mood Synthesis] ${syn.summary}${syn.alerts.length ? ` · Alerts: ${syn.alerts.join('; ')}` : ''}` });
    }
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, 10).map(x => x.text);
}

function buildCrossThreadContext(activeId) {
  if (!isSignedIn()) return [];
  const memEngine = window.DIARY75FridayMemory;
  if (memEngine?.summarizeThreads) return memEngine.summarizeThreads(readThreads(), activeId, 4);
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
  const promptEl = $f('fridayPrompt');
  const rawMessage = promptEl?.value?.trim() || '';
  const attached = pendingAttachments.slice();
  if (isSending) {
    if (activeChatAbort) { try { activeChatAbort.abort(); } catch {} activeChatAbort = null; }
    activeSentenceTts?.abort?.();
    activeSentenceTts = null;
    removeAllTypingBubbles();
    isSending = false;
    const button = $f('fridaySend');
    const qbutton = $f('fridayQuickSend');
    if (button) { button.disabled = false; button.textContent = 'Send'; button.classList.remove('is-stopping'); }
    if (qbutton) { qbutton.disabled = false; qbutton.textContent = 'Send'; qbutton.classList.remove('is-stopping'); }
    if (!rawMessage && !attached.length) return;
  }
  const signedIn = isSignedIn();
  if (!signedIn || !window.DIARY75?.getIdToken) {
    syncAuthGate();
    if (typeof window.toast === 'function') window.toast('Sign in to unlock FRIDAY.');
    $f('fridayLockGoogleBtn')?.focus?.();
    return;
  }
  if (attached.length) {
    const totalAttB64 = attached.reduce((sum, a) => sum + String(a?.data || '').length, 0);
    if (totalAttB64 > 10_500_000) {
      if (typeof window.toast === 'function') window.toast('Those attachments together exceed ~8 MB. Remove one or send a smaller image/PDF.');
      return;
    }
  }
  unlockAudioPlayer();
  const isVoiceTurn = nextVoiceTurnFlag || talkLoopActive;
  nextVoiceTurnFlag = false;
  const wantsSpokenOut = Boolean(isVoiceTurn || isSpeakEnabled() || callModeActive);
  if (!rawMessage && !attached.length) return;
  const turnId = ++activeTurnId;
  const turnInline = inlineObserver;
  inlineObserver = null;
  if (activeChatAbort) { try { activeChatAbort.abort(); } catch {} }
  activeChatAbort = new AbortController();
  isSending = true;
  const message = rawMessage || `Please read the attached ${attached.map(a => a.name).join(', ')} and extract all dated Uni exams, assignments and deadlines (with subject and weight %) into proposed assessments, plus a brief summary.`;
  const displayMessage = attached.length ? `${rawMessage || 'Uploaded file for FRIDAY'}\n[Attached: ${attached.map(a => a.name).join(', ')}]` : rawMessage;
  const button = $f('fridaySend');
  const qbutton = $f('fridayQuickSend');
  if (button) { button.disabled = false; button.textContent = '■ Stop'; button.classList.add('is-stopping'); }
  if (qbutton) { qbutton.disabled = false; qbutton.textContent = '■ Stop'; qbutton.classList.add('is-stopping'); }
  const userTime = nowTime();
  bubble('YOU', displayMessage, userTime);
  const history = readHistory();
  history.push({ role: 'user', text: displayMessage, time: userTime });
  saveHistory(history);
  if (promptEl) {
    promptEl.value = '';
    promptEl.style.height = 'auto';
  }
  pendingAttachments = [];
  renderAttachmentChip();
  // If staged proposals exist and she types "yes" / "approve" / "do it" / "no" / "cancel" / "where is the approve button", handle directly instead of wiping them!
  if (pending?.length && !attached.length) {
    if (isProposalLocateQuery(rawMessage)) {
      renderProposal(pending);
      $f('fridayProposal')?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
      const locReply = `Right here — tap **Approve & save** (${pending.length} change${pending.length === 1 ? '' : 's'}) right under my previous message or in the **Proposed planner changes** box just above the input bar.`;
      const tLoc = nowTime();
      bubble('FRIDAY', locReply, tLoc);
      renderInlineProposalBar(pending);
      history.push({ role: 'assistant', text: locReply, time: tLoc });
      saveHistory(history);
      isSending = false;
      if (button) { button.disabled = false; button.textContent = 'Send'; button.classList.remove('is-stopping'); }
      if (qbutton) { qbutton.disabled = false; qbutton.textContent = 'Send'; qbutton.classList.remove('is-stopping'); }
      return;
    }
    if (isProposalConfirmationMessage(rawMessage)) {
      const checks = [...document.querySelectorAll('.proposal-check')];
      const qChecks = [...document.querySelectorAll('.quick-proposal-check')];
      const activeChecks = checks.length ? checks : qChecks;
      const selected = activeChecks.length
        ? pending.filter((_, i) => activeChecks[i]?.checked)
        : pending;
      const toApply = selected.length ? selected : pending;
      isSending = false;
      if (button) { button.disabled = false; button.textContent = 'Send'; button.classList.remove('is-stopping'); }
      if (qbutton) { qbutton.disabled = false; qbutton.textContent = 'Send'; qbutton.classList.remove('is-stopping'); }
      await applySelectedActions(toApply, { skipConfirm: true });
      return;
    }
    if (isProposalDismissMessage(rawMessage)) {
      recordProposalFeedback(pending, 'dismissed');
      pending = null;
      renderProposal([]);
      const skipReply = 'No changes made.';
      const tSkip = nowTime();
      bubble('FRIDAY', skipReply, tSkip);
      history.push({ role: 'assistant', text: skipReply, time: tSkip });
      saveHistory(history);
      isSending = false;
      if (button) { button.disabled = false; button.textContent = 'Send'; button.classList.remove('is-stopping'); }
      if (qbutton) { qbutton.disabled = false; qbutton.textContent = 'Send'; qbutton.classList.remove('is-stopping'); }
      return;
    }
  }
  pending = null;
  renderProposal([]);
  const typingEl = showTypingBubble('Preparing context…');
  if (callModeActive) {
    updateCallCaptions('user', rawMessage || 'Shared an attachment');
    recordCallTurn('user', rawMessage || displayMessage);
    updateCallState('thinking', 'Thinking…');
  }

  const url = endpoint();
  let sentenceTts = null;
  let lastStreamedFinalText = '';

  try {
    // Deterministic local self-diagnostic commands execute directly against verified runtime probes (0 LLM calls, works offline)
    const smApi = selfModelApi();
    const diagIntent = smApi?.matchDiagnosticCommand?.(message, history);
    let result = null;
    if (diagIntent === 'self_repair') {
      typingEl?.setStage('Running self-repair…');
      const rep = await runFridaySelfRepair({ silent: true, scope: 'all' });
      result = {
        reply: smApi?.formatSelfRepairReply?.(rep, rep?.evalRes?.model) || 'Self-repair complete.',
        actions: [],
      };
    } else if (diagIntent) {
      typingEl?.setStage('Running system probes…');
      if (navigator.onLine !== false && (!backendProbed || Date.now() - lastServerProbeAt > 60_000)) {
        await probeBuiltInAi();
      }
      await queryMicAndSwState();
      const snap = evaluateSelfModelNow(true);
      if (snap) {
        logTelemetryEvent({ type: 'diagnostic_run', detail: diagIntent });
        result = {
          reply: smApi.formatDiagnosticReply(diagIntent, snap.model, snap.investigations, snap.backlog, snap.lessons, history),
          actions: [],
        };
      }
    }
    if (!result) await ensureBuiltInAiReady();
    if (!result) result = await handleLiveIntegrationQuery(message);
    if (!result && !attached.length) {
      const deskCmd = window.DIARY75Desktop?.executeCommand?.(message);
      if (deskCmd) {
        result = { reply: deskCmd.reply, actions: [] };
      }
    }
    if (!result) {
      const lowerTest = String(message || '').toLowerCase().trim();
      const isGreeting = /^(?:hi|hey|hello|heyy+|hii+|good\s*(?:morning|afternoon|evening)|how\s+are\s+you|how\s+r\s+u|what'?s\s+up|wyd|how\s+are\s+things)(?:\s+(?:friday|there|darling|babe))?\b[!?. ]*$/i.test(lowerTest);
      if (isGreeting) {
        result = localFridayReply(message, history);
      }
    }
    let liveStreamBubbles = null;
    if (!result && url && signedIn && window.DIARY75?.getIdToken) {
      typingEl?.setStage('Contacting Worker…');
      const data = window.DIARY75.getData();
      const tKey = localToday();
      const snapshotMode = isTechnicalChatMessage(message, attached)
        ? 'tech'
        : isCasualChatMessage(message, attached);
      const planner = buildCompactPlanner(data, tKey, snapshotMode);
      const customPayload = {
        message,
        planner,
        memory: readMemory(),
        memoryMeta: readMemoryMeta(),
        mindState: readConsciousMind(),
        selfModel: smApi?.summarizeSelfModelForPrompt?.(evaluateSelfModelNow(false)?.model) || '',
        liveAwareness: captureLiveAwareness(),
        analytics: computeFridayAnalytics(),
        decisionMode: readDecisionMode(),
        localHour: new Date().getHours(),
        voiceMode: wantsSpokenOut,
        history:history.slice(-10),
        today: tKey
      };
      const doCustom = async (refresh) => {
        const token = await window.DIARY75.getIdToken(refresh);
        return fetchJsonWithTimeout(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization:`Bearer ${token}` },
          body: JSON.stringify(customPayload)
        }, 26000, activeChatAbort?.signal);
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
      const snapshotMode = isTechnicalChatMessage(message, attached)
        ? 'tech'
        : isCasualChatMessage(message, attached);
      const planner = buildCompactPlanner(data, tKey, snapshotMode);
      const activeId = getActiveThreadId();
      const timeoutMs = attached.length ? 75000 : 52000;
      const streamTimeoutMs = attached.length ? 36000 : Math.min(timeoutMs, 25000);
      const fallbackTimeoutMs = attached.length ? 32000 : 22000;
      let token;
      try {
        token = await window.DIARY75.getIdToken(false);
      } catch {
        token = await window.DIARY75.getIdToken(true);
      }
      // Zero-cost recall: use local 96-dim semantic vector in-browser without per-turn /api/friday/embed requests
      const queryVector = null;
      maybeCaptureStudyWeakSpotFromMessage(message);
      const githubCtx = await gatherGithubContextForChat(message);
      const baseLive = captureLiveAwareness();
      const baseRecall = findRelevantPastContext(message, activeId, queryVector);
      const reqPayload = {
        message,
        planner,
        attachments: attached,
        memory: readMemory(),
        memoryMeta: readMemoryMeta(),
        mindState: readConsciousMind(),
        selfModel: smApi?.summarizeSelfModelForPrompt?.(evaluateSelfModelNow(false)?.model) || '',
        liveAwareness: githubCtx.summary ? { ...baseLive, github: githubCtx.summary } : baseLive,
        behaviorProfile: summarizeBehaviorForPrompt(),
        openLoops: getOpenLoops(),
        crossThreadContext: buildCrossThreadContext(activeId),
        relevantPastContext: githubCtx.snippets.length ? [...githubCtx.snippets, ...baseRecall].slice(0, 8) : baseRecall,
        analytics: computeFridayAnalytics(),
        connectors: isSignedIn() ? readConnectors().filter(c => c.enabled).map(c => ({ id: c.id, name: c.name, method: c.method, triggerHint: c.triggerHint })) : [],
        decisionMode: readDecisionMode(),
        localHour: new Date().getHours(),
        voiceMode: wantsSpokenOut,
        history: optimizeHistoryForPrompt(history.slice(-MAX_PROMPT_HISTORY)),
        threadSummary: (() => {
          const baseSum = getActiveThreadSummary();
          const olderInThread = history.length > MAX_PROMPT_HISTORY ? history.slice(0, history.length - MAX_PROMPT_HISTORY) : [];
          let out = olderInThread.length ? buildRollingThreadSummary(baseSum, olderInThread) : baseSum;
          const liveNow = captureLiveAwareness();
          const lr = liveNow.lastUnlockedReward;
          if (lr?.title) {
            const note = `Inner radar: recently unlocked focus keepsake "${lr.title}" (${lr.milestone} session${lr.milestone === 1 ? '' : 's'}).`;
            out = out ? `${out} ${note}`.slice(0, 900) : note;
          }
          const c75 = liveNow.challenge75;
          if (c75?.active) {
            const left = Array.isArray(c75.incompleteRules) && c75.incompleteRules.length ? `; remaining: ${c75.incompleteRules.slice(0, 3).join(', ')}` : '; all done today';
            const cNote = `75 Challenge (active): ${c75.modeName} Day ${c75.currentDay}/75 (${c75.todayDone}/${c75.todayTotal} done${left}).`;
            out = out ? `${out} ${cNote}`.slice(0, 900) : cNote;
          }
          return out;
        })(),
        today: tKey
      };
      const workerTtsReadyNow = Boolean(lastServerStatus?.workerMode && serverVoiceStatus.ttsProvider === 'gemini' && Date.now() >= workerTtsUnsupportedUntil && Date.now() >= workerTtsRateLimitUntil && sharedAudioCtx);
      const canStreamServerTts = Boolean(
        wantsSpokenOut &&
        !liveCallMode &&
        !serverVoiceStatus.elevenLabsConfigured &&
        serverVoiceStatus.ttsProvider !== 'browser' &&
        Date.now() >= workerTtsRateLimitUntil &&
        (!lastServerStatus?.workerMode || workerTtsReadyNow) &&
        navigator.onLine !== false
      );
      if (canStreamServerTts) {
        sentenceTts = createSentenceTtsStreamer(() => {
          if (turnId === activeTurnId && lastStreamedFinalText) speakFridayReply(lastStreamedFinalText, isVoiceTurn, null, true);
        });
        activeSentenceTts = sentenceTts;
      }
      const handleLateSidecar = (sidecar) => {
        if (!sidecar || typeof sidecar !== 'object' || !isSignedIn()) return;
        if (sidecar.mindUpdate) {
          applyMindUpdate(sidecar.mindUpdate, false);
        }
        if (Array.isArray(sidecar.followUps) && sidecar.followUps.length && turnId === activeTurnId) {
          renderFollowUps(sidecar.followUps);
        }
        if (Array.isArray(sidecar.memoryUpdates) && sidecar.memoryUpdates.length) {
          const noted = applyMemoryUpdates(sidecar.memoryUpdates);
          if (noted.length) {
            window.DIARY75Sync?.pushExtrasNow?.();
            if (typeof window.toast === 'function') window.toast(`FRIDAY remembered: ${noted[0]}`);
          }
        }
      };
      typingEl?.setStage('Streaming reply…');
      const runStream = async (tok) => fetchFridayStream(reqPayload, tok, partial => {
        if (turnId !== activeTurnId) return;
        if (typingEl && typingEl.parentNode) { typingEl.remove(); }
        else typingEl?.remove?.();
        if (callModeActive) updateCallCaptions('assistant', partial);
        if (!liveStreamBubbles) {
          liveStreamBubbles = createStreamingBubbles(nowTime());
        }
        liveStreamBubbles.update(partial);
        turnInline?.onStream?.(partial);
        sentenceTts?.pushDelta(partial);
      }, streamTimeoutMs, activeChatAbort?.signal, handleLateSidecar);
      try {
        try {
          result = await runStream(token);
        } catch (streamErr) {
          if (Number(streamErr?.status) === 401 && !liveStreamBubbles) {
            token = await window.DIARY75.getIdToken(true);
            result = await runStream(token);
          } else if (Number(streamErr?.status) === 503 && !liveStreamBubbles && !activeChatAbort?.signal?.aborted) {
            await new Promise(r => setTimeout(r, 400));
            result = await runStream(token);
          } else {
            throw streamErr;
          }
        }
      } catch (err) {
        sentenceTts?.abort();
        if (activeSentenceTts === sentenceTts) activeSentenceTts = null;
        sentenceTts = null;
        const skipFallback =
          err?.name === 'AbortError' ||
          err?.status === 429 ||
          err?.status === 504 ||
          ['rate_limit', 'missing_key', 'invalid_auth', 'no_internet', 'model_unavailable'].includes(err?.errorCode);
        if (!liveStreamBubbles && !skipFallback) {
          typingEl?.setStage('Switching to standard route…');
          logTelemetryEvent({ type: 'api_fallback', from: '/api/friday/stream', to: '/api/friday', errorCode: err?.errorCode || '' });
          try {
            result = await fetchJsonWithTimeout(apiUrl('/api/friday'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify(reqPayload)
            }, fallbackTimeoutMs, activeChatAbort?.signal);
          } catch (fbErr) {
            if (Number(fbErr?.status) === 401) {
              token = await window.DIARY75.getIdToken(true);
              result = await fetchJsonWithTimeout(apiUrl('/api/friday'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify(reqPayload)
              }, fallbackTimeoutMs, activeChatAbort?.signal);
            } else {
              throw fbErr;
            }
          }
        } else {
          if (liveStreamBubbles) {
            liveStreamBubbles.remove();
            liveStreamBubbles = null;
          }
          throw err?.message ? err : Error('Streaming connection dropped. Mind asking again?');
        }
      }
      if (typeof result.reply !== 'string' || !Array.isArray(result.actions)) throw Error('Got a scrambled reply back—mind trying that again?');
    } else if (!result) {
      typingEl?.setStage('Answering locally…');
      await new Promise(r => setTimeout(r, 120));
      result = localFridayReply(message, history);
    }
    if (turnId !== activeTurnId) {
      typingEl?.remove?.();
      sentenceTts?.abort();
      if (activeSentenceTts === sentenceTts) activeSentenceTts = null;
      return;
    }
    typingEl?.remove?.();
    const replyTime = nowTime();
    const validActions = [];
    let skippedInvalid = 0;
    const rawActionsList = (Array.isArray(result.actions) && result.actions.length)
      ? result.actions
      : extractEmbeddedActionBlocks(result.reply);
    const currentPlannerData = window.DIARY75?.getData?.() || {};
    for (const raw of rawActionsList) {
      try {
        const normalized = normalizeClientAction(raw, currentPlannerData);
        validActions.push(window.DIARY75FridayActions.validatePlannerAction(normalized));
      } catch { skippedInvalid++; }
    }
    const isTinyAutoLogAction = a => {
      if (!a || a.op === 'delete') return false;
      if (a.collection === 'wellness' && ['create', 'update'].includes(a.op)) return true;
      if (a.collection === 'habits' && ['create', 'complete'].includes(a.op)) return true;
      if (a.collection === 'alarms' && a.op === 'create') return true;
      if (a.collection === 'focus' && a.op === 'create') return true;
      if (a.collection === 'yearRing' && a.op === 'complete') return true;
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
        undoYearRingSnapshot = typeof window.readYearRing === 'function' ? JSON.parse(JSON.stringify(window.readYearRing())) : null;
        const autoSummary = [];
        const autoHabits = autoLogActions.filter(a => a.collection === 'habits');
        const autoExtras = autoLogActions.filter(a => a.collection === 'wellness' || a.collection === 'alarms');
        const autoFocus = autoLogActions.filter(a => a.collection === 'focus');
        const autoYearRing = autoLogActions.filter(a => a.collection === 'yearRing');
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
        if (autoYearRing.length && window.DIARY75FridayActions.applyYearRingActions && typeof window.saveYearRing === 'function') {
          const yrRes = window.DIARY75FridayActions.applyYearRingActions(undoYearRingSnapshot, autoYearRing, localToday());
          if (yrRes.changes.length) {
            window.saveYearRing(yrRes.state);
            window.renderYearRing2027?.(yrRes.newestIndex);
            yrRes.changes.forEach(c => autoSummary.push(c.title || '2027 Pearl lit'));
          }
        }
        if (autoFocus.length) {
          const sp = autoFocus[0];
          if (window.DIARY75?.startFocusSprint) {
            window.DIARY75.startFocusSprint(sp.title || 'Focus sprint', sp.minutes || 25);
          } else if (window.DIARY75?.openFocusTimer) {
            window.DIARY75.openFocusTimer(sp.title || 'Focus sprint', 'sprint', 'sprint', sp.minutes || 25);
          }
          autoSummary.push(`focus sprint (${sp.minutes || 25}m: "${sp.title || 'Focus'}")`);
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

    const cleanServerReply = String(result.reply || '')
      .replace(/```(?:json)?\s*\{\s*"actions"\s*:[\s\S]*?```/gi, '')
      .trim() || String(result.reply || '');
    const remembered = applyMemoryUpdates(result.memoryUpdates || []);
    applyMindUpdate(result.mindUpdate || null, true);
    const memNote = remembered.length ? `\n\n_Memory synced: ${remembered.join(' · ')}_` : '';
    const finalReply = (skippedInvalid
      ? `${cleanServerReply}\n\n(${skippedInvalid} malformed proposed action${skippedInvalid === 1 ? ' was' : 's'} skipped for safety.)`
      : cleanServerReply) + memNote + autoLogNote;
    if (liveStreamBubbles) {
      liveStreamBubbles.finalize(finalReply);
    } else {
      bubble('FRIDAY', finalReply, replyTime);
    }
    if (callModeActive) {
      updateCallCaptions('assistant', cleanServerReply);
      recordCallTurn('assistant', cleanServerReply);
    }
    lastStreamedFinalText = cleanServerReply;
    const handledBySentenceStream = sentenceTts ? sentenceTts.finish(cleanServerReply) : false;
    if (!handledBySentenceStream) {
      speakFridayReply(cleanServerReply, isVoiceTurn);
    }
    renderFollowUps(result.followUps || []);
    history.push({ role: 'assistant', text: finalReply, time: replyTime });
    saveHistory(history);
    window.DIARY75Sync?.pushExtrasNow?.();
    pending = approvalActions.length ? approvalActions : null;
    renderProposal(approvalActions);
    if (!approvalActions.length && !autoLogNote && replySuggestsPendingApproval(cleanServerReply)) {
      renderFallbackApprovalExtractorBar(cleanServerReply);
    }
    turnInline?.onFinal?.({
      reply: finalReply,
      cleanReply: cleanServerReply,
      actions: approvalActions,
      autoLogNote
    });
  } catch (error) {
    typingEl?.remove?.();
    if (activeSentenceTts === sentenceTts) activeSentenceTts = null;
    if (turnId !== activeTurnId) return;
    const errCodes = window.DIARY75FridayPersona?.ERROR_CODES || {};
    const code = error?.errorCode
      || (navigator.onLine === false ? (errCodes.NO_INTERNET || 'no_internet')
        : error?.status === 429 ? (errCodes.RATE_LIMIT || 'rate_limit')
        : error?.status === 401 ? (errCodes.EXPIRED_TOKEN || 'expired_token')
        : error?.status === 403 ? (errCodes.INVALID_AUTH || 'invalid_auth')
        : error?.name === 'AbortError' ? (errCodes.SERVER_UNAVAILABLE || 'server_unavailable')
        : (errCodes.SERVER_UNAVAILABLE || 'server_unavailable'));
    const rawErr = String(error?.message || '').trim();
    logTelemetryEvent({
      type: 'api_error',
      route: '/api/friday',
      status: Number(error?.status) || 0,
      errorCode: code,
      reason: error?.errorReason || '',
    });
    const isOriginDenied = error?.errorReason === 'origin_not_allowed' || (Number(error?.status) === 403 && /origin not allowed/i.test(rawErr));
    const categoryLabel = isOriginDenied
      ? 'Origin not allowed'
      : (code === (errCodes.EXPIRED_TOKEN || 'expired_token') || code === (errCodes.INVALID_AUTH || 'invalid_auth'))
        ? 'Authentication failure'
        : code === (errCodes.VOICE_FAILURE || 'voice_failure')
          ? 'Live voice provider failure'
          : code === (errCodes.MALFORMED_RESPONSE || 'malformed_response')
            ? 'Invalid server response'
            : /websocket/i.test(rawErr)
              ? 'WebSocket connection failure'
              : (code === (errCodes.SERVER_UNAVAILABLE || 'server_unavailable') || code === (errCodes.NO_INTERNET || 'no_internet'))
                ? 'Backend unavailable'
                : 'Connection issue';
    const diagnosticText = rawErr || `Technical error (${code}). Request did not complete.`;
    const statusLabel = `[Connection issue · ${code}] ${categoryLabel}: ${diagnosticText}`;
    const errTime = nowTime();
    bubble('FRIDAY', statusLabel, errTime);
    history.push({ role: 'assistant', text: statusLabel, time: errTime });
    saveHistory(history);
    if (callModeActive) updateCallState('idle', `${categoryLabel}: ${diagnosticText}`);
    turnInline?.onError?.(statusLabel);
    window.toast?.(`FRIDAY ${categoryLabel.toLowerCase()} (${code}): ${diagnosticText.slice(0, 120)}`);
  } finally {
    if (turnId === activeTurnId) {
      isSending = false;
      activeChatAbort = null;
      activeSentenceTts = null;
      if (button) { button.disabled = false; button.textContent = 'Send'; button.classList.remove('is-stopping'); }
      if (qbutton) { qbutton.disabled = false; qbutton.textContent = 'Send'; qbutton.classList.remove('is-stopping'); }
      if (callModeActive) syncVoiceControlsUI();
      renderFridayContext();
    }
  }
});

async function fetchFridayStream(payload, token, onDelta, timeoutMs = 52000, externalSignal = null, onSidecar = null) {
  const errCodes = window.DIARY75FridayPersona?.ERROR_CODES || {};
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort(externalSignal?.reason || new Error('Request cancelled.'));
  if (externalSignal) {
    if (externalSignal.aborted) onExternalAbort();
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => {
    const tErr = new Error('FRIDAY stream timed out.');
    tErr.errorCode = errCodes.SERVER_UNAVAILABLE || 'server_unavailable';
    controller.abort(tErr);
  }, timeoutMs);
  try {
    const res = await fetch(apiUrl('/api/friday/stream'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const err = new Error(errBody.error || `HTTP ${res.status}`);
      err.status = res.status;
      err.errorCode = errBody.errorCode || (res.status === 429 ? (errCodes.RATE_LIMIT || 'rate_limit') : res.status === 401 ? (errCodes.EXPIRED_TOKEN || 'expired_token') : res.status === 403 ? (errCodes.INVALID_AUTH || 'invalid_auth') : res.status >= 500 ? (errCodes.SERVER_UNAVAILABLE || 'server_unavailable') : (errCodes.MALFORMED_RESPONSE || 'malformed_response'));
      err.errorReason = errBody.reason || (res.status === 403 && /origin not allowed/i.test(err.message) ? 'origin_not_allowed' : '');
      err.retryable = Boolean(errBody.retryable);
      throw err;
    }
    const reader = res.body?.getReader();
    if (!reader) throw new Error('No stream body');
    const decoder = new TextDecoder();
    let buffer = '';
    let result = null;
    let accumulated = '';
    let currentEvent = 'message';
    const drainSidecarInBackground = () => {
      const sidecarTimer = setTimeout(() => {
        try { reader.cancel(); } catch {}
      }, 5000);
      (async () => {
        try {
          while (!externalSignal?.aborted) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed) { currentEvent = 'message'; continue; }
              if (trimmed.startsWith(':')) continue;
              if (trimmed.startsWith('event:')) {
                currentEvent = trimmed.slice(6).trim();
                continue;
              }
              if (trimmed.startsWith('data:')) {
                const raw = trimmed.slice(5).trim();
                if (!raw) continue;
                let data;
                try { data = JSON.parse(raw); } catch { continue; }
                if (currentEvent === 'sidecar' && typeof onSidecar === 'function') {
                  onSidecar(data);
                }
              }
            }
          }
        } catch {}
        finally { clearTimeout(sidecarTimer); }
      })();
    };
    const MAX_SSE_BUFFER_BYTES = 262144;
    const processClientSseLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed) { currentEvent = 'message'; return null; }
      if (trimmed.startsWith(':')) return null;
      if (trimmed.startsWith('event:')) {
        currentEvent = trimmed.slice(6).trim();
        return null;
      }
      if (trimmed.startsWith('data:')) {
        const raw = trimmed.slice(5).trim();
        if (!raw || raw === '[DONE]') return null;
        let data;
        try {
          data = JSON.parse(raw);
        } catch {
          logTelemetryEvent({ type: 'stream_recovery', detail: 'skipped_malformed_sse_frame' });
          return null;
        }
        if (currentEvent === 'error' || data.error) {
          const sErr = new Error(data.error || 'Streaming error');
          sErr.errorCode = data.errorCode || (errCodes.SERVER_UNAVAILABLE || 'server_unavailable');
          sErr.retryable = Boolean(data.retryable);
          throw sErr;
        }
        if (currentEvent === 'sidecar' && typeof onSidecar === 'function') {
          onSidecar(data);
        } else if (currentEvent === 'result' || typeof data.reply === 'string') {
          if (typeof data.reply === 'string') {
            result = data;
            if (data.twoPass) {
              drainSidecarInBackground();
              return result;
            }
          }
        } else if (typeof data.text === 'string' && data.text) {
          accumulated += data.text;
          onDelta(accumulated);
        }
      }
      return null;
    };
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        if (buffer.trim()) {
          logTelemetryEvent({ type: 'sse_trailing_flush', bytes: buffer.length });
          const trailingRes = processClientSseLine(buffer);
          buffer = '';
          if (trailingRes) return trailingRes;
        }
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      if (buffer.length > MAX_SSE_BUFFER_BYTES) {
        logTelemetryEvent({ type: 'stream_recovery', detail: 'sse_buffer_cap_exceeded' });
        const bErr = new Error('Stream payload exceeded safe buffer limit.');
        bErr.errorCode = errCodes.MALFORMED_RESPONSE || 'malformed_response';
        bErr.retryable = true;
        try { reader.cancel(); } catch {}
        throw bErr;
      }
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        const earlyRes = processClientSseLine(line);
        if (earlyRes) return earlyRes;
      }
    }
    if (result) return result;
    if (accumulated.trim()) return { reply: accumulated.trim(), actions: [], memoryUpdates: [], followUps: [] };
    throw new Error('Stream ended without reply.');
  } finally {
    clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
  }
}

async function applySelectedActions(selected, opts = {}) {
  if (!selected.length) return;
  const destructive = selected.some(a => a.op === 'delete');
  const summary = selected.map(a => `${a.op} ${a.collection}: ${a.title || a.id}`).join('\n');
  const skipConfirm = Boolean(opts?.skipConfirm && !destructive);
  const ok = skipConfirm
    ? true
    : (window.diaryConfirm
      ? await window.diaryConfirm(`Apply these changes to your planner?\n\n${summary}${destructive ? '\n\nThis includes deletion(s).' : ''}`, { title: 'Approve FRIDAY changes', confirmLabel: 'Apply' })
      : confirm(`Apply these changes to your planner?\n\n${summary}${destructive ? '\n\nThis includes deletion(s).' : ''}`));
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
    undoYearRingSnapshot = typeof window.readYearRing === 'function' ? JSON.parse(JSON.stringify(window.readYearRing())) : null;
    const extraCollections = ['wellness', 'timetable', 'studyDecks', 'alarms', 'focus', 'yearRing'];
    const habitActions = selected.filter(a => a.collection === 'habits');
    const focusActions = selected.filter(a => a.collection === 'focus');
    const yearRingActions = selected.filter(a => a.collection === 'yearRing');
    const extraActions = selected.filter(a => extraCollections.includes(a.collection) && a.collection !== 'focus' && a.collection !== 'yearRing');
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
    if (yearRingActions.length && window.DIARY75FridayActions.applyYearRingActions && typeof window.saveYearRing === 'function') {
      const yrRes = window.DIARY75FridayActions.applyYearRingActions(undoYearRingSnapshot, yearRingActions, localToday());
      if (yrRes.changes.length) {
        window.saveYearRing(yrRes.state);
        window.renderYearRing2027?.(yrRes.newestIndex);
        extraChanges.push(...yrRes.changes);
      }
    }
    for (const sp of focusActions) {
      if (window.DIARY75?.startFocusSprint) {
        window.DIARY75.startFocusSprint(sp.title || 'Focus sprint', sp.minutes || 25);
      } else if (window.DIARY75?.openFocusTimer) {
        window.DIARY75.openFocusTimer(sp.title || 'Focus sprint', 'sprint', 'sprint', sp.minutes || 25);
      }
      extraChanges.push({ op: 'created', collection: 'focus', id: 'sprint', title: `Focus sprint (${sp.minutes || 25}m: "${sp.title || 'Focus'}")` });
    }
    const SYNCED_COLLECTIONS = ['tasks', 'events', 'assessments', 'journal', 'goals', 'workouts', 'resources'];
    if (nonHabitActions.length) {
      window.DIARY75.replaceData(result.data);
      for (const c of result.changes) {
        if (c.op === 'deleted' && SYNCED_COLLECTIONS.includes(c.collection)) {
          window.dispatchEvent(new CustomEvent('diary75:item-deleted', { detail: { collection: c.collection, id: c.id } }));
        }
      }
    }
    window.dispatchEvent(new CustomEvent('diary75:data-changed'));
    // Verify applied changes & updated field values against live planner data
    const live = window.DIARY75.getData();
    const verifiedPlanner = result.changes.filter((c) => {
      const list = live[c.collection] || [];
      if (c.op === 'deleted') return !list.some(x => x.id === c.id);
      const found = list.find(x => x.id === c.id);
      if (!found) return false;
      if (c.op === 'completed') return c.collection === 'goals' ? found.progress === 100 : Boolean(found.done);
      const src = nonHabitActions.find(a => a.op === 'update' && a.collection === c.collection && a.id === c.id);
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
    const doneMsg = verifiedTotal === totalChanges
      ? `Done and verified (${verifiedTotal}/${totalChanges} saved to your planner). You can undo this batch anytime with one tap.`
      : `Applied ${totalChanges} change(s), verified ${verifiedTotal}/${totalChanges}. Please refresh or review your planner before continuing.`;
    const doneTime = nowTime();
    bubble('FRIDAY', doneMsg, doneTime);
    const doneHist = readHistory();
    doneHist.push({ role: 'assistant', text: doneMsg, time: doneTime });
    saveHistory(doneHist);
    window.DIARY75Sync?.pushExtrasNow?.();
    recordProposalFeedback(selected, 'approved');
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
    if (undoYearRingSnapshot && typeof window.saveYearRing === 'function') {
      try { window.saveYearRing(undoYearRingSnapshot); window.renderYearRing2027?.(-1); } catch {}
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
  applySelectedActions(selected, { skipConfirm: true });
});

$f('fridayQuickApply')?.addEventListener('click', () => {
  if (!pending?.length) return;
  const checks = [...document.querySelectorAll('.quick-proposal-check')];
  const selected = checks.length
    ? pending.filter((_, i) => checks[i]?.checked)
    : pending;
  applySelectedActions(selected, { skipConfirm: true });
});

$f('fridayQuickCancel')?.addEventListener('click', () => {
  if (pending?.length) recordProposalFeedback(pending, 'dismissed');
  pending = null;
  renderProposal([]);
  bubble('FRIDAY', 'No changes made.');
});

$f('fridayQuickForm')?.addEventListener('submit', e => {
  e.preventDefault();
  const qp = $f('fridayQuickPrompt');
  const text = qp?.value.trim() || '';
  if (isSending) {
    if (activeChatAbort) { try { activeChatAbort.abort(); } catch {} activeChatAbort = null; }
    activeSentenceTts?.abort?.();
    activeSentenceTts = null;
    removeAllTypingBubbles();
    isSending = false;
    const button = $f('fridaySend'), qbutton = $f('fridayQuickSend');
    if (button) { button.disabled = false; button.textContent = 'Send'; button.classList.remove('is-stopping'); }
    if (qbutton) { qbutton.disabled = false; qbutton.textContent = 'Send'; qbutton.classList.remove('is-stopping'); }
    if (!text) return;
  }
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
  if (pending?.length) recordProposalFeedback(pending, 'dismissed');
  pending = null;
  renderProposal([]);
  bubble('FRIDAY', 'No changes made.');
});

$f('fridayUndo')?.addEventListener('click', async () => {
  if (!undoSnapshot && !undoHabitsSnapshot && !undoExtrasSnapshot && !undoYearRingSnapshot) return;
  const ok = window.diaryConfirm
    ? await window.diaryConfirm('Undo the last FRIDAY change batch?', { title: 'Undo FRIDAY changes', confirmLabel: 'Undo' })
    : false;
  if (!ok) return;
  if (undoSnapshot) {
    const current = snapshot();
    const prev = undoSnapshot;
    window.DIARY75.replaceData(prev);
    // Clear tombstones for items restored by undo so next cloud sync preserves them.
    for (const col of ['tasks', 'events', 'assessments', 'journal', 'goals', 'workouts', 'resources']) {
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
  if (undoYearRingSnapshot && typeof window.saveYearRing === 'function') {
    window.saveYearRing(undoYearRingSnapshot);
    window.renderYearRing2027?.(-1);
    window.dispatchEvent(new CustomEvent('diary75:data-changed'));
  }
  recordUndoFeedback(1);
  undoSnapshot = null;
  undoHabitsSnapshot = null;
  undoExtrasSnapshot = null;
  undoYearRingSnapshot = null;
  lastUndoLabel = '';
  if ($f('fridayUndo')) {
    $f('fridayUndo').disabled = true;
    $f('fridayUndo').textContent = '↶ Undo last FRIDAY change';
  }
  bubble('FRIDAY', 'The last approved change batch has been undone.');
});

$f('fridayWebSearchBtn')?.addEventListener('click', async () => {
  if (isSending) return;
  if (isWorkerRouteUnsupported('search')) {
    window.toast?.('Live web search is unavailable in Cloudflare Worker free mode.');
    return;
  }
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
  const turnId = ++activeTurnId;
  if (activeChatAbort) { try { activeChatAbort.abort(); } catch {} }
  activeChatAbort = new AbortController();
  isSending = true;
  const webBtn = $f('fridayWebSearchBtn');
  const sendBtn = $f('fridaySend');
  const qSendBtn = $f('fridayQuickSend');
  if (webBtn) { webBtn.disabled = true; webBtn.textContent = 'Searching…'; }
  if (sendBtn) sendBtn.disabled = true;
  if (qSendBtn) qSendBtn.disabled = true;
  const userTime = nowTime();
  bubble('YOU', `⊕ Web: ${query}`, userTime);
  const history = readHistory();
  history.push({ role: 'user', text: `⊕ Web: ${query}`, time: userTime });
  saveHistory(history);
  if (input) { input.value = ''; input.style.height = 'auto'; }
  const typingEl = showTypingBubble();
  try {
    const city = window.DIARY75Companion?.getNextPrayer?.()?.city || '';
    const depth = /research|compare|deep dive|evaluate|pros and cons|vs\.?|versus|sources?|cite|best .* for|analyze|breakdown|literature|https?:\/\//i.test(query) ? 'deep' : 'quick';
    const researchHistory = readHistory().slice(-4);
    const researchMemory = readMemory().slice(0, 12);
    const doSearch = async (refresh) => {
      const token = await window.DIARY75.getIdToken(refresh);
      return fetchJsonWithTimeout(apiUrl('/api/friday/search'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ query, today: localToday(), city, depth, history: researchHistory, memory: researchMemory }),
      }, 45000, activeChatAbort?.signal);
    };
    let data;
    try {
      data = await doSearch(false);
    } catch (e) {
      if (Number(e?.status) === 401) data = await doSearch(true);
      else throw e;
    }
    if (typingEl?.parentNode) typingEl.remove();
    if (turnId !== activeTurnId) return;
    const replyTime = nowTime();
    const searchNote = Array.isArray(data.queries) && data.queries.length
      ? `\n\n_Researched: ${data.queries.slice(0, 4).join(' · ')}_`
      : '';
    const fullReply = `${data.reply}${searchNote}`;
    bubble('FRIDAY', fullReply, replyTime, data.sources || []);
    renderFollowUps(data.followUps || []);
    const updated = readHistory();
    updated.push({ role: 'assistant', text: data.reply, time: replyTime });
    saveHistory(updated);
    speakFridayReply(data.reply, false);
  } catch (err) {
    typingEl?.remove?.();
    if (turnId !== activeTurnId) return;
    const code = err?.errorCode || (navigator.onLine === false ? 'no_internet' : 'server_unavailable');
    logTelemetryEvent({ type: 'api_error', route: '/api/friday/search', status: Number(err?.status) || 0, errorCode: code, reason: err?.errorReason || '' });
    const errText = `[Web search error · ${code}] ${err?.message || 'Search request did not complete.'}`;
    const errTime = nowTime();
    bubble('FRIDAY', errText, errTime);
    const updated = readHistory();
    updated.push({ role: 'assistant', text: errText, time: errTime });
    saveHistory(updated);
  } finally {
    if (turnId === activeTurnId) {
      isSending = false;
      activeChatAbort = null;
      if (webBtn) { webBtn.disabled = false; webBtn.textContent = '⊕ Web'; }
      if (sendBtn) sendBtn.disabled = false;
      if (qSendBtn) qSendBtn.disabled = false;
    }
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
      kicker: 'FRIDAY bestie check-in',
      text: 'Zero workouts and zero focus timers all week—my verdict? Don\'t aim for an hour, let\'s steal one 20-minute reset today.',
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
      kicker: 'FRIDAY blunt pitch',
      text: `${a.stalledGoals} stalled goals & ${a.overdueCount} overdue tasks is mostly guilt-clutter at this point—let me sweep it so only your Top 3 breathe.`,
      actionLabel: '🧹 1-tap Weekly triage',
      showTriage: false,
      onAction: () => runOneTapWeeklyTriage()
    };
  }

  const hr = now.getHours();
  if (hr >= 0 && hr <= 4) {
    return {
      id: `night_guard_${localToday()}`,
      kicker: 'Late-night comms',
      text: 'Past midnight radar: wrap whatever one critical thing you are finishing and let me guard your sleep window—tomorrow needs your brain intact.',
      actionLabel: 'Save 15m wrap-up',
      showTriage: false,
      onAction: () => {
        window.DIARY75Friday?.askPrompt?.("It's past midnight right now. Help me cleanly park whatever is still half-done for tomorrow morning so I can shut down guilt-free.");
      }
    };
  }

  const doneToday = (data.tasks || []).filter(t => t.done && t.date === localToday());
  if (doneToday.length >= 2) {
    return {
      id: `momentum_${localToday()}_${doneToday.length >= 4 ? 'high' : 'mid'}`,
      kicker: `Momentum · ${doneToday.length} knocked out today`,
      text: `Look at you clearing ${doneToday.length} tasks already (latest: "${String(doneToday[doneToday.length - 1].title || '').slice(0, 38)}"). Want to call the next highest-leverage move or lock in a break?`,
      actionLabel: 'Pick next move',
      showTriage: false,
      onAction: () => window.DIARY75Friday?.askPrompt?.("I've already knocked out several tasks today—tell me if I should push one more priority or protect recovery.")
    };
  }

  const mind = readConsciousMind();
  if (mind.unfinishedConcern && mind.lastTurnAt && Date.now() - mind.lastTurnAt < 48 * 3600000) {
    return {
      id: `mind_concern_${localToday()}`,
      kicker: 'FRIDAY continuity check',
      text: `Quiet check-in on what I've been watching for you: ${mind.unfinishedConcern}. Ready to tackle a clean 20-minute bite?`,
      actionLabel: 'Handle it together',
      showTriage: a.stalledGoals >= 2,
      onAction: () => window.DIARY75Friday?.askPrompt?.(`Let's check on this unfinished concern you noticed: ${mind.unfinishedConcern}`)
    };
  }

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
  bubble('FRIDAY', `Here is your **1-tap Weekly Triage** plan:\n${notes.map(n => `• ${n}`).join('\n')}\n\nUncheck anything you want to keep as-is, then tap **Approve all** right here or below.`);
  renderProposal(actions);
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
window.addEventListener('diary75:focus-reward-unlocked', (e) => {
  const reward = e?.detail?.reward;
  const progress = e?.detail?.progress;
  if (!reward?.title) return;
  const nextLine = progress?.next
    ? ` Only ${progress.next.remaining} more session${progress.next.remaining === 1 ? '' : 's'} until ${progress.next.title}.`
    : ' You have collected all 8 keepsakes.';
  const announceMsg = `Unlocked a new keepsake: **${reward.title}** (${reward.milestone} focus session${reward.milestone === 1 ? '' : 's'}).${nextLine}`;
  const spokenMsg = `Well done — you just unlocked the ${reward.title} keepsake.${nextLine}`;
  if (typeof pushLiveEvent === 'function') pushLiveEvent(`Unlocked focus keepsake: ${reward.title}`);
  if (isSignedIn()) {
    const mind = readConsciousMind();
    mind.lastRewardUnlocked = {
      id: reward.id,
      title: reward.title,
      milestone: reward.milestone,
      note: reward.note || '',
      unlockedAt: Date.now()
    };
    mind.noticedPatterns = [
      `Earned ${reward.title} keepsake (${progress?.totalSessions || reward.milestone} focus sessions)`,
      ...(mind.noticedPatterns || []).filter(p => !p.includes(reward.title))
    ].slice(0, 5);
    saveConsciousMind(mind, false);
    const t = nowTime();
    bubble('FRIDAY', announceMsg, t);
    const hist = readHistory();
    hist.push({ role: 'assistant', text: announceMsg, time: t });
    saveHistory(hist);
  }
  if (callModeActive) {
    updateCallCaptions('assistant', spokenMsg);
    recordCallTurn('assistant', spokenMsg);
  }
  if (callModeActive || talkLoopActive || isSpeakEnabled()) {
    speakFridayReply(spokenMsg, callModeActive || talkLoopActive);
  }
  if (typeof renderFridayContext === 'function') renderFridayContext();
});
setInterval(() => {
  renderProactiveNudge();
  checkProactivePrayerToast();
}, 90000);
setTimeout(checkProactivePrayerToast, 4000);

/* ===== Desktop Out-of-App Wake URL Handler (?wake=call or ?wake=talk) ===== */
function handleWakeDeepLink() {
  const params = new URLSearchParams(location.search);
  const wakeAction = params.get('wake');
  if (!wakeAction) return;
  // Clean URL immediately so refreshing doesn't re-trigger
  try {
    const cleanUrl = location.pathname + location.hash;
    history.replaceState({}, document.title, cleanUrl);
  } catch {}

  const waitForAuthReady = () => new Promise((resolve) => {
    if (isSignedIn()) { resolve(true); return; }
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('diary75:auth-changed', onAuth);
      clearTimeout(t);
      resolve(ok);
    };
    const onAuth = () => { if (isSignedIn()) finish(true); };
    const t = setTimeout(() => finish(isSignedIn()), 4000);
    window.addEventListener('diary75:auth-changed', onAuth);
  });

  const initWakeApp = async () => {
    const authed = await waitForAuthReady();
    if (!authed) {
      window.go?.('friday');
      window.toast?.('Sign in first to connect FRIDAY.');
      return;
    }
    window.go?.('friday');
    if (wakeAction === 'call') {
      setTimeout(() => {
        if (typeof openCallMode === 'function') openCallMode();
      }, 200);
    } else if (wakeAction === 'talk') {
      setTimeout(() => {
        if (typeof handleTalkToggle === 'function') {
          talkLoopActive = false;
          handleTalkToggle();
        }
      }, 200);
    }
  };

  if (document.readyState === 'complete') {
    initWakeApp();
  } else {
    window.addEventListener('load', () => initWakeApp());
  }
}
handleWakeDeepLink();

/* ===== Settings: FRIDAY Voice Engine, VAD Sensitivity & Wake Shortcuts ===== */
function populateVoicePickers() {
  const enSel = $f('fridayBrowserVoiceSelect');
  const arSel = $f('fridayArabicVoiceSelect');
  if (!enSel && !arSel) return;
  const prefs = readVoicePrefs();
  const voices = typeof window.speechSynthesis !== 'undefined' ? (window.speechSynthesis.getVoices() || []) : [];
  const sortVoices = (arr) => arr.slice().sort((a, b) => {
    const agb = /en[-_]gb/i.test(String(a.lang || '')) ? 0 : 1;
    const bgb = /en[-_]gb/i.test(String(b.lang || '')) ? 0 : 1;
    if (agb !== bgb) return agb - bgb;
    return String(a.name || '').localeCompare(String(b.name || ''));
  });
  const rebuild = (sel, items, selectedVal, defaultLabel) => {
    if (!sel) return;
    const sig = `${defaultLabel}|${items.map(v => `${v.name}:${v.lang}`).join('|')}`;
    if (sel.dataset.voiceSig !== sig) {
      sel.dataset.voiceSig = sig;
      sel.innerHTML = '';
      const def = document.createElement('option');
      def.value = '';
      def.textContent = defaultLabel;
      sel.appendChild(def);
      items.forEach(v => {
        const opt = document.createElement('option');
        opt.value = v.name;
        opt.textContent = `${v.name} (${v.lang}${v.localService ? ' · device' : ' · cloud'})`;
        sel.appendChild(opt);
      });
    }
    if (selectedVal && !Array.from(sel.options).some(o => o.value === selectedVal)) {
      const missing = document.createElement('option');
      missing.value = selectedVal;
      missing.textContent = `${selectedVal} (saved · unavailable on this device)`;
      sel.appendChild(missing);
    }
    if (sel.value !== selectedVal) sel.value = selectedVal;
  };
  const enVoices = sortVoices(voices.filter(v => /^en/i.test(String(v?.lang || ''))));
  const arVoices = sortVoices(voices.filter(v => /^ar/i.test(String(v?.lang || ''))));
  rebuild(enSel, enVoices, prefs.browserVoiceName, 'Auto-lock best British feminine voice');
  rebuild(arSel, arVoices, prefs.arabicBrowserVoiceName, 'Auto-lock best Arabic feminine voice');
}
if (typeof window.speechSynthesis !== 'undefined') {
  try { window.speechSynthesis.addEventListener?.('voiceschanged', () => populateVoicePickers()); } catch {}
}

$f('fridayStudioVoiceSelect')?.addEventListener('change', (e) => {
  const val = normalizeStudioVoice(e.target?.value);
  if (!isSignedIn()) { window.toast?.('Sign in first to save FRIDAY’s voice.'); return; }
  saveVoicePrefs({ voice: val });
  window.toast?.(`FRIDAY studio voice locked to ${val}.`);
});
$f('fridayBrowserVoiceSelect')?.addEventListener('change', (e) => {
  if (!isSignedIn()) { window.toast?.('Sign in first to save fallback voice.'); return; }
  const val = normalizeVoiceName(e.target?.value);
  saveVoicePrefs({ browserVoiceName: val });
  window.toast?.(val ? `English backup voice locked to ${val}.` : 'English backup voice set to auto-lock.');
});
$f('fridayArabicVoiceSelect')?.addEventListener('change', (e) => {
  if (!isSignedIn()) { window.toast?.('Sign in first to save Arabic fallback voice.'); return; }
  const val = normalizeVoiceName(e.target?.value);
  saveVoicePrefs({ arabicBrowserVoiceName: val });
  window.toast?.(val ? `Arabic backup voice locked to ${val}.` : 'Arabic backup voice set to auto-lock.');
});
$f('fridayLockVoiceTone')?.addEventListener('change', (e) => {
  if (!isSignedIn()) { window.toast?.('Sign in first to save tone lock.'); return; }
  const locked = Boolean(e.target?.checked);
  saveVoicePrefs({ lockToneStyle: locked });
  window.toast?.(locked ? 'Voice tone locked across all modes.' : 'Voice tone now shifts subtly with mode.');
});
$f('fridayTestVoiceBtn')?.addEventListener('click', () => {
  window.DIARY75Friday?.testVoice?.();
});
$f('fridayVadSensitivity')?.addEventListener('change', (e) => {
  const val = normalizeVadSensitivity(e.target?.value);
  if (!isSignedIn()) {
    window.toast?.('Sign in first to save voice sensitivity.');
    return;
  }
  saveVoicePrefs({ vadSensitivity: val });
  window.toast?.(`Interruption sensitivity set to ${val}.`);
});
$f('fridayCopyCallWakeBtn')?.addEventListener('click', () => {
  window.DIARY75Friday?.copyWakeLink?.('call');
});
$f('fridayCopyTalkWakeBtn')?.addEventListener('click', () => {
  window.DIARY75Friday?.copyWakeLink?.('talk');
});
$f('fridayOpenCallFromSettingsBtn')?.addEventListener('click', () => {
  openCallMode();
});
populateVoicePickers();
updateVoiceProviderStatus();

/* ===== Local Vector Indexing + Automated Cron Alerts + Custom API Connectors ===== */
const cronPrefsKey = () => `diary75_friday_crons_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const cronRunLogKey = () => `diary75_friday_cron_log_${window.DIARY75?.getUid?.() || 'signed-out'}`;
const connectorsKey = () => `diary75_friday_connectors_${window.DIARY75?.getUid?.() || 'signed-out'}`;

function readCronPrefs() {
  const defaults = { morning: true, deadlines: true, wellness: true, night: true };
  if (!isSignedIn()) return defaults;
  try {
    const raw = JSON.parse(localStorage.getItem(cronPrefsKey()) || '{}');
    return {
      morning: raw.morning !== false,
      deadlines: raw.deadlines !== false,
      wellness: raw.wellness !== false,
      night: raw.night !== false
    };
  } catch {
    return defaults;
  }
}

function saveCronPrefs(next) {
  if (!isSignedIn()) return;
  const merged = { ...readCronPrefs(), ...(next || {}) };
  try { localStorage.setItem(cronPrefsKey(), JSON.stringify(merged)); } catch {}
  return merged;
}

function readCronRunLog() {
  if (!isSignedIn()) return {};
  try {
    const raw = JSON.parse(localStorage.getItem(cronRunLogKey()) || '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

function saveCronRunLog(log) {
  if (!isSignedIn()) return;
  const now = Date.now();
  const pruned = Object.fromEntries(
    Object.entries(log || {}).filter(([, ts]) => now - Number(ts) < 7 * 86400000)
  );
  try { localStorage.setItem(cronRunLogKey(), JSON.stringify(pruned)); } catch {}
}

function readConnectors() {
  if (!isSignedIn()) return [];
  try {
    const raw = JSON.parse(localStorage.getItem(connectorsKey()) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(c => c && typeof c.name === 'string' && typeof c.url === 'string' && /^https:\/\//i.test(c.url))
      .slice(0, 20)
      .map(c => ({
        id: String(c.id || `conn_${Math.random().toString(36).slice(2, 8)}`).slice(0, 48),
        name: String(c.name || '').trim().slice(0, 48),
        url: String(c.url || '').trim().slice(0, 400),
        method: String(c.method || 'POST').toUpperCase() === 'GET' ? 'GET' : 'POST',
        triggerHint: String(c.triggerHint || '').trim().slice(0, 60),
        authToken: String(c.authToken || '').trim().slice(0, 400),
        enabled: c.enabled !== false,
        lastRunAt: Number(c.lastRunAt) || 0,
        lastStatus: String(c.lastStatus || '').slice(0, 80)
      }));
  } catch {
    return [];
  }
}

function saveConnectors(list) {
  if (!isSignedIn()) return [];
  const clean = (Array.isArray(list) ? list : [])
    .filter(c => c && typeof c.name === 'string' && typeof c.url === 'string' && /^https:\/\//i.test(c.url))
    .slice(0, 20);
  try { localStorage.setItem(connectorsKey(), JSON.stringify(clean)); } catch {}
  renderConnectorsList();
  return clean;
}

function renderConnectorsList() {
  const host = $f('fridayConnectorList');
  if (!host) return;
  if (!isSignedIn()) {
    host.innerHTML = '<div class="sub">Sign in to manage custom workflow connectors.</div>';
    return;
  }
  const connectorsBlocked = isWorkerRouteUnsupported('connectors');
  const list = readConnectors();
  const noticeHtml = connectorsBlocked
    ? '<div class="taskmeta" style="margin-bottom:6px">Server webhook proxy is disabled in Cloudflare Worker free mode.</div>'
    : '';
  if (!list.length) {
    host.innerHTML = `${noticeHtml}<div class="sub">No custom API connectors configured yet.</div>`;
    return;
  }
  host.innerHTML = noticeHtml + list.map((c) => {
    let hostLabel = c.url;
    try { hostLabel = new URL(c.url).hostname; } catch {}
    const statusLine = c.lastStatus ? ` · ${escapeText(c.lastStatus)}` : '';
    const hintLine = c.triggerHint ? ` · say "${escapeText(c.triggerHint)}"` : '';
    return `
      <div class="row between" style="gap:8px;padding:8px 10px;border:1px solid var(--border);border-radius:10px;background:var(--surface-2,transparent)">
        <div style="min-width:0;flex:1">
          <div style="font-weight:600;font-size:13px">${escapeText(c.name)} <span class="taskmeta">(${escapeText(c.method)} · ${escapeText(hostLabel)})</span></div>
          <div class="taskmeta" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${c.enabled ? 'Active' : 'Paused'}${hintLine}${statusLine}</div>
        </div>
        <div class="row" style="gap:6px">
          <button type="button" class="btn small ghost" data-conn-action="test" data-conn-id="${escapeText(c.id)}"${connectorsBlocked ? ' disabled title="Requires configured server or Worker"' : ''}>Test</button>
          <button type="button" class="btn small soft" data-conn-action="run" data-conn-id="${escapeText(c.id)}"${connectorsBlocked ? ' disabled title="Requires configured server or Worker"' : ''}>Run</button>
          <button type="button" class="btn small ghost" data-conn-action="delete" data-conn-id="${escapeText(c.id)}">Remove</button>
        </div>
      </div>`;
  }).join('');
}

async function runWorkflowConnector(idOrName, extraContext = {}) {
  if (!isSignedIn()) return { ok: false, error: 'Sign in first.' };
  if (isWorkerRouteUnsupported('connectors')) {
    return { ok: false, error: 'Webhook connectors require full server mode (unavailable on free Cloudflare Worker).' };
  }
  const list = readConnectors();
  const target = String(idOrName || '').trim().toLowerCase();
  const conn = list.find(c => c.id.toLowerCase() === target || c.name.toLowerCase() === target);
  if (!conn) return { ok: false, error: 'Connector not found.' };
  if (!/^https:\/\//i.test(conn.url)) return { ok: false, error: 'Only https:// endpoints are permitted.' };

  let idToken = '';
  try { idToken = await window.DIARY75?.getIdToken?.(false); } catch {}
  if (!idToken) {
    try { idToken = await window.DIARY75?.getIdToken?.(true); } catch {}
  }
  if (!idToken) return { ok: false, error: 'Could not verify your sign-in session.' };

  const headers = { Accept: 'application/json, text/plain;q=0.9' };
  if (conn.authToken) {
    headers.Authorization = /^Bearer\s+/i.test(conn.authToken) ? conn.authToken : `Bearer ${conn.authToken}`;
  }
  const data = window.DIARY75?.getData?.() || {};
  const tKey = localToday();
  const nextUni = (data.assessments || []).filter(a => !a.done && a.date >= tKey).sort((a, b) => String(a.date).localeCompare(String(b.date)))[0] || null;
  const payload = conn.method === 'POST' ? {
    source: 'DIARY75',
    connector: conn.name,
    today: tKey,
    overdueCount: (data.tasks || []).filter(t => !t.done && t.date && t.date < tKey).length,
    openTodayCount: (data.tasks || []).filter(t => !t.done && t.date === tKey).length,
    completedToday: (data.tasks || []).filter(t => t.done && t.date === tKey).map(t => t.title).slice(0, 8),
    nextUni: nextUni ? { title: nextUni.title, subject: nextUni.subject || '', date: nextUni.date, weight: nextUni.weight || '' } : null,
    note: String(extraContext.note || '').slice(0, 400),
    triggeredAt: new Date().toISOString()
  } : null;

  try {
    const res = await fetch(apiUrl('/api/friday/connector/run'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ url: conn.url, method: conn.method, headers, payload })
    });
    const out = await res.json().catch(() => ({}));
    const idx = list.findIndex(c => c.id === conn.id);
    if (idx >= 0) {
      list[idx].lastRunAt = Date.now();
      list[idx].lastStatus = res.ok && out.ok
        ? `HTTP ${out.status} (${out.latencyMs}ms)`
        : `Failed (${out.error || res.status})`;
      saveConnectors(list);
    }
    if (!res.ok || !out.ok) {
      return { ok: false, status: out.status || res.status, error: out.error || `HTTP ${res.status}` };
    }
    return { ok: true, name: conn.name, status: out.status, latencyMs: out.latencyMs, preview: out.preview || '' };
  } catch (err) {
    return { ok: false, error: err?.message || 'Connector request failed.' };
  }
}

async function dispatchCronAlert(title, body, tag = 'friday-cron') {
  recordLiveEvent(`Alert · ${title}: ${body}`);
  window.toast?.(`${title}: ${body}`);
  const statusEl = $f('fridayCronStatus');
  if (statusEl) statusEl.textContent = `Last alert (${nowTime()}): ${title} — ${body}`;

  if ('serviceWorker' in navigator) {
    try {
      const ctrl = navigator.serviceWorker.controller;
      if (ctrl) {
        ctrl.postMessage({ type: 'CRON_ALERT', title, body, tag });
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      if (reg?.showNotification && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        await reg.showNotification(title, { body, tag, icon: '/assets/icon-192.png' });
        return;
      }
    } catch {}
  }
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try { new Notification(title, { body, tag }); } catch {}
  }
}

async function runFridayCronJobs(manual = false) {
  if (!isSignedIn()) return { ran: 0, alerts: [] };
  if (manual && typeof Notification !== 'undefined' && Notification.permission === 'default') {
    try { await Notification.requestPermission(); } catch {}
  }
  const prefs = readCronPrefs();
  const log = readCronRunLog();
  const tKey = localToday();
  const now = new Date();
  const hour = now.getHours();
  const mins = now.getMinutes();
  const data = window.DIARY75?.getData?.() || {};
  const extras = window.DIARY75Extras?.exportExtras ? window.DIARY75Extras.exportExtras() : {};
  const analytics = computeFridayAnalytics();
  const alerts = [];

  const maybeQueue = (id, title, body) => {
    const dedupeKey = `${id}::${tKey}`;
    if (!manual && log[dedupeKey]) return;
    log[dedupeKey] = Date.now();
    alerts.push({ id, title, body });
  };

  if (prefs.morning && (manual || hour > 8 || (hour === 8 && mins >= 30))) {
    const openToday = (data.tasks || []).filter(t => !t.done && t.date === tKey).length;
    const overdue = (data.tasks || []).filter(t => !t.done && t.date && t.date < tKey).length;
    const nextUni = (data.assessments || []).filter(a => !a.done && a.date >= tKey).sort((a, b) => String(a.date).localeCompare(String(b.date)))[0];
    const line = `${openToday} task${openToday === 1 ? '' : 's'} today${overdue ? `, ${overdue} overdue` : ''}${nextUni ? ` · Next Uni: ${nextUni.title} (${nextUni.date})` : ''}.`;
    maybeQueue('morning', 'FRIDAY Morning Briefing', line);
  }

  if (prefs.deadlines) {
    const urgent = (analytics.deadlineRisk || analytics.riskyDeadlines || []).find(d => Number(d.daysLeft) <= 2 && Number(d.weight || 0) >= 15);
    if (urgent) {
      maybeQueue('deadlines', 'FRIDAY Deadline Watchdog', `${urgent.title} (${urgent.weight || ''}% weight) is due in ${urgent.daysLeft}d${urgent.hasPrepTask === false ? ' with no prep task yet' : ''}.`);
    }
  }

  if (prefs.wellness && (manual || hour >= 15)) {
    const water = Number(extras?.wellness?.[tKey]?.water || 0);
    if (water < 3 || analytics.nudgeSignals?.zeroWorkouts7d) {
      const reason = water < 3 ? `only ${water} cup${water === 1 ? '' : 's'} of water logged today` : '0 workouts logged this week';
      maybeQueue('wellness', 'FRIDAY Wellness Pulse', `Quick check-in: ${reason}. Grab water and take a 10-minute reset.`);
    }
  }

  if (prefs.night && hour >= 0 && hour < 4) {
    maybeQueue('night', 'FRIDAY Night-Owl Guard', `It is past midnight (${nowTime()}). Wrap this block cleanly and save tomorrow for fresh eyes.`);
  }

  saveCronRunLog(log);
  for (const a of alerts) {
    await dispatchCronAlert(a.title, a.body, `friday-cron-${a.id}`);
  }
  const statusEl = $f('fridayCronStatus');
  if (statusEl && manual && !alerts.length) {
    statusEl.textContent = `Checked at ${nowTime()} — no urgent alerts triggered right now.`;
    window.toast?.('Cron check complete: all quiet right now.');
  }
  return { ran: alerts.length, alerts };
}

function syncCronCheckboxesUi() {
  const prefs = readCronPrefs();
  if ($f('fridayCronMorning')) $f('fridayCronMorning').checked = prefs.morning;
  if ($f('fridayCronDeadlines')) $f('fridayCronDeadlines').checked = prefs.deadlines;
  if ($f('fridayCronWellness')) $f('fridayCronWellness').checked = prefs.wellness;
  if ($f('fridayCronNight')) $f('fridayCronNight').checked = prefs.night;
}

function initCronAndSwListeners() {
  syncCronCheckboxesUi();
  renderConnectorsList();
  updateVectorStatsUi();

  const wireCronBox = (id, key) => {
    $f(id)?.addEventListener('change', (e) => {
      if (!isSignedIn()) {
        window.toast?.('Sign in first to configure automated cron alerts.');
        syncCronCheckboxesUi();
        return;
      }
      saveCronPrefs({ [key]: Boolean(e.target?.checked) });
      window.toast?.('Automation schedule updated.');
    });
  };
  wireCronBox('fridayCronMorning', 'morning');
  wireCronBox('fridayCronDeadlines', 'deadlines');
  wireCronBox('fridayCronWellness', 'wellness');
  wireCronBox('fridayCronNight', 'night');

  $f('fridayRunCronsNowBtn')?.addEventListener('click', () => {
    if (!isSignedIn()) {
      window.toast?.('Sign in first to run FRIDAY cron checks.');
      return;
    }
    runFridayCronJobs(true);
  });

  $f('fridayConnectorForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!isSignedIn()) {
      window.toast?.('Sign in first to save workflow connectors.');
      return;
    }
    const name = String($f('fridayConnName')?.value || '').trim().slice(0, 48);
    const url = String($f('fridayConnUrl')?.value || '').trim().slice(0, 400);
    const method = String($f('fridayConnMethod')?.value || 'POST').toUpperCase() === 'GET' ? 'GET' : 'POST';
    const triggerHint = String($f('fridayConnHint')?.value || '').trim().slice(0, 60);
    const authToken = String($f('fridayConnAuth')?.value || '').trim().slice(0, 400);
    if (!name || !/^https:\/\//i.test(url)) {
      window.toast?.('Enter a connector name and valid https:// URL.');
      return;
    }
    const list = readConnectors();
    list.push({
      id: `conn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name,
      url,
      method,
      triggerHint,
      authToken,
      enabled: true,
      lastRunAt: 0,
      lastStatus: ''
    });
    saveConnectors(list);
    $f('fridayConnectorForm')?.reset?.();
    window.toast?.(`Connector "${name}" added.`);
  });

  $f('fridayConnectorList')?.addEventListener('click', async (e) => {
    const btn = e.target?.closest?.('[data-conn-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-conn-action');
    const id = btn.getAttribute('data-conn-id');
    if (!id) return;
    if (action === 'delete') {
      saveConnectors(readConnectors().filter(c => c.id !== id));
      window.toast?.('Connector removed.');
      return;
    }
    if (action === 'test') {
      btn.disabled = true;
      btn.textContent = 'Testing…';
      const res = await runWorkflowConnector(id, { note: 'Connection test from Settings', test: true });
      btn.disabled = false;
      btn.textContent = 'Test';
      window.toast?.(res.ok ? `Connected: HTTP ${res.status} (${res.latencyMs}ms)` : `Test failed: ${res.error || 'Unreachable'}`);
      return;
    }
    if (action === 'run') {
      btn.disabled = true;
      btn.textContent = 'Running…';
      const res = await runWorkflowConnector(id, { note: 'Manual run from Settings' });
      btn.disabled = false;
      btn.textContent = 'Run';
      window.toast?.(res.ok ? `${res.name} succeeded (HTTP ${res.status})` : `${res.error || 'Connector failed'}`);
    }
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (event) => {
      const msg = event?.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'RUN_FRIDAY_CRONS') runFridayCronJobs(false);
      else if (msg.type === 'OPEN_FRIDAY_TAB') window.go?.('friday');
    });
  }

  window.addEventListener('diary75:auth-changed', () => {
    syncCronCheckboxesUi();
    renderConnectorsList();
    hydrateLocalVectorStore();
    runFridayCronJobs(false);
  });
  window.addEventListener('diary75:data-changed', () => indexAllLocalVectors());
  window.addEventListener('diary75:extras-changed', () => indexAllLocalVectors());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && isSignedIn()) runFridayCronJobs(false);
  });
  setInterval(() => {
    if (isSignedIn()) {
      runFridayCronJobs(false);
      // Low-cost proactive local evaluation (active tab only, >=30 min cooldown, zero network/LLM/Firestore calls)
      if (document.visibilityState === 'visible' && Date.now() - lastProactiveEvalAt >= 30 * 60_000) {
        lastProactiveEvalAt = Date.now();
        evaluateSelfModelNow(true);
        renderFridayMind();
      }
    }
  }, 60000);
  if (isSignedIn()) {
    hydrateLocalVectorStore();
    setTimeout(() => runFridayCronJobs(false), 2500);
  }
}

if (window.DIARY75Friday) {
  window.DIARY75Friday.runConnector = (idOrName, ctx = {}) => runWorkflowConnector(idOrName, ctx);
  window.DIARY75Friday.getConnectors = () => readConnectors();
  window.DIARY75Friday.runCronChecks = (manual = true) => runFridayCronJobs(manual);
  window.DIARY75Friday.getLocalVectorStats = () => getLocalVectorStats();
  window.DIARY75Friday.getSelfModel = (forceRefresh = false) => evaluateSelfModelNow(forceRefresh);
  window.DIARY75Friday.runSelfDiagnostic = async () => {
    if (navigator.onLine !== false) await probeBuiltInAi();
    await queryMicAndSwState();
    const res = evaluateSelfModelNow(true);
    renderFridayMind();
    return res;
  };
  window.DIARY75Friday.runSelfRepair = (opts) => runFridaySelfRepair(opts);
  window.DIARY75Friday.draftSelfPatch = (opts) => draftSelfPatch(opts);
  window.DIARY75Friday.getPatchDrafts = () => readPatchDrafts();
  window.DIARY75Friday.getLessons = () => readLessons();
  window.DIARY75Friday.addLesson = (text, cat = 'workflow') => addLessonFromClient(text, cat);
  window.DIARY75Friday.removeLesson = (id) => removeLessonFromClient(id);
  window.DIARY75Friday.approveRecommendation = (id) => decideRecommendation(id, 'approved');
  window.DIARY75Friday.rejectRecommendation = (id) => decideRecommendation(id, 'rejected');
  window.DIARY75Friday.verifyRecommendation = (id) => verifyRecommendation(id);
  window.DIARY75Friday.clearTelemetry = () => {
    clearTelemetryEvents();
    renderFridayMind();
  };
  window.DIARY75Friday.getMemoryArchiveCount = () => readMemoryArchive().length;
  window.DIARY75Friday.getDailyBriefingSnapshot = () => {
    const tKey = localToday();
    const h = new Date().getHours();
    const data = window.DIARY75?.getData?.() || {};
    const openToday = (data.tasks || []).filter(t => !t.done && t.date === tKey).slice(0, 5);
    const upcoming = (data.assessments || [])
      .filter(a => !a.done && a.date && a.date >= tKey)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .slice(0, 3);
    const period = h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
    return {
      period,
      today: tKey,
      topTasks: openToday.map(t => t.title),
      nextAssessments: upcoming.map(a => ({ title: a.title, subject: a.subject || '', date: a.date })),
      suggestedPrompt: period === 'morning'
        ? 'Give me a calm morning briefing: top 3 priorities today, any deadlines close by, and one gentle win.'
        : period === 'afternoon'
          ? 'Give me a quick afternoon reset: what matters most before tonight and what can wait.'
          : 'Help me wrap up today gently and choose tomorrow\'s calm top 3.',
    };
  };
}

function initApiOriginSettingsUi() {
  syncApiOriginSettingsUi();
  const saveBtn = $f('fridayApiOriginSaveBtn');
  const clearBtn = $f('fridayApiOriginClearBtn');
  const input = $f('fridayApiOriginInput');
  const note = $f('fridayApiOriginStatus');
  saveBtn?.addEventListener('click', () => {
    const raw = String(input?.value || '').trim();
    if (!raw) {
      if (note) note.textContent = 'Enter an HTTPS origin such as https://web-planner.hannahtag186.workers.dev, or click Clear.';
      return;
    }
    const clean = window.DIARY75Core?.normalizeApiOrigin?.(raw) || '';
    if (!clean) {
      if (note) note.textContent = 'Invalid origin. Use https:// (http:// is allowed only for localhost).';
      return;
    }
    try { localStorage.setItem('diary75_api_origin', clean); } catch {}
    if (input) input.value = clean;
    probeBuiltInAi().catch(() => {});
  });
  clearBtn?.addEventListener('click', () => {
    try { localStorage.removeItem('diary75_api_origin'); } catch {}
    if (input) input.value = '';
    probeBuiltInAi().catch(() => {});
  });
}

function initCalmUiControls() {
  const desk = $f('fridayDeskMain');
  const side = $f('fridaySidePanel');
  const toggleBtn = $f('fridaySideToggle');
  const closeBtn = $f('fridaySideClose');
  const menuEl = $f('fridayMenu');
  const attachEl = $f('fridayAttachMenu');

  const setSideOpen = (open, rememberChoice = false) => {
    if (!side || !toggleBtn || !desk) return;
    side.hidden = !open;
    desk.classList.toggle('is-side-open', Boolean(open));
    toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggleBtn.textContent = open ? 'Hide' : 'Insights';
    if (rememberChoice) {
      try { sessionStorage.setItem('diary75_friday_side_closed', open ? '0' : '1'); } catch {}
    }
  };

  const syncWideSidePanel = () => {
    try {
      if (window.innerWidth >= 1220 && sessionStorage.getItem('diary75_friday_side_closed') !== '1') {
        setSideOpen(true, false);
      }
    } catch {}
  };
  syncWideSidePanel();
  window.addEventListener('resize', () => {
    if (window.innerWidth >= 1220) syncWideSidePanel();
  });

  toggleBtn?.addEventListener('click', () => {
    if (!side) return;
    setSideOpen(side.hidden, true);
  });
  closeBtn?.addEventListener('click', () => setSideOpen(false, true));

  // Close menus when clicking outside
  document.addEventListener('click', (e) => {
    if (menuEl?.open && !menuEl.contains(e.target)) menuEl.open = false;
    if (attachEl?.open && !attachEl.contains(e.target)) attachEl.open = false;
  });

  // Auto-close attach popover once user picks Drive / Web / File / Camera
  attachEl?.querySelectorAll('button, label').forEach((ctrl) => {
    ctrl.addEventListener('click', () => {
      setTimeout(() => { if (attachEl) attachEl.open = false; }, 120);
    });
  });

  // Auto-close main menu after selecting destructive/navigation actions
  ['fridaySyncNowBtn', 'fridayUndo', 'fridayClear', 'fridayNewThreadBtn'].forEach((id) => {
    $f(id)?.addEventListener('click', () => {
      if (menuEl) menuEl.open = false;
    });
  });
}

initApiOriginSettingsUi();
initCalmUiControls();
initCronAndSwListeners();


