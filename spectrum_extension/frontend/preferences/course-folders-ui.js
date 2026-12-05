// Preferences card "Course folders": for each course, which subfolder of the materials folder and of
// the notes folder it uses. Suggestions come from courseFolderBestMatch (backend/materials/course-folders.js);
// "New folder" means "<code> <title>" (materials) / "<code>" (notes) is created on first save.
'use strict';

const COURSE_FOLDERS_UI_I18N = {
  en: {
    title: 'COURSE FOLDERS', badge: 'MATCH',
    desc: 'Already have your own subject folders? Files and notes go into the folder matched to each course instead of a new one. Matches are suggested from the course code or name; change any of them here.',
    course: 'Course', materials: 'Materials folder', notes: 'Notes folder', auto: 'Suggested: {name}', createNew: 'New folder', none: 'Choose the folder in its card above first',
    allow: 'Allow reading the folders', saved: 'Saved'
  },
  zh: {
    title: '课程文件夹', badge: '匹配',
    desc: '已经按科目建好文件夹了？资料和笔记会存进匹配到的那个文件夹，不会再新建。会按课程代码或课程名自动推荐，在这里可以逐个修改。',
    course: '课程', materials: '资料文件夹', notes: '笔记文件夹', auto: '推荐：{name}', createNew: '新建文件夹', none: '请先在上面的卡片里选好文件夹',
    allow: '授权读取文件夹列表', saved: '已保存'
  },
  bm: {
    title: 'FOLDER KURSUS', badge: 'PADAN',
    desc: 'Sudah ada folder subjek sendiri? Fail dan nota disimpan ke folder yang dipadankan, bukan folder baharu. Padanan dicadangkan dari kod atau nama kursus; ubah di sini.',
    course: 'Kursus', materials: 'Folder bahan', notes: 'Folder nota', auto: 'Cadangan: {name}', createNew: 'Folder baharu', none: 'Pilih folder dalam kad di atas dahulu',
    allow: 'Benarkan baca senarai folder', saved: 'Disimpan'
  }
};

function courseFoldersUiT(key, params) {
  const lang = (typeof currentLang === 'string' && COURSE_FOLDERS_UI_I18N[currentLang]) ? currentLang : 'en';
  let s = COURSE_FOLDERS_UI_I18N[lang][key] || COURSE_FOLDERS_UI_I18N.en[key] || key;
  Object.keys(params || {}).forEach((k) => { s = s.split(`{${k}}`).join(String(params[k])); });
  return s;
}

function courseFoldersUiCourses() {
  const list = (typeof window !== 'undefined' && Array.isArray(window.coursesData)) ? window.coursesData
    : ((typeof coursesData !== 'undefined' && Array.isArray(coursesData)) ? coursesData : []);
  const seen = new Set();
  return list.filter(c => c && c.code && !seen.has(c.code) && seen.add(c.code));
}

async function courseFoldersUiRoot(kind) {
  if (kind === 'notes') return (typeof aiNotesGetDir === 'function') ? aiNotesGetDir() : null;
  return (typeof weeklyMatIdbGet === 'function') ? weeklyMatIdbGet(WEEKLY_MAT_DIR_KEY) : null;
}

async function courseFoldersUiRender() {
  const card = document.getElementById('group-course-folders');
  if (!card || typeof courseFolderLoadMap !== 'function') return;
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const map = await courseFolderLoadMap();
  const info = {};
  let needAllow = false;
  for (const kind of ['materials', 'notes']) {
    const root = await courseFoldersUiRoot(kind);
    let names = [];
    if (root) {
      let p = 'prompt';
      try { p = await root.queryPermission({ mode: 'read' }); } catch (e) {}
      if (p === 'granted') names = await courseFolderListSubdirs(root);
      else needAllow = true;
    }
    info[kind] = { root, names };
  }
  const courses = courseFoldersUiCourses();
  const select = (kind, course) => {
    const { root, names } = info[kind];
    if (!root) return `<span class="pref-row-subtitle">${esc(courseFoldersUiT('none'))}</span>`;
    const key = courseFolderKey(course);
    const current = map[kind][key] || '';
    const suggested = current ? '' : courseFolderBestMatch(course, names);
    const all = Array.from(new Set(names.concat(current ? [current] : [])));
    const opts = [`<option value="">${esc(suggested ? courseFoldersUiT('auto', { name: suggested }) : courseFoldersUiT('createNew'))}</option>`]
      .concat(all.map(n => `<option value="${esc(n)}"${n === current ? ' selected' : ''}>📁 ${esc(n)}</option>`));
    return `<select class="pref-select cf-select" data-cf-kind="${kind}" data-cf-course="${esc(course.code)}">${opts.join('')}</select>`;
  };
  card.innerHTML = `
    <div class="pref-card-header">
      <div class="pref-card-title-wrap">
        <span class="pref-bullet pref-bullet-black">●</span>
        <h3 class="pref-card-title">${esc(courseFoldersUiT('title'))}</h3>
      </div>
      <span class="pref-badge pref-badge-subtle">${esc(courseFoldersUiT('badge'))}</span>
    </div>
    <p class="pref-card-desc">${esc(courseFoldersUiT('desc'))}</p>
    ${needAllow ? `<button type="button" class="pref-wireframe-btn" id="cf-allow">${esc(courseFoldersUiT('allow'))}</button>` : ''}
    <div class="cf-table">
      <div class="cf-head">${esc(courseFoldersUiT('course'))}</div><div class="cf-head">${esc(courseFoldersUiT('materials'))}</div><div class="cf-head">${esc(courseFoldersUiT('notes'))}</div>
      ${courses.map(c => `<div class="cf-course" title="${esc(c.title || '')}">${esc(c.code)}</div><div>${select('materials', c)}</div><div>${select('notes', c)}</div>`).join('')}
    </div>
    <div class="pref-row-subtitle" id="cf-status"></div>`;
}

function courseFoldersUiBind() {
  const card = document.getElementById('group-course-folders');
  if (!card || card.dataset.bound) return;
  card.dataset.bound = '1';
  card.addEventListener('change', async (e) => {
    const sel = e.target.closest('.cf-select');
    if (!sel) return;
    const course = courseFoldersUiCourses().find(c => c.code === sel.dataset.cfCourse) || { code: sel.dataset.cfCourse };
    await courseFolderSetMapping(sel.dataset.cfKind, course, sel.value);
    const st = document.getElementById('cf-status');
    if (st) st.textContent = courseFoldersUiT('saved');
  });
  card.addEventListener('click', async (e) => {
    if (!(e.target.closest && e.target.closest('#cf-allow'))) return;
    for (const kind of ['materials', 'notes']) {
      const root = await courseFoldersUiRoot(kind);
      if (!root) continue;
      try { await root.requestPermission({ mode: 'read' }); } catch (err) {}
    }
    courseFoldersUiRender();
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('[data-lang]')) setTimeout(courseFoldersUiRender, 80);
  });
}

function courseFoldersUiInit() {
  courseFoldersUiBind();
  courseFoldersUiRender();
  // Courses arrive from the cache after boot; folder choices can change in the cards above.
  setTimeout(courseFoldersUiRender, 2500);
  const prefTab = document.querySelector('.tab-btn[data-tab="tab-filters"]');
  if (prefTab) prefTab.addEventListener('click', () => setTimeout(courseFoldersUiRender, 200));
  const railPref = document.getElementById('rail-btn-pref');
  if (railPref) railPref.addEventListener('click', () => setTimeout(courseFoldersUiRender, 200));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', courseFoldersUiInit);
} else {
  courseFoldersUiInit();
}
