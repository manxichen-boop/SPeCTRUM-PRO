// Overdue assignments tile on the home week grid, and its detail view grouped by
// "can still submit late" / "can no longer submit" / "unknown". The verdict per assignment comes from
// backend/fetchers/overdue-status.js (reads the Moodle assignment page, cached for a few hours).
// Hosted by frontend/activities/home-week-grid.js (tile in homeGridGridHtml, view 'overdue').
'use strict';

const OVERDUE_TILE_I18N = {
  en: {
    title: 'Overdue', sub: 'Past due, not submitted', open: 'Can submit late', closed: 'Can no longer submit', unknown: 'Unknown',
    submittedNow: 'Already submitted', none: 'No overdue assignments. 🎉', checking: 'Checking {done}/{total}…',
    checkedAgo: 'Checked {ago}', notChecked: 'Not checked yet', recheck: 'Re-check', loginNeeded: 'Log in to SPeCTRUM to check',
    dueWas: 'Was due {when}', lateBy: '{t} late', cutoffIn: 'Cut-off in {t}', cutoffAt: 'Cut-off {when}', cutoffPassed: 'Cut-off passed {when}',
    noCutoff: 'No cut-off shown, submit button available', locked: 'Submissions closed', noInfo: 'Page shows no cut-off or submit button',
    notAssign: 'Not a Moodle assignment page, check it yourself', fetchFailed: 'Could not load the page', login: 'Login needed',
    openMoodle: 'Open in Moodle', note: 'Read from each Moodle assignment page; double-check before relying on it.',
    d: '{n}d', h: '{n}h', m: '{n}min'
  },
  zh: {
    title: '逾期作业', sub: '已过截止、未提交', open: '可以补交', closed: '不能补交', unknown: '未知',
    submittedNow: '其实已提交', none: '没有逾期作业 🎉', checking: '检查中 {done}/{total}…',
    checkedAgo: '{ago}检查', notChecked: '还没检查', recheck: '重新检查', loginNeeded: '请先登录 SPeCTRUM 再检查',
    dueWas: '原截止 {when}', lateBy: '已逾期 {t}', cutoffIn: '距最后截止还有 {t}', cutoffAt: '最后截止 {when}', cutoffPassed: '最后截止已过（{when}）',
    noCutoff: '没有显示最后截止时间，提交按钮还在', locked: '已停止接受提交', noInfo: '页面上没有最后截止时间，也没有提交按钮',
    notAssign: '不是 Moodle 作业页面，请自己确认', fetchFailed: '页面加载失败', login: '需要登录',
    openMoodle: '在 Moodle 打开', note: '根据每个 Moodle 作业页面判断，提交前请自己再确认一次。',
    d: '{n} 天', h: '{n} 小时', m: '{n} 分钟'
  },
  bm: {
    title: 'Lewat', sub: 'Lepas tarikh akhir, belum dihantar', open: 'Boleh hantar lewat', closed: 'Tidak boleh dihantar', unknown: 'Tidak pasti',
    submittedNow: 'Sudah dihantar', none: 'Tiada tugasan lewat. 🎉', checking: 'Menyemak {done}/{total}…',
    checkedAgo: 'Disemak {ago}', notChecked: 'Belum disemak', recheck: 'Semak semula', loginNeeded: 'Log masuk SPeCTRUM untuk menyemak',
    dueWas: 'Tarikh akhir {when}', lateBy: 'Lewat {t}', cutoffIn: 'Tarikh potong dalam {t}', cutoffAt: 'Tarikh potong {when}', cutoffPassed: 'Tarikh potong lepas ({when})',
    noCutoff: 'Tiada tarikh potong, butang hantar ada', locked: 'Penghantaran ditutup', noInfo: 'Tiada tarikh potong atau butang hantar',
    notAssign: 'Bukan halaman tugasan Moodle, sila semak sendiri', fetchFailed: 'Halaman gagal dimuat', login: 'Perlu log masuk',
    openMoodle: 'Buka di Moodle', note: 'Dibaca dari halaman tugasan Moodle; sila sahkan sendiri.',
    d: '{n} hari', h: '{n} jam', m: '{n} min'
  }
};

let overdueTileState = { cache: {}, loaded: false, checking: false, progress: '', authFailed: false, lastRun: 0 };

function overdueTileT(key, params) {
  const lang = (typeof currentLang === 'string' && OVERDUE_TILE_I18N[currentLang]) ? currentLang : 'en';
  let s = OVERDUE_TILE_I18N[lang][key] || OVERDUE_TILE_I18N.en[key] || key;
  Object.keys(params || {}).forEach((k) => { s = s.split(`{${k}}`).join(String(params[k])); });
  return s;
}

function overdueTileEsc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function overdueTileSpan(ms) {
  const abs = Math.abs(ms);
  if (abs >= 86400000) return overdueTileT('d', { n: Math.floor(abs / 86400000) });
  if (abs >= 3600000) return overdueTileT('h', { n: Math.floor(abs / 3600000) });
  return overdueTileT('m', { n: Math.max(1, Math.floor(abs / 60000)) });
}

function overdueTileWhen(ms) {
  if (typeof homeGridDateLabel === 'function') return homeGridDateLabel(ms);
  return new Date(ms).toLocaleString();
}

// Unsubmitted, not hidden, non-quiz assignments whose due date has passed, most recent first.
function overdueTileList() {
  const list = (typeof assignmentsData !== 'undefined' && Array.isArray(assignmentsData)) ? assignmentsData : [];
  const now = Date.now();
  const seen = new Set();
  const out = [];
  list.forEach((a) => {
    if (!a || a.isNotice === true || a.isSubmitted || !a.id) return;
    if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(a)) return;
    if (typeof isNonAssessmentItem === 'function' && isNonAssessmentItem(a)) return;
    if (typeof isTestActivity === 'function' && isTestActivity(a)) return;
    if (/\/mod\/quiz\//.test(a.url || '')) return;
    let d = (typeof resolveAssignmentDate === 'function') ? resolveAssignmentDate(a, new Date()) : (a.dueDate ? new Date(a.dueDate) : null);
    const dueMs = d ? new Date(d).getTime() : NaN;
    if (!Number.isFinite(dueMs) || dueMs >= now) return;
    if (seen.has(a.id)) return;
    seen.add(a.id);
    out.push({ a, dueMs });
  });
  out.sort((x, y) => y.dueMs - x.dueMs);
  return out;
}

// { open: [], closed: [], unknown: [] } with each item's cache entry attached.
function overdueTileGroups() {
  const groups = { open: [], closed: [], unknown: [] };
  overdueTileList().forEach((item) => {
    const entry = overdueTileState.cache[item.a.id] || null;
    const status = entry ? entry.status : 'unknown';
    if (status === 'submitted') return;
    (groups[status] || groups.unknown).push(Object.assign({ entry }, item));
  });
  // Open ones: the closest cut-off first (no cut-off last).
  groups.open.sort((x, y) => ((x.entry && x.entry.cutoffMs) || Infinity) - ((y.entry && y.entry.cutoffMs) || Infinity));
  return groups;
}

function overdueTileStatusLine() {
  if (overdueTileState.checking) return overdueTileState.progress;
  if (overdueTileState.authFailed) return overdueTileT('loginNeeded');
  if (overdueTileState.lastRun && typeof homeGridAgo === 'function') return overdueTileT('checkedAgo', { ago: homeGridAgo(overdueTileState.lastRun) });
  return overdueTileT('notChecked');
}

// The tile in the home grid.
function overdueTileHtml() {
  const g = overdueTileGroups();
  const total = g.open.length + g.closed.length + g.unknown.length;
  const chip = (cls, label, n) => `<span class="overdue-chip overdue-chip-${cls}">${overdueTileEsc(label)} ${n}</span>`;
  const preview = g.open.concat(g.unknown).slice(0, 3).map(it => `<li><span class="home-mini-chip">${overdueTileEsc(it.a.courseCode || '')}</span>${overdueTileEsc(it.a.title || '')}<em>${overdueTileEsc(it.entry && it.entry.status === 'open' ? overdueTileT('open') : overdueTileT('unknown'))}</em></li>`).join('');
  return `<section class="home-tile home-tile-overdue" data-tile="overdue" draggable="true" data-home-open="overdue" tabindex="0">
      <div class="home-tile-head"><span class="home-tile-icon">⏰</span><span class="home-tile-name">${overdueTileEsc(overdueTileT('title'))}</span><span class="home-tile-count">${total}</span></div>
      <div class="home-tile-desc">${overdueTileEsc(overdueTileT('sub'))} · <span class="overdue-status-line">${overdueTileEsc(overdueTileStatusLine())}</span></div>
      ${total ? `<div class="overdue-chips">${chip('open', overdueTileT('open'), g.open.length)}${chip('closed', overdueTileT('closed'), g.closed.length)}${g.unknown.length ? chip('unknown', overdueTileT('unknown'), g.unknown.length) : ''}</div>${preview ? `<ul class="home-mini-list">${preview}</ul>` : ''}` : `<div class="home-empty">${overdueTileEsc(overdueTileT('none'))}</div>`}
    </section>`;
}

function overdueTileReason(it) {
  const e = it.entry;
  const now = Date.now();
  if (!e) return overdueTileT('notChecked');
  if (e.cutoffMs) {
    if (e.cutoffMs > now) return `${overdueTileT('cutoffIn', { t: overdueTileSpan(e.cutoffMs - now) })} · ${overdueTileT('cutoffAt', { when: overdueTileWhen(e.cutoffMs) })}`;
    return overdueTileT('cutoffPassed', { when: overdueTileWhen(e.cutoffMs) });
  }
  return overdueTileT(e.reason || 'noInfo');
}

function overdueTileRow(it) {
  const now = Date.now();
  const status = it.entry ? it.entry.status : 'unknown';
  return `<div class="home-row overdue-row overdue-${overdueTileEsc(status)}" data-open-url="${overdueTileEsc(it.a.url || '')}" title="${overdueTileEsc(overdueTileT('openMoodle'))}">
    <span class="home-row-chip">${overdueTileEsc(it.a.courseCode || it.a.courseName || '')}</span>
    <div class="home-row-main">
      <div class="home-row-title">${overdueTileEsc(it.a.title || '')}</div>
      <div class="home-row-meta">${overdueTileEsc(overdueTileT('dueWas', { when: overdueTileWhen(it.dueMs) }))} · ${overdueTileEsc(overdueTileT('lateBy', { t: overdueTileSpan(now - it.dueMs) }))}</div>
      <div class="home-row-meta overdue-reason">${overdueTileEsc(overdueTileReason(it))}</div>
    </div>
    <span class="overdue-arrow">↗</span>
  </div>`;
}

// Body of the detail view (the home grid adds the header).
function overdueDetailHtml() {
  const g = overdueTileGroups();
  const group = (key, rows) => rows.length ? `<div class="home-group-label overdue-group-${key}">${overdueTileEsc(overdueTileT(key))} · ${rows.length}</div>${rows.map(overdueTileRow).join('')}` : '';
  const bar = `<div class="home-scan-bar"><span class="overdue-status-line">${overdueTileEsc(overdueTileStatusLine())}</span><button type="button" class="home-tile-btn" data-home-action="overdue-recheck" ${overdueTileState.checking ? 'disabled' : ''}>${overdueTileEsc(overdueTileT('recheck'))}</button></div>`;
  const total = g.open.length + g.closed.length + g.unknown.length;
  return `<div class="home-disclaimer">ⓘ ${overdueTileEsc(overdueTileT('note'))}</div>${bar}
    ${total ? group('open', g.open) + group('closed', g.closed) + group('unknown', g.unknown) : `<div class="home-empty">${overdueTileEsc(overdueTileT('none'))}</div>`}`;
}

function overdueTileRerender() {
  if (typeof homeGridScheduleRender === 'function') homeGridScheduleRender();
}

async function overdueTileRefresh(force) {
  if (overdueTileState.checking || typeof overdueRefreshStatuses !== 'function') return;
  const items = overdueTileList().map(x => x.a);
  if (!items.length) { overdueTileRerender(); return; }
  overdueTileState.checking = true;
  overdueTileState.progress = overdueTileT('checking', { done: 0, total: items.length });
  overdueTileRerender();
  try {
    const r = await overdueRefreshStatuses(items, (cache) => {
      overdueTileState.cache = cache;
      const done = items.filter(a => cache[a.id]).length;
      overdueTileState.progress = overdueTileT('checking', { done, total: items.length });
      overdueTileRerender();
    }, force);
    overdueTileState.cache = r.cache;
    overdueTileState.authFailed = r.authFailed;
    if (!r.authFailed) overdueTileState.lastRun = Date.now();
  } catch (e) {
    console.warn('[SPeCTRUM Pro] Overdue check failed:', e);
  }
  overdueTileState.checking = false;
  overdueTileRerender();
}

function overdueTileAction(action) {
  if (action === 'overdue-recheck') overdueTileRefresh(true);
}

// Show cached verdicts at once, then check the stale ones once the assignments are loaded.
async function overdueTileInit() {
  if (typeof overdueLoadCache !== 'function') return;
  overdueTileState.cache = await overdueLoadCache();
  const times = Object.values(overdueTileState.cache).map(e => e.ts || 0);
  overdueTileState.lastRun = times.length ? Math.max(...times) : 0;
  overdueTileState.loaded = true;
  overdueTileRerender();
  for (let i = 0; i < 30 && (typeof assignmentsData === 'undefined' || !assignmentsData.length); i++) {
    await new Promise(r => setTimeout(r, 500));
  }
  overdueTileRefresh(false);
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes.cachedAssignments) setTimeout(() => overdueTileRefresh(false), 2000);
      if (changes.hiddenAssignmentIds) overdueTileRerender();
    });
  } catch (e) {}
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setTimeout(overdueTileInit, 300));
} else {
  setTimeout(overdueTileInit, 300);
}
