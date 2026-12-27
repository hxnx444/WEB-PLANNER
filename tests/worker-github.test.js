const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const workerUrl = pathToFileURL(path.join(__dirname, '..', 'worker', 'index.js')).href;

const FIREBASE_PROJECT_ID = 'gen-lang-client-0458754000';
const OWNER_EMAIL = 'owner@example.com';
const PAGES_ORIGIN = 'https://hxnx444.github.io';
const WORKER_ORIGIN = 'https://web-planner.hannahtag186.workers.dev';
const FAKE_GITHUB_TOKEN = 'github_pat_TestWorkerMockToken1234567890XYZ';

let workerPromise = null;
function loadWorker() {
  if (!workerPromise) workerPromise = import(workerUrl).then((m) => m.default);
  return workerPromise;
}

function makeFakeJwt({
  sub = 'uid-worker-default',
  aud = FIREBASE_PROJECT_ID,
  iss = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
} = {}) {
  const h = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const p = Buffer.from(JSON.stringify({ sub, aud, iss })).toString('base64url');
  return `${h}.${p}.fakesig`;
}

function createKvStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  const puts = [];
  return {
    map,
    puts,
    async get(key) {
      return map.has(key) ? map.get(key) : null;
    },
    async put(key, val, opts) {
      map.set(key, val);
      puts.push({ key, val, opts });
    },
  };
}

function makeEnv(overrides = {}) {
  return {
    GEMINI_API_KEY: 'AIzaTestMockGeminiKeyForWorkerTesting12345',
    FIREBASE_WEB_API_KEY: 'AIzaTestMockFirebaseKeyForWorkerTesting12345',
    FIREBASE_PROJECT_ID,
    FRIDAY_OWNER_EMAIL: OWNER_EMAIL,
    ALLOWED_ORIGIN: PAGES_ORIGIN,
    GITHUB_TOKEN: FAKE_GITHUB_TOKEN,
    RATE_LIMIT: createKvStore(),
    ...overrides,
  };
}

const realFetch = globalThis.fetch;
let identityResponder = async (body) => {
  const jwtParts = String(body?.idToken || '').split('.');
  const payload = JSON.parse(Buffer.from(jwtParts[1], 'base64url').toString('utf8'));
  return {
    ok: true,
    status: 200,
    json: async () => ({
      users: [{ localId: payload.sub, email: OWNER_EMAIL, emailVerified: true }],
    }),
  };
};
let githubResponder = async () => new Response(JSON.stringify({ message: 'Unexpected GitHub API call' }), { status: 500 });
const githubCalls = [];

test.before(() => {
  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    if (url.startsWith('https://identitytoolkit.googleapis.com/v1/accounts:lookup')) {
      const parsedBody = init?.body ? JSON.parse(init.body) : {};
      const out = await identityResponder(parsedBody);
      return new Response(JSON.stringify(await out.json()), {
        status: out.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.startsWith('https://api.github.com/')) {
      const method = String(init?.method || 'GET').toUpperCase();
      githubCalls.push({ url, method, body: init?.body || null, headers: init?.headers || {} });
      return githubResponder(url, method, init);
    }
    return realFetch(input, init);
  };
});

test.after(() => {
  globalThis.fetch = realFetch;
});

function resetMocks() {
  githubCalls.length = 0;
  identityResponder = async (body) => {
    const jwtParts = String(body?.idToken || '').split('.');
    const payload = JSON.parse(Buffer.from(jwtParts[1], 'base64url').toString('utf8'));
    return {
      ok: true,
      status: 200,
      json: async () => ({
        users: [{ localId: payload.sub, email: OWNER_EMAIL, emailVerified: true }],
      }),
    };
  };
  githubResponder = async () => new Response(JSON.stringify({ message: 'Unexpected GitHub API call' }), { status: 500 });
}

async function callWorker(routePath, { method = 'GET', origin = PAGES_ORIGIN, token = null, body = undefined, env = makeEnv(), extraHeaders = {} } = {}) {
  const worker = await loadWorker();
  const headers = { ...extraHeaders };
  if (origin !== null) headers.Origin = origin;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const req = new Request(`${WORKER_ORIGIN}${routePath}`, {
    method,
    headers,
    body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });
  return worker.fetch(req, env);
}

test('Worker CORS and Origin validation enforces ALLOWED_ORIGIN on GitHub routes', async () => {
  resetMocks();
  const preflight = await callWorker('/api/friday/github/status', {
    method: 'OPTIONS',
    origin: PAGES_ORIGIN,
    extraHeaders: { 'Access-Control-Request-Method': 'GET' },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), PAGES_ORIGIN);

  const badPreflight = await callWorker('/api/friday/github/status', {
    method: 'OPTIONS',
    origin: 'https://evil.example',
    extraHeaders: { 'Access-Control-Request-Method': 'GET' },
  });
  assert.equal(badPreflight.status, 403);
  const badPreflightJson = await badPreflight.json();
  assert.equal(badPreflightJson.reason, 'origin_not_allowed');

  const badOrigin = await callWorker('/api/friday/github/status', {
    origin: 'https://evil.example',
    token: makeFakeJwt({ sub: 'uid-cors-1' }),
  });
  assert.equal(badOrigin.status, 403);
  assert.equal((await badOrigin.json()).reason, 'origin_not_allowed');
  assert.equal(githubCalls.length, 0);
});

test('Worker GitHub endpoints enforce auth, verified email, owner allowlist, and FRIDAY_OWNER_EMAIL policy', async () => {
  resetMocks();
  const noOwnerEnv = makeEnv({ FRIDAY_OWNER_EMAIL: '' });
  const noOwnerRes = await callWorker('/api/friday/github/status', {
    token: makeFakeJwt({ sub: 'uid-no-owner' }),
    env: noOwnerEnv,
  });
  assert.equal(noOwnerRes.status, 403);
  assert.equal((await noOwnerRes.json()).reason, 'owner_not_configured');

  const noAuth = await callWorker('/api/friday/github/status');
  assert.equal(noAuth.status, 401);

  const wrongProj = await callWorker('/api/friday/github/tree', {
    token: makeFakeJwt({ sub: 'uid-wrong-proj', aud: 'other-project', iss: 'https://securetoken.google.com/other-project' }),
  });
  assert.equal(wrongProj.status, 401);

  identityResponder = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ users: [{ localId: 'uid-unverified', email: OWNER_EMAIL, emailVerified: false }] }),
  });
  const unverified = await callWorker('/api/friday/github/repairs', {
    token: makeFakeJwt({ sub: 'uid-unverified' }),
  });
  assert.equal(unverified.status, 403);
  assert.equal((await unverified.json()).reason, 'owner_only');

  identityResponder = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ users: [{ localId: 'uid-intruder', email: 'intruder@example.com', emailVerified: true }] }),
  });
  const nonOwner = await callWorker('/api/friday/github/repairs/rollback', {
    method: 'POST',
    token: makeFakeJwt({ sub: 'uid-intruder' }),
    body: { branchName: 'friday/repair_abc123' },
  });
  assert.equal(nonOwner.status, 403);
  assert.equal((await nonOwner.json()).reason, 'owner_only');
  assert.equal(githubCalls.length, 0);
});

test('Worker /api/friday/status and /api/friday/github/status handle missing, mismatched repo, invalid, and valid tokens without leaking secrets', async () => {
  resetMocks();

  // /api/friday/status exposes githubReady boolean accurately
  const statusWithToken = await callWorker('/api/friday/status');
  assert.equal(statusWithToken.status, 200);
  assert.equal((await statusWithToken.json()).githubReady, true);

  const statusNoToken = await callWorker('/api/friday/status', { env: makeEnv({ GITHUB_TOKEN: '' }) });
  assert.equal(statusNoToken.status, 200);
  assert.equal((await statusNoToken.json()).githubReady, false);

  // Missing GITHUB_TOKEN on /github/status -> 200 configured:false; on /tree -> 503 missing_key
  const ghMissing = await callWorker('/api/friday/github/status', {
    token: makeFakeJwt({ sub: 'uid-gh-status-missing' }),
    env: makeEnv({ GITHUB_TOKEN: '' }),
  });
  assert.equal(ghMissing.status, 200);
  const ghMissingJson = await ghMissing.json();
  assert.equal(ghMissingJson.configured, false);
  assert.equal(ghMissingJson.authMode, 'worker_secret');

  const treeMissing = await callWorker('/api/friday/github/tree', {
    token: makeFakeJwt({ sub: 'uid-tree-missing' }),
    env: makeEnv({ GITHUB_TOKEN: '' }),
  });
  assert.equal(treeMissing.status, 503);
  assert.equal((await treeMissing.json()).errorCode, 'missing_key');

  // Repo restriction lock
  const wrongRepo = await callWorker('/api/friday/github/status', {
    token: makeFakeJwt({ sub: 'uid-wrong-repo' }),
    env: makeEnv({ GITHUB_REPO: 'someone/else' }),
  });
  assert.equal(wrongRepo.status, 403);
  assert.match((await wrongRepo.json()).error, /hxnx444\/WEB-PLANNER/);

  // Invalid GITHUB_TOKEN (401 from GitHub) -> safe message, zero token leakage
  githubResponder = async () => new Response(JSON.stringify({ message: `Bad credentials for ${FAKE_GITHUB_TOKEN}` }), { status: 401 });
  const badPat = await callWorker('/api/friday/github/status', {
    token: makeFakeJwt({ sub: 'uid-bad-pat' }),
  });
  assert.equal(badPat.status, 200);
  const badPatText = await badPat.text();
  assert.doesNotMatch(badPatText, new RegExp(FAKE_GITHUB_TOKEN));
  assert.equal(JSON.parse(badPatText).connected, false);

  // Valid GITHUB_TOKEN -> returns permissions and isolated branch mode
  githubResponder = async (url) => {
    if (url === 'https://api.github.com/user') {
      return new Response(JSON.stringify({ login: 'hxnx444' }), { status: 200 });
    }
    if (url === 'https://api.github.com/repos/hxnx444/WEB-PLANNER') {
      return new Response(JSON.stringify({
        default_branch: 'main',
        private: false,
        permissions: { pull: true, push: true, admin: false },
      }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };
  const okStatus = await callWorker('/api/friday/github/status', {
    token: makeFakeJwt({ sub: 'uid-ok-status' }),
  });
  assert.equal(okStatus.status, 200);
  const okStatusJson = await okStatus.json();
  assert.equal(okStatusJson.configured, true);
  assert.equal(okStatusJson.connected, true);
  assert.equal(okStatusJson.canInspect, true);
  assert.equal(okStatusJson.canRepairBranches, true);
  assert.equal(okStatusJson.canMergeMain, false);
  assert.equal(okStatusJson.protectedFilesLocked, true);

  // Fine-grained PAT scoped only to hxnx444/WEB-PLANNER (returns 403 on /user, 200 on /repos) must still connect
  githubResponder = async (url) => {
    if (url === 'https://api.github.com/user') {
      return new Response(JSON.stringify({ message: 'Resource not accessible by personal access token' }), { status: 403 });
    }
    if (url === 'https://api.github.com/repos/hxnx444/WEB-PLANNER') {
      return new Response(JSON.stringify({
        default_branch: 'main',
        private: false,
        owner: { login: 'hxnx444' },
        permissions: { pull: true, push: true, admin: false },
      }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };
  const fgPatStatus = await callWorker('/api/friday/github/status', {
    token: makeFakeJwt({ sub: 'uid-fg-pat-status' }),
  });
  assert.equal(fgPatStatus.status, 200);
  const fgPatJson = await fgPatStatus.json();
  assert.equal(fgPatJson.connected, true);
  assert.equal(fgPatJson.canInspect, true);
  assert.equal(fgPatJson.canRepairBranches, true);
  assert.equal(fgPatJson.account, 'hxnx444');
});

test('Worker /tree and /file inspect repo safely, protect sensitive files, and redact tokens', async () => {
  resetMocks();
  githubResponder = async (url) => {
    if (url === 'https://api.github.com/repos/hxnx444/WEB-PLANNER') {
      return new Response(JSON.stringify({ default_branch: 'main', permissions: { pull: true, push: true } }), { status: 200 });
    }
    if (url.startsWith('https://api.github.com/repos/hxnx444/WEB-PLANNER/git/trees/')) {
      return new Response(JSON.stringify({
        tree: [
          { type: 'blob', path: 'friday-client.js', size: 1200 },
          { type: 'blob', path: 'firestore.rules', size: 400 },
          { type: 'blob', path: 'node_modules/pkg/index.js', size: 500 },
        ],
      }), { status: 200 });
    }
    if (url.startsWith('https://api.github.com/repos/hxnx444/WEB-PLANNER/contents/friday-client.js')) {
      const sample = `// test\nconst leaked = "${FAKE_GITHUB_TOKEN}";\n`;
      return new Response(JSON.stringify({
        type: 'file',
        sha: 'sha123',
        content: Buffer.from(sample, 'utf8').toString('base64'),
      }), { status: 200 });
    }
    return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
  };

  const treeRes = await callWorker('/api/friday/github/tree', {
    token: makeFakeJwt({ sub: 'uid-tree-ok' }),
  });
  assert.equal(treeRes.status, 200);
  const treeJson = await treeRes.json();
  assert.equal(treeJson.branch, 'main');
  assert.equal(treeJson.files.length, 2);
  assert.equal(treeJson.files.find((f) => f.path === 'friday-client.js')?.patchable, true);
  assert.equal(treeJson.files.find((f) => f.path === 'firestore.rules')?.protected, true);

  for (const blockedPath of ['.env', '.env.production', 'firestore.rules', 'firebase-applet-config.json', 'firebase-client.js', '.github/workflows/pages.yml']) {
    const res = await callWorker(`/api/friday/github/file?path=${encodeURIComponent(blockedPath)}`, {
      token: makeFakeJwt({ sub: 'uid-file-blocked' }),
    });
    assert.equal(res.status, 403, `${blockedPath} must be blocked`);
  }

  const traversal = await callWorker('/api/friday/github/file?path=../secret.txt', {
    token: makeFakeJwt({ sub: 'uid-file-trav' }),
  });
  assert.equal(traversal.status, 400);

  const fileRes = await callWorker('/api/friday/github/file?path=friday-client.js', {
    token: makeFakeJwt({ sub: 'uid-file-ok' }),
  });
  assert.equal(fileRes.status, 200);
  const fileJson = await fileRes.json();
  assert.equal(fileJson.patchable, true);
  assert.doesNotMatch(fileJson.content, new RegExp(FAKE_GITHUB_TOKEN));
  assert.match(fileJson.content, /\[redacted-token\]/);
});

test('Worker /repairs lists friday/repair_* branches statelessly via GitHub API and enforces rate limits', async () => {
  resetMocks();
  const tsNew = Date.UTC(2026, 5, 2, 10, 0, 0);
  const tsOld = Date.UTC(2026, 5, 1, 10, 0, 0);
  const newId = `repair_${tsNew.toString(36)}`;
  const oldId = `repair_${tsOld.toString(36)}`;

  githubResponder = async (url) => {
    if (url.endsWith('/git/matching-refs/heads/friday/repair_')) {
      return new Response(JSON.stringify([
        { ref: `refs/heads/friday/${oldId}`, object: { sha: 'oldsha111111222222' } },
        { ref: 'refs/heads/main', object: { sha: 'mainsha' } },
        { ref: `refs/heads/friday/${newId}`, object: { sha: 'newsha333333444444' } },
      ]), { status: 200 });
    }
    if (url.endsWith('/commits/newsha333333444444')) {
      return new Response(JSON.stringify({
        commit: {
          message: 'fix(friday): tighten voice timing\n\nRoot cause: stale buffer',
          author: { name: 'FRIDAY Bot', date: new Date(tsNew).toISOString() },
          committer: { date: new Date(tsNew).toISOString() },
        },
        parents: [{ sha: 'basesha999999000000' }],
        files: [{ filename: 'friday-client.js' }],
      }), { status: 200 });
    }
    if (url.endsWith('/commits/oldsha111111222222')) {
      return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    }
    return new Response('{}', { status: 404 });
  };

  const res = await callWorker('/api/friday/github/repairs', {
    token: makeFakeJwt({ sub: 'uid-repairs-list' }),
  });
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.source, 'github');
  assert.equal(json.repairs.length, 2);
  assert.equal(json.repairs[0].repairId, newId);
  assert.equal(json.repairs[0].summary, 'tighten voice timing');
  assert.equal(json.repairs[0].rootCause, 'stale buffer');
  assert.deepEqual(json.repairs[0].filesAffected, ['friday-client.js']);
  assert.equal(json.repairs[1].repairId, oldId);

  // Rate-limit enforcement on KV counter near hourly cap
  const hourBucket = new Date().toISOString().slice(0, 13);
  const cappedEnv = makeEnv({
    RATE_LIMIT: createKvStore({ [`github-read:uid-rate-cap:${hourBucket}`]: '30' }),
  });
  const rateRes = await callWorker('/api/friday/github/repairs', {
    token: makeFakeJwt({ sub: 'uid-rate-cap' }),
    env: cappedEnv,
  });
  assert.equal(rateRes.status, 429);
  assert.equal((await rateRes.json()).errorCode, 'rate_limit');
});

test('Worker /repair-branch enforces protected files, unique match, isolated branch only, and partial-branch cleanup', async () => {
  resetMocks();

  // Protected file blocked before touching GitHub
  const protRes = await callWorker('/api/friday/github/repair-branch', {
    method: 'POST',
    token: makeFakeJwt({ sub: 'uid-repair-prot' }),
    body: {
      summary: 'Should not touch rules',
      edits: [{ file: 'firestore.rules', search: 'match', replace: 'allow' }],
    },
  });
  assert.equal(protRes.status, 403);
  assert.equal(githubCalls.length, 0);

  // Non-unique search target returns 409 and never creates a branch
  githubResponder = async (url) => {
    if (url === 'https://api.github.com/repos/hxnx444/WEB-PLANNER') {
      return new Response(JSON.stringify({ default_branch: 'main', permissions: { push: true } }), { status: 200 });
    }
    if (url === 'https://api.github.com/repos/hxnx444/WEB-PLANNER/git/ref/heads/main') {
      return new Response(JSON.stringify({ object: { sha: 'basesha1234567890' } }), { status: 200 });
    }
    if (url.includes('/contents/friday-client.js')) {
      return new Response(JSON.stringify({
        sha: 'filesha1',
        content: Buffer.from('dup\ndup\n', 'utf8').toString('base64'),
      }), { status: 200 });
    }
    return new Response('{}', { status: 500 });
  };
  const nonUnique = await callWorker('/api/friday/github/repair-branch', {
    method: 'POST',
    token: makeFakeJwt({ sub: 'uid-repair-nonuniq' }),
    body: {
      summary: 'Ambiguous edit',
      edits: [{ file: 'friday-client.js', search: 'dup', replace: 'one' }],
    },
  });
  assert.equal(nonUnique.status, 409);
  assert.equal(githubCalls.some((c) => c.method === 'POST' && c.url.endsWith('/git/refs')), false);

  // Partial commit failure cleans up newly created isolated branch
  githubCalls.length = 0;
  let createdBranchRef = '';
  githubResponder = async (url, method, init) => {
    if (url === 'https://api.github.com/repos/hxnx444/WEB-PLANNER') {
      return new Response(JSON.stringify({ default_branch: 'main', permissions: { push: true } }), { status: 200 });
    }
    if (url === 'https://api.github.com/repos/hxnx444/WEB-PLANNER/git/ref/heads/main') {
      return new Response(JSON.stringify({ object: { sha: 'basesha1234567890' } }), { status: 200 });
    }
    if (url.includes('/contents/friday-client.js') && method === 'GET') {
      return new Response(JSON.stringify({
        sha: 'filesha1',
        content: Buffer.from('const a = 1;\n', 'utf8').toString('base64'),
      }), { status: 200 });
    }
    if (url === 'https://api.github.com/repos/hxnx444/WEB-PLANNER/git/refs' && method === 'POST') {
      createdBranchRef = JSON.parse(init.body).ref;
      return new Response(JSON.stringify({ ref: createdBranchRef }), { status: 201 });
    }
    if (url.includes('/contents/friday-client.js') && method === 'PUT') {
      return new Response(JSON.stringify({ message: 'Simulated commit error' }), { status: 500 });
    }
    if (url.includes('/git/refs/heads/friday/repair_') && method === 'DELETE') {
      return new Response(null, { status: 204 });
    }
    return new Response('{}', { status: 404 });
  };

  const cleanupRes = await callWorker('/api/friday/github/repair-branch', {
    method: 'POST',
    token: makeFakeJwt({ sub: 'uid-repair-cleanup' }),
    body: {
      summary: 'Cleanup on failure',
      edits: [{ file: 'friday-client.js', search: 'const a = 1;', replace: 'const a = 2;' }],
    },
  });
  assert.equal(cleanupRes.status, 502);
  assert.match(createdBranchRef, /^refs\/heads\/friday\/repair_/);
  assert.equal(githubCalls.some((c) => c.method === 'DELETE' && c.url.endsWith(`/git/${createdBranchRef}`)), true);

  // Successful isolated repair branch creation (never commits to main)
  githubCalls.length = 0;
  let putBody = null;
  githubResponder = async (url, method, init) => {
    if (url === 'https://api.github.com/repos/hxnx444/WEB-PLANNER') {
      return new Response(JSON.stringify({ default_branch: 'main', permissions: { push: true } }), { status: 200 });
    }
    if (url === 'https://api.github.com/repos/hxnx444/WEB-PLANNER/git/ref/heads/main') {
      return new Response(JSON.stringify({ object: { sha: 'basesha1234567890' } }), { status: 200 });
    }
    if (url.includes('/contents/friday-client.js') && method === 'GET') {
      return new Response(JSON.stringify({
        sha: 'filesha1',
        content: Buffer.from('const a = 1;\n', 'utf8').toString('base64'),
      }), { status: 200 });
    }
    if (url === 'https://api.github.com/repos/hxnx444/WEB-PLANNER/git/refs' && method === 'POST') {
      return new Response(JSON.stringify({ ref: JSON.parse(init.body).ref }), { status: 201 });
    }
    if (url.includes('/contents/friday-client.js') && method === 'PUT') {
      putBody = JSON.parse(init.body);
      return new Response(JSON.stringify({ commit: { sha: 'newcommit123' } }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };

  const okRepair = await callWorker('/api/friday/github/repair-branch', {
    method: 'POST',
    token: makeFakeJwt({ sub: 'uid-repair-ok' }),
    body: {
      summary: 'Fix flag',
      rootCause: 'Incorrect initial value',
      edits: [{ file: 'friday-client.js', search: 'const a = 1;', replace: 'const a = 2;' }],
    },
  });
  assert.equal(okRepair.status, 201);
  const okRepairJson = await okRepair.json();
  assert.equal(okRepairJson.ok, true);
  assert.match(okRepairJson.repair.branchName, /^friday\/repair_/);
  assert.equal(putBody.branch, okRepairJson.repair.branchName);
  assert.notEqual(putBody.branch, 'main');
  assert.equal(Buffer.from(putBody.content, 'base64').toString('utf8'), 'const a = 2;\n');
});

test('Worker /repairs/rollback deletes friday/repair_* branches, handles missing 404, and rejects main or arbitrary refs', async () => {
  resetMocks();

  for (const badTarget of ['main', 'master', 'heads/main', 'friday/main', 'feature/x', '../main']) {
    const res = await callWorker('/api/friday/github/repairs/rollback', {
      method: 'POST',
      token: makeFakeJwt({ sub: 'uid-rb-bad' }),
      body: { branchName: badTarget },
    });
    assert.equal(res.status, 403, `Must reject ${badTarget}`);
  }
  assert.equal(githubCalls.length, 0);

  // Missing branch -> 404 without DELETE
  githubResponder = async (url, method) => {
    if (url.endsWith('/git/ref/heads/friday/repair_missing1') && method === 'GET') {
      return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    }
    return new Response('{}', { status: 500 });
  };
  const missRes = await callWorker('/api/friday/github/repairs/rollback', {
    method: 'POST',
    token: makeFakeJwt({ sub: 'uid-rb-miss' }),
    body: { repairId: 'repair_missing1' },
  });
  assert.equal(missRes.status, 404);
  assert.equal(githubCalls.some((c) => c.method === 'DELETE'), false);

  // Valid repair branch -> deletes only refs/heads/friday/repair_*
  githubCalls.length = 0;
  githubResponder = async (url, method) => {
    if (url.endsWith('/git/ref/heads/friday/repair_valid42') && method === 'GET') {
      return new Response(JSON.stringify({
        ref: 'refs/heads/friday/repair_valid42',
        object: { sha: 'commitsha424242' },
      }), { status: 200 });
    }
    if (url.endsWith('/git/refs/heads/friday/repair_valid42') && method === 'DELETE') {
      return new Response(null, { status: 204 });
    }
    return new Response('{}', { status: 500 });
  };
  const okRb = await callWorker('/api/friday/github/repairs/rollback', {
    method: 'POST',
    token: makeFakeJwt({ sub: 'uid-rb-ok' }),
    body: { repairId: 'repair_valid42' },
  });
  assert.equal(okRb.status, 200);
  const okRbJson = await okRb.json();
  assert.equal(okRbJson.ok, true);
  assert.equal(okRbJson.source, 'github');
  assert.equal(okRbJson.repair.approvalStatus, 'rolled_back');
  assert.equal(githubCalls.filter((c) => c.method === 'DELETE').length, 1);

  // Upstream GitHub failure -> 502 safe response
  githubResponder = async () => {
    throw new Error(`network failure with ${FAKE_GITHUB_TOKEN}`);
  };
  const errRb = await callWorker('/api/friday/github/repairs/rollback', {
    method: 'POST',
    token: makeFakeJwt({ sub: 'uid-rb-err' }),
    body: { branchName: 'friday/repair_err99' },
  });
  assert.equal(errRb.status, 502);
  const errText = await errRb.text();
  assert.doesNotMatch(errText, new RegExp(FAKE_GITHUB_TOKEN));
});

test('Worker self-patch drafting reads GitHub file context, prevents leaked action JSON or fake CLI claims, and client wires Create repair branch', async () => {
  resetMocks();
  const fs = await import('node:fs');
  const path = await import('node:path');
  const workerSrc = fs.readFileSync(path.join(process.cwd(), 'worker', 'index.js'), 'utf8');
  const clientSrc = fs.readFileSync(path.join(process.cwd(), 'friday-client.js'), 'utf8');
  const personaSrc = fs.readFileSync(path.join(process.cwd(), 'friday-persona.js'), 'utf8');

  assert.match(workerSrc, /Create repair branch|repair_\*|friday\/repair_\*/);
  assert.match(workerSrc, /NEVER pretend to execute shell or terminal commands/);
  assert.match(personaSrc, /isolated `friday\/repair_\*` GitHub branches/);

  assert.match(clientSrc, /async function pushPatchToRepairBranch\(patchId\)/);
  assert.match(clientSrc, /data-self-action="push-repair-branch"/);
  assert.match(clientSrc, /saveVoicePrefs\(\{ speakReplies: enable \}\)/);
  assert.match(clientSrc, /stripLeakedActionBlocks/);

  // Self-patch draft should fetch target file from GitHub when GITHUB_TOKEN is configured
  const origFetch = globalThis.fetch;
  let sawGithubRead = false;
  let sawGeminiExcerpt = false;
  globalThis.fetch = async (url, init = {}) => {
    const s = String(url);
    if (s.includes('/contents/friday-client.js')) {
      sawGithubRead = true;
      return new Response(JSON.stringify({
        type: 'file',
        content: Buffer.from('function demoCheck() { return true; }', 'utf8').toString('base64'),
      }), { status: 200 });
    }
    if (s.includes(':generateContent')) {
      const bodyStr = String(init.body || '');
      if (bodyStr.includes('function demoCheck() { return true; }')) sawGeminiExcerpt = true;
      return new Response(JSON.stringify({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                summary: 'Fix demoCheck',
                rootCause: 'Sample issue',
                edits: [{ file: 'friday-client.js', rationale: 'Sample', search: 'return true;', replace: 'return false;' }],
              }),
            }],
          },
        }],
      }), { status: 200 });
    }
    return origFetch(url, init);
  };
  try {
    const draftRes = await callWorker('/api/friday/self-patch/draft', {
      method: 'POST',
      token: makeFakeJwt({ sub: 'uid-draft-1' }),
      body: { title: 'Fix demoCheck', symptom: 'demoCheck issue', file: 'friday-client.js' },
    });
    assert.equal(draftRes.status, 200);
    assert.equal(sawGithubRead, true);
    assert.equal(sawGeminiExcerpt, true);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Client wires live GitHub inspection and repair context into FRIDAY chat and persona forbids connector excuses', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const clientSrc = fs.readFileSync(path.join(process.cwd(), 'friday-client.js'), 'utf8');
  const personaSrc = fs.readFileSync(path.join(process.cwd(), 'friday-persona.js'), 'utf8');

  assert.match(clientSrc, /async function fetchWorkerGithubJson\(/);
  assert.match(clientSrc, /function shouldAttachGithubContextForChat\(/);
  assert.match(clientSrc, /async function gatherGithubContextForChat\(/);
  assert.match(clientSrc, /const githubCtx = await gatherGithubContextForChat\(message\)/);
  assert.match(clientSrc, /liveAwareness:\s*githubCtx\.summary\s*\?\s*\{\s*\.\.\.baseLive,\s*github:\s*githubCtx\.summary\s*\}\s*:\s*baseLive/);
  assert.match(clientSrc, /relevantPastContext:\s*githubCtx\.snippets\.length\s*\?\s*\[\.\.\.githubCtx\.snippets,\s*\.\.\.baseRecall\]\.slice\(0,\s*8\)\s*:\s*baseRecall/);
  assert.match(personaSrc, /My repository sync connector isn\\'t wired directly into this chat stream/);
});

test('Approve action buttons always render: Worker normalizes aliases/IDs, recovers empty-actions drafts, and UI places proposal box above composer', async () => {
  resetMocks();
  const fs = await import('node:fs');
  const path = await import('node:path');
  const htmlSrc = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  const clientSrc = fs.readFileSync(path.join(process.cwd(), 'friday-client.js'), 'utf8');

  // 1. #fridayProposal sits above #fridayForm so the Approve checklist isn't hidden below the input bar
  const posProposal = htmlSrc.indexOf('id="fridayProposal"');
  const posForm = htmlSrc.indexOf('id="fridayForm"');
  assert.ok(posProposal > 0 && posForm > posProposal, 'Expected #fridayProposal to appear before #fridayForm');

  // 2. Client wires normalizeClientAction, locate query handling, and prose-draft fallback Prepare Approve bar
  assert.match(clientSrc, /function normalizeClientAction\(/);
  assert.match(clientSrc, /function isProposalLocateQuery\(/);
  assert.match(clientSrc, /function replySuggestsPendingApproval\(/);
  assert.match(clientSrc, /function renderFallbackApprovalExtractorBar\(/);

  // 3. Worker recovers structured actions when model replies "approve below" with actions: [], and resolves missing IDs by title
  const origFetch = globalThis.fetch;
  let geminiCalls = 0;
  globalThis.fetch = async (url, init) => {
    const s = String(url);
    if (s.includes(':generateContent')) {
      geminiCalls += 1;
      if (geminiCalls === 1) {
        return new Response(JSON.stringify({
          candidates: [{
            content: {
              parts: [{
                text: JSON.stringify({
                  reply: 'I drafted "Stats Chapter 4" for tomorrow and marked "OS Slides" complete. Tap Approve below to save!',
                  actions: [],
                  followUps: ['Approve changes'],
                  memoryUpdates: [],
                }),
              }],
            },
          }],
        }), { status: 200 });
      }
      return new Response(JSON.stringify({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                actions: [
                  { op: 'add', collection: 'task', title: 'Stats Chapter 4', date: '2026-12-28', priority: 'urgent' },
                  { op: 'done', collection: 'task', title: 'OS Slides' },
                ],
              }),
            }],
          },
        }],
      }), { status: 200 });
    }
    return origFetch(url, init);
  };
  try {
    const res = await callWorker('/api/friday', {
      method: 'POST',
      token: makeFakeJwt({ sub: 'uid-approve-recover' }),
      body: {
        message: 'draft stats chapter 4 and mark os slides done',
        planner: { tasks: [{ id: 'task_os_99', title: 'OS Slides', done: false }] },
      },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(geminiCalls, 2);
    assert.equal(body.actions.length, 2);
    assert.deepEqual(
      { op: body.actions[0].op, collection: body.actions[0].collection, priority: body.actions[0].priority },
      { op: 'create', collection: 'tasks', priority: 'High' }
    );
    assert.deepEqual(
      { op: body.actions[1].op, collection: body.actions[1].collection, id: body.actions[1].id },
      { op: 'complete', collection: 'tasks', id: 'task_os_99' }
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});
