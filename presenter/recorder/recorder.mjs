// Local recording studio: voice takes and guided face captures, written to presenter/private/ (git-ignored).
// node presenter/recorder/recorder.mjs   ->  http://localhost:8765   Listens on the loopback only; nothing leaves the machine.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname), out = process.env.REC_OUT || path.join(here, '..', 'private'), PORT = Number(process.env.PORT || 8765);
const OK = /^(voice\/(fr|en)\/[a-z0-9-]+\.(fr|en)\.t\d{1,2}\.wav|voice\/ref\/(ref-fr|ref-en|libre-fr|silence|mots)-\d{2}\.wav|photos\/(face|expr)\/[a-z0-9-]{1,40}\.jpg|video\/(face-parle-fr|face-parle-en|face-orbite)-\d{2}\.webm)$/;
http.createServer((q, r) => {
  const host = q.headers.host || ''; if (!/^(localhost|127\.0\.0\.1):\d+$/.test(host)) { r.writeHead(403); return r.end(); }
  const u = new URL(q.url, 'http://' + host);
  if (q.method === 'GET' && u.pathname === '/') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return r.end(fs.readFileSync(path.join(here, 'index.html'))); }
  if (q.method === 'GET' && u.pathname === '/takes') { const t = path.join(here, '..', 'dist', 'narration-takes.json'); r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return r.end(fs.existsSync(t) ? fs.readFileSync(t) : '{"takes":[]}'); }
  if (q.method === 'GET' && u.pathname === '/list') { const l = []; const walk = (d) => { if (fs.existsSync(d)) for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (OK.test(path.relative(out, p))) l.push({ name: path.relative(out, p), size: fs.statSync(p).size }); } }; walk(out); r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return r.end(JSON.stringify(l)); }
  if (q.method === 'PUT' && u.pathname === '/save') {
    if (q.headers.origin !== 'http://' + host) { r.writeHead(403); return r.end(); }
    const name = u.searchParams.get('name') || ''; if (!OK.test(name)) { r.writeHead(400); return r.end('name'); }
    const f = path.join(out, name); if (fs.existsSync(f)) { r.writeHead(409); return r.end('exists'); }
    fs.mkdirSync(path.dirname(f), { recursive: true }); let n = 0; const w = fs.createWriteStream(f + '.part', { mode: 0o600 });
    q.on('data', (c) => { n += c.length; if (n > 2e9) q.destroy(); }); q.pipe(w); w.on('finish', () => { fs.renameSync(f + '.part', f); r.writeHead(200); r.end(String(n)); }); q.on('aborted', () => { w.destroy(); fs.rmSync(f + '.part', { force: true }); }); return;
  }
  r.writeHead(404); r.end();
}).listen(PORT, '127.0.0.1', () => console.log('http://localhost:' + PORT + '  ->  ' + out));
