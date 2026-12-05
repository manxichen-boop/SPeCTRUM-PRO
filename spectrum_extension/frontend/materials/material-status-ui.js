// "Material status" dialog: every course file with ✓ downloaded / ✗ not downloaded and ✓ note / ✗ no
// note, grouped by course and week; the folders to look in (several, since files are often spread
// out); and bulk actions to download what is missing or make notes for what has none.
// Data: backend/materials/material-status.js. Opens from the Materials toolbar and the home grid.
'use strict';

const MAT_STATUS_I18N = {
  en: {
    title: 'Material status', btn: 'Status', roots: 'Folders to check', addRoot: '+ Add folder', builtinMat: 'materials folder', builtinNotes: 'notes folder',
    needPerm: 'allow', rescan: 'Scan folders', scanning: 'Scanning… {n} files', scanned: 'Scanned {n} files · {ago}', never: 'Not scanned yet: press Scan folders',
    all: 'All', missingDl: 'Not downloaded', missingNote: 'No note', dl: 'Downloaded', noDl: 'Not downloaded', note: 'Note', noNote: 'No note',
    summary: '{dl}/{n} downloaded · {notes}/{slides} slides have notes', other: 'Other sections',
    getMissing: 'Download selected ({n})', makeNotes: 'Make notes for selected ({n})', selectMissing: 'Select all missing',
    needScan: 'Scan the course pages first (Materials tab).', done: 'Done: {ok} ok, {failed} failed.', working: '{i}/{n} · {name}',
    removeRoot: 'Remove', noKey: 'Add an AI key in Preferences to make notes.'
  },
  zh: {
    title: '资料状态', btn: '资料状态', roots: '检查这些文件夹', addRoot: '+ 添加文件夹', builtinMat: '资料文件夹', builtinNotes: '笔记文件夹',
    needPerm: '授权', rescan: '扫描文件夹', scanning: '扫描中… 已看 {n} 个文件', scanned: '已扫描 {n} 个文件 · {ago}', never: '还没扫描：点「扫描文件夹」',
    all: '全部', missingDl: '未下载', missingNote: '无笔记', dl: '已下载', noDl: '未下载', note: '有笔记', noNote: '无笔记',
    summary: '已下载 {dl}/{n} · 课件有笔记 {notes}/{slides}', other: '其他板块',
    getMissing: '下载选中的（{n}）', makeNotes: '为选中的生成笔记（{n}）', selectMissing: '全选缺失的',
    needScan: '请先在「课程资料」里扫描课程页。', done: '完成：成功 {ok}，失败 {failed}。', working: '{i}/{n} · {name}',
    removeRoot: '移除', noKey: '先在设置里填 AI Key 才能生成笔记。'
  },
  bm: {
    title: 'Status bahan', btn: 'Status', roots: 'Folder untuk disemak', addRoot: '+ Tambah folder', builtinMat: 'folder bahan', builtinNotes: 'folder nota',
    needPerm: 'benarkan', rescan: 'Imbas folder', scanning: 'Mengimbas… {n} fail', scanned: '{n} fail diimbas · {ago}', never: 'Belum diimbas: tekan Imbas folder',
    all: 'Semua', missingDl: 'Belum dimuat turun', missingNote: 'Tiada nota', dl: 'Dimuat turun', noDl: 'Belum', note: 'Ada nota', noNote: 'Tiada nota',
    summary: '{dl}/{n} dimuat turun · {notes}/{slides} slaid ada nota', other: 'Seksyen lain',
    getMissing: 'Muat turun dipilih ({n})', makeNotes: 'Buat nota dipilih ({n})', selectMissing: 'Pilih semua yang tiada',
    needScan: 'Imbas halaman kursus dahulu (tab Bahan).', done: 'Selesai: {ok} berjaya, {failed} gagal.', working: '{i}/{n} · {name}',
    removeRoot: 'Buang', noKey: 'Tambah kunci AI dalam Tetapan untuk buat nota.'
  }
};

let matStatusUi = { rows: [], filter: 'all', selected: new Set(), busy: false, roots: [], scanText: '' };

function matStatusT(key, params) {
  const lang = (typeof currentLang === 'string' && MAT_STATUS_I18N[currentLang]) ? currentLang : 'en';
  let s = MAT_STATUS_I18N[lang][key] || MAT_STATUS_I18N.en[key] || key;
  Object.keys(params || {}).forEach((k) => { s = s.split(`{${k}}`).join(String(params[k])); });
  return s;
}

function matStatusEsc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function matStatusIsSlide(row) {
  return ['pdf', 'pptx', 'ppt', 'docx', 'doc'].includes(row.ext);
}

function matStatusRowKey(row) {
  return `${row.course.id}|${row.file.url}`;
}

function matStatusEnsureDialog() {
  let overlay = document.getElementById('mat-status-modal');
  if (overlay) return overlay;
  overlay = document.createElement('div');
  overlay.id = 'mat-status-modal';
  overlay.className = 'modal-overlay';
  overlay.style.display = 'none';
  overlay.style.zIndex = '100000';
  overlay.innerHTML = `
    <div class="modal-card wk-dl-card ms-card">
      <div class="modal-header">
        <div><h3 id="ms-title" style="margin:0;"></h3><div id="ms-summary" class="wk-dl-sub"></div></div>
        <button type="button" id="ms-close" class="modal-close-btn" title="Close">✕</button>
      </div>
      <div class="ms-roots" id="ms-roots"></div>
      <div class="ms-toolbar">
        <div class="ms-filters" id="ms-filters"></div>
        <span id="ms-scan-status" class="wk-dl-sub"></span>
        <button type="button" class="btn-wireframe" id="ms-rescan" style="font-size:11px;padding:4px 10px;"></button>
      </div>
      <div class="modal-body wk-dl-body" id="ms-list"></div>
      <div id="ms-progress" class="wk-dl-sub ms-progress"></div>
      <div class="modal-footer">
        <button type="button" class="btn-wireframe" id="ms-select-missing" style="font-size:11px;padding:6px 12px;margin-right:auto;"></button>
        <button type="button" class="btn-wireframe" id="ms-notes" style="font-size:11px;padding:6px 12px;"></button>
        <button type="button" class="btn-cta-solid" id="ms-download" style="font-size:11px;padding:6px 14px;font-weight:700;"></button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('#ms-close').onclick = () => { if (!matStatusUi.busy) overlay.style.display = 'none'; };
  overlay.querySelector('#ms-rescan').onclick = () => matStatusRescan();
  overlay.querySelector('#ms-download').onclick = () => matStatusDownloadSelected();
  overlay.querySelector('#ms-notes').onclick = () => matStatusNotesSelected();
  overlay.querySelector('#ms-select-missing').onclick = () => {
    matStatusUi.selected = new Set(matStatusVisibleRows().filter(r => !r.downloaded || (matStatusIsSlide(r) && !r.note)).map(matStatusRowKey));
    matStatusRenderList();
  };
  overlay.querySelector('#ms-filters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ms-filter]');
    if (!b) return;
    matStatusUi.filter = b.dataset.msFilter;
    matStatusRenderList();
  });
  overlay.querySelector('#ms-roots').addEventListener('click', (e) => matStatusRootsClick(e));
  overlay.querySelector('#ms-list').addEventListener('change', (e) => {
    const cb = e.target.closest('[data-ms-key]');
    if (!cb) return;
    if (cb.checked) matStatusUi.selected.add(cb.dataset.msKey); else matStatusUi.selected.delete(cb.dataset.msKey);
    matStatusUpdateButtons();
  });
  return overlay;
}

async function matStatusOpen() {
  if (typeof weeklyMatIsPopupSurface === 'function' && weeklyMatIsPopupSurface() && typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
    chrome.tabs.create({ url: chrome.runtime.getURL('popup/popup.html?mode=full&view=materials&matStatus=1') });
    window.close();
    return;
  }
  const overlay = matStatusEnsureDialog();
  overlay.style.display = 'flex';
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('ms-title', matStatusT('title'));
  set('ms-rescan', matStatusT('rescan'));
  set('ms-select-missing', matStatusT('selectMissing'));
  await matStatusRenderRoots();
  const hasData = (typeof weeklyMatCourses === 'function') && weeklyMatCourses().some(c => c.loaded && Array.isArray(c.sections) && c.sections.length);
  if (!hasData && typeof materialsScanCourses === 'function' && !materialsIsScanningMaterials) {
    set('ms-list', matStatusT('needScan'));
    try { await materialsScanCourses(null, false); } catch (e) {}
  }
  await matStatusRefresh();
}

async function matStatusRefresh() {
  matStatusUi.rows = await matStatusBuild();
  matStatusRenderList();
  const cache = matStatusMem.cache;
  const el = document.getElementById('ms-scan-status');
  if (el) el.textContent = cache ? matStatusT('scanned', { n: cache.count, ago: new Date(cache.ts).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) }) : matStatusT('never');
}

async function matStatusRenderRoots() {
  const host = document.getElementById('ms-roots');
  if (!host) return;
  matStatusUi.roots = await matStatusAllRoots();
  const chips = await Promise.all(matStatusUi.roots.map(async (r, i) => {
    let perm = 'prompt';
    try { perm = await r.handle.queryPermission({ mode: 'read' }); } catch (e) {}
    const label = r.builtin ? `${r.handle.name} (${matStatusT(r.kind === 'notes' ? 'builtinNotes' : 'builtinMat')})` : r.handle.name;
    return `<span class="ms-root${perm === 'granted' ? '' : ' ms-root-locked'}">📁 ${matStatusEsc(label)}
      ${perm === 'granted' ? '' : `<button type="button" class="ms-root-btn" data-ms-perm="${i}">${matStatusEsc(matStatusT('needPerm'))}</button>`}
      ${r.builtin ? '' : `<button type="button" class="ms-root-btn" data-ms-remove="${i}" title="${matStatusEsc(matStatusT('removeRoot'))}">✕</button>`}
    </span>`;
  }));
  host.innerHTML = `<span class="ms-roots-label">${matStatusEsc(matStatusT('roots'))}</span>${chips.join('')}
    ${typeof window.showDirectoryPicker === 'function' ? `<button type="button" class="ms-root-btn ms-root-add" data-ms-add="1">${matStatusEsc(matStatusT('addRoot'))}</button>` : ''}`;
}

async function matStatusRootsClick(e) {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.msAdd) {
    try {
      const handle = await window.showDirectoryPicker({ id: 'spectrum-status-root', mode: 'read' });
      const list = await matStatusGetRoots();
      list.push({ handle, kind: 'both' });
      await matStatusSetRoots(list);
    } catch (err) { return; }
  } else if (t.dataset.msRemove !== undefined) {
    const r = matStatusUi.roots[Number(t.dataset.msRemove)];
    const list = await matStatusGetRoots();
    const keep = [];
    for (const x of list) {
      let same = false;
      try { same = await x.handle.isSameEntry(r.handle); } catch (err) {}
      if (!same) keep.push(x);
    }
    await matStatusSetRoots(keep);
  } else if (t.dataset.msPerm !== undefined) {
    const r = matStatusUi.roots[Number(t.dataset.msPerm)];
    try { await r.handle.requestPermission({ mode: 'read' }); } catch (err) {}
  }
  await matStatusRenderRoots();
}

async function matStatusRescan() {
  if (matStatusUi.busy) return;
  const roots = await matStatusAllRoots();
  const readable = await matStatusEnsureRead(roots); // first prompt uses the click; the rest show "allow"
  matStatusUi.busy = true;
  const el = document.getElementById('ms-scan-status');
  await matStatusScan(readable, (n) => { if (el) el.textContent = matStatusT('scanning', { n }); });
  matStatusUi.busy = false;
  await matStatusRenderRoots();
  await matStatusRefresh();
}

function matStatusVisibleRows() {
  const f = matStatusUi.filter;
  return matStatusUi.rows.filter((r) => {
    if (f === 'missingDl') return !r.downloaded;
    if (f === 'missingNote') return matStatusIsSlide(r) && !r.note;
    return true;
  });
}

function matStatusRenderList() {
  const listEl = document.getElementById('ms-list');
  if (!listEl) return;
  const rows = matStatusUi.rows;
  const slides = rows.filter(matStatusIsSlide);
  const sum = document.getElementById('ms-summary');
  if (sum) sum.textContent = matStatusT('summary', { dl: rows.filter(r => r.downloaded).length, n: rows.length, notes: slides.filter(r => r.note).length, slides: slides.length });
  const filters = document.getElementById('ms-filters');
  if (filters) {
    filters.innerHTML = [['all', 'all'], ['missingDl', 'missingDl'], ['missingNote', 'missingNote']].map(([v, k]) =>
      `<button type="button" class="ms-filter${matStatusUi.filter === v ? ' active' : ''}" data-ms-filter="${v}">${matStatusEsc(matStatusT(k))}</button>`).join('');
  }
  if (!rows.length) {
    listEl.innerHTML = `<div class="wk-dl-empty">${matStatusEsc(matStatusT('needScan'))}</div>`;
    matStatusUpdateButtons();
    return;
  }
  const visible = matStatusVisibleRows();
  const byCourse = new Map();
  visible.forEach((r) => {
    if (!byCourse.has(r.course.id)) byCourse.set(r.course.id, { course: r.course, weeks: new Map() });
    const wk = r.weekNum === null ? 999 : r.weekNum;
    const g = byCourse.get(r.course.id).weeks;
    if (!g.has(wk)) g.set(wk, []);
    g.get(wk).push(r);
  });
  let html = '';
  byCourse.forEach(({ course, weeks }) => {
    html += `<div class="wk-dl-course"><div class="wk-dl-course-name">${matStatusEsc(`${course.code || ''} ${course.title || ''}`.trim())}</div>`;
    Array.from(weeks.keys()).sort((a, b) => a - b).forEach((wk) => {
      const label = wk === 999 ? matStatusT('other') : (typeof weeklyMatT === 'function' ? weeklyMatT('weeklyWeek', { n: wk }) : `Week ${wk}`);
      html += `<div class="ms-week">${matStatusEsc(label)}</div>`;
      weeks.get(wk).forEach((r) => {
        const key = matStatusRowKey(r);
        const slide = matStatusIsSlide(r);
        html += `<label class="wk-dl-file ms-row">
          <input type="checkbox" data-ms-key="${matStatusEsc(key)}"${matStatusUi.selected.has(key) ? ' checked' : ''}>
          <span class="wk-dl-badge">${matStatusEsc((r.ext || 'file').toUpperCase())}</span>
          <span class="wk-dl-file-title" title="${matStatusEsc(r.file.title)}">${matStatusEsc(r.file.title)}</span>
          <span class="ms-badge ${r.downloaded ? 'ms-ok' : 'ms-miss'}" title="${matStatusEsc(r.downloaded)}">${matStatusEsc(matStatusT(r.downloaded ? 'dl' : 'noDl'))}</span>
          ${slide ? `<span class="ms-badge ${r.note ? 'ms-ok' : 'ms-miss'}" title="${matStatusEsc(r.note)}">${matStatusEsc(matStatusT(r.note ? 'note' : 'noNote'))}</span>` : '<span class="ms-badge ms-na">—</span>'}
        </label>`;
      });
    });
    html += '</div>';
  });
  listEl.innerHTML = html || `<div class="wk-dl-empty">—</div>`;
  matStatusUpdateButtons();
}

function matStatusSelectedRows() {
  return matStatusUi.rows.filter(r => matStatusUi.selected.has(matStatusRowKey(r)));
}

function matStatusUpdateButtons() {
  const sel = matStatusSelectedRows();
  const dl = document.getElementById('ms-download');
  const notes = document.getElementById('ms-notes');
  const nDl = sel.filter(r => !r.downloaded).length;
  const nNotes = sel.filter(r => matStatusIsSlide(r) && !r.note).length;
  if (dl) { dl.textContent = matStatusT('getMissing', { n: nDl }); dl.disabled = !nDl || matStatusUi.busy; }
  if (notes) { notes.textContent = matStatusT('makeNotes', { n: nNotes }); notes.disabled = !nNotes || matStatusUi.busy; }
}

function matStatusProgress(text) {
  const el = document.getElementById('ms-progress');
  if (el) el.textContent = text;
}

async function matStatusDownloadSelected() {
  if (matStatusUi.busy) return;
  const rows = matStatusSelectedRows().filter(r => !r.downloaded);
  if (!rows.length) return;
  let root = null;
  if (weeklyMatCanPickFolder()) {
    try {
      root = weeklyMatState.dirHandle || await weeklyMatIdbGet(WEEKLY_MAT_DIR_KEY);
      if (!root || !(await weeklyMatEnsureFolderPermission(root))) root = await weeklyMatPickFolder();
    } catch (e) { return; }
  }
  matStatusUi.busy = true;
  matStatusUpdateButtons();
  // Same layout as the weekly downloader: <course folder>/<Week NN>/ (or the section name).
  const groups = new Map();
  rows.forEach((r) => {
    const folder = r.weekNum !== null ? r.weekNum : (materialsSanitizeFilename(r.section.name || matStatusT('other')) || 'Other');
    if (!groups.has(folder)) groups.set(folder, []);
    groups.get(folder).push({ course: r.course, sectionName: r.section.name, file: r.file, category: 'other' });
  });
  let ok = 0;
  let failed = 0;
  let done = 0;
  for (const [folder, matches] of groups) {
    const res = await weeklyMatDownloadMatches(matches, root, folder, (i, total, m) => {
      matStatusProgress(matStatusT('working', { i: done + i + 1, n: rows.length, name: m.file.title }));
    });
    done += matches.length;
    ok += res.saved + res.skipped;
    failed += res.failed;
  }
  matStatusProgress(matStatusT('done', { ok, failed }));
  matStatusUi.busy = false;
  matStatusUi.selected = new Set();
  await matStatusRefresh();
}

async function matStatusNotesSelected() {
  if (matStatusUi.busy) return;
  const rows = matStatusSelectedRows().filter(r => matStatusIsSlide(r) && !r.note);
  if (!rows.length) return;
  const settings = await aiTutorLoadSettings();
  if (!aiTutorHasKey(settings)) { matStatusProgress(matStatusT('noKey')); return; }
  const dir = await aiNotesEnsureDirPermission();
  matStatusUi.busy = true;
  matStatusUpdateButtons();
  let ok = 0;
  let failed = 0;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    matStatusProgress(matStatusT('working', { i: i + 1, n: rows.length, name: r.file.title }));
    try {
      await aiNotesGenerateOne(settings, dir, { f: r.file, course: r.course, section: r.section }, null, null, null);
      ok++;
    } catch (e) {
      failed++;
    }
  }
  matStatusProgress(matStatusT('done', { ok, failed }));
  matStatusUi.busy = false;
  matStatusUi.selected = new Set();
  await matStatusRefresh();
}

function matStatusBindEntry() {
  // A "Status" button next to the "This Week" button in the Materials toolbar.
  const weekBtn = document.getElementById('btn-download-week');
  if (weekBtn && !document.getElementById('btn-mat-status')) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btn-mat-status';
    btn.className = weekBtn.className;
    btn.setAttribute('style', weekBtn.getAttribute('style') || '');
    btn.title = matStatusT('title');
    btn.textContent = `📊 ${matStatusT('btn')}`;
    btn.onclick = () => matStatusOpen();
    weekBtn.insertAdjacentElement('afterend', btn);
  }
  if (new URLSearchParams(window.location.search).get('matStatus') === '1') {
    setTimeout(() => matStatusOpen(), 900);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', matStatusBindEntry);
} else {
  matStatusBindEntry();
}
