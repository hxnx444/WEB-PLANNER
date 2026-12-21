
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
        items.delete(id);
        tombstones[key] = deletedAt;
        continue;
      }
      if (localDeletedAt && cloudUpdatedAt > localDeletedAt) delete tombstones[key];
      if (cloudDeletedAt && localUpdatedAt > cloudDeletedAt) {
        delete tombstones[key];
        continue;
      }
      if (cloud && !cloud._deleted && (!local || cloudUpdatedAt > localUpdatedAt)) {
        items.set(id, cloneJson(cloud, 'cloud record'));
      }
      if (local && (!cloud || cloudUpdatedAt >= localUpdatedAt)) delete tombstones[key];
    }

    return { items: [...items.values()], tombstones };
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

  const api = {
    COLLECTIONS, MAX_BACKUP_BYTES, blankData, localDateString, parseLocalDate,
    addLocalDays, startOfLocalWeek, cloneJson, validateBackup, parseBackupText,
    mergeByUpdatedAt, resolveCollectionSync, safeExternalUrl
  };

  root.DIARY75Core = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
