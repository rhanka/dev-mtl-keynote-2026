// Read a list of pages through an already running Chrome (CDP), one background tab at a time.
// Usage: node li-batch.mjs <base e.g. http://[::1]:9333> <list.json [{id,url}]> <outdir> [minGapSec=18] [maxGapSec=35]
// Read-only: creates its own tab, saves main text (+ a screenshot of the profile picture), closes the tab.
// Never touches other tabs, never reads cookies or storage. Stops at the first sign-in / verification wall.
// Each id is read once: an existing <outdir>/<id>.json is never reloaded.
import fs from 'node:fs';
import path from 'node:path';
const [base, listFile, outDir, minGap = '18', maxGap = '35'] = process.argv.slice(2);
const list = JSON.parse(fs.readFileSync(listFile, 'utf8'));
fs.mkdirSync(outDir, { recursive: true });
const v = await (await fetch(base + '/json/version')).json();
const ws = new WebSocket(v.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0; const wait = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
const send = (method, params = {}, sessionId) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params, sessionId })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const WALL = /authwall|\/checkpoint|\/login|\/uas\/|\/signup|challenge/i;
let first = true;
for (const item of list) {
  const file = path.join(outDir, item.id + '.json');
  if (fs.existsSync(file)) { console.log('skip (already read)', item.id); continue; }
  if (!first) await sleep((Number(minGap) + Math.random() * (Number(maxGap) - Number(minGap))) * 1000);
  first = false;
  const { result: { targetId } } = await send('Target.createTarget', { url: item.url, background: true });
  let stop = false;
  try {
    const { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true });
    const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result?.result?.value;
    await sleep(7000);
    const head = JSON.parse(await ev(`JSON.stringify({ href: location.href.split('?')[0], title: document.title })`) || '{}');
    if (!head.href || WALL.test(head.href) || /security verification|sign in|s.identifier|v.rification/i.test(head.title || '')) {
      console.log('WALL', item.id, JSON.stringify(head)); stop = true;
    } else {
      // Profile picture: first sizeable square image in the top card.
      let photo = null;
      if (item.photo !== false) {
        const rect = JSON.parse(await ev(`(() => { const im = [...document.querySelectorAll('main img')].find((i) => { const r = i.getBoundingClientRect(); return r.width >= 90 && Math.abs(r.width - r.height) < 4 && r.top < 500 && !/ghost|data:image\\/gif/.test(i.src); }); if (!im) return 'null'; const r = im.getBoundingClientRect(); return JSON.stringify({ x: r.x, y: r.y + scrollY, w: r.width, h: r.height, alt: im.alt }); })()`) || 'null');
        if (rect) {
          const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88, captureBeyondViewport: true, clip: { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 2 } }, sessionId);
          if (shot.result?.data) { fs.writeFileSync(path.join(outDir, item.id + '.jpg'), Buffer.from(shot.result.data, 'base64')); photo = { alt: rect.alt, w: rect.w }; }
        }
      }
      for (let i = 0; i < 5; i++) { await ev('window.scrollBy(0, 1200)'); await sleep(1200); }
      const text = await ev(`(document.querySelector('main') || document.body).innerText.slice(0, 14000)`);
      fs.writeFileSync(file, JSON.stringify({ id: item.id, url: item.url, ...head, readAt: new Date().toISOString(), photo, text }, null, 1));
      console.log('ok', item.id, (text || '').length, photo ? 'photo' : 'no-photo');
    }
  } finally { await send('Target.closeTarget', { targetId }); }
  if (stop) break;
}
ws.close();
