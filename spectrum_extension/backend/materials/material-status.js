// Material status, data side: which course files are already on this computer and which already have
// notes, even when they are spread over several folders. Three signals:
//  1. what SPeCTRUM Pro itself saved (chrome.storage.local `matDownloadLog`, `matNotesLog`);
//  2. a recursive scan of the folders the student registers (plus the materials and notes folders),
//     cached as `matStatusScanCache`;
//  3. file names compared loosely: case, extension (pdf / pptx), " (2)" / " copy" suffixes and
//     punctuation are ignored.
// UI: frontend/materials/material-status-ui.js.
'use strict';

const MAT_STATUS_ROOTS_KEY = 'statusRoots';          // IndexedDB (spectrum-pro-weekly / handles): [{ handle, kind }]
const MAT_STATUS_CACHE_KEY = 'matStatusScanCache';   // chrome.storage.local
const MAT_DOWNLOAD_LOG_KEY = 'matDownloadLog';
const MAT_NOTES_LOG_KEY = 'matNotesLog';
const MAT_STATUS_MAX_ENTRIES = 30000;
const MAT_STATUS_DOC_EXTS = ['pdf', 'pptx', 'ppt', 'docx', 'doc', 'xlsx', 'xls', 'zip', 'txt', 'png', 'jpg', 'jpeg', 'mp4', 'ipynb', 'py', 'java', 'c', 'cpp', 'r', 'm', 'csv'];

let matStatusMem = { cache: null, downloadLog: null, notesLog: null };

// "Lecture 3 - Sorting (2).PDF" -> "lecture3sorting"
function matStatusNorm(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\.[a-z0-9]{1,5}$/i, '')
    .replace(/\s*\(\d+\)\s*$/, '')
    .replace(/\s*[-_ ]?(copy|副本|salinan)\s*\d*$/, '')
    .replace(/[^a-z0-9一-鿿]+/g, '');
}

// Names a Moodle file might have on disk: its title, the file name in a pluginfile URL, and what we saved it as.
function matStatusCandidates(file, logEntry) {
  const out = new Set();
  const add = (v) => { const n = matStatusNorm(v); if (n.length >= 3) out.add(n); };
  add(file && file.title);
  const url = String((file && (file.realDownloadUrl || file.url)) || '');
  if (/pluginfile\.php/.test(url)) {
    try { add(decodeURIComponent(url.split('?')[0].split('/').pop())); } catch (e) {}
  }
  if (logEntry && logEntry.filename) add(logEntry.filename);
  return Array.from(out);
}

async function matStatusLoadLogs() {
  if (matStatusMem.downloadLog && matStatusMem.notesLog) return;
  try {
    const r = await chrome.storage.local.get([MAT_DOWNLOAD_LOG_KEY, MAT_NOTES_LOG_KEY, MAT_STATUS_CACHE_KEY]);
    matStatusMem.downloadLog = r[MAT_DOWNLOAD_LOG_KEY] || {};
    matStatusMem.notesLog = r[MAT_NOTES_LOG_KEY] || {};
    matStatusMem.cache = r[MAT_STATUS_CACHE_KEY] || null;
  } catch (e) {
    matStatusMem.downloadLog = {};
    matStatusMem.notesLog = {};
  }
}

function matStatusTrim(obj, max) {
  const keys = Object.keys(obj);
  if (keys.length <= max) return obj;
  keys.sort((a, b) => (obj[a].ts || 0) - (obj[b].ts || 0)).slice(0, keys.length - max).forEach(k => delete obj[k]);
  return obj;
}

// Called by the weekly downloader for every file it saves.
async function matStatusRecordDownload(match, filename, path) {
  await matStatusLoadLogs();
  const url = (match && match.file && match.file.url) || '';
  if (!url) return;
  matStatusMem.downloadLog[url] = { filename, path, ts: Date.now() };
  matStatusTrim(matStatusMem.downloadLog, 5000);
  try { await chrome.storage.local.set({ [MAT_DOWNLOAD_LOG_KEY]: matStatusMem.downloadLog }); } catch (e) {}
}

// Called after a note is written (slide-notes.js).
async function matStatusRecordNote(baseName, path) {
  await matStatusLoadLogs();
  const key = matStatusNorm(baseName);
  if (!key) return;
  matStatusMem.notesLog[key] = { path, ts: Date.now() };
  matStatusTrim(matStatusMem.notesLog, 5000);
  try { await chrome.storage.local.set({ [MAT_NOTES_LOG_KEY]: matStatusMem.notesLog }); } catch (e) {}
}

async function matStatusHasNote(baseName) {
  await matStatusLoadLogs();
  const key = matStatusNorm(baseName);
  if (!key) return false;
  if (matStatusMem.notesLog[key]) return true;
  return !!(matStatusMem.cache && matStatusMem.cache.notes && matStatusMem.cache.notes[key]);
}

// --- Scan roots (folder handles in IndexedDB) ----------------------------------------------------------

async function matStatusGetRoots() {
  if (typeof weeklyMatIdbGet !== 'function') return [];
  const list = await weeklyMatIdbGet(MAT_STATUS_ROOTS_KEY);
  return Array.isArray(list) ? list.filter(r => r && r.handle) : [];
}

async function matStatusSetRoots(list) {
  if (typeof weeklyMatIdbSet === 'function') await weeklyMatIdbSet(MAT_STATUS_ROOTS_KEY, list);
}

// Registered roots plus the materials folder and the notes folder, without duplicates.
async function matStatusAllRoots() {
  const out = [];
  const add = async (handle, kind, builtin) => {
    if (!handle) return;
    for (const r of out) {
      try { if (await r.handle.isSameEntry(handle)) { if (kind === 'notes') r.kind = 'both'; return; } } catch (e) {}
    }
    out.push({ handle, kind, builtin: !!builtin });
  };
  if (typeof weeklyMatIdbGet === 'function') await add(await weeklyMatIdbGet(WEEKLY_MAT_DIR_KEY), 'materials', true);
  if (typeof aiNotesGetDir === 'function') await add(await aiNotesGetDir(), 'notes', true);
  for (const r of await matStatusGetRoots()) await add(r.handle, r.kind || 'both', false);
  return out;
}

// Must run in a click handler (permission prompt). Returns the roots that are readable now.
async function matStatusEnsureRead(roots) {
  const ok = [];
  for (const r of roots) {
    try {
      let p = await r.handle.queryPermission({ mode: 'read' });
      if (p !== 'granted') p = await r.handle.requestPermission({ mode: 'read' });
      r.granted = p === 'granted';
    } catch (e) {
      r.granted = false;
    }
    if (r.granted) ok.push(r);
  }
  return ok;
}

// Walks the readable roots. Files -> cache.files[norm] = path; Markdown -> cache.notes[norm] = path.
async function matStatusScan(roots, onProgress) {
  const files = {};
  const notes = {};
  let count = 0;
  const walk = async (dir, path, depth, kind) => {
    if (depth > 7 || count > MAT_STATUS_MAX_ENTRIES) return;
    let entries;
    try { entries = dir.values(); } catch (e) { return; }
    try {
      for await (const entry of entries) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        const p = `${path}/${entry.name}`;
        if (entry.kind === 'directory') {
          await walk(entry, p, depth + 1, kind);
        } else {
          count++;
          const ext = (entry.name.split('.').pop() || '').toLowerCase();
          const norm = matStatusNorm(entry.name);
          if (!norm) continue;
          if (ext === 'md') notes[norm] = p;
          else if (MAT_STATUS_DOC_EXTS.includes(ext) && kind !== 'notes') files[norm] = p;
          if (onProgress && count % 200 === 0) onProgress(count);
        }
        if (count > MAT_STATUS_MAX_ENTRIES) return;
      }
    } catch (e) { /* unreadable folder */ }
  };
  for (const r of roots) await walk(r.handle, r.handle.name, 0, r.kind);
  const cache = { ts: Date.now(), count, files, notes, roots: roots.map(r => r.handle.name) };
  matStatusMem.cache = cache;
  try { await chrome.storage.local.set({ [MAT_STATUS_CACHE_KEY]: cache }); } catch (e) {}
  return cache;
}

// { downloaded: path | '', note: path | '' } for one Moodle file.
function matStatusOfFile(file) {
  const log = (matStatusMem.downloadLog || {})[file && file.url];
  const cache = matStatusMem.cache || { files: {}, notes: {} };
  const cands = matStatusCandidates(file, log);
  let downloaded = '';
  let note = '';
  for (const c of cands) {
    if (!downloaded && cache.files && cache.files[c]) downloaded = cache.files[c];
    if (!note && cache.notes && cache.notes[c]) note = cache.notes[c];
    if (!note && matStatusMem.notesLog && matStatusMem.notesLog[c]) note = matStatusMem.notesLog[c].path || 'note';
  }
  // Saved by SPeCTRUM Pro but not found in a scan yet (folder not registered, or no scan done).
  if (!downloaded && log) downloaded = log.path || log.filename || 'saved';
  return { downloaded, note };
}

// Every file of every scanned course with its status: [{ course, section, file, ext, weekNum, downloaded, note }]
async function matStatusBuild() {
  await matStatusLoadLogs();
  const courses = (typeof weeklyMatCourses === 'function') ? weeklyMatCourses() : [];
  const out = [];
  courses.forEach((course) => {
    (course.sections || []).forEach((section) => {
      const weeks = (typeof weeklyMatExtractWeekNumbers === 'function') ? Array.from(weeklyMatExtractWeekNumbers(section.name || '')) : [];
      (section.files || []).forEach((file) => {
        if (!file || !file.url || file.type === 'folder') return;
        const ext = (typeof aiNotesFileExt === 'function') ? aiNotesFileExt(file) : '';
        const st = matStatusOfFile(file);
        out.push({ course, section, file, ext, weekNum: weeks.length ? Math.min(...weeks) : null, downloaded: st.downloaded, note: st.note });
      });
    });
  });
  return out;
}
