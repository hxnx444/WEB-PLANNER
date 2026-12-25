const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const core = require("../planner-core.js");
const sm = require("../friday-self-model.js");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("Phase 4B-1: GitHub Pages workflow stages friday-self-model.js and all frontend deps without exposing server files", () => {
  const yml = read(".github/workflows/pages.yml");
  const html = read("index.html");
  const sw = read("sw.js");

  assert.match(yml, /\bfriday-self-model\.js\b/);
  // Extract every local script src and stylesheet/manifest/icon href from index.html
  const refs = new Set();
  for (const m of html.matchAll(/<(?:script|link)\b[^>]+(?:src|href)=["']([^"']+)["']/gi)) {
    const raw = m[1].split("?")[0];
    if (/^https?:\/\//i.test(raw)) continue;
    refs.add(raw.replace(/^\.\//, ""));
  }
  const coreMatch = sw.match(/const CORE = \[([\s\S]*?)\];/);
  assert.ok(coreMatch, "Expected CORE array in sw.js");
  for (const m of coreMatch[1].matchAll(/"([^"]+)"/g)) {
    const clean = m[1].replace(/^\.\//, "");
    if (clean) refs.add(clean);
  }

  for (const ref of refs) {
    if (ref.startsWith("assets/")) {
      assert.match(yml, /cp -r assets _site\//, "assets/ directory must be staged");
      assert.equal(fs.existsSync(path.join(root, ref)), true, `Missing asset on disk: ${ref}`);
    } else {
      assert.equal(fs.existsSync(path.join(root, ref)), true, `Missing file on disk: ${ref}`);
      assert.match(yml, new RegExp(`\\b${ref.replace(/\./g, "\\.")}\\b`), `pages.yml missing staged file: ${ref}`);
    }
  }

  // Must not indiscriminately copy repo or server secrets/files
  const cpLines = yml.split(/\r?\n/).filter((l) => /^\s*cp\s+/.test(l)).join("\n");
  assert.doesNotMatch(cpLines, /cp -r \. /);
  for (const forbidden of ["server.js", ".env", "firestore.rules", "firebase-applet-config.json", "worker/"]) {
    assert.equal(cpLines.includes(forbidden), false, `pages.yml must not stage ${forbidden}`);
  }

  // Supports optional validated deploy-time DIARY75_API_ORIGIN injection without hardcoding a URL
  assert.match(yml, /DIARY75_API_ORIGIN:\s*\$\{\{\s*vars\.DIARY75_API_ORIGIN\s*\}\}/);
  assert.doesNotMatch(yml, /https:\/\/[a-z0-9-]+\.run\.app/i);
});

test("Phase 4B-2: Service Worker resolves core assets, cache keys, and API exclusions under /WEB-PLANNER/", async () => {
  const swSrc = read("sw.js");
  const handlers = {};
  const cacheStore = new Map();
  let deletedCaches = [];
  const fakeCache = {
    addAll: async (urls) => {
      for (const u of urls) cacheStore.set(u, { url: u });
    },
    put: async (k, v) => cacheStore.set(typeof k === "string" ? k : k.url, v),
    match: async (k) => cacheStore.get(typeof k === "string" ? k : k.url) || undefined,
  };
  const ctx = {
    URL,
    Promise,
    console,
    self: {
      location: { origin: "https://hxnx444.github.io", href: "https://hxnx444.github.io/WEB-PLANNER/sw.js" },
      registration: { scope: "https://hxnx444.github.io/WEB-PLANNER/" },
      skipWaiting: () => {},
      clients: { claim: () => Promise.resolve(), matchAll: async () => [] },
      addEventListener: (name, fn) => { handlers[name] = fn; },
    },
    caches: {
      open: async () => fakeCache,
      keys: async () => ["diary75-shell-v44", "diary75-shell-v45"],
      delete: async (k) => { deletedCaches.push(k); return true; },
    },
    fetch: async () => ({ ok: true, clone: () => ({ ok: true }) }),
  };
  vm.runInNewContext(swSrc, ctx);

  let waitPromise = null;
  handlers.install({ waitUntil: (p) => { waitPromise = p; } });
  await waitPromise;

  assert.equal(cacheStore.has("https://hxnx444.github.io/WEB-PLANNER/friday-self-model.js"), true);
  assert.equal(cacheStore.has("https://hxnx444.github.io/WEB-PLANNER/index.html"), true);
  assert.equal(cacheStore.has("https://hxnx444.github.io/WEB-PLANNER/friday-client.js"), true);

  // Activate deletes stale v44 cache
  handlers.activate({ waitUntil: (p) => { waitPromise = p; } });
  await waitPromise;
  assert.deepEqual(deletedCaches, ["diary75-shell-v44"]);

  // Scope-relative API path is NOT intercepted/cached (both root and /WEB-PLANNER/api/)
  let responded = false;
  handlers.fetch({
    request: { method: "GET", mode: "cors", url: "https://hxnx444.github.io/WEB-PLANNER/api/friday/status" },
    respondWith: () => { responded = true; },
  });
  assert.equal(responded, false);

  // Cross-origin Cloud Run API response is NOT intercepted/cached
  handlers.fetch({
    request: { method: "GET", mode: "cors", url: "https://example.run.app/api/friday/status" },
    respondWith: () => { responded = true; },
  });
  assert.equal(responded, false);

  // Same-origin versioned JS under /WEB-PLANNER/ IS intercepted and normalizes cache key without query string
  let fetchedResp = null;
  handlers.fetch({
    request: { method: "GET", mode: "no-cors", url: "https://hxnx444.github.io/WEB-PLANNER/friday-client.js?v=42" },
    respondWith: (p) => { fetchedResp = p; },
  });
  assert.ok(fetchedResp);
  await fetchedResp;
  assert.equal(cacheStore.has("https://hxnx444.github.io/WEB-PLANNER/friday-client.js"), true);
});

test("Phase 4B-3: Service Worker cache version matches index.html and cleans partial cache on install error", async () => {
  const swSrc = read("sw.js");
  const html = read("index.html");
  const cacheMatch = swSrc.match(/const CACHE = "(diary75-shell-v\d+)";/);
  assert.ok(cacheMatch);
  const ver = cacheMatch[1].match(/v\d+$/)[0];
  assert.equal(ver, "v45");
  assert.match(html, new RegExp(`diary75_sw_${ver}`));
  assert.doesNotMatch(html, /diary75_sw_v44/);

  const deleted = [];
  const handlers = {};
  vm.runInNewContext(swSrc, {
    URL,
    Promise,
    console,
    self: {
      location: { origin: "https://hxnx444.github.io", href: "https://hxnx444.github.io/WEB-PLANNER/sw.js" },
      registration: { scope: "https://hxnx444.github.io/WEB-PLANNER/" },
      skipWaiting: () => {},
      clients: { claim: () => Promise.resolve() },
      addEventListener: (name, fn) => { handlers[name] = fn; },
    },
    caches: {
      open: async () => ({
        addAll: async () => { throw new Error("404 missing core asset"); },
      }),
      delete: async (k) => { deleted.push(k); return true; },
    },
  });
  let p = null;
  handlers.install({ waitUntil: (pr) => { p = pr; } });
  await assert.rejects(p, /404 missing core asset/);
  assert.deepEqual(deleted, ["diary75-shell-v45"]);
});

test("Phase 4B-4: Missing backend origin on GitHub Pages produces NOT CONFIGURED diagnostic and skips doomed calls", () => {
  assert.equal(core.isStaticPagesHost("hxnx444.github.io"), true);
  assert.equal(core.isStaticPagesHost("localhost"), false);
  assert.equal(core.isBackendOriginMissing({ origin: "", hostname: "hxnx444.github.io" }), true);
  assert.equal(core.isBackendOriginMissing({ origin: "", hostname: "localhost" }), false);
  assert.equal(core.isBackendOriginMissing({ origin: "https://my-api.run.app", hostname: "hxnx444.github.io" }), false);

  // Strict HTTPS validation for production origins
  assert.equal(core.normalizeApiOrigin("https://my-api.run.app/"), "https://my-api.run.app");
  assert.equal(core.normalizeApiOrigin("http://my-api.run.app"), "");
  assert.equal(core.normalizeApiOrigin("http://localhost:3000/"), "http://localhost:3000");
  assert.equal(core.normalizeApiOrigin("https://user:pass@my-api.run.app"), "");
  assert.equal(core.normalizeApiOrigin("*"), "");

  // Configured HTTPS origin resolves both HTTP and WS endpoints
  assert.equal(core.fridayApiUrl("/api/friday/status", { origin: "https://my-api.run.app" }), "https://my-api.run.app/api/friday/status");
  assert.equal(core.fridayWsUrl("/ws/friday-live?token=t", { origin: "https://my-api.run.app" }), "wss://my-api.run.app/ws/friday-live?token=t");

  // Self-model accurately reports NOT CONFIGURED
  const caps = sm.evaluateCapabilities({
    online: true,
    backendChecked: true,
    backendOk: false,
    apiOriginMissing: true,
  });
  const byId = Object.fromEntries(caps.map((c) => [c.id, c]));
  assert.equal(byId.backend.status, sm.HEALTH_STATES.NOT_CONFIGURED);
  assert.equal(byId.chat_api.status, sm.HEALTH_STATES.NOT_CONFIGURED);
  assert.equal(byId.live_voice.status, sm.HEALTH_STATES.NOT_CONFIGURED);
  assert.equal(byId.tts.status, sm.HEALTH_STATES.NOT_CONFIGURED);
  assert.match(byId.backend.detail, /diary75-api-origin/);

  // friday-client skips same-origin fetch/WS when missing
  const friday = read("friday-client.js");
  assert.match(friday, /if \(isBackendOriginMissing\(\)\) \{[\s\S]{0,220}lastServerStatus = null;/);
  assert.match(friday, /if \(isBackendOriginMissing\(\)\) \{[\s\S]{0,160}lastLiveWsError = 'Backend origin not configured/);
  // All /api/friday/* fetch calls use apiUrl()
  const rawApiFetches = friday.match(/fetch\(['"`]\/api\/friday/g) || [];
  assert.equal(rawApiFetches.length, 0, "All FRIDAY fetches must go through apiUrl()");
  assert.match(friday, /wsEndpoint\(`\/ws\/friday-live\?token=/);
});

test("Phase 4B-5: Sync telemetry covers manual, automatic, and login sync and tracks pullExtras fallback", () => {
  const fb = read("firebase-client.js");
  assert.match(fb, /function emitSyncTelemetry\(ok, startedAt, error = null\)/);
  const calls = fb.match(/emitSyncTelemetry\((true|false),\s*syncStartedAt/g) || [];
  assert.ok(calls.length >= 6, `Expected emitSyncTelemetry for ok/error across 3 sync paths, found ${calls.length}`);

  // Failed path must never set lastSyncAt or report ok: true
  const emitBlock = fb.slice(fb.indexOf("function emitSyncTelemetry"), fb.indexOf("window.DIARY75Sync ="));
  assert.match(emitBlock, /if \(ok\) \{[\s\S]*lastSyncAt = Date\.now\(\);[\s\S]*lastSyncError = '';[\s\S]*ok: true/);
  assert.match(emitBlock, /\} else \{[\s\S]*lastSyncError =[\s\S]*ok: false/);
  assert.doesNotMatch(emitBlock.split("} else {")[1], /lastSyncAt =/);

  // pullExtras sets extrasFallbackUsed accurately
  const pullBlock = fb.slice(fb.indexOf("async function pullExtras"), fb.indexOf("let syncCycleCloudMaps"));
  assert.match(pullBlock, /let usedFallback = false;/);
  assert.match(pullBlock, /usedFallback = true;/);
  assert.match(pullBlock, /extrasFallbackUsed = usedFallback;/);
});

test("Phase 4B-6: Account switch resets stale drawer/proposal state and re-renders Mind interface", () => {
  const friday = read("friday-client.js");
  const idx = friday.indexOf("lastRenderedAuthUid = nextUid;");
  assert.ok(idx > 0);
  const block = friday.slice(idx, idx + 700);
  for (const snippet of [
    "selfSheetOpen = false;",
    "selfSheetTab = 'systems';",
    "lastSelfNotice = '';",
    "lastEvaluationAt = 0;",
    "lastProactiveEvalAt = 0;",
    "lastTtsProvider = '';",
    "lastTtsFallback = '';",
    "pending = null;",
    "undoSnapshot = null;",
    "renderProposal([])",
    "restoreHistory();",
    "renderFridayContext();",
    "renderFridayMind();",
    "renderFridayAnalytics();",
  ]) {
    assert.ok(block.includes(snippet), `Missing reset on account switch: ${snippet}`);
  }
});
