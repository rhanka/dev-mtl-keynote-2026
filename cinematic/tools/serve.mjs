// Tiny static server for local checks: node cinematic/tools/serve.mjs <dir> [port]   (IPv6 loopback only)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const dir = path.resolve(process.argv[2] || '.'), port = +(process.argv[3] || 8790);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4' };
http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(dir, p); if (!f.startsWith(dir)) { res.writeHead(403).end(); return; }
  fs.stat(f, (e, st) => { if (e || !st.isFile()) { res.writeHead(404).end('not found'); return; } res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res); });
}).listen(port, '::1', () => console.log('serving', dir, 'on http://[::1]:' + port));
