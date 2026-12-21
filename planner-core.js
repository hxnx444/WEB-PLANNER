/* DIARY75 core utilities. Deliberately dependency-free for the standalone PWA. */
(function (root) {
  'use strict';
  const COLLECTIONS = ['tasks','events','journal','assessments','goals','workouts','resources'];
  const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
  const blankData = () => Object.fromEntries(COLLECTIONS.map(k => [k, []]));
  const pad = n => String(n).padStart(2, '0');
  const localDateString = (date = new Date()) => `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;
  const parseLocalDate = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [y,m,d] = value.split('-').map(Number);
    const date = new Date(y,m-1,d,12,0,0,0);
    return date.getFullYear()===y && date.getMonth()===m-1 && date.getDate()===d ? date : null;
  };
  const addLocalDays = (value, amount) => {
    const date = parseLocalDate(value);
    if (!date || !Number.isInteger(amount)) throw new TypeError('A valid YYYY-MM-DD date and integer day offset are required.');
    date.setDate(date.getDate()+amount);
    return localDateString(date);
  };
  const startOfLocalWeek = value => {
    const date = parseLocalDate(value);
    if (!date) throw new TypeError('A valid YYYY-MM-DD date is required.');
    date.setDate(date.getDate()-((date.getDay()+6)%7));
    return localDateString(date);
  };
  function validateBackup(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Backup must be a JSON object.');
    const clean = blankData();
    for (const key of COLLECTIONS) {
      if (value[key] === undefined) continue;
      if (!Array.isArray(value[key])) throw new Error(`Backup section "${key}" must be a list.`);
      const ids = new Set();
      clean[key] = value[key].map((item, index) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`Invalid ${key} item at row ${index+1}.`);
        if (typeof item.id !== 'string' || !/^[A-Za-z0-9_-]{1,120}$/.test(item.id)) throw new Error(`Missing or invalid ID in ${key} row ${index+1}.`);
        if (ids.has(item.id)) throw new Error(`Duplicate ID in ${key}: ${item.id}.`);
        ids.add(item.id);
        for (const [field, val] of Object.entries(item)) {
          if (typeof val === 'string' && val.length > 100000) throw new Error(`A field in ${key} is too large.`);
          if (val !== null && typeof val === 'object') throw new Error(`Nested data is not supported in ${key} row ${index+1}.`);
        }
        return {...item};
      });
    }
    return clean;
  }
  function mergeByUpdatedAt(localItems, cloudItems) {
    const merged = new Map((Array.isArray(localItems) ? localItems : []).map(item => [item.id, {...item}]));
    for (const cloud of (Array.isArray(cloudItems) ? cloudItems : [])) {
      const local = merged.get(cloud.id);
      if (!local || Number(cloud.updatedAt || 0) > Number(local.updatedAt || 0)) merged.set(cloud.id, {...cloud});
    }
    return [...merged.values()];
  }
  function resolveCollectionSync(localItems, cloudItems, localTombstones = {}, remoteCollection = '') {
    const items = new Map((Array.isArray(localItems) ? localItems : []).map(item => [item.id, {...item}]));
    const tombstones = {...localTombstones};
    const prefix = `${remoteCollection}:`;
    const cloudById = new Map((Array.isArray(cloudItems) ? cloudItems : []).map(item => [item.id, item]));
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
      if (cloud && !cloud._deleted && (!local || cloudUpdatedAt > localUpdatedAt)) items.set(id, {...cloud});
      if (local && (!cloud || cloudUpdatedAt >= localUpdatedAt)) delete tombstones[key];
    }
    return {items:[...items.values()], tombstones};
  }
  function safeExternalUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : ''; }
    catch { return ''; }
  }
  function parseBackupText(text) {
    if (typeof text !== 'string' || new TextEncoder().encode(text).length > MAX_BACKUP_BYTES) throw new Error('Backup is too large. Maximum size is 5 MB.');
    let parsed;
    try { parsed = JSON.parse(text); } catch { throw new Error('The selected file is not valid JSON.'); }
    return validateBackup(parsed);
  }
  const api = { COLLECTIONS, MAX_BACKUP_BYTES, blankData, localDateString, parseLocalDate, addLocalDays, startOfLocalWeek, validateBackup, parseBackupText, mergeByUpdatedAt, resolveCollectionSync, safeExternalUrl };
  root.DIARY75Core = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
