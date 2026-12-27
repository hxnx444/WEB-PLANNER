/* DIARY75 · Aesthetic Photo Gallery (Pinterest-style)
   Zero-download workflow: paste images directly (Ctrl/Cmd+V), paste any image URL,
   drag-and-drop photos straight from another browser tab or your device, or pick files.
   Organized by albums/collections with favorites, search, and a clean lightbox viewer.
   Persisted locally in IndexedDB with graceful localStorage fallback. */
(function () {
  'use strict';

  const DB_NAME = 'diary75_gallery_v1';
  const DB_STORE = 'state';
  const STATE_KEY = 'gallery_data';
  const LS_FALLBACK_KEY = 'diary75_gallery_meta_v1';

  const DEFAULT_ALBUMS = ['All', 'Inspo', 'Study', 'Style', 'Soft life'];

  let state = null;
  let activeAlbum = 'All';
  let activeTag = '';
  let onlyFavorites = false;
  let searchQuery = '';
  let lightboxId = '';
  let gridDensity = (() => {
    try { return localStorage.getItem('diary75_gallery_density') || 'balanced'; } catch { return 'balanced'; }
  })();
  let initialized = false;
  let dbPromise = null;

  function uid() {
    return 'gal_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function notify(msg) {
    if (typeof window.toast === 'function') window.toast(msg);
  }
  function isSafeImgSrc(src) {
    const s = String(src || '').trim();
    if (!s) return false;
    if (/^data:image\/(?:png|jpe?g|webp|gif|avif|bmp);base64,/i.test(s)) return true;
    if (s.startsWith('./assets/') || s.startsWith('/assets/')) return true;
    try {
      const u = new URL(s);
      return u.protocol === 'https:' || u.protocol === 'http:';
    } catch { return false; }
  }

  function defaultState() {
    return {
      albums: ['Inspo', 'Study', 'Style', 'Soft life'],
      items: [
        {
          id: 'seed_porsche',
          src: './assets/pink-porsche.jpg',
          caption: 'dream drive · pink porsche',
          album: 'Style',
          tags: ['pink', 'dream'],
          fav: true,
          source: 'local',
          createdAt: new Date().toISOString(),
        },
        {
          id: 'seed_cat',
          src: './assets/collage-sassy-cat.jpg',
          caption: 'mood of the day',
          album: 'Soft life',
          tags: ['cute', 'mood'],
          fav: false,
          source: 'local',
          createdAt: new Date().toISOString(),
        },
      ],
    };
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { reject(new Error('No IndexedDB')); return; }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function loadState() {
    try {
      const db = await openDb();
      const loaded = await new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, 'readonly');
        const req = tx.objectStore(DB_STORE).get(STATE_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
      if (loaded && Array.isArray(loaded.items)) return loaded;
    } catch {}
    try {
      const raw = localStorage.getItem(LS_FALLBACK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.items)) return parsed;
      }
    } catch {}
    return defaultState();
  }

  function persist() {
    if (!state) return;
    openDb()
      .then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(state, STATE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      }))
      .catch(() => {
        try { localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(state)); } catch {}
      });
  }

  function compressBlobOrFile(file, maxDim = 1280, quality = 0.85) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Read error'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image'));
        img.onload = () => {
          const w = img.naturalWidth || 1;
          const h = img.naturalHeight || 1;
          const scale = Math.min(1, maxDim / Math.max(w, h));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(w * scale));
          c.height = Math.max(1, Math.round(h * scale));
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, c.width, c.height);
          const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          resolve(mime === 'image/png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', quality));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  function addItem(src, caption = '', source = 'url', album = '') {
    if (!isSafeImgSrc(src)) {
      notify('Please paste a valid image or https:// image link.');
      return false;
    }
    const targetAlbum = album || (activeAlbum !== 'All' ? activeAlbum : (state.albums[0] || 'Inspo'));
    state.items.unshift({
      id: uid(),
      src: String(src).trim(),
      caption: String(caption || '').trim().slice(0, 120),
      album: targetAlbum,
      tags: [],
      fav: false,
      source,
      createdAt: new Date().toISOString(),
    });
    persist();
    renderAll();
    return true;
  }

  async function ingestFiles(files) {
    const list = Array.from(files || []).filter(f => f && /^image\//.test(f.type));
    if (!list.length) return 0;
    let added = 0;
    for (const f of list.slice(0, 12)) {
      try {
        const dataUrl = await compressBlobOrFile(f);
        const cap = (f.name || '').replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 60);
        if (addItem(dataUrl, cap && cap !== 'image' ? cap : '', 'upload')) added++;
      } catch {}
    }
    if (added) notify(`Added ${added} photo${added === 1 ? '' : 's'} to your gallery. ♡`);
    return added;
  }

  function parseTags(str) {
    return Array.from(new Set(
      String(str || '')
        .split(',')
        .map(t => t.trim().toLowerCase().replace(/^#+/, '').slice(0, 20))
        .filter(Boolean)
    )).slice(0, 6);
  }

  function getFiltered() {
    const q = searchQuery.trim().toLowerCase();
    return (state?.items || []).filter(it => {
      const tags = Array.isArray(it.tags) ? it.tags : [];
      if (onlyFavorites && !it.fav) return false;
      if (activeAlbum !== 'All' && it.album !== activeAlbum) return false;
      if (activeTag && !tags.includes(activeTag)) return false;
      if (q && !(
        String(it.caption || '').toLowerCase().includes(q) ||
        String(it.album || '').toLowerCase().includes(q) ||
        tags.some(t => t.includes(q))
      )) return false;
      return true;
    });
  }

  function renderTagBar() {
    const wrap = document.getElementById('galTagsBar');
    if (!wrap || !state) return;
    const tagSet = new Map();
    for (const it of state.items || []) {
      for (const t of Array.isArray(it.tags) ? it.tags : []) {
        tagSet.set(t, (tagSet.get(t) || 0) + 1);
      }
    }
    const tags = [...tagSet.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14);
    if (!tags.length) {
      wrap.hidden = true;
      wrap.innerHTML = '';
      return;
    }
    wrap.hidden = false;
    wrap.innerHTML = (activeTag ? `<button type="button" class="gal-tag-pill is-clear" data-gal-tag="">× Clear #${esc(activeTag)}</button>` : '')
      + tags.map(([t]) => `<button type="button" class="gal-tag-pill${activeTag === t ? ' active' : ''}" data-gal-tag="${esc(t)}">#${esc(t)}</button>`).join('');
    wrap.querySelectorAll('[data-gal-tag]').forEach(btn => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.galTag;
        activeTag = activeTag === next ? '' : next;
        renderTagBar();
        renderGrid();
      });
    });
  }

  function syncDensityUI() {
    const grid = document.getElementById('galGrid');
    if (grid) grid.dataset.density = gridDensity;
    document.querySelectorAll('[data-gal-density]').forEach(b => {
      b.classList.toggle('active', b.dataset.galDensity === gridDensity);
    });
  }

  function renderAlbums() {
    const wrap = document.getElementById('galAlbums');
    if (!wrap || !state) return;
    const all = ['All', ...(state.albums || [])];
    wrap.innerHTML = all.map(a =>
      `<button type="button" class="gal-album-pill${activeAlbum === a && !onlyFavorites ? ' active' : ''}" data-gal-album="${esc(a)}">${esc(a)}</button>`
    ).join('')
      + `<button type="button" class="gal-album-pill${onlyFavorites ? ' active' : ''}" id="galFavFilter">♥ Favorites</button>`
      + `<button type="button" class="gal-album-pill gal-album-add" id="galNewAlbumBtn">+ Album</button>`;

    wrap.querySelectorAll('[data-gal-album]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeAlbum = btn.dataset.galAlbum;
        onlyFavorites = false;
        renderAll();
      });
    });
    document.getElementById('galFavFilter')?.addEventListener('click', () => {
      onlyFavorites = !onlyFavorites;
      renderAll();
    });
    document.getElementById('galNewAlbumBtn')?.addEventListener('click', () => {
      const form = document.getElementById('galNewAlbumForm');
      if (form) { form.hidden = !form.hidden; if (!form.hidden) document.getElementById('galNewAlbumInput')?.focus(); }
    });
  }

  function renderGrid() {
    const grid = document.getElementById('galGrid');
    const countEl = document.getElementById('galCount');
    if (!grid || !state) return;
    const items = getFiltered();
    if (countEl) countEl.textContent = `${items.length} ${items.length === 1 ? 'photo' : 'photos'}`;

    if (!items.length) {
      grid.innerHTML = `<div class="gal-empty">
        <strong>No photos here yet</strong>
        <span>Press <kbd>Ctrl+V</kbd> / <kbd>⌘V</kbd> to paste any copied image, drop a photo from another tab, or paste an image link above.</span>
      </div>`;
      return;
    }

    syncDensityUI();
    grid.innerHTML = items.map(it => {
      const tags = Array.isArray(it.tags) ? it.tags : [];
      const tagsHtml = tags.length
        ? `<div class="gal-card-tags">${tags.slice(0, 3).map(t => `<button type="button" class="gal-mini-tag" data-gal-jump-tag="${esc(t)}">#${esc(t)}</button>`).join('')}</div>`
        : '';
      return `
      <figure class="gal-card" data-gal-id="${esc(it.id)}">
        <button type="button" class="gal-img-btn" data-gal-open="${esc(it.id)}" aria-label="Open ${esc(it.caption || 'photo')}">
          <img src="${esc(it.src)}" alt="${esc(it.caption || 'Saved gallery photo')}" loading="lazy">
        </button>
        <div class="gal-card-overlay">
          <button type="button" class="gal-fav-btn${it.fav ? ' is-fav' : ''}" data-gal-fav="${esc(it.id)}" aria-label="${it.fav ? 'Remove from favorites' : 'Favorite'}">${it.fav ? '♥' : '♡'}</button>
        </div>
        ${it.caption || it.album || tagsHtml ? `<figcaption class="gal-cap-wrap">
          ${it.caption || it.album ? `<div class="gal-cap">
            ${it.caption ? `<span class="gal-cap-text">${esc(it.caption)}</span>` : ''}
            ${it.album ? `<span class="gal-cap-album">${esc(it.album)}</span>` : ''}
          </div>` : ''}
          ${tagsHtml}
        </figcaption>` : ''}
      </figure>`;
    }).join('');

    grid.querySelectorAll('[data-gal-open]').forEach(btn => {
      btn.addEventListener('click', () => openLightbox(btn.dataset.galOpen));
    });
    grid.querySelectorAll('[data-gal-jump-tag]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        activeTag = activeTag === btn.dataset.galJumpTag ? '' : btn.dataset.galJumpTag;
        renderTagBar();
        renderGrid();
      });
    });
    grid.querySelectorAll('[data-gal-fav]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const it = state.items.find(x => x.id === btn.dataset.galFav);
        if (!it) return;
        it.fav = !it.fav;
        persist();
        renderGrid();
      });
    });
  }

  function openLightbox(id) {
    lightboxId = id;
    renderLightbox();
  }
  function closeLightbox() {
    lightboxId = '';
    const lb = document.getElementById('galLightbox');
    if (lb) lb.hidden = true;
  }
  function stepLightbox(dir) {
    const items = getFiltered();
    if (!items.length) return;
    const idx = items.findIndex(x => x.id === lightboxId);
    const next = (idx + dir + items.length) % items.length;
    lightboxId = items[next].id;
    renderLightbox();
  }
  function renderLightbox() {
    const lb = document.getElementById('galLightbox');
    const it = state?.items.find(x => x.id === lightboxId);
    if (!lb || !it) { closeLightbox(); return; }
    lb.hidden = false;
    const img = document.getElementById('galLbImg');
    const cap = document.getElementById('galLbCaption');
    const tagsEl = document.getElementById('galLbTags');
    const alb = document.getElementById('galLbAlbum');
    const fav = document.getElementById('galLbFavBtn');
    if (img) { img.src = it.src; img.alt = it.caption || 'Gallery photo'; }
    if (cap) cap.value = it.caption || '';
    if (tagsEl) tagsEl.value = (Array.isArray(it.tags) ? it.tags : []).join(', ');
    if (alb) {
      alb.innerHTML = (state.albums || []).map(a => `<option value="${esc(a)}"${a === it.album ? ' selected' : ''}>${esc(a)}</option>`).join('');
    }
    if (fav) { fav.textContent = it.fav ? '♥ Saved' : '♡ Favorite'; fav.classList.toggle('is-fav', it.fav); }
  }

  function handlePaste(e) {
    const page = document.getElementById('page-scrapbook');
    if (!page || !page.classList.contains('active')) return;
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    const isInput = tag === 'input' || tag === 'textarea';
    const dt = e.clipboardData;
    if (!dt) return;

    // 1. Direct image blob from clipboard (Copy Image on Pinterest, web, screenshot, etc.)
    const imgFiles = [];
    for (const item of Array.from(dt.items || [])) {
      if (item.kind === 'file' && /^image\//.test(item.type)) {
        const f = item.getAsFile();
        if (f) imgFiles.push(f);
      }
    }
    if (imgFiles.length) {
      e.preventDefault();
      ingestFiles(imgFiles);
      return;
    }

    // 2. Pasted image URL when not typing into a form field
    if (!isInput) {
      const text = (dt.getData('text/plain') || '').trim();
      if (/^https?:\/\/\S+$/i.test(text)) {
        e.preventDefault();
        if (addItem(text, '', 'url')) notify('Pinned image link to your gallery! ♡');
      }
    }
  }

  function renderAll() {
    renderAlbums();
    renderTagBar();
    renderGrid();
  }

  async function initGallery() {
    if (initialized) { renderAll(); return; }
    initialized = true;
    state = await loadState();
    renderAll();

    // Quick add URL form
    document.getElementById('galUrlForm')?.addEventListener('submit', e => {
      e.preventDefault();
      const input = document.getElementById('galUrlInput');
      const url = (input?.value || '').trim();
      if (!url) return;
      if (addItem(url, '', 'url')) {
        input.value = '';
        notify('Saved to your gallery! ♡');
      }
    });

    // Optional file upload fallback
    document.getElementById('galFileInput')?.addEventListener('change', async e => {
      const files = e.target.files;
      await ingestFiles(files);
      e.target.value = '';
    });

    // Search
    document.getElementById('galSearch')?.addEventListener('input', e => {
      searchQuery = e.target.value || '';
      renderGrid();
    });

    // Grid density switcher
    document.querySelectorAll('[data-gal-density]').forEach(btn => {
      btn.addEventListener('click', () => {
        gridDensity = btn.dataset.galDensity || 'balanced';
        try { localStorage.setItem('diary75_gallery_density', gridDensity); } catch {}
        syncDensityUI();
      });
    });

    // Create album
    document.getElementById('galNewAlbumForm')?.addEventListener('submit', e => {
      e.preventDefault();
      const input = document.getElementById('galNewAlbumInput');
      const name = (input?.value || '').trim().slice(0, 24);
      if (!name) return;
      if (!state.albums.includes(name)) state.albums.push(name);
      activeAlbum = name;
      onlyFavorites = false;
      input.value = '';
      e.target.hidden = true;
      persist();
      renderAll();
    });

    // Global paste when Gallery page is open
    document.addEventListener('paste', handlePaste);

    // Drag & drop images directly from other browser tabs or files
    const zone = document.getElementById('galDropZone');
    if (zone) {
      ['dragenter', 'dragover'].forEach(ev => zone.addEventListener(ev, e => {
        e.preventDefault();
        zone.classList.add('is-dragover');
      }));
      ['dragleave', 'drop'].forEach(ev => zone.addEventListener(ev, e => {
        e.preventDefault();
        zone.classList.remove('is-dragover');
      }));
      zone.addEventListener('drop', e => {
        const dt = e.dataTransfer;
        if (!dt) return;
        if (dt.files && dt.files.length) {
          ingestFiles(dt.files);
          return;
        }
        // Check dropped HTML <img src="..."> from another browser tab (e.g. Pinterest!)
        const htmlData = dt.getData('text/html') || '';
        const imgMatch = htmlData.match(/<img[^>]+src=["']([^"']+)["']/i);
        const url = imgMatch ? imgMatch[1] : (dt.getData('text/uri-list') || dt.getData('text/plain') || '').trim();
        if (url && isSafeImgSrc(url)) {
          addItem(url, '', 'drop');
          notify('Dropped right into your gallery! ♡');
        }
      });
    }

    // Lightbox controls
    document.getElementById('galLightbox')?.addEventListener('click', e => {
      if (e.target.id === 'galLightbox') closeLightbox();
    });
    document.getElementById('galLbClose')?.addEventListener('click', closeLightbox);
    document.getElementById('galLbPrev')?.addEventListener('click', () => stepLightbox(-1));
    document.getElementById('galLbNext')?.addEventListener('click', () => stepLightbox(1));
    document.getElementById('galLbCaption')?.addEventListener('input', e => {
      const it = state.items.find(x => x.id === lightboxId);
      if (!it) return;
      it.caption = e.target.value;
      persist();
      renderGrid();
    });
    document.getElementById('galLbTags')?.addEventListener('input', e => {
      const it = state.items.find(x => x.id === lightboxId);
      if (!it) return;
      it.tags = parseTags(e.target.value);
      persist();
      renderTagBar();
      renderGrid();
    });
    document.getElementById('galLbAlbum')?.addEventListener('change', e => {
      const it = state.items.find(x => x.id === lightboxId);
      if (!it) return;
      it.album = e.target.value;
      persist();
      renderGrid();
    });
    document.getElementById('galLbFavBtn')?.addEventListener('click', () => {
      const it = state.items.find(x => x.id === lightboxId);
      if (!it) return;
      it.fav = !it.fav;
      persist();
      renderLightbox();
      renderGrid();
    });
    document.getElementById('galLbDeleteBtn')?.addEventListener('click', () => {
      state.items = state.items.filter(x => x.id !== lightboxId);
      persist();
      closeLightbox();
      renderGrid();
      notify('Removed from gallery.');
    });

    document.addEventListener('keydown', e => {
      if (!lightboxId) return;
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowLeft') stepLightbox(-1);
      else if (e.key === 'ArrowRight') stepLightbox(1);
    });
  }

  window.DIARY75Scrapbook = {
    init: initGallery,
    render: renderAll,
    addItem,
  };
  window.DIARY75Gallery = window.DIARY75Scrapbook;
})();
