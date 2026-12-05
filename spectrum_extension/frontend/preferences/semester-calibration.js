// Week calibration in Preferences: Semester 2 Week 1 Monday and the mid-semester break weeks.
// Stored as chrome.storage.local `semesterCalibration` = { sem2Start: 'YYYY-MM-DD', breaks: [{ start, weeks }] }
// and read by popupGetUmAcademicInfo (frontend/calendar/academic-semester.js), so every week number
// (header pill, home grid, weekly downloader, timeline) skips the break weeks.
'use strict';

const SEM_CALIBRATION_KEY = 'semesterCalibration';
let semCalibration = { sem2Start: '', breaks: [] };

const SEM_CAL_I18N = {
  en: {
    sem2: 'Semester 2 Week 1 Monday', sem2Sub: 'Default: first Monday of April',
    breaks: 'Mid-semester break', breaksSub: 'Break weeks are not counted, so Week N after the break stays right.',
    add: '+ Add break', weeks: '{n} wk', remove: 'Remove', none: 'No break set.',
    today: 'Today: {label}', breakNow: 'Break', week: 'Week {n}', reset: 'Reset'
  },
  zh: {
    sem2: '第二学期第 1 周周一', sem2Sub: '默认：四月第一个周一',
    breaks: '期中假期', breaksSub: '假期周不计入周数，假期后的第 N 周不会算错。',
    add: '+ 添加假期', weeks: '{n} 周', remove: '删除', none: '还没设置假期。',
    today: '今天：{label}', breakNow: '假期', week: '第 {n} 周', reset: '重置'
  },
  bm: {
    sem2: 'Isnin Minggu 1 Semester 2', sem2Sub: 'Lalai: Isnin pertama April',
    breaks: 'Cuti pertengahan semester', breaksSub: 'Minggu cuti tidak dikira supaya Minggu N selepas cuti betul.',
    add: '+ Tambah cuti', weeks: '{n} mgg', remove: 'Buang', none: 'Tiada cuti ditetapkan.',
    today: 'Hari ini: {label}', breakNow: 'Cuti', week: 'Minggu {n}', reset: 'Set semula'
  }
};

function semCalT(key, params) {
  const lang = (typeof currentLang === 'string' && SEM_CAL_I18N[currentLang]) ? currentLang : 'en';
  let s = SEM_CAL_I18N[lang][key] || SEM_CAL_I18N.en[key] || key;
  Object.keys(params || {}).forEach((k) => { s = s.replace(`{${k}}`, params[k]); });
  return s;
}

function semCalEsc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function semCalNormalize(v) {
  const out = { sem2Start: '', breaks: [] };
  if (!v || typeof v !== 'object') return out;
  if (typeof v.sem2Start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.sem2Start)) out.sem2Start = v.sem2Start;
  if (Array.isArray(v.breaks)) {
    out.breaks = v.breaks
      .filter(b => b && /^\d{4}-\d{2}-\d{2}$/.test(String(b.start || '')))
      .map(b => ({ start: b.start, weeks: Math.max(1, Math.min(4, parseInt(b.weeks, 10) || 1)) }));
  }
  return out;
}

// Re-draw everything that shows a week number.
function semCalRefreshViews() {
  try {
    if (typeof updateDateHeroHeader === 'function') updateDateHeroHeader((typeof activeDateFilterObj !== 'undefined' && activeDateFilterObj) || new Date());
    if (typeof renderCalendarView === 'function' && typeof miniCalYear !== 'undefined') renderCalendarView(miniCalYear, miniCalMonth);
    if (typeof updateFullTabHeader === 'function') updateFullTabHeader();
    if (typeof homeGridRender === 'function') homeGridRender();
  } catch (e) {}
  semCalRenderToday();
}

async function semCalSave() {
  try { await chrome.storage.local.set({ [SEM_CALIBRATION_KEY]: semCalibration }); } catch (e) {}
  semCalRefreshViews();
}

function semCalRenderToday() {
  const el = document.getElementById('sem-cal-today');
  if (!el || typeof popupGetUmAcademicInfo !== 'function') return;
  const info = popupGetUmAcademicInfo(new Date());
  const label = info.isBreak ? semCalT('breakNow') : semCalT('week', { n: parseInt(info.weekNum, 10) || 1 });
  el.textContent = semCalT('today', { label: `${info.semType} · ${label}` });
}

function semCalRender() {
  const host = document.getElementById('sem-calibration-extra');
  if (!host) return;
  const rows = semCalibration.breaks.map((b, i) => `
    <div class="sem-cal-break-row" data-i="${i}">
      <input type="date" class="pref-select sem-cal-date" data-field="start" value="${semCalEsc(b.start)}">
      <select class="pref-select sem-cal-weeks" data-field="weeks">
        ${[1, 2, 3, 4].map(n => `<option value="${n}"${n === b.weeks ? ' selected' : ''}>${semCalEsc(semCalT('weeks', { n }))}</option>`).join('')}
      </select>
      <button type="button" class="pref-wireframe-btn" data-sem-cal="remove" title="${semCalEsc(semCalT('remove'))}">✕</button>
    </div>`).join('');
  host.innerHTML = `
    <div class="pref-row-box sem-cal-row">
      <div class="pref-row-text">
        <div class="pref-row-title">${semCalEsc(semCalT('sem2'))}</div>
        <div class="pref-row-subtitle">${semCalEsc(semCalT('sem2Sub'))}</div>
      </div>
      <div class="sem-cal-actions">
        <input type="date" id="pref-sem2-start-input" class="pref-select sem-cal-date" value="${semCalEsc(semCalibration.sem2Start)}">
        <button type="button" class="pref-wireframe-btn" data-sem-cal="reset-sem2">${semCalEsc(semCalT('reset'))}</button>
      </div>
    </div>
    <div class="pref-row-box sem-cal-breaks">
      <div class="pref-row-text">
        <div class="pref-row-title">${semCalEsc(semCalT('breaks'))}</div>
        <div class="pref-row-subtitle">${semCalEsc(semCalT('breaksSub'))}</div>
      </div>
      <div class="sem-cal-break-list">${rows || `<div class="pref-row-subtitle">${semCalEsc(semCalT('none'))}</div>`}</div>
      <div class="sem-cal-foot">
        <button type="button" class="pref-wireframe-btn" data-sem-cal="add">${semCalEsc(semCalT('add'))}</button>
        <span id="sem-cal-today" class="sem-cal-today"></span>
      </div>
    </div>`;
  semCalRenderToday();
}

function semCalBind() {
  const host = document.getElementById('sem-calibration-extra');
  if (!host || host.dataset.bound) return;
  host.dataset.bound = '1';
  host.addEventListener('click', (e) => {
    const btn = e.target.closest && e.target.closest('[data-sem-cal]');
    if (!btn) return;
    const act = btn.getAttribute('data-sem-cal');
    if (act === 'add') {
      const today = new Date();
      const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      semCalibration.breaks.push({ start: iso, weeks: 1 });
    } else if (act === 'remove') {
      const row = btn.closest('[data-i]');
      if (row) semCalibration.breaks.splice(Number(row.dataset.i), 1);
    } else if (act === 'reset-sem2') {
      semCalibration.sem2Start = '';
    }
    semCalRender();
    semCalSave();
  });
  host.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'pref-sem2-start-input') {
      semCalibration.sem2Start = t.value || '';
    } else {
      const row = t.closest && t.closest('[data-i]');
      if (!row) return;
      const b = semCalibration.breaks[Number(row.dataset.i)];
      if (!b) return;
      if (t.dataset.field === 'start') b.start = t.value || b.start;
      if (t.dataset.field === 'weeks') b.weeks = parseInt(t.value, 10) || 1;
    }
    semCalSave();
  });
  // The Semester 1 date input above is saved here too, the moment it changes.
  const sem1 = document.getElementById('pref-sem-start-input');
  if (sem1) {
    sem1.addEventListener('change', async () => {
      const v = (sem1.value || '').trim();
      if (typeof customSem1StartDate !== 'undefined') customSem1StartDate = v;
      try { await chrome.storage.local.set({ customSem1StartDate: v }); } catch (e) {}
      semCalRefreshViews();
    });
  }
}

async function semCalInit() {
  try {
    const r = await chrome.storage.local.get([SEM_CALIBRATION_KEY]);
    semCalibration = semCalNormalize(r && r[SEM_CALIBRATION_KEY]);
  } catch (e) {}
  semCalRender();
  semCalBind();
  if (semCalibration.sem2Start || semCalibration.breaks.length) semCalRefreshViews();
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('[data-lang]')) setTimeout(semCalRender, 80);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', semCalInit);
} else {
  semCalInit();
}
