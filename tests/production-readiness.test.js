const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const core = require("../planner-core.js");
const sm = require("../friday-self-model.js");

function makeJwt(sub = "uid_owner_1") {
  const h = Buffer.from(JSON.stringify({ alg: "RS256" })).toString("base64url");
  const p = Buffer.from(JSON.stringify({
    aud: "gen-lang-client-0458754000",
    iss: "https://securetoken.google.com/gen-lang-client-0458754000",
    sub,
  })).toString("base64url");
  return `${h}.${p}.sig`;
}

test("Phase A: Worker default backend origin resolves on GitHub Pages while preserving overrides and localhost", () => {
  assert.equal(core.DEFAULT_WORKER_ORIGIN, "https://web-planner.hannahtag186.workers.dev");
  assert.equal(core.resolveApiOrigin({ hostname: "hxnx444.github.io" }), "https://web-planner.hannahtag186.workers.dev");
  assert.equal(core.isBackendOriginMissing({ hostname: "hxnx444.github.io" }), false);
  assert.equal(core.resolveApiOrigin({ hostname: "localhost" }), "");
  assert.equal(core.resolveApiOrigin({ hostname: "127.0.0.1" }), "");

  // Per-device localStorage override wins over default Worker origin
  const prevLS = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => (k === "diary75_api_origin" ? "https://custom-worker.example.workers.dev/" : null),
  };
  try {
    assert.equal(core.resolveApiOrigin({ hostname: "hxnx444.github.io" }), "https://custom-worker.example.workers.dev");
  } finally {
    if (prevLS === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevLS;
  }

  const yml = read(".github/workflows/pages.yml");
  assert.match(yml, /https:\/\/web-planner\.hannahtag186\.workers\.dev/);
  assert.match(yml, /vars\.DIARY75_API_ORIGIN/);

  const html = read("index.html");
  const friday = read("friday-client.js");
  assert.doesNotMatch(html, /your-service\.run\.app/i);
  assert.doesNotMatch(friday, /your-service\.run\.app/i);
  assert.doesNotMatch(friday, /Cloud Run URL/i);
});

test("Phase D: Cloudflare Worker fails closed without FRIDAY_OWNER_EMAIL, enforces allowlist + verified email, and leaks zero secrets", async () => {
  const worker = await import("../worker/index.js");
  const kvStore = new Map();
  let kvPuts = 0;

  const baseEnv = {
    ALLOWED_ORIGIN: "https://hxnx444.github.io",
    GEMINI_API_KEY: "test-gemini-secret",
    FIREBASE_WEB_API_KEY: "test-fb-secret",
    RATE_LIMIT: {
      async get(k) { return kvStore.get(k) || null; },
      async put(k, v) { kvPuts++; kvStore.set(k, v); },
    },
  };

  let mockUserEmail = "Owner@Example.com";
  let mockEmailVerified = true;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("identitytoolkit.googleapis.com")) {
      return new Response(JSON.stringify({
        users: [{ localId: "uid_owner_1", email: mockUserEmail, emailVerified: mockEmailVerified }],
      }), { status: 200 });
    }
    if (u.includes(":generateContent")) {
      return new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ reply: "Ok", actions: [], followUps: [], memoryUpdates: [] }) }] } }],
      }), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${u}`);
  };

  try {
    // 1. Missing FRIDAY_OWNER_EMAIL -> fail closed!
    const statusUnlocked = await worker.default.fetch(new Request("https://worker.example/api/friday/status", {
      headers: { Origin: "https://hxnx444.github.io" },
    }), baseEnv);
    assert.equal(statusUnlocked.status, 200);
    const stNoOwner = await statusUnlocked.json();
    assert.equal(stNoOwner.ownerLocked, false);
    assert.equal(stNoOwner.configured, false);
    assert.equal(stNoOwner.streamingReady, false);
    assert.equal(stNoOwner.searchReady, false);
    assert.equal(stNoOwner.connectorsReady, false);
    assert.equal(stNoOwner.analyzeFileReady, false);

    // Self-model marks Worker with ownerLocked === false as NOT CONFIGURED
    const caps = sm.evaluateCapabilities({ online: true, backendChecked: true, backendOk: true, serverStatus: stNoOwner });
    const byId = Object.fromEntries(caps.map((c) => [c.id, c]));
    assert.equal(byId.backend.status, sm.HEALTH_STATES.NOT_CONFIGURED);
    assert.match(byId.backend.detail, /FRIDAY_OWNER_EMAIL/);

    const postNoOwner = await worker.default.fetch(new Request("https://worker.example/api/friday", {
      method: "POST",
      headers: { Origin: "https://hxnx444.github.io", Authorization: `Bearer ${makeJwt()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Hi" }),
    }), baseEnv);
    assert.equal(postNoOwner.status, 403);
    const errNoOwner = await postNoOwner.json();
    assert.equal(errNoOwner.reason, "owner_not_configured");

    const streamNoOwner = await worker.default.fetch(new Request("https://worker.example/api/friday/stream", {
      method: "POST",
      headers: { Origin: "https://hxnx444.github.io", Authorization: `Bearer ${makeJwt()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Hi" }),
    }), baseEnv);
    assert.equal(streamNoOwner.status, 403);

    // 2. Comma-separated FRIDAY_OWNER_EMAIL allowlist + verified check
    const lockedEnv = { ...baseEnv, FRIDAY_OWNER_EMAIL: "first@example.com, owner@example.com" };
    const stLockedRes = await worker.default.fetch(new Request("https://worker.example/api/friday/status", {
      headers: { Origin: "https://hxnx444.github.io" },
    }), lockedEnv);
    const stLocked = await stLockedRes.json();
    assert.equal(stLocked.ownerLocked, true);
    assert.equal(stLocked.configured, true);
    // Must never leak owner email in status JSON
    assert.doesNotMatch(JSON.stringify(stLocked), /example\.com/i);

    // Case-insensitive allowlist match succeeds with 0 KV writes on first turn
    const okRes = await worker.default.fetch(new Request("https://worker.example/api/friday", {
      method: "POST",
      headers: { Origin: "https://hxnx444.github.io", Authorization: `Bearer ${makeJwt()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Hello" }),
    }), lockedEnv);
    assert.equal(okRes.status, 200);
    assert.equal(kvPuts, 0);

    // Unverified email rejected
    mockEmailVerified = false;
    const unverifiedRes = await worker.default.fetch(new Request("https://worker.example/api/friday", {
      method: "POST",
      headers: { Origin: "https://hxnx444.github.io", Authorization: `Bearer ${makeJwt()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Hello" }),
    }), lockedEnv);
    assert.equal(unverifiedRes.status, 403);

    // Non-owner rejected
    mockEmailVerified = true;
    mockUserEmail = "intruder@example.com";
    const intruderRes = await worker.default.fetch(new Request("https://worker.example/api/friday", {
      method: "POST",
      headers: { Origin: "https://hxnx444.github.io", Authorization: `Bearer ${makeJwt()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Hello" }),
    }), lockedEnv);
    assert.equal(intruderRes.status, 403);
    assert.equal((await intruderRes.json()).reason, "owner_only");
  } finally {
    globalThis.fetch = origFetch;
  }

  // No secrets or owner email hardcoded in client JS or wrangler.toml
  const wrangler = read("worker/wrangler.toml");
  assert.doesNotMatch(wrangler, /AIza|sk-|hannahtag/i);
  assert.doesNotMatch(read("friday-client.js"), /FRIDAY_OWNER_EMAIL\s*=/);
});

test("Phase B & C: Worker mode skips WebSocket live voice, uses browser Call Mode + safety TTS timer, and blocks 404 routes", () => {
  const friday = read("friday-client.js");
  const html = read("index.html");
  const faith = read("companion-faith.js");

  // Call Mode guards in friday-client.js
  assert.match(friday, /const isWorkerVoiceTurnMode = \(\) => Boolean\(isWorkerBackend\(\) \|\| lastServerStatus\?\.liveVoiceReady === false\);/);
  assert.match(friday, /async function startLiveVoiceCall\([\s\S]{0,120}if \(isWorkerVoiceTurnMode\(\)\) return false;/);
  assert.match(friday, /if \(isWorkerVoiceTurnMode\(\)\) \{[\s\S]{0,420}talkLoopActive = true;[\s\S]{0,200}Browser voice recognition unavailable/);
  assert.doesNotMatch(friday, /openCallMode[\s\S]{0,1400}startLiveVoiceCall[\s\S]{0,200}\/ws\/friday-live/);

  // Android Chrome speechSynthesis safety timeout & single-fire guard
  assert.match(friday, /let doneFired = false;/);
  assert.match(friday, /safetyTimer = setTimeout\(cleanupFallback, maxWaitMs\);/);
  assert.match(friday, /window\.speechSynthesis\?\.cancel\?\.\(\)/);

  // Unsupported routes disabled/guarded without fetching 404 endpoints
  assert.match(friday, /const isWorkerRouteUnsupported = \(feature\) =>/);
  assert.match(friday, /webBtn\.hidden = searchBlocked;\s*webBtn\.disabled = searchBlocked;/);
  assert.match(friday, /if \(isWorkerRouteUnsupported\('search'\)\) \{/);
  assert.match(friday, /if \(isWorkerRouteUnsupported\('connectors'\)\) \{[\s\S]{0,120}Webhook connectors require full server mode/);
  assert.match(friday, /if \(isWorkerRouteUnsupported\('transcribe'\)\) \{[\s\S]{0,160}return;/);
  assert.match(friday, /!isWorkerRouteUnsupported\('transcribe'\) && navigator\.mediaDevices\?\.getUserMedia/);

  // Journal Voice Memo uses SpeechRecognition on Worker mode without calling /api/friday/transcribe
  const journalFn = html.slice(html.indexOf("async function toggleJournalVoiceMemo"), html.indexOf("/* ===== Pinterest-style"));
  assert.match(journalFn, /workerNoTranscribe/);
  assert.match(journalFn, /SpeechRecognition \|\| window\.webkitSpeechRecognition/);

  // File Organizer uses local prefill on Worker mode without calling /api/friday/analyze-file
  const orgFn = faith.slice(faith.indexOf("function buildLocalFileOrganizerPrefill"), faith.indexOf("async function openDrivePicker"));
  assert.match(orgFn, /workerNoAnalyze/);
  assert.match(orgFn, /buildLocalFileOrganizerPrefill\(att\)/);
});

test("Phase E: Cross-device FRIDAY continuity sync bounds payload <65KB, respects deleted lessons, keeps telemetry local, and avoids 7-collection reads", () => {
  const friday = read("friday-client.js");
  const fb = read("firebase-client.js");

  // Continuity doc architecture & local-only telemetry
  assert.match(fb, /CONTINUITY_DOC_ID = 'friday_continuity'/);
  assert.match(fb, /CONTINUITY_FALLBACK_ID = '__diary75_friday_continuity__'/);
  assert.match(fb, /CONTINUITY_BYTE_LIMIT = 65000/);
  assert.match(fb, /ev\?\.type === 'diary75:continuity-changed'\) pendingSyncNeedsContinuity = true;/);
  assert.match(fb, /if \(!runCollections\) \{\s*if \(runExtras\) await pushExtras\(auth\.currentUser\);\s*if \(runContinuity\) await pushContinuity\(auth\.currentUser\);/);
  assert.doesNotMatch(friday.slice(friday.indexOf("function exportFridayContinuity"), friday.indexOf("function mergeFridayContinuity")), /telemetry/i);
  assert.doesNotMatch(fb.slice(fb.indexOf("function buildBoundedContinuityPayload"), fb.indexOf("async function pushContinuity")), /telemetry/i);

  // Verify buildBoundedContinuityPayload actually enforces <= 65000 bytes on oversized payloads
  const fnStart = fb.indexOf("function buildBoundedContinuityPayload(raw)");
  const fnEnd = fb.indexOf("async function pushContinuity(user)");
  const fnSrc = fb.slice(fnStart, fnEnd);
  const ctx = { CONTINUITY_BYTE_LIMIT: 65000 };
  vm.runInNewContext(fnSrc, ctx);
  const oversized = {
    mind: { tone: "sharp", workingHypothesis: "x".repeat(180), unfinishedConcern: "y".repeat(180), noticedPatterns: ["p1", "p2"], interactionCount: 12, lastTurnAt: 1000, updatedAt: 2000 },
    lessons: Array.from({ length: 40 }, (_, i) => ({ id: `l_${i}`, text: "L".repeat(200), category: "workflow", createdAt: i + 1 })),
    deletedLessons: { old_1: 500 },
    devHistory: Array.from({ length: 25 }, (_, i) => ({ id: `d_${i}`, title: "T".repeat(100), summary: "S".repeat(200), outcome: "O".repeat(180), ts: i + 1 })),
    backlog: Array.from({ length: 20 }, (_, i) => ({ id: `b_${i}`, title: "B".repeat(120), symptom: "Y".repeat(2000), rootCauseHypothesis: "R".repeat(2000), status: "open", createdAt: i + 1 })),
  };
  const bounded = ctx.buildBoundedContinuityPayload(oversized);
  assert.ok(JSON.stringify(bounded).length <= 65000, `Expected <= 65000 bytes, got ${JSON.stringify(bounded).length}`);

  // Verify exportFridayContinuity + mergeFridayContinuity tombstone & merge logic in VM
  const storageMap = new Map();
  const dispatched = [];
  const fCtx = {
    window: {
      DIARY75: { getUid: () => "uid_1" },
      dispatchEvent: (ev) => dispatched.push(ev.type),
    },
    CustomEvent: function CustomEvent(type, init) { this.type = type; this.detail = init?.detail; },
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k),
    },
    isSignedIn: () => true,
    readConsciousMind: undefined,
    renderFridayMind: () => {},
  };
  const helpersSrc = [
    `const backlogKey = () => 'backlog_uid_1';`,
    `const devHistoryKey = () => 'devhist_uid_1';`,
    `const lessonsKey = () => 'lessons_uid_1';`,
    `const deletedLessonsKey = () => 'dellessons_uid_1';`,
    `const mindStateKey = () => 'mind_uid_1';`,
    `const emitContinuityChanged = () => { try { window.dispatchEvent(new CustomEvent('diary75:continuity-changed')); } catch {} };`,
    friday.slice(friday.indexOf("function readBacklog()"), friday.indexOf("async function queryMicAndSwState()")),
    friday.slice(friday.indexOf("function readConsciousMind()"), friday.indexOf("function readLiveEvents()")),
  ].join("\n");
  vm.runInNewContext(helpersSrc, fCtx);

  fCtx.saveLessons([
    { id: "lsn_keep", text: "Keep replies crisp", category: "style", createdAt: 1000 },
    { id: "lsn_del", text: "Old deleted lesson", category: "workflow", createdAt: 1000 },
  ], false);
  assert.equal(dispatched.includes("diary75:continuity-changed"), true);

  // Tombstone deletes lsn_del cleanly across merge
  fCtx.saveDeletedLessons({ lsn_del: 2000 });
  fCtx.mergeFridayContinuity({
    mind: { tone: "coach", workingHypothesis: "Focus on Finals", unfinishedConcern: "CS exam", noticedPatterns: ["Late nights"], interactionCount: 9, lastTurnAt: 3000, updatedAt: 3000 },
    lessons: [
      { id: "lsn_del", text: "Old deleted lesson", category: "workflow", createdAt: 1000 },
      { id: "lsn_remote", text: "Check deadlines first", category: "workflow", createdAt: 2500 },
    ],
    deletedLessons: { lsn_del: 2000 },
    devHistory: [{ id: "dec_1", title: "Approved fix", status: "approved", ts: 3100 }],
    backlog: [{ id: "rec_1", title: "Reduce retries", status: "approved", decidedAt: 3200, createdAt: 1000 }],
  });

  const exported = fCtx.exportFridayContinuity();
  assert.equal(exported.mind.workingHypothesis, "Focus on Finals");
  assert.equal(exported.mind.interactionCount, 9);
  assert.equal(exported.lessons.some((l) => l.id === "lsn_del"), false, "Deleted lesson must stay deleted across merge");
  assert.equal(exported.lessons.some((l) => l.id === "lsn_remote"), true);
  assert.equal(exported.devHistory[0].id, "dec_1");
  assert.equal(exported.backlog[0].status, "approved");
});
