/* Creative Composition Engine: from the retrieved knowledge to a document (abg-doc/1).
 * Claude proposes the sections, their order, variants and words from the retrieved sources only; this module then
 * validates the proposal (known components, known sources, programs named exactly as on the website, quotes word
 * for word, no figure that isn't in a source) before the layout engine places anything. Without Claude, a
 * deterministic composer builds the same kind of document from the same sources, quoting the website's own words.
 * Also here: the prompts for targeted and document-wide refinement and for condensing to fit. */
import { researchBlock } from './research.js';
import { TYPES, VARIANT_LABELS, normalizeDoc, normalizeSection, compactDoc, newId, applyOps, textOf, PRESETS } from './schema.js';
import { DIRECTION_THEMES, DEFAULT_DIRECTION, artFor } from './art.js';
import { numbersIn } from './qa.js';
import { ABG_IDENTITY, ACCURACY, guideText, GUIDES } from './guides.js';

const sentences = t => String(t || '').replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || [];
/* shorten without changing a claim: whole sentences first; a long first sentence is cut at a clause boundary
   (a list keeps its first items), never mid-word */
export function trimTo(t, max){
  const ss = sentences(t); let out = '';
  for (const s of ss) { if ((out + s).length > max && out) break; out += s; }
  out = out.trim();
  if (out.length <= max * 1.15) return out;
  const cut = out.slice(0, max); const at = Math.max(cut.lastIndexOf(', '), cut.lastIndexOf('; '), cut.lastIndexOf(' — '), cut.lastIndexOf(' – '));
  if (at > max * 0.55) return cut.slice(0, at).replace(/\s+(and|or|such as|including)$/i, '') + '.';
  return cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:]$/, '') + '…';
}
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const CTA_BY_AUD = {schools: 'Bring ABG to your school', corporate: 'Partner with ABG', foundations: 'Invest in young artists', major_donors: 'Help more young people create', individual_donors: 'Support ABG’s young artists', community: 'Create with us in your neighborhood', artists: 'Make art with ABG', general: 'Get involved with ABG'};

/* ---------- the catalog Claude chooses from ---------- */
function catalog(){
  return Object.entries(TYPES).map(([id, t]) => `- ${id} (${t.label}); variants: ${t.variants.map(v => v + ' = ' + (VARIANT_LABELS[v] || v)).join(', ')}; fields: ${Object.entries(t.fields).map(([k, v]) => typeof v === 'object' ? k + ': [{' + Object.keys(v).join(', ') + '}]' : k).join(', ')}`).join('\n');
}
/* page or slide count for a brief: what staff asked for, else the Studio's choice */
export const pagesFor = b => b.category === 'one_pager' ? 1 : b.pages || 4;
function block(r){
  const lines = [];
  lines.push('PROGRAMS (from the official website; use these names exactly; activities belong to their program, never present an activity as a separate program):');
  r.programs.forEach(p => lines.push(`[${p.id}] ${p.name} (${p.group || p.kind}). Tagline: ${p.tagline || '—'} Summary: ${p.summary || '—'}${(p.activities || []).length ? ' Activities: ' + p.activities.join('; ') : ''}${(p.sites || []).length ? ' Sites where it runs: ' + p.sites.slice(0, 12).map(s => s.name + (s.current ? ' (current)' : '')).join('; ') : ''}`));
  lines.push('\nWEBSITE PASSAGES:'); r.passages.forEach(p => lines.push(`[${p.id}] ${p.title}${p.heading ? ' › ' + p.heading : ''}: ${p.text.slice(0, 700)}`));
  lines.push('\nMISSION [' + r.missionId + ']: ' + r.mission);
  if (r.quotes.length) { lines.push('\nTESTIMONIALS (quote word for word with the attribution given; never name a young person):'); r.quotes.forEach(q => lines.push(`[${q.id}] “${q.text}” — ${q.attribution || 'unattributed'}`)); }
  if (r.strategy.stats && r.stats.length) { lines.push('\nIMPACT JOURNAL FIGURES (state each value exactly; keep its scope and period; a journal count is the number documented in the Impact Journal, never ABG\'s total participation):'); r.stats.forEach(s => lines.push(`[${s.id}] ${s.value} — ${s.label}. Scope: ${s.source}. Period: ${s.period || 'not stated'}.`)); }
  const figs = r.figures.filter(f => f.kind !== 'goal' || r.strategy.stats);
  if (figs.length && r.strategy.stats) { lines.push('\nFIGURES PUBLISHED ON THE WEBSITE (public; label outside research as such; goals are goals, not achievements; skip any marked CONFLICT):'); figs.slice(0, 12).forEach(f => lines.push(`[${f.id}] ${f.raw} (${f.kind}${f.conflict ? ', CONFLICT' : ''}): ${f.text.slice(0, 200)}`)); }
  if (r.stories.length) { lines.push('\nAPPROVED IMPACT JOURNAL STORIES (external names as given only):'); r.stories.forEach(s => lines.push(`[${s.id}] ${s.title}${s.type === 'event' ? ' (an ABG event' + (s.event ? ': ' + s.event : '') + (s.attendance ? ', recorded attendance ' + s.attendance : '') + '; about the event, not one person)' : s.name ? ' (' + s.name + ')' : ''}: ${s.summary.slice(0, 600)}${(s.outcomes || []).length ? ' Outcomes as recorded (say "reported" for reported ones): ' + s.outcomes.map(o => o.statement + ' [' + o.status + ']').join('; ') : ''}`)); }
  if (r.refNotes.length) { lines.push('\nCREATIVE REFERENCES:'); r.refNotes.forEach(x => lines.push(`[${x.id}] ${x.title} — ${x.style ? 'design reference only: use for structure and tone, never as a source of facts' : 'historical reference: facts may be out of date'}`)); }
  if (r.refText) lines.push('\nREFERENCE NOTES (from uploaded documents; facts here may be historical, never override the website or the Impact Journal):\n' + r.refText);
  if (r.photos.length) { lines.push('\nAPPROVED PHOTOS (refer to them as I1, I2…):'); r.photos.forEach((p, i) => lines.push(`I${i + 1}: ${p.alt}${p.program ? ' (' + p.program + ')' : ''}`)); }
  lines.push('\nCONTACT [B1]: ' + [r.contact.websiteLabel || r.contact.website, r.contact.email, r.contact.instagram].filter(Boolean).join(' · '));
  const rb = researchBlock(r); if (rb) lines.push(rb);
  return lines.join('\n');
}
export function composePrompt(r, guide){
  const b = r.brief; const v = (guide && guide.voice) || {}; const n = pagesFor(b); const slides = b.category === 'slide_deck';
  const unit = slides ? 'slide' : 'page';
  return `You are the communications director and senior graphic designer for Arts Bridging the Gap (ABG), a Los Angeles nonprofit that brings arts programs to young people in under-resourced communities. A staff member asked, in their own words: ${JSON.stringify(b.request)}
Work out what they need and design it thoughtfully; they should not have to give design instructions.

Material: ${b.category.replace('_', ' ')} for ${b.audienceText || b.audience}.
Purpose: ${b.purpose}
Tone: ${b.tone || 'warm, confident, specific'}
Length: EXACTLY ${n} ${unit}${n === 1 ? '' : 's'}${b.pagesExplicit ? ' (the staff member asked for this; it is not negotiable)' : ' (chosen for this material)'}.

${guideText(b.category, n)}

Creative direction: ${CREATIVE[b.direction || DEFAULT_DIRECTION]} ${CATEGORY_FEEL[b.category] || ''}
Creative freedom: the material type says what it is for, not how it must look. Choose the structure, order, emphasis and variants that best serve this request and audience; two materials of the same type should not look alike. Angle for this version: ${angleFor(b)}. Explicit instructions in the request always win over these preferences.
${ABG_IDENTITY}
ABG voice principles: ${(v.principles || []).slice(0, 6).join(' ')}
Content strategy for this audience: ${r.strategy.why.join(' ')}${r.strategy.stats ? '' : ' Do NOT include statistics or a stats section.'}

${ACCURACY}

SOURCES:
${block(r)}

DESIGN COMPONENTS (choose which, how many, the order and the variant; vary the compositions from ${unit} to ${unit}, e.g. a photo-led ${unit} after a text-led one; every choice must suit its content):
${catalog()}

How to work:
1. First plan the ${unit}s: for each of the ${n} ${unit}s write its purpose in a few words ("plan"). Each ${unit} has a distinct purpose; no ${unit} repeats another.
2. Then write the sections and give each one the ${unit} it belongs to ("page": 1..${n}). ${slides ? 'One section per slide: exactly ' + n + ' sections, pages 1..' + n + ' in order.' : 'Every page from 1 to ' + n + ' has at least one section, usually 2–4; fill each page with enough real content for its purpose (see Density), but never pad with repetition.'}
3. Start with a hero. End with a cta${b.category === 'partnership_packet' ? ' and a contact section' : ''}. Every section that states facts lists its source ids in "sources". Photos: "photo": "I2" (photos field: ["I1","I3"]); use each photo once. Use each testimonial once, and usually no more than one per ${unit}; a page of voices may hold two or three. Mark sections that could be dropped to save space with "optional": true.

Reply with JSON only:
{"title": "<short working title>", "plan": [{"page": 1, "purpose": "..."}], "sections": [{"page": 1, "type": "...", "variant": "...", "fields": {...}, "sources": ["P1"], "optional": false}], "notes": ["<anything the request asked for that the sources don't support>"]}`;
}

const CREATIVE = {
  professional: 'Professional: refined and understated; restrained artistic accents, sophisticated editorial layouts.',
  signature: 'ABG Signature: professional structure with expressive ABG character; warm, artistic, distinctly ABG.',
  bold: 'Bold & Expressive: campaign-inspired, colorful and energetic; prominent headlines and organic motifs.',
};
const CATEGORY_FEEL = {
  impact_report: 'An impact report is editorial and data-driven, photography-rich and well structured, with expressive chapter openings.',
  partnership_packet: 'A partnership packet is sophisticated, approachable and credible, with restrained artistic accents.',
  slide_deck: 'A slide deck is cinematic and story-driven: one idea per slide, big images, few words.',
  one_pager: 'A one-pager is bold and immediate: one strong headline, strong imagery when photos exist, and a clear ask.',
};

/* a different design angle each time, so repeated requests don't come out identical (a staff-chosen seed repeats it) */
const ANGLES = ['lead with one powerful image and let the words follow', 'lead with a bold statement headline (the poster hero) and big type', 'lead with the human story, then widen to the evidence', 'lead with a striking figure if the sources have one, then explain what it means', 'an editorial magazine feel: headings beside text, statement quotes, generous white space', 'a confident campaign feel: color fields, cards and a strong statement call to action', 'a documentary feel: photo features alternating with short, concrete text'];
export function angleFor(b){ const k = Number.isInteger(b && b.seed) ? b.seed : Math.floor(Math.random() * ANGLES.length); if (b && !Number.isInteger(b.seed)) b.seed = k; return ANGLES[((k % ANGLES.length) + ANGLES.length) % ANGLES.length]; }

/* every number the sources shown to Claude contain (full program text and passages, not only the short excerpts) */
export function numbersAllowed(r){
  const allowed = new Set(); Object.values(r.sources).forEach(s => numbersIn([s.excerpt, s.label].join(' ')).forEach(n => allowed.add(n))); (r.stats || []).forEach(s => numbersIn(s.value).forEach(n => allowed.add(n)));
  (r.programs || []).forEach(p => numbersIn([p.summary, p.tagline, p.impact, (p.activities || []).join(' ')].join(' ')).forEach(n => allowed.add(n)));
  (r.passages || []).forEach(p => numbersIn(p.text.slice(0, 700)).forEach(n => allowed.add(n)));
  (r.figures || []).filter(f => !f.conflict).forEach(f => numbersIn([f.raw, f.text].join(' ')).forEach(n => allowed.add(n)));
  (r.stories || []).forEach(st => numbersIn([st.summary, (st.outcomes || []).map(o => o.statement).join(' '), st.attendance ? String(st.attendance) : ''].join(' ')).forEach(n => allowed.add(n)));
  return allowed;
}
/* ---------- validating Claude's proposal ---------- */
export function fromProposal(raw, r, guide){
  const notes = [];
  const allowed = numbersAllowed(r);
  const photo = ref => { const m = String(ref || '').match(/^I(\d+)$/i); const p = m ? r.photos[+m[1] - 1] : null; return p ? {ref: p.ref, src: p.src, alt: p.alt, permission: p.permission, w: p.w, h: p.h} : null; };
  const progByName = new Map(r.programs.map(p => [norm(p.name), p]));
  const quoteOk = t => r.quotes.find(q => norm(q.text).includes(norm(t).slice(0, 80)) || norm(t).includes(norm(q.text).slice(0, 80)));
  const statOk = v => r.stats.find(s => norm(s.value) === norm(v)) || r.figures.find(f => !f.conflict && norm(f.value) === norm(String(v).replace(/^(over|more than)\s+/i, '')));
  const stripNumbers = (t, where) => { const bad = numbersIn(t).filter(n => !allowed.has(n) && !(+n <= 12 && !/%/.test(n)) && !/^(19|20)\d\d$/.test(n)); if (!bad.length) return t; notes.push('Removed a figure that isn’t in the sources (' + bad.join(', ') + ') from ' + where + '.'); return sentences(t).filter(s => !numbersIn(s).some(n => bad.includes(n))).join('').trim(); };
  const secs = [];
  let lastPage = 1;
  ((raw && raw.sections) || []).forEach(s0 => {
    if (!s0 || !TYPES[s0.type]) return;
    const s = JSON.parse(JSON.stringify(s0)); const f = s.fields || {};
    /* the composer's page plan: a section on a later page than the one before starts a new page */
    const pg = Math.round(+s.page || 0);
    if (pg > lastPage && secs.length) s.pageBreak = true;
    if (pg > 0) lastPage = Math.max(lastPage, pg);
    delete s.page;
    if (f.photo) f.photo = photo(f.photo);
    if (Array.isArray(f.photos)) f.photos = f.photos.map(photo).filter(Boolean);
    if (s.type === 'programs') {
      f.items = (f.items || []).filter(it => { const p = progByName.get(norm(it.name)) || r.programs.find(p => norm(it.name).includes(norm(p.name))); if (!p) { notes.push('Left out “' + it.name + '”: it isn’t a program on the ABG website.'); return false; } it.name = p.name; it.sources = [p.id]; return true; });
      s.sources = [...new Set((s.sources || []).concat(f.items.map(it => it.sources[0])))];
    }
    if (s.type === 'quote') { const q = quoteOk(f.text); if (!q) { notes.push('Left out a quotation that isn’t in the approved sources.'); return; } f.text = q.text; f.attribution = q.attribution; s.sources = [q.id]; }
    if (s.type === 'stats' || s.type === 'chart') {
      if (!r.strategy.stats) { notes.push('Left out statistics: they don’t fit this audience and purpose.'); return; }
      f.items = (f.items || []).filter(it => { const ok = statOk(it.value); if (!ok) notes.push('Left out the figure ' + it.value + ': it isn’t in the sources.'); else it.sources = [ok.id]; return !!ok; });
      if (!f.items.length) return;
      s.sources = [...new Set((s.sources || []).concat(f.items.map(it => it.sources[0])))];
    }
    Object.keys(f).forEach(k => { if (typeof f[k] === 'string' && k !== 'action') f[k] = stripNumbers(f[k], TYPES[s.type].label); if (Array.isArray(f[k])) f[k].forEach(it => { if (it && typeof it === 'object' && !it.src) Object.keys(it).forEach(ik => { if (typeof it[ik] === 'string' && ik !== 'value' && ik !== 'id') it[ik] = stripNumbers(it[ik], TYPES[s.type].label); }); }); });
    s.sources = (s.sources || []).filter(id => r.sources[id]);
    s.ai = 'Composed by Claude from the sources listed';
    secs.push(normalizeSection(Object.assign(s, {fields: f})));
  });
  if (!secs.length) return null;
  dedupe(secs, notes);
  fillPhotos(secs, r, notes);
  /* a one-pager with approved photos always shows some: a photo strip after the opening */
  if (r.brief && r.brief.category === 'one_pager' && (r.photos || []).length >= 3 && !secs.some(s => s.type === 'collage' || s.type === 'photo' || (s.type !== 'hero' && s.fields.photo))) {
    const used = new Set(secs.map(s => s.fields.photo && s.fields.photo.ref).filter(Boolean)); const ps = r.photos.filter(p => !used.has(p.ref)).slice(0, 3).map(p => ({ref: p.ref, src: p.src, alt: p.alt, permission: p.permission}));
    if (ps.length >= 3) secs.splice(Math.min(secs.length, secs[0].type === 'hero' ? (secs[1] && secs[1].type === 'intro' ? 2 : 1) : 0), 0, normalizeSection({type: 'collage', variant: 'strip', fields: {photos: ps}}));
  }
  if (secs[0].type !== 'hero') secs.unshift(normalizeSection(heroFor(r, guide)));
  if (!secs.some(s => s.type === 'cta' || s.type === 'contact')) secs.push(normalizeSection(ctaFor(r)));
  ((raw && raw.notes) || []).filter(x => typeof x === 'string' && x.trim()).slice(0, 4).forEach(x => notes.push(x.trim().slice(0, 240)));
  const plan = ((raw && raw.plan) || []).filter(x => x && x.purpose).slice(0, 30).map(x => ({page: Math.round(+x.page) || 0, purpose: String(x.purpose).slice(0, 160)}));
  return {sections: secs, title: raw.title, accent: raw.accent, notes, plan};
}

/* a photo slot the composer left empty (an unknown or reused photo id) gets an approved photo that isn't used yet;
   with none left, a photo feature becomes a text section rather than showing an empty frame */
export function fillPhotos(secs, r, notes){
  const used = new Set(); secs.forEach(s => { const f = s.fields; if (f.photo && f.photo.ref) used.add(f.photo.ref); (f.photos || []).forEach(p => p && used.add(p.ref)); });
  const free = (r.photos || []).filter(p => !used.has(p.ref));
  const take = () => { const p = free.shift(); return p ? {ref: p.ref, src: p.src, alt: p.alt, permission: p.permission} : null; };
  secs.forEach((s, i) => {
    const f = s.fields;
    if ((s.type === 'photo' || (s.type === 'hero' && (s.variant === 'photo' || s.variant === 'split'))) && !(f.photo && f.photo.src)) { const p = take(); if (p) f.photo = p; else if (s.type === 'photo') { secs[i] = normalizeSection(Object.assign({}, s, {type: 'text', variant: 'one', fields: {title: f.title || '', body: f.body || f.caption || ''}})); if (notes) notes.push('A photo feature had no approved photo, so it became a text section.'); } else s.variant = 'band'; }
    if (s.type === 'collage') { const have = (f.photos || []).filter(p => p && p.src); while (have.length < 3) { const p = take(); if (!p) break; have.push(p); } f.photos = have; if (have.length < 2) secs[i] = null; }
  });
  for (let i = secs.length - 1; i >= 0; i--) if (!secs[i]) secs.splice(i, 1);
}
/* the same testimonial or the same photo twice in one material reads as filler: keep the first */
export function dedupe(secs, notes){
  const quotes = new Set(); const photos = new Set(); let dropped = 0;
  for (let i = 0; i < secs.length; i++) {
    const s = secs[i]; const f = s.fields;
    if (s.type === 'quote') { const k = norm(f.text).slice(0, 80); if (quotes.has(k)) { secs.splice(i--, 1); dropped++; continue; } quotes.add(k); }
    if (f.photo && f.photo.ref) { if (photos.has(f.photo.ref) && s.type !== 'hero') f.photo = null; else photos.add(f.photo.ref); }
    if (Array.isArray(f.photos)) f.photos = f.photos.filter(p => p && !photos.has(p.ref) && photos.add(p.ref));
  }
  if (dropped && notes) notes.push('Left out ' + dropped + ' repeated testimonial' + (dropped === 1 ? '' : 's') + '.');
}
/* ---------- the deterministic composer ---------- */
function heroFor(r, guide){
  const b = r.brief; const g = guide || {}; const tag = ((g.voice || {}).taglines || [])[0] || 'Every child deserves to experience the empowerment of the arts.';
  const titles = {schools: 'Creative learning for every classroom', corporate: 'Partner with Arts Bridging the Gap', foundations: tag, major_donors: tag, individual_donors: tag, community: 'Art made with the community', artists: 'Create with Arts Bridging the Gap', general: tag};
  const photo = r.photos[0] || null;
  return {type: 'hero', variant: photo ? (b.category === 'slide_deck' || b.category === 'impact_report' ? 'photo' : 'split') : 'band', fields: {kicker: b.audienceText ? 'For ' + b.audienceText : 'Arts Bridging the Gap', title: b.category === 'slide_deck' && (titles[b.audience] || tag) === tag ? 'Arts Bridging the Gap' : titles[b.audience] || tag, subtitle: b.category === 'slide_deck' && (titles[b.audience] || tag) === tag ? tag : b.category === 'one_pager' || titles[b.audience] === tag ? trimTo(r.mission, 210) : tag, photo: photo ? {ref: photo.ref, src: photo.src, alt: photo.alt, permission: photo.permission} : null}, sources: [r.missionId]};
}
function ctaFor(r){
  const c = r.contact || {}; const contactPage = r.passages.find(p => /contact/i.test(p.title));
  return {type: 'cta', variant: 'band', fields: {title: CTA_BY_AUD[r.brief.audience] || CTA_BY_AUD.general, body: contactPage ? trimTo(contactPage.text, 120) : 'We always welcome new ideas, requests and feedback.', action: [c.email, c.websiteLabel || c.website].filter(Boolean).join('  ·  ')}, sources: [r.brandId].concat(contactPage ? [contactPage.id] : [])};
}
const programItem = (p, cat) => ({name: p.name, body: trimTo(p.summary || p.tagline, cat === 'one_pager' ? 150 : 330), meta: (p.activities || []).slice(0, 3).join(' · ') || (p.group || ''), sources: [p.id]});
export function fallbackDoc(r, guide){
  const b = r.brief; const s = r.strategy; const secs = [];
  secs.push(heroFor(r, guide));
  const one = b.category === 'one_pager'; const deck = b.category === 'slide_deck';
  if (!one) secs.push({type: 'intro', variant: 'lede', fields: {title: 'Who we are', body: [r.mission, r.founded ? 'ABG was founded in ' + r.founded + '.' : ''].filter(Boolean).join(' ')}, sources: [r.missionId]});
  if (s.stats && r.stats.length) secs.push({type: 'stats', variant: 'row', fields: {title: b.category === 'impact_report' ? 'Our impact' : 'At a glance', items: r.stats.slice(0, s.statsMax || 3).map(x => ({value: x.value, label: x.label, note: x.journalCount ? 'Documented in the ABG Impact Journal' : '', sources: [x.id]})), note: 'Sources: ' + [...new Set(r.stats.slice(0, s.statsMax || 3).map(x => x.source + (x.period ? ', ' + x.period : '')))].join('; ') + '.'}, sources: r.stats.slice(0, s.statsMax || 3).map(x => x.id)});
  if (r.programs.length) secs.push({type: 'programs', variant: one ? (r.programs.length === 3 ? 'grid' : 'list') : 'list', fields: {title: b.audience === 'schools' ? 'Programs that bring the arts to students' : 'Our programs', items: r.programs.slice(0, one ? 4 : 6).map(p => programItem(p, b.category))}, sources: r.programs.map(p => p.id)});
  if (b.audience === 'schools') {
    /* only sentences the website actually says about learning, skills and the way ABG artists work */
    const RE = /\b(skills?|learning|cognitive|problem-solving|communication|trauma-informed|without judgment|empathy|self-expression|creative expression|growth mindsets?)\b/i;
    const rel = r.passages.map(p => ({p, ss: sentences(p.text).filter(x => RE.test(x) && x.length < 400)})).filter(x => x.ss.length).slice(0, 2);
    if (rel.length) secs.push({type: 'text', variant: one ? 'two' : 'one', fields: {title: 'Why it matters in the classroom', body: rel.map(x => trimTo(x.ss.slice(0, 2).join(' '), one ? 230 : 420)).join('\n\n')}, sources: rel.map(x => x.p.id)});
  }
  if (s.stories && r.stories.length) secs.push({type: 'story', variant: r.photos[1] ? 'side' : 'stacked', fields: {title: r.stories[0].title, body: trimTo(r.stories[0].summary, one ? 360 : 700), photo: r.photos[1] ? {ref: r.photos[1].ref, src: r.photos[1].src, alt: r.photos[1].alt, permission: 'approved'} : null}, sources: [r.stories[0].id]});
  if (r.quotes.length && s.quotes) secs.push({type: 'quote', variant: one ? 'pull' : 'band', fields: {text: r.quotes[0].text, attribution: r.quotes[0].attribution}, sources: [r.quotes[0].id], optional: one});
  if (!one && r.photos.length >= 3) secs.push({type: 'collage', variant: 'mosaic', fields: {photos: r.photos.slice(1, 4).map(p => ({ref: p.ref, src: p.src, alt: p.alt, permission: 'approved'}))}, optional: true});
  if (s.partners) { const sites = [...new Set(r.programs.flatMap(p => (p.sites || []).filter(x => x.current).map(x => x.name)))].slice(0, one ? 9 : 18); if (sites.length) secs.push({type: 'partners', variant: one ? 'inline' : 'columns', fields: {title: 'Where ABG artists work now', intro: 'Schools and organizations where ABG programs are currently in residence, as listed on the ABG website.', items: sites.map(n => ({name: n}))}, sources: r.programs.filter(p => (p.sites || []).length).map(p => p.id), optional: one}); }
  if (s.steps) {
    const contact = r.passages.find(p => /contact/i.test(p.title)); const vol = r.passages.find(p => /volunteer/i.test(p.title));
    const items = [{title: 'Reach out to the ABG team', body: contact ? trimTo(contact.text, 110) : 'Tell us about your students and goals.'}, {title: 'Choose a program together', body: 'Explore ' + (r.programs.slice(0, 2).map(p => p.name).join(' and ') || 'ABG programs') + ' and the art forms that fit your goals.'}];
    if (vol) items.push({title: b.audience === 'corporate' ? 'Volunteer as a team' : 'Get your community involved', body: trimTo(vol.text, 110)});
    secs.push({type: 'steps', variant: one ? 'row' : 'numbered', fields: {title: b.audience === 'schools' ? 'How to bring ABG to your classroom' : 'Next steps', items}, sources: [contact, vol].filter(Boolean).map(p => p.id)});
  }
  secs.push(ctaFor(r));
  if (b.category === 'partnership_packet') secs.push({type: 'contact', variant: 'panel', fields: {title: 'Contact', body: [r.contact.email, r.contact.websiteLabel, r.contact.instagram].filter(Boolean).join('\n')}, sources: [r.brandId]});
  if (deck) {
    /* a deck gives each program its own slide when there is room for it */
    const i = secs.findIndex(x => x.type === 'programs');
    if (i >= 0 && (b.pages || 8) >= 6 && r.programs.length > 1) secs.splice(i, 1, ...r.programs.slice(0, 4).map(p => ({type: 'programs', variant: 'feature', fields: {title: p.group === 'Special Initiatives' ? 'Special initiative' : 'Our programs', items: [programItem(p, 'slide_deck')]}, sources: [p.id]})));
    else secs.forEach(x => { if (x.type === 'programs') x.variant = 'grid'; });
  }
  return {sections: secs.map(normalizeSection), notes: []};
}
/* assemble the document */
export function buildDoc(r, proposal, guide){ return adaptComposition(buildDoc0(r, proposal, guide)); }
function buildDoc0(r, proposal, guide){
  const b = r.brief;
  const accent = proposal && ['blue', 'turquoise', 'purple', 'orange', 'pink'].includes(proposal.accent) ? proposal.accent : b.audience === 'schools' ? 'turquoise' : b.category === 'partnership_packet' ? 'purple' : 'blue';
  return normalizeDoc({category: b.category, title: (proposal && proposal.title) || ({one_pager: 'One-Pager', impact_report: 'Impact Report', partnership_packet: 'Partnership Packet', slide_deck: 'Slide Deck'}[b.category] + (b.audienceText ? ' for ' + b.audienceText : '')), audience: b.audienceText || b.audience, audienceId: b.audience, purpose: b.purpose, tone: b.tone, request: b.request,
    theme: b.direction === 'classic' ? Object.assign({}, PRESETS.impact_report.theme, {accent}) : Object.assign({}, DIRECTION_THEMES[b.direction] || DIRECTION_THEMES[DEFAULT_DIRECTION], {direction: DIRECTION_THEMES[b.direction] ? b.direction : DEFAULT_DIRECTION}), settings: {pages: pagesFor(b), maxPages: pagesFor(b)},
    sections: proposal.sections, sources: r.sources, meta: {plan: proposal.plan || [], numbers: [...numbersAllowed(r)].slice(0, 400), strategy: r.strategy.why, notes: proposal.notes || [], composedBy: proposal.notes && proposal.ai ? 'claude' : proposal.ai ? 'claude' : 'rules', createdAt: new Date().toISOString(), brief: b}});
}

/* shape the composition to the creative direction: campaign one-pagers open with a centered headline, and a row of
   three or more photos becomes an edge-to-edge photo strip. Staff choices (edited variants) are never changed. */
export function adaptComposition(doc){
  const art = artFor(doc);
  if (!art.level) return doc;
  doc.sections.forEach(sec => {
    if ((sec.edited || {}).__variant) return;
    if (sec.type === 'collage' && art.strip && (sec.fields.photos || []).length >= 3) sec.variant = 'strip';
    if (sec.type === 'hero' && art.center && (sec.variant === 'minimal' || !sec.fields.photo)) { sec.variant = 'minimal'; sec.style = Object.assign({}, sec.style, {align: 'center'}); }
  });
  return doc;
}

/* ---------- refinement ---------- */
export function refinePrompt(doc, instruction, scopeId, r, pageOf, pageCount, extra){
  const x = extra || {};
  const scope = scopeId ? doc.sections.find(s => s.id === scopeId) : null;
  const slides = doc.format === 'slide'; const unit = slides ? 'slide' : 'page';
  const cur = pageCount || null; const tgt = doc.settings.pages || null;
  const convo = (x.chat || []).slice(-8).map(m => (m.role === 'user' ? 'Staff: ' : 'You: ') + String(m.text || '').slice(0, 400)).join('\n');
  return `You are the creative partner editing an Arts Bridging the Gap ${doc.category.replace('_', ' ')} for ${doc.audience || 'a general audience'}${cur ? ' (currently ' + cur + ' ' + unit + 's' + (tgt ? ', set to ' + tgt : '') + ')' : ''}, in an ongoing conversation with ABG staff about this material.
${doc.request ? 'The material was first requested as: ' + JSON.stringify(String(doc.request).slice(0, 600)) + '\n' : ''}${convo ? 'Conversation so far (most recent last):\n' + convo + '\n' : ''}Instruction from staff (their new message): ${JSON.stringify(String(instruction).slice(0, 1500))}
Carry the request out directly in the document with operations; don't just describe what could be done. Resolve "it", "that page" and "the second section" from the conversation and the document. If the message is only a question, answer it in "summary" and return no operations. If something asked for isn't possible (a figure ABG doesn't have, a source that wasn't found), do the rest and say what you couldn't do. Explicit instructions from staff override your own creative preferences.
${scope ? 'Change ONLY the selected section ' + scope.id + ' (' + TYPES[scope.type].label + '). Do not touch any other section.' : 'This is a document-wide change. Change only what the instruction concerns and keep everything else exactly as it is. Fields listed under "edited" were written by staff: leave them unless the instruction is about them.'}
Never remove or rewrite sections the instruction doesn't concern: adding a page adds content, it doesn't take any away (remove only when asked to shorten, cut or reorganize).
How to carry out common requests:
- Length ("shorten this to three ${unit}s", "expand into a six-${unit} packet", "add another ${unit} about …"): ${doc.category === 'one_pager' ? 'a one-pager stays one page; tighten or remove instead.' : 'set the new count with {"op":"pages","count":N}, then add or remove sections to match (about 2–4 sections per letter page, one per slide); the first section of a new page gets "pageBreak": true; when shortening, remove the least essential sections and tighten wording. The Studio then balances the pages.'}
- "Reorganize": move sections (and page breaks) into a clearer story order; hero first, call to action last.
- "Less crowded": remove or shorten the least essential text on that ${unit}, choose roomier variants, or use {"op":"style","style":{"spacing":"loose"}}.
- "More visually expressive": {"op":"theme","theme":{"direction":"bold"}} and photo-led variants; "more refined": direction "professional".
- "Like our existing Impact Report": {"op":"theme","theme":{"preset":"impact_report"}}.
- "Replace this photograph": set the photo field to another approved photo id ("I3") that isn't used yet.
- "More personal language": rewrite text fields in warm, direct, second-person language, keeping every fact.
Use only facts from the sources below or already in the document. Never invent figures, quotes, programs, partners, availability or outcomes. Quotes stay word for word.
${ACCURACY}

CURRENT DOCUMENT (with the ${unit} each section is on):
${JSON.stringify(compactDoc(doc, pageOf)).slice(0, 14000)}
${r ? photosInUse(doc, r) : ''}
${r ? block(r) : ''}

COMPONENTS:
${catalog()}

Reply with JSON only: {"summary": "<your reply to staff, one to three sentences: what you changed and why, or the answer to their question>", "ops": [ ... ]}
Operations: {"op":"set","section":"<id>","field":"title|body|subtitle|kicker|text|attribution|caption|action|intro|note|photo|items.<itemId>.<field>","value":"..."}, {"op":"items","section":"<id>","items":[{...}]}, {"op":"variant","section":"<id>","variant":"..."}, {"op":"style","section":"<id>","style":{"tone":"plain|tint|accent|dark","spacing":"tight|normal|loose","align":"left|center"}}${scope ? '' : ', {"op":"add","after":"<section id or null for the start>","section":{"type":"...","variant":"...","fields":{...},"sources":["..."],"pageBreak":false}}, {"op":"remove","section":"<id>"}, {"op":"move","section":"<id>","to":<index>}, {"op":"break","section":"<id>","on":true|false}, {"op":"pages","count":<n>}, {"op":"theme","theme":{"preset":"impact_report|editorial|bright|campaign"} or {"direction":"professional|signature|bold"} or {"accent":"...","heading":"bitter|anton|poppins","density":"airy|balanced|compact"}}'}. Photos: "photo":"I2".`;
}
/* which approved photo (I1, I2…) each section shows now, so "replace this photo" picks a different one */
function photosInUse(doc, r){
  const idOf = ref => { const i = (r.photos || []).findIndex(p => p.ref === ref); return i >= 0 ? 'I' + (i + 1) : 'a photo not in the list below'; };
  const lines = []; doc.sections.forEach(s => { const f = s.fields; if (f.photo && f.photo.ref) lines.push(s.id + ': ' + idOf(f.photo.ref)); if ((f.photos || []).length) lines.push(s.id + ': ' + f.photos.map(p => idOf(p.ref)).join(', ')); });
  return lines.length ? 'PHOTOS IN USE (section: photo): ' + lines.join('; ') + '\n' : '';
}
/* validate Claude's operations: scope, staff edits, quotes, programs and figures */
export function checkOps(raw, doc, scopeId, r){
  const ops = (raw && Array.isArray(raw.ops) ? raw.ops : []).slice(0, 40);
  const notes = [];
  const allowed = new Set(); Object.values(Object.assign({}, doc.sources, r ? r.sources : {})).forEach(s => numbersIn([s.excerpt, s.label].join(' ')).forEach(n => allowed.add(n)));
  doc.sections.forEach(s => textOf(s).forEach(([, t]) => numbersIn(t).forEach(n => allowed.add(n))));
  const photo = ref => { const m = String(ref || '').match(/^I(\d+)$/i); const p = m && r ? r.photos[+m[1] - 1] : null; return p ? {ref: p.ref, src: p.src, alt: p.alt, permission: p.permission} : null; };
  const progNames = r ? r.programs.map(p => norm(p.name)) : [];
  const quoteTexts = [].concat(r ? r.quotes.map(q => norm(q.text)) : [], doc.sections.filter(s => s.type === 'quote').map(s => norm(s.fields.text)));
  const badNum = t => numbersIn(t).filter(n => !allowed.has(n) && !(+n <= 12 && !/%/.test(n)) && !/^(19|20)\d\d$/.test(n));
  const good = [];
  ops.forEach(op => {
    if (!op || typeof op !== 'object') return;
    const fix = o => { if (o.fields) { if (o.fields.photo) o.fields.photo = photo(o.fields.photo); if (Array.isArray(o.fields.photos)) o.fields.photos = o.fields.photos.map(photo).filter(Boolean); } return o; };
    if (op.op === 'set' && /^photo/.test(op.field || '')) {
      op.value = photo(op.value) || op.value;
      /* "replace" that lands on the same photo: take the next approved photo the document doesn't use */
      const cur = (doc.sections.find(s => s.id === op.section) || {fields: {}}).fields.photo;
      if (r && cur && op.value && op.value.ref === cur.ref) { const inUse = new Set(doc.sections.flatMap(s => [s.fields.photo && s.fields.photo.ref].concat((s.fields.photos || []).map(p => p && p.ref))).filter(Boolean)); const alt = (r.photos || []).find(p => !inUse.has(p.ref)); if (alt) op.value = {ref: alt.ref, src: alt.src, alt: alt.alt, permission: alt.permission}; }
    }
    if (op.op === 'add' && op.section) { fix(op.section); op.section.ai = 'Added by Claude'; }
    const texts = op.op === 'set' ? [op.value] : op.op === 'items' ? (op.items || []).flatMap(it => Object.entries(it || {}).filter(([k]) => k !== 'value' && k !== 'id').map(([, v]) => v)) : op.op === 'add' && op.section ? Object.values(op.section.fields || {}).flatMap(v => Array.isArray(v) ? v.flatMap(it => it && typeof it === 'object' ? Object.values(it) : []) : [v]) : [];
    const bad = [...new Set(texts.filter(x => typeof x === 'string').flatMap(badNum))];
    if (bad.length) { notes.push('Skipped a change that added a figure not in the sources (' + bad.join(', ') + ').'); return; }
    const target = doc.sections.find(s => s.id === op.section);
    if (op.op === 'set' && target && target.type === 'quote' && op.field === 'text' && !quoteTexts.some(q => q.includes(norm(op.value).slice(0, 60)))) { notes.push('Skipped a change to a quotation: quotes stay word for word.'); return; }
    const progItems = op.op === 'items' && target && target.type === 'programs' ? op.items : op.op === 'add' && op.section && op.section.type === 'programs' ? (op.section.fields || {}).items : null;
    if (progItems && r) { const before = progItems.length; const keep = progItems.filter(it => progNames.some(n => norm(it.name).includes(n) || n.includes(norm(it.name)))); if (keep.length < before) notes.push('Left out ' + (before - keep.length) + ' item(s) that aren’t ABG programs on the website.'); if (op.op === 'items') op.items = keep; else op.section.fields.items = keep; }
    if (op.op === 'add' && op.section && op.section.type === 'stats' && r) { op.section.fields.items = (op.section.fields.items || []).filter(it => r.stats.some(s => norm(s.value) === norm(it.value)) || r.figures.some(f => !f.conflict && norm(f.value) === norm(it.value))); if (!op.section.fields.items.length) { notes.push('Skipped a statistics section with no figures from the sources.'); return; } }
    good.push(op);
  });
  const res = applyOps(doc, good, {scope: scopeId || null, protect: true});
  res.rejected.forEach(x => notes.push('Skipped a change (' + x.why + ').'));
  /* sections a change added with an unknown photo get an approved one (never an empty frame) */
  if (r && res.changes.some(c => c.op === 'add')) { const added = new Set(res.changes.filter(c => c.op === 'add').map(c => c.section)); const secs = res.doc.sections.filter(s => added.has(s.id)); fillPhotos(secs, Object.assign({}, r, {photos: (r.photos || []).filter(p => !res.doc.sections.some(s => (s.fields.photo && s.fields.photo.ref === p.ref) || (s.fields.photos || []).some(x => x && x.ref === p.ref)))}), notes); const keep = new Set(secs.map(s => s.id)); secs.forEach(sn => { const i = res.doc.sections.findIndex(s => s.id === sn.id); if (i >= 0) res.doc.sections[i] = sn; }); res.doc.sections = res.doc.sections.filter(s => !added.has(s.id) || keep.has(s.id)); }
  return {doc: res.doc, changes: res.changes, notes, summary: String((raw && raw.summary) || '').slice(0, 300)};
}
export function condensePrompt(doc, ids){
  const secs = doc.sections.filter(s => ids.includes(s.id));
  return `Shorten these sections of an Arts Bridging the Gap ${doc.category.replace('_', ' ')} by about a third so it fits its page limit. Keep every fact, figure, name and quotation exactly; cut only nonessential wording. Do not shorten quotations or fields listed as edited.
${JSON.stringify(compactDoc(Object.assign({}, doc, {sections: secs})).sections)}
Reply with JSON only: {"ops": [{"op":"set","section":"<id>","field":"<field or items.<itemId>.<field>>","value":"<shorter text>"}]}`;
}
export function longestSections(doc, n){
  return doc.sections.filter(s => !['quote', 'stats', 'chart', 'photo', 'collage'].includes(s.type)).map(s => ({s, len: textOf(s).reduce((a, [, t]) => a + t.length, 0)})).sort((a, b) => b.len - a.len).slice(0, n || 3).map(x => x.s.id);
}
/* a material made before the structured editor: rebuild an editable document from its saved content */
export function fromLegacy(m){
  const c = (m.composition || {}).content || {}; const cp = m.copy || {}; const cat = (m.brief || {}).category || 'one_pager';
  const secs = [{type: 'hero', variant: 'minimal', fields: {kicker: c.kicker || '', title: c.headline || m.title, subtitle: c.intro || cp.intro || cp.summary || ''}}];
  if ((c.stats || []).length) secs.push({type: 'stats', variant: 'row', fields: {title: 'Impact', items: c.stats.map(s => ({value: s.value, label: s.label}))}});
  (c.sections || []).forEach(s => secs.push({type: 'text', variant: 'one', fields: {title: s.title, body: s.body}}));
  if (c.story && c.story.body) secs.push({type: 'story', variant: 'stacked', fields: {title: c.story.title || 'Story', body: c.story.body}});
  (c.quotes || []).slice(0, 2).forEach(q => secs.push({type: 'quote', variant: 'pull', fields: {text: q.text, attribution: [q.speaker, q.descriptor].filter(Boolean).join(', ')}}));
  if (c.cta && c.cta.text) secs.push({type: 'cta', variant: 'box', fields: {title: c.cta.text, action: c.cta.url || ''}});
  return normalizeDoc({category: ['one_pager', 'impact_report', 'partnership_packet', 'slide_deck'].includes(cat) ? cat : 'one_pager', title: m.title, sections: secs, meta: {legacyFrom: m.id, notes: ['Rebuilt from a material made before the editor existed. Check it against the original.']}});
}
export { newId };

/* ---------- page count corrections ---------- */
/* too little content for the requested count: Claude adds sections for the missing pages (validated like any change) */
export function expandPrompt(doc, pageOf, n, missing, r, thin){
  const slides = doc.format === 'slide'; const unit = slides ? 'slide' : 'page';
  const ask = thin && thin.length ? `It has the right ${n} pages, but page${thin.length === 1 ? ' ' + thin[0] + ' is' : 's ' + thin.join(', ') + ' are'} only partly filled. Add one section to each of ${thin.length === 1 ? 'that page' : 'those pages'} (insert it after that page's last section, without "pageBreak"), with real content that fits the page's purpose: a photo feature, a testimonial, program detail, where ABG works, or a short text section from the sources.`
    : `It must have EXACTLY ${n} ${unit}s, but its content only fills about ${n - missing}. Add new sections so it fills ${n} ${unit}s, with ${missing} more ${unit}${missing === 1 ? '' : 's'} of real content.`;
  return `You are the designer of an Arts Bridging the Gap ${doc.category.replace('_', ' ')} for ${doc.audience || 'a general audience'}. ${ask}
${guideText(doc.category, n)}
Rules: each new ${unit} gets its own purpose that the document doesn't cover yet (for example a single program in depth, where ABG works now, a story or testimonial, photographs of the work, ways to get involved). Never repeat content already in the document. ${slides ? 'One section per slide.' : 'Mark the first section of each new page with "pageBreak": true; give each new page 2–3 sections.'} Keep the call to action last: add new sections before it. Use ONLY facts from the sources; never invent figures, quotes, programs, partners, prices or commitments. If the sources truly can't fill a ${unit}, use a photo feature or collage with approved photos rather than filler text.
${ACCURACY}

CURRENT DOCUMENT (with the ${unit} each section is on):
${JSON.stringify(compactDoc(doc, pageOf)).slice(0, 12000)}

${block(r)}

COMPONENTS:
${catalog()}

Reply with JSON only: {"summary": "<one sentence>", "ops": [{"op":"add","after":"<section id>","section":{"type":"...","variant":"...","fields":{...},"sources":["..."],"pageBreak":true}}]}. Photos: "photo":"I2".`;
}
/* the same, without Claude: sections built from ABG's own sources that the document doesn't use yet */
export function fillerSections(doc, r, missing){
  const used = new Set(); const usedPhotos = new Set(); const said = [];
  doc.sections.forEach(s => { (s.sources || []).forEach(id => used.add(id)); const f = s.fields; if (f.photo && f.photo.ref) usedPhotos.add(f.photo.ref); (f.photos || []).forEach(p => p && usedPhotos.add(p.ref)); textOf(s).forEach(([, t]) => said.push(norm(t))); });
  const allSaid = said.join(' ');
  /* a passage is new if the document doesn't already say its opening words */
  const isNew = t => { const k = norm(t).split(' ').slice(0, 12).join(' '); return k.length > 20 && !allSaid.includes(k); };
  const freePhotos = (r.photos || []).filter(p => !usedPhotos.has(p.ref));
  const ph = () => { const p = freePhotos.shift(); return p ? {ref: p.ref, src: p.src, alt: p.alt, permission: p.permission} : null; };
  const out = [];
  /* 1. website passages the document doesn't use yet, each paired with a photo when one is free */
  (r.passages || []).filter(p => !used.has(p.id) && p.text.length > 180 && isNew(p.text)).forEach(p => {
    const photo = ph(); const title = p.heading && p.heading.length < 70 ? p.heading : p.program || p.title;
    out.push(photo ? {type: 'photo', variant: out.length % 2 ? 'right' : 'left', fields: {photo, title, body: trimTo(p.text, 560)}, sources: [p.id]} : {type: 'text', variant: 'one', fields: {title, body: trimTo(p.text, 620)}, sources: [p.id]});
  });
  /* 2. testimonials not used yet */
  (r.quotes || []).filter(q => !used.has(q.id) && isNew(q.text)).slice(0, 2).forEach(q => out.splice(Math.min(out.length, 1 + out.length % 3), 0, {type: 'quote', variant: 'band', fields: {text: q.text, attribution: q.attribution}, sources: [q.id]}));
  /* 3. where ABG works now */
  if (!doc.sections.some(s => s.type === 'partners')) { const sites = [...new Set((r.programs || []).flatMap(p => (p.sites || []).filter(x => x.current).map(x => x.name)))].slice(0, 18); if (sites.length) out.push({type: 'partners', variant: 'columns', fields: {title: 'Where ABG artists work now', intro: 'Schools and organizations where ABG programs are currently in residence, as listed on the ABG website.', items: sites.map(nm => ({name: nm}))}, sources: (r.programs || []).filter(p => (p.sites || []).length).map(p => p.id)}); }
  /* 4. programs the document doesn't mention at all */
  (r.programs || []).filter(p => !used.has(p.id) && !allSaid.includes(norm(p.name))).forEach(p => out.push({type: 'programs', variant: 'feature', fields: {title: p.group === 'Special Initiatives' ? 'Special initiative' : 'Program spotlight', items: [programItem(p, doc.category)]}, sources: [p.id]}));
  /* 5. the year in pictures, with the photos still free */
  if (freePhotos.length >= 3) out.push({type: 'collage', variant: 'mosaic', fields: {photos: freePhotos.splice(0, 4).map(p => ({ref: p.ref, src: p.src, alt: p.alt, permission: 'approved'}))}});
  /* group them into pages: about two sections per letter page, one per slide */
  const per = doc.format === 'slide' ? 1 : 2;
  return out.slice(0, missing * per).map((x, i) => normalizeSection(Object.assign(x, {pageBreak: i % per === 0, ai: 'Added to reach the requested length, from ABG sources'})));
}
/* too much content for the requested count */
export function shrinkPrompt(doc, pageOf, n, have){
  const slides = doc.format === 'slide'; const unit = slides ? 'slide' : 'page';
  return `This Arts Bridging the Gap ${doc.category.replace('_', ' ')} must have EXACTLY ${n} ${unit}s but its content needs ${have}. Make it fit ${n} ${unit}s: ${slides ? 'remove or merge the least essential slides (one section per slide)' : 'tighten wording by up to a third in the wordiest sections, then remove or merge the least essential sections; move page breaks ("break" op) so each page keeps a clear purpose'}. Keep the hero first and the call to action last. Keep every fact, figure, name and quotation you keep exactly as it is; never add new facts. Do not shorten quotations or fields listed as edited.
CURRENT DOCUMENT (with the ${unit} each section is on):
${JSON.stringify(compactDoc(doc, pageOf)).slice(0, 14000)}
Reply with JSON only: {"summary": "<one sentence>", "ops": [ {"op":"set","section":"<id>","field":"<field or items.<itemId>.<field>>","value":"<shorter text>"}, {"op":"remove","section":"<id>"}, {"op":"break","section":"<id>","on":true|false} ]}`;
}

/* ---------- composing longer materials in two steps ----------
   One reply can't hold a whole long document (Claude's replies have a length limit), and one long reply is slow.
   So longer materials are planned first (every page: its purpose, its sections and its photos), then the pages are
   written in small groups at the same time, each group seeing the whole plan so nothing is repeated. */
export function planPrompt(r, guide){
  const b = r.brief; const n = pagesFor(b); const slides = b.category === 'slide_deck'; const unit = slides ? 'slide' : 'page';
  return composePrompt(r, guide).split('How to work:')[0] + `How to work: this step is ONLY the plan. Plan exactly ${n} ${unit}s. For each ${unit}: its purpose, the sections on it (type, variant, and in a few words what each says and which source ids it uses), and the approved photos it uses (each photo on one ${unit} only). ${slides ? 'One section per slide.' : 'Usually 2–4 sections per page, enough real content for the page.'} Start with a hero; end with a cta${b.category === 'partnership_packet' ? ' and a contact section' : ''}.

Reply with JSON only:
{"title": "<short working title>", "plan": [{"page": 1, "purpose": "...", "photos": ["I1"], "sections": [{"type": "hero", "variant": "...", "about": "...", "sources": ["W0"]}]}], "notes": ["<anything the request asked for that the sources don't support>"]}`;
}
export function pagesPrompt(r, guide, plan, pages){
  const b = r.brief; const slides = b.category === 'slide_deck'; const unit = slides ? 'slide' : 'page';
  return composePrompt(r, guide).split('How to work:')[0] + `THE PLAN for the whole ${b.category.replace('_', ' ')} (already decided; other ${unit}s are written separately, so don't repeat their content):
${plan.map(p => `${unit} ${p.page}: ${p.purpose}. Sections: ${(p.sections || []).map(s => s.type + (s.variant ? ' (' + s.variant + ')' : '') + (s.about ? ': ' + s.about : '')).join('; ')}${(p.photos || []).length ? '. Photos: ' + p.photos.join(', ') : ''}`).join('\n')}

Write ONLY ${unit}${pages.length === 1 ? '' : 's'} ${pages.join(', ')}, following the plan: the full fields of each planned section, written for this audience, with its source ids and only the photos planned for that ${unit}. Give each section its "page".

Reply with JSON only:
{"sections": [{"page": ${pages[0]}, "type": "...", "variant": "...", "fields": {...}, "sources": ["..."], "optional": false}]}`;
}
/* groups of pages written together: two letter pages or three slides per reply */
export function pageGroups(n, slides){ const per = slides ? 3 : 2; const out = []; for (let i = 1; i <= n; i += per) out.push(Array.from({length: Math.min(per, n - i + 1)}, (_, k) => i + k)); return out; }
