// Transition frames: node tools/seq.mjs <deck-hash> <out-prefix> [ms,ms,...]  -> one shot before, then at each time after the toggle, then the exit
import { open } from './cdp.mjs';
const [hash, prefix, times = '150,500,900,1300,1800,2400,3000,4200'] = process.argv.slice(2), W = +(process.env.W || 1920), H = +(process.env.H || 1080);
const page = await open((process.env.BASE || 'http://[::1]:8790/') + 'index.html#' + hash, { w: W, h: H });
await page.sleep(3000); await page.shot(prefix + '-before.png');
const t0 = Date.now(); await page.eval('window.Cinematic.enter()'); console.log('enter resolved after', Date.now() - t0, 'ms, loadMs', await page.eval('Cinematic.loadMs'));
const start = Date.now();
for (const t of times.split(',').map(Number)) { const w = t - (Date.now() - start); if (w > 0) await page.sleep(w); await page.shot(prefix + '-in' + t + (process.env.EXT || '.jpg')); console.log(t, await page.eval('Cinematic.stats().tx.toFixed(2)')); }
if (process.env.EXIT !== '0') { await page.eval('Cinematic.exit()'); const s2 = Date.now(); for (const t of [400, 1000, 1500, 1900, 2600]) { const w = t - (Date.now() - s2); if (w > 0) await page.sleep(w); await page.shot(prefix + '-out' + t + (process.env.EXT || '.jpg')); } console.log('after exit', JSON.stringify(await page.eval('(function(){var s=Cinematic.stats();return {tx:s.tx,active:s.active,display:getComputedStyle(document.querySelector(".cine-root")).display,stage:document.querySelector("#stage").style.transform}})()'))); }
console.log('errors', page.errors.slice(0, 10)); await page.close();
