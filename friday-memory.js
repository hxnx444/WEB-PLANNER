/* 5-layer memory engine for DIARY75 FRIDAY: PERSONAL, LONG_TERM, WORKING, EPISODIC, DOMAIN.
 * Backwards-compatible with flat string[] fridayMemory and fridayMemoryMeta maps.
 */
(function (root) {
  'use strict';

  const MEMORY_LAYERS = Object.freeze(['PERSONAL', 'LONG_TERM', 'WORKING', 'EPISODIC', 'DOMAIN']);
  const MAX_MEMORIES = 80;
  const MAX_ARCHIVE_MEMORIES = 240;
  const STOPWORDS = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'what', 'how', 'you', 'are', 'can',
    'from', 'have', 'about', 'when', 'why', 'she', 'her', 'his', 'him', 'our', 'your',
    'was', 'were', 'been', 'will', 'would', 'could', 'should', 'into', 'just', 'like',
    'very', 'also', 'then', 'than', 'some', 'more', 'most', 'only', 'want', 'need',
    'make', 'tell', 'give', 'help', 'know', 'think', 'today', 'tomorrow', 'week',
  ]);

  const SHORT_ALLOW = new Set([
    'cs', 'os', 'ai', 'ml', 'db', 'ui', 'ux', 'js', 'ts', 'py', 'go', 'c#', 'vm', 'qa', 'hr', 'uk',
  ]);

  const SEMANTIC_CONCEPTS = [
    ['exhausted', 'burnout', 'burnt', 'tired', 'drained', 'fatigue', 'sleep', 'sleepy', 'insomnia', 'overwhelmed', 'rest', 'luteal', 'menstrual', 'wiped', 'crash'],
    ['exam', 'midterm', 'final', 'finals', 'quiz', 'test', 'assessment', 'deadline', 'grade', 'gpa', 'revision', 'revise', 'study', 'flashcards', 'cramming'],
    ['bug', 'error', 'exception', 'crash', 'fail', 'broken', 'debug', 'stacktrace', 'typeerror', 'timeout', 'fix', 'issue', 'broken', 'hang', 'deadlock'],
    ['code', 'programming', 'coding', 'script', 'function', 'algorithm', 'javascript', 'typescript', 'python', 'react', 'node', 'sql', 'postgres', 'css', 'html', 'api'],
    ['stress', 'stressed', 'anxious', 'anxiety', 'panic', 'worried', 'overthinking', 'cry', 'vent', 'frustrated', 'behind', 'overdue'],
    ['workout', 'gym', 'pilates', 'run', 'cardio', 'stretch', 'fitness', 'exercise', 'walk', 'yoga'],
    ['prayer', 'fajr', 'dhuhr', 'asr', 'maghrib', 'isha', 'salah', 'quran', 'azkar', 'athkar', 'faith', 'dua'],
    ['procrastinating', 'procrastinate', 'stuck', 'avoiding', 'unmotivated', 'lazy', 'focus', 'distracted', 'pomodoro'],
  ];

  const CONCEPT_LOOKUP = (() => {
    const map = new Map();
    for (const group of SEMANTIC_CONCEPTS) {
      for (const word of group) {
        if (!map.has(word)) map.set(word, []);
        map.get(word).push(group);
      }
    }
    return map;
  })();

  function tokenize(text) {
    return [...new Set(
      String(text || '')
        .toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06ff#\s]/gi, ' ')
        .split(/\s+/)
        .filter((w) => (/\d/.test(w) || SHORT_ALLOW.has(w) || w.length >= 3) && !STOPWORDS.has(w))
    )];
  }

  function expandSemanticTokens(tokens) {
    const related = new Set();
    for (const tok of (Array.isArray(tokens) ? tokens : [])) {
      const groups = CONCEPT_LOOKUP.get(tok);
      if (!groups) continue;
      for (const g of groups) {
        for (const peer of g) {
          if (peer !== tok) related.add(peer);
        }
      }
    }
    return related;
  }

  function cosineSimilarity(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || !a.length || a.length !== b.length) return 0;
    let dot = 0;
    let na = 0;
    let nb = 0;
    for (let i = 0; i < a.length; i++) {
      const va = Number(a[i]) || 0;
      const vb = Number(b[i]) || 0;
      dot += va * vb;
      na += va * va;
      nb += vb * vb;
    }
    if (na <= 0 || nb <= 0) return 0;
    return Math.max(0, dot / (Math.sqrt(na) * Math.sqrt(nb)));
  }

  function hashBin(str, seed = 2166136261) {
    let h = seed >>> 0;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h;
  }

  function localSemanticVector(text, dims = 96) {
    const vec = new Float32Array(dims);
    const norm = String(text || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff#\s]/gi, ' ').replace(/\s+/g, ' ').trim();
    if (!norm) return Array.from(vec);
    const tokens = tokenize(norm);
    const addFeature = (feat, weight) => {
      const h = hashBin(feat);
      const idx = h % dims;
      const sign = ((h >>> 16) & 1) === 0 ? 1 : -1;
      vec[idx] += sign * weight;
    };
    for (const tok of tokens) {
      addFeature(`w:${tok}`, 1.0);
      if (tok.length >= 4) {
        for (let i = 0; i <= tok.length - 3; i++) {
          addFeature(`g:${tok.slice(i, i + 3)}`, 0.42);
        }
      }
      const groups = CONCEPT_LOOKUP.get(tok);
      if (groups) {
        for (const g of groups) {
          addFeature(`c:${g[0]}`, 0.85);
        }
      }
    }
    let mag = 0;
    for (let i = 0; i < dims; i++) mag += vec[i] * vec[i];
    if (mag > 0) {
      const inv = 1 / Math.sqrt(mag);
      for (let i = 0; i < dims; i++) vec[i] = Math.round(vec[i] * inv * 10000) / 10000;
    }
    return Array.from(vec);
  }

  function inferLayer(fact) {
    const s = String(fact || '').toLowerCase();
    if (/\b(today|tonight|this week|currently working on|right now|temporary|sprint|drafting|preparing for this|debugging right now)\b/.test(s)) {
      return 'WORKING';
    }
    if (/\b(yesterday|last (week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|happened|remember when|that time|session|call on|decided on)\b/.test(s)) {
      return 'EPISODIC';
    }
    if (/\b(course|module|uni|university|exam|midterm|final|assignment|gpa|lecture|syllabus|major|computer science|cs\d|bio\d|math\d|eng\d|python|java|javascript|typescript|react|node|next\.?js|tailwind|firebase|sql|postgres|c\+\+|html|css|docker|git|github|vscode|stack|coding|framework|arabic|franco|prayer|fajr|dhuhr|asr|maghrib|isha|quran|workout|pilates|gym|redmi|laptop)\b/.test(s)) {
      return 'DOMAIN';
    }
    if (/\b(name is|my name|birthday|born|live in|lives in|city|cairo|alexandria|london|timezone|prefer|prefers|favorite|favourite|hates|loves|allergic|tone|voice|language|style|call me)\b/.test(s)) {
      return 'PERSONAL';
    }
    return 'LONG_TERM';
  }

  function normalizeText(text) {
    return String(text || '').trim().replace(/\s+/g, ' ').slice(0, 220);
  }

  function normalizeKey(text) {
    return normalizeText(text).toLowerCase();
  }

  function tokenOverlap(a, b) {
    const ta = tokenize(a);
    const tb = new Set(tokenize(b));
    if (!ta.length || !tb.size) return 0;
    let shared = 0;
    for (const t of ta) if (tb.has(t)) shared++;
    return shared / Math.min(ta.length, tb.size);
  }

  function detectSubjectPrefix(fact) {
    const m = String(fact || '').match(/^([a-z][a-z0-9\s]{2,28}?)\s*(?::|\bis\b|\bare\b|\bprefers?\b|\blives?\s+in\b|\bmajors?\s+in\b|\bstudies?\b|\bworks?\s+on\b|\btakes?\b)/i);
    return m ? m[1].trim().toLowerCase() : '';
  }

  function parseRecords(flatList, metaMap = {}) {
    const seen = new Set();
    const out = [];
    const safeMeta = metaMap && typeof metaMap === 'object' ? metaMap : {};
    for (const raw of (Array.isArray(flatList) ? flatList : [])) {
      const fact = normalizeText(typeof raw === 'string' ? raw : raw?.fact);
      if (!fact) continue;
      const key = fact.toLowerCase();
      if (seen.has(key)) continue;
      const m = safeMeta[key] || {};
      if (Number(m.deletedAt || 0) > Number(m.updatedAt || 0)) continue;
      seen.add(key);
      const layer = MEMORY_LAYERS.includes(m.layer || raw?.layer) ? (m.layer || raw.layer) : inferLayer(fact);
      out.push({
        fact,
        key,
        layer,
        updatedAt: Number(m.updatedAt || raw?.updatedAt || 0),
        confidence: typeof m.confidence === 'number' ? m.confidence : 0.9,
        explicit: Boolean(m.explicit),
        pinned: Boolean(m.pinned || raw?.pinned),
      });
    }
    return out;
  }

  function applyUpdates(flatList, metaMap, updates, now = Date.now(), archiveList = []) {
    let list = Array.isArray(flatList) ? flatList.map(normalizeText).filter(Boolean) : [];
    const meta = { ...(metaMap && typeof metaMap === 'object' ? metaMap : {}) };
    const archiveIn = Array.isArray(archiveList) ? archiveList.map((a) => {
      if (typeof a === 'string') {
        const fact = normalizeText(a);
        return fact ? { fact, layer: inferLayer(fact), archivedAt: 0 } : null;
      }
      const fact = normalizeText(a?.fact);
      if (!fact) return null;
      return {
        fact,
        layer: MEMORY_LAYERS.includes(a?.layer) ? a.layer : inferLayer(fact),
        archivedAt: Number(a?.archivedAt || a?.updatedAt || 0),
        explicit: Boolean(a?.explicit),
      };
    }).filter(Boolean) : [];
    const noted = [];

    const markRemoved = (entry) => {
      const rk = normalizeKey(entry);
      const prev = meta[rk] || {};
      meta[rk] = { ...prev, updatedAt: Number(prev.updatedAt || 0), deletedAt: now };
    };

    const upsertMeta = (key, layer, explicit = false, supersedes = '', pinned = undefined) => {
      const prev = meta[key] || {};
      meta[key] = {
        layer: MEMORY_LAYERS.includes(layer) ? layer : inferLayer(key),
        updatedAt: now,
        deletedAt: 0,
        explicit: Boolean(explicit),
        ...(typeof pinned === 'boolean' ? { pinned } : (prev.pinned ? { pinned: true } : {})),
        ...(supersedes ? { supersedes } : {}),
      };
    };

    for (const u of (Array.isArray(updates) ? updates : [])) {
      if (!u || typeof u.fact !== 'string') continue;
      const fact = normalizeText(u.fact);
      if (!fact) continue;
      const lower = fact.toLowerCase();
      const targetLayer = MEMORY_LAYERS.includes(u.layer) ? u.layer : inferLayer(fact);
      const isExplicit = Boolean(u.explicit);

      if (u.op === 'add') {
        // Dedupe exact match or near-identical paraphrase (overlap >= 0.85 within same layer/subject)
        const dupIdx = list.findIndex((x) => {
          const xl = x.toLowerCase();
          if (xl === lower) return true;
          const numsA = (xl.match(/\d+/g) || []).join(',');
          const numsB = (lower.match(/\d+/g) || []).join(',');
          if (numsA !== numsB) return false;
          const overlap = tokenOverlap(x, fact);
          return overlap >= 0.85 && Math.abs(x.length - fact.length) <= 45;
        });
        if (dupIdx >= 0) {
          const oldFact = list[dupIdx];
          const oldKey = oldFact.toLowerCase();
          if (oldKey !== lower && (isExplicit || fact.length >= oldFact.length)) {
            markRemoved(oldFact);
            list[dupIdx] = fact;
            upsertMeta(lower, targetLayer, isExplicit, oldKey);
            noted.push(`Updated: ${fact}`);
          } else {
            upsertMeta(oldKey, targetLayer, isExplicit || Boolean(meta[oldKey]?.explicit));
          }
          continue;
        }
        // Conflict resolution: explicit correction replaces older conflicting memory sharing same subject prefix
        const prefix = detectSubjectPrefix(fact);
        if (isExplicit && prefix) {
          const conflictIdx = list.findIndex((x) => detectSubjectPrefix(x) === prefix && tokenOverlap(x, fact) >= 0.4);
          if (conflictIdx >= 0) {
            const oldKey = list[conflictIdx].toLowerCase();
            markRemoved(list[conflictIdx]);
            list[conflictIdx] = fact;
            upsertMeta(lower, targetLayer, true, oldKey);
            noted.push(`Updated: ${fact}`);
            continue;
          }
        }
        list.push(fact);
        upsertMeta(lower, targetLayer, isExplicit);
        noted.push(fact);
      } else if (u.op === 'update') {
        const oldLower = normalizeKey(u.oldFact || '');
        const prefix = detectSubjectPrefix(fact);
        let idx = oldLower
          ? list.findIndex((x) => x.toLowerCase() === oldLower || x.toLowerCase().includes(oldLower))
          : -1;
        if (idx < 0 && prefix) {
          idx = list.findIndex((x) => detectSubjectPrefix(x) === prefix);
        }
        if (idx >= 0) {
          const replacedKey = list[idx].toLowerCase();
          if (replacedKey !== lower) markRemoved(list[idx]);
          list[idx] = fact;
          upsertMeta(lower, targetLayer, isExplicit || true, replacedKey !== lower ? replacedKey : '');
        } else if (!list.some((x) => x.toLowerCase() === lower)) {
          list.push(fact);
          upsertMeta(lower, targetLayer, isExplicit || true);
        }
        noted.push(`Updated: ${fact}`);
      } else if (u.op === 'remove') {
        const removed = list.filter((x) => x.toLowerCase() === lower || x.toLowerCase().includes(lower));
        if (removed.length) {
          removed.forEach(markRemoved);
          list = list.filter((x) => x.toLowerCase() !== lower && !x.toLowerCase().includes(lower));
          noted.push(`Forgot: ${fact}`);
        }
      }
    }

    // Consolidate near-identical memories (prefer pinned, explicit, then richer/newer) & decay stale transient WORKING notes (>5d)
    const TRANSIENT_RE = /\b(today|tonight|tomorrow|right now|currently debugging|this morning|temporary sprint)\b/i;
    const TRANSIENT_MAX_AGE = 5 * 86_400_000;
    const uniqueRaw = [...new Set(list.map(normalizeText).filter(Boolean))];
    const consolidated = [];
    const decayedOverflow = [];
    for (const fact of uniqueRaw) {
      const k = fact.toLowerCase();
      const m = meta[k] || {};
      const layer = MEMORY_LAYERS.includes(m.layer) ? m.layer : inferLayer(fact);
      const age = m.updatedAt ? Math.max(0, now - Number(m.updatedAt)) : 0;
      const isTransient = (layer === 'WORKING' || TRANSIENT_RE.test(fact)) && !m.pinned && !m.explicit;
      if (isTransient && age > TRANSIENT_MAX_AGE) {
        decayedOverflow.push(fact);
        continue;
      }
      const numsB = (k.match(/\d+/g) || []).join(',');
      const dupIdx = consolidated.findIndex((existing) => {
        const ek = existing.toLowerCase();
        const em = meta[ek] || {};
        const eLayer = MEMORY_LAYERS.includes(em.layer) ? em.layer : inferLayer(existing);
        if (eLayer !== layer) return false;
        const numsA = (ek.match(/\d+/g) || []).join(',');
        if (numsA !== numsB) return false;
        return tokenOverlap(existing, fact) >= 0.88 && Math.abs(existing.length - fact.length) <= 40;
      });
      if (dupIdx >= 0) {
        const existing = consolidated[dupIdx];
        const em = meta[existing.toLowerCase()] || {};
        const newWins =
          (m.pinned && !em.pinned) ||
          (Boolean(m.pinned) === Boolean(em.pinned) && m.explicit && !em.explicit) ||
          (Boolean(m.pinned) === Boolean(em.pinned) && Boolean(m.explicit) === Boolean(em.explicit) && fact.length > existing.length);
        if (newWins) {
          markRemoved(existing);
          consolidated[dupIdx] = fact;
        } else {
          markRemoved(fact);
        }
      } else {
        consolidated.push(fact);
      }
    }

    // Enforce cap (preserve pinned, PERSONAL & explicit facts first); archive overflow instead of dropping
    let activeList = consolidated;
    let overflow = [...decayedOverflow];
    if (consolidated.length > MAX_MEMORIES) {
      consolidated.sort((a, b) => {
        const ma = meta[a.toLowerCase()] || {};
        const mb = meta[b.toLowerCase()] || {};
        const pa = (ma.pinned ? 10 : 0) + (ma.layer === 'PERSONAL' ? 3 : ma.layer === 'DOMAIN' ? 2 : 1) + (ma.explicit ? 2 : 0);
        const pb = (mb.pinned ? 10 : 0) + (mb.layer === 'PERSONAL' ? 3 : mb.layer === 'DOMAIN' ? 2 : 1) + (mb.explicit ? 2 : 0);
        if (pb !== pa) return pb - pa;
        return Number(mb.updatedAt || 0) - Number(ma.updatedAt || 0);
      });
      activeList = consolidated.slice(0, MAX_MEMORIES);
      overflow = [...decayedOverflow, ...consolidated.slice(MAX_MEMORIES)];
    }
    const activeKeys = new Set(activeList.map((f) => f.toLowerCase()));
    const archiveMap = new Map();
    for (const item of archiveIn) {
      const k = item.fact.toLowerCase();
      if (!activeKeys.has(k) && !archiveMap.has(k)) archiveMap.set(k, item);
    }
    for (const fact of overflow) {
      const k = fact.toLowerCase();
      if (activeKeys.has(k)) continue;
      const m = meta[k] || {};
      archiveMap.set(k, {
        fact,
        layer: MEMORY_LAYERS.includes(m.layer) ? m.layer : inferLayer(fact),
        archivedAt: Number(m.updatedAt || now),
        explicit: Boolean(m.explicit),
      });
    }
    const archive = [...archiveMap.values()]
      .sort((a, b) => (Number(b.explicit ? 1 : 0) - Number(a.explicit ? 1 : 0)) || (Number(b.archivedAt || 0) - Number(a.archivedAt || 0)))
      .slice(0, MAX_ARCHIVE_MEMORIES);
    return {
      list: activeList,
      meta,
      noted,
      archive,
      archivedCount: overflow.length,
    };
  }

  function searchArchive(query, archiveList = [], limit = 4, opts = {}) {
    const clean = (Array.isArray(archiveList) ? archiveList : []).map((a) => {
      const fact = normalizeText(typeof a === 'string' ? a : a?.fact);
      if (!fact) return null;
      return {
        fact,
        layer: MEMORY_LAYERS.includes(a?.layer) ? a.layer : inferLayer(fact),
        updatedAt: Number(a?.archivedAt || a?.updatedAt || 0),
        explicit: Boolean(a?.explicit),
      };
    }).filter(Boolean);
    if (!clean.length) return [];
    const meta = {};
    const flat = [];
    for (const c of clean) {
      flat.push(c.fact);
      meta[c.fact.toLowerCase()] = { layer: c.layer, updatedAt: c.updatedAt, explicit: c.explicit, deletedAt: 0 };
    }
    const qTokens = tokenize(query);
    const qConcepts = expandSemanticTokens(qTokens);
    const qVec = Array.isArray(opts?.queryVector) && opts.queryVector.length ? opts.queryVector : null;
    const localQVec = localSemanticVector(query);
    const itemVectors = opts?.itemVectors && typeof opts.itemVectors === 'object' ? opts.itemVectors : null;
    const now = Date.now();
    const minSim = Number(opts?.minSimilarity) > 0 ? Number(opts.minSimilarity) : 0.48;
    return scoreAndSelectRelevant(query, flat, meta, Math.max(limit * 3, 9), {
      ...opts,
      queryVector: qVec,
    })
      .map((rec) => {
        const hay = rec.key;
        const rToks = tokenize(hay);
        const rSet = new Set(rToks);
        const exactHits = qTokens.filter((qt) => rSet.has(qt) || (qt.length >= 4 && hay.includes(qt))).length;
        const conceptHit = rToks.some((rt) => qConcepts.has(rt));
        const vec = itemVectors ? (itemVectors[rec.key] || itemVectors[rec.fact]) : null;
        // Strict dimension match prevents cross-model vector corruption
        const hasValidRemoteVec = Boolean(qVec && Array.isArray(vec) && vec.length === qVec.length);
        const simScore = hasValidRemoteVec
          ? cosineSimilarity(qVec, vec)
          : (Array.isArray(localQVec) ? cosineSimilarity(localQVec, localSemanticVector(rec.fact)) : 0);
        const ageDays = rec.updatedAt ? Math.max(0, (now - rec.updatedAt) / 86_400_000) : 120;
        const freshness = rec.explicit
          ? Math.max(0.7, 1 - ageDays / 730)
          : ageDays > 180
            ? 0.45
            : ageDays > 90
              ? 0.72
              : 1.0;
        const passesThreshold =
          (exactHits >= 2) ||
          (exactHits >= 1 && (conceptHit || simScore >= 0.24 || ageDays <= 90)) ||
          (hasValidRemoteVec && simScore >= minSim) ||
          (!hasValidRemoteVec && simScore >= 0.36 && ageDays <= 120);
        if (!passesThreshold) return null;
        return {
          rec,
          rank: (exactHits * 2.2 + (conceptHit ? 0.9 : 0) + simScore * 3.0) * freshness,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.rank - a.rank)
      .slice(0, Math.max(1, limit))
      .map((x) => x.rec);
  }

  function scoreAndSelectRelevant(query, flatList, metaMap = {}, limit = 24, opts = {}) {
    const records = parseRecords(flatList, metaMap);
    const qTokens = tokenize(query);
    const qConcepts = expandSemanticTokens(qTokens);
    const queryVector = Array.isArray(opts?.queryVector) ? opts.queryVector : null;
    const localQVec = localSemanticVector(query);
    const itemVectors = opts?.itemVectors && typeof opts.itemVectors === 'object' ? opts.itemVectors : null;
    const isTechOrStudyQuery = /\b(code|debug|bug|error|python|js|ts|sql|react|node|css|exam|quiz|uni|cs|os|db|ai|ml|study|algorithm)\b/i.test(String(query || ''));
    const now = Date.now();
    const scored = records.map((r) => {
      const hay = r.key;
      const rTokenArr = tokenize(hay);
      const rTokens = new Set(rTokenArr);
      let hits = 0;
      for (const w of qTokens) {
        if (rTokens.has(w)) hits += 1.25;
        else if (w.length >= 4 && hay.includes(w)) hits += 0.85;
      }
      if (qConcepts.size) {
        let conceptHits = 0;
        for (const rt of rTokenArr) {
          if (!qTokens.includes(rt) && qConcepts.has(rt)) conceptHits += 1;
        }
        hits += Math.min(2.0, conceptHits * 0.6);
      }
      const vec = itemVectors ? (itemVectors[r.key] || itemVectors[r.fact]) : null;
      const semSim = queryVector && Array.isArray(vec) && vec.length === queryVector.length
        ? cosineSimilarity(queryVector, vec) * 44
        : cosineSimilarity(localQVec, (Array.isArray(vec) && vec.length === localQVec.length) ? vec : localSemanticVector(r.fact)) * 26;
      const layerBoost =
        r.layer === 'PERSONAL' ? 14 :
        r.layer === 'WORKING' ? 10 :
        r.layer === 'DOMAIN' ? (isTechOrStudyQuery ? 13 : 8) :
        r.layer === 'EPISODIC' ? 7 :
        6;
      const ageDays = r.updatedAt ? Math.max(0, (now - r.updatedAt) / 86_400_000) : 30;
      const recencyBoost = r.layer === 'WORKING' || r.layer === 'EPISODIC'
        ? Math.max(0, 6 - ageDays * 0.45)
        : Math.max(0, 3 - ageDays * 0.05);
      const explicitBoost = r.explicit ? 5 : 0;
      const pinnedBoost = r.pinned ? 8 : 0;
      return {
        record: r,
        score: hits * 18 + semSim + layerBoost + recencyBoost + explicitBoost + pinnedBoost,
      };
    });
    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.max(1, limit))
      .map((s) => s.record);
  }

  function groupByLayer(flatList, metaMap = {}) {
    const records = parseRecords(flatList, metaMap);
    const grouped = { PERSONAL: [], WORKING: [], DOMAIN: [], LONG_TERM: [], EPISODIC: [] };
    for (const r of records) {
      if (grouped[r.layer]) grouped[r.layer].push(r.fact);
      else grouped.LONG_TERM.push(r.fact);
    }
    return grouped;
  }

  function extractEpisodicDigest(messages, today, sourceLabel = 'Chat') {
    const list = Array.isArray(messages) ? messages : [];
    const userMsgs = list
      .filter((m) => m && m.role === 'user' && typeof m.text === 'string')
      .map((m) => m.text.replace(/\s+/g, ' ').trim())
      .filter((t) => t.length >= 14 && !/^(hi|hey|hello|ok|okay|thanks|thank you|bye|yes|no)[!.]*$/i.test(t));
    if (list.length < 3 || !userMsgs.length) return null;
    const focus = userMsgs.find((t) => t.length >= 22) || userMsgs[0];
    const lastBot = [...list].reverse().find((m) => m && m.role === 'assistant' && typeof m.text === 'string')?.text || '';
    const cleanFocus = focus.replace(/```[\s\S]*?```/g, '[code snippet]').replace(/[*_`#>]/g, '').slice(0, 95);
    const cleanOutcome = lastBot
      .replace(/\n*_Memory synced:[\s\S]*$/i, '')
      .replace(/\n*_Auto-logged:[\s\S]*$/i, '')
      .replace(/```[\s\S]*?```/g, '[code]')
      .replace(/[*_`#>]/g, '')
      .split(/[.!?]\s+/)[0]
      .trim()
      .slice(0, 75);
    const dateTag = typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today) ? today : new Date().toISOString().slice(0, 10);
    const fact = normalizeText(`${dateTag} ${sourceLabel} session: Discussed "${cleanFocus}"${cleanOutcome ? ` → ${cleanOutcome}` : ''}`);
    return fact.length >= 24 ? { op: 'add', fact, layer: 'EPISODIC', explicit: false } : null;
  }

  function buildOpenLoops(data, flatList, metaMap = {}, today = '') {
    const tKey = typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today) ? today : new Date().toISOString().slice(0, 10);
    const todayMs = Date.parse(`${tKey}T12:00:00Z`) || Date.now();
    const loops = [];
    const records = parseRecords(flatList, metaMap);

    // 1. Prioritize urgent exams/deadlines within 3 days, plus nearest upcoming deadline
    const assessments = Array.isArray(data?.assessments) ? data.assessments.filter((a) => a && !a.done && a.date && a.date >= tKey) : [];
    assessments.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const urgent = assessments.find((a) => {
      const diffDays = Math.round((Date.parse(`${a.date}T12:00:00Z`) - todayMs) / 86_400_000);
      return Number.isFinite(diffDays) && diffDays >= 0 && diffDays <= 3;
    });
    const leadDeadline = urgent || assessments[0];
    if (leadDeadline) {
      const diffDays = Math.round((Date.parse(`${leadDeadline.date}T12:00:00Z`) - todayMs) / 86_400_000);
      const whenTxt = diffDays === 0 ? 'due TODAY' : diffDays === 1 ? 'due TOMORROW' : diffDays <= 3 ? `in ${diffDays}d` : leadDeadline.date;
      const wtTxt = leadDeadline.weight ? ` · ${leadDeadline.weight}%` : '';
      loops.push({
        kind: 'deadline',
        urgent: diffDays >= 0 && diffDays <= 3,
        text: `${diffDays <= 3 ? 'Urgent ' : 'Upcoming '}${leadDeadline.type || 'assessment'}: ${leadDeadline.subject ? leadDeadline.subject + ' — ' : ''}${leadDeadline.title} (${whenTxt}${wtTxt})`,
      });
    }

    // 2. Recent episodic callback & active working focus thread
    const recentEpisodic = records
      .filter((r) => r.layer === 'EPISODIC')
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, 2);
    for (const ep of recentEpisodic) {
      loops.push({ kind: 'episodic', text: ep.fact });
    }
    const workingFocus = records
      .filter((r) => r.layer === 'WORKING')
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
    if (workingFocus) {
      loops.push({ kind: 'working', text: `In-progress focus: ${workingFocus.fact}` });
    }

    // 3. Stalled active goal
    const stalledGoal = (Array.isArray(data?.goals) ? data.goals : [])
      .find((g) => g && g.status !== 'Done' && g.status !== 'Paused' && (Number(g.progress) || 0) < 25);
    if (stalledGoal) {
      loops.push({ kind: 'goal', text: `Quiet active goal: ${stalledGoal.title} (${Number(stalledGoal.progress) || 0}%)` });
    }
    return loops.slice(0, 4);
  }

  function summarizeThreads(threads, activeId, maxThreads = 4) {
    return (Array.isArray(threads) ? threads : [])
      .filter((t) => t && t.id !== activeId && Array.isArray(t.messages) && t.messages.length > 0)
      .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
      .slice(0, maxThreads)
      .map((t) => {
        const msgs = t.messages.slice(-6);
        const snippets = msgs.slice(-4).map((m) => `${String(m.role || 'user').toUpperCase()}: ${String(m.text || '').slice(0, 220)}`);
        const firstUser = t.messages.find((m) => m.role === 'user')?.text || '';
        const lastAssistant = [...t.messages].reverse().find((m) => m.role === 'assistant')?.text || '';
        return {
          title: String(t.title || 'Chat').slice(0, 55),
          summary: firstUser && lastAssistant
            ? `Topic: ${String(firstUser).slice(0, 110)} → Outcome: ${String(lastAssistant).replace(/[*_`#>]/g, '').slice(0, 140)}`
            : '',
          snippets,
        };
      });
  }

  function buildContextualIndex(docs = []) {
    const inverted = new Map();
    const docFreq = new Map();
    const entries = [];
    for (let i = 0; i < docs.length; i++) {
      const d = docs[i];
      if (!d || typeof d.text !== 'string') continue;
      const tokens = tokenize(d.text);
      const entry = {
        id: d.id || `doc_${i}`,
        kind: d.kind || 'note',
        text: d.text,
        updatedAt: Number(d.updatedAt || 0),
        tokens,
        vec: Array.isArray(d.vec) ? d.vec : localSemanticVector(d.text),
      };
      const idx = entries.length;
      entries.push(entry);
      const seen = new Set(tokens);
      for (const tok of seen) {
        docFreq.set(tok, (docFreq.get(tok) || 0) + 1);
        if (!inverted.has(tok)) inverted.set(tok, []);
        inverted.get(tok).push(idx);
      }
    }
    const N = Math.max(1, entries.length);
    return {
      size: entries.length,
      search(query, limit = 6) {
        const qTokens = tokenize(query);
        const qConcepts = expandSemanticTokens(qTokens);
        const qVec = localSemanticVector(query);
        const candidates = new Set();
        for (const tok of [...qTokens, ...qConcepts]) {
          const hits = inverted.get(tok);
          if (hits) for (const idx of hits) candidates.add(idx);
        }
        // Always include top recent docs so semantic vector match works even with 0 exact token hits
        if (candidates.size < Math.min(entries.length, 24)) {
          entries.forEach((_, idx) => candidates.add(idx));
        }
        const results = [];
        for (const idx of candidates) {
          const e = entries[idx];
          const tokSet = new Set(e.tokens);
          let idfScore = 0;
          for (const qt of qTokens) {
            if (tokSet.has(qt)) {
              const df = docFreq.get(qt) || 1;
              idfScore += Math.log(1 + (N - df + 0.5) / (df + 0.5)) * 1.4;
            }
          }
          for (const qc of qConcepts) {
            if (tokSet.has(qc)) idfScore += 0.55;
          }
          const sim = cosineSimilarity(qVec, e.vec) * 4.2;
          const total = idfScore + sim;
          if (total > 0.45) {
            results.push({ id: e.id, kind: e.kind, text: e.text, score: Math.round(total * 100) / 100 });
          }
        }
        return results.sort((a, b) => b.score - a.score).slice(0, Math.max(1, limit));
      },
    };
  }

  function extractWorkflowPatterns(data = {}, today = '') {
    const patterns = [];
    const tKey = typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today) ? today : new Date().toISOString().slice(0, 10);
    const refMs = Date.parse(`${tKey}T12:00:00Z`) || Date.now();
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const completedTasks = (Array.isArray(data.tasks) ? data.tasks : []).filter(t => t && t.done && t.date);
    if (completedTasks.length >= 4) {
      const weekdayCounts = new Array(7).fill(0);
      const recent28 = completedTasks.filter(t => {
        const ms = Date.parse(`${t.date}T12:00:00Z`);
        return Number.isFinite(ms) && (refMs - ms) >= 0 && (refMs - ms) <= 28 * 86_400_000;
      });
      for (const t of recent28) {
        const d = new Date(`${t.date}T12:00:00Z`);
        if (Number.isFinite(d.getTime())) weekdayCounts[d.getUTCDay()] += 1;
      }
      const maxDayCount = Math.max(...weekdayCounts);
      if (maxDayCount >= 2) {
        const peakDay = dayNames[weekdayCounts.indexOf(maxDayCount)];
        patterns.push(`Peak completion day (last 4 weeks): ${peakDay} (${maxDayCount} completed tasks).`);
      }
    }
    const openAssess = (Array.isArray(data.assessments) ? data.assessments : []).filter(a => a && !a.done && a.subject);
    if (openAssess.length >= 2) {
      const bySubject = {};
      for (const a of openAssess) {
        const s = String(a.subject).trim();
        bySubject[s] = (bySubject[s] || 0) + 1;
      }
      const topSubj = Object.entries(bySubject).sort((a, b) => b[1] - a[1])[0];
      if (topSubj && topSubj[1] >= 2) {
        patterns.push(`Heaviest open assessment cluster: ${topSubj[0]} (${topSubj[1]} pending items).`);
      }
    }
    const workouts28 = (Array.isArray(data.workouts) ? data.workouts : []).filter(w => {
      if (!w || !w.date) return false;
      const ms = Date.parse(`${w.date}T12:00:00Z`);
      return Number.isFinite(ms) && (refMs - ms) >= 0 && (refMs - ms) <= 28 * 86_400_000;
    });
    if (workouts28.length >= 3) {
      patterns.push(`Movement cadence: ${(workouts28.length / 4).toFixed(1)} workouts/week over the last 4 weeks.`);
    }
    return patterns.slice(0, 4);
  }

  const api = {
    MEMORY_LAYERS,
    MAX_MEMORIES,
    MAX_ARCHIVE_MEMORIES,
    inferLayer,
    tokenize,
    expandSemanticTokens,
    cosineSimilarity,
    localSemanticVector,
    parseRecords,
    applyUpdates,
    scoreAndSelectRelevant,
    searchArchive,
    groupByLayer,
    extractEpisodicDigest,
    buildOpenLoops,
    summarizeThreads,
    buildContextualIndex,
    extractWorkflowPatterns,
    tokenOverlap,
  };

  root.DIARY75FridayMemory = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
