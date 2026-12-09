/* The live impact metric checklist (Capture a Story).
 *
 * The checklist is built from the same measurement framework the Impact Journal, the analysis and Impact Insights
 * use (src/core/shared.js): outcome domains (DOMAINS, grouped by DOMAIN_GROUPS), the student metrics card
 * (METRIC_FIELDS), the staff impact card (STAFF_FIELDS) and the evidence fields every outcome record carries
 * (before and after, who observed it, quotes, supporting materials). Nothing here defines a new metric: every item
 * points at an existing domain, card field or record field, and the final checklist is derived from the saved
 * analysis with the same mapping, so live detection, review, the saved record and reporting can't drift apart.
 *
 * States: captured | partial | confirm (needs confirmation) | na (not applicable) | absent (not mentioned).
 * A detected item is information found in the transcript, never an approved or reportable outcome. */
import { DOMAINS, DOMAIN_GROUPS, METRIC_FIELDS, STAFF_FIELDS } from '../core/shared.js';

export const STATES = {
  captured: {label: 'Captured', short: 'Captured'},
  partial: {label: 'Partially captured', short: 'Partial'},
  confirm: {label: 'Needs confirmation', short: 'Confirm'},
  na: {label: 'Not applicable', short: 'N/A'},
  absent: {label: 'Not mentioned', short: 'Not yet'},
};
export const CONTEXTS = [
  {id: 'student', label: 'Student'},
  {id: 'staff', label: 'Staff or teaching artist'},
  {id: 'program', label: 'Program, mural or event'},
];
/* program reach: the vocabulary of ABG's program metrics (Impact Insights > program metrics) */
export const REACH = ['Students served', 'Schools reached', 'Workshops completed', 'Murals or projects completed', 'Volunteer hours', 'Volunteers', 'Families attending events', 'Program sessions held'];

const dom = id => DOMAINS.find(d => d.id === id);
const field = (list, id) => list.find(f => f.id === id);
const D = (id, def) => { const d = dom(id); return d ? {id: 'dom:' + id, label: d.label, def: def || '', kind: 'domain', ref: id, sensitive: !!d.sensitive} : null; };
const CARD = (id, def) => { const f = field(METRIC_FIELDS, id); return f ? {id: 'card:' + id, label: f.label, def: def || '', kind: 'card', ref: id, quantitative: f.type === 'number'} : null; };
const SCARD = (id, def) => { const f = field(STAFF_FIELDS, id); return f ? {id: 'scard:' + id, label: f.label, def: def || '', kind: 'staffcard', ref: id, quantitative: f.type === 'number'} : null; };
const P = (id, label, def) => ({id: 'p:' + id, label, def, kind: 'participant', ref: id});
const EV = (id, label, def) => ({id: 'ev:' + id, label, def, kind: 'evidence', ref: id});
const R = (label, i) => ({id: 'reach:' + i, label, def: 'An approximate count is fine; leave it out if nobody counted.', kind: 'reach', ref: label, quantitative: true});
const grp = (id, label, items) => ({id, label, items: items.filter(Boolean)});
const groupLabel = id => (DOMAIN_GROUPS.find(g => g.id === id) || {}).label || id;

const EVIDENCE = () => grp('evidence', 'Evidence of change', [
  EV('change', 'What changed (before and after)', 'Where they started and where they are now, in words or numbers.'),
  EV('observer', 'Who observed it', 'Something you saw yourself, or what the participant, a teacher or a parent told you.'),
  EV('quote', 'Words worth quoting', 'Something the participant or someone else actually said.'),
  EV('materials', 'Supporting materials', 'Photos, artwork, records or feedback that exist and support the story.'),
]);

/* the checklist for a context: student | staff | program | update (with the participant's type) | null (unclear) */
export function checklistFor(context, opts){
  const o = opts || {};
  const kind = context === 'update' ? (o.kind === 'staff' ? 'staff' : 'student') : context;
  const groups = [];
  if (context === 'update') groups.push(grp('update', 'This update', [{id: 'u:new', label: 'New developments since the last story', def: 'What has happened since: new roles, milestones, changes or setbacks, even small ones.', kind: 'update', ref: 'new'}]));
  if (kind === 'student') {
    groups.push(grp('participant', 'Participant', [P('name', 'Participant (first name)', 'First name or nickname only, never a last name.'), P('school', 'School', 'Where they go or went to school.'), P('program', 'ABG program', 'The program, mural or project they were part of.'), P('when', 'Time period', 'When the experience happened. Approximate is fine.'), P('age', 'Grade or age', 'Grade or age when involved.'), P('gender', 'Gender', 'Only if it was mentioned. Never assumed.')]));
    groups.push(grp('program', groupLabel('program'), [D('participation'), D('mentorship'), D('leadership_abg'), D('access'), D('artistic'), CARD('yearsWithAbg'), CARD('sessionsAttended'), CARD('artworksCompleted')]));
    groups.push(grp('academic', groupLabel('academic'), [D('attendance'), D('academics'), D('engagement'), D('graduation')]));
    groups.push(grp('personal', groupLabel('personal'), [D('confidence'), D('wellbeing'), D('social'), D('community_involvement'), D('activities'), D('aspirations'), D('behavior'), D('risk', 'Only what was shared. Kept out of outside materials unless consent is documented.')]));
    groups.push(grp('longterm', groupLabel('longterm'), [D('higher_ed'), D('career'), D('returned'), D('arts_continued'), D('pathways')]));
    groups.push(EVIDENCE());
  } else if (kind === 'staff') {
    groups.push(grp('participant', 'Staff member', [P('name', 'Staff member (first name)', 'First name only.'), SCARD('role'), SCARD('staffStatus'), SCARD('startYear'), P('former', 'Former ABG student', 'Whether they took part in ABG programs before working there.'), P('program', 'ABG program', 'The program they work or worked in.')]));
    groups.push(grp('employment', 'Employment', [D('employment'), D('first_job'), SCARD('opportunityType', 'Paid job, paid stipend or internship, or volunteer. Never assumed.'), SCARD('employmentType'), SCARD('yearsWithAbg'), SCARD('positionsHeld')]));
    groups.push(grp('development', 'Professional development', [D('role_growth'), D('pro_skills'), D('training'), D('staff_leadership'), D('further_ed')]));
    groups.push(grp('community', 'Community contribution', [D('mentoring_students'), D('community_contribution')]));
    groups.push(grp('career', 'Long-term outcomes', [D('next_employment'), D('stability')]));
    groups.push(EVIDENCE());
  } else if (kind === 'program') {
    groups.push(grp('participant', 'Program context', [P('program', 'Program, mural or project', 'What ABG did.'), P('school', 'School or community', 'Where it happened and who it was with.'), P('when', 'Time period', 'When it happened. Approximate is fine.'), P('participants', 'Who took part', 'The students, families or partners involved.')]));
    groups.push(grp('reach', 'Program reach (optional numbers)', REACH.map(R)));
    groups.push(grp('outcomes', 'Collective outcomes', [D('access'), D('artistic'), D('participation'), D('community_involvement'), D('social'), D('confidence')]));
    groups.push(EVIDENCE());
  } else {
    groups.push(grp('participant', 'The basics', [P('who', 'Who or what the story is about', 'A student, a staff member or teaching artist, or a program, mural or event.'), P('program', 'Program or school', 'The ABG program, project or school involved.'), P('when', 'Time period', 'When it happened. Approximate is fine.')]));
    groups.push(grp('outcomes', 'What changed', [{id: 'any:outcome', label: 'Outcomes or changes observed', def: 'Anything that developed or changed: confidence, skills, school, relationships, employment, community.', kind: 'any', ref: 'outcome'}]));
    groups.push(EVIDENCE());
  }
  return {context: context || null, kind: kind || null, groups, items: groups.flatMap(g => g.items)};
}

/* ---------- text helpers ---------- */
export function norm(s){ return String(s || '').toLowerCase().replace(/[‘’“”]/g, "'").replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim(); }
export function foundIn(excerpt, text){ const e = norm(excerpt); if (!e || e.length < 3) return false; return norm(text).includes(e); }
/* the recording time of a passage: the segment that contains it (segments: [{start, text}]) */
export function timeOf(excerpt, segments){
  const seg = (segments || []).find(s => s.text && foundIn(excerpt, s.text));
  return seg && typeof seg.start === 'number' ? seg.start : null;
}
export function clock(sec){ if (sec == null) return ''; const s = Math.max(0, Math.round(sec)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

/* ---------- live detection ---------- */
export function checklistPrompt({transcript, context, defs, kind, existing, today}){
  const items = defs.items.map(i => i.id + ': ' + i.label + (i.def ? ' (' + i.def + ')' : '')).join('\n');
  return [
    'You are helping an Arts Bridging the Gap (ABG) staff member while they tell a story out loud. ABG is a Los Angeles nonprofit offering arts education and community art to youth. Below is the transcript so far (speech-to-text, so expect missing punctuation and small slips) and a checklist from ABG\'s impact measurement framework. Report which checklist items the transcript actually addresses. You are detecting information, not judging or approving outcomes.',
    'CONTEXT: ' + (context ? 'currently treated as a ' + context + ' story' + (context === 'update' ? ' (an update about a ' + (kind || 'student') + ' already documented)' : '') + '.' : 'not known yet.') + ' Decide what the story is mainly about: "student" (one student\'s experience), "staff" (an ABG staff member or teaching artist, including former students who now work there), "program" (a program, mural, event or group, not one person) or "unclear" if you can\'t tell yet.' + (context === 'update' ? ' Keep "update".' : ''),
    existing ? 'ALREADY ON FILE FOR THIS PARTICIPANT (do not mark these as new): ' + existing : '',
    `RULES
- State for each item the transcript addresses:
  "captured": clearly stated with enough detail for review.
  "partial": mentioned, but vague or missing context (e.g. "more confident" with no example of what changed).
  "confirm": you are interpreting or inferring rather than reading it plainly; a person must confirm it.
  "na": clearly not applicable to this story (e.g. high school graduation for an adult teaching artist). Use rarely.
- Omit items the transcript doesn't address. Never guess demographic details (gender, age, background); only what was said.
- "excerpt": the shortest passage (at most 30 words) copied word for word from the transcript that supports the item. Never paraphrase or invent. If no passage supports it, leave the item out.
- A qualitative observation is enough for an outcome; numbers are never required.
- "suggestions": at most 2 short, optional, friendly suggestions about meaningful missing information that would strengthen this particular story, e.g. "You mentioned increased participation. If you know it, an example or an approximate number would help." Never suggest something the transcript already covers, never pressure for numbers, never more than 2.`,
    'CHECKLIST (id: label (definition))\n' + items,
    'TRANSCRIPT\n' + String(transcript || '').slice(-24000),
    'Reply with only JSON: {"context": "student | staff | program | update | unclear", "items": [{"id": "checklist id", "state": "captured | partial | confirm | na", "excerpt": "word for word"}], "suggestions": [{"item": "checklist id", "text": "suggestion"}]}',
  ].filter(Boolean).join('\n\n');
}
const STATE_IDS = ['captured', 'partial', 'confirm', 'na'];
/* checks the model's reply against the transcript: unknown ids are dropped, an excerpt must appear word for word
   (otherwise the item needs confirmation and shows no quote); items still supported by an earlier, still-present
   excerpt are kept when a later reply misses them, so the list doesn't flicker as the transcript grows */
export function normalizeChecklist(raw, {transcript, segments, defs, prev}){
  const r = raw && typeof raw === 'object' ? raw : {};
  const ids = new Set(defs.items.map(i => i.id));
  const out = {};
  (Array.isArray(r.items) ? r.items : []).forEach(x => {
    if (!x || !ids.has(x.id)) return;
    let state = STATE_IDS.includes(x.state) ? x.state : 'partial';
    let excerpt = String(x.excerpt || '').trim().replace(/^["“]|["”]$/g, '');
    if (state !== 'na') {
      if (!excerpt || !foundIn(excerpt, transcript)) { excerpt = ''; if (state === 'captured' || state === 'partial') state = 'confirm'; }
    } else excerpt = '';
    out[x.id] = {state, excerpt, at: excerpt ? timeOf(excerpt, segments) : null};
  });
  Object.entries(prev || {}).forEach(([id, p]) => {
    if (out[id] || !ids.has(id) || !p || p.source === 'record') return;
    if (p.excerpt && foundIn(p.excerpt, transcript)) out[id] = p;
  });
  const ctx = ['student', 'staff', 'program', 'update'].includes(r.context) ? r.context : null;
  const suggestions = (Array.isArray(r.suggestions) ? r.suggestions : []).filter(s => s && String(s.text || '').trim())
    .filter(s => !s.item || !out[s.item] || out[s.item].state !== 'captured').slice(0, 2).map(s => ({item: ids.has(s.item) ? s.item : '', text: String(s.text).trim().slice(0, 240)}));
  return {states: out, context: ctx, suggestions};
}

/* ---------- the final checklist, from the full analysis ----------
   The same items, read off the normalized analysis (src/journal.js normalizeAnalysis): an outcome domain is
   captured when an outcome record in that domain is backed by a passage, needs confirmation when it is inferred or
   unverified, partial when it has no supporting passage; card fields are captured when filled (partial when
   estimated); participant fields come from the extracted details. */
/* which program-reach item (REACH, by index) a numeric outcome reports, or -1 */
const REACH_KEYS = [/\b(students?|youth|participants?|kids|children)\b.*\b(served|reached|participat|enrolled|took part|attend)|\b(served|reached|enrolled)\b.*\b(students?|youth|participants?|kids)/, /\bschools?\b/, /\bworkshops?\b/, /\b(murals?|projects?)\b/, /\bvolunteer(ed)? hours?\b|\bhours? (of )?volunteer/, /\bvolunteers?\b/, /\bfamil(y|ies)\b|\bparents?\b/, /\bsessions?\b|\bclasses\b/];
export function reachOf(text){ const t = String(text || '').toLowerCase(); if (/\bvolunteer(ed)? hours?\b|\bhours? (of )?volunteer/.test(t)) return 4; for (let i = 0; i < REACH_KEYS.length; i++) if (REACH_KEYS[i].test(t)) return i; return -1; }
export function finalChecklist(a, defs, {transcript, segments, details}){
  const out = {};
  const det = details || {};
  const put = (id, state, excerpt) => { if (!defs.items.some(i => i.id === id)) return; const cur = out[id]; const rank = {captured: 4, partial: 3, confirm: 2, na: 1}; if (cur && rank[cur.state] >= rank[state]) return; out[id] = {state, excerpt: excerpt && foundIn(excerpt, transcript) ? excerpt : '', at: excerpt ? timeOf(excerpt, segments) : null}; };
  (a.evidence || []).filter(e => e.status !== 'future').forEach(e => {
    const ex = e.source && e.source.found ? e.source.excerpt : '';
    const st = e.inferred || e.status === 'unverified' ? 'confirm' : ex ? 'captured' : 'partial';
    if (e.domain) put('dom:' + e.domain, st, ex);
    put('any:outcome', st, ex);
    if (e.before && e.after) put('ev:change', st, ex);
    if (e.observer) put('ev:observer', 'captured', ex);
    if (e.kind === 'numeric' && e.value != null) { const r = reachOf(e.unit + ' ' + e.metric + ' ' + e.statement); if (r >= 0) put('reach:' + r, ex ? 'captured' : 'partial', ex); }
  });
  const card = (prefix, m) => Object.entries(m || {}).forEach(([k, v]) => { if (v && String(v.value || '').trim()) put(prefix + k, v.status === 'estimate' ? 'partial' : 'captured', v.excerpt || ''); });
  card('card:', a.metrics); card('scard:', a.staffCard);
  /* card answers that document an outcome domain (the same pairs Impact Insights reads) */
  const mv = id => ((a.metrics || {})[id] || {}).value || '';
  if (mv('graduated') === 'Yes') put('dom:graduation', 'captured');
  if (mv('grades')) put('dom:academics', 'captured');
  if (mv('schoolAttendance')) put('dom:attendance', 'captured');
  if (mv('returnedToAbg') === 'Yes') put('dom:returned', 'captured');
  if (mv('continuedArt') === 'Yes') put('dom:arts_continued', 'captured');
  if (mv('stillParticipating')) put('dom:participation', 'captured');
  if (mv('nextStep')) put('dom:higher_ed', 'partial');
  if ((a.quotes || []).some(q => q.found)) { const q = a.quotes.find(x => x.found); put('ev:quote', 'captured', q.text); }
  if ((a.materials || []).length || det.materials) put('ev:materials', 'captured');
  if (a.alias || det.name) { put('p:name', 'captured'); put('p:who', 'captured'); }
  if (a.community || det.school) put('p:school', 'captured');
  if (a.program || det.program) put('p:program', 'captured');
  if ((a.eventDate && (a.eventDate.text || a.eventDate.iso)) || det.when) put('p:when', 'captured');
  if ((a.overview && a.overview.ageOrGrade) || det.age) put('p:age', 'captured');
  if (det.gender) put('p:gender', 'captured');
  if (det.former) put('p:former', 'captured');
  if (det.participants) put('p:participants', 'partial');
  if (a.entrySummary && defs.items.some(i => i.id === 'u:new')) put('u:new', (a.evidence || []).length || (a.milestones || []).length ? 'captured' : 'partial');
  return out;
}
/* what the full analysis changed compared with the live checklist (shown transparently in review) */
export function diffChecklists(live, fin, defs){
  const label = id => (defs.items.find(i => i.id === id) || {}).label || id;
  const S = s => (s && s.state) || 'absent';
  const out = [];
  defs.items.forEach(i => {
    const a = S(live[i.id]), b = S(fin[i.id]);
    if (a === b || (a === 'absent' && b === 'na') || (a === 'na' && b === 'absent')) return;
    out.push({id: i.id, label: label(i.id), from: a, to: b});
  });
  return out;
}
/* how many items are in each reported state */
export function counts(states, defs){
  const c = {captured: 0, partial: 0, confirm: 0};
  defs.items.forEach(i => { const s = (states[i.id] || {}).state; if (c[s] != null) c[s]++; });
  return c;
}
