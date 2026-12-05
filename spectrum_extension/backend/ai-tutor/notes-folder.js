// The AI notes folder: a FileSystemDirectoryHandle (e.g. inside an Obsidian vault synced by Google
// Drive) remembered in IndexedDB. Notes are written as <folder>/<Course>/<Name>.md; without a folder
// they go to Downloads/SPeCTRUM Notes/<Course>/ through chrome.downloads.
'use strict';

const AI_NOTES_IDB_NAME = 'spectrum-pro-ai';
const AI_NOTES_IDB_STORE = 'handles';
const AI_NOTES_DIR_KEY = 'notesDir';

function aiNotesIdbOpen() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(AI_NOTES_IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(AI_NOTES_IDB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function aiNotesGetDir() {
  try {
    const db = await aiNotesIdbOpen();
    return await new Promise((resolve) => {
      const req = db.transaction(AI_NOTES_IDB_STORE, 'readonly').objectStore(AI_NOTES_IDB_STORE).get(AI_NOTES_DIR_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
}

async function aiNotesSetDir(handle) {
  try {
    const db = await aiNotesIdbOpen();
    await new Promise((resolve) => {
      const tx = db.transaction(AI_NOTES_IDB_STORE, 'readwrite');
      tx.objectStore(AI_NOTES_IDB_STORE).put(handle, AI_NOTES_DIR_KEY);
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
  } catch (e) {}
}

function aiNotesCanPickFolder() {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}

// Must run inside a click handler.
async function aiNotesPickDir() {
  const handle = await window.showDirectoryPicker({ id: 'spectrum-ai-notes', mode: 'readwrite', startIn: 'documents' });
  await aiNotesSetDir(handle);
  return handle;
}

// Call at the start of a click handler, before any await on network: the permission prompt needs the
// user gesture. Returns the usable handle or null.
async function aiNotesEnsureDirPermission() {
  const handle = await aiNotesGetDir();
  if (!handle) return null;
  try {
    if ((await handle.queryPermission({ mode: 'readwrite' })) === 'granted') return handle;
    if ((await handle.requestPermission({ mode: 'readwrite' })) === 'granted') return handle;
  } catch (e) {}
  return null;
}

function aiNotesSafeName(str) {
  return String(str || 'Untitled')
    .replace(/[\\/:*?"<>|#^[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 120) || 'Untitled';
}

async function aiNotesUniqueFileHandle(dir, baseName, ext) {
  for (let i = 1; i < 100; i++) {
    const name = i === 1 ? `${baseName}.${ext}` : `${baseName} (${i}).${ext}`;
    try {
      await dir.getFileHandle(name);
    } catch (e) {
      return { handle: await dir.getFileHandle(name, { create: true }), name };
    }
  }
  const last = `${baseName} ${Date.now()}.${ext}`;
  return { handle: await dir.getFileHandle(last, { create: true }), name: last };
}

// Writes a note file and returns { path, where: 'folder'|'downloads' }. Never overwrites an existing file.
async function aiNotesSaveFile(dirHandle, courseFolder, baseName, content, ext, mime) {
  const course = aiNotesSafeName(courseFolder || 'General');
  const base = aiNotesSafeName(baseName);
  const blob = new Blob([content], { type: mime || 'text/markdown' });
  if (dirHandle) {
    // Reuse an existing subject folder in the vault when one matches (backend/materials/course-folders.js).
    const sub = (typeof courseFolderResolve === 'function')
      ? await courseFolderResolve(dirHandle, 'notes', courseFolderFindCourse(courseFolder), aiNotesSafeName, course)
      : await dirHandle.getDirectoryHandle(course, { create: true });
    const { handle, name } = await aiNotesUniqueFileHandle(sub, base, ext || 'md');
    const w = await handle.createWritable();
    await w.write(blob);
    await w.close();
    return { path: `${dirHandle.name}/${sub.name}/${name}`, where: 'folder' };
  }
  const path = `SPeCTRUM Notes/${course}/${base}.${ext || 'md'}`;
  aiNotesDownloadBlob(blob, path);
  return { path, where: 'downloads' };
}

async function aiNotesSaveMarkdown(dirHandle, courseFolder, baseName, markdown) {
  return aiNotesSaveFile(dirHandle, courseFolder, baseName, markdown, 'md', 'text/markdown');
}

function aiNotesDownloadBlob(blob, path) {
  const url = URL.createObjectURL(blob);
  if (typeof chrome !== 'undefined' && chrome.downloads && chrome.downloads.download) {
    chrome.downloads.download({ url, filename: path, saveAs: false, conflictAction: 'uniquify' }, () => {
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    });
  } else {
    const a = document.createElement('a');
    a.href = url;
    a.download = path.split('/').pop();
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}

// True when <folder>/<Course>/<baseName>.md is already there (the weekly routine skips those slides).
async function aiNotesNoteExists(dirHandle, courseFolder, baseName) {
  if (!dirHandle) return false;
  try {
    const file = `${aiNotesSafeName(baseName)}.md`;
    const names = [aiNotesSafeName(courseFolder || 'General')];
    if (typeof courseFolderLoadMap === 'function') {
      const map = await courseFolderLoadMap();
      const mapped = map.notes[courseFolderKey(courseFolderFindCourse(courseFolder))];
      if (mapped) names.unshift(mapped);
    }
    for (const n of names) {
      try {
        const sub = await dirHandle.getDirectoryHandle(n);
        await sub.getFileHandle(file);
        return true;
      } catch (e) { /* try the next */ }
    }
    if (typeof matStatusHasNote === 'function' && await matStatusHasNote(baseName)) return true;
    return false;
  } catch (e) {
    return false;
  }
}
