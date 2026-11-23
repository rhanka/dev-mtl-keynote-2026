// Verification driver: node tools/shots.mjs [views|mid|sizes|iframe|leave|stress|fps|net] [view ...]
// Drives a running Chrome over CDP (own tab only). CDP=http://[::1]:9333 by default.
import path from 'node:path';
import { open } from './cdp.mjs';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const FILE = 'file://' + path.join(root, 'dist/connaissance.html');
const out = (n) => path.join(root, 'shots', n + '.png');
const mode = process.argv[2] || 'views', only = process.argv.slice(3);
let bad = 0;
const report = (p, where) => { if (p.errors.length) { bad += p.errors.length; console.log('ERRORS in', where, p.errors.splice(0)); } };
const S = 'ConnaissanceSlide';
// labels that overlap each other, the title, the badge or the step dots; labels or title out of the stage
const OVERLAP = `(function(){ var k=${S}.engine?document.querySelector('.ss-stage').getBoundingClientRect():null; var sw=k.width, sx=k.left, sy=k.top, sh=k.height;
  var L=[].slice.call(document.querySelectorAll('.kn-layer:not(.is-out) .kn-label')).filter(function(n){return n.style.visibility!=='hidden'}).map(function(n){var r=n.getBoundingClientRect();return {t:n.textContent.slice(0,24),r:[r.left,r.top,r.right,r.bottom],sw:n.scrollWidth>n.clientWidth+1}});
  var F=[].slice.call(document.querySelectorAll('.kn-title__t, .kn-title__s, .kn-title__q, .kn-chip, .kn-badge.is-on, .ss-steps')).map(function(n){var r=n.getBoundingClientRect();return {t:'#'+n.className.slice(0,14),r:[r.left,r.top,r.right,r.bottom]}});
  var out=[]; function hit(a,b){return a.r[0]<b.r[2]-2&&b.r[0]<a.r[2]-2&&a.r[1]<b.r[3]-2&&b.r[1]<a.r[3]-2}
  for(var i=0;i<L.length;i++){ for(var j=i+1;j<L.length;j++) if(hit(L[i],L[j])) out.push(L[i].t+' x '+L[j].t); F.forEach(function(f){ if(hit(L[i],f)) out.push(L[i].t+' x '+f.t); });
    if(L[i].r[0]<sx-1||L[i].r[2]>sx+sw+1||L[i].r[1]<sy+sh*100/1080-1||L[i].r[3]>sy+sh+1) out.push('OUT '+L[i].t); if(L[i].sw) out.push('OVERFLOW '+L[i].t); }
  F.forEach(function(f){ if(f.r[0]<sx-1||f.r[2]>sx+sw+1) out.push('OUT '+f.t); });
  var nav=document.querySelector('.ss-nav'); if(nav.scrollWidth>nav.clientWidth+1) out.push('NAV overflow');
  return out.join(' | '); })()`;

if (mode === 'views') {
  for (const lang of ['fr', 'en']) {
    const p = await open(FILE + '?motion=reduce#lang=' + lang);
    const views = only.length ? only : await p.eval(S + '.views');
    for (const v of views) { await p.eval(`${S}.go(${JSON.stringify(v)}, true)`); await p.sleep(900); await p.eval(S + '.engine.renderNow()'); await p.sleep(250); await p.shot(out(`view-${lang}-${v}`)); const ov = await p.eval(OVERLAP); if (ov) console.log('OVERLAP', lang, v, ov); }
    report(p, 'views ' + lang); await p.close();
  }
}
if (mode === 'mid') {
  const p = await open(FILE);
  await p.sleep(350); await p.shot(out('mid-intro-1')); await p.sleep(600); await p.shot(out('mid-intro-2')); await p.sleep(1500);
  const seq = await p.eval(S + '.sequence()');
  const pairs = seq.slice(0, -1).map((a, i) => [a, seq[i + 1]]).concat([['bpmn2', 'onto'], ['y26', 'robots'], ['roles', 'bpmn']]);
  for (const [a, b] of pairs) { await p.eval(`${S}.go('${a}', true)`); await p.sleep(350); await p.eval(`${S}.go('${b}')`); await p.sleep(700); await p.shot(out(`mid-${a}-${b}`)); }
  console.log('stats', await p.eval(`JSON.stringify(${S}.stats())`));
  report(p, 'mid'); await p.close();
}
if (mode === 'sizes') {
  for (const lang of ['fr', 'en']) {
    const p = await open(FILE + '?motion=reduce#lang=' + lang, { w: 1280, h: 720 });
    for (const v of ['inf', 'y26', 'bpmn2', 'zones', 'scen', 'robots', 'onto', 'layers', 'roles', 'fin']) { await p.eval(`${S}.go('${v}', true)`); await p.sleep(900); await p.eval(S + '.engine.renderNow()'); await p.sleep(250); await p.shot(out(`s720-${lang}-${v}`)); const ov = await p.eval(OVERLAP); if (ov) console.log('OVERLAP 720', lang, v, ov); }
    await p.eval(`${S}.go('y26', true); ${S}.openPanel({type:'ev', id:'museagent'})`); await p.sleep(1000); await p.shot(out(`s720-${lang}-panel`));
    report(p, 'sizes ' + lang); await p.close();
  }
  const q = await open(FILE + '?motion=reduce');
  await q.eval(`${S}.go('y26', true); ${S}.openPanel({type:'ev', id:'legal'})`); await q.sleep(1000); await q.shot(out('panel-ev'));
  await q.eval(`${S}.openPanel({type:'events'})`); await q.sleep(800); await q.shot(out('panel-events'));
  await q.eval(`${S}.openPanel({type:'abstract'})`); await q.sleep(800); await q.shot(out('panel-abstract'));
  await q.eval(`${S}.go('scen', true); ${S}.openPanel({type:'view'})`); await q.sleep(900); await q.shot(out('panel-view'));
  report(q, 'panels'); await q.close();
  const r = await open(FILE + '?renderer=2d');
  await r.sleep(2500);
  for (const v of ['inf', 'bpmn2', 'zones', 'scen']) { await r.eval(`${S}.go('${v}', true)`); await r.sleep(1200); await r.shot(out('fallback2d-' + v)); }
  console.log('2d stats', await r.eval(`JSON.stringify(${S}.stats())`));
  report(r, '2d'); await r.close();
}
if (mode === 'iframe') {
  const p = await open('file://' + path.join(root, 'dist/host-demo.html'), { w: 1600, h: 944 });
  await p.sleep(2600);
  const send = (m) => p.eval(`send(${JSON.stringify(m)})`);
  await p.shot(out('iframe-start'));
  await send({ type: 'prev' }); await p.sleep(300);
  await send({ type: 'goto', view: 'scen' }); await p.sleep(2200); await p.shot(out('iframe-scen'));
  await send({ type: 'sequence', views: ['fin', 'nope', 'bpmn2', 'inf', 'bpmn2'] }); await p.sleep(200);
  await send({ type: 'goto', step: 0 }); await p.sleep(300); await send({ type: 'next' }); await p.sleep(300); await send({ type: 'next' }); await p.sleep(300); await send({ type: 'next' }); await p.sleep(300);
  await send({ type: 'sequence', views: [] }); await p.sleep(200);
  await send({ type: 'enter', from: 'end' }); await p.sleep(600); await send({ type: 'next' }); await p.sleep(1600);
  await p.shot(out('iframe-end'));
  await send({ type: 'enter', from: 'start' }); await p.sleep(200); await send({ type: 'lang', lang: 'fr' }); await p.sleep(200); await send({ type: 'state' }); await p.sleep(300);
  const msgs = JSON.parse(await p.eval('JSON.stringify(window.__msgs)'));
  console.log('host messages:', msgs.map((m) => m.type + ':' + (m.direction || m.view) + (m.type === 'state' ? '/' + m.step + '/' + m.steps : '')).join(' '));
  const rdy = msgs.find((m) => m.type === 'ready'); console.log('ready: views', rdy.views.length, 'sequence', rdy.sequence.length, 'labels', Object.keys(rdy.labels).length, JSON.stringify(rdy.labels.scen));
  report(p, 'iframe'); await p.close();
}
if (mode === 'leave') {
  const p = await open(FILE);
  await p.eval(`${S}.go('fin', true)`); await p.sleep(500); await p.eval(`${S}.next()`); await p.sleep(300); await p.shot(out('leave-1')); await p.sleep(1600); await p.shot(out('leave-2'));
  console.log('leave log', await p.eval('JSON.stringify(window.__knLog.slice(-3))'));
  // the handover frame: ink pixels must be on the lemniscate (a = 620, centre 960,600) or in the orange dot
  await p.eval(`${S}.prev()`); await p.sleep(2000); await p.shot(out('leave-back'));
  await p.eval(`${S}.go('roles', true)`); await p.sleep(400); await p.eval(`${S}.setSequence(['inf','roles'])`); await p.eval(`${S}.next()`); await p.sleep(1800); await p.shot(out('leave-from-roles'));
  report(p, 'leave'); await p.close();
}
if (mode === 'stress') {
  const p = await open(FILE);
  const res = await p.eval(`(async function(){
    var S = ${S}, vs = S.views, n = 0, bad = [], rnd = function(a){ return a[Math.floor(Math.random()*a.length)]; }, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
    var key = function(k){ window.dispatchEvent(new KeyboardEvent('keydown', { key: k })); };
    var acts = [function(){ S.go(rnd(vs)); }, function(){ S.next(); }, function(){ S.prev(); }, function(){ S.goChapter(Math.floor(Math.random()*8)); }, function(){ S.setLang(rnd(['en','fr'])); },
      function(){ S.openPanel({type: rnd(['view','events','abstract'])}); }, function(){ S.openPanel({type:'ev', id: rnd(['legal','muse','deepseek','dream','museagent','gemini','kimi'])}); }, function(){ S.closePanel(); },
      function(){ key(rnd(['ArrowRight','ArrowLeft','PageDown','PageUp','Home','End','1','2','3','4','5','6','7','8',' ','Escape','i','e','a'])); },
      function(){ S.setSequence(rnd([[], ['inf','bpmn2','zones','scen','fin'], ['fin','roles','y26'], ['x','scen']])); },
      function(){ window.postMessage({ slide: 'connaissance', type: rnd(['next','prev','state']) }, '*'); }, function(){ window.postMessage({ slide: 'connaissance', type: 'goto', view: rnd(vs) }, '*'); }];
    for (var i = 0; i < 420; i++) { rnd(acts)(); n++; await wait(rnd([0, 15, 40, 120, 300]));
      var s = S.state(), seq = S.sequence(); if (vs.indexOf(s.view) < 0 || s.steps !== seq.length || s.step !== seq.indexOf(s.view)) bad.push('state after action ' + i + ' ' + JSON.stringify(s)); }
    S.setSequence([]); S.closePanel();
    // settle on each view in turn and compare every part with its target
    for (var j = 0; j < vs.length; j++) {
      S.go(rnd(vs)); await wait(90); S.go(vs[j]); await wait(2900); // longer than the longest transition (the 2.4 s zoom)
      var t = KnScene.states(vs[j]).parts, E = S.engine;
      E.parts.forEach(function(p){ var w = t[p.id], want = w ? (w.o == null ? 1 : w.o) : 0; if (Math.abs(p.cur.o - want) > 0.01) bad.push(vs[j] + ':' + p.id + ' o=' + p.cur.o.toFixed(2));
        if (want && w.p) { var d = Math.hypot(p.cur.p[0]-w.p[0], p.cur.p[1]-w.p[1], p.cur.p[2]-w.p[2]); if (d > 0.01) bad.push(vs[j] + ':' + p.id + ' d=' + d.toFixed(2)); } });
      var c = E.cam(), cw = KnScene.cams[vs[j]]; if (Math.abs(c.span - cw.span) > 0.01 || Math.hypot(c.t[0]-cw.t[0], c.t[1]-cw.t[1]) > 0.01) bad.push('cam ' + vs[j]);
      if (S.state().view !== vs[j] || S.state().leaving) bad.push('state ' + vs[j]);
      var shown = document.querySelectorAll('.kn-layer:not(.is-out)').length; if (shown !== 1) bad.push('label layers ' + vs[j] + ' ' + shown);
    }
    return JSON.stringify({ actions: n, bad: bad.slice(0, 20), badCount: bad.length, stats: S.stats() });
  })()`);
  console.log('stress', res); report(p, 'stress'); await p.close();
}
if (mode === 'fps') {
  const p = await open(FILE);
  await p.sleep(2500);
  const res = await p.eval(`(async function(){
    var S = ${S}, out = {}, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
    for (const pair of [['inf','y26'],['bpmn2','field'],['zones','people'],['people','scen'],['robots','onto'],['roles','fin']]) {
      S.go(pair[0], true); await wait(300);
      var f0 = S.engine.drawn, t0 = performance.now(); S.go(pair[1]); await wait(1500);
      out[pair.join('>')] = Math.round((S.engine.drawn - f0) * 1000 / (performance.now() - t0));
    }
    var f1 = S.engine.drawn, t1 = performance.now(); await wait(2000);
    out.idle = Math.round((S.engine.drawn - f1) * 1000 / (performance.now() - t1));
    out.renderer = S.stats().renderer; out.parts = S.engine.parts.length; out.segments = S.engine.parts.reduce(function(a, p){ return a + p.geo.segs.length / 7; }, 0);
    return JSON.stringify(out);
  })()`);
  console.log('fps', res); report(p, 'fps'); await p.close();
}
if (mode === 'net') { // any request other than the file itself is a failure
  const p = await open('about:blank'); const reqs = [];
  await p.send('Network.enable');
  const prev = p.send; // collect through polling of performance entries inside the page as well
  await p.send('Page.navigate', { url: FILE }); await p.sleep(3000);
  const ent = await p.eval(`JSON.stringify(performance.getEntriesByType('resource').map(function(e){return e.name}))`);
  console.log('resource entries:', ent, '| processes drawn:', await p.eval(`${S}.stats().processes`));
  report(p, 'net'); await p.close();
}

if (mode === 'scen') { // people -> scen -> robots, FR then EN, 1920 and 1280, plus mid-transitions
  for (const lang of ['fr', 'en']) for (const [w, h] of [[1920, 1080], [1280, 720]]) {
    const p = await open(FILE + '?motion=reduce#lang=' + lang, { w, h });
    for (const v of ['people', 'scen', 'robots']) { await p.eval(`${S}.go('${v}', true)`); await p.sleep(900); await p.eval(S + '.engine.renderNow()'); await p.sleep(250); await p.shot(out(`scen-${lang}-${w}-${v}`)); const ov = await p.eval(OVERLAP); if (ov) console.log('OVERLAP', lang, w, v, ov); }
    report(p, 'scen ' + lang + w); await p.close();
  }
  const q = await open(FILE);
  await q.sleep(2500);
  for (const [a, b] of [['people', 'scen'], ['scen', 'robots'], ['robots', 'scen']]) { await q.eval(`${S}.go('${a}', true)`); await q.sleep(400); await q.eval(`${S}.go('${b}')`); await q.sleep(500); await q.shot(out(`scen-mid-${a}-${b}-1`)); await q.sleep(450); await q.shot(out(`scen-mid-${a}-${b}-2`)); }
  report(q, 'scen mid'); await q.close();
}
console.log(bad ? 'console errors: ' + bad : 'no console errors');

if (mode === 'zoom') { // the zoom between the detailed BPMN and the field, forward and backward: one frame per run, at a set time
  const p = await open(FILE + '#lang=' + (only[0] || 'fr'));
  await p.sleep(2500);
  const T = [150, 500, 800, 1050, 1300, 1550, 1800, 2100, 2900];
  for (const [a, b, n] of [['bpmn2', 'field', 'out'], ['field', 'bpmn2', 'in']]) for (let i = 0; i < T.length; i++) {
    await p.eval(`${S}.go('${a}', true)`); await p.sleep(350); await p.eval(`${S}.go('${b}')`); await p.sleep(T[i]); await p.shot(out(`zoom-${n}-${i}`));
  }
  console.log('stats', await p.eval(`JSON.stringify(${S}.stats())`), 'tile segments', await p.eval(`${S}.engine.byId.tiles.geo.segs.length / 7`));
  report(p, 'zoom'); await p.close();
}
