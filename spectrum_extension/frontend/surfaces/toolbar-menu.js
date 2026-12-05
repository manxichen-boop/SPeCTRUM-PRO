// Toolbar consolidation: keep the everyday buttons in the popup and full-tab headers, and fold the
// rest (language, theme, glass tuner, AI, diagnostics, about) into one "More" menu.
// The existing elements are moved, not copied, so every listener bound to them keeps working.
'use strict';

const TOOLBAR_MENU_I18N = {
  en: { more: 'More', language: 'Language', theme: 'Theme', ai: 'AI Tutor', tune: 'Tune glass', diag: 'Diagnostics', about: 'About', resetLayout: 'Restore default layout' },
  zh: { more: '更多', language: '语言', theme: '主题', ai: 'AI 辅导', tune: '玻璃调参', diag: '诊断日志', about: '关于', resetLayout: '恢复默认布局' },
  bm: { more: 'Lagi', language: 'Bahasa', theme: 'Tema', ai: 'Tutor AI', tune: 'Laras kaca', diag: 'Diagnostik', about: 'Perihal', resetLayout: 'Pulihkan susun atur asal' }
};

function toolbarMenuT(key) {
  const lang = (typeof currentLang === 'string' && TOOLBAR_MENU_I18N[currentLang]) ? currentLang : 'en';
  return TOOLBAR_MENU_I18N[lang][key] || TOOLBAR_MENU_I18N.en[key] || key;
}

// rows: [{ key, id, kind: 'inline' | 'action', make? }]. 'inline' controls (language, theme) sit in the row;
// 'action' buttons become full-width menu rows. make() builds the element when the page has none with that id.
function toolbarMenuBuild(host, menuId, rows) {
  if (!host || document.getElementById(menuId)) return;
  const wrap = document.createElement('div');
  wrap.className = 'tb-more-wrap';
  wrap.innerHTML = `<button type="button" class="btn-wireframe tb-more-btn" aria-haspopup="true" aria-expanded="false">
      <svg class="icon-svg" viewBox="0 0 24 24" style="width:12px;height:12px;" fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>
      <span class="tb-more-label"></span>
    </button>
    <div class="tb-more-panel" id="${menuId}" role="menu" hidden></div>`;
  const btn = wrap.querySelector('.tb-more-btn');
  const panel = wrap.querySelector('.tb-more-panel');
  let moved = 0;
  rows.forEach((row) => {
    const el = document.getElementById(row.id) || (typeof row.make === 'function' ? row.make() : null);
    if (!el) return;
    const line = document.createElement('div');
    line.className = `tb-more-row tb-more-${row.kind}`;
    line.dataset.tbKey = row.key;
    if (row.kind === 'inline') {
      const label = document.createElement('span');
      label.className = 'tb-more-row-label';
      line.appendChild(label);
    }
    line.appendChild(el);
    if (row.kind === 'action') {
      el.classList.add('tb-more-action');
      el.removeAttribute('style');
      const label = document.createElement('span');
      label.className = 'tb-more-row-label';
      el.appendChild(label);
    }
    panel.appendChild(line);
    moved++;
  });
  if (!moved) return;
  host.appendChild(wrap);

  const close = () => { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    panel.hidden = !panel.hidden;
    btn.setAttribute('aria-expanded', String(!panel.hidden));
    toolbarMenuLabel();
  });
  // Action rows close the menu after their own handler runs; language / theme stay open so the change is visible.
  panel.addEventListener('click', (e) => {
    if (e.target.closest('.tb-more-action')) setTimeout(close, 0);
    if (e.target.closest('[data-lang]')) setTimeout(toolbarMenuLabel, 60);
  });
  document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
}

// Home week grid: back to the original tile order and widths (homeGridResetLayout in home-week-grid.js).
function toolbarMenuMakeResetLayout() {
  if (typeof homeGridResetLayout !== 'function') return null;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'btn-home-reset-layout';
  btn.className = 'btn-wireframe';
  btn.innerHTML = '<svg class="icon-svg" viewBox="0 0 24 24" style="width:12px;height:12px;" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><polyline points="3 3 3 9 9 9"/></svg>';
  btn.addEventListener('click', () => homeGridResetLayout());
  return btn;
}

function toolbarMenuLabel() {
  document.querySelectorAll('.tb-more-label').forEach((el) => { el.textContent = toolbarMenuT('more'); });
  document.querySelectorAll('.tb-more-row').forEach((row) => {
    const label = row.querySelector('.tb-more-row-label');
    if (label) label.textContent = toolbarMenuT(row.dataset.tbKey);
  });
}

function toolbarMenuInit() {
  // Popup / detached window: keep Sync, Pin, Full Workstation, Close visible.
  const popupHost = document.querySelector('#popup-surface-container .popup-header-actions');
  const popupClose = document.getElementById('btn-close-popup');
  toolbarMenuBuild(popupHost, 'tb-more-popup', [
    { key: 'language', id: 'popup-lang-switcher', kind: 'inline' },
    { key: 'theme', id: 'theme-mode-popup', kind: 'inline' },
    { key: 'ai', id: 'btn-ai-tutor-popup', kind: 'action' },
    { key: 'tune', id: 'btn-glass-tuner-popup', kind: 'action' },
    { key: 'about', id: 'btn-about-app-popup', kind: 'action' },
    { key: 'resetLayout', id: 'btn-home-reset-layout', kind: 'action', make: toolbarMenuMakeResetLayout }
  ]);
  if (popupHost && popupClose) popupHost.appendChild(popupClose); // keep ✕ last

  // Full tab: keep the attendance monitor and Sync visible.
  const fullHost = document.querySelector('.fulltab-top-header .header-right-actions');
  toolbarMenuBuild(fullHost, 'tb-more-fulltab', [
    { key: 'language', id: 'rail-lang-switcher', kind: 'inline' },
    { key: 'theme', id: 'theme-mode-fulltab', kind: 'inline' },
    { key: 'tune', id: 'btn-glass-tuner-fulltab', kind: 'action' },
    { key: 'diag', id: 'btn-fulltab-diag', kind: 'action' },
    { key: 'about', id: 'btn-about-app', kind: 'action' }
  ]);

  toolbarMenuLabel();
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === 'LANGUAGE_CHANGED') setTimeout(toolbarMenuLabel, 60);
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', toolbarMenuInit);
} else {
  toolbarMenuInit();
}
