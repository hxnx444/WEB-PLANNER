#!/usr/bin/env node
/**
 * DIARY75 FRIDAY Local Code-Patch Bridge
 *
 * Safe, approval-gated companion runner that applies FRIDAY-drafted patches to
 * the local workspace repository, verifies them with the automated test suite,
 * and automatically rolls back if tests or linter fail.
 *
 * Usage:
 *   node scripts/friday-patch-bridge.mjs apply <patch-file.json>
 *   node scripts/friday-patch-bridge.mjs verify
 *   node scripts/friday-patch-bridge.mjs status
 *   node scripts/friday-patch-bridge.mjs help
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const ALLOWED_FILES = new Set([
  'friday-client.js',
  'friday-self-model.js',
  'friday-persona.js',
  'friday-actions.js',
  'friday-memory.js',
  'server.js',
  'worker/index.js',
  'stationery.css',
  'index.html',
  'sw.js',
]);

function printBanner() {
  console.log('╭──────────────────────────────────────────────────╮');
  console.log('│  DIARY75 FRIDAY · Local Patch Bridge             │');
  console.log('│  Safe, verified repository self-healing engine   │');
  console.log('╰──────────────────────────────────────────────────╯');
}

function resolveTargetFile(relPath) {
  const norm = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  if (!ALLOWED_FILES.has(norm)) {
    throw new Error(`File "${norm}" is not in the allowed patchable file set.`);
  }
  const full = path.join(REPO_ROOT, norm);
  if (!full.startsWith(REPO_ROOT + path.sep)) {
    throw new Error(`Path traversal rejected for "${relPath}".`);
  }
  return { rel: norm, full };
}

function parsePatchFile(filePathOrJson) {
  let raw = '';
  if (fs.existsSync(filePathOrJson)) {
    raw = fs.readFileSync(filePathOrJson, 'utf8');
  } else if (filePathOrJson.startsWith('{')) {
    raw = filePathOrJson;
  } else {
    // Try resolving relative to repo root
    const cand = path.join(REPO_ROOT, filePathOrJson);
    if (fs.existsSync(cand)) raw = fs.readFileSync(cand, 'utf8');
    else throw new Error(`Patch file not found: ${filePathOrJson}`);
  }
  const data = JSON.parse(raw);
  if (!data || typeof data !== 'object') throw new Error('Invalid patch JSON.');
  if (!Array.isArray(data.edits) || data.edits.length === 0) {
    throw new Error('Patch contains no edits array.');
  }
  return data;
}

function runVerification(command = 'npm test && npm run lint') {
  console.log(`\n▶ Running verification suite: ${command}`);
  try {
    const out = execSync(command, {
      cwd: REPO_ROOT,
      stdio: 'pipe',
      encoding: 'utf8',
      env: { ...process.env, CI: 'true' },
    });
    console.log(out.slice(-800));
    return { ok: true };
  } catch (err) {
    const stdout = err.stdout ? String(err.stdout) : '';
    const stderr = err.stderr ? String(err.stderr) : '';
    return {
      ok: false,
      error: (stderr || stdout || err.message).slice(-1200),
    };
  }
}

export function applyPatch(filePathOrJson, { dryRun = false, autoVerify = true } = {}) {
  printBanner();
  const patch = parsePatchFile(filePathOrJson);
  console.log(`\nPatch Summary: ${patch.summary || patch.title || 'Untitled patch'}`);
  if (patch.rootCause) console.log(`Root cause:    ${patch.rootCause}`);
  console.log(`Edits count:   ${patch.edits.length}`);

  const staged = [];
  const backups = new Map();

  // 1. Validation pass: verify each search target exists uniquely
  for (let idx = 0; idx < patch.edits.length; idx++) {
    const edit = patch.edits[idx];
    const { rel, full } = resolveTargetFile(edit.file);
    if (!fs.existsSync(full)) {
      throw new Error(`Target file does not exist: ${rel}`);
    }
    const content = fs.readFileSync(full, 'utf8');
    const search = String(edit.search || '');
    const replace = String(edit.replace ?? '');
    if (!search) {
      throw new Error(`Edit #${idx + 1} on ${rel} has empty search target.`);
    }
    const occurrences = content.split(search).length - 1;
    if (occurrences === 0) {
      throw new Error(`Edit #${idx + 1} on ${rel}: search target not found in file.`);
    }
    if (occurrences > 1 && !edit.allowMultiple) {
      throw new Error(`Edit #${idx + 1} on ${rel}: search target matched ${occurrences} locations. Specify unique target.`);
    }
    staged.push({ rel, full, search, replace, rationale: edit.rationale || '' });
  }

  if (dryRun) {
    console.log('\n[Dry Run] All search targets validated successfully. No files modified.');
    return { ok: true, dryRun: true };
  }

  // 2. Application pass with backup creation
  try {
    for (const item of staged) {
      const orig = fs.readFileSync(item.full, 'utf8');
      if (!backups.has(item.full)) {
        const bakPath = `${item.full}.bak`;
        fs.writeFileSync(bakPath, orig, 'utf8');
        backups.set(item.full, { bakPath, orig });
      }
      const updated = orig.replace(item.search, item.replace);
      fs.writeFileSync(item.full, updated, 'utf8');
      console.log(`  ✓ Applied edit to ${item.rel}${item.rationale ? ` (${item.rationale})` : ''}`);
    }

    // 3. Verification pass
    if (autoVerify) {
      const verCmd = patch.verificationCommand || 'npm test && npm run lint';
      const verResult = runVerification(verCmd);
      if (!verResult.ok) {
        console.error('\n✖ Verification failed! Automatic rollback triggered.');
        console.error(verResult.error);
        // Rollback
        for (const [, b] of backups.entries()) {
          fs.writeFileSync(b.bakPath.replace(/\.bak$/, ''), b.orig, 'utf8');
          try { fs.unlinkSync(b.bakPath); } catch {}
        }
        console.log('↩ All files successfully rolled back from backups. Repository is untouched.');
        return { ok: false, rolledBack: true, error: verResult.error };
      }
      console.log('\n✔ Verification succeeded! Tests and linter passed cleanly.');
    }

    // Cleanup backups on verified success
    for (const [, b] of backups.entries()) {
      try { fs.unlinkSync(b.bakPath); } catch {}
    }

    console.log('\n★ Patch applied and verified successfully!');
    return { ok: true, editsCount: staged.length };
  } catch (err) {
    // Exception rollback
    for (const [, b] of backups.entries()) {
      try {
        fs.writeFileSync(b.bakPath.replace(/\.bak$/, ''), b.orig, 'utf8');
        fs.unlinkSync(b.bakPath);
      } catch {}
    }
    console.error(`\n✖ Patch application error: ${err.message}`);
    throw err;
  }
}

export function showStatus() {
  printBanner();
  console.log(`Repository root: ${REPO_ROOT}`);
  let gitStatus = 'git not available';
  try {
    gitStatus = execSync('git status --short', { cwd: REPO_ROOT, encoding: 'utf8' }).trim() || 'Working tree clean';
  } catch {}
  console.log(`Git status:\n  ${gitStatus.split('\n').join('\n  ')}`);
  const baks = [];
  for (const f of ALLOWED_FILES) {
    const p = path.join(REPO_ROOT, `${f}.bak`);
    if (fs.existsSync(p)) baks.push(f);
  }
  if (baks.length) {
    console.log(`\nWarning: Leftover .bak files detected: ${baks.join(', ')}`);
  } else {
    console.log('\nBackup state: Clean (0 .bak files)');
  }
}

export function showHelp() {
  printBanner();
  console.log(`
Usage:
  node scripts/friday-patch-bridge.mjs apply <patch.json> [--dry-run]
    Validates patch, modifies files, runs "npm test && npm run lint",
    and automatically rolls back if tests fail.

  node scripts/friday-patch-bridge.mjs verify
    Runs the repository verification test and lint suite directly.

  node scripts/friday-patch-bridge.mjs status
    Shows repository cleanliness and active backup files.

  node scripts/friday-patch-bridge.mjs help
    Shows this manual.

How it works with FRIDAY:
  1. In DIARY75 chat, say "fix yourself" or open System & Growth -> Upgrades.
  2. Click "Draft patch" or enter the issue you want fixed.
  3. FRIDAY drafts an inspectable code patch proposal with exact search/replace edits.
  4. Click "Download JSON" or "Copy CLI cmd".
  5. Run the command in your terminal. The bridge tests the fix and rolls back if broken.
`);
}

// CLI runner
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const [,, cmd, target, ...flags] = process.argv;
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
    showHelp();
    process.exit(0);
  }
  if (cmd === 'status') {
    showStatus();
    process.exit(0);
  }
  if (cmd === 'verify') {
    printBanner();
    const res = runVerification();
    process.exit(res.ok ? 0 : 1);
  }
  if (cmd === 'apply') {
    if (!target) {
      console.error('Error: specify a patch JSON file path to apply.');
      process.exit(1);
    }
    const dryRun = flags.includes('--dry-run');
    try {
      const res = applyPatch(target, { dryRun, autoVerify: true });
      process.exit(res.ok ? 0 : 1);
    } catch (err) {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
  }
  console.error(`Unknown command "${cmd}". Run "node scripts/friday-patch-bridge.mjs help"`);
  process.exit(1);
}
