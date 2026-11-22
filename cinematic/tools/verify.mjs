// End-to-end checks of the mode against a running Chrome (CDP=...) and a served demo (BASE=...).
// node tools/verify.mjs perf | toggles | idle | requests | reduced | lost | sizes     (several allowed)
import fs from 'node:fs'; import { open } from './cdp.mjs';
const BASE = process.env.BASE || 'http://[::1]:8790/', modes = process.argv.slice(2), out = {};
const stat = (page) => page.eval('JSON.stringify(Cinematic.stats())').then(JSON.parse);
// frames per second measured in the page with its own clock, over ms of steady state
const fpsOf = (page, ms) => page.eval(`new Promise(function(ok){var n=0,t0=performance.now(),worst=0,last=t0;function f(){var t=performance.now();worst=Math.max(worst,t-last);last=t;n++;if(t-t0<${ms})requestAnimationFrame(f);else ok({fps:+(n*1000/(t-t0)).toFixed(1),worstMs:+worst.toFixed(1)})}requestAnimationFrame(f)})`);
for (const mode of modes) {
  if (mode === 'perf') { // fps per quality level, factory and stage, 1920x1080
    const res = {};
    for (const hash of ['deck=usine:y26', 'deck=bio:1994']) {
      const page = await open(BASE + 'index.html#' + hash); await page.sleep(2500); await page.eval('Cinematic.enter()'); await page.sleep(6500);
      for (const q of ['high', 'medium', 'low']) { await page.eval(`(function(){var i=Cinematic.instance;i.setQuality('${q}');i.debug.kick()})()`); await page.sleep(1500); const f = await fpsOf(page, 4000), s = await stat(page); res[hash + ' ' + q] = Object.assign(f, { size: s.size.join('x'), calls: s.calls, tris: s.triangles, quality: s.quality }); }
      res.renderer = (await stat(page)).renderer; res.errors = (res.errors || []).concat(page.errors); await page.close();
    }
    out.perf = res;
  }
  if (mode === 'toggles') { // 100 toggles with state checks, memory before and after
    const page = await open(BASE + 'index.html#deck=usine:y26;bio:1994'); await page.sleep(2500);
    await page.send('HeapProfiler.enable'); const heap = async () => { await page.send('HeapProfiler.collectGarbage'); return (await page.send('Runtime.getHeapUsage')).usedSize; };
    await page.eval('Cinematic.enter()'); await page.sleep(5000); await page.eval('Cinematic.exit()'); await page.sleep(3000);
    const h0 = await heap(), g0 = await stat(page); let bad = 0, mid = null; const notes = [];
    for (let i = 0; i < 100; i++) {
      const on = await page.eval('Cinematic.instance.toggle()'); const wait = i % 10 === 9 ? 4500 : 60 + (i * 37) % 400; await page.sleep(wait);
      const s = await page.eval('JSON.stringify((function(){var s=Cinematic.stats(),r=document.querySelector(".cine-root"),st=document.querySelector("#stage");return {a:s.active,tx:s.tx,d:getComputedStyle(r).display,t:st.style.transform,n:document.querySelectorAll(".cine-root").length,c:document.querySelectorAll("canvas").length}})())').then(JSON.parse);
      const expect = i % 2 === 0; if (s.a !== expect || s.n !== 1) { bad++; notes.push(i + ':' + JSON.stringify(s)); }
      if (i % 10 === 9 && (s.tx !== 0 || s.d !== 'none' || s.t !== '')) { bad++; notes.push('settle ' + i + ':' + JSON.stringify(s)); }
      if (i % 20 === 5) await page.eval('document.getElementById("next").click()');
      if (i === 49) { mid = { heapMB: +((await heap()) / 1e6).toFixed(1), geometries: (await stat(page)).geometries, textures: (await stat(page)).textures }; }
    }
    await page.sleep(4000); const h1 = await heap(), g1 = await stat(page);
    out.toggles = { bad, after50: mid, notes: notes.slice(0, 5), heapMB: [+(h0 / 1e6).toFixed(1), +(h1 / 1e6).toFixed(1)], geometries: [g0.geometries, g1.geometries], textures: [g0.textures, g1.textures], final: { active: g1.active, tx: g1.tx }, errors: page.errors };
    await page.close();
  }
  if (mode === 'idle') { // the normal deck when the mode is never requested, with and without the loader tag
    const res = {};
    for (const [name, url] of [['with loader', BASE + 'index.html#deck=usine:y26'], ['without loader', BASE + 'index-plain.html#deck=usine:y26']]) {
      const page = await open(url); await page.send('Network.enable'); await page.sleep(4000);
      const f = await fpsOf(page, 3000); const r = await page.eval('JSON.stringify({module:!!window.__CinematicModule,three:typeof window.THREE,canvases:document.querySelectorAll("canvas").length,scripts:[].map.call(document.scripts,function(s){return s.src.split("/").pop()}),res:performance.getEntriesByType("resource").map(function(e){return e.name.split("/").slice(-2).join("/")+" "+e.transferSize})})').then(JSON.parse);
      res[name] = Object.assign(f, r, { errors: page.errors }); await page.close();
    }
    out.idle = res;
  }
  if (mode === 'requests') { // every request of a session that uses the mode: all same-origin, sizes, time to first frame
    const page = await open('about:blank'); await page.send('Network.enable'); const reqs = [];
    const ws = page; const origSend = page.send;
    await page.send('Page.navigate', { url: BASE + 'index.html#deck=usine:y26;bio:1994' }); await page.sleep(3000);
    const t = await page.eval('(async function(){var t0=performance.now();await Cinematic.enter();var t1=performance.now();await new Promise(function(r){(function w(){Cinematic.stats().tx>0?r():requestAnimationFrame(w)})()});return {enterMs:Math.round(t1-t0),firstFrameMs:Math.round(performance.now()-t0),loadMs:Cinematic.loadMs}})()');
    await page.sleep(5000); await page.eval('document.getElementById("next").click()'); await page.sleep(3000);
    const res = await page.eval('JSON.stringify(performance.getEntriesByType("resource").concat([].concat.apply([],[].map.call(document.querySelectorAll("iframe"),function(f){try{return f.contentWindow.performance.getEntriesByType("resource")}catch(e){return []}}))).map(function(e){return {u:e.name,size:e.transferSize,body:e.decodedBodySize}}))').then(JSON.parse);
    const origin = new URL(BASE).origin, external = res.filter((r) => !r.u.startsWith(origin) && !r.u.startsWith('data:') && !r.u.startsWith('blob:'));
    out.requests = Object.assign(t, { count: res.length, external, cinematic: res.filter((r) => /cinematic/.test(r.u)).map((r) => r.u.replace(origin, '') + ' ' + r.body + ' bytes'), errors: page.errors }); await page.close();
  }
  if (mode === 'reduced') { // prefers-reduced-motion: cut instead of travel, nothing moves at rest
    const page = await open('about:blank'); await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await page.send('Page.navigate', { url: BASE + 'index.html#deck=usine:y26' }); await page.sleep(3000);
    await page.eval('Cinematic.enter()'); await page.sleep(2500); const a = await stat(page); await page.sleep(2000); const b = await stat(page);
    await page.shot((process.env.SHOTS || 'shots') + '/reduced.png'); await page.eval('Cinematic.exit()'); await page.sleep(1200); const c = await stat(page);
    out.reduced = { reduced: a.reduced, txAfterEnter: a.tx, framesDrawnDuring2sAtRest: b.frames - a.frames, camMoved: a.camPos.join() !== b.camPos.join(), afterExit: { active: c.active, tx: c.tx }, errors: page.errors }; await page.close();
  }
  if (mode === 'lost') { // WebGL context loss while the mode is on, then a new toggle
    const page = await open(BASE + 'index.html#deck=usine:y26'); await page.sleep(2500); await page.eval('Cinematic.enter()'); await page.sleep(5500);
    await page.eval('(function(){var gl=Cinematic.instance.debug.renderer.getContext();window.__ext=gl.getExtension("WEBGL_lose_context");__ext.loseContext()})()'); await page.sleep(1200);
    const a = await page.eval('JSON.stringify((function(){var s=Cinematic.stats(),r=document.querySelector(".cine-root");return {instance:!!Cinematic.instance,active:!!s.active,rootInDom:!!r,toast:(document.querySelector(".cine-toast")||{}).textContent,stage:document.querySelector("#stage").style.transform}})())').then(JSON.parse);
    await page.sleep(800); await page.eval('Cinematic.toggle()'); await page.sleep(6000); const b = await stat(page); await page.shot((process.env.SHOTS || 'shots') + '/after-context-restore.png');
    out.lost = { afterLoss: a, afterRestoreAndToggle: { active: b.active, tx: b.tx, fps: b.fps }, errors: page.errors.filter((e) => !/CONTEXT_LOST|context lost/i.test(e)).slice(0, 6) }; await page.close();
  }
}
console.log(JSON.stringify(out, null, 1));
