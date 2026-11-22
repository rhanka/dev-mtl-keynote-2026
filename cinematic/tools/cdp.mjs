// Minimal Chrome DevTools Protocol client (Node >= 22). Opens its own tab in a running Chrome and closes it; never touches other tabs.
// Adapted from slides/usine/tools/cdp.mjs.
import fs from 'node:fs';
const BASE = process.env.CDP || 'http://[::1]:9333';
export async function open(url, { w = 1920, h = 1080 } = {}) {
  const t = await (await fetch(`${BASE}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl.replace('ws://localhost', BASE.includes('[::1]') ? 'ws://[::1]' : 'ws://127.0.0.1').replace('ws://127.0.0.1', BASE.includes('[::1]') ? 'ws://[::1]' : 'ws://127.0.0.1'));
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const pending = new Map(); const errors = []; const waiters = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) errors.push(m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
    if (m.method === 'Log.entryAdded' && (m.params.entry.level === 'error' || /GL_|WebGL/.test(m.params.entry.text))) errors.push('log: ' + m.params.entry.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type !== 'error' && m.params.type !== 'warning' && /GL_|WebGL/.test(m.params.args.map((a) => a.value ?? '').join(' '))) errors.push('gl: ' + m.params.args.map((a) => a.value ?? '').join(' '));
    for (const wtr of waiters.slice()) if (wtr.method === m.method) { waiters.splice(waiters.indexOf(wtr), 1); wtr.res(m.params); }
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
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
    async close() { try { ws.close(); } catch {} await fetch(`${BASE}/json/close/${t.id}`); },
  };
  return page;
}
