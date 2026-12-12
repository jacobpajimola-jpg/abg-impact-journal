/* Quality checks for a laid-out Material Builder document. They run after generation, after every edit and before
 * export or approval. The layout engine has already tried to correct length and space problems; what remains here
 * is reported with the section it belongs to and, where possible, a one-click fix. Errors block approval. */
import { TYPES, textOf } from './schema.js';
import { contrast } from '../creative/qc.js';
import { strokeHits, shapeHits } from './art.js';

const NUM_RE = /\d[\d,]*(?:\.\d+)?%?\+?/g;
export const numKey = s => String(s).replace(/[,+]/g, '').replace(/\.0+$/, '');
export function numbersIn(text){ return [...new Set((String(text || '').match(NUM_RE) || []).map(numKey))].filter(n => n.length); }
/* years, ordinals in names and small list numbers are not claims */
const harmless = n => /^(19|20)\d\d$/.test(n) || +n <= 12 && !/%/.test(n);

const area = (a, b) => { const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)); const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)); return x * y; };
const boxOf = (e, ts) => {
  if (e.type === 'text') { const L = ts.layout(e); const w = Math.max(0, ...L.lines.map(l => l.w)); const x = e.align === 'center' ? e.x + (e.w - w) / 2 : e.align === 'right' ? e.x + e.w - w : e.x; return {x, y: e.y, w, h: L.height, L}; }
  if (e.type === 'line') return {x: Math.min(e.x1, e.x2), y: Math.min(e.y1, e.y2), w: Math.abs(e.x2 - e.x1), h: Math.abs(e.y2 - e.y1)};
  return {x: e.x, y: e.y, w: e.w, h: e.h};
};
const CONTENT = e => (e.type === 'text' && e.role !== 'decor') || (e.type === 'image') || (e.type === 'rect' && e.role === 'placeholder');

/* ctx: {ts, allowed: Set of number keys from the sources, imageErrors: Set of src keys, external: bool} */
export function checkDoc(doc, laid, ctx){
  const ts = ctx.ts; const out = [];
  const add = (level, code, text, extra) => out.push(Object.assign({level, code, text}, extra || {}));
  const secName = id => { const s = doc.sections.find(x => x.id === id); return s ? (s.fields.title || TYPES[s.type].label) : ''; };
  const slide = doc.format === 'slide';
  laid.pages.forEach((p, pi) => {
    const els = p.els; const boxes = els.map(e => boxOf(e, ts));
    const pageName = (slide ? 'Slide ' : 'Page ') + (pi + 1);
    els.forEach((e, i) => {
      const b = boxes[i];
      /* off the page, outside the margins, into the footer */
      if (CONTENT(e) && !e.bleed && (b.x < -0.5 || b.y < -0.5 || b.x + b.w > p.w + 0.5 || b.y + b.h > p.h + 0.5)) add('error', 'offpage', pageName + ': “' + (e.text || e.alt || e.role).slice(0, 40) + '” runs off the page.', {sec: e.sec, page: pi});
      else if (e.type === 'text' && e.role !== 'footer' && !e.bleed && (b.x < laid.area.margin - 1 || b.x + b.w > p.w - laid.area.margin + 1)) add('warning', 'margin', pageName + ': text sits inside the print margin.', {sec: e.sec, page: pi});
      if (CONTENT(e) && e.role !== 'footer' && e.role !== 'logo' && b.y + b.h > laid.area.bottom + 1 && !e.bleed) add('error', 'footer', pageName + ': ' + (secName(e.sec) || 'content') + ' runs into the footer area.', {sec: e.sec, page: pi});
      if (e.type === 'text' && e.role !== 'decor') {
        if (b.L && (!b.L.fits || b.L.broken)) add('error', 'clip', pageName + ': text in “' + (secName(e.sec) || e.role) + '” is cut off or has a word too long for its box.', {sec: e.sec, field: e.field, page: pi});
        const min = slide ? 13 : (e.role === 'footer' || e.role === 'label' || e.role === 'sources' || e.role === 'meta' || e.role === 'caption') ? 6.5 : 8.5;
        if (b.L && b.L.size < min) add('error', 'tiny', pageName + ': text in “' + (secName(e.sec) || e.role) + '” is too small to read (' + b.L.size.toFixed(1) + ' pt).', {sec: e.sec, page: pi});
        let bg = e.bg || p.bg;
        if (e.over === 'overlay') bg = '#3A3840';
        /* outlined lettering reads by its outline */
        const r = e.outline ? Math.max(contrast(e.color || '#000000', bg), contrast(e.outline.color, bg)) : contrast(e.color || '#000000', bg);
        const large = b.L && b.L.size >= (slide ? 36 : 18);
        if (r < (large ? 3 : 4.5)) add('error', 'contrast', pageName + ': “' + String(e.text).slice(0, 30) + '” has too little contrast with its background (' + r.toFixed(1) + ':1).', {sec: e.sec, page: pi});
      }
      if (e.type === 'rect' && e.role === 'placeholder') add('error', 'placeholder', pageName + ': ' + (e.placeholderText || 'a placeholder') + '.', {sec: e.sec, field: e.field, page: pi});
      if (e.type === 'image' && ctx.imageErrors && ctx.imageErrors.has(typeof e.src === 'string' ? e.src : JSON.stringify(e.src))) add('error', 'asset', pageName + ': an image could not be loaded (' + (e.alt || e.role) + '). Replace it.', {sec: e.sec, field: e.field, page: pi});
      if (e.type === 'image' && e.role === 'photo' && e.permission === 'review' && ctx.external !== false) add('error', 'permission', pageName + ': a website photo in “' + secName(e.sec) + '” hasn’t been approved for marketing use yet. Approve it in the Media Library or replace it.', {sec: e.sec, field: e.field, page: pi});
    });
    /* artistic motifs must never touch text, photos or the logo */
    const solid = els.map((e, i) => CONTENT(e) ? boxes[i] : null).filter(Boolean);
    els.forEach(e => { if (e.type === 'path' && e.role === 'motif' && (e.fill ? shapeHits(e, solid, 1) : strokeHits(e, solid, 1))) add('error', 'decor', pageName + ': a decorative motif touches text or a photo.', {page: pi}); });
    /* the official ABG wordmark opens every material */
    if (pi === 0 && laid.hasLogoAsset && !els.some(e => e.role === 'logo')) add('error', 'brand', pageName + ': the official ABG logo is missing.', {page: 0});
    /* unintended collisions (text over a photo with its overlay, or over its own panel, is intentional) */
    for (let i = 0; i < els.length; i++) {
      const a = els[i]; if (!CONTENT(a)) continue;
      for (let j = i + 1; j < els.length; j++) {
        const c = els[j]; if (!CONTENT(c)) continue;
        if (a.role === 'decor' || c.role === 'decor') continue;
        /* the logo on its own plate over a full-bleed photo is intentional */
        if ((a.role === 'logo' && c.role === 'photo' && c.bleed) || (c.role === 'logo' && a.role === 'photo' && a.bleed)) continue;
        const ov = area(boxes[i], boxes[j]); if (ov < 4) continue;
        const textOnImage = (x, y) => x.type === 'text' && y.type === 'image' && y.role === 'photo' && x.over;
        if (textOnImage(a, c) || textOnImage(c, a)) continue;
        if (a.field && a.field === c.field && a.sec === c.sec) continue;
        add('error', 'overlap', pageName + ': “' + String(a.text || a.alt || a.role).slice(0, 28) + '” overlaps “' + String(c.text || c.alt || c.role).slice(0, 28) + '”.', {sec: a.sec || c.sec, page: pi});
      }
    }
  });
  /* length and use of space */
  if (laid.overflow) add(doc.category === 'one_pager' && !doc.settings.allowMore ? 'error' : 'warning', 'length', doc.category === 'one_pager' ? 'The content needs more than one page, even after the automatic adjustments. Condense it, remove a section, or turn it into a two-page material.' : 'This runs to ' + laid.overflow.pages + ' ' + (slide ? 'slides' : 'pages') + '; the limit is ' + laid.overflow.max + '.', {fix: 'overflow'});
  if (doc.category === 'one_pager' && laid.fill[0] != null && laid.fill[0] < 0.7 && !laid.overflow) add('warning', 'space', 'About ' + Math.round((1 - laid.fill[0]) * 100) + '% of the page is empty. Add a photo or a section, or choose a roomier layout.');
  /* the requested page (slide) count */
  const want = doc.category === 'one_pager' ? 0 : (doc.settings.pages || 0);
  if (want && laid.pages.length !== want && !laid.overflow) add('warning', 'pages', 'This ' + (slide ? 'deck has ' + laid.pages.length + ' slides' : 'document has ' + laid.pages.length + ' pages') + ' but is set to ' + want + '. Add or remove content, or change the length in Design.');
  /* a page that is mostly empty (the last page may end early) */
  if (!slide && doc.category !== 'one_pager') (laid.fill || []).forEach((f, i) => { if (f < 0.38 && (i < laid.fill.length - 1 || f < 0.2)) add('warning', 'space', 'Page ' + (i + 1) + ' is mostly empty. Add a photo or a section, or move content onto it.', {page: i}); });
  /* sources and claims */
  const allowed = ctx.allowed || new Set();
  doc.sections.forEach(sec => {
    const t = TYPES[sec.type]; const name = sec.fields.title || t.label;
    const srcs = (sec.sources || []).map(id => doc.sources[id]).filter(Boolean);
    const userOnly = Object.keys(sec.edited || {}).length && !sec.ai;
    if (t.factual && !srcs.length && !userOnly) add('warning', 'nosource', '“' + name + '” has no source recorded. Check it before approval.', {sec: sec.id});
    srcs.forEach(s => {
      if (s.cls === 'unverified') add('warning', 'unverified', '“' + name + '” uses an unverified claim (' + (s.label || s.id) + ').', {sec: sec.id});
      if (s.conflict) add('warning', 'conflict', '“' + name + '”: ' + s.conflict, {sec: sec.id});
      if (s.cls === 'style') add('warning', 'stylefact', '“' + name + '” cites a design reference as a source of facts. Design references are for style only.', {sec: sec.id});
    });
    const srcNums = new Set(srcs.flatMap(s => numbersIn([s.label, s.excerpt].join(' '))));
    textOf(sec).forEach(([path, text]) => {
      const nums = numbersIn(text).filter(n => !harmless(n));
      nums.forEach(n => {
        if (allowed.has(n) || srcNums.has(n)) return;
        if ((sec.edited || {})[path] || (sec.edited || {})[path.split('.')[0]]) add('warning', 'number', '“' + name + '”: ' + n + ' was typed by staff and isn’t matched to a source. Confirm it before approval.', {sec: sec.id, field: path});
        else add('error', 'number', '“' + name + '”: the figure ' + n + ' isn’t in any source. Remove it or add the source.', {sec: sec.id, field: path});
      });
    });
    if (sec.type === 'stats' && srcs.some(s => s.cls === 'external') && !sec.fields.note && !(sec.fields.items || []).every(i => i.note)) add('warning', 'attribution', '“' + name + '” uses outside research. Add who published it.', {sec: sec.id});
  });
  /* one entry per problem and place */
  const seen = new Set();
  return out.filter(c => { const k = c.code + '|' + c.text; if (seen.has(k)) return false; seen.add(k); return true; });
}
export const blocking = checks => checks.filter(c => c.level === 'error');
