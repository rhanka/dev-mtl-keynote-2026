// Verification driver: node tools/shots.mjs [views|mid|sizes|iframe|stress|seq|fps|leave|all]
// Uses its own tab in an already running Chrome (CDP=http://[::1]:9333 by default) and closes it.
import path from 'node:path';
import { open } from './cdp.mjs';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const FILE = 'file://' + path.join(root, 'dist/delegation.html');
const out = (n) => path.join(root, 'shots', n + '.png');
const mode = process.argv[2] || 'views';
const VIEWS = ['frame', 'graph', 'two', 'manage', 'dry', 'org'];
let bad = 0;
const report = (p, where) => { if (p.errors.length) { bad += p.errors.length; console.log('ERRORS in', where, p.errors.splice(0)); } };
const is = (m) => mode === m || mode === 'all';

if (is('views')) {
  const p = await open(FILE + '?motion=reduce#view=graph');
  await p.send('Network.enable'); const reqs = []; 
  for (const v of VIEWS) { await p.eval(`DelegationSlide.go('${v}', true)`); await p.sleep(900); await p.shot(out('view-' + v)); }
  await p.eval(`DelegationSlide.setLang('en')`);
  for (const v of VIEWS.slice(1)) { await p.eval(`DelegationSlide.go('${v}', true)`); await p.sleep(900); await p.shot(out('en-' + v)); }
  await p.eval(`DelegationSlide.setLang('fr'); DelegationSlide.go('graph', true); DelegationSlide.openPanel({type:'node', id:'l.engram'})`); await p.sleep(900); await p.shot(out('panel-node'));
  await p.eval(`DelegationSlide.openPanel({type:'class', id:'lib'})`); await p.sleep(700); await p.shot(out('panel-class'));
  await p.eval(`DelegationSlide.go('two', true); DelegationSlide.openPanel({type:'view'})`); await p.sleep(900); await p.shot(out('panel-two'));
  await p.eval(`DelegationSlide.go('org', true); DelegationSlide.openPanel({type:'view'})`); await p.sleep(900); await p.shot(out('panel-org'));
  await p.eval(`DelegationSlide.closePanel(); DelegationSlide.go('graph', true); DelegationSlide.foldAll()`); await p.sleep(900); await p.shot(out('graph-folded'));
  await p.eval(`DelegationSlide.foldAll(); DelegationSlide.zoomAt([1400, 700], 2)`); await p.sleep(900); await p.shot(out('graph-zoom'));
  // overlapping node boxes in the graph view
  console.log('node overlaps:', await p.eval(`(function(){ DelegationSlide.resetView(); DelegationSlide.go('two', true); DelegationSlide.go('graph', true); var n = DelegationSlide.nodes().filter(function(x){return x.a>0.5}), o=[]; for (var i=0;i<n.length;i++) for (var j=i+1;j<n.length;j++) if (Math.abs(n[i].x-n[j].x) < (n[i].w+n[j].w)/2+4 && Math.abs(n[i].y-n[j].y) < (n[i].h+n[j].h)/2+2) o.push(n[i].id+'/'+n[j].id); return JSON.stringify(o); })()`));
  console.log('external requests:', await p.eval(`JSON.stringify(performance.getEntriesByType('resource').map(function(r){return r.name.slice(0,80)}))`));
  report(p, 'views'); await p.close();
}
if (is('mid')) {
  const p = await open(FILE + '#view=frame');
  await p.sleep(500); await p.shot(out('mid-frame-0'));
  await p.eval(`DelegationSlide.go('graph')`); for (const t of [350, 400, 500]) { await p.sleep(t); await p.shot(out('mid-frame-graph-' + t)); }
  await p.sleep(1500);
  const pairs = [['graph', 'two', [300]], ['two', 'manage', [500, 700, 700]], ['manage', 'dry', [900, 2500]], ['dry', 'org', [500]], ['org', 'graph', [700]], ['graph', 'manage', [900]]];
  for (const [a, b, ts] of pairs) { await p.eval(`DelegationSlide.go('${a}', true)`); await p.sleep(500); await p.eval(`DelegationSlide.go('${b}')`); let n = 0; for (const t of ts) { await p.sleep(t); await p.shot(out(`mid-${a}-${b}-${n++}`)); } }
  console.log('stats', await p.eval('JSON.stringify(DelegationSlide.stats())'));
  report(p, 'mid'); await p.close();
}
if (is('sizes')) {
  const p = await open(FILE + '?motion=reduce#view=graph', { w: 1280, h: 720 });
  for (const v of ['graph', 'two', 'org']) { await p.eval(`DelegationSlide.go('${v}', true)`); await p.sleep(900); await p.shot(out('s720-' + v)); }
  await p.eval(`DelegationSlide.setLang('en'); DelegationSlide.go('two', true)`); await p.sleep(900); await p.shot(out('s720-en-two'));
  report(p, 'sizes'); await p.close();
  const r = await open(FILE + '?renderer=2d&motion=reduce#view=org');
  await p.sleep(1200); await r.shot(out('fallback2d-org')); console.log('2d stats', await r.eval('JSON.stringify(DelegationSlide.stats())'));
  report(r, '2d'); await r.close();
}
if (is('iframe')) {
  const p = await open('file://' + path.join(root, 'dist/host-demo.html'), { w: 1600, h: 944 });
  await p.sleep(2600);
  const send = (m) => p.eval(`send(${JSON.stringify(m)})`);
  await p.shot(out('iframe-start'));
  await send({ type: 'prev' }); await p.sleep(300);
  await send({ type: 'goto', view: 'two' }); await p.sleep(1500); await p.shot(out('iframe-two'));
  await send({ type: 'lang', lang: 'en' }); await send({ type: 'goto', step: 4 }); await p.sleep(2600);
  await send({ type: 'next' }); await p.sleep(200); await send({ type: 'prev' }); await p.sleep(900);
  await send({ type: 'sequence', views: ['org', 'nope', 'graph', 'org'] }); await send({ type: 'enter', from: 'start' }); await p.sleep(500);
  await send({ type: 'next' }); await p.sleep(400); await send({ type: 'next' }); await p.sleep(300);
  await send({ type: 'sequence', views: [] }); await send({ type: 'enter', from: 'end' }); await send({ type: 'pause' }); await send({ type: 'resume' }); await send({ type: 'state' }); await p.sleep(400);
  console.log('host messages:', await p.eval('JSON.stringify(window.__msgs.map(function(m){return m.type+":"+(m.direction||m.view)+(m.type==="state"?"/"+m.step+"/"+m.steps+(m.leaving?"L":""):"")}))'));
  console.log('ready:', await p.eval('JSON.stringify(window.__msgs[0])'));
  report(p, 'iframe'); await p.close();
}
if (is('seq')) {
  const p = await open(FILE + '?motion=reduce#view=graph');
  const res = await p.eval(`(async function(){
    var S = DelegationSlide, out = [], w = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }, st = function(){ var s = S.state(); return s.view + ':' + s.step + '/' + s.steps + (s.leaving ? 'L' : ''); };
    S.setSequence(['org', 'graph', 'two']); out.push('set ' + st()); S.go('org', true); out.push(st()); S.next(); out.push('next ' + st()); S.next(); out.push('next ' + st()); S.next(); out.push('next(edge) ' + st()); S.prev(); out.push('prev ' + st());
    S.go('manage'); out.push('off-seq ' + st()); S.next(); out.push('next ' + st()); S.go('dry'); S.prev(); out.push('prev from dry ' + st());
    S.go('org', true); S.prev(); out.push('prev at first ' + st());
    S.setSequence(['two']); S.go('two', true); out.push('single ' + st() + ' dots=' + document.querySelectorAll('.ss-steps__dot').length);
    S.setSequence(['zzz']); out.push('invalid -> ' + S.state().sequence.join(','));
    S.setSequence([]); out.push('empty -> ' + S.state().sequence.join(',') + ' dots=' + document.querySelectorAll('.ss-steps__dot').length);
    window.postMessage({ slide: 'delegation', type: 'sequence', views: ['dry', 'two'] }, '*'); await w(100); out.push('message -> ' + S.state().sequence.join(','));
    window.postMessage({ slide: 'delegation', type: 'goto', view: 'frame' }, '*'); await w(100); out.push('goto frame ' + st()); S.next(); out.push('next ' + st());
    S.setSequence([]);
    return JSON.stringify(out);
  })()`);
  console.log('seq', res); report(p, 'seq'); await p.close();
}
if (is('stress')) {
  const p = await open(FILE + '#view=graph');
  const res = await p.eval(`(async function(){
    var S = DelegationSlide, vs = S.views, n = 0, bad = [], rnd = function(a){ return a[Math.floor(Math.random()*a.length)]; }, w = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
    var sf = document.querySelector('.ss-surface'), r = sf.getBoundingClientRect();
    var pe = function(t, x, y){ sf.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 1, clientX: r.left + x * r.width, clientY: r.top + y * r.height })); };
    var acts = [function(){ S.go(rnd(vs)); }, function(){ S.go(rnd(vs)); }, function(){ S.next(); }, function(){ S.next(); }, function(){ S.prev(); }, function(){ S.setLang(rnd(['en','fr'])); }, function(){ S.openPanel({type:'view'}); }, function(){ S.closePanel(); }, function(){ S.foldAll(); },
      function(){ S.zoomAt([Math.random()*1920, Math.random()*1080], rnd([0.7, 1.4, 2])); }, function(){ S.resetView(); }, function(){ var x = Math.random(), y = 0.15 + Math.random()*0.8; pe('pointerdown', x, y); pe('pointerup', x, y); },
      function(){ var x = Math.random(), y = 0.15 + Math.random()*0.8; pe('pointerdown', x, y); pe('pointermove', x + 0.1, y + 0.05); pe('pointerup', x + 0.1, y + 0.05); },
      function(){ S.setSequence(rnd([[], ['org','graph'], ['two','dry','manage'], ['graph']])); }, function(){ S.enter(Math.random() < 0.3); }, function(){ window.dispatchEvent(new KeyboardEvent('keydown', { key: rnd(['ArrowRight','ArrowLeft','Home','End','f','Escape','1','3','5','i','+','-']) })); }];
    for (var i = 0; i < 420; i++) { rnd(acts)(); n++; await w(rnd([0, 0, 15, 40, 120, 300])); }
    S.setSequence([]); S.closePanel(); S.resetView();
    for (var j = 0; j < vs.length; j++) {
      S.go(rnd(vs)); await w(110); S.go(vs[j]); await w(vs[j] === 'dry' ? 7600 : 3400);
      var b = S.settled(); if (S.state().view !== vs[j]) b.push('state'); if (b.length) bad.push(vs[j] + ': ' + b.slice(0, 6).join(', '));
    }
    S.go('org', true); S.next(); await w(1700); var b2 = S.settled(); if (!S.state().leaving) b2.push('not leaving'); if (b2.length) bad.push('leave: ' + b2.join(', '));
    S.prev(); await w(3200); b2 = S.settled(); if (S.state().leaving || S.state().view !== 'org') b2.push('not back'); if (b2.length) bad.push('back: ' + b2.join(', '));
    return JSON.stringify({ actions: n, bad: bad, stats: S.stats() });
  })()`);
  console.log('stress', res); report(p, 'stress'); await p.close();
}
if (is('fps')) {
  const p = await open(FILE + '#view=graph');
  const res = await p.eval(`(async function(){
    var S = DelegationSlide, out = {}, w = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
    for (const pair of [['frame','graph'],['graph','two'],['two','manage'],['manage','dry'],['dry','org'],['org','graph']]) {
      S.go(pair[0], true); await w(400);
      var n = 0, on = true, t0 = performance.now(); (function loop(){ if (!on) return; n++; requestAnimationFrame(loop); })();
      var f0 = S.stats().frames; S.go(pair[1]); await w(1800); on = false;
      var dt = performance.now() - t0; out[pair.join('>')] = 'raf ' + Math.round(n * 1000 / dt) + ' / drawn ' + Math.round((S.stats().frames - f0) * 1000 / dt);
    }
    out.renderer = S.stats().renderer; return JSON.stringify(out);
  })()`);
  console.log('fps', res); report(p, 'fps'); await p.close();
}
if (is('leave')) {
  const p = await open(FILE + '#view=org');
  await p.sleep(800); await p.eval('DelegationSlide.next()'); await p.sleep(350); await p.shot(out('leave-1')); await p.sleep(450); await p.shot(out('leave-2')); await p.sleep(1200); await p.shot(out('leave-3'));
  console.log('leave log', await p.eval('JSON.stringify(window.__delegationLog.slice(-3))'));
  console.log('axis', await p.eval(`(function(){ var r = document.querySelector('.dg-axis').getBoundingClientRect(); return JSON.stringify([r.left, r.right, r.top, r.height]); })()`));
  await p.eval('DelegationSlide.prev()'); await p.sleep(2600); await p.shot(out('leave-back'));
  report(p, 'leave'); await p.close();
}
console.log(bad ? 'console errors: ' + bad : 'no console errors');
