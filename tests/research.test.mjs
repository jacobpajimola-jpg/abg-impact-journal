/* Web research for the Material Builder (v1.7): run with `node tests/research.test.mjs` */
import { wantsResearch, urlsIn, scrub, researchRequest, parseResearch, addResearch, citationOps, researchBlock } from '../src/studio/research.js';
import { normalizeDoc, applyOps } from '../src/studio/schema.js';
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m); };

/* when research runs */
ok(!wantsResearch('Make the opening more emotional', false), 'ordinary edits never trigger research');
ok(wantsResearch('Find a study on arts and student well-being', false) && wantsResearch('cite some statistics on arts education', false), 'asking for evidence triggers it');
ok(wantsResearch('Use https://www.arts.gov/impact/research for page 2', false), 'a pasted link triggers it');
ok(wantsResearch('anything', true), 'the toggle turns it on');
ok(urlsIn('see https://a.org/x. and https://a.org/x').length === 1 && urlsIn('see https://a.org/x.')[0] === 'https://a.org/x', 'links found, trailing punctuation dropped, no duplicates');

/* privacy: names and story text never reach the search */
const s1 = scrub('Write about Maria and a student named Jordan who painted a mural', ['Maria']);
ok(!/Maria|Jordan/.test(s1), 'known first names and "named X" are removed (' + s1 + ')');
const req = researchRequest({instruction: 'Add research on how murals help Maria’s school', brief: {audienceText: 'corporate partners', purpose: 'sponsorship', request: 'Corporate sponsorship packet'}, mission: 'Bridging the gap through art.', names: ['Maria'], urls: ['https://example.org/a']});
ok(!/Maria/.test(JSON.stringify(req)) && req.task === 'research' && req.audience === 'corporate partners' && req.urls.length === 1, 'the request carries topic, audience, purpose, mission and links only');
ok(!('stories' in req) && !('journal' in req) && !('doc' in req), 'no journal or document content in the request');

/* findings must point at a page the research actually saw */
const done = {text: 'Notes first.\n{"findings":[' +
  '{"finding":"Students in arts programs showed higher engagement.","stat":"12%","quote":"higher engagement in school","url":"https://www.example.org/study/","title":"Arts and Engagement","publisher":"Example Institute","date":"2023","kind":"study"},' +
  '{"finding":"An invented claim.","url":"https://never-opened.example.com/x","title":"Nope"}],"summary":"Arts participation is linked to engagement.","unavailable":["No local data for Malibu."]}',
  sources: [{url: 'https://example.org/study', title: 'Arts and Engagement', excerpt: 'Participants reported higher engagement in school and…'}]};
const res = parseResearch(done);
ok(res.findings.length === 1 && res.findings[0].verified, 'kept the finding whose page was read, quote verified against the page');
ok(res.unavailable.some(x => /couldn’t be confirmed/.test(x)) && res.unavailable.includes('No local data for Malibu.'), 'reports what was left out and what wasn’t available');
const res2 = parseResearch({text: '{"findings":[{"finding":"x","quote":"not on the page","url":"https://example.org/study","title":"t"}],"summary":""}', sources: done.sources});
ok(res2.findings.length === 1 && !res2.findings[0].verified, 'a quote not on the page is kept as a summary, not marked verified');
ok(parseResearch({text: 'no json at all', sources: []}).findings.length === 0, 'malformed output adds nothing');

/* into the document: sources, prompt block, citations */
const r = {sources: {S1: {id: 'S1', kind: 'website', cls: 'public', label: 'ABG website'}}};
const ids = addResearch(r, res, {X1: {}});
ok(ids[0] === 'X2' && r.sources.X2.cls === 'external' && r.sources.X2.kind === 'web' && /12%/.test(r.sources.X2.excerpt), 'research becomes an external source with its figure allowed (' + ids.join(',') + ')');
ok(/EXTERNAL RESEARCH/.test(researchBlock(r)) && /never present outside research as something ABG measured/.test(researchBlock(r)), 'the prompt separates outside research from ABG results');
let doc = normalizeDoc({category: 'one_pager', format: 'letter', sections: [{id: 'h', type: 'hero', variant: 'band', fields: {title: 'Hi'}}, {id: 't', type: 'text', variant: 'plain', fields: {title: 'Why art', body: 'According to Example Institute, engagement rose 12%.'}, sources: ['X2']}], sources: r.sources});
ok(doc.sources.X2 && doc.sources.X2.publisher === 'Example Institute' && doc.sources.X2.verified === true, 'web source fields survive normalizing');
let ops = citationOps(doc); doc = applyOps(doc, ops, {}).doc;
const notes = doc.sections.find(x => x.type === 'sources');
ok(notes && /Sources cited: 1\. Arts and Engagement — Example Institute \(2023\)/.test(notes.fields.body), 'cited research gets source notes');
ok(citationOps(doc).length === 0, 'source notes are stable once written');
doc = applyOps(doc, [{op: 'remove', section: 't'}], {}).doc; doc = applyOps(doc, citationOps(doc), {}).doc;
ok(!doc.sections.some(x => x.type === 'sources'), 'notes removed when nothing cites research');

console.log(bad ? bad + ' FAILED' : 'all research tests passed'); process.exit(bad ? 1 : 0);
