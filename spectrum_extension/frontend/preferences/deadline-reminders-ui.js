// Preferences card for deadline reminders: on/off, which lead times (24 h, 3 h, 1 h), and a test
// notification. Settings live in chrome.storage.local `deadlineReminderSettings`; the queue is built
// in backend/sync/deadline-reminder-queue.js and the alarms run in the service worker.
'use strict';

const DEADLINE_REMINDER_UI_I18N = {
  en: {
    title: 'DEADLINE REMINDERS', badge: 'NOTIFY',
    desc: 'Chrome system notifications before assignments and quizzes are due, even when SPeCTRUM Pro is closed (Chrome must be running). Submitted work is skipped.',
    enable: 'Remind me before deadlines', enableSub: 'Uses the list from your last sync',
    leads: 'When', lead: '{n} h before', test: 'Send a test notification',
    pending: '{n} reminders scheduled', none: 'Nothing due in the next 14 days', next: 'next: {when}',
    testTitle: 'SPeCTRUM Pro test', testBody: 'Reminders are working. If you did not see this, allow Chrome notifications in your system settings.'
  },
  zh: {
    title: '截止提醒', badge: '通知',
    desc: '作业和小测截止前弹出 Chrome 系统通知，不用打开插件也能收到（Chrome 需要在运行）。已提交的会自动跳过。',
    enable: '截止前提醒我', enableSub: '按最近一次同步的作业列表',
    leads: '提前多久', lead: '提前 {n} 小时', test: '发一条测试通知',
    pending: '已安排 {n} 条提醒', none: '未来 14 天没有截止', next: '下一条：{when}',
    testTitle: 'SPeCTRUM Pro 测试', testBody: '提醒功能正常。如果没看到这条，请在系统设置里允许 Chrome 发通知。'
  },
  bm: {
    title: 'PERINGATAN TARIKH AKHIR', badge: 'NOTIFIKASI',
    desc: 'Notifikasi sistem Chrome sebelum tugasan dan kuiz tamat, walaupun SPeCTRUM Pro ditutup (Chrome mesti berjalan). Kerja yang dihantar dilangkau.',
    enable: 'Ingatkan saya sebelum tarikh akhir', enableSub: 'Menggunakan senarai segerak terakhir',
    leads: 'Bila', lead: '{n} jam sebelum', test: 'Hantar notifikasi ujian',
    pending: '{n} peringatan dijadualkan', none: 'Tiada tarikh akhir 14 hari akan datang', next: 'seterusnya: {when}',
    testTitle: 'Ujian SPeCTRUM Pro', testBody: 'Peringatan berfungsi. Jika tidak nampak, benarkan notifikasi Chrome dalam tetapan sistem.'
  }
};

const DEADLINE_REMINDER_LEAD_CHOICES = [24, 3, 1];

function deadlineReminderUiT(key, params) {
  const lang = (typeof currentLang === 'string' && DEADLINE_REMINDER_UI_I18N[currentLang]) ? currentLang : 'en';
  let s = DEADLINE_REMINDER_UI_I18N[lang][key] || DEADLINE_REMINDER_UI_I18N.en[key] || key;
  Object.keys(params || {}).forEach((k) => { s = s.replace(`{${k}}`, params[k]); });
  return s;
}

async function deadlineReminderUiLoad() {
  try {
    const r = await chrome.storage.local.get([DEADLINE_REMINDER_SETTINGS_KEY, DEADLINE_REMINDER_QUEUE_KEY]);
    const s = Object.assign({}, DEADLINE_REMINDER_DEFAULTS, r[DEADLINE_REMINDER_SETTINGS_KEY] || {});
    if (!Array.isArray(s.leads)) s.leads = DEADLINE_REMINDER_DEFAULTS.leads.slice();
    return { settings: s, queue: Array.isArray(r[DEADLINE_REMINDER_QUEUE_KEY]) ? r[DEADLINE_REMINDER_QUEUE_KEY] : [] };
  } catch (e) {
    return { settings: Object.assign({}, DEADLINE_REMINDER_DEFAULTS), queue: [] };
  }
}

async function deadlineReminderUiRender() {
  const card = document.getElementById('group-deadline-reminders');
  if (!card) return;
  const { settings, queue } = await deadlineReminderUiLoad();
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const now = Date.now();
  let count = 0;
  let nextMs = null;
  queue.forEach((q) => {
    settings.leads.forEach((h) => {
      const at = q.dueMs - h * 3600000;
      if (at > now) {
        count++;
        if (nextMs === null || at < nextMs) nextMs = at;
      }
    });
  });
  const lang = currentLang === 'zh' ? 'zh-CN' : (currentLang === 'bm' ? 'ms-MY' : 'en-GB');
  const nextLabel = nextMs ? new Date(nextMs).toLocaleString(lang, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
  const status = !settings.enabled ? '' : (count ? `${deadlineReminderUiT('pending', { n: count })} · ${deadlineReminderUiT('next', { when: nextLabel })}` : deadlineReminderUiT('none'));
  card.innerHTML = `
    <div class="pref-card-header">
      <div class="pref-card-title-wrap">
        <span class="pref-bullet pref-bullet-black">●</span>
        <h3 class="pref-card-title">${esc(deadlineReminderUiT('title'))}</h3>
      </div>
      <span class="pref-badge pref-badge-subtle">${esc(deadlineReminderUiT('badge'))}</span>
    </div>
    <p class="pref-card-desc">${esc(deadlineReminderUiT('desc'))}</p>
    <div class="pref-row-box" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
      <div class="pref-row-text">
        <div class="pref-row-title">${esc(deadlineReminderUiT('enable'))}</div>
        <div class="pref-row-subtitle">${esc(deadlineReminderUiT('enableSub'))}</div>
      </div>
      <label class="pref-switch"><input type="checkbox" id="chk-deadline-reminders"${settings.enabled ? ' checked' : ''}><span class="pref-switch-slider"></span></label>
    </div>
    <div class="pref-row-box dr-leads-row">
      <div class="pref-row-title">${esc(deadlineReminderUiT('leads'))}</div>
      <div class="dr-leads">
        ${DEADLINE_REMINDER_LEAD_CHOICES.map(h => `<label class="dr-lead"><input type="checkbox" data-dr-lead="${h}"${settings.leads.includes(h) ? ' checked' : ''}${settings.enabled ? '' : ' disabled'}> ${esc(deadlineReminderUiT('lead', { n: h }))}</label>`).join('')}
      </div>
      <div class="dr-foot">
        <span class="pref-row-subtitle" id="dr-status">${esc(status)}</span>
        <button type="button" class="pref-wireframe-btn" id="btn-dr-test">${esc(deadlineReminderUiT('test'))}</button>
      </div>
    </div>`;
}

async function deadlineReminderUiSave(patch) {
  const { settings } = await deadlineReminderUiLoad();
  const next = Object.assign({}, settings, patch);
  try { await chrome.storage.local.set({ [DEADLINE_REMINDER_SETTINGS_KEY]: next }); } catch (e) {}
  deadlineReminderUiRender();
}

function deadlineReminderUiBind() {
  const card = document.getElementById('group-deadline-reminders');
  if (!card || card.dataset.bound) return;
  card.dataset.bound = '1';
  card.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'chk-deadline-reminders') {
      deadlineReminderUiSave({ enabled: t.checked });
      return;
    }
    if (t.dataset && t.dataset.drLead) {
      const leads = Array.from(card.querySelectorAll('[data-dr-lead]')).filter(x => x.checked).map(x => Number(x.dataset.drLead));
      deadlineReminderUiSave({ leads });
    }
  });
  card.addEventListener('click', (e) => {
    if (!(e.target.closest && e.target.closest('#btn-dr-test'))) return;
    try {
      chrome.runtime.sendMessage({ type: 'DEADLINE_REMINDER_TEST', title: deadlineReminderUiT('testTitle'), message: deadlineReminderUiT('testBody') });
    } catch (err) {}
  });
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[DEADLINE_REMINDER_QUEUE_KEY]) deadlineReminderUiRender();
    });
  } catch (e) {}
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('[data-lang]')) setTimeout(deadlineReminderUiRender, 80);
  });
}

function deadlineReminderUiInit() {
  deadlineReminderUiRender();
  deadlineReminderUiBind();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', deadlineReminderUiInit);
} else {
  deadlineReminderUiInit();
}
