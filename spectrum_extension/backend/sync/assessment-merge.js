// Assessment hub, data side: one merged list of tests / quizzes / exams / presentations from
// (1) Moodle activities, (2) announcements that mention one (synced forum posts + the whole-page
// notice scan) and (3) ones the student adds by hand (e.g. announced by email), kept in
// chrome.storage.local `manualAssessments`. Same course + same day + similar name = one entry with
// several sources. The home grid's Tests tile, its detail view and the top banner all use this list.
'use strict';

const ASSESS_MANUAL_KEY = 'manualAssessments';
const ASSESS_KEYWORD_RE = /\bquiz|\bkuiz|\btest\b|\bujian|presentation|pembentangan|\bpresent(?:ing)?\b|mid[\s-]?(?:sem|term)|\bexam|peperiksaan|小测|测验|测试|考试|演讲|展示|汇报/i;

let assessManualList = [];

function assessNormCourse(c) {
  return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function assessDayKey(ms) {
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

// Words that identify an assessment: "quiz 2" -> ['quiz', 'quiz#2'], plus other meaningful words.
function assessTitleTokens(title) {
  const t = String(title || '').toLowerCase();
  const out = new Set();
  const kinds = [['quiz', /quiz|kuiz|小测|测验/], ['test', /\btest|ujian|测试/], ['exam', /exam|peperiksaan|考试/], ['mid', /mid[\s-]?(?:sem|term)|期中/], ['present', /present|pembentangan|演讲|展示|汇报/], ['lab', /\blab\b|amali|实验/]];
  kinds.forEach(([k, re]) => {
    if (!re.test(t)) return;
    out.add(k);
    const num = t.match(new RegExp(`(?:${re.source})\\s*(?:no\\.?|number|ke-?)?\\s*[#:-]?\\s*(\\d{1,2})`));
    if (num) out.add(`${k}#${num[num.length - 1]}`);
  });
  t.replace(/[^a-z0-9一-鿿]+/g, ' ').split(' ').forEach((w) => {
    if (w.length >= 4 && !/^(week|minggu|please|reminder|notice|announcement|will|held|this|that|with|from|class|kelas)$/.test(w)) out.add(w);
  });
  return out;
}

function assessSimilar(a, b) {
  const ta = assessTitleTokens(a);
  const tb = assessTitleTokens(b);
  // Different numbers on the same kind ("Quiz 1" vs "Quiz 2") are different events.
  for (const x of ta) {
    if (!x.includes('#')) continue;
    const kind = x.split('#')[0];
    for (const y of tb) if (y.startsWith(`${kind}#`) && y !== x) return false;
  }
  let common = 0;
  ta.forEach((x) => { if (tb.has(x)) common++; });
  return common > 0 && common / Math.min(ta.size || 1, tb.size || 1) >= 0.5;
}

function assessDueMs(a) {
  let d = null;
  try {
    if (typeof resolveAssignmentDate === 'function') d = resolveAssignmentDate(a, new Date());
  } catch (e) { d = null; }
  if (!d && a.dueDate) d = new Date(a.dueDate);
  const ms = d ? new Date(d).getTime() : NaN;
  return Number.isFinite(ms) ? ms : null;
}

// Synced forum posts + whole-page scan items (the home grid already merges both).
function assessNoticeSource() {
  if (typeof homeGridNotices === 'function') {
    const n = homeGridNotices();
    return [].concat(n.thisWeek, n.lastWeek, n.inSection);
  }
  return (typeof announcementsData !== 'undefined' && Array.isArray(announcementsData)) ? announcementsData : [];
}

function assessNoticeDate(it) {
  let d = it.examDate ? new Date(it.examDate) : null;
  if (d && isNaN(d.getTime())) d = null;
  if (!d && typeof homeGridFindDate === 'function') {
    d = homeGridFindDate(`${it.title || ''}\n${it.text || ''}\n${it.preview || ''}`, new Date(it.timestamp || it.firstSeen || Date.now()));
  }
  return d ? d.getTime() : null;
}

// Raw events before merging: [{ course, courseId, courseName, title, ms, source: { type, id, title, url, text } }]
function assessCollectRaw() {
  const raw = [];
  const now = Date.now();
  const dayStart = new Date(new Date().toDateString()).getTime();
  const list = (typeof assignmentsData !== 'undefined' && Array.isArray(assignmentsData)) ? assignmentsData : [];
  list.forEach((a) => {
    if (!a || a.isNotice === true || a.isSubmitted) return;
    if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(a)) return;
    const isTest = (typeof isTestActivity === 'function') ? isTestActivity(a) : false;
    if (!isTest && !ASSESS_KEYWORD_RE.test(a.title || '')) return;
    const ms = assessDueMs(a);
    if (ms !== null && ms < dayStart) return;
    raw.push({
      course: a.courseCode || a.courseName || '', courseId: String(a.courseId || ''), courseName: a.courseName || '',
      title: a.title || '', ms,
      source: { type: 'moodle', id: String(a.id || ''), title: a.title || '', url: a.url || '', assignment: a }
    });
  });
  assessNoticeSource().forEach((it) => {
    const text = `${it.title || ''}\n${it.text || ''}\n${it.preview || ''}`;
    if (!ASSESS_KEYWORD_RE.test(text)) return;
    const ms = assessNoticeDate(it);
    const posted = it.timestamp || it.firstSeen || 0;
    if (ms !== null && ms < dayStart) return;
    if (ms === null && posted && now - posted > 14 * 86400000) return; // undated and old: skip
    raw.push({
      course: it.courseCode || '', courseId: String(it.courseId || ''), courseName: it.courseName || '',
      title: it.title || '', ms,
      source: { type: 'notice', id: String(it.id || ''), title: it.title || '', url: it.discussUrl || '', text: (it.text || it.preview || '').slice(0, 4000), notice: it }
    });
  });
  assessManualList.forEach((m) => {
    if (Number.isFinite(m.ms) && m.ms < dayStart) return;
    raw.push({
      course: m.course || '', courseId: String(m.courseId || ''), courseName: m.courseName || '',
      title: m.title || '', ms: Number.isFinite(m.ms) ? m.ms : null,
      source: { type: 'manual', id: m.id, title: m.title || '', url: '', text: m.note || '' }
    });
  });
  return raw;
}

// Merged list, soonest first (undated last): [{ key, course, courseId, courseName, title, ms, sources: [...] }]
function assessMergedList() {
  const raw = assessCollectRaw();
  const order = { moodle: 0, manual: 1, notice: 2 };
  raw.sort((x, y) => order[x.source.type] - order[y.source.type]);
  const items = [];
  raw.forEach((r) => {
    const c = assessNormCourse(r.course);
    const hit = items.find((it) => {
      if (assessNormCourse(it.course) !== c || !c) return false;
      const sameDay = r.ms !== null && it.ms !== null && assessDayKey(r.ms) === assessDayKey(it.ms);
      const similar = assessSimilar(it.title, r.title) || it.sources.some(s => assessSimilar(s.title, r.title));
      if (r.source.type === 'notice') {
        // A notice merges into an event on the same day, or into a same-named one when it has no date.
        return sameDay || (r.ms === null && similar);
      }
      return sameDay && similar;
    });
    if (hit) {
      hit.sources.push(r.source);
      if (hit.ms === null && r.ms !== null) hit.ms = r.ms;
      if (!hit.courseId && r.courseId) hit.courseId = r.courseId;
    } else {
      items.push({ course: r.course, courseId: r.courseId, courseName: r.courseName, title: r.title, ms: r.ms, sources: [r.source] });
    }
  });
  items.forEach((it) => {
    const first = it.sources[0];
    it.key = `${assessNormCourse(it.course)}|${first.type}|${first.id}`;
  });
  items.sort((x, y) => (x.ms === null) - (y.ms === null) || (x.ms || 0) - (y.ms || 0));
  return items;
}

// Merged entry an announcement belongs to (for its "mentions a test" tag), or null.
function assessForNotice(noticeId) {
  if (!noticeId) return null;
  return assessMergedList().find(it => it.sources.some(s => s.type === 'notice' && s.id === String(noticeId))) || null;
}

async function assessLoadManual() {
  try {
    const r = await chrome.storage.local.get([ASSESS_MANUAL_KEY]);
    assessManualList = Array.isArray(r[ASSESS_MANUAL_KEY]) ? r[ASSESS_MANUAL_KEY] : [];
  } catch (e) {
    assessManualList = [];
  }
  return assessManualList;
}

async function assessSaveManual() {
  try { await chrome.storage.local.set({ [ASSESS_MANUAL_KEY]: assessManualList }); } catch (e) {}
}

async function assessAddManual(entry) {
  const item = {
    id: `manual_${Date.now().toString(36)}`,
    course: String(entry.course || '').trim(),
    courseId: String(entry.courseId || ''),
    courseName: String(entry.courseName || ''),
    title: String(entry.title || '').trim() || 'Quiz',
    ms: Number.isFinite(entry.ms) ? entry.ms : null,
    note: String(entry.note || '').trim(),
    createdAt: Date.now()
  };
  assessManualList.push(item);
  await assessSaveManual();
  return item;
}

async function assessRemoveManual(id) {
  assessManualList = assessManualList.filter(m => m.id !== id);
  await assessSaveManual();
}

assessLoadManual();
