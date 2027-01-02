/* Firebase client integration for DIARY75. Public web config only; security is enforced by Auth, Rules and App Check. */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app-check.js';
import { getAuth, onAuthStateChanged, setPersistence, browserLocalPersistence, browserSessionPersistence, inMemoryPersistence, signInWithEmailAndPassword, createUserWithEmailAndPassword, GoogleAuthProvider, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import { initializeFirestore, getFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, collection, getDocs, doc, getDoc, getDocFromServer, writeBatch, onSnapshot } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyBy3egRwNlTZBSeDGlKBsYDgdj4gwmKNgI',
  authDomain: 'gen-lang-client-0458754000.firebaseapp.com',
  projectId: 'gen-lang-client-0458754000',
  storageBucket: 'gen-lang-client-0458754000.firebasestorage.app',
  messagingSenderId: '148114185142',
  appId: '1:148114185142:web:37d463ca6d80ffe40aff17'
};
const DATABASE_ID = 'ai-studio-android-diary75m-289cee1d-f269-46f2-af1e-5081b20cb544';
const RECAPTCHA_SITE_KEY = '6LcOhU0uAAAAABUL4b1NWY_6ueKihV6Sds-dG968';
const COLLECTIONS = ['tasks','events','journal','assessments','goals','workouts','resources'];
const FIRESTORE_COLLECTION = { journal: 'journals' };
const EXTRAS_DOC_ID = 'diary75_extras_state';
const CONTINUITY_DOC_ID = 'friday_continuity';
const CONTINUITY_FALLBACK_ID = 'diary75_friday_continuity';
const CONTINUITY_BYTE_LIMIT = 65000;
const isSystemResourceDocId = id => (
  id === EXTRAS_DOC_ID ||
  id === CONTINUITY_FALLBACK_ID ||
  /^__diary75_.*__$/.test(String(id || ''))
);
const remoteName = name => FIRESTORE_COLLECTION[name] || name;
const $ = id => document.getElementById(id);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const persistenceReady = setPersistence(auth, browserLocalPersistence)
  .catch(() => setPersistence(auth, browserSessionPersistence))
  .catch(() => setPersistence(auth, inMemoryPersistence))
  .catch(() => {});
function createFirestoreInstance(firebaseApp) {
  try {
    return initializeFirestore(
      firebaseApp,
      {
        experimentalAutoDetectLongPolling: true,
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      },
      DATABASE_ID
    );
  } catch {
    try {
      return initializeFirestore(
        firebaseApp,
        {
          experimentalAutoDetectLongPolling: true,
          localCache: memoryLocalCache(),
        },
        DATABASE_ID
      );
    } catch {
      return getFirestore(firebaseApp, DATABASE_ID);
    }
  }
}
const db = createFirestoreInstance(app);
let tokenRefreshInFlight = null;
let authPopupInFlight = null;
let authKeepAliveTimer = null;
let stsRefreshBlocked = false;

function isStsPermissionDeniedError(err) {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '').toLowerCase();
  return code === 'auth/permission-denied-on-the-service' || msg.includes('permission-denied-on-the-service');
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('unhandledrejection', event => {
    if (!isStsPermissionDeniedError(event?.reason)) return;
    event.preventDefault();
    stsRefreshBlocked = true;
    lastSyncError = 'Token Service API (securetoken.googleapis.com) is blocked on this Firebase key — local planner mode stays active.';
    status(
      'Cloud token refresh is blocked on project gen-lang-client-0458754000 (enable Token Service API / securetoken.googleapis.com on the web API key). Your planner remains saved locally.',
      true
    );
    emitSyncStateChanged();
  });
}

async function waitForAuthUser(maxWaitMs = 1800) {
  if (auth.currentUser) return auth.currentUser;
  await Promise.race([
    (async () => {
      try { await persistenceReady; } catch {}
      try { if (typeof auth.authStateReady === 'function') await auth.authStateReady(); } catch {}
    })(),
    new Promise(r => setTimeout(r, maxWaitMs))
  ]);
  return auth.currentUser;
}

function makeAuthError(msg) {
  const err = new Error(msg);
  err.status = 401;
  err.errorCode = 'expired_token';
  return err;
}

window.DIARY75 = Object.assign(window.DIARY75 || {}, {
  getIdToken: async (forceRefresh = false) => {
    const user = await waitForAuthUser();
    if (!user) throw makeAuthError('Please sign in first.');
    const expMs = Number(user.stsTokenManager?.expirationTime || 0);
    const cachedStillValid = expMs > 0 && expMs - Date.now() > 10_000;
    const nearExpiry = expMs > 0 && expMs - Date.now() < 5 * 60_000;
    if (stsRefreshBlocked) {
      if (cachedStillValid && !forceRefresh) {
        try { return await user.getIdToken(false); } catch {}
      }
      throw makeAuthError('Cloud sign-in refresh is blocked by the Firebase project API key (Token Service API / securetoken.googleapis.com disabled). Enable it in Google Cloud Console or sign out to use offline mode.');
    }
    const shouldForce = Boolean(forceRefresh || nearExpiry);
    if (!shouldForce) {
      try {
        return await user.getIdToken(false);
      } catch (softErr) {
        if (isStsPermissionDeniedError(softErr)) {
          stsRefreshBlocked = true;
          if (cachedStillValid) {
            try { return await user.getIdToken(false); } catch {}
          }
          throw makeAuthError('Cloud sign-in refresh is blocked by the Firebase project API key (Token Service API / securetoken.googleapis.com disabled). Enable it in Google Cloud Console or sign out to use offline mode.');
        }
        // Fall through to coalesced refresh below
      }
    }
    if (!tokenRefreshInFlight) {
      tokenRefreshInFlight = (async () => {
        try {
          return await user.getIdToken(true);
        } catch (firstErr) {
          if (isStsPermissionDeniedError(firstErr)) {
            stsRefreshBlocked = true;
            if (cachedStillValid) {
              try { return await user.getIdToken(false); } catch {}
            }
            throw makeAuthError('Cloud sign-in refresh is blocked by the Firebase project API key (Token Service API / securetoken.googleapis.com disabled). Enable it in Google Cloud Console or sign out to use offline mode.');
          }
          await new Promise(r => setTimeout(r, 300));
          try {
            return await user.getIdToken(true);
          } catch (refreshErr) {
            if (isStsPermissionDeniedError(refreshErr)) {
              stsRefreshBlocked = true;
            }
            if (cachedStillValid) {
              try { return await user.getIdToken(false); } catch {}
            }
            if (stsRefreshBlocked) {
              throw makeAuthError('Cloud sign-in refresh is blocked by the Firebase project API key (Token Service API / securetoken.googleapis.com disabled). Enable it in Google Cloud Console or sign out to use offline mode.');
            }
            const code = String(refreshErr?.code || '');
            if (code === 'auth/network-request-failed') {
              const netErr = new Error('Network hiccup while refreshing your sign-in session. Check your connection and try again.');
              netErr.status = 0;
              netErr.errorCode = 'no_internet';
              throw netErr;
            }
            throw makeAuthError('Your sign-in session needs a quick refresh—try signing in again.');
          }
        }
      })().finally(() => {
        tokenRefreshInFlight = null;
      });
    }
    return tokenRefreshInFlight;
  },
  getUid: () => auth.currentUser?.uid || null,
});
function isFirestoreUnavailableError(err) {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '').toLowerCase();
  return code === 'unavailable' || code === 'deadline-exceeded' || /client is offline|unavailable|network|timeout|offline|fetch/i.test(msg);
}
async function withFirestoreRetry(fn, attempts = 3) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const offlineErr = new Error('Client is offline.');
      offlineErr.code = 'unavailable';
      throw offlineErr;
    }
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const code = String(err?.code || '').toLowerCase();
      const msg = String(err?.message || '').toLowerCase();
      const transient = ['unavailable', 'deadline-exceeded', 'aborted', 'internal', 'resource-exhausted'].includes(code) || /network|timeout|offline|fetch/i.test(msg);
      if (!transient || i === attempts - 1) throw err;
      await new Promise(r => setTimeout(r, 300 * (i + 1)));
    }
  }
  throw lastErr;
}
let appCheckReady = false;
let syncTimer = null;
let syncInProgress = false;
let continuitySyncInProgress = false;
let lastSyncAt = 0;
let lastSyncError = '';
let lastContinuitySyncAt = 0;
let lastContinuityError = '';
let continuityReadOrWriteConfirmed = false;
let continuityListenerConfirmed = false;
let continuityFallbackUsed = false;
let extrasFallbackUsed = false;
let activeUid = null;
let googleAccessToken = null;
let extrasUnsubscribe = null;
let continuityUnsubscribe = null;
let collectionUnsubscribes = [];
let listenerRecoveryTimer = null;
let listenerRecoveryAttempts = 0;
let liveMergeTimer = null;
const pendingLiveSnapshots = new Map();
const liveCloudSnapshots = new Map();
let pendingSyncNeedsCollections = false;
let pendingSyncNeedsExtras = false;
let pendingSyncNeedsContinuity = false;
const tombstoneKey = uid => `diary75_tombstones_${uid}`;
function readTombstones(uid = activeUid) { try { return JSON.parse(localStorage.getItem(tombstoneKey(uid)) || '{}'); } catch { return {}; } }
function writeTombstones(value, uid = activeUid) { if (uid) localStorage.setItem(tombstoneKey(uid), JSON.stringify(value)); }
function markDeleted(collectionName, id) { if (!activeUid) return; const all = readTombstones(); all[`${remoteName(collectionName)}:${id}`] = Date.now(); writeTombstones(all); }
function forgetRestored(collectionName, id) { if (!activeUid) return; const all = readTombstones(); delete all[`${remoteName(collectionName)}:${id}`]; writeTombstones(all); }
const autoSyncKey = uid => `diary75_auto_sync_${uid}`;
try {
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true });
  appCheckReady = true;
} catch (error) {
  console.warn('DIARY75 App Check initialization:', error);
}

function status(message, error = false) {
  const node = $('cloudStatus');
  if (node) { node.textContent = message; node.style.color = error ? '#b42355' : ''; }
}
function busy(button, active, label) {
  if (!button) return;
  button.disabled = active;
  if (active) { button.dataset.label = button.textContent; button.textContent = label; }
  else if (button.dataset.label) { button.textContent = button.dataset.label; delete button.dataset.label; }
}
function currentData() {
  if (!window.DIARY75?.getData) throw new Error('Planner data bridge is not ready. Refresh the page.');
  return window.DIARY75.getData();
}
function normalizeFirestoreData(value) {
  if (value === null || value === undefined) return value;

  if (value instanceof Date) {
    return value.toISOString();
  }

  // Firestore Timestamp
  if (
    typeof value.toDate === 'function' &&
    typeof value.toMillis === 'function'
  ) {
    return value.toDate().toISOString();
  }

  // Firestore GeoPoint
  if (
    typeof value.latitude === 'number' &&
    typeof value.longitude === 'number'
  ) {
    return {
      latitude: value.latitude,
      longitude: value.longitude
    };
  }

  if (Array.isArray(value)) {
    return value.map(normalizeFirestoreData);
  }

  if (typeof value === 'object') {
    const prototype = Object.getPrototypeOf(value);

    if (prototype !== Object.prototype && prototype !== null && value.constructor?.name !== 'Object') {
      throw new Error(
        `Unsupported Firestore value: ${value.constructor?.name || 'unknown'}`
      );
    }

    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        normalizeFirestoreData(item)
      ])
    );
  }

  return value;
}
function applyMergedData(incoming) {
  const local = currentData();
  for (const name of COLLECTIONS) {
    local[name] = window.DIARY75Core.mergeByUpdatedAt(local[name], incoming[name] || []);
  }
  window.DIARY75.replaceData(local);
}
function sanitizeSyncError(err) {
  if (!err) return 'Sync failed.';
  const code = String(err?.code || '').trim().toLowerCase();
  const rawMsg = String(err?.message || '').trim();
  if (code === 'permission-denied' || /permission[-_\s]?denied|missing or insufficient permissions/i.test(rawMsg)) {
    return 'Firestore permissions denied for sync storage.';
  }
  if (code === 'invalid-argument' && /reserved/i.test(rawMsg)) {
    return 'Invalid Firestore document ID (reserved resource ID).';
  }
  if (code === 'unavailable' || code === 'deadline-exceeded' || /network|timeout|offline|fetch/i.test(rawMsg)) {
    return 'Network unavailable — will retry automatically.';
  }
  if (code === 'unauthenticated' || /auth|token|credential/i.test(code)) {
    return 'Sign-in session expired — sign in again to sync.';
  }
  if (code === 'resource-exhausted') {
    return 'Cloud sync quota temporarily busy — retrying later.';
  }
  const cleaned = rawMsg
    .replace(/users\/[^/\s,)]+/gi, 'users/[account]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/https?:\/\/\S+/gi, '[url]')
    .replace(/\s+/g, ' ')
    .trim();
  if (code && cleaned) return `${code}: ${cleaned}`.slice(0, 96);
  return (cleaned || code || 'Sync failed.').slice(0, 96);
}
function utf8ByteLength(str) {
  const s = String(str || '');
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
  try { return unescape(encodeURIComponent(s)).length; } catch { return s.length * 2; }
}
function computeContinuityStatus() {
  if (!auth.currentUser) return 'signed_out';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  if (syncInProgress || continuitySyncInProgress) return 'syncing';
  if (lastContinuityError || lastSyncError) return 'error';
  if (continuityReadOrWriteConfirmed || continuityListenerConfirmed) return 'synced';
  if (!autoSyncEnabled()) return 'paused';
  return 'pending';
}
function buildSyncStateSnapshot() {
  const continuityConfirmed = Boolean(
    auth.currentUser &&
    (typeof navigator === 'undefined' || navigator.onLine !== false) &&
    !lastContinuityError &&
    !lastSyncError &&
    (continuityReadOrWriteConfirmed || continuityListenerConfirmed)
  );
  return {
    signedIn: Boolean(auth.currentUser),
    email: auth.currentUser?.email || '',
    autoSync: autoSyncEnabled(),
    online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
    pending: Boolean(activeUid && localStorage.getItem(`diary75_sync_pending_${activeUid}`) === 'true'),
    googleConnected: Boolean(getGoogleToken()),
    syncInProgress,
    continuitySyncInProgress,
    lastSyncAt,
    lastSyncError,
    lastContinuitySyncAt,
    lastContinuityError,
    continuityConfirmed,
    continuityListenerConfirmed,
    continuityFallbackUsed,
    continuityStatus: computeContinuityStatus(),
    extrasFallbackUsed,
  };
}
function emitSyncStateChanged() {
  try {
    window.dispatchEvent(new CustomEvent('diary75:sync-state-changed', {
      detail: buildSyncStateSnapshot(),
    }));
  } catch {}
}
async function pushExtras(user) {
  if (!user || !window.DIARY75Extras?.exportExtras) return;
  const payload = { ...window.DIARY75Extras.exportExtras(), _diary75ExtrasUpdatedAt: Number(window.DIARY75Extras.getUpdatedAt?.() || Date.now()), _diary75Deleted: false };
  // Enforce strict <750KB UTF-8 byte ceiling under Firestore's 1MB doc limit
  const EXTRAS_BYTE_LIMIT = 750000;
  let serialized = JSON.stringify(payload);
  if (utf8ByteLength(serialized) > EXTRAS_BYTE_LIMIT && payload.keepsake?.src?.startsWith('data:')) {
    payload.keepsake = { ...payload.keepsake, src: './assets/pink-porsche.jpg' };
    serialized = JSON.stringify(payload);
  }
  if (utf8ByteLength(serialized) > EXTRAS_BYTE_LIMIT && Array.isArray(payload.visionBoard)) {
    payload.visionBoard = payload.visionBoard.map(p =>
      (p && typeof p.src === 'string' && p.src.startsWith('data:')) ? { ...p, src: '' } : p
    );
    serialized = JSON.stringify(payload);
  }
  if (utf8ByteLength(serialized) > EXTRAS_BYTE_LIMIT && Array.isArray(payload.fridayThreads)) {
    const activeId = payload.fridayActiveThread || '';
    payload.fridayThreads = payload.fridayThreads
      .slice()
      .sort((a, b) => (a?.id === activeId ? -1 : b?.id === activeId ? 1 : Number(b?.updatedAt || 0) - Number(a?.updatedAt || 0)))
      .slice(0, 12)
      .map(t => ({
        ...t,
        messages: Array.isArray(t?.messages) ? t.messages.slice(-12) : [],
      }));
    serialized = JSON.stringify(payload);
  }
  if (utf8ByteLength(serialized) > EXTRAS_BYTE_LIMIT) {
    if (Array.isArray(payload.fridayThreads)) {
      payload.fridayThreads = payload.fridayThreads.slice(0, 6).map(t => ({ ...t, messages: Array.isArray(t?.messages) ? t.messages.slice(-6) : [] }));
    }
  }
  const batch = writeBatch(db);
  try {
    batch.set(doc(db, 'users', user.uid, 'extras', 'state'), payload, { merge: true });
    await withFirestoreRetry(() => batch.commit());
    extrasFallbackUsed = false;
  } catch (err) {
    if (err?.code === 'permission-denied') {
      // Fallback inside allowed resources collection until updated firestore.rules are deployed
      const fb = writeBatch(db);
      fb.set(doc(db, 'users', user.uid, 'resources', EXTRAS_DOC_ID), { id: EXTRAS_DOC_ID, _diary75Kind: 'extras', payload: JSON.stringify(payload), _diary75UpdatedAt: payload._diary75ExtrasUpdatedAt, _diary75Deleted: false }, { merge: true });
      await withFirestoreRetry(() => fb.commit());
      extrasFallbackUsed = true;
    } else {
      throw err;
    }
  }
}
async function pullExtras(user) {
  if (!user || !window.DIARY75Extras?.mergeExtras) return false;
  let remote = null;
  let usedFallback = false;
  let primaryDenied = false;
  try {
    const snap = await withFirestoreRetry(() => getDoc(doc(db, 'users', user.uid, 'extras', 'state')));
    if (snap.exists()) remote = normalizeFirestoreData(snap.data());
  } catch (err) {
    if (err?.code !== 'permission-denied') throw err;
    primaryDenied = true;
    usedFallback = true;
  }
  if (!remote) {
    try {
      const snap = await withFirestoreRetry(() => getDoc(doc(db, 'users', user.uid, 'resources', EXTRAS_DOC_ID)));
      if (snap.exists()) {
        const d = normalizeFirestoreData(snap.data());
        if (typeof d.payload === 'string') {
          remote = JSON.parse(d.payload);
          if (!primaryDenied && remote && typeof remote === 'object') {
            try {
              const mig = writeBatch(db);
              mig.set(doc(db, 'users', user.uid, 'extras', 'state'), remote, { merge: true });
              await withFirestoreRetry(() => mig.commit());
              usedFallback = false;
            } catch (migErr) {
              if (migErr?.code === 'permission-denied') usedFallback = true;
            }
          } else {
            usedFallback = true;
          }
        }
      }
    } catch (fbErr) {
      if (primaryDenied || fbErr?.code !== 'permission-denied') throw fbErr;
    }
  }
  extrasFallbackUsed = usedFallback;
  if (remote && typeof remote === 'object') {
    window.DIARY75Extras.mergeExtras(remote);
    return true;
  }
  return false;
}
function buildBoundedContinuityPayload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  let maxTs = Number(raw.mind?.updatedAt || raw.mind?.lastTurnAt || 0);
  if (Array.isArray(raw.lessons)) {
    for (const l of raw.lessons) maxTs = Math.max(maxTs, Number(l?.createdAt || 0));
  }
  if (raw.deletedLessons && typeof raw.deletedLessons === 'object') {
    for (const ts of Object.values(raw.deletedLessons)) maxTs = Math.max(maxTs, Number(ts || 0));
  }
  if (Array.isArray(raw.devHistory)) {
    for (const d of raw.devHistory) maxTs = Math.max(maxTs, Number(d?.ts || 0));
  }
  if (Array.isArray(raw.backlog)) {
    for (const b of raw.backlog) maxTs = Math.max(maxTs, Number(b?.verifiedAt || 0), Number(b?.decidedAt || 0), Number(b?.updatedAt || 0), Number(b?.createdAt || 0));
  }
  const payload = {
    schemaVersion: 1,
    mind: raw.mind && typeof raw.mind === 'object' ? { ...raw.mind } : {},
    lessons: Array.isArray(raw.lessons) ? raw.lessons.slice(0, 40) : [],
    deletedLessons: raw.deletedLessons && typeof raw.deletedLessons === 'object' ? { ...raw.deletedLessons } : {},
    devHistory: Array.isArray(raw.devHistory) ? raw.devHistory.slice(0, 25) : [],
    backlog: Array.isArray(raw.backlog) ? raw.backlog.slice(0, 20) : [],
    _diary75ContinuityUpdatedAt: maxTs > 0 ? maxTs : Date.now(),
    _diary75Deleted: false,
  };
  const byteSize = () => utf8ByteLength(JSON.stringify(payload));
  if (byteSize() > CONTINUITY_BYTE_LIMIT) {
    payload.devHistory = payload.devHistory.slice(0, 10);
    payload.backlog = payload.backlog.slice(0, 12);
  }
  if (byteSize() > CONTINUITY_BYTE_LIMIT) {
    payload.devHistory = payload.devHistory.slice(0, 4);
    payload.backlog = payload.backlog.slice(0, 6).map(b => ({ ...b, symptom: String(b.symptom || '').slice(0, 100), rootCauseHypothesis: String(b.rootCauseHypothesis || '').slice(0, 100) }));
    payload.lessons = payload.lessons.slice(0, 20);
  }
  if (byteSize() > CONTINUITY_BYTE_LIMIT) {
    payload.devHistory = [];
    payload.backlog = payload.backlog.slice(0, 3);
    payload.lessons = payload.lessons.slice(0, 10);
  }
  while (byteSize() > CONTINUITY_BYTE_LIMIT && (payload.lessons.length || payload.backlog.length)) {
    if (payload.backlog.length) payload.backlog.pop();
    else if (payload.lessons.length) payload.lessons.pop();
  }
  if (byteSize() > CONTINUITY_BYTE_LIMIT) {
    const delEntries = Object.entries(payload.deletedLessons).sort((a, b) => Number(b[1] || 0) - Number(a[1] || 0)).slice(0, 20);
    payload.deletedLessons = Object.fromEntries(delEntries);
    if (payload.mind && typeof payload.mind === 'object') {
      payload.mind = {
        tone: String(payload.mind.tone || '').slice(0, 40),
        workingHypothesis: String(payload.mind.workingHypothesis || '').slice(0, 120),
        unfinishedConcern: String(payload.mind.unfinishedConcern || '').slice(0, 120),
        noticedPatterns: Array.isArray(payload.mind.noticedPatterns) ? payload.mind.noticedPatterns.slice(0, 3) : [],
        interactionCount: Number(payload.mind.interactionCount) || 0,
        lastTurnAt: Number(payload.mind.lastTurnAt) || 0,
        updatedAt: Number(payload.mind.updatedAt) || 0,
      };
    }
  }
  return payload;
}
async function pushContinuity(user) {
  if (!user || !window.DIARY75Friday?.exportFridayContinuity) return;
  const raw = window.DIARY75Friday.exportFridayContinuity();
  const payload = buildBoundedContinuityPayload(raw);
  if (!payload) return;
  continuitySyncInProgress = true;
  emitSyncStateChanged();
  try {
    let usedFallback = false;
    const batch = writeBatch(db);
    try {
      batch.set(doc(db, 'users', user.uid, 'extras', CONTINUITY_DOC_ID), payload, { merge: true });
      await withFirestoreRetry(() => batch.commit());
    } catch (err) {
      if (err?.code === 'permission-denied') {
        const fb = writeBatch(db);
        fb.set(doc(db, 'users', user.uid, 'resources', CONTINUITY_FALLBACK_ID), { id: CONTINUITY_FALLBACK_ID, _diary75Kind: 'friday_continuity', payload: JSON.stringify(payload), _diary75UpdatedAt: payload._diary75ContinuityUpdatedAt, _diary75Deleted: false }, { merge: true });
        await withFirestoreRetry(() => fb.commit());
        usedFallback = true;
      } else {
        throw err;
      }
    }
    const prevContErr = lastContinuityError;
    continuityFallbackUsed = usedFallback;
    continuityReadOrWriteConfirmed = true;
    lastContinuitySyncAt = Date.now();
    lastContinuityError = '';
    if (prevContErr && lastSyncError === prevContErr) lastSyncError = '';
  } catch (err) {
    lastContinuityError = sanitizeSyncError(err);
    throw err;
  } finally {
    continuitySyncInProgress = false;
    emitSyncStateChanged();
  }
}
async function pullContinuity(user) {
  if (!user || !window.DIARY75Friday?.mergeFridayContinuity) return false;
  continuitySyncInProgress = true;
  emitSyncStateChanged();
  let remote = null;
  let usedFallback = false;
  let primaryDenied = false;
  try {
    try {
      const snap = await withFirestoreRetry(() => getDoc(doc(db, 'users', user.uid, 'extras', CONTINUITY_DOC_ID)));
      if (snap.exists()) remote = normalizeFirestoreData(snap.data());
    } catch (err) {
      if (err?.code !== 'permission-denied') throw err;
      primaryDenied = true;
      usedFallback = true;
    }
    if (!remote) {
      try {
        const snap = await withFirestoreRetry(() => getDoc(doc(db, 'users', user.uid, 'resources', CONTINUITY_FALLBACK_ID)));
        if (snap.exists()) {
          const d = normalizeFirestoreData(snap.data());
          if (typeof d?.payload === 'string') {
            remote = JSON.parse(d.payload);
            usedFallback = true;
          }
        }
      } catch (fbErr) {
        if (primaryDenied || fbErr?.code !== 'permission-denied') throw fbErr;
      }
    }
    const prevContErr = lastContinuityError;
    continuityFallbackUsed = usedFallback;
    continuityReadOrWriteConfirmed = true;
    lastContinuitySyncAt = Date.now();
    lastContinuityError = '';
    if (prevContErr && lastSyncError === prevContErr) lastSyncError = '';
    if (remote && typeof remote === 'object') {
      return Boolean(window.DIARY75Friday.mergeFridayContinuity(remote));
    }
    return false;
  } catch (err) {
    lastContinuityError = sanitizeSyncError(err);
    throw err;
  } finally {
    continuitySyncInProgress = false;
    emitSyncStateChanged();
  }
}
let syncCycleCloudMaps = null;
async function pushCloud() {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in before backing up.');
  const data = currentData();
  const tombstones = readTombstones(user.uid);
  const cloudMaps = syncCycleCloudMaps instanceof Map ? syncCycleCloudMaps : new Map();
  let batch = writeBatch(db), writes = 0, skipped = 0;
  for (const name of COLLECTIONS) {
    const colKey = remoteName(name);
    let cloudById = cloudMaps.get(colKey);
    if (!cloudById) {
      const remote = await withFirestoreRetry(() => getDocs(collection(db, 'users', user.uid, colKey)));
      cloudById = new Map(remote.docs.map(d => [d.id, d.data()]));
      cloudMaps.set(colKey, cloudById);
    }
    for (const item of data[name]) {
      if (name === 'resources' && isSystemResourceDocId(item.id)) continue;
      const cloud = cloudById.get(item.id);
      const deletedAt = tombstones[`${colKey}:${item.id}`] || 0;
      if (deletedAt) continue;
      if (cloud?._diary75Deleted && Number(item.updatedAt || 0) <= Number(cloud._diary75UpdatedAt || 0)) { skipped++; continue; }
      if (cloud && Number(cloud._diary75UpdatedAt || 0) > Number(item.updatedAt || 0)) { skipped++; continue; }
      const safe = { ...item, _diary75UpdatedAt: Number(item.updatedAt || Date.now()), _diary75Deleted: false };
      batch.set(doc(db, 'users', user.uid, remoteName(name), item.id), safe, { merge: true });
      cloudById.set(item.id, safe);
      writes++;
      if (writes % 450 === 0) { const commitBatch = batch; await withFirestoreRetry(() => commitBatch.commit()); batch = writeBatch(db); }
    }
  }
  for (const [key, deletedAt] of Object.entries(tombstones)) {
    const split = key.indexOf(':'); const collectionName = key.slice(0, split), id = key.slice(split + 1);
    if (!COLLECTIONS.some(name => remoteName(name) === collectionName)) continue;
    if (collectionName === 'resources' && isSystemResourceDocId(id)) continue;
    const cachedCol = cloudMaps.get(collectionName);
    let cloudEntry = null;
    if (cachedCol) {
      cloudEntry = cachedCol.get(id) || null;
    } else {
      const existing = await withFirestoreRetry(() => getDoc(doc(db, 'users', user.uid, collectionName, id)));
      cloudEntry = existing.exists() ? existing.data() : null;
    }
    if (cloudEntry && Number(cloudEntry._diary75UpdatedAt || 0) > Number(deletedAt || 0)) { skipped++; continue; }
    if (cloudEntry?._diary75Deleted && Number(cloudEntry._diary75UpdatedAt || 0) >= Number(deletedAt || 0)) continue;
    const marker = { id, _diary75Deleted: true, _diary75UpdatedAt: deletedAt };
    batch.set(doc(db, 'users', user.uid, collectionName, id), marker, { merge: true });
    if (cachedCol) cachedCol.set(id, marker);
    writes++; if (writes % 450 === 0) { const commitBatch = batch; await withFirestoreRetry(() => commitBatch.commit()); batch = writeBatch(db); }
  }
  if (writes % 450) { const finalBatch = batch; await withFirestoreRetry(() => finalBatch.commit()); }
  await pushExtras(user);
  await pushContinuity(user);
  status(`Sync complete. ${writes} cloud changes uploaded (plus personal extras); ${skipped} newer cloud entries preserved.`);
}
async function pullCloud() {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in before merging cloud data.');
  const localData = currentData();
  const tombstones = readTombstones(user.uid);
  const collectedMaps = syncInProgress ? new Map() : null;
  let checked = 0;
  for (const name of COLLECTIONS) {
    const colKey = remoteName(name);
    const snap = await withFirestoreRetry(() => getDocs(collection(db, 'users', user.uid, colKey)));
    if (collectedMaps) collectedMaps.set(colKey, new Map(snap.docs.map(d => [d.id, d.data()])));
    const cloudRows = snap.docs
      .filter(d => !(name === 'resources' && isSystemResourceDocId(d.id)))
      .map(d => {
      const value = normalizeFirestoreData(d.data());
      if (value._diary75Deleted) return { id: d.id, _deleted: true, updatedAt: Number(value._diary75UpdatedAt || 0) };
      const updatedAt = Number(value._diary75UpdatedAt || value.updatedAt || 0);
      delete value._diary75UpdatedAt;
      delete value._diary75Deleted;
      return { ...value, id: d.id, updatedAt };
    });
    checked += cloudRows.length;
    const resolved = window.DIARY75Core.resolveCollectionSync(localData[name], cloudRows, tombstones, remoteName(name));
    localData[name] = resolved.items;
    if (resolved.conflictCount > 0) {
      try {
        window.dispatchEvent(new CustomEvent('diary75:sync-conflict', {
          detail: { collection: colKey, count: resolved.conflictCount, resolutions: (resolved.conflicts || []).map(c => c.resolution).slice(0, 6) }
        }));
      } catch {}
    }
    const prefix = `${colKey}:`;
    for (const key of Object.keys(tombstones)) if (key.startsWith(prefix)) delete tombstones[key];
    Object.assign(tombstones, resolved.tombstones);
  }
  if (collectedMaps) syncCycleCloudMaps = collectedMaps;
  writeTombstones(tombstones, user.uid);
  window.DIARY75.replaceData(localData);
  const extrasMerged = await pullExtras(user);
  await pullContinuity(user);
  status(`Cloud merge complete. ${checked} records checked${extrasMerged ? ' (plus personal extras)' : ''}. Newer edits and deletion markers were reconciled.`);
}

function mapFirebaseAuthError(err) {
  const code = err?.code || '';
  const msg = err?.message || '';
  if (code === 'auth/invalid-credential' || code === 'auth/user-not-found' || code === 'auth/wrong-password') {
    return new Error('Incorrect email or password. Please check your credentials or create a new account.');
  }
  if (code === 'auth/email-already-in-use') {
    return new Error('An account already exists with this email address. Try signing in instead.');
  }
  if (code === 'auth/weak-password') {
    return new Error('Password should be at least 6 characters long.');
  }
  if (code === 'auth/invalid-email') {
    return new Error('Please enter a valid email address.');
  }
  if (code === 'auth/popup-closed-by-user') {
    return new Error('Google sign-in was cancelled before completion.');
  }
  if (code === 'auth/cancelled-popup-request') {
    return new Error('A Google sign-in window is already open—finish or close that one first.');
  }
  if (code === 'auth/popup-blocked') {
    return new Error('Google sign-in popup was blocked by your browser. Please allow popups for this site.');
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return new Error('An account already exists with this email using a different sign-in method. Try email/password instead.');
  }
  if (code === 'auth/operation-not-allowed') {
    return new Error('This sign-in method is currently disabled in Firebase Authentication settings.');
  }
  if (code === 'auth/web-storage-unsupported') {
    return new Error('Browser storage is blocked. Allow cookies/site data so your sign-in session can stay active.');
  }
  if (code === 'auth/firebase-app-check-token-is-invalid') {
    return new Error('Security check hiccuped—refresh the page and try signing in again.');
  }
  if (code === 'auth/network-request-failed') {
    return new Error('Network connection error. Please check your internet connection.');
  }
  if (code === 'auth/unauthorized-domain') {
    return new Error('This preview domain is not authorized in your Firebase console. Go to Firebase Console > Authentication > Settings > Authorized domains and add this domain.');
  }
  if (code === 'auth/permission-denied-on-the-service') {
    stsRefreshBlocked = true;
    return new Error('Firebase Token Service API (securetoken.googleapis.com) is denied on this project API key. Enable Token Service API in Google Cloud Console Credentials to restore cloud sign-in.');
  }
  if (code === 'auth/user-token-expired' || code === 'auth/invalid-user-token' || code === 'auth/requires-recent-login') {
    return new Error('Your sign-in session gently expired—sign back in to keep everything synced.');
  }
  if (code === 'auth/too-many-requests') {
    return new Error('Too many quick attempts—give it a minute and try again gently.');
  }
  return new Error(msg.replace(/^Firebase:\s*/i, '').replace(/\s*\([^)]+\)\.$/, '').trim() || 'Sign-in hiccuped—please try again in a moment.');
}

async function signInWithEmail(email, password) {
  try {
    stsRefreshBlocked = false;
    return await signInWithEmailAndPassword(auth, String(email || '').trim(), String(password || ''));
  } catch (err) {
    throw mapFirebaseAuthError(err);
  }
}
async function registerWithEmail(email, password) {
  try {
    stsRefreshBlocked = false;
    return await createUserWithEmailAndPassword(auth, String(email || '').trim(), String(password || ''));
  } catch (err) {
    throw mapFirebaseAuthError(err);
  }
}
function googleTokenStorageKey(uid = activeUid) {
  return uid ? `diary75_google_token_${uid}` : 'diary75_google_access_token';
}
function saveGoogleToken(token, uid = activeUid) {
  googleAccessToken = token || null;
  try {
    if (token) {
      sessionStorage.setItem('diary75_google_access_token', token);
      if (uid) {
        localStorage.setItem(`diary75_google_token_${uid}`, token);
        localStorage.setItem('diary75_google_token_owner', uid);
      } else {
        localStorage.setItem('diary75_google_access_token', token);
      }
    } else {
      sessionStorage.removeItem('diary75_google_access_token');
      if (uid) localStorage.removeItem(`diary75_google_token_${uid}`);
      localStorage.removeItem('diary75_google_access_token');
      localStorage.removeItem('diary75_google_token_owner');
    }
  } catch {}
  updateGoogleBadge();
}
function getGoogleToken() {
  if (googleAccessToken) return googleAccessToken;
  try {
    const owner = localStorage.getItem('diary75_google_token_owner') || '';
    if (owner && activeUid && owner !== activeUid) return null;
    const fromSession = sessionStorage.getItem('diary75_google_access_token');
    if (fromSession && (!owner || !activeUid || owner === activeUid)) {
      googleAccessToken = fromSession;
      return fromSession;
    }
    if (activeUid) {
      const fromUid = localStorage.getItem(`diary75_google_token_${activeUid}`);
      if (fromUid) { googleAccessToken = fromUid; return fromUid; }
      return null;
    }
    const fromLocal = localStorage.getItem('diary75_google_access_token');
    if (fromLocal) { googleAccessToken = fromLocal; return fromLocal; }
  } catch {}
  return null;
}
function clearGoogleToken(uid = activeUid) {
  saveGoogleToken(null, uid);
}
function updateGoogleBadge() {
  const has = Boolean(getGoogleToken());
  const badge = $('googleStatusBadge');
  if (badge) {
    badge.textContent = has ? 'Connected · Drive and Calendar active' : 'Not connected — tap Connect Google to enable Drive & Calendar';
    badge.style.color = has ? '#2e7d32' : '';
  }
  const btn = $('connectGoogleBtn');
  if (btn) {
    btn.textContent = has ? 'Reconnect Google' : 'Connect Google';
  }
}
async function signInWithGooglePopup() {
  if (authPopupInFlight) return authPopupInFlight;
  const provider = new GoogleAuthProvider();
  provider.addScope('https://www.googleapis.com/auth/drive.file');
  provider.addScope('https://www.googleapis.com/auth/drive.readonly');
  provider.addScope('https://www.googleapis.com/auth/calendar.events');
  authPopupInFlight = (async () => {
    try {
      stsRefreshBlocked = false;
      await persistenceReady;
      const result = await signInWithPopup(auth, provider);
      const token = GoogleAuthProvider.credentialFromResult(result)?.accessToken || null;
      if (token) saveGoogleToken(token, result.user?.uid);
      updateGoogleBadge();
      return result;
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  })().finally(() => {
    authPopupInFlight = null;
  });
  return authPopupInFlight;
}
async function connectGoogle() {
  const res = await signInWithGooglePopup();
  status(`Connected to Google account (${res.user?.email || 'ready'}). Drive & Calendar are now active.`);
  return res;
}
window.DIARY75AuthActions = {
  signInEmail: signInWithEmail,
  createAccount: registerWithEmail,
  signInGoogle: signInWithGooglePopup,
  connectGoogle,
  signOut: () => {
    stsRefreshBlocked = false;
    clearGoogleToken();
    return signOut(auth);
  }
};
function emitSyncTelemetry(ok, startedAt, error = null) {
  const latencyMs = Math.max(0, Date.now() - Number(startedAt || Date.now()));
  if (ok) {
    lastSyncAt = Date.now();
    lastSyncError = '';
    window.dispatchEvent(new CustomEvent('diary75:sync-telemetry', {
      detail: { ok: true, latencyMs, extrasFallbackUsed, continuityFallbackUsed }
    }));
  } else {
    const code = String(error?.code || 'sync_failed').slice(0, 40);
    lastSyncError = sanitizeSyncError(error);
    window.dispatchEvent(new CustomEvent('diary75:sync-telemetry', {
      detail: { ok: false, latencyMs, extrasFallbackUsed, continuityFallbackUsed, errorCode: code }
    }));
  }
  emitSyncStateChanged();
}
function resumePendingSyncIfNeeded() {
  if (!auth.currentUser || !autoSyncEnabled() || syncInProgress) return;
  if (pendingSyncNeedsCollections || pendingSyncNeedsExtras || pendingSyncNeedsContinuity) {
    queueAutomaticSync();
  }
}
window.DIARY75Sync = {
  syncNow: async () => {
    if (!auth.currentUser) throw new Error('Sign in before syncing.');
    if (syncInProgress) return;
    syncInProgress = true;
    emitSyncStateChanged();
    const syncStartedAt = Date.now();
    try {
      listenerRecoveryAttempts = 0;
      syncRetryAttempts = 0;
      await pullCloud();
      await pushCloud();
      if (activeUid) localStorage.removeItem(`diary75_sync_pending_${activeUid}`);
      emitSyncTelemetry(true, syncStartedAt);
      if (!continuityUnsubscribe || !extrasUnsubscribe || collectionUnsubscribes.length < COLLECTIONS.length) {
        attachRealtimeListeners(auth.currentUser);
      }
    } catch (err) {
      emitSyncTelemetry(false, syncStartedAt, err);
      throw err;
    } finally {
      syncCycleCloudMaps = null;
      syncInProgress = false;
      emitSyncStateChanged();
      resumePendingSyncIfNeeded();
    }
  },
  pushExtrasNow: () => {
    if (!auth.currentUser || !autoSyncEnabled()) return Promise.resolve();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      pendingSyncNeedsExtras = true;
      if (activeUid) localStorage.setItem(`diary75_sync_pending_${activeUid}`, 'true');
      emitSyncStateChanged();
      return Promise.resolve();
    }
    const startedAt = Date.now();
    return pushExtras(auth.currentUser)
      .then(() => emitSyncTelemetry(true, startedAt))
      .catch((err) => {
        emitSyncTelemetry(false, startedAt, err);
        status(`Sync is waiting: ${sanitizeSyncError(err)}`, true);
      });
  },
  pushContinuityNow: () => {
    if (!auth.currentUser || !autoSyncEnabled()) return Promise.resolve();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      pendingSyncNeedsContinuity = true;
      if (activeUid) localStorage.setItem(`diary75_sync_pending_${activeUid}`, 'true');
      emitSyncStateChanged();
      return Promise.resolve();
    }
    const startedAt = Date.now();
    return pushContinuity(auth.currentUser)
      .then(() => emitSyncTelemetry(true, startedAt))
      .catch((err) => {
        emitSyncTelemetry(false, startedAt, err);
        status(`Continuity sync failed: ${sanitizeSyncError(err)}`, true);
      });
  }
};

$('signInBtn')?.addEventListener('click', async e => {
  const button=e.currentTarget; busy(button,true,'Signing in…');
  try { await signInWithEmail($('cloudEmail').value, $('cloudPassword').value); }
  catch (error) { status(error.message, true); }
  finally { busy(button,false); }
});
$('createAccountBtn')?.addEventListener('click', async e => {
  const button=e.currentTarget; busy(button,true,'Creating…');
  try { await registerWithEmail($('cloudEmail').value, $('cloudPassword').value); }
  catch (error) { status(error.message, true); }
  finally { busy(button,false); }
});
$('googleSignInBtn')?.addEventListener('click', async e => {
  const button=e.currentTarget; busy(button,true,'Opening Google…');
  try { await signInWithGooglePopup(); }
  catch (error) { status(error.message, true); }
  finally { busy(button,false); }
});
$('signOutBtn')?.addEventListener('click', () => { window.DIARY75AuthActions.signOut().catch(error => status(error.message, true)); });
$('connectGoogleBtn')?.addEventListener('click', async e => {
  const button = e.currentTarget; busy(button, true, 'Connecting…');
  try { await connectGoogle(); }
  catch (error) { status(error.message, true); }
  finally { busy(button, false); }
});
function escapeHtml(s = '') { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function escapeDriveQuery(s = '') { return String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").trim().slice(0, 120); }
function upsertDriveResource(file) {
  if (!file || !file.id) throw new Error('Invalid Drive file reference.');
  const data = JSON.parse(JSON.stringify(currentData()));
  const id = `drive_${String(file.id).replace(/[^A-Za-z0-9_-]/g, '')}`;
  const rawUrl = file.webViewLink || `https://drive.google.com/file/d/${file.id}/view`;
  const url = window.DIARY75Core?.safeExternalUrl?.(rawUrl) || '';
  if (!url) throw new Error('Drive link could not be verified as a safe URL.');
  const record = { id, title: String(file.name || 'Drive file').slice(0, 160), category: 'Drive', url, notes: `Google Drive file · ${file.mimeType || 'document'}`, updatedAt: Date.now() };
  const idx = data.resources.findIndex(r => r.id === id);
  if (idx >= 0) data.resources[idx] = { ...data.resources[idx], ...record };
  else data.resources.push(record);
  window.DIARY75.replaceData(data);
  return record;
}
async function fetchCalendarEvents(daysAhead = 30) {
  const token = getGoogleToken();
  if (!token) throw new Error('Reconnect with Google and grant Calendar access first.');
  const today = window.DIARY75Core.localDateString();
  const timeMin = `${today}T00:00:00Z`;
  const endDate = window.DIARY75Core.addLocalDays(today, Math.max(1, Math.min(90, Number(daysAhead) || 30)));
  const timeMax = `${endDate}T23:59:59Z`;
  const params = new URLSearchParams({ singleEvents: 'true', orderBy: 'startTime', timeMin, timeMax, maxResults: '100' });
  const response = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    if (response.status === 401) clearGoogleToken();
    throw new Error(`Could not read Google Calendar (${response.status}). Reconnect Google if authorization expired.`);
  }
  const payload = await response.json();
  return (payload.items || []).filter(ev => ev.status !== 'cancelled').map(ev => ({
    id: ev.id,
    title: ev.summary || '(Untitled event)',
    date: ev.start?.date || (ev.start?.dateTime ? ev.start.dateTime.slice(0, 10) : ''),
    time: ev.start?.dateTime ? ev.start.dateTime.slice(11, 16) : 'All day',
    link: window.DIARY75Core?.safeExternalUrl?.(ev.htmlLink || '') || ''
  })).filter(ev => ev.date);
}
async function findCalendarConflicts(daysAhead = 14) {
  const calEvents = await fetchCalendarEvents(daysAhead);
  const data = currentData();
  const conflicts = [];
  for (const ev of calEvents) {
    const plannerItems = [
      ...data.tasks.filter(t => !t.done && t.date === ev.date).map(t => ({ kind: 'task', title: t.title })),
      ...data.assessments.filter(a => !a.done && a.date === ev.date).map(a => ({ kind: 'Uni assessment', title: a.title })),
      ...data.events.filter(e => e.date === ev.date && e.googleCalendarId !== ev.id && String(e.title || '').toLowerCase() !== String(ev.title || '').toLowerCase()).map(e => ({ kind: 'event', title: e.title }))
    ];
    if (plannerItems.length >= 2 || plannerItems.some(i => i.kind === 'Uni assessment')) {
      conflicts.push({ date: ev.date, calendarEvent: ev.title, time: ev.time, plannerItems });
    }
  }
  return { events: calEvents, conflicts };
}
async function searchDriveFiles(query = '') {
  const token = getGoogleToken();
  if (!token) throw new Error('Reconnect with Google to grant Drive file access.');
  const safeQ = escapeDriveQuery(query);
  const q = safeQ ? `trashed = false and name contains '${safeQ}'` : 'trashed = false';
  const params = new URLSearchParams({ q, pageSize: '12', fields: 'files(id,name,mimeType,webViewLink,modifiedTime)', orderBy: 'modifiedTime desc' });
  const response = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    if (response.status === 401) clearGoogleToken();
    throw new Error(`Drive search failed (${response.status}). Reconnect Google if authorization expired.`);
  }
  const payload = await response.json();
  return (payload.files || []).map(f => ({
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    webViewLink: window.DIARY75Core?.safeExternalUrl?.(f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`) || '',
    modifiedTime: f.modifiedTime || ''
  }));
}
async function uploadFileToDrive(file) {
  const token = getGoogleToken();
  if (!token) throw new Error('Reconnect with Google to grant Drive file access.');
  if (!file) throw new Error('Select a file first.');
  if (file.size > 20 * 1024 * 1024) throw new Error('Please choose a file smaller than 20 MB.');
  const metadata = { name: file.name, mimeType: file.type || 'application/octet-stream', description: 'Uploaded from DIARY75' };
  const boundary = 'diary75_' + crypto.randomUUID();
  const body = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${metadata.mimeType}\r\n\r\n`, file, `\r\n--${boundary}--`]);
  const response = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink,size', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` }, body });
  if (!response.ok) {
    if (response.status === 401) clearGoogleToken();
    throw new Error(`Drive upload failed (${response.status}). Reconnect Google and confirm Drive access if authorization expired.`);
  }
  const uploaded = await response.json();
  const saved = upsertDriveResource(uploaded);
  return { file: uploaded, resource: saved };
}
async function downloadDriveFileBase64(fileId, mimeType = '') {
  const token = getGoogleToken();
  if (!token) throw new Error('Reconnect with Google to read Drive files.');
  const isGoogleDoc = /^application\/vnd\.google-apps\./.test(mimeType);
  const url = isGoogleDoc
    ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=application/pdf`
    : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  const resp = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!resp.ok) {
    if (resp.status === 401) clearGoogleToken();
    throw new Error(`Could not read Drive file (${resp.status}).`);
  }
  const blob = await resp.blob();
  if (blob.size > 7 * 1024 * 1024) throw new Error('Drive file exceeds 7 MB instant analysis limit.');
  const b64 = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || '').split(',')[1] || '');
    r.onerror = () => reject(new Error('Failed to decode Drive file.'));
    r.readAsDataURL(blob);
  });
  return { data: b64, mimeType: isGoogleDoc ? 'application/pdf' : (blob.type || mimeType || 'application/octet-stream') };
}
window.DIARY75Integrations = {
  hasGoogleToken: () => Boolean(getGoogleToken()),
  connectGoogle,
  fetchCalendarEvents,
  findCalendarConflicts,
  searchDriveFiles,
  uploadFileToDrive,
  downloadDriveFileBase64,
  saveDriveResource: upsertDriveResource,
  getSyncState: () => buildSyncStateSnapshot()
};

$('googleDriveUpload')?.addEventListener('change', async e => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const { file: uploaded } = await uploadFileToDrive(file);
    status(`Uploaded “${uploaded.name}” to Google Drive and saved it in Resources.`);
  } catch (error) {
    status(error.message, true);
  } finally {
    e.target.value = '';
  }
});
$('calendarSyncBtn')?.addEventListener('click', async () => {
  try {
    const token = getGoogleToken();
    if (!token) throw new Error('Reconnect with Google and grant Calendar access first.');
    const data = currentData();
    const items = [...data.events.map(item => ({item, collection:'events'})), ...data.assessments.map(item => ({item, collection:'assessments'}))];
    let existingByKey = new Map();
    try {
      const existingEvents = await fetchCalendarEvents(90);
      existingByKey = new Map(existingEvents.map(ev => [`${String(ev.title || '').trim().toLowerCase()}|${ev.date}`, ev.id]));
    } catch { /* proceed safely checking local IDs if list scope is restricted */ }
    let count = 0, linked = 0;
    for (const entry of items) {
      const item = entry.item;
      if (item.googleCalendarId) continue;
      const start = item.date;
      if (!DIARY75Core.parseLocalDate(start)) continue;
      const dupKey = `${String(item.title || '').trim().toLowerCase()}|${start}`;
      if (existingByKey.has(dupKey)) {
        item.googleCalendarId = existingByKey.get(dupKey);
        item.updatedAt = Date.now();
        linked++;
        continue;
      }
      const payload = {summary:item.title, description:item.notes || `DIARY75 ${entry.collection}`, start:{date:start}, end:{date:DIARY75Core.addLocalDays(start,1)}};
      const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {method:'POST', headers:{Authorization:`Bearer ${token}`, 'Content-Type':'application/json'}, body:JSON.stringify(payload)});
      if (!response.ok) {
        if (response.status === 401) clearGoogleToken();
        throw new Error(`Calendar sync stopped (${response.status}). Reconnect Google and confirm Calendar access if authorization expired.`);
      }
      item.googleCalendarId = (await response.json()).id;
      item.updatedAt = Date.now();
      count++;
    }
    window.DIARY75.replaceData(data);
    status(`${count} planner events added to Google Calendar${linked ? `, ${linked} matching events linked` : ''}. Existing linked events were skipped.`);
  } catch (error) { status(error.message, true); }
});
$('calendarCheckBtn')?.addEventListener('click', async e => {
  const button = e.currentTarget, box = $('integrationResults');
  busy(button, true, 'Checking…');
  try {
    const { events, conflicts } = await findCalendarConflicts(14);
    if (box) {
      if (!events.length) {
        box.innerHTML = 'No Google Calendar events found in the next 14 days.';
      } else if (!conflicts.length) {
        box.innerHTML = `Checked ${events.length} Calendar event${events.length === 1 ? '' : 's'} in the next 14 days — no overlapping conflicts with your DIARY75 deadlines or busy days.`;
      } else {
        box.innerHTML = `<strong>${conflicts.length} busy day overlap${conflicts.length === 1 ? '' : 's'} found:</strong><div class="integration-list">${conflicts.map(c => `<div class="integration-item"><div class="integration-item-meta"><strong>${escapeHtml(c.date)}</strong> · ${escapeHtml(c.calendarEvent)} (${escapeHtml(c.time)})<div class="taskmeta">Overlaps with: ${escapeHtml(c.plannerItems.map(i => i.title).join(', '))}</div></div></div>`).join('')}</div>`;
      }
    }
    status(`Checked ${events.length} Google Calendar event${events.length === 1 ? '' : 's'}.`);
  } catch (error) {
    if (box) box.textContent = error.message;
    status(error.message, true);
  } finally {
    busy(button, false);
  }
});
$('driveSearchForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  const q = ($('driveSearchInput')?.value || '').trim();
  const btn = $('driveSearchBtn'), box = $('integrationResults');
  busy(btn, true, 'Searching…');
  try {
    const files = await searchDriveFiles(q);
    if (!box) return;
    if (!files.length) {
      box.textContent = q ? `No Drive files matched “${q}”.` : 'No accessible Drive files found yet.';
      return;
    }
    box.innerHTML = `<div class="integration-list">${files.map((f, idx) => { const safeHref = window.DIARY75Core?.safeExternalUrl?.(f.webViewLink) || ''; return `<div class="integration-item"><div class="integration-item-meta">${safeHref ? `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer">${escapeHtml(f.name)}</a>` : `<strong>${escapeHtml(f.name)}</strong>`}<div class="taskmeta">${escapeHtml(f.mimeType || 'file')}</div></div><button type="button" class="btn small soft" data-save-drive-idx="${idx}">Save to Resources</button></div>`; }).join('')}</div>`;
    box.querySelectorAll('[data-save-drive-idx]').forEach(saveBtn => {
      saveBtn.addEventListener('click', () => {
        try {
          const picked = files[Number(saveBtn.dataset.saveDriveIdx)];
          const saved = upsertDriveResource(picked);
          saveBtn.disabled = true;
          saveBtn.textContent = 'Saved';
          status(`Saved “${saved.title}” in Resources.`);
        } catch (err) {
          status(err.message, true);
        }
      });
    });
  } catch (error) {
    if (box) box.textContent = error.message;
    status(error.message, true);
  } finally {
    busy(btn, false);
  }
});

function autoSyncEnabled() { return !!activeUid && localStorage.getItem(autoSyncKey(activeUid)) !== 'false'; }
function queueAutomaticSync(ev) {
  if (!autoSyncEnabled() || !auth.currentUser) return;
  if (ev?.type === 'diary75:extras-changed') pendingSyncNeedsExtras = true;
  else if (ev?.type === 'diary75:continuity-changed') pendingSyncNeedsContinuity = true;
  else pendingSyncNeedsCollections = true;
  localStorage.setItem(`diary75_sync_pending_${activeUid}`, 'true');
  if (navigator.onLine === false) {
    status('Offline. Your changes are saved on this device and queued for sync.');
    emitSyncStateChanged();
    return;
  }
  if (syncInProgress) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    if (syncInProgress || !auth.currentUser || !autoSyncEnabled()) return;
    syncInProgress = true;
    emitSyncStateChanged();
    const syncStartedAt = Date.now();
    const runCollections = pendingSyncNeedsCollections || (!pendingSyncNeedsExtras && !pendingSyncNeedsContinuity);
    const runExtras = pendingSyncNeedsExtras;
    const runContinuity = pendingSyncNeedsContinuity;
    pendingSyncNeedsCollections = false;
    pendingSyncNeedsExtras = false;
    pendingSyncNeedsContinuity = false;
    try {
      if (!runCollections) {
        if (runExtras) await pushExtras(auth.currentUser);
        if (runContinuity) await pushContinuity(auth.currentUser);
      } else if (liveCloudSnapshots.size === COLLECTIONS.length && collectionUnsubscribes.length === COLLECTIONS.length) {
        // Realtime listeners keep cloud docs warm: push directly without 7 redundant getDocs() reads
        syncCycleCloudMaps = new Map(
          Array.from(liveCloudSnapshots.entries()).map(([k, map]) => [k, new Map(map)])
        );
        await pushCloud();
      } else {
        await pullCloud(); await pushCloud();
      }
      localStorage.removeItem(`diary75_sync_pending_${activeUid}`);
      syncRetryAttempts = 0;
      if (syncRetryTimer) { clearTimeout(syncRetryTimer); syncRetryTimer = null; }
      emitSyncTelemetry(true, syncStartedAt);
      status('Everything is up to date.');
    } catch (error) {
      if (runCollections) pendingSyncNeedsCollections = true;
      if (runExtras) pendingSyncNeedsExtras = true;
      if (runContinuity) pendingSyncNeedsContinuity = true;
      emitSyncTelemetry(false, syncStartedAt, error);
      status(`Sync is waiting: ${sanitizeSyncError(error)}`, true);
      if (navigator.onLine !== false && syncRetryAttempts < 4 && !/permission-denied/i.test(String(error?.code || ''))) {
        const delayMs = [4000, 12000, 30000, 60000][syncRetryAttempts++] || 60000;
        if (syncRetryTimer) clearTimeout(syncRetryTimer);
        syncRetryTimer = setTimeout(() => {
          syncRetryTimer = null;
          if (auth.currentUser && autoSyncEnabled() && navigator.onLine !== false && !syncInProgress) {
            queueAutomaticSync();
          }
        }, delayMs);
      }
    } finally {
      syncCycleCloudMaps = null;
      syncInProgress = false;
      emitSyncStateChanged();
      if (navigator.onLine !== false && !lastSyncError && !lastContinuityError) {
        resumePendingSyncIfNeeded();
      }
    }
  }, 1200);
}
let syncRetryAttempts = 0;
let syncRetryTimer = null;
$('autoSyncToggle')?.addEventListener('change', event => {
  if (!activeUid) { event.target.checked = false; return; }
  localStorage.setItem(autoSyncKey(activeUid), event.target.checked ? 'true' : 'false');
  emitSyncStateChanged();
  if (event.target.checked) { status('Automatic sync enabled for this account on this device.'); queueAutomaticSync(); }
  else status('Automatic sync paused. Manual backup and merge are still available.');
});
window.addEventListener('diary75:item-deleted', event => { const detail=event.detail||{}; if(detail.collection && detail.id) markDeleted(detail.collection, detail.id); queueAutomaticSync(event); });
window.addEventListener('diary75:item-restored', event => { const detail=event.detail||{}; if(detail.collection && detail.id) forgetRestored(detail.collection, detail.id); queueAutomaticSync(event); });
window.addEventListener('diary75:data-changed', queueAutomaticSync);
window.addEventListener('diary75:extras-changed', queueAutomaticSync);
window.addEventListener('diary75:continuity-changed', queueAutomaticSync);
window.addEventListener('offline', () => {
  emitSyncStateChanged();
  if (activeUid) status('Offline. Your changes are saved on this device and queued for sync.');
});
window.addEventListener('online', () => {
  listenerRecoveryAttempts = 0;
  syncRetryAttempts = 0;
  emitSyncStateChanged();
  if (!activeUid || !auth.currentUser) return;
  if (!continuityUnsubscribe || !extrasUnsubscribe || collectionUnsubscribes.length < COLLECTIONS.length) {
    attachRealtimeListeners(auth.currentUser);
  }
  if (!autoSyncEnabled()) return;
  const hasPending = localStorage.getItem(`diary75_sync_pending_${activeUid}`) === 'true';
  if (hasPending || lastSyncError || lastContinuityError || !continuityReadOrWriteConfirmed) {
    window.DIARY75Sync?.syncNow?.().catch(err => {
      status(`Sync is waiting: ${sanitizeSyncError(err)}`, true);
    });
  }
});
$('pushCloudBtn')?.addEventListener('click', async e => {
  const button=e.currentTarget;
  const ok = window.diaryConfirm
    ? await window.diaryConfirm('Back up the entries on this device to your DIARY75 cloud account? This adds or updates matching IDs and does not delete cloud-only entries.', { title: 'Back up to cloud', confirmLabel: 'Back up' })
    : false;
  if (!ok) return;
  busy(button,true,'Backing up…');
  const syncStartedAt = Date.now();
  try { await pushCloud(); emitSyncTelemetry(true, syncStartedAt); }
  catch(error) { emitSyncTelemetry(false, syncStartedAt, error); status(sanitizeSyncError(error), true); window.toast?.(sanitizeSyncError(error)); }
  finally { busy(button,false); }
});
$('pullCloudBtn')?.addEventListener('click', async e => {
  const button=e.currentTarget; busy(button,true,'Merging…');
  const syncStartedAt = Date.now();
  try { await pullCloud(); emitSyncTelemetry(true, syncStartedAt); }
  catch(error) { emitSyncTelemetry(false, syncStartedAt, error); status(sanitizeSyncError(error), true); }
  finally { busy(button,false); }
});
function stopRealtimeListeners() {
  if (listenerRecoveryTimer) { clearTimeout(listenerRecoveryTimer); listenerRecoveryTimer = null; }
  listenerRecoveryAttempts = 0;
  if (extrasUnsubscribe) { extrasUnsubscribe(); extrasUnsubscribe = null; }
  if (continuityUnsubscribe) { continuityUnsubscribe(); continuityUnsubscribe = null; }
  while (collectionUnsubscribes.length) {
    try { collectionUnsubscribes.pop()(); } catch {}
  }
  pendingLiveSnapshots.clear();
  liveCloudSnapshots.clear();
  pendingSyncNeedsCollections = false;
  pendingSyncNeedsExtras = false;
  pendingSyncNeedsContinuity = false;
  continuityListenerConfirmed = false;
  if (liveMergeTimer) { clearTimeout(liveMergeTimer); liveMergeTimer = null; }
}
function scheduleListenerRecovery(user) {
  if (!user || activeUid !== user.uid || listenerRecoveryTimer) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (listenerRecoveryAttempts >= 4) return;
  const delayMs = [5000, 15000, 30000, 60000][listenerRecoveryAttempts++] || 60000;
  listenerRecoveryTimer = setTimeout(() => {
    listenerRecoveryTimer = null;
    if (activeUid === user.uid && auth.currentUser?.uid === user.uid && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      attachRealtimeListeners(user);
    }
  }, delayMs);
}
function attachRealtimeListeners(user) {
  if (!user || activeUid !== user.uid) return;
  if (extrasUnsubscribe) { try { extrasUnsubscribe(); } catch {} extrasUnsubscribe = null; }
  if (continuityUnsubscribe) { try { continuityUnsubscribe(); } catch {} continuityUnsubscribe = null; }
  while (collectionUnsubscribes.length) {
    try { collectionUnsubscribes.pop()(); } catch {}
  }
  const subscribeExtrasFallback = () => {
    if (activeUid !== user.uid) return;
    if (extrasUnsubscribe) { try { extrasUnsubscribe(); } catch {} extrasUnsubscribe = null; }
    try {
      extrasUnsubscribe = onSnapshot(doc(db, 'users', user.uid, 'resources', EXTRAS_DOC_ID), snap => {
        extrasFallbackUsed = true;
        if (snap.metadata.hasPendingWrites || !snap.exists()) return;
        try {
          const d = normalizeFirestoreData(snap.data());
          if (typeof d?.payload === 'string') {
            const parsed = JSON.parse(d.payload);
            if (parsed && typeof parsed === 'object') window.DIARY75Extras?.mergeExtras?.(parsed);
          }
        } catch { /* ignore malformed fallback snapshot */ }
      }, err => {
        console.warn('DIARY75 extras fallback listener error:', err?.code || err?.message);
        syncInProgress = false;
        lastSyncError = sanitizeSyncError(err);
        emitSyncStateChanged();
        if (err?.code !== 'permission-denied') scheduleListenerRecovery(user);
      });
    } catch (err) {
      lastSyncError = sanitizeSyncError(err);
      emitSyncStateChanged();
    }
  };
  try {
    extrasUnsubscribe = onSnapshot(doc(db, 'users', user.uid, 'extras', 'state'), snap => {
      extrasFallbackUsed = false;
      if (snap.metadata.hasPendingWrites || !snap.exists()) return;
      try {
        const remote = normalizeFirestoreData(snap.data());
        if (remote && typeof remote === 'object') window.DIARY75Extras?.mergeExtras?.(remote);
      } catch { /* ignore malformed snapshot update */ }
    }, err => {
      if (err?.code === 'permission-denied') {
        subscribeExtrasFallback();
      } else {
        console.warn('DIARY75 extras listener error:', err?.code || err?.message);
        lastSyncError = sanitizeSyncError(err);
        emitSyncStateChanged();
        scheduleListenerRecovery(user);
      }
    });
  } catch (err) {
    lastSyncError = sanitizeSyncError(err);
    emitSyncStateChanged();
  }
  const subscribeContinuityFallback = () => {
    if (activeUid !== user.uid) return;
    if (continuityUnsubscribe) { try { continuityUnsubscribe(); } catch {} continuityUnsubscribe = null; }
    try {
      continuityUnsubscribe = onSnapshot(doc(db, 'users', user.uid, 'resources', CONTINUITY_FALLBACK_ID), snap => {
        continuityFallbackUsed = true;
        if (!snap.metadata.fromCache || (typeof navigator === 'undefined' || navigator.onLine !== false)) {
          listenerRecoveryAttempts = 0;
          const prevContErr = lastContinuityError;
          continuityListenerConfirmed = true;
          continuityReadOrWriteConfirmed = true;
          lastContinuityError = '';
          if (prevContErr && lastSyncError === prevContErr) lastSyncError = '';
          if (!lastContinuitySyncAt) lastContinuitySyncAt = Date.now();
          emitSyncStateChanged();
        }
        if (snap.metadata.hasPendingWrites || !snap.exists()) return;
        try {
          const d = normalizeFirestoreData(snap.data());
          if (typeof d?.payload === 'string') {
            const parsed = JSON.parse(d.payload);
            if (parsed && typeof parsed === 'object') window.DIARY75Friday?.mergeFridayContinuity?.(parsed);
          }
        } catch { /* ignore malformed continuity fallback snapshot */ }
      }, err => {
        console.warn('DIARY75 continuity fallback listener error:', err?.code || err?.message);
        continuitySyncInProgress = false;
        continuityListenerConfirmed = false;
        lastContinuityError = sanitizeSyncError(err);
        emitSyncStateChanged();
        if (err?.code !== 'permission-denied') scheduleListenerRecovery(user);
      });
    } catch (err) {
      continuityListenerConfirmed = false;
      lastContinuityError = sanitizeSyncError(err);
      emitSyncStateChanged();
    }
  };
  try {
    continuityUnsubscribe = onSnapshot(doc(db, 'users', user.uid, 'extras', CONTINUITY_DOC_ID), snap => {
      continuityFallbackUsed = false;
      if (!snap.metadata.fromCache || (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        listenerRecoveryAttempts = 0;
        const prevContErr = lastContinuityError;
        continuityListenerConfirmed = true;
        continuityReadOrWriteConfirmed = true;
        lastContinuityError = '';
        if (prevContErr && lastSyncError === prevContErr) lastSyncError = '';
        if (!lastContinuitySyncAt) lastContinuitySyncAt = Date.now();
        emitSyncStateChanged();
      }
      if (snap.metadata.hasPendingWrites || !snap.exists()) return;
      try {
        const remote = normalizeFirestoreData(snap.data());
        if (remote && typeof remote === 'object') window.DIARY75Friday?.mergeFridayContinuity?.(remote);
      } catch { /* ignore malformed continuity snapshot update */ }
    }, err => {
      if (err?.code === 'permission-denied') {
        subscribeContinuityFallback();
      } else {
        console.warn('DIARY75 continuity listener error:', err?.code || err?.message);
        continuityListenerConfirmed = false;
        lastContinuityError = sanitizeSyncError(err);
        emitSyncStateChanged();
        scheduleListenerRecovery(user);
      }
    });
  } catch (err) {
    continuityListenerConfirmed = false;
    lastContinuityError = sanitizeSyncError(err);
    emitSyncStateChanged();
  }
  for (const name of COLLECTIONS) {
    const colKey = remoteName(name);
    const unsub = onSnapshot(collection(db, 'users', user.uid, colKey), snap => {
      liveCloudSnapshots.set(colKey, new Map(snap.docs.map(d => [d.id, d.data()])));
      if (snap.metadata.hasPendingWrites) return;
      const cloudRows = snap.docs
        .filter(d => !(name === 'resources' && isSystemResourceDocId(d.id)))
        .map(d => {
          const value = normalizeFirestoreData(d.data());
          if (value._diary75Deleted) return { id: d.id, _deleted: true, updatedAt: Number(value._diary75UpdatedAt || 0) };
          const updatedAt = Number(value._diary75UpdatedAt || value.updatedAt || 0);
          delete value._diary75UpdatedAt;
          delete value._diary75Deleted;
          return { ...value, id: d.id, updatedAt };
        });
      pendingLiveSnapshots.set(name, cloudRows);
      if (liveMergeTimer) clearTimeout(liveMergeTimer);
      liveMergeTimer = setTimeout(() => flushLiveSnapshots(user.uid), 180);
    }, err => {
      console.warn(`DIARY75 live sync listener error (${name}):`, err?.code || err?.message);
      lastSyncError = sanitizeSyncError(err);
      emitSyncStateChanged();
      if (err?.code === 'permission-denied') {
        status(`Live sync paused for ${name}: check account permissions.`, true);
      } else if (isFirestoreUnavailableError(err)) {
        scheduleListenerRecovery(user);
      }
    });
    collectionUnsubscribes.push(unsub);
  }
}
function flushLiveSnapshots(uid) {
  if (!uid || activeUid !== uid || !pendingLiveSnapshots.size) return;
  const localData = currentData();
  const tombstones = readTombstones(uid);
  let changed = false;
  for (const [name, cloudRows] of pendingLiveSnapshots.entries()) {
    const resolved = window.DIARY75Core.resolveCollectionSync(localData[name] || [], cloudRows, tombstones, remoteName(name));
    if (JSON.stringify(resolved.items) !== JSON.stringify(localData[name] || [])) {
      localData[name] = resolved.items;
      changed = true;
    }
    const prefix = `${remoteName(name)}:`;
    for (const key of Object.keys(tombstones)) if (key.startsWith(prefix)) delete tombstones[key];
    Object.assign(tombstones, resolved.tombstones);
  }
  pendingLiveSnapshots.clear();
  writeTombstones(tombstones, uid);
  if (changed && window.DIARY75?.replaceData) {
    window.DIARY75.replaceData(localData);
  }
}
const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
});
function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: sanitizeSyncError(error),
    authInfo: {
      signedIn: Boolean(auth.currentUser),
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      providers: (auth.currentUser?.providerData || []).map(p => p.providerId),
    },
    operationType,
    path: String(path || '').replace(/users\/[^/]+/gi, 'users/[account]'),
  };
  console.warn('Firestore Error:', JSON.stringify(errInfo));
  return errInfo;
}
async function testConnection(user) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  if (typeof getDocFromServer !== 'function' || !user?.uid) return true;
  const probePath = `users/${user.uid}/extras/state`;
  try {
    await getDocFromServer(doc(db, 'users', user.uid, 'extras', 'state'));
    return true;
  } catch (err) {
    if (err?.code === 'permission-denied') {
      // Backend is reachable; rules simply restrict /extras until updated
      return true;
    }
    if (isFirestoreUnavailableError(err) || /client is offline/i.test(String(err?.message || ''))) {
      handleFirestoreError(err, OperationType.GET, probePath);
      return false;
    }
    handleFirestoreError(err, OperationType.GET, probePath);
    return true;
  }
}

onAuthStateChanged(auth, async user => {
  stopRealtimeListeners();
  if (authKeepAliveTimer) { clearInterval(authKeepAliveTimer); authKeepAliveTimer = null; }
  const prevUid = activeUid;
  activeUid = user?.uid || null;
  if (!user) {
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
    if (syncRetryTimer) { clearTimeout(syncRetryTimer); syncRetryTimer = null; }
    syncRetryAttempts = 0;
    clearGoogleToken(prevUid);
    lastSyncAt = 0; lastSyncError = ''; lastContinuitySyncAt = 0; lastContinuityError = '';
    continuityReadOrWriteConfirmed = false; continuityListenerConfirmed = false;
    continuityFallbackUsed = false; extrasFallbackUsed = false;
  } else if (prevUid && prevUid !== activeUid) {
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
    if (syncRetryTimer) { clearTimeout(syncRetryTimer); syncRetryTimer = null; }
    syncRetryAttempts = 0;
    clearGoogleToken(prevUid);
    lastSyncAt = 0; lastSyncError = ''; lastContinuitySyncAt = 0; lastContinuityError = '';
    continuityReadOrWriteConfirmed = false; continuityListenerConfirmed = false;
    continuityFallbackUsed = false; extrasFallbackUsed = false;
  }
  window.dispatchEvent(new CustomEvent('diary75:auth-changed', { detail: { uid: activeUid, email: user?.email || '' } }));
  if (user) {
    updateGoogleBadge();
    // Silently keep the ID token warm so long conversations/voice calls never stall on expiry
    authKeepAliveTimer = setInterval(() => {
      if (auth.currentUser && navigator.onLine !== false && !stsRefreshBlocked) {
        window.DIARY75.getIdToken(false).catch(() => {});
      }
    }, 20 * 60_000);
  }
  if ($('autoSyncToggle')) $('autoSyncToggle').checked = autoSyncEnabled();
  if ($('authControls')) $('authControls').hidden = !!user;
  if ($('syncControls')) $('syncControls').hidden = !user;
  if (user) {
    const hasGoogle = Boolean(getGoogleToken());
    const acctText = `Signed in as ${user.email || 'Google account'}${hasGoogle ? ' · Google Drive & Calendar connected' : ''}`;
    if (navigator.onLine === false) {
      status(`${acctText}. Offline — changes saved on this device.`);
      emitSyncStateChanged();
      return;
    }
    if (!autoSyncEnabled()) {
      status(`${acctText}. Automatic sync paused (manual backup available).`);
      attachRealtimeListeners(user);
      emitSyncStateChanged();
    } else {
      status(`${acctText}. Checking cloud sync…`);
      emitSyncStateChanged();
    }
    if (autoSyncEnabled() && !syncInProgress) {
      const reachable = await testConnection(user);
      if (activeUid !== user.uid) return;
      if (!reachable) {
        lastSyncError = 'Network unavailable — will retry automatically.';
        status(`${acctText}. Cloud temporarily unreachable — operating safely in offline mode.`, false);
        emitSyncStateChanged();
        scheduleListenerRecovery(user);
        return;
      }
      attachRealtimeListeners(user);
      syncInProgress = true;
      emitSyncStateChanged();
      const syncStartedAt = Date.now();
      try {
        await pullCloud();
        if (localStorage.getItem(`diary75_sync_pending_${user.uid}`) === 'true') {
          await pushCloud();
          localStorage.removeItem(`diary75_sync_pending_${user.uid}`);
        }
        emitSyncTelemetry(true, syncStartedAt);
        status(`${acctText}. Live cross-device sync is active.`);
      } catch (error) {
        emitSyncTelemetry(false, syncStartedAt, error);
        if (isFirestoreUnavailableError(error)) {
          status(`${acctText}. Offline mode active — changes will sync automatically when connected.`);
        } else {
          handleFirestoreError(error, OperationType.LIST, `users/${user.uid}`);
          status(`Cloud sync note: ${sanitizeSyncError(error)}`, true);
        }
      } finally {
        syncCycleCloudMaps = null;
        syncInProgress = false;
        emitSyncStateChanged();
        resumePendingSyncIfNeeded();
      }
    }
  } else {
    emitSyncStateChanged();
    status('Not signed in. Your planner remains saved on this device.');
  }
});
