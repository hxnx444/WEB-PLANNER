const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("Growth Engine: computeGrowthReview calculates grounded consistency, area breakdown, and 1% better steps", () => {
  const core = require("../planner-core.js");
  assert.equal(typeof core.computeGrowthReview, "function", "computeGrowthReview must be exported");

  // 1. Edge case: Empty / null data
  const emptyReview = core.computeGrowthReview({}, { today: "2027-01-08" });
  assert.equal(emptyReview.todayKey, "2027-01-08");
  assert.equal(emptyReview.consistencyScore7d, 0);
  assert.equal(emptyReview.consistencyScore30d, 0);
  assert.equal(emptyReview.streakDays, 0);
  assert.equal(emptyReview.focusMinutes7d, 0);
  assert.equal(emptyReview.tasksVelocity.completed, 0);
  assert.equal(emptyReview.tasksVelocity.rate, 0);
  assert.ok(emptyReview.onePercentStep.length > 5);
  assert.equal(emptyReview.coachingPrompts.length, 3);

  // 2. Realistic test data over 7 days
  const mockData = {
    tasks: [
      { id: "t1", title: "Study CS", date: "2027-01-08", done: true, completedAt: "2027-01-08T10:00:00Z" },
      { id: "t2", title: "Write essay", date: "2027-01-07", done: true, completedAt: "2027-01-07T14:00:00Z" },
      { id: "t3", title: "Review notes", date: "2027-01-06", done: false },
      { id: "t4", title: "Old task", date: "2026-12-01", done: true, completedAt: "2026-12-01T10:00:00Z" }
    ],
    focus: {
      "2027-01-08": 2, // 50 mins
      "2027-01-07": 1, // 25 mins
      "2027-01-05": 3  // 75 mins
    },
    workouts: [
      { id: "w1", date: "2027-01-06", type: "Pilates" }
    ],
    yearRing: {
      areas: [
        { id: "mind", name: "Uni & mind", dailyGoal: "15m review" },
        { id: "body", name: "Body & care", dailyGoal: "Walk 20m" },
        { id: "study", name: "Coding & craft", dailyGoal: "Write code" }
      ],
      ticks: [
        { areaId: "mind", date: "2027-01-08" },
        { areaId: "mind", date: "2027-01-07" },
        { areaId: "mind", date: "2027-01-06" },
        { areaId: "body", date: "2027-01-08" }
        // study has 0 ticks this week
      ]
    }
  };

  const review = core.computeGrowthReview(mockData, { today: "2027-01-08" });

  // Active dates in past 7 days (Jan 2 to Jan 8):
  // Jan 8: task t1, focus, ticks mind & body
  // Jan 7: task t2, focus, tick mind
  // Jan 6: workout w1, tick mind
  // Jan 5: focus
  // Total active days: 4 of 7 -> Math.round((4/7) * 100) = 57%
  assert.equal(review.activeDays7d, 4);
  assert.equal(review.consistencyScore7d, 57);

  // Consecutive streak: Jan 8, Jan 7, Jan 6, Jan 5 = 4 days
  assert.equal(review.streakDays, 4);

  // Focus minutes: (2 + 1 + 3) * 25 = 150m
  assert.equal(review.focusMinutes7d, 150);

  // Tasks velocity: 3 scheduled in 7d (t1, t2, t3), 2 completed -> 67%
  assert.equal(review.tasksVelocity.completed, 2);
  assert.equal(review.tasksVelocity.scheduled, 3);
  assert.equal(review.tasksVelocity.rate, 67);

  // Area breakdown
  assert.equal(review.strongestArea.id, "mind");
  assert.equal(review.neglectedArea.id, "study");
  assert.equal(review.neglectedArea.ticks7d, 0);

  // Since "study" has 0 ticks, 1% step targets "Coding & craft"
  assert.match(review.onePercentStep, /Coding & craft/);
  assert.equal(review.onePercentCategory, "area");

  // Coaching prompts
  assert.match(review.coachingPrompts[0], /Coding & craft/);
});

test("UI & Design: Baby pink default theme, clock preservation, Growth Hub, and mobile FAB clearance", () => {
  const html = read("index.html");
  const css = read("stationery.css");
  const deskJs = read("desktop-os.js");
  const fcJs = read("friday-client.js");

  // 1. Initial HTML theme flash prevention
  assert.match(html, /<html\s+lang="en"\s+data-theme="midnight"\s+class="pink-hour-world">/);
  assert.match(html, /document\.documentElement\.dataset\.theme='blush'/);
  assert.match(html, /<meta\s+name="theme-color"\s+content="#FAD7E6">/);

  // 2. Clock preservation in go(p)
  assert.match(html, /const clock=\$\('y2kLiveClock'\);/);
  assert.match(html, /const clockHtml=clock\?clock\.outerHTML:/);

  // 3. Growth & 1% Better Hub markup on Home page
  assert.match(html, /id="homeGrowthHub"/);
  assert.match(html, /id="hghStreakDays"/);
  assert.match(html, /id="hghConsistency7d"/);
  assert.match(html, /id="hghFocusMin"/);
  assert.match(html, /id="hghTasksRate"/);
  assert.match(html, /id="hghNeglectedArea"/);
  assert.match(html, /id="hghActionStep"/);
  assert.match(html, /id="hghActionPrimaryBtn"/);
  assert.match(html, /id="hghCoachBtn"/);
  assert.match(html, /id="hghAreaPills"/);

  // 4. CSS styling
  assert.match(css, /\.home-growth-hub\s*\{/);
  assert.match(css, /\.hgh-stat-val\s*\{/);
  assert.match(css, /\.hgh-area-item\s*\{/);
  assert.match(css, /\.hgh-area-btn\s*\{/);
  assert.match(css, /bottom:\s*calc\(76px\s*\+\s*env\(safe-area-inset-bottom/);

  // 5. Desktop-os wiring
  assert.match(html, /id="homeFridayDirectApproveBtn"/);
  assert.match(html, /id="washiStickerModal"/);
  assert.match(deskJs, /function renderHomeGrowthHub\(\)/);
  assert.match(deskJs, /function handleGrowthAction\(type\)/);
  assert.match(deskJs, /function toggleAreaFromHub/);
  assert.match(deskJs, /function approveHomeStagedActions/);
  assert.match(deskJs, /function playAudioBriefing/);
  assert.match(deskJs, /function openWashiModal/);
  assert.match(deskJs, /renderGrowthHub:\s*renderHomeGrowthHub/);
  assert.match(deskJs, /help me improve/);
  assert.match(deskJs, /1% better/);
  assert.match(deskJs, /grill me|quiz me|hold me accountable/);
  assert.match(deskJs, /cachedGrowthReview/);

  // 6. FRIDAY client context enrichment
  assert.match(fcJs, /growthReview:\s*growthReview|growthReview,/);

  // 7. Consistency honors journal and wellness logs and computes focus quality score
  const core = require("../planner-core.js");
  const journalData = {
    journal: [{ id: "j1", date: "2027-01-08", title: "Reflection" }],
    wellness: { "2027-01-07": { water: 5 } },
    focus: { "2027-01-08": 4 } // 100m focus
  };
  const journalReview = core.computeGrowthReview(journalData, { today: "2027-01-08" });
  assert.equal(journalReview.activeDays7d, 2);
  assert.equal(journalReview.consistencyScore7d, 29);
  assert.equal(journalReview.focusMinutes7d, 100);
  assert.equal(typeof journalReview.focusQualityScore, "number");
});

test("Bullet journal spreads & bug fixes: weekly spread, monthly spread, radial 31-day habit tracker, washi modal, briefing, and friday-client safety", () => {
  const html = read("index.html");
  const css = read("stationery.css");
  const weekJs = read("weekly-planner.js");
  const deskJs = read("desktop-os.js");
  const fcJs = read("friday-client.js");
  const c75Js = read("challenge75.js");

  // 1. friday-client buildLifeChapterSummary declares deskChap, fallbackWorkOpen, fallbackCodingOpen
  assert.match(fcJs, /const deskChap = window\.DIARY75Desktop\?\.getChapterContextSummary\?\.\(\)/);
  assert.match(fcJs, /const fallbackWorkOpen =/);
  assert.match(fcJs, /const fallbackCodingOpen =/);

  // 2. Washi modal has no stuck hidden attribute and actually applies CSS patterns + persists prefs
  assert.doesNotMatch(html, /id="washiStickerModal"[^>]*\bhidden\b/);
  assert.match(deskJs, /washiPattern:\s*'sakura'/);
  assert.match(deskJs, /html\.dataset\.washiPattern\s*=/);
  assert.match(deskJs, /m\.classList\.add\('show'\)/);
  assert.match(css, /html\[data-washi-pattern="gingham"\] \.washi-tape/);

  // 3. Audio briefing stop toggle & full staged action support
  assert.match(deskJs, /Stop Briefing/);
  assert.match(deskJs, /applyHabitActions/);
  assert.match(deskJs, /applyExtraActions/);

  // 4. Weekly Bullet Journal spread + view toggle keeping #weekGrid intact
  assert.match(html, /id="weekBujoSpread"/);
  assert.match(html, /id="weekViewBujoBtn"/);
  assert.match(html, /id="weekGrid"/);
  assert.match(weekJs, /bujo-habit-matrix/);
  assert.match(weekJs, /Small steps<br>make big dreams/);

  // 5. Monthly Bullet Journal spread + view toggle keeping #calendarGrid intact
  assert.match(html, /id="calendarBujoSpread"/);
  assert.match(html, /id="calViewBujoBtn"/);
  assert.match(html, /id="calendarGrid"/);
  assert.match(html, /function renderCalendarBujo\(/);
  assert.match(html, /bujo-botanical-jar/);

  // 6. Circular 31-day radial habit tracker on Track page + challenge75 water/read fix
  assert.match(html, /id="radialHabitTrackerCard"/);
  assert.match(html, /function renderRadialHabitTracker\(/);
  assert.match(html, /Our habits shape who we are\./);
  assert.match(c75Js, /log\.waterMl = wasDone \? 0/);
  assert.match(c75Js, /log\.pages = wasDone \? 0/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});

test("Smart quick-add & Growth Hub trends: parseQuickTaskInput, WoW deltas, 30d series, overdue count", () => {
  const core = require("../planner-core.js");
  assert.equal(typeof core.parseQuickTaskInput, "function", "parseQuickTaskInput must be exported");

  assert.equal(core.parseQuickTaskInput("   ", "2027-01-08"), null);

  const parsedHigh = core.parseQuickTaskInput("Study CS 4:30pm !high #uni", "2027-01-08");
  assert.equal(parsedHigh.title, "Study CS");
  assert.equal(parsedHigh.date, "2027-01-08");
  assert.equal(parsedHigh.time, "16:30");
  assert.equal(parsedHigh.priority, "High");
  assert.equal(parsedHigh.category, "Uni");

  const parsed24h = core.parseQuickTaskInput("Morning stretch 09:15 !low #health", "2027-01-08");
  assert.equal(parsed24h.title, "Morning stretch");
  assert.equal(parsed24h.time, "09:15");
  assert.equal(parsed24h.priority, "Low");
  assert.equal(parsed24h.category, "Wellness");

  const parsedNoon = core.parseQuickTaskInput("Team sync 12pm !med #work", "2027-01-08");
  assert.equal(parsedNoon.time, "12:00");
  assert.equal(parsedNoon.priority, "Medium");
  assert.equal(parsedNoon.category, "Work");

  const mockData = {
    tasks: [
      { id: "cur1", title: "Finish lab", date: "2027-01-08", done: true },
      { id: "cur2", title: "Overdue essay", date: "2027-01-02", done: false },
      { id: "prev1", title: "Prev task", date: "2026-12-30", done: true },
      { id: "old1", title: "Ancient task", date: "2026-12-20", done: false }
    ],
    focus: {
      "2027-01-08": 3, // 75m current week
      "2026-12-31": 1  // 25m previous week
    }
  };
  const review = core.computeGrowthReview(mockData, { today: "2027-01-08" });
  assert.ok(review.prevWeek && typeof review.prevWeek === "object");
  assert.equal(review.prevWeek.focusMinutes, 25);
  assert.equal(review.focusMinutes7d, 75);
  assert.equal(review.deltas.focusMinutes, 50);
  assert.equal(typeof review.deltas.consistency, "number");
  assert.equal(typeof review.deltas.tasksRate, "number");
  assert.ok(Array.isArray(review.dailySeries30d));
  assert.equal(review.dailySeries30d.length, 30);
  assert.equal(review.dailySeries30d[29].date, "2027-01-08");
  assert.equal(review.overdueTasksCount, 2);
  assert.ok(Array.isArray(review.slippedTasks) && review.slippedTasks.length >= 1);
});

test("Bullet-journal sync & backup, drag-and-drop, radial controls, and Weekly Review briefing wiring", () => {
  const html = read("index.html");
  const weekJs = read("weekly-planner.js");
  const deskJs = read("desktop-os.js");
  const css = read("stationery.css");

  // 1. Sync & backup for bujoWeekNotes, bujoMonth, bujoViews
  assert.match(html, /bujoWeekNotes/);
  assert.match(html, /bujoMonth/);
  assert.match(html, /bujoViews/);
  const exportMatches = html.match(/bujoWeekNotes/g) || [];
  assert.ok(exportMatches.length >= 4, "bujoWeekNotes must appear in exportData, importFile, and DIARY75Extras");

  // 2. Weekly spread smart quick-add and drag-and-drop
  assert.match(weekJs, /parseQuickTaskInput/);
  assert.match(weekJs, /data-drop-date="\$\{ds\}"/);
  assert.match(weekJs, /attachDragAndDrop\(bujoHost\)/);
  assert.match(weekJs, /markWeekExtrasSoon/);
  assert.match(css, /\.bujo-day-block\.is-drop-target/);

  // 3. Monthly smart quick-add placeholder and parsing
  assert.match(html, /Call mom 6pm !high/);
  assert.match(html, /markBujoExtrasSoon/);

  // 4. Radial 31-day habit tracker controls (inline rename, reorder, %, Home quick link)
  assert.match(html, /id="hghHabitRingBtn"/);
  assert.match(html, /function startRenameHabit\(/);
  assert.match(html, /function saveRenameHabit\(/);
  assert.match(html, /function moveHabitOrder\(/);
  assert.match(html, /radial-manage-list/);
  assert.doesNotMatch(html, /radial-tracker-svg\.is-celebrating \.radial-blossom ellipse/);
  assert.match(css, /\.radial-blossom-spin ellipse/);

  // 5. Growth Hub deltas, 30-day sparkline, and Weekly Review spoken briefing
  assert.match(html, /id="hghWeeklyReviewBtn"/);
  assert.match(html, /id="hghConsistencyDelta"/);
  assert.match(html, /id="hghFocusDelta"/);
  assert.match(html, /id="hghTasksDelta"/);
  assert.match(html, /id="hghTrend30d"/);
  assert.match(deskJs, /function playWeeklyReviewBriefing\(/);
  assert.match(deskJs, /function speakBriefingText\(/);
  assert.match(deskJs, /playWeeklyReviewBriefing,/);
  assert.match(deskJs, /hghTrend30d/);
  assert.match(css, /\.hgh-trend-bars/);
  assert.match(css, /\.hgh-stat-delta/);
});

test("UI cleanup, customizable spread goals, rotating habit ring, and cute stationery animations", () => {
  const html = read("index.html");
  const weekJs = read("weekly-planner.js");
  const css = read("stationery.css");

  // 1. Cleaned-up Week header Tools popover & collapsible radial habit manager
  assert.match(html, /class="bujo-tools-menu no-print"/);
  assert.match(html, /class="radial-manage-details"/);
  assert.match(html, /class="bujo-smart-hint"/);
  assert.match(weekJs, /class="bujo-smart-hint"/);

  // 2. Customizable weekly & monthly spread goals + cloud sync / backup
  assert.match(weekJs, /BUJO_WEEK_GOALS_KEY\s*=\s*"diary75_bujo_week_goals_v1"/);
  assert.match(weekJs, /window\.addBujoWeekGoal\s*=/);
  assert.match(weekJs, /window\.toggleBujoWeekGoal\s*=/);
  assert.match(weekJs, /window\.deleteBujoWeekGoal\s*=/);
  assert.match(weekJs, /window\.saveEditBujoWeekGoal\s*=/);
  assert.match(html, /function addBujoMonthGoal\(/);
  assert.match(html, /function toggleBujoMonthGoal\(/);
  assert.match(html, /function deleteBujoMonthGoal\(/);
  assert.match(html, /function saveEditBujoMonthGoal\(/);
  const wgMatches = html.match(/bujoWeekGoals/g) || [];
  assert.ok(wgMatches.length >= 4, "bujoWeekGoals must appear in exportData, importFile, and DIARY75Extras");

  // 3. Rotating & animated circular habit ring
  assert.match(html, /function spinRadialHabitRing\(/);
  assert.match(html, /function toggleRadialAmbientMotion\(/);
  assert.match(html, /function spawnCuteBurst\(/);
  assert.match(html, /class="radial-wheel-rotator"/);
  assert.match(html, /radial-float-sparkle/);
  assert.match(css, /@keyframes radialWheelSpin/);
  assert.match(css, /@keyframes radialBlossomFloat/);
  assert.match(css, /@keyframes radialBlossomTwist/);

  // 4. Cute stationery animations & reduced-motion safety
  assert.match(css, /@keyframes bujoSwayGentle/);
  assert.match(css, /@keyframes bujoTwinkle/);
  assert.match(css, /@keyframes bujoSteam/);
  assert.match(css, /@keyframes bujoBurstOut/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.radial-wheel-rotator\.is-spinning/);
});

test("Editorial Stationery Design System v2: calm tabbed Home, collapsible chapters, unified pages, and site-wide cute motion", () => {
  const html = read("index.html");
  const css = read("stationery.css");

  // 1. Calm tabbed Home screen (Today / Growth / Keepsakes / All) synced in bujoViews.home
  assert.match(html, /id="page-home"\s+data-home-view="today"/);
  assert.match(html, /id="homeViewTabs"/);
  assert.match(html, /data-home-tab="today"/);
  assert.match(html, /data-home-tab="growth"/);
  assert.match(html, /data-home-tab="keepsakes"/);
  assert.match(html, /data-home-tab="all"/);
  assert.match(html, /function setHomeViewMode\(/);
  assert.match(html, /bujoViews:\{home:getHomeViewMode\(\)/);
  assert.match(css, /#page-home\[data-home-view="today"\] #homeGrowthHub/);
  assert.match(css, /#page-home\[data-home-view="growth"\] #yearRing2027Section/);

  // 2. Collapsible sidebar chapter groups without breaking exact .nav-group-label markup
  assert.match(html, /function initCollapsibleNavGroups\(/);
  assert.match(html, /<div class="nav-group-label">Planning<\/div>/);
  assert.match(css, /\.nav-group-label\.is-interactive/);
  assert.match(css, /\.nav button\.nav-item-hidden/);

  // 3. Global cute celebration bursts & unified stationery card tokens
  assert.match(html, /function initGlobalCuteBursts\(/);
  assert.match(css, /--d75-radius-card:\s*20px/);
  assert.match(css, /--d75-ease-spring:/);
  assert.match(css, /#page-uni \.card/);
  assert.match(css, /@keyframes d75PageEnter/);
  assert.match(css, /@keyframes d75SoftRise/);
  assert.match(css, /\.home-collage-grid > \*:nth-child\(odd\):hover/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.page\.active/);
});

test("2027 Year Ring pearl growth, glow pulse, ripple, and clutter removal", () => {
  const html = read("index.html");
  const css = read("stationery.css");

  // 1. Pearl growth scale, glow pulse halo, expanding ripple & glint on #page-home .y2k-ring-showcase
  assert.match(html, /class="yr-pearl-ripple"/);
  assert.match(html, /class="yr-pearl-glint/);
  assert.match(html, /is-pearl-pulsing/);
  assert.match(html, /is-pearl-uncheck/);
  assert.match(css, /#page-home \.y2k-ring-showcase \.yr-dot\.is-filled\.yr-dot-pop/);
  assert.match(css, /@keyframes yrPearlGrow/);
  assert.match(css, /@keyframes yrPearlGlowHalo/);
  assert.match(css, /@keyframes yrPearlRipple/);
  assert.match(css, /@keyframes yrShowcaseGlow/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*#page-home \.y2k-ring-showcase \.yr-pearl-ripple/);

  // 2. Clutter removal: Growth Hub More menu, quiet collapsible Track checklist, calmer area row meta
  assert.match(html, /hgh-more-summary/);
  assert.match(html, /d75-quiet-drawer/);
  assert.match(html, /title="\$\{esc\(a\.name\)\}: \$\{esc\(a\.yearGoal\)\}"/);
});

test("Blush contrast & SVG regression: no black .ph-rhythm-ring-mini circle or dark --paper-warm leaks in Focus modal", () => {
  const css = read("stationery.css");

  assert.match(css, /html\.pink-editorial-world\[data-theme="blush"\][\s\S]*--paper-warm:\s*#FFF1F6;/);
  assert.match(css, /html\.pink-editorial-world\[data-theme="blush"\][\s\S]*--paper-card:\s*#FFF8FB;/);
  assert.match(css, /html\.pink-editorial-world\[data-theme="blush"\][\s\S]*--deep-rose:\s*#9F1239;/);
  assert.match(css, /\.ph-rhythm-ring-mini\s*\{[\s\S]*width:\s*22px;[\s\S]*height:\s*22px;/);
  assert.match(css, /\.ph-rhythm-ring-mini circle\s*\{[\s\S]*fill:\s*none;/);
  assert.match(css, /html\.pink-editorial-world\[data-theme="blush"\] \.focus-modal \.focus-ring-track\s*\{[\s\S]*fill:\s*#FFF2F7;/);
  assert.match(css, /html\.pink-editorial-world\[data-theme="blush"\] \.focus-modal \.focus-clock\s*\{[\s\S]*color:\s*#2D121D;/);

  // Separate Water chip (opens wellness check-in, not Focus Timer) + clean More tools drawer
  const html = read("index.html");
  assert.match(html, /id="phWaterChip"\s+onclick="openWaterCheckin\(\)"/);
  assert.match(html, /function openWaterCheckin\(/);
  assert.match(css, /#phLegacyDrawer \.quick-shelf\s*\{\s*display:\s*none;/);
  assert.match(css, /html\[data-home-layout="bento"\] #page-home\[data-home-view="all"\] \.home-aside > \.wellness-card\s*\{\s*grid-column:\s*1 \/ -1;/);

  // Streamlined Check-in drawer: hide duplicate widgets on Today, balanced 2-col check-in + prayer, auto-reveal on Keepsakes/All
  assert.match(html, /id="phLegacyToggle"[\s\S]*<span>Check-in<\/span>/);
  assert.match(html, /if\(safe==='keepsakes'\|\|safe==='all'\)\{\s*drawer\.hidden=false;/);
  assert.match(css, /#page-home\[data-home-view="today"\] #phLegacyDrawer \.home-bento-strip,[\s\S]*#page-home\[data-home-view="today"\] #phLegacyDrawer \.habits-card\s*\{\s*display:\s*none;/);
  assert.match(css, /#page-home\[data-home-view="today"\] #phLegacyDrawer \.home-aside\s*\{[\s\S]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\);/);
});

test("Unified one-page Home: merged Today's page, removed clutter strips/toggle row, upgraded Gentle check-in & Upcoming deadlines", () => {
  const html = read("index.html");
  const css = read("stationery.css");

  // Merged Today's page inside left workspace card
  assert.match(html, /class="y2k-win y2k-win-tasks y2k-win-today-merged"/);
  assert.match(html, /id="focusDate"/);
  assert.match(html, /id="dailyIntention"/);
  assert.match(html, /id="phRitualProgress"/);
  assert.match(html, /carryOverTodayTasks\(\)/);

  // Upgraded Gentle check-in & Upcoming deadlines directly on Home
  assert.match(html, /id="homeEssentialsRow"/);
  assert.match(html, /class="card wellness-card wellness-card-v2" id="wellnessCard"/);
  assert.match(html, /function stepWaterCup\(/);
  assert.match(html, /id="wellnessWaterBar"/);
  assert.match(html, /id="wellnessStatusLine"/);
  assert.match(html, /class="card upcoming-card upcoming-card-v2" id="homeUpcomingCard"/);
  assert.match(html, /id="upcomingCountBadge"/);
  assert.match(html, /upcoming-date-stamp/);
  assert.match(html, /upcoming-kind-pill/);
  assert.match(html, /upcoming-empty-v2/);

  // Removed clutter sections stay hidden across Home views
  assert.match(css, /#page-home \.ph-legacy-toggle-row,\s*#page-home #homeBentoStrip,\s*#page-home \.journal-cover,\s*#page-home \.home-aside\s*\{\s*display:\s*none !important;/);
  assert.match(css, /\.home-essentials-row\s*\{[\s\S]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\);/);
});

test("Editorial polish pass: soft veil backdrop controls, compact Year Ring, SVG droplets, upgraded task rows, and cleaned Customize modal", () => {
  const html = read("index.html");
  const css = read("stationery.css");

  // Backdrop softness preference & veil CSS
  assert.match(html, /data-home-backdrop="soft"/);
  assert.match(html, /data-home-backdrop="pure"/);
  assert.match(html, /data-home-backdrop="full"/);
  assert.match(html, /rootEl\.dataset\.backdrop=/);
  assert.match(css, /html\[data-backdrop="soft"\] \.desktop-wallpaper-layer\.wp-hearts/);

  // Compact Year Ring showcase & custom title hooked to merged Today's page
  assert.match(html, /id="todayMergedTitle"/);
  assert.match(html, /const mergedTitleEl=\$\('todayMergedTitle'\)/);
  assert.match(css, /#page-home \.y2k-ring-stage\s*\{\s*max-width:\s*292px;/);

  // Cleaned Customize modal (no dead removed card keys)
  const labelsMatch = html.match(/const HOME_CARD_LABELS=\{([\s\S]*?)\};/);
  assert.ok(labelsMatch, "HOME_CARD_LABELS should exist");
  assert.doesNotMatch(labelsMatch[1], /\b(bento|briefing|quick|faith|habits):/);

  // Crisp SVG water droplets & upgraded task rows with priority dot + Focus/Edit/Delete actions
  assert.match(html, /class="water-drop-svg"/);
  assert.match(html, /ph-priority-dot/);
  assert.match(html, /focusTask\('\$\{id\}'\)/);
  assert.match(css, /\.ph-ritual-row-v2\.is-done \.ph-ritual-text/);
  assert.match(css, /\.home-essentials-row:has\(> \[data-home-card\]\[hidden\]\)/);
});

test("App & FRIDAY UX upgrades: slim sidebar, 7-dot rhythm, task filters, inline edit/drag, starter chips, +Task action, and proposal cards", () => {
  const html = read("index.html");
  const css = read("stationery.css");
  const friday = read("friday-client.js");

  assert.match(html, /id="sidebarSlimBtn"/);
  assert.match(html, /function toggleSidebarSlim\(/);
  assert.match(css, /body\.sidebar-slim \.sidebar/);

  assert.match(html, /id="todayWeekRhythm"/);
  assert.match(html, /function renderTodayWeekRhythm\(/);
  assert.match(html, /id="phRitualFilterRow"/);
  assert.match(html, /function setPhRitualFilter\(/);
  assert.match(html, /function inlineEditRitual\(/);
  assert.match(html, /function onRitualDrop\(/);
  assert.match(html, /function continueHomeFridayChat\(/);

  assert.match(friday, /taskBtn\.textContent = '＋ Task'/);
  assert.match(friday, /friday-starter-row/);
  assert.match(friday, /proposal-card-v2/);
  assert.match(css, /\.friday-welcome-card/);
  assert.match(css, /\.proposal-op-pill/);
  assert.match(css, /\.page \.empty,\s*\.ph-empty-ritual/);
});

test("Final audit & FRIDAY 6-part upgrade: leopard-hearts full default, bug fixes, memory curation/decay, energyContext, conflict checks, and grouped memory UI", () => {
  const html = read("index.html");
  const css = read("stationery.css");
  const desk = read("desktop-os.js");
  const friday = read("friday-client.js");
  const persona = require("../friday-persona.js");
  const mem = require("../friday-memory.js");
  const srv = read("server.js");
  const worker = read("worker/index.js");

  // 1. Leopard-hearts full vibrancy default
  assert.match(html, /backdropMode:'full'/);
  assert.match(html, /rootEl\.dataset\.backdrop=layout\.backdropMode\|\|'full'/);
  assert.match(css, /html\[data-backdrop="full"\] \.desktop-wallpaper-layer\.wp-hearts,\s*html:not\(\[data-backdrop\]\) \.desktop-wallpaper-layer\.wp-hearts\s*\{\s*opacity:\s*0\.96;/);

  // 2. Audited bug fixes
  assert.match(html, /function inlineEditRitual[\s\S]*let closed=false;[\s\S]*if\(closed\)return;\s*closed=true;/);
  assert.match(html, /function addPinkHourRitual[\s\S]*parseQuickTaskInput[\s\S]*phRitualFilter==='done'/);
  assert.match(html, /function toggleTask[\s\S]*t\.updatedAt=Date\.now\(\)/);
  assert.match(desk, /cat === 'tasks'[\s\S]*setHomeViewMode\('today'\)/);

  // 3. FRIDAY Persona & Energy weighting
  assert.match(persona.FRIDAY_PERSONA_CORE, /PROACTIVE ENERGY CALIBRATION/);
  assert.match(persona.FRIDAY_PERSONA_CORE, /SHARP STRUCTURAL THINKING & VERDICT FIRST/);
  assert.match(friday, /energyContext/);
  assert.match(srv, /energyContext:/);
  assert.match(worker, /ENERGY CALIBRATION/);

  // 4. Smart Memory curation: pinned retention, transient decay (>5d), and urgent open loops
  const now = 1_800_000_000_000;
  const old = now - 6 * 86_400_000;
  const memRes = mem.applyUpdates(
    ["Pinned core preference", "Temporary sprint today check"],
    {
      "pinned core preference": { layer: "PERSONAL", updatedAt: old, pinned: true, explicit: true },
      "temporary sprint today check": { layer: "WORKING", updatedAt: old, explicit: false },
    },
    [],
    now,
    []
  );
  assert.ok(memRes.list.includes("Pinned core preference"));
  assert.ok(!memRes.list.includes("Temporary sprint today check"), "Stale transient working note should auto-decay into archive");
  assert.ok(memRes.archive.some((a) => a.fact === "Temporary sprint today check"));

  const urgentLoops = mem.buildOpenLoops(
    { assessments: [{ title: "Algorithms Exam", subject: "CS302", date: "2027-01-04", weight: 40, done: false }] },
    [],
    {},
    "2027-01-02"
  );
  assert.ok(urgentLoops.some((l) => l.kind === "deadline" && l.urgent === true && /in 2d/.test(l.text)));

  // 5. Schedule conflict detection & grouped editable memory UI
  assert.match(friday, /function analyzeProposalConflicts\(/);
  assert.match(friday, /proposal-conflict-banner/);
  assert.match(friday, /memory-groups-wrap/);
  assert.match(friday, /data-mem-pin/);
  assert.match(friday, /data-mem-edit/);
  assert.match(css, /@keyframes d75ModalBloom/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.memory-act-btn/);
});

test("Final sweep: collapsible Spaces drawer, 1-tap starter templates, inline script syntax, and live HTTP smoke checks", async () => {
  const vm = require("node:vm");
  const html = read("index.html");
  const css = read("stationery.css");

  // 1. Collapsible Spaces drawer & hidden legacy perf skip
  assert.match(html, /id="navSpacesDrawer"/);
  assert.match(html, /diary75_spaces_open_v1/);
  assert.match(html, /if\(legacyDrawer&&legacyDrawer\.hidden\)\{strip\.hidden=true;return;\}/);
  assert.match(css, /\.nav-spaces-summary/);

  // 2. 1-tap onboarding starter templates across Uni, Goals, Workouts & Resources
  assert.match(html, /function seedStarterAssessment\(/);
  assert.match(html, /function seedStarterGoal\(/);
  assert.match(html, /function seedStarterResource\(/);
  assert.match(html, /class="starter-empty-actions"/);
  assert.match(css, /\.starter-empty-btn\.is-primary/);
  assert.match(css, /#page-uni \.uni-group-head/);
  assert.match(css, /#page-resources \.resource-grid/);

  // 3. Validate inline <script> inside index.html parses cleanly with zero JS syntax errors
  const inlineScripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  assert.ok(inlineScripts.length >= 1, "index.html should contain inline app script");
  for (const code of inlineScripts) {
    new vm.Script(code);
  }

  // 4. Live Express HTTP smoke verification over ephemeral localhost port
  const { app } = require("../server.js");
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  try {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;
    const paths = [
      ["/", "text/html"],
      ["/stationery.css", "text/css"],
      ["/friday-client.js", "javascript"],
      ["/manifest.json", "json"],
      ["/sw.js", "javascript"],
      ["/assets/pink-hearts-wallpaper.png", "image/png"],
      ["/api/health", "application/json"],
      ["/api/friday/status", "application/json"],
    ];
    for (const [p, expectedType] of paths) {
      const resp = await fetch(base + p);
      assert.equal(resp.status, 200, `${p} should return HTTP 200`);
      const ct = resp.headers.get("content-type") || "";
      assert.match(ct, new RegExp(expectedType, "i"), `${p} content-type should match ${expectedType}`);
    }
    const health = await (await fetch(`${base}/api/health`)).json();
    assert.equal(health.ok, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Final polish pass: signature animations, focus-visible rings, BuJo swipe & Escape/slash ergonomics", () => {
  const html = read("index.html");
  const css = read("stationery.css");

  assert.match(html, /attachHorizontalSwipe\('weekBujoSpread'/);
  assert.match(html, /attachHorizontalSwipe\('calendarBujoSpread'/);
  assert.match(html, /closeHomeLayoutModal\(\);closeKeepsakeModal\(\)/);
  assert.match(html, /if\(e\.key==='\/'&&!e\.metaKey&&!e\.ctrlKey&&!e\.altKey\)/);
  assert.match(html, /e\.stopImmediatePropagation\(\)/);

  assert.match(css, /@keyframes d75SectionRise/);
  assert.match(css, /@keyframes d75WaterSplash/);
  assert.match(css, /@keyframes d75DrawerBloom/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /html\[data-motion="calm"\] #page-home\.active \.y2k-ring-showcase/);
  assert.match(css, /html\.pink-hour-world \.app > \.sidebar[\s\S]*position:\s*sticky/);
  assert.match(css, /html\.pink-editorial-world\[data-theme="blush"\] \.app\s*\{\s*grid-template-columns:\s*236px minmax\(0, 1fr\)/);
  assert.match(css, /body\.sidebar-slim \.app\s*\{\s*grid-template-columns:\s*72px minmax\(0, 1fr\) !important/);
  assert.match(css, /html\[data-theme="midnight"\] \.sidebar-music-mini/);
  assert.match(css, /\.d75-logo-svg/);
  assert.match(html, /class="d75-logo-svg d75-logo-intro"/);
  assert.match(html, /PH_INTRO_SKIP_PREF_KEY/);
  assert.match(html, /function hasSeenPinkHourIntro\(\)\{\s*return isIntroSkippedOnLaunch\(\);/);
  assert.match(html, /id="introPrefToggleBtn"/);
  assert.match(html, /class="y2k-circuit-web"/);
  assert.match(html, /class="cinema-reticle tl"/);
  assert.match(html, /class="cinema-scanline"/);
  assert.match(html, /class="cinema-shockwave s1"/);
  assert.match(html, /id="cinemaVoiceWave"/);
  assert.match(html, /function playIntroCrystalChime\(/);
  assert.match(html, /function speakIntroBrowserVoice\(/);
  assert.match(html, /function runIntroCinemaSequence\(/);
  assert.doesNotMatch(html, /id="phIntroTitle"/);
  assert.match(html, /__setCinemaVoiceBands/);
  assert.match(html, /All circuits lit\. Day/);
  assert.match(html, /9600\)\);/);
  assert.match(html, /tryCinemaWarpExit\(/);
  assert.match(html, /id="cinemaTapWhisper"/);
  assert.match(read("friday-client.js"), /speakIntroClip:/);
  assert.match(read("friday-client.js"), /prefetchIntroClip:/);
  assert.match(read("friday-client.js"), /isIntroClipPlaying:/);
  assert.match(html, /class="arch-draw-line d1"/);
  assert.match(css, /@keyframes archTraceIn/);
  assert.match(css, /@keyframes cinemaScanSweep/);
  assert.match(css, /@keyframes cinemaShockwaveRing/);
  assert.match(css, /@keyframes circuitTraceDraw/);
  assert.match(css, /@keyframes circuitPulseFlow/);
  assert.match(css, /@keyframes cinemaWaveBar/);
  assert.match(css, /\.cinema-voice-wave\.is-live-audio/);
  assert.match(css, /perspective:\s*1100px/);
  assert.match(css, /@keyframes introMoteFloat/);
});









