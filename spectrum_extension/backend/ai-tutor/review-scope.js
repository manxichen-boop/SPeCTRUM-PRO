// AI review for a test: read its scope ("Chapter 1-4", "Week 3 to 6", "Topic 2 & 3", "第1-3章") from
// the quiz page, the announcements and the student's own note, and pick the course slides that
// match it. Used by frontend/ai-tutor/ai-review.js.
'use strict';

const REVIEW_SCOPE_LINE_RE = /chapter|chap\.|\bch\.?\s*\d|topic|lecture|\blect\b|\bweek|\bwk\b|\bbab\b|topik|minggu|kuliah|scope|cover|syllabus|skop|sukatan|include|范围|章|讲|周|主题/i;

// { lines: [sentences that talk about the scope], chapters: Set, topics: Set, lectures: Set, weeks: Set }
function reviewScopeParse(text) {
  const out = { lines: [], chapters: new Set(), topics: new Set(), lectures: new Set(), weeks: new Set() };
  const src = String(text || '');
  src.split(/\n|(?<=[.。;；!！?？])\s+/).forEach((line) => {
    const l = line.trim();
    if (l.length < 4 || l.length > 300) return;
    if (REVIEW_SCOPE_LINE_RE.test(l) && /\d/.test(l) && out.lines.length < 6 && !out.lines.includes(l)) out.lines.push(l);
  });
  const addRange = (set, a, b) => {
    const x = parseInt(a, 10);
    const y = b ? parseInt(b, 10) : x;
    if (!(x > 0 && x <= 30)) return;
    if (y >= x && y - x <= 15) for (let n = x; n <= y; n++) set.add(n);
    else set.add(x);
  };
  const scan = (re, set) => {
    let m;
    while ((m = re.exec(src)) !== null) {
      addRange(set, m[1], m[2]);
      // "Chapter 1, 2 and 4": pick up the trailing list.
      const tail = src.slice(m.index + m[0].length, m.index + m[0].length + 30);
      const more = tail.match(/^((?:\s*(?:,|&|and|dan|、|和)\s*\d{1,2})+)/i);
      if (more) more[1].replace(/\d{1,2}/g, (d) => { addRange(set, d); return d; });
    }
  };
  const range = '\\s*[#:.]?\\s*0*(\\d{1,2})(?:\\s*(?:-|–|—|to|until|hingga|sampai|~|至|到)\\s*(?:\\w+\\s*)?0*(\\d{1,2}))?';
  scan(new RegExp(`\\b(?:chapters?|chap\\.?|ch\\.?|bab)${range}`, 'gi'), out.chapters);
  scan(new RegExp(`\\b(?:topics?|topik)${range}`, 'gi'), out.topics);
  scan(new RegExp(`\\b(?:lectures?|lect\\.?|kuliah)${range}`, 'gi'), out.lectures);
  scan(new RegExp(`\\b(?:weeks?|wk|minggu)${range}`, 'gi'), out.weeks);
  let m;
  const zh = /第\s*(\d{1,2})\s*(?:(?:-|–|—|至|到|~)\s*(?:第\s*)?(\d{1,2}))?\s*(章|讲|周)/g;
  while ((m = zh.exec(src)) !== null) addRange(m[3] === '章' ? out.chapters : (m[3] === '讲' ? out.lectures : out.weeks), m[1], m[2]);
  return out;
}

function reviewScopeIsEmpty(scope) {
  return !scope.chapters.size && !scope.topics.size && !scope.lectures.size && !scope.weeks.size;
}

// Which numbers a slide's title / section name carries, by kind.
function reviewScopeOfFile(title, sectionName) {
  const t = `${title || ''}`;
  const s = `${sectionName || ''}`;
  const p = reviewScopeParse(`${t}\n${s}`);
  // Bare leading numbers such as "03 - Sorting.pdf" or "L3 Sorting" count as lecture / chapter numbers.
  const lead = t.match(/^\s*(?:l|lec|c|ch|t)?\s*0*(\d{1,2})\b/i);
  if (lead) {
    const n = parseInt(lead[1], 10);
    if (n > 0 && n <= 30) { p.lectures.add(n); p.chapters.add(n); p.topics.add(n); }
  }
  if (typeof weeklyMatExtractWeekNumbers === 'function') weeklyMatExtractWeekNumbers(s).forEach(n => p.weeks.add(n));
  return p;
}

function reviewScopeMatches(scope, fileScope) {
  const hit = (a, b) => Array.from(a).some(n => b.has(n));
  // Chapter, topic and lecture numbering is often shared on slides, so treat them as one family.
  const family = new Set([...scope.chapters, ...scope.topics, ...scope.lectures]);
  const fileFamily = new Set([...fileScope.chapters, ...fileScope.topics, ...fileScope.lectures]);
  return hit(family, fileFamily) || hit(scope.weeks, fileScope.weeks);
}

// Slide-like files of one course, in page order, with `matched` set when they fit the scope.
// PDF / PPTX duplicates of one deck are reduced to the preferred format (aiNotesCollectFiles does that).
async function reviewScopeCourseSlides(courseId, courseCode, scope) {
  if (typeof aiNotesCollectFiles !== 'function') return [];
  const all = await aiNotesCollectFiles();
  const code = String(courseCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const mine = all.filter((x) => {
    if (courseId && String(x.course.id) === String(courseId)) return true;
    return code && String(x.course.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '') === code;
  });
  return mine.map((x) => {
    const fs = reviewScopeOfFile(x.f.title, x.section && x.section.name);
    return Object.assign({}, x, { matched: !reviewScopeIsEmpty(scope) && reviewScopeMatches(scope, fs) });
  });
}
