// Regenerates artifact-claude/ (claude.ai artifact copy) from artifact/ (Sent Tech pages version).
import fs from 'node:fs';
import path from 'node:path';
const base = path.dirname(new URL(import.meta.url).pathname);
const A = path.join(base, 'artifact'), C = path.join(base, 'artifact-claude');
fs.mkdirSync(path.join(C, 'faces'), { recursive: true });
for (const f of fs.readdirSync(A)) if (/\.(js|css)$/.test(f) && f !== 'app.css') fs.copyFileSync(path.join(A, f), path.join(C, f));
for (const f of fs.readdirSync(path.join(A, 'faces'))) fs.copyFileSync(path.join(A, 'faces', f), path.join(C, 'faces', f));
let css = fs.readFileSync(path.join(A, 'app.css'), 'utf8').replace('position: sticky; top: 0; z-index: 5;', 'position: sticky; top: env(safe-area-inset-top, 0px); z-index: 5;');
fs.writeFileSync(path.join(C, 'app.css'), css);
let f = fs.readFileSync(path.join(C, 'factory.js'), 'utf8');
if (!f.includes('KD_NO_DOWNLOAD')) f = f.replace("const rec = $('scene-record');", "const rec = $('scene-record');\n  if (window.KD_NO_DOWNLOAD) { rec.hidden = true; }");
fs.writeFileSync(path.join(C, 'factory.js'), f);
fs.writeFileSync(path.join(C, 'env.js'), 'window.KD_NO_DOWNLOAD = true;\n');
const h = fs.readFileSync(path.join(A, 'index.html'), 'utf8');
const body = h.split('<body>')[1].split('</body>')[0].replace(/src="\/([\w.-]+\.js)"/g, 'src="$1"');
const title = h.match(/<title>[^<]*<\/title>/)[0];
fs.writeFileSync(path.join(C, 'index.html'), `${title}\n<link rel="stylesheet" href="sent-tech.css">\n<link rel="stylesheet" href="components.css">\n<link rel="stylesheet" href="app.css">\n<script src="env.js"></script>\n${body}`);
console.log('artifact-claude regenerated');
