// Builds the static site: node tools/build-site.mjs  ->  site/ (deck player + every built slide).
// The chapter catalog is read from each slide's own `ready` message in a headless Chromium.
// A slide is published under the file name given by its `file` in deck/deck-data.js (default `slides/<id>.html`),
// taken from `slides/<id>/dist/`: `file: 'slides/usine-qa.html'` ships `slides/usine/dist/usine-qa.html` instead of `usine.html`.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { spawnSync } from 'node:child_process';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..'), site = path.join(root, 'site');
// Built aside, then swapped in at the end: the local server keeps serving a complete site/ while a build runs (several builds may run at once).
const out = path.join(root, 'site.build-' + process.pid); let swapped = false;
process.on('exit', () => { if (!swapped) fs.rmSync(out, { recursive: true, force: true }); });
const deckSrc = fs.readFileSync(path.join(root, 'deck/deck-data.js'), 'utf8'); const win = {}; new Function('window', deckSrc)(win); const D = win.DECK;
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const exe = process.env.CHROMIUM || fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0];
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'slides'), { recursive: true });
for (const f of ['index.html', 'deck.css', 'deck.js', 'deck-data.js', 'favicon.js']) fs.copyFileSync(path.join(root, 'deck', f), path.join(out, f));
// The header font of the deck: the slides' own Inter, inlined so that file:// needs no font request.
fs.writeFileSync(path.join(out, 'deck-font.css'), '@font-face{font-family:"Inter Variable";font-style:normal;font-display:block;font-weight:100 900;src:url(data:font/woff2;base64,' + fs.readFileSync(path.join(root, 'slides/journee/assets/fonts/inter-latin-wght-normal.woff2')).toString('base64') + ') format("woff2")}\n');
// Every published slide carries the deck bridge (deck/bridge.js): it hides the slide's own header when the deck asks,
// reports the header entries and controls, and forwards the keys the deck needs. A slide opened alone is unchanged.
const bridge = '<script data-deck-bridge>' + fs.readFileSync(path.join(root, 'deck/bridge.js'), 'utf8').replace(/<\/script/gi, '<\\/script') + '</script>';
const publish = (src, dst) => { const h = fs.readFileSync(src, 'utf8'), k = h.lastIndexOf('</body>'); fs.writeFileSync(dst, k < 0 ? h + bridge : h.slice(0, k) + bridge + h.slice(k)); };
// Runs in the probe page: waits for the slide's `ready`, then reads its header through the bridge, in both languages,
// and which header entry is lit in each view. The deck header is drawn from this, before any slide is loaded.
const PROBE = `window.__r = (async function () {
  var ready = null, hdr = null, at = 0, now = null, sleep = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
  addEventListener('message', function (e) { var m = e.data; if (!m || m.source !== 'slide') return; if (m.type === 'ready') ready = m; else if (m.type === 'header') { hdr = m; at = Date.now(); } else if (m.type === 'state') now = String(m.view); });
  for (var t = 0; !ready && t < 200; t++) await sleep(100);
  if (!ready) return null;
  var w = document.querySelector('iframe').contentWindow, say = function (m) { w.postMessage(m, '*'); };
  say({ type: 'chrome', header: false });
  for (t = 0; !hdr && t < 50; t++) await sleep(100);
  if (!hdr) return { ready: ready };
  var nav = {}, of = {}, settle = async function () { await sleep(400); for (var n = 0; Date.now() - at < 450 && n < 40; n++) await sleep(100); }; // a header may follow the picture: wait until it stops changing
  for (var l of ['en', 'fr']) { say({ type: 'lang', lang: l }); await settle(); nav[l] = hdr.nav.map(function (x) { return { label: x.label, title: x.title }; }); }
  for (var v of ready.views) { say({ type: 'goto', view: v }); for (t = 0; now !== String(v) && t < 60; t++) await sleep(100); await settle(); of[v] = now === String(v) ? hdr.active : -1; }
  return { ready: ready, nav: nav, of: of, tools: hdr.tools.length };
})();`;
// Hidden cinematic mode (Ctrl+Shift+X): a small loader; the module is fetched on first use only.
if (fs.existsSync(path.join(root, 'cinematic/dist/cinematic.js'))) { fs.mkdirSync(path.join(out, 'cinematic/dist'), { recursive: true }); for (const f of ['loader.js', 'dist/cinematic.js']) fs.copyFileSync(path.join(root, 'cinematic', f), path.join(out, 'cinematic', f)); }
// The speaker's avatar for that mode (tools/publish-media.mjs --avatar), published with his consent: loaded on first use only.
const cineAvatar = fs.existsSync(path.join(root, 'cinematic/dist/cinematic.js')) && fs.existsSync(path.join(root, 'cinematic/dist/avatar.js'));
if (cineAvatar) fs.copyFileSync(path.join(root, 'cinematic/dist/avatar.js'), path.join(out, 'cinematic/dist/avatar.js'));
const browser = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader'] }); const cat = {};
for (const id of D.order) {
  const name = path.basename((D.slides[id] || {}).file || id + '.html'), src = path.join(root, 'slides', id, 'dist', name); if (!fs.existsSync(src)) { console.log('skip (not built):', id, name); continue; }
  publish(src, path.join(out, 'slides', name));
  // A proposed variant is published next to the default one, for comparison, without entering the deck.
  for (const other of [id + '.html', id + '-qa.html']) { const o = path.join(path.dirname(src), other); if (other !== name && fs.existsSync(o)) fs.copyFileSync(o, path.join(out, 'slides', other)); }
  const media = path.join(root, 'slides', id, 'dist', 'media'); if (fs.existsSync(media)) fs.cpSync(media, path.join(out, 'slides', 'media'), { recursive: true, filter: (f) => !path.basename(f).startsWith('test-') });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const host = path.join(out, '.probe.html'); fs.writeFileSync(host, '<!doctype html><script>' + PROBE + '</script><iframe style="width:1200px;height:675px" src="slides/' + name + '"></iframe>');
  await page.goto('file://' + host); const got = await page.evaluate(() => Promise.race([window.__r, new Promise((ok) => setTimeout(() => ok(null), 60000))])); fs.rmSync(host); await page.close();
  if (!got) throw new Error('no ready message from ' + id);
  const r = got.ready; cat[id] = { views: r.views.map(String), sequence: r.sequence.map(String), labels: r.labels || {} };
  // Header entries: only those that some view lights (a slide's own section title, like "My bio", is dropped).
  if (got.nav) {
    const lit = [...new Set(Object.values(got.of).filter((i) => i >= 0))].sort((a, b) => a - b), short = (t) => String(t || '').replace(/\s*\([^)]*\)\s*$/, '');
    cat[id].nav = lit.map((i) => ({ i, fr: got.nav.fr[i].label, en: got.nav.en[i].label, tfr: short(got.nav.fr[i].title), ten: short(got.nav.en[i].title) }));
    cat[id].navOf = Object.fromEntries(Object.entries(got.of).filter(([, i]) => i >= 0).map(([v, i]) => [v, lit.indexOf(i)]));
  } else console.log('  no header report from', id, '(bridge silent): the deck header falls back to the chapter labels');
  console.log(id, cat[id].sequence.length, 'chapters', Object.keys(cat[id].labels).length ? '' : '(no labels)', cat[id].nav ? cat[id].nav.length + ' header entries: ' + cat[id].nav.map((n) => n.fr).join(' | ') : '');
}
await browser.close();
// The deck as PDFs (pdf/devmtl-2026-keynote-<scenario>-<fr|en>.pdf at the root of the repository, when they exist): shipped as
// site/pdf/ and listed in window.DECK_PDF, so the header's download menu shows what is there without requesting anything.
const pdfs = fs.existsSync(path.join(root, 'pdf')) ? fs.readdirSync(path.join(root, 'pdf')).filter((f) => /^devmtl-2026-keynote-[a-z0-9-]+-(fr|en)\.pdf$/.test(f)).sort() : [];
if (pdfs.length) { fs.mkdirSync(path.join(out, 'pdf'), { recursive: true }); for (const f of pdfs) fs.copyFileSync(path.join(root, 'pdf', f), path.join(out, 'pdf', f)); }
fs.writeFileSync(path.join(out, 'deck-catalog.js'), '// Generated by tools/build-site.mjs\nwindow.DECK_CATALOG = ' + JSON.stringify(cat) + ';\nwindow.DECK_PDF = ' + JSON.stringify(pdfs) + ';\n' + (process.env.WIP === '1' ? 'window.DECK_WIP = 1; // build flag WIP=1: work-in-progress badge of the online draft\n' : ''));
fs.writeFileSync(path.join(out, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
// The presenter (presenter/README.md): autoplay, narration clock, subtitles and avatar over the deck. Never built from presenter/private/.
// PRESENTER=voice hosts presenter/published/ (narration validated by the speaker, prepared by tools/publish-media.mjs --voice);
// otherwise it is built here without any audio. PRESENTER=0 leaves it out; the deck works without it.
const pz = path.join(out, 'presenter'), need = ['presenter.css', 'script-data.js', 'presenter.js'], has = () => need.every((f) => fs.existsSync(path.join(pz, f)));
if (process.env.PRESENTER === 'voice') {
  const pub = path.join(root, 'presenter/published');
  if (!fs.existsSync(path.join(pub, 'script-data.js'))) { console.error('PRESENTER=voice: presenter/published/ missing (node tools/publish-media.mjs --voice)'); process.exit(1); }
  fs.cpSync(pub, pz, { recursive: true }); fs.rmSync(path.join(pz, 'narration-takes.json'), { force: true });
  // Scenarios (presenter/tools/scenarios.mjs): the published ones as prepared by publish-media --voice; one that was published since
  // is built here from its text, reusing the published takes of its unchanged chapters (its changed chapters play without sound).
  { const SCN = await import('../presenter/tools/scenarios.mjs'), want = SCN.published().filter((n) => n !== SCN.FULL), have = fs.existsSync(path.join(pz, 'scenarios')) ? fs.readdirSync(path.join(pz, 'scenarios')).sort() : [];
    if (want.slice().sort().join() !== have.join() || !fs.existsSync(path.join(pz, 'scenario.js'))) {
      const r = SCN.refresh(pz, 'published', { audio: 'none', catalog: path.join(out, 'deck-catalog.js'), keepTakes: false }); if (r.failed.length) { console.error('scenario build failed: ' + r.failed.join(', ')); process.exit(1); }
      if (want.length) console.log('scenarios: built here from the published takes (' + want.join(', ') + '); run `node tools/publish-media.mjs --voice` to ship their own takes'); } }
  const pSrc = path.join(root, 'presenter/src');
  if (['timing.js', 'avatar.js', 'presenter.js'].every((f) => fs.existsSync(path.join(pSrc, f)))) {
    fs.writeFileSync(path.join(pz, 'presenter.js'), ['timing.js', 'avatar.js', 'presenter.js'].map((f) => fs.readFileSync(path.join(pSrc, f), 'utf8')).join('\n'));
  }
  if (fs.existsSync(path.join(pSrc, 'presenter.css'))) fs.copyFileSync(path.join(pSrc, 'presenter.css'), path.join(pz, 'presenter.css'));
} else if (process.env.PRESENTER !== '0') {
  const tool = path.join(root, 'presenter/tools/build.mjs');
  if (fs.existsSync(tool)) { const r = spawnSync(process.execPath, [tool, '--out', pz, '--catalog', path.join(out, 'deck-catalog.js'), '--audio', 'none', '--scenarios', 'published'], { stdio: ['ignore', 'ignore', 'inherit'] }); if (r.status !== 0) { console.log('presenter build failed (' + r.status + '): falling back to presenter/dist'); fs.rmSync(pz, { recursive: true, force: true }); } }
  if (!has() && fs.existsSync(path.join(root, 'presenter/dist/presenter.js'))) fs.cpSync(path.join(root, 'presenter/dist'), pz, { recursive: true, filter: (f) => !/(^|\/)(private|audio)(\/|$)/.test(path.relative(path.join(root, 'presenter/dist'), f)) });
  for (const f of ['narration-takes.json', 'audio', 'private']) fs.rmSync(path.join(pz, f), { recursive: true, force: true });
  if (fs.existsSync(path.join(pz, 'scenarios'))) for (const n of fs.readdirSync(path.join(pz, 'scenarios'))) fs.rmSync(path.join(pz, 'scenarios', n, 'narration-takes.json'), { force: true }); // recording-studio files and sound stay out of the site
}
// The scenario switch always carries the scenario files as they are now (their hidden slides included), whatever prepared the folder.
if (has() && fs.existsSync(path.join(pz, 'scenario.js'))) (await import('../presenter/tools/scenarios.mjs')).writeSwitch(pz);
const idx = path.join(out, 'index.html'), on = has(), onScn = on && fs.existsSync(path.join(pz, 'scenario.js')); // scenario.js: ?scenario=<name> picks a published narration scenario
// Multi-screen sync (presenter/src/sync{,-remote}.js, sync.css): shipped alongside the presenter, loaded lazily ONLY if role= is in the URL.
let syncPre = '', syncLoad = '';
if (on && fs.existsSync(path.join(root, 'presenter/src/sync.js')) && fs.existsSync(path.join(root, 'presenter/src/sync.css'))) {
  fs.copyFileSync(path.join(root, 'presenter/src/sync.js'), path.join(pz, 'sync.js'));
  fs.copyFileSync(path.join(root, 'presenter/src/sync.css'), path.join(pz, 'sync.css'));
  const hasRem = fs.existsSync(path.join(root, 'presenter/src/sync-remote.js'));
  if (hasRem) fs.copyFileSync(path.join(root, 'presenter/src/sync-remote.js'), path.join(pz, 'sync-remote.js'));
  const hasMan = fs.existsSync(path.join(root, 'presenter/src/remote-manifest.json'));
  if (hasMan) fs.copyFileSync(path.join(root, 'presenter/src/remote-manifest.json'), path.join(pz, 'remote-manifest.json'));
  const h10 = (f) => require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 10);
  const vJs = h10(path.join(pz, 'sync.js')), vCss = h10(path.join(pz, 'sync.css'));
  const vRem = hasRem ? h10(path.join(pz, 'sync-remote.js')) : '';
  const vMan = hasMan ? h10(path.join(pz, 'remote-manifest.json')) : '';
  const pwaInject = 'var d=document,h=d.head;var vp=d.querySelector("meta[name=viewport]");if(vp&&vp.content.indexOf("viewport-fit")<0)vp.content+=",viewport-fit=cover";[["apple-mobile-web-app-capable","yes"],["mobile-web-app-capable","yes"],["apple-mobile-web-app-status-bar-style","black-translucent"]].forEach(function(x){var mt=d.createElement("meta");mt.name=x[0];mt.content=x[1];h.appendChild(mt);});' + (hasMan ? 'var ml=d.createElement("link");ml.rel="manifest";ml.href="presenter/remote-manifest.json?v=' + vMan + '";h.appendChild(ml);' : '');
  syncPre = '<script>(function(){var m=/[?#&]role=(speaker|remote|screen|3d)(?:&|$)/.exec(location.search+"&"+location.hash);if(!m)return;' + pwaInject + 'if(m[1]!=="screen"||/[?#&]sound=0(?:&|$)/.test(location.search+"&"+location.hash)){window.__KD_SYNC_MUTE=1;window.Audio=function(){return{play:function(){return Promise.resolve()},pause:function(){},load:function(){},addEventListener:function(){},removeEventListener:function(){},muted:true,defaultMuted:true,volume:0,paused:true,ended:false,currentTime:0,duration:0,readyState:0,playbackRate:1,preservesPitch:true}};}})();</script>';
  syncLoad = '<script>(function(){if(!/[?#&]role=(speaker|remote|screen|3d)(?:&|$)/.test(location.search+"&"+location.hash))return;var d=document,l=d.createElement("link");l.rel="stylesheet";l.href="presenter/sync.css?v=' + vCss + '";d.head.appendChild(l);var go=function(){var s=d.createElement("script");s.src="presenter/sync.js?v=' + vJs + '";d.body.appendChild(s);};' + (hasRem ? 'var r=d.createElement("script");r.src="presenter/sync-remote.js?v=' + vRem + '";r.onload=r.onerror=go;d.body.appendChild(r);' : 'go();') + '})();</script>';
}
fs.writeFileSync(idx, fs.readFileSync(idx, 'utf8').replace('<script src="cinematic/loader.js"', cineAvatar ? '<script src="cinematic/loader.js" data-avatar="cinematic/dist/avatar.js"' : '<script src="cinematic/loader.js"').replace('<!--presenter-css-->', on ? '<link rel="stylesheet" href="presenter/presenter.css">' : '').replace('<script src="deck.js"></script>', (all) => (onScn ? '<script src="presenter/scenario.js"></script>' : '') + all).replace('<!--presenter-->', on ? syncPre + '<script src="presenter/script-data.js"></script>' + (onScn ? '<script>window.PRESENTER_SCENARIO&&PRESENTER_SCENARIO.load()</script>' : '') + '<script src="presenter/presenter.js"></script>' + syncLoad : ''));
console.log('presenter:', on ? 'hosted (' + fs.readdirSync(pz).join(', ') + ')' : 'not included');
// Online comments (review/REMOTE.md), only with REVIEW_REMOTE=<https origin of the remote comments service>; without the
// flag the site holds no byte of the review module. With it: site/review/review.js (the review UI, comment mode only)
// and site/review/config.js (the service URL, the deck's slides and the content version of each, stamped into new anchors).
const REMOTE = (process.env.REVIEW_REMOTE || '').replace(/\/$/, '');
if (REMOTE) {
  if (!/^https:\/\/[\w.-]+(:\d+)?$/.test(REMOTE)) { console.error('REVIEW_REMOTE must be an https origin, e.g. https://feedbacks.sent-tech.ca'); process.exit(1); }
  const rv = path.join(root, 'review');
  if (!fs.existsSync(path.join(rv, 'node_modules/esbuild')) || !fs.existsSync(path.join(rv, 'node_modules/@sentropic/design-system-svelte'))) {
    const r = spawnSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: rv, stdio: 'inherit' }); if (r.status !== 0) { console.error('REVIEW_REMOTE: `npm ci` failed in review/'); process.exit(1); }
  }
  await (await import(path.join(rv, 'build.mjs'))).build();
  const hash = (f) => require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 10), versions = {};
  for (const id of D.order) { const f = path.join(root, 'slides', id, 'dist', path.basename((D.slides[id] || {}).file || id + '.html')); versions[id] = fs.existsSync(f) ? hash(f) : 'dev'; }
  fs.mkdirSync(path.join(out, 'review'), { recursive: true }); fs.copyFileSync(path.join(rv, 'dist/review.js'), path.join(out, 'review/review.js'));
  fs.writeFileSync(path.join(out, 'review/config.js'), '// Generated by tools/build-site.mjs (REVIEW_REMOTE)\nwindow.DECK_REVIEW = ' + JSON.stringify({ remote: REMOTE, edit: false, tenant: 'dev-mtl-keynote-2026', slides: D.order, versions }) + ';\n');
  const h = fs.readFileSync(idx, 'utf8'), k = h.lastIndexOf('</body>');
  fs.writeFileSync(idx, h.slice(0, k) + '<script src="review/config.js"></script><script src="review/review.js" defer></script>' + h.slice(k));
  console.log('online comments: review module included, service ' + REMOTE);
}
// Live audience poll (polls/build.mjs): published at site/sondage/ (participant) and site/sondage/salle/ (16:9 room view).
if (fs.existsSync(path.join(root, 'polls/build.mjs'))) {
  const pollApi = (process.env.POLL_API !== undefined ? process.env.POLL_API : 'https://feedbacks.sent-tech.ca').replace(/\/$/, '');
  const pollTheme = process.env.POLL_THEME || 'devmtl';
  const rv = path.join(root, 'review'), pl = path.join(root, 'polls');
  const hasDs = (dir) => fs.existsSync(path.join(dir, 'node_modules/esbuild')) && fs.existsSync(path.join(dir, 'node_modules/@sentropic/design-system-svelte'));
  if (!hasDs(pl) && !hasDs(rv)) {
    const r = spawnSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: rv, stdio: 'inherit' });
    if (r.status !== 0) { console.error('polls: `npm ci` failed in review/'); process.exit(1); }
  }
  const { buildLiveSite } = await import(path.join(pl, 'build.mjs'));
  const res = await buildLiveSite(path.join(out, 'sondage'), { api: pollApi, theme: pollTheme });
  // Results page (QR of the results slide): the synthesis when there is one, else "results available soon", and the report sign-up.
  { const src = path.join(pl, 'resultats.html'); if (fs.existsSync(src)) { fs.mkdirSync(path.join(out, 'sondage/resultats'), { recursive: true }); fs.writeFileSync(path.join(out, 'sondage/resultats/index.html'), fs.readFileSync(src, 'utf8').replace('__POLL_API__', () => pollApi).replace('__POLL_PAGE__', () => ((D.poll || {}).variant === 'b' ? '../b/' : '../'))); } }
  // Variant B of the participant page (polls/README.md, A/B): the same app on the dependency set of polls/variant-b (design system
  // 0.49.0, exact version and integrity in its package-lock.json), at site/sondage/b/. Variant A above is not affected.
  { const vb = path.join(pl, 'variant-b');
    if (fs.existsSync(path.join(vb, 'package-lock.json'))) {
      if (!hasDs(vb)) { const r = spawnSync('npm', ['ci', '--ignore-scripts', '--legacy-peer-deps', '--no-audit', '--no-fund'], { cwd: vb, stdio: 'inherit' }); if (r.status !== 0) { console.error('polls: `npm ci` failed in polls/variant-b'); process.exit(1); } }
      const rb = await buildLiveSite(path.join(out, 'sondage/b'), { api: pollApi, theme: pollTheme, nodeModules: path.join(vb, 'node_modules') });
      console.log('live poll: site/sondage/b/ built (variant B, design system 0.49.0, ' + (rb.bytes / 1024).toFixed(0) + ' kB); QR target: variant ' + ((D.poll || {}).variant === 'b' ? 'B' : 'A'));
    } }
  console.log('live poll: site/sondage/ and site/sondage/salle/ built (' + (res.bytes / 1024).toFixed(0) + ' kB, theme ' + pollTheme + ', api ' + pollApi + ')');
}
// Swap the finished build in (two renames, so site/ is never missing for more than an instant).
{ const old = path.join(root, 'site.old-' + process.pid); if (fs.existsSync(site)) fs.renameSync(site, old); fs.renameSync(out, site); swapped = true; fs.rmSync(old, { recursive: true, force: true }); }
