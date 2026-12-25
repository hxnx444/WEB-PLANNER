const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("../planner-core.js");

const root = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("Phase 3: Backend origin resolver allows HTTPS and localhost only and maps WebSocket URLs", () => {
  assert.equal(core.resolveApiOrigin({ origin: "https://friday.example.run.app/" }), "https://friday.example.run.app");
  assert.equal(core.resolveApiOrigin({ origin: "http://localhost:3000/" }), "http://localhost:3000");
  assert.equal(core.resolveApiOrigin({ origin: "http://127.0.0.1:3000" }), "http://127.0.0.1:3000");
  assert.equal(core.resolveApiOrigin({ origin: "http://[::1]:3000/" }), "http://[::1]:3000");
  assert.equal(core.resolveApiOrigin({ origin: "http://insecure.example.com" }), "");
  assert.equal(core.resolveApiOrigin({ origin: "javascript:alert(1)" }), "");
  assert.equal(core.resolveApiOrigin({ origin: "*" }), "");
  assert.equal(core.resolveApiOrigin({ origin: "https://user:pass@friday.example.run.app" }), "");
  assert.equal(core.fridayApiUrl("/api/friday/status", { origin: "https://friday.example.run.app" }), "https://friday.example.run.app/api/friday/status");
  assert.equal(core.fridayApiUrl("api/friday", { origin: "" }), "/api/friday");
  assert.equal(core.fridayWsUrl("/ws/friday-live?token=abc", { origin: "https://friday.example.run.app" }), "wss://friday.example.run.app/ws/friday-live?token=abc");
  assert.equal(core.fridayWsUrl("/ws/friday-live?token=abc", { origin: "http://localhost:3000" }), "ws://localhost:3000/ws/friday-live?token=abc");
  assert.equal(core.fridayWsUrl("/ws/friday-live?token=abc", { origin: "http://[::1]:3000" }), "ws://[::1]:3000/ws/friday-live?token=abc");
});

test("Phase 3: Live voice error propagation distinguishes origin, auth, WS, backend, malformed, and provider failures", () => {
  const friday = read("friday-client.js");
  assert.match(friday, /Origin not allowed/);
  assert.match(friday, /Authentication failure/);
  assert.match(friday, /WebSocket connection failure/);
  assert.match(friday, /Backend unavailable/);
  assert.match(friday, /Invalid server response/);
  assert.match(friday, /Live voice provider failure/);
  assert.doesNotMatch(friday, /lastLiveWsError\s*=.*wsUrl|lastLiveWsError\s*=.*token/);
});

test("Phase 3: All 11 FRIDAY backend routes are routed via shared origin resolver across clients", () => {
  const friday = read("friday-client.js");
  const cf = read("companion-faith.js");
  const html = read("index.html");

  for (const route of [
    "/api/friday/status",
    "/api/friday",
    "/api/friday/stream",
    "/api/friday/speak",
    "/api/friday/speak-stream",
    "/api/friday/transcribe",
    "/api/friday/embed",
    "/api/friday/search",
    "/api/friday/connector/run",
  ]) {
    assert.ok(friday.includes(`apiUrl('${route}')`), `friday-client.js missing apiUrl('${route}')`);
  }
  assert.match(friday, /wsEndpoint\(`\/ws\/friday-live\?token=/);
  assert.match(cf, /fridayApiUrl\?\.\('\/api\/friday\/analyze-file'\)/);
  assert.match(html, /meta name="diary75-api-origin" content=""/);
  assert.match(html, /fridayApiUrl\('\/api\/friday\/transcribe\?formatForJournal=true'\)/);
  assert.doesNotMatch(friday, /fetch\(['"]\/api\/friday/);
  assert.doesNotMatch(cf, /fetch\(['"]\/api\/friday/);
});

test("Phase 3: Server CORS middleware, WS origin allowlist, and token auth are wired for Cloud Run", async () => {
  const http = require("node:http");
  const vm = require("node:vm");
  const srv = read("server.js");
  const friday = read("friday-client.js");
  const worker = read("worker/index.js");

  assert.match(srv, /function normalizeOrigin/);
  assert.match(srv, /function normalizeHostCandidate/);
  assert.match(srv, /function buildAllowedOrigins/);
  assert.match(srv, /function isAllowedRequestOrigin/);
  assert.match(srv, /function rejectUpgrade/);
  assert.match(srv, /app\.use\('\/api', \(req, res, next\) =>/);
  assert.match(srv, /Access-Control-Expose-Headers.*X-Friday-TTS-Provider/);
  assert.match(srv, /if \(req\.method === 'OPTIONS'\) return res\.status\(204\)\.end\(\)/);
  assert.match(srv, /if \(!isAllowedRequestOrigin\(origin, req\.headers\.host, req\.headers\)\)/);
  assert.match(srv, /if \(origin && !isAllowedRequestOrigin\(origin, host, req\.headers\)\)/);
  assert.match(srv, /reason:\s*'origin_not_allowed'/);
  assert.match(srv, /const decoded = await checkTokenAndOwner\(token\)/);
  assert.match(srv, /Dockerfile\|\\\.dockerignore/);
  assert.match(worker, /reason:'origin_not_allowed'/);
  assert.match(worker, /normalizeOrigin/);
  assert.match(friday, /response\.status === 403 \? \(errCodes\.INVALID_AUTH \|\| 'invalid_auth'\)/);
  assert.match(friday, /res\.status === 403 \? \(errCodes\.INVALID_AUTH \|\| 'invalid_auth'\)/);
  assert.match(friday, /lastLiveWsError/);

  // Extract real origin helpers + rejectUpgrade from server.js into a sandboxed VM
  const extractFn = (name) => {
    const start = srv.indexOf(`function ${name}(`);
    assert.ok(start >= 0, `Missing function ${name} in server.js`);
    let depth = 0;
    let bodyStart = srv.indexOf("{", start);
    for (let i = bodyStart; i < srv.length; i++) {
      if (srv[i] === "{") depth++;
      else if (srv[i] === "}") {
        depth--;
        if (depth === 0) return srv.slice(start, i + 1);
      }
    }
    throw new Error(`Unclosed function ${name}`);
  };

  const sandbox = {
    URL,
    Buffer,
    process: {
      env: {
        ALLOWED_ORIGIN: "https://HXNX444.github.io/, https://trusted.example.com:443, *",
        APP_URL: "https://ais-dev-example.europe-west2.run.app/",
      },
    },
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(
    [
      extractFn("normalizeOrigin"),
      extractFn("normalizeHostCandidate"),
      extractFn("buildAllowedOrigins"),
      "const ALLOWED_ORIGINS = buildAllowedOrigins(process.env);",
      extractFn("isLocalHostname"),
      extractFn("isAllowedRequestOrigin"),
      extractFn("rejectUpgrade"),
      "const getCleanGeminiKey = () => 'AIza_TEST_SECRET'; const cleanEnvSecret = () => 'el_TEST_SECRET';",
      extractFn("redactSecrets"),
      "this.exports = { normalizeOrigin, buildAllowedOrigins, ALLOWED_ORIGINS, isAllowedRequestOrigin, rejectUpgrade, redactSecrets };",
    ].join("\n\n"),
    ctx
  );
  const { normalizeOrigin, ALLOWED_ORIGINS, isAllowedRequestOrigin, rejectUpgrade, redactSecrets } = sandbox.exports;

  // Normalization rejects wildcards, credentials, unsafe schemes; normalizes casing/default ports/slashes
  assert.equal(normalizeOrigin("https://HXNX444.github.io:443/"), "https://hxnx444.github.io");
  assert.equal(normalizeOrigin("http://localhost:3000/"), "http://localhost:3000");
  assert.equal(normalizeOrigin("http://[::1]:3000/"), "http://[::1]:3000");
  assert.equal(normalizeOrigin("*"), "");
  assert.equal(normalizeOrigin("https://user:pass@evil.example.com"), "");
  assert.equal(normalizeOrigin("javascript:alert(1)"), "");
  assert.equal(ALLOWED_ORIGINS.has("https://hxnx444.github.io"), true);
  assert.equal(ALLOWED_ORIGINS.has("https://trusted.example.com"), true);
  assert.equal(ALLOWED_ORIGINS.has("https://ais-dev-example.europe-west2.run.app"), true);
  assert.equal(ALLOWED_ORIGINS.has("*"), false);

  // Approved origins: production, localhost (IPv4/IPv6), direct host, proxied X-Forwarded-Host (first hop), Sec-Fetch-Site same-origin (HTTPS)
  assert.equal(isAllowedRequestOrigin("https://hxnx444.github.io", "diary75.run.app"), true);
  assert.equal(isAllowedRequestOrigin("https://HXNX444.github.io:443/", "diary75.run.app"), true);
  assert.equal(isAllowedRequestOrigin("https://ais-dev-example.europe-west2.run.app", "localhost:3000"), true);
  assert.equal(isAllowedRequestOrigin("http://localhost:3000", "127.0.0.1:8080"), true);
  assert.equal(isAllowedRequestOrigin("http://127.0.0.1:5173", "127.0.0.1:8080"), true);
  assert.equal(isAllowedRequestOrigin("http://[::1]:3000", "127.0.0.1:8080"), true);
  assert.equal(
    isAllowedRequestOrigin("https://ais-pre-example.europe-west2.run.app", "localhost:3000", {
      host: "localhost:3000",
      "x-forwarded-host": "ais-pre-example.europe-west2.run.app, internal.local",
      "x-forwarded-proto": "https",
    }),
    true
  );
  assert.equal(
    isAllowedRequestOrigin("https://ais-pre-example.europe-west2.run.app", "localhost:3000", {
      host: "localhost:3000",
      "sec-fetch-site": "same-origin",
    }),
    true
  );

  // Rejected origins (including trailing X-Forwarded-Host injection, cross-site, proto mismatch, non-local HTTP Sec-Fetch-Site)
  assert.equal(
    isAllowedRequestOrigin("https://evil.example.com", "localhost:3000", {
      host: "localhost:3000",
      "x-forwarded-host": "ais-pre-example.europe-west2.run.app, evil.example.com",
    }),
    false
  );
  assert.equal(
    isAllowedRequestOrigin("https://evil.example.com", "localhost:3000", {
      host: "localhost:3000",
      "x-forwarded-host": "evil.example.com",
      "sec-fetch-site": "cross-site",
    }),
    false
  );
  assert.equal(
    isAllowedRequestOrigin("https://ais-pre-example.europe-west2.run.app", "localhost:3000", {
      host: "localhost:3000",
      "x-forwarded-host": "ais-pre-example.europe-west2.run.app",
      "x-forwarded-proto": "http",
    }),
    false
  );
  assert.equal(
    isAllowedRequestOrigin("http://evil.example.com", "localhost:3000", {
      host: "localhost:3000",
      "sec-fetch-site": "same-origin",
    }),
    false
  );
  assert.equal(
    isAllowedRequestOrigin("https://evil.example.com", "diary75.run.app", {
      host: "diary75.run.app",
      "x-forwarded-host": "diary75.run.app",
      "sec-fetch-site": "cross-site",
    }),
    false
  );
  assert.equal(isAllowedRequestOrigin("https://hxnx444.github.io.evil.com", "diary75.run.app"), false);
  assert.equal(isAllowedRequestOrigin("https://localhost.evil.com", "diary75.run.app"), false);
  assert.equal(isAllowedRequestOrigin("javascript:alert(1)", "diary75.run.app"), false);
  assert.equal(isAllowedRequestOrigin("not-a-url", "diary75.run.app"), false);

  // Redact secrets, Bearer tokens, query token=, and JWT strings from logs
  const redacted = redactSecrets(
    "Key AIza_TEST_SECRET el_TEST_SECRET Bearer abc.def.ghi /ws/friday-live?token=secretTok123 eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sigXYZ"
  );
  assert.doesNotMatch(redacted, /AIza_TEST_SECRET|el_TEST_SECRET|abc\.def\.ghi|secretTok123|sigXYZ/);
  assert.match(redacted, /\[redacted\]/);
  assert.match(redacted, /\[redacted-jwt\]/);

  // Independent real HTTP (OPTIONS preflight + POST CORS + 403) and WebSocket upgrade verification
  const testServer = http.createServer((req, res) => {
    const origin = String(req.headers.origin || "").trim();
    if (origin) {
      if (!isAllowedRequestOrigin(origin, req.headers.host, req.headers)) {
        res.setHeader("Vary", "Origin");
        res.writeHead(403, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ error: "Origin not allowed.", errorCode: "invalid_auth", reason: "origin_not_allowed", retryable: false }));
      }
      res.setHeader("Access-Control-Allow-Origin", normalizeOrigin(origin));
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
      res.setHeader("Vary", "Origin");
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      return res.end();
    }
    const auth = String(req.headers.authorization || "");
    if (!auth.startsWith("Bearer valid-test-token")) {
      res.writeHead(401, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ error: "Sign in required.", errorCode: "expired_token", reason: "auth_failed" }));
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: true }));
  });

  testServer.on("upgrade", (req, socket) => {
    const origin = String(req.headers.origin || "").trim();
    if (origin && !isAllowedRequestOrigin(origin, req.headers.host, req.headers)) {
      return rejectUpgrade(socket, 403, "Forbidden", {
        error: "Origin not allowed.",
        errorCode: "invalid_auth",
        reason: "origin_not_allowed",
      });
    }
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (url.searchParams.get("token") !== "valid-test-token") {
      return rejectUpgrade(socket, 401, "Unauthorized", {
        error: "Authentication failed for live voice.",
        errorCode: "expired_token",
        reason: "auth_failed",
      });
    }
    socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n");
    socket.destroy();
  });

  await new Promise((resolve) => testServer.listen(0, "127.0.0.1", resolve));
  const { port } = testServer.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    // 1. Approved production OPTIONS preflight
    const preflightOk = await fetch(`${baseUrl}/api/friday/stream`, {
      method: "OPTIONS",
      headers: { Origin: "https://hxnx444.github.io", "Access-Control-Request-Method": "POST" },
    });
    assert.equal(preflightOk.status, 204);
    assert.equal(preflightOk.headers.get("access-control-allow-origin"), "https://hxnx444.github.io");
    assert.equal(preflightOk.headers.get("vary"), "Origin");

    // 2. Rejected unapproved OPTIONS preflight (no wildcard, no echoed origin)
    const preflightBad = await fetch(`${baseUrl}/api/friday/stream`, {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example.com", "Access-Control-Request-Method": "POST" },
    });
    assert.equal(preflightBad.status, 403);
    assert.equal(preflightBad.headers.get("access-control-allow-origin"), null);
    const badJson = await preflightBad.json();
    assert.equal(badJson.errorCode, "invalid_auth");
    assert.equal(badJson.reason, "origin_not_allowed");

    // 3. Approved origin with missing/invalid Firebase auth returns 401
    const unauth = await fetch(`${baseUrl}/api/friday`, {
      method: "POST",
      headers: { Origin: "https://hxnx444.github.io", "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(unauth.status, 401);
    assert.equal((await unauth.json()).errorCode, "expired_token");

    // 4. WebSocket upgrade helper using raw HTTP Upgrade request
    const wsUpgrade = (headers, pathWithQuery) =>
      new Promise((resolve, reject) => {
        const req = http.request({
          host: "127.0.0.1",
          port,
          path: pathWithQuery,
          headers: { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==", "Sec-WebSocket-Version": "13", ...headers },
        });
        req.on("upgrade", (res, sock) => {
          sock.destroy();
          resolve({ status: res.statusCode, body: "" });
        });
        req.on("response", (res) => {
          let data = "";
          res.on("data", (c) => (data += c));
          res.on("end", () => resolve({ status: res.statusCode, body: data }));
        });
        req.on("error", reject);
        req.end();
      });

    // Approved WS origin + valid token -> 101
    const wsOk = await wsUpgrade({ Origin: "https://hxnx444.github.io" }, "/ws/friday-live?token=valid-test-token");
    assert.equal(wsOk.status, 101);

    // Approved WS origin + missing token -> 401 auth_failed
    const wsNoAuth = await wsUpgrade({ Origin: "https://hxnx444.github.io" }, "/ws/friday-live");
    assert.equal(wsNoAuth.status, 401);
    assert.equal(JSON.parse(wsNoAuth.body).reason, "auth_failed");

    // Rejected WS origin -> 403 origin_not_allowed
    const wsBadOrigin = await wsUpgrade({ Origin: "https://evil.example.com" }, "/ws/friday-live?token=valid-test-token");
    assert.equal(wsBadOrigin.status, 403);
    assert.equal(JSON.parse(wsBadOrigin.body).reason, "origin_not_allowed");
  } finally {
    await new Promise((resolve) => testServer.close(resolve));
  }
});

test("Phase 3: FRIDAY conversation merge handles concurrent messages, duplicates, roles, attachmentsMeta, and deletions", () => {
  const local = [
    {
      id: "th_shared",
      title: "CS Midterm",
      updatedAt: 2000,
      source: "web",
      messages: [
        { id: "m1", role: "user", text: "Plan OS revision", time: "9:00 AM", createdAt: 1000, attachmentsMeta: [{ name: "syllabus.pdf", mimeType: "application/pdf", size: 42000, data: "SHOULD_DROP_BASE64" }] },
        { id: "m2", role: "assistant", text: "Start with deadlocks.", time: "9:01 AM", createdAt: 1500 },
        { id: "m3_web", role: "user", text: "Add flashcards too", time: "9:05 AM", createdAt: 2000 },
      ],
    },
    {
      id: "th_offline_web",
      title: "Offline laptop note",
      updatedAt: 1800,
      messages: [{ id: "mw1", role: "user", text: "Draft thesis intro", time: "8:45 AM", createdAt: 1800 }],
    },
    {
      id: "th_deleted",
      title: "Old deleted",
      updatedAt: 1000,
      messages: [{ id: "md1", role: "user", text: "bye", time: "1:00 AM", createdAt: 1000 }],
    },
  ];

  const remote = [
    {
      id: "th_shared",
      title: "New chat",
      updatedAt: 2100,
      source: "android",
      messages: [
        { id: "m1", role: "user", text: "Plan OS revision", time: "9:00 AM", createdAt: 1000 },
        { id: "m2", role: "model", text: "Start with deadlocks.", time: "9:01 AM", createdAt: 1500 },
        { id: "m4_and", role: "model", text: "Android follow-up", time: "9:06 AM", createdAt: 2100 },
      ],
    },
    {
      id: "th_restored",
      title: "Restored thread",
      updatedAt: 5000,
      messages: [{ id: "mr1", role: "user", text: "I am back", time: "10:00 AM", createdAt: 5000 }],
    },
  ];

  const deleted = { th_deleted: 3000, th_restored: 2000 };
  const merged = core.mergeFridayThreads(local, remote, deleted, 25, 24);

  // Deleted thread suppressed; restored thread kept and tombstone cleared
  assert.ok(!merged.threads.some((t) => t.id === "th_deleted"));
  assert.ok(merged.threads.some((t) => t.id === "th_restored"));
  assert.equal(merged.deletedThreads.th_restored, undefined);
  assert.equal(merged.deletedThreads.th_deleted, 3000);

  // Offline web thread preserved
  assert.ok(merged.threads.some((t) => t.id === "th_offline_web"));

  // Concurrent thread merged both sides without duplicates, preserved meaningful title, normalized role, and stripped inline base64
  const shared = merged.threads.find((t) => t.id === "th_shared");
  assert.equal(shared.title, "CS Midterm");
  assert.equal(shared.schemaVersion, 2);
  assert.equal(shared.messages.length, 4);
  assert.deepEqual(
    shared.messages.map((m) => m.id),
    ["m1", "m2", "m3_web", "m4_and"]
  );
  assert.equal(shared.messages[3].role, "assistant");
  assert.equal(shared.messages[0].attachmentsMeta[0].name, "syllabus.pdf");
  assert.equal("data" in shared.messages[0].attachmentsMeta[0], false);
});

test("Phase 3: Legacy messages without IDs deduplicate safely and preserve order", () => {
  const local = [{ role: "user", text: "Hello", time: "10:00 AM" }, { role: "assistant", text: "Hi!", time: "10:00 AM" }];
  const remote = [{ role: "user", text: "Hello", time: "10:00 AM" }, { role: "model", text: "How can I help?", time: "10:01 AM" }];
  const merged = core.mergeFridayMessages(local, remote, 24);
  assert.equal(merged.length, 3);
  assert.equal(merged[2].role, "assistant");
  assert.equal(merged[2].text, "How can I help?");
});

test("Phase 3: Cloud Run Dockerfile, .dockerignore, and .env.example are configured without secrets", () => {
  const dockerfile = read("Dockerfile");
  const dockerignore = read(".dockerignore");
  const envEx = read(".env.example");
  assert.match(dockerfile, /CMD \["node", "server\.js"\]/);
  assert.match(dockerfile, /ENV PORT=8080/);
  assert.match(dockerignore, /^\.env$/m);
  assert.match(dockerignore, /^firebase-applet-config\.json$/m);
  assert.match(envEx, /^FIREBASE_PROJECT_ID=gen-lang-client-0458754000$/m);
  assert.match(envEx, /^ALLOWED_ORIGIN=https:\/\/hxnx444\.github\.io$/m);
});

test("Phase 3: Web FRIDAY sync keeps account-scoped storage, memory tombstone merge, and uses mergeFridayThreads", () => {
  const friday = read("friday-client.js");
  const html = read("index.html");
  assert.match(friday, /diary75_friday_threads_\$\{window\.DIARY75\?\.getUid/);
  assert.match(friday, /diary75_friday_memory_\$\{window\.DIARY75\?\.getUid/);
  assert.match(friday, /schemaVersion:\s*2/);
  assert.match(friday, /makeMessageId/);
  assert.match(html, /DIARY75Core\.mergeFridayThreads/);
  assert.match(html, /Number\(meta\.deletedAt\|\|0\)>Number\(meta\.updatedAt\|\|0\)/);
});
