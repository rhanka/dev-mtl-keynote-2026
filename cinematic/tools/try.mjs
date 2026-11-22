// Quick look: node tools/try.mjs <deck-hash> <out.png> [waitMs] [js-to-eval-after-enter]   (CDP=... to pick the browser)
import { open } from './cdp.mjs';
const [hash, out, wait = '6000', js = ''] = process.argv.slice(2), W = +(process.env.W || 1920), H = +(process.env.H || 1080);
const page = await open((process.env.BASE || 'http://[::1]:8790/') + 'index.html#' + hash, { w: W, h: H });
await page.sleep(2500);
const r = await page.eval('window.Cinematic.enter().then(function(ok){return ok})');
await page.sleep(+wait);
if (js) console.log('eval:', JSON.stringify(await page.eval(js)));
await page.sleep(js ? 1500 : 0);
console.log('entered', r, JSON.stringify(await page.eval('JSON.stringify(window.Cinematic.stats())')).slice(0, 900));
await page.shot(out); console.log('errors', page.errors.slice(0, 12)); await page.close();
