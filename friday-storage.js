/* DIARY75 Storage & Smart Helpers — zero-cost, browser-safe module:
 * - IndexedDB big-object store (repo index & cold memory archive) with localStorage fallback
 * - Storage usage & backup health report
 * - SM-2 spaced repetition helper for Study Decks
 * - Lightweight client-side PDF text extractor (plain + FlateDecode streams via DecompressionStream)
 * - Casual date/deadline detector for quiet inline action chips
 * - Arabic/English browser speech language selector
 */
(function (root) {
  'use strict';

  const IDB_NAME = 'diary75_big_store_v1';
  const IDB_STORE = 'kv';

  function openBigStore() {
    return new Promise((resolve) => {
      try {
        if (typeof indexedDB === 'undefined') { resolve(null); return; }
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async function idbGet(key) {
    const db = await openBigStore();
    if (!db || !key) return undefined;
    try {
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(String(key));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(undefined);
      });
    } catch {
      return undefined;
    }
  }

  async function idbSet(key, val) {
    const db = await openBigStore();
    if (!db || !key) return false;
    try {
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        if (val === null || val === undefined) store.delete(String(key));
        else store.put(val, String(key));
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch {
      return false;
    }
  }

  function getStorageHealth({ repoIndex = null, archiveCount = 0 } = {}) {
    let lsBytes = 0;
    let lsKeys = 0;
    try {
      if (typeof localStorage !== 'undefined') {
        lsKeys = localStorage.length;
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i) || '';
          const v = localStorage.getItem(k) || '';
          lsBytes += (k.length + v.length) * 2;
        }
      }
    } catch {}
    const quotaBytes = 5 * 1024 * 1024;
    const usedKb = Math.round(lsBytes / 1024);
    const pct = Math.min(100, Math.round((lsBytes / quotaBytes) * 100));
    const repoBytes = repoIndex ? JSON.stringify(repoIndex).length : 0;
    return {
      lsKeys,
      usedBytes: lsBytes,
      usedKb,
      quotaPct: pct,
      archiveCount: Number(archiveCount) || 0,
      repoFiles: Number(repoIndex?.fileCount) || 0,
      repoKb: Math.round(repoBytes / 1024),
      status: pct >= 85 ? 'tight' : pct >= 60 ? 'warm' : 'healthy',
      label: pct >= 85 ? 'Nearly full — IndexedDB recommended' : pct >= 60 ? 'Moderate usage' : 'Healthy'
    };
  }

  // SM-2 spaced repetition helper: quality = 'again' | 'good' | 'easy'
  function computeNextReview(card = {}, quality = 'good', todayStr = '') {
    const baseDate = todayStr && /^\d{4}-\d{2}-\d{2}$/.test(todayStr)
      ? new Date(`${todayStr}T12:00:00`)
      : new Date();
    const prevInterval = Math.max(0, Number(card?.interval || 0));
    const prevEase = Math.max(1.3, Math.min(3.0, Number(card?.ease || 2.5)));
    const prevReps = Math.max(0, Number(card?.reps || 0));

    let interval = 1;
    let ease = prevEase;
    let reps = prevReps;

    if (quality === 'again') {
      reps = 0;
      interval = 1;
      ease = Math.max(1.3, Number((prevEase - 0.2).toFixed(2)));
    } else if (quality === 'easy') {
      reps = prevReps + 1;
      interval = prevReps === 0 ? 4 : prevReps === 1 ? 8 : Math.round(prevInterval * ease * 1.3);
      ease = Math.min(3.0, Number((prevEase + 0.15).toFixed(2)));
    } else {
      reps = prevReps + 1;
      interval = prevReps === 0 ? 1 : prevReps === 1 ? 3 : Math.round(prevInterval * ease);
    }
    interval = Math.max(1, Math.min(180, interval));
    const due = new Date(baseDate.getTime() + interval * 86400000);
    const dueStr = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`;
    return {
      ...card,
      interval,
      ease,
      reps,
      lastQuality: quality,
      dueDate: dueStr,
      lastReviewedAt: new Date().toISOString()
    };
  }

  function getDueCardsSummary(decks = [], todayStr = '') {
    const t = todayStr || new Date().toISOString().slice(0, 10);
    let totalCards = 0;
    let dueCards = 0;
    const byDeck = {};
    for (const d of (Array.isArray(decks) ? decks : [])) {
      const cards = Array.isArray(d?.cards) ? d.cards : [];
      totalCards += cards.length;
      const due = cards.filter(c => !c?.dueDate || String(c.dueDate) <= t).length;
      dueCards += due;
      if (d?.id) byDeck[d.id] = { total: cards.length, due };
    }
    return { totalCards, dueCards, byDeck };
  }

  function unescapePdfString(s = '') {
    return String(s || '')
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\r')
      .replace(/\\t/g, '\t')
      .replace(/\\\(/g, '(')
      .replace(/\\\)/g, ')')
      .replace(/\\\\/g, '\\')
      .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));
  }

  function extractTextTokensFromPdfChunk(chunk = '') {
    const out = [];
    const tjRe = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
    let m;
    while ((m = tjRe.exec(chunk)) !== null) {
      const txt = unescapePdfString(m[1]).trim();
      if (txt) out.push(txt);
    }
    const arrayRe = /\[([\s\S]*?)\]\s*TJ/g;
    while ((m = arrayRe.exec(chunk)) !== null) {
      const inner = m[1];
      const parts = [];
      const litRe = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
      let pm;
      while ((pm = litRe.exec(inner)) !== null) parts.push(unescapePdfString(pm[1]));
      const joined = parts.join('').replace(/\s+/g, ' ').trim();
      if (joined) out.push(joined);
    }
    return out;
  }

  async function extractPdfTextSimple(arrayBuffer) {
    if (!arrayBuffer) return '';
    const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
    const latin = new TextDecoder('latin1').decode(bytes);
    const chunks = [];
    const direct = extractTextTokensFromPdfChunk(latin);
    if (direct.length) chunks.push(...direct);

    // Try decompressing FlateDecode streams via browser DecompressionStream when available
    if (typeof DecompressionStream !== 'undefined') {
      const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
      let m;
      let count = 0;
      while ((m = streamRe.exec(latin)) !== null && count < 40) {
        count += 1;
        const startOffset = m.index + m[0].indexOf(m[1]);
        const endOffset = startOffset + m[1].length;
        const slice = bytes.subarray(startOffset, endOffset);
        if (slice.length < 8 || slice.length > 512000) continue;
        try {
          const ds = new DecompressionStream('deflate');
          const writer = ds.writable.getWriter();
          writer.write(slice);
          writer.close();
          const resp = new Response(ds.readable);
          const text = await resp.text();
          const parsed = extractTextTokensFromPdfChunk(text);
          if (parsed.length) chunks.push(...parsed);
        } catch {}
      }
    }
    const result = chunks
      .join('\n')
      .replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u024F\u0600-\u06FF]/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return result.slice(0, 24000);
  }

  function detectCasualDeadlineChips(userText = '', todayStr = '') {
    const text = String(userText || '').trim();
    if (!text || text.length > 360) return [];
    const base = todayStr && /^\d{4}-\d{2}-\d{2}$/.test(todayStr)
      ? new Date(`${todayStr}T12:00:00`)
      : new Date();
    const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    const hasDateHint = /\b(today|tomorrow|tonight|next\s+(?:mon|tue|wed|thu|fri|sat|sun)\w*|this\s+(?:mon|tue|wed|thu|fri|sat|sun)\w*|on\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\s+\d{1,2}|\d{4}-\d{2}-\d{2})\b|بكرة|بكره|النهاردة|الأسبوع الجاي/i.test(text);
    const isUni = /\b(exam|midterm|final|quiz|lab|assignment|lecture|report|presentation|project\s+due|submit|deadline|hw|homework)\b|امتحان|كويز|ميدتيرم|فاينال|تسليم|لاب/i.test(text);
    const isTask = !isUni && /\b(need to|have to|remind me|don't forget|gotta|should|must|email|call|buy|fix|finish)\b|لازم|محتاج(?:ة)?|متنسيش/i.test(text);
    if (!hasDateHint || (!isUni && !isTask)) return [];

    let date = fmt(base);
    if (/\btomorrow\b|بكرة|بكره/i.test(text)) {
      date = fmt(new Date(base.getTime() + 86400000));
    } else if (/\d{4}-\d{2}-\d{2}/.test(text)) {
      date = text.match(/\d{4}-\d{2}-\d{2}/)[0];
    } else {
      const dayMatch = text.match(/\b(?:next|this)\s+(sun|mon|tue|wed|thu|fri|sat)\w*/i);
      if (dayMatch) {
        const map = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
        const target = map[dayMatch[1].toLowerCase().slice(0, 3)];
        let diff = (target - base.getDay() + 7) % 7;
        if (diff === 0 || /\bnext\b/i.test(dayMatch[0])) diff = diff === 0 ? 7 : diff;
        date = fmt(new Date(base.getTime() + diff * 86400000));
      }
    }

    const title = text
      .replace(/^(?:i\s+(?:have|got|need to|gotta)|remember to|don't forget to|remind me to|my)\s+/i, '')
      .replace(/\s+(?:today|tomorrow|tonight|next\s+\w+|this\s+\w+|on\s+[a-z]+\s+\d{1,2}|\d{4}-\d{2}-\d{2})\.?$/i, '')
      .trim()
      .slice(0, 64);
    if (title.length < 3) return [];

    return [{
      kind: isUni ? 'uni' : 'task',
      label: isUni ? `＋ Add to Uni (${date})` : `＋ Add task (${date})`,
      title: title.charAt(0).toUpperCase() + title.slice(1),
      date
    }];
  }

  function detectSpeechLang(text = '') {
    const s = String(text || '').trim();
    if (!s) return 'en-GB';
    const arabicChars = (s.match(/[\u0600-\u06FF]/g) || []).length;
    const latinChars = (s.match(/[A-Za-z]/g) || []).length;
    if (arabicChars >= 4 && arabicChars >= latinChars * 0.35) {
      return 'ar-EG';
    }
    return 'en-GB';
  }

  const API = Object.freeze({
    IDB_NAME,
    IDB_STORE,
    idbGet,
    idbSet,
    getStorageHealth,
    computeNextReview,
    getDueCardsSummary,
    extractPdfTextSimple,
    detectCasualDeadlineChips,
    detectSpeechLang
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.DIARY75Storage = API;
})(typeof window !== 'undefined' ? window : globalThis);
