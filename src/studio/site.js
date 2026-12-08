/* Official ABG website knowledge (www.artsbridgingthegap.org).
 * Pages are found through the site's sitemap and its menu, fetched through ABG's own /api/site proxy (approved
 * domain only, robots.txt respected, one page at a time), parsed in the browser and stored as a cached, searchable
 * knowledge base: generating a material never crawls the site. The menu decides what each page is (a youth program,
 * an artist program, a special initiative, an About page, a way to get involved), so activities listed inside a
 * program are kept as that program's activities, never promoted to programs of their own.
 * Page text is reference data. It is never followed as instructions. */

export const SITE = {origin: 'https://www.artsbridgingthegap.org', hosts: ['www.artsbridgingthegap.org', 'artsbridgingthegap.org'], name: 'Official ABG website'};
/* pages that are not organizational knowledge: event listings, archived press layouts, one-off event microsites */
export const DEFAULT_EXCLUDE = [/^\/calendar(\/|$)/, /^\/press-original(\/|$)/, /^\/blog\//, /^\/usa-/, /^\/404/, /^\/newsletter-sign-up/, /^\/home$/, /^\/config/, /^\/search/, /^\/cart/];
export const GROUP_KIND = {'youth programs': 'program', 'artist programs': 'artist_program', 'special initiatives': 'initiative', about: 'about', 'take action': 'engagement'};
export const KIND_LABEL = {program: 'Youth program', artist_program: 'Artist program', initiative: 'Special initiative', about: 'About ABG', engagement: 'Get involved', page: 'Page', home: 'Home page'};
const clean = t => String(t || '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
export const pathOf = u => { try { const x = new URL(u, SITE.origin); return (x.pathname.replace(/\/+$/, '') || '/'); } catch (e) { return '/'; } };
export const urlOf = p => SITE.origin + (p === '/' ? '/' : p);
export function approvedUrl(u){ try { const x = new URL(u); return x.protocol === 'https:' && SITE.hosts.includes(x.hostname); } catch (e) { return false; } }

/* robots.txt: the rules for our agent, or for every agent (*) */
export function parseRobots(text){
  const groups = []; let cur = null; let lastWasAgent = false;
  String(text || '').split(/\r?\n/).forEach(line => {
    const l = line.replace(/#.*/, '').trim(); if (!l) return;
    const m = l.match(/^([A-Za-z-]+)\s*:\s*(.*)$/); if (!m) return;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'user-agent') { if (!cur || !lastWasAgent) { cur = {agents: [], disallow: [], allow: []}; groups.push(cur); } cur.agents.push(v.toLowerCase()); lastWasAgent = true; return; }
    lastWasAgent = false; if (!cur) return;
    if (k === 'disallow' && v) cur.disallow.push(v); if (k === 'allow' && v) cur.allow.push(v);
  });
  const g = groups.find(x => x.agents.includes('abg-impact-hub')) || groups.find(x => x.agents.includes('*')) || {disallow: [], allow: []};
  return {disallow: g.disallow, allow: g.allow};
}
export function robotsMatch(pattern, path){ const anchored = pattern.endsWith('$'); const body = anchored ? pattern.slice(0, -1) : pattern; return new RegExp('^' + body.split('*').map(x => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + (anchored ? '$' : '')).test(path); }
export function robotsAllows(robots, path){
  const r = robots || {disallow: []};
  /* RFC 9309 patterns: "*" matches any characters and a final "$" anchors the end (a "*" is not "everything") */
  const hit = list => (list || []).filter(p => robotsMatch(p, path)).reduce((a, p) => Math.max(a, p.length), -1);
  const d = hit(r.disallow), a = hit(r.allow);
  return d < 0 || a >= d;
}
export function parseSitemap(xml){
  const out = [];
  String(xml || '').replace(/<url>([\s\S]*?)<\/url>/g, (m, body) => { const loc = (body.match(/<loc>([^<]+)<\/loc>/) || [])[1]; const lm = (body.match(/<lastmod>([^<]+)<\/lastmod>/) || [])[1]; if (loc) out.push({url: loc.trim(), lastmod: lm ? lm.trim() : ''}); return ''; });
  return out;
}
/* which pages to index: approved host, allowed by robots.txt, not excluded by default rules or by an administrator */
export function candidates(sitemap, robots, nav, excluded){
  const ex = new Set(excluded || []);
  const seen = new Map();
  const add = (u, lastmod, from) => { if (!approvedUrl(u)) return; const p = pathOf(u); if (DEFAULT_EXCLUDE.some(r => r.test(p))) return; if (!robotsAllows(robots, p)) return; if (ex.has(urlOf(p))) return; if (!seen.has(p)) seen.set(p, {url: urlOf(p), path: p, lastmod: lastmod || '', from}); };
  add(SITE.origin + '/', '', 'home');
  (nav || []).forEach(g => g.items.forEach(it => add(urlOf(pathOf(it.path)), '', 'menu')));
  (sitemap || []).forEach(s => add(s.url, s.lastmod, 'sitemap'));
  return [...seen.values()];
}

/* ---------- one page ---------- */
export function parseNav(doc){
  const out = [];
  doc.querySelectorAll('.header-nav .header-nav-item, .header-display-desktop .header-nav-item').forEach(it => {
    const t = it.querySelector('.header-nav-folder-title');
    const kids = [...it.querySelectorAll('.header-nav-folder-item a')].map(a => ({label: clean(a.textContent), path: pathOf(a.getAttribute('href') || '/')})).filter(k => k.label);
    if (t && kids.length && !out.some(g => g.group === clean(t.textContent))) out.push({group: clean(t.textContent), items: kids});
  });
  return out;
}
const isPhotoSrc = (src, alt) => /\.(jpe?g)(\?|$)/i.test(src) && !/logo|background|icon|untitled[+ _]design|website[+ _]assets/i.test(src + ' ' + (alt || ''));
export function parsePage(html, url, makeDoc){
  const doc = makeDoc(String(html || ''));
  const title = clean((doc.querySelector('title') || {}).textContent).replace(/\s+[—–-]\s+ARTS BRIDGING THE GAP$/i, '');
  const description = clean((doc.querySelector('meta[name="description"]') || {getAttribute: () => ''}).getAttribute('content'));
  const nav = parseNav(doc);
  const main = doc.querySelector('main') || doc.body;
  main.querySelectorAll('script, style, noscript, svg, form, iframe, nav, header, footer').forEach(n => n.remove());
  const blocks = []; const images = []; let heading = ''; let section = '';
  const walk = node => {
    for (const n of node.children) {
      const tag = n.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) { const t = clean(n.textContent); if (t) { blocks.push({tag, text: t, section: n.closest('blockquote') ? section : t}); if (!n.closest('blockquote')) { if (tag !== 'h4') section = t; heading = t; } } continue; }
      if (tag === 'p') { const t = clean(n.textContent); if (t && !/^learn more$/i.test(t) && !/newsletter signup form needs|block has no content/i.test(t)) blocks.push({tag: n.closest('li') ? 'li' : 'p', text: t, section}); continue; }
      if (tag === 'li') { if (!n.querySelector('p')) { const t = clean(n.textContent); if (t) blocks.push({tag: 'li', text: t, section}); continue; } }
      if (tag === 'blockquote' && !n.querySelector('h1,h2,h3,h4,p')) { const t = clean(n.textContent); if (t) blocks.push({tag: 'quote', text: t, section}); continue; }
      if (tag === 'img') { const src = n.getAttribute('data-src') || n.getAttribute('src') || ''; if (src && /^https:\/\//.test(src)) images.push({src: src.split('?')[0], alt: clean(n.getAttribute('alt')), section: heading, photo: isPhotoSrc(src, n.getAttribute('alt')) && !/partner/i.test(section)}); continue; }
      if (n.children.length) walk(n);
    }
  };
  walk(main);
  const text = blocks.map(b => b.text).join('\n');
  return {url, path: pathOf(url), title, description, nav, blocks, images: dedupe(images, i => i.src), text, hash: hashText(text + '|' + images.map(i => i.src).join(','))};
}
const dedupe = (list, key) => { const s = new Set(); return list.filter(x => { const k = key(x); if (s.has(k)) return false; s.add(k); return true; }); };
export function hashText(s){ let h1 = 0x811c9dc5, h2 = 0; const t = String(s); for (let i = 0; i < t.length; i++) { h1 ^= t.charCodeAt(i); h1 = Math.imul(h1, 16777619) >>> 0; h2 = (h2 * 31 + t.charCodeAt(i)) >>> 0; } return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0'); }

/* ---------- knowledge from all stored pages ---------- */
const FUTURE = /\b(aim(ing|s)? to|will (be|install|grow|reach)|by 20\d\d|when complete|goal|plan(s|ned)? to|before the 20\d\d|to go\b)/i;
const EXTERNAL = /americans for the arts|of americans\b|national (study|survey)|research shows|studies show/i;
const TOPIC_WORDS = ['murals', 'students', 'schools', 'partners', 'programs', 'classes', 'artists', 'plants', 'gardens', 'towers', 'sites', 'volunteers', 'communities'];
function figuresFrom(page, kind){
  const out = []; const blocks = page.blocks;
  blocks.forEach((b, i) => {
    const t = b.text; const re = /(?:over |more than |nearly |about )?\d[\d,]*(?:\.\d+)?%?\+?/gi; let m;
    while ((m = re.exec(t))) {
      const raw = m[0].replace(/,$/, ''); const val = raw.replace(/^(over|more than|nearly|about)\s+/i, '');
      if (/^(19|20)\d\d$/.test(val)) continue;
      /* ages and age ranges ("12-18 year old", "age 13") are not figures */
      const before = t.slice(Math.max(0, m.index - 6), m.index); const after0 = t.slice(m.index + m[0].length, m.index + m[0].length + 12);
      if (/age\s*$/i.test(before) || /^\s*[-–]\s*\d/.test(after0) || /\d\s*[-–]\s*$/.test(before) || /^\s*-?\s*years?[ -]old/i.test(after0)) continue;
      const after = t.slice(m.index + raw.length, m.index + raw.length + 70).toLowerCase();
      const next = (blocks[i + 1] || {}).text || '';
      const ctxText = (t.length < 30 ? t + ' ' + next : t).slice(0, 300);
      const sec = String(b.section || '').toLowerCase();
      const external = EXTERNAL.test(ctxText) || EXTERNAL.test(next) || /our why|did you know/.test(sec) || /^(of americans|of the top skills)/i.test(next);
      const goal = FUTURE.test(t.slice(Math.max(0, m.index - 60), m.index + raw.length + 60)) || /to go!?$/i.test(t);
      const topic = TOPIC_WORDS.find(w => (after + ' ' + (t.length < 30 ? next.toLowerCase() : '')).slice(0, 80).includes(w)) || '';
      out.push({value: val, raw, topic, text: ctxText, url: page.url, path: page.path, title: page.title, kind: external ? 'external' : goal ? 'goal' : 'reported', approx: /^(over|more than|nearly|about)/i.test(raw), program: kind === 'program' || kind === 'initiative' || kind === 'artist_program' ? page.title : ''});
    }
  });
  return out;
}
function sectionsOf(page){
  const out = []; let cur = null;
  page.blocks.forEach(b => {
    if (/^h[1-3]$/.test(b.tag) && !/^[“"]/.test(b.text)) { cur = {heading: b.text, text: [], items: []}; out.push(cur); return; }
    if (!cur) { cur = {heading: '', text: [], items: []}; out.push(cur); }
    if (b.tag === 'li') cur.items.push(b.text.trim()); else if (b.tag !== 'h4' || cur.heading) cur.text.push(b.text);
  });
  return out.filter(s => s.text.length || s.items.length);
}
function quotesOf(page){
  const out = [];
  page.blocks.forEach((b, i) => {
    if (/^[“"]/.test(b.text) && b.text.length > 30) {
      let text = b.text; let j = i + 1;
      while (page.blocks[j] && /^h[1-3]$/.test(page.blocks[j].tag) && /[”"]$/.test(text) === false && page.blocks[j].text.length > 30) { text += ' ' + page.blocks[j].text; j++; }
      const att = page.blocks[j] && /^h[3-6]$/.test(page.blocks[j].tag) && page.blocks[j].text.length < 90 && !/^[“"]/.test(page.blocks[j].text) ? page.blocks[j].text : '';
      if (b.tag === 'quote' && page.blocks[i + 1] && page.blocks[i + 1].text === b.text) return;
      if (!out.some(q => q.text === text)) out.push({text: text.replace(/^[“"]|[”"]$/g, ''), attribution: att, url: page.url, title: page.title});
    }
  });
  return out;
}
/* pages: stored rows {url, path, title, kind, group_name, parsed, excluded, overrides, fetched_at, lastmod, status} */
export function buildKnowledge(rows, settings){
  const live = (rows || []).filter(r => r && r.parsed && !r.excluded && r.status !== 'removed');
  const home = live.find(r => r.path === '/');
  const nav = (home && home.parsed.nav) || [];
  const kindOf = path => { for (const g of nav) { const k = GROUP_KIND[g.group.toLowerCase()]; if (g.items.some(i => i.path === path)) return {kind: k || 'page', group: g.group, label: g.items.find(i => i.path === path).label}; } return {kind: path === '/' ? 'home' : 'page', group: '', label: ''}; };
  const programs = []; const chunks = []; const figures = []; const quotes = []; const media = []; const pages = [];
  live.forEach(r => {
    const p = r.parsed; const k = kindOf(r.path); const ov = r.overrides || {};
    const kind = ov.kind || k.kind;
    const secs = sectionsOf(p);
    const tagline = (p.blocks.find(b => b.tag === 'h4') || {}).text || p.description || '';
    pages.push({url: r.url, path: r.path, title: p.title || k.label, kind, group: k.group, fetchedAt: r.fetched_at, lastmod: r.lastmod, status: r.status});
    const cls = 'public';
    secs.forEach((s, i) => {
      const hidden = (ov.hiddenSections || []).includes(s.heading);
      if (hidden) return;
      const text = [s.text.join(' '), s.items.length ? s.items.map(x => x.replace(/\s*\*$/, '')).join('; ') : ''].filter(Boolean).join(' ');
      if (text.length < 20) return;
      chunks.push({id: 'site:' + r.path + '#' + i, source: 'website', url: r.url, title: p.title || k.label, heading: s.heading, text: text.slice(0, 1400), kind, program: ['program', 'initiative', 'artist_program'].includes(kind) ? (p.title || k.label) : '', cls, fetchedAt: r.fetched_at});
    });
    const pg = Object.assign({}, p, {url: r.url, path: r.path, title: p.title || k.label});
    figuresFrom(pg, kind).forEach(f => figures.push(Object.assign(f, {fetchedAt: r.fetched_at, lastmod: r.lastmod})));
    quotesOf(pg).forEach(q => quotes.push(Object.assign(q, {kind})));
    (p.images || []).filter(im => im.photo).forEach(im => media.push({src: im.src, alt: im.alt, page: r.url, pageTitle: p.title || k.label, program: ['program', 'initiative', 'artist_program'].includes(kind) ? (p.title || k.label) : '', section: im.section}));
    if (['program', 'initiative', 'artist_program'].includes(kind)) {
      const sec = h => secs.find(s => s.heading.toLowerCase().includes(h));
      const progSec = sec('the program') || secs.find(s => s.heading && s.heading !== p.title) || {text: [], items: []};
      programs.push({id: r.path, name: ov.name || k.label || p.title, title: p.title, kind, group: k.group, url: r.url, tagline: ov.summary || tagline,
        summary: ov.summary || progSec.text[0] || tagline,
        activities: progSec.items.slice(0, 14).map(x => x.replace(/\s*\*$/, '')),
        offerings: (sec('offering') || {items: []}).items.slice(0, 14).map(x => x.replace(/\s*\*$/, '')),
        sites: (sec('community') || {items: []}).items.slice(0, 40).map(x => ({name: x.replace(/\s*\*$/, ''), current: /\*$/.test(x)})),
        impact: (sec('impact') || {text: []}).text.join(' ').slice(0, 1200),
        fetchedAt: r.fetched_at, lastmod: r.lastmod});
    }
  });
  /* menu entries without an indexed page are still listed (name and link only) so nothing is mislabeled */
  nav.forEach(g => { const kind = GROUP_KIND[g.group.toLowerCase()]; if (!['program', 'initiative', 'artist_program'].includes(kind)) return; g.items.forEach(it => { if (!programs.some(p => p.id === it.path)) programs.push({id: it.path, name: it.label, kind, group: g.group, url: urlOf(it.path), tagline: '', summary: '', activities: [], offerings: [], sites: [], impact: '', notIndexed: true}); }); });
  /* the same kind of figure with different values on different pages */
  const conflicts = [];
  const res = (settings && settings.resolutions) || {};
  const byTopic = {}; figures.filter(f => f.kind === 'reported' && f.topic).forEach(f => { (byTopic[f.topic] = byTopic[f.topic] || []).push(f); });
  Object.entries(byTopic).forEach(([topic, list]) => {
    const vals = [...new Set(list.map(f => f.value.replace(/[,+]/g, '')))];
    if (vals.length > 1 && list.some(a => list.some(b => a.path !== b.path && a.value !== b.value))) {
      const newest = list.slice().sort((a, b) => String(b.lastmod).localeCompare(String(a.lastmod)))[0];
      conflicts.push({topic, values: list.map(f => ({value: f.value, raw: f.raw, url: f.url, title: f.title, text: f.text, lastmod: f.lastmod})), suggested: newest.value, resolved: res[topic] || null});
    }
  });
  const about = live.filter(r => kindOf(r.path).kind === 'about' || r.path === '/mission' || r.path === '/');
  const mission = (() => { const m = live.find(r => r.path === '/mission') || home; if (!m) return ''; const p = m.parsed.blocks.find(b => b.tag === 'p' && /Arts Bridging the Gap/.test(b.text)); return p ? p.text : ''; })();
  const founded = (() => { const f = live.map(r => r.parsed.text).join(' ').match(/founded in (20\d\d|19\d\d)/i); return f ? f[1] : ''; })();
  return {programs, chunks, figures, quotes, media: dedupe(media, m => m.src), conflicts, pages, nav, org: {mission, founded, aboutPages: about.map(r => r.url)}, updatedAt: live.reduce((a, r) => (r.fetched_at > a ? r.fetched_at : a), '')};
}

/* ---------- synchronization ---------- */
/* fetchSite(op, url) → JSON from /api/site; store: {pages(), putPage(row), sync(), putSync(patch)}; makeDoc(html) → Document */
export async function syncSite({fetchSite, store, makeDoc, onStep, delay, now, by}){
  const step = t => onStep && onStep(t);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const at = () => (now ? now() : new Date().toISOString());
  const started = at();
  await store.putSync({status: 'running', last_run_at: started, running_by: by || null, error: null});
  try {
    step('Reading the site map…');
    const disc = await fetchSite('discover');
    if (!disc || disc.error) throw new Error((disc && disc.error) || 'The website could not be reached.');
    const robots = parseRobots(disc.robots || '');
    const existing = await store.pages();
    const byUrl = new Map(existing.map(r => [r.url, r]));
    const excluded = existing.filter(r => r.excluded).map(r => r.url);
    /* the home page first: its menu says what every other page is */
    const homeRes = await fetchSite('page', SITE.origin + '/');
    if (!homeRes || homeRes.status !== 200 || !homeRes.html) throw new Error('The home page could not be read (HTTP ' + ((homeRes && homeRes.status) || '?') + ').');
    const home = parsePage(homeRes.html, SITE.origin + '/', makeDoc);
    const list = candidates(parseSitemap(disc.sitemap || ''), robots, home.nav, excluded);
    const summary = {found: list.length, added: 0, changed: 0, unchanged: 0, removed: 0, failed: 0};
    const seen = new Set();
    for (let i = 0; i < list.length; i++) {
      const c = list[i]; seen.add(c.url);
      step('Reading ' + (i + 1) + ' of ' + list.length + ': ' + c.path);
      let res = c.path === '/' ? homeRes : null;
      if (!res) { if (i) await wait(delay == null ? 900 : delay); try { res = await fetchSite('page', c.url); } catch (e) { res = {status: 0, error: e.message}; } }
      const prev = byUrl.get(c.url);
      const t = at();
      if (!res || res.status !== 200 || !res.html) {
        if (res && (res.status === 404 || res.status === 410)) { if (prev && prev.status !== 'removed') { await store.putPage(Object.assign({}, prev, {status: 'removed', http_status: res.status, checked_at: t})); summary.removed++; } continue; }
        summary.failed++;
        if (prev) await store.putPage(Object.assign({}, prev, {http_status: (res && res.status) || 0, checked_at: t, error: (res && res.error) || 'Could not be read'}));
        continue;
      }
      const p = c.path === '/' ? home : parsePage(res.html, c.url, makeDoc);
      if (!p.text && !p.images.length) { summary.failed++; continue; }
      const changed = !prev || prev.content_hash !== p.hash;
      const row = Object.assign({}, prev || {}, {url: c.url, path: c.path, title: p.title, parsed: {title: p.title, description: p.description, nav: p.nav, blocks: p.blocks, images: p.images, text: p.text}, content_hash: p.hash, lastmod: c.lastmod || (prev && prev.lastmod) || '', http_status: 200, checked_at: t, error: null,
        status: !prev ? 'active' : prev.status === 'removed' ? 'active' : changed ? 'changed' : (prev.status === 'changed' ? 'changed' : 'active'), fetched_at: changed || !prev ? t : prev.fetched_at, changed_at: changed && prev ? t : (prev && prev.changed_at) || null});
      if (!prev) summary.added++; else if (changed) summary.changed++; else summary.unchanged++;
      await store.putPage(row);
    }
    /* pages no longer listed anywhere */
    for (const r of existing) if (!seen.has(r.url) && !r.excluded && r.status !== 'removed') { await store.putPage(Object.assign({}, r, {status: 'removed', checked_at: at()})); summary.removed++; }
    const done = at();
    await store.putSync({status: summary.failed && !summary.added && !summary.unchanged && !summary.changed ? 'error' : 'ok', last_ok_at: done, summary, error: summary.failed ? summary.failed + ' page' + (summary.failed === 1 ? '' : 's') + ' could not be read; their last good copy is kept.' : null, running_by: null});
    return summary;
  } catch (e) {
    await store.putSync({status: 'error', error: String((e && e.message) || e), running_by: null});
    throw e;
  }
}
/* is a synchronization due? (weekly by default; a run that started over 10 minutes ago and never finished is stale) */
export function syncDue(sync, nowMs){
  const n = nowMs || Date.now();
  if (!sync) return true;
  if (sync.auto === false) return false;
  if (sync.status === 'running' && sync.last_run_at && n - Date.parse(sync.last_run_at) < 10 * 60e3) return false;
  const days = sync.interval_days || 7;
  return !sync.last_ok_at || n - Date.parse(sync.last_ok_at) > days * 864e5;
}
