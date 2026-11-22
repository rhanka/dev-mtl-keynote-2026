// Builds a throwaway copy of the published deck with the mode wired in, to test without touching deck/ or site/:
// node cinematic/tools/make-demo.mjs <out-dir>     (copies ../site, adds the loader tag, copies cinematic/{loader.js,dist})
import fs from 'node:fs'; import path from 'node:path';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..'), out = path.resolve(process.argv[2] || ''), bridge = process.argv.includes('--bridge');
if (!process.argv[2]) { console.error('usage: make-demo.mjs <out-dir> [--bridge]'); process.exit(1); }
fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(path.join(root, '../site'), out, { recursive: true });
fs.mkdirSync(path.join(out, 'cinematic/dist'), { recursive: true });
fs.copyFileSync(path.join(root, 'loader.js'), path.join(out, 'cinematic/loader.js')); fs.copyFileSync(path.join(root, 'dist/cinematic.js'), path.join(out, 'cinematic/dist/cinematic.js'));
const idx = path.join(out, 'index.html'); let html = fs.readFileSync(idx, 'utf8'); fs.writeFileSync(path.join(out, 'index-plain.html'), html); // the deck as published, for comparison
html = html.replace('</body>', '<script src="cinematic/loader.js" defer></script></body>'); fs.writeFileSync(idx, html);
const CSP = "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; connect-src 'self' data: blob:; frame-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'"; // the policy of tools/harden-site.mjs
if (process.argv.includes('--csp')) for (const f of ['index.html'].concat(fs.readdirSync(path.join(out, 'slides')).filter((x) => x.endsWith('.html')).map((x) => 'slides/' + x))) { const p = path.join(out, f); fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(/<head[^>]*>/i, (m) => m + '<meta http-equiv="Content-Security-Policy" content="' + CSP + '">')); }
if (bridge) for (const f of fs.readdirSync(path.join(out, 'slides'))) if (f.endsWith('.html')) { const p = path.join(out, 'slides', f); fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace('</body>', '<script>' + fs.readFileSync(path.join(root, 'slide-bridge.js'), 'utf8') + '</script></body>')); }
console.log('demo in', out, bridge ? '(slides carry the bridge)' : '');
