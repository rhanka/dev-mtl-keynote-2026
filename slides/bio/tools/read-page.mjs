// Reads the rendered text of a public page in a tab it creates and closes on the headless Chrome (CDP, IPv6).
import { open } from './cdp.mjs';
const p = await open(process.argv[2], { w: 1400, h: 900 });
await p.sleep(Number(process.argv[3] || 4000));
console.log(await p.eval('document.body.innerText'));
if (process.argv[4]) console.log(await p.eval(process.argv[4]));
await p.close();
