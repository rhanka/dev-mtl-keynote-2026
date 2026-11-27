// End-to-end check of the online comments in a headless Chromium, on three short-lived loopback servers:
//   a fake IdP (discovery, an /authorize that signs "Ada" in at once, token endpoint, JWKS with an Ed25519 key),
//   the comments service itself (src/app.ts over an in-memory SQLite),
//   and a site built with REVIEW_REMOTE, served as is except that the service URL it was built with is replaced by
//   the address of the service of this run (review/config.js and the connect-src of the page's CSP).
// Run:  PLAYWRIGHT_CORE=<path to playwright-core> node review/remote/build.mjs --e2e --site <built site dir>
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { openDb } from '../src/db.ts';
import { createOidc } from '../src/oidc.ts';
import { createApp } from '../src/app.ts';
import { listener } from '../src/http.ts';

const arg = (n: string) => { const k = process.argv.indexOf(n); return k > 0 ? process.argv[k + 1] : ''; };
const siteDir = path.resolve(arg('--site') || 'site'), shots = arg('--shots');
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const exe = process.env.CHROMIUM || fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0];
let failed = 0; const ok = (cond: unknown, what: string) => { console.log((cond ? 'ok   ' : 'FAIL ') + what); if (!cond) failed++; };
const listen = (h: http.RequestListener) => new Promise<{ url: string; close: () => void }>((res) => { const s = http.createServer(h); s.listen(0, '127.0.0.1', () => res({ url: 'http://127.0.0.1:' + (s.address() as { port: number }).port, close: () => s.close() })); });

const built = (/"remote":"([^"]+)"/.exec(fs.readFileSync(path.join(siteDir, 'review/config.js'), 'utf8')) || [])[1];
if (!built) { console.error('not a site built with REVIEW_REMOTE: ' + siteDir); process.exit(1); }

// ---- fake IdP ----
const { publicKey, privateKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519', extractable: true }), jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'EdDSA', use: 'sig' };
const codes = new Map<string, string>(); let idpUrl = '';
const idp = await listen(async (req, res) => {
  const u = new URL(req.url || '/', idpUrl), json = (o: unknown) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (u.pathname === '/.well-known/openid-configuration') return json({ issuer: idpUrl, authorization_endpoint: idpUrl + '/authorize', token_endpoint: idpUrl + '/token', jwks_uri: idpUrl + '/jwks.json', end_session_endpoint: idpUrl + '/end_session' });
  if (u.pathname === '/jwks.json') return json({ keys: [jwk] });
  if (u.pathname === '/authorize') { const code = 'c' + Math.random().toString(36).slice(2); codes.set(code, u.searchParams.get('nonce') || ''); const back = new URL(u.searchParams.get('redirect_uri') || ''); back.searchParams.set('code', code); back.searchParams.set('state', u.searchParams.get('state') || ''); back.searchParams.set('iss', idpUrl); res.writeHead(302, { location: back.toString() }); return res.end(); }
  if (u.pathname === '/token') {
    let raw = ''; for await (const ch of req) raw += ch; const code = new URLSearchParams(raw).get('code') || '', nonce = codes.get(code); codes.delete(code);
    if (nonce === undefined) { res.writeHead(400, { 'content-type': 'application/json' }); return res.end('{"error":"invalid_grant"}'); }
    const t = Math.floor(Date.now() / 1000);
    return json({ access_token: 'at', token_type: 'Bearer', id_token: await new SignJWT({ sub: 'sub-ada', email: 'ada@example.org', email_verified: true, name: 'Ada L.', nonce }).setProtectedHeader({ alg: 'EdDSA', kid: 'k1' }).setIssuer(idpUrl).setAudience('keynote-feedbacks').setIssuedAt(t).setExpirationTime(t + 300).sign(privateKey) });
  }
  if (u.pathname === '/end_session') { res.writeHead(302, { location: u.searchParams.get('post_logout_redirect_uri') || '/' }); return res.end(); }
  res.writeHead(404); res.end();
});
idpUrl = idp.url;

// ---- the service and the site ----
let svcUrl = '', siteUrl = ''; const seen: string[] = [];
let handle: http.RequestListener = (q, r) => { r.writeHead(503); r.end(); };
const svc = await listen((q, r) => { seen.push(q.method + ' ' + (q.url || '').split('?')[0]); return handle(q, r); }); svcUrl = svc.url;
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.m4a': 'audio/mp4', '.vtt': 'text/vtt', '.woff2': 'font/woff2' };
const site = await listen((req, res) => {
  const p = decodeURIComponent(new URL(req.url || '/', siteUrl).pathname), f = path.normalize(path.join(siteDir, p === '/' ? 'index.html' : p));
  if (!f.startsWith(siteDir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
  const ext = path.extname(f); let body: Buffer | string = fs.readFileSync(f);
  if (ext === '.html' || f.endsWith(path.join('review', 'config.js'))) body = body.toString('utf8').split(built).join(svcUrl);
  res.writeHead(200, { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body);
});
siteUrl = site.url;
const db = openDb(':memory:'), oidc = createOidc({ issuer: idpUrl, clientId: 'keynote-feedbacks', redirectUri: svcUrl + '/auth/oauth/callback' });
const { app } = createApp({ publicUrl: svcUrl, siteUrl: siteUrl + '/', siteOrigins: [siteUrl], tenantId: 'sent-tech', workspaceId: 'dev-mtl-keynote-2026', sessionTtlSec: 3600, adminEmails: [], writesPerMinute: 100 }, { db, oidc });
handle = listener(app, svcUrl);

const browser = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader'] }), errors: string[] = [];
const shot = async (p: any, name: string) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await p.screenshot({ path: path.join(shots, name) }); } };
const open = async (ctx: any) => { const p = await ctx.newPage(); p.on('pageerror', (e: Error) => errors.push(String(e))); p.on('console', (m: any) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(siteUrl + '/#auto=0'); await p.waitForFunction(() => (window as any).Deck && document.querySelector('#view iframe.on') && document.querySelector('.rv-tg')); await p.waitForTimeout(2500); return p; };
const go = async (p: any, s: string, v: string) => { await p.evaluate(([s, v]: string[]) => (window as any).Deck.go(s, v), [s, v]); await p.waitForFunction(([s, v]: string[]) => { const st = (window as any).Deck.state(); return st.slide === s && st.view === v && !st.transition; }, [s, v]); await p.waitForTimeout(3000); };
const leaf = (p: any, txt: string) => p.evaluate((txt: string) => { const e = [...(document.querySelector('#view iframe.on') as HTMLIFrameElement).contentDocument!.querySelectorAll('.ss-stage *')].find((e) => e.children.length === 0 && (e.textContent || '').trim() === txt); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, txt);
const items = (p: any) => p.evaluate(() => [...document.querySelectorAll('.rv-menu .rv-mi')].map((e) => (e as HTMLElement).dataset.m + ':' + (e.textContent || '').replace(/\s+/g, ' ').trim()));
const TEXT = "D'après Andrej Karpathy, 2026", A = '[e2e] Ce libellé est-il clair pour la salle ?';

try {
  // ---- 1. anonymous visitor: the icon, one menu entry, nothing but /api/me asked
  const anonCtx = await browser.newContext({ viewport: { width: 1600, height: 900 } }), anon = await open(anonCtx);
  ok(await anon.evaluate(() => document.querySelectorAll('#hd .hd-rv button').length === 1 && document.querySelector('#hd .hd-rv')!.nextElementSibling === document.getElementById('lang')), 'one icon in the deck header, placed just before the language switch');
  await anon.click('#hd .hd-rv .rv-tg'); await anon.waitForSelector('.rv-menu'); await shot(anon, 'remote-1-signed-out.png');
  ok(JSON.stringify(await items(anon)) === JSON.stringify(['login:Se connecter↗']) && (await anon.evaluate(() => (document.querySelector('.rv-menu .rv-note') as HTMLElement).innerText.trim())) === 'Connectez-vous pour commenter', 'signed out: the menu says « Connectez-vous pour commenter » with the sign-in button and nothing else (' + JSON.stringify(await items(anon)) + ')');
  await anon.keyboard.press('Escape'); await anon.keyboard.press('c'); await anon.waitForTimeout(400);
  ok(await anon.evaluate(() => !document.body.classList.contains('rv-on')), 'signed out: C does not enter the comment mode');
  ok(seen.length > 0 && seen.every((s) => s === 'GET /api/me' || s === 'OPTIONS /api/me'), 'signed out: the page only asks who is signed in (' + [...new Set(seen)].join(', ') + ')');
  const direct = (await anonCtx.request.get(svcUrl + '/api/deck/threads', { headers: { origin: siteUrl } })).status();
  ok(direct === 401, 'signed out: the comments are not readable (HTTP ' + direct + ')');

  // ---- 2. sign-in through the IdP, back on the deck
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } }), p = await open(ctx);
  await go(p, 'delegation', 'two');
  await p.click('#hd .hd-rv .rv-tg'); await p.click('.rv-menu .rv-mi[data-m="login"]');
  await p.waitForURL((u: URL) => u.origin === siteUrl); await p.waitForFunction(() => (window as any).Deck && document.querySelector('.rv-tg')); await p.waitForTimeout(3000);
  const cookies = await ctx.cookies(svcUrl);
  ok(cookies.length === 1 && cookies[0].name === 'kc_session' && cookies[0].httpOnly && cookies[0].sameSite === 'Lax' && cookies[0].domain === '127.0.0.1', 'signed in: one HttpOnly, SameSite=Lax, host-only session cookie on the service (' + cookies.map((c: any) => c.name).join() + ')');
  ok((await ctx.cookies(siteUrl)).every((c: any) => c.httpOnly), 'no cookie readable by the page');
  await p.click('#hd .hd-rv .rv-tg'); await p.waitForSelector('.rv-menu'); await shot(p, 'remote-2-signed-in.png');
  ok(JSON.stringify(await items(p)) === JSON.stringify(['comment:CommenterC', 'logout:Se déconnecter · Ada L.↗']), 'signed in: Commenter and Se déconnecter, no text editing (' + JSON.stringify(await items(p)) + ')');
  await p.keyboard.press('Escape'); await p.keyboard.press('e'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => document.body.dataset.rv !== 'edit'), 'E does nothing online');

  // ---- 3. comment an element, find it again after a reload, and from the deck-wide list
  await go(p, 'delegation', 'two'); await p.click('#hd .hd-rv .rv-tg'); await p.click('.rv-menu .rv-mi[data-m="comment"]'); await p.waitForSelector('.st-review-panel');
  const at = await leaf(p, TEXT); await p.mouse.move(at[0], at[1]); await p.waitForTimeout(250); await p.mouse.click(at[0], at[1]);
  await p.waitForSelector('.rv-composer textarea'); await p.fill('.rv-composer textarea', A); await p.keyboard.press('Control+Enter');
  await p.waitForFunction(() => document.querySelectorAll('.st-review-layer__pin-anchor').length === 1);
  const panel = () => p.evaluate(() => ((document.querySelector('.st-review-panel') as HTMLElement) || {}).innerText || '');
  ok((await panel()).includes(A) && (await panel()).includes('Ada L.'), 'comment written: thread in the panel under the name of the account, one marker'); await p.waitForTimeout(500); await shot(p, 'remote-3-thread.png');
  const row = JSON.parse((db.prepare('SELECT json FROM comments').get() as { json: string }).json);
  ok(row.body === A && row.author.id === 'sub-ada' && row.author.displayLabel === 'Ada L.' && row.target.id === 'delegation:two' && row.tenant.workspaceId === 'dev-mtl-keynote-2026' && typeof row.target.sectionKey === 'string', 'stored in SQLite in the contract shape (' + row.target.id + ', author ' + row.author.id + ')');
  await p.reload(); await p.waitForFunction(() => (window as any).Deck && document.querySelector('.rv-tg')); await p.waitForTimeout(2500);
  ok(await p.evaluate(() => (document.querySelector('.rv-tg .rv-n') as HTMLElement).textContent === '1' && !(document.querySelector('.rv-tg .rv-n') as HTMLElement).hidden), 'after a reload the icon counts one open thread');
  await go(p, 'delegation', 'two'); await p.click('#hd .hd-rv .rv-tg'); await p.click('.rv-menu .rv-mi[data-m="comment"]'); await p.waitForSelector('.st-review-panel');
  await p.waitForFunction(() => document.querySelectorAll('.st-review-layer__pin-anchor').length === 1, null, { timeout: 15000 }).catch(async () => { console.log('     state:', JSON.stringify(await p.evaluate(() => ({ deck: (window as any).Deck.state(), rv: document.body.dataset.rv, pins: document.querySelectorAll('.st-review-layer__pin-anchor').length, panel: ((document.querySelector('.st-review-panel') as HTMLElement) || {}).innerText, bar: ((document.querySelector('.rv-bar') as HTMLElement) || {}).innerText })))); });
  ok((await panel()).includes(A), 'after a reload the thread and its marker are back');
  ok((await anonCtx.request.get(svcUrl + '/api/deck/threads', { headers: { origin: siteUrl } })).status() === 401, 'still nothing for the anonymous visitor');

  // ---- 4. sign-out
  await p.keyboard.press('Escape'); await p.click('#hd .hd-rv .rv-tg'); await p.click('.rv-menu .rv-mi[data-m="logout"]');
  await p.waitForURL((u: URL) => u.origin === siteUrl && !u.hash.includes('never')); await p.waitForFunction(() => (window as any).Deck && document.querySelector('.rv-tg')); await p.waitForTimeout(2500);
  await p.click('#hd .hd-rv .rv-tg'); await p.waitForSelector('.rv-menu');
  ok((await items(p))[0].startsWith('login:') && (await ctx.cookies(svcUrl)).length === 0, 'signed out: session cookie gone, the menu offers the sign-in again');
  ok(!errors.length, 'no console error' + (errors.length ? ': ' + errors.join(' | ').slice(0, 600) : ''));
} catch (e) { console.error(e); failed++; }
await browser.close(); idp.close(); svc.close(); site.close(); db.close();
console.log(failed ? failed + ' check(s) failed' : 'all checks passed'); process.exit(failed ? 1 : 0);
