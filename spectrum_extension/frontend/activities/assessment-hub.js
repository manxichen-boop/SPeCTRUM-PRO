// Assessment hub, UI side: the Tests tile preview, its detail list (source badges, open the source,
// "AI review", add / delete your own entries) and the "mentions a test" tag on announcements.
// Data: backend/sync/assessment-merge.js. Hosted by the home week grid (frontend/activities/home-week-grid.js).
'use strict';

const ASSESS_HUB_I18N = {
  en: {
    srcMoodle: 'Moodle', srcNotice: 'Notice', srcManual: 'Mine', review: 'AI review', noDate: 'Date not found',
    add: '+ Add a test', addTitle: 'Add a test (e.g. announced by email)', course: 'Course', name: 'Name', namePh: 'Quiz 2',
    when: 'Date & time', note: 'Scope / notes', notePh: 'e.g. Chapter 1-4', save: 'Save', cancel: 'Cancel', del: 'Delete',
    mentions: '📝 Mentions a test', empty: 'No upcoming tests.', merged: '{n} sources'
  },
  zh: {
    srcMoodle: 'Moodle', srcNotice: '公告', srcManual: '手动', review: 'AI 复习', noDate: '没找到日期',
    add: '+ 手动添加测验', addTitle: '手动添加测验（比如邮件通知的）', course: '课程', name: '名称', namePh: 'Quiz 2',
    when: '日期和时间', note: '范围 / 备注', notePh: '比如 Chapter 1-4', save: '保存', cancel: '取消', del: '删除',
    mentions: '📝 提及测验', empty: '没有即将到来的测验。', merged: '{n} 个来源'
  },
  bm: {
    srcMoodle: 'Moodle', srcNotice: 'Notis', srcManual: 'Sendiri', review: 'Ulang kaji AI', noDate: 'Tarikh tidak dijumpai',
    add: '+ Tambah ujian', addTitle: 'Tambah ujian (cth. diumumkan melalui e-mel)', course: 'Kursus', name: 'Nama', namePh: 'Kuiz 2',
    when: 'Tarikh & masa', note: 'Skop / nota', notePh: 'cth. Bab 1-4', save: 'Simpan', cancel: 'Batal', del: 'Padam',
    mentions: '📝 Sebut ujian', empty: 'Tiada ujian akan datang.', merged: '{n} sumber'
  }
};

let assessHubState = { adding: false, highlight: '' };

function assessHubT(key, params) {
  const lang = (typeof currentLang === 'string' && ASSESS_HUB_I18N[currentLang]) ? currentLang : 'en';
  let s = ASSESS_HUB_I18N[lang][key] || ASSESS_HUB_I18N.en[key] || key;
  Object.keys(params || {}).forEach((k) => { s = s.split(`{${k}}`).join(String(params[k])); });
  return s;
}

function assessHubEsc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function assessHubWhen(ms) {
  if (ms === null || ms === undefined) return assessHubT('noDate');
  if (typeof homeGridDateLabel === 'function') return homeGridDateLabel(ms);
  return new Date(ms).toLocaleString();
}

function assessHubBadges(item) {
  const types = Array.from(new Set(item.sources.map(s => s.type)));
  return types.map(t => `<span class="assess-badge assess-badge-${t}">${assessHubEsc(assessHubT(t === 'moodle' ? 'srcMoodle' : (t === 'notice' ? 'srcNotice' : 'srcManual')))}</span>`).join('');
}

// Up to `max` rows for the tile preview (same markup as the home grid's mini lists).
function assessHubPreviewHtml(max) {
  const list = assessMergedList();
  return {
    count: list.length,
    html: list.slice(0, max).map(it => `<li><span class="home-mini-chip">${assessHubEsc(it.course)}</span>${assessHubEsc(it.title)}${assessHubBadges(it)}<em>${assessHubEsc(assessHubWhen(it.ms))}</em></li>`).join('')
  };
}

function assessHubRow(it) {
  const now = Date.now();
  const late = it.ms !== null && it.ms < now;
  const cd = (it.ms !== null && typeof duFormatCountdown === 'function') ? duFormatCountdown(it.ms, now) : { text: '', tone: 'plain' };
  const links = it.sources.map((s) => {
    const label = assessHubT(s.type === 'moodle' ? 'srcMoodle' : (s.type === 'notice' ? 'srcNotice' : 'srcManual'));
    if (s.type === 'notice') return `<button type="button" class="assess-src assess-src-notice" data-home-action="assess-open-notice" data-notice="${assessHubEsc(s.id)}" title="${assessHubEsc(s.title)}">${assessHubEsc(label)}</button>`;
    if (s.type === 'moodle' && s.url) return `<button type="button" class="assess-src assess-src-moodle" data-open-url="${assessHubEsc(s.url)}" title="${assessHubEsc(s.title)}">${assessHubEsc(label)} ↗</button>`;
    return `<span class="assess-src assess-src-manual" title="${assessHubEsc(s.text || '')}">${assessHubEsc(label)}${s.text ? ` · ${assessHubEsc(s.text.slice(0, 40))}` : ''}</span>
      <button type="button" class="assess-del" data-home-action="assess-del" data-manual="${assessHubEsc(s.id)}" title="${assessHubEsc(assessHubT('del'))}">✕</button>`;
  }).join('');
  const reviewBtn = typeof aiReviewOpen === 'function'
    ? `<button type="button" class="home-row-ai assess-review" data-home-action="assess-review" data-assess="${assessHubEsc(it.key)}">${assessHubEsc(assessHubT('review'))}</button>` : '';
  return `<div class="home-row assess-row${late ? ' is-late' : ''}${assessHubState.highlight === it.key ? ' assess-flash' : ''}" data-assess-row="${assessHubEsc(it.key)}">
    <span class="home-row-chip">${assessHubEsc(it.course)}</span>
    <div class="home-row-main">
      <div class="home-row-title">${assessHubEsc(it.title)}</div>
      <div class="home-row-meta">${assessHubEsc(assessHubWhen(it.ms))}${cd.text && !late ? ` · <span class="home-tone-${assessHubEsc(cd.tone)}">${assessHubEsc(cd.text)}</span>` : ''}</div>
      <div class="assess-srcs">${links}</div>
    </div>${reviewBtn}
  </div>`;
}

function assessHubCourseOptions() {
  const courses = (typeof window !== 'undefined' && Array.isArray(window.coursesData)) ? window.coursesData
    : ((typeof coursesData !== 'undefined' && Array.isArray(coursesData)) ? coursesData : []);
  const seen = new Set();
  return courses.filter(c => c && (c.code || c.title) && !seen.has(c.code || c.title) && seen.add(c.code || c.title))
    .map(c => `<option value="${assessHubEsc(c.id)}" data-code="${assessHubEsc(c.code || '')}" data-name="${assessHubEsc(c.title || c.name || '')}">${assessHubEsc(`${c.code || ''} ${c.title || c.name || ''}`.trim())}</option>`).join('');
}

function assessHubAddForm() {
  if (!assessHubState.adding) return `<button type="button" class="home-tile-btn assess-add-btn" data-home-action="assess-add">${assessHubEsc(assessHubT('add'))}</button>`;
  return `<div class="assess-form">
    <div class="home-group-label">${assessHubEsc(assessHubT('addTitle'))}</div>
    <label>${assessHubEsc(assessHubT('course'))}<select id="assess-f-course" class="pref-select">${assessHubCourseOptions()}</select></label>
    <label>${assessHubEsc(assessHubT('name'))}<input id="assess-f-title" class="pref-select" placeholder="${assessHubEsc(assessHubT('namePh'))}"></label>
    <label>${assessHubEsc(assessHubT('when'))}<input id="assess-f-when" class="pref-select" type="datetime-local"></label>
    <label>${assessHubEsc(assessHubT('note'))}<input id="assess-f-note" class="pref-select" placeholder="${assessHubEsc(assessHubT('notePh'))}"></label>
    <div class="assess-form-btns">
      <button type="button" class="home-tile-btn" data-home-action="assess-cancel">${assessHubEsc(assessHubT('cancel'))}</button>
      <button type="button" class="home-tile-btn home-tile-btn-primary" data-home-action="assess-save">${assessHubEsc(assessHubT('save'))}</button>
    </div>
  </div>`;
}

// Body of the Tests detail view (the home grid adds the header).
function assessHubDetailHtml() {
  const list = assessMergedList();
  const rows = list.length ? list.map(assessHubRow).join('') : `<div class="home-empty">${assessHubEsc(assessHubT('empty'))}</div>`;
  return `${rows}${assessHubAddForm()}`;
}

// Tag for an announcement row that mentions a test; clicking it jumps to that test.
function assessHubNoticeTag(noticeId) {
  const it = (typeof assessForNotice === 'function') ? assessForNotice(noticeId) : null;
  if (!it) return '';
  return `<button type="button" class="assess-mention" data-home-action="assess-goto" data-assess="${assessHubEsc(it.key)}">${assessHubEsc(assessHubT('mentions'))}</button>`;
}

// Actions from the home grid's click handler (data-home-action="assess-…").
async function assessHubAction(action, el) {
  const rerender = () => { if (typeof homeGridRender === 'function') homeGridRender(); };
  if (action === 'assess-add') { assessHubState.adding = true; rerender(); return; }
  if (action === 'assess-cancel') { assessHubState.adding = false; rerender(); return; }
  if (action === 'assess-save') {
    const sel = document.getElementById('assess-f-course');
    const opt = sel && sel.selectedOptions && sel.selectedOptions[0];
    const whenVal = (document.getElementById('assess-f-when') || {}).value || '';
    const ms = whenVal ? new Date(whenVal).getTime() : NaN;
    await assessAddManual({
      courseId: sel ? sel.value : '',
      course: opt ? (opt.dataset.code || opt.textContent) : '',
      courseName: opt ? opt.dataset.name : '',
      title: (document.getElementById('assess-f-title') || {}).value || '',
      ms: Number.isFinite(ms) ? ms : null,
      note: (document.getElementById('assess-f-note') || {}).value || ''
    });
    assessHubState.adding = false;
    rerender();
    return;
  }
  if (action === 'assess-del') {
    await assessRemoveManual(el.getAttribute('data-manual'));
    rerender();
    return;
  }
  if (action === 'assess-review') {
    const it = assessMergedList().find(x => x.key === el.getAttribute('data-assess'));
    if (it && typeof aiReviewOpen === 'function') aiReviewOpen(it);
    return;
  }
  if (action === 'assess-goto') {
    assessHubState.highlight = el.getAttribute('data-assess') || '';
    if (typeof homeGridState !== 'undefined') homeGridState.view = 'tests';
    rerender();
    setTimeout(() => {
      const row = document.querySelector(`[data-assess-row="${CSS.escape(assessHubState.highlight)}"]`);
      if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => { assessHubState.highlight = ''; }, 2500);
    }, 60);
    return;
  }
  if (action === 'assess-open-notice') {
    const id = el.getAttribute('data-notice');
    const all = (typeof homeGridNotices === 'function') ? homeGridNotices() : { thisWeek: [], lastWeek: [], inSection: [], elsewhere: [] };
    const n = [].concat(all.thisWeek, all.lastWeek, all.inSection, all.elsewhere).find(x => x.id === id);
    if (!n) return;
    if ((n.source === 'forum' || !n.source) && typeof openAnnouncementModal === 'function') openAnnouncementModal(n);
    else if (typeof homeGridState !== 'undefined') {
      homeGridState.view = 'notices';
      homeGridState.expanded.add(id);
      rerender();
    }
  }
}

try {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[ASSESS_MANUAL_KEY] && typeof homeGridScheduleRender === 'function') homeGridScheduleRender();
  });
} catch (e) {}
