import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];

const readUtf8Strict = (relPath) => {
  const full = path.join(root, relPath);
  if (!fs.existsSync(full)) {
    errors.push(`Missing required file: ${relPath}`);
    return '';
  }
  const buf = fs.readFileSync(full);
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    if (text.includes('\uFFFD')) {
      errors.push(`File contains UTF-8 replacement character: ${relPath}`);
    }
    return text;
  } catch {
    errors.push(`File is not valid UTF-8: ${relPath}`);
    return '';
  }
};

const readJson = (relPath) => {
  const text = readUtf8Strict(relPath);
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (err) {
    errors.push(`Invalid JSON in ${relPath}: ${err.message}`);
    return null;
  }
};

const html = readUtf8Strict('index.html');
const css = readUtf8Strict('stationery.css');
const sw = readUtf8Strict('sw.js');
const readme = readUtf8Strict('README.md');
const pagesYml = readUtf8Strict('.github/workflows/pages.yml');
const manifest = readJson('manifest.json');
const pkg = readJson('package.json');
const meta = readJson('metadata.json');

if (html && !/<title>.*DIARY75.*<\/title>/i.test(html)) {
  errors.push('index.html is missing DIARY75 <title>.');
}
if (css && css.length < 1000) {
  errors.push('stationery.css appears unexpectedly empty.');
}
if (readme && !readme.includes('DIARY75')) {
  errors.push('README.md is missing DIARY75 heading.');
}

// Check SW cache version matches index.html reload guard
const swCacheMatch = sw.match(/const CACHE = "(diary75-shell-v(\d+))";/);
if (!swCacheMatch) {
  errors.push('sw.js is missing CACHE declaration.');
} else {
  const ver = `v${swCacheMatch[2]}`;
  if (!new RegExp(`diary75_sw_${ver}\\b`).test(html)) {
    errors.push(`index.html reload guard does not match sw.js version ${ver}.`);
  }
}

// Check every ./script referenced in index.html exists, is in sw.js CORE, and is staged in pages.yml
const scriptRefs = [...html.matchAll(/<script[^>]*src="\.\/([^"?]+)/g)].map((m) => m[1]);
for (const scriptFile of scriptRefs) {
  if (!fs.existsSync(path.join(root, scriptFile))) {
    errors.push(`index.html references missing script: ${scriptFile}`);
  }
  if (!sw.includes(`./${scriptFile}`)) {
    errors.push(`sw.js CORE is missing script referenced by index.html: ./${scriptFile}`);
  }
  if (pagesYml && !pagesYml.includes(scriptFile)) {
    errors.push(`.github/workflows/pages.yml does not stage script: ${scriptFile}`);
  }
}

// Check every asset in sw.js CORE exists on disk
const coreMatch = sw.match(/const CORE = \[([\s\S]*?)\];/);
if (coreMatch) {
  const entries = [...coreMatch[1].matchAll(/"(\.\/[^"]*)"/g)].map((m) => m[1]);
  for (const entry of entries) {
    if (entry === './') continue;
    const rel = entry.slice(2);
    if (!fs.existsSync(path.join(root, rel))) {
      errors.push(`sw.js CORE references missing file: ${entry}`);
    }
  }
} else {
  errors.push('Could not parse CORE array in sw.js.');
}

// Check manifest icons exist
if (manifest && Array.isArray(manifest.icons)) {
  for (const icon of manifest.icons) {
    const rel = String(icon?.src || '').replace(/^\.\//, '');
    if (!rel || !fs.existsSync(path.join(root, rel))) {
      errors.push(`manifest.json references missing icon: ${icon?.src}`);
    }
  }
}
if (manifest && Array.isArray(manifest.shortcuts)) {
  for (const sc of manifest.shortcuts) {
    for (const icon of sc.icons || []) {
      const rel = String(icon?.src || '').replace(/^\.\//, '');
      if (!rel || !fs.existsSync(path.join(root, rel))) {
        errors.push(`manifest.json shortcut references missing icon: ${icon?.src}`);
      }
    }
  }
}

// Quick scan to ensure no private secret prefixes leaked into shipped frontend scripts
const frontendFiles = [...new Set([...scriptRefs, 'index.html', 'sw.js', 'stationery.css'])];
const secretPattern = /\b(?:sk-[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{20,}|xoxb-[0-9A-Za-z-]{20,})\b/;
for (const f of frontendFiles) {
  const full = path.join(root, f);
  if (!fs.existsSync(full)) continue;
  const content = fs.readFileSync(full, 'utf8');
  if (secretPattern.test(content)) {
    errors.push(`Possible hardcoded private credential pattern detected in ${f}`);
  }
}

// Check package.json and metadata.json basic shape
if (pkg && !pkg.scripts?.start) errors.push('package.json is missing start script.');
if (meta && !meta.name) errors.push('metadata.json is missing name.');

if (errors.length) {
  console.error('DIARY75 build verification failed:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}

console.log(
  `DIARY75 build verification passed: ${scriptRefs.length} scripts, ` +
  `sw cache ${swCacheMatch[1]}, manifest icons OK, UTF-8 clean, no secret leaks.`
);
