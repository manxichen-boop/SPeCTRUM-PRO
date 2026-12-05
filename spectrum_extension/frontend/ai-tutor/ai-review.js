// "AI review" for a test from the Tests tile: work out its scope from the quiz page, the announcements
// and the student's note (editable), pick the matching course slides, then run a guided revision in
// the AI Tutor dialog: key points first, then practice questions one at a time with feedback.
// Scope parsing and slide matching: backend/ai-tutor/review-scope.js. Shares the AI Tutor dialog and
// chat (frontend/ai-tutor/ai-tutor-modal.js) with aiTutorState.kind = 'review'.
'use strict';

const AI_REVIEW_PENDING_KEY = 'aiReviewPending';

const AI_REVIEW_I18N = {
  en: {
    title: 'AI review', scope: 'Scope (edit if needed)', scopePh: 'e.g. Chapter 1-4, Week 3-6 lectures, or the topics you want to cover',
    rematch: 'Match slides again', sources: 'Where this test was mentioned', slides: 'Slides to review with',
    noMatch: 'No slides matched the scope automatically. Tick the ones you want.', noSlides: 'No slides found for this course. Scan the Materials tab first, or start without slides.',
    loading: 'Reading the quiz page and announcements…', start: 'Start review', downloading: 'Downloading slides {i}/{n}…',
    focus: 'Focus', fKey: 'Key points + practice', fQuestions: 'Mostly practice questions', fWeak: 'Start from my weak spots',
    srcMoodle: 'Moodle', srcNotice: 'Announcement', srcManual: 'Added by you', noScope: 'No scope found. Write it in the box above if you know it.',
    chipMore: 'More questions', chipMoreText: 'Give me 3 more practice questions on the same scope, one at a time.',
    chipAnswer: 'My answer', chipAnswerText: 'My answer: ',
    chipExplain: 'Explain this', chipExplainText: 'Explain the last point again more simply, with an example.',
    chipSum: 'Summary sheet', chipSumText: 'Make a one-page summary sheet of everything we covered, with formulas and definitions.'
  },
  zh: {
    title: 'AI 复习', scope: '复习范围（可以修改）', scopePh: '比如 Chapter 1-4、第 3-6 周的课件，或者你想复习的知识点',
    rematch: '重新匹配课件', sources: '这个测验出现在', slides: '用来复习的课件',
    noMatch: '没有自动匹配到课件，请手动勾选。', noSlides: '这门课还没有找到课件。可以先去「课程资料」扫描，或者不带课件直接开始。',
    loading: '正在读取测验页面和公告…', start: '开始复习', downloading: '下载课件 {i}/{n}…',
    focus: '复习方式', fKey: '先讲重点再练题', fQuestions: '主要做练习题', fWeak: '先找我的薄弱点',
    srcMoodle: 'Moodle', srcNotice: '公告', srcManual: '手动添加', noScope: '没识别到范围，知道的话写在上面框里。',
    chipMore: '再来几题', chipMoreText: '同样的范围再出 3 道练习题，一次一道。',
    chipAnswer: '我来答', chipAnswerText: '我的答案：',
    chipExplain: '再讲一遍', chipExplainText: '把刚才那个点用更简单的话再讲一遍，举个例子。',
    chipSum: '考前速记', chipSumText: '把我们复习过的内容整理成一页考前速记，包含公式和定义。'
  },
  bm: {
    title: 'Ulang kaji AI', scope: 'Skop (boleh diubah)', scopePh: 'cth. Bab 1-4, slaid Minggu 3-6, atau topik yang anda mahu',
    rematch: 'Padankan slaid semula', sources: 'Ujian ini disebut di', slides: 'Slaid untuk ulang kaji',
    noMatch: 'Tiada slaid dipadankan secara automatik. Tandakan yang anda mahu.', noSlides: 'Tiada slaid untuk kursus ini. Imbas tab Bahan dahulu, atau mula tanpa slaid.',
    loading: 'Membaca halaman kuiz dan pengumuman…', start: 'Mula ulang kaji', downloading: 'Memuat turun slaid {i}/{n}…',
    focus: 'Fokus', fKey: 'Isi penting + latihan', fQuestions: 'Kebanyakan soalan latihan', fWeak: 'Mula dari kelemahan saya',
    srcMoodle: 'Moodle', srcNotice: 'Pengumuman', srcManual: 'Ditambah sendiri', noScope: 'Skop tidak dijumpai. Tulis di kotak atas jika tahu.',
    chipMore: 'Soalan lagi', chipMoreText: 'Beri 3 lagi soalan latihan untuk skop yang sama, satu demi satu.',
    chipAnswer: 'Jawapan saya', chipAnswerText: 'Jawapan saya: ',
    chipExplain: 'Terangkan semula', chipExplainText: 'Terangkan perkara tadi dengan lebih mudah, dengan contoh.',
    chipSum: 'Nota ringkas', chipSumText: 'Buat nota ringkas satu muka surat untuk semua yang kita ulang kaji, dengan formula dan definisi.'
  }
};

function aiReviewT(key, params) {
  const lang = (typeof currentLang === 'string' && AI_REVIEW_I18N[currentLang]) ? currentLang : 'en';
  let s = AI_REVIEW_I18N[lang][key] || AI_REVIEW_I18N.en[key] || key;
  Object.keys(params || {}).forEach((k) => { s = s.split(`{${k}}`).join(String(params[k])); });
  return s;
}

// A merged Tests-tile entry without the heavy objects, so it can travel to the full tab.
function aiReviewPlainItem(item) {
  return {
    key: item.key, course: item.course, courseId: item.courseId, courseName: item.courseName, title: item.title, ms: item.ms,
    sources: (item.sources || []).map(s => ({ type: s.type, id: s.id, title: s.title, url: s.url, text: s.text || '' }))
  };
}

async function aiReviewOpen(item) {
  if (!item) return;
  const plain = aiReviewPlainItem(item);
  if (aiTutorIsSmallSurface() && typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
    try { await chrome.storage.local.set({ [AI_REVIEW_PENDING_KEY]: plain }); } catch (e) {}
    chrome.tabs.create({ url: chrome.runtime.getURL('popup/popup.html?mode=full&aiReview=1') });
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
  if (aiTutorState.busy && aiTutorState.abort) aiTutorState.abort.abort();
  aiTutorState.kind = 'review';
  aiTutorState.src = { title: plain.title, courseCode: plain.course, courseName: plain.courseName, dueDate: plain.ms ? new Date(plain.ms).toISOString() : null };
  aiTutorState.history = [];
  aiTutorState.firstAssistantIndex = -1;
  aiTutorState.mode = 'chat';
  aiTutorState.review = { item: plain, status: 'loading', scopeText: '', pageText: '', slides: [], focus: 'key' };
  aiReviewRenderPrep();
  await aiReviewGatherContext();
}

// Quiz page text (Moodle source) + announcement text + manual note -> scope box and slide matches.
async function aiReviewGatherContext() {
  const rv = aiTutorState.review;
  if (!rv) return;
  const texts = [];
  for (const s of rv.item.sources) {
    if (s.type === 'moodle') {
      const list = (typeof assignmentsData !== 'undefined' && Array.isArray(assignmentsData)) ? assignmentsData : [];
      const a = list.find(x => x && String(x.id) === String(s.id)) || { url: s.url, title: s.title };
      try {
        const ctx = await aiTutorFetchAssignmentContext(a);
        if (ctx && ctx.descriptionText) {
          rv.pageText = ctx.descriptionText.slice(0, 6000);
          texts.push(rv.pageText);
        }
      } catch (e) {}
    } else {
      texts.push(`${s.title || ''}\n${s.text || ''}`);
    }
    texts.push(s.title || '');
  }
  if (aiTutorState.review !== rv) return;
  const scope = reviewScopeParse(texts.join('\n'));
  rv.scopeText = scope.lines.join('\n');
  rv.status = 'ok';
  await aiReviewMatchSlides();
}

async function aiReviewMatchSlides() {
  const rv = aiTutorState.review;
  if (!rv) return;
  const scope = reviewScopeParse(rv.scopeText);
  let slides = await reviewScopeCourseSlides(rv.item.courseId, rv.item.course, scope);
  if (!slides.length && !rv.scanned && typeof materialsScanCourses === 'function' && !materialsIsScanningMaterials) {
    // Course pages not scanned in this window yet: scan once, then match again.
    rv.scanned = true;
    rv.status = 'loading';
    if (aiTutorState.step === 'prep') aiReviewRenderPrep();
    try { await materialsScanCourses(null, false); } catch (e) {}
    rv.status = 'ok';
    slides = await reviewScopeCourseSlides(rv.item.courseId, rv.item.course, scope);
  }
  let picked = 0;
  rv.slides = slides.map((x) => {
    const sel = x.matched && picked < 8;
    if (sel) picked++;
    return Object.assign(x, { selected: sel });
  });
  if (aiTutorState.review === rv && aiTutorState.step === 'prep') aiReviewRenderPrep();
}

function aiReviewSourceBadge(type) {
  return aiReviewT(type === 'moodle' ? 'srcMoodle' : (type === 'notice' ? 'srcNotice' : 'srcManual'));
}

function aiReviewRenderPrep() {
  const rv = aiTutorState.review;
  if (!rv) return;
  const prevScope = document.getElementById('air-scope');
  if (prevScope && aiTutorState.step === 'prep') rv.scopeText = prevScope.value;
  aiTutorState.step = 'prep';
  const it = rv.item;
  const when = it.ms ? new Date(it.ms).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
  aiTutorSetHeader(`${aiReviewT('title')} · ${it.title}`, `${it.course}${when ? ` · ${when}` : ''}`, true);
  const esc = aiTutorEsc;
  const sources = it.sources.map(s => `<li><span class="air-badge air-badge-${esc(s.type)}">${esc(aiReviewSourceBadge(s.type))}</span> ${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>` : esc(s.title)}</li>`).join('');
  let slidesHtml;
  if (rv.status === 'loading') slidesHtml = `<div class="ait-muted">${esc(aiReviewT('loading'))}</div>`;
  else if (!rv.slides.length) slidesHtml = `<div class="ait-muted">${esc(aiReviewT('noSlides'))}</div>`;
  else {
    const anyMatched = rv.slides.some(x => x.matched);
    slidesHtml = (anyMatched ? '' : `<div class="ait-muted ait-small">${esc(aiReviewT('noMatch'))}</div>`) + rv.slides.map((x, i) => `
      <label class="ait-file${x.matched ? ' air-matched' : ''}">
        <input type="checkbox" data-air-slide="${i}"${x.selected ? ' checked' : ''}>
        <span class="wk-dl-badge">${esc((x.ext || 'file').toUpperCase())}</span>
        <span class="ait-file-name" title="${esc(x.f.title)}">${esc(x.f.title)}</span>
        <span class="ain-section">${esc((x.section && x.section.name) || '')}</span>
      </label>`).join('');
  }
  const focusOpt = (v, k) => `<option value="${v}"${rv.focus === v ? ' selected' : ''}>${esc(aiReviewT(k))}</option>`;
  const body = document.getElementById('ait-body');
  body.innerHTML = `
    <div class="ait-prep">
      <div class="ait-prep-col">
        <div class="ait-section-title">${esc(aiReviewT('scope'))}</div>
        <textarea id="air-scope" class="ait-input ait-textarea" rows="4" placeholder="${esc(aiReviewT('scopePh'))}"></textarea>
        ${rv.status === 'ok' && !rv.scopeText ? `<div class="ait-muted ait-small">${esc(aiReviewT('noScope'))}</div>` : ''}
        <button type="button" class="pref-wireframe-btn" id="air-rematch">${esc(aiReviewT('rematch'))}</button>
        <div class="ait-section-title">${esc(aiReviewT('sources'))}</div>
        <ul class="air-sources">${sources}</ul>
      </div>
      <div class="ait-prep-col">
        <div class="ait-section-title">${esc(aiReviewT('slides'))}</div>
        <div class="ait-files air-slides">${slidesHtml}</div>
        <label class="ait-small air-focus">${esc(aiReviewT('focus'))}
          <select id="air-focus" class="ait-input">${focusOpt('key', 'fKey')}${focusOpt('questions', 'fQuestions')}${focusOpt('weak', 'fWeak')}</select>
        </label>
        <div id="air-status" class="ait-small"></div>
        <button type="button" class="btn-cta-solid ait-btn ait-start" id="air-start"${rv.status === 'loading' ? ' disabled' : ''}>${esc(aiReviewT('start'))}</button>
      </div>
    </div>`;
  document.getElementById('air-scope').value = rv.scopeText;
  document.getElementById('air-rematch').onclick = () => {
    rv.scopeText = document.getElementById('air-scope').value;
    aiReviewMatchSlides();
  };
  document.getElementById('air-focus').onchange = (e) => { rv.focus = e.target.value; };
  body.querySelectorAll('[data-air-slide]').forEach((cb) => {
    cb.onchange = () => { rv.slides[Number(cb.dataset.airSlide)].selected = cb.checked; };
  });
  document.getElementById('air-start').onclick = () => aiReviewStart();
}

function aiReviewSystemPrompt() {
  return [
    'You are a patient university tutor helping a Universiti Malaya student revise for an upcoming test. The goal is that the student understands and remembers the material in scope, not that they see answers to the real test.',
    '',
    'How to run the review:',
    '- Stay inside the scope the student gives. Use the attached lecture slides as the source of truth; if something in scope is not in the slides, say so briefly and explain it from general knowledge, marked as such.',
    '- Ask practice questions one at a time, in the style a lecturer would use for this kind of test (definitions, short calculations, short explanations, multiple choice). Wait for the student\'s answer, then give specific feedback: what is right, what is missing, the correct reasoning, and where in the slides it is.',
    '- Keep track of what the student gets wrong and come back to those points later with a new question.',
    '- If the student pastes what looks like a question from the live graded quiz, do not answer it; help them review the concept behind it instead.',
    '- Markdown, short paragraphs, LaTeX ($...$) for maths.',
    `- Reply in ${aiTutorReplyLanguageName(aiTutorState.settings)}.`
  ].join('\n');
}

function aiReviewFirstInstruction(focus) {
  if (focus === 'questions') return 'Start with one sentence on what the scope covers, then go straight to practice: ask question 1 only.';
  if (focus === 'weak') return 'Start by asking me 3 quick diagnostic questions across the scope (all three at once, short), so you can find my weak spots. After my answers, focus the review there.';
  return 'Start with the key points of the scope: a compact list of the concepts, definitions and formulas most likely to be tested, grouped by slide deck or topic. Then ask practice question 1 only.';
}

function aiReviewChips() {
  return [
    { label: aiReviewT('chipMore'), text: aiReviewT('chipMoreText'), fill: false },
    { label: aiReviewT('chipAnswer'), text: aiReviewT('chipAnswerText'), fill: true },
    { label: aiReviewT('chipExplain'), text: aiReviewT('chipExplainText'), fill: false },
    { label: aiReviewT('chipSum'), text: aiReviewT('chipSumText'), fill: false }
  ];
}

async function aiReviewStart() {
  const rv = aiTutorState.review;
  if (!rv) return;
  rv.scopeText = (document.getElementById('air-scope') || {}).value || rv.scopeText;
  const chosen = rv.slides.filter(x => x.selected);
  const status = document.getElementById('air-status');
  const btn = document.getElementById('air-start');
  if (btn) btn.disabled = true;
  const parts = [];
  for (let i = 0; i < chosen.length; i++) {
    if (status) status.textContent = aiReviewT('downloading', { i: i + 1, n: chosen.length });
    try {
      const got = await materialsFetchFileWithRedirect(chosen[i].f.url, chosen[i].f.title, ['.pdf', '.pptx', '.ppt', '.docx', '.doc']);
      if (!got) continue;
      const part = await aiTutorFileToPart(got.blob, got.filename);
      if (part.kind !== 'skip') parts.push(part);
    } catch (e) {}
  }
  await aiTutorFitPdfBudget(parts);
  const it = rv.item;
  const lines = [
    `Test: ${it.title}`,
    `Course: ${it.course} ${it.courseName || ''}`.trim(),
    `When: ${it.ms ? new Date(it.ms).toString() : 'not stated'}`,
    '',
    '<scope>',
    rv.scopeText.trim() || '(No scope given: use the attached slides and ask me what to focus on.)',
    '</scope>'
  ];
  const noticeText = it.sources.filter(s => s.type !== 'moodle' && s.text).map(s => s.text).join('\n---\n').slice(0, 4000);
  if (rv.pageText || noticeText) lines.push('', '<test_info>', [rv.pageText, noticeText].filter(Boolean).join('\n---\n').slice(0, 6000), '</test_info>');
  lines.push('', aiReviewFirstInstruction(rv.focus));
  aiTutorState.history = [{
    role: 'user',
    parts: parts.concat([{ kind: 'text', text: lines.join('\n') }]),
    display: `📚 ${aiReviewT('title')} · ${it.title}${parts.length ? ` + ${parts.length} file(s)` : ''}${rv.scopeText.trim() ? `\n\n${rv.scopeText.trim()}` : ''}`,
    mode: 'chat'
  }];
  aiTutorState.firstAssistantIndex = 1;
  aiTutorRenderChat();
  await aiTutorRunTurn();
}

function aiReviewBindEntry() {
  if (new URLSearchParams(window.location.search).get('aiReview') !== '1') return;
  setTimeout(async () => {
    try {
      const r = await chrome.storage.local.get([AI_REVIEW_PENDING_KEY]);
      const item = r[AI_REVIEW_PENDING_KEY];
      if (item) {
        await chrome.storage.local.remove(AI_REVIEW_PENDING_KEY);
        aiReviewOpen(item);
      }
    } catch (e) {}
  }, 1200);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', aiReviewBindEntry);
} else {
  aiReviewBindEntry();
}
