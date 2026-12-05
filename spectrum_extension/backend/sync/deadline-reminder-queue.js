// Deadline reminders, popup side: turns the synced assignment / quiz list into a small queue of
// { id, title, course, kind, dueMs, url } and stores it as chrome.storage.local `deadlineReminderQueue`.
// The service worker (backend/background/background.js) arms chrome.alarms from that queue and shows
// the system notifications, so reminders fire even when the popup is closed.
'use strict';

const DEADLINE_REMINDER_QUEUE_KEY = 'deadlineReminderQueue';
const DEADLINE_REMINDER_SETTINGS_KEY = 'deadlineReminderSettings';
const DEADLINE_REMINDER_DEFAULTS = { enabled: true, leads: [24, 3] }; // hours before the deadline

let deadlineReminderLastJson = '';
let deadlineReminderTimer = null;

function deadlineReminderDueMs(a) {
  let d = null;
  try {
    if (typeof resolveAssignmentDate === 'function') d = resolveAssignmentDate(a, new Date());
  } catch (e) { d = null; }
  if (!d && a.dueDate) d = new Date(a.dueDate);
  const ms = d ? new Date(d).getTime() : NaN;
  return Number.isFinite(ms) ? ms : null;
}

// Unsubmitted, not hidden, due within the next 14 days.
function deadlineReminderBuildQueue(list) {
  const now = Date.now();
  const horizon = now + 14 * 86400000;
  const seen = new Set();
  const out = [];
  (Array.isArray(list) ? list : []).forEach((a) => {
    if (!a || a.isNotice === true || a.isSubmitted) return;
    if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(a)) return;
    if (typeof isNonAssessmentItem === 'function' && isNonAssessmentItem(a)) return;
    const dueMs = deadlineReminderDueMs(a);
    if (dueMs === null || dueMs <= now || dueMs > horizon) return;
    const id = String(a.id || `${a.courseId}|${a.title}`).replace(/[|]/g, '_').slice(0, 120);
    if (seen.has(id)) return;
    seen.add(id);
    const isTest = (typeof isTestActivity === 'function') ? isTestActivity(a) : /quiz|test|exam|kuiz|ujian/i.test(a.title || '');
    out.push({
      id,
      title: String(a.title || '').slice(0, 140),
      course: String(a.courseCode || a.courseName || '').slice(0, 60),
      kind: isTest ? 'test' : 'assignment',
      dueMs,
      url: a.url || ''
    });
  });
  // Tests found only in announcements or added by hand (backend/sync/assessment-merge.js).
  if (typeof assessMergedList === 'function') {
    try {
      assessMergedList().forEach((it) => {
        if (it.ms === null || it.ms <= now || it.ms > horizon) return;
        if (it.sources.some(src => src.type === 'moodle')) return; // already in the list above
        const id = String(it.key).replace(/[|]/g, '_').slice(0, 120);
        if (seen.has(id)) return;
        seen.add(id);
        const src = it.sources[0] || {};
        out.push({ id, title: String(it.title || '').slice(0, 140), course: String(it.course || '').slice(0, 60), kind: 'test', dueMs: it.ms, url: src.url || '' });
      });
    } catch (e) {}
  }
  out.sort((x, y) => x.dueMs - y.dueMs);
  return out.slice(0, 60);
}

function deadlineReminderPublish() {
  if (typeof assignmentsData === 'undefined' || !Array.isArray(assignmentsData)) return;
  const queue = deadlineReminderBuildQueue(assignmentsData);
  const json = JSON.stringify(queue);
  if (json === deadlineReminderLastJson) return;
  deadlineReminderLastJson = json;
  try { chrome.storage.local.set({ [DEADLINE_REMINDER_QUEUE_KEY]: queue }); } catch (e) {}
}

function deadlineReminderSchedulePublish(delay) {
  clearTimeout(deadlineReminderTimer);
  deadlineReminderTimer = setTimeout(deadlineReminderPublish, delay || 1500);
}

function deadlineReminderInit() {
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      // assignmentsData is re-sanitized by the boot code right after these keys change.
      if (changes.cachedAssignments || changes.hiddenAssignmentIds || changes.manualAssessments || changes.homeNoticeScan) deadlineReminderSchedulePublish(1500);
    });
  } catch (e) {}
  // Cached data arrives shortly after boot.
  deadlineReminderSchedulePublish(4000);
}

deadlineReminderInit();
