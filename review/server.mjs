// Local review server of the deck (step 1: local only).   npm run review   ->   http://127.0.0.1:8790/
//   - serves site/ (built by `npm run build`) and injects the review module into index.html ON THE FLY: site/ itself and the
//     online build never contain a byte of it;
//   - serves every slide of the deck straight from slides/<id>/dist/ (+ deck/bridge.js), so a rebuilt slide shows at once;
//   - comments: the artifact router of @sentropic/comments (createArtifactCommentsRouter) under /__review/api, over a
//     FileCommentStore (review/file-store.mjs) writing review/comments/<slide>.json. Step 2 swaps the store and the two
//     ports (tenant, authz) and nothing else;
//   - text editing, only with EDIT=1: look a text up in the slide's sources, preview, write, rebuild the slide.
// Loopback only. Env: PORT (8790), EDIT=1, REVIEW_USER / REVIEW_USER_ID (default: git config user.name / user.email),
// REVIEW_BUILD=1 (run `npm run build` first; done anyway when site/ is missing).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { Hono } from 'hono';
import { createArtifactCommentsRouter } from '@sentropic/comments/artifact-hono';
import { FileCommentStore } from './file-store.mjs';
import { indexSlide, lookup, plan } from './text-index.mjs';
import { build as buildBundle } from './build.mjs';

const here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '..'), site = path.join(root, 'site');
const EDIT = process.env.EDIT === '1', HOST = '127.0.0.1';
const git = (...a) => { try { return execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim(); } catch (e) { return ''; } };
const USER = { id: process.env.REVIEW_USER_ID || git('config', 'user.email') || 'local', label: process.env.REVIEW_USER || git('config', 'user.name') || 'Local' };
const TENANT = { tenantId: 'local', workspaceId: 'dev-mtl-keynote-2026', userId: USER.id };

if (process.env.REVIEW_BUILD === '1' || !fs.existsSync(path.join(site, 'deck-catalog.js'))) {
  console.log('building site/ (PRESENTER=0) ...');
  const r = spawnSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit', env: { ...process.env, PRESENTER: process.env.PRESENTER || '0' } });
  if (r.status !== 0) { console.error('site build failed'); process.exit(1); }
}
await buildBundle();

// The deck: which slide a published file name belongs to.
const win = {}; new Function('window', fs.readFileSync(path.join(root, 'deck/deck-data.js'), 'utf8'))(win); const D = win.DECK;
const slideOfFile = Object.fromEntries(D.order.map((id) => [path.basename((D.slides[id] || {}).file || id + '.html'), id]));
const bridge = () => '<script data-deck-bridge>' + fs.readFileSync(path.join(root, 'deck/bridge.js'), 'utf8').replace(/<\/script/gi, '<\\/script') + '</script>';

// ---------- comments ----------
const store = new FileCommentStore({ dir: path.join(here, 'comments') });
const principal = { userId: USER.id, workspaceId: TENANT.workspaceId, actorKind: 'human' };
const api = new Hono();
// Content version of each slide (stamped into new anchors as `v`) and the local identity.
const versions = () => Object.fromEntries(Object.entries(slideOfFile).map(([name, id]) => { const f = path.join(root, 'slides', id, 'dist', name); return [id, fs.existsSync(f) ? crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 10) : 'dev']; }));
api.get('/config', (c) => c.json({ edit: EDIT, user: USER, tenant: TENANT.workspaceId, slides: D.order, versions: versions() }));
// Every thread of the deck (the list of the comment mode). Not part of the package router, which is keyed by artifact:
// it walks the artifacts the local store knows. Step 2 needs the same listing from the remote store.
api.get('/deck/threads', async (c) => {
  const items = [];
  for (const id of store.artifacts(TENANT)) for (const s of await store.listThreadSummaries(TENANT, { kind: 'artifact', id })) items.push({ ...s, slide: id.split(':')[0], view: id.split(':').slice(1).join(':') });
  const rank = (t) => D.order.indexOf(t.slide);
  return c.json({ items: items.sort((a, b) => rank(a) - rank(b) || (a.rootMessageAt < b.rootMessageAt ? -1 : 1)) });
});
// Local ports: one principal (the person at the keyboard), every artifact of the deck readable and commentable.
api.route('/', createArtifactCommentsRouter({
  store,
  tenant: { resolve: async () => TENANT, memberExists: async ({ userId }) => userId === USER.id },
  authz: { resolvePrincipal: () => principal, authorizeArtifact: async ({ artifactId }) => (D.order.includes(String(artifactId).split(':')[0]) ? { ok: true, isAdmin: true } : { ok: false, status: 404, code: 'artifact_not_found' }), isAdmin: () => true },
}));

// ---------- text editing (EDIT=1) ----------
const indexCache = new Map();
function slideIndex(slide) {
  const base = path.join(root, 'slides', slide); let stamp = '';
  for (const d of ['data', 'src']) if (fs.existsSync(path.join(base, d))) for (const f of fs.readdirSync(path.join(base, d), { recursive: true })) { const st = fs.statSync(path.join(base, d, String(f))); if (st.isFile()) stamp += f + st.mtimeMs + ';'; }
  const hit = indexCache.get(slide); if (hit && hit.stamp === stamp) return hit.index;
  const index = indexSlide(root, slide); indexCache.set(slide, { stamp, index }); return index;
}
// Rebuilds a slide with its own tool: the default file, and the variant the deck ships when it is one
// (deck-data.js `file: 'slides/usine-qa.html'` -> `build.mjs --variant qa`).
function rebuild(slide) {
  const tool = path.join(root, 'slides', slide, 'tools/build.mjs'), name = path.basename((D.slides[slide] || {}).file || slide + '.html', '.html');
  const runs = [[]]; if (name.startsWith(slide + '-')) runs.push(['--variant', name.slice(slide.length + 1)]);
  for (const args of runs) { const r = spawnSync(process.execPath, [tool, ...args], { cwd: root, encoding: 'utf8', timeout: 180000 }); if (r.status !== 0) return String(r.stderr || r.stdout || 'build failed').slice(-1500); }
  return '';
}
const known = (slide) => D.order.includes(slide) && fs.existsSync(path.join(root, 'slides', slide, 'tools/build.mjs'));
if (EDIT) {
  api.post('/edit/lookup', async (c) => {
    const b = await c.req.json().catch(() => null); if (!b || !known(b.slide)) return c.json({ error: 'unknown slide' }, 400);
    return c.json({ items: lookup(slideIndex(b.slide), Array.isArray(b.texts) ? b.texts.slice(0, 8) : [], b.lang === 'en' ? 'en' : 'fr', typeof b.query === 'string' ? b.query : '') });
  });
  api.post('/edit/preview', async (c) => {
    const b = await c.req.json().catch(() => null); if (!b || !known(b.slide)) return c.json({ error: 'unknown slide' }, 400);
    try { const p = plan(root, b.slide, b); return c.json({ file: p.file, where: p.where, line: p.line, before: p.before, after: p.after }); } catch (e) { return c.json({ error: String(e.message || e) }, 409); }
  });
  api.post('/edit/apply', async (c) => {
    const b = await c.req.json().catch(() => null); if (!b || !known(b.slide)) return c.json({ error: 'unknown slide' }, 400);
    let p; try { p = plan(root, b.slide, b); } catch (e) { return c.json({ error: String(e.message || e) }, 409); }
    fs.writeFileSync(p.abs, p.next);
    const failed = rebuild(b.slide);
    if (failed) { fs.writeFileSync(p.abs, p.src); rebuild(b.slide); return c.json({ error: 'the slide build refused the change; the source file was restored', output: failed }, 422); }
    console.log('edit', p.file + ':' + p.line, JSON.stringify(b.oldValue).slice(0, 60), '->', JSON.stringify(b.newValue).slice(0, 60));
    return c.json({ ok: true, file: p.file, line: p.line, stat: git('diff', '--stat', '--', 'slides/' + b.slide), diff: git('diff', '--unified=0', '--', p.file).slice(0, 4000) });
  });
}
const app = new Hono().route('/__review/api', api);

// ---------- http ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.txt': 'text/plain; charset=utf-8', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const send = (res, status, body, type) => { res.writeHead(status, { 'content-type': type || 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(body); };
function file(res, abs) {
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return send(res, 404, 'not found');
  send(res, 200, fs.readFileSync(abs), TYPES[path.extname(abs).toLowerCase()] || 'application/octet-stream');
}
const flags = () => '<script>window.DECK_REVIEW=' + JSON.stringify({ api: '__review/api', edit: EDIT, user: USER, tenant: TENANT.workspaceId }).replace(/</g, '\\u003c') + ';</script><script src="__review/review.js" defer></script>';
const server = http.createServer(async (req, res) => {
  try {
    // Loopback only, and only when addressed as such (no DNS rebinding); writes need the page's own header (no cross-site form).
    const hostOk = /^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(req.headers.host || '');
    if (!hostOk) return send(res, 403, 'forbidden');
    const url = new URL(req.url, 'http://' + req.headers.host), p = decodeURIComponent(url.pathname);
    if (p.startsWith('/__review/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        const origin = req.headers.origin; if (req.headers['x-review'] !== '1' || (origin && origin !== 'http://' + req.headers.host)) return send(res, 403, 'forbidden');
      }
      const chunks = []; for await (const ch of req) chunks.push(ch);
      const r = await app.fetch(new Request(url, { method: req.method, headers: Object.fromEntries(Object.entries(req.headers).filter(([, v]) => typeof v === 'string')), body: chunks.length ? Buffer.concat(chunks) : undefined }));
      res.writeHead(r.status, { 'content-type': r.headers.get('content-type') || 'application/json', 'cache-control': 'no-store' }); return res.end(Buffer.from(await r.arrayBuffer()));
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'method not allowed');
    if (p === '/__review/review.js') return file(res, path.join(here, 'dist/review.js'));
    if (p === '/' || p === '/index.html') {
      const h = fs.readFileSync(path.join(site, 'index.html'), 'utf8'), k = h.lastIndexOf('</body>');
      return send(res, 200, h.slice(0, k) + flags() + h.slice(k), TYPES['.html']);
    }
    const m = /^\/slides\/([\w.-]+\.html)$/.exec(p), id = m && slideOfFile[m[1]];
    if (id) { // the slide as the site build publishes it, from its current dist
      const src = path.join(root, 'slides', id, 'dist', m[1]);
      if (fs.existsSync(src)) { const h = fs.readFileSync(src, 'utf8'), k = h.lastIndexOf('</body>'); return send(res, 200, k < 0 ? h + bridge() : h.slice(0, k) + bridge() + h.slice(k), TYPES['.html']); }
    }
    const abs = path.normalize(path.join(site, p)); if (!abs.startsWith(site + path.sep)) return send(res, 403, 'forbidden');
    return file(res, abs);
  } catch (e) { console.error(e); if (!res.headersSent) send(res, 500, 'error: ' + (e && e.message)); else res.end(); }
});
function listen(port, tries) {
  server.once('error', (e) => { if (e.code === 'EADDRINUSE' && tries > 0) listen(port + 1, tries - 1); else { console.error(e.message); process.exit(1); } });
  server.listen(port, HOST, () => { console.log('review: http://' + HOST + ':' + port + '/   comments -> review/comments/<slide>.json   edit mode: ' + (EDIT ? 'ON (EDIT=1)' : 'off (EDIT=1 to enable)') + '   user: ' + USER.label); });
}
if (EDIT && fs.existsSync(path.join(site, 'presenter/presenter.js'))) console.log('note: site/ hosts the presenter, so the edit mode stays hidden; rebuild with PRESENTER=0 (REVIEW_BUILD=1 npm run review:edit)');
listen(+process.env.PORT || 8790, process.env.PORT ? 0 : 8);
