/* Recoverable material deletion (v1.6): run with `node tests/trash.test.mjs` */
import { deletedMark, purgeable, daysLeft, restoreStatus, MAT_TRASH_DAYS } from '../src/materials/trash.js';
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const at = '2026-12-01T00:00:00.000Z';
const c1 = {history: [{action: 'created'}, {action: 'deleted', at, from: 'draft'}]};
const c2 = {history: [{action: 'deleted', at, from: 'in_review'}, {action: 'restored', at}]};
const c3 = {history: [{action: 'approved'}]};
ok(!!deletedMark(c1, 'creative') && deletedMark(c1, 'creative').from === 'draft', 'Studio material: deleted mark found');
ok(deletedMark(c2, 'creative') === null, 'Studio material: a later restore undoes the delete');
ok(deletedMark(c3, 'creative') === null && deletedMark(null, 'creative') === null, 'not deleted, or no row');
ok(!!deletedMark({settings: {deleted: {at, from: 'draft'}}}, 'template') && deletedMark({settings: {}}, 'template') === null, 'template material: settings note');
ok(purgeable({from: 'draft'}) && !purgeable({from: 'approved'}) && !purgeable({from: 'in_review'}), 'only drafts can be removed for good');
ok(daysLeft({at}, Date.parse(at)) === MAT_TRASH_DAYS && daysLeft({at}, Date.parse(at) + 40 * 864e5) === 0, 'days left counts down to 0');
ok(restoreStatus({from: 'in_review'}) === 'in_review' && restoreStatus({from: 'bogus'}) === 'draft' && restoreStatus(null) === 'draft', 'restore returns the previous status (draft if unknown)');
if (bad) process.exit(1); else console.log('all passed');
