// Shared code of tools/assets-pull.mjs and tools/assets-push.mjs: the manifest, globbing, hashing and a minimal S3
// client (AWS Signature V4 over fetch: no dependency, no SDK, no Python). Objects are content-addressed:
// <prefix><sha256>, so a file copied in several places is stored once and an object never changes.
//
// Environment (names only; values live in the git-ignored .env or in the CI secrets):
//   ASSETS_S3_ENDPOINT   e.g. https://s3.<region>.io.cloud.ovh.net (path-style requests)
//   ASSETS_S3_BUCKET     bucket name
//   ASSETS_S3_KEY        access key (read-only key for the CI, read-write key for the owner)
//   ASSETS_S3_SECRET     secret key
//   ASSETS_S3_REGION     optional; default: the <region> of the endpoint host (s3.<region>.…), else us-east-1
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
export const MANIFEST = path.join(root, 'assets/manifest.json');
export const ENV_NAMES = ['ASSETS_S3_ENDPOINT', 'ASSETS_S3_BUCKET', 'ASSETS_S3_KEY', 'ASSETS_S3_SECRET'];

export const readManifest = () => JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
export const writeManifest = (m) => fs.writeFileSync(MANIFEST, JSON.stringify(m, null, 1) + '\n');
export const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
export const fileSha = (abs) => sha256(fs.readFileSync(abs));

// ---------- globbing (enough for the manifest: **, *, ?, {a,b}) ----------
export function globToRegExp(g) {
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*' && g[i + 1] === '*') { if (g[i + 2] === '/') { re += '(?:.*/)?'; i += 2; } else { re += '.*'; i++; } }
    else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else if (c === '{') { const j = g.indexOf('}', i); re += '(?:' + g.slice(i + 1, j).split(',').map((s) => s.replace(/[.+^$()|[\]\\]/g, '\\$&')).join('|') + ')'; i = j; }
    else re += c.replace(/[.+^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + re + '$');
}
function walk(dir, out) {
  let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    if (e.name === '.git' || e.name === 'node_modules') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.isFile()) out.push(p);
  }
  return out;
}
// Repository-relative paths of the local files matching the include globs and none of the exclude globs.
export function expand(include, exclude = []) {
  const inc = include.map(globToRegExp), exc = exclude.map(globToRegExp), seen = new Set();
  for (const g of include) {
    const base = g.split('/').filter((s, i, a) => a.slice(0, i + 1).every((x) => !/[*?{]/.test(x))).join('/');
    const start = path.join(root, base);
    const files = fs.existsSync(start) && fs.statSync(start).isFile() ? [start] : walk(start, []);
    for (const abs of files) { const rel = path.relative(root, abs).split(path.sep).join('/'); if (inc.some((r) => r.test(rel)) && !exc.some((r) => r.test(rel))) seen.add(rel); }
  }
  return [...seen].sort();
}

// ---------- S3 (SigV4, path-style) ----------
export function s3Config(env = process.env) {
  const missing = ENV_NAMES.filter((n) => !env[n]);
  if (missing.length) return { missing };
  const endpoint = env.ASSETS_S3_ENDPOINT.replace(/\/+$/, '');
  const host = new URL(endpoint).host;
  const region = env.ASSETS_S3_REGION || (/^s3\.([a-z0-9-]+)\./.exec(host) || [])[1] || 'us-east-1';
  return { endpoint, bucket: env.ASSETS_S3_BUCKET, key: env.ASSETS_S3_KEY, secret: env.ASSETS_S3_SECRET, region, missing: [] };
}
const hmac = (k, s) => crypto.createHmac('sha256', k).update(s).digest();
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
// Returns the headers to send (lower-case names), Authorization included. `url` is a URL object.
export function signV4({ method, url, headers = {}, payloadHash, region, key, secret, service = 's3', now = new Date() }) {
  const amzDate = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''), day = amzDate.slice(0, 8);
  const h = { ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)])), host: url.host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate };
  const names = Object.keys(h).sort();
  const canonicalUri = url.pathname.split('/').map((s) => enc(decodeURIComponent(s))).join('/');
  const canonicalQuery = [...url.searchParams].map(([k, v]) => [enc(k), enc(v)]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1)).map(([k, v]) => k + '=' + v).join('&');
  const canonical = [method, canonicalUri, canonicalQuery, names.map((n) => n + ':' + h[n].trim().replace(/\s+/g, ' ')).join('\n') + '\n', names.join(';'), payloadHash].join('\n');
  const scope = `${day}/${region}/${service}/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonical)].join('\n');
  const kSig = hmac(hmac(hmac(hmac('AWS4' + secret, day), region), service), 'aws4_request');
  h.authorization = `AWS4-HMAC-SHA256 Credential=${key}/${scope}, SignedHeaders=${names.join(';')}, Signature=${hmac(kSig, toSign).toString('hex')}`;
  delete h.host; // fetch sets it
  return h;
}
const EMPTY = sha256('');
async function s3(cfg, method, objectKey, body) {
  const url = new URL(`${cfg.endpoint}/${cfg.bucket}/${objectKey.split('/').map(enc).join('/')}`);
  const payloadHash = body ? sha256(body) : EMPTY;
  const extra = body ? { 'content-length': body.length, 'content-type': 'application/octet-stream' } : {};
  const headers = signV4({ method, url, headers: extra, payloadHash, region: cfg.region, key: cfg.key, secret: cfg.secret });
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { method, headers, body });
      if (res.status >= 500 && attempt < 4) { await new Promise((r) => setTimeout(r, 1000 * attempt)); continue; }
      return res;
    } catch (e) { if (attempt >= 4) throw e; await new Promise((r) => setTimeout(r, 1000 * attempt)); }
  }
}
export const objectKey = (m, sha) => (m.storage.prefix || 'sha256/') + sha;
export async function s3Get(cfg, k) { const r = await s3(cfg, 'GET', k); if (r.status !== 200) throw new Error(`GET ${k}: HTTP ${r.status}`); return Buffer.from(await r.arrayBuffer()); }
export async function s3Head(cfg, k) { const r = await s3(cfg, 'HEAD', k); if (r.status === 200) return true; if (r.status === 404) return false; throw new Error(`HEAD ${k}: HTTP ${r.status}`); }
export async function s3Put(cfg, k, buf) { const r = await s3(cfg, 'PUT', k, buf); if (r.status !== 200) throw new Error(`PUT ${k}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`); }

// Runs `fn` over `items` with at most `n` in flight.
export async function pool(items, n, fn) {
  let i = 0; const run = async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, run));
}
