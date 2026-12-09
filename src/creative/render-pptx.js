/* Editable PowerPoint export of a composition (also the file sent to Canva's Design Import API).
 *
 * Every element of the layout becomes its own native PowerPoint object, in the same stacking order as the editor:
 * text boxes (real, re-wrappable text with the original runs), shapes (rectangles, rounded and angled bars, ellipses,
 * lines), hand-drawn brush strokes (custom vector geometry with cubic curves), photos (cropped, not flattened, with
 * their alt text), photo tints and frames (separate shapes), QR codes (an image with its link) and the ABG logo.
 * Nothing is exported as a picture of the page. Each object is named for the Selection Pane / Layers panel
 * ("Headline", "Photo 2", "Brush stroke 1"…).
 *
 * The page size is the composition's size in inches. Positions come from the same layout as the PDF (laid: line breaks
 * and final sizes from renderPdf), so text sits in the same places.
 *
 * Known limits, also stated in the export menu:
 *  - Fonts are named, not embedded. Canva has Poppins, Lato, Anton, Bitter and Outfit; PowerPoint needs them installed
 *    (free from Google Fonts) or it substitutes a similar font. Semi-bold weights are exported as bold.
 *  - Outlined display lettering is exported in its solid outline color, because Canva, Google Slides and LibreOffice
 *    don't keep text outlines from PowerPoint and the fill alone wouldn't be readable.
 *  - Chart bars are separate editable shapes next to editable numbers, not a data-linked chart.
 */
import qrcode from 'qrcode-generator';
import { FACES } from './type.js';

const b64 = bytes => { let s = ''; const c = 0x8000; for (let i = 0; i < bytes.length; i += c) s += String.fromCharCode.apply(null, bytes.subarray(i, i + c)); return btoa(s); };
const col = h => { let s = String(h || '#000000').replace('#', '').toUpperCase(); if (s.length === 3) s = s.split('').map(c => c + c).join(''); return s.slice(0, 6); };
const transp = op => op != null && op < 1 ? Math.round((1 - op) * 100) : 0;
export const PPTX_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

/* readable layer names */
const ROLE_NAME = {heading: 'Heading', body: 'Text', caption: 'Caption', label: 'Label', quote: 'Quote', stat: 'Statistic', statlabel: 'Statistic label', meta: 'Note', sources: 'Sources',
  footer: 'Footer', action: 'Call to action', band: 'Color band', panel: 'Panel', decor: 'Accent', chart: 'Chart bar', photo: 'Photo', logo: 'ABG logo', overlay: 'Overlay', placeholder: 'Placeholder'};
const FIELD_NAME = {title: 'Title', headline: 'Headline', kicker: 'Kicker', intro: 'Introduction', body: 'Body text', quote: 'Quote', cta: 'Call to action', subtitle: 'Subtitle', note: 'Source note'};
const snippet = t => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > 32 ? s.slice(0, 30) + '…' : s; };
export function layerName(e, counts){
  const bump = k => { counts[k] = (counts[k] || 0) + 1; return counts[k]; };
  if (e.type === 'path') return e.fill ? 'Organic shape ' + bump('shape') : 'Brush stroke ' + bump('path');
  if (e.type === 'qr') return 'QR code';
  if (e.type === 'image') return e.role === 'logo' ? 'ABG logo' : 'Photo ' + bump('image');
  if (e.type === 'text') {
    const f = String(e.field || '').split('.').pop();
    const base = FIELD_NAME[f] || ROLE_NAME[e.role] || 'Text';
    const words = snippet(e.text || (e.runs || []).map(r => r.text).join(''));
    return words ? base + ': ' + words : base;
  }
  if (e.type === 'line') return e.role === 'decor' ? 'Rule' : 'Line';
  return (ROLE_NAME[e.role] || (e.type === 'ellipse' ? 'Circle' : 'Shape')) + ' ' + bump('shape:' + (e.role || e.type));
}

/* extra box width: enough that a slightly wider substitute font doesn't add a line break, but never enough to pull the
   first word of the next line up, so lines break where the design breaks them (the text itself has no hard breaks) */
export function wrapPad(l, w){
  const z = l.size || 10; const lines = l.lines || [];
  if (!lines.length) return z * 0.3;
  /* slide apps kern, so they measure the same words up to ~1.5% narrower: the box must stay narrower than any line
     plus the piece that would come up, and at least as wide as the widest line as the PDF measured it */
  let hi = z * 0.3;
  for (let i = 0; i + 1 < lines.length; i++) { const nb = l.nb && l.nb[i] != null ? l.nb[i] : z * 0.6; hi = Math.min(hi, (lines[i].w + nb) * 0.985 - w); }
  const lo = Math.max(...lines.map(x => x.w)) - w + 0.3;
  return Math.max(lo, hi);
}
export async function renderPptx(pages, laid, loadImage, meta){
  const PptxGenJS = (await import('pptxgenjs')).default;
  const pptx = new PptxGenJS();
  const W = pages[0].w / 72, H = pages[0].h / 72;
  pptx.defineLayout({name: 'ABG', width: W, height: H}); pptx.layout = 'ABG';
  pptx.author = 'Arts Bridging the Gap'; pptx.company = 'Arts Bridging the Gap'; pptx.title = (meta && meta.title) || 'ABG material';
  if (meta && meta.subject) pptx.subject = meta.subject;
  const imgs = new Map();
  const dataUrl = async src => { const k = typeof src === 'string' ? src : JSON.stringify(src); if (!imgs.has(k)) { const r = await loadImage(src); imgs.set(k, 'data:image/' + (r.type === 'png' ? 'png' : 'jpeg') + ';base64,' + b64(r.bytes)); } return imgs.get(k); };
  const inch = v => v / 72;
  const report = {objects: 0, text: 0, images: 0, shapes: 0, paths: 0, skipped: []};
  for (let pi = 0; pi < pages.length; pi++) {
    const p = pages[pi]; const L = new Map((laid[pi] || []).map(x => [x.id, x]));
    const s = pptx.addSlide();
    /* the paper color is the slide background (Format Background in PowerPoint, the page color in Canva) */
    s.background = {color: col(p.bg || '#FFFFFF')};
    const counts = {};
    for (const e of p.els) {
      const objectName = layerName(e, counts);
      try {
        if (e.type === 'path') {
          /* hand-drawn squiggles stay editable vector shapes (custom geometry with cubic curves) */
          const bx = e.x, by = e.y, pts = e.pts; const pt = (x, y) => ({x: inch(x - bx), y: inch(y - by)});
          const points = [pt(pts[0], pts[1])];
          for (let i = 2; i + 5 < pts.length; i += 6) points.push(Object.assign(pt(pts[i + 4], pts[i + 5]), {curve: {type: 'cubic', x1: inch(pts[i] - bx), y1: inch(pts[i + 1] - by), x2: inch(pts[i + 2] - bx), y2: inch(pts[i + 3] - by)}}));
          if (e.fill) { points.push({close: true}); s.addShape(pptx.ShapeType.custGeom, {objectName, x: inch(bx), y: inch(by), w: Math.max(0.01, inch(e.w)), h: Math.max(0.01, inch(e.h)), points, line: {type: 'none'}, fill: {color: col(e.fill), transparency: transp(e.opacity)}}); }
          else s.addShape(pptx.ShapeType.custGeom, {objectName, x: inch(bx), y: inch(by), w: Math.max(0.01, inch(e.w)), h: Math.max(0.01, inch(e.h)), points, line: {color: col(e.stroke), width: Math.max(0.5, e.width), transparency: transp(e.opacity)}, fill: {type: 'none'}});
          report.paths++;
        } else if (e.type === 'rect' && e.slant) {
          /* ABG's angled bar, same outline as the PDF: square left end, rising top edge, slanted right end */
          const cut = Math.min(e.h * 0.9, e.w * 0.03 + e.h * 0.4);
          const points = [{x: 0, y: inch(e.h * 0.24)}, {x: inch(e.w), y: 0}, {x: inch(e.w - cut), y: inch(e.h)}, {x: 0, y: inch(e.h)}, {close: true}];
          s.addShape(pptx.ShapeType.custGeom, {objectName, x: inch(e.x), y: inch(e.y), w: inch(e.w), h: inch(e.h), points, fill: {color: col(e.fill), transparency: transp(e.opacity)}, line: {type: 'none'}});
          report.shapes++;
        } else if (e.type === 'rect') {
          s.addShape(e.radius ? pptx.ShapeType.roundRect : pptx.ShapeType.rect, {objectName, x: inch(e.x), y: inch(e.y), w: inch(e.w), h: inch(e.h), rectRadius: e.radius ? Math.min(0.5, e.radius / Math.min(e.w, e.h)) : undefined,
            fill: e.fill ? {color: col(e.fill), transparency: transp(e.opacity)} : {type: 'none'}, line: e.stroke ? {color: col(e.stroke), width: e.strokeWidth || 1} : {type: 'none'}});
          report.shapes++;
        } else if (e.type === 'ellipse') {
          s.addShape(pptx.ShapeType.ellipse, {objectName, x: inch(e.x), y: inch(e.y), w: inch(e.w), h: inch(e.h), fill: e.fill ? {color: col(e.fill), transparency: transp(e.opacity)} : {type: 'none'}, line: e.stroke ? {color: col(e.stroke), width: e.strokeWidth || 1} : {type: 'none'}});
          report.shapes++;
        } else if (e.type === 'line') {
          /* a line's box is its bounding box; flips keep the direction of diagonal lines */
          s.addShape(pptx.ShapeType.line, {objectName, x: inch(Math.min(e.x1, e.x2)), y: inch(Math.min(e.y1, e.y2)), w: inch(Math.abs(e.x2 - e.x1)) || 0.001, h: inch(Math.abs(e.y2 - e.y1)) || 0.001,
            flipH: (e.x2 < e.x1) !== (e.y2 < e.y1) && e.x1 !== e.x2 && e.y1 !== e.y2, line: {color: col(e.color), width: e.width || 1, transparency: transp(e.opacity)}});
          report.shapes++;
        } else if (e.type === 'image') {
          const data = await dataUrl(e.src);
          const round = e.shape === 'circle' || e.shape === 'oval';
          /* the exact crop the PDF used (cover with the photo's focus point), as an editable crop: PowerPoint's Crop tool and
             Canva's crop can move or widen it, because the whole photo is kept */
          const pl = (L.get(e.id) || {}).placed;
          const alt = e.alt || (e.role === 'logo' ? 'Arts Bridging the Gap logo' : '');
          if (pl && e.fit !== 'contain' && pl.w > 0 && pl.h > 0) s.addImage({objectName, data, x: inch(e.x), y: inch(e.y), w: inch(pl.w), h: inch(pl.h), sizing: {type: 'crop', x: inch(Math.max(0, e.x - pl.x)), y: inch(Math.max(0, e.y - pl.y)), w: inch(e.w), h: inch(e.h)}, rounding: round, transparency: transp(e.opacity) || undefined, altText: alt});
          else if (pl && pl.w > 0 && pl.h > 0) s.addImage({objectName, data, x: inch(pl.x), y: inch(pl.y), w: inch(pl.w), h: inch(pl.h), rounding: round, transparency: transp(e.opacity) || undefined, altText: alt});
          else s.addImage({objectName, data, x: inch(e.x), y: inch(e.y), w: inch(e.w), h: inch(e.h), sizing: {type: e.fit === 'contain' ? 'contain' : 'cover', w: inch(e.w), h: inch(e.h)}, rounding: round, transparency: transp(e.opacity) || undefined, altText: alt});
          report.images++;
          /* the color tint over a photo and its frame are separate shapes, so either can be recolored or deleted */
          if (e.tint) { s.addShape(round ? pptx.ShapeType.ellipse : pptx.ShapeType.rect, {objectName: objectName + ' tint', x: inch(e.x), y: inch(e.y), w: inch(e.w), h: inch(e.h), fill: {color: col(e.tint), transparency: Math.round((1 - (e.tintOpacity || 0.3)) * 100)}, line: {type: 'none'}}); report.shapes++; }
          if (e.frame && e.frame.width) { const fw = e.frame.width; s.addShape(round ? pptx.ShapeType.ellipse : pptx.ShapeType.roundRect, {objectName: objectName + ' frame', x: inch(e.x - fw / 2), y: inch(e.y - fw / 2), w: inch(e.w + fw), h: inch(e.h + fw), rectRadius: 0.12, fill: {type: 'none'}, line: {color: col(e.frame.color), width: fw}}); report.shapes++; }
        } else if (e.type === 'qr') {
          const q = qrcode(0, 'M'); q.addData(e.url); q.make();
          s.addImage({objectName, data: q.createDataURL(8, 16), x: inch(e.x), y: inch(e.y), w: inch(e.size), h: inch(e.size), hyperlink: {url: e.url}, altText: 'QR code: ' + e.url});
          report.images++;
        } else if (e.type === 'text') {
          const l = L.get(e.id); if (!l || !l.lines) { report.skipped.push(objectName); continue; }
          /* the original runs (not the wrapped lines), so PowerPoint and Canva re-wrap cleanly if a substitute font is wider */
          const src = (e.runs && e.runs.length ? e.runs : [{text: e.text || ''}]);
          const size = Math.max(4, Math.round(l.size * 10) / 10);
          const runsOut = [];
          src.forEach(run => {
            const face = FACES[run.face || e.font] || FACES.poppins;
            const t = e.upper ? String(run.text).toUpperCase() : String(run.text);
            t.split('\n').forEach((part, k, arr) => {
              if (part || k < arr.length - 1) runsOut.push({text: part, options: {fontFace: face.family, fontSize: size, color: col(e.outline ? e.outline.color : (run.color || e.color)), bold: (run.weight || e.weight || 400) >= 600,
                highlight: run.mark ? col(run.mark) : undefined, charSpacing: e.letterSpacing ? Math.round(e.letterSpacing * 10) / 10 : undefined, transparency: transp(e.opacity) || undefined, breakLine: k < arr.length - 1}});
            });
          });
          if (!runsOut.length) continue;
          /* exact line spacing in points (the same in PowerPoint, Canva and LibreOffice, whatever the font's own line gap).
             Slide apps put the first baseline at about spacing × ascent / (ascent + descent); the PDF puts it at the ascent,
             so the box moves down by the difference and the words land where the editor shows them. */
          const S = size * (l.lineHeight || 1.2);
          const shift = l.asc != null && l.vm ? Math.max(-S, Math.min(S, l.asc - (S - size * l.vm.descent))) : 0;
          const h = Math.max(l.height + l.size * 0.25, Math.max(e.h || l.height, l.height) + l.size * 0.4 - Math.max(0, shift));
          /* a little extra width so a slightly wider substitute font doesn't re-wrap; centered text grows on both sides */
          const pad = wrapPad(l, e.w), al = e.align || 'left';
          const bx = al === 'center' ? e.x - pad / 2 : al === 'right' ? e.x - pad : e.x;
          s.addText(runsOut, {objectName, x: inch(bx), y: inch((l.y0 != null ? l.y0 : e.y) + shift), w: inch(e.w + pad), h: inch(h), margin: 0, valign: 'top', align: e.align || 'left', lineSpacing: Math.round(size * (l.lineHeight || 1.2) * 10) / 10, fit: 'shrink', wrap: true, paraSpaceBefore: 0, paraSpaceAfter: 0});
          report.text++;
        } else { report.skipped.push(objectName); continue; }
        report.objects++;
      } catch (err) { /* one element failing never loses the slide; it is reported */ report.skipped.push(objectName); }
    }
  }
  const out = await pptx.write({outputType: 'uint8array'});
  const bytes = out instanceof Uint8Array ? out : new Uint8Array(out);
  if (meta && meta.report) meta.report(report);
  return bytes;
}
