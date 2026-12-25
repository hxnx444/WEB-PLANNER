const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const persona = require("../friday-persona.js");
const mem = require("../friday-memory.js");

const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("Overhaul 1: Single permanent British FRIDAY persona shared across backend, worker, and frontend", () => {
  const srv = read("server.js");
  const worker = read("worker/index.js");
  const friday = read("friday-client.js");
  const html = read("index.html");

  assert.equal(persona.name, "FRIDAY");
  assert.equal(persona.locale, "en-GB");
  assert.equal(persona.FRIDAY_TTS_VOICE, "Zephyr");
  assert.match(persona.FRIDAY_PERSONA_CORE, /British/i);
  assert.match(persona.FRIDAY_PERSONA_CORE, /Egyptian Arabic/);
  assert.match(persona.FRIDAY_PERSONA_CORE, /Franco-Arab/);
  assert.match(persona.FRIDAY_PERSONA_CORE, /BANNED CHATBOT CLICHÉS/);
  assert.match(persona.FRIDAY_PERSONA_CORE, /NO FAKE ERRORS/);

  assert.match(srv, /require\(['"]\.\/friday-persona\.js['"]\)/);
  assert.match(srv, /FRIDAY_PERSONA_CORE/);
  assert.match(worker, /British/i);
  assert.doesNotMatch(worker, /gemini-2\.5-flash/);
  assert.match(worker, /gemini-3\.5-flash-lite/);
  assert.match(friday, /DIARY75FridayPersona/);
  assert.match(html, /<script src="\.\/friday-persona\.js"><\/script>/);
  assert.match(html, /<script src="\.\/friday-memory\.js"><\/script>/);
});

test("Overhaul 2: 5-layer memory engine handles inference, dedupe, explicit override, cap, scoring, and thread summaries", () => {
  assert.deepEqual(mem.MEMORY_LAYERS, ["PERSONAL", "LONG_TERM", "WORKING", "EPISODIC", "DOMAIN"]);
  assert.equal(mem.inferLayer("My name is Hana and I live in Cairo"), "PERSONAL");
  assert.equal(mem.inferLayer("CS101 midterm exam is next Tuesday"), "DOMAIN");
  assert.equal(mem.inferLayer("Today I am drafting my essay outline"), "WORKING");
  assert.equal(mem.inferLayer("Last week we decided to drop two clubs"), "EPISODIC");
  assert.equal(mem.inferLayer("Enjoys minimalist stationery checklists"), "LONG_TERM");

  // Exact + paraphrase dedupe
  let res = mem.applyUpdates([], {}, [
    { op: "add", fact: "Prefers concise British voice replies", layer: "PERSONAL" },
    { op: "add", fact: "prefers concise british voice replies" },
    { op: "add", fact: "Prefers concise British voice replies!" },
  ], 1000);
  assert.equal(res.list.length, 1);

  // Explicit correction overrides conflicting memory
  res = mem.applyUpdates(res.list, res.meta, [
    { op: "add", fact: "Name is Hana", layer: "PERSONAL", explicit: false },
    { op: "update", fact: "Name is Hana Wael", oldFact: "Name is Hana", layer: "PERSONAL", explicit: true },
  ], 2000);
  assert.ok(res.list.some((x) => x === "Name is Hana Wael"));
  assert.ok(!res.list.some((x) => x === "Name is Hana"));

  // Cap enforced at 80 preserving PERSONAL facts
  const bulk = Array.from({ length: 95 }, (_, i) => ({
    op: "add",
    fact: `Generic archived note item number ${i} about misc routine detail`,
    layer: i === 0 ? "PERSONAL" : "EPISODIC",
    explicit: i === 0,
  }));
  const capped = mem.applyUpdates([], {}, bulk, 3000);
  assert.equal(capped.list.length, 80);
  assert.ok(capped.list.some((x) => x.includes("number 0")));

  // Relevance scoring prioritizes matching + PERSONAL facts
  const picked = mem.scoreAndSelectRelevant("database exam", [
    "Likes lavender highlighters",
    "Name is Hana",
    "Database Systems exam carries 40 percent weight",
  ], {}, 2);
  assert.equal(picked.length, 2);
  assert.match(picked[0].fact, /Database Systems/);

  // Thread summarization excludes active thread and builds summary
  const summaries = mem.summarizeThreads([
    { id: "active", title: "Current", updatedAt: 99, messages: [{ role: "user", text: "hi" }] },
    {
      id: "old1",
      title: "Study plan",
      updatedAt: 50,
      messages: [
        { role: "user", text: "Help me organise CS101 revision" },
        { role: "assistant", text: "Right, let's tackle lectures 1-4 tonight." },
      ],
    },
  ], "active", 4);
  assert.equal(summaries.length, 1);
  assert.equal(summaries[0].title, "Study plan");
  assert.match(summaries[0].summary, /CS101 revision/);
});

test("Overhaul 3: Error handling fixes audio_config 400 bug, removes undefined localFridayReply crash, and defines all 10 error codes", () => {
  const srv = read("server.js");
  const friday = read("friday-client.js");
  const envEx = read(".env.example");

  const expectedCodes = [
    "no_internet",
    "invalid_auth",
    "expired_token",
    "missing_key",
    "rate_limit",
    "model_unavailable",
    "malformed_response",
    "server_unavailable",
    "voice_failure",
    "mic_denied",
  ];
  assert.deepEqual(Object.values(persona.ERROR_CODES).sort(), expectedCodes.sort());

  // No invalid audio_config parameter sent to Gemini TTS speech_config
  assert.doesNotMatch(srv, /audio_config\s*:/);
  // No undefined localFridayReply reference left inside server.js
  assert.doesNotMatch(srv, /\blocalFridayReply\b/);
  // Fallback model wired safely (non-paid)
  assert.match(srv, /gemini-3\.5-flash-lite/);
  assert.match(srv, /classifyFridayError/);
  assert.match(srv, /synthesizeWithElevenLabs/);
  assert.match(srv, /X-Friday-TTS-Provider/);
  assert.match(srv, /X-Friday-TTS-Fallback/);
  assert.match(srv, /redactSecrets/);

  // Env vars documented with no real secrets
  for (const key of [
    "GEMINI_FALLBACK_MODEL",
    "ELEVENLABS_API_KEY",
    "ELEVENLABS_VOICE_ID",
    "ELEVENLABS_MODEL_ID",
    "ELEVENLABS_STABILITY",
    "ELEVENLABS_SIMILARITY_BOOST",
    "ELEVENLABS_STYLE",
    "ELEVENLABS_SPEAKER_BOOST",
  ]) {
    assert.match(envEx, new RegExp(`^${key}=`, "m"));
  }

  // Client reports honest technical errors instead of fake conversational apologies
  assert.doesNotMatch(friday, /Sorry, I got held up on the line for a second/);
  assert.doesNotMatch(friday, /Ugh, my connection blinked right as I was replying/);
  assert.match(friday, /\[Connection issue · \$\{code\}\]/);
});

test("Overhaul 4: Voice call duplicate-session guard, adaptive VAD barge-in, turn-generation ID, and ElevenLabs fallback disclosure", () => {
  const srv = read("server.js");
  const friday = read("friday-client.js");

  assert.match(srv, /msg\.type === 'interrupt'/);
  assert.match(friday, /async function openCallMode\(\)\s*\{\s*if \(callModeActive\) return;/);
  assert.match(friday, /relevantPastContext:\s*findRelevantPastContext/);
  assert.match(friday, /getVadThresholdParams/);
  assert.match(friday, /calibrateUntil/);
  assert.match(friday, /ambientFloor/);
  assert.match(friday, /preSpeechRmsBuffer/);
  assert.match(friday, /activeTurnId/);
  assert.match(friday, /X-Friday-TTS-Provider/);
  assert.match(friday, /Voice fallback: using browser speech/);
  assert.match(friday, /vadSensitivity/);
  assert.match(friday, /status === 204 && provHeader === 'elevenlabs'/);
});

test("Overhaul 5: Wake word cooldown, desktop background mode, call-me routing, and auth-awaiting deep link", () => {
  const friday = read("friday-client.js");
  const manifest = JSON.parse(read("manifest.json"));

  assert.match(friday, /function canKeepWakeInBackground/);
  assert.match(friday, /wakeLastHitAt/);
  assert.match(friday, /call me\|open/);
  assert.match(friday, /new Notification\('FRIDAY is awake'/);
  assert.match(friday, /waitForAuthReady/);
  assert.match(friday, /diary75:auth-changed/);

  const shortcutUrls = (manifest.shortcuts || []).map((s) => s.url);
  assert.ok(shortcutUrls.some((u) => u.includes("?wake=call")));
  assert.ok(shortcutUrls.some((u) => u.includes("?wake=talk")));
});

test("Overhaul 6: Security headers, rate limiting, WS origin/payload guards, Firestore UID rules, and zero client-side API keys", () => {
  const srv = read("server.js");
  const rules = read("firestore.rules");
  const html = read("index.html");
  const friday = read("friday-client.js");

  assert.match(srv, /X-Content-Type-Options/);
  assert.match(srv, /Referrer-Policy/);
  assert.match(srv, /Permissions-Policy/);
  assert.doesNotMatch(srv, /X-Frame-Options['"]?\s*,\s*['"]DENY/i);
  assert.match(srv, /enforceApiRateLimit/);
  assert.match(srv, /maxPayload:\s*2 \* 1024 \* 1024/);
  assert.match(rules, /request\.auth\.uid == userId/);

  // No secret env names or hardcoded API key inputs on client
  assert.doesNotMatch(friday, /ELEVENLABS_API_KEY|GEMINI_API_KEY/);
  assert.doesNotMatch(html, /ELEVENLABS_API_KEY|GEMINI_API_KEY/);
  assert.doesNotMatch(html, /type="password"[^>]*api/i);

  // Settings Voice & Outside DIARY75 card present with real controls
  assert.match(html, /id="fridayVoiceEngineStatus"/);
  assert.match(html, /id="fridayVadSensitivity"/);
  assert.match(html, /id="fridayOpenCallFromSettingsBtn"/);
  assert.match(html, /id="fridayCopyCallWakeBtn"/);
  assert.match(html, /id="fridayCopyTalkWakeBtn"/);
});

test("Overhaul 7: All HTML inline onclick handlers point to defined functions and zero dead hash links exist", () => {
  const html = read("index.html");
  assert.doesNotMatch(html, /href="#"/i);
  assert.doesNotMatch(html, /href="javascript:/i);

  const fnMatches = [...html.matchAll(/\bonclick="([A-Za-z_][A-Za-z0-9_]*)\s*\(/g)].map((m) => m[1]);
  const skip = new Set(["if", "return", "window", "document", "event", "this", "alert", "confirm"]);
  const uniqueFns = [...new Set(fnMatches)].filter((f) => !skip.has(f));
  const allCode = [
    html,
    read("friday-client.js"),
    read("companion-faith.js"),
    read("firebase-client.js"),
    read("weekly-planner.js"),
    read("planner-core.js"),
  ].join("\n");
  for (const fn of uniqueFns) {
    const defRe = new RegExp(`(?:function\\s+${fn}\\b|window\\.${fn}\\s*=|\\bconst\\s+${fn}\\s*=|\\blet\\s+${fn}\\s*=)`);
    assert.ok(defRe.test(allCode), `Missing onclick handler definition: ${fn}`);
  }
});

test("Overhaul 8: Primary timeout and APIConnectionError trigger fresh-controller fallback to gemini-3.5-flash-lite with cooldown", () => {
  const srv = read("server.js");
  const friday = read("friday-client.js");

  assert.match(srv, /function isTimeoutOrConnectionError/);
  assert.match(srv, /APIConnectionError/);
  assert.match(srv, /function isFallbackEligibleError/);
  assert.match(srv, /function shouldBypassPrimary/);
  assert.match(srv, /function recordPrimaryIssue/);
  assert.match(srv, /clientDisconnected/);
  assert.match(srv, /: ping\\n\\n/);
  assert.match(srv, /activeChatModel:/);
  assert.match(friday, /status !== 504/);
  assert.match(friday, /timeoutMs = attached\.length \? 75000 : 52000/);
  assert.match(srv, /thinking_level:\s*'low'/);
  assert.match(srv, /runNonStreamFallback/);
  assert.match(srv, /result\.response, result\.message, result\.text, result\.answer/);
  assert.match(srv, /FRIDAY parse warning/);
});

