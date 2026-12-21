const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");

const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const css = fs.readFileSync(path.join(root, "stationery.css"), "utf8");
const weekly = fs.readFileSync(path.join(root, "weekly-planner.js"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");

test("editorial typography uses Playfair Display, Plus Jakarta Sans and Caveat", () => {
  assert.match(html, /family=Caveat:/);
  assert.match(html, /family=Playfair\+Display:/);
  assert.match(html, /family=Plus\+Jakarta\+Sans:/);
  assert.match(css, /'Plus Jakarta Sans'/);
  assert.match(css, /'Playfair Display'/);
  assert.match(css, /'Caveat'/);
});

test("Home page presents a journal cover with intention, mood, quick capture and deadlines instead of stat boxes", () => {
  assert.match(html, /class="card journal-cover"/);
  assert.match(html, /id="dailyIntention"/);
  assert.match(html, /data-mood="Calm"/);
  assert.match(html, /id="homeSummaryLine"/);
  assert.match(html, /id="quickForm"/);
  assert.match(html, /id="upcoming"/);
  assert.match(html, /id="todayTasks"/);
  assert.match(html, /class="weekgrid homeweek" id="homeWeek"/);
  assert.doesNotMatch(html, /id="statTasks"/);
  assert.doesNotMatch(html, /id="statDone"/);
  assert.doesNotMatch(html, /id="statGoals"/);
});

test("rich stationery aesthetic includes gingham, washi tapes, ribbon bookmark, binder holes, stamp seal and stacked paper cover", () => {
  assert.match(html, /class="binder-holes"/);
  assert.match(html, /stamp-seal/);
  assert.match(html, /class="ribbon-bookmark"/);
  assert.match(css, /\.washi-tape/);
  assert.match(css, /\.washi-tape-sage/);
  assert.match(css, /--gingham:/);
  assert.match(css, /--shadow-cover:/);
  assert.match(css, /\.binder-holes/);
  assert.doesNotMatch(css, /\.card::before\s*\{\s*content:\s*'✧'/);
});

test("weekly planner preserves compact 2-column by 4-row grid on mobile screens", () => {
  assert.match(css, /\.weekgrid\s*\{\s*display:\s*grid;\s*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css, /@media\s*\(max-width:\s*640px\)[\s\S]*?\.weekgrid,[\s\S]*?grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.doesNotMatch(css, /\.weekgrid[^{]*\{[^}]*grid-template-columns:\s*1fr/);
});

test("weekly planner supports inline editing, assessment completion and drag-and-drop rescheduling without duplicate assessments", () => {
  assert.match(weekly, /data-drag-collection="tasks"/);
  assert.match(weekly, /data-drag-collection="events"/);
  assert.match(weekly, /data-drag-collection="assessments"/);
  assert.match(weekly, /data-drop-date="\$\{date\}"/);
  assert.match(weekly, /window\.DIARY75\.moveItemDate/);
  assert.match(weekly, /onchange="toggleAssessment\('/);
  assert.match(weekly, /onclick="openModal\('task',null,'/);
  assert.match(weekly, /onclick="openModal\('event',null,'/);
  assert.match(weekly, /onclick="openModal\('assessment',null,'/);
  assert.match(html, /function moveItemDate\(collection,id,targetDate\)/);
  assert.match(html, /function openModal\(type,defaultDate,editItemId=null\)/);
});

test("search and filter controls are wired for Journal, Uni and Resources", () => {
  assert.match(html, /id="journalSearch"/);
  assert.match(html, /id="uniSearch"/);
  assert.match(html, /data-uni-filter="open"/);
  assert.match(html, /data-uni-filter="done"/);
  assert.match(html, /id="resourceSearch"/);
  assert.match(html, /id="resourceCategoryFilter"/);
  assert.match(html, /String\(b\.created\|\|b\.date\|\|''\)\.localeCompare/);
});

test("mobile drawer exposes Workouts, Resources and Settings on small screens", () => {
  assert.match(html, /id="mobileMenuBtn"/);
  assert.match(html, /id="mobileDrawer"/);
  assert.match(html, /id="mobileDrawer"[\s\S]*?data-page="workouts"/);
  assert.match(html, /id="mobileDrawer"[\s\S]*?data-page="resources"/);
  assert.match(html, /id="mobileDrawer"[\s\S]*?data-page="settings"/);
});

test("upcoming deadlines on Home exclude completed assessments and service worker cache is bumped", () => {
  assert.match(html, /data\.assessments\.filter\(a=>!a\.done\)/);
  assert.match(sw, /diary75-shell-v16/);
  assert.match(sw, /request\.mode === "navigate"/);
  assert.ok(sw.includes("./assets/pink-porsche.jpg"), "Service worker missing pink-porsche.jpg");
  for (const asset of ["./stationery.css", "./weekly-planner.js", "./firebase-client.js", "./friday-client.js"]) {
    assert.ok(sw.includes(asset), `Service worker missing ${asset}`);
  }
});

test("Pinterest journal and Notion spread stationery details are wired across Home, Journal and Weekly Folio", () => {
  assert.match(html, /class="quick-shelf"/);
  assert.match(html, /id="scratchpadInput"/);
  assert.match(html, /diary75_scratchpad/);
  assert.match(html, /class="folio-spread"/);
  assert.match(html, /class="field fieldarea ruled-paper"/);
  assert.match(html, /id="journalWordCount"/);
  assert.match(css, /\.folio-spread/);
  assert.match(css, /\.ruled-paper/);
  assert.match(css, /\.memo-note/);
});

test("FRIDAY desk provides live snapshot, quick asks, selective approval checkboxes and smarter local helper", () => {
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const actions = require("../friday-actions.js");
  assert.match(html, /id="fridayModeStatus"/);
  assert.match(html, /id="fridayContext"/);
  assert.match(html, /id="fridayToggleAll"/);
  assert.match(html, /data-friday-prompt=/);
  assert.match(friday, /proposal-check/);
  assert.match(friday, /localFridayReply/);
  assert.match(friday, /showTypingBubble/);
  assert.match(friday, /findMatchingItem/);
  assert.match(friday, /requestSubmit/);
  assert.match(css, /--grid-size:/);
  assert.match(css, /--grid-opacity:/);
  assert.match(css, /data-paper-pattern="dots"/);
  assert.match(css, /data-paper-pattern="lines"/);
  assert.match(css, /rotateY\(-5deg\)/);
  assert.match(css, /@keyframes pageTurnIn/);
  assert.match(css, /@keyframes topbarFade/);
  assert.match(css, /@keyframes cardSettle/);
  assert.match(css, /@keyframes messagePopIn/);
  assert.match(html, /id="paperSizeInput"/);
  assert.match(html, /id="paperOpacityInput"/);
  assert.match(html, /data-paper-pattern-btn="dots"/);
  assert.match(html, /diary75_paper/);
  assert.match(html, /family=JetBrains\+Mono:/);
  assert.match(html, /family=Cairo:/);
  assert.match(html, /pink-porsche\.jpg/);
  assert.match(html, /cherry-mark/);
  assert.match(css, /#FF83B7/);
  assert.match(css, /#DCCAFF/);
  assert.match(css, /#FFF9F5/);
  assert.match(css, /washi-tape-leopard/);
  assert.match(friday, /quizRemind/);
  assert.match(friday, /Done and verified/);
  const updated = actions.applyPlannerActions(
    { tasks: [{ id: "t1", title: "Revise", date: "2026-12-22", category: "Personal", priority: "Normal", done: false }], events: [], assessments: [], journal: [], goals: [], workouts: [], resources: [] },
    [{ op: "update", collection: "tasks", id: "t1", category: "Uni", priority: "High" }]
  );
  assert.equal(updated.data.tasks[0].category, "Uni");
  assert.equal(updated.data.tasks[0].priority, "High");
});

test("audit fixes: visual entry distinction, progress pill, tombstone restore on undo, Drive search/upsert, Calendar read/conflict check, and mobile download safety", () => {
  const fb = fs.readFileSync(path.join(root, "firebase-client.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  assert.match(weekly, /entry-task/);
  assert.match(weekly, /entry-event/);
  assert.match(weekly, /entry-uni/);
  assert.match(weekly, /day-progress-pill/);
  assert.match(weekly, /home-entry/);
  assert.match(html, /id="intentionStatus"/);
  assert.match(html, /id="calendarCheckBtn"/);
  assert.match(html, /id="driveSearchForm"/);
  assert.match(html, /name==='progress'\?'100':'1000'/);
  assert.match(html, /setTimeout\(\(\)=>URL\.revokeObjectURL\(url\),1000\)/);
  assert.match(html, /window\.addEventListener\('storage'/);
  assert.match(fb, /diary75:item-restored/);
  assert.match(fb, /forgetRestored\(detail\.collection, detail\.id\)/);
  assert.match(fb, /function upsertDriveResource/);
  assert.match(fb, /async function fetchCalendarEvents/);
  assert.match(fb, /async function findCalendarConflicts/);
  assert.match(fb, /async function searchDriveFiles/);
  assert.match(fb, /window\.DIARY75Integrations/);
  assert.match(friday, /handleLiveIntegrationQuery/);
  assert.match(friday, /diary75:item-restored/);
  assert.match(friday, /hasDuplicate/);
  assert.match(friday, /skippedInvalid/);
  assert.match(friday, /src\.priority && found\.priority !== src\.priority/);
});

test("built-in FRIDAY server route, daily habits, recurring tasks, and elevated chapters are wired cleanly", () => {
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const actions = require("../friday-actions.js");
  // Server-side Gemini Interactions API route (no key exposed to client)
  assert.match(srv, /\/api\/friday\/status/);
  assert.match(srv, /\/api\/friday/);
  assert.match(srv, /@google\/genai/);
  assert.match(srv, /interactions\.create/);
  assert.match(srv, /process\.env\.GEMINI_API_KEY/);
  assert.doesNotMatch(friday, /GEMINI_API_KEY/);
  assert.match(friday, /\/api\/friday\/status/);
  assert.match(sw, /url\.pathname\.startsWith\("\/api\/"\)/);

  // Recurring tasks & Daily habits
  assert.match(html, /diary75_habits/);
  assert.match(html, /id="habitList"/);
  assert.match(html, /id="habitForm"/);
  assert.match(weekly, /repeat-pill/);
  const rec = actions.applyPlannerActions(
    { tasks: [], events: [], assessments: [], journal: [], goals: [], workouts: [], resources: [] },
    [{ op: "create", collection: "tasks", title: "Stretch", date: "2026-12-22", repeat: "daily" }]
  );
  assert.equal(rec.data.tasks[0].repeat, "daily");

  // Elevated Journal, Uni, Goals, Workouts & Calendar
  assert.match(html, /applyJournalTemplate/);
  assert.match(html, /id="journalTags"/);
  assert.match(html, /id="journalTagFilters"/);
  assert.match(html, /data-tag-filter=/);
  assert.match(html, /id="uniCountdown"/);
  assert.match(html, /data-uni-view="subject"/);
  assert.match(html, /scheduleRevisionForAssessment/);
  assert.match(html, /sendMilestoneToWeek/);
  assert.match(html, /id="workoutRoutine"/);
  assert.match(html, /relogWorkout/);
  assert.match(html, /cal-pills/);
  assert.match(html, /cal-pill-uni/);
  assert.match(css, /\.cal-pill-event/);
  assert.match(css, /\.routine-week/);
  assert.match(css, /\.countdown-banner/);
  assert.match(css, /\.milestones-box/);
  assert.match(css, /\.script-inline/);
});

