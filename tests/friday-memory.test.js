const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

test('FRIDAY conversation history is account-scoped and bounded on-device', () => {
  const client = fs.readFileSync(path.join(root, 'friday-client.js'), 'utf8');
  assert.match(client, /diary75_friday_history_\$\{window\.DIARY75\?\.getUid/);
  assert.match(client, /slice\(-12\)/);
  assert.match(client, /fridayClear/);
  assert.match(client, /history:history\.slice\(-10\)/);
});

test('FRIDAY Worker uses browser local date and validates model actions server-side', () => {
  const worker = fs.readFileSync(path.join(root, 'worker', 'index.js'), 'utf8');
  assert.match(worker, /body\.today/);
  assert.match(worker, /allowed=\{create:/);
  assert.match(worker, /result\.actions\s*=\s*sanitizeActions\(result\.actions\.slice\(0,\s*12\)\)/);
  assert.match(worker, /Recent conversation/);
});

test('Firestore rules include resources and enforce per-user UID ownership', () => {
  const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  assert.match(rules, /request\.auth\.uid == userId/);
  assert.match(rules, /'resources'/);
  assert.match(rules, /'journals'/);
});

test('GitHub Pages workflow stages only the public static site assets', () => {
  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'pages.yml'), 'utf8');
  assert.match(workflow, /actions\/upload-pages-artifact@v3/);
  assert.match(workflow, /path: _site/);
  assert.match(workflow, /actions\/deploy-pages@v4/);
  for (const asset of [
    'index.html',
    'stationery.css',
    'manifest.json',
    'sw.js',
    'planner-core.js',
    'weekly-planner.js',
    'firebase-client.js',
    'companion-faith.js',
    'friday-persona.js',
    'friday-memory.js',
    'friday-actions.js',
    'friday-client.js',
    'assets',
  ]) {
    assert.ok(workflow.includes(asset), `GitHub Pages workflow missing ${asset}`);
  }
  assert.doesNotMatch(workflow, /cp .*server\.js/);
  assert.doesNotMatch(workflow, /cp .*firebase-applet-config\.json/);
});

test('Audit regression: Google token clears previous UID on sign-out and isolates accounts', () => {
  const fb = fs.readFileSync(path.join(root, 'firebase-client.js'), 'utf8');
  assert.match(fb, /const prevUid = activeUid;/);
  assert.match(fb, /clearGoogleToken\(prevUid\)/);
  assert.match(fb, /diary75_google_token_owner/);
  assert.match(fb, /subscribeExtrasFallback/);
  assert.match(fb, /window\.DIARY75Core\?\.safeExternalUrl\?\.\(f\.webViewLink\)/);
});

test('Audit regression: FRIDAY tombstones cover all 7 synced collections and custom endpoints require HTTPS or localhost', () => {
  const friday = fs.readFileSync(path.join(root, 'friday-client.js'), 'utf8');
  assert.match(friday, /SYNCED_COLLECTIONS = \['tasks', 'events', 'assessments', 'journal', 'goals', 'workouts', 'resources'\]/);
  assert.match(friday, /for \(const col of \['tasks', 'events', 'assessments', 'journal', 'goals', 'workouts', 'resources'\]\)/);
  assert.match(friday, /parsed\.protocol === 'https:' \|\| \(parsed\.protocol === 'http:' && isLocal\)/);
});

test('Audit regression: Worker checks Firebase token project audience and issuer', () => {
  const worker = fs.readFileSync(path.join(root, 'worker', 'index.js'), 'utf8');
  assert.match(worker, /env\.FIREBASE_PROJECT_ID\|\|'gen-lang-client-0458754000'/);
  assert.match(worker, /payload\.aud!==expectedProject/);
  assert.match(worker, /payload\.iss!==`https:\/\/securetoken\.google\.com\/\$\{expectedProject\}`/);
  assert.match(worker, /identity\.users\[0\]\.localId!==payload\.sub/);
});

test('Audit regression: Server, Companion, and UI validate URLs, deadlines, images, IPv6 brackets, and Live WS alarms', () => {
  const srv = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  const cf = fs.readFileSync(path.join(root, 'companion-faith.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(srv, /body\.formatForJournal \|\| req\.query\?\.formatForJournal === 'true'/);
  assert.match(srv, /const ipCandidate = host\.replace\(\/\^\\\[\|\\\]\$\/g, ''\)/);
  assert.match(srv, /validIsoDate\(String\(d\.date \|\| ''\)\)/);
  assert.match(srv, /wellness \| timetable \| focus \| alarms/);
  assert.match(cf, /url: window\.DIARY75Core\?\.safeExternalUrl\?\.\(urlOverride \|\| driveLink \|\| ''\) \|\| ''/);
  assert.match(cf, /existingAssessmentKeys/);
  assert.match(html, /function safeImageSrc\(src\)/);
  assert.match(html, /safeImageSrc\(selectedPolaroidSrc\)/);
  assert.match(html, /safeImageSrc\(j\.photo\)/);
  assert.match(html, /safeImageSrc\(p\.src\)/);
});

test('Audit regression: Firestore sync reuses pull maps within a cycle and skips unchanged tombstones', () => {
  const fb = fs.readFileSync(path.join(root, 'firebase-client.js'), 'utf8');
  assert.match(fb, /let syncCycleCloudMaps = null;/);
  assert.match(fb, /if \(collectedMaps\) syncCycleCloudMaps = collectedMaps;/);
  assert.match(fb, /cloudEntry\?\._diary75Deleted && Number\(cloudEntry\._diary75UpdatedAt \|\| 0\) >= Number\(deletedAt \|\| 0\)/);
  assert.match(fb, /syncCycleCloudMaps = null;\s*syncInProgress = false;/);
});


