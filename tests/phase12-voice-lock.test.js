const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const persona = require(path.join(root, "friday-persona.js"));

test("Phase 12-1: friday-persona exposes curated voice allow-list and deterministic resolver", () => {
  assert.equal(persona.FRIDAY_TTS_VOICE, "Zephyr");
  assert.ok(Array.isArray(persona.FRIDAY_ALLOWED_VOICES));
  assert.ok(persona.FRIDAY_ALLOWED_VOICES.some((v) => v.id === "Zephyr"));
  assert.equal(persona.resolveFridayVoice("Aoede"), "Aoede");
  assert.equal(persona.resolveFridayVoice("Kore"), "Kore");
  assert.equal(persona.resolveFridayVoice("unknown-voice"), "Zephyr");
  assert.equal(persona.resolveFridayVoice(""), "Zephyr");
});

test("Phase 12-2: server.js stops swapping Live voice via voices.list(), honors voice lock, and uses balanced Arabic detection", () => {
  const srv = read("server.js");
  assert.doesNotMatch(srv, /liveAi\.voices\.list/);
  assert.match(srv, /function resolveConfiguredVoice\(requested\)/);
  assert.match(srv, /resolveLiveBritishVoice\(_liveAi,\s*requestedVoice\)/);
  assert.match(srv, /arabicChars >= 4 && arabicChars >= latinChars \* 0\.35/);
  assert.match(srv, /const lockToneStyle = body\.lockToneStyle !== false;/);
  assert.match(srv, /const ttsStyle = lockToneStyle \? TTS_STYLES\.balanced/);
  assert.match(srv, /msg\.voice \? resolveConfiguredVoice\(msg\.voice\) : await resolveLiveBritishVoice\(liveAi\)/);
});

test("Phase 12-3: worker/index.js honors allow-listed voice, lockToneStyle, and balanced Arabic detection", () => {
  const wrk = read("worker/index.js");
  assert.match(wrk, /ALLOWED_WORKER_VOICES/);
  assert.match(wrk, /function resolveWorkerVoice\(requested, envDefault\)/);
  assert.match(wrk, /function detectWorkerSpeechLanguage\(text\)/);
  assert.match(wrk, /arabicChars >= 4 && arabicChars >= latinChars \* 0\.35/);
  assert.match(wrk, /const lockToneStyle = body\.lockToneStyle !== false;/);
  assert.match(wrk, /speech_config: \[\{ language: speechLang, voice: selectedVoice \}\]/);
  assert.match(wrk, /voice: selectedVoice,/);
});

test("Phase 12-4: Settings UI exposes locked Studio voice, browser fallbacks, tone lock, and Test voice", () => {
  const html = read("index.html");
  assert.match(html, /id="fridayStudioVoiceSelect"/);
  assert.match(html, /id="fridayBrowserVoiceSelect"/);
  assert.match(html, /id="fridayArabicVoiceSelect"/);
  assert.match(html, /id="fridayLockVoiceTone"/);
  assert.match(html, /id="fridayTestVoiceBtn"/);
  assert.match(html, /friday-client\.js\?v=45/);
  assert.match(html, /diary75_sw_v57/);
});

test("Phase 12-5: friday-client.js pins browser fallback voice and sends voice + lockToneStyle on all TTS/Live paths", () => {
  const cli = read("friday-client.js");
  assert.match(cli, /function selectConsistentBrowserVoice\(voices, speechLang, prefs\)/);
  assert.match(cli, /browserVoiceName:/);
  assert.match(cli, /arabicBrowserVoiceName:/);
  assert.match(cli, /lockToneStyle:/);
  assert.match(cli, /populateVoicePickers\(\)/);
  assert.match(cli, /voiceschanged/);
  const voicePayloadMatches = cli.match(/voice:\s*vp\.voice,\s*lockToneStyle:\s*vp\.lockToneStyle/g) || [];
  assert.ok(voicePayloadMatches.length >= 3, `Expected >=3 TTS payload locks, found ${voicePayloadMatches.length}`);
  assert.match(cli, /voice:\s*vpInit\.voice,\s*lockToneStyle:\s*vpInit\.lockToneStyle/);
  assert.match(cli, /testVoice:\s*\(\) =>/);
});
