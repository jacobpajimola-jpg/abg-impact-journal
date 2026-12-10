/* Event stories (v1.6): counted once per event, attendance never summed across stories of the same event and never
   added to student counts. Pure functions, unit-tested in tests/events.test.mjs. */
const str = v => (v == null ? '' : String(v)).trim();
const key = s => str(s).toLowerCase().replace(/[‘’“”]/g, "'").replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
export function isEventStory(s){ return !!(s && s.storyType === 'event'); }
export function eventNameOf(s){ return str(s && (s.eventName || (s.eventInfo || {}).name)); }
export function eventAttendance(s){ const n = Number(((s && s.eventInfo) || {}).attendance); return isFinite(n) && n > 0 ? Math.round(n) : 0; }
export function eventStats(list){
  const by = new Map();
  (list || []).filter(isEventStory).forEach(s => {
    const k = key(eventNameOf(s)) || ('id:' + s.id);
    const e = by.get(k) || {name: eventNameOf(s) || 'Unnamed event', stories: [], attendance: 0, outcomes: 0};
    e.stories.push(s); e.attendance = Math.max(e.attendance, eventAttendance(s));
    e.outcomes += (s.evidence || []).filter(x => x.status !== 'future' && !/attend/i.test(String(x.metric || ''))).length;
    by.set(k, e);
  });
  const out = [...by.values()];
  return {events: out.length, stories: out.reduce((t, e) => t + e.stories.length, 0), attendance: out.reduce((t, e) => t + e.attendance, 0), withCount: out.filter(e => e.attendance > 0).length, outcomes: out.reduce((t, e) => t + e.outcomes, 0), list: out};
}
