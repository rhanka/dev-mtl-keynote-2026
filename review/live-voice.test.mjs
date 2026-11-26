// node review/live-voice.test.mjs   -> the live voice route and its cache, with a stand-in synthesiser (no network, no cost).
// LIVE=1 adds one real request in the cloned voice (needs the key on the server side, e.g. MISTRAL_ENV_FILE=<env file>).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { liveVoice, synthLive, availability, spoken } from './live-voice.mjs';

const FAKE = 'sk-test-0123456789abcdefghijklmnopqrstuv'; if (!process.env.LIVE) process.env.MISTRAL_API_KEY = FAKE;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'live-voice-test-')), logs = [];
function tone(sec = 1.2, sr = 24000) { // a WAV as the synthesiser returns one
  const n = Math.round(sec * sr), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(9000 * Math.sin(2 * Math.PI * 180 * i / sr) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 3 * i / sr))), 44 + i * 2);
  return b;
}
let calls = 0, broken = false; const sent = [];
const synth = async (input) => { calls++; sent.push(input); if (broken) throw new Error('401 {"message":"Unauthorized","key":"' + FAKE + '"}'); return tone(); };
const app = new Hono(); liveVoice(app, { dir, synth, log: (...a) => logs.push(a.join(' ')) });
const post = (body) => app.request('/voice/live', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const seen = []; // every byte answered, to look for the key

try {
  const a = await post({ text: 'Bonjour ◆ Montréal, il est 9 h 30. ¶', lang: 'fr' }); const ab = Buffer.from(await a.arrayBuffer()); seen.push(ab);
  assert.equal(a.status, 200); assert.equal(a.headers.get('content-type'), 'audio/mp4'); assert.equal(a.headers.get('x-live-voice'), 'new');
  assert.ok(ab.length > 1000 && ab.subarray(4, 8).toString() === 'ftyp', 'an MP4 audio file comes back');
  assert.equal(calls, 1); assert.ok(!/[◆¶§]/.test(sent[0]), 'editor marks are not spoken: ' + sent[0]);

  const b = await post({ text: 'Bonjour ◆ Montréal, il est 9 h 30. ¶', lang: 'fr' }); const bb = Buffer.from(await b.arrayBuffer()); seen.push(bb);
  assert.equal(b.status, 200); assert.equal(b.headers.get('x-live-voice'), 'cache'); assert.equal(calls, 1, 'second call served from the cache'); assert.ok(ab.equals(bb));

  const c = await post({ text: 'Bonjour Montréal, il est 9 h 30.', lang: 'en' }); seen.push(Buffer.from(await c.arrayBuffer())); assert.equal(calls, 2, 'another language is another entry');
  const [p, q] = await Promise.all([post({ text: 'Deux demandes en même temps.', lang: 'fr' }), post({ text: 'Deux demandes en même temps.', lang: 'fr' })]);
  assert.equal(p.status, 200); assert.equal(q.status, 200); assert.equal(calls, 3, 'the same sentence asked twice at once is synthesised once');

  for (const [body, code] of [[{ text: '  ◆ ¶ ', lang: 'fr' }, 'empty'], [{ text: 'mot '.repeat(400), lang: 'fr' }, 'too_long'], [{ lang: 'fr' }, 'bad_request']]) {
    const r = await post(body), t = await r.text(); seen.push(Buffer.from(t)); assert.equal(r.status, 400); assert.equal(JSON.parse(t).code, code);
  }
  assert.equal(calls, 3);

  broken = true; const e = await post({ text: 'Une phrase qui échoue.', lang: 'fr' }), et = await e.text(); seen.push(Buffer.from(et));
  assert.equal(e.status, 502); assert.equal(JSON.parse(et).code, 'synthesis_failed'); broken = false;
  assert.equal(fs.readdirSync(dir).filter((f) => !/^[0-9a-f]{32}\.m4a$/.test(f)).length, 0, 'no temporary file left: ' + fs.readdirSync(dir));

  const s = await (await app.request('/voice/live/status')).json(); assert.equal(s.cached, 3); seen.push(Buffer.from(JSON.stringify(s)));
  if (!process.env.LIVE) for (const x of [...seen.map((y) => y.toString('latin1')), ...logs]) assert.ok(!x.includes(FAKE) && !x.includes(FAKE.slice(8)), 'the key never appears in a response or a log');
  assert.ok(logs.some((l) => /cache$/.test(l)) && logs.some((l) => /synthesised in/.test(l)));
  assert.equal(spoken('Il y a 3 ◆ slides.', 'fr'), 'Il y a trois slides.');
  console.log('live voice: route, cache, errors and redaction ok (' + calls + ' stand-in syntheses, ' + s.cached + ' cached files)');

  if (process.env.LIVE) { // one real sentence, twice
    const av = availability(); if (!av.available) { console.log('LIVE skipped: ' + av.reason); }
    else { const t0 = Date.now(), r1 = await synthLive('Ceci est un essai de la voix en direct.', 'fr', { dir }), t1 = Date.now(), r2 = await synthLive('Ceci est un essai de la voix en direct.', 'fr', { dir });
      assert.equal(r1.cached, false); assert.equal(r2.cached, true); console.log('LIVE: synthesised in ' + ((t1 - t0) / 1000).toFixed(1) + ' s, ' + fs.statSync(r1.file).size + ' bytes, then cache in ' + (Date.now() - t1) + ' ms'); if (process.env.LIVE_KEEP) fs.copyFileSync(r1.file, process.env.LIVE_KEEP); }
  }
} finally { fs.rmSync(dir, { recursive: true, force: true }); }

// With PLAYWRIGHT_CORE=<path>: the client (presenter/src/live-voice.js) in headless Chrome against the same routes
// (answered in-process: no server is started). Segments in order, cue timing, stop, unavailable API, text fallback.
if (process.env.PLAYWRIGHT_CORE) {
  const { createRequire } = await import('node:module'); const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE);
  const exe = process.env.CHROMIUM || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find((f) => fs.existsSync(f)) || fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0];
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'live-voice-test-')); let down = false, n = 0;
  const app2 = new Hono(); liveVoice(app2, { dir: dir2, synth: async () => { n++; return tone(1.5); }, log: () => {} });
  const browser = await chromium.launch({ executablePath: exe, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  try {
    const page = await browser.newPage(), O = 'http://live-voice.test/';
    await page.route(O + '**', async (route) => {
      const rq = route.request(), u = new URL(rq.url());
      if (u.pathname === '/') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><html lang="fr"><meta charset="utf-8"><script>' + fs.readFileSync(new URL('../presenter/src/live-voice.js', import.meta.url), 'utf8') + '</script>' });
      if (down) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Mistral key missing', code: 'voice_unavailable' }) });
      const r = await app2.request(u.pathname.replace('/__review/api', ''), { method: rq.method(), headers: { 'content-type': 'application/json' }, body: rq.postData() || undefined });
      return route.fulfill({ status: r.status, contentType: r.headers.get('content-type'), body: Buffer.from(await r.arrayBuffer()) });
    });
    await page.goto(O);
    const go = (segs, opt = {}, stopAt = 0) => page.evaluate(async ([segs, opt, stopAt]) => {
      const ev = [], t0 = performance.now(), at = () => Math.round(performance.now() - t0);
      if (stopAt) setTimeout(() => window.LiveVoice.stop(), stopAt);
      try { const res = await window.LiveVoice.speak(segs, { ...opt, onSegment: (i) => ev.push(['seg', i, at()]), onCue: (c, i) => ev.push(['cue', c.id ?? c.index, at(), i]), onState: (s, i) => ev.push(['state', s, at(), i]) }); return { res, ev }; }
      catch (e) { return { error: e.message, code: e.code, ev }; }
    }, [segs, opt, stopAt]);
    const segs = [{ text: 'Première phrase du chapitre.' }, { text: 'Un deux trois quatre ◆ cinq six sept huit.', cues: [{ id: 'A' }] }, { text: 'Dernière phrase. ◆', cues: [{ id: 'B' }] }];
    const r1 = await go(segs, { lang: 'fr' }); assert.ok(!r1.error, r1.error); assert.deepEqual(r1.res, { played: 3, stopped: false, silent: false });
    const seg = r1.ev.filter((e) => e[0] === 'seg'), cue = r1.ev.filter((e) => e[0] === 'cue');
    assert.deepEqual(seg.map((e) => e[1]), [0, 1, 2]); assert.deepEqual(cue.map((e) => e[1]), ['A', 'B']);
    const mid = cue[0][2] - seg[1][2], end = cue[1][2] - seg[2][2];
    assert.ok(mid > 450 && mid < 1100, 'the mid-sentence cue fires near the middle of 1.5 s: ' + mid + ' ms'); assert.ok(end > 1200, 'the closing cue fires at the end: ' + end + ' ms');
    assert.ok(seg[2][2] - seg[1][2] < 1900, 'no blank between segments (next one pre-synthesised): ' + (seg[2][2] - seg[1][2]) + ' ms');
    assert.equal(r1.ev[0][1], 'synth'); assert.equal(r1.ev[r1.ev.length - 1][1], 'idle'); assert.equal(n, 3);
    const r2 = await go(segs, { lang: 'fr' }, 700); assert.equal(r2.res.stopped, true); assert.ok(r2.res.played < 3); assert.equal(n, 3, 'replay comes from the cache');
    down = true; const cold = [{ text: 'Phrase jamais lue ◆ avant la panne.', cues: [{ id: 'C' }] }];
    const r3 = await go(cold, { lang: 'fr' }); assert.ok(/Voix live indisponible/.test(r3.error) && r3.code === 'voice_unavailable', 'clear error: ' + r3.error);
    const r4 = await go(cold, { lang: 'fr', fallback: 'text' }); assert.deepEqual(r4.res, { played: 1, stopped: false, silent: true }); assert.deepEqual(r4.ev.filter((e) => e[0] === 'cue').map((e) => e[1]), ['C']);
    console.log('live voice client: order, cue at ' + mid + ' ms of 1500, stop, unavailable API and text fallback ok');
  } finally { await browser.close(); fs.rmSync(dir2, { recursive: true, force: true }); }
}
