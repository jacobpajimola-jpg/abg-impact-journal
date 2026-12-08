// Cloudflare Pages Function: /api/site
// Reads public pages of the official Arts Bridging the Gap website for the Creative Studio's knowledge base.
// Browsers can't read another site's pages directly, so this narrow proxy does it, under strict limits:
//   - only https://www.artsbridgingthegap.org (and the bare domain); every other host is refused
//   - only GET, only for signed-in ABG Impact Hub users (the Supabase session is checked with Supabase)
//   - robots.txt is respected for every page; pages are fetched one at a time with a short pause
//   - responses are capped in size and never cached
//
//   GET /api/site?op=discover            {robots, sitemap}  the site's robots.txt and sitemap.xml
//   GET /api/site?op=page&url=<page url> {status, html, finalUrl, lastModified}
//
// Uses the Pages environment variables VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (already set for the build).

const HOSTS = ['www.artsbridgingthegap.org', 'artsbridgingthegap.org'];
const ORIGIN = 'https://www.artsbridgingthegap.org';
const AGENT = 'ABG-Impact-Hub/1.0 (+https://abg-impact-journal.pages.dev; Arts Bridging the Gap knowledge sync)';
const MAX_BYTES = 2_000_000;
let lastFetch = 0; let robotsCache = null;

const json = (body, status) => new Response(JSON.stringify(body), {status: status || 200, headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'}});
function config(env){
  const url = String(env.VITE_SUPABASE_URL || env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = String(env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY || '');
  return /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && key ? {url, key} : null;
}
async function signedIn(request, env){
  const m = (request.headers.get('Authorization') || '').match(/^Bearer\s+([A-Za-z0-9._~+/=-]{20,4096})$/);
  const cfg = config(env); if (!m || !cfg) return false;
  try { const r = await fetch(cfg.url + '/auth/v1/user', {headers: {apikey: cfg.key, Authorization: 'Bearer ' + m[1]}}); return r.ok; } catch (e) { return false; }
}
async function polite(){ const wait = 400 - (Date.now() - lastFetch); if (wait > 0) await new Promise(r => setTimeout(r, wait)); lastFetch = Date.now(); }
async function getText(url, accept){
  await polite();
  const r = await fetch(url, {headers: {'User-Agent': AGENT, Accept: accept || 'text/html'}, redirect: 'follow', cf: {cacheTtl: 0}});
  const finalHost = new URL(r.url || url).hostname;
  if (!HOSTS.includes(finalHost)) return {status: 400, text: '', finalUrl: r.url, error: 'Redirected off the approved website'};
  const reader = r.body ? r.body.getReader() : null; const chunks = []; let n = 0;
  if (reader) { for (;;) { const {done, value} = await reader.read(); if (done) break; n += value.length; if (n > MAX_BYTES) { try { await reader.cancel(); } catch (e) {} break; } chunks.push(value); } }
  const text = new TextDecoder().decode(chunks.length === 1 ? chunks[0] : chunks.reduce((a, c) => { const x = new Uint8Array(a.length + c.length); x.set(a); x.set(c, a.length); return x; }, new Uint8Array(0)));
  return {status: r.status, text, finalUrl: r.url || url, lastModified: r.headers.get('Last-Modified') || ''};
}
function rules(text){
  const groups = []; let cur = null; let agentRun = false;
  String(text || '').split(/\r?\n/).forEach(line => { const l = line.replace(/#.*/, '').trim(); const m = l.match(/^([A-Za-z-]+)\s*:\s*(.*)$/); if (!m) return; const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'user-agent') { if (!cur || !agentRun) { cur = {agents: [], disallow: [], allow: []}; groups.push(cur); } cur.agents.push(v.toLowerCase()); agentRun = true; return; }
    agentRun = false; if (cur && k === 'disallow' && v) cur.disallow.push(v); if (cur && k === 'allow' && v) cur.allow.push(v); });
  return groups.find(g => g.agents.includes('abg-impact-hub')) || groups.find(g => g.agents.includes('*')) || {disallow: [], allow: []};
}
/* robots.txt path patterns (RFC 9309): "*" matches any characters, a final "$" anchors the end. The longest matching
   pattern decides. (Squarespace lists patterns like "/*?author=*": a "*" must not be read as "everything".) */
const robotsMatch = (pattern, path) => { const anchored = pattern.endsWith('$'); const body = anchored ? pattern.slice(0, -1) : pattern; const re = new RegExp('^' + body.split('*').map(x => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + (anchored ? '$' : '')); return re.test(path); };
const longest = (list, path) => list.filter(p => robotsMatch(p, path)).reduce((a, p) => Math.max(a, p.length), -1);
async function allowedPath(path){
  if (!robotsCache || Date.now() - robotsCache.at > 3600e3) { const r = await getText(ORIGIN + '/robots.txt', 'text/plain'); robotsCache = {at: Date.now(), text: r.status === 200 ? r.text : '', rules: rules(r.status === 200 ? r.text : '')}; }
  const d = longest(robotsCache.rules.disallow, path), a = longest(robotsCache.rules.allow, path);
  return d < 0 || a >= d;
}

export async function onRequest(context){
  const {request, env} = context;
  if (request.method !== 'GET') return json({error: 'Method not allowed'}, 405);
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return json({error: 'Forbidden'}, 403);
  if (!(await signedIn(request, env))) return json({error: 'Sign in to the ABG Impact Hub first.'}, 401);
  const q = new URL(request.url).searchParams;
  const op = q.get('op');
  try {
    if (op === 'discover') {
      const robots = await getText(ORIGIN + '/robots.txt', 'text/plain');
      robotsCache = {at: Date.now(), text: robots.status === 200 ? robots.text : '', rules: rules(robots.status === 200 ? robots.text : '')};
      const sitemap = await getText(ORIGIN + '/sitemap.xml', 'application/xml');
      return json({robots: robotsCache.text, sitemap: sitemap.status === 200 ? sitemap.text : '', sitemapStatus: sitemap.status});
    }
    if (op === 'page') {
      let u; try { u = new URL(q.get('url') || ''); } catch (e) { return json({error: 'Not a valid address'}, 400); }
      if (u.protocol !== 'https:' || !HOSTS.includes(u.hostname)) return json({error: 'Only pages on the official ABG website can be read.'}, 400);
      if (!(await allowedPath(u.pathname))) return json({status: 403, error: 'The website asks not to read this page (robots.txt).'});
      const r = await getText(u.origin + u.pathname, 'text/html');
      return json({status: r.status, html: r.status === 200 ? r.text : '', finalUrl: r.finalUrl, lastModified: r.lastModified, error: r.error});
    }
    return json({error: 'Unknown operation'}, 400);
  } catch (e) {
    return json({status: 0, error: 'The website could not be reached.'}, 502);
  }
}
