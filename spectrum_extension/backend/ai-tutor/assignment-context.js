// Gathers what the AI needs about an assignment: the description from its SPeCTRUM page and the
// attached files (instructor attachments only, never the student's own submission), and turns each
// file into a model input part (PDF / image as-is, DOCX / PPTX / text files as extracted text).
'use strict';

const AI_TUTOR_TEXT_LIMIT = 120000;          // characters kept per text-extracted file
const AI_TUTOR_MAX_FILE_BYTES = 25 * 1024 * 1024;
const AI_TUTOR_MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const AI_TUTOR_TEXT_EXTS = ['txt', 'md', 'csv', 'tsv', 'json', 'py', 'java', 'c', 'cpp', 'h', 'js', 'ts', 'html', 'css', 'sql', 'r', 'm', 'ipynb', 'xml', 'tex'];
const AI_TUTOR_IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };

function aiTutorAssignmentUrl(src) {
  if (!src) return '';
  const raw = String(src.viewUrl || src.url || '').trim();
  return /^https?:\/\//i.test(raw) ? raw : '';
}

function aiTutorFileNameFromUrl(href) {
  try {
    const clean = href.split('#')[0].split('?')[0];
    return decodeURIComponent(clean.substring(clean.lastIndexOf('/') + 1)) || 'file';
  } catch (e) {
    return 'file';
  }
}

function aiTutorFileExt(name) {
  const m = String(name || '').toLowerCase().match(/\.([a-z0-9]{1,5})$/);
  return m ? m[1] : '';
}

function aiTutorHtmlToText(el) {
  if (!el) return '';
  const clone = el.cloneNode(true);
  clone.querySelectorAll('script,style').forEach(n => n.remove());
  clone.querySelectorAll('br').forEach(n => n.replaceWith('\n'));
  clone.querySelectorAll('p,div,li,tr,h1,h2,h3,h4,h5,h6').forEach(n => n.append('\n'));
  clone.querySelectorAll('li').forEach(n => n.prepend('- '));
  return (clone.textContent || '').replace(/[ \t ]+/g, ' ').replace(/\n\s*\n\s*\n+/g, '\n\n').trim();
}

// Collect instructor files from a parsed assignment / quiz page.
function aiTutorCollectFiles(root, baseUrl) {
  const files = [];
  const seen = new Set();
  if (!root) return files;
  root.querySelectorAll('a[href], img[src]').forEach((el) => {
    if (el.closest('.submissionstatustable, .submissionsummarytable, .feedback, [data-region="submission"], .plugincontentsummary')) return;
    const rawHref = el.tagName === 'IMG' ? el.getAttribute('src') : el.getAttribute('href');
    if (!rawHref) return;
    let href;
    try { href = new URL(rawHref, baseUrl).href; } catch (e) { return; }
    const isPluginFile = href.includes('pluginfile.php');
    const isResource = href.includes('/mod/resource/view.php');
    if (!isPluginFile && !isResource) return;
    if (/assignsubmission|assignfeedback|\/user\/icon\/|\/theme\/|\/course\/overviewfiles\//i.test(href)) return;
    const key = href.replace(/[?&]forcedownload=1/, '');
    if (seen.has(key)) return;
    seen.add(key);
    let name = el.tagName === 'IMG' ? '' : (el.textContent || '').trim();
    if (!name || name.length > 120) name = aiTutorFileNameFromUrl(href);
    if (el.tagName === 'IMG' && !aiTutorFileExt(name)) return;
    files.push({ url: href, name, isResource });
  });
  return files;
}

// Returns { status: 'ok'|'login'|'nourl'|'error', url, descriptionText, files: [{ url, name }] }
async function aiTutorFetchAssignmentContext(src) {
  const url = aiTutorAssignmentUrl(src);
  if (!url || !url.includes('/mod/')) {
    // No activity page: fall back to the description the Due view already knows how to load.
    if (typeof loadActivityDescription === 'function') {
      const r = await loadActivityDescription(src, { fromDue: true });
      if (r && r.status === 'ok') {
        const doc = new DOMParser().parseFromString(r.contentHtml || '', 'text/html');
        return { status: 'ok', url: r.url || url, descriptionText: aiTutorHtmlToText(doc.body), files: aiTutorCollectFiles(doc.body, 'https://spectrum.um.edu.my/') };
      }
      return { status: (r && r.status) || 'error', url, descriptionText: '', files: [] };
    }
    return { status: 'nourl', url, descriptionText: '', files: [] };
  }

  const res = await fetchWithTimeout(url, { credentials: 'include' }, 15000);
  if (!res || !res.ok) return { status: 'error', url, descriptionText: '', files: [] };
  if ((res.url || '').includes('/login/') || (res.url || '').includes('microsoftonline.com')) {
    return { status: 'login', url, descriptionText: '', files: [] };
  }
  const html = await res.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const main = doc.querySelector('#region-main') || doc.body;
  const intro = main.querySelector('.activity-description, #intro, [data-region="activity-information"] + div, .box.generalbox') ;
  const descRoot = intro || main;
  let descriptionText = aiTutorHtmlToText(descRoot);
  if (!intro) {
    // Whole region-main: drop the submission status table text.
    const clone = main.cloneNode(true);
    clone.querySelectorAll('.submissionstatustable, .submissionsummarytable, form, .btn, nav').forEach(n => n.remove());
    descriptionText = aiTutorHtmlToText(clone);
  }
  const dates = main.querySelector('[data-region="activity-dates"], .activity-dates');
  if (dates) descriptionText = `${aiTutorHtmlToText(dates)}\n\n${descriptionText}`;
  return { status: 'ok', url: res.url || url, descriptionText: descriptionText.slice(0, AI_TUTOR_TEXT_LIMIT), files: aiTutorCollectFiles(main, res.url || url) };
}

// --- Downloading and converting files -------------------------------------------------------------

async function aiTutorDownload(url, name) {
  if (url.includes('/mod/resource/view.php') && typeof materialsFetchFileWithRedirect === 'function') {
    const r = await materialsFetchFileWithRedirect(url, name || 'file', ['.pdf', '.pptx', '.docx', '.ppt', '.doc', '.txt', '.png', '.jpg', '.jpeg', '.zip', '.xlsx', '.csv']);
    if (!r) throw new Error('download failed');
    return r;
  }
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok || res.url.includes('/login/')) throw new Error(`download failed (${res.status})`);
  const blob = await res.blob();
  let filename = name || aiTutorFileNameFromUrl(res.url);
  const cd = res.headers.get('content-disposition') || '';
  const utf = cd.match(/filename\*=UTF-8''([^;]+)/i);
  const std = cd.match(/filename="([^"]+)"/i);
  if (utf) filename = decodeURIComponent(utf[1]);
  else if (std) filename = std[1];
  if (!aiTutorFileExt(filename)) filename = aiTutorFileNameFromUrl(res.url) || filename;
  return { blob, filename };
}

function aiTutorBlobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).split(',')[1] || '');
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
}

async function aiTutorPdfToText(blob) {
  if (typeof pdfjsLib === 'undefined') return '';
  const data = new Uint8Array(await blob.arrayBuffer());
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    pages.push(`--- Page ${i} ---\n` + tc.items.map(it => it.str).join(' '));
  }
  return pages.join('\n\n');
}

function aiTutorDecodeXmlText(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

async function aiTutorDocxToText(blob) {
  const zip = await JSZip.loadAsync(blob);
  const f = zip.file('word/document.xml');
  if (!f) return '';
  const xml = await f.async('string');
  const text = xml
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '');
  return aiTutorDecodeXmlText(text).replace(/\n{3,}/g, '\n\n').trim();
}

async function aiTutorPptxToText(blob) {
  const zip = await JSZip.loadAsync(blob);
  const slideFiles = Object.keys(zip.files)
    .filter(p => /^ppt\/slides\/slide\d+\.xml$/.test(p))
    .sort((a, b) => parseInt(a.match(/(\d+)\.xml$/)[1], 10) - parseInt(b.match(/(\d+)\.xml$/)[1], 10));
  const out = [];
  for (const p of slideFiles) {
    const xml = await zip.file(p).async('string');
    const paras = xml.split(/<\/a:p>/).map(seg => (seg.match(/<a:t>([^<]*)<\/a:t>/g) || []).map(t => t.replace(/<\/?a:t>/g, '')).join('')).filter(Boolean);
    const n = p.match(/(\d+)\.xml$/)[1];
    const notesFile = zip.file(`ppt/notesSlides/notesSlide${n}.xml`);
    let notes = '';
    if (notesFile) {
      const nx = await notesFile.async('string');
      notes = (nx.match(/<a:t>([^<]*)<\/a:t>/g) || []).map(t => t.replace(/<\/?a:t>/g, '')).join(' ').trim();
    }
    out.push(`## Slide ${n}\n${aiTutorDecodeXmlText(paras.join('\n'))}${notes ? `\n(Speaker notes: ${aiTutorDecodeXmlText(notes)})` : ''}`);
  }
  return out.join('\n\n');
}

function aiTutorIpynbToText(raw) {
  try {
    const nb = JSON.parse(raw);
    return (nb.cells || []).map(c => `[${c.cell_type}]\n${Array.isArray(c.source) ? c.source.join('') : (c.source || '')}`).join('\n\n');
  } catch (e) {
    return raw;
  }
}

// Turns a downloaded file into a model input part.
// Returns { kind: 'pdf'|'image'|'text'|'skip', name, base64?, blob?, mediaType?, text?, truncated?, reason? }
async function aiTutorFileToPart(blob, filename) {
  const name = filename || 'file';
  const ext = aiTutorFileExt(name);
  if (blob.size > AI_TUTOR_MAX_FILE_BYTES) return { kind: 'skip', name, reason: 'tooLarge' };
  const head = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
  const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46;
  if (isPdf || ext === 'pdf') {
    return { kind: 'pdf', name, blob, base64: await aiTutorBlobToBase64(blob), bytes: blob.size };
  }
  if (AI_TUTOR_IMAGE_TYPES[ext]) {
    if (blob.size > AI_TUTOR_MAX_IMAGE_BYTES) return { kind: 'skip', name, reason: 'tooLarge' };
    return { kind: 'image', name, mediaType: AI_TUTOR_IMAGE_TYPES[ext], base64: await aiTutorBlobToBase64(blob) };
  }
  let text = null;
  try {
    if (ext === 'docx') text = await aiTutorDocxToText(blob);
    else if (ext === 'pptx') text = await aiTutorPptxToText(blob);
    else if (ext === 'ipynb') text = aiTutorIpynbToText(await blob.text());
    else if (AI_TUTOR_TEXT_EXTS.includes(ext)) text = await blob.text();
  } catch (e) {
    return { kind: 'skip', name, reason: 'unreadable' };
  }
  if (text === null) return { kind: 'skip', name, reason: 'unsupported' };
  const truncated = text.length > AI_TUTOR_TEXT_LIMIT;
  return { kind: 'text', name, text: `<file name="${name}">\n${text.slice(0, AI_TUTOR_TEXT_LIMIT)}\n</file>`, truncated, fromPptx: ext === 'pptx' };
}

// Claude takes at most 32 MB per request: past ~20 MB of PDFs, send the rest as extracted text.
async function aiTutorFitPdfBudget(parts) {
  let total = 0;
  for (const p of parts) {
    if (p.kind !== 'pdf') continue;
    total += p.bytes || 0;
    if (total > 20 * 1024 * 1024) {
      p.text = await aiTutorPdfToText(p.blob);
      p.asText = true;
    }
  }
}
