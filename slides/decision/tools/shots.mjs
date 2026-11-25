// Verification driver: node tools/shots.mjs views|mid|sizes|iframe|stress|fps|clip|leave [args]
// Drives a running Chrome over CDP (own tab only). CDP=http://[::1]:9333 by default.
import path from 'node:path';
import { open } from './cdp.mjs';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const FILE = 'file://' + path.join(root, 'dist/decision.html');
const out = (n) => path.join(root, 'shots', n + '.png');
const mode = process.argv[2] || 'views', only = process.argv.slice(3);
let bad = 0;
const report = (p, where) => { if (p.errors.length) { bad += p.errors.length; console.log('ERRORS in', where, p.errors.splice(0)); } };
const OVERLAP = `(function(){ var L=[].slice.call(document.querySelectorAll('.us-layer:not(.is-out) .us-label')).filter(function(n){return n.style.visibility!=='hidden'}).map(function(n){var r=n.getBoundingClientRect();return {t:n.textContent.slice(0,22),r:[r.left,r.top,r.right,r.bottom],sw:n.scrollWidth-n.clientWidth}}); var F=[].slice.call(document.querySelectorAll('.us-title__t, .us-title__s, .ss-steps, .dc-bubble.is-on')).map(function(n){var r=n.getBoundingClientRect();return {t:'#'+n.className.slice(0,14),r:[r.left,r.top,r.right,r.bottom]}}); var out=[]; function hit(a,b){return a.r[0]<b.r[2]-2&&b.r[0]<a.r[2]-2&&a.r[1]<b.r[3]-2&&b.r[1]<a.r[3]-2} var vw=innerWidth,vh=innerHeight; for(var i=0;i<L.length;i++){ if(L[i].r[0]<0||L[i].r[2]>vw||L[i].r[3]>vh) out.push('OFFSTAGE '+L[i].t); for(var j=i+1;j<L.length;j++) if(hit(L[i],L[j])) out.push(L[i].t+' x '+L[j].t); F.forEach(function(f){ if(hit(L[i],f)) out.push(L[i].t+' x '+f.t); }); } var nv=document.querySelector('.ss-nav'), lg=document.querySelector('.ss-lang'); if(nv.lastChild.getBoundingClientRect().right>lg.getBoundingClientRect().left-10) out.push('NAV overflows'); return out.join(' | '); })()`;

if (mode === 'views') {
  for (const lang of ['en', 'fr']) {
    const p = await open(FILE + '?motion=reduce#lang=' + lang);
    const views = only.length ? only : await p.eval('DecisionSlide.views');
    for (const v of views) { await p.eval(`DecisionSlide.go(${JSON.stringify(v)}, true)`); await p.sleep(1600); await p.shot(out(`view-${lang}-${v}`)); if (v === 'decide') { for (let s = 1; s <= 4; s++) { await p.eval('DecisionSlide.next()'); await p.sleep(700); await p.shot(out(`view-${lang}-decide-sub${s}`)); if ((await p.eval('JSON.stringify(DecisionSlide.state())')).indexOf(`"sub":${s}`) < 0) console.log('SUB-STEP not applied', s); const ovs = await p.eval(OVERLAP); if (ovs) console.log('OVERLAP', lang, v, s, ovs); } } const ov = await p.eval(OVERLAP); if (ov) console.log('OVERLAP', lang, v, ov); }
    report(p, 'views ' + lang); await p.close();
  }
}
if (mode === 'live') { // animated states, with motion
  const p = await open(FILE + '?intro=0');
  for (const [v, waits] of [['blind', [600, 2300, 3300]], ['decide', [2200]], ['arch', [2200]], ['spec', [2200]], ['build', [1200, 4200, 7000]]]) {
    await p.eval(`DecisionSlide.go('${v}', true)`); let t = 0;
    for (const w of waits) { await p.sleep(w - t); t = w; await p.shot(out(`live-${v}-${w}`)); const ov = await p.eval(OVERLAP); if (ov) console.log('OVERLAP', v, w, ov); }
  }
  console.log('stats', await p.eval('JSON.stringify(DecisionSlide.stats())'));
  report(p, 'live'); await p.close();
}
if (mode === 'mid') {
  const p = await open(FILE + '?intro=0');
  for (const [a, b] of [['blind', 'decide'], ['decide', 'arch'], ['decide', 'spec'], ['spec', 'build'], ['build', 'blind'], ['blind', 'build'], ['arch', 'spec']]) { await p.eval(`DecisionSlide.go('${a}', true)`); await p.sleep(500); await p.eval(`DecisionSlide.go('${b}')`); await p.sleep(700); await p.shot(out(`mid-${a}-${b}`)); }
  report(p, 'mid'); await p.close();
  const q = await open(FILE);
  for (const t of [200, 800, 1300, 2400]) { await q.sleep(t === 200 ? 200 : 0); if (t > 200) await q.sleep(t - (t === 800 ? 200 : t === 1300 ? 800 : 1300)); await q.shot(out('intro-' + t)); }
  await q.eval(`DecisionSlide.go('build', true)`); await q.sleep(600); await q.eval('DecisionSlide.next()');
  for (const t of [400, 900, 1300, 1900]) { await q.sleep(t === 400 ? 400 : t - (t === 900 ? 400 : t === 1300 ? 900 : 1300)); await q.shot(out('leave-' + t)); }
  await q.eval('DecisionSlide.prev()'); await q.sleep(1900); await q.shot(out('leave-back'));
  console.log('log', await q.eval('JSON.stringify(window.__decisionLog.map(function(m){return m.type+":"+(m.direction||m.view)}))'));
  report(q, 'intro/leave'); await q.close();
}
if (mode === 'sizes') {
  const p = await open(FILE + '?motion=reduce', { w: 1280, h: 720 });
  for (const v of await p.eval('DecisionSlide.views')) { await p.eval(`DecisionSlide.go('${v}', true)`); await p.sleep(900); await p.shot(out('s720-' + v)); }
  await p.eval(`DecisionSlide.setLang('en'); DecisionSlide.go('decide', true)`); await p.sleep(900); await p.shot(out('s720-en-decide'));
  await p.eval(`DecisionSlide.openPanel({type:'kw', id:'gag'})`); await p.sleep(900); await p.shot(out('s720-panel'));
  report(p, 'sizes'); await p.close();
  const q = await open(FILE + '?motion=reduce');
  for (const [v, pn] of [['blind', { type: 'kw', id: 'gag' }], ['decide', { type: 'view' }], ['build', { type: 'kw', id: 'gate' }], ['decide', { type: 'kw', id: 'abstract' }]]) { await q.eval(`DecisionSlide.go('${v}', true); DecisionSlide.openPanel(${JSON.stringify(pn)})`); await q.sleep(900); await q.shot(out(`panel-${v}-${pn.id || 'view'}`)); }
  report(q, 'panels'); await q.close();
  const r = await open(FILE + '?renderer=2d&intro=0');
  for (const v of ['blind', 'decide', 'build']) { await r.eval(`DecisionSlide.go('${v}', true)`); await r.sleep(1200); await r.shot(out('fallback2d-' + v)); }
  console.log('2d stats', await r.eval('JSON.stringify(DecisionSlide.stats())'));
  report(r, '2d'); await r.close();
}
if (mode === 'iframe') {
  const p = await open('file://' + path.join(root, 'dist/host-demo.html'), { w: 1600, h: 944 });
  await p.sleep(2500);
  const send = (m) => p.eval(`send(${JSON.stringify(m)})`);
  await p.shot(out('iframe-start'));
  await send({ type: 'prev' }); await p.sleep(300);
  await send({ type: 'goto', view: 'spec' }); await p.sleep(2000); await p.shot(out('iframe-spec'));
  await send({ type: 'sequence', views: ['build', 'decide', 'nope'] }); await p.sleep(200);
  await send({ type: 'enter', from: 'start' }); await p.sleep(1800); await send({ type: 'next' }); await p.sleep(1800); await p.shot(out('iframe-seq'));
  await send({ type: 'next' }); await p.sleep(300);
  await send({ type: 'sequence', views: [] }); await p.sleep(200);
  await send({ type: 'enter', from: 'end' }); await p.sleep(600); await send({ type: 'next' }); await p.sleep(2200);
  await p.shot(out('iframe-end'));
  await send({ type: 'lang', lang: 'fr' }); await send({ type: 'state' }); await p.sleep(300);
  console.log('host messages:', await p.eval('JSON.stringify(window.__msgs.map(function(m){return m.type+":"+(m.direction||m.view)+"/"+m.step+"/"+m.steps}))'));
  console.log('ready:', await p.eval('JSON.stringify(window.__msgs[0])'));
  report(p, 'iframe'); await p.close();
}
if (mode === 'stress') {
  const p = await open(FILE);
  const res = await p.eval(`(async function(){
    var S = DecisionSlide, vs = S.views, bad = [], rnd = function(a){ return a[Math.floor(Math.random()*a.length)]; }, n = 0;
    var acts = [function(){ S.go(rnd(vs)); }, function(){ S.next(); }, function(){ S.prev(); }, function(){ S.setLang(rnd(['en','fr'])); }, function(){ S.openPanel({type:'view'}); }, function(){ S.openPanel({type:'kw', id: rnd(['gag','dev','posture','conductor','gate','abstract'])}); }, function(){ S.closePanel(); },
      function(){ S.setSequence(rnd([[], ['build','decide'], ['arch'], ['spec','blind','build','nope']])); }, function(){ S.enter(rnd(['start','end'])); }, function(){ window.dispatchEvent(new KeyboardEvent('keydown', {key: rnd(['ArrowRight','ArrowLeft','1','2','3','4','m','Home','End','i','a','Escape'])})); }, function(){ S.pause(); S.resume(); }];
    for (var i = 0; i < 360; i++) {
      rnd(acts)(); n++;
      await new Promise(function(r){ setTimeout(r, rnd([0, 0, 15, 40, 120, 300])); });
      var st = S.state(), seq = S.sequence();
      if (vs.indexOf(st.view) < 0) bad.push('bad view ' + st.view);
      if (st.step !== seq.indexOf(st.view)) bad.push('step mismatch');
      if (st.steps !== seq.length || !seq.length) bad.push('steps mismatch');
      var act = document.querySelectorAll('.ss-nav__item.is-active'); if (act.length !== 1) bad.push('nav active ' + act.length);
      if (document.querySelectorAll('.us-layer:not(.is-out)').length !== 1) bad.push('layers');
      if (document.querySelector('.ss-stage').classList.contains('is-leaving') !== st.leaving) bad.push('leaving flag');
    }
    S.setSequence([]); S.closePanel(); S.go('decide'); await new Promise(function(r){ setTimeout(r, 2600); });
    var e = S.engine, c = e.cam(), want = { }; 
    return JSON.stringify({ n: n, bad: bad.slice(0, 8), badCount: bad.length, cam: [c.t[0].toFixed(2), c.span.toFixed(2)], busy: e.busy(), visible: e.parts.filter(function(p){return p.obj.visible}).map(function(p){return p.id}).join(',') });
  })()`);
  console.log('stress', res);
  await p.shot(out('stress-end'));
  report(p, 'stress'); await p.close();
}
if (mode === 'clip') {
  const http = await import('node:http'); const fsm = await import('node:fs');
  const srv = http.createServer((q, r) => { const f = path.join(root, 'dist', decodeURIComponent(q.url.split('?')[0])); if (!fsm.existsSync(f)) { r.writeHead(404); r.end(); return; }
    const type = { '.html': 'text/html', '.webm': 'video/webm', '.gif': 'image/gif', '.mp4': 'video/mp4' }[path.extname(f)] || 'application/octet-stream'; const size = fsm.statSync(f).size, range = /bytes=(\d+)-(\d*)/.exec(q.headers.range || '');
    if (range) { const a = +range[1], b = range[2] ? +range[2] : size - 1; r.writeHead(206, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${a}-${b}/${size}`, 'Content-Length': b - a + 1 }); fsm.createReadStream(f, { start: a, end: b }).pipe(r); }
    else { r.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': size }); fsm.createReadStream(f).pipe(r); } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.on('listening', r)); const HTTP = 'http://127.0.0.1:' + srv.address().port + '/decision.html';
  for (const [name, url] of [['file-webm', FILE + '?clip=media/test-clip.webm&from=2&to=6&intro=0'], ['http-webm', HTTP + '?clip=media/test-clip.webm&from=2&to=6&intro=0'], ['file-gif', FILE + '?clip=media/test-clip.gif&intro=0'], ['file-missing', FILE + '?clip=media/none.webm&intro=0'], ['file-webm-intro-fr', FILE + '?clip=media/test-clip.webm&from=2&to=6#lang=fr']]) {
    const p = await open(url); const times = [];
    for (let i = 0; i < 6; i++) { await p.sleep(1000); times.push(+(await p.eval('DecisionSlide.clipTime()')).toFixed(1)); if (i === 1 || i === 4) await p.shot(out(`clip-${name}-${i}`)); }
    const st = JSON.parse(await p.eval('JSON.stringify({s: DecisionSlide.stats(), on: document.querySelector(".dc-clip").classList.contains("is-on"), bubble: document.querySelector(".dc-bubble").classList.contains("is-on") ? document.querySelector(".dc-bubble").textContent : null, gag: !!DecisionSlide.engine.byId.ganchor.obj.visible, log: window.__decisionLog.filter(function(m){return m.type==="clip-error"}).length})'));
    await p.eval("DecisionSlide.go('decide')"); await p.sleep(1700); const off = await p.eval('JSON.stringify({on: document.querySelector(".dc-clip").classList.contains("is-on"), paused: (document.querySelector(".dc-clip video")||{paused:true}).paused})');
    console.log(name, 'clip seconds since start:', times.join(' '), '| clip', st.s.clip, 'shown', st.on, 'bubble', JSON.stringify(st.bubble), 'gag drawn', st.gag, 'clip-error', st.log, '| after leaving the chapter', off, '| console', JSON.stringify(p.errors.splice(0)));
    await p.close();
  }
  srv.close();
}
if (mode === 'input') { // real mouse, touch and keyboard events through the browser
  const p = await open(FILE + '?intro=0'); const v = () => p.eval('DecisionSlide.state().view'); const log = [];
  const click = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); await p.sleep(250); };
  const key = async (k, code) => { for (const type of ['keyDown', 'keyUp']) await p.send('Input.dispatchKeyEvent', { type, key: k, code: code || k, windowsVirtualKeyCode: { ArrowRight: 39, ArrowLeft: 37, PageDown: 34, PageUp: 33 }[k] || 0 }); await p.sleep(250); };
  await click(960, 700); log.push('click stage -> ' + await v());
  await key('PageDown'); log.push('PageDown (clicker) -> ' + await v());
  await key('PageUp'); log.push('PageUp -> ' + await v());
  await key('ArrowRight'); log.push('ArrowRight -> ' + await v());
  await click(378, 49); log.push('click header 1 -> ' + await v());
  await click(1795, 49); log.push('click EN -> ' + await p.eval('DecisionSlide.state().lang'));
  await p.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  const swipe = async (x0, x1) => { await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: 600 }] }); for (let i = 1; i <= 5; i++) await p.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 5, y: 600 }] }); await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.sleep(300); };
  await swipe(1200, 700); log.push('swipe left -> ' + await v());
  await swipe(700, 1200); log.push('swipe right -> ' + await v());
  await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 900, y: 650 }] }); await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.sleep(300); log.push('tap -> ' + await v());
  console.log(log.join('\n')); report(p, 'input'); await p.close();
}
if (mode === 'net') { // every request the page makes, seen from the browser
  const reqs = []; const p = await open('about:blank');
  await p.send('Network.enable'); const ws = p; const seen = new Set();
  const page = await open(FILE + '?fps=1'); // resource timing of the slide itself
  for (const v of ['decide', 'arch', 'spec', 'build', 'blind']) { await page.eval(`DecisionSlide.go('${v}')`); await page.sleep(900); }
  await page.eval("DecisionSlide.openPanel({type:'kw', id:'gag'})"); await page.sleep(400);
  console.log('resources loaded by the page:', await page.eval('JSON.stringify(performance.getEntriesByType("resource").map(function(e){return e.name}))'));
  console.log('hidden -> paused:', await page.eval('(function(){ DecisionSlide.pause(); var a = DecisionSlide.stats().frames; return new Promise(function(r){ setTimeout(function(){ var b = DecisionSlide.stats().frames; DecisionSlide.resume(); r("frames while paused: " + (b - a)); }, 600); }); })()'));
  report(page, 'net'); await page.close(); await p.close();
}
if (mode === 'fps') {
  const p = await open(FILE + '?fps=1&intro=0');
  for (const v of ['blind', 'decide', 'spec', 'build']) { await p.eval(`DecisionSlide.go('${v}')`); await p.sleep(3200); console.log(v, await p.eval('JSON.stringify(DecisionSlide.stats())')); }
  report(p, 'fps'); await p.close();
}
console.log(bad ? `${bad} console error(s)` : 'no console error');
