const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("Editorial Pink: hearts wallpaper asset, SW cache, and Pages staging match", () => {
  assert.ok(fs.existsSync(path.join(root, "assets/pink-hearts-wallpaper.png")), "pink-hearts-wallpaper.png must exist in assets/");
  assert.ok(fs.existsSync(path.join(root, "desktop-os.js")), "desktop-os.js must exist");

  const sw = read("sw.js");
  assert.match(sw, /const CACHE = "diary75-shell-v74";/);
  assert.match(sw, /"\.\/desktop-os\.js"/);
  assert.match(sw, /"\.\/assets\/pink-hearts-wallpaper\.png"/);

  const pagesYml = read(".github/workflows/pages.yml");
  assert.match(pagesYml, /desktop-os\.js/);
});

test("Editorial Pink: slim sidebar, quick search, 2027 ring + FRIDAY check-in centerpiece, blush tokens, and no floating desktop chrome", () => {
  const html = read("index.html");
  const deskJs = read("desktop-os.js");
  const css = read("stationery.css");

  assert.match(html, /id="desktopWallpaperLayer"/);
  assert.match(html, /class="topbar"[\s\S]*hello hana[\s\S]*id="y2kLiveClock"/);
  assert.match(html, /class="topbar-tool ph-search-btn"[^>]*onclick="openGlobalSearch\(\)"/);
  assert.match(html, /id="desktopMusicWidget"/);
  assert.match(html, /id="yearRing2027Section"[\s\S]*id="homeFridayCheckinCard"[\s\S]*id="homeFridayForm"/);

  // Slim sidebar exposes new chapters alongside core planner
  for (const page of ["folder-work", "folder-projects", "folder-coding", "folder-future"]) {
    assert.match(html, new RegExp(`id="sidenav"[\\s\\S]*data-page="${page}"`), `Missing sidebar nav for: ${page}`);
  }

  // Workspace chapter sections
  for (const pageId of ["page-folder-work", "page-folder-projects", "page-folder-coding", "page-folder-apps", "page-folder-personal", "page-folder-future", "page-folder-ring2027"]) {
    assert.match(html, new RegExp(`id="${pageId}"`), `Missing workspace page: ${pageId}`);
  }

  // Floating desktop OS chrome removed
  assert.doesNotMatch(html, /id="desktopTaskbar"/);
  assert.doesNotMatch(html, /id="desktopStartMenu"/);
  assert.doesNotMatch(html, /id="desktopWindowStage"/);
  assert.doesNotMatch(deskJs, /desktop-os-world/);

  // Baby-pink blush styling & weekly 2x4 grid preserved
  assert.match(css, /html\.pink-editorial-world\[data-theme="blush"\]/);
  assert.match(css, /#FAD7E6/);
  assert.match(css, /#E11D48/);
  assert.doesNotMatch(css, /\.weekgrid[^{]*\{[^}]*grid-template-columns:\s*1fr/);
  assert.match(css, /html\.pink-editorial-world\[data-theme="blush"\]\s+\.weekgrid\s*\{[\s\S]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
});

test("Editorial Pink: curated projects and FRIDAY chapter navigation commands are wired cleanly", () => {
  const fc = read("friday-client.js");
  const deskJs = read("desktop-os.js");

  assert.doesNotMatch(fc, /desktopWindows:/);
  assert.match(fc, /window\.DIARY75Desktop\?\.executeCommand\?\.\(message\)/);
  assert.match(deskJs, /executeNaturalChapterCommand/);
  assert.match(deskJs, /navigateToChapter/);
  assert.match(deskJs, /Project DIARY75/);
  assert.match(deskJs, /Project AURA/);
});

test("Editorial Pink: inline Home FRIDAY replies, baby-pink intro, and zero-purple FRIDAY styling", () => {
  const html = read("index.html");
  const deskJs = read("desktop-os.js");
  const fc = read("friday-client.js");
  const css = read("stationery.css");

  assert.match(html, /id="homeFridayReplyBox"/);
  assert.match(html, /id="homeFridayReplyText"/);
  assert.match(html, /id="homeFridayProposalNote"/);
  assert.match(html, /window\.DIARY75Desktop\?\.askHomeFriday\?\.\('gameplan'\)/);

  assert.match(deskJs, /function askHomeFriday/);
  assert.match(deskJs, /function renderHomeFridayInline/);
  assert.match(deskJs, /askHomeFriday/);

  assert.match(fc, /askInline:\s*async/);
  assert.match(fc, /let inlineObserver = null/);
  assert.match(fc, /turnInline\?\.onStream\?\./);
  assert.match(fc, /turnInline\?\.onFinal\?\./);

  assert.match(css, /\.home-friday-reply\s*\{/);
  assert.match(css, /html\.pink-editorial-world\[data-theme="blush"\]\s+\.ph-intro\.y2k-intro\s*\{[\s\S]*#FAD7E6/);
  assert.match(css, /html\.pink-editorial-world\[data-theme="blush"\]\s+\.friday-context-card\s*\{[\s\S]*#FFF5F9/);
  assert.match(css, /html\.pink-editorial-world\[data-theme="blush"\]\s+\.friday-self-state\.s-permission\s*\{[\s\S]*#FFE8F0/);
});

test("Editorial Pink: startup wake choreography, monochrome SVG sidebar icons, and interactive 2027 Pearl Ring", () => {
  const html = read("index.html");
  const css = read("stationery.css");
  const deskJs = read("desktop-os.js");

  // Reworked intro & wake animation hooks + reduced motion safety
  assert.match(html, /id="phIntroSubtitle"/);
  assert.match(html, /function triggerStartupWake/);
  assert.match(html, /diary75-waking/);
  assert.match(css, /@keyframes phArchDraw/);
  assert.match(css, /@keyframes phCurtainOut/);
  assert.match(css, /@keyframes diary75WakeCard/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);

  // Clean monochrome SVG icons across sidebar & mobile drawer (no yellow briefcase emoji)
  assert.match(html, /id="sidenav"[\s\S]*<svg class="nav-svg"/);
  assert.match(html, /id="mobileDrawer"[\s\S]*<svg class="nav-svg"/);
  assert.doesNotMatch(html, /💼/);

  // Interactive Pearl Ring tooltips, per-area counters, and 6/6 day completion state
  assert.match(html, /showYrPearlTip/);
  assert.match(html, /is-complete-day/);
  assert.match(html, /· \$\{cnt\} lit/);

  // Home quick-ask chips rendered dynamically
  assert.match(html, /id="homeFridayQuickChips"/);
  assert.match(deskJs, /function renderHomeFridayQuickChips/);
  assert.match(deskJs, /function getChapterContextSummary/);
});

test("FRIDAY Intelligence: 2027 Pearl Ring completion actions, lifeChapterSummary, and wide Insights rail", () => {
  const actionsApi = require("../friday-actions.js");
  const fc = read("friday-client.js");
  const srv = read("server.js");
  const wrk = read("worker/index.js");
  const css = read("stationery.css");

  // Validate & apply yearRing complete action idempotently
  const validated = actionsApi.validatePlannerAction({ op: "complete", collection: "yearRing", id: "mind", title: "Uni & mind" });
  assert.equal(validated.op, "complete");
  assert.equal(validated.collection, "yearRing");

  const ringState = {
    updatedAt: 0,
    areas: [
      { id: "mind", name: "Uni & mind", color: "#FF78BA", dailyGoal: "15m review", yearGoal: "Honours" },
      { id: "body", name: "Body & care", color: "#EC407A", dailyGoal: "Walk 20m", yearGoal: "Strong" }
    ],
    ticks: []
  };
  const firstRun = actionsApi.applyYearRingActions(ringState, [validated], "2027-01-01");
  assert.equal(firstRun.changes.length, 1);
  assert.equal(firstRun.state.ticks.length, 1);
  assert.equal(firstRun.state.ticks[0].areaId, "mind");

  const dupRun = actionsApi.applyYearRingActions(firstRun.state, [{ op: "complete", collection: "yearRing", title: "Uni & mind" }], "2027-01-01");
  assert.equal(dupRun.changes.length, 0);
  assert.equal(dupRun.state.ticks.length, 1);

  // Client, Server, Worker & CSS wiring
  assert.match(fc, /function buildLifeChapterSummary/);
  assert.match(fc, /a\.collection === 'yearRing' && a\.op === 'complete'/);
  assert.match(fc, /syncWideSidePanel/);
  assert.match(srv, /lifeChapterSummary/);
  assert.match(srv, /`yearRing`/);
  assert.match(wrk, /'yearRing'/);
  assert.match(wrk, /lifeChapterSummary/);
  assert.match(css, /@media \(min-width: 1220px\)/);
});


