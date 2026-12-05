// AI Tutor dialog: pick a pending task -> read its page and attachments -> choose chat / study notes /
// mind map -> stream the tutor's reply and keep chatting. Opened from the Due detail pane, the
// full-tab rail and the popup header (the popup hands off to the full tab, which stays open).
'use strict';

let aiTutorState = {
  kind: 'task',           // 'task' (assignment tutoring) | 'review' (test revision, frontend/ai-tutor/ai-review.js)
  review: null,
  step: 'pick',
  settings: null,
  src: null,
  context: null,
  fileRows: [],
  mode: 'chat',
  history: [],
  firstAssistantIndex: -1,
  busy: false,
  abort: null,
  mapView: 'map'
};

function aiTutorIsSmallSurface() {
  const q = window.location.search || '';
  return !q.includes('mode=full') && !q.includes('mode=detached');
}

function aiTutorIsDark() {
  const t = document.documentElement.getAttribute('data-theme') || '';
  return t.includes('dark');
}

function aiTutorParseDue(a) {
  if (!a || !a.dueDate) return null;
  if (typeof duParseDueMs === 'function') return duParseDueMs(a.dueDate);
  const ms = Date.parse(a.dueDate);
  return Number.isFinite(ms) ? ms : null;
}

function aiTutorPendingTasks() {
  const list = (typeof assignmentsData !== 'undefined' && Array.isArray(assignmentsData)) ? assignmentsData : [];
  const now = Date.now();
  const seen = new Set();
  const out = [];
  list.forEach((a) => {
    if (!a || a.isNotice === true || a.isSubmitted) return;
    if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(a)) return;
    const key = String(a.id || a.title);
    if (seen.has(key)) return;
    seen.add(key);
    const dueMs = aiTutorParseDue(a);
    if (dueMs !== null && dueMs < now - 14 * 86400000) return; // long gone
    out.push({ a, dueMs });
  });
  out.sort((x, y) => (x.dueMs === null) - (y.dueMs === null) || (x.dueMs || 0) - (y.dueMs || 0));
  return out;
}

function aiTutorDueLabel(dueMs) {
  if (dueMs === null) return aiT('noDue');
  const when = new Date(dueMs).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  if (dueMs < Date.now()) return `${aiT('overdue')} · ${when}`;
  if (typeof duFormatCountdown === 'function') {
    const c = duFormatCountdown(dueMs, Date.now());
    if (c && c.text) return `${c.text} · ${when}`;
  }
  return when;
}

// --- Dialog shell -------------------------------------------------------------------------------

function aiTutorEnsureDialog() {
  let overlay = document.getElementById('ai-tutor-modal');
  if (overlay) return overlay;
  overlay = document.createElement('div');
  overlay.id = 'ai-tutor-modal';
  overlay.className = 'modal-overlay ait-overlay';
  overlay.style.display = 'none';
  overlay.innerHTML = `
    <div class="modal-card ait-card" role="dialog" aria-modal="true">
      <div class="modal-header ait-header">
        <div class="ait-header-left">
          <button type="button" class="btn-wireframe ait-back" id="ait-back"></button>
          <div class="ait-header-titles">
            <h3 id="ait-title" class="ait-title"></h3>
            <div id="ait-subtitle" class="ait-sub"></div>
          </div>
        </div>
        <div class="ait-header-right">
          <button type="button" class="ai-usage-ring" id="ait-usage-ring" data-ai-usage-ring></button>
          <span id="ait-model" class="ait-model"></span>
          <button type="button" id="ait-close" class="modal-close-btn" title="Close">✕</button>
        </div>
      </div>
      <div class="ait-body" id="ait-body"></div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('#ait-close').onclick = () => aiTutorClose();
  overlay.querySelector('#ait-back').onclick = () => aiTutorBack();
  overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') aiTutorClose(); });
  return overlay;
}

function aiTutorClose() {
  if (aiTutorState.abort) aiTutorState.abort.abort();
  const overlay = document.getElementById('ai-tutor-modal');
  if (overlay) overlay.style.display = 'none';
}

function aiTutorBack() {
  if (aiTutorState.busy && aiTutorState.abort) aiTutorState.abort.abort();
  if (aiTutorState.kind === 'review' && typeof aiReviewRenderPrep === 'function') {
    if (aiTutorState.step === 'chat') aiReviewRenderPrep();
    else { aiTutorState.kind = 'task'; aiTutorState.src = null; aiTutorState.history = []; aiTutorRenderPick(); }
    return;
  }
  if (aiTutorState.step === 'chat') aiTutorRenderPrep();
  else aiTutorRenderPick();
}

function aiTutorSetHeader(title, subtitle, showBack) {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('ait-title', title);
  set('ait-subtitle', subtitle || '');
  set('ait-model', aiTutorModelLabel(aiTutorState.settings));
  if (typeof aiUsageRingRefresh === 'function') aiUsageRingRefresh();
  const back = document.getElementById('ait-back');
  if (back) {
    back.textContent = aiT('back');
    back.style.display = showBack ? '' : 'none';
  }
}

async function aiTutorOpen(opts) {
  const options = opts || {};
  if (aiTutorIsSmallSurface() && typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
    // A long tutoring chat needs a page that stays open; the popup closes on any outside click.
    const q = `mode=full&aiTutor=1${options.assignmentId ? `&aiAssign=${encodeURIComponent(options.assignmentId)}` : ''}`;
    chrome.tabs.create({ url: chrome.runtime.getURL(`popup/popup.html?${q}`) });
    window.close();
    return;
  }
  const overlay = aiTutorEnsureDialog();
  aiTutorState.settings = await aiTutorLoadSettings();
  overlay.style.display = 'flex';
  if (!aiTutorHasKey(aiTutorState.settings)) {
    aiTutorRenderNeedKey();
    return;
  }
  if (options.assignmentId) {
    const list = (typeof assignmentsData !== 'undefined' && Array.isArray(assignmentsData)) ? assignmentsData : [];
    const hit = list.find(a => a && String(a.id) === String(options.assignmentId));
    if (hit) {
      aiTutorSelectTask(hit);
      return;
    }
  }
  if (aiTutorState.step === 'chat' && aiTutorState.history.length) {
    aiTutorRenderChat();
    return;
  }
  aiTutorRenderPick();
}

function aiTutorRenderNeedKey() {
  aiTutorSetHeader(aiT('title'), '', false);
  const body = document.getElementById('ait-body');
  body.innerHTML = `<div class="ait-empty"><p>${aiTutorEsc(aiT('needKey'))}</p><button type="button" class="btn-cta-solid ait-btn" id="ait-open-settings">${aiTutorEsc(aiT('openSettings'))}</button></div>`;
  body.querySelector('#ait-open-settings').onclick = () => aiTutorGoToSettings();
}

function aiTutorGoToSettings() {
  aiTutorClose();
  const railPref = document.getElementById('rail-btn-pref');
  const tabPref = document.querySelector('.tab-btn[data-tab="tab-filters"]');
  if (railPref && railPref.offsetParent !== null) railPref.click();
  else if (tabPref) tabPref.click();
  setTimeout(() => {
    const card = document.getElementById('group-ai-tutor');
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 300);
}

// --- Step 1: pick a task --------------------------------------------------------------------------

function aiTutorRenderPick() {
  aiTutorState.step = 'pick';
  aiTutorSetHeader(aiT('title'), aiT('pickHint'), false);
  const body = document.getElementById('ait-body');
  body.innerHTML = `
    <div class="ait-pick">
      <div class="ait-section-title">${aiTutorEsc(aiT('pickTitle'))}</div>
      <input type="search" class="ait-input" id="ait-search" placeholder="${aiTutorEsc(aiT('search'))}">
      <div class="ait-task-list" id="ait-task-list"></div>
    </div>`;
  const draw = () => {
    const q = (document.getElementById('ait-search').value || '').trim().toLowerCase();
    const tasks = aiTutorPendingTasks().filter(({ a }) => !q || `${a.title} ${a.courseCode} ${a.courseName}`.toLowerCase().includes(q));
    const listEl = document.getElementById('ait-task-list');
    if (!tasks.length) {
      listEl.innerHTML = `<div class="ait-empty">${aiTutorEsc(aiT('noPending'))}</div>`;
      return;
    }
    listEl.innerHTML = tasks.map(({ a, dueMs }, i) => `
      <button type="button" class="ait-task${dueMs !== null && dueMs < Date.now() ? ' ait-task-late' : ''}" data-idx="${i}">
        <span class="ait-task-code">${aiTutorEsc(a.courseCode || '')}</span>
        <span class="ait-task-title">${aiTutorEsc(a.title || '')}</span>
        <span class="ait-task-due">${aiTutorEsc(aiTutorDueLabel(dueMs))}</span>
      </button>`).join('');
    listEl.querySelectorAll('.ait-task').forEach((btn) => {
      btn.onclick = () => aiTutorSelectTask(tasks[Number(btn.dataset.idx)].a);
    });
  };
  document.getElementById('ait-search').oninput = draw;
  draw();
}

// --- Step 2: read the task, review files, choose a mode ------------------------------------------

async function aiTutorSelectTask(src) {
  if (aiTutorState.kind !== 'task') {
    aiTutorState.kind = 'task';
    aiTutorState.review = null;
    aiTutorState.src = null;
  }
  if (aiTutorState.src !== src) {
    aiTutorState.src = src;
    aiTutorState.context = null;
    aiTutorState.fileRows = [];
    aiTutorState.history = [];
    aiTutorState.firstAssistantIndex = -1;
    const ask = document.getElementById('ait-ask');
    if (ask) ask.value = '';
  }
  if (aiTutorState.context) {
    aiTutorRenderPrep();
    return;
  }

  aiTutorState.context = { status: 'loading', descriptionText: '', files: [] };
  aiTutorRenderPrep();
  let ctx;
  try {
    ctx = await aiTutorFetchAssignmentContext(src);
  } catch (e) {
    ctx = { status: 'error', descriptionText: '', files: [] };
  }
  if (aiTutorState.src !== src) return;
  aiTutorState.context = ctx;
  aiTutorState.fileRows = (ctx.files || []).map(f => ({ file: f, checked: true, status: 'waiting', part: null, reason: '' }));
  if (aiTutorState.step === 'prep') aiTutorRenderPrep();
  // Download attachments in the background so Start is quick.
  for (const row of aiTutorState.fileRows) {
    if (aiTutorState.src !== src) return;
    row.status = 'loading';
    aiTutorRenderFileRows();
    try {
      const { blob, filename } = await aiTutorDownload(row.file.url, row.file.name);
      row.part = await aiTutorFileToPart(blob, filename);
      row.file.name = filename || row.file.name;
      row.status = row.part.kind === 'skip' ? 'skipped' : 'ready';
      row.reason = row.part.reason || '';
      if (row.part.kind === 'skip') row.checked = false;
    } catch (e) {
      row.status = 'skipped';
      row.reason = 'download';
      row.checked = false;
    }
    aiTutorRenderFileRows();
  }
}

function aiTutorFileStatusText(row) {
  if (row.status === 'loading') return aiT('fileLoading');
  if (row.status === 'waiting') return aiT('fileWaiting');
  if (row.status === 'skipped') return `${aiT('fileSkipped')}: ${aiT('reason_' + (row.reason || 'unsupported'))}`;
  if (row.part && row.part.truncated) return aiT('fileTruncated');
  if (row.part && row.part.kind === 'text') return `${aiT('fileReady')} (${aiT('fileTextOnly')})`;
  return aiT('fileReady');
}

function aiTutorRenderFileRows() {
  const el = document.getElementById('ait-files');
  if (!el) return;
  const rows = aiTutorState.fileRows;
  if (!rows.length) {
    el.innerHTML = `<div class="ait-muted">${aiTutorEsc(aiTutorState.context && aiTutorState.context.status === 'loading' ? aiT('loadingContext') : aiT('noFiles'))}</div>`;
    return;
  }
  const hasPptx = rows.some(r => r.part && r.part.fromPptx);
  el.innerHTML = rows.map((r, i) => `
    <label class="ait-file">
      <input type="checkbox" data-i="${i}"${r.checked ? ' checked' : ''}${r.status === 'skipped' ? ' disabled' : ''}>
      <span class="ait-file-name" title="${aiTutorEsc(r.file.name)}">${aiTutorEsc(r.file.name)}</span>
      <span class="ait-file-status ait-st-${r.status}">${aiTutorEsc(aiTutorFileStatusText(r))}</span>
    </label>`).join('') + (hasPptx ? `<div class="ait-muted ait-small">${aiTutorEsc(aiT('pptxNote'))}</div>` : '');
  el.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
    cb.onchange = () => { rows[Number(cb.dataset.i)].checked = cb.checked; };
  });
  const start = document.getElementById('ait-start');
  if (start) start.disabled = rows.some(r => r.checked && (r.status === 'loading' || r.status === 'waiting'));
}

function aiTutorRenderPrep() {
  const prevAskEl = document.getElementById('ait-ask');
  const prevAsk = prevAskEl ? prevAskEl.value : '';
  aiTutorState.step = 'prep';
  const src = aiTutorState.src || {};
  aiTutorSetHeader(src.title || aiT('title'), `${src.courseCode || ''} ${src.courseName || ''} · ${aiTutorDueLabel(aiTutorParseDue(src))}`, true);
  const ctx = aiTutorState.context || { status: 'loading' };
  let descHtml;
  if (ctx.status === 'loading') descHtml = `<div class="ait-muted">${aiTutorEsc(aiT('loadingContext'))}</div>`;
  else if (ctx.status === 'login') descHtml = `<div class="ait-warn">${aiTutorEsc(aiT('loginNeeded'))}</div>`;
  else if (ctx.status !== 'ok') descHtml = `<div class="ait-warn">${aiTutorEsc(aiT('contextFailed'))}</div>`;
  else if (!ctx.descriptionText) descHtml = `<div class="ait-muted">${aiTutorEsc(aiT('noDescription'))}</div>`;
  else descHtml = `<div class="ait-desc">${aiTutorEsc(ctx.descriptionText).replace(/\n/g, '<br>')}</div>`;

  const modes = [
    ['chat', aiT('modeChat'), aiT('modeChatDesc'), '💬'],
    ['notes', aiT('modeNotes'), aiT('modeNotesDesc'), '📝'],
    ['mindmap', aiT('modeMindmap'), aiT('modeMindmapDesc'), '🧠']
  ];
  const body = document.getElementById('ait-body');
  body.innerHTML = `
    <div class="ait-prep">
      <div class="ait-prep-col">
        <div class="ait-section-title">${aiTutorEsc(aiT('description'))}</div>
        ${descHtml}
        <div class="ait-section-title">${aiTutorEsc(aiT('files'))}</div>
        <div id="ait-files" class="ait-files"></div>
      </div>
      <div class="ait-prep-col">
        <div class="ait-section-title">${aiTutorEsc(aiT('modeLabel'))}</div>
        <div class="ait-modes">
          ${modes.map(([id, name, desc, icon]) => `
            <button type="button" class="ait-mode${aiTutorState.mode === id ? ' active' : ''}" data-mode="${id}">
              <span class="ait-mode-icon">${icon}</span>
              <span class="ait-mode-text"><b>${aiTutorEsc(name)}</b><small>${aiTutorEsc(desc)}</small></span>
            </button>`).join('')}
        </div>
        <div class="ait-section-title">${aiTutorEsc(aiT('askLabel'))}</div>
        <textarea id="ait-ask" class="ait-input ait-textarea" rows="4" placeholder="${aiTutorEsc(aiT('askPlaceholder'))}"></textarea>
        <button type="button" class="btn-cta-solid ait-btn ait-start" id="ait-start">${aiTutorEsc(aiT('start'))}</button>
      </div>
    </div>`;
  document.getElementById('ait-ask').value = prevAsk;
  body.querySelectorAll('.ait-mode').forEach((b) => {
    b.onclick = () => {
      aiTutorState.mode = b.dataset.mode;
      body.querySelectorAll('.ait-mode').forEach(x => x.classList.toggle('active', x === b));
    };
  });
  document.getElementById('ait-start').onclick = () => aiTutorStart();
  aiTutorRenderFileRows();
}

// --- Prompts --------------------------------------------------------------------------------------

function aiTutorSystemPrompt() {
  if (aiTutorState.kind === 'review' && typeof aiReviewSystemPrompt === 'function') return aiReviewSystemPrompt();
  return [
    'You are a patient university tutor helping a Universiti Malaya student with a course task posted on SPeCTRUM (the university\'s Moodle). Your goal is that the student learns the material and does the work themselves.',
    '',
    'How to help:',
    '- Explain, guide and ask questions. Break the task into steps, point to the concepts and course material that matter, and give hints that become more specific only while the student is still stuck.',
    '- Do not write submit-ready work: no complete essays or reports, no final answers to graded questions, no full solution code. If the student asks you to just do it, say in one sentence that you will help them get there, then give the most useful next step instead: an outline to fill in, a worked example of a similar but different problem, or feedback on their draft.',
    '- When the student shares an attempt, be specific: what is right, what is wrong and why, and a question that leads them to the fix.',
    '- Base everything on the task text and files provided. If the instructions are ambiguous or something is missing, say so and suggest checking with the lecturer.',
    '- Keep replies focused and readable: Markdown, short paragraphs, LaTeX ($...$) for maths.',
    `- Reply in ${aiTutorReplyLanguageName(aiTutorState.settings)}.`
  ].join('\n');
}

function aiTutorModeInstruction(mode) {
  const s = aiTutorState.settings || {};
  if (mode === 'notes') {
    const fmt = (s.notesPrompt || '').trim();
    return 'Write study notes for this task in Markdown: what the task requires in plain words, the key concepts explained with small examples, a step-by-step approach without the final answers, common mistakes, and a self-check list the student can tick before submitting.' +
      (fmt ? `\n\nFollow the student's own note format below for structure and style, as long as it does not mean giving away graded answers:\n<note_format>\n${fmt}\n</note_format>` : '') +
      '\n\nOutput only the note, starting with a level-1 heading.';
  }
  if (mode === 'mindmap') {
    return 'Make a mind map of this task as a Markdown outline and nothing else: one "# " line with a short name for the task as the root, "## " lines for the main branches (for example requirements, key concepts, steps, things to watch out for; choose what fits), and "- " bullets under them, indented two spaces per extra level. At most 3 levels below the root and under 12 words per node. No code fence, no text before or after the outline.';
  }
  return 'Start the tutoring session. In a few sentences, say what the task asks and what it is really testing, list the knowledge it needs, then ask me one question to find out where I am. Keep it short.';
}

function aiTutorTaskText(ask) {
  const src = aiTutorState.src || {};
  const ctx = aiTutorState.context || {};
  const dueMs = aiTutorParseDue(src);
  const lines = [
    `Task: ${src.title || ''}`,
    `Course: ${src.courseCode || ''} ${src.courseName || ''}`.trim(),
    `Due: ${dueMs !== null ? new Date(dueMs).toString() : 'not stated'}`,
    ctx.url ? `Page: ${ctx.url}` : '',
    '',
    '<task_description>',
    ctx.descriptionText || '(The task page could not be read. Work from the files and what the student says.)',
    '</task_description>'
  ];
  if (ask) lines.push('', `<student_note>\n${ask}\n</student_note>`);
  lines.push('', aiTutorModeInstruction(aiTutorState.mode));
  return lines.join('\n');
}

// --- Step 3: chat ---------------------------------------------------------------------------------

async function aiTutorStart() {
  const ask = ((document.getElementById('ait-ask') || {}).value || '').trim();
  const chosen = aiTutorState.fileRows.filter(r => r.checked && r.part && r.part.kind !== 'skip');
  const parts = chosen.map(r => r.part);
  await aiTutorFitPdfBudget(parts);
  aiTutorState.history = [{
    role: 'user',
    parts: parts.concat([{ kind: 'text', text: aiTutorTaskText(ask) }]),
    display: `📎 ${aiTutorState.src.title}${chosen.length ? ` + ${chosen.length} file(s)` : ''}${ask ? `\n\n${ask}` : ''}`,
    mode: aiTutorState.mode
  }];
  aiTutorState.firstAssistantIndex = 1;
  aiTutorState.mapView = 'map';
  aiTutorRenderChat();
  await aiTutorRunTurn();
}

function aiTutorModeName(mode) {
  if (mode === 'notes') return aiT('modeNotes');
  if (mode === 'mindmap') return aiT('modeMindmap');
  return aiT('modeChat');
}

function aiTutorRenderChat() {
  aiTutorState.step = 'chat';
  const src = aiTutorState.src || {};
  const mode = aiTutorState.history[0] && aiTutorState.history[0].mode;
  aiTutorSetHeader(src.title || aiT('title'), `${src.courseCode || ''} · ${aiTutorModeName(mode)}`, true);
  const body = document.getElementById('ait-body');
  // { label, text, fill }: fill = put the text in the box for the student to finish instead of sending it.
  const chips = (aiTutorState.kind === 'review' && typeof aiReviewChips === 'function')
    ? aiReviewChips()
    : [['chipHint', 'chipHintText'], ['chipCheck', 'chipCheckText'], ['chipConcept', 'chipConceptText'], ['chipNext', 'chipNextText']]
      .map(([k, v]) => ({ label: aiT(k), text: aiT(v), fill: v === 'chipCheckText' }));
  body.innerHTML = `
    <div class="ait-chat">
      <div class="ait-messages" id="ait-messages"></div>
      <div class="ait-chips" id="ait-chips">
        ${chips.map((c, i) => `<button type="button" class="ait-chip" data-chip="${i}">${aiTutorEsc(c.label)}</button>`).join('')}
      </div>
      <div class="ait-composer">
        <textarea id="ait-input" class="ait-input ait-textarea" rows="2" placeholder="${aiTutorEsc(aiT('inputPlaceholder'))}"></textarea>
        <button type="button" class="btn-cta-solid ait-btn" id="ait-send">${aiTutorEsc(aiT('send'))}</button>
      </div>
      <div class="ait-status" id="ait-status"></div>
    </div>`;
  const input = document.getElementById('ait-input');
  document.getElementById('ait-send').onclick = () => {
    if (aiTutorState.busy) {
      if (aiTutorState.abort) aiTutorState.abort.abort();
      return;
    }
    aiTutorSend(input.value);
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (!aiTutorState.busy) aiTutorSend(input.value);
    }
  });
  body.querySelectorAll('.ait-chip').forEach((chip) => {
    chip.onclick = () => {
      const c = chips[Number(chip.dataset.chip)];
      const text = c.text;
      if (c.fill) {
        input.value = text;
        input.focus();
      } else if (!aiTutorState.busy) {
        aiTutorSend(text);
      }
    };
  });
  aiTutorRenderMessages();
  aiTutorUpdateBusyUi();
}

function aiTutorMessageHtml(m, idx) {
  if (m.role === 'user') {
    const shown = m.display || m.parts.filter(p => p.kind === 'text').map(p => p.text).join('\n');
    return `<div class="ait-msg ait-msg-user"><div class="ait-bubble">${aiTutorEsc(shown).replace(/\n/g, '<br>')}</div></div>`;
  }
  const isFirst = idx === aiTutorState.firstAssistantIndex;
  const mode = aiTutorState.history[0] && aiTutorState.history[0].mode;
  let inner;
  if (m.error) {
    inner = `<div class="ait-warn">${aiTutorEsc(m.error)}</div>`;
  } else if (!m.text) {
    inner = `<div class="ait-muted ait-thinking">${aiTutorEsc(aiT('thinking'))}</div>`;
  } else if (isFirst && mode === 'mindmap' && aiTutorState.mapView === 'map' && !m.streaming) {
    inner = `<div class="ait-map-wrap">${aiTutorRenderMindmapSvg(aiTutorParseOutline(m.text), aiTutorIsDark())}</div>`;
  } else {
    inner = `<div class="ait-md">${aiTutorRenderMarkdown(m.text)}</div>`;
  }
  let tools = '';
  if (m.text && !m.streaming) {
    const btn = (act, label) => `<button type="button" class="ait-tool" data-act="${act}" data-idx="${idx}">${aiTutorEsc(label)}</button>`;
    tools = `<div class="ait-tools">${btn('copy', aiT('copy'))}${btn('save', aiT('saveMd'))}` +
      (isFirst && mode === 'mindmap' ? btn('toggle', aiTutorState.mapView === 'map' ? aiT('showText') : aiT('showMap')) + btn('svg', aiT('saveSvg')) : '') +
      '</div>';
  }
  const cut = (m.stopReason === 'max_tokens' || m.stopReason === 'length') ? `<div class="ait-muted ait-small">${aiTutorEsc(aiT('cutOff'))}</div>` : '';
  return `<div class="ait-msg ait-msg-ai"><div class="ait-bubble">${inner}${cut}</div>${tools}</div>`;
}

function aiTutorRenderMessages(onlyLast) {
  const el = document.getElementById('ait-messages');
  if (!el) return;
  const msgs = aiTutorState.history;
  const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  if (onlyLast && el.lastElementChild) {
    el.lastElementChild.outerHTML = aiTutorMessageHtml(msgs[msgs.length - 1], msgs.length - 1);
  } else {
    el.innerHTML = msgs.map((m, i) => aiTutorMessageHtml(m, i)).join('');
  }
  el.querySelectorAll('.ait-tool').forEach((b) => { b.onclick = () => aiTutorToolAction(b.dataset.act, Number(b.dataset.idx), b); });
  if (nearBottom || !onlyLast) el.scrollTop = el.scrollHeight;
}

function aiTutorUpdateBusyUi() {
  const send = document.getElementById('ait-send');
  if (send) send.textContent = aiTutorState.busy ? aiT('stop') : aiT('send');
  document.querySelectorAll('.ait-chip').forEach((c) => { c.disabled = aiTutorState.busy; });
}

async function aiTutorSend(text) {
  const t = String(text || '').trim();
  if (!t || aiTutorState.busy) return;
  const input = document.getElementById('ait-input');
  if (input) input.value = '';
  aiTutorState.history.push({ role: 'user', parts: [{ kind: 'text', text: t }], display: t });
  aiTutorRenderMessages();
  await aiTutorRunTurn();
}

// The API needs strict user/assistant alternation: skip failed replies together with the user turn
// that produced them (the user can simply ask again).
function aiTutorHistoryForApi() {
  const out = [];
  const h = aiTutorState.history;
  for (let i = 0; i < h.length; i++) {
    const m = h[i];
    const next = h[i + 1];
    if (m.role === 'user' && next && next.role === 'assistant' && next.error) { i++; continue; }
    if (m.role === 'assistant' && (m.error || !m.text)) continue;
    out.push(m);
  }
  return out;
}

async function aiTutorRunTurn() {
  const s = aiTutorState;
  const sendHistory = aiTutorHistoryForApi();
  const reply = { role: 'assistant', text: '', streaming: true };
  s.history.push(reply);
  s.busy = true;
  s.abort = new AbortController();
  const signal = s.abort.signal;
  aiTutorRenderMessages();
  aiTutorUpdateBusyUi();
  let last = 0;
  try {
    const mode = s.history[0] && s.history[0].mode;
    const res = await aiTutorStream(s.settings, {
      system: aiTutorSystemPrompt(),
      history: sendHistory,
      effort: mode === 'mindmap' && sendHistory.length === 1 ? 'low' : 'medium',
      maxTokens: 32000,
      source: 'tutor'
    }, (full) => {
      reply.text = full;
      const now = Date.now();
      if (now - last > 120) {
        last = now;
        aiTutorRenderMessages(true);
      }
    }, signal);
    reply.text = res.text;
    reply.raw = res.raw;
    reply.stopReason = res.stopReason;
    if (res.stopReason === 'refusal') {
      reply.error = aiT('refusal');
      reply.text = '';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') {
      if (!reply.text) reply.error = aiT('stop');
    } else if (e && e.code === 'NO_KEY') {
      reply.error = aiT('needKey');
    } else {
      reply.error = aiT('errorPrefix') + ((e && e.message) || String(e));
    }
  }
  // A stopped reply cannot be replayed with half-streamed thinking blocks: keep its text only.
  if (signal.aborted) reply.raw = null;
  reply.streaming = false;
  s.busy = false;
  s.abort = null;
  aiTutorRenderMessages(true);
  aiTutorUpdateBusyUi();
}

// --- Message tools --------------------------------------------------------------------------------

function aiTutorTranscriptMarkdown() {
  const src = aiTutorState.src || {};
  const out = [`# ${src.title || 'AI Tutor'}`, '', `- Course: ${src.courseCode || ''} ${src.courseName || ''}`, `- Saved: ${new Date().toLocaleString()}`, ''];
  aiTutorState.history.forEach((m) => {
    if (!m || m.error) return;
    if (m.role === 'user') out.push('> [!question] Me', ...String(m.display || '').split('\n').map(l => `> ${l}`), '');
    else if (m.text) out.push(m.text, '');
  });
  return out.join('\n');
}

async function aiTutorToolAction(act, idx, btn) {
  const m = aiTutorState.history[idx];
  if (!m) return;
  const src = aiTutorState.src || {};
  const mode = aiTutorState.history[0] && aiTutorState.history[0].mode;
  const status = document.getElementById('ait-status');
  if (act === 'copy') {
    try {
      await navigator.clipboard.writeText(m.text);
      btn.textContent = aiT('copied');
      setTimeout(() => { btn.textContent = aiT('copy'); }, 1500);
    } catch (e) {}
    return;
  }
  if (act === 'toggle') {
    aiTutorState.mapView = aiTutorState.mapView === 'map' ? 'text' : 'map';
    aiTutorRenderMessages();
    return;
  }
  const dir = await aiNotesEnsureDirPermission();
  try {
    let r;
    if (act === 'svg') {
      const svg = aiTutorRenderMindmapSvg(aiTutorParseOutline(m.text), false);
      r = await aiNotesSaveFile(dir, src.courseCode, `${src.title} - mind map`, svg, 'svg', 'image/svg+xml');
    } else {
      const isFirst = idx === aiTutorState.firstAssistantIndex;
      let content;
      let name;
      if (isFirst && mode === 'notes') { content = m.text; name = `${src.title} - study notes`; }
      else if (isFirst && mode === 'mindmap') { content = m.text; name = `${src.title} - mind map`; }
      else { content = aiTutorTranscriptMarkdown(); name = `${src.title} - tutoring`; }
      r = await aiNotesSaveMarkdown(dir, src.courseCode, name, content);
    }
    if (status) status.textContent = aiT(r.where === 'folder' ? 'saved' : 'savedDownloads', { path: r.path });
  } catch (e) {
    if (status) status.textContent = aiT('errorPrefix') + ((e && e.message) || String(e));
  }
}

// --- Entry points ---------------------------------------------------------------------------------

function aiTutorApplyEntryLabels() {
  const railBtn = document.getElementById('rail-btn-ai');
  if (railBtn) {
    const lbl = railBtn.querySelector('.rail-expand-label');
    if (lbl) lbl.textContent = aiT('entry');
    railBtn.setAttribute('aria-label', aiT('entry'));
  }
  const popupBtn = document.getElementById('btn-ai-tutor-popup');
  if (popupBtn) popupBtn.title = aiT('entry');
  const notesBtnText = document.getElementById('btn-ai-notes-text');
  if (notesBtnText) notesBtnText.textContent = aiT('notesEntry');
}

function aiTutorBindEntryPoints() {
  const railBtn = document.getElementById('rail-btn-ai');
  if (railBtn) railBtn.onclick = () => aiTutorOpen();
  const popupBtn = document.getElementById('btn-ai-tutor-popup');
  if (popupBtn) popupBtn.onclick = () => aiTutorOpen();
  aiTutorApplyEntryLabels();
  // "AI Tutor" button in the Due detail pane (rendered by frontend/due-updates/due-view.js).
  document.addEventListener('click', (e) => {
    const btn = e.target.closest && e.target.closest('[data-ai-tutor]');
    if (!btn) return;
    e.preventDefault();
    aiTutorOpen({ assignmentId: btn.getAttribute('data-ai-tutor') });
  });
  // Language switches: re-label after the app has applied the new language.
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('[data-lang]')) setTimeout(aiTutorRefreshLanguage, 50);
  });
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === 'LANGUAGE_CHANGED') setTimeout(aiTutorRefreshLanguage, 50);
    });
  }
  const params = new URLSearchParams(window.location.search);
  if (params.get('aiTutor') === '1') {
    setTimeout(() => aiTutorOpen({ assignmentId: params.get('aiAssign') || '' }), 900);
  }
}

function aiTutorRefreshLanguage() {
  aiTutorApplyEntryLabels();
  if (typeof aiTutorRenderPrefCard === 'function') aiTutorRenderPrefCard();
  const overlay = document.getElementById('ai-tutor-modal');
  if (overlay && overlay.style.display !== 'none' && !aiTutorState.busy) {
    if (aiTutorState.step === 'pick') aiTutorRenderPick();
    else if (aiTutorState.step === 'prep' && aiTutorState.kind === 'review' && typeof aiReviewRenderPrep === 'function') aiReviewRenderPrep();
    else if (aiTutorState.step === 'prep') aiTutorRenderPrep();
    else if (aiTutorState.step === 'chat') aiTutorRenderChat();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', aiTutorBindEntryPoints);
} else {
  aiTutorBindEntryPoints();
}
