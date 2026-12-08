/* Editable PowerPoint export of a composition. Outlined display lettering is exported in its solid outline color,
 * because several slide apps (Google Slides, LibreOffice) don't draw text outlines and the fill alone wouldn't be readable.
 * Hand-drawn motifs stay editable vector shapes.
 * Export of a composition, from the same layout as the PDF (laid: line breaks and final sizes
 * from renderPdf), so text breaks in the same places. Text stays editable; fonts are named, not embedded, so a
 * computer without Anton, Poppins, Lato, Outfit, Lilita One or Bitter shows a substitute. */
import qrcode from 'qrcode-generator';
import { FACES } from './type.js';

const b64 = bytes => { let s = ''; const c = 0x8000; for (let i = 0; i < bytes.length; i += c) s += String.fromCharCode.apply(null, bytes.subarray(i, i + c)); return btoa(s); };
const col = h => String(h || '#000000').replace('#', '').toUpperCase().slice(0, 6);

export async function renderPptx(pages, laid, loadImage, meta){
  const PptxGenJS = (await import('pptxgenjs')).default;
  const pptx = new PptxGenJS();
  const W = pages[0].w / 72, H = pages[0].h / 72;
  pptx.defineLayout({name: 'ABG', width: W, height: H}); pptx.layout = 'ABG';
  pptx.author = 'Arts Bridging the Gap'; pptx.company = 'Arts Bridging the Gap'; pptx.title = (meta && meta.title) || 'ABG material';
  const imgs = new Map();
  const dataUrl = async src => { const k = typeof src === 'string' ? src : JSON.stringify(src); if (!imgs.has(k)) { const r = await loadImage(src); imgs.set(k, 'data:image/' + (r.type === 'png' ? 'png' : 'jpeg') + ';base64,' + b64(r.bytes)); } return imgs.get(k); };
  const inch = v => v / 72;
  for (let pi = 0; pi < pages.length; pi++) {
    const p = pages[pi]; const L = new Map((laid[pi] || []).map(x => [x.id, x]));
    const s = pptx.addSlide(); s.background = {color: col(p.bg || '#FFFFFF')};
    for (const e of p.els) {
      try {
        /* hand-drawn squiggles stay editable vector shapes (custom geometry with cubic curves) */
        if (e.type === 'path') {
          const bx = e.x, by = e.y, pts = e.pts; const pt = (x, y) => ({x: inch(x - bx), y: inch(y - by)});
          const points = [pt(pts[0], pts[1])];
          for (let i = 2; i + 5 < pts.length; i += 6) points.push(Object.assign(pt(pts[i + 4], pts[i + 5]), {curve: {type: 'cubic', x1: inch(pts[i] - bx), y1: inch(pts[i + 1] - by), x2: inch(pts[i + 2] - bx), y2: inch(pts[i + 3] - by)}}));
          s.addShape(pptx.ShapeType.custGeom, {x: inch(bx), y: inch(by), w: Math.max(0.01, inch(e.w)), h: Math.max(0.01, inch(e.h)), points, line: {color: col(e.stroke), width: Math.max(0.5, e.width)}, fill: {type: 'none'}});
          continue;
        }
        if (e.type === 'rect') s.addShape(e.radius ? pptx.ShapeType.roundRect : pptx.ShapeType.rect, {x: inch(e.x), y: inch(e.y), w: inch(e.w), h: inch(e.h), rectRadius: e.radius ? Math.min(0.5, e.radius / Math.min(e.w, e.h)) : undefined, fill: e.fill ? {color: col(e.fill), transparency: e.opacity != null ? Math.round((1 - e.opacity) * 100) : 0} : {type: 'none'}, line: e.stroke ? {color: col(e.stroke), width: (e.strokeWidth || 1)} : {type: 'none'}});
        else if (e.type === 'ellipse') s.addShape(pptx.ShapeType.ellipse, {x: inch(e.x), y: inch(e.y), w: inch(e.w), h: inch(e.h), fill: e.fill ? {color: col(e.fill), transparency: e.opacity != null ? Math.round((1 - e.opacity) * 100) : 0} : {type: 'none'}, line: e.stroke ? {color: col(e.stroke), width: e.strokeWidth || 1} : {type: 'none'}});
        else if (e.type === 'line') s.addShape(pptx.ShapeType.line, {x: inch(Math.min(e.x1, e.x2)), y: inch(Math.min(e.y1, e.y2)), w: inch(Math.abs(e.x2 - e.x1)) || 0.001, h: inch(Math.abs(e.y2 - e.y1)) || 0.001, line: {color: col(e.color), width: e.width || 1}});
        else if (e.type === 'image') {
          const data = await dataUrl(e.src);
          if (e.frame && e.frame.width) { const fw = e.frame.width; s.addShape(e.shape === 'circle' || e.shape === 'oval' ? pptx.ShapeType.ellipse : pptx.ShapeType.roundRect, {x: inch(e.x - fw / 2), y: inch(e.y - fw / 2), w: inch(e.w + fw), h: inch(e.h + fw), rectRadius: 0.12, fill: {type: 'none'}, line: {color: col(e.frame.color), width: fw}}); }
          s.addImage({data, x: inch(e.x), y: inch(e.y), w: inch(e.w), h: inch(e.h), sizing: {type: e.fit === 'contain' ? 'contain' : 'cover', w: inch(e.w), h: inch(e.h)}, rounding: e.shape === 'circle', transparency: e.opacity != null && e.opacity < 1 ? Math.round((1 - e.opacity) * 100) : undefined, altText: e.alt || ''});
        } else if (e.type === 'qr') {
          const q = qrcode(0, 'M'); q.addData(e.url); q.make();
          s.addImage({data: q.createDataURL(8, 16), x: inch(e.x), y: inch(e.y), w: inch(e.size), h: inch(e.size), hyperlink: {url: e.url}});
        } else if (e.type === 'text') {
          const l = L.get(e.id); if (!l || !l.lines) continue;
          /* the original runs (not the wrapped lines), so PowerPoint re-wraps cleanly if a substitute font is wider */
          const src = (e.runs && e.runs.length ? e.runs : [{text: e.text || ''}]);
          const runsOut = [];
          src.forEach(run => { const face = FACES[run.face || e.font] || FACES.poppins; const t = e.upper ? String(run.text).toUpperCase() : String(run.text); t.split('\n').forEach((part, k, arr) => { if (part || k < arr.length - 1) runsOut.push({text: part, options: {fontFace: face.family, fontSize: Math.max(4, Math.round(l.size * 10) / 10), color: col(e.outline ? e.outline.color : (run.color || e.color)), bold: (run.weight || e.weight || 400) >= 600, highlight: run.mark ? col(run.mark) : undefined, breakLine: k < arr.length - 1}}); }); });
          if (!runsOut.length) continue;
          const h = Math.max(e.h || l.height, l.height) + l.size * 0.4;
          s.addText(runsOut, {x: inch(e.x), y: inch(l.y0 != null ? l.y0 : e.y), w: inch(e.w + l.size * 0.3), h: inch(h), margin: 0, valign: 'top', align: e.align || 'left', lineSpacingMultiple: l.lineHeight || 1.2, fit: 'shrink', wrap: true, paraSpaceBefore: 0, paraSpaceAfter: 0});
        }
      } catch (err) { /* one element failing never loses the slide */ }
    }
  }
  const out = await pptx.write({outputType: 'uint8array'});
  return out instanceof Uint8Array ? out : new Uint8Array(out);
}
