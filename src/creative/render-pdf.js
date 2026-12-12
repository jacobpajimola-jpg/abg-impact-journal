/* Draws composed pages into a PDF with pdf-lib. Every element is placed in points from the top-left corner of the page.
 * Element types: rect, ellipse, line, image, text, qr, path. Text is laid out by the typesetter (type.js), and the result
 * of each layout is returned so the checks and the PowerPoint export use exactly the same line breaks.
 *
 * Editable, not flattened: text is real text in embedded fonts (selectable, searchable, editable in Acrobat), shapes and
 * brush strokes are vector paths, and every photo is its own image at its original resolution. Each embedded font also
 * carries the full Latin character set (not only the letters on the page), so text can be retyped in Acrobat's Edit PDF
 * with the same font. The stroke pass of outlined lettering is marked as an artifact, so the words are not read twice. */
import { rgb, pushGraphicsState, popGraphicsState, moveTo, lineTo, appendBezierCurve, closePath, clip, endPath, setTextRenderingMode, TextRenderingMode, setLineWidth, setLineJoin, LineJoinStyle, setStrokingColor, LineCapStyle, setCharacterSpacing, beginMarkedContent, endMarkedContent } from 'pdf-lib';
import { pathD } from '../studio/art.js';
import qrcode from 'qrcode-generator';
import { safeText } from './type.js';

export const hex = h => { const s = String(h || '#000000').replace('#', ''); const n = parseInt(s.length === 3 ? s.split('').map(c => c + c).join('') : s.slice(0, 6), 16); return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const K = 0.5522847498;
/* path operators in PDF coordinates (origin bottom-left) */
function roundRectOps(x, y, w, h, r){
  r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
  if (!r) return [moveTo(x, y), lineTo(x + w, y), lineTo(x + w, y + h), lineTo(x, y + h), closePath()];
  const c = r * K;
  return [moveTo(x + r, y), lineTo(x + w - r, y), appendBezierCurve(x + w - r + c, y, x + w, y + r - c, x + w, y + r), lineTo(x + w, y + h - r),
    appendBezierCurve(x + w, y + h - r + c, x + w - r + c, y + h, x + w - r, y + h), lineTo(x + r, y + h), appendBezierCurve(x + r - c, y + h, x, y + h - r + c, x, y + h - r),
    lineTo(x, y + r), appendBezierCurve(x, y + r - c, x + r - c, y, x + r, y), closePath()];
}
function ellipseOps(x, y, w, h){
  const rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry, ox = rx * K, oy = ry * K;
  return [moveTo(cx + rx, cy), appendBezierCurve(cx + rx, cy + oy, cx + ox, cy + ry, cx, cy + ry), appendBezierCurve(cx - ox, cy + ry, cx - rx, cy + oy, cx - rx, cy),
    appendBezierCurve(cx - rx, cy - oy, cx - ox, cy - ry, cx, cy - ry), appendBezierCurve(cx + ox, cy - ry, cx + rx, cy - oy, cx + rx, cy), closePath()];
}
/* SVG path (y down, relative to the element's top-left) for pdf-lib drawSvgPath */
export function roundRectPath(w, h, r){
  r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
  if (!r) return `M0,0 H${w} V${h} H0 Z`;
  return `M${r},0 H${w - r} A${r},${r} 0 0 1 ${w},${r} V${h - r} A${r},${r} 0 0 1 ${w - r},${h} H${r} A${r},${r} 0 0 1 0,${h - r} V${r} A${r},${r} 0 0 1 ${r},0 Z`;
}
export const ellipsePath = (w, h) => `M0,${h / 2} A${w / 2},${h / 2} 0 1 0 ${w},${h / 2} A${w / 2},${h / 2} 0 1 0 0,${h / 2} Z`;
const shapeRadius = e => e.shape === 'circle' || e.shape === 'oval' ? null : (e.shape === 'round' ? (e.radius != null ? e.radius : Math.min(e.w, e.h) * 0.12) : (e.radius || 0));

/* image cover/contain placement inside a box */
export { placeImage } from './place.js';
import { placeImage } from './place.js';

/* render pages → {bytes, laid: [[{id, ...layout}]]}. ts: typesetter; loadImage(src) → {bytes, type, w, h} */
/* characters kept in every embedded font so text stays editable with the same font: basic Latin, Latin-1, typographic punctuation */
let EDIT_CHARS = '';
for (let c = 0x20; c < 0x7f; c++) EDIT_CHARS += String.fromCharCode(c);
for (let c = 0xa1; c <= 0xff; c++) EDIT_CHARS += String.fromCharCode(c);
EDIT_CHARS += '\u2018\u2019\u201c\u201d\u2013\u2014\u2026\u2022\u20ac\u2122';
export { EDIT_CHARS };
/* for each line break: the width of a space plus the first piece of the next line that a slide app could pull up
   (up to the first space or hyphen, since PowerPoint and Canva also break after hyphens) */
function nextBreaks(ts, e, L){
  const out = [];
  for (let i = 1; i < L.lines.length; i++) {
    const seg = L.lines[i].segs.find(x => !x.space) || L.lines[i].segs[0]; if (!seg) { out.push(0); continue; }
    const run = L.runs[seg.ri] || {}; const face = run.face || e.font, wt = run.weight || e.weight;
    const chunk = (String(seg.text).replace(/^\s+/, '').match(/^[^\s\-\u2013\u2014]*[\-\u2013\u2014]?/) || [''])[0];
    try { out.push(ts.width(' ', face, wt, L.size, e.letterSpacing) + ts.width(chunk, face, wt, L.size, e.letterSpacing)); } catch (err) { out.push(0); }
  }
  return out;
}
export async function renderPdf(pages, ts, loadImage, meta){
  const doc = ts.doc;
  if (meta) { try { doc.setTitle(meta.title || 'Arts Bridging the Gap', {showInWindowTitleBar: true}); doc.setAuthor('Arts Bridging the Gap'); doc.setCreator('ABG Impact Hub Material Builder'); doc.setProducer('ABG Impact Hub'); doc.setSubject(meta.subject || ''); doc.setKeywords(['Arts Bridging the Gap'].concat(meta.subject ? [meta.subject] : [])); doc.setLanguage('en-US'); } catch (e) {} }
  const fontsDrawn = new Set();
  const imgCache = new Map();
  async function img(src){
    const key = typeof src === 'string' ? src : JSON.stringify(src);
    if (!imgCache.has(key)) imgCache.set(key, (async () => { const r = await loadImage(src); const im = r.type === 'png' ? await doc.embedPng(r.bytes) : await doc.embedJpg(r.bytes); return {im, w: r.w || im.width, h: r.h || im.height}; })());
    return imgCache.get(key);
  }
  const laid = [];
  for (const p of pages) {
    const page = doc.addPage([p.w, p.h]);
    const H = p.h; const out = [];
    if (p.bg) page.drawRectangle({x: 0, y: 0, width: p.w, height: p.h, color: hex(p.bg)});
    for (const e of p.els) {
      try {
        if (e.type === 'path') {
          /* hand-drawn squiggle: a stroked Bézier path with round ends */
          if (e.fill) page.drawSvgPath(pathD(e.pts) + ' Z', {x: 0, y: H, color: hex(e.fill), opacity: e.opacity});
          else page.drawSvgPath(pathD(e.pts), {x: 0, y: H, borderColor: hex(e.stroke), borderWidth: e.width || 1, borderLineCap: LineCapStyle.Round, borderOpacity: e.opacity});
          out.push({id: e.id, type: 'path'});
        } else if (e.type === 'rect' && e.slant) {
          /* ABG's angled bar: square left end, rising top edge, slanted right end */
          page.drawSvgPath('M0,' + (e.h * 0.24) + ' L' + e.w + ',0 L' + (e.w - Math.min(e.h * 0.9, e.w * 0.03 + e.h * 0.4)) + ',' + e.h + ' L0,' + e.h + ' Z', {x: e.x, y: H - e.y, color: hex(e.fill), opacity: e.opacity});
        } else if (e.type === 'rect') {
          const r = e.radius || 0;
          if (r) page.drawSvgPath(roundRectPath(e.w, e.h, r), {x: e.x, y: H - e.y, color: e.fill ? hex(e.fill) : undefined, opacity: e.opacity, borderColor: e.stroke ? hex(e.stroke) : undefined, borderWidth: e.stroke ? (e.strokeWidth || 1) : 0, borderOpacity: e.opacity});
          else page.drawRectangle({x: e.x, y: H - e.y - e.h, width: e.w, height: e.h, color: e.fill ? hex(e.fill) : undefined, opacity: e.opacity, borderColor: e.stroke ? hex(e.stroke) : undefined, borderWidth: e.stroke ? (e.strokeWidth || 1) : 0});
        } else if (e.type === 'ellipse') {
          page.drawEllipse({x: e.x + e.w / 2, y: H - e.y - e.h / 2, xScale: e.w / 2, yScale: e.h / 2, color: e.fill ? hex(e.fill) : undefined, opacity: e.opacity, borderColor: e.stroke ? hex(e.stroke) : undefined, borderWidth: e.stroke ? (e.strokeWidth || 1) : 0, borderOpacity: e.opacity});
        } else if (e.type === 'line') {
          page.drawLine({start: {x: e.x1, y: H - e.y1}, end: {x: e.x2, y: H - e.y2}, thickness: e.width || 1, color: hex(e.color), opacity: e.opacity});
        } else if (e.type === 'image') {
          const {im, w: iw, h: ih} = await img(e.src);
          const pl = placeImage(e, iw, ih);
          const r = shapeRadius(e);
          const by = H - e.y - e.h;
          page.pushOperators(pushGraphicsState(), ...(r == null ? ellipseOps(e.x, by, e.w, e.h) : roundRectOps(e.x, by, e.w, e.h, r)), clip(), endPath());
          page.drawImage(im, {x: pl.x, y: H - pl.y - pl.h, width: pl.w, height: pl.h, opacity: e.opacity});
          page.pushOperators(popGraphicsState());
          if (e.tint) page.drawSvgPath(r == null ? ellipsePath(e.w, e.h) : roundRectPath(e.w, e.h, r), {x: e.x, y: H - e.y, color: hex(e.tint), opacity: e.tintOpacity || 0.3, borderWidth: 0});
          if (e.frame && e.frame.width) { const fw = e.frame.width; const path = r == null ? ellipsePath(e.w + fw, e.h + fw) : roundRectPath(e.w + fw, e.h + fw, r + fw / 2); page.drawSvgPath(path, {x: e.x - fw / 2, y: H - e.y + fw / 2, borderColor: hex(e.frame.color), borderWidth: fw}); }
          out.push({id: e.id, type: 'image', placed: pl});
        } else if (e.type === 'qr') {
          const q = qrcode(0, 'M'); q.addData(e.url); q.make();
          const n = q.getModuleCount(); const quiet = 2; const cell = e.size / (n + quiet * 2);
          page.drawRectangle({x: e.x, y: H - e.y - e.size, width: e.size, height: e.size, color: hex(e.bg || '#FFFFFF')});
          for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) page.drawRectangle({x: e.x + (c + quiet) * cell, y: H - e.y - (r + quiet + 1) * cell, width: cell + 0.05, height: cell + 0.05, color: hex(e.fg || '#000000')});
          out.push({id: e.id, type: 'qr', modules: n});
        } else if (e.type === 'text') {
          const L = ts.layout(e);
          const lh = L.size * L.lineHeight;
          let y0 = e.y; const va = e.valign || 'top';
          if (e.h != null && va !== 'top') y0 = e.y + (va === 'middle' ? (e.h - L.height) / 2 : e.h - L.height);
          const asc = ts.ascent(e.font, e.weight, L.size);
          L.lines.forEach((ln, i) => {
            let x = e.x; const al = e.align || 'left';
            if (al === 'center') x = e.x + (e.w - ln.w) / 2; else if (al === 'right') x = e.x + e.w - ln.w;
            const base = y0 + asc + i * lh;
            ln.segs.forEach(s => {
              const run = L.runs[s.ri] || {};
              const f = ts.fontSync(run.face || e.font, run.weight || e.weight);
              if (run.mark && !s.space) page.drawRectangle({x: x - L.size * 0.08, y: H - base - L.size * 0.24, width: s.w + L.size * 0.16, height: L.size * 1.08, color: hex(run.mark)});
              fontsDrawn.add(f);
              /* letter spacing (tracked labels) as PDF character spacing, so the letters sit where the editor shows them */
              const sp = e.letterSpacing || 0;
              /* outlined lettering: the outline is drawn first at double width, then the fill on top (the outline sits outside the letters).
                 The outline pass is an artifact, so copying, searching and screen readers see the words once. */
              if (e.outline && !s.space) { page.pushOperators(beginMarkedContent('Artifact'), pushGraphicsState(), setTextRenderingMode(TextRenderingMode.Outline), setLineWidth(e.outline.width * 2), setLineJoin(LineJoinStyle.Round), setStrokingColor(hex(e.outline.color)), ...(sp ? [setCharacterSpacing(sp)] : [])); page.drawText(safeText(s.text), {x, y: H - base, size: L.size, font: f, color: hex(e.outline.color)}); page.pushOperators(popGraphicsState(), endMarkedContent()); }
              if (!s.space) {
                if (sp) page.pushOperators(pushGraphicsState(), setCharacterSpacing(sp));
                page.drawText(safeText(s.text), {x, y: H - base, size: L.size, font: f, color: hex(run.color || e.color || '#000000'), opacity: e.opacity});
                if (sp) page.pushOperators(popGraphicsState());
              }
              x += s.w;
            });
          });
          out.push({id: e.id, type: 'text', size: L.size, lines: L.lines.map(l => ({w: l.w, segs: l.segs.map(s => ({text: s.text, ri: s.ri, w: s.w, space: !!s.space}))})), height: L.height, fits: L.fits, broken: L.broken, y0, asc, lineHeight: L.lineHeight, vm: ts.vmetrics ? ts.vmetrics(e.font, e.weight) : null, nb: nextBreaks(ts, e, L)});
        }
      } catch (err) { out.push({id: e.id, type: e.type, error: String(err && err.message || err)}); }
    }
    laid.push(out);
  }
  /* keep the whole Latin character set of every font used, so retyped text keeps its font in Acrobat */
  fontsDrawn.forEach(f => { try { const have = new Set(f.getCharacterSet()); const chars = Array.from(EDIT_CHARS).filter(c => have.has(c.codePointAt(0))).join(''); if (chars) f.encodeText(chars); } catch (e) {} });
  const bytes = await doc.save();
  return {bytes, laid};
}
