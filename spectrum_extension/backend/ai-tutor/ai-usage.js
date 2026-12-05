// AI token usage: every AI call (tutor chat, slide notes, connection test) records its token counts
// here, per day and model, in chrome.storage.local `aiUsageLog`. Totals for the chosen period
// (day / week from Monday / month) feed the usage ring in the AI dialogs. Costs are estimates from
// the public per-token list prices below; the real bill is on the provider's console.
'use strict';

const AI_USAGE_LOG_KEY = 'aiUsageLog';
const AI_USAGE_SETTINGS_KEY = 'aiUsageSettings';
const AI_USAGE_DEFAULTS = { period: 'month', budgetTokens: 3000000 };

// USD per 1M tokens: [input, output, cache read]. Cache writes are billed at 1.25 x input.
const AI_USAGE_PRICES = {
  'claude-opus-5-5': [4, 20, 0.2],
  'claude-sonnet-5-5': [2, 10, 0.1],
  'claude-haiku-5-5': [0.1, 0.5, 0.01],
  'claude-fable-5-2': [8, 40, 0.2]
};

let aiUsageSessionTokens = 0; // tokens used since this window opened
let aiUsageLastCall = null;

function aiUsageDayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Estimated USD cost of one call, or null when the model has no known price (e.g. OpenAI-compatible).
function aiUsageCost(model, u) {
  const p = AI_USAGE_PRICES[model];
  if (!p) return null;
  return ((u.input || 0) * p[0] + (u.cacheWrite || 0) * p[0] * 1.25 + (u.cacheRead || 0) * p[2] + (u.output || 0) * p[1]) / 1e6;
}

function aiUsageTotalTokens(u) {
  return (u.input || 0) + (u.output || 0) + (u.cacheRead || 0) + (u.cacheWrite || 0);
}

async function aiUsageLoadSettings() {
  try {
    const r = await chrome.storage.local.get([AI_USAGE_SETTINGS_KEY]);
    const s = Object.assign({}, AI_USAGE_DEFAULTS, r[AI_USAGE_SETTINGS_KEY] || {});
    if (!['day', 'week', 'month'].includes(s.period)) s.period = 'month';
    s.budgetTokens = Math.max(10000, parseInt(s.budgetTokens, 10) || AI_USAGE_DEFAULTS.budgetTokens);
    return s;
  } catch (e) {
    return Object.assign({}, AI_USAGE_DEFAULTS);
  }
}

async function aiUsageSaveSettings(patch) {
  const next = Object.assign(await aiUsageLoadSettings(), patch);
  try { await chrome.storage.local.set({ [AI_USAGE_SETTINGS_KEY]: next }); } catch (e) {}
  return next;
}

// usage: { input, output, cacheRead, cacheWrite } (any may be missing). source: 'tutor' | 'notes' | 'test'.
async function aiUsageRecord(model, usage, source) {
  if (!usage) return;
  const u = {
    input: Number(usage.input) || 0,
    output: Number(usage.output) || 0,
    cacheRead: Number(usage.cacheRead) || 0,
    cacheWrite: Number(usage.cacheWrite) || 0
  };
  const tokens = aiUsageTotalTokens(u);
  if (!tokens) return;
  const cost = aiUsageCost(model, u);
  aiUsageSessionTokens += tokens;
  aiUsageLastCall = { model, source: source || '', tokens, cost, ts: Date.now(), usage: u };
  try {
    const r = await chrome.storage.local.get([AI_USAGE_LOG_KEY]);
    const log = Array.isArray(r[AI_USAGE_LOG_KEY]) ? r[AI_USAGE_LOG_KEY] : [];
    const day = aiUsageDayKey(new Date());
    let row = log.find(x => x.day === day && x.model === model);
    if (!row) {
      row = { day, model, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0, calls: 0, priced: cost !== null };
      log.push(row);
    }
    row.input += u.input;
    row.output += u.output;
    row.cacheRead += u.cacheRead;
    row.cacheWrite += u.cacheWrite;
    row.cost += cost || 0;
    row.calls += 1;
    // Keep roughly four months.
    const cutoff = aiUsageDayKey(new Date(Date.now() - 125 * 86400000));
    await chrome.storage.local.set({ [AI_USAGE_LOG_KEY]: log.filter(x => x.day >= cutoff) });
  } catch (e) {}
  try { window.dispatchEvent(new CustomEvent('ai-usage-updated', { detail: aiUsageLastCall })); } catch (e) {}
}

// First day of the current period (local): today, this Monday, or the 1st of the month.
function aiUsagePeriodStart(period, now) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (period === 'month') d.setDate(1);
  return d;
}

// Returns { tokens, input, output, cache, cost, unpricedTokens, calls, start, end, period, budgetTokens }.
async function aiUsagePeriodTotals() {
  const s = await aiUsageLoadSettings();
  const now = new Date();
  const start = aiUsagePeriodStart(s.period, now);
  const end = new Date(start);
  if (s.period === 'day') end.setDate(end.getDate() + 1);
  else if (s.period === 'week') end.setDate(end.getDate() + 7);
  else end.setMonth(end.getMonth() + 1);
  const from = aiUsageDayKey(start);
  const out = { tokens: 0, input: 0, output: 0, cache: 0, cost: 0, unpricedTokens: 0, calls: 0, start, end, period: s.period, budgetTokens: s.budgetTokens };
  try {
    const r = await chrome.storage.local.get([AI_USAGE_LOG_KEY]);
    (Array.isArray(r[AI_USAGE_LOG_KEY]) ? r[AI_USAGE_LOG_KEY] : []).forEach((x) => {
      if (x.day < from) return;
      const t = (x.input || 0) + (x.output || 0) + (x.cacheRead || 0) + (x.cacheWrite || 0);
      out.tokens += t;
      out.input += x.input || 0;
      out.output += x.output || 0;
      out.cache += (x.cacheRead || 0) + (x.cacheWrite || 0);
      out.cost += x.cost || 0;
      out.calls += x.calls || 0;
      if (!x.priced) out.unpricedTokens += t;
    });
  } catch (e) {}
  return out;
}

function aiUsageFormatTokens(n) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(n >= 1e5 ? 0 : 1)}k`;
  return String(n);
}

function aiUsageFormatCost(usd) {
  if (usd === null || usd === undefined) return '—';
  if (usd < 0.01) return usd > 0 ? '<$0.01' : '$0';
  return `$${usd.toFixed(usd < 1 ? 3 : 2)}`;
}
