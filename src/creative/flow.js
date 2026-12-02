/* Flexible templates for the Impact Report, Partnership Packet and Slide Deck.
 * Letters: each planned section is a heading plus measured blocks (paragraph, statistics row, statistics table, chart,
 * story, quotation, project, values, offerings, numbered steps, list, contact panel, closing, draft placeholder). Blocks
 * flow down the page and onto new pages; a heading always stays with what follows it. Decks: one slide per layout.
 * Everything placed comes from the content object: nothing is invented here. */
import { T, logo, decor, photoEl, block, contactLine, quoteRuns, q } from './compose.js';
import { PALETTE_KEYS, templateSettings, catById } from './categories.js';
import { TITLES, PLACEHOLDER_TEXT } from './plan.js';

const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const onColor = bg => (1.05 / (lum(bg) + 0.05)) >= ((lum(bg) + 0.05) / (lum('#1C1A22') + 0.05)) ? '#FFFFFF' : '#1C1A22';
const INK = '#1C1A22', MUTED = '#55525C', LINE = '#E3E1DC', CREAM = '#FFFCE8', MINT = '#A5D1C7', PLUM = '#945C8D', PLUM_INK = '#3B2A3A';
/* move a block's elements down to where it lands */
const shift = (els, dy) => els.map(e => { const c = Object.assign({}, e); if (c.type === 'line') { c.y1 += dy; c.y2 += dy; } else c.y += dy; return c; });
const bar = (id, x, y, w, h, fill) => ({type: 'rect', id, role: 'decor', x, y, w, h, fill, slant: true});
const titleOf = (C, id) => (C.copy.sectionTitles || {})[id] || TITLES[id] || id;
const lineW = (ts, el) => { const l = ts.layout(el); return Math.max(0, ...l.lines.map(x => x.w)); };

function theme(ctx){
  const ts = templateSettings(ctx.G, ctx.C.layout);
  const [acc, accInk, tint] = PALETTE_KEYS[ts.accent] || PALETTE_KEYS.turquoise;
  return {acc, accInk, tint, ts, cover: ts.cover || 'photo'};
}

/* ===================== letters ===================== */
export function flowDoc(ctx){
  const {C, G, fmt, id, ts} = ctx;
  const th = theme(ctx);
  const W = fmt.w, H = fmt.h, M = 50, CW = W - 2 * M, TOP = 56, BOTTOM = H - 56;
  const pages = []; let page = null; let y = 0;
  const footer = (pg, n) => { pg.els.push({type: 'line', id: id('footline'), role: 'decor', x1: M, y1: H - 38, x2: W - M, y2: H - 38, color: LINE, width: 0.75}); pg.els.push(T({id: id('footer'), role: 'label', x: M, y: H - 32, w: CW - 60, h: 12, text: 'Arts Bridging the Gap  ·  ' + (C.kicker || catById(C.layout).label), font: 'poppins', weight: 600, size: 7, color: MUTED, upper: true, bg: '#FFFFFF', maxLines: 1, letterSpacing: 0.4})); pg.els.push(T({id: id('pageno'), role: 'label', x: W - M - 40, y: H - 32, w: 40, h: 12, text: String(n), font: 'poppins', weight: 600, size: 7, color: MUTED, align: 'right', bg: '#FFFFFF', maxLines: 1})); };
  const newPage = () => { page = {w: W, h: H, bg: '#FFFFFF', els: []}; pages.push(page); y = TOP; };
  const placeGroup = (blocks, gapAfter) => {
    const first = blocks[0]; if (!first) return;
    let lead = first.h; if (first.keep && blocks[1]) { lead += blocks[1].h; if (blocks[1].h < 70 && blocks[2]) lead += Math.min(blocks[2].h, BOTTOM - TOP - lead); }
    if (y + lead > BOTTOM && y > TOP + 1) newPage();
    blocks.forEach((b, i) => { if (i > 0 && y + b.h > BOTTOM && y > TOP + 1) newPage(); page.els.push(...shift(b.els, y)); y += b.h; });
    y += gapAfter == null ? 22 : gapAfter;
  };
  /* ---------- blocks (measured at y = 0) ---------- */
  const heading = (sid, text) => {
    const el = T({id: id('heading'), role: 'heading', x: M, y: 0, w: CW, text, font: 'anton', weight: 400, size: 22, minSize: 18, color: INK, upper: true, lineHeight: 1.05, bg: '#FFFFFF', maxLines: 2});
    el.h = ts.heightOf(el) + 1;
    const bw = Math.min(CW, lineW(ts, el) + 4);
    return {h: el.h + 18, keep: true, els: [el, bar(id('bar'), M, el.h + 5, bw, 6, th.acc)]};
  };
  const para = (text, ref, opts) => { const o = opts || {}; const el = block(ctx, M + (o.indent || 0), 0, (o.w || CW) - (o.indent || 0), {id: id('body'), role: 'body', ref, text, font: 'poppins', weight: o.weight || 400, size: o.size || 10, minSize: 9, color: o.color || INK, lineHeight: 1.5, bg: o.bg || '#FFFFFF'}); return {h: el.h + (o.gap == null ? 8 : o.gap), els: [el]}; };
  const statsRow = stats => {
    const list = stats.slice(0, 4); const n = list.length; if (!n) return null; const gap = 12; const w = (CW - gap * (n - 1)) / n;
    const labs = list.map((s, i) => block(ctx, M + i * (w + gap) + 12, 52, w - 24, {id: id('statlabel'), role: 'statlabel', ref: s.ref, text: s.label, font: 'poppins', weight: 400, size: 8.5, minSize: 8, color: INK, lineHeight: 1.3, bg: th.tint, maxLines: 5}));
    const h = 52 + Math.max(...labs.map(l => l.h)) + 14;
    const els = [];
    list.forEach((s, i) => { const x = M + i * (w + gap); els.push({type: 'rect', id: id('statpanel'), role: 'panel', x, y: 0, w, h, fill: th.tint, radius: 6}); els.push(T({id: id('stat'), role: 'stat', ref: s.ref, x: x + 12, y: 12, w: w - 24, h: 38, text: s.value, font: 'anton', weight: 400, size: 32, minSize: 20, color: th.accInk, bg: th.tint, maxLines: 1})); els.push(labs[i]); });
    return {h: h + 6, els};
  };
  const statsTable = stats => {
    const els = []; let yy = 0;
    els.push({type: 'line', id: id('rule'), role: 'decor', x1: M, y1: 0, x2: W - M, y2: 0, color: INK, width: 1});
    stats.forEach(s => {
      const lab = block(ctx, M + 110, yy + 9, CW - 110, {id: id('statlabel'), role: 'statlabel', ref: s.ref, text: s.label, font: 'poppins', weight: 600, size: 9.5, minSize: 8.5, color: INK, lineHeight: 1.3, bg: '#FFFFFF', maxLines: 3});
      const src = block(ctx, M + 110, yy + 9 + lab.h + 2, CW - 110, {id: id('statsource'), role: 'sources', ref: s.ref, text: s.source + (s.period ? ' · ' + s.period : '') + (s.verification === 'self_reported' ? ' · self-reported' : ''), font: 'poppins', weight: 400, size: 7.5, minSize: 7, color: MUTED, lineHeight: 1.3, bg: '#FFFFFF', maxLines: 2});
      const rh = Math.max(36, lab.h + src.h + 22);
      els.push(T({id: id('stat'), role: 'stat', ref: s.ref, x: M, y: yy + 8, w: 100, h: 26, text: s.value, font: 'anton', weight: 400, size: 22, minSize: 14, color: th.accInk, bg: '#FFFFFF', maxLines: 1}), lab, src);
      yy += rh; els.push({type: 'line', id: id('rule'), role: 'decor', x1: M, y1: yy, x2: W - M, y2: yy, color: LINE, width: 0.75});
    });
    return {h: yy + 10, els};
  };
  const chart = (rows, label) => {
    const els = []; const max = Math.max(...rows.map(r => r.students)); const lw = 170, bw = CW - lw - 50; let yy = 0;
    rows.slice(0, 8).forEach(r => {
      els.push(T({id: id('chartlabel'), role: 'label', x: M, y: yy + 3, w: lw - 10, h: 14, text: r.program, font: 'poppins', weight: 600, size: 8.5, minSize: 7.5, color: INK, bg: '#FFFFFF', maxLines: 1}));
      const w = Math.max(4, bw * r.students / max);
      els.push({type: 'rect', id: id('chartbar'), role: 'chart', x: M + lw, y: yy + 2, w, h: 14, fill: th.acc, radius: 2});
      els.push(T({id: id('chartvalue'), role: 'label', x: M + lw + w + 6, y: yy + 3, w: 44, h: 14, text: String(r.students), font: 'anton', weight: 400, size: 10, color: th.accInk, bg: '#FFFFFF', maxLines: 1}));
      yy += 22;
    });
    els.push(T({id: id('chartnote'), role: 'sources', x: M, y: yy + 2, w: CW, h: 12, text: 'Young people featured in documented stories, by program. ABG Impact Journal, ' + label + '. Counted once per program.', font: 'poppins', weight: 400, size: 7.5, color: MUTED, bg: '#FFFFFF', maxLines: 1}));
    return {h: yy + 22, els};
  };
  const quoteBlk = (qt, w0, x0) => {
    const x = x0 == null ? M : x0, w = w0 || CW;
    const qe = block(ctx, x + 16, 0, w - 16, {id: id('quote'), role: 'quote', ref: qt.ref, runs: quoteRuns(q(qt.text), qt.highlights, {}, {color: th.accInk}), font: 'poppins', weight: 600, size: 12.5, minSize: 10, color: INK, lineHeight: 1.4, bg: '#FFFFFF', maxLines: 9});
    const at = block(ctx, x + 16, qe.h + 6, w - 16, {id: id('attr'), role: 'attribution', ref: qt.ref, text: '– ' + qt.speaker + (qt.descriptor ? ', ' + qt.descriptor : ''), font: 'poppins', weight: 400, size: 8.5, minSize: 8, color: MUTED, bg: '#FFFFFF', maxLines: 2});
    const h = qe.h + 6 + at.h;
    return {h: h + 12, els: [{type: 'rect', id: id('qbar'), role: 'decor', x, y: 2, w: 4, h: h - 2, fill: th.acc}, qe, at]};
  };
  const storyBlk = (st, ph, qt) => {
    const els = []; const pw = ph ? 196 : 0; const tx = M + (ph ? pw + 18 : 0); const tw = CW - (ph ? pw + 18 : 0);
    const title = block(ctx, tx, 0, tw, {id: id('storytitle'), role: 'subhead', ref: st.ref, text: st.title, font: 'poppins', weight: 700, size: 12.5, minSize: 11, color: INK, lineHeight: 1.25, bg: '#FFFFFF', maxLines: 2});
    const body = block(ctx, tx, title.h + 6, tw, {id: id('story'), role: 'body', ref: st.ref, text: st.body, font: 'poppins', weight: 400, size: 10, minSize: 9, color: INK, lineHeight: 1.5, bg: '#FFFFFF'});
    els.push(title, body);
    let h = title.h + 6 + body.h;
    if (ph) { const phh = Math.max(150, Math.min(220, h)); els.push(...photoEl(ctx, ph, M, 2, pw, phh, {radius: 6})); h = Math.max(h, phh + 2); }
    if (qt) { const qb = quoteBlk(qt); els.push(...shift(qb.els, h + 12)); h += 12 + qb.h - 12; }
    return {h: h + 14, els};
  };
  const projectBlk = (p, wide) => {
    const els = []; let h = 0;
    const facts = [p.artist ? 'Artist: ' + p.artist : '', p.year ? String(p.year) : '', p.location || '', p.size || '', p.partner ? 'Partner: ' + p.partner : ''].filter(Boolean).join('  ·  ');
    if (p.photo && wide) { els.push(...photoEl(ctx, p.photo, M, 0, CW, 210, {radius: 6, focus: {x: 0.5, y: 0.5}})); h = 222; }
    const tx = p.photo && !wide ? M + 230 : M, tw = p.photo && !wide ? CW - 230 : CW;
    const name = block(ctx, tx, h, tw, {id: id('projname'), role: 'subhead', ref: p.ref, text: p.name, font: 'anton', weight: 400, size: 17, minSize: 14, color: INK, upper: true, lineHeight: 1.1, bg: '#FFFFFF', maxLines: 2});
    els.push(name); let ty = h + name.h + 4;
    if (facts) { const f = block(ctx, tx, ty, tw, {id: id('projfacts'), role: 'label', ref: p.ref, text: facts, font: 'poppins', weight: 600, size: 8, minSize: 7.5, color: th.accInk, lineHeight: 1.35, bg: '#FFFFFF', maxLines: 3}); els.push(f); ty += f.h + 6; }
    if (p.description) { const d = block(ctx, tx, ty, tw, {id: id('projdesc'), role: 'body', ref: p.ref, text: p.description, font: 'poppins', weight: 400, size: 9.5, minSize: 8.5, color: INK, lineHeight: 1.45, bg: '#FFFFFF', maxLines: wide ? 6 : 8}); els.push(d); ty += d.h; }
    if (p.showBudget && p.budget) { const b = block(ctx, tx, ty + 4, tw, {id: id('projbudget'), role: 'label', ref: p.ref, text: 'Budget: ' + p.budget, font: 'poppins', weight: 600, size: 8.5, color: INK, bg: '#FFFFFF', maxLines: 1}); els.push(b); ty += b.h + 4; }
    if (p.photo && !wide) { els.push(...photoEl(ctx, p.photo, M, 2, 212, Math.max(150, Math.min(200, ty)), {radius: 6, focus: {x: 0.5, y: 0.5}})); ty = Math.max(ty, Math.max(150, Math.min(200, ty)) + 2); }
    return {h: ty + 18, els};
  };
  /* two approved photos side by side, captioned with their recorded titles (never paired with a person's story) */
  const photoStrip = list => {
    const ps = list.filter(Boolean).slice(0, 2); if (!ps.length) return null;
    const gap = 14, w = (CW - gap * (ps.length - 1)) / ps.length, ph = ps.length === 1 ? 230 : 170; const els = []; let h = ph;
    ps.forEach((p, i) => { const x = M + i * (w + gap); els.push(...photoEl(ctx, p, x, 0, w, ph, {radius: 6})); const c = block(ctx, x, ph + 5, w, {id: id('caption'), role: 'caption', ref: p.ref, text: p.alt || '', font: 'poppins', weight: 400, size: 7.5, minSize: 7, color: MUTED, bg: '#FFFFFF', maxLines: 2}); els.push(c); h = Math.max(h, ph + 5 + c.h); });
    return {h: h + 14, els};
  };
  const valuesBlk = () => {
    const vals = (G.voice.values || []).slice(0, 3); if (!vals.length) return null;
    const gap = 16, w = (CW - gap * (vals.length - 1)) / vals.length; const els = []; let h = 0;
    vals.forEach((v, i) => { const x = M + i * (w + gap); const ic = ctx.A(v.icon); if (ic) els.push({type: 'image', id: id('valueicon'), role: 'icon', decorative: true, src: ic.src, assetKey: ic.key, x, y: 0, w: 46, h: 46 * ic.h / ic.w, fit: 'contain'});
      const t = block(ctx, x, 54, w, {id: id('valuetitle'), role: 'subhead', text: v.title, font: 'poppins', weight: 700, size: 10, minSize: 9, color: INK, lineHeight: 1.25, bg: '#FFFFFF', maxLines: 2});
      const b = block(ctx, x, 54 + t.h + 4, w, {id: id('valuetext'), role: 'body', text: v.text, font: 'poppins', weight: 400, size: 8.5, minSize: 8, color: INK, lineHeight: 1.4, bg: '#FFFFFF', maxLines: 8});
      els.push(t, b); h = Math.max(h, 54 + t.h + 4 + b.h); });
    return {h: h + 12, els};
  };
  const missionBlk = () => { const el = block(ctx, M, 0, CW, {id: id('mission'), role: 'body', text: G.voice.mission, font: 'lilita', weight: 400, size: 13.5, minSize: 12, color: INK, lineHeight: 1.3, bg: '#FFFFFF'}); return {h: el.h + 16, els: [el]}; };
  const offeringsBlk = () => {
    const list = (G.disciplines || []).slice(0, 8); if (!list.length) return null;
    const cols = 4, gap = 12, w = (CW - gap * (cols - 1)) / cols; const els = []; let h = 0;
    list.forEach((d, i) => { const x = M + (i % cols) * (w + gap), yy = Math.floor(i / cols) * 74; const ic = ctx.A(d.icon); if (ic) els.push({type: 'image', id: id('discicon'), role: 'icon', decorative: true, src: ic.src, assetKey: ic.key, x, y: yy, w: 40, h: 40 * ic.h / ic.w, fit: 'contain'}); els.push(T({id: id('disclabel'), role: 'label', x: x + 48, y: yy + 12, w: w - 48, h: 30, text: d.label, font: 'poppins', weight: 600, size: 9, minSize: 8, color: INK, bg: '#FFFFFF', maxLines: 2, lineHeight: 1.2})); h = Math.max(h, yy + 58); });
    return {h: h + 6, els};
  };
  const stepsBlk = (items, numbered) => {
    const els = []; let yy = 0;
    items.forEach((it, i) => {
      if (numbered) { els.push({type: 'ellipse', id: id('stepdot'), role: 'decor', x: M, y: yy, w: 24, h: 24, fill: th.acc}); els.push(T({id: id('stepno'), role: 'label', x: M, y: yy + 5, w: 24, h: 14, text: String(i + 1), font: 'anton', weight: 400, size: 11, color: onColor(th.acc), align: 'center', bg: th.acc, maxLines: 1})); }
      else els.push(bar(id('bullet'), M, yy + 6, 10, 10, th.acc));
      const tx = M + (numbered ? 36 : 22), tw = CW - (numbered ? 36 : 22);
      const t = it.title ? block(ctx, tx, yy + (numbered ? 3 : 1), tw, {id: id('steptitle'), role: 'subhead', text: it.title, font: 'poppins', weight: 700, size: 10.5, minSize: 9.5, color: INK, lineHeight: 1.25, bg: '#FFFFFF', maxLines: 2}) : null;
      const b = it.body ? block(ctx, tx, yy + (numbered ? 3 : 1) + (t ? t.h + 2 : 0), tw, {id: id('stepbody'), role: 'body', text: it.body, font: 'poppins', weight: 400, size: 9.5, minSize: 8.5, color: INK, lineHeight: 1.45, bg: '#FFFFFF'}) : null;
      if (t) els.push(t); if (b) els.push(b);
      yy += Math.max(numbered ? 28 : 16, (t ? t.h + 2 : 0) + (b ? b.h : 0) + 4) + 10;
    });
    return {h: yy + 4, els};
  };
  const placeholderBlk = text => {
    const tb = block(ctx, M + 16, 34, CW - 32, {id: id('placeholdertext'), role: 'placeholder', text, font: 'poppins', weight: 400, size: 9.5, minSize: 9, color: INK, lineHeight: 1.45, bg: '#FFF4D6'});
    const h = 34 + tb.h + 16;
    return {h: h + 10, els: [{type: 'rect', id: id('placeholder'), role: 'placeholder', x: M, y: 0, w: CW, h, fill: '#FFF4D6', stroke: '#9A5708', strokeWidth: 1, radius: 6}, T({id: id('placeholderlabel'), role: 'placeholder', x: M + 16, y: 14, w: CW - 32, h: 14, text: 'Draft placeholder: staff input needed', font: 'poppins', weight: 700, size: 9, color: '#7A4506', upper: true, bg: '#FFF4D6', maxLines: 1}), tb]};
  };
  const ctaPanel = (text, url) => {
    const qr = url ? 92 : 0; const tw = CW - 40 - (qr ? qr + 24 : 0);
    const t = block(ctx, M + 20, 20, tw, {id: id('cta'), role: 'cta', text: text || '', font: 'poppins', weight: 700, size: 13, minSize: 11, color: INK, lineHeight: 1.3, bg: th.tint, maxLines: 4});
    const c = block(ctx, M + 20, 20 + t.h + 10, tw, {id: id('contact'), role: 'contact', text: [(G.contact || {}).websiteLabel, (G.contact || {}).email, (G.contact || {}).instagram].filter(Boolean).join('\n'), font: 'poppins', weight: 600, size: 9.5, color: INK, lineHeight: 1.45, bg: th.tint});
    const h = Math.max(20 + t.h + 10 + c.h + 20, qr ? qr + 40 : 0);
    const els = [{type: 'rect', id: id('ctapanel'), role: 'panel', x: M, y: 0, w: CW, h, fill: th.tint, radius: 8}, t, c];
    if (url) els.push({type: 'qr', id: id('qr'), role: 'qr', url, x: W - M - 20 - qr, y: (h - qr) / 2, size: qr, fg: INK, bg: '#FFFFFF'});
    return {h: h + 14, els};
  };
  const closingBlk = () => {
    const els = []; const t = T({id: id('thanks'), role: 'heading', x: M, y: 0, w: CW * 0.6, h: 46, text: titleOf(C, C.layout === 'partnership_packet' ? 'next_steps' : 'closing'), font: 'anton', weight: 400, size: 38, minSize: 26, color: INK, upper: true, bg: '#FFFFFF', maxLines: 1});
    els.push(t, bar(id('bar'), M, 50, Math.min(CW * 0.6, lineW(ts, t) + 4), 7, th.acc)); let h = 70;
    const line = C.copy.closing || C.copy.nextSteps; if (line) { const b = block(ctx, M, h, CW, {id: id('closing'), role: 'body', text: line, font: 'poppins', weight: 400, size: 10.5, minSize: 9.5, color: INK, lineHeight: 1.5, bg: '#FFFFFF'}); els.push(b); h += b.h + 14; }
    const cp = ctaPanel(C.cta && C.cta.text, C.cta && C.cta.url); els.push(...shift(cp.els, h)); h += cp.h;
    const tag = (G.voice.taglines || [])[1] || (G.voice.taglines || [])[0];
    if (tag) { const tg = block(ctx, M, h + 4, CW - 130, {id: id('tagline'), role: 'body', text: tag, font: 'lilita', weight: 400, size: 15, minSize: 12, color: th.accInk, bg: '#FFFFFF', maxLines: 2}); els.push(tg); }
    els.push(...shift(logo(ctx, W - M - 110, 0, 52), h)); h += 62;
    return {h, els};
  };

  /* ---------- cover / first-page header ---------- */
  const plan = C.plan || [];
  const hasCover = plan.some(p => p.id === 'cover');
  const photos = (C.photos || []).slice(); let pi = 0; const nextPhoto = () => photos.length ? photos[pi++ % photos.length] : null;
  if (hasCover) {
    const pg = {w: W, h: H, bg: '#FFFFFF', els: []}; pages.push(pg);
    let style = th.cover; const ph = photos[0] || null; if (style === 'photo' && !ph) style = 'type';
    if (ph) pi = 1;
    const kick = (C.kicker || catById(C.layout).label) + (C.period ? '  ·  ' + C.period : '');
    if (style === 'photo') {
      pg.els.push(...photoEl(ctx, ph, 0, 0, W, 470));
      pg.els.push({type: 'rect', id: id('coverband'), role: 'panel', x: 0, y: 470, w: W, h: H - 470, fill: '#FFFFFF'});
      pg.els.push(T({id: id('kicker'), role: 'label', x: M, y: 500, w: CW, h: 14, text: kick, font: 'poppins', weight: 700, size: 9, color: th.accInk, upper: true, bg: '#FFFFFF', maxLines: 1, letterSpacing: 0.6}));
      const t = T({id: id('headline'), role: 'headline', x: M, y: 522, w: CW, h: 150, text: C.headline, font: 'anton', weight: 400, size: 50, minSize: 30, color: INK, upper: true, lineHeight: 1.0, bg: '#FFFFFF', maxLines: 3});
      const lt = ts.layout(t); t.h = lt.height + 2; pg.els.push(t);
      pg.els.push(bar(id('bar'), M, 522 + t.h + 8, Math.min(CW, Math.max(...lt.lines.map(x => x.w)) + 4), 9, th.acc));
      if (C.forLine) pg.els.push(T({id: id('forline'), role: 'body', x: M, y: 522 + t.h + 30, w: CW - 140, h: 30, text: C.forLine, font: 'poppins', weight: 400, size: 11, color: INK, bg: '#FFFFFF', maxLines: 2}));
      pg.els.push(...logo(ctx, W - M - 118, H - 50 - 56, 56));
    } else if (style === 'editorial') {
      pg.bg = CREAM;
      pg.els.push({type: 'rect', id: id('coverband'), role: 'panel', x: 0, y: 0, w: W, h: 430, fill: MINT});
      pg.els.push(T({id: id('kicker'), role: 'label', x: M, y: 60, w: CW, h: 14, text: kick, font: 'poppins', weight: 700, size: 9, color: PLUM_INK, upper: true, bg: MINT, maxLines: 1, letterSpacing: 0.6}));
      pg.els.push(T({id: id('headline'), role: 'headline', x: M, y: 90, w: ph ? CW * 0.58 : CW, h: 310, text: C.headline, font: 'anton', weight: 400, size: 54, minSize: 30, color: PLUM_INK, upper: true, lineHeight: 0.98, valign: 'bottom', bg: MINT, maxLines: 5}));
      if (ph) pg.els.push(...photoEl(ctx, ph, M + CW * 0.62, 90, CW * 0.38, 400, {radius: 4}));
      if (C.intro) pg.els.push(block(ctx, M, 470, ph ? CW * 0.58 : CW, {id: id('intro'), role: 'body', text: C.intro, font: 'poppins', weight: 400, size: 11, minSize: 9.5, color: PLUM_INK, lineHeight: 1.5, bg: CREAM, maxLines: 8}));
      if (C.forLine) pg.els.push(T({id: id('forline'), role: 'label', x: M, y: H - 120, w: CW - 150, h: 28, text: C.forLine, font: 'poppins', weight: 600, size: 9.5, color: PLUM_INK, bg: CREAM, maxLines: 2}));
      pg.els.push(...logo(ctx, W - M - 118, H - 50 - 56, 56));
    } else {
      const t = T({id: id('headline'), role: 'headline', x: M, y: 150, w: CW, h: 330, text: C.headline, font: 'anton', weight: 400, size: 62, minSize: 34, color: INK, upper: true, lineHeight: 1.0, bg: '#FFFFFF', maxLines: 5});
      const lt = ts.layout(t); t.h = lt.height + 2; pg.els.push(t);
      [PALETTE_KEYS.turquoise[0], PALETTE_KEYS.purple[0], PALETTE_KEYS.blue[0]].forEach((c, i) => pg.els.push(bar(id('bar'), M, 150 + t.h + 14 + i * 18, (CW * 0.8) - i * 70, 10, c)));
      pg.els.push(T({id: id('kicker'), role: 'label', x: M, y: 110, w: CW, h: 14, text: kick, font: 'poppins', weight: 700, size: 9, color: th.accInk, upper: true, bg: '#FFFFFF', maxLines: 1, letterSpacing: 0.6}));
      if (C.forLine) pg.els.push(T({id: id('forline'), role: 'body', x: M, y: 150 + t.h + 80, w: CW, h: 30, text: C.forLine, font: 'poppins', weight: 400, size: 11, color: INK, bg: '#FFFFFF', maxLines: 2}));
      const vals = (G.voice.values || []).slice(0, 3); vals.forEach((v, i) => { const ic = ctx.A(v.icon); if (ic) pg.els.push({type: 'image', id: id('valueicon'), role: 'icon', decorative: true, src: ic.src, assetKey: ic.key, x: M + i * 70, y: H - 130, w: 52, h: 52 * ic.h / ic.w, fit: 'contain'}); });
      pg.els.push(...logo(ctx, W - M - 118, H - 50 - 56, 56));
    }
    newPage();
  } else {
    newPage();
    page.els.push(...logo(ctx, M, 28, 44));
    page.els.push(T({id: id('kicker'), role: 'label', x: W - M - 280, y: 40, w: 280, h: 24, text: (C.kicker || catById(C.layout).label) + (C.period ? '  ·  ' + C.period : ''), font: 'poppins', weight: 700, size: 8, minSize: 7, color: th.accInk, upper: true, align: 'right', bg: '#FFFFFF', maxLines: 2, letterSpacing: 0.4}));
    const t = T({id: id('headline'), role: 'headline', x: M, y: 96, w: CW, text: C.headline, font: 'anton', weight: 400, size: 36, minSize: 24, color: INK, upper: true, lineHeight: 1.0, bg: '#FFFFFF', maxLines: 3});
    const lt = ts.layout(t); t.h = lt.height + 2; page.els.push(t);
    page.els.push(bar(id('bar'), M, 96 + t.h + 7, Math.min(CW, Math.max(...lt.lines.map(x => x.w)) + 4), 8, th.acc));
    y = 96 + t.h + 30;
    if (C.forLine) { const f = block(ctx, M, y, CW, {id: id('forline'), role: 'body', text: C.forLine, font: 'poppins', weight: 400, size: 10, color: MUTED, bg: '#FFFFFF', maxLines: 2}); page.els.push(f); y += f.h + 14; }
  }

  /* ---------- sections ---------- */
  const used = {stories: 0, quotes: 0};
  const quotes = (C.quotes || []).slice();
  const takeQuote = () => quotes.length ? quotes.shift() : null;
  plan.forEach(sec => {
    const id_ = sec.id; if (id_ === 'cover') return;
    const head = heading(id_, titleOf(C, id_));
    const g = [head];
    const add = b => { if (b) g.push(b); };
    switch (id_) {
      case 'executive_summary': add(para(C.copy.summary, 'summary', {size: 11})); break;
      case 'intro': add(para(C.copy.intro || C.intro, 'intro', {size: 11})); if ((ctx.o.pages || 1) >= 3) add(photoStrip([nextPhoto(), nextPhoto()])); break;
      case 'mission': add(missionBlk()); add(valuesBlk()); break;
      case 'highlights': add(statsRow(C.stats)); if ((ctx.o.pages || 1) >= 2) add(photoStrip([nextPhoto(), nextPhoto()])); break;
      case 'impact': if (C.copy.impact) add(para(C.copy.impact, 'impact')); add(statsRow(C.stats)); break;
      case 'outcomes': (C.copy.outcomes || []).forEach(t => add(para(t, 'outcomes'))); if (!(C.copy.outcomes || []).length) add(statsRow(C.stats.slice(0, 3))); break;
      case 'stats_summary': add(statsTable(C.stats)); break;
      case 'data_viz': add(chart(C.byProgram || [], C.byProgramLabel || '')); break;
      case 'stories': {
        const list = C.storiesFull || [];
        if (list.length) list.forEach((st, i) => add(storyBlk(st, null, i === 0 ? takeQuote() : null)));
        else { const qt = takeQuote(); if (qt) add(quoteBlk(qt)); const q2 = takeQuote(); if (q2) add(quoteBlk(q2)); }
        break; }
      case 'testimonials': { const qt = takeQuote(); if (qt) add(quoteBlk(qt)); const q2 = takeQuote(); if (q2) add(quoteBlk(q2)); if (g.length === 1) return; break; }
      case 'projects': if (C.copy.projectsIntro) add(para(C.copy.projectsIntro, 'projects')); (C.projects || []).forEach((p, i) => add(projectBlk(p, i === 0 && (C.projects || []).length === 1))); break;
      case 'partnerships': if (C.copy.partnerships) add(para(C.copy.partnerships, 'partnerships')); add(para((C.partners || []).join('  ·  '), 'partners', {weight: 600, size: 9.5})); break;
      case 'future': add(para(C.copy.future, 'future')); break;
      case 'offerings': if (C.copy.offeringsIntro) add(para(C.copy.offeringsIntro, 'offerings')); add(offeringsBlk()); break;
      case 'opportunities': if (sec.placeholder) add(placeholderBlk(PLACEHOLDER_TEXT.opportunities)); else add(stepsBlk(C.copy.opportunities || [], false)); break;
      case 'benefits': add(stepsBlk((C.copy.benefits || []).map(b => ({title: '', body: b})), false)); break;
      case 'process': add(stepsBlk(C.copy.process || [], true)); break;
      case 'closing': case 'next_steps': placeGroup([closingBlk()], 0); return;
      default: return;
    }
    if (g.length > 1) placeGroup(g);
  });
  /* footers and page numbers (not on the cover) */
  pages.forEach((pg, i) => { if (!(hasCover && i === 0)) footer(pg, i + 1); });
  return pages;
}

/* ===================== slide deck ===================== */
const deckStyle = (ctx, th) => {
  const d = ctx.dir;
  if (d === 'promo') return {bg: '#FFFFFF', alt: th.tint, ink: INK, head: INK, hf: 'anton', bf: 'poppins', acc: th.acc, accInk: th.accInk};
  if (d === 'donor') return {bg: '#FFFFFF', alt: '#F7F5EF', ink: INK, head: INK, hf: 'anton', bf: 'poppins', acc: th.acc, accInk: th.accInk};
  if (d === 'story') return {bg: '#1C1A22', alt: '#A74A9B', ink: '#FFFFFF', head: '#FFFFFF', hf: 'anton', bf: 'poppins', acc: th.acc, accInk: '#FFFFFF'};
  return {bg: CREAM, alt: MINT, ink: PLUM_INK, head: PLUM_INK, hf: 'anton', bf: 'poppins', acc: th.acc, accInk: PLUM};
};
export function deckSlides(ctx, parts){
  const {C, G, fmt, id, ts} = ctx;
  const th = theme(ctx); const s = deckStyle(ctx, th);
  const W = fmt.w, H = fmt.h, M = 80;
  const out = [];
  const runHead = bg => T({id: id('runhead'), role: 'label', x: M, y: 40, w: W - 2 * M, h: 18, text: ['Arts Bridging the Gap', C.kicker || 'Slide deck', C.period || ''].filter(Boolean).join('     ·     '), font: 'poppins', weight: 600, size: 13, color: s.ink, upper: true, bg, maxLines: 1, letterSpacing: 1});
  const titleEl = (text, bg, y, w, size) => { const t = T({id: id('headline'), role: 'headline', x: M, y: y || 90, w: w || W - 2 * M, text, font: 'anton', weight: 400, size: size || 84, minSize: 44, color: s.head, upper: true, lineHeight: 1.0, bg, maxLines: 2}); const l = ts.layout(t); t.h = l.height + 2; return [t, bar(id('bar'), M, (y || 90) + t.h + 10, Math.min(w || W - 2 * M, Math.max(...l.lines.map(x => x.w)) + 6), 14, s.acc), t.h + 40]; };
  const photos = (C.photos || []).slice(); let pi = 0; const nextPhoto = () => photos.length ? photos[pi++ % photos.length] : null;
  const quotes = (C.quotes || []).slice();
  const plan = C.plan || [];
  const longDeck = (ctx.o.pages || 8) >= 10;
  const divider = (label, n) => { const els = [{type: 'rect', id: id('band'), role: 'panel', x: 0, y: 0, w: W, h: H, fill: s.acc}]; els.push(T({id: id('divno'), role: 'label', x: M, y: 200, w: 300, h: 40, text: String(n).padStart(2, '0'), font: 'anton', weight: 400, size: 34, color: onColor(s.acc), bg: s.acc, maxLines: 1})); els.push(T({id: id('headline'), role: 'headline', x: M, y: 250, w: W - 2 * M, h: 300, text: label, font: 'anton', weight: 400, size: 130, minSize: 60, color: onColor(s.acc), upper: true, lineHeight: 0.98, bg: s.acc, maxLines: 2})); return {w: W, h: H, bg: s.acc, els}; };
  let section = 0;
  const maybeDivider = (label) => { if (longDeck && !(th.ts.off || []).includes('divider')) { section += 1; out.push(divider(label, section)); } };
  plan.forEach(sec => {
    switch (sec.id) {
      case 'title': out.push(parts.coverSlide(ctx)); break;
      case 'mission': { maybeDivider('Who we are'); const els = [runHead(s.bg)]; const [t, b, th_] = titleEl((C.copy.sectionTitles || {}).mission || 'Our Mission', s.bg, 100, W * 0.42, 90); els.push(t, b);
        els.push(T({id: id('mission'), role: 'body', x: W * 0.5, y: 120, w: W * 0.5 - M, h: 420, text: G.voice.mission, font: 'lilita', weight: 400, size: 40, minSize: 24, color: s.ink, lineHeight: 1.25, bg: s.bg}));
        const vals = (G.voice.values || []).slice(0, 3); vals.forEach((v, i) => { const x = M + i * ((W - 2 * M) / 3); const ic = ctx.A(v.icon); if (ic) els.push({type: 'image', id: id('valueicon'), role: 'icon', decorative: true, src: ic.src, assetKey: ic.key, x, y: 590, w: 70, h: 70 * ic.h / ic.w, fit: 'contain'}); els.push(T({id: id('valuetitle'), role: 'subhead', x: x + 86, y: 606, w: (W - 2 * M) / 3 - 100, h: 60, text: v.title, font: 'poppins', weight: 700, size: 20, minSize: 15, color: s.ink, bg: s.bg, maxLines: 2})); });
        out.push({w: W, h: H, bg: s.bg, els}); break; }
      case 'programs': { const els = [runHead(s.bg)]; const [t, b] = titleEl((C.copy.sectionTitles || {}).programs || 'Our Programs', s.bg); els.push(t, b);
        let yy = 270; if (C.copy.offeringsIntro) { const p = block(ctx, M, yy, W - 2 * M, {id: id('body'), role: 'body', text: C.copy.offeringsIntro, font: 'poppins', weight: 400, size: 24, minSize: 18, color: s.ink, lineHeight: 1.4, bg: s.bg, maxLines: 3}); els.push(p); yy += p.h + 30; }
        const list = (G.disciplines || []).slice(0, 8); const cols = 4, cw = (W - 2 * M) / cols;
        list.forEach((d, i) => { const x = M + (i % cols) * cw, y2 = yy + Math.floor(i / cols) * 120; const ic = ctx.A(d.icon); if (ic) els.push({type: 'image', id: id('discicon'), role: 'icon', decorative: true, src: ic.src, assetKey: ic.key, x, y: y2, w: 80, h: 80 * ic.h / ic.w, fit: 'contain'}); els.push(T({id: id('disclabel'), role: 'label', x: x + 94, y: y2 + 22, w: cw - 110, h: 50, text: d.label, font: 'poppins', weight: 600, size: 20, minSize: 15, color: s.ink, bg: s.bg, maxLines: 2})); });
        out.push({w: W, h: H, bg: s.bg, els}); break; }
      case 'stats': maybeDivider('Our impact'); out.push(parts.statsSlide(ctx)); break;
      case 'chart': { const els = [runHead(s.bg)]; const [t, b] = titleEl((C.copy.sectionTitles || {}).chart || 'Who We Reached', s.bg); els.push(t, b);
        const rows = (C.byProgram || []).slice(0, 6); const max = Math.max(...rows.map(r => r.students)); const lw = 380, bw = W - 2 * M - lw - 100;
        rows.forEach((r, i) => { const y2 = 300 + i * 66; els.push(T({id: id('chartlabel'), role: 'label', x: M, y: y2 + 8, w: lw - 20, h: 34, text: r.program, font: 'poppins', weight: 600, size: 24, minSize: 16, color: s.ink, bg: s.bg, maxLines: 1})); const w = Math.max(8, bw * r.students / max); els.push({type: 'rect', id: id('chartbar'), role: 'chart', x: M + lw, y: y2 + 6, w, h: 36, fill: s.acc, radius: 4}); els.push(T({id: id('chartvalue'), role: 'label', x: M + lw + w + 14, y: y2 + 6, w: 90, h: 36, text: String(r.students), font: 'anton', weight: 400, size: 30, color: s.accInk, bg: s.bg, maxLines: 1})); });
        els.push(T({id: id('chartnote'), role: 'sources', x: M, y: H - 80, w: W - 2 * M, h: 24, text: 'Young people featured in documented stories, by program. ABG Impact Journal, ' + (C.byProgramLabel || '') + '.', font: 'poppins', weight: 400, size: 15, color: s.ink, bg: s.bg, maxLines: 1}));
        out.push({w: W, h: H, bg: s.bg, els}); break; }
      case 'photo': { const ph = nextPhoto(); if (!ph) break; const els = [];
        els.push(...photoEl(ctx, ph, 0, 0, W, H));
        if (ph.alt) { els.push({type: 'rect', id: id('caption'), role: 'panel', x: 0, y: H - 120, w: W, h: 120, fill: INK, opacity: 0.92}); els.push(T({id: id('photocaption'), role: 'caption', ref: ph.ref, x: M, y: H - 84, w: W - 2 * M, h: 44, text: ph.alt, font: 'poppins', weight: 600, size: 26, minSize: 18, color: '#FFFFFF', bg: INK, bgPhoto: true, overlayOpacity: 0.92, maxLines: 1})); }
        out.push({w: W, h: H, bg: INK, els}); break; }
      case 'testimonial': { const qt = quotes.shift(); if (qt) out.push(parts.quoteSlide(ctx, qt)); const q2 = (ctx.o.pages || 8) >= 10 ? quotes.shift() : null; if (q2) out.push(parts.quoteSlide(ctx, q2)); break; }
      case 'case_study': { maybeDivider('Our work'); (C.projects || []).forEach(p => out.push(parts.projectSlide(ctx, p))); break; }
      case 'opportunities': { const els = [runHead(s.bg)]; const [t, b] = titleEl((C.copy.sectionTitles || {}).opportunities || 'Partnership Opportunities', s.bg); els.push(t, b);
        if (sec.placeholder || !(C.copy.opportunities || []).length) { els.push({type: 'rect', id: id('placeholder'), role: 'placeholder', x: M, y: 290, w: W - 2 * M, h: 300, fill: '#FFF4D6', stroke: '#9A5708', strokeWidth: 2, radius: 12}); els.push(T({id: id('placeholderlabel'), role: 'placeholder', x: M + 40, y: 330, w: W - 2 * M - 80, h: 30, text: 'Draft placeholder: staff input needed', font: 'poppins', weight: 700, size: 22, color: '#7A4506', upper: true, bg: '#FFF4D6', maxLines: 1})); els.push(T({id: id('placeholdertext'), role: 'placeholder', x: M + 40, y: 380, w: W - 2 * M - 80, h: 180, text: PLACEHOLDER_TEXT.opportunities, font: 'poppins', weight: 400, size: 22, minSize: 16, color: INK, lineHeight: 1.4, bg: '#FFF4D6'})); }
        else { const list = C.copy.opportunities.slice(0, 3); const cw = (W - 2 * M - 40 * (list.length - 1)) / list.length; list.forEach((o, i) => { const x = M + i * (cw + 40); els.push({type: 'rect', id: id('oppanel'), role: 'panel', x, y: 290, w: cw, h: 380, fill: s.alt, radius: 14}); els.push(T({id: id('optitle'), role: 'subhead', x: x + 30, y: 320, w: cw - 60, h: 90, text: o.title, font: 'anton', weight: 400, size: 36, minSize: 24, color: s.head, upper: true, lineHeight: 1.05, bg: s.alt, maxLines: 2})); els.push(T({id: id('opbody'), role: 'body', x: x + 30, y: 420, w: cw - 60, h: 230, text: o.body, font: 'poppins', weight: 400, size: 20, minSize: 15, color: s.ink, lineHeight: 1.4, bg: s.alt})); }); }
        out.push({w: W, h: H, bg: s.bg, els}); break; }
      case 'closing': out.push(parts.ctaSlide(ctx)); break;
      default: break;
    }
  });
  return out;
}
