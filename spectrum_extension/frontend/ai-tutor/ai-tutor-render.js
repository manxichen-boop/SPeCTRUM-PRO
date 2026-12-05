// Rendering for AI output: a small, escape-first Markdown renderer (headings, lists, code, tables,
// quotes / Obsidian callouts, links) and the mind map (Markdown outline -> SVG tree).
'use strict';

function aiTutorEsc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function aiTutorInlineMd(s) {
  let out = aiTutorEsc(s);
  const codes = [];
  out = out.replace(/`([^`]+)`/g, (m, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  out = out.replace(/\[\[([^\]]+)\]\]/g, '<span class="ait-wikilink">$1</span>');
  out = out.replace(/\u0000(\d+)\u0000/g, (m, i) => `<code>${codes[Number(i)]}</code>`);
  return out;
}

function aiTutorRenderMarkdown(md) {
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let i = 0;
  let para = [];
  const flushPara = () => {
    if (para.length) html.push(`<p>${para.map(aiTutorInlineMd).join('<br>')}</p>`);
    para = [];
  };

  while (i < lines.length) {
    const line = lines[i];
    const fence = line.match(/^\s*(```|~~~)\s*([\w+-]*)/);
    if (fence) {
      flushPara();
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) { buf.push(lines[i]); i++; }
      i++;
      html.push(`<pre class="ait-code"${fence[2] ? ` data-lang="${aiTutorEsc(fence[2])}"` : ''}><code>${aiTutorEsc(buf.join('\n'))}</code></pre>`);
      continue;
    }
    if (/^\s*\$\$/.test(line)) {
      flushPara();
      const buf = [line];
      if (!/\$\$\s*$/.test(line.replace(/^\s*\$\$/, ''))) {
        i++;
        while (i < lines.length && !/\$\$/.test(lines[i])) { buf.push(lines[i]); i++; }
        if (i < lines.length) buf.push(lines[i]);
      }
      i++;
      html.push(`<pre class="ait-math">${aiTutorEsc(buf.join('\n'))}</pre>`);
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      flushPara();
      const lvl = Math.min(h[1].length + 1, 6);
      html.push(`<h${lvl}>${aiTutorInlineMd(h[2])}</h${lvl}>`);
      i++;
      continue;
    }
    if (/^\s*([-*_])\s*\1\s*\1[\s\1]*$/.test(line)) {
      flushPara();
      html.push('<hr>');
      i++;
      continue;
    }
    if (/^\s*>/.test(line)) {
      flushPara();
      const buf = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) { buf.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
      const callout = buf[0] && buf[0].match(/^\[!(\w+)\][+-]?\s*(.*)$/);
      if (callout) {
        const kind = callout[1].toLowerCase();
        const title = callout[2] || callout[1];
        html.push(`<div class="ait-callout ait-callout-${aiTutorEsc(kind)}"><div class="ait-callout-title">${aiTutorInlineMd(title)}</div>${aiTutorRenderMarkdown(buf.slice(1).join('\n'))}</div>`);
      } else {
        html.push(`<blockquote>${aiTutorRenderMarkdown(buf.join('\n'))}</blockquote>`);
      }
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      flushPara();
      const row = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
      const head = row(line);
      i += 2;
      const body = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { body.push(row(lines[i])); i++; }
      html.push(`<div class="ait-table-wrap"><table><thead><tr>${head.map(c => `<th>${aiTutorInlineMd(c)}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${r.map(c => `<td>${aiTutorInlineMd(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
      flushPara();
      const items = [];
      while (i < lines.length && (/^\s*([-*+]|\d+[.)])\s+/.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        const m = lines[i].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
        if (m) items.push({ indent: m[1].replace(/\t/g, '  ').length, ordered: /\d/.test(m[2]), text: m[3] });
        else items[items.length - 1].text += ' ' + lines[i].trim();
        i++;
      }
      html.push(aiTutorRenderList(items));
      continue;
    }
    if (!line.trim()) {
      flushPara();
      i++;
      continue;
    }
    para.push(line);
    i++;
  }
  flushPara();
  return html.join('\n');
}

function aiTutorRenderList(items) {
  let html = '';
  const stack = [];
  items.forEach((it) => {
    while (stack.length && it.indent < stack[stack.length - 1].indent) {
      html += `</li></${stack.pop().tag}>`;
    }
    const top = stack[stack.length - 1];
    if (!top || it.indent > top.indent) {
      const tag = it.ordered ? 'ol' : 'ul';
      stack.push({ indent: it.indent, tag });
      html += `<${tag}>`;
    } else {
      html += '</li>';
    }
    let text = it.text;
    let box = '';
    const task = text.match(/^\[([ xX])\]\s+(.*)$/);
    if (task) {
      box = `<input type="checkbox" disabled${task[1] !== ' ' ? ' checked' : ''}> `;
      text = task[2];
    }
    html += `<li>${box}${aiTutorInlineMd(text)}`;
  });
  while (stack.length) html += `</li></${stack.pop().tag}>`;
  return html;
}

// --- Mind map -----------------------------------------------------------------------------------

// Markdown outline -> tree { text, children }. "# X" is the root; deeper headings and bullets nest.
function aiTutorParseOutline(md) {
  const text = String(md || '').replace(/^\s*```[\w-]*\s*$/gm, '');
  const root = { text: '', children: [], level: -1 };
  const stack = [root];
  let headingDepth = 0;
  text.split('\n').forEach((line) => {
    if (!line.trim()) return;
    let depth;
    let label;
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    const b = line.match(/^(\s*)[-*+]\s+(.*)$/) || line.match(/^(\s*)\d+[.)]\s+(.*)$/);
    if (h) {
      depth = h[1].length - 1;
      headingDepth = depth;
      label = h[2];
    } else if (b) {
      depth = headingDepth + 1 + Math.floor(b[1].replace(/\t/g, '  ').length / 2);
      label = b[2];
    } else {
      return;
    }
    label = label.replace(/\*\*|__|`/g, '').trim();
    if (!label) return;
    const node = { text: label, children: [], level: depth };
    while (stack.length > 1 && stack[stack.length - 1].level >= depth) stack.pop();
    stack[stack.length - 1].children.push(node);
    stack.push(node);
  });
  if (root.children.length === 1) return root.children[0];
  root.text = 'Mind map';
  return root;
}

function aiTutorTextWidth(s) {
  let w = 0;
  for (const ch of s) w += /[⺀-￿]/.test(ch) ? 13 : 7;
  return w;
}

const AI_TUTOR_MAP_COLORS = ['#2563eb', '#ea580c', '#16a34a', '#7c3aed', '#db2777', '#0891b2', '#ca8a04', '#dc2626'];

// Returns a standalone SVG string (inline attributes only, so it can be saved as a file).
function aiTutorRenderMindmapSvg(tree, dark) {
  const ROW = 30;
  const GAP_X = 36;
  const PAD = 20;
  const MAX_CHARS = 34;
  const nodes = [];
  let leafIndex = 0;
  const maxWidthAtDepth = [];

  const clip = (s) => (s.length > MAX_CHARS ? s.slice(0, MAX_CHARS - 1) + '…' : s);
  const walk = (n, depth, color) => {
    const label = clip(n.text);
    const w = aiTutorTextWidth(label) + 20;
    maxWidthAtDepth[depth] = Math.max(maxWidthAtDepth[depth] || 0, w);
    const entry = { n, depth, label, full: n.text, w, color, kids: [] };
    nodes.push(entry);
    if (!n.children.length) {
      entry.y = leafIndex * ROW;
      leafIndex++;
    } else {
      n.children.forEach((c, i) => entry.kids.push(walk(c, depth + 1, depth === 0 ? AI_TUTOR_MAP_COLORS[i % AI_TUTOR_MAP_COLORS.length] : color)));
      entry.y = (entry.kids[0].y + entry.kids[entry.kids.length - 1].y) / 2;
    }
    return entry;
  };
  const rootEntry = walk(tree, 0, dark ? '#e2e8f0' : '#0f172a');
  const xAt = [PAD];
  for (let d = 1; d < maxWidthAtDepth.length; d++) xAt[d] = xAt[d - 1] + maxWidthAtDepth[d - 1] + GAP_X;
  const width = xAt[xAt.length - 1] + maxWidthAtDepth[maxWidthAtDepth.length - 1] + PAD;
  const height = Math.max(leafIndex, 1) * ROW + PAD * 2;
  const textColor = dark ? '#e2e8f0' : '#0f172a';
  const bg = dark ? '#0f172a' : '#ffffff';

  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="-apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif" font-size="12">`);
  parts.push(`<rect width="100%" height="100%" fill="${bg}"/>`);
  const cy = (e) => e.y + PAD + ROW / 2;
  nodes.forEach((e) => {
    e.kids.forEach((k) => {
      const x1 = xAt[e.depth] + e.w;
      const x2 = xAt[k.depth];
      const mx = (x1 + x2) / 2;
      parts.push(`<path d="M${x1},${cy(e)} C${mx},${cy(e)} ${mx},${cy(k)} ${x2},${cy(k)}" fill="none" stroke="${k.color}" stroke-width="${e.depth === 0 ? 2.2 : 1.5}" stroke-opacity="0.75"/>`);
    });
  });
  nodes.forEach((e) => {
    const x = xAt[e.depth];
    const y = cy(e) - 11;
    if (e.depth === 0) {
      parts.push(`<rect x="${x}" y="${y - 3}" width="${e.w}" height="28" rx="8" fill="${dark ? '#e2e8f0' : '#0f172a'}"/>`);
      parts.push(`<text x="${x + 10}" y="${cy(e) + 4}" fill="${bg}" font-weight="700" font-size="13"><title>${aiTutorEsc(e.full)}</title>${aiTutorEsc(e.label)}</text>`);
    } else {
      const fill = e.depth === 1 ? e.color : 'none';
      const fg = e.depth === 1 ? '#ffffff' : textColor;
      if (e.depth === 1) parts.push(`<rect x="${x}" y="${y}" width="${e.w}" height="22" rx="11" fill="${fill}"/>`);
      else parts.push(`<line x1="${x}" y1="${cy(e) + 9}" x2="${x + e.w - 6}" y2="${cy(e) + 9}" stroke="${e.color}" stroke-width="1.5"/>`);
      parts.push(`<text x="${x + 10}" y="${cy(e) + 4}" fill="${fg}"${e.depth === 1 ? ' font-weight="600"' : ''}><title>${aiTutorEsc(e.full)}</title>${aiTutorEsc(e.label)}</text>`);
    }
  });
  parts.push('</svg>');
  void rootEntry;
  return parts.join('');
}
