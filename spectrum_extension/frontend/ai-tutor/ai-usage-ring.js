// Usage ring on the right of the AI Tutor / AI Notes dialog headers: how much of the token budget
// for the current period (day / week / month, set in Preferences -> AI Tutor) has been used.
// Click it for details: tokens, estimated cost, this window, last call. Data: backend/ai-tutor/ai-usage.js.
'use strict';

const AI_USAGE_RING_I18N = {
  en: {
    title: 'AI usage', day: 'Today', week: 'This week', month: 'This month', usedDay: 'Used today', usedWeek: 'Used this week', usedMonth: 'Used this month',
    used: '{used} of {budget} tokens ({pct}%)', cost: 'Estimated cost: {cost}', costNote: 'List-price estimate; your provider console has the real bill.',
    unpriced: '{n} tokens from a model without a known price', session: 'This window: {n} tokens', last: 'Last call: {n} tokens · {cost}',
    resets: 'Resets {when}', calls: '{n} calls',
    prefTitle: 'Usage ring', prefDesc: 'The ring in the AI dialogs fills up against this token budget.',
    prefPeriod: 'Period', prefBudget: 'Budget (tokens)', pDay: 'Daily', pWeek: 'Weekly (from Monday)', pMonth: 'Monthly (matches API billing)',
    prefNow: 'So far: {used} tokens · {cost}'
  },
  zh: {
    title: 'AI 用量', day: '今天', week: '本周', month: '本月', usedDay: '今日已用', usedWeek: '本周已用', usedMonth: '本月已用',
    used: '已用 {used} / {budget} tokens（{pct}%）', cost: '预估费用：{cost}', costNote: '按官方单价估算，实际以服务商后台账单为准。',
    unpriced: '另有 {n} tokens 来自没有标价的模型', session: '本窗口：{n} tokens', last: '上一次：{n} tokens · {cost}',
    resets: '{when} 重置', calls: '{n} 次调用',
    prefTitle: '用量圆环', prefDesc: 'AI 对话框标题栏右边的圆环按这个预算显示用量。',
    prefPeriod: '统计周期', prefBudget: '预算（tokens）', pDay: '每天', pWeek: '每周（周一重置）', pMonth: '每月（和 API 账单一致）',
    prefNow: '当前周期已用 {used} tokens · {cost}'
  },
  bm: {
    title: 'Penggunaan AI', day: 'Hari ini', week: 'Minggu ini', month: 'Bulan ini', usedDay: 'Guna hari ini', usedWeek: 'Guna minggu ini', usedMonth: 'Guna bulan ini',
    used: '{used} daripada {budget} token ({pct}%)', cost: 'Anggaran kos: {cost}', costNote: 'Anggaran harga senarai; bil sebenar di konsol pembekal.',
    unpriced: '{n} token daripada model tanpa harga', session: 'Tetingkap ini: {n} token', last: 'Panggilan terakhir: {n} token · {cost}',
    resets: 'Set semula {when}', calls: '{n} panggilan',
    prefTitle: 'Cincin penggunaan', prefDesc: 'Cincin dalam dialog AI diisi mengikut bajet token ini.',
    prefPeriod: 'Tempoh', prefBudget: 'Bajet (token)', pDay: 'Harian', pWeek: 'Mingguan (dari Isnin)', pMonth: 'Bulanan (ikut bil API)',
    prefNow: 'Setakat ini: {used} token · {cost}'
  }
};

function aiUsageRingT(key, params) {
  const lang = (typeof currentLang === 'string' && AI_USAGE_RING_I18N[currentLang]) ? currentLang : 'en';
  let s = AI_USAGE_RING_I18N[lang][key] || AI_USAGE_RING_I18N.en[key] || key;
  Object.keys(params || {}).forEach((k) => { s = s.replace(`{${k}}`, params[k]); });
  return s;
}

function aiUsageRingEsc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function aiUsageRingSvg(frac) {
  const r = 9;
  const c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, frac));
  const level = frac >= 0.9 ? 'high' : (frac >= 0.6 ? 'mid' : 'low');
  return `<svg viewBox="0 0 24 24" width="24" height="24" class="ai-usage-ring-svg ai-usage-${level}" aria-hidden="true">
    <circle cx="12" cy="12" r="${r}" class="ai-usage-track"/>
    <circle cx="12" cy="12" r="${r}" class="ai-usage-fill" stroke-dasharray="${(c * f).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 12 12)"/>
  </svg>`;
}

async function aiUsageRingDetailsHtml(t) {
  const lang = currentLang === 'zh' ? 'zh-CN' : (currentLang === 'bm' ? 'ms-MY' : 'en-GB');
  const pct = Math.round((t.tokens / t.budgetTokens) * 100);
  const lines = [
    `<div class="ai-usage-pop-title">${aiUsageRingEsc(aiUsageRingT('title'))} · ${aiUsageRingEsc(aiUsageRingT(t.period))}</div>`,
    `<div>${aiUsageRingEsc(aiUsageRingT('used', { used: aiUsageFormatTokens(t.tokens), budget: aiUsageFormatTokens(t.budgetTokens), pct }))}</div>`,
    `<div class="ai-usage-pop-muted">in ${aiUsageFormatTokens(t.input)} · out ${aiUsageFormatTokens(t.output)} · cache ${aiUsageFormatTokens(t.cache)} · ${aiUsageRingEsc(aiUsageRingT('calls', { n: t.calls }))}</div>`,
    `<div>${aiUsageRingEsc(aiUsageRingT('cost', { cost: aiUsageFormatCost(t.cost) }))}</div>`
  ];
  if (t.unpricedTokens) lines.push(`<div class="ai-usage-pop-muted">${aiUsageRingEsc(aiUsageRingT('unpriced', { n: aiUsageFormatTokens(t.unpricedTokens) }))}</div>`);
  lines.push(`<div class="ai-usage-pop-sep"></div>`);
  lines.push(`<div>${aiUsageRingEsc(aiUsageRingT('session', { n: aiUsageFormatTokens(aiUsageSessionTokens) }))}</div>`);
  if (aiUsageLastCall) lines.push(`<div>${aiUsageRingEsc(aiUsageRingT('last', { n: aiUsageFormatTokens(aiUsageLastCall.tokens), cost: aiUsageFormatCost(aiUsageLastCall.cost) }))}</div>`);
  lines.push(`<div class="ai-usage-pop-muted">${aiUsageRingEsc(aiUsageRingT('resets', { when: t.end.toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'short' }) }))}</div>`);
  lines.push(`<div class="ai-usage-pop-muted">${aiUsageRingEsc(aiUsageRingT('costNote'))}</div>`);
  return lines.join('');
}

// Draws every ring on the page (the dialogs add a [data-ai-usage-ring] button to their headers).
async function aiUsageRingRefresh() {
  const rings = document.querySelectorAll('[data-ai-usage-ring]');
  if (!rings.length || typeof aiUsagePeriodTotals !== 'function') return;
  const t = await aiUsagePeriodTotals();
  const frac = t.tokens / t.budgetTokens;
  const label = `${aiUsageRingT(t.period)}: ${aiUsageFormatTokens(t.tokens)} / ${aiUsageFormatTokens(t.budgetTokens)} tokens · ${aiUsageFormatCost(t.cost)}`;
  rings.forEach((btn) => {
    const usedKey = t.period === 'day' ? 'usedDay' : (t.period === 'week' ? 'usedWeek' : 'usedMonth');
    btn.innerHTML = `${aiUsageRingSvg(frac)}<span class="ai-usage-ring-label">${aiUsageRingEsc(aiUsageRingT(usedKey))}</span><span class="ai-usage-ring-num">${aiUsageRingEsc(aiUsageFormatTokens(t.tokens))}</span>`;
    btn.title = label;
    btn.setAttribute('aria-label', label);
  });
  const pop = document.getElementById('ai-usage-pop');
  if (pop && !pop.hidden) pop.innerHTML = await aiUsageRingDetailsHtml(t);
}

async function aiUsageRingToggle(btn) {
  let pop = document.getElementById('ai-usage-pop');
  if (!pop) {
    pop = document.createElement('div');
    pop.id = 'ai-usage-pop';
    pop.className = 'ai-usage-pop';
    pop.hidden = true;
    document.body.appendChild(pop);
  }
  if (!pop.hidden && pop.dataset.anchor === btn.id) {
    pop.hidden = true;
    return;
  }
  pop.dataset.anchor = btn.id;
  pop.innerHTML = await aiUsageRingDetailsHtml(await aiUsagePeriodTotals());
  pop.hidden = false;
  const r = btn.getBoundingClientRect();
  pop.style.top = `${Math.round(r.bottom + 6)}px`;
  pop.style.right = `${Math.max(8, Math.round(window.innerWidth - r.right))}px`;
}

// Preferences -> AI Tutor: period and budget (rendered into #ait-usage-pref by ai-tutor-settings.js).
async function aiUsageRenderPref() {
  const host = document.getElementById('ait-usage-pref');
  if (!host || typeof aiUsageLoadSettings !== 'function') return;
  const s = await aiUsageLoadSettings();
  const t = await aiUsagePeriodTotals();
  const opt = (v, k) => `<option value="${v}"${s.period === v ? ' selected' : ''}>${aiUsageRingEsc(aiUsageRingT(k))}</option>`;
  host.innerHTML = `
    <div class="pref-row-box ai-usage-pref">
      <div class="pref-row-text">
        <div class="pref-row-title">${aiUsageRingEsc(aiUsageRingT('prefTitle'))}</div>
        <div class="pref-row-subtitle">${aiUsageRingEsc(aiUsageRingT('prefDesc'))}</div>
        <div class="pref-row-subtitle">${aiUsageRingEsc(aiUsageRingT('prefNow', { used: aiUsageFormatTokens(t.tokens), cost: aiUsageFormatCost(t.cost) }))}</div>
      </div>
      <div class="ai-usage-pref-fields">
        <label class="ait-small">${aiUsageRingEsc(aiUsageRingT('prefPeriod'))}
          <select id="ai-usage-period" class="ait-input">${opt('day', 'pDay')}${opt('week', 'pWeek')}${opt('month', 'pMonth')}</select>
        </label>
        <label class="ait-small">${aiUsageRingEsc(aiUsageRingT('prefBudget'))}
          <input id="ai-usage-budget" class="ait-input" type="number" min="10000" step="50000" value="${s.budgetTokens}">
        </label>
      </div>
    </div>`;
  host.querySelector('#ai-usage-period').onchange = async (e) => {
    await aiUsageSaveSettings({ period: e.target.value });
    aiUsageRenderPref();
    aiUsageRingRefresh();
  };
  host.querySelector('#ai-usage-budget').onchange = async (e) => {
    await aiUsageSaveSettings({ budgetTokens: parseInt(e.target.value, 10) || AI_USAGE_DEFAULTS.budgetTokens });
    aiUsageRenderPref();
    aiUsageRingRefresh();
  };
}

function aiUsageRingInit() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest && e.target.closest('[data-ai-usage-ring]');
    if (btn) {
      e.stopPropagation();
      aiUsageRingToggle(btn);
      return;
    }
    const pop = document.getElementById('ai-usage-pop');
    if (pop && !pop.hidden && !pop.contains(e.target)) pop.hidden = true;
  });
  window.addEventListener('ai-usage-updated', () => {
    aiUsageRingRefresh();
    aiUsageRenderPref();
  });
}

aiUsageRingInit();
