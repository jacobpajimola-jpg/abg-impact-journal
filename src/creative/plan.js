/* Which layouts a material uses. The type gives the available layouts; the audience, the request and the content
 * actually on hand decide which of them appear and in what order, and the requested length decides how many fit.
 * A layout with nothing verified to say is left out. A core layout with no approved source (a packet's partnership
 * opportunities) becomes a clearly marked draft placeholder, which blocks approval until staff fill it in. */
import { catById, audById, LAYOUTS, templateSettings } from './categories.js';
import { VERIFICATION } from '../materials/content.js';
const VERIFICATION_LABEL = id => (VERIFICATION.find(v => v.id === id) || {}).label || id;

const ORDER = {
  impact_report: ['cover', 'executive_summary', 'mission', 'highlights', 'outcomes', 'data_viz', 'stats_summary', 'stories', 'projects', 'partnerships', 'future', 'closing'],
  partnership_packet: ['cover', 'intro', 'mission', 'offerings', 'impact', 'projects', 'opportunities', 'benefits', 'process', 'testimonials', 'next_steps'],
  slide_deck: ['title', 'mission', 'programs', 'stats', 'chart', 'photo', 'testimonial', 'case_study', 'opportunities', 'closing'],
};
/* base importance, before the audience and request adjust it */
const BASE = {
  executive_summary: 8, mission: 5, highlights: 9, outcomes: 8, data_viz: 4, stats_summary: 3, stories: 7, projects: 6, partnerships: 3, future: 2, closing: 10, cover: 10,
  intro: 9, offerings: 6, impact: 7, opportunities: 9, benefits: 5, process: 4, testimonials: 5, next_steps: 10,
  title: 10, programs: 5, stats: 9, chart: 4, photo: 5, testimonial: 6, case_study: 6,
};
export const TITLES = {
  cover: 'Cover page', title: 'Title slide',
  executive_summary: 'Executive Summary', mission: 'Our Mission', highlights: 'Impact Highlights', outcomes: 'Program Outcomes', data_viz: 'Who We Reached', stats_summary: 'By the Numbers',
  stories: 'Stories of Impact', projects: 'Project Highlights', partnerships: 'Community Partnerships', future: 'Looking Ahead', closing: 'Thank You',
  intro: 'Who We Are', offerings: 'What We Offer', impact: 'Community Impact', opportunities: 'Partnership Opportunities', benefits: 'Why Partner With ABG', process: 'How We Work Together', testimonials: 'In Their Words', next_steps: 'Next Steps',
  programs: 'Our Programs', stats: 'Our Impact', chart: 'Who We Reached', photo: 'In the Studio', testimonial: 'In Their Words', case_study: 'Case Study',
};
/* rough share of a letter page each layout needs (the composer measures exactly; this only picks a sensible set) */
const SIZE = {cover: 1, executive_summary: 0.28, mission: 0.42, highlights: 0.26, outcomes: 0.32, data_viz: 0.3, stats_summary: 0.36, stories: 0.48, projects: 0.46, partnerships: 0.22, future: 0.24, closing: 0.42,
  intro: 0.28, offerings: 0.34, impact: 0.3, opportunities: 0.36, benefits: 0.3, process: 0.36, testimonials: 0.3, next_steps: 0.4};

const kw = (brief, re) => re.test([brief.request, brief.purpose, brief.instructions, (brief.focus.keywords || []).join(' '), (brief.focus.programs || []).join(' ')].join(' ').toLowerCase());
const mentions = (sel, re) => (sel.messaging || []).some(m => re.test((m.title + ' ' + m.body).toLowerCase()));
/* approved audience-specific messaging (the AI uses only what fits this audience) */
export function audienceMessaging(sel){ return (sel.messaging || []).filter(m => m.category === 'audience'); }

/* what is available for each layout: true, false, or 'placeholder' */
function available(cat, id, brief, sel){
  const instr = String(brief.instructions || '').toLowerCase();
  switch (id) {
    case 'cover': case 'title': return true;
    case 'closing': case 'next_steps': return true;
    case 'executive_summary': return sel.stats.length > 0 || !!sel.story;
    case 'mission': case 'intro': return true;
    case 'highlights': case 'impact': case 'stats': return sel.stats.length >= 2;
    case 'outcomes': return sel.stats.length > 0 || (sel.stories || []).length > 0;
    case 'stats_summary': return sel.stats.length >= 3;
    case 'data_viz': case 'chart': return (sel.byProgram || []).length >= 2;
    case 'stories': return (sel.stories || []).length > 0 || sel.quotes.length > 0;
    case 'projects': case 'case_study': return sel.projects.length > 0;
    case 'partnerships': return (sel.partners || []).length > 0;
    case 'future': return /priorit|next year|future|goal|plan|ahead/.test(instr) || mentions(sel, /priorit|goal|next year|looking ahead/);
    case 'offerings': case 'programs': return true;
    case 'opportunities': return /opportunit|sponsor|partner|support|levels?|package/.test(instr) || audienceMessaging(sel).length > 0 ? true : 'placeholder';
    case 'benefits': return /benefit|recognition|visibility|why partner|value/.test(instr) || mentions(sel, /benefit|recognition|visibility/);
    case 'process': return /process|steps|how we work|timeline|collaborat/.test(instr) || mentions(sel, /process|step|timeline/);
    case 'testimonials': case 'testimonial': return sel.quotes.length > 0;
    case 'photo': return sel.photos.length >= 2;
    default: return false;
  }
}

/* plan → [{id, title, priority, placeholder?}] in reading order */
export function planSections(brief, sel, guide){
  const cat = brief.category;
  if (!ORDER[cat]) return [];
  const ts = templateSettings(guide, cat);
  const off = new Set(ts.off || []);
  const required = new Set((LAYOUTS[cat] || []).filter(l => l.required).map(l => l.id));
  const aud = audById(brief.audience) || audById('general');
  const pages = brief.pages || 1;
  const cands = [];
  ORDER[cat].forEach(id => {
    if (off.has(id) && !required.has(id)) return;
    if (id === 'cover' && pages < 3) return;
    const av = available(cat, id, brief, sel);
    if (!av) return;
    if (av === 'placeholder' && cat !== 'partnership_packet') return;
    let p = BASE[id] || 3;
    if ((aud.emphasis || []).includes(id) || (id === 'testimonial' && aud.emphasis.includes('testimonials')) || (id === 'case_study' && aud.emphasis.includes('projects')) || (id === 'stats' && aud.emphasis.includes('highlights'))) p += 4;
    if (/mural|project|wall/.test(String(brief.request + ' ' + (brief.focus.keywords || []).join(' ')).toLowerCase()) && (id === 'projects' || id === 'case_study')) p += 3;
    if (kw(brief, /outcome|result|measur/) && (id === 'outcomes' || id === 'stats_summary' || id === 'data_viz')) p += 3;
    if (kw(brief, /stor|voice|youth|student/) && (id === 'stories' || id === 'testimonial' || id === 'testimonials')) p += 2;
    if (kw(brief, /partner/) && (id === 'partnerships' || id === 'opportunities')) p += 2;
    /* visual direction from Creative References: a small nudge, below audience emphasis and staff wording */
    const rs = brief.refStyle || {};
    if (rs.photo && /photo|gallery|case_study/.test(id)) p += Math.min(2, rs.photo);
    if (rs.stats && /stats|data_viz|chart|outcomes/.test(id)) p += Math.min(2, rs.stats);
    if (rs.stories && /stor|testimonial/.test(id)) p += Math.min(2, rs.stories);
    if (av === 'placeholder') p -= 1;
    cands.push({id, title: TITLES[id] || id, priority: required.has(id) || id === 'cover' ? 100 : p, placeholder: av === 'placeholder', required: required.has(id) || id === 'cover' || id === 'title'});
  });
  if (cat === 'slide_deck') return planDeck(cands, brief, sel, pages);
  /* letters: keep adding by importance while the estimate fits the requested length */
  const budget = pages - (pages >= 3 ? 0 : 0.2);
  const chosen = new Set(cands.filter(c => c.required).map(c => c.id));
  let used = [...chosen].reduce((t, id) => t + sizeOf(id, sel), 0);
  cands.filter(c => !c.required).sort((a, b) => b.priority - a.priority).forEach(c => { const s = sizeOf(c.id, sel); if (used + s <= budget * 1.04) { chosen.add(c.id); used += s; } });
  return cands.filter(c => chosen.has(c.id));
}
function sizeOf(id, sel){
  if (id === 'stories') return 0.2 + 0.3 * Math.max(1, (sel.stories || []).length);
  if (id === 'projects') return 0.12 + 0.34 * Math.max(1, sel.projects.length);
  return SIZE[id] || 0.3;
}
/* decks: one slide per layout (projects one each); dividers in longer decks */
function planDeck(cands, brief, sel, slides){
  const out = []; const by = new Map(cands.map(c => [c.id, c]));
  const want = slides;
  const cost = id => id === 'case_study' ? Math.max(1, Math.min(sel.projects.length, want >= 10 ? 3 : want >= 6 ? 2 : 1)) : id === 'testimonial' ? (want >= 10 ? Math.min(2, sel.quotes.length) : 1) : 1;
  const optional = cands.filter(c => !c.required).sort((a, b) => b.priority - a.priority);
  const chosen = new Set(cands.filter(c => c.required).map(c => c.id));
  /* longer decks open each part with a divider slide */
  let n = chosen.size + (want >= 10 ? 3 : 0);
  optional.forEach(c => { const k = cost(c.id); if (n + k <= want) { chosen.add(c.id); n += k; } });
  ORDER.slide_deck.forEach(id => { if (chosen.has(id)) out.push(by.get(id)); });
  return out;
}
/* ---------- the words for the chosen layouts ---------- */
const LEN = {
  headline: 'up to 8 words', kicker: 'up to 5 words naming the piece',
  summary: '3 to 4 sentences, up to 85 words: what ABG did in the period and why it matters to this audience',
  outcomes: 'array of 2 to 4 short paragraphs (1 to 2 sentences each, up to 40 words) about program outcomes, each grounded in the statistics or stories',
  stories: 'array, one per story source (S1, S2…): {"ref": "S1", "title": "up to 6 words", "body": "2 to 4 sentences, up to 80 words, from that story only"}',
  projectsIntro: 'one sentence, up to 25 words, introducing the projects',
  partnerships: '1 to 2 sentences, up to 45 words, about ABG’s community partners named in the sources',
  future: '2 to 3 sentences, up to 60 words, ONLY from the staff instructions or approved messaging that describe plans or priorities',
  intro: '2 to 3 sentences, up to 65 words, introducing ABG to this audience',
  offeringsIntro: 'one sentence, up to 30 words, about what ABG’s programs offer this audience',
  opportunities: 'array of 2 to 4 {"title": "up to 5 words", "body": "1 to 2 sentences, up to 35 words"}, ONLY from the staff instructions or approved messaging',
  benefits: 'array of 3 to 5 short phrases (up to 12 words each), ONLY from the staff instructions or approved messaging',
  process: 'array of 3 to 5 {"title": "up to 4 words", "body": "one sentence, up to 25 words"}, ONLY from the staff instructions or approved messaging',
  impact: '1 to 2 sentences, up to 45 words, about ABG’s community impact using the statistics',
  nextSteps: '1 to 2 sentences, up to 40 words: what this audience should do next',
  cta: 'one clear call to action for this audience, up to 20 words',
  closing: 'one sentence of thanks or acknowledgment, up to 25 words',
  statement: 'one or two sentences, up to 40 words, for a mission or introduction slide',
};
const SLOTS_FOR = {
  executive_summary: ['summary'], outcomes: ['outcomes'], stories: ['stories'], projects: ['projectsIntro'], partnerships: ['partnerships'], future: ['future'], closing: ['closing', 'cta'],
  intro: ['intro'], offerings: ['offeringsIntro'], impact: ['impact'], opportunities: ['opportunities'], benefits: ['benefits'], process: ['process'], next_steps: ['nextSteps', 'cta'],
  mission: [], highlights: [], data_viz: [], stats_summary: [], cover: [], title: [], programs: ['offeringsIntro'], stats: [], chart: [], photo: ['stories'], testimonial: [], case_study: [], testimonials: [],
};
export function slotsFor(plan){ const s = new Set(['headline', 'kicker']); plan.forEach(p => (SLOTS_FOR[p.id] || []).forEach(x => s.add(x))); if (plan.some(p => p.id === 'mission') && plan.some(p => p.id === 'title')) s.add('statement'); return [...s]; }

export function sectionPrompt(brief, sel, guide, plan, refsNote){
  const c = catById(brief.category); const aud = audById(brief.audience) || audById('general');
  const slots = slotsFor(plan).filter(k => !(k === 'opportunities' && plan.find(p => p.id === 'opportunities' && p.placeholder)));
  const sources = {
    statistics: sel.stats.map((s, i) => ({ref: 'T' + (i + 1), statistic: s.value + ' ' + (s.unit ? s.unit + ' ' : '') + s.label, source: s.source, period: s.period || null, verification: VERIFICATION_LABEL(s.verification)})),
    quotes: sel.quotes.map((q, i) => ({ref: 'Q' + (i + 1), quote: q.text, by: q.speaker + (q.descriptor ? ', ' + q.descriptor : '')})),
    stories: (sel.stories || []).map((s, i) => ({ref: 'S' + (i + 1), title: s.title, person: s.name || 'not named (use no name)', program: s.program, summary: s.summary})),
    projects: sel.projects.map((p, i) => ({ref: 'P' + (i + 1), name: p.name, year: p.year, artist: p.artist, location: p.location, partner: p.partner, description: p.description})),
    partners: sel.partners || [],
    studentsByProgram: (sel.byProgram || []).map(x => ({program: x.program, students: x.students, source: 'ABG Impact Journal, ' + sel.byProgramLabel})),
    messaging: (sel.messaging || []).map((m, i) => ({ref: 'M' + (i + 1), kind: m.category, title: m.title, text: m.body})),
    staffInstructions: brief.instructions || null,
    mission: guide.voice.mission, values: (guide.voice.values || []).map(v => v.title), taglines: guide.voice.taglines,
  };
  return `Write the words for an Arts Bridging the Gap (ABG) ${c.label.toLowerCase()} (${brief.pages} ${c.unit}${brief.pages > 1 ? 's' : ''}) for ${brief.audienceText || aud.label.toLowerCase()}.
Purpose: ${brief.purpose || 'share ABG’s impact'}. ${brief.period ? 'Reporting period: ' + brief.period.label + '.' : ''} Focus: ${[].concat(brief.focus.programs || [], brief.focus.keywords || []).join(', ') || 'ABG’s work overall'}.
Tone: ${brief.tone || aud.tone}.
The layout uses these sections, in order: ${plan.map(p => p.title).join(', ')}.

Voice:
- ${guide.voice.principles.join('\n- ')}
- Emphasize: ${guide.voice.themes.join(', ')}.
- Never use: ${guide.voice.avoid.join(', ')}.
- Young people are creators and changemakers, never passive recipients. No pity, no exaggeration, no generic nonprofit language.

Rules (a program checks them):
- Use only the sources below. Never add facts, numbers, names, places, dates, quotations, programs, prices, benefits or outcomes that aren't in them.
- No numbers except those that appear in the sources, written the same way. Never add, average or convert numbers.
- Don't quote anyone: approved quotations are placed separately, word for word.
- Refer to a story's person only by the given name, or without a name if none is given.
- A field marked ONLY from the staff instructions or approved messaging must be left as an empty string or empty array if those sources don't cover it.
- Keep within the lengths given. Plain text, no Markdown. Headlines short and declarative (they are set in large condensed capitals).

Write these fields:
${JSON.stringify(Object.fromEntries(slots.map(k => [k, LEN[k]])))}
Also give "sectionTitles": an object with a better title (up to 4 words) for any section where it helps, keyed by: ${plan.map(p => p.id).join(', ')}; and "highlights": for each quote ref, two or three short phrases copied exactly from that quote.
${refsNote || ''}
Reply with JSON only. Sources: ${JSON.stringify(sources)}`;
}
const str = v => (typeof v === 'string' ? v.replace(/[*_#`]/g, '').trim() : '');
export function cleanSectionCopy(raw, sel, plan){
  const c = raw && typeof raw === 'object' ? raw : {};
  const out = {headline: str(c.headline), kicker: str(c.kicker), summary: str(c.summary), projectsIntro: str(c.projectsIntro), partnerships: str(c.partnerships), future: str(c.future), intro: str(c.intro), offeringsIntro: str(c.offeringsIntro), impact: str(c.impact), nextSteps: str(c.nextSteps), cta: str(c.cta), closing: str(c.closing), statement: str(c.statement)};
  out.outcomes = (Array.isArray(c.outcomes) ? c.outcomes : c.outcomes ? [c.outcomes] : []).map(str).filter(Boolean).slice(0, 4);
  out.stories = (Array.isArray(c.stories) ? c.stories : []).map(x => ({ref: str(x && x.ref), title: str(x && x.title), body: str(x && x.body)})).filter(x => x.body && /^S\d+$/.test(x.ref)).slice(0, 3);
  out.opportunities = (Array.isArray(c.opportunities) ? c.opportunities : []).map(x => ({title: str(x && x.title), body: str(x && x.body)})).filter(x => x.title || x.body).slice(0, 4);
  out.benefits = (Array.isArray(c.benefits) ? c.benefits : []).map(str).filter(Boolean).slice(0, 5);
  out.process = (Array.isArray(c.process) ? c.process : []).map(x => ({title: str(x && x.title), body: str(x && x.body)})).filter(x => x.title || x.body).slice(0, 5);
  out.sectionTitles = {}; const st = c.sectionTitles && typeof c.sectionTitles === 'object' ? c.sectionTitles : {};
  plan.forEach(p => { const t = str(st[p.id]); if (t && t.split(/\s+/).length <= 5) out.sectionTitles[p.id] = t; });
  out.highlights = {};
  sel.quotes.forEach((q, i) => { const ref = 'Q' + (i + 1); const list = ((c.highlights || {})[ref] || []).map(String).filter(p => p.length > 2 && q.text.toLowerCase().includes(p.toLowerCase())).slice(0, 3); out.highlights[ref] = list.length ? list : (q.highlights || []); });
  return out;
}
/* without Claude: only approved text, verbatim; sections without it are left out */
export function fallbackSectionCopy(brief, sel, guide){
  const msg = c => ((sel.messaging || []).find(m => m.category === c) || {}).body || '';
  const firstSentences = (t, n) => (String(t || '').match(/[^.!?]+[.!?]+/g) || [String(t || '')]).slice(0, n).join(' ').trim();
  const c = catById(brief.category);
  return {headline: c.label, kicker: c.label, summary: msg('overview'), outcomes: [], intro: msg('overview') || guide.voice.mission,
    stories: (sel.stories || []).map((s, i) => ({ref: 'S' + (i + 1), title: s.title, body: firstSentences(s.summary, 3)})),
    projectsIntro: '', partnerships: '', future: '', offeringsIntro: msg('program'), impact: '', nextSteps: msg('cta'), cta: msg('cta') || (guide.voice.taglines || [])[0] || '', closing: (guide.voice.taglines || [])[0] || '',
    opportunities: (sel.messaging || []).filter(m => m.category === 'audience').slice(0, 3).map(m => ({title: m.title, body: m.body})), benefits: [], process: [], statement: '', sectionTitles: {}, highlights: {}, fallback: true};
}
/* layouts whose words came back empty are dropped (opportunities become a placeholder instead) */
export function settlePlan(plan, copy, sel){
  return plan.filter(p => {
    switch (p.id) {
      case 'executive_summary': return !!copy.summary;
      case 'outcomes': return copy.outcomes.length > 0 || sel.stats.length >= 2;
      case 'stories': return (copy.stories || []).length > 0 || sel.quotes.length > 0;
      case 'future': return !!copy.future;
      case 'benefits': return copy.benefits.length > 0;
      case 'process': return copy.process.length > 0;
      case 'partnerships': return (sel.partners || []).length > 0;
      default: return true;
    }
  }).map(p => p.id === 'opportunities' && !p.placeholder && !copy.opportunities.length ? Object.assign({}, p, {placeholder: true}) : p);
}
export const PLACEHOLDER_TEXT = {
  opportunities: 'Describe the partnership opportunities for this partner: add approved text to the Content Bank (Audience-specific messaging), or list them in Additional instructions and regenerate.',
};
