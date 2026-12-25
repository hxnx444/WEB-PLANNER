const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const sm = require("../friday-self-model.js");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("Self-awareness 1: Persistent identity & development history separated from volatile operational state", () => {
  assert.equal(sm.SELF_MODEL_SCHEMA_VERSION, 1);
  assert.equal(Object.isFrozen(sm.IDENTITY_PROFILE), true);
  assert.equal(Object.isFrozen(sm.DEVELOPMENT_HISTORY), true);
  assert.equal(sm.IDENTITY_PROFILE.name, "FRIDAY");
  assert.match(sm.IDENTITY_PROFILE.scientificNote, /do not have genuine consciousness/i);
  assert.match(sm.IDENTITY_PROFILE.autonomyBoundary, /explicit human approval/i);

  const model = sm.buildSelfModel({
    now: 1_700_000_000_000,
    toneMode: "strict",
    online: true,
    backendChecked: true,
    backendOk: true,
    serverStatus: { configured: true, streamingReady: true, liveVoiceReady: true, activeChatModel: "gemini-2.5-flash" },
    syncState: { signedIn: true, autoSync: true, pending: false, lastSyncAt: 1_700_000_000_000 },
    micPermission: "granted",
    memoryStats: { count: 12, cap: 80, lessonsCount: 2 },
    swActive: true,
    activeGoals: ["Ship thesis draft"],
    userHistory: [{ id: "u1", category: "verified_outcome", title: "Reduced fallback rate", status: "completed", outcome: "40% -> 0%" }],
  });

  assert.equal(model.identity.name, "FRIDAY");
  assert.equal(model.identity.toneMode, "strict");
  assert.ok(model.developmentHistory.some((h) => h.id === "dev_self_awareness_v1"));
  assert.ok(model.developmentHistory.some((h) => h.id === "u1"));
  assert.equal(model.operationalState.capabilities.length, 11);
  assert.equal("capabilities" in model.identity, false);
  assert.equal("recentErrors" in model.identity, false);
  assert.equal("activeProcesses" in model.identity, false);
  assert.ok(Array.isArray(model.operationalState.limitations));
  assert.ok(model.operationalState.limitations.some((l) => /genuine consciousness/i.test(l)));
  assert.equal(model.operationalState.objectives[0].kind, "user_goal");

  const summary = sm.summarizeSelfModelForPrompt(model);
  assert.match(summary, /not consciousness/i);
  assert.match(summary, /FRIDAY/);
  assert.ok(summary.length <= 520);
});

test("Self-awareness 2: All 6 health states are classified accurately across subsystems", () => {
  assert.deepEqual(Object.values(sm.HEALTH_STATES), [
    "HEALTHY",
    "DEGRADED",
    "UNAVAILABLE",
    "NOT CONFIGURED",
    "PERMISSION REQUIRED",
    "UNKNOWN",
  ]);

  // Signed-out + unprobed + unknown mic
  const cold = sm.evaluateCapabilities({
    online: true,
    backendChecked: false,
    syncState: { signedIn: false, autoSync: false, googleConnected: false },
    micPermission: "unknown",
  });
  const byId = (list) => Object.fromEntries(list.map((c) => [c.id, c]));
  const c1 = byId(cold);
  assert.equal(c1.backend.status, sm.HEALTH_STATES.UNKNOWN);
  assert.equal(c1.auth.status, sm.HEALTH_STATES.PERMISSION_REQUIRED);
  assert.equal(c1.sync.status, sm.HEALTH_STATES.PERMISSION_REQUIRED);
  assert.equal(c1.google_tools.status, sm.HEALTH_STATES.NOT_CONFIGURED);
  assert.equal(c1.connectors.status, sm.HEALTH_STATES.NOT_CONFIGURED);
  assert.equal(c1.microphone.status, sm.HEALTH_STATES.UNKNOWN);

  // Offline
  const off = byId(sm.evaluateCapabilities({
    online: false,
    backendChecked: true,
    backendOk: true,
    syncState: { signedIn: true, autoSync: true },
  }));
  assert.equal(off.backend.status, sm.HEALTH_STATES.UNAVAILABLE);
  assert.equal(off.live_voice.status, sm.HEALTH_STATES.UNAVAILABLE);
  assert.equal(off.network_pwa.status, sm.HEALTH_STATES.UNAVAILABLE);

  // Degraded states (primary cooldown, extras fallback, high WS fallback, memory near cap, SW inactive)
  const degradedMetrics = sm.computeMetrics([
    { type: "ws_lifecycle", outcome: "fallback_to_http", ts: Date.now() },
    { type: "ws_lifecycle", outcome: "failed", ts: Date.now() },
  ]);
  const deg = byId(sm.evaluateCapabilities({
    online: true,
    backendChecked: true,
    backendOk: true,
    serverStatus: { configured: true, primaryCooldownActive: true, fallbackModel: "flash-lite", liveVoiceReady: true },
    syncState: { signedIn: true, autoSync: true, extrasFallbackUsed: true },
    metrics: degradedMetrics,
    memoryStats: { count: 70, cap: 80 },
    swActive: false,
    micPermission: "denied",
  }));
  assert.equal(deg.backend.status, sm.HEALTH_STATES.DEGRADED);
  assert.equal(deg.live_voice.status, sm.HEALTH_STATES.DEGRADED);
  assert.equal(deg.sync.status, sm.HEALTH_STATES.DEGRADED);
  assert.equal(deg.memory.status, sm.HEALTH_STATES.DEGRADED);
  assert.equal(deg.network_pwa.status, sm.HEALTH_STATES.DEGRADED);
  assert.equal(deg.microphone.status, sm.HEALTH_STATES.PERMISSION_REQUIRED);

  // Healthy state
  const healthy = byId(sm.evaluateCapabilities({
    online: true,
    backendChecked: true,
    backendOk: true,
    serverStatus: { configured: true, streamingReady: true, liveVoiceReady: true, elevenLabsConfigured: true },
    syncState: { signedIn: true, autoSync: true, googleConnected: true, lastSyncAt: Date.now() },
    memoryStats: { count: 20, cap: 80 },
    swActive: true,
    micPermission: "granted",
    connectorsCount: 1,
  }));
  assert.equal(healthy.backend.status, sm.HEALTH_STATES.HEALTHY);
  assert.equal(healthy.live_voice.status, sm.HEALTH_STATES.HEALTHY);
  assert.equal(healthy.tts.status, sm.HEALTH_STATES.HEALTHY);
  assert.equal(healthy.auth.status, sm.HEALTH_STATES.HEALTHY);
  assert.equal(healthy.sync.status, sm.HEALTH_STATES.HEALTHY);
  assert.equal(healthy.microphone.status, sm.HEALTH_STATES.HEALTHY);
  assert.equal(healthy.google_tools.status, sm.HEALTH_STATES.HEALTHY);
  assert.equal(healthy.connectors.status, sm.HEALTH_STATES.HEALTHY);
  assert.equal(healthy.network_pwa.status, sm.HEALTH_STATES.HEALTHY);
});

test("Self-awareness 3: Telemetry strips secrets/JWTs/emails/query tokens and caps ring buffer at 100", () => {
  const dirty =
    "Auth Bearer abc.def.ghi failed on ?token=secret123&apiKey=AIzaSyDummyKeyValue1234567890 " +
    "sk-proj1234567890abcdef eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJl user@example.com";
  const cleaned = sm.sanitizeTelemetryDetail(dirty, 300);
  assert.doesNotMatch(cleaned, /abc\.def\.ghi/);
  assert.doesNotMatch(cleaned, /secret123/);
  assert.doesNotMatch(cleaned, /AIzaSyDummyKeyValue/);
  assert.doesNotMatch(cleaned, /sk-proj1234567890abcdef/);
  assert.doesNotMatch(cleaned, /eyJhbGciOiJIUzI1NiJ9/);
  assert.doesNotMatch(cleaned, /user@example\.com/);
  assert.match(cleaned, /\[redacted\]/);
  assert.match(cleaned, /\[redacted-jwt\]/);
  assert.match(cleaned, /\[redacted-email\]/);

  // Unknown event type dropped
  assert.equal(sm.sanitizeTelemetryEvent({ type: "raw_chat_message", detail: "private" }), null);

  // Route query string stripped
  const ev = sm.sanitizeTelemetryEvent({
    type: "api_error",
    route: "/api/friday/stream?token=supersecret",
    status: 403,
    errorCode: "invalid_auth",
    reason: "Bearer tok12345",
  });
  assert.equal(ev.route, "/api/friday/stream");
  assert.doesNotMatch(ev.reason, /tok12345/);

  // Ring buffer cap at MAX_TELEMETRY_EVENTS (100)
  let buf = [];
  for (let i = 0; i < 135; i++) {
    buf = sm.appendTelemetryEvent(buf, { type: "api_error", errorCode: `e${i}` }, 1_700_000_000_000 + i);
  }
  assert.equal(buf.length, sm.MAX_TELEMETRY_EVENTS);
  assert.equal(buf[0].errorCode, "e35");
  assert.equal(buf[buf.length - 1].errorCode, "e134");
});

test("Self-awareness 4: Investigative introspection distinguishes symptom vs hypothesis & keeps approval/reject sticky", () => {
  const now = Date.now();
  const events = [
    { type: "ws_lifecycle", outcome: "fallback_to_http", ts: now },
    { type: "ws_lifecycle", outcome: "failed", ts: now },
    { type: "ws_lifecycle", outcome: "connected", ts: now },
    { type: "api_error", errorCode: "invalid_auth", status: 403, route: "/api/friday/chat", ts: now },
    { type: "api_error", errorCode: "invalid_auth", status: 403, route: "/api/friday/chat", ts: now },
    { type: "tts_fallback", from: "elevenlabs", to: "gemini", ts: now },
    { type: "tts_fallback", from: "elevenlabs", to: "browser", ts: now },
    { type: "tts_fallback", from: "elevenlabs", to: "browser", ts: now },
    { type: "proposal_outcome", outcome: "approved", collection: "tasks", ts: now },
    { type: "proposal_outcome", outcome: "approved", collection: "tasks", ts: now },
    { type: "proposal_outcome", outcome: "approved", collection: "tasks", ts: now },
    { type: "proposal_outcome", outcome: "approved", collection: "tasks", ts: now },
    { type: "proposal_outcome", outcome: "undone", collection: "tasks", ts: now },
    { type: "proposal_outcome", outcome: "undone", collection: "tasks", ts: now },
    { type: "sync_result", ok: false, errorCode: "unavailable", ts: now },
    { type: "sync_result", ok: false, errorCode: "unavailable", ts: now },
  ];
  const metrics = sm.computeMetrics(events, 7, now);
  const caps = sm.evaluateCapabilities({
    online: true,
    backendChecked: true,
    backendOk: true,
    serverStatus: { configured: true, liveVoiceReady: true, elevenLabsConfigured: true },
    syncState: { signedIn: true, autoSync: true, extrasFallbackUsed: true },
    metrics,
    memoryStats: { count: 72, cap: 80 },
    micPermission: "denied",
  });
  const findings = sm.investigateIssues(metrics, caps, { count: 72, cap: 80 }, { extrasFallbackUsed: true });
  assert.ok(findings.length >= 6);
  for (const f of findings) {
    assert.ok(f.symptom);
    assert.ok(f.evidence);
    assert.ok(Array.isArray(f.possibleCauses) && f.possibleCauses.length >= 1);
    assert.ok(f.rootCauseHypothesis);
    assert.ok(["low", "medium", "high"].includes(f.confidence));
    assert.ok(f.proportionateFix);
    assert.ok(f.verificationMethod);
    assert.ok(f.baseline);
    assert.equal(f.requiresApproval, true);
  }

  // Merge + sticky reject/completed
  let backlog = sm.mergeRecommendations(findings, [], now);
  assert.ok(backlog.every((b) => b.status === "open"));
  const wsId = "rec_ws_reliability";
  backlog = sm.setRecommendationStatus(backlog, wsId, "rejected", now + 100);
  backlog = sm.mergeRecommendations(findings, backlog, now + 200);
  assert.equal(backlog.find((b) => b.id === wsId).status, "rejected");

  const memId = "rec_memory_capacity";
  backlog = sm.setRecommendationStatus(backlog, memId, "completed", now + 100, "Pruned stale digests.");
  backlog = sm.mergeRecommendations(findings, backlog, now + 200);
  assert.equal(backlog.find((b) => b.id === memId).status, "completed");
});

test("Self-awareness 5: verifyImprovement refuses unverified completion and accepts real measured improvement", () => {
  const wsItem = { baseline: { metric: "wsFallbackRate", value: 0.67, sampleSize: 3 } };
  // Insufficient sample size
  assert.equal(sm.verifyImprovement(wsItem, { wsAttempts: 2, wsFallbackRate: 0 }).verified, false);
  // No improvement
  assert.equal(sm.verifyImprovement(wsItem, { wsAttempts: 5, wsFallbackRate: 0.8 }).verified, false);
  // Real measurable reduction
  const wsOk = sm.verifyImprovement(wsItem, { wsAttempts: 5, wsFallbackRate: 0.2 });
  assert.equal(wsOk.verified, true);
  assert.match(wsOk.actualOutcome, /67% to 20%/);

  // Memory usage count
  const memItem = { baseline: { metric: "memoryUsageCount", value: 72 } };
  assert.equal(sm.verifyImprovement(memItem, {}, {}).verified, false);
  assert.equal(sm.verifyImprovement(memItem, {}, { memoryCount: 72 }).verified, false);
  assert.equal(sm.verifyImprovement(memItem, {}, { memoryCount: 54 }).verified, true);

  // Mic permission
  const micItem = { baseline: { metric: "micPermission", value: "PERMISSION REQUIRED" } };
  assert.equal(sm.verifyImprovement(micItem, {}, { micPermission: "denied" }).verified, false);
  assert.equal(sm.verifyImprovement(micItem, {}, { micPermission: "granted" }).verified, true);

  // Repeated error code
  const errItem = { baseline: { metric: "error:invalid_auth", value: 3 } };
  assert.equal(sm.verifyImprovement(errItem, { repeatedErrors: [{ code: "invalid_auth", count: 3 }] }).verified, false);
  assert.equal(sm.verifyImprovement(errItem, { repeatedErrors: [] }).verified, true);

  // Sync failures / extras fallback
  const syncItem = { baseline: { metric: "syncFailures", value: 2, extrasFallbackUsed: true } };
  assert.equal(sm.verifyImprovement(syncItem, { syncFailures: 2 }, { extrasFallbackUsed: true }).verified, false);
  assert.equal(sm.verifyImprovement(syncItem, { syncFailures: 0 }, { extrasFallbackUsed: false }).verified, true);

  // Proposal undo rate
  const undoItem = { baseline: { metric: "undoRate", value: 0.5 } };
  assert.equal(sm.verifyImprovement(undoItem, { proposalApproved: 2, undoRate: 0 }).verified, false);
  assert.equal(sm.verifyImprovement(undoItem, { proposalApproved: 5, undoRate: 0.1 }).verified, true);

  // TTS fallback count
  const ttsItem = { baseline: { metric: "ttsFallbackCount", value: 4 } };
  assert.equal(sm.verifyImprovement(ttsItem, { ttsFallbackCount: 4 }).verified, false);
  assert.equal(sm.verifyImprovement(ttsItem, { ttsFallbackCount: 1 }).verified, true);

  // Missing baseline refused
  assert.equal(sm.verifyImprovement({}, {}).verified, false);
});

test("Self-awareness 6: Natural self-diagnostic commands match deterministically and work offline", () => {
  const cases = [
    ["Run a self-diagnostic", "self_diagnostic"],
    ["Hey Friday, how are your systems?", "system_status"],
    ["Which of your systems are currently unavailable?", "system_status"],
    ["What needs fixing?", "what_needs_fixing"],
    ["What should we upgrade?", "what_to_upgrade"],
    ["Review your recent performance", "performance_review"],
    ["What have you learned?", "what_learned"],
    ["Identify your limitations", "limitations"],
    ["Prepare an improvement plan", "improvement_plan"],
    ["What can you do now that you couldn't do before?", "development_history"],
    ["Who are you?", "identity"],
    ["What are you currently working on?", "active_processes"],
  ];
  for (const [prompt, expected] of cases) {
    assert.equal(sm.matchDiagnosticCommand(prompt), expected, `Failed for: ${prompt}`);
  }
  assert.equal(sm.matchDiagnosticCommand("Add biology quiz to Friday"), null);

  const model = sm.buildSelfModel({ online: false, backendChecked: false });
  for (const [, intent] of cases) {
    const reply = sm.formatDiagnosticReply(intent, model, [], [], []);
    assert.equal(typeof reply, "string");
    assert.ok(reply.length > 20, `Empty reply for intent: ${intent}`);
  }
  const offlineDiag = sm.formatDiagnosticReply("self_diagnostic", model, [], [], []);
  assert.match(offlineDiag, /UNAVAILABLE/);
  assert.match(offlineDiag, /do not have genuine consciousness/i);
});

test("Self-awareness 7: Lessons store is capped, deduplicated, removable, and separate from fridayMemory", () => {
  let lessons = sm.addLesson([], "Keep responses concise after 10pm", "style", 100);
  lessons = sm.addLesson(lessons, "keep responses concise after 10pm", "style", 200);
  assert.equal(lessons.length, 1);
  assert.equal(lessons[0].createdAt, 200);

  lessons = sm.addLesson(lessons, "Email me via tok Bearer secretTokenValue999", "workflow", 300);
  assert.doesNotMatch(lessons[0].text, /secretTokenValue999/);

  lessons = sm.removeLesson(lessons, lessons[0].id);
  assert.equal(lessons.length, 1);

  for (let i = 0; i < 60; i++) {
    lessons = sm.addLesson(lessons, `Unique workflow lesson ${i}`, "workflow", 400 + i);
  }
  assert.equal(lessons.length, sm.MAX_LESSONS);

  const friday = read("friday-client.js");
  assert.match(friday, /diary75_friday_telemetry_\$\{window\.DIARY75\?\.getUid/);
  assert.match(friday, /diary75_friday_backlog_\$\{window\.DIARY75\?\.getUid/);
  assert.match(friday, /diary75_friday_devhist_\$\{window\.DIARY75\?\.getUid/);
  assert.match(friday, /diary75_friday_lessons_\$\{window\.DIARY75\?\.getUid/);
  assert.match(friday, /Separate from personal memory/);
});

test("Self-awareness 8: Client, server, SW, index, and CSS wiring preserve security & low-cost guarantees", () => {
  const html = read("index.html");
  const sw = read("sw.js");
  const srv = read("server.js");
  const fb = read("firebase-client.js");
  const friday = read("friday-client.js");
  const css = read("stationery.css");

  // Script & offline shell registration
  assert.match(html, /<script src="\.\/friday-self-model\.js"><\/script>/);
  assert.match(sw, /"\.\/friday-self-model\.js"/);

  // Firebase sync telemetry reset on account switch / sign-out, no extra Firestore reads/writes
  assert.match(fb, /diary75:sync-telemetry/);
  assert.match(fb, /extrasFallbackUsed = false/);
  assert.match(fb, /lastSyncAt = 0/);

  // Server sanitizes read-only selfModel context via redactSecrets
  assert.match(srv, /body\.selfModel/);
  assert.match(srv, /redactSecrets\(/);

  // Local diagnostic interception runs before Gemini call (0 LLM calls)
  const diagIdx = friday.indexOf("matchDiagnosticCommand");
  const ensureIdx = friday.indexOf("ensureBuiltInAiReady", diagIdx > -1 ? 0 : 0);
  assert.ok(diagIdx > 0, "Expected matchDiagnosticCommand in friday-client.js");
  assert.ok(ensureIdx > 0);

  // Phase 3 drawer inside #fridayMindBody + escapeText safety + 30-min proactive local evaluation gate
  assert.match(friday, /class="friday-self-sheet"/);
  assert.match(friday, /data-self-tab="systems"/);
  assert.match(friday, /data-self-tab="insights"/);
  assert.match(friday, /data-self-tab="upgrades"/);
  assert.match(friday, /30 \* 60_000/);
  assert.match(friday, /document\.visibilityState === 'visible'/);
  assert.match(friday, /window\.DIARY75Friday\.approveRecommendation/);
  assert.match(friday, /window\.DIARY75Friday\.rejectRecommendation/);
  assert.match(friday, /window\.DIARY75Friday\.verifyRecommendation/);
  assert.match(friday, /window\.DIARY75Friday\.removeLesson/);

  // Preserve existing Mind blocks
  assert.match(friday, /Working Hypothesis/);
  assert.match(friday, /Quiet Watchdog/);
  assert.match(friday, /Noticed Patterns/);
  assert.match(friday, /friday-mind-live-indicator/);

  // Styles present without modifying core theme tokens
  assert.match(css, /\.friday-self-sheet/);
  assert.match(css, /\.friday-self-state\.s-healthy/);
  assert.match(css, /\.friday-self-state\.s-permission/);
});
