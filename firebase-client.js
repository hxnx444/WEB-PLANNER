/* Firebase client integration for DIARY75. Public web config only; security is enforced by Auth, Rules and App Check. */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app-check.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, GoogleAuthProvider, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import { getFirestore, collection, getDocs, doc, getDoc, writeBatch, onSnapshot } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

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
const EXTRAS_DOC_ID = '__diary75_extras__';
const remoteName = name => FIRESTORE_COLLECTION[name] || name;
const $ = id => document.getElementById(id);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app, DATABASE_ID);
window.DIARY75 = Object.assign(window.DIARY75 || {}, {
  getIdToken: async (forceRefresh = false) => {
    const user = auth.currentUser;
    if (!user) throw new Error('Please sign in first.');
    const expMs = Number(user.stsTokenManager?.expirationTime || 0);
    const nearExpiry = expMs > 0 && expMs - Date.now() < 60_000;
    try {
      return await user.getIdToken(Boolean(forceRefresh || nearExpiry));
    } catch {
      await new Promise(r => setTimeout(r, 250));
      try {
        return await user.getIdToken(true);
      } catch {
        throw new Error('Your sign-in session needs a quick refresh—try signing in again.');
      }
    }
  },
  getUid: () => auth.currentUser?.uid || null,
});
async function withFirestoreRetry(fn, attempts = 3) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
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
let activeUid = null;
let googleAccessToken = null;
let extrasUnsubscribe = null;
let collectionUnsubscribes = [];
let liveMergeTimer = null;
const pendingLiveSnapshots = new Map();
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

    if (prototype !== Object.prototype && prototype !== null) {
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
async function pushExtras(user) {
  if (!user || !window.DIARY75Extras?.exportExtras) return;
  const payload = { ...window.DIARY75Extras.exportExtras(), _diary75ExtrasUpdatedAt: Number(window.DIARY75Extras.getUpdatedAt?.() || Date.now()), _diary75Deleted: false };
  // Guard Firestore 1MB doc limit cleanly by omitting oversized photo data URI if needed
  const serialized = JSON.stringify(payload);
  if (serialized.length > 900000 && payload.keepsake?.src?.startsWith('data:')) {
    payload.keepsake = { ...payload.keepsake, src: './assets/pink-porsche.jpg' };
  }
  let batch = writeBatch(db);
  try {
    batch.set(doc(db, 'users', user.uid, 'extras', 'state'), payload, { merge: true });
    await withFirestoreRetry(() => batch.commit());
  } catch (err) {
    if (err?.code === 'permission-denied') {
      // Fallback inside allowed resources collection until updated firestore.rules are deployed
      const fb = writeBatch(db);
      fb.set(doc(db, 'users', user.uid, 'resources', EXTRAS_DOC_ID), { id: EXTRAS_DOC_ID, _diary75Kind: 'extras', payload: JSON.stringify(payload), _diary75UpdatedAt: payload._diary75ExtrasUpdatedAt, _diary75Deleted: false }, { merge: true });
      await withFirestoreRetry(() => fb.commit());
    } else {
      throw err;
    }
  }
}
async function pullExtras(user) {
  if (!user || !window.DIARY75Extras?.mergeExtras) return false;
  let remote = null;
  try {
    const snap = await withFirestoreRetry(() => getDoc(doc(db, 'users', user.uid, 'extras', 'state')));
    if (snap.exists()) remote = normalizeFirestoreData(snap.data());
  } catch (err) {
    if (err?.code !== 'permission-denied') return false;
  }
  if (!remote) {
    try {
      const snap = await withFirestoreRetry(() => getDoc(doc(db, 'users', user.uid, 'resources', EXTRAS_DOC_ID)));
      if (snap.exists()) {
        const d = normalizeFirestoreData(snap.data());
        if (typeof d.payload === 'string') remote = JSON.parse(d.payload);
      }
    } catch {
      return false;
    }
  }
  if (remote && typeof remote === 'object') {
    window.DIARY75Extras.mergeExtras(remote);
    return true;
  }
  return false;
}
async function pushCloud() {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in before backing up.');
  const data = currentData();
  const tombstones = readTombstones(user.uid);
  let batch = writeBatch(db), writes = 0, skipped = 0;
  for (const name of COLLECTIONS) {
    const remote = await withFirestoreRetry(() => getDocs(collection(db, 'users', user.uid, remoteName(name))));
    const cloudById = new Map(remote.docs.map(d => [d.id, d.data()]));
    for (const item of data[name]) {
      if (name === 'resources' && item.id === EXTRAS_DOC_ID) continue;
      const cloud = cloudById.get(item.id);
      const deletedAt = tombstones[`${remoteName(name)}:${item.id}`] || 0;
      if (deletedAt) continue;
      if (cloud?._diary75Deleted && Number(item.updatedAt || 0) <= Number(cloud._diary75UpdatedAt || 0)) { skipped++; continue; }
      if (cloud && Number(cloud._diary75UpdatedAt || 0) > Number(item.updatedAt || 0)) { skipped++; continue; }
      const safe = { ...item, _diary75UpdatedAt: Number(item.updatedAt || Date.now()), _diary75Deleted: false };
      batch.set(doc(db, 'users', user.uid, remoteName(name), item.id), safe, { merge: true });
      writes++;
      if (writes % 450 === 0) { const commitBatch = batch; await withFirestoreRetry(() => commitBatch.commit()); batch = writeBatch(db); }
    }
  }
  for (const [key, deletedAt] of Object.entries(tombstones)) {
    const split = key.indexOf(':'); const collectionName = key.slice(0, split), id = key.slice(split + 1);
    if (!COLLECTIONS.some(name => remoteName(name) === collectionName)) continue;
    if (collectionName === 'resources' && id === EXTRAS_DOC_ID) continue;
    const existing = await withFirestoreRetry(() => getDoc(doc(db, 'users', user.uid, collectionName, id)));
    const cloudEntry = existing.exists() ? existing.data() : null;
    if (cloudEntry && Number(cloudEntry._diary75UpdatedAt || 0) > Number(deletedAt || 0)) { skipped++; continue; }
    batch.set(doc(db, 'users', user.uid, collectionName, id), { id, _diary75Deleted: true, _diary75UpdatedAt: deletedAt }, { merge: true });
    writes++; if (writes % 450 === 0) { const commitBatch = batch; await withFirestoreRetry(() => commitBatch.commit()); batch = writeBatch(db); }
  }
  if (writes % 450) { const finalBatch = batch; await withFirestoreRetry(() => finalBatch.commit()); }
  await pushExtras(user);
  status(`Sync complete. ${writes} cloud changes uploaded (plus personal extras); ${skipped} newer cloud entries preserved.`);
}
async function pullCloud() {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in before merging cloud data.');
  const localData = currentData();
  const tombstones = readTombstones(user.uid);
  let checked = 0;
  for (const name of COLLECTIONS) {
    const snap = await withFirestoreRetry(() => getDocs(collection(db, 'users', user.uid, remoteName(name))));
    const cloudRows = snap.docs
      .filter(d => !(name === 'resources' && d.id === EXTRAS_DOC_ID))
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
    const prefix = `${remoteName(name)}:`;
    for (const key of Object.keys(tombstones)) if (key.startsWith(prefix)) delete tombstones[key];
    Object.assign(tombstones, resolved.tombstones);
  }
  writeTombstones(tombstones, user.uid);
  window.DIARY75.replaceData(localData);
  const extrasMerged = await pullExtras(user);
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
  if (code === 'auth/popup-blocked') {
    return new Error('Google sign-in popup was blocked by your browser. Please allow popups for this site.');
  }
  if (code === 'auth/network-request-failed') {
    return new Error('Network connection error. Please check your internet connection.');
  }
  if (code === 'auth/unauthorized-domain') {
    return new Error('This preview domain is not authorized in your Firebase console. Go to Firebase Console > Authentication > Settings > Authorized domains and add this domain.');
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
    return await signInWithEmailAndPassword(auth, String(email || '').trim(), String(password || ''));
  } catch (err) {
    throw mapFirebaseAuthError(err);
  }
}
async function registerWithEmail(email, password) {
  try {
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
      if (uid) localStorage.setItem(`diary75_google_token_${uid}`, token);
      localStorage.setItem('diary75_google_access_token', token);
    } else {
      sessionStorage.removeItem('diary75_google_access_token');
      if (uid) localStorage.removeItem(`diary75_google_token_${uid}`);
      localStorage.removeItem('diary75_google_access_token');
    }
  } catch {}
  updateGoogleBadge();
}
function getGoogleToken() {
  if (googleAccessToken) return googleAccessToken;
  try {
    const fromSession = sessionStorage.getItem('diary75_google_access_token');
    if (fromSession) { googleAccessToken = fromSession; return fromSession; }
    if (activeUid) {
      const fromUid = localStorage.getItem(`diary75_google_token_${activeUid}`);
      if (fromUid) { googleAccessToken = fromUid; return fromUid; }
    }
    const fromLocal = localStorage.getItem('diary75_google_access_token');
    if (fromLocal) { googleAccessToken = fromLocal; return fromLocal; }
  } catch {}
  return null;
}
function clearGoogleToken() {
  saveGoogleToken(null, activeUid);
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
  const provider = new GoogleAuthProvider();
  provider.addScope('https://www.googleapis.com/auth/drive.file');
  provider.addScope('https://www.googleapis.com/auth/drive.readonly');
  provider.addScope('https://www.googleapis.com/auth/calendar.events');
  try {
    const result = await signInWithPopup(auth, provider);
    const token = GoogleAuthProvider.credentialFromResult(result)?.accessToken || null;
    if (token) saveGoogleToken(token, result.user?.uid);
    updateGoogleBadge();
    return result;
  } catch (err) {
    throw mapFirebaseAuthError(err);
  }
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
    clearGoogleToken();
    return signOut(auth);
  }
};
window.DIARY75Sync = {
  syncNow: async () => {
    if (!auth.currentUser) throw new Error('Sign in before syncing.');
    if (syncInProgress) return;
    syncInProgress = true;
    try {
      await pullCloud();
      await pushCloud();
      if (activeUid) localStorage.removeItem(`diary75_sync_pending_${activeUid}`);
    } finally {
      syncInProgress = false;
    }
  },
  pushExtrasNow: () => {
    if (!auth.currentUser || !autoSyncEnabled()) return Promise.resolve();
    return pushExtras(auth.currentUser).catch(() => {});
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
  getSyncState: () => ({
    signedIn: Boolean(auth.currentUser),
    email: auth.currentUser?.email || '',
    autoSync: autoSyncEnabled(),
    online: navigator.onLine,
    pending: Boolean(activeUid && localStorage.getItem(`diary75_sync_pending_${activeUid}`) === 'true'),
    googleConnected: Boolean(getGoogleToken())
  })
};

$('googleDriveUpload')?.addEventListener('change', async e => { const file=e.target.files?.[0]; if(!file)return; try { const token=getGoogleToken(); if(!token) throw new Error('Reconnect with Google to grant Drive file access.'); if(file.size>20*1024*1024) throw new Error('Please choose a file smaller than 20 MB.'); const metadata={name:file.name,mimeType:file.type||'application/octet-stream',description:'Uploaded from DIARY75'}; const boundary='diary75_'+crypto.randomUUID(); const body=new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${metadata.mimeType}\r\n\r\n`,file,`\r\n--${boundary}--`]); const response=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink,size',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':`multipart/related; boundary=${boundary}`},body}); if(!response.ok) { if(response.status===401) clearGoogleToken(); throw new Error(`Drive upload failed (${response.status}). Reconnect Google and confirm Drive access if authorization expired.`); } const uploaded=await response.json(); upsertDriveResource(uploaded); status(`Uploaded “${uploaded.name}” to Google Drive and saved it in Resources.`); } catch(error) { status(error.message,true); } finally { e.target.value=''; } });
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
    box.innerHTML = `<div class="integration-list">${files.map((f, idx) => `<div class="integration-item"><div class="integration-item-meta"><a href="${escapeHtml(f.webViewLink)}" target="_blank" rel="noopener noreferrer">${escapeHtml(f.name)}</a><div class="taskmeta">${escapeHtml(f.mimeType || 'file')}</div></div><button type="button" class="btn small soft" data-save-drive-idx="${idx}">Save to Resources</button></div>`).join('')}</div>`;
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
function queueAutomaticSync() {
  if (!autoSyncEnabled() || !auth.currentUser || syncInProgress) return;
  localStorage.setItem(`diary75_sync_pending_${activeUid}`, 'true');
  if (!navigator.onLine) { status('Offline. Your changes are saved on this device and queued for sync.'); return; }
  clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    if (syncInProgress || !auth.currentUser || !autoSyncEnabled()) return;
    syncInProgress = true;
    try { await pullCloud(); await pushCloud(); localStorage.removeItem(`diary75_sync_pending_${activeUid}`); status('Everything is up to date.'); }
    catch (error) { status(`Sync is waiting: ${error.message}`, true); }
    finally { syncInProgress = false; }
  }, 1200);
}
$('autoSyncToggle')?.addEventListener('change', event => {
  if (!activeUid) { event.target.checked = false; return; }
  localStorage.setItem(autoSyncKey(activeUid), event.target.checked ? 'true' : 'false');
  if (event.target.checked) { status('Automatic sync enabled for this account on this device.'); queueAutomaticSync(); }
  else status('Automatic sync paused. Manual backup and merge are still available.');
});
window.addEventListener('diary75:item-deleted', event => { const detail=event.detail||{}; if(detail.collection && detail.id) markDeleted(detail.collection, detail.id); queueAutomaticSync(); });
window.addEventListener('diary75:item-restored', event => { const detail=event.detail||{}; if(detail.collection && detail.id) forgetRestored(detail.collection, detail.id); queueAutomaticSync(); });
window.addEventListener('diary75:data-changed', queueAutomaticSync);
window.addEventListener('diary75:extras-changed', queueAutomaticSync);
window.addEventListener('online', () => { if (activeUid && localStorage.getItem(`diary75_sync_pending_${activeUid}`) === 'true') queueAutomaticSync(); });
$('pushCloudBtn')?.addEventListener('click', async e => {
  const button=e.currentTarget;
  const ok = window.diaryConfirm
    ? await window.diaryConfirm('Back up the entries on this device to your DIARY75 cloud account? This adds or updates matching IDs and does not delete cloud-only entries.', { title: 'Back up to cloud', confirmLabel: 'Back up' })
    : confirm('Back up the entries on this device to your DIARY75 cloud account? This adds or updates matching IDs and does not delete cloud-only entries.');
  if (!ok) return;
  busy(button,true,'Backing up…'); try { await pushCloud(); } catch(error) { status(error.message, true); window.toast?.(error.message); } finally { busy(button,false); }
});
$('pullCloudBtn')?.addEventListener('click', async e => {
  const button=e.currentTarget; busy(button,true,'Merging…'); try { await pullCloud(); } catch(error) { status(error.message, true); } finally { busy(button,false); }
});
function stopRealtimeListeners() {
  if (extrasUnsubscribe) { extrasUnsubscribe(); extrasUnsubscribe = null; }
  while (collectionUnsubscribes.length) {
    try { collectionUnsubscribes.pop()(); } catch {}
  }
  pendingLiveSnapshots.clear();
  if (liveMergeTimer) { clearTimeout(liveMergeTimer); liveMergeTimer = null; }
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
onAuthStateChanged(auth, async user => {
  stopRealtimeListeners();
  activeUid = user?.uid || null;
  window.dispatchEvent(new CustomEvent('diary75:auth-changed', { detail: { uid: activeUid, email: user?.email || '' } }));
  if (!user) { clearGoogleToken(); }
  else { updateGoogleBadge(); }
  if ($('autoSyncToggle')) $('autoSyncToggle').checked = autoSyncEnabled();
  if ($('authControls')) $('authControls').hidden = !!user;
  if ($('syncControls')) $('syncControls').hidden = !user;
  if (user) {
    const hasGoogle = Boolean(getGoogleToken());
    status(`Signed in as ${user.email || 'Google account'}${hasGoogle ? ' · Google Drive & Calendar connected' : ''}. Live cross-device sync is active.`);
    extrasUnsubscribe = onSnapshot(doc(db, 'users', user.uid, 'extras', 'state'), snap => {
      if (snap.metadata.hasPendingWrites || !snap.exists()) return;
      try {
        const remote = normalizeFirestoreData(snap.data());
        if (remote && typeof remote === 'object') window.DIARY75Extras?.mergeExtras?.(remote);
      } catch { /* ignore malformed snapshot update */ }
    }, () => {});
    for (const name of COLLECTIONS) {
      const unsub = onSnapshot(collection(db, 'users', user.uid, remoteName(name)), snap => {
        if (snap.metadata.hasPendingWrites) return;
        const cloudRows = snap.docs
          .filter(d => !(name === 'resources' && d.id === EXTRAS_DOC_ID))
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
      }, () => {});
      collectionUnsubscribes.push(unsub);
    }
    if (autoSyncEnabled() && !syncInProgress) {
      syncInProgress = true;
      try {
        await pullCloud();
        if (localStorage.getItem(`diary75_sync_pending_${user.uid}`) === 'true') {
          await pushCloud();
          localStorage.removeItem(`diary75_sync_pending_${user.uid}`);
        }
      } catch (error) {
        status(`Cloud sync note: ${error.message}`, true);
      } finally {
        syncInProgress = false;
      }
    }
  } else {
    status('Not signed in. Your planner remains saved on this device.');
  }
});
