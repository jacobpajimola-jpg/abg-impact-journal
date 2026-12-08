/* Page planning: a document with a requested page (or slide) count gets exactly that many pages.
 *
 * The composer proposes a page-by-page plan (each section knows its page). This module checks the plan against
 * the measured layout and corrects it:
 *   - page breaks are chosen so every page has a purpose-sized share of the content (no crammed pages, no page that
 *     is mostly empty), keeping the composer's breaks where they work;
 *   - when there is too little content for the count, it says how many pages are missing (the pipeline then asks
 *     Claude for more sections, or adds sections from ABG's own sources);
 *   - when there is too much, the layout engine's own corrections run against the exact count.
 * The result is laid out once more and counted; preview, saved document and exports all use that same document. */
import { layoutDoc, measureSections, pageLimit } from './layout.js';
import { applyOps } from './schema.js';

export const isSlides = doc => doc.format === 'slide';
/* the count the document must have: requested, else none (the Studio decides) */
export const targetOf = doc => doc.category === 'one_pager' ? 1 : (doc.settings.pages || 0);

/* page number of every section in a laid-out document: {secId: 1} (first page a section appears on) */
export function pageMap(laid){
  const out = {};
  (laid.boxes || []).forEach(b => { if (out[b.sec] == null) out[b.sec] = b.page + 1; });
  return out;
}

/* choose where pages start, for exactly n letter pages: dynamic programming over section boundaries.
   cost of a page: overflow (heavy), empty space (squared), a page that is only a call to action, and moving a
   break away from where the composer planned it (light). Returns the set of section ids that start a page. */
export function chooseBreaks(doc, m, n){
  const S = m.secs.length; if (!S || n < 1) return null;
  const cap = i => i === 0 ? (m.secs[0].bleedTop ? m.bleedRoom : m.secs[0].type === 'hero' ? m.heroRoom : m.firstRoom) : m.room;
  const planned = new Set(doc.sections.filter((s, i) => i > 0 && s.pageBreak).map(s => s.id));
  /* height of sections a..b-1 on one page */
  const hOf = (a, b) => { let h = 0; for (let k = a; k < b; k++) h += m.secs[k].h + (k > a ? m.secs[k].gap : 0); return h; };
  const pageCost = (a, b, pi) => {
    const h = hOf(a, b); const c = cap(pi === 0 ? 0 : 1);
    let cost = 0;
    if (h > c) {
      /* one section taller than a page is split by the layout engine; anything else that overflows is not allowed */
      if (b - a === 1 && m.secs[a].parts.length > 1) cost += 4 + Math.ceil(h / c) * 50; else cost += 1000 + (h - c);
    }
    const fill = Math.min(1, h / c);
    cost += Math.pow(1 - fill, 2) * 10;
    if (fill < 0.4) cost += 6;
    const types = m.secs.slice(a, b).map(x => x.type);
    if (types.every(t => t === 'cta' || t === 'contact' || t === 'sources')) cost += 8;
    if (pi > 0 && !planned.has(m.secs[a].id)) cost += 0.6;
    if (types[types.length - 1] === 'intro' && b < S) cost += 1.5; /* an introduction leads into what follows */
    return cost;
  };
  /* best[k][i]: cheapest way to put the first i sections on k pages */
  const INF = 1e18; const best = Array.from({length: n + 1}, () => new Array(S + 1).fill(INF)); const from = Array.from({length: n + 1}, () => new Array(S + 1).fill(-1));
  best[0][0] = 0;
  for (let k = 1; k <= n; k++) for (let i = 1; i <= S; i++) for (let j = k - 1; j < i; j++) {
    if (best[k - 1][j] >= INF) continue;
    const c = best[k - 1][j] + pageCost(j, i, k - 1);
    if (c < best[k][i]) { best[k][i] = c; from[k][i] = j; }
  }
  if (best[n][S] >= INF) return null;
  const starts = []; let i = S;
  for (let k = n; k >= 1; k--) { const j = from[k][i]; if (k > 1) starts.unshift(j); i = j; }
  return {starts: new Set(starts.map(x => m.secs[x].id)), cost: best[n][S], overfull: best[n][S] >= 1000};
}

/* how the content compares with the count: 'ok', 'short' (too little content: missing pages), or 'long' */
export function contentFor(doc, ts, brand, n){
  const m = measureSections(doc, ts, brand);
  if (isSlides(doc)) {
    const extra = m.secs.reduce((a, s) => a + (s.h > m.room && s.parts.length > 1 && doc.settings.allowMore ? Math.ceil(s.h / m.room) - 1 : 0), 0);
    const count = m.secs.length + extra;
    return {m, state: count < n ? 'short' : count > n ? 'long' : 'ok', missing: Math.max(0, n - count), extra: Math.max(0, count - n)};
  }
  const total = m.secs.reduce((a, s, i) => a + s.h + (i ? s.gap : 0), 0);
  const roomAll = m.firstRoom + (n - 1) * m.room;
  /* fewer sections than pages, or less than about half of the pages' room: more content is needed */
  const missing = Math.max(n - m.secs.length, Math.ceil((roomAll * 0.62 - total) / m.room));
  if (missing > 0) return {m, state: 'short', missing, total, roomAll};
  if (total > roomAll * 1.02) return {m, state: 'long', total, roomAll, excess: total - roomAll};
  return {m, state: 'ok', total, roomAll};
}

/* lay the document out at exactly n pages if the content allows it.
   Returns {doc, laid, pages, ok, steps}. opts.auto: run the layout engine's own corrections (spacing, variants, optional sections). */
export function fitPages(doc0, ts, brand, n, opts){
  const o = opts || {}; const steps = [];
  let doc = doc0;
  if (!n) { const laid = layoutDoc(doc, ts, brand, {auto: o.auto !== false, trim: o.trim}); return finish(doc, laid, ts, brand, 0, steps); }
  if (doc.settings.pages !== n || doc.settings.maxPages !== n) doc = applyOps(doc, [{op: 'pages', count: n}], {}).doc;
  if (isSlides(doc)) {
    const laid = layoutDoc(doc, ts, brand, {auto: o.auto !== false, trim: o.trim});
    return finish(doc, laid, ts, brand, n, steps);
  }
  /* letter pages: choose the breaks, lay out, and check */
  const m = measureSections(doc, ts, brand);
  const plan = chooseBreaks(doc, m, Math.min(n, m.secs.length));
  if (plan) {
    const ops = doc.sections.map((s, i) => ({op: 'break', section: s.id, on: i > 0 && plan.starts.has(s.id)})).filter(op => (doc.sections.find(s => s.id === op.section).pageBreak || false) !== op.on);
    if (ops.length) { doc = applyOps(doc, ops, {}).doc; steps.push('Planned the page breaks'); }
  }
  let laid = layoutDoc(doc, ts, brand, {auto: o.auto !== false, trim: o.trim});
  if (laid.fixes.length) { doc = applyOps(doc, laid.fixes, {}).doc; steps.push(...(laid.steps || [])); laid = layoutDoc(doc, ts, brand, {auto: false}); }
  /* a page the breaks couldn't keep (a section grew past a page): let the content flow, then plan again */
  if (laid.pages.length > n) {
    const flat = applyOps(doc, doc.sections.filter(s => s.pageBreak).map(s => ({op: 'break', section: s.id, on: false})), {}).doc;
    let l2 = layoutDoc(flat, ts, brand, {auto: o.auto !== false, trim: o.trim});
    let d2 = flat; if (l2.fixes.length) { d2 = applyOps(flat, l2.fixes, {}).doc; l2 = layoutDoc(d2, ts, brand, {auto: false}); }
    if (l2.pages.length <= n) { doc = d2; laid = l2; steps.push('Let the content flow across pages'); }
  }
  return finish(doc, laid, ts, brand, n, steps);
}
function finish(doc, laid, ts, brand, n, steps){
  const pages = laid.pages.length;
  /* pages with too little on them (the last page may end a little early) */
  const thin = !n || isSlides(doc) || doc.category === 'one_pager' ? [] : (laid.fill || []).map((f, i) => ({page: i + 1, f})).filter(x => x.f < (x.page === pages ? 0.5 : 0.68)).map(x => x.page);
  return {doc, laid, pages, target: n, ok: !n || pages === n, short: n && pages < n ? n - pages : 0, long: n && pages > n ? pages - n : 0, thin, steps};
}
export { pageLimit };

/* a page count stated in a refinement ("shorten this to three pages", "expand into a six-page packet",
   "add another page about…", "remove a slide"): the new count, or 0 when the instruction doesn't change it */
const WORDS = {one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20};
export function requestedCount(instruction, current){
  const t = String(instruction || '').toLowerCase();
  const num = '(\\d+|' + Object.keys(WORDS).join('|') + ')';
  const val = x => WORDS[x] || +x;
  let m = t.match(new RegExp('\\b' + num + '[\\s-]+(pages?|slides?)\\b'));
  if (m && !/\b(page|slide) \d/.test(m[0])) return val(m[1]);
  m = t.match(new RegExp('\\b(add|insert|include)\\s+' + num + '\\s+(more\\s+|new\\s+|extra\\s+)?(pages?|slides?)\\b'));
  if (m) return (current || 0) + val(m[2]);
  if (/\b(add|insert|include|create)\s+(another|one more|a new|an extra|an additional|a)\s+(page|slide)\b/.test(t)) return (current || 0) + 1;
  if (/\b(remove|delete|drop|cut)\s+(a|one)\s+(page|slide)\b/.test(t)) return Math.max(1, (current || 1) - 1);
  return 0;
}
