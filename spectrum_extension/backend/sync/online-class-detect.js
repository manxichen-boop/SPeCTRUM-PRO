// Online-class detection for this week's timetable.
// A class is online only when something says so: a notice / forum post / course-page label of that
// course that mentions online, Zoom, Google Meet, Teams, Webex, 线上, 网课, dalam talian, kelas maya
// or carries a meeting link, and whose dates (a date, a weekday, "Week N", "this week", "until further
// notice"...) cover that class; or the class venue itself is Zoom / online. Everything else defaults to
// in-person. A later notice wins over an earlier one, a manual override (chrome.storage.local
// `onlineClassOverrides`) wins over everything. Forum post bodies are fetched once and cached in
// `onlineClassNoticeBodies`. UI: frontend/activities/online-class-tile.js.
// The parsing functions are pure (no DOM, no chrome.*), so they can be tested in node.
'use strict';

const ONLINE_CLASS_OVERRIDES_KEY = 'onlineClassOverrides';
const ONLINE_CLASS_BODIES_KEY = 'onlineClassNoticeBodies';
const ONLINE_CLASS_BODY_DAYS = 14;       // only forum posts this recent are opened
const ONLINE_CLASS_BODY_MAX_FETCH = 20;  // per refresh
const ONLINE_CLASS_DAY_MS = 86400000;

const ONLINE_CLASS_LINK_RE = /https?:\/\/[^\s<>"')\]]*(?:zoom\.us\/(?:j|my|w|s)\/|meet\.google\.com\/|teams\.microsoft\.com\/l\/meetup-join|teams\.live\.com\/meet|webex\.com\/(?:meet|join|[\w.-]*j\.php|[\w-]+\/j\.php))[^\s<>"')\]]*/i;
const ONLINE_CLASS_ONLINE_RE = /\bonline\b|\bzoom\b|google\s*meet|\bg-?meet\b|microsoft\s+teams|\bms\s*teams\b|(?:via|on|through|using|in)\s+teams\b|\bteams\s+(?:meeting|link|session|class)|\bwebex\b|virtual(?:ly)?\s+(?:class|lecture|tutorial|session|meeting)|\bvirtually\b|dalam\s+talian|atas\s+talian|secara\s+maya|kelas\s+maya|线上|網課|网课|在线(?:上课|授课|课程|教学|讲课)|网上(?:上课|授课)|远程(?:上课|授课)/i;
// "online" that is not about where the class happens.
const ONLINE_CLASS_NOISE_RE = /(?:submit(?:ted|ting)?|submission|hantar|upload(?:ed)?)\s+(?:it\s+|your\s+\w+\s+)?(?:online|dalam\s+talian)|online\s+(?:submission|quiz|test|exam|assessment|form|survey|resources?|materials?|notes?|portal|system|registration)|(?:quiz|test|exam|kuiz|ujian)\s+(?:will\s+be\s+)?(?:conducted\s+|held\s+)?(?:online|dalam\s+talian)|线上(?:提交|测验|考试|问卷)|在线(?:提交|测验|考试)/gi;
const ONLINE_CLASS_CONTEXT_RE = /class|lecture|tutorial|\blab\b|practical|session|meeting|kelas|kuliah|amali|pertemuan|上课|课程|课堂|讲座|讲课|辅导|实验课|课/i;
const ONLINE_CLASS_OFFLINE_RE = /physical(?:ly)?\s+(?:class|lecture|tutorial|session|meeting)|face[\s-]?to[\s-]?face|\bf2f\b|in[\s-]person|back\s+to\s+(?:physical|campus|the\s+classroom|class(?:room)?)|resume\s+(?:physical|face)|secara\s+fizikal|kelas\s+fizikal|bersemuka|线下|面授|回到教室|恢复(?:线下|面授)/i;
const ONLINE_CLASS_RETURN_RE = /back\s+to|resume|kembali|恢复|回到/i;
const ONLINE_CLASS_ALL_RE = /until\s+further\s+notice|(?:for\s+)?the\s+rest\s+of\s+the\s+semester|from\s+now\s+on|onwards?\b|all\s+(?:the\s+)?(?:remaining\s+)?(?:classes|lectures|tutorials)|sehingga\s+(?:diberitahu|notis|makluman)\s*(?:kelak|lanjut|selanjutnya)?|mulai\s+sekarang|直到另行通知|另行通知|之后(?:都|的课|所有)|以后(?:都|的课)|接下来(?:的课|都)/i;

const ONLINE_CLASS_MONTHS = {
  jan: 0, january: 0, januari: 0, feb: 1, february: 1, februari: 1, mar: 2, march: 2, mac: 2,
  apr: 3, april: 3, may: 4, mei: 4, jun: 5, june: 5, jul: 6, july: 6, julai: 6,
  aug: 7, august: 7, ogos: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9, okt: 9, oktober: 9,
  nov: 10, november: 10, dec: 11, december: 11, dis: 11, disember: 11
};
// Monday-based weekday index for English / Malay names.
const ONLINE_CLASS_WEEKDAYS = {
  monday: 0, isnin: 0, tuesday: 1, selasa: 1, wednesday: 2, rabu: 2, thursday: 3, khamis: 3,
  friday: 4, jumaat: 4, jumat: 4, saturday: 5, sabtu: 5, sunday: 6, ahad: 6
};
const ONLINE_CLASS_WEEKDAYS_SHORT = { mon: 0, tue: 1, tues: 1, wed: 2, thu: 3, thur: 3, thurs: 3, fri: 4, sat: 5, sun: 6 };
const ONLINE_CLASS_ZH_DAYS = { 一: 0, 二: 1, 三: 2, 四: 3, 五: 4, 六: 5, 日: 6, 天: 6 };

function onlineClassDateKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function onlineClassDay0(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function onlineClassMonday(d) {
  const x = onlineClassDay0(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

function onlineClassAddDays(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

// First course code in a string ("WIX1001 Computing Mathematics" -> "WIX1001").
function onlineClassNormCode(code) {
  const s = String(code || '').toUpperCase();
  const m = s.match(/[A-Z]{3,4}\s?\d{4}/);
  return m ? m[0].replace(/\s/g, '') : s.trim();
}

// Is this text about an online / in-person class? { mode: 'online' | 'offline' | null, link, keyword, snippet }
function onlineClassAnalyze(text) {
  const raw = String(text || '');
  const linkMatch = raw.match(ONLINE_CLASS_LINK_RE);
  const link = linkMatch ? linkMatch[0].replace(/[.,;:]+$/, '') : '';
  const clean = raw.replace(ONLINE_CLASS_NOISE_RE, ' ');
  const on = clean.match(ONLINE_CLASS_ONLINE_RE);
  const off = clean.match(ONLINE_CLASS_OFFLINE_RE);
  const hasContext = ONLINE_CLASS_CONTEXT_RE.test(clean);
  let mode = null;
  let hit = null;
  if (off && (!on || ONLINE_CLASS_RETURN_RE.test(clean.slice(Math.max(0, off.index - 30), off.index + off[0].length)))) {
    mode = 'offline';
    hit = off;
  } else if (link || (on && hasContext)) {
    mode = 'online';
    hit = on || linkMatch;
  }
  if (!mode) return { mode: null, link: '', keyword: '', snippet: '' };
  return { mode, link, keyword: hit ? hit[0] : '', snippet: onlineClassSnippet(raw, hit ? raw.indexOf(hit[0]) : 0) };
}

// The sentence around position `at`, at most ~180 characters.
function onlineClassSnippet(text, at) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  const flat = String(text || '').replace(/\s+/g, ' ');
  let pos = Math.max(0, Math.min(at, flat.length));
  pos = Math.max(0, pos - (flat.length - flat.trimStart().length));
  let start = s.lastIndexOf('. ', pos);
  start = start < 0 ? 0 : start + 2;
  const zhStart = Math.max(s.lastIndexOf('。', pos), s.lastIndexOf('\n', pos));
  if (zhStart + 1 > start) start = zhStart + 1;
  if (pos - start > 120) start = pos - 60;
  let end = s.length;
  const dot = s.slice(pos).search(/[.。!！?？](\s|$)/);
  if (dot >= 0) end = pos + dot + 1;
  if (end - start > 180) end = start + 180;
  return (start > 0 ? '…' : '') + s.slice(start, end).trim() + (end < s.length ? '…' : '');
}

// Year for a day/month written without a year, near `base`.
function onlineClassNearYear(month, base) {
  const y = base.getFullYear();
  if (month - base.getMonth() > 6) return y - 1;
  if (base.getMonth() - month > 6) return y + 1;
  return y;
}

// Dates written in the text: "12 Dec", "Dec 12", "12hb Disember", "12/12", "12月12日", today / tomorrow.
function onlineClassExplicitDates(text, base) {
  const out = [];
  const lower = text.toLowerCase();
  const push = (y, m, d) => {
    const dt = new Date(y, m, d);
    if (!isNaN(dt.getTime()) && dt.getMonth() === m) out.push(dt);
  };
  let m;
  const dm = /\b(\d{1,2})(?:st|nd|rd|th|hb)?\s*(?:of\s+)?([a-z]{3,9})\.?(?:,?\s*(\d{4}))?/g;
  while ((m = dm.exec(lower)) !== null) {
    const mon = ONLINE_CLASS_MONTHS[m[2]];
    if (mon === undefined) continue;
    push(m[3] ? +m[3] : onlineClassNearYear(mon, base), mon, +m[1]);
  }
  const md = /\b([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s*(\d{4}))?/g;
  while ((m = md.exec(lower)) !== null) {
    const mon = ONLINE_CLASS_MONTHS[m[1]];
    if (mon === undefined) continue;
    push(m[3] ? +m[3] : onlineClassNearYear(mon, base), mon, +m[2]);
  }
  const slash = /(?:^|[^\d/])(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?![\d/])/g;
  while ((m = slash.exec(lower)) !== null) {
    const mon = +m[2] - 1;
    if (mon < 0 || mon > 11) continue;
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : onlineClassNearYear(mon, base);
    push(y, mon, +m[1]);
  }
  const zh = /(?:(\d{4})\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*[日号號]/g;
  while ((m = zh.exec(text)) !== null) {
    const mon = +m[2] - 1;
    push(m[1] ? +m[1] : onlineClassNearYear(mon, base), mon, +m[3]);
  }
  const day0 = onlineClassDay0(base);
  if (/\btoday\b|\btonight\b|\bthis\s+(?:morning|afternoon|evening)\b|hari\s+ini|malam\s+ini|今天|今日|今晚|今早|今天下午/.test(lower)) out.push(day0);
  if (/\btomorrow\b|\besok\b|明天|明日/.test(lower)) out.push(onlineClassAddDays(day0, 1));
  return out;
}

// Weekdays in the text, each resolved against the post date `base`:
// "next week Tuesday" / "Selasa minggu depan" / "下周二" -> Tuesday of the following week;
// "this Friday" / "Jumaat ini" / "本周五" -> Friday of base's week; a bare weekday -> the next one on/after base.
function onlineClassWeekdayDates(text, base) {
  const lower = text.toLowerCase();
  const day0 = onlineClassDay0(base);
  const baseIdx = (day0.getDay() + 6) % 7;
  const monday = onlineClassMonday(day0);
  const at = (idx, w) => onlineClassAddDays(monday, w * 7 + idx);
  const textNextWeek = /next\s+week|minggu\s+(?:depan|hadapan)/.test(lower);
  const out = [];
  const resolve = (idx, mode) => {
    if (mode === 'nextweek') return at(idx, 1);
    if (mode === 'this') return at(idx, 0);
    if (mode === 'next') return idx > baseIdx ? at(idx, 0) : at(idx, 1);
    return idx >= baseIdx ? at(idx, 0) : at(idx, 1);
  };
  let m;
  const en = /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|isnin|selasa|rabu|khamis|jumaat|jumat|sabtu|ahad)s?\b/g;
  while ((m = en.exec(lower)) !== null) {
    const before = lower.slice(Math.max(0, m.index - 16), m.index);
    const after = lower.slice(m.index + m[0].length, m.index + m[0].length + 24);
    let mode = 'bare';
    if (/next\s+week\s*(?:on\s+)?$|minggu\s+(?:depan|hadapan)\s*(?:hari\s+|pada\s+)?$/.test(before) || /^\s*,?\s*(?:of\s+)?next\s+week|^\s*minggu\s+(?:depan|hadapan)/.test(after)) mode = 'nextweek';
    else if (/^\s*(?:depan|hadapan)\b/.test(after) || /\bnext\s*$/.test(before)) mode = 'next';
    else if (/\b(?:this|coming)\s*$/.test(before) || /^\s*ini\b/.test(after)) mode = 'this';
    else if (textNextWeek) mode = 'nextweek';
    out.push(resolve(ONLINE_CLASS_WEEKDAYS[m[1]], mode));
  }
  const short = /\b(this|next|coming)\s+(mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)\b/g;
  while ((m = short.exec(lower)) !== null) {
    out.push(resolve(ONLINE_CLASS_WEEKDAYS_SHORT[m[2]], m[1] === 'next' ? 'next' : 'this'));
  }
  const zh = /(下下|下个|下個|下|本|这个|这|這|今)?\s*(?:周|週|星期|礼拜|禮拜)([一二三四五六日天])/g;
  while ((m = zh.exec(text)) !== null) {
    const q = m[1] || '';
    let mode = 'bare';
    if (q === '下下') { out.push(at(ONLINE_CLASS_ZH_DAYS[m[2]], 2)); continue; }
    if (q.startsWith('下')) mode = 'nextweek';
    else if (q) mode = 'this';
    else if (/下(?:周|週|星期|个星期|礼拜)/.test(text)) mode = 'nextweek';
    out.push(resolve(ONLINE_CLASS_ZH_DAYS[m[2]], mode));
  }
  return out;
}

// Teaching weeks named in the text: "Week 10", "W10", "Minggu 10", "第10周". With ctx.weekMonday(n)
// returns their Mondays.
function onlineClassWeekMondays(text, ctx) {
  const out = [];
  if (!ctx || typeof ctx.weekMonday !== 'function') return out;
  let m;
  const re = /\b(?:week|wk|minggu)\s*(\d{1,2})\b|第\s*(\d{1,2})\s*(?:周|週)/gi;
  while ((m = re.exec(text)) !== null) {
    const n = +(m[1] || m[2]);
    if (n >= 1 && n <= 20) {
      const d = ctx.weekMonday(n);
      if (d instanceof Date && !isNaN(d.getTime())) out.push(onlineClassMonday(d));
    }
  }
  return out;
}

// Which class dates a notice covers. Returns a predicate (dateObj, typeLabel) -> boolean and a label.
// `base` is when the notice was posted (or the start of the week for week-section text).
// `undated` says what to do when the text names no date: 'window' = the next 7 days from base,
// 'week' = base's week, 'none' = nothing.
function onlineClassScope(text, base, undated, ctx) {
  const lower = String(text || '').toLowerCase();
  const types = new Set();
  if (/lecture|kuliah|讲座|讲课|大课/.test(lower)) types.add('LEC');
  if (/tutorial|tuto\b|辅导|习题课|小课/.test(lower)) types.add('TUT');
  if (/\blab\b|laboratory|amali|practical|实验/.test(lower)) types.add('LAB');
  const typeOk = (t) => {
    if (!types.size) return true;
    const tl = String(t || 'LEC').toUpperCase();
    if (types.has(tl)) return true;
    return tl === 'SEM' || tl === 'WRK' ? types.has('LEC') : false;
  };
  const day0 = onlineClassDay0(base);
  if (ONLINE_CLASS_ALL_RE.test(lower)) {
    return { label: 'fromNow', test: (d, t) => typeOk(t) && d.getTime() >= day0.getTime() };
  }
  const days = new Set();
  onlineClassExplicitDates(String(text || ''), base).forEach(d => days.add(onlineClassDateKey(d)));
  onlineClassWeekdayDates(String(text || ''), base).forEach(d => days.add(onlineClassDateKey(d)));
  const weekStarts = new Set(onlineClassWeekMondays(String(text || ''), ctx).map(d => d.getTime()));
  if (!days.size && !weekStarts.size) {
    if (/this\s+week|minggu\s+ini|本周|这周|這週|这星期|本星期/.test(lower)) weekStarts.add(onlineClassMonday(base).getTime());
    else if (/next\s+week|minggu\s+(?:depan|hadapan)|下周|下週|下星期|下个星期|下礼拜/.test(lower)) weekStarts.add(onlineClassAddDays(onlineClassMonday(base), 7).getTime());
  }
  if (days.size || weekStarts.size) {
    return {
      label: 'dated',
      test: (d, t) => typeOk(t) && (days.has(onlineClassDateKey(d)) || weekStarts.has(onlineClassMonday(d).getTime()))
    };
  }
  if (undated === 'week') {
    const mon = onlineClassMonday(base).getTime();
    return { label: 'week', test: (d, t) => typeOk(t) && onlineClassMonday(d).getTime() === mon };
  }
  if (undated === 'window') {
    const from = day0.getTime();
    const to = from + 7 * ONLINE_CLASS_DAY_MS;
    return { label: 'next7', test: (d, t) => typeOk(t) && d.getTime() >= from && d.getTime() < to };
  }
  return { label: 'none', test: () => false };
}

function onlineClassVenueIsOnline(venue) {
  return /\bonline\b|\bzoom\b|google\s*meet|\bteams\b|\bwebex\b|dalam\s+talian|maya|线上|网课/i.test(String(venue || ''));
}

// Key of one class on one date, used for manual overrides.
function onlineClassSessionKey(session, dateKey) {
  return `${onlineClassNormCode(session.courseCode)}|${session.typeLabel || ''}|${session.dayIndex}|${session.startHour}:${session.startMin}|${dateKey}`;
}

// This week's classes with an online / in-person verdict.
// sessions: timetable slots { courseCode, courseName, typeLabel, dayIndex (0 = Sunday), startHour, startMin, timeStr, venue }
// notices: [{ id, courseCode, title, text, timestamp, source, discussUrl }]
// Returns [{ session, date, dateKey, key, mode, source: 'default' | 'venue' | 'notice' | 'manual', evidence, link }]
// sorted by date and time.
function onlineClassBuildWeek(sessions, notices, weekStart, overrides, ctx) {
  const monday = onlineClassMonday(weekStart instanceof Date ? weekStart : new Date(weekStart));
  const analyzed = [];
  (Array.isArray(notices) ? notices : []).forEach((n) => {
    if (!n) return;
    const title = String(n.title || '').trim();
    const text = `${title}${title && !/[.!?。！？:：]$/.test(title) ? '.' : ''}\n${n.text || n.body || n.preview || ''}`;
    const a = onlineClassAnalyze(text);
    if (!a.mode) return;
    let base;
    let undated;
    if (n.timestamp) { base = new Date(n.timestamp); undated = 'window'; }
    else if (n.source === 'week') { base = monday; undated = 'week'; }
    else { base = n.firstSeen ? new Date(n.firstSeen) : monday; undated = 'none'; }
    analyzed.push({ n, a, scope: onlineClassScope(text, base, undated, ctx), order: n.timestamp || n.firstSeen || 0, code: onlineClassNormCode(n.courseCode || n.courseName) });
  });
  analyzed.sort((x, y) => x.order - y.order);
  const out = [];
  (Array.isArray(sessions) ? sessions : []).forEach((s) => {
    if (!s || typeof s.dayIndex !== 'number') return;
    const date = onlineClassAddDays(monday, (s.dayIndex + 6) % 7);
    const dateKey = onlineClassDateKey(date);
    const key = onlineClassSessionKey(s, dateKey);
    const code = onlineClassNormCode(s.courseCode);
    let row = { session: s, date, dateKey, key, mode: 'offline', source: 'default', evidence: null, link: '' };
    if (onlineClassVenueIsOnline(s.venue)) row = Object.assign(row, { mode: 'online', source: 'venue', evidence: { snippet: s.venue } });
    analyzed.forEach((x) => {
      if (!code || x.code !== code) return;
      if (!x.scope.test(date, s.typeLabel)) return;
      row = Object.assign(row, {
        mode: x.a.mode,
        source: 'notice',
        link: x.a.link || '',
        evidence: { noticeId: x.n.id, title: x.n.title || '', snippet: x.a.snippet, url: x.n.discussUrl || '', scope: x.scope.label, when: x.n.timestamp || 0 }
      });
    });
    const ov = overrides && overrides[key];
    if (ov === 'online' || ov === 'offline') row = Object.assign(row, { mode: ov, source: 'manual' });
    out.push(row);
  });
  out.sort((x, y) => x.date - y.date || (x.session.startHour * 60 + x.session.startMin) - (y.session.startHour * 60 + y.session.startMin));
  return out;
}

// --- Storage and fetching (extension only) --------------------------------------------------------

function onlineClassLoad(keys) {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.get(keys, r => resolve(r || {}));
    } catch (e) {
      resolve({});
    }
  });
}

// Text of the first post of a forum discussion page.
function onlineClassPostText(doc) {
  const el = doc.querySelector('.post-content-container, .posting.fullpost, .forumpost .content .posting, .forumpost .text_to_html, .forumpost .content');
  if (!el) return '';
  const links = Array.from(el.querySelectorAll('a[href]')).map(a => a.getAttribute('href')).filter(h => ONLINE_CLASS_LINK_RE.test(h));
  return `${(el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 2500)}${links.length ? `\n${links.join('\n')}` : ''}`;
}

// Open recent forum notices of the given courses once and cache their text. Returns the bodies map.
async function onlineClassFetchBodies(notices, courseCodes) {
  const store = await onlineClassLoad([ONLINE_CLASS_BODIES_KEY]);
  const bodies = store[ONLINE_CLASS_BODIES_KEY] || {};
  const codes = new Set((courseCodes || []).map(onlineClassNormCode));
  const since = Date.now() - ONLINE_CLASS_BODY_DAYS * ONLINE_CLASS_DAY_MS;
  const todo = (notices || []).filter(n => n && n.id && !bodies[n.id] && n.timestamp >= since &&
    /\/mod\/forum\/discuss\.php\?d=\d+/.test(n.discussUrl || '') && codes.has(onlineClassNormCode(n.courseCode)))
    .slice(0, ONLINE_CLASS_BODY_MAX_FETCH);
  let changed = false;
  for (let i = 0; i < todo.length; i += 3) {
    await Promise.all(todo.slice(i, i + 3).map(async (n) => {
      try {
        const res = await fetchWithTimeout(n.discussUrl, { credentials: 'include' }, 10000);
        if (!res.ok || res.url.includes('/login/') || res.url.includes('microsoftonline.com')) return;
        const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
        bodies[n.id] = { ts: Date.now(), text: onlineClassPostText(doc) };
        changed = true;
      } catch (e) {}
    }));
  }
  // Drop bodies older than 60 days.
  Object.keys(bodies).forEach((id) => { if (Date.now() - (bodies[id].ts || 0) > 60 * ONLINE_CLASS_DAY_MS) { delete bodies[id]; changed = true; } });
  if (changed) {
    try { await chrome.storage.local.set({ [ONLINE_CLASS_BODIES_KEY]: bodies }); } catch (e) {}
  }
  return bodies;
}
