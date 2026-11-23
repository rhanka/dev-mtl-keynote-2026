// Minimal Chrome DevTools Protocol client (Node >= 22). Opens its own tab in a running Chrome and closes it; never touches other tabs.
// Adapted from slides/usine/tools/cdp.mjs.
// CDP=pipe: no running Chrome and no debugging port. The tool starts its own headless Chrome with a GPU, talks to it
// over a pipe (--remote-debugging-pipe) and stops it when its last tab is closed. CHROME=<binary> (default chromium),
// CHROME_DIR=<profile directory> (default ~/snap/chromium/common/cine-pipe: a snap Chromium cannot write elsewhere).
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process';
const BASE = process.env.CDP || 'http://[::1]:9333';
let own = null;   // the Chrome started for CDP=pipe: { child, post, tabs: sessionId -> onmessage, pending, seq, n }
function ownChrome() {
  if (own) return own;
  const dir = process.env.CHROME_DIR || path.join(os.homedir(), 'snap/chromium/common/cine-pipe');
  const child = spawn(process.env.CHROME || 'chromium', ['--headless=new', '--remote-debugging-pipe', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check', '--noerrdialogs', '--window-size=1920,1080',
    '--ozone-platform=headless', '--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const o = { child, tabs: new Map(), pending: new Map(), seq: 0, n: 0 }; let buf = '';
  o.post = (m) => child.stdio[3].write(JSON.stringify(m) + '\0');
  o.send = (method, params = {}) => new Promise((res, rej) => { const id = ++o.seq; o.pending.set(id, { res, rej }); o.post({ id, method, params }); });
  child.stdio[4].setEncoding('utf8'); child.stdio[4].on('data', (d) => { buf += d; let k; while ((k = buf.indexOf('\0')) >= 0) { const m = JSON.parse(buf.slice(0, k)); buf = buf.slice(k + 1);
    if (m.sessionId && o.tabs.has(m.sessionId)) o.tabs.get(m.sessionId)(m); else if (o.pending.has(m.id)) { const p = o.pending.get(m.id); o.pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } } });
  child.on('exit', () => { if (own === o) own = null; for (const p of o.pending.values()) p.rej(new Error('Chrome stopped')); });
  return (own = o);
}
async function connect() {
  if (BASE === 'pipe') {
    const o = ownChrome(); o.n++; const { targetId } = await o.send('Target.createTarget', { url: 'about:blank' }), { sessionId } = await o.send('Target.attachToTarget', { targetId, flatten: true });
    const c = { post: (m) => o.post(Object.assign({ sessionId }, m)), onmessage: null, async close() { o.tabs.delete(sessionId); try { await o.send('Target.closeTarget', { targetId }); } catch {} if (--o.n === 0) { own = null; o.child.kill(); } } };
    o.tabs.set(sessionId, (m) => c.onmessage(m)); return c;
  }
  const t = await (await fetch(`${BASE}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl.replace('ws://localhost', BASE.includes('[::1]') ? 'ws://[::1]' : 'ws://127.0.0.1').replace('ws://127.0.0.1', BASE.includes('[::1]') ? 'ws://[::1]' : 'ws://127.0.0.1'));
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const c = { post: (m) => ws.send(JSON.stringify(m)), onmessage: null, async close() { try { ws.close(); } catch {} await fetch(`${BASE}/json/close/${t.id}`); } };
  ws.onmessage = (ev) => c.onmessage(JSON.parse(ev.data)); return c;
}
export async function open(url, { w = 1920, h = 1080 } = {}) {
  const conn = await connect();
  let seq = 0; const pending = new Map(); const errors = []; const waiters = [];
  conn.onmessage = (m) => {
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) errors.push(m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
    if (m.method === 'Log.entryAdded' && (m.params.entry.level === 'error' || /GL_|WebGL/.test(m.params.entry.text))) errors.push('log: ' + m.params.entry.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type !== 'error' && m.params.type !== 'warning' && /GL_|WebGL/.test(m.params.args.map((a) => a.value ?? '').join(' '))) errors.push('gl: ' + m.params.args.map((a) => a.value ?? '').join(' '));
    for (const wtr of waiters.slice()) if (wtr.method === m.method) { waiters.splice(waiters.indexOf(wtr), 1); wtr.res(m.params); }
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); conn.post({ id, method, params }); });
  const once = (method) => new Promise((res) => waiters.push({ method, res }));
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  const loaded = once('Page.loadEventFired');
  await send('Page.navigate', { url }); await loaded;
  const page = {
    errors, send,
    async eval(expr) { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; },
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    async shot(file) { const r = await send('Page.captureScreenshot', /\.jpe?g$/.test(file) ? { format: 'jpeg', quality: 86 } : { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); return file; },
    async size(w2, h2) { await send('Emulation.setDeviceMetricsOverride', { width: w2, height: h2, deviceScaleFactor: 1, mobile: false }); },
    close: () => conn.close(),
  };
  return page;
}
