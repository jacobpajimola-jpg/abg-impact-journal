/* Exports, shared by the Creative Studio editor and the Materials Library. Three choices, named for what staff want:
 *   Edit in Canva       the material opens as a new, editable design in the ABG Canva account. Behind the scenes: the
 *                       editable PowerPoint is built and sent to Canva's Design Import API (canva Edge Function), and the
 *                       Canva tab opened at the click is pointed at the new design. If Canva isn't connected, an
 *                       administrator can connect it right there (the same tab goes to Canva's sign-in and comes back),
 *                       and the import continues. A download stays available as a fallback, never the main path.
 *                       Format: PowerPoint, not PDF. Canva's PDF import rebuilds text line by line from the page drawing,
 *                       while a PowerPoint gives Canva the real text boxes, shapes, photos (with their crops), page size and
 *                       order, so it is the more editable of the two for every material type.
 *   Download PowerPoint native text boxes, shapes, brush strokes and cropped photos (render-pptx.js)
 *   Download PDF        print-ready, live text in embedded fonts, vector shapes, full-resolution photos (render-pdf.js)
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

/* a tab opened during the click (so the browser allows it) that shows progress until the Canva design is ready */
export function openCanvaTab(){
  let w = null;
  try { w = window.open('', '_blank'); } catch (e) { w = null; }
  if (!w) return null;
  try {
    w.document.title = 'Opening in Canva…';
    w.document.body.innerHTML = '<div style="font:16px/1.5 system-ui,sans-serif;color:#422174;display:grid;place-items:center;height:90vh;text-align:center"><div><p style="font-weight:600;margin:0 0 6px">Preparing your design for Canva…</p><p style="margin:0;color:#5B4A73;font-size:14px">This tab opens it as soon as it’s ready. You can keep working in the Impact Hub.</p></div></div>';
  } catch (e) {}
  return w;
}

export function createExportUI(ui){
  const {html, useState, useEffect, useRef, useApp, Icon, SheetHead} = ui;

  /* the three choices */
  function ExportItems({onPick, idPrefix}){
    const pre = idPrefix || 'sd-export-';
    const item = (k, icon, title, sub) => html`<button key=${k} type="button" role="menuitem" id=${pre + k} className="xp-item" onClick=${() => onPick(k)}>
      <span className=${'xp-ic xp-ic-' + k} aria-hidden="true">${icon}</span>
      <span className="xp-txt"><strong>${title}</strong><small>${sub}</small></span></button>`;
    const canvaMark = html`<svg viewBox="0 0 24 24" width="20" height="20"><circle cx="12" cy="12" r="10" fill="currentColor" /><path d="M14.6 14.7c-.7.8-1.6 1.3-2.6 1.3-1.9 0-3.2-1.6-3.2-3.9 0-2.6 1.7-4.6 3.6-4.6.9 0 1.5.4 1.5 1.1 0 .6-.4 1-.9 1-.3 0-.5-.1-.7-.3-.2-.2-.3-.3-.6-.3-.8 0-1.6 1.3-1.6 3 0 1.4.6 2.4 1.7 2.4.7 0 1.3-.4 1.9-1 .2-.2.4-.2.6 0 .2.2.2.5.3 1.3z" fill="#fff" /></svg>`;
    return html`${item('canva', canvaMark, 'Edit in Canva', 'Open an editable version in Canva.')}
      ${item('pptx', html`<${Icon} name="present" size=${20} />`, 'Download PowerPoint', 'Every text box, photo and shape stays editable.')}
      ${item('pdf', html`<${Icon} name="file" size=${20} />`, 'Download PDF', 'Polished and print-ready, with selectable text.')}`;
  }

  /* Edit in Canva: connection → build → import → open. win: the tab opened at the click (may be null if blocked) */
  function CanvaSheet({close, title, getPptx, fileName, onImported, warn, win}){
    const app = useApp(); const api = app.mat && app.mat.api;
    const [st, setSt] = useState({phase: 'working', text: 'Checking the Canva connection…'});
    const bytesRef = useRef(null); const started = useRef(false); const alive = useRef(true); const winRef = useRef(win || null);
    useEffect(() => () => { alive.current = false; }, []);
    const set = x => { if (alive.current) setSt(x); };
    const file = (fileName || 'abg-material') + '.pptx';
    const build = async () => { if (!bytesRef.current) bytesRef.current = await getPptx(); return bytesRef.current; };
    const closeWin = () => { try { if (winRef.current && !winRef.current.closed) winRef.current.close(); } catch (e) {} winRef.current = null; };
    const download = async () => { try { const b = await build(); const blob = new Blob([b], {type: PPTX_TYPE}); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); window.__lastExport = {kind: 'pptx', via: 'canva-fallback'}; } catch (e) { app.showToast(e.message || 'The file couldn’t be made.'); } };
    const importNow = async status => {
      try {
        set({phase: 'working', text: 'Preparing the editable design…', by: status.connectedBy});
        const bytes = await build();
        const design = await canvaImport(api, bytes, title, text => set({phase: 'working', text, by: status.connectedBy}));
        window.__lastCanva = design;
        let opened = false;
        try { if (winRef.current && !winRef.current.closed) { winRef.current.location.href = design.editUrl; opened = true; } } catch (e) {}
        set({phase: 'done', design, by: status.connectedBy, opened});
        if (onImported) { try { await onImported(design); } catch (e) {} }
      } catch (e) {
        if (e.code === 'canva_reconnect' || e.code === 'not_connected') { set({phase: 'connect', reason: 'expired', by: status.connectedBy}); return; }
        closeWin(); set({phase: 'failed', detail: e.message || 'Canva couldn’t import the material.'});
      }
    };
    const run = async () => {
      if (!api || !api.canva) { closeWin(); set({phase: 'unavailable'}); return; }
      let status;
      try { status = await api.canva('status'); } catch (e) { closeWin(); set({phase: 'unavailable', detail: e.code === 'not_deployed' ? '' : e.message}); return; }
      if (!status.configured) { closeWin(); set({phase: 'unavailable'}); return; }
      if (!status.connected) { set({phase: 'connect', reason: 'new'}); return; }
      await importNow(status);
    };
    useEffect(() => { if (!started.current) { started.current = true; run(); } }, []);
    /* one-time connection, from right here: Canva's sign-in opens in the Canva tab and comes back; the import then continues */
    const connect = async () => {
      set({phase: 'working', text: 'Opening Canva’s sign-in…'});
      let w = winRef.current && !winRef.current.closed ? winRef.current : null;
      if (!w) { w = openCanvaTab(); winRef.current = w; }
      try {
        const r = await api.canva('connect');
        if (w) w.location.href = r.url; else { window.location.assign(r.url); return; }
        set({phase: 'working', text: 'Waiting for you to allow access in Canva…'});
        for (let i = 0; i < 150 && alive.current; i++) {
          await wait(2000);
          let s2 = null; try { s2 = await api.canva('status'); } catch (e) {}
          if (s2 && s2.connected) { winRef.current = w && !w.closed ? w : null; await importNow(s2); return; }
          if (w && w.closed) { set({phase: 'connect', reason: 'cancelled'}); return; }
        }
        set({phase: 'connect', reason: 'cancelled'});
      } catch (e) { set({phase: 'failed', detail: e.message || 'Canva’s sign-in couldn’t be opened.'}); }
    };
    const adminMsg = 'Connect ABG’s Canva account once, and materials open in Canva from then on.';
    return html`<div className="xp-sheet" id="canva-sheet">
      <${SheetHead} title="Edit in Canva" close=${close} />
      ${warn ? html`<p className="notice small">${warn}</p>` : null}
      ${st.phase === 'working' ? html`<div className="xp-progress" role="status" aria-live="polite"><span className="spinner" aria-hidden="true"></span><span id="canva-step">${st.text}</span></div>` : null}
      ${st.phase === 'done' ? html`<div className="xp-done" id="canva-done">
        <p className="xp-ok"><${Icon} name="check" size=${18} /> ${st.opened ? 'Opened in Canva.' : 'Your design is ready in Canva.'}</p>
        <a className=${'btn ' + (st.opened ? 'btn-ghost' : 'btn-primary')} id="canva-open" href=${st.design.editUrl} target="_blank" rel="noopener noreferrer"><${Icon} name="share" size=${16} /> ${st.opened ? 'Open it again' : 'Open in Canva'}</a>
        <p className="small muted">Saved in ABG’s Canva account${st.by ? ' (' + st.by + ')' : ''} as “${st.design.title || title}”.</p>
      </div>` : null}
      ${st.phase === 'connect' ? html`<div className="xp-manual" id="canva-connect">
        <p className="small" id="canva-why">${st.reason === 'expired' ? 'The Canva connection has expired.' : st.reason === 'cancelled' ? 'Canva wasn’t connected.' : 'Canva isn’t connected yet.'} ${app.isAdmin ? adminMsg : 'An administrator can connect ABG’s Canva account in Settings.'}</p>
        ${app.isAdmin ? html`<button type="button" className="btn btn-primary" id="canva-connect-btn" onClick=${connect}><${Icon} name="link" size=${16} /> Connect Canva</button>` : null}
        <button type="button" className="link-btn small" id="canva-download" onClick=${download}>Download the file for Canva instead</button>
      </div>` : null}
      ${st.phase === 'unavailable' || st.phase === 'failed' ? html`<div className="xp-manual" id="canva-manual">
        <p className="small" id="canva-why">${st.phase === 'failed' ? st.detail : 'Canva isn’t set up for the Impact Hub yet' + (app.isAdmin ? ' (Settings › Brand & AI › Canva Integration).' : '.')}</p>
        <button type="button" className="btn btn-primary" id="canva-download" onClick=${download}><${Icon} name="download" size=${16} /> Download for Canva</button>
        <p className="small muted">In Canva, choose Create › Import file and pick ${file}.</p>
      </div>` : null}
    </div>`;
  }
  return {ExportItems, CanvaSheet, openCanvaTab};
}
