// The guided camera in pictures: node tools/focus.mjs <out-prefix> [track.json]
// With a presenter track: the track is fed to the mode the way the presenter does (one `speak`, then a `clock`
// every 100 ms), and a shot is taken at each time of TIMES (seconds of the track; the run starts 1.5 s before the first).
// Without a track: nobody talks, so the tour starts by itself; TIMES are then seconds after entering the mode.
// HASH=deck=usine:y26  TIMES=18.5,19.6,20.6  LANG2=en (without a track)  REDUCED=1 (prefers-reduced-motion)  QUALITY=low  KEYS=1 (then press W: the visitor takes over)
import fs from 'node:fs'; import { open } from './cdp.mjs';
const [prefix, file] = process.argv.slice(2), track = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : null, W = +(process.env.W || 1920), H = +(process.env.H || 1080);
const hash = process.env.HASH || (track ? 'deck=usine:' + String(track.id).split('.')[1] : 'deck=usine:y26'), times = (process.env.TIMES || (track ? '18.5,19.6,20.6,22.5' : '6,7,8,10,13,14.5')).split(',').map(Number), ext = process.env.EXT || '.jpg', lang = (track && track.lang) || process.env.LANG2 || 'fr';   // the deck reads lang= from its URL
const page = await open('about:blank', { w: W, h: H });
if (process.env.REDUCED === '1') await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
const loaded = new Promise((r) => setTimeout(r, 3000)); await page.send('Page.navigate', { url: (process.env.BASE || 'http://[::1]:8790/') + 'index.html#' + hash + '&lang=' + lang }); await loaded;
await page.eval('Cinematic.enter()'); const entered = Date.now();
if (process.env.QUALITY) await page.eval(`Cinematic.instance.setQuality('${process.env.QUALITY}')`);
const info = () => page.eval('JSON.stringify((function(){var s=Cinematic.stats(),f=s.focus;return {t:+(Cinematic.instance.debug.avatar.trackT||0).toFixed(2),stop:f.stop,part:f.part,src:f.src,panel:f.panel,title:f.title,text:f.text,cam:s.cam,labels:s.labels.length,fps:s.fps,q:s.quality}})())');
let start = entered, t0 = 0;
if (track) {
  await page.sleep(+(process.env.WAIT || 5200)); t0 = times[0] - 1.5;
  await page.eval(`(function(){var i=Cinematic.instance,tr=${JSON.stringify(track)},t0=${t0},s=performance.now();i.presenter({source:'presenter',type:'speak',track:tr,t:t0});window.__clk=setInterval(function(){var t=t0+(performance.now()-s)/1000;if(t>tr.duration){clearInterval(window.__clk);i.presenter({type:'stop'});return}i.presenter({source:'presenter',type:'clock',id:tr.id,t:t,playing:true,rate:1})},100)})()`);
  start = Date.now();
}
for (const t of times) {
  const w = (t - t0) * 1000 - (Date.now() - start); if (w > 0) await page.sleep(w);
  const name = prefix + '-' + String(t).replace('.', '_') + ext; await page.shot(name); console.log(t, await info());
}
if (process.env.KEYS === '1') { // the visitor takes the camera back: the panel folds, the third-person camera returns
  for (const type of ['rawKeyDown', 'keyUp']) { await page.send('Input.dispatchKeyEvent', { type, key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 }); await page.sleep(120); }
  await page.sleep(1800); await page.shot(prefix + '-after-key' + ext); console.log('after W', await info());
}
console.log('errors', page.errors.slice(0, 10)); await page.close();
