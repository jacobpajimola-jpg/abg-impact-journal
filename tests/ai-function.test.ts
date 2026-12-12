// Run: deno run --allow-env --allow-net --allow-read --no-check tests/ai-function.test.ts  (no network: Supabase and Anthropic are simulated)
const calls: {url: string; method: string; body: string}[] = [];
let spentRows: {cost_usd: number}[] = [{cost_usd: 2}]; let usageTable = true; let down = false;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input); const method = (init && init.method) || (input instanceof Request ? input.method : 'GET');
  const body = init && typeof init.body === 'string' ? init.body : ''; calls.push({url, method, body});
  const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), {status: s, headers: {'content-type': 'application/json'}});
  if (url.includes('/auth/v1/user')) return J({id: 'u1', email: 'staff@example.org', aud: 'authenticated', role: 'authenticated'});
  if (url.includes('/rest/v1/ai_settings')) return J({monthly_budget: 30});
  if (url.includes('/rest/v1/ai_usage') && !usageTable) return J({code: '42P01', message: 'relation "public.ai_usage" does not exist'}, 404);
  if (url.includes('/rest/v1/ai_usage') && method === 'POST') return J({id: 5}, 201);
  if (url.includes('/rest/v1/ai_usage') && method === 'PATCH') return J([]);
  if (url.includes('/rest/v1/ai_usage')) return J(spentRows);
  if (url.includes('api.anthropic.com')) { if (down) throw new TypeError('network down'); return J({content: [{type: 'text', text: '{"ok":true}'}], usage: {input_tokens: 10000, output_tokens: 500}, stop_reason: 'end_turn'}); }
  return J({}, 404);
}) as typeof fetch;
let handler: (r: Request) => Promise<Response> = async () => new Response('');
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: any) => { handler = h; return {finished: Promise.resolve()}; };
Deno.env.set('SUPABASE_URL', 'https://fake.supabase.co'); Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'service'); Deno.env.set('ANTHROPIC_API_KEY', 'sk-test');
await import('../supabase/functions/ai/index.ts');
const req = (b: unknown) => new Request('http://x/ai', {method: 'POST', headers: {Authorization: 'Bearer t'}, body: JSON.stringify(b)});
let bad = 0; const ok = (c: boolean, m: string) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const r1 = await handler(req({input: 'hello', json: true, feature: 'chat'})); const j1 = await r1.json();
ok(r1.status === 200 && j1.text === '{"ok":true}', 'replies as before');
ok(calls.some(c => c.method === 'POST' && c.url.includes('ai_usage') && /"feature":"chat"/.test(c.body) && /"status":"pending"/.test(c.body)), 'reserves a usage row labeled with the feature');
ok(calls.some(c => c.method === 'PATCH' && /"status":"done"/.test(c.body) && /"cost_usd":0.025/.test(c.body)), 'settles the real cost (10k in + 500 out at Sonnet prices = $0.025)');
spentRows = [{cost_usd: 30}, {cost_usd: 0.06}]; const n0 = calls.filter(c => c.url.includes('anthropic')).length;
const r2 = await handler(req({input: 'hello'})); const j2 = await r2.json();
ok(r2.status === 402 && j2.code === 'budget_reached' && calls.filter(c => c.url.includes('anthropic')).length === n0, 'over budget: 402 and Claude is not called');
spentRows = [{cost_usd: 1}]; down = true;
const r3 = await handler(req({input: 'hello'}));
ok(r3.status === 502 && calls.slice(-2).some(c => c.method === 'PATCH' && /"status":"failed"/.test(c.body)), 'network failure releases the reservation');
down = false; usageTable = false;
const r4 = await handler(req({input: 'hello'}));
ok(r4.status === 200, 'without the usage tables, AI works as before (fails open)');
console.log(bad ? bad + ' FAILED' : 'all ai function tests passed'); if (bad) Deno.exit(1);
