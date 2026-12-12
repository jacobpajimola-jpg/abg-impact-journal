/* Material Builder interface: the creation screen ("What would you like to create?"), the editing studio (canvas,
 * minimal toolbar, outline, AI refinement, sources, checks, versions) and Brand & Resources (official website,
 * reference documents, program knowledge, brand guidelines, media library, design references). */
import { TYPES, VARIANT_LABELS, ACCENTS, PAPERS, paletteOf, HEADINGS, PRESETS, CATEGORY_RULES, SOURCE_CLASSES, normalizeDoc, normalizeSection, applyOps, createHistory, getField, fieldKind, newId, clone, SCHEMA } from './schema.js';
import { layoutDoc, statNum } from './layout.js';
import { checkDoc, blocking } from './qa.js';
import { faceKey } from '../creative/type.js';
import { pathD, DIRECTIONS, DIRECTION_THEMES, DEFAULT_DIRECTION } from './art.js';
import { placeImage } from '../creative/place.js';
import { buildKnowledge, syncSite, syncDue, KIND_LABEL, SITE } from './site.js';
import { retrieve, interpret } from './knowledge.js';
import { refinePrompt, checkOps, condensePrompt, longestSections, fromLegacy } from './compose.js';
import { generate, measurer, settle, allowedForDoc, exportTypesetter, enforcePages } from './pipeline.js';
import { pageMap, fitPages, requestedCount } from './pages.js';
import { gather, assetUse } from '../creative/brief.js';
import { storyUse } from '../materials/content.js';
import { currentGuide, assetResolver, assetSrc } from '../brand/library.js';
import { retrieveReferences, activeRefs } from '../creative/references.js';
import { wantsResearch, urlsIn, researchRequest, runResearch, addResearch, citationOps } from './research.js';
/* the Sources panel separates ABG's own evidence from outside research */
const SOURCE_GROUPS = [
  {key: 'journal', label: 'ABG metrics and stories', has: s => s.kind === 'journal' || s.cls === 'internal'},
  {key: 'abg', label: 'ABG website, documents and brand', has: s => s.kind !== 'web' && s.kind !== 'journal' && s.cls !== 'internal' && s.cls !== 'user'},
  {key: 'web', label: 'External research', has: s => s.kind === 'web'},
  {key: 'staff', label: 'Written by staff', has: s => s.cls === 'user'},
];

const CAT_LABEL = {one_pager: 'One-Pager', impact_report: 'Impact Report', partnership_packet: 'Partnership Packet', slide_deck: 'Slide Deck'};
const EXAMPLES = [
  'Create a one-page document for Malibu Elementary teachers introducing ABG’s programs, explaining their classroom relevance and showing teachers how they can get involved.',
  'A donor-facing impact report on the past year, with verified outcomes and one approved story.',
  'A partnership packet for a potential school partner in Hollywood.',
  'An eight-slide deck introducing ABG to a corporate volunteer team.',
];
/* the four material types, each with its own color and mark */
const CAT_CARDS = [
  {id: 'impact_report', label: 'Impact Report', icon: 'bars', tone: 'turquoise', desc: 'Outcomes, stories and figures'},
  {id: 'partnership_packet', label: 'Partnership Packet', icon: 'briefcase', tone: 'magenta', desc: 'For a school, sponsor or partner'},
  {id: 'slide_deck', label: 'Slide Deck', icon: 'present', tone: 'blue', desc: 'For a meeting, pitch or talk'},
  {id: 'one_pager', label: 'One-Pager', icon: 'file', tone: 'orange', desc: 'One compelling page'},
];
/* a quick reading of the description while it's typed: the type and page count it names (empty when it names
   neither; the pipeline then decides, with Claude when available) */
function detectFromText(text){
  const t = String(text || '').toLowerCase(); if (t.trim().length < 8) return {cat: '', pages: 0};
  const has = (...w) => w.some(x => t.includes(x));
  const b = interpret(text, {});
  const named = has('slide', 'deck', 'presentation', 'powerpoint', 'pitch', 'one-pager', 'one pager', 'one-page', 'one page', 'single page', 'flyer', 'handout', 'leave-behind', 'fact sheet', 'packet', 'proposal', 'partnership', 'sponsor', 'partner with', 'prospectus', 'corporate', 'report', 'annual', 'year in review', 'impact summary', 'impact update');
  return {cat: named ? b.category : '', pages: b.category === 'one_pager' ? 1 : (b.pagesExplicit ? b.pages : 0)};
}
const ago = iso => { if (!iso) return 'never'; const d = (Date.now() - Date.parse(iso)) / 864e5; return d < 1 / 24 ? 'just now' : d < 1 ? Math.round(d * 24) + ' h ago' : Math.round(d) + ' day' + (Math.round(d) === 1 ? '' : 's') + ' ago'; };
const srcKey = s => typeof s === 'string' ? s : JSON.stringify(s || '');

export function createStudioUI(ui){
  const {html, useState, useEffect, useMemo, useRef, useCallback, useApp, Icon, Pill, Field, SheetHead, ConfirmSheet, fmtDate, asStr, trunc, h, CR, BR, EX, MK} = ui;
  const useLib = CR.useLib; const apiFor = CR.apiFor; const saveBlob = CR.saveBlob;
  const me = () => String((window.__platform && window.__platform.email) || '').toLowerCase();

  /* ---------- website knowledge store (shared by the Studio and Brand & Resources) ---------- */
  const store = {rows: null, sync: null, media: null, state: 'idle', error: '', subs: new Set(), running: false, progress: '', autoTried: false};
  const emit = () => store.subs.forEach(f => f({}));
  async function loadSite(api, force){
    if (!api || !api.sitePages) { store.state = 'missing'; emit(); return; }
    if (store.state === 'loading' || (store.state === 'ready' && !force)) return;
    store.state = 'loading'; emit();
    try { const [rows, sync, media] = await Promise.all([api.sitePages(), api.siteSync(), api.siteMedia()]); Object.assign(store, {rows, sync, media, state: 'ready', error: ''}); }
    catch (e) { store.state = /not set up/i.test(e.message || '') ? 'missing' : 'error'; store.error = e.message || 'Could not load the website knowledge.'; }
    emit();
  }
  async function runSync(api, by){
    if (store.running) return;
    store.running = true; store.progress = 'Starting…'; emit();
    try {
      const sum = await syncSite({fetchSite: (op, url) => api.siteFetch(op, url), makeDoc: html0 => new DOMParser().parseFromString(html0, 'text/html'), by, delay: window.__siteDelay != null ? window.__siteDelay : 900,
        store: {pages: () => api.sitePages(), putPage: row => api.sitePut(row), putSync: patch => api.siteSyncPut(patch)}, onStep: t => { store.progress = t; emit(); }});
      /* photos found on the site start as "needs review" */
      const rows = await api.sitePages(); const known = new Set((store.media || []).map(m => m.src));
      const kb = buildKnowledge(rows, store.sync || {});
      for (const m of kb.media) if (!known.has(m.src)) { try { await api.siteMediaPut({src: m.src, page_url: m.page, alt: m.alt, program: m.program, status: 'review'}); } catch (e) {} }
      store.progress = ''; store.lastSummary = sum;
    } catch (e) { store.progress = ''; store.error = e.message || 'The website could not be read.'; }
    store.running = false; store.state = 'idle'; await loadSite(api, true);
  }
  function useSite(){
    const app = useApp(); const api = app.brand && app.brand.api; const [, tick] = useState(0);
    useEffect(() => { const f = () => tick(n => n + 1); store.subs.add(f); loadSite(api); return () => store.subs.delete(f); }, [api]);
    /* weekly by default: whoever opens the Studio when the copy is due refreshes it in the background */
    useEffect(() => { if (store.state === 'ready' && !store.autoTried && !store.running && syncDue(store.sync) && app.caps && app.caps.status === 'ready' && !window.__noAutoSync) { store.autoTried = true; runSync(api, me()); } }, [store.state]);
    const kb = useMemo(() => store.rows ? buildKnowledge(store.rows, store.sync || {}) : null, [store.rows, store.sync]);
    return {state: store.state, error: store.error, rows: store.rows || [], sync: store.sync, media: store.media || [], kb, running: store.running, progress: store.progress, lastSummary: store.lastSummary,
      refresh: () => runSync(api, me()), reload: () => loadSite(api, true), api};
  }

  /* ---------- shared pieces ---------- */
  function brandFor(lib){ const asset = assetResolver(lib); return {asset, guide: currentGuide(lib).guide}; }
  function journalFor(app, lib, period){
    try { return gather(Object.assign({}, app, {h}), {assets: lib.assets || [], testimonials: lib.testimonials || [], projects: lib.projects || [], assetSrc}, {channel: 'print', period: period || null, focus: {programs: [], keywords: [], projects: []}, category: 'impact_report'}); }
    catch (e) { return {stats: [], quotes: [], stories: [], photos: [], conflicts: []}; }
  }
  /* image cache for the canvas: natural sizes for exact placement, object URLs for private files */
  const imgCache = new Map();
  function useImages(pages, api){
    const [, tick] = useState(0);
    useEffect(() => {
      let alive = true;
      (pages || []).forEach(p => p.els.forEach(e => {
        if (e.type !== 'image') return; const k = srcKey(e.src); if (imgCache.has(k)) return;
        imgCache.set(k, {loading: true});
        (async () => {
          let url;
          if (typeof e.src === 'string') url = e.src;
          else if (e.src && e.src.bucket === 'brand') url = URL.createObjectURL(new Blob([await api.brandFile(e.src.path)]));
          else if (e.src && e.src.bucket) url = URL.createObjectURL(new Blob([await api.materialFile(e.src.path)]));
          const im = new Image(); im.crossOrigin = 'anonymous';
          await new Promise((res, rej) => { im.onload = res; im.onerror = rej; im.src = url; });
          imgCache.set(k, {url, w: im.naturalWidth, h: im.naturalHeight});
        })().catch(err => { imgCache.set(k, {error: true}); console.warn('Studio image not loaded', k.slice(0, 160), err && (err.message || err.type || String(err))); }).finally(() => { if (alive) tick(n => n + 1); });
      }));
      return () => { alive = false; };
    }, [pages]);
    return imgCache;
  }
  const imageErrors = () => new Set([...imgCache.entries()].filter(([, v]) => v.error).map(([k]) => k));

  /* ---------- the canvas: the laid-out pages drawn as SVG from the same elements the PDF uses ---------- */
  function TextEl({e, ts}){
    const L = ts.layout(e); const lh = L.size * L.lineHeight;
    let y0 = e.y; const va = e.valign || 'top'; if (e.h != null && va !== 'top') y0 = e.y + (va === 'middle' ? (e.h - L.height) / 2 : e.h - L.height);
    const asc = ts.ascent(e.font, e.weight, L.size);
    return html`<g opacity=${e.opacity == null ? 1 : e.opacity}>${L.lines.map((ln, i) => {
      let x = e.x; const al = e.align || 'left'; if (al === 'center') x = e.x + (e.w - ln.w) / 2; else if (al === 'right') x = e.x + e.w - ln.w;
      const base = y0 + asc + i * lh; let cx = x;
      return html`<text key=${i} y=${base} fontSize=${L.size} xmlSpace="preserve" letterSpacing=${e.letterSpacing || 0} ...${e.outline ? {stroke: e.outline.color, strokeWidth: e.outline.width * 2, paintOrder: 'stroke', strokeLinejoin: 'round'} : {}}>${ln.segs.map((sg, j) => { const run = L.runs[sg.ri] || {}; const fam = 'csf-' + faceKey(run.face || e.font, run.weight || e.weight); const xx = cx; cx += sg.w; return sg.space ? null : html`<tspan key=${j} x=${xx} fontFamily=${fam} fill=${run.color || e.color || '#000'}>${(e.upper ? sg.text.toUpperCase() : sg.text)}</tspan>`; })}</text>`;
    })}</g>`;
  }
  function slantPath(e){ return 'M' + e.x + ',' + (e.y + e.h * 0.24) + ' L' + (e.x + e.w) + ',' + e.y + ' L' + (e.x + e.w - Math.min(e.h * 0.9, e.w * 0.03 + e.h * 0.4)) + ',' + (e.y + e.h) + ' L' + e.x + ',' + (e.y + e.h) + ' Z'; }
  function PageSvg({page, pi, ts, images, sel, hover, boxes, onPick, onDbl, onHover, editing, bare}){
    const id = 'pg' + pi;
    /* bare: a picture of the page (thumbnails, the full-screen preview) with nothing to select */
    return html`<svg className=${bare ? 'sd-page-pic' : 'sd-page'} viewBox=${'0 0 ' + page.w + ' ' + page.h} role=${bare ? null : 'img'} aria-hidden=${bare ? 'true' : null} aria-label=${bare ? null : 'Page ' + (pi + 1)} data-page=${bare ? null : pi} onMouseLeave=${() => onHover && onHover(null)}>
      <rect x="0" y="0" width=${page.w} height=${page.h} fill=${page.bg || '#FFFFFF'} />
      ${page.els.map((e, i) => {
        const pick = ev => { ev.stopPropagation(); onPick && onPick(e, ev); };
        const dbl = ev => { ev.stopPropagation(); onDbl && onDbl(e); };
        const over = () => onHover && onHover(e.sec || null);
        const common = bare ? {key: e.id || i} : {key: e.id || i, 'data-sec': e.sec || null, 'data-field': e.field || null, 'data-role': e.role, onClick: pick, onDoubleClick: dbl, onMouseEnter: over, className: e.sec ? 'sd-el' : null};
        if (e.type === 'text') { if (editing && editing.sec === e.sec && editing.field === e.field) return null; return html`<g ...${common}><rect x=${e.x} y=${e.y} width=${e.w} height=${Math.max(e.h || 0, 4)} fill="transparent" /><${TextEl} e=${e} ts=${ts} /></g>`; }
        if (e.type === 'rect' && e.role === 'placeholder') return html`<g ...${common}><rect x=${e.x} y=${e.y} width=${e.w} height=${e.h} fill=${e.fill || '#EEE'} stroke="#B9B2A6" strokeDasharray="5 4" /><text x=${e.x + e.w / 2} y=${e.y + e.h / 2 + 4} textAnchor="middle" fontSize=${Math.min(12, e.h / 3)} fill="#55525C" fontFamily="csf-lato-700">${e.placeholderText || 'Placeholder'}</text></g>`;
        if (e.type === 'rect') return e.slant ? html`<path ...${common} d=${slantPath(e)} fill=${e.fill} opacity=${e.opacity == null ? 1 : e.opacity} />` : html`<rect ...${common} x=${e.x} y=${e.y} width=${e.w} height=${e.h} rx=${e.radius || 0} fill=${e.fill || 'none'} stroke=${e.stroke || 'none'} strokeWidth=${e.strokeWidth || 0} opacity=${e.opacity == null ? 1 : e.opacity} />`;
        if (e.type === 'path') return html`<path key=${e.id || i} d=${pathD(e.pts) + (e.closed ? ' Z' : '')} fill=${e.fill || 'none'} stroke=${e.stroke || 'none'} strokeWidth=${e.width || 1} strokeLinecap="round" strokeLinejoin="round" opacity=${e.opacity == null ? 1 : e.opacity} pointerEvents="none" aria-hidden="true" />`;
        if (e.type === 'ellipse') return html`<ellipse ...${common} cx=${e.x + e.w / 2} cy=${e.y + e.h / 2} rx=${e.w / 2} ry=${e.h / 2} fill=${e.fill || 'none'} />`;
        if (e.type === 'line') return html`<line key=${e.id || i} x1=${e.x1} y1=${e.y1} x2=${e.x2} y2=${e.y2} stroke=${e.color} strokeWidth=${e.width || 1} />`;
        if (e.type === 'image') {
          const im = images.get(srcKey(e.src)) || {}; const cid = id + 'c' + i;
          if (!im.url) return html`<rect ...${common} x=${e.x} y=${e.y} width=${e.w} height=${e.h} fill=${im.error ? '#FBE3E3' : '#F1EFEA'} />`;
          const pl = placeImage(e, im.w || e.w, im.h || e.h);
          return html`<g ...${common}><clipPath id=${cid}><rect x=${e.x} y=${e.y} width=${e.w} height=${e.h} rx=${e.radius || 0} /></clipPath><image href=${im.url} x=${pl.x} y=${pl.y} width=${pl.w} height=${pl.h} clipPath=${'url(#' + cid + ')'} preserveAspectRatio="none" opacity=${e.opacity == null ? 1 : e.opacity} />${e.role === 'photo' && e.permission === 'review' ? html`<rect x=${e.x} y=${e.y} width=${e.w} height=${e.h} fill="none" stroke="#C0392B" strokeWidth="3" strokeDasharray="6 4" />` : null}</g>`;
        }
        return null;
      })}
      ${(boxes || []).filter(b => b.page === pi && (b.sec === sel || b.sec === hover)).map((b, i) => html`<rect key=${'sel' + i} className=${b.sec === sel ? 'sd-selbox' : 'sd-hoverbox'} x=${Math.max(1, b.x - 4)} y=${Math.max(1, b.y - 4)} width=${Math.min(page.w - 2, b.w + 8)} height=${b.h + 8} fill="none" pointerEvents="none" />`)}
    </svg>`;
  }

  /* a saved Studio document's first page, laid out by the same engine as the editor and the exports (Home, Library) */
  function DocPreview({row}){
    const app = useApp(); const lib = useLib();
    const [ts, setTs] = useState(null);
    useEffect(() => { let on = true; measurer().then(t => { if (on) setTs(t); }).catch(() => {}); return () => { on = false; }; }, []);
    const raw = row && row.composition && row.composition.doc;
    const doc = useMemo(() => { try { return raw ? normalizeDoc(raw) : null; } catch (e) { return null; } }, [raw]);
    const brand = useMemo(() => brandFor(lib), [lib.assets, lib.guides]);
    const pages = useMemo(() => { if (!ts || !doc) return null; try { const p = layoutDoc(doc, ts, brand, {auto: false}).pages[0]; return p ? [p] : null; } catch (e) { return null; } }, [ts, doc, brand]);
    const images = useImages(pages, app.brand && app.brand.api);
    if (!pages) return html`<span className="doc-pv doc-pv-wait" aria-hidden="true"></span>`;
    return html`<span className="doc-pv" aria-hidden="true"><${PageSvg} page=${pages[0]} pi=${0} ts=${ts} images=${images} /></span>`;
  }

  /* ---------- saving: drafts autosave; versions are structured documents ---------- */
  async function saveVersion(app, row, doc, kind, note){
    const api = app.brand.api;
    const n = ((row.composition || {}).versionCount || 0) + 1;
    try { await api.versionAdd({material_id: row.id, n, doc, kind, note: note || null, created_by: me()}); }
    catch (e) {
      /* without the versions table, the last 25 versions are kept inside the material itself */
      const list = ((row.composition || {}).versions || []).concat([{n, doc, kind, note, at: new Date().toISOString(), by: me()}]).slice(-25);
      row.composition = Object.assign({}, row.composition, {versions: list});
    }
    row.composition = Object.assign({}, row.composition, {versionCount: n});
    await api.update('creative_materials', row.id, {composition: row.composition});
    return n;
  }
  async function loadVersions(app, row){
    try { return await app.brand.api.versions(row.id); } catch (e) { return ((row.composition || {}).versions || []).slice().reverse().map(v => Object.assign({id: 'local-' + v.n, created_at: v.at, created_by: v.by}, v)); }
  }
  function rowFor(doc, checks, extra){
    return Object.assign({title: asStr(doc.title).slice(0, 200) || CAT_LABEL[doc.category], request: doc.request || null, brief: {category: doc.category, audience: doc.audienceId || 'general', audienceText: doc.audience || '', purpose: doc.purpose || '', pages: doc.settings.maxPages, editor: SCHEMA},
      direction: 'editorial', format: doc.format, seed: 1, copy: {}, sources: {document: Object.values(doc.sources || {}).map(s => ({id: s.id, kind: s.kind, cls: s.cls, label: s.label, url: s.url})), references: (doc.meta && doc.meta.references) || []},
      composition: {schema: SCHEMA, doc}, checks: checks.map(c => ({level: c.level, code: c.code, text: c.text})), output: {files: []}}, extra || {});
  }

  /* ================= Material Builder: "What would you like to create?" ================= */
  function StudioHome({params}){
    const app = useApp(); const {caps, nav, showToast, openSheet, isAdmin} = app; const lib = useLib(); const site = useSite();
    const p = params || {};
    /* from the library: regenerate (same request, latest knowledge) or duplicate and adapt (another audience) */
    const src = p.from || p.adapt ? (lib.creative || []).find(x => x.id === (p.from || p.adapt)) : null;
    const srcCat = src ? ((src.brief || {}).category || ((src.composition || {}).doc || {}).category || '') : '';
    const fromBrief = b => { if (!b || b.storyIds) return (b && b.instructions) || ''; const PL = {py: 'this program year', lpy: 'last program year', '3m': 'the past 3 months', '6m': 'the past 6 months', '12m': 'the past 12 months', ytd: 'this year'}; const progs = ((b.focus || {}).programs || []); return ['Create an impact report' + (progs.length ? ' about ' + progs.join(' and ') : '') + (b.period && typeof b.period === 'object' && b.period.label ? ' covering ' + b.period.label : b.period && PL[b.period] ? ' covering ' + PL[b.period] : '') + '.', b.instructions || ''].filter(Boolean).join(' '); };
    const [request, setRequest] = useState(p.request || fromBrief(p.brief) || (src && src.request) || '');
    const [cat, setCat] = useState(p.category || (['one_pager', 'impact_report', 'partnership_packet', 'slide_deck'].includes(srcCat) ? srcCat : ''));
    const [adv, setAdv] = useState(!!p.adapt);
    const [aud, setAud] = useState(''); const [pages, setPages] = useState(0); const [preset, setPreset] = useState('');
    /* creative direction: optional, ABG Signature unless staff choose otherwise (remembered on this device) */
    const [dir, setDirRaw] = useState(() => { try { const v = localStorage.getItem('abg-studio-direction'); return DIRECTIONS[v] ? v : DEFAULT_DIRECTION; } catch (e) { return DEFAULT_DIRECTION; } });
    const setDir = v => { setDirRaw(v); try { localStorage.setItem('abg-studio-direction', v); } catch (e) {} };
    useEffect(() => { if (p.from && p.keep && src) nav('creative', {id: src.id}); }, [src && src.id]);
    const legacyCount = ((app.mat && app.mat.model && app.mat.model.families) || []).filter(f => f.status === 'active').length;
    const [refs, setRefs] = useState([]);
    const [researchOn, setResearchOn] = useState(p.research === '1' || !!(app.aiSettings && app.aiSettings.research_default));
    const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
    const [steps, setSteps] = useState([]);
    const brandReady = app.brand && app.brand.state === 'ready';
    const recent = (lib.creative || []).filter(x => x.status !== 'archived').slice(0, 6);
    async function create(){
      if (!asStr(request) && !(p.adapt && src)) return; setErr('');
      if (p.adapt && !aud) { setErr('Choose the audience to adapt it for.'); return; }
      try {
        const guide = currentGuide(lib).guide; const brand = brandFor(lib);
        const AUDL = {schools: 'schools and teachers', individual_donors: 'individual donors', major_donors: 'major donors', foundations: 'foundations', corporate: 'corporate partners', community: 'community councils', artists: 'artists and volunteers', general: 'general audiences'};
        const hint = {category: cat || undefined, audience: aud || undefined, audienceText: p.adapt && aud ? AUDL[aud] : undefined, period: p.brief && p.brief.period && typeof p.brief.period === 'object' ? p.brief.period : undefined, pages: pages || undefined, direction: dir, storyIds: p.brief && p.brief.storyIds};
        const loadImg = (await import('../creative/engine.js')).imageLoader(apiFor(app));
        const ctx = {caps, guide, site: site.kb, journalFor: b => journalFor(app, lib, b.period), media: site.media, brand, photoOk: src => loadImg(src),
          refsFor: async b => retrieveReferences({brief: Object.assign({focus: {programs: [], keywords: [], projects: []}}, b, {refs: refs.map(id => ({id, use: 'all'}))}), docs: lib.documents || [], api: (app.brand && app.brand.api) || {chunks: async () => []}, picks: refs.map(id => ({id, use: 'all'}))})};
        const wantRes = caps.sample && wantsResearch(request, researchOn);
        if (wantRes) ctx.research = (b, step) => runResearch(caps.sample, researchRequest({instruction: asStr(request), brief: b, mission: site.kb && site.kb.org && site.kb.org.mission, names: (app.stories || []).map(s => s.alias).filter(Boolean), urls: urlsIn(request)}), ev => step(ev.text));
        const req = asStr(request) || (src ? 'A ' + (CAT_LABEL[srcCat] || 'material').toLowerCase() + ' like “' + src.title + '”' : '');
        setSteps([]); const seenSteps = [];
        const out = await generate(req, hint, ctx, t => { setBusy(t); seenSteps.push(t); setSteps(seenSteps.slice(-6)); });
        let doc = out.doc;
        if (preset) doc = applyOps(doc, [{op: 'theme', theme: {preset}}], {}).doc;
        doc.meta = Object.assign({}, doc.meta, {notes: out.notes, steps: out.steps, siteUpdatedAt: site.kb ? site.kb.updatedAt : null, references: ((out.retrieval.refs || {}).used || []).map(u => ({id: u.id, title: u.title, uses: u.uses, why: u.why, period: u.period})), refConflicts: (out.retrieval.refs || {}).conflicts || [], adaptedFrom: p.adapt || null, regeneratedFrom: p.from || null});
        setBusy('Opening the editor…');
        if (brandReady) {
          const id = crypto.randomUUID();
          const row = Object.assign({id, status: 'draft', history: [{at: new Date().toISOString(), by: me(), action: 'created', note: p.adapt ? 'Adapted from “' + (src ? src.title : '') + '”' : p.from ? 'Regenerated from “' + (src ? src.title : '') + '”' : undefined}], created_by: me(), regenerated_from: src ? src.id : null}, rowFor(doc, out.checks));
          await app.brand.api.save('creative_materials', row);
          await saveVersion(app, row, doc, 'generated', 'First version from the request');
          await app.brand.reload();
          nav('creative', {id, fresh: 1});
        } else { window.__studioUnsaved = {doc, checks: out.checks}; nav('creative', {id: 'unsaved'}); }
      } catch (e) { console.error(e); setErr(e.message || 'The material couldn’t be made. Try again.'); }
      setBusy('');
    }
    const kb = site.kb;
    /* what the Studio reads from the description as it's typed (the same rules the pipeline starts from) */
    const seen = useMemo(() => detectFromText(request), [request]);
    const effCat = cat || seen.cat; const effPages = pages || seen.pages;
    const unit = effCat === 'slide_deck' ? 'slides' : 'pages';
    const lenText = effCat === 'one_pager' ? '1 page' : effPages ? effPages + ' ' + unit + (pages ? '' : ' (from your description)') : 'Automatic';
    const srcText = ['ABG website', 'Impact Journal', 'brand library'].concat(refs.length ? [refs.length + ' reference' + (refs.length === 1 ? '' : 's')] : [], researchOn || (asStr(request) && wantsResearch(request, false)) ? ['web research'] : []).join(' + ');
    return html`<div className="sd-home">
      <section className="sd-create" aria-labelledby="sd-create-h">
        <header className="sd-hero"><p className="sd-crumb"><span>Material Builder</span></p>
          <h1 id="sd-create-h" className="sd-h1">What would you like to create?</h1>
          <p className="sd-lede">Describe it in your own words. The Builder gathers what ABG knows, writes and designs a first draft, and you refine it in conversation.</p></header>
        ${p.adapt && src ? html`<p className="notice small" id="sd-adapting"><strong>Adapting “${src.title}”.</strong> Choose the new audience; the Studio makes a new draft for them from current knowledge. The original stays as it is.</p>` : null}
        ${p.from && !p.keep && src ? html`<p className="notice small"><strong>Regenerating “${src.title}”</strong> with the latest website, Impact Journal and brand information. The original stays as it is.</p>` : null}
        ${p.brief && p.brief.storyIds && p.brief.storyIds.length ? (() => {
          /* the story chosen from the Impact Journal, with exactly what may go into the material */
          const st = (app.stories || []).find(x => x.id === p.brief.storyIds[0]);
          if (!st) return html`<p className="notice small" id="cs-story-pick">Features the story you chose from the Story Library. Only its approved content is used.</p>`;
          const u = storyUse(h, st, 'print'); const ev = (h.externalEvidence(st) || []).filter(e => e.status !== 'future'); const all = (st.evidence || []).filter(e => e.status !== 'future');
          const q = (st.quotes || []).filter(x => x.approved).length; const name = h.externalName(st);
          return html`<div className=${'sd-story-pick' + (u.allowed ? '' : ' blocked')} id="cs-story-pick"><p className="sd-sp-k">From the Impact Journal</p><p className="sd-sp-t"><strong>${st.title}</strong>${st.program ? html` · <span>${st.program}</span>` : null}</p>
            ${u.allowed ? html`<ul className="sd-sp-list small"><li>Approved story narrative</li><li>${ev.length} outcome${ev.length === 1 ? '' : 's'} that may be shared${all.length > ev.length ? ' (' + (all.length - ev.length) + ' unconfirmed or sensitive left out)' : ''}</li><li>${q} approved quote${q === 1 ? '' : 's'}</li><li>${name ? 'Named as “' + name + '”' : 'No name: publication permission isn’t documented'}</li></ul>
              <p className="small muted">Impact figures come from Impact Insights with its own counting rules. Nothing to copy and paste.</p>`
              : html`<p className="small warn-note">This story can’t go into outside materials yet: ${u.blocks.join('; ')}. The material will be made without it.</p>`}</div>`; })() : null}
        <div className="sd-describe">
          <label htmlFor="sd-request" className="sd-describe-h">Describe your material</label>
          <textarea id="sd-request" className="sd-request" rows="4" placeholder=${EXAMPLES[0]} value=${request} onChange=${e => setRequest(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) create(); }}></textarea>
          <div className="sd-describe-foot">
            <button type="button" className="sd-attach" id="sd-refs" onClick=${() => openSheet(close => html`<${CR.RefPickerSheet} picks=${refs.map(id => ({id, use: 'all'}))} onSave=${pk => { setRefs(pk.map(x => x.id)); close(); }} close=${close} />`)}><${Icon} name="link" size=${17} /> ${refs.length ? refs.length + ' reference' + (refs.length === 1 ? '' : 's') + ' chosen' : 'Add a reference'}</button>
            <button type="button" className="link-btn small" id="sd-upload-ref" onClick=${() => nav('materials', {tab: 'resources', sub: 'references'})}>Upload a new reference</button>
            <button type="button" className=${'sd-research' + (researchOn ? ' on' : '')} id="sd-research-new" aria-pressed=${researchOn} title="Research searches the web for outside evidence (studies, statistics) and cites it. It never searches student names or journal content. About 1¢ a search." onClick=${() => setResearchOn(v => !v)}><${Icon} name="globe" size=${17} /> ${researchOn ? 'Research on' : 'Research off'}</button>
            ${asStr(request) && !cat ? html`<span className="sd-detect small" id="sd-detect" role="status">${seen.cat ? html`Reads as a <strong>${CAT_LABEL[seen.cat]}</strong>${seen.pages && seen.cat !== 'one_pager' ? html`, <strong>${seen.pages} ${seen.cat === 'slide_deck' ? 'slides' : 'pages'}</strong>` : null}` : 'The Studio will choose the type from your description'}</span>` : null}
          </div>
        </div>
        <h2 className="sd-q">Type <small>Optional · worked out from your description</small></h2>
        <div className="sd-chips sd-cats" role="group" aria-label="Material type (optional: the Studio works it out from your description)">${CAT_CARDS.map(c => { const on = cat === c.id; const guess = !cat && seen.cat === c.id && asStr(request);
          return html`<button key=${c.id} type="button" className=${'chip sd-cat sd-cat-' + c.tone + (on ? ' on' : '') + (guess ? ' guess' : '')} aria-pressed=${on} onClick=${() => setCat(on ? '' : c.id)}>
            <span className="sd-cat-ic"><${Icon} name=${c.icon} size=${26} /></span><strong>${c.label}</strong><small>${c.desc}</small>
            ${on ? html`<span className="sd-cat-tick" aria-hidden="true"><${Icon} name="check" size=${14} /></span>` : guess ? html`<span className="sd-cat-guess">Detected</span>` : null}</button>`; })}</div>
        <div className="sd-dirs" role="radiogroup" aria-label="Creative direction (optional)" id="sd-dirs">
          <p className="sd-dirs-h">Creative direction <small>Optional · ABG Signature unless you choose another</small></p>
          ${Object.entries(DIRECTIONS).map(([k, d]) => html`<button key=${k} type="button" role="radio" id=${'sd-dir-' + k} aria-checked=${dir === k} className=${'sd-dir-card' + (dir === k ? ' on' : '')} onClick=${() => setDir(k)}>
            <${ui.MK.DirectionPreview} dir=${k} /><span><strong>${d.label}</strong><small>${d.desc}</small></span></button>`)}
        </div>
        <dl className="sd-summary" aria-label="What the Studio will make">
          <div><dt>Creative style</dt><dd>${DIRECTIONS[dir].label}</dd></div>
          <div><dt>Length</dt><dd><select className="sd-len-sel" id="sd-len" aria-label="Length" value=${pages} onChange=${e => setPages(+e.target.value)} disabled=${effCat === 'one_pager'}><option value="0">${effCat === 'one_pager' ? '1 page' : seen.pages ? seen.pages + ' ' + unit + ' (from your description)' : 'Automatic'}</option>${effCat === 'one_pager' ? null : (effCat === 'slide_deck' ? [3, 4, 5, 6, 7, 8, 9, 10, 12, 15] : [2, 3, 4, 5, 6, 7, 8, 10, 12]).map(n => html`<option key=${n} value=${n}>${n} ${unit}</option>`)}</select></dd></div>
          <div><dt>Sources</dt><dd>${srcText}</dd></div>
        </dl>
        <div className="sd-create-foot">
          <p className="sd-promise small">Custom-designed. On brand.<br />Built from ABG’s stories and impact.</p>
          <div className="sd-create-opts"><button type="button" className="link-btn small" id="sd-adv" aria-expanded=${adv} onClick=${() => setAdv(a => !a)}>${adv ? 'Fewer' : 'More'} options</button></div>
          <button className="btn btn-primary sd-go" id="sd-create" disabled=${(!asStr(request) && !(p.adapt && src)) || !!busy} onClick=${create}>Create material <${Icon} name="arrow" size=${18} /></button>
        </div>
        ${adv ? html`<div className="sd-adv">
          <label className="small">Audience<select className="select select-sm" id="sd-aud" value=${aud} onChange=${e => setAud(e.target.value)}><option value="">${p.adapt ? 'Choose an audience' : 'Work it out from the request'}</option>${[['schools', 'Schools and teachers'], ['individual_donors', 'Individual donors'], ['major_donors', 'Major donors'], ['foundations', 'Foundations'], ['corporate', 'Corporate partners'], ['community', 'Community councils'], ['artists', 'Artists and volunteers'], ['general', 'General audiences']].map(([v, l]) => html`<option key=${v} value=${v}>${l}</option>`)}</select></label>
          <label className="small">Design reference<select className="select select-sm" id="sd-preset" value=${preset} onChange=${e => setPreset(e.target.value)}><option value="">Automatic (follows the creative direction)</option>${Object.entries(PRESETS).map(([k, v]) => html`<option key=${k} value=${k}>${v.label}</option>`)}</select></label>
        </div>` : null}
        ${busy ? html`<div className="sd-busy-wrap" role="status" id="sd-busy">${steps.length > 1 ? html`<ul className="sd-steps">${steps.slice(0, -1).map((x, k) => html`<li key=${k}><${Icon} name="check" size=${14} /> ${x}</li>`)}</ul>` : null}<div className="mt-busy sd-busy"><span className="mt-spin" aria-hidden="true"></span><span>${busy}</span></div></div>` : null}
        ${err ? html`<p className="error">${err}</p>` : null}
        ${!caps.sample ? html`<p className="small notice">Claude isn’t available here, so the Studio assembles drafts from ABG’s own words (website, Impact Journal and Brand Library) without rewriting them.</p>` : null}
        ${legacyCount ? html`<p className="small muted">Need an uploaded or Canva design instead? <button className="link-btn" onClick=${() => nav('builder', {})}>Use an uploaded template</button></p>` : null}
        ${!brandReady ? html`<p className="small notice">Drafts can’t be saved until the Brand Library is set up on the server. You can still create, edit and export.</p>` : null}
      </section>
      ${!request ? html`<section className="sd-examples"><h3 className="sd-small-h">Try one of these</h3>${EXAMPLES.map((x, i) => html`<button key=${i} type="button" className="sd-example" onClick=${() => setRequest(x)}><${Icon} name="spark" size=${16} /><span>${x}</span></button>`)}</section>` : null}
      <section className="sd-knows" aria-label="What the Studio knows">
        <div><${Icon} name="globe" size=${18} /><span><strong>Official website</strong><small>${site.state === 'missing' ? 'Not set up yet' : kb && kb.pages.length ? kb.pages.length + ' pages · ' + kb.programs.filter(x => !x.notIndexed).length + ' programs · read ' + ago(site.sync && site.sync.last_ok_at) : site.running ? 'Reading the website…' : 'Not read yet'}</small></span></div>
        <div><${Icon} name="openbook" size=${18} /><span><strong>Impact Journal</strong><small>Verified figures and approved stories, used only when they fit</small></span></div>
        <div><${Icon} name="books" size=${18} /><span><strong>Reference documents</strong><small>${activeRefs(lib.documents || []).length} uploaded</small></span></div>
        <div><${Icon} name="palette" size=${18} /><span><strong>Brand Library</strong><small>Logo, fonts, colors and approved photos</small></span></div>
        <button className="link-btn small" onClick=${() => nav('materials', {tab: 'resources'})}>Brand & Resources →</button>
      </section>
      ${recent.length ? html`<section className="sd-recent"><div className="row-between"><h3 className="sd-small-h">Recent materials</h3><button className="link-btn small" onClick=${() => nav('materials', {tab: 'library'})}>Content Library →</button></div>
        <ul>${recent.map(x => html`<li key=${x.id}><button type="button" onClick=${() => nav('creative', {id: x.id})}><strong>${x.title}</strong><small>${CAT_LABEL[(x.brief || {}).category] || 'Material'} · ${(x.status || 'draft').replace('_', ' ')} · ${fmtDate(x.updated_at || x.created_at)}</small></button></li>`)}</ul></section>` : null}
    </div>`;
  }

  /* ================= the editing studio ================= */
  function StudioEditor({id, autoExport}){
    const app = useApp(); const {caps, nav, showToast, openSheet, isAdmin} = app; const lib = useLib(); const site = useSite();
    const unsaved = id === 'unsaved' ? window.__studioUnsaved : null;
    const row0 = unsaved ? null : (lib.creative || []).find(x => x.id === id);
    const legacy = row0 && !(row0.composition && row0.composition.doc);
    const brand = useMemo(() => brandFor(lib), [lib.assets, lib.guides]);
    const rowRef = useRef(row0 ? clone(row0) : null);
    const [doc, setDoc] = useState(() => row0 && row0.composition && row0.composition.doc ? normalizeDoc(row0.composition.doc) : unsaved ? unsaved.doc : null);
    const [ts, setTs] = useState(null);
    /* opened straight from an address (bookmark, reload): the library loads after the first render */
    useEffect(() => { if (!doc && row0 && row0.composition && row0.composition.doc) { rowRef.current = clone(row0); setDoc(normalizeDoc(row0.composition.doc)); } }, [row0 && row0.id]);
    const [laid, setLaid] = useState(null); const [checks, setChecks] = useState([]);
    const [sel, setSel] = useState(null); const [field, setField] = useState(null); const [hover, setHover] = useState(null);
    const [editing, setEditing] = useState(null);
    const [zoom, setZoom] = useState(0); /* 0 = fit width */
    const [panel, setPanel] = useState('ai'); const [side, setSide] = useState(true);
    /* the page in view (thumbnails, page navigation, "current page" refinements) and the full-screen preview */
    const [curPage, setCurPage] = useState(0); const [preview, setPreview] = useState(null);
    const [target, setTarget] = useState('auto');
    const [saveState, setSaveState] = useState('saved');
    const [aiText, setAiText] = useState(''); const [aiBusy, setAiBusy] = useState(''); const [aiResult, setAiResult] = useState(null);
    /* v1.7: one conversation per material, kept with it; research is off unless staff turn it on or ask for it */
    const [chat, setChat] = useState(() => ((rowRef.current && rowRef.current.composition) || {}).chat || []);
    const [researchOn, setResearchOn] = useState(!!(app.aiSettings && app.aiSettings.research_default));
    const [liveSteps, setLiveSteps] = useState([]);
    const chatEnd = useRef(null);
    useEffect(() => { if (chatEnd.current && chatEnd.current.scrollIntoView) chatEnd.current.scrollIntoView({block: 'end'}); }, [chat.length, liveSteps.length, aiBusy]);
    const [busy, setBusy] = useState('');
    const [versions, setVersions] = useState(null);
    const hist = useRef(createHistory()); const [, bump] = useState(0);
    const saveTimer = useRef(null); const canvasRef = useRef(null); const [cw, setCw] = useState(800);
    const readOnly = !!(rowRef.current && rowRef.current.status !== 'draft');
    const images = useImages(laid && laid.pages, apiFor(app));
    useEffect(() => { measurer().then(setTs); }, []);
    useEffect(() => { const el = canvasRef.current; if (!el || !window.ResizeObserver) return; const ro = new ResizeObserver(() => setCw(el.clientWidth)); ro.observe(el); setCw(el.clientWidth); return () => ro.disconnect(); }, [canvasRef.current]);
    /* reflow and check after every change */
    /* Impact Journal stories a material draws on are checked again every time: a story that is no longer approved
       (or was removed) blocks export until its content is taken out */
    const journalChecks = d => Object.values(d.sources || {}).filter(x => x.kind === 'journal' && /^story:/.test(x.ref || '')).map(x => {
      const st = (app.stories || []).find(y => y.id === x.ref.slice(6)); const u = st ? storyUse(h, st, 'print') : null;
      if (st && u.allowed) return null;
      const sec = d.sections.find(z => (z.sources || []).includes(x.id));
      return {level: 'error', code: 'permission', sec: sec ? sec.id : null, text: st ? 'The Impact Journal story “' + st.title + '” can’t be used outside ABG any more (' + (u.blocks[0] || 'not approved') + '). Remove what this material took from it, or re-approve the story, before exporting.' : 'A source story (' + x.label.replace(/^Impact Journal story: /, '') + ') is no longer in the Impact Journal. Remove what this material took from it before exporting.'};
    }).filter(Boolean);
    useEffect(() => { if (!ts || !doc) return; const l = layoutDoc(doc, ts, brand, {auto: false}); const ck = checkDoc(doc, l, {ts, allowed: allowedForDoc(doc), imageErrors: imageErrors(), external: true}).concat(journalChecks(doc)); setLaid(l); setChecks(ck);
      /* for quality checks in the browser: what the editor shows (this material only, never stored elsewhere) */
      window.__abgStudio = {id, doc, pages: l.pages.length, checks: ck, pageOf: pageMap(l), fill: l.fill}; }, [doc, ts, brand, images.size, app.stories]);
    const keyRef = useRef(null); const preEdit = useRef(null); const [menu, setMenu] = useState(false); const xpRef = useRef(null);
    /* the Export menu closes on an outside click or Escape (focus back on its button), and its first choice takes focus */
    useEffect(() => {
      if (!menu) return;
      const down = e => { if (xpRef.current && !xpRef.current.contains(e.target)) setMenu(false); };
      const key = e => { if (e.key === 'Escape') { setMenu(false); const b = document.getElementById('sd-export'); if (b) b.focus(); } };
      const t = setTimeout(() => { const f = xpRef.current && xpRef.current.querySelector('[role="menu"] button:not(:disabled)'); if (f) f.focus({preventScroll: true}); }, 0);
      document.addEventListener('mousedown', down); document.addEventListener('keydown', key);
      return () => { clearTimeout(t); document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
    }, [menu]);
    const xpKeys = e => { const items = [...e.currentTarget.querySelectorAll('button:not(:disabled)')]; const i = items.indexOf(document.activeElement); let j = -1; if (e.key === 'ArrowDown') j = (i + 1) % items.length; else if (e.key === 'ArrowUp') j = (i - 1 + items.length) % items.length; if (j >= 0) { e.preventDefault(); items[j].focus(); } };
    /* opened from the Content Library with an export already chosen (runs once, when the pages are laid out) */
    const autoRan = useRef(false); const exportRef = useRef(null);
    useEffect(() => { if (!autoExport || autoRan.current || !laid || !ts || !exportRef.current) return; autoRan.current = true; try { history.replaceState(history.state, '', location.href.replace(/([?&])export=[^&]*&?/, '$1').replace(/[?&]$/, '')); } catch (e) {} exportRef.current(autoExport); }, [autoExport, laid, ts]);
    useEffect(() => { const k = e => keyRef.current && keyRef.current(e); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
    /* the page in view follows scrolling */
    useEffect(() => {
      if (!laid || !window.IntersectionObserver) return;
      const vis = new Map();
      const io = new IntersectionObserver(es => { es.forEach(e => vis.set(+e.target.dataset.pi, e.intersectionRatio)); let best = -1, br = 0; vis.forEach((r, i) => { if (r > br + 0.001) { br = r; best = i; } }); if (best >= 0) setCurPage(best); }, {threshold: [0, 0.25, 0.5, 0.75, 1]});
      document.querySelectorAll('.sd-pagewrap[data-pi]').forEach(el => io.observe(el));
      return () => io.disconnect();
    }, [laid && laid.pages.length, zoom]);
    /* leaving full screen (Esc) closes the preview */
    useEffect(() => { const f = () => { if (!document.fullscreenElement) setPreview(null); }; document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
    if (legacy) return html`<${LegacyBridge} row=${row0} />`;
    if (!doc) return html`<div className="view">${app.brand && app.brand.state !== 'ready' ? html`<div className="skeleton mt-skel"></div>` : html`<div className="empty"><h3>This material isn’t in the library</h3><button className="btn btn-primary" onClick=${() => nav('materials', {tab: 'studio'})}>Material Builder</button></div>`}</div>`;

    const secById = sid => doc.sections.find(s => s.id === sid);
    const selSec = sel ? secById(sel) : null;
    function persist(d, chk){
      if (!rowRef.current || readOnly) return;
      setSaveState('unsaved'); clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(async () => {
        setSaveState('saving');
        try { const r = rowRef.current; r.composition = Object.assign({}, r.composition, {schema: SCHEMA, doc: d}); const patch = {composition: r.composition, title: asStr(d.title).slice(0, 200) || 'Untitled', checks: (chk || []).map(c => ({level: c.level, code: c.code, text: c.text})), output: Object.assign({}, r.output, {stale: true})}; await app.brand.api.update('creative_materials', r.id, patch); const cached = (lib.creative || []).find(x => x.id === r.id); if (cached) Object.assign(cached, patch); setSaveState('saved'); }
        catch (e) { setSaveState('error'); showToast(e.message || 'Couldn’t save.'); }
      }, window.__saveDelay != null ? window.__saveDelay : 1200);
    }
    /* every change goes through operations: undoable, saved, reflowed and checked */
    function change(ops, label, opts){
      if (readOnly) { showToast('This material is approved and preserved. Make an editable copy to change it.'); return null; }
      const o = opts || {};
      const res = applyOps(doc, ops, {by: o.by || 'user', scope: o.scope, protect: o.protect});
      if (!res.changes.length) return res;
      if (!o.coalesce) hist.current.push(doc, label);
      let next = res.doc;
      /* overflow caused by this change: correct it automatically (its own undo step) */
      if (ts && o.autofix !== false && laid && !laid.overflow) { const l = layoutDoc(next, ts, brand, {auto: true}); if (l.fixes.length && !l.overflow) { hist.current.push(next, label + ' (layout)'); next = applyOps(next, l.fixes, {}).doc; showToast('Adjusted the layout to fit: ' + l.steps.join('; ') + '. Undo to keep it as it was.'); } }
      /* a planned document that now runs past its page count: plan the page breaks again (no content changes) */
      if (ts && o.autofix !== false && next.category !== 'one_pager' && next.settings.pages && next.format !== 'slide') { const l = layoutDoc(next, ts, brand, {auto: false}); if (l.pages.length > next.settings.pages) { const f = fitPages(next, ts, brand, next.settings.pages); if (f.pages <= l.pages.length) next = f.doc; } }
      setDoc(next); persist(next, checks); bump(n => n + 1);
      return res;
    }
    const undo = () => { const p = hist.current.undo(doc); if (p) { setDoc(p.doc); persist(p.doc, checks); bump(n => n + 1); setAiResult(null); } };
    const redo = () => { const p = hist.current.redo(doc); if (p) { setDoc(p.doc); persist(p.doc, checks); bump(n => n + 1); } };
    keyRef.current = e => { if (preview != null) { if (e.key === 'Escape') closePreview(); else if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); setPreview(x => Math.min((laid ? laid.pages.length : 1) - 1, x + 1)); } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); setPreview(x => Math.max(0, x - 1)); } return; } if (editing || /input|textarea|select/i.test((e.target && e.target.tagName) || '')) return; const mod = e.metaKey || e.ctrlKey; if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); } else if (e.key === 'Escape') { setSel(null); setField(null); } };

    /* ---- direct editing ---- */
    const startEdit = (sid, f) => { if (readOnly) return; const s = secById(sid); if (!s || !f) return; const kind = fieldKind(s.type, f); if (!['line', 'title', 'para', 'stat'].includes(kind) && !(f === 'items' && s.type === 'partners')) return; setSel(sid); setField(f); preEdit.current = laid; setEditing({sec: sid, field: f, start: true}); };
    const onPick = (e) => { if (!e.sec) { setSel(null); setField(null); return; } setSel(e.sec); setField(e.field || null); if (e.type === 'image' || e.role === 'placeholder' && e.field) setField(e.field); };
    const onDbl = e => { if (e.type === 'text' && e.field) startEdit(e.sec, e.field); else if ((e.type === 'image' && e.role === 'photo') || (e.role === 'placeholder' && e.field)) replacePhoto(e.sec, e.field); };
    const editValue = editing ? (() => { const s = secById(editing.sec); if (!s) return ''; if (editing.field === 'items' && s.type === 'partners') return (s.fields.items || []).map(i => i.name).join('\n'); return getField(s, editing.field) || ''; })() : '';
    const setEditValue = v => { const s = secById(editing.sec); if (!s) return; const first = editing.start; setEditing(Object.assign({}, editing, {start: false}));
      if (editing.field === 'items' && s.type === 'partners') change([{op: 'items', section: s.id, items: v.split('\n').map(x => x.trim()).filter(Boolean).map(name => ({name}))}], 'Edit partners', {coalesce: !first, autofix: false});
      else change([{op: 'set', section: s.id, field: editing.field, value: v}], 'Edit text', {coalesce: !first, autofix: false}); };
    const endEdit = () => { setEditing(null); if (ts && preEdit.current && !preEdit.current.overflow) { const l = layoutDoc(doc, ts, brand, {auto: true}); if (l.fixes.length && !l.overflow) { change(l.fixes, 'Fit after edit', {by: 'auto', autofix: false}); showToast('Adjusted the layout to fit: ' + l.steps.join('; ') + '. Undo to keep it as it was.'); } } preEdit.current = null; };

    /* ---- section actions ---- */
    const move = (sid, d) => { const i = doc.sections.findIndex(s => s.id === sid); const to = i + d; if (to < 0 || to >= doc.sections.length) return; change([{op: 'move', section: sid, to}], 'Move section'); };
    const dup = sid => change([{op: 'duplicate', section: sid}], 'Duplicate section');
    const del = sid => { change([{op: 'remove', section: sid}], 'Remove section'); setSel(null); };
    const setVariant = (sid, v) => change([{op: 'variant', section: sid, variant: v}], 'Change layout', {autofix: false});
    const cycleLayout = () => { if (selSec) { const vs = TYPES[selSec.type].variants; setVariant(selSec.id, vs[(vs.indexOf(selSec.variant) + 1) % vs.length]); return; } keepContentChangeDesign(); };
    const keepContentChangeDesign = () => { const order = Object.keys(PRESETS); const cur = doc.theme.preset || 'impact_report'; const next = order[(order.indexOf(cur) + 1) % order.length];
      const ops = [{op: 'theme', theme: {preset: next}}].concat(doc.sections.filter(s => !(s.edited || {}).__variant && TYPES[s.type].variants.length > 1).map((s, i) => { const vs = TYPES[s.type].variants; return {op: 'variant', section: s.id, variant: vs[(vs.indexOf(s.variant) + 1 + (i % 2)) % vs.length]}; }));
      change(ops, 'New design, same content'); };
    const addSection = after => openSheet(close => html`<${AddSectionSheet} close=${close} onAdd=${type => { close(); const sec = blankSection(type); change([{op: 'add', after: after || (doc.sections.length ? doc.sections[doc.sections.length - 1].id : undefined), section: sec}], 'Add section'); setSel(null); }} />`);
    function blankSection(type){ const t = TYPES[type]; const f = {}; if (t.fields.title) f.title = 'New ' + t.label.toLowerCase(); if (t.fields.body) f.body = 'Write the text here.'; if (typeof t.fields.items === 'object') f.items = [{}, {}].map((x, i) => Object.fromEntries(Object.keys(t.fields.items).map(k => [k, k === 'value' ? '' : (k === 'name' || k === 'title' ? 'Item ' + (i + 1) : '')]))).map(it => Object.fromEntries(Object.entries(it).filter(([, v]) => v))); if (type === 'quote') f.text = 'Paste an approved quotation here.'; return {type, fields: f}; }
    const replacePhoto = (sid, fieldPath) => openSheet(close => html`<${MediaPickerSheet} close=${close} onPick=${ph => { close(); change([{op: 'set', section: sid, field: fieldPath || 'photo', value: ph}], 'Replace photo'); }} />`);
    const design = () => openSheet(close => html`<${DesignSheet} close=${close} doc=${doc} onTheme=${t => change([{op: 'theme', theme: t}], 'Design')} onSettings=${st => change([{op: 'settings', settings: st}], 'Page settings')} />`);

    /* ABG knowledge for a change to this document */
    const retrievalFor = instruction => { const brief = Object.assign(interpret(doc.request || instruction, {category: doc.category, audience: doc.audienceId, audienceText: doc.audience}), {request: instruction + ' ' + (doc.request || ''), purpose: doc.purpose}); return retrieve({brief, site: site.kb, journal: journalFor(app, lib), refs: null, guide: brand.guide, media: site.media}); };
    /* change the page (slide) count: add or condense content and balance the pages, holding the new count */
    async function setLength(n){
      if (!ts || !n || n === doc.settings.pages && laid && laid.pages.length === n) return;
      setAiBusy('Planning ' + n + (doc.format === 'slide' ? ' slides' : ' pages') + '…'); setAiResult(null);
      try {
        const r = retrievalFor('More about ABG programs, impact and ways to get involved');
        const start = applyOps(doc, [{op: 'pages', count: n}], {}).doc;
        const f = await enforcePages(start, {ts, brand, sample: caps.sample, r, onStep: setAiBusy});
        hist.current.push(doc, 'Length: ' + n); setDoc(f.doc); persist(f.doc, checks); bump(x => x + 1);
        if (rowRef.current) saveVersion(app, rowRef.current, f.doc, 'edit', 'Length set to ' + n).catch(() => {});
        setAiResult({summary: f.ok ? 'Now ' + n + (doc.format === 'slide' ? ' slides.' : ' pages.') : 'Set to ' + n + ', but it has ' + f.pages + '.', changes: [], notes: f.steps.concat(f.notes), undoable: true});
      } catch (e) { showToast(e.message || 'The length couldn’t be changed.'); }
      setAiBusy('');
    }
    /* ---- AI refinement: targeted (selected section) or document-wide ---- */
    async function refine(instruction, scopeId, opts){
      if (!asStr(instruction)) return null;
      const o = opts || {}; const asked = instruction;
      /* a refinement aimed at one page: Claude is told which sections are on it, and changes elsewhere are dropped */
      if (o.pageSecs && o.pageSecs.length) instruction = 'Change only page ' + o.page + ' (the sections ' + o.pageSecs.map(id => '"' + id + '"').join(', ') + '); leave every section on the other pages exactly as it is. ' + instruction;
      /* aimed at one element of the selected section */
      if (scopeId && o.field) instruction = 'Change only the ' + o.field + ' of this section. ' + instruction;
      if (!caps.sample) { showToast('Claude isn’t available here. Edit the text directly, or use the layout and design controls.'); return null; }
      /* "this photo", "this section": staff mean the one they're looking at, so ask them to select it rather than guess */
      if (!scopeId && /\bthis (photo|photograph|picture|image|section|quote|paragraph|headline)\b/i.test(instruction)) { const out = {summary: 'Select it on the page first (click it once), then ask again. Without a selection, the change would apply to the whole document.', changes: [], notes: []}; setAiResult(out); return out; }
      setAiBusy('Working on “' + trunc(asked, 50) + '”…'); setAiResult(null);
      try {
        const r = retrievalFor(instruction);
        if (o.onStep) o.onStep('Reviewed ABG’s website, Impact Journal and brand');
        const webIds = o.research ? addResearch(r, o.research, doc.sources) : [];
        const raw = await caps.sample.json(refinePrompt(doc, instruction, scopeId, r, laid ? pageMap(laid) : null, laid ? laid.pages.length : null, {chat: o.chat}), {feature: 'chat'});
        const res = checkOps(raw, doc, scopeId, r);
        if (o.pageSecs && o.pageSecs.length) { const keep = new Set(o.pageSecs); const orig = new Map(doc.sections.map(x => [x.id, x])); res.doc = Object.assign({}, res.doc, {sections: res.doc.sections.map(x => orig.has(x.id) && !keep.has(x.id) ? orig.get(x.id) : x)}); res.changes = res.changes.filter(c => !c.section || keep.has(c.section) || !orig.has(c.section)); }
        if (!res.changes.length && !(!scopeId && requestedCount(instruction, laid ? laid.pages.length : 0))) { const out = {summary: res.summary || 'No change was made.', changes: [], notes: res.notes}; setAiResult(out); setAiBusy(''); return out; }
        /* new sources the change relies on travel with the document */
        const used = new Set(res.doc.sections.flatMap(s => s.sources)); const next = clone(res.doc); used.forEach(sid => { if (!next.sources[sid] && r.sources[sid]) next.sources[sid] = r.sources[sid]; });
        res.changes.forEach(c => { const s = next.sections.find(x => x.id === c.section); if (s) s.ai = 'Changed by Claude: ' + trunc(asked, 120); });
        hist.current.push(doc, 'AI: ' + trunc(asked, 40));
        let final = next; let fitNotes = [];
        /* a length stated in the instruction is held even if the proposed changes didn't set it */
        const wantN = !scopeId && final.category !== 'one_pager' ? requestedCount(instruction, laid ? laid.pages.length : final.settings.pages) : 0;
        if (wantN && final.settings.pages !== wantN) final = applyOps(final, [{op: 'pages', count: wantN}], {}).doc;
        /* a document-wide change can change the page structure: plan the pages again and hold the page count;
           a change to one section only reflows */
        if (ts && !scopeId && !(o.pageSecs && o.pageSecs.length) && final.category !== 'one_pager') { setAiBusy('Balancing the pages…'); const f = await enforcePages(final, {ts, brand, sample: caps.sample, r, onStep: setAiBusy}); final = f.doc; fitNotes = f.notes; }
        else if (ts) { const l = layoutDoc(final, ts, brand, {auto: true}); if (l.fixes.length) final = applyOps(final, l.fixes, {}).doc; }
        if (o.onStep && fitNotes !== undefined && ts && !scopeId && final.category !== 'one_pager') o.onStep('Balanced the ' + unit + 's');
        /* outside research the material now cites gets its source notes (kept in step with every change) */
        const cites = citationOps(final); if (cites.length) final = applyOps(final, cites, {}).doc;
        const usedWeb = webIds.filter(id => final.sections.some(x => (x.sources || []).includes(id)));
        setDoc(final); persist(final, checks); bump(n => n + 1);
        let version = null;
        if (rowRef.current) { try { version = await saveVersion(app, rowRef.current, final, 'ai', 'Claude: ' + trunc(asked, 120)); } catch (e) {} }
        if (o.onStep) o.onStep('Saved' + (version ? ' as version ' + version : ''));
        const out = {summary: res.summary, changes: res.changes, notes: res.notes.concat(fitNotes), undoable: true, version, webUsed: usedWeb.length};
        setAiResult(out); setAiText('');
        setAiBusy(''); return out;
      } catch (e) { const out = {summary: e && e.code === 'budget_reached' ? e.message : 'That didn’t work: ' + ((e && e.message) || 'try again.'), changes: [], notes: [], error: true}; setAiResult(out); setAiBusy(''); return out; }
    }

    /* ---- the conversation: each message becomes research (when asked for), edits, a version and a reply ---- */
    const saveChat = list => { const row = rowRef.current; if (!row || readOnly) return; row.composition = Object.assign({}, row.composition, {chat: list.slice(-80)}); app.brand.api.update('creative_materials', row.id, {composition: row.composition}).catch(() => {}); };
    async function chatTurn(text, scope){
      const t = asStr(text); if (!t || aiBusy || readOnly) return;
      const sc = scope || {};
      const userMsg = {id: newId('m'), role: 'user', text: t, scope: sc.label || 'Whole document', at: new Date().toISOString(), by: me()};
      const history = chat.filter(m => !m.error).map(m => ({role: m.role, text: m.role === 'user' ? m.text : m.text + (m.changes && m.changes.length ? ' (' + m.changes.join('; ') + ')' : '')}));
      let list = chat.concat([userMsg]); setChat(list); saveChat(list); setAiText('');
      const steps = []; const step = x => { steps.push(x); setLiveSteps(steps.slice()); };
      setLiveSteps([]);
      let research = null; let researchNote = '';
      if (wantsResearch(t, researchOn)) {
        setAiBusy('Researching…');
        try {
          const req = researchRequest({instruction: t, doc, mission: site.kb && site.kb.org && site.kb.org.mission, names: (lib.stories || []).map(s => s.name).concat((app.stories || []).map(s => s.alias)).filter(Boolean), urls: urlsIn(t)});
          research = await runResearch(caps.sample, req, ev => step(ev.text));
          step('Kept ' + research.findings.length + ' finding' + (research.findings.length === 1 ? '' : 's') + ' from ' + new Set(research.findings.map(f => f.url)).size + ' source' + (new Set(research.findings.map(f => f.url)).size === 1 ? '' : 's'));
          if (research.unavailable.length) researchNote = research.unavailable.join(' ');
        } catch (e) {
          step(e.code === 'budget_reached' ? 'Research stopped: this month’s AI budget is used up' : 'Research couldn’t run: ' + ((e && e.message) || 'unavailable'));
          if (e.code === 'budget_reached') { const m = {id: newId('m'), role: 'assistant', text: e.message, steps: steps.slice(), at: new Date().toISOString(), error: true}; list = list.concat([m]); setChat(list); saveChat(list); setLiveSteps([]); setAiBusy(''); return; }
        }
      }
      const res = await refine(t, sc.id || null, Object.assign({}, sc.opts || {}, {chat: history, research, onStep: step}));
      const out = res || {summary: 'No change was made.', changes: [], notes: []};
      if (out.changes && out.changes.length) steps.splice(Math.max(0, steps.length - 1), 0, 'Changed ' + out.changes.length + ' thing' + (out.changes.length === 1 ? '' : 's'));
      const msg = {id: newId('m'), role: 'assistant', text: out.summary || 'Done.', changes: (out.changes || []).map(c => c.label).slice(0, 12), notes: (out.notes || []).concat(researchNote ? [researchNote] : []).slice(0, 6), steps: steps.slice(), version: out.version || null, research: research ? research.findings.map(f => ({title: f.title, publisher: f.publisher, url: f.url})) : [], at: new Date().toISOString(), error: !!out.error, undoable: !!out.undoable};
      list = list.concat([msg]); setChat(list); saveChat(list); setLiveSteps([]);
    }
    async function fixOverflow(how){
      if (how === 'convert') { change([{op: 'settings', settings: {allowMore: true, maxPages: 2}}], 'Allow a second page', {autofix: false}); showToast('This one-pager may now run to two pages.'); return; }
      if (how === 'more_pages') { setLength((doc.settings.pages || doc.settings.maxPages) + 1); return; }
      if (!caps.sample) { if (!ts) return; const l = layoutDoc(doc, ts, brand, {auto: true, trim: true}); if (l.fixes.length) { change(l.fixes, 'Condense', {by: 'auto', autofix: false}); showToast(l.overflow ? 'Shortened what could be shortened; it still needs more room. Remove a section or allow another page.' : 'Shortened the longest passages to fit.'); } else showToast('Nothing more can be shortened automatically. Remove a section or allow another page.'); return; }
      setAiBusy('Condensing the wordiest sections without changing facts…');
      try { const raw = await caps.sample.json(condensePrompt(doc, longestSections(doc, 3))); const res = checkOps(raw, doc, null, null); if (res.changes.length) { hist.current.push(doc, 'Condense'); setDoc(res.doc); persist(res.doc, checks); bump(n => n + 1); setAiResult({summary: 'Condensed ' + res.changes.length + ' passage' + (res.changes.length === 1 ? '' : 's') + ' to fit.', changes: res.changes, notes: res.notes, undoable: true}); } }
      catch (e) { showToast('Condensing didn’t work. Try again.'); }
      setAiBusy('');
    }
    const fixLayout = () => { if (!ts) return; const l = layoutDoc(doc, ts, brand, {auto: true}); if (l.fixes.length) change(l.fixes, 'Automatic layout fix', {by: 'auto', autofix: false}); else showToast(l.overflow ? 'The automatic adjustments can’t make it fit. Condense it or allow more pages.' : 'The layout already fits.'); };

    /* ---- export, versions, approval ---- */
    async function makeFiles(){
      const tsx = await exportTypesetter();
      const l = layoutDoc(doc, tsx, brand, {auto: false});
      const {renderPdf} = await import('../creative/render-pdf.js'); const eng = await import('../creative/engine.js');
      const loader = eng.imageLoader(apiFor(app));
      const {bytes, laid: drawn} = await renderPdf(l.pages, tsx, loader, {title: doc.title, subject: CAT_LABEL[doc.category]});
      /* export consistency: same pages, every text box fits, every image drawn */
      const problems = [];
      if (l.pages.length !== laid.pages.length) problems.push('The export has a different number of pages than the editor.');
      drawn.forEach((pg, i) => pg.forEach(x => { const el = x.id ? l.pages[i].els.find(e => e.id === x.id) : null; if (el && el.role === 'decor') return; if (x.error) problems.push((doc.format === 'slide' ? 'Slide ' : 'Page ') + (i + 1) + ': an element couldn’t be drawn (' + x.error + ').'); else if (x.type === 'text' && x.fits === false) problems.push((doc.format === 'slide' ? 'Slide ' : 'Page ') + (i + 1) + ': text doesn’t fit in the export.'); }));
      return {bytes, pages: l.pages, drawn, loader, problems};
    }
    const slugName = () => asStr(doc.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'abg-material';
    /* the editable PowerPoint, from the same layout and line breaks as the PDF (also what Canva imports) */
    async function makePptx(f){
      const {renderPptx} = await import('../creative/render-pptx.js');
      let report = null;
      const bytes = await renderPptx(f.pages, f.drawn, f.loader, {title: doc.title, subject: CAT_LABEL[doc.category], report: x => { report = x; }});
      if (report && report.skipped.length) showToast(report.skipped.length + ' element' + (report.skipped.length === 1 ? '' : 's') + ' couldn’t be exported to PowerPoint: ' + report.skipped.slice(0, 3).join(', ') + '.');
      return {bytes, report};
    }
    const draftNote = () => { const errs = blocking(checks); return errs.length ? 'This is a draft copy: ' + errs.length + ' error' + (errs.length === 1 ? ' is' : 's are') + ' still unresolved, so it isn’t ready for approval or external use.' : ''; };
    async function exportAs(kind){
      const pe = journalChecks(doc); if (pe.length) { showToast(pe[0].text); setPanel('details'); setSide(true); return; }
      if (kind === 'canva') {
        const warn = draftNote(); const win = EX.openCanvaTab ? EX.openCanvaTab() : null;
        openSheet(close => html`<${EX.CanvaSheet} close=${close} win=${win} title=${asStr(doc.title) || 'ABG material'} fileName=${slugName()} warn=${warn}
          getPptx=${async () => { const f = await makeFiles(); if (f.problems.length) showToast(f.problems[0]); const p = await makePptx(f); window.__lastExport = {kind: 'canva', pages: f.pages.length, problems: f.problems, report: p.report}; return p.bytes; }}
          onImported=${async d => { const r = rowRef.current; if (!r) return; const hist2 = (r.history || []).concat([{at: new Date().toISOString(), by: me(), action: 'canva_import', note: 'Opened in Canva as an editable design', designId: d.id}]); r.history = hist2; try { await app.brand.api.update('creative_materials', r.id, {history: hist2}); } catch (e) {} }} />`);
        return;
      }
      const dn = draftNote(); if (dn) showToast(dn);
      setBusy('Making the ' + (kind === 'pptx' ? 'editable PowerPoint' : kind === 'pdf' ? 'editable PDF' : 'PNG') + '…');
      try {
        const f = await makeFiles();
        if (f.problems.length) showToast(f.problems[0]);
        let report = null;
        if (kind === 'pdf') saveBlob(f.bytes, slugName() + '.pdf', 'application/pdf');
        if (kind === 'png') { const eng = await import('../creative/engine.js'); const pngs = await eng.pdfToPngs(f.bytes, doc.format); pngs.forEach((b, i) => saveBlob(b, slugName() + (pngs.length > 1 ? '-' + (i + 1) : '') + '.png', 'image/png')); }
        if (kind === 'pptx') { const p = await makePptx(f); report = p.report; saveBlob(p.bytes, slugName() + '.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'); }
        window.__lastExport = {kind, pages: f.pages.length, problems: f.problems, report};
      } catch (e) { console.error(e); showToast(e.message || 'The export failed.'); }
      setBusy('');
    }
    exportRef.current = exportAs;
    async function finalize(){
      /* files for the library and for approval: always made from the current version */
      const r = rowRef.current; if (!r) return null;
      const f = await makeFiles();
      window.__finalizeProblems = f.problems;
      if (f.problems.length) throw new Error(f.problems[0]);
      const eng = await import('../creative/engine.js'); const pngs = await eng.pdfToPngs(f.bytes, doc.format);
      const files = []; const base = 'generated/creative/' + r.id + '/v' + (((r.composition || {}).versionCount || 0) + 1) + '-' + Date.now().toString(36) + '/';
      const up = async (name, bytes, type, kind, page) => { await app.mat.api.uploadMaterialFile(base + name, bytes, type); files.push({kind, path: base + name, name, page: page || null, size: bytes.length || bytes.byteLength}); };
      await up(slugName() + '.pdf', f.bytes, 'application/pdf', 'pdf');
      for (let i = 0; i < pngs.length; i++) await up(slugName() + (pngs.length > 1 ? '-' + (i + 1) : '') + '.png', new Uint8Array(await pngs[i].arrayBuffer()), 'image/png', 'png', i + 1);
      try { const {renderPptx} = await import('../creative/render-pptx.js'); await up(slugName() + '.pptx', await renderPptx(f.pages, f.drawn, f.loader, {title: doc.title}), 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'pptx'); } catch (e) {}
      const output = {files, pages: f.pages.length, generatedAt: new Date().toISOString(), docHash: JSON.stringify(doc).length + ':' + doc.sections.length, stale: false};
      r.output = output;
      r.composition = Object.assign({}, r.composition, {schema: SCHEMA, doc, pages: f.pages});
      await app.brand.api.update('creative_materials', r.id, {output, composition: r.composition, checks: checks.map(c => ({level: c.level, code: c.code, text: c.text})), title: asStr(doc.title).slice(0, 200)});
      return output;
    }
    async function submit(){ setBusy('Saving files and sending for review…'); try { await finalize(); const r = rowRef.current; await app.brand.api.update('creative_materials', r.id, {status: 'in_review', history: (r.history || []).concat([{at: new Date().toISOString(), by: me(), action: 'in_review'}])}); r.status = 'in_review'; await app.brand.reload(); showToast('Sent for review.'); bump(n => n + 1); } catch (e) { showToast(e.message || 'Couldn’t send it.'); } setBusy(''); }
    async function approve(){
      if (blocking(checks).length) { showToast('Resolve the errors in the checks before approving.'); setPanel('details'); setSide(true); return; }
      setBusy('Making the final files and approving…');
      try { await finalize(); const r = rowRef.current; await app.brand.api.update('creative_materials', r.id, {status: 'approved', history: (r.history || []).concat([{at: new Date().toISOString(), by: me(), action: 'approved'}])}); r.status = 'approved'; await saveVersion(app, r, doc, 'manual', 'Approved version'); await app.brand.reload(); showToast('Approved. This version is now preserved exactly as it is.'); bump(n => n + 1); }
      catch (e) { showToast(e.message || 'Couldn’t approve.'); }
      setBusy('');
    }
    async function editCopy(){
      /* an approved material never changes: changes become a new draft until it is approved again */
      const src = rowRef.current; const nid = crypto.randomUUID();
      const row = Object.assign({id: nid, status: 'draft', regenerated_from: src.id, created_by: me(), history: [{at: new Date().toISOString(), by: me(), action: 'created', note: 'Editable copy of an approved material'}]}, rowFor(doc, checks));
      try { await app.brand.api.save('creative_materials', row); await saveVersion(app, row, doc, 'copied', 'Copied from the approved version'); await app.brand.reload(); nav('creative', {id: nid}); showToast('Editable draft created. It needs approval again before external use.'); } catch (e) { showToast(e.message || 'Couldn’t copy.'); }
    }
    async function openVersions(){ setPanel('details'); setSide(true); if (rowRef.current) setVersions(await loadVersions(app, rowRef.current)); }
    async function saveNamedVersion(){ const note = window.prompt('Name this version (optional)', ''); if (note === null) return; try { await saveVersion(app, rowRef.current, doc, 'manual', note || 'Saved version'); setVersions(await loadVersions(app, rowRef.current)); showToast('Version saved.'); } catch (e) { showToast(e.message); } }
    async function restore(v){ hist.current.push(doc, 'Restore version ' + v.n); const d = normalizeDoc(v.doc); setDoc(d); persist(d, checks); bump(n => n + 1); try { await saveVersion(app, rowRef.current, d, 'restored', 'Restored version ' + v.n); setVersions(await loadVersions(app, rowRef.current)); } catch (e) {} showToast('Restored version ' + v.n + '. Undo to go back.'); }

    /* ---- pages: thumbnails, navigation, order ---- */
    const nPages = laid ? laid.pages.length : 0;
    const startOf = laid ? pageMap(laid) : {};
    const secsOnPage = pi => doc.sections.filter(x => startOf[x.id] === pi + 1).map(x => x.id);
    const pageLabel = pi => { const ids = laid ? [...new Set(laid.boxes.filter(b => b.page === pi).map(b => b.sec))] : []; const sx = ids.map(secById).filter(Boolean); const first = sx[0];
      if (!first) return doc.format === 'slide' ? 'Slide' : 'Page'; if (pi === 0 && first.type === 'hero') return 'Cover';
      return trunc(asStr(first.fields.title || first.fields.name || first.fields.kicker) || TYPES[first.type].label, 26); };
    const unit = doc.format === 'slide' ? 'slide' : 'page'; const Unit = doc.format === 'slide' ? 'Slide' : 'Page';
    const goPage = (pi, smooth) => { const i = Math.max(0, Math.min(nPages - 1, pi)); setCurPage(i); const el = document.getElementById('sd-p-' + i); if (el && el.scrollIntoView) el.scrollIntoView({block: 'start', behavior: smooth === false ? 'auto' : 'smooth'}); };
    const coverFirst = () => { const f = doc.sections[0]; return f && f.type === 'hero'; };
    const movePage = (pi, d) => {
      const a = d < 0 ? pi - 1 : pi, b = a + 1; if (a < 0 || b >= nPages) return;
      if (a === 0 && coverFirst()) { showToast('The cover stays the first ' + unit + '.'); return; }
      const A = secsOnPage(a), B = secsOnPage(b); if (!A.length || !B.length) return;
      const at = doc.sections.findIndex(x => x.id === A[0]);
      const ops = B.map((id, k) => ({op: 'move', section: id, to: at + k})).concat([{op: 'break', section: B[0], on: true}, {op: 'break', section: A[0], on: true}]);
      change(ops, 'Move ' + unit + ' ' + (pi + 1), {autofix: false}); setCurPage(pi + d);
    };
    const removePage = pi => {
      if (pi === 0 && coverFirst()) { showToast('The cover can’t be removed. Change it instead.'); return; }
      const ids = secsOnPage(pi); if (!ids.length) return;
      openSheet(close => html`<${ConfirmSheet} close=${close} title=${'Remove ' + unit + ' ' + (pi + 1) + '?'} body=${'Its ' + ids.length + ' section' + (ids.length === 1 ? '' : 's') + ' (' + ids.map(id => { const x = secById(id); return x ? asStr(x.fields.title || x.fields.name) || TYPES[x.type].label : ''; }).filter(Boolean).join(', ') + ') will be removed. You can undo this.'} confirmLabel=${'Remove ' + unit} onConfirm=${() => { close(); const ops = ids.map(id => ({op: 'remove', section: id})); if (doc.settings.pages && doc.category !== 'one_pager') ops.push({op: 'pages', count: Math.max(1, nPages - 1)}); change(ops, 'Remove ' + unit + ' ' + (pi + 1)); setSel(null); setCurPage(Math.max(0, pi - 1)); }} />`);
    };
    const addPage = () => { if (doc.category === 'one_pager') { change([{op: 'settings', settings: {allowMore: true, maxPages: 2}}], 'Allow a second page', {autofix: false}); showToast('This one-pager may now run to two pages.'); return; } setLength(nPages + 1); };
    const openPreview = pi => { setPreview(pi == null ? curPage : pi); setTimeout(() => { const el = document.getElementById('sd-preview'); if (el && el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(() => {}); }, 30); };
    const closePreview = () => { setPreview(null); if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); };

    /* ---- layout of the screen ---- */
    const pageW = laid && laid.pages[0] ? laid.pages[0].w : 612;
    const fit = Math.max(0.3, Math.min(doc.format === 'slide' ? 1.25 : 1.3, (cw - 64) / pageW));
    const scale = zoom || fit;
    const zoomBy = f => setZoom(z => Math.max(0.25, Math.min(3, Math.round((z || fit) * f * 100) / 100)));
    const errs = blocking(checks); const warns = checks.filter(c => c.level === 'warning');
    const r = rowRef.current; const status = r ? r.status : 'unsaved';
    const selChecks = selSec ? checks.filter(c => c.sec === selSec.id) : [];
    const editEl = editing && laid ? (() => { for (let pi = 0; pi < laid.pages.length; pi++) { const e = laid.pages[pi].els.find(x => x.sec === editing.sec && x.field === editing.field && x.type === 'text'); if (e) return {e, pi}; } return null; })() : null;
    /* doc-wide: only sources the material actually uses (plus any outside research found for it) */
    const usedIds = new Set(doc.sections.flatMap(x => (x.sources || []).concat(Object.values(x.fields || {}).flatMap(v => Array.isArray(v) ? v.flatMap(it => (it && it.sources) || []) : []))));
    const sourcesOf = s => (s ? s.sources : Object.keys(doc.sources).filter(id => usedIds.has(id) || (doc.sources[id] && doc.sources[id].kind === 'web'))).map(sid => doc.sources[sid]).filter(Boolean);
    const usedIn = id => doc.sections.filter(x => (x.sources || []).includes(id) && x.type !== 'sources').map(x => trunc(asStr(x.fields.title || x.fields.name) || TYPES[x.type].label, 30));
    const aiSecs = (selSec ? [selSec] : doc.sections).filter(x => x.ai && x.ai !== 'auto-citations' && !Object.keys(x.edited || {}).length);
    const srcItem = s0 => html`<li key=${s0.id}><span className=${'sd-cls cls-' + s0.cls}>${SOURCE_CLASSES[s0.cls] || s0.cls}</span>
      <strong>${s0.url && s0.kind === 'web' ? html`<a href=${s0.url} target="_blank" rel="noopener noreferrer">${s0.label}</a>` : s0.label}</strong>
      ${s0.kind === 'web' ? html`<small>${[s0.publisher, s0.date].filter(Boolean).join(' · ')}${s0.verified ? html` · <span className="sd-verified">Quote checked against the page</span>` : ' · Summarized from the page'}</small>${s0.finding ? html`<small>${trunc(s0.finding, 220)}</small>` : null}${s0.quote ? html`<small>“${trunc(s0.quote, 180)}”</small>` : null}${usedIn(s0.id).length ? html`<small className="muted">Used in: ${usedIn(s0.id).join(', ')}</small>` : html`<small className="muted">Found but not used yet</small>`}`
        : html`${s0.excerpt ? html`<small>“${trunc(s0.excerpt, 180)}”</small>` : null}${s0.scope ? html`<small>${s0.scope}${s0.period ? ' · ' + s0.period : ''}</small>` : null}${s0.conflict ? html`<small className="warn-note">${s0.conflict}</small>` : null}${s0.url ? html`<a className="small" href=${s0.url} target="_blank" rel="noopener noreferrer">${s0.url.replace('https://', '')}</a>` : null}`}
      ${s0.retrievedAt ? html`<small className="muted">Read ${fmtDate(s0.retrievedAt)}</small>` : null}</li>`;
    /* what a refinement applies to: the selected element, the selected section, the page in view, or everything */
    const FIELD_NAMES = {title: 'headline', subtitle: 'subheading', kicker: 'kicker', body: 'text', text: 'quotation', items: 'list', photo: 'photo', name: 'name', action: 'call to action'};
    const fieldLabel = field ? (FIELD_NAMES[String(field).split('.')[0]] || String(field).split('.')[0]) : '';
    const tgt = target === 'auto' ? (selSec ? (field ? 'element' : 'section') : 'doc') : target;
    const tgtOk = tgt === 'doc' || tgt === 'page' || (tgt === 'section' && selSec) || (tgt === 'element' && selSec && field);
    const secName = x => trunc(asStr(x.fields.title || x.fields.name) || TYPES[x.type].label, 40);
    const runRefine = text => { if (tgt === 'element' && selSec && field) return chatTurn(text, {id: selSec.id, label: fieldLabel + ' in ' + secName(selSec), opts: {field: fieldLabel}}); if ((tgt === 'section' || tgt === 'element') && selSec) return chatTurn(text, {id: selSec.id, label: secName(selSec)}); if (tgt === 'page' && nPages > 1) return chatTurn(text, {label: unit + ' ' + (curPage + 1), opts: {page: curPage + 1, pageSecs: laid ? [...new Set(laid.boxes.filter(b => b.page === curPage).map(b => b.sec))] : []}}); return chatTurn(text); };
    /* the section list in the Design tab follows the selected section, otherwise the page in view */
    const outPage = sel && laid && laid.boxes.some(b => b.sec === sel) ? laid.boxes.find(b => b.sec === sel).page : curPage;
    const sizeOf = pg => ({width: pg.w * scale + 'px', height: pg.h * scale + 'px'});
    return html`<div className=${'sd-editor sd-ws' + (side ? ' with-side' : '')}>
      <header className="sd-top">
        <button className="sd-back" id="sd-back" onClick=${() => nav('materials', {tab: 'library'})}><${Icon} name="back" size=${17} /> Content Library</button>
        <div className="sd-titlebox">
          <input className="sd-title" id="sd-title" aria-label="Title" value=${doc.title} readOnly=${readOnly} onChange=${e => change([{op: 'title', value: e.target.value}], 'Rename', {coalesce: true, autofix: false})} />
          <span className="sd-top-meta"><${Pill} tone=${status === 'approved' ? 'good' : status === 'in_review' ? 'purple' : 'neutral'} dot=${true}>${status === 'unsaved' ? 'Not saved' : status.replace('_', ' ')}<//><span className=${'sd-saved ' + saveState} id="sd-saved" role="status">${!r ? 'Not saved: set up the Brand Library to keep drafts' : readOnly ? 'Preserved' : saveState === 'saving' ? 'Saving…' : saveState === 'unsaved' ? 'Unsaved changes' : saveState === 'error' ? 'Not saved' : html`<${Icon} name="check" size=${14} /> All changes saved`}</span></span>
        </div>
        <div className="sd-hist" role="group" aria-label="History">
          <button className="icon-btn" id="sd-undo" aria-label="Undo" title="Undo (Ctrl+Z)" disabled=${readOnly || !hist.current.past.length} onClick=${undo}><${Icon} name="undo" size=${19} /></button>
          <button className="icon-btn" id="sd-redo" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled=${readOnly || !hist.current.future.length} onClick=${redo}><${Icon} name="redo" size=${19} /></button>
        </div>
        <div className="sd-top-btns">
          ${r && status === 'draft' ? html`<button className="btn btn-quiet btn-sm" id="sd-submit" disabled=${!!busy} onClick=${submit}>Send for review</button>` : null}
          ${r && isAdmin && (status === 'draft' || status === 'in_review') ? html`<button className="btn btn-quiet btn-sm" id="sd-approve" disabled=${!!busy || errs.length > 0} title=${errs.length ? 'Resolve the errors first' : ''} onClick=${approve}><${Icon} name="check" size=${16} /> Approve</button>` : null}
          ${r && readOnly ? html`<button className="btn btn-ghost btn-sm" id="sd-copy" onClick=${editCopy}><${Icon} name="copy" size=${16} /> Edit a copy</button>` : null}
          <button className="btn btn-ghost btn-sm" id="sd-preview-btn" disabled=${!laid} onClick=${() => openPreview()}><${Icon} name="eye" size=${16} /> Preview</button>
          <div className="cr-menu" ref=${xpRef}><button className="btn btn-primary btn-sm" id="sd-export" aria-haspopup="menu" aria-expanded=${menu} disabled=${!laid || !!busy} onClick=${() => setMenu(m => !m)}>Export <${Icon} name="download" size=${16} /></button>
            ${menu ? html`<div className="cr-menu-pop sd-export-menu xp-menu" role="menu" aria-label="Export" onKeyDown=${xpKeys}><${EX.ExportItems} onPick=${k => { setMenu(false); exportAs(k); }} /></div>` : null}</div>
        </div>
      </header>
      ${readOnly ? html`<p className="notice small sd-ro">${status === 'approved' ? 'Approved materials are preserved exactly as they are. Edit a copy to make changes; the copy is a draft until it is approved again.' : 'In review. Return it to draft from the Content Library to keep editing.'}</p>` : null}
      ${busy ? html`<div className="mt-busy sd-busybar" role="status"><span className="mt-spin" aria-hidden="true"></span><span>${busy}</span></div>` : null}
      <div className="sd-body">
        <nav className="sd-thumbs" aria-label=${Unit + 's'}>
          <p className="sd-ptitle">${Unit}s · ${nPages || '…'}${laid && laid.overflow ? html` <span className="sd-over">over the limit</span>` : null}</p>
          <ol className="sd-tlist">${laid && ts ? laid.pages.map((pg, pi) => html`<li key=${pi} className=${'sd-thumb' + (pi === curPage ? ' on' : '') + (laid.overflow && pi >= laid.overflow.max ? ' over' : '')}>
            <button type="button" className="sd-tbtn" id=${'sd-thumb-' + pi} aria-current=${pi === curPage ? 'page' : null} aria-label=${Unit + ' ' + (pi + 1) + ': ' + pageLabel(pi)} onClick=${() => goPage(pi)}>
              <span className="sd-tpage" style=${{aspectRatio: pg.w + ' / ' + pg.h}}><${PageSvg} page=${pg} pi=${pi} ts=${ts} images=${images} bare=${true} /></span>
              <span className="sd-tlabel"><b>${pi + 1}.</b> ${pageLabel(pi)}</span></button>
            ${!readOnly && pi === curPage && nPages > 1 ? html`<span className="sd-tact"><button className="icon-btn" id="sd-pg-up" aria-label=${'Move ' + unit + ' ' + (pi + 1) + ' earlier'} title="Move earlier" disabled=${pi === 0 || (pi === 1 && coverFirst())} onClick=${() => movePage(pi, -1)}><${Icon} name="up" size=${15} /></button><button className="icon-btn" id="sd-pg-down" aria-label=${'Move ' + unit + ' ' + (pi + 1) + ' later'} title="Move later" disabled=${pi === nPages - 1 || (pi === 0 && coverFirst())} onClick=${() => movePage(pi, 1)}><${Icon} name="down" size=${15} /></button><button className="icon-btn" id="sd-pg-del" aria-label=${'Remove ' + unit + ' ' + (pi + 1)} title=${'Remove this ' + unit} disabled=${pi === 0 && coverFirst()} onClick=${() => removePage(pi)}><${Icon} name="trash" size=${15} /></button></span>` : null}
          </li>`) : html`<li className="skeleton sd-tskel"></li>`}</ol>
          ${!readOnly ? html`<button className="sd-tadd" id="sd-pg-add" disabled=${!!aiBusy || (doc.category === 'one_pager' && doc.settings.allowMore)} onClick=${addPage}><${Icon} name="plus" size=${16} /> ${doc.category === 'one_pager' ? 'Allow a second page' : 'Add ' + unit}</button>` : null}
        </nav>
        <main className="sd-canvas" ref=${canvasRef} onClick=${() => { setSel(null); setField(null); }}>
          ${!laid || !ts ? html`<div className="skeleton sd-skel"></div>` : laid.pages.map((pg, pi) => html`<div key=${pi} id=${'sd-p-' + pi} data-pi=${pi} className=${'sd-pagewrap' + (laid.overflow && pi >= laid.overflow.max ? ' over' : '')} style=${sizeOf(pg)}>
            ${laid.overflow && pi === laid.overflow.max ? html`<p className="sd-overflag">Beyond the ${doc.category === 'one_pager' ? 'one-page' : laid.overflow.max + '-page'} limit</p>` : null}
            <${PageSvg} page=${pg} pi=${pi} ts=${ts} images=${images} sel=${sel} hover=${hover} boxes=${laid.boxes} onPick=${onPick} onDbl=${onDbl} onHover=${setHover} editing=${editing} />
            ${editEl && editEl.pi === pi ? html`<textarea className="sd-inline" id="sd-inline" autoFocus=${true} value=${editValue} aria-label="Edit text"
              style=${{left: editEl.e.x * scale + 'px', top: editEl.e.y * scale + 'px', width: editEl.e.w * scale + 'px', minHeight: Math.max(editEl.e.h, 16) * scale + 'px', fontSize: (editEl.e.size * scale) + 'px', lineHeight: editEl.e.lineHeight, fontFamily: 'csf-' + faceKey(editEl.e.font, editEl.e.weight), color: editEl.e.color, textAlign: editEl.e.align || 'left', textTransform: editEl.e.upper ? 'uppercase' : 'none'}}
              onClick=${ev => ev.stopPropagation()} onChange=${ev => setEditValue(ev.target.value)} onBlur=${endEdit} onKeyDown=${ev => { if (ev.key === 'Escape' || (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey))) { ev.preventDefault(); ev.target.blur(); } }}></textarea>` : null}
          </div>`)}
          ${laid && laid.overflow && !readOnly ? html`<div className="sd-overflow" id="sd-overflow" onClick=${e => e.stopPropagation()}><strong>${doc.category === 'one_pager' && !doc.settings.allowMore ? 'This needs more than one page.' : 'This is longer than its page limit.'}</strong><span className="small">The automatic adjustments couldn’t make it fit without shrinking the type.</span>
            <div className="row-btns"><button className="btn btn-primary btn-sm" id="sd-condense" onClick=${() => fixOverflow('condense')}>Condense the wording</button>${laid.overflow.canAddPages ? html`<button className="btn btn-ghost btn-sm" onClick=${() => fixOverflow('more_pages')}>Add a page</button>` : html`<button className="btn btn-ghost btn-sm" id="sd-convert" onClick=${() => fixOverflow('convert')}>Make it two pages</button>`}</div></div>` : null}
          ${laid ? html`<div className="sd-zoombar" role="toolbar" aria-label="View" onClick=${e => e.stopPropagation()}>
            <button className="icon-btn" id="sd-zoom-out" aria-label="Zoom out" onClick=${() => zoomBy(1 / 1.2)}><${Icon} name="minus" size=${17} /></button>
            <button className="sd-zoomval" id="sd-zoom" title="Fit to the width, or actual size" onClick=${() => setZoom(z => z ? 0 : 1)}>${zoom ? Math.round(zoom * 100) + '%' : 'Fit'}</button>
            <button className="icon-btn" id="sd-zoom-in" aria-label="Zoom in" onClick=${() => zoomBy(1.2)}><${Icon} name="plus" size=${17} /></button>
            <span className="sd-zsep" aria-hidden="true"></span>
            <button className="icon-btn" id="sd-prev" aria-label=${'Previous ' + unit} disabled=${curPage === 0} onClick=${() => goPage(curPage - 1)}><${Icon} name="chevL" size=${17} /></button>
            <span className="sd-pgof" id="sd-pgof" aria-live="polite">${Unit} ${curPage + 1} of ${nPages}</span>
            <button className="icon-btn" id="sd-next" aria-label=${'Next ' + unit} disabled=${curPage >= nPages - 1} onClick=${() => goPage(curPage + 1)}><${Icon} name="chevR" size=${17} /></button>
            <span className="sd-zsep" aria-hidden="true"></span>
            <button className="icon-btn" id="sd-full" aria-label="Full screen" title="Full screen" onClick=${() => openPreview()}><${Icon} name="expand" size=${17} /></button>
            <button className="icon-btn sd-panel-toggle" aria-label="Editing panel" aria-pressed=${side} title=${side ? 'Hide the editing panel' : 'Show the editing panel'} onClick=${() => setSide(o => !o)}><${Icon} name="spark" size=${17} /></button>
          </div>` : null}
        </main>
        ${side ? html`<aside className="sd-side" aria-label="Chat, design and details">
          <div className="sd-tabs" role="tablist">${[['ai', 'Chat'], ['design', 'Design'], ['details', 'Details' + (errs.length ? ' · ' + errs.length : '')]].map(([k, l]) => html`<button key=${k} role="tab" aria-selected=${panel === k} id=${'sd-tab-' + k} className=${'sd-tab' + (k === 'details' && errs.length ? ' bad' : '')} onClick=${() => k === 'details' ? openVersions() : setPanel(k)}>${l}</button>`)}</div>
          ${panel === 'ai' ? html`<section className="sd-panel sd-refine sd-chat" aria-label="Creative assistant">
            <div className="sd-thread" id="sd-thread" role="log" aria-live="polite">
              ${!chat.length ? html`<div className="sd-chat-hello"><h3 className="sd-ph">Make it yours.</h3><p className="small muted">Tell me what to change, the way you'd tell a designer: “Make the opening more emotional”, “Add a page about employee volunteering”, “Find a study on arts and student well-being and use it on page 2”. I edit the material directly, and every change is a version you can undo.</p></div>` : null}
              ${chat.map((m, i) => m.role === 'user' ? html`<div key=${m.id || i} className="sd-msg me"><p>${m.text}</p>${m.scope && m.scope !== 'Whole document' ? html`<small className="sd-msg-scope">${m.scope}</small>` : null}</div>`
                : html`<div key=${m.id || i} className=${'sd-msg ai' + (m.error ? ' err' : '')} id=${i === chat.length - 1 ? 'sd-airesult' : undefined}>
                  ${(m.steps || []).length ? html`<ul className="sd-steps">${m.steps.map((x, k) => html`<li key=${k}><${Icon} name="check" size=${14} /> ${x}</li>`)}</ul>` : null}
                  <p>${m.text}</p>
                  ${(m.changes || []).length ? html`<details className="sd-msg-more"><summary>${m.changes.length} change${m.changes.length === 1 ? '' : 's'}</summary><ul className="small">${m.changes.map((c, k) => html`<li key=${k}>${c}</li>`)}</ul></details>` : null}
                  ${(m.research || []).length ? html`<details className="sd-msg-more"><summary>Research used (${m.research.length})</summary><ul className="small sd-msg-src">${m.research.map((r0, k) => html`<li key=${k}><a href=${r0.url} target="_blank" rel="noopener noreferrer">${r0.title}</a> <span className="muted">${r0.publisher}</span></li>`)}</ul></details>` : null}
                  ${(m.notes || []).map((n, k) => html`<p key=${k} className="small muted">${n}</p>`)}
                  ${i === chat.length - 1 && m.undoable && !aiBusy ? html`<button className="btn btn-quiet btn-sm" id="sd-ai-undo" onClick=${undo}><${Icon} name="undo" size=${14} /> Undo this change</button>` : null}
                </div>`)}
              ${aiBusy ? html`<div className="sd-msg ai working" role="status">${liveSteps.length ? html`<ul className="sd-steps">${liveSteps.map((x, k) => html`<li key=${k} className=${k === liveSteps.length - 1 ? 'now' : ''}>${k === liveSteps.length - 1 ? html`<span className="mt-spin" aria-hidden="true"></span>` : html`<${Icon} name="check" size=${14} />`} ${x}</li>`)}</ul>` : null}<p className="small mt-busy"><span className="mt-spin" aria-hidden="true"></span> ${aiBusy}</p></div>` : null}
              <div ref=${chatEnd}></div>
            </div>
            <div className="sd-composer">
              <label className="sd-target"><span className="sr-only">Apply to</span><${Icon} name="target" size=${17} /><select className="select select-sm" id="sd-target" value=${target} onChange=${e => setTarget(e.target.value)}>
                <option value="auto">${selSec ? (field ? 'Selected element: ' + fieldLabel + ' in ' + trunc(asStr(selSec.fields.title || selSec.fields.name) || TYPES[selSec.type].label, 24) : 'Selected section: ' + trunc(asStr(selSec.fields.title || selSec.fields.name) || TYPES[selSec.type].label, 30)) : 'Whole document'}</option>
                ${selSec || target !== 'auto' ? html`<option value="doc">Whole document</option>` : null}
                ${nPages > 1 ? html`<option value="page">Current ${unit} (${curPage + 1}: ${pageLabel(curPage)})</option>` : null}
                ${selSec ? html`<option value="section">Selected section</option>` : null}
                ${selSec && field ? html`<option value="element">Selected element (${fieldLabel})</option>` : null}
              </select></label>
              ${!tgtOk ? html`<p className="small warn-note">Select it on the ${unit} first (click it once).</p>` : null}
              <textarea className="textarea" id="sd-ai-text" rows="3" placeholder="Ask for changes, add research or give creative direction…" value=${aiText} disabled=${readOnly} onChange=${e => setAiText(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (asStr(aiText) && tgtOk && !aiBusy) runRefine(aiText); } }}></textarea>
              <div className="sd-composer-row">
                <button type="button" className="icon-btn" id="sd-ref" title="Use a document as a design reference" aria-label="Add a design reference" disabled=${readOnly} onClick=${design}><${Icon} name="paperclip" size=${18} /></button>
                <button type="button" className=${'sd-research' + (researchOn ? ' on' : '')} id="sd-research" aria-pressed=${researchOn} title=${researchOn ? 'Research is on: I may search the web and read pages for this message (about 1¢ a search).' : 'Research is off: I search the web only when you ask me to find something or paste a link.'} disabled=${readOnly} onClick=${() => setResearchOn(v => !v)}><${Icon} name="globe" size=${17} /> ${researchOn ? 'Research on' : 'Research off'}</button>
                <button className="btn btn-primary btn-sm sd-apply" id="sd-ai-go" aria-label="Send" disabled=${!asStr(aiText) || !!aiBusy || readOnly || !tgtOk} onClick=${() => runRefine(aiText)}><${Icon} name="send" size=${16} /> Send</button>
              </div>
              <details className="sd-ideas"><summary>Ideas</summary><div className="sd-quick">
                <button className="sd-qbtn" disabled=${readOnly || !!aiBusy || !tgtOk} onClick=${() => runRefine('Make this more visually expressive and artistic: bolder headlines, more ABG color and more of the approved photography. Keep every fact.')}>Make more expressive</button>
                <button className="sd-qbtn" disabled=${readOnly || !!aiBusy || !tgtOk} onClick=${() => runRefine('Simplify the layout: fewer, larger elements and more white space. Keep every fact.')}>Simplify the layout</button>
                <button className="sd-qbtn" disabled=${readOnly || !!aiBusy || !tgtOk} onClick=${() => runRefine('Make this feel less corporate and more like ABG: warmer, more human, more artistic. Keep every fact.')}>Less corporate</button>
                <button className="sd-qbtn" disabled=${readOnly || !!aiBusy || !tgtOk} onClick=${() => runRefine('Make this more concise without losing any facts.')}>Make more concise</button>
                <button className="sd-qbtn" disabled=${readOnly} onClick=${cycleLayout}>${selSec ? 'Try another layout' : 'New design, same content'}</button>
                <button className="sd-qbtn" disabled=${readOnly || !selSec || !Object.values(TYPES[selSec.type].fields).some(v => v === 'photo' || v === 'photos')} onClick=${() => replacePhoto(selSec.id, TYPES[selSec.type].fields.photo ? 'photo' : 'photos.0')}>Replace image</button>
              </div></details>
            </div>
          </section>` : null}
          ${panel === 'design' ? html`<section className="sd-panel sd-designp">
            <h4 className="sd-sub-h">Creative direction</h4>
            <div className="sd-wsdirs" role="radiogroup" aria-label="Creative direction">${Object.entries(DIRECTIONS).map(([k, d]) => html`<button key=${k} type="button" role="radio" id=${'sd-ws-dir-' + k} aria-checked=${doc.theme.direction === k} disabled=${readOnly} className=${'sd-wsdir' + (doc.theme.direction === k ? ' on' : '')} title=${d.desc} onClick=${() => change([{op: 'theme', theme: Object.assign({}, DIRECTION_THEMES[k], {direction: k})}], 'Direction: ' + d.label)}><${ui.MK.DirectionPreview} dir=${k} /><span>${d.label}</span></button>`)}</div>
            <button className="btn btn-ghost btn-sm" id="sd-design" disabled=${readOnly} onClick=${design}><${Icon} name="palette" size=${16} /> Colors, type and design references</button>
            <h4 className="sd-sub-h">Edit</h4>
            <div className="sd-tools" role="toolbar" aria-label="Editing tools">
              <button className="sd-tool" id="sd-text" title="Edit the selected text" disabled=${!selSec || readOnly} onClick=${() => { const f = field && fieldKind(selSec.type, field) !== 'photo' ? field : Object.keys(selSec.fields).find(k => ['line', 'title', 'para'].includes(fieldKind(selSec.type, k))); if (f) startEdit(selSec.id, f); }}><${Icon} name="type" size=${18} /><span>Text</span></button>
              <button className="sd-tool" id="sd-image" title="Replace the photo" disabled=${!selSec || readOnly || !Object.values(TYPES[selSec.type].fields).some(v => v === 'photo' || v === 'photos')} onClick=${() => replacePhoto(selSec.id, field && /^photo/.test(field) ? field : TYPES[selSec.type].fields.photo ? 'photo' : 'photos.0')}><${Icon} name="image" size=${18} /><span>Photo</span></button>
              <button className="sd-tool" id="sd-layout" title=${selSec ? 'Next layout for this section' : 'New design, same content'} disabled=${readOnly} onClick=${cycleLayout}><${Icon} name="grid" size=${18} /><span>Layout</span></button>
              <button className="sd-tool" id="sd-add" title="Add a section" disabled=${readOnly} onClick=${() => addSection(sel)}><${Icon} name="plus" size=${18} /><span>Section</span></button>
            </div>
            ${selSec ? html`<div className="sd-secbox" id="sd-secbox">
              <h4 className="sd-sub-h">${TYPES[selSec.type].label} <small>selected</small></h4>
              <label className="small">Layout<select className="select select-sm" id="sd-variant" value=${selSec.variant} disabled=${readOnly} onChange=${e => setVariant(selSec.id, e.target.value)}>${TYPES[selSec.type].variants.map(v => html`<option key=${v} value=${v}>${VARIANT_LABELS[v] || v}</option>`)}</select></label>
              <label className="small">Background<select className="select select-sm" id="sd-tone" value=${selSec.style.tone} disabled=${readOnly} onChange=${e => change([{op: 'style', section: selSec.id, style: {tone: e.target.value}}], 'Background')}>${[['plain', 'Page color'], ['tint', 'Soft tint'], ['accent', 'Accent color'], ['dark', 'Dark']].map(([v, l]) => html`<option key=${v} value=${v}>${l}</option>`)}</select></label>
              <label className="small">Spacing<select className="select select-sm" value=${selSec.style.spacing} disabled=${readOnly} onChange=${e => change([{op: 'style', section: selSec.id, style: {spacing: e.target.value}}], 'Spacing')}>${[['tight', 'Tight'], ['normal', 'Normal'], ['loose', 'Roomy']].map(([v, l]) => html`<option key=${v} value=${v}>${l}</option>`)}</select></label>
              <label className="small">Alignment<select className="select select-sm" value=${selSec.style.align} disabled=${readOnly} onChange=${e => change([{op: 'style', section: selSec.id, style: {align: e.target.value}}], 'Alignment')}><option value="left">Left</option><option value="center">Centered</option></select></label>
              ${!readOnly ? html`<div className="sd-secbtns"><button className="btn btn-quiet btn-sm" id="sd-dup" onClick=${() => dup(selSec.id)}><${Icon} name="copy" size=${15} /> Duplicate</button><button className="btn btn-quiet btn-sm danger" id="sd-del" onClick=${() => del(selSec.id)}><${Icon} name="trash" size=${15} /> Remove</button></div>` : null}
              ${selSec.ai ? html`<p className="small muted">${selSec.ai}.</p>` : null}
              ${Object.keys(selSec.edited || {}).filter(k => k !== '__variant').length ? html`<p className="small muted">Edited by staff: ${Object.keys(selSec.edited).filter(k => k !== '__variant').join(', ')}. Document-wide AI changes leave these alone.</p>` : null}
              ${selChecks.length ? html`<ul className="mt-problems small">${selChecks.map((c, i) => html`<li key=${i} className=${c.level === 'error' ? 'bad' : 'warn'}>${c.text}</li>`)}</ul>` : null}
            </div>` : html`<p className="small muted sd-hint">Select a section on the ${unit} to change its layout, background or spacing. Double-click text to edit it; double-click a photo to replace it.</p>`}
            <h4 className="sd-sub-h">On ${unit} ${outPage + 1}</h4>
            <ol className="sd-outline">${(() => { const ids = laid ? [...new Set(laid.boxes.filter(b => b.page === outPage).map(b => b.sec))] : []; return doc.sections.filter(x => ids.includes(x.id)).map(x => { const i = doc.sections.indexOf(x); const bad = checks.some(c => c.sec === x.id && c.level === 'error'); return html`<li key=${x.id} className=${(sel === x.id ? 'on' : '') + (bad ? ' bad' : '')}>
              <button type="button" className="sd-oitem" onClick=${() => { setSel(x.id); setField(null); }}><span>${x.fields.title || x.fields.name || TYPES[x.type].label}</span><small>${TYPES[x.type].label}</small></button>
              ${!readOnly ? html`<span className="sd-obtns"><button className="icon-btn" aria-label="Move up" disabled=${i === 0} onClick=${() => move(x.id, -1)}><${Icon} name="up" size=${14} /></button><button className="icon-btn" aria-label="Move down" disabled=${i === doc.sections.length - 1} onClick=${() => move(x.id, 1)}><${Icon} name="down" size=${14} /></button></span>` : null}
            </li>`; }); })()}</ol>
            <h4 className="sd-sub-h">Document</h4>
            ${doc.category !== 'one_pager' ? html`<label className="small">Length<select className="select select-sm" id="sd-length" value=${doc.settings.pages || (laid ? laid.pages.length : doc.settings.maxPages)} disabled=${readOnly || !!aiBusy} onChange=${e => setLength(+e.target.value)}>${(doc.format === 'slide' ? [3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20] : [2, 3, 4, 5, 6, 7, 8, 10, 12]).map(n => html`<option key=${n} value=${n}>${n} ${doc.format === 'slide' ? 'slides' : 'pages'}</option>`)}</select></label>` : html`<label className="check small"><input type="checkbox" checked=${doc.settings.allowMore} disabled=${readOnly} onChange=${e => change([{op: 'settings', settings: {allowMore: e.target.checked, maxPages: e.target.checked ? 2 : 1}}], 'Allow a second page', {autofix: false})} /> Allow a second page</label>`}
            <label className="small">Logo corner<select className="select select-sm" value=${doc.settings.logoCorner} disabled=${readOnly} onChange=${e => change([{op: 'settings', settings: {logoCorner: e.target.value}}], 'Logo corner')}><option value="right">Top right</option><option value="left">Top left</option></select></label>
            <button className="btn btn-quiet btn-sm" id="sd-fixlayout" disabled=${readOnly} onClick=${fixLayout}><${Icon} name="refresh" size=${15} /> Fix the layout automatically</button>
          </section>` : null}
          ${panel === 'details' ? html`<section className="sd-panel sd-details">
            <div className="sd-info"><p className="sd-info-cat">${CAT_LABEL[doc.category]}<span> · ${nPages} ${unit}${nPages === 1 ? '' : 's'}</span></p><p className="small">${doc.audience || 'General audience'}</p>${doc.purpose ? html`<p className="small muted">${doc.purpose}</p>` : null}
              ${doc.meta.journal ? (() => { const J = doc.meta.journal; const changed = (J.stories || []).filter(js => { const st = (app.stories || []).find(y => y.id === js.id); return st && js.updatedAt && (st.updatedAt || '') > js.updatedAt; });
                return html`<div className="sd-journal small" id="sd-journal"><p><strong>Impact Journal</strong> as of ${fmtDate(J.at)}${J.period ? ' · ' + J.period : ''}: ${(J.stories || []).length} stor${(J.stories || []).length === 1 ? 'y' : 'ies'}${(J.stats || []).length ? ', ' + J.stats.length + ' journal figure' + (J.stats.length === 1 ? '' : 's') : ''}.</p>
                  ${changed.length ? html`<p className="warn-note">${changed.length === 1 ? 'A source story has' : changed.length + ' source stories have'} changed since: ${changed.map(c => c.title).join(', ')}. This material keeps what it was made from; refine or regenerate it to use the newer information.</p>` : (J.stories || []).length ? html`<p className="muted">The source stories haven’t changed since.</p>` : null}</div>`; })() : null}
              ${doc.meta.composedBy ? html`<p className="small muted">${doc.meta.composedBy === 'claude' ? 'First draft composed by Claude from the sources listed.' : 'First draft assembled from ABG’s own published words.'}${doc.meta.siteUpdatedAt ? ' Website copy read ' + fmtDate(doc.meta.siteUpdatedAt) + '.' : ''}</p>` : null}</div>
            <details className="sd-dsec" id="sd-checks" open=${true}><summary><span>Checks</span>${errs.length ? html`<span className="sd-badge bad">${errs.length} error${errs.length === 1 ? '' : 's'}</span>` : warns.length ? html`<span className="sd-badge warn">${warns.length} to review</span>` : html`<span className="sd-badge good">Passed</span>`}</summary>
              ${!checks.length ? html`<p className="mt-ok small"><${Icon} name="check" size=${16} /> Everything passed: layout, margins, contrast, type size, images, sources and figures.</p>` : html`<ul className="mt-problems small">${errs.concat(warns).map((c, i) => html`<li key=${i} className=${c.level === 'error' ? 'bad' : 'warn'}><button type="button" className="link-btn" onClick=${() => { if (c.sec) { setSel(c.sec); setPanel('design'); } }}>${c.text}</button></li>`)}</ul>`}
              ${!readOnly && checks.some(c => ['length', 'footer', 'overlap', 'space'].includes(c.code)) ? html`<button className="btn btn-ghost btn-sm" onClick=${fixLayout}>Fix the layout automatically</button>` : null}
              <p className="small muted">Checks run after every change and again before export and approval. Errors block approval.</p></details>
            <details className="sd-dsec" id="sd-sources" open=${!!selSec}><summary><span>${selSec ? 'Sources for this section' : 'Sources'}</span><span className="sd-badge">${sourcesOf(selSec).length}</span></summary>
              ${sourcesOf(selSec).length ? SOURCE_GROUPS.map(g => { const list = sourcesOf(selSec).filter(g.has); return list.length ? html`<div key=${g.key} className="sd-srcgroup" data-group=${g.key}><p className="sd-srcgroup-h">${g.label} <span className="muted">${list.length}</span></p><ul className="sd-srclist">${list.map(s0 => srcItem(s0))}</ul></div>` : null; }) : html`<p className="small muted">${selSec ? (Object.keys(selSec.edited || {}).length ? 'Written by staff.' : 'No source recorded for this section.') : 'No sources recorded.'}</p>`}
              ${aiSecs.length ? html`<div className="sd-srcgroup" data-group="ai"><p className="sd-srcgroup-h">AI interpretation <span className="muted">${aiSecs.length}</span></p><p className="small muted">Claude wrote the wording of ${selSec ? 'this section' : aiSecs.length + ' section' + (aiSecs.length === 1 ? '' : 's')} from the sources above. Facts and figures are checked against them; the framing is Claude’s, so read it before sharing.</p></div>` : null}</details>
            <details className="sd-dsec" id="sd-versionlist"><summary><span>Versions</span>${versions ? html`<span className="sd-badge">${versions.length}</span>` : null}</summary>
              ${r && !readOnly ? html`<button className="btn btn-ghost btn-sm" id="sd-saveversion" onClick=${saveNamedVersion}><${Icon} name="save" size=${15} /> Save this version</button>` : null}
              ${versions === null ? html`<div className="skeleton" style=${{height: '60px'}}></div>` : !versions.length ? html`<p className="small muted">No saved versions yet.</p>` : html`<ul className="sd-vlist">${versions.map(v => html`<li key=${v.id || v.n}><span><strong>Version ${v.n}</strong><small>${v.note || v.kind} · ${fmtDate(v.created_at)}${v.created_by ? ' · ' + String(v.created_by).split('@')[0] : ''}</small></span>${!readOnly ? html`<button className="btn btn-quiet btn-sm" onClick=${() => restore(v)}>Restore</button>` : null}</li>`)}</ul>`}</details>
            ${(doc.meta.notes || []).length ? html`<details className="sd-dsec sd-notes"><summary><span>Notes from composing this draft</span><span className="sd-badge">${doc.meta.notes.length}</span></summary><ul className="small">${doc.meta.notes.map((n, i) => html`<li key=${i}>${n}</li>`)}</ul></details>` : null}
            ${(doc.meta.references || []).length ? html`<${CR.RefsUsed} refs=${{used: doc.meta.references, conflicts: doc.meta.refConflicts || []}} />` : null}
            ${(doc.meta.strategy || []).length ? html`<details className="sd-dsec"><summary><span>Content strategy</span></summary><ul className="small">${doc.meta.strategy.map((x, i) => html`<li key=${i}>${x}</li>`)}</ul></details>` : null}
          </section>` : null}
        </aside>` : null}
      </div>
      ${preview != null && laid && ts ? html`<div className="sd-preview" id="sd-preview" role="dialog" aria-modal="true" aria-label=${'Preview: ' + doc.title}>
        <div className="sd-pv-bar"><strong>${doc.title}</strong><span className="sd-pv-count">${Unit} ${preview + 1} of ${nPages}</span><button className="icon-btn" id="sd-pv-close" aria-label="Close the preview" autoFocus=${true} onClick=${closePreview}><${Icon} name="close" size=${22} /></button></div>
        <div className="sd-pv-stage"><button className="sd-pv-nav prev" aria-label=${'Previous ' + unit} disabled=${preview === 0} onClick=${() => setPreview(x => Math.max(0, x - 1))}><${Icon} name="chevL" size=${28} /></button>
          <div className="sd-pv-page" style=${{aspectRatio: laid.pages[preview].w + ' / ' + laid.pages[preview].h}}><${PageSvg} page=${laid.pages[preview]} pi=${preview} ts=${ts} images=${images} bare=${true} /></div>
          <button className="sd-pv-nav next" aria-label=${'Next ' + unit} disabled=${preview >= nPages - 1} onClick=${() => setPreview(x => Math.min(nPages - 1, x + 1))}><${Icon} name="chevR" size=${28} /></button></div>
      </div>` : null}
    </div>`;
  }
  /* a material made before the editor: shown as it was, with a way to continue in the editor */
  function LegacyBridge({row}){
    const app = useApp(); const {nav, showToast} = app;
    async function open(){
      const doc = fromLegacy(row); const nid = crypto.randomUUID();
      const r = Object.assign({id: nid, status: 'draft', regenerated_from: row.id, created_by: me(), history: [{at: new Date().toISOString(), by: me(), action: 'created', note: 'Opened in the editor from an earlier material'}]}, rowFor(doc, []));
      try { await app.brand.api.save('creative_materials', r); await saveVersion(app, r, doc, 'copied', 'Rebuilt from the earlier material'); await app.brand.reload(); nav('creative', {id: nid}); } catch (e) { showToast(e.message); }
    }
    return html`<div><div className="notice small sd-legacy"><strong>Made with the earlier Studio.</strong> It’s kept exactly as it was. <button className="btn btn-ghost btn-sm" id="sd-legacy-open" onClick=${open}>Open an editable copy in the editor</button></div><${CR.CreativeMaterialView} id=${row.id} /></div>`;
  }

  /* ---------- sheets ---------- */
  function AddSectionSheet({close, onAdd}){
    const groups = {}; Object.entries(TYPES).forEach(([id, t]) => { (groups[t.group] = groups[t.group] || []).push([id, t]); });
    return html`<div className="view" style=${{gap: '12px'}}><${SheetHead} title="Add a section" close=${close} />
      ${Object.entries(groups).map(([g, list]) => html`<div key=${g}><p className="eyebrow">${g}</p><div className="sd-addgrid">${list.map(([id, t]) => html`<button key=${id} type="button" className="sd-addbtn" id=${'sd-add-' + id} onClick=${() => onAdd(id)}><strong>${t.label}</strong><small>${t.variants.map(v => VARIANT_LABELS[v] || v).join(' · ')}</small></button>`)}</div></div>`)}</div>`;
  }
  function DesignSheet({close, doc, onTheme, onSettings}){
    const [t, setT] = useState(doc.theme);
    const {ACCENTS: AC, PAPERS: PP} = paletteOf(doc.theme);
    const set = patch => { const nt = Object.assign({}, t, patch, {preset: undefined}); setT(nt); onTheme(Object.assign({}, patch, {preset: undefined})); };
    return html`<div className="view" style=${{gap: '14px'}}><${SheetHead} title="Colors and type" close=${close} />
      <p className="small muted">Everything here stays within the ABG brand: approved colors, the Impact Report typefaces and the official logo.</p>
      <div><p className="eyebrow">Creative direction</p><div className="sd-dir sd-dir-sheet" role="radiogroup" aria-label="Creative direction">${Object.entries(DIRECTIONS).map(([k, d]) => html`<button key=${k} type="button" role="radio" id=${'sd-design-dir-' + k} aria-checked=${doc.theme.direction === k} className=${'sd-dir-opt' + (doc.theme.direction === k ? ' on' : '')} onClick=${() => { const th = Object.assign({}, DIRECTION_THEMES[k], {direction: k}); onTheme(th); setT(Object.assign({}, t, th)); }}><strong>${d.label}</strong><small>${d.desc}</small></button>`)}</div></div>
      <div><p className="eyebrow">Start from a design reference</p><div className="sd-presets">${Object.entries(PRESETS).map(([k, p]) => html`<button key=${k} type="button" className=${'sd-preset' + (doc.theme.preset === k ? ' on' : '')} onClick=${() => { onTheme({preset: k}); setT(Object.assign({}, t, p.theme, {preset: k})); }}><span className="sd-swatches">${[p.theme.accent, p.theme.stat].map(c => html`<i key=${c} style=${{background: AC[c][0]}}></i>`)}<i style=${{background: PP[p.theme.paper], border: '1px solid #ddd'}}></i></span><strong>${p.label}</strong><small>${HEADINGS[p.theme.heading]}</small></button>`)}</div></div>
      <div><p className="eyebrow">Accent color</p><div className="sd-colors">${Object.entries(AC).map(([k, c]) => html`<button key=${k} type="button" className=${'sd-color' + (t.accent === k ? ' on' : '')} aria-label=${k} aria-pressed=${t.accent === k} style=${{background: c[0]}} onClick=${() => set({accent: k})}></button>`)}</div></div>
      <div><p className="eyebrow">Statistics color</p><div className="sd-colors">${Object.entries(AC).map(([k, c]) => html`<button key=${k} type="button" className=${'sd-color' + (t.stat === k ? ' on' : '')} aria-label=${k} style=${{background: c[0]}} onClick=${() => set({stat: k})}></button>`)}</div></div>
      <label className="small">Paper<select className="select select-sm" value=${t.paper} onChange=${e => set({paper: e.target.value})}><option value="white">White</option><option value="cream">Cream</option><option value="warm">Warm cream</option><option value="peach">Warm peach</option><option value="mint">Fresh mint</option></select></label>
      <label className="small">Headings<select className="select select-sm" id="sd-heading" value=${t.heading} onChange=${e => set({heading: e.target.value})}>${Object.entries(HEADINGS).map(([k, l]) => html`<option key=${k} value=${k}>${l}</option>`)}</select></label>
      <label className="small">Spacing<select className="select select-sm" value=${t.density} onChange=${e => set({density: e.target.value})}><option value="airy">Airy</option><option value="balanced">Balanced</option><option value="compact">Compact</option><option value="tight">Tight</option></select></label>
      <div className="row-btns end"><button className="btn btn-primary" onClick=${close}>Done</button></div></div>`;
  }
  function MediaPickerSheet({close, onPick}){
    const app = useApp(); const lib = useLib(); const site = useSite(); const {isAdmin} = app;
    const [q, setQ] = useState(''); const [show, setShow] = useState('approved');
    const items = mediaItems(app, lib, site);
    const list = items.filter(m => (show === 'all' || m.status === 'approved') && (!q || (m.alt + ' ' + m.program + ' ' + m.where).toLowerCase().includes(q.toLowerCase())));
    return html`<div className="view" style=${{gap: '12px'}}><${SheetHead} title="Choose a photo" close=${close} />
      <div className="row-btns"><input className="input" id="sd-media-q" placeholder="Search by program or description" value=${q} onChange=${e => setQ(e.target.value)} /><select className="select select-sm" value=${show} onChange=${e => setShow(e.target.value)}><option value="approved">Approved for use</option><option value="all">All, including awaiting review</option></select></div>
      <p className="small muted">Authentic ABG photography only. Website photos can be used once an administrator approves them for marketing use${isAdmin ? ' (you can approve them in Brand & Resources › Media Library)' : ''}.</p>
      ${list.length ? html`<div className="sd-mgrid">${list.map(m => html`<button key=${m.key} type="button" className="sd-mitem" disabled=${m.status !== 'approved'} onClick=${() => onPick({ref: m.key, src: m.src, alt: m.alt, permission: 'approved', w: m.w, h: m.h})}><${MediaThumb} m=${m} /><small>${m.alt || 'Photo'}</small>${m.status !== 'approved' ? html`<span className="sd-mbadge">Needs review</span>` : null}</button>`)}</div>` : html`<p className="small muted">No photos match. Approve website photos or add photos to the Brand Library.</p>`}</div>`;
  }
  function MediaThumb({m}){
    const app = useApp(); const [u, setU] = useState(typeof m.src === 'string' ? m.src : '');
    useEffect(() => { if (typeof m.src === 'string') { setU(m.src.replace(/\?format=\d+w$/, '') + '?format=300w'); return; } let alive = true; (async () => { try { const api = apiFor(app); const b = m.src.bucket === 'brand' ? await api.brandFile(m.src.path) : await api.materialFile(m.src.path); if (alive) setU(URL.createObjectURL(new Blob([b]))); } catch (e) {} })(); return () => { alive = false; }; }, [srcKey(m.src)]);
    return u ? html`<img src=${u} alt="" loading="lazy" />` : html`<span className="sd-mph"></span>`;
  }
  function mediaItems(app, lib, site){
    const out = [];
    (lib.assets || []).filter(a => /^photos-|^portraits/.test(a.category || '') && (a.status || 'active') === 'active').forEach(a => { const u = assetUse(a, 'print'); out.push({key: 'asset:' + a.id, src: assetSrc(a), alt: a.title, program: (a.tags || []).join(' '), where: 'Brand Library', status: u.allowed ? 'approved' : 'blocked', w: a.width, h: a.height}); });
    ((app.mat && app.mat.content) || []).filter(c => c.kind === 'media' && c.status === 'approved').forEach(c => out.push({key: 'media:' + c.id, src: {bucket: 'materials', path: c.media_path}, alt: c.media_alt || c.title, program: c.program || '', where: 'Content Bank', status: 'approved'}));
    const byStatus = new Map((site.media || []).map(m => [m.src, m]));
    ((site.kb && site.kb.media) || []).forEach(m => { const row = byStatus.get(m.src); if (row && row.status === 'excluded') return; out.push({key: 'site:' + m.src, src: m.src + '?format=1500w', alt: m.alt && !/\.(jpe?g|png)$/i.test(m.alt) ? m.alt : (m.program ? m.program + ' photo' : m.pageTitle + ' photo'), program: m.program, where: 'Website: ' + m.pageTitle, status: row ? row.status : 'review', page: m.page, raw: m.src}); });
    return out;
  }

  /* ================= Home photography =================
     An approved ABG photo on Home, chosen from the same Media Library (Brand Library photos that pass consent checks,
     approved Content Bank media and approved website photos) where an administrator has turned on "Allow homepage
     display" (config/settings › homePhotos: {key: {focus: {x, y}}}). One photo per page load: it stays while you
     move around the Hub, a reload picks again, and the same photo isn't shown twice in a row when there's a choice.
     An unapproved, revoked or deleted photo drops out automatically; a photo that won't load is replaced; with none,
     Home shows the ABG composition on its own. No AI is involved. */
  const MIN_HOME_W = 900;
  let HOME_PICK = null;
  function homeCandidates(app, lib, site){
    const chosen = (app.settings && app.settings.homePhotos) || {};
    return mediaItems(app, lib, site).filter(m => m.status === 'approved' && chosen[m.key] && !(m.w && m.w < MIN_HOME_W));
  }
  const urlCache = new Map();
  async function photoUrl(app, m, size){
    if (typeof m.src === 'string') return m.src.replace(/\?format=\d+w$/, '') + '?format=' + (size || 1500) + 'w';
    const k = srcKey(m.src); if (urlCache.has(k)) return urlCache.get(k);
    const api = apiFor(app); const b = m.src.bucket === 'brand' ? await api.brandFile(m.src.path) : await api.materialFile(m.src.path);
    const u = URL.createObjectURL(new Blob([b])); urlCache.set(k, u); return u;
  }
  const imgSize = url => new Promise((res, rej) => { const im = new Image(); im.onload = () => (im.naturalWidth ? res({w: im.naturalWidth, h: im.naturalHeight}) : rej(new Error('empty'))); im.onerror = () => rej(new Error('load')); im.src = url; });
  const lsGet = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  function HomePhoto(){
    const app = useApp(); const lib = useLib(); const site = useSite();
    const chosen = (app.settings && app.settings.homePhotos) || {};
    const cands = homeCandidates(app, lib, site);
    const keys = cands.map(m => m.key).join('|');
    const [shown, setShown] = useState(null);
    useEffect(() => {
      let alive = true;
      (async () => {
        if (HOME_PICK && !cands.some(m => m.key === HOME_PICK)) HOME_PICK = null;
        const tried = new Set();
        for (;;) {
          let m = HOME_PICK ? cands.find(x => x.key === HOME_PICK) : null;
          if (!m) {
            const rest = cands.filter(x => !tried.has(x.key));
            if (!rest.length) { if (alive) setShown(null); return; }
            const last = lsGet('abg-home-photo'); const fresh = rest.length > 1 ? rest.filter(x => x.key !== last) : rest;
            m = fresh[Math.floor(Math.random() * fresh.length)]; HOME_PICK = m.key; lsSet('abg-home-photo', m.key);
          }
          tried.add(m.key);
          try {
            const url = await photoUrl(app, m, 1500); const d = await imgSize(url);
            if (alive) setShown({key: m.key, url, w: d.w, h: d.h, alt: m.alt, focus: (chosen[m.key] || {}).focus || null});
            return;
          } catch (e) { HOME_PICK = null; }
        }
      })();
      return () => { alive = false; };
    }, [keys, JSON.stringify(chosen)]);
    return html`<div className=${'home-photo' + (shown ? ' has-photo' : '')} id="home-photo" data-photo=${shown ? shown.key : ''}><${MK.HomeArt} photo=${shown} alt=${shown && shown.alt} /></div>`;
  }
  /* administrators: choose the photo's focal point so faces stay in view at every screen size */
  function FrameSheet({app, m, initial, close, onSave}){
    const [f, setF] = useState(initial || {x: 0.5, y: 0.4}); const [img, setImg] = useState(null); const [err, setErr] = useState('');
    useEffect(() => { let alive = true; (async () => { try { const url = await photoUrl(app, m, 1500); const d = await imgSize(url); if (alive) setImg({url, w: d.w, h: d.h}); } catch (e) { if (alive) setErr('This photo couldn’t be loaded.'); } })(); return () => { alive = false; }; }, []);
    const pick = e => { const r = e.currentTarget.getBoundingClientRect(); setF({x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))}); };
    const key = e => { const d = e.shiftKey ? 0.1 : 0.03; const n = {ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d]}[e.key]; if (!n) return; e.preventDefault(); setF(o => ({x: Math.max(0, Math.min(1, o.x + n[0])), y: Math.max(0, Math.min(1, o.y + n[1]))})); };
    return html`<div className="view frame-sheet"><${SheetHead} title="Frame for the homepage" close=${close} />
      <p className="small muted">Click the most important part of the photo, usually a face. Home keeps it in view at every screen size. Arrow keys move the point.</p>
      ${err ? html`<p className="error">${err}</p>` : !img ? html`<div className="skeleton"></div>` : html`<div className="frame-grid">
        <div className="frame-pick" id="frame-pick" role="slider" tabIndex="0" aria-label="Focal point" aria-valuetext=${Math.round(f.x * 100) + '% across, ' + Math.round(f.y * 100) + '% down'} onClick=${pick} onKeyDown=${key}><img src=${img.url} alt="" /><span className="frame-dot" style=${{left: (f.x * 100) + '%', top: (f.y * 100) + '%'}}></span></div>
        <div className="frame-preview"><p className="eyebrow">On Home</p><${MK.HomeArt} id="frame-prev" photo=${Object.assign({}, img, {focus: f})} alt="" /></div>
      </div>`}
      <div className="row-btns"><button className="btn btn-primary" id="frame-save" disabled=${!img} onClick=${() => onSave(f)}>Save framing</button><button className="btn btn-quiet" onClick=${close}>Cancel</button></div>
    </div>`;
  }

  /* ================= Brand & Resources ================= */
  const RTABS = [['website', 'Official ABG Website', 'globe'], ['programs', 'Program Knowledge', 'layers'], ['references', 'Reference Documents', 'books'], ['brand', 'Brand Library', 'palette'], ['media', 'Media Library', 'image'], ['design', 'Design References', 'grid']];
  function ResourcesView({params}){
    const {nav} = useApp(); const p = params || {};
    const sub = p.sub === 'library' ? 'brand' : p.sub || (p.tab === 'references' ? 'references' : p.tab === 'templates' ? 'design' : 'website');
    if (sub === 'media') return html`<div className="sd-res sd-res-solo"><div className="sd-res-main"><${MediaPane} /></div></div>`;
    return html`<div className="sd-res">
      <nav className="sd-res-nav" aria-label="Brand and resources">${RTABS.filter(t => t[0] !== 'media').map(([id, label, icon]) => html`<button key=${id} type="button" id=${'sd-res-' + id} aria-current=${sub === id ? 'page' : null} className=${sub === id ? 'on' : ''} onClick=${() => nav('materials', {tab: 'resources', sub: id})}><${Icon} name=${icon} size=${17} /><span>${label}</span></button>`)}</nav>
      <div className="sd-res-main">${sub === 'website' ? html`<${WebsitePane} />` : sub === 'programs' ? html`<${ProgramsPane} />` : sub === 'references' ? html`<${CR.CreativeReferences} />` : sub === 'brand' ? html`<section className="sd-pane"><${BR.BrandLibraryView} params=${p.brand || {}} embedded=${true} /></section>` : sub === 'media' ? html`<${MediaPane} />` : html`<${DesignPane} params=${p} />`}</div>
    </div>`;
  }
  function SetupNote(){ const {isAdmin} = useApp(); return html`<div className="notice small"><p><strong>Website knowledge isn’t set up on the server yet.</strong></p><p>${isAdmin ? 'Run supabase/creative-studio.sql in the Supabase SQL Editor, then reload.' : 'Ask an administrator to finish the Material Builder setup.'} Until then the Studio uses the Impact Journal, reference documents and the Brand Library.</p></div>`; }
  function WebsitePane(){
    const app = useApp(); const {isAdmin, showToast} = app; const site = useSite();
    const [filter, setFilter] = useState('all');
    if (site.state === 'missing') return html`<${SetupNote} />`;
    const s = site.sync || {}; const kb = site.kb;
    const rows = site.rows.slice().sort((a, b) => String(a.path).localeCompare(String(b.path)));
    const shown = rows.filter(r => filter === 'all' || (filter === 'changed' ? r.status === 'changed' : filter === 'removed' ? r.status === 'removed' : filter === 'excluded' ? r.excluded : true));
    const kindOf = r => { const pg = kb && kb.pages.find(x => x.url === r.url); return pg ? pg.kind : ''; };
    const setRow = async (r, patch) => { try { await site.api.sitePut(Object.assign({}, r, patch)); await site.reload(); } catch (e) { showToast(e.message); } };
    const setSync = async patch => { try { await site.api.siteSyncPut(Object.assign({}, s, patch)); await site.reload(); } catch (e) { showToast(e.message); } };
    return html`<section className="sd-pane" id="sd-website">
      <header className="sd-pane-head"><div><h2>Official ABG Website</h2><p className="muted small">${SITE.origin.replace('https://', '')} is the main source for programs, mission, partnerships and ways to get involved. The Studio keeps a searchable copy instead of reading the site every time.</p></div>
        <button className="btn btn-primary btn-sm" id="sd-sync" disabled=${site.running} onClick=${site.refresh}><${Icon} name="refresh" size=${16} /> ${site.running ? 'Reading…' : 'Refresh now'}</button></header>
      <div className="sd-syncbar">
        <span><small>Last read</small><strong id="sd-lastread">${s.last_ok_at ? ago(s.last_ok_at) : 'Never'}</strong></span>
        <span><small>Pages</small><strong>${rows.filter(r => !r.excluded && r.status !== 'removed').length}</strong></span>
        <span><small>Programs</small><strong>${kb ? kb.programs.filter(x => !x.notIndexed).length : 0}</strong></span>
        <span><small>Schedule</small><strong>${s.auto === false ? 'Manual only' : 'Every ' + (s.interval_days || 7) + ' days'}</strong></span>
      </div>
      ${site.running ? html`<p className="mt-busy small" role="status" id="sd-syncprog"><span className="mt-spin" aria-hidden="true"></span> ${site.progress}</p>` : null}
      ${s.status === 'error' || site.error ? html`<p className="notice small" id="sd-syncerr"><strong>The last refresh had a problem:</strong> ${s.error || site.error} The last good copy of every page is still used.</p>` : s.error ? html`<p className="small muted">${s.error}</p>` : null}
      ${site.lastSummary ? html`<p className="small" id="sd-syncsum">Found ${site.lastSummary.found} pages: ${site.lastSummary.added} new, ${site.lastSummary.changed} changed, ${site.lastSummary.unchanged} unchanged, ${site.lastSummary.removed} removed${site.lastSummary.failed ? ', ' + site.lastSummary.failed + ' could not be read' : ''}.</p>` : null}
      ${isAdmin ? html`<div className="sd-admin small"><label className="check"><input type="checkbox" checked=${s.auto !== false} onChange=${e => setSync({auto: e.target.checked})} /> Refresh automatically</label><label>every <select className="select select-sm" value=${s.interval_days || 7} onChange=${e => setSync({interval_days: +e.target.value})}>${[1, 3, 7, 14, 30].map(n => html`<option key=${n} value=${n}>${n}</option>`)}</select> days</label><span className="muted">Only pages on the approved website are read, robots.txt is respected, and pages are read one at a time.</span></div>` : null}
      ${kb && kb.conflicts.length ? html`<div className="sd-conflicts" id="sd-conflicts"><h3>Figures that disagree</h3>${kb.conflicts.map(c => html`<div key=${c.topic} className="sd-conflict"><p><strong>${c.topic}</strong>: ${c.values.map(v => v.raw + ' on ' + v.title).join(' · ')}</p>${c.resolved ? html`<p className="small">Resolved: ${c.resolved.value}${c.resolved.by ? ' (' + String(c.resolved.by).split('@')[0] + ')' : ''}</p>` : html`<p className="small muted">Neither is used in new materials until an administrator confirms the current figure.</p>`}
        ${isAdmin ? html`<div className="row-btns">${[...new Set(c.values.map(v => v.value))].map(v => html`<button key=${v} className="btn btn-ghost btn-sm" onClick=${() => setSync({resolutions: Object.assign({}, s.resolutions || {}, {[c.topic]: {value: v, by: me(), at: new Date().toISOString()}})})}>Use ${v}</button>`)}${c.resolved ? html`<button className="btn btn-quiet btn-sm" onClick=${() => { const rr = Object.assign({}, s.resolutions || {}); delete rr[c.topic]; setSync({resolutions: rr}); }}>Clear</button>` : null}</div>` : null}</div>`)}</div>` : null}
      <div className="row-between"><h3>Pages</h3><select className="select select-sm" value=${filter} onChange=${e => setFilter(e.target.value)}><option value="all">All pages</option><option value="changed">Changed since last check</option><option value="removed">Removed from the site</option><option value="excluded">Excluded</option></select></div>
      ${!rows.length ? html`<p className="small muted">The website hasn’t been read yet. ${site.running ? '' : 'Choose Refresh now.'}</p>` : html`<ul className="sd-pages" id="sd-pagelist">${shown.map(r => html`<li key=${r.url} className=${r.excluded ? 'excluded' : ''}>
        <span className="sd-pmain"><strong>${r.title || r.path}</strong><small><a href=${r.url} target="_blank" rel="noopener noreferrer">${r.path}</a> · ${KIND_LABEL[kindOf(r)] || 'Page'} · read ${fmtDate(r.fetched_at)}${r.changed_at ? ' · changed ' + fmtDate(r.changed_at) : ''}</small></span>
        <span className="sd-pstat">${r.status === 'changed' ? html`<${Pill} tone="blue">Changed<//>` : r.status === 'removed' ? html`<${Pill} tone="warn">Removed<//>` : null}${r.excluded ? html`<${Pill} tone="outline">Excluded<//>` : null}${r.error ? html`<${Pill} tone="warn">Last read failed<//>` : null}</span>
        ${isAdmin ? html`<button className="btn btn-quiet btn-sm" onClick=${() => setRow(r, {excluded: !r.excluded})}>${r.excluded ? 'Include' : 'Exclude'}</button>` : null}
      </li>`)}</ul>`}
    </section>`;
  }
  function ProgramsPane(){
    const {isAdmin, showToast} = useApp(); const site = useSite(); const [edit, setEdit] = useState(null); const [val, setVal] = useState('');
    if (site.state === 'missing') return html`<${SetupNote} />`;
    const kb = site.kb; if (!kb) return html`<div className="skeleton mt-skel"></div>`;
    const groups = [['program', 'Youth programs'], ['artist_program', 'Artist programs'], ['initiative', 'Special initiatives']];
    const saveSummary = async p => { const r = site.rows.find(x => x.url === p.url); if (!r) return; try { await site.api.sitePut(Object.assign({}, r, {overrides: Object.assign({}, r.overrides || {}, {summary: asStr(val) || undefined})})); setEdit(null); await site.reload(); } catch (e) { showToast(e.message); } };
    return html`<section className="sd-pane" id="sd-programs">
      <header className="sd-pane-head"><div><h2>Program Knowledge</h2><p className="muted small">What the Studio knows about each program and initiative, organized the way the website’s menu organizes them. Activities stay with their program.</p></div></header>
      ${!kb.programs.length ? html`<p className="small muted">Nothing yet. Read the website first (Official ABG Website › Refresh now).</p>` : groups.map(([k, label]) => { const list = kb.programs.filter(p => p.kind === k); return list.length ? html`<div key=${k} className="sd-pgroup"><h3>${label}</h3>${list.map(p => html`<article key=${p.id} className="sd-prog">
        <header><h4>${p.name}</h4>${p.notIndexed ? html`<${Pill} tone="outline">Listed in the menu; page not read yet<//>` : html`<a className="small" href=${p.url} target="_blank" rel="noopener noreferrer">${p.url.replace(SITE.origin, '')}</a>`}</header>
        ${edit === p.id ? html`<div><textarea className="textarea" rows="3" value=${val} onChange=${e => setVal(e.target.value)}></textarea><div className="row-btns"><button className="btn btn-primary btn-sm" onClick=${() => saveSummary(p)}>Save correction</button><button className="btn btn-quiet btn-sm" onClick=${() => setEdit(null)}>Cancel</button></div></div>` : html`<p className="small">${p.summary || p.tagline || html`<span className="muted">No description read yet.</span>`}</p>`}
        ${(p.activities || []).length ? html`<p className="small"><span className="muted">Activities:</span> ${p.activities.join(' · ')}</p>` : null}
        ${(p.sites || []).length ? html`<p className="small"><span className="muted">Runs at (website list):</span> ${p.sites.slice(0, 12).map(s => s.name + (s.current ? '*' : '')).join(' · ')}${p.sites.length > 12 ? ' …' : ''}</p>` : null}
        ${isAdmin && !p.notIndexed && edit !== p.id ? html`<button className="link-btn small" onClick=${() => { setEdit(p.id); setVal(p.summary || ''); }}>Correct the description</button>` : null}
      </article>`)}</div>` : null; })}
      ${kb.quotes.length ? html`<div className="sd-pgroup"><h3>Testimonials published on the website</h3><ul className="small">${kb.quotes.map((q, i) => html`<li key=${i}>“${trunc(q.text, 160)}” <span className="muted">— ${/\bage\s*\d/i.test(q.attribution) ? 'a young person (name not reused in materials)' : q.attribution || 'unattributed'}, ${q.title}</span></li>`)}</ul></div>` : null}
    </section>`;
  }
  function MediaPane(){
    const app = useApp(); const {isAdmin, showToast} = app; const lib = useLib(); const site = useSite();
    const [q, setQ] = useState(''); const [show, setShow] = useState('all');
    const items = mediaItems(app, lib, site).filter(m => (show === 'all' || (show === 'review' ? m.status === 'review' : show === 'approved' ? m.status === 'approved' : m.where.startsWith(show))) && (!q || (m.alt + ' ' + m.program + ' ' + m.where).toLowerCase().includes(q.toLowerCase())));
    const decide = async (m, status) => { try { await site.api.siteMediaPut({src: m.raw, page_url: m.page, alt: m.alt, program: m.program, status, updated_by: me()}); await site.reload(); } catch (e) { showToast(e.message); } };
    const hp = (app.settings && app.settings.homePhotos) || {};
    const setHome = async (m, patch) => {
      const next = Object.assign({}, hp); if (patch === null) delete next[m.key]; else next[m.key] = Object.assign({}, next[m.key] || {}, patch, {key: m.key, by: me(), at: new Date().toISOString()});
      const list = Object.values(next); const ref = app.caps.db.doc('config/settings');
      const ok = await app.safeWrite(async () => { try { await ref.update({homePhotoList: list, updatedAt: new Date().toISOString()}); } catch (e) { if (e && e.code === 'invalid_argument') await ref.set(Object.assign({}, app.settings, {homePhotos: undefined, homePhotoList: list, updatedAt: new Date().toISOString()})); else throw e; } });
      if (ok !== false) showToast(patch === null ? 'Removed from the homepage' : patch.focus ? 'Framing saved' : 'Allowed on the homepage');
    };
    const frame = m => app.openSheet(close => html`<${FrameSheet} app=${app} m=${m} initial=${(hp[m.key] || {}).focus} close=${close} onSave=${f => { close(); setHome(m, {focus: f}); }} />`);
    const onHome = Object.keys(hp).length;
    /* every public website photo still awaiting review, in one step (an administrator's decision, confirmed first) */
    const pending = mediaItems(app, lib, site).filter(m => m.status === 'review' && m.raw && m.where.startsWith('Website'));
    const [bulk, setBulk] = useState('');
    const approveAll = () => app.openSheet(close => html`<${ConfirmSheet} close=${close} title=${'Approve ' + pending.length + ' website photos?'} body="Each photo is already public on artsbridgingthegap.org. Approving them lets the Material Builder use them in materials. You can unapprove or exclude any photo later." confirmLabel="Approve all" onConfirm=${async () => { close(); let n = 0; for (const m of pending) { setBulk('Approving ' + (++n) + ' of ' + pending.length + '…'); try { await site.api.siteMediaPut({src: m.raw, page_url: m.page, alt: m.alt, program: m.program, status: 'approved', updated_by: me()}); } catch (e) { showToast(e.message); break; } } await site.reload(); setBulk(''); showToast(n + ' photos approved.'); }} />`);
    return html`<section className="sd-pane" id="sd-media">
      <header className="sd-pane-head"><div><h2>Photos</h2><p className="muted small">From the Brand Library, the Content Bank and the website. A website photo is public, but an administrator still approves each one before it’s used.</p></div></header>
      <p className="small muted" id="sd-home-count">${onHome ? onHome + ' photo' + (onHome === 1 ? ' is' : 's are') + ' allowed on the homepage. One is chosen each time the Hub opens.' : 'No photos are on the homepage yet.'}${isAdmin ? ' Approved photos can be allowed with “Allow homepage display”.' : ''}</p>
      ${isAdmin && pending.length > 1 ? html`<p className="row-btns"><button className="btn btn-ghost btn-sm" id="sd-approve-all" disabled=${!!bulk} onClick=${approveAll}>${bulk || 'Approve all ' + pending.length + ' website photos awaiting review'}</button></p>` : null}
      <div className="row-btns sd-media-bar"><input className="input" placeholder="Search photos" value=${q} onChange=${e => setQ(e.target.value)} /><select className="select select-sm" id="sd-media-show" value=${show} onChange=${e => setShow(e.target.value)}><option value="all">All photos</option><option value="approved">Approved for use</option><option value="review">Awaiting review</option><option value="Website">From the website</option><option value="Brand Library">Brand Library</option></select></div>
      ${items.length ? html`<div className="sd-mgrid big">${items.map(m => html`<figure key=${m.key} className="sd-mcard"><${MediaThumb} m=${m} /><figcaption><strong>${m.alt || 'Photo'}</strong><small>${m.where}${m.program ? ' · ' + m.program : ''}</small>
        <span className=${'sd-mstat ' + m.status}>${m.status === 'approved' ? 'Approved for use' : m.status === 'review' ? 'Awaiting review' : 'Not usable (consent or permissions)'}</span>
        ${m.status === 'approved' ? (isAdmin ? html`<span className="sd-home-ctl">${m.w && m.w < MIN_HOME_W ? html`<small className="muted">Too small for the homepage</small>` : html`<label className="sd-home-ok"><input type="checkbox" className="sd-home-check" checked=${!!hp[m.key]} onChange=${e => setHome(m, e.target.checked ? {} : null)} /> Allow homepage display</label>${hp[m.key] ? html`<button type="button" className="link-btn small sd-home-frame" onClick=${() => frame(m)}>Frame</button>` : null}`}</span>` : hp[m.key] ? html`<small className="muted">Shown on the homepage</small>` : null) : null}
        ${isAdmin && m.raw ? html`<span className="row-btns">${m.status !== 'approved' ? html`<button className="btn btn-ghost btn-sm sd-approve-photo" onClick=${() => decide(m, 'approved')}>Approve</button>` : html`<button className="btn btn-quiet btn-sm" onClick=${() => decide(m, 'review')}>Unapprove</button>`}<button className="btn btn-quiet btn-sm" onClick=${() => decide(m, 'excluded')}>Exclude</button></span>` : null}</figcaption></figure>`)}</div>` : html`<p className="small muted">No photos yet.</p>`}
    </section>`;
  }
  function DesignPane({params}){
    const [legacy, setLegacy] = useState(false);
    return html`<section className="sd-pane"><header className="sd-pane-head"><div><h2>Design References</h2><p className="muted small">Established ABG looks the Studio designs from. They guide typography, color and hierarchy; they are not fixed layouts, so two materials of the same type can look different and still belong together.</p></div></header>
      <div className="sd-dref">${Object.entries(PRESETS).map(([k, p]) => html`<article key=${k}><span className="sd-swatches big">${[p.theme.accent, p.theme.stat].map(c => html`<i key=${c} style=${{background: ACCENTS[c][0]}}></i>`)}<i style=${{background: PAPERS[p.theme.paper], border: '1px solid #ddd'}}></i></span><h3>${p.label}</h3><p className="small muted">${HEADINGS[p.theme.heading]} headings · ${p.theme.paper === 'cream' ? 'warm cream' : 'white'} paper · ${p.theme.density} spacing</p></article>`)}</div>
      <details className="sec" open=${legacy} onToggle=${e => setLegacy(e.target.open)}><summary><span>Template settings from the earlier Studio</span><${Icon} name="chev" size=${18} /></summary><div className="sec-body">${legacy ? html`<${CR.ManageTemplates} params=${params} />` : null}</div></details>
    </section>`;
  }
  return {StudioHome, StudioEditor, ResourcesView, useSite, DocPreview, HomePhoto};
}
