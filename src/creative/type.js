/* Typesetting for the Material Builder: loads the brand fonts once, measures and wraps text, and fits a text box
 * (shrinking within limits). The same measurements drive layout, the PDF, the PNG and the PowerPoint export, so
 * every format breaks lines in the same places. */
/* pdf-lib and fontkit (~1 MB) load only when text is first measured, not with the app */

/* face id → weights available (files in /public/fonts) */
export const FACES = {
  anton: {family: 'Anton', weights: [400], file: w => 'anton-400'},
  lilita: {family: 'Lilita One', weights: [400], file: w => 'lilita-one-400'},
  outfit: {family: 'Outfit', weights: [300, 400, 600], file: w => 'outfit-' + w},
  poppins: {family: 'Poppins', weights: [400, 600, 700], file: w => 'poppins-' + w},
  lato: {family: 'Lato', weights: [400, 700], file: w => 'lato-' + w},
  bitter: {family: 'Bitter', weights: [600, 700], file: w => 'bitter-' + w},
};
const nearest = (list, w) => list.reduce((a, b) => Math.abs(b - w) < Math.abs(a - w) ? b : a, list[0]);
export function faceKey(face, weight){ const f = FACES[face] || FACES.poppins; return f.file(nearest(f.weights, weight || 400)); }

/* loadFont(key) → Promise<Uint8Array>. Default: fetch /fonts/<key>.woff */
const fontCache = new Map();
export const defaultFontLoader = key => {
  if (!fontCache.has(key)) fontCache.set(key, fetch('/fonts/' + key + '.woff').then(r => { if (!r.ok) throw new Error('Font ' + key + ' missing'); return r.arrayBuffer(); }).then(b => new Uint8Array(b)));
  return fontCache.get(key);
};

/* characters the brand fonts may lack are swapped for safe equivalents */
const SAFE = {'‑': '-', ' ': ' ', ' ': ' ', '​': '', '−': '-'};
export const safeText = s => String(s == null ? '' : s).replace(/[‑  ​−]/g, c => SAFE[c]).replace(/[\r\t]/g, ' ');

export async function createTypesetter(loadFont){
  const [{PDFDocument}, {default: fontkit}] = await Promise.all([import('pdf-lib'), import('@pdf-lib/fontkit')]);
  const load = loadFont || defaultFontLoader;
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const embedded = new Map();
  async function font(face, weight){
    const key = faceKey(face, weight);
    if (!embedded.has(key)) embedded.set(key, doc.embedFont(await load(key), {subset: true}));
    return embedded.get(key);
  }
  /* preload everything a composition may use, so measuring is synchronous afterwards */
  const ready = new Map();
  async function preload(list){ for (const [f, w] of list) { const k = faceKey(f, w); if (!ready.has(k)) ready.set(k, await font(f, w)); } }
  const fontSync = (face, weight) => { const k = faceKey(face, weight); const f = ready.get(k); if (!f) throw new Error('Font not loaded: ' + k); return f; };
  const width = (text, face, weight, size, spacing) => { const f = fontSync(face, weight); const t = safeText(text); let w = 0; try { w = f.widthOfTextAtSize(t, size); } catch (e) { w = t.length * size * 0.55; } return w + (spacing || 0) * t.length; };
  /* the font's own vertical metrics (hhea), as fractions of the em: slide apps place lines with these */
  const vmetrics = (face, weight) => { const f = fontSync(face, weight); try { const k = f.embedder.font; const u = k.unitsPerEm || 1000; return {ascent: k.ascent / u, descent: Math.abs(k.descent) / u}; } catch (e) { return {ascent: 0.9, descent: 0.25}; } };
  const ascent = (face, weight, size) => { const f = fontSync(face, weight); try { return f.heightAtSize(size, {descender: false}); } catch (e) { return size * 0.8; } };

  /* runs: [{text, color, highlight, weight, face}] → lines of positioned segments */
  function wrap(runs, el, size){
    const words = [];
    runs.forEach((r, ri) => {
      const t = safeText(el.upper ? String(r.text).toUpperCase() : r.text);
      const parts = t.split(/(\n|\s+)/);
      parts.forEach(p => { if (p === '') return; if (p === '\n') words.push({br: true}); else if (/^\s+$/.test(p)) words.push({space: true, ri}); else words.push({text: p, ri}); });
    });
    const lines = []; let cur = []; let curW = 0;
    const face = ri => (runs[ri].face || el.font), wt = ri => (runs[ri].weight || el.weight || 400);
    const sp = el.letterSpacing || 0;
    const spaceW = ri => width(' ', face(ri), wt(ri), size, sp);
    const push = () => { while (cur.length && cur[cur.length - 1].space) { curW -= cur[cur.length - 1].w; cur.pop(); } lines.push({segs: cur, w: curW}); cur = []; curW = 0; };
    for (const w of words) {
      if (w.br) { push(); continue; }
      if (w.space) { if (cur.length) { const sw = spaceW(w.ri); cur.push({space: true, text: ' ', w: sw, ri: w.ri}); curW += sw; } continue; }
      let ww = width(w.text, face(w.ri), wt(w.ri), size, sp);
      if (curW + ww > el.w + 0.01 && cur.length) push();
      if (ww > el.w + 0.01) {
        /* a single word wider than the box: break it (rare; flagged as overflow by the caller) */
        let chunk = ''; for (const ch of w.text) { const cw = width(chunk + ch, face(w.ri), wt(w.ri), size, sp); if (cw > el.w && chunk) { cur.push({text: chunk, w: width(chunk, face(w.ri), wt(w.ri), size, sp), ri: w.ri, broken: true}); push(); chunk = ch; } else chunk += ch; }
        w.text = chunk; ww = width(chunk, face(w.ri), wt(w.ri), size, sp);
      }
      cur.push({text: w.text, w: ww, ri: w.ri}); curW += ww;
    }
    if (cur.length) push();
    /* merge consecutive segments of the same run (fewer draw calls, cleaner PPTX) */
    lines.forEach(l => { const out = []; l.segs.forEach(s => { const last = out[out.length - 1]; if (last && last.ri === s.ri) { last.text += s.text; last.w += s.w; if (!s.space) delete last.space; } else out.push(Object.assign({}, s)); }); l.segs = out; });
    return lines;
  }
  /* el: {w, h, runs | text, font, weight, size, minSize, lineHeight, maxLines, upper} → {size, lines, height, fits, broken} */
  function layout(el){
    const runs = el.runs && el.runs.length ? el.runs : [{text: el.text || ''}];
    const lh = el.lineHeight || 1.2;
    let size = el.size; const min = Math.min(el.minSize || el.size, el.size);
    let res;
    for (let guard = 0; guard < 80; guard++) {
      const lines = wrap(runs, el, size);
      const height = lines.length ? size * lh * (lines.length - 1) + size * Math.max(1, lh * 0.95) : 0;
      const fits = (el.h == null || height <= el.h + 0.5) && (!el.maxLines || lines.length <= el.maxLines) && !lines.some(l => l.segs.some(s => s.broken));
      res = {size, lines, height, fits, lineHeight: lh, broken: lines.some(l => l.segs.some(s => s.broken))};
      if (fits || size <= min) break;
      size = Math.max(min, Math.round((size - Math.max(0.5, size * 0.04)) * 2) / 2);
    }
    res.runs = runs;
    return res;
  }
  /* the height a block of text needs at a given width (for stacking blocks) */
  const heightOf = el => layout(Object.assign({}, el, {h: null})).height;
  return {doc, font, preload, fontSync, width, ascent, vmetrics, layout, heightOf};
}

/* every face/weight a page list uses */
export function fontsUsed(pages){
  const set = new Map();
  pages.forEach(p => p.els.forEach(e => { if (e.type === 'text') { set.set(faceKey(e.font, e.weight), [e.font, e.weight || 400]); (e.runs || []).forEach(r => { if (r.face || r.weight) set.set(faceKey(r.face || e.font, r.weight || e.weight), [r.face || e.font, r.weight || e.weight || 400]); }); } }));
  return [...set.values()];
}
