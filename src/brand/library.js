/* Brand Library helpers: the current guide, asset lookup (library first, then the built-in graphics that ship with the
 * site), importing the starter kit, and analyzing a new reference document. */
import DEFAULT_GUIDE from './default-guide.json';

/* graphics that ship in /public/brand (no people, no private information): always available, even before the
 * Brand Library is set up on the server. Photography and the original documents live only in the private bucket. */
export const BUILTIN = {
  'logo-color': ['logos', 474, 250], 'logo-color-deck': ['logos', 360, 240], 'logo-white': ['logos', 1035, 512],
  'icon-art-for-social-change': ['icons-values', 582, 552], 'icon-one-child-at-a-time': ['icons-values', 617, 541], 'icon-expanding-creative-economy': ['icons-values', 715, 415],
  'icon-artists-in-residence': ['icons-programs', 554, 554], 'icon-visiting-artists': ['icons-programs', 536, 536], 'icon-artists-in-training': ['icons-programs', 553, 552],
  'icon-visual-arts': ['icons-disciplines', 461, 460], 'icon-performing-arts': ['icons-disciplines', 460, 454], 'icon-rhythmic-arts': ['icons-disciplines', 318, 503], 'icon-musical-arts': ['icons-disciplines', 399, 463], 'icon-gardening-arts': ['icons-disciplines', 483, 440],
  'icon-culinary-arts': ['icons-disciplines', 454, 460], 'icon-poetic-arts': ['icons-disciplines', 426, 293], 'icon-textile-arts': ['icons-disciplines', 507, 507], 'icon-cinematic-arts': ['icons-disciplines', 418, 489], 'icon-digital-arts': ['icons-disciplines', 554, 375],
  'brushstroke-orange': ['textures', 980, 618], 'brushstroke-teal': ['textures', 894, 581],
  'winged-hearts-cluster': ['illustrations', 864, 864], 'winged-heart-1': ['illustrations', 481, 373], 'winged-heart-2': ['illustrations', 519, 199], 'winged-heart-3': ['illustrations', 431, 191], 'winged-heart-4': ['illustrations', 492, 199],
  'palette-shape-white': ['shapes', 3450, 1706], 'arrow-lavender-left': ['shapes', 1547, 1164],
};
['visual', 'performing', 'rhythmic', 'musical', 'gardening', 'culinary', 'poetic', 'cinematic', 'textile'].forEach(k => { BUILTIN['label-' + k + '-arts'] = ['labels', 292, 104]; });
BUILTIN['label-digital-arts'] = ['labels', 603, 104];
export { DEFAULT_GUIDE };

/* the guide in force: the newest published version, else the built-in default */
export function currentGuide(lib){
  const pub = ((lib && lib.guides) || []).filter(g => g.status === 'published').sort((a, b) => b.version_no - a.version_no)[0];
  /* the built-in campaign palette and directions stay available under an older published guide */
  return pub ? {guide: Object.assign({}, DEFAULT_GUIDE, pub.guide, {colors: Object.assign({}, DEFAULT_GUIDE.colors, (pub.guide || {}).colors), directions: Object.assign({}, DEFAULT_GUIDE.directions, (pub.guide || {}).directions)}), id: pub.id, version: pub.version_no} : {guide: DEFAULT_GUIDE, id: null, version: 0};
}
export const assetSrc = a => (a && a.path ? {bucket: 'brand', path: a.path} : null);
/* key → {key, src, w, h}: an active library asset with that key, else the built-in file */
export function assetResolver(lib){
  const byKey = new Map();
  ((lib && lib.assets) || []).filter(a => (a.status || 'active') === 'active' && a.key).forEach(a => { const cur = byKey.get(a.key); if (!cur || String(a.created_at) > String(cur.created_at)) byKey.set(a.key, a); });
  return key => {
    const a = byKey.get(key);
    if (a && !a.identifiable) return {key, src: assetSrc(a), w: a.width, h: a.height, id: a.id};
    const b = BUILTIN[key]; if (b) return {key, src: '/brand/' + b[0] + '/' + key + '.png', w: b[1], h: b[2]};
    return null;
  };
}

const sha256 = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).map(b => b.toString(16).padStart(2, '0')).join('');
const MIME = {pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml'};
const extOf = p => String(p).split('.').pop().toLowerCase();
const uuid = () => crypto.randomUUID();

/* Import the starter brand kit (a ZIP with manifest.json, originals/, previews/, assets/). Safe to run again:
 * documents, testimonials and projects are matched by key, assets by their SHA-256. */
export async function importKit(file, api, lib, onStep){
  const step = t => onStep && onStep(t);
  const JSZip = (await import('jszip')).default;
  step('Opening the kit…');
  const zip = await JSZip.loadAsync(file);
  const mf = zip.file('manifest.json'); if (!mf) throw {message: 'This file is not an ABG brand kit (manifest.json is missing).'};
  const man = JSON.parse(await mf.async('string'));
  const have = {docs: new Map((lib.documents || []).map(d => [d.key, d])), shas: new Map((lib.assets || []).filter(a => a.sha256).map(a => [a.sha256, a])), tes: new Set((lib.testimonials || []).map(t => t.key)), proj: new Set((lib.projects || []).map(p => p.key))};
  const counts = {documents: 0, assets: 0, testimonials: 0, projects: 0, guide: 0, skipped: 0};
  const docId = {};
  for (const d of man.documents || []) {
    if (have.docs.has(d.key)) { docId[d.key] = have.docs.get(d.key).id; counts.skipped++; continue; }
    const id = uuid(); docId[d.key] = id;
    const files = [];
    for (const f of [].concat(d.file || [])) {
      step('Uploading ' + f.split('/').pop() + '…');
      const zf = zip.file(f); if (!zf) continue; const bytes = await zf.async('uint8array');
      const path = 'documents/' + d.key + '/' + f.split('/').pop().replace(/[^\w.\- ]+/g, '').replace(/\s+/g, '-');
      await api.upload(path, bytes, MIME[extOf(f)] || 'application/octet-stream');
      files.push({path, name: f.split('/').pop(), mime: MIME[extOf(f)], size: bytes.length, sha256: await sha256(bytes)});
    }
    const previews = [];
    for (const p of d.previews || []) { const zf = zip.file(p); if (!zf) continue; const path = 'documents/' + d.key + '/previews/' + p.split('/').pop(); await api.upload(path, await zf.async('uint8array'), 'image/jpeg'); previews.push(path); }
    await api.insert('brand_documents', [{id, key: d.key, status: 'active', title: d.title, role: d.role || 'other', purpose: d.purpose, year: d.year, files, previews, pages: d.pages, analysis: {strengths: d.strengths || [], cautions: d.cautions || []}, preferred_for: Object.entries((man.guide || {}).preferences || {}).filter(([, v]) => (v.references || [])[0] === d.key).map(([k]) => k)}]);
    counts.documents++;
  }
  const assetIdByKey = {};
  const list = man.assets || [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (have.shas.has(a.sha256)) { assetIdByKey[a.key] = have.shas.get(a.sha256).id; counts.skipped++; continue; }
    step('Adding assets (' + (i + 1) + ' of ' + list.length + ')…');
    const zf = zip.file(a.file); if (!zf) continue;
    const bytes = await zf.async('uint8array');
    const path = 'assets/' + a.category + '/' + a.key + '.' + extOf(a.file);
    await api.upload(path, bytes, MIME[extOf(a.file)]);
    const id = uuid(); assetIdByKey[a.key] = id;
    await api.insert('brand_assets', [{id, key: a.key, title: a.title, category: a.category, path, mime: MIME[extOf(a.file)], width: a.width, height: a.height, transparent: !!a.transparent, sha256: a.sha256,
      document_id: docId[a.source_doc] || null, page: typeof a.page === 'number' ? a.page : null, tags: a.tags || [], program: a.program || null, color: a.color || null, people: a.people || null,
      identifiable: !!a.identifiable, minors: !!a.minors, consent: a.consent || 'unknown', permitted_uses: a.permitted_uses || [], flag: a.flag || null, status: 'active'}]);
    counts.assets++;
  }
  const tes = (man.testimonials || []).filter(t => !have.tes.has(t.key)).map(t => ({key: t.key, quote: t.quote, speaker: t.speaker, descriptor: t.descriptor || null, highlights: t.highlights || [], document_id: docId[t.source_doc] || null, page: t.page || null, minor: !!t.minor, photo_asset_id: t.photo ? (assetIdByKey[t.photo] || null) : null, approved_for_reuse: false, status: 'active', notes: t.also_in ? 'Also in ' + t.also_in : null}));
  if (tes.length) { step('Adding testimonials…'); await api.insert('brand_testimonials', tes); counts.testimonials = tes.length; }
  const proj = (man.projects || []).filter(p => !have.proj.has(p.key)).map(p => ({key: p.key, name: p.name, year: p.year, artist: p.artist, size: p.size, budget: p.budget, materials: p.materials, location: p.location, partner: p.partner, program: 'LA Street Art Initiative', description: p.description, photo_asset_id: assetIdByKey[p.photo] || null, document_id: docId[p.source_doc] || null, page: p.page || null, verified: false, status: 'active', flag: p.flag || null}));
  if (proj.length) { step('Adding project facts…'); await api.insert('brand_projects', proj); counts.projects = proj.length; }
  if (!(lib.guides || []).length && man.guide) { step('Publishing the brand guide…'); await api.insert('brand_guides', [{version_no: 1, guide: Object.assign({}, man.guide, {facts: man.facts || []}), notes: 'From the starter brand kit (five reference sets from Kyle).', status: 'published'}]); counts.guide = 1; }
  return counts;
}

/* Look at a new reference: page images, text, fonts, colors and figures. Optional AI notes on what it does well. */
export async function analyzeDocument(file, opts){
  const o = opts || {};
  const out = {pages: 0, previews: [], colors: [], fonts: [], text: '', facts: []};
  const isPdf = /pdf$/i.test(file.type) || /\.pdf$/i.test(file.name);
  const canvases = [];
  if (isPdf) {
    const {pdfDoc} = await import('../materials/engine.js');
    const doc = await pdfDoc(new Uint8Array(await file.arrayBuffer()));
    out.pages = doc.numPages;
    const fonts = new Set(); let text = '';
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent(); tc.items.forEach(it => { text += it.str + (it.hasEOL ? '\n' : ' '); }); Object.values(tc.styles || {}).forEach(s => s.fontFamily && fonts.add(s.fontFamily));
      try { const ops = await page.getOperatorList(); /* font names from the page's font objects */ ops.fnArray.forEach((fn, k) => { if (fn === 37 /* setFont */) { const f = page.commonObjs.has(ops.argsArray[k][0]) ? page.commonObjs.get(ops.argsArray[k][0]) : null; if (f && f.name) fonts.add(String(f.name).replace(/^[A-Z]{6}\+/, '')); } }); } catch (e) {}
      if (i <= 40) { const v1 = page.getViewport({scale: 1}); const vp = page.getViewport({scale: 1000 / Math.max(v1.width, v1.height)}); const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height); await page.render({canvasContext: c.getContext('2d'), viewport: vp}).promise; canvases.push(c); }
    }
    await doc.destroy();
    out.text = text.replace(/[ \t]+/g, ' ').slice(0, 60000); out.fonts = [...fonts].filter(f => !/^g_d\d|^[a-z]+_?\d+$/i.test(f)).slice(0, 20);
  } else {
    const bmp = await createImageBitmap(file); const c = document.createElement('canvas'); const k = Math.min(1, 1000 / Math.max(bmp.width, bmp.height)); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); canvases.push(c); out.pages = 1;
  }
  for (const c of canvases) out.previews.push(await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82)));
  out.colors = dominantColors(canvases);
  out.facts = findFigures(out.text);
  if (o.sample && out.text) {
    try {
      const ai = await o.sample.json(`This is the text of a reference document from Arts Bridging the Gap (ABG), a Los Angeles youth arts nonprofit. It will be stored in ABG's brand library to guide future materials.
Title: ${JSON.stringify(o.title || file.name)}
Text (may be partial): ${JSON.stringify(out.text.slice(0, 20000))}
Fonts found: ${out.fonts.join(', ') || 'unknown'}. Main colors: ${out.colors.map(c => c.hex).join(', ')}.

Reply with JSON only: {"role": "editorial|story|promo|donor|foundation|other", "purpose": "<one sentence>", "strengths": ["<what to learn from it, up to 6>"], "cautions": ["<outdated facts, inconsistencies or readability problems, up to 6>"], "phrases": ["<recurring ABG phrases worth keeping, copied exactly, up to 6>"]}`, {modelTier: 'quick'});
      if (ai && typeof ai === 'object') out.ai = {role: ai.role, purpose: String(ai.purpose || '').slice(0, 300), strengths: (ai.strengths || []).map(String).slice(0, 6), cautions: (ai.cautions || []).map(String).slice(0, 6), phrases: (ai.phrases || []).map(String).filter(p => out.text.includes(p)).slice(0, 6)};
    } catch (e) { out.aiError = true; }
  }
  return out;
}
/* simple color quantization over the page images; near-white, near-black and near-gray pixels are counted apart */
export function dominantColors(canvases, n){
  const buckets = new Map();
  canvases.slice(0, 20).forEach(c => { const g = c.getContext('2d'); const d = g.getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4 * 7) { const r = d[i], gg = d[i + 1], b = d[i + 2]; const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); if (mx - mn < 18) continue; const k = (r >> 4) << 8 | (gg >> 4) << 4 | (b >> 4); const v = buckets.get(k) || [0, 0, 0, 0]; v[0] += r; v[1] += gg; v[2] += b; v[3]++; buckets.set(k, v); } });
  const list = [...buckets.values()].sort((a, b) => b[3] - a[3]);
  const out = [];
  for (const v of list) { const c = [v[0] / v[3], v[1] / v[3], v[2] / v[3]].map(Math.round); if (out.every(o => Math.abs(o.rgb[0] - c[0]) + Math.abs(o.rgb[1] - c[1]) + Math.abs(o.rgb[2] - c[2]) > 60)) out.push({rgb: c, hex: '#' + c.map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase(), share: v[3]}); if (out.length >= (n || 8)) break; }
  const tot = out.reduce((a, b) => a + b.share, 0) || 1; out.forEach(o => { o.share = Math.round(o.share / tot * 100); });
  return out;
}
/* figures worth checking against the Content Bank: numbers next to impact words */
export function findFigures(text){
  const out = []; const re = /([\d][\d,.]*\+?%?)\s+([a-zA-Z][^.\n]{0,60}?(mural|youth|young people|students|classes|programs?|sites|artists|partners|schools|served|poverty|wellbeing|budget|gardens?))/gi;
  let m; while ((m = re.exec(text || '')) && out.length < 30) out.push({value: m[1], context: (m[1] + ' ' + m[2]).replace(/\s+/g, ' ').trim()});
  return out;
}
