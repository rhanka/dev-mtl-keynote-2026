// Read one page through an already running Chrome (CDP) in its own background tab, then close that tab.
// Usage: node li-read.mjs <base e.g. http://[::1]:9333> <url> [scrolls]
// Never touches other tabs, never reads cookies or storage.
const [base, url, scrolls = '4'] = process.argv.slice(2);
const v = await (await fetch(base + '/json/version')).json();
const ws = new WebSocket(v.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0; const wait = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
const send = (method, params = {}, sessionId) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params, sessionId })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { result: { targetId } } = await send('Target.createTarget', { url, background: true });
try {
  const { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true });
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result?.result?.value;
  await sleep(7000);
  for (let i = 0; i < Number(scrolls); i++) { await ev('window.scrollBy(0, 1200)'); await sleep(1200); }
  const out = await ev(`JSON.stringify({ href: location.href.split('?')[0], title: document.title, visibility: document.visibilityState, text: (document.querySelector('main') || document.body).innerText.slice(0, 9000) })`);
  console.log(out);
} finally { await send('Target.closeTarget', { targetId }); ws.close(); }
