/* Recoverable deletion of materials (v1.6), with no database change: a Material Builder material carries a
   {action: 'deleted'} entry in its history (a later {action: 'restored'} undoes it); an older template material a
   settings.deleted note. Pure functions, unit-tested in tests/trash.test.mjs. */
export const MAT_TRASH_DAYS = 30;
export function deletedMark(row, kind){
  if (!row) return null;
  if (kind === 'creative') { const hs = (row.history || []).filter(e => e && (e.action === 'deleted' || e.action === 'restored')); const l = hs[hs.length - 1]; return l && l.action === 'deleted' ? l : null; }
  const d = (row.settings || {}).deleted; return d && d.at ? d : null;
}
/* drafts may be removed for good after the waiting period; anything reviewed or approved is kept */
export function purgeable(mark){ return !!mark && (mark.from === 'draft' || !mark.from); }
export function daysLeft(mark, now){ return Math.max(0, Math.ceil((new Date(mark.at).getTime() + MAT_TRASH_DAYS * 864e5 - (now || Date.now())) / 864e5)); }
export function restoreStatus(mark){ return mark && ['draft', 'in_review', 'approved', 'archived'].includes(mark.from) ? mark.from : 'draft'; }
