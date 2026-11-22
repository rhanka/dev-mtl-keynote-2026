// node tools/fly.mjs <deck-hash> <out-prefix> "x,y,z,headingDeg,pitchDeg[,fov[,day]]" ...   several viewpoints in one session
import { open } from './cdp.mjs';
const [hash, prefix, ...views] = process.argv.slice(2), W = +(process.env.W || 1920), H = +(process.env.H || 1080);
const page = await open((process.env.BASE || 'http://[::1]:8790/') + 'index.html#' + hash, { w: W, h: H });
await page.sleep(2500); await page.eval('window.Cinematic.enter()'); await page.sleep(+(process.env.WAIT || 5500));
let i = 0;
for (const v of views) {
  const [x, y, z, hd, pt, fov, day] = v.split(',');
  if (x === 'follow') await page.eval(`(function(){var d=Cinematic.instance.debug;d.cam.mode='follow';${y ? `d.setDay('${y}');` : ''}d.kick()})()`);
  else await page.eval(`(function(){var d=Cinematic.instance.debug;d.cam.mode='fly';d.cam.flyPos.set(${x},${y},${z});d.cam.heading=${hd}*Math.PI/180;d.cam.pitch=${pt}*Math.PI/180;d.cam.fov=${fov || 40};${day ? `d.setDay('${day}');` : ''}d.kick()})()`);
  await page.sleep(day || x === 'follow' ? 1600 : 700); await page.shot(prefix + (i++) + (process.env.EXT || '.jpg'));
}
console.log(JSON.stringify(await page.eval('(function(){var s=Cinematic.stats();return {fps:s.fps,q:s.quality,calls:s.calls,tris:s.triangles}})()')), 'errors', page.errors.slice(0, 10)); await page.close();
