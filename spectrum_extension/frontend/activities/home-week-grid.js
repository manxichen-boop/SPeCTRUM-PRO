// Home week grid: the right half of the popup's Activities tab (the mini-calendar on the left stays).
// A big "Week N" header and tiles: tasks due this week and later, notices from the whole course page,
// save this week's materials, AI tutor, next class / attendance, tests, and shortcuts to the other tabs.
// Clicking a calendar day, a dock filter or a course leaves the grid for the original card stream;
// a "back to this week" pill returns. Notice scanning lives in backend/fetchers/notice-wide-scan.js.
'use strict';

const HOME_GRID_I18N = {
  en: {
    week: 'Week {n}', semBreak: 'Break', today: 'Today',
    tasks: 'Assignments', tasksSub: 'Due this week and later', thisWeek: 'This week', later: 'Later', noTasks: 'Nothing due this week or later.',
    moreLater: '+{n} later', overdue: 'Overdue',
    notices: 'Announcements', noticesSub: 'Forums, week section & page text', noNotices: 'No notices found this week.',
    postedThisWeek: 'Posted this week', postedLastWeek: 'Last week', inWeekSection: 'In this week\'s section', elsewhere: 'Elsewhere on the page (keyword match)',
    scanNow: 'Scan whole pages', scanning: 'Scanning {done}/{total} · {course}', scannedAgo: 'Scanned {ago}', neverScanned: 'Not scanned yet', loginNeeded: 'Log in to SPeCTRUM to scan', justNow: 'just now', minAgo: '{n} min ago', hAgo: '{n} h ago',
    newBadge: 'NEW', open: 'Open', fromForum: '{name}', fromWeek: 'Week section', fromPage: 'Course page',
    materials: 'Save this week\'s materials', materialsSub: 'Slides & tutorials into Course / Week {n}', materialsFound: '{n} files matched', materialsScan: 'Tap to scan & save',
    routine: 'Save + notes in one go', saveOnly: 'Save only', status: 'Status', gripTip: 'Drag to move · double-click to switch wide / narrow',
    ai: 'AI Tutor', aiSub: 'Guided help on tasks, slides → notes', aiTask: 'Tutor a task', aiNotes: 'Slides → notes', aiMissing: 'AI feature not installed yet', aiBtn: 'AI',
    nextClass: 'Next class', noClass: 'No more classes today', takeAtt: 'Take attendance',
    tests: 'Tests & exams', testsSub: 'Upcoming', noTests: 'No upcoming tests.',
    timetable: 'Timetable', materialsTab: 'Materials', feed: 'Activity feed', fullTab: 'Full screen', prefs: 'Preferences',
    back: '← This week', backGrid: '← Back',
    alertTitle: 'Next 3 days', alertToday: 'Today', alertTomorrow: 'Tomorrow',
    disclaimer: 'Auto-detected from course pages, not 100% accurate. Always check the original notice yourself.', disclaimerShort: 'Auto-detected · please verify'
  },
  zh: {
    week: '第 {n} 周', semBreak: '假期', today: '今天',
    tasks: '作业', tasksSub: '本周及以后截止', thisWeek: '本周', later: '之后', noTasks: '本周及以后没有待交作业。',
    moreLater: '之后还有 {n} 项', overdue: '已逾期',
    notices: '公告', noticesSub: '论坛 + 当周板块 + 整页文字', noNotices: '本周没有找到公告。',
    postedThisWeek: '本周发布', postedLastWeek: '上周', inWeekSection: '当周板块里的内容', elsewhere: '页面其他位置（关键词匹配）',
    scanNow: '扫描整个课程页', scanning: '扫描中 {done}/{total} · {course}', scannedAgo: '{ago}扫描', neverScanned: '还没扫描过', loginNeeded: '请先登录 SPeCTRUM 再扫描', justNow: '刚刚', minAgo: '{n} 分钟前', hAgo: '{n} 小时前',
    newBadge: '新', open: '打开', fromForum: '{name}', fromWeek: '当周板块', fromPage: '课程页',
    materials: '保存本周资料', materialsSub: '课件和 tutorial 存到 课程/第 {n} 周', materialsFound: '已匹配 {n} 个文件', materialsScan: '点击扫描并保存',
    routine: '一键本周流程', saveOnly: '只下载', status: '资料状态', gripTip: '拖动换位置 · 双击切换宽 / 窄',
    ai: 'AI 辅导', aiSub: '作业引导辅导 · 课件转笔记', aiTask: '作业辅导', aiNotes: '课件 → 笔记', aiMissing: 'AI 功能还没装好', aiBtn: 'AI',
    nextClass: '下一节课', noClass: '今天没有课了', takeAtt: '签到',
    tests: '测验 & 考试', testsSub: '即将到来', noTests: '没有即将到来的测验。',
    timetable: '课表', materialsTab: '课程资料', feed: '活动流', fullTab: '全屏', prefs: '设置',
    back: '← 本周主页', backGrid: '← 返回',
    alertTitle: '三天内', alertToday: '今天', alertTomorrow: '明天',
    disclaimer: '以上内容由插件从课程页面自动识别，无法保证百分百准确，请务必自己去原公告确认。', disclaimerShort: '自动识别 · 请自行确认'
  },
  bm: {
    week: 'Minggu {n}', semBreak: 'Cuti', today: 'Hari ini',
    tasks: 'Tugasan', tasksSub: 'Tamat minggu ini & selepas', thisWeek: 'Minggu ini', later: 'Selepas', noTasks: 'Tiada tugasan minggu ini atau selepas.',
    moreLater: '+{n} lagi', overdue: 'Lewat',
    notices: 'Pengumuman', noticesSub: 'Forum, seksyen minggu & teks halaman', noNotices: 'Tiada pengumuman minggu ini.',
    postedThisWeek: 'Minggu ini', postedLastWeek: 'Minggu lepas', inWeekSection: 'Dalam seksyen minggu ini', elsewhere: 'Lain-lain di halaman (kata kunci)',
    scanNow: 'Imbas seluruh halaman', scanning: 'Mengimbas {done}/{total} · {course}', scannedAgo: 'Diimbas {ago}', neverScanned: 'Belum diimbas', loginNeeded: 'Log masuk SPeCTRUM untuk mengimbas', justNow: 'baru tadi', minAgo: '{n} min lalu', hAgo: '{n} jam lalu',
    newBadge: 'BARU', open: 'Buka', fromForum: '{name}', fromWeek: 'Seksyen minggu', fromPage: 'Halaman kursus',
    materials: 'Simpan bahan minggu ini', materialsSub: 'Slaid & tutorial ke Kursus / Minggu {n}', materialsFound: '{n} fail sepadan', materialsScan: 'Tekan untuk imbas & simpan',
    routine: 'Simpan + nota sekali gus', saveOnly: 'Simpan sahaja', status: 'Status', gripTip: 'Seret untuk alih · dwiklik untuk lebar / sempit',
    ai: 'Tutor AI', aiSub: 'Bimbingan tugasan, slaid → nota', aiTask: 'Tutor tugasan', aiNotes: 'Slaid → nota', aiMissing: 'Ciri AI belum dipasang', aiBtn: 'AI',
    nextClass: 'Kelas seterusnya', noClass: 'Tiada kelas lagi hari ini', takeAtt: 'Ambil kehadiran',
    tests: 'Ujian & peperiksaan', testsSub: 'Akan datang', noTests: 'Tiada ujian akan datang.',
    timetable: 'Jadual', materialsTab: 'Bahan', feed: 'Suapan aktiviti', fullTab: 'Skrin penuh', prefs: 'Tetapan',
    back: '← Minggu ini', backGrid: '← Kembali',
    alertTitle: '3 hari lagi', alertToday: 'Hari ini', alertTomorrow: 'Esok',
    disclaimer: 'Dikesan secara automatik dari halaman kursus, tidak 100% tepat. Sila sahkan sendiri dengan notis asal.', disclaimerShort: 'Dikesan automatik · sila sahkan'
  }
};

let homeGridState = {
  on: true,
  view: 'grid',           // 'grid' | 'tasks' | 'tests' | 'notices' | 'overdue' | 'online'
  scan: null,             // last notice scan { ts, weekNum, items }
  scanning: false,
  scanText: '',
  scanAuthFailed: false,
  expanded: new Set(),
  showElsewhere: false,
  renderTimer: null,
  tileOrder: [],          // saved tile order (data-tile ids), chrome.storage.local homeGridTileOrder
  tileWidths: {},         // data-tile id -> 'wide' | 'narrow', chrome.storage.local homeGridTileWidths
  dragging: false
};
const HOME_GRID_ORDER_KEY = 'homeGridTileOrder';
const HOME_GRID_WIDTHS_KEY = 'homeGridTileWidths';

function homeGridT(key, params) {
  const lang = (typeof currentLang === 'string' && HOME_GRID_I18N[currentLang]) ? currentLang : 'en';
  let s = HOME_GRID_I18N[lang][key];
  if (s === undefined) s = HOME_GRID_I18N.en[key] || key;
  Object.keys(params || {}).forEach((k) => { s = s.split(`{${k}}`).join(String(params[k])); });
  return s;
}

function homeGridEsc(v) {
  return String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function homeGridIsActiveSurface() {
  return !(document.body && document.body.classList.contains('is-full-tab'));
}

function homeGridWeek() {
  const now = new Date();
  const info = (typeof popupGetUmAcademicInfo === 'function') ? popupGetUmAcademicInfo(now) : { weekNum: 1 };
  // In a break week the grid still shows this calendar week's dates (labelled "Break").
  if (typeof weeklyMatGetWeekRange === 'function' && !info.isBreak) return weeklyMatGetWeekRange(null, now);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);
  const n = parseInt(info.weekNum, 10) || 1;
  return { weekNum: n, currentWeek: n, start, end };
}

function homeGridOpenUrl(url) {
  if (!url) return;
  if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) chrome.tabs.create({ url });
  else window.open(url, '_blank', 'noopener');
}

function homeGridDateLabel(ms) {
  const lang = currentLang === 'zh' ? 'zh-CN' : (currentLang === 'bm' ? 'ms-MY' : 'en-GB');
  return new Date(ms).toLocaleString(lang, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
}

function homeGridAgo(ts) {
  const diff = Date.now() - ts;
  if (diff < 60000) return homeGridT('justNow');
  if (diff < 3600000) return homeGridT('minAgo', { n: Math.floor(diff / 60000) });
  return homeGridT('hAgo', { n: Math.floor(diff / 3600000) });
}

// --- Data -----------------------------------------------------------------------------------------

function homeGridDueMs(a) {
  let d = null;
  if (typeof resolveAssignmentDate === 'function') d = resolveAssignmentDate(a, new Date());
  if (!d && a.dueDate) d = new Date(a.dueDate);
  const ms = d ? new Date(d).getTime() : NaN;
  return Number.isFinite(ms) ? ms : null;
}

// Unsubmitted tasks ('tasks') or tests ('tests') due from this week's Monday on, soonest first.
function homeGridTaskList(kind) {
  const week = homeGridWeek();
  const list = (typeof assignmentsData !== 'undefined' && Array.isArray(assignmentsData)) ? assignmentsData : [];
  const seen = new Set();
  const out = [];
  list.forEach((a) => {
    if (!a || a.isNotice === true || a.isSubmitted) return;
    if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(a)) return;
    if (typeof isNonAssessmentItem === 'function' && isNonAssessmentItem(a)) return;
    const isTest = (typeof isTestActivity === 'function') ? isTestActivity(a) : /quiz|test|exam/i.test(a.title || '');
    if ((kind === 'tests') !== isTest) return;
    const key = String(a.id || `${a.courseId}|${a.title}`);
    if (seen.has(key)) return;
    seen.add(key);
    const dueMs = homeGridDueMs(a);
    if (dueMs === null || dueMs < week.start.getTime()) return;
    out.push({ a, dueMs, inWeek: dueMs <= week.end.getTime() });
  });
  out.sort((x, y) => x.dueMs - y.dueMs);
  return out;
}

// Synced forum notices merged with the whole-page scan, deduplicated by id.
function homeGridNotices() {
  const week = homeGridWeek();
  const lastWeekStart = week.start.getTime() - 7 * 86400000;
  const byId = new Map();
  const synced = (typeof announcementsData !== 'undefined' && Array.isArray(announcementsData)) ? announcementsData : [];
  synced.forEach((n) => { if (n && n.id) byId.set(n.id, Object.assign({ source: 'forum', sourceName: '' }, n)); });
  const scanItems = (homeGridState.scan && homeGridState.scan.weekNum === week.weekNum) ? homeGridState.scan.items : [];
  scanItems.forEach((n) => {
    const prev = byId.get(n.id);
    byId.set(n.id, prev ? Object.assign({}, n, prev, { sourceName: n.sourceName || prev.sourceName }) : n);
  });
  const thisWeek = [];
  const lastWeek = [];
  const inSection = [];
  const elsewhere = [];
  byId.forEach((n) => {
    if (n.source === 'week') inSection.push(n);
    else if (n.source === 'page') elsewhere.push(n);
    else if (n.timestamp >= week.start.getTime()) thisWeek.push(n);
    else if (n.timestamp >= lastWeekStart) lastWeek.push(n);
  });
  const byTime = (x, y) => (y.timestamp || 0) - (x.timestamp || 0);
  thisWeek.sort(byTime);
  lastWeek.sort(byTime);
  const byCourse = (x, y) => String(x.courseCode).localeCompare(String(y.courseCode));
  inSection.sort(byCourse);
  elsewhere.sort((x, y) => (y.firstSeen || 0) - (x.firstSeen || 0) || byCourse(x, y));
  return { thisWeek, lastWeek, inSection, elsewhere };
}

function homeGridIsNew(n) {
  if (n.unread) return true;
  const scan = homeGridState.scan;
  if (!n.firstSeen || !scan) return false;
  // Seen for the first time in a later scan than the very first one.
  const oldest = Math.min(...Object.values(scan.firstSeen || {}));
  return n.firstSeen > oldest && Date.now() - n.firstSeen < 3 * 86400000;
}

function homeGridCourses() {
  const all = (typeof coursesData !== 'undefined' && Array.isArray(coursesData)) ? coursesData : [];
  if (typeof filterCoursesByScope === 'function') return filterCoursesByScope(all, typeof courseScope !== 'undefined' ? courseScope : 'active');
  return all;
}

async function homeGridScanNotices() {
  if (homeGridState.scanning) return;
  const courses = homeGridCourses();
  if (!courses.length || typeof homeNoticeScanAll !== 'function') return;
  homeGridState.scanning = true;
  homeGridState.scanText = homeGridT('scanning', { done: 0, total: courses.length, course: '' });
  homeGridRender();
  try {
    const result = await homeNoticeScanAll(courses, homeGridWeek(), (done, total, course) => {
      homeGridState.scanText = homeGridT('scanning', { done, total, course });
      const el = document.getElementById('home-scan-status');
      if (el) el.textContent = homeGridState.scanText;
    });
    homeGridState.scanAuthFailed = !!result.authFailed;
    if (!result.authFailed) homeGridState.scan = result;
  } catch (e) {
    console.warn('[SPeCTRUM Pro] Home notice scan failed:', e);
  }
  homeGridState.scanning = false;
  homeGridRender();
}

// --- Next-3-days quiz / presentation ticker --------------------------------------------------------

const HOME_ALERT_RE = /\bquiz|\bkuiz|\btest\b|\bujian|presentation|pembentangan|\bpresent(?:ing)?\b|mid[\s-]?(?:sem|term)|\bexam|peperiksaan|小测|测验|测试|考试|演讲|展示|汇报|presentation/i;
const HOME_ALERT_DAYS = 3;

const HOME_WEEKDAYS = [
  // [Monday-based index, patterns]
  [0, ['monday', 'isnin', '周一', '星期一', '礼拜一']],
  [1, ['tuesday', 'selasa', '周二', '星期二', '礼拜二']],
  [2, ['wednesday', 'rabu', '周三', '星期三', '礼拜三']],
  [3, ['thursday', 'khamis', '周四', '星期四', '礼拜四']],
  [4, ['friday', 'jumaat', 'jumat', '周五', '星期五', '礼拜五']],
  [5, ['saturday', 'sabtu', '周六', '星期六', '礼拜六']],
  [6, ['sunday', 'ahad', '周日', '周天', '星期日', '星期天', '礼拜天', '礼拜日']]
];
const HOME_WEEKDAY_SHORT = { mon: 0, tue: 1, tues: 1, wed: 2, thu: 3, thur: 3, thurs: 3, fri: 4, sat: 5, sun: 6 };

// A weekday written relative to `base` (the day the notice was posted):
// "next week Tuesday" / "Selasa minggu depan" / "下周二" -> Tuesday of the following week;
// "this Friday" / "Jumaat ini" / "本周五" / "这周五" -> Friday of base's week (or the next one if passed);
// "next Friday" (ambiguous) and a bare "Friday" -> the nearest Friday after / on base.
function homeGridRelativeWeekday(text, base) {
  const lower = text.toLowerCase();
  const day0 = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const baseIdx = (day0.getDay() + 6) % 7;
  const monday = new Date(day0.getTime() - baseIdx * 86400000);
  const at = (idx, weekOffset) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + weekOffset * 7 + idx);
  let best = null;
  const consider = (pos, idx, mode) => {
    let d;
    if (mode === 'nextweek') d = at(idx, 1);
    else if (mode === 'this') d = idx >= baseIdx ? at(idx, 0) : at(idx, 1);
    else if (mode === 'next') d = idx > baseIdx ? at(idx, 0) : at(idx, 1);
    else d = idx >= baseIdx ? at(idx, 0) : at(idx, 1);
    if (!best || pos < best.pos) best = { pos, d };
  };
  HOME_WEEKDAYS.forEach(([idx, words]) => {
    words.forEach((w) => {
      const isZh = /[一-鿿]/.test(w);
      const re = isZh ? new RegExp(w, 'g') : new RegExp(`\\b${w}\\b`, 'g');
      let m;
      while ((m = re.exec(lower)) !== null) {
        const before = lower.slice(Math.max(0, m.index - 14), m.index);
        const after = lower.slice(m.index + w.length, m.index + w.length + 22);
        let mode = 'bare';
        if (isZh) {
          if (/(下|下个)\s*$/.test(before)) mode = 'nextweek';
          else if (/(本|这|這|这个)\s*$/.test(before)) mode = 'this';
        } else if (/next\s+week\s*(on\s+)?$|minggu\s+(depan|hadapan)\s*(hari\s+|pada\s+)?$/.test(before) || /^\s*,?\s*(of\s+)?next\s+week|^\s*minggu\s+(depan|hadapan)/.test(after)) {
          mode = 'nextweek';
        } else if (/^\s*(depan|hadapan)\b/.test(after)) {
          mode = 'next';
        } else if (/\bnext\s*$/.test(before)) mode = 'next';
        else if (/\b(this|coming)\s*$/.test(before) || /^\s*ini\b/.test(after)) mode = 'this';
        consider(m.index, idx, mode);
      }
    });
  });
  // Short English forms only with a qualifier ("next Tue", "this Thurs"), to avoid matching "sat" / "sun" as words.
  const shortRe = /\b(this|next|coming)\s+(mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)\b\.?/g;
  let m;
  while ((m = shortRe.exec(lower)) !== null) {
    consider(m.index, HOME_WEEKDAY_SHORT[m[2]], m[1] === 'next' ? 'next' : 'this');
  }
  return best ? best.d : null;
}

// A date the text mentions, read relative to `base` (the post date): a written date ("12 Dec", "12/12"),
// a relative weekday, or today / tomorrow.
function homeGridFindDate(text, base) {
  const ref = (base instanceof Date && !isNaN(base.getTime())) ? base : new Date();
  const day0 = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  if (typeof weeklyMatExtractDateRange === 'function') {
    const r = weeklyMatExtractDateRange(text, ref);
    if (r && r.start) return r.start;
  }
  const rel = homeGridRelativeWeekday(text, ref);
  if (rel) return rel;
  if (/\btomorrow\b|\besok\b|明天|明日/i.test(text)) return new Date(day0.getTime() + 86400000);
  if (/\btoday\b|\btonight\b|hari ini|malam ini|今天|今日|今晚/i.test(text)) return day0;
  return null;
}

// [{ key, course, title, ms }] for quizzes / tests / presentations from now to 3 days ahead.
function homeGridUpcomingAlerts() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const to = now.getTime() + HOME_ALERT_DAYS * 86400000;
  // The merged Tests list already dedupes Moodle, announcements and entries added by hand.
  if (typeof assessMergedList === 'function') {
    return assessMergedList()
      .filter((it) => {
        if (it.ms === null || it.ms < from || it.ms > to) return false;
        const d = new Date(it.ms);
        const dateOnly = d.getHours() === 0 && d.getMinutes() === 0;
        return dateOnly || it.ms >= now.getTime() - 3600000; // drop timed events that ended an hour ago
      })
      .map(it => ({ key: it.key, course: it.course, title: it.title, ms: it.ms }));
  }
  const out = new Map();
  const add = (course, title, ms) => {
    if (!Number.isFinite(ms) || ms < from || ms > to) return;
    const key = `${course}|${String(title).toLowerCase().slice(0, 60)}`;
    const prev = out.get(key);
    if (!prev || ms < prev.ms) out.set(key, { key, course, title, ms });
  };
  const list = (typeof assignmentsData !== 'undefined' && Array.isArray(assignmentsData)) ? assignmentsData : [];
  list.forEach((a) => {
    if (!a || a.isSubmitted) return;
    if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(a)) return;
    const isTest = (typeof isTestActivity === 'function') ? isTestActivity(a) : false;
    if (!isTest && !HOME_ALERT_RE.test(a.title || '')) return;
    const ms = homeGridDueMs(a);
    if (ms !== null && ms >= now.getTime()) add(a.courseCode || a.courseName || '', a.title || '', ms);
  });
  const n = homeGridNotices();
  [].concat(n.thisWeek, n.lastWeek, n.inSection).forEach((it) => {
    const text = `${it.title || ''}\n${it.text || ''}`;
    if (!HOME_ALERT_RE.test(text)) return;
    let d = it.examDate ? new Date(it.examDate) : null;
    if (!d || isNaN(d.getTime())) d = homeGridFindDate(text, new Date(it.timestamp || it.firstSeen || Date.now()));
    if (d) add(it.courseCode || '', it.title || '', d.getTime());
  });
  return Array.from(out.values()).sort((x, y) => x.ms - y.ms);
}

function homeGridAlertWhen(ms) {
  const now = new Date();
  const day = Math.round((new Date(new Date(ms).toDateString()) - new Date(now.toDateString())) / 86400000);
  const d = new Date(ms);
  const hasTime = d.getHours() !== 0 || d.getMinutes() !== 0;
  const time = hasTime ? ` ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '';
  if (day === 0) return homeGridT('alertToday') + time;
  if (day === 1) return homeGridT('alertTomorrow') + time;
  const lang = currentLang === 'zh' ? 'zh-CN' : (currentLang === 'bm' ? 'ms-MY' : 'en-GB');
  return d.toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'short' }) + time;
}

function homeGridRenderTicker() {
  const el = document.getElementById('home-alert-ticker');
  if (!el) return;
  const alerts = homeGridIsActiveSurface() ? homeGridUpcomingAlerts() : [];
  if (!alerts.length) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  const items = alerts.map(a => `<span class="home-ticker-item"><b>${homeGridEsc(a.course)}</b> ${homeGridEsc(a.title)} · <em>${homeGridEsc(homeGridAlertWhen(a.ms))}</em></span>`).join('');
  const sig = alerts.map(a => a.key + a.ms).join('|') + currentLang;
  if (el.dataset.sig === sig && !el.hidden) return; // keep the scroll animation running
  el.dataset.sig = sig;
  el.hidden = false;
  el.style.setProperty('--ticker-duration', `${Math.max(12, alerts.length * 7)}s`);
  el.title = homeGridT('disclaimer');
  el.innerHTML = `<span class="home-ticker-badge">⚠️ ${homeGridEsc(homeGridT('alertTitle'))} · ${alerts.length}</span>
    <div class="home-ticker-viewport"><div class="home-ticker-track">${items}${items}</div></div>
    <span class="home-ticker-note">${homeGridEsc(homeGridT('disclaimerShort'))}</span>`;
}

// --- Rendering ------------------------------------------------------------------------------------

function homeGridTaskRow(item) {
  const a = item.a;
  const now = Date.now();
  const late = item.dueMs < now;
  const cd = (typeof duFormatCountdown === 'function') ? duFormatCountdown(item.dueMs, now) : { text: '', tone: 'plain' };
  const aiBtn = (typeof aiTutorOpen === 'function' && a.id)
    ? `<button type="button" class="home-row-ai" data-ai-tutor="${homeGridEsc(a.id)}" title="${homeGridEsc(homeGridT('ai'))}">${homeGridEsc(homeGridT('aiBtn'))}</button>` : '';
  return `<div class="home-row${late ? ' is-late' : ''}" data-open-url="${homeGridEsc(a.url || '')}">
    <span class="home-row-chip">${homeGridEsc(a.courseCode || a.courseName || '')}</span>
    <div class="home-row-main">
      <div class="home-row-title">${homeGridEsc(a.title || '')}</div>
      <div class="home-row-meta">${homeGridEsc(homeGridDateLabel(item.dueMs))}${cd.text ? ` · <span class="home-tone-${homeGridEsc(cd.tone)}">${homeGridEsc(late ? homeGridT('overdue') : cd.text)}</span>` : ''}</div>
    </div>${aiBtn}
  </div>`;
}

function homeGridNoticeRow(n) {
  const isForum = n.source === 'forum' || !n.source;
  const from = isForum ? homeGridT('fromForum', { name: n.sourceName || 'Forum' }) : (n.source === 'week' ? homeGridT('fromWeek') : homeGridT('fromPage'));
  const when = n.timestamp ? homeGridDateLabel(n.timestamp) : (n.sectionName || '');
  const isOpen = homeGridState.expanded.has(n.id);
  const body = (!isForum && isOpen && n.text)
    ? `<div class="home-row-body">${homeGridEsc(n.text).replace(/\n/g, '<br>')}<button type="button" class="home-link-btn" data-open-url="${homeGridEsc(n.discussUrl || '')}">${homeGridEsc(homeGridT('open'))} ↗</button></div>` : '';
  return `<div class="home-row home-notice-row" data-notice-id="${homeGridEsc(n.id)}">
    <span class="home-row-chip">${homeGridEsc(n.courseCode || '')}</span>
    <div class="home-row-main">
      <div class="home-row-title">${homeGridIsNew(n) ? `<span class="home-new">${homeGridEsc(homeGridT('newBadge'))}</span>` : ''}${homeGridEsc(n.title || '')}${typeof assessHubNoticeTag === 'function' ? assessHubNoticeTag(n.id) : ''}</div>
      <div class="home-row-meta">${homeGridEsc(from)}${when ? ` · ${homeGridEsc(when)}` : ''}</div>
      ${body}
    </div>
  </div>`;
}

function homeGridScanStatus() {
  if (homeGridState.scanning) return homeGridState.scanText;
  if (homeGridState.scanAuthFailed) return homeGridT('loginNeeded');
  if (homeGridState.scan && homeGridState.scan.ts) return homeGridT('scannedAgo', { ago: homeGridAgo(homeGridState.scan.ts) });
  return homeGridT('neverScanned');
}

function homeGridHeaderHtml(week) {
  const info = (typeof popupGetUmAcademicInfo === 'function') ? popupGetUmAcademicInfo(new Date()) : null;
  const lang = currentLang === 'zh' ? 'zh-CN' : (currentLang === 'bm' ? 'ms-MY' : 'en-GB');
  const fmt = d => d.toLocaleDateString(lang, { day: 'numeric', month: 'short' });
  return `<div class="home-week-header">
    <div class="home-week-title">${info && info.isBreak ? `${homeGridEsc(homeGridT('semBreak'))} <span class="home-week-break-after">· ${homeGridEsc(homeGridT('week', { n: week.weekNum }))} ✓</span>` : homeGridEsc(homeGridT('week', { n: week.weekNum }))}</div>
    <div class="home-week-sub">${info && info.semName ? `${homeGridEsc(info.semName)} · ` : ''}${homeGridEsc(fmt(week.start))} – ${homeGridEsc(fmt(week.end))}</div>
  </div>`;
}

function homeGridNextClassHtml() {
  const card = document.getElementById('hero-next-class-card');
  const get = id => { const el = document.getElementById(id); return el ? el.textContent.trim() : ''; };
  const hasClass = card && card.style.display !== 'none' && get('hero-course-code') && get('hero-course-code') !== '--';
  if (!hasClass) {
    return `<div class="home-tile-desc">${homeGridEsc(homeGridT('noClass'))}</div>`;
  }
  return `<div class="home-class-pill">${homeGridEsc(get('hero-status-pill'))}</div>
    <div class="home-class-code">${homeGridEsc(get('hero-course-code'))} <span>${homeGridEsc(get('hero-course-type'))}</span></div>
    <div class="home-tile-desc">${homeGridEsc(get('hero-course-name'))}</div>
    <div class="home-tile-desc">${homeGridEsc(get('hero-course-time'))} · ${homeGridEsc(get('hero-course-venue'))} · ${homeGridEsc(get('hero-course-countdown'))}</div>
    <button type="button" class="home-tile-btn" data-home-action="attendance">${homeGridEsc(homeGridT('takeAtt'))}</button>`;
}

function homeGridMaterialsCount(week) {
  try {
    if (typeof weeklyMatFindWeekFiles !== 'function' || typeof weeklyMatCourses !== 'function') return null;
    const courses = weeklyMatCourses();
    if (!courses.some(c => c.loaded && Array.isArray(c.sections) && c.sections.length)) return null;
    return weeklyMatFindWeekFiles(courses, week).length;
  } catch (e) {
    return null;
  }
}

function homeGridGridHtml() {
  const week = homeGridWeek();
  const tasks = homeGridTaskList('tasks');
  const tests = homeGridTaskList('tests');
  const weekTasks = tasks.filter(x => x.inWeek);
  const notices = homeGridNotices();
  const noticeTop = notices.thisWeek.concat(notices.inSection);
  const matCount = homeGridMaterialsCount(week);
  const aiReady = typeof aiTutorOpen === 'function';
  const preview = (rows, max) => rows.slice(0, max).map(r => `<li>${r}</li>`).join('');

  const taskPreview = preview(tasks.map(x => `<span class="home-mini-chip">${homeGridEsc(x.a.courseCode || '')}</span>${homeGridEsc(x.a.title || '')}<em>${homeGridEsc(homeGridDateLabel(x.dueMs))}</em>`), 4);
  const noticePreview = preview(noticeTop.map(n => `<span class="home-mini-chip">${homeGridEsc(n.courseCode || '')}</span>${homeGridEsc(n.title || '')}`), 3);
  // Tests tile: the merged list (Moodle + announcements + added by hand) when the hub is loaded.
  const hub = typeof assessHubPreviewHtml === 'function' ? assessHubPreviewHtml(3) : null;
  const testCount = hub ? hub.count : tests.length;
  const testPreview = hub ? hub.html : preview(tests.map(x => `<span class="home-mini-chip">${homeGridEsc(x.a.courseCode || '')}</span>${homeGridEsc(x.a.title || '')}<em>${homeGridEsc(homeGridDateLabel(x.dueMs))}</em>`), 2);

  return `${homeGridHeaderHtml(week)}
  <div class="home-tiles">
    <section class="home-tile home-tile-tasks home-tile-wide" data-tile="tasks" draggable="true" data-home-open="tasks" tabindex="0">
      <div class="home-tile-head"><span class="home-tile-icon">📝</span><span class="home-tile-name">${homeGridEsc(homeGridT('tasks'))}</span><span class="home-tile-count">${weekTasks.length}</span></div>
      <div class="home-tile-desc">${homeGridEsc(homeGridT('tasksSub'))}${tasks.length > weekTasks.length ? ` · ${homeGridEsc(homeGridT('moreLater', { n: tasks.length - weekTasks.length }))}` : ''}</div>
      ${tasks.length ? `<ul class="home-mini-list">${taskPreview}</ul>` : `<div class="home-empty">${homeGridEsc(homeGridT('noTasks'))}</div>`}
    </section>
    <section class="home-tile home-tile-notices home-tile-wide" data-tile="notices" draggable="true" data-home-open="notices" tabindex="0">
      <div class="home-tile-head"><span class="home-tile-icon">📣</span><span class="home-tile-name">${homeGridEsc(homeGridT('notices'))}</span><span class="home-tile-count">${noticeTop.length}</span></div>
      <div class="home-tile-desc">${homeGridEsc(homeGridT('noticesSub'))} · <span id="home-scan-status">${homeGridEsc(homeGridScanStatus())}</span></div>
      ${noticeTop.length ? `<ul class="home-mini-list">${noticePreview}</ul>` : `<div class="home-empty">${homeGridEsc(homeGridT('noNotices'))}</div>`}
    </section>
    <section class="home-tile home-tile-materials" data-tile="materials" draggable="true" data-home-action="materials" tabindex="0">
      <div class="home-tile-head"><span class="home-tile-icon">📥</span><span class="home-tile-name">${homeGridEsc(homeGridT('materials'))}</span></div>
      <div class="home-tile-desc">${homeGridEsc(homeGridT('materialsSub', { n: String(week.weekNum).padStart(2, '0') }))}</div>
      <div class="home-tile-foot">${homeGridEsc(matCount === null ? homeGridT('materialsScan') : homeGridT('materialsFound', { n: matCount }))}</div>
      ${typeof weeklyRoutineOpen === 'function' ? `<div class="home-tile-btns"><button type="button" class="home-tile-btn home-tile-btn-primary" data-home-action="routine">⚡ ${homeGridEsc(homeGridT('routine'))}</button><button type="button" class="home-tile-btn" data-home-action="materials">${homeGridEsc(homeGridT('saveOnly'))}</button>${typeof matStatusOpen === 'function' ? `<button type="button" class="home-tile-btn" data-home-action="mat-status">📊 ${homeGridEsc(homeGridT('status'))}</button>` : ''}</div>` : ''}
    </section>
    <section class="home-tile home-tile-ai" data-tile="ai" draggable="true" ${aiReady ? 'data-home-action="ai"' : ''} tabindex="0">
      <div class="home-tile-head"><span class="home-tile-icon">✨</span><span class="home-tile-name">${homeGridEsc(homeGridT('ai'))}</span></div>
      <div class="home-tile-desc">${homeGridEsc(aiReady ? homeGridT('aiSub') : homeGridT('aiMissing'))}</div>
      ${aiReady ? `<div class="home-tile-btns"><button type="button" class="home-tile-btn" data-home-action="ai">${homeGridEsc(homeGridT('aiTask'))}</button>${typeof aiNotesOpen === 'function' ? `<button type="button" class="home-tile-btn" data-home-action="ai-notes">${homeGridEsc(homeGridT('aiNotes'))}</button>` : ''}</div>` : ''}
    </section>
    <section class="home-tile home-tile-class" data-tile="class" draggable="true" data-home-action="feed" tabindex="0">
      <div class="home-tile-head"><span class="home-tile-icon">🕘</span><span class="home-tile-name">${homeGridEsc(homeGridT('nextClass'))}</span></div>
      ${homeGridNextClassHtml()}
    </section>
    <section class="home-tile home-tile-tests" data-tile="tests" draggable="true" data-home-open="tests" tabindex="0">
      <div class="home-tile-head"><span class="home-tile-icon">🧪</span><span class="home-tile-name">${homeGridEsc(homeGridT('tests'))}</span><span class="home-tile-count">${testCount}</span></div>
      ${testCount ? `<ul class="home-mini-list">${testPreview}</ul>` : `<div class="home-empty">${homeGridEsc(homeGridT('noTests'))}</div>`}
    </section>
    ${typeof overdueTileHtml === 'function' ? overdueTileHtml() : ''}
    ${typeof onlineTileHtml === 'function' ? onlineTileHtml() : ''}
    <div class="home-shortcuts" data-tile="shortcuts" draggable="true">
      <button type="button" class="home-shortcut" data-home-action="timetable">🗓️<span>${homeGridEsc(homeGridT('timetable'))}</span></button>
      <button type="button" class="home-shortcut" data-home-action="materials-tab">📚<span>${homeGridEsc(homeGridT('materialsTab'))}</span></button>
      <button type="button" class="home-shortcut" data-home-action="feed">📋<span>${homeGridEsc(homeGridT('feed'))}</span></button>
      <button type="button" class="home-shortcut" data-home-action="fulltab">🖥️<span>${homeGridEsc(homeGridT('fullTab'))}</span></button>
    </div>
  </div>`;
}

function homeGridDetailHtml(view) {
  const head = title => `<div class="home-detail-head"><button type="button" class="home-back-btn" data-home-open="grid">${homeGridEsc(homeGridT('backGrid'))}</button><span class="home-detail-title">${homeGridEsc(title)}</span></div>`;
  const group = (label, rows) => rows.length ? `<div class="home-group-label">${homeGridEsc(label)} · ${rows.length}</div>${rows.join('')}` : '';
  if (view === 'tests' && typeof assessHubDetailHtml === 'function') {
    return `${head(homeGridT('tests'))}${assessHubDetailHtml()}`;
  }
  if (view === 'overdue' && typeof overdueDetailHtml === 'function') {
    return `${head(typeof overdueTileT === 'function' ? overdueTileT('title') : 'Overdue')}${overdueDetailHtml()}`;
  }
  if (view === 'online' && typeof onlineDetailHtml === 'function') {
    return `${head(typeof onlineTileT === 'function' ? onlineTileT('title') : 'Online classes')}${onlineDetailHtml()}`;
  }
  if (view === 'tasks' || view === 'tests') {
    const list = homeGridTaskList(view);
    const empty = `<div class="home-empty">${homeGridEsc(homeGridT(view === 'tasks' ? 'noTasks' : 'noTests'))}</div>`;
    return `${head(homeGridT(view))}${list.length ? group(homeGridT('thisWeek'), list.filter(x => x.inWeek).map(homeGridTaskRow)) + group(homeGridT('later'), list.filter(x => !x.inWeek).map(homeGridTaskRow)) : empty}`;
  }
  const n = homeGridNotices();
  const scanBar = `<div class="home-scan-bar"><span id="home-scan-status">${homeGridEsc(homeGridScanStatus())}</span><button type="button" class="home-tile-btn" data-home-action="scan" ${homeGridState.scanning ? 'disabled' : ''}>${homeGridEsc(homeGridT('scanNow'))}</button></div>`;
  const total = n.thisWeek.length + n.lastWeek.length + n.inSection.length;
  const elsewhere = n.elsewhere.length
    ? `<button type="button" class="home-group-label home-group-toggle" data-home-action="toggle-elsewhere">${homeGridState.showElsewhere ? '▾' : '▸'} ${homeGridEsc(homeGridT('elsewhere'))} · ${n.elsewhere.length}</button>${homeGridState.showElsewhere ? n.elsewhere.map(homeGridNoticeRow).join('') : ''}` : '';
  const disclaimer = `<div class="home-disclaimer">ⓘ ${homeGridEsc(homeGridT('disclaimer'))}</div>`;
  return `${head(homeGridT('notices'))}${disclaimer}${scanBar}
    ${group(homeGridT('postedThisWeek'), n.thisWeek.map(homeGridNoticeRow))}
    ${group(homeGridT('inWeekSection'), n.inSection.map(homeGridNoticeRow))}
    ${group(homeGridT('postedLastWeek'), n.lastWeek.map(homeGridNoticeRow))}
    ${total ? '' : `<div class="home-empty">${homeGridEsc(homeGridT('noNotices'))}</div>`}
    ${elsewhere}`;
}

function homeGridRender() {
  const root = document.getElementById('home-week-grid');
  const stream = document.getElementById('popup-cards-stream');
  if (!root || !stream) return;
  const on = homeGridState.on && homeGridIsActiveSurface();
  stream.classList.toggle('home-grid-on', on);
  const back = document.getElementById('home-back-pill');
  if (back) back.textContent = homeGridT('back');
  homeGridRenderTicker();
  if (!on || homeGridState.dragging) return;
  const scrollTop = stream.scrollTop;
  root.innerHTML = homeGridState.view === 'grid' ? homeGridGridHtml() : homeGridDetailHtml(homeGridState.view);
  homeGridApplyOrder(root);
  stream.scrollTop = scrollTop;
}

// --- Drag to reorder tiles --------------------------------------------------------------------------

const HOME_GRID_GRIP_SVG = '<svg viewBox="0 0 10 16" width="10" height="16" fill="currentColor" aria-hidden="true"><circle cx="2.5" cy="3" r="1.4"/><circle cx="7.5" cy="3" r="1.4"/><circle cx="2.5" cy="8" r="1.4"/><circle cx="7.5" cy="8" r="1.4"/><circle cx="2.5" cy="13" r="1.4"/><circle cx="7.5" cy="13" r="1.4"/></svg>';

// Six-dot grip on the right of every draggable tile.
function homeGridAddGrips(box) {
  box.querySelectorAll(':scope > [data-tile]').forEach((tile) => {
    if (tile.querySelector('.home-grip')) return;
    const grip = document.createElement('span');
    grip.className = 'home-grip';
    grip.innerHTML = HOME_GRID_GRIP_SVG;
    grip.title = homeGridT('gripTip');
    const head = tile.querySelector('.home-tile-head');
    if (head) head.appendChild(grip);
    else { grip.classList.add('home-grip-float'); tile.appendChild(grip); }
  });
}

function homeGridApplyOrder(root) {
  const box = root.querySelector('.home-tiles');
  if (box) homeGridAddGrips(box);
  if (box) homeGridApplyWidths(box);
  if (!box || !homeGridState.tileOrder.length) return;
  const rank = id => { const i = homeGridState.tileOrder.indexOf(id); return i < 0 ? 999 : i; };
  Array.from(box.querySelectorAll(':scope > [data-tile]'))
    .sort((a, b) => rank(a.dataset.tile) - rank(b.dataset.tile))
    .forEach(el => box.appendChild(el));
}

// Wide = full row, narrow = half row. Tiles remember the user's choice; the rest keep their default.
function homeGridApplyWidths(box) {
  box.querySelectorAll(':scope > .home-tile[data-tile]').forEach((tile) => {
    if (!tile.dataset.defaultWide) tile.dataset.defaultWide = tile.classList.contains('home-tile-wide') ? '1' : '0';
    const pref = homeGridState.tileWidths[tile.dataset.tile];
    const wide = pref ? pref === 'wide' : tile.dataset.defaultWide === '1';
    tile.classList.toggle('home-tile-wide', wide);
  });
}

function homeGridToggleWidth(tile) {
  if (!tile || !tile.classList.contains('home-tile')) return;
  const wide = !tile.classList.contains('home-tile-wide');
  homeGridState.tileWidths[tile.dataset.tile] = wide ? 'wide' : 'narrow';
  tile.classList.toggle('home-tile-wide', wide);
  try { chrome.storage.local.set({ [HOME_GRID_WIDTHS_KEY]: homeGridState.tileWidths }); } catch (e) {}
}

// "Restore default layout" in the More menu: original tile order and widths.
function homeGridResetLayout() {
  homeGridState.tileOrder = [];
  homeGridState.tileWidths = {};
  try { chrome.storage.local.remove([HOME_GRID_ORDER_KEY, HOME_GRID_WIDTHS_KEY]); } catch (e) {}
  homeGridState.view = 'grid';
  homeGridRender();
}

function homeGridSaveOrder(box) {
  homeGridState.tileOrder = Array.from(box.querySelectorAll(':scope > [data-tile]')).map(el => el.dataset.tile);
  try { chrome.storage.local.set({ [HOME_GRID_ORDER_KEY]: homeGridState.tileOrder }); } catch (e) {}
}

function homeGridBindDrag(root) {
  let dragEl = null;
  root.addEventListener('dragstart', (e) => {
    const tile = e.target.closest && e.target.closest('.home-tiles > [data-tile]');
    if (!tile) return;
    dragEl = tile;
    homeGridState.dragging = true;
    tile.classList.add('is-dragging');
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', tile.dataset.tile); } catch (err) {}
  });
  root.addEventListener('dragover', (e) => {
    if (!dragEl) return;
    const over = e.target.closest && e.target.closest('.home-tiles > [data-tile]');
    e.preventDefault();
    if (!over || over === dragEl) return;
    const r = over.getBoundingClientRect();
    // Wide tiles: compare vertically; narrow tiles side by side: compare horizontally.
    const wide = r.width > dragEl.parentElement.getBoundingClientRect().width * 0.75;
    const after = wide ? (e.clientY > r.top + r.height / 2) : (e.clientX > r.left + r.width / 2);
    over.parentElement.insertBefore(dragEl, after ? over.nextSibling : over);
  });
  const finish = () => {
    if (!dragEl) return;
    dragEl.classList.remove('is-dragging');
    homeGridSaveOrder(dragEl.parentElement);
    dragEl = null;
    homeGridState.dragging = false;
  };
  root.addEventListener('drop', (e) => { if (dragEl) { e.preventDefault(); finish(); } });
  root.addEventListener('dragend', finish);
}

function homeGridScheduleRender() {
  clearTimeout(homeGridState.renderTimer);
  homeGridState.renderTimer = setTimeout(homeGridRender, 120);
}

function homeGridSetOn(on) {
  homeGridState.on = on;
  if (on) homeGridState.view = 'grid';
  homeGridRender();
  const stream = document.getElementById('popup-cards-stream');
  if (stream) stream.scrollTop = 0;
}

// --- Actions --------------------------------------------------------------------------------------

function homeGridAction(action, el) {
  switch (action) {
    case 'materials':
      if (typeof weeklyMatOpenDialog === 'function') weeklyMatOpenDialog();
      break;
    case 'ai':
      if (typeof aiTutorOpen === 'function') aiTutorOpen();
      break;
    case 'ai-notes':
      if (typeof aiNotesOpen === 'function') aiNotesOpen();
      break;
    case 'routine':
      if (typeof weeklyRoutineOpen === 'function') weeklyRoutineOpen();
      break;
    case 'mat-status':
      if (typeof matStatusOpen === 'function') matStatusOpen();
      break;
    case 'attendance': {
      const btn = document.getElementById('btn-hero-attendance');
      if (btn) btn.click();
      break;
    }
    case 'timetable':
      if (typeof switchTab === 'function') switchTab('tab-timetable');
      break;
    case 'materials-tab':
      if (typeof switchTab === 'function') switchTab('tab-materials');
      break;
    case 'fulltab': {
      const btn = document.getElementById('btn-open-tab');
      if (btn) btn.click();
      break;
    }
    case 'feed':
      homeGridSetOn(false);
      break;
    case 'scan':
      homeGridScanNotices();
      break;
    case 'toggle-elsewhere':
      homeGridState.showElsewhere = !homeGridState.showElsewhere;
      homeGridRender();
      break;
    default:
      if (action.startsWith('assess-') && typeof assessHubAction === 'function') assessHubAction(action, el);
      else if (action.startsWith('overdue-') && typeof overdueTileAction === 'function') overdueTileAction(action, el);
      else if (action.startsWith('online-') && typeof onlineTileAction === 'function') onlineTileAction(action, el);
      break;
  }
}

function homeGridOnClick(e) {
  const t = e.target;
  if (!t.closest) return;
  if (t.closest('[data-ai-tutor]')) return; // handled by the AI tutor's own listener
  const actionEl = t.closest('[data-home-action]');
  if (actionEl) {
    e.stopPropagation();
    homeGridAction(actionEl.getAttribute('data-home-action'), actionEl);
    return;
  }
  const openEl = t.closest('[data-home-open]');
  if (openEl) {
    homeGridState.view = openEl.getAttribute('data-home-open');
    homeGridRender();
    const stream = document.getElementById('popup-cards-stream');
    if (stream) stream.scrollTop = 0;
    return;
  }
  const urlEl = t.closest('[data-open-url]');
  if (urlEl && urlEl.getAttribute('data-open-url')) {
    homeGridOpenUrl(urlEl.getAttribute('data-open-url'));
    return;
  }
  const noticeEl = t.closest('[data-notice-id]');
  if (noticeEl) {
    const id = noticeEl.getAttribute('data-notice-id');
    const all = homeGridNotices();
    const n = [].concat(all.thisWeek, all.lastWeek, all.inSection, all.elsewhere).find(x => x.id === id);
    if (!n) return;
    if ((n.source === 'forum' || !n.source) && typeof openAnnouncementModal === 'function') {
      openAnnouncementModal(n);
    } else if (n.text) {
      if (homeGridState.expanded.has(id)) homeGridState.expanded.delete(id);
      else homeGridState.expanded.add(id);
      homeGridRender();
    } else {
      homeGridOpenUrl(n.discussUrl);
    }
  }
}

// --- Setup ----------------------------------------------------------------------------------------

function homeGridMount() {
  const stream = document.getElementById('popup-cards-stream');
  if (!stream || document.getElementById('home-week-grid')) return;
  const back = document.createElement('button');
  back.type = 'button';
  back.id = 'home-back-pill';
  back.className = 'home-back-pill';
  back.addEventListener('click', () => homeGridSetOn(true));
  const root = document.createElement('div');
  root.id = 'home-week-grid';
  root.className = 'home-week-grid';
  root.addEventListener('click', homeGridOnClick);
  root.addEventListener('dblclick', (e) => {
    const grip = e.target.closest && e.target.closest('.home-grip');
    if (!grip) return;
    e.preventDefault();
    e.stopPropagation();
    homeGridToggleWidth(grip.closest('.home-tiles > [data-tile]'));
  });
  homeGridBindDrag(root);
  try {
    chrome.storage.local.get([HOME_GRID_ORDER_KEY, HOME_GRID_WIDTHS_KEY], (r) => {
      if (Array.isArray(r && r[HOME_GRID_ORDER_KEY])) homeGridState.tileOrder = r[HOME_GRID_ORDER_KEY];
      if (r && r[HOME_GRID_WIDTHS_KEY] && typeof r[HOME_GRID_WIDTHS_KEY] === 'object') homeGridState.tileWidths = r[HOME_GRID_WIDTHS_KEY];
      homeGridRender();
    });
  } catch (e) {}
  root.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('home-tile')) {
      e.preventDefault();
      e.target.click();
    }
  });
  stream.insertBefore(back, stream.firstChild);
  stream.insertBefore(root, stream.firstChild);

  // Quiz / presentation ticker on top of everything; a click opens the announcements view.
  const ticker = document.createElement('div');
  ticker.id = 'home-alert-ticker';
  ticker.className = 'home-ticker';
  ticker.hidden = true;
  ticker.setAttribute('role', 'button');
  ticker.tabIndex = 0;
  const openNotices = () => {
    homeGridState.on = true;
    homeGridState.view = 'notices';
    homeGridRender();
    stream.scrollTop = 0;
  };
  ticker.addEventListener('click', openNotices);
  ticker.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openNotices(); } });
  stream.insertBefore(ticker, stream.firstChild);

  // Picking a day, a filter or a course on the left means "show me the cards": leave the grid.
  const leaveOn = ['mini-cal-days-grid', 'rail-docked-filters', 'course-filter-matrix', 'rail-monograms-list', 'btn-sidebar-mode-courses'];
  leaveOn.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', () => { if (homeGridState.on) homeGridSetOn(false); }, true);
  });
  const calBtn = document.getElementById('btn-sidebar-mode-calendar');
  if (calBtn) calBtn.addEventListener('click', () => homeGridSetOn(true));

  // Re-render when the activity lists change (sync, cache load) or the hero card updates.
  const observer = new MutationObserver(homeGridScheduleRender);
  ['assignments-list', 'announcements-list', 'tests-list'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) observer.observe(el, { childList: true });
  });
  const hero = document.getElementById('hero-next-class-card');
  if (hero) observer.observe(hero, { attributes: true, attributeFilter: ['style'] });
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('[data-lang]')) setTimeout(homeGridRender, 60);
  });
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === 'LANGUAGE_CHANGED') setTimeout(homeGridRender, 60);
    });
  }
  setInterval(() => { if (homeGridState.on && homeGridState.view === 'grid') homeGridRender(); else homeGridRenderTicker(); }, 60000);

  homeGridRender();
  homeGridLoadScan();
}

// Show the last scan at once, then rescan if it is older than 4 hours or from another week.
async function homeGridLoadScan() {
  if (typeof homeNoticeLoadCache !== 'function') return;
  homeGridState.scan = await homeNoticeLoadCache();
  homeGridRender();
  const week = homeGridWeek();
  const stale = !homeGridState.scan || homeGridState.scan.weekNum !== week.weekNum || (Date.now() - homeGridState.scan.ts) > 4 * 3600000;
  if (!stale) return;
  // Courses arrive from the cache shortly after boot.
  for (let i = 0; i < 20 && homeGridCourses().length === 0; i++) {
    await new Promise(r => setTimeout(r, 500));
  }
  if (homeGridCourses().length) homeGridScanNotices();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setTimeout(homeGridMount, 0));
} else {
  homeGridMount();
}
