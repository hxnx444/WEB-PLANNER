
/* DIARY75 core utilities. Dependency-free and safe for JSON planner data. */
(function (root) {
  'use strict';

  const COLLECTIONS = ['tasks', 'events', 'journal', 'assessments', 'goals', 'workouts', 'resources'];
  const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
  const MAX_DEPTH = 24;
  const MAX_NODES = 20000;
  const MAX_STRING_LENGTH = 250000;
  const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

  const blankData = () => Object.fromEntries(COLLECTIONS.map(k => [k, []]));
  const pad = n => String(n).padStart(2, '0');
  const localDateString = (date = new Date()) =>
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

  const parseLocalDate = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [y, m, d] = value.split('-').map(Number);
    const date = new Date(y, m - 1, d, 12, 0, 0, 0);
    return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
  };

  const addLocalDays = (value, amount) => {
    const date = parseLocalDate(value);
    if (!date || !Number.isInteger(amount)) {
      throw new TypeError('A valid YYYY-MM-DD date and integer day offset are required.');
    }
    date.setDate(date.getDate() + amount);
    return localDateString(date);
  };

  const startOfLocalWeek = value => {
    const date = parseLocalDate(value);
    if (!date) throw new TypeError('A valid YYYY-MM-DD date is required.');
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
    return localDateString(date);
  };

  // Clone only JSON-compatible values. This preserves nested arrays/objects while
  // rejecting prototype-pollution keys, cycles, non-finite numbers and huge payloads.
  function cloneJson(value, context = 'data') {
    let nodes = 0;
    const seen = new WeakSet();

    function visit(input, depth) {
      nodes += 1;
      if (nodes > MAX_NODES) throw new Error(`${context} contains too many values.`);
      if (depth > MAX_DEPTH) throw new Error(`${context} is nested too deeply.`);
      if (input === null || typeof input === 'boolean') return input;
      if (typeof input === 'string') {
        if (input.length > MAX_STRING_LENGTH) throw new Error(`A text value in ${context} is too large.`);
        return input;
      }
      if (typeof input === 'number') {
        if (!Number.isFinite(input)) throw new Error(`${context} contains an invalid number.`);
        return input;
      }
  
      if (typeof input !== 'object') throw new Error(`${context} contains a non-JSON value.`);

      // Convert native Dates and Firestore Timestamp instances into
      // portable ISO strings before processing ordinary JSON objects.
      if (input instanceof Date) {
        if (!Number.isFinite(input.getTime())) {
          throw new Error(`${context} contains an invalid date.`);
        }
        return input.toISOString();
      }

      if (
        typeof input.toDate === 'function' &&
        typeof input.seconds === 'number'
      ) {
        const date = input.toDate();
        if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
          throw new Error(`${context} contains an invalid Firestore timestamp.`);
        }
        return date.toISOString();
      }

      if (seen.has(input)) throw new Error(`${context} contains a circular reference.`);
      seen.add(input);

      let output;
      if (Array.isArray(input)) {

        output = input.map(item => visit(item, depth + 1));
      } else {
        const proto = Object.getPrototypeOf(input);
        if (proto !== Object.prototype && proto !== null) {
          throw new Error(`${context} contains an unsupported object.`);
        }
        output = {};
        for (const [key, child] of Object.entries(input)) {
          if (FORBIDDEN_KEYS.has(key)) throw new Error(`${context} contains an unsafe field name.`);
          output[key] = visit(child, depth + 1);
        }
      }
      seen.delete(input);
      return output;
    }

    return visit(value, 0);
  }

  function validateBackup(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Backup must be a JSON object.');
    }

    const clean = blankData();
    for (const key of COLLECTIONS) {
      if (value[key] === undefined) continue;
      if (!Array.isArray(value[key])) throw new Error(`Backup section "${key}" must be a list.`);

      const ids = new Set();
      clean[key] = value[key].map((item, index) => {
        const row = `${key} row ${index + 1}`;
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          throw new Error(`Invalid ${key} item at row ${index + 1}.`);
        }

        const safeItem = cloneJson(item, row);
        if (typeof safeItem.id !== 'string' || !/^[A-Za-z0-9_-]{1,120}$/.test(safeItem.id)) {
          throw new Error(`Missing or invalid ID in ${key} row ${index + 1}.`);
        }
        if (ids.has(safeItem.id)) throw new Error(`Duplicate ID in ${key}: ${safeItem.id}.`);
        ids.add(safeItem.id);
        return safeItem;
      });
    }
    return clean;
  }

  function mergeByUpdatedAt(localItems, cloudItems) {
    const merged = new Map(
      (Array.isArray(localItems) ? localItems : []).map(item => [item.id, cloneJson(item, 'local record')])
    );

    for (const cloud of (Array.isArray(cloudItems) ? cloudItems : [])) {
      const safeCloud = cloneJson(cloud, 'cloud record');
      const local = merged.get(safeCloud.id);
      if (!local || Number(safeCloud.updatedAt || 0) > Number(local.updatedAt || 0)) {
        merged.set(safeCloud.id, safeCloud);
      }
    }
    return [...merged.values()];
  }

  function recordRichness(rec) {
    if (!rec || typeof rec !== 'object') return 0;
    let score = rec.done ? 2 : 0;
    for (const [k, v] of Object.entries(rec)) {
      if (k === 'id' || k === 'updatedAt' || k === '_deleted') continue;
      if (typeof v === 'string') score += Math.min(200, v.trim().length);
      else if (Array.isArray(v)) score += v.length * 4;
      else if (v !== null && v !== undefined && v !== false) score += 2;
    }
    return score;
  }

  function resolveCollectionSync(localItems, cloudItems, localTombstones = {}, remoteCollection = '') {
    const items = new Map(
      (Array.isArray(localItems) ? localItems : []).map(item => [item.id, cloneJson(item, 'local record')])
    );
    const tombstones = cloneJson(localTombstones || {}, 'sync tombstones');
    const prefix = `${remoteCollection}:`;
    const cloudById = new Map(
      (Array.isArray(cloudItems) ? cloudItems : []).map(item => {
        const safeItem = cloneJson(item, 'cloud record');
        return [safeItem.id, safeItem];
      })
    );
    const ids = new Set([...items.keys(), ...cloudById.keys()]);
    const conflicts = [];

    for (const id of ids) {
      const key = `${prefix}${id}`;
      const local = items.get(id);
      const cloud = cloudById.get(id);
      const localDeletedAt = Number(tombstones[key] || 0);
      const cloudDeletedAt = cloud?._deleted ? Number(cloud.updatedAt || 0) : 0;
      const cloudUpdatedAt = cloud && !cloud._deleted ? Number(cloud.updatedAt || 0) : 0;
      const localUpdatedAt = Number(local?.updatedAt || 0);
      const deletedAt = Math.max(localDeletedAt, cloudDeletedAt);
      const newestLiveAt = Math.max(localUpdatedAt, cloudUpdatedAt);

      if (deletedAt && deletedAt >= newestLiveAt) {
        if (local && cloudDeletedAt && localUpdatedAt > 0) {
          conflicts.push({ id, collection: remoteCollection, resolution: 'cloud_delete_won', localUpdatedAt, cloudUpdatedAt: cloudDeletedAt });
        }
        items.delete(id);
        tombstones[key] = deletedAt;
        continue;
      }
      if (localDeletedAt && cloudUpdatedAt > localDeletedAt) delete tombstones[key];
      if (cloudDeletedAt && localUpdatedAt > cloudDeletedAt) {
        conflicts.push({ id, collection: remoteCollection, resolution: 'local_edit_revived', localUpdatedAt, cloudUpdatedAt: cloudDeletedAt });
        delete tombstones[key];
        continue;
      }
      if (cloud && !cloud._deleted) {
        if (!local) {
          items.set(id, cloneJson(cloud, 'cloud record'));
        } else if (cloudUpdatedAt > localUpdatedAt) {
          items.set(id, cloneJson(cloud, 'cloud record'));
        } else if (cloudUpdatedAt === localUpdatedAt) {
          // Deterministic tie-breaker when two offline devices share the exact same timestamp
          const localScore = recordRichness(local);
          const cloudScore = recordRichness(cloud);
          if (cloudScore > localScore || (cloudScore === localScore && JSON.stringify(cloud) > JSON.stringify(local))) {
            items.set(id, cloneJson(cloud, 'cloud record'));
            conflicts.push({ id, collection: remoteCollection, resolution: 'tie_cloud_richer', localUpdatedAt, cloudUpdatedAt });
          } else if (JSON.stringify(cloud) !== JSON.stringify(local)) {
            conflicts.push({ id, collection: remoteCollection, resolution: 'tie_local_richer', localUpdatedAt, cloudUpdatedAt });
          }
        }
      }
      if (local && (!cloud || cloudUpdatedAt >= localUpdatedAt || (localUpdatedAt > localDeletedAt && localUpdatedAt > cloudDeletedAt))) delete tombstones[key];
    }

    return { items: [...items.values()], tombstones, conflicts, conflictCount: conflicts.length };
  }

  function safeExternalUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const url = new URL(value);
      return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
    } catch {
      return '';
    }
  }

  function parseBackupText(text) {
    if (typeof text !== 'string' || new TextEncoder().encode(text).length > MAX_BACKUP_BYTES) {
      throw new Error('Backup is too large. Maximum size is 5 MB.');
    }
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('The selected file is not valid JSON.');
    }
    return validateBackup(parsed);
  }

  function normalizeApiOrigin(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim().replace(/\/+$/, '');
    if (!trimmed || trimmed === '*') return '';
    try {
      const parsed = new URL(trimmed);
      if (parsed.username || parsed.password) return '';
      const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]';
      if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && isLocal)) {
        return parsed.origin === 'null' ? '' : parsed.origin;
      }
    } catch {}
    return '';
  }

  const DEFAULT_WORKER_ORIGIN = 'https://web-planner.hannahtag186.workers.dev';

  function resolveApiOrigin(options = {}) {
    if (options && typeof options.origin === 'string') {
      return normalizeApiOrigin(options.origin);
    }
    try {
      if (typeof globalThis.localStorage !== 'undefined') {
        const stored = normalizeApiOrigin(globalThis.localStorage.getItem('diary75_api_origin') || '');
        if (stored) return stored;
      }
    } catch {}
    try {
      if (typeof globalThis.document !== 'undefined') {
        const meta = globalThis.document.querySelector('meta[name="diary75-api-origin"]');
        const content = normalizeApiOrigin(meta?.getAttribute('content') || '');
        if (content) return content;
      }
    } catch {}
    const host = options && typeof options.hostname === 'string'
      ? options.hostname
      : (typeof globalThis.location !== 'undefined' ? globalThis.location.hostname : '');
    if (isStaticPagesHost(host)) {
      return DEFAULT_WORKER_ORIGIN;
    }
    return '';
  }

  function isStaticPagesHost(hostname = '') {
    const h = String(hostname || (typeof globalThis.location !== 'undefined' ? globalThis.location.hostname : '')).trim().toLowerCase();
    return h === 'github.io' || h.endsWith('.github.io');
  }

  function isBackendOriginMissing(options = {}) {
    if (resolveApiOrigin(options)) return false;
    const hostname = options && typeof options.hostname === 'string'
      ? options.hostname
      : (typeof globalThis.location !== 'undefined' ? globalThis.location.hostname : '');
    return isStaticPagesHost(hostname);
  }

  function fridayApiUrl(pathname, options = {}) {
    const p = String(pathname || '');
    const normalizedPath = p.startsWith('/') ? p : `/${p}`;
    const origin = resolveApiOrigin(options);
    return origin ? `${origin}${normalizedPath}` : normalizedPath;
  }

  function fridayWsUrl(pathname, options = {}) {
    const p = String(pathname || '');
    const normalizedPath = p.startsWith('/') ? p : `/${p}`;
    const origin = resolveApiOrigin(options);
    if (origin) {
      const wsBase = origin.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
      return `${wsBase}${normalizedPath}`;
    }
    if (typeof globalThis.location !== 'undefined' && globalThis.location?.host) {
      const proto = globalThis.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${globalThis.location.host}${normalizedPath}`;
    }
    return normalizedPath;
  }

  function sanitizeAttachmentsMeta(raw) {
    if (!Array.isArray(raw)) return undefined;
    const clean = raw
      .filter(a => a && typeof a === 'object')
      .slice(0, 6)
      .map(a => {
        const entry = {
          name: String(a.name || 'file').slice(0, 140),
          mimeType: String(a.mimeType || 'application/octet-stream').slice(0, 80),
        };
        if (Number.isFinite(Number(a.size)) && Number(a.size) >= 0) entry.size = Math.floor(Number(a.size));
        if (typeof a.driveFileId === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(a.driveFileId)) entry.driveFileId = a.driveFileId;
        return entry;
      });
    return clean.length ? clean : undefined;
  }

  function normalizeFridayMessage(msg) {
    if (!msg || typeof msg !== 'object' || typeof msg.text !== 'string') return null;
    const roleRaw = String(msg.role || '').toLowerCase();
    const role = roleRaw === 'model' ? 'assistant' : roleRaw;
    if (role !== 'user' && role !== 'assistant') return null;
    const out = {
      role,
      text: msg.text.slice(0, 4000),
      time: typeof msg.time === 'string' ? msg.time.slice(0, 40) : '',
    };
    if (typeof msg.id === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(msg.id)) {
      out.id = msg.id;
    }
    const createdAt = Number(msg.createdAt);
    if (Number.isFinite(createdAt) && createdAt > 0) {
      out.createdAt = Math.floor(createdAt);
    }
    const meta = sanitizeAttachmentsMeta(msg.attachmentsMeta);
    if (meta) out.attachmentsMeta = meta;
    return out;
  }

  function mergeFridayMessages(localMessages = [], remoteMessages = [], maxMessages = 24) {
    const out = [];
    const seenIds = new Set();
    const seenLegacy = new Set();
    let orderCounter = 0;

    const add = (raw) => {
      const m = normalizeFridayMessage(raw);
      if (!m) return;
      if (m.id) {
        if (seenIds.has(m.id)) return;
        seenIds.add(m.id);
      } else {
        const legacyKey = `${m.role}|${m.text.trim().slice(0, 240)}|${m.time}`;
        if (seenLegacy.has(legacyKey)) return;
        seenLegacy.add(legacyKey);
      }
      out.push({ msg: m, order: orderCounter++ });
    };

    for (const m of (Array.isArray(localMessages) ? localMessages : [])) add(m);
    for (const m of (Array.isArray(remoteMessages) ? remoteMessages : [])) add(m);

    out.sort((a, b) => {
      const ta = Number(a.msg.createdAt || 0);
      const tb = Number(b.msg.createdAt || 0);
      if (ta > 0 && tb > 0 && ta !== tb) return ta - tb;
      return a.order - b.order;
    });

    return out.slice(-maxMessages).map(x => x.msg);
  }

  function mergeFridayThreads(localThreads = [], remoteThreads = [], deletedThreads = {}, maxThreads = 25, maxMessages = 24) {
    const mergedDel = {};
    if (deletedThreads && typeof deletedThreads === 'object') {
      for (const [id, ts] of Object.entries(deletedThreads)) {
        const n = Number(ts || 0);
        if (id && Number.isFinite(n) && n > 0) mergedDel[id] = n;
      }
    }

    const byId = new Map();
    const all = [
      ...(Array.isArray(localThreads) ? localThreads : []),
      ...(Array.isArray(remoteThreads) ? remoteThreads : []),
    ];
    for (const raw of all) {
      if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') continue;
      const id = raw.id.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);
      if (!id) continue;
      const updatedAt = raw.updatedAt === 0 ? 0 : (Number(raw.updatedAt) || 0);
      const delAt = Number(mergedDel[id] || 0);
      if (delAt && delAt >= updatedAt) continue;
      if (delAt && updatedAt > delAt) delete mergedDel[id];

      const cleanTitle = String(raw.title || 'New chat').slice(0, 60);
      const prev = byId.get(id);
      if (!prev) {
        byId.set(id, {
          id,
          title: cleanTitle,
          updatedAt,
          messages: mergeFridayMessages([], raw.messages, maxMessages),
          ...(raw.source ? { source: String(raw.source).slice(0, 20) } : {}),
          schemaVersion: Math.max(2, Number(raw.schemaVersion || 1)),
        });
      } else {
        const prevIsGeneric = !prev.title || prev.title === 'Main chat' || prev.title === 'New chat';
        const nextIsGeneric = !cleanTitle || cleanTitle === 'Main chat' || cleanTitle === 'New chat';
        const pickNextTitle = (updatedAt > prev.updatedAt && (!nextIsGeneric || prevIsGeneric)) || (prevIsGeneric && !nextIsGeneric);
        byId.set(id, {
          id,
          title: pickNextTitle ? cleanTitle : prev.title,
          updatedAt: Math.max(prev.updatedAt, updatedAt),
          messages: mergeFridayMessages(prev.messages, raw.messages, maxMessages),
          ...(prev.source || raw.source ? { source: String(updatedAt > prev.updatedAt && raw.source ? raw.source : (prev.source || raw.source)).slice(0, 20) } : {}),
          schemaVersion: Math.max(prev.schemaVersion || 2, Number(raw.schemaVersion || 1), 2),
        });
      }
    }

    const threads = [...byId.values()]
      .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
      .slice(0, maxThreads);

    return { threads, deletedThreads: mergedDel };
  }

  const FOCUS_REWARDS = Object.freeze([
    Object.freeze({ id: 'rosebud', title: 'Pressed Rosebud', milestone: 1, note: 'First quiet sprint completed.' }),
    Object.freeze({ id: 'teacup', title: 'Porcelain Teacup', milestone: 3, note: 'Steeping steady study momentum.' }),
    Object.freeze({ id: 'waxseal', title: 'Wax Letter Seal', milestone: 5, note: 'Five sessions sealed with focus.' }),
    Object.freeze({ id: 'bookmark', title: 'Brass Bookmark', milestone: 10, note: 'Ten deep chapters saved.' }),
    Object.freeze({ id: 'ribbon', title: 'Velvet Ribbon', milestone: 15, note: 'Consistent evening cadence.' }),
    Object.freeze({ id: 'hourglass', title: 'Gilded Hourglass', milestone: 25, note: 'Keeper of quiet hours.' }),
    Object.freeze({ id: 'crescent', title: 'Midnight Crescent', milestone: 40, note: 'Calm discipline after dusk.' }),
    Object.freeze({ id: 'porschekey', title: 'Pink Porsche Key', milestone: 60, note: 'Signature DIARY75 keepsake.' }),
  ]);

  function computeFocusProgress(focusMap, todayStr = localDateString()) {
    const map = focusMap && typeof focusMap === 'object' ? focusMap : {};
    let totalSessions = 0;
    const activeDates = new Set();
    for (const [k, rawVal] of Object.entries(map)) {
      if (!parseLocalDate(k)) continue;
      const n = Math.max(0, Math.floor(Number(rawVal) || 0));
      if (n > 0) {
        totalSessions += n;
        activeDates.add(k);
      }
    }
    const todayKey = parseLocalDate(todayStr) ? todayStr : localDateString();
    const todaySessions = Math.max(0, Math.floor(Number(map[todayKey]) || 0));
    let streakDays = 0;
    let cursor = activeDates.has(todayKey) ? todayKey : addLocalDays(todayKey, -1);
    while (activeDates.has(cursor) && streakDays < 3660) {
      streakDays += 1;
      cursor = addLocalDays(cursor, -1);
    }
    const unlocked = FOCUS_REWARDS.filter(r => totalSessions >= r.milestone);
    const next = FOCUS_REWARDS.find(r => totalSessions < r.milestone) || null;
    const prevMilestone = unlocked.length ? unlocked[unlocked.length - 1].milestone : 0;
    const nextProgressPct = next
      ? Math.max(0, Math.min(100, Math.round(((totalSessions - prevMilestone) / Math.max(1, next.milestone - prevMilestone)) * 100)))
      : 100;
    return {
      todaySessions,
      totalSessions,
      totalMinutes: totalSessions * 25,
      streakDays,
      unlockedCount: unlocked.length,
      totalRewards: FOCUS_REWARDS.length,
      unlocked: unlocked.map(r => ({ id: r.id, title: r.title, milestone: r.milestone, note: r.note })),
      next: next ? { id: next.id, title: next.title, milestone: next.milestone, remaining: next.milestone - totalSessions, progressPct: nextProgressPct } : null,
      allRewards: FOCUS_REWARDS.map(r => ({
        ...r,
        unlocked: totalSessions >= r.milestone,
        remaining: Math.max(0, r.milestone - totalSessions),
      })),
    };
  }

  function computeGrowthReview(data, options = {}) {
    const raw = data && typeof data === 'object' ? data : {};
    const todayStr = typeof options.today === 'string' && parseLocalDate(options.today)
      ? options.today
      : localDateString();

    const tasks = Array.isArray(raw.tasks) ? raw.tasks : [];
    const workouts = Array.isArray(raw.workouts) ? raw.workouts : [];
    const habits = Array.isArray(raw.habits) ? raw.habits : [];
    const journal = Array.isArray(raw.journal) ? raw.journal : [];
    const intentions = raw.intentions && typeof raw.intentions === 'object' ? raw.intentions : {};
    const wellness = raw.wellness && typeof raw.wellness === 'object' ? raw.wellness : {};
    const focusMap = raw.focus && typeof raw.focus === 'object' ? raw.focus : {};
    const yr = raw.yearRing && typeof raw.yearRing === 'object' ? raw.yearRing : null;
    const yrAreas = Array.isArray(yr?.areas) && yr.areas.length > 0 ? yr.areas : [
      { id: 'mind', name: 'Uni & mind' },
      { id: 'body', name: 'Body & care' },
      { id: 'career', name: 'Career & work' },
      { id: 'study', name: 'Coding & craft' },
      { id: 'spirit', name: 'Stillness & faith' },
      { id: 'creativity', name: 'Creative soul' }
    ];
    const yrTicks = Array.isArray(yr?.ticks) ? yr.ticks : [];

    // Compute set of all active dates across user data
    const activeDates = new Set();

    // 1. Tasks completed
    for (const t of tasks) {
      if (t && t.done) {
        const d = (typeof t.completedAt === 'string' && t.completedAt.slice(0, 10)) || t.date;
        if (d && parseLocalDate(d)) activeDates.add(d);
      }
    }

    // 2. Workouts
    for (const w of workouts) {
      if (w && w.date && parseLocalDate(w.date)) activeDates.add(w.date);
    }

    // 3. Focus sessions
    for (const [d, count] of Object.entries(focusMap)) {
      if (parseLocalDate(d) && Number(count) > 0) activeDates.add(d);
    }

    // 4. Year ring ticks
    for (const tick of yrTicks) {
      if (tick && tick.date && parseLocalDate(tick.date)) activeDates.add(tick.date);
    }

    // 5. Habits logs
    for (const h of habits) {
      if (h && typeof h === 'object') {
        if (h.date && parseLocalDate(h.date)) activeDates.add(h.date);
        if (Array.isArray(h.history)) {
          for (const d of h.history) {
            if (typeof d === 'string' && parseLocalDate(d)) activeDates.add(d);
          }
        }
      }
    }

    // 6. Journal entries
    for (const j of journal) {
      if (j && j.date && parseLocalDate(j.date)) activeDates.add(j.date);
      else if (j && typeof j.createdAt === 'string' && parseLocalDate(j.createdAt.slice(0, 10))) {
        activeDates.add(j.createdAt.slice(0, 10));
      }
    }

    // 7. Intentions / Daily reflection
    if (Array.isArray(intentions)) {
      for (const it of intentions) {
        if (it && it.date && parseLocalDate(it.date)) activeDates.add(it.date);
      }
    } else {
      for (const [d, val] of Object.entries(intentions)) {
        if (parseLocalDate(d) && val && (typeof val === 'string' ? val.trim() : (val.text || val.mood))) {
          activeDates.add(d);
        }
      }
    }

    // 8. Wellness hydration / sleep check-ins
    for (const [d, val] of Object.entries(wellness)) {
      if (parseLocalDate(d) && val && (Number(val.water) > 0 || val.sleep || val.mood)) {
        activeDates.add(d);
      }
    }

    // Generate last 7 days and last 30 days
    const past7Days = [];
    for (let i = 0; i < 7; i++) {
      past7Days.push(addLocalDays(todayStr, -i));
    }
    const past30Days = [];
    for (let i = 0; i < 30; i++) {
      past30Days.push(addLocalDays(todayStr, -i));
    }

    const past7Set = new Set(past7Days);

    let activeDays7d = 0;
    for (const d of past7Days) {
      if (activeDates.has(d)) activeDays7d += 1;
    }
    const consistencyScore7d = Math.round((activeDays7d / 7) * 100);

    let activeDays30d = 0;
    for (const d of past30Days) {
      if (activeDates.has(d)) activeDays30d += 1;
    }
    const consistencyScore30d = Math.round((activeDays30d / 30) * 100);

    // Current streak (consecutive active days up to today or yesterday)
    let streakDays = 0;
    let cursor = activeDates.has(todayStr) ? todayStr : addLocalDays(todayStr, -1);
    while (activeDates.has(cursor) && streakDays < 3660) {
      streakDays += 1;
      cursor = addLocalDays(cursor, -1);
    }

    // Tasks 7d velocity
    let scheduledTasks7d = 0;
    let completedTasks7d = 0;
    for (const t of tasks) {
      if (!t) continue;
      const d = t.date || (t.completedAt && t.completedAt.slice(0, 10));
      if (d && past7Set.has(d)) {
        scheduledTasks7d += 1;
        if (t.done) completedTasks7d += 1;
      } else if (t.done && t.completedAt && past7Set.has(t.completedAt.slice(0, 10))) {
        completedTasks7d += 1;
      }
    }
    const taskVelocityRate = scheduledTasks7d > 0
      ? Math.round((completedTasks7d / scheduledTasks7d) * 100)
      : (completedTasks7d > 0 ? 100 : 0);

    // Focus minutes 7d and cadence
    let focusMinutes7d = 0;
    let focusDaysCount7d = 0;
    let peakFocusDay = '';
    let maxFocusSess = 0;
    const focusCadence7d = past7Days.map(d => {
      const sess = Math.max(0, Math.floor(Number(focusMap[d]) || 0));
      const mins = sess * 25;
      if (mins > 0) {
        focusDaysCount7d += 1;
        if (sess > maxFocusSess) {
          maxFocusSess = sess;
          peakFocusDay = d;
        }
      }
      return { date: d, sessions: sess, minutes: mins };
    }).reverse();

    for (const d of past7Days) {
      const sess = Math.max(0, Math.floor(Number(focusMap[d]) || 0));
      focusMinutes7d += sess * 25;
    }

    const focusQualityScore = Math.min(100, Math.round((focusMinutes7d / 175) * 100)); // 175m = 7 sprints (25m each)

    // Workouts 7d
    let workoutDays7d = 0;
    for (const w of workouts) {
      if (w && w.date && past7Set.has(w.date)) workoutDays7d += 1;
    }

    // Area breakdown from YearRing ticks
    const areaBreakdown = yrAreas.map(area => {
      const areaTicks = yrTicks.filter(t => t && t.areaId === area.id);
      const ticks7d = areaTicks.filter(t => past7Set.has(t.date)).length;
      return {
        id: area.id,
        name: area.name || area.id,
        dailyGoal: area.dailyGoal || '',
        ticks7d,
        ticksTotal: areaTicks.length,
        completionRate7d: Math.round((ticks7d / 7) * 100)
      };
    });

    const sortedByActivity = [...areaBreakdown].sort((a, b) => {
      if (a.ticks7d !== b.ticks7d) return a.ticks7d - b.ticks7d;
      return a.ticksTotal - b.ticksTotal;
    });

    const neglectedArea = sortedByActivity.length > 0 ? sortedByActivity[0] : null;
    const strongestArea = sortedByActivity.length > 0 ? sortedByActivity[sortedByActivity.length - 1] : null;

    let onePercentStep = '';
    let onePercentCategory = 'focus';
    if (neglectedArea && neglectedArea.ticks7d === 0) {
      onePercentStep = `Dedicate 15m to ${neglectedArea.name}${neglectedArea.dailyGoal ? ` (${neglectedArea.dailyGoal})` : ''} to balance your week.`;
      onePercentCategory = 'area';
    } else if (focusMinutes7d < 50) {
      onePercentStep = 'Complete one 25m deep-work focus sprint today.';
      onePercentCategory = 'focus';
    } else if (scheduledTasks7d > completedTasks7d) {
      onePercentStep = 'Clear your #1 scheduled task before opening social media.';
      onePercentCategory = 'tasks';
    } else if (workoutDays7d < 2) {
      onePercentStep = 'Take a 20m restorative walk or stretch session.';
      onePercentCategory = 'wellness';
    } else {
      onePercentStep = 'Review tomorrow\'s priorities and lock in your top 3 daily wins.';
      onePercentCategory = 'planning';
    }

    // Previous 7 days (days -7..-13) for honest week-over-week comparison
    const prev7Days = [];
    for (let i = 7; i < 14; i++) {
      prev7Days.push(addLocalDays(todayStr, -i));
    }
    const prev7Set = new Set(prev7Days);
    let prevActiveDays = 0;
    for (const d of prev7Days) {
      if (activeDates.has(d)) prevActiveDays += 1;
    }
    const prevConsistencyScore = Math.round((prevActiveDays / 7) * 100);

    let prevFocusMinutes = 0;
    for (const d of prev7Days) {
      prevFocusMinutes += Math.max(0, Math.floor(Number(focusMap[d]) || 0)) * 25;
    }

    let prevScheduledTasks = 0;
    let prevCompletedTasks = 0;
    let overdueTasksCount = 0;
    const slippedTasks = [];
    const tasksDoneByDate = {};
    for (const t of tasks) {
      if (!t) continue;
      const d = t.date || (t.completedAt && t.completedAt.slice(0, 10));
      if (t.done && d) {
        tasksDoneByDate[d] = (tasksDoneByDate[d] || 0) + 1;
      }
      if (!t.done && t.date && parseLocalDate(t.date) && t.date < todayStr) {
        overdueTasksCount += 1;
        if (slippedTasks.length < 3 && t.title) slippedTasks.push(String(t.title).trim());
      }
      if (d && prev7Set.has(d)) {
        prevScheduledTasks += 1;
        if (t.done) prevCompletedTasks += 1;
      } else if (t.done && t.completedAt && prev7Set.has(t.completedAt.slice(0, 10))) {
        prevCompletedTasks += 1;
      }
    }
    const prevTasksRate = prevScheduledTasks > 0
      ? Math.round((prevCompletedTasks / prevScheduledTasks) * 100)
      : (prevCompletedTasks > 0 ? 100 : 0);

    // 30-day chronological intensity series for compact sparkline chart
    const dailySeries30d = past30Days.slice().reverse().map((d) => {
      const active = activeDates.has(d);
      const mins = Math.max(0, Math.floor(Number(focusMap[d]) || 0)) * 25;
      const done = tasksDoneByDate[d] || 0;
      const score = !active ? 0 : (mins >= 50 || done >= 3 ? 3 : (mins > 0 || done >= 1 ? 2 : 1));
      return { date: d, active, focusMinutes: mins, tasksDone: done, score };
    });

    const coachingPrompts = [
      neglectedArea ? `Coach me on rebalancing ${neglectedArea.name}` : `Coach me on maintaining daily consistency`,
      `Review my 7-day focus momentum (${focusMinutes7d}m logged, ${focusQualityScore}% quality score)`,
      `How can I make a 1% improvement today?`
    ];

    return {
      todayKey: todayStr,
      consistencyScore7d,
      consistencyScore30d,
      activeDays7d,
      activeDays30d,
      streakDays,
      tasksVelocity: {
        completed: completedTasks7d,
        scheduled: scheduledTasks7d,
        rate: taskVelocityRate
      },
      focusMinutes7d,
      focusQualityScore,
      focusDaysCount7d,
      peakFocusDay,
      focusCadence7d,
      workoutDays7d,
      overdueTasksCount,
      slippedTasks,
      prevWeek: {
        consistencyScore: prevConsistencyScore,
        activeDays: prevActiveDays,
        focusMinutes: prevFocusMinutes,
        tasksCompleted: prevCompletedTasks,
        tasksScheduled: prevScheduledTasks,
        tasksRate: prevTasksRate
      },
      deltas: {
        consistency: consistencyScore7d - prevConsistencyScore,
        focusMinutes: focusMinutes7d - prevFocusMinutes,
        tasksRate: taskVelocityRate - prevTasksRate
      },
      dailySeries30d,
      areaBreakdown,
      strongestArea,
      neglectedArea,
      onePercentStep,
      onePercentCategory,
      coachingPrompts
    };
  }

  function parseQuickTaskInput(rawInput, fallbackDate = '') {
    let text = String(rawInput || '').trim();
    if (!text) return null;

    let priority = 'Medium';
    const prioMatch = text.match(/(?:^|\s)!(high|hi|urgent|med|medium|low)(?=\s|$)/i);
    if (prioMatch) {
      const p = prioMatch[1].toLowerCase();
      if (p === 'high' || p === 'hi' || p === 'urgent') priority = 'High';
      else if (p === 'low') priority = 'Low';
      else priority = 'Medium';
      text = text.replace(prioMatch[0], ' ');
    }

    let category = 'Personal';
    const catMatch = text.match(/(?:^|\s)#(uni|study|work|personal|health|wellness|coding|code|selfcare|faith)(?=\s|$)/i);
    if (catMatch) {
      const c = catMatch[1].toLowerCase();
      if (c === 'uni' || c === 'study') category = 'Uni';
      else if (c === 'work') category = 'Work';
      else if (c === 'health' || c === 'wellness' || c === 'selfcare') category = 'Wellness';
      else if (c === 'coding' || c === 'code') category = 'Coding';
      else if (c === 'faith') category = 'Faith';
      else category = 'Personal';
      text = text.replace(catMatch[0], ' ');
    }

    let time = '';
    const ampmMatch = text.match(/(?:^|\s)(\d{1,2})(?::(\d{2}))?\s*(am|pm)(?=\s|$)/i);
    if (ampmMatch) {
      let hh = Number(ampmMatch[1]);
      const mm = Number(ampmMatch[2] || 0);
      const ap = ampmMatch[3].toLowerCase();
      if (hh >= 1 && hh <= 12 && mm >= 0 && mm <= 59) {
        if (ap === 'pm' && hh !== 12) hh += 12;
        if (ap === 'am' && hh === 12) hh = 0;
        time = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
        text = text.replace(ampmMatch[0], ' ');
      }
    } else {
      const t24Match = text.match(/(?:^|\s)([01]?\d|2[0-3]):([0-5]\d)(?=\s|$)/);
      if (t24Match) {
        time = `${String(Number(t24Match[1])).padStart(2, '0')}:${t24Match[2]}`;
        text = text.replace(t24Match[0], ' ');
      }
    }

    const title = text.replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!title) return null;

    return {
      title,
      date: fallbackDate && parseLocalDate(fallbackDate) ? fallbackDate : localDateString(),
      time,
      priority,
      category
    };
  }

  const api = {
    COLLECTIONS, MAX_BACKUP_BYTES, blankData, localDateString, parseLocalDate,
    addLocalDays, startOfLocalWeek, cloneJson, validateBackup, parseBackupText,
    mergeByUpdatedAt, resolveCollectionSync, safeExternalUrl,
    DEFAULT_WORKER_ORIGIN, resolveApiOrigin, normalizeApiOrigin, isStaticPagesHost, isBackendOriginMissing, fridayApiUrl, fridayWsUrl,
    normalizeFridayMessage, mergeFridayMessages, mergeFridayThreads,
    FOCUS_REWARDS, computeFocusProgress, computeGrowthReview, parseQuickTaskInput
  };

  root.DIARY75Core = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);


