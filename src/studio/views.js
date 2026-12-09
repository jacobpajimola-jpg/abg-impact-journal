/* Creative Studio interface: the creation screen ("What would you like to create?"), the editing studio (canvas,
 * minimal toolbar, outline, AI refinement, sources, checks, versions) and Brand & Resources (official website,
 * reference documents, program knowledge, brand guidelines, media library, design references). */
import { TYPES, VARIANT_LABELS, ACCENTS, PAPERS, HEADINGS, PRESETS, CATEGORY_RULES, SOURCE_CLASSES, normalizeDoc, normalizeSection, applyOps, createHistory, getField, fieldKind, newId, clone, SCHEMA } from './schema.js';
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
import { currentGuide, assetResolver, assetSrc } from '../brand/library.js';
import { retrieveReferences, activeRefs } from '../creative/references.js';

const CAT_LABEL = {one_pager: 'One-Pager', impact_report: 'Impact Report', partnership_packet: 'Partnership Packet', slide_deck: 'Slide Deck'};
const EXAMPLES = [
  'Create a one-page document for Malibu Elementary teachers introducing ABG’s programs, explaining their classroom relevance and showing teachers how they can get involved.',
  'A donor-facing impact report on the past year, with verified outcomes and one approved story.',
  'A partnership packet for a potential school partner in Hollywood.',
  'An eight-slide deck introducing ABG to a corporate volunteer team.',
];
const ago = iso => { if (!iso) return 'never'; const d = (Date.now() - Date.parse(iso)) / 864e5; return d < 1 / 24 ? 'just now' : d < 1 ? Math.round(d * 24) + ' h ago' : Math.round(d) + ' day' + (Math.round(d) === 1 ? '' : 's') + ' ago'; };
const srcKey = s => typeof s === 'string' ? s : JSON.stringify(s || '');

export function createStudioUI(ui){
  const {html, useState, useEffect, useMemo, useRef, useCallback, useApp, Icon, Pill, Field, SheetHead, ConfirmSheet, fmtDate, asStr, trunc, h, CR, BR, EX} = ui;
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
  function PageSvg({page, pi, ts, images, sel, hover, boxes, onPick, onDbl, onHover, editing}){
    const id = 'pg' + pi;
    return html`<svg className="sd-page" viewBox=${'0 0 ' + page.w + ' ' + page.h} role="img" aria-label=${'Page ' + (pi + 1)} data-page=${pi} onMouseLeave=${() => onHover && onHover(null)}>
      <rect x="0" y="0" width=${page.w} height=${page.h} fill=${page.bg || '#FFFFFF'} />
      ${page.els.map((e, i) => {
        const pick = ev => { ev.stopPropagation(); onPick && onPick(e, ev); };
        const dbl = ev => { ev.stopPropagation(); onDbl && onDbl(e); };
        const over = () => onHover && onHover(e.sec || null);
        const common = {key: e.id || i, 'data-sec': e.sec || null, 'data-field': e.field || null, 'data-role': e.role, onClick: pick, onDoubleClick: dbl, onMouseEnter: over, className: e.sec ? 'sd-el' : null};
        if (e.type === 'text') { if (editing && editing.sec === e.sec && editing.field === e.field) return null; return html`<g ...${common}><rect x=${e.x} y=${e.y} width=${e.w} height=${Math.max(e.h || 0, 4)} fill="transparent" /><${TextEl} e=${e} ts=${ts} /></g>`; }
        if (e.type === 'rect' && e.role === 'placeholder') return html`<g ...${common}><rect x=${e.x} y=${e.y} width=${e.w} height=${e.h} fill=${e.fill || '#EEE'} stroke="#B9B2A6" strokeDasharray="5 4" /><text x=${e.x + e.w / 2} y=${e.y + e.h / 2 + 4} textAnchor="middle" fontSize=${Math.min(12, e.h / 3)} fill="#55525C" fontFamily="csf-lato-700">${e.placeholderText || 'Placeholder'}</text></g>`;
        if (e.type === 'rect') return e.slant ? html`<path ...${common} d=${slantPath(e)} fill=${e.fill} opacity=${e.opacity == null ? 1 : e.opacity} />` : html`<rect ...${common} x=${e.x} y=${e.y} width=${e.w} height=${e.h} rx=${e.radius || 0} fill=${e.fill || 'none'} stroke=${e.stroke || 'none'} strokeWidth=${e.strokeWidth || 0} opacity=${e.opacity == null ? 1 : e.opacity} />`;
        if (e.type === 'path') return html`<path key=${e.id || i} d=${pathD(e.pts)} fill="none" stroke=${e.stroke} strokeWidth=${e.width || 1} strokeLinecap="round" strokeLinejoin="round" opacity=${e.opacity == null ? 1 : e.opacity} pointerEvents="none" aria-hidden="true" />`;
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

  /* ================= Creative Studio: "What would you like to create?" ================= */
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
    const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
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
        const req = asStr(request) || (src ? 'A ' + (CAT_LABEL[srcCat] || 'material').toLowerCase() + ' like “' + src.title + '”' : '');
        const out = await generate(req, hint, ctx, setBusy);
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
    return html`<div className="sd-home">
      <section className="sd-create" aria-labelledby="sd-create-h">
        <h2 id="sd-create-h">What would you like to create?</h2>
        ${p.adapt && src ? html`<p className="notice small" id="sd-adapting"><strong>Adapting “${src.title}”.</strong> Choose the new audience; the Studio makes a new draft for them from current knowledge. The original stays as it is.</p>` : null}
        ${p.from && !p.keep && src ? html`<p className="notice small"><strong>Regenerating “${src.title}”</strong> with the latest website, Impact Journal and brand information. The original stays as it is.</p>` : null}
        ${p.brief && p.brief.storyIds && p.brief.storyIds.length ? html`<p className="notice small" id="cs-story-pick">Features the story you chose from the Story Library. Only its approved content is used.</p>` : null}
        <p className="muted">Describe what you need. The Studio works out the audience, purpose and format, finds what ABG knows about it, and designs an editable draft.</p>
        <textarea id="sd-request" className="textarea sd-request" rows="4" placeholder=${EXAMPLES[0]} value=${request} onChange=${e => setRequest(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) create(); }}></textarea>
        <div className="sd-chips" role="group" aria-label="Material type (optional)">${Object.entries(CAT_LABEL).map(([id, label]) => html`<button key=${id} type="button" className=${'chip' + (cat === id ? ' on' : '')} aria-pressed=${cat === id} onClick=${() => setCat(cat === id ? '' : id)}>${label}</button>`)}</div>
        <div className="sd-dir" role="radiogroup" aria-label="Creative direction (optional)">
          <span className="sd-dir-label">Look</span>
          ${Object.entries(DIRECTIONS).map(([k, d]) => html`<button key=${k} type="button" role="radio" id=${'sd-dir-' + k} aria-checked=${dir === k} className=${'sd-dir-opt' + (dir === k ? ' on' : '')} title=${d.desc} onClick=${() => setDir(k)}>${d.label}</button>`)}
        </div>
        <div className="sd-create-foot">
          <div className="sd-create-opts">
            <button type="button" className="link-btn small" id="sd-refs" onClick=${() => openSheet(close => html`<${CR.RefPickerSheet} picks=${refs.map(id => ({id, use: 'all'}))} onSave=${pk => { setRefs(pk.map(x => x.id)); close(); }} close=${close} />`)}><${Icon} name="link" size=${15} /> ${refs.length ? refs.length + ' reference' + (refs.length === 1 ? '' : 's') + ' chosen' : 'Optional reference materials'}</button>
            <button type="button" className="link-btn small" id="sd-adv" aria-expanded=${adv} onClick=${() => setAdv(a => !a)}>${adv ? 'Hide' : 'More'} options</button>
          </div>
          <button className="btn btn-primary sd-go" id="sd-create" disabled=${(!asStr(request) && !(p.adapt && src)) || !!busy} onClick=${create}><${Icon} name="spark" size=${18} /> Create material</button>
        </div>
        ${adv ? html`<div className="sd-adv">
          <label className="small">Audience<select className="select select-sm" id="sd-aud" value=${aud} onChange=${e => setAud(e.target.value)}><option value="">${p.adapt ? 'Choose an audience' : 'Work it out from the request'}</option>${[['schools', 'Schools and teachers'], ['individual_donors', 'Individual donors'], ['major_donors', 'Major donors'], ['foundations', 'Foundations'], ['corporate', 'Corporate partners'], ['community', 'Community councils'], ['artists', 'Artists and volunteers'], ['general', 'General audiences']].map(([v, l]) => html`<option key=${v} value=${v}>${l}</option>`)}</select></label>
          <label className="small">Length<select className="select select-sm" id="sd-len" value=${pages} onChange=${e => setPages(+e.target.value)} disabled=${cat === 'one_pager'}><option value="0">Automatic</option>${(cat === 'slide_deck' ? [3, 4, 5, 6, 7, 8, 9, 10, 12, 15] : [2, 3, 4, 5, 6, 7, 8, 10, 12]).map(n => html`<option key=${n} value=${n}>${n} ${cat === 'slide_deck' ? 'slides' : 'pages'}</option>`)}</select></label>
          <label className="small">Design<select className="select select-sm" id="sd-preset" value=${preset} onChange=${e => setPreset(e.target.value)}><option value="">Automatic (follows the look)</option>${Object.entries(PRESETS).map(([k, v]) => html`<option key=${k} value=${k}>${v.label}</option>`)}</select></label>
        </div>` : null}
        ${busy ? html`<div className="mt-busy" role="status" id="sd-busy"><span className="mt-spin" aria-hidden="true"></span><span>${busy}</span></div>` : null}
        ${err ? html`<p className="error">${err}</p>` : null}
        ${!caps.sample ? html`<p className="small notice">Claude isn’t available here, so the Studio assembles drafts from ABG’s own words (website, Impact Journal and Brand Library) without rewriting them.</p>` : null}
        ${legacyCount ? html`<p className="small muted">Need an uploaded or Canva design instead? <button className="link-btn" onClick=${() => nav('builder', {})}>Use an uploaded template</button></p>` : null}
        ${!brandReady ? html`<p className="small notice">Drafts can’t be saved until the Brand Library is set up on the server. You can still create, edit and export.</p>` : null}
      </section>
      <section className="sd-knows" aria-label="What the Studio knows">
        <div><${Icon} name="globe" size=${18} /><span><strong>Official website</strong><small>${site.state === 'missing' ? 'Not set up yet' : kb && kb.pages.length ? kb.pages.length + ' pages · ' + kb.programs.filter(x => !x.notIndexed).length + ' programs · read ' + ago(site.sync && site.sync.last_ok_at) : site.running ? 'Reading the website…' : 'Not read yet'}</small></span></div>
        <div><${Icon} name="openbook" size=${18} /><span><strong>Impact Journal</strong><small>Verified figures and approved stories, used only when they fit</small></span></div>
        <div><${Icon} name="books" size=${18} /><span><strong>Reference documents</strong><small>${activeRefs(lib.documents || []).length} uploaded</small></span></div>
        <div><${Icon} name="palette" size=${18} /><span><strong>Brand Library</strong><small>Logo, fonts, colors and approved photos</small></span></div>
        <button className="link-btn small" onClick=${() => nav('materials', {tab: 'resources'})}>Brand & Resources →</button>
      </section>
      ${!request ? html`<section className="sd-examples"><h3 className="small muted">Try</h3>${EXAMPLES.map((x, i) => html`<button key=${i} type="button" className="sd-example" onClick=${() => setRequest(x)}>${x}</button>`)}</section>` : null}
      ${recent.length ? html`<section className="sd-recent"><div className="row-between"><h3>Recent materials</h3><button className="link-btn small" onClick=${() => nav('materials', {tab: 'library'})}>Materials Library →</button></div>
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
    const [panel, setPanel] = useState('ai'); const [outline, setOutline] = useState(() => typeof innerWidth === 'undefined' || innerWidth >= 1000); const [side, setSide] = useState(true);
    const [saveState, setSaveState] = useState('saved');
    const [aiText, setAiText] = useState(''); const [aiBusy, setAiBusy] = useState(''); const [aiResult, setAiResult] = useState(null);
    const [busy, setBusy] = useState('');
    const [versions, setVersions] = useState(null);
    const hist = useRef(createHistory()); const [, bump] = useState(0);
    const saveTimer = useRef(null); const canvasRef = useRef(null); const [cw, setCw] = useState(800);
    const readOnly = !!(rowRef.current && rowRef.current.status !== 'draft');
    const images = useImages(laid && laid.pages, apiFor(app));
    useEffect(() => { measurer().then(setTs); }, []);
    useEffect(() => { const el = canvasRef.current; if (!el || !window.ResizeObserver) return; const ro = new ResizeObserver(() => setCw(el.clientWidth)); ro.observe(el); setCw(el.clientWidth); return () => ro.disconnect(); }, [canvasRef.current]);
    /* reflow and check after every change */
    useEffect(() => { if (!ts || !doc) return; const l = layoutDoc(doc, ts, brand, {auto: false}); const ck = checkDoc(doc, l, {ts, allowed: allowedForDoc(doc), imageErrors: imageErrors(), external: true}); setLaid(l); setChecks(ck);
      /* for quality checks in the browser: what the editor shows (this material only, never stored elsewhere) */
      window.__abgStudio = {id, doc, pages: l.pages.length, checks: ck, pageOf: pageMap(l), fill: l.fill}; }, [doc, ts, brand, images.size]);
    const keyRef = useRef(null); const preEdit = useRef(null); const [menu, setMenu] = useState(false);
    /* opened from the Materials Library with an export already chosen (runs once, when the pages are laid out) */
    const autoRan = useRef(false); const exportRef = useRef(null);
    useEffect(() => { if (!autoExport || autoRan.current || !laid || !ts || !exportRef.current) return; autoRan.current = true; try { history.replaceState(history.state, '', location.href.replace(/([?&])export=[^&]*&?/, '$1').replace(/[?&]$/, '')); } catch (e) {} exportRef.current(autoExport); }, [autoExport, laid, ts]);
    useEffect(() => { const k = e => keyRef.current && keyRef.current(e); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
    if (legacy) return html`<${LegacyBridge} row=${row0} />`;
    if (!doc) return html`<div className="view">${app.brand && app.brand.state !== 'ready' ? html`<div className="skeleton mt-skel"></div>` : html`<div className="empty"><h3>This material isn’t in the library</h3><button className="btn btn-primary" onClick=${() => nav('materials', {tab: 'studio'})}>Creative Studio</button></div>`}</div>`;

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
    keyRef.current = e => { if (editing || /input|textarea|select/i.test((e.target && e.target.tagName) || '')) return; const mod = e.metaKey || e.ctrlKey; if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); } else if (e.key === 'Escape') { setSel(null); setField(null); } };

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
    async function refine(instruction, scopeId){
      if (!asStr(instruction)) return;
      if (!caps.sample) { showToast('Claude isn’t available here. Edit the text directly, or use the layout and design controls.'); return; }
      /* "this photo", "this section": staff mean the one they're looking at, so ask them to select it rather than guess */
      if (!scopeId && /\bthis (photo|photograph|picture|image|section|quote|paragraph|headline)\b/i.test(instruction)) { setAiResult({summary: 'Select it on the page first (click it once), then ask again. Without a selection, the change would apply to the whole document.', changes: [], notes: []}); return; }
      setAiBusy('Thinking about “' + trunc(instruction, 50) + '”…'); setAiResult(null);
      try {
        const r = retrievalFor(instruction);
        const raw = await caps.sample.json(refinePrompt(doc, instruction, scopeId, r, laid ? pageMap(laid) : null, laid ? laid.pages.length : null));
        const res = checkOps(raw, doc, scopeId, r);
        if (!res.changes.length && !(!scopeId && requestedCount(instruction, laid ? laid.pages.length : 0))) { setAiResult({summary: res.summary || 'No change was made.', changes: [], notes: res.notes}); setAiBusy(''); return; }
        /* new sources the change relies on travel with the document */
        const used = new Set(res.doc.sections.flatMap(s => s.sources)); const next = clone(res.doc); used.forEach(sid => { if (!next.sources[sid] && r.sources[sid]) next.sources[sid] = r.sources[sid]; });
        res.changes.forEach(c => { const s = next.sections.find(x => x.id === c.section); if (s) s.ai = 'Changed by Claude: ' + trunc(instruction, 120); });
        hist.current.push(doc, 'AI: ' + trunc(instruction, 40));
        let final = next; let fitNotes = [];
        /* a length stated in the instruction is held even if the proposed changes didn't set it */
        const wantN = !scopeId && final.category !== 'one_pager' ? requestedCount(instruction, laid ? laid.pages.length : final.settings.pages) : 0;
        if (wantN && final.settings.pages !== wantN) final = applyOps(final, [{op: 'pages', count: wantN}], {}).doc;
        /* a document-wide change can change the page structure: plan the pages again and hold the page count;
           a change to one section only reflows */
        if (ts && !scopeId && final.category !== 'one_pager') { setAiBusy('Balancing the pages…'); const f = await enforcePages(final, {ts, brand, sample: caps.sample, r, onStep: setAiBusy}); final = f.doc; fitNotes = f.notes; }
        else if (ts) { const l = layoutDoc(final, ts, brand, {auto: true}); if (l.fixes.length) final = applyOps(final, l.fixes, {}).doc; }
        setDoc(final); persist(final, checks); bump(n => n + 1);
        if (rowRef.current) saveVersion(app, rowRef.current, final, 'ai', 'Claude: ' + trunc(instruction, 120)).catch(() => {});
        setAiResult({summary: res.summary, changes: res.changes, notes: res.notes.concat(fitNotes), undoable: true}); setAiText('');
      } catch (e) { setAiResult({summary: 'That didn’t work: ' + (e.message || 'try again.'), changes: [], notes: []}); }
      setAiBusy('');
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
      if (blocking(checks).length) { showToast('Resolve the errors in the checks before approving.'); setPanel('checks'); setSide(true); return; }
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
    async function openVersions(){ setPanel('versions'); setSide(true); if (rowRef.current) setVersions(await loadVersions(app, rowRef.current)); }
    async function saveNamedVersion(){ const note = window.prompt('Name this version (optional)', ''); if (note === null) return; try { await saveVersion(app, rowRef.current, doc, 'manual', note || 'Saved version'); setVersions(await loadVersions(app, rowRef.current)); showToast('Version saved.'); } catch (e) { showToast(e.message); } }
    async function restore(v){ hist.current.push(doc, 'Restore version ' + v.n); const d = normalizeDoc(v.doc); setDoc(d); persist(d, checks); bump(n => n + 1); try { await saveVersion(app, rowRef.current, d, 'restored', 'Restored version ' + v.n); setVersions(await loadVersions(app, rowRef.current)); } catch (e) {} showToast('Restored version ' + v.n + '. Undo to go back.'); }

    /* ---- layout of the screen ---- */
    const pageW = laid && laid.pages[0] ? laid.pages[0].w : 612;
    const fit = Math.max(0.3, Math.min(doc.format === 'slide' ? 0.62 : 1.4, (cw - 48) / pageW));
    const scale = zoom || fit;
    const errs = blocking(checks); const warns = checks.filter(c => c.level === 'warning');
    const r = rowRef.current; const status = r ? r.status : 'unsaved';
    const selChecks = selSec ? checks.filter(c => c.sec === selSec.id) : [];
    const editEl = editing && laid ? (() => { for (let pi = 0; pi < laid.pages.length; pi++) { const e = laid.pages[pi].els.find(x => x.sec === editing.sec && x.field === editing.field && x.type === 'text'); if (e) return {e, pi}; } return null; })() : null;
    const sourcesOf = s => (s ? s.sources : Object.keys(doc.sources)).map(sid => doc.sources[sid]).filter(Boolean);
    return html`<div className=${'sd-editor' + (outline ? ' with-outline' : '') + (side ? ' with-side' : '')}>
      <header className="sd-top">
        <button className="btn btn-quiet btn-sm" onClick=${() => nav('materials', {tab: 'studio'})}><${Icon} name="back" size=${16} /> Creative Studio</button>
        <input className="sd-title" id="sd-title" aria-label="Title" value=${doc.title} readOnly=${readOnly} onChange=${e => change([{op: 'title', value: e.target.value}], 'Rename', {coalesce: true, autofix: false})} />
        <span className="sd-top-meta"><${Pill} tone=${status === 'approved' ? 'good' : status === 'in_review' ? 'purple' : 'neutral'} dot=${true}>${status === 'unsaved' ? 'Not saved' : status.replace('_', ' ')}<//><span className=${'sd-saved ' + saveState} id="sd-saved">${!r ? 'Not saved: set up the Brand Library to keep drafts' : readOnly ? 'Preserved' : saveState === 'saving' ? 'Saving…' : saveState === 'unsaved' ? 'Unsaved changes' : saveState === 'error' ? 'Not saved' : html`<${Icon} name="check" size=${14} /> Saved`}</span></span>
        <div className="sd-top-btns">
          <div className="cr-menu"><button className="btn btn-ghost btn-sm" id="sd-export" aria-haspopup="menu" aria-expanded=${menu} disabled=${!laid || !!busy} onClick=${() => setMenu(m => !m)}><${Icon} name="download" size=${16} /> Export</button>
            ${menu ? html`<div className="cr-menu-pop sd-export-menu xp-menu" role="menu" aria-label="Export"><${EX.ExportItems} onPick=${k => { setMenu(false); exportAs(k); }} /></div>` : null}</div>
          ${r && !readOnly ? html`<button className="btn btn-ghost btn-sm" id="sd-versions" onClick=${openVersions}><${Icon} name="clock" size=${16} /> Versions</button>` : null}
          ${r && status === 'draft' ? html`<button className="btn btn-purple btn-sm" id="sd-submit" disabled=${!!busy} onClick=${submit}>Send for review</button>` : null}
          ${r && isAdmin && (status === 'draft' || status === 'in_review') ? html`<button className="btn btn-primary btn-sm" id="sd-approve" disabled=${!!busy || errs.length > 0} title=${errs.length ? 'Resolve the errors first' : ''} onClick=${approve}><${Icon} name="check" size=${16} /> Approve</button>` : null}
          ${r && readOnly ? html`<button className="btn btn-primary btn-sm" id="sd-copy" onClick=${editCopy}><${Icon} name="copy" size=${16} /> Edit a copy</button>` : null}
        </div>
      </header>
      ${readOnly ? html`<p className="notice small sd-ro">${status === 'approved' ? 'Approved materials are preserved exactly as they are. Edit a copy to make changes; the copy is a draft until it is approved again.' : 'In review. Return it to draft from the Materials Library to keep editing.'}</p>` : null}
      ${(doc.meta.notes || []).length && !readOnly ? html`<details className="sd-notes small"><summary>${doc.meta.notes.length} note${doc.meta.notes.length === 1 ? '' : 's'} from composing this draft</summary><ul>${doc.meta.notes.map((n, i) => html`<li key=${i}>${n}</li>`)}</ul></details>` : null}
      <div className="sd-toolbar" role="toolbar" aria-label="Editing tools">
        <button className="icon-btn" id="sd-undo" aria-label="Undo" title="Undo" disabled=${readOnly || !hist.current.past.length} onClick=${undo}><${Icon} name="undo" size=${18} /></button>
        <button className="icon-btn" id="sd-redo" aria-label="Redo" title="Redo" disabled=${readOnly || !hist.current.future.length} onClick=${redo}><${Icon} name="redo" size=${18} /></button>
        <span className="sd-tsep"></span>
        <button className="icon-btn" id="sd-text" aria-label="Edit text" title="Edit the selected text" disabled=${!selSec || readOnly} onClick=${() => { const f = field && fieldKind(selSec.type, field) !== 'photo' ? field : Object.keys(selSec.fields).find(k => ['line', 'title', 'para'].includes(fieldKind(selSec.type, k))); if (f) startEdit(selSec.id, f); }}><${Icon} name="type" size=${18} /></button>
        <button className="icon-btn" id="sd-image" aria-label="Replace image" title="Replace the photo" disabled=${!selSec || readOnly || !Object.values(TYPES[selSec.type].fields).some(v => v === 'photo' || v === 'photos')} onClick=${() => replacePhoto(selSec.id, field && /^photo/.test(field) ? field : TYPES[selSec.type].fields.photo ? 'photo' : 'photos.0')}><${Icon} name="image" size=${18} /></button>
        <button className="icon-btn" id="sd-layout" aria-label="Change layout" title=${selSec ? 'Next layout for this section' : 'New design, same content'} disabled=${readOnly} onClick=${cycleLayout}><${Icon} name="grid" size=${18} /></button>
        <button className="icon-btn" id="sd-design" aria-label="Colors and type" title="Colors and type" disabled=${readOnly} onClick=${design}><${Icon} name="palette" size=${18} /></button>
        <button className="icon-btn" id="sd-add" aria-label="Add section" title="Add a section" disabled=${readOnly} onClick=${() => addSection(sel)}><${Icon} name="plus" size=${18} /></button>
        <span className="sd-tsep"></span>
        <button className="btn btn-quiet btn-sm sd-zoom" id="sd-zoom" onClick=${() => setZoom(z => z ? 0 : 1)}>${zoom ? '100%' : 'Fit'}</button>
        <button className="icon-btn sd-panel-toggle" aria-label="Outline" aria-pressed=${outline} title="Outline" onClick=${() => setOutline(o => !o)}><${Icon} name="list" size=${18} /></button>
        <button className="icon-btn sd-panel-toggle" aria-label="Refine panel" aria-pressed=${side} title="Refine and details" onClick=${() => setSide(o => !o)}><${Icon} name="spark" size=${18} /></button>
      </div>
      ${busy ? html`<div className="mt-busy" role="status"><span className="mt-spin" aria-hidden="true"></span><span>${busy}</span></div>` : null}
      <div className="sd-body">
        ${outline ? html`<nav className="sd-outline" aria-label="Document outline">
          <p className="sd-ptitle">${laid ? laid.pages.length + ' ' + (doc.format === 'slide' ? 'slide' : 'page') + (laid.pages.length === 1 ? '' : 's') : ''}${laid && laid.overflow ? html` <span className="sd-over">over the limit</span>` : null}</p>
          <ol>${doc.sections.map((s, i) => { const pg = laid ? [...new Set(laid.boxes.filter(b => b.sec === s.id).map(b => b.page + 1))] : []; const bad = checks.some(c => c.sec === s.id && c.level === 'error'); return html`<li key=${s.id} className=${(sel === s.id ? 'on' : '') + (bad ? ' bad' : '')}>
            <button type="button" className="sd-oitem" onClick=${() => { setSel(s.id); setField(null); const el = document.querySelector('[data-sec="' + s.id + '"]'); if (el && el.scrollIntoView) el.scrollIntoView({block: 'center', behavior: 'smooth'}); }}><span>${s.fields.title || s.fields.name || TYPES[s.type].label}</span><small>${TYPES[s.type].label}${pg.length ? ' · p.' + pg.join(',') : ''}</small></button>
            ${!readOnly ? html`<span className="sd-obtns"><button className="icon-btn" aria-label="Move up" disabled=${i === 0} onClick=${() => move(s.id, -1)}><${Icon} name="up" size=${14} /></button><button className="icon-btn" aria-label="Move down" disabled=${i === doc.sections.length - 1} onClick=${() => move(s.id, 1)}><${Icon} name="down" size=${14} /></button></span>` : null}
          </li>`; })}</ol>
          ${!readOnly ? html`<button className="btn btn-ghost btn-sm sd-oadd" id="sd-oadd" onClick=${() => addSection(null)}><${Icon} name="plus" size=${15} /> Add section</button>` : null}
        </nav>` : null}
        <main className="sd-canvas" ref=${canvasRef} onClick=${() => { setSel(null); setField(null); }}>
          ${!laid || !ts ? html`<div className="skeleton sd-skel"></div>` : laid.pages.map((pg, pi) => html`<div key=${pi} className=${'sd-pagewrap' + (laid.overflow && pi >= laid.overflow.max ? ' over' : '')} style=${{width: pg.w * scale + 'px', height: pg.h * scale + 'px'}}>
            ${laid.overflow && pi === laid.overflow.max ? html`<p className="sd-overflag">Beyond the ${doc.category === 'one_pager' ? 'one-page' : laid.overflow.max + '-page'} limit</p>` : null}
            <${PageSvg} page=${pg} pi=${pi} ts=${ts} images=${images} sel=${sel} hover=${hover} boxes=${laid.boxes} onPick=${onPick} onDbl=${onDbl} onHover=${setHover} editing=${editing} />
            ${editEl && editEl.pi === pi ? html`<textarea className="sd-inline" id="sd-inline" autoFocus=${true} value=${editValue} aria-label="Edit text"
              style=${{left: editEl.e.x * scale + 'px', top: editEl.e.y * scale + 'px', width: editEl.e.w * scale + 'px', minHeight: Math.max(editEl.e.h, 16) * scale + 'px', fontSize: (editEl.e.size * scale) + 'px', lineHeight: editEl.e.lineHeight, fontFamily: 'csf-' + faceKey(editEl.e.font, editEl.e.weight), color: editEl.e.color, textAlign: editEl.e.align || 'left', textTransform: editEl.e.upper ? 'uppercase' : 'none'}}
              onClick=${ev => ev.stopPropagation()} onChange=${ev => setEditValue(ev.target.value)} onBlur=${endEdit} onKeyDown=${ev => { if (ev.key === 'Escape' || (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey))) { ev.preventDefault(); ev.target.blur(); } }}></textarea>` : null}
          </div>`)}
          ${laid && laid.overflow && !readOnly ? html`<div className="sd-overflow" id="sd-overflow" onClick=${e => e.stopPropagation()}><strong>${doc.category === 'one_pager' && !doc.settings.allowMore ? 'This needs more than one page.' : 'This is longer than its page limit.'}</strong><span className="small">The automatic adjustments couldn’t make it fit without shrinking the type.</span>
            <div className="row-btns"><button className="btn btn-primary btn-sm" id="sd-condense" onClick=${() => fixOverflow('condense')}>Condense the wording</button>${laid.overflow.canAddPages ? html`<button className="btn btn-ghost btn-sm" onClick=${() => fixOverflow('more_pages')}>Add a page</button>` : html`<button className="btn btn-ghost btn-sm" id="sd-convert" onClick=${() => fixOverflow('convert')}>Make it two pages</button>`}</div></div>` : null}
        </main>
        ${side ? html`<aside className="sd-side" aria-label="Refine and details">
          <div className="sd-tabs" role="tablist">${[['ai', 'Refine'], ['section', 'Section'], ['doc', 'Document'], ['sources', 'Sources'], ['checks', 'Checks' + (errs.length ? ' · ' + errs.length : '')], ['versions', 'Versions']].map(([k, l]) => html`<button key=${k} role="tab" aria-selected=${panel === k} id=${'sd-tab-' + k} className=${'sd-tab' + (k === 'checks' && errs.length ? ' bad' : '')} onClick=${() => k === 'versions' ? openVersions() : setPanel(k)}>${l}</button>`)}</div>
          ${panel === 'ai' ? html`<section className="sd-panel">
            <h3><${Icon} name="spark" size=${17} /> Refine with AI</h3>
            <p className="small muted">Change the whole document, or select a section first to change only that section.</p>
            <div className="sd-scope">${selSec ? html`<span><small>Selected section</small><strong>${selSec.fields.title || selSec.fields.name || TYPES[selSec.type].label}</strong></span><button className="link-btn small" onClick=${() => setSel(null)}>Whole document</button>` : html`<span><small>Scope</small><strong>Whole document</strong></span>`}</div>
            <textarea className="textarea" id="sd-ai-text" rows="3" placeholder=${selSec ? 'e.g. Make this more relevant to elementary school teachers.' : 'e.g. Add another page about our existing partnerships.'} value=${aiText} disabled=${readOnly} onChange=${e => setAiText(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) refine(aiText, sel); }}></textarea>
            <button className="btn btn-primary btn-sm" id="sd-ai-go" disabled=${!asStr(aiText) || !!aiBusy || readOnly} onClick=${() => refine(aiText, sel)}>Apply</button>
            ${aiBusy ? html`<p className="small mt-busy" role="status"><span className="mt-spin" aria-hidden="true"></span> ${aiBusy}</p>` : null}
            ${aiResult ? html`<div className="sd-airesult" id="sd-airesult"><p className="small"><strong>${aiResult.summary || 'Done.'}</strong></p>${aiResult.changes.length ? html`<ul className="small">${aiResult.changes.map((c, i) => html`<li key=${i}>${c.label}</li>`)}</ul>` : null}${(aiResult.notes || []).map((n, i) => html`<p key=${i} className="small muted">${n}</p>`)}${aiResult.undoable ? html`<button className="btn btn-quiet btn-sm" id="sd-ai-undo" onClick=${undo}><${Icon} name="undo" size=${14} /> Undo this change</button>` : null}</div>` : null}
            <h4 className="small sd-quick-h">Quick refinements</h4>
            <div className="sd-quick">
              <button className="btn btn-ghost btn-sm" disabled=${readOnly || !!aiBusy} onClick=${() => refine('Make this more concise without losing any facts.', sel)}>Make more concise</button>
              <button className="btn btn-ghost btn-sm" disabled=${readOnly} onClick=${cycleLayout}>Change layout</button>
              <button className="btn btn-ghost btn-sm" disabled=${readOnly || !selSec || !Object.values(TYPES[selSec.type].fields).some(v => v === 'photo' || v === 'photos')} onClick=${() => replacePhoto(selSec.id, TYPES[selSec.type].fields.photo ? 'photo' : 'photos.0')}>Replace image</button>
              <button className="btn btn-ghost btn-sm" disabled=${readOnly || !!aiBusy} onClick=${() => { const t = window.prompt('What tone? (e.g. warmer, more formal, more energetic)', 'warmer'); if (t) refine('Adjust the tone to be ' + t + '. Keep every fact.', sel); }}>Adjust tone</button>
              <button className="btn btn-ghost btn-sm" disabled=${readOnly} onClick=${() => change([{op: 'theme', theme: {preset: 'impact_report'}}], 'Like our Impact Report')}>Make it look like our Impact Report</button>
            </div>
          </section>` : null}
          ${panel === 'section' ? html`<section className="sd-panel">${selSec ? html`
            <h3>${TYPES[selSec.type].label}</h3>
            <label className="small">Layout<select className="select select-sm" id="sd-variant" value=${selSec.variant} disabled=${readOnly} onChange=${e => setVariant(selSec.id, e.target.value)}>${TYPES[selSec.type].variants.map(v => html`<option key=${v} value=${v}>${VARIANT_LABELS[v] || v}</option>`)}</select></label>
            <label className="small">Background<select className="select select-sm" id="sd-tone" value=${selSec.style.tone} disabled=${readOnly} onChange=${e => change([{op: 'style', section: selSec.id, style: {tone: e.target.value}}], 'Background')}>${[['plain', 'Page color'], ['tint', 'Soft tint'], ['accent', 'Accent color'], ['dark', 'Dark']].map(([v, l]) => html`<option key=${v} value=${v}>${l}</option>`)}</select></label>
            <label className="small">Spacing<select className="select select-sm" value=${selSec.style.spacing} disabled=${readOnly} onChange=${e => change([{op: 'style', section: selSec.id, style: {spacing: e.target.value}}], 'Spacing')}>${[['tight', 'Tight'], ['normal', 'Normal'], ['loose', 'Roomy']].map(([v, l]) => html`<option key=${v} value=${v}>${l}</option>`)}</select></label>
            <label className="small">Alignment<select className="select select-sm" value=${selSec.style.align} disabled=${readOnly} onChange=${e => change([{op: 'style', section: selSec.id, style: {align: e.target.value}}], 'Alignment')}><option value="left">Left</option><option value="center">Centered</option></select></label>
            ${!readOnly ? html`<div className="sd-secbtns"><button className="btn btn-ghost btn-sm" id="sd-dup" onClick=${() => dup(selSec.id)}><${Icon} name="copy" size=${15} /> Duplicate</button><button className="btn btn-ghost btn-sm" onClick=${() => move(selSec.id, -1)}><${Icon} name="up" size=${15} /> Up</button><button className="btn btn-ghost btn-sm" onClick=${() => move(selSec.id, 1)}><${Icon} name="down" size=${15} /> Down</button><button className="btn btn-quiet btn-sm danger" id="sd-del" onClick=${() => del(selSec.id)}><${Icon} name="trash" size=${15} /> Remove</button></div>` : null}
            ${selSec.ai ? html`<p className="small muted">${selSec.ai}.</p>` : null}
            ${Object.keys(selSec.edited || {}).filter(k => k !== '__variant').length ? html`<p className="small muted">Edited by staff: ${Object.keys(selSec.edited).filter(k => k !== '__variant').join(', ')}. Document-wide AI changes leave these alone.</p>` : null}
            ${selChecks.length ? html`<ul className="mt-problems small">${selChecks.map((c, i) => html`<li key=${i} className=${c.level === 'error' ? 'bad' : 'warn'}>${c.text}</li>`)}</ul>` : null}
            <p className="small muted">Double-click text on the page to edit it. Double-click a photo to replace it.</p>
          ` : html`<p className="small muted">Select a section on the page to change its layout, background, spacing or position.</p>`}</section>` : null}
          ${panel === 'doc' ? html`<section className="sd-panel">
            <h3>Document</h3>
            <p className="small">${CAT_LABEL[doc.category]} · ${doc.audience || 'General audience'}</p>
            ${doc.purpose ? html`<p className="small muted">${doc.purpose}</p>` : null}
            <button className="btn btn-ghost btn-sm" onClick=${design} disabled=${readOnly}><${Icon} name="palette" size=${15} /> Colors and type</button>
            ${doc.category !== 'one_pager' ? html`<label className="small">Length<select className="select select-sm" id="sd-length" value=${doc.settings.pages || (laid ? laid.pages.length : doc.settings.maxPages)} disabled=${readOnly || !!aiBusy} onChange=${e => setLength(+e.target.value)}>${(doc.format === 'slide' ? [3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20] : [2, 3, 4, 5, 6, 7, 8, 10, 12]).map(n => html`<option key=${n} value=${n}>${n} ${doc.format === 'slide' ? 'slides' : 'pages'}</option>`)}</select></label>` : html`<label className="check small"><input type="checkbox" checked=${doc.settings.allowMore} disabled=${readOnly} onChange=${e => change([{op: 'settings', settings: {allowMore: e.target.checked, maxPages: e.target.checked ? 2 : 1}}], 'Allow a second page', {autofix: false})} /> Allow a second page</label>`}
            <label className="small">Logo corner<select className="select select-sm" value=${doc.settings.logoCorner} disabled=${readOnly} onChange=${e => change([{op: 'settings', settings: {logoCorner: e.target.value}}], 'Logo corner')}><option value="right">Top right</option><option value="left">Top left</option></select></label>
            <button className="btn btn-ghost btn-sm" id="sd-fixlayout" disabled=${readOnly} onClick=${fixLayout}><${Icon} name="refresh" size=${15} /> Fix the layout automatically</button>
            ${(doc.meta.references || []).length ? html`<${CR.RefsUsed} refs=${{used: doc.meta.references, conflicts: doc.meta.refConflicts || []}} />` : null}
            ${(doc.meta.strategy || []).length ? html`<h4 className="small">Content strategy</h4><ul className="small">${doc.meta.strategy.map((x, i) => html`<li key=${i}>${x}</li>`)}</ul>` : null}
            ${doc.meta.composedBy ? html`<p className="small muted">${doc.meta.composedBy === 'claude' ? 'First draft composed by Claude from the sources listed.' : 'First draft assembled from ABG’s own published words.'}${doc.meta.siteUpdatedAt ? ' Website copy read ' + fmtDate(doc.meta.siteUpdatedAt) + '.' : ''}</p>` : null}
          </section>` : null}
          ${panel === 'sources' ? html`<section className="sd-panel" id="sd-sources">
            <h3>${selSec ? 'Sources for this section' : 'All sources'}</h3>
            ${sourcesOf(selSec).length ? html`<ul className="sd-srclist">${sourcesOf(selSec).map(s => html`<li key=${s.id}><span className=${'sd-cls cls-' + s.cls}>${SOURCE_CLASSES[s.cls] || s.cls}</span><strong>${s.label}</strong>${s.excerpt ? html`<small>“${trunc(s.excerpt, 180)}”</small>` : null}${s.scope ? html`<small>${s.scope}${s.period ? ' · ' + s.period : ''}</small>` : null}${s.conflict ? html`<small className="warn-note">${s.conflict}</small>` : null}${s.url ? html`<a className="small" href=${s.url} target="_blank" rel="noopener noreferrer">${s.url.replace('https://', '')}</a>` : null}${s.retrievedAt ? html`<small className="muted">Read ${fmtDate(s.retrievedAt)}</small>` : null}</li>`)}</ul>` : html`<p className="small muted">${selSec ? (Object.keys(selSec.edited || {}).length ? 'Written by staff.' : 'No source recorded for this section.') : 'No sources recorded.'}</p>`}
          </section>` : null}
          ${panel === 'checks' ? html`<section className="sd-panel" id="sd-checks">
            <h3>Checks</h3>
            ${!checks.length ? html`<p className="mt-ok small"><${Icon} name="check" size=${16} /> Everything passed: layout, margins, contrast, type size, images, sources and figures.</p>` : html`<ul className="mt-problems small">${errs.concat(warns).map((c, i) => html`<li key=${i} className=${c.level === 'error' ? 'bad' : 'warn'}><button type="button" className="link-btn" onClick=${() => { if (c.sec) { setSel(c.sec); setPanel('section'); } }}>${c.text}</button></li>`)}</ul>`}
            ${!readOnly && checks.some(c => ['length', 'footer', 'overlap', 'space'].includes(c.code)) ? html`<button className="btn btn-ghost btn-sm" onClick=${fixLayout}>Fix the layout automatically</button>` : null}
            <p className="small muted">Checks run after every change and again before export and approval. Errors block approval.</p>
          </section>` : null}
          ${panel === 'versions' ? html`<section className="sd-panel" id="sd-versionlist">
            <h3>Versions</h3>
            ${r && !readOnly ? html`<button className="btn btn-ghost btn-sm" id="sd-saveversion" onClick=${saveNamedVersion}><${Icon} name="save" size=${15} /> Save this version</button>` : null}
            ${versions === null ? html`<div className="skeleton" style=${{height: '60px'}}></div>` : !versions.length ? html`<p className="small muted">No saved versions yet.</p>` : html`<ul className="sd-vlist">${versions.map(v => html`<li key=${v.id || v.n}><span><strong>Version ${v.n}</strong><small>${v.note || v.kind} · ${fmtDate(v.created_at)}${v.created_by ? ' · ' + String(v.created_by).split('@')[0] : ''}</small></span>${!readOnly ? html`<button className="btn btn-quiet btn-sm" onClick=${() => restore(v)}>Restore</button>` : null}</li>`)}</ul>`}
          </section>` : null}
        </aside>` : null}
      </div>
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
    const set = patch => { const nt = Object.assign({}, t, patch, {preset: undefined}); setT(nt); onTheme(Object.assign({}, patch, {preset: undefined})); };
    return html`<div className="view" style=${{gap: '14px'}}><${SheetHead} title="Colors and type" close=${close} />
      <p className="small muted">Everything here stays within the ABG brand: approved colors, the Impact Report typefaces and the official logo.</p>
      <div><p className="eyebrow">Creative direction</p><div className="sd-dir sd-dir-sheet" role="radiogroup" aria-label="Creative direction">${Object.entries(DIRECTIONS).map(([k, d]) => html`<button key=${k} type="button" role="radio" id=${'sd-design-dir-' + k} aria-checked=${doc.theme.direction === k} className=${'sd-dir-opt' + (doc.theme.direction === k ? ' on' : '')} onClick=${() => { const th = Object.assign({}, DIRECTION_THEMES[k], {direction: k}); onTheme(th); setT(Object.assign({}, t, th)); }}><strong>${d.label}</strong><small>${d.desc}</small></button>`)}</div></div>
      <div><p className="eyebrow">Start from a design reference</p><div className="sd-presets">${Object.entries(PRESETS).map(([k, p]) => html`<button key=${k} type="button" className=${'sd-preset' + (doc.theme.preset === k ? ' on' : '')} onClick=${() => { onTheme({preset: k}); setT(Object.assign({}, t, p.theme, {preset: k})); }}><span className="sd-swatches">${[p.theme.accent, p.theme.stat].map(c => html`<i key=${c} style=${{background: ACCENTS[c][0]}}></i>`)}<i style=${{background: PAPERS[p.theme.paper], border: '1px solid #ddd'}}></i></span><strong>${p.label}</strong><small>${HEADINGS[p.theme.heading]}</small></button>`)}</div></div>
      <div><p className="eyebrow">Accent color</p><div className="sd-colors">${Object.entries(ACCENTS).map(([k, c]) => html`<button key=${k} type="button" className=${'sd-color' + (t.accent === k ? ' on' : '')} aria-label=${k} aria-pressed=${t.accent === k} style=${{background: c[0]}} onClick=${() => set({accent: k})}></button>`)}</div></div>
      <div><p className="eyebrow">Statistics color</p><div className="sd-colors">${Object.entries(ACCENTS).map(([k, c]) => html`<button key=${k} type="button" className=${'sd-color' + (t.stat === k ? ' on' : '')} aria-label=${k} style=${{background: c[0]}} onClick=${() => set({stat: k})}></button>`)}</div></div>
      <label className="small">Paper<select className="select select-sm" value=${t.paper} onChange=${e => set({paper: e.target.value})}><option value="white">White</option><option value="cream">Cream</option><option value="warm">Warm cream</option><option value="peach">Warm peach</option></select></label>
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

  /* ================= Brand & Resources ================= */
  const RTABS = [['website', 'Official ABG Website', 'globe'], ['programs', 'Program Knowledge', 'layers'], ['references', 'Reference Documents', 'books'], ['brand', 'Brand Library', 'palette'], ['media', 'Media Library', 'image'], ['design', 'Design References', 'grid']];
  function ResourcesView({params}){
    const {nav} = useApp(); const p = params || {};
    const sub = p.sub === 'library' ? 'brand' : p.sub || (p.tab === 'references' ? 'references' : p.tab === 'templates' ? 'design' : 'website');
    return html`<div className="sd-res">
      <nav className="sd-res-nav" aria-label="Brand and resources">${RTABS.map(([id, label, icon]) => html`<button key=${id} type="button" id=${'sd-res-' + id} aria-current=${sub === id ? 'page' : null} className=${sub === id ? 'on' : ''} onClick=${() => nav('materials', {tab: 'resources', sub: id})}><${Icon} name=${icon} size=${17} /><span>${label}</span></button>`)}</nav>
      <div className="sd-res-main">${sub === 'website' ? html`<${WebsitePane} />` : sub === 'programs' ? html`<${ProgramsPane} />` : sub === 'references' ? html`<${CR.CreativeReferences} />` : sub === 'brand' ? html`<section className="sd-pane"><${BR.BrandLibraryView} params=${p.brand || {}} embedded=${true} /></section>` : sub === 'media' ? html`<${MediaPane} />` : html`<${DesignPane} params=${p} />`}</div>
    </div>`;
  }
  function SetupNote(){ const {isAdmin} = useApp(); return html`<div className="notice small"><p><strong>Website knowledge isn’t set up on the server yet.</strong></p><p>${isAdmin ? 'Run supabase/creative-studio.sql in the Supabase SQL Editor, then reload.' : 'Ask an administrator to finish the Creative Studio setup.'} Until then the Studio uses the Impact Journal, reference documents and the Brand Library.</p></div>`; }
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
    /* every public website photo still awaiting review, in one step (an administrator's decision, confirmed first) */
    const pending = mediaItems(app, lib, site).filter(m => m.status === 'review' && m.raw && m.where.startsWith('Website'));
    const [bulk, setBulk] = useState('');
    const approveAll = () => app.openSheet(close => html`<${ConfirmSheet} close=${close} title=${'Approve ' + pending.length + ' website photos?'} body="Each photo is already public on artsbridgingthegap.org. Approving them lets the Creative Studio use them in materials. You can unapprove or exclude any photo later." confirmLabel="Approve all" onConfirm=${async () => { close(); let n = 0; for (const m of pending) { setBulk('Approving ' + (++n) + ' of ' + pending.length + '…'); try { await site.api.siteMediaPut({src: m.raw, page_url: m.page, alt: m.alt, program: m.program, status: 'approved', updated_by: me()}); } catch (e) { showToast(e.message); break; } } await site.reload(); setBulk(''); showToast(n + ' photos approved.'); }} />`);
    return html`<section className="sd-pane" id="sd-media">
      <header className="sd-pane-head"><div><h2>Media Library</h2><p className="muted small">Authentic ABG photography from the Brand Library, the Content Bank and the website. A website photo is public, but that doesn’t make it approved for every use: an administrator approves each one before it appears in materials.</p></div></header>
      ${isAdmin && pending.length > 1 ? html`<p className="row-btns"><button className="btn btn-ghost btn-sm" id="sd-approve-all" disabled=${!!bulk} onClick=${approveAll}>${bulk || 'Approve all ' + pending.length + ' website photos awaiting review'}</button></p>` : null}
      <div className="row-btns"><input className="input" placeholder="Search photos" value=${q} onChange=${e => setQ(e.target.value)} /><select className="select select-sm" id="sd-media-show" value=${show} onChange=${e => setShow(e.target.value)}><option value="all">All photos</option><option value="approved">Approved for use</option><option value="review">Awaiting review</option><option value="Website">From the website</option><option value="Brand Library">Brand Library</option></select></div>
      ${items.length ? html`<div className="sd-mgrid big">${items.map(m => html`<figure key=${m.key} className="sd-mcard"><${MediaThumb} m=${m} /><figcaption><strong>${m.alt || 'Photo'}</strong><small>${m.where}${m.program ? ' · ' + m.program : ''}</small>
        <span className=${'sd-mstat ' + m.status}>${m.status === 'approved' ? 'Approved for use' : m.status === 'review' ? 'Awaiting review' : 'Not usable (consent or permissions)'}</span>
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
  return {StudioHome, StudioEditor, ResourcesView, useSite, DocPreview};
}
