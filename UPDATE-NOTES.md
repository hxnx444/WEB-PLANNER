# DIARY75 update

## Included changes

- Refined the stationery stylesheet with the editorial pink journal visual system.
- Updated `weekly-planner.js` to render Monday–Sunday and a weekly summary in a compact two-column, four-row layout.
- Added quick Task, Event, and Uni deadline actions to each day card.
- Updated the Home weekly preview to show the current week and its summary, independently of the week selected on the weekly page.
- Added the stationery stylesheet to the service-worker app shell and bumped the cache version.
- Added tests for safe nested backup data and rejection of unsafe or circular JSON values.
- Added integration checks for the weekly layout, Home summary, entry actions, stylesheet, and offline app shell.

## Verification

- `npm.cmd test`: 41 tests passed.
- `node --check` across JavaScript files: passed.
- `git diff --check`: passed, with only harmless line-ending notices.

No Firebase project settings, user data, or Cloudflare secrets were changed.
