/* Brand Library (Settings › Brand Library): the brand guide, reference documents, assets, testimonials and project
 * facts. Staff can browse; administrators import the starter kit, add or replace references and assets, set usage
 * permissions, approve testimonials for reuse and publish new guide versions. */
import { currentGuide, importKit, analyzeDocument, DEFAULT_GUIDE } from './library.js';
import { contrast } from '../creative/qc.js';

const urlCache = new Map();
export function createBrandUI(ui){
  const {html, useState, useEffect, useMemo, useApp, Icon, Pill, Field, SheetHead, ConfirmSheet, PageTabs, fmtDate, asStr, trunc} = ui;
  const useBrand = () => useApp().brand;
  function useUrl(path){
    const brand = useBrand(); const [u, setU] = useState(urlCache.get(path) || '');
    useEffect(() => { let alive = true; if (!path || urlCache.has(path)) { setU(urlCache.get(path) || ''); return; } if (path.startsWith('/')) { setU(path); return; } brand.api.brandUrl(path).then(x => { urlCache.set(path, x); if (alive) setU(x); }, () => {}); return () => { alive = false; }; }, [path]);
    return u;
  }
  function BThumb({path, alt, className}){ const u = useUrl(path); return u ? html`<img className=${className || 'bl-thumb'} src=${u} alt=${alt || ''} loading="lazy" />` : html`<span className=${(className || 'bl-thumb') + ' bl-thumb-empty'} aria-hidden="true"><${Icon} name="image" size=${24} /></span>`; }
  const CONSENT = {documented: ['Consent documented', 'good'], not_needed: ['No consent needed', 'teal'], missing: ['Consent missing', 'bad'], unknown: ['Consent not recorded', 'warn']};
  const CATS = [['', 'All assets'], ['logos', 'Logos'], ['icons-values', 'Core value icons'], ['icons-disciplines', 'Creative discipline icons'], ['icons-programs', 'Artist program icons'], ['illustrations', 'Winged hearts and illustrations'], ['textures', 'Brushstrokes and textures'], ['shapes', 'Shapes'], ['labels', 'Discipline labels'], ['photos-murals', 'Murals and artwork'], ['photos-programs', 'Program photography'], ['photos-team', 'Team and events'], ['portraits', 'Portraits'], ['photos-other', 'Other photos']];
  const ROLES = {editorial: 'Editorial and Professional', story: 'Human-Centered Storytelling', promo: 'Colorful and Promotional', donor: 'Donor and Impact Reporting', foundation: 'Organization and brand identity', other: 'Other'};
  const MEDIA = {donor_summary: 'Donor impact summaries', impact_report: 'Impact reports', fundraising: 'Fundraising', flyer: 'Program flyers', overview: 'Organizational overviews', social_post: 'Social posts', carousel: 'Carousels', spotlight: 'Spotlights', testimonial: 'Testimonial graphics', portfolio: 'Project portfolios', proposal: 'Partnership proposals', presentation: 'Presentation decks'};

  function BrandLibraryView({params, embedded}){
    const {isAdmin, openSheet} = useApp();
    const brand = useBrand();
    const [tab, setTab] = useState((params || {}).tab || 'guide');
    if (brand.state === 'missing') return html`<div className="view">${embedded ? html`<header className="sd-pane-head"><div><h2>Brand Library</h2></div></header>` : html`<header className="page-head"><p className="eyebrow mt-eyebrow">Content Library</p><h1>Brand Library</h1></header>`}
      <div className="notice"><p><strong>The Brand Library isn't set up on the server yet.</strong></p><p className="small">${isAdmin ? 'Run supabase/brand.sql in the Supabase SQL Editor (see the README, "Brand Library"), reload, then import the starter brand kit here.' : 'Ask an administrator to finish the setup.'} The Material Builder already works with the built-in brand guide and graphics.</p></div>
      <${GuideView} cur=${currentGuide(null)} /></div>`;
    if (brand.state !== 'ready') return html`<div className="view"><div className="skeleton mt-skel"></div></div>`;
    const cur = currentGuide(brand);
    const empty = !(brand.assets || []).length && !(brand.documents || []).length;
    return html`<div className=${embedded ? "bl-view bl-embedded" : "view bl-view"}>
      <header className=${embedded ? 'sd-pane-head' : 'page-head row-between'}><div>${embedded ? html`<h2>Brand Library</h2>` : html`<p className="eyebrow mt-eyebrow">Content Library</p><h1>Brand Library</h1>`}<p className="muted">ABG's reference documents, design system and approved assets. The Material Builder uses the published guide (version ${cur.version || 'built-in'}).</p></div>
        ${isAdmin ? html`<div className="row-btns"><button className="btn btn-ghost" id="bl-import" onClick=${() => openSheet(close => html`<${ImportSheet} close=${close} />`)}><${Icon} name="upload" size=${18} /> Import brand kit</button></div>` : null}</header>
      ${empty ? html`<div className="notice"><p><strong>The library is empty.</strong> ${isAdmin ? 'Import the starter brand kit (abg-brand-kit.zip) to add the five reference sets, 117 assets, testimonials, project facts and the first brand guide.' : 'An administrator can import the starter brand kit.'}</p></div>` : null}
      <${PageTabs} label="Brand Library" value=${tab} onChange=${setTab} tabs=${[{id: 'guide', label: 'Brand guide'}, {id: 'references', label: 'References (' + (brand.documents || []).filter(d => d.status !== 'removed' && d.status !== 'archived').length + ')'}, {id: 'assets', label: 'Assets (' + (brand.assets || []).filter(a => a.status !== 'archived').length + ')'}, {id: 'testimonials', label: 'Testimonials'}, {id: 'projects', label: 'Projects'}, {id: 'versions', label: 'Versions'}]} />
      ${tab === 'guide' ? html`<${GuideView} cur=${cur} />` : tab === 'references' ? html`<${References} />` : tab === 'assets' ? html`<${Assets} />` : tab === 'testimonials' ? html`<${Testimonials} />` : tab === 'projects' ? html`<${Projects} />` : html`<${Versions} />`}
    </div>`;
  }

  /* ---------- guide ---------- */
  function Swatch({c}){ const on = c.on || (contrast('#000000', c.hex) >= contrast('#FFFFFF', c.hex) ? '#000000' : '#FFFFFF'); return html`<div className="bl-swatch"><span className="bl-chip" style=${{background: c.hex, color: on}}>Aa</span><span><strong>${c.name || c.id}</strong><small className="muted">${c.hex}${c.use || c.note ? ' · ' + (c.use || c.note) : ''}</small></span></div>`; }
  function GuideView({cur}){
    const {isAdmin, openSheet} = useApp(); const g = cur.guide;
    return html`<div className="bl-guide">
      <section className="card mt-panel"><div className="row-between"><h2>Design system ${cur.version ? html`<${Pill} tone="purple">Version ${cur.version}<//>` : html`<${Pill} tone="outline">Built-in<//>`}</h2>${isAdmin && cur.id ? html`<button className="btn btn-ghost btn-sm" id="bl-edit-guide" onClick=${() => openSheet(close => html`<${GuideEditor} close=${close} base=${g} baseVersion=${cur.version} />`)}><${Icon} name="edit" size=${16} /> Edit as a new version</button>` : null}</div>
        <p className="small muted">${g.summary}</p>
        <h3>Core palette</h3><div className="bl-swatches">${g.colors.core.map(c => html`<${Swatch} key=${c.id} c=${c} />`)}</div>
        <h3>Editorial palette (LAUSD deck)</h3><div className="bl-swatches">${g.colors.editorial.map(c => html`<${Swatch} key=${c.id} c=${c} />`)}</div>
        ${g.colors.campaign ? html`<h3>Campaign palette (Giving Tuesday)</h3><div className="bl-swatches">${g.colors.campaign.map(c => html`<${Swatch} key=${c.id} c=${c} />`)}</div>` : null}
        ${g.colors.textOnLight ? html`<h3>Colored text on white or cream</h3><div className="bl-swatches">${g.colors.textOnLight.map(c => html`<${Swatch} key=${c.id + c.hex} c=${Object.assign({name: c.id}, c)} />`)}</div>` : null}
        <ul className="small bl-rules">${g.colors.rules.map((r, i) => html`<li key=${i}>${r}</li>`)}</ul></section>
      <section className="card mt-panel"><h2>Typography</h2>
        <div className="bl-table">${g.type.faces.map(f => html`<div className="bl-row" key=${f.id}><strong style=${{fontFamily: "'" + f.family + "', sans-serif"}}>${f.family}</strong><span className="small">${f.role}</span><small className="muted">${f.replaces} · ${f.license}</small></div>`)}</div>
        <ul className="small bl-rules">${g.type.rules.map((r, i) => html`<li key=${i}>${r}</li>`)}</ul></section>
      <section className="card mt-panel"><h2>Creative directions</h2><div className="bl-dirs">${Object.entries(g.directions).map(([k, d]) => html`<div className="bl-dir" key=${k} style=${{borderTopColor: d.palette.accent}}><h3>${d.name}</h3><p className="small muted">Inspired by ${d.inspiredBy}. Best for ${d.bestFor.join(', ')}.</p><div className="bl-mini">${[d.palette.bg, d.palette.surface, d.palette.accent, d.palette.text].map((c, i) => html`<span key=${i} style=${{background: c}}></span>`)}</div><ul className="small">${d.traits.map((t, i) => html`<li key=${i}>${t}</li>`)}</ul></div>`)}</div></section>
      <section className="card mt-panel"><h2>Voice and storytelling</h2>
        <p className="small"><strong>Mission:</strong> ${g.voice.mission}</p>
        <p className="small"><strong>Recurring language:</strong> ${g.voice.taglines.map(t => '“' + t + '”').join('  ')}</p>
        <h3>Principles</h3><ul className="small">${g.voice.principles.map((p, i) => html`<li key=${i}>${p}</li>`)}</ul>
        <h3>Emphasize</h3><p className="chips">${g.voice.themes.map(t => html`<${Pill} key=${t} tone="teal">${t}<//>`)}</p>
        <h3>Avoid</h3><p className="chips">${g.voice.avoid.map(t => html`<${Pill} key=${t} tone="outline">${t}<//>`)}</p></section>
      <section className="card mt-panel"><h2>Contact details used in materials</h2><dl className="mt-dl small">
        <div><dt>Website</dt><dd>${g.contact.website}</dd></div><div><dt>Email</dt><dd>${g.contact.email}</dd></div><div><dt>Instagram</dt><dd>${g.contact.instagram}</dd></div><div><dt>Donate link (QR)</dt><dd>${g.contact.donateUrl}</dd></div><div><dt>Documentary (QR)</dt><dd>${g.contact.documentaryUrl}</dd></div></dl>
        ${g.contact.notes ? html`<p className="small notice">${g.contact.notes}</p>` : null}</section>
      <section className="card mt-panel"><h2>Which direction for which material</h2><div className="bl-table">${Object.entries(g.preferences).map(([k, v]) => html`<div className="bl-row" key=${k}><strong>${MEDIA[k] || k}</strong><span className="small">${(g.directions[v.direction] || {}).name}</span><small className="muted">${(v.references || []).join(', ')}</small></div>`)}</div></section>
      ${(g.facts || []).length ? html`<section className="card mt-panel"><h2>Figures that differ between documents</h2><p className="small muted">The Material Builder never combines, averages or picks between these. Use the Content Bank figure with a stated date.</p>
        ${g.facts.map((f, i) => html`<div className="bl-fact" key=${i}><strong>${f.topic}</strong><ul className="small">${f.values.map((v, j) => html`<li key=${j}><b>${v.value}</b> · ${v.source} · ${v.period}</li>`)}</ul><p className="small muted">${f.guidance}</p></div>`)}</section>` : null}
    </div>`;
  }
  function GuideEditor({close, base, baseVersion}){
    const {showToast} = useApp(); const brand = useBrand();
    const [g, setG] = useState(() => JSON.parse(JSON.stringify(base)));
    const [json, setJson] = useState(''); const [busy, setBusy] = useState(false); const [notes, setNotes] = useState('');
    const set = (path, v) => setG(x => { const y = JSON.parse(JSON.stringify(x)); let o = y; path.slice(0, -1).forEach(k => { o = o[k]; }); o[path[path.length - 1]] = v; return y; });
    const lines = v => v.split('\n').map(s => s.trim()).filter(Boolean);
    const save = async publish => {
      setBusy(true);
      try {
        let guide = g; if (json.trim()) { try { guide = JSON.parse(json); } catch (e) { throw {message: 'The advanced JSON is not valid.'}; } }
        const bad = [].concat(guide.colors.core, guide.colors.editorial).filter(c => !/^#[0-9A-F]{6}$/i.test(c.hex)); if (bad.length) throw {message: 'Colors must be 6-digit hex values like #15D8AA.'};
        const next = Math.max(0, ...(brand.guides || []).map(x => x.version_no)) + 1;
        await brand.api.insert('brand_guides', [{version_no: next, guide: Object.assign({}, guide, {version: next}), notes: asStr(notes) || null, status: publish ? 'published' : 'draft'}]);
        await brand.reload(); showToast(publish ? 'Version ' + next + ' published. New materials use it; existing ones keep their version.' : 'Saved as draft version ' + next + '.'); close();
      } catch (e) { showToast(e.message || "Couldn't save."); }
      setBusy(false);
    };
    return html`<div className="view" style=${{gap: '12px'}}><${SheetHead} title=${'New guide version (from version ' + baseVersion + ')'} close=${close} />
      <p className="small muted">Published versions never change. Materials already made keep the version they were made with.</p>
      <h3>Colors</h3>${['core', 'editorial'].map(grp => html`<div className="bl-coloredit" key=${grp}>${g.colors[grp].map((c, i) => html`<label key=${c.id} className="bl-cin"><span className="bl-chip" style=${{background: c.hex}}></span><span className="small">${c.name}</span><input className="input input-sm" value=${c.hex} onChange=${e => set(['colors', grp, i, 'hex'], e.target.value.trim())} /></label>`)}</div>`)}
      <h3>Contact</h3><div className="row">${[['website', 'Website'], ['email', 'Email'], ['instagram', 'Instagram']].map(([k, l]) => html`<${Field} key=${k} label=${l}><input className="input" value=${g.contact[k] || ''} onChange=${e => set(['contact', k], e.target.value)} /><//>`)}</div>
      <div className="row"><${Field} label="Donate link (QR codes)"><input id="ge-donate" className="input" value=${g.contact.donateUrl || ''} onChange=${e => set(['contact', 'donateUrl'], e.target.value.trim())} /><//><${Field} label="Website label"><input className="input" value=${g.contact.websiteLabel || ''} onChange=${e => set(['contact', 'websiteLabel'], e.target.value)} /><//></div>
      <${Field} label="Mission"><textarea className="textarea" rows="3" value=${g.voice.mission} onChange=${e => set(['voice', 'mission'], e.target.value)}></textarea><//>
      <${Field} label="Recurring language (one per line)"><textarea className="textarea" rows="3" value=${g.voice.taglines.join('\n')} onChange=${e => set(['voice', 'taglines'], lines(e.target.value))}></textarea><//>
      <${Field} label="Storytelling principles (one per line)"><textarea className="textarea" rows="5" value=${g.voice.principles.join('\n')} onChange=${e => set(['voice', 'principles'], lines(e.target.value))}></textarea><//>
      <${Field} label="Words and phrases to avoid (one per line)"><textarea className="textarea" rows="4" value=${g.voice.avoid.join('\n')} onChange=${e => set(['voice', 'avoid'], lines(e.target.value))}></textarea><//>
      <h3>Which direction for which material</h3><div className="bl-table">${Object.entries(g.preferences).map(([k, v]) => html`<div className="bl-row" key=${k}><strong>${MEDIA[k] || k}</strong><select className="select select-sm" value=${v.direction} onChange=${e => set(['preferences', k, 'direction'], e.target.value)}>${Object.entries(g.directions).map(([d, dd]) => html`<option key=${d} value=${d}>${dd.name}</option>`)}</select></div>`)}</div>
      <details><summary className="small">Advanced: edit the whole guide as JSON</summary><textarea className="textarea mono" rows="12" placeholder="Leave empty to use the form above" value=${json} onChange=${e => setJson(e.target.value)}></textarea><button className="btn btn-quiet btn-sm" onClick=${() => setJson(JSON.stringify(g, null, 2))}>Copy the form into JSON</button></details>
      <${Field} label="What changed (optional)"><input className="input" value=${notes} onChange=${e => setNotes(e.target.value)} /><//>
      <div className="row-btns end"><button className="btn btn-ghost" onClick=${close}>Cancel</button><button className="btn btn-ghost" disabled=${busy} onClick=${() => save(false)}>Save draft</button><button className="btn btn-primary" id="ge-publish" disabled=${busy} onClick=${() => save(true)}>Publish version</button></div></div>`;
  }
  function Versions(){
    const {isAdmin, showToast} = useApp(); const brand = useBrand();
    const list = (brand.guides || []).slice().sort((a, b) => b.version_no - a.version_no);
    const act = async (g, status) => { try { await brand.api.update('brand_guides', g.id, {status}); await brand.reload(); showToast(status === 'published' ? 'Published.' : 'Archived.'); } catch (e) { showToast(e.message); } };
    return html`<section className="card mt-panel"><h2>Guide versions</h2><p className="small muted">Every material records the guide version it was made with, so later brand changes never alter it.</p>
      ${!list.length ? html`<p className="small muted">No versions yet: the built-in guide is in use.</p>` : list.map(g => html`<div className="bl-row" key=${g.id}><strong>Version ${g.version_no}</strong><span className="small">${g.notes || ''}</span><span className="row-btns"><${Pill} tone=${g.status === 'published' ? 'good' : g.status === 'draft' ? 'warn' : 'outline'}>${g.status}<//>${g.published_at ? html`<small className="muted">${fmtDate(g.published_at)}</small>` : null}${isAdmin && g.status === 'draft' ? html`<button className="btn btn-ghost btn-sm" onClick=${() => act(g, 'published')}>Publish</button>` : null}${isAdmin && g.status === 'published' ? html`<button className="btn btn-quiet btn-sm" onClick=${() => act(g, 'archived')}>Archive</button>` : null}</span></div>`)}</section>`;
  }

  /* ---------- references ---------- */
  function References(){
    const {isAdmin, openSheet, showToast, nav} = useApp(); const brand = useBrand();
    const [showArchived, setShowArchived] = useState(false);
    const docs = (brand.documents || []).filter(d => d.status !== 'removed' && (showArchived || d.status !== 'archived'));
    const open = async d => { const f = (d.files || [])[0]; if (!f) return; try { window.open(await brand.api.brandUrl(f.path, f.name), '_blank', 'noopener'); } catch (e) { showToast(e.message); } };
    return html`<div className="bl-refs">
      <p className="notice small" id="bl-refs-moved">References now live in <strong>Content Library › Brand & Resources › Reference Documents</strong>, where the AI analyzes each one and the Studio uses the most relevant for every new material. <button className="link-btn" onClick=${() => nav('materials', {tab: 'references'})}>Open Creative References</button></p>
      <div className="row-between"><label className="check small"><input type="checkbox" checked=${showArchived} onChange=${e => setShowArchived(e.target.checked)} /> Show archived</label>${isAdmin ? html`<button className="btn btn-primary btn-sm" id="bl-add-ref" onClick=${() => brand.refsReady ? nav('materials', {tab: 'references'}) : openSheet(close => html`<${RefSheet} close=${close} />`)}><${Icon} name="plus" size=${16} /> Add reference</button>` : null}</div>
      ${!docs.length ? html`<p className="small muted">No reference documents yet.</p>` : null}
      <div className="bl-refgrid">${docs.map(d => html`<article className=${'card bl-ref' + (d.status === 'archived' ? ' off' : '')} key=${d.id}>
        <${BThumb} path=${(d.previews || [])[0]} alt=${'First page of ' + d.title} className="bl-refimg" />
        <div className="bl-refbody"><h3>${d.title}</h3><p className="small muted">${ROLES[d.role] || d.role}${d.year ? ' · ' + d.year : ''}${d.pages ? ' · ' + d.pages + (d.pages === 1 ? ' page' : ' pages') : ''}</p>
          ${d.purpose ? html`<p className="small">${d.purpose}</p>` : null}
          ${((d.analysis || {}).strengths || []).length ? html`<details className="small"><summary>What to learn from it</summary><ul>${d.analysis.strengths.map((s, i) => html`<li key=${i}>${s}</li>`)}</ul></details>` : null}
          ${((d.analysis || {}).cautions || []).length ? html`<details className="small"><summary>Cautions</summary><ul>${d.analysis.cautions.map((s, i) => html`<li key=${i}>${s}</li>`)}</ul></details>` : null}
          ${((d.analysis || {}).colors || []).length ? html`<div className="bl-mini">${d.analysis.colors.slice(0, 8).map((c, i) => html`<span key=${i} title=${c.hex} style=${{background: c.hex}}></span>`)}</div>` : null}
          ${(d.preferred_for || []).length ? html`<p className="chips">${d.preferred_for.map(k => html`<${Pill} key=${k} tone="purple">Leads ${MEDIA[k] || k}<//>`)}</p>` : null}
          <div className="row-btns"><button className="btn btn-ghost btn-sm" onClick=${() => open(d)} disabled=${!(d.files || []).length}><${Icon} name="download" size=${14} /> Original</button>
            ${isAdmin && d.status !== 'archived' ? html`<button className="btn btn-quiet btn-sm" onClick=${() => openSheet(close => html`<${RefSheet} close=${close} replace=${d} />`)}>Update reference</button><button className="btn btn-quiet btn-sm" onClick=${() => openSheet(close => html`<${PreferSheet} close=${close} doc=${d} />`)}>Preferred for…</button><button className="btn btn-quiet btn-sm" onClick=${async () => { await brand.api.update('brand_documents', d.id, {status: 'archived', updated_at: new Date().toISOString()}); await brand.reload(); showToast('Archived. It stays in the library.'); }}>Archive</button>` : null}</div></div></article>`)}</div></div>`;
  }
  function PreferSheet({close, doc}){
    const {showToast} = useApp(); const brand = useBrand(); const [sel, setSel] = useState(doc.preferred_for || []);
    const save = async () => { try { await brand.api.update('brand_documents', doc.id, {preferred_for: sel, updated_at: new Date().toISOString()}); await brand.reload(); showToast('Saved.'); close(); } catch (e) { showToast(e.message); } };
    return html`<div className="view" style=${{gap: '12px'}}><${SheetHead} title=${'Preferred reference: ' + doc.title} close=${close} /><p className="small muted">The Material Builder gives this document's strengths to Claude when it writes these materials.</p>
      <div className="chips">${Object.entries(MEDIA).map(([k, l]) => html`<button type="button" key=${k} className=${'chip' + (sel.includes(k) ? ' on' : '')} onClick=${() => setSel(sel.includes(k) ? sel.filter(x => x !== k) : sel.concat([k]))}>${l}</button>`)}</div>
      <div className="row-btns end"><button className="btn btn-ghost" onClick=${close}>Cancel</button><button className="btn btn-primary" onClick=${save}>Save</button></div></div>`;
  }
  function RefSheet({close, replace}){
    const {showToast, caps} = useApp(); const brand = useBrand();
    const [file, setFile] = useState(null); const [an, setAn] = useState(null); const [busy, setBusy] = useState('');
    const [f, setF] = useState({title: replace ? replace.title : '', role: replace ? replace.role : 'other', year: '', purpose: replace ? replace.purpose || '' : ''});
    const set = (k, v) => setF(x => Object.assign({}, x, {[k]: v}));
    const analyze = async fl => { setFile(fl); setAn(null); if (!fl) return; setBusy('Reading the document…'); try { const r = await analyzeDocument(fl, {sample: caps.sample, title: f.title || fl.name}); setAn(r); if (r.ai) setF(x => Object.assign({}, x, {role: ROLES[r.ai.role] ? r.ai.role : x.role, purpose: x.purpose || r.ai.purpose})); if (!f.title) set('title', fl.name.replace(/\.[a-z]+$/i, '')); } catch (e) { showToast("Couldn't read that file: " + (e.message || 'unknown error')); } setBusy(''); };
    const save = async () => {
      setBusy('Saving…');
      try {
        const id = crypto.randomUUID(); const key = (replace ? replace.key + '-' : '') + id.slice(0, 8);
        const bytes = new Uint8Array(await file.arrayBuffer());
        const ext = (file.name.split('.').pop() || 'pdf').toLowerCase();
        const path = 'documents/' + key + '/' + file.name.replace(/[^\w.\- ]+/g, '').replace(/\s+/g, '-');
        await brand.api.upload(path, bytes, file.type || (ext === 'pdf' ? 'application/pdf' : 'image/' + ext));
        const previews = [];
        for (let i = 0; i < (an.previews || []).length; i++) { const p = 'documents/' + key + '/previews/page-' + String(i + 1).padStart(2, '0') + '.jpg'; await brand.api.upload(p, new Uint8Array(await an.previews[i].arrayBuffer()), 'image/jpeg'); previews.push(p); }
        await brand.api.insert('brand_documents', [{id, key, title: asStr(f.title) || file.name, role: f.role, year: asStr(f.year) || null, purpose: asStr(f.purpose) || null, files: [{path, name: file.name, mime: file.type, size: bytes.length}], previews, pages: an.pages,
          analysis: {strengths: (an.ai || {}).strengths || [], cautions: (an.ai || {}).cautions || [], phrases: (an.ai || {}).phrases || [], colors: an.colors, fonts: an.fonts, facts: an.facts}, preferred_for: replace ? replace.preferred_for || [] : [], replaces: replace ? replace.id : null}]);
        if (replace) await brand.api.update('brand_documents', replace.id, {status: 'archived', updated_at: new Date().toISOString()});
        await brand.reload(); showToast(replace ? 'Reference updated. The earlier version is archived, not deleted.' : 'Reference added.'); close();
      } catch (e) { showToast(e.message || "Couldn't save."); }
      setBusy('');
    };
    const guide = currentGuide(brand).guide;
    const known = new Set([].concat(guide.colors.core, guide.colors.editorial, guide.colors.support).map(c => c.hex.toUpperCase()));
    return html`<div className="view" style=${{gap: '12px'}}><${SheetHead} title=${replace ? 'Update reference: ' + replace.title : 'Add a reference document'} close=${close} />
      <label className="mt-drop"><input type="file" id="bl-ref-file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange=${e => analyze(e.target.files && e.target.files[0])} /><${Icon} name="upload" size=${24} /><span><strong>${file ? file.name : 'Choose a PDF or image'}</strong><small className="muted">It's read in your browser: page images, text, fonts, colors and figures. Claude summarizes what it does well.</small></span></label>
      ${busy ? html`<p className="small muted" role="status">${busy}</p>` : null}
      <${Field} label="Title"><input className="input" id="bl-ref-title" value=${f.title} onChange=${e => set('title', e.target.value)} /><//>
      <div className="row"><${Field} label="Creative role"><select className="select" value=${f.role} onChange=${e => set('role', e.target.value)}>${Object.entries(ROLES).map(([k, l]) => html`<option key=${k} value=${k}>${l}</option>`)}</select><//><${Field} label="Year or period"><input className="input" value=${f.year} onChange=${e => set('year', e.target.value)} /><//></div>
      <${Field} label="What it is for"><input className="input" value=${f.purpose} onChange=${e => set('purpose', e.target.value)} /><//>
      ${an ? html`<section className="bl-an small"><p><strong>${an.pages} ${an.pages === 1 ? 'page' : 'pages'}</strong>${an.fonts.length ? ' · fonts: ' + an.fonts.slice(0, 8).join(', ') : ''}</p>
        <div className="bl-mini">${an.colors.map((c, i) => html`<span key=${i} title=${c.hex + (known.has(c.hex) ? ' (in the palette)' : '')} style=${{background: c.hex}}></span>`)}</div>
        ${an.ai ? html`<p><strong>Strengths:</strong> ${an.ai.strengths.join('; ')}</p>${an.ai.cautions.length ? html`<p><strong>Cautions:</strong> ${an.ai.cautions.join('; ')}</p>` : null}` : html`<p className="muted">${an.aiError ? 'Claude could not summarize it right now; the rest was read.' : ''}</p>`}
        ${an.facts.length ? html`<details><summary>Figures found (${an.facts.length}): check them against the Content Bank</summary><ul>${an.facts.map((x, i) => html`<li key=${i}>${x.context}</li>`)}</ul></details>` : null}
        <p className="muted">To use a color or phrase from it in new materials, add it to the brand guide as a new version (Brand guide › Edit as a new version). Individual graphics from a PDF can be added under Assets.</p></section>` : null}
      <div className="row-btns end"><button className="btn btn-ghost" onClick=${close}>Cancel</button><button className="btn btn-primary" id="bl-ref-save" disabled=${!file || !an || !!busy} onClick=${save}>${replace ? 'Save as the new version' : 'Add reference'}</button></div></div>`;
  }

  /* ---------- assets ---------- */
  function Assets(){
    const {isAdmin, openSheet} = useApp(); const brand = useBrand();
    const [cat, setCat] = useState(''); const [q, setQ] = useState(''); const [perm, setPerm] = useState('');
    const docTitle = id => ((brand.documents || []).find(d => d.id === id) || {}).title || '';
    const list = (brand.assets || []).filter(a => a.status !== 'archived' && (!cat || a.category === cat) && (!q || (a.title + ' ' + (a.tags || []).join(' ') + ' ' + (a.program || '')).toLowerCase().includes(q.toLowerCase()))
      && (!perm || (perm === 'usable' ? (!a.identifiable || a.consent === 'documented') && (a.permitted_uses || []).length : perm === 'blocked' ? (a.identifiable && a.consent !== 'documented') || !(a.permitted_uses || []).length : !!a.flag)));
    return html`<div className="bl-assets">
      <div className="bl-filters"><select className="select" aria-label="Category" value=${cat} onChange=${e => setCat(e.target.value)}>${CATS.map(([k, l]) => html`<option key=${k} value=${k}>${l}</option>`)}</select>
        <select className="select" aria-label="Permission" value=${perm} onChange=${e => setPerm(e.target.value)}><option value="">Any permission</option><option value="usable">Usable in materials</option><option value="blocked">Blocked (consent or uses missing)</option><option value="flag">Flagged for attention</option></select>
        <input className="input" placeholder="Search titles, tags, programs" value=${q} onChange=${e => setQ(e.target.value)} />
        ${isAdmin ? html`<button className="btn btn-primary btn-sm" id="bl-add-asset" onClick=${() => openSheet(close => html`<${AssetSheet} close=${close} />`)}><${Icon} name="plus" size=${16} /> Add asset</button>` : null}</div>
      <p className="small muted">${list.length} shown. Identifiable people need documented consent (a guardian's for minors) before any external use; the Material Builder won't place them until then.</p>
      <div className="bl-grid">${list.map(a => { const c = CONSENT[a.consent] || CONSENT.unknown; return html`<article className="bl-asset" key=${a.id}>
        <button className="bl-assetimg" onClick=${() => openSheet(close => html`<${AssetSheet} close=${close} asset=${a} />`)} aria-label=${'Details: ' + a.title}><${BThumb} path=${a.path} alt=${a.title} className="bl-aimg" /></button>
        <div className="small"><strong className="clamp">${a.title}</strong><small className="muted">${docTitle(a.document_id)}${a.page ? ' p. ' + a.page : ''}</small>
          <span className="chips">${a.identifiable ? html`<${Pill} tone=${c[1]}>${c[0]}<//>` : null}${!(a.permitted_uses || []).length ? html`<${Pill} tone="warn">No uses set<//>` : null}${a.status === 'needs_replacement' ? html`<${Pill} tone="bad">Needs replacement<//>` : null}${a.flag ? html`<${Pill} tone="outline" title=${a.flag}>Note<//>` : null}</span></div></article>`; })}</div></div>`;
  }
  function AssetSheet({close, asset}){
    const {isAdmin, showToast} = useApp(); const brand = useBrand(); const a = asset || {};
    const [f, setF] = useState({title: a.title || '', category: a.category || 'photos-programs', tags: (a.tags || []).join(', '), program: a.program || '', people: a.people || '', identifiable: !!a.identifiable, minors: !!a.minors, consent: a.consent || 'unknown', permitted_uses: a.permitted_uses || [], status: a.status || 'active', flag: a.flag || ''});
    const [file, setFile] = useState(null); const [busy, setBusy] = useState(false);
    const set = (k, v) => setF(x => Object.assign({}, x, {[k]: v}));
    const u = useUrl(a.path);
    const save = async () => {
      setBusy(true);
      try {
        const now = new Date().toISOString();
        const fields = {title: asStr(f.title), category: f.category, tags: f.tags.split(',').map(s => s.trim()).filter(Boolean), program: asStr(f.program) || null, people: asStr(f.people) || null, identifiable: f.identifiable, minors: f.identifiable && f.minors, consent: f.identifiable ? f.consent : 'not_needed', permitted_uses: f.permitted_uses, status: f.status, flag: asStr(f.flag) || null, updated_at: now};
        if (file) {
          /* a new file is a new asset; the old one is kept and points to its replacement */
          const bytes = new Uint8Array(await file.arrayBuffer()); const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace('jpeg', 'jpg');
          if (!/^(png|jpg|webp|svg)$/.test(ext)) throw {message: 'Use PNG, JPEG, WebP or SVG.'};
          const dims = ext === 'svg' ? {w: null, h: null} : await (async () => { const b = await createImageBitmap(file); return {w: b.width, h: b.height}; })();
          const id = crypto.randomUUID(); const key = a.key || asStr(f.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50) || id.slice(0, 8);
          const path = 'assets/' + f.category + '/' + key + '-' + id.slice(0, 8) + '.' + ext;
          await brand.api.upload(path, bytes, ext === 'svg' ? 'image/svg+xml' : 'image/' + (ext === 'jpg' ? 'jpeg' : ext));
          const sha = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).map(b => b.toString(16).padStart(2, '0')).join('');
          await brand.api.insert('brand_assets', [Object.assign({id, key, path, mime: file.type, width: dims.w, height: dims.h, transparent: ext === 'png' || ext === 'svg' || ext === 'webp', sha256: sha, document_id: a.document_id || null, page: a.page || null}, fields, {status: 'active'})]);
          if (a.id) await brand.api.update('brand_assets', a.id, {status: 'archived', replaced_by: id, updated_at: now});
        } else await brand.api.update('brand_assets', a.id, fields);
        await brand.reload(); showToast(file && a.id ? 'Replaced. The earlier file is archived, and materials made with it keep it.' : 'Saved.'); close();
      } catch (e) { showToast(e.message || "Couldn't save."); }
      setBusy(false);
    };
    const ro = !isAdmin;
    return html`<div className="view" style=${{gap: '12px'}}><${SheetHead} title=${a.id ? 'Asset' : 'Add an asset'} close=${close} />
      ${u ? html`<img className="bl-big" src=${u} alt=${a.title} />` : null}
      ${a.flag ? html`<p className="notice small">${a.flag}</p>` : null}
      ${a.width ? html`<p className="small muted">${a.width} × ${a.height} px${a.transparent ? ', transparent background' : ''}${a.page ? ' · from page ' + a.page : ''}</p>` : null}
      ${isAdmin ? html`<label className="mt-drop"><input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange=${e => setFile(e.target.files && e.target.files[0])} /><${Icon} name="upload" size=${20} /><span><strong>${file ? file.name : a.id ? 'Replace with original artwork' : 'Choose an image'}</strong><small className="muted">PNG with transparency, SVG, JPEG or WebP</small></span></label>` : null}
      <${Field} label="Title"><input className="input" disabled=${ro} value=${f.title} onChange=${e => set('title', e.target.value)} /><//>
      <div className="row"><${Field} label="Category"><select className="select" disabled=${ro} value=${f.category} onChange=${e => set('category', e.target.value)}>${CATS.slice(1).map(([k, l]) => html`<option key=${k} value=${k}>${l}</option>`)}</select><//><${Field} label="Program"><input className="input" disabled=${ro} value=${f.program} onChange=${e => set('program', e.target.value)} /><//></div>
      <${Field} label="Tags (comma separated)"><input className="input" disabled=${ro} value=${f.tags} onChange=${e => set('tags', e.target.value)} /><//>
      <div className="field"><span className="field-label">Can people in it be identified?</span><div className="chips"><button type="button" disabled=${ro} className=${'chip' + (f.identifiable ? ' on' : '')} onClick=${() => set('identifiable', true)}>Yes</button><button type="button" disabled=${ro} className=${'chip' + (!f.identifiable ? ' on' : '')} onClick=${() => set('identifiable', false)}>No</button></div></div>
      ${f.identifiable ? html`<div className="row"><${Field} label="Who (if known)"><input className="input" disabled=${ro} value=${f.people} onChange=${e => set('people', e.target.value)} /><//><${Field} label="Consent"><select id="as-consent" className="select" disabled=${ro} value=${f.consent} onChange=${e => set('consent', e.target.value)}><option value="unknown">Not recorded</option><option value="documented">Documented${f.minors ? ' (guardian release on file)' : ' (release on file)'}</option><option value="missing">Missing</option></select><//></div><label className="check small"><input type="checkbox" disabled=${ro} checked=${f.minors} onChange=${e => set('minors', e.target.checked)} /> Shows a minor</label>` : null}
      <div className="field"><span className="field-label">Permitted uses</span>${[['print', 'Printed and PDF materials'], ['presentation', 'Presentations'], ['online', 'Online and social media']].map(([k, l]) => html`<label key=${k} className="check small"><input type="checkbox" disabled=${ro} checked=${f.permitted_uses.includes(k)} onChange=${e => set('permitted_uses', e.target.checked ? f.permitted_uses.concat([k]) : f.permitted_uses.filter(x => x !== k))} /> ${l}</label>`)}</div>
      <div className="row"><${Field} label="Status"><select className="select" disabled=${ro} value=${f.status} onChange=${e => set('status', e.target.value)}><option value="active">Active</option><option value="needs_replacement">Needs replacement</option><option value="archived">Archived</option></select><//><${Field} label="Note"><input className="input" disabled=${ro} value=${f.flag} onChange=${e => set('flag', e.target.value)} /><//></div>
      ${isAdmin ? html`<div className="row-btns end"><button className="btn btn-ghost" onClick=${close}>Cancel</button><button className="btn btn-primary" id="as-save" disabled=${busy || !asStr(f.title) || (!a.id && !file)} onClick=${save}>${busy ? 'Saving…' : 'Save'}</button></div>` : null}</div>`;
  }

  /* ---------- testimonials and projects ---------- */
  function Testimonials(){
    const {isAdmin, showToast} = useApp(); const brand = useBrand();
    const docTitle = id => ((brand.documents || []).find(d => d.id === id) || {}).title || '';
    const toggle = async t => { try { await brand.api.update('brand_testimonials', t.id, {approved_for_reuse: !t.approved_for_reuse, updated_at: new Date().toISOString()}); await brand.reload(); showToast(!t.approved_for_reuse ? 'Approved for reuse in new materials.' : 'No longer used in new materials.'); } catch (e) { showToast(e.message); } };
    return html`<section className="card mt-panel"><h2>Testimonials from the references</h2>
      <p className="small muted">Published quotes, kept word for word with their highlighted phrases. They are used in new materials only after an administrator confirms the person agreed to reuse${''} (and a guardian, for anyone under 18). Quotes approved in Impact Journal stories are used automatically.</p>
      <div className="bl-tlist">${(brand.testimonials || []).map(t => html`<div className="bl-t" key=${t.id}><blockquote className="small">“${t.quote}”</blockquote><p className="small"><strong>${t.speaker}</strong>${t.descriptor ? ', ' + t.descriptor : ''} <span className="muted">· ${docTitle(t.document_id)}${t.page ? ' p. ' + t.page : ''}</span></p>
        <span className="chips">${(t.highlights || []).map(hw => html`<${Pill} key=${hw} tone="teal">${hw}<//>`)}${t.minor ? html`<${Pill} tone="warn">Minor: guardian consent needed<//>` : null}</span>
        ${isAdmin ? html`<label className="check small"><input type="checkbox" className="bl-reuse" checked=${t.approved_for_reuse} onChange=${() => toggle(t)} /> Approved for reuse${t.minor ? ' (guardian consent on file)' : ' (consent on file)'}</label>` : html`<p className="small">${t.approved_for_reuse ? 'Approved for reuse' : 'Not yet approved for reuse'}</p>`}</div>`)}</div></section>`;
  }
  function Projects(){
    const {isAdmin, showToast, openSheet} = useApp(); const brand = useBrand();
    const asset = id => (brand.assets || []).find(a => a.id === id);
    return html`<section className="card mt-panel"><h2>Project facts</h2><p className="small muted">Murals and gardens from the references, used for portfolio pages and proposals. Mark each one confirmed once the facts are checked. Budgets appear only in proposals and portfolios for schools and corporate partners, never online.</p>
      <div className="bl-plist">${(brand.projects || []).map(p => html`<div className="bl-p" key=${p.id}><${BThumb} path=${(asset(p.photo_asset_id) || {}).path} alt=${p.name} className="bl-pimg" /><div className="small"><strong>${p.name}</strong> <span className="muted">${p.year || ''}</span><p>${[p.artist, p.size, p.location].filter(Boolean).join(' · ')}</p>${p.flag ? html`<p className="mt-block">${p.flag}</p>` : null}
        <span className="chips">${p.verified ? html`<${Pill} tone="good">Confirmed<//>` : html`<${Pill} tone="warn">Not yet confirmed<//>`}</span>${isAdmin ? html` <button className="btn btn-quiet btn-sm" onClick=${() => openSheet(close => html`<${ProjectSheet} close=${close} p=${p} />`)}>Edit</button>` : null}</div></div>`)}</div></section>`;
  }
  function ProjectSheet({close, p}){
    const {showToast} = useApp(); const brand = useBrand();
    const [f, setF] = useState(Object.assign({}, p)); const set = (k, v) => setF(x => Object.assign({}, x, {[k]: v}));
    const save = async () => { try { const {id, created_at, photoAsset, ...rest} = f; await brand.api.update('brand_projects', p.id, Object.assign(rest, {updated_at: new Date().toISOString()})); await brand.reload(); showToast('Saved.'); close(); } catch (e) { showToast(e.message); } };
    return html`<div className="view" style=${{gap: '12px'}}><${SheetHead} title=${p.name} close=${close} />
      ${[['name', 'Name'], ['year', 'Year'], ['artist', 'ABG artist'], ['size', 'Size'], ['materials', 'Materials'], ['location', 'Location'], ['partner', 'Partner'], ['program', 'Program'], ['budget', 'Budget (partner-facing only)']].map(([k, l]) => html`<${Field} key=${k} label=${l}><input className="input" value=${f[k] || ''} onChange=${e => set(k, e.target.value)} /><//>`)}
      <${Field} label="Description"><textarea className="textarea" rows="3" value=${f.description || ''} onChange=${e => set('description', e.target.value)}></textarea><//>
      <label className="check small"><input type="checkbox" id="pj-verified" checked=${!!f.verified} onChange=${e => set('verified', e.target.checked)} /> The facts are confirmed and current</label>
      <div className="row-btns end"><button className="btn btn-ghost" onClick=${close}>Cancel</button><button className="btn btn-primary" onClick=${save}>Save</button></div></div>`;
  }
  function ImportSheet({close}){
    const {showToast} = useApp(); const brand = useBrand(); const [busy, setBusy] = useState(''); const [res, setRes] = useState(null);
    const run = async file => { if (!file) return; setBusy('Starting…'); try { const r = await importKit(file, brand.api, brand, setBusy); setRes(r); await brand.reload(); showToast('Brand kit imported.'); } catch (e) { showToast(e.message || 'The import stopped.'); } setBusy(''); };
    return html`<div className="view" style=${{gap: '12px'}}><${SheetHead} title="Import a brand kit" close=${close} />
      <p className="small">The starter kit (abg-brand-kit.zip) holds the five reference sets from Kyle, page images, 117 extracted assets with their source pages and permissions, published testimonials, LAUSD project facts and brand guide version 1. Everything goes into private storage. Running it again skips what's already here.</p>
      <label className="mt-drop"><input type="file" id="bl-kit-file" accept=".zip,application/zip" disabled=${!!busy} onChange=${e => run(e.target.files && e.target.files[0])} /><${Icon} name="upload" size=${24} /><span><strong>Choose the kit file</strong><small className="muted">About 100 MB; keep this window open while it uploads.</small></span></label>
      ${busy ? html`<p className="small" role="status"><span className="mt-spin" aria-hidden="true"></span> ${busy}</p>` : null}
      ${res ? html`<p className="mt-ok small"><${Icon} name="check" size=${16} /> Added ${res.documents} documents, ${res.assets} assets, ${res.testimonials} testimonials, ${res.projects} projects${res.guide ? ' and guide version 1' : ''}. ${res.skipped ? res.skipped + ' were already in the library.' : ''}</p>` : null}
      <div className="row-btns end"><button className="btn btn-primary" onClick=${close}>Done</button></div></div>`;
  }
  return {BrandLibraryView, BThumb, useUrl, GuideView, Assets};
}
