// Before / after captures for the "qa" variant, side by side, one image per subject -> avant-apres/.
// Also checks, on the variant, that no two leader lines cross and that no labels overlap.
// Usage: node tools/qa-shots.mjs        (starts and stops its own headless Chrome with the hardware GPU)
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawn } from 'node:child_process';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const cache = path.join(os.homedir(), '.cache/ms-playwright');
const dir = fs.readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort().pop();
const bin = path.join(cache, dir, fs.readdirSync(path.join(cache, dir)).filter((d) => d.startsWith('chrome-headless-shell'))[0], 'chrome-headless-shell');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'usine-qa-'));
const chrome = spawn(bin, ['--no-sandbox', '--remote-debugging-port=9478', '--user-data-dir=' + tmp, '--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist', '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
process.env.CDP = 'http://127.0.0.1:9478';
const { open } = await import('./cdp.mjs');
const work = path.join(root, 'shots', 'qa'); fs.mkdirSync(work, { recursive: true }); fs.mkdirSync(path.join(root, 'avant-apres'), { recursive: true });
const A = 'file://' + path.join(root, 'dist/usine.html'), B = 'file://' + path.join(root, 'dist/usine-qa.html');
// subject: [name, view, clip or null, query for "after", query for "before"]
const subjects = [
  ['y26', 'y26', null], ['y26-centre-x2', 'y26', { x: 880, y: 330, width: 640, height: 440, scale: 2 }], ['y26-avant-gauche-x2', 'y26', { x: 560, y: 520, width: 640, height: 440, scale: 2 }],
  ['y27', 'y27', null], ['y25', 'y25', null], ['y22', 'y22', null], ['quai-rampe', 'y26', { x: 620, y: 540, width: 1300, height: 420, scale: 1 }],
  ['svc27', 'svc27', null], ['mfg27b', 'mfg27b', null],
  ['option-expedition-y26', 'y26', null, '?ship=1&motion=reduce', B + '?motion=reduce'], ['option-expedition-y27', 'y27', null, '?ship=1&motion=reduce', B + '?motion=reduce'],
  ['alt-manuel-unique-y26', 'y26', null, '?manual=big&motion=reduce', B + '?motion=reduce', 'variante qa + un seul grand manuel'], ['alt-graphe-au-sol-y26', 'y26', null, '?graph=floor&motion=reduce', B + '?motion=reduce', 'variante qa + graphe en reflet au sol'], ['alt-graphe-au-mur-y26', 'y26', null, '?graph=wall&motion=reduce', B + '?motion=reduce', 'variante qa + graphe sur une vitre au-dessus du mur'],
  ['y26-miroir-x2', 'y26', { x: 760, y: 215, width: 1080, height: 446, scale: 2 }], ['seg', 'seg', null],
  ['option-expedition-y22', 'y22', null, '?ship=1&motion=reduce', B + '?motion=reduce'], ['option-expedition-quai-x2', 'y26', { x: 1180, y: 480, width: 740, height: 460, scale: 2 }, '?ship=1&motion=reduce', B + '?motion=reduce'],
];
const check = `(function(){ var ls=[].slice.call(document.querySelectorAll('.us-leaders line')).filter(function(l){return l.style.display!=='none'}).map(function(l){return [+l.getAttribute('x1'),+l.getAttribute('y1'),+l.getAttribute('x2'),+l.getAttribute('y2')]}); var n=0; function ccw(a,b,c,d,e,f){return (e-a)*(d-b)-(f-b)*(c-a)} for(var i=0;i<ls.length;i++)for(var j=i+1;j<ls.length;j++){var p=ls[i],q=ls[j]; if(ccw(p[0],p[1],p[2],p[3],q[0],q[1])*ccw(p[0],p[1],p[2],p[3],q[2],q[3])<0&&ccw(q[0],q[1],q[2],q[3],p[0],p[1])*ccw(q[0],q[1],q[2],q[3],p[2],p[3])<0)n++;} var E=[].slice.call(document.querySelectorAll('.us-layer:not(.is-out) .us-label')).filter(function(e){return e.style.visibility!=='hidden'}); var F=[].slice.call(document.querySelectorAll('.us-cards.is-on .us-card, .us-title__t, .us-title__s, .us-modes.is-on')); var L=E.concat(F).map(function(e){return e.getBoundingClientRect()}); var o=0, who=[]; for(i=0;i<E.length;i++)for(j=i+1;j<L.length;j++) if(L[i].left<L[j].right-2&&L[j].left<L[i].right-2&&L[i].top<L[j].bottom-2&&L[j].top<L[i].bottom-2){o++; who.push(E[i].textContent.slice(0,18)+' x '+(j<E.length?E[j].textContent.slice(0,18):'#'+F[j-E.length].className.slice(0,13)));} return ls.length+' leaders, '+n+' crossings, '+o+' label overlaps'+(who.length?': '+who.join(' | '):''); })()`;
let errs = 0;
async function shot(url, view, clip, file, doCheck, lang) {
  const p = await open(url); await p.eval(`UsineSlide.go('${view}', true)` + (lang ? `; UsineSlide.setLang('${lang}')` : '')); await p.sleep(1300);
  if (doCheck) console.log(view + (lang ? ' ' + lang : ''), url.includes('ship=1') ? '(ship)' : '', await p.eval(check));
  const r = await p.send('Page.captureScreenshot', Object.assign({ format: 'png' }, clip ? { clip } : {})); fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
  errs += p.errors.length; if (p.errors.length) console.log('ERRORS', p.errors); await p.close();
}
for (const [name, view, clip, qAfter, before, alt] of subjects) {
  const fa = path.join(work, name + '-a.png'), fb = path.join(work, name + '-b.png');
  await shot(before || A + '?motion=reduce', view, clip, fa, false, 'fr'); await shot(B + (qAfter || '?motion=reduce'), view, clip, fb, false, 'fr');
  const lab = qAfter ? ['variante qa (réglage en place)', alt || 'variante qa + expédition au bout de la rampe'] : ['avant (version par défaut)', 'après (variante qa)'];
  fs.writeFileSync(path.join(work, '_c.html'), `<body style="margin:0;overflow:hidden;background:#fff;display:grid;grid-template-columns:1fr 1fr;gap:6px;font:600 22px system-ui;color:#01055e">` + [fa, fb].map((f, i) => `<div><div style="padding:8px 12px;background:${i ? '#ffe9dc' : '#eef0f6'}">${lab[i]}</div><img src="${path.basename(f)}" style="width:100%;display:block;border:1px solid #ccd"></div>`).join('') + '</body>');
  const ratio = clip ? clip.height / clip.width : 9 / 16, w = 1920, h = Math.round((w - 6) / 2 * ratio) + 46;
  const p = await open('file://' + path.join(work, '_c.html'), { w, h }); await p.sleep(500);
  const r = await p.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 }); fs.writeFileSync(path.join(root, 'avant-apres', name + '.jpg'), Buffer.from(r.data, 'base64')); await p.close();
}
// label checks on every view: French first (the language on stage), then English; default version, then variant
const ALL = ['y22', 'y25', 'y26', 'y27', 'brk', 'seg', 'small25', 'small26', 'small27', 'startup25', 'startup26', 'startup27', 'svc25', 'svc26', 'svc27', 'mfg25', 'mfg26', 'mfg27', 'mfg27b', 'mfg27c'];
for (const [tag, url] of [['defaut', A], ['qa', B], ['qa-ship', B + '?ship=1']]) for (const lang of ['fr', 'en']) {
  const p = await open(url + (url.includes('?') ? '&' : '?') + 'motion=reduce'); await p.eval(`UsineSlide.setLang('${lang}')`);
  for (const v of (tag === 'qa-ship' ? ['y22', 'y25', 'y26', 'y27'] : ALL)) { await p.eval(`UsineSlide.go('${v}', true)`); await p.sleep(1400); const res = await p.eval(check); if (!/ 0 crossings, 0 label/.test(res)) console.log(tag, lang, v, res); if (lang === 'fr' && tag !== 'defaut') await p.shot(path.join(work, tag + '-fr-' + v + '.png')); }
  errs += p.errors.length; if (p.errors.length) console.log('ERRORS', p.errors); await p.close();
}
// the variant again at 1280x720, French then English
for (const lang of ['fr', 'en']) {
  const p = await open(B + '?motion=reduce', { w: 1280, h: 720 }); await p.eval(`UsineSlide.setLang('${lang}')`);
  for (const v of ALL) { await p.eval(`UsineSlide.go('${v}', true)`); await p.sleep(1200); const res = await p.eval(check); if (!/ 0 crossings, 0 label/.test(res)) console.log('qa 1280', lang, v, res); }
  errs += p.errors.length; if (p.errors.length) console.log('ERRORS', p.errors); await p.close();
}
fs.rmSync(path.join(work, '_c.html'));
// variant only: frames in the middle of y25 -> y26 -> y27, 1280x720, and the random-navigation test
{ const p = await open(B); await p.eval("UsineSlide.go('y25', true)"); await p.sleep(500); await p.eval("UsineSlide.go('y26')"); await p.sleep(650); await p.shot(path.join(work, 'qa-mid-y25-y26.png')); await p.sleep(1800); await p.eval("UsineSlide.go('y27')"); await p.sleep(650); await p.shot(path.join(work, 'qa-mid-y26-y27.png'));
  const res = await p.eval(`(async function(){ var S=UsineSlide, vs=S.views, bad=[], rnd=function(a){return a[Math.floor(Math.random()*a.length)]}; var acts=[function(){S.go(rnd(vs))},function(){S.next()},function(){S.prev()},function(){S.goYear(rnd([22,25,26,27]))},function(){S.goVision(rnd(['small','startup','svc','mfg']))},function(){S.setLang(rnd(['en','fr']))}]; for(var i=0;i<400;i++){rnd(acts)(); await new Promise(function(r){setTimeout(r,rnd([0,15,40,120,300]))});} for(var j=0;j<vs.length;j++){ S.go(rnd(vs)); await new Promise(function(r){setTimeout(r,90)}); S.go(vs[j]); await new Promise(function(r){setTimeout(r,2100)}); var t=UsineScene.states(vs[j]).parts; S.engine.parts.forEach(function(p){ var want=t[p.id]?(t[p.id].o==null?1:t[p.id].o):0; if(Math.abs(p.cur.o-want)>0.01) bad.push(vs[j]+':'+p.id); if(want&&t[p.id].p){ var d=Math.hypot(p.cur.p[0]-t[p.id].p[0],p.cur.p[1]-t[p.id].p[1],p.cur.p[2]-t[p.id].p[2]); if(d>0.01) bad.push(vs[j]+':'+p.id+' d');} }); } return 'random test (variant): 400 actions, '+bad.length+' inconsistencies, '+S.stats().fps+' fps, '+S.stats().renderer; })()`); console.log(res);
  errs += p.errors.length; if (p.errors.length) console.log('ERRORS', p.errors); await p.close();
  const s = await open(B + '?motion=reduce', { w: 1280, h: 720 }); for (const v of ['y26', 'y27', 'y25']) { await s.eval(`UsineSlide.go('${v}', true)`); await s.sleep(1400); await s.shot(path.join(work, 'qa-s720-' + v + '.png')); } await s.close(); }
chrome.kill(); fs.rmSync(tmp, { recursive: true, force: true });
console.log(errs ? 'console errors: ' + errs : 'no console errors');
