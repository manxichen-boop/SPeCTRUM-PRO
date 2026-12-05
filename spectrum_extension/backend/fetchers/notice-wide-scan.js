// Whole-course-page notice scan for the home week grid.
// Teachers post notices in different places: the Announcements forum, other forums, or as text /
// pages inside the current week's section. This reads the course page once, every forum on it
// (not only ones named "Announcements"), and the labels / summaries of the current week's section.
// Result items share the announcement shape used by openAnnouncementModal where possible.
'use strict';

const HOME_NOTICE_CACHE_KEY = 'homeNoticeScan';
const HOME_NOTICE_MAX_FORUMS = 8;           // per course, to keep the scan polite
const HOME_NOTICE_FORUM_DAYS = 21;          // forum posts older than this are skipped
const HOME_NOTICE_KEYWORDS = /announce|notice|reminder|important|attention|makluman|pengumuman|peringatan|notis|perhatian|cancel|postpone|replace(?:ment)?\s+class|class\s+(?:will|is)|no\s+class|kelas\s+(?:ganti|batal)|batal|venue|deadline|due\s+date|submission|quiz|test|exam|ujian|peperiksaan|mid[\s-]?(?:sem|term)|presentation|通知|公告|注意|提醒|取消|调课/i;

function homeNoticeText(el) {
  if (!el) return '';
  const clone = el.cloneNode(true);
  clone.querySelectorAll('script, style, .accesshide, .sr-only, .visually-hidden').forEach(n => n.remove());
  return (clone.textContent || '').replace(/ /g, ' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

function homeNoticeHash(str) {
  let h = 5381;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function homeNoticeAbsUrl(href) {
  if (!href) return '';
  if (/^https?:/i.test(href)) return href;
  return `${SPECTRUM_ORIGIN}${href.startsWith('/') ? '' : '/'}${href}`;
}

// The sections of a parsed Moodle course page: [{ el, number, name, isCurrent }].
function homeNoticeSections(doc) {
  const els = Array.from(doc.querySelectorAll('li.section, li.course-section, [data-for="section"]'));
  const seen = new Set();
  const out = [];
  els.forEach((el) => {
    if (seen.has(el)) return;
    seen.add(el);
    const idMatch = (el.id || '').match(/section-(\d+)/);
    const number = el.getAttribute('data-number') || el.getAttribute('data-sectionnumber') || (idMatch ? idMatch[1] : '');
    const nameEl = el.querySelector('.sectionname, h3.section-title, .course-section-header h3, h3');
    const name = (nameEl ? homeNoticeText(nameEl) : '') || el.getAttribute('aria-label') || '';
    out.push({ el, number: String(number), name: name.split('\n')[0].trim(), isCurrent: el.classList.contains('current') });
  });
  return out;
}

// Is this section the week `weekRange` describes? Moodle marks weekly-format sections "current";
// topic-format sections are matched by "Week N" or a date range in their name.
function homeNoticeIsWeekSection(section, weekRange) {
  if (!section || !weekRange) return false;
  if (section.isCurrent && weekRange.weekNum === weekRange.currentWeek) return true;
  const name = section.name || '';
  if (typeof weeklyMatExtractDateRange === 'function') {
    const range = weeklyMatExtractDateRange(name, weekRange.start);
    if (range) return range.start <= weekRange.end && range.end >= weekRange.start;
  }
  if (typeof weeklyMatExtractWeekNumbers === 'function') {
    return weeklyMatExtractWeekNumbers(name).has(weekRange.weekNum);
  }
  return false;
}

// Text blocks inside a section: its summary and every label (text-and-media area), plus pages.
function homeNoticeSectionBlocks(section) {
  const blocks = [];
  const summary = section.el.querySelector('.summary, .summarytext, [data-for="sectioninfo"] .summarytext');
  const summaryText = homeNoticeText(summary);
  if (summaryText.length >= 12) blocks.push({ kind: 'summary', title: section.name, text: summaryText, url: '' });

  section.el.querySelectorAll('li.activity.modtype_label, li.activity.label, .activity.modtype_label').forEach((li) => {
    const body = li.querySelector('.activity-altcontent, .contentwithoutlink, .no-overflow, .description') || li;
    const text = homeNoticeText(body);
    if (text.length < 12) return;
    const firstLine = text.split('\n')[0].slice(0, 90);
    blocks.push({ kind: 'label', title: firstLine, text, url: '' });
  });

  section.el.querySelectorAll('li.activity.modtype_page a[href*="/mod/page/view.php"], li.activity.page a[href*="/mod/page/view.php"]').forEach((a) => {
    const title = homeNoticeText(a.querySelector('.instancename') || a).split('\n')[0];
    if (!title) return;
    blocks.push({ kind: 'page', title, text: '', url: homeNoticeAbsUrl(a.getAttribute('href')) });
  });
  return blocks;
}

// Recent discussions of one forum, in the announcement shape.
async function homeNoticeReadForum(forum, course, parser, minTs) {
  const items = [];
  const res = await fetchWithTimeout(forum.url, { credentials: 'include' }, 10000);
  if (!res.ok || res.url.includes('/login/')) return items;
  const doc = parser.parseFromString(`<base href="${SPECTRUM_ORIGIN}/">${await res.text()}`, 'text/html');
  const seen = new Set();
  doc.querySelectorAll('a[href*="/mod/forum/discuss.php?d="]').forEach((link) => {
    const href = homeNoticeAbsUrl(link.getAttribute('href'));
    const dMatch = href.match(/d=(\d+)/);
    const discussionId = dMatch ? dMatch[1] : href;
    if (seen.has(discussionId)) return;
    seen.add(discussionId);
    const title = homeNoticeText(link).split('\n')[0];
    if (!title) return;
    const row = link.closest('tr, .discussion, [data-region="discussion-list-item"], .forumpost, li') || link.parentElement;
    let author = '';
    let dateStr = '';
    let timestamp = 0;
    let unread = false;
    if (row) {
      const authorEl = row.querySelector('.author, [data-region="author-name"], td.author, .userpicture + a');
      if (authorEl) author = homeNoticeText(authorEl);
      const timeEl = row.querySelector('time, [data-region="post-date"], td.lastpost, .created');
      if (timeEl) {
        dateStr = (timeEl.textContent || timeEl.getAttribute('title') || '').trim();
        const parsed = Date.parse(timeEl.getAttribute('datetime') || dateStr);
        if (!isNaN(parsed)) timestamp = parsed;
      }
      unread = row.querySelector('.unread, .badge-unread, [data-region="unread-count"]') != null;
    }
    if (timestamp && timestamp < minTs) return;
    items.push({
      id: `ann_${course.id}_${discussionId}`,
      source: 'forum',
      sourceName: forum.name,
      sectionName: forum.sectionName || '',
      courseId: String(course.id),
      courseCode: course.code || '',
      courseName: course.name || '',
      title,
      discussUrl: href,
      discussionId,
      author: author || 'Lecturer',
      dateStr,
      timestamp,
      unread
    });
  });
  return items;
}

// Scan one course page. Returns notice items (forum posts + week-section text + keyword labels).
async function homeNoticeScanCourse(course, weekRange) {
  const items = [];
  const parser = new DOMParser();
  const res = await fetchWithTimeout(`${SPECTRUM_ORIGIN}/course/view.php?id=${course.id}`, { credentials: 'include' }, 12000);
  if (!res.ok || res.url.includes('/login/') || res.url.includes('microsoftonline.com')) {
    return { items, authFailed: true };
  }
  const doc = parser.parseFromString(`<base href="${SPECTRUM_ORIGIN}/">${await res.text()}`, 'text/html');
  const sections = homeNoticeSections(doc);
  const courseUrl = `${SPECTRUM_ORIGIN}/course/view.php?id=${course.id}`;

  // 1. Text posted in the week's section, and notice-like text anywhere else on the page.
  sections.forEach((section) => {
    const inWeek = homeNoticeIsWeekSection(section, weekRange);
    homeNoticeSectionBlocks(section).forEach((block) => {
      const keyword = HOME_NOTICE_KEYWORDS.test(`${block.title}\n${block.text}`);
      if (!inWeek && !keyword) return;
      if (!inWeek && block.kind === 'summary' && section.number === '0' && block.text.length > 600) return; // course intro
      items.push({
        id: `pg_${course.id}_${homeNoticeHash(`${section.number}|${block.kind}|${block.title}|${block.text.slice(0, 200)}`)}`,
        source: inWeek ? 'week' : 'page',
        sourceName: block.kind,
        sectionName: section.name,
        courseId: String(course.id),
        courseCode: course.code || '',
        courseName: course.name || '',
        title: block.title || section.name,
        text: block.text,
        discussUrl: block.url || `${courseUrl}${section.number ? `#section-${section.number}` : ''}`,
        timestamp: 0,
        dateStr: ''
      });
    });
  });

  // 2. Every forum on the page (Announcements, Q&A, "Week 7 notice" forums ...).
  const forums = [];
  const seenForum = new Set();
  sections.forEach((section) => {
    section.el.querySelectorAll('a[href*="/mod/forum/view.php?id="]').forEach((a) => {
      const href = homeNoticeAbsUrl(a.getAttribute('href'));
      const m = href.match(/id=(\d+)/);
      const key = m ? m[1] : href;
      if (seenForum.has(key)) return;
      seenForum.add(key);
      const name = homeNoticeText(a.querySelector('.instancename') || a).split('\n')[0] || 'Forum';
      forums.push({ url: href, name, sectionName: section.name, priority: /announce|pengumuman|news|notice|makluman/i.test(name) ? 0 : (homeNoticeIsWeekSection(section, weekRange) ? 1 : 2) });
    });
  });
  if (sections.length === 0) {
    doc.querySelectorAll('a[href*="/mod/forum/view.php?id="]').forEach((a) => {
      const href = homeNoticeAbsUrl(a.getAttribute('href'));
      if (seenForum.has(href)) return;
      seenForum.add(href);
      forums.push({ url: href, name: homeNoticeText(a) || 'Forum', sectionName: '', priority: 1 });
    });
  }
  forums.sort((x, y) => x.priority - y.priority);
  const minTs = Date.now() - HOME_NOTICE_FORUM_DAYS * 86400000;
  for (const forum of forums.slice(0, HOME_NOTICE_MAX_FORUMS)) {
    try {
      items.push(...await homeNoticeReadForum(forum, course, parser, minTs));
    } catch (e) {
      console.log(`[SPeCTRUM Pro] Home notice scan: forum ${forum.url} skipped:`, e?.message || e);
    }
  }
  return { items, authFailed: false };
}

// Scan every active course, two at a time. onProgress(done, total, label).
// Keeps the time each item was first seen, so the grid can mark new ones.
async function homeNoticeScanAll(courses, weekRange, onProgress) {
  const list = Array.isArray(courses) ? courses.filter(c => c && c.id) : [];
  const stored = await new Promise(resolve => chrome.storage.local.get([HOME_NOTICE_CACHE_KEY], r => resolve(r[HOME_NOTICE_CACHE_KEY] || null)));
  const firstSeen = (stored && stored.firstSeen) || {};
  const all = [];
  let done = 0;
  let authFailed = 0;
  for (let i = 0; i < list.length; i += 2) {
    const batch = list.slice(i, i + 2);
    await Promise.all(batch.map(async (course) => {
      try {
        const r = await homeNoticeScanCourse(course, weekRange);
        if (r.authFailed) authFailed++;
        all.push(...r.items);
      } catch (e) {
        console.log(`[SPeCTRUM Pro] Home notice scan: course ${course.id} failed:`, e?.message || e);
      }
      done++;
      if (onProgress) onProgress(done, list.length, course.code || course.name || '');
    }));
  }
  const byId = new Map();
  all.forEach((it) => { if (!byId.has(it.id)) byId.set(it.id, it); });
  const now = Date.now();
  const items = Array.from(byId.values());
  const nextFirstSeen = {};
  items.forEach((it) => {
    nextFirstSeen[it.id] = firstSeen[it.id] || now;
    it.firstSeen = nextFirstSeen[it.id];
  });
  const result = { ts: now, weekNum: weekRange.weekNum, items, firstSeen: nextFirstSeen, authFailed: authFailed > 0 && authFailed === list.length };
  if (!result.authFailed) await chrome.storage.local.set({ [HOME_NOTICE_CACHE_KEY]: result });
  return result;
}

function homeNoticeLoadCache() {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.get([HOME_NOTICE_CACHE_KEY], r => resolve(r[HOME_NOTICE_CACHE_KEY] || null));
    } catch (e) {
      resolve(null);
    }
  });
}
