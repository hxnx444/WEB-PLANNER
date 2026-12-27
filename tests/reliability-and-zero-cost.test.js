const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const sm = require("../friday-self-model.js");
const persona = require("../friday-persona.js");

test("Reliability 1: Natural diagnostic complaints & contextual follow-ups route deterministically", () => {
  assert.equal(sm.matchDiagnosticCommand("hey i genuinely want to start using this app but u keep making errors or having hicups"), "what_needs_fixing");
  assert.equal(sm.matchDiagnosticCommand("what do u think i need to fix"), "what_needs_fixing");

  const promiseHistory = [
    { role: "user", text: "u keep making errors or having hicups" },
    { role: "assistant", text: "I'll get this sorted so you can actually rely on me." },
  ];
  for (const followUp of ["plz do", "so?", "why?", "status?"]) {
    assert.equal(sm.matchDiagnosticCommand(followUp, promiseHistory), "what_needs_fixing", `Follow-up failed: ${followUp}`);
  }

  const errorBubbleHistory = [
    { role: "user", text: "Check my week" },
    { role: "assistant", text: "[Connection issue · server_unavailable] Backend unavailable: Request timed out." },
  ];
  assert.equal(sm.matchDiagnosticCommand("why?", errorBubbleHistory), "what_needs_fixing");

  // Non-diagnostic prompts must NOT be hijacked
  assert.equal(sm.matchDiagnosticCommand("so?", [{ role: "user", text: "Hi" }, { role: "assistant", text: "Good morning!" }]), null);
  assert.equal(sm.matchDiagnosticCommand("Add biology quiz to Friday"), null);
  assert.equal(sm.matchDiagnosticCommand("why do I keep getting KeyError in my Python script?"), null);
});

test("Reliability 2: Single errors, 6-part diagnostic structure, Worker capabilities, and honest evidence gaps", () => {
  const now = Date.now();
  const singleErrMetrics = sm.computeMetrics([
    { type: "api_error", route: "/api/friday/stream", status: 502, errorCode: "malformed_response", reason: "empty_chunk", ts: now },
  ], 7, now);

  const workerCaps = sm.evaluateCapabilities({
    online: true,
    backendChecked: true,
    backendOk: true,
    serverStatus: {
      configured: true,
      workerMode: true,
      streamingReady: true,
      liveVoiceReady: false,
      ttsProvider: "browser",
      activeChatModel: "gemini-3.5-flash-lite",
    },
    syncState: { signedIn: true, autoSync: true, lastSyncAt: now },
    metrics: singleErrMetrics,
    memoryStats: { count: 10, cap: 80 },
    swActive: true,
    micPermission: "granted",
  });
  const byId = Object.fromEntries(workerCaps.map((c) => [c.id, c]));
  assert.equal(byId.backend.status, sm.HEALTH_STATES.HEALTHY);
  assert.equal(byId.chat_api.status, sm.HEALTH_STATES.HEALTHY);
  assert.match(byId.chat_api.detail, /Worker SSE streaming/i);
  assert.equal(byId.tts.status, sm.HEALTH_STATES.HEALTHY);

  const findings = sm.investigateIssues(singleErrMetrics, workerCaps, { count: 10, cap: 80 }, { signedIn: true });
  assert.ok(findings.some((f) => f.id === "rec_api_err_recent_malformed_response"));

  const model = sm.buildSelfModel({
    now,
    online: true,
    backendChecked: true,
    backendOk: true,
    serverStatus: { configured: true, workerMode: true, streamingReady: true, ttsProvider: "browser" },
    telemetryEvents: [{ type: "api_error", route: "/api/friday/stream", status: 502, errorCode: "malformed_response", reason: "empty_chunk", ts: now }],
  });
  const reply = sm.formatDiagnosticReply("what_needs_fixing", model, findings, [], [], [
    { role: "assistant", text: "[Connection issue · malformed_response] Invalid server response: HTTP 502" },
  ]);
  for (const heading of [
    "1. What happened",
    "2. Evidence confirming it",
    "3. Likely cause & confidence",
    "4. What needs fixing",
    "5. What FRIDAY can do automatically",
    "6. What requires human approval",
  ]) {
    assert.ok(reply.includes(heading), `Missing heading: ${heading}`);
  }
  assert.match(reply, /malformed_response/);
  assert.match(reply, /502/);

  // Empty telemetry must admit insufficient evidence / evidence gaps instead of claiming healthy
  const cleanModel = sm.buildSelfModel({
    online: true,
    backendChecked: true,
    backendOk: true,
    serverStatus: { configured: true, workerMode: true, ttsProvider: "browser" },
    syncState: { signedIn: true, autoSync: true },
    micPermission: "granted",
    memoryStats: { count: 5, cap: 80 },
    swActive: true,
  });
  const gapReply = sm.formatDiagnosticReply("what_needs_fixing", cleanModel, [], [], [], []);
  assert.match(gapReply, /Insufficient evidence/i);
  assert.match(gapReply, /Evidence gaps/i);

  const promptSummary = sm.summarizeSelfModelForPrompt(model);
  assert.ok(promptSummary.length <= 520);
  assert.match(promptSummary, /malformed_response/);
});

test("Reliability 3: Persona & client prevent empty promises, ReferenceErrors, discarded queued sends, and unpersisted errors", () => {
  assert.match(persona.FRIDAY_PERSONA_CORE, /NO EMPTY PROMISES/);
  assert.match(persona.FRIDAY_PERSONA_CORE, /I'll get this sorted/);

  const friday = read("friday-client.js");
  assert.match(friday, /let activeSentenceTts = null;/);
  const stopHandlers = friday.match(/if \(isSending\) \{[\s\S]{0,420}isSending = false;/g) || [];
  assert.equal(stopHandlers.length, 2);
  for (const h of stopHandlers) {
    assert.match(h, /activeSentenceTts\?\.\s*abort/);
    assert.doesNotMatch(h, /\bsentenceTts\b/);
  }
  assert.match(friday, /function removeAllTypingBubbles\(\)/);
  assert.match(friday, /if \(!rawMessage && !attached\.length\) return;/);
  assert.match(friday, /history\.push\(\{ role: 'assistant', text: statusLabel, time: errTime \}\);/);
  assert.match(friday, /updated\.push\(\{ role: 'assistant', text: errText, time: errTime \}\);/);
  assert.match(friday, /let callTextResponseTimer = null;/);
  assert.match(friday, /live_text_timeout/);
  // No AbortError timeout stacking in fetchJsonWithTimeout
  assert.doesNotMatch(friday, /status >= 500 \|\| err\?\.name === 'AbortError'/);
});

test("Reliability 4: Zero-cost protections eliminate background embed/transcribe/KV-put/collection-read waste", () => {
  const friday = read("friday-client.js");
  const fb = read("firebase-client.js");
  const worker = read("worker/index.js");

  // No automatic per-turn embedding calls or background wake audio clip uploads
  assert.doesNotMatch(friday, /warmEmbeddingsInBackground\(token\)/);
  assert.match(friday, /Zero-cost free-tier protection/);
  assert.doesNotMatch(friday, /startAudioClipWakeListener[\s\S]{0,2000}MediaRecorder\.isTypeSupported/);

  // Firestore <750KB extras doc cap and realtime auto-sync optimization
  assert.match(fb, /EXTRAS_BYTE_LIMIT = 750000/);
  assert.match(fb, /liveCloudSnapshots\.size === COLLECTIONS\.length/);
  assert.match(fb, /if \(!runCollections\)/);

  // Worker KV rate-limit checkpointing avoids per-message KV puts
  assert.match(worker, /if \(next % 20 === 0\)/);
});

test("Reliability 5: Cloudflare Worker handles health, status, owner lock, SSE stream, and enriched payload with 0 per-turn KV writes", async () => {
  const worker = await import("../worker/index.js");
  const kvStore = new Map();
  let kvGets = 0;
  let kvPuts = 0;

  const fakeHeader = Buffer.from(JSON.stringify({ alg: "RS256" })).toString("base64url");
  const fakePayload = Buffer.from(JSON.stringify({
    aud: "gen-lang-client-0458754000",
    iss: "https://securetoken.google.com/gen-lang-client-0458754000",
    sub: "uid_test_1",
  })).toString("base64url");
  const fakeJwt = `${fakeHeader}.${fakePayload}.sig`;

  const env = {
    ALLOWED_ORIGIN: "https://hxnx444.github.io",
    GEMINI_API_KEY: "test-gemini-key",
    FIREBASE_WEB_API_KEY: "test-fb-key",
    FRIDAY_OWNER_EMAIL: "owner@example.com",
    RATE_LIMIT: {
      async get(k) { kvGets++; return kvStore.get(k) || null; },
      async put(k, v) { kvPuts++; kvStore.set(k, v); },
    },
  };

  const origFetch = globalThis.fetch;
  let lastGeminiBody = null;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("identitytoolkit.googleapis.com")) {
      return new Response(JSON.stringify({ users: [{ localId: "uid_test_1", email: "owner@example.com", emailVerified: true }] }), { status: 200 });
    }
    if (u.includes(":streamGenerateContent")) {
      lastGeminiBody = JSON.parse(opts.body);
      const sse =
        `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "Hello " }] } }] })}\n\n` +
        `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "darling." }] } }] })}\n\n`;
      return new Response(sse, { status: 200, headers: { "Content-Type": "text/event-stream" } });
    }
    if (u.includes(":generateContent")) {
      lastGeminiBody = JSON.parse(opts.body);
      return new Response(JSON.stringify({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                reply: "Checked and grounded.",
                actions: [],
                followUps: ["Check status"],
                memoryUpdates: [],
              }),
            }],
          },
        }],
      }), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${u}`);
  };

  try {
    // 1. Health & Status probes
    const healthRes = await worker.default.fetch(new Request("https://worker.example/api/health", {
      headers: { Origin: "https://hxnx444.github.io" },
    }), env);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.workerMode, true);

    const statusRes = await worker.default.fetch(new Request("https://worker.example/api/friday/status", {
      headers: { Origin: "https://hxnx444.github.io" },
    }), env);
    assert.equal(statusRes.status, 200);
    const st = await statusRes.json();
    assert.equal(st.configured, true);
    assert.equal(st.streamingReady, true);
    assert.equal(st.liveVoiceReady, false);
    assert.equal(st.ttsProvider, "gemini");
    assert.equal(st.ttsReady, true);
    assert.equal(st.connectorsReady, true);

    // 2. Origin rejection
    const badOriginRes = await worker.default.fetch(new Request("https://worker.example/api/friday/status", {
      headers: { Origin: "https://evil.example" },
    }), env);
    assert.equal(badOriginRes.status, 403);
    const badOriginJson = await badOriginRes.json();
    assert.equal(badOriginJson.reason, "origin_not_allowed");

    // 3. POST /api/friday with enriched self-awareness payload & 0 KV puts
    const chatRes = await worker.default.fetch(new Request("https://worker.example/api/friday", {
      method: "POST",
      headers: {
        Origin: "https://hxnx444.github.io",
        Authorization: `Bearer ${fakeJwt}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: "How is my week looking?",
        today: "2026-12-25",
        decisionMode: "coach",
        selfModel: "Self-model (monitoring, not consciousness) — err=1(malformed_response/502)",
        memory: ["Prefers concise answers"],
        mindState: { workingHypothesis: "Finals crunch" },
        planner: { tasks: [] },
        history: [{ role: "user", text: "Hi" }],
      }),
    }), env);
    assert.equal(chatRes.status, 200);
    const chatJson = await chatRes.json();
    assert.equal(chatJson.reply, "Checked and grounded.");
    assert.equal(kvGets, 1);
    assert.equal(kvPuts, 0);
    const sentPrompt = lastGeminiBody?.contents?.[0]?.parts?.[0]?.text || "";
    assert.match(sentPrompt, /Operational self-model/);
    assert.match(sentPrompt, /malformed_response/);
    assert.match(sentPrompt, /Finals crunch/);

    // 4. POST /api/friday/stream SSE streaming works cleanly within Free tier
    const streamRes = await worker.default.fetch(new Request("https://worker.example/api/friday/stream", {
      method: "POST",
      headers: {
        Origin: "https://hxnx444.github.io",
        Authorization: `Bearer ${fakeJwt}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: "Tell me something honest",
        today: "2026-12-25",
      }),
    }), env);
    assert.equal(streamRes.status, 200);
    assert.match(streamRes.headers.get("Content-Type") || "", /text\/event-stream/);
    const sseText = await streamRes.text();
    assert.match(sseText, /"text":"Hello "/);
    assert.match(sseText, /event: result/);
    assert.match(sseText, /"reply":"Hello darling\."/);
    assert.equal(kvPuts, 0);
  } finally {
    globalThis.fetch = origFetch;
  }
});
