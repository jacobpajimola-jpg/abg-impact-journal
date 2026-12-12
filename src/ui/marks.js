/* ABG artistic element library for the Hub interface (v1.4, "Expressive Editorial").
 *
 * Hand-drawn vector marks in ABG's palette: brush strokes, loops, organic shapes, splatters, arrows, expressive
 * marks, scribbles, torn paper, wave bands and photo masks. They are drawn as flat SVG (no gradients) so they stay
 * crisp at any size and take any palette color.
 *
 * Rules every mark follows:
 *   - purely decorative: aria-hidden, focusable=false, pointer-events none, never behind body text;
 *   - part of a composition, not a sticker: each page picks its own combination and placement (see the
 *     compositions at the bottom), and each kind has several drawings so repeated use doesn't look stamped;
 *   - colors come from the palette tokens (var(--x-…)) so dark mode and future palette changes follow automatically.
 *
 * The official ABG logo is never redrawn here: the app shows the supplied logo files. */

export const PALETTE = {
  turquoise: '#13CFA5', magenta: '#E950DB', blue: '#35ACD4', orange: '#F5A238', purple: '#A34798',
  aubergine: '#48216E', paper: '#FCFBE8', peach: '#FFD3AA', mint: '#ACE8CB', ink: '#191919',
};
/* CSS variables first (so themes can change them), the hex as a fallback */
const C = k => PALETTE[k] ? 'var(--x-' + k + ',' + PALETTE[k] + ')' : k;

/* ---- drawings (unit boxes; the component scales them) ---- */
const BRUSH = [
  /* a sweeping stroke with a split tail (the reference's signature underline) */
  {vb: '0 0 300 40', d: 'M2 30 C40 14 120 8 210 7 L298 4 L262 16 L296 15 L236 28 C170 31 90 35 8 38 Z'},
  /* a dry, slightly tapered stroke */
  {vb: '0 0 300 32', d: 'M4 18 C60 6 150 4 296 8 L288 14 L298 17 C220 24 120 28 10 28 L18 22 Z'},
  /* a short, fat stroke with a ragged end */
  {vb: '0 0 220 46', d: 'M6 30 C30 10 110 4 196 8 L214 4 L206 16 L218 22 L200 30 C130 38 60 42 10 44 L20 36 Z'},
];
const LOOP = [
  'M150 12 C214 10 256 40 236 74 C214 110 92 118 40 92 C-4 70 18 26 86 16 C140 8 206 24 222 52',
  'M20 70 C30 24 120 4 196 18 C258 30 262 78 206 96 C142 116 44 104 30 70 C20 44 60 20 112 16',
];
const BLOB = [
  'M44 10 C92 -8 172 8 186 58 C200 108 160 150 104 154 C46 158 4 124 6 78 C8 44 20 20 44 10 Z',
  'M30 30 C70 -6 150 4 182 44 C210 80 182 130 136 150 C84 172 26 150 10 108 C-2 76 6 52 30 30 Z',
  'M60 8 C110 0 170 30 176 80 C182 126 140 156 98 158 C52 160 2 132 6 86 C8 50 22 14 60 8 Z',
];
/* an S-shaped organic band, like the reference's wave of color */
const WAVE = 'M0 0 L120 0 C80 60 160 120 110 200 C80 250 140 300 120 360 L0 360 Z';
const ARROW = [
  {line: 'M8 70 C40 20 110 6 170 34', head: 'M150 18 L172 35 L148 48'},
  {line: 'M10 20 C60 60 120 70 176 44', head: 'M160 30 L178 44 L156 58'},
];
const SCRIBBLE = 'M6 30 C20 6 30 54 44 28 C58 4 66 52 82 26 C96 4 104 50 120 24 C134 4 142 46 158 22';

const svgProps = (vb, cls) => ({viewBox: vb, className: 'mk ' + (cls || ''), 'aria-hidden': 'true', focusable: 'false', preserveAspectRatio: 'none'});

export function createMarks(html){
  /* brush stroke: v picks the drawing; color is a palette key */
  function Brush({v = 0, color = 'turquoise', className, flip}){
    const b = BRUSH[v % BRUSH.length];
    return html`<svg ...${svgProps(b.vb, 'mk-brush ' + (className || ''))} style=${flip ? {transform: 'scaleX(-1)'} : null}><path d=${b.d} fill=${C(color)} /></svg>`;
  }
  /* hand-drawn loop (an open line that circles back) */
  function Loop({v = 0, color = 'purple', width = 7, className}){
    return html`<svg ...${svgProps('0 0 260 124', 'mk-loop ' + (className || ''))} preserveAspectRatio="xMidYMid meet"><path d=${LOOP[v % LOOP.length]} fill="none" stroke=${C(color)} strokeWidth=${width} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" /></svg>`;
  }
  /* organic shape */
  function Blob({v = 0, color = 'magenta', className}){
    return html`<svg ...${svgProps('0 0 192 162', 'mk-blob ' + (className || ''))} preserveAspectRatio="xMidYMid meet"><path d=${BLOB[v % BLOB.length]} fill=${C(color)} /></svg>`;
  }
  /* expressive marks: three short strokes bursting from a point */
  function Burst({color = 'orange', width = 6, className}){
    return html`<svg ...${svgProps('0 0 80 60', 'mk-burst ' + (className || ''))} preserveAspectRatio="xMidYMid meet"><g stroke=${C(color)} strokeWidth=${width} strokeLinecap="round" vectorEffect="non-scaling-stroke"><path d="M16 10 L28 40" /><path d="M42 4 L42 36" /><path d="M70 12 L56 42" /></g></svg>`;
  }
  /* paint splatter: a few drops of different sizes */
  function Splatter({color = 'magenta', className}){
    return html`<svg ...${svgProps('0 0 100 80', 'mk-splat ' + (className || ''))} preserveAspectRatio="xMidYMid meet"><g fill=${C(color)}><path d="M40 30 C48 18 66 22 64 36 C62 50 46 54 40 46 C34 40 34 36 40 30 Z" /><circle cx="78" cy="20" r="6" /><circle cx="20" cy="58" r="5" /><circle cx="86" cy="54" r="3.5" /><circle cx="14" cy="22" r="3" /><circle cx="58" cy="68" r="4" /></g></svg>`;
  }
  /* hand-drawn arrow */
  function Arrow({v = 0, color = 'aubergine', width = 5, className}){
    const a = ARROW[v % ARROW.length];
    return html`<svg ...${svgProps('0 0 184 80', 'mk-arrow ' + (className || ''))} preserveAspectRatio="xMidYMid meet"><g fill="none" stroke=${C(color)} strokeWidth=${width} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"><path d=${a.line} /><path d=${a.head} /></g></svg>`;
  }
  /* zigzag scribble */
  function Scribble({color = 'blue', width = 6, className}){
    return html`<svg ...${svgProps('0 0 164 58', 'mk-scribble ' + (className || ''))} preserveAspectRatio="xMidYMid meet"><path d=${SCRIBBLE} fill="none" stroke=${C(color)} strokeWidth=${width} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" /></svg>`;
  }
  /* torn paper: a strip with a ragged top edge */
  function Torn({color = 'peach', className}){
    return html`<svg ...${svgProps('0 0 400 60', 'mk-torn ' + (className || ''))}><path d="M0 14 L22 8 L40 16 L66 6 L90 14 L118 4 L140 12 L170 6 L196 16 L224 8 L250 14 L278 4 L304 12 L330 6 L356 14 L380 8 L400 12 L400 60 L0 60 Z" fill=${C(color)} /></svg>`;
  }
  /* organic wave band (used in compositions) */
  function Wave({color = 'turquoise', className, style}){
    return html`<svg ...${svgProps('0 0 160 360', 'mk-wave ' + (className || ''))} style=${style}><path d=${WAVE} fill=${C(color)} /></svg>`;
  }

  /* ---------- compositions ---------- */
  /* Home hero: overlapping color bands, an aubergine arc and orange marks, bleeding off the top right */
  function HeroArt(){
    return html`<div className="mk-hero" aria-hidden="true">
      <svg viewBox="0 0 520 300" className="mk-hero-svg" focusable="false" preserveAspectRatio="xMaxYMin slice">
        <path d="M150 0 C120 70 168 130 140 190 C118 240 150 280 140 300 L520 300 L520 0 Z" fill=${C('peach')} />
        <path d="M250 0 C214 60 260 120 236 190 C220 236 246 276 236 300 L340 300 C356 250 322 220 336 170 C352 110 318 60 342 0 Z" fill=${C('magenta')} />
        <path d="M380 0 C340 70 384 130 360 200 C346 244 372 280 364 300 L520 300 L520 110 C470 120 440 90 452 40 C456 22 464 10 470 0 Z" fill=${C('turquoise')} />
        <path d="M196 20 C246 80 244 200 188 284" fill="none" stroke=${C('aubergine')} strokeWidth="9" strokeLinecap="round" />
        <g stroke=${C('orange')} strokeWidth="7" strokeLinecap="round"><path d="M454 22 L446 58" /><path d="M478 70 L506 46" /><path d="M486 96 L518 92" /></g>
        <circle cx="300" cy="250" r="9" fill=${C('orange')} /><circle cx="322" cy="270" r="5" fill=${C('aubergine')} />
      </svg>
    </div>`;
  }
  /* the Material Builder corner: an organic peach shape and a magenta blob, top right */
  function StudioArt(){
    return html`<div className="mk-studio" aria-hidden="true">
      <svg viewBox="0 0 320 220" focusable="false" preserveAspectRatio="xMaxYMin slice">
        <path d="M110 0 C70 60 120 120 210 150 C260 166 300 190 320 210 L320 0 Z" fill=${C('peach')} />
        <path d="M228 0 C206 40 226 92 268 110 C292 120 312 126 320 140 L320 0 Z" fill=${C('magenta')} />
        <path d="M150 168 C186 188 226 190 262 178" fill="none" stroke=${C('aubergine')} strokeWidth="6" strokeLinecap="round" />
        <g stroke=${C('turquoise')} strokeWidth="6" strokeLinecap="round"><path d="M96 40 L84 70" /><path d="M118 70 L96 92" /></g>
      </svg>
    </div>`;
  }
  /* the sidebar footer: a brush sweep behind the tagline */
  function SideArt(){
    return html`<div className="mk-side" aria-hidden="true"><${Brush} v=${0} color="turquoise" className="mk-side-brush" /><${Burst} color="orange" className="mk-side-burst" /></div>`;
  }
  /* a different small composition for each part of the Hub, used beside page titles */
  const TITLE_ART = {
    home: () => null,
    materials: () => html`<span className="mk-title" aria-hidden="true"><${Blob} v=${1} color="magenta" className="mk-t-blob" /><${Loop} v=${0} color="aubergine" width=${5} className="mk-t-loop" /></span>`,
    stories: () => html`<span className="mk-title" aria-hidden="true"><${Blob} v=${2} color="blue" className="mk-t-blob" /><${Scribble} color="orange" width=${5} className="mk-t-scribble" /></span>`,
    insights: () => html`<span className="mk-title" aria-hidden="true"><${Blob} v=${0} color="orange" className="mk-t-blob" /><${Burst} color="aubergine" width=${5} className="mk-t-burst" /></span>`,
    community: () => html`<span className="mk-title" aria-hidden="true"><${Blob} v=${1} color="purple" className="mk-t-blob" /><${Splatter} color="turquoise" className="mk-t-splat" /></span>`,
    settings: () => html`<span className="mk-title" aria-hidden="true"><${Scribble} color="turquoise" width=${5} className="mk-t-scribble solo" /></span>`,
  };
  function TitleArt({section}){ const f = TITLE_ART[section]; return f ? f() : null; }
  /* empty states: one composition per kind so empty pages don't all look alike */
  function EmptyArt({kind = 'materials'}){
    const k = {materials: ['magenta', 'turquoise', 0], stories: ['blue', 'orange', 1], insights: ['orange', 'purple', 2], community: ['purple', 'turquoise', 0]}[kind] || ['turquoise', 'magenta', 1];
    return html`<span className="mk-empty" aria-hidden="true"><${Blob} v=${k[2]} color=${k[0]} className="mk-e-blob" /><${Loop} v=${k[2]} color="aubergine" width=${4} className="mk-e-loop" /><${Burst} color=${k[1]} width=${5} className="mk-e-burst" /></span>`;
  }
  /* a miniature of each creative direction (the Studio's style picker) */
  function DirectionPreview({dir}){
    if (dir === 'professional') return html`<svg viewBox="0 0 120 90" className="mk-dir" aria-hidden="true" focusable="false">
      <rect width="120" height="90" fill="#FFFFFF" /><rect x="12" y="12" width="18" height="3" fill=${C('turquoise')} />
      <rect x="12" y="20" width="62" height="7" fill=${C('ink')} /><rect x="12" y="30" width="48" height="7" fill=${C('ink')} /><rect x="12" y="41" width="96" height="1.6" fill=${C('turquoise')} />
      <path d="M12 76 L12 56 L40 48 L60 62 L108 46 L108 76 Z" fill="#D9E9E3" /><rect x="12" y="80" width="70" height="2" fill="#C8C8C8" /></svg>`;
    if (dir === 'bold') return html`<svg viewBox="0 0 120 90" className="mk-dir" aria-hidden="true" focusable="false">
      <rect width="120" height="90" fill=${C('magenta')} /><path d="M70 0 C60 30 96 40 92 70 C90 80 100 88 104 90 L120 90 L120 0 Z" fill=${C('mint')} /><path d="M0 70 C24 56 46 64 60 90 L0 90 Z" fill=${C('peach')} />
      <rect x="10" y="12" width="64" height="10" fill=${C('aubergine')} /><rect x="10" y="26" width="58" height="10" fill=${C('aubergine')} />
      <rect x="10.5" y="40.5" width="60" height="9" fill="none" stroke=${C('aubergine')} strokeWidth="1.4" />
      <ellipse cx="44" cy="68" rx="26" ry="10" fill="none" stroke=${C('aubergine')} strokeWidth="2" /><g stroke=${C('aubergine')} strokeWidth="2" strokeLinecap="round"><path d="M74 54 L78 46" /><path d="M80 60 L88 56" /></g></svg>`;
    return html`<svg viewBox="0 0 120 90" className="mk-dir" aria-hidden="true" focusable="false">
      <rect width="120" height="90" fill=${C('peach')} /><path d="M82 0 C74 18 88 34 108 36 C114 37 118 40 120 44 L120 0 Z" fill=${C('magenta')} />
      <rect x="10" y="12" width="40" height="8" fill=${C('aubergine')} /><rect x="10" y="23" width="56" height="8" fill=${C('aubergine')} /><rect x="10" y="34" width="50" height="8" fill=${C('aubergine')} />
      <path d="M10 48 C30 45 54 44 74 45 L66 49 C46 50 26 51 10 52 Z" fill=${C('turquoise')} />
      <path d="M12 82 L12 66 C30 58 46 74 66 64 C82 56 96 60 108 66 L108 82 Z" fill=${C('mint')} /><path d="M12 82 C30 72 50 76 70 82 Z" fill=${C('blue')} /></svg>`;
  }
  /* Home: an approved ABG photograph inside an organic, asymmetrical mask, framed by a restrained set of ABG marks
     (lilac curved form, orange field, marigold sunburst, a turquoise stroke). The marks stay the same while the photo
     changes. photo = {url, w, h, focus: {x, y}} (natural size; focus 0..1); without a photo the composition stands on
     its own. The photo is cropped around its focal point, never stretched. */
  const HM = {x: 96, y: 8, w: 504, h: 336};
  const HOME_MASK = 'M168 30 C236 -2 340 12 440 16 C520 20 572 8 600 2 L600 304 C548 334 470 352 384 344 C306 338 258 304 196 294 C132 284 96 240 100 182 C104 118 112 62 168 30 Z';
  function HomeArt({photo, alt, id = 'home'}){
    let crop = null;
    if (photo && photo.w && photo.h) {
      const a = HM.w / HM.h; const fx = photo.focus && photo.focus.x != null ? photo.focus.x : 0.5; const fy = photo.focus && photo.focus.y != null ? photo.focus.y : 0.4;
      let cw, ch; if (photo.w / photo.h > a) { ch = photo.h; cw = ch * a; } else { cw = photo.w; ch = cw / a; }
      const cx = Math.max(0, Math.min(photo.w - cw, fx * photo.w - cw / 2)); const cy = Math.max(0, Math.min(photo.h - ch, fy * photo.h - ch / 2));
      crop = {vb: [cx, cy, cw, ch].map(n => Math.round(n * 10) / 10).join(' ')};
    }
    return html`<svg viewBox="0 0 600 360" className="mk-home" role=${photo ? 'img' : undefined} aria-label=${photo ? (alt || 'A photograph from ABG’s programs') : undefined} aria-hidden=${photo ? undefined : 'true'} focusable="false" preserveAspectRatio="xMaxYMin meet">
      <defs><clipPath id=${id + '-mask'}><path d=${HOME_MASK} /></clipPath></defs>
      <path d="M392 0 C420 30 492 44 560 30 C582 26 594 16 600 8 L600 0 Z" fill=${C('orange')} className="mk-h-orange" />
      <path d="M40 320 C70 252 168 236 238 274 C276 296 300 328 306 360 L30 360 C28 346 32 334 40 320 Z" fill="var(--x-lilac,#CFA9CA)" className="mk-h-lilac" />
      ${crop ? html`<g clipPath=${'url(#' + id + '-mask)'}><svg x=${HM.x} y=${HM.y} width=${HM.w} height=${HM.h} viewBox=${crop.vb} preserveAspectRatio="none"><image href=${photo.url} width=${photo.w} height=${photo.h} /></svg></g>`
        : html`<g clipPath=${'url(#' + id + '-mask)'} className="mk-h-fallback"><rect x="0" y="0" width="600" height="360" fill="var(--ds-turquoise-soft,#DDF5EE)" />
            <image href="/brand/textures/brushstroke-orange.png" x="372" y="-46" width="280" height="176" opacity=".95" />
            <image href="/brand/textures/brushstroke-teal.png" x="318" y="150" width="310" height="201" />
            <image href="/brand/illustrations/winged-heart-2.png" x="150" y="118" width="250" height="96" /></g>`}
      <path d="M86 268 C70 216 78 158 108 116" fill="none" stroke=${C('turquoise')} strokeWidth="7" strokeLinecap="round" />
      <g stroke="var(--x-marigold,#F5A239)" strokeWidth="8" strokeLinecap="round"><path d="M70 30 L86 66" /><path d="M118 14 L116 54" /><path d="M36 78 L72 92" /></g>
    </svg>`;
  }
  return {Brush, Loop, Blob, Burst, Splatter, Arrow, Scribble, Torn, Wave, HeroArt, StudioArt, SideArt, TitleArt, EmptyArt, DirectionPreview, HomeArt};
}
