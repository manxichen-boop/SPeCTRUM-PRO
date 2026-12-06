// Online-class tile on the home week grid: this week's timetable by day with an Online / In-person
// badge, the notice that says so (snippet + link) and the meeting link. Classes default to in-person
// unless a notice of that course says otherwise. Clicking a badge cycles a manual override
// (auto -> online -> in-person -> auto). Detection: backend/sync/online-class-detect.js.
// Hosted by frontend/activities/home-week-grid.js (tile in homeGridGridHtml, view 'online').
'use strict';

const ONLINE_TILE_I18N = {
  en: {
    title: 'Online classes', sub: 'This week · in-person unless a notice says online', online: 'Online', offline: 'In-person',
    none: 'No classes in the timetable this week.', noOnline: 'All classes in person this week.', onlineCount: '{n} online',
    srcDefault: 'No notice found, in person by default', srcVenue: 'Venue is online', srcManual: 'Set by you', srcNotice: 'From a notice',
    join: 'Join link', openNotice: 'Open notice', toggleTip: 'Click to set it yourself: auto → online → in-person → auto',
    days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], today: 'Today', past: 'done',
    note: 'Detected from announcements, forum posts and course-page text. Not 100% accurate; check the notice.',
    scanHint: 'Notices come from the Announcements tile. Run "Scan whole pages" there for labels in week sections.',
    reset: 'Reset my changes'
  },
  zh: {
    title: '线上课', sub: '本周 · 老师没通知默认线下', online: '线上', offline: '线下',
    none: '本周课表里没有课。', noOnline: '本周全部线下上课。', onlineCount: '{n} 节线上',
    srcDefault: '没找到通知，默认线下', srcVenue: '上课地点是线上', srcManual: '你手动设置的', srcNotice: '来自通知',
    join: '会议链接', openNotice: '打开通知', toggleTip: '点击手动设置：自动 → 线上 → 线下 → 自动',
    days: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'], today: '今天', past: '已结束',
    note: '根据公告、论坛帖子和课程页文字自动识别，不保证百分百准确，请以老师通知为准。',
    scanHint: '通知来自「公告」卡片。在那里点「扫描整个课程页」可以读到当周板块里的文字。',
    reset: '清除我的手动设置'
  },
  bm: {
    title: 'Kelas dalam talian', sub: 'Minggu ini · bersemuka kecuali notis kata dalam talian', online: 'Dalam talian', offline: 'Bersemuka',
    none: 'Tiada kelas dalam jadual minggu ini.', noOnline: 'Semua kelas bersemuka minggu ini.', onlineCount: '{n} dalam talian',
    srcDefault: 'Tiada notis, bersemuka secara lalai', srcVenue: 'Lokasi dalam talian', srcManual: 'Ditetapkan sendiri', srcNotice: 'Dari notis',
    join: 'Pautan', openNotice: 'Buka notis', toggleTip: 'Klik untuk tetapkan sendiri: auto → dalam talian → bersemuka → auto',
    days: ['Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab', 'Ahd'], today: 'Hari ini', past: 'selesai',
    note: 'Dikesan dari pengumuman, forum dan teks halaman kursus. Tidak 100% tepat; semak notis asal.',
    scanHint: 'Notis datang dari jubin Pengumuman. Jalankan "Imbas seluruh halaman" di sana.',
    reset: 'Set semula tetapan saya'
  }
};

let onlineTileState = { overrides: {}, bodies: {}, fetching: false, lastFetch: 0 };

function onlineTileT(key, params) {
  const lang = (typeof currentLang === 'string' && ONLINE_TILE_I18N[currentLang]) ? currentLang : 'en';
  let s = ONLINE_TILE_I18N[lang][key];
  if (s === undefined) s = ONLINE_TILE_I18N.en[key];
  if (typeof s !== 'string') return s;
  Object.keys(params || {}).forEach((k) => { s = s.split(`{${k}}`).join(String(params[k])); });
  return s;
}

function onlineTileEsc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function onlineTileSessions() {
  try {
    return (typeof timetableExtractWeeklyTimetableSessions === 'function') ? timetableExtractWeeklyTimetableSessions() : [];
  } catch (e) {
    return [];
  }
}

// Synced announcements + the home grid's whole-page scan, with fetched forum post bodies attached.
function onlineTileNotices() {
  const byId = new Map();
  const synced = (typeof announcementsData !== 'undefined' && Array.isArray(announcementsData)) ? announcementsData : [];
  synced.forEach((n) => { if (n && n.id) byId.set(n.id, Object.assign({ source: 'forum' }, n)); });
  const scan = (typeof homeGridState !== 'undefined' && homeGridState.scan && Array.isArray(homeGridState.scan.items)) ? homeGridState.scan.items : [];
  scan.forEach((n) => { if (n && n.id && !byId.has(n.id)) byId.set(n.id, n); });
  return Array.from(byId.values()).map((n) => {
    const body = onlineTileState.bodies[n.id];
    return body && body.text ? Object.assign({}, n, { text: `${n.text || ''}\n${body.text}` }) : n;
  });
}

function onlineTileWeekStart() {
  if (typeof homeGridWeek === 'function') return homeGridWeek().start;
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
}

function onlineTileRows() {
  if (typeof onlineClassBuildWeek !== 'function') return [];
  const ctx = { weekMonday: (typeof popupTeachingWeekMonday === 'function') ? (n => popupTeachingWeekMonday(n)) : null };
  return onlineClassBuildWeek(onlineTileSessions(), onlineTileNotices(), onlineTileWeekStart(), onlineTileState.overrides, ctx);
}

function onlineTileBadge(row, clickable) {
  const label = onlineTileT(row.mode === 'online' ? 'online' : 'offline');
  const cls = `online-badge online-badge-${row.mode}${row.source === 'manual' ? ' is-manual' : ''}`;
  if (!clickable) return `<span class="${cls}">${onlineTileEsc(label)}</span>`;
  return `<button type="button" class="${cls}" data-home-action="online-toggle" data-online-key="${onlineTileEsc(row.key)}" title="${onlineTileEsc(onlineTileT('toggleTip'))}">${onlineTileEsc(label)}${row.source === 'manual' ? ' ✎' : ''}</button>`;
}

function onlineTileHtml() {
  const rows = onlineTileRows();
  const online = rows.filter(r => r.mode === 'online');
  const todayKey = (typeof onlineClassDateKey === 'function') ? onlineClassDateKey(new Date()) : '';
  const upcoming = rows.filter(r => r.dateKey >= todayKey);
  const preview = (online.length ? online : upcoming).slice(0, 3).map((r) => {
    const day = onlineTileT('days')[(r.session.dayIndex + 6) % 7];
    return `<li>${onlineTileBadge(r, false)}<span class="home-mini-chip">${onlineTileEsc(r.session.courseCode || '')}</span>${onlineTileEsc(r.session.typeLabel || '')}<em>${onlineTileEsc(`${day} ${String(r.session.timeStr || '').split(' - ')[0]}`)}</em></li>`;
  }).join('');
  return `<section class="home-tile home-tile-online" data-tile="online" draggable="true" data-home-open="online" tabindex="0">
      <div class="home-tile-head"><span class="home-tile-icon">💻</span><span class="home-tile-name">${onlineTileEsc(onlineTileT('title'))}</span><span class="home-tile-count">${online.length}</span></div>
      <div class="home-tile-desc">${onlineTileEsc(onlineTileT('sub'))}</div>
      ${rows.length ? `${online.length ? '' : `<div class="home-tile-desc online-all-offline">${onlineTileEsc(onlineTileT('noOnline'))}</div>`}${preview ? `<ul class="home-mini-list">${preview}</ul>` : ''}` : `<div class="home-empty">${onlineTileEsc(onlineTileT('none'))}</div>`}
    </section>`;
}

function onlineTileSourceText(row) {
  if (row.source === 'notice') return onlineTileT('srcNotice');
  if (row.source === 'venue') return onlineTileT('srcVenue');
  if (row.source === 'manual') return onlineTileT('srcManual');
  return onlineTileT('srcDefault');
}

function onlineTileRow(row) {
  const s = row.session;
  const now = new Date();
  const end = new Date(row.date.getFullYear(), row.date.getMonth(), row.date.getDate(), s.endHour || s.startHour || 0, s.endMin || 0);
  const past = end.getTime() < now.getTime();
  const ev = row.evidence;
  const evidence = (row.source === 'notice' && ev)
    ? `<div class="online-evidence">“${onlineTileEsc(ev.snippet || ev.title || '')}”${ev.url ? ` <button type="button" class="home-link-btn" data-open-url="${onlineTileEsc(ev.url)}">${onlineTileEsc(onlineTileT('openNotice'))} ↗</button>` : ''}</div>` : '';
  const join = row.link && row.mode === 'online'
    ? `<button type="button" class="home-tile-btn online-join" data-open-url="${onlineTileEsc(row.link)}">🔗 ${onlineTileEsc(onlineTileT('join'))}</button>` : '';
  return `<div class="home-row online-row${past ? ' is-past' : ''}">
    <span class="home-row-chip">${onlineTileEsc(s.courseCode || '')}</span>
    <div class="home-row-main">
      <div class="home-row-title">${onlineTileEsc(s.typeLabel || '')} · ${onlineTileEsc(s.timeStr || '')}${s.venue ? ` · ${onlineTileEsc(s.venue)}` : ''}${past ? ` <span class="online-past">${onlineTileEsc(onlineTileT('past'))}</span>` : ''}</div>
      <div class="home-row-meta">${onlineTileEsc(onlineTileSourceText(row))}${s.courseName ? ` · ${onlineTileEsc(s.courseName)}` : ''}</div>
      ${evidence}${join}
    </div>
    ${onlineTileBadge(row, true)}
  </div>`;
}

// Body of the detail view (the home grid adds the header).
function onlineDetailHtml() {
  const rows = onlineTileRows();
  if (!rows.length) return `<div class="home-empty">${onlineTileEsc(onlineTileT('none'))}</div>`;
  const todayKey = (typeof onlineClassDateKey === 'function') ? onlineClassDateKey(new Date()) : '';
  const lang = currentLang === 'zh' ? 'zh-CN' : (currentLang === 'bm' ? 'ms-MY' : 'en-GB');
  let html = `<div class="home-disclaimer">ⓘ ${onlineTileEsc(onlineTileT('note'))} ${onlineTileEsc(onlineTileT('scanHint'))}</div>`;
  let lastKey = '';
  rows.forEach((r) => {
    if (r.dateKey !== lastKey) {
      lastKey = r.dateKey;
      const day = onlineTileT('days')[(r.session.dayIndex + 6) % 7];
      const date = r.date.toLocaleDateString(lang, { day: 'numeric', month: 'short' });
      const n = rows.filter(x => x.dateKey === r.dateKey && x.mode === 'online').length;
      html += `<div class="home-group-label${r.dateKey === todayKey ? ' online-today' : ''}">${onlineTileEsc(day)} · ${onlineTileEsc(date)}${r.dateKey === todayKey ? ` · ${onlineTileEsc(onlineTileT('today'))}` : ''}${n ? ` · ${onlineTileEsc(onlineTileT('onlineCount', { n }))}` : ''}</div>`;
    }
    html += onlineTileRow(r);
  });
  if (Object.keys(onlineTileState.overrides).length) {
    html += `<button type="button" class="home-tile-btn online-reset" data-home-action="online-reset">${onlineTileEsc(onlineTileT('reset'))}</button>`;
  }
  return html;
}

function onlineTileSaveOverrides() {
  // Overrides are per date; drop the ones older than 30 days.
  const cutoff = new Date(Date.now() - 30 * 86400000);
  const cutoffKey = (typeof onlineClassDateKey === 'function') ? onlineClassDateKey(cutoff) : '';
  Object.keys(onlineTileState.overrides).forEach((k) => {
    const d = k.split('|').pop();
    if (cutoffKey && /^\d{4}-\d{2}-\d{2}$/.test(d) && d < cutoffKey) delete onlineTileState.overrides[k];
  });
  try { chrome.storage.local.set({ [ONLINE_CLASS_OVERRIDES_KEY]: onlineTileState.overrides }); } catch (e) {}
  if (typeof homeGridRender === 'function') homeGridRender();
}

function onlineTileAction(action, el) {
  if (action === 'online-toggle') {
    const key = el.getAttribute('data-online-key');
    if (!key) return;
    const cur = onlineTileState.overrides[key];
    // What the notices say without this override.
    const saved = onlineTileState.overrides;
    onlineTileState.overrides = Object.assign({}, saved);
    delete onlineTileState.overrides[key];
    const autoRow = onlineTileRows().find(r => r.key === key);
    onlineTileState.overrides = saved;
    const detected = autoRow ? autoRow.mode : 'offline';
    // auto -> the opposite of the detected mode -> pinned to the detected mode -> auto
    if (!cur) onlineTileState.overrides[key] = detected === 'online' ? 'offline' : 'online';
    else if (cur !== detected) onlineTileState.overrides[key] = detected;
    else delete onlineTileState.overrides[key];
    onlineTileSaveOverrides();
    return;
  }
  if (action === 'online-reset') {
    onlineTileState.overrides = {};
    onlineTileSaveOverrides();
  }
}

// Open recent forum notices of this week's courses (once per popup, at most every 2 hours).
async function onlineTileFetchBodies() {
  if (onlineTileState.fetching || typeof onlineClassFetchBodies !== 'function') return;
  if (Date.now() - onlineTileState.lastFetch < 2 * 3600000) return;
  const codes = onlineTileSessions().map(s => s.courseCode).filter(Boolean);
  if (!codes.length) return;
  onlineTileState.fetching = true;
  try {
    onlineTileState.bodies = await onlineClassFetchBodies(onlineTileNotices(), codes);
    onlineTileState.lastFetch = Date.now();
  } catch (e) {
    console.warn('[SPeCTRUM Pro] Online-class notice fetch failed:', e);
  }
  onlineTileState.fetching = false;
  if (typeof homeGridScheduleRender === 'function') homeGridScheduleRender();
}

async function onlineTileInit() {
  if (typeof onlineClassLoad !== 'function') return;
  const r = await onlineClassLoad([ONLINE_CLASS_OVERRIDES_KEY, ONLINE_CLASS_BODIES_KEY]);
  onlineTileState.overrides = (r[ONLINE_CLASS_OVERRIDES_KEY] && typeof r[ONLINE_CLASS_OVERRIDES_KEY] === 'object') ? r[ONLINE_CLASS_OVERRIDES_KEY] : {};
  onlineTileState.bodies = r[ONLINE_CLASS_BODIES_KEY] || {};
  if (typeof homeGridScheduleRender === 'function') homeGridScheduleRender();
  // Announcements and the attendance-based timetable arrive from the cache shortly after boot.
  for (let i = 0; i < 30 && (typeof announcementsData === 'undefined' || !announcementsData.length || !onlineTileSessions().length); i++) {
    await new Promise(res => setTimeout(res, 500));
  }
  onlineTileFetchBodies();
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes.cachedAnnouncements) { onlineTileState.lastFetch = 0; setTimeout(onlineTileFetchBodies, 2000); }
      if (changes[ONLINE_CLASS_OVERRIDES_KEY]) {
        onlineTileState.overrides = changes[ONLINE_CLASS_OVERRIDES_KEY].newValue || {};
        if (typeof homeGridScheduleRender === 'function') homeGridScheduleRender();
      }
      if (changes.homeNoticeScan || changes.cachedAttendances || changes.timetableSessionOverrides || changes.manualTimetableSessions) {
        if (typeof homeGridScheduleRender === 'function') homeGridScheduleRender();
      }
    });
  } catch (e) {}
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setTimeout(onlineTileInit, 300));
} else {
  setTimeout(onlineTileInit, 300);
}
