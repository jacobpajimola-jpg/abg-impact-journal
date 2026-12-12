/*
 * Platform layer: gives the journal the same small interface it used inside Claude
 * (db, user, sample, downloads) but backed by Supabase, the Claude API and Groq.
 *
 *   db        -> Supabase table `docs` (one JSON document per row), live via Realtime
 *   user      -> the signed-in Supabase user
 *   sample    -> Supabase Edge Function `ai` (calls the Claude API server-side)
 *   downloads -> a normal browser download
 *   audio     -> Supabase Storage bucket `recordings` + Edge Function `transcribe` (Groq Whisper)
 */

const clone = o => (o == null ? o : JSON.parse(JSON.stringify(o)));
const META = {fromCache: false, hasPendingWrites: false};

function isPlainObject(v){ return v && typeof v === 'object' && !Array.isArray(v); }
function merge(a, b){
  const out = Object.assign({}, a);
  for (const k of Object.keys(b)) out[k] = isPlainObject(b[k]) && isPlainObject(a[k]) ? merge(a[k], b[k]) : b[k];
  return out;
}
function dbError(e){
  const msg = (e && e.message) || '';
  if (e && (e.code === '42501' || /row-level security|permission/i.test(msg))) return {code: 'invalid_argument', message: msg};
  if (e && e.code === '54000') return {code: 'quota_exceeded', message: msg};
  return {code: 'unavailable', message: msg || 'Network error'};
}

export function makeDb(sb){
  const listeners = new Set();
  let timer = null;
  const refresh = () => { clearTimeout(timer); timer = setTimeout(() => listeners.forEach(l => l.run()), 150); };

  sb.channel('docs-changes').on('postgres_changes', {event: '*', schema: 'public', table: 'docs'}, refresh).subscribe();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  setInterval(refresh, 60000);

  const snapDoc = (id, data) => ({id, exists: data != null, data: () => (data == null ? undefined : clone(data)), metadata: META});
  const snapQuery = rows => { const docs = rows.map(r => snapDoc(r.id, r.data)); return {docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: META}; };

  async function readDoc(path){
    const {data, error} = await sb.from('docs').select('id,data').eq('path', path).maybeSingle();
    if (error) throw dbError(error);
    return data;
  }
  function listen(run, next, onErr){
    const l = {run: async () => { try { next(await run()); } catch (e) { if (onErr) onErr(e && e.code ? e : dbError(e)); } }};
    listeners.add(l); l.run();
    return () => listeners.delete(l);
  }
  function docRef(path){
    const parts = path.split('/');
    if (parts.length % 2 !== 0) throw new TypeError('A document path needs an even number of segments: ' + path);
    const id = parts[parts.length - 1];
    const collection = parts.slice(0, -1).join('/');
    const get = async () => { const r = await readDoc(path); return snapDoc(id, r ? r.data : null); };
    return {
      id, path, get,
      async set(data){
        const {error} = await sb.from('docs').upsert({path, collection, id, data: clone(data), updated_at: new Date().toISOString()});
        if (error) throw dbError(error);
        refresh();
      },
      async update(patch){
        const cur = await readDoc(path);
        if (!cur) throw {code: 'invalid_argument', message: 'Document does not exist: ' + path};
        const {error} = await sb.from('docs').update({data: merge(cur.data, clone(patch)), updated_at: new Date().toISOString()}).eq('path', path);
        if (error) throw dbError(error);
        refresh();
      },
      async delete(){
        const {error} = await sb.from('docs').delete().eq('path', path);
        if (error) throw dbError(error);
        refresh();
      },
      onSnapshot: (next, onErr) => listen(get, next, onErr),
      collection: sub => colRef(path + '/' + sub),
    };
  }
  function query(collection, filters){
    const run = async () => {
      const rows = [];
      for (let from = 0; ; from += 1000) {
        let q = sb.from('docs').select('id,data').eq('collection', collection);
        for (const f of filters) q = q.eq('data->>' + f.field, String(f.value));
        const {data, error} = await q.order('id').range(from, from + 999);
        if (error) throw dbError(error);
        rows.push(...data);
        if (data.length < 1000) break;
      }
      return snapQuery(rows);
    };
    return {
      where: (field, op, value) => query(collection, filters.concat([{field, value}])),
      orderBy: () => query(collection, filters),
      limit: () => query(collection, filters),
      get: run,
      onSnapshot: (next, onErr) => listen(run, next, onErr),
    };
  }
  function colRef(collection){
    const parts = collection.split('/');
    if (parts.length % 2 !== 1) throw new TypeError('A collection path needs an odd number of segments: ' + collection);
    return Object.assign(query(collection, []), {
      path: collection,
      doc: id => docRef(collection + '/' + (id || crypto.randomUUID())),
      add: async data => { const r = docRef(collection + '/' + crypto.randomUUID()); await r.set(data); return r; },
    });
  }
  return Object.freeze({doc: docRef, collection: colRef});
}

export function makeUser(sb, authUser, db){
  const name = (authUser.user_metadata && (authUser.user_metadata.full_name || authUser.user_metadata.name)) || (authUser.email || '').split('@')[0];
  const pretty = name ? name.charAt(0).toUpperCase() + name.slice(1) : '';
  const me = {id: authUser.id, name: pretty, role: '', email: authUser.email || null, avatarUrl: '', color: '#2A726D', isOwner: true, canEdit: true};
  /* keep a name and role the person set in Settings; otherwise start from the account name */
  const ref = db.doc('members/' + authUser.id);
  const loaded = ref.get().then(snap => {
    const d = snap.exists ? (snap.data() || {}) : null;
    if (d && d.name) { me.name = d.name; me.role = d.role || ''; me.firstName = d.firstName || ''; me.lastName = d.lastName || ''; me.phone = d.phone || ''; me.photo = d.photo || ''; const now = new Date().toISOString(); return ref.update(Object.assign({email: authUser.email || '', lastSeen: now}, d.joinedAt ? {} : {joinedAt: d.lastSeen || now})); }
    const now = new Date().toISOString();
    return ref.set(Object.assign({}, d || {}, {name: pretty, role: (d && d.role) || '', email: authUser.email || '', lastSeen: now, joinedAt: (d && d.joinedAt) || now}));
  }).catch(() => {});
  return Object.freeze({
    me: async () => { await loaded; return me; },
    id: async () => me.id,
    name: async () => me.name,
    email: async () => me.email,
    isOwner: async () => true,
    canEdit: async () => true,
    can: async () => true,
    profiles: async ids => {
      const list = Array.isArray(ids) ? ids : [ids];
      const out = {};
      await Promise.all(list.map(async id => {
        let n = '';
        try { const s = await db.doc('members/' + id).get(); n = s.exists ? (s.data().name || '') : ''; } catch (e) {}
        out[id] = {id, name: n, avatarUrl: '', color: '#2A726D', email: null, isMe: id === me.id, guest: false};
      }));
      return out;
    },
    search: async () => [],
  });
}

async function authHeaders(sb, anonKey){
  const {data} = await sb.auth.getSession();
  const token = data && data.session ? data.session.access_token : null;
  if (!token) throw {code: 'session_expired', message: 'Not signed in'};
  return {Authorization: 'Bearer ' + token, apikey: anonKey, 'Content-Type': 'application/json'};
}
async function callFunction(sb, url, anonKey, name, body, signal){
  let res;
  try {
    res = await fetch(url + '/functions/v1/' + name, {method: 'POST', headers: await authHeaders(sb, anonKey), body: JSON.stringify(body), signal});
  } catch (e) {
    if (e && e.code) throw e;
    if (e && e.name === 'AbortError') throw {code: 'cancelled', message: 'Stopped'};
    throw {code: 'upstream_error', message: 'Network error'};
  }
  let payload = null;
  try { payload = await res.json(); } catch (e) {}
  if (!res.ok) {
    const code = res.status === 429 ? 'rate_limited' : res.status === 401 ? 'session_expired' : (payload && payload.code) || 'upstream_error';
    throw {code, message: (payload && payload.error) || ('Request failed (' + res.status + ')')};
  }
  return payload || {};
}
/* models sometimes put raw line breaks or tabs inside JSON strings; escape them so the JSON parses */
function repairJson(s){
  let out = '', inStr = false, esc = false;
  for (const ch of s) {
    if (inStr) {
      if (esc) { esc = false; out += ch; continue; }
      if (ch === '\\') { esc = true; out += ch; continue; }
      if (ch === '"') { inStr = false; out += ch; continue; }
      if (ch === '\n') { out += '\\n'; continue; }
      if (ch === '\r') { out += '\\r'; continue; }
      if (ch === '\t') { out += '\\t'; continue; }
      out += ch;
    } else { if (ch === '"') inStr = true; out += ch; }
  }
  return out.replace(/,\s*([}\]])/g, '$1');
}
function parseJsonLoose(text){
  const t = String(text || '').trim();
  try { return JSON.parse(t); } catch (e) {}
  try { return JSON.parse(repairJson(t)); } catch (e) {}
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) { try { return JSON.parse(fence[1]); } catch (e) {} try { return JSON.parse(repairJson(fence[1])); } catch (e) {} }
  const a = t.search(/[[{]/), b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (a >= 0 && b > a) { const mid = t.slice(a, b + 1); try { return JSON.parse(mid); } catch (e) {} try { return JSON.parse(repairJson(mid)); } catch (e) {} }
  throw {code: 'invalid_json', message: 'The reply was not valid JSON', text: t};
}
export function makeSample(sb, url, anonKey){
  async function run(input, opts, json){
    opts = opts || {};
    const body = {input, tier: opts.modelTier || 'default', json: !!json};
    if (opts.feature) body.feature = opts.feature;
    if (opts.images && opts.images.length) body.images = opts.images;
    const r = await callFunction(sb, url, anonKey, 'ai', body, opts.signal);
    if (r.refused) throw {code: 'refused', message: 'Claude declined this request'};
    const text = String(r.text || '');
    if (!text.trim()) throw {code: 'empty_completion', message: 'Empty reply'};
    if (opts.onText) { try { opts.onText({text, delta: text}); } catch (e) {} }
    return {text, truncated: !!r.truncated, modelTierApplied: opts.modelTier || 'default', vision: !!r.vision && (r.images || 0) > 0};
  }
  const sample = (input, opts) => run(input, opts, false);
  sample.json = async (input, opts) => {
    const r = await run(input, opts, true);
    if (r.truncated) throw {code: 'invalid_json', message: 'The reply was cut short', text: r.text};
    return parseJsonLoose(r.text);
  };
  /* JSON reply about text plus page images; vision says whether the server actually looked at the images
     (an older ai function ignores them, and the app then keeps the analysis as text only) */
  sample.vision = async (input, images, opts) => {
    const r = await run(input, Object.assign({}, opts, {images}), true);
    if (r.truncated) throw {code: 'invalid_json', message: 'The reply was cut short', text: r.text};
    return {json: parseJsonLoose(r.text), vision: r.vision};
  };
  sample.limits = async () => ({maxPromptBytes: 262144});
  /* v1.7 web research (Edge Function "studio"): streams one JSON line per real operation */
  sample.research = async (req, onEvent, signal) => {
    let res;
    try { res = await fetch(url + '/functions/v1/studio', {method: 'POST', headers: await authHeaders(sb, anonKey), body: JSON.stringify(req), signal}); }
    catch (e) { if (e && e.name === 'AbortError') throw {code: 'cancelled', message: 'Stopped'}; throw {code: 'upstream_error', message: 'Network error'}; }
    if (!res.ok) {
      let p = null; try { p = await res.json(); } catch (e) {}
      if (res.status === 404) throw {code: 'research_unavailable', message: 'Web research isn’t set up on the server yet.'};
      throw {code: res.status === 401 ? 'session_expired' : res.status === 429 ? 'rate_limited' : (p && p.code) || 'upstream_error', message: (p && p.error) || ('Research failed (' + res.status + ')')};
    }
    const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
    for (;;) {
      const {value, done} = await reader.read(); if (done) break;
      buf += dec.decode(value, {stream: true}); let i;
      while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) { try { onEvent(JSON.parse(line)); } catch (e) {} } }
    }
    if (buf.trim()) { try { onEvent(JSON.parse(buf.trim())); } catch (e) {} }
  };
  /* this month's AI spending and the administrator settings (null when not set up) */
  sample.status = async () => { try { return await callFunction(sb, url, anonKey, 'studio', {task: 'status'}); } catch (e) { return null; } };
  return sample;
}

const MIME = {csv: 'text/csv;charset=utf-8', md: 'text/markdown;charset=utf-8', txt: 'text/plain;charset=utf-8', json: 'application/json'};
export const downloads = Object.freeze({
  save: async ({filename, data}) => {
    const ext = (filename.split('.').pop() || '').toLowerCase();
    const blob = data instanceof Blob ? data : new Blob([data], {type: MIME[ext] || 'application/octet-stream'});
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 4000);
    return {status: 'saved'};
  },
});

/* natural voice: the speak function returns MP3 audio for a short piece of text */
export function makeSpeech(sb, url, anonKey){
  return Object.freeze({
    /* returns one or more audio clip URLs to play in order */
    async synth(text, voice, signal){
      const r = await callFunction(sb, url, anonKey, 'speak', {text, voice}, signal);
      const list = Array.isArray(r.audios) ? r.audios : (r.audio ? [r.audio] : []);
      if (!list.length) throw {code: 'tts_error', message: 'No audio returned'};
      return list.map(b64 => {
        const bin = atob(b64); const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return URL.createObjectURL(new Blob([bytes], {type: r.type || 'audio/wav'}));
      });
    },
  });
}

export function makeAudio(sb, url, anonKey){
  const BUCKET = 'recordings';
  return Object.freeze({
    maxBytes: 25 * 1024 * 1024,
    async upload(blob){
      const type = blob.type || 'audio/webm';
      const ext = /mp4|m4a|aac/.test(type) ? 'm4a' : /mpeg|mp3/.test(type) ? 'mp3' : /wav/.test(type) ? 'wav' : /ogg/.test(type) ? 'ogg' : 'webm';
      const d = new Date();
      const path = d.getFullYear() + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + crypto.randomUUID() + '.' + ext;
      const {error} = await sb.storage.from(BUCKET).upload(path, blob, {contentType: type.split(';')[0], upsert: false});
      if (error) throw {code: 'upload_failed', message: error.message};
      return path;
    },
    async transcribe(path, signal){
      const r = await callFunction(sb, url, anonKey, 'transcribe', {path}, signal);
      return String(r.text || '').trim();
    },
    async url(path){
      const {data, error} = await sb.storage.from(BUCKET).createSignedUrl(path, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
    async remove(paths){
      const list = (paths || []).filter(Boolean);
      if (list.length) await sb.storage.from(BUCKET).remove(list);
    },
  });
}

/* administrator actions, carried out by the "admin" Edge Function, which checks the caller's role on the server */
export function makeAdmin(sb, url, anonKey){
  return async (action, payload) => {
    const headers = await authHeaders(sb, anonKey);
    let res;
    try { res = await fetch(url + '/functions/v1/admin', {method: 'POST', headers, body: JSON.stringify(Object.assign({action}, payload || {}))}); }
    catch (e) { throw {message: "Couldn't reach the journal. Check your connection and try again."}; }
    const data = await res.json().catch(() => null);
    if (!res.ok) throw {message: (data && data.error) || (res.status === 404 ? 'User management is not set up on the server yet.' : "That didn't work. Try again."), code: data && data.code, status: res.status};
    return data;
  };
}
/* this person's role, from the server-side roles table (standard user unless an administrator assigned otherwise) */
export function makeRole(sb, email){
  return async () => {
    const e = String(email || '').toLowerCase();
    const {data, error} = await sb.from('user_roles').select('role').eq('email', e).maybeSingle();
    if (error) return 'user';
    return (data && data.role) || 'user';
  };
}

/* Portal Access (switch to the Share Your Story page in Preview Mode): decided on the server by
   public.can_preview_portal() (on the preview list, an administrator, account active). The community Edge Function
   repeats the same check before it accepts a test story, so hiding or showing the switch is never the only guard. */
export function makePortalAccess(sb){
  return async () => { try { const {data, error} = await sb.rpc('can_preview_portal'); return !error && data === true; } catch (e) { return false; } };
}

/* Community Submissions and contributor invitations for signed-in staff. Row-level security decides what each
   person may do: active staff can read submitted stories and create ordinary invitations; only administrators
   can review, change or delete submissions, or record guardian consent on an invitation. */
const SUB_COLS = 'id,status,relationship,perspective,story_type,is_minor,intake,turns,data,analysis,contributor_edits,clarifications,publication_consent,recording_consent,review,story_id,invite_id,created_at,updated_at,submitted_at,removal_requested_at';
const SUB_COLS_TEST = SUB_COLS + ',is_test,test_by';
function randomToken(){ const b = new Uint8Array(32); crypto.getRandomValues(b); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
async function sha256Hex(s){ const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join(''); }
export function makeCommunityAdmin(sb){
  const err = e => { const m = (e && e.message) || ''; throw {message: /permission|row-level|policy/i.test(m) ? "You don't have permission to do that." : /relation .* does not exist|schema cache/i.test(m) ? 'Community submissions are not set up on the server yet.' : "That didn't work. Check your connection and try again.", code: e && e.code}; };
  return {
    /* is_test / test_by arrive with the Preview Mode update to community.sql; until it runs, read without them */
    async list(){ let r = await sb.from('community_submissions').select(SUB_COLS_TEST).order('submitted_at', {ascending: false}); if (r.error && /is_test|test_by|column/i.test(r.error.message || '')) r = await sb.from('community_submissions').select(SUB_COLS).order('submitted_at', {ascending: false}); if (r.error) err(r.error); return r.data || []; },
    async get(id){ let r = await sb.from('community_submissions').select(SUB_COLS_TEST).eq('id', id).maybeSingle(); if (r.error && /is_test|test_by|column/i.test(r.error.message || '')) r = await sb.from('community_submissions').select(SUB_COLS).eq('id', id).maybeSingle(); if (r.error) err(r.error); return r.data; },
    async update(id, patch){ const {error} = await sb.from('community_submissions').update(patch).eq('id', id); if (error) err(error); },
    async remove(id){ const {error} = await sb.from('community_submissions').delete().eq('id', id); if (error) err(error); },
    async events(id){ const {data, error} = await sb.from('submission_events').select('at,actor,action,details').eq('submission_id', id).order('at', {ascending: true}); if (error) err(error); return data || []; },
    async invites(){ const {data, error} = await sb.from('community_invites').select('id,label,relationship,minor_consent,note,created_by,created_at,expires_at,max_uses,uses,revoked_at').order('created_at', {ascending: false}); if (error) err(error); return data || []; },
    async createInvite({label, relationship, minorConsent, note, maxUses, days, email}){
      const token = randomToken();
      const row = {token_hash: await sha256Hex(token), label: label || null, relationship: relationship || null, minor_consent: !!minorConsent, note: note || null, max_uses: maxUses || 1,
        expires_at: new Date(Date.now() + (days || 30) * 864e5).toISOString(), created_by: (email || '').toLowerCase()};
      const {error} = await sb.from('community_invites').insert(row);
      if (error) err(error);
      return token;
    },
    async revokeInvite(id){ const {error} = await sb.from('community_invites').update({revoked_at: new Date().toISOString()}).eq('id', id); if (error) err(error); },
  };
}

/* Impact Materials: templates, generated materials, Content Bank and the Canva connection. Row-level security and the
   triggers in supabase/materials.sql decide what each person may do; this is only the client side of it. */
export function makeMaterials(sb, url, anonKey){
  const err = e => { const m = (e && e.message) || ''; throw {message: /permission|row-level|policy/i.test(m) ? "You don't have permission to do that." : /relation .* does not exist|schema cache|Bucket not found/i.test(m) ? 'The Material Builder is not set up on the server yet.' : m && !/fetch|network/i.test(m) ? m : "That didn't work. Check your connection and try again.", code: e && e.code, missing: /relation .* does not exist/i.test(m) || /schema cache/i.test(m) && !/column/i.test(m), raw: m}; };
  const all = async (table, order, desc, limit) => { let q = sb.from(table).select('*'); if (order) q = q.order(order, {ascending: !desc}); if (limit) q = q.limit(limit); const {data, error} = await q; if (error) err(error); return data || []; };
  const put = async (table, row) => { const {error} = await sb.from(table).upsert(row); if (error) err(error); return row; };
  const patch = async (table, id, p) => { const {error} = await sb.from(table).update(p).eq('id', id); if (error) err(error); };
  const del = async (table, id) => { const {error} = await sb.from(table).delete().eq('id', id); if (error) err(error); };
  const upload = async (bucket, path, data, type) => { const {error} = await sb.storage.from(bucket).upload(path, data, {contentType: type, upsert: false}); if (error) err(error); return path; };
  const download = async (bucket, path) => { const {data, error} = await sb.storage.from(bucket).download(path); if (error) err(error); return new Uint8Array(await data.arrayBuffer()); };
  const signed = async (bucket, path, name) => { const {data, error} = await sb.storage.from(bucket).createSignedUrl(path, 600, name ? {download: name} : undefined); if (error) err(error); return data.signedUrl; };
  return Object.freeze({
    async load(){
      const [audiences, types, families, versions] = await Promise.all([all('mat_audiences', 'sort'), all('mat_types', 'sort'), all('mat_template_families', 'created_at'), all('mat_template_versions', 'version_no')]);
      return {audiences, types, families, versions};
    },
    materials: () => all('mat_materials', 'created_at', true, 1000),
    activity: () => all('mat_activity', 'at', true, 60),
    activityFor: async id => { const {data, error} = await sb.from('mat_activity').select('*').eq('material_id', id).order('at', {ascending: false}); if (error) err(error); return data || []; },
    content: () => all('mat_content', 'created_at'),
    /* outreach results (supabase/deck-alignment.sql); null when that update hasn't been run yet */
    async outreach(){ const {data, error} = await sb.from('mat_outreach').select('*'); if (error) { if (/relation .* does not exist|schema cache|mat_outreach/i.test(error.message || '')) return null; err(error); } return data || []; },
    saveOutreach: async row => { const {error} = await sb.from('mat_outreach').upsert(row); if (error) err(error); return row; },
    save: put, update: patch, remove: del,
    log: async (action, materialId, details) => { const {error} = await sb.from('mat_activity').insert({action, material_id: materialId || null, details: details || {}}); if (error) err(error); },
    uploadTemplate: (path, data, type) => upload('templates', path, data, type),
    templateFile: path => download('templates', path),
    uploadMaterialFile: (path, data, type) => upload('materials', path, data, type),
    materialFile: path => download('materials', path),
    fileUrl: (bucket, path, name) => signed(bucket, path, name),
    /* the canva Edge Function: every call is checked there against the caller's sign-in and role */
    async canva(action, body){
      const {data: s} = await sb.auth.getSession();
      const token = s && s.session ? s.session.access_token : null;
      if (!token) throw {message: 'Your sign-in expired. Sign in again.', code: 'session_expired'};
      let res;
      try { res = await fetch(url + '/functions/v1/canva', {method: 'POST', headers: {Authorization: 'Bearer ' + token, apikey: anonKey, 'Content-Type': 'application/json'}, body: JSON.stringify(Object.assign({action}, body || {}))}); }
      catch (e) { throw {message: "Couldn't reach the server. Check your connection and try again."}; }
      const data = await res.json().catch(() => null);
      if (!res.ok) throw {message: (data && data.error) || (res.status === 404 ? 'The Canva connection is not set up on the server yet (the canva Edge Function is not deployed).' : "That didn't work. Try again."), code: (data && data.code) || (res.status === 404 ? 'not_deployed' : ''), status: res.status};
      return data;
    },
  });
}

/* Full backup for administrators: every table the signed-in person can read, plus template, image and generated
   files, as one ZIP. Row-level security still applies, so it only ever contains what this person may see.
   Audio recordings are left out (they are large and are transcribed into the stories). */
export function makeBackup(sb){
  const TABLES = ['docs', 'mat_audiences', 'mat_types', 'mat_template_families', 'mat_template_versions', 'mat_materials', 'mat_activity', 'mat_content', 'mat_outreach',
    'brand_documents', 'brand_assets', 'brand_testimonials', 'brand_projects', 'brand_guides', 'creative_materials',
    'community_submissions', 'submission_events', 'user_roles', 'audit_log'];
  const INVITE_COLS = 'id,label,relationship,minor_consent,note,created_by,created_at,expires_at,max_uses,uses,revoked_at';
  async function readAll(table, cols){
    const out = []; const page = 1000;
    for (let from = 0; from < 200000; from += page) {
      let q = sb.from(table).select(cols || '*');
      if (typeof q.range === 'function') q = q.range(from, from + page - 1);
      const {data, error} = await q;
      if (error) throw error;
      out.push(...(data || []));
      if (!data || data.length < page || typeof q.range !== 'function') break;
    }
    return out;
  }
  return async function backup(onStep){
    const step = t => { if (onStep) onStep(t); };
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    const manifest = {made: new Date().toISOString(), by: '', tables: {}, files: {templates: 0, materials: 0}, skipped: []};
    try { const {data} = await sb.auth.getUser(); manifest.by = (data && data.user && data.user.email) || ''; } catch (e) {}
    const rows = {};
    for (const t of TABLES) {
      step('Reading ' + t.replace(/_/g, ' ') + '…');
      try { rows[t] = await readAll(t); zip.file('data/' + t + '.json', JSON.stringify(rows[t], null, 1)); manifest.tables[t] = rows[t].length; }
      catch (e) { manifest.skipped.push(t + ': ' + ((e && e.message) || 'not readable')); }
    }
    try { const inv = await readAll('community_invites', INVITE_COLS); zip.file('data/community_invites.json', JSON.stringify(inv, null, 1)); manifest.tables.community_invites = inv.length; }
    catch (e) { manifest.skipped.push('community_invites: ' + ((e && e.message) || 'not readable')); }
    /* files the tables point to */
    const want = {templates: new Set(), materials: new Set()};
    (rows.mat_template_versions || []).forEach(v => { if (v.source_path) want.templates.add(v.source_path); if (v.preview_path) want.templates.add(v.preview_path); ((v.options || {}).fonts || []).forEach(f => f && f.path && want.templates.add(f.path)); });
    (rows.mat_content || []).forEach(c => { if (c.media_path) want.materials.add(c.media_path); });
    (rows.mat_materials || []).forEach(m => { const o = m.output || {}; (o.files || []).forEach(f => f && f.path && want.materials.add(f.path)); if (o.thumb) want.materials.add(o.thumb); });
    (rows.creative_materials || []).forEach(m => { const o = m.output || {}; (o.files || []).forEach(f => f && f.path && want.materials.add(f.path)); });
    want.brand = new Set();
    (rows.brand_assets || []).forEach(a => a.path && want.brand.add(a.path));
    (rows.brand_documents || []).forEach(d => (d.files || []).concat(d.previews || []).forEach(f => { const p = typeof f === 'string' ? f : f && f.path; if (p) want.brand.add(p); }));
    manifest.files.brand = 0;
    for (const bucket of ['templates', 'materials', 'brand']) {
      const list = [...want[bucket]]; let i = 0;
      for (const path of list) {
        i++; step('Copying ' + bucket + ' files (' + i + ' of ' + list.length + ')…');
        try { const {data, error} = await sb.storage.from(bucket).download(path); if (error) throw error; zip.file('files/' + bucket + '/' + path, await data.arrayBuffer()); manifest.files[bucket]++; }
        catch (e) { manifest.skipped.push(bucket + '/' + path + ': ' + ((e && e.message) || 'not downloadable')); }
      }
    }
    zip.file('README.txt', 'ABG Impact Hub backup, made ' + manifest.made + (manifest.by ? ' by ' + manifest.by : '') + '.\n\n' +
      'data/   one JSON file per table (docs holds stories, students, settings and the rest of the Impact Journal)\n' +
      'files/  master templates and their previews (templates) and Content Bank images and generated documents (materials)\n\n' +
      'This file contains student stories and contact details. Keep it inside ABG, somewhere only staff can open.\n' +
      'Audio recordings are not included. manifest.json lists what was copied and anything that was skipped.\n');
    zip.file('manifest.json', JSON.stringify(manifest, null, 1));
    step('Compressing…');
    const blob = await zip.generateAsync({type: 'blob', compression: 'DEFLATE', compressionOptions: {level: 6}});
    return {blob, manifest};
  };
}

/* Brand Library and Material Builder (supabase/brand.sql). Row-level security decides who may change what. */
export function makeBrand(sb){
  const isMissing = m => /relation .* does not exist|schema cache|Bucket not found/i.test(m || '');
  const err = e => { const m = (e && e.message) || ''; throw {message: /permission|row-level|policy/i.test(m) ? "You don't have permission to do that." : isMissing(m) ? 'The Brand Library is not set up on the server yet.' : m && !/fetch|network/i.test(m) ? m : "That didn't work. Check your connection and try again.", missing: isMissing(m), raw: m}; };
  const all = async (table, order) => { let q = sb.from(table).select('*'); if (order) q = q.order(order, {ascending: true}); const {data, error} = await q; if (error) err(error); return data || []; };
  return Object.freeze({
    async load(){
      const [documents, assets, testimonials, projects, guides] = await Promise.all([all('brand_documents', 'created_at'), all('brand_assets', 'created_at'), all('brand_testimonials', 'created_at'), all('brand_projects', 'created_at'), all('brand_guides', 'version_no')]);
      const probe = await sb.from('reference_chunks').select('id').limit(1);
      return {documents, assets, testimonials, projects, guides, refsReady: !probe.error};
    },
    creative: async () => { const {data, error} = await sb.from('creative_materials').select('*').order('created_at', {ascending: false}).limit(500); if (error) err(error); return data || []; },
    save: async (table, row) => { const {error} = await sb.from(table).upsert(row); if (error) err(error); return row; },
    insert: async (table, rows) => { const {error} = await sb.from(table).insert(rows); if (error) err(error); return rows; },
    update: async (table, id, p) => { const {error} = await sb.from(table).update(p).eq('id', id); if (error) err(error); },
    remove: async (table, id) => { const {error} = await sb.from(table).delete().eq('id', id); if (error) err(error); },
    async upload(path, data, type){ const {error} = await sb.storage.from('brand').upload(path, data, {contentType: type, upsert: false}); if (error && !/exists|Duplicate/i.test(error.message || '')) err(error); return path; },
    async brandFile(path){ const {data, error} = await sb.storage.from('brand').download(path); if (error) err(error); return new Uint8Array(await data.arrayBuffer()); },
    /* Creative References: short searchable notes about each reference (supabase/creative-references.sql) */
    async refsReady(){ const {error} = await sb.from('reference_chunks').select('id').limit(1); return !error; },
    async chunks(docIds){ if (!docIds.length) return []; const {data, error} = await sb.from('reference_chunks').select('id,document_id,kind,content,page,as_of,meta').in('document_id', docIds).limit(2000); if (error) err(error); return data || []; },
    async searchRefs(q, kinds, docIds, lim){ const {data, error} = await sb.rpc('search_references', {q, kinds: kinds || null, doc_ids: docIds && docIds.length ? docIds : null, lim: lim || 40}); if (error) throw error; return Array.isArray(data) ? data : []; },
    async replaceChunks(docId, rows){ const {error: e1} = await sb.from('reference_chunks').delete().eq('document_id', docId); if (e1) err(e1); for (let i = 0; i < rows.length; i += 200) { const {error} = await sb.from('reference_chunks').insert(rows.slice(i, i + 200).map(r => Object.assign({document_id: docId}, r))); if (error) err(error); } },
    /* AI usage and the monthly budget (supabase/ai-usage.sql): administrators read usage and change the settings */
    async aiUsage(sinceISO){ const {data, error} = await sb.from('ai_usage').select('at,feature,model,status,cost_usd,searches,fetches').gte('at', sinceISO).order('at', {ascending: false}).limit(5000); if (error) err(error); return data || []; },
    async aiSettingsPut(patch){ const {error} = await sb.from('ai_settings').update(Object.assign({}, patch, {updated_at: new Date().toISOString()})).eq('id', 1); if (error) err(error); },
    /* Material Builder knowledge and editing (supabase/creative-studio.sql) */
    async sitePages(){ const {data, error} = await sb.from('site_pages').select('*'); if (error) err(error); return data || []; },
    async sitePut(row){ const {error} = await sb.from('site_pages').upsert(row); if (error) err(error); return row; },
    async siteSync(){ const {data, error} = await sb.from('site_sync').select('*').eq('id', 'main').maybeSingle(); if (error) err(error); return data || null; },
    async siteSyncPut(patch){ const {error} = await sb.from('site_sync').upsert(Object.assign({id: 'main'}, patch)); if (error) err(error); },
    async siteMedia(){ const {data, error} = await sb.from('site_media').select('*'); if (error) err(error); return data || []; },
    async siteMediaPut(row){ const {error} = await sb.from('site_media').upsert(row); if (error) err(error); return row; },
    /* the official website, read through ABG's own /api/site proxy (signed-in staff only) */
    async siteFetch(op, url){
      const {data: s} = await sb.auth.getSession(); const tok = s && s.session && s.session.access_token;
      const r = await fetch('/api/site?op=' + encodeURIComponent(op) + (url ? '&url=' + encodeURIComponent(url) : ''), {headers: tok ? {Authorization: 'Bearer ' + tok} : {}, cache: 'no-store'});
      let body = null; try { body = await r.json(); } catch (e) { throw new Error('The website reader is not available here (HTTP ' + r.status + ').'); }
      if (!r.ok && !body.status) throw new Error(body.error || 'The website reader failed (HTTP ' + r.status + ').');
      return body;
    },
    async versions(materialId){ const {data, error} = await sb.from('creative_versions').select('*').eq('material_id', materialId).order('n', {ascending: false}).limit(200); if (error) err(error); return data || []; },
    async versionAdd(row){ const {error} = await sb.from('creative_versions').insert(row); if (error) err(error); return row; },
    async brandUrl(path, name){ const {data, error} = await sb.storage.from('brand').createSignedUrl(path, 600, name ? {download: name} : undefined); if (error) err(error); return data.signedUrl; },
  });
}
