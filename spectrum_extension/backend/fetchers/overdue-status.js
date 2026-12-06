// Overdue assignments: can a past-due, unsubmitted assignment still be handed in late?
// For each one this reads the Moodle assignment page (mod/assign/view.php?id=…) with the logged-in
// session and looks at the "Cut-off date" row, the "submissions locked / not accepting" notice and
// whether an "Add submission" / "Edit submission" button is shown. Verdicts:
//   'open'    late submission still possible (no cut-off, or cut-off still ahead, and not locked)
//   'closed'  cut-off passed, or submissions locked / closed
//   'unknown' the page could not be read or says nothing either way
// Results are cached in chrome.storage.local `overdueStatusCache` = { [assignmentId]: entry }.
// UI: frontend/activities/overdue-tile.js.
'use strict';

const OVERDUE_CACHE_KEY = 'overdueStatusCache';
const OVERDUE_TTL_MS = 6 * 3600000;            // open / unknown verdicts are re-checked after 6 h
const OVERDUE_CLOSED_TTL_MS = 7 * 86400000;    // a closed assignment rarely reopens
const OVERDUE_MAX_FETCH = 30;                  // per refresh, to keep the scan polite

const OVERDUE_MONTHS = {
  jan: 0, january: 0, januari: 0, feb: 1, february: 1, februari: 1, mar: 2, march: 2, mac: 2,
  apr: 3, april: 3, may: 4, mei: 4, jun: 5, june: 5, jul: 6, july: 6, julai: 6,
  aug: 7, august: 7, ogos: 7, ogo: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9, okt: 9, oktober: 9,
  nov: 10, november: 10, dec: 11, december: 11, dis: 11, disember: 11
};

// Labels of the rows in Moodle's submission status / dates tables (English, Malay, Chinese).
const OVERDUE_LABEL_CUTOFF = /cut-?\s?off|tarikh\s+(?:potong|tutup|henti)|最后截止|截止提交|停止提交/i;
const OVERDUE_LABEL_DUE = /^\s*(?:due(?:\s+date)?|tarikh\s+(?:akhir|tamat)|截止日期|截止时间|到期日)\b|^\s*due\s*:/i;
const OVERDUE_LABEL_STATUS = /submission\s+status|status\s+penghantaran|提交状态/i;
const OVERDUE_LOCKED_RE = /not\s+accepting\s+submissions|submissions?\s+(?:are\s+)?(?:locked|closed)|no\s+longer\s+accept|tidak\s+(?:lagi\s+)?menerima\s+penghantaran|penghantaran\s+(?:dikunci|ditutup)|不(?:再)?接受提交|提交已(?:锁定|关闭)|已锁定提交/i;
const OVERDUE_SUBMITTED_RE = /submitted\s+for\s+grading|telah\s+dihantar\s+untuk\s+penggredan|已提交(?:评分)?|已经提交/i;
const OVERDUE_BUTTON_RE = /(?:add|edit|make\s+changes\s+to\s+your)\s+submission|tambah\s+penghantaran|(?:edit|sunting|ubah)\s+penghantaran|添加提交|编辑提交|修改提交/i;

// A Moodle date as shown on the assignment page, e.g. "Friday, 5 December 2026, 11:59 PM",
// "Jumaat, 5 Disember 2026, 11:59 PM", "2026年12月5日 星期五 23:59". Returns ms or null.
function overdueParseDate(text) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  let y; let mo; let d;
  let m = s.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  if (m) {
    y = +m[1]; mo = +m[2] - 1; d = +m[3];
  } else {
    m = s.match(/(\d{1,2})(?:hb)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})/);
    if (m && OVERDUE_MONTHS[m[2].toLowerCase()] !== undefined) {
      d = +m[1]; mo = OVERDUE_MONTHS[m[2].toLowerCase()]; y = +m[3];
    } else {
      m = s.match(/([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})/);
      if (m && OVERDUE_MONTHS[m[1].toLowerCase()] !== undefined) {
        mo = OVERDUE_MONTHS[m[1].toLowerCase()]; d = +m[2]; y = +m[3];
      } else {
        m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
        if (!m) return null;
        d = +m[1]; mo = +m[2] - 1; y = +m[3];
      }
    }
  }
  let hh = 0; let mm = 0;
  const t = s.match(/(\d{1,2})[:.](\d{2})\s*([AaPp]\.?\s?[Mm]\.?|PTG|ptg|PG|pg)?/);
  if (t) {
    hh = +t[1]; mm = +t[2];
    const ap = t[3] ? (/^ptg$/i.test(t[3]) ? 'p' : (/^pg$/i.test(t[3]) ? 'a' : t[3].replace(/[^ap]/gi, '').toLowerCase())) : '';
    if (ap === 'p' && hh < 12) hh += 12;
    if (ap === 'a' && hh === 12) hh = 0;
  } else if (/下午|晚上/.test(s)) {
    hh = 12;
  }
  const date = new Date(y, mo, d, hh, mm, 0, 0);
  return isNaN(date.getTime()) ? null : date.getTime();
}

// Label/value pairs from every two-column row (th + td, or td + td) and from Moodle 4's
// activity-dates block ("Due: …", "Cut-off: …").
function overdueReadRows(doc) {
  const rows = [];
  doc.querySelectorAll('tr').forEach((tr) => {
    const cells = Array.from(tr.children).filter(c => /^(TH|TD)$/.test(c.tagName));
    if (cells.length < 2) return;
    rows.push({ label: (cells[0].textContent || '').trim(), value: (cells[cells.length - 1].textContent || '').trim() });
  });
  doc.querySelectorAll('[data-region="activity-dates"] div, .activity-dates div, .description-inner div').forEach((el) => {
    const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
    const m = txt.match(/^([^:：]{2,40})[:：]\s*(.+)$/);
    if (m) rows.push({ label: m[1], value: m[2] });
  });
  return rows;
}

// Parse a fetched assignment page. `now` is a Date (or ms) for testing.
function overdueParseAssignPage(doc, now) {
  const nowMs = now instanceof Date ? now.getTime() : (Number.isFinite(now) ? now : Date.now());
  const rows = overdueReadRows(doc);
  let cutoffMs = null;
  let dueMs = null;
  let statusText = '';
  rows.forEach((r) => {
    if (cutoffMs === null && OVERDUE_LABEL_CUTOFF.test(r.label)) cutoffMs = overdueParseDate(r.value);
    else if (dueMs === null && OVERDUE_LABEL_DUE.test(r.label) && !OVERDUE_LABEL_CUTOFF.test(r.label)) dueMs = overdueParseDate(r.value);
    if (!statusText && OVERDUE_LABEL_STATUS.test(r.label)) statusText = r.value;
  });
  const bodyText = (doc.body ? doc.body.textContent : doc.textContent || '').replace(/\s+/g, ' ');
  const locked = OVERDUE_LOCKED_RE.test(bodyText);
  const submitted = OVERDUE_SUBMITTED_RE.test(statusText);
  let canSubmit = !!doc.querySelector('a[href*="action=editsubmission"], form[action*="editsubmission"], input[name="action"][value="editsubmission"]');
  if (!canSubmit) {
    canSubmit = Array.from(doc.querySelectorAll('button, input[type="submit"], a.btn, .singlebutton button'))
      .some(b => OVERDUE_BUTTON_RE.test(b.textContent || b.value || ''));
  }
  let status;
  let reason;
  if (submitted) { status = 'submitted'; reason = 'submitted'; }
  else if (locked) { status = 'closed'; reason = 'locked'; }
  else if (cutoffMs !== null && cutoffMs <= nowMs) { status = 'closed'; reason = 'cutoffPassed'; }
  else if (cutoffMs !== null && cutoffMs > nowMs) { status = 'open'; reason = 'cutoffAhead'; }
  else if (canSubmit) { status = 'open'; reason = 'noCutoff'; }
  else { status = 'unknown'; reason = 'noInfo'; }
  return { status, reason, cutoffMs, dueMs, canSubmit, locked, statusText: statusText.slice(0, 120) };
}

function overdueIsAssignUrl(url) {
  return /\/mod\/assign\/view\.php\?(?:.*&)?id=\d+/.test(String(url || ''));
}

function overdueLoadCache() {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.get([OVERDUE_CACHE_KEY], r => resolve((r && r[OVERDUE_CACHE_KEY]) || {}));
    } catch (e) {
      resolve({});
    }
  });
}

function overdueEntryFresh(entry, nowMs) {
  if (!entry || !entry.ts) return false;
  const ttl = entry.status === 'closed' ? OVERDUE_CLOSED_TTL_MS : OVERDUE_TTL_MS;
  return nowMs - entry.ts < ttl;
}

// Fetch and parse one assignment page. Returns a cache entry.
async function overdueFetchOne(assign) {
  const ts = Date.now();
  if (!overdueIsAssignUrl(assign.url)) return { ts, status: 'unknown', reason: 'notAssign' };
  try {
    const res = await fetchWithTimeout(assign.url, { credentials: 'include' }, 12000);
    if (!res.ok || res.url.includes('/login/') || res.url.includes('microsoftonline.com')) {
      return { ts, status: 'unknown', reason: 'login', authFailed: true };
    }
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return Object.assign({ ts }, overdueParseAssignPage(doc, ts));
  } catch (e) {
    return { ts, status: 'unknown', reason: 'fetchFailed' };
  }
}

// Re-check every overdue assignment whose cached verdict is stale. `list` = [{ id, url, … }].
// Calls onUpdate(cache) after each batch. Returns { cache, authFailed }.
async function overdueRefreshStatuses(list, onUpdate, force) {
  const cache = await overdueLoadCache();
  const nowMs = Date.now();
  const todo = (Array.isArray(list) ? list : [])
    .filter(a => a && a.id && (force || !overdueEntryFresh(cache[a.id], nowMs)))
    .slice(0, OVERDUE_MAX_FETCH);
  let authFailed = false;
  for (let i = 0; i < todo.length; i += 3) {
    const batch = todo.slice(i, i + 3);
    const results = await Promise.all(batch.map(a => overdueFetchOne(a)));
    results.forEach((r, k) => {
      if (r.authFailed) {
        authFailed = true;
        if (cache[batch[k].id]) return; // keep the last good verdict
      }
      cache[batch[k].id] = r;
    });
    if (authFailed) break;
    if (onUpdate) onUpdate(cache);
  }
  // Forget entries for assignments that are gone, so the cache does not grow forever.
  const keep = new Set((Array.isArray(list) ? list : []).map(a => a && a.id));
  Object.keys(cache).forEach((id) => { if (!keep.has(id) && nowMs - (cache[id].ts || 0) > 30 * 86400000) delete cache[id]; });
  try { await chrome.storage.local.set({ [OVERDUE_CACHE_KEY]: cache }); } catch (e) {}
  return { cache, authFailed };
}
