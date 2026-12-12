// Run: deno run --allow-env --allow-net --allow-read --no-check tests/studio-function.test.ts  (no network: Supabase and Anthropic are simulated)
const calls: {url: string; method: string; body: string}[] = [];
let spentRows = [{cost_usd: 1.2}];
let budget = 30;
const realFetch = globalThis.fetch;
const sse = (evs: unknown[]) => new ReadableStream({start(c){ const e = new TextEncoder(); for (const ev of evs) c.enqueue(e.encode('event: x\ndata: ' + JSON.stringify(ev) + '\n\n')); c.close(); }});
const PAGE = 'Our 2024 survey found that students who took part in sustained arts programs reported 12% higher engagement in school than their peers.';
const FINAL = 'Notes.\n{"findings":[{"finding":"Higher engagement","stat":"12%","quote":"reported 12% higher engagement in school","url":"https://example.org/study","title":"Study","publisher":"Ex","date":"2024","kind":"study"}],"summary":"s","unavailable":[]}';
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input); const method = (init && init.method) || (input instanceof Request ? input.method : 'GET');
  const body = init && typeof init.body === 'string' ? init.body : '';
  calls.push({url, method, body});
  const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), {status: s, headers: {'content-type': 'application/json'}});
  if (url.includes('/auth/v1/user')) return J({id: 'u1', email: 'staff@example.org', aud: 'authenticated', role: 'authenticated'});
  if (url.includes('/rest/v1/ai_settings')) return J({id: 1, monthly_budget: budget, research_default: false, max_searches: 3, max_fetches: 2});
  if (url.includes('/rest/v1/ai_usage') && method === 'POST') return J({id: 77}, 201);
  if (url.includes('/rest/v1/ai_usage') && method === 'PATCH') return J([], 200);
  if (url.includes('/rest/v1/ai_usage')) return J(spentRows);
  if (url.includes('api.anthropic.com')) {
    const evs = [
      {type: 'message_start', message: {usage: {input_tokens: 20000, output_tokens: 1}}},
      {type: 'content_block_start', index: 0, content_block: {type: 'server_tool_use', name: 'web_search', id: 's1', input: {}}},
      {type: 'content_block_delta', index: 0, delta: {type: 'input_json_delta', partial_json: '{"query": "arts programs student '}},
      {type: 'content_block_delta', index: 0, delta: {type: 'input_json_delta', partial_json: 'engagement study"}'}},
      {type: 'content_block_stop', index: 0},
      {type: 'content_block_start', index: 1, content_block: {type: 'web_search_tool_result', tool_use_id: 's1', content: [{type: 'web_search_result', url: 'https://example.org/study', title: 'Study', page_age: '2024'}, {type: 'web_search_result', url: 'https://other.example/x', title: 'Other'}]}},
      {type: 'content_block_stop', index: 1},
      {type: 'content_block_start', index: 2, content_block: {type: 'server_tool_use', name: 'web_fetch', id: 'f1', input: {}}},
      {type: 'content_block_delta', index: 2, delta: {type: 'input_json_delta', partial_json: '{"url":"https://example.org/study"}'}},
      {type: 'content_block_stop', index: 2},
      {type: 'content_block_start', index: 3, content_block: {type: 'web_fetch_tool_result', tool_use_id: 'f1', content: {type: 'web_fetch_result', url: 'https://example.org/study', content: {type: 'document', source: {type: 'text', media_type: 'text/plain', data: PAGE}, title: 'Arts and Engagement Study'}}}},
      {type: 'content_block_stop', index: 3},
      {type: 'content_block_start', index: 4, content_block: {type: 'text', text: ''}},
      {type: 'content_block_delta', index: 4, delta: {type: 'text_delta', text: FINAL}},
      {type: 'content_block_stop', index: 4},
      {type: 'message_delta', delta: {stop_reason: 'end_turn'}, usage: {output_tokens: 900, server_tool_use: {web_search_requests: 1}}},
      {type: 'message_stop'},
    ];
    return new Response(sse(evs), {status: 200, headers: {'content-type': 'text/event-stream'}});
  }
  return realFetch(input, init);
}) as typeof fetch;
let handler: (r: Request) => Promise<Response> = async () => new Response('');
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: any) => { handler = h; return {finished: Promise.resolve()}; };
Deno.env.set('SUPABASE_URL', 'https://fake.supabase.co'); Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'service'); Deno.env.set('ANTHROPIC_API_KEY', 'sk-test');
await import('../supabase/functions/studio/index.ts');
const req = (b: unknown, auth = true) => new Request('http://x/studio', {method: 'POST', headers: auth ? {Authorization: 'Bearer t'} : {}, body: JSON.stringify(b)});
let bad = 0; const ok = (c: boolean, m: string) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m); };

ok((await handler(req({task: 'status'}, false))).status === 401, 'signed-out requests are refused');
const st = await (await handler(req({task: 'status'}))).json();
ok(st.budget === 30 && st.spent === 1.2 && st.settings.max_searches === 3, 'status: month spending and settings');
const res = await handler(req({task: 'research', topic: 'arts and student engagement', audience: 'corporate partners', urls: ['https://example.org/study', 'javascript:alert(1)']}));
ok(res.headers.get('content-type') === 'application/x-ndjson', 'research streams NDJSON');
const lines = (await res.text()).trim().split('\n').map(l => JSON.parse(l));
const prog = lines.filter(l => l.type === 'progress').map(l => l.text);
console.log('   progress:', prog.join(' | '));
ok(prog.includes('Searched: arts programs student engagement study') && prog.includes('Found 2 results') && prog.includes('Opening example.org') && prog.includes('Read: Arts and Engagement Study'), 'one progress line per real operation');
const done = lines.find(l => l.type === 'done');
ok(done && /"findings"/.test(done.text), 'final text returned');
const src = done.sources.find((s: {url: string}) => s.url === 'https://example.org/study');
ok(src && src.title === 'Arts and Engagement Study' && /reported 12% higher engagement in school/.test(src.excerpt), 'the quote was checked against the page text that was read');
ok(done.usage.searches === 1 && done.usage.fetches === 1, 'searches and page reads counted');
ok(Math.abs(done.cost - (20000 * 2 + 900 * 10) / 1e6 - 0.01) < 0.0005, 'cost: tokens at Sonnet prices plus one search (' + done.cost + ')');
const api = calls.find(c => c.url.includes('api.anthropic.com'))!;
const sent = JSON.parse(api.body);
ok(sent.tools[0].max_uses === 3 && sent.tools[1].max_uses === 2, 'search and page-read limits from the administrator settings');
ok(!/javascript:/.test(sent.messages[0].content) && /https:\/\/example.org\/study/.test(sent.messages[0].content), 'only http(s) links are passed on');
ok(calls.some(c => c.url.includes('/rest/v1/ai_usage') && c.method === 'POST' && /"status":"pending"/.test(c.body)), 'a pending usage row is reserved first');
ok(calls.some(c => c.url.includes('/rest/v1/ai_usage') && c.method === 'PATCH' && /"status":"done"/.test(c.body) && /"searches":1/.test(c.body)), 'the usage row is settled with the real cost');
/* budget reached */
spentRows = [{cost_usd: 29.9}, {cost_usd: 0.25}]; const n0 = calls.filter(c => c.url.includes('anthropic')).length;
const r2 = await handler(req({task: 'research', topic: 'x'}));
const j2 = await r2.json();
ok(r2.status === 402 && j2.code === 'budget_reached', 'over budget: refused with budget_reached');
ok(calls.filter(c => c.url.includes('anthropic')).length === n0, 'over budget: Anthropic is never called');
ok(calls.some(c => c.method === 'PATCH' && /"status":"failed"/.test(c.body)), 'over budget: the reservation is released');
console.log(bad ? bad + ' FAILED' : 'all studio function tests passed');
if (bad) Deno.exit(1);
