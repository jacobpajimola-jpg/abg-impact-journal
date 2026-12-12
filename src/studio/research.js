/* Web research for the Material Builder (v1.7).
 * The server (Edge Function "studio") runs Claude with Anthropic's web search and web fetch tools and streams what it
 * actually does. This module builds a privacy-safe research request (topic, audience, purpose, ABG's public mission
 * and any links staff pasted: never story text or names), keeps only findings that point to a page the research
 * really saw, and turns them into document sources (class "external", ids X1, X2…) that every figure check, the
 * Sources panel and the material's source notes use. Pure functions plus one network call; no React. */

const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n || 400);
export const URL_RE = /https?:\/\/[^\s<>()"']+[^\s<>()"'.,;:!?]/gi;
/* words that mean "go and find evidence"; with no such words, research runs only when staff turn it on */
const ASKS = /\b(research|stud(y|ies)|statistic|evidence|cite|citation|source[sd]?|look (it )?up|find (data|research|a study|studies|statistics|numbers|evidence)|according to|journal article|academic|peer.?reviewed|report(s)? (on|about)|what does the (data|research))\b/i;
export function wantsResearch(text, on){ return !!on || ASKS.test(String(text || '')) || (String(text || '').match(URL_RE) || []).length > 0; }
export function urlsIn(text){ return [...new Set(String(text || '').match(URL_RE) || [])].slice(0, 5); }

/* names of people never go to a search engine: drop capitalized words that match known first names, and the
   words after "named"/"called" */
export function scrub(text, names){
  let t = String(text || '');
  (names || []).filter(n => n && n.length > 1).forEach(n => { t = t.replace(new RegExp('\\b' + String(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'gi'), 'a student'); });
  return t.replace(/\b(named|called)\s+[A-Z][a-z]+/g, '$1 [name withheld]');
}

/* the request the server receives (no story text, no names) */
export function researchRequest({instruction, doc, brief, mission, names, urls}){
  const d = doc || {}; const b = brief || {};
  const topic = scrub([instruction, d.request || b.request].filter(Boolean).join('. Material: '), names);
  return {task: 'research', topic: str(topic, 1500), audience: str(d.audience || b.audienceText || b.audience, 300), purpose: str(d.purpose || b.purpose, 400),
    context: str('Arts Bridging the Gap (ABG) is a Los Angeles nonprofit bringing arts programs (murals, visual arts, music, writing) to young people in under-resourced communities. ' + (mission || ''), 1200),
    urls: (urls || []).slice(0, 5)};
}

/* the JSON object the research ends with (it may be preceded by notes) */
function lastJson(text){
  const t = String(text || ''); let depth = 0, start = -1, best = null;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '{') { if (depth === 0) start = i; depth++; }
    else if (c === '}' && depth > 0) { depth--; if (depth === 0 && start >= 0) { const s = t.slice(start, i + 1); if (/"findings"/.test(s)) best = s; } }
  }
  if (!best) return null;
  try { return JSON.parse(best); } catch (e) { try { return JSON.parse(best.replace(/,\s*([}\]])/g, '$1')); } catch (e2) { return null; } }
}
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
const sameUrl = (a, b) => { const n = u => String(u || '').replace(/^https?:\/\/(www\.)?/, '').replace(/[#?].*$/, '').replace(/\/$/, '').toLowerCase(); return n(a) === n(b); };

/* findings → sources. Only findings whose page the research actually saw are kept (anything else is reported as
   unverifiable, never shown as a source); a quote is marked verified when the page's own cited text contains it. */
export function parseResearch(done){
  const seen = (done && done.sources) || [];
  const j = lastJson(done && done.text) || {};
  const out = []; const dropped = [];
  (Array.isArray(j.findings) ? j.findings : []).slice(0, 10).forEach(f => {
    if (!f || !f.finding) return;
    const page = seen.find(s => sameUrl(s.url, f.url));
    if (!page) { dropped.push(str(f.finding, 160)); return; }
    const q = str(f.quote, 300);
    const verified = !!(q && page.excerpt && page.excerpt.toLowerCase().replace(/\s+/g, ' ').includes(q.toLowerCase().replace(/\s+/g, ' ').slice(0, 60)));
    out.push({finding: str(f.finding, 400), stat: f.stat ? str(f.stat, 80) : '', quote: q, url: page.url, title: str(f.title || page.title, 200), publisher: str(f.publisher, 120) || host(page.url), date: str(f.date || page.date, 40), kind: ['statistic', 'study', 'context', 'organization'].includes(f.kind) ? f.kind : 'context', verified});
  });
  return {findings: out, summary: str(j.summary, 800), unavailable: (Array.isArray(j.unavailable) ? j.unavailable : []).map(x => str(x, 200)).concat(dropped.length ? ['Left out ' + dropped.length + ' finding(s) whose page couldn’t be confirmed.'] : []), cost: done && done.cost, usage: done && done.usage};
}

/* add findings to a retrieval result (and return the new source ids): X1, X2… after any already in the document */
export function addResearch(r, res, existing){
  if (!r || !res || !res.findings.length) return [];
  const taken = new Set(Object.keys(Object.assign({}, existing || {}, r.sources || {})));
  let n = 0; const nid = () => { do { n++; } while (taken.has('X' + n)); taken.add('X' + n); return 'X' + n; };
  const ids = [];
  r.research = (r.research || []).concat(res.findings.map(f => {
    const id = nid(); ids.push(id);
    r.sources[id] = {id, kind: 'web', cls: 'external', label: f.title + (f.publisher ? ' — ' + f.publisher : ''), url: f.url, publisher: f.publisher, date: f.date, quote: f.quote, finding: f.finding, verified: f.verified,
      excerpt: [f.finding, f.stat, f.quote].filter(Boolean).join(' '), period: f.date || '', retrievedAt: new Date().toISOString()};
    return Object.assign({id}, f);
  }));
  r.researchSummary = res.summary;
  return ids;
}

/* the research block for prompts */
export function researchBlock(r){
  if (!r || !(r.research || []).length) return '';
  return '\nEXTERNAL RESEARCH (from the web, found for this request; outside evidence, never ABG\'s own results):\n' +
    r.research.map(f => `[${f.id}] ${f.finding}${f.stat ? ' Figure as stated: ' + f.stat + '.' : ''} Source: ${f.title}, ${f.publisher}${f.date ? ' (' + f.date + ')' : ''}.`).join('\n') +
    (r.researchSummary ? '\nWhat the evidence shows: ' + r.researchSummary : '') +
    '\nRules for research: attribute it in the text ("According to the National Endowment for the Arts…", "A 2023 study by…"), list its id in the section\'s sources, keep each figure exactly as stated, and never present outside research as something ABG measured or achieved. Use research only where it genuinely strengthens the point; leave it out otherwise.';
}

/* the source notes a material carries when it cites outside research: one auto-maintained "sources" section */
export function citationOps(doc){
  const web = Object.values(doc.sources || {}).filter(s => s.kind === 'web');
  const cited = web.filter(s => doc.sections.some(x => x.type !== 'sources' && (x.sources || []).includes(s.id)));
  const auto = doc.sections.find(x => x.type === 'sources' && (x.ai === 'auto-citations' || /^Sources cited/.test(String(x.fields.body || ''))));
  if (!cited.length) return auto ? [{op: 'remove', section: auto.id}] : [];
  const body = 'Sources cited: ' + cited.map((s, i) => (i + 1) + '. ' + s.label + (s.date ? ' (' + s.date + ')' : '') + '. ' + String(s.url || '').replace(/^https?:\/\/(www\.)?/, '').slice(0, 90)).join('  ');
  if (auto) return String(auto.fields.body) === body ? [] : [{op: 'set', section: auto.id, field: 'body', value: body}];
  return [{op: 'add', after: doc.sections[doc.sections.length - 1] ? doc.sections[doc.sections.length - 1].id : null, section: {type: 'sources', variant: 'notes', fields: {body}, sources: cited.map(s => s.id), ai: 'auto-citations'}}];
}

/* stream the research from the server: onProgress gets one line per real operation */
export async function runResearch(sample, req, onProgress, signal){
  if (!sample || !sample.research) throw {code: 'research_unavailable', message: 'Web research isn’t set up yet.'};
  let done = null, err = null;
  await sample.research(req, ev => {
    if (ev.type === 'progress' && ev.text && onProgress) onProgress(ev);
    else if (ev.type === 'done') done = ev;
    else if (ev.type === 'error') err = ev;
  }, signal);
  if (err) throw {code: err.code || 'upstream_error', message: err.error || 'The research didn’t finish.'};
  if (!done) throw {code: 'upstream_error', message: 'The research was interrupted. Nothing was added.'};
  return parseResearch(done);
}
