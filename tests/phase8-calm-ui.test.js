const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("Phase 8.1: Consolidated single topbar replaces stacked button rows and keeps insights sidebar collapsible", () => {
  const html = read("index.html");
  const css = read("stationery.css");

  assert.match(html, /class="friday-topbar"/);
  assert.match(html, /id="fridayMenu"/);
  assert.match(html, /id="fridaySideToggle"/);
  assert.match(html, /id="fridaySidePanel" hidden/);
  assert.match(html, /id="fridayAttachMenu"/);
  assert.match(html, /class="friday-composer-tools"/);
  assert.match(css, /\.friday-desk\.is-side-open/);
  assert.match(css, /\.friday-desk\[data-has-convo="true"\] #fridaySmartSuggestions/);
});

test("Phase 8.2: Pinned chats, Edit prompt, Regenerate with tone, and warm empty-chat greeting are wired cleanly", () => {
  const client = read("friday-client.js");

  assert.match(client, /function togglePinThread/);
  assert.match(client, /data-thread-pin/);
  assert.match(client, /friday-msg-edit-btn/);
  assert.match(client, /friday-tone-chip/);
  assert.match(client, /setDecisionMode\(modeKey\)/);
  assert.match(client, /initCalmUiControls/);

  // Guilt-inducing empty-chat openings are gone
  for (const harsh of ["zero workouts, nada", "giving us side-eye", "isn't ambition, it's clutter"]) {
    assert.equal(client.toLowerCase().includes(harsh.toLowerCase()), false, `Found harsh empty-chat phrase: ${harsh}`);
  }
});

test("Phase 8.3: High-contrast dark-slate code blocks improve legibility across light and dark modes", () => {
  const css = read("stationery.css");
  assert.match(css, /\.friday-code-wrap\s*\{[\s\S]*?#1b2029/);
  assert.match(css, /\.friday-code\s*\{[\s\S]*?#f3f0ea/);
});
