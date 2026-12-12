/* Material Builder pipeline in the browser: brief → sources → words → composition → PDF / PNG / PowerPoint → checks. */
import { createTypesetter } from './type.js';
import { compose, ALL_FACES, FORMATS } from './compose.js';
import { renderPdf } from './render-pdf.js';
import { checkMaterial, verifyQrCodes } from './qc.js';
import { allowedNumbers, buildContent, kindById } from './brief.js';
import { pdfDoc } from '../materials/engine.js';

const sniff = b => (b[0] === 0x89 && b[1] === 0x50 ? 'png' : b[0] === 0xFF && b[1] === 0xD8 ? 'jpg' : b[0] === 0x52 && b[1] === 0x49 ? 'webp' : 'other');
async function toPng(bytes){ const bmp = await createImageBitmap(new Blob([bytes])); const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; c.getContext('2d').drawImage(bmp, 0, 0); const blob = await new Promise(r => c.toBlob(r, 'image/png')); return new Uint8Array(await blob.arrayBuffer()); }
/* src: '/brand/...' (built-in graphics), {bucket, path} (private storage), or a data/blob URL */
export function imageLoader(api){
  const cache = new Map();
  return src => {
    const k = typeof src === 'string' ? src : JSON.stringify(src);
    if (!cache.has(k)) cache.set(k, (async () => {
      let bytes;
      if (typeof src === 'string') { const r = await fetch(src); if (!r.ok) throw new Error('Image not found'); bytes = new Uint8Array(await r.arrayBuffer()); }
      else if (src && src.bucket === 'brand') bytes = await api.brandFile(src.path);
      else if (src && src.bucket) bytes = await api.materialFile(src.path);
      else throw new Error('Unknown image');
      let type = sniff(bytes);
      if (type === 'webp' || type === 'other') { bytes = await toPng(bytes); type = 'png'; }
      return {bytes, type};
    })());
    return cache.get(k);
  };
}

/* make every file and run every check for one composition */
export async function produce({content, brief, sel, copy, guide, direction, seed, assetFor, api, assetsById, logoSizes, onStep}){
  const step = t => onStep && onStep(t);
  const format = brief.format;
  step('Laying out the pages…');
  const ts = await createTypesetter(); await ts.preload(ALL_FACES);
  const pages = compose(content, {guide, asset: assetFor}, ts, {direction, format, seed, pages: brief.pages || kindById(brief.kind).pages || 1});
  step('Drawing the document…');
  const loader = imageLoader(api);
  const {bytes, laid} = await renderPdf(pages, ts, loader, {title: content.headline, subject: kindById(brief.kind).label});
  step('Rendering previews…');
  const pngs = await pdfToPngs(bytes, format);
  step('Checking accuracy, layout and permissions…');
  const cc = content.copy || {};
  const copyText = Object.entries({Headline: content.headline, Introduction: content.intro, Story: content.story && content.story.body, 'Call to action': content.cta && content.cta.text, 'Executive summary': cc.summary, 'Projects introduction': cc.projectsIntro, Partnerships: cc.partnerships, 'Future priorities': cc.future, 'Programs introduction': cc.offeringsIntro, 'Community impact': cc.impact, 'Next steps': cc.nextSteps, Closing: cc.closing}).filter(([, v]) => v)
    .concat((content.sections || []).map((s, i) => ['Section ' + (i + 1), s.title + ' ' + s.body]))
    .concat((cc.outcomes || []).map((t, i) => ['Outcomes ' + (i + 1), t]))
    .concat((content.storiesFull || []).map(s => ['Story ' + s.ref, s.title + ' ' + s.body]))
    .concat((cc.opportunities || []).map((o, i) => ['Opportunity ' + (i + 1), o.title + ' ' + o.body]))
    .concat((cc.benefits || []).map((b, i) => ['Benefit ' + (i + 1), b]))
    .concat((cc.process || []).map((o, i) => ['Process step ' + (i + 1), o.title + ' ' + o.body]))
    .concat(Object.entries(cc.sectionTitles || {}).map(([k, v]) => ['Section title', v]));
  const allowed = allowedNumbers(sel, brief, [content.period]);
  const checks = checkMaterial(pages, laid, {format, guide, sel, brief, channel: brief.channel, assets: assetsById, allowed, copyText, logoSizes}).concat(await verifyQrCodes(pages, pngs));
  /* draft placeholders block approval; the requested length is reported if the content couldn't fill or fit it */
  if (pages.some(p => p.els.some(e => e.role === 'placeholder'))) checks.unshift({level: 'error', code: 'placeholder', text: 'A section is a draft placeholder that needs staff input before this can be approved.'});
  const meta = pages.meta || {};
  (sel.projects || []).filter(p => p.unconfirmed && p.unconfirmed.length).forEach(p => checks.push({level: 'warning', code: 'unconfirmed', text: p.name + ': the ' + p.unconfirmed.join(', ') + ' in the project record is marked for staff to confirm, so it was left out. Fix it in the Brand Library to include it.'}));
  if (meta.target && pages.length > meta.target) checks.push({level: 'warning', code: 'length', text: 'This came out at ' + pages.length + ' pages; ' + meta.target + ' were requested. Shorten the words or ask for fewer sections.'});
  return {pages, laid, pdf: bytes, pngs, checks, plan: meta.plan || content.plan || [], dropped: meta.dropped || []};
}
/* PNG of every page: print pages at 150 dpi, social at their pixel size, slides at 1920 wide */
export async function pdfToPngs(bytes, format){
  const doc = await pdfDoc(bytes); const out = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i); const v1 = page.getViewport({scale: 1});
    const scale = format === 'letter' ? 150 / 72 : format === 'slide' ? 1920 / v1.width : 1;
    const vp = page.getViewport({scale}); const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    await page.render({canvasContext: c.getContext('2d'), viewport: vp}).promise;
    out.push(await new Promise(r => c.toBlob(r, 'image/png')));
  }
  await doc.destroy();
  return out;
}
export { buildContent, FORMATS };
