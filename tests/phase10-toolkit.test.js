const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const tk = require(path.join(root, "friday-toolkit.js"));

test("Phase 10-1: Repo indexer builds dependency graph and retrieves multi-file bug context", () => {
  const index = tk.buildRepoIndex([
    { path: "src/app.js", content: "import { loadUser } from './auth';\nexport function startApp() { return loadUser(); }" },
    { path: "src/auth.js", content: "export function loadUser(token) { if (!token) return null; return { ok: true }; }" },
    { path: "node_modules/pkg/index.js", content: "module.exports = {};" },
    { path: "logo.png", content: "binary" }
  ], "demo-app");

  assert.equal(index.fileCount, 2, "Should ignore node_modules and binary assets");
  const appFile = index.files.find(f => f.path === "src/app.js");
  const authFile = index.files.find(f => f.path === "src/auth.js");
  assert.deepEqual(appFile.imports, ["src/auth.js"]);
  assert.deepEqual(authFile.importedBy, ["src/app.js"]);

  const ctx = tk.queryRepoIndex(index, "trace bug in startApp", 3);
  assert.ok(ctx.some(s => s.includes("src/app.js")));
  assert.ok(ctx.some(s => s.includes("src/auth.js")), "Should pull dependency neighbor for multi-file tracing");
});

test("Phase 10-2: Command safety classifier and read-only virtual repo shell", () => {
  assert.equal(tk.classifyShellCommand("rm -rf /tmp/test").level, "danger");
  assert.equal(tk.classifyShellCommand("DROP TABLE users;").level, "danger");
  assert.equal(tk.classifyShellCommand("npm install lodash").level, "caution");
  const lsCls = tk.classifyShellCommand("ls src");
  assert.equal(lsCls.level, "safe");
  assert.equal(lsCls.isVirtualRepoCmd, true);

  const index = tk.buildRepoIndex([
    { path: "src/app.js", content: "import { helper } from './util';\nconsole.log(helper());" },
    { path: "src/util.js", content: "export function helper() { return 42; }" }
  ], "demo");

  assert.equal(tk.runVirtualRepoCommand(index, "ls src").ok, true);
  assert.match(tk.runVirtualRepoCommand(index, "grep helper").output, /src\/app\.js:1/);
  assert.match(tk.runVirtualRepoCommand(index, "deps src/util.js").output, /src\/app\.js/);
  assert.equal(tk.runVirtualRepoCommand(index, "rm -rf src").ok, false);
});

test("Phase 10-3: Syllabus and .ics calendar invite parser generates approval-gated study draft prompts", () => {
  const ics = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "SUMMARY:OS Midterm Exam",
    "DTSTART:20261230T090000Z",
    "LOCATION:Hall B",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "SUMMARY:DB Lab 4 Due",
    "DTSTART:20270104T235900Z",
    "END:VEVENT",
    "END:VCALENDAR"
  ].join("\r\n");

  const events = tk.parseIcsEvents(ics);
  assert.equal(events.length, 2);
  assert.equal(events[0].date, "2026-12-30");
  assert.equal(events[0].summary, "OS Midterm Exam");

  const syllabus = "Week 1: Processes & Threads\nMidterm Exam: 2026-12-30\nLecture 4: Deadlocks and Banker's Algorithm\nFinal Project Due: Jan 15";
  const sig = tk.extractSyllabusSignals(syllabus);
  assert.ok(sig.deadlines.length >= 2);
  assert.ok(sig.topics.length >= 2);

  const prompt = tk.buildStudyDraftPrompt({ sourceName: "os.ics", events, signals: sig });
  assert.match(prompt, /approval-gated/i);
  assert.match(prompt, /OS Midterm Exam/);
  assert.match(prompt, /flashcard deck/i);
});

test("Phase 10-4: Weekly mood & pattern synthesizer catches late-night streaks and burnout language", () => {
  const now = Date.parse("2026-12-26T12:00:00Z");
  const d = (daysAgo, hour) => {
    const dt = new Date(now - daysAgo * 86400000);
    dt.setUTCHours(hour, 15, 0, 0);
    return dt.toISOString();
  };
  const data = {
    journal: [
      { title: "Late debug", body: "Feeling exhausted and overwhelmed after coding", mood: "Tired", created: d(1, 1), date: "2026-12-25" },
      { title: "Another late night", body: "Still stuck, super stressed", mood: "Tired", created: d(2, 23), date: "2026-12-24" },
      { title: "Rough day", body: "Can't sleep properly", mood: "Focused", created: d(3, 0), date: "2026-12-23" }
    ],
    focusSessions: [
      { endedAt: d(1, 1) },
      { endedAt: d(2, 23) },
      { endedAt: d(3, 0) }
    ],
    wellness: {
      "2026-12-25": { sleep: 5 },
      "2026-12-24": { sleep: 5.5 }
    }
  };

  const syn = tk.synthesizeWeeklyMoodPatterns(data, "2026-12-26", now);
  assert.ok(syn.lateNightCount >= 3);
  assert.ok(syn.stressHits >= 2);
  assert.ok(syn.nudge.length > 0, "Should produce gentle pacing nudge for burnout/late-night streak");
  assert.equal(syn.avgSleep, 5.3);
});

test("Phase 10-5: Dictation-to-Markdown quick note formatter and UI wiring", () => {
  const taskDraft = tk.formatDictationToMarkdownDraft("I need to fix the auth bug and then email the TA and remember to submit lab 4", "auto", "2026-12-26");
  assert.equal(taskDraft.kind, "tasks");
  assert.match(taskDraft.body, /- \[ \] /);

  const noteDraft = tk.formatDictationToMarkdownDraft("Deadlocks require mutual exclusion. Hold and wait is another condition.", "note", "2026-12-26");
  assert.equal(noteDraft.kind, "note");
  assert.match(noteDraft.body, /### /);

  const html = read("index.html");
  const fc = read("friday-client.js");
  assert.match(html, /friday-toolkit\.js/);
  assert.match(html, /id="fridayRepoIndexBtn"/);
  assert.match(html, /id="fridayDraftPlanBtn"/);
  assert.match(html, /id="fridayQuickNoteBtn"/);
  assert.match(html, /id="fridayRepoCard"/);
  assert.match(html, /id="fridayMoodSynthesisCard"/);
  assert.match(fc, /friday-cmd-wrap/);
  assert.match(fc, /friday-cmd-approve/);
  assert.match(fc, /friday-cmd-run/);
  assert.match(fc, /rec\.continuous = true/);
  assert.match(fc, /\[Mood Synthesis\]/);
});
