// Frame-rate cost of the avatar beside each slide:  node presenter/tools/fps.mjs   (CDP env var = the Chrome to use)
// For every slide of the preview deck, the autopilot plays the slide's chapters for 12 s, once without and once with
// the avatar (overlay layout, subtitles off, so the stage keeps the same size). Measured in the deck page: frames per
// second of requestAnimationFrame, the longest gap between two frames, and the avatar's own draw time.
// The slides are same-process iframes: when a slide is too heavy, this rate drops. → shots/fps.json
import fs from 'node:fs'; import path from 'node:path'; import { openTab } from './cdp.mjs';
const P = path.join(path.dirname(new URL(import.meta.url).pathname), '..'), url = 'file://' + path.join(P, 'preview/index.html');
const win = {}; new Function('window', fs.readFileSync(path.join(P, 'preview/deck-catalog.js'), 'utf8'))(win); const CAT = win.DECK_CATALOG;
const tab = await openTab(undefined, { width: 1920, height: 1080 }), res = { when: new Date().toISOString(), rows: [] };
const meter = `new Promise(ok=>{let n=0,worst=0,last=performance.now(),t0=last;function f(t){n++;const d=t-last;if(d>worst)worst=d;last=t;if(t-t0>=12000)ok({fps:+(n/((t-t0)/1000)).toFixed(1),worstMs:Math.round(worst)});else requestAnimationFrame(f)}requestAnimationFrame(f)})`;
for (const s of Object.keys(CAT)) for (const av of [0, 1]) {
  await tab.goto('about:blank'); await tab.goto(url + '#deck=' + encodeURIComponent(s + ':' + CAT[s].sequence.join(',')) + '&sound=0&speed=1.6&layout=overlay&subs=off&avatar=' + av);
  await tab.until('window.Presenter && Presenter.state().id', 30000); await tab.sleep(1500); await tab.eval('Presenter.play()'); await tab.sleep(500);
  const m = await tab.eval(meter), st = await tab.eval('Presenter.state().avatarStats'); if (!res.renderer) res.renderer = await tab.eval(`(()=>{const c=document.createElement('canvas'),g=c.getContext('webgl2');if(!g)return 'none';const e=g.getExtension('WEBGL_debug_renderer_info');return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):'?'})()`);
  const row = { slide: s, avatar: !!av, ...m, avatarDrawMs: st ? +st.avgMs.toFixed(3) : null, avatarMaxMs: st ? +st.maxMs.toFixed(2) : null }; res.rows.push(row); console.log(JSON.stringify(row));
}
console.log('renderer:', res.renderer); fs.writeFileSync(path.join(P, 'shots/fps.json'), JSON.stringify(res, null, 1)); await tab.close();
