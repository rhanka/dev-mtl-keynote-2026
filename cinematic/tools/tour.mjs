// The guided stops of factory views in pictures, one by one (no waiting for the tour's own pace):
// node tools/tour.mjs <out-dir> <lang> <view> [<view> ...]      (views of the factory slide: y26, small26, svc27, ...; or <slide>:<view>, as delegation:dry)
// Per view: <out>/<view>-<lang>-0.jpg is the third-person view the transition ends on, then one picture per stop
// (<view>-<lang>-<n>-<stop>.jpg) once the camera has arrived and the panel is open. ONLY=graphrag,mcp keeps those stops.
// HIDE=<css selectors> are taken out of the pictures (default: the launch button and the voice note of the local presenter).
// FORCE=1 adds #cine-force (a Chrome with a software renderer); the sessions shown in a panel are printed in brackets.
import fs from 'node:fs'; import { open } from './cdp.mjs';
const [dir, lang, ...views] = process.argv.slice(2), only = process.env.ONLY ? process.env.ONLY.split(',') : null, W = +(process.env.W || 1920), H = +(process.env.H || 1080), hide = process.env.HIDE || '#pz-resume,#pz-note';
fs.mkdirSync(dir, { recursive: true });
for (const arg of views) {
  const view = arg.split(":").pop(), slide = arg.indexOf(":") < 0 ? "usine" : arg.split(":")[0];   // delegation:dry: a view of another slide built as a scene
  const page = await open((process.env.BASE || 'http://[::1]:8790/') + 'index.html#deck=' + slide + ':' + view + '&lang=' + lang + (process.env.FORCE ? '&cine-force' : ''), { w: W, h: H });
  await page.sleep(2500); await page.eval('(function(){var s=document.createElement("style");s.textContent=' + JSON.stringify(hide + '{display:none!important}') + ';document.head.appendChild(s)})()'); await page.eval('Cinematic.enter()'); await page.sleep(+(process.env.WAIT || 5600));
  await page.eval('Cinematic.instance.debug.focus.off=true'); await page.shot(`${dir}/${view}-${lang}-0.jpg`);
  const stops = JSON.parse(await page.eval('JSON.stringify(Cinematic.instance.debug.focus.stops.map(function(s){return s.id}))')), out = [];
  for (let i = 0; i < stops.length; i++) {
    if (only && !only.includes(stops[i])) continue;
    await page.eval(`(function(){var d=Cinematic.instance.debug,f=d.focus;f.off=false;f.forced=true;f.hands=0;f.tourI=${i};f.tourT=0;d.kick()})()`); await page.sleep(+(process.env.STOP || 3200));
    const s = JSON.parse(await page.eval('JSON.stringify(Cinematic.stats().focus)')); await page.shot(`${dir}/${view}-${lang}-${i + 1}-${String(stops[i]).replace(/[^a-z0-9]+/gi, '_')}.jpg`);
    out.push(stops[i] + (s.panel ? ' "' + s.title + '"' + (s.talks && s.talks.length ? ' [' + s.talks.join('; ') + ']' : '') : ' NO PANEL') + (s.stop === stops[i] ? '' : ' (on ' + s.stop + ')'));
  }
  const st = JSON.parse(await page.eval('JSON.stringify(Cinematic.stats())'));
  console.log(view, lang, st.shell, 'fps', st.fps, '|', out.join(' | '), page.errors.length ? 'ERRORS ' + page.errors.slice(0, 3).join(' ; ') : ''); await page.close();
}
