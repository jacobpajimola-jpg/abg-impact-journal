/* Adaptive layout engine for Material Builder documents.
 * Sections are built as measured blocks (every text box is measured with the real brand fonts at its final width),
 * stacked down the page and paginated: headings stay with what follows, long lists and text split between items or
 * paragraphs, and margins, the logo corner and the footer are always reserved. Nothing is placed at a fixed
 * coordinate that ignores its content.
 * When content doesn't fit the page limit, the engine corrects it automatically, in this order: redistribute space,
 * resize flexible blocks (photos), tighten spacing within limits, choose another column arrangement or component
 * variation, leave out optional sections, and add pages when the material allows it. Type is never shrunk to fit.
 * If a one-pager still overflows, the result says so and offers condensing or converting to a longer material.
 * The output is the element list the PDF, PNG, PowerPoint and on-screen preview all draw from. */
import { paletteOf, TYPES, CATEGORY_RULES } from './schema.js';
import { artFor, motifsFor, underlineEl, blobsFor, burstFor } from './art.js';

export const PAGE = {letter: {w: 612, h: 792}, slide: {w: 1440, h: 810}};
/* text colors follow the document's ink (near-black, or ABG deep purple in the campaign looks); set per layout run */
let INK = '#1C1A22', MUTED = '#55525C', RULE = '#E2DFD8';
const CAMPAIGN_SKY = '#49BFEA';
const DARK = '#1C1A22';
const lum = h => { const c = [1, 3, 5].map(i => parseInt(String(h).slice(i, i + 2), 16) / 255).map(x => x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const onColor = bg => ratio('#FFFFFF', bg) >= ratio(INK, bg) ? '#FFFFFF' : INK;
/* darkest accent shade that still reads on this background */
const accentText = (c, bg) => ratio(c.acc, bg) >= 4.5 ? c.acc : ratio(c.accInk, bg) >= 4.5 ? c.accInk : onColor(bg);

/* the layout variants worth trying when space is short (the engine measures each and keeps the most compact) */
const ALTS = {hero: ['split', 'band', 'minimal'], intro: ['columns', 'lede'], text: ['two', 'one'], programs: ['grid', 'list', 'feature'], stats: ['row', 'table', 'feature', 'cards'], photo: ['left', 'right', 'full'], collage: ['grid', 'mosaic'],
  quote: ['pull', 'band', 'large'], story: ['side', 'stacked'], partners: ['inline', 'columns'], timeline: ['horizontal', 'vertical'], steps: ['row', 'numbered'], cta: ['box', 'band'], contact: ['line', 'panel']};
export const FACES_USED = [['bitter', 600], ['bitter', 700], ['anton', 400], ['lato', 400], ['lato', 700], ['outfit', 300], ['outfit', 400], ['outfit', 600], ['poppins', 400], ['poppins', 600], ['poppins', 700]];

/* ---------- typography, colors and spacing for one document ---------- */
function makeCtx(doc, ts, brand, state){
  const slide = doc.format === 'slide';
  const fmt = PAGE[slide ? 'slide' : 'letter'];
  const s = slide ? 2.6 : 1;
  const anton = doc.theme.heading === 'anton', pop = doc.theme.heading === 'poppins';
  const H = anton ? 'anton' : pop ? 'poppins' : 'bitter', Hw = anton ? 400 : 700;
  /* campaign looks: Poppins headlines and labels, with the Impact Report's Lato for reading text */
  const B = anton ? 'outfit' : 'lato', Bb = anton ? 600 : 700;
  const art = Object.assign({}, artFor(doc)); const lv = state.calm ? Math.min(art.level, 1) : art.level;
  const {ACCENTS, PAPERS, INKS} = paletteOf(doc.theme);
  INK = INKS[doc.theme.ink] || INKS.black; MUTED = doc.theme.ink === 'grape' ? '#5B4A73' : '#55525C'; RULE = doc.theme.ink === 'grape' ? (doc.theme.paper === 'mint' ? '#7FC9A6' : '#D9C3AE') : '#E2DFD8';
  const [acc, accInk, tint] = ACCENTS[doc.theme.accent] || ACCENTS.blue;
  const [stat, statInk, statTint] = ACCENTS[doc.theme.stat] || ACCENTS.orange;
  const paper = PAPERS[doc.theme.paper] || '#FFFFFF';
  const density = state.density || doc.theme.density;
  const gap = (density === 'airy' ? 30 : density === 'compact' ? 14 : density === 'tight' ? 10 : 22) * (slide ? 1.6 : 1);
  /* the expressive looks keep a slightly wider margin so the squiggles can frame the page */
  const M = (slide ? 72 : 46) + (art.level ? (slide ? 12 : 4) : 0);
  const ty = {
    display: {font: H, weight: Hw, size: (anton ? 46 : pop ? 32 + (lv === 2 ? 3 : 0) : 34) * s, minSize: (anton ? 38 : 28) * s, lineHeight: anton ? 1.0 : pop ? 1.1 : 1.08},
    /* section headings open chapters more expressively in the campaign looks */
    /* slide headlines read across a room: larger relative to the page than a letter heading */
    h2: {font: H, weight: Hw, size: (anton ? 22 : pop ? 15 + lv : 17) * s * (slide ? 1.4 : 1), minSize: (anton ? 19 : 15) * s, lineHeight: 1.12},
    h3: {font: H, weight: anton ? 400 : pop ? 600 : 700, size: (anton ? 15 : pop ? 11.5 : 12.5) * s, lineHeight: 1.18},
    body: {font: B, weight: 400, size: 10 * s, lineHeight: 1.45},
    lede: {font: B, weight: anton ? 300 : 400, size: 12.5 * s * (slide ? 1.15 : 1), lineHeight: 1.45},
    small: {font: B, weight: 400, size: 8.5 * s, lineHeight: 1.35},
    strong: {font: pop ? 'poppins' : B, weight: pop ? 600 : Bb, size: 10 * s, lineHeight: 1.35},
    label: {font: pop ? 'poppins' : B, weight: pop ? 600 : Bb, size: 7.5 * s, lineHeight: 1.2, upper: true, letterSpacing: 0.9 * s},
    stat: {font: H, weight: Hw, size: (anton ? 36 : pop ? 28 + lv * 2 : 28) * s, minSize: (anton ? 26 : 20) * s, lineHeight: 1.0},
    quote: {font: anton ? 'outfit' : pop ? 'poppins' : 'bitter', weight: anton ? 400 : 600, size: 15 * s, lineHeight: 1.36},
  };
  let n = 0;
  return {doc, ts, brand: brand || {}, slide, s, fmt, M, CW: fmt.w - 2 * M, gap, density, ty, state, art,
    c: {acc, accInk, tint, stat, statInk, statTint, paper, ink: INK, muted: MUTED, rule: RULE},
    id: p => p + '-' + (++n), flex: state.flex || {}};
}
const toneBg = (ctx, tone) => tone === 'tint' ? ctx.c.tint : tone === 'accent' ? ctx.c.acc : tone === 'dark' ? DARK : ctx.c.paper;

/* ---------- element helpers ---------- */
const T = o => Object.assign({type: 'text', lineHeight: 1.25, align: 'left', valign: 'top'}, o);
function tx(ctx, x, y, w, style, text, extra){
  if (!text) return null;
  const e = T(Object.assign({id: ctx.id('t'), x, y, w, text: String(text)}, style, extra || {}));
  e.h = Math.ceil(ctx.ts.heightOf(e) + 1);
  return e;
}
const shift = (els, dx, dy) => els.map(e => { const c = Object.assign({}, e); if (c.type === 'line') { c.x1 += dx; c.x2 += dx; c.y1 += dy; c.y2 += dy; } else { c.x += dx; c.y += dy; if (c.type === 'path') c.pts = c.pts.map((n, i) => i % 2 ? n + dy : n + dx); } return c; });
const blk = (h, els, extra) => Object.assign({h, els: els.filter(Boolean)}, extra || {});
/* stack parts vertically with a gap; parts: [{h, els}] */
function stack(parts, gap){
  const els = []; let y = 0; let first = true;
  parts.filter(p => p && p.h > 0).forEach(p => { if (!first) y += gap; els.push(...shift(p.els, 0, y)); y += p.h; first = false; });
  return {h: y, els};
}
const lineW = (ctx, el) => { const l = ctx.ts.layout(Object.assign({}, el, {h: null})); return Math.max(0, ...l.lines.map(x => x.w)); };
const photoEl = (ctx, sec, field, ph, x, y, w, h, extra) => ph ? Object.assign({type: 'image', id: ctx.id('photo'), role: 'photo', sec: sec.id, field, src: ph.src, alt: ph.alt || '', x, y, w, h, fit: 'cover', focus: ph.focus || {x: 0.5, y: 0.4}, radius: 0, permission: ph.permission}, extra || {})
  : {type: 'rect', id: ctx.id('ph'), role: 'placeholder', sec: sec.id, field, x, y, w, h, fill: ctx.c.tint, placeholderText: 'Choose a photo'};
/* flexible height: base..max, grown by the extra the pagination pass hands this section */
const flexH = (ctx, sec, min, max) => Math.round(Math.min(max, min + ((ctx.flex[sec.id] || 0))));

/* ---------- section builders: each returns {h, els, parts?, flex?} measured at y = 0 within box {x, w, bg} ---------- */
function titleBlock(ctx, sec, box, kind){
  const f = sec.fields; const out = [];
  if (f.kicker) out.push(blk(0, [tx(ctx, box.x, 0, box.w, ctx.ty.label, f.kicker, {role: 'label', sec: sec.id, field: 'kicker', color: accentText(ctx.c, box.bg), bg: box.bg, align: sec.style.align})]));
  /* outlined lettering (mint fill, deep-purple outline) for display titles on paper in the expressive looks */
  const outlined = kind === 'display' && ctx.art.outline && box.bg === ctx.c.paper && sec.type === 'hero';
  const title = f.title && tx(ctx, box.x, 0, box.w, kind === 'display' ? ctx.ty.display : ctx.ty.h2, f.title, Object.assign({role: kind === 'display' ? 'title' : 'heading', sec: sec.id, field: 'title', color: box.bg === ctx.c.paper ? INK : onColor(box.bg), bg: box.bg, maxLines: kind === 'display' ? 4 : 3, align: sec.style.align},
    outlined ? {color: ctx.c.acc, outline: {color: INK, width: (ctx.art.level === 2 ? 2.2 : 1.8) * ctx.s}} : {}));
  if (title) {
    const els = [title];
    if (kind !== 'display' && ctx.art.underline && box.bg !== ctx.c.acc) { const bw = Math.min(box.w, 56 * ctx.s), bh = 5 * ctx.s; els.push(underlineEl(ctx.id('wave'), sec.style.align === 'center' ? box.x + (box.w - bw) / 2 : box.x, title.h + 4 * ctx.s, bw, bh, ctx.c.acc, 2.6 * ctx.s)); out.push(blk(title.h + 4 * ctx.s + bh + 1.5 * ctx.s, els)); }
    else if (kind !== 'display' && !ctx.slide) { const bw = Math.min(box.w, 36); els.push({type: 'rect', id: ctx.id('rule'), role: 'decor', x: sec.style.align === 'center' ? box.x + (box.w - bw) / 2 : box.x, y: title.h + 5, w: bw, h: 3, fill: box.bg === ctx.c.acc ? onColor(box.bg) : ctx.c.acc}); out.push(blk(title.h + 8, els)); }
    else out.push(blk(title.h, els));
  }
  out.forEach(b => { if (!b.h) b.h = b.els[0] ? b.els[0].h : 0; });
  return stack(out, 6 * ctx.s);
}
function paras(ctx, sec, field, box, style, extra){
  const t = sec.fields[field]; if (!t) return null;
  const e = tx(ctx, box.x, 0, box.w, style || ctx.ty.body, t, Object.assign({role: 'body', sec: sec.id, field, color: box.bg === ctx.c.paper ? INK : onColor(box.bg), bg: box.bg, align: sec.style.align}, extra || {}));
  return blk(e.h, [e]);
}
/* split a long body into paragraph parts so it can break across pages */
function paraParts(ctx, sec, field, box, style){
  const t = sec.fields[field]; if (!t) return [];
  const ps = t.split(/\n\s*\n/);
  if (ps.length < 2) { const b = paras(ctx, sec, field, box, style); return b ? [b] : []; }
  return ps.map((p, i) => { const e = tx(ctx, box.x, 0, box.w, style || ctx.ty.body, p, {role: 'body', sec: sec.id, field, para: i, color: box.bg === ctx.c.paper ? INK : onColor(box.bg), bg: box.bg}); return blk(e.h, [e]); });
}
/* text in two balanced columns, split at a paragraph or line boundary */
function twoCols(ctx, sec, field, box, style){
  const t = sec.fields[field]; if (!t) return null;
  const g = 18 * ctx.s; const cw = (box.w - g) / 2;
  const st = Object.assign({}, style || ctx.ty.body);
  const whole = tx(ctx, 0, 0, cw, st, t);
  const L = ctx.ts.layout(Object.assign({}, whole, {h: null}));
  const lines = L.lines.length; if (lines < 4) { const e = tx(ctx, box.x, 0, box.w, st, t, {role: 'body', sec: sec.id, field, color: INK, bg: box.bg}); return blk(e.h, [e]); }
  const half = Math.ceil(lines / 2);
  /* rebuild the two halves from the wrapped lines (paragraph breaks are kept) */
  const textOf = ls => ls.map(l => l.segs.map(sg => sg.text).join('')).join(' ').replace(/\s+/g, ' ').trim();
  const a = tx(ctx, box.x, 0, cw, st, textOf(L.lines.slice(0, half)), {role: 'body', sec: sec.id, field, col: 0, color: box.bg === ctx.c.paper ? INK : onColor(box.bg), bg: box.bg});
  const b = tx(ctx, box.x + cw + g, 0, cw, st, textOf(L.lines.slice(half)), {role: 'body', sec: sec.id, field, col: 1, color: box.bg === ctx.c.paper ? INK : onColor(box.bg), bg: box.bg});
  return blk(Math.max(a.h, b ? b.h : 0), [a, b]);
}

const B = {};
B.hero = (ctx, sec, box, place) => {
  const f = sec.fields; const v = sec.variant; const s = ctx.s;
  const first = place && place.first;
  const fullBleed = first && (v === 'band' || v === 'photo' || v === 'poster');
  /* the logo sits in the top corner: on letter pages the opening text runs beside it instead of below it */
  const la = ctx.brand.asset && ctx.brand.asset('logo-color');
  const logoW = first && !ctx.slide && la ? 34 * la.w / la.h + 26 : 0;
  const logoZone = first && ctx.slide ? 120 : first && !ctx.slide && (v === 'split' || (v === 'minimal' && sec.style.align === 'center' && ctx.art.center)) ? 58 : 0;
  if (v === 'photo' || v === 'band' || v === 'poster') {
    const x0 = fullBleed ? 0 : box.x, w0 = fullBleed ? ctx.fmt.w : box.w;
    const pad = (ctx.slide ? 72 : 28) * (v === 'poster' ? 1.3 : 1);
    const innerX = fullBleed ? ctx.M : box.x + pad, innerW = fullBleed ? ctx.CW : box.w - 2 * pad;
    const bg = v === 'photo' ? DARK : v === 'poster' ? ctx.c.tint : ctx.c.acc;
    const tw = ctx.slide ? innerW * 0.78 : Math.min(innerW * (v === 'poster' ? 0.94 : 0.88), innerW - (v === 'photo' ? 0 : logoW));
    /* poster: an oversized headline on a soft color field, with a bold accent stripe */
    const d0 = ctx.ty.display; if (v === 'poster') ctx.ty.display = Object.assign({}, d0, {size: d0.size * 1.3, minSize: d0.minSize * 1.1});
    const tb = titleBlock(ctx, sec, {x: innerX, w: tw, bg: v === 'photo' ? DARK : bg}, 'display');
    ctx.ty.display = d0;
    const sub = f.subtitle ? tx(ctx, innerX, 0, Math.min(innerW * 0.8, tw), ctx.ty.lede, f.subtitle, {role: 'body', sec: sec.id, field: 'subtitle', color: onColor(bg), bg}) : null;
    const subGap = (v === 'poster' ? 18 : 10) * s;
    const textH = tb.h + (sub ? sub.h + subGap : 0);
    const minH = logoZone + pad + textH + pad + (fullBleed && !ctx.slide ? 6 : 0);
    const h = v === 'photo' ? Math.max(minH, flexH(ctx, sec, ctx.slide ? 810 : 250, ctx.slide ? 810 : 380)) : Math.max(minH, flexH(ctx, sec, minH, minH + (ctx.slide ? 300 : 70)));
    const els = [];
    if (v === 'photo') {
      els.push(photoEl(ctx, sec, 'photo', f.photo, x0, 0, w0, h, {bleed: fullBleed}));
      /* intentional layering: a dark overlay under the title keeps it readable on any photo */
      const ov = textH + pad * 2;
      els.push({type: 'rect', id: ctx.id('overlay'), role: 'overlay', sec: sec.id, x: x0, y: h - ov, w: w0, h: ov, fill: DARK, opacity: 0.62, bleed: fullBleed});
    } else els.push({type: 'rect', id: ctx.id('band'), role: 'band', sec: sec.id, x: x0, y: 0, w: w0, h, fill: bg, bleed: fullBleed});
    if (v === 'poster') els.push({type: 'rect', id: ctx.id('stripe'), role: 'decor', sec: sec.id, x: x0, y: 0, w: (ctx.slide ? 26 : 12), h, fill: ctx.c.acc, bleed: fullBleed});
    const ty0 = v === 'photo' ? h - pad - textH : Math.max(logoZone + pad, (h - textH) / 2 + logoZone / 2);
    els.push(...shift(tb.els, 0, ty0).map(e => Object.assign(e, {bg: v === 'photo' ? DARK : bg, over: v === 'photo' ? 'overlay' : 'band'})));
    if (sub) els.push(Object.assign(sub, {y: ty0 + tb.h + subGap, over: v === 'photo' ? 'overlay' : 'band', bg: v === 'photo' ? DARK : bg}));
    return blk(h, els, {flex: true, bleedTop: fullBleed, topKind: v === 'photo' ? 'photo' : onColor(bg) === '#FFFFFF' ? 'dark' : 'light'});
  }
  if (v === 'split') {
    const g = 22 * s; const tw = box.w * 0.54; const pw = box.w - tw - g;
    const tb = titleBlock(ctx, sec, {x: box.x, w: tw, bg: box.bg}, 'display');
    const sub = f.subtitle ? tx(ctx, box.x, 0, tw, ctx.ty.lede, f.subtitle, {role: 'body', sec: sec.id, field: 'subtitle', color: INK, bg: box.bg}) : null;
    const textH = tb.h + (sub ? sub.h + 10 * s : 0);
    const ph = Math.max(textH, flexH(ctx, sec, ctx.slide ? 420 : 170, ctx.slide ? 560 : 260));
    const y0 = logoZone;
    const els = [...shift(tb.els, 0, y0 + (ph - textH) / 2)];
    if (sub) els.push(Object.assign(sub, {y: y0 + (ph - textH) / 2 + tb.h + 10 * s}));
    els.push(photoEl(ctx, sec, 'photo', f.photo, box.x + tw + g, y0, pw, ph));
    return blk(y0 + ph, els, {flex: true});
  }
  /* minimal */
  const center = sec.style.align === 'center';
  /* centered campaign opening: the headline uses the full width (the logo sits centered above it) */
  const big = center && ctx.art.level ? (ctx.state.calm ? 1.2 : 1.38) : 1;
  const ty0 = ctx.ty.display; if (big > 1) ctx.ty.display = Object.assign({}, ty0, {size: ty0.size * big, minSize: ty0.minSize * big});
  const tb = titleBlock(ctx, sec, {x: center ? box.x + box.w * 0.04 : box.x, w: center ? (ctx.slide ? box.w * 0.86 : box.w * 0.92) : ctx.slide ? box.w * 0.8 : Math.min(box.w * 0.9, box.w - logoW), bg: box.bg}, 'display');
  ctx.ty.display = ty0;
  if (center && ctx.slide) tb.els.forEach(e => { e.x = box.x + box.w * 0.07; });
  const bw = Math.min(box.w * 0.5, 120 * s);
  const bar = ctx.art.underline
    ? underlineEl(ctx.id('wave'), center ? box.x + (box.w - bw * 1.3) / 2 : box.x, tb.h + 9 * s, bw * 1.3, 11 * s, ctx.art.outline ? (ctx.art.x ? '#E950DB' : CAMPAIGN_SKY) : ctx.c.acc, 5 * s)
    : {type: 'rect', id: ctx.id('bar'), role: 'decor', sec: sec.id, x: box.x, y: tb.h + 8 * s, w: bw, h: 7 * s, fill: ctx.c.acc, slant: true};
  const sub = f.subtitle ? (center ? tx(ctx, box.x + box.w * 0.08, 0, box.w * 0.84, Object.assign({}, ctx.ty.lede, {weight: ctx.doc.theme.heading === 'poppins' ? 600 : ctx.ty.lede.weight}), f.subtitle, {role: 'body', sec: sec.id, field: 'subtitle', color: INK, bg: box.bg, align: 'center'})
    : tx(ctx, box.x, 0, Math.min(box.w * 0.82, box.w - logoW), ctx.ty.lede, f.subtitle, {role: 'body', sec: sec.id, field: 'subtitle', color: INK, bg: box.bg})) : null;
  const els = [...shift(tb.els, 0, logoZone), ...shift([bar], 0, logoZone)];
  let h = logoZone + tb.h + (ctx.art.underline ? 9 * s + 11 * s + 2 * s : 8 * s + 7 * s);
  if (sub) { els.push(Object.assign(sub, {y: h + 12 * s})); h += 12 * s + sub.h; }
  return blk(h, els);
};
B.intro = (ctx, sec, box) => {
  const head = sec.fields.title ? titleBlock(ctx, sec, box, 'h2') : null;
  const body = sec.variant === 'columns' ? twoCols(ctx, sec, 'body', box, ctx.ty.body) : paras(ctx, sec, 'body', box, ctx.ty.lede);
  return stack([head, body], 10 * ctx.s);
};
B.text = (ctx, sec, box) => {
  if (sec.variant === 'sidebar' && sec.fields.title) {
    /* editorial: the heading in a narrow column beside the text */
    const g = 22 * ctx.s; const lw = box.w * (ctx.slide ? 0.36 : 0.32); const rx = box.x + lw + g, rw = box.w - lw - g;
    const head = titleBlock(ctx, sec, {x: box.x, w: lw, bg: box.bg}, 'h2');
    const ps = paraParts(ctx, sec, 'body', {x: rx, w: rw, bg: box.bg});
    const first = blk(Math.max(head.h, ps[0] ? ps[0].h : 0), head.els.concat(ps[0] ? ps[0].els : []));
    const parts = [first].concat(ps.slice(1));
    return Object.assign(stack(parts, 8 * ctx.s), {parts, partGap: 8 * ctx.s});
  }
  const head = sec.fields.title ? titleBlock(ctx, sec, box, 'h2') : null;
  if (sec.variant === 'two') return stack([head, twoCols(ctx, sec, 'body', box)], 10 * ctx.s);
  const ps = paraParts(ctx, sec, 'body', box);
  const parts = head && ps.length ? [stack([head, ps[0]], 10 * ctx.s)].concat(ps.slice(1)) : head ? [head] : ps;
  return Object.assign(stack(parts, 8 * ctx.s), {parts, partGap: 8 * ctx.s});
};
function introLine(ctx, sec, box){ return sec.fields.intro ? paras(ctx, sec, 'intro', box) : null; }
B.programs = (ctx, sec, box) => {
  const items = sec.fields.items || []; const s = ctx.s; const v = sec.variant;
  const head = stack([sec.fields.title ? titleBlock(ctx, sec, box, 'h2') : null, introLine(ctx, sec, box)], 8 * s);
  const fg = box.bg === ctx.c.paper ? INK : onColor(box.bg);
  const card = (it, x, w, tinted) => {
    const bg = tinted ? ctx.c.tint : box.bg; const pad = tinted ? 12 * s : 0;
    const ix = x + pad, iw = w - 2 * pad;
    const top = {type: 'rect', id: ctx.id('cardbar'), role: 'decor', sec: sec.id, x, y: 0, w: tinted ? w : Math.min(w, 28 * s), h: 3 * s, fill: ctx.c.acc};
    const name = tx(ctx, ix, 0, iw, ctx.ty.h3, it.name, {role: 'itemTitle', sec: sec.id, field: 'items.' + it.id + '.name', color: tinted ? INK : fg, bg});
    const body = tx(ctx, ix, 0, iw, ctx.ty.body, it.body, {role: 'body', sec: sec.id, field: 'items.' + it.id + '.body', color: tinted ? INK : fg, bg});
    const meta = tx(ctx, ix, 0, iw, ctx.ty.small, it.meta, {role: 'meta', sec: sec.id, field: 'items.' + it.id + '.meta', color: tinted ? MUTED : (box.bg === ctx.c.paper ? MUTED : onColor(box.bg)), bg});
    const inner = stack([name && blk(name.h, [name]), body && blk(body.h, [body]), meta && blk(meta.h, [meta])], 5 * s);
    const h = 3 * s + 9 * s + inner.h + pad;
    const els = [top].concat(shift(inner.els, 0, 3 * s + 9 * s));
    if (tinted) els.unshift({type: 'rect', id: ctx.id('card'), role: 'panel', sec: sec.id, x, y: 0, w, h: h + pad * 0.2, fill: bg});
    return {h: h + (tinted ? pad * 0.2 : 0), els};
  };
  let rows = [];
  if (v === 'list') {
    const lw = box.w * 0.3; const g = 16 * s;
    rows = items.map((it, i) => {
      const name = tx(ctx, box.x, 0, lw, ctx.ty.h3, it.name, {role: 'itemTitle', sec: sec.id, field: 'items.' + it.id + '.name', color: fg, bg: box.bg});
      const meta = tx(ctx, box.x, 0, lw, ctx.ty.small, it.meta, {role: 'meta', sec: sec.id, field: 'items.' + it.id + '.meta', color: box.bg === ctx.c.paper ? MUTED : fg, bg: box.bg});
      const left = stack([name && blk(name.h, [name]), meta && blk(meta.h, [meta])], 3 * s);
      const body = tx(ctx, box.x + lw + g, 0, box.w - lw - g, ctx.ty.body, it.body, {role: 'body', sec: sec.id, field: 'items.' + it.id + '.body', color: fg, bg: box.bg});
      const h = Math.max(left.h, body ? body.h : 0);
      return {h: h + 12 * s, els: [{type: 'line', id: ctx.id('rule'), role: 'decor', sec: sec.id, x1: box.x, y1: 0, x2: box.x + box.w, y2: 0, color: i === 0 ? ctx.c.acc : RULE, width: i === 0 ? 1.5 : 0.75}].concat(shift(left.els, 0, 10 * s), body ? shift([body], 0, 10 * s) : [])};
    });
  } else if (v === 'feature' && items.length > 1) {
    rows.push(card(items[0], box.x, box.w, true));
    const rest = items.slice(1); const n = Math.min(3, rest.length); const g = 16 * s; const w = (box.w - g * (n - 1)) / n;
    for (let i = 0; i < rest.length; i += n) { const cs = rest.slice(i, i + n).map((it, j) => card(it, box.x + j * (w + g), w, false)); const els = []; cs.forEach(c => els.push(...c.els)); rows.push({h: Math.max(...cs.map(c => c.h)), els}); }
  } else {
    const n = items.length <= 2 ? Math.max(1, items.length) : items.length === 4 ? 2 : 3;
    const g = 16 * s; const w = (box.w - g * (n - 1)) / n;
    for (let i = 0; i < items.length; i += n) { const cs = items.slice(i, i + n).map((it, j) => card(it, box.x + j * (w + g), w, v === 'cards')); const els = []; cs.forEach(c => els.push(...c.els)); const hh = Math.max(...cs.map(c => c.h)); if (v === 'cards') els.filter(e => e.role === 'panel').forEach(e => { e.h = hh; }); rows.push({h: hh, els}); }
  }
  const rg = v === 'list' ? 0 : 14 * s;
  const parts = head.h ? (rows.length ? [stack([head, rows[0]], 12 * s)].concat(rows.slice(1)) : [head]) : rows;
  return Object.assign(stack(parts, rg), {parts, partGap: rg});
};
function statNum(v){ const m = String(v || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : null; }
B.stats = (ctx, sec, box) => {
  const items = sec.fields.items || []; const s = ctx.s; const v = sec.variant;
  const head = sec.fields.title ? titleBlock(ctx, sec, box, 'h2') : null;
  const fg = box.bg === ctx.c.paper ? INK : onColor(box.bg);
  const statColor = box.bg === ctx.c.paper ? (ratio(ctx.c.stat, box.bg) >= 3 ? ctx.c.stat : ctx.c.statInk) : onColor(box.bg);
  const note = sec.fields.note ? tx(ctx, box.x, 0, box.w, ctx.ty.small, sec.fields.note, {role: 'sources', sec: sec.id, field: 'note', color: box.bg === ctx.c.paper ? MUTED : fg, bg: box.bg}) : null;
  let rows = [];
  const cell = (it, x, w, big) => {
    const num = tx(ctx, x, 0, w, Object.assign({}, ctx.ty.stat, big ? {size: ctx.ty.stat.size * 1.5, minSize: ctx.ty.stat.size} : {}), it.value, {role: 'stat', sec: sec.id, field: 'items.' + it.id + '.value', color: statColor, bg: box.bg, maxLines: 1});
    const lab = tx(ctx, x, 0, w, big ? ctx.ty.lede : ctx.ty.body, it.label, {role: 'statlabel', sec: sec.id, field: 'items.' + it.id + '.label', color: fg, bg: box.bg});
    const nt = tx(ctx, x, 0, w, ctx.ty.small, it.note, {role: 'meta', sec: sec.id, field: 'items.' + it.id + '.note', color: box.bg === ctx.c.paper ? MUTED : fg, bg: box.bg});
    return stack([num && blk(num.h, [num]), lab && blk(lab.h, [lab]), nt && blk(nt.h, [nt])], 4 * s);
  };
  if (v === 'cards' && items.length) {
    /* each figure on its own tinted card */
    const n = Math.min(ctx.slide ? 4 : 3, items.length); const g = 12 * s; const w = (box.w - g * (n - 1)) / n; const pad = 12 * s;
    const cbg = box.bg === ctx.c.tint ? ctx.c.paper : ctx.c.tint;
    const ink0 = statColor;
    for (let i = 0; i < items.length; i += n) {
      const cs = items.slice(i, i + n).map((it, j) => { const x = box.x + j * (w + g); const c0 = cell(it, x + pad, w - 2 * pad); c0.els.forEach(e => { e.bg = cbg; if (e.role !== 'stat') e.color = e.role === 'meta' ? MUTED : INK; else e.color = ratio(ink0, cbg) >= 3 ? ink0 : ctx.c.statInk; }); return {x, h: c0.h + 2 * pad + 4 * s, els: shift(c0.els, 0, pad + 4 * s)}; });
      const hh = Math.max(...cs.map(c => c.h)); const els = [];
      cs.forEach(c => { els.push({type: 'rect', id: ctx.id('card'), role: 'panel', sec: sec.id, x: c.x, y: 0, w, h: hh, fill: cbg}, {type: 'rect', id: ctx.id('cardbar'), role: 'decor', sec: sec.id, x: c.x, y: 0, w, h: 4 * s, fill: ctx.c.stat}); els.push(...c.els); });
      rows.push({h: hh, els});
    }
  } else if (v === 'big' && items.length) {
    /* poster figures: one oversized number per row with its meaning beside it */
    const nw = box.w * 0.42; const g = 18 * s;
    rows = items.map((it, i) => {
      const num = tx(ctx, box.x, 0, nw, Object.assign({}, ctx.ty.stat, {size: ctx.ty.stat.size * 1.9, minSize: ctx.ty.stat.size * 1.2}), it.value, {role: 'stat', sec: sec.id, field: 'items.' + it.id + '.value', color: statColor, bg: box.bg, maxLines: 1});
      const right = stack([tx(ctx, box.x + nw + g, 0, box.w - nw - g, ctx.ty.lede, it.label, {role: 'statlabel', sec: sec.id, field: 'items.' + it.id + '.label', color: fg, bg: box.bg}), tx(ctx, box.x + nw + g, 0, box.w - nw - g, ctx.ty.small, it.note, {role: 'meta', sec: sec.id, field: 'items.' + it.id + '.note', color: box.bg === ctx.c.paper ? MUTED : fg, bg: box.bg})].filter(Boolean).map(e => blk(e.h, [e])), 3 * s);
      const h = Math.max(num ? num.h : 0, right.h);
      const top = i ? 10 * s : 0;
      return {h: h + top + 10 * s, els: (i ? [{type: 'line', id: ctx.id('rule'), role: 'decor', sec: sec.id, x1: box.x, y1: 0, x2: box.x + box.w, y2: 0, color: RULE, width: 0.75}] : []).concat(num ? [Object.assign(num, {y: top})] : [], shift(right.els, 0, top + Math.max(0, ((num ? num.h : 0) - right.h) / 2)))};
    });
  } else if (v === 'table') {
    const vw = 96 * s;
    rows = items.map((it, i) => {
      const num = tx(ctx, box.x, 0, vw, Object.assign({}, ctx.ty.stat, {size: ctx.ty.stat.size * 0.72, minSize: ctx.ty.stat.size * 0.55}), it.value, {role: 'stat', sec: sec.id, field: 'items.' + it.id + '.value', color: statColor, bg: box.bg, maxLines: 1});
      const lab = stack([blk(0, []), ...[tx(ctx, box.x + vw + 12 * s, 0, box.w - vw - 12 * s, ctx.ty.body, it.label, {role: 'statlabel', sec: sec.id, field: 'items.' + it.id + '.label', color: fg, bg: box.bg}), tx(ctx, box.x + vw + 12 * s, 0, box.w - vw - 12 * s, ctx.ty.small, it.note, {role: 'meta', sec: sec.id, field: 'items.' + it.id + '.note', color: MUTED, bg: box.bg})].filter(Boolean).map(e => blk(e.h, [e]))], 2 * s);
      const h = Math.max(num ? num.h : 0, lab.h) + 14 * s;
      return {h, els: [{type: 'line', id: ctx.id('rule'), role: 'decor', sec: sec.id, x1: box.x, y1: 0, x2: box.x + box.w, y2: 0, color: i === 0 ? INK : RULE, width: i === 0 ? 1 : 0.75}].concat(shift([num].filter(Boolean), 0, 8 * s), shift(lab.els, 0, 9 * s))};
    });
  } else if (v === 'feature' && items.length) {
    rows.push(cell(items[0], box.x, box.w * 0.72, true));
    const rest = items.slice(1); const n = Math.min(3, rest.length) || 1; const g = 16 * s; const w = (box.w - g * (n - 1)) / n;
    for (let i = 0; i < rest.length; i += n) { const cs = rest.slice(i, i + n).map((it, j) => cell(it, box.x + j * (w + g), w)); const els = []; cs.forEach(c => els.push(...c.els)); rows.push({h: Math.max(...cs.map(c => c.h)), els}); }
  } else {
    const n = Math.min(4, items.length) || 1; const g = 18 * s; const w = (box.w - g * (n - 1)) / n;
    for (let i = 0; i < items.length; i += n) { const cs = items.slice(i, i + n).map((it, j) => cell(it, box.x + j * (w + g), w)); const els = []; cs.forEach(c => els.push(...c.els)); rows.push({h: Math.max(...cs.map(c => c.h)), els}); }
  }
  const parts = [head ? (rows.length ? stack([head, rows[0]], 12 * s) : head) : rows[0]].concat(head ? rows.slice(1) : rows.slice(1)).filter(Boolean);
  if (note) parts.push(blk(note.h, [note]));
  const gapR = v === 'table' || v === 'big' ? 0 : v === 'cards' ? 12 * s : 14 * s;
  return Object.assign(stack(parts, gapR), {parts, partGap: gapR});
};
B.chart = (ctx, sec, box) => {
  const items = (sec.fields.items || []).filter(it => statNum(it.value) != null); const s = ctx.s;
  const head = sec.fields.title ? titleBlock(ctx, sec, box, 'h2') : null;
  const max = Math.max(1, ...items.map(it => Math.abs(statNum(it.value))));
  const lw = box.w * 0.34, bw = box.w - lw - 60 * s;
  const rows = items.map(it => {
    const lab = tx(ctx, box.x, 0, lw - 10 * s, ctx.ty.body, it.label, {role: 'statlabel', sec: sec.id, field: 'items.' + it.id + '.label', color: INK, bg: box.bg});
    const h = Math.max(lab ? lab.h : 0, 16 * s);
    const w = Math.max(4, bw * Math.abs(statNum(it.value)) / max);
    const val = tx(ctx, box.x + lw + w + 6 * s, 0, 60 * s, ctx.ty.strong, it.value, {role: 'stat', sec: sec.id, field: 'items.' + it.id + '.value', color: INK, bg: box.bg, maxLines: 1});
    return {h: h + 8 * s, els: [lab, {type: 'rect', id: ctx.id('bar'), role: 'chart', sec: sec.id, x: box.x + lw, y: (h - 12 * s) / 2, w, h: 12 * s, fill: ctx.c.acc}, val && Object.assign(val, {y: (h - val.h) / 2})].filter(Boolean)};
  });
  const note = sec.fields.note ? tx(ctx, box.x, 0, box.w, ctx.ty.small, sec.fields.note, {role: 'sources', sec: sec.id, field: 'note', color: MUTED, bg: box.bg}) : null;
  return stack([head, stack(rows, 0), note && blk(note.h, [note])], 10 * s);
};
B.photo = (ctx, sec, box) => {
  const f = sec.fields; const s = ctx.s; const v = sec.variant;
  const cap = f.caption ? tx(ctx, box.x, 0, box.w, ctx.ty.small, f.caption, {role: 'caption', sec: sec.id, field: 'caption', color: MUTED, bg: box.bg}) : null;
  if (v === 'full' || (!f.title && !f.body)) {
    const h = flexH(ctx, sec, ctx.slide ? 380 : 150, ctx.slide ? 600 : 300);
    const ph = photoEl(ctx, sec, 'photo', f.photo, box.x, 0, box.w, h);
    const head = f.title ? titleBlock(ctx, sec, box, 'h2') : null;
    const body = f.body ? paras(ctx, sec, 'body', box) : null;
    return Object.assign(stack([head, blk(h, [ph]), body, cap && blk(cap.h, [cap])], 8 * s), {flex: true});
  }
  const g = 20 * s; const pw = box.w * 0.44; const tw = box.w - pw - g;
  const px = v === 'right' ? box.x + tw + g : box.x; const tx0 = v === 'right' ? box.x : box.x + pw + g;
  const tb = stack([f.title ? titleBlock(ctx, sec, {x: tx0, w: tw, bg: box.bg}, 'h2') : null, f.body ? paras(ctx, sec, 'body', {x: tx0, w: tw, bg: box.bg}) : null], 8 * s);
  const h = Math.max(tb.h, flexH(ctx, sec, ctx.slide ? 360 : 140, ctx.slide ? 560 : 240));
  const els = [photoEl(ctx, sec, 'photo', f.photo, px, 0, pw, h)].concat(shift(tb.els, 0, Math.max(0, (h - tb.h) / 2)));
  /* the caption sits under the photo, so it is measured at the photo's width */
  const cap2 = f.caption ? tx(ctx, px, 0, pw, ctx.ty.small, f.caption, {role: 'caption', sec: sec.id, field: 'caption', color: MUTED, bg: box.bg}) : null;
  return Object.assign(stack([blk(h, els), cap2 && blk(cap2.h, [cap2])], 6 * s), {flex: true});
};
B.collage = (ctx, sec, box) => {
  const ps = sec.fields.photos || []; const s = ctx.s; const g = 8 * s;
  const n = Math.max(1, ps.length);
  /* a photo strip can be slimmer than a grid, so a full one-pager keeps its photography */
  const h = flexH(ctx, sec, ctx.slide ? 360 : sec.variant === 'strip' ? 105 : 150, ctx.slide ? 600 : 280);
  const els = [];
  const at = (i, x, y, w, hh) => els.push(photoEl(ctx, sec, 'photos.' + i, ps[i], x, y, w, hh));
  if (sec.variant === 'strip' && n >= 2) {
    /* photo strip: photos edge to edge in one row, across the full page width on letter pages */
    const x0 = ctx.slide ? box.x : 0, w0 = ctx.slide ? box.w : ctx.fmt.w; const k = Math.min(n, 4); const w = w0 / k; const hh = Math.min(h, w * (ctx.slide ? 0.75 : 0.9));
    for (let i = 0; i < k; i++) els.push(photoEl(ctx, sec, 'photos.' + i, ps[i], x0 + i * w, 0, w, hh, {bleed: !ctx.slide}));
    const cap = sec.fields.caption ? tx(ctx, box.x, 0, box.w, ctx.ty.small, sec.fields.caption, {role: 'caption', sec: sec.id, field: 'caption', color: MUTED, bg: box.bg}) : null;
    return Object.assign(stack([blk(hh, els), cap && blk(cap.h, [cap])], 6 * s), {flex: true});
  }
  if (n === 1) at(0, box.x, 0, box.w, h);
  else if (n === 2) { const w = (box.w - g) / 2; at(0, box.x, 0, w, h); at(1, box.x + w + g, 0, w, h); }
  else if (n === 3 && sec.variant === 'mosaic') { const w1 = box.w * 0.6; const w2 = box.w - w1 - g; at(0, box.x, 0, w1, h); at(1, box.x + w1 + g, 0, w2, (h - g) / 2); at(2, box.x + w1 + g, (h + g) / 2, w2, (h - g) / 2); }
  else if (n === 3) { const w = (box.w - 2 * g) / 3; [0, 1, 2].forEach(i => at(i, box.x + i * (w + g), 0, w, h)); }
  else { const w = (box.w - g) / 2; const hh = (h - g) / 2; [0, 1, 2, 3].forEach(i => at(i, box.x + (i % 2) * (w + g), Math.floor(i / 2) * (hh + g), w, hh)); }
  const cap = sec.fields.caption ? tx(ctx, box.x, 0, box.w, ctx.ty.small, sec.fields.caption, {role: 'caption', sec: sec.id, field: 'caption', color: MUTED, bg: box.bg}) : null;
  return Object.assign(stack([blk(h, els), cap && blk(cap.h, [cap])], 6 * s), {flex: true});
};
B.quote = (ctx, sec, box) => {
  const f = sec.fields; const s = ctx.s;
  if (sec.variant === 'large') {
    /* a statement quote: large type with a bold accent bar */
    const bx = 9 * s, ix = box.x + bx + 18 * s, iw = box.w - bx - 18 * s;
    const q = tx(ctx, ix, 0, iw, Object.assign({}, ctx.ty.quote, {size: ctx.ty.quote.size * (ctx.slide ? 1.45 : 1.55), lineHeight: 1.24}), '“' + String(f.text || '').replace(/^["“”\s]+|["“”\s]+$/g, '') + '”', {role: 'quote', sec: sec.id, field: 'text', color: box.bg === ctx.c.paper ? INK : onColor(box.bg), bg: box.bg});
    const a = f.attribution ? tx(ctx, ix, 0, iw, ctx.ty.label, '— ' + f.attribution, {role: 'label', sec: sec.id, field: 'attribution', color: accentText(ctx.c, box.bg), bg: box.bg}) : null;
    const inner = stack([q && blk(q.h, [q]), a && blk(a.h, [a])], 12 * s);
    return blk(inner.h, [{type: 'rect', id: ctx.id('qbar'), role: 'decor', sec: sec.id, x: box.x, y: 0, w: bx, h: inner.h, fill: ctx.c.acc}].concat(inner.els));
  }
  if (sec.variant === 'band') {
    const bg = ctx.c.tint; const pad = 22 * s;
    const q = tx(ctx, box.x + pad, 0, box.w - 2 * pad, Object.assign({}, ctx.ty.quote, {size: ctx.ty.quote.size * 1.08}), '“' + String(f.text || '').replace(/^["“”\s]+|["“”\s]+$/g, '') + '”', {role: 'quote', sec: sec.id, field: 'text', color: INK, bg, align: 'center'});
    const a = f.attribution ? tx(ctx, box.x + pad, 0, box.w - 2 * pad, ctx.ty.label, f.attribution, {role: 'label', sec: sec.id, field: 'attribution', color: accentText(ctx.c, bg), bg, align: 'center'}) : null;
    const inner = stack([q && blk(q.h, [q]), a && blk(a.h, [a])], 10 * s);
    return blk(inner.h + 2 * pad, [{type: 'rect', id: ctx.id('qband'), role: 'panel', sec: sec.id, x: box.x, y: 0, w: box.w, h: inner.h + 2 * pad, fill: bg}].concat(shift(inner.els, 0, pad)));
  }
  const mark = tx(ctx, box.x, 0, 40 * s, Object.assign({}, ctx.ty.display, {size: ctx.ty.display.size * 1.3}), '“', {role: 'decor', sec: sec.id, color: ctx.c.acc, bg: box.bg, maxLines: 1});
  const qx = box.x + 34 * s, qw = box.w - 34 * s;
  const q = tx(ctx, qx, 0, qw, ctx.ty.quote, String(f.text || '').replace(/^["“”\s]+|["“”\s]+$/g, ''), {role: 'quote', sec: sec.id, field: 'text', color: box.bg === ctx.c.paper ? INK : onColor(box.bg), bg: box.bg});
  const a = f.attribution ? tx(ctx, qx, 0, qw, ctx.ty.label, '— ' + f.attribution, {role: 'label', sec: sec.id, field: 'attribution', color: accentText(ctx.c, box.bg), bg: box.bg}) : null;
  const inner = stack([q && blk(q.h, [q]), a && blk(a.h, [a])], 8 * s);
  return blk(Math.max(inner.h, mark ? mark.h * 0.6 : 0), [mark && Object.assign(mark, {h: mark.h * 0.6})].concat(inner.els).filter(Boolean));
};
B.story = (ctx, sec, box) => {
  const f = sec.fields; const s = ctx.s;
  const textBox = w => ({x: 0, w, bg: box.bg});
  if (sec.variant === 'stacked' || !f.photo) {
    const h = f.photo ? flexH(ctx, sec, ctx.slide ? 300 : 130, ctx.slide ? 480 : 220) : 0;
    const head = f.title ? titleBlock(ctx, sec, box, 'h2') : null;
    const ps = paraParts(ctx, sec, 'body', box);
    const att = f.attribution ? tx(ctx, box.x, 0, box.w, ctx.ty.label, f.attribution, {role: 'label', sec: sec.id, field: 'attribution', color: accentText(ctx.c, box.bg), bg: box.bg}) : null;
    const first = stack([f.photo ? blk(h, [photoEl(ctx, sec, 'photo', f.photo, box.x, 0, box.w, h)]) : null, head, ps[0]], 10 * s);
    const parts = [first].concat(ps.slice(1), att ? [blk(att.h, [att])] : []);
    return Object.assign(stack(parts, 8 * s), {parts, partGap: 8 * s, flex: !!f.photo});
  }
  const g = 20 * s; const pw = box.w * 0.38; const tw = box.w - pw - g; const tx0 = box.x + pw + g;
  const tb = stack([f.title ? titleBlock(ctx, sec, {x: tx0, w: tw, bg: box.bg}, 'h2') : null, f.body ? paras(ctx, sec, 'body', {x: tx0, w: tw, bg: box.bg}) : null,
    f.attribution ? (e => blk(e.h, [e]))(tx(ctx, tx0, 0, tw, ctx.ty.label, f.attribution, {role: 'label', sec: sec.id, field: 'attribution', color: accentText(ctx.c, box.bg), bg: box.bg})) : null], 8 * s);
  const h = Math.max(tb.h, flexH(ctx, sec, ctx.slide ? 300 : 150, ctx.slide ? 520 : 260));
  void textBox;
  return blk(h, [photoEl(ctx, sec, 'photo', f.photo, box.x, 0, pw, h)].concat(tb.els), {flex: true});
};
B.partners = (ctx, sec, box) => {
  const items = sec.fields.items || []; const s = ctx.s;
  const head = stack([sec.fields.title ? titleBlock(ctx, sec, box, 'h2') : null, introLine(ctx, sec, box)], 8 * s);
  if (sec.variant === 'inline') {
    const e = tx(ctx, box.x, 0, box.w, ctx.ty.body, items.map(i => i.name).join('  ·  '), {role: 'body', sec: sec.id, field: 'items', color: INK, bg: box.bg});
    return stack([head, e && blk(e.h, [e])], 10 * s);
  }
  const n = ctx.slide ? 3 : items.length > 8 ? 3 : 2; const g = 16 * s; const w = (box.w - g * (n - 1)) / n;
  const per = Math.ceil(items.length / n); const cols = [];
  for (let c = 0; c < n; c++) {
    const list = items.slice(c * per, (c + 1) * per);
    const els = []; let y = 0;
    list.forEach(it => { const e = tx(ctx, box.x + c * (w + g) + 10 * s, y, w - 10 * s, ctx.ty.body, it.name, {role: 'body', sec: sec.id, field: 'items.' + it.id + '.name', color: INK, bg: box.bg}); els.push({type: 'rect', id: ctx.id('dot'), role: 'decor', sec: sec.id, x: box.x + c * (w + g), y: y + ctx.ty.body.size * 0.45, w: 4 * s, h: 4 * s, fill: ctx.c.acc}); els.push(e); y += e.h + 3 * s; });
    cols.push({h: y, els});
  }
  const grid = {h: Math.max(0, ...cols.map(c => c.h)), els: [].concat(...cols.map(c => c.els))};
  return stack([head, grid], 10 * s);
};
B.timeline = (ctx, sec, box) => {
  const items = sec.fields.items || []; const s = ctx.s;
  const head = sec.fields.title ? titleBlock(ctx, sec, box, 'h2') : null;
  if (sec.variant === 'horizontal' && items.length) {
    const n = Math.min(4, items.length); const g = 14 * s; const w = (box.w - g * (n - 1)) / n;
    const rows = [];
    for (let i = 0; i < items.length; i += n) {
      const cs = items.slice(i, i + n).map((it, j) => { const x = box.x + j * (w + g); return stack([blk(14 * s, [{type: 'ellipse', id: ctx.id('dot'), role: 'decor', sec: sec.id, x, y: 0, w: 12 * s, h: 12 * s, fill: ctx.c.acc}]), ...[tx(ctx, x, 0, w, ctx.ty.label, it.when, {role: 'label', sec: sec.id, field: 'items.' + it.id + '.when', color: accentText(ctx.c, box.bg), bg: box.bg}), tx(ctx, x, 0, w, ctx.ty.h3, it.title, {role: 'itemTitle', sec: sec.id, field: 'items.' + it.id + '.title', color: INK, bg: box.bg}), tx(ctx, x, 0, w, ctx.ty.body, it.body, {role: 'body', sec: sec.id, field: 'items.' + it.id + '.body', color: INK, bg: box.bg})].filter(Boolean).map(e => blk(e.h, [e]))], 5 * s); });
      const els = [{type: 'line', id: ctx.id('tl'), role: 'decor', sec: sec.id, x1: box.x, y1: 6 * s, x2: box.x + box.w, y2: 6 * s, color: RULE, width: 1.5}]; cs.forEach(c => els.push(...c.els)); rows.push({h: Math.max(...cs.map(c => c.h)), els});
    }
    const parts = head ? [stack([head, rows[0]], 12 * s)].concat(rows.slice(1)) : rows;
    return Object.assign(stack(parts, 14 * s), {parts, partGap: 14 * s});
  }
  const lw = 92 * s;
  const rows = items.map(it => {
    const when = tx(ctx, box.x, 0, lw - 14 * s, ctx.ty.label, it.when, {role: 'label', sec: sec.id, field: 'items.' + it.id + '.when', color: accentText(ctx.c, box.bg), bg: box.bg});
    const right = stack([tx(ctx, box.x + lw, 0, box.w - lw, ctx.ty.h3, it.title, {role: 'itemTitle', sec: sec.id, field: 'items.' + it.id + '.title', color: INK, bg: box.bg}), tx(ctx, box.x + lw, 0, box.w - lw, ctx.ty.body, it.body, {role: 'body', sec: sec.id, field: 'items.' + it.id + '.body', color: INK, bg: box.bg})].filter(Boolean).map(e => blk(e.h, [e])), 4 * s);
    const h = Math.max(when ? when.h : 0, right.h) + 12 * s;
    return {h, els: [when, {type: 'line', id: ctx.id('tl'), role: 'decor', sec: sec.id, x1: box.x + lw - 8 * s, y1: 0, x2: box.x + lw - 8 * s, y2: h, color: ctx.c.acc, width: 1.5}].concat(right.els).filter(Boolean)};
  });
  const parts = head ? (rows.length ? [stack([head, rows[0]], 12 * s)].concat(rows.slice(1)) : [head]) : rows;
  return Object.assign(stack(parts, 0), {parts, partGap: 0});
};
B.steps = (ctx, sec, box) => {
  const items = sec.fields.items || []; const s = ctx.s;
  const head = sec.fields.title ? titleBlock(ctx, sec, box, 'h2') : null;
  const fg = box.bg === ctx.c.paper ? INK : onColor(box.bg);
  const numEl = (i, x) => [{type: 'ellipse', id: ctx.id('num'), role: 'decor', sec: sec.id, x, y: 0, w: 22 * s, h: 22 * s, fill: ctx.c.acc}, Object.assign(tx(ctx, x, 0, 22 * s, Object.assign({}, ctx.ty.strong, {size: 11 * s}), String(i + 1), {role: 'decor', align: 'center', color: onColor(ctx.c.acc), bg: ctx.c.acc, maxLines: 1}), {y: (22 * s - 11 * s * 1.2) / 2 + 1})];
  let rows;
  if (sec.variant === 'row' && items.length) {
    const n = Math.min(4, items.length); const g = 16 * s; const w = (box.w - g * (n - 1)) / n; rows = [];
    for (let i = 0; i < items.length; i += n) {
      const cs = items.slice(i, i + n).map((it, j) => { const x = box.x + j * (w + g); return stack([blk(22 * s, numEl(i + j, x)), ...[tx(ctx, x, 0, w, ctx.ty.h3, it.title, {role: 'itemTitle', sec: sec.id, field: 'items.' + it.id + '.title', color: fg, bg: box.bg}), tx(ctx, x, 0, w, ctx.ty.body, it.body, {role: 'body', sec: sec.id, field: 'items.' + it.id + '.body', color: fg, bg: box.bg})].filter(Boolean).map(e => blk(e.h, [e]))], 7 * s); });
      const els = []; cs.forEach(c => els.push(...c.els)); rows.push({h: Math.max(...cs.map(c => c.h)), els});
    }
  } else {
    const ix = 34 * s;
    rows = items.map((it, i) => { const t = stack([tx(ctx, box.x + ix, 0, box.w - ix, ctx.ty.h3, it.title, {role: 'itemTitle', sec: sec.id, field: 'items.' + it.id + '.title', color: fg, bg: box.bg}), tx(ctx, box.x + ix, 0, box.w - ix, ctx.ty.body, it.body, {role: 'body', sec: sec.id, field: 'items.' + it.id + '.body', color: fg, bg: box.bg})].filter(Boolean).map(e => blk(e.h, [e])), 3 * s); return {h: Math.max(22 * s, t.h), els: numEl(i, box.x).concat(shift(t.els, 0, 2 * s))}; });
  }
  const g = 12 * s;
  const parts = head ? (rows.length ? [stack([head, rows[0]], 12 * s)].concat(rows.slice(1)) : [head]) : rows;
  return Object.assign(stack(parts, g), {parts, partGap: g});
};
B.cta = (ctx, sec, box) => {
  const f = sec.fields; const s = ctx.s; const pad = 22 * s;
  if (sec.variant === 'statement' && f.title) {
    /* the ask large on the left, the details on the right, framed by a heavy accent rule */
    const g = 24 * s; const lw = box.w * 0.46; const rx = box.x + lw + g, rw = box.w - lw - g; const top = 6 * s + 16 * s;
    const t = tx(ctx, box.x, 0, lw, Object.assign({}, ctx.ty.h2, {size: ctx.ty.h2.size * 1.45}), f.title, {role: 'heading', sec: sec.id, field: 'title', color: accentText(ctx.c, box.bg), bg: box.bg, maxLines: 4});
    const right = stack([f.body ? (e => blk(e.h, [e]))(tx(ctx, rx, 0, rw, ctx.ty.body, f.body, {role: 'body', sec: sec.id, field: 'body', color: box.bg === ctx.c.paper ? INK : onColor(box.bg), bg: box.bg})) : null,
      f.action ? (e => blk(e.h, [e]))(tx(ctx, rx, 0, rw, ctx.ty.strong, f.action, {role: 'action', sec: sec.id, field: 'action', color: accentText(ctx.c, box.bg), bg: box.bg})) : null], 8 * s);
    const h = Math.max(t ? t.h : 0, right.h);
    return blk(top + h, [{type: 'rect', id: ctx.id('ctarule'), role: 'decor', sec: sec.id, x: box.x, y: 0, w: box.w, h: 6 * s, fill: ctx.c.acc}, t && Object.assign(t, {y: top})].concat(shift(right.els, 0, top)).filter(Boolean));
  }
  const band = sec.variant === 'band'; const bg = band ? ctx.c.acc : box.bg;
  const fg = band ? onColor(bg) : INK;
  const w = box.w - 2 * pad;
  const t = tx(ctx, box.x + pad, 0, w, Object.assign({}, ctx.ty.h2, {size: ctx.ty.h2.size * 1.12}), f.title, {role: 'heading', sec: sec.id, field: 'title', color: fg, bg, align: sec.style.align, maxLines: 3});
  const b = tx(ctx, box.x + pad, 0, w, ctx.ty.body, f.body, {role: 'body', sec: sec.id, field: 'body', color: fg, bg, align: sec.style.align});
  const a = tx(ctx, box.x + pad, 0, w, ctx.ty.strong, f.action, {role: 'action', sec: sec.id, field: 'action', color: band ? fg : accentText(ctx.c, bg), bg, align: sec.style.align});
  const inner = stack([t && blk(t.h, [t]), b && blk(b.h, [b]), a && blk(a.h, [a])], 8 * s);
  const h = inner.h + 2 * pad;
  const frame = band ? {type: 'rect', id: ctx.id('cta'), role: 'panel', sec: sec.id, x: box.x, y: 0, w: box.w, h, fill: bg} : {type: 'rect', id: ctx.id('cta'), role: 'panel', sec: sec.id, x: box.x, y: 0, w: box.w, h, fill: ctx.c.paper, stroke: ctx.c.acc, strokeWidth: 2 * s};
  return blk(h, [frame].concat(shift(inner.els, 0, pad)));
};
B.contact = (ctx, sec, box) => {
  const f = sec.fields; const s = ctx.s;
  if (sec.variant === 'line') {
    const e = tx(ctx, box.x, 0, box.w, ctx.ty.strong, [f.title, f.body].filter(Boolean).join('  ·  ').replace(/\n+/g, '  ·  '), {role: 'body', sec: sec.id, field: 'body', color: INK, bg: box.bg, align: 'center'});
    return e ? blk(e.h, [e]) : blk(0, []);
  }
  const pad = 16 * s; const bg = ctx.c.tint;
  const t = tx(ctx, box.x + pad, 0, box.w - 2 * pad, ctx.ty.h3, f.title, {role: 'itemTitle', sec: sec.id, field: 'title', color: INK, bg});
  const b = tx(ctx, box.x + pad, 0, box.w - 2 * pad, ctx.ty.body, f.body, {role: 'body', sec: sec.id, field: 'body', color: INK, bg});
  const inner = stack([t && blk(t.h, [t]), b && blk(b.h, [b])], 5 * s);
  return blk(inner.h + 2 * pad, [{type: 'rect', id: ctx.id('contact'), role: 'panel', sec: sec.id, x: box.x, y: 0, w: box.w, h: inner.h + 2 * pad, fill: bg}].concat(shift(inner.els, 0, pad)));
};
B.sources = (ctx, sec, box) => { const e = tx(ctx, box.x, 0, box.w, Object.assign({}, ctx.ty.small, {size: ctx.ty.small.size * 0.92}), sec.fields.body, {role: 'sources', sec: sec.id, field: 'body', color: MUTED, bg: box.bg}); return e ? blk(e.h, [e]) : blk(0, []); };

/* build one section, with its tone panel (tinted, accent or dark background) when it has one; every element
   it draws is tagged with the section, so spacing and selection move and select it as one block */
function buildSection(ctx, sec, place){
  const b = buildSection0(ctx, sec, place);
  const tag = els => (els || []).forEach(e => { if (!e.sec) e.sec = sec.id; });
  tag(b.els); (b.parts || []).forEach(p => tag(p.els));
  return b;
}
function buildSection0(ctx, sec, place){
  const build = B[sec.type] || B.text;
  const tone = sec.style.tone;
  const empty = !Object.values(sec.fields).some(v => Array.isArray(v) ? v.length : v);
  if (empty) {
    const h = 54 * ctx.s;
    return {h, els: [{type: 'rect', id: ctx.id('empty'), role: 'placeholder', sec: sec.id, x: ctx.M, y: 0, w: ctx.CW, h, fill: ctx.c.tint, placeholderText: 'Empty ' + (TYPES[sec.type] || {}).label.toLowerCase() + ': add content or remove it'}]};
  }
  if (tone === 'plain' || sec.type === 'hero' || sec.type === 'cta' || (sec.type === 'quote' && sec.variant === 'band') || (sec.type === 'contact' && sec.variant === 'panel')) {
    const b = build(ctx, sec, {x: ctx.M, w: ctx.CW, bg: ctx.c.paper}, place);
    return b;
  }
  const pad = 18 * ctx.s; const bg = toneBg(ctx, tone);
  const inner = build(ctx, sec, {x: ctx.M + pad, w: ctx.CW - 2 * pad, bg}, place);
  return {h: inner.h + 2 * pad, flex: inner.flex, els: [{type: 'rect', id: ctx.id('tone'), role: 'panel', sec: sec.id, x: ctx.M, y: 0, w: ctx.CW, h: inner.h + 2 * pad, fill: bg}].concat(shift(inner.els, 0, pad))};
}

/* ---------- pages ---------- */
/* the official logo file, unchanged: white on dark backgrounds, full color on light ones, and on a paper-colored
   plate (clear space) when it sits over a photograph */
function logoEls(ctx, top, corner, y, h){
  const dark = top === 'dark';
  const a = ctx.brand.asset && ctx.brand.asset(dark ? 'logo-white' : 'logo-color');
  if (!a) return [];
  const w = h * a.w / a.h;
  const x = corner === 'center' ? (ctx.fmt.w - w) / 2 : corner === 'left' ? ctx.M : ctx.fmt.w - ctx.M - w;
  const out = [];
  if (top === 'photo') { const p = 0.22 * h; out.push({type: 'rect', id: ctx.id('logoplate'), role: 'logoPlate', x: x - p, y: y - p, w: w + 2 * p, h: h + 2 * p, fill: '#FFFFFF', radius: 3}); }
  out.push({type: 'image', id: ctx.id('logo'), role: 'logo', src: a.src, assetKey: a.key, x, y, w, h, fit: 'contain', decorative: false});
  return out;
}
function footerEls(ctx, n, total){
  const W = ctx.fmt.w, H = ctx.fmt.h, M = ctx.M, s = ctx.s;
  const contact = (ctx.brand.guide && ctx.brand.guide.contact) || {};
  const els = [{type: 'line', id: ctx.id('footline'), role: 'decor', x1: M, y1: H - 34 * s, x2: W - M, y2: H - 34 * s, color: RULE, width: 0.75}];
  els.push(T({id: ctx.id('footer'), role: 'footer', x: M, y: H - 28 * s, w: ctx.CW - 60 * s, h: 12 * s, text: 'Arts Bridging the Gap' + (contact.websiteLabel ? '  ·  ' + contact.websiteLabel : ''), font: ctx.ty.label.font, weight: ctx.ty.label.weight, size: 7 * s, color: MUTED, upper: true, letterSpacing: 0.5 * s, bg: ctx.c.paper, maxLines: 1}));
  if (total > 1) els.push(T({id: ctx.id('pageno'), role: 'footer', x: W - M - 40 * s, y: H - 28 * s, w: 40 * s, h: 12 * s, text: String(n), font: ctx.ty.label.font, weight: ctx.ty.label.weight, size: 7 * s, color: MUTED, align: 'right', bg: ctx.c.paper, maxLines: 1}));
  return els;
}
/* letter pages: stack the sections, split what can split, keep headings with what follows */
function flowLetter(ctx, sections){
  const W = ctx.fmt.w, H = ctx.fmt.h, s = ctx.s;
  const TOP = ctx.M, LOGO_Y = 24, LOGO_H = 34;
  const BOTTOM = H - 46;
  const pages = []; let page = null, y = 0;
  const boxes = []; const placed = [];
  const newPage = () => { page = {w: W, h: H, bg: ctx.c.paper, els: [], n: pages.length + 1, secs: []}; pages.push(page); y = pages.length === 1 ? TOP + LOGO_H + 6 : TOP; };
  newPage();
  let total = 0;
  const put = (b, sec, gapBefore, part) => {
    const at = y + gapBefore;
    page.els.push(...shift(b.els, 0, at));
    boxes.push({sec: sec.id, page: pages.length - 1, x: ctx.M, y: at, w: ctx.CW, h: b.h, part: part || 0});
    page.secs.push({sec: sec.id, y: at, h: b.h, flex: !!b.flex, part: part || 0, gap: gapBefore});
    y = at + b.h;
  };
  sections.forEach((sec, idx) => {
    const first = idx === 0;
    const b = buildSection(ctx, sec, {first, index: idx});
    total += b.h + (idx ? (sec.style.spacing === 'tight' ? ctx.gap * 0.55 : sec.style.spacing === 'loose' ? ctx.gap * 1.5 : ctx.gap) : 0) + (first && !b.bleedTop ? (sec.type === 'hero' ? TOP - 6 : TOP + LOGO_H + 6) : 0);
    if (first && b.bleedTop) { page.els.push(...b.els); boxes.push({sec: sec.id, page: 0, x: 0, y: 0, w: W, h: b.h, part: 0}); page.secs.push({sec: sec.id, y: 0, h: b.h, flex: !!b.flex, part: 0, gap: 0, bleed: true}); y = b.h; page.topKind = b.topKind; placed.push(sec.id); return; }
    if (first && sec.type === 'hero') { y = TOP - 6; }
    const gap = page.secs.length ? (sec.style.spacing === 'tight' ? ctx.gap * 0.55 : sec.style.spacing === 'loose' ? ctx.gap * 1.5 : ctx.gap) : 0;
    if (sec.pageBreak && page.secs.length) newPage();
    const avail = BOTTOM - y - (page.secs.length ? gap : 0);
    if (b.h <= avail) { put(b, sec, page.secs.length ? gap : 0); placed.push(sec.id); return; }
    /* split at part boundaries: the largest prefix that fits, at least the first part (title stays with content) */
    if (b.parts && b.parts.length > 1) {
      let rest = b.parts.slice(); let partNo = 0; let g = page.secs.length ? gap : 0;
      while (rest.length) {
        const room = BOTTOM - y - g;
        let k = 0, hh = 0;
        for (let i = 0; i < rest.length; i++) { const nh = hh + (i ? b.partGap || 0 : 0) + rest[i].h; if (nh <= room) { hh = nh; k = i + 1; } else break; }
        if (k === 0) { if (page.secs.length) { newPage(); g = 0; continue; } k = 1; }
        const chunk = stack(rest.slice(0, k), b.partGap || 0);
        put(chunk, sec, g, partNo++);
        rest = rest.slice(k);
        if (rest.length) { newPage(); g = 0; }
      }
      placed.push(sec.id); return;
    }
    if (page.secs.length) newPage();
    put(b, sec, 0); placed.push(sec.id);
  });
  return {pages, boxes, BOTTOM, TOP, total};
}
/* slides: one section per slide; long lists continue on another slide when the deck allows it */
function flowSlides(ctx, sections){
  const W = ctx.fmt.w, H = ctx.fmt.h;
  const TOP = 64, BOTTOM = H - 70;
  const pages = []; const boxes = [];
  sections.forEach((sec, idx) => {
    const cover = sec.type === 'hero';
    const b = buildSection(ctx, sec, {first: cover, index: idx});
    const mk = () => { const p = {w: W, h: H, bg: ctx.c.paper, els: [], n: pages.length + 1, secs: [], cover}; pages.push(p); return p; };
    if (cover) { const p = mk(); const yy = b.bleedTop ? 0 : Math.max(TOP, (H - b.h) / 2); p.els.push(...shift(b.els, 0, yy)); p.secs.push({sec: sec.id, y: yy, h: b.h, flex: !!b.flex, part: 0, gap: 0, bleed: !!b.bleedTop}); boxes.push({sec: sec.id, page: pages.length - 1, x: b.bleedTop ? 0 : ctx.M, y: yy, w: b.bleedTop ? W : ctx.CW, h: b.h, part: 0}); p.topKind = b.bleedTop ? b.topKind : 'light'; return; }
    const room = BOTTOM - TOP;
    const chunks = [];
    if (b.h > room && b.parts && b.parts.length > 1 && ctx.doc.settings.allowMore) {
      let rest = b.parts.slice();
      while (rest.length) { let k = 0, hh = 0; for (let i = 0; i < rest.length; i++) { const nh = hh + (i ? b.partGap || 0 : 0) + rest[i].h; if (nh <= room) { hh = nh; k = i + 1; } else break; } if (!k) k = 1; chunks.push(stack(rest.slice(0, k), b.partGap || 0)); rest = rest.slice(k); }
    } else chunks.push(b);
    chunks.forEach((c, part) => {
      const p = mk();
      /* short slides sit in the optical middle instead of hanging at the top */
      const centered = ['quote', 'cta', 'stats', 'contact', 'intro'].includes(sec.type) || c.h < room * 0.62;
      const yy = centered && c.h < room ? TOP + (room - c.h) * 0.42 : TOP;
      p.els.push(...shift(c.els, 0, yy));
      p.secs.push({sec: sec.id, y: yy, h: c.h, flex: !!c.flex, part, gap: 0});
      boxes.push({sec: sec.id, page: pages.length - 1, x: ctx.M, y: yy, w: ctx.CW, h: c.h, part});
    });
  });
  return {pages, boxes, BOTTOM, TOP};
}
function decorate(ctx, res){
  const total = res.pages.length;
  res.pages.forEach((p, i) => {
    if (ctx.slide) {
      if (p.cover) p.els.push(...logoEls(ctx, p.topKind, ctx.doc.settings.logoCorner, 40, 64));
      else p.els.push(...logoEls(ctx, 'light', 'right', ctx.fmt.h - 58, 34));
      if (!p.cover) p.els.push(T({id: ctx.id('pageno'), role: 'footer', x: ctx.M, y: ctx.fmt.h - 46, w: 80, h: 20, text: String(i + 1), font: ctx.ty.label.font, weight: ctx.ty.label.weight, size: 13, color: MUTED, bg: ctx.c.paper, maxLines: 1}));
      return;
    }
    /* a centered campaign opening puts the official wordmark centered above the headline */
    const centered = i === 0 && ctx.art.center && ((ctx.doc.sections.find(x => x.type === 'hero') || {}).style || {}).align === 'center';
    if (i === 0) p.els.push(...logoEls(ctx, p.topKind || 'light', centered ? 'center' : ctx.doc.settings.logoCorner, 24, 34));
    p.els.push(...footerEls(ctx, i + 1, total));
  });
  /* organic squiggles at the page edges, only where they clear every piece of content (drawn first, under everything) */
  if (ctx.art.level) res.pages.forEach((p, i) => {
    const n = (ctx.slide ? p.cover : i === 0) ? ctx.art.first : ctx.art.rest;
    const first = ctx.slide ? p.cover : i === 0;
    const o = {W: ctx.fmt.w, H: ctx.fmt.h, scale: ctx.s, stroke: ctx.art.stroke, seed: (ctx.doc.id || '') + ':' + i + ':' + (ctx.doc.title || ''), idOf: ctx.id};
    /* the full palette adds organic color shapes bleeding off the edges and, in Bold, a burst of marks */
    const blobs = ctx.art.colors ? blobsFor(p, first ? ctx.art.blobFirst : ctx.art.blobRest, Object.assign({}, o, {colors: ctx.art.colors.blobs})) : [];
    const ms = motifsFor(p, n, Object.assign({}, o, {colors: ctx.art.colors ? ctx.art.colors.strokes : null}));
    const marks = ctx.art.colors && ctx.art.bursts && first ? burstFor({els: p.els.concat(blobs)}, Object.assign({}, o, {color: ctx.art.colors.marks})) : [];
    if (blobs.length || ms.length || marks.length) p.els.unshift(...blobs, ...ms, ...marks);
  });
  return res;
}

function applyFixes(doc, fixes){
  const sets = fixes.filter(f => f.op === 'set'); if (!sets.length) return doc;
  const d = JSON.parse(JSON.stringify(doc));
  sets.forEach(f => { const s = d.sections.find(x => x.id === f.section); if (!s) return; const [k, a, b] = f.field.split('.'); if (a == null) s.fields[k] = f.value; else { const it = (s.fields[k] || []).find(x => x.id === a); if (it) it[b] = f.value; } });
  return d;
}
function fieldOf(doc, secId, path){ const s = doc.sections.find(x => x.id === secId); if (!s) return ''; const [k, a, b] = path.split('.'); if (a == null) return s.fields[k]; const it = (s.fields[k] || []).find(x => x.id === a); return it ? it[b] : ''; }
/* how full the content area of a page is (0..1) */
function fillOf(res, i){ const p = res.pages[i]; if (!p || !p.secs.length) return 0; const last = p.secs[p.secs.length - 1]; const top = p.secs[0].bleed ? 0 : res.TOP; return Math.min(1, (last.y + last.h - top) / (res.BOTTOM - top)); }
function excessOf(res, max){
  /* a one-page document: how far the stacked content runs past the page (splitting doesn't make it fit) */
  if (max === 1 && res.total != null) return Math.max(res.pages.length > 1 ? 1 : 0, Math.round(res.total - res.BOTTOM));
  if (res.pages.length <= max) return 0;
  /* height that spills past the page limit */
  let ex = 0; res.pages.slice(max).forEach(p => p.secs.forEach(s => { ex += s.h + (s.gap || 0); }));
  return ex;
}
function run(doc, ts, brand, state){
  const ctx = makeCtx(doc, ts, brand, state);
  const secs = doc.sections.filter(s => !(state.hidden || []).includes(s.id)).map(s => state.variants && state.variants[s.id] ? Object.assign({}, s, {variant: state.variants[s.id]}) : s);
  const res = ctx.slide ? flowSlides(ctx, secs) : flowLetter(ctx, secs);
  res.ctx = ctx; res.secs = secs;
  return res;
}
/* grow photos and spacing so a page uses its space well (never past each block's maximum) */
function distribute(doc, ts, brand, state, res){
  const max = pageLimit(doc);
  const planned = !!doc.settings.pages;
  const target = doc.category === 'one_pager' ? [0] : res.pages.map((p, i) => i).filter(i => i < res.pages.length - 1 || doc.format === 'slide' || planned);
  const flex = Object.assign({}, state.flex || {});
  let changed = false;
  target.forEach(i => {
    const p = res.pages[i]; if (!p) return;
    const last = p.secs[p.secs.length - 1]; if (!last) return;
    const free = (doc.format === 'slide' ? res.BOTTOM : res.BOTTOM) - (last.y + last.h);
    if (free < 12) return;
    const fl = p.secs.filter(s => s.flex && s.part === 0);
    if (!fl.length) return;
    const each = free / fl.length;
    fl.forEach(s => { flex[s.sec] = (flex[s.sec] || 0) + each; changed = true; });
  });
  if (!changed) return res;
  const st2 = Object.assign({}, state, {flex});
  let r2 = run(doc, ts, brand, st2);
  /* growing must not change the pagination; if it did, back off */
  if (r2.pages.length !== res.pages.length || (doc.category === 'one_pager' && r2.pages.length > max)) return res;
  r2.state = st2;
  return r2;
}
/* spread remaining space between sections on a one-pager, within the loose spacing limit */
function spread(res, pi){
  const p = res.pages[pi || 0]; if (!p || p.secs.length < 2) return;
  const last = p.secs[p.secs.length - 1]; const free = res.BOTTOM - (last.y + last.h);
  if (free < 8) return;
  const per = Math.min(free / (p.secs.length - 1), res.ctx.gap * 0.9);
  const offsets = new Map(); p.secs.forEach((s, i) => { offsets.set(s.sec + ':' + s.part, i * per); });
  p.els.forEach(e => { if (!e.sec) return; const k = e.sec + ':' + (e.part || 0); const o = offsets.get(e.sec + ':0'); if (!o) return; if (e.type === 'line') { e.y1 += o; e.y2 += o; } else { e.y += o; if (e.type === 'path') e.pts = e.pts.map((n, i) => i % 2 ? n + o : n); } });
  p.secs.forEach(s => { s.y += offsets.get(s.sec + ':' + s.part) || 0; });
  res.boxes.filter(b => b.page === (pi || 0)).forEach(b => { b.y += offsets.get(b.sec + ':' + b.part) || 0; });
}

/* the page limit: the exact count staff asked for, else the document's maximum */
export function pageLimit(doc){ return doc.category === 'one_pager' ? (doc.settings.allowMore ? doc.settings.maxPages : 1) : (doc.settings.pages || doc.settings.maxPages); }
/* every section measured on its own at full width (for page planning): height, splittable parts, and the room a page offers */
export function measureSections(doc, ts, brand){
  const ctx = makeCtx(doc, ts, brand, {density: doc.theme.density, variants: {}, hidden: [], flex: {}});
  const H = ctx.fmt.h;
  const secs = doc.sections.map((sec, idx) => {
    const b = buildSection(ctx, sec, {first: idx === 0, index: idx});
    const gap = sec.style.spacing === 'tight' ? ctx.gap * 0.55 : sec.style.spacing === 'loose' ? ctx.gap * 1.5 : ctx.gap;
    return {id: sec.id, type: sec.type, h: b.h, gap, bleedTop: !!b.bleedTop, parts: (b.parts || []).map(x => x.h), partGap: b.partGap || 0};
  });
  if (ctx.slide) return {slide: true, secs, room: (H - 70) - 64};
  const TOP = ctx.M, BOTTOM = H - 46, LOGO_H = 34;
  return {slide: false, secs, room: BOTTOM - TOP, firstRoom: BOTTOM - (TOP + LOGO_H + 6), heroRoom: BOTTOM - (TOP - 6), bleedRoom: BOTTOM};
}
/* ---------- the public entry point ---------- */
/* layoutDoc(doc, ts, brand, {auto}) → {pages, boxes, fixes, overflow, fill, steps}
 * auto: try the automatic corrections when the document is over its page limit. Sections whose layout staff
 * chose by hand (edited.__variant) keep it. */
export function layoutDoc(doc, ts, brand, opts){
  const o = opts || {};
  const max = pageLimit(doc); const limited = doc.category === 'one_pager' ? !doc.settings.allowMore : false;
  const steps = []; const fixes = [];
  let state = {density: doc.theme.density, variants: {}, hidden: [], flex: {}};
  let res = run(doc, ts, brand, state);
  const over = r => doc.format === 'slide' ? r.pages.length > max : r.pages.length > max;
  if (o.auto !== false && over(res)) {
    const cur = () => applyFixes(doc, fixes);
    /* 1. tighter spacing */
    for (const dn of ['compact', 'tight']) {
      if (!over(res) || state.density === dn || (dn === 'compact' && state.density === 'tight')) continue;
      const s2 = Object.assign({}, state, {density: dn}); const r2 = run(doc, ts, brand, s2);
      if (excessOf(r2, max) < excessOf(res, max)) { state = s2; res = r2; if (!steps.includes('Tightened the spacing')) steps.push('Tightened the spacing'); const fx = fixes.find(f => f.op === 'theme'); if (fx) fx.theme.density = dn; else fixes.push({op: 'theme', theme: {density: dn}}); }
    }
    /* 1b. Bold & Expressive keeps its colors and motifs but steps down to Signature-sized type */
    if (over(res) && artFor(doc).level === 2) {
      const s2 = Object.assign({}, state, {calm: true}); const r2 = run(doc, ts, brand, s2);
      if (excessOf(r2, max) < excessOf(res, max)) { state = s2; res = r2; steps.push('Used slightly smaller headlines'); }
    }
    /* 2. other column arrangements and variations: biggest sections first, keep whichever measures smallest.
       First the ones that keep every photo; dropping a hero photo is the last resort (step 5). */
    const lossy = (sec, v) => sec.type === 'hero' && sec.fields.photo && (v === 'band' || v === 'minimal');
    const variants = pass => {
      const sizes = new Map(); res.boxes.forEach(b => sizes.set(b.sec, (sizes.get(b.sec) || 0) + b.h));
      const order = doc.sections.filter(s => ALTS[s.type] && !(s.edited || {}).__variant && !(state.hidden || []).includes(s.id)).sort((a, b) => (sizes.get(b.id) || 0) - (sizes.get(a.id) || 0));
      for (const sec of order) {
        if (!over(res)) break;
        let best = null, bestEx = excessOf(res, max), bestH = sizes.get(sec.id) || 0;
        for (const v of ALTS[sec.type]) {
          if (v === (state.variants[sec.id] || sec.variant)) continue;
          if (lossy(sec, v) !== pass) continue;
          if ((sec.type === 'photo' || sec.type === 'story') && v !== 'full' && v !== 'stacked' && !sec.fields.body && !sec.fields.title) continue;
          const s2 = Object.assign({}, state, {variants: Object.assign({}, state.variants, {[sec.id]: v})});
          const r2 = run(cur(), ts, brand, s2); const ex = excessOf(r2, max);
          const h2 = r2.boxes.filter(b => b.sec === sec.id).reduce((a, b) => a + b.h, 0);
          if (ex < bestEx || (ex === bestEx && h2 < bestH - 4)) { best = {v, s2, r2}; bestEx = ex; bestH = h2; }
        }
        if (best) { state = best.s2; res = best.r2; steps.push((TYPES[sec.type] || {}).label + ': ' + best.v + ' layout'); fixes.push({op: 'variant', section: sec.id, variant: best.v}); }
      }
    };
    variants(false);
    /* 3. without Claude to condense: drop the last sentence of the longest multi-sentence passages (no claim is
       changed, the nonessential detail goes; quotes and staff-written text are never touched) */
    if (over(res) && o.trim) {
      for (let round = 0; round < 6 && over(res); round++) {
        const work = cur(); const cand = [];
        work.sections.forEach(sec => { if (sec.type === 'quote' || (state.hidden || []).includes(sec.id)) return; Object.entries(sec.fields).forEach(([k, v]) => { if (typeof v === 'string' && !(sec.edited || {})[k] && ['body', 'subtitle', 'intro'].includes(k)) cand.push({sec, k, v}); else if (Array.isArray(v) && k === 'items' && !(sec.edited || {})[k]) v.forEach(it => { if (it && typeof it.body === 'string') cand.push({sec, k: 'items.' + it.id + '.body', v: it.body}); }); }); });
        const pick = cand.filter(x => (x.v.match(/[.!?](\s|$)/g) || []).length >= 2).sort((a, b) => b.v.length - a.v.length)[0];
        if (!pick) break;
        const shorter = pick.v.replace(/\s*[^.!?]+[.!?]\s*$/, '').trim();
        if (!shorter || shorter === pick.v) break;
        const f2 = fixes.concat([{op: 'set', section: pick.sec.id, field: pick.k, value: shorter}]);
        const r2 = run(applyFixes(doc, f2), ts, brand, state);
        if (excessOf(r2, max) < excessOf(res, max)) { fixes.length = 0; fixes.push(...f2); res = r2; if (!steps.includes('Shortened the longest passages')) steps.push('Shortened the longest passages'); } else break;
      }
    }
    /* 4–5 remove content (optional sections, a hero photo) only if that actually makes it fit */
    const saved = {state, res, fixes: fixes.slice(), steps: steps.slice()};
    /* 4. leave out optional sections, least important (last listed) first */
    if (over(res)) {
      const opt = doc.sections.filter(s => s.optional).reverse();
      for (const sec of opt) { if (!over(res)) break; const s2 = Object.assign({}, state, {hidden: state.hidden.concat([sec.id])}); const r2 = run(cur(), ts, brand, s2); if (excessOf(r2, max) < excessOf(res, max)) { state = s2; res = r2; steps.push('Left out the optional ' + (TYPES[sec.type] || {}).label.toLowerCase()); fixes.push({op: 'remove', section: sec.id}); } }
    }
    /* 5. last resort before reporting: a hero without its photo */
    if (over(res)) variants(true);
    if (over(res)) { state = saved.state; res = saved.res; fixes.length = 0; fixes.push(...saved.fixes); steps.length = 0; steps.push(...saved.steps); }
  }
  /* 6. use the space well */
  const fixedDoc = applyFixes(doc, fixes);
  res = distribute(fixedDoc, ts, brand, state, res); state = res.state || state;
  /* how full each page is, measured before any spacing is spread out */
  const fill = res.pages.map((p, i) => fillOf(res, i));
  if (doc.category === 'one_pager' && res.pages.length === 1) spread(res);
  /* planned pages: the sections of a page that still has room share it, so a page never ends in a large empty block */
  else if (doc.format !== 'slide' && doc.settings.pages) res.pages.forEach((p, i) => { if (fillOf(res, i) < 0.92) spread(res, i); });
  decorate(res.ctx, res);
  const overflow = res.pages.length > max ? {pages: res.pages.length, max, excess: Math.round(excessOf(res, max)), canAddPages: !limited, options: limited ? ['condense', 'convert'] : ['condense', 'more_pages']} : null;
  return {hasLogoAsset: !!(brand && brand.asset && brand.asset('logo-color')), art: res.ctx.art, pages: res.pages.map(p => ({w: p.w, h: p.h, bg: p.bg, els: p.els})), boxes: res.boxes, fixes, steps, overflow, fill, state, area: {top: res.TOP, bottom: res.BOTTOM, margin: res.ctx.M, width: res.ctx.fmt.w, height: res.ctx.fmt.h}};
}
export { statNum };
