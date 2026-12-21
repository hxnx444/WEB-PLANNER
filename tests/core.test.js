const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../planner-core.js");

test("local date formatting does not shift dates across UTC boundaries", () => {
  const date = new Date(2026, 11, 21, 0, 15);
  assert.equal(core.localDateString(date), "2026-12-21");
});
test("date parser rejects impossible and malformed dates", () => {
  assert.equal(core.parseLocalDate("2026-02-30"), null);
  assert.equal(core.parseLocalDate("21-12-2026"), null);
  assert.equal(core.parseLocalDate("2026-12-21").getDate(), 21);
});
test("week starts Monday and day arithmetic crosses month/year boundaries", () => {
  assert.equal(core.startOfLocalWeek("2026-12-21"), "2026-12-21");
  assert.equal(core.startOfLocalWeek("2026-12-27"), "2026-12-21");
  assert.equal(core.addLocalDays("2026-12-31", 1), "2027-01-01");
  assert.equal(core.addLocalDays("2027-01-01", -1), "2026-12-31");
});
test("backup validation fills missing collections without mutating source", () => {
  const source = { tasks: [{ id: "t1", title: "Read", done: false }] };
  const result = core.validateBackup(source);
  assert.equal(result.tasks.length, 1);
  assert.deepEqual(result.events, []);
  assert.deepEqual(source, {
    tasks: [{ id: "t1", title: "Read", done: false }],
  });
});
test("backup validation rejects malformed collections, missing IDs and duplicate IDs", () => {
  assert.throws(() => core.validateBackup({ tasks: {} }), /must be a list/);
  assert.throws(
    () => core.validateBackup({ tasks: [{ title: "No ID" }] }),
    /ID/,
  );
  assert.throws(
    () => core.validateBackup({ tasks: [{ id: "x" }, { id: "x" }] }),
    /Duplicate ID/,
  );
});
test("backup validation preserves safe nested values and rejects oversized fields", () => {
  const nested = {
    tasks: [
      {
        id: "x",
        details: { steps: ["read", { label: "revise" }], done: false },
      },
    ],
  };
  const result = core.validateBackup(nested);
  assert.deepEqual(result.tasks[0].details, nested.tasks[0].details);
  assert.notEqual(result.tasks[0].details, nested.tasks[0].details);
  assert.throws(
    () =>
      core.validateBackup({ tasks: [{ id: "x", notes: "a".repeat(250001) }] }),
    /too large/,
  );
});
test("JSON cloning rejects circular and prototype-pollution values", () => {
  const circular = {};
  circular.self = circular;
  assert.throws(() => core.cloneJson(circular), /circular reference/);
  const unsafe = JSON.parse('{"__proto__":{"polluted":true}}');
  assert.throws(() => core.cloneJson(unsafe), /unsafe field name/);
});
test("backup parser rejects invalid JSON and backups over 5 MB", () => {
  assert.throws(() => core.parseBackupText("{broken"), /valid JSON/);
  assert.throws(
    () => core.parseBackupText(" ".repeat(core.MAX_BACKUP_BYTES + 1)),
    /5 MB/,
  );
  assert.deepEqual(core.parseBackupText('{"tasks":[]}').tasks, []);
});

test("cloud merge keeps local-only items and prefers the newest version by timestamp", () => {
  const local = [
    { id: "same", title: "Local old", updatedAt: 10 },
    { id: "local-only", title: "Keep me", updatedAt: 20 },
  ];
  const cloud = [
    { id: "same", title: "Cloud newer", updatedAt: 11 },
    { id: "cloud-only", title: "Bring me", updatedAt: 5 },
  ];
  const merged = core.mergeByUpdatedAt(local, cloud);
  assert.equal(merged.find((x) => x.id === "same").title, "Cloud newer");
  assert.ok(merged.some((x) => x.id === "local-only"));
  assert.ok(merged.some((x) => x.id === "cloud-only"));
});
test("cloud merge does not replace a newer local version or mutate inputs", () => {
  const local = [{ id: "a", title: "Local", updatedAt: 30 }];
  const cloud = [{ id: "a", title: "Cloud", updatedAt: 20 }];
  assert.equal(core.mergeByUpdatedAt(local, cloud)[0].title, "Local");
  assert.equal(cloud[0].title, "Cloud");
});

test("backup validation rejects unsafe IDs that could break inline actions or Firestore paths", () => {
  assert.throws(
    () => core.validateBackup({ tasks: [{ id: "bad/segment" }] }),
    /invalid ID/,
  );
  assert.throws(
    () => core.validateBackup({ tasks: [{ id: "<script>" }] }),
    /invalid ID/,
  );
});
test("external resource links accept only HTTP and HTTPS protocols", () => {
  assert.equal(core.safeExternalUrl("javascript:alert(1)"), "");
  assert.equal(core.safeExternalUrl("data:text/html,hello"), "");
  assert.equal(
    core.safeExternalUrl("https://example.com/path"),
    "https://example.com/path",
  );
  assert.equal(core.safeExternalUrl("not a URL"), "");
});

test("sync reconciliation propagates a newer deletion over an older live cloud copy", () => {
  const result = core.resolveCollectionSync(
    [{ id: "gone", title: "Old", updatedAt: 10 }],
    [{ id: "gone", title: "Old", updatedAt: 10 }],
    { "tasks:gone": 20 },
    "tasks",
  );
  assert.deepEqual(result.items, []);
  assert.equal(result.tombstones["tasks:gone"], 20);
});
test("sync reconciliation preserves a newer edit over an older cloud deletion", () => {
  const result = core.resolveCollectionSync(
    [{ id: "keep", title: "New edit", updatedAt: 30 }],
    [{ id: "keep", _deleted: true, updatedAt: 20 }],
    {},
    "tasks",
  );
  assert.equal(result.items[0].title, "New edit");
  assert.equal(result.tombstones["tasks:keep"], undefined);
});
test("sync reconciliation accepts a newer cloud recreation after an older deletion", () => {
  const result = core.resolveCollectionSync(
    [],
    [{ id: "restore", title: "Restored", updatedAt: 40 }],
    { "tasks:restore": 30 },
    "tasks",
  );
  assert.equal(result.items[0].title, "Restored");
  assert.equal(result.tombstones["tasks:restore"], undefined);
});
test("sync reconciliation keeps independent collection tombstones intact", () => {
  const existing = { "tasks:a": 10, "events:b": 20 };

  const result = core.resolveCollectionSync([], [], existing, "tasks");

  assert.equal(result.tombstones["events:b"], 20);
  assert.equal(result.tombstones["tasks:a"], 10);
});
test("weekly planner renders seven days, a summary, and all three entry types", () => {
  const weekly = fs.readFileSync(
    path.join(__dirname, "..", "weekly-planner.js"),
    "utf8",
  );
  const html = fs.readFileSync(
    path.join(__dirname, "..", "index.html"),
    "utf8",
  );

  assert.match(html, /rel="stylesheet" href="\.\/stationery\.css"/);
  assert.match(weekly, /\[0,\s*1,\s*2,\s*3,\s*4,\s*5,\s*6\]\.map/);
  assert.match(weekly, /Weekly summary/);
  assert.match(weekly, /openModal\('task','\$\{date\}'\)/);
  assert.match(weekly, /openModal\('event','\$\{date\}'\)/);
  assert.match(weekly, /openModal\('assessment','\$\{date\}'\)/);
  assert.match(weekly, /data\.assessments\.filter/);
  assert.match(weekly, /\$\("homeWeek"\)\.innerHTML/);
  assert.match(weekly, /deleteItem\('assessments'/);
});
