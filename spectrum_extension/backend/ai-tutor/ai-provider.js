// AI provider layer for the AI Tutor and slide notes: settings in chrome.storage.local, streaming calls
// to Claude (Messages API, raw fetch because the extension has no bundler) or any OpenAI-compatible
// /chat/completions endpoint. Messages are kept provider-neutral ({ role, parts, raw }) and converted here.
'use strict';

const AI_TUTOR_SETTINGS_KEY = 'aiTutorSettings';
const AI_TUTOR_ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const AI_TUTOR_ANTHROPIC_VERSION = '2026-10-21';
const AI_TUTOR_CLAUDE_MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (default)' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (faster, cheaper)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (cheapest)' },
  { id: 'claude-fable-5-2', label: 'Claude Fable 5.2 (most capable, pricier)' }
];
// Models that accept server-side fallbacks ("default" routing when a safety classifier declines).
const AI_TUTOR_FALLBACK_MODELS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-fable-5-2'];

const AI_TUTOR_DEFAULT_SETTINGS = {
  provider: 'anthropic',
  anthropicKey: '',
  anthropicModel: 'claude-opus-5-5',
  openaiKey: '',
  openaiBaseUrl: 'https://api.openai.com/v1',
  openaiModel: '',
  replyLang: 'auto',
  notesPrompt: ''
};

function aiTutorLoadSettings() {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.get([AI_TUTOR_SETTINGS_KEY], (res) => {
        resolve(Object.assign({}, AI_TUTOR_DEFAULT_SETTINGS, (res && res[AI_TUTOR_SETTINGS_KEY]) || {}));
      });
    } catch (e) {
      resolve(Object.assign({}, AI_TUTOR_DEFAULT_SETTINGS));
    }
  });
}

function aiTutorSaveSettings(settings) {
  return new Promise((resolve) => {
    const clean = Object.assign({}, AI_TUTOR_DEFAULT_SETTINGS, settings || {});
    try {
      chrome.storage.local.set({ [AI_TUTOR_SETTINGS_KEY]: clean }, () => resolve(clean));
    } catch (e) {
      resolve(clean);
    }
  });
}

function aiTutorHasKey(settings) {
  if (!settings) return false;
  if (settings.provider === 'openai') return Boolean(settings.openaiKey && settings.openaiBaseUrl && settings.openaiModel);
  return Boolean(settings.anthropicKey);
}

function aiTutorModelLabel(settings) {
  if (!settings) return '';
  if (settings.provider === 'openai') return settings.openaiModel || 'OpenAI-compatible';
  const m = AI_TUTOR_CLAUDE_MODELS.find(x => x.id === settings.anthropicModel);
  return m ? m.label.replace(/\s*\(.*\)$/, '') : (settings.anthropicModel || 'Claude');
}

function aiTutorOpenAIOrigin(baseUrl) {
  try {
    const u = new URL(baseUrl);
    return `${u.protocol}//${u.host}/*`;
  } catch (e) {
    return '';
  }
}

// Must run inside a click handler: asks Chrome for access to a custom OpenAI-compatible host.
async function aiTutorEnsureHostPermission(settings) {
  if (!settings || settings.provider !== 'openai') return true;
  const origin = aiTutorOpenAIOrigin(settings.openaiBaseUrl);
  if (!origin || !chrome.permissions) return true;
  try {
    const has = await chrome.permissions.contains({ origins: [origin] });
    if (has) return true;
    return await chrome.permissions.request({ origins: [origin] });
  } catch (e) {
    return true; // CORS may still allow it; the request itself will report failure.
  }
}

// --- Message conversion -------------------------------------------------------------------------

function aiTutorToAnthropicMessages(history) {
  return history.map((m) => {
    if (m.role === 'assistant') {
      if (Array.isArray(m.raw) && m.raw.length) return { role: 'assistant', content: m.raw };
      return { role: 'assistant', content: [{ type: 'text', text: m.text || '' }] };
    }
    const docs = [];
    const texts = [];
    (m.parts || []).forEach((p) => {
      if (p.kind === 'pdf' && p.base64 && !p.asText) {
        docs.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: p.base64 }, title: p.name || 'document.pdf' });
      } else if (p.kind === 'image' && p.base64) {
        docs.push({ type: 'image', source: { type: 'base64', media_type: p.mediaType || 'image/png', data: p.base64 } });
      } else if (p.kind === 'pdf' && p.text) {
        texts.push({ type: 'text', text: `<file name="${p.name}">\n${p.text}\n</file>` });
      } else if (p.kind === 'text' && p.text) {
        texts.push({ type: 'text', text: p.text });
      }
    });
    return { role: 'user', content: docs.concat(texts) };
  });
}

function aiTutorToOpenAIMessages(system, history) {
  const out = [{ role: 'system', content: system }];
  history.forEach((m) => {
    if (m.role === 'assistant') {
      out.push({ role: 'assistant', content: m.text || '' });
      return;
    }
    const content = [];
    (m.parts || []).forEach((p) => {
      if (p.kind === 'image' && p.base64) {
        content.push({ type: 'image_url', image_url: { url: `data:${p.mediaType || 'image/png'};base64,${p.base64}` } });
      } else if (p.kind === 'pdf') {
        content.push({ type: 'text', text: `<file name="${p.name}">\n${p.text || '(no extractable text)'}\n</file>` });
      } else if (p.kind === 'text' && p.text) {
        content.push({ type: 'text', text: p.text });
      }
    });
    out.push({ role: 'user', content });
  });
  return out;
}

// After a mid-output fallback, drop thinking / tool blocks that came before the last fallback block
// (the API rejects them on replay); everything else is echoed back unchanged.
function aiTutorCleanAssistantBlocks(blocks) {
  const lastFallback = blocks.map(b => b && b.type).lastIndexOf('fallback');
  if (lastFallback < 0) return blocks;
  return blocks.filter((b, i) => i >= lastFallback || !['thinking', 'redacted_thinking', 'tool_use', 'server_tool_use'].includes(b.type));
}

// --- SSE reading --------------------------------------------------------------------------------

async function aiTutorReadSse(res, onData, signal) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  while (true) {
    if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf('\n\n')) >= 0) {
      const chunk = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      const dataLines = chunk.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim());
      if (!dataLines.length) continue;
      const data = dataLines.join('\n');
      if (data === '[DONE]') return;
      let json;
      try { json = JSON.parse(data); } catch (e) { continue; }
      onData(json);
    }
  }
}

async function aiTutorHttpError(res, providerName) {
  let detail = '';
  try {
    const j = await res.json();
    detail = (j && j.error && (j.error.message || j.error.type)) || JSON.stringify(j).slice(0, 300);
  } catch (e) {
    try { detail = (await res.text()).slice(0, 300); } catch (e2) {}
  }
  const err = new Error(`${providerName} ${res.status}: ${detail || res.statusText}`);
  err.status = res.status;
  return err;
}

// --- Claude -------------------------------------------------------------------------------------

async function aiTutorStreamAnthropic(settings, req, onText, signal) {
  const model = settings.anthropicModel || 'claude-opus-5-5';
  const body = {
    model,
    max_tokens: req.maxTokens || 32000,
    stream: true,
    system: req.system,
    messages: aiTutorToAnthropicMessages(req.history),
    thinking: { type: 'adaptive' },
    output_config: { effort: req.effort || 'medium' },
    cache_control: { type: 'ephemeral' }
  };
  const headers = {
    'content-type': 'application/json',
    'x-api-key': settings.anthropicKey,
    'anthropic-version': AI_TUTOR_ANTHROPIC_VERSION,
    'anthropic-dangerous-direct-browser-access': 'true'
  };
  if (AI_TUTOR_FALLBACK_MODELS.includes(model)) {
    body.fallbacks = 'default';
    headers['anthropic-beta'] = 'server-side-fallback-2026-07-01';
  }

  const res = await fetch(AI_TUTOR_ANTHROPIC_URL, { method: 'POST', headers, body: JSON.stringify(body), signal });
  if (!res.ok) throw await aiTutorHttpError(res, 'Claude API');

  const blocks = [];
  let stopReason = null;
  let text = '';
  const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  const takeUsage = (u) => {
    if (!u) return;
    if (u.input_tokens != null) usage.input = u.input_tokens;
    if (u.output_tokens != null) usage.output = u.output_tokens;
    if (u.cache_read_input_tokens != null) usage.cacheRead = u.cache_read_input_tokens;
    if (u.cache_creation_input_tokens != null) usage.cacheWrite = u.cache_creation_input_tokens;
  };
  await aiTutorReadSse(res, (ev) => {
    if (ev.type === 'message_start') {
      takeUsage(ev.message && ev.message.usage);
    } else if (ev.type === 'content_block_start') {
      blocks[ev.index] = Object.assign({}, ev.content_block);
    } else if (ev.type === 'content_block_delta') {
      const b = blocks[ev.index];
      if (!b) return;
      const d = ev.delta || {};
      if (d.type === 'text_delta') {
        b.text = (b.text || '') + d.text;
        text += d.text;
        onText(text);
      } else if (d.type === 'thinking_delta') {
        b.thinking = (b.thinking || '') + d.thinking;
      } else if (d.type === 'signature_delta') {
        b.signature = d.signature;
      }
    } else if (ev.type === 'message_delta') {
      if (ev.delta && ev.delta.stop_reason) stopReason = ev.delta.stop_reason;
      takeUsage(ev.usage); // cumulative counts
    } else if (ev.type === 'error') {
      throw new Error(`Claude API: ${(ev.error && ev.error.message) || 'stream error'}`);
    }
  }, signal);

  return { text, stopReason, raw: aiTutorCleanAssistantBlocks(blocks.filter(Boolean)), usage, model };
}

// --- OpenAI-compatible --------------------------------------------------------------------------

async function aiTutorStreamOpenAI(settings, req, onText, signal) {
  const base = String(settings.openaiBaseUrl || '').replace(/\/+$/, '');
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${settings.openaiKey}` },
    body: JSON.stringify({
      model: settings.openaiModel,
      stream: true,
      stream_options: { include_usage: true },
      messages: aiTutorToOpenAIMessages(req.system, req.history)
    }),
    signal
  });
  if (!res.ok) throw await aiTutorHttpError(res, 'API');
  let text = '';
  let stopReason = null;
  let usage = null;
  await aiTutorReadSse(res, (ev) => {
    if (ev && ev.usage) {
      const cached = (ev.usage.prompt_tokens_details && ev.usage.prompt_tokens_details.cached_tokens) || 0;
      usage = { input: (ev.usage.prompt_tokens || 0) - cached, output: ev.usage.completion_tokens || 0, cacheRead: cached, cacheWrite: 0 };
    }
    const c = ev && ev.choices && ev.choices[0];
    if (!c) {
      if (ev && ev.error) throw new Error(`API: ${ev.error.message || 'stream error'}`);
      return;
    }
    const piece = c.delta && typeof c.delta.content === 'string' ? c.delta.content : '';
    if (piece) {
      text += piece;
      onText(text);
    }
    if (c.finish_reason) stopReason = c.finish_reason;
  }, signal);
  return { text, stopReason, raw: null, usage, model: settings.openaiModel };
}

// req: { system, history, maxTokens?, effort?, source? }. Returns { text, stopReason, raw, usage, model }.
async function aiTutorStream(settings, req, onText, signal) {
  if (!aiTutorHasKey(settings)) {
    const err = new Error('NO_KEY');
    err.code = 'NO_KEY';
    throw err;
  }
  const cb = typeof onText === 'function' ? onText : () => {};
  if (settings.provider === 'openai') {
    // PDFs go to OpenAI-compatible models as extracted text.
    for (const m of req.history) {
      for (const p of (m.parts || [])) {
        if (p.kind === 'pdf' && p.text === undefined && p.blob) p.text = await aiTutorPdfToText(p.blob);
      }
    }
    return aiTutorRecordUsage(await aiTutorStreamOpenAI(settings, req, cb, signal), req);
  }
  return aiTutorRecordUsage(await aiTutorStreamAnthropic(settings, req, cb, signal), req);
}

// Token counts go to backend/ai-tutor/ai-usage.js (usage ring, period totals).
function aiTutorRecordUsage(res, req) {
  if (res && res.usage && typeof aiUsageRecord === 'function') {
    aiUsageRecord(res.model, res.usage, req && req.source);
  }
  return res;
}

function aiTutorReplyLanguageName(settings) {
  let lang = settings && settings.replyLang;
  if (!lang || lang === 'auto') lang = (typeof currentLang !== 'undefined' && currentLang) || 'en';
  if (lang === 'zh') return 'Simplified Chinese (keep technical terms in English in parentheses where useful)';
  if (lang === 'bm') return 'Bahasa Melayu';
  return 'English';
}
