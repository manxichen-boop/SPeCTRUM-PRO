// Course -> folder mapping for the materials folder and the AI notes folder. Students often have their
// own per-subject folders already ("WIA2001", "Database", "数据库 WIA2001"). Before creating
// "<code> <title>", we look at the existing subfolders, match by course code or title words, and
// remember the choice in chrome.storage.local `courseFolderMap` = { materials: {key: name}, notes: {key: name} }.
// The user can change each mapping in Preferences (frontend/preferences/course-folders-ui.js).
'use strict';

const COURSE_FOLDER_MAP_KEY = 'courseFolderMap';

let courseFolderMapCache = null;

function courseFolderKey(course) {
  const code = String((course && (course.code || course.courseCode)) || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code || String((course && course.id) || '');
}

function courseFolderDefaultName(course) {
  return `${(course && (course.code || course.courseCode)) || ''} ${(course && (course.title || course.name || course.courseName)) || ''}`.trim() || 'Course';
}

async function courseFolderLoadMap() {
  if (courseFolderMapCache) return courseFolderMapCache;
  try {
    const r = await chrome.storage.local.get([COURSE_FOLDER_MAP_KEY]);
    const m = r[COURSE_FOLDER_MAP_KEY] || {};
    courseFolderMapCache = { materials: m.materials || {}, notes: m.notes || {} };
  } catch (e) {
    courseFolderMapCache = { materials: {}, notes: {} };
  }
  return courseFolderMapCache;
}

async function courseFolderSetMapping(kind, course, folderName) {
  const map = await courseFolderLoadMap();
  const key = courseFolderKey(course);
  if (!key) return;
  if (folderName) map[kind][key] = folderName;
  else delete map[kind][key];
  try { await chrome.storage.local.set({ [COURSE_FOLDER_MAP_KEY]: map }); } catch (e) {}
}

function courseFolderWords(s) {
  return String(s || '').toLowerCase()
    .replace(/[^a-z0-9一-鿿]+/g, ' ')
    .split(' ')
    .filter(w => w.length >= 3 && !/^(and|the|for|with|introduction|intro|dan|kepada|pengenalan)$/.test(w));
}

// Best existing subfolder name for a course, or null. Code match wins; otherwise most title words.
function courseFolderBestMatch(course, folderNames) {
  const code = String((course && (course.code || course.courseCode)) || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const titleWords = courseFolderWords((course && (course.title || course.name || course.courseName)) || '');
  let best = null;
  let bestScore = 0;
  (folderNames || []).forEach((name) => {
    const flat = String(name).toLowerCase().replace(/[^a-z0-9]/g, '');
    let score = 0;
    if (code && flat.includes(code)) score = 10;
    else if (titleWords.length) {
      const words = new Set(courseFolderWords(name));
      const common = titleWords.filter(w => words.has(w) || Array.from(words).some(x => x.length >= 4 && (x.startsWith(w) || w.startsWith(x)))).length;
      const ratio = common / titleWords.length;
      if (common >= 1 && (ratio >= 0.5 || common >= 2)) score = 5 * ratio + common;
    }
    if (score > bestScore) { bestScore = score; best = name; }
  });
  return best;
}

async function courseFolderListSubdirs(root) {
  const names = [];
  if (!root || typeof root.values !== 'function') return names;
  try {
    for await (const entry of root.values()) {
      if (entry.kind === 'directory' && !entry.name.startsWith('.')) names.push(entry.name);
    }
  } catch (e) {}
  return names.sort((a, b) => a.localeCompare(b));
}

// The directory handle for a course inside root (materials or notes folder): the remembered mapping,
// else an existing folder that matches, else a new "<code> <title>" folder. kind: 'materials' | 'notes'.
async function courseFolderResolve(root, kind, course, sanitize, defaultName) {
  const clean = typeof sanitize === 'function' ? sanitize : (s => s);
  const map = await courseFolderLoadMap();
  const key = courseFolderKey(course);
  const remembered = key ? map[kind][key] : '';
  if (remembered) {
    try { return await root.getDirectoryHandle(remembered); } catch (e) { /* renamed or deleted: match again */ }
  }
  const existing = await courseFolderListSubdirs(root);
  const match = courseFolderBestMatch(course, existing);
  const name = match || clean(defaultName || courseFolderDefaultName(course));
  const dir = await root.getDirectoryHandle(name, { create: true });
  if (key) await courseFolderSetMapping(kind, course, name);
  return dir;
}

// A course object from a code or label (the notes code only has "WIA2001" or "WIA2001 Database").
function courseFolderFindCourse(label) {
  const courses = (typeof window !== 'undefined' && Array.isArray(window.coursesData)) ? window.coursesData
    : ((typeof coursesData !== 'undefined' && Array.isArray(coursesData)) ? coursesData : []);
  const flat = String(label || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const hit = courses.find(c => c && c.code && flat.startsWith(String(c.code).toUpperCase().replace(/[^A-Z0-9]/g, '')));
  return hit || { code: String(label || '').split(' ')[0], title: String(label || '').split(' ').slice(1).join(' ') };
}

try {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[COURSE_FOLDER_MAP_KEY]) courseFolderMapCache = null;
  });
} catch (e) {}
