/* Creative References tab (Content Library › Brand & Resources › Reference Documents) and its pieces used by the Material Builder:
 * the optional reference picker and the "References used" panel. Logic lives in references.js. */
import { REF_CATS, refCat, REF_USES, REF_KINDS, ACCEPT, MAX_BYTES, refOf, activeRefs, processReference, fileKind } from './references.js';
import { CATEGORIES } from './categories.js';
import { currentGuide } from '../brand/library.js';

export function createReferencesUI(ui){
  const {html, useState, useEffect, useMemo, useRef, useApp, Icon, Pill, Field, SheetHead, ConfirmSheet, fmtDate, asStr, trunc} = ui;
  const urlCache = new Map();
  function useBrandUrl(path){
    const {brand} = useApp(); const [u, setU] = useState(urlCache.get(path) || '');
    useEffect(() => { let alive = true; if (!path) { setU(''); return; } if (urlCache.has(path)) { setU(urlCache.get(path)); return; } brand.api.brandUrl(path).then(x => { urlCache.set(path, x); if (alive) setU(x); }).catch(() => {}); return () => { alive = false; }; }, [path]);
    return u;
  }
  const FILE_ICON = {pdf: 'doc', pptx: 'present', docx: 'file', image: 'image'};
  const typeOf = d => { const f = (d.files || [])[0]; return (d.analysis || {}).file_type || (f ? fileKind({name: f.name || f.path}) : '') || 'pdf'; };
  function Thumb({doc, big}){
    const u = useBrandUrl((doc.previews || [])[0]); const [bad, setBad] = useState(false);
    const c = refCat((doc.categories || [])[0]);
    return u && !bad ? html`<img className=${'cr-thumb' + (big ? ' big' : '')} src=${u} alt="" loading="lazy" onError=${() => setBad(true)} />` : html`<span className=${'cr-thumb cr-thumb-ic tone-' + c.tone + (big ? ' big' : '')}><${Icon} name=${FILE_ICON[typeOf(doc)] || 'file'} size=${big ? 30 : 22} /></span>`;
  }
  function PageImg({path, n}){ const u = useBrandUrl(path); return u ? html`<a className="cr-page" href=${u} target="_blank" rel="noopener"><img src=${u} alt=${'Page ' + n} loading="lazy" /><small>${n}</small></a>` : html`<span className="cr-page cr-page-empty"></span>`; }
  const STATUS = {processing: ['Processing…', 'purple', 'spark'], ready: ['Ready', 'good', 'check'], partial: ['Partly analyzed', 'warn', 'eye'], failed: ['Needs attention', 'bad', 'flag']};
  function Status({doc}){
    if (doc.status === 'archived') return html`<span className="cr-status st-arch"><${Icon} name="archive" size=${15} /> Archived</span>`;
    const s = STATUS[doc.processing] || STATUS.ready;
    return html`<span className=${'cr-status st-' + doc.processing} title=${doc.processing_note || ''}><${Icon} name=${s[2]} size=${15} /> ${s[0]}</span>`;
  }
  const catLine = d => (d.categories || []).map(c => refCat(c).short).join(' · ');

  /* uploads and reprocessing, with the app's storage, AI and current brand guide */
  function useProcessor(){
    const app = useApp(); const {brand, caps, metrics} = app;
    return async (args) => {
      /* read the library fresh, so files processed earlier in the same batch count for duplicates and conflicts */
      let lib = brand; try { lib = Object.assign({}, brand, await brand.api.load()); } catch (e) {}
      const r = await processReference(Object.assign({api: brand.api, sample: caps && caps.sample, guide: currentGuide(lib).guide, metrics: metrics || [], docs: lib.documents || [], assets: lib.assets || []}, args));
      await brand.reload(); return r;
    };
  }
  async function storedFile(api, d){
    const f = (d.files || [])[0]; if (!f) throw {message: 'The original file isn’t stored for this reference.'};
    const bytes = await api.brandFile(f.path); return new File([bytes], f.name || f.path.split('/').pop(), {type: f.mime || ''});
  }

  /* ---------- the tab ---------- */
  function CreativeReferences(){
    const {brand, isAdmin, readOnly, openSheet, showToast} = useApp();
    const process = useProcessor();
    const [q, setQ] = useState(''); const [cat, setCat] = useState(''); const [use, setUse] = useState(''); const [shelf, setShelf] = useState('active');
    const [queue, setQueue] = useState([]); const [drag, setDrag] = useState(false); const [inside, setInside] = useState(null);
    const fileRef = useRef(null);
    const canEdit = isAdmin && !readOnly && brand.refsReady;
    const docs = useMemo(() => (brand.documents || []).map(refOf).filter(d => d.status !== 'removed').sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))), [brand.documents]);
    /* words inside documents: full-text search over their notes */
    useEffect(() => {
      const t = asStr(q); if (t.length < 3 || !brand.refsReady || !brand.api.searchRefs) { setInside(null); return; }
      let alive = true; const h = setTimeout(async () => { try { const rows = await brand.api.searchRefs(t, null, null, 80); if (alive) setInside(new Set(rows.map(r => r.document_id))); } catch (e) { if (alive) setInside(null); } }, 300);
      return () => { alive = false; clearTimeout(h); };
    }, [q, brand.refsReady]);
    const ql = asStr(q).toLowerCase();
    const list = docs.filter(d => (shelf === 'archived' ? d.status === 'archived' : d.status === 'active') && (!cat || d.categories.includes(cat)) && (!use || d.uses.includes(use))
      && (!ql || [d.title, d.summary, (d.keywords || []).join(' '), d.audience, d.period_label, REF_KINDS[d.kind]].join(' ').toLowerCase().includes(ql) || (inside && inside.has(d.id))));
    const counts = Object.fromEntries(REF_CATS.map(c => [c.id, docs.filter(d => d.status === 'active' && d.categories.includes(c.id)).length]));
    async function addFiles(fileList){
      const files = [...fileList]; if (!files.length) return;
      const items = files.map(f => ({key: f.name + '-' + f.size + '-' + Math.random(), name: f.name, step: 'Waiting…', error: '', done: false}));
      setQueue(x => x.concat(items));
      for (let i = 0; i < files.length; i++) {
        const f = files[i], k = items[i].key; const set = p => setQueue(x => x.map(it => it.key === k ? Object.assign({}, it, p) : it));
        if (!fileKind(f)) { set({error: 'Not a supported file type (PDF, PPTX, DOCX, PNG or JPG).'}); continue; }
        if (f.size > MAX_BYTES) { set({error: 'Larger than 50 MB.'}); continue; }
        try { const r = await process({file: f, onStep: t => set({step: t})}); set({done: true, step: r.processing === 'partial' ? 'Added. ' + (r.processing_note || '') : 'Added and analyzed.'}); }
        catch (e) { set({error: (e && e.message) || 'Couldn’t add this file.'}); }
      }
      showToast(files.length === 1 ? 'Reference added.' : 'References added.');
      setTimeout(() => setQueue(x => x.filter(it => !it.done)), 6000);
    }
    const onDrop = e => { e.preventDefault(); setDrag(false); if (canEdit) addFiles(e.dataTransfer.files); };
    const open = d => openSheet(close => html`<${RefDetailSheet} id=${d.id} close=${close} />`);
    if (brand.state === 'missing') return html`<div className="notice"><p><strong>Creative References needs the Brand Library on the server.</strong></p><p className="small">${isAdmin ? 'Run supabase/brand.sql and then supabase/creative-references.sql in the Supabase SQL Editor, then reload.' : 'Ask an administrator to finish setting up the Brand Library.'}</p></div>`;
    if (brand.state !== 'ready') return html`<div className="skeleton mt-skel"></div>`;
    return html`<div className="cr" id="cr-root">
      <header className="cr-intro"><h2>Creative References</h2><p className="muted">Build a collection of resources that helps AI create materials that look, sound and feel like ABG.</p></header>
      ${!brand.refsReady ? html`<div className="notice cr-setup" id="cr-setup"><p><strong>One more server step before uploads work.</strong></p><p className="small">${isAdmin ? 'Run supabase/creative-references.sql in the Supabase SQL Editor (safe to run again), then reload this page. References already in the Brand Library are listed below and keep guiding new materials.' : 'An administrator needs to finish setting up Creative References. References already in the library still guide new materials.'}</p></div>` : null}
      ${canEdit ? html`<div className=${'cr-drop' + (drag ? ' on' : '')} id="cr-drop" onDragOver=${e => { e.preventDefault(); setDrag(true); }} onDragLeave=${() => setDrag(false)} onDrop=${onDrop}>
        <span className="cr-drop-ic"><${Icon} name="cloudup" size=${40} /></span>
        <h3>Add to your reference library</h3>
        <p className="muted">Upload existing reports, presentations, flyers, brand assets or other useful documents. The AI reads each one and remembers what it can learn from it.</p>
        <button type="button" className="btn btn-primary cr-upload-btn" id="cr-upload" onClick=${() => fileRef.current && fileRef.current.click()}><${Icon} name="plus" size=${18} /> Upload References</button>
        <small className="muted">PDF, PPTX, DOCX, PNG, JPG · up to 50 MB each · several at once</small>
        <input ref=${fileRef} id="cr-file" type="file" multiple accept=${ACCEPT} hidden onChange=${e => { addFiles(e.target.files); e.target.value = ''; }} />
      </div>` : !readOnly && brand.refsReady ? html`<p className="small muted">Only administrators can add references. Everyone can browse and download them.</p>` : null}
      ${queue.length ? html`<ul className="cr-queue" aria-live="polite">${queue.map(it => html`<li key=${it.key} className=${it.error ? 'bad' : it.done ? 'done' : ''}><${Icon} name=${it.error ? 'flag' : it.done ? 'check' : 'spark'} size=${17} /><span><strong>${it.name}</strong><small>${it.error || it.step}</small></span></li>`)}</ul>` : null}
      <div className="cr-cats">${REF_CATS.slice(0, 3).map(c => html`<button type="button" key=${c.id} id=${'cr-cat-' + c.id} className=${'cr-cat tone-' + c.tone + (cat === c.id ? ' on' : '')} aria-pressed=${cat === c.id} onClick=${() => setCat(cat === c.id ? '' : c.id)}><${Icon} name=${c.icon} size=${24} /><strong>${c.label}</strong><span>${c.desc}</span><small className="tnum">${counts[c.id]} reference${counts[c.id] === 1 ? '' : 's'}</small></button>`)}</div>
      <section className="cr-lib" aria-label="Reference Library">
        <div className="cr-lib-head"><h3>Reference Library</h3>
          <div className="search-box cr-search"><${Icon} name="search" size=${17} /><input id="cr-q" className="search-input" type="search" placeholder="Search references" aria-label="Search references, including the words inside them" value=${q} onChange=${e => setQ(e.target.value)} /></div></div>
        <div className="cr-filters">
          <select id="cr-f-cat" className=${'select select-sm lib-dd' + (cat ? ' on' : '')} aria-label="Category" value=${cat} onChange=${e => setCat(e.target.value)}><option value="">All categories</option>${REF_CATS.map(c => html`<option key=${c.id} value=${c.id}>${c.label}</option>`)}</select>
          <select id="cr-f-use" className=${'select select-sm lib-dd' + (use ? ' on' : '')} aria-label="Used for" value=${use} onChange=${e => setUse(e.target.value)}><option value="">Any use</option>${REF_USES.map(u => html`<option key=${u.id} value=${u.id}>${u.label}</option>`)}</select>
          <select id="cr-f-shelf" className="select select-sm lib-dd" aria-label="Show" value=${shelf} onChange=${e => setShelf(e.target.value)}><option value="active">In use</option><option value="archived">Archived</option></select>
          <span className="cr-count muted small tnum">${list.length} of ${docs.filter(d => d.status === (shelf === 'archived' ? 'archived' : 'active')).length}</span>
        </div>
        ${list.length ? html`<ul className="cr-list">${list.map(d => html`<li key=${d.id} className="cr-row"><button type="button" className="cr-row-main" onClick=${() => open(d)} aria-label=${'Open ' + d.title}>
            <${Thumb} doc=${d} />
            <span className="cr-row-t"><strong>${d.title}${d.preferred ? html` <span className="cr-star" title="Preferred reference"><${Icon} name="star" size=${14} /></span>` : null}</strong><small>${catLine(d)}${d.period_label ? ' · ' + d.period_label : ''}</small>${d.summary ? html`<span className="cr-row-s">${d.summary}</span>` : null}${inside && inside.has(d.id) && ql && !d.title.toLowerCase().includes(ql) ? html`<span className="cr-hit">Matches words inside this document</span>` : null}</span>
            <span className="cr-row-meta"><${Status} doc=${d} /><small className="muted tnum">Added ${fmtDate(d.created_at)}</small></span>
          </button>${canEdit ? html`<${RowMenu} doc=${d} onOpen=${() => open(d)} />` : null}</li>`)}</ul>`
          : html`<div className="cr-empty"><${Icon} name="books" size=${26} /><p><strong>${docs.length ? 'No references match' : 'No references yet'}</strong><br /><span className="muted small">${docs.length ? 'Try other words or fewer filters.' : canEdit ? 'Upload a report, deck or flyer you like. The Studio starts using it right away.' : 'References an administrator uploads appear here.'}</span></p></div>`}
      </section>
    </div>`;
  }
  /* the … menu on a row */
  function RowMenu({doc, onOpen}){
    const {brand, openSheet, showToast} = useApp(); const process = useProcessor();
    const [open, setOpen] = useState(false); const ref = useRef(null); const fileRef = useRef(null);
    useEffect(() => {
      if (!open) return;
      const h = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
      const k = e => { if (e.key === 'Escape') { setOpen(false); const b = ref.current && ref.current.querySelector('button'); if (b) b.focus(); } };
      const t = setTimeout(() => { const f = ref.current && ref.current.querySelector('[role="menuitem"]'); if (f) f.focus({preventScroll: true}); }, 0);
      document.addEventListener('mousedown', h); document.addEventListener('keydown', k);
      return () => { clearTimeout(t); document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
    }, [open]);
    const keys = e => { const items = [...e.currentTarget.querySelectorAll('[role="menuitem"]')]; const i = items.indexOf(document.activeElement); let j = -1; if (e.key === 'ArrowDown') j = (i + 1) % items.length; else if (e.key === 'ArrowUp') j = (i - 1 + items.length) % items.length; if (j >= 0) { e.preventDefault(); items[j].focus(); } };
    const act = fn => async () => { setOpen(false); try { await fn(); } catch (e) { showToast((e && e.message) || 'That didn’t work.'); } };
    const upd = async (p, msg) => { await brand.api.update('brand_documents', doc.id, Object.assign({updated_at: new Date().toISOString()}, p)); await brand.reload(); if (msg) showToast(msg); };
    const download = async () => { const f = (doc.files || [])[0]; if (!f) throw {message: 'No original file is stored.'}; const u = await brand.api.brandUrl(f.path, f.name); const a = document.createElement('a'); a.href = u; a.download = f.name || ''; document.body.appendChild(a); a.click(); a.remove(); };
    const reprocess = async () => { showToast('Reprocessing ' + doc.title + '…'); await process({file: await storedFile(brand.api, doc), existing: doc}); showToast('Reprocessed.'); };
    return html`<div className="cr-menu" ref=${ref}>
      <button type="button" className="icon-btn" aria-label=${'More actions for ' + doc.title} aria-haspopup="menu" aria-expanded=${open} onClick=${() => setOpen(o => !o)}><${Icon} name="dots" size=${20} /></button>
      ${open ? html`<div className="cr-menu-pop" role="menu" onKeyDown=${keys}>
        <button role="menuitem" onClick=${() => { setOpen(false); onOpen(); }}><${Icon} name="eye" size=${16} /> Open</button>
        <button role="menuitem" onClick=${() => { setOpen(false); openSheet(close => html`<${RenameSheet} doc=${doc} close=${close} />`); }}><${Icon} name="edit" size=${16} /> Rename</button>
        <button role="menuitem" onClick=${act(download)}><${Icon} name="download" size=${16} /> Download original</button>
        <button role="menuitem" onClick=${() => fileRef.current && fileRef.current.click()}><${Icon} name="upload" size=${16} /> Replace file</button>
        <button role="menuitem" onClick=${act(() => upd({preferred: !doc.preferred, analysis: Object.assign({}, doc.analysis, {editedFields: [...new Set(((doc.analysis || {}).editedFields || []).concat('preferred'))]})}, doc.preferred ? 'No longer preferred.' : 'Marked as a preferred reference.'))}><${Icon} name="star" size=${16} /> ${doc.preferred ? 'Remove preferred' : 'Mark as preferred'}</button>
        <button role="menuitem" onClick=${act(reprocess)}><${Icon} name="refresh" size=${16} /> Reprocess</button>
        <button role="menuitem" onClick=${act(() => upd({status: doc.status === 'archived' ? 'active' : 'archived'}, doc.status === 'archived' ? 'Restored.' : 'Archived. It won’t be used until restored.'))}><${Icon} name="archive" size=${16} /> ${doc.status === 'archived' ? 'Restore' : 'Archive'}</button>
        <button role="menuitem" className="danger" onClick=${() => { setOpen(false); openSheet(close => html`<${ConfirmSheet} title=${'Remove ' + doc.title + '?'} body="It disappears from the library and is never used for new materials. The original file stays in storage, and materials already made with it don't change." confirmLabel="Remove" close=${close} onConfirm=${async () => { await upd({status: 'removed'}, 'Removed from the library.'); }} />`); }}><${Icon} name="trash" size=${16} /> Remove</button>
      </div>` : null}
      <input ref=${fileRef} type="file" accept=${ACCEPT} hidden onChange=${async e => { const f = e.target.files[0]; e.target.value = ''; setOpen(false); if (!f) return; try { showToast('Replacing the file…'); await process({file: f, existing: Object.assign({}, doc, {replaceWith: true})}); showToast('Replaced. The earlier version is archived.'); } catch (x) { showToast((x && x.message) || 'Couldn’t replace it.'); } }} />
    </div>`;
  }
  function RenameSheet({doc, close}){
    const {brand, showToast} = useApp(); const [t, setT] = useState(doc.title);
    const save = async () => { const v = asStr(t); if (!v) return; try { await brand.api.update('brand_documents', doc.id, {title: v.slice(0, 200), analysis: Object.assign({}, doc.analysis, {editedFields: [...new Set(((doc.analysis || {}).editedFields || []).concat('title'))]}), updated_at: new Date().toISOString()}); await brand.reload(); showToast('Renamed.'); close(); } catch (e) { showToast(e.message); } };
    return html`<div className="view cr-sheet"><${SheetHead} title="Rename reference" close=${close} /><${Field} label="Name"><input id="cr-rename" className="input" value=${t} maxLength="200" onChange=${e => setT(e.target.value)} onKeyDown=${e => e.key === 'Enter' && save()} /><//><div className="row-btns end"><button className="btn btn-primary" id="cr-rename-save" onClick=${save}>Save</button></div></div>`;
  }

  /* ---------- one reference: preview, what the AI learned, and how it is used ---------- */
  function RefDetailSheet({id, close}){
    const {brand, isAdmin, readOnly, openSheet, showToast} = useApp(); const process = useProcessor();
    const raw = (brand.documents || []).find(d => d.id === id); const d = raw ? refOf(raw) : null;
    const canEdit = isAdmin && !readOnly && brand.refsReady;
    const [f, setF] = useState(() => d ? {title: d.title, summary: d.summary, categories: d.categories, uses: d.uses, preferred: d.preferred, preferred_for: d.preferred_for || [], period_label: d.period_label || '', sensitive: !!d.sensitive} : null);
    const [busy, setBusy] = useState('');
    if (!d) return html`<div className="view cr-sheet"><${SheetHead} title="Reference" close=${close} /><p className="muted">This reference was removed.</p></div>`;
    const a = d.analysis || {}; const set = (k, v) => setF(x => Object.assign({}, x, {[k]: v}));
    const tog = (k, v) => set(k, f[k].includes(v) ? f[k].filter(x => x !== v) : f[k].concat(v));
    const changed = Object.keys(f).filter(k => JSON.stringify(f[k]) !== JSON.stringify(k === 'period_label' ? d[k] || '' : k === 'preferred_for' ? d[k] || [] : k === 'sensitive' ? !!d[k] : d[k]));
    async function save(){
      setBusy('Saving…');
      try { await brand.api.update('brand_documents', d.id, Object.assign({}, f, {title: asStr(f.title).slice(0, 200) || d.title, period_label: asStr(f.period_label) || null, analysis: Object.assign({}, a, {editedFields: [...new Set((a.editedFields || []).concat(changed))]}), updated_at: new Date().toISOString()})); await brand.reload(); showToast('Saved. New materials use these settings.'); }
      catch (e) { showToast(e.message); }
      setBusy('');
    }
    const reprocess = async () => { setBusy('Reprocessing…'); try { await process({file: await storedFile(brand.api, d), existing: raw, onStep: setBusy}); showToast('Reprocessed.'); } catch (e) { showToast((e && e.message) || 'Couldn’t reprocess.'); } setBusy(''); };
    const download = async () => { const fl = (d.files || [])[0]; if (!fl) return; const u = await brand.api.brandUrl(fl.path, fl.name); const el = document.createElement('a'); el.href = u; el.download = fl.name || ''; document.body.appendChild(el); el.click(); el.remove(); };
    const file = (d.files || [])[0];
    const dz = a.design || {}; const vz = a.voice || {}; const sz = a.structure || {};
    const designRows = [['Typography', dz.typography], ['Color', dz.colors], ['Composition', dz.composition], ['Graphic elements', dz.graphics], ['Photography', dz.photography], ['Illustration', dz.illustration]].filter(x => x[1]);
    const voiceRows = [['Tone', vz.tone], ['Style', vz.style], ['Storytelling', vz.storytelling], ['Audience language', vz.audience_language]].filter(x => x[1]);
    return html`<div className="view cr-sheet cr-detail" id="cr-detail">
      <${SheetHead} title=${d.title} close=${close} />
      <div className="cr-d-top"><${Thumb} doc=${d} big=${true} /><div><p className="cr-d-kind">${REF_KINDS[d.kind] || 'Reference'}${d.period_label ? ' · ' + d.period_label : ''}</p><${Status} doc=${d} />${d.processing_note ? html`<p className="small muted">${d.processing_note}</p>` : null}<p className="small muted">Added ${fmtDate(d.created_at)}${d.created_by ? ' by ' + d.created_by.split('@')[0] : ''}${file ? ' · ' + (file.name || '') + (file.size ? ' · ' + Math.max(1, Math.round(file.size / 1024)) + ' KB' : '') : ''}${d.pages ? ' · ' + d.pages + ' ' + (a.file_type === 'pptx' ? 'slide' : a.file_type === 'docx' ? 'part' : a.file_type === 'image' ? 'image' : 'page') + (d.pages === 1 ? '' : 's') : ''}</p></div></div>
      ${(d.previews || []).length ? html`<div className="cr-pages" aria-label=${a.file_type === 'pptx' || a.file_type === 'docx' ? 'Images from the file' : 'Pages'}>${d.previews.map((p, i) => html`<${PageImg} key=${p} path=${p} n=${i + 1} />`)}</div>` : null}
      ${(a.conflicts || []).length ? html`<div className="notice cr-conflicts" id="cr-conflicts"><p><strong>${a.conflicts.length} figure${a.conflicts.length === 1 ? '' : 's'} to review.</strong> These differ from the brand guide, verified figures or another reference. The Studio never uses a reference’s figures as current.</p><ul>${a.conflicts.map((c, i) => html`<li key=${i}>${c.statement}${c.as_of ? ' (' + c.as_of + ')' : ''} <span className="muted">vs ${c.source}: ${c.other}</span></li>`)}</ul></div>` : null}
      ${d.sensitive ? html`<p className="notice small"><strong>Sensitive.</strong> ${a.sensitive_note || 'It may include identifiable people or private details.'} It’s used only for design and voice, never as a source of facts or stories.</p>` : null}

      <section className="cr-d-sec"><h3>What it contributes</h3>
        ${canEdit ? html`<textarea id="cr-d-summary" className="input" rows="3" value=${f.summary} onChange=${e => set('summary', e.target.value)}></textarea>` : html`<p>${d.summary || html`<span className="muted">Not analyzed yet.</span>`}</p>`}
      </section>
      <section className="cr-d-sec"><h3>How the Studio uses it</h3>
        <div className="cr-uses" role="group" aria-label="Use for">${REF_USES.map(u => html`<label key=${u.id} className=${'cr-use' + (f.uses.includes(u.id) ? ' on' : '')}><input type="checkbox" id=${'cr-use-' + u.id} disabled=${!canEdit} checked=${f.uses.includes(u.id)} onChange=${() => tog('uses', u.id)} /><span><strong>${u.label}</strong><small>${u.hint}</small></span></label>`)}</div>
        ${canEdit ? html`<button type="button" className="link-btn small" id="cr-use-all" onClick=${() => set('uses', REF_USES.map(u => u.id))}>Use for all applicable purposes</button>` : null}
        <label className="cr-pref"><input type="checkbox" id="cr-preferred" disabled=${!canEdit} checked=${f.preferred} onChange=${e => set('preferred', e.target.checked)} /><span><strong><${Icon} name="star" size=${15} /> Preferred reference</strong><small>Chosen first for the uses above. Marking a deck preferred for visual design doesn’t make its facts current.</small></span></label>
        <div className="cr-field"><span className="small">Preferred for these material types</span><div className="chips">${CATEGORIES.map(c => html`<button type="button" key=${c.id} disabled=${!canEdit} className=${'chip' + (f.preferred_for.includes(c.id) ? ' on' : '')} aria-pressed=${f.preferred_for.includes(c.id)} onClick=${() => tog('preferred_for', c.id)}>${c.label}</button>`)}</div></div>
      </section>
      <section className="cr-d-sec"><h3>Details</h3>
        ${canEdit ? html`<${Field} label="Name"><input id="cr-d-title" className="input" value=${f.title} maxLength="200" onChange=${e => set('title', e.target.value)} /><//>` : null}
        <div className="cr-field"><span className="small">Categories</span><div className="chips">${REF_CATS.map(c => html`<button type="button" key=${c.id} id=${'cr-d-cat-' + c.id} disabled=${!canEdit} className=${'chip' + (f.categories.includes(c.id) ? ' on' : '')} aria-pressed=${f.categories.includes(c.id)} onClick=${() => tog('categories', c.id)}>${c.label}</button>`)}</div></div>
        ${canEdit ? html`<${Field} label="Reporting period it covers" hint="For example 2023–24 or Spring 2025. Facts are always shown with this date."><input id="cr-d-period" className="input" value=${f.period_label} onChange=${e => set('period_label', e.target.value)} /><//>
          <label className="cr-pref"><input type="checkbox" id="cr-sensitive" checked=${f.sensitive} onChange=${e => set('sensitive', e.target.checked)} /><span><strong>Sensitive</strong><small>Contains identifiable students, private details or unapproved information. Never used as a source of facts or stories.</small></span></label>` : null}
      </section>
      ${canEdit ? html`<div className="row-btns end cr-d-save"><button className="btn btn-primary" id="cr-d-save" disabled=${!changed.length || !!busy} onClick=${save}>${busy === 'Saving…' ? 'Saving…' : 'Save changes'}</button></div>` : null}

      <details className="sec cr-learned" open=${!canEdit}><summary><span>What the AI learned</span><${Icon} name="chev" size=${18} /></summary><div className="sec-body">
        ${designRows.length || (dz.techniques || []).length || (a.colors || []).length ? html`<h4>Visual design</h4><dl className="cr-dl">${designRows.map(([k, v]) => html`<div key=${k}><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>${(dz.techniques || []).length ? html`<ul className="cr-ul">${dz.techniques.map((t, i) => html`<li key=${i}>${t}</li>`)}</ul>` : null}
          ${(a.colors || []).length ? html`<div className="cr-swatches" aria-label="Colors measured">${a.colors.map(c => html`<span key=${c.hex} title=${c.hex + ' · ' + c.share + '%'} style=${{background: c.hex}}></span>`)}</div>` : null}${(a.fonts || []).length ? html`<p className="small muted">Fonts: ${a.fonts.join(', ')}</p>` : null}` : null}
        ${voiceRows.length || (vz.phrases || []).length ? html`<h4>Writing and voice</h4><dl className="cr-dl">${voiceRows.map(([k, v]) => html`<div key=${k}><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>${(vz.phrases || []).length ? html`<p className="small"><strong>Phrases:</strong> ${vz.phrases.map(p => '“' + p + '”').join(' · ')}</p>` : null}${(vz.calls_to_action || []).length ? html`<p className="small"><strong>Calls to action:</strong> ${vz.calls_to_action.join(' · ')}</p>` : null}` : null}
        ${(a.knowledge || []).length ? html`<h4>Organizational knowledge</h4><ul className="cr-ul">${a.knowledge.map((k, i) => html`<li key=${i}>${k.statement}${k.page ? html` <small className="muted">p. ${k.page}</small>` : null}</li>`)}</ul>` : null}
        ${(a.facts || []).length ? html`<h4>Facts and figures <small className="muted">${d.uses.includes('facts') ? 'approved as a factual source, used with their date' : 'historical, not used as current'}</small></h4><ul className="cr-ul">${a.facts.map((x, i) => html`<li key=${i}>${x.statement}${x.as_of ? html` <small className="muted">· ${x.as_of}</small>` : null}${x.page ? html` <small className="muted">· p. ${x.page}</small>` : null}</li>`)}</ul>` : null}
        ${(a.testimonials || []).length ? html`<h4>Testimonials <small className="muted">found in the document; not approved for reuse</small></h4><ul className="cr-ul">${a.testimonials.map((t, i) => html`<li key=${i}>“${t.quote}” <small className="muted">— ${t.speaker || 'unattributed'}${t.page ? ', p. ' + t.page : ''}</small></li>`)}</ul>` : null}
        ${(sz.sections || []).length || sz.hierarchy ? html`<h4>Document structure</h4>${(sz.sections || []).length ? html`<p className="small">${sz.sections.join(' → ')}</p>` : null}<dl className="cr-dl">${[['Hierarchy', sz.hierarchy], ['Statistics', sz.statistics], ['Story structure', sz.story_structure]].filter(x => x[1]).map(([k, v]) => html`<div key=${k}><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>` : null}
        ${(a.cautions || []).length ? html`<h4>Cautions</h4><ul className="cr-ul">${a.cautions.map((c, i) => html`<li key=${i}>${c}</li>`)}</ul>` : null}
        ${a.assets ? html`<p className="small muted">${a.assets} graphic${a.assets === 1 ? '' : 's'} from this file were added to Settings › Brand Library › Assets. Anything that may show a person stays unusable until its consent is reviewed.</p>` : null}
        ${!a.notes && !designRows.length && !(a.knowledge || []).length ? html`<p className="muted small">${d.legacy ? 'Added before Creative References. Reprocess it to analyze its pages and writing in full.' : 'Nothing more was found.'}</p>` : null}
      </div></details>

      <div className="cr-d-actions">${file ? html`<button className="btn btn-ghost btn-sm" id="cr-d-download" onClick=${download}><${Icon} name="download" size=${16} /> Download original</button>` : null}
        ${canEdit && file ? html`<button className="btn btn-ghost btn-sm" id="cr-d-reprocess" disabled=${!!busy} onClick=${reprocess}><${Icon} name="refresh" size=${16} /> ${busy && busy !== 'Saving…' ? busy : 'Reprocess'}</button>` : null}
        ${canEdit ? html`<button className="btn btn-quiet btn-sm" onClick=${async () => { await brand.api.update('brand_documents', d.id, {status: d.status === 'archived' ? 'active' : 'archived', updated_at: new Date().toISOString()}); await brand.reload(); showToast(d.status === 'archived' ? 'Restored.' : 'Archived.'); }}><${Icon} name="archive" size=${16} /> ${d.status === 'archived' ? 'Restore' : 'Archive'}</button>
          <button className="btn btn-quiet btn-sm danger" id="cr-d-remove" onClick=${() => openSheet(c2 => html`<${ConfirmSheet} title=${'Remove ' + d.title + '?'} body="It disappears from the library and is never used for new materials. The original file stays in storage." confirmLabel="Remove" close=${c2} onConfirm=${async () => { await brand.api.update('brand_documents', d.id, {status: 'removed', updated_at: new Date().toISOString()}); await brand.reload(); showToast('Removed from the library.'); }} />`)}><${Icon} name="trash" size=${16} /> Remove</button>` : null}</div>
    </div>`;
  }

  /* ---------- Material Builder: choose references, and see which were used ---------- */
  const PICK_USES = [['all', 'All that apply'], ['design', 'Visual style'], ['voice', 'Writing and tone'], ['knowledge', 'Information']];
  function RefPickerSheet({picks, onSave, close}){
    const {brand} = useApp();
    const refs = activeRefs(brand.documents || []);
    const [sel, setSel] = useState(() => Object.fromEntries((picks || []).map(p => [p.id, p.use || 'all']))); const [q, setQ] = useState('');
    const ql = q.toLowerCase(); const list = refs.filter(d => !ql || [d.title, d.summary, (d.keywords || []).join(' ')].join(' ').toLowerCase().includes(ql));
    return html`<div className="view cr-sheet cr-picker"><${SheetHead} title="Choose references" close=${close} />
      <p className="small muted">Optional. Without a choice, the Studio picks the most relevant references itself. You can also name them in the request, like “use the visual style of the LAUSD deck”.</p>
      <div className="search-box"><${Icon} name="search" size=${17} /><input className="search-input" type="search" placeholder="Search references" value=${q} onChange=${e => setQ(e.target.value)} /></div>
      ${list.length ? html`<ul className="cr-pick">${list.map(d => html`<li key=${d.id} className=${sel[d.id] ? 'on' : ''}><label><input type="checkbox" id=${'cr-pick-' + d.id} checked=${!!sel[d.id]} onChange=${e => setSel(x => { const y = Object.assign({}, x); if (e.target.checked) y[d.id] = 'all'; else delete y[d.id]; return y; })} /><${Thumb} doc=${d} /><span><strong>${d.title}${d.preferred ? html` <${Icon} name="star" size=${13} />` : null}</strong><small>${catLine(d)}</small></span></label>
        ${sel[d.id] ? html`<select className="select select-sm" aria-label=${'Use ' + d.title + ' for'} value=${sel[d.id]} onChange=${e => setSel(x => Object.assign({}, x, {[d.id]: e.target.value}))}>${PICK_USES.map(([v, l]) => html`<option key=${v} value=${v}>${l}</option>`)}</select>` : null}</li>`)}</ul>` : html`<p className="muted small">${refs.length ? 'No references match.' : 'No references yet. Add them in Content Library › Brand & Resources › Reference Documents.'}</p>`}
      <div className="row-btns end"><button className="btn btn-quiet" onClick=${() => { onSave([]); close(); }}>Choose automatically</button><button className="btn btn-primary" id="cr-pick-save" onClick=${() => { onSave(Object.entries(sel).map(([id, use]) => ({id, use}))); close(); }}>Use ${Object.keys(sel).length || ''} selected</button></div>
    </div>`;
  }
  const USE_LABEL = {design: 'visual style', voice: 'writing and tone', knowledge: 'background information'};
  function RefsUsed({refs}){
    const {openSheet} = useApp();
    if (!refs || !refs.used || !refs.used.length) return null;
    return html`<details className="cs-panel cr-used" id="cr-used"><summary><strong>References used (${refs.used.length})</strong><${Icon} name="chev" size=${16} /></summary>
      <ul>${refs.used.map(u => html`<li key=${u.id}><span className="cr-used-t"><button type="button" className="link-btn" onClick=${() => openSheet(close => html`<${RefDetailSheet} id=${u.id} close=${close} />`)}>${u.title}</button>${u.preferred ? html`<span className="cr-star" title="Preferred reference"><${Icon} name="star" size=${13} /></span>` : null}</span><small>For ${u.uses.map(x => USE_LABEL[x] || x).join(', ')}${u.period ? ' · ' + u.period : ''} · ${u.why.join('; ')}</small></li>`)}</ul>
      ${refs.conflicts && refs.conflicts.length ? html`<p className="small cr-used-warn"><${Icon} name="flag" size=${14} /> ${refs.conflicts.length} figure${refs.conflicts.length === 1 ? '' : 's'} in these references differ from current records; they weren’t used as current.</p>` : null}
      <p className="small muted">References guide design, voice and background only. Current figures come from the Impact Journal and verified records.</p>
    </details>`;
  }
  return {CreativeReferences, RefPickerSheet, RefsUsed, RefDetailSheet};
}
