const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const root = path.join(__dirname, '..');
const TMP_HISTORY_FILE = '/tmp/diary75-friday-repairs.json';
const FIREBASE_PROJECT_ID = 'gen-lang-client-0458754000';
const TEST_KID = `stateless-repair-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const FAKE_GITHUB_PAT = 'github_pat_TestMockTokenValue1234567890ABCD';

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

function signTestFirebaseJwt({
  sub = 'uid-owner-123',
  email = 'owner@example.com',
  email_verified = true,
  aud = FIREBASE_PROJECT_ID,
  iss = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
  kid = TEST_KID,
  expOffsetSec = 3600,
} = {}) {
  const nowSec = Math.floor(Date.now() / 1000);
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid })).toString('base64url');
  const payloadB64 = Buffer.from(
    JSON.stringify({
      aud,
      iss,
      sub,
      email,
      email_verified,
      iat: nowSec - 10,
      exp: nowSec + expOffsetSec,
    })
  ).toString('base64url');
  const signingInput = `${headerB64}.${payloadB64}`;
  const sig = crypto.createSign('RSA-SHA256').update(signingInput).sign(privateKey).toString('base64url');
  return `${signingInput}.${sig}`;
}

const realFetch = globalThis.fetch;
let githubResponder = async () => new Response(JSON.stringify({ message: 'Unexpected GitHub call' }), { status: 500 });
const githubCalls = [];

globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' ? input : input?.url || '';
  if (url.startsWith('https://www.googleapis.com/robot/v1/metadata/x509/')) {
    return new Response(JSON.stringify({ [TEST_KID]: publicKey }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=3600' },
    });
  }
  if (url.startsWith('https://api.github.com/')) {
    const method = String(init?.method || 'GET').toUpperCase();
    githubCalls.push({ url, method, body: init?.body || null, headers: init?.headers || {} });
    return githubResponder(url, method, init);
  }
  return realFetch(input, init);
};

const savedEnv = {
  NODE_ENV: process.env.NODE_ENV,
  FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID,
  FRIDAY_OWNER_EMAIL: process.env.FRIDAY_OWNER_EMAIL,
  GITHUB_TOKEN: process.env.GITHUB_TOKEN,
  GITHUB_REPO: process.env.GITHUB_REPO,
  ALLOWED_ORIGIN: process.env.ALLOWED_ORIGIN,
};

process.env.FIREBASE_PROJECT_ID = FIREBASE_PROJECT_ID;
process.env.GITHUB_REPO = 'hxnx444/WEB-PLANNER';
process.env.ALLOWED_ORIGIN = 'https://hxnx444.github.io';

const {
  app,
  resolveRepairBranchTarget,
  parseRepairBranchIdentifier,
  summarizeRepairCommit,
} = require('../server.js');

let server;
let baseUrl = '';

test.before(async () => {
  try { fs.rmSync(TMP_HISTORY_FILE, { force: true }); } catch {}
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  globalThis.fetch = realFetch;
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

test.beforeEach(() => {
  githubCalls.length = 0;
  process.env.NODE_ENV = 'production';
  process.env.FRIDAY_OWNER_EMAIL = 'owner@example.com';
  process.env.GITHUB_TOKEN = FAKE_GITHUB_PAT;
  process.env.GITHUB_REPO = 'hxnx444/WEB-PLANNER';
});

test('Stateless repair branch validation rejects main and arbitrary refs while allowing friday/repair_*', () => {
  assert.equal(parseRepairBranchIdentifier('repair_m9xyz12'), 'repair_m9xyz12');
  assert.equal(parseRepairBranchIdentifier('friday/repair_m9xyz12'), 'repair_m9xyz12');

  for (const bad of ['main', 'master', 'friday/main', 'refs/heads/main', 'feature/test', '../main', 'friday/repair_abc/extra', 'repair_a b']) {
    assert.equal(parseRepairBranchIdentifier(bad), null, `Expected null for "${bad}"`);
    const res = resolveRepairBranchTarget({ branchName: bad });
    assert.equal(res.ok, false);
    assert.equal(res.status, 403);
    assert.match(res.error, /Refusing to delete a non-isolated branch/);
  }

  assert.deepEqual(resolveRepairBranchTarget({ repairId: 'repair_abc123' }), {
    ok: true,
    repairId: 'repair_abc123',
    branchName: 'friday/repair_abc123',
  });
  assert.deepEqual(resolveRepairBranchTarget({ branchName: 'friday/repair_abc123' }), {
    ok: true,
    repairId: 'repair_abc123',
    branchName: 'friday/repair_abc123',
  });

  const mismatch = resolveRepairBranchTarget({ repairId: 'repair_one', branchName: 'friday/repair_two' });
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.status, 400);

  const empty = resolveRepairBranchTarget({});
  assert.equal(empty.ok, false);
  assert.equal(empty.status, 400);

  const parsed = summarizeRepairCommit(
    {
      commit: {
        message: `fix(friday): Fix voice lock with token ${FAKE_GITHUB_PAT}\n\nRoot cause: Race condition`,
        author: { name: 'FRIDAY Bot' },
        committer: { date: '2026-12-27T01:00:00Z' },
      },
      parents: [{ sha: 'abc123def4567890' }],
      files: [{ filename: 'friday-client.js' }],
    },
    'friday/repair_fallback'
  );
  assert.doesNotMatch(parsed.summary, /github_pat_/);
  assert.equal(parsed.rootCause, 'Race condition');
  assert.deepEqual(parsed.filesAffected, ['friday-client.js']);
  assert.equal(parsed.baseSha, 'abc123def456');
});

test('GET /api/friday/github/repairs lists friday/repair_* branches from GitHub API without /tmp file', async () => {
  const srvSrc = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.doesNotMatch(srvSrc, /diary75-friday-repairs\.json/);
  assert.equal(fs.existsSync(TMP_HISTORY_FILE), false);

  const olderId = `repair_${(Date.UTC(2026, 11, 20)).toString(36)}`;
  const newerId = `repair_${(Date.UTC(2026, 11, 27)).toString(36)}`;

  githubResponder = async (url) => {
    if (url.endsWith('/repos/hxnx444/WEB-PLANNER/git/matching-refs/heads/friday/repair_')) {
      return new Response(
        JSON.stringify([
          { ref: `refs/heads/friday/${olderId}`, object: { sha: '111111111111aaaa' } },
          { ref: `refs/heads/friday/${newerId}`, object: { sha: '222222222222bbbb' } },
          { ref: 'refs/heads/main', object: { sha: '999999999999cccc' } },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.endsWith('/repos/hxnx444/WEB-PLANNER/commits/111111111111aaaa')) {
      return new Response(
        JSON.stringify({
          commit: {
            message: 'fix(friday): Earlier layout fix',
            author: { name: 'Diary Maintainer' },
            committer: { date: '2026-12-20T10:00:00Z' },
          },
          parents: [{ sha: 'aaaa1111bbbb2222' }],
          files: [{ filename: 'stationery.css' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.endsWith('/repos/hxnx444/WEB-PLANNER/commits/222222222222bbbb')) {
      return new Response(
        JSON.stringify({
          commit: {
            message: `fix(friday): Fix retry handler\n\nRoot cause: Missing timeout guard`,
            author: { name: 'Diary Maintainer' },
            committer: { date: '2026-12-27T01:30:00Z' },
          },
          parents: [{ sha: 'cccc3333dddd4444' }],
          files: [{ filename: 'friday-client.js' }, { filename: 'planner-core.js' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
  };

  const token = signTestFirebaseJwt();
  const res = await realFetch(`${baseUrl}/api/friday/github/repairs`, {
    headers: { Authorization: `Bearer ${token}`, Origin: 'https://hxnx444.github.io' },
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.source, 'github');
  assert.equal(body.repairs.length, 2);
  assert.equal(body.repairs[0].repairId, newerId);
  assert.equal(body.repairs[0].branchName, `friday/${newerId}`);
  assert.equal(body.repairs[0].summary, 'Fix retry handler');
  assert.equal(body.repairs[0].rootCause, 'Missing timeout guard');
  assert.deepEqual(body.repairs[0].filesAffected, ['friday-client.js', 'planner-core.js']);
  assert.equal(body.repairs[0].rollbackAvailable, true);
  assert.equal(body.repairs[0].mergeStatus, 'unmerged');
  assert.equal(body.repairs[1].repairId, olderId);
  assert.equal(fs.existsSync(TMP_HISTORY_FILE), false);

  // Empty branch list
  githubResponder = async () => new Response(JSON.stringify([]), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const emptyRes = await realFetch(`${baseUrl}/api/friday/github/repairs`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(emptyRes.status, 200);
  const emptyBody = await emptyRes.json();
  assert.deepEqual(emptyBody.repairs, []);
});

test('POST /api/friday/github/repairs/rollback succeeds statelessly without /tmp history and handles nonexistent & non-repair branches', async () => {
  const token = signTestFirebaseJwt();
  assert.equal(fs.existsSync(TMP_HISTORY_FILE), false);

  // 1. Reject main and arbitrary branch names before making any GitHub DELETE call
  for (const payload of [
    { repairId: 'main' },
    { branchName: 'main' },
    { branchName: 'master' },
    { branchName: 'friday/main' },
    { branchName: 'feature/my-branch' },
    { repairId: '../main' },
  ]) {
    githubCalls.length = 0;
    const res = await realFetch(`${baseUrl}/api/friday/github/repairs/rollback`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    assert.equal(res.status, 403);
    const json = await res.json();
    assert.match(json.error, /Refusing to delete a non-isolated branch/);
    assert.equal(githubCalls.length, 0, 'Must never call GitHub API for disallowed branches');
  }

  // 2. Nonexistent friday/repair_* branch returns 404 cleanly without attempting DELETE
  githubCalls.length = 0;
  githubResponder = async (url, method) => {
    if (method === 'GET' && url.endsWith('/git/ref/heads/friday/repair_missing99')) {
      return new Response(JSON.stringify({ message: 'Reference does not exist' }), { status: 404 });
    }
    return new Response(JSON.stringify({ message: 'Unexpected' }), { status: 500 });
  };
  const missRes = await realFetch(`${baseUrl}/api/friday/github/repairs/rollback`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ repairId: 'repair_missing99' }),
  });
  assert.equal(missRes.status, 404);
  assert.equal(githubCalls.length, 1);
  assert.equal(githubCalls[0].method, 'GET');

  // 3. Valid friday/repair_* branch exists on GitHub -> deleted cleanly without /tmp history
  githubCalls.length = 0;
  githubResponder = async (url, method) => {
    if (method === 'GET' && url.endsWith('/git/ref/heads/friday/repair_m9ok123')) {
      return new Response(
        JSON.stringify({ ref: 'refs/heads/friday/repair_m9ok123', object: { sha: 'deadbeef12345678' } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (method === 'DELETE' && url.endsWith('/git/refs/heads/friday/repair_m9ok123')) {
      return new Response(null, { status: 204 });
    }
    return new Response(JSON.stringify({ message: 'Unexpected' }), { status: 500 });
  };
  const okRes = await realFetch(`${baseUrl}/api/friday/github/repairs/rollback`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ repairId: 'repair_m9ok123' }),
  });
  assert.equal(okRes.status, 200);
  const okJson = await okRes.json();
  assert.equal(okJson.ok, true);
  assert.equal(okJson.source, 'github');
  assert.equal(okJson.repair.repairId, 'repair_m9ok123');
  assert.equal(okJson.repair.branchName, 'friday/repair_m9ok123');
  assert.equal(okJson.repair.headSha, 'deadbeef1234');
  assert.equal(okJson.repair.mergeStatus, 'rolled_back');
  assert.equal(okJson.repair.rollbackAvailable, false);
  assert.deepEqual(
    githubCalls.map((c) => `${c.method} ${new URL(c.url).pathname}`),
    [
      'GET /repos/hxnx444/WEB-PLANNER/git/ref/heads/friday/repair_m9ok123',
      'DELETE /repos/hxnx444/WEB-PLANNER/git/refs/heads/friday/repair_m9ok123',
    ]
  );
  assert.equal(fs.existsSync(TMP_HISTORY_FILE), false);
});

test('GitHub repair endpoints enforce Firebase auth, email verification, owner allowlist, and safe GitHub error handling', async () => {
  // 1. Unauthenticated requests rejected with 401
  for (const [method, endpoint] of [
    ['GET', '/api/friday/github/repairs'],
    ['POST', '/api/friday/github/repairs/rollback'],
  ]) {
    const res = await realFetch(`${baseUrl}${endpoint}`, {
      method,
      headers: method === 'POST' ? { 'Content-Type': 'application/json' } : {},
      ...(method === 'POST' ? { body: JSON.stringify({ repairId: 'repair_abc' }) } : {}),
    });
    assert.equal(res.status, 401);
  }

  // 2. Non-owner Firebase user rejected with 403
  const intruderToken = signTestFirebaseJwt({ sub: 'uid-other', email: 'intruder@example.com', email_verified: true });
  const intruderRes = await realFetch(`${baseUrl}/api/friday/github/repairs`, {
    headers: { Authorization: `Bearer ${intruderToken}` },
  });
  assert.equal(intruderRes.status, 403);

  // 3. Unverified email rejected with 403
  const unverifiedToken = signTestFirebaseJwt({ sub: 'uid-unverified', email: 'owner@example.com', email_verified: false });
  const unverifiedRes = await realFetch(`${baseUrl}/api/friday/github/repairs/rollback`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${unverifiedToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ repairId: 'repair_abc' }),
  });
  assert.equal(unverifiedRes.status, 403);

  // 4. Production fail-closed when FRIDAY_OWNER_EMAIL is unset
  process.env.FRIDAY_OWNER_EMAIL = '';
  const ownerToken = signTestFirebaseJwt({ sub: 'uid-owner-123', email: 'owner@example.com', email_verified: true });
  const noAllowRes = await realFetch(`${baseUrl}/api/friday/github/repairs`, {
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(noAllowRes.status, 403);
  process.env.FRIDAY_OWNER_EMAIL = 'owner@example.com';

  // 5. GitHub API errors & network failures never leak GITHUB_TOKEN
  githubResponder = async () => new Response(JSON.stringify({ message: 'Forbidden' }), { status: 403 });
  const gh403 = await realFetch(`${baseUrl}/api/friday/github/repairs`, {
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(gh403.status, 403);
  const gh403Text = await gh403.text();
  assert.doesNotMatch(gh403Text, /TestMockTokenValue/);

  githubResponder = async () => {
    throw new Error(`connect ECONNREFUSED using ${FAKE_GITHUB_PAT}`);
  };
  const ghNetErr = await realFetch(`${baseUrl}/api/friday/github/repairs/rollback`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ repairId: 'repair_m9ok123' }),
  });
  assert.equal(ghNetErr.status, 502);
  const ghNetText = await ghNetErr.text();
  assert.doesNotMatch(ghNetText, /TestMockTokenValue/);
  assert.match(ghNetText, /\[redacted(?:-token)?\]|Rollback failed/);
});
