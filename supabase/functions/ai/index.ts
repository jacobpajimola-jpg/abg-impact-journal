// Supabase Edge Function: ai
// Calls the Claude API on the server so the API key never reaches the browser.
// Secrets required (Edge Functions > Secrets): ANTHROPIC_API_KEY
// Optional: ANTHROPIC_MODEL (default claude-sonnet-5-5), ANTHROPIC_MODEL_FAST (default claude-haiku-5-5),
//   ANTHROPIC_WORKSPACE_ID (needed only when the API key isn't scoped to a workspace)
// The function checks the caller's sign-in itself, so it works whether or not "Verify JWT" is on.
// Optional "images": up to 10 JPEG/PNG/WebP images (base64) that Claude looks at with the last message, used to
// analyze the pages of Creative References. Replies include vision: true so the app knows images were read.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status, headers: {...CORS, 'Content-Type': 'application/json'}});


// Works with both legacy keys (SUPABASE_SERVICE_ROLE_KEY) and the newer secret keys (SUPABASE_SECRET_KEYS).
function serverKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  const raw = Deno.env.get('SUPABASE_SECRET_KEYS') || '';
  try { const v = JSON.parse(raw); const first = typeof v === 'string' ? v : Object.values(v)[0]; if (first) return String(first); } catch { /* not JSON */ }
  return raw;
}
// Only signed-in journal users may call this function.
async function signedInUser(req: Request) {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, serverKey(), {auth: {persistSession: false}});
  const {data, error} = await sb.auth.getUser(token);
  return error ? null : data.user;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', {headers: CORS});
  if (req.method !== 'POST') return json({error: 'Use POST'}, 405);
  if (!(await signedInUser(req))) return json({error: 'Not signed in', code: 'session_expired'}, 401);

  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) return json({error: 'ANTHROPIC_API_KEY is not set in Edge Function secrets', code: 'sampling_disabled'}, 500);

  let body: {input?: unknown; tier?: string; json?: boolean; images?: {media_type?: string; data?: string}[]};
  try { body = await req.json(); } catch { return json({error: 'Invalid request body'}, 400); }

  const input = body.input;
  let messages: {role: string; content: string}[];
  if (typeof input === 'string' && input.trim()) messages = [{role: 'user', content: input}];
  else if (Array.isArray(input) && input.length) messages = input.map((m: {role?: string; content?: unknown}) => ({role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content ?? '')}));
  else return json({error: 'Missing input'}, 400);
  if (JSON.stringify(messages).length > 300000) return json({error: 'Input too large', code: 'prompt_too_large'}, 413);
  // page images for reference analysis go with the last message, before its text
  const images = (Array.isArray(body.images) ? body.images : []).filter(i => i && typeof i.data === 'string' && /^image\/(jpeg|png|webp)$/.test(String(i.media_type))).slice(0, 10);
  if (images.reduce((t, i) => t + i.data.length, 0) > 8_000_000) return json({error: 'Images too large', code: 'prompt_too_large'}, 413);
  const apiMessages: {role: string; content: unknown}[] = messages.map(m => ({role: m.role, content: m.content}));
  if (images.length) {
    const last = apiMessages[apiMessages.length - 1];
    last.content = images.map(i => ({type: 'image', source: {type: 'base64', media_type: i.media_type, data: i.data}})).concat([{type: 'text', text: String(last.content)}]);
  }

  const quick = body.tier === 'quick';
  const model = quick ? (Deno.env.get('ANTHROPIC_MODEL_FAST') || 'claude-haiku-5-5') : (Deno.env.get('ANTHROPIC_MODEL') || 'claude-sonnet-5-5');
  const system = 'You support Arts Bridging the Gap, a Los Angeles youth arts nonprofit, in documenting its impact accurately. Never invent facts, numbers, names or quotes.' +
    (body.json ? ' Your reply will be parsed by a program: reply with only the JSON value requested, with no Markdown fences or commentary.' : '');

  const headers: Record<string, string> = {'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json'};
  const workspace = (Deno.env.get('ANTHROPIC_WORKSPACE_ID') || '').trim();
  if (workspace) headers['anthropic-workspace-id'] = workspace;
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers,
    body: JSON.stringify({model, max_tokens: quick ? 1000 : 12000, system, messages: apiMessages}),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const status = res.status === 429 || res.status === 529 ? 429 : 502;
    console.error('Claude API error', res.status, data);
    const msg = String((data && data.error && data.error.message) || 'Claude API error');
    // key, workspace, billing or model problems: something in setup needs fixing, not a connection issue
    const setup = res.status === 401 || res.status === 403 || res.status === 404 || (res.status === 400 && /api key|workspace|credit|billing|model/i.test(msg));
    return json({error: msg, code: status === 429 ? 'rate_limited' : setup ? 'config_error' : 'upstream_error'}, status);
  }
  const text = (data.content || []).filter((b: {type: string}) => b.type === 'text').map((b: {text: string}) => b.text).join('');
  // diagnostics only: note replies that were cut off or don't look like JSON (no student text is logged)
  if (data.stop_reason === 'max_tokens') console.error('Claude reply hit max_tokens', {model, outputTokens: data.usage && data.usage.output_tokens});
  else if (body.json && !/^\s*(```(json)?\s*)?[[{]/.test(text)) console.error('Claude reply did not start with JSON', {model, stop: data.stop_reason, length: text.length});
  return json({text, truncated: data.stop_reason === 'max_tokens', refused: data.stop_reason === 'refusal', vision: true, images: images.length});
});
