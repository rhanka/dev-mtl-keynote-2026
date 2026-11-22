// Drives the deck with real key events while the mode is on: node tools/nav.mjs <out-prefix> [deck-hash]
// Ctrl+Shift+X to enter, ArrowRight through the chapters, a shot at chosen chapters, Escape to leave.
import { open } from './cdp.mjs';
const [prefix, hash = ''] = process.argv.slice(2), W = +(process.env.W || 1920), H = +(process.env.H || 1080), want = (process.env.SHOTS || 'bio/1994,usine/y22,usine/y25,usine/y26,usine/small26,usine/y27,connaissance/inf,decision/blind,delegation/graph,journee/timeline').split(',');
const page = await open((process.env.BASE || 'http://[::1]:8790/') + 'index.html' + (hash ? '#' + hash : ''), { w: W, h: H });
const key = async (k, code, mods = 0, vk = 0) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code, modifiers: mods, windowsVirtualKeyCode: vk }); };
await page.sleep(3000);
await key('X', 'KeyX', 10, 88); await page.sleep(6000);
let st = await page.eval('JSON.stringify(Cinematic.stats())'); console.log('after Ctrl+Shift+X:', st.slice(0, 160));
const seen = [];
for (let i = 0; i < 70; i++) {
  const s = JSON.parse(await page.eval('JSON.stringify((function(){var s=Cinematic.stats(),d=Deck.state();return {deck:d.slide+"/"+d.view,cine:s.slide+"/"+s.view,mode:s.mode,active:s.active,mapped:s.mapped,day:s.day,labels:s.labels.length,focus:document.activeElement&&document.activeElement.className}})())'));
  seen.push(s.deck + ':' + s.mode + (s.deck === s.cine ? '' : '!=' + s.cine) + (s.active ? '' : ' INACTIVE') + (s.focus === 'cine-root' ? '' : ' focus=' + s.focus));
  if (want.includes(s.deck)) { await page.sleep(2200); await page.shot(prefix + '-' + s.deck.replace('/', '_') + (process.env.EXT || '.jpg')); }
  const before = s.deck; let moved = false;
  for (let tries = 0; tries < 4 && !moved; tries++) { await key('ArrowRight', 'ArrowRight', 0, 39); await page.sleep(700); for (let k = 0; k < 6 && !moved; k++) { moved = (await page.eval('(function(){var d=Deck.state();return d.slide+"/"+d.view})()')) !== before; if (!moved) await page.sleep(400); } }
  if (!moved) break;
}
console.log(seen.join('\n'));
await key('Escape', 'Escape', 0, 27); await page.sleep(3000);
console.log('after Escape:', await page.eval('JSON.stringify((function(){var s=Cinematic.stats();return {active:s.active,tx:s.tx,stage:document.querySelector("#stage").style.cssText,focus:document.activeElement.tagName}})())'));
console.log('errors', page.errors.slice(0, 10)); await page.close();
