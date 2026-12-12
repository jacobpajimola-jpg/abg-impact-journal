/* Creative References (Content Library › Brand & Resources › Reference Documents): ABG's living library of reference documents.
 *
 * Upload → extract (text, fonts, colors, page images, embedded images) → AI analysis of the text and, when the ai
 * function supports it, the rendered pages → short notes saved in reference_chunks → retrieved per material.
 *
 * Priority when a material is made: 1. staff instructions, 2. the published brand guide and approved messaging,
 * 3. verified Impact Journal data, 4. preferred and relevant references (this file), 5. general creative judgment.
 * Facts in a reference are historical and unverified unless staff mark it as an approved factual source; even then
 * they keep their date. References never change the brand guide or the four templates. */
import { dominantColors } from '../brand/library.js';

export const REF_CATS = [
  {id: 'design', label: 'Design & Branding', short: 'Design', desc: 'Colors, typography, layouts and illustrations', tone: 'teal', icon: 'palette'},
  {id: 'voice', label: 'Voice & Messaging', short: 'Messaging', desc: 'Language, tone and storytelling', tone: 'purple', icon: 'quote'},
  {id: 'knowledge', label: 'Organizational Knowledge', short: 'Organization', desc: 'Mission, history and supporting information', tone: 'blue', icon: 'openbook'},
  {id: 'programs', label: 'Programs & Partnerships', short: 'Programs', desc: 'Program descriptions, partners and projects', tone: 'orange', icon: 'handshake'},
  {id: 'stories', label: 'Stories & Testimonials', short: 'Stories', desc: 'Published stories, quotes and evidence', tone: 'pink', icon: 'users'},
  {id: 'assets', label: 'Photography & Graphic Assets', short: 'Assets', desc: 'Logos, photographs, illustrations and graphics', tone: 'yellow', icon: 'image'},
  {id: 'other', label: 'Other References', short: 'Other', desc: 'Anything else that informs future materials', tone: 'neutral', icon: 'file'},
];
export const refCat = id => REF_CATS.find(c => c.id === id) || REF_CATS[REF_CATS.length - 1];
export const REF_USES = [
  {id: 'design', label: 'Visual design', hint: 'Typography, colors, layouts and graphic style'},
  {id: 'voice', label: 'Writing style and tone', hint: 'How ABG sounds: tone, phrasing and storytelling'},
  {id: 'knowledge', label: 'Organizational information', hint: 'Background on ABG, its programs and partners (not current statistics)'},
  {id: 'facts', label: 'Approved factual content', hint: 'Figures and facts may be used, with their date'},
];
export const REF_KINDS = {report: 'Impact report', proposal: 'Partnership proposal', deck: 'Presentation deck', flyer: 'Flyer or promotional piece', grant: 'Grant application', letter: 'Donor communication', guide: 'Brand guidelines', program: 'Program description', org: 'Organizational document', writing: 'Writing example', logo: 'Logo or graphic', photo: 'Photograph', illustration: 'Illustration', other: 'Other document'};
/* which of the four templates a kind of document most resembles */
const KIND_CATEGORY = {deck: 'slide_deck', report: 'impact_report', proposal: 'partnership_packet', grant: 'partnership_packet', program: 'partnership_packet', flyer: 'one_pager', letter: 'impact_report'};
const ROLE_OF_KIND = {deck: 'editorial', proposal: 'editorial', grant: 'foundation', report: 'donor', letter: 'donor', flyer: 'promo', guide: 'foundation', program: 'editorial', org: 'foundation', writing: 'story'};
export const ACCEPT = '.pdf,.pptx,.docx,.png,.jpg,.jpeg,.webp';
export const MAX_BYTES = 50 * 1024 * 1024;
const MIME = {pdf: 'application/pdf', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp'};
export const extOf = name => String(name || '').split('.').pop().toLowerCase();
export const fileKind = file => { const e = extOf(file.name); return e === 'pdf' ? 'pdf' : e === 'pptx' ? 'pptx' : e === 'docx' ? 'docx' : /^(png|jpe?g|webp)$/.test(e) ? 'image' : null; };
const asStr = v => (typeof v === 'string' ? v.trim() : '');
const uniq = a => [...new Set(a.filter(Boolean))];
const sha256 = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).map(b => b.toString(16).padStart(2, '0')).join('');
const xmlText = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');

/* A stored reference row, with sensible values for references added before Creative References existed. */
export function refOf(d){
  const a = d.analysis || {};
  const legacy = !d.processed_at && !d.summary;
  return Object.assign({}, d, {
    summary: d.summary || d.purpose || '',
    categories: (d.categories || []).length ? d.categories : ['design'],
    uses: (d.uses || []).length ? d.uses : legacy ? ['design', 'voice'] : [],
    preferred: !!d.preferred || (legacy && (d.preferred_for || []).length > 0),
    processing: d.processing || 'ready',
    legacy, analysis: a, kind: d.kind || '',
  });
}
export const activeRefs = docs => (docs || []).map(refOf).filter(d => d.status === 'active' && d.processing !== 'processing' && d.processing !== 'failed');

/* ---------- 1. extraction (in the browser) ---------- */
async function canvasToBlob(c, q){ return new Promise(r => c.toBlob(r, 'image/jpeg', q || 0.82)); }
async function blobToCanvas(blob, max){
  const bmp = await createImageBitmap(blob); const k = Math.min(1, (max || 1000) / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); return {c, w: bmp.width, h: bmp.height};
}
const cleanFonts = list => uniq(list.map(f => String(f).replace(/^[A-Z]{6}\+/, '').replace(/[-,](Regular|Bold|Italic|Medium|Light|Black|SemiBold|ExtraBold|Book)+$/i, '').trim()))
  .filter(f => f && !/^(\+m[nj]-|g_d\d|[a-z]+_?\d+$|Symbol|Wingdings)/i.test(f)).slice(0, 16);
const themeColors = xml => uniq((String(xml || '').match(/<a:srgbClr val="([0-9A-Fa-f]{6})"/g) || []).map(m => '#' + m.slice(-7, -1).toUpperCase())).slice(0, 12);
async function zipMedia(zip, prefix, max){
  const files = Object.keys(zip.files).filter(n => n.startsWith(prefix) && /\.(png|jpe?g)$/i.test(n));
  const list = [];
  for (const n of files) { const bytes = await zip.file(n).async('uint8array'); if (bytes.length > 6000) list.push({name: n.split('/').pop(), bytes, mime: /png$/i.test(n) ? 'image/png' : 'image/jpeg'}); }
  return list.sort((a, b) => b.bytes.length - a.bytes.length).slice(0, max || 12);
}
/* → {type, pages, pageTexts[], text, fonts[], colors[{hex,share}], themeColors[], previews[Blob], media[{name,bytes,mime}], note} */
export async function extractFile(file, onStep){
  const step = t => onStep && onStep(t);
  const type = fileKind(file); if (!type) throw {message: 'This file type is not supported. Use PDF, PowerPoint (.pptx), Word (.docx), PNG or JPG.'};
  const out = {type, pages: 0, pageTexts: [], text: '', fonts: [], colors: [], themeColors: [], previews: [], media: [], note: ''};
  const canvases = [];
  if (type === 'pdf') {
    step('Reading the PDF…');
    const {pdfDoc} = await import('../materials/engine.js');
    const doc = await pdfDoc(new Uint8Array(await file.arrayBuffer()));
    out.pages = doc.numPages; const fonts = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent(); let t = ''; tc.items.forEach(it => { t += it.str + (it.hasEOL ? '\n' : ' '); });
      Object.values(tc.styles || {}).forEach(s => s.fontFamily && fonts.push(s.fontFamily));
      out.pageTexts.push(t.replace(/[ \t]+/g, ' ').trim());
      if (i <= 12) { step('Rendering page ' + i + ' of ' + Math.min(12, doc.numPages) + '…'); const v1 = page.getViewport({scale: 1}); const vp = page.getViewport({scale: 1000 / Math.max(v1.width, v1.height)}); const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height); await page.render({canvasContext: c.getContext('2d'), viewport: vp}).promise; canvases.push(c); }
    }
    await doc.destroy(); out.fonts = cleanFonts(fonts);
    if (doc.numPages > 12) out.note = 'Page images were made for the first 12 of ' + doc.numPages + ' pages; all text was read.';
  } else if (type === 'pptx' || type === 'docx') {
    step('Opening the ' + (type === 'pptx' ? 'presentation' : 'document') + '…');
    const JSZip = (await import('jszip')).default; const zip = await JSZip.loadAsync(file);
    const read = async n => (zip.file(n) ? zip.file(n).async('string') : '');
    if (type === 'pptx') {
      const slides = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => +a.match(/\d+/)[0] - +b.match(/\d+/)[0]);
      const fonts = [];
      for (const n of slides) { const x = await read(n); out.pageTexts.push(xmlText((x.match(/<a:t>([^<]*)<\/a:t>/g) || []).map(m => m.slice(5, -6)).join(' ')).replace(/\s+/g, ' ').trim()); (x.match(/typeface="([^"]+)"/g) || []).forEach(m => fonts.push(m.slice(10, -1))); }
      const theme = await read('ppt/theme/theme1.xml'); (theme.match(/typeface="([^"]+)"/g) || []).forEach(m => fonts.push(m.slice(10, -1)));
      out.pages = slides.length; out.fonts = cleanFonts(fonts); out.themeColors = themeColors(theme);
      out.media = await zipMedia(zip, 'ppt/media/', 12);
      out.note = 'Slides are analyzed from their text, theme and embedded images (PowerPoint slides can’t be drawn in the browser). For full visual analysis, upload a PDF export too.';
    } else {
      const x = await read('word/document.xml');
      const paras = (x.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []).map(p => { const t = xmlText((p.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || []).map(m => m.replace(/<[^>]+>/g, '')).join('')); const h = (p.match(/<w:pStyle w:val="(Heading\d|Title)"/) || [])[1]; return t ? (h ? '## ' + t : t) : ''; }).filter(Boolean);
      /* Word has no fixed pages: group paragraphs into ~2,500-character parts so notes can point to where they came from */
      let cur = ''; paras.forEach(p => { if ((cur + p).length > 2500 && cur) { out.pageTexts.push(cur.trim()); cur = ''; } cur += p + '\n'; }); if (cur.trim()) out.pageTexts.push(cur.trim());
      const fonts = []; ((await read('word/fontTable.xml')).match(/w:name="([^"]+)"/g) || []).forEach(m => fonts.push(m.slice(8, -1))); ((await read('word/styles.xml')).match(/w:ascii="([^"]+)"/g) || []).forEach(m => fonts.push(m.slice(9, -1)));
      out.pages = out.pageTexts.length; out.fonts = cleanFonts(fonts); out.themeColors = themeColors(await read('word/theme/theme1.xml'));
      out.media = await zipMedia(zip, 'word/media/', 12);
      out.note = 'Word documents are analyzed from their text, styles and embedded images.';
    }
    for (const m of out.media.slice(0, 8)) { try { const {c} = await blobToCanvas(new Blob([m.bytes], {type: m.mime}), 1000); canvases.push(c); } catch (e) {} }
  } else {
    step('Looking at the image…');
    const {c, w, h} = await blobToCanvas(file, 1000); canvases.push(c); out.pages = 1; out.size = {w, h};
    out.media = [{name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), mime: file.type || MIME[extOf(file.name)] || 'image/png'}];
  }
  out.text = out.pageTexts.map((t, i) => t ? '[' + (type === 'pptx' ? 'slide ' : type === 'docx' ? 'part ' : 'p') + (i + 1) + '] ' + t : '').filter(Boolean).join('\n').slice(0, 120000);
  for (const c of canvases) out.previews.push(await canvasToBlob(c));
  out.colors = canvases.length ? dominantColors(canvases, 8) : [];
  return out;
}
const toB64 = async blob => { const buf = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000)); return btoa(s); };
/* small JPEGs for the AI to look at: page images first, then embedded images */
async function visionImages(ext){
  const out = [];
  const pick = ext.type === 'image' ? ext.previews.slice(0, 1) : ext.previews.slice(0, ext.type === 'pdf' ? 6 : 8);
  for (const b of pick) { try { const {c} = await blobToCanvas(b, 900); out.push({media_type: 'image/jpeg', data: await toB64(await canvasToBlob(c, 0.78))}); } catch (e) {} }
  return out;
}

/* ---------- 2. AI analysis ---------- */
export function analysisPrompt(title, ext, guide, nImages){
  const gc = (guide && guide.colors) || {}; const pal = (Array.isArray(gc) ? gc : [].concat(gc.core || [], gc.editorial || [])).filter(c => c && c.hex).map(c => (c.name || c.id || '') + ' ' + c.hex).join(', ');
  return `REFERENCE ANALYSIS. Arts Bridging the Gap (ABG), a Los Angeles youth arts nonprofit, uploaded this document to its Creative References library. Future ABG materials (impact reports, partnership packets, slide decks and one-pagers) will draw on what you note here. Notes are retrieved one at a time, so make each one self-contained and specific.

Title: ${JSON.stringify(title)}. File type: ${ext.type}. ${ext.pages ? ext.pages + (ext.type === 'pptx' ? ' slides' : ext.type === 'docx' ? ' parts' : ' pages') + '.' : ''}
${nImages ? 'You are also shown ' + nImages + ' image(s): ' + (ext.type === 'pdf' ? 'rendered pages, in order' : ext.type === 'image' ? 'the uploaded image' : 'images embedded in the file, largest first') + '. Base the visual notes on what you see.' : 'No images are available: describe visual design only from the fonts and colors listed, and say little about layout.'}
Fonts found: ${ext.fonts.join(', ') || 'none'}. Colors measured: ${ext.colors.map(c => c.hex + ' ' + c.share + '%').join(', ') || 'none'}. Theme colors: ${ext.themeColors.join(', ') || 'none'}.
ABG brand palette, for reference: ${pal || 'not available'}.
Text (page markers in brackets; may be partial): ${JSON.stringify(ext.text.slice(0, 24000))}

Rules:
- Only describe what is in this document. Never invent facts, numbers, names, quotes or dates.
- Testimonials and phrases must be copied exactly from the text.
- Facts: statements with figures or specific claims. Give as_of as the year or period the fact describes when the document says so (else the document's own date if stated, else "").
- Mark sensitive true if it contains identifiable children or students, private contact details, health, legal or immigration details, or unpublished personal information.
- Leave out any section that doesn't apply (use empty arrays). Not every document teaches everything.

Reply with JSON only:
{"summary": "<one or two sentences: what this document is and what it contributes to future materials>",
 "kind": "<one of: ${Object.keys(REF_KINDS).join(', ')}>",
 "categories": ["<one or more of: ${REF_CATS.map(c => c.id).join(', ')}>"],
 "audience": "<who it was written for, or empty>",
 "period": {"label": "<the year or period it covers, as stated, or empty>", "start": "YYYY-MM-DD or empty", "end": "YYYY-MM-DD or empty"},
 "keywords": ["<up to 10 search words: programs, projects, partners, places, topics>"],
 "design": {"typography": "<fonts, weights, hierarchy>", "colors": "<palette and how color is used>", "composition": "<page layouts and grids>", "graphics": "<graphic elements, shapes, icons>", "photography": "<how photos are chosen, cropped and treated>", "illustration": "<illustrations and textures>", "techniques": ["<specific layout or design techniques worth reusing, up to 6>"]},
 "voice": {"tone": "<tone of voice>", "style": "<writing style: sentence length, person, vocabulary>", "storytelling": "<how stories are told>", "audience_language": "<language specific to its audience>", "calls_to_action": ["<calls to action used, up to 4>"], "phrases": ["<recurring ABG phrases or taglines copied exactly, up to 8>"]},
 "knowledge": [{"topic": "mission|values|program|history|partnership|project|other", "statement": "<one fact about ABG in your words, self-contained>", "page": <page number or null>}],
 "facts": [{"statement": "<the claim, with its figure, as written>", "figure": "<the number or empty>", "as_of": "<year or period>", "page": <page number or null>}],
 "testimonials": [{"quote": "<exact words>", "speaker": "<name and role as given>", "page": <page or null>}],
 "structure": {"sections": ["<section titles in order>"], "hierarchy": "<how information is prioritized>", "statistics": "<how numbers are presented>", "story_structure": "<how the narrative flows>", "formats": ["<effective content formats: timelines, callouts, case studies...>"]},
 "images": [{"index": <1-based image number>, "type": "logo|graphic|illustration|photo|page", "people": <true if any person is visible>, "description": "<short description>"}],
 "sensitive": <true|false>, "sensitive_note": "<why, or empty>",
 "cautions": ["<outdated details, inconsistencies or things not to copy, up to 5>"]}`;
}
const arr = (v, n) => (Array.isArray(v) ? v : []).slice(0, n || 20);
const s300 = v => asStr(v).slice(0, 600);
export function cleanAnalysis(ai, ext){
  const a = ai && typeof ai === 'object' ? ai : {};
  const lower = ext.text.toLowerCase();
  const inText = q => q && lower.includes(q.toLowerCase().replace(/\s+/g, ' ').slice(0, 120));
  const page = v => (Number.isFinite(+v) && +v > 0 ? Math.round(+v) : null);
  const d = a.design || {}; const v = a.voice || {}; const st = a.structure || {};
  return {
    summary: s300(a.summary),
    kind: REF_KINDS[a.kind] ? a.kind : (ext.type === 'image' ? 'photo' : 'other'),
    categories: uniq(arr(a.categories).map(String).filter(c => REF_CATS.some(x => x.id === c))),
    audience: asStr(a.audience).slice(0, 200),
    period: {label: asStr((a.period || {}).label).slice(0, 80), start: /^\d{4}-\d{2}-\d{2}$/.test((a.period || {}).start) ? a.period.start : '', end: /^\d{4}-\d{2}-\d{2}$/.test((a.period || {}).end) ? a.period.end : ''},
    keywords: uniq(arr(a.keywords, 10).map(k => asStr(k).toLowerCase()).filter(k => k.length > 1)).slice(0, 10),
    design: {typography: s300(d.typography), colors: s300(d.colors), composition: s300(d.composition), graphics: s300(d.graphics), photography: s300(d.photography), illustration: s300(d.illustration), techniques: arr(d.techniques, 6).map(s300).filter(Boolean)},
    voice: {tone: s300(v.tone), style: s300(v.style), storytelling: s300(v.storytelling), audience_language: s300(v.audience_language), calls_to_action: arr(v.calls_to_action, 4).map(s300).filter(Boolean), phrases: arr(v.phrases, 8).map(asStr).filter(p => p.length > 3 && inText(p))},
    knowledge: arr(a.knowledge, 30).map(k => ({topic: asStr(k && k.topic) || 'other', statement: s300(k && k.statement), page: page(k && k.page)})).filter(k => k.statement),
    facts: arr(a.facts, 30).map(f => ({statement: s300(f && f.statement), figure: asStr(f && f.figure).slice(0, 40), as_of: asStr(f && f.as_of).slice(0, 40), page: page(f && f.page)})).filter(f => f.statement),
    testimonials: arr(a.testimonials, 12).map(t => ({quote: asStr(t && t.quote).slice(0, 800), speaker: asStr(t && t.speaker).slice(0, 160), page: page(t && t.page)})).filter(t => t.quote && inText(t.quote)),
    structure: {sections: arr(st.sections, 16).map(x => asStr(x).slice(0, 80)).filter(Boolean), hierarchy: s300(st.hierarchy), statistics: s300(st.statistics), story_structure: s300(st.story_structure), formats: arr(st.formats, 6).map(s300).filter(Boolean)},
    images: arr(a.images, 16).map(i => ({index: Math.round(+(i && i.index)) || 0, type: asStr(i && i.type) || 'image', people: !!(i && i.people), description: asStr(i && i.description).slice(0, 160)})).filter(i => i.index > 0),
    sensitive: !!a.sensitive, sensitive_note: asStr(a.sensitive_note).slice(0, 200),
    cautions: arr(a.cautions, 5).map(s300).filter(Boolean),
  };
}
/* what can be said without the AI: fonts and colors, and a category from the file type */
export function localAnalysis(ext, title){
  const name = String(title || '').toLowerCase();
  const kind = ext.type === 'image' ? (/logo/.test(name) ? 'logo' : 'photo') : /deck|presentation|slides/.test(name) || ext.type === 'pptx' ? 'deck' : /report/.test(name) ? 'report' : /proposal|packet|sponsor/.test(name) ? 'proposal' : /grant/.test(name) ? 'grant' : /flyer|one[- ]pager|offering/.test(name) ? 'flyer' : /brand|guide|style/.test(name) ? 'guide' : 'other';
  return cleanAnalysis({kind, categories: ext.type === 'image' ? ['assets'] : ['design'], design: {typography: ext.fonts.length ? 'Fonts used: ' + ext.fonts.join(', ') + '.' : '', colors: ext.colors.length ? 'Main colors: ' + ext.colors.slice(0, 6).map(c => c.hex).join(', ') + '.' : ''}}, ext);
}

/* ---------- 3. notes for retrieval ---------- */
export function buildChunks(an, ext){
  const rows = []; const add = (kind, content, page, as_of, meta) => { const c = asStr(content); if (c) rows.push({kind, content: c.slice(0, 3800), page: page || null, as_of: as_of || null, meta: meta || {}}); };
  add('summary', an.summary);
  const d = an.design; [['Typography', d.typography], ['Color', d.colors], ['Composition', d.composition], ['Graphic elements', d.graphics], ['Photography', d.photography], ['Illustration and texture', d.illustration]].forEach(([k, t]) => t && add('design', k + ': ' + t, null, null, {aspect: k}));
  d.techniques.forEach(t => add('design', 'Technique: ' + t, null, null, {aspect: 'technique'}));
  if (ext.fonts.length && !d.typography) add('design', 'Fonts used: ' + ext.fonts.join(', '), null, null, {aspect: 'Typography', measured: true});
  if (ext.colors.length) add('design', 'Measured colors: ' + ext.colors.slice(0, 6).map(c => c.hex + ' (' + c.share + '%)').join(', '), null, null, {aspect: 'Color', measured: true, colors: ext.colors.slice(0, 6).map(c => c.hex)});
  const v = an.voice; [['Tone', v.tone], ['Writing style', v.style], ['Storytelling', v.storytelling], ['Audience language', v.audience_language]].forEach(([k, t]) => t && add('voice', k + ': ' + t, null, null, {aspect: k}));
  v.calls_to_action.forEach(t => add('voice', 'Call to action: ' + t, null, null, {aspect: 'Call to action'}));
  v.phrases.forEach(p => add('phrase', p));
  an.knowledge.forEach(k => add('knowledge', k.statement, k.page, null, {topic: k.topic}));
  an.facts.forEach(f => add('fact', f.statement, f.page, f.as_of, {figure: f.figure}));
  an.testimonials.forEach(t => add('testimonial', '“' + t.quote + '” — ' + (t.speaker || 'unattributed'), t.page, null, {quote: t.quote, speaker: t.speaker}));
  const st = an.structure; if (st.sections.length) add('structure', 'Sections: ' + st.sections.join(' → '));
  [['Hierarchy', st.hierarchy], ['Statistics', st.statistics], ['Story structure', st.story_structure]].forEach(([k, t]) => t && add('structure', k + ': ' + t, null, null, {aspect: k}));
  st.formats.forEach(t => add('structure', 'Format: ' + t));
  /* the document's own words, in passages, so search can find what the notes don't mention */
  let n = 0;
  ext.pageTexts.forEach((t, i) => { for (let k = 0; k < t.length && n < 80; k += 1100) { add('text', t.slice(k, k + 1200), i + 1); n++; } });
  return rows;
}

/* ---------- 4. conflicts: figures that disagree with the brand guide, verified figures or other references ---------- */
const STOP = new Set('the and for with that this from have has had were was are our their they them into over more than about after before during each every year years abg arts bridging gap los angeles program programs'.split(' '));
const UNIT = /\b(students?|youth|young people|murals?|schools?|artists?|partners?|sites?|hours?|programs?|classes|gardens?|participants?|volunteers?|families|communities|donors?|events?|projects?)\b/i;
const toks = s => uniq(String(s || '').toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(w => w.length > 3 && !STOP.has(w)));
/* the first number that isn't a year (years only count when they're the only number) */
const firstNum = s => { const all = (String(s || '').replace(/,/g, '').match(/\d+(\.\d+)?/g) || []).map(Number); const n = all.find(x => !(x >= 1900 && x <= 2099 && Number.isInteger(x))); return n != null ? n : all.length ? all[0] : null; };
export function findConflicts(facts, against){
  const out = [];
  facts.forEach(f => {
    const n = firstNum(f.figure) != null ? firstNum(f.figure) : firstNum(f.statement); if (n == null) return; const u = (String(f.statement).match(UNIT) || [])[1]; if (!u) return;
    const ft = toks(f.statement);
    against.forEach(o => {
      const m = firstNum(o.text); if (m == null || m === n) return; const ou = (String(o.text).match(UNIT) || [])[1]; if (!ou || ou.replace(/s$/, '') !== u.replace(/s$/, '')) return;
      const shared = ft.filter(w => toks(o.text).includes(w)); if (shared.length < 2) return;
      out.push({statement: f.statement, as_of: f.as_of || '', other: o.text, source: o.source});
    });
  });
  return out.slice(0, 12);
}

/* ---------- 5. processing a file into a stored reference ---------- */
const safeName = n => String(n).replace(/[^\w.\- ]+/g, '').replace(/\s+/g, '-').slice(0, 120) || 'file';
export function defaultUses(categories){
  const u = [];
  if (categories.includes('design') || categories.includes('assets')) u.push('design');
  if (categories.includes('voice')) u.push('voice');
  if (categories.some(c => ['knowledge', 'programs', 'stories'].includes(c))) u.push('knowledge');
  return u.length ? u : ['design'];
}
/* file: the upload (or the stored original when reprocessing). existing: the row being reprocessed or replaced.
   Returns the saved row. Each step is saved, so an interrupted upload shows as unfinished and can be reprocessed. */
export async function processReference({file, api, sample, guide, metrics, docs, assets, existing, title, onStep}){
  const step = t => onStep && onStep(t);
  if (file.size > MAX_BYTES) throw {message: file.name + ' is larger than 50 MB.'};
  const type = fileKind(file); if (!type) throw {message: file.name + ': use PDF, PowerPoint (.pptx), Word (.docx), PNG or JPG.'};
  const id = existing && !existing.replaceWith ? existing.id : crypto.randomUUID();
  const now = () => new Date().toISOString();
  const name = asStr(title) || (existing && existing.title) || file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim();
  if (!existing || existing.replaceWith) await api.insert('brand_documents', [{id, key: 'ref-' + id.slice(0, 8), title: name.slice(0, 200), role: 'other', status: 'active', files: [], previews: [], processing: 'processing', processing_note: 'Uploading…', replaces: existing && existing.replaceWith ? existing.id : null}]);
  else await api.update('brand_documents', id, {processing: 'processing', processing_note: 'Reprocessing…', updated_at: now()});
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let files = existing && !existing.replaceWith ? existing.files : [];
    if (!files || !files.length || existing && existing.replaceWith) {
      step('Saving the original file…');
      const path = 'references/' + id + '/' + safeName(file.name);
      await api.upload(path, bytes, MIME[extOf(file.name)] || file.type || 'application/octet-stream');
      files = [{path, name: file.name, mime: MIME[extOf(file.name)] || file.type, size: bytes.length, sha256: await sha256(bytes)}];
      await api.update('brand_documents', id, {files, processing_note: 'Reading…', updated_at: now()});
    }
    const ext = await extractFile(file, step);
    step('Saving page images…');
    const previews = [];
    for (let i = 0; i < ext.previews.length; i++) { const p = 'references/' + id + '/previews/' + (i + 1) + '.jpg'; await api.upload(p, ext.previews[i], 'image/jpeg'); previews.push(p); }
    /* AI analysis: text plus images when the ai function can see them */
    let an = null; let vision = false; let aiNote = '';
    if (sample) {
      step('Analyzing with AI…');
      const imgs = await visionImages(ext);
      const prompt = analysisPrompt(name, ext, guide, imgs.length);
      try {
        if (sample.vision && imgs.length) { const r = await sample.vision(prompt, imgs); vision = r.vision; an = cleanAnalysis(r.json, ext); if (!vision) { an.images = []; aiNote = 'Analyzed from its text, fonts and colors. Page images will be analyzed after the AI function update; reprocess it then.'; } }
        else { an = cleanAnalysis(await sample.json(analysisPrompt(name, ext, guide, 0)), ext); if (imgs.length) aiNote = 'Analyzed from its text, fonts and colors only.'; }
      } catch (e) { aiNote = 'The AI analysis didn’t finish (' + ((e && e.message) || 'error') + '). Fonts and colors were saved; reprocess to try again.'; }
    } else aiNote = 'AI analysis isn’t available here; fonts and colors were saved.';
    const local = localAnalysis(ext, name);
    if (!an) an = local;
    else { if (!an.categories.length) an.categories = local.categories; if (!an.design.typography && local.design.typography) an.design.typography = local.design.typography; }
    if (ext.type === 'image' && !an.categories.includes('assets')) an.categories.push('assets');
    /* reusable graphics: embedded images (and an uploaded image itself) become Brand Library assets.
       Anything that may show a person stays private and unusable until someone reviews its consent. */
    step('Saving graphics…');
    const have = new Set((assets || []).map(a => a.sha256).filter(Boolean)); const newAssets = [];
    for (let i = 0; i < ext.media.length; i++) {
      const m = ext.media[i]; const sha = await sha256(m.bytes); if (have.has(sha)) continue; have.add(sha);
      /* the images the AI saw are the embedded images in the same order (PDF pages are not assets) */
      const info = vision && ext.type !== 'pdf' && i < 8 ? (an.images.find(x => x.index === i + 1) || null) : null;
      const kind = info ? info.type : ext.type === 'image' ? an.kind === 'logo' ? 'logo' : 'photo' : 'image';
      const people = info ? info.people : true;
      let w = null, h = null; try { const bmp = await createImageBitmap(new Blob([m.bytes], {type: m.mime})); w = bmp.width; h = bmp.height; } catch (e) {}
      const path = 'references/' + id + '/assets/' + (i + 1) + '-' + safeName(m.name);
      await api.upload(path, m.bytes, m.mime);
      newAssets.push({title: ((info && info.description) || name + ' · image ' + (i + 1)).slice(0, 290), category: 'reference-' + (/logo/.test(kind) ? 'logos' : /illustr|graphic/.test(kind) ? 'graphics' : 'photos'), path, mime: m.mime, width: w, height: h, sha256: sha, document_id: id,
        tags: ['creative-reference'], identifiable: !!people, consent: people ? 'unknown' : 'not_needed', permitted_uses: [], status: 'active', flag: people ? 'May show people: review consent in the Brand Library before use' : null});
    }
    if (newAssets.length) { try { await api.insert('brand_assets', newAssets); } catch (e) { aiNote = (aiNote ? aiNote + ' ' : '') + 'Graphics couldn’t be saved to the Brand Library.'; } }
    step('Saving notes for future materials…');
    const chunks = buildChunks(an, ext);
    await api.replaceChunks(id, chunks);
    /* figures that disagree with the brand guide, verified program figures or other references */
    const against = [].concat(((guide && guide.facts) || []).map(f => ({text: typeof f === 'string' ? f : (f.text || f.statement || ''), source: 'Brand guide'})),
      (metrics || []).map(m => ({text: m.value + ' ' + (m.unit || '') + ' ' + (m.label || ''), source: 'Verified program figures'})),
      (docs || []).map(refOf).filter(d => d.id !== id && d.status === 'active').flatMap(d => ((d.analysis || {}).facts || []).map(f => ({text: f.statement, source: d.title + (f.as_of ? ' (' + f.as_of + ')' : '')}))));
    const conflicts = findConflicts(an.facts, against);
    const year = (an.period.label.match(/\b(19|20)\d{2}\b/) || [])[0] || null;
    const row = {title: name.slice(0, 200), summary: an.summary || (existing && existing.summary) || null, purpose: an.summary || null, kind: an.kind, role: ROLE_OF_KIND[an.kind] || 'other',
      categories: an.categories.length ? an.categories : ['other'],
      uses: defaultUses(an.categories.length ? an.categories : ['other']),
      keywords: an.keywords, audience: an.audience || null, period_label: an.period.label || null, period_start: an.period.start || null, period_end: an.period.end || null, year,
      sensitive: an.sensitive, files, previews, pages: ext.pages,
      analysis: {design: an.design, voice: an.voice, knowledge: an.knowledge, facts: an.facts, testimonials: an.testimonials, structure: an.structure, images: an.images, cautions: an.cautions, sensitive_note: an.sensitive_note,
        fonts: ext.fonts, colors: ext.colors.slice(0, 8), theme_colors: ext.themeColors, conflicts, vision, file_type: ext.type, notes: chunks.length, assets: newAssets.length, extract_note: ext.note,
        strengths: an.design.techniques.slice(0, 3).concat(an.voice.tone ? ['Voice: ' + an.voice.tone] : []), editedFields: (existing && existing.analysis && existing.analysis.editedFields) || []},
      processing: aiNote ? 'partial' : 'ready', processing_note: aiNote || ext.note || null, processed_at: now(), updated_at: now()};
    /* what staff changed by hand (title, categories, uses, description, period, preferred, sensitive) survives reprocessing */
    if (existing) { ((existing.analysis || {}).editedFields || []).forEach(k => { if (k in existing && k !== 'analysis') row[k] = existing[k]; }); }
    /* a replacement file keeps the reference's settings */
    if (existing && existing.replaceWith) Object.assign(row, {uses: (existing.uses || []).length ? existing.uses : row.uses, preferred: !!existing.preferred, preferred_for: existing.preferred_for || []});
    await api.update('brand_documents', id, row);
    if (existing && existing.replaceWith) await api.update('brand_documents', existing.id, {status: 'archived', updated_at: now()});
    return Object.assign({id}, row);
  } catch (e) {
    try { await api.update('brand_documents', id, {processing: 'failed', processing_note: ((e && e.message) || 'Processing failed') + ' Reprocess to try again.', updated_at: now()}); } catch (e2) {}
    throw e;
  }
}

/* ---------- 6. retrieval for a material ---------- */
const MAT_WORDS = {impact_report: 'impact report outcomes results donors annual', partnership_packet: 'partnership proposal partner sponsorship opportunities benefits process', slide_deck: 'presentation deck slides', one_pager: 'one-pager flyer overview summary'};
const NEED_OF_USE = {design: 'design', voice: 'voice', knowledge: 'knowledge', facts: 'knowledge'};
const recent = d => { const y = +((d.period_end || d.period_label || d.year || d.created_at || '').match(/\b(19|20)\d{2}\b/) || [0])[0]; return y ? Math.max(0, 3 - (new Date().getFullYear() - y)) * 0.4 : 0; };
/* logos, photographs and illustrations are assets: used when staff choose them, not picked automatically for writing */
const ASSET_KINDS = new Set(['logo', 'photo', 'illustration']);
function docScore(d, need, ctx){
  if (ASSET_KINDS.has(d.kind)) return -1;
  if (!d.uses.includes(need) && !(need === 'knowledge' && d.uses.includes('facts'))) return -1;
  if (d.sensitive && need === 'knowledge') return -1;
  let s = 1;
  if (d.preferred) s += 3;
  if ((d.preferred_for || []).includes(ctx.category)) s += 2;
  if (KIND_CATEGORY[d.kind] === ctx.category) s += 2;
  const hay = toks([d.title, d.summary, (d.keywords || []).join(' '), d.audience].join(' '));
  s += Math.min(3, ctx.terms.filter(t => hay.includes(t)).length * 0.75);
  if (need === 'design' && d.categories.includes('design')) s += 1;
  if (need === 'voice' && d.categories.includes('voice')) s += 1;
  if (need === 'knowledge' && d.categories.some(c => ['knowledge', 'programs', 'stories'].includes(c))) s += 1;
  return s + recent(d);
}
/* text request → references the staff member named ("the visual style of the LAUSD deck", "messaging from our most recent foundation proposal") */
const GENERIC = new Set('the our a an most recent latest newest last new old one from of in with and use using like similar style visual look feel layout layouts design typography messaging message tone voice language wording copy facts information details'.split(' '));
const KIND_WORDS = {deck: /\b(deck|presentation|slides?)\b/, proposal: /\bproposal|packet\b/, report: /\breport\b/, flyer: /\b(flyer|one[- ]pager|sheet)\b/, grant: /\bgrant|application\b/, letter: /\b(letter|email|appeal|newsletter)\b/, guide: /\b(brand guide|guidelines|style guide)\b/};
export function matchReference(phrase, docs){
  const p = String(phrase || '').toLowerCase(); const words = toks(p).filter(w => !GENERIC.has(w));
  const kind = Object.keys(KIND_WORDS).find(k => KIND_WORDS[k].test(p));
  const latest = /\b(most recent|latest|newest|last)\b/.test(p);
  const scored = docs.map(d => { const tt = toks(d.title); const kk = toks((d.keywords || []).join(' ') + ' ' + (d.audience || '')); let s = 0; words.forEach(w => { if (tt.includes(w)) s += 2; else if (kk.includes(w)) s += 1; }); if (kind && (d.kind === kind || KIND_WORDS[kind].test(d.title.toLowerCase()))) s += 2; return {d, s}; }).filter(x => x.s >= 2);
  if (!scored.length) return null;
  const top = Math.max(...scored.map(x => x.s)); const best = scored.filter(x => x.s >= top - (latest ? 1 : 0));
  if (latest) best.sort((a, b) => String(b.d.period_end || b.d.year || b.d.created_at).localeCompare(String(a.d.period_end || a.d.year || a.d.created_at)));
  return best[0].d;
}
export function findMentions(text, docs){
  const t = String(text || ''); const out = [];
  const pats = [
    [/(?:visual style|style|look(?: and feel)?|layouts?|design|typography|feel|format) (?:of|from|in) ((?:the |our )?[^,.;]+?)(?=(?:\s+and\s+(?:the |our )?(?:messaging|language|tone|voice|facts|information))|[,.;]|$)/gi, 'design'],
    [/\blike (?:the |our )([^,.;]+?(?:deck|presentation|report|proposal|flyer|packet|one[- ]pager))/gi, 'design'],
    [/(?:messaging|language|tone|voice|wording|copy|writing) (?:of|from|in|used in) ((?:the |our )?[^,.;]+?)(?=[,.;]|\s+and\s|$)/gi, 'voice'],
    [/(?:facts|information|details|background|program descriptions?) (?:of|from|in) ((?:the |our )?[^,.;]+?)(?=[,.;]|\s+and\s|$)/gi, 'knowledge'],
  ];
  pats.forEach(([re, use]) => { let m; while ((m = re.exec(t))) { const d = matchReference(m[1], docs); if (d && !out.some(o => o.id === d.id && o.use === use)) out.push({id: d.id, use, phrase: m[1].trim()}); } });
  return out;
}
/* Picks references for this material and the notes from them. api: brand api (chunks, searchRefs). */
export async function retrieveReferences({brief, docs, api, picks}){
  const refs = activeRefs(docs);
  const empty = {used: [], note: '', factNumbers: [], style: {}, conflicts: []};
  if (!refs.length) return empty;
  const terms = toks([brief.request, brief.purpose, brief.audienceText, brief.instructions, (brief.focus.programs || []).join(' '), (brief.focus.keywords || []).join(' '), (brief.focus.projects || []).join(' '), MAT_WORDS[brief.category] || ''].join(' '));
  const ctx = {category: brief.category, terms};
  /* the staff member's own words first, so the panel quotes them */
  const explicit = [].concat(picks || [], findMentions([brief.request, brief.instructions].join(' '), refs), brief.refs || []);
  const chosen = new Map(); /* id → {doc, uses:Set, why} */
  const take = (d, use, why) => { const c = chosen.get(d.id) || {doc: d, uses: new Set(), why: []}; c.uses.add(use); const named = /^Named in the request/.test(why || ''); if (why && !c.why.includes(why) && !(named && c.why.some(w => /^Named in the request/.test(w)))) c.why.push(why); chosen.set(d.id, c); };
  explicit.forEach(x => { const d = refs.find(r => r.id === x.id); if (!d) return; if (x.use === 'all') ['design', 'voice', 'knowledge'].forEach(u => take(d, u, 'Chosen for this material')); else take(d, NEED_OF_USE[x.use] || x.use, x.phrase ? 'Named in the request: “' + x.phrase + '”' : 'Chosen for this material'); });
  const LIMIT = {design: 2, voice: 2, knowledge: 3};
  ['design', 'voice', 'knowledge'].forEach(need => {
    const have = [...chosen.values()].filter(c => c.uses.has(need)).length; if (have >= LIMIT[need]) return;
    refs.map(d => ({d, s: docScore(d, need, ctx)})).filter(x => x.s >= 2.5 && !(chosen.get(x.d.id) || {uses: new Set()}).uses.has(need)).sort((a, b) => b.s - a.s).slice(0, LIMIT[need] - have)
      .forEach(x => take(x.d, need, x.d.preferred ? 'Preferred reference' : KIND_CATEGORY[x.d.kind] === brief.category ? 'Same type of material' : 'Relevant to this request'));
  });
  if (!chosen.size) return empty;
  const ids = [...chosen.keys()];
  /* notes: full-text search ranks them when the database supports it; otherwise rank here by shared words */
  let notes = [];
  try { notes = await api.chunks(ids); } catch (e) { notes = []; }
  let ranked = null;
  if (api.searchRefs && terms.length) { try { ranked = new Map((await api.searchRefs(terms.slice(0, 30).join(' '), null, ids, 120)).map((r, i) => [r.id, 120 - i])); } catch (e) { ranked = null; } }
  const score = n => (ranked && ranked.has(n.id) ? ranked.get(n.id) : 0) + toks(n.content).filter(w => terms.includes(w)).length * 2;
  const pick = (docId, kinds, n) => notes.filter(x => x.document_id === docId && kinds.includes(x.kind)).sort((a, b) => score(b) - score(a)).slice(0, n);
  const used = []; const lines = {design: [], voice: [], phrases: [], structure: [], knowledge: [], facts: []}; const factNumbers = []; const style = {photo: 0, stats: 0, stories: 0}; let conflicts = [];
  for (const c of chosen.values()) {
    const d = c.doc; const label = d.title + (d.period_label ? ' (' + d.period_label + ')' : d.year ? ' (' + d.year + ')' : '');
    const u = {id: d.id, title: d.title, period: d.period_label || d.year || '', uses: [...c.uses], why: c.why, notes: 0, preferred: d.preferred};
    const fromNotes = notes.some(x => x.document_id === d.id);
    if (c.uses.has('design')) {
      const ds = fromNotes ? pick(d.id, ['design'], 6).map(x => x.content) : [].concat((d.analysis.design || {}).techniques || [], d.analysis.strengths || []).slice(0, 6);
      const ss = fromNotes ? pick(d.id, ['structure'], 3).map(x => x.content) : [];
      ds.forEach(x => lines.design.push('- ' + x + ' [' + d.title + ']')); ss.forEach(x => lines.structure.push('- ' + x + ' [' + d.title + ']')); u.notes += ds.length + ss.length;
      const all = (ds.concat(ss).join(' ') + ' ' + JSON.stringify(d.analysis.design || {})).toLowerCase();
      if (/photo|photograph|full-bleed|image-led/.test(all)) style.photo = 2; if (/statistic|infographic|big number|data|chart/.test(all)) style.stats = 2; if (/story|testimonial|quote|voice/.test(all)) style.stories = 2;
    }
    if (c.uses.has('voice')) {
      const vs = fromNotes ? pick(d.id, ['voice'], 5).map(x => x.content) : [(d.analysis.voice || {}).tone].filter(Boolean);
      const ps = fromNotes ? pick(d.id, ['phrase'], 6).map(x => x.content) : ((d.analysis.voice || {}).phrases || []).slice(0, 6);
      vs.forEach(x => lines.voice.push('- ' + x + ' [' + d.title + ']')); ps.forEach(x => lines.phrases.push('“' + x + '”')); u.notes += vs.length + ps.length;
    }
    if (c.uses.has('knowledge') && !d.sensitive) {
      const ks = fromNotes ? pick(d.id, ['knowledge'], 6) : ((d.analysis.knowledge || []).slice(0, 6).map(k => ({content: k.statement, page: k.page})));
      ks.forEach(x => lines.knowledge.push('- ' + x.content + ' [' + label + (x.page ? ', p. ' + x.page : '') + ']')); u.notes += ks.length;
      if (d.uses.includes('facts')) {
        const fs = fromNotes ? pick(d.id, ['fact'], 6) : ((d.analysis.facts || []).slice(0, 6).map(f => ({content: f.statement, as_of: f.as_of, page: f.page})));
        fs.forEach(x => { lines.facts.push('- ' + x.content + ' (as of ' + (x.as_of || d.period_label || d.year || 'date not stated') + ') [' + d.title + (x.page ? ', p. ' + x.page : '') + ']'); factNumbers.push(x.content); }); u.notes += fs.length;
      }
      conflicts = conflicts.concat(((d.analysis || {}).conflicts || []).map(x => Object.assign({doc: d.title}, x)));
    }
    used.push(u);
  }
  const parts = [];
  if (lines.design.length || lines.structure.length) parts.push('Design and structure ideas from ABG references (the template and brand guide decide the layout; use these to shape section order, emphasis and headlines, never to copy):\n' + lines.design.concat(lines.structure).join('\n'));
  if (lines.voice.length || lines.phrases.length) parts.push('How ABG sounds, from its references (adapt the voice; never copy sentences):\n' + lines.voice.join('\n') + (lines.phrases.length ? '\nABG phrases that may be reused exactly where they fit: ' + uniq(lines.phrases).join(' · ') : ''));
  if (lines.knowledge.length) parts.push('Background about ABG from its references (historical and not verified: use only to describe ABG’s work in general terms; never state figures, staff names or dates from here as current):\n' + lines.knowledge.join('\n'));
  if (lines.facts.length) parts.push('Facts from references staff approved as factual sources (may be used, always with their date; Impact Journal data and the brand guide take priority if they differ):\n' + lines.facts.join('\n'));
  const note = parts.length ? 'REFERENCE LIBRARY (priority 4 of 5: below staff instructions, the brand guide and approved messaging, and Impact Journal data; above general judgment):\n' + parts.join('\n\n') : '';
  return {used, note: note.slice(0, 9000), factNumbers, style, conflicts};
}
