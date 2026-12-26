const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("Phase 9-1: Unified persona removes contradictory roast/sleep-callout cues and adds listen-first & natural Arabic", () => {
  const persona = read("friday-persona.js");
  const worker = read("worker/index.js");

  for (const banned of [
    /zero water intake/i,
    /15 paused goals/i,
    /jump straight into the roast/i,
    /roast passive rereading/i,
    /unfiltered verdict/i
  ]) {
    assert.doesNotMatch(persona, banned, `friday-persona.js still contains ${banned}`);
    assert.doesNotMatch(worker, banned, `worker/index.js still contains ${banned}`);
  }

  assert.match(persona, /Listen first/i);
  assert.match(persona, /Match her length and energy/i);
  assert.match(persona, /Egyptian Arabic|Franco/i);
  assert.match(worker, /Egyptian Arabic|Franco/i);
  assert.match(worker, /listen first/i);
});

test("Phase 9-2: Cold archive search rejects embedding dimension mismatches and decays stale entries", () => {
  const src = read("friday-memory.js");
  const engine = require(path.join(root, "friday-memory.js"));
  assert.ok(engine && typeof engine.searchArchive === "function");

  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const archive = [
    {
      fact: "Operating systems deadlock revision notes",
      layer: "LONG_TERM",
      archivedAt: now - 10 * day
    },
    {
      fact: "Operating systems deadlock revision notes",
      layer: "LONG_TERM",
      archivedAt: now - 240 * day
    }
  ];

  // Mismatched vector dimensions must NOT crash or produce bogus similarity matches
  const qVec = [1, 0, 0, 0];
  const itemVectors = {
    "operating systems deadlock revision notes": [1, 0, 0, 0, 0, 0, 0, 0] // 8-dim vs 4-dim
  };
  assert.match(src, /vec\.length === qVec\.length/);
  const res = engine.searchArchive("operating systems deadlock", archive, 5, {
    queryVector: qVec,
    itemVectors
  });
  assert.ok(Array.isArray(res));
  // Fresh entry ranks above stale 240-day entry
  if (res.length >= 2) {
    assert.ok(res[0].archivedAt > res[1].archivedAt);
  }
  assert.match(src, /180/);
  assert.match(src, /0\.45/);
});

test("Phase 9-3: Firestore fallback listeners stop recovery loops on permission-denied", () => {
  const fb = read("firebase-client.js");
  assert.match(fb, /permission-denied/);
  assert.match(fb, /syncInProgress\s*=\s*false/);
  assert.match(fb, /continuitySyncInProgress\s*=\s*false/);
  const permMatches = fb.match(/err\?\.code\s*===\s*['"]permission-denied['"]/g) || [];
  assert.ok(permMatches.length >= 2, "Expected permission-denied guard on both extras and continuity fallback listeners");
});

test("Phase 9-4: Streaming audio serializes Worker WAV decode and resets livePlayNextTime on stop", () => {
  const fc = read("friday-client.js");
  assert.match(fc, /function stopFridayVoice[\s\S]{0,220}livePlayNextTime = 0;/);
  assert.match(fc, /let workerDecodeChain = Promise\.resolve\(\);/);
  assert.match(fc, /workerDecodeChain\.then\(async \(\) => \{/);
  assert.match(fc, /decodeAudioData\([\s\S]{0,180}ttsSentenceQueueId !== qId/);
  assert.match(fc, /src\.start\(startAt\)/);
});

test("Phase 9-5: Token optimiser trims old filler and oversized old code blocks while keeping recent turns intact", () => {
  const fc = read("friday-client.js");
  const start = fc.indexOf("const FILLER_TURN_RE =");
  const end = fc.indexOf("function buildRollingThreadSummary");
  assert.ok(start > 0 && end > start);
  const snippet = fc.slice(start, end);
  const ctx = {};
  vm.runInNewContext(`${snippet}\nthis.optimizeHistoryForPrompt = optimizeHistoryForPrompt;`, ctx);

  const bigCode = "```js\n" + "const x = 1;\n".repeat(120) + "```";
  const hist = [
    { role: "user", text: "ok" },
    { role: "assistant", text: `Old reply\n\n\n\n${bigCode}` },
    { role: "user", text: "thanks" },
    { role: "assistant", text: "Recent context A" },
    { role: "user", text: "Recent context B" },
    { role: "assistant", text: "Recent context C" },
    { role: "user", text: "ok" }
  ];
  const out = ctx.optimizeHistoryForPrompt(hist);
  assert.equal(out.some(m => m.text === "thanks"), false, "Old filler should be stripped");
  assert.equal(out[out.length - 1].text, "ok", "Recent turn must stay intact");
  assert.ok(out.some(m => m.text.includes("[code omitted for length]")), "Oversized old code block should be collapsed");
  assert.match(fc, /history:\s*optimizeHistoryForPrompt\(history\.slice\(-MAX_PROMPT_HISTORY\)\)/);
});

test("Phase 9-6: Markdown tables render with Copy table button and CSS styling", () => {
  const fc = read("friday-client.js");
  const css = read("stationery.css");
  assert.match(fc, /friday-table-wrap/);
  assert.match(fc, /friday-table-copy/);
  assert.match(fc, /friday-md-table/);
  assert.match(fc, /Copy table/);
  assert.match(fc, /join\('\\t'\)/);
  assert.match(css, /\.friday-table-wrap\s*\{/);
  assert.match(css, /\.friday-table-copy\s*\{/);
  assert.match(css, /\.friday-md-table\s*\{/);
});

test("Phase 9-7: Study weak-spot tracker and IndexedDB offline note queue are wired", () => {
  const fc = read("friday-client.js");
  assert.match(fc, /function readStudyWeakSpots/);
  assert.match(fc, /function recordStudyWeakSpot/);
  assert.match(fc, /function maybeCaptureStudyWeakSpotFromMessage/);
  assert.match(fc, /\[Study Weak Spot\]/);
  assert.match(fc, /const OFFLINE_NOTE_DB = 'diary75_offline_queue'/);
  assert.match(fc, /function queueOfflineNote/);
  assert.match(fc, /function flushOfflineNoteQueue/);
  assert.match(fc, /addEventListener\('online'/);
  assert.match(fc, /Saved offline/);
});
