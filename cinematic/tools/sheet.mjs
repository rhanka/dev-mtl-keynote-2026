// A contact sheet of pictures, laid out by a headless Chrome (no image library):
// node tools/sheet.mjs <out.jpg> <columns> <picture>[=caption] ...      CELL=640 (width of a cell in px)
// A picture named "-" leaves its cell empty. Captions default to the file name.
import fs from 'node:fs'; import path from 'node:path'; import { open } from './cdp.mjs';
const [out, cols, ...items] = process.argv.slice(2), n = +cols, cw = +(process.env.CELL || 640), ch = Math.round(cw * 9 / 16), rows = Math.ceil(items.length / n);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cells = items.map((it) => { const k = it.indexOf('='), f = k < 0 ? it : it.slice(0, k), cap = k < 0 ? path.basename(f).replace(/\.\w+$/, '') : it.slice(k + 1);
  return f === '-' || !fs.existsSync(f) ? '<figure class="e"><figcaption>' + esc(f === '-' ? cap === '-' ? '' : cap : cap + ' (missing)') + '</figcaption></figure>' : '<figure><img src="file://' + encodeURI(path.resolve(f)) + '"><figcaption>' + esc(cap) + '</figcaption></figure>'; }).join('');
const html = '<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#101218;display:grid;grid-template-columns:repeat(' + n + ',' + cw + 'px);gap:6px;padding:6px;width:max-content}figure{margin:0;position:relative;width:' + cw + 'px;height:' + ch + 'px;background:#1b1e27}img{width:100%;height:100%;object-fit:cover;display:block}figcaption{position:absolute;left:0;top:0;font:600 13px/1.3 system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.72);padding:3px 8px}</style>' + cells;
const tmp = path.resolve(out.replace(/\.\w+$/, '') + '.sheet.html'); fs.writeFileSync(tmp, html);
const W = n * (cw + 6) + 6, H = rows * (ch + 6) + 6, page = await open('file://' + encodeURI(tmp), { w: W, h: H });
await page.eval('Promise.all([].map.call(document.images,function(i){return i.complete?0:new Promise(function(r){i.onload=i.onerror=r})}))'); await page.sleep(300);
await page.shot(out); await page.close(); fs.unlinkSync(tmp); console.log(out, W + 'x' + H, items.length, 'pictures');
