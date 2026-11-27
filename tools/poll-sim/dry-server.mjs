// Local stack for `run.mjs --dry`: no production call, no real e-mail.
//   front (one loopback port)
//     /sondage/                  the built participant page (site/sondage/index.html), its API origin rewritten to this front
//     /idp/*                     a fake OIDC provider that signs the `login_hint` address in at once (Ed25519 id_token)
//     /api/polls/admin/mode      answered here ONLY when the bundle does not implement it yet (mock: rehearsal)
//     /api/polls/admin/inject    idem: the mock signs a synthetic participant in through the fake IdP and POSTs /api/polls/submit
//     everything else            proxied to the real service bundle review/remote/dist/server.mjs (child process, temp SQLite)
// Usage as a module: const dry = await startDryStack({ repoRoot }); ... await dry.close();
// Standalone:        node tools/poll-sim/dry-server.mjs   (prints the URLs, Ctrl-C to stop)
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const listen = (handler, port = 0) => new Promise((res, rej) => { const s = http.createServer(handler); s.on('error', rej); s.listen(port, '127.0.0.1', () => res(s)); });
const freePort = async () => { const s = await listen(() => {}); const p = s.address().port; await new Promise((r) => s.close(r)); return p; };

export async function startDryStack({ repoRoot, adminToken = 'dry-' + crypto.randomBytes(12).toString('hex'), quiet = true } = {}) {
  const bundle = path.join(repoRoot, 'review/remote/dist/server.mjs');
  const pagePath = process.env.POLL_SIM_PAGE ? path.resolve(process.env.POLL_SIM_PAGE) : path.join(repoRoot, 'site/sondage/index.html'); // POLL_SIM_PAGE=site/sondage/b/index.html: variant B
  if (!fs.existsSync(bundle)) throw new Error('missing ' + bundle + ' — run: npm --prefix review run remote:build');
  if (!fs.existsSync(pagePath)) throw new Error('missing ' + pagePath + ' — run: node tools/build-site.mjs');

  const upstreamPort = await freePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poll-sim-dry-'));
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'dry1', alg: 'EdDSA', use: 'sig' };
  const codes = new Map();
  let frontUrl = '';
  const mocked = { mode: false, inject: false };
  let injectedCount = 0;

  const idToken = (email, nonce) => {
    const t = Math.floor(Date.now() / 1000);
    const head = b64u(JSON.stringify({ alg: 'EdDSA', kid: 'dry1', typ: 'JWT' }));
    const body = b64u(JSON.stringify({ iss: frontUrl + '/idp', aud: 'keynote-feedbacks', sub: 'dry-' + crypto.createHash('sha256').update(email).digest('hex').slice(0, 24), email, email_verified: true, name: 'Sim', nonce, iat: t, exp: t + 300 }));
    return head + '.' + body + '.' + b64u(crypto.sign(null, Buffer.from(head + '.' + body), privateKey));
  };

  const idp = async (req, res, u) => {
    const json = (o, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    const base = frontUrl + '/idp';
    if (u.pathname === '/idp/.well-known/openid-configuration') return json({ issuer: base, authorization_endpoint: base + '/authorize', token_endpoint: base + '/token', jwks_uri: base + '/jwks.json', end_session_endpoint: base + '/end_session' });
    if (u.pathname === '/idp/jwks.json') return json({ keys: [jwk] });
    if (u.pathname === '/idp/authorize') {
      const email = (u.searchParams.get('login_hint') || 'anon-' + crypto.randomBytes(4).toString('hex') + '@dry.test').toLowerCase();
      const code = crypto.randomBytes(12).toString('hex');
      codes.set(code, { nonce: u.searchParams.get('nonce') || '', email });
      const back = new URL(u.searchParams.get('redirect_uri') || frontUrl);
      back.searchParams.set('code', code); back.searchParams.set('state', u.searchParams.get('state') || ''); back.searchParams.set('iss', base);
      res.writeHead(302, { location: back.toString() }); return res.end();
    }
    if (u.pathname === '/idp/token') {
      let raw = ''; for await (const ch of req) raw += ch;
      const code = new URLSearchParams(raw).get('code') || '', tx = codes.get(code); codes.delete(code);
      if (!tx) return json({ error: 'invalid_grant' }, 400);
      return json({ access_token: 'at', token_type: 'Bearer', id_token: idToken(tx.email, tx.nonce) });
    }
    if (u.pathname === '/idp/end_session') { res.writeHead(302, { location: u.searchParams.get('post_logout_redirect_uri') || '/' }); return res.end(); }
    res.writeHead(404); res.end();
  };

  const upstream = (p) => 'http://127.0.0.1:' + upstreamPort + p;
  const tokenOk = (req) => {
    const h = String(req.headers.authorization || ''), cand = h.toLowerCase().startsWith('bearer ') ? h.slice(7).trim() : String(req.headers['x-admin-token'] || '');
    const a = Buffer.from(cand), b = Buffer.from(adminToken);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  };
  // Mock of the inject route: a synthetic participant goes through the fake IdP, then the real /api/polls/submit.
  const mockInject = async (body) => {
    if (body && body.step === 'arrive') return { status: 200, json: { ok: true, step: 'arrive' } };
    const n = ++injectedCount, email = 'inject-' + n + '-' + crypto.randomBytes(3).toString('hex') + '@dry.test';
    let cookie = '';
    let r = await fetch(upstream('/auth/login?login_hint=' + encodeURIComponent(email)), { redirect: 'manual' });
    const tx = (r.headers.getSetCookie() || []).map((c) => c.split(';')[0]).join('; ');
    r = await fetch(r.headers.get('location'), { redirect: 'manual' });
    r = await fetch(r.headers.get('location').replace(frontUrl, 'http://127.0.0.1:' + upstreamPort), { redirect: 'manual', headers: { cookie: tx } });
    cookie = (r.headers.getSetCookie() || []).map((c) => c.split(';')[0]).filter((c) => !c.endsWith('=')).join('; ');
    const payload = body && body.answers ? body : null;
    if (!payload) return { status: 400, json: { code: 'mock_needs_answers', error: 'the dry mock needs a full participant body' } };
    const { index, seed, runId, step, ...clean } = payload;
    const s = await fetch(upstream('/api/polls/submit'), { method: 'POST', headers: { cookie, 'content-type': 'application/json', 'x-review': '1' }, body: JSON.stringify(clean) });
    return { status: s.status, json: await s.json().catch(() => ({})) };
  };

  const readBody = async (req) => { const chunks = []; for await (const ch of req) chunks.push(ch); return Buffer.concat(chunks); };
  const front = await listen(async (req, res) => {
    try {
      const u = new URL(req.url || '/', frontUrl);
      if (u.pathname.startsWith('/idp/')) return await idp(req, res, u);
      if (u.pathname === '/sondage' || u.pathname === '/sondage/' || u.pathname === '/sondage/index.html') {
        const html = fs.readFileSync(pagePath, 'utf8').split('https://feedbacks.sent-tech.ca').join(frontUrl);
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return res.end(html);
      }
      const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await readBody(req);
      const headers = { ...req.headers }; delete headers.host; delete headers.connection; delete headers['content-length'];
      const isMode = u.pathname === '/api/polls/admin/mode', isInject = u.pathname === '/api/polls/admin/inject';
      if ((isMode && mocked.mode) || (isInject && mocked.inject) || ((isMode || isInject) && !(await probe(u.pathname, req.method)))) {
        if (isMode) mocked.mode = true; else mocked.inject = true;
        const send = (status, o) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
        if (!tokenOk(req)) return send(req.headers.authorization || req.headers['x-admin-token'] ? 403 : 401, { code: 'forbidden', error: 'admin token required' });
        if (isMode) return send(200, { mode: 'rehearsal', mock: true });
        let parsed = null; try { parsed = JSON.parse(body.toString('utf8') || '{}'); } catch { return send(400, { code: 'invalid_json' }); }
        const out = await mockInject(parsed); return send(out.status, { ...out.json, mock: true });
      }
      const r = await fetch(upstream(u.pathname + u.search), { method: req.method, headers, body, redirect: 'manual', duplex: 'half' });
      const out = {}; r.headers.forEach((v, k) => { if (k !== 'set-cookie' && k !== 'content-encoding' && k !== 'content-length' && k !== 'transfer-encoding') out[k] = v; });
      const sc = r.headers.getSetCookie(); if (sc.length) out['set-cookie'] = sc;
      res.writeHead(r.status, out);
      if (!r.body) return res.end();
      const reader = r.body.getReader(); req.on('close', () => reader.cancel().catch(() => {}));
      for (;;) { const { done, value } = await reader.read(); if (done) break; res.write(value); }
      res.end();
    } catch (e) { if (!res.headersSent) res.writeHead(502); res.end(String(e && e.message || e)); }
  });
  frontUrl = 'http://127.0.0.1:' + front.address().port;

  // Does the bundle implement this admin route? (404 = not yet; anything else = yes). Asked once per route.
  const known = new Map();
  async function probe(pathname, method) {
    const k = method + ' ' + pathname; if (known.has(k)) return known.get(k);
    const r = await fetch(upstream(pathname), { method, headers: { 'x-review': '1', 'content-type': 'application/json' }, body: method === 'GET' ? undefined : '{}' }).catch(() => null);
    const yes = !!r && r.status !== 404; known.set(k, yes); return yes;
  }

  const child = spawn(process.execPath, [bundle], {
    env: { PATH: process.env.PATH, HOME: process.env.HOME, PUBLIC_URL: frontUrl, SITE_URL: frontUrl + '/sondage/', SITE_ORIGINS: frontUrl, OIDC_ISSUER: frontUrl + '/idp', DATA_DIR: dataDir, PORT: String(upstreamPort), HOST: '127.0.0.1', ADMIN_ANALYSIS_TOKEN: adminToken, POLL_ADMIN_TOKEN: adminToken, POLL_WRITES_PER_MINUTE: '240', POLL_MODE: 'rehearsal' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  process.on('exit', () => { try { child.kill(); } catch { /* gone */ } });
  let childLog = '';
  child.stdout.on('data', (d) => { childLog += d; if (!quiet) process.stdout.write('[svc] ' + d); });
  child.stderr.on('data', (d) => { childLog += d; if (!quiet) process.stderr.write('[svc] ' + d); });
  const t0 = Date.now();
  for (;;) {
    if (child.exitCode !== null) throw new Error('local service exited early:\n' + childLog.slice(-800));
    const ok = await fetch(upstream('/healthz')).then((r) => r.ok).catch(() => false);
    if (ok) break;
    if (Date.now() - t0 > 15000) { child.kill(); throw new Error('local service did not start:\n' + childLog.slice(-800)); }
    await new Promise((r) => setTimeout(r, 150));
  }
  return {
    target: frontUrl, pollUrl: frontUrl + '/sondage/', adminToken, mocked,
    close: async () => { child.kill('SIGTERM'); front.closeAllConnections?.(); await new Promise((r) => front.close(r)); try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* ignore */ } },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const dry = await startDryStack({ repoRoot, quiet: false, ...(process.env.POLL_ADMIN_TOKEN ? { adminToken: process.env.POLL_ADMIN_TOKEN.trim() } : {}) });
  console.log('dry stack: page ' + dry.pollUrl + '   api ' + dry.target + '   (admin token generated, not printed)');
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { await dry.close(); process.exit(0); });
}
