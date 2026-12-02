/* Creative Studio (Impact Materials › Creative Studio): a natural-language request becomes a designed, checked draft.
 * Staff can change the creative direction, swap statistics, quotes and photos, edit the words, try another layout,
 * save, export (PDF, PNG, PowerPoint) and send for approval. Approved materials never change. */
import { parsePrompt, cleanBrief, heuristicBrief, gather, select, copyPrompt, cleanCopy, fallbackCopy, buildContent, allowedNumbers, badNumbers, KINDS, kindById, AUDIENCE_LABELS, DIRECTIONS, SLOTS } from './brief.js';
import { FORMATS } from './compose.js';
/* the layout and PDF engine (pdf-lib, fonts) loads only when the Studio first makes something */
const engine = () => import('./engine.js');
import { currentGuide, assetResolver, assetSrc, BUILTIN } from '../brand/library.js';
import { VERIFICATION } from '../materials/content.js';

const EXAMPLES = [
  'Create a two-page donor impact summary highlighting our mural programs and youth engagement over the past three months.',
  'Make a square testimonial graphic for Instagram using an approved youth quote.',
  'Create a project portfolio page for the Lion Pride mural for LAUSD.',
  'Design a flyer promoting our after-school mural program to community councils.',
];
export function createCreativeUI(ui){
  const {html, useState, useEffect, useMemo, useRef, useApp, Icon, Pill, Field, SheetHead, ConfirmSheet, fmtDate, asStr, trunc, h} = ui;
  const useLib = () => { const {brand} = useApp(); return brand && brand.state === 'ready' ? brand : {documents: [], assets: [], testimonials: [], projects: [], guides: [], creative: []}; };
  const who = e => { const n = String(e || '').split('@')[0].split(/[._-]/)[0]; return n ? n.charAt(0).toUpperCase() + n.slice(1) : 'ABG'; };
  const STATUS = {draft: ['Draft', 'neutral'], in_review: ['In review', 'purple'], approved: ['Approved', 'good'], archived: ['Archived', 'outline']};
  const dirName = (g, d) => ((g.directions || {})[d] || {}).name || d;
  function useBlobUrls(blobs){ const [urls, setUrls] = useState([]); useEffect(() => { const u = (blobs || []).map(b => URL.createObjectURL(b)); setUrls(u); return () => u.forEach(x => URL.revokeObjectURL(x)); }, [blobs]); return urls; }
  function apiFor(app){ const m = app.mat && app.mat.api; const b = app.brand && app.brand.api; return {materialFile: p => m.materialFile(p), brandFile: p => b.brandFile(p)}; }
  const saveBlob = (bytes, name, type) => { const blob = bytes instanceof Blob ? bytes : new Blob([bytes], {type}); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const slug = s => String(s || 'abg-material').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'abg-material';

  /* ---------- the studio ---------- */
  function CreativeStudio({params}){
    const app = useApp(); const {caps, showToast, nav, isAdmin, openSheet, mat} = app;
    const lib = useLib();
    const cur = currentGuide(lib); const G = cur.guide;
    const p = params || {};
    const from = p.from ? (lib.creative || []).find(x => x.id === p.from) : null;
    const [request, setRequest] = useState(from ? from.request || '' : (p.request || ''));
    const [dirOverride, setDirOverride] = useState('auto');
    const [state, setState] = useState({stage: 'idle'});
    const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
    const [saved, setSaved] = useState(null);
    const urls = useBlobUrls(state.result && state.result.pngs);
    const asset = useMemo(() => assetResolver(lib), [lib.assets]);
    const assetsById = useMemo(() => new Map((lib.assets || []).map(a => [a.id, a])), [lib.assets]);
    const logoSizes = {'logo-color': {w: (BUILTIN['logo-color'] || [])[1]}, 'logo-white': {w: (BUILTIN['logo-white'] || [])[1]}};
    const libFor = () => ({assets: lib.assets || [], testimonials: (lib.testimonials || []).map(t => Object.assign({}, t, {docTitle: ((lib.documents || []).find(d => d.id === t.document_id) || {}).title})), projects: lib.projects || [], assetSrc});
    useEffect(() => { if (from && state.stage === 'idle') regenerateFrom(from); }, [from && from.id]);

    async function parse(text){
      const today = new Date().toISOString().slice(0, 10);
      if (!caps.sample) return cleanBrief(heuristicBrief(text), text);
      try { return cleanBrief(await caps.sample.json(parsePrompt(text, today), {modelTier: 'quick'}), text); } catch (e) { return cleanBrief(null, text); }
    }
    async function write(brief, sel, direction){
      const messaging = (mat.content || []).filter(c => c.kind === 'messaging' && c.status === 'approved' && c.category !== 'disclosure');
      if (!caps.sample) return fallbackCopy(brief, sel, G, messaging);
      const refs = (lib.documents || []).filter(d => d.status !== 'archived' && (d.preferred_for || []).includes(brief.kind) && ((d.analysis || {}).strengths || []).length);
      const extra = refs.length ? '\n\nLearn from ABG’s preferred references for this kind of material (their approach, not their facts):\n' + refs.map(d => '- ' + d.title + ': ' + d.analysis.strengths.join('; ')).join('\n') : '';
      const slots = SLOTS[direction] || SLOTS.donor;
      let raw = await caps.sample.json(copyPrompt(brief, sel, G, direction, messaging) + extra);
      let c = cleanCopy(raw, sel, slots);
      /* one retry when Claude used a number that isn't in the sources */
      const allowed = allowedNumbers(sel, brief, messaging.map(m => m.body));
      const bad = slots.flatMap(k => k === 'sections' ? (c.sections || []).flatMap(s => badNumbers(s.title + ' ' + s.body, allowed)) : badNumbers(c[k], allowed));
      if (bad.length) { try { raw = await caps.sample.json(copyPrompt(brief, sel, G, direction, messaging) + extra + '\n\nIMPORTANT: your last answer used numbers that are not in the sources (' + bad.join(', ') + '). Remove them.'); c = cleanCopy(raw, sel, slots); } catch (e) {} }
      return c;
    }
    async function run(next){
      setErr('');
      try {
        const brief = next.brief; const direction = next.direction;
        setBusy('Finding verified data, approved stories and photos…');
        const src = gather(Object.assign({}, app, {h}), libFor(), brief);
        const sel = select(brief, src, next.picks || {});
        let copy = next.copy;
        if (!copy) { setBusy(caps.sample ? 'Writing from the selected sources…' : 'Assembling approved text…'); copy = await write(brief, sel, direction); }
        const content = buildContent(brief, sel, copy, G, assetSrc);
        const {produce} = await engine();
        const result = await produce({content, brief, sel, copy, guide: G, direction, seed: next.seed, assetFor: asset, api: apiFor(app), assetsById, logoSizes, onStep: setBusy});
        setState({stage: 'ready', brief, direction, src, sel, copy, content, seed: next.seed, picks: next.picks || {}, result});
        setSaved(null);
      } catch (e) { console.error(e); setErr((e && e.message) || "The material couldn't be made. Try again."); }
      setBusy('');
    }
    async function start(){
      if (!asStr(request)) return;
      setBusy('Reading the request…'); setState({stage: 'working'});
      const brief = await parse(request);
      const pref = (G.preferences || {})[brief.kind];
      const direction = dirOverride !== 'auto' ? dirOverride : (brief.direction || (pref && pref.direction) || kindById(brief.kind).direction);
      await run({brief, direction, seed: 1 + Math.floor(Math.random() * 1000)});
    }
    async function regenerateFrom(x){ setBusy('Rebuilding with the latest data…'); setState({stage: 'working'}); await run({brief: x.brief, direction: x.direction, seed: x.seed + 1, picks: (x.sources || {}).picks || {}}); }
    const relayout = () => run(Object.assign({}, state, {seed: (state.seed || 1) + 1}));
    const changeBrief = patch => { const brief = Object.assign({}, state.brief, patch); const k = kindById(brief.kind); brief.format = k.format; brief.layout = k.layout; brief.channel = k.channel; if (patch.kind) brief.pages = k.pages || 1; run({brief, direction: patch.kind ? ((G.preferences[brief.kind] || {}).direction || k.direction) : state.direction, seed: state.seed, picks: state.picks}); };
    const setDirection = d => run(Object.assign({}, state, {direction: d, copy: (SLOTS[d] || []).every(k => k in state.copy) ? state.copy : null}));
    const rewrite = () => run(Object.assign({}, state, {copy: null}));
    const editWords = () => openSheet(close => html`<${WordsSheet} close=${close} copy=${state.copy} slots=${SLOTS[state.direction]} sel=${state.sel} onSave=${c => { close(); run(Object.assign({}, state, {copy: c})); }} />`);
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
        const row = {id, title: asStr(state.content.headline).slice(0, 200) || kindById(state.brief.kind).label, request: state.brief.request, brief: state.brief, direction: state.direction, format: state.brief.format, guide_id: cur.id, guide_version: cur.version, seed: state.seed,
          copy: state.copy, sources: {stats: state.sel.stats, quotes: state.sel.quotes.map(q => Object.assign({}, q, {portrait: q.portrait ? {id: q.portrait.id, title: q.portrait.title} : null})), photos: state.sel.photos, projects: state.sel.projects.map(x => Object.assign({}, x, {photoAsset: x.photoAsset ? {id: x.photoAsset.id, title: x.photoAsset.title} : null})), story: state.sel.story, conflicts: state.src.conflicts, picks: state.picks},
          composition: {pages: r.pages, content: state.content}, checks: r.checks, output: {files, generatedAt: new Date().toISOString()}, history: [{at: new Date().toISOString(), by: me, action: 'created'}], status: 'draft', regenerated_from: from ? from.id : null, created_by: me};
        await app.brand.api.save('creative_materials', row);
        await app.brand.reload(); setSaved(row); showToast('Draft saved.');
        nav('creative', {id});
      } catch (e) { showToast(e.message || "Couldn't save."); }
      setBusy('');
    }
    async function exportPptx(){ setBusy('Making the PowerPoint…'); try { const {renderPptx} = await import('./render-pptx.js'); const {imageLoader} = await engine(); const pp = await renderPptx(state.result.pages, state.result.laid, imageLoader(apiFor(app)), {title: state.content.headline}); saveBlob(pp, slug(state.content.headline) + '.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'); } catch (e) { showToast("The PowerPoint couldn't be made."); } setBusy(''); }

    const st = state; const r = st.result;
    const errors = r ? r.checks.filter(c => c.level === 'error') : []; const warns = r ? r.checks.filter(c => c.level === 'warning') : [];
    return html`<div className="cs-wrap">
      <section className="card mt-panel cs-request">
        <h2><${Icon} name="spark" size=${20} /> What do you need?</h2>
        <textarea id="cs-request" className="textarea" rows="3" placeholder="e.g. Create a two-page donor impact summary highlighting our mural programs and youth engagement over the past three months." value=${request} onChange=${e => setRequest(e.target.value)}></textarea>
        <div className="chips cs-examples">${EXAMPLES.map(x => html`<button key=${x} type="button" className="chip" onClick=${() => setRequest(x)}>${trunc(x, 60)}</button>`)}</div>
        <div className="row-between cs-go"><label className="small cs-dir">Creative direction <select className="select select-sm" id="cs-dir" value=${dirOverride} onChange=${e => setDirOverride(e.target.value)}><option value="auto">Choose for me</option>${DIRECTIONS.map(d => html`<option key=${d} value=${d}>${dirName(G, d)}</option>`)}</select></label>
          <button className="btn btn-primary" id="cs-create" disabled=${!asStr(request) || !!busy} onClick=${start}><${Icon} name="spark" size=${18} /> Create</button></div>
        ${!caps.sample ? html`<p className="small notice">Claude isn't available here, so requests are read by keywords and the words come only from approved Content Bank text.</p>` : null}
        ${lib === undefined || !(lib.assets || []).length ? html`<p className="small muted">Using the built-in brand guide and graphics. Photography appears once the Brand Library is set up and its photos have documented consent, or from approved Content Bank images.</p>` : null}
      </section>
      ${busy ? html`<div className="mt-busy" role="status"><span className="mt-spin" aria-hidden="true"></span><span>${busy}</span></div>` : null}
      ${err ? html`<p className="error">${err}</p>` : null}
      ${st.stage === 'ready' && r ? html`<div className="cs-result">
        <aside className="cs-side">
          <section className="card mt-panel"><h3>Brief</h3>
            <label className="small">Material<select className="select select-sm" id="cs-kind" value=${st.brief.kind} onChange=${e => changeBrief({kind: e.target.value})}>${KINDS.map(k => html`<option key=${k.id} value=${k.id}>${k.label}</option>`)}</select></label>
            <label className="small">Audience<select className="select select-sm" value=${st.brief.audience} onChange=${e => changeBrief({audience: e.target.value})}>${Object.entries(AUDIENCE_LABELS).map(([k, l]) => html`<option key=${k} value=${k}>${l}</option>`)}</select></label>
            <label className="small">Creative direction<select className="select select-sm" id="cs-dir2" value=${st.direction} onChange=${e => setDirection(e.target.value)}>${DIRECTIONS.map(d => html`<option key=${d} value=${d}>${dirName(G, d)}</option>`)}</select></label>
            <p className="small muted">${FORMATS[st.brief.format].label}${st.result.pages.length > 1 ? ', ' + st.result.pages.length + (st.brief.format === 'slide' ? ' slides' : st.brief.format === 'letter' ? ' pages' : ' frames') : ''}${st.brief.period ? ' · ' + st.brief.period.label + ' (' + st.brief.period.from + ' to ' + st.brief.period.to + ')' : ''}${(st.brief.focus.programs || []).length ? ' · ' + st.brief.focus.programs.join(', ') : ''}</p></section>
          <section className="card mt-panel"><h3>Sources used</h3>
            ${st.sel.stats.map((s, i) => html`<p className="small cs-src" key=${s.id}><b>T${i + 1} ${s.value}</b> ${s.label}<small className="muted">${s.source}${s.period ? ' · ' + s.period : ''} · ${(VERIFICATION.find(v => v.id === s.verification) || {}).short || s.verification}</small></p>`)}
            ${st.sel.quotes.map((q, i) => html`<p className="small cs-src" key=${q.id}><b>Q${i + 1}</b> “${trunc(q.text, 90)}” <small className="muted">${q.speaker}${q.descriptor ? ', ' + q.descriptor : ''} · ${q.origin === 'story' ? 'approved story quote' : 'reference testimonial approved for reuse'}</small></p>`)}
            ${st.sel.story ? html`<p className="small cs-src"><b>S1</b> ${st.sel.story.title}<small className="muted">Impact Journal story</small></p>` : null}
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
            <button className="btn btn-primary btn-sm" id="cs-save" disabled=${!!busy || !(app.brand && app.brand.state === 'ready')} onClick=${saveDraft}><${Icon} name="save" size=${16} /> Save draft</button>
          </div>
          ${!(app.brand && app.brand.state === 'ready') ? html`<p className="small notice">Saving drafts and approvals need the Brand Library database update (supabase/brand.sql). You can still download the files.</p>` : null}
          <p className="small muted">A draft until an administrator approves it.${errors.length ? ' Fix the ' + errors.length + ' error' + (errors.length === 1 ? '' : 's') + ' in the checks before it can be approved.' : ''}</p>
          <div className=${'cs-pages cs-' + st.brief.format}>${urls.map((u, i) => html`<img key=${i} className="cs-page" src=${u} alt=${'Page ' + (i + 1) + ' of the generated material'} />`)}</div>
        </section></div>` : null}
      <${CreativeList} />
    </div>`;
  }

  function WordsSheet({close, copy, slots, sel, onSave}){
    const [c, setC] = useState(JSON.parse(JSON.stringify(copy)));
    const set = (k, v) => setC(x => Object.assign({}, x, {[k]: v}));
    const LBL = {headline: 'Headline', kicker: 'Small heading', intro: 'Introduction', storyTitle: 'Story title', storyBody: 'Story', statsTitle: 'Statistics heading', page2Title: 'Page 2 heading', cta: 'Call to action', introTitle: 'Statement heading'};
    return html`<div className="view" style=${{gap: '12px'}}><${SheetHead} title="Edit the words" close=${close} />
      <p className="small muted">Statistics and quotations can't be edited here: they always match their approved source. Numbers you type are checked against the sources.</p>
      ${slots.filter(k => k !== 'sections').map(k => html`<${Field} key=${k} label=${LBL[k] || k}>${['intro', 'storyBody'].includes(k) ? html`<textarea className="textarea" rows="4" id=${'cw-' + k} value=${c[k] || ''} onChange=${e => set(k, e.target.value)}></textarea>` : html`<input className="input" id=${'cw-' + k} value=${c[k] || ''} onChange=${e => set(k, e.target.value)} />`}<//>`)}
      ${slots.includes('sections') ? (c.sections || []).map((s, i) => html`<div key=${i} className="row"><${Field} label=${'Section ' + (i + 1) + ' title'}><input className="input" value=${s.title} onChange=${e => setC(x => { const y = JSON.parse(JSON.stringify(x)); y.sections[i].title = e.target.value; return y; })} /><//><${Field} label="Text"><textarea className="textarea" rows="2" value=${s.body} onChange=${e => setC(x => { const y = JSON.parse(JSON.stringify(x)); y.sections[i].body = e.target.value; return y; })}></textarea><//></div>`) : null}
      ${sel.quotes.map((q, i) => html`<${Field} key=${q.id} label=${'Highlighted words in Q' + (i + 1) + ' (comma separated, copied from the quote)'}><input className="input" value=${((c.highlights || {})['Q' + (i + 1)] || []).join(', ')} onChange=${e => setC(x => { const y = JSON.parse(JSON.stringify(x)); y.highlights = y.highlights || {}; y.highlights['Q' + (i + 1)] = e.target.value.split(',').map(s => s.trim()).filter(p => p && q.text.toLowerCase().includes(p.toLowerCase())); return y; })} /><//>`)}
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

  /* ---------- saved materials ---------- */
  function CreativeList(){
    const {nav} = useApp(); const lib = useLib();
    const list = (lib.creative || []).filter(x => x.status !== 'archived').slice(0, 30);
    if (!list.length) return null;
    return html`<section className="card mt-panel"><h2>Creative Studio materials</h2><div className="mt-docs">${list.map(x => html`<div className="mt-doc" key=${x.id}><span className="mt-doc-ic pdf"><${Icon} name="spark" size=${18} /></span><span className="mt-doc-main"><strong>${x.title}</strong><small className="muted">${kindById((x.brief || {}).kind).label} · ${dirName(currentGuide(lib).guide, x.direction)} · ${fmtDate(x.created_at)} by ${who(x.created_by)}</small></span><${Pill} tone=${(STATUS[x.status] || STATUS.draft)[1]}>${(STATUS[x.status] || STATUS.draft)[0]}<//><span className="row-btns"><button className="btn btn-quiet btn-sm" onClick=${() => nav('creative', {id: x.id})}>Open</button></span></div>`)}</div></section>`;
  }
  function CreativeMaterialView({id}){
    const app = useApp(); const {nav, isAdmin, showToast, openSheet, mat} = app; const lib = useLib();
    const x = (lib.creative || []).find(y => y.id === id);
    const [urls, setUrls] = useState([]);
    useEffect(() => { if (!x) return; let alive = true; Promise.all(((x.output || {}).files || []).filter(f => f.kind === 'png').map(f => mat.api.fileUrl('materials', f.path))).then(u => { if (alive) setUrls(u); }, () => {}); return () => { alive = false; }; }, [x && x.id, x && x.updated_at]);
    if (!x) return html`<div className="view"><button className="btn btn-quiet btn-sm mt-back" onClick=${() => nav('materials', {tab: 'studio'})}><${Icon} name="back" size=${16} /> Creative Studio</button>${app.brand && app.brand.state === 'ready' ? html`<p className="notice">That material was not found.</p>` : html`<div className="skeleton mt-skel"></div>`}</div>`;
    const me = String((window.__platform && window.__platform.email) || '').toLowerCase();
    const mine = x.created_by === me || isAdmin;
    const errors = (x.checks || []).filter(c => c.level === 'error');
    const files = (x.output || {}).files || [];
    const get = async f => { try { window.open(await mat.api.fileUrl('materials', f.path, f.name), '_blank', 'noopener'); } catch (e) { showToast(e.message); } };
    const setStatus = async (status, msg) => { try { await app.brand.api.update('creative_materials', x.id, {status, history: (x.history || []).concat([{at: new Date().toISOString(), by: me, action: status}])}); await app.brand.reload(); showToast(msg); } catch (e) { showToast(e.message); } };
    const approve = () => openSheet(close => html`<${ConfirmSheet} close=${close} title="Approve for external use?" body=${'Approving preserves "' + x.title + '" exactly as it is, with its files, sources and brand guide version. It can no longer be edited; regenerate it to make a changed copy.'} confirmLabel="Approve" onConfirm=${async () => { close(); await setStatus('approved', 'Approved for external use.'); }} />`);
    const del = () => openSheet(close => html`<${ConfirmSheet} close=${close} title="Delete this draft?" body="The draft is removed from the list. This can't be undone." confirmLabel="Delete draft" onConfirm=${async () => { close(); try { await app.brand.api.remove('creative_materials', x.id); await app.brand.reload(); nav('materials', {tab: 'studio'}); showToast('Draft deleted.'); } catch (e) { showToast(e.message); } }} />`);
    const S = STATUS[x.status] || STATUS.draft; const g = currentGuide(lib).guide;
    return html`<div className="view mt-material">
      <button className="btn btn-quiet btn-sm mt-back" onClick=${() => nav('materials', {tab: 'studio'})}><${Icon} name="back" size=${16} /> Creative Studio</button>
      <header className="mt-mhead"><div><p className="eyebrow mt-eyebrow">${kindById((x.brief || {}).kind).label} · ${dirName(g, x.direction)}</p><h1>${x.title}</h1>
        <p className="small muted">Brand guide version ${x.guide_version || 'built-in'} · created ${fmtDate(x.created_at)} by ${who(x.created_by)}${x.approved_at ? ' · approved ' + fmtDate(x.approved_at) + ' by ' + who(x.approved_by) : ''}</p></div><${Pill} tone=${S[1]} dot=${true}>${S[0]}<//></header>
      ${x.request ? html`<p className="small"><strong>Request:</strong> ${x.request}</p>` : null}
      <div className="mt-actions mt-mactions">
        ${files.filter(f => f.kind !== 'png' || f.page === 1).map(f => html`<button key=${f.path} className="btn btn-ghost btn-sm" onClick=${() => get(f)}><${Icon} name="download" size=${16} /> ${f.kind === 'pdf' ? 'PDF' : f.kind === 'pptx' ? 'PowerPoint' : 'PNG' + (files.filter(z => z.kind === 'png').length > 1 ? ' (page 1)' : '')}</button>`)}
        ${files.filter(f => f.kind === 'png' && f.page > 1).map(f => html`<button key=${f.path} className="btn btn-quiet btn-sm" onClick=${() => get(f)}>PNG ${f.page}</button>`)}
        <button className="btn btn-ghost btn-sm" id="cm-regenerate" onClick=${() => nav('materials', {tab: 'studio', from: x.id})}><${Icon} name="refresh" size=${16} /> Regenerate</button>
        ${x.status === 'draft' && mine ? html`<button className="btn btn-purple btn-sm" id="cm-submit" onClick=${() => setStatus('in_review', 'Sent for review.')}>Send for review</button>` : null}
        ${isAdmin && (x.status === 'draft' || x.status === 'in_review') ? html`<button className="btn btn-primary btn-sm" id="cm-approve" disabled=${errors.length > 0} title=${errors.length ? 'Resolve the errors in the checks first' : ''} onClick=${approve}><${Icon} name="check" size=${16} /> Approve</button>` : null}
        ${x.status === 'in_review' && mine ? html`<button className="btn btn-quiet btn-sm" onClick=${() => setStatus('draft', 'Returned to draft.')}>Return to draft</button>` : null}
        ${isAdmin && x.status === 'approved' ? html`<button className="btn btn-quiet btn-sm" onClick=${() => setStatus('archived', 'Archived.')}><${Icon} name="archive" size=${16} /> Archive</button>` : null}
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
  return {CreativeStudio, CreativeMaterialView, CreativeList};
}
