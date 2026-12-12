/* Quality checks run on every Material Builder material before it can be approved.
 * Each problem: {level: 'error' | 'warning', code, text, el?}. Errors block approval (also enforced in the database). */
import { badNumbers } from './brief.js';

export function luminance(hex){
  const s = String(hex || '#000').replace('#', ''); const n = parseInt(s.length === 3 ? s.split('').map(c => c + c).join('') : s.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => v / 255).map(c => c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
}
export function contrast(a, b){ const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
function mix(fg, bg, alpha){
  const p = h => { const s = String(h).replace('#', ''); const n = parseInt(s.slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const a = p(fg), b = p(bg); return '#' + a.map((v, i) => Math.round(v * alpha + b[i] * (1 - alpha)).toString(16).padStart(2, '0')).join('');
}
const boxOf = (e, laid) => { if (e.type === 'text' && laid) return {x: e.x, y: laid.y0 != null ? laid.y0 : e.y, w: Math.max(...(laid.lines || [{w: 0}]).map(l => l.w), 1), h: Math.max(laid.height || 0, 1)}; if (e.type === 'qr') return {x: e.x, y: e.y, w: e.size, h: e.size}; return {x: e.x, y: e.y, w: e.w, h: e.h}; };
const overlap = (a, b, pad) => { const p = pad || 0; return a.x < b.x + b.w - p && b.x < a.x + a.w - p && a.y < b.y + b.h - p && b.y < a.y + a.h - p; };
const label = e => ({headline: 'Headline', body: 'Body text', quote: 'Quotation', attribution: 'Quote attribution', stat: 'Statistic', statlabel: 'Statistic label', cta: 'Call to action', contact: 'Contact details', sources: 'Source note', subhead: 'Subheading', label: 'Label', tagline: 'Tagline', caption: 'Caption'})[e.role] || 'Text';

/* pages: composition; laid: renderPdf result; ctx: {format, unit, sel, brief, guide, assets (by id), allowed (numbers), copyText (written fields), channel} */
export function checkMaterial(pages, laid, ctx){
  const out = [];
  const add = (level, code, text, el) => { if (!out.some(x => x.code === code && x.text === text)) out.push({level, code, text, el: el || null}); };
  const print = ctx.format === 'letter';
  const minBody = print ? 8 : ctx.format === 'slide' ? 13 : 22;
  const tinyAt = print ? 6.5 : ctx.format === 'slide' ? 10 : 18;
  const G = ctx.guide;
  const palette = new Set([].concat(G.colors.core, G.colors.editorial, G.colors.support, G.colors.textOnLight || []).map(c => c.hex.toUpperCase()).concat(Object.values(G.directions).flatMap(d => Object.values(d.palette).concat(d.panels || [], d.overlays || [])).map(x => String(x).toUpperCase()), ['#E1F2FA', '#FDF0DC', '#F0E1EE', '#7A2E70', '#6E5A6C', '#55525C', '#F7F5EF', '#000000', '#166C96', '#3B2A3A', '#8A3880', '#7A4506', '#FFF4D6', '#E6F7F1', '#F4E9F3', '#E4F2FA', '#FDF1DF', '#FCE9FB', '#E3E1DC', '#1C1A22']));
  pages.forEach((p, pi) => {
    const L = new Map((laid[pi] || []).map(x => [x.id, x]));
    const pg = pages.length > 1 ? ' (page ' + (pi + 1) + ')' : '';
    const texts = p.els.filter(e => e.type === 'text');
    texts.forEach(e => {
      const l = L.get(e.id); if (!l) return;
      if (l.error) add('error', 'render', label(e) + pg + " couldn't be drawn: " + l.error, e.id);
      if (!l.fits) add('error', 'overflow', label(e) + pg + ' does not fit its space even at the smallest allowed size. Shorten it.', e.id);
      if (l.size < minBody && !['sources', 'caption', 'label'].includes(e.role)) add('warning', 'small', label(e) + pg + ' is set at ' + Math.round(l.size * 10) / 10 + (print ? ' pt' : ' px') + ', smaller than the ' + minBody + (print ? ' pt' : ' px') + ' minimum for easy reading.', e.id);
      if (l.size < tinyAt) add('error', 'tiny', label(e) + pg + ' is too small to read.', e.id);
      /* every word of the source text was laid out (catches dropped or duplicated words) */
      if (l.lines) {
        const norm = s => String(s || '').toUpperCase().replace(/\s+/g, '');
        const src = e.runs && e.runs.length ? e.runs.map(r => r.text).join('') : (e.text || '');
        const drawn = l.lines.map(x => x.segs.filter(s => !s.space).map(s => s.text).join('')).join('');
        if (norm(src) !== norm(drawn)) add('error', 'dropped', label(e) + pg + ' is missing words in the layout.', e.id);
      }
      /* contrast */
      const bgs = e.bgPhoto ? [mix(e.bg, '#FFFFFF', e.overlayOpacity || 0.85), mix(e.bg, '#000000', e.overlayOpacity || 0.85)] : [e.bg || p.bg || '#FFFFFF'];
      const large = print || ctx.format === 'slide' ? l.size >= 18 || (l.size >= 14 && (e.weight || 400) >= 700) : l.size >= 40 || (l.size >= 32 && (e.weight || 400) >= 700);
      const need = large ? 3 : 4.5;
      const colors = new Set([e.color || '#000000']); (e.runs || []).forEach(r => { if (r.color && !r.mark) colors.add(r.color); });
      colors.forEach(c => { const worst = Math.min(...bgs.map(b => contrast(c, b))); if (worst < need) add(worst < need * 0.75 ? 'error' : 'warning', 'contrast', label(e) + pg + ': text color ' + c + ' on ' + bgs[0] + ' has a contrast of ' + worst.toFixed(1) + ':1 (needs ' + need + ':1).', e.id); });
      (e.runs || []).filter(r => r.mark).forEach(r => { const c = contrast(r.color || '#000000', r.mark); if (c < 4.5) add('warning', 'contrast', 'Highlighted words' + pg + ': ' + (r.color || '#000000') + ' on ' + r.mark + ' is ' + c.toFixed(1) + ':1.', e.id); });
      /* inside the page and away from the edge */
      const b = boxOf(e, l);
      if (b.x < 0 || b.y < 0 || b.x + b.w > p.w + 0.5 || b.y + b.h > p.h + 0.5) add('error', 'clip', label(e) + pg + ' runs off the page.', e.id);
      else { const m = (print ? 18 : ctx.format === 'slide' ? 36 : 30); if (b.x < m || b.y < m - 6 || p.w - (b.x + b.w) < m - 4 || p.h - (b.y + b.h) < m - 10) add('warning', 'margin', label(e) + pg + ' sits very close to the edge (it may be trimmed in print).', e.id); }
      if (palette.size && !palette.has(String(e.color || '#000000').toUpperCase())) add('warning', 'color', label(e) + pg + ' uses ' + e.color + ', which is not in the ABG palette.', e.id);
    });
    /* overlapping text, and decoration over text */
    for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
      const a = boxOf(texts[i], L.get(texts[i].id)), c = boxOf(texts[j], L.get(texts[j].id));
      if (overlap(a, c, 1)) add('error', 'overlap', label(texts[i]) + ' and ' + label(texts[j]).toLowerCase() + pg + ' overlap.', texts[i].id);
    }
    /* text that straddles the edge of a colored panel (partly on it, partly off) */
    p.els.filter(e => (e.type === 'rect' || e.type === 'ellipse') && e.fill && e.w > 40 && e.h > 20).forEach(r => {
      texts.forEach(t => {
        const b = boxOf(t, L.get(t.id));
        if (!overlap(b, r, 2)) return;
        const inside = b.x >= r.x - 1 && b.y >= r.y - 1 && b.x + b.w <= r.x + r.w + 1 && b.y + b.h <= r.y + r.h + 1;
        if (!inside && String(t.bg || '').toUpperCase() !== String(r.fill).toUpperCase()) add('warning', 'straddle', label(t) + pg + ' runs across the edge of a colored panel.', t.id);
      });
    });
    p.els.filter(e => e.type === 'image' && e.decorative).forEach(d => { texts.forEach(t => { if (overlap(boxOf(d), boxOf(t, L.get(t.id)), 4)) add('warning', 'decor', 'A decoration' + pg + ' touches the ' + label(t).toLowerCase() + '.', t.id); }); });
    p.els.filter(e => e.type === 'image' && (e.role === 'photo' || e.role === 'portrait')).forEach(ph => {
      texts.forEach(t => { if (!t.bgPhoto && overlap(boxOf(ph), boxOf(t, L.get(t.id)), 2)) add('error', 'textonphoto', label(t) + pg + ' sits on a photo without an overlay.', t.id); });
      /* photo permission and resolution */
      const a = ph.assetId && ctx.assets ? ctx.assets.get(ph.assetId) : null;
      if (a) {
        if (a.identifiable && a.consent !== 'documented') add('error', 'consent', 'Photo "' + a.title + '" shows identifiable people without documented consent.', ph.id);
        if (!(a.permitted_uses || []).includes(ctx.channel)) add('error', 'permission', 'Photo "' + a.title + '" is not permitted for ' + ctx.channel + ' use.', ph.id);
        if (a.status !== 'active') add('error', 'asset', 'Photo "' + a.title + '" is ' + (a.status === 'needs_replacement' ? 'marked for replacement' : 'archived') + '.', ph.id);
        if (a.width && print) { const dpi = Math.min(a.width / (ph.w / 72), a.height / (ph.h / 72)); if (dpi < 100) add(dpi < 60 ? 'error' : 'warning', 'resolution', 'Photo "' + a.title + '" prints at about ' + Math.round(dpi) + ' dpi; 150 or more looks sharp.', ph.id); }
      }
    });
    p.els.filter(e => e.type === 'image' && e.role === 'logo').forEach(lg => { const a = ctx.logoSizes && ctx.logoSizes[lg.assetKey]; if (a && print) { const dpi = a.w / (lg.w / 72); if (dpi < 150) add('warning', 'logo', 'The logo file is ' + a.w + ' px wide, about ' + Math.round(dpi) + ' dpi at this size. Ask ABG for the vector logo for large print.', lg.id); } });
  });
  /* content accuracy */
  const sel = ctx.sel || {stats: [], quotes: []};
  pages.forEach(p => p.els.filter(e => e.type === 'text' && e.role === 'stat').forEach(e => { const i = +String(e.ref || '').replace(/\D/g, '') - 1; const s = sel.stats[i]; if (!s) add('error', 'stat', 'A statistic on the page has no source.', e.id); else if (String(e.text) !== String(s.value)) add('error', 'stat', 'Statistic "' + e.text + '" differs from its source value ' + s.value + '.', e.id); }));
  sel.stats.forEach(s => { if (!s.source) add('error', 'stat', 'Statistic ' + s.value + ' has no source.'); if (!s.period) add('warning', 'period', 'Statistic ' + s.value + ' (' + s.title + ') has no reporting period.'); if (s.conflict && !s.chosen) add('error', 'conflict', 'Statistic ' + s.value + ' (' + s.title + ') conflicts with another figure for the same thing. Choose one deliberately.'); if (s.conflict && s.chosen) add('warning', 'conflict', 'Statistic ' + s.value + ' (' + s.title + ', ' + s.source + (s.period ? ', ' + s.period : '') + ') was chosen over ' + (s.others || []).map(o => o.value + ' (' + o.source + (o.period ? ', ' + o.period : '') + ')').join(', ') + '. Make sure the reporting date is clear.'); if (s.verification === 'self_reported' && !/said|report|survey|told us|shared/i.test(s.label || '')) add('warning', 'selfreported', 'Statistic ' + s.value + ' is self-reported: the wording should present it as reported.'); if (s.origin === 'metric') add('warning', 'unapproved', 'Statistic ' + s.value + ' comes from program records that aren\'t approved in the Content Bank.'); if (s.review && s.review.due) add('warning', 'stale', 'Statistic ' + s.value + ' is past its Content Bank review date.'); });
  pages.forEach(p => p.els.filter(e => e.type === 'text' && e.role === 'quote').forEach(e => {
    const i = +String(e.ref || '').replace(/\D/g, '') - 1; const qt = sel.quotes[i];
    const shown = (e.runs || []).map(r => r.text).join('') || e.text || '';
    const clean = t => String(t || '').replace(/[“”"‘’']/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (!qt) add('error', 'quote', 'A quotation on the page has no approved source.', e.id);
    else if (clean(shown) !== clean(qt.text)) add('error', 'quote', 'The quotation from ' + qt.speaker + ' differs from the approved wording.', e.id);
  }));
  sel.quotes.forEach(qt => { if (!qt.speaker) add('error', 'attribution', 'A quotation has no attribution.'); if (qt.minor && ctx.channel === 'online') add('warning', 'minor', 'The quotation from ' + qt.speaker + ' (' + (qt.descriptor || 'a young person') + ') is from a minor: confirm guardian consent covers online use.'); });
  /* written text: numbers, banned phrases */
  const written = ctx.copyText || [];
  written.forEach(([field, text]) => {
    const bad = badNumbers(text, ctx.allowed || new Set());
    if (bad.length) add('error', 'number', field + ': ' + bad.join(', ') + " isn't in the selected sources. Remove it or select the statistic it comes from.");
    (G.voice.avoid || []).forEach(w => { if (new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(text)) add('warning', 'voice', field + ' uses "' + w + '", which ABG avoids.'); });
  });
  /* contact details */
  const c = G.contact || {};
  pages.forEach(p => p.els.filter(e => e.type === 'text' && e.role === 'contact').forEach(e => { const t = String(e.text || ''); const parts = t.split(/·|\n/).map(x => x.trim()).filter(Boolean); parts.forEach(x => { if (![c.websiteLabel, c.website, c.email, c.instagram].includes(x)) add('error', 'contact', 'Contact detail "' + x + '" doesn\'t match the brand guide.', e.id); }); }));
  pages.forEach(p => p.els.filter(e => e.type === 'qr').forEach(e => { if (![c.website, c.donateUrl, c.documentaryUrl].includes(e.url)) add('warning', 'qr', 'The QR code points to ' + e.url + ', which isn\'t one of the brand guide links.', e.id); }));
  /* audience */
  if (ctx.brief && ctx.channel === 'online') pages.forEach(p => p.els.filter(e => e.type === 'text' && /budget/i.test(e.text || '')).forEach(e => add('error', 'financial', 'Budget figures appear in an online material.', e.id)));
  if (c.donateUrl && /qrco\.de|bit\.ly/.test(c.donateUrl) && pages.some(p => p.els.some(e => e.type === 'qr' && e.url === c.donateUrl))) add('warning', 'qrlink', 'The donate QR code uses a short link from a QR-code service. Confirm where it leads, or replace it with ABG\'s own donation page in the brand guide.');
  return out;
}

/* decode the QR codes from the rendered page image (jsQR) */
export async function verifyQrCodes(pages, pngs){
  const out = [];
  let jsQR; try { jsQR = (await import('jsqr')).default; } catch (e) { return [{level: 'warning', code: 'qrcheck', text: 'The QR code check could not run.'}]; }
  for (let pi = 0; pi < pages.length; pi++) {
    const qrs = pages[pi].els.filter(e => e.type === 'qr'); if (!qrs.length || !pngs[pi]) continue;
    const bmp = await createImageBitmap(pngs[pi]); const sc = bmp.width / pages[pi].w;
    for (const e of qrs) {
      const pad = e.size * 0.1, x = Math.max(0, (e.x - pad) * sc), y = Math.max(0, (e.y - pad) * sc), w = (e.size + 2 * pad) * sc, h = w;
      const cv = new OffscreenCanvas(Math.ceil(w), Math.ceil(h)); const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bmp, x, y, w, h, 0, 0, cv.width, cv.height);
      const d = g.getImageData(0, 0, cv.width, cv.height); const r = jsQR(d.data, d.width, d.height);
      if (!r) out.push({level: 'error', code: 'qr', text: 'A QR code' + (pages.length > 1 ? ' on page ' + (pi + 1) : '') + " couldn't be read.", el: e.id});
      else if (r.data !== e.url) out.push({level: 'error', code: 'qr', text: 'A QR code reads ' + r.data + ' instead of ' + e.url + '.', el: e.id});
    }
  }
  return out;
}
