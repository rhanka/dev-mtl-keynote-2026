// Measures the click track on the preview copy: node presenter/tools/clicks.mjs [fr|en] [speed] [preview dir] [tag]
// Plays the whole running order by itself (file://, own window of the Chrome at CDP, default http://[::1]:9333) and compares,
// for every click of Presenter.clicks(): the planned time with the time at which the slide was seen in the expected state
// (deck chapter reached, slide playing / frozen / released, sub-step made). Result: shots/clicks-<tag>.json and a table.
import fs from 'node:fs'; import path from 'node:path'; import { openTab } from './cdp.mjs';
const P = path.join(path.dirname(new URL(import.meta.url).pathname), '..'), [voice = 'fr', speedArg = '1', dir = path.join(P, 'preview'), tagArg] = process.argv.slice(2);
const speed = +speedArg || 1, tag = tagArg || 'clicks-' + voice, TOL = 0.3, shots = path.join(P, 'shots'); fs.mkdirSync(shots, { recursive: true });
const tab = await openTab(undefined, { width: 1920, height: 1080 });
await tab.goto('about:blank'); await tab.goto('file://' + path.resolve(dir) + '/index.html#auto=0&voice=' + voice + '&subs=' + (voice === 'fr' ? 'en' : 'fr') + '&speed=' + speed + '&sound=0&layout=frame');
await tab.until('window.Presenter && Presenter.state().id', 30000); await tab.sleep(1500);
const plan = await tab.eval('Presenter.clicks()'), order = await tab.eval('Presenter.order()');
// in-page recorder: every change of the deck's chapter or transition phase, with the page clock
await tab.eval(`(()=>{window.__dk=[];let last='';setInterval(()=>{const d=Deck.state(),k=d.slide+'/'+d.view+'|'+(d.transition||'');if(k!==last){last=k;__dk.push({key:d.slide+'/'+d.view,tr:d.transition||'',at:performance.now()})}},20)})()`);
await tab.eval('Presenter.play()'); const w0 = Date.now(); let last = '';
for (;;) { const s = await tab.eval('(()=>{const s=Presenter.state();return {mode:s.mode,id:s.id}})()'); if (s.id !== last) { last = s.id; console.log(((Date.now() - w0) / 1000).toFixed(0).padStart(5) + ' s', s.id); } if (s.mode !== 'playing') { console.log('ended in mode', s.mode); break; } if (Date.now() - w0 > 50 * 60000) { console.log('TIMEOUT'); break; } await tab.sleep(500); }
const log = await tab.eval('Presenter.log()'), dk = await tab.eval('window.__dk'), logs = tab.logs.slice(0, 20); await tab.close();
// ---- compare
const t0 = log.find((e) => e.type === 'play').at, sec = (at) => (at - t0) / 1000, rows = [];
const starts = log.filter((e) => e.type === 'chapter' && e.at >= t0 - 1);
plan.chapters.forEach((c, n) => {
  const st = n === 0 ? { at: t0, id: c.id } : starts.find((e) => e.id === c.id), nx = plan.chapters[n + 1], end = nx ? (starts.find((e) => e.id === nx.id) || {}).at : Infinity, slide = c.id.split('/')[0];
  const mine = log.filter((e) => st && e.at >= st.at - 60 && e.at < (end || Infinity)), sl = mine.filter((e) => e.type === 'slide' && e.slide === slide);
  // the deck shows the chapter once its key is there and no transition runs
  const arrive = dk.find((d) => d.key === c.id && !d.tr && d.at >= (n ? (starts.find((e) => e.id === plan.chapters[n - 1].id) || { at: t0 }).at : -Infinity));
  for (const k of c.clicks) {
    let obs = null, how = '';
    if (k.type === 'goto') { obs = n === 0 ? t0 : arrive && arrive.at; how = 'deck chapter'; }
    else if (k.type === 'send') { const cmd = mine.find((e) => e.type === 'send' && JSON.stringify(e.msg) === JSON.stringify(k.msg)); let seen = null;
      if (cmd) { if (k.msg.type === 'play') seen = sl.find((e) => e.at >= cmd.at && e.playing === true); else if (k.msg.type === 'anim') seen = sl.find((e) => e.at >= cmd.at - 5 && e.anim === k.msg.anim); else if (k.msg.type === 'next') seen = sl.find((e) => e.at >= cmd.at && (k.sub == null || e.sub >= k.sub)); }
      obs = seen ? seen.at : cmd && cmd.at; how = seen ? 'slide state' : cmd ? 'command sent' : ''; }
    // freeze / release: the bio slide does not report them (they are its visibility pause); the command time is taken,
    // and their effect shows in the click that follows: the slide reaches the end of its period at the planned time.
    else if (k.type === 'freeze' || k.type === 'release') { const f = mine.find((e) => e.type === k.type); obs = f && f.at; how = 'command sent'; }
    else if (k.type === 'next') { const f = mine.filter((e) => e.type === 'next').pop(); obs = f && f.at; how = 'next pressed'; }
    else if (k.type === 'slide') { const d = nx && dk.find((x) => x.key === nx.id && st && x.at >= st.at); obs = d && d.at; how = 'deck chapter'; }
    else if (k.type === 'end') { const f = log.filter((e) => e.type === 'end').pop(); obs = f && f.at; how = 'end of the run'; }
    const planned = k.t / speed, seen = obs == null ? null : sec(obs);
    rows.push({ chapter: c.id, type: k.type + (k.msg ? ':' + k.msg.type : ''), sentence: k.sentence, offset: k.offset, word: k.word, planned: +planned.toFixed(2), observed: seen == null ? null : +seen.toFixed(2), drift: seen == null ? null : +(seen - planned).toFixed(2), how });
  }
});
const endLog = log.filter((e) => e.type === 'end').pop(), endSec = endLog ? sec(endLog.at) : sec(log[log.length - 1].at);
const meas = rows.filter((r) => r.drift != null), out = rows.filter((r) => r.type !== 'end' && r.drift == null), over = meas.filter((r) => Math.abs(r.drift) > TOL);
const bySlide = {}; for (const r of meas) { const s = r.chapter.split('/')[0], o = bySlide[s] = bySlide[s] || { clicks: 0, max: 0, sum: 0, over: 0 }; o.clicks++; o.sum += r.drift; if (Math.abs(r.drift) > Math.abs(o.max)) o.max = r.drift; if (Math.abs(r.drift) > TOL) o.over++; }
console.log('\n' + tag + ' · voice ' + voice + ' · speed ' + speed + ' · ' + order.length + ' chapters · planned ' + (plan.total / speed).toFixed(1) + ' s · run ' + endSec.toFixed(1) + ' s');
console.log('slide          clicks  mean drift  worst drift  beyond ±' + TOL + ' s');
for (const s in bySlide) { const o = bySlide[s]; console.log(s.padEnd(14) + String(o.clicks).padStart(6) + (o.sum / o.clicks).toFixed(2).padStart(12) + o.max.toFixed(2).padStart(13) + String(o.over).padStart(14)); }
console.log('all            ' + String(meas.length).padStart(5) + ' measured · ' + over.length + ' beyond ±' + TOL + ' s · ' + out.length + ' not observed');
for (const r of over.concat(out)) console.log('  ' + r.chapter.padEnd(22) + r.type.padEnd(12) + ' planned ' + r.planned + '  observed ' + r.observed + '  drift ' + r.drift);
if (logs.length) console.log('console:', logs.join(' | '));
fs.writeFileSync(path.join(shots, tag + '.json'), JSON.stringify({ tag, voice, speed, chapters: order.length, plannedSec: plan.total / speed, runSec: endSec, tolerance: TOL, bySlide, beyond: over, notObserved: out, rows, console: logs }, null, 1));
process.exit(over.length || out.length ? 1 : 0);
