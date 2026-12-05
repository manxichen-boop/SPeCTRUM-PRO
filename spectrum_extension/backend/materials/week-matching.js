// Weekly materials: decide which scanned course files belong to a given academic week.
// Pure data helpers (no DOM). Used by frontend/materials/materials-weekly-download.js.
'use strict';

  const WEEKLY_MAT_MONTHS = {
    jan: 0, january: 0, januari: 0,
    feb: 1, february: 1, februari: 1,
    mar: 2, march: 2, mac: 2,
    apr: 3, april: 3,
    may: 4, mei: 4,
    jun: 5, june: 5,
    jul: 6, july: 6, julai: 6,
    aug: 7, august: 7, ogos: 7, ogo: 7,
    sep: 8, sept: 8, september: 8,
    oct: 9, october: 9, okt: 9, oktober: 9,
    nov: 10, november: 10,
    dec: 11, december: 11, dis: 11, disember: 11
  };

  // Monday 00:00 (local) of the week that contains `date`.
  function weeklyMatMondayOf(date) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const diffToMonday = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - diffToMonday);
    return d;
  }

  // Current academic week number and the Monday..Sunday range of week `weekNum`
  // (defaults to the current week), using the same engine as the header "SEM WK" pill.
  function weeklyMatGetWeekRange(weekNum, today = new Date()) {
    let currentWeek = 1;
    try {
      if (typeof popupGetUmAcademicInfo === 'function') {
        currentWeek = parseInt(popupGetUmAcademicInfo(today).weekNum, 10) || 1;
      }
    } catch (e) {}
    const target = (Number.isFinite(weekNum) && weekNum > 0) ? weekNum : currentWeek;
    let start = null;
    // Skips the mid-semester break weeks set in Preferences.
    if (typeof popupTeachingWeekMonday === 'function') {
      try { start = popupTeachingWeekMonday(target, today); } catch (e) { start = null; }
    }
    if (!start) {
      start = weeklyMatMondayOf(today);
      start.setDate(start.getDate() + (target - currentWeek) * 7);
    }
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return { weekNum: target, currentWeek, start, end };
  }

  // Every week number a text mentions: "Week 9", "WK09", "W9", "Minggu 9", "第9周", "Week 8-10", "Week 9 & 10".
  function weeklyMatExtractWeekNumbers(text) {
    const found = new Set();
    if (!text || typeof text !== 'string') return found;
    const re = /(?:^|[^a-z])(?:week|wk|minggu|w)\s*[-_.:#]?\s*0*(\d{1,2})(?:\s*(?:-|–|—|to|until|hingga|&|and|dan|,|\/)\s*(?:(?:week|wk|minggu|w)\s*)?0*(\d{1,2}))?(?!\d)/gi;
    let m;
    while ((m = re.exec(text)) !== null) {
      const a = parseInt(m[1], 10);
      const b = m[2] ? parseInt(m[2], 10) : NaN;
      if (a > 0 && a <= 20) found.add(a);
      if (Number.isFinite(b) && b > a && b <= 20 && b - a <= 4) {
        for (let n = a + 1; n <= b; n++) found.add(n);
      } else if (Number.isFinite(b) && b > 0 && b <= 20 && m[0].match(/&|and|dan|,|\//i)) {
        found.add(b);
      }
    }
    const zh = /第\s*0*(\d{1,2})\s*周/g;
    while ((m = zh.exec(text)) !== null) {
      const n = parseInt(m[1], 10);
      if (n > 0 && n <= 20) found.add(n);
    }
    return found;
  }

  // Pick the year that puts (month, day) closest to the reference date.
  function weeklyMatResolveYear(month, day, year, ref) {
    if (Number.isFinite(year)) {
      const y = year < 100 ? 2000 + year : year;
      return new Date(y, month, day);
    }
    const candidates = [ref.getFullYear() - 1, ref.getFullYear(), ref.getFullYear() + 1].map(y => new Date(y, month, day));
    candidates.sort((x, y) => Math.abs(x - ref) - Math.abs(y - ref));
    return candidates[0];
  }

  // Dates written in a Moodle "weekly format" section name, e.g. "1 December - 7 December",
  // "Dec 1 - Dec 7, 2026", "01/12/2026 - 07/12/2026". Returns { start, end } or null.
  function weeklyMatExtractDateRange(text, ref) {
    if (!text || typeof text !== 'string') return null;
    const dates = [];
    const monthNames = Object.keys(WEEKLY_MAT_MONTHS).sort((a, b) => b.length - a.length).join('|');
    const dayMonth = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthNames})\\.?(?:\\s+(\\d{4}))?\\b`, 'gi');
    const monthDay = new RegExp(`\\b(${monthNames})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, 'gi');
    const numeric = /\b(\d{1,2})[\/.](\d{1,2})(?:[\/.](\d{2,4}))?\b/g;
    let m;
    while ((m = dayMonth.exec(text)) !== null) {
      dates.push({ idx: m.index, day: parseInt(m[1], 10), month: WEEKLY_MAT_MONTHS[m[2].toLowerCase()], year: m[3] ? parseInt(m[3], 10) : NaN });
    }
    if (dates.length === 0) {
      while ((m = monthDay.exec(text)) !== null) {
        dates.push({ idx: m.index, day: parseInt(m[2], 10), month: WEEKLY_MAT_MONTHS[m[1].toLowerCase()], year: m[3] ? parseInt(m[3], 10) : NaN });
      }
    }
    if (dates.length === 0) {
      while ((m = numeric.exec(text)) !== null) {
        // Malaysia writes day/month.
        dates.push({ idx: m.index, day: parseInt(m[1], 10), month: parseInt(m[2], 10) - 1, year: m[3] ? parseInt(m[3], 10) : NaN });
      }
    }
    const valid = dates.filter(d => d.month >= 0 && d.month <= 11 && d.day >= 1 && d.day <= 31).sort((a, b) => a.idx - b.idx);
    if (valid.length === 0) return null;
    // A year written only on the last date applies to the first one too.
    const lastYear = valid[valid.length - 1].year;
    const first = valid[0];
    const last = valid[valid.length - 1];
    const start = weeklyMatResolveYear(first.month, first.day, Number.isFinite(first.year) ? first.year : lastYear, ref);
    let end = weeklyMatResolveYear(last.month, last.day, last.year, ref);
    if (end < start) end = new Date(end.getFullYear() + 1, end.getMonth(), end.getDate());
    end.setHours(23, 59, 59, 999);
    if ((end - start) > 45 * 24 * 3600 * 1000) return null; // too wide to be a weekly section
    return { start, end };
  }

  // 'slides' | 'tutorial' | 'other'
  function weeklyMatClassifyFile(file) {
    const title = `${file?.title || ''} ${file?.url || ''}`.toLowerCase();
    const label = String(file?.badge?.label || '').toUpperCase();
    if (/tutorial|\btut\b|\blab\b|labsheet|lab sheet|practical|exercise|worksheet|problem set|question|latihan|amali|soalan|\bquiz\b/.test(title)) return 'tutorial';
    if (label === 'PPTX' || label === 'PPT' || /\.pptx?\b/.test(title)) return 'slides';
    if (/slide|lecture|\blect\b|note|chapter|topic|kuliah|nota|bab\b/.test(title)) return 'slides';
    return 'other';
  }

  // Files for one week across all scanned courses.
  // Returns [{ course, sectionName, file, category, reason }].
  function weeklyMatFindWeekFiles(courses, weekRange) {
    const results = [];
    const seen = new Set();
    const n = weekRange.weekNum;
    (courses || []).forEach(course => {
      (course.sections || []).forEach(sec => {
        const secName = sec.name || '';
        let secReason = '';
        if (weeklyMatExtractWeekNumbers(secName).has(n)) {
          secReason = 'section-week';
        } else {
          const range = weeklyMatExtractDateRange(secName, weekRange.start);
          if (range && range.start <= weekRange.end && range.end >= weekRange.start) secReason = 'section-date';
        }
        (sec.files || []).forEach(file => {
          let reason = secReason;
          if (!reason && weeklyMatExtractWeekNumbers(file.title || '').has(n)) reason = 'file-week';
          if (!reason) return;
          const key = `${course.id}|${file.url}`;
          if (seen.has(key)) return;
          seen.add(key);
          results.push({ course, sectionName: secName, file, category: weeklyMatClassifyFile(file), reason });
        });
      });
    });
    return results;
  }

  // Shared chrome.storage.local key: preferred format when a material exists as both PDF and PPTX.
  // Values: 'pdf' (default) | 'pptx' | 'both'. Other features (e.g. AI) may read it too.
  const PREFERRED_DOC_FORMAT_KEY = 'preferredDocFormat';
  const PREFERRED_DOC_FORMAT_DEFAULT = 'pdf';

  async function weeklyMatLoadPreferredFormat() {
    try {
      const stored = await chrome.storage.local.get({ [PREFERRED_DOC_FORMAT_KEY]: PREFERRED_DOC_FORMAT_DEFAULT });
      const v = stored[PREFERRED_DOC_FORMAT_KEY];
      return ['pdf', 'pptx', 'both'].includes(v) ? v : PREFERRED_DOC_FORMAT_DEFAULT;
    } catch (e) {
      return PREFERRED_DOC_FORMAT_DEFAULT;
    }
  }

  function weeklyMatDocKind(file) {
    const label = String(file?.badge?.label || '').toUpperCase();
    const text = `${file?.title || ''} ${file?.url || ''}`.toLowerCase();
    if (label === 'PDF' || /\.pdf\b/.test(text)) return 'pdf';
    if (label === 'PPTX' || label === 'PPT' || /\.pptx?\b/.test(text)) return 'pptx';
    return '';
  }

  // Same material name regardless of extension / "(PDF)" / "pptx version" wording.
  function weeklyMatDocBaseName(title) {
    return String(title || '')
      .toLowerCase()
      .replace(/\.(pdf|pptx?)\b/g, ' ')
      .replace(/\b(pdf|pptx?|powerpoint|version|ver|slides?)\b/g, ' ')
      .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '');
  }

  // Drops the non-preferred copy when one course has the same material as both PDF and PPTX.
  // A material that only exists in one format is always kept.
  function weeklyMatApplyFormatPreference(matches, preferred) {
    if (preferred !== 'pdf' && preferred !== 'pptx') return matches;
    const groups = new Map();
    matches.forEach(m => {
      const kind = weeklyMatDocKind(m.file);
      const base = weeklyMatDocBaseName(m.file.title);
      if (!kind || !base) return;
      const key = `${m.course.id}|${base}`;
      if (!groups.has(key)) groups.set(key, new Set());
      groups.get(key).add(kind);
    });
    return matches.filter(m => {
      const kind = weeklyMatDocKind(m.file);
      const base = weeklyMatDocBaseName(m.file.title);
      if (!kind || !base) return true;
      const kinds = groups.get(`${m.course.id}|${base}`);
      return !(kinds && kinds.size > 1 && kind !== preferred);
    });
  }
