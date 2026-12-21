/* Firebase client integration for DIARY75. Public web config only; security is enforced by Auth, Rules and App Check. */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app-check.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, GoogleAuthProvider, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import { getFirestore, collection, getDocs, doc, getDoc, writeBatch } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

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
const remoteName = name => FIRESTORE_COLLECTION[name] || name;
const $ = id => document.getElementById(id);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app, DATABASE_ID);
window.DIARY75 = Object.assign(window.DIARY75 || {}, { getIdToken: () => auth.currentUser ? auth.currentUser.getIdToken() : Promise.reject(new Error('Sign in first.')), getUid: () => auth.currentUser?.uid || null });
let appCheckReady = false;
let syncTimer = null;
let syncInProgress = false;
let activeUid = null;
let googleAccessToken = null;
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
async function pushCloud() {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in before backing up.');
  const data = currentData();
  const tombstones = readTombstones(user.uid);
  let batch = writeBatch(db), writes = 0, skipped = 0;
  for (const name of COLLECTIONS) {
    const remote = await getDocs(collection(db, 'users', user.uid, remoteName(name)));
    const cloudById = new Map(remote.docs.map(d => [d.id, d.data()]));
    for (const item of data[name]) {
      const cloud = cloudById.get(item.id);
      const deletedAt = tombstones[`${remoteName(name)}:${item.id}`] || 0;
      if (deletedAt) continue;
      if (cloud?._diary75Deleted && Number(item.updatedAt || 0) <= Number(cloud._diary75UpdatedAt || 0)) { skipped++; continue; }
      if (cloud && Number(cloud._diary75UpdatedAt || 0) > Number(item.updatedAt || 0)) { skipped++; continue; }
      const safe = { ...item, _diary75UpdatedAt: Number(item.updatedAt || Date.now()), _diary75Deleted: false };
      batch.set(doc(db, 'users', user.uid, remoteName(name), item.id), safe, { merge: true });
      writes++;
      if (writes % 450 === 0) { await batch.commit(); batch = writeBatch(db); }
    }
  }
  for (const [key, deletedAt] of Object.entries(tombstones)) {
    const split = key.indexOf(':'); const collectionName = key.slice(0, split), id = key.slice(split + 1);
    if (!COLLECTIONS.some(name => remoteName(name) === collectionName)) continue;
    const existing = await getDoc(doc(db, 'users', user.uid, collectionName, id));
    const cloudEntry = existing.exists() ? existing.data() : null;
    if (cloudEntry && Number(cloudEntry._diary75UpdatedAt || 0) > Number(deletedAt || 0)) { skipped++; continue; }
    batch.set(doc(db, 'users', user.uid, collectionName, id), { id, _diary75Deleted: true, _diary75UpdatedAt: deletedAt }, { merge: true });
    writes++; if (writes % 450 === 0) { await batch.commit(); batch = writeBatch(db); }
  }
  if (writes % 450) await batch.commit();
  status(`Sync complete. ${writes} cloud changes uploaded; ${skipped} newer cloud entries preserved.`);
}
async function pullCloud() {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in before merging cloud data.');
  const localData = currentData();
  const tombstones = readTombstones(user.uid);
  let checked = 0;
  for (const name of COLLECTIONS) {
    const snap = await getDocs(collection(db, 'users', user.uid, remoteName(name)));
    const cloudRows = snap.docs.map(d => {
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
  status(`Cloud merge complete. ${checked} records checked. Newer edits and deletion markers were reconciled.`);
}

$('signInBtn')?.addEventListener('click', async e => {
  const button=e.currentTarget; busy(button,true,'Signing in…');
  try { await signInWithEmailAndPassword(auth, $('cloudEmail').value.trim(), $('cloudPassword').value); }
  catch (error) { status(error.message, true); }
  finally { busy(button,false); }
});
$('createAccountBtn')?.addEventListener('click', async e => {
  const button=e.currentTarget; busy(button,true,'Creating…');
  try { await createUserWithEmailAndPassword(auth, $('cloudEmail').value.trim(), $('cloudPassword').value); }
  catch (error) { status(error.message, true); }
  finally { busy(button,false); }
});
$('googleSignInBtn')?.addEventListener('click', async e => {
  const button=e.currentTarget; busy(button,true,'Opening Google…');
  try { const provider = new GoogleAuthProvider(); provider.addScope('https://www.googleapis.com/auth/drive.file'); provider.addScope('https://www.googleapis.com/auth/calendar.events'); const result = await signInWithPopup(auth, provider); googleAccessToken = GoogleAuthProvider.credentialFromResult(result)?.accessToken || null; if (googleAccessToken) sessionStorage.setItem('diary75_google_access_token', googleAccessToken); }
  catch (error) { status(error.message, true); }
  finally { busy(button,false); }
});
$('signOutBtn')?.addEventListener('click', () => { googleAccessToken=null; sessionStorage.removeItem('diary75_google_access_token'); signOut(auth).catch(error => status(error.message, true)); });
$('googleDriveUpload')?.addEventListener('change', async e => { const file=e.target.files?.[0]; if(!file)return; try { const token=googleAccessToken||sessionStorage.getItem('diary75_google_access_token'); if(!token) throw new Error('Reconnect with Google to grant Drive file access.'); if(file.size>20*1024*1024) throw new Error('Please choose a file smaller than 20 MB.'); const metadata={name:file.name,mimeType:file.type||'application/octet-stream',description:'Uploaded from DIARY75'}; const boundary='diary75_'+crypto.randomUUID(); const body=new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${metadata.mimeType}\r\n\r\n`,file,`\r\n--${boundary}--`]); const response=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink,size',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':`multipart/related; boundary=${boundary}`},body}); if(!response.ok) { if(response.status===401) { googleAccessToken=null; sessionStorage.removeItem('diary75_google_access_token'); } throw new Error(`Drive upload failed (${response.status}). Reconnect Google and confirm Drive access if authorization expired.`); } const uploaded=await response.json(); currentData().resources.push({id:`drive_${uploaded.id}`,title:uploaded.name,category:'Drive',url:uploaded.webViewLink||`https://drive.google.com/file/d/${uploaded.id}/view`,notes:`Google Drive file · ${uploaded.mimeType}` ,updatedAt:Date.now()}); window.DIARY75.replaceData(currentData()); status(`Uploaded “${uploaded.name}” to Google Drive and saved it in Resources.`); } catch(error) { status(error.message,true); } finally { e.target.value=''; } });
$('calendarSyncBtn')?.addEventListener('click', async () => {
  try {
    const token = googleAccessToken || sessionStorage.getItem('diary75_google_access_token');
    if (!token) throw new Error('Reconnect with Google and grant Calendar access first.');
    const data = currentData();
    const items = [...data.events.map(item => ({item, collection:'events'})), ...data.assessments.map(item => ({item, collection:'assessments'}))];
    let count = 0;
    for (const entry of items) {
      const item = entry.item;
      if (item.googleCalendarId) continue;
      const start = item.date;
      if (!DIARY75Core.parseLocalDate(start)) continue;
      const payload = {summary:item.title, description:item.notes || `DIARY75 ${entry.collection}`, start:{date:start}, end:{date:DIARY75Core.addLocalDays(start,1)}};
      const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {method:'POST', headers:{Authorization:`Bearer ${token}`, 'Content-Type':'application/json'}, body:JSON.stringify(payload)});
      if (!response.ok) {
        if (response.status === 401) { googleAccessToken = null; sessionStorage.removeItem('diary75_google_access_token'); }
        throw new Error(`Calendar sync stopped (${response.status}). Reconnect Google and confirm Calendar access if authorization expired.`);
      }
      item.googleCalendarId = (await response.json()).id;
      item.updatedAt = Date.now();
      count++;
    }
    window.DIARY75.replaceData(data);
    status(`${count} planner events added to Google Calendar. Existing linked events were skipped.`);
  } catch (error) { status(error.message, true); }
});

function autoSyncEnabled() { return !!activeUid && localStorage.getItem(autoSyncKey(activeUid)) === 'true'; }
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
window.addEventListener('diary75:data-changed', queueAutomaticSync);
window.addEventListener('online', () => { if (activeUid && localStorage.getItem(`diary75_sync_pending_${activeUid}`) === 'true') queueAutomaticSync(); });
$('pushCloudBtn')?.addEventListener('click', async e => {
  const button=e.currentTarget; if (!confirm('Back up the entries on this device to your DIARY75 cloud account? This adds or updates matching IDs and does not delete cloud-only entries.')) return;
  busy(button,true,'Backing up…'); try { await pushCloud(); } catch(error) { status(error.message, true); } finally { busy(button,false); }
});
$('pullCloudBtn')?.addEventListener('click', async e => {
  const button=e.currentTarget; busy(button,true,'Merging…'); try { await pullCloud(); } catch(error) { status(error.message, true); } finally { busy(button,false); }
});
onAuthStateChanged(auth, user => {
  activeUid = user?.uid || null;
  window.dispatchEvent(new Event('diary75:auth-changed'));
  if (!user) { googleAccessToken=null; sessionStorage.removeItem('diary75_google_access_token'); }
  if ($('autoSyncToggle')) $('autoSyncToggle').checked = autoSyncEnabled();
  if ($('authControls')) $('authControls').hidden = !!user;
  if ($('syncControls')) $('syncControls').hidden = !user;
  if (user) status(`Signed in as ${user.email || 'Google account'}. ${appCheckReady ? 'App Check initialized.' : 'App Check initialization failed. Check the site key and provider configuration.'}`);
  else status('Not signed in. Your planner remains saved on this device.');
  if (user && localStorage.getItem(`diary75_sync_pending_${user.uid}`) === 'true') queueAutomaticSync();
});
