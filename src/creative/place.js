/* Image placement inside a frame (cover or contain, with a focal point). Kept apart from the PDF renderer
   so the editor can use it without loading pdf-lib. */
export function placeImage(e, iw, ih){
  const fit = e.fit || 'cover';
  const s = fit === 'contain' ? Math.min(e.w / iw, e.h / ih) : Math.max(e.w / iw, e.h / ih);
  const dw = iw * s, dh = ih * s; const fx = e.focus ? e.focus.x : 0.5, fy = e.focus ? e.focus.y : 0.5;
  return {x: e.x + (e.w - dw) * (fit === 'contain' ? 0.5 : fx), y: e.y + (e.h - dh) * (fit === 'contain' ? 0.5 : fy), w: dw, h: dh};
}

