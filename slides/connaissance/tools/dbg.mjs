import { open } from './cdp.mjs'; import path from 'node:path';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const p = await open('file://' + path.join(root, 'dist/connaissance.html') + (process.argv[2] || ''));
try { await p.sleep(1500); console.log(p.errors); if (process.argv[3]) console.log(await p.eval(process.argv[3])); } finally { await p.close(); }
