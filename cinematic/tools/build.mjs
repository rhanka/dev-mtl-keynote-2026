// Builds dist/cinematic.js: one classic script (works on https and on file://, where module scripts are refused).
// No dependency: three.js r170, GLTFLoader and BufferGeometryUtils are wrapped as they are (vendor/), the
// sources of src/ are concatenated in name order inside one closure. The layouts, décor textures, placeholder avatar
// and robots are inlined. The layout is read again from the factory slide at every build (tools/extract-layout.mjs), so
// the mode cannot be built from a layout older than the slide; LAYOUT=keep builds from data/usine-layout.json as it is.
// node cinematic/tools/build.mjs
import fs from 'node:fs'; import path from 'node:path'; import { extractLayout } from './extract-layout.mjs';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// three.module.min.js ends with one `export{a as B,...};`
let three = rd('vendor/three.module.min.js');
const ex = three.lastIndexOf('export{'); if (ex < 0) throw new Error('three: export list not found');
const list = three.slice(ex + 7, three.lastIndexOf('}')).split(',').map((s) => { const m = /^(\S+) as (\S+)$/.exec(s.trim()); return m ? m[2] + ':' + m[1] : s.trim(); });
three = 'const THREE=(function(){' + three.slice(0, ex) + 'return{' + list.join(',') + '};})();';

const unImport = (src, from, to) => src.replace(new RegExp('import\\s*\\{([^}]*)\\}\\s*from\\s*\'' + from.replace(/[.\/]/g, '\\$&') + '\';'), (all, names) => 'const {' + names + '} = ' + to + ';');
let bgu = unImport(rd('vendor/BufferGeometryUtils.js'), 'three', 'THREE').replace(/^export function/gm, 'function');
bgu = bgu.replace(/export\s*\{([^}]*)\};?\s*$/, (all, names) => 'return {' + names + ', deepCloneAttribute, deinterleaveAttribute, deinterleaveGeometry};');
if (/^(import|export)\b/m.test(bgu)) throw new Error('BufferGeometryUtils: module syntax left');
let gltf = unImport(unImport(rd('vendor/GLTFLoader.js'), 'three', 'THREE'), '../utils/BufferGeometryUtils.js', 'BGU').replace(/export\s*\{\s*GLTFLoader\s*\};?/, 'return GLTFLoader;');
if (/^(import|export)\b/m.test(gltf)) throw new Error('GLTFLoader: module syntax left');

if (process.env.LAYOUT !== 'keep') { const next = JSON.stringify(extractLayout()), file = path.join(root, 'data/usine-layout.json'); if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== next) { fs.writeFileSync(file, next); console.log('data/usine-layout.json refreshed from slides/usine/src'); } }
{ const { extractDelegation } = await import('./extract-delegation.mjs'), next = JSON.stringify(extractDelegation()), file = path.join(root, 'data/delegation-layout.json'); if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== next) { fs.writeFileSync(file, next); console.log('data/delegation-layout.json refreshed from slides/delegation'); } }   // the view `dry` of the delegation slide (src/46-delegation.js)
{ const { extractConnaissance } = await import('./extract-connaissance.mjs'), file = path.join(root, 'data/connaissance-layout.json'), next = extractConnaissance(fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null); if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== next) { fs.writeFileSync(file, next); console.log('data/connaissance-layout.json refreshed from slides/connaissance'); } }   // four views of the connaissance slide (src/45-connaissance.js)
const srcs = fs.readdirSync(path.join(root, 'src')).filter((f) => f.endsWith('.js')).sort();
const glb = path.join(root, 'assets/avatar-placeholder.glb'), robots = path.join(root, 'assets/robots.json');
const banned = new RegExp('honn' + '[eê]t', 'i');
let out = '/* mode cinematique - /dev/mtl 2026 keynote. Built by cinematic/tools/build.mjs.\n' +
  ' * Contains three.js r170, GLTFLoader and BufferGeometryUtils (MIT, Copyright 2010-2024 Three.js Authors, see cinematic/vendor/LICENSE-three.txt).\n' +
  (fs.existsSync(robots) ? ' * The two humanoid robots (ROBOTS) are converted from the Unitree H1 and G1 descriptions of MuJoCo Menagerie (see cinematic/LICENSES.md):\n *\n' + rd('vendor/LICENSE-robots-unitree.txt').trim().split('\n').map((l) => (' *   ' + l).trimEnd()).join('\n') + '\n *\n' : '') +
  ' * Décor includes Poly Haven textures and an adapted skyline image created with Meshy (see cinematic/LICENSES.md). */\n' +
  '(function(){\n"use strict";\n' + three + '\nconst BGU=(function(){' + bgu + '})();\nconst GLTFLoader=(function(){' + gltf + '})();\n' +
  'const LAYOUT=' + rd('data/usine-layout.json') + ';\n' +
  'const ROBOTS=' + (fs.existsSync(robots) ? fs.readFileSync(robots, 'utf8') : 'null') + ';\n' +
  'const AVATAR_B64="' + (fs.existsSync(glb) ? fs.readFileSync(glb).toString('base64') : '') + '";\n';
out += 'const KN=' + rd('data/connaissance-layout.json') + ';\n';
out += 'const DELEGATION=' + rd('data/delegation-layout.json') + ';\n';
const decor = path.join(root, 'assets/decor');
const decorImage = (file, type) => 'data:image/' + type + ';base64,' + fs.readFileSync(path.join(decor, file)).toString('base64');
const decorMaps = {};
for (const kind of ['brick', 'concrete', 'floor']) {
  decorMaps[kind] = Object.fromEntries(['albedo', 'normal', 'roughness'].map((map) => [map, decorImage(kind + '-' + map + '.webp', 'webp')]));
}
out += 'const DECOR=' + JSON.stringify({ ...decorMaps, skyline: decorImage('montreal-skyline.png', 'png') }) + ';\n';
for (const f of srcs) { const s = rd('src/' + f); if (banned.test(s)) throw new Error('banned word in ' + f); out += '\n// ---- src/' + f + ' ----\n' + s + '\n'; }
out += '\n})();\n';
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/cinematic.js'), out);
try { new Function(out); } catch (e) { console.error('SYNTAX', e.message); process.exit(1); }
console.log('dist/cinematic.js', (out.length / 1024).toFixed(0) + ' KB', srcs.join(' '));
