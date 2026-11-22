// Minimal Chrome DevTools Protocol client (Node >= 22, no dependency).
// Opens its OWN tab on an already running Chrome and never touches the other tabs.
//   const tab = await openTab('http://[::1]:9333', { width: 1920, height: 1080 });
//   await tab.goto(url); await tab.eval('1+1'); await tab.shot('file.png'); await tab.close();
import fs from 'node:fs';
export async function openTab(base = process.env.CDP || 'http://[::1]:9333', vp = { width: 1280, height: 720 }) {
  const ver = await (await fetch(base + '/json/version')).json();
  const ws = new WebSocket(ver.webSocketDebuggerUrl); await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = () => ko(new Error('CDP: cannot connect')); });
  let seq = 0; const wait = new Map(), logs = [], listeners = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && wait.has(m.id)) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w.ko(new Error(m.error.message)) : w.ok(m.result); return; }
    if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) logs.push(m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    if (m.method === 'Runtime.exceptionThrown') logs.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') logs.push('log: ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
    listeners.forEach((l) => l(m));
  };
  const raw = (method, params = {}, sessionId) => new Promise((ok, ko) => { const id = ++seq; wait.set(id, { ok, ko }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  const { targetId } = await raw('Target.createTarget', { url: 'about:blank', newWindow: true, width: vp.width, height: vp.height });
  const { sessionId } = await raw('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => raw(method, params, sessionId);
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
  await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }).catch(() => {});
  await send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: false });
  const tab = {
    send, logs, targetId,
    async goto(url, ms = 30000) { const done = new Promise((ok) => { const l = (m) => { if (m.method === 'Page.loadEventFired' && m.sessionId === sessionId) { listeners.splice(listeners.indexOf(l), 1); ok(); } }; listeners.push(l); }); await send('Page.navigate', { url }); await Promise.race([done, new Promise((ok) => setTimeout(ok, ms))]); },
    async eval(expr) { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; },
    async shot(file, clip) { const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); return file; },
    async key(key, code, keyCode, modifiers = 0) { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type: type === 'keyDown' && modifiers ? 'rawKeyDown' : type, key, code: code || key, windowsVirtualKeyCode: keyCode, modifiers, text: type === 'keyDown' && key.length === 1 && !modifiers ? key : undefined }); }, // modifiers: 1 = Alt
    async click(x, y) { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); },
    sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
    async until(expr, ms = 20000, every = 100) { const t0 = Date.now(); for (;;) { const v = await tab.eval(expr).catch(() => null); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timeout waiting for: ' + expr); await tab.sleep(every); } },
    async close() { await raw('Target.closeTarget', { targetId }).catch(() => {}); ws.close(); }
  };
  return tab;
}
