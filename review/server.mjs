// The ONE local server of the deck.   npm run local  (= npm run review:edit)   ->   http://127.0.0.1:8790/
// Everything local is served from here, at request time, on top of site/ (the same build as the online one):
//   - site/ (built by `npm run build`); index.html gets the local modules injected ON THE FLY: site/ itself and the online
//     build never contain a byte of them;
//   - every slide of the deck straight from slides/<id>/dist/ (+ deck/bridge.js), so a rebuilt slide shows at once;
//   - the presenter with the chosen private narration (presenter/voice/selected.json), built into
//     presenter/private/local/ (git-ignored) when its sources changed; `?set=v1|v2|v3` plays another voice set of the
//     comparator instead;
//   - the cinematic mode (Ctrl+Shift+X) from cinematic/, with the avatar picked by `?avatar=<name>`: the scripts of
//     presenter/private/avatar/web/avatar-<name>.js are read at every request (default: the latest realistic one);
//   - the voice comparator (presenter/preview-voices/) under /voix/ (alias /voices/); /local/ lists every switch;
//   - comments: the artifact router of @sentropic/comments (createArtifactCommentsRouter) under /__review/api, over a
//     FileCommentStore (review/file-store.mjs) writing review/comments/<slide>.json, the only comment store. Step 2
//     swaps the store and the two ports (tenant, authz) and nothing else;
//   - text editing, only with EDIT=1: look a text up in the slide's sources, preview, write, rebuild the slide;
//   - the script editor, only with EDIT=1 ("Éditable" mode, review/src/editor.js): the narration as one text, saved through
//     review/script-edit.mjs into the scenario's script (review/script-store.mjs).
// Single instance: review/.server.json holds the pid and the URL; a second launch prints that URL and exits.
// Loopback only. Env: PORT (8790), EDIT=1, REVIEW_USER / REVIEW_USER_ID (default: git config user.name / user.email),
// REVIEW_BUILD=1 (run `npm run build` first; done anyway when site/ is missing), LOCAL_PRESENTER=0 (no presenter).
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
import { registerScriptRoutes, presenterRebuilder } from './script-edit.mjs';
import { registerScenarioRoutes, scenarioRefresher } from './scenario-routes.mjs';
import { liveVoice } from './live-voice.mjs';
import { registerTranslateRoutes } from './translate.mjs';

const here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '..'), site = path.join(root, 'site');
const EDIT = process.env.EDIT === '1', HOST = '127.0.0.1';
const git = (...a) => { try { return execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim(); } catch (e) { return ''; } };
const USER = { id: process.env.REVIEW_USER_ID || git('config', 'user.email') || 'local', label: process.env.REVIEW_USER || git('config', 'user.name') || 'Local' };
const TENANT = { tenantId: 'local', workspaceId: 'dev-mtl-keynote-2026', userId: USER.id };
const PORT = +process.env.PORT || 8790, URL0 = 'http://' + HOST + ':' + PORT + '/';

// ---------- single instance ----------
const lockFile = path.join(here, '.server.json'), TOKEN = crypto.randomUUID();
const readLock = () => { try { return JSON.parse(fs.readFileSync(lockFile, 'utf8')); } catch (e) { return null; } };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
{
  const l = readLock();
  if (l && l.pid !== process.pid && alive(l.pid)) {
    let same = false; // the pid may have been reused by another program: the server itself must answer with the lock's token
    if (l.url) { try { same = (await (await fetch(l.url + '__review/api/config', { signal: AbortSignal.timeout(2000) })).json()).instance === l.token; } catch (e) { same = false; } }
    else same = Date.now() - Date.parse(l.started) < 10 * 60 * 1000; // still building
    if (same) { console.log(l.url ? 'already running: ' + l.url + '   (pid ' + l.pid + ', started ' + l.started + ')' : 'another instance is starting (pid ' + l.pid + '); its URL will be ' + URL0); process.exit(0); }
  }
  if (l) console.log('stale lock removed (pid ' + l.pid + ' is gone)');
  fs.writeFileSync(lockFile, JSON.stringify({ pid: process.pid, token: TOKEN, started: new Date().toISOString() }) + '\n');
  const unlock = () => { const m = readLock(); if (m && m.token === TOKEN) fs.rmSync(lockFile, { force: true }); };
  process.on('exit', unlock); for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => process.exit(0));
}

if (process.env.REVIEW_BUILD === '1' || !fs.existsSync(path.join(site, 'deck-catalog.js'))) {
  console.log('building site/ (PRESENTER=0) ...');
  const r = spawnSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit', env: { ...process.env, PRESENTER: process.env.PRESENTER || '0' } });
  if (r.status !== 0) { console.error('site build failed'); process.exit(1); }
}
await buildBundle();

// ---------- presenter with the private narration ----------
// Built by the presenter's own tool into a private folder; rebuilt only when one of its inputs is newer than the last build.
const PZ = path.join(root, 'presenter'), pzOut = path.join(PZ, 'private/local/presenter'), pzStamp = path.join(PZ, 'private/local/presenter.stamp');
const voiceDir = (lang) => { let set = null; try { set = JSON.parse(fs.readFileSync(path.join(PZ, 'voice/selected.json'), 'utf8'))[lang]; } catch (e) { set = null; } const d = path.join(PZ, 'private/voice', set ? lang + '-' + set : lang); return fs.existsSync(d) ? d : path.join(PZ, 'private/voice', lang); };
function ensurePresenter() {
  const tool = path.join(PZ, 'tools/build.mjs'); if (process.env.LOCAL_PRESENTER === '0' || !fs.existsSync(tool)) return false;
  const voices = ['fr', 'en'].map(voiceDir).filter((d) => fs.existsSync(d)), inputs = [tool, path.join(PZ, 'script.json'), path.join(PZ, 'voice/selected.json'), path.join(site, 'deck-catalog.js'), path.join(root, 'deck/deck-data.js')];
  for (const d of [path.join(PZ, 'src'), path.join(PZ, 'scenarios'), ...voices]) if (fs.existsSync(d)) for (const f of fs.readdirSync(d)) inputs.push(path.join(d, f)); // scenarios: built into <out>/scenarios/<name>/, picked by ?scenario=
  const stamp = voices.join(',') + '|' + Math.max(...inputs.filter((f) => fs.existsSync(f)).map((f) => fs.statSync(f).mtimeMs));
  if (fs.existsSync(path.join(pzOut, 'presenter.js')) && fs.existsSync(pzStamp) && fs.readFileSync(pzStamp, 'utf8') === stamp) return true;
  console.log('building the presenter (' + (voices.length ? 'private narration: ' + voices.map((d) => path.basename(d)).join(', ') : 'no recording found: silent') + ') ...');
  const r = spawnSync(process.execPath, [tool, '--out', pzOut, '--catalog', path.join(site, 'deck-catalog.js'), '--audio', voices.length ? 'private' : 'none'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  if (r.status !== 0) { console.log('presenter build failed (' + r.status + '): the deck is served without it'); return false; }
  fs.writeFileSync(pzStamp, stamp); return true;
}
const presenter = ensurePresenter();

// ---------- avatars and voice sets, read at request time ----------
const avatarDir = path.join(PZ, 'private/avatar/web'), voixDir = path.join(PZ, 'preview-voices');
const avatars = () => { try { return fs.readdirSync(avatarDir).map((f) => /^avatar-([\w-]+)\.js$/.exec(f)).filter(Boolean).map((m) => m[1]).sort(); } catch (e) { return []; } };
// Default: the latest realistic one (real < real-v2 < real-v3 ...).
const defaultAvatar = () => { const v = (n) => (n === 'real' ? 1 : +(/^real-v(\d+)$/.exec(n) || [0, 0])[1]); return avatars().filter(v).sort((a, b) => v(b) - v(a))[0] || ''; };
const voiceSets = () => { try { return fs.readdirSync(voixDir).map((f) => /^presenter-(\w+)$/.exec(f)).filter((m) => m && fs.existsSync(path.join(voixDir, m[0], 'presenter.js'))).map((m) => m[1]).sort(); } catch (e) { return []; } };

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
api.get('/config', (c) => c.json({ instance: TOKEN, edit: EDIT, user: USER, tenant: TENANT.workspaceId, slides: D.order, versions: versions() }));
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
  // The script editor ("Éditable" mode): routes in review/script-edit.mjs; a save rebuilds the local presenter aside.
  registerScriptRoutes(api, { onSaved: presenter ? presenterRebuilder({ out: pzOut, catalog: path.join(site, 'deck-catalog.js'), audio: () => (['fr', 'en'].map(voiceDir).some((d) => fs.existsSync(d)) ? 'private' : 'none') }) : null });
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
// Scenarios (named sets of texts, presenter/tools/scenarios.mjs): the list for everyone, clone / rename / delete / publish with EDIT=1.
registerScenarioRoutes(api, { edit: EDIT, onChanged: presenter ? scenarioRefresher({ out: pzOut, catalog: path.join(site, 'deck-catalog.js'), audio: () => (['fr', 'en'].map(voiceDir).some((d) => fs.existsSync(d)) ? 'private' : 'none') }) : null });
if (EDIT) liveVoice(api); // live voice of the editor: POST voice/live (review/live-voice.mjs)
if (EDIT) registerTranslateRoutes(api); // automatic translation of the editor: POST translate (review/translate.mjs -> llm-mesh gateway, server side only)
const app = new Hono().route('/__review/api', api);
// A route that throws answers in JSON, as the pages expect, and the stack goes to the console.
app.onError((e, c) => { console.error(c.req.method, c.req.path, e); return c.json({ error: 'erreur du serveur local : ' + String(e && e.message || e) }, 500); });

// ---------- http ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.vtt': 'text/vtt; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const HEAD = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
const send = (res, status, body, type) => { res.writeHead(status, { 'content-type': type || 'text/plain; charset=utf-8', ...HEAD }); res.end(body); };
// A file of `base`, never outside it; byte ranges for the audio players.
function file(req, res, base, rel) {
  const abs = path.normalize(path.join(base, rel)); if (abs !== base && !abs.startsWith(base + path.sep)) return send(res, 403, 'forbidden');
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return send(res, 404, 'not found');
  const size = fs.statSync(abs).size, h = { 'content-type': TYPES[path.extname(abs).toLowerCase()] || 'application/octet-stream', 'accept-ranges': 'bytes', ...HEAD }, m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m && size && (m[1] || m[2])) { const a = m[1] ? +m[1] : Math.max(0, size - +m[2]), b = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1; if (a > b || a >= size) { res.writeHead(416, { 'content-range': 'bytes */' + size }); return res.end(); }
    res.writeHead(206, { ...h, 'content-range': 'bytes ' + a + '-' + b + '/' + size, 'content-length': b - a + 1 }); return fs.createReadStream(abs, { start: a, end: b }).pipe(res); }
  res.writeHead(200, { ...h, 'content-length': size }); fs.createReadStream(abs).pipe(res);
}
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// index.html of the site, plus what is local: presenter (chosen narration, or ?set=), avatar of the cinematic mode (?avatar=), review module.
function page(url) {
  let h = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
  const set = url.searchParams.get('set'), sets = voiceSets(), pz = set && sets.includes(set) ? 'voix/presenter-' + set + '/' : presenter ? 'presenter/' : '';
  if (pz && /src="presenter\/presenter\.js/.test(h)) h = h.replace(/(href|src)="presenter\/(presenter\.css|script-data\.js|presenter\.js)[^"]*"/g, (all, a, f) => a + '="' + pz + f + '"'); // a site built with the presenter
  else if (pz) h = h.replace('</head>', '<link rel="stylesheet" href="' + pz + 'presenter.css"></head>').replace(/(<script src="deck\.js[^"]*"><\/script>)/, '$1<script src="' + pz + 'script-data.js"></script><script src="' + pz + 'presenter.js"></script>');
  const asked = url.searchParams.get('avatar'), av = asked === 'none' ? '' : asked && avatars().includes(asked) ? asked : defaultAvatar();
  h = h.replace(/(<script src="cinematic\/loader\.js[^"]*") data-avatar="[^"]*"/, '$1'); // the published avatar of the site build gives way to the local choice
  if (av) h = h.replace(/<script src="cinematic\/loader\.js[^"]*"/, (all) => all + ' data-avatar="__local/avatar/' + av + '.js"');
  const cfg = { api: '__review/api', edit: EDIT, user: USER, tenant: TENANT.workspaceId, hub: 'local/', avatar: av, set: pz.startsWith('voix/') ? set : '' };
  const k = h.lastIndexOf('</body>');
  return h.slice(0, k) + '<script>window.DECK_REVIEW=' + JSON.stringify(cfg).replace(/</g, '\\u003c') + ';</script><script src="__review/review.js" defer></script>' + (EDIT ? '<script src="__review/editor.js" defer></script>' : '') + h.slice(k);
}
// /local/: every switch of this server on one page.
function hub() {
  const av = avatars(), def = defaultAvatar(), sets = voiceSets(); let chosen = {}; try { chosen = JSON.parse(fs.readFileSync(path.join(PZ, 'voice/selected.json'), 'utf8')); } catch (e) { chosen = {}; }
  const files = store.slides().map((sl) => { const rows = store.read(sl), th = new Set(rows.map((r) => r.threadId)); return '<li><code>review/comments/' + esc(sl) + '.json</code> · ' + th.size + ' fil(s), ' + rows.length + ' commentaire(s)</li>'; });
  const li = (href, text, note) => '<li><a href="' + href + '">' + esc(text) + '</a>' + (note ? ' <small>' + esc(note) + '</small>' : '') + '</li>';
  return '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Deck local</title>'
    + '<style>body{font:15px/1.5 system-ui,sans-serif;margin:32px auto;max-width:760px;padding:0 20px;color:#14141a}h1{font-size:22px}h2{font-size:16px;margin:26px 0 6px}ul{margin:0;padding-left:20px}small{color:#667}code{font-size:13px}a{color:#01055e}</style>'
    + '<h1>Deck local · un seul serveur</h1><p><code>' + esc(URL0) + '</code> · boucle locale uniquement · édition de texte : ' + (EDIT ? 'active' : 'inactive (<code>npm run local</code>)') + '</p>'
    + '<h2>Deck</h2><ul>' + li('../', 'Deck complet', 'narration ' + (presenter ? 'privée ' + ['fr', 'en'].map((l) => l + ' ' + (chosen[l] || '—')).join(', ') : 'absente') + ' · commentaires et édition : icône bulle de l’en-tête, C / E')
    + li('../#auto=0', 'Deck sans démarrage automatique') + li('../#voice=en&subs=en', 'Narration anglaise, sous-titres anglais') + '</ul>'
    + '<h2>Voix</h2><ul>' + li('../voix/', 'Comparateur de voix', 'chaque chapitre, un lecteur par jeu') + sets.map((x) => li('../?set=' + x, 'Deck avec le jeu ' + x, x === chosen.fr ? 'jeu retenu' : '')).join('') + (sets.length ? '' : '<li><small>aucun jeu : node presenter/tools/preview-voices.mjs</small></li>') + '</ul>'
    + '<h2>Avatar du mode cinématique <small>(Ctrl+Maj+X dans le deck)</small></h2><ul>' + av.map((x) => li('../?avatar=' + x, x, x === def ? 'par défaut (dernier réaliste)' : '')).join('') + li('../?avatar=none', 'none', 'sans avatar') + '</ul><p><small>Lus à chaque requête dans <code>presenter/private/avatar/web/avatar-&lt;nom&gt;.js</code> : un nouveau fichier apparaît ici sans reconstruction.</small></p>'
    + '<h2>Commentaires</h2><ul>' + (files.join('') || '<li><small>aucun pour l’instant</small></li>') + '</ul></html>';
}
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
    if (p === '/__review/review.js') return file(req, res, path.join(here, 'dist'), 'review.js');
    if (p === '/__review/editor.js' && EDIT) return file(req, res, path.join(here, 'dist'), 'editor.js');
    if (p === '/' || p === '/index.html') return send(res, 200, page(url), TYPES['.html']);
    if (p === '/local' || p === '/voix' || p === '/voices') { res.writeHead(302, { location: p + '/' }); return res.end(); }
    if (p === '/local/') return send(res, 200, hub(), TYPES['.html']);
    let m = /^\/__local\/avatar\/([\w-]+)\.js$/.exec(p); if (m) return file(req, res, avatarDir, 'avatar-' + m[1] + '.js');
    m = /^\/(?:voix|voices)\/(.*)$/.exec(p);
    if (m) { // the voice comparator; its "deck" links come back to the one deck of this server
      if (m[1] === 'index.html') { res.writeHead(302, { location: '../' + (url.searchParams.get('set') ? '?set=' + encodeURIComponent(url.searchParams.get('set')) : '') }); return res.end(); }
      if (m[1] === '' || m[1] === 'compare.html') {
        const f = path.join(voixDir, 'compare.html'); if (!fs.existsSync(f)) return send(res, 404, 'no voice comparator yet: node presenter/tools/preview-voices.mjs');
        return send(res, 200, fs.readFileSync(f, 'utf8').replace(/href="index\.html\?([^"]*)"/g, 'href="../#$1"').replace(/href="index\.html"/g, 'href="../"'), TYPES['.html']);
      }
      return file(req, res, voixDir, m[1]);
    }
    if (presenter && p.startsWith('/presenter/')) return file(req, res, pzOut, p.slice('/presenter/'.length));
    if (p === '/cinematic/loader.js' || p === '/cinematic/dist/cinematic.js') { if (fs.existsSync(path.join(root, p))) return file(req, res, path.join(root, 'cinematic'), p.slice('/cinematic/'.length)); } // the module as it is now
    m = /^\/slides\/([\w.-]+\.html)$/.exec(p); const id = m && slideOfFile[m[1]];
    if (id) { // the slide as the site build publishes it, from its current dist
      const src = path.join(root, 'slides', id, 'dist', m[1]);
      if (fs.existsSync(src)) { const h = fs.readFileSync(src, 'utf8'), k = h.lastIndexOf('</body>'); return send(res, 200, k < 0 ? h + bridge() : h.slice(0, k) + bridge() + h.slice(k), TYPES['.html']); }
    }
    return file(req, res, site, p);
  } catch (e) { console.error(e); if (res.headersSent) res.end(); else if (/^\/__review\/api\//.test(req.url || '')) send(res, 500, JSON.stringify({ error: 'erreur du serveur local : ' + (e && e.message) }), 'application/json'); else send(res, 500, 'error: ' + (e && e.message)); }
});
server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? 'port ' + PORT + ' is taken by another program (not this server): stop it, or set PORT' : e.message); process.exit(1); });
server.listen(PORT, HOST, () => {
  fs.writeFileSync(lockFile, JSON.stringify({ pid: process.pid, token: TOKEN, url: URL0, started: new Date().toISOString() }) + '\n');
  console.log('local deck: ' + URL0 + '   (every switch: ' + URL0 + 'local/)\n  comments -> review/comments/<slide>.json   edit: ' + (EDIT ? 'on' : 'off (npm run local)') + '   presenter: ' + (presenter ? 'narration ' + ['fr', 'en'].map((l) => path.basename(voiceDir(l))).join(', ') : 'off') + '   avatar: ' + (defaultAvatar() || 'none') + '   user: ' + USER.label);
});
