// "AI Notes" in Materials: tick slide files, and each one is sent to the AI with the user's own notes
// prompt (Preferences -> AI Tutor) and saved as Markdown into the notes folder (e.g. an Obsidian
// vault synced by Google Drive). When a deck exists as both PDF and PPTX, the preferredDocFormat
// setting (default pdf) decides which one is used.
'use strict';

let aiNotesState = {
  files: [],
  busy: false,
  abort: null,
  results: {}
};

const AI_NOTES_DOC_EXTS = ['pdf', 'pptx', 'ppt', 'docx', 'doc'];

function aiNotesCourses() {
  if (typeof window !== 'undefined' && Array.isArray(window.coursesData) && window.coursesData.length) return window.coursesData;
  return (typeof materialsCoursesData !== 'undefined' && Array.isArray(materialsCoursesData)) ? materialsCoursesData : [];
}

function aiNotesFileExt(f) {
  const fromBadge = f && f.badge && f.badge.label ? String(f.badge.label).toLowerCase() : '';
  const fromField = f && f.ext ? String(f.ext).toLowerCase() : '';
  const fromTitle = aiTutorFileExt(f && f.title);
  const fromUrl = aiTutorFileExt(String((f && (f.realDownloadUrl || f.url)) || '').split('?')[0]);
  return fromField || fromTitle || (fromUrl !== 'php' ? fromUrl : '') || fromBadge || '';
}

function aiNotesBaseName(title) {
  return String(title || '').toLowerCase().replace(/\.[a-z0-9]{2,5}$/, '').replace(/\b(pdf|pptx?|slides?)\b/g, '').replace(/[^a-z0-9⺀-￿]+/g, ' ').trim();
}

function aiNotesGetDocFormat() {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.get(['preferredDocFormat'], (r) => resolve((r && r.preferredDocFormat) || 'pdf'));
    } catch (e) {
      resolve('pdf');
    }
  });
}

// All slide-like files, with PDF / PPTX duplicates of the same deck reduced to the preferred format.
async function aiNotesCollectFiles() {
  const pref = await aiNotesGetDocFormat();
  const out = [];
  aiNotesCourses().forEach((c) => {
    const perCourse = [];
    (c.sections || []).forEach((s) => {
      (s.files || []).forEach((f) => {
        if (!f || !f.url) return;
        const ext = aiNotesFileExt(f);
        if (ext && !AI_NOTES_DOC_EXTS.includes(ext)) return;
        perCourse.push({ f, ext, course: c, section: s, key: aiNotesBaseName(f.title) });
      });
    });
    if (pref !== 'both') {
      const want = pref === 'pptx' ? ['pptx', 'ppt'] : ['pdf'];
      const byKey = new Map();
      perCourse.forEach((x) => {
        if (!byKey.has(x.key)) byKey.set(x.key, []);
        byKey.get(x.key).push(x);
      });
      byKey.forEach((group) => {
        if (group.length > 1 && group.some(x => want.includes(x.ext))) {
          group.forEach((x) => { if (!want.includes(x.ext) && ['pdf', 'pptx', 'ppt'].includes(x.ext)) x.drop = true; });
        }
      });
    }
    perCourse.filter(x => !x.drop).forEach(x => out.push(x));
  });
  return out;
}

function aiNotesEnsureDialog() {
  let overlay = document.getElementById('ai-notes-modal');
  if (overlay) return overlay;
  overlay = document.createElement('div');
  overlay.id = 'ai-notes-modal';
  overlay.className = 'modal-overlay ait-overlay';
  overlay.style.display = 'none';
  overlay.innerHTML = `
    <div class="modal-card ait-card ait-notes-card" role="dialog" aria-modal="true">
      <div class="modal-header ait-header">
        <div class="ait-header-titles">
          <h3 id="ain-title" class="ait-title"></h3>
          <div id="ain-sub" class="ait-sub"></div>
        </div>
        <div class="ait-header-right">
          <button type="button" class="ai-usage-ring" id="ain-usage-ring" data-ai-usage-ring></button>
          <span id="ain-model" class="ait-model"></span>
          <button type="button" id="ain-close" class="modal-close-btn" title="Close">✕</button>
        </div>
      </div>
      <div class="ait-body ain-body">
        <input type="search" class="ait-input" id="ain-search">
        <div class="ain-list" id="ain-list"></div>
        <div class="ain-meta">
          <div id="ain-prompt" class="ait-muted ait-small"></div>
          <div class="ain-folder-row">
            <span id="ain-folder" class="ait-small"></span>
            <button type="button" class="btn-wireframe ait-tool" id="ain-folder-btn"></button>
          </div>
          <div id="ain-warn" class="ait-muted ait-small"></div>
        </div>
        <div class="ain-footer">
          <span id="ain-status" class="ait-small"></span>
          <button type="button" class="btn-cta-solid ait-btn" id="ain-go"></button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const close = () => {
    if (aiNotesState.abort) aiNotesState.abort.abort();
    overlay.style.display = 'none';
  };
  overlay.querySelector('#ain-close').onclick = close;
  overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  overlay.querySelector('#ain-search').oninput = () => aiNotesRenderList();
  overlay.querySelector('#ain-go').onclick = () => {
    if (aiNotesState.busy) {
      if (aiNotesState.abort) aiNotesState.abort.abort();
      return;
    }
    aiNotesGenerate();
  };
  overlay.querySelector('#ain-folder-btn').onclick = async () => {
    try {
      await aiNotesPickDir();
    } catch (e) { /* cancelled */ }
    aiNotesRenderMeta();
    if (typeof aiTutorRenderPrefCard === 'function') aiTutorRenderPrefCard();
  };
  return overlay;
}

async function aiNotesOpen() {
  if (aiTutorIsSmallSurface() && typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
    chrome.tabs.create({ url: chrome.runtime.getURL('popup/popup.html?mode=full&view=materials&aiNotes=1') });
    window.close();
    return;
  }
  const overlay = aiNotesEnsureDialog();
  aiTutorState.settings = await aiTutorLoadSettings();
  overlay.style.display = 'flex';
  const items = await aiNotesCollectFiles();
  const inspected = (typeof materialsCurrentInspectedFile !== 'undefined' && materialsCurrentInspectedFile) ? materialsCurrentInspectedFile : null;
  const checkedCount = items.filter(x => x.f.checked === true).length;
  aiNotesState.files = items.map((x) => ({
    ...x,
    selected: inspected ? (x.f === inspected || x.f.id === inspected.id) : (checkedCount > 0 && checkedCount <= 8 && x.f.checked === true)
  }));
  aiNotesState.results = {};
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('ain-title', aiT('notesTitle'));
  set('ain-sub', aiT('notesHint'));
  set('ain-model', aiTutorModelLabel(aiTutorState.settings));
  if (typeof aiUsageRingRefresh === 'function') aiUsageRingRefresh();
  document.getElementById('ain-search').placeholder = aiT('search');
  set('ain-status', aiTutorHasKey(aiTutorState.settings) ? '' : aiT('needKey'));
  aiNotesRenderList();
  aiNotesRenderMeta();
}

function aiNotesRenderList() {
  const listEl = document.getElementById('ain-list');
  if (!listEl) return;
  const q = (document.getElementById('ain-search').value || '').trim().toLowerCase();
  const files = aiNotesState.files;
  if (!files.length) {
    listEl.innerHTML = `<div class="ait-empty">${aiTutorEsc(aiT('notesNoFiles'))}</div>`;
    aiNotesUpdateGo();
    return;
  }
  const groups = new Map();
  files.forEach((x, i) => {
    if (q && !`${x.f.title} ${x.course.code} ${x.section.name}`.toLowerCase().includes(q)) return;
    const key = `${x.course.code || ''} ${x.course.title || ''}`.trim();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(i);
  });
  let html = '';
  groups.forEach((idxs, courseName) => {
    html += `<div class="ain-course"><div class="ain-course-name">${aiTutorEsc(courseName)}</div>`;
    idxs.forEach((i) => {
      const x = files[i];
      const r = aiNotesState.results[i];
      let status = '';
      if (r) {
        if (r.state === 'working') status = `<span class="ait-file-status ait-st-loading">${aiTutorEsc(r.text || aiT('notesWorking'))}</span>`;
        else if (r.state === 'done') status = `<span class="ait-file-status ait-st-ready">${aiTutorEsc(aiT(r.where === 'folder' ? 'saved' : 'savedDownloads', { path: r.path }))}</span> <button type="button" class="ait-tool" data-preview="${i}">${aiTutorEsc(aiT('preview'))}</button>`;
        else if (r.state === 'error') status = `<span class="ait-file-status ait-st-skipped">${aiTutorEsc(r.text)}</span>`;
      }
      html += `
        <div class="ain-file-wrap">
          <label class="ait-file">
            <input type="checkbox" data-i="${i}"${x.selected ? ' checked' : ''}${aiNotesState.busy ? ' disabled' : ''}>
            <span class="wk-dl-badge">${aiTutorEsc((x.ext || 'file').toUpperCase())}</span>
            <span class="ait-file-name" title="${aiTutorEsc(x.f.title)}">${aiTutorEsc(x.f.title)}</span>
            <span class="ain-section">${aiTutorEsc(x.section.name || '')}</span>
          </label>
          ${status ? `<div class="ain-file-status">${status}</div>` : ''}
          ${r && r.showPreview ? `<div class="ait-md ain-preview">${aiTutorRenderMarkdown(r.markdown || '')}</div>` : ''}
        </div>`;
    });
    html += '</div>';
  });
  listEl.innerHTML = html || `<div class="ait-empty">${aiTutorEsc(aiT('notesNoFiles'))}</div>`;
  listEl.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
    cb.onchange = () => {
      files[Number(cb.dataset.i)].selected = cb.checked;
      aiNotesUpdateGo();
    };
  });
  listEl.querySelectorAll('[data-preview]').forEach((b) => {
    b.onclick = () => {
      const r = aiNotesState.results[Number(b.dataset.preview)];
      if (r) r.showPreview = !r.showPreview;
      aiNotesRenderList();
    };
  });
  aiNotesUpdateGo();
}

async function aiNotesRenderMeta() {
  const s = aiTutorState.settings || {};
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('ain-prompt', (s.notesPrompt || '').trim() ? aiT('notesPromptCustom') : aiT('notesPromptDefault'));
  const dir = await aiNotesGetDir();
  set('ain-folder', dir ? aiT('notesFolder', { name: dir.name }) : aiT('notesNoFolder'));
  const btn = document.getElementById('ain-folder-btn');
  if (btn) {
    btn.textContent = aiT('notesChoose');
    btn.style.display = aiNotesCanPickFolder() ? '' : 'none';
  }
}

function aiNotesUpdateGo() {
  const n = aiNotesState.files.filter(x => x.selected).length;
  const go = document.getElementById('ain-go');
  if (go) {
    go.textContent = aiNotesState.busy ? aiT('stop') : aiT('notesGenerate', { n });
    go.disabled = !aiNotesState.busy && (n === 0 || !aiTutorHasKey(aiTutorState.settings));
  }
  const warn = document.getElementById('ain-warn');
  if (warn) {
    const hasPptx = aiNotesState.files.some(x => x.selected && ['pptx', 'ppt'].includes(x.ext));
    warn.textContent = [n > 5 ? aiT('notesManyWarn') : '', hasPptx ? aiT('pptxNote') : ''].filter(Boolean).join(' ');
  }
}

function aiNotesSystemPrompt() {
  const s = aiTutorState.settings || {};
  const lang = aiTutorReplyLanguageName(s);
  const rules = (s.notesPrompt || '').trim();
  if (rules) {
    return [
      'You turn university lecture slides into study notes. Follow the student\'s note-taking rules below; where they conflict with anything else here, the rules win.',
      '<note_rules>',
      rules,
      '</note_rules>',
      '',
      `Output only the note as Markdown, ready to save as a .md file in an Obsidian vault: no preamble, no closing remarks, no code fence around the whole note. Write in ${lang} unless the rules say otherwise.`
    ].join('\n');
  }
  return [
    'You turn university lecture slides into clear study notes for Obsidian.',
    '- Start with a level-1 heading naming the lecture topic, then a `> [!summary]` callout with the main ideas in 3-5 bullets.',
    '- Follow the slides\' order with `##` sections. Explain each idea in your own words, more completely than the slides, but stay faithful to them; mark anything you add beyond the slides as such.',
    '- Use callouts for definitions (`> [!note]`), worked examples (`> [!example]`) and pitfalls (`> [!warning]`).',
    '- Use LaTeX ($...$ inline, $$...$$ for display) for maths, and a Mermaid diagram (```mermaid) where a process, hierarchy or comparison is clearer as a diagram.',
    '- End with `## Self-test`: 4-6 questions, each in a collapsed `> [!question]-` callout with the answer inside.',
    `- Write in ${lang}; keep technical terms in their original language.`,
    'Output only the note as Markdown, with no preamble and no code fence around the whole note.'
  ].join('\n');
}

// One slide file -> one Markdown note in the notes folder. x: { f, course, section }.
// prefetched: optional { blob, filename } already downloaded (the weekly routine passes it).
// onPhase('start' | 'writing', chars). Returns { path, where, markdown }.
async function aiNotesGenerateOne(settings, dir, x, prefetched, onPhase, signal) {
  const phase = typeof onPhase === 'function' ? onPhase : () => {};
  const got = prefetched || await materialsFetchFileWithRedirect(x.f.url, x.f.title, ['.pdf', '.pptx', '.ppt', '.docx', '.doc']);
  if (!got) throw new Error(aiT('reason_download'));
  const part = await aiTutorFileToPart(got.blob, got.filename);
  if (part.kind === 'skip') throw new Error(aiT('reason_' + part.reason));
  await aiTutorFitPdfBudget([part]);
  phase('start', 0);
  const courseLabel = `${x.course.code || ''} ${x.course.title || ''}`.trim();
  const res = await aiTutorStream(settings, {
    system: aiNotesSystemPrompt(),
    history: [{
      role: 'user',
      parts: [part, { kind: 'text', text: `Course: ${courseLabel}\nSection: ${(x.section && x.section.name) || ''}\nFile: ${got.filename}\n\nTurn these slides into study notes.` }]
    }],
    effort: 'medium',
    maxTokens: 64000,
    source: 'notes'
  }, (full) => phase('writing', full.length), signal);
  if (res.stopReason === 'refusal') throw new Error(aiT('refusal'));
  let md = res.text.replace(/^\s*```(?:markdown|md)?\s*\n([\s\S]*?)\n```\s*$/, '$1');
  if (res.stopReason === 'max_tokens' || res.stopReason === 'length') md += `\n\n${aiT('cutOff')}\n`;
  const base = got.filename.replace(/\.[a-z0-9]{2,5}$/i, '');
  const saved = await aiNotesSaveMarkdown(dir, x.course.code || courseLabel, base, md);
  if (typeof matStatusRecordNote === 'function') matStatusRecordNote(base, saved.path);
  return { path: saved.path, where: saved.where, markdown: md };
}

async function aiNotesGenerate() {
  const s = aiTutorState.settings;
  if (!aiTutorHasKey(s)) return;
  // Ask for folder access first, while the click still counts as a user gesture.
  const dir = await aiNotesEnsureDirPermission();
  const chosen = aiNotesState.files.map((x, i) => ({ x, i })).filter(({ x }) => x.selected);
  if (!chosen.length) return;
  aiNotesState.busy = true;
  aiNotesState.abort = new AbortController();
  const signal = aiNotesState.abort.signal;
  let ok = 0;
  let failed = 0;
  aiNotesUpdateGo();
  const statusEl = document.getElementById('ain-status');

  for (const { x, i } of chosen) {
    if (signal.aborted) break;
    const r = { state: 'working', text: aiT('fileLoading') };
    aiNotesState.results[i] = r;
    aiNotesRenderList();
    try {
      const saved = await aiNotesGenerateOne(s, dir, x, null, (phase, chars) => {
        r.text = phase === 'writing' ? `${aiT('notesWorking')} ${chars.toLocaleString()} chars` : aiT('notesWorking');
        if (phase === 'start') { aiNotesRenderList(); return; }
        const el = document.querySelector(`#ain-list input[data-i="${i}"]`);
        const st = el && el.closest('.ain-file-wrap') && el.closest('.ain-file-wrap').querySelector('.ait-st-loading');
        if (st) st.textContent = r.text;
      }, signal);
      Object.assign(r, { state: 'done', path: saved.path, where: saved.where, markdown: saved.markdown });
      ok++;
    } catch (e) {
      r.state = 'error';
      r.text = e && e.name === 'AbortError' ? aiT('stop') : ((e && e.code === 'NO_KEY') ? aiT('needKey') : (aiT('errorPrefix') + ((e && e.message) || String(e))));
      failed++;
    }
    aiNotesRenderList();
  }
  aiNotesState.busy = false;
  aiNotesState.abort = null;
  if (statusEl) statusEl.textContent = aiT('notesDone', { ok, failed });
  aiNotesRenderList();
}

function aiNotesBindEntryButton() {
  const btn = document.getElementById('btn-ai-notes');
  if (btn) btn.onclick = () => aiNotesOpen();
  if (new URLSearchParams(window.location.search).get('aiNotes') === '1') {
    setTimeout(() => aiNotesOpen(), 1200);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', aiNotesBindEntryButton);
} else {
  aiNotesBindEntryButton();
}
