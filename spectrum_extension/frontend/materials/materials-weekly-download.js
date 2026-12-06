// "This Week" materials downloader: pick a week, review the matched slides / tutorials,
// and save them into <chosen folder>/<Course>/<Week NN>/ in a folder the user chooses (File System Access API), remembered for next time.
// Matching lives in backend/materials/week-matching.js.
'use strict';

  const WEEKLY_MAT_IDB_NAME = 'spectrum-pro-weekly';
  const WEEKLY_MAT_IDB_STORE = 'handles';
  const WEEKLY_MAT_DIR_KEY = 'weeklyDownloadDir';

  let weeklyMatState = {
    weekNum: null,
    categories: { slides: true, tutorial: true, other: true },
    unchecked: new Set(),
    matches: [],
    dirHandle: null,
    preferredFormat: 'pdf',
    busy: false,
    local: { status: 'idle', text: '', needsPermission: false },  // scan of the folders for files already there
    autoUnchecked: new Set(),   // keys unchecked because the file is already on disk
    forced: new Set()           // keys the user ticked again to download anyway
  };

  // Text for the "already on this computer" check (the rest of the dialog uses i18n.js).
  const WEEKLY_MAT_HAVE_I18N = {
    en: { have: 'Have', haveOther: 'Other format', foundAt: 'Already at {path}', otherAt: 'Same material in another format at {path}',
      logged: 'Saved before by SPeCTRUM Pro', scanning: 'Checking your folders for files you already have… {n} files', scanned: '{n} of these are already in your folders (all subfolders searched, {count} files)',
      scannedNone: 'None of these are in your folders yet ({count} files searched)', needPerm: 'Allow reading your folders to skip files you already have',
      checkBtn: 'Check my folders', rescanBtn: 'Search again', foundNow: 'Found {n} files you already have and unticked them. Tick any to download again, then press Download.' },
    zh: { have: '已有', haveOther: '有其他格式', foundAt: '已在 {path}', otherAt: '同一份资料的其他格式在 {path}',
      logged: 'SPeCTRUM Pro 之前下载过', scanning: '正在查找你文件夹里已有的文件… 已看 {n} 个', scanned: '其中 {n} 个你已经有了（已搜索所有子文件夹，共 {count} 个文件）',
      scannedNone: '这些文件你的文件夹里都还没有（已搜索 {count} 个文件）', needPerm: '允许读取文件夹后，可以跳过你已经下载过的文件',
      checkBtn: '检查我的文件夹', rescanBtn: '重新查找', foundNow: '找到 {n} 个你已经有的文件，已取消勾选。想重新下载就勾上，再点一次下载。' },
    bm: { have: 'Ada', haveOther: 'Format lain', foundAt: 'Sudah ada di {path}', otherAt: 'Bahan sama dalam format lain di {path}',
      logged: 'Pernah disimpan oleh SPeCTRUM Pro', scanning: 'Menyemak folder anda… {n} fail', scanned: '{n} daripadanya sudah ada dalam folder anda ({count} fail disemak)',
      scannedNone: 'Belum ada dalam folder anda ({count} fail disemak)', needPerm: 'Benarkan bacaan folder untuk melangkau fail yang sudah ada',
      checkBtn: 'Semak folder saya', rescanBtn: 'Semak semula', foundNow: '{n} fail sudah ada dan dinyahtanda. Tandakan untuk muat turun semula, kemudian tekan Muat turun.' }
  };

  function weeklyMatHaveT(key, params) {
    const lang = (typeof currentLang === 'string' && WEEKLY_MAT_HAVE_I18N[currentLang]) ? currentLang : 'en';
    let str = WEEKLY_MAT_HAVE_I18N[lang][key] || WEEKLY_MAT_HAVE_I18N.en[key] || key;
    Object.keys(params || {}).forEach((k) => { str = str.split(`{${k}}`).join(String(params[k])); });
    return str;
  }

  // "Root/Sem 1/WIX1001/Week 03/Lecture 3.pdf" -> "…/WIX1001/Week 03/Lecture 3.pdf"
  function weeklyMatShortPath(path) {
    const parts = String(path || '').split('/').filter(Boolean);
    return parts.length > 3 ? `…/${parts.slice(-3).join('/')}` : parts.join('/');
  }

  function weeklyMatLocalOf(m) {
    if (!m || !m.file || m.file.type === 'folder' || typeof matStatusFindLocal !== 'function') return null;
    return matStatusFindLocal(m.file, weeklyMatState.preferredFormat);
  }

  // Untick files that are already on disk (once per file, so the user can tick them again).
  function weeklyMatApplyLocal(matches) {
    let n = 0;
    matches.forEach((m) => {
      const key = weeklyMatFileKey(m);
      const local = weeklyMatLocalOf(m);
      if (!local || local.partial || weeklyMatState.forced.has(key) || weeklyMatState.autoUnchecked.has(key)) return;
      weeklyMatState.autoUnchecked.add(key);
      if (!weeklyMatState.unchecked.has(key)) { weeklyMatState.unchecked.add(key); n++; }
    });
    return n;
  }

  function weeklyMatRenderLocalRow() {
    const el = document.getElementById('wk-dl-local');
    if (!el) return;
    const st = weeklyMatState.local;
    const visible = weeklyMatVisibleMatches();
    const have = visible.filter(m => { const l = weeklyMatLocalOf(m); return l && !l.partial; }).length;
    let text = st.text;
    if (st.status === 'done') text = have ? weeklyMatHaveT('scanned', { n: have, count: st.count || 0 }) : weeklyMatHaveT('scannedNone', { count: st.count || 0 });
    else if (st.status !== 'scanning' && st.needsPermission) text = weeklyMatHaveT('needPerm');
    const btn = (st.status === 'scanning' || !weeklyMatCanPickFolder()) ? ''
      : `<button type="button" class="btn-wireframe" id="wk-dl-check-local" style="font-size:11px;padding:3px 9px;">${materialsEscapeHtml(weeklyMatHaveT(st.status === 'done' ? 'rescanBtn' : 'checkBtn'))}</button>`;
    el.innerHTML = text || btn ? `<span>${materialsEscapeHtml(text || '')}</span>${btn}` : '';
    el.style.display = text || btn ? '' : 'none';
  }

  // Scan the save folder (and notes / Material status folders) with all their subfolders.
  // request = true may show the browser's permission prompt (call it from a click).
  async function weeklyMatCheckLocal(request, force) {
    if (typeof matStatusEnsureScan !== 'function' || weeklyMatState.local.status === 'scanning') return 0;
    weeklyMatState.local = { status: 'scanning', text: weeklyMatHaveT('scanning', { n: 0 }), needsPermission: false };
    weeklyMatRenderLocalRow();
    let res = null;
    try {
      res = await matStatusEnsureScan({
        request: !!request,
        force: !!force,
        onProgress: (n) => {
          weeklyMatState.local.text = weeklyMatHaveT('scanning', { n });
          const el = document.querySelector('#wk-dl-local span');
          if (el) el.textContent = weeklyMatState.local.text;
        }
      });
    } catch (e) {
      console.warn('[SPeCTRUM Pro] Folder scan failed:', e);
    }
    weeklyMatState.local = res && res.cache
      ? { status: 'done', text: '', count: res.cache.count || 0, needsPermission: res.needsPermission }
      : { status: 'idle', text: '', needsPermission: !!(res && res.needsPermission) };
    const n = weeklyMatApplyLocal(weeklyMatVisibleMatches());
    weeklyMatRenderList();
    return n;
  }

  function weeklyMatT(key, params) {
    return materialsT('materials', key, params || {});
  }

  function weeklyMatCourses() {
    if (typeof window !== 'undefined' && Array.isArray(window.coursesData) && window.coursesData.length > 0) return window.coursesData;
    return Array.isArray(materialsCoursesData) ? materialsCoursesData : [];
  }

  // --- Remembered folder (a FileSystemDirectoryHandle kept in IndexedDB) ---
  function weeklyMatIdbOpen() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(WEEKLY_MAT_IDB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(WEEKLY_MAT_IDB_STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function weeklyMatIdbGet(key) {
    try {
      const db = await weeklyMatIdbOpen();
      return await new Promise((resolve) => {
        const req = db.transaction(WEEKLY_MAT_IDB_STORE, 'readonly').objectStore(WEEKLY_MAT_IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch (e) {
      return null;
    }
  }

  async function weeklyMatIdbSet(key, value) {
    try {
      const db = await weeklyMatIdbOpen();
      await new Promise((resolve) => {
        const tx = db.transaction(WEEKLY_MAT_IDB_STORE, 'readwrite');
        tx.objectStore(WEEKLY_MAT_IDB_STORE).put(value, key);
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    } catch (e) {}
  }

  function weeklyMatCanPickFolder() {
    return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
  }

  // Must run inside a click handler (user gesture) for the picker / permission prompt.
  async function weeklyMatPickFolder() {
    const handle = await window.showDirectoryPicker({ id: 'spectrum-weekly', mode: 'readwrite', startIn: 'documents' });
    weeklyMatState.dirHandle = handle;
    await weeklyMatIdbSet(WEEKLY_MAT_DIR_KEY, handle);
    weeklyMatRenderFolderRow();
    weeklyMatRenderPrefFolder();
    // A new folder: look through it (and all its subfolders) for files already there.
    if (document.getElementById('weekly-download-modal')) weeklyMatCheckLocal(false, true);
    return handle;
  }

  // --- Preferences card: choose / change / clear the save folder ---
  function weeklyMatRenderPrefFolder() {
    const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    set('pref-weekly-folder-title', weeklyMatT('weeklyPrefTitle'));
    set('pref-weekly-folder-desc', weeklyMatT('weeklyPrefDesc'));
    set('pref-weekly-folder-row-title', weeklyMatT('weeklyPrefRow'));
    set('pref-doc-format-title', weeklyMatT('weeklyPrefFormatTitle'));
    set('pref-doc-format-desc', weeklyMatT('weeklyPrefFormatDesc'));
    set('opt-doc-format-pdf', weeklyMatT('weeklyPrefFormatPdf'));
    set('opt-doc-format-pptx', weeklyMatT('weeklyPrefFormatPptx'));
    set('opt-doc-format-both', weeklyMatT('weeklyPrefFormatBoth'));
    const nameEl = document.getElementById('pref-weekly-folder-name');
    const pickBtn = document.getElementById('btn-pref-weekly-folder');
    const clearBtn = document.getElementById('btn-pref-weekly-folder-clear');
    if (!nameEl || !pickBtn) return;
    if (!weeklyMatCanPickFolder()) {
      nameEl.textContent = weeklyMatT('weeklyPrefNotSupported');
      pickBtn.style.display = 'none';
      if (clearBtn) clearBtn.style.display = 'none';
      return;
    }
    const handle = weeklyMatState.dirHandle;
    nameEl.textContent = handle ? handle.name : weeklyMatT('weeklyNoFolder');
    pickBtn.textContent = weeklyMatT(handle ? 'weeklyChangeFolder' : 'weeklyChooseFolder');
    if (clearBtn) {
      clearBtn.textContent = weeklyMatT('weeklyPrefClear');
      clearBtn.style.display = handle ? '' : 'none';
    }
  }

  async function weeklyMatBindPrefFolder() {
    const pickBtn = document.getElementById('btn-pref-weekly-folder');
    const clearBtn = document.getElementById('btn-pref-weekly-folder-clear');
    const fmtSel = document.getElementById('sel-preferred-doc-format');
    if (fmtSel) {
      weeklyMatState.preferredFormat = await weeklyMatLoadPreferredFormat();
      fmtSel.value = weeklyMatState.preferredFormat;
      fmtSel.onchange = async () => {
        weeklyMatState.preferredFormat = fmtSel.value;
        try { await chrome.storage.local.set({ [PREFERRED_DOC_FORMAT_KEY]: fmtSel.value }); } catch (e) {}
      };
    }
    if (!pickBtn) return;
    if (weeklyMatCanPickFolder() && !weeklyMatState.dirHandle) {
      weeklyMatState.dirHandle = await weeklyMatIdbGet(WEEKLY_MAT_DIR_KEY);
    }
    weeklyMatRenderPrefFolder();
    pickBtn.onclick = async () => {
      if (weeklyMatIsPopupSurface() && typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
        // The native folder picker closes the small popup, so do it in the full-tab Preferences.
        chrome.tabs.create({ url: chrome.runtime.getURL('popup/popup.html?mode=full&view=preferences&pickWeeklyFolder=1') });
        window.close();
        return;
      }
      try { await weeklyMatPickFolder(); } catch (e) { /* user cancelled */ }
    };
    if (clearBtn) {
      clearBtn.onclick = async () => {
        weeklyMatState.dirHandle = null;
        await weeklyMatIdbSet(WEEKLY_MAT_DIR_KEY, null);
        weeklyMatRenderPrefFolder();
        weeklyMatRenderFolderRow();
      };
    }
    // Arrived from the popup: scroll to the card so the next click opens the picker.
    if (new URLSearchParams(window.location.search).get('pickWeeklyFolder') === '1') {
      setTimeout(() => {
        const card = document.getElementById('group-weekly-folder');
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 800);
    }
  }

  async function weeklyMatEnsureFolderPermission(handle) {
    if (!handle) return false;
    const opts = { mode: 'readwrite' };
    if ((await handle.queryPermission(opts)) === 'granted') return true;
    return (await handle.requestPermission(opts)) === 'granted';
  }

  // --- Dialog ---
  function weeklyMatIsPopupSurface() {
    const q = window.location.search || '';
    return !q.includes('mode=full') && !q.includes('mode=detached');
  }

  function weeklyMatEnsureDialog() {
    let overlay = document.getElementById('weekly-download-modal');
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'weekly-download-modal';
    overlay.className = 'modal-overlay';
    overlay.style.display = 'none';
    overlay.style.zIndex = '100000';
    overlay.innerHTML = `
      <div class="modal-card wk-dl-card">
        <div class="modal-header">
          <div>
            <h3 id="wk-dl-title" style="margin:0;"></h3>
            <div id="wk-dl-range" class="wk-dl-sub"></div>
          </div>
          <button type="button" id="wk-dl-close" class="modal-close-btn" title="Close">✕</button>
        </div>
        <div class="wk-dl-controls">
          <div class="wk-dl-week-picker">
            <button type="button" class="btn-wireframe wk-dl-step" id="wk-dl-prev">‹</button>
            <span id="wk-dl-week-label" class="wk-dl-week-label"></span>
            <button type="button" class="btn-wireframe wk-dl-step" id="wk-dl-next">›</button>
          </div>
          <div class="wk-dl-cats">
            <label><input type="checkbox" data-cat="slides" checked> <span id="wk-dl-cat-slides"></span></label>
            <label><input type="checkbox" data-cat="tutorial" checked> <span id="wk-dl-cat-tutorial"></span></label>
            <label><input type="checkbox" data-cat="other" checked> <span id="wk-dl-cat-other"></span></label>
          </div>
        </div>
        <div class="modal-body wk-dl-body" id="wk-dl-list"></div>
        <div class="wk-dl-folder-row">
          <span id="wk-dl-folder-label" class="wk-dl-folder-label"></span>
          <button type="button" class="btn-wireframe" id="wk-dl-change-folder" style="font-size:11px;padding:4px 10px;"></button>
        </div>
        <div id="wk-dl-local" class="wk-dl-local" style="display:none;"></div>
        <div id="wk-dl-progress" class="wk-dl-progress" style="display:none;">
          <div class="wk-dl-progress-track"><div id="wk-dl-progress-fill" class="wk-dl-progress-fill"></div></div>
          <div id="wk-dl-progress-text" class="wk-dl-sub"></div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn-wireframe" id="wk-dl-rescan" style="font-size:11px;padding:6px 12px;margin-right:auto;"></button>
          <button type="button" class="btn-wireframe" id="wk-dl-cancel" style="font-size:11px;padding:6px 12px;"></button>
          <button type="button" class="btn-cta-solid" id="wk-dl-start" style="font-size:11px;padding:6px 14px;font-weight:700;"></button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const close = () => { if (!weeklyMatState.busy) overlay.style.display = 'none'; };
    overlay.querySelector('#wk-dl-close').onclick = close;
    overlay.querySelector('#wk-dl-cancel').onclick = close;
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    overlay.querySelector('#wk-dl-prev').onclick = () => weeklyMatShiftWeek(-1);
    overlay.querySelector('#wk-dl-next').onclick = () => weeklyMatShiftWeek(1);
    overlay.querySelectorAll('.wk-dl-cats input').forEach(chk => {
      chk.onchange = () => {
        weeklyMatState.categories[chk.dataset.cat] = chk.checked;
        weeklyMatRenderList();
      };
    });
    overlay.querySelector('#wk-dl-change-folder').onclick = async () => {
      if (!weeklyMatCanPickFolder()) return;
      try { await weeklyMatPickFolder(); } catch (e) { /* user cancelled */ }
    };
    overlay.querySelector('#wk-dl-rescan').onclick = async () => {
      if (weeklyMatState.busy) return;
      await weeklyMatRunScan(true);
    };
    overlay.querySelector('#wk-dl-start').onclick = () => weeklyMatStartDownload();
    overlay.querySelector('#wk-dl-local').addEventListener('click', (e) => {
      if (e.target && e.target.id === 'wk-dl-check-local' && !weeklyMatState.busy) weeklyMatCheckLocal(true, weeklyMatState.local.status === 'done');
    });
    overlay.querySelector('#wk-dl-list').addEventListener('change', (e) => {
      const chk = e.target;
      if (!chk || !chk.classList.contains('wk-dl-file-chk')) return;
      if (chk.checked) {
        weeklyMatState.unchecked.delete(chk.dataset.key);
        if (weeklyMatState.autoUnchecked.has(chk.dataset.key)) weeklyMatState.forced.add(chk.dataset.key);
      } else {
        weeklyMatState.unchecked.add(chk.dataset.key);
        weeklyMatState.forced.delete(chk.dataset.key);
      }
      weeklyMatUpdateStartButton();
    });
    return overlay;
  }

  function weeklyMatShiftWeek(delta) {
    if (weeklyMatState.busy) return;
    const next = Math.max(1, Math.min(20, (weeklyMatState.weekNum || 1) + delta));
    weeklyMatState.weekNum = next;
    weeklyMatState.unchecked = new Set();
    weeklyMatState.autoUnchecked = new Set();
    weeklyMatState.forced = new Set();
    weeklyMatRenderList();
  }

  function weeklyMatFileKey(m) {
    return `${m.course.id}|${m.file.url}`;
  }

  function weeklyMatVisibleMatches() {
    return weeklyMatState.matches.filter(m => weeklyMatState.categories[m.category]);
  }

  function weeklyMatSelectedMatches() {
    return weeklyMatVisibleMatches().filter(m => !weeklyMatState.unchecked.has(weeklyMatFileKey(m)));
  }

  function weeklyMatFormatDate(d) {
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  function weeklyMatRenderStaticText() {
    const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    set('wk-dl-title', weeklyMatT('weeklyTitle'));
    set('wk-dl-cat-slides', weeklyMatT('weeklyCatSlides'));
    set('wk-dl-cat-tutorial', weeklyMatT('weeklyCatTutorial'));
    set('wk-dl-cat-other', weeklyMatT('weeklyCatOther'));
    set('wk-dl-cancel', weeklyMatT('weeklyCancel'));
    set('wk-dl-rescan', weeklyMatT('rescan'));
  }

  function weeklyMatRenderFolderRow() {
    const label = document.getElementById('wk-dl-folder-label');
    const btn = document.getElementById('wk-dl-change-folder');
    if (!label || !btn) return;
    if (!weeklyMatCanPickFolder()) {
      label.textContent = weeklyMatT('weeklyFallbackFolder', { folder: weeklyMatFallbackRoot() });
      btn.style.display = 'none';
      return;
    }
    btn.style.display = '';
    if (weeklyMatState.dirHandle) {
      label.textContent = weeklyMatT('weeklySaveTo', { folder: weeklyMatState.dirHandle.name });
      btn.textContent = weeklyMatT('weeklyChangeFolder');
    } else {
      label.textContent = weeklyMatT('weeklyNoFolder');
      btn.textContent = weeklyMatT('weeklyChooseFolder');
    }
  }

  function weeklyMatUpdateStartButton() {
    const btn = document.getElementById('wk-dl-start');
    if (!btn) return;
    const n = weeklyMatSelectedMatches().length;
    btn.textContent = weeklyMatT('weeklyDownloadN', { count: n });
    btn.disabled = n === 0 || weeklyMatState.busy;
  }

  function weeklyMatRenderList() {
    const listEl = document.getElementById('wk-dl-list');
    if (!listEl) return;
    const range = weeklyMatGetWeekRange(weeklyMatState.weekNum);
    weeklyMatState.weekNum = range.weekNum;

    const weekLabel = document.getElementById('wk-dl-week-label');
    if (weekLabel) {
      const suffix = range.weekNum === range.currentWeek ? ` · ${weeklyMatT('weeklyCurrent')}` : '';
      weekLabel.textContent = `${weeklyMatT('weeklyWeek', { n: range.weekNum })}${suffix}`;
    }
    const rangeEl = document.getElementById('wk-dl-range');
    if (rangeEl) rangeEl.textContent = `${weeklyMatFormatDate(range.start)} – ${weeklyMatFormatDate(range.end)}`;

    const courses = weeklyMatCourses();
    const anyLoaded = courses.some(c => c.loaded && Array.isArray(c.sections) && c.sections.length > 0);
    weeklyMatState.matches = anyLoaded
      ? weeklyMatApplyFormatPreference(weeklyMatFindWeekFiles(courses, range), weeklyMatState.preferredFormat)
      : [];

    if (!anyLoaded) {
      listEl.innerHTML = `<div class="wk-dl-empty">${materialsEscapeHtml(weeklyMatT(materialsIsScanningMaterials ? 'scanningContents' : 'weeklyNeedScan'))}</div>`;
      weeklyMatUpdateStartButton();
      return;
    }

    const visible = weeklyMatVisibleMatches();
    if (visible.length === 0) {
      listEl.innerHTML = `<div class="wk-dl-empty">${materialsEscapeHtml(weeklyMatT('weeklyNoMatches', { n: range.weekNum }))}</div>`;
      weeklyMatUpdateStartButton();
      weeklyMatRenderLocalRow();
      return;
    }
    weeklyMatApplyLocal(visible);

    const byCourse = new Map();
    visible.forEach(m => {
      if (!byCourse.has(m.course.id)) byCourse.set(m.course.id, { course: m.course, items: [] });
      byCourse.get(m.course.id).items.push(m);
    });

    const catLabel = { slides: weeklyMatT('weeklyCatSlides'), tutorial: weeklyMatT('weeklyCatTutorial'), other: weeklyMatT('weeklyCatOther') };
    let html = '';
    byCourse.forEach(({ course, items }) => {
      html += `<div class="wk-dl-course"><div class="wk-dl-course-name">${materialsEscapeHtml(`${course.code || ''} ${course.title || ''}`.trim())}</div>`;
      items.forEach(m => {
        const key = weeklyMatFileKey(m);
        const checked = weeklyMatState.unchecked.has(key) ? '' : 'checked';
        const badge = (m.file.badge && m.file.badge.label) || (m.file.type === 'folder' ? 'FOLDER' : 'FILE');
        const local = weeklyMatLocalOf(m);
        const localTip = local ? (local.source === 'log' && !local.path ? weeklyMatHaveT('logged') : weeklyMatHaveT(local.partial ? 'otherAt' : 'foundAt', { path: local.path })) : '';
        const localHtml = local
          ? `<span class="wk-dl-have${local.partial ? ' is-partial' : ''}" title="${materialsEscapeHtml(localTip)}">${materialsEscapeHtml(weeklyMatHaveT(local.partial ? 'haveOther' : 'have'))}</span>
            <span class="wk-dl-have-path" title="${materialsEscapeHtml(localTip)}">${materialsEscapeHtml(weeklyMatShortPath(local.path) || weeklyMatHaveT('logged'))}</span>`
          : '';
        html += `
          <label class="wk-dl-file">
            <input type="checkbox" class="wk-dl-file-chk" data-key="${materialsEscapeHtml(key)}" ${checked}>
            <span class="wk-dl-badge">${materialsEscapeHtml(badge)}</span>
            <span class="wk-dl-file-title">${materialsEscapeHtml(m.file.title || 'File')}</span>
            <span class="wk-dl-cat wk-dl-cat-${m.category}">${materialsEscapeHtml(catLabel[m.category])}</span>
            <span class="wk-dl-section" title="${materialsEscapeHtml(m.sectionName)}">${materialsEscapeHtml(m.sectionName)}</span>
            ${localHtml}
          </label>`;
      });
      html += '</div>';
    });
    listEl.innerHTML = html;
    weeklyMatUpdateStartButton();
    weeklyMatRenderLocalRow();
  }

  async function weeklyMatRunScan(isRescan) {
    if (typeof materialsScanCourses !== 'function') return;
    const listEl = document.getElementById('wk-dl-list');
    if (listEl) listEl.innerHTML = `<div class="wk-dl-empty">${materialsEscapeHtml(weeklyMatT('scanningContents'))}</div>`;
    try {
      await materialsScanCourses(null, Boolean(isRescan));
    } catch (e) {
      console.warn('[SPeCTRUM Pro] Weekly download scan failed:', e);
    }
    weeklyMatRenderList();
  }

  async function weeklyMatOpenDialog() {
    if (weeklyMatIsPopupSurface() && typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
      // The native folder picker closes the small popup, so continue in the full-tab workspace.
      chrome.tabs.create({ url: chrome.runtime.getURL('popup/popup.html?mode=full&view=materials&weekly=1') });
      window.close();
      return;
    }

    const overlay = weeklyMatEnsureDialog();
    weeklyMatState.weekNum = weeklyMatGetWeekRange(null).weekNum;
    weeklyMatState.unchecked = new Set();
    weeklyMatState.autoUnchecked = new Set();
    weeklyMatState.forced = new Set();
    weeklyMatState.preferredFormat = await weeklyMatLoadPreferredFormat();
    if (!weeklyMatState.dirHandle && weeklyMatCanPickFolder()) {
      weeklyMatState.dirHandle = await weeklyMatIdbGet(WEEKLY_MAT_DIR_KEY);
    }
    const progress = document.getElementById('wk-dl-progress');
    if (progress) progress.style.display = 'none';
    weeklyMatRenderStaticText();
    weeklyMatRenderFolderRow();
    overlay.style.display = 'flex';
    weeklyMatRenderList();

    const hasData = weeklyMatCourses().some(c => c.loaded && Array.isArray(c.sections) && c.sections.length > 0);
    if (!hasData && !materialsIsScanningMaterials) await weeklyMatRunScan(false);
    // Folders already allowed this session are searched right away; others need a click.
    weeklyMatCheckLocal(false);
  }

  // --- Download ---
  function weeklyMatFallbackRoot() {
    return `SPeCTRUM ${weeklyMatT('weeklyWeek', { n: String(weeklyMatState.weekNum || 1).padStart(2, '0') })}`;
  }

  function weeklyMatSetProgress(done, total, text) {
    const wrap = document.getElementById('wk-dl-progress');
    const fill = document.getElementById('wk-dl-progress-fill');
    const label = document.getElementById('wk-dl-progress-text');
    if (wrap) wrap.style.display = 'block';
    if (fill) fill.style.width = `${total > 0 ? Math.round((done / total) * 100) : 0}%`;
    if (label) label.textContent = text;
  }

  async function weeklyMatGetSubdir(root, parts) {
    let dir = root;
    for (const part of parts) {
      dir = await dir.getDirectoryHandle(materialsSanitizeFilename(part).replace(/^\.+/, '') || 'Untitled', { create: true });
    }
    return dir;
  }

  // Writes one blob; returns 'saved' | 'skipped' (same name already there).
  async function weeklyMatWriteFile(dir, filename, blob) {
    try {
      await dir.getFileHandle(filename);
      return 'skipped';
    } catch (e) {
      // not found: write it
    }
    const fh = await dir.getFileHandle(filename, { create: true });
    const writable = await fh.createWritable();
    await writable.write(blob);
    await writable.close();
    return 'saved';
  }

  // Resolves one matched entry into [{ subPath: [], blob, filename }] (Moodle folders expand to many files).
  async function weeklyMatFetchEntry(m, allowedExts) {
    const file = m.file;
    if (file.type === 'folder' || String(file.url || '').includes('/mod/folder/view.php')) {
      const res = await materialsFetchWithTimeout(file.url, { credentials: 'include' }, 12000);
      if (!res || !res.ok || res.url.includes('/login/')) return [];
      const html = await res.text();
      const inner = materialsExtractMoodleFolderFiles(html, res.url);
      const out = [];
      for (const f of inner) {
        const data = await materialsFetchFileWithRedirect(f.url, f.name, allowedExts);
        if (data && data.blob) out.push({ subPath: [file.title || 'Folder'], blob: data.blob, filename: data.filename });
      }
      return out;
    }
    const data = await materialsFetchFileWithRedirect(file.realDownloadUrl || file.url, file.title, allowedExts);
    return (data && data.blob) ? [{ subPath: [], blob: data.blob, filename: data.filename }] : [];
  }

  // Saves matched files into <root>/<Course>/<Week NN>/ (or Downloads when root is null).
  // onProgress(i, total, match); onEntry(match, entry) sees every saved blob (used by the weekly routine).
  // Returns { saved, skipped, failed }.
  async function weeklyMatDownloadMatches(selected, root, weekNum, onProgress, onEntry) {
    let allowedExts = materialsDefaultSettings.extensions;
    try {
      const prefs = await chrome.storage.local.get(materialsDefaultSettings);
      if (prefs && Array.isArray(prefs.extensions) && prefs.extensions.length > 0) allowedExts = prefs.extensions;
    } catch (e) {}

    // weekNum may also be a ready-made folder name (material status: files outside any week section).
    const weekFolder = typeof weekNum === 'string' ? weekNum : weeklyMatT('weeklyWeek', { n: String(weekNum).padStart(2, '0') });
    let saved = 0;
    let skipped = 0;
    let failed = 0;

    for (let i = 0; i < selected.length; i++) {
      const m = selected[i];
      const courseFolder = `${m.course.code || ''} ${m.course.title || ''}`.trim() || 'Course';
      if (onProgress) onProgress(i, selected.length, m);
      try {
        const entries = await weeklyMatFetchEntry(m, allowedExts);
        if (entries.length === 0) { failed++; continue; }
        for (const entry of entries) {
          if (onEntry) onEntry(m, entry);
          if (root) {
            // Reuse the student's own subject folder when one matches (backend/materials/course-folders.js).
            const courseDir = (typeof courseFolderResolve === 'function')
              ? await courseFolderResolve(root, 'materials', m.course, n => materialsSanitizeFilename(n).replace(/^\.+/, '') || 'Course')
              : await weeklyMatGetSubdir(root, [courseFolder]);
            const dir = await weeklyMatGetSubdir(courseDir, [weekFolder, ...entry.subPath]);
            const result = await weeklyMatWriteFile(dir, entry.filename, entry.blob);
            if (result === 'saved') saved++; else skipped++;
            if (typeof matStatusRecordDownload === 'function') matStatusRecordDownload(m, entry.filename, `${root.name}/${courseDir.name}/${weekFolder}/${entry.filename}`);
          } else {
            const parts = ['SPeCTRUM', courseFolder, weekFolder, ...entry.subPath].map(p => materialsSanitizeFilename(p));
            const blobUrl = URL.createObjectURL(entry.blob);
            chrome.downloads.download({ url: blobUrl, filename: `${parts.join('/')}/${entry.filename}`, saveAs: false, conflictAction: 'uniquify' }, () => {
              setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
            });
            saved++;
            if (typeof matStatusRecordDownload === 'function') matStatusRecordDownload(m, entry.filename, `Downloads/${parts.join('/')}/${entry.filename}`);
          }
        }
      } catch (e) {
        console.warn('[SPeCTRUM Pro] Weekly download failed for', m.file.title, e);
        failed++;
      }
    }
    return { saved, skipped, failed };
  }

  async function weeklyMatStartDownload() {
    if (weeklyMatState.busy) return;
    const selected = weeklyMatSelectedMatches();
    if (selected.length === 0) return;

    // Folder choice / permission must happen first, while we still have the click gesture.
    let root = null;
    if (weeklyMatCanPickFolder()) {
      try {
        root = weeklyMatState.dirHandle;
        if (!root || !(await weeklyMatEnsureFolderPermission(root))) root = await weeklyMatPickFolder();
      } catch (e) {
        return; // picker cancelled
      }
    }

    // Never searched the folders yet: do it now (the permission was just granted), and stop if it
    // unticks anything so the user sees what is already there before downloading.
    if (root && weeklyMatState.local.status !== 'done') {
      const found = await weeklyMatCheckLocal(true);
      if (found > 0) {
        weeklyMatSetProgress(0, 1, weeklyMatHaveT('foundNow', { n: found }));
        return;
      }
    }
    const finalSel = weeklyMatSelectedMatches();
    if (!finalSel.length) return;

    weeklyMatState.busy = true;
    weeklyMatUpdateStartButton();

    const { saved, skipped, failed } = await weeklyMatDownloadMatches(finalSel, root, weeklyMatState.weekNum, (i, total, m) => {
      weeklyMatSetProgress(i, total, `${i + 1} / ${total} · ${m.file.title}`);
    });

    weeklyMatSetProgress(finalSel.length, finalSel.length, weeklyMatT('weeklyDone', { saved, skipped, failed }));
    weeklyMatState.busy = false;
    weeklyMatUpdateStartButton();
    if (root) {
      weeklyMatState.local.status = 'idle';
      weeklyMatCheckLocal(false, true);
    }
  }

  function weeklyMatBindEntryButton() {
    weeklyMatBindPrefFolder();
    const btn = document.getElementById('btn-download-week');
    if (btn) {
      const label = document.getElementById('btn-download-week-text');
      if (label) label.textContent = weeklyMatT('weeklyButton');
      btn.onclick = () => weeklyMatOpenDialog();
    }
    // Arrived from the popup's "This Week" button: open the dialog once the workspace is ready.
    if (new URLSearchParams(window.location.search).get('weekly') === '1') {
      setTimeout(() => weeklyMatOpenDialog(), 800);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', weeklyMatBindEntryButton);
  } else {
    weeklyMatBindEntryButton();
  }
