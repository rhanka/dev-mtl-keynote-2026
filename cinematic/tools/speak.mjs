// Lip-sync check with a real presenter track: node tools/speak.mjs <track.json> <out-prefix>
// Plays the track on the mode's own clock, close-up on the avatar, shots at a few times with the active viseme.
import fs from 'node:fs'; import { open } from './cdp.mjs';
const [file, prefix] = process.argv.slice(2), track = JSON.parse(fs.readFileSync(file, 'utf8'));
const page = await open((process.env.BASE || 'http://[::1]:8790/') + 'index.html#deck=usine:y26'); await page.sleep(2500); await page.eval('Cinematic.enter()'); await page.sleep(6000);
await page.eval(`(function(){var i=Cinematic.instance,d=i.debug;d.cam.dist=11;d.cam.shoulder=0.4;d.cam.lift=5.9;d.cam.pitch=0.02;d.cam.heading=${Math.PI}-0.25;d.av.yawTo=-0.25;d.cam.fov=30;i.speak(${JSON.stringify(track)});d.kick()})()`);
const log = [];
for (const t of (process.env.TIMES || '1.3,3.6,5.2,9.0').split(',').map(Number)) {
  await page.eval(`new Promise(function(r){(function w(){var a=Cinematic.instance&&Cinematic.instance.debug;setTimeout(r, 0)})()})`);
  const now = await page.eval('Cinematic.instance.debug.avatar ? Cinematic.instance.debug.avatar.trackT : -1');
  await page.sleep(Math.max(0, (t - now) * 1000)); await page.shot(prefix + '-' + t + (process.env.EXT || '.jpg'));
  log.push(await page.eval('JSON.stringify((function(){var a=Cinematic.instance.debug.avatar,v=a.track.visemes[a.vi||0];return {t:+a.trackT.toFixed(2),viseme:v&&v.v,talk:+a.talk.toFixed(2),point:+a.point.toFixed(2)}})())'));
}
console.log(track.id, track.lang, 'visemeSource', track.visemeSource, 'voice', track.voice, '\n' + log.join('\n'), '\nerrors', page.errors.slice(0, 5)); await page.close();
