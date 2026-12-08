/* robots.txt matching for the website reader (functions/api/site.js): run with `node tests/robots.test.mjs` */
import fs from 'fs';
const src = fs.readFileSync(new URL('../functions/api/site.js', import.meta.url), 'utf8') + '\nexport { robotsMatch, rules };';
fs.writeFileSync('/tmp/site-fn-test.mjs', src);
const m = await import('/tmp/site-fn-test.mjs');
/* Squarespace's robots.txt for artsbridgingthegap.org (December 2026, abridged) */
const txt = 'User-agent: GPTBot\nUser-agent: ClaudeBot\nUser-agent: *\nDisallow: /config\nDisallow: /search\nDisallow: /account$\nDisallow: /api/\nAllow: /api/ui-extensions/\nDisallow: /static/\nDisallow:/*?author=*\nDisallow:/*&tag=*\nDisallow:/*?format=json\n';
const r = m.rules(txt);
const allowed = p => { const L = l => l.filter(x => m.robotsMatch(x, p)).reduce((a, x) => Math.max(a, x.length), -1); const d = L(r.disallow), a = L(r.allow); return d < 0 || a >= d; };
let bad = 0;
for (const [p, want] of [['/', true], ['/mission', true], ['/la-street-art-initiative', true], ['/account', false], ['/accounts', true], ['/config', false], ['/api/x', false], ['/api/ui-extensions/a', true], ['/blog?author=5', false], ['/page?format=json', false]]) { const got = allowed(p); if (got !== want) bad++; console.log(got === want ? 'PASS' : 'FAIL', p, got); }
process.exit(bad ? 1 : 0);
/* the browser side (src/studio/site.js) uses the same rules */
const site = await import('../src/studio/site.js');
const rr = site.parseRobots(txt); let bad2 = 0;
for (const [p, want] of [['/', true], ['/mission', true], ['/account', false], ['/blog?author=5', false]]) { const got = site.robotsAllows(rr, p); if (got !== want) bad2++; console.log(got === want ? 'PASS' : 'FAIL', 'site.js', p); }
if (bad2) process.exit(1);
