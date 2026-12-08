/* The Creative Studio pipeline, in order:
 *  1 interpret the request  2 audience, objective, category and use  3 retrieve ABG knowledge  4 content strategy
 *  5 choose sections  6 write for the audience  7 compose the layout  8 render and measure  9 correct automatically
 * 10 hand an editable document to the editor. Each stage is its own module, so any of them can improve alone. */
import { createTypesetter } from '../creative/type.js';
import { layoutDoc, FACES_USED } from './layout.js';
import { checkDoc } from './qa.js';
import { interpret, interpretPrompt, mergeInterpretation, retrieve, allowedFrom } from './knowledge.js';
import { composePrompt, fromProposal, fallbackDoc, buildDoc, condensePrompt, longestSections, checkOps } from './compose.js';
import { applyOps } from './schema.js';
import { numbersIn } from './qa.js';

let tsPromise = null;
/* one typesetter for measuring (fonts load once); exports make their own */
export function measurer(){ if (!tsPromise) tsPromise = createTypesetter().then(async ts => { await ts.preload(FACES_USED); return ts; }); return tsPromise; }
export async function exportTypesetter(){ const ts = await createTypesetter(); await ts.preload(FACES_USED); return ts; }

/* numbers the document may state: everything in its sources */
export function allowedForDoc(doc){
  const out = new Set();
  Object.values(doc.sources || {}).forEach(s => numbersIn([s.excerpt, s.label, s.scope, s.period].join(' ')).forEach(n => out.add(n)));
  return out;
}
/* layout + automatic correction; the corrections become part of the document (one undoable step) */
export function settle(doc, ts, brand, opts){
  let laid = layoutDoc(doc, ts, brand, {auto: !(opts && opts.auto === false), trim: !!(opts && opts.trim)});
  let d = doc;
  if (laid.fixes.length) { d = applyOps(doc, laid.fixes, {}).doc; laid = layoutDoc(d, ts, brand, {auto: false}); }
  const checks = checkDoc(d, laid, {ts, allowed: allowedForDoc(d), imageErrors: opts && opts.imageErrors, external: true});
  return {doc: d, laid, checks, steps: laid.steps || []};
}

/* ctx: {caps, guide, site (buildKnowledge), journal (gather), media (site_media rows), refsFor(brief) → Promise, brand: {asset, guide}, storyIds} */
export async function generate(request, hint, ctx, onStep){
  const step = t => onStep && onStep(t);
  step('Reading the request…');
  let brief = interpret(request, hint);
  if (ctx.caps && ctx.caps.sample && !(hint && hint.category && hint.audience)) {
    try { brief = mergeInterpretation(brief, await ctx.caps.sample.json(interpretPrompt(request), {modelTier: 'quick'})); } catch (e) {}
  }
  if (hint && hint.category) { brief.category = hint.category; if (brief.category === 'one_pager') brief.pages = 1; }
  /* creative direction: what staff chose, or ABG Signature */
  brief.direction = hint && hint.direction ? hint.direction : 'signature';
  if (hint && hint.pages && brief.category !== 'one_pager') brief.pages = hint.pages;
  if (hint && hint.storyIds && hint.storyIds.length) brief.wantsStories = true;
  step('Finding what ABG knows about this: website, Impact Journal, references and brand…');
  let refs = null; try { refs = ctx.refsFor ? await ctx.refsFor(brief) : null; } catch (e) { refs = null; }
  const j0 = ctx.journalFor ? ctx.journalFor(brief) : ctx.journal;
  const journal = j0 ? Object.assign({}, j0, hint && hint.storyIds ? {stories: (j0.stories || []).filter(s => hint.storyIds.includes(s.id)).concat((j0.stories || []).filter(s => !hint.storyIds.includes(s.id)))} : {}) : null;
  const r = retrieve({brief, site: ctx.site, journal, refs, guide: ctx.guide, media: ctx.media});
  /* only photos that actually load are offered (a missing file is replaced now, not reported later) */
  if (ctx.photoOk && r.photos.length) { const okList = await Promise.all(r.photos.map(p => Promise.race([ctx.photoOk(p.src).then(() => true, () => false), new Promise(res => setTimeout(() => res(false), 8000))]))); r.photos = r.photos.filter((p, i) => okList[i]); }
  step(ctx.caps && ctx.caps.sample ? 'Planning the content and writing for ' + (brief.audienceText || 'this audience') + '…' : 'Assembling the content from ABG’s own words…');
  let proposal = null;
  if (ctx.caps && ctx.caps.sample) {
    try { const raw = await ctx.caps.sample.json(composePrompt(r, ctx.guide)); proposal = fromProposal(raw, r, ctx.guide); if (proposal) proposal.ai = true; } catch (e) { proposal = null; }
  }
  if (!proposal) proposal = fallbackDoc(r, ctx.guide);
  let doc = buildDoc(r, proposal, ctx.guide);
  doc.meta.composedBy = proposal.ai ? 'claude' : 'rules';
  step('Composing the layout and measuring every line…');
  const ts = await measurer();
  const ai = !!(ctx.caps && ctx.caps.sample);
  let out = settle(doc, ts, ctx.brand, {trim: !ai});
  /* still too long: condense the wordiest sections without changing facts, then lay out again */
  if (out.laid.overflow && ctx.caps && ctx.caps.sample) {
    step('Condensing wording to fit, without changing any facts…');
    try {
      const raw = await ctx.caps.sample.json(condensePrompt(out.doc, longestSections(out.doc, 3)));
      const c = checkOps(raw, out.doc, null, r);
      if (c.changes.length) { const o2 = settle(c.doc, ts, ctx.brand); if (!o2.laid.overflow || o2.laid.overflow.excess < out.laid.overflow.excess) { out = o2; out.steps = (out.steps || []).concat(['Condensed wording']); } }
    } catch (e) {}
    if (out.laid.overflow) { const o3 = settle(out.doc, ts, ctx.brand, {trim: true}); if (!o3.laid.overflow || o3.laid.overflow.excess < out.laid.overflow.excess) out = o3; }
  }
  step('Checking layout, sources and permissions…');
  const notes = (proposal.notes || []).slice();
  if (!ctx.site || !ctx.site.programs.some(p => !p.notIndexed)) notes.unshift('The official website hasn’t been read yet, so program details are limited. Refresh it in Brand & Resources › Official ABG Website.');
  return {doc: out.doc, laid: out.laid, checks: out.checks, steps: out.steps, notes, retrieval: r, brief, allowed: allowedFrom(r)};
}
