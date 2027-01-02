const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const st = require(path.join(root, "friday-storage.js"));

test("Phase 11-1: Midnight dark blue sparkly theme and app-wide animations respect reduced-motion", () => {
  const html = read("index.html");
  const css = read("stationery.css");

  assert.match(html, /data-theme="midnight"/);
  assert.match(html, /class="pink-hour-world"/);
  assert.match(html, /hello hana/);
  assert.match(html, /data-orb-state="idle"/);
  assert.match(css, /html\[data-theme="midnight"\]/);
  assert.match(css, /@keyframes midnightStarTwinkle/);
  assert.match(css, /@keyframes gentleLiftIn/);
  assert.match(css, /@keyframes progressSheen/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

test("Phase 11-2: SM-2 spaced repetition calculates intervals and due card counts", () => {
  const c1 = st.computeNextReview({ id: "c1", front: "Deadlock?", back: "Mutual wait" }, "again", "2026-12-26");
  assert.equal(c1.interval, 1);
  assert.equal(c1.reps, 0);
  assert.equal(c1.dueDate, "2026-12-27");

  const c2 = st.computeNextReview({ id: "c2", front: "Paging?", back: "Fixed frames" }, "easy", "2026-12-26");
  assert.equal(c2.interval, 4);
  assert.equal(c2.reps, 1);
  assert.equal(c2.dueDate, "2026-12-30");

  const summary = st.getDueCardsSummary([
    { id: "d1", cards: [c1, c2, { id: "c3", front: "New", back: "Card" }] }
  ], "2026-12-26");
  assert.equal(summary.totalCards, 3);
  assert.equal(summary.dueCards, 1, "Only unreviewed card should be due today");

  const html = read("index.html");
  assert.match(html, /function rateActiveQuizCard/);
  assert.match(html, /Quiz weak spots/);
  assert.match(html, /deck-due-pill/);
});

test("Phase 11-3: Client-side PDF text extractor parses uncompressed PDF text tokens", async () => {
  const fakePdf = "%PDF-1.4\n1 0 obj\n(CS201 Midterm Exam 2026-12-30) Tj\n[(Week 4: ) (Deadlocks)] TJ\nendobj";
  const buf = Buffer.from(fakePdf, "latin1");
  const text = await st.extractPdfTextSimple(buf);
  assert.match(text, /CS201 Midterm Exam 2026-12-30/);
  assert.match(text, /Week 4: Deadlocks/);

  const html = read("index.html");
  assert.match(html, /id="fridaySyllabusInput"[^>]*accept="\.pdf,/);
});

test("Phase 11-4: Casual deadline detector creates inline chips and speech language detector balances Arabic vs English", () => {
  const chips = st.detectCasualDeadlineChips("I have an OS quiz tomorrow", "2026-12-26");
  assert.equal(chips.length, 1);
  assert.equal(chips[0].kind, "uni");
  assert.equal(chips[0].date, "2026-12-27");

  const taskChips = st.detectCasualDeadlineChips("remind me to email the TA tomorrow", "2026-12-26");
  assert.equal(taskChips.length, 1);
  assert.equal(taskChips[0].kind, "task");

  assert.equal(st.detectSpeechLang("ازيك عاملة ايه النهاردة في المذاكرة"), "ar-EG");
  assert.equal(st.detectSpeechLang("Good morning, let's fix that auth bug in JavaScript"), "en-GB");
  assert.equal(st.detectSpeechLang("Please explain what يلا means in this English sentence about memory."), "en-GB");
});

test("Phase 11-5: IndexedDB storage migration, session-only private GitHub token, Fix error button, Quick note bar, and Storage health card", () => {
  const html = read("index.html");
  const fc = read("friday-client.js");
  const health = st.getStorageHealth({ repoIndex: { fileCount: 5, files: [] }, archiveCount: 12 });
  assert.equal(health.repoFiles, 5);
  assert.equal(health.archiveCount, 12);
  assert.ok(typeof health.label === "string");

  assert.match(html, /id="fridayRepoTokenInput"[^>]*type="password"/);
  assert.match(html, /id="storageHealthBox"/);
  assert.match(html, /id="fridayQuickNoteBar"/);
  assert.match(fc, /let sessionGithubToken = ''/);
  assert.doesNotMatch(fc, /localStorage\.setItem\([^)]*sessionGithubToken/);
  assert.match(fc, /hydrateArchiveFromIdb/);
  assert.match(fc, /hydrateRepoIndexFromIdb/);
  assert.match(fc, /friday-fix-err-btn/);
  assert.match(fc, /friday-inline-chip/);
  assert.match(fc, /data-qn="journal"/);
  assert.match(fc, /data-qn="tasks"/);
});
