import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

function read(relPath) {
  return fs.readFileSync(new URL(`../${relPath}`, import.meta.url), "utf8");
}

test("Phase 5.1: Natural greetings respond with composed British warmth and ZERO unsolicited statistics", async () => {
  const persona = (await import("../friday-persona.js")).default || (await import("../friday-persona.js"));
  const clientSrc = read("friday-client.js");

  // Verify persona core directives enforce natural greetings and zero unsolicited stats
  assert.match(persona.FRIDAY_PERSONA_CORE, /NATURAL GREETINGS & ZERO-UNSOLICITED-STATS DISCIPLINE/);
  assert.match(persona.FRIDAY_PERSONA_CORE, /CONVERSATIONAL INTENT & CONTEXT/);
  assert.match(persona.FRIDAY_PERSONA_CORE, /HONEST ACTION COMPLETION & APPROVAL GATING/);
  assert.match(persona.FRIDAY_PERSONA_CORE, /DIAGNOSTIC HONESTY & ZERO-UNSOLICITED-DIAGNOSTICS/);

  // Set up mock DOM and DIARY75 runtime environment with active tasks, assessments, and stats
  const mockTasks = [
    { id: "t1", title: "Review CS201 algorithms", date: "2026-12-25", done: false, priority: "High" },
    { id: "t2", title: "Submit lab report", date: "2026-12-25", done: false, priority: "Normal" },
  ];
  const mockAssessments = [
    { id: "a1", title: "CS201 Midterm", date: "2026-12-28", done: false, weight: "30" },
  ];

  const ctx = {
    window: {},
    document: { getElementById: () => null },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    navigator: { onLine: true, language: "en-GB" },
    localToday: () => "2026-12-25",
    readDecisionMode: () => "balanced",
    selfModelApi: () => null,
    evaluateSelfModelNow: () => null,
    $f: () => null,
    computeFridayAnalytics: () => ({ overdueCount: 0 }),
    logTelemetryEvent: () => {},
  };
  ctx.window.DIARY75 = {
    getData: () => ({
      tasks: mockTasks,
      assessments: mockAssessments,
      events: [],
      journal: [],
      goals: [],
      workouts: [],
      resources: [],
    }),
  };
  ctx.window.DIARY75Core = {
    addLocalDays: (d, n) => {
      const dt = new Date(d);
      dt.setDate(dt.getDate() + n);
      return dt.toISOString().slice(0, 10);
    },
    startOfLocalWeek: (d) => d,
  };

  const fnSlice = clientSrc.slice(
    clientSrc.indexOf("function localFridayReply("),
    clientSrc.indexOf("function normalizeVadSensitivity(")
  );
  vm.runInNewContext(`${fnSlice}\nthis.localFridayReply = localFridayReply;`, ctx);

  // 1. Casual greetings MUST NOT dump task counts, assessments, or stats
  const greetings = ["Good morning", "Hey Friday", "hello", "hi there", "heyy", "how are you?", "how are things"];
  for (const greeting of greetings) {
    const res = ctx.localFridayReply(greeting, []);
    assert.ok(res && typeof res.reply === "string", `Expected reply for "${greeting}"`);
    assert.equal(res.actions.length, 0, "Greetings must never create planner actions");
    // Assert absence of unsolicited stats
    assert.doesNotMatch(res.reply, /\b\d+\s+open task/i, `Greeting "${greeting}" should not announce task counts`);
    assert.doesNotMatch(res.reply, /CS201 Midterm/i, `Greeting "${greeting}" should not announce assessment deadlines`);
    assert.doesNotMatch(res.reply, /\b\d+%\s+wt\b/i, `Greeting "${greeting}" should not announce grade weights`);
    assert.doesNotMatch(res.reply, /prayer/i, `Greeting "${greeting}" should not announce prayer countdowns unprompted`);
    // Assert presence of composed, warm British persona
    assert.match(res.reply, /(Good to see you|Ready whenever you are|All systems|Good to hear from you|operational)/i);
  }

  // 2. Explicit agenda inquiries SHOULD provide the agenda
  const agendaReq = ctx.localFridayReply("What should I focus on today?", []);
  assert.ok(agendaReq && agendaReq.reply);
  assert.match(agendaReq.reply, /Review CS201 algorithms|focus/i, "Explicit focus query should return agenda items");
});

test("Phase 5.2: Contextual follow-ups distinguish diagnostic follow-ups from normal conversation", async () => {
  const sm = (await import("../friday-self-model.js")).default || (await import("../friday-self-model.js"));

  // Short follow-ups after an error context route to diagnostics
  const errorHistory = [
    { role: "user", text: "u keep having hiccups and making errors" },
    { role: "assistant", text: "I'll get this sorted so you can actually rely on me." },
  ];
  assert.equal(sm.matchDiagnosticCommand("so?", errorHistory), "what_needs_fixing");
  assert.equal(sm.matchDiagnosticCommand("plz do", errorHistory), "what_needs_fixing");
  assert.equal(sm.matchDiagnosticCommand("why?", errorHistory), "what_needs_fixing");
  assert.equal(sm.matchDiagnosticCommand("status?", errorHistory), "what_needs_fixing");

  // Same short follow-ups in normal non-error conversation DO NOT route to diagnostics
  const casualHistory = [
    { role: "user", text: "I finished my coffee and started reading chapter 3" },
    { role: "assistant", text: "Sounds like a solid start to the morning." },
  ];
  assert.equal(sm.matchDiagnosticCommand("so?", casualHistory), null, "Casual 'so?' should not trigger diagnostics");
  assert.equal(sm.matchDiagnosticCommand("and?", casualHistory), null, "Casual 'and?' should not trigger diagnostics");
  assert.equal(sm.matchDiagnosticCommand("well?", casualHistory), null, "Casual 'well?' should not trigger diagnostics");

  // Casual messages without diagnostic keywords never route to diagnostics
  assert.equal(sm.matchDiagnosticCommand("good morning", []), null);
  assert.equal(sm.matchDiagnosticCommand("how are you doing today?", []), null);
  assert.equal(sm.matchDiagnosticCommand("I'm feeling a bit tired", []), null);
  assert.equal(sm.matchDiagnosticCommand("can you help me revise binary trees?", []), null);
});

test("Phase 5.3: Accurate operational claims and distinction between unavailable features and failures", async () => {
  const sm = (await import("../friday-self-model.js")).default || (await import("../friday-self-model.js"));
  const workerSrc = read("worker/index.js");

  // Worker mode exposes clean status distinguishing unconfigured from failed
  assert.match(workerSrc, /ttsProvider:\s*ttsReady\s*\?\s*'gemini'\s*:\s*'browser'/);
  assert.match(workerSrc, /liveVoiceReady:\s*false/);
  assert.match(workerSrc, /workerMode:\s*true/);

  // Evaluate self-model capabilities in Worker mode
  const probeData = {
    configured: true,
    workerMode: true,
    backendConfigured: true,
    backendMode: "worker",
    streamingReady: true,
    liveVoiceReady: false,
    ttsProvider: "browser",
    ttsReady: false,
    elevenLabsConfigured: false,
    embeddingsReady: false,
    transcribeReady: false,
    searchReady: false,
    connectorsReady: false,
    analyzeFileReady: false,
  };
  const caps = sm.evaluateCapabilities({
    serverStatus: probeData,
    backendChecked: true,
    backendOk: true,
    online: true,
    syncState: { signedIn: true },
  });
  const liveCap = caps.find(c => c.id === "live_voice");
  assert.ok(liveCap);
  assert.equal(liveCap.status, "NOT CONFIGURED", "Cloudflare Worker mode live voice must be NOT CONFIGURED, not UNAVAILABLE or FAILED");

  const ttsCap = caps.find(c => c.id === "tts");
  assert.ok(ttsCap);
  assert.equal(ttsCap.status, "HEALTHY", "Browser speech synthesis on Worker backend must be HEALTHY");

  // Identity profile does not claim consciousness or physical feelings
  assert.match(sm.IDENTITY_PROFILE.scientificNote, /functional self-monitoring/i);
  assert.match(sm.IDENTITY_PROFILE.scientificNote, /do not have genuine consciousness/i);
  assert.equal(sm.IDENTITY_PROFILE.personaVersion, "2.0");
});

test("Phase 5.4: Evidence-backed self-diagnostics enforce 6-part structure and zero unsolicited interruption", async () => {
  const sm = (await import("../friday-self-model.js")).default || (await import("../friday-self-model.js"));

  // Diagnostic reply for what needs fixing includes 6 parts and evidence gaps
  const emptyModel = {
    operationalState: {
      capabilities: [
        { id: "backend", label: "FRIDAY Backend", status: "HEALTHY", detail: "Worker active" },
        { id: "sync", label: "Firestore Sync", status: "HEALTHY", detail: "Synced" },
      ],
      metrics: {
        totalEvents: 0,
        apiErrors: 0,
        recentErrors: [],
      },
    },
  };
  const diagText = sm.formatDiagnosticReply("what_needs_fixing", emptyModel, [], [], [], []);
  assert.match(diagText, /Evidence gaps/i);
  assert.match(diagText, /### 1\. What happened/i);
  assert.match(diagText, /### 2\. Evidence/i);
  assert.match(diagText, /### 3\. Likely cause/i);
  assert.match(diagText, /### 4\. What needs fixing/i);
  assert.match(diagText, /### 5\. What FRIDAY can do/i);
  assert.match(diagText, /### 6\. What requires human approval/i);

  // Normal conversation turns never produce diagnostic text
  assert.equal(sm.matchDiagnosticCommand("Let's add a workout for tomorrow at 7am", []), null);
  assert.equal(sm.matchDiagnosticCommand("Can you explain how Dijkstra's algorithm works?", []), null);
});

test("Phase 5.5: Honest action completion reporting, approval gating, and live verification", async () => {
  const actions = (await import("../friday-actions.js")).default || (await import("../friday-actions.js"));
  const clientSrc = read("friday-client.js");

  // Validate action categories: consequential items require approval
  const taskCreate = { op: "create", collection: "tasks", title: "Complete CS assignment", date: "2026-12-26" };
  const taskValidated = actions.validatePlannerAction(taskCreate);
  assert.equal(taskValidated.title, "Complete CS assignment");

  // Verify client distinguishes auto-log actions from approval-gated actions
  const isTinyAutoLogMatch = clientSrc.match(/const isTinyAutoLogAction = a => \{[\s\S]*?return false;\s*\};/);
  assert.ok(isTinyAutoLogMatch, "Client must define isTinyAutoLogAction filter");
  const fnCode = isTinyAutoLogMatch[0];
  const evalAutoLog = new Function("a", `${fnCode}; return isTinyAutoLogAction(a);`);

  assert.equal(evalAutoLog({ op: "create", collection: "habits" }), true, "Habit create is auto-log");
  assert.equal(evalAutoLog({ op: "complete", collection: "habits" }), true, "Habit complete is auto-log");
  assert.equal(evalAutoLog({ op: "update", collection: "wellness" }), true, "Wellness update is auto-log");
  assert.equal(evalAutoLog({ op: "create", collection: "focus" }), true, "Focus sprint is auto-log");
  assert.equal(evalAutoLog({ op: "create", collection: "alarms" }), true, "Alarm create is auto-log");

  assert.equal(evalAutoLog({ op: "create", collection: "tasks" }), false, "Task creation requires approval");
  assert.equal(evalAutoLog({ op: "delete", collection: "tasks" }), false, "Task deletion requires approval");
  assert.equal(evalAutoLog({ op: "delete", collection: "habits" }), false, "Habit deletion requires approval");
  assert.equal(evalAutoLog({ op: "create", collection: "events" }), false, "Event creation requires approval");
  assert.equal(evalAutoLog({ op: "create", collection: "assessments" }), false, "Assessment creation requires approval");
  assert.equal(evalAutoLog({ op: "create", collection: "goals" }), false, "Goal creation requires approval");

  // Verify verification logic confirms applied changes against live data
  assert.match(clientSrc, /const verifiedPlanner = result\.changes\.filter/);
  assert.match(clientSrc, /Done and verified/);
});

test("Phase 5.6: Memory and development history continuity", async () => {
  const mem = (await import("../friday-memory.js")).default || (await import("../friday-memory.js"));
  const sm = (await import("../friday-self-model.js")).default || (await import("../friday-self-model.js"));

  // 5-layer memory intact
  assert.deepEqual(mem.MEMORY_LAYERS, ["PERSONAL", "LONG_TERM", "WORKING", "EPISODIC", "DOMAIN"]);

  // Development history contains all baseline upgrades plus Phase 5
  const devHist = sm.DEVELOPMENT_HISTORY;
  assert.ok(Array.isArray(devHist));
  assert.ok(devHist.some(h => h.id === "dev_memory_5layer"));
  assert.ok(devHist.some(h => h.id === "dev_live_voice"));
  assert.ok(devHist.some(h => h.id === "dev_self_awareness_v1"));
  assert.ok(devHist.some(h => h.id === "dev_phase5_conversational_intelligence"));

  const phase5 = devHist.find(h => h.id === "dev_phase5_conversational_intelligence");
  assert.equal(phase5.status, "completed");
  assert.match(phase5.title, /Phase 5/i);
});

test("Phase 5.7: Browser voice architecture enhancements and British voice selection", () => {
  const clientSrc = read("friday-client.js");

  // Female voice regex pattern includes expanded British female names
  assert.match(clientSrc, /femalePattern = \/\\b\([^)]*libby[^)]*sonia[^)]*hazel[^)]*susan[^)]*stephanie[^)]*charlotte/i);

  // Speech recognition defaults to en-GB with ar-EG regional support
  assert.match(clientSrc, /rec\.lang = navLang && navLang\.startsWith\('ar'\) \? 'ar-EG' : \(navLang && \/\^en\/i\.test\(navLang\) \? navLang : 'en-GB'\);/);

  // Instant barge-in and audio fade out
  assert.match(clientSrc, /triggerInstantBargeIn/);
  assert.match(clientSrc, /stopFridayVoice\(\{ fadeMs \}\)/);
});

test("Phase 5.8: Greeting resilience, 5 consecutive greetings, emotional check-ins, and casual chat without scolding", async () => {
  const clientSrc = read("friday-client.js");
  const ctx = {
    window: {},
    document: { getElementById: () => null },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    navigator: { onLine: true, language: "en-GB" },
    localToday: () => "2026-12-25",
    readDecisionMode: () => "balanced",
    selfModelApi: () => null,
    evaluateSelfModelNow: () => null,
    $f: () => null,
    computeFridayAnalytics: () => ({ overdueCount: 0 }),
    logTelemetryEvent: () => {},
  };
  ctx.window.DIARY75 = {
    getData: () => ({
      tasks: [{ id: "t1", title: "Overdue task", date: "2026-12-20", done: false }],
      assessments: [{ id: "a1", title: "Final exam", date: "2026-12-30", done: false }],
      events: [], journal: [], goals: [], workouts: [], resources: [],
    }),
  };
  ctx.window.DIARY75Core = {
    addLocalDays: (d, n) => d,
    startOfLocalWeek: (d) => d,
  };

  const fnSlice = clientSrc.slice(
    clientSrc.indexOf("function localFridayReply("),
    clientSrc.indexOf("function normalizeVadSensitivity(")
  );
  vm.runInNewContext(`${fnSlice}\nthis.localFridayReply = localFridayReply;`, ctx);

  // 1. Five consecutive greetings must remain warm, natural, and never scold or count repetition
  for (let i = 0; i < 5; i++) {
    const res = ctx.localFridayReply("hello", []);
    assert.ok(res && typeof res.reply === "string");
    assert.doesNotMatch(res.reply, /repetitive|count|binary|character|water|workout|task|exam|scold|guilt|times you can say/i);
    assert.match(res.reply, /(Good to see you|Ready whenever you are|All systems|Good to hear from you)/i);
  }

  // 2. "Are you there?" and "How are you?"
  const resReady = ctx.localFridayReply("Are you there?", []);
  assert.ok(resReady && resReady.reply);
  assert.doesNotMatch(resReady.reply, /lack of water|workouts|overdue/i);

  const resHow = ctx.localFridayReply("How are you?", []);
  assert.ok(resHow && resHow.reply);
  assert.match(resHow.reply, /running smoothly|fine order|doing well/i);

  // 3. Casual chat & emotional sharing (feeling sad / tired)
  const resSad = ctx.localFridayReply("I'm feeling really down and exhausted today", []);
  assert.ok(resSad && resSad.reply);
  assert.doesNotMatch(resSad.reply, /You've got \d+ tasks today/i, "Venting must not dump task statistics");
});
