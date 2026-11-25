// Post-processes site/ for publication on a host without custom response headers (GitHub Pages):
// every HTML file gets a noindex meta and a Content-Security-Policy meta (inline scripts and same-origin
// iframes allowed, nothing external), and index.html references its scripts and styles (folders included) by content hash,
// so a new deck-data.js is picked up as soon as index.html is refetched.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const site = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'site');
// REVIEW_REMOTE (online comments, review/REMOTE.md) and SYNC_REMOTE (multi-screen sync, review/remote/SYNC.md):
// external origins the page may call, added to connect-src only when set.
const REMOTE_RE = /^https:\/\/[\w.-]+(:\d+)?$/;
const REMOTES = [...new Set([process.env.REVIEW_REMOTE, process.env.SYNC_REMOTE].filter((v) => REMOTE_RE.test(v || '')))].map((v) => ' ' + v).join('');
const CSP = ["default-src 'self' data: blob:", "script-src 'self' 'unsafe-inline' blob:", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
  "font-src 'self' data:", "media-src 'self' data: blob:", "connect-src 'self' data: blob:" + REMOTES, "frame-src 'self'", "worker-src 'self' blob:",
  "object-src 'none'", "base-uri 'none'", "form-action 'none'"].join('; ');
const MARK = '<!--hardened-->';
const head = MARK + '<meta http-equiv="Content-Security-Policy" content="' + CSP + '"><meta name="robots" content="noindex,nofollow,noarchive">';
const hash = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 10);
let n = 0;
// index.html last: the slide files are versioned in deck-data.js first, and deck-data.js is then hashed by index.html.
const rels = fs.readdirSync(site, { recursive: true }).sort((x, y) => (x === 'index.html') - (y === 'index.html'));
let versioned = false;
for (const rel of rels) {
  if (rel === 'index.html' && !versioned) { versionSlides(); versioned = true; }
  const f = path.join(site, rel); if (!f.endsWith('.html') || !fs.statSync(f).isFile()) continue;
  let html = fs.readFileSync(f, 'utf8'); if (html.includes(MARK)) continue;
  const m = /<head[^>]*>/i.exec(html); if (!m) throw new Error('no <head> in ' + rel);
  html = html.slice(0, m.index + m[0].length) + head + html.slice(m.index + m[0].length);
  if (rel === 'index.html') html = html.replace(/\b(src|href)="([\w./-]+\.(?:js|css))"/g, (all, attr, file) => {
    const p = path.join(site, file); return fs.existsSync(p) ? attr + '="' + file + '?v=' + hash(p) + '"' : all; });
  fs.writeFileSync(f, html); n++;
}
if (!versioned) versionSlides();
// Slides are iframes: their URLs carry their content hash, so a browser never keeps an old slide after a deployment.
function versionSlides() {
  const p = path.join(site, 'deck-data.js'); if (!fs.existsSync(p)) return;
  const js = fs.readFileSync(p, 'utf8').replace(/(file:\s*')(slides\/[\w.-]+\.html)(')/g, (all, a, file, b) => { const q = path.join(site, file); return fs.existsSync(q) ? a + file + '?v=' + hash(q) + b : all; });
  fs.writeFileSync(p, js);
}
if (!fs.existsSync(path.join(site, 'robots.txt'))) fs.writeFileSync(path.join(site, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
console.log('hardened', n, 'html file(s)');
