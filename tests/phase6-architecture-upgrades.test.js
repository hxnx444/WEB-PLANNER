const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const core = require("../planner-core.js");
const mem = require("../friday-memory.js");
const sm = require("../friday-self-model.js");

function makeJwt(sub = "uid_owner") {
  const h = Buffer.from(JSON.stringify({ alg: "RS256" })).toString("base64url");
  const p = Buffer.from(JSON.stringify({
    aud: "gen-lang-client-0458754000",
    iss: "https://securetoken.google.com/gen-lang-client-0458754000",
    sub,
  })).toString("base64url");
  return `${h}.${p}.sig`;
}

test("Phase 6.1: Cloudflare Worker serves Gemini Zephyr TTS WAV on /api/friday/speak and SSRF-safe connectors on /api/friday/connector/run", async () => {
  const worker = await import("../worker/index.js");
  const kvStore = new Map();
  const env = {
    ALLOWED_ORIGIN: "https://hxnx444.github.io",
    GEMINI_API_KEY: "test-gemini-key",
    FIREBASE_WEB_API_KEY: "test-fb-key",
    FRIDAY_OWNER_EMAIL: "owner@example.com",
    RATE_LIMIT: {
      async get(k) { return kvStore.get(k) || null; },
      async put(k, v) { kvStore.set(k, v); },
    },
  };

  const origFetch = globalThis.fetch;
  const fakePcm = Buffer.alloc(16, 1).toString("base64");
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("identitytoolkit.googleapis.com")) {
      return new Response(JSON.stringify({ users: [{ localId: "uid_owner", email: "owner@example.com", emailVerified: true }] }), { status: 200 });
    }
    if (u.includes("/v1beta/interactions")) {
      const body = JSON.parse(opts.body);
      assert.equal(body.model, "gemini-3.8-flash-lite-tts");
      assert.equal(body.generation_config.speech_config[0].voice, "Zephyr");
      assert.equal(body.generation_config.speech_config[0].language, "en-GB");
      return new Response(JSON.stringify({
        output_audio: { data: fakePcm, mime_type: "audio/L16;rate=24000" },
      }), { status: 200 });
    }
    if (u === "https://example.org/hook") {
      return new Response(JSON.stringify({ accepted: true }), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${u}`);
  };

  try {
    // 1. Worker status advertises Gemini TTS & connectors
    const stRes = await worker.default.fetch(new Request("https://worker.example/api/friday/status", {
      headers: { Origin: "https://hxnx444.github.io" },
    }), env);
    const st = await stRes.json();
    assert.equal(st.ttsProvider, "gemini");
    assert.equal(st.ttsReady, true);
    assert.equal(st.ttsVoice, "Zephyr");
    assert.equal(st.connectorsReady, true);

    // 2. /api/friday/speak returns valid RIFF/WAV base64 wrapped from PCM
    const speakRes = await worker.default.fetch(new Request("https://worker.example/api/friday/speak", {
      method: "POST",
      headers: {
        Origin: "https://hxnx444.github.io",
        Authorization: `Bearer ${makeJwt()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text: "Good evening. Ready when you are.", decisionMode: "balanced" }),
    }), env);
    assert.equal(speakRes.status, 200);
    assert.equal(speakRes.headers.get("X-Friday-TTS-Provider"), "gemini");
    const speakJson = await speakRes.json();
    assert.equal(speakJson.mimeType, "audio/wav");
    assert.equal(speakJson.voice, "Zephyr");
    const wavBytes = Buffer.from(speakJson.audioBase64, "base64");
    assert.equal(wavBytes.subarray(0, 4).toString("ascii"), "RIFF");
    assert.equal(wavBytes.subarray(8, 12).toString("ascii"), "WAVE");

    // 3. /api/friday/connector/run blocks SSRF private/loopback/HTTP URLs
    for (const badUrl of ["http://example.org/hook", "https://127.0.0.1/secret", "https://169.254.169.254/latest/meta-data/", "https://localhost:3000/api"]) {
      const blocked = await worker.default.fetch(new Request("https://worker.example/api/friday/connector/run", {
        method: "POST",
        headers: {
          Origin: "https://hxnx444.github.io",
          Authorization: `Bearer ${makeJwt()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ url: badUrl, method: "GET" }),
      }), env);
      assert.equal(blocked.status, 400, `Expected SSRF block for ${badUrl}`);
    }

    // 4. Valid public HTTPS connector succeeds
    const okConn = await worker.default.fetch(new Request("https://worker.example/api/friday/connector/run", {
      method: "POST",
      headers: {
        Origin: "https://hxnx444.github.io",
        Authorization: `Bearer ${makeJwt()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ url: "https://example.org/hook", method: "POST", payload: { source: "DIARY75" } }),
    }), env);
    assert.equal(okConn.status, 200);
    const okConnJson = await okConn.json();
    assert.equal(okConnJson.ok, true);
    assert.equal(okConnJson.status, 200);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Phase 6.2: Deterministic conflict resolution tie-breaker & conflict telemetry in planner-core.js", () => {
  const local = [
    { id: "t1", title: "Draft", updatedAt: 1000 },
    { id: "t2", title: "Keep me", notes: "Detailed offline notes added on phone", updatedAt: 2000 },
  ];
  const cloud = [
    { id: "t1", title: "Draft", notes: "Rich cloud notes from laptop", done: true, updatedAt: 1000 },
    { id: "t2", title: "Keep me", updatedAt: 2000 },
  ];
  const res = core.resolveCollectionSync(local, cloud, {}, "tasks");
  const t1 = res.items.find((x) => x.id === "t1");
  const t2 = res.items.find((x) => x.id === "t2");
  assert.equal(t1.done, true);
  assert.equal(t1.notes, "Rich cloud notes from laptop");
  assert.equal(t2.notes, "Detailed offline notes added on phone");
  assert.equal(res.conflictCount, 2);
});

test("Phase 6.3: Contextual inverted memory index (BM25-lite) & multi-week workflow patterns", () => {
  const idx = mem.buildContextualIndex([
    { id: "d1", kind: "journal", text: "Completed distributed systems midterm revision on Tuesday evening" },
    { id: "d2", kind: "note", text: "Bought groceries and watered plants" },
    { id: "d3", kind: "journal", text: "Exhausted after late night CS debugging session" },
  ]);
  const hits = idx.search("tired debugging", 2);
  assert.ok(hits.length >= 1);
  assert.equal(hits[0].id, "d3");

  const patterns = mem.extractWorkflowPatterns({
    tasks: [
      { id: "1", done: true, date: "2026-12-22" },
      { id: "2", done: true, date: "2026-12-15" },
      { id: "3", done: true, date: "2026-12-08" },
      { id: "4", done: true, date: "2026-12-21" },
    ],
    assessments: [
      { id: "a1", done: false, subject: "CS301", title: "Lab 4" },
      { id: "a2", done: false, subject: "CS301", title: "Final" },
    ],
    workouts: [
      { id: "w1", date: "2026-12-20" },
      { id: "w2", date: "2026-12-18" },
      { id: "w3", date: "2026-12-14" },
    ],
  }, "2026-12-25");
  assert.ok(patterns.some((p) => /Tuesday/i.test(p)));
  assert.ok(patterns.some((p) => /CS301/i.test(p)));
  assert.ok(patterns.some((p) => /workouts\/week/i.test(p)));
});

test("Phase 6.4: Client wires sandboxed JS/SQL runner, interactive widgets, SSE trailing flush, and Worker TTS cooldown", () => {
  const friday = read("friday-client.js");
  const fb = read("firebase-client.js");
  const worker = read("worker/index.js");

  // Isolated sandbox without allow-same-origin
  assert.match(friday, /iframe\.setAttribute\('sandbox', 'allow-scripts'\)/);
  assert.doesNotMatch(friday, /sandbox.*allow-same-origin/);
  assert.match(friday, /function runLocalSqlQuery/);
  assert.match(friday, /function renderFridayDiffWidget/);
  assert.match(friday, /function renderFridayTimerWidget/);
  assert.match(friday, /function renderFridayScheduleWidget/);

  // SSE trailing flush & buffer guard in both client & Worker
  assert.match(friday, /sse_trailing_flush/);
  assert.match(friday, /MAX_SSE_BUFFER_BYTES/);
  assert.match(worker, /Flush any trailing line left without a newline terminator/);
  assert.match(worker, /MAX_SSE_BUFFER_BYTES/);

  // Worker TTS fallback cooldown for un-redeployed Workers
  assert.match(friday, /worker_tts_redeploy_needed/);

  // Auto-sync retry backoff and conflict telemetry
  assert.match(fb, /diary75:sync-conflict/);
  assert.match(fb, /syncRetryAttempts/);

  // Self-model recognizes Worker Gemini TTS and new telemetry events
  const capRes = sm.evaluateCapabilities({
    online: true,
    backendChecked: true,
    backendOk: true,
    serverStatus: { configured: true, workerMode: true, ttsProvider: "gemini", ttsVoice: "Zephyr", connectorsReady: true },
    metrics: sm.computeMetrics([]),
    syncState: { signedIn: true, autoSync: true },
  });
  const ttsCap = capRes.find((c) => c.id === "tts");
  assert.equal(ttsCap.status, sm.HEALTH_STATES.HEALTHY);
  assert.match(ttsCap.detail, /Zephyr/);
});

test("Phase 6.5: Cross-session context retention fixes mid-chat truncation and injects crossThreadContext/behaviorProfile/threadSummary in Worker", async () => {
  const friday = read("friday-client.js");
  const srv = read("server.js");
  const worker = await import("../worker/index.js");

  // Client retains 40 messages per thread, sends last 20 + rolling summary
  assert.match(friday, /const MAX_THREAD_MESSAGES = 40;/);
  assert.match(friday, /const MAX_PROMPT_HISTORY = 20;/);
  assert.match(friday, /function buildRollingThreadSummary/);
  assert.match(friday, /threadSummary:\s*\(\(\) =>/);
  assert.doesNotMatch(friday, /function readHistory\(\) \{[\s\S]{0,220}\.slice\(-12\)/);

  // Server matches 20-turn window + threadSummary + 8 relevant past excerpts
  assert.match(srv, /body\.history[\s\S]{0,40}\.slice\(-20\)/);
  assert.match(srv, /body\.threadSummary/);
  assert.match(srv, /body\.relevantPastContext[\s\S]{0,50}\.slice\(0, 8\)/);

  // Worker actually forwards crossThreadContext, behaviorProfile, threadSummary, and >10 history turns to Gemini
  const kvStore = new Map();
  const env = {
    ALLOWED_ORIGIN: "https://hxnx444.github.io",
    GEMINI_API_KEY: "test-gemini-key",
    FIREBASE_WEB_API_KEY: "test-fb-key",
    FRIDAY_OWNER_EMAIL: "owner@example.com",
    RATE_LIMIT: {
      async get(k) { return kvStore.get(k) || null; },
      async put(k, v) { kvStore.set(k, v); },
    },
  };
  let capturedPrompt = "";
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("identitytoolkit.googleapis.com")) {
      return new Response(JSON.stringify({ users: [{ localId: "uid_owner", email: "owner@example.com", emailVerified: true }] }), { status: 200 });
    }
    if (u.includes(":generateContent")) {
      capturedPrompt = JSON.parse(opts.body).contents[0].parts[0].text;
      return new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ reply: "Context preserved.", actions: [] }) }] } }],
      }), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${u}`);
  };
  try {
    const history18 = Array.from({ length: 18 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : "assistant",
      text: `Turn message #${i + 1} about Operating Systems`,
    }));
    const res = await worker.default.fetch(new Request("https://worker.example/api/friday", {
      method: "POST",
      headers: {
        Origin: "https://hxnx444.github.io",
        Authorization: `Bearer ${makeJwt()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: "Continue where we left off",
        today: "2026-12-26",
        history: history18,
        threadSummary: "Earlier: planned OS paging revision for Thursday",
        behaviorProfile: "Prefers concise bullet summaries at night",
        crossThreadContext: [{ title: "OS Midterm", summary: "Reviewed virtual memory", snippets: ["USER: Explain TLB"] }],
      }),
    }), env);
    assert.equal(res.status, 200);
    assert.match(capturedPrompt, /Turn message #1 about Operating Systems/, "Worker must keep turn #1 inside 20-turn window");
    assert.match(capturedPrompt, /Earlier in this conversation \(summary\): Earlier: planned OS paging revision for Thursday/);
    assert.match(capturedPrompt, /Learned behavior signals: Prefers concise bullet summaries at night/);
    assert.match(capturedPrompt, /Recent cross-session threads:[\s\S]*OS Midterm[\s\S]*Explain TLB/);
  } finally {
    globalThis.fetch = origFetch;
  }
});
