// Ad-hoc probe: node tools/probe.mjs '<url suffix>' '<js expression>' [shot name] [wait ms]
import path from 'node:path';
import { open } from './cdp.mjs';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const p = await open('file://' + path.join(root, 'dist/delegation.html') + (process.argv[2] || ''));
await p.sleep(+(process.argv[5] || 1200));
console.log(await p.eval(process.argv[3] || '1'));
if (process.argv[4]) { await p.sleep(600); await p.shot(path.join(root, 'shots', process.argv[4] + '.png')); }
if (p.errors.length) console.log('ERRORS', p.errors);
await p.close();
