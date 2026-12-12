/* The four foundational material types. The type sets the format and design system; the audience and purpose set the
 * content. Every older, audience-specific material type and Material Builder kind maps onto one of these four, keeping
 * its audience and purpose as metadata. Anything that doesn't clearly fit is kept as it is and flagged for review. */

export const CATEGORIES = [
  {id: 'impact_report', label: 'Impact Report', plural: 'Impact Reports', short: 'Report', icon: 'bars', tone: 'turquoise', accent: '#15D8AA', accentInk: '#0A7F64', tint: '#E6F7F1',
    format: 'letter', unit: 'page', lengths: [1, 2, 3, 4, 6, 8], defaultLength: 4, maxLength: 12,
    description: 'Communicate program outcomes, stories, and measurable impact.', formatLabel: 'Multipage document',
    exports: ['pdf', 'png', 'pptx']},
  {id: 'partnership_packet', label: 'Partnership Packet', plural: 'Partnership Packets', short: 'Packet', icon: 'handshake', tone: 'purple', accent: '#A74A9B', accentInk: '#8A3880', tint: '#F4E9F3',
    format: 'letter', unit: 'page', lengths: [2, 3, 4, 6, 8], defaultLength: 4, maxLength: 12,
    description: 'Introduce ABG and develop meaningful partnership opportunities.', formatLabel: 'Multipage document',
    exports: ['pdf', 'png', 'pptx']},
  {id: 'slide_deck', label: 'Slide Deck', plural: 'Slide Decks', short: 'Slides', icon: 'present', tone: 'blue', accent: '#3AAFDF', accentInk: '#1A76A3', tint: '#E4F2FA',
    format: 'slide', unit: 'slide', lengths: [4, 6, 8, 10, 12, 16], defaultLength: 8, maxLength: 24,
    description: "Present ABG's work through compelling visual presentations.", formatLabel: '16:9 presentation',
    exports: ['pptx', 'pdf', 'png']},
  {id: 'one_pager', label: 'One-Pager', plural: 'One-Pagers', short: 'One-Pager', icon: 'page', tone: 'orange', accent: '#F5A239', accentInk: '#9A5708', tint: '#FDF1DF',
    format: 'letter', unit: 'page', lengths: [1], defaultLength: 1, maxLength: 1,
    description: 'Create concise, visually engaging informational materials.', formatLabel: 'Single-page document',
    exports: ['pdf', 'png', 'pptx']},
];
export const catById = id => CATEGORIES.find(c => c.id === id) || null;

/* audiences are content parameters and search metadata, never template folders; staff may also describe one in words */
export const AUDIENCES = [
  {id: 'individual_donors', label: 'Individual donors', group: 'donors', direction: 'donor', tone: 'warm, personal and grateful; one clear way to give', emphasis: ['stories', 'highlights', 'closing']},
  {id: 'major_donors', label: 'Major donors', group: 'donors', direction: 'donor', tone: 'personal, credible and specific about what support makes possible', emphasis: ['stories', 'highlights', 'outcomes', 'closing']},
  {id: 'foundations', label: 'Foundations and grant funders', group: 'donors', direction: 'donor', tone: 'professional, credible and evidence-led; measurable outcomes and alignment with funding priorities', emphasis: ['executive_summary', 'outcomes', 'stats_summary', 'data_viz', 'highlights']},
  {id: 'corporate', label: 'Corporate partners', group: 'corporate', direction: 'editorial', tone: 'confident and concrete about partnership value, visibility and community benefit', emphasis: ['opportunities', 'benefits', 'projects', 'impact', 'process']},
  {id: 'schools', label: 'Schools and teachers', group: 'schools', direction: 'editorial', tone: 'clear and practical; student outcomes, school engagement and educational benefits', emphasis: ['outcomes', 'projects', 'stories', 'offerings', 'process']},
  {id: 'community', label: 'Community councils', group: 'community', direction: 'promo', tone: 'neighborly and specific to place; community impact and local projects', emphasis: ['projects', 'impact', 'partnerships', 'highlights']},
  {id: 'artists', label: 'Artists and volunteers', group: 'artists', direction: 'story', tone: 'inviting and creative; what it is like to make work with ABG', emphasis: ['offerings', 'testimonials', 'process', 'stories']},
  {id: 'general', label: 'General audiences', group: 'general', direction: 'promo', tone: 'welcoming and clear for people new to ABG', emphasis: ['mission', 'highlights', 'stories']},
];
export const audById = id => AUDIENCES.find(a => a.id === id) || null;
/* the Studio's older audience ids */
const OLD_AUD = {donors: 'individual_donors', schools: 'schools', corporate: 'corporate', community: 'community', artists: 'artists', general: 'general'};
export const normAudience = id => audById(id) ? id : OLD_AUD[id] || 'general';
export function audienceFromText(t){
  const s = String(t || '').toLowerCase();
  if (/foundation|grant|funder/.test(s)) return 'foundations';
  if (/major (gift|donor)|major donors?/.test(s)) return 'major_donors';
  if (/donor|giv(e|ing)|supporter/.test(s)) return 'individual_donors';
  if (/council|neighbo/.test(s)) return 'community';
  if (/(?<!after[- ])school|teacher|principal|lausd|district|administrator|educator/.test(s)) return 'schools';
  if (/corporat|company|business|sponsor|brand partner/.test(s)) return 'corporate';
  if (/community/.test(s)) return 'community';
  if (/artist|volunteer/.test(s)) return 'artists';
  return '';
}

/* older Material Builder kinds → category (social graphics are not one of the four: kept and flagged) */
export const KIND_CATEGORY = {donor_summary: 'impact_report', impact_report: 'impact_report', fundraising: 'one_pager', flyer: 'one_pager', overview: 'one_pager', spotlight: 'one_pager', proposal: 'partnership_packet', portfolio: 'slide_deck', presentation: 'slide_deck'};
export function categoryOfCreative(x){
  const b = (x && x.brief) || {};
  if (catById(b.category)) return b.category;
  if (catById(b.kind)) return b.kind;
  return KIND_CATEGORY[b.kind] || null;
}
/* older template-based material types → category, by name (the database also stores the mapping once migrated) */
const TYPE_RULES = [
  [/thank[- ]you/i, null],
  [/presentation|deck|slides/i, 'slide_deck'],
  [/proposal|packet|partnership overview|sponsorship/i, 'partnership_packet'],
  [/one[- ]pager|overview|flyer|appeal|student impact summary/i, 'one_pager'],
  [/report|impact summary|giving summary|renewal summary/i, 'impact_report'],
];
export function categoryOfTypeName(name){
  for (const [re, cat] of TYPE_RULES) if (re.test(String(name || ''))) return cat;
  return null;
}
export function categoryOfType(t){ if (!t) return null; if (catById(t.category)) return t.category; return categoryOfTypeName(t.name); }
/* the audience an older type was written for, as one of the audiences above */
export function audienceOfOld(audName){ return audienceFromText(audName) || 'general'; }

/* layouts available in each foundational template; admins can switch optional ones off (Manage Templates) */
export const LAYOUTS = {
  impact_report: [
    {id: 'cover', label: 'Cover page', note: 'Used for reports of three or more pages'},
    {id: 'executive_summary', label: 'Executive summary'},
    {id: 'mission', label: 'Organizational mission'},
    {id: 'highlights', label: 'Impact highlights'},
    {id: 'outcomes', label: 'Program outcomes'},
    {id: 'stats_summary', label: 'Statistical summary'},
    {id: 'data_viz', label: 'Data visualization'},
    {id: 'stories', label: 'Participant stories'},
    {id: 'projects', label: 'Project highlights'},
    {id: 'partnerships', label: 'Community partnerships'},
    {id: 'future', label: 'Future priorities', note: 'Only from approved text or staff instructions'},
    {id: 'closing', label: 'Closing and acknowledgment', required: true},
  ],
  partnership_packet: [
    {id: 'cover', label: 'Cover page', note: 'Used for packets of three or more pages'},
    {id: 'intro', label: 'Organizational introduction'},
    {id: 'mission', label: 'Mission and values'},
    {id: 'offerings', label: 'Program offerings'},
    {id: 'opportunities', label: 'Partnership opportunities', note: 'A marked draft placeholder when no approved text exists'},
    {id: 'projects', label: 'Previous project examples'},
    {id: 'impact', label: 'Community impact'},
    {id: 'benefits', label: 'Partnership benefits', note: 'Only from approved text or staff instructions'},
    {id: 'process', label: 'Collaboration process', note: 'Only from approved text or staff instructions'},
    {id: 'testimonials', label: 'Relevant testimonials'},
    {id: 'next_steps', label: 'Next steps and contact', required: true},
  ],
  slide_deck: [
    {id: 'title', label: 'Title slide', required: true},
    {id: 'divider', label: 'Section dividers', note: 'Used in longer decks'},
    {id: 'mission', label: 'Mission statement'},
    {id: 'programs', label: 'Program introduction'},
    {id: 'stats', label: 'Impact statistics'},
    {id: 'chart', label: 'Chart'},
    {id: 'photo', label: 'Photography'},
    {id: 'testimonial', label: 'Testimonial'},
    {id: 'case_study', label: 'Project case study'},
    {id: 'opportunities', label: 'Partnership opportunities'},
    {id: 'closing', label: 'Closing slide', required: true},
  ],
  one_pager: [
    {id: 'donor', label: 'Impact summary composition', note: 'Clean white page, verified numbers with sources'},
    {id: 'promo', label: 'Program and outreach composition', note: 'Colorful panels, framed photo, call to action with QR'},
    {id: 'editorial', label: 'Editorial introduction composition', note: 'Condensed headline, mint and cream, project facts'},
    {id: 'story', label: 'Participant story composition', note: 'Photo-led, the person’s own words'},
  ],
};
export const DEFAULT_TEMPLATES = {
  impact_report: {cover: 'photo', accent: 'turquoise', off: [], defaultLength: 4},
  partnership_packet: {cover: 'editorial', accent: 'purple', off: [], defaultLength: 4},
  slide_deck: {style: 'editorial', accent: 'blue', off: [], defaultLength: 8},
  one_pager: {off: [], defaultLength: 1},
};
export function templateSettings(guide, cat){ return Object.assign({}, DEFAULT_TEMPLATES[cat] || {}, ((guide && guide.templates) || {})[cat] || {}); }
export const PALETTE_KEYS = {turquoise: ['#15D8AA', '#0A7F64', '#E6F7F1'], purple: ['#A74A9B', '#8A3880', '#F4E9F3'], blue: ['#3AAFDF', '#1A76A3', '#E4F2FA'], orange: ['#F5A239', '#9A5708', '#FDF1DF'], pink: ['#F05DE7', '#B02BA6', '#FCE9FB']};
