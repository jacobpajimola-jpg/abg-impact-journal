/* Creative Studio (Impact Materials › Creative Studio): a natural-language request becomes a designed, checked draft.
 * Staff can change the creative direction, swap statistics, quotes and photos, edit the words, try another layout,
 * save, export (PDF, PNG, PowerPoint) and send for approval. Approved materials never change. */
import { parsePrompt, cleanBrief, finishBrief, heuristicBrief, gather, select, copyPrompt, cleanCopy, fallbackCopy, buildContent, buildCategoryContent, allowedNumbers, badNumbers, KINDS, kindById, AUDIENCE_LABELS, DIRECTIONS, SLOTS } from './brief.js';
import { CATEGORIES, catById, AUDIENCES, audById, LAYOUTS, KIND_CATEGORY, categoryOfCreative, categoryOfType, templateSettings, PALETTE_KEYS, DEFAULT_TEMPLATES } from './categories.js';
import { planSections, settlePlan, sectionPrompt, cleanSectionCopy, fallbackSectionCopy } from './plan.js';
import { FORMATS } from './compose.js';
/* the layout and PDF engine (pdf-lib, fonts) loads only when the Studio first makes something */
const engine = () => import('./engine.js');
import { currentGuide, assetResolver, assetSrc, BUILTIN } from '../brand/library.js';
import { VERIFICATION } from '../materials/content.js';
import { retrieveReferences, matchReference, activeRefs, processReference } from './references.js';
import { createReferencesUI } from './refviews.js';

const EXAMPLES = [
  'Create a two-page donor impact summary highlighting our mural programs and youth engagement over the past three months.',
  'Make a square testimonial graphic for Instagram using an approved youth quote.',
  'Create a project portfolio page for the Lion Pride mural for LAUSD.',
  'Design a flyer promoting our after-school mural program to community councils.',
];
export function createCreativeUI(ui){
  const {html, useState, useEffect, useMemo, useRef, useApp, Icon, Pill, Field, SheetHead, ConfirmSheet, fmtDate, asStr, trunc, h} = ui;
  const RF = createReferencesUI(ui);
  const useLib = () => { const {brand} = useApp(); return brand && brand.state === 'ready' ? brand : {documents: [], assets: [], testimonials: [], projects: [], guides: [], creative: []}; };
  const who = e => { const n = String(e || '').split('@')[0].split(/[._-]/)[0]; return n ? n.charAt(0).toUpperCase() + n.slice(1) : 'ABG'; };
  const STATUS = {draft: ['Draft', 'neutral'], in_review: ['In review', 'purple'], approved: ['Approved', 'good'], archived: ['Archived', 'outline']};
  const dirName = (g, d) => ((g.directions || {})[d] || {}).name || d;
  function useBlobUrls(blobs){ const [urls, setUrls] = useState([]); useEffect(() => { const u = (blobs || []).map(b => URL.createObjectURL(b)); setUrls(u); return () => u.forEach(x => URL.revokeObjectURL(x)); }, [blobs]); return urls; }
  function apiFor(app){ const m = app.mat && app.mat.api; const b = app.brand && app.brand.api; return {materialFile: p => m.materialFile(p), brandFile: p => b.brandFile(p)}; }
  const saveBlob = (bytes, name, type) => { const blob = bytes instanceof Blob ? bytes : new Blob([bytes], {type}); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const slug = s => String(s || 'abg-material').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'abg-material';

  /* ---------- the studio ---------- */
  const PERIODS = [['', 'No reporting period'], ['py', 'This program year'], ['lpy', 'Last program year'], ['3m', 'Past 3 months'], ['12m', 'Past 12 months'], ['custom', 'Custom dates']];
  const iso = d => d.toISOString().slice(0, 10);
  function periodOf(code, from, to){
    const now = new Date(); const y = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
    if (code === 'py') return {from: y + '-07-01', to: iso(now), label: 'the ' + y + '–' + String(y + 1).slice(2) + ' program year'};
    if (code === 'lpy') return {from: (y - 1) + '-07-01', to: y + '-06-30', label: 'the ' + (y - 1) + '–' + String(y).slice(2) + ' program year'};
    if (code === '3m') { const f = new Date(now); f.setMonth(f.getMonth() - 3); return {from: iso(f), to: iso(now), label: 'the past three months'}; }
    if (code === '12m') { const f = new Date(now); f.setFullYear(f.getFullYear() - 1); return {from: iso(f), to: iso(now), label: 'the past year'}; }
    if (code === 'custom' && from && to && from <= to) return {from, to, label: from + ' to ' + to};
    return null;
  }
  const codeOfPeriod = p => !p ? '' : /program year/.test(p.label) ? (p.from.slice(0, 4) === String(new Date().getMonth() >= 6 ? new Date().getFullYear() : new Date().getFullYear() - 1) ? 'py' : 'lpy') : /three months|3 months|quarter/.test(p.label) ? '3m' : /past year|12 months/.test(p.label) ? '12m' : 'custom';
  const CAT_ICON = {impact_report: 'bars', partnership_packet: 'handshake', slide_deck: 'present', one_pager: 'page'};
  function CatCards({onPick, compact, selected}){
    return html`<div className=${'cs-cats' + (compact ? ' compact' : '')} role=${compact ? 'radiogroup' : undefined} aria-label="Material type">${CATEGORIES.map(c => html`<button key=${c.id} type="button" id=${'cs-cat-' + c.id} className=${'cs-cat tone-' + c.tone + (selected === c.id ? ' on' : '')} role=${compact ? 'radio' : undefined} aria-checked=${compact ? selected === c.id : undefined} onClick=${() => onPick(c.id)}>
      ${compact ? null : html`<span className="cs-cat-preview"><img src=${'/brand/previews/' + c.id + '.png'} alt="" loading="lazy" /></span>`}
      <span className="cs-cat-body"><${Icon} name=${CAT_ICON[c.id]} size=${compact ? 20 : 30} /><strong>${c.label}</strong>${compact ? null : html`<span className="cs-cat-desc">${c.description}</span><span className="cs-cat-foot"><span>${c.formatLabel}</span><${Icon} name="arrow" size=${20} /></span>`}</span>
    </button>`)}</div>`;
  }
  /* the few things staff may want to say; everything is optional except the type */
  function BriefForm({init, onGenerate, onCancel, busy, adaptFrom}){
    const {settings, mat, openSheet} = useApp(); const lib = useLib();
    const refList = activeRefs(lib.documents || []); const refCount = refList.length;
    const [b, setB] = useState(() => Object.assign({category: 'impact_report', audience: '', audienceText: '', purpose: '', instructions: '', pages: 0, focus: {programs: [], keywords: [], projects: []}}, init || {}));
    const [pc, setPc] = useState(codeOfPeriod(init && init.period)); const [from, setFrom] = useState((init && init.period && init.period.from) || ''); const [to, setTo] = useState((init && init.period && init.period.to) || '');
    const [custom, setCustom] = useState(!!(init && init.audienceText && !init.audience));
    const set = (k, v) => setB(x => Object.assign({}, x, {[k]: v}));
    const c = catById(b.category);
    const programs = [...new Set(((settings && settings.programs) || []).map(p => typeof p === 'string' ? p : (p && (p.name || p.label)) || '').filter(Boolean))];
    const projects = (lib.projects || []).filter(x => x.status !== 'archived');
    const togFocus = (k, v) => setB(x => { const f = Object.assign({programs: [], keywords: [], projects: []}, x.focus); f[k] = f[k].includes(v) ? f[k].filter(y => y !== v) : f[k].concat([v]); return Object.assign({}, x, {focus: f}); });
    const go = () => onGenerate(Object.assign({}, b, {audience: custom ? '' : b.audience, period: periodOf(pc, from, to)}));
    return html`<section className="card mt-panel cs-brief" aria-label="Create a material">
      ${adaptFrom ? html`<p className="notice small">Adapting <strong>${adaptFrom.title}</strong>: same ${c.label} design system, new audience and content. The original stays as it is.</p>` : null}
      <h2>Create a material</h2>
      <div className="cs-field"><span className="cs-label">Material type</span><${CatCards} compact=${true} selected=${b.category} onPick=${id => setB(x => Object.assign({}, x, {category: id, pages: 0}))} /></div>
      <div className="cs-grid">
        <label className="cs-field"><span className="cs-label">Who is this material for?</span>
          <select className="select" id="cs-audience" value=${custom ? 'custom' : b.audience} onChange=${e => { if (e.target.value === 'custom') setCustom(true); else { setCustom(false); set('audience', e.target.value); } }}>
            <option value="">Choose for me</option>${AUDIENCES.map(a => html`<option key=${a.id} value=${a.id}>${a.label}</option>`)}<option value="custom">Someone else (describe)</option></select>
          ${custom || b.audienceText ? html`<input className="input" id="cs-audience-text" placeholder="e.g. the principal and PTA at Fairfax High School" value=${b.audienceText} onChange=${e => set('audienceText', e.target.value)} />` : html`<button type="button" className="link-btn small" onClick=${() => set('audienceText', ' ')}>Describe a specific audience</button>`}</label>
        <label className="cs-field"><span className="cs-label">What should it accomplish? <small>Optional</small></span><input className="input" id="cs-purpose" placeholder="e.g. secure a renewed grant" value=${b.purpose} onChange=${e => set('purpose', e.target.value)} /></label>
        <label className="cs-field"><span className="cs-label">Reporting period <small>Optional</small></span>
          <select className="select" id="cs-period" value=${pc} onChange=${e => setPc(e.target.value)}>${PERIODS.map(([k, l]) => html`<option key=${k} value=${k}>${l}</option>`)}</select>
          ${pc === 'custom' ? html`<span className="row"><input className="input" type="date" aria-label="From" value=${from} onChange=${e => setFrom(e.target.value)} /><input className="input" type="date" aria-label="To" value=${to} onChange=${e => setTo(e.target.value)} /></span>` : null}</label>
        ${c.lengths.length > 1 ? html`<label className="cs-field"><span className="cs-label">Length <small>Optional</small></span><select className="select" id="cs-length" value=${b.pages || 0} onChange=${e => set('pages', +e.target.value)}><option value="0">Choose for me (${c.defaultLength} ${c.unit}s)</option>${c.lengths.map(n => html`<option key=${n} value=${n}>${n} ${c.unit}${n > 1 ? 's' : ''}</option>`)}</select></label>` : html`<div className="cs-field"><span className="cs-label">Length</span><p className="small muted">One page</p></div>`}
      </div>
      <label className="cs-field"><span className="cs-label">What would you like to communicate? <small>Optional</small></span><textarea className="textarea" id="cs-instructions" rows="3" placeholder="e.g. Highlight youth empowerment, mural projects, and meaningful community outcomes. Partnership levels: …" value=${b.instructions} onChange=${e => set('instructions', e.target.value)}></textarea>
        <small className="muted">Anything you write here is a source the Studio may use, such as partnership opportunities, benefits or plans.</small></label>
      ${b.storyIds && b.storyIds.length ? html`<p className="notice small" id="cs-story-pick">Features the story you chose from the Story Library. Only its approved content is used.</p>` : null}
      ${programs.length || projects.length ? html`<div className="cs-field"><span className="cs-label">Programs or projects to feature <small>Optional</small></span><div className="chips">${programs.map(p => html`<button key=${'p' + p} type="button" className=${'chip' + ((b.focus.programs || []).includes(p) ? ' on' : '')} aria-pressed=${(b.focus.programs || []).includes(p)} onClick=${() => togFocus('programs', p)}>${p}</button>`)}${projects.slice(0, 12).map(x => html`<button key=${'j' + x.id} type="button" className=${'chip' + ((b.focus.projects || []).includes(x.name) ? ' on' : '')} aria-pressed=${(b.focus.projects || []).includes(x.name)} onClick=${() => togFocus('projects', x.name)}>${x.name}</button>`)}</div></div>` : null}
      ${refCount ? html`<div className="cs-field cs-refs"><span className="cs-label">References <small>Optional</small></span><div className="cs-refs-row"><span className="small">${(b.refs || []).length ? (b.refs || []).map(r => (refList.find(d => d.id === r.id) || {}).title).filter(Boolean).join(', ') : 'Chosen automatically from ' + refCount + ' reference' + (refCount === 1 ? '' : 's') + ' in Creative References'}</span><button type="button" className="btn btn-quiet btn-sm" id="cs-refs" onClick=${() => openSheet(close => html`<${RF.RefPickerSheet} picks=${b.refs || []} close=${close} onSave=${v => set('refs', v)} />`)}><${Icon} name="books" size=${15} /> ${(b.refs || []).length ? 'Change' : 'Choose references'}</button></div></div>` : null}
      <div className="cs-ai"><${Icon} name="spark" size=${20} /><div><strong>AI will customize the rest</strong><p className="small">Content, tone, relevant stories, verified statistics, approved photography, which sections to include, and the page layouts. Nothing is invented: it only uses verified records, approved stories, the Brand Library and your Creative References (for style and background, never as current figures).</p></div></div>
      <div className="row-btns end">${onCancel ? html`<button className="btn btn-ghost" onClick=${onCancel}>Back</button>` : null}<button className="btn btn-primary" id="cs-generate" disabled=${!!busy} onClick=${go}><${Icon} name="spark" size=${18} /> Generate ${c.label}</button></div>
    </section>`;
  }
  function CreativeStudio({params}){
    const app = useApp(); const {caps, showToast, nav, isAdmin, openSheet, mat} = app;
    const lib = useLib();
    const cur = currentGuide(lib); const G = cur.guide;
    const p = params || {};
    const from = p.from ? (lib.creative || []).find(x => x.id === p.from) : null;
    const adaptFrom = p.adapt ? (lib.creative || []).find(x => x.id === p.adapt) : null;
    const [request, setRequest] = useState(p.request || '');
    const [stage, setStage] = useState(adaptFrom ? 'brief' : p.category ? 'brief' : 'pick');
    const [briefInit, setBriefInit] = useState(() => adaptFrom ? Object.assign({}, adaptFrom.brief, {audience: '', audienceText: '', category: categoryOfCreative(adaptFrom) || 'impact_report'}) : p.category ? Object.assign({category: p.category}, p.brief || {}) : null);
    const [state, setState] = useState({stage: 'idle'});
    const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
    const urls = useBlobUrls(state.result && state.result.pngs);
    const asset = useMemo(() => assetResolver(lib), [lib.assets]);
    const assetsById = useMemo(() => new Map((lib.assets || []).map(a => [a.id, a])), [lib.assets]);
    const logoSizes = {'logo-color': {w: (BUILTIN['logo-color'] || [])[1]}, 'logo-white': {w: (BUILTIN['logo-white'] || [])[1]}};
    const libFor = () => ({assets: lib.assets || [], testimonials: (lib.testimonials || []).map(t => Object.assign({}, t, {docTitle: ((lib.documents || []).find(d => d.id === t.document_id) || {}).title})), projects: lib.projects || [], assetSrc});
    useEffect(() => { if (from && state.stage === 'idle') { if (p.keep) { const brief = finishBrief(Object.assign({}, from.brief, {category: categoryOfCreative(from) || 'one_pager'}), from.request || '', G); setBusy('Opening the draft…'); run({brief, seed: from.seed || 1, picks: (from.sources || {}).picks || {}, copy: from.copy}); } else regenerateFrom(from); } }, [from && from.id]);
    const messaging = () => (mat.content || []).filter(c => c.kind === 'messaging' && c.status === 'approved' && c.category !== 'disclosure');

    async function parse(text){
      const today = new Date().toISOString().slice(0, 10);
      if (!caps.sample) return finishBrief(cleanBrief(null, text), text, G);
      const refsAvail = activeRefs(lib.documents || []);
      const refTail = refsAvail.length ? '\n\nCreative References in the library (titles): ' + JSON.stringify(refsAvail.slice(0, 60).map(d => d.title)) + '\nIf the request asks to use one of them, add to your JSON: "references": [{"title": "<the title as listed>", "use": "design|voice|knowledge"}] (design for visual style or layout, voice for messaging, tone or writing, knowledge for information). Otherwise "references": [].' : '';
      try {
        const raw = await caps.sample.json(parsePrompt(text, today) + refTail, {modelTier: 'quick'});
        const b = finishBrief(cleanBrief(raw, text), text, G);
        const named = (Array.isArray(raw && raw.references) ? raw.references : []).map(r => { const d = refsAvail.find(x => x.title.toLowerCase() === String(r && r.title || '').toLowerCase()) || matchReference(String(r && r.title || ''), refsAvail); return d && ['design', 'voice', 'knowledge'].includes(r.use) ? {id: d.id, use: r.use, phrase: d.title} : null; }).filter(Boolean);
        if (named.length) b.refs = named;
        return b;
      } catch (e) { return finishBrief(cleanBrief(null, text), text, G); }
    }
    /* one-pagers: the existing compositions and their words */
    async function writeOnePager(brief, sel, direction, refs){
      const msgs = messaging();
      if (!caps.sample) return fallbackCopy(brief, sel, G, msgs);
      const slots = SLOTS[direction] || SLOTS.donor; const extra = refs && refs.note; const tail = extra ? '\n\n' + extra : '';
      let raw = await caps.sample.json(copyPrompt(brief, sel, G, direction, msgs) + tail);
      let c = cleanCopy(raw, sel, slots);
      const allowed = allowedNumbers(sel, brief, msgs.map(m => m.body).concat((refs && refs.factNumbers) || []));
      const bad = slots.flatMap(k => k === 'sections' ? (c.sections || []).flatMap(s => badNumbers(s.title + ' ' + s.body, allowed)) : badNumbers(c[k], allowed));
      if (bad.length) { try { raw = await caps.sample.json(copyPrompt(brief, sel, G, direction, msgs) + tail + '\n\nIMPORTANT: your last answer used numbers that are not in the sources (' + bad.join(', ') + '). Remove them.'); c = cleanCopy(raw, sel, slots); } catch (e) {} }
      return c;
    }
    /* reports, packets and decks: words for the planned sections */
    const allCopyText = c => [c.headline, c.kicker, c.summary, c.projectsIntro, c.partnerships, c.future, c.intro, c.offeringsIntro, c.impact, c.nextSteps, c.cta, c.closing, c.statement].concat(c.outcomes || [], (c.stories || []).map(s => s.title + ' ' + s.body), (c.opportunities || []).map(o => o.title + ' ' + o.body), c.benefits || [], (c.process || []).map(o => o.title + ' ' + o.body), Object.values(c.sectionTitles || {}));
    async function writeSections(brief, sel, plan, refs){
      if (!caps.sample) return fallbackSectionCopy(brief, sel, G);
      const prompt = sectionPrompt(brief, sel, G, plan, refs && refs.note);
      let c = cleanSectionCopy(await caps.sample.json(prompt), sel, plan);
      const allowed = allowedNumbers(sel, brief, messaging().map(m => m.body).concat((refs && refs.factNumbers) || []));
      const bad = [...new Set(allCopyText(c).flatMap(t => badNumbers(t, allowed)))];
      if (bad.length) { try { c = cleanSectionCopy(await caps.sample.json(prompt + '\n\nIMPORTANT: your last answer used numbers that are not in the sources (' + bad.join(', ') + '). Remove them.'), sel, plan); } catch (e) {} }
      return c;
    }
    async function run(next){
      setErr('');
      try {
        const brief = next.brief; const direction = brief.direction;
        setBusy('Finding verified data, approved stories and photos…');
        const src = gather(Object.assign({}, app, {h}), libFor(), brief);
        const sel = select(brief, src, Object.assign({}, brief.storyIds && brief.storyIds.length ? {storyIds: brief.storyIds} : {}, next.picks || {}));
        /* Creative References: the most relevant notes for this material (kept when only the layout changes) */
        let refs = next.refs && next.copy ? next.refs : null;
        if (!refs) { setBusy('Finding the most relevant Creative References…'); try { refs = await retrieveReferences({brief, docs: lib.documents || [], api: (app.brand && app.brand.api) || {chunks: async () => []}}); } catch (e) { refs = {used: [], note: '', factNumbers: [], style: {}, conflicts: []}; } }
        brief.refStyle = refs.style || {};
        let copy = next.copy; let content; let plan = [];
        if (brief.category === 'one_pager') {
          if (!copy) { setBusy(caps.sample ? 'Writing from the selected sources…' : 'Assembling approved text…'); copy = await writeOnePager(brief, sel, direction, refs); }
          content = buildContent(brief, sel, copy, G, assetSrc);
        } else {
          plan = planSections(brief, sel, G);
          if (!copy) { setBusy(caps.sample ? 'Choosing sections and writing from the selected sources…' : 'Assembling approved text…'); copy = await writeSections(brief, sel, plan, refs); }
          plan = settlePlan(plan, copy, sel);
          content = buildCategoryContent(brief, sel, copy, G, assetSrc, plan);
        }
        const {produce} = await engine();
        const result = await produce({content, brief, sel, copy, guide: G, direction, seed: next.seed, assetFor: asset, api: apiFor(app), assetsById, logoSizes, onStep: setBusy});
        setState({stage: 'ready', brief, direction, src, sel, copy, content, seed: next.seed, picks: next.picks || {}, refs, result, plan: result.plan && result.plan.length ? result.plan : plan, dropped: result.dropped || []});
        setStage('result');
      } catch (e) { console.error(e); setErr((e && e.message) || "The material couldn't be made. Try again."); }
      setBusy('');
    }
    async function start(){
      if (!asStr(request)) return;
      setBusy('Reading the request…');
      const brief = await parse(request);
      await run({brief, seed: 1 + Math.floor(Math.random() * 1000)});
    }
    async function fromForm(b){
      const text = [b.instructions, b.purpose].filter(Boolean).join(' ');
      const h0 = heuristicBrief(text);
      const focus = {programs: [...new Set([].concat(h0.focus.programs, (b.focus || {}).programs || []))], keywords: h0.focus.keywords, projects: (b.focus || {}).projects || []};
      const brief = finishBrief(Object.assign({}, h0, b, {direction: '', tone: '', audienceText: asStr(b.audienceText), focus}), request || text, G);
      await run({brief, seed: 1 + Math.floor(Math.random() * 1000)});
    }
    async function regenerateFrom(x){ setBusy('Rebuilding with the latest data…'); const brief = finishBrief(Object.assign({}, x.brief, {category: categoryOfCreative(x) || 'one_pager'}), x.request || '', G); await run({brief, seed: (x.seed || 1) + 1, picks: (x.sources || {}).picks || {}}); }
    const relayout = () => run(Object.assign({}, state, {seed: (state.seed || 1) + 1}));
    const changeBrief = patch => { const brief = finishBrief(Object.assign({}, state.brief, patch, patch.category ? {pages: 0, direction: ''} : {}, patch.audience !== undefined ? {direction: state.brief.category === 'one_pager' ? '' : state.brief.direction, tone: ''} : {}), state.brief.request, G); run({brief, seed: state.seed, picks: state.picks}); };
    const setDirection = d => run(Object.assign({}, state, {brief: Object.assign({}, state.brief, {direction: d}), copy: state.brief.category === 'one_pager' && !(SLOTS[d] || []).every(k => k in state.copy) ? null : state.copy}));
    const rewrite = () => run(Object.assign({}, state, {copy: null}));
    const editWords = () => openSheet(close => html`<${WordsSheet} close=${close} copy=${state.copy} slots=${state.brief.category === 'one_pager' ? SLOTS[state.direction] : null} sel=${state.sel} onSave=${c => { close(); run(Object.assign({}, state, {copy: c})); }} />`);
    const swap = () => openSheet(close => html`<${SourcesSheet} close=${close} st=${state} onSave=${picks => { close(); run(Object.assign({}, state, {picks, copy: null})); }} />`);

    async function saveDraft(){
      setBusy('Saving the draft and its files…');
      try {
        const r = state.result; const id = crypto.randomUUID(); const base = slug(state.content.headline);
        const files = [];
        const up = async (name, bytes, type, kind, page) => { const path = 'generated/creative/' + id + '/' + name; await mat.api.uploadMaterialFile(path, bytes, type); files.push({kind, path, name, page: page || null, size: bytes.length || bytes.byteLength}); };
        await up(base + '.pdf', r.pdf, 'application/pdf', 'pdf');
        for (let i = 0; i < r.pngs.length; i++) await up(base + (r.pngs.length > 1 ? '-' + (i + 1) : '') + '.png', new Uint8Array(await r.pngs[i].arrayBuffer()), 'image/png', 'png', i + 1);
        setBusy('Making the editable PowerPoint…');
        try { const {renderPptx} = await import('./render-pptx.js'); const {imageLoader} = await engine(); const pp = await renderPptx(r.pages, r.laid, imageLoader(apiFor(app)), {title: state.content.headline}); await up(base + '.pptx', pp, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'pptx'); } catch (e) { console.warn(e); }
        const me = String((window.__platform && window.__platform.email) || '').toLowerCase();
        const brief = Object.assign({}, state.brief, {plan: (state.plan || []).map(x => x.id)});
        const row = {id, title: asStr(state.content.headline).slice(0, 200) || catById(state.brief.category).label, request: state.brief.request, brief, direction: state.direction, format: state.brief.format, guide_id: cur.id, guide_version: cur.version, seed: state.seed,
          copy: state.copy, sources: {stats: state.sel.stats, quotes: state.sel.quotes.map(q => Object.assign({}, q, {portrait: q.portrait ? {id: q.portrait.id, title: q.portrait.title} : null})), photos: state.sel.photos, projects: state.sel.projects.map(x => Object.assign({}, x, {photoAsset: x.photoAsset ? {id: x.photoAsset.id, title: x.photoAsset.title} : null})), story: state.sel.story, stories: state.sel.stories, byProgram: state.sel.byProgram, conflicts: state.src.conflicts, picks: state.picks},
          composition: {pages: r.pages, content: state.content}, checks: r.checks, output: {files, pages: r.pages.length, generatedAt: new Date().toISOString()}, history: [{at: new Date().toISOString(), by: me, action: 'created'}], status: 'draft', regenerated_from: from ? from.id : adaptFrom ? adaptFrom.id : null, created_by: me};
        row.sources = Object.assign({}, row.sources, {references: ((state.refs || {}).used || []).map(u => ({id: u.id, title: u.title, uses: u.uses, why: u.why, period: u.period}))});
        const me2 = me;
        if (from && p.keep && from.status === 'draft' && (from.created_by === me2 || isAdmin)) {
          /* editing a draft updates it in place; its earlier files stay in storage */
          const patch = Object.assign({}, row); ['id', 'created_by', 'regenerated_from', 'history'].forEach(k => delete patch[k]);
          patch.history = (from.history || []).concat([{at: new Date().toISOString(), by: me2, action: 'edited'}]);
          await app.brand.api.update('creative_materials', from.id, patch);
          await app.brand.reload(); showToast('Draft updated.'); nav('creative', {id: from.id});
        } else {
          await app.brand.api.save('creative_materials', row);
          await app.brand.reload(); showToast('Saved to the Materials Library as a draft.');
          nav('creative', {id});
        }
      } catch (e) { showToast(e.message || "Couldn't save."); }
      setBusy('');
    }
    async function exportPptx(){ setBusy('Making the PowerPoint…'); try { const {renderPptx} = await import('./render-pptx.js'); const {imageLoader} = await engine(); const pp = await renderPptx(state.result.pages, state.result.laid, imageLoader(apiFor(app)), {title: state.content.headline}); saveBlob(pp, slug(state.content.headline) + '.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'); } catch (e) { showToast("The PowerPoint couldn't be made."); } setBusy(''); }

    const st = state; const r = st.result;
    const errors = r ? r.checks.filter(c => c.level === 'error') : []; const warns = r ? r.checks.filter(c => c.level === 'warning') : [];
    const legacy = (() => { const m = mat && mat.model; if (!m || !m.families) return 0; return m.families.filter(f => f.status === 'active').length; })();
    const omitted = st.stage === 'ready' && st.brief.category !== 'one_pager' ? (LAYOUTS[st.brief.category] || []).filter(l => !(st.plan || []).some(p => p.id === l.id) && !(l.id === 'cover' && st.brief.pages < 3) && l.id !== 'divider') : [];
    const ts0 = st.stage === 'ready' ? templateSettings(G, st.brief.category) : {};
    return html`<div className="cs-wrap">
      ${stage === 'pick' ? html`<section className="cs-start">
        <div className="card mt-panel cs-request">
          <h2><${Icon} name="spark" size=${20} /> Describe what you need</h2>
          <textarea id="cs-request" className="textarea" rows="3" placeholder="e.g. Create a two-page impact report for a prospective foundation donor highlighting our mural programs, youth empowerment, and community engagement over the past year." value=${request} onChange=${e => setRequest(e.target.value)}></textarea>
          <div className="row-between cs-go"><span className="small muted">The Studio works out the type, audience, period, focus and length. You can change any of them afterwards.</span>
            <button className="btn btn-primary" id="cs-create" disabled=${!asStr(request) || !!busy} onClick=${start}><${Icon} name="spark" size=${18} /> Create</button></div>
          ${!caps.sample ? html`<p className="small notice">Claude isn't available here, so requests are read by keywords and the words come only from approved Content Bank text.</p>` : null}
        </div>
        <h2 className="cs-or">What would you like to create?</h2>
        <${CatCards} onPick=${id => { setBriefInit({category: id}); setStage('brief'); }} />
        ${legacy ? html`<p className="small muted cs-legacy">Need an uploaded or Canva design instead? <button className="link-btn" onClick=${() => nav('builder', {})}>Use an uploaded template</button></p>` : null}
      </section>` : null}
      ${stage === 'brief' ? html`<${BriefForm} init=${briefInit} adaptFrom=${adaptFrom} busy=${busy} onCancel=${adaptFrom ? null : () => setStage('pick')} onGenerate=${fromForm} />` : null}
      ${busy ? html`<div className="mt-busy" role="status"><span className="mt-spin" aria-hidden="true"></span><span>${busy}</span></div>` : null}
      ${err ? html`<p className="error">${err}</p>` : null}
      ${stage === 'result' && st.stage === 'ready' && r ? html`<div className="cs-result">
        <aside className="cs-side">
          <section className="card mt-panel"><h3>What the Studio understood</h3>
            <label className="small">Material type<select className="select select-sm" id="cs-kind" value=${st.brief.category} onChange=${e => changeBrief({category: e.target.value})}>${CATEGORIES.map(k => html`<option key=${k.id} value=${k.id}>${k.label}</option>`)}</select></label>
            <label className="small">Audience<select className="select select-sm" id="cs-aud2" value=${st.brief.audience} onChange=${e => changeBrief({audience: e.target.value, audienceText: ''})}>${AUDIENCES.map(a => html`<option key=${a.id} value=${a.id}>${a.label}</option>`)}</select></label>
            ${st.brief.audienceText ? html`<p className="small">Described as: ${st.brief.audienceText}</p>` : null}
            ${catById(st.brief.category).lengths.length > 1 ? html`<label className="small">Length<select className="select select-sm" id="cs-len2" value=${st.brief.pages} onChange=${e => changeBrief({pages: +e.target.value})}>${catById(st.brief.category).lengths.map(n => html`<option key=${n} value=${n}>${n} ${catById(st.brief.category).unit}${n > 1 ? 's' : ''}</option>`)}</select></label>` : null}
            ${st.brief.category === 'one_pager' || st.brief.category === 'slide_deck' ? html`<label className="small">Layout style<select className="select select-sm" id="cs-dir2" value=${st.direction} onChange=${e => setDirection(e.target.value)}>${DIRECTIONS.map(d => html`<option key=${d} value=${d}>${dirName(G, d)}</option>`)}</select></label>` : null}
            <p className="small muted">${st.brief.period ? 'Reporting period: ' + st.brief.period.label + ' (' + st.brief.period.from + ' to ' + st.brief.period.to + ')' : 'No reporting period'}${(st.brief.focus.programs || []).length || (st.brief.focus.keywords || []).length ? ' · Focus: ' + [].concat(st.brief.focus.programs || [], st.brief.focus.keywords || []).join(', ') : ''}${st.brief.purpose ? ' · Purpose: ' + st.brief.purpose : ''}</p>
            <p className="small muted">Tone: ${st.brief.tone}</p>
            <button className="btn btn-quiet btn-sm" id="cs-edit-brief" onClick=${() => { setBriefInit(st.brief); setStage('brief'); }}><${Icon} name="edit" size=${14} /> Change the details</button></section>
          ${st.brief.category !== 'one_pager' ? html`<section className="card mt-panel"><h3>Layouts used</h3><ol className="small cs-plan">${(st.plan || []).map(x => html`<li key=${x.id}>${(st.copy.sectionTitles || {})[x.id] || x.title}${x.placeholder ? html` <span className="pill tone-orange">Needs staff input</span>` : null}</li>`)}</ol>
            ${omitted.length || (st.dropped || []).length ? html`<p className="small muted">Left out: ${omitted.map(l => l.label + ((st.dropped || []).includes(l.id) ? ' (to fit the length)' : (ts0.off || []).includes(l.id) ? ' (switched off in Manage Templates)' : ' (nothing verified to say for this audience)')).join('; ')}.</p>` : null}</section>` : null}
          <${RF.RefsUsed} refs=${st.refs} />
          <section className="card mt-panel"><h3>Sources used</h3>
            ${st.sel.stats.map((s, i) => html`<p className="small cs-src" key=${s.id}><b>T${i + 1} ${s.value}</b> ${s.label}<small className="muted">${s.source}${s.period ? ' · ' + s.period : ''} · ${(VERIFICATION.find(v => v.id === s.verification) || {}).short || s.verification}</small></p>`)}
            ${st.sel.quotes.map((q, i) => html`<p className="small cs-src" key=${q.id}><b>Q${i + 1}</b> “${trunc(q.text, 90)}” <small className="muted">${q.speaker}${q.descriptor ? ', ' + q.descriptor : ''} · ${q.origin === 'story' ? 'approved story quote' : 'reference testimonial approved for reuse'}</small></p>`)}
            ${(st.sel.stories || []).map((s, i) => html`<p className="small cs-src" key=${s.id}><b>S${i + 1}</b> ${s.title}<small className="muted">Impact Journal story</small></p>`)}
            ${st.sel.projects.map((x, i) => html`<p className="small cs-src" key=${x.id}><b>P${i + 1}</b> ${x.name} ${x.year ? '(' + x.year + ')' : ''}<small className="muted">${x.verified ? 'Confirmed' : 'From a reference document, not yet confirmed'}</small></p>`)}
            ${st.sel.photos.map((x, i) => html`<p className="small cs-src" key=${x.id}><b>I${i + 1}</b> ${trunc(x.title, 60)}</p>`)}
            ${!st.sel.stats.length && !st.sel.quotes.length && !st.sel.story ? html`<p className="small muted">No approved statistics, quotes or stories matched. Add them to the Content Bank or approve stories for external use.</p>` : null}
            ${st.src.conflicts.length ? html`<p className="small notice">${st.src.conflicts.length} figure${st.src.conflicts.length === 1 ? ' has' : 's have'} conflicting values and ${st.src.conflicts.length === 1 ? 'was' : 'were'} left out: ${st.src.conflicts.map(c => c.topic + ' (' + c.options.map(o => o.value).join(' vs ') + ')').join('; ')}. Choose one under Swap sources to use it.</p>` : null}
            <button className="btn btn-ghost btn-sm" id="cs-swap" onClick=${swap}><${Icon} name="swap" size=${14} /> Swap sources</button></section>
          <section className="card mt-panel"><h3>Checks</h3>
            ${!r.checks.length ? html`<p className="mt-ok small"><${Icon} name="check" size=${16} /> Everything passed: accuracy, permissions, contrast, spacing, contact details and QR codes.</p>` : html`<ul className="mt-problems small cs-checks">${errors.concat(warns).map((c, i) => html`<li key=${i} className=${c.level === 'error' ? 'bad' : 'warn'}>${c.text}</li>`)}</ul>`}
          </section>
        </aside>
        <section className="cs-main">
          <div className="mt-actions cs-actions">
            <button className="btn btn-ghost btn-sm" id="cs-edit" onClick=${editWords}><${Icon} name="edit" size=${16} /> Edit words</button>
            <button className="btn btn-ghost btn-sm" id="cs-relayout" onClick=${relayout} disabled=${!!busy}><${Icon} name="refresh" size=${16} /> Another layout</button>
            <button className="btn btn-ghost btn-sm" onClick=${rewrite} disabled=${!!busy || !caps.sample}><${Icon} name="spark" size=${16} /> Rewrite</button>
            <button className="btn btn-ghost btn-sm" id="cs-dl-pdf" onClick=${() => saveBlob(r.pdf, slug(st.content.headline) + '.pdf', 'application/pdf')}><${Icon} name="download" size=${16} /> PDF</button>
            <button className="btn btn-ghost btn-sm" onClick=${() => r.pngs.forEach((b, i) => saveBlob(b, slug(st.content.headline) + (r.pngs.length > 1 ? '-' + (i + 1) : '') + '.png', 'image/png'))}><${Icon} name="download" size=${16} /> PNG</button>
            <button className="btn btn-ghost btn-sm" onClick=${exportPptx}><${Icon} name="download" size=${16} /> PowerPoint</button>
            <button className="btn btn-primary btn-sm" id="cs-save" disabled=${!!busy || !(app.brand && app.brand.state === 'ready')} onClick=${saveDraft}><${Icon} name="save" size=${16} /> Save to library</button>
          </div>
          ${!(app.brand && app.brand.state === 'ready') ? html`<p className="small notice">Saving drafts and approvals need the Brand Library database update (supabase/brand.sql). You can still download the files.</p>` : null}
          <p className="small muted">${catById(st.brief.category).label} · ${r.pages.length} ${catById(st.brief.category).unit}${r.pages.length > 1 ? 's' : ''} · a draft until an administrator approves it.${errors.length ? ' Fix the ' + errors.length + ' error' + (errors.length === 1 ? '' : 's') + ' in the checks before it can be approved.' : ''}</p>
          <div className=${'cs-pages cs-' + st.brief.format}>${urls.map((u, i) => html`<img key=${i} className="cs-page" src=${u} alt=${'Page ' + (i + 1) + ' of the generated material'} />`)}</div>
          <button className="btn btn-quiet btn-sm" onClick=${() => { setStage('pick'); setState({stage: 'idle'}); setRequest(''); }}><${Icon} name="plus" size=${16} /> Start another material</button>
        </section></div>` : null}
    </div>`;
  }

  function WordsSheet({close, copy, slots, sel, onSave}){
    const [c, setC] = useState(JSON.parse(JSON.stringify(copy)));
    const set = (k, v) => setC(x => Object.assign({}, x, {[k]: v}));
    const upd = f => setC(x => { const y = JSON.parse(JSON.stringify(x)); f(y); return y; });
    const LBL = {headline: 'Headline', kicker: 'Small heading', intro: 'Introduction', storyTitle: 'Story title', storyBody: 'Story', statsTitle: 'Statistics heading', page2Title: 'Page 2 heading', cta: 'Call to action', introTitle: 'Statement heading', summary: 'Executive summary', projectsIntro: 'Projects introduction', partnerships: 'Community partnerships', future: 'Future priorities', offeringsIntro: 'Programs introduction', impact: 'Community impact', nextSteps: 'Next steps', closing: 'Closing line', statement: 'Mission slide statement'};
    const LONG = ['intro', 'storyBody', 'summary', 'future', 'impact', 'partnerships', 'nextSteps'];
    const keys = slots ? slots.filter(k => k !== 'sections') : Object.keys(LBL).filter(k => typeof c[k] === 'string' && (c[k] || ['headline', 'kicker', 'cta'].includes(k)));
    const listEd = (k, label, withTitle) => (c[k] || []).length ? html`<h3>${label}</h3>${c[k].map((it, i) => withTitle ? html`<div key=${i} className="row"><${Field} label="Title"><input className="input" value=${it.title || ''} onChange=${e => upd(y => { y[k][i].title = e.target.value; })} /><//><${Field} label="Text"><textarea className="textarea" rows="2" value=${it.body || ''} onChange=${e => upd(y => { y[k][i].body = e.target.value; })}></textarea><//></div>` : html`<${Field} key=${i} label=${label + ' ' + (i + 1)}><textarea className="textarea" rows="2" value=${it} onChange=${e => upd(y => { y[k][i] = e.target.value; })}></textarea><//>`)}` : null;
    return html`<div className="view" style=${{gap: '12px'}}><${SheetHead} title="Edit the words" close=${close} />
      <p className="small muted">Statistics and quotations can't be edited here: they always match their approved source. Numbers you type are checked against the sources.</p>
      ${keys.map(k => html`<${Field} key=${k} label=${LBL[k] || k}>${LONG.includes(k) ? html`<textarea className="textarea" rows="4" id=${'cw-' + k} value=${c[k] || ''} onChange=${e => set(k, e.target.value)}></textarea>` : html`<input className="input" id=${'cw-' + k} value=${c[k] || ''} onChange=${e => set(k, e.target.value)} />`}<//>`)}
      ${slots && slots.includes('sections') ? (c.sections || []).map((s, i) => html`<div key=${i} className="row"><${Field} label=${'Section ' + (i + 1) + ' title'}><input className="input" value=${s.title} onChange=${e => upd(y => { y.sections[i].title = e.target.value; })} /><//><${Field} label="Text"><textarea className="textarea" rows="2" value=${s.body} onChange=${e => upd(y => { y.sections[i].body = e.target.value; })}></textarea><//></div>`) : null}
      ${!slots ? html`${listEd('outcomes', 'Program outcomes', false)}${(c.stories || []).length ? html`<h3>Stories</h3>${c.stories.map((s, i) => html`<div key=${i} className="row"><${Field} label=${'Story ' + s.ref + ' title'}><input className="input" value=${s.title} onChange=${e => upd(y => { y.stories[i].title = e.target.value; })} /><//><${Field} label="Text"><textarea className="textarea" rows="3" value=${s.body} onChange=${e => upd(y => { y.stories[i].body = e.target.value; })}></textarea><//></div>`)}` : null}${listEd('opportunities', 'Partnership opportunities', true)}${listEd('benefits', 'Partnership benefits', false)}${listEd('process', 'Collaboration steps', true)}` : null}
      ${sel.quotes.map((q, i) => html`<${Field} key=${q.id} label=${'Highlighted words in Q' + (i + 1) + ' (comma separated, copied from the quote)'}><input className="input" value=${((c.highlights || {})['Q' + (i + 1)] || []).join(', ')} onChange=${e => upd(y => { y.highlights = y.highlights || {}; y.highlights['Q' + (i + 1)] = e.target.value.split(',').map(s => s.trim()).filter(p => p && q.text.toLowerCase().includes(p.toLowerCase())); })} /><//>`)}
      <div className="row-btns end"><button className="btn btn-ghost" onClick=${close}>Cancel</button><button className="btn btn-primary" id="cw-save" onClick=${() => onSave(c)}>Apply</button></div></div>`;
  }
  function SourcesSheet({close, st, onSave}){
    const s = st.src; const sel = st.sel;
    const [stats, setStats] = useState(sel.stats.map(x => x.id)); const [quotes, setQuotes] = useState(sel.quotes.map(x => x.id)); const [photos, setPhotos] = useState(sel.photos.map(x => x.id)); const [projects, setProjects] = useState(sel.projects.map(x => x.id));
    const tog = (list, setList, id, max) => setList(list.includes(id) ? list.filter(x => x !== id) : (max && list.length >= max ? list.slice(1) : list).concat([id]));
    return html`<div className="view" style=${{gap: '12px'}}><${SheetHead} title="Swap sources" close=${close} />
      <p className="small muted">Only approved, consented sources are listed. Figures that conflict with another figure are marked: choosing one uses it exactly as recorded, with its source.</p>
      <h3>Statistics (up to 4)</h3><div className="mt-picklist">${s.stats.map(x => html`<label key=${x.id} className=${'mt-pickrow' + (stats.includes(x.id) ? ' on' : '')}><input type="checkbox" checked=${stats.includes(x.id)} onChange=${() => tog(stats, setStats, x.id, 4)} /><span><strong>${x.value} · ${x.title}</strong><small className="muted">${x.source}${x.period ? ' · ' + x.period : ''} · ${(VERIFICATION.find(v => v.id === x.verification) || {}).short || x.verification}${x.conflict ? ' · conflicts with another figure' : ''}${x.review && x.review.due ? ' · past its review date' : ''}</small></span></label>`)}</div>
      <h3>Quotations</h3><div className="mt-picklist">${s.quotes.length ? s.quotes.map(x => html`<label key=${x.id} className=${'mt-pickrow' + (quotes.includes(x.id) ? ' on' : '')}><input type="checkbox" checked=${quotes.includes(x.id)} onChange=${() => tog(quotes, setQuotes, x.id, 3)} /><span><strong>“${trunc(x.text, 110)}”</strong><small className="muted">${x.speaker}${x.descriptor ? ', ' + x.descriptor : ''}</small></span></label>`) : html`<p className="small muted">No approved quotations yet.</p>`}</div>
      <h3>Photos</h3><div className="mt-picklist">${s.photos.length ? s.photos.map(x => html`<label key=${x.id} className=${'mt-pickrow' + (photos.includes(x.id) ? ' on' : '')}><input type="checkbox" checked=${photos.includes(x.id)} onChange=${() => tog(photos, setPhotos, x.id, 4)} /><span><strong>${x.title}</strong><small className="muted">${x.program || ''}</small></span></label>`) : html`<p className="small muted">No photos may be used for this channel yet.</p>`}</div>
      ${s.projects.length ? html`<h3>Projects</h3><div className="mt-picklist">${s.projects.map(x => html`<label key=${x.id} className=${'mt-pickrow' + (projects.includes(x.id) ? ' on' : '')}><input type="checkbox" checked=${projects.includes(x.id)} onChange=${() => tog(projects, setProjects, x.id, 8)} /><span><strong>${x.name}</strong><small className="muted">${x.year || ''} · ${x.verified ? 'confirmed' : 'not yet confirmed'}</small></span></label>`)}</div>` : null}
      <div className="row-btns end"><button className="btn btn-ghost" onClick=${close}>Cancel</button><button className="btn btn-primary" id="ss-save" onClick=${() => onSave({statIds: stats, quoteIds: quotes, photoIds: photos, projectIds: projects})}>Use these and rewrite</button></div></div>`;
  }

  /* ---------- saved materials (listed in the unified Materials Library) ---------- */
  function CreativeMaterialView({id}){
    const app = useApp(); const {nav, isAdmin, showToast, openSheet, mat} = app; const lib = useLib();
    const x = (lib.creative || []).find(y => y.id === id);
    const [urls, setUrls] = useState([]);
    useEffect(() => { if (!x) return; let alive = true; Promise.all(((x.output || {}).files || []).filter(f => f.kind === 'png').map(f => mat.api.fileUrl('materials', f.path))).then(u => { if (alive) setUrls(u); }, () => {}); return () => { alive = false; }; }, [x && x.id, x && x.updated_at]);
    if (!x) return html`<div className="view"><button className="btn btn-quiet btn-sm mt-back" onClick=${() => nav('materials', {tab: 'library'})}><${Icon} name="back" size=${16} /> Materials Library</button>${app.brand && app.brand.state === 'ready' ? html`<p className="notice">That material was not found.</p>` : html`<div className="skeleton mt-skel"></div>`}</div>`;
    const me = String((window.__platform && window.__platform.email) || '').toLowerCase();
    const mine = x.created_by === me || isAdmin;
    const errors = (x.checks || []).filter(c => c.level === 'error');
    const files = (x.output || {}).files || [];
    const get = async f => { try { window.open(await mat.api.fileUrl('materials', f.path, f.name), '_blank', 'noopener'); } catch (e) { showToast(e.message); } };
    const setStatus = async (status, msg) => { try { await app.brand.api.update('creative_materials', x.id, {status, history: (x.history || []).concat([{at: new Date().toISOString(), by: me, action: status}])}); await app.brand.reload(); showToast(msg); } catch (e) { showToast(e.message); } };
    const approve = () => openSheet(close => html`<${ConfirmSheet} close=${close} title="Approve for external use?" body=${'Approving preserves "' + x.title + '" exactly as it is, with its files, sources and brand guide version. It can no longer be edited; regenerate it to make a changed copy.'} confirmLabel="Approve" onConfirm=${async () => { close(); await setStatus('approved', 'Approved for external use.'); }} />`);
    const del = () => openSheet(close => html`<${ConfirmSheet} close=${close} title="Delete this draft?" body="The draft is removed from the list. This can't be undone." confirmLabel="Delete draft" onConfirm=${async () => { close(); try { await app.brand.api.remove('creative_materials', x.id); await app.brand.reload(); nav('materials', {tab: 'library'}); showToast('Draft deleted.'); } catch (e) { showToast(e.message); } }} />`);
    const S = STATUS[x.status] || STATUS.draft; const g = currentGuide(lib).guide;
    const cat = catById(categoryOfCreative(x)); const b = x.brief || {};
    const audLabel = b.audienceText || (audById(b.audience) || {}).label || AUDIENCE_LABELS[b.audience] || 'General audiences';
    return html`<div className="view mt-material">
      <button className="btn btn-quiet btn-sm mt-back" onClick=${() => nav('materials', {tab: 'library'})}><${Icon} name="back" size=${16} /> Materials Library</button>
      <header className="mt-mhead"><div><p className="eyebrow mt-eyebrow">${cat ? cat.label : kindById((x.brief || {}).kind).label} · ${audLabel}</p><h1>${x.title}</h1>
        <p className="small muted">Brand guide version ${x.guide_version || 'built-in'} · created ${fmtDate(x.created_at)} by ${who(x.created_by)}${x.approved_at ? ' · approved ' + fmtDate(x.approved_at) + ' by ' + who(x.approved_by) : ''}</p></div><${Pill} tone=${S[1]} dot=${true}>${S[0]}<//></header>
      ${!cat ? html`<p className="notice small"><strong>Needs review:</strong> this ${kindById(b.kind).label.toLowerCase()} isn't one of the four material types. It's kept exactly as it is. Regenerate it as a One-Pager or Slide Deck if you need a current version.</p>` : null}
      ${x.request ? html`<p className="small"><strong>Request:</strong> ${x.request}</p>` : null}
      <div className="mt-actions mt-mactions">
        ${files.filter(f => f.kind !== 'png' || f.page === 1).map(f => html`<button key=${f.path} className="btn btn-ghost btn-sm" onClick=${() => get(f)}><${Icon} name="download" size=${16} /> ${f.kind === 'pdf' ? 'PDF' : f.kind === 'pptx' ? 'PowerPoint' : 'PNG' + (files.filter(z => z.kind === 'png').length > 1 ? ' (page 1)' : '')}</button>`)}
        ${files.filter(f => f.kind === 'png' && f.page > 1).map(f => html`<button key=${f.path} className="btn btn-quiet btn-sm" onClick=${() => get(f)}>PNG ${f.page}</button>`)}
        ${x.status === 'draft' && mine && cat ? html`<button className="btn btn-ghost btn-sm" id="cm-edit" onClick=${() => nav('materials', {tab: 'studio', from: x.id, keep: 1})}><${Icon} name="edit" size=${16} /> Edit</button>` : null}
        ${cat ? html`<button className="btn btn-ghost btn-sm" id="cm-adapt" onClick=${() => nav('materials', {tab: 'studio', adapt: x.id})}><${Icon} name="copy" size=${16} /> Duplicate and adapt</button>` : null}
        <button className="btn btn-ghost btn-sm" id="cm-regenerate" onClick=${() => nav('materials', {tab: 'studio', from: x.id})}><${Icon} name="refresh" size=${16} /> Regenerate</button>
        ${x.status === 'draft' && mine ? html`<button className="btn btn-purple btn-sm" id="cm-submit" onClick=${() => setStatus('in_review', 'Sent for review.')}>Send for review</button>` : null}
        ${isAdmin && (x.status === 'draft' || x.status === 'in_review') ? html`<button className="btn btn-primary btn-sm" id="cm-approve" disabled=${errors.length > 0} title=${errors.length ? 'Resolve the errors in the checks first' : ''} onClick=${approve}><${Icon} name="check" size=${16} /> Approve</button>` : null}
        ${x.status === 'in_review' && mine ? html`<button className="btn btn-quiet btn-sm" onClick=${() => setStatus('draft', 'Returned to draft.')}>Return to draft</button>` : null}
        ${(isAdmin && x.status === 'approved') || (mine && x.status !== 'approved' && x.status !== 'archived') ? html`<button className="btn btn-quiet btn-sm" id="cm-archive" onClick=${() => setStatus('archived', 'Archived.')}><${Icon} name="archive" size=${16} /> Archive</button>` : null}
        ${x.status === 'draft' && mine ? html`<button className="btn btn-quiet btn-sm danger" onClick=${del}>Delete draft</button>` : null}
      </div>
      <div className="mt-mgrid">
        <section className="card mt-panel"><h2>Preview</h2><div className=${'cs-pages cs-' + x.format}>${urls.length ? urls.map((u, i) => html`<img key=${i} className="cs-page" src=${u} alt=${'Page ' + (i + 1)} />`) : html`<div className="skeleton mt-skel"></div>`}</div></section>
        <aside className="mt-mside">
          <section className="card mt-panel"><h2>Checks</h2>${(x.checks || []).length ? html`<ul className="mt-problems small">${x.checks.map((c, i) => html`<li key=${i} className=${c.level === 'error' ? 'bad' : 'warn'}>${c.text}</li>`)}</ul>` : html`<p className="mt-ok small"><${Icon} name="check" size=${16} /> Everything passed.</p>`}</section>
          <section className="card mt-panel"><h2>Sources</h2><ul className="small">
            ${((x.sources || {}).stats || []).map((s, i) => html`<li key=${i}>T${i + 1}: ${s.value} ${s.label} (${s.source}${s.period ? ', ' + s.period : ''})</li>`)}
            ${((x.sources || {}).quotes || []).map((q, i) => html`<li key=${i}>Q${i + 1}: “${trunc(q.text, 80)}” ${q.speaker}</li>`)}
            ${(x.sources || {}).story ? html`<li>S1: story “${x.sources.story.title}”</li>` : null}
            ${((x.sources || {}).projects || []).map((p, i) => html`<li key=${i}>P${i + 1}: ${p.name}</li>`)}
            ${((x.sources || {}).photos || []).map((p, i) => html`<li key=${i}>I${i + 1}: ${p.title}</li>`)}</ul></section>
          <section className="card mt-panel"><h2>History</h2><ul className="mt-hist small">${(x.history || []).map((e, i) => html`<li key=${i}><strong>${who(e.by)}</strong> ${({created: 'created it', in_review: 'sent it for review', approved: 'approved it', draft: 'returned it to draft', archived: 'archived it'})[e.action] || e.action} <span className="muted">· ${fmtDate(e.at)}</span></li>`)}</ul></section>
        </aside></div></div>`;
  }
  /* ---------- Manage Templates: the four foundational templates ---------- */
  /* sample content for previews: clearly marked, never saved or exported */
  function sampleSel(lib){
    const photos = (lib.assets || []).filter(a => /^photos-murals/.test(a.category) && (a.status || 'active') === 'active' && !a.identifiable).slice(0, 4).map((a, i) => ({id: 'asset:' + a.id, assetId: a.id, title: a.title, alt: a.title, src: assetSrc(a), w: a.width, h: a.height}));
    const projects = (lib.projects || []).filter(p => p.status !== 'archived').slice(0, 2).map(p => Object.assign({}, p, {photoAsset: (lib.assets || []).find(a => a.id === p.photo_asset_id && !a.identifiable) || null}));
    return {stats: [1, 2, 3, 4].map(i => ({id: 's' + i, value: '00', label: 'Sample statistic: a verified figure appears here', title: 'Sample ' + i, source: 'Sample', period: 'Sample', verification: 'program_records'})),
      quotes: [{id: 'q1', origin: 'sample', text: 'A sample quotation. Approved quotes appear here, word for word.', speaker: 'Sample speaker', descriptor: 'Sample', highlights: ['word for word']}],
      stories: [{id: 'st1', title: 'Sample story', name: '', program: 'Sample program', summary: 'A participant story from the Impact Journal appears here when it is approved for external use.'}],
      story: null, projects, photos, byProgram: [{program: 'Sample program A', students: 6}, {program: 'Sample program B', students: 4}, {program: 'Sample program C', students: 2}], byProgramLabel: 'sample period', partners: ['Sample partner'], messaging: [], conflicts: []};
  }
  const SAMPLE_TEXT = 'Sample text. The Studio writes this for each audience from verified records and approved text.';
  function sampleCopy(sel){ return {headline: 'Sample headline for this template', kicker: 'Sample', summary: SAMPLE_TEXT, outcomes: [SAMPLE_TEXT, SAMPLE_TEXT], stories: sel.stories.map((s, i) => ({ref: 'S' + (i + 1), title: s.title, body: s.summary})), projectsIntro: SAMPLE_TEXT, partnerships: SAMPLE_TEXT, future: SAMPLE_TEXT, intro: SAMPLE_TEXT, offeringsIntro: SAMPLE_TEXT, impact: SAMPLE_TEXT, opportunities: [{title: 'Sample opportunity', body: SAMPLE_TEXT}, {title: 'Sample opportunity', body: SAMPLE_TEXT}], benefits: ['Sample benefit', 'Sample benefit', 'Sample benefit'], process: [{title: 'Sample step', body: SAMPLE_TEXT}, {title: 'Sample step', body: SAMPLE_TEXT}, {title: 'Sample step', body: SAMPLE_TEXT}], nextSteps: SAMPLE_TEXT, cta: 'Sample call to action', closing: SAMPLE_TEXT, statement: SAMPLE_TEXT, sectionTitles: {}, highlights: {}}; }
  function TemplatePreview({cat, settings, guide}){
    const app = useApp(); const lib = useLib();
    const [pngs, setPngs] = useState(null); const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
    const urls = useBlobUrls(pngs);
    const asset = useMemo(() => assetResolver(lib), [lib.assets]);
    async function go(){
      setErr(''); setBusy('Laying out the sample…');
      try {
        const G2 = Object.assign({}, guide, {templates: Object.assign({}, guide.templates || {}, {[cat]: settings})});
        const sel = sampleSel(lib);
        const brief = finishBrief({category: cat, audience: 'general', pages: settings.defaultLength || 0, focus: {programs: [], keywords: [], projects: []}, direction: cat === 'slide_deck' ? settings.style : ''}, '', G2);
        let content;
        if (cat === 'one_pager') { const c = {headline: 'Sample headline', kicker: 'Sample', intro: SAMPLE_TEXT, storyTitle: 'Sample story', storyBody: SAMPLE_TEXT, statsTitle: 'Our impact', sections: [{title: 'Sample', body: SAMPLE_TEXT}, {title: 'Sample', body: SAMPLE_TEXT}], cta: 'Sample call to action', introTitle: 'Sample', page2Title: '', highlights: {}, refs: {}}; content = buildContent(brief, Object.assign({}, sel, {story: sel.stories[0]}), c, G2, assetSrc); }
        else { const copy = sampleCopy(sel); const plan = settlePlan(planSections(Object.assign({}, brief, {instructions: 'opportunities benefits process priorities'}), sel, G2), copy, sel); content = buildCategoryContent(brief, sel, copy, G2, assetSrc, plan); }
        const {produce} = await engine();
        const r = await produce({content, brief, sel, copy: {}, guide: G2, direction: brief.direction, seed: 2, assetFor: asset, api: apiFor(app), assetsById: new Map(), logoSizes: {}, onStep: setBusy});
        setPngs(r.pngs);
      } catch (e) { console.error(e); setErr(e.message || "The preview couldn't be made."); }
      setBusy('');
    }
    return html`<section className="card mt-panel mtp-preview"><div className="row-between"><h3>Preview</h3><button className="btn btn-ghost btn-sm" id="mtp-preview" disabled=${!!busy} onClick=${go}><${Icon} name="eye" size=${16} /> ${pngs ? 'Refresh preview' : 'Preview with sample content'}</button></div>
      ${busy ? html`<div className="mt-busy" role="status"><span className="mt-spin" aria-hidden="true"></span><span>${busy}</span></div>` : null}${err ? html`<p className="error">${err}</p>` : null}
      ${urls.length ? html`<p className="small muted">Sample content, to show the layouts and design. Real materials use verified records and approved text.</p><div className=${'mtp-pages ' + (cat === 'slide_deck' ? 'slides' : 'letters')}>${urls.map((u, i) => html`<img key=${i} src=${u} alt=${'Sample page ' + (i + 1)} />`)}</div>` : !busy ? html`<p className="small muted">See every layout this template can use, with your current settings.</p>` : null}
    </section>`;
  }
  function TemplateDetail({cat, back}){
    const app = useApp(); const {isAdmin, nav, showToast, mat} = app; const lib = useLib();
    const cur = currentGuide(lib); const G = cur.guide; const c = catById(cat);
    const saved = templateSettings(G, cat);
    const [s, setS] = useState(saved);
    const [busy, setBusy] = useState('');
    const dirty = JSON.stringify(s) !== JSON.stringify(saved);
    const set = (k, v) => setS(x => Object.assign({}, x, {[k]: v}));
    const tog = id => setS(x => { const off = new Set(x.off || []); if (off.has(id)) off.delete(id); else off.add(id); return Object.assign({}, x, {off: [...off]}); });
    const m = mat && mat.model;
    const legacy = m ? m.families.filter(f => categoryOfType(m.typ.get(f.material_type_id)) === cat) : [];
    const refs = (lib.documents || []).filter(d => d.status === 'active' && (d.preferred_for || []).some(x => x === cat || KIND_CATEGORY[x] === cat));
    const brandReady = app.brand && app.brand.state === 'ready';
    async function publish(status){
      setBusy(status === 'published' ? 'Publishing…' : 'Saving…');
      try {
        const next = Math.max(0, ...((lib.guides || []).map(x => x.version_no))) + 1;
        const guide = Object.assign({}, G, {version: next, templates: Object.assign({}, G.templates || {}, {[cat]: s})});
        await app.brand.api.insert('brand_guides', [{version_no: next, guide, notes: 'Updated the ' + c.label + ' template', status}]);
        await app.brand.reload(); showToast(status === 'published' ? c.label + ' template published as brand guide version ' + next + '. Materials made earlier keep their own files and version.' : 'Saved as draft version ' + next + '.');
      } catch (e) { showToast(e.message); }
      setBusy('');
    }
    async function upload(file){
      if (!file) return; setBusy('Uploading and analyzing the design reference…');
      try {
        if (app.brand.refsReady) {
          const r = await processReference({file, api: app.brand.api, sample: app.caps && app.caps.sample, guide: G, metrics: app.metrics || [], docs: lib.documents || [], assets: lib.assets || [], onStep: setBusy});
          await app.brand.api.update('brand_documents', r.id, {preferred: true, preferred_for: [cat], uses: ['design'], analysis: Object.assign({}, r.analysis, {editedFields: ['preferred', 'uses', 'preferred_for']}), updated_at: new Date().toISOString()});
        } else {
          const key = cat + '-ref-' + Date.now().toString(36); const path = 'documents/' + key + '/' + file.name.replace(/[^\w.\-]+/g, '-');
          await app.brand.api.upload(path, file, file.type || 'application/octet-stream');
          await app.brand.api.insert('brand_documents', [{key, title: file.name.replace(/\.[a-z0-9]+$/i, ''), role: cat === 'partnership_packet' || cat === 'slide_deck' ? 'editorial' : cat === 'impact_report' ? 'donor' : 'promo', purpose: 'Design reference for the ' + c.label + ' template', files: [{path, name: file.name, mime: file.type, size: file.size}], preferred_for: [cat], status: 'active'}]);
        }
        await app.brand.reload(); showToast('Design reference added to Creative References as a preferred visual reference for every ' + c.label + '.');
      } catch (e) { showToast(e.message); }
      setBusy('');
    }
    const swatch = k => html`<button key=${k} type="button" className=${'mtp-swatch' + (s.accent === k ? ' on' : '')} style=${{background: PALETTE_KEYS[k][0]}} aria-label=${k} aria-pressed=${s.accent === k} disabled=${!isAdmin} onClick=${() => set('accent', k)}></button>`;
    return html`<div className="mtp-detail">
      <button className="btn btn-quiet btn-sm mt-back" onClick=${back}><${Icon} name="back" size=${16} /> All templates</button>
      <header className="mtp-head"><img src=${'/brand/previews/' + cat + '.png'} alt="" /><div><p className="eyebrow">Foundational template</p><h2>${c.label}</h2><p className="muted">${c.description} ${c.formatLabel}. Used for every audience: the Studio adapts the content, not the template.</p></div></header>
      <div className="mtp-grid">
        <section className="card mt-panel"><h3>Page layouts</h3><p className="small muted">${cat === 'one_pager' ? 'Single-page compositions the Studio chooses between by audience and purpose.' : 'The Studio picks from these for each audience, request and length. Switch off any you never want used.'}</p>
          <ul className="mtp-layouts">${(LAYOUTS[cat] || []).map(l => html`<li key=${l.id}><label><input type="checkbox" checked=${!(s.off || []).includes(l.id)} disabled=${!isAdmin || l.required} onChange=${() => tog(l.id)} /><span><strong>${l.label}</strong>${l.required ? html`<small> · always included</small>` : null}${l.note ? html`<small className="muted"> · ${l.note}</small>` : null}</span></label></li>`)}</ul></section>
        <section className="card mt-panel"><h3>Design</h3>
          ${cat === 'impact_report' || cat === 'partnership_packet' ? html`<label className="small">Cover page<select className="select select-sm" id="mtp-cover" value=${s.cover} disabled=${!isAdmin} onChange=${e => set('cover', e.target.value)}><option value="photo">Full-bleed photo</option><option value="type">Bold type with ABG color bars</option><option value="editorial">Editorial (mint and cream)</option></select></label>` : null}
          ${cat === 'slide_deck' ? html`<label className="small">Slide style<select className="select select-sm" id="mtp-style" value=${s.style} disabled=${!isAdmin} onChange=${e => set('style', e.target.value)}>${DIRECTIONS.map(d => html`<option key=${d} value=${d}>${dirName(G, d)}</option>`)}</select></label>` : null}
          ${cat !== 'one_pager' ? html`<div className="small"><span>Accent color</span><div className="mtp-swatches">${Object.keys(PALETTE_KEYS).map(swatch)}</div></div>` : null}
          ${c.lengths.length > 1 ? html`<label className="small">Default length<select className="select select-sm" value=${s.defaultLength} disabled=${!isAdmin} onChange=${e => set('defaultLength', +e.target.value)}>${c.lengths.map(n => html`<option key=${n} value=${n}>${n} ${c.unit}s</option>`)}</select></label>` : null}
          <p className="small muted">Fonts, colors, logo and graphics come from the Brand Library (brand guide version ${cur.version || 'built-in'}).</p>
          ${isAdmin ? html`<div className="row-btns">${dirty ? html`<span className="pill tone-orange">Unpublished changes</span>` : null}<button className="btn btn-ghost btn-sm" disabled=${!dirty || !!busy || !brandReady} onClick=${() => publish('draft')}>Save draft</button><button className="btn btn-primary btn-sm" id="mtp-publish" disabled=${!dirty || !!busy || !brandReady} onClick=${() => publish('published')}>Publish changes</button></div><p className="small muted">Preview below before publishing. Materials already made keep their own files and the guide version they used.</p>` : html`<p className="small muted">Only administrators can change templates.</p>`}
        </section>
      </div>
      <${TemplatePreview} cat=${cat} settings=${s} guide=${G} />
      <div className="mtp-grid">
        <section className="card mt-panel"><h3>Design references</h3><p className="small muted">Documents the Studio learns from for this type: structure, voice and design approach, never their facts.</p>
          ${refs.length ? html`<ul className="small">${refs.map(d => html`<li key=${d.id}>${d.title}${d.year ? ' (' + d.year + ')' : ''}</li>`)}</ul>` : html`<p className="small muted">None yet.</p>`}
          ${isAdmin ? html`<div className="row-btns"><label className="btn btn-ghost btn-sm"><${Icon} name="upload" size=${16} /> Upload a replacement design or reference<input type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.svg" disabled=${!brandReady || !!busy} onChange=${e => upload(e.target.files[0])} /></label><button className="btn btn-ghost btn-sm" onClick=${() => nav('brand')}>Brand Library</button></div>` : null}</section>
        <section className="card mt-panel"><h3>Canva and uploaded templates</h3><p className="small muted">Older audience-specific templates are kept and still work: staff can choose them in the Studio under “Use an uploaded template”.</p>
          ${legacy.length ? html`<ul className="mtp-legacy small">${legacy.map(f => { const t = m.typ.get(f.material_type_id); const a = t && m.aud.get(t.audience_id); return html`<li key=${f.id}><span><strong>${f.name}</strong><small className="muted"> · ${t ? t.name : ''}${a ? ' · ' + a.name : ''}${f.status === 'archived' ? ' · archived' : ''}</small></span>${isAdmin ? html`<button className="btn btn-quiet btn-sm" onClick=${() => nav('template-edit', {mode: 'update', familyId: f.id})}>Open</button>` : null}</li>`; })}</ul>` : html`<p className="small muted">None for this type.</p>`}
          ${isAdmin ? html`<div className="row-btns"><button className="btn btn-ghost btn-sm mt-canva-btn" onClick=${() => nav('template-edit', {mode: 'new', kind: 'canva'})}><span className="mt-canva-dot">C</span> Connect a Canva design</button><button className="btn btn-ghost btn-sm" onClick=${() => nav('template-edit', {mode: 'new', kind: 'file'})}><${Icon} name="upload" size=${16} /> Upload a template file</button></div>` : null}</section>
      </div>
    </div>`;
  }
  function ManageFour({params}){
    const app = useApp(); const {isAdmin, nav, showToast, mat} = app; const lib = useLib();
    const p = params || {};
    const [cat, setCat] = useState(catById(p.cat) ? p.cat : '');
    const G = currentGuide(lib).guide;
    const m = mat && mat.model;
    const [busy, setBusy] = useState('');
    if (cat) return html`<${TemplateDetail} key=${cat} cat=${cat} back=${() => setCat('')} />`;
    const unmapped = m ? m.types.filter(t => t.active !== false && !categoryOfType(t)) : [];
    const offFour = (lib.creative || []).filter(x => !categoryOfCreative(x) && x.status !== 'archived');
    const canSet = m && m.types.some(t => 'category' in t);
    async function assign(t, v){ setBusy(t.id); try { await mat.api.update('mat_types', t.id, {category: v || null}); await mat.reload(); showToast(t.name + (v ? ' now uses the ' + catById(v).label + ' template.' : ' marked as reviewed.')); } catch (e) { showToast(e.message); } setBusy(''); }
    return html`<div className="mtp-wrap">
      <div className="mtp-cards">${CATEGORIES.map(c => { const ts = templateSettings(G, c.id); const n = (LAYOUTS[c.id] || []).length; const on = n - (ts.off || []).length; const leg = m ? m.families.filter(f => categoryOfType(m.typ.get(f.material_type_id)) === c.id && f.status !== 'archived').length : 0;
        return html`<button key=${c.id} type="button" id=${'mtp-' + c.id} className=${'mtp-card tone-' + c.tone} onClick=${() => setCat(c.id)}>
          <span className="mtp-card-preview"><img src=${'/brand/previews/' + c.id + '.png'} alt="" loading="lazy" /></span>
          <span className="mtp-card-body"><strong>${c.label}</strong><span className="small">${c.description}</span><span className="small muted">${c.formatLabel} · ${on} of ${n} ${c.id === 'one_pager' ? 'compositions' : 'layouts'} in use${leg ? ' · ' + leg + ' older template' + (leg === 1 ? '' : 's') : ''}</span><span className="mtp-card-go">Manage <${Icon} name="arrow" size=${18} /></span></span>
        </button>`; })}</div>
      ${isAdmin && (unmapped.length || offFour.length) ? html`<section className="card mt-panel mtp-review" id="mtp-review"><h3>Needs review</h3>
        <p className="small muted">These don't clearly fit one of the four types. Nothing was changed or deleted.</p>
        ${unmapped.length ? html`<ul className="mtp-legacy small">${unmapped.map(t => html`<li key=${t.id}><span><strong>${t.name}</strong><small className="muted"> · older material type · ${(m.aud.get(t.audience_id) || {}).name || ''}</small></span>${canSet ? html`<select className="select select-sm" aria-label=${'Template for ' + t.name} disabled=${busy === t.id} value="" onChange=${e => assign(t, e.target.value)}><option value="">Choose a template…</option>${CATEGORIES.map(c => html`<option key=${c.id} value=${c.id}>${c.label}</option>`)}</select>` : html`<small className="muted">Run supabase/materials-consolidate.sql to assign it.</small>`}</li>`)}</ul>` : null}
        ${offFour.length ? html`<p className="small">${offFour.length} Creative Studio material${offFour.length === 1 ? ' is a social graphic' : 's are social graphics'}, which aren't one of the four types. They stay in the library under Needs review. <button className="link-btn" onClick=${() => nav('materials', {tab: 'library', cat: 'review'})}>Show them</button></p>` : null}
      </section>` : null}
    </div>`;
  }

  return {CreativeStudio, CreativeMaterialView, ManageTemplates: ManageFour, CreativeReferences: RF.CreativeReferences, RefPickerSheet: RF.RefPickerSheet, RefsUsed: RF.RefsUsed, useLib, apiFor, saveBlob};
}
