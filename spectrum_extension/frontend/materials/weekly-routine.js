// One-click "weekly routine": save this week's materials into <folder>/<Course>/<Week NN>/ and turn
// the week's slides into Obsidian notes in the AI notes folder, in one go. Slides that already have a
// note are skipped, so running it twice does not pay for the same note twice.
// Reuses weeklyMatDownloadMatches (materials-weekly-download.js) and aiNotesGenerateOne (slide-notes.js).
'use strict';

const WEEKLY_ROUTINE_I18N = {
  en: {
    title: 'Weekly routine', week: 'Week {n}', current: 'this week',
    stepDl: '1. Save {n} files to {folder}', stepNotes: '2. Turn the slides into notes in {folder}',
    noFolder: 'a folder you pick', downloads: 'Downloads', noFiles: 'No files matched this week.',
    notesOn: 'Also make notes (skips slides that already have one)', noKey: 'Add an AI key in Preferences to make notes.',
    scanning: 'Scanning course pages…', start: 'Start', stop: 'Stop', close: 'Close',
    dl: 'Saving {i}/{n} · {name}', dlDone: 'Saved {saved}, already there {skipped}, failed {failed}.',
    notePerm: 'Allow the notes folder to continue', noteSkip: 'Already has a note: {name}',
    noteWork: 'Note {i}/{n} · {name}', noteOk: 'Note saved: {path}', noteFail: 'Note failed: {name} · {err}',
    done: 'Done. {notes} new notes, {skipped} skipped, {failed} failed.', noSlides: 'No slides this week to make notes from.',
    estimate: 'About {n} AI calls', have: '{n} already in your folders (all subfolders searched), not downloaded again',
    haveUnchecked: 'Folders not checked yet: files you already have are found when you press Start', dlHave: 'Already in your folders, skipped: {n}'
  },
  zh: {
    title: '本周流程', week: '第 {n} 周', current: '本周',
    stepDl: '1. 把 {n} 个文件存到 {folder}', stepNotes: '2. 把课件生成笔记，存到 {folder}',
    noFolder: '你选的文件夹', downloads: '下载文件夹', noFiles: '这周没有匹配到文件。',
    notesOn: '同时生成笔记（已有笔记的课件会跳过）', noKey: '先在设置里填 AI Key 才能生成笔记。',
    scanning: '正在扫描课程页…', start: '开始', stop: '停止', close: '关闭',
    dl: '保存中 {i}/{n} · {name}', dlDone: '已保存 {saved} 个，已存在 {skipped} 个，失败 {failed} 个。',
    notePerm: '授权笔记文件夹并继续', noteSkip: '已有笔记，跳过：{name}',
    noteWork: '生成笔记 {i}/{n} · {name}', noteOk: '笔记已保存：{path}', noteFail: '笔记失败：{name} · {err}',
    done: '完成。新笔记 {notes} 份，跳过 {skipped} 份，失败 {failed} 份。', noSlides: '这周没有可以生成笔记的课件。',
    estimate: '约 {n} 次 AI 调用', have: '其中 {n} 个你的文件夹里已经有了（已搜索所有子文件夹），不会重复下载',
    haveUnchecked: '还没检查文件夹：点开始时会先找出你已经有的文件', dlHave: '文件夹里已有，跳过 {n} 个'
  },
  bm: {
    title: 'Rutin mingguan', week: 'Minggu {n}', current: 'minggu ini',
    stepDl: '1. Simpan {n} fail ke {folder}', stepNotes: '2. Jadikan slaid nota dalam {folder}',
    noFolder: 'folder pilihan anda', downloads: 'Muat turun', noFiles: 'Tiada fail sepadan minggu ini.',
    notesOn: 'Buat nota juga (slaid yang sudah ada nota dilangkau)', noKey: 'Tambah kunci AI dalam Tetapan untuk buat nota.',
    scanning: 'Mengimbas halaman kursus…', start: 'Mula', stop: 'Henti', close: 'Tutup',
    dl: 'Menyimpan {i}/{n} · {name}', dlDone: 'Disimpan {saved}, sudah ada {skipped}, gagal {failed}.',
    notePerm: 'Benarkan folder nota untuk teruskan', noteSkip: 'Sudah ada nota: {name}',
    noteWork: 'Nota {i}/{n} · {name}', noteOk: 'Nota disimpan: {path}', noteFail: 'Nota gagal: {name} · {err}',
    done: 'Selesai. {notes} nota baharu, {skipped} dilangkau, {failed} gagal.', noSlides: 'Tiada slaid minggu ini untuk dijadikan nota.',
    estimate: 'Kira-kira {n} panggilan AI', have: '{n} sudah ada dalam folder anda, tidak dimuat turun semula',
    haveUnchecked: 'Folder belum disemak: fail sedia ada dicari bila anda tekan Mula', dlHave: 'Sudah ada, dilangkau: {n}'
  }
};

let weeklyRoutineState = { weekNum: null, matches: [], busy: false, abort: null, makeNotes: true, pendingNotes: null, scanned: false };

// Matches already on disk (any subfolder of the save / notes / Material status folders).
function weeklyRoutineSplitHave(matches, preferred) {
  const have = [];
  const todo = [];
  matches.forEach((m) => {
    const local = (typeof matStatusFindLocal === 'function' && m.file.type !== 'folder') ? matStatusFindLocal(m.file, preferred) : null;
    if (local && !local.partial) have.push(m); else todo.push(m);
  });
  return { have, todo };
}

function weeklyRoutineT(key, params) {
  const lang = (typeof currentLang === 'string' && WEEKLY_ROUTINE_I18N[currentLang]) ? currentLang : 'en';
  let s = WEEKLY_ROUTINE_I18N[lang][key] || WEEKLY_ROUTINE_I18N.en[key] || key;
  Object.keys(params || {}).forEach((k) => { s = s.split(`{${k}}`).join(String(params[k])); });
  return s;
}

function weeklyRoutineEsc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function weeklyRoutineEnsureDialog() {
  let overlay = document.getElementById('weekly-routine-modal');
  if (overlay) return overlay;
  overlay = document.createElement('div');
  overlay.id = 'weekly-routine-modal';
  overlay.className = 'modal-overlay';
  overlay.style.display = 'none';
  overlay.style.zIndex = '100000';
  overlay.innerHTML = `
    <div class="modal-card wk-dl-card wr-card">
      <div class="modal-header">
        <div>
          <h3 id="wr-title" style="margin:0;"></h3>
          <div id="wr-range" class="wk-dl-sub"></div>
        </div>
        <button type="button" id="wr-close" class="modal-close-btn" title="Close">✕</button>
      </div>
      <div class="wk-dl-controls">
        <div class="wk-dl-week-picker">
          <button type="button" class="btn-wireframe wk-dl-step" id="wr-prev">‹</button>
          <span id="wr-week-label" class="wk-dl-week-label"></span>
          <button type="button" class="btn-wireframe wk-dl-step" id="wr-next">›</button>
        </div>
      </div>
      <div class="modal-body wr-body">
        <div id="wr-plan" class="wr-plan"></div>
        <label class="wr-notes-toggle"><input type="checkbox" id="wr-notes-on" checked> <span id="wr-notes-label"></span></label>
        <div id="wr-log" class="wr-log"></div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn-wireframe" id="wr-perm" style="display:none;font-size:11px;padding:6px 12px;margin-right:auto;"></button>
        <button type="button" class="btn-wireframe" id="wr-cancel" style="font-size:11px;padding:6px 12px;"></button>
        <button type="button" class="btn-cta-solid" id="wr-start" style="font-size:11px;padding:6px 14px;font-weight:700;"></button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const close = () => {
    if (weeklyRoutineState.busy) return;
    overlay.style.display = 'none';
  };
  overlay.querySelector('#wr-close').onclick = close;
  overlay.querySelector('#wr-cancel').onclick = close;
  overlay.querySelector('#wr-prev').onclick = () => weeklyRoutineShiftWeek(-1);
  overlay.querySelector('#wr-next').onclick = () => weeklyRoutineShiftWeek(1);
  overlay.querySelector('#wr-notes-on').onchange = (e) => { weeklyRoutineState.makeNotes = e.target.checked; weeklyRoutineRenderPlan(); };
  overlay.querySelector('#wr-start').onclick = () => {
    if (weeklyRoutineState.busy) {
      if (weeklyRoutineState.abort) weeklyRoutineState.abort.abort();
      return;
    }
    weeklyRoutineRun();
  };
  overlay.querySelector('#wr-perm').onclick = () => weeklyRoutineContinueNotes();
  return overlay;
}

function weeklyRoutineShiftWeek(delta) {
  if (weeklyRoutineState.busy) return;
  weeklyRoutineState.weekNum = Math.max(1, Math.min(20, (weeklyRoutineState.weekNum || 1) + delta));
  weeklyRoutineRenderPlan();
}

function weeklyRoutineLog(text, kind) {
  const log = document.getElementById('wr-log');
  if (!log) return null;
  const line = document.createElement('div');
  line.className = `wr-line${kind ? ` wr-${kind}` : ''}`;
  line.textContent = text;
  log.appendChild(line);
  log.scrollTop = log.scrollHeight;
  return line;
}

async function weeklyRoutineRenderPlan() {
  const range = weeklyMatGetWeekRange(weeklyRoutineState.weekNum);
  weeklyRoutineState.weekNum = range.weekNum;
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('wr-title', weeklyRoutineT('title'));
  set('wr-week-label', `${weeklyRoutineT('week', { n: range.weekNum })}${range.weekNum === range.currentWeek ? ` · ${weeklyRoutineT('current')}` : ''}`);
  set('wr-range', `${weeklyMatFormatDate(range.start)} – ${weeklyMatFormatDate(range.end)}`);
  set('wr-cancel', weeklyRoutineT('close'));
  set('wr-notes-label', weeklyRoutineT('notesOn'));

  const courses = weeklyMatCourses();
  const anyLoaded = courses.some(c => c.loaded && Array.isArray(c.sections) && c.sections.length > 0);
  const plan = document.getElementById('wr-plan');
  const startBtn = document.getElementById('wr-start');
  if (!anyLoaded) {
    if (plan) plan.innerHTML = `<div class="wk-dl-empty">${weeklyRoutineEsc(weeklyRoutineT('scanning'))}</div>`;
    if (startBtn) { startBtn.textContent = weeklyRoutineT('start'); startBtn.disabled = true; }
    return;
  }
  const preferred = await weeklyMatLoadPreferredFormat();
  weeklyRoutineState.matches = weeklyMatApplyFormatPreference(weeklyMatFindWeekFiles(courses, range), preferred);
  const slides = weeklyRoutineState.matches.filter(m => m.category === 'slides');
  const settings = (typeof aiTutorLoadSettings === 'function') ? await aiTutorLoadSettings() : null;
  const hasKey = !!(settings && typeof aiTutorHasKey === 'function' && aiTutorHasKey(settings));
  const notesDir = (typeof aiNotesGetDir === 'function') ? await aiNotesGetDir() : null;
  const dlDir = weeklyMatCanPickFolder() ? (weeklyMatState.dirHandle || await weeklyMatIdbGet(WEEKLY_MAT_DIR_KEY)) : null;
  if (dlDir && !weeklyMatState.dirHandle) weeklyMatState.dirHandle = dlDir;

  const chk = document.getElementById('wr-notes-on');
  if (chk) {
    chk.disabled = !hasKey;
    chk.checked = hasKey && weeklyRoutineState.makeNotes;
  }
  // Search the folders already allowed this session (once per dialog), then redraw.
  if (!weeklyRoutineState.scanned && typeof matStatusEnsureScan === 'function') {
    weeklyRoutineState.scanned = true;
    matStatusEnsureScan({ request: false }).then((r) => { weeklyRoutineState.scanReady = !!(r && r.cache); weeklyRoutineRenderPlan(); }).catch(() => {});
  }
  const split = weeklyRoutineSplitHave(weeklyRoutineState.matches, preferred);
  const haveLine = split.have.length
    ? `<div class="wk-dl-sub">${weeklyRoutineEsc(weeklyRoutineT('have', { n: split.have.length }))}</div>`
    : (weeklyRoutineState.scanReady ? '' : `<div class="wk-dl-sub">${weeklyRoutineEsc(weeklyRoutineT('haveUnchecked'))}</div>`);
  const n = split.todo.length;
  const byCourse = new Map();
  weeklyRoutineState.matches.forEach((m) => {
    const k = `${m.course.code || ''} ${m.course.title || ''}`.trim();
    byCourse.set(k, (byCourse.get(k) || 0) + 1);
  });
  const courseList = Array.from(byCourse.entries()).map(([k, c]) => `<li>${weeklyRoutineEsc(k)} · ${c}</li>`).join('');
  const notesOn = hasKey && weeklyRoutineState.makeNotes;
  if (plan) {
    plan.innerHTML = weeklyRoutineState.matches.length === 0
      ? `<div class="wk-dl-empty">${weeklyRoutineEsc(weeklyRoutineT('noFiles'))}</div>`
      : `<div class="wr-step">${weeklyRoutineEsc(weeklyRoutineT('stepDl', { n, folder: dlDir ? dlDir.name : (weeklyMatCanPickFolder() ? weeklyRoutineT('noFolder') : weeklyRoutineT('downloads')) }))}</div>
        <ul class="wr-courses">${courseList}</ul>${haveLine}
        <div class="wr-step${notesOn ? '' : ' wr-off'}">${weeklyRoutineEsc(weeklyRoutineT('stepNotes', { folder: notesDir ? notesDir.name : `${weeklyRoutineT('downloads')}/SPeCTRUM Notes` }))}
          ${notesOn ? ` · ${weeklyRoutineEsc(slides.length ? weeklyRoutineT('estimate', { n: slides.length }) : weeklyRoutineT('noSlides'))}` : ''}</div>
        ${hasKey ? '' : `<div class="wk-dl-sub">${weeklyRoutineEsc(weeklyRoutineT('noKey'))}</div>`}`;
  }
  if (startBtn) {
    startBtn.textContent = weeklyRoutineT('start');
    startBtn.disabled = weeklyRoutineState.matches.length === 0;
  }
}

async function weeklyRoutineOpen() {
  if (typeof weeklyMatIsPopupSurface === 'function' && weeklyMatIsPopupSurface() && typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
    // Folder pickers and permission prompts close the small popup: continue in the full tab.
    chrome.tabs.create({ url: chrome.runtime.getURL('popup/popup.html?mode=full&view=materials&weeklyRoutine=1') });
    window.close();
    return;
  }
  const overlay = weeklyRoutineEnsureDialog();
  if (!weeklyRoutineState.busy) {
    weeklyRoutineState.weekNum = weeklyMatGetWeekRange(null).weekNum;
    weeklyRoutineState.scanned = false;
    const log = document.getElementById('wr-log');
    if (log) log.innerHTML = '';
    const perm = document.getElementById('wr-perm');
    if (perm) perm.style.display = 'none';
  }
  overlay.style.display = 'flex';
  await weeklyRoutineRenderPlan();
  const hasData = weeklyMatCourses().some(c => c.loaded && Array.isArray(c.sections) && c.sections.length > 0);
  if (!hasData && typeof materialsScanCourses === 'function' && !materialsIsScanningMaterials) {
    try { await materialsScanCourses(null, false); } catch (e) {}
    weeklyRoutineRenderPlan();
  }
}

// Slide files to turn into notes, one per deck: prefers the format chosen in Preferences.
function weeklyRoutinePickSlideEntries(collected, preferred) {
  const want = preferred === 'pptx' ? ['pptx', 'ppt'] : ['pdf'];
  const byDeck = new Map();
  collected.forEach((c) => {
    const ext = (c.entry.filename.split('.').pop() || '').toLowerCase();
    if (!['pdf', 'pptx', 'ppt'].includes(ext)) return;
    const key = `${c.m.course.id}|${weeklyMatDocBaseName(c.entry.filename)}`;
    const prev = byDeck.get(key);
    if (!prev || (!want.includes(prev.ext) && want.includes(ext))) byDeck.set(key, Object.assign({ ext }, c));
  });
  return Array.from(byDeck.values());
}

async function weeklyRoutineRun() {
  const st = weeklyRoutineState;
  const matches = st.matches.slice();
  if (!matches.length) return;
  // Both folder permissions first, while the click still counts as a user gesture.
  let root = null;
  if (weeklyMatCanPickFolder()) {
    try {
      root = weeklyMatState.dirHandle;
      if (!root || !(await weeklyMatEnsureFolderPermission(root))) root = await weeklyMatPickFolder();
    } catch (e) {
      return; // picker cancelled
    }
  }
  const settings = (typeof aiTutorLoadSettings === 'function') ? await aiTutorLoadSettings() : null;
  const makeNotes = st.makeNotes && settings && aiTutorHasKey(settings) && typeof aiNotesGenerateOne === 'function';
  let notesDir = null;
  let notesDirNeedsPerm = false;
  if (makeNotes) {
    notesDir = await aiNotesGetDir();
    if (notesDir) {
      try {
        let p = await notesDir.queryPermission({ mode: 'readwrite' });
        if (p !== 'granted') p = await notesDir.requestPermission({ mode: 'readwrite' });
        notesDirNeedsPerm = p !== 'granted';
      } catch (e) {
        notesDirNeedsPerm = true; // the gesture was used up by the first prompt: ask with a second click
      }
    }
  }

  st.busy = true;
  st.abort = new AbortController();
  const startBtn = document.getElementById('wr-start');
  if (startBtn) startBtn.textContent = weeklyRoutineT('stop');
  const log = document.getElementById('wr-log');
  if (log) log.innerHTML = '';

  // Skip what is already on disk: search the folder and all its subfolders first (fresh scans are reused).
  const preferredFmt = await weeklyMatLoadPreferredFormat();
  if (root && typeof matStatusEnsureScan === 'function') {
    try { await matStatusEnsureScan({ request: true }); } catch (e) {}
  }
  const split = weeklyRoutineSplitHave(matches, preferredFmt);
  const collected = [];
  if (split.have.length) weeklyRoutineLog(weeklyRoutineT('dlHave', { n: split.have.length }), 'muted');
  const progress = weeklyRoutineLog('');
  const res = await weeklyMatDownloadMatches(split.todo, root, st.weekNum, (i, total, m) => {
    if (progress) progress.textContent = weeklyRoutineT('dl', { i: i + 1, n: total, name: m.file.title || '' });
  }, (m, entry) => {
    if (m.category === 'slides') collected.push({ m, entry });
  });
  if (progress) progress.textContent = weeklyRoutineT('dlDone', res);

  // Slides already on disk still need their content for a note: read them from Moodle into memory
  // (nothing is saved again), only when they have no note yet.
  if (makeNotes) {
    for (const m of split.have.filter(x => x.category === 'slides')) {
      if (st.abort.signal.aborted) break;
      if (typeof matStatusHasNote === 'function' && await matStatusHasNote(m.file.title)) continue;
      try {
        const entries = await weeklyMatFetchEntry(m, materialsDefaultSettings.extensions);
        entries.forEach(entry => collected.push({ m, entry }));
      } catch (e) {}
    }
  }

  if (!makeNotes || st.abort.signal.aborted) {
    weeklyRoutineFinish(null);
    return;
  }
  const preferred = await weeklyMatLoadPreferredFormat();
  const items = weeklyRoutinePickSlideEntries(collected, preferred);
  if (!items.length) {
    weeklyRoutineLog(weeklyRoutineT('noSlides'));
    weeklyRoutineFinish(null);
    return;
  }
  st.pendingNotes = { settings, items };
  if (notesDirNeedsPerm) {
    st.busy = false;
    if (startBtn) startBtn.textContent = weeklyRoutineT('start');
    const perm = document.getElementById('wr-perm');
    if (perm) {
      perm.textContent = weeklyRoutineT('notePerm');
      perm.style.display = '';
    }
    return;
  }
  await weeklyRoutineMakeNotes(notesDir);
}

async function weeklyRoutineContinueNotes() {
  const perm = document.getElementById('wr-perm');
  const dir = await aiNotesEnsureDirPermission();
  if (perm) perm.style.display = 'none';
  weeklyRoutineState.busy = true;
  weeklyRoutineState.abort = new AbortController();
  const startBtn = document.getElementById('wr-start');
  if (startBtn) startBtn.textContent = weeklyRoutineT('stop');
  await weeklyRoutineMakeNotes(dir);
}

async function weeklyRoutineMakeNotes(notesDir) {
  const st = weeklyRoutineState;
  const job = st.pendingNotes;
  st.pendingNotes = null;
  if (!job) { weeklyRoutineFinish(null); return; }
  const counts = { notes: 0, skipped: 0, failed: 0 };
  const signal = st.abort.signal;
  for (let i = 0; i < job.items.length; i++) {
    if (signal.aborted) break;
    const { m, entry } = job.items[i];
    const courseLabel = `${m.course.code || ''} ${m.course.title || ''}`.trim();
    const base = entry.filename.replace(/\.[a-z0-9]{2,5}$/i, '');
    if (await aiNotesNoteExists(notesDir, m.course.code || courseLabel, base)) {
      weeklyRoutineLog(weeklyRoutineT('noteSkip', { name: entry.filename }), 'muted');
      counts.skipped++;
      continue;
    }
    const line = weeklyRoutineLog(weeklyRoutineT('noteWork', { i: i + 1, n: job.items.length, name: entry.filename }));
    try {
      const x = { f: m.file, course: m.course, section: { name: m.sectionName } };
      const saved = await aiNotesGenerateOne(job.settings, notesDir, x, { blob: entry.blob, filename: entry.filename }, (phase, chars) => {
        if (line && phase === 'writing') line.textContent = `${weeklyRoutineT('noteWork', { i: i + 1, n: job.items.length, name: entry.filename })} · ${chars.toLocaleString()} chars`;
      }, signal);
      if (line) { line.textContent = weeklyRoutineT('noteOk', { path: saved.path }); line.classList.add('wr-ok'); }
      counts.notes++;
    } catch (e) {
      if (e && e.name === 'AbortError') break;
      if (line) { line.textContent = weeklyRoutineT('noteFail', { name: entry.filename, err: (e && e.message) || String(e) }); line.classList.add('wr-err'); }
      counts.failed++;
    }
  }
  weeklyRoutineFinish(counts);
}

function weeklyRoutineFinish(counts) {
  const st = weeklyRoutineState;
  st.busy = false;
  st.abort = null;
  if (counts) weeklyRoutineLog(weeklyRoutineT('done', counts), 'ok');
  const startBtn = document.getElementById('wr-start');
  if (startBtn) startBtn.textContent = weeklyRoutineT('start');
}

function weeklyRoutineBindEntry() {
  // Arrived from the popup's home grid: open once the full-tab workspace is ready.
  if (new URLSearchParams(window.location.search).get('weeklyRoutine') === '1') {
    setTimeout(() => weeklyRoutineOpen(), 900);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', weeklyRoutineBindEntry);
} else {
  weeklyRoutineBindEntry();
}
