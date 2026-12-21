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
  assert.match(worker, /result\.actions=result\.actions\.slice\(0,8\)/);
  assert.match(worker, /Recent conversation/);
});

test('Firestore rules include resources and enforce per-user UID ownership', () => {
  const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  assert.match(rules, /request\.auth\.uid == userId/);
  assert.match(rules, /'resources'/);
  assert.match(rules, /'journals'/);
});

test('GitHub Pages workflow deploys the static app from the repository root', () => {
  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'pages.yml'), 'utf8');
  assert.match(workflow, /actions\/upload-pages-artifact@v3/);
  assert.match(workflow, /path: \./);
  assert.match(workflow, /actions\/deploy-pages@v4/);
});
