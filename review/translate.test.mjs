// node review/translate.test.mjs   -> the automatic translation of the script editor (review/translate.mjs) against a stand-in
// llm-mesh gateway: a tiny HTTP server on a free port answering GET /v1/models, POST /v1/chat/completions (OpenAI shape) and
// POST /v1/messages (Anthropic shape). No network, no cost, no key.
import http from 'node:http';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { createTranslator, registerTranslateRoutes, rankModels, matchModel, fixCues, cleanAnswer, buildPrompt, gatewayConfig, DOWN } from './translate.mjs';

let n = 0; const ok = (what) => { n++; console.log('ok   ' + what); };
/** A stand-in gateway. `reply(model, userText, body, req)` → text | { status, text }. → { url, calls, close, set } */
async function gateway(models, reply) {
  const calls = [], state = { models, reply };
  const srv = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c); const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : null;
    calls.push({ method: req.method, url: req.url, headers: req.headers, body });
    const json = (status, o) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.url === '/v1/models') return json(200, { data: state.models.map((id) => ({ id })) });
    const user = body.messages[body.messages.length - 1].content, r = await state.reply(body.model, user, body, req), status = (r && r.status) || 200, text = typeof r === 'string' ? r : r.text;
    if (status !== 200) return json(status, { error: { message: text } });
    if (req.url === '/v1/chat/completions') return json(200, { model: body.model, choices: [{ message: { role: 'assistant', content: text } }] });
    if (req.url === '/v1/messages') return json(200, { model: body.model, content: [{ type: 'text', text }] });
    json(404, { error: 'not found' });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { url: 'http://127.0.0.1:' + srv.address().port, calls, set: (o) => Object.assign(state, o), close: () => new Promise((r) => srv.close(r)) };
}
const passage = (user) => user.split('\n').pop(); // the last line of the user message is the passage itself
const upper = (model, user) => 'EN ' + passage(user).toUpperCase();

// ---- pure helpers
assert.deepEqual(rankModels(['gpt-9-high', 'gemini-4-flash-low', 'claude-haiku-5-high', 'claude-haiku-5-low', 'claude-opus-7', 'text-embedding-3']), ['claude-haiku-5-low', 'claude-haiku-5-high', 'gemini-4-flash-low', 'claude-opus-7', 'gpt-9-high']);
assert.deepEqual(rankModels(['gemini-4-hydrogen-high', 'gemini-4-flash', 'gemini-4-flash-low', 'muse-ember-1.0']).slice(0, 2), ['gemini-4-flash-low', 'gemini-4-flash']);
assert.deepEqual(rankModels(['muse-ember-1.0', 'gemini-4-hydrogen-high'])[0], 'muse-ember-1.0'); // nothing fast: the first of the catalog
assert.equal(rankModels(['claude-haiku-5-low', 'google/gemini-4-hydrogen-high'], 'gemini-4-hydrogen-high')[0], 'google/gemini-4-hydrogen-high');
assert.equal(rankModels(['a', 'b'], 'not-listed')[0], 'not-listed');
assert.equal(matchModel('Haiku-5', ['claude-haiku-5-low']), 'claude-haiku-5-low');
ok('model choice: Haiku low first, then Gemini flash low, then the rest; LIVE_TRANSLATE_MODEL goes first');

assert.equal(fixCues('Un ◆manuel, trois ◆lectures.', 'One ◆manual, three ◆readings.'), 'One ◆manual, three ◆readings.');
assert.equal(fixCues('Un ◆manuel.', 'One ◆ manual.'), 'One ◆manual.');
const put = fixCues('Un seul ◆manuel, trois lectures.', 'One manual, three readings.');
assert.equal(put.split('◆').length - 1, 1); assert.equal(put.split('◆').join(''), 'One manual, three readings.'); assert.match(put, /(^| )◆\S/);
assert.equal(fixCues('◆Bonjour à tous.◆', 'Hello everyone.'), '◆Hello everyone.◆');
assert.equal(fixCues('Bonjour.', 'Hello ◆ there. ¶ § x'), 'Hello there. x');
assert.equal(cleanAnswer('```\n« Bonjour à tous. »\n```'), 'Bonjour à tous.'); assert.equal(cleanAnswer('Translation: "Hello."'), 'Hello.');
ok('the ◆ of a passage are kept, or put back at the same share on a word start; ¶ and § never come back');

const pr = buildPrompt({ from: 'fr', to: 'en', text: 'Bienvenue à ◆/dev/mtl 2026.', before: 'Avant.', after: 'Après.', was: 'Welcome ◆here.', ref: { fr: ['Bonjour.'], en: ['Hello.'], check: 'never "M&A"' } });
assert.match(pr.system, /\/dev\/mtl/); assert.match(pr.system, /exactly 1 "◆"/); assert.match(pr.user, /Previous passage.*Avant\./); assert.match(pr.user, /Next passage.*Après\./); assert.match(pr.user, /never "M&A"/); assert.match(pr.user, /Welcome here\./);
assert.equal(pr.user.split('\n').pop(), 'Bienvenue à ◆/dev/mtl 2026.');
assert.deepEqual(gatewayConfig({ LLM_MESH_URL: 'http://x:1/', H2A_GATEWAY_TOKEN: 't', LLM_API_STYLE: 'anthropic', LIVE_TRANSLATE_MODEL: 'm' }), { baseUrl: 'http://x:1', token: 't', style: 'anthropic', model: 'm', timeoutMs: 15000 });
assert.equal(gatewayConfig({}).baseUrl, 'http://127.0.0.1:3002');
ok('the prompt carries the glossary rule, the ◆ count, the neighbours and the notes of the chapter; settings come from the env');

// ---- OpenAI shape
const g = await gateway(['gemini-4-hydrogen-high', 'claude-haiku-5-low', 'gemini-4-flash-low'], upper);
{
  const tr = createTranslator({ env: { LLM_MESH_URL: g.url, LLM_MESH_TOKEN: 'secret-token' } });
  const r = await tr.translate({ from: 'fr', to: 'en', segments: [{ text: 'Un seul ◆manuel.', before: 'Avant.' }, { text: 'Trois lectures.' }, { text: ' ' }] });
  assert.equal(r.model, 'claude-haiku-5-low'); assert.deepEqual(r.segments.map((s) => s.text), ['EN UN SEUL ◆MANUEL.', 'EN TROIS LECTURES.', '']);
  const posts = g.calls.filter((c) => c.method === 'POST');
  assert.equal(posts.length, 2); assert.ok(posts.every((c) => c.url === '/v1/chat/completions' && c.headers.authorization === 'Bearer secret-token' && c.body.model === 'claude-haiku-5-low' && c.body.max_tokens <= 1024));
  assert.equal(posts[0].body.reasoning_effort, undefined); // the id already says "low"
  assert.equal(g.calls.filter((c) => c.url === '/v1/models').length, 1);
  assert.ok(!JSON.stringify(r).includes('secret-token'));
  ok('OpenAI shape: the catalog is read, a Haiku low is chosen, one request per passage with the Bearer token, an empty passage costs nothing');
}
{ // a model that is listed but does not answer ("Not logged in"): the next one takes over, and is first the next time
  g.calls.length = 0; g.set({ reply: (model, user) => (/haiku/.test(model) ? { status: 401, text: 'Not logged in' } : upper(model, user)) });
  const tr = createTranslator({ baseUrl: g.url, env: {} });
  const r = await tr.translate({ from: 'fr', to: 'en', segments: [{ text: 'Bonjour.' }] });
  assert.equal(r.model, 'gemini-4-flash-low'); assert.equal(r.segments[0].text, 'EN BONJOUR.');
  const r2 = await tr.translate({ from: 'fr', to: 'en', segments: [{ text: 'Merci.' }] });
  assert.equal(r2.model, 'gemini-4-flash-low'); assert.equal(g.calls.filter((c) => c.method === 'POST' && /haiku/.test(c.body.model)).length, 1);
  ok('a listed model that fails (« Not logged in ») is left aside: the fast Gemini answers, and is asked first afterwards');
}
{ // forced model; a gateway that refuses the extra parameters gets the plain request
  g.calls.length = 0; g.set({ reply: (model, user, body) => (body.reasoning_effort ? { status: 400, text: 'unknown parameter' } : upper(model, user)) });
  const tr = createTranslator({ env: { LLM_MESH_URL: g.url, LIVE_TRANSLATE_MODEL: 'gemini-4-hydrogen' } });
  const r = await tr.translate({ from: 'fr', to: 'en', segments: [{ text: 'Bonjour.' }] });
  assert.equal(r.model, 'gemini-4-hydrogen-high'); const posts = g.calls.filter((c) => c.method === 'POST');
  assert.equal(posts.length, 1); assert.equal(posts[0].body.reasoning_effort, undefined); // "high" is in the id: no effort asked
  g.calls.length = 0; g.set({ models: ['muse-ember-1.0'] });
  const r3 = await createTranslator({ baseUrl: g.url, env: {} }).translate({ from: 'en', to: 'fr', segments: [{ text: 'Hello.' }] });
  assert.equal(r3.model, 'muse-ember-1.0'); const p3 = g.calls.filter((c) => c.method === 'POST'); assert.equal(p3.length, 2); assert.equal(p3[0].body.reasoning_effort, 'low'); assert.equal(p3[1].body.reasoning_effort, undefined);
  ok('LIVE_TRANSLATE_MODEL forces the model; a low effort is asked when the id has none, and dropped when the gateway refuses it');
}
{ // the model lost the ◆, answered in quotes: the passage still has its ◆
  g.set({ models: ['claude-haiku-5-low'], reply: () => '"One manual, three readings."' });
  const r = await createTranslator({ baseUrl: g.url, env: {} }).translate({ from: 'fr', to: 'en', segments: [{ text: 'Un seul ◆manuel, trois ◆lectures.' }] });
  assert.equal(r.segments[0].text.split('◆').length - 1, 2); assert.equal(r.segments[0].text.split('◆').join(''), 'One manual, three readings.');
  ok('a translation that lost its ◆ gets them back (same count)');
}
// ---- Anthropic shape
{
  g.calls.length = 0; g.set({ models: ['claude-haiku-5-low'], reply: upper });
  const tr = createTranslator({ env: { LLM_MESH_URL: g.url, LLM_API_STYLE: 'anthropic', ANTHROPIC_API_KEY: 'k-123' } });
  const r = await tr.translate({ from: 'fr', to: 'en', segments: [{ text: 'Bonjour.' }] });
  const post = g.calls.find((c) => c.method === 'POST');
  assert.equal(r.segments[0].text, 'EN BONJOUR.'); assert.equal(post.url, '/v1/messages'); assert.equal(post.headers['x-api-key'], 'k-123'); assert.equal(post.headers['anthropic-version'], '2023-06-01'); assert.ok(typeof post.body.system === 'string' && post.body.messages.length === 1);
  ok('Anthropic shape: POST /v1/messages with system + one user message, text blocks read back');
}
// ---- the route
{
  g.calls.length = 0; g.set({ models: ['claude-haiku-5-low'], reply: upper });
  const api = new Hono(), script = { chapters: [{ id: 'a/b', fr: ['Bonjour.'], en: ['Hello.'], check: 'note-of-the-author' }] };
  registerTranslateRoutes(api, { env: { LLM_MESH_URL: g.url }, store: { readScript: () => script, scenarioName: () => 'full-track' } });
  const call = (body) => api.fetch(new Request('http://local/translate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  const r = await call({ chapter: 'a/b', from: 'fr', to: 'en', segments: [{ text: 'Bonjour à ◆tous.', before: 'x', after: 'y' }] }), j = await r.json();
  assert.equal(r.status, 200); assert.deepEqual(j, { ok: true, model: 'claude-haiku-5-low', segments: [{ text: 'EN BONJOUR À ◆TOUS.' }] });
  const sent = g.calls.find((c) => c.method === 'POST').body.messages[1].content; assert.match(sent, /note-of-the-author/); assert.match(sent, /FR: Bonjour\./);
  assert.equal((await call({ from: 'fr', to: 'fr', segments: [{ text: 'x' }] })).status, 400); assert.equal((await call({ from: 'fr', to: 'en', segments: [] })).status, 400);
  const st = await (await api.fetch(new Request('http://local/translate/status'))).json(); assert.equal(st.available, true); assert.equal(st.model, 'claude-haiku-5-low');
  ok('POST /translate answers { ok, model, segments } and sends the chapter\'s reference text and notes; bad requests are refused');
  // every model fails
  g.set({ reply: () => ({ status: 500, text: 'boom' }) });
  const bad = await call({ from: 'fr', to: 'en', segments: [{ text: 'Bonjour.' }] }), bj = await bad.json();
  assert.equal(bad.status, 502); assert.equal(bj.ok, false); assert.equal(bj.code, 'error'); assert.match(bj.error, /aucun modèle/);
  ok('a gateway whose models all fail gives one clean error, after one try per model');
}
// ---- slow gateway: one deadline
{
  g.calls.length = 0; g.set({ models: ['claude-haiku-5-low'], reply: (m, u) => new Promise((r) => setTimeout(() => r(upper(m, u)), 1500)) });
  const t0 = Date.now(), e = await createTranslator({ baseUrl: g.url, timeoutMs: 300, env: {} }).translate({ from: 'fr', to: 'en', segments: [{ text: 'Bonjour.' }] }).then(() => null, (x) => x);
  assert.ok(e && e.code === 'timeout' && Date.now() - t0 < 1200); assert.equal(g.calls.filter((c) => c.method === 'POST').length, 1);
  ok('a gateway that is too slow: timeout after the deadline, no second try');
}
await new Promise((r) => setTimeout(r, 1300)); await g.close();
// ---- gateway down
{
  const api = new Hono(); registerTranslateRoutes(api, { env: { LLM_MESH_URL: g.url }, store: { readScript: () => ({ chapters: [] }) } });
  const t0 = Date.now(), r = await api.fetch(new Request('http://local/translate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ from: 'fr', to: 'en', segments: [{ text: 'Bonjour.' }] }) })), j = await r.json();
  assert.equal(r.status, 503); assert.deepEqual(j, { ok: false, code: 'gateway-down', error: DOWN }); assert.equal(DOWN, 'traduction indisponible : passerelle llm-mesh arrêtée'); assert.ok(Date.now() - t0 < 2000);
  const st = await (await api.fetch(new Request('http://local/translate/status'))).json(); assert.equal(st.available, false); assert.equal(st.code, 'gateway-down');
  ok('gateway stopped: « ' + DOWN + ' », at once (' + (Date.now() - t0) + ' ms), no retry');
}
console.log('translate: ' + n + ' checks passed');
