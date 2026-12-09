/* The live impact checklist (src/journal/checklist.js): run with `node tests/checklist.test.mjs`.
   Test data only. */
import * as CL from '../src/journal/checklist.js';
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m); };

const st = CL.checklistFor('student');
const sf = CL.checklistFor('staff');
const pr = CL.checklistFor('program');
const up = CL.checklistFor('update', {kind: 'staff'});
const gen = CL.checklistFor(null);
ok(st.items.some(i => i.id === 'dom:confidence') && st.items.some(i => i.id === 'card:sessionsAttended'), 'student checklist: outcome domains and card fields from the shared framework');
ok(!st.items.some(i => i.id.startsWith('scard:')) && sf.items.some(i => i.id === 'scard:role'), 'staff checklist uses the staff card, not the student card');
ok(pr.groups.some(g => g.id === 'reach') && pr.items.filter(i => i.id.startsWith('reach:')).length === CL.REACH.length, 'program checklist: program reach');
ok(up.items[0].id === 'u:new' && up.items.some(i => i.id === 'scard:role'), 'update checklist: new developments first, then the participant type');
ok(gen.items.some(i => i.id === 'p:who') && gen.items.length < st.items.length, 'general checklist when the context is unclear');
ok(new Set(st.items.map(i => i.id)).size === st.items.length, 'no duplicate items');

const T = 'This is a test story about Maya. These days she runs the critique circle.';
const segs = [{start: 0, text: 'This is a test story about Maya.'}, {start: 30, text: 'These days she runs the critique circle.'}];
const res = CL.normalizeChecklist({context: 'student', items: [
  {id: 'p:name', state: 'captured', excerpt: '“a test story about Maya”'},
  {id: 'dom:confidence', state: 'captured', excerpt: 'she runs the critique circle'},
  {id: 'dom:academics', state: 'captured', excerpt: 'her report card shows all As'},
  {id: 'dom:wellbeing', state: 'partial', excerpt: ''},
  {id: 'dom:risk', state: 'na', excerpt: 'anything'},
  {id: 'made:up', state: 'captured', excerpt: 'Maya'},
  {id: 'dom:social', state: 'weird', excerpt: 'Maya'},
], suggestions: [{item: 'p:name', text: 'Say her name'}, {item: 'p:when', text: 'Mention when it happened.'}, {text: ''}]}, {transcript: T, segments: segs, defs: st, prev: {}});
ok(res.states['p:name'].state === 'captured' && res.states['p:name'].at === 0, 'captured with a verified excerpt, timestamp 0:00 (quotes stripped)');
ok(res.states['dom:confidence'].at === 30, 'excerpt in the second segment gets its start time');
ok(res.states['dom:academics'].state === 'confirm' && res.states['dom:academics'].excerpt === '', 'excerpt not in the transcript: dropped, and the item needs confirmation');
ok(res.states['dom:wellbeing'].state === 'confirm', 'partial without an excerpt needs confirmation');
ok(res.states['dom:risk'].state === 'na' && !res.states['dom:risk'].excerpt, 'not applicable carries no excerpt');
ok(!res.states['made:up'], 'unknown ids ignored');
ok(res.states['dom:social'].state === 'partial', 'unknown state treated as partial');
ok(res.suggestions.length === 1 && res.suggestions[0].item === 'p:when', 'suggestions: none for captured items, no empty ones');
ok(res.context === 'student', 'context passed through');

/* a newer transcript (Kyle corrected a passage): earlier states survive only while their excerpt is still there */
const T2 = 'This is a test story about Maya. These days she paints with the younger kids.';
const res2 = CL.normalizeChecklist({context: 'student', items: []}, {transcript: T2, segments: segs, defs: st, prev: res.states});
ok(res2.states['p:name'] && !res2.states['dom:confidence'], 'an earlier result whose excerpt was edited away is not kept');
const res3 = CL.normalizeChecklist({items: []}, {transcript: T, segments: segs, defs: st, prev: {'p:school': {state: 'captured', source: 'record'}}});
ok(!res3.states['p:school'], 'on-file items are never stored as transcript results');
ok(CL.normalizeChecklist(null, {transcript: T, segments: [], defs: st}).states && CL.normalizeChecklist('nonsense', {transcript: T, segments: [], defs: st}).context === null, 'garbage replies are harmless');

/* final checklist from an analysis, and the transparent diff */
const a = {alias: 'Maya', program: 'Community Mural Program', community: '', eventDate: {text: '', iso: ''}, overview: {}, quotes: [], materials: [], metrics: {grades: {value: 'Improved', status: 'reported'}},
  evidence: [
    {domain: 'confidence', status: 'reported', source: {found: true, excerpt: 'she runs the critique circle'}, before: 'silent', after: 'leads', observer: 'abg_staff'},
    {domain: 'wellbeing', status: 'unverified', inferred: true, source: {found: true, excerpt: 'Maya'}},
    {domain: 'aspirations', status: 'future', source: {found: true, excerpt: 'Maya'}},
  ]};
const fin = CL.finalChecklist(a, st, {transcript: T, segments: segs, details: {}});
ok(fin['dom:confidence'].state === 'captured' && fin['dom:confidence'].at === 30, 'final: backed outcome captured with timestamp');
ok(fin['dom:wellbeing'].state === 'confirm', 'final: inferred outcome needs confirmation');
ok(!fin['dom:aspirations'], 'final: planned outcomes are not captured outcomes');
ok(fin['dom:academics'].state === 'captured' && fin['ev:change'] && fin['ev:observer'], 'final: card answers and evidence detail map to items');
const diff = CL.diffChecklists(res.states, fin, st);
ok(diff.some(d => d.id === 'dom:academics' && d.from === 'confirm' && d.to === 'captured'), 'diff lists what the full analysis changed');
ok(!diff.some(d => d.id === 'p:name'), 'unchanged items are not listed');

/* program reach */
const prA = {evidence: [{domain: 'access', kind: 'numeric', value: 120, unit: 'students', metric: 'Students served', statement: 'About 120 students took part.', status: 'estimate', source: {found: true, excerpt: 'about 120 students'}}, {domain: 'artistic', kind: 'numeric', value: 3, unit: 'murals', metric: 'Murals', statement: 'Three murals.', status: 'reported', source: {found: false}}]};
const prF = CL.finalChecklist(prA, pr, {transcript: 'We had about 120 students this year.', segments: [], details: {}});
ok(prF['reach:0'] && prF['reach:0'].state === 'captured' && prF['reach:3'] && prF['reach:3'].state === 'partial', 'program reach mapped by keyword (students served; murals without a passage = partial)');
for (const [t, want] of [['120 students served', 0], ['four schools', 1], ['12 workshops', 2], ['3 murals', 3], ['200 volunteer hours', 4], ['40 volunteers', 5], ['80 families', 6], ['24 sessions', 7], ['grades improved', -1]]) ok(CL.reachOf(t) === want, 'reachOf("' + t + '") = ' + want);
ok(CL.clock(95) === '1:35' && CL.clock(null) === '', 'clock format');
console.log(bad ? bad + ' failed' : 'all passed');
if (bad) process.exit(1);
