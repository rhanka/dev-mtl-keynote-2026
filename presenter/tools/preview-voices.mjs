// Private preview where the narration voice can be switched, to compare the sets on the same chapters:
//   node presenter/tools/preview-voices.mjs [--sets v1=presenter/private/voice/{lang},v2=presenter/private/voice/{lang}-v2,v3=presenter/private/voice/{lang}-v3]
//        [--default <set>, else the one of presenter/voice/selected.json] [--out presenter/preview-voices] [--catalog presenter/preview/deck-catalog.js] [--serve 8768]
//   -> <out>/index.html?set=v1|v2|v3 (the deck with the presenter, small selector at the bottom left; add &voice=en for the English narration)
//      <out>/compare.html            (every chapter, French then English, one player per set)
// Git-ignored, never published. It does not touch presenter/preview/. --serve starts a loopback-only static server.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { spawnSync } from 'node:child_process';
const here = path.dirname(new URL(import.meta.url).pathname), P = path.join(here, '..'), root = path.join(P, '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const out = path.resolve(arg('out', path.join(P, 'preview-voices'))), port = +arg('serve', 0);
const sets = String(arg('sets', 'v1=presenter/private/voice/{lang},v2=presenter/private/voice/{lang}-v2,v3=presenter/private/voice/{lang}-v3')).split(',').map((s) => s.split('=')).map(([name, dir]) => ({ name, dir: path.resolve(root, dir) })).filter((s) => fs.existsSync(s.dir.replace('{lang}', 'fr')) || fs.existsSync(s.dir.replace('{lang}', 'en')));
let chosen = null; try { chosen = JSON.parse(fs.readFileSync(path.join(P, 'voice/selected.json'), 'utf8')).fr; } catch { chosen = null; }   // the owner's choice is the default set
const def = arg('default', sets.some((s) => s.name === chosen) ? chosen : sets[sets.length - 1].name), catalog = path.resolve(arg('catalog', path.join(P, 'preview/deck-catalog.js')));
if (!arg('no-build')) {
  if (out === path.join(P, 'preview') || out === path.join(P, 'dist')) { console.error('Refused: use a folder of its own'); process.exit(2); }
  const node = (args) => { const r = spawnSync(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28 }); if (r.status) { process.stdout.write(String(r.stdout).split('\n').slice(-8).join('\n')); process.exit(r.status); } };
  node([path.join(here, 'preview.mjs'), '--out', out, '--audio', 'private', '--voice-dir', sets[0].dir, ...(fs.existsSync(catalog) ? ['--catalog', catalog] : [])]);
  fs.renameSync(path.join(out, 'presenter'), path.join(out, 'presenter-' + sets[0].name));
  for (const s of sets.slice(1)) node([path.join(here, 'build.mjs'), '--out', path.join(out, 'presenter-' + s.name), '--catalog', path.join(out, 'deck-catalog.js'), '--audio', 'private', '--voice-dir', s.dir]);
  // index.html: the presenter of the chosen set (?set=..., remembered), and a selector
  const names = JSON.stringify(sets.map((s) => s.name));
  const pick = `<script>(function(){var S=${names},m=/[?&#]set=(\\w+)/.exec(location.search+location.hash),k='kd-voice-set',v=m&&S.indexOf(m[1])>=0?m[1]:null;try{v=v||localStorage.getItem(k)}catch(e){}if(S.indexOf(v)<0)v=${JSON.stringify(def)};try{localStorage.setItem(k,v)}catch(e){}window.VOICE_SET=v;window.VOICE_SETS=S;`;
  let html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
  html = html.replace('<link rel="stylesheet" href="presenter/presenter.css">', pick + `document.write('<link rel="stylesheet" href="presenter-'+v+'/presenter.css">')})()</script>`)
    .replace('<script src="presenter/script-data.js"></script><script src="presenter/presenter.js"></script>', `<script>document.write('<script src="presenter-'+VOICE_SET+'/script-data.js"><\\/script><script src="presenter-'+VOICE_SET+'/presenter.js"><\\/script>')</script>` +
      `<script>(function(){var d=document.createElement('div');d.style.cssText='position:fixed;left:8px;bottom:8px;z-index:99999;font:12px system-ui,sans-serif;background:rgba(20,20,24,.82);color:#fff;border-radius:6px;padding:4px 6px;display:flex;gap:4px;align-items:center';d.appendChild(document.createTextNode('voix'));VOICE_SETS.forEach(function(s){var b=document.createElement('button');b.textContent=s;b.style.cssText='font:inherit;border:0;border-radius:4px;padding:2px 7px;cursor:pointer;'+(s===VOICE_SET?'background:#f59e0b;color:#111':'background:#444;color:#fff');b.onclick=function(){location.href=location.pathname+'?set='+s+(/[?&]voice=en/.test(location.search)?'&voice=en':'')+location.hash;};d.appendChild(b)});var a=document.createElement('a');a.href='compare.html';a.textContent='comparer';a.style.cssText='color:#9cf;margin-left:4px';d.appendChild(a);document.body.appendChild(d)})()</script>`);
  if (!html.includes('VOICE_SET')) { console.error('index.html: presenter tags not found'); process.exit(1); }
  fs.writeFileSync(path.join(out, 'index.html'), html);
  // compare.html: all chapters, one player per set
  const takes = JSON.parse(fs.readFileSync(path.join(out, 'presenter-' + sets[0].name, 'narration-takes.json'), 'utf8')).takes, esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const table = (lang) => '<h2 id="' + lang + '">' + (lang === 'fr' ? 'Français' : 'English') + '</h2><div style="overflow-x:auto"><table><tr><th>' + (lang === 'fr' ? 'Chapitre' : 'Chapter') + '</th>' + sets.map((s) => '<th>' + s.name + '</th>').join('') + '</tr>\n'
    + takes.map((t) => '<tr><td><b>' + esc(t.id) + '</b><p>' + esc(t[lang]) + '</p></td>' + sets.map((s) => { const f = 'presenter-' + s.name + '/audio/' + t.file[lang] + '.synthetic.m4a'; return '<td>' + (fs.existsSync(path.join(out, f)) ? '<audio controls preload="none" src="' + f + '"></audio>' : '—') + '</td>'; }).join('') + '</tr>').join('\n') + '</table></div>';
  fs.writeFileSync(path.join(out, 'compare.html'), '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Voix : comparaison</title><style>body{font:14px system-ui,sans-serif;margin:16px;background:#fff;color:#111}table{border-collapse:collapse;width:100%}td,th{border-top:1px solid #ddd;padding:6px;vertical-align:top;text-align:left}p{margin:2px 0 0;color:#555;font-size:12px;max-width:60ch}audio{width:230px;height:32px}a{color:#06c}@media(prefers-color-scheme:dark){body{background:#16161a;color:#eee}p{color:#aaa}td,th{border-color:#333}a{color:#9cf}}</style>'
    + '<h1>Narration : ' + sets.map((s) => s.name).join(' / ') + '</h1><p>Voix de synthèse d\'après la voix de l\'orateur. Copie privée, non publiée. <a href="#fr">Français</a> · <a href="#en">English</a> · <a href="index.html">Deck (français)</a> · <a href="index.html?voice=en&subs=en">Deck (English)</a></p>' + table('fr') + table('en') + '</html>\n');
  console.log('preview-voices:', out, 'sets', sets.map((s) => s.name).join(','), 'default', def);
}
if (port) {
  if ([8765, 8767, 9222].includes(port)) { console.error('Refused: this port belongs to something else'); process.exit(2); }
  const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webm': 'video/webm', '.mp4': 'video/mp4', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.vtt': 'text/vtt' };
  http.createServer((q, r) => {
    let p; try { p = path.join(out, path.normalize(decodeURIComponent(q.url.split(/[?#]/)[0])).replace(/^\/+/, '') || 'index.html'); } catch (e) { r.writeHead(400); return r.end(); }
    const f = fs.existsSync(p) && fs.statSync(p).isDirectory() ? path.join(p, 'index.html') : p; if (!(f + path.sep).startsWith(out + path.sep) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    const size = fs.statSync(f).size, h = { 'content-type': T[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' }, m = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range || '');
    if (m && size) { const a = m[1] ? +m[1] : Math.max(0, size - +m[2]), b = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1; if (a > b || a >= size) { r.writeHead(416, { 'content-range': 'bytes */' + size }); return r.end(); }
      r.writeHead(206, { ...h, 'content-range': `bytes ${a}-${b}/${size}`, 'content-length': b - a + 1 }); return fs.createReadStream(f, { start: a, end: b }).pipe(r); }
    r.writeHead(200, { ...h, 'content-length': size }); fs.createReadStream(f).pipe(r);
  }).listen(port, '127.0.0.1', () => console.log('http://localhost:' + port + '/?set=' + def + '   http://localhost:' + port + '/compare.html'));
}
