// Contact sheets of screenshots: node tools/sheet.mjs <prefix> [cols]
import fs from 'node:fs'; import path from 'node:path'; import { open } from './cdp.mjs';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'shots');
const prefix = process.argv[2] || 'view-', cols = +process.argv[3] || 3;
const files = fs.readdirSync(root).filter((f) => f.startsWith(prefix) && f.endsWith('.png')).sort();
const per = cols * cols;
for (let i = 0; i < files.length; i += per) {
  const html = `<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},1fr);background:#888;gap:2px">` + files.slice(i, i + per).map((f) => `<div style="position:relative"><img src="${f}" style="width:100%;display:block"><b style="position:absolute;left:4px;bottom:2px;font:14px monospace;background:#ff0">${f}</b></div>`).join('') + '</body>';
  fs.writeFileSync(path.join(root, '_sheet.html'), html);
  const p = await open('file://' + path.join(root, '_sheet.html')); await p.sleep(500); await p.shot(path.join(root, `sheet-${prefix}${i / per}.png`)); await p.close();
}
fs.unlinkSync(path.join(root, '_sheet.html'));
