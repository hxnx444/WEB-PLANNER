const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const client = fs.readFileSync(path.join(root, "firebase-client.js"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");

test("settings exposes account controls and an explicit cloud backup/merge flow", () => {
  for (const id of [
    "cloudEmail",
    "cloudPassword",
    "signInBtn",
    "createAccountBtn",
    "googleSignInBtn",
    "pushCloudBtn",
    "pullCloudBtn",
    "signOutBtn",
  ])
    assert.match(html, new RegExp(`id="${id}"`));
  assert.match(client, /Back up the entries on this device/);
  assert.match(client, /applyMergedData/);
});
test("Firebase uses the configured project, named database, long-polling transport, offline cache, and Enterprise App Check site key", () => {
  assert.match(client, /gen-lang-client-0458754000/);
  assert.match(
    client,
    /ai-studio-android-diary75m-289cee1d-f269-46f2-af1e-5081b20cb544/,
  );
  assert.match(client, /initializeFirestore/);
  assert.match(client, /experimentalAutoDetectLongPolling:\s*true/);
  assert.match(client, /persistentLocalCache/);
  assert.match(client, /async function testConnection\(user\)/);
  assert.match(client, /function handleFirestoreError\(error, operationType, path\)/);
  assert.match(client, /ReCaptchaEnterpriseProvider/);
  assert.match(client, /6LcOhU0uAAAAABUL4b1NWY_6ueKihV6Sds-dG968/);
});
test("cloud writes are scoped beneath the authenticated user and supported collections", () => {
  assert.match(
    client,
    /doc\(db, 'users', user\.uid, remoteName\(name\), item\.id\)/,
  );
  assert.match(
    client,
    /const COLLECTIONS = \['tasks','events','journal','assessments','goals','workouts','resources'\]/,
  );
  assert.match(client, /journal: 'journals'/);
  assert.match(client, /onAuthStateChanged/);
});
test("Firebase module is included in the app and service worker shell", () => {
  assert.match(html, /type="module" src="\.\/firebase-client\.js"/);
  assert.match(sw, /firebase-client\.js/);
});

test("automatic sync is opt-in, account-scoped, and queues while offline", () => {
  assert.match(html, /id=\"autoSyncToggle\"/);
  assert.match(client, /diary75_auto_sync_\$\{uid\}/);
  assert.match(client, /if \(!autoSyncEnabled\(\) \|\| !auth\.currentUser/);
  assert.match(client, /diary75_sync_pending/);
  assert.match(client, /addEventListener\('online'/);
  assert.match(client, /await pullCloud\(\); await pushCloud\(\)/);
});

test("resource links are protocol-checked before being rendered or saved", () => {
  assert.match(html, /safeExternalUrl\(r\.url\)/);
  assert.match(html, /Please use a valid http:\/\/ or https:\/\/ link/);
  assert.match(html, /rel="noopener noreferrer"/);
});

test("mobile navigation and primary controls meet larger touch-target sizing", () => {
  assert.match(html, /button\{cursor:pointer;min-height:44px\}/);
  assert.match(html, /min-height:48px;min-width:48px/);
  assert.match(html, /\.check\{appearance:none;width:22px;height:22px/);
});

test("cloud deletion markers are written and consumed during merge", () => {
  assert.match(client, /diary75:item-deleted/);
  assert.match(client, /_diary75Deleted: true/);
  assert.match(client, /value\._diary75Deleted/);
  assert.match(client, /tombstoneKey/);
});

test("Google sign-in requests Drive file and Calendar event scopes", () => {
  assert.match(client, /www\.googleapis\.com\/auth\/drive\.file/);
  assert.match(client, /www\.googleapis\.com\/auth\/calendar\.events/);
});

test("Drive upload and Calendar event export have explicit user controls", () => {
  assert.match(html, /id="googleDriveUpload"/);
  assert.match(html, /id="calendarSyncBtn"/);
  assert.match(client, /upload\/drive\/v3\/files\?uploadType=multipart/);
  assert.match(client, /calendar\/v3\/calendars\/primary\/events/);
  assert.match(client, /file\.size\s*>\s*20\s*\*\s*1024\s*\*\s*1024/);
});

test("cloud merge uses deletion-aware reconciliation and applies the reconciled dataset", () => {
  assert.match(
    client,
    /resolveCollectionSync\(localData\[name\], cloudRows, tombstones, remoteName\(name\)\)/,
  );
  assert.match(client, /window\.DIARY75\.replaceData\(localData\)/);
  assert.doesNotMatch(client, /const deletedIds = new Set/);
});
test("offline sync pending state is scoped to the signed-in account", () => {
  assert.match(client, /diary75_sync_pending_\$\{activeUid\}/);
  assert.match(client, /diary75_sync_pending_\$\{user\.uid\}/);
});

test("push protects newer cloud edits from stale local deletion markers", () => {
  assert.match(
    client,
    /getDoc\(doc\(db, 'users', user\.uid, collectionName, id\)\)/,
  );
  assert.match(
    client,
    /Number\(cloudEntry\._diary75UpdatedAt \|\| 0\) > Number\(deletedAt \|\| 0\)/,
  );
  assert.match(
    client,
    /cloud\?\._diary75Deleted && Number\(item\.updatedAt \|\| 0\) <= Number\(cloud\._diary75UpdatedAt \|\| 0\)/,
  );
});

test("calendar export stores returned event IDs on the original planner records", () => {
  assert.match(
    client,
    /const items = \[\.\.\.data\.events\.map\(item => \(\{item, collection:'events'\}\)\)/,
  );
  assert.match(
    client,
    /item\.googleCalendarId = \(await response\.json\(\)\)\.id/,
  );
  assert.match(client, /window\.DIARY75\.replaceData\(data\)/);
});

test("FRIDAY interface, secure built-in voice, approval and undo are wired", () => {
  assert.match(html, /id="page-friday"/);
  assert.doesNotMatch(html, /id="fridayEndpoint"/);
  assert.doesNotMatch(html, /id="fridayVoiceSelect"/);
  assert.match(html, /id="fridayApply"/);
  assert.match(html, /id="fridayUndo"/);
  assert.match(html, /friday-client\.js/);
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  assert.match(friday, /Authorization:`Bearer \$\{token\}`/);
  assert.match(friday, /confirm\(`Apply these changes/);
  assert.match(friday, /applyPlannerActions/);
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  assert.match(srv, /metadata\/x509\/securetoken@system\.gserviceaccount\.com/);
});

test("FRIDAY server proxy keeps model credentials server-side and checks Firebase identity", () => {
  const worker = fs.readFileSync(path.join(root, "worker", "index.js"), "utf8");
  assert.match(worker, /env\.GEMINI_API_KEY/);
  assert.match(worker, /accounts:lookup/);
  assert.match(worker, /ALLOWED_ORIGIN/);
  assert.doesNotMatch(client, /GEMINI_API_KEY/);
});

test("FRIDAY action validator rejects unsupported collections and malformed IDs", () => {
  const actions = require("../friday-actions.js");
  assert.throws(() =>
    actions.validatePlannerAction({
      op: "create",
      collection: "admin",
      title: "No",
    }),
  );
  assert.throws(() =>
    actions.validatePlannerAction({
      op: "delete",
      collection: "tasks",
      id: "bad id",
    }),
  );
  assert.equal(
    actions.validatePlannerAction({
      op: "create",
      collection: "tasks",
      title: "Study",
    }).title,
    "Study",
  );
});

test("FRIDAY action application creates, updates, completes and deletes only supported planner entries", () => {
  const actions = require("../friday-actions.js");
  const data = {
    tasks: [{ id: "t1", title: "Old", date: "2026-12-22", done: false }],
    events: [],
    assessments: [],
    journal: [],
    goals: [],
    workouts: [],
    resources: [],
  };
  const created = actions.applyPlannerActions(data, [
    {
      op: "create",
      collection: "events",
      title: "Meeting",
      date: "2026-12-23",
    },
  ]);
  assert.equal(created.data.events.length, 1);
  const changed = actions.applyPlannerActions(data, [
    { op: "update", collection: "tasks", id: "t1", title: "New title" },
    { op: "complete", collection: "tasks", id: "t1" },
  ]);
  assert.equal(changed.data.tasks[0].title, "New title");
  assert.equal(changed.data.tasks[0].done, true);
  assert.equal(data.tasks[0].title, "Old");
  const removed = actions.applyPlannerActions(data, [
    { op: "delete", collection: "tasks", id: "t1" },
  ]);
  assert.equal(removed.data.tasks.length, 0);
  assert.equal(data.tasks.length, 1);
});

test("FRIDAY Worker requires a configured per-user rate-limit binding", () => {
  const worker = fs.readFileSync(path.join(root, "worker", "index.js"), "utf8");
  assert.match(worker, /if\(!env\.RATE_LIMIT\)/);
  assert.match(worker, /n>=40/);
});

test("editorial stylesheet is loaded and included in the offline app shell", () => {
  assert.match(html, /rel="stylesheet" href="\.\/stationery\.css"/);
  assert.match(sw, /stationery\.css/);
});
test("weekly planner renders seven days, a summary, and all entry types", () => {
  const weekly = fs.readFileSync(path.join(root, "weekly-planner.js"), "utf8");
  const css = fs.readFileSync(path.join(root, "stationery.css"), "utf8");
  assert.match(html, /src="\.\/weekly-planner\.js"/);
  assert.match(
    weekly,
    /\[0,\s*1,\s*2,\s*3,\s*4,\s*5,\s*6\]\.map\(\(i\)\s*=>\s*dayCard\(i\)\)/,
  );
  assert.match(weekly, /Weekly summary ✧/);
  assert.match(weekly, /openModal\('task','\$\{date\}'\)/);
  assert.match(weekly, /openModal\('event','\$\{date\}'\)/);
  assert.match(
    weekly,
    /<article class="daycard summary">[\s\S]*?Weekly summary/,
  );
  assert.match(weekly, /openModal\('assessment','\$\{date\}'\)/);
  assert.match(weekly, /data\.events\.filter/);
  assert.match(weekly, /data\.assessments\.filter/);
  assert.match(weekly, /\$\("homeWeek"\)\.innerHTML/);
  assert.match(css, /grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css, /button \{ min-height:44px/);
  assert.match(css, /\.textaction[\s\S]*?min-height:44px/);
  assert.match(sw, /weekly-planner\.js/);
  assert.match(
    weekly,
    /originalRenderHome[\s\S]*?originalRenderHome\(\)[\s\S]*?window\.renderWeek\(\)/,
  );
});

test("Firebase Auth handles auth/permission-denied-on-the-service without unhandled storage-event rejections", () => {
  assert.match(client, /auth\/permission-denied-on-the-service/);
  assert.match(client, /isStsPermissionDeniedError/);
  assert.match(client, /addEventListener\('unhandledrejection'/);
  assert.match(client, /stsRefreshBlocked/);
});

