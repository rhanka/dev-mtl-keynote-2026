// End-to-end check of the presenter on the preview copy of the deck (presenter/preview/, see preview.mjs).
//   node presenter/tools/verify.mjs run   file|http [frame|overlay] [speed]   full automatic run of every chapter, one screenshot per chapter
//   node presenter/tools/verify.mjs tests file|http                   automatic start, navigation while playing or paused, reorder, languages, keys, pause on a click, geometry
// Drives an own window of a running Chrome (CDP env var, default http://[::1]:9333). Results: shots/<tag>-*.png and shots/<tag>.json
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { openTab } from './cdp.mjs';
const P = path.join(path.dirname(new URL(import.meta.url).pathname), '..'), root = path.join(P, 'preview'), shots = path.join(P, 'shots');
const [mode = 'tests', proto = 'file', layout = 'frame'] = process.argv.slice(2), tag = mode + '-' + proto + (mode === 'run' ? '-' + layout : '');
const TY = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.m4a': 'audio/mp4', '.json': 'application/json', '.vtt': 'text/vtt', '.mp4': 'video/mp4', '.webm': 'video/webm' };
let base = 'file://' + root + '/index.html', srv = null;
if (proto === 'http') {
  srv = http.createServer((q, r) => { if (q.url === '/favicon.ico') { r.writeHead(204); return r.end(); } const p = path.join(root, q.url === '/' ? 'index.html' : path.normalize(decodeURIComponent(q.url.split('?')[0]))); if (!p.startsWith(root) || !fs.existsSync(p)) { r.writeHead(404); return r.end(); }
    const st = fs.statSync(p), range = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), h = { 'content-type': TY[path.extname(p)] || 'application/octet-stream', 'accept-ranges': 'bytes' };
    if (range) { const a = +range[1], b = range[2] ? +range[2] : st.size - 1; r.writeHead(206, { ...h, 'content-range': 'bytes ' + a + '-' + b + '/' + st.size, 'content-length': b - a + 1 }); fs.createReadStream(p, { start: a, end: b }).pipe(r); }
    else { r.writeHead(200, { ...h, 'content-length': st.size }); fs.createReadStream(p).pipe(r); } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.on('listening', r)); base = 'http://127.0.0.1:' + srv.address().port + '/';
}
const tab = await openTab(undefined, { width: 1920, height: 1080 }), out = { tag, base: proto, checks: [], started: new Date().toISOString() }; let bad = 0;
const ok = (c, m, extra) => { console.log(c ? 'ok  ' : 'FAIL', m, extra === undefined ? '' : JSON.stringify(extra)); out.checks.push({ ok: !!c, m, extra }); if (!c) bad++; };
const st = () => tab.eval('(()=>{const s=Presenter.state();delete s.track;return s})()');
// Every page is opened with #auto=0 unless the check is about the automatic start itself. The settings a former run or
// tool may have left in the browser storage of this origin are removed first (all file:// pages share one storage).
const open = async (hash, auto) => { await tab.goto('about:blank'); await tab.goto(base + hash + (auto ? '' : (hash ? '&' : '#') + 'auto=0')); await tab.until('window.Presenter && Presenter.state().id', 30000); await tab.sleep(1200); };
await open(''); await tab.eval('try{localStorage.removeItem("kd-presenter-v1")}catch(e){}');
const finish = async () => { out.console = tab.logs.slice(0, 40); ok(tab.logs.length === 0, 'no console error or warning', tab.logs.slice(0, 5)); out.renderer = await tab.eval(`(()=>{const c=document.createElement('canvas'),g=c.getContext('webgl2');if(!g)return 'none';const e=g.getExtension('WEBGL_debug_renderer_info');return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):'?'})()`); fs.writeFileSync(path.join(shots, tag + '.json'), JSON.stringify(out, null, 1)); await tab.close(); if (srv) srv.close(); console.log(bad ? bad + ' FAILED' : 'all ok', '→', path.join(shots, tag + '.json')); process.exit(bad ? 1 : 0); };

if (mode === 'run') {
  const speed = +process.argv[5] || 1.6; await open('#speed=' + speed + '&layout=' + layout + '&subs=en&voice=fr&avatar=1&sound=1');
  const order = await tab.eval('Presenter.order()'), visited = [], t0 = Date.now(); let last = null, shotAt = 0, shotKey = null, subs = {}, notes = new Set(), holds = 0;
  ok(order.length >= 40, 'order read from the deck', order.length);
  await tab.eval('Presenter.play()');
  for (;;) {
    const s = await st(); if (s.id !== last) { last = s.id; visited.push({ id: s.id, at: +((Date.now() - t0) / 1000).toFixed(1), mode: s.mode, dur: +s.dur.toFixed(1), audio: s.audio }); shotAt = Date.now() + Math.min(s.dur * 0.55 / speed, 6) * 1000; shotKey = s.id; console.log(visited.length + '/' + order.length, s.id, s.mode, s.dur.toFixed(1) + ' s'); }
    if (s.subtitle) (subs[s.id] = subs[s.id] || new Set()).add(s.subtitle); if (s.note) notes.add(s.note); if (s.held) holds++;
    if (shotKey && Date.now() >= shotAt && s.id === shotKey) { const f = path.join(shots, tag + '-' + String(visited.length).padStart(2, '0') + '-' + s.id.replace('/', '-'));
      if (layout === 'overlay') { await tab.eval('document.body.classList.add("pz-bare")'); await tab.sleep(60); await tab.shot(f + '.clean.png'); await tab.eval('document.body.classList.remove("pz-bare")'); await tab.sleep(60); } // slide alone, for zones.mjs
      await tab.shot(f + '.png'); shotKey = null; }
    if (s.mode !== 'playing') { out.end = s; break; } if (Date.now() - t0 > 45 * 60000) { out.end = s; ok(false, 'run finished within 45 min'); break; }
    await tab.sleep(150);
  }
  out.visited = visited; out.seconds = (Date.now() - t0) / 1000; out.subtitles = Object.fromEntries(Object.entries(subs).map(([k, v]) => [k, [...v]])); out.notes = [...notes];
  ok(JSON.stringify(visited.map((v) => v.id)) === JSON.stringify(order), 'every chapter visited once, in the deck order', visited.length + '/' + order.length);
  ok(out.end.mode === 'stopped' && /Fin du fil|End of the run/.test(out.end.msg), 'stops by itself at the end', out.end.mode + ' · ' + out.end.msg);
  const withText = order.filter((k) => subs[k]).length; ok(withText === order.length, 'a subtitle was shown in every chapter', withText + '/' + order.length);
  ok(holds > 0, 'self-playing slide frozen at least once while its narration finished', holds); ok(out.notes.length > 0, 'synthetic notice visible', out.notes);
  await finish();
}

// ---------- tests ----------
const small = '#deck=' + encodeURIComponent('usine:y26,y22,-y25;journee:agenda') + '&speed=1.6&sound=0', tiny = '#deck=' + encodeURIComponent('usine:mfg27c,mfg27b,-y25;journee:concepts') + '&speed=1.6&sound=0';
const rect = (id) => tab.eval(`(()=>{const e=document.getElementById('${id}');if(!e||e.hidden)return null;const r=e.getBoundingClientRect(),o=getComputedStyle(e).opacity;return {x:r.left,y:r.top,w:r.width,h:r.height,o:+o}})()`);
const slideBox = () => tab.eval(`(()=>{const e=document.getElementById('view')||document.getElementById('stage'),r=e.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}})()`);
const hit = (a, b) => !!a && !!b && !(a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5);

// default behaviour: the presentation runs by itself; not with reduced motion, not on a phone
await open('#sound=0', true); await tab.sleep(2500); let s = await st(); ok(s.mode === 'playing' && s.t > 0.5 && !!s.subtitle, 'default: the run starts by itself from the first chapter, with subtitles', { mode: s.mode, id: s.id, t: +s.t.toFixed(1), sub: s.subtitle });
await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await open('#sound=0', true); await tab.sleep(2500); s = await st(); ok(s.mode !== 'playing' && s.t === 0 && !s.subtitle, 'reduced motion: no automatic start', { mode: s.mode, t: s.t });
await tab.eval('Presenter.play()'); await tab.sleep(800); s = await st(); ok(s.mode === 'playing', 'reduced motion: play still starts it on request', s.mode); await tab.send('Emulation.setEmulatedMedia', { features: [] });
await tab.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await open('#sound=0', true); await tab.sleep(2500); s = await st(); ok(s.mode !== 'playing' && s.t === 0, 'phone width: no automatic start', { mode: s.mode, t: s.t });
await tab.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });

await open(tiny);
let order = await tab.eval('Presenter.order()'); ok(JSON.stringify(order) === '["usine/mfg27c","usine/mfg27b","journee/concepts"]', 'reordered deck link: the narration order follows', order);
const ck = await tab.eval('Presenter.clicks().chapters.map(function(c){return c.id})'); ok(JSON.stringify(ck) === JSON.stringify(order), 'the click track is regenerated for that order', ck);
await tab.eval('Presenter.play()'); const seen = []; for (let i = 0; i < 400; i++) { const x = await st(); if (seen[seen.length - 1] !== x.id) seen.push(x.id); if (x.mode !== 'playing') break; await tab.sleep(150); }
ok(JSON.stringify(seen) === JSON.stringify(order), 'reordered run plays usine/mfg27c → usine/mfg27b → journee/concepts and stops', seen);

// navigation: followed while playing, stays paused while paused
await open(small.replace('speed=1.6', 'speed=1')); await tab.eval('Presenter.play()'); await tab.sleep(2500);
s = await st(); ok(s.mode === 'playing' && s.id === 'usine/y26' && s.t > 1, 'plays', { id: s.id, t: +s.t.toFixed(1) });
await tab.eval('document.getElementById("next").click()'); await tab.sleep(1500); s = await st(); ok(s.mode === 'playing' && s.id === 'usine/y22' && s.t < 2.5, 'next while playing: the narration goes on from the next chapter', { id: s.id, mode: s.mode, t: +s.t.toFixed(1) });
await tab.eval('document.getElementById("prev").click()'); await tab.sleep(1500); s = await st(); ok(s.mode === 'playing' && s.id === 'usine/y26' && s.t < 2.5 && !!s.subtitle, 'previous while playing: the narration goes on from that chapter', { id: s.id, mode: s.mode, t: +s.t.toFixed(1) });
await tab.eval('Presenter.pause()'); const p1 = await st(); await tab.sleep(1000); const p2 = await st(); ok(p1.mode === 'paused' && p1.t === p2.t && !p2.subtitle, 'pause holds the clock and removes the subtitle', { t: p2.t, sub: p2.subtitle });
await tab.shot(path.join(shots, tag + '-paused.png'));
await tab.eval('document.getElementById("next").click()'); await tab.sleep(1500); s = await st(); const s3 = (await tab.sleep(1000), await st()); ok(s.mode === 'paused' && s.id === 'usine/y22' && s3.t === s.t && !s3.subtitle, 'next while paused: the deck moves, the run stays paused there', { id: s.id, mode: s.mode, t: s3.t });
await tab.eval('Presenter.play()'); await tab.sleep(1800); s = await st(); ok(s.mode === 'playing' && s.id === 'usine/y22' && s.t > 1 && s.t < 3, 'play: the narration starts on the chapter on screen', { id: s.id, t: +s.t.toFixed(1) });
await tab.eval('document.getElementById("prev").click()'); await tab.sleep(1500); await tab.eval('Presenter.pause()');
const q2 = await st(); await tab.eval('Presenter.sentence(1)'); const p3 = await st(); ok(p3.t > q2.t, 'next sentence', [q2.t, p3.t]); await tab.eval('Presenter.sentence(-1);Presenter.sentence(-1)'); const p4 = await st(); ok(p4.t < p3.t, 'previous sentence', [p3.t, p4.t]);
const tot1 = await tab.eval('Presenter.totals().all'); await tab.eval('Presenter.set("speed",1.25)'); const tot2 = await tab.eval('Presenter.totals().all'); ok(Math.abs(tot1 / tot2 - 1.25) < 0.01, 'speed changes the remaining time', [tot1, tot2]); await tab.eval('Presenter.set("speed",1)');
const pe = await st(); ok(pe.total > 0 && pe.elapsed >= 0 && pe.elapsed < pe.total, 'state gives elapsed and total of the running order', [Math.round(pe.elapsed), Math.round(pe.total)]);

// languages: French pace + English words, then English pace + French words; same sentence index
await tab.eval('Presenter.set("voice","fr");Presenter.set("subs","en");Presenter.sentence(1);Presenter.play()'); await tab.sleep(700); const a = await st();
await tab.eval('Presenter.set("subs","fr")'); await tab.sleep(300); const b = await st();
await tab.eval('Presenter.set("voice","en")'); await tab.sleep(300); const c = await st(); await tab.eval('Presenter.set("subs","off")'); await tab.sleep(300); const d = await st();
ok(/[a-z]/i.test(a.subtitle) && a.subtitle !== b.subtitle && b.subtitle === c.subtitle && d.subtitle === '', 'subtitle language is independent of the narration language; off hides them', { frVoiceEnSubs: a.subtitle, frVoiceFrSubs: b.subtitle, enVoiceFrSubs: c.subtitle, off: d.subtitle });
await tab.eval('Presenter.set("voice","fr");Presenter.set("subs","en");Presenter.pause()');
const ui1 = await tab.eval('document.getElementById("pz-voice").textContent'); await tab.eval('document.getElementById("lang").click()'); await tab.sleep(400); const ui2 = await tab.eval('document.getElementById("pz-voice").textContent'); await tab.eval('document.getElementById("lang").click()'); await tab.sleep(300);
ok(ui1 !== ui2, 'toolbar language follows the deck language button', [ui1, ui2]);
await tab.eval('try{localStorage.removeItem("kd-presenter-v1")}catch(e){}');

// live reorder from the organiser
await open('#sound=0'); await tab.eval('window.__kd=localStorage.getItem("kd-deck-v1");1'); const n1 = (await tab.eval('Presenter.order()')).length, all1 = await tab.eval('Presenter.totals().all');
await tab.eval('document.getElementById("org").click()'); await tab.sleep(400);
const removed = await tab.eval('(()=>{const c=document.querySelectorAll("#list .it input")[2];c.click();return Deck.items()[2].s+"/"+Deck.items()[2].v})()'); await tab.sleep(400);
order = await tab.eval('Presenter.order()'); const all2 = await tab.eval('Presenter.totals().all'); ok(order.length === n1 - 1 && !order.includes(removed) && all2 < all1, 'unticking a chapter in the organiser removes it from the narration and from the remaining time', { removed, before: n1, after: order.length, sec: [Math.round(all1), Math.round(all2)] });
const ck2 = await tab.eval('Presenter.clicks().chapters.length'); ok(ck2 === order.length, 'the click track follows the organiser', [ck2, order.length]);
await tab.eval('(()=>{const b=document.querySelectorAll("#list .run .h button")[1];b.click()})()'); await tab.sleep(500); const second = await tab.eval('window.DECK.order[1]'); order = await tab.eval('Presenter.order()'); ok(order[0].startsWith(second + '/'), 'moving the first slide down: the narration now starts with the second slide', order.slice(0, 2));
await tab.shot(path.join(shots, tag + '-organiser.png'));
await tab.eval('window.__kd==null?localStorage.removeItem("kd-deck-v1"):localStorage.setItem("kd-deck-v1",window.__kd);1'); // put back whatever order was saved before the test

// a click inside the slide pauses; "Reprendre" continues; K toggles
await open('#sound=0'); await tab.eval('Presenter.play()'); await tab.sleep(1500); const hdPlay = await rect('hd');
const sb = await slideBox(); await tab.click(sb.x + sb.w * 0.5, sb.y + sb.h * 0.6); await tab.sleep(900); s = await st(); const rs = await rect('pz-resume');
ok(s.mode === 'paused' && !!rs, 'a click inside the slide pauses the run and shows "Reprendre"', { mode: s.mode, resume: !!rs, by: await tab.eval('window.Deck.on?"deck event":"shield"') });
await tab.shot(path.join(shots, tag + '-explore.png'));
if (rs) { await tab.click(rs.x + rs.w / 2, rs.y + rs.h / 2); await tab.sleep(900); } s = await st(); ok(s.mode === 'playing' && !(await rect('pz-resume')), '"Reprendre" continues the run and disappears', s.mode);
await tab.eval('document.body.focus();window.focus()'); await tab.eval('window.dispatchEvent(new KeyboardEvent("keydown",{key:"k",code:"KeyK",bubbles:true}))'); await tab.sleep(400); s = await st(); ok(s.mode === 'paused', 'K on the deck page pauses', s.mode);
await tab.eval('window.dispatchEvent(new KeyboardEvent("keydown",{key:"k",code:"KeyK",bubbles:true}))'); await tab.sleep(400); s = await st(); ok(s.mode === 'playing', 'K again plays', s.mode);
await tab.key('p', 'KeyP', 80, 1); await tab.sleep(700); s = await st();
const inFrame = await tab.eval('document.activeElement && document.activeElement.tagName'); out.focus = inFrame;
if (proto === 'http') ok(s.mode === 'paused', 'Alt+P toggles while the focus is inside a slide (same origin)', { mode: s.mode, focus: inFrame });
else { out.altKeyOnFile = s.mode; console.log('info Alt+P on file:// with focus in', inFrame, '→', s.mode, '(a slide is another origin there: the deck forwards K, or use the buttons)'); }

// geometry: framed only while playing; at full size and bare when paused; the header does not move
await tab.eval('Presenter.set("subs","en");Presenter.avatar(true);Presenter.play()'); await tab.sleep(1600);
const g1 = { slide: await slideBox(), subs: await rect('pz-subs'), av: await rect('pz-avatar'), hd: await rect('hd') }, iw = await tab.eval('innerWidth'), legacy = await tab.eval('document.body.classList.contains("pz-legacy")');
ok(g1.slide.w < iw - 1 && !!g1.subs && !!g1.av && !hit(g1.subs, g1.slide) && !hit(g1.av, g1.slide) && !hit(g1.subs, g1.av), 'playing: the slide is framed; subtitle band and avatar never cover it', { slide: [Math.round(g1.slide.w), Math.round(g1.slide.h)], subs: g1.subs && [Math.round(g1.subs.x), Math.round(g1.subs.y), Math.round(g1.subs.w), Math.round(g1.subs.h)], avatar: g1.av && [Math.round(g1.av.x), Math.round(g1.av.y), Math.round(g1.av.w), Math.round(g1.av.h)] });
await tab.shot(path.join(shots, tag + '-playing.png'));
const f1 = (await st()).avatarStats; await tab.eval('Presenter.pause()'); await tab.sleep(900);
const g2 = { slide: await slideBox(), subs: (await st()).subtitle, av: await rect('pz-avatar'), hd: await rect('hd'), note: await rect('pz-note') };
ok(Math.abs(g2.slide.w - iw) < 1.5 && !g2.subs && !g2.av && !g2.note, 'paused: the slide is back at full size, no subtitle, no avatar, no notice', { slide: [Math.round(g2.slide.w), Math.round(g2.slide.h)], subtitle: g2.subs, avatar: !!g2.av });
if (g1.hd && g2.hd) { const same = Math.abs(g1.hd.x - g2.hd.x) < 1 && Math.abs(g1.hd.y - g2.hd.y) < 1 && Math.abs(g1.hd.w - g2.hd.w) < 1 && Math.abs(g1.hd.h - g2.hd.h) < 1;
  if (legacy) { out.headerLegacy = { playing: g1.hd, paused: g2.hd }; console.log('info older deck without #view: the header is inside the resized stage and scales with it', JSON.stringify([Math.round(g1.hd.w), Math.round(g2.hd.w)])); }
  else ok(same, 'the deck header has the same box playing and paused (the menu does not move)', { playing: [g1.hd.x, g1.hd.y, g1.hd.w, g1.hd.h].map(Math.round), paused: [g2.hd.x, g2.hd.y, g2.hd.w, g2.hd.h].map(Math.round) }); }
// the change is animated (no jump): a frame taken 120 ms after play sits between the two sizes
await tab.eval('Presenter.play()'); await tab.sleep(120); const mid = await slideBox(); await tab.sleep(900); const endB = await slideBox();
ok(mid.w < iw - 0.5 && mid.w > endB.w + 0.5, 'pause ↔ play: the size change is progressive', { fullWidth: iw, after120ms: +mid.w.toFixed(1), settled: +endB.w.toFixed(1) });
const f2 = (await st()).avatarStats; await tab.eval('Presenter.avatar(false)'); await tab.sleep(300); const f3 = (await st()).avatarStats; await tab.sleep(1200); const f4 = (await st()).avatarStats;
const hid = await tab.eval('document.getElementById("pz-avatar").hidden'); ok(f2.running && f2.frames > f1.frames - 1 && !f4.running && f4.frames === f3.frames && hid, 'avatar off: canvas hidden, no frame drawn', { on: f2.frames, off: [f3.frames, f4.frames] });
await tab.eval('Presenter.set("subs","off")'); await tab.sleep(900); const g3 = await slideBox(); ok(Math.abs(g3.w - iw) < 1.5, 'playing with no subtitles and no avatar: the slide keeps the full window', [Math.round(g3.w), iw]);
await tab.eval('try{localStorage.removeItem("kd-presenter-v1")}catch(e){}');

// an option given in the link is not stored as a preference (it used to leak into every later visit of the origin)
await open('#sound=0&layout=overlay'); await tab.eval('Presenter.set("timer",true)'); const kept = await tab.eval('localStorage.getItem("kd-presenter-v1")');
await open('#sound=0'); const lay = await tab.eval('Presenter.state().layout'); ok(lay === 'frame' && !/overlay/.test(kept || ''), 'a layout given in the link is not kept for the next visit', { stored: kept, nextVisit: lay });
await tab.eval('Presenter.set("size","l")'); await open('#sound=0'); const sz = await tab.eval('Presenter.state().size'); ok(sz === 'l', 'a setting changed with a control is kept', sz);
await tab.eval('try{localStorage.removeItem("kd-presenter-v1")}catch(e){}');
await finish();
