/* The Material Builder pipeline, in order:
 *  1 interpret the request  2 audience, objective, category and use  3 retrieve ABG knowledge  4 content strategy
 *  5 choose sections  6 write for the audience  7 compose the layout  8 render and measure  9 correct automatically
 * 10 hand an editable document to the editor. Each stage is its own module, so any of them can improve alone. */
import { createTypesetter } from '../creative/type.js';
import { layoutDoc, FACES_USED } from './layout.js';
import { checkDoc } from './qa.js';
import { interpret, interpretPrompt, mergeInterpretation, retrieve, allowedFrom } from './knowledge.js';
import { composePrompt, fromProposal, fallbackDoc, buildDoc, condensePrompt, longestSections, checkOps, expandPrompt, fillerSections, shrinkPrompt, planPrompt, pagesPrompt, pageGroups, pagesFor } from './compose.js';
import { fitPages, contentFor, targetOf, pageMap } from './pages.js';
import { trimTo } from './compose.js';
import { defaultPages } from './guides.js';
import { applyOps } from './schema.js';
import { numbersIn } from './qa.js';
import { addResearch, citationOps } from './research.js';

let tsPromise = null;
/* one typesetter for measuring (fonts load once); exports make their own */
export function measurer(){ if (!tsPromise) tsPromise = createTypesetter().then(async ts => { await ts.preload(FACES_USED); return ts; }); return tsPromise; }
export async function exportTypesetter(){ const ts = await createTypesetter(); await ts.preload(FACES_USED); return ts; }

/* numbers the document may state: everything in its sources */
export function allowedForDoc(doc){
  const out = new Set();
  Object.values(doc.sources || {}).forEach(s => numbersIn([s.excerpt, s.label, s.scope, s.period].join(' ')).forEach(n => out.add(n)));
  /* numbers in the full sources the document was written from (recorded when it was made) */
  ((doc.meta || {}).numbers || []).forEach(n => out.add(String(n)));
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
    try { brief = mergeInterpretation(brief, await ctx.caps.sample.json(interpretPrompt(request), {modelTier: 'quick', feature: 'material'})); } catch (e) {}
  }
  if (hint && hint.category) { brief.category = hint.category; if (brief.category === 'one_pager') brief.pages = 1; }
  /* creative direction: what staff chose, or ABG Signature */
  brief.direction = hint && hint.direction ? hint.direction : 'signature';
  if (hint && hint.pages && brief.category !== 'one_pager') { brief.pages = hint.pages; brief.pagesExplicit = true; }
  if (brief.category === 'one_pager') { brief.pages = 1; brief.pagesExplicit = false; }
  if (hint && hint.storyIds && hint.storyIds.length) brief.wantsStories = true;
  step('Finding what ABG knows about this: website, Impact Journal, references and brand…');
  let refs = null; try { refs = ctx.refsFor ? await ctx.refsFor(brief) : null; } catch (e) { refs = null; }
  const j0 = ctx.journalFor ? ctx.journalFor(brief) : ctx.journal;
  const journal = j0 ? Object.assign({}, j0, hint && hint.storyIds ? {stories: (j0.stories || []).filter(s => hint.storyIds.includes(s.id)).concat((j0.stories || []).filter(s => !hint.storyIds.includes(s.id)))} : {}) : null;
  const r = retrieve({brief, site: ctx.site, journal, refs, guide: ctx.guide, media: ctx.media});
  /* no length in the request: the Studio chooses one that suits the material and what ABG has to say */
  if (!brief.pages) brief.pages = defaultPages(brief.category, r);
  /* only photos that actually load are offered (a missing file is replaced now, not reported later) */
  if (ctx.photoOk && r.photos.length) { const okList = await Promise.all(r.photos.map(p => Promise.race([ctx.photoOk(p.src).then(() => true, () => false), new Promise(res => setTimeout(() => res(false), 8000))]))); r.photos = r.photos.filter((p, i) => okList[i]); }
  /* outside research, only when staff turned it on or asked for it; it runs server-side and never sees journal content */
  let researched = null; const researchNotes = [];
  if (ctx.research && ctx.caps && ctx.caps.sample) {
    step('Researching outside evidence for ' + (brief.audienceText || 'this audience') + '…');
    try {
      researched = await ctx.research(brief, step);
      if (researched && researched.findings.length) addResearch(r, researched, {});
      else researchNotes.push('Research found nothing reliable enough to cite, so the material uses ABG’s own sources only.');
      if (researched && researched.unavailable && researched.unavailable.length) researchNotes.push(researched.unavailable.join(' '));
    } catch (e) { researchNotes.push(e && e.code === 'budget_reached' ? e.message : 'Research couldn’t run (' + ((e && e.message) || 'unavailable') + '), so the material uses ABG’s own sources only.'); }
  }
  step(ctx.caps && ctx.caps.sample ? 'Planning ' + (brief.category === 'one_pager' ? 'the page' : brief.pages + (brief.category === 'slide_deck' ? ' slides' : ' pages')) + ' and writing for ' + (brief.audienceText || 'this audience') + '…' : 'Assembling the content from ABG’s own words…');
  let proposal = null;
  if (ctx.caps && ctx.caps.sample) {
    const n = pagesFor(brief);
    /* short materials in one reply; longer ones planned first, then written a few pages at a time, in parallel */
    const failed = e => { proposal = null; if (e && e.code === 'budget_reached') researchNotes.push(e.message + ' This version was assembled from ABG’s own words without Claude.'); };
    if (n <= 2) { try { const raw = await ctx.caps.sample.json(composePrompt(r, ctx.guide), {feature: 'material'}); proposal = fromProposal(raw, r, ctx.guide); } catch (e) { failed(e); } }
    else { try { proposal = await composeInSteps(r, ctx, step); } catch (e) { failed(e); } }
    if (proposal) proposal.ai = true;
  }
  if (!proposal) proposal = fallbackDoc(r, ctx.guide);
  let doc = buildDoc(r, proposal, ctx.guide);
  doc.meta.composedBy = proposal.ai ? 'claude' : 'rules';
  if (researched) doc.meta.research = {at: new Date().toISOString(), summary: researched.summary || '', found: researched.findings.length, dropped: researched.dropped || 0};
  /* research the material cites gets source notes before the pages are balanced */
  const cites = citationOps(doc); if (cites.length) doc = applyOps(doc, cites, {}).doc;
  /* what the Impact Journal looked like when this material was made, so a reopened material can show that its
     source stories have changed since, without ever changing the material itself */
  doc.meta.journal = {at: new Date().toISOString(), period: brief.period && brief.period.label ? brief.period.label : '', stories: (r.stories || []).map(x => ({id: x.storyId, title: x.title, updatedAt: (journal && (journal.stories || []).find(y => y.id === x.storyId) || {}).updatedAt || ''})).filter(x => x.id),
    stats: (r.stats || []).filter(x => x.journalCount).map(x => ({label: x.label, value: x.value, period: x.period || ''}))};
  step('Composing the layout and measuring every line…');
  const ts = await measurer();
  const fit = await enforcePages(doc, {ts, brand: ctx.brand, sample: ctx.caps && ctx.caps.sample, r, onStep: step});
  step('Checking layout, sources and permissions…');
  const checks = checkDoc(fit.doc, fit.laid, {ts, allowed: allowedForDoc(fit.doc), imageErrors: null, external: true});
  const notes = (proposal.notes || []).concat(researchNotes, fit.notes);
  if (!ctx.site || !ctx.site.programs.some(p => !p.notIndexed)) notes.unshift('The official website hasn’t been read yet, so program details are limited. Refresh it in Brand & Resources › Official ABG Website.');
  return {doc: fit.doc, laid: fit.laid, checks, steps: fit.steps, notes, retrieval: r, brief, allowed: allowedFrom(r)};
}

/* plan, then write the pages in groups at the same time; a group that fails is retried once a page at a time */
async function composeInSteps(r, ctx, step){
  const sample = ctx.caps.sample; const b = r.brief; const n = pagesFor(b); const slides = b.category === 'slide_deck';
  const planRaw = await sample.json(planPrompt(r, ctx.guide), {feature: 'material'});
  const plan = ((planRaw && planRaw.plan) || []).filter(p => p && +p.page >= 1).map(p => ({page: Math.round(+p.page), purpose: String(p.purpose || '').slice(0, 200), photos: (p.photos || []).map(String).slice(0, 6), sections: (p.sections || []).slice(0, 8)}));
  if (plan.length < Math.min(n, 2)) throw new Error('no plan');
  step('Writing ' + n + (slides ? ' slides' : ' pages') + ' from the plan…');
  const groups = pageGroups(Math.max(n, plan.length), slides);
  const write = pages => sample.json(pagesPrompt(r, ctx.guide, plan, pages), {feature: 'material'}).then(x => (x && x.sections) || []);
  const results = await Promise.all(groups.map(g => write(g).catch(async () => { const parts = await Promise.all(g.map(p => write([p]).catch(() => []))); return parts.flat(); })));
  const sections = results.flat().map(s => Object.assign({}, s, {page: Math.round(+s.page) || 0})).sort((a, b2) => (a.page || 0) - (b2.page || 0));
  if (!sections.length) throw new Error('no sections');
  return fromProposal({title: planRaw.title, plan, sections, notes: planRaw.notes}, r, ctx.guide);
}
/* make the document exactly its page (slide) count: plan the breaks, add content when there is too little (Claude,
   else ABG's own sources), condense when there is too much, and count the rendered pages again after each step.
   Used after generation and after document-wide refinements. */
export async function enforcePages(doc0, o){
  const {ts, brand, sample, r} = o; const step = t => o.onStep && o.onStep(t);
  const n = targetOf(doc0); const steps = []; const notes = [];
  let doc = doc0;
  const apply = (raw, label) => { const c = checkOps(raw, doc, null, r); c.notes.forEach(x => notes.push(x)); if (c.changes.length) { carrySources(c.doc, r); doc = c.doc; steps.push(label); return true; } return false; };
  const addFiller = missing => { if (!r) return false; const extra = fillerSections(doc, r, missing); if (!extra.length) return false;
    const ctaAt = doc.sections.findIndex(s => s.type === 'cta' || s.type === 'contact'); const after = ctaAt > 0 ? doc.sections[ctaAt - 1].id : doc.sections[doc.sections.length - 1].id;
    let prev = after; const ops = extra.map(sec => { const op = {op: 'add', after: prev, section: sec}; prev = sec.id; return op; });
    doc = applyOps(doc, ops, {}).doc; carrySources(doc, r); steps.push('Added ' + extra.length + ' section' + (extra.length === 1 ? '' : 's') + ' from ABG sources to reach ' + n + (doc.format === 'slide' ? ' slides' : ' pages')); return true; };
  let out = null; let filled = false; let condensed = 0; let tightened = false;
  for (let round = 0; round < 6; round++) {
    /* too little content for the count (fewer sections than pages, or pages that would be mostly empty) */
    if (n > 1) {
      const c = contentFor(doc, ts, brand, n);
      if (c.state === 'short') {
        step('Developing ' + c.missing + ' more ' + (doc.format === 'slide' ? 'slide' : 'page') + (c.missing === 1 ? '' : 's') + ' of content…');
        let done = false;
        if (sample && round < 2) { try { const fit0 = fitPages(doc, ts, brand, n, {auto: false}); done = apply(await sample.json(expandPrompt(doc, pageMap(fit0.laid), n, c.missing, r)), 'Added content for the requested length'); } catch (e) {} }
        if (!done) done = addFiller(c.missing);
        if (done) continue;
      }
    }
    out = fitPages(doc, ts, brand, n, {trim: !sample});
    doc = out.doc; out.steps.forEach(x => { if (!steps.includes(x)) steps.push(x); });
    /* the right count, but pages that are only partly filled: one round of content for those pages */
    if (out.ok && out.thin && out.thin.length && sample && !filled) {
      filled = true; step('Developing page' + (out.thin.length === 1 ? ' ' + out.thin[0] : 's ' + out.thin.join(', ')) + ' further…');
      let done = false; try { done = apply(await sample.json(expandPrompt(doc, pageMap(out.laid), n, 0, r, out.thin)), 'Added content to partly filled pages'); } catch (e) {}
      if (done) continue;
    }
    if (out.ok) break;
    if (out.short) {
      step('Adding content to reach ' + n + (doc.format === 'slide' ? ' slides' : ' pages') + '…');
      let done = false;
      if (sample && round < 2) { try { done = apply(await sample.json(expandPrompt(doc, pageMap(out.laid), n, out.short, r)), 'Added content for the requested length'); } catch (e) {} }
      if (!done) done = addFiller(out.short);
      if (!done) break;
      continue;
    }
    if (out.long) {
      step('Condensing to fit ' + n + (doc.format === 'slide' ? ' slides' : n === 1 ? ' page' : ' pages') + ' without changing any facts…');
      let done = false;
      /* condensing gets two tries; after that, the least essential sections go */
      if (sample && condensed < 2) { condensed++; try { done = apply(await sample.json(n === 1 ? condensePrompt(doc, longestSections(doc, 3)) : shrinkPrompt(doc, pageMap(out.laid), n, out.pages)), 'Condensed wording'); } catch (e) {} }
      if (!done) { const t = fitPages(doc, ts, brand, n, {trim: true}); if (t.pages < out.pages) { doc = t.doc; out = t; done = true; } }
      /* a one-pager: shorten list descriptions to their first clause before anything is left out (photos stay) */
      if (!done && n === 1 && !tightened) { tightened = true; const ops = []; doc.sections.forEach(sec => { if (!['programs', 'steps', 'timeline'].includes(sec.type) || (sec.edited || {}).items) return; (sec.fields.items || []).forEach(it => { if (it.body && it.body.length > 120) ops.push({op: 'set', section: sec.id, field: 'items.' + it.id + '.body', value: trimTo(it.body, 110)}); }); });
        if (ops.length) { doc = applyOps(doc, ops, {}).doc; steps.push('Shortened the list descriptions'); done = true; } }
      /* still too long: leave out the least essential sections (optional ones first, never the opening or the ask) */
      if (!done) {
        /* one section at a time, least essential first, until it fits (slides: as many as are over) */
        const order = leastEssential(doc, 99, null); const cut = [];
        for (const id of order) {
          if (doc.format === 'slide' && cut.length >= out.pages - n) break;
          cut.push(id); const trial = applyOps(doc, [{op: 'remove', section: id}], {}).doc;
          doc = trial; if (doc.format !== 'slide') { const t = fitPages(doc, ts, brand, n, {trim: !sample}); if (t.pages <= n) break; }
        }
        if (cut.length) { steps.push('Left out ' + cut.length + ' less essential section' + (cut.length === 1 ? '' : 's') + ' to keep ' + n + (doc.format === 'slide' ? ' slides' : n === 1 ? ' page' : ' pages')); done = true; }
      }
      if (!done) break;
    }
  }
  if (!out) out = fitPages(doc, ts, brand, n, {trim: !sample});
  if (!out.ok && n) notes.push('This ' + (doc.format === 'slide' ? 'deck has ' + out.pages + ' slides' : 'document has ' + out.pages + ' pages') + '; ' + n + ' were requested. ' + (out.short ? 'There isn’t enough approved source material for more; add a reference document or photos, or choose fewer pages.' : 'Remove a section or choose more pages.'));
  return {doc: out.doc, laid: out.laid, steps, notes, ok: out.ok, pages: out.pages, target: n};
}
/* sections that can go first when a document is too long: optional, then added filler, then supporting types */
/* photography goes last: a material without photos reads as a text document */
const DROP_ORDER = ['sources', 'text', 'quote', 'partners', 'timeline', 'intro', 'story', 'chart', 'steps', 'contact', 'collage', 'photo', 'programs', 'stats'];
function leastEssential(doc, k, c){
  const secs = doc.sections; if (secs.length <= 2 || k <= 0) return [];
  const keep = new Set([secs[0].id, (secs.filter(s => s.type === 'cta').pop() || secs[secs.length - 1]).id]);
  /* a one-pager keeps its photography over a row of figures */
  const typeOrder = doc.category === 'one_pager' ? DROP_ORDER.filter(t => t !== 'stats' && t !== 'chart').slice(0, 9).concat(['chart', 'stats'], DROP_ORDER.slice(9).filter(t => t !== 'stats' && t !== 'chart')) : DROP_ORDER;
  const score = s => (s.optional ? 0 : 100) + (/Added/.test(s.ai || '') ? 0 : 50) + (Object.keys(s.edited || {}).length ? 1000 : 0) + Math.max(0, typeOrder.indexOf(s.type)) * 2;
  const order = secs.filter(s => !keep.has(s.id)).map((s, i) => ({s, sc: score(s) - i * 0.01})).sort((a, b) => a.sc - b.sc).map(x => x.s.id);
  /* letter pages: enough sections to cover the measured excess (at least one) */
  if (c && c.m) { const need = Math.max(1, (c.total || 0) - (c.roomAll || 0) * 0.95); const h = new Map(c.m.secs.map(x => [x.id, x.h + x.gap])); const out = []; let got = 0; for (const id of order) { if (got >= need && out.length) break; out.push(id); got += h.get(id) || 0; } return out.slice(0, secs.length - 2); }
  return order.slice(0, Math.min(k, secs.length - 2));
}
/* sources a change relies on travel with the document */
function carrySources(doc, r){ if (!r) return; doc.sections.forEach(s => (s.sources || []).forEach(id => { if (!doc.sources[id] && r.sources[id]) doc.sources[id] = r.sources[id]; })); }
