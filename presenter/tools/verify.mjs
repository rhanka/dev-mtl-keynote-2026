// End-to-end check of the presenter on the preview copy of the deck (presenter/preview/, see preview.mjs).
//   node presenter/tools/verify.mjs run   file|http [frame|overlay]   full automatic run of every chapter, one screenshot per chapter
//   node presenter/tools/verify.mjs tests file|http                   takeover, skip, reorder, languages, keys, avatar on/off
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
const open = async (hash) => { await tab.goto('about:blank'); await tab.goto(base + hash); await tab.until('window.Presenter && Presenter.state().id', 30000); await tab.sleep(1200); };
const finish = async () => { out.console = tab.logs.slice(0, 40); ok(tab.logs.length === 0, 'no console error or warning', tab.logs.slice(0, 5)); out.renderer = await tab.eval(`(()=>{const c=document.createElement('canvas'),g=c.getContext('webgl2');if(!g)return 'none';const e=g.getExtension('WEBGL_debug_renderer_info');return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):'?'})()`); fs.writeFileSync(path.join(shots, tag + '.json'), JSON.stringify(out, null, 1)); await tab.close(); if (srv) srv.close(); console.log(bad ? bad + ' FAILED' : 'all ok', '→', path.join(shots, tag + '.json')); process.exit(bad ? 1 : 0); };

if (mode === 'run') {
  const speed = 1.6; await open('#speed=' + speed + '&layout=' + layout + '&subs=en&voice=fr&avatar=1&sound=1');
  const order = await tab.eval('Presenter.order()'), visited = [], t0 = Date.now(); let last = null, shotAt = 0, shotKey = null, subs = {}, notes = new Set(), holds = 0;
  ok(order.length >= 40, 'order read from the deck', order.length);
  await tab.eval('Presenter.play()');
  for (;;) {
    const s = await st(); if (s.id !== last) { last = s.id; visited.push({ id: s.id, at: +((Date.now() - t0) / 1000).toFixed(1), mode: s.mode, dur: +s.dur.toFixed(1), audio: s.audio }); shotAt = Date.now() + Math.min(s.dur * 0.55 / speed, 6) * 1000; shotKey = s.id; console.log(visited.length + '/' + order.length, s.id, s.mode, s.dur.toFixed(1) + ' s'); }
    if (s.subtitle) (subs[s.id] = subs[s.id] || new Set()).add(s.subtitle); if (s.note) notes.add(s.note); if (s.held) holds++;
    if (shotKey && Date.now() >= shotAt && s.id === shotKey) { const f = path.join(shots, tag + '-' + String(visited.length).padStart(2, '0') + '-' + s.id.replace('/', '-'));
      if (layout === 'overlay') { await tab.eval('document.body.classList.add("pz-bare")'); await tab.sleep(60); await tab.shot(f + '.clean.png'); await tab.eval('document.body.classList.remove("pz-bare")'); await tab.sleep(60); } // slide alone, for zones.mjs
      await tab.shot(f + '.png'); shotKey = null; }
    if (s.mode !== 'playing') { out.end = s; break; } if (Date.now() - t0 > 16 * 60000) { out.end = s; ok(false, 'run finished within 16 min'); break; }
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
const small = '#deck=' + encodeURIComponent('usine:y26,y22,-y25;journee:agenda') + '&speed=1.6&sound=0';
await open(small);
let order = await tab.eval('Presenter.order()'); ok(JSON.stringify(order) === '["usine/y26","usine/y22","journee/agenda"]', 'reordered deck link: the narration order follows', order);
await tab.eval('Presenter.play()'); const seen = []; for (let i = 0; i < 400; i++) { const s = await st(); if (seen[seen.length - 1] !== s.id) seen.push(s.id); if (s.mode !== 'playing') break; await tab.sleep(150); }
ok(JSON.stringify(seen) === JSON.stringify(order), 'reordered run plays usine/y26 → usine/y22 → journee/agenda and stops', seen);

await open(small.replace('speed=1.6', 'speed=1')); await tab.eval('Presenter.play()'); await tab.sleep(2500);
let s = await st(); ok(s.mode === 'playing' && s.id === 'usine/y26' && s.t > 1, 'plays', { id: s.id, t: +s.t.toFixed(1) });
await tab.eval('document.getElementById("next").click()'); await tab.sleep(1500); s = await st(); ok(s.mode === 'playing' && s.id === 'usine/y22' && s.t < 2.5, 'manual next = skip: narration jumps to the next chapter and keeps playing', { id: s.id, mode: s.mode, t: +s.t.toFixed(1) });
await tab.eval('document.getElementById("prev").click()'); await tab.sleep(1500); s = await st(); ok(s.mode === 'hold' && s.id === 'usine/y26' && !s.subtitle, 'manual prev = takeover: narration waits, subtitles cleared', { id: s.id, mode: s.mode, msg: s.msg });
await tab.shot(path.join(shots, tag + '-takeover.png'));
await tab.sleep(1500); const s2 = await st(); ok(s2.t === s.t, 'clock stopped while the human drives', [s.t, s2.t]);
await tab.eval('Presenter.play()'); await tab.sleep(1800); s = await st(); ok(s.mode === 'playing' && s.id === 'usine/y26' && s.t > 1 && s.t < 3, 'resume: restarts the narration of the chapter on screen', { id: s.id, t: +s.t.toFixed(1) });
await tab.eval('Presenter.pause()'); const p1 = await st(); await tab.sleep(1000); const p2 = await st(); ok(p1.mode === 'paused' && p1.t === p2.t && !!p2.subtitle, 'pause holds the clock and keeps the subtitle', { t: p2.t, sub: p2.subtitle });
await tab.eval('Presenter.sentence(1)'); const p3 = await st(); ok(p3.t > p2.t, 'next sentence', [p2.t, p3.t]); await tab.eval('Presenter.sentence(-1);Presenter.sentence(-1)'); const p4 = await st(); ok(p4.t < p3.t, 'previous sentence', [p3.t, p4.t]);
const tot1 = await tab.eval('Presenter.totals().all'); await tab.eval('Presenter.set("speed",1.25)'); const tot2 = await tab.eval('Presenter.totals().all'); ok(Math.abs(tot1 / tot2 - 1.25) < 0.01, 'speed changes the remaining time', [tot1, tot2]); await tab.eval('Presenter.set("speed",1)');

// languages: French pace + English words, then English pace + French words; same sentence index
await tab.eval('Presenter.set("voice","fr");Presenter.set("subs","en");Presenter.sentence(1);Presenter.play()'); await tab.sleep(700); const a = await st();
await tab.eval('Presenter.set("subs","fr")'); await tab.sleep(300); const b = await st();
await tab.eval('Presenter.set("voice","en")'); await tab.sleep(300); const c = await st(); await tab.eval('Presenter.set("subs","off")'); await tab.sleep(300); const d = await st();
ok(/[a-z]/i.test(a.subtitle) && a.subtitle !== b.subtitle && b.subtitle === c.subtitle && d.subtitle === '', 'subtitle language is independent of the narration language; off hides them', { frVoiceEnSubs: a.subtitle, frVoiceFrSubs: b.subtitle, enVoiceFrSubs: c.subtitle, off: d.subtitle });
await tab.eval('Presenter.set("voice","fr");Presenter.set("subs","en");Presenter.pause()');
const ui1 = await tab.eval('document.getElementById("pz-voice").textContent'); await tab.eval('document.getElementById("lang").click()'); await tab.sleep(400); const ui2 = await tab.eval('document.getElementById("pz-voice").textContent'); await tab.eval('document.getElementById("lang").click()'); await tab.sleep(300);
ok(ui1 !== ui2, 'toolbar language follows the deck language button', [ui1, ui2]);

// live reorder from the organiser
await open('#sound=0'); await tab.eval('window.__kd=localStorage.getItem("kd-deck-v1");1'); const n1 = (await tab.eval('Presenter.order()')).length, all1 = await tab.eval('Presenter.totals().all');
await tab.eval('document.getElementById("org").click()'); await tab.sleep(400);
const removed = await tab.eval('(()=>{const c=document.querySelectorAll("#list .it input")[2];c.click();return Deck.items()[2].s+"/"+Deck.items()[2].v})()'); await tab.sleep(400);
order = await tab.eval('Presenter.order()'); const all2 = await tab.eval('Presenter.totals().all'); ok(order.length === n1 - 1 && !order.includes(removed) && all2 < all1, 'unticking a chapter in the organiser removes it from the narration and from the remaining time', { removed, before: n1, after: order.length, sec: [Math.round(all1), Math.round(all2)] });
await tab.eval('(()=>{const b=document.querySelectorAll("#list .run .h button")[1];b.click()})()'); await tab.sleep(500); order = await tab.eval('Presenter.order()'); ok(order[0].startsWith('usine/'), 'moving the first slide down: the narration now starts with the second slide', order.slice(0, 2));
await tab.shot(path.join(shots, tag + '-organiser.png'));
await tab.eval('window.__kd==null?localStorage.removeItem("kd-deck-v1"):localStorage.setItem("kd-deck-v1",window.__kd);1'); // put back whatever order was saved before the test

// keys and avatar
await open('#sound=0'); await tab.sleep(600); await tab.key('p', 'KeyP', 80, 1); await tab.sleep(700); s = await st();
const inFrame = await tab.eval('document.activeElement && document.activeElement.tagName'); out.focus = inFrame;
if (proto === 'http') ok(s.mode === 'playing', 'Alt+P starts the autopilot while the focus is inside a slide (same origin)', { mode: s.mode, focus: inFrame });
else { out.altKeyOnFile = s.mode; console.log('info Alt+P on file:// with focus in', inFrame, '→', s.mode, '(cross-origin frames cannot be hooked: toolbar buttons are the fallback)'); await tab.eval('document.body.focus();window.focus()'); }
await tab.eval('Presenter.pause()');
await tab.eval('Presenter.avatar(true)'); await tab.sleep(1500); const f1 = (await st()).avatarStats; await tab.eval('Presenter.avatar(false)'); await tab.sleep(300); const f2 = (await st()).avatarStats; await tab.sleep(1500); const f3 = (await st()).avatarStats;
const hid = await tab.eval('document.getElementById("pz-avatar").hidden'); ok(f1.running && !f3.running && f3.frames === f2.frames && hid, 'avatar off: canvas hidden, no frame drawn', { on: f1.frames, off: [f2.frames, f3.frames] });
const stage1 = await tab.eval('JSON.stringify(document.getElementById("stage").getBoundingClientRect())'); await tab.eval('Presenter.set("subs","off")'); await tab.sleep(200); const stage2 = await tab.eval('JSON.stringify(document.getElementById("stage").getBoundingClientRect())');
const iw = await tab.eval('innerWidth'); ok(Math.abs(JSON.parse(stage2).width - iw) < 1 && JSON.parse(stage1).width < iw - 1, 'no subtitles and no avatar: the stage takes the full window again', [JSON.parse(stage1).width, JSON.parse(stage2).width]);
await tab.eval('Presenter.set("subs","en");Presenter.avatar(true);Presenter.set("layout","frame")'); await tab.sleep(400);
const geo = await tab.eval(`(()=>{const r=(id)=>document.getElementById(id).getBoundingClientRect(),s=r('stage'),a=r('pz-avatar'),u=r('pz-subs');const hit=(x,y)=>!(x.right<=y.left||y.right<=x.left||x.bottom<=y.top||y.bottom<=x.top);return {stage:[s.width,s.height],avatarOverStage:hit(a,s),subsOverStage:hit(u,s),subsOverAvatar:hit(u,a)}})()`);
ok(!geo.avatarOverStage && !geo.subsOverStage && !geo.subsOverAvatar, 'frame layout: avatar and subtitle band never intersect the stage', geo);
await tab.eval('try{localStorage.removeItem("kd-presenter-v1")}catch(e){}');
await finish();
