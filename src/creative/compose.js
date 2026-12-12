/* The Material Builder's layout system: four creative directions built from shared components (logo, headline,
 * paragraph, statistic, quote with highlighted words, framed photo, information panel, project facts, contact block
 * with QR code). Each direction arranges them its own way, and a seed picks among layout variants so regenerating gives
 * a fresh composition with the same content. Nothing here invents content: it only places what it is given.
 *
 * compose(C, brand, ts, opts) → pages [{w, h, bg, els}]
 *   C      content: headline, kicker, intro, sections, story, stats, quotes, photos, portrait, project(s), cta, contact,
 *          disciplines, values, sourcesNote, period, kind, audience
 *   brand  {guide, asset(key) → {src, w, h} | null}
 *   ts     typesetter (type.js), fonts preloaded
 */
export const FORMATS = {
  letter: {w: 612, h: 792, label: 'Letter page (8.5 × 11 in)', unit: 'pt', margin: 40},
  square: {w: 1080, h: 1080, label: 'Square social post (1080 × 1080)', unit: 'px', margin: 80},
  portrait45: {w: 1080, h: 1350, label: 'Portrait social post (1080 × 1350)', unit: 'px', margin: 80},
  slide: {w: 1440, h: 810, label: 'Presentation slide (16:9)', unit: 'pt', margin: 72},
};
export const ALL_FACES = [['anton', 400], ['lilita', 400], ['outfit', 300], ['outfit', 400], ['outfit', 600], ['poppins', 400], ['poppins', 600], ['poppins', 700], ['lato', 400], ['lato', 700], ['bitter', 600], ['bitter', 700]];

export function rng(seed){ let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
const pick = (r, list) => list[Math.floor(r() * list.length) % list.length];

/* split a quote into runs, highlighting the given phrases (exact, case-insensitive) */
export function quoteRuns(text, highlights, base, hl){
  const t = String(text || '');
  const marks = [];
  (highlights || []).forEach(hw => { const w = String(hw || '').trim(); if (!w) return; const i = t.toLowerCase().indexOf(w.toLowerCase()); if (i >= 0 && !marks.some(m => i < m[1] && i + w.length > m[0])) marks.push([i, i + w.length]); });
  marks.sort((a, b) => a[0] - b[0]);
  const runs = []; let at = 0;
  marks.forEach(([a, b]) => { if (a > at) runs.push(Object.assign({text: t.slice(at, a)}, base)); runs.push(Object.assign({text: t.slice(a, b), hl: true}, base, hl)); at = b; });
  if (at < t.length) runs.push(Object.assign({text: t.slice(at)}, base));
  return runs;
}
export const q = s => '“' + String(s || '').replace(/^["“”\s]+|["“”\s]+$/g, '') + '”';

import { flowDoc, deckSlides } from './flow.js';
export { T, logo, decor, photoEl, block, contactLine };
export function compose(C, brand, ts, opts){
  const o = opts || {};
  const fmt = FORMATS[o.format] || FORMATS.letter;
  const dir = o.direction || 'donor';
  const G = brand.guide; const D = G.directions[dir]; const P = D.palette;
  const r = rng(o.seed || 1);
  let n = 0; const id = p => p + '-' + (++n);
  const A = key => brand.asset(key);
  const ctx = {C, G, D, P, r, fmt, ts, A, id, dir, o};
  const kind = C.layout || 'onepager';
  /* the four foundational templates */
  if (kind === 'impact_report' || kind === 'partnership_packet') return fitFlow(ctx);
  if (kind === 'slide_deck') return deckSlides(ctx, {coverSlide, statsSlide, quoteSlide, projectSlide, ctaSlide});
  if (o.format === 'slide') return slides(ctx, kind);
  if (o.format === 'square' || o.format === 'portrait45') return social(ctx, kind);
  if (dir === 'donor') return donorLetter(ctx);
  if (dir === 'promo') return promoLetter(ctx);
  if (dir === 'editorial') return editorialLetter(ctx);
  return storyLetter(ctx);
}

/* letters keep to the requested length: if the measured layout runs over, the least important optional section goes */
function fitFlow(ctx){
  const target = ctx.o.pages || 1;
  let plan = (ctx.C.plan || []).slice(); let pages; const dropped = [];
  for (let guard = 0; guard < 10; guard++) {
    pages = flowDoc(Object.assign({}, ctx, {C: Object.assign({}, ctx.C, {plan})}));
    if (pages.length <= target) break;
    const cand = plan.filter(p => !p.required && !['closing', 'next_steps', 'cover'].includes(p.id)).sort((a, b) => a.priority - b.priority)[0];
    if (!cand) break;
    plan = plan.filter(p => p !== cand); dropped.push(cand.id);
  }
  pages.meta = {plan, dropped, target};
  return pages;
}

/* ---------- small builders ---------- */
const T = (x) => Object.assign({type: 'text', lineHeight: 1.22, align: 'left', valign: 'top'}, x);
function logo(ctx, x, y, h, variant){
  const a = ctx.A(variant === 'white' ? 'logo-white' : 'logo-color');
  if (!a) return [];
  const w = h * a.w / a.h;
  return [{type: 'image', id: ctx.id('logo'), role: 'logo', src: a.src, assetKey: a.key, x, y, w, h, fit: 'contain', decorative: false}];
}
function decor(ctx, key, x, y, w, extra){
  const a = ctx.A(key); if (!a) return [];
  const h = w * a.h / a.w;
  return [Object.assign({type: 'image', id: ctx.id('decor'), role: 'decor', decorative: true, src: a.src, assetKey: a.key, x, y, w, h, fit: 'contain'}, extra || {})];
}
function photoEl(ctx, ph, x, y, w, h, extra){
  if (!ph) return [];
  return [Object.assign({type: 'image', id: ctx.id('photo'), role: 'photo', src: ph.src, ref: ph.ref, assetId: ph.assetId, alt: ph.alt, x, y, w, h, fit: 'cover', focus: ph.focus || {x: 0.5, y: 0.4}}, extra || {})];
}
/* a text block that knows its height; returns [el, height] */
function block(ctx, x, y, w, el){
  const e = T(Object.assign({x, y, w}, el));
  if (e.h == null) e.h = ctx.ts.heightOf(e) + 1;
  return e;
}
function statEls(ctx, s, x, y, w, st){
  const out = [];
  const num = T({id: ctx.id('stat'), role: 'stat', ref: s.ref, x, y, w, h: st.numSize * 1.15, text: s.value, font: st.numFont, weight: st.numWeight || 400, size: st.numSize, minSize: st.numSize * 0.6, color: st.numColor, align: st.align || 'left', bg: st.bg, maxLines: 1});
  const lab = block(ctx, x, y + st.numSize * 1.15 + (st.gap || 2), w, {id: ctx.id('statlabel'), role: 'statlabel', ref: s.ref, text: s.label, font: st.labelFont, weight: st.labelWeight || 400, size: st.labelSize, minSize: st.labelSize * 0.85, color: st.labelColor, align: st.align || 'left', bg: st.bg, upper: !!st.upper});
  out.push(num, lab);
  return {els: out, h: num.h + (st.gap || 2) + lab.h};
}
function contactLine(G){ const c = G.contact || {}; return [c.websiteLabel || c.website, c.email, c.instagram].filter(Boolean).join('  ·  '); }
function sourcesEl(ctx, x, y, w, size, color, bg){
  if (!ctx.C.sourcesNote) return null;
  return block(ctx, x, y, w, {id: ctx.id('sources'), role: 'sources', text: ctx.C.sourcesNote, font: 'lato', weight: 400, size, minSize: size * 0.85, color, bg, lineHeight: 1.25});
}

/* ---------- Donor and Impact Reporting (Bannerman) ---------- */
function donorLetter(ctx){
  const {C, G, P, r, fmt, id} = ctx;
  const W = fmt.w, H = fmt.h, M = 44, CW = W - 2 * M;
  const pages = [];
  const ink = P.text, muted = P.muted, accentT = P.accentText || '#1A76A3', statT = P.statText || '#9A5708';
  const els = [];
  els.push(...decor(ctx, 'brushstroke-teal', W - 190, -70, 240, {opacity: 0.9}));
  els.push(...logo(ctx, M, 34, 54));
  els.push(T({id: id('kicker'), role: 'label', x: W - M - 300, y: 90, w: 300, h: 14, text: (C.kicker || 'Impact update') + (C.period ? ' · ' + C.period : ''), font: 'lato', weight: 700, size: 8.5, minSize: 7.5, color: muted, align: 'right', upper: true, bg: '#FFFFFF', maxLines: 2}));
  let y = 112;
  const hl = block(ctx, M, y, CW - 40, {id: id('headline'), role: 'headline', text: C.headline, font: 'bitter', weight: 700, size: 27, minSize: 20, color: ink, lineHeight: 1.12, bg: '#FFFFFF', maxLines: 3});
  els.push(hl); y += hl.h + 10;
  if (C.intro) { const it = block(ctx, M, y, CW, {id: id('intro'), role: 'body', text: C.intro, font: 'lato', weight: 400, size: 11.5, minSize: 10, color: ink, lineHeight: 1.38, bg: '#FFFFFF'}); els.push(it); y += it.h + 16; }
  /* hero: photo + story highlight or quote */
  const ph = (C.photos || [])[0];
  const story = C.story; const qt = (C.quotes || [])[0];
  const photoLeft = r() < 0.6;
  if (ph && (story || qt)) {
    const pw = 236, phh = 172;
    const px = photoLeft ? M : W - M - pw;
    els.push(...photoEl(ctx, ph, px, y, pw, phh));
    els.push({type: 'line', id: id('rule'), x1: px, y1: y + phh + 6, x2: px + pw, y2: y + phh + 6, color: P.accent, width: 2});
    const tx = photoLeft ? M + pw + 20 : M, tw = CW - pw - 20;
    let ty = y;
    if (story) {
      const st = block(ctx, tx, ty, tw, {id: id('storytitle'), role: 'subhead', text: story.title || 'One young artist’s story', font: 'bitter', weight: 600, size: 13.5, minSize: 11, color: accentT, bg: '#FFFFFF', maxLines: 2}); els.push(st); ty += st.h + 4;
      const sb = T({id: id('story'), role: 'body', ref: story.ref, x: tx, y: ty, w: tw, h: y + phh - ty + (qt ? -0 : 8), text: story.body, font: 'lato', weight: 400, size: 10.5, minSize: 9, color: ink, lineHeight: 1.36, bg: '#FFFFFF'}); els.push(sb);
    } else {
      els.push(T({id: id('quote'), role: 'quote', ref: qt.ref, x: tx, y: ty, w: tw, h: phh - 30, runs: quoteRuns(q(qt.text), qt.highlights, {}, {color: accentT}), font: 'lato', weight: 700, size: 13, minSize: 10, color: ink, lineHeight: 1.35, bg: '#FFFFFF'}));
      els.push(T({id: id('attr'), role: 'attribution', ref: qt.ref, x: tx, y: y + phh - 24, w: tw, h: 22, text: '— ' + qt.speaker + (qt.descriptor ? ', ' + qt.descriptor : ''), font: 'lato', weight: 400, size: 9.5, minSize: 8.5, color: muted, bg: '#FFFFFF', maxLines: 2}));
    }
    y += phh + 22;
  } else if (story) {
    const st = block(ctx, M, y, CW, {id: id('storytitle'), role: 'subhead', text: story.title || 'One young artist’s story', font: 'bitter', weight: 600, size: 13.5, minSize: 11, color: accentT, bg: '#FFFFFF'}); els.push(st); y += st.h + 4;
    const sb = block(ctx, M, y, CW, {id: id('story'), role: 'body', ref: story.ref, text: story.body, font: 'lato', weight: 400, size: 10.5, minSize: 9, color: ink, lineHeight: 1.36, bg: '#FFFFFF'}); els.push(sb); y += sb.h + 16;
  }
  /* statistics */
  const stats = (C.stats || []).slice(0, 4);
  if (stats.length) {
    const gap = 12, sw = (CW - gap * (stats.length - 1)) / stats.length, sh = 92;
    els.push(T({id: id('stathead'), role: 'label', x: M, y, w: CW, h: 14, text: C.statsTitle || 'Our impact', font: 'lato', weight: 700, size: 8.5, color: muted, upper: true, bg: '#FFFFFF', maxLines: 1}));
    y += 18;
    stats.forEach((s, i) => {
      const x = M + i * (sw + gap);
      els.push({type: 'rect', id: id('statpanel'), x, y, w: sw, h: sh, fill: P.surface, radius: 10});
      els.push(...statEls(ctx, s, x + 12, y + 12, sw - 24, {numFont: 'bitter', numWeight: 700, numSize: stats.length > 3 ? 24 : 28, numColor: statT, labelFont: 'lato', labelSize: 9, labelColor: ink, bg: P.surface}).els);
    });
    y += sh + 18;
  }
  /* second quote, when the hero used the story */
  if (qt && story && y + 72 <= H - 178) {
    els.push({type: 'rect', id: id('qbar'), x: M, y, w: 4, h: 56, fill: '#F05DE7'});
    const qe = T({id: id('quote'), role: 'quote', ref: qt.ref, x: M + 16, y: y - 2, w: CW - 16, h: 40, runs: quoteRuns(q(qt.text), qt.highlights, {}, {color: '#B02BA6'}), font: 'lato', weight: 700, size: 11.5, minSize: 9, color: ink, lineHeight: 1.3, bg: '#FFFFFF'});
    els.push(qe);
    els.push(T({id: id('attr'), role: 'attribution', ref: qt.ref, x: M + 16, y: y + 40, w: CW - 16, h: 16, text: '— ' + qt.speaker + (qt.descriptor ? ', ' + qt.descriptor : ''), font: 'lato', weight: 400, size: 9, color: muted, bg: '#FFFFFF', maxLines: 1}));
    y += 72;
  }
  /* ABG's three core values fill the space above the call to action when there is room */
  if (H - 168 - y >= 48) {
    const vals = (G.voice.values || []).slice(0, 3); const vw = (CW - 24) / 3;
    vals.forEach((v, i) => { const x = M + i * (vw + 12); els.push(...decor(ctx, v.icon, x, y + 4, 34)); els.push(T({id: id('value'), role: 'subhead', x: x + 44, y: y + 8, w: vw - 44, h: 30, text: v.title, font: 'bitter', weight: 600, size: 11, minSize: 9.5, color: ['#0A7F64', '#B02BA6', '#1A76A3'][i], bg: '#FFFFFF', maxLines: 2})); });
    y += 46;
  }
  /* call to action with QR */
  const ctaY = Math.max(y, H - 168);
  const ctaH = 92;
  els.push({type: 'rect', id: id('ctapanel'), x: M, y: ctaY, w: CW, h: ctaH, fill: '#E1F2FA', radius: 12});
  const qrUrl = (C.cta && C.cta.url) || (G.contact || {}).donateUrl || (G.contact || {}).website;
  els.push(T({id: id('cta'), role: 'cta', x: M + 18, y: ctaY + 14, w: CW - 130, h: 44, text: (C.cta && C.cta.text) || 'Help bring the empowerment of the arts to more young people.', font: 'bitter', weight: 700, size: 14, minSize: 11, color: ink, lineHeight: 1.2, bg: '#E1F2FA'}));
  els.push(T({id: id('contact'), role: 'contact', x: M + 18, y: ctaY + 62, w: CW - 130, h: 16, text: contactLine(G), font: 'lato', weight: 700, size: 9, minSize: 7.5, color: '#166C96', bg: '#E1F2FA', maxLines: 1}));
  if (qrUrl) { els.push({type: 'qr', id: id('qr'), role: 'qr', url: qrUrl, x: W - M - 86, y: ctaY + 8, size: 76, fg: '#1C1A22', bg: '#FFFFFF'}); }
  const se = sourcesEl(ctx, M, H - 62, CW, 7, muted, '#FFFFFF'); if (se) { se.h = Math.min(se.h, 40); els.push(se); }
  pages.push({w: W, h: H, bg: '#FFFFFF', els});
  if ((ctx.o.pages || 1) > 1) pages.push(donorPage2(ctx));
  return pages;
}
function donorPage2(ctx){
  const {C, G, P, id, fmt} = ctx; const W = fmt.w, H = fmt.h, M = 44, CW = W - 2 * M;
  const ink = P.text, muted = P.muted, accentT = P.accentText || '#1A76A3';
  const els = [];
  els.push(...decor(ctx, 'brushstroke-orange', -90, -70, 230, {opacity: 0.9}));
  els.push(...logo(ctx, W - M - 74, 30, 40));
  let y = 92;
  const h2 = block(ctx, M, y, CW - 100, {id: id('headline2'), role: 'headline', text: C.page2Title || 'Where the work happens', font: 'bitter', weight: 700, size: 22, minSize: 17, color: ink, bg: '#FFFFFF', maxLines: 2}); els.push(h2); y += h2.h + 14;
  const secs = (C.sections || []).slice(0, 4);
  const colW = (CW - 22) / 2; let col = 0; let ys = [y, y];
  const icons = ['icon-art-for-social-change', 'icon-one-child-at-a-time', 'icon-expanding-creative-economy', 'icon-visual-arts'];
  secs.forEach((s, i) => {
    const x = M + col * (colW + 22); let yy = ys[col];
    els.push(...decor(ctx, s.icon || icons[i % icons.length], x, yy, 30));
    const t = block(ctx, x + 40, yy + 2, colW - 40, {id: id('sectitle'), role: 'subhead', text: s.title, font: 'bitter', weight: 600, size: 13, minSize: 11, color: accentT, bg: '#FFFFFF', maxLines: 2}); els.push(t);
    const b = block(ctx, x, yy + Math.max(36, t.h + 8), colW, {id: id('secbody'), role: 'body', ref: s.ref, text: s.body, font: 'lato', weight: 400, size: 10, minSize: 9, color: ink, lineHeight: 1.36, bg: '#FFFFFF'}); els.push(b);
    ys[col] = b.y + b.h + 18; col = ys[0] <= ys[1] ? 0 : 1;
  });
  y = Math.max(ys[0], ys[1]) + 4;
  /* quotes are sized to their words; the photos take the room that is left, so the page fills evenly */
  const bottom = H - 112;
  const qs = (C.quotes || []).slice(1, 3).map(qt => {
    const qe = block(ctx, M + 16, 0, CW - 32, {id: id('quote'), role: 'quote', ref: qt.ref, runs: quoteRuns(q(qt.text), qt.highlights, {}, {color: '#9A5708'}), font: 'lato', weight: 700, size: 11.5, minSize: 9, color: ink, lineHeight: 1.3, bg: '#FDF0DC', maxLines: 4});
    return {qt, qe, h: qe.h + 46};
  });
  const photos = (C.photos || []).slice(1, 3);
  let qTotal = 0; const keep = [];
  qs.forEach(x => { if (y + 150 + 18 + qTotal + x.h + 14 <= bottom || (!photos.length && y + qTotal + x.h <= bottom)) { keep.push(x); qTotal += x.h + 14; } });
  if (photos.length) {
    const ph = Math.max(150, Math.min(300, bottom - y - qTotal - 18));
    if (y + ph <= bottom) { const pw = photos.length === 2 ? (CW - 14) / 2 : CW; photos.forEach((p, i) => els.push(...photoEl(ctx, p, M + i * (pw + 14), y, pw, ph))); y += ph + 18; }
  }
  keep.forEach(({qt, qe, h}) => {
    els.push({type: 'rect', id: id('qpanel'), x: M, y, w: CW, h, fill: '#FDF0DC', radius: 10});
    qe.y = y + 14; els.push(qe);
    els.push(T({id: id('attr'), role: 'attribution', ref: qt.ref, x: M + 16, y: y + 14 + qe.h + 8, w: CW - 32, h: 14, text: '— ' + qt.speaker + (qt.descriptor ? ', ' + qt.descriptor : ''), font: 'lato', weight: 400, size: 9, color: muted, bg: '#FDF0DC', maxLines: 1}));
    y += h + 14;
  });
  els.push(T({id: id('tagline'), role: 'tagline', x: M, y: H - 92, w: CW, h: 22, text: (G.voice.taglines || [])[0] || '', font: 'bitter', weight: 600, size: 13, color: '#A74A9B', align: 'center', bg: '#FFFFFF', maxLines: 1}));
  els.push(T({id: id('contact'), role: 'contact', x: M, y: H - 62, w: CW, h: 14, text: contactLine(G), font: 'lato', weight: 700, size: 9, color: muted, align: 'center', bg: '#FFFFFF', maxLines: 1}));
  return {w: W, h: H, bg: '#FFFFFF', els};
}

/* ---------- Colorful and Promotional (Offering Sheet) ---------- */
function promoLetter(ctx){
  const {C, G, P, r, fmt, id} = ctx; const W = fmt.w, H = fmt.h, M = 36, CW = W - 2 * M;
  const ink = P.text, pinkT = P.accentText || '#B02BA6';
  const panels = ['#E3F8F1', '#FBE3F8', '#E1F2FA', '#FDF0DC'];
  const frames = ['#F05DE7', '#3AAFDF', '#15D8AA', '#F5A239'];
  const els = [];
  els.push(...decor(ctx, 'brushstroke-orange', -95, -78, 260, {opacity: 1}));
  els.push(...decor(ctx, 'brushstroke-teal', W - 150, H - 96, 250, {opacity: 1}));
  els.push(...decor(ctx, 'winged-heart-2', W - 150, 40, 110, {opacity: 0.95}));
  els.push(...logo(ctx, M + 150, 30, 58));
  let y = 106;
  const words = String(C.headline || '').split(' ');
  const last = words.length > 2 ? words.pop() : null;
  const hRuns = last ? [{text: words.join(' ') + ' '}, {text: last, color: pinkT}] : [{text: C.headline}];
  const hl = block(ctx, M, y, CW, {id: id('headline'), role: 'headline', runs: hRuns, font: 'lilita', size: 38, minSize: 26, color: ink, lineHeight: 1.05, bg: '#FFFFFF', maxLines: 3});
  els.push(hl); y += hl.h + 6;
  const tg = block(ctx, M, y, CW, {id: id('tagline'), role: 'tagline', text: C.kicker || (G.voice.taglines || [])[0], font: 'lilita', size: 13, minSize: 11, color: '#A74A9B', upper: true, bg: '#FFFFFF', maxLines: 2, letterSpacing: 0.3});
  els.push(tg); y += tg.h + 14;
  /* photo with a thick colored frame, and panels beside it */
  const ph = (C.photos || [])[0];
  const left = r() < 0.5; const pw = 216, phh = 232;
  const frame = pick(r, frames);
  const colX = ph ? (left ? M + pw + 22 : M) : M, colW = ph ? CW - pw - 22 : CW;
  if (ph) els.push(...photoEl(ctx, ph, left ? M + 4 : W - M - pw + 4, y + 4, pw - 8, phh - 8, {shape: 'round', radius: 30, frame: {color: frame, width: 8}}));
  let py = y;
  const secs = (C.sections || []).slice(0, 3);
  if (C.intro && secs.length < 3) secs.unshift({title: C.introTitle || 'Who we are', body: C.intro});
  secs.slice(0, 3).forEach((s, i) => {
    const fill = panels[i % panels.length];
    const t = block(ctx, colX + 14, py + 12, colW - 28, {id: id('ptitle'), role: 'subhead', text: s.title, font: 'lilita', size: 15, minSize: 12, color: '#7A2E70', upper: true, bg: fill, maxLines: 2});
    const b = block(ctx, colX + 14, py + 12 + t.h + 4, colW - 28, {id: id('pbody'), role: 'body', ref: s.ref, text: s.body, font: 'poppins', weight: 400, size: 9.5, minSize: 8.5, color: ink, lineHeight: 1.35, bg: fill});
    const ph2 = t.h + b.h + 30;
    els.push({type: 'rect', id: id('panel'), x: colX, y: py, w: colW, h: ph2, fill, radius: 16});
    els.push(t, b);
    py += ph2 + 10;
  });
  y = Math.max(y + (ph ? phh : 0), py) + 14;
  /* statistic ring + discipline icons */
  const s0 = (C.stats || [])[0];
  const ctaTop = H - 128; const qt = (C.quotes || [])[0];
  const quoteH = qt ? 56 : 0;
  if (s0 && y + 132 + (y + 132 + quoteH <= ctaTop ? 0 : 0) <= ctaTop - 6) {
    const d = 112;
    els.push({type: 'ellipse', id: id('ring'), x: M + 6, y, w: d, h: d, stroke: '#F5A239', strokeWidth: 9, fill: '#FFFFFF'});
    els.push(T({id: id('stat'), role: 'stat', ref: s0.ref, x: M + 14, y: y + 30, w: d - 16, h: 42, text: s0.value, font: 'lilita', size: 34, minSize: 20, color: ink, align: 'center', bg: '#FFFFFF', maxLines: 1}));
    const l0 = block(ctx, M + d + 22, y + 14, 180, {id: id('statlabel'), role: 'statlabel', ref: s0.ref, text: s0.label, font: 'lilita', size: 14, minSize: 11, color: ink, upper: true, bg: '#FFFFFF', maxLines: 3}); els.push(l0);
    const s1 = (C.stats || [])[1];
    const y1 = Math.max(y + 60, l0.y + l0.h + 6);
    if (s1 && y1 + 52 <= y + d + 14) { els.push(T({id: id('stat'), role: 'stat', ref: s1.ref, x: M + d + 22, y: y1, w: 180, h: 26, text: s1.value, font: 'lilita', size: 22, minSize: 16, color: '#0A7F64', bg: '#FFFFFF', maxLines: 1})); els.push(block(ctx, M + d + 22, y1 + 26, 180, {id: id('statlabel'), role: 'statlabel', ref: s1.ref, text: s1.label, font: 'poppins', weight: 600, size: 9, color: ink, bg: '#FFFFFF', maxLines: 2})); }
    const disc = (C.disciplines && C.disciplines.length ? C.disciplines : G.disciplines.slice(0, 5)).slice(0, 5);
    const ix = M + d + 220, iw = (W - M - ix) / disc.length;
    disc.forEach((dd, i) => { const ic = ctx.A(dd.icon); if (!ic) return; const s = Math.min(46, iw - 10); els.push(...decor(ctx, dd.icon, ix + i * iw + (iw - s) / 2, y + 16, s)); els.push(T({id: id('disc'), role: 'caption', x: ix + i * iw, y: y + 74, w: iw, h: 22, text: dd.label.replace(' & Digital Arts', ''), font: 'lilita', size: 7.5, minSize: 6.5, color: ink, align: 'center', upper: true, bg: '#FFFFFF', maxLines: 2})); });
    y += d + 20;
  }
  /* quote */
  if (qt && y + 50 <= ctaTop - 4) {
    const qe = block(ctx, M, y, CW, {id: id('quote'), role: 'quote', ref: qt.ref, runs: quoteRuns(q(qt.text), qt.highlights, {}, {color: '#0A7F64'}), font: 'lilita', size: 14, minSize: 11, color: '#1A76A3', align: 'center', upper: true, lineHeight: 1.25, bg: '#FFFFFF', maxLines: 4});
    /* keep the quote and its attribution above the call to action: shrink within limits rather than push it down */
    const room = ctaTop - 30 - y;
    if (qe.h > room) { qe.h = room; }
    els.push(qe); y += qe.h + 2;
    els.push(T({id: id('attr'), role: 'attribution', ref: qt.ref, x: M, y, w: CW, h: 18, text: '— ' + qt.speaker + (qt.descriptor ? ', ' + qt.descriptor : ''), font: 'lilita', size: 11, color: '#1A76A3', align: 'center', upper: true, bg: '#FFFFFF', maxLines: 1}));
    y += 26;
  }
  /* call to action panel with QR */
  const ctaY = Math.max(y + 6, ctaTop); const ctaH = 92;
  els.push({type: 'rect', id: id('ctapanel'), x: M, y: ctaY, w: CW - 106, h: ctaH, fill: '#F0E1EE', radius: 18});
  els.push(T({id: id('cta'), role: 'cta', x: M + 18, y: ctaY + 12, w: CW - 142, h: 44, text: (C.cta && C.cta.text) || 'Interested in bringing an ABG program to your community? Connect with us!', font: 'poppins', weight: 600, size: 11.5, minSize: 9.5, color: ink, lineHeight: 1.25, bg: '#F0E1EE'}));
  els.push(T({id: id('contact'), role: 'contact', x: M + 18, y: ctaY + 60, w: CW - 142, h: 16, text: contactLine(G), font: 'poppins', weight: 600, size: 8.5, minSize: 7, color: '#7A2E70', bg: '#F0E1EE', maxLines: 1}));
  const qrUrl = (C.cta && C.cta.url) || (G.contact || {}).website;
  if (qrUrl) { els.push({type: 'qr', id: id('qr'), role: 'qr', url: qrUrl, x: W - M - 92, y: ctaY + 2, size: 88, fg: '#1C1A22', bg: '#FFFFFF'}); }
  /* source note sits below the panel, never on it */
  const se = sourcesEl(ctx, M, ctaY + ctaH + 6, CW - 140, 6.5, '#55525C', '#FFFFFF'); if (se) { se.h = Math.min(se.h, H - 8 - se.y); els.push(se); }
  return [{w: W, h: H, bg: '#FFFFFF', els}];
}

/* ---------- Editorial and Professional (LAUSD deck), letter ---------- */
function editorialLetter(ctx){
  const {C, G, P, r, fmt, id} = ctx; const W = fmt.w, H = fmt.h, M = 40, CW = W - 2 * M;
  const ink = '#3B2A3A', plum = '#945C8D', mint = '#A5D1C7', cream = '#FFFCE8';
  const els = [];
  const bandH = 300;
  els.push({type: 'rect', id: id('band'), x: 0, y: 0, w: W, h: bandH, fill: mint});
  els.push(T({id: id('runhead'), role: 'label', x: M, y: 22, w: CW, h: 12, text: [C.year || String(new Date().getFullYear()), 'Arts Bridging the Gap', C.kicker || ''].filter(Boolean).join('      '), font: 'outfit', weight: 400, size: 7.5, color: ink, bg: mint, maxLines: 1}));
  const ph = (C.photos || [])[0];
  const photoRight = r() < 0.65;
  const hlW = ph ? CW * 0.56 : CW;
  const hl = T({id: id('headline'), role: 'headline', x: photoRight ? M : W - M - hlW, y: 54, w: hlW, h: bandH - 76, text: C.headline, font: 'anton', size: 58, minSize: 30, color: ink, upper: true, lineHeight: 1.0, valign: 'bottom', bg: mint});
  els.push(hl);
  if (ph) { const pw = CW * 0.40, phh = 330; els.push(...photoEl(ctx, ph, photoRight ? W - M - pw : M, 70, pw, phh)); }
  let y = bandH + 26;
  const colW = ph ? CW * 0.56 : (CW - 24) / 2;
  const bx = photoRight ? M : W - M - colW;
  if (C.intro) { const it = block(ctx, bx, y, colW, {id: id('intro'), role: 'body', text: C.intro, font: 'outfit', weight: 400, size: 11, minSize: 9.5, color: ink, lineHeight: 1.42, bg: cream}); els.push(it); y += it.h + 14; }
  (C.sections || []).slice(0, 2).forEach(s => {
    if (y > H - 220) return;
    const t = block(ctx, bx, y, colW, {id: id('sectitle'), role: 'subhead', text: s.title, font: 'anton', size: 17, minSize: 14, color: plum, upper: true, bg: cream, maxLines: 2}); els.push(t); y += t.h + 4;
    const b = block(ctx, bx, y, colW, {id: id('secbody'), role: 'body', ref: s.ref, text: s.body, font: 'outfit', weight: 400, size: 10, minSize: 9, color: ink, lineHeight: 1.42, bg: cream}); els.push(b); y += b.h + 12;
  });
  /* the side column under the photo: statistics in muted purple */
  const sx = photoRight ? M + CW * 0.6 : M, sw = CW * 0.4;
  let sy = ph ? 70 + 330 + 22 : y;
  (C.stats || []).slice(0, 3).forEach(s => {
    const st = statEls(ctx, s, sx, sy, sw, {numFont: 'anton', numSize: 34, numColor: plum, labelFont: 'outfit', labelWeight: 400, labelSize: 9.5, labelColor: ink, bg: cream});
    els.push(...st.els); sy += st.h + 12;
  });
  const qt = (C.quotes || [])[0];
  let qy = Math.max(y, sy) + 6;
  if (qt && qy < H - 150) {
    els.push({type: 'line', id: id('rule'), x1: M, y1: qy, x2: W - M, y2: qy, color: plum, width: 0.75});
    const qe = block(ctx, M, qy + 12, CW, {id: id('quote'), role: 'quote', ref: qt.ref, runs: quoteRuns(q(qt.text), qt.highlights, {}, {weight: 600}), font: 'outfit', weight: 300, size: 13, minSize: 10, color: plum, lineHeight: 1.35, bg: cream, maxLines: 5});
    els.push(qe);
    els.push(T({id: id('attr'), role: 'attribution', ref: qt.ref, x: M, y: qe.y + qe.h + 4, w: CW, h: 14, text: qt.speaker + (qt.descriptor ? ', ' + qt.descriptor : ''), font: 'outfit', weight: 600, size: 8.5, color: ink, bg: cream, maxLines: 1}));
  }
  els.push({type: 'line', id: id('rule'), x1: M, y1: H - 50, x2: W - M, y2: H - 50, color: plum, width: 0.75});
  els.push(T({id: id('contact'), role: 'contact', x: M, y: H - 42, w: CW * 0.6, h: 12, text: contactLine(G), font: 'outfit', weight: 400, size: 8, color: ink, bg: cream, maxLines: 1}));
  const se = sourcesEl(ctx, M + CW * 0.62, H - 42, CW * 0.38, 6.5, '#6E5A6C', cream); if (se) { se.h = Math.min(se.h, 34); els.push(se); }
  return [{w: W, h: H, bg: cream, els}];
}

/* ---------- Human-Centered Storytelling, letter (spotlight) ---------- */
function storyLetter(ctx){
  const {C, G, P, r, fmt, id} = ctx; const W = fmt.w, H = fmt.h, M = 40, CW = W - 2 * M;
  const els = []; const ph = (C.photos || [])[0];
  const overlay = pick(r, ['#A74A9B', '#1C1A22']);
  const heroH = 440;
  if (ph) els.push(...photoEl(ctx, ph, 0, 0, W, heroH, {focus: ph.focus || {x: 0.5, y: 0.35}}));
  else els.push({type: 'rect', id: id('hero'), x: 0, y: 0, w: W, h: heroH, fill: '#A74A9B'});
  const panelX = r() < 0.5 ? 0 : W * 0.44;
  els.push({type: 'rect', id: id('overlay'), x: panelX, y: 0, w: W * 0.56, h: heroH, fill: overlay, opacity: 0.86});
  const qt = (C.quotes || [])[0];
  const tx = panelX + 30, tw = W * 0.56 - 60;
  els.push(...logo(ctx, tx, 26, 34, 'white'));
  if (qt) {
    const qe = T({id: id('quote'), role: 'quote', ref: qt.ref, x: tx, y: 86, w: tw, h: heroH - 160, runs: quoteRuns(q(qt.text), qt.highlights, {}, {mark: '#15D8AA', color: '#000000'}), font: 'poppins', weight: 700, size: 24, minSize: 15, color: '#FFFFFF', lineHeight: 1.32, valign: 'middle', bg: overlay, bgPhoto: !!ph, overlayOpacity: 0.86});
    els.push(qe);
    els.push(T({id: id('attr'), role: 'attribution', ref: qt.ref, x: tx, y: heroH - 64, w: tw, h: 22, text: '– ' + qt.speaker + (qt.descriptor ? ', ' + qt.descriptor : ''), font: 'poppins', weight: 700, size: 13, minSize: 11, color: '#FFFFFF', bg: overlay, bgPhoto: !!ph, overlayOpacity: 0.86, maxLines: 1}));
  } else {
    els.push(T({id: id('headline'), role: 'headline', x: tx, y: 120, w: tw, h: 200, text: String(C.headline || '').toLowerCase(), font: 'poppins', weight: 700, size: 36, minSize: 22, color: '#FFFFFF', valign: 'middle', bg: overlay, bgPhoto: !!ph, overlayOpacity: 0.86}));
  }
  let y = heroH + 30;
  const hl = block(ctx, M, y, CW, {id: id('headline'), role: 'headline', text: qt ? String(C.headline || '').toLowerCase() : (C.kicker || 'in their own words'), font: 'poppins', weight: 700, size: 22, minSize: 16, color: '#1C1A22', bg: '#FFFFFF', maxLines: 2});
  els.push(hl); y += hl.h + 10;
  if (C.story) { const sb = block(ctx, M, y, CW * 0.62, {id: id('story'), role: 'body', ref: C.story.ref, text: C.story.body, font: 'poppins', weight: 400, size: 10.5, minSize: 9, color: '#1C1A22', lineHeight: 1.45, bg: '#FFFFFF'}); sb.h = Math.min(sb.h, H - 120 - y); els.push(sb); }
  else if (C.intro) { const sb = block(ctx, M, y, CW * 0.62, {id: id('intro'), role: 'body', text: C.intro, font: 'poppins', weight: 400, size: 10.5, minSize: 9, color: '#1C1A22', lineHeight: 1.45, bg: '#FFFFFF'}); sb.h = Math.min(sb.h, H - 120 - y); els.push(sb); }
  let sy = y; const sx = M + CW * 0.68, sw = CW * 0.32;
  (C.stats || []).slice(0, 2).forEach((s, i) => { const st = statEls(ctx, s, sx, sy, sw, {numFont: 'poppins', numWeight: 700, numSize: 30, numColor: i ? '#0A7F64' : '#9A5708', labelFont: 'poppins', labelWeight: 600, labelSize: 9, labelColor: '#1C1A22', bg: '#FFFFFF'}); els.push(...st.els); sy += st.h + 14; });
  els.push(...decor(ctx, 'winged-heart-4', W - 170, H - 120, 120));
  els.push(T({id: id('tagline'), role: 'tagline', x: M, y: H - 78, w: CW * 0.6, h: 20, text: (G.voice.taglines || [])[1] ? String(G.voice.taglines[1]).toLowerCase() : 'art changes everything', font: 'poppins', weight: 700, size: 14, color: '#A74A9B', bg: '#FFFFFF', maxLines: 1}));
  els.push(T({id: id('contact'), role: 'contact', x: M, y: H - 52, w: CW * 0.7, h: 14, text: contactLine(G), font: 'poppins', weight: 600, size: 8.5, color: '#55525C', bg: '#FFFFFF', maxLines: 1}));
  const se = sourcesEl(ctx, M, H - 34, CW * 0.7, 6.5, '#55525C', '#FFFFFF'); if (se) { se.h = Math.min(se.h, 22); els.push(se); }
  return [{w: W, h: H, bg: '#FFFFFF', els}];
}

/* ---------- social posts (square / portrait), one or more frames ---------- */
function social(ctx, kind){
  const {C} = ctx;
  if (kind === 'carousel') {
    const frames = [socialCover(ctx)];
    if ((C.stats || []).length) frames.push(socialStat(ctx, C.stats[0], 0));
    (C.quotes || []).slice(0, 2).forEach(qt => frames.push(socialQuote(ctx, qt)));
    if ((C.stats || []).length > 1) frames.push(socialStat(ctx, C.stats[1], 1));
    frames.push(socialCta(ctx));
    return frames.slice(0, Math.max(2, ctx.o.pages || 5));
  }
  if (ctx.dir === 'story' || kind === 'testimonial' || kind === 'spotlight') { const qt = (C.quotes || [])[0]; return [qt ? socialQuote(ctx, qt) : socialCover(ctx)]; }
  if ((C.stats || []).length && (ctx.dir === 'donor' || kind === 'stat')) return [socialStat(ctx, C.stats[0], 0)];
  return [socialCover(ctx)];
}
function socialQuote(ctx, qt){
  const {C, G, r, fmt, id} = ctx; const W = fmt.w, H = fmt.h, M = 76;
  const els = [];
  const ph = qt.photo && !qt.portraitOnly ? qt.photo : (C.photos || [])[0];
  const overlay = pick(r, ['#A74A9B', '#1C1A22', '#A74A9B']);
  const markColor = overlay === '#1C1A22' ? pick(r, ['#F5A239', '#15D8AA']) : pick(r, ['#15D8AA', '#F5A239', '#A3D7F0']);
  const side = pick(r, ['right', 'left', 'bottom']);
  if (ph) els.push(...photoEl(ctx, ph, 0, 0, W, H, {focus: ph.focus || {x: side === 'right' ? 0.3 : 0.7, y: 0.4}}));
  else els.push({type: 'rect', id: id('bgfill'), x: 0, y: 0, w: W, h: H, fill: '#F5A239'});
  const pan = side === 'bottom' ? {x: 0, y: H * 0.42, w: W, h: H * 0.58} : {x: side === 'right' ? W * 0.38 : 0, y: 0, w: W * 0.62, h: H};
  const OV = 0.95;
  /* the uncovered strip shows the middle of the photo, where the subject usually is (photos carry no focus point) */
  if (ph && !ph.focus) { const open = side === 'bottom' ? {x: 0, y: 0, w: W, h: pan.y} : {x: side === 'right' ? 0 : pan.w, y: 0, w: W - pan.w, h: H}; els.push(...photoEl(ctx, ph, open.x, open.y, open.w, open.h, {focus: {x: 0.5, y: 0.45}})); }
  els.push({type: 'rect', id: id('overlay'), x: pan.x, y: pan.y, w: pan.w, h: pan.h, fill: overlay, opacity: ph ? OV : 1});
  const tx = pan.x + M * 0.8, tw = pan.w - M * 1.6;
  let top = pan.y + M * 0.8;
  const portrait = qt.portrait;
  if (portrait) { const d = 190; els.push(...photoEl(ctx, portrait, tx, top, d, d, {shape: 'circle', role: 'portrait', frame: {color: markColor, width: 8}})); top += d + 40; }
  /* attribution: one line when it fits, two for long titles; the quote takes the space above it */
  const at = T({id: id('attr'), role: 'attribution', ref: qt.ref, x: tx, w: tw - 160, text: '– ' + qt.speaker + (qt.descriptor ? ', ' + qt.descriptor : ''), font: 'poppins', weight: 700, size: 34, minSize: 26, color: '#FFFFFF', bg: overlay, bgPhoto: !!ph, overlayOpacity: OV, maxLines: 2, lineHeight: 1.2});
  at.h = Math.min(ctx.ts.heightOf(Object.assign({}, at, {maxLines: null})) + 2, 86);
  if (ctx.ts.layout(at).lines.length > 1 || !ctx.ts.layout(at).fits) { at.size = 28; at.h = Math.min(ctx.ts.heightOf(Object.assign({}, at, {maxLines: null})) + 2, 86); }
  at.y = pan.y + pan.h - M * 0.8 - at.h - 4;
  const qe = T({id: id('quote'), role: 'quote', ref: qt.ref, x: tx, y: top, w: tw, h: at.y - 30 - top, runs: quoteRuns(q(qt.text), qt.highlights, {}, {mark: markColor, color: '#000000'}), font: 'poppins', weight: 700, size: 60, minSize: 34, color: '#FFFFFF', lineHeight: 1.3, valign: portrait ? 'top' : 'middle', bg: overlay, bgPhoto: !!ph, overlayOpacity: OV});
  els.push(qe);
  els.push(at);
  els.push(...logo(ctx, pan.x + pan.w - M * 0.8 - 150, pan.y + pan.h - M * 1.55, 74, 'white'));
  if (!portrait) els.push(...decor(ctx, 'winged-heart-3', side === 'right' ? 40 : W - 300, side === 'bottom' ? 50 : H - 200, 250, {opacity: ph ? 1 : 0.9}));
  return {w: W, h: H, bg: overlay, els};
}
function socialStat(ctx, s, i){
  const {C, G, r, fmt, id, dir} = ctx; const W = fmt.w, H = fmt.h, M = 90;
  const bgs = dir === 'editorial' ? ['#A5D1C7', '#FFFCE8'] : dir === 'donor' ? ['#FFFFFF', '#E1F2FA'] : ['#FFFFFF', '#FDF0DC', '#E3F8F1'];
  const bg = bgs[(i + Math.floor(r() * 3)) % bgs.length];
  const ink = dir === 'editorial' ? '#3B2A3A' : '#1C1A22';
  const numC = dir === 'editorial' ? '#945C8D' : dir === 'donor' ? '#9A5708' : '#B02BA6';
  const face = dir === 'editorial' ? 'anton' : dir === 'promo' ? 'lilita' : dir === 'donor' ? 'bitter' : 'poppins';
  const els = [];
  if (dir === 'promo') { els.push(...decor(ctx, 'brushstroke-orange', -120, -80, 560)); els.push(...decor(ctx, 'brushstroke-teal', W - 340, H - 200, 440)); }
  if (dir === 'donor') els.push(...decor(ctx, 'brushstroke-teal', W - 480, -60, 560, {opacity: 0.85}));
  els.push(...logo(ctx, M, M - 20, 90));
  els.push(T({id: id('stat'), role: 'stat', ref: s.ref, x: M, y: H * 0.3, w: W - 2 * M, h: 280, text: s.value, font: face, weight: 700, size: 250, minSize: 120, color: numC, maxLines: 1, valign: 'bottom', bg}));
  els.push(block(ctx, M, H * 0.3 + 300, W - 2 * M, {id: id('statlabel'), role: 'statlabel', ref: s.ref, text: s.label, font: dir === 'editorial' ? 'outfit' : 'poppins', weight: 600, size: 52, minSize: 38, color: ink, lineHeight: 1.15, bg, maxLines: 3, upper: dir === 'promo'}));
  els.push(T({id: id('source'), role: 'sources', ref: s.ref, x: M, y: H - M - 40, w: W - 2 * M - (dir === 'promo' ? 300 : 0), h: 70, text: 'Source: ' + s.source + (s.period ? ' (' + s.period + ')' : ''), font: 'poppins', weight: 400, size: 24, minSize: 20, color: '#55525C', bg, maxLines: 2}));
  return {w: W, h: H, bg, els};
}
function socialCover(ctx){
  const {C, G, r, fmt, id, dir} = ctx; const W = fmt.w, H = fmt.h, M = 80;
  const els = []; const ph = (C.photos || [])[0];
  const ed = dir === 'editorial';
  if (ph) els.push(...photoEl(ctx, ph, 0, 0, W, H));
  const ov = ed ? '#945C8D' : dir === 'promo' ? '#1C1A22' : pick(r, ['#A74A9B', '#1C1A22']);
  els.push({type: 'rect', id: id('overlay'), x: 0, y: H * 0.5, w: W, h: H * 0.5, fill: ov, opacity: ph ? 0.95 : 1});
  if (!ph) els.push({type: 'rect', id: id('top'), x: 0, y: 0, w: W, h: H * 0.5, fill: ed ? '#A5D1C7' : '#F5A239'});
  els.push(T({id: id('headline'), role: 'headline', x: M, y: H * 0.5 + 60, w: W - 2 * M, h: H * 0.5 - 220, text: ed ? C.headline : String(C.headline || '').toLowerCase(), font: ed ? 'anton' : dir === 'promo' ? 'lilita' : 'poppins', weight: 700, size: 96, minSize: 52, color: ed ? '#FFFCE8' : '#FFFFFF', upper: ed, lineHeight: 1.08, valign: 'middle', bg: ov, bgPhoto: !!ph, overlayOpacity: 0.95}));
  els.push(...logo(ctx, M, H - 150, 80, 'white'));
  els.push(T({id: id('handle'), role: 'contact', x: W / 2, y: H - 120, w: W / 2 - M, h: 40, text: (G.contact || {}).instagram || '', font: 'poppins', weight: 600, size: 30, color: '#FFFFFF', align: 'right', bg: ov, bgPhoto: !!ph, overlayOpacity: 0.95, maxLines: 1}));
  return {w: W, h: H, bg: ov, els};
}
function socialCta(ctx){
  const {C, G, fmt, id, dir} = ctx; const W = fmt.w, H = fmt.h, M = 90;
  const bg = dir === 'editorial' ? '#FFFCE8' : '#FFFFFF';
  const els = [];
  els.push(...decor(ctx, 'winged-hearts-cluster', W - 420, 40, 360));
  els.push(...logo(ctx, M, M, 120));
  els.push(block(ctx, M, H * 0.36, W - 2 * M, {id: id('cta'), role: 'cta', text: (C.cta && C.cta.text) || 'Every child deserves to experience the empowerment of the arts.', font: dir === 'editorial' ? 'anton' : dir === 'promo' ? 'lilita' : 'poppins', weight: 700, size: 70, minSize: 44, color: dir === 'editorial' ? '#945C8D' : '#1C1A22', lineHeight: 1.12, bg, maxLines: 5, upper: dir === 'editorial'}));
  const url = (C.cta && C.cta.url) || (G.contact || {}).website;
  if (url) els.push({type: 'qr', id: id('qr'), role: 'qr', url, x: W - M - 220, y: H - M - 220, size: 220, fg: '#1C1A22', bg: '#FFFFFF'});
  els.push(T({id: id('contact'), role: 'contact', x: M, y: H - M - 90, w: W - 2 * M - 250, h: 90, text: [(G.contact || {}).websiteLabel, (G.contact || {}).instagram].filter(Boolean).join('\n'), font: 'poppins', weight: 600, size: 30, color: '#1C1A22', lineHeight: 1.3, bg, maxLines: 2}));
  return {w: W, h: H, bg, els};
}

/* ---------- slides (portfolio pages and presentation decks) ---------- */
function slides(ctx, kind){
  const {C} = ctx;
  const out = [];
  const projects = C.projects || (C.project ? [C.project] : []);
  if (kind === 'portfolio' && projects.length) { projects.slice(0, Math.max(1, ctx.o.pages || projects.length)).forEach(p => out.push(projectSlide(ctx, p))); return out; }
  out.push(coverSlide(ctx));
  if (C.intro) out.push(statementSlide(ctx));
  if ((C.stats || []).length) out.push(statsSlide(ctx));
  (C.quotes || []).slice(0, 1).forEach(qt => out.push(quoteSlide(ctx, qt)));
  projects.slice(0, 2).forEach(p => out.push(projectSlide(ctx, p)));
  out.push(ctaSlide(ctx));
  return out.slice(0, Math.max(2, ctx.o.pages || out.length));
}
const sty = ctx => {
  const d = ctx.dir;
  if (d === 'editorial') return {bg: '#FFFCE8', alt: '#A5D1C7', ink: '#3B2A3A', head: '#945C8D', headOnAlt: '#3B2A3A', hf: 'anton', hw: 400, upper: true, bf: 'outfit', bw: 400, lab: 'lato', labw: 700};
  if (d === 'promo') return {bg: '#FFFFFF', alt: '#E3F8F1', ink: '#1C1A22', head: '#1C1A22', headOnAlt: '#1C1A22', hf: 'lilita', hw: 400, upper: false, bf: 'poppins', bw: 400, lab: 'lilita', labw: 400};
  if (d === 'donor') return {bg: '#FFFFFF', alt: '#F7F5EF', ink: '#1C1A22', head: '#1C1A22', headOnAlt: '#1C1A22', hf: 'bitter', hw: 700, upper: false, bf: 'lato', bw: 400, lab: 'lato', labw: 700};
  return {bg: '#1C1A22', alt: '#A74A9B', ink: '#FFFFFF', head: '#FFFFFF', headOnAlt: '#FFFFFF', hf: 'poppins', hw: 700, upper: false, bf: 'poppins', bw: 600, lab: 'poppins', labw: 700};
};
function runHead(ctx, s, W, M, bg){ return T({id: ctx.id('runhead'), role: 'label', x: M, y: 36, w: W - 2 * M, h: 18, text: [ctx.C.year || String(new Date().getFullYear()), 'Arts Bridging the Gap', ctx.C.kicker || ''].filter(Boolean).join('          '), font: s.bf === 'outfit' ? 'outfit' : s.bf, weight: 400, size: 13, color: s.ink, bg, maxLines: 1}); }
function coverSlide(ctx){
  const {C, fmt, id, r} = ctx; const W = fmt.w, H = fmt.h, M = 72; const s = sty(ctx);
  const els = []; const ph = (C.photos || [])[0];
  els.push({type: 'rect', id: id('band'), x: 0, y: 0, w: W, h: H, fill: s.alt});
  els.push(runHead(ctx, s, W, M, s.alt));
  if (ph) els.push(...photoEl(ctx, ph, W * 0.5, 0, W * 0.5, H));
  els.push(T({id: id('headline'), role: 'headline', x: M, y: 120, w: (ph ? W * 0.5 : W) - M * 1.5, h: H - 260, text: C.headline, font: s.hf, weight: s.hw, size: s.hf === 'anton' ? 130 : 84, minSize: 48, color: s.headOnAlt, upper: s.upper, lineHeight: s.hf === 'anton' ? 0.98 : 1.08, valign: 'bottom', bg: s.alt}));
  els.push(...logo(ctx, M, H - 120, 70, ctx.dir === 'story' ? 'white' : 'color'));
  /* brushstroke in the photo's free corner (left out when there is no photo, so it never meets the text) */
  if (ctx.dir === 'promo' && ph) els.push(...decor(ctx, 'brushstroke-orange', W - 380, H - 200, 440));
  return {w: W, h: H, bg: s.alt, els};
}
function statementSlide(ctx){
  const {C, fmt, id} = ctx; const W = fmt.w, H = fmt.h, M = 72; const s = sty(ctx);
  const els = [runHead(ctx, s, W, M, s.bg)];
  els.push(T({id: id('headline'), role: 'headline', x: M, y: 80, w: W * 0.42, h: 300, text: C.introTitle || 'Our mission', font: s.hf, weight: s.hw, size: s.hf === 'anton' ? 110 : 72, minSize: 44, color: s.head, upper: s.upper, lineHeight: 1.0, bg: s.bg}));
  els.push(T({id: id('intro'), role: 'body', x: W * 0.5, y: 120, w: W * 0.5 - M, h: H - 260, text: C.intro, font: s.bf, weight: s.bw, size: 30, minSize: 20, color: s.ink, lineHeight: 1.4, bg: s.bg}));
  const ph = (C.photos || [])[1];
  if (ph) els.push(...photoEl(ctx, ph, M, 420, W * 0.36, 320, ctx.dir === 'promo' ? {shape: 'round', radius: 30, frame: {color: '#F05DE7', width: 10}} : {}));
  return {w: W, h: H, bg: s.bg, els};
}
function statsSlide(ctx){
  const {C, fmt, id} = ctx; const W = fmt.w, H = fmt.h, M = 72; const s = sty(ctx);
  const els = [runHead(ctx, s, W, M, s.bg)];
  els.push(T({id: id('headline'), role: 'headline', x: M, y: 70, w: W - 2 * M, h: 130, text: C.statsTitle || 'Our impact', font: s.hf, weight: s.hw, size: s.hf === 'anton' ? 100 : 64, minSize: 40, color: s.head, upper: s.upper, lineHeight: 1.0, bg: s.bg, maxLines: 1}));
  const stats = (C.stats || []).slice(0, 4); const gap = 36; const sw = (W - 2 * M - gap * (stats.length - 1)) / stats.length;
  const numC = ctx.dir === 'editorial' ? '#945C8D' : ctx.dir === 'donor' ? '#9A5708' : ctx.dir === 'promo' ? '#B02BA6' : '#F5A239';
  stats.forEach((st, i) => { const x = M + i * (sw + gap); els.push({type: 'rect', id: id('statpanel'), x, y: 300, w: sw, h: 300, fill: s.alt, radius: ctx.dir === 'editorial' ? 0 : 24}); els.push(...statEls(ctx, st, x + 26, 330, sw - 52, {numFont: s.hf, numWeight: s.hw, numSize: 96, numColor: ctx.dir === 'story' ? '#FFFFFF' : numC, labelFont: s.bf, labelWeight: 600, labelSize: 24, labelColor: s.headOnAlt, bg: s.alt}).els); });
  if (C.sourcesNote) els.push(T({id: id('sources'), role: 'sources', x: M, y: H - 110, w: W - 2 * M, h: 60, text: C.sourcesNote, font: s.bf, weight: 400, size: 14, minSize: 11, color: s.ink, bg: s.bg}));
  return {w: W, h: H, bg: s.bg, els};
}
function quoteSlide(ctx, qt){
  const {C, fmt, id, r} = ctx; const W = fmt.w, H = fmt.h, M = 90;
  const els = []; const ph = (C.photos || [])[0];
  const ov = pick(r, ['#A74A9B', '#1C1A22']); const mark = pick(r, ['#15D8AA', '#F5A239']);
  if (ph) els.push(...photoEl(ctx, ph, 0, 0, W, H));
  els.push({type: 'rect', id: id('overlay'), x: W * 0.4, y: 0, w: W * 0.6, h: H, fill: ov, opacity: ph ? 0.88 : 1});
  els.push(T({id: id('quote'), role: 'quote', ref: qt.ref, x: W * 0.4 + 70, y: 100, w: W * 0.6 - 140, h: H - 300, runs: quoteRuns(q(qt.text), qt.highlights, {}, {mark, color: '#000000'}), font: 'poppins', weight: 700, size: 52, minSize: 30, color: '#FFFFFF', lineHeight: 1.32, valign: 'middle', bg: ov, bgPhoto: !!ph, overlayOpacity: 0.88}));
  els.push(T({id: id('attr'), role: 'attribution', ref: qt.ref, x: W * 0.4 + 70, y: H - 170, w: W * 0.6 - 140, h: 44, text: '– ' + qt.speaker + (qt.descriptor ? ', ' + qt.descriptor : ''), font: 'poppins', weight: 700, size: 30, color: '#FFFFFF', bg: ov, bgPhoto: !!ph, overlayOpacity: 0.88, maxLines: 1}));
  return {w: W, h: H, bg: ov, els};
}
function projectSlide(ctx, p){
  const {C, fmt, id, r} = ctx; const W = fmt.w, H = fmt.h, M = 72;
  const ink = '#3B2A3A', plum = '#945C8D', cream = '#FFFCE8', mint = '#A5D1C7';
  const els = [];
  const bg = cream;
  els.push(runHead(ctx, {ink, bf: 'outfit'}, W, M, bg));
  const photoRight = r() < 0.7;
  const pw = 760, phh = 520, px = photoRight ? W - M - pw : M, py = 190;
  if (p.photo) els.push(...photoEl(ctx, p.photo, px, py, pw, phh, {focus: {x: 0.5, y: 0.5}}));
  else els.push({type: 'rect', id: id('ph'), x: px, y: py, w: pw, h: phh, fill: mint});
  const tx = photoRight ? M : M + pw + 40, tw = W - 2 * M - pw - 40;
  const title = T({id: id('headline'), role: 'headline', ref: p.ref, x: M, y: 70, w: W * 0.55, h: 120, text: p.name, font: 'anton', size: 92, minSize: 44, color: plum, upper: true, lineHeight: 0.98, valign: 'bottom', bg, maxLines: 2});
  els.push(title);
  const facts = [['ABG artist', p.artist], ['Year', p.year], ['Size', p.size]].filter(f => f[1]);
  let fx = M + W * 0.57; let fy = 92;
  facts.forEach(([k, v]) => { els.push(T({id: id('factlabel'), role: 'label', ref: p.ref, x: fx, y: fy, w: 150, h: 22, text: k, font: 'lato', weight: 700, size: 15, color: plum, upper: true, bg, maxLines: 1})); els.push(T({id: id('fact'), role: 'body', ref: p.ref, x: fx + 160, y: fy, w: W - M - fx - 160, h: 22, text: v, font: 'outfit', weight: 400, size: 15, minSize: 12, color: ink, bg, maxLines: 1})); fy += 28; });
  let ty = py + 30;
  if (p.description) { const d = block(ctx, tx, ty, tw, {id: id('desc'), role: 'body', ref: p.ref, text: p.description, font: 'outfit', weight: 400, size: 19, minSize: 14, color: ink, lineHeight: 1.4, bg}); d.h = Math.min(d.h, 250); els.push(d); ty += d.h + 26; }
  const more = [['Materials', p.materials], ['Location', p.location]].concat(p.showBudget && p.budget ? [['Budget', p.budget]] : []).filter(f => f[1]);
  more.forEach(([k, v]) => { if (ty > H - 120) return; els.push(T({id: id('factlabel'), role: 'label', ref: p.ref, x: tx, y: ty, w: tw, h: 20, text: k, font: 'lato', weight: 700, size: 14, color: plum, upper: true, bg, maxLines: 1})); const b = block(ctx, tx, ty + 22, tw, {id: id('fact'), role: 'body', ref: p.ref, text: v, font: 'outfit', weight: 400, size: 15, minSize: 12, color: ink, lineHeight: 1.3, bg, maxLines: 3}); els.push(b); ty += 22 + b.h + 14; });
  els.push(...decor(ctx, 'arrow-lavender-left', photoRight ? px - 90 : px + pw - 60, py + phh - 70, 150, {opacity: 0.9}));
  return {w: W, h: H, bg, els};
}
function ctaSlide(ctx){
  const {C, G, fmt, id} = ctx; const W = fmt.w, H = fmt.h, M = 72; const s = sty(ctx);
  const els = [];
  els.push({type: 'rect', id: id('band'), x: 0, y: 0, w: W, h: H, fill: s.alt});
  els.push(T({id: id('headline'), role: 'headline', x: M, y: 90, w: W * 0.62, h: 360, text: (C.cta && C.cta.text) || 'Thank you', font: s.hf, weight: s.hw, size: s.hf === 'anton' ? 110 : 70, minSize: 40, color: s.headOnAlt, upper: s.upper, lineHeight: 1.04, valign: 'bottom', bg: s.alt}));
  els.push(T({id: id('contact'), role: 'contact', x: M, y: 500, w: W * 0.6, h: 120, text: [(G.contact || {}).websiteLabel, (G.contact || {}).email, (G.contact || {}).instagram].filter(Boolean).join('\n'), font: s.bf, weight: 600, size: 26, color: s.headOnAlt, lineHeight: 1.4, bg: s.alt}));
  const url = (C.cta && C.cta.url) || (G.contact || {}).website;
  if (url) els.push({type: 'qr', id: id('qr'), role: 'qr', url, x: W - M - 260, y: H - M - 260, size: 260, fg: '#1C1A22', bg: '#FFFFFF'});
  els.push(...logo(ctx, W - M - 260, 70, 120, ctx.dir === 'story' ? 'white' : 'color'));
  return {w: W, h: H, bg: s.alt, els};
}
