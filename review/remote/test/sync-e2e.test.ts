// End-to-end cross-device sync test (Lot 2): two SEPARATE Playwright browser contexts
// (phone ?role=remote vs laptop ?role=speaker + ?role=screen — NO shared BroadcastChannel)
// talking through the real bundled service `node review/remote/dist/sync-server.mjs`
// configured with the environment variables documented in review/remote/SYNC.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { pkceChallenge } from '../src/oidc.ts';

const here = path.dirname(new URL(import.meta.url).pathname);
// Built test lives in review/remote/dist/test/sync-e2e.test.mjs -> repo root is 4 levels up.
const repoRoot = fs.existsSync(path.resolve(here, '../../../../site/index.html'))
  ? path.resolve(here, '../../../..')
  : path.resolve(here, '../../..');
const siteDir = path.join(repoRoot, 'site');
const syncBundle = path.join(repoRoot, 'review/remote/dist/sync-server.mjs');
const require = createRequire(import.meta.url);

function findPlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_CORE,
    path.join(repoRoot, 'node_modules/playwright-core'),
    'playwright-core',
  ].filter(Boolean) as string[];
  for (const c of candidates) {
    try { return require(c); } catch { /* try next */ }
  }
  return null;
}

function findChromium() {
  if (process.env.CHROMIUM && fs.existsSync(process.env.CHROMIUM)) return process.env.CHROMIUM;
  const globbed = fs.globSync((process.env.HOME || '') + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell');
  return globbed[0] || undefined;
}

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = (s.address() as net.AddressInfo).port;
      s.close(() => resolve(p));
    });
    s.on('error', reject);
  });
}

function listen(handler: http.RequestListener): Promise<{ url: string; close: () => Promise<void> }> {
  return new Promise((resolve) => {
    const srv = http.createServer(handler);
    srv.listen(0, '127.0.0.1', () => {
      const port = (srv.address() as net.AddressInfo).port;
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise<void>((done) => { srv.close(() => done()); srv.closeIdleConnections?.(); }),
      });
    });
  });
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.vtt': 'text/vtt; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

test('sync e2e: phone (role=remote) drives laptop (speaker/screen) across separate contexts via sync-server.mjs', { timeout: 60000 }, async (t) => {
  const pw = findPlaywright();
  const exe = findChromium();
  if (!pw || !exe || !fs.existsSync(path.join(siteDir, 'index.html')) || !fs.existsSync(syncBundle)) {
    t.skip('requires built site/, review/remote/dist/sync-server.mjs, playwright-core and chromium');
    return;
  }

  // 1. Fake loopback OIDC IdP (Ed25519 + PKCE S256 check)
  const { publicKey, privateKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519', extractable: true });
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'EdDSA', use: 'sig' };
  const codes = new Map<string, { nonce: string; challenge: string }>();
  let idpUrl = '';
  const idp = await listen(async (req, res) => {
    const u = new URL(req.url || '/', idpUrl);
    const json = (o: unknown, status = 200) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(o));
    };
    if (u.pathname === '/.well-known/openid-configuration') {
      return json({
        issuer: idpUrl,
        authorization_endpoint: idpUrl + '/authorize',
        token_endpoint: idpUrl + '/token',
        jwks_uri: idpUrl + '/jwks.json',
        end_session_endpoint: idpUrl + '/end_session',
      });
    }
    if (u.pathname === '/jwks.json') return json({ keys: [jwk] });
    if (u.pathname === '/authorize') {
      const code = 'c-' + Math.random().toString(36).slice(2);
      codes.set(code, {
        nonce: u.searchParams.get('nonce') || '',
        challenge: u.searchParams.get('code_challenge') || '',
      });
      const back = new URL(u.searchParams.get('redirect_uri') || '');
      back.searchParams.set('code', code);
      back.searchParams.set('state', u.searchParams.get('state') || '');
      back.searchParams.set('iss', idpUrl);
      res.writeHead(302, { location: back.toString() });
      return res.end();
    }
    if (u.pathname === '/token') {
      let raw = '';
      for await (const ch of req) raw += ch;
      const body = new URLSearchParams(raw);
      const code = body.get('code') || '';
      const tx = codes.get(code);
      codes.delete(code);
      if (!tx || body.get('client_id') !== 'keynote-sync' || pkceChallenge(body.get('code_verifier') || '') !== tx.challenge) {
        return json({ error: 'invalid_grant' }, 400);
      }
      const nowSec = Math.floor(Date.now() / 1000);
      const idToken = await new SignJWT({
        sub: 'sub-owner',
        email: 'owner@example.org',
        email_verified: true,
        name: 'Owner',
        nonce: tx.nonce,
      })
        .setProtectedHeader({ alg: 'EdDSA', kid: 'k1' })
        .setIssuer(idpUrl)
        .setAudience('keynote-sync')
        .setIssuedAt(nowSec)
        .setExpirationTime(nowSec + 300)
        .sign(privateKey);
      return json({ access_token: 'at', token_type: 'Bearer', id_token: idToken });
    }
    res.writeHead(404);
    res.end();
  });
  idpUrl = idp.url;

  // 2. Static deck server serving site/ with CSP connect-src allowing the local sync-server origin
  const syncPort = await getFreePort();
  const syncUrl = `http://127.0.0.1:${syncPort}`;
  let siteUrl = '';
  const siteSrv = await listen((req, res) => {
    const p = decodeURIComponent(new URL(req.url || '/', siteUrl).pathname);
    const f = path.normalize(path.join(siteDir, p === '/' ? 'index.html' : p));
    if (!f.startsWith(siteDir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) {
      res.writeHead(404);
      return res.end();
    }
    const ext = path.extname(f);
    let body: Buffer | string = fs.readFileSync(f);
    if (ext === '.html') {
      body = body.toString('utf8').replace(/connect-src ([^;"]+)/, (m, rest) => `connect-src ${rest} ${syncUrl}`);
    }
    res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  });
  siteUrl = siteSrv.url;

  // 3. Spawn real `node review/remote/dist/sync-server.mjs` with SYNC.md env vars
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kd-sync-e2e-'));
  const proc = spawn(process.execPath, [syncBundle], {
    env: {
      ...process.env,
      PUBLIC_URL: syncUrl,
      SITE_URL: siteUrl + '/',
      SITE_ORIGINS: siteUrl,
      OIDC_ISSUER: idpUrl,
      OIDC_CLIENT_ID: 'keynote-sync',
      ADMIN_EMAILS: 'owner@example.org',
      DATA_DIR: dataDir,
      PORT: String(syncPort),
      HOST: '127.0.0.1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const stopSyncServer = async () => {
    if (proc.exitCode !== null || proc.killed) return;
    proc.kill('SIGTERM');
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => { try { proc.kill('SIGKILL'); } catch { /* ignore */ } resolve(); }, 3000);
      proc.once('exit', () => { clearTimeout(timer); resolve(); });
    });
  };

  let browser: any = null;
  const shotsDir = process.env.SYNC_E2E_SHOTS || '';
  const shot = async (page: any, name: string) => {
    if (!shotsDir) return;
    fs.mkdirSync(shotsDir, { recursive: true });
    await page.screenshot({ path: path.join(shotsDir, name) });
  };

  try {
    // Wait until /healthz responds 200
    let healthy = false;
    for (let i = 0; i < 60; i++) {
      try {
        const r = await fetch(syncUrl + '/healthz');
        if (r.status === 200) { healthy = true; break; }
      } catch { /* retry */ }
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(healthy, true, 'sync-server.mjs /healthz responded 200');

    browser = await pw.chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader'] });
    const pageErrors: string[] = [];
    const hook = (p: any) => { p.on('pageerror', (e: Error) => pageErrors.push(e.message)); };

    // Context 1: Phone (?role=remote, 390x844)
    const ctxPhone = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pPhone = await ctxPhone.newPage();
    hook(pPhone);
    const syncParam = encodeURIComponent(syncUrl);
    await pPhone.goto(`${siteUrl}/?role=remote&sync=${syncParam}`);
    await pPhone.waitForFunction(() => (window as any).DeckSync && (window as any).Deck && !(window as any).Deck.state().transition, null, { timeout: 20000 });

    // Unauthenticated (401): alert icon shows unauth and login button is visible
    await pPhone.waitForFunction(() => (window as any).DeckSync.remoteStatus() === 'unauth', null, { timeout: 10000 });
    const phoneUnauth = await pPhone.evaluate(() => ({
      alertVis: !document.getElementById('sync-remote-alert')?.hidden,
      alertStatus: document.getElementById('sync-remote-alert')?.dataset.remoteStatus,
      btnVis: !document.getElementById('sync-login-btn')?.hidden,
      btnText: document.getElementById('sync-login-btn')?.textContent,
      hash: location.hash,
    }));
    assert.equal(phoneUnauth.alertVis, true);
    assert.equal(phoneUnauth.alertStatus, 'unauth');
    assert.equal(phoneUnauth.btnVis, true);
    assert.equal(phoneUnauth.btnText, `Se connecter (127.0.0.1:${syncPort})`);
    assert.equal(phoneUnauth.hash, '');
    await shot(pPhone, 'remote-unauth.png');

    // Click login button -> OIDC login -> returns to same URL -> auto-reconnects (alert hidden when connected)
    await pPhone.click('#sync-login-btn');
    await pPhone.waitForURL((u: URL) => u.origin === siteUrl && u.searchParams.get('role') === 'remote', { timeout: 15000 });
    await pPhone.waitForFunction(() => (window as any).DeckSync && (window as any).DeckSync.remoteStatus() === 'connected', null, { timeout: 15000 });
    const phoneConn = await pPhone.evaluate(() => ({
      alertHidden: !!document.getElementById('sync-remote-alert')?.hidden,
      btnHidden: !!document.getElementById('sync-login-btn')?.hidden,
      canSound: (window as any).DeckSync.canEmitSound,
      hash: location.hash,
    }));
    assert.equal(phoneConn.alertHidden, true);
    assert.equal(phoneConn.btnHidden, true);
    assert.equal(phoneConn.canSound, false);
    assert.equal(phoneConn.hash, '');
    await shot(pPhone, 'remote-connected.png');

    // Context 2: Laptop (SEPARATE browser context = zero BroadcastChannel shared with ctxPhone!)
    const ctxLaptop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pSpeaker = await ctxLaptop.newPage();
    hook(pSpeaker);
    await pSpeaker.goto(`${siteUrl}/?role=speaker&sync=${syncParam}`);
    await pSpeaker.waitForFunction(() => (window as any).DeckSync && (window as any).DeckSync.remoteStatus() === 'unauth', null, { timeout: 15000 });
    await shot(pSpeaker, 'speaker-unauth.png');

    // Sign in once on laptop context
    await pSpeaker.click('#sync-login-btn');
    await pSpeaker.waitForURL((u: URL) => u.origin === siteUrl && u.searchParams.get('role') === 'speaker', { timeout: 15000 });
    await pSpeaker.waitForFunction(() => (window as any).DeckSync && (window as any).DeckSync.remoteStatus() === 'connected', null, { timeout: 15000 });
    await shot(pSpeaker, 'speaker-connected.png');

    // Open projector screen tab in the same laptop context (inherits session cookie automatically)
    const pScreen = await ctxLaptop.newPage();
    hook(pScreen);
    await pScreen.goto(`${siteUrl}/?role=screen&sound=1&sync=${syncParam}`);
    await pScreen.waitForFunction(() => (window as any).DeckSync && (window as any).DeckSync.remoteStatus() === 'connected' && !(window as any).Deck.state().transition, null, { timeout: 20000 });
    await pScreen.click('#sync-arm-only');

    // Cross-context test 1: Phone jumps to usine/y22 -> Laptop speaker & screen follow via sync-server
    await pPhone.evaluate(() => (window as any).DeckSync.go('usine/y22'));
    await pSpeaker.waitForFunction(() => (window as any).Deck.state().slide === 'usine' && (window as any).Deck.state().view === 'y22' && !(window as any).Deck.state().transition, null, { timeout: 15000 });
    await pScreen.waitForFunction(() => (window as any).Deck.state().slide === 'usine' && (window as any).Deck.state().view === 'y22' && !(window as any).Deck.state().transition, null, { timeout: 15000 });

    // Cross-context test 2: Phone clicks Next -> Laptop speaker & screen advance to usine/y25
    await pPhone.waitForFunction(() => !(window as any).Deck.state().transition, null, { timeout: 15000 });
    await pPhone.click('#sync-next');
    await pSpeaker.waitForFunction(() => (window as any).Deck.state().slide === 'usine' && (window as any).Deck.state().view === 'y25', null, { timeout: 10000 });
    await pScreen.waitForFunction(() => (window as any).Deck.state().slide === 'usine' && (window as any).Deck.state().view === 'y25', null, { timeout: 10000 });

    // Cross-context test 3: Phone advances sentence + play/pause -> Laptop follows, mute invariant holds
    await pPhone.click('#sync-next-s');
    await pSpeaker.waitForFunction(() => (window as any).DeckSync.state().sentence === 1, null, { timeout: 5000 });
    await pScreen.waitForFunction(() => (window as any).DeckSync.state().sentence === 1, null, { timeout: 5000 });

    await pPhone.keyboard.press('Space');
    await pSpeaker.waitForFunction(() => (window as any).Presenter.state().playing === true, null, { timeout: 5000 });
    await pScreen.waitForFunction(() => (window as any).Presenter.state().playing === true, null, { timeout: 5000 });
    assert.equal(await pPhone.evaluate(() => document.querySelectorAll('audio').length), 0);
    assert.equal(await pSpeaker.evaluate(() => document.querySelectorAll('audio').length), 0);

    await pPhone.keyboard.press('Space');
    await pSpeaker.waitForFunction(() => (window as any).Presenter.state().playing === false, null, { timeout: 5000 });
    await pScreen.waitForFunction(() => (window as any).Presenter.state().playing === false, null, { timeout: 5000 });

    // Cross-context test 4: Laptop speaker clicks Prev -> Phone follows back to usine/y22
    await pSpeaker.click('#sync-prev');
    await pPhone.waitForFunction(() => (window as any).Deck.state().slide === 'usine' && (window as any).Deck.state().view === 'y22', null, { timeout: 10000 });

    // Offline resilience: kill sync-server -> alert icon appears on speaker & phone, local BroadcastChannel still syncs laptop tabs
    await stopSyncServer();
    await pSpeaker.waitForFunction(() => (window as any).DeckSync.remoteStatus() === 'offline', null, { timeout: 10000 });
    await pPhone.waitForFunction(() => (window as any).DeckSync.remoteStatus() === 'offline', null, { timeout: 10000 });
    assert.equal(await pSpeaker.evaluate(() => !document.getElementById('sync-remote-alert')?.hidden && document.getElementById('sync-remote-alert')?.dataset.remoteStatus === 'offline'), true);
    assert.equal(await pPhone.evaluate(() => !document.getElementById('sync-remote-alert')?.hidden && document.getElementById('sync-remote-alert')?.dataset.remoteStatus === 'offline'), true);

    await pSpeaker.click('#sync-next');
    await pScreen.waitForFunction(() => (window as any).Deck.state().slide === 'usine' && (window as any).Deck.state().view === 'y25', null, { timeout: 10000 });

    assert.deepEqual(pageErrors, [], 'no uncaught pageerror');
    await ctxPhone.close();
    await ctxLaptop.close();
  } finally {
    if (browser) await browser.close();
    await stopSyncServer();
    await siteSrv.close();
    await idp.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
