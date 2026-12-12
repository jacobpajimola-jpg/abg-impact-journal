/* Material Builder: from a staff request to the content of a material.
 *   parseRequest   natural language → brief (kind, audience, purpose, format, pages, reporting period, focus, direction)
 *   gather         every source the material may draw on, with consent and verification checks already applied
 *   select         the statistics, quotes, photos and projects that fit the brief (never mixing conflicting figures)
 *   writeCopy      the words, written by Claude from the selected sources only, then checked
 *   buildContent   the content object the layout system places
 * Nothing in a finished material comes from outside these sources: statistics and quotes are placed exactly as stored. */
import { storyUse, mediaUse, statInfo, VERIFICATION, reviewStatus } from '../materials/content.js';
import { CATEGORIES, catById, AUDIENCES, audById, normAudience, audienceFromText, KIND_CATEGORY, LAYOUTS, templateSettings } from './categories.js';

export const KINDS = [
  {id: 'donor_summary', label: 'Donor impact summary', direction: 'donor', format: 'letter', layout: 'onepager', channel: 'print', audience: 'donors'},
  {id: 'impact_report', label: 'Impact report (annual or quarterly)', direction: 'donor', format: 'letter', layout: 'onepager', channel: 'print', audience: 'donors', pages: 2},
  {id: 'fundraising', label: 'Fundraising material', direction: 'donor', format: 'letter', layout: 'onepager', channel: 'print', audience: 'donors'},
  {id: 'flyer', label: 'Program flyer', direction: 'promo', format: 'letter', layout: 'onepager', channel: 'print', audience: 'community'},
  {id: 'overview', label: 'One-page organizational overview', direction: 'promo', format: 'letter', layout: 'onepager', channel: 'print', audience: 'general'},
  {id: 'social_post', label: 'Social media post', direction: 'story', format: 'square', layout: 'testimonial', channel: 'online', audience: 'general'},
  {id: 'carousel', label: 'Social media carousel', direction: 'story', format: 'square', layout: 'carousel', channel: 'online', audience: 'general', pages: 5},
  {id: 'testimonial', label: 'Testimonial graphic', direction: 'story', format: 'square', layout: 'testimonial', channel: 'online', audience: 'general'},
  {id: 'spotlight', label: 'Youth or artist spotlight', direction: 'story', format: 'letter', layout: 'spotlight', channel: 'print', audience: 'general'},
  {id: 'portfolio', label: 'Project portfolio page', direction: 'editorial', format: 'slide', layout: 'portfolio', channel: 'presentation', audience: 'schools'},
  {id: 'proposal', label: 'Partnership proposal', direction: 'editorial', format: 'letter', layout: 'onepager', channel: 'print', audience: 'corporate'},
  {id: 'presentation', label: 'Presentation deck', direction: 'editorial', format: 'slide', layout: 'deck', channel: 'presentation', audience: 'general', pages: 6},
];
export const AUDIENCE_LABELS = {donors: 'Individual donors and foundations', schools: 'Schools and teachers', corporate: 'Corporate partners', community: 'Community councils and neighbors', artists: 'Artists and volunteers', general: 'General audiences'};
export const DIRECTIONS = ['editorial', 'story', 'promo', 'donor'];
export const kindById = id => { const c = catById(id); if (c) return {id: c.id, label: c.label, direction: 'donor', format: c.format, layout: c.id, channel: c.format === 'slide' ? 'presentation' : 'print', audience: 'general', pages: c.defaultLength}; return KINDS.find(k => k.id === id) || KINDS[0]; };

const MONTH = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const iso = d => d.toISOString().slice(0, 10);
const WORDNUM = {one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12};
/* period from words like "past three months", "this year", "fall 2026", "2025–26 program year" */
export function periodFrom(text, now){
  const t = String(text || '').toLowerCase(); const d = now ? new Date(now) : new Date();
  const m = t.match(/(?:past|last|previous)\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+(month|week|year)s?/);
  if (m) { const n = WORDNUM[m[1]] || +m[1]; const from = new Date(d); if (m[2] === 'month') from.setMonth(from.getMonth() - n); else if (m[2] === 'week') from.setDate(from.getDate() - 7 * n); else from.setFullYear(from.getFullYear() - n); return {from: iso(from), to: iso(d), label: 'the past ' + (m[1].length > 2 ? m[1] : n) + ' ' + m[2] + (n > 1 ? 's' : '')}; }
  if (/(?:past|last)\s+(?:quarter)/.test(t)) { const from = new Date(d); from.setMonth(from.getMonth() - 3); return {from: iso(from), to: iso(d), label: 'the past quarter'}; }
  /* ABG's program year runs July to June (the same rule as Impact Insights) */
  const pyStart = (dd => dd.getMonth() >= 6 ? dd.getFullYear() : dd.getFullYear() - 1)(d);
  if (/\b(this|current|the current)\s+(program|school)\s+year\b/.test(t)) return {from: pyStart + '-07-01', to: (pyStart + 1) + '-06-30', label: pyStart + '–' + String(pyStart + 1).slice(2) + ' program year'};
  if (/\b(last|previous|past)\s+(program|school)\s+year\b/.test(t)) return {from: (pyStart - 1) + '-07-01', to: pyStart + '-06-30', label: (pyStart - 1) + '–' + String(pyStart).slice(2) + ' program year'};
  if (/this year|year to date/.test(t)) return {from: d.getFullYear() + '-01-01', to: iso(d), label: String(d.getFullYear())};
  if (/last year|past year/.test(t)) { const from = new Date(d); from.setFullYear(from.getFullYear() - 1); return {from: iso(from), to: iso(d), label: 'the past year'}; }
  const py = t.match(/(20\d\d)\s*[–-]\s*(\d\d)\s*(?:program|school)?\s*year/); if (py) { const a = +py[1]; return {from: a + '-07-01', to: (a + 1) + '-06-30', label: a + '–' + py[2] + ' program year'}; }
  const season = t.match(/(spring|summer|fall|autumn|winter)\s+(20\d\d)/); if (season) { const y = +season[2]; const s = {spring: ['03-01', '05-31'], summer: ['06-01', '08-31'], fall: ['09-01', '11-30'], autumn: ['09-01', '11-30'], winter: ['12-01', '02-28']}[season[1]]; return {from: y + '-' + s[0], to: (season[1] === 'winter' ? y + 1 : y) + '-' + s[1], label: season[1].charAt(0).toUpperCase() + season[1].slice(1) + ' ' + y}; }
  const mon = t.match(new RegExp('(' + MONTH.join('|') + ')\\s+(20\\d\\d)')); if (mon) { const mi = MONTH.indexOf(mon[1]); const y = +mon[2]; const last = new Date(y, mi + 1, 0).getDate(); return {from: y + '-' + String(mi + 1).padStart(2, '0') + '-01', to: y + '-' + String(mi + 1).padStart(2, '0') + '-' + last, label: mon[1].charAt(0).toUpperCase() + mon[1].slice(1) + ' ' + y}; }
  const yr = t.match(/\b(20\d\d)\b/); if (yr) return {from: yr[1] + '-01-01', to: yr[1] + '-12-31', label: yr[1]};
  return null;
}
/* keyword fallback when the AI isn't available */
export function categoryFromText(t){
  const has = (...w) => w.some(x => t.includes(x));
  if (has('slide', 'deck', 'presentation', 'powerpoint', 'keynote', 'present to')) return 'slide_deck';
  if (has('partnership packet', 'packet', 'proposal', 'sponsorship', 'partner with', 'partnership overview', 'prospectus')) return 'partnership_packet';
  if (has('one-pager', 'one pager', 'single page', 'single-page', 'flyer', 'handout', 'leave-behind', 'overview sheet', 'fact sheet')) return 'one_pager';
  if (has('report', 'summary', 'annual', 'quarterly', 'year in review', 'impact')) return 'impact_report';
  return '';
}
export function heuristicBrief(text){
  const t = String(text || '').toLowerCase();
  const has = (...w) => w.some(x => t.includes(x));
  const category = categoryFromText(t) || 'impact_report';
  const c = catById(category);
  const pm = t.match(/(\d+|one|two|three|four|five|six|seven|eight|ten|twelve)[\s-]+(page|slide)/); const pages = pm ? (WORDNUM[pm[1]] || +pm[1]) : 0;
  const audience = audienceFromText(t);
  const programs = []; [['mural', 'LA Street Art Initiative'], ['street art', 'LA Street Art Initiative'], ['garden', 'Urban Farming'], ['farm', 'Urban Farming'], ['wellness', 'Arts + Wellness'], ['futures rewired', 'Futures Rewired'], ['technology', 'Futures Rewired'], ['penpal', 'PenPal Art Share']].forEach(([w, p]) => { if (t.includes(w) && !programs.includes(p)) programs.push(p); });
  const keywords = (t.match(/\b(murals?|gardens?|youth empowerment|youth|engagement|community engagement|performance|theater|music|wellness|artists?|community|schools?|lausd|technology|outcomes|belonging|leadership)\b/g) || []).filter((v, i, a) => a.indexOf(v) === i);
  return {category, kind: category, audience: audience || '', audienceText: '', purpose: '', format: c.format, pages: pages || 0, period: periodFrom(t), focus: {programs, keywords, projects: []}, direction: '', title: '', instructions: ''};
}
export function parsePrompt(text, today){
  return `A staff member at Arts Bridging the Gap (ABG) asked for a marketing material. Work out what they want.

Request: ${JSON.stringify(String(text || '').slice(0, 1500))}
Today: ${today}

Material types (use the id): ${CATEGORIES.map(c => c.id + ' = ' + c.label + ' (' + c.formatLabel + ')').join('; ')}.
Audiences (use the id when one fits): ${AUDIENCES.map(a => a.id + ' = ' + a.label).join('; ')}. If the audience is more specific (a named school, company or foundation), also describe it in audienceText.
ABG programs: LA Street Art Initiative (murals), Urban Farming (gardens), Arts + Wellness, Futures Rewired (immersive technology), PenPal Art Share.

Reply with JSON only:
{"category": "<material type id>", "audience": "<audience id or empty>", "audienceText": "<the audience in the person's words, or empty>", "purpose": "<what the material should accomplish, one short sentence>",
 "pages": <number of pages or slides if stated, else 0>,
 "period": {"label": "<as the person said it, e.g. the past year>", "from": "YYYY-MM-DD", "to": "YYYY-MM-DD"} or null,
 "focus": {"programs": ["<program names from the list>"], "keywords": ["<topics to emphasize>"], "projects": ["<named projects or murals>"]},
 "tone": "<the tone this audience and purpose call for, a few words>", "title": "<short working title>"}`;
}
/* fills in what wasn't said: length, direction, format and title follow the material type and audience */
export function cleanBrief(b, text, preset){
  const base = heuristicBrief(text);
  const out = Object.assign({}, base);
  if (b && typeof b === 'object') {
    const cat = catById(b.category) ? b.category : KIND_CATEGORY[b.kind];
    if (cat) out.category = cat;
    if (audById(b.audience)) out.audience = b.audience; else if (b.audience) out.audience = normAudience(b.audience);
    if (typeof b.audienceText === 'string') out.audienceText = b.audienceText.slice(0, 160);
    if (typeof b.purpose === 'string') out.purpose = b.purpose.slice(0, 240);
    if (typeof b.tone === 'string') out.tone = b.tone.slice(0, 120);
    if (b.pages && isFinite(+b.pages)) out.pages = Math.round(+b.pages);
    if (b.period && /^\d{4}-\d{2}-\d{2}$/.test(b.period.from || '') && /^\d{4}-\d{2}-\d{2}$/.test(b.period.to || '') && b.period.from <= b.period.to) out.period = {from: b.period.from, to: b.period.to, label: String(b.period.label || '').slice(0, 60) || (b.period.from + ' to ' + b.period.to)};
    if (b.focus) out.focus = {programs: (b.focus.programs || []).map(String).slice(0, 4), keywords: (b.focus.keywords || []).map(String).slice(0, 8), projects: (b.focus.projects || []).map(String).slice(0, 6)};
    if (typeof b.title === 'string') out.title = b.title.slice(0, 120);
  }
  if (preset) Object.keys(preset).forEach(k => { if (preset[k] !== undefined && preset[k] !== '' && preset[k] !== null) out[k] = preset[k]; });
  return finishBrief(out, text);
}
export function finishBrief(out, text, guide){
  const c = catById(out.category) || CATEGORIES[0];
  out.category = c.id; out.kind = c.id; out.format = c.format; out.layout = c.id;
  out.channel = c.format === 'slide' ? 'presentation' : 'print';
  if (!out.audience && out.audienceText) out.audience = audienceFromText(out.audienceText);
  if (!out.audience) out.audience = 'general';
  const a = audById(out.audience) || audById('general');
  const ts = templateSettings(guide, c.id);
  out.pages = Math.max(1, Math.min(c.maxLength, Math.round(+out.pages || ts.defaultLength || c.defaultLength)));
  if (c.id === 'one_pager') out.pages = 1;
  out.direction = out.direction || (c.id === 'slide_deck' ? (ts.style || 'editorial') : c.id === 'one_pager' ? a.direction : c.id === 'partnership_packet' ? 'editorial' : 'donor');
  out.tone = out.tone || a.tone;
  out.focus = out.focus || {programs: [], keywords: [], projects: []};
  if (!out.title) out.title = c.label + (out.audienceText ? ' for ' + out.audienceText : a.id !== 'general' ? ' for ' + a.label.toLowerCase() : '') + (out.period ? ' – ' + out.period.label : '');
  if (text !== undefined) out.request = String(text || '').slice(0, 1500);
  return out;
}

/* ---------- sources ---------- */
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9%+]+/g, ' ').trim();
const inPeriod = (dateIso, p) => !p || !dateIso || (dateIso.slice(0, 10) >= p.from && dateIso.slice(0, 10) <= p.to);
const storyDate = s => (s.eventDate && s.eventDate.iso) || s.createdAt || '';
/* stat keys that measure the same thing: same normalized label/title words */
const statTopic = s => norm(s.title || s.label).replace(/\b(the|of|a|an|our|abg|total|number)\b/g, '').replace(/\s+/g, ' ').trim();
/* staff notes left inside a record ("…: confirm", "(the description says …)", "TBD") are never printed;
   the field is left out and the material gets a check asking staff to confirm it */
const NOTE_RE = /\b(confirm|verify|tbd|to be confirmed|double[- ]check|needs? (review|checking))\b\s*[.?!]*\s*$|\(\s*(the )?(description|record|caption) says\b|\?\?|^\s*listed as\b/i;
export function isStaffNote(v){ return typeof v === 'string' && NOTE_RE.test(v); }
function cleanProject(p){
  const unconfirmed = [];
  ['location', 'size', 'year', 'artist', 'partner', 'materials'].forEach(k => { if (isStaffNote(p[k])) { unconfirmed.push(k); p[k] = ''; } });
  if (unconfirmed.length) p.unconfirmed = unconfirmed;
  return p;
}

/* app: {stories, metrics, mat, h}; lib: {assets, testimonials, projects, assetSrc} */
export function gather(app, lib, brief){
  const {stories, metrics, mat, h} = app;
  const channel = brief.channel || 'print';
  const real = (stories || []).filter(s => !s.demo && !(h.isTest && h.isTest(s)));
  const stats = [];
  (mat.content || []).filter(c => c.kind === 'statistic' && c.status === 'approved').forEach(c => stats.push({id: 'bank:' + c.id, origin: 'bank', title: c.title, value: c.stat_value + (c.stat_unit === '%' ? '%' : ''), label: c.body || c.title, unit: c.stat_unit === '%' ? '' : (c.stat_unit || ''), source: c.stat_source, period: c.stat_period || '', verification: c.verification, program: c.program || '', review: reviewStatus(c), info: statInfo(c)}));
  /* Impact Journal counts for the reporting period, with the journal's own counting rules (unique students; staff separately) */
  const inP = real.filter(s => inPeriod(storyDate(s), brief.period));
  const counts = h.journalCounts(inP);
  const label = brief.period ? brief.period.label : 'as of ' + new Date().toISOString().slice(0, 10);
  if (counts.students) stats.push({id: 'journal:students', origin: 'journal', title: 'Students featured in documented stories', value: String(counts.students), label: 'students whose stories are documented in the Impact Journal', source: 'ABG Impact Journal (unique students; not a program-wide total)', period: label, verification: 'journal_count'});
  if (counts.stories) stats.push({id: 'journal:stories', origin: 'journal', title: 'Stories documented', value: String(counts.stories), label: 'impact stories documented', source: 'ABG Impact Journal', period: label, verification: 'journal_count'});
  /* students with documented outcomes in each Impact Insights outcome area (the journal's own per-student rule,
     counting only outcomes that aren't unconfirmed), so a material can say what the stories show without totals
     being worked out from individual stories */
  if (h.outcomeCounts) h.outcomeCounts(inP).forEach(o => stats.push({id: 'journal:outcome:' + o.id, origin: 'journal', title: 'Students with documented ' + o.label.toLowerCase() + ' outcomes', value: String(o.n), label: 'students with documented ' + o.label.toLowerCase() + ' outcomes (of ' + o.of + ' students documented)', source: 'ABG Impact Journal (unique students; outcomes as recorded by staff, not a program-wide rate)', period: label, verification: 'journal_count', ref: 'insights:' + o.id}));
  /* outside materials count only outcomes that aren't unconfirmed (the same evidence classes Impact Insights shows);
     Impact Insights' own "outcome records" figure, which includes unconfirmed ones, is unchanged */
  const outN = counts.confirmedOutcomes != null ? counts.confirmedOutcomes : counts.outcomes;
  if (outN) stats.push({id: 'journal:outcomes', origin: 'journal', title: 'Outcomes recorded', value: String(outN), label: 'outcomes recorded in documented stories', source: 'ABG Impact Journal', period: label, verification: 'journal_count'});
  if (h.staffCounts) { const sc = h.staffCounts(inP); if (sc.people) stats.push({id: 'journal:staff', origin: 'journal', title: 'Artists and staff documented', value: String(sc.people), label: 'ABG artists and staff with documented stories', source: 'ABG Impact Journal (staff counted separately from students)', period: label, verification: 'journal_count'}); if (sc.formerStudents) stats.push({id: 'journal:alumni-staff', origin: 'journal', title: 'Former students now on staff', value: String(sc.formerStudents), label: 'former ABG students now working with ABG', source: 'ABG Impact Journal staff records', period: label, verification: 'journal_count'}); }
  (metrics || []).forEach(x => stats.push({id: 'metric:' + x.id, origin: 'metric', title: x.label, value: String(x.value) + (x.unit === '%' ? '%' : ''), label: x.label, unit: x.unit === '%' ? '' : (x.unit || ''), source: x.source || 'Program records', period: x.period || '', verification: 'program_records', status: 'pending'}));
  /* conflicting figures: same topic, different values → never chosen automatically */
  const topics = new Map(); stats.forEach(s => { const k = statTopic(s); if (!k) return; if (!topics.has(k)) topics.set(k, []); topics.get(k).push(s); });
  const conflicts = [];
  topics.forEach((list, k) => { const vals = [...new Set(list.map(s => s.value))]; if (vals.length > 1) { conflicts.push({topic: list[0].title, options: list.map(s => ({id: s.id, value: s.value, source: s.source, period: s.period}))}); list.forEach(s => { s.conflict = true; }); } });
  /* quotes: approved quotes from approved, consented stories; and reference testimonials approved for reuse */
  const quotes = [];
  real.forEach(s => { const u = storyUse(h, s, channel); if (!u.allowed) return; const name = h.externalName(s); (s.quotes || []).filter(q => q.approved && q.text).forEach((q, i) => quotes.push({id: 'story:' + s.id + ':' + i, origin: 'story', storyId: s.id, text: q.text, speaker: q.speaker && norm(q.speaker) === norm(s.alias) ? (name || 'An ABG ' + (s.storyType === 'staff' ? 'artist' : 'student')) : (q.speaker || name || 'An ABG student'), descriptor: s.program || '', highlights: [], program: s.program || '', date: storyDate(s)})); });
  (lib.testimonials || []).filter(t => t.status !== 'archived' && t.approved_for_reuse).forEach(t => quotes.push({id: 'testimonial:' + t.id, origin: 'reference', text: t.quote, speaker: t.speaker, descriptor: t.descriptor || '', highlights: t.highlights || [], minor: !!t.minor, portrait: (() => { const a = (lib.assets || []).find(x => x.id === t.photo_asset_id); return a && assetUse(a, channel).allowed ? a : null; })(), docTitle: t.docTitle || ''}));
  /* approved, consented stories with their outcomes as they may be shared (unverified and sensitive ones left out) */
  const storiesOk = real.filter(s => storyUse(h, s, channel).allowed).map(s => {
    const name = h.externalName(s); let summary = String(s.story || s.summary || '').slice(0, 1400);
    if (s.alias && h.scrubName && (!name || name !== s.alias)) summary = h.scrubName(summary, s.alias, name || (s.storyType === 'staff' ? 'the artist' : 'the student'));
    const outcomes = (h.externalEvidence ? h.externalEvidence(s) : []).filter(e => e.status !== 'future').slice(0, 6).map(e => ({statement: name || !s.alias || !h.scrubName ? e.statement : h.scrubName(e.statement, s.alias, 'the student'), status: e.status}));
    /* an event story is about an event, never a person: it carries the event's name and recorded attendance, not a name */
    const ev = s.storyType === 'event';
    return {id: s.id, title: s.title || '', name: ev ? '' : (name || ''), type: ev ? 'event' : s.storyType === 'staff' ? 'staff' : 'student', event: ev ? String(s.eventName || (s.eventInfo || {}).name || '') : undefined, attendance: ev && (s.eventInfo || {}).attendance > 0 ? (s.eventInfo || {}).attendance : undefined, program: s.program || '', summary, outcomes, date: storyDate(s), updatedAt: s.updatedAt || ''};
  });
  /* photos: Content Bank media and brand photography that may be used for this channel */
  const photos = [];
  (mat.content || []).filter(c => c.kind === 'media' && c.status === 'approved').forEach(c => { const u = mediaUse(c, channel); if (u.allowed) photos.push({id: 'media:' + c.id, origin: 'bank', title: c.title, alt: c.media_alt || c.title, src: {bucket: 'materials', path: c.media_path}, tags: [], program: c.program || '', identifiable: !!c.identifiable}); });
  (lib.assets || []).filter(a => /^photos-|^portraits/.test(a.category) && (a.status || 'active') === 'active').forEach(a => { const u = assetUse(a, channel); if (u.allowed) photos.push({id: 'asset:' + a.id, origin: 'brand', assetId: a.id, title: a.title, alt: a.title, src: lib.assetSrc(a), w: a.width, h: a.height, tags: a.tags || [], program: a.program || '', category: a.category, identifiable: !!a.identifiable, portrait: a.category === 'portraits'}); });
  const projects = (lib.projects || []).filter(p => p.status !== 'archived').map(p => cleanProject(Object.assign({}, p, {photoAsset: (lib.assets || []).find(a => a.id === p.photo_asset_id) || null})));
  /* students per program in the period, counted with the journal's rules (for charts) */
  const progs = [...new Set(inP.map(s => s.program).filter(Boolean))];
  const byProgram = progs.map(p => ({program: p, students: h.journalCounts(inP.filter(s => s.program === p)).students})).filter(x => x.students > 0).sort((a, b) => b.students - a.students);
  const partners = [...new Set(projects.map(p => String(p.partner || '').trim()).filter(Boolean))];
  const messaging = (mat.content || []).filter(c => c.kind === 'messaging' && c.status === 'approved' && c.category !== 'disclosure').map(c => ({id: 'msg:' + c.id, category: c.category, title: c.title || '', body: c.body || '', program: c.program || '', audiences: c.audience_ids || []}));
  return {stats, conflicts, quotes, stories: storiesOk, photos, projects, counts, channel, byProgram, byProgramLabel: label, partners, messaging};
}
export function assetUse(a, channel){
  const blocks = [];
  if ((a.status || 'active') !== 'active') blocks.push(a.status === 'needs_replacement' ? 'Marked for replacement' : 'Archived');
  if (!(a.permitted_uses || []).includes(channel)) blocks.push('Not permitted for ' + channel);
  if (a.identifiable && a.consent !== 'documented') blocks.push(a.minors ? 'Shows an identifiable young person without documented guardian consent' : 'Shows an identifiable person without documented consent');
  return {allowed: !blocks.length, blocks};
}

/* ---------- choosing what goes in ---------- */
const VER_RANK = {independently_verified: 5, staff_observed: 4, program_records: 3, journal_count: 3, self_reported: 2};
export function select(brief, src, opts){
  const o = opts || {};
  const words = [].concat(brief.focus.keywords || [], brief.focus.programs || []).map(norm).join(' ').split(' ').filter(w => w.length > 3);
  const rel = (...txt) => { const t = norm(txt.join(' ')); return words.reduce((n, w) => n + (t.includes(w.replace(/s$/, '')) ? 1 : 0), 0); };
  const cat = catById(brief.category) ? brief.category : null; const pg = brief.pages || 1;
  const amounts = cat === 'impact_report' ? {stats: Math.min(8, pg >= 3 ? 6 : 4), quotes: pg >= 3 ? 3 : 2, projects: pg >= 3 ? 2 : pg === 2 ? 1 : 0, stories: pg >= 3 ? 2 : 1, photos: 8}
    : cat === 'partnership_packet' ? {stats: pg >= 3 ? 4 : 3, quotes: 2, projects: pg >= 4 ? 3 : 2, stories: pg >= 4 ? 1 : 0, photos: 8}
    : cat === 'slide_deck' ? {stats: 4, quotes: pg >= 8 ? 2 : 1, projects: pg >= 10 ? 3 : pg >= 6 ? 2 : 1, stories: pg >= 8 ? 1 : 0, photos: 8}
    : cat === 'one_pager' ? {stats: brief.direction === 'story' ? 1 : 3, quotes: brief.direction === 'donor' ? 2 : 1, projects: brief.direction === 'editorial' ? 1 : 0, stories: brief.direction === 'promo' ? 0 : 1, photos: 4} : null;
  const wantMap = {donor_summary: 3, impact_report: 4, fundraising: 3, flyer: 2, overview: 3, social_post: 1, carousel: 2, testimonial: 0, spotlight: 2, portfolio: 0, proposal: 3, presentation: 4}; const want = amounts ? amounts.stats : brief.kind in wantMap ? wantMap[brief.kind] : 3;
  const stats = src.stats.filter(s => !s.conflict && !(o.exclude || []).includes(s.id) && !(s.review && s.review.due))
    .map(s => ({s, score: (VER_RANK[s.verification] || 1) * 2 + rel(s.title, s.label, s.program) * 3 + (s.origin === 'bank' ? 2 : 0) - (s.origin === 'metric' ? 3 : 0)}))
    .sort((a, b) => b.score - a.score).map(x => x.s);
  /* a figure picked by staff despite a conflict is used exactly as recorded, and the choice is noted */
  const chosenStats = (o.statIds ? o.statIds.map(id => src.stats.find(s => s.id === id)).filter(Boolean).map(s => s.conflict ? Object.assign({}, s, {chosen: true, others: src.conflicts.filter(c => c.options.some(x => x.id === s.id)).flatMap(c => c.options.filter(x => x.id !== s.id))}) : s) : stats.slice(0, want));
  const quoteMap = {testimonial: 1, social_post: 1, carousel: 2, spotlight: 1, donor_summary: 2, impact_report: 3, fundraising: 2, flyer: 1, overview: 1, proposal: 1, presentation: 1, portfolio: 0}; const quoteN = amounts ? amounts.quotes : brief.kind in quoteMap ? quoteMap[brief.kind] : 1;
  const quotes = (o.quoteIds ? o.quoteIds.map(id => src.quotes.find(q => q.id === id)).filter(Boolean)
    : src.quotes.map(q => ({q, score: rel(q.text, q.program, q.descriptor) * 3 + (q.origin === 'story' ? 2 : 0) + (brief.audience === 'artists' && /artist/i.test(q.descriptor) ? 3 : 0) + (inPeriod(q.date, brief.period) && q.date ? 1 : 0)})).sort((a, b) => b.score - a.score).map(x => x.q)).slice(0, quoteN);
  const projWords = (brief.focus.projects || []).map(norm);
  const projects = (o.projectIds ? o.projectIds.map(id => src.projects.find(p => p.id === id)).filter(Boolean)
    : src.projects.map(p => ({p, score: (projWords.some(w => norm(p.name).includes(w) || w.includes(norm(p.name))) ? 10 : 0) + rel(p.name, p.description, p.program, p.partner) + (+String(p.year).slice(-4) || 0) / 10000})).sort((a, b) => b.score - a.score).map(x => x.p))
    .slice(0, amounts ? amounts.projects : brief.kind === 'portfolio' ? Math.max(1, brief.pages || 1) : brief.kind === 'presentation' || brief.kind === 'proposal' ? 2 : 0);
  const photoScore = p => rel(p.title, (p.tags || []).join(' '), p.program) * 3 + (p.origin === 'bank' ? 1 : 0) + (p.category === 'photos-murals' && /mural|art/.test(words.join(' ')) ? 2 : 0) - (p.portrait ? 6 : 0);
  const photos = (o.photoIds ? o.photoIds.map(id => src.photos.find(p => p.id === id)).filter(Boolean) : src.photos.filter(p => !p.portrait).map(p => ({p, s: photoScore(p)})).sort((a, b) => b.s - a.s).map(x => x.p)).slice(0, amounts ? amounts.photos : 4);
  const rankedStories = src.stories.map(s => ({s, score: rel(s.title, s.summary, s.program) + (inPeriod(s.date, brief.period) && s.date ? 1 : 0)})).sort((a, b) => b.score - a.score).map(x => x.s);
  const stories = brief.kind === 'testimonial' ? [] : o.storyIds ? o.storyIds.map(id => src.stories.find(s => s.id === id)).filter(Boolean) : o.storyId ? [src.stories.find(s => s.id === o.storyId)].filter(Boolean) : rankedStories.slice(0, amounts ? amounts.stories : 1);
  const story = stories[0] || null;
  return {stats: chosenStats, quotes, projects, photos, story, stories, conflicts: src.conflicts, byProgram: src.byProgram || [], byProgramLabel: src.byProgramLabel || '', partners: src.partners || [], messaging: src.messaging || []};
}

/* ---------- words ---------- */
export const SLOTS = {
  donor: ['headline', 'kicker', 'intro', 'storyTitle', 'storyBody', 'statsTitle', 'sections', 'page2Title', 'cta'],
  promo: ['headline', 'kicker', 'intro', 'sections', 'cta'],
  editorial: ['headline', 'kicker', 'intro', 'sections', 'statsTitle', 'cta', 'introTitle'],
  story: ['headline', 'kicker', 'intro', 'storyBody', 'cta'],
};
export function copyPrompt(brief, sel, guide, direction, messaging){
  const D = guide.directions[direction];
  const sources = {
    statistics: sel.stats.map((s, i) => ({ref: 'T' + (i + 1), statistic: s.value + ' ' + (s.unit ? s.unit + ' ' : '') + s.label, source: s.source, period: s.period || null, verification: (VERIFICATION.find(v => v.id === s.verification) || {}).label || s.verification})),
    quotes: sel.quotes.map((q, i) => ({ref: 'Q' + (i + 1), quote: q.text, by: q.speaker + (q.descriptor ? ', ' + q.descriptor : '')})),
    story: sel.story ? {ref: 'S1', title: sel.story.title, person: sel.story.name || 'not named (use no name)', program: sel.story.program, summary: sel.story.summary} : null,
    projects: sel.projects.map((p, i) => ({ref: 'P' + (i + 1), name: p.name, year: p.year, artist: p.artist, location: p.location, description: p.description})),
    messaging: (messaging || []).map((m, i) => ({ref: 'M' + (i + 1), kind: m.category, text: m.body})),
    mission: guide.voice.mission, taglines: guide.voice.taglines,
  };
  const slots = SLOTS[direction] || SLOTS.donor;
  return `Write the words for an Arts Bridging the Gap (ABG) ${(kindById(brief.kind).label || '').toLowerCase()} for ${brief.audienceText || (audById(brief.audience) || {}).label || AUDIENCE_LABELS[brief.audience] || 'a general audience'}.${brief.tone ? '\nTone: ' + brief.tone + '.' : ''}${brief.instructions ? '\nStaff instructions (a source you may use): ' + JSON.stringify(brief.instructions) : ''}
Purpose: ${brief.purpose || 'share ABG’s impact'}. ${brief.period ? 'Reporting period: ' + brief.period.label + '.' : ''} Focus: ${[].concat(brief.focus.programs || [], brief.focus.keywords || []).join(', ') || 'ABG’s work overall'}.
Creative direction: ${D.name} (${D.traits.slice(0, 3).join('; ')}).

Voice:
- ${guide.voice.principles.join('\n- ')}
- Emphasize: ${guide.voice.themes.join(', ')}.
- Never use: ${guide.voice.avoid.join(', ')}.
- Young people are creators and changemakers, never passive recipients. No pity, no exaggeration, no generic nonprofit language.

Rules (a program checks them):
- Use only the sources below. Never add facts, numbers, names, places, dates, quotations or outcomes that aren't in them.
- No numbers except those that appear in the sources, written the same way. Never add, average or convert numbers.
- Don't quote anyone: approved quotations are placed separately, word for word.
- Refer to the story's person only by the given name, or without a name if none is given.
- Keep within the lengths given. Plain text, no Markdown. ${direction === 'story' ? 'Headlines short and lowercase, in the spirit of "art changes everything".' : direction === 'editorial' ? 'Headlines short and declarative (they are set in large condensed capitals).' : ''}

Write these fields:
${JSON.stringify(Object.fromEntries(slots.map(k => [k, ({headline: 'up to 8 words', kicker: 'up to 5 words naming the piece, e.g. Donor impact summary', intro: '2 to 3 sentences, up to 60 words', storyTitle: 'up to 6 words', storyBody: 'the story in 2 to 4 sentences, up to 75 words, from story S1 only', statsTitle: 'up to 4 words', sections: 'array of up to 3 {title (up to 4 words), body (1 to 2 sentences, up to 35 words), refs}', page2Title: 'up to 6 words', cta: 'one clear call to action for this audience, up to 22 words', introTitle: 'up to 3 words'})[k]])))}
Also give "highlights": for each quote ref, two or three short phrases copied exactly from that quote that carry its meaning (they are shown in a brand color).

Reply with JSON only: {"headline": "...", ..., "sections": [{"title": "...", "body": "...", "refs": ["M1"]}], "highlights": {"Q1": ["..."]}, "refs": {"<field>": ["T1", "S1", ...]}}

Sources: ${JSON.stringify(sources)}`;
}
/* used when Claude isn't available: assembled only from approved text */
export function fallbackCopy(brief, sel, guide, messaging){
  const msg = c => ((messaging || []).find(m => m.category === c) || {}).body || '';
  const programs = (messaging || []).filter(m => m.category === 'program').slice(0, 3);
  return {headline: kindById(brief.kind).label, kicker: kindById(brief.kind).label, intro: msg('overview') || msg('mission') || guide.voice.mission, storyTitle: sel.story ? sel.story.title : '', storyBody: '', statsTitle: 'Our impact',
    sections: programs.map(p => ({title: p.title, body: p.body, refs: []})), cta: msg('cta') || (guide.voice.taglines || [])[0], page2Title: 'Where the work happens', introTitle: 'Our mission', highlights: {}, refs: {}, fallback: true};
}
/* numbers in written text must appear in the sources */
const NUM_RE = /\d[\d,]*(?:\.\d+)?%?\+?/g;
const numKey = s => s.replace(/[,+]/g, '').replace(/%$/, '').replace(/\.0+$/, '');
export function allowedNumbers(sel, brief, extra){
  const set = new Set();
  const add = t => (String(t || '').match(NUM_RE) || []).forEach(x => set.add(numKey(x)));
  sel.stats.forEach(s => { add(s.value); add(s.label); add(s.period); });
  sel.quotes.forEach(q => { add(q.text); add(q.descriptor); });
  if (sel.story) { add(sel.story.title); add(sel.story.summary); }
  (sel.stories || []).forEach(st => { add(st.title); add(st.summary); });
  (sel.byProgram || []).forEach(x => { add(String(x.students)); add(x.program); });
  if (sel.byProgramLabel) add(sel.byProgramLabel);
  (sel.partners || []).forEach(add);
  (sel.messaging || []).forEach(m => { add(m.title); add(m.body); });
  if (brief.instructions) add(brief.instructions);
  sel.projects.forEach(p => { add(p.name); add(p.year); add(p.size); add(p.description); add(p.location); });
  if (brief.period) add(brief.period.label);
  (extra || []).forEach(add); add(String(new Date().getFullYear()));
  return set;
}
export function badNumbers(text, allowed){ return [...new Set((String(text || '').match(NUM_RE) || []).map(numKey).filter(x => !allowed.has(x)))]; }
export function cleanCopy(raw, sel, slots){
  const c = raw && typeof raw === 'object' ? raw : {};
  const s = v => (typeof v === 'string' ? v.replace(/[*_#`]/g, '').trim() : '');
  const out = {}; slots.forEach(k => { if (k !== 'sections') out[k] = s(c[k]); });
  out.sections = Array.isArray(c.sections) ? c.sections.slice(0, 3).map(x => ({title: s(x && x.title), body: s(x && x.body), refs: Array.isArray(x && x.refs) ? x.refs.map(String) : []})).filter(x => x.title || x.body) : [];
  /* highlight phrases must be exact substrings of their quote */
  out.highlights = {};
  sel.quotes.forEach((q, i) => { const ref = 'Q' + (i + 1); const list = ((c.highlights || {})[ref] || []).map(String).filter(p => p.length > 2 && q.text.toLowerCase().includes(p.toLowerCase())).slice(0, 3); out.highlights[ref] = list.length ? list : (q.highlights || []); });
  out.refs = c.refs && typeof c.refs === 'object' ? c.refs : {};
  return out;
}

/* ---------- content for the layout system ---------- */
export function buildContent(brief, sel, copy, guide, photoSrc){
  const k = kindById(brief.kind);
  const stats = sel.stats.map((s, i) => ({ref: 'T' + (i + 1), id: s.id, value: s.value, label: (s.unit ? s.unit + ' ' : '') + s.label, source: s.source, period: s.period, verification: s.verification}));
  const quotes = sel.quotes.map((q, i) => ({ref: 'Q' + (i + 1), id: q.id, text: q.text, speaker: q.speaker, descriptor: q.descriptor, highlights: (copy.highlights || {})['Q' + (i + 1)] || q.highlights || [], portrait: q.portrait ? {src: photoSrc(q.portrait), ref: 'Q' + (i + 1) + '-portrait', assetId: q.portrait.id, alt: q.portrait.title} : null}));
  const photos = sel.photos.map((p, i) => ({ref: 'I' + (i + 1), id: p.id, assetId: p.assetId, src: p.src, alt: p.alt, w: p.w, h: p.h}));
  const showBudget = ['proposal', 'portfolio'].includes(brief.kind) && ['schools', 'corporate'].includes(brief.audience);
  const projects = sel.projects.map((p, i) => ({ref: 'P' + (i + 1), id: p.id, name: p.name, year: p.year, artist: p.artist, size: p.size, materials: p.materials, location: p.location, description: p.description, budget: p.budget, showBudget, photo: p.photoAsset ? {src: photoSrc(p.photoAsset), ref: 'P' + (i + 1) + '-photo', assetId: p.photoAsset.id, alt: p.photoAsset.title} : null}));
  const notes = [];
  stats.forEach(s => notes.push((stats.filter(x => x.value === s.value).length > 1 ? s.value + ' ' + s.label : s.value) + ': ' + s.source + (s.period ? ' (' + s.period + ')' : '') + (s.verification === 'self_reported' ? ', self-reported' : '')));
  return {
    kind: brief.kind, layout: k.layout, audience: brief.audience, period: brief.period ? brief.period.label : '', year: String(new Date().getFullYear()),
    headline: copy.headline || k.label, kicker: copy.kicker || k.label, intro: copy.intro, introTitle: copy.introTitle, statsTitle: copy.statsTitle, page2Title: copy.page2Title,
    story: sel.story && copy.storyBody ? {title: copy.storyTitle || sel.story.title, body: copy.storyBody, ref: 'S1'} : null,
    sections: (copy.sections || []).map(s => ({title: s.title, body: s.body, ref: (s.refs || [])[0]})),
    stats, quotes, photos, projects, project: projects[0] || null,
    cta: {text: copy.cta, url: /donor|foundation/.test(brief.audience || '') || /fundrais|donor/.test(brief.kind) ? guide.contact.donateUrl : guide.contact.website},
    sourcesNote: notes.length ? 'Sources: ' + notes.join('; ') + '.' : '',
  };
}

/* content for the Impact Report, Partnership Packet and Slide Deck layouts */
export function buildCategoryContent(brief, sel, copy, guide, photoSrc, plan){
  const c = catById(brief.category); const aud = audById(brief.audience);
  const st = copy.sectionTitles || {};
  const first = (copy.stories || [])[0];
  const base = buildContent(brief, sel, {headline: copy.headline, kicker: copy.kicker, intro: copy.intro || copy.statement || copy.summary, cta: copy.cta, highlights: copy.highlights, introTitle: st.mission, statsTitle: st.stats || st.highlights || st.impact, storyTitle: first && first.title, storyBody: first && first.body, sections: []}, guide, photoSrc);
  base.layout = c.id; base.kind = c.id; base.category = c.id;
  base.kicker = copy.kicker || c.label;
  base.plan = plan; base.copy = copy;
  base.storiesFull = (copy.stories || []).map(s => { const src = (sel.stories || [])[+String(s.ref).slice(1) - 1]; return src ? {ref: s.ref, title: s.title || src.title, body: s.body} : null; }).filter(Boolean);
  base.byProgram = sel.byProgram || []; base.byProgramLabel = sel.byProgramLabel || '';
  base.partners = sel.partners || [];
  base.forLine = brief.audienceText ? 'Prepared for ' + brief.audienceText : aud && aud.id !== 'general' ? 'Prepared for ' + aud.label.toLowerCase() : '';
  return base;
}
