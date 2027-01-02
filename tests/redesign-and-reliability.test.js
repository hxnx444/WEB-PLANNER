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
  assert.match(sw, /diary75-shell-v74/);
  assert.match(sw, /request\.mode === "navigate"/);
  assert.ok(sw.includes("./assets/pink-porsche.jpg"), "Service worker missing pink-porsche.jpg");
  for (const asset of ["./stationery.css", "./weekly-planner.js", "./firebase-client.js", "./friday-persona.js", "./friday-memory.js", "./friday-self-model.js", "./friday-storage.js", "./friday-toolkit.js", "./friday-client.js"]) {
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
  assert.doesNotMatch(html, /id="paperSizeInput"/);
  assert.doesNotMatch(html, /id="paperOpacityInput"/);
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

test("Resources shelf, global search, Pomodoro focus timer, Uni grade calculator, habit streaks, themes, swipes, and FRIDAY quick drawer are wired", () => {
  const actions = require("../friday-actions.js");
  // Elevated Resources
  assert.match(html, /id="resourceSubjectFilter"/);
  assert.match(html, /data-res-status="To read"/);
  assert.match(html, /toggleResourcePin/);
  assert.match(html, /cycleResourceStatus/);
  assert.match(css, /\.resource-card\.is-pinned/);

  // Global search & Focus timer
  assert.match(html, /id="globalSearchModal"/);
  assert.match(html, /openGlobalSearch/);
  assert.match(html, /id="focusModal"/);
  assert.match(html, /diary75_focus/);
  assert.match(html, /id="focusMiniPill"/);

  // Habit streaks & Uni grades
  assert.match(html, /habitStreak/);
  assert.match(html, /id="habitReminder"/);
  assert.match(html, /id="uniGradeSummary"/);
  assert.match(html, /Weighted grade calculator/);

  // Single locked Pink Hour visual world & Mobile swipe gestures
  assert.match(html, /class="pink-hour-world"/);
  assert.match(html, /id="pinkHourIntro"/);
  assert.match(css, /html\[data-theme="lavender"\]/);
  assert.match(css, /html\[data-theme="matcha"\]/);
  assert.match(html, /attachHorizontalSwipe\('weekGrid'/);
  assert.match(html, /attachHorizontalSwipe\('calendarGrid'/);

  // FRIDAY quick drawer & broader actions (goals, workouts, habits)
  assert.match(html, /id="fridayFab"/);
  assert.match(html, /id="fridayQuickDrawer"/);
  const gRes = actions.applyPlannerActions(
    { tasks: [], events: [], assessments: [], journal: [], goals: [], workouts: [], resources: [] },
    [
      { op: "create", collection: "goals", title: "Ship thesis", area: "Uni", progress: 20 },
      { op: "create", collection: "workouts", title: "Pilates", date: "2026-12-22", type: "Pilates", minutes: 35 }
    ]
  );
  assert.equal(gRes.data.goals[0].title, "Ship thesis");
  assert.equal(gRes.data.goals[0].progress, 20);
  assert.equal(gRes.data.workouts[0].name, "Pilates");
  assert.equal(gRes.data.workouts[0].minutes, "35");
  const hRes = actions.applyHabitActions([], [{ op: "create", collection: "habits", title: "Water" }], "2026-12-22");
  assert.equal(hRes.habits.length, 1);
  const hDone = actions.applyHabitActions(hRes.habits, [{ op: "complete", collection: "habits", id: hRes.habits[0].id }], "2026-12-22");
  assert.equal(hDone.habits[0].days["2026-12-22"], true);
});

test("full backup extras, print spreads, Journal reflect/to-task, subtasks, timeline view, keepsake, stickers, quick-add menu and smarter FRIDAY are wired", () => {
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");

  // Full backup & restore extras
  assert.match(html, /const extras\s*=\s*\{/);
  assert.match(html, /habits:\s*readHabits\(\)/);
  assert.match(html, /intentions:/);
  assert.match(html, /scratchpad:/);
  assert.match(html, /focus:/);
  assert.match(html, /keepsake:/);
  assert.match(html, /stickers:/);

  // Print-ready spreads
  assert.match(html, /function printSpread/);
  assert.match(css, /@media print/);

  // Smart Journal prompt replies & reflection-to-task
  assert.match(html, /reflectJournalWithFriday/);
  assert.match(html, /turnJournalIntoTask/);

  // Optional start times & Calendar timeline + subtasks inside planner tasks
  assert.match(html, /function fmtTime/);
  assert.match(html, /timeline-group/);
  assert.match(html, /subtask-list/);
  assert.match(html, /function toggleSubtask/);
  assert.match(html, /function addSubtaskFromModal/);
  assert.match(html, /function deleteSubtask/);
  assert.match(weekly, /const fmtT\s*=/);

  // Decluttered keepsake cover & draggable Home stickers
  assert.doesNotMatch(html, /id="keepsakeModal"/);
  assert.match(html, /diary75_keepsake/);
  assert.match(html, /compressImageFile/);
  assert.match(html, /id="stickerTrayBtn"/);
  assert.match(html, /id="stickerTray"/);
  assert.match(html, /id="homeStickersLayer"/);
  assert.match(html, /diary75_stickers/);

  // One-tap mobile quick-add menu
  assert.match(html, /id="quickAddFab"/);
  assert.match(html, /id="quickAddMenu"/);

  // Smarter FRIDAY (adaptive fast thinking_level, followUps, rich safe markdown, save to journal)
  assert.match(srv, /thinking_level:\s*thinkingLevel/);
  assert.match(srv, /thinkingLevel\s*=.*['"]high['"].*['"]medium['"]/);
  assert.match(srv, /followUps/);
  assert.match(srv, /24000/);
  assert.match(friday, /function renderFridayMarkdown/);
  assert.match(friday, /function saveFridayReplyToJournal/);
  assert.match(friday, /function renderFollowUps/);
  assert.match(friday, /function fetchJsonWithTimeout/);
  assert.match(friday, /function buildCompactPlanner/);
  assert.match(css, /\.friday-followups/);
  assert.match(css, /\.friday-msg-actions/);
});

test("FRIDAY unified memory, saved threads, voice, analytics, Polaroid journal, Year-in-Pixels, PIN lock, carry-over, Sunday Reset, ambient sounds and Firebase extras sync are wired", () => {
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const fb = fs.readFileSync(path.join(root, "firebase-client.js"), "utf8");
  const rules = fs.readFileSync(path.join(root, "firestore.rules"), "utf8");

  // FRIDAY unified memory, saved threads, voice, decision modes & analytics
  assert.match(srv, /memoryUpdates/);
  assert.match(srv, /decisionMode/);
  assert.match(srv, /Analytics digest/);
  assert.match(friday, /function readMemory/);
  assert.match(friday, /function applyMemoryUpdates/);
  assert.match(friday, /function readThreads/);
  assert.match(friday, /function computeFridayAnalytics/);
  assert.match(friday, /attachVoiceDictation/);
  assert.match(html, /id="fridayThreadList"/);
  assert.match(html, /id="fridayMemoryList"/);
  assert.match(html, /id="fridayAnalytics"/);
  assert.match(html, /id="fridayVoiceBtn"/);
  assert.match(html, /data-friday-mode="coach"/);

  // Carry over, Polaroid journal frames/tapes, Year-in-Pixels & PIN lock
  assert.match(html, /function carryOverTodayTasks/);
  assert.match(html, /id="journalFrameSelect"/);
  assert.match(html, /id="journalTapeSelect"/);
  assert.match(html, /id="moodPixelsGrid"/);
  assert.match(html, /id="journalLockScreen"/);
  assert.match(html, /function setupJournalPin/);
  assert.match(css, /\.polaroid\.frame-lavender/);
  assert.match(css, /\.polaroid-tape\.tape-leopard/);

  // Sunday Reset & Ambient focus sounds
  assert.match(html, /id="sundayResetModal"/);
  assert.match(html, /function openSundayReset/);
  assert.match(html, /data-ambient="rain"/);
  assert.match(html, /function startAmbientSound/);

  // Firebase extras sync & Firestore rules
  assert.match(rules, /'extras'/);
  assert.match(fb, /async function pushExtras/);
  assert.match(fb, /async function pullExtras/);
  assert.match(fb, /diary75:extras-changed/);
  assert.match(html, /window\.DIARY75Extras/);
});

test("Pass 5: FRIDAY syllabus/photo upload, Uni timetable & subject folders, Goals Vision Board, Home briefing, Wellness check-in, Home card layout & browser reminders are wired", () => {
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const actions = require("../friday-actions.js");

  // FRIDAY multimodal syllabus/notes upload & weight/time validation
  assert.match(srv, /body\.attachments/);
  assert.match(srv, /application\/pdf/);
  assert.match(friday, /fridayFileInput/);
  assert.match(friday, /renderAttachmentChip/);
  assert.match(html, /id="fridayFileInput"/);
  assert.match(html, /id="fridayAttachmentChip"/);
  const res = actions.applyPlannerActions(
    { tasks: [], events: [], assessments: [], journal: [], goals: [], workouts: [], resources: [] },
    [{ op: "create", collection: "assessments", title: "Midterm Exam", subject: "BIO201", date: "2026-12-28", type: "Exam", weight: 30 }]
  );
  assert.equal(res.data.assessments[0].weight, "30");

  // Uni optional tabs: Timetable & Subject Folders
  assert.match(html, /id="uniTimetablePanel"/);
  assert.match(html, /id="uniSubjectsPanel"/);
  assert.match(html, /function switchUniTab/);
  assert.match(html, /function renderUniTimetable/);
  assert.match(html, /function renderUniSubjects/);

  // Goals optional tab: Pinterest-style Vision Board
  assert.match(html, /id="visionBoardPanel"/);
  assert.match(html, /id="visionBoardCanvas"/);
  assert.match(html, /function switchGoalsTab/);
  assert.match(html, /function renderVisionBoard/);
  assert.match(css, /\.vision-canvas/);
  assert.match(css, /\.vision-pin/);

  // Home Morning Briefing, Overloaded alert, Wellness check-in & Card Reorder/Hide
  assert.match(html, /id="homeBriefingCard"/);
  assert.match(html, /function renderHomeBriefing/);
  assert.match(html, /id="wellnessCard"/);
  assert.match(html, /function renderWellness/);
  assert.match(html, /id="homeLayoutModal"/);
  assert.match(html, /function moveHomeCard/);
  assert.match(html, /function toggleHomeCardVisible/);

  // Browser Push Reminders & full backup/extras coverage
  assert.match(html, /id="remindersToggleBtn"/);
  assert.match(html, /function checkUpcomingReminders/);
  assert.match(html, /wellness:\s*readWellness\(\)/);
  assert.match(html, /visionBoard:\s*readVisionBoard\(\)/);
  assert.match(html, /homeLayout:\s*readHomeLayout\(\)/);

  // Human personality, opinionated voice & glow-up roadmap for FRIDAY (centralized in friday-persona.js)
  const persona = fs.readFileSync(path.join(root, "friday-persona.js"), "utf8");
  const srvPersona = `${srv}\n${persona}`;
  assert.match(srvPersona, /HAVE REAL OPINIONS/);
  assert.match(srvPersona, /MATCH HER TEXTING ENERGY/);
  assert.match(srvPersona, /MEMORY HYGIENE/);
  assert.match(srvPersona, /oldFact/);
  assert.match(srvPersona, /Best Friend/);
  assert.match(friday, /Best friend|readDecisionMode/);
  assert.match(friday, /isCasualChatMessage/);
  assert.match(friday, /casualSnapshot/);
  assert.match(friday, /moodTimeline/);
  assert.match(friday, /journalThemes/);
  assert.match(friday, /wellnessTrend/);
  assert.match(friday, /nudgeSignals/);
  assert.match(friday, /u\.op === 'update'/);
  assert.match(html, />Best friend</);
  assert.match(html, />Real talk</);
});

test("Pass 6: FRIDAY access lock, Firebase ID token verification, cross-device live sync, UID-scoped memory and voice reply are wired", () => {
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const fb = fs.readFileSync(path.join(root, "firebase-client.js"), "utf8");
  const envEx = fs.readFileSync(path.join(root, ".env.example"), "utf8");

  assert.match(srv, /verifyFirebaseIdToken/);
  assert.match(srv, /FRIDAY_OWNER_EMAIL/);
  assert.match(srv, /crossThreadContext/);
  assert.match(srv, /authRequired:\s*true/);
  assert.match(envEx, /FRIDAY_OWNER_EMAIL/);

  assert.match(html, /id="fridayAuthGate"/);
  assert.match(html, /id="fridayQuickLock"/);
  assert.match(html, /id="fridaySpeakToggle"/);
  assert.match(html, /id="fridaySyncNowBtn"/);
  assert.match(html, /fridayMemoryMeta/);
  assert.match(html, /fridayDeletedThreads/);

  assert.match(fb, /onSnapshot/);
  assert.match(fb, /DIARY75Sync/);
  assert.match(fb, /DIARY75AuthActions/);
  assert.match(fb, /autoSyncKey\(activeUid\)\) !== 'false'/);

  assert.match(friday, /function syncAuthGate/);
  assert.match(friday, /function buildCrossThreadContext/);
  assert.match(friday, /diary75_friday_memory_\$\{/);
  assert.match(friday, /DIARY75Sync\?\.pushExtrasNow/);
  assert.match(friday, /speechSynthesis/);
});

test("Pass 7: Gemini AI voice (/api/friday/speak), Hey FRIDAY wake word, Talk mode, cross-device voice prefs, and sharper helium routing", () => {
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");

  assert.match(srv, /\/api\/friday\/speak/);
  assert.match(srv, /gemini-3\.8-flash-lite-tts/);
  assert.match(srv, /apiVersion:\s*'v1beta'/);
  assert.match(srv, /gemini-helium/);
  assert.match(srv, /localHour/);
  assert.match(srv, /voiceMode/);
  assert.match(srv, /SPOKEN VOICE MODE IS ACTIVE/);

  assert.doesNotMatch(html, /id="fridayVoiceSelect"/);
  assert.doesNotMatch(html, /friday-voice-tag/);
  assert.match(html, /id="fridayWakeToggle"/);
  assert.match(html, /id="fridayVoiceLoopBtn"/);
  assert.match(html, /id="fridayQuickTalkBtn"/);
  assert.match(html, /id="fridayWakeArmBtn"/);
  assert.match(html, /fridayVoicePrefs/);

  assert.match(friday, /\/api\/friday\/speak/);
  assert.match(friday, /function parseWakeTranscript/);
  assert.match(friday, /function startTalkTurn/);
  assert.match(friday, /function startWakeRecognition/);
  assert.match(friday, /function playWakeChime/);
  assert.match(friday, /▶ Listen/);
  assert.match(friday, /getVoicePrefs/);
  assert.match(friday, /snippets:/);
});

test("Pass 8: Google Drive & Calendar reconnect, persistent OAuth token, SSE streaming chat, voice-to-diary transcribe, study decks, and hourly timeblocking", () => {
  const fb = fs.readFileSync(path.join(root, "firebase-client.js"), "utf8");
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");

  // Google OAuth reconnect and token persistence
  assert.match(fb, /provider\.addScope\(['"]https:\/\/www\.googleapis\.com\/auth\/drive\.readonly['"]\)/);
  assert.match(fb, /function connectGoogle/);
  assert.match(fb, /diary75_google_token_/);
  assert.match(fb, /\('connectGoogleBtn'\)/);
  assert.match(html, /id="connectGoogleBtn"/);
  assert.match(html, /id="googleStatusBadge"/);

  // Journal Voice Memo
  assert.match(html, /id="journalVoiceMemoBtn"/);
  assert.match(html, /function toggleJournalVoiceMemo/);

  // Uni Study Decks
  assert.match(html, /id="uniDecksPanel"/);
  assert.match(html, /data-uni-tab="decks"/);
  assert.match(html, /function renderStudyDecks/);
  assert.match(html, /function startDeckQuiz/);

  // Weekly Folio Timeblocking
  assert.match(html, /id="timeblockToggleBtn"/);
  assert.match(html, /id="weekTimeblockDrawer"/);
  assert.match(html, /function toggleTimeblocking/);
  assert.match(html, /function renderTimeblocking/);

  // Server streaming and voice transcription
  assert.match(srv, /\/api\/friday\/stream/);
  assert.match(srv, /\/api\/friday\/transcribe/);
  assert.match(srv, /gemini-3\.5-transcribe/);
  assert.match(srv, /formatForJournal/);

  // FRIDAY client streaming & single smooth airy British female voice (no voice dropdown)
  assert.match(friday, /function fetchFridayStream/);
  assert.match(friday, /applyExtraActions/);
  assert.doesNotMatch(html, /Voice · Smooth airy British/);
});

test("Pass 9: x509 cert fix, single UK voice, trilingual AI, live sync, Faith/Athan/Azkar, Redmi 13 companion, collage, and file/camera/Drive organizer", () => {
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const fb = fs.readFileSync(path.join(root, "firebase-client.js"), "utf8");
  const cf = fs.readFileSync(path.join(root, "companion-faith.js"), "utf8");
  const mf = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));

  assert.match(srv, /x509\/securetoken@system\.gserviceaccount\.com/);
  assert.doesNotMatch(srv, /x59\/securetoken/);
  assert.match(srv, /FRIDAY_TTS_VOICE = 'Zephyr'/);
  assert.match(srv, /Franco-Arab/);
  assert.match(srv, /\/api\/friday\/analyze-file/);
  assert.match(srv, /resolveLiveBritishVoice/);
  assert.match(fb, /collectionUnsubscribes/);
  assert.match(fb, /downloadDriveFileBase64/);

  assert.match(html, /id="page-faith"/);
  assert.match(html, /id="page-companion"/);
  assert.match(html, /id="page-track"/);
  assert.match(html, /id="homeCollageGrid"/);
  assert.match(html, /id="resCameraUpload"/);
  assert.match(html, /id="fridayCameraInput"/);
  assert.match(html, /id="resDrivePickBtn"/);
  assert.match(html, /id="fridayDrivePickBtn"/);
  assert.match(html, /data-install-tab="phone"/);
  assert.match(html, /data-install-tab="laptop"/);

  assert.match(cf, /calculatePrayerTimes/);
  assert.match(cf, /storeAthanBlob/);
  assert.match(cf, /analyzeAndOrganizeFile/);
  assert.match(cf, /collage-sassy-cat\.jpg/);
  assert.match(cf, /pink-porsche\.jpg/);
  assert.match(cf, /arr\.length === 2/);
  assert.match(srv, /const modelName = 'gemini-helium';/);
  assert.match(srv, /JARVIS-LEVEL INTELLIGENCE/);

  assert.ok(mf.icons.some(i => i.purpose === "any"));
  assert.ok(mf.icons.some(i => i.purpose === "maskable"));
  assert.ok(!mf.icons.some(i => i.purpose === "any maskable"));
});

test("Pass 10: Rebalanced Home layout, Next prayer Faith glance, Game plan trigger, and FRIDAY high-reasoning + live Google Search grounding", () => {
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const cf = fs.readFileSync(path.join(root, "companion-faith.js"), "utf8");

  assert.match(html, /class="home-left-pair"/);
  assert.match(html, /id="homeFaithGlance"/);
  assert.doesNotMatch(html, /id="keepsakeImg"/);
  assert.match(html, /askGamePlan/);
  assert.match(html, /id="fridayWebSearchBtn"/);
  assert.match(css, /\.home-left-pair/);
  assert.match(css, /\.home-faith-glance/);
  assert.match(css, /\.friday-sources/);

  assert.match(cf, /homeFaithGlanceBody/);
  assert.match(cf, /getNextPrayer:\s*\(\)\s*=>/);

  assert.match(srv, /\/api\/friday\/search/);
  assert.match(srv, /google_search/);
  assert.match(srv, /thinking_level:\s*'high'/);
  assert.match(friday, /appendSearchSources/);
  assert.match(friday, /overdueCount/);
  assert.match(friday, /upcomingAssessments7d/);
  assert.match(friday, /askGamePlan/);
  assert.match(friday, /\/api\/friday\/search/);
});

test("Pass 11: Resilient cert caching, quiet auth refresh, smart FRIDAY suggestions, wake-word backoff, morning briefing alarm, and aligned Home spacing", () => {
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const fb = fs.readFileSync(path.join(root, "firebase-client.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const cf = fs.readFileSync(path.join(root, "companion-faith.js"), "utf8");

  assert.match(srv, /certFetchInFlight/);
  assert.match(srv, /staleUntil/);
  assert.match(srv, /double-checking your sign-in pass/);
  assert.match(fb, /forceRefresh\s*=\s*false/);
  assert.match(fb, /auth\/user-token-expired/);

  assert.match(friday, /function buildSmartSuggestions/);
  assert.match(friday, /function renderSmartSuggestions/);
  assert.match(friday, /wakeRetryDelay/);
  assert.match(friday, /visibilitychange/);
  assert.match(friday, /askPrompt:/);
  assert.match(friday, /resp\.status === 401/);

  assert.match(cf, /toggleMorningBriefingAlarm/);
  assert.match(cf, /alarmBriefBtn/);
  assert.match(html, /id="fridaySmartSuggestions"/);
  assert.match(html, /class="friday-prompt-group"/);
  assert.match(html, /id="morningBriefingAlarmBtn"/);
  assert.match(css, /\.friday-smart-suggestions/);
  assert.match(css, /\.friday-prompt-cat/);
  assert.match(css, /\.journal-cover[\s\S]*?margin-top:\s*0;/);
});

test("Pass 12: Decluttered Uni More menu, Settings drawer, FRIDAY tiny auto-log, one-tap Companion Today, and soft blush animations & stickers", () => {
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const cf = fs.readFileSync(path.join(root, "companion-faith.js"), "utf8");

  assert.match(friday, /const isTinyAutoLogAction/);
  assert.match(friday, /autoLogActions/);
  assert.match(friday, /Auto-logged:/);

  assert.match(html, /id="uniMoreBtn"/);
  assert.match(html, /id="uniMoreMenu"/);
  assert.match(html, /function toggleUniMoreMenu/);
  assert.match(html, /class="settings-drawer"/);
  assert.match(html, /id="compWaterBtn"/);
  assert.match(html, /id="compWorkoutBtn"/);
  assert.match(html, /id="companionTodayHabits"/);
  assert.match(html, /addHomeSticker\('🦋'\)/);
  assert.match(html, /addHomeSticker\('🩰'\)/);

  assert.match(cf, /compWaterBtn/);
  assert.match(cf, /compWorkoutBtn/);
  assert.match(cf, /companionTodayHabits/);

  assert.match(css, /\.uni-more-menu/);
  assert.match(css, /\.settings-drawer/);
  assert.match(css, /@keyframes menuBloom/);
  assert.match(css, /@keyframes checkPop/);
  assert.match(css, /@keyframes blushFloat/);
});

test("Pass 13: Full-screen FRIDAY voice call mode, Top 3 goal focus & pause, and Workout timer & weekly streak", () => {
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const cf = fs.readFileSync(path.join(root, "companion-faith.js"), "utf8");

  assert.match(html, /id="fridayCallBtn"/);
  assert.match(html, /id="fridayCallOverlay"/);
  assert.match(html, /id="fridayCallOrb"/);
  assert.match(html, /id="fridayCallUserCap"/);
  assert.match(html, /id="fridayCallBotCap"/);
  assert.match(friday, /function openCallMode/);
  assert.match(friday, /function closeCallMode/);
  assert.match(friday, /openCallMode:\s*\(\)\s*=>\s*openCallMode\(\)/);
  assert.match(cf, /openCallMode/);

  assert.match(html, /id="pauseRestGoalsBtn"/);
  assert.match(html, /function pauseRestGoals/);
  assert.match(html, /function toggleGoalPaused/);
  assert.match(html, /function toggleGoalFocus/);
  assert.match(html, /g\.status!=='Paused'/);
  assert.match(friday, /g\.status !== 'Paused'/);

  assert.match(html, /id="workoutTimerCard"/);
  assert.match(html, /id="workoutTimerDisplay"/);
  assert.match(html, /id="workoutStreakLine"/);
  assert.match(html, /function logTimedWorkout/);
  assert.match(html, /function computeWorkoutStreak/);

  assert.match(css, /\.friday-call-overlay/);
  assert.match(css, /@keyframes orbBreathe/);
  assert.match(css, /\.goal-card\.is-paused/);
  assert.match(css, /\.workout-timer-card/);
});

test("Pass 14: Offline banner & mobile speed, Faith streak/Quran/Qibla/Azkar ring, Uni countdown & Target GPA, and saved voice call threads", () => {
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const cf = fs.readFileSync(path.join(root, "companion-faith.js"), "utf8");

  assert.match(html, /id="offlineStatusBanner"/);
  assert.match(html, /function syncOfflineBanner/);
  assert.match(css, /touch-action:\s*manipulation/);
  assert.match(css, /content-visibility:\s*auto/);

  assert.match(html, /id="faithPrayerStreak"/);
  assert.match(html, /id="faithQuranCard"/);
  assert.match(html, /id="faithQiblaCard"/);
  assert.match(html, /id="qiblaSensorBtn"/);
  assert.match(html, /id="faithAzkarRing"/);
  assert.match(cf, /function computePrayerStreak/);
  assert.match(cf, /function computeQiblaBearing/);
  assert.match(cf, /quranPlus1Btn/);
  assert.match(cf, /faithAzkarRingArc/);

  assert.match(html, /id="uniTargetGpaCard"/);
  assert.match(html, /function renderTargetGpaCard/);
  assert.match(html, /uni-countdown-pills/);

  assert.match(friday, /function recordCallTurn/);
  assert.match(friday, /Voice call · \$\{stamp\}/);
});

test("Pass 15: Mobile-first FRIDAY chat UI with two-row composer, asymmetric bubbles, swipe strips, and bottom-sheet quick drawer", () => {
  assert.match(html, /class="friday-composer-tools"/);
  assert.match(html, /class="friday-composer-submit"/);
  assert.match(css, /\.friday-composer-tools/);
  assert.match(css, /\.friday-composer-submit/);
  assert.match(css, /border-bottom-right-radius:\s*6px/);
  assert.match(css, /border-bottom-left-radius:\s*6px/);
  assert.match(css, /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(css, /min-height:\s*44dvh/);
  assert.match(css, /bottom:\s*calc\(74px \+ env\(safe-area-inset-bottom\)\)/);
});

test("Pass 16: App-wide mobile UI polish with sticky header, bottom-sheet modals, 16px zoom-free inputs, swipeable tabs, and compact 2-col stats", () => {
  assert.match(css, /overflow-x:\s*clip/);
  assert.match(css, /\.mobilehead[\s\S]*?position:\s*sticky/);
  assert.match(css, /\.topbar-actions[\s\S]*?display:\s*none/);
  assert.match(css, /border-radius:\s*24px 24px 0 0/);
  assert.match(css, /@keyframes sheetRise/);
  assert.match(css, /grid-column:\s*1 \/ -1/);
  assert.match(css, /bottom:\s*calc\(82px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(css, /font-size:\s*16px/);
});

test("Pass 17: Removed voice label & clutter, bug fixes, and cute blush mobile stationery UI", () => {
  const cf = fs.readFileSync(path.join(root, "companion-faith.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");

  assert.doesNotMatch(html, /Smooth airy British/i);
  assert.doesNotMatch(html, /friday-voice-tag/);
  assert.doesNotMatch(html, /Threads &amp; unified memory sync/);
  assert.doesNotMatch(html, /type="button"[^>]+type="button"/);

  assert.match(cf, /const localDateKey =/);
  assert.match(cf, /return localDateKey\(dt\)/);
  assert.match(friday, /wakeStatus\.hidden = true/);

  assert.match(css, /mobilehead-brand b::after/);
  assert.match(css, /border-radius:\s*22px 22px 0 0/);
  assert.match(css, /transform:\s*scale\(0\.96\)/);
});

test("Pass 18: Streamlined 4-icon mobile bottom nav with active pulse and universal >=44px Redmi 13 tap targets", () => {
  const navBlock = html.match(/<nav class="mobilebar"[\s\S]*?<\/nav>/)?.[0] || "";
  const fullButtons = (navBlock.match(/class="full-only/g) || []).length;
  const compButtons = (navBlock.match(/class="comp-only/g) || []).length;
  assert.equal(fullButtons, 3, "Full mode should have 3 full-only tabs plus FRIDAY = 4 total");
  assert.equal(compButtons, 3, "Companion mode should have 3 comp-only tabs plus FRIDAY = 4 total");
  assert.match(navBlock, /data-page="friday"/);

  assert.match(html, /id="mobileDrawer"[\s\S]*?data-page="calendar"/);
  assert.match(html, /id="mobileDrawer"[\s\S]*?data-page="uni"/);
  assert.match(html, /id="mobileDrawer"[\s\S]*?data-page="goals"/);

  assert.match(css, /grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(css, /@keyframes navActivePulse/);
  assert.match(css, /min-height:\s*54px/);
  assert.match(css, /min-width:\s*44px/);
  assert.match(css, /:focus-visible/);
});

test("Pass 19: Full FRIDAY end-to-end reliability (streaming DOM/actions, Live WS voice, mobile audio, Paused goals, decks, transcribe & extras undo)", () => {
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const actions = require("../friday-actions.js");

  // Paused goal status accepted in validation and Goal modal
  const pausedGoal = actions.validatePlannerAction({ op: "update", collection: "goals", id: "g1", status: "Paused" });
  assert.equal(pausedGoal.status, "Paused");
  assert.match(html, /status','Status','select',\['In progress','Not started','Paused','On hold','Done'\]/);

  // Study decks store front/back alongside q/a and UI handles both cleanly
  const deckRes = actions.applyExtraActions(
    { studyDecks: [] },
    [{ op: "create", collection: "studyDecks", title: "Bio Deck", subject: "BIO", cards: [{ q: "ATP?", a: "Energy" }] }],
    "2026-12-22"
  );
  assert.equal(deckRes.state.studyDecks[0].cards[0].front, "ATP?");
  assert.equal(deckRes.state.studyDecks[0].cards[0].back, "Energy");
  assert.equal(deckRes.state.studyDecks[0].cards[0].q, "ATP?");
  assert.match(html, /c\.front\?\?c\.q/);

  // Journal voice memo sends audioBase64 & server accepts both audioBase64 and audio; Timeblock prefills [name=time]
  assert.match(srv, /body\.audioBase64 \|\| body\.audio/);
  assert.match(html, /audioBase64:\s*base64Audio/);
  assert.match(html, /querySelector\('\[name=time\]'\)/);
  assert.doesNotMatch(html, /prompt\(/);

  // FRIDAY streaming bubbles, Live WS bidirectional voice, Web Audio TTS unlock, and extras undo
  assert.match(friday, /function createStreamingBubbles/);
  assert.match(friday, /function startLiveVoiceCall/);
  assert.match(friday, /\/ws\/friday-live\?token=/);
  assert.match(friday, /decodeAudioData/);
  assert.match(friday, /undoExtrasSnapshot/);
  assert.match(srv, /searchFallbackUsed/);
});

test("Pass 20: Custom iframe-safe diaryConfirm, [hidden] & z-index layering fixes, Call mute/text/fallback, smart Wake Word, and PWA installability", () => {
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const fb = fs.readFileSync(path.join(root, "firebase-client.js"), "utf8");

  // No blocking window.confirm inside main planner inline handlers
  assert.match(html, /id="confirmModalBack"/);
  assert.match(html, /window\.diaryConfirm=function/);
  assert.doesNotMatch(html, /\bconfirm\(/);
  assert.match(friday, /window\.diaryConfirm/);
  assert.match(fb, /window\.diaryConfirm/);

  // Global [hidden] override & proper overlay z-index stacking
  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
  assert.match(css, /\.modalback\s*\{\s*z-index:\s*1100;/);
  assert.match(css, /\.confirm-modalback\s*\{\s*z-index:\s*1750;/);

  // Voice call improvements: probe await, mute toggle, calendar timeout race, recorded/text fallback
  assert.match(html, /id="fridayCallMuteBtn"/);
  assert.match(html, /id="fridayCallTextForm"/);
  assert.match(friday, /await builtInAiProbe/);
  assert.match(friday, /liveMicMuted/);
  assert.match(friday, /syncCallMuteUI/);
  assert.match(friday, /fetchCalendarEvents\(7\),\s*new Promise/);
  assert.match(friday, /startAudioClipWakeListener/);
  assert.match(friday, /فرايدي/);

  // In-app PWA install prompt & iOS meta tags
  assert.match(html, /name="apple-mobile-web-app-capable"/);
  assert.match(html, /id="installAppBtn"/);
  assert.match(html, /beforeinstallprompt/);
  assert.match(html, /isStandaloneApp/);
});

test("Pass 21: Firebase retry/cert cache, Top-3 goal precision + 80 memory cap, sentence-stream TTS + VAD barge-in, and proactive nudges + 1-tap triage", () => {
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const fb = fs.readFileSync(path.join(root, "firebase-client.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");

  // 1. Firebase cert disk cache + token freshness + Firestore retry
  assert.match(srv, /diary75-firebase-certs\.json/);
  assert.match(srv, /backoffs = \[150, 450\]/);
  assert.match(fb, /withFirestoreRetry/);
  assert.match(fb, /expirationTime/);

  // 2. Memory & planner context precision
  assert.match(srv, /goalSummary/);
  assert.match(srv, /relevantPastContext/);
  assert.match(friday, /function findRelevantPastContext/);
  assert.match(friday, /\.slice\(0,\s*80\)/);
  assert.match(friday, /top3Active/);
  assert.match(friday, /stalledSample/);

  // 3. Sentence-by-sentence streaming TTS, zero-markdown voiceMode & VAD barge-in
  assert.match(srv, /function cleanTtsText/);
  assert.match(srv, /ZERO markdown symbols/);
  assert.match(friday, /function createSentenceTtsStreamer/);
  assert.match(friday, /function streamSpeakSegment/);
  assert.match(friday, /function startBargeInMonitor/);
  assert.match(friday, /function stopBargeInMonitor/);
  assert.match(friday, /\/api\/friday\/speak-stream/);

  // 4. Proactive nudges & 1-tap Weekly Triage
  assert.match(html, /id="fridayNudgeBanner"/);
  assert.match(html, /id="fridayTriageBtn"/);
  assert.match(css, /\.friday-nudge-banner/);
  assert.match(friday, /function computeProactiveNudge/);
  assert.match(friday, /function checkProactivePrayerToast/);
  assert.match(friday, /function runOneTapWeeklyTriage/);
});

test("Pass 22: FRIDAY structured response_format schema and resilient plain-text/partial-JSON recovery", () => {
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  assert.match(srv, /mime_type:\s*'application\/json'[\s\S]*?schema:\s*\{/);
  assert.match(srv, /function parseLooseJsonObject/);
  assert.match(srv, /function extractPartialReplyField/);
  assert.match(srv, /state = 'plain'/);
  assert.match(srv, /plainFallback/);
});

test("Pass 23: FRIDAY personality, dry British wit, banned clichés, and opinionated verdicts across chat, live voice, search, and local fallback", () => {
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const persona = fs.readFileSync(path.join(root, "friday-persona.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const srvPersona = `${srv}\n${persona}`;

  assert.match(srvPersona, /BANNED CHATBOT CLICHÉS/);
  assert.match(srvPersona, /HAVE REAL OPINIONS & A SPINE/);
  assert.match(srvPersona, /unfiltered verdict|HAVE REAL OPINIONS/);
  assert.match(friday, /What's on your mind today\?/);
  assert.match(friday, /FRIDAY blunt pitch/);
  assert.match(html, /What's on your mind today\?/);
});

test("Pass 24: SSE routes use safeWriteSse and safeEndSse guards to prevent ERR_STREAM_WRITE_AFTER_END", () => {
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  assert.match(srv, /function safeWriteSse/);
  assert.match(srv, /function safeEndSse/);
  assert.equal((srv.match(/\bres\.write\(/g) || []).length, 1, "Only safeWriteSse should call res.write(");
  assert.match(srv, /res\.on\('error', \(\) => \{\}\)/);
});

test("Pass 25: Fast live-first TTS, raceAbort guards, on-demand AI re-probe, stall-reset watchdog & WS backpressure hardening", () => {
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");

  assert.match(srv, /function raceAbort/);
  assert.match(srv, /FRIDAY_TTS_DEFAULT_ENGINE/);
  assert.match(srv, /synthesizeLiveTts/);
  assert.match(srv, /process\.on\('unhandledRejection'/);

  assert.match(friday, /async function ensureBuiltInAiReady/);
  assert.match(friday, /armStallTimer/);
  assert.match(friday, /skipStream = false/);
  assert.match(friday, /liveWs\.bufferedAmount\s*>\s*512\s*\*\s*1024/);
});

test("Pass 26: FRIDAY code intelligence, 5-layer memory grouping & CS recall, fast low-thinking stream, comedic craft, and copyable code blocks", () => {
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const persona = fs.readFileSync(path.join(root, "friday-persona.js"), "utf8");
  const mem = require(path.join(root, "friday-memory.js"));
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const css = fs.readFileSync(path.join(root, "stationery.css"), "utf8");

  assert.match(persona, /COMEDIC TIMING & ANTI-CLICHÉ CRAFT/);
  assert.match(persona, /CODE & TECHNICAL GENIUS/);

  assert.equal(typeof mem.groupByLayer, "function");
  assert.equal(mem.inferLayer("Uses TypeScript and Node.js stack"), "DOMAIN");
  const relevant = mem.scoreAndSelectRelevant(
    "help me with cs os deadlock",
    ["Prefers direct feedback", "CS student taking OS this semester", "Likes iced coffee"],
    {},
    3
  );
  assert.equal(relevant[0].fact, "CS student taking OS this semester");
  const grouped = mem.groupByLayer(["Prefers iced coffee", "Uses React stack"], {});
  assert.equal(grouped.PERSONAL.length, 1);
  assert.equal(grouped.DOMAIN.length, 1);

  assert.match(srv, /const \{ groupByLayer \} = require\('\.\/friday-memory\.js'\)/);
  assert.match(srv, /CODE & TECHNICAL RIGOUR/);
  assert.match(srv, /ENERGY-AWARE & ACTIVE-RECALL COACHING/);
  assert.match(srv, /Always emit "reply" as the very first JSON key/);
  assert.match(srv, /const streamThinking = 'low'/);

  assert.match(friday, /function isTechnicalChatMessage/);
  assert.match(friday, /techFocusSnapshot:\s*true/);
  assert.match(friday, /memoryMeta:\s*readMemoryMeta\(\)/);
  assert.match(friday, /wireFridayCodeButtons/);
  assert.match(friday, /friday-code-copy/);
  assert.match(css, /\.friday-code-wrap/);
  assert.match(css, /\.friday-code-copy/);
});

test("Pass 27: Responsive 25ms VAD barge-in, anti-clipping DynamicsCompressor & turn gain fading, 2048 live WS inline VAD, and stale audio suppression", () => {
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  assert.match(friday, /function getVoiceLimiter/);
  assert.match(friday, /createDynamicsCompressor/);
  assert.match(friday, /function getActiveTurnGain/);
  assert.match(friday, /function duckVoiceOutput/);
  assert.match(friday, /function restoreVoiceOutput/);
  assert.match(friday, /function fadeAndDetachTurnGain/);
  assert.match(friday, /function computeDcCorrectedRmsFromBytes/);
  assert.match(friday, /function computeDcCorrectedRmsFloat/);
  assert.match(friday, /createScriptProcessor\(2048,\s*1,\s*1\)/);
  assert.match(friday, /liveBargeSuppressUntil/);
  assert.match(friday, /pollMs:\s*25/);
  assert.match(friday, /spikeFloor:\s*0\.085/);
  assert.match(friday, /analyser\.fftSize\s*=\s*512/);
});

test("Pass 28: Behavioral learning, hybrid semantic embeddings, two-pass sidecar streaming, AudioWorklet mic pipeline, and episodic open loops", () => {
  const mem = require(path.join(root, "friday-memory.js"));
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");

  assert.equal(typeof mem.expandSemanticTokens, "function");
  assert.equal(typeof mem.cosineSimilarity, "function");
  assert.equal(typeof mem.extractEpisodicDigest, "function");
  assert.equal(typeof mem.buildOpenLoops, "function");

  const semHits = mem.scoreAndSelectRelevant(
    "i am exhausted tonight",
    ["Prefers dark roast coffee", "Gets burnout when sleeping past 2am", "Likes minimalist notes"],
    {},
    3
  );
  assert.equal(semHits[0].fact, "Gets burnout when sleeping past 2am");
  assert.ok(Math.abs(mem.cosineSimilarity([1, 0], [1, 0]) - 1) < 1e-6);

  const vecHits = mem.scoreAndSelectRelevant(
    "random unrelated words",
    ["First note", "Second target note"],
    {},
    2,
    { queryVector: [1, 0], itemVectors: { "second target note": [1, 0], "first note": [0, 1] } }
  );
  assert.equal(vecHits[0].fact, "Second target note");

  const ep = mem.extractEpisodicDigest([
    { role: "user", text: "Can we plan my OS deadlock revision before Thursday?" },
    { role: "assistant", text: "Mapped three 40m blocks around Asr prayer." },
    { role: "user", text: "Sweet lock that in" }
  ], "2026-12-23", "OS Study");
  assert.ok(ep && ep.layer === "EPISODIC" && ep.fact.includes("2026-12-23"));

  const loops = mem.buildOpenLoops(
    { assessments: [{ title: "OS Midterm", subject: "CS301", date: "2026-12-28", done: false }], goals: [{ title: "Ship thesis", progress: 10 }] },
    [ep.fact],
    {},
    "2026-12-23"
  );
  assert.ok(loops.some((l) => l.kind === "episodic") && loops.some((l) => l.kind === "deadline"));

  assert.match(srv, /\/api\/friday\/embed/);
  assert.match(srv, /gemini-embedding-001/);
  assert.match(srv, /async function runSidecarExtraction/);
  assert.match(srv, /consumePureTextStream/);
  assert.match(srv, /event:\s*sidecar/);
  assert.match(srv, /behaviorProfile/);
  assert.match(srv, /openLoops/);

  assert.match(friday, /function recordProposalFeedback/);
  assert.match(friday, /function recordUndoFeedback/);
  assert.match(friday, /function summarizeBehaviorForPrompt/);
  assert.match(friday, /function requestEmbeddings/);
  assert.match(friday, /function warmEmbeddingsInBackground/);
  assert.match(friday, /async function createLiveMicWorkletNode/);
  assert.match(friday, /friday-mic-worklet/);
  assert.match(friday, /function recordEpisodicSessionMemory/);
  assert.match(friday, /drainSidecarInBackground/);
});

test("Pass 29: Continuous consciousness state (mindState/mindUpdate) and live situational app awareness across persona, server, Live WS, and nudges", () => {
  const persona = fs.readFileSync(path.join(root, "friday-persona.js"), "utf8");
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");

  assert.match(persona, /CONTINUOUS CONSCIOUSNESS & LIVE SITUATIONAL AWARENESS/);

  assert.match(srv, /FRIDAY continuous inner state/);
  assert.match(srv, /Live app & present-moment awareness/);
  assert.match(srv, /PRESENT-MOMENT CONSCIOUSNESS/);
  assert.match(srv, /mindUpdate:\s*\{/);
  assert.match(srv, /liveMind/);
  assert.match(srv, /liveMoment/);

  assert.match(friday, /function readConsciousMind/);
  assert.match(friday, /function applyMindUpdate/);
  assert.match(friday, /function captureLiveAwareness/);
  assert.match(friday, /function initLiveAwarenessObservers/);
  assert.match(friday, /function recordLiveEvent/);
  assert.match(friday, /hoursSinceLastChat/);
  assert.match(friday, /mind_concern_/);
  assert.match(friday, /night_guard_/);
});

test("Pass 30: Local vector memory, automated background cron alerts, SW periodicsync, and custom API workflow connectors", async () => {
  const mem = require("../friday-memory.js");
  const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");

  // 1. Local semantic hash vectors & instant cosine recall
  const vAuthA = mem.localSemanticVector("operating system deadlock semaphore mutex revision");
  const vAuthB = mem.localSemanticVector("cs301 midterm deadlock mutex study notes");
  const vUnrelated = mem.localSemanticVector("chocolate chip cookie baking recipe");
  assert.equal(vAuthA.length, 96);
  const simRelated = mem.cosineSimilarity(vAuthA, vAuthB);
  const simUnrelated = mem.cosineSimilarity(vAuthA, vUnrelated);
  assert.ok(simRelated > simUnrelated, `Expected related similarity (${simRelated}) > unrelated (${simUnrelated})`);

  const ranked = mem.scoreAndSelectRelevant(
    "deadlock semaphore",
    ["Chocolate chip cookie baking recipe", "CS301 midterm deadlock mutex notes"],
    {},
    2,
    {
      localQueryVector: vAuthA,
      localItemVectors: {
        "chocolate chip cookie baking recipe": vUnrelated,
        "cs301 midterm deadlock mutex notes": vAuthB
      }
    }
  );
  assert.equal(ranked[0].fact, "CS301 midterm deadlock mutex notes");

  // 2. Service worker background cron notifications & periodicsync
  assert.match(sw, /periodicsync/);
  assert.match(sw, /friday-cron-check/);
  assert.match(sw, /CRON_ALERT/);
  assert.match(sw, /notificationclick/);
  assert.match(sw, /OPEN_FRIDAY_TAB/);

  // 3. Server-side custom workflow connector proxy & SSRF IP validation
  assert.match(srv, /\/api\/friday\/connector\/run/);
  assert.match(srv, /function validateSafeConnectorUrl/);
  assert.match(srv, /function isPrivateOrReservedIp/);
  assert.match(srv, /Configured Custom Workflow Connectors/);

  // 4. Settings UI + client IndexedDB local vectors, crons, and connector triggers
  assert.match(html, /id="fridayVectorStatsMeta"/);
  assert.match(html, /id="fridayRunCronsNowBtn"/);
  assert.match(html, /id="fridayCronMorning"/);
  assert.match(html, /id="fridayConnectorForm"/);
  assert.match(friday, /diary75_local_vectors/);
  assert.match(friday, /async function hydrateLocalVectorStore/);
  assert.match(friday, /async function runFridayCronJobs/);
  assert.match(friday, /async function runWorkflowConnector/);
  assert.match(friday, /DIARY75Friday\.runConnector\s*=/);
  assert.match(friday, /DIARY75Friday\.runCronChecks\s*=/);
  assert.match(friday, /DIARY75Friday\.getLocalVectorStats\s*=/);
});

test("Pass 31: TTS timeout hardening, quota cooldowns, sentence chunking, clickable https links, and full timetable/flashcard context", () => {
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");

  // Server TTS model preference, quota-aware cooldowns, URL stripping, and Live timeouts
  assert.match(srv, /FRIDAY_TTS_PRIMARY_MODEL\s*=.*'gemini-3\.8-flash-lite-tts'/);
  assert.match(srv, /FRIDAY_TTS_FALLBACK_MODEL\s*=\s*'gemini-3\.8-flash-tts'/);
  assert.match(srv, /function recordTtsInteractionsDown\(isQuota = false\)/);
  assert.match(srv, /recordTtsInteractionsDown\(true\)/);
  assert.match(srv, /https\?:\\\/\\\/\[\^\\s\)\]\+/);
  assert.match(srv, /resolveLiveBritishVoice\(liveAi\)/);
  assert.match(srv, /firstChunkMs\s*=\s*5000/);

  // Client audio unlock, speech chunking, unary timeout margin, clickable links, and planner depth
  assert.match(friday, /function splitSpeechChunks\(text, maxLen = 240\)/);
  assert.match(friday, /splitSpeechChunks\(clean, 240\)/);
  assert.match(friday, /24000/);
  assert.match(friday, /createBuffer\(1,\s*1,\s*22050\)/);
  assert.match(friday, /target="_blank" rel="noopener noreferrer"/);
  assert.match(friday, /deck\|flashcard\|study\|timetable\|lecture/);
  assert.match(friday, /studyDecks:\s*\(extras\.studyDecks/);
  assert.match(friday, /timetable:\s*\(extras\.timetable/);
});

test("Pass 32: FRIDAY focus sprint actions, 1-tap retry, stream stop toggle, and active-recall intelligence", () => {
  const actions = require("../friday-actions.js");
  const persona = require("../friday-persona.js");
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(root, "stationery.css"), "utf8");

  // 1. Action validation for focus sprints
  const validFocus = actions.validatePlannerAction({ op: 'create', collection: 'focus', title: 'Midterm revision', minutes: 25 });
  assert.equal(validFocus.collection, 'focus');
  assert.equal(validFocus.title, 'Midterm revision');
  assert.equal(validFocus.minutes, 25);

  const clampedFocus = actions.validatePlannerAction({ op: 'create', collection: 'focus', minutes: 120 });
  assert.equal(clampedFocus.title, 'Focus sprint');
  assert.equal(clampedFocus.minutes, 90);

  // 2. Persona upgrades
  assert.match(persona.FRIDAY_PERSONA_CORE, /ACTIVE-RECALL & STUDY MASTERY/);
  assert.match(persona.FRIDAY_PERSONA_CORE, /COMEDIC TIMING & ANTI-CLICHÉ CRAFT/);
  assert.match(persona.FRIDAY_PERSONA_CORE, /todayIntention/);
  assert.match(persona.FRIDAY_PERSONA_CORE, /focusSessionsToday/);

  // 3. Server instructions & live WS tool declarations
  assert.match(srv, /`focus`\s*\(create:\s*title,\s*minutes\s*5-90/);
  assert.match(srv, /tasks \| events \| assessments \| goals \| workouts \| habits \| journal \| resources \| wellness \| timetable \| focus/);

  // 4. Client focus sprint trigger & UI stop/retry controls
  assert.match(html, /startFocusSprint:\(label,mins=25\)/);
  assert.match(html, /openFocusTimer\(label,'sprint','sprint',mins\)/);
  assert.match(friday, /retryBtn\.textContent\s*=\s*'↻ Retry'/);
  assert.match(friday, /button\.textContent\s*=\s*'■ Stop'/);
  assert.match(friday, /is-stopping/);
  assert.match(friday, /autoFocus = autoLogActions\.filter\(a => a\.collection === 'focus'\)/);
  assert.match(friday, /startFocusSprint\(sp\.title/);
  assert.match(css, /\.is-stopping/);
});

test("Pass 33: Visual consciousness radar (FRIDAY's Mind), multi-speed voice control, and voice wave equalizer", () => {
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(root, "stationery.css"), "utf8");

  // 1. Live visual consciousness card (Inner Radar)
  assert.match(html, /id="fridayMindCard"/);
  assert.match(html, /id="fridayMindBody"/);
  assert.match(html, /FRIDAY['’]s Mind/i);
  assert.match(html, /inner radar/i);
  assert.match(friday, /function renderFridayMind\(\)/);
  assert.match(friday, /Working Hypothesis/);
  assert.match(friday, /Quiet Watchdog/);
  assert.match(friday, /Noticed Patterns/);
  assert.match(friday, /friday-pulse-dot/);
  assert.match(css, /\.friday-mind-card/);
  assert.match(css, /\.friday-mind-label/);
  assert.match(css, /\.friday-pulse-dot/);

  // 2. Voice speed toggle (1.0x / 1.15x / 1.25x)
  assert.match(html, /id="fridayVoiceSpeedBtn"/);
  assert.match(friday, /function syncVoiceSpeedUI\(\)/);
  assert.match(friday, /fridayVoiceSpeedBtn/);
  assert.match(friday, /cur === 1\.0 \? 1\.15 : \(cur === 1\.15 \? 1\.25 : 1\.0\)/);
  assert.match(friday, /playbackRate/);
  assert.match(friday, /src\.playbackRate\.setValueAtTime\(rate, 0\)/);

  // 3. Animated 4-bar equalizer wave and speaking state synchronization
  assert.match(html, /id="fridayVoiceWave"/);
  assert.match(css, /\.friday-voice-wave/);
  assert.match(css, /@keyframes fridayWavePulse/);
  assert.match(friday, /function setSpeakingState\(speaking\)/);
  assert.match(friday, /wave\.hidden = !speaking/);
  assert.match(friday, /bar\.classList\.toggle\('is-speaking', Boolean\(speaking\)\)/);

  // 4. API surface on window.DIARY75Friday
  assert.match(friday, /renderMind:\s*\(\)\s*=>\s*renderFridayMind\(\)/);
  assert.match(friday, /getMind:\s*\(\)\s*=>\s*readConsciousMind\(\)/);
  assert.match(friday, /setVoiceSpeed:\s*\(rate\)/);
  assert.match(friday, /setSpeakingState:\s*\(speaking\)/);
  assert.match(friday, /isSpeaking:\s*\(\)\s*=>\s*isFridaySpeaking/);
});

test("Pass 34: Text decluttering, collapsible install/wake drawers, and laptop + Redmi 13 UI polish", () => {
  const freshHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const freshCss = fs.readFileSync(path.join(root, "stationery.css"), "utf8");

  // Unnecessary repetitive prose & expanded walls of text removed/collapsed
  for (const clutter of [
    "An open two-column journal spread",
    "Honest Android note",
    "Honest Windows note",
    "little reflections ♥",
    "Made for your next chapter."
  ]) {
    assert.equal(freshHtml.includes(clutter), false, `Found removed clutter phrase: ${clutter}`);
  }
  assert.match(freshHtml, /<details class="settings-drawer">\s*<summary>Redmi 13 &amp; Laptop install steps<\/summary>/);
  assert.match(freshHtml, /<details class="settings-drawer">\s*<summary>Wake links &amp; Worker origin<\/summary>/);

  // Laptop + Redmi 13 + Midnight polish rules present
  assert.match(freshCss, /\.cron-grid/);
  assert.match(freshCss, /\.quickform:not\(\.friday-composer\)/);
  assert.match(freshCss, /body:has\(#page-friday\.active\) \.friday-fab/);
  assert.match(freshCss, /html\[data-theme="midnight"\] \.install-step/);
});

test("Pass 35: Voice self-echo loop prevention, Studio TTS rate-limit cooldown, desktop FAB clearance, and calm chat UI", () => {
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const freshCss = fs.readFileSync(path.join(root, "stationery.css"), "utf8");
  const wrk = fs.readFileSync(path.join(root, "worker/index.js"), "utf8");

  // 1. Acoustic self-echo guard & duplicate voice submit prevention
  assert.match(friday, /function isLikelyFridaySelfEcho\(rawTranscript\)/);
  assert.match(friday, /function recordRecentFridaySpeech\(rawText\)/);
  assert.match(friday, /function pauseAllSpeechCapture\(\)/);
  assert.match(friday, /lastSubmittedVoicePrompt/);
  assert.match(friday, /lastFridaySpeechEndedAt >= 600/);

  // 2. Studio TTS 429 cooldown, model fallback on 429, larger Worker TTS chunks, and clean browser fallback speech
  assert.match(friday, /workerTtsRateLimitUntil/);
  assert.match(friday, /studio voice resting briefly/);
  assert.match(friday, /minBreakLen = lastServerStatus\?\.workerMode \? 140 : 12/);
  assert.doesNotMatch(friday, /\.replace\(\/\(\[\.\?!;–—\]\)\\s\*\/g,\s*'\$1 \.\. '\)/);
  assert.match(friday, /addEventListener\('voiceschanged', launchOnce/);
  assert.match(wrk, /checkAndBumpRate\(env, uid, 'speak', 120\)/);
  assert.match(wrk, /ttsFallbackModel !== ttsModelName && firstErr\?\.status !== 403\)/);

  // 3. Desktop Quick-Add FAB cleared out of sidebar footer and hidden on FRIDAY page
  assert.match(freshCss, /@media \(min-width: 901px\)[\s\S]*?\.quickadd-fab\s*\{\s*left:\s*268px;/);
  assert.match(freshCss, /body:has\(#page-friday\.active\) \.friday-fab,\s*body:has\(#page-friday\.active\) \.quickadd-fab/);
});

test("Pass 36: Optional integrations, debounced pending sync, mic prompt standby, and Gemini TTS do not emit false Non-healthy alerts", () => {
  const sm = require("../friday-self-model.js");
  const wrk = fs.readFileSync(path.join(root, "worker/index.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");

  // Worker /api/friday/speak returns empty fallbackReason instead of 'elevenlabs_not_configured'
  assert.match(wrk, /fallbackReason:\s*''/);
  assert.match(friday, /fallbackReason !== 'elevenlabs_not_configured'/);

  // Worker free mode + pending auto-sync + mic prompt + unlinked optional Google/connectors => zero Non-healthy alerts in prompt summary
  const workerModel = sm.buildSelfModel({
    online: true,
    backendChecked: true,
    backendOk: true,
    serverStatus: { configured: true, workerMode: true, streamingReady: true, ttsProvider: "gemini", ttsVoice: "Zephyr" },
    syncState: { signedIn: true, autoSync: true, pending: true, googleConnected: false },
    micPermission: "prompt",
    memoryStats: { count: 12, cap: 80 },
    swActive: true,
  });
  const capsById = Object.fromEntries(workerModel.operationalState.capabilities.map((c) => [c.id, c]));
  assert.equal(capsById.tts.status, sm.HEALTH_STATES.HEALTHY);
  assert.equal(capsById.sync.status, sm.HEALTH_STATES.HEALTHY);
  const summary = sm.summarizeSelfModelForPrompt(workerModel);
  assert.match(summary, /Non-healthy:\[none\]/);

  // Same-origin server with GEMINI_API_KEY and optional ElevenLabs omitted also stays HEALTHY for TTS
  const serverModel = sm.buildSelfModel({
    online: true,
    backendChecked: true,
    backendOk: true,
    serverStatus: { configured: true, streamingReady: true, liveVoiceReady: true, elevenLabsConfigured: false, ttsVoice: "Zephyr" },
    syncState: { signedIn: true, autoSync: true, googleConnected: false },
    micPermission: "prompt",
    memoryStats: { count: 10, cap: 80 },
    swActive: true,
  });
  const srvCaps = Object.fromEntries(serverModel.operationalState.capabilities.map((c) => [c.id, c]));
  assert.equal(srvCaps.tts.status, sm.HEALTH_STATES.HEALTHY);
  assert.match(sm.summarizeSelfModelForPrompt(serverModel), /Non-healthy:\[none\]/);
  assert.equal(sm.matchDiagnosticCommand("what's unconnected"), "system_status");

  // Mid-reply TTS stream tail fallback, voiceschanged cancel guard, and diaryConfirm priority
  assert.match(friday, /failedTailSegments/);
  assert.match(friday, /ttsSentenceQueueId !== capturedQueueId/);
  assert.match(friday, /window\.diaryConfirm/);
});

test("Pass 37: Voice timeout hardening, autonomous self-repair engine, and safe code-patch bridge", async () => {
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const wrk = fs.readFileSync(path.join(root, "worker/index.js"), "utf8");
  const sm = require("../friday-self-model.js");
  const persona = require("../friday-persona.js");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const bridge = await import("../scripts/friday-patch-bridge.mjs");

  // 1. Voice timeout hardening & engine defaults
  assert.match(srv, /FRIDAY_TTS_DEFAULT_ENGINE\s*=.*'interactions'/);
  assert.match(srv, /sendClientContent\(\{/);
  assert.match(srv, /turnComplete:\s*true/);
  assert.match(srv, /runGeminiTtsUnary\(firstTtsModel,\s*9500\)/);
  assert.match(wrk, /callInteractionsTts\(ttsModelName,\s*10500\)/);
  assert.match(friday, /const unarySegments = \(clean\.length > 260 && sharedAudioCtx\) \? splitSpeechChunks\(clean, 240\) : \[clean\]/);
  assert.match(friday, /consecutiveTtsFailures/);
  assert.match(friday, /lastAutoVoiceHealAt/);

  // 2. Diagnostic command matcher recognizes self-repair requests
  assert.equal(sm.matchDiagnosticCommand("fix yourself"), "self_repair");
  assert.equal(sm.matchDiagnosticCommand("repair yourself"), "self_repair");
  assert.equal(sm.matchDiagnosticCommand("auto-fix"), "self_repair");
  assert.equal(sm.matchDiagnosticCommand("fix friday"), "self_repair");
  assert.equal(sm.matchDiagnosticCommand("fix friday idk"), "self_repair");
  assert.equal(sm.matchDiagnosticCommand("can you fix yourself"), "self_repair");
  assert.equal(sm.matchDiagnosticCommand("fix the app"), "self_repair");
  assert.equal(sm.matchDiagnosticCommand("fix your voice"), "self_repair");
  assert.equal(sm.matchDiagnosticCommand("her voice keeps timing out"), "self_repair");
  assert.equal(sm.matchDiagnosticCommand("fix her voice"), "self_repair");
  assert.equal(sm.matchDiagnosticCommand("?", [{ role: "assistant", text: "Short answer? No. I'm an AI model running inside your browser tab—I don't have root access" }]), "self_repair");
  assert.match(persona.FRIDAY_PERSONA_CORE, /NO DEFEATIST REFUSALS/);
  assert.match(wrk, /NO DEFEATIST REFUSALS/);

  const repText = sm.formatSelfRepairReply({
    repaired: ["Cleared wedged speaking lock.", "Resumed suspended Web AudioContext."],
    verified: ["wsFallbackRate: 40% -> 0%"],
    pendingHuman: ["Microphone Access: PERMISSION REQUIRED"],
  });
  assert.match(repText, /Self-Repair Run Completed/);
  assert.match(repText, /Cleared wedged speaking lock/);
  assert.match(repText, /Microphone Access/);

  // 3. Server & Worker self-repair and self-patch draft endpoints
  assert.match(srv, /\/api\/friday\/self-repair/);
  assert.match(srv, /\/api\/friday\/self-patch\/draft/);
  assert.match(wrk, /isSelfRepairRoute/);
  assert.match(wrk, /isSelfPatchDraftRoute/);

  // 4. Client wiring & UI
  assert.match(friday, /async function runFridaySelfRepair/);
  assert.match(friday, /async function draftSelfPatch/);
  assert.match(friday, /data-self-action="auto-fix"/);
  assert.match(friday, /data-self-action="draft-patch"/);
  assert.match(friday, /buildBridgeCommandForPatch/);
  assert.match(friday, /window\.DIARY75Friday\.runSelfRepair/);

  // 5. Code-patch bridge safety verification
  assert.equal(typeof bridge.applyPatch, "function");
  assert.equal(typeof bridge.showStatus, "function");
  assert.equal(typeof bridge.showHelp, "function");

  // Dry run of a valid patch succeeds
  const dryPatch = {
    summary: "Test dry run patch",
    edits: [
      {
        file: "friday-self-model.js",
        search: "const SELF_MODEL_SCHEMA_VERSION = 1;",
        replace: "const SELF_MODEL_SCHEMA_VERSION = 1;",
      },
    ],
  };
  const dryRes = bridge.applyPatch(JSON.stringify(dryPatch), { dryRun: true });
  assert.equal(dryRes.ok, true);
  assert.equal(dryRes.dryRun, true);

  // Disallowed target file is rejected
  assert.throws(
    () => bridge.applyPatch(JSON.stringify({ summary: "bad", edits: [{ file: "package.json", search: "x", replace: "y" }] }), { dryRun: true }),
    /not in the allowed patchable file set/
  );

  // Path traversal is rejected
  assert.throws(
    () => bridge.applyPatch(JSON.stringify({ summary: "bad", edits: [{ file: "../../etc/passwd", search: "x", replace: "y" }] }), { dryRun: true }),
    /not in the allowed patchable file set/
  );
});

test("Pass 38: Inline approval bar, typed confirmation execution, Worker/server structured actions, TTS double-fetch guard, and no fake excuses", () => {
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const wrk = fs.readFileSync(path.join(root, "worker/index.js"), "utf8");
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const persona = require("../friday-persona.js");

  // 1. Client inline approval bar, conversational confirm/dismiss, skipConfirm, and data-changed event
  assert.match(friday, /function isProposalConfirmationMessage\(rawText\)/);
  assert.match(friday, /function isProposalDismissMessage\(rawText\)/);
  assert.match(friday, /function renderInlineProposalBar\(actions\)/);
  assert.match(friday, /friday-inline-approval/);
  assert.match(friday, /skipConfirm:\s*true/);
  assert.match(friday, /new CustomEvent\('diary75:data-changed'\)/);
  assert.match(css, /\.friday-inline-approval\b/);
  assert.match(css, /html\[data-theme="midnight"\] \.friday-inline-approval\b/);

  // 2. Chunked unary TTS does not fall through to a second full-length fetch after !playedAnyWav
  const ttsChunkIdx = friday.indexOf("if (unarySegments.length > 1 && sharedAudioCtx)");
  assert.ok(ttsChunkIdx > 0, "Expected chunked unary TTS block");
  const ttsChunkSlice = friday.slice(ttsChunkIdx, ttsChunkIdx + 5500);
  assert.match(ttsChunkSlice, /if \(!playedAnyWav\)/);
  assert.match(ttsChunkSlice, /speakBrowserFallback\(clean, finish, fallbackReason\)/);
  assert.match(ttsChunkSlice, /return;/);

  // 3. Worker structured action mode triggers on planner nouns & confirmations, not pure chat
  const modeFnMatch = wrk.match(/function shouldUseStructuredActionMode\(message\)\s*\{[\s\S]*?\n\}/);
  assert.ok(modeFnMatch, "Expected shouldUseStructuredActionMode in worker/index.js");
  const shouldUseStructuredActionMode = new Function(`return (${modeFnMatch[0]});`)();
  for (const msg of ["Add my tasks for this week", "Put my exam on Friday", "Make a study plan", "yes", "approve", "add them", "do it"]) {
    assert.equal(shouldUseStructuredActionMode(msg), true, `Expected structured mode for "${msg}"`);
  }
  assert.equal(shouldUseStructuredActionMode("Tell me something honest"), false);

  // 4. Worker responseSchema and sanitizeActions support expanded fields & up to 12 actions
  for (const field of ["weight", "progress", "water", "cards"]) {
    assert.match(wrk, new RegExp(`${field}:\\s*\\{`), `Expected ${field} in worker responseSchema`);
  }
  assert.match(wrk, /\.slice\(0,\s*12\)/);

  // 5. Server needsPlannerActions covers confirmation words and study plans
  for (const token of ["study plan", "yes", "approve", "do it", "add them", "save them"]) {
    assert.ok(srv.includes(token), `Expected "${token}" in server.js needsPlannerActions`);
  }

  // 6. Fake SQL / bridge / ElevenLabs excuses prohibited in persona and worker prompt
  assert.match(persona.FRIDAY_PERSONA_CORE, /NO FAKE SQL, BRIDGE, OR ELEVENLABS EXCUSES/);
  assert.match(wrk, /NO FAKE SQL, BRIDGE, OR ELEVENLABS EXCUSES/);
});

test("Pass 39: Worker supports image/file attachments up to 12MB with inlineData, UTF-8 text decode, and client JPEG compression", () => {
  const wrk = fs.readFileSync(path.join(root, "worker/index.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");

  // 1. Worker raises body limit for chat routes to 12MB and keeps non-chat routes tight at 180KB
  assert.match(wrk, /const maxBodyBytes = isChatRoute \? 12_000_000 : 180_000;/);
  assert.doesNotMatch(wrk, /rawText\.length > 90000/);

  // 2. Worker parses attachments into Gemini inlineData / UTF-8 text without Node Buffer
  assert.match(wrk, /function buildWorkerAttachmentParts\(rawAttachments\)/);
  assert.match(wrk, /inlineData:\s*\{\s*mimeType:/);
  assert.doesNotMatch(wrk, /\bBuffer\.from\b/);

  // 3. Worker routes attachments into both streaming and structured Gemini calls and forces structured mode
  assert.match(wrk, /attachmentParts\.length === 0/);
  assert.match(wrk, /parts:\s*userParts/);
  assert.match(wrk, /attachmentParts\.length > 0 \? 42000 : 26000/);

  // 4. Functional check of buildWorkerAttachmentParts
  const fnMatch = wrk.match(/function decodeBase64Utf8[\s\S]*?\nfunction buildWorkerAttachmentParts[\s\S]*?\n\}/);
  assert.ok(fnMatch, "Expected decodeBase64Utf8 and buildWorkerAttachmentParts");
  const buildWorkerAttachmentParts = new Function(`${fnMatch[0]}\nreturn buildWorkerAttachmentParts;`)();
  const sampleParts = buildWorkerAttachmentParts([
    { name: "timetable.jpg", mimeType: "image/jpeg", data: "aGVsbG8=" },
    { name: "syllabus.pdf", mimeType: "application/pdf", data: "JVBERi0xLjQ=" },
    { name: "notes.txt", mimeType: "text/plain", data: Buffer.from("Midterm Friday 9am").toString("base64") },
  ]);
  assert.equal(sampleParts.length, 3);
  assert.equal(sampleParts[0].inlineData.mimeType, "image/jpeg");
  assert.equal(sampleParts[1].inlineData.mimeType, "application/pdf");
  assert.match(sampleParts[2].text, /Midterm Friday 9am/);

  // 5. Client compresses screenshots/photos and guards combined payload size before sending
  assert.match(friday, /const maxW = 1280/);
  assert.match(friday, /b64\.length > 1_100_000/);
  assert.match(friday, /totalAttB64 > 10_500_000/);
});

test("Pass 40: Redesigned Focus Sanctuary, collectible SVG keepsakes, accurate focus/break counting, and FRIDAY awareness", () => {
  const core = require("../planner-core.js");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const persona = require("../friday-persona.js");
  const wrk = fs.readFileSync(path.join(root, "worker/index.js"), "utf8");

  // 1. Single-source-of-truth keepsake catalog & progress math
  assert.equal(core.FOCUS_REWARDS.length, 8);
  for (let i = 1; i < core.FOCUS_REWARDS.length; i++) {
    assert.ok(core.FOCUS_REWARDS[i].milestone > core.FOCUS_REWARDS[i - 1].milestone);
  }

  const p0 = core.computeFocusProgress({}, "2026-12-27");
  assert.equal(p0.todaySessions, 0);
  assert.equal(p0.totalSessions, 0);
  assert.equal(p0.streakDays, 0);
  assert.equal(p0.unlockedCount, 0);
  assert.equal(p0.next.id, "rosebud");
  assert.equal(p0.next.remaining, 1);

  const pMid = core.computeFocusProgress({ "2026-12-25": 2, "2026-12-26": 3, "2026-12-27": 1 }, "2026-12-27");
  assert.equal(pMid.todaySessions, 1);
  assert.equal(pMid.totalSessions, 6);
  assert.equal(pMid.totalMinutes, 150);
  assert.equal(pMid.streakDays, 3);
  assert.equal(pMid.unlockedCount, 3); // rosebud (1), teacup (3), waxseal (5)
  assert.equal(pMid.next.id, "bookmark");
  assert.equal(pMid.next.remaining, 4);

  const pYest = core.computeFocusProgress({ "2026-12-26": 2 }, "2026-12-27");
  assert.equal(pYest.streakDays, 1);

  const pAll = core.computeFocusProgress({ "2026-12-27": 62 }, "2026-12-27");
  assert.equal(pAll.unlockedCount, 8);
  assert.equal(pAll.next, null);

  // 2. Upgraded Focus Sanctuary UI & focus-vs-break tracking
  assert.match(html, /id="focusRingProgress"/);
  assert.match(html, /id="focusTabKeepsakes"/);
  assert.match(html, /id="focusKeepsakeGrid"/);
  assert.match(html, /id="focusExtendBtn"/);
  assert.match(html, /id="focusUnlockBanner"/);
  assert.match(html, /function keepsakeSvg\(/);
  assert.match(html, /focusKind==='focus'&&focusTotalSec>=10\*60/);
  assert.match(html, /diary75:focus-reward-unlocked/);
  assert.match(css, /\.focus-ring-progress/);
  assert.match(css, /\.keepsake-card\.is-pinned/);
  assert.match(css, /html\[data-theme="midnight"\] \.focus-ring-progress/);

  // 3. FRIDAY awareness across client context, analytics, persona, and Worker prompt
  assert.match(friday, /focusUnlockedRewards/);
  assert.match(friday, /focusNextReward/);
  assert.match(friday, /focusFeaturedReward/);
  assert.match(friday, /focusStreakDays/);
  assert.match(friday, /diary75:focus-reward-unlocked/);
  assert.match(persona.FRIDAY_PERSONA_CORE, /focusUnlockedRewards/);
  assert.match(wrk, /FOCUS KEEPSAKES AWARENESS/);
});

test("Pass 41: Customizable fullscreen Focus Sanctuary, layered soundscapes, celesta chime particles, and FRIDAY reward announcements", () => {
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");

  // 1. Custom duration controls, fullscreen sanctuary, floating sky decor, particles, upgraded soundscapes & chime
  assert.match(html, /id="focusCustomMinutes"/);
  assert.match(html, /id="focusCustomApply"/);
  assert.match(html, /function applyCustomFocusMinutes\(/);
  assert.match(html, /id="focusFullscreenBtn"/);
  assert.match(html, /function setFocusFullscreen\(/);
  assert.match(html, /class="focus-sky-decor"/);
  assert.match(html, /id="focusParticleLayer"/);
  assert.match(html, /function spawnRewardParticles\(/);
  assert.match(html, /id="focusTestChimeBtn"/);
  assert.match(html, /data-ambient="cafe"/);
  assert.match(html, /data-ambient="ocean"/);
  assert.match(html, /function makePinkNoiseBuffer\(/);
  assert.match(html, /function makeBrownNoiseBuffer\(/);
  assert.match(html, /1046\.50/);

  // 2. Fullscreen & particle/float styles with midnight theme support
  assert.match(css, /#focusModal\.is-fullscreen/);
  assert.match(css, /\.focus-particle\.is-petal/);
  assert.match(css, /@keyframes focusParticleBurst/);
  assert.match(css, /@keyframes focusFloatDrift/);
  assert.match(html, /id="focusFsModeBar"/);
  assert.match(html, /id="focusFsStartBtn"/);
  assert.match(html, /id="focusFsResetBtn"/);
  assert.match(html, /id="focusFsSettingsBtn"/);
  assert.match(html, /data-fs-mode="short"/);
  assert.match(html, /data-fs-mode="long"/);
  assert.match(css, /\.focus-modal\.is-fullscreen \.focus-fs-modes/);
  assert.match(css, /\.focus-modal\.is-fullscreen \.focus-fs-controls/);
  assert.match(html, /id="focusFsProgress"/);
  assert.match(css, /@keyframes focusSilkBreathe/);
  assert.match(css, /html\[data-theme="midnight"\] #focusModal\.is-fullscreen/);

  // 3. FRIDAY inner radar, context, thread summary, voice call greeting, and unlock announcements
  assert.match(friday, /lastRewardUnlocked/);
  assert.match(friday, /lastUnlockedReward/);
  assert.match(friday, /Focus keepsakes/);
  assert.match(friday, /New keepsake:/);
  assert.match(friday, /freshReward/);
  assert.match(friday, /Inner radar: recently unlocked focus keepsake/);
  assert.match(friday, /diary75:focus-reward-unlocked[\s\S]*?speakFridayReply\(spokenMsg/);
});

test("Pass 42: Zero-download Pinterest-style Gallery and enhanced Focus modal", () => {
  const gal = fs.readFileSync(path.join(root, "scrapbook.js"), "utf8");

  // 1. Gallery page, direct paste/URL/drop, albums, favorites, search, lightbox
  assert.match(html, /id="page-scrapbook"/);
  assert.match(html, /data-page="scrapbook"/);
  assert.match(html, /id="galDropZone"/);
  assert.match(html, /id="galUrlForm"/);
  assert.match(html, /id="galGrid"/);
  assert.match(html, /id="galLightbox"/);
  assert.match(html, /src="\.\/scrapbook\.js"/);
  assert.match(sw, /"\.\/scrapbook\.js"/);
  assert.match(gal, /DIARY75Gallery/);
  assert.match(gal, /diary75_gallery_v1/);
  assert.match(gal, /handlePaste/);
  assert.match(gal, /openLightbox/);
  assert.match(css, /\.gal-masonry/);
  assert.match(css, /\.gal-lightbox/);

  // 2. Focus modal upgrades: intention, today dots, eq bars, auto-fullscreen toggle, Spacebar shortcut
  assert.match(html, /id="focusIntentionInput"/);
  assert.match(html, /id="focusAutoFullscreen"/);
  assert.match(html, /id="focusTodayDots"/);
  assert.match(html, /id="focusTodayMins"/);
  assert.match(html, /class="focus-eq"/);
  assert.match(html, /e\.code==='Space'/);
  assert.match(css, /\.focus-today-dot\.is-filled/);
  assert.match(css, /@keyframes focusEqPulse/);
});

test("Pass 43: 75-Day Challenge tracker (Soft / Hard / Custom) with FRIDAY awareness", () => {
  const c75 = fs.readFileSync(path.join(root, "challenge75.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");

  assert.match(html, /id="page-challenge75"/);
  assert.match(html, /data-page="challenge75"/);
  assert.match(html, /id="c75Root"/);
  assert.match(html, /src="\.\/challenge75\.js"/);
  assert.match(sw, /"\.\/challenge75\.js"/);
  assert.match(c75, /DIARY75Challenge/);
  assert.match(c75, /75 Soft/);
  assert.match(c75, /75 Hard/);
  assert.match(c75, /Custom 75/);
  assert.match(c75, /waterTargetMl/);
  assert.match(c75, /openFocusTimer/);
  assert.match(c75, /diary75_challenge_photos_v1/);
  assert.match(css, /\.c75-stamp-grid/);
  assert.match(css, /\.c75-day-cell\.is-complete/);
  assert.match(html, /id="c75GlobalBanner"/);
  assert.match(html, /id="c75HomeTakeover"/);
  assert.match(c75, /syncTakeoverUI/);
  assert.match(c75, /c75ToggleActiveBtn/);
  assert.match(c75, /openOnLaunch/);
  assert.match(c75, /c75-nav-badge/);
  assert.match(css, /html\[data-challenge75="hard"\]/);
  assert.match(css, /\.c75-home-takeover/);
  assert.match(friday, /DIARY75Challenge\?\.getSummary/);
  assert.match(friday, /incompleteRules/);
});

test("Pass 44: Cross-feature 75 Challenge auto-checks, cloud sync, Gallery tags & density, and FRIDAY upgrades", () => {
  const c75 = fs.readFileSync(path.join(root, "challenge75.js"), "utf8");
  const gal = fs.readFileSync(path.join(root, "scrapbook.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");

  // 1. Auto-check workouts and focus reading/study sessions into 75 Challenge
  assert.match(c75, /function recordWorkout\(/);
  assert.match(c75, /function recordFocusCompletion\(/);
  assert.match(html, /DIARY75Challenge\?\.recordWorkout\?/);
  assert.match(html, /DIARY75Challenge\?\.recordFocusCompletion\?/);

  // 2. Cloud sync for 75 Challenge state & pinned Focus keepsake (photos remain device-only)
  assert.match(c75, /function exportState\(/);
  assert.match(c75, /function mergeRemoteState\(/);
  assert.match(html, /focusFeatured:readFeaturedKeepsake\(\)/);
  assert.match(html, /challenge75:window\.DIARY75Challenge\?\.exportState\?\.\(\)\|\|null/);
  assert.match(html, /DIARY75Challenge\.mergeRemoteState\(remote\.challenge75\)/);
  assert.match(html, /function setFeaturedKeepsake\(id\)\{[\s\S]*?markExtrasDirty\(\)/);

  // 3. Gallery tags & density switcher
  assert.match(html, /id="galDensityBar"/);
  assert.match(html, /data-gal-density="cozy"/);
  assert.match(html, /data-gal-density="balanced"/);
  assert.match(html, /data-gal-density="compact"/);
  assert.match(html, /id="galTagsBar"/);
  assert.match(html, /id="galLbTags"/);
  assert.match(gal, /function parseTags\(/);
  assert.match(gal, /diary75_gallery_density/);
  assert.match(css, /\.gal-masonry\[data-density="compact"\]/);
  assert.match(css, /\.gal-masonry\[data-density="cozy"\]/);
  assert.match(css, /\.gal-tags-bar/);

  // 4. FRIDAY mind card, voice call greeting, and rolling summary awareness for active 75 Challenge
  assert.match(friday, /live\.challenge75\?\.active/);
  assert.match(friday, /const activeC75 = callLiveCtx\.challenge75\?\.active/);
  assert.match(friday, /75 Challenge \(active\):/);
});

test("Pass 45: Project-wide reliability, sync UTF-8 limits, backup completeness, security hardening, SW 503 fallback, and real build check", () => {
  const fb = fs.readFileSync(path.join(root, "firebase-client.js"), "utf8");
  const friday = fs.readFileSync(path.join(root, "friday-client.js"), "utf8");
  const wp = fs.readFileSync(path.join(root, "weekly-planner.js"), "utf8");
  const srv = fs.readFileSync(path.join(root, "server.js"), "utf8");
  const wrk = fs.readFileSync(path.join(root, "worker/index.js"), "utf8");
  const gal = fs.readFileSync(path.join(root, "scrapbook.js"), "utf8");
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

  // 1. Real build script & valid UTF-8 README
  assert.equal(pkg.scripts.build, "node scripts/build-check.mjs");
  const readmeBuf = fs.readFileSync(path.join(root, "README.md"));
  assert.doesNotThrow(() => new TextDecoder("utf-8", { fatal: true }).decode(readmeBuf));

  // 2. Firebase UTF-8 extras byte limit, visionBoard data-URI trimming, active thread export, timer cleanup, PII redaction
  assert.match(fb, /utf8ByteLength\(serialized\) > EXTRAS_BYTE_LIMIT/);
  assert.match(fb, /payload\.visionBoard\.map/);
  assert.match(friday, /getActiveThreadId:\s*\(\)\s*=>\s*getActiveThreadId\(\)/);
  assert.match(html, /fridayActiveThread:window\.DIARY75Friday\?\.getActiveThreadId\?\.\(\)\|\|''/);
  assert.match(fb, /if \(syncTimer\) \{ clearTimeout\(syncTimer\); syncTimer = null; \}/);
  const hfErr = fb.slice(fb.indexOf("function handleFirestoreError"), fb.indexOf("async function testConnection"));
  assert.doesNotMatch(hfErr, /email:/);

  // 3. Full backup export/restore includes newer state and validates extras safely via cloneJson
  assert.match(html, /DIARY75Core\.cloneJson\(parsed\.extras,'backup extras'\)/);
  assert.match(html, /function exportData\(\)\{[\s\S]*?challenge75:/);
  assert.match(html, /function exportData\(\)\{[\s\S]*?focusFeatured:/);
  assert.match(html, /function exportData\(\)\{[\s\S]*?studyDecks:/);

  // 4. Weekly planner avoids double-rendering #weekGrid inside renderHome
  assert.match(wp, /function renderHomeWeekPreview\(\)/);
  assert.match(wp, /originalRenderHome\(\);\s*renderHomeWeekPreview\(\);/);

  // 5. SW returns 503 for uncached offline non-navigation assets instead of index.html
  const catchMatches = sw.match(/status:\s*503,\s*statusText:\s*"Offline"/g) || [];
  assert.ok(catchMatches.length >= 2, "Expected offline 503 fallback for JS/CSS and static assets");

  // 6. Security hardening: server static blocklist, Worker UTF-8 body cap & strict emailVerified, raster-only Gallery data URIs
  assert.match(srv, /\\\.git\|\\\.wrangler\|wrangler\\\.toml/);
  assert.match(wrk, /new TextEncoder\(\)\.encode\(rawText\)\.length/);
  assert.match(wrk, /identity\.users\[0\]\.emailVerified !== true/);
  assert.match(gal, /data:image\\\/\(\?:png\|jpe\?g\|webp\|gif\|avif\|bmp\);base64,/);
});

test("Pass 46: Editorial UI/UX refinement layer, grouped navigation, contrast tokens, mobile ergonomics, and preserved 2x4 weekly grid", () => {
  // 1. Grouped sidebar & mobile drawer navigation with every existing route preserved
  for (const grp of ["Planning", "Personal", "University", "Lifestyle", "Assistant"]) {
    assert.ok(html.includes(`<div class="nav-group-label">${grp}</div>`), `Missing sidebar group: ${grp}`);
  }
  assert.match(html, /class="mobile-drawer-group"/);
  for (const page of ["home", "week", "calendar", "journal", "uni", "goals", "workouts", "faith", "resources", "challenge75", "scrapbook", "friday", "settings"]) {
    assert.match(html, new RegExp(`data-page="${page}"`), `Missing nav route: ${page}`);
  }

  // 2. Editorial contrast tokens, subtle motion, and midnight theme parity
  assert.match(css, /--muted-label:\s*#765f6e/);
  assert.match(css, /\.nav button\.active::before/);
  assert.match(css, /@keyframes diaryPageIn/);
  assert.match(css, /overflow-x:\s*clip/);
  assert.match(css, /html\[data-theme="midnight"\]\s*\{[\s\S]*?--muted-label:/);

  // 3. Preserved non-negotiable 2x4 Weekly grid & Redmi 13 48px mobile touch targets
  assert.match(css, /\.weekgrid\s*\{\s*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(css, /\.mobilebar button\.active::before/);
  assert.match(css, /min-height:\s*48px/);
  assert.match(css, /max-height:\s*calc\(100dvh - 28px\)/);

  // 4. Reduced motion & Journal/FRIDAY readability
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /#page-journal \.journalentry p\s*\{[\s\S]*?max-width:\s*68ch/);
  assert.match(css, /\.friday-call-overlay\[data-call-state="listening"\]/);
});

test("Pass 47: Server-side GitHub authorization, isolated repair branches, protected-file locks, and PAT redaction", () => {
  const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
  const srv = read("server.js");
  const wrk = read("worker/index.js");
  const sm = read("friday-self-model.js");
  const cli = read("friday-client.js");
  const envEx = read(".env.example");
  const bridge = read("scripts/friday-patch-bridge.mjs");

  // 1. .env.example documents server-side GITHUB_TOKEN (empty) & target repo
  assert.match(envEx, /^GITHUB_TOKEN=\s*$/m);
  assert.match(envEx, /^GITHUB_REPO=hxnx444\/WEB-PLANNER$/m);

  // 2. All /api/friday/github/* routes verify Firebase auth and rate limits
  for (const route of [
    "app.get('/api/friday/github/status'",
    "app.get('/api/friday/github/tree'",
    "app.get('/api/friday/github/file'",
    "app.get('/api/friday/github/repairs'",
    "app.post('/api/friday/github/repair-branch'",
    "app.post('/api/friday/github/repairs/rollback'",
  ]) {
    const idx = srv.indexOf(route);
    assert.ok(idx > -1, `Missing server route: ${route}`);
    const slice = srv.slice(idx, idx + 320);
    assert.match(slice, /verifyFridayAuth\(req, res\)/, `${route} must verify Firebase auth`);
    assert.match(slice, /enforceApiRateLimit\(/, `${route} must enforce rate limit`);
  }

  // 3. Level 3 protections: no merge endpoint, protected Firebase files denied, isolated branch prefix enforced
  assert.doesNotMatch(srv, /\/api\/friday\/github\/merge/);
  assert.doesNotMatch(srv, /\/api\/friday\/github\/deploy/);
  assert.match(srv, /firestore\\\.rules/);
  assert.match(srv, /firebase-applet-config\\\.json/);
  assert.match(srv, /firebase-client\\\.js/);
  assert.match(srv, /const branchName = `friday\/\$\{repairId\}`/);
  assert.match(srv, /canMergeMain:\s*false/);
  assert.match(srv, /Refusing to delete a non-isolated branch/);

  // 4. Token redaction across server, worker, and client telemetry
  assert.match(srv, /cleanEnvSecret\('GITHUB_TOKEN'\)/);
  assert.match(srv, /github_pat_/);
  assert.match(wrk, /github_pat_/);
  assert.match(sm, /github_pat_/);

  // 5. Client status UI uses server endpoint strictly and never persists GITHUB_TOKEN in localStorage
  assert.match(cli, /doGet\(false, '\/api\/friday\/github\/status'\)/);
  assert.match(cli, /apiUrl\('\/api\/friday\/github\/repairs\/rollback'\)/);
  assert.match(cli, /data-self-action="check-github"/);
  assert.doesNotMatch(cli, /localStorage\.setItem\([^)]*GITHUB_TOKEN/);

  // 6. Local patch bridge excludes protected Firebase config & rules
  assert.doesNotMatch(bridge, /'firestore\.rules'/);
  assert.doesNotMatch(bridge, /'firebase-applet-config\.json'/);
  assert.doesNotMatch(bridge, /'firebase-client\.js'/);
});

test("Pass 48: Unified Cloudflare Worker routing for /api/friday/github/*, production owner enforcement, CORS, and server.js compatibility", async () => {
  const core = require("../planner-core.js");
  const { spawn } = require("node:child_process");
  const net = require("node:net");
  const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
  const srv = read("server.js");
  const cli = read("friday-client.js");
  const wrk = read("worker/index.js");
  const pages = read(".github/workflows/pages.yml");
  const dockerfile = read("Dockerfile");
  const dockerignore = read(".dockerignore");

  // 1. Unified routing: ALL FRIDAY endpoints (including /api/friday/github/*) route to Cloudflare Worker on Pages and same-origin on localhost
  const pagesOpts = { hostname: "hxnx444.github.io" };
  assert.equal(core.isGithubMaintenancePath, undefined);
  assert.equal(core.isGithubBackendOriginMissing, undefined);

  for (const endpoint of [
    "/api/friday/github/status",
    "/api/friday/github/tree",
    "/api/friday/github/file?path=index.html",
    "/api/friday/github/repairs",
    "/api/friday/github/repair-branch",
    "/api/friday/github/repairs/rollback",
    "/api/friday",
    "/api/friday/stream",
    "/api/friday/speak",
    "/api/friday/status",
    "/api/friday/embed",
    "/api/friday/self-repair",
  ]) {
    assert.equal(
      core.fridayApiUrl(endpoint, pagesOpts),
      `https://web-planner.hannahtag186.workers.dev${endpoint}`,
      `${endpoint} must route through Cloudflare Worker`
    );
  }

  assert.equal(core.fridayApiUrl("/api/friday/github/status", { hostname: "localhost" }), "/api/friday/github/status");

  // 2. Split-origin UI & workflow clutter removed; all six GitHub endpoints present in worker/index.js
  assert.doesNotMatch(html, /diary75-github-origin/);
  assert.doesNotMatch(html, /fridayGithubOriginInput/);
  assert.doesNotMatch(cli, /diary75_github_api_origin/);
  assert.doesNotMatch(cli, /isGithubBackendOriginMissing/);
  assert.doesNotMatch(pages, /DIARY75_GITHUB_ORIGIN/);
  for (const ghRoute of [
    "/api/friday/github/status",
    "/api/friday/github/tree",
    "/api/friday/github/file",
    "/api/friday/github/repairs",
    "/api/friday/github/repair-branch",
    "/api/friday/github/repairs/rollback",
  ]) {
    assert.ok(wrk.includes(ghRoute), `Worker must implement ${ghRoute}`);
  }

  // 3. Server Cloud Run hardening & Docker packaging checks
  assert.match(dockerfile, /FROM node:22-alpine/);
  assert.match(dockerfile, /ENV PORT=8080/);
  assert.match(dockerfile, /CMD \["node", "server\.js"\]/);
  assert.match(dockerignore, /^\.env$/m);
  assert.match(dockerignore, /^\.env\.\*$/m);
  assert.match(dockerignore, /^firebase-applet-config\.json$/m);
  assert.match(dockerignore, /^firestore\.rules$/m);
  assert.match(srv, /app\.set\('trust proxy', 1\);/);
  assert.match(srv, /const PORT = Number\(process\.env\.PORT\) \|\| 3000;/);
  assert.match(srv, /decoded\.email_verified !== true/);
  assert.match(srv, /function enforceGithubOwnerPolicy\(res\)/);
  assert.match(srv, /process\.on\('SIGTERM', \(\) => gracefulShutdown\('SIGTERM'\)\)/);
  for (const route of [
    "app.get('/api/friday/github/status'",
    "app.get('/api/friday/github/tree'",
    "app.get('/api/friday/github/file'",
    "app.get('/api/friday/github/repairs'",
    "app.post('/api/friday/github/repair-branch'",
    "app.post('/api/friday/github/repairs/rollback'",
  ]) {
    const idx = srv.indexOf(route);
    assert.ok(idx > -1);
    const slice = srv.slice(idx, idx + 320);
    assert.match(slice, /enforceGithubOwnerPolicy\(res\)/, `${route} must enforce production owner policy`);
  }

  // 4. Live Cloud Run runtime check: start server.js on ephemeral port, test /api/health, CORS, 401 auth gate, and SIGTERM clean exit
  const freePort = await new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const addr = probe.address();
      const p = addr && typeof addr === "object" ? addr.port : 0;
      probe.close((err) => (err ? reject(err) : resolve(p)));
    });
  });
  assert.ok(freePort > 0);

  const child = spawn(process.execPath, [path.join(root, "server.js")], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(freePort),
      ALLOWED_ORIGIN: "https://hxnx444.github.io",
      FRIDAY_OWNER_EMAIL: "owner@example.com",
      GITHUB_TOKEN: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  try {
    await new Promise((resolve, reject) => {
      let logs = "";
      const timer = setTimeout(() => reject(new Error(`Server boot timed out: ${logs}`)), 6000);
      const onData = (chunk) => {
        logs += chunk.toString();
        if (logs.includes("DIARY75 server running")) {
          clearTimeout(timer);
          resolve();
        }
      };
      child.stdout.on("data", onData);
      child.stderr.on("data", onData);
      child.once("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(`Server exited prematurely (${code}): ${logs}`));
      });
    });

    const baseUrl = `http://127.0.0.1:${freePort}`;
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);

    const preflightRes = await fetch(`${baseUrl}/api/friday/github/status`, {
      method: "OPTIONS",
      headers: { Origin: "https://hxnx444.github.io", "Access-Control-Request-Method": "GET" },
    });
    assert.equal(preflightRes.status, 204);
    assert.equal(preflightRes.headers.get("access-control-allow-origin"), "https://hxnx444.github.io");

    const evilRes = await fetch(`${baseUrl}/api/friday/github/status`, {
      headers: { Origin: "https://untrusted.example" },
    });
    assert.equal(evilRes.status, 403);
    const evilJson = await evilRes.json();
    assert.equal(evilJson.reason, "origin_not_allowed");

    const unauthRes = await fetch(`${baseUrl}/api/friday/github/status`, {
      headers: { Origin: "https://hxnx444.github.io" },
    });
    assert.equal(unauthRes.status, 401);
    const unauthBody = await unauthRes.text();
    assert.doesNotMatch(unauthBody, /github_pat_|ghp_|GITHUB_TOKEN/);

    const exitPromise = new Promise((resolve) => child.once("exit", (code) => resolve(code)));
    child.kill("SIGTERM");
    const exitCode = await exitPromise;
    assert.equal(exitCode, 0);
  } finally {
    if (child.exitCode === null) child.kill("SIGKILL");
  }
});
