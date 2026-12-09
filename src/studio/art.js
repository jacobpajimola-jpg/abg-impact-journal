/* ABG creative identity for generated materials.
 * Drawn from ABG's own campaign work (the Giving Tuesday graphic is the foundational reference): warm peach and cream
 * paper, deep purple type, playful pastel accents (mint, sky blue, pink, mauve), bold headlines with occasional outlined
 * lettering, hand-drawn squiggles that frame the page, and photo strips of real programming.
 * This is a design language, not a template: the layout engine still composes every page from its content; this module
 * decides how expressive the result is and adds the organic motifs where they fit.
 *
 * Three creative directions (theme.direction), adapted per material type:
 *   professional  restrained: cream paper, purple type, mint accents, no motifs
 *   signature     the default: peach paper, a few squiggles framing the page, squiggle underlines on headings
 *   bold          campaign-inspired: more motifs, outlined display headlines
 * Older documents without a direction keep their original look (level 0, their stored theme).
 *
 * Motifs never overlap text, photos, the logo or colored panels: each squiggle is sampled along its curve and only
 * placed where every point clears the content by a margin. They sit at the page edges, usually bleeding off the page. */

export const CAMPAIGN = {peach: '#F3D8BB', cream: '#FFF6EC', purple: '#422174', mint: '#83CFAD', sky: '#49BFEA', pink: '#EC94C6', mauve: '#C398A6'};
export const MOTIF_COLORS = [CAMPAIGN.sky, CAMPAIGN.pink, CAMPAIGN.mint, CAMPAIGN.mauve];
/* ABG's full palette (v1.4): documents made since then carry theme.palette 'x' and use these colors; earlier
   documents keep the campaign colors above, so approved materials look exactly as they were approved */
export const PAL = {turquoise: '#13CFA5', magenta: '#E950DB', blue: '#35ACD4', orange: '#F5A238', purple: '#A34798', aubergine: '#48216E', paper: '#FCFBE8', peach: '#FFD3AA', mint: '#ACE8CB', ink: '#191919'};
/* per direction: squiggle colors, organic shape colors, mark color */
const X_ART = {
  signature: {strokes: [PAL.turquoise, PAL.magenta, PAL.blue, PAL.purple], blobs: [PAL.magenta, PAL.mint, PAL.blue, PAL.turquoise], marks: PAL.aubergine},
  bold: {strokes: [PAL.aubergine, PAL.magenta, PAL.blue, PAL.turquoise], blobs: [PAL.magenta, PAL.turquoise, PAL.peach, PAL.orange, PAL.blue], marks: PAL.aubergine},
};

export const DIRECTIONS = {
  professional: {label: 'Professional', desc: 'Refined, clean and understated.'},
  signature: {label: 'ABG Signature', desc: 'Balanced, artistic and distinctly ABG.'},
  bold: {label: 'Bold & Expressive', desc: 'Colorful, energetic and campaign-driven.'},
};
export const DEFAULT_DIRECTION = 'signature';
/* the theme each direction starts from (all within the campaign palette and approved fonts) */
export const DIRECTION_THEMES = {
  /* clean white paper, black type, a turquoise accent: understated and donor-facing */
  professional: {accent: 'turquoise', stat: 'grape', paper: 'white', heading: 'poppins', ink: 'black', density: 'balanced', palette: 'x'},
  /* warm peach paper, aubergine type, turquoise brush underlines, a few organic shapes and squiggles */
  signature: {accent: 'turquoise', stat: 'grape', paper: 'peach', heading: 'poppins', ink: 'grape', density: 'balanced', palette: 'x'},
  /* fresh mint paper, orange panels, oversized and outlined type, bold organic color fields and marks */
  bold: {accent: 'orange', stat: 'grape', paper: 'mint', heading: 'poppins', ink: 'grape', density: 'balanced', palette: 'x'},
};

/* how expressive this document is: the direction, adjusted to the material's audience and purpose */
export function artFor(doc){
  const dir = doc.theme && DIRECTIONS[doc.theme.direction] ? doc.theme.direction : null;
  const level = dir === 'bold' ? 2 : dir === 'signature' ? 1 : 0;
  const cat = doc.category;
  /* motifs on the opening page and on the pages after it */
  const M = {
    1: {one_pager: [4, 0], impact_report: [2, 1], partnership_packet: [2, 0], slide_deck: [4, 1]},
    2: {one_pager: [6, 0], impact_report: [4, 2], partnership_packet: [3, 1], slide_deck: [6, 2]},
  };
  const [first, rest] = level ? (M[level][cat] || [2, 1]) : [0, 0];
  /* organic color shapes and expressive marks: only in documents made with the full palette */
  const x = doc.theme && doc.theme.palette === 'x';
  const B = {1: {one_pager: [2, 0], impact_report: [2, 1], partnership_packet: [2, 1], slide_deck: [2, 1]}, 2: {one_pager: [3, 0], impact_report: [3, 2], partnership_packet: [3, 2], slide_deck: [3, 2]}};
  const [blobFirst, blobRest] = x && level ? (B[level][cat] || [1, 1]) : [0, 0];
  return {
    dir, level, first, rest, x, blobFirst, blobRest, bursts: x && level === 2 ? 1 : 0,
    colors: x && X_ART[dir] ? X_ART[dir] : null,
    /* outlined display lettering: always in Bold; in Signature only where a campaign feel suits (one-pagers, deck covers) */
    outline: level === 2 || (level === 1 && !x && (cat === 'one_pager' || cat === 'slide_deck')),
    underline: level >= 1,
    strip: level >= 1,
    center: level >= 1 && cat === 'one_pager',
    stroke: level === 2 ? 13 : 11,
  };
}

/* ---------- hand-drawn squiggles, as cubic Bézier paths in a unit box ---------- */
/* each: box aspect [w, h] at letter scale, and points [x0,y0, c1x,c1y, c2x,c2y, x,y, ...] in 0..1 */
const SQUIGGLES = [
  {w: 170, h: 62, p: [0, .62, .14, .05, .3, .08, .42, .5, .55, .92, .72, .96, .85, .55, .91, .36, .96, .26, 1, .2]},
  {w: 96, h: 124, p: [.12, 0, 0, .36, .24, .56, .55, .55, .86, .54, .98, .76, .84, 1]},
  {w: 46, h: 176, p: [.5, 0, 1, .16, 0, .34, .5, .5, 1, .66, 0, .84, .5, 1]},
  {w: 150, h: 70, p: [0, .7, .12, .2, .3, .05, .44, .4, .58, .78, .76, .95, .9, .55, .95, .38, .98, .3, 1, .26]},
  {w: 132, h: 92, p: [0, 1, .14, .08, .45, .08, .55, .56, .62, .86, .8, .92, 1, .5]},
  {w: 180, h: 48, p: [0, .5, .1, 0, .22, 0, .33, .5, .44, 1, .56, 1, .67, .5, .78, 0, .9, 0, 1, .45]},
];
/* a short wave used as a painted underline under headings */
const UNDERLINE = [0, .55, .12, .05, .24, .05, .36, .55, .48, 1, .6, 1, .72, .55, .84, .1, .94, .1, 1, .4];

function rng(seedStr){
  let h = 2166136261; for (const ch of String(seedStr)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
/* orient a unit-box path: rot in quarter turns, mirror horizontally */
function orient(p, rot, mirror){
  const out = [];
  for (let i = 0; i < p.length; i += 2) {
    let u = p[i], v = p[i + 1];
    if (mirror) u = 1 - u;
    for (let r = 0; r < rot; r++) { const t = u; u = 1 - v; v = t; }
    out.push(u, v);
  }
  return out;
}
const place = (p, x, y, w, h) => p.map((n, i) => i % 2 ? y + n * h : x + n * w);
function samples(pts, per){
  const out = [[pts[0], pts[1]]];
  for (let i = 2; i + 5 < pts.length; i += 6) {
    const [x0, y0] = [pts[i - 2], pts[i - 1]], [x1, y1, x2, y2, x3, y3] = pts.slice(i, i + 6);
    for (let k = 1; k <= per; k++) { const t = k / per, a = 1 - t;
      out.push([a * a * a * x0 + 3 * a * a * t * x1 + 3 * a * t * t * x2 + t * t * t * x3, a * a * a * y0 + 3 * a * a * t * y1 + 3 * a * t * t * y2 + t * t * t * y3]); }
  }
  return out;
}
export function pathD(pts){
  let d = 'M' + pts[0].toFixed(1) + ' ' + pts[1].toFixed(1);
  for (let i = 2; i + 5 < pts.length; i += 6) d += ' C' + pts.slice(i, i + 6).map(n => n.toFixed(1)).join(' ');
  return d;
}
export function boundsOf(pts){
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); }
  return {x: x0, y: y0, w: x1 - x0, h: y1 - y0};
}
export function pathEl(id, pts, color, width, extra){
  const b = boundsOf(pts);
  return Object.assign({type: 'path', id, role: 'motif', decorative: true, pts, stroke: color, width, cap: 'round', x: b.x, y: b.y, w: b.w, h: b.h}, extra || {});
}
/* the area every content element occupies (motifs keep clear of all of it) */
export function occupied(els, pad){
  return els.filter(e => e && e.role !== 'motif' && e.role !== 'pagebg').map(e => {
    if (e.type === 'line') return {x: Math.min(e.x1, e.x2) - pad, y: Math.min(e.y1, e.y2) - pad, w: Math.abs(e.x2 - e.x1) + 2 * pad, h: Math.abs(e.y2 - e.y1) + 2 * pad};
    if (e.type === 'path') return {x: e.x - pad, y: e.y - pad, w: e.w + 2 * pad, h: e.h + 2 * pad};
    const w = e.type === 'qr' ? e.size : e.w, h = e.type === 'qr' ? e.size : e.h;
    return w > 0 && h > 0 ? {x: e.x - pad, y: e.y - pad, w: w + 2 * pad, h: h + 2 * pad} : null;
  }).filter(Boolean);
}
const hits = (pt, r, rects) => rects.some(q => pt[0] + r > q.x && pt[0] - r < q.x + q.w && pt[1] + r > q.y && pt[1] - r < q.y + q.h);

/* place up to n squiggles around the page edges where they clear all content */
export function motifsFor(page, n, opts){
  if (!n) return [];
  const {W, H, scale, stroke, seed, idOf} = opts;
  const COLORS = opts.colors || MOTIF_COLORS;
  const r = rng(seed);
  const pad = 10 * scale, half = stroke * scale / 2;
  const blocked = occupied(page.els, pad);
  const out = [];
  const perimeter = 2 * (W + H);
  let color = Math.floor(r() * COLORS.length);
  for (let attempt = 0; attempt < 140 && out.length < n; attempt++) {
    const tpl = SQUIGGLES[Math.floor(r() * SQUIGGLES.length)];
    const rot = Math.floor(r() * 4), mirror = r() < 0.5;
    const pts0 = orient(tpl.p, rot, mirror);
    const sz = (0.85 + r() * 0.5) * scale;
    const w = (rot % 2 ? tpl.h : tpl.w) * sz, h = (rot % 2 ? tpl.w : tpl.h) * sz;
    /* a point on the page edge; the motif straddles it, partly off the page */
    const d = r() * perimeter; let cx, cy;
    if (d < W) { cx = d; cy = 0; } else if (d < W + H) { cx = W; cy = d - W; } else if (d < 2 * W + H) { cx = 2 * W + H - d; cy = H; } else { cx = 0; cy = perimeter - d; }
    const inset = (0.15 + r() * 0.3);
    const x = cx - w / 2 + (cx === 0 ? w * inset : cx === W ? -w * inset : 0);
    const y = cy - h / 2 + (cy === 0 ? h * inset : cy === H ? -h * inset : 0);
    const pts = place(pts0, x, y, w, h);
    const sm = samples(pts, 14);
    const inside = sm.filter(p => p[0] > 0 && p[0] < W && p[1] > 0 && p[1] < H).length;
    if (inside < sm.length * 0.35) continue;
    if (sm.some(p => hits(p, half, blocked))) continue;
    if (sm.some(p => out.some(o => o.sm.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < stroke * scale * 2.2)))) continue;
    out.push({sm, el: pathEl(idOf('motif'), pts, COLORS[color++ % COLORS.length], stroke * scale)});
  }
  return out.map(o => o.el);
}

/* ---------- organic color shapes (filled, closed Bézier outlines) ---------- */
const BLOBS = [
  'M44 10 C92 -8 172 8 186 58 C200 108 160 150 104 154 C46 158 4 124 6 78 C8 44 20 20 44 10',
  'M30 30 C70 -6 150 4 182 44 C210 80 182 130 136 150 C84 172 26 150 10 108 C-2 76 6 52 30 30',
  'M60 8 C110 0 170 30 176 80 C182 126 140 156 98 158 C52 160 2 132 6 86 C8 50 22 14 60 8',
].map(d => { const n = d.match(/-?\d+(\.\d+)?/g).map(Number); return n.map((v, i) => i % 2 ? v / 162 : v / 192); });
function inPoly(pt, poly){ let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; }
/* does a filled shape cover or touch any of these boxes? */
export function shapeHits(el, rects, pad){
  const poly = samples(el.pts, 10); const p = pad || 0;
  return rects.some(q => { const R = {x: q.x - p, y: q.y - p, w: q.w + 2 * p, h: q.h + 2 * p};
    if (poly.some(pt => pt[0] > R.x && pt[0] < R.x + R.w && pt[1] > R.y && pt[1] < R.y + R.h)) return true;
    const pts = []; const sx = Math.max(1, Math.ceil(R.w / 12)), sy = Math.max(1, Math.ceil(R.h / 12));
    for (let i = 0; i <= sx; i++) { pts.push([R.x + R.w * i / sx, R.y], [R.x + R.w * i / sx, R.y + R.h]); }
    for (let j = 0; j <= sy; j++) { pts.push([R.x, R.y + R.h * j / sy], [R.x + R.w, R.y + R.h * j / sy]); }
    pts.push([R.x + R.w / 2, R.y + R.h / 2]);
    return pts.some(pt => inPoly(pt, poly)); });
}
/* up to n organic shapes bleeding off the page corners and edges, where they clear all content */
export function blobsFor(page, n, opts){
  if (!n) return [];
  const {W, H, scale, seed, idOf, colors} = opts;
  const r = rng('blob:' + seed);
  const blocked = occupied(page.els, 10 * scale);
  const out = []; let color = Math.floor(r() * colors.length);
  const anchors = [[0, 0], [W, 0], [W, H], [0, H], [W / 2, 0], [W, H / 2], [W / 2, H], [0, H / 2]];
  for (let attempt = 0; attempt < 120 && out.length < n; attempt++) {
    const a = anchors[attempt < 32 ? attempt % 4 : Math.floor(r() * anchors.length)];
    const tpl = BLOBS[Math.floor(r() * BLOBS.length)];
    const sz = (attempt < 32 ? 220 - attempt * 3 : 90 + r() * 120) * scale;
    const w = sz, h = sz * (0.8 + r() * 0.3);
    const x = a[0] - w * (0.35 + r() * 0.3), y = a[1] - h * (0.35 + r() * 0.3);
    const mirror = r() < 0.5;
    const pts = place(orient(tpl, 0, mirror), x, y, w, h);
    const el = Object.assign(pathEl(idOf('shape'), pts, null, 0), {fill: colors[color % colors.length], closed: true, role: 'motif'});
    const poly = samples(pts, 8);
    const inside = poly.filter(p => p[0] > 0 && p[0] < W && p[1] > 0 && p[1] < H).length;
    if (inside < poly.length * 0.2) continue;
    if (shapeHits(el, blocked, 0)) continue;
    if (out.some(o => shapeHits(el, [{x: o.x, y: o.y, w: o.w, h: o.h}], 0) && shapeHits(o, [{x: el.x, y: el.y, w: el.w, h: el.h}], 0))) continue;
    color++; out.push(el);
  }
  return out;
}
/* expressive marks: three short strokes bursting outward, placed in clear space near an edge */
export function burstFor(page, opts){
  const {W, H, scale, seed, idOf, color} = opts;
  const r = rng('burst:' + seed); const blocked = occupied(page.els, 8 * scale);
  for (let attempt = 0; attempt < 80; attempt++) {
    const cx = (0.1 + r() * 0.8) * W, cy = r() < 0.5 ? (0.04 + r() * 0.1) * H : (0.86 + r() * 0.1) * H;
    const len = (24 + r() * 10) * scale, rot = r() * Math.PI * 2;
    const lines = [-0.55, 0, 0.55].map((da, i) => { const ang = rot + da; const r0 = 10 * scale; const x0 = cx + Math.cos(ang) * r0, y0 = cy + Math.sin(ang) * r0, x1 = cx + Math.cos(ang) * (r0 + len * (i === 1 ? 1.15 : 1)), y1 = cy + Math.sin(ang) * (r0 + len * (i === 1 ? 1.15 : 1));
      return pathEl(idOf('mark'), [x0, y0, x0 + (x1 - x0) / 3, y0 + (y1 - y0) / 3, x0 + 2 * (x1 - x0) / 3, y0 + 2 * (y1 - y0) / 3, x1, y1], color, 5.5 * scale); });
    if (lines.some(l => l.x < 4 || l.y < 4 || l.x + l.w > W - 4 || l.y + l.h > H - 4)) continue;
    if (lines.some(l => strokeHits(l, blocked, 0))) continue;
    return lines;
  }
  return [];
}

/* a painted squiggle underline under a heading */
export function underlineEl(id, x, y, w, h, color, width){
  return pathEl(id, place(UNDERLINE, x, y, w, h), color, width, {role: 'decor'});
}

/* does a motif's stroke touch any of these boxes? (used by quality checks) */
export function strokeHits(el, rects, pad){
  const sm = samples(el.pts, 14); const r = (el.width || 1) / 2 + (pad || 0);
  return rects.some(q => sm.some(pt => pt[0] + r > q.x && pt[0] - r < q.x + q.w && pt[1] + r > q.y && pt[1] - r < q.y + q.h));
}
