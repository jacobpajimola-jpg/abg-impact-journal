/* Material Builder document model (abg-doc/1).
 * A material is stored as structured, versioned data: document settings, a theme inside the brand rules, and an
 * ordered list of sections. Each section is one design component (hero, program grid, statistics, quote...) with a
 * layout variant, style options, its text and image fields, and the sources behind it. Pages are not stored: the
 * layout engine paginates the sections every time, so the same document always renders the same way in the
 * editor, the PDF and the PowerPoint. Pure functions, no React. */

export const SCHEMA = 'abg-doc/1';

/* field kinds: line (one line), para (paragraphs), photo, list of items with their own fields */
export const TYPES = {
  hero:     {label: 'Hero', group: 'Opening', fields: {kicker: 'line', title: 'title', subtitle: 'para', photo: 'photo'}, variants: ['band', 'photo', 'split', 'minimal', 'poster'], factual: false},
  intro:    {label: 'Editorial introduction', group: 'Text', fields: {title: 'line', body: 'para'}, variants: ['lede', 'columns'], factual: false},
  text:     {label: 'Text section', group: 'Text', fields: {title: 'line', body: 'para'}, variants: ['one', 'two', 'sidebar'], factual: false},
  programs: {label: 'Programs', group: 'Organization', fields: {title: 'line', intro: 'para', items: {name: 'line', body: 'para', meta: 'line'}}, variants: ['grid', 'list', 'feature', 'cards'], factual: true},
  stats:    {label: 'Impact statistics', group: 'Impact', fields: {title: 'line', items: {value: 'stat', label: 'line', note: 'line'}, note: 'line'}, variants: ['row', 'table', 'feature', 'cards', 'big'], factual: true},
  chart:    {label: 'Data visualization', group: 'Impact', fields: {title: 'line', items: {value: 'stat', label: 'line'}, note: 'line'}, variants: ['bars'], factual: true},
  photo:    {label: 'Photo feature', group: 'Media', fields: {photo: 'photo', title: 'line', body: 'para', caption: 'line'}, variants: ['full', 'left', 'right'], factual: false},
  collage:  {label: 'Photo collage', group: 'Media', fields: {photos: 'photos', caption: 'line'}, variants: ['grid', 'mosaic', 'strip'], factual: false},
  quote:    {label: 'Testimonial', group: 'Stories', fields: {text: 'para', attribution: 'line'}, variants: ['pull', 'band', 'large'], factual: true},
  story:    {label: 'Story', group: 'Stories', fields: {title: 'line', body: 'para', photo: 'photo', attribution: 'line'}, variants: ['side', 'stacked'], factual: true},
  partners: {label: 'Partnerships', group: 'Organization', fields: {title: 'line', intro: 'para', items: {name: 'line'}}, variants: ['columns', 'inline'], factual: true},
  timeline: {label: 'Timeline', group: 'Organization', fields: {title: 'line', items: {when: 'line', title: 'line', body: 'para'}}, variants: ['vertical', 'horizontal'], factual: true},
  steps:    {label: 'Steps', group: 'Action', fields: {title: 'line', items: {title: 'line', body: 'para'}}, variants: ['numbered', 'row'], factual: false},
  cta:      {label: 'Call to action', group: 'Action', fields: {title: 'line', body: 'para', action: 'line'}, variants: ['band', 'box', 'statement'], factual: false},
  contact:  {label: 'Contact', group: 'Action', fields: {title: 'line', body: 'para'}, variants: ['panel', 'line'], factual: false},
  sources:  {label: 'Source notes', group: 'Text', fields: {body: 'para'}, variants: ['notes'], factual: false},
};
export const VARIANT_LABELS = {band: 'Color band', photo: 'Full photo', split: 'Split with photo', minimal: 'Minimal', lede: 'Large lede', columns: 'Two columns', one: 'One column', two: 'Two columns',
  grid: 'Grid', list: 'List', feature: 'Featured', row: 'Row', table: 'Table', bars: 'Bar chart', full: 'Full width', left: 'Photo left', right: 'Photo right', mosaic: 'Mosaic', strip: 'Photo strip', pull: 'Pull quote',
  side: 'Photo beside', stacked: 'Photo above', inline: 'Inline', vertical: 'Vertical', horizontal: 'Horizontal', numbered: 'Numbered list', box: 'Boxed', panel: 'Panel', line: 'Single line', notes: 'Notes', poster: 'Poster headline', sidebar: 'Heading beside text', cards: 'Cards', big: 'Big numbers', large: 'Statement quote', statement: 'Statement with details'};

/* brand-limited style choices */
export const ACCENTS = {blue: ['#3AAFDF', '#1A76A3', '#E4F2FA'], turquoise: ['#15D8AA', '#0A7F64', '#E3F8F1'], purple: ['#A74A9B', '#8A3880', '#F4E9F3'], orange: ['#F5A239', '#9A5708', '#FDF0DC'], pink: ['#F05DE7', '#B02BA6', '#FBE3F8'], plum: ['#945C8D', '#6E3F68', '#F2E9F0'],
  /* ABG campaign palette (Giving Tuesday reference): [color, darker shade that reads as text, soft tint] */
  mint: ['#83CFAD', '#2E7D5B', '#E6F5EE'], sky: ['#49BFEA', '#1A76A3', '#E2F4FC'], rose: ['#EC94C6', '#A23E7A', '#FBE8F3'], mauve: ['#C398A6', '#7E5160', '#F4EBEE'], grape: ['#422174', '#422174', '#ECE6F4']};
export const PAPERS = {white: '#FFFFFF', cream: '#FFFCE8', warm: '#FFF6EC', peach: '#F3D8BB', mint: '#E6F5EE'};
export const INKS = {black: '#1C1A22', grape: '#422174'};
/* ABG's full palette (v1.4), used by documents whose theme.palette is 'x' (everything made since); the same keys,
   so every control and every stored theme keeps working. Earlier documents keep the tables above. */
export const ACCENTS_X = {blue: ['#35ACD4', '#14708F', '#E1F3FA'], turquoise: ['#13CFA5', '#087A60', '#DDF8F0'], purple: ['#A34798', '#8A3880', '#F4E6F2'], orange: ['#F5A238', '#8F5207', '#FEEDD6'], pink: ['#E950DB', '#A3209A', '#FCE3FA'], plum: ['#A34798', '#8A3880', '#F4E6F2'],
  mint: ['#ACE8CB', '#2E7D5B', '#E9F8F0'], sky: ['#35ACD4', '#14708F', '#E1F3FA'], rose: ['#E950DB', '#A3209A', '#FCE3FA'], mauve: ['#A34798', '#8A3880', '#F4E6F2'], grape: ['#48216E', '#48216E', '#ECE5F4']};
export const PAPERS_X = {white: '#FFFFFF', cream: '#FCFBE8', warm: '#FCFBE8', peach: '#FFD3AA', mint: '#ACE8CB'};
export const INKS_X = {black: '#191919', grape: '#48216E'};
export function paletteOf(theme){ return theme && theme.palette === 'x' ? {ACCENTS: ACCENTS_X, PAPERS: PAPERS_X, INKS: INKS_X} : {ACCENTS, PAPERS, INKS}; }
export { DIRECTIONS, DIRECTION_THEMES, DEFAULT_DIRECTION } from './art.js';
import { DIRECTIONS, DIRECTION_THEMES as DTHEMES } from './art.js';
export const HEADINGS = {bitter: 'Bitter (Impact Report)', anton: 'Anton (Editorial)', poppins: 'Poppins (ABG campaign)'};
export const DENSITIES = ['airy', 'balanced', 'compact', 'tight'];
export const TONES = ['plain', 'tint', 'accent', 'dark'];
/* design references: the Impact Report typography is the foundation; the others are established ABG looks */
export const PRESETS = {
  impact_report: {label: 'Like our Impact Report', theme: {accent: 'blue', stat: 'orange', paper: 'white', heading: 'bitter', density: 'balanced'}},
  editorial: {label: 'Editorial (LAUSD deck)', theme: {accent: 'plum', stat: 'plum', paper: 'cream', heading: 'anton', density: 'balanced'}},
  bright: {label: 'Bright and warm', theme: {accent: 'turquoise', stat: 'orange', paper: 'white', heading: 'bitter', density: 'airy'}},
  campaign: {label: 'ABG campaign (Giving Tuesday)', theme: {accent: 'mint', stat: 'grape', paper: 'peach', heading: 'poppins', ink: 'grape', density: 'balanced', direction: 'signature'}},
};
export const CATEGORY_RULES = {
  one_pager: {format: 'letter', maxPages: 1, allowMore: false, label: 'One-Pager'},
  impact_report: {format: 'letter', maxPages: 4, allowMore: true, label: 'Impact Report'},
  partnership_packet: {format: 'letter', maxPages: 4, allowMore: true, label: 'Partnership Packet'},
  slide_deck: {format: 'slide', maxPages: 12, allowMore: true, label: 'Slide Deck'},
};
/* how each source class may be used (shown to administrators beside every block) */
export const SOURCE_CLASSES = {
  verified: 'Verified fact',
  internal: 'Internal data (Impact Journal)',
  public: 'Public ABG information (website)',
  historical: 'Historical information',
  external: 'External research, attributed',
  style: 'Style reference only',
  unverified: 'Unverified claim',
  user: 'Written or edited by staff',
};

const LIMITS = {line: 160, title: 140, para: 1600, stat: 24};
let counter = 0;
export const newId = p => (p || 'x') + '-' + Date.now().toString(36).slice(-4) + (++counter).toString(36) + Math.random().toString(36).slice(2, 5);
const str = (v, max) => String(v == null ? '' : v).replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max || 2000);
export const clone = x => JSON.parse(JSON.stringify(x));

function cleanPhoto(p){
  if (!p || typeof p !== 'object') return null;
  if (!p.src && !p.ref) return null;
  return {ref: str(p.ref, 300), src: p.src && typeof p.src === 'object' ? {bucket: str(p.src.bucket, 40), path: str(p.src.path, 400)} : str(p.src, 600), alt: str(p.alt, 200), focus: p.focus && typeof p.focus === 'object' ? {x: +p.focus.x || 0.5, y: +p.focus.y || 0.4} : {x: 0.5, y: 0.4}, credit: str(p.credit, 120), permission: ['approved', 'review'].includes(p.permission) ? p.permission : 'approved', w: +p.w || 0, h: +p.h || 0};
}
function cleanFields(type, f){
  const spec = (TYPES[type] || {}).fields || {}; const out = {}; const src = f || {};
  for (const [k, kind] of Object.entries(spec)) {
    if (kind === 'photo') { const p = cleanPhoto(src[k]); if (p) out[k] = p; continue; }
    if (kind === 'photos') { out[k] = (Array.isArray(src[k]) ? src[k] : []).map(cleanPhoto).filter(Boolean).slice(0, 4); continue; }
    if (typeof kind === 'object') {
      out[k] = (Array.isArray(src[k]) ? src[k] : []).slice(0, 12).map(it => { const o = {id: str(it && it.id, 40) || newId('it')}; for (const [ik, ikind] of Object.entries(kind)) o[ik] = str(it && it[ik], LIMITS[ikind] || 400); if (it && Array.isArray(it.sources)) o.sources = it.sources.map(s => str(s, 40)).filter(Boolean); return o; })
        .filter(it => Object.keys(kind).some(ik => it[ik]));
      continue;
    }
    if (src[k] != null && src[k] !== '') out[k] = str(src[k], LIMITS[kind] || 400);
  }
  return out;
}
export function normalizeSection(s){
  const type = TYPES[s && s.type] ? s.type : 'text';
  const t = TYPES[type];
  const st = (s && s.style) || {};
  return {
    id: str(s && s.id, 40) || newId(type),
    type,
    variant: t.variants.includes(s && s.variant) ? s.variant : t.variants[0],
    style: {tone: TONES.includes(st.tone) ? st.tone : 'plain', spacing: ['tight', 'normal', 'loose'].includes(st.spacing) ? st.spacing : 'normal', align: st.align === 'center' ? 'center' : 'left'},
    fields: cleanFields(type, s && s.fields),
    sources: (Array.isArray(s && s.sources) ? s.sources : []).map(x => str(x, 40)).filter(Boolean),
    edited: s && s.edited && typeof s.edited === 'object' ? Object.fromEntries(Object.entries(s.edited).filter(([, v]) => v).map(([k]) => [k, true])) : {},
    optional: !!(s && s.optional), pageBreak: !!(s && s.pageBreak),
    ai: s && s.ai ? str(s.ai, 300) : undefined,
  };
}
export function normalizeDoc(d){
  const x = d || {};
  const cat = CATEGORY_RULES[x.category] ? x.category : 'one_pager';
  const rule = CATEGORY_RULES[cat];
  const th = Object.assign({}, x.theme && PRESETS[x.theme.preset] ? PRESETS[x.theme.preset].theme : {}, x.theme || {});
  const base = PRESETS.impact_report.theme;
  const sources = {};
  Object.values(x.sources || {}).forEach(s => { if (s && s.id) sources[str(s.id, 40)] = {id: str(s.id, 40), kind: str(s.kind, 20) || 'website', cls: SOURCE_CLASSES[s.cls] ? s.cls : 'public', label: str(s.label, 300), url: str(s.url, 500), page: str(s.page, 200), excerpt: str(s.excerpt, 600), retrievedAt: str(s.retrievedAt, 40), period: str(s.period, 80), scope: str(s.scope, 200), conflict: str(s.conflict, 300), ref: str(s.ref, 120), ...(s.kind === 'web' ? {publisher: str(s.publisher, 120), date: str(s.date, 40), quote: str(s.quote, 300), finding: str(s.finding, 400), verified: !!s.verified} : {})}; });
  return {
    schema: SCHEMA,
    id: str(x.id, 60) || newId('doc'),
    category: cat,
    format: rule.format,
    title: str(x.title, 200) || rule.label,
    audience: str(x.audience, 200), audienceId: str(x.audienceId, 40), purpose: str(x.purpose, 400), tone: str(x.tone, 120), request: str(x.request, 2000),
    theme: {accent: ACCENTS[th.accent] ? th.accent : base.accent, stat: ACCENTS[th.stat] ? th.stat : base.stat, paper: PAPERS[th.paper] ? th.paper : base.paper, heading: HEADINGS[th.heading] ? th.heading : base.heading, density: DENSITIES.includes(th.density) ? th.density : base.density, preset: PRESETS[th.preset] ? th.preset : undefined, ink: INKS[th.ink] ? th.ink : 'black', direction: DIRECTIONS[th.direction] ? th.direction : undefined, palette: th.palette === 'x' ? 'x' : undefined},
    /* pages: the exact page (or slide) count staff asked for, 0 when the Studio decides; maxPages is the limit */
    settings: {pages: cat === 'one_pager' ? 1 : Math.max(0, Math.min(rule.format === 'slide' ? 30 : 12, Math.round(+((x.settings || {}).pages) || 0))), maxPages: Math.max(1, Math.min(rule.format === 'slide' ? 30 : 12, +((x.settings || {}).maxPages) || rule.maxPages)), allowMore: cat === 'one_pager' ? !!((x.settings || {}).allowMore) : ((x.settings || {}).allowMore !== false), logoCorner: ['right', 'left'].includes((x.settings || {}).logoCorner) ? x.settings.logoCorner : 'right'},
    sections: (Array.isArray(x.sections) ? x.sections : []).slice(0, 40).map(normalizeSection),
    sources,
    meta: Object.assign({}, x.meta || {}),
  };
}

/* ---------- reading and writing fields by path: "title", "items.<itemId>.body", "photo", "photos.1" ---------- */
export function getField(sec, path){
  const [k, a, b] = String(path).split('.');
  const v = sec.fields[k];
  if (a == null) return v;
  if (Array.isArray(v)) { const it = /^\d+$/.test(a) && !v.some(x => x && x.id === a) ? v[+a] : v.find(x => x && x.id === a); return b == null ? it : it && it[b]; }
  return undefined;
}
export function fieldKind(type, path){
  const [k, , b] = String(path).split('.');
  const kind = ((TYPES[type] || {}).fields || {})[k];
  if (typeof kind === 'object') return b ? kind[b] : 'item';
  return kind;
}
export function setField(sec, path, value){
  const [k, a, b] = String(path).split('.');
  const kind = fieldKind(sec.type, path);
  const v = kind === 'photo' ? cleanPhoto(value) : kind === 'photos' ? value : typeof value === 'string' ? str(value, LIMITS[kind] || 1600) : value;
  if (a == null) { if (v == null || v === '') delete sec.fields[k]; else sec.fields[k] = v; return; }
  const list = sec.fields[k]; if (!Array.isArray(list)) return;
  if (kind === 'photo' || ((TYPES[sec.type] || {}).fields || {})[k] === 'photos') { list[+a] = cleanPhoto(value); sec.fields[k] = list.filter(Boolean); return; }
  const it = list.find(x => x && x.id === a); if (!it) return;
  if (b == null) Object.assign(it, value); else it[b] = v;
}

/* ---------- operations: the only way the editor and the AI change a document ---------- */
/* op: {op:'set', section, field, value} | {op:'items', section, field?, items} | {op:'add', after, section}
 *     {op:'remove', section} | {op:'move', section, to} | {op:'duplicate', section} | {op:'variant', section, variant}
 *     {op:'style', section, style} | {op:'theme', theme} | {op:'settings', settings} | {op:'title', value}
 *     {op:'sources', section, sources} | {op:'source', source} | {op:'break', section, on} | {op:'pages', count}
 * opts.scope: a section id; the AI may then change only that section. opts.protect: don't overwrite staff edits.
 * opts.by: 'user' marks changed fields as edited by staff. */
export function applyOps(doc0, ops, opts){
  const o = opts || {};
  const doc = clone(doc0); const changes = []; const rejected = [];
  const find = id => doc.sections.findIndex(s => s.id === id);
  const label = s => (s && (s.fields.title || s.fields.name || s.fields.text || '').slice(0, 50)) || (s && TYPES[s.type] ? TYPES[s.type].label : 'Section');
  const reject = (op, why) => rejected.push({op, why});
  for (const op of (Array.isArray(ops) ? ops : [])) {
    if (!op || typeof op !== 'object') continue;
    const i = op.section != null ? find(op.section) : -1;
    const sec = i >= 0 ? doc.sections[i] : null;
    const inScope = !o.scope || op.section === o.scope;
    switch (op.op) {
      case 'set': {
        if (!sec) { reject(op, 'unknown section'); break; }
        if (!inScope) { reject(op, 'outside the selected section'); break; }
        const kind = fieldKind(sec.type, op.field);
        if (!kind) { reject(op, 'unknown field ' + op.field); break; }
        const top = String(op.field).split('.')[0];
        if (o.protect && sec.edited[op.field] && !o.scope) { reject(op, 'staff edited this text'); break; }
        const before = getField(sec, op.field);
        setField(sec, op.field, op.value);
        if (o.by === 'user') sec.edited[op.field] = true;
        changes.push({op: 'set', section: sec.id, field: op.field, before, after: getField(sec, op.field), label: label(sec) + ' · ' + top});
        break;
      }
      case 'items': {
        if (!sec) { reject(op, 'unknown section'); break; }
        if (!inScope) { reject(op, 'outside the selected section'); break; }
        const f = op.field || 'items'; const spec = (TYPES[sec.type].fields || {})[f];
        if (typeof spec !== 'object' && spec !== 'photos') { reject(op, 'no list here'); break; }
        if (o.protect && !o.scope && Object.keys(sec.edited).some(k => k === f || k.startsWith(f + '.'))) { reject(op, 'staff edited this list'); break; }
        const before = clone(sec.fields[f] || []);
        sec.fields[f] = cleanFields(sec.type, {[f]: op.items})[f];
        if (o.by === 'user') sec.edited[f] = true;
        changes.push({op: 'items', section: sec.id, field: f, before, after: sec.fields[f], label: label(sec) + ' · list'});
        break;
      }
      case 'add': {
        if (o.scope) { reject(op, 'adding sections needs a document-wide change'); break; }
        const ns = normalizeSection(op.section);
        if (doc.sections.some(s => s.id === ns.id)) ns.id = newId(ns.type);
        if (o.by === 'user') Object.keys(ns.fields).forEach(k => { ns.edited[k] = true; });
        const at = op.after === null || op.after === '__start' ? 0 : op.after != null && find(op.after) >= 0 ? find(op.after) + 1 : doc.sections.length;
        doc.sections.splice(at, 0, ns);
        changes.push({op: 'add', section: ns.id, label: 'Added ' + TYPES[ns.type].label.toLowerCase() + (ns.fields.title ? ': ' + ns.fields.title.slice(0, 40) : '')});
        break;
      }
      case 'remove': {
        if (!sec) { reject(op, 'unknown section'); break; }
        if (o.scope && !inScope) { reject(op, 'outside the selected section'); break; }
        doc.sections.splice(i, 1);
        changes.push({op: 'remove', section: sec.id, removed: sec, index: i, label: 'Removed ' + TYPES[sec.type].label.toLowerCase() + (sec.fields.title ? ': ' + sec.fields.title.slice(0, 40) : '')});
        break;
      }
      case 'move': {
        if (!sec) { reject(op, 'unknown section'); break; }
        if (o.scope) { reject(op, 'moving needs a document-wide change'); break; }
        const to = Math.max(0, Math.min(doc.sections.length - 1, +op.to));
        doc.sections.splice(i, 1); doc.sections.splice(to, 0, sec);
        changes.push({op: 'move', section: sec.id, from: i, to, label: 'Moved ' + label(sec)});
        break;
      }
      case 'duplicate': {
        if (!sec) { reject(op, 'unknown section'); break; }
        const copy = clone(sec); copy.id = newId(sec.type); Object.values(copy.fields).forEach(v => { if (Array.isArray(v)) v.forEach(it => { if (it && it.id) it.id = newId('it'); }); });
        doc.sections.splice(i + 1, 0, copy);
        changes.push({op: 'duplicate', section: copy.id, label: 'Duplicated ' + label(sec)});
        break;
      }
      case 'variant': {
        if (!sec) { reject(op, 'unknown section'); break; }
        if (!inScope) { reject(op, 'outside the selected section'); break; }
        if (!TYPES[sec.type].variants.includes(op.variant)) { reject(op, 'unknown layout ' + op.variant); break; }
        const before = sec.variant; sec.variant = op.variant; if (o.by === 'user') sec.edited.__variant = true;
        changes.push({op: 'variant', section: sec.id, before, after: op.variant, label: label(sec) + ' · layout ' + (VARIANT_LABELS[op.variant] || op.variant)});
        break;
      }
      case 'style': {
        if (!sec) { reject(op, 'unknown section'); break; }
        if (!inScope) { reject(op, 'outside the selected section'); break; }
        const before = clone(sec.style); sec.style = normalizeSection(Object.assign({}, sec, {style: Object.assign({}, sec.style, op.style || {})})).style;
        changes.push({op: 'style', section: sec.id, before, after: sec.style, label: label(sec) + ' · style'});
        break;
      }
      case 'theme': {
        if (o.scope) { reject(op, 'the theme is document-wide'); break; }
        const before = clone(doc.theme);
        const preset = op.theme && PRESETS[op.theme.preset] ? PRESETS[op.theme.preset].theme : {};
        /* a creative direction brings its whole look (paper, type, colors), unless the op sets those too */
        const look = op.theme && op.theme.direction && DTHEMES[op.theme.direction] && !op.theme.preset ? Object.assign({}, DTHEMES[op.theme.direction], {preset: undefined}) : {};
        const merged = Object.assign({}, doc.theme, look, preset, op.theme || {});
        /* a design reference (preset) without a creative direction is that reference's own look */
        if (op.theme && PRESETS[op.theme.preset] && !PRESETS[op.theme.preset].theme.direction && !op.theme.direction) merged.direction = undefined;
        doc.theme = normalizeDoc({theme: merged}).theme;
        changes.push({op: 'theme', before, after: doc.theme, label: 'Design: ' + (op.theme && PRESETS[op.theme.preset] ? PRESETS[op.theme.preset].label : 'colors and type')});
        break;
      }
      case 'settings': {
        if (o.scope) { reject(op, 'settings are document-wide'); break; }
        const before = clone(doc.settings);
        doc.settings = normalizeDoc({category: doc.category, settings: Object.assign({}, doc.settings, op.settings || {})}).settings;
        changes.push({op: 'settings', before, after: doc.settings, label: 'Page settings'});
        break;
      }
      case 'break': {
        /* start this section on a new page (or not) */
        if (!sec) { reject(op, 'unknown section'); break; }
        if (o.scope) { reject(op, 'page structure is document-wide'); break; }
        const before = sec.pageBreak; sec.pageBreak = !!op.on;
        if (before !== sec.pageBreak) changes.push({op: 'break', section: sec.id, before, after: sec.pageBreak, label: (sec.pageBreak ? 'New page at ' : 'No page break before ') + label(sec)});
        break;
      }
      case 'pages': {
        /* the document's page (slide) count */
        if (o.scope) { reject(op, 'the page count is document-wide'); break; }
        if (doc.category === 'one_pager') { reject(op, 'a one-pager stays one page'); break; }
        const n = Math.max(1, Math.min(doc.format === 'slide' ? 30 : 12, Math.round(+op.count || 0)));
        if (!n) { reject(op, 'no page count'); break; }
        const before = clone(doc.settings); doc.settings.pages = n; doc.settings.maxPages = n;
        changes.push({op: 'pages', before, after: clone(doc.settings), label: (doc.format === 'slide' ? 'Slides: ' : 'Pages: ') + n});
        break;
      }
      case 'title': { const before = doc.title; doc.title = str(op.value, 200) || doc.title; changes.push({op: 'title', before, after: doc.title, label: 'Title'}); break; }
      case 'sources': {
        if (!sec) { reject(op, 'unknown section'); break; }
        const before = sec.sources.slice(); sec.sources = (op.sources || []).map(s => str(s, 40)).filter(id => doc.sources[id]);
        changes.push({op: 'sources', section: sec.id, before, after: sec.sources, label: label(sec) + ' · sources'});
        break;
      }
      case 'source': { const s = normalizeDoc({sources: {a: op.source}}).sources; Object.assign(doc.sources, s); break; }
      default: reject(op, 'unknown operation');
    }
  }
  return {doc, changes, rejected};
}

/* ---------- history: undo/redo stacks of whole documents (documents are small) ---------- */
export function createHistory(limit){
  const max = limit || 80;
  return {
    past: [], future: [],
    push(prev, label){ this.past.push({doc: prev, label: label || ''}); if (this.past.length > max) this.past.shift(); this.future = []; },
    undo(cur){ const p = this.past.pop(); if (!p) return null; this.future.push({doc: cur, label: p.label}); return p; },
    redo(cur){ const f = this.future.pop(); if (!f) return null; this.past.push({doc: cur, label: f.label}); return f; },
  };
}

/* every number written in a document's text (for source checks) */
export function textOf(sec){
  const out = [];
  const walk = (v, path) => { if (typeof v === 'string') out.push([path, v]); else if (Array.isArray(v)) v.forEach((it, i) => { if (it && typeof it === 'object' && !it.src) Object.entries(it).forEach(([k, x]) => { if (k !== 'id' && k !== 'sources') walk(x, path + '.' + (it.id || i) + '.' + k); }); }); };
  Object.entries(sec.fields || {}).forEach(([k, v]) => { if (k === 'photo' || k === 'photos') return; walk(v, k); });
  return out;
}
export function summarizeDoc(doc){
  return doc.sections.map(s => TYPES[s.type].label + (s.fields.title ? ': ' + s.fields.title : '')).join(' · ');
}
/* a compact copy for prompts: ids, types, variants and text (no image bytes) */
export function compactDoc(doc, pageOf){
  return {category: doc.category, title: doc.title, audience: doc.audience, theme: doc.theme, pages: doc.settings.pages || null, sections: doc.sections.map(s => ({id: s.id, type: s.type, variant: s.variant, page: pageOf && pageOf[s.id] ? pageOf[s.id] : undefined, pageBreak: s.pageBreak || undefined, sources: s.sources, edited: Object.keys(s.edited || {}), fields: Object.fromEntries(Object.entries(s.fields).map(([k, v]) => [k, k === 'photo' ? (v && v.alt ? '[photo: ' + v.alt + ']' : '[photo]') : k === 'photos' ? '[' + v.length + ' photos]' : v]))}))};
}
