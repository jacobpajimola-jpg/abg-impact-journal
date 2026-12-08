/* Editable exports, shared by the Creative Studio editor and the Materials Library:
 *   Edit in Canva                 builds the editable PowerPoint and sends it to Canva's Design Import API through the
 *                                 canva Edge Function (the ABG Canva account connected in Settings), then opens the new
 *                                 design in Canva's editor. When Canva isn't connected, it offers the same file to import
 *                                 by hand, with the steps.
 *   Editable PowerPoint (.pptx)   native text boxes, shapes, brush strokes and cropped photos (render-pptx.js)
 *   Editable PDF (.pdf)           live text in embedded fonts, vector shapes, full-resolution photos (render-pdf.js)
 * createExportUI(ui) is called with the journal's components. */
const PPTX_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

const b64 = bytes => { let s = ''; const c = 0x8000; for (let i = 0; i < bytes.length; i += c) s += String.fromCharCode.apply(null, bytes.subarray(i, i + c)); return btoa(s); };
const wait = ms => new Promise(r => setTimeout(r, ms));
export const CANVA_MAX = 40 * 1024 * 1024;
export const FONT_LINKS = [['Poppins', 'https://fonts.google.com/specimen/Poppins'], ['Lato', 'https://fonts.google.com/specimen/Lato'], ['Anton', 'https://fonts.google.com/specimen/Anton'], ['Bitter', 'https://fonts.google.com/specimen/Bitter'], ['Outfit', 'https://fonts.google.com/specimen/Outfit'], ['Lilita One', 'https://fonts.google.com/specimen/Lilita+One']];

/* send PowerPoint bytes to Canva and wait for the new design. onStep(text) reports progress. */
export async function canvaImport(api, bytes, title, onStep, opts){
  const o = opts || {}; const step = t => onStep && onStep(t);
  if (bytes.length > CANVA_MAX) throw {message: 'This file is over 40 MB, too large to send to Canva from here. Download the editable PowerPoint and import it in Canva instead.', code: 'too_large'};
  step('Sending it to Canva…');
  const job = await api.canva('import', {title, file: b64(bytes)});
  if (!job || !job.jobId) throw {message: 'Canva didn’t start the import. Try again.', code: 'canva_error'};
  step('Canva is converting the pages into an editable design…');
  const tries = o.tries || 90; const delay = o.delay || (i => i < 5 ? 1500 : 2500);
  for (let i = 0; i < tries; i++) {
    await wait(delay(i));
    const r = await api.canva('import_job', {jobId: job.jobId});
    if (r.status === 'success') return r.design;
    if (r.status === 'failed') throw {message: r.error || 'Canva couldn’t import the file.', code: r.code || 'canva_failed'};
  }
  throw {message: 'Canva is taking longer than usual. The design may still appear in the ABG Canva account under Projects in a few minutes.', code: 'timeout'};
}

export function createExportUI(ui){
  const {html, useState, useEffect, useRef, useApp, Icon, SheetHead} = ui;

  /* the three editable options and the flat image, as menu items */
  function ExportItems({onPick, pages, idPrefix, slide}){
    const pre = idPrefix || 'sd-export-';
    const item = (k, icon, title, sub, badge) => html`<button key=${k} type="button" role="menuitem" id=${pre + k} className="xp-item" onClick=${() => onPick(k)}>
      <span className=${'xp-ic xp-ic-' + k} aria-hidden="true">${icon}</span>
      <span className="xp-txt"><strong>${title}${badge ? html` <em className="xp-badge">${badge}</em>` : null}</strong><small>${sub}</small></span></button>`;
    const canvaMark = html`<svg viewBox="0 0 24 24" width="20" height="20"><circle cx="12" cy="12" r="10" fill="currentColor" /><path d="M14.6 14.7c-.7.8-1.6 1.3-2.6 1.3-1.9 0-3.2-1.6-3.2-3.9 0-2.6 1.7-4.6 3.6-4.6.9 0 1.5.4 1.5 1.1 0 .6-.4 1-.9 1-.3 0-.5-.1-.7-.3-.2-.2-.3-.3-.6-.3-.8 0-1.6 1.3-1.6 3 0 1.4.6 2.4 1.7 2.4.7 0 1.3-.4 1.9-1 .2-.2.4-.2.6 0 .2.2.2.5.3 1.3z" fill="#fff" /></svg>`;
    return html`${item('canva', canvaMark, 'Edit in Canva', 'Opens as a new editable Canva design: every text box, photo and shape stays separate.')}
      ${item('pptx', html`<${Icon} name="present" size=${20} />`, 'Download Editable PowerPoint (.pptx)', 'Native text boxes, shapes, brush strokes and adjustable photo crops, in named layers. Also opens in Keynote and Google Slides.')}
      ${item('pdf', html`<${Icon} name="file" size=${20} />`, 'Download Editable PDF (.pdf)', 'Selectable text with embedded fonts, vector shapes and full-resolution photos. Editable in Adobe Acrobat.')}
      <div className="xp-sep" role="separator"></div>
      <button type="button" role="menuitem" id=${pre + 'png'} className="xp-minor" onClick=${() => onPick('png')}><${Icon} name="image" size=${16} /> PNG image${pages > 1 ? 's' : ''} <span className="muted">(flat picture, not editable)</span></button>
      <button type="button" role="menuitem" id=${pre + 'help'} className="xp-minor" onClick=${() => onPick('help')}><${Icon} name="info" size=${16} /> What stays editable</button>`;
  }

  /* Edit in Canva: checks the connection, builds the file, imports it and opens the design */
  function CanvaSheet({close, title, getPptx, fileName, onImported, warn}){
    const app = useApp(); const api = app.mat && app.mat.api;
    const [st, setSt] = useState({phase: 'checking', text: 'Checking the Canva connection…'});
    const bytesRef = useRef(null); const started = useRef(false);
    const file = (fileName || 'abg-material') + '.pptx';
    const build = async () => { if (!bytesRef.current) bytesRef.current = await getPptx(); return bytesRef.current; };
    const download = async () => { try { const b = await build(); const blob = new Blob([b], {type: PPTX_TYPE}); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); window.__lastExport = {kind: 'pptx', via: 'canva-fallback'}; } catch (e) { app.showToast(e.message || 'The PowerPoint couldn’t be made.'); } };
    const run = async () => {
      if (!api || !api.canva) { setSt({phase: 'manual', reason: 'not_available'}); return; }
      let status = null;
      try { status = await api.canva('status'); } catch (e) { setSt({phase: 'manual', reason: e.code === 'not_deployed' ? 'not_deployed' : 'error', detail: e.message}); return; }
      if (!status.configured) { setSt({phase: 'manual', reason: 'not_configured'}); return; }
      if (!status.connected) { setSt({phase: 'manual', reason: 'not_connected'}); return; }
      try {
        setSt({phase: 'working', text: 'Building the editable file…', by: status.connectedBy});
        const bytes = await build();
        const design = await canvaImport(api, bytes, title, text => setSt({phase: 'working', text, by: status.connectedBy}));
        setSt({phase: 'done', design, by: status.connectedBy});
        window.__lastCanva = design;
        if (onImported) { try { await onImported(design); } catch (e) {} }
      } catch (e) {
        const reason = e.code === 'canva_reconnect' ? 'reconnect' : e.code === 'too_large' ? 'too_large' : 'failed';
        setSt({phase: 'manual', reason, detail: e.message, by: status.connectedBy});
      }
    };
    useEffect(() => { if (!started.current) { started.current = true; run(); } }, []);
    const why = {
      not_available: 'Canva isn’t available in this workspace.',
      not_deployed: 'The Canva connection isn’t set up on the server yet.',
      not_configured: 'Canva isn’t set up for the Impact Hub yet.',
      not_connected: 'No Canva account is connected to the Impact Hub yet.',
      reconnect: 'The Canva connection needs to be renewed before designs can be sent.',
      too_large: st.detail,
      failed: st.detail || 'Canva couldn’t import the file.',
      error: st.detail || 'The Canva connection couldn’t be checked.',
    }[st.reason];
    return html`<div className="xp-sheet" id="canva-sheet">
      <${SheetHead} title="Edit in Canva" close=${close} />
      ${warn ? html`<p className="notice small">${warn}</p>` : null}
      ${st.phase === 'checking' || st.phase === 'working' ? html`<div className="xp-progress" role="status" aria-live="polite"><span className="spinner" aria-hidden="true"></span><span id="canva-step">${st.text}</span></div>
        <p className="small muted">This usually takes under a minute. The design is created in the ABG Canva account${st.by ? ' (connected by ' + st.by + ')' : ''}.</p>` : null}
      ${st.phase === 'done' ? html`<div className="xp-done" id="canva-done">
        <p className="xp-ok"><${Icon} name="check" size=${18} /> Your design is ready in Canva.</p>
        <p className="small">Every text box, photo, shape and brush stroke is a separate element you can select, move, resize, recolor or replace. It’s saved in the ABG Canva account’s Projects as “${st.design.title || title}”.</p>
        <a className="btn btn-primary" id="canva-open" href=${st.design.editUrl} target="_blank" rel="noopener noreferrer"><${Icon} name="share" size=${16} /> Open in Canva</a>
        <p className="small muted">The link opens for whoever is signed in to the ABG Canva account${st.by ? ' (' + st.by + ')' : ''}; if Canva asks you to sign in, use that account. Canva keeps the link working for 30 days; after that, open the design from Projects.</p>
      </div>` : null}
      ${st.phase === 'manual' ? html`<div className="xp-manual" id="canva-manual">
        <p className="notice small" id="canva-why">${why}${st.reason === 'not_connected' || st.reason === 'reconnect' || st.reason === 'not_configured' ? (app.isAdmin ? ' You can connect it in Settings › Brand & AI › Canva Integration.' : ' An administrator can connect it in Settings › Brand & AI › Canva Integration.') : ''}</p>
        <h3 className="xp-h">Import it into Canva yourself</h3>
        <button type="button" className="btn btn-primary" id="canva-download" onClick=${download}><${Icon} name="download" size=${16} /> Download Canva-ready PowerPoint</button>
        <ol className="xp-steps small">
          <li>Open <a href="https://www.canva.com" target="_blank" rel="noopener noreferrer">canva.com</a> and sign in to the ABG Canva account.</li>
          <li>Choose <strong>Create</strong> (or <strong>Create a design</strong>) › <strong>Import file</strong>, or drag the downloaded file onto the Canva home page.</li>
          <li>Pick <strong>${file}</strong>. Canva turns each page or slide into an editable page, with text, photos, shapes and brush strokes as separate elements.</li>
        </ol>
        ${app.isAdmin && (st.reason === 'not_connected' || st.reason === 'reconnect') ? html`<button type="button" className="btn btn-ghost btn-sm" onClick=${() => { close(); app.nav('settings', {tab: 'brand', section: 'canva'}); }}>Go to Canva Integration</button>` : null}
      </div>` : null}
      <p className="small muted xp-foot">Fonts: Poppins, Lato, Anton, Bitter, Outfit and Lilita One are in Canva’s font library. Outlined headline lettering arrives as solid text in its outline color.</p>
    </div>`;
  }

  function ExportHelpSheet({close}){
    return html`<div className="xp-sheet" id="export-help">
      <${SheetHead} title="What stays editable" close=${close} />
      <h3 className="xp-h">Edit in Canva</h3>
      <p className="small">A new design in the ABG Canva account. Text boxes, photos, color blocks, shapes, brush strokes and the logo are separate elements in the same positions and layer order. Canva has all the brand fonts.</p>
      <h3 className="xp-h">Editable PowerPoint (.pptx)</h3>
      <ul className="small xp-list">
        <li>Real text boxes with the original wording, sizes, colors, letter spacing and alignment. Lines break where they break in the Studio.</li>
        <li>Rectangles, angled bars, circles, rules and hand-drawn brush strokes are native shapes (brush strokes are editable freeforms).</li>
        <li>Each photo is the whole original image with an adjustable crop, plus its alt text. Tints and frames are separate shapes.</li>
        <li>The paper color is the slide background. Layers are named in the Selection Pane (“Headline…”, “Photo 1”, “Brush stroke 2”).</li>
        <li>Install the brand fonts for PowerPoint, or it substitutes similar ones and text can re-wrap: ${FONT_LINKS.map(([n, u], i) => html`${i ? ', ' : ''}<a key=${n} href=${u} target="_blank" rel="noopener noreferrer">${n}</a>`)}.</li>
      </ul>
      <h3 className="xp-h">Editable PDF (.pdf)</h3>
      <ul className="small xp-list">
        <li>Text is real, selectable and searchable, in embedded fonts that include the full Latin alphabet, so Acrobat’s Edit PDF can retype it in the same font.</li>
        <li>Shapes and brush strokes are vector graphics; photos are separate images at their original resolution, so they can be moved or replaced in Acrobat.</li>
        <li>Acrobat edits text line by line. For bigger rewrites, edit in the Studio and export again.</li>
      </ul>
      <h3 className="xp-h">Known limits</h3>
      <ul className="small xp-list">
        <li>Outlined headline lettering becomes solid text in its outline color in PowerPoint and Canva (they don’t keep text outlines). The PDF keeps the outline.</li>
        <li>Charts are separate bar shapes next to editable numbers, not a data-linked chart: change a number, then resize its bar.</li>
        <li>Semi-bold text is exported as bold in PowerPoint.</li>
        <li>PNG images are flat pictures and can’t be edited element by element.</li>
      </ul>
    </div>`;
  }
  return {ExportItems, CanvaSheet, ExportHelpSheet};
}
