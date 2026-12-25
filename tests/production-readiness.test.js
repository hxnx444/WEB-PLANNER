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

  // Continuity doc architecture & local-only telemetry (non-reserved Firestore IDs)
  assert.match(fb, /EXTRAS_DOC_ID = 'diary75_extras_state'/);
  assert.match(fb, /CONTINUITY_DOC_ID = 'friday_continuity'/);
  assert.match(fb, /CONTINUITY_FALLBACK_ID = 'diary75_friday_continuity'/);
  assert.doesNotMatch(fb, /EXTRAS_DOC_ID\s*=\s*['"]__.*__['"]/);
  assert.doesNotMatch(fb, /CONTINUITY_FALLBACK_ID\s*=\s*['"]__.*__['"]/);
  assert.match(fb, /CONTINUITY_BYTE_LIMIT = 65000/);
  assert.match(fb, /ev\?\.type === 'diary75:continuity-changed'\) pendingSyncNeedsContinuity = true;/);
  assert.match(fb, /if \(!runCollections\) \{\s*if \(runExtras\) await pushExtras\(auth\.currentUser\);\s*if \(runContinuity\) await pushContinuity\(auth\.currentUser\);/);
  assert.doesNotMatch(friday.slice(friday.indexOf("function exportFridayContinuity"), friday.indexOf("function mergeFridayContinuity")), /telemetry/i);
  assert.doesNotMatch(fb.slice(fb.indexOf("function buildBoundedContinuityPayload"), fb.indexOf("async function pushContinuity")), /telemetry/i);

  // Verify buildBoundedContinuityPayload enforces <= 65000 UTF-8 bytes even with multi-byte Unicode text
  const utf8FnStart = fb.indexOf("function utf8ByteLength(str)");
  const utf8FnEnd = fb.indexOf("function computeContinuityStatus()");
  const fnStart = fb.indexOf("function buildBoundedContinuityPayload(raw)");
  const fnEnd = fb.indexOf("async function pushContinuity(user)");
  const fnSrc = `${fb.slice(utf8FnStart, utf8FnEnd)}\n${fb.slice(fnStart, fnEnd)}`;
  const ctx = { CONTINUITY_BYTE_LIMIT: 65000, TextEncoder };
  vm.runInNewContext(fnSrc, ctx);
  const oversized = {
    mind: { tone: "sharp", workingHypothesis: "x".repeat(180), unfinishedConcern: "y".repeat(180), noticedPatterns: ["p1", "p2"], interactionCount: 12, lastTurnAt: 1000, updatedAt: 2000 },
    lessons: Array.from({ length: 40 }, (_, i) => ({ id: `l_${i}`, text: "م".repeat(200), category: "workflow", createdAt: i + 1 })),
    deletedLessons: { old_1: 500 },
    devHistory: Array.from({ length: 25 }, (_, i) => ({ id: `d_${i}`, title: "T".repeat(100), summary: "S".repeat(200), outcome: "O".repeat(180), ts: i + 1 })),
    backlog: Array.from({ length: 20 }, (_, i) => ({ id: `b_${i}`, title: "B".repeat(120), symptom: "Y".repeat(2000), rootCauseHypothesis: "R".repeat(2000), status: "open", createdAt: i + 1 })),
  };
  const bounded = ctx.buildBoundedContinuityPayload(oversized);
  const utf8Bytes = new TextEncoder().encode(JSON.stringify(bounded)).length;
  assert.ok(utf8Bytes <= 65000, `Expected <= 65000 UTF-8 bytes, got ${utf8Bytes}`);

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

test("Continuity sync repair: non-reserved fallback IDs, two-device round-trip, accurate status states, and recovery", async () => {
  const fb = read("firebase-client.js");
  const friday = read("friday-client.js");
  const smSrc = read("friday-self-model.js");

  // 1. Ensure ZERO reserved double-underscore Firestore resource/doc IDs remain in client code
  const reservedMatches = [
    ...(fb.match(/['"]__[^'"]+__['"]/g) || []),
    ...(smSrc.match(/__diary75_[^'"\s]+__/g) || []),
  ];
  assert.deepEqual(reservedMatches, [], `Found reserved Firestore identifiers: ${reservedMatches.join(", ")}`);

  // 2. Build a realistic Firestore mock that rejects ^__.*__$ IDs just like live Firestore
  const store = new Map();
  const listeners = new Map();
  let denyExtrasCollection = true; // Simulate live rules without 'extras' deployed yet!
  let forceTransportError = null;

  function validateResourceId(id) {
    if (/^__.*__$/.test(String(id || ""))) {
      const err = new Error(`Resource id "${id}" is invalid because it is reserved.`);
      err.code = "invalid-argument";
      throw err;
    }
  }
  function makeDocRef(_db, ...segments) {
    const id = segments[segments.length - 1];
    const col = segments[segments.length - 2];
    validateResourceId(id);
    validateResourceId(col);
    return { path: segments.join("/"), col, id };
  }
  function fireListeners(pathKey) {
    const cbs = listeners.get(pathKey) || [];
    const data = store.get(pathKey);
    const snap = {
      exists: () => data !== undefined,
      data: () => (data ? JSON.parse(JSON.stringify(data)) : undefined),
      docs: [],
      metadata: { hasPendingWrites: false, fromCache: false },
    };
    for (const cb of cbs) cb.onNext(snap);
  }
  function buildSyncHarness(uid = "uid_owner_1", email = "owner@example.com") {
    const localMap = new Map();
    const docStore = new Map();
    const winListeners = new Map();
    let onlineFlag = true;
    const fridayApi = {};

    const ctx = {
      TextEncoder,
      Date,
      Math,
      JSON,
      Map,
      Set,
      Promise,
      Error,
      URL,
      console: { warn: () => {} },
      setTimeout,
      clearTimeout,
      setInterval: () => 0,
      clearInterval: () => {},
      CustomEvent: function CustomEvent(type, init) { this.type = type; this.detail = init?.detail; },
      navigator: { get onLine() { return onlineFlag; } },
      localStorage: {
        getItem: (k) => (localMap.has(k) ? localMap.get(k) : null),
        setItem: (k, v) => localMap.set(k, String(v)),
        removeItem: (k) => localMap.delete(k),
      },
      sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
      document: {
        getElementById: (id) => {
          if (!docStore.has(id)) docStore.set(id, { id, textContent: "", style: {}, hidden: false, checked: true, addEventListener: () => {} });
          return docStore.get(id);
        },
      },
      $: (id) => ctx.document.getElementById(id),
      window: {
        DIARY75: { getUid: () => uid, getData: () => ({ tasks: [], events: [], journal: [], assessments: [], goals: [], workouts: [], resources: [] }), replaceData: () => {} },
        DIARY75Extras: { exportExtras: () => ({ fridayMemory: ["Likes espresso"] }), getUpdatedAt: () => 1000, mergeExtras: () => {} },
        DIARY75Friday: fridayApi,
        DIARY75Core: { resolveCollectionSync: (l) => ({ items: l, tombstones: {} }) },
        addEventListener: (t, fn) => {
          if (!winListeners.has(t)) winListeners.set(t, []);
          winListeners.get(t).push(fn);
        },
        dispatchEvent: (ev) => {
          for (const fn of winListeners.get(ev.type) || []) fn(ev);
        },
      },
      // Mocked Firebase SDK functions injected into firebase-client runtime slice
      db: {},
      app: {},
      initializeAppCheck: () => {},
      ReCaptchaEnterpriseProvider: function ReCaptchaEnterpriseProvider() {},
      auth: { currentUser: { uid, email } },
      doc: makeDocRef,
      collection: (_db, ...segments) => ({ path: segments.join("/") }),
      getDoc: async (ref) => {
        if (forceTransportError) throw forceTransportError;
        if (ref.col === "extras" && denyExtrasCollection) {
          const err = new Error("Missing or insufficient permissions.");
          err.code = "permission-denied";
          throw err;
        }
        const val = store.get(ref.path);
        return { exists: () => val !== undefined, data: () => (val ? JSON.parse(JSON.stringify(val)) : undefined) };
      },
      getDocs: async () => ({ docs: [] }),
      writeBatch: () => {
        const ops = [];
        return {
          set: (ref, data, opts) => ops.push({ ref, data, opts }),
          commit: async () => {
            if (forceTransportError) throw forceTransportError;
            for (const op of ops) {
              if (op.ref.col === "extras" && denyExtrasCollection) {
                const err = new Error("Missing or insufficient permissions.");
                err.code = "permission-denied";
                throw err;
              }
              const prev = store.get(op.ref.path) || {};
              const next = op.opts?.merge ? { ...prev, ...JSON.parse(JSON.stringify(op.data)) } : JSON.parse(JSON.stringify(op.data));
              store.set(op.ref.path, next);
              fireListeners(op.ref.path);
            }
          },
        };
      },
      onSnapshot: (ref, onNext, onErr) => {
        if (ref.col === "extras" && denyExtrasCollection) {
          queueMicrotask(() => onErr?.(Object.assign(new Error("Missing or insufficient permissions."), { code: "permission-denied" })));
          return () => {};
        }
        if (!listeners.has(ref.path)) listeners.set(ref.path, []);
        const entry = { onNext, onErr };
        listeners.get(ref.path).push(entry);
        queueMicrotask(() => {
          const val = store.get(ref.path);
          onNext({
            exists: () => val !== undefined,
            data: () => (val ? JSON.parse(JSON.stringify(val)) : undefined),
            docs: [],
            metadata: { hasPendingWrites: false, fromCache: false },
          });
        });
        return () => {
          const arr = listeners.get(ref.path) || [];
          const i = arr.indexOf(entry);
          if (i >= 0) arr.splice(i, 1);
        };
      },
      clearGoogleToken: () => {},
      updateGoogleBadge: () => {},
      getGoogleToken: () => null,
      withFirestoreRetry: (fn) => fn(),
      normalizeFirestoreData: (v) => v,
      currentData: () => ({ tasks: [], events: [], journal: [], assessments: [], goals: [], workouts: [], resources: [] }),
    };
    ctx.window.localStorage = ctx.localStorage;
    ctx.window.navigator = ctx.navigator;
    ctx.window.DIARY75Sync = {};
    ctx.window.DIARY75Integrations = {};

    // Load friday continuity helpers into device fridayApi
    const fCtx = {
      window: ctx.window,
      CustomEvent: ctx.CustomEvent,
      localStorage: ctx.localStorage,
      isSignedIn: () => Boolean(ctx.auth.currentUser),
      readConsciousMind: undefined,
      renderFridayMind: () => {},
    };
    const fHelpers = [
      `const backlogKey = () => 'diary75_friday_backlog_' + window.DIARY75.getUid();`,
      `const devHistoryKey = () => 'diary75_friday_devhist_' + window.DIARY75.getUid();`,
      `const lessonsKey = () => 'diary75_friday_lessons_' + window.DIARY75.getUid();`,
      `const deletedLessonsKey = () => 'diary75_friday_deleted_lessons_' + window.DIARY75.getUid();`,
      `const mindStateKey = () => 'diary75_friday_mind_' + window.DIARY75.getUid();`,
      `const emitContinuityChanged = () => { try { window.dispatchEvent(new CustomEvent('diary75:continuity-changed')); } catch {} };`,
      friday.slice(friday.indexOf("function readBacklog()"), friday.indexOf("async function queryMicAndSwState()")),
      friday.slice(friday.indexOf("function readConsciousMind()"), friday.indexOf("function readLiveEvents()")),
    ].join("\n");
    vm.runInNewContext(fHelpers, fCtx);
    fridayApi.exportFridayContinuity = fCtx.exportFridayContinuity;
    fridayApi.mergeFridayContinuity = fCtx.mergeFridayContinuity;

    // Load firebase-client continuity/extras/sync logic (strip top-level imports & initializeApp preamble)
    const fbConsts = fb.slice(fb.indexOf("const COLLECTIONS ="), fb.indexOf("const app = initializeApp"));
    const fbSyncVars = fb.slice(fb.indexOf("let appCheckReady = false;"), fb.indexOf("$('signInBtn')?.addEventListener"));
    const fbListenersPart = fb.slice(fb.indexOf("function autoSyncEnabled()"), fb.indexOf("$('pushCloudBtn')?.addEventListener"));
    const fbListenerSetupPart = fb.slice(fb.indexOf("function stopRealtimeListeners()"), fb.indexOf("onAuthStateChanged(auth"));
    vm.runInNewContext(`${fbConsts}\n${fbSyncVars}\n${fbListenersPart}\n${fbListenerSetupPart}\nactiveUid = auth.currentUser.uid;\nwindow.DIARY75Integrations.getSyncState = () => buildSyncStateSnapshot();`, ctx);

    return {
      ctx,
      fCtx,
      docStore,
      setOnline: (v) => {
        onlineFlag = v;
        for (const fn of winListeners.get(v ? "online" : "offline") || []) fn();
      },
      triggerAuthSubscribe: () => ctx.attachRealtimeListeners(ctx.auth.currentUser),
    };
  }

  // Device A & Device B share same Firebase account and mock Firestore
  const devA = buildSyncHarness("uid_owner_1", "owner@example.com");
  const devB = buildSyncHarness("uid_owner_1", "owner@example.com");

  // Before any read/write or confirmed listener: NEVER synced
  const initialState = devA.ctx.window.DIARY75Integrations.getSyncState();
  assert.equal(initialState.continuityConfirmed, false);
  assert.equal(initialState.continuityStatus, "pending");

  // Device A mutates all 5 continuity categories (including deleting lsn_drop)
  devA.fCtx.saveConsciousMind({
    tone: "direct",
    workingHypothesis: "Ship continuity fix",
    unfinishedConcern: "Firestore fallback ID",
    noticedPatterns: ["Mobile sync check"],
    interactionCount: 14,
    lastTurnAt: 5000,
    updatedAt: 5000,
  }, true);
  devA.fCtx.saveLessons([
    { id: "lsn_keep", text: "Always verify sync before claiming synced", category: "workflow", createdAt: 4000 },
    { id: "lsn_drop", text: "Stale lesson to delete", category: "workflow", createdAt: 1000 },
  ], true);
  devA.fCtx.saveDeletedLessons({ lsn_drop: 4500 });
  devA.fCtx.saveUserDevHistory([{ id: "hist_1", title: "Fixed reserved IDs", status: "completed", ts: 4800 }], true);
  devA.fCtx.saveBacklog([{ id: "rec_1", title: "Use valid resource IDs", status: "approved", decidedAt: 4900, createdAt: 1000 }], true);

  // Device B initially has the lesson that Device A deleted
  devB.fCtx.saveLessons([{ id: "lsn_drop", text: "Stale lesson to delete", category: "workflow", createdAt: 1000 }], true);

  // Push extras & continuity from Device A while 'extras' rules are permission-denied -> both fall back cleanly to valid resources/* IDs
  await devA.ctx.pushExtras(devA.ctx.auth.currentUser);
  assert.equal(store.has("users/uid_owner_1/resources/diary75_extras_state"), true);
  assert.equal(await devB.ctx.pullExtras(devB.ctx.auth.currentUser), true);
  await devA.ctx.pushContinuity(devA.ctx.auth.currentUser);
  assert.equal(store.has("users/uid_owner_1/resources/diary75_friday_continuity"), true);
  const stA = devA.ctx.window.DIARY75Integrations.getSyncState();
  assert.equal(stA.continuityConfirmed, true);
  assert.equal(stA.continuityFallbackUsed, true);
  assert.equal(stA.extrasFallbackUsed, true);
  assert.equal(stA.continuityStatus, "synced");

  // Pull on Device B from same fallback path and verify all 5 continuity categories reconciled
  const mergedB = await devB.ctx.pullContinuity(devB.ctx.auth.currentUser);
  assert.equal(mergedB, true);
  const expB = devB.fCtx.exportFridayContinuity();
  assert.equal(expB.mind.workingHypothesis, "Ship continuity fix");
  assert.equal(expB.lessons.some((l) => l.id === "lsn_keep"), true);
  assert.equal(expB.lessons.some((l) => l.id === "lsn_drop"), false, "Deleted lesson tombstone must remove lsn_drop on Device B");
  assert.equal(expB.deletedLessons.lsn_drop, 4500);
  assert.equal(expB.devHistory[0].id, "hist_1");
  assert.equal(expB.backlog[0].status, "approved");

  // Live onSnapshot listener on Device B receives new Device A lesson automatically
  devB.triggerAuthSubscribe();
  await new Promise((r) => setTimeout(r, 20));
  devA.fCtx.saveLessons([
    ...devA.fCtx.exportFridayContinuity().lessons,
    { id: "lsn_live", text: "Live listener lesson", category: "style", createdAt: 6000 },
  ], true);
  await devA.ctx.pushContinuity(devA.ctx.auth.currentUser);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(devB.fCtx.exportFridayContinuity().lessons.some((l) => l.id === "lsn_live"), true);

  // Error handling: failure surfaces sanitized error & clears continuityConfirmed; recovery restores synced!
  forceTransportError = Object.assign(new Error("Network failure on users/uid_owner_1/resources/diary75_friday_continuity"), { code: "unavailable" });
  await assert.rejects(() => devA.ctx.pushContinuity(devA.ctx.auth.currentUser));
  const errState = devA.ctx.window.DIARY75Integrations.getSyncState();
  assert.equal(errState.continuityConfirmed, false);
  assert.equal(errState.continuityStatus, "error");
  assert.match(errState.lastContinuityError, /Network unavailable/);
  assert.doesNotMatch(errState.lastContinuityError, /uid_owner_1/);

  // Permissions return (extras collection now allowed) & transport recovers -> primary path extras/friday_continuity succeeds!
  forceTransportError = null;
  denyExtrasCollection = false;
  await devA.ctx.pushContinuity(devA.ctx.auth.currentUser);
  assert.equal(store.has("users/uid_owner_1/extras/friday_continuity"), true);
  const recState = devA.ctx.window.DIARY75Integrations.getSyncState();
  assert.equal(recState.continuityConfirmed, true);
  assert.equal(recState.continuityFallbackUsed, false);
  assert.equal(recState.continuityStatus, "synced");
  assert.equal(recState.lastContinuityError, "");

  // Offline state transitions cleanly
  devA.setOnline(false);
  assert.equal(devA.ctx.window.DIARY75Integrations.getSyncState().continuityStatus, "offline");
  devA.setOnline(true);

  // 3. Verify updateFridayStatus() in friday-client.js never falsely reports "cross-device memory synced"
  const domMap = {
    fridayModeStatus: { textContent: "", dataset: {}, style: {} },
    fridayQuickStatus: { textContent: "", style: {} },
    fridayWebSearchBtn: { hidden: false, disabled: false },
  };
  let mockOnline = true;
  let mockSyncState = { signedIn: true, online: true, autoSync: true, syncInProgress: false, continuitySyncInProgress: false, continuityConfirmed: false, lastSyncError: "", lastContinuityError: "" };
  const statusCtx = {
    $f: (id) => domMap[id] || null,
    endpoint: () => "",
    isSignedIn: () => true,
    isWorkerBackend: () => true,
    lastServerStatus: { configured: true, workerMode: true, ownerLocked: true },
    builtInAiReady: true,
    isWorkerRouteUnsupported: () => true,
    renderConnectorsList: undefined,
    navigator: { get onLine() { return mockOnline; } },
    window: { DIARY75Integrations: { getSyncState: () => mockSyncState } },
  };
  const fnBody = friday.slice(friday.indexOf("function updateFridayStatus()"), friday.indexOf("function renderFridayContext()"));
  vm.runInNewContext(fnBody, statusCtx);

  // Pending / unconfirmed -> must NOT say "synced"
  statusCtx.updateFridayStatus();
  assert.match(domMap.fridayModeStatus.textContent, /checking cross-device memory/);
  assert.doesNotMatch(domMap.fridayModeStatus.textContent, /memory synced/);

  // Syncing
  mockSyncState = { ...mockSyncState, syncInProgress: true };
  statusCtx.updateFridayStatus();
  assert.match(domMap.fridayModeStatus.textContent, /syncing cross-device memory/);

  // Error -> shows sanitized error, never synced
  mockSyncState = { ...mockSyncState, syncInProgress: false, lastContinuityError: "Firestore permissions denied for sync storage." };
  statusCtx.updateFridayStatus();
  assert.match(domMap.fridayModeStatus.textContent, /sync failed: Firestore permissions denied/);
  assert.doesNotMatch(domMap.fridayModeStatus.textContent, /memory synced/);

  // Offline
  mockOnline = false;
  mockSyncState = { ...mockSyncState, online: false, lastContinuityError: "" };
  statusCtx.updateFridayStatus();
  assert.match(domMap.fridayModeStatus.textContent, /offline/);

  // Confirmed online without error -> shows synced
  mockOnline = true;
  mockSyncState = { ...mockSyncState, online: true, continuityConfirmed: true, lastContinuityError: "", lastSyncError: "" };
  statusCtx.updateFridayStatus();
  assert.equal(domMap.fridayModeStatus.textContent, "Live FRIDAY Worker AI active · cross-device memory synced");

  // Clean up listeners
  devA.ctx.stopRealtimeListeners();
  devB.ctx.stopRealtimeListeners();
});

