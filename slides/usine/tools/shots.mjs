// Verification driver: node tools/shots.mjs [views|mid|sizes|iframe|stress|fps|all] [view ...]
import path from 'node:path';
import { open } from './cdp.mjs';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const FILE = 'file://' + path.join(root, 'dist/usine.html');
const out = (n) => path.join(root, 'shots', n + '.png');
const mode = process.argv[2] || 'views', only = process.argv.slice(3);
const settle = async (p, ms = 2300) => { await p.sleep(ms); };
let bad = 0;
const report = (p, where) => { if (p.errors.length) { bad += p.errors.length; console.log('ERRORS in', where, p.errors.splice(0)); } };

if (mode === 'views' || mode === 'all') {
  const p = await open(FILE + '?motion=reduce');
  const views = only.length ? only : await p.eval('UsineSlide.views');
  for (const v of views) { await p.eval(`UsineSlide.go(${JSON.stringify(v)}, true)`); await settle(p, 1500); await p.shot(out('view-' + v));
    const ov = await p.eval(`(function(){ var L=[].slice.call(document.querySelectorAll('.us-layer:not(.is-out) .us-label')).filter(function(n){return n.style.visibility!=='hidden'}).map(function(n){var r=n.getBoundingClientRect();return {t:n.textContent.slice(0,22),r:[r.left,r.top,r.right,r.bottom]}}); var F=[].slice.call(document.querySelectorAll('.us-cards.is-on .us-card, .us-title__t, .us-title__s, .us-modes.is-on, .ss-steps')).map(function(n){var r=n.getBoundingClientRect();return {t:'#'+n.className.slice(0,14),r:[r.left,r.top,r.right,r.bottom]}}); var out=[]; function hit(a,b){return a.r[0]<b.r[2]-2&&b.r[0]<a.r[2]-2&&a.r[1]<b.r[3]-2&&b.r[1]<a.r[3]-2} for(var i=0;i<L.length;i++){ for(var j=i+1;j<L.length;j++) if(hit(L[i],L[j])) out.push(L[i].t+' x '+L[j].t); F.forEach(function(f){ if(hit(L[i],f)) out.push(L[i].t+' x '+f.t); }); } return out.join(' | '); })()`);
    if (ov) console.log('OVERLAP', v, ov); }
  report(p, 'views'); await p.close();
}
if (mode === 'mid' || mode === 'all') {
  const p = await open(FILE);
  const pairs = [['y22', 'y25'], ['y25', 'y26'], ['y26', 'small26'], ['small26', 'mfg26'], ['svc26', 'svc27'], ['mfg27', 'mfg27b'], ['mfg27b', 'mfg27c'], ['y27', 'brk'], ['brk', 'seg'], ['mfg26', 'startup26']];
  for (const [a, b] of pairs) { await p.eval(`UsineSlide.go('${a}', true)`); await p.sleep(400); await p.eval(`UsineSlide.go('${b}')`); await p.sleep(650); await p.shot(out(`mid-${a}-${b}`)); }
  console.log('stats', await p.eval('JSON.stringify(UsineSlide.stats())'));
  report(p, 'mid'); await p.close();
}
if (mode === 'sizes' || mode === 'all') {
  const p = await open(FILE + '?motion=reduce', { w: 1280, h: 720 });
  for (const v of ['y22', 'y26', 'y27', 'brk', 'seg', 'svc27', 'mfg27', 'mfg27b', 'mfg27c', 'small27', 'startup27', 'mfg26']) { await p.eval(`UsineSlide.go('${v}', true)`); await settle(p, 1500); await p.shot(out('s720-' + v)); }
  await p.eval(`UsineSlide.go('y26', true); UsineSlide.openPanel({type:'kw', id:'harness'})`); await settle(p, 1200); await p.shot(out('s720-panel'));
  report(p, 'sizes'); await p.close();
  const q = await open(FILE + '?motion=reduce');
  await q.eval(`UsineSlide.go('y26', true); UsineSlide.openPanel({type:'kw', id:'harness'})`); await settle(q, 1200); await q.shot(out('panel-kw'));
  await q.eval(`UsineSlide.openPanel({type:'abstract'})`); await settle(q, 900); await q.shot(out('panel-abstract'));
  await q.eval(`UsineSlide.openPanel({type:'view'})`); await settle(q, 900); await q.shot(out('panel-view'));
  await q.eval(`UsineSlide.closePanel(); UsineSlide.setLang('fr')`); await settle(q, 1200); await q.shot(out('fr-y26'));
  await q.eval(`UsineSlide.go('seg', true)`); await settle(q, 1200); await q.shot(out('fr-seg'));
  report(q, 'panels'); await q.close();
  const r = await open(FILE + '?renderer=2d');
  for (const v of ['y26', 'mfg27']) { await r.eval(`UsineSlide.go('${v}', true)`); await settle(r, 1200); await r.shot(out('fallback2d-' + v)); }
  console.log('2d stats', await r.eval('JSON.stringify(UsineSlide.stats())'));
  report(r, '2d'); await r.close();
}
if (mode === 'iframe' || mode === 'all') {
  const p = await open('file://' + path.join(root, 'dist/host-demo.html'), { w: 1600, h: 944 });
  await settle(p, 1500);
  const send = (m) => p.eval(`send(${JSON.stringify(m)})`);
  await p.shot(out('iframe-start'));
  await send({ type: 'prev' }); await p.sleep(300);
  await send({ type: 'goto', view: 'svc27' }); await settle(p); await p.shot(out('iframe-svc27'));
  await send({ type: 'enter', from: 'end' }); await p.sleep(600); await send({ type: 'next' }); await p.sleep(300);
  await p.shot(out('iframe-end'));
  console.log('host messages:', await p.eval('JSON.stringify(window.__msgs.map(function(m){return m.type+":"+(m.direction||m.view)}))'));
  report(p, 'iframe'); await p.close();
}
if (mode === 'stress' || mode === 'all') {
  const p = await open(FILE);
  const res = await p.eval(`(async function(){
    var S = UsineSlide, vs = S.views, n = 0, bad = [], rnd = function(a){ return a[Math.floor(Math.random()*a.length)]; };
    var acts = [function(){ S.go(rnd(vs)); }, function(){ S.next(); }, function(){ S.prev(); }, function(){ S.goYear(rnd([22,25,26,27])); }, function(){ S.goVision(rnd(['small','startup','svc','mfg'])); }, function(){ S.setLang(rnd(['en','fr'])); }, function(){ S.openPanel({type:'view'}); }, function(){ S.closePanel(); }];
    for (var i = 0; i < 400; i++) { rnd(acts)(); n++; await new Promise(function(r){ setTimeout(r, rnd([0, 15, 40, 120, 300])); }); }
    // settle on each view in turn and compare every part with its target
    for (var j = 0; j < vs.length; j++) {
      S.go(rnd(vs)); await new Promise(function(r){ setTimeout(r, 90); }); S.go(vs[j]); await new Promise(function(r){ setTimeout(r, 2100); });
      var t = UsineScene.states(vs[j]).parts, E = S.engine;
      E.parts.forEach(function(p){ var want = t[p.id] ? (t[p.id].o == null ? 1 : t[p.id].o) : 0; if (Math.abs(p.cur.o - want) > 0.01) bad.push(vs[j] + ':' + p.id + ' o=' + p.cur.o.toFixed(2)); if (want && t[p.id].p) { var d = Math.hypot(p.cur.p[0]-t[p.id].p[0], p.cur.p[1]-t[p.id].p[1], p.cur.p[2]-t[p.id].p[2]); if (d > 0.01) bad.push(vs[j] + ':' + p.id + ' d=' + d.toFixed(2)); } });
      if (S.state().view !== vs[j]) bad.push('state ' + vs[j]);
    }
    return JSON.stringify({ actions: n, bad: bad.slice(0, 20), badCount: bad.length, stats: S.stats() });
  })()`);
  console.log('stress', res); report(p, 'stress'); await p.close();
}
if (mode === 'fps' || mode === 'all') {
  const p = await open(FILE);
  const res = await p.eval(`(async function(){
    var S = UsineSlide, out = {};
    for (const pair of [['y25','y26'],['y26','svc26'],['svc26','svc27'],['mfg27','mfg27b'],['y27','seg']]) {
      S.go(pair[0], true); await new Promise(function(r){ setTimeout(r, 300); });
      var f0 = S.engine.drawn, t0 = performance.now(); S.go(pair[1]); await new Promise(function(r){ setTimeout(r, 1500); });
      out[pair.join('>')] = Math.round((S.engine.drawn - f0) * 1000 / (performance.now() - t0));
    }
    var f1 = S.engine.drawn, t1 = performance.now(); await new Promise(function(r){ setTimeout(r, 2000); });
    out.idle = Math.round((S.engine.drawn - f1) * 1000 / (performance.now() - t1));
    out.renderer = S.stats().renderer; out.segments = S.engine.parts.reduce(function(a, p){ return a + (p.obj.visible ? p.geo.segs.length / 7 : 0); }, 0);
    return JSON.stringify(out);
  })()`);
  console.log('fps', res); report(p, 'fps'); await p.close();
}
if (mode === 'leave' || mode === 'all') {
  const p = await open(FILE);
  await p.eval("UsineSlide.go('seg', true)"); await p.sleep(500); await p.eval("UsineSlide.next()"); await p.sleep(450); await p.shot(out('leave-1')); await p.sleep(500); await p.shot(out('leave-2')); await p.sleep(1200); await p.shot(out('leave-3'));
  console.log('leave log', await p.eval("JSON.stringify(window.__usineLog.slice(-2))"));
  await p.eval("UsineSlide.prev()"); await p.sleep(2000); await p.shot(out('leave-back'));
  report(p, 'leave'); await p.close();
}
console.log(bad ? 'console errors: ' + bad : 'no console errors');
