/* DIARY75 FRIDAY Toolkit — browser-side repo indexing, dependency tracing,
 * safe read-only virtual command runner, command risk classifier,
 * syllabus/.ics auto-drafter, weekly mood/pattern synthesizer, and dictation formatter.
 * Zero external dependencies; works in both browser (window.DIARY75FridayToolkit) and Node.
 */
(function (root) {
  'use strict';

  const IGNORE_PATH_RE = /(?:^|\/)(node_modules|\.git|dist|build|coverage|\.next|\.cache|__pycache__|vendor|\.venv|venv)(?:\/|$)/i;
  const IGNORE_FILE_RE = /(?:package-lock\.json|yarn\.lock|pnpm-lock\.yaml|\.min\.(?:js|css)|\.map$|\.(?:png|jpe?g|gif|webp|ico|svg|woff2?|ttf|eot|pdf|zip|tar|gz|mp3|mp4|wav|mov|bin|exe|dll|so|dylib|sqlite|db))$/i;
  const CODE_EXT_RE = /\.(?:js|mjs|cjs|jsx|ts|tsx|py|java|kt|go|rs|rb|php|c|cc|cpp|h|hpp|cs|sql|html?|css|scss|json|ya?ml|toml|md|sh|bash|ics|txt)$/i;

  const MAX_INDEX_FILES = 120;
  const MAX_FILE_CHARS = 18000;
  const MAX_TOTAL_CHARS = 240000;
  const MAX_SNIPPET_CHARS = 2600;

  function normPath(p) {
    return String(p || '')
      .replace(/\\/g, '/')
      .replace(/^\.\/+/, '')
      .replace(/^\/+/, '')
      .replace(/\/+/g, '/');
  }

  function resolveRelativePath(baseFile, rawRef, knownSet) {
    const ref = String(rawRef || '').split(/[?#]/)[0].trim();
    if (!ref || /^(?:https?:|data:|mailto:|node:|@)/i.test(ref)) return '';
    if (!ref.startsWith('.') && !ref.startsWith('/')) return '';
    const baseParts = normPath(baseFile).split('/');
    baseParts.pop();
    const refParts = ref.startsWith('/') ? ref.slice(1).split('/') : baseParts.concat(ref.split('/'));
    const out = [];
    for (const part of refParts) {
      if (!part || part === '.') continue;
      if (part === '..') out.pop();
      else out.push(part);
    }
    const base = out.join('/');
    const candidates = [
      base,
      `${base}.js`,
      `${base}.ts`,
      `${base}.tsx`,
      `${base}.jsx`,
      `${base}.mjs`,
      `${base}.py`,
      `${base}/index.js`,
      `${base}/index.ts`,
      `${base}/index.tsx`
    ];
    for (const c of candidates) {
      if (!knownSet || knownSet.has(c)) return c;
    }
    return base;
  }

  function parseCodeImports(code, filePath, knownSet = null) {
    const text = String(code || '');
    const ext = (String(filePath || '').match(/\.([^.]+)$/)?.[1] || '').toLowerCase();
    const found = new Set();

    if (['js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx'].includes(ext)) {
      const esRe = /\b(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g;
      const reqRe = /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
      const dynRe = /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
      for (const re of [esRe, reqRe, dynRe]) {
        let m;
        while ((m = re.exec(text)) !== null) {
          const raw = m[1];
          const resolved = resolveRelativePath(filePath, raw, knownSet);
          found.add(resolved || raw);
        }
      }
    } else if (ext === 'py') {
      const pyFrom = /^\s*from\s+([.\w]+)\s+import\b/gm;
      const pyImp = /^\s*import\s+([\w.,\s]+)/gm;
      let m;
      while ((m = pyFrom.exec(text)) !== null) found.add(m[1].trim());
      while ((m = pyImp.exec(text)) !== null) {
        m[1].split(',').forEach((seg) => {
          const name = seg.trim().split(/\s+as\s+/i)[0].trim();
          if (name) found.add(name);
        });
      }
    } else if (ext === 'html' || ext === 'htm') {
      const attrRe = /<(?:script|link)\b[^>]*(?:src|href)=['"]([^'"]+)['"]/gi;
      let m;
      while ((m = attrRe.exec(text)) !== null) {
        const raw = m[1];
        const resolved = resolveRelativePath(filePath, raw, knownSet);
        if (resolved) found.add(resolved);
      }
    }
    return [...found].slice(0, 40);
  }

  function extractSymbols(code, ext) {
    const text = String(code || '');
    const syms = new Set();
    const patterns = ext === 'py'
      ? [/^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)/gm, /^\s*class\s+([A-Za-z_]\w*)/gm]
      : [
          /\b(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g,
          /\b(?:export\s+)?class\s+([A-Za-z_$][\w$]*)/g,
          /\b(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/g
        ];
    for (const re of patterns) {
      let m;
      while ((m = re.exec(text)) !== null) {
        if (m[1] && m[1].length >= 2) syms.add(m[1]);
        if (syms.size >= 40) break;
      }
    }
    return [...syms];
  }

  function buildTreeString(paths, maxLines = 80) {
    const sorted = [...paths].sort();
    const lines = sorted.slice(0, maxLines).map((p) => {
      const depth = Math.max(0, p.split('/').length - 1);
      const name = p.split('/').pop();
      return `${'  '.repeat(Math.min(depth, 5))}${name}`;
    });
    if (sorted.length > maxLines) lines.push(`... (+${sorted.length - maxLines} more files)`);
    return lines.join('\n');
  }

  function buildRepoIndex(rawFiles = [], repoName = 'Indexed project') {
    const cleanFiles = [];
    let totalChars = 0;
    const seen = new Set();
    for (const f of rawFiles) {
      if (!f || !f.path) continue;
      const p = normPath(f.path);
      if (!p || seen.has(p) || IGNORE_PATH_RE.test(p) || IGNORE_FILE_RE.test(p)) continue;
      if (!CODE_EXT_RE.test(p)) continue;
      if (cleanFiles.length >= MAX_INDEX_FILES || totalChars >= MAX_TOTAL_CHARS) break;
      const rawContent = String(f.content || '');
      const sliceBudget = Math.min(MAX_FILE_CHARS, MAX_TOTAL_CHARS - totalChars);
      const content = rawContent.slice(0, sliceBudget);
      totalChars += content.length;
      seen.add(p);
      cleanFiles.push({ path: p, content, fullSize: rawContent.length });
    }

    const knownSet = new Set(cleanFiles.map((f) => f.path));
    const entries = cleanFiles.map((f) => {
      const ext = (f.path.match(/\.([^.]+)$/)?.[1] || '').toLowerCase();
      const imports = parseCodeImports(f.content, f.path, knownSet);
      const symbols = extractSymbols(f.content, ext);
      const lineCount = f.content ? f.content.split('\n').length : 0;
      return {
        path: f.path,
        ext,
        size: f.fullSize,
        lines: lineCount,
        imports,
        importedBy: [],
        symbols,
        snippet: f.content.slice(0, MAX_SNIPPET_CHARS)
      };
    });

    const byPath = new Map(entries.map((e) => [e.path, e]));
    for (const entry of entries) {
      for (const imp of entry.imports) {
        const target = byPath.get(imp);
        if (target && !target.importedBy.includes(entry.path)) {
          target.importedBy.push(entry.path);
        }
      }
    }

    return {
      name: String(repoName || 'Indexed project').slice(0, 80),
      indexedAt: Date.now(),
      fileCount: entries.length,
      totalBytes: totalChars,
      tree: buildTreeString(entries.map((e) => e.path)),
      files: entries
    };
  }

  function queryRepoIndex(index, query = '', maxFiles = 4) {
    if (!index || !Array.isArray(index.files) || !index.files.length) return [];
    const tokens = [...new Set(
      String(query || '')
        .toLowerCase()
        .replace(/[^a-z0-9_./-]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length >= 2 && !/^(the|and|for|with|that|this|what|how|why|can|you|my|in|on|of|to|is|it|fix|bug|code|file|repo)$/.test(t))
    )];
    if (!tokens.length) {
      return [`[Repo "${index.name}" · ${index.fileCount} files]\nTree:\n${String(index.tree || '').slice(0, 900)}`];
    }

    const scored = [];
    const hitMap = new Map();
    for (const f of index.files) {
      let score = 0;
      const pLow = f.path.toLowerCase();
      const baseLow = pLow.split('/').pop();
      const symLow = (f.symbols || []).map((s) => s.toLowerCase());
      const snipLow = (f.snippet || '').toLowerCase();
      for (const tok of tokens) {
        if (baseLow === tok || pLow === tok) score += 10;
        else if (pLow.includes(tok)) score += 4.5;
        if (symLow.some((s) => s === tok)) score += 6;
        else if (symLow.some((s) => s.includes(tok))) score += 3;
        if (snipLow.includes(tok)) score += 1.5;
      }
      if (score > 0) {
        scored.push({ file: f, score });
        hitMap.set(f.path, score);
      }
    }

    // Boost direct dependency neighbors (multi-file bug tracing!)
    const byPath = new Map(index.files.map((f) => [f.path, f]));
    for (const item of [...scored]) {
      for (const neighbor of [...(item.file.imports || []), ...(item.file.importedBy || [])]) {
        const nf = byPath.get(neighbor);
        if (!nf) continue;
        const boost = Math.min(2.5, item.score * 0.25);
        if (hitMap.has(neighbor)) {
          const ex = scored.find((s) => s.file.path === neighbor);
          if (ex) ex.score += boost;
        } else {
          hitMap.set(neighbor, boost);
          scored.push({ file: nf, score: boost });
        }
      }
    }

    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, maxFiles);
    if (!top.length) {
      return [`[Repo "${index.name}" · ${index.fileCount} files]\nTree:\n${String(index.tree || '').slice(0, 700)}`];
    }

    return top.map(({ file }) => {
      const deps = [
        file.imports?.length ? `imports: ${file.imports.slice(0, 6).join(', ')}` : '',
        file.importedBy?.length ? `importedBy: ${file.importedBy.slice(0, 6).join(', ')}` : ''
      ].filter(Boolean).join(' | ');
      const sym = file.symbols?.length ? `symbols: ${file.symbols.slice(0, 10).join(', ')}` : '';
      return `[Repo File: ${file.path} (${file.lines} lines)${deps ? ` · ${deps}` : ''}${sym ? ` · ${sym}` : ''}]\n${String(file.snippet || '').slice(0, 1100)}`;
    });
  }

  function classifyShellCommand(cmd = '') {
    const raw = String(cmd || '').trim();
    if (!raw) return { level: 'safe', label: 'EMPTY', reasons: [], isVirtualRepoCmd: false };

    const dangerRules = [
      [/\brm\s+(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r|--recursive\s+--force)\b/i, 'Recursive force delete (rm -rf)'],
      [/\bsudo\b/i, 'Elevated privileges (sudo)'],
      [/\b(mkfs|fdisk|dd\s+if=)/i, 'Low-level disk write command'],
      [/\bchmod\s+(-R\s+)?777\b/i, 'World-writable permissions (chmod 777)'],
      [/\b(curl|wget)\b[^|]*\|\s*(ba)?sh\b/i, 'Remote script piped straight to shell'],
      [/\bgit\s+(push\s+.*(--force|-f)\b|reset\s+--hard\b|clean\s+-fd)/i, 'Destructive Git history/file operation'],
      [/\b(DROP\s+(TABLE|DATABASE)|TRUNCATE\s+TABLE)\b/i, 'Destructive SQL statement'],
      [/\bDELETE\s+FROM\s+\w+\s*(;|$)/i, 'Unscoped SQL DELETE without WHERE']
    ];
    const reasons = [];
    for (const [re, msg] of dangerRules) {
      if (re.test(raw)) reasons.push(msg);
    }
    if (reasons.length) {
      return { level: 'danger', label: 'DESTRUCTIVE — REVIEW CAREFULLY', reasons, isVirtualRepoCmd: false };
    }

    const firstToken = raw.split(/\s+/)[0].toLowerCase();
    const hasChain = /[;&|`]|>\s*\S|\$\(/.test(raw);
    const virtualAllow = new Set(['ls', 'tree', 'cat', 'grep', 'find', 'wc', 'deps']);
    if (!hasChain && virtualAllow.has(firstToken) && !raw.includes('\n')) {
      return {
        level: 'safe',
        label: 'SAFE READ-ONLY',
        reasons: ['Read-only inspection command (can preview on indexed repo)'],
        isVirtualRepoCmd: true
      };
    }

    const safeReadOnly = new Set(['pwd', 'whoami', 'date', 'echo', 'head', 'tail', 'stat']);
    if (!hasChain && (safeReadOnly.has(firstToken) || /^git\s+(status|diff|log|branch)\b/i.test(raw))) {
      return { level: 'safe', label: 'SAFE READ-ONLY', reasons: [], isVirtualRepoCmd: false };
    }

    const cautionReasons = [];
    if (/\b(npm|pnpm|yarn)\s+(install|i|add|remove|uninstall|publish)\b|\bpip\s+install\b/i.test(raw)) {
      cautionReasons.push('Modifies installed packages');
    }
    if (/\bgit\s+(commit|push|merge|rebase|checkout)\b/i.test(raw)) {
      cautionReasons.push('Changes repository state');
    }
    if (/\b(wrangler|firebase)\s+deploy\b|\bmigrate\b/i.test(raw)) {
      cautionReasons.push('Deployment or migration action');
    }
    if (hasChain) cautionReasons.push('Contains shell chaining or redirection');
    return {
      level: 'caution',
      label: 'REVIEW BEFORE RUNNING',
      reasons: cautionReasons.length ? cautionReasons : ['Executes local script or command'],
      isVirtualRepoCmd: false
    };
  }

  function runVirtualRepoCommand(index, rawCmd = '') {
    if (!index || !Array.isArray(index.files) || !index.files.length) {
      return { ok: false, output: 'No repo indexed yet. Open Attach (+) → Repo to index a local folder or GitHub repo first.' };
    }
    const cmd = String(rawCmd || '').trim();
    const parts = cmd.split(/\s+/);
    const op = (parts[0] || '').toLowerCase();
    const arg = parts.slice(1).join(' ').replace(/^['"]|['"]$/g, '').trim();

    if (op === 'ls') {
      const prefix = arg ? `${normPath(arg).replace(/\/$/, '')}/` : '';
      const matches = index.files
        .map((f) => f.path)
        .filter((p) => !prefix || p.startsWith(prefix))
        .slice(0, 80);
      return { ok: true, output: matches.length ? matches.join('\n') : `(no files under "${arg || '/'}")` };
    }
    if (op === 'tree') {
      const prefix = arg ? `${normPath(arg).replace(/\/$/, '')}/` : '';
      const paths = index.files.map((f) => f.path).filter((p) => !prefix || p.startsWith(prefix));
      return { ok: true, output: paths.length ? buildTreeString(paths, 100) : '(empty)' };
    }
    if (op === 'cat') {
      if (!arg) return { ok: false, output: 'Usage: cat <file-path>' };
      const targetNorm = normPath(arg).toLowerCase();
      const file = index.files.find((f) => f.path.toLowerCase() === targetNorm || f.path.toLowerCase().endsWith(`/${targetNorm}`));
      if (!file) return { ok: false, output: `File not found in index: ${arg}` };
      const lines = String(file.snippet || '').split('\n').slice(0, 120);
      return { ok: true, output: `# ${file.path} (${file.lines} lines)\n${lines.join('\n')}` };
    }
    if (op === 'grep') {
      const needle = arg.replace(/^-[rni]+\s+/i, '').replace(/^['"]|['"]$/g, '').trim();
      if (!needle) return { ok: false, output: 'Usage: grep <search-text>' };
      const low = needle.toLowerCase();
      const hits = [];
      for (const f of index.files) {
        const lines = String(f.snippet || '').split('\n');
        for (let i = 0; i < lines.length; i++) {
          if (lines[i].toLowerCase().includes(low)) {
            hits.push(`${f.path}:${i + 1}: ${lines[i].trim().slice(0, 120)}`);
            if (hits.length >= 25) break;
          }
        }
        if (hits.length >= 25) break;
      }
      return { ok: true, output: hits.length ? hits.join('\n') : `No matches for "${needle}"` };
    }
    if (op === 'find') {
      const q = arg.replace(/^\.?\s*-i?name\s+/i, '').replace(/\*/g, '').replace(/^['"]|['"]$/g, '').toLowerCase();
      const hits = index.files.map((f) => f.path).filter((p) => !q || p.toLowerCase().includes(q)).slice(0, 50);
      return { ok: true, output: hits.length ? hits.join('\n') : `No files matching "${q}"` };
    }
    if (op === 'wc') {
      if (arg) {
        const file = index.files.find((f) => f.path.toLowerCase() === normPath(arg).toLowerCase() || f.path.toLowerCase().endsWith(`/${normPath(arg).toLowerCase()}`));
        if (!file) return { ok: false, output: `File not found: ${arg}` };
        return { ok: true, output: `${file.lines} lines · ${file.size} bytes · ${file.path}` };
      }
      const totalLines = index.files.reduce((s, f) => s + Number(f.lines || 0), 0);
      return { ok: true, output: `${index.fileCount} files · ${totalLines} indexed lines · ${index.totalBytes} bytes` };
    }
    if (op === 'deps') {
      if (!arg) return { ok: false, output: 'Usage: deps <file-path>' };
      const targetNorm = normPath(arg).toLowerCase();
      const file = index.files.find((f) => f.path.toLowerCase() === targetNorm || f.path.toLowerCase().endsWith(`/${targetNorm}`));
      if (!file) return { ok: false, output: `File not found in index: ${arg}` };
      return {
        ok: true,
        output: `${file.path}\n  imports: ${file.imports.length ? file.imports.join(', ') : '(none)'}\n  imported by: ${file.importedBy.length ? file.importedBy.join(', ') : '(none)'}`
      };
    }
    return {
      ok: false,
      output: `Blocked: "${op}" is not in the read-only virtual repo allow-list (ls, tree, cat, grep, find, wc, deps). Copy the command if you want to run it in your own terminal.`
    };
  }

  function parseIcsEvents(icsText = '') {
    const unfolded = String(icsText || '').replace(/\r?\n[ \t]/g, '');
    const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1);
    const events = [];
    for (const block of blocks) {
      const end = block.split(/END:VEVENT/i)[0] || '';
      const getField = (name) => {
        const m = end.match(new RegExp(`^${name}(?:;[^:]*)?:(.*)$`, 'mi'));
        return m ? m[1].replace(/\\n/g, ' ').replace(/\\,/g, ',').replace(/\\\\/g, '\\').trim() : '';
      };
      const summary = getField('SUMMARY');
      const dtRaw = getField('DTSTART');
      const dm = dtRaw.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
      const date = dm ? `${dm[1]}-${dm[2]}-${dm[3]}` : '';
      const time = dm && dm[4] ? `${dm[4]}:${dm[5]}` : '';
      const description = getField('DESCRIPTION').slice(0, 180);
      const location = getField('LOCATION').slice(0, 80);
      if (summary || date) {
        events.push({ summary: summary || 'Untitled event', date, time, description, location });
      }
    }
    return events.sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(0, 40);
  }

  function extractSyllabusSignals(text = '') {
    const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length >= 4 && l.length <= 220);
    const dateRe = /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:,?\s+\d{4})?|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*)\b/i;
    const examRe = /\b(midterm|final|exam|quiz|test|assignment|lab|project|report|presentation|deadline|due|submit)\b/i;
    const topicRe = /\b(week\s*\d+|lecture\s*\d+|chapter\s*\d+|module\s*\d+|unit\s*\d+|topic\s*\d+)\b/i;

    const deadlines = [];
    const topics = [];
    for (const line of lines) {
      if (examRe.test(line) || (dateRe.test(line) && !/^page\s+\d+/i.test(line))) {
        if (deadlines.length < 20) deadlines.push(line);
      } else if (topicRe.test(line) && topics.length < 24) {
        topics.push(line);
      }
    }
    return { deadlines, topics };
  }

  function buildStudyDraftPrompt({ sourceName = 'uploaded document', events = [], signals = { deadlines: [], topics: [] }, rawSnippet = '' } = {}) {
    const parts = [`Draft a realistic weekly study schedule and one starter active-recall flashcard deck (as approval-gated proposals — don't save without my approval) from "${sourceName}".`];
    if (events.length) {
      parts.push(`Parsed calendar events (${events.length}):\n${events.slice(0, 15).map((e) => `- ${e.date || 'TBD'}${e.time ? ` ${e.time}` : ''}: ${e.summary}${e.location ? ` (${e.location})` : ''}`).join('\n')}`);
    }
    if (signals?.deadlines?.length) {
      parts.push(`Detected deadlines/exams:\n${signals.deadlines.slice(0, 12).map((d) => `- ${d}`).join('\n')}`);
    }
    if (signals?.topics?.length) {
      parts.push(`Detected topics/weeks:\n${signals.topics.slice(0, 12).map((t) => `- ${t}`).join('\n')}`);
    }
    if (!events.length && !signals?.deadlines?.length && rawSnippet) {
      parts.push(`Source excerpt:\n${String(rawSnippet).slice(0, 1200)}`);
    }
    return parts.join('\n\n');
  }

  function synthesizeWeeklyMoodPatterns(data = {}, todayStr = '', nowMs = Date.now()) {
    const dayMs = 24 * 60 * 60 * 1000;
    const cutoff14 = nowMs - 14 * dayMs;
    const cutoff7 = nowMs - 7 * dayMs;

    const journal = Array.isArray(data?.journal) ? data.journal : [];
    const recentJ = journal.filter((j) => {
      const ts = Date.parse(j?.created || j?.date || '') || 0;
      return ts >= cutoff14;
    });
    const last7J = recentJ.filter((j) => (Date.parse(j?.created || j?.date || '') || 0) >= cutoff7);

    const moodCounts = {};
    let lateNightDays = new Set();
    let stressHits = 0;
    let calmHits = 0;
    const stressRe = /\b(exhausted|burnout|burnt out|tired|drained|overwhelmed|anxious|anxiety|stress(?:ed)?|can't sleep|insomnia|hopeless|stuck|giving up|headache|wiped)\b|تعبان(?:ة)?|مضغوط(?:ة)?|زهقان(?:ة)?|مرهق(?:ة)?|هلكان(?:ة)?|مش قادر(?:ة)?|قلقان(?:ة)?|ta3ban|mazno2|zahe2/i;
    const calmRe = /\b(calm|proud|grateful|happy|peaceful|relieved|energized|motivated|good day|great day|win|clicked)\b|مبسوط(?:ة)?|هادي(?:ة)?|الحمد ?لله|تمام|فرحان(?:ة)?|مرتاح(?:ة)?/i;

    for (const j of recentJ) {
      const mood = String(j?.mood || '').trim();
      if (mood) moodCounts[mood] = (moodCounts[mood] || 0) + 1;
      const body = `${j?.title || ''} ${j?.body || ''}`;
      if (stressRe.test(body)) stressHits += 1;
      if (calmRe.test(body)) calmHits += 1;
      const created = j?.created ? new Date(j.created) : null;
      if (created && !Number.isNaN(created.getTime()) && created.getTime() >= cutoff7) {
        const hr = created.getHours();
        if (hr >= 23 || hr < 4) lateNightDays.add(j.date || created.toISOString().slice(0, 10));
      }
    }

    const focusRaw = Array.isArray(data?.focusSessions) ? data.focusSessions : (Array.isArray(data?.focusLog) ? data.focusLog : []);
    let lateFocusDays = new Set();
    let focusCount7 = 0;
    for (const fs of focusRaw) {
      const ts = Date.parse(fs?.endedAt || fs?.created || fs?.at || fs?.date || '') || 0;
      if (ts >= cutoff7) {
        focusCount7 += 1;
        const hr = new Date(ts).getHours();
        if (hr >= 23 || hr < 4) lateFocusDays.add(new Date(ts).toISOString().slice(0, 10));
      }
    }

    const wellness = data?.wellness && typeof data.wellness === 'object' ? data.wellness : {};
    const sleepVals = [];
    for (const [k, v] of Object.entries(wellness)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
      if (todayStr && k < new Date(nowMs - 7 * dayMs).toISOString().slice(0, 10)) continue;
      const sl = Number(v?.sleep ?? v?.sleepHours ?? 0);
      if (sl > 0 && sl <= 24) sleepVals.push(sl);
    }
    const avgSleep = sleepVals.length ? Math.round((sleepVals.reduce((a, b) => a + b, 0) / sleepVals.length) * 10) / 10 : 0;

    const lateNightCount = new Set([...lateNightDays, ...lateFocusDays]).size;
    const dominantMood = Object.entries(moodCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || '';

    const alerts = [];
    if (lateNightCount >= 3) alerts.push(`${lateNightCount} late-night sessions this week`);
    if (stressHits >= 2 && stressHits >= calmHits) alerts.push(`stress or fatigue appeared in ${stressHits} recent note(s)`);
    if (avgSleep > 0 && avgSleep < 6) alerts.push(`average sleep logged is ${avgSleep}h`);

    const summaryParts = [];
    if (recentJ.length) summaryParts.push(`${recentJ.length} journal note(s) in 14d${dominantMood ? ` · mostly ${dominantMood}` : ''}`);
    if (focusCount7) summaryParts.push(`${focusCount7} focus session(s) this week`);
    if (avgSleep > 0) summaryParts.push(`avg sleep ${avgSleep}h`);
    if (lateNightCount > 0) summaryParts.push(`${lateNightCount} late-night day(s)`);

    let nudge = '';
    if (lateNightCount >= 3 || (stressHits >= 2 && avgSleep > 0 && avgSleep < 6)) {
      nudge = 'You’ve pushed through a few late or draining stretches lately — consider wrapping up earlier tonight and keeping tomorrow light.';
    } else if (stressHits >= 2 && stressHits > calmHits) {
      nudge = 'Your recent notes sound a bit heavy — want a calm reset or to offload tomorrow into a smaller top 2?';
    } else if (calmHits >= 2 && calmHits > stressHits && last7J.length >= 2) {
      nudge = '';
    }

    return {
      entryCount14: recentJ.length,
      dominantMood,
      lateNightCount,
      stressHits,
      calmHits,
      avgSleep,
      focusCount7,
      alerts,
      summary: summaryParts.length ? summaryParts.join(' · ') : 'Log a few journal notes or focus sprints this week to unlock pattern insights.',
      nudge,
      hasSignal: Boolean(recentJ.length || focusCount7 || avgSleep > 0)
    };
  }

  function formatDictationToMarkdownDraft(rawText = '', kind = 'auto', todayStr = '') {
    const clean = String(rawText || '').replace(/\s+/g, ' ').trim();
    if (!clean) return { kind: 'note', title: 'Quick note', body: '' };
    const isTaskList = kind === 'tasks' || (kind === 'auto' && /\b(need to|have to|don't forget|remember to|todo|to-do|tasks?:|tomorrow i|later i|buy |email |submit |finish |fix )\b|لازم|محتاج(?:ة)?|متنسيش|هعمل/i.test(clean));
    const segments = clean
      .split(/(?:[.!?؟;]+|\b(?:and then|also|next|plus|then)\b|،)/i)
      .map((s) => s.replace(/^(?:i\s+(?:need|have)\s+to|remember\s+to|don't\s+forget\s+to|todo:?|tasks?:?)\s*/i, '').trim())
      .filter((s) => s.length >= 3);
    const items = segments.length ? segments : [clean];
    const titleBase = items[0].replace(/^[-*]\s*/, '').slice(0, 64);
    if (isTaskList) {
      return {
        kind: 'tasks',
        title: `Quick tasks${todayStr ? ` (${todayStr})` : ''}`,
        body: items.map((it) => `- [ ] ${it.charAt(0).toUpperCase() + it.slice(1)}`).join('\n')
      };
    }
    return {
      kind: 'note',
      title: titleBase.charAt(0).toUpperCase() + titleBase.slice(1),
      body: `### ${titleBase.charAt(0).toUpperCase() + titleBase.slice(1)}\n\n${items.map((it) => `- ${it.charAt(0).toUpperCase() + it.slice(1)}`).join('\n')}`
    };
  }

  const API = Object.freeze({
    MAX_INDEX_FILES,
    buildRepoIndex,
    parseCodeImports,
    queryRepoIndex,
    classifyShellCommand,
    runVirtualRepoCommand,
    parseIcsEvents,
    extractSyllabusSignals,
    buildStudyDraftPrompt,
    synthesizeWeeklyMoodPatterns,
    formatDictationToMarkdownDraft
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.DIARY75FridayToolkit = API;
})(typeof window !== 'undefined' ? window : globalThis);
