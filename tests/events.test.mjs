/* Event counting (v1.6): run with `node tests/events.test.mjs` */
import { eventStats, eventAttendance, isEventStory } from '../src/journal/events.js';
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const ev = (id, name, att, ev2) => ({id, storyType: 'event', eventName: name, eventInfo: {name, attendance: att}, evidence: ev2 || []});
const list = [
  ev('a', 'Spring Mural Unveiling', 120, [{metric: 'Event attendance', status: 'estimate'}, {metric: 'Students led tours', status: 'reported'}]),
  ev('b', 'spring mural unveiling!', 150),
  ev('c', 'Family Art Night', null, [{metric: 'Families returned', status: 'reported'}, {metric: 'Plan', status: 'future'}]),
  {id: 's1', alias: 'Maya', studentId: 'stu1', evidence: [{status: 'reported'}]},
  {id: 's2', storyType: 'staff', alias: 'Andre'},
];
const st = eventStats(list);
ok(st.events === 2, 'two events (same name, different case and punctuation, counts once): ' + st.events);
ok(st.stories === 3, 'three event stories');
ok(st.attendance === 150, 'attendance is the largest recorded figure per event, never the sum (150, not 270): ' + st.attendance);
ok(st.withCount === 1, 'one event has a recorded count');
ok(st.outcomes === 2, 'outcomes at events exclude the attendance figure and planned outcomes: ' + st.outcomes);
ok(!isEventStory(list[3]) && !isEventStory(list[4]), 'student and staff stories are not events');
ok(eventAttendance({storyType: 'event', eventInfo: {attendance: -5}}) === 0 && eventAttendance({storyType: 'event', eventInfo: {attendance: 'abc'}}) === 0, 'invalid attendance counts as not recorded');
ok(eventStats([]).events === 0 && eventStats(null).attendance === 0, 'empty lists are safe');
ok(eventStats([ev('x', '', 40), ev('y', '', 60)]).events === 2, 'unnamed events are never merged with each other');
if (bad) process.exit(1); else console.log('all passed');
