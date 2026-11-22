// Contact sheet of screenshots: node tools/sheet.mjs <name> <cols> file1.png file2.png ...  -> shots/sheet-<name>.png
import path from 'node:path'; import fs from 'node:fs';
import { open } from './cdp.mjs';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const [name, cols, ...files] = process.argv.slice(2);
const n = +cols, w = Math.floor(1900 / n), h = Math.round(w * 9 / 16), rows = Math.ceil(files.length / n);
const html = `<body style="margin:0;background:#888;display:grid;grid-template-columns:repeat(${n},${w}px);gap:4px;font:12px sans-serif">` + files.map((f) => `<div style="position:relative"><img src="file://${path.join(root, 'shots', f)}" style="width:${w}px;height:${h}px;display:block"><span style="position:absolute;left:0;bottom:0;background:#000;color:#fff;padding:1px 4px">${f}</span></div>`).join('') + '</body>';
const tmp = path.join(root, 'shots', '_sheet.html'); fs.writeFileSync(tmp, html);
const p = await open('file://' + tmp, { w: 1900 + (n - 1) * 4, h: rows * (h + 4) });
await p.sleep(500); await p.shot(path.join(root, 'shots', 'sheet-' + name + '.png')); await p.close(); fs.unlinkSync(tmp);
