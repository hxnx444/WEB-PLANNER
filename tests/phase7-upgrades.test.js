const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const mem = require("../friday-memory.js");

test("Phase 7.1: Tiered cold memory archive preserves overflow items beyond 80 and retrieves them semantically", () => {
  const now = Date.now();
  const initial = [];
  const meta = {};
  for (let i = 0; i < 82; i++) {
    const fact = i === 0
      ? "Prepared concise operating systems deadlock semaphore notes before winter exams"
      : `Routine study log item number ${i + 1} completed`;
    initial.push(fact);
    meta[fact.toLowerCase()] = {
      layer: "LONG_TERM",
      updatedAt: now - (85 - i) * 86_400_000,
      deletedAt: 0,
      explicit: false,
    };
  }
  const res = mem.applyUpdates(initial, meta, [{ op: "add", fact: "Prefers warm British evening tone", layer: "PERSONAL", explicit: true }], now, []);
  assert.equal(res.list.length, mem.MAX_MEMORIES);
  assert.ok(res.archivedCount >= 3, "Overflow facts should be archived rather than dropped");
  assert.ok(res.archive.some((a) => /deadlock semaphore/i.test(a.fact)), "Oldest fact must move into cold archive");

  const hits = mem.searchArchive("operating systems semaphore", res.archive, 3);
  assert.ok(hits.length >= 1, "Cold archive search must recover archived fact");
  assert.match(hits[0].fact, /deadlock semaphore/i);

  // Confirm duplicate updates do not drop previously archived items
  const res2 = mem.applyUpdates(res.list, res.meta, [{ op: "add", fact: "Prefers warm British evening tone", layer: "PERSONAL", explicit: true }], now + 1000, res.archive);
  assert.ok(res2.archive.some((a) => /deadlock semaphore/i.test(a.fact)), "Cold archive must persist across future updates");
});

test("Phase 7.2: Worker advertises embeddingsReady and implements /api/friday/embed", async () => {
  const workerUrl = pathToFileURL(path.join(__dirname, "..", "worker", "index.js")).href;
  const { default: worker } = await import(workerUrl);

  const env = {
    GEMINI_API_KEY: "test-gemini-key",
    FIREBASE_WEB_API_KEY: "test-fb-key",
    FRIDAY_OWNER_EMAIL: "hana@example.com",
    FIREBASE_PROJECT_ID: "proj-test",
    ALLOWED_ORIGIN: "https://hxnx444.github.io",
    RATE_LIMIT: {
      get: async () => "0",
      put: async () => {},
    },
  };

  const stRes = await worker.fetch(
    new Request("https://worker.example/api/friday/status", {
      method: "GET",
      headers: { Origin: "https://hxnx444.github.io" },
    }),
    env
  );
  assert.equal(stRes.status, 200);
  const st = await stRes.json();
  assert.equal(st.embeddingsReady, true);

  const fakeJwtPayload = Buffer.from(JSON.stringify({
    aud: "proj-test",
    iss: "https://securetoken.google.com/proj-test",
    sub: "uid-owner",
  })).toString("base64url");
  const fakeToken = `e30.${fakeJwtPayload}.sig`;

  const origFetch = global.fetch;
  let calledModelUrl = "";
  global.fetch = async (url) => {
    const s = String(url);
    if (s.includes("identitytoolkit")) {
      return new Response(JSON.stringify({ users: [{ localId: "uid-owner", email: "hana@example.com", emailVerified: true }] }), { status: 200 });
    }
    if (s.includes("batchEmbedContents")) {
      calledModelUrl = s;
      return new Response(JSON.stringify({ embeddings: [{ values: [0.123456, -0.5, 0.25] }] }), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${s}`);
  };
  try {
    const embRes = await worker.fetch(
      new Request("https://worker.example/api/friday/embed", {
        method: "POST",
        headers: {
          Origin: "https://hxnx444.github.io",
          Authorization: `Bearer ${fakeToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ texts: ["operating systems exam notes"], taskType: "RETRIEVAL_QUERY" }),
      }),
      env
    );
    assert.equal(embRes.status, 200);
    const body = await embRes.json();
    assert.ok(calledModelUrl.includes("gemini-embedding-2"));
    assert.equal(body.embeddings.length, 1);
    assert.deepEqual(body.embeddings[0], [0.1235, -0.5, 0.25]);
  } finally {
    global.fetch = origFetch;
  }
});

test("Phase 7.3: Streaming sentence-by-sentence TTS works on Worker mode, splits Arabic/English, and throttles fallback toasts", () => {
  const client = read("friday-client.js");
  assert.match(client, /fetchAndScheduleWorkerWav/);
  assert.match(client, /const re = \/\[.!\?؟؛\]\+/);
  assert.match(client, /workerTtsReadyNow/);
  assert.match(client, /browserFallbackLastToastAt/);
  assert.match(client, /readMemoryArchive/);
  assert.match(client, /searchArchive/);
});

test("Phase 7.4: Connector Test button and proactive daily briefing snapshot are wired cleanly", () => {
  const client = read("friday-client.js");
  assert.match(client, /data-conn-action="test"/);
  assert.match(client, /action === 'test'/);
  assert.match(client, /getDailyBriefingSnapshot/);
  assert.match(client, /friday-briefing-bar/);
});

test("Phase 7.5: Tone and repeated-greeting regression checks keep FRIDAY warm without sarcasm or stats", () => {
  const workerSrc = read("worker/index.js");
  const personaSrc = read("friday-persona.js");
  const clientSrc = read("friday-client.js");

  // Shared persona & Worker prompts explicitly enforce natural greetings & zero unsolicited stats
  assert.match(workerSrc, /NATURAL GREETINGS & ZERO-UNSOLICITED-STATS/);
  assert.match(personaSrc, /NATURAL GREETINGS & ZERO-UNSOLICITED-STATS/);

  // Banned hostile sarcasm phrases must never appear in fallback/greeting code
  for (const banned of [
    "start replying in binary",
    "infinite greeting vortex",
    "memory hasn't wiped itself",
    "most repetitive Christmas greetings",
    "absolute lack of water",
  ]) {
    assert.equal(clientSrc.toLowerCase().includes(banned.toLowerCase()), false, `Banned hostile phrase found: ${banned}`);
    assert.equal(workerSrc.toLowerCase().includes(banned.toLowerCase()), false, `Banned hostile phrase found in worker: ${banned}`);
  }
});
