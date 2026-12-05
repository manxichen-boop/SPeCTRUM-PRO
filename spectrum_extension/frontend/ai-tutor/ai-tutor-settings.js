// Preferences card for the AI Tutor: provider, API key (kept in chrome.storage.local on this device
// only), model, reply language, the user's notes prompt and the notes folder. The card in
// popup/popup.html is an empty shell; this file renders and binds it.
'use strict';

let aiTutorPrefDraft = null;

async function aiTutorRenderPrefCard() {
  const card = document.getElementById('group-ai-tutor');
  if (!card) return;
  if (!aiTutorPrefDraft) aiTutorPrefDraft = await aiTutorLoadSettings();
  const s = aiTutorPrefDraft;
  const isOpenAI = s.provider === 'openai';
  const dir = await aiNotesGetDir();
  const opt = (v, label, cur) => `<option value="${aiTutorEsc(v)}"${v === cur ? ' selected' : ''}>${aiTutorEsc(label)}</option>`;
  card.innerHTML = `
    <div class="pref-card-header">
      <div class="pref-card-title-wrap">
        <span class="pref-bullet pref-bullet-black">●</span>
        <h3 class="pref-card-title">${aiTutorEsc(aiT('prefTitle'))}</h3>
      </div>
      <span class="pref-badge pref-badge-subtle">AI</span>
    </div>
    <p class="pref-card-desc">${aiTutorEsc(aiT('prefDesc'))}</p>
    <div class="ait-pref-grid">
      <label class="ait-pref-label" for="ait-pref-provider">${aiTutorEsc(aiT('prefProvider'))}</label>
      <select id="ait-pref-provider" class="ait-input">
        ${opt('anthropic', aiT('prefProviderClaude'), s.provider)}
        ${opt('openai', aiT('prefProviderOpenAI'), s.provider)}
      </select>

      <label class="ait-pref-label" for="ait-pref-key">${aiTutorEsc(aiT('prefKey'))}</label>
      <div class="ait-pref-inline">
        <input id="ait-pref-key" class="ait-input" type="password" autocomplete="off" spellcheck="false"
          placeholder="${isOpenAI ? 'sk-…' : 'sk-ant-…'}" value="${aiTutorEsc(isOpenAI ? s.openaiKey : s.anthropicKey)}">
        <button type="button" class="pref-wireframe-btn" id="ait-pref-key-toggle">${aiTutorEsc(aiT('prefKeyShow'))}</button>
      </div>

      ${isOpenAI ? `
        <label class="ait-pref-label" for="ait-pref-baseurl">${aiTutorEsc(aiT('prefBaseUrl'))}</label>
        <input id="ait-pref-baseurl" class="ait-input" type="url" spellcheck="false" value="${aiTutorEsc(s.openaiBaseUrl)}">
        <label class="ait-pref-label" for="ait-pref-openai-model">${aiTutorEsc(aiT('prefModel'))}</label>
        <input id="ait-pref-openai-model" class="ait-input" type="text" spellcheck="false" placeholder="${aiTutorEsc(aiT('prefOpenAIModelPh'))}" value="${aiTutorEsc(s.openaiModel)}">
      ` : `
        <label class="ait-pref-label" for="ait-pref-model">${aiTutorEsc(aiT('prefModel'))}</label>
        <select id="ait-pref-model" class="ait-input">
          ${AI_TUTOR_CLAUDE_MODELS.map(m => opt(m.id, m.label, s.anthropicModel)).join('')}
        </select>
      `}

      <label class="ait-pref-label" for="ait-pref-lang">${aiTutorEsc(aiT('prefReplyLang'))}</label>
      <select id="ait-pref-lang" class="ait-input">
        ${opt('auto', aiT('prefLangAuto'), s.replyLang)}
        ${opt('zh', '中文', s.replyLang)}
        ${opt('en', 'English', s.replyLang)}
        ${opt('bm', 'Bahasa Melayu', s.replyLang)}
      </select>
    </div>

    <div class="ait-pref-block">
      <div class="pref-row-title">${aiTutorEsc(aiT('prefNotesPrompt'))}</div>
      <div class="pref-row-subtitle">${aiTutorEsc(aiT('prefNotesPromptDesc'))}</div>
      <textarea id="ait-pref-notes-prompt" class="ait-input ait-textarea" rows="6" spellcheck="false">${aiTutorEsc(s.notesPrompt)}</textarea>
    </div>

    <div class="pref-row-box ait-pref-folder">
      <div class="pref-row-text" style="min-width:0;">
        <div class="pref-row-title">${aiTutorEsc(aiT('prefNotesFolder'))}</div>
        <div class="pref-row-subtitle">${aiTutorEsc(aiNotesCanPickFolder() ? aiT('prefNotesFolderDesc') : aiT('prefNoFolderSupport'))}</div>
        <div class="pref-row-subtitle ait-folder-name">${aiTutorEsc(dir ? dir.name : aiT('prefNotesFolderNone'))}</div>
      </div>
      <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
        <button type="button" class="pref-wireframe-btn" id="ait-pref-folder-pick"${aiNotesCanPickFolder() ? '' : ' style="display:none;"'}>${aiTutorEsc(aiT(dir ? 'prefChange' : 'prefChoose'))}</button>
        <button type="button" class="pref-wireframe-btn" id="ait-pref-folder-clear"${dir ? '' : ' style="display:none;"'}>${aiTutorEsc(aiT('prefClear'))}</button>
      </div>
    </div>

    <div id="ait-usage-pref"></div>

    <div class="ait-pref-actions">
      <span id="ait-pref-status" class="ait-small"></span>
      <button type="button" class="pref-wireframe-btn" id="ait-pref-test">${aiTutorEsc(aiT('prefTest'))}</button>
      <button type="button" class="btn-cta-solid ait-btn" id="ait-pref-save">${aiTutorEsc(aiT('prefSave'))}</button>
    </div>`;
  aiTutorBindPrefCard(card);
  if (typeof aiUsageRenderPref === 'function') aiUsageRenderPref();
}

function aiTutorReadPrefForm() {
  const s = Object.assign({}, aiTutorPrefDraft);
  const val = (id) => { const el = document.getElementById(id); return el ? el.value : undefined; };
  const key = (val('ait-pref-key') || '').trim();
  if (s.provider === 'openai') {
    s.openaiKey = key;
    if (val('ait-pref-baseurl') !== undefined) s.openaiBaseUrl = val('ait-pref-baseurl').trim().replace(/\/+$/, '');
    if (val('ait-pref-openai-model') !== undefined) s.openaiModel = val('ait-pref-openai-model').trim();
  } else {
    s.anthropicKey = key;
    if (val('ait-pref-model')) s.anthropicModel = val('ait-pref-model');
  }
  s.replyLang = val('ait-pref-lang') || 'auto';
  s.notesPrompt = val('ait-pref-notes-prompt') || '';
  return s;
}

function aiTutorBindPrefCard(card) {
  const status = (t) => { const el = document.getElementById('ait-pref-status'); if (el) el.textContent = t; };
  card.querySelector('#ait-pref-provider').onchange = (e) => {
    aiTutorPrefDraft = aiTutorReadPrefForm();
    aiTutorPrefDraft.provider = e.target.value;
    aiTutorRenderPrefCard();
  };
  const keyInput = card.querySelector('#ait-pref-key');
  card.querySelector('#ait-pref-key-toggle').onclick = (e) => {
    const show = keyInput.type === 'password';
    keyInput.type = show ? 'text' : 'password';
    e.target.textContent = aiT(show ? 'prefKeyHide' : 'prefKeyShow');
  };
  card.querySelector('#ait-pref-save').onclick = async () => {
    const s = aiTutorReadPrefForm();
    const allowed = await aiTutorEnsureHostPermission(s);
    aiTutorPrefDraft = await aiTutorSaveSettings(s);
    aiTutorState.settings = aiTutorPrefDraft;
    status(allowed ? aiT('prefSaved') : aiT('prefPermDenied'));
  };
  card.querySelector('#ait-pref-test').onclick = async () => {
    const s = aiTutorReadPrefForm();
    await aiTutorEnsureHostPermission(s);
    status(aiT('prefTesting'));
    try {
      const res = await aiTutorStream(s, {
        system: 'Reply with the single word OK.',
        history: [{ role: 'user', parts: [{ kind: 'text', text: 'Connection test.' }] }],
        effort: 'low',
        maxTokens: 2000,
        source: 'test'
      }, null);
      status(res && (res.text || res.stopReason) ? aiT('prefTestOk', { model: aiTutorModelLabel(s) }) : aiT('errorPrefix') + 'empty reply');
    } catch (e) {
      status(e && e.code === 'NO_KEY' ? aiT('needKey') : aiT('errorPrefix') + ((e && e.message) || String(e)));
    }
  };
  const pick = card.querySelector('#ait-pref-folder-pick');
  if (pick) {
    pick.onclick = async () => {
      if (aiTutorIsSmallSurface() && typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
        // The native folder picker closes the small popup, so do it in the full-tab Preferences.
        chrome.tabs.create({ url: chrome.runtime.getURL('popup/popup.html?mode=full&view=preferences&aiPickFolder=1') });
        window.close();
        return;
      }
      aiTutorPrefDraft = aiTutorReadPrefForm();
      try { await aiNotesPickDir(); } catch (e) { /* cancelled */ }
      aiTutorRenderPrefCard();
    };
  }
  const clear = card.querySelector('#ait-pref-folder-clear');
  if (clear) {
    clear.onclick = async () => {
      aiTutorPrefDraft = aiTutorReadPrefForm();
      await aiNotesSetDir(null);
      aiTutorRenderPrefCard();
    };
  }
}

function aiTutorInitPrefCard() {
  aiTutorRenderPrefCard();
  if (new URLSearchParams(window.location.search).get('aiPickFolder') === '1') {
    setTimeout(() => {
      const card = document.getElementById('group-ai-tutor');
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 900);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', aiTutorInitPrefCard);
} else {
  aiTutorInitPrefCard();
}
