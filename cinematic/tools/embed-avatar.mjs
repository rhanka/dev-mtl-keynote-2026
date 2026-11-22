// Turns a validated avatar .glb into dist/avatar-scan.js, a classic script (loads on https and on file://):
// node cinematic/tools/embed-avatar.mjs <file.glb>   then add data-avatar="cinematic/dist/avatar-scan.js" to the loader tag.
import fs from 'node:fs'; import path from 'node:path';
const f = process.argv[2]; if (!f) { console.error('usage: embed-avatar.mjs <file.glb>'); process.exit(1); }
const b = fs.readFileSync(f); if (b.readUInt32LE(0) !== 0x46546C67) { console.error('not a binary glTF'); process.exit(1); }
const out = path.join(path.dirname(new URL(import.meta.url).pathname), '../dist/avatar-scan.js');
fs.writeFileSync(out, '// Avatar for the mode cinématique, embedded by cinematic/tools/embed-avatar.mjs from ' + path.basename(f) + '\n(function(){var s="' + b.toString('base64') + '",b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);window.__CINE_AVATAR=a.buffer;})();\n');
console.log(out, (fs.statSync(out).size / 1e6).toFixed(2) + ' MB');
