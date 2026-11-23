// Places a checked narration set next to v1: m4a files (same encoding as v1) and measures.json (counts per chapter).
// node presenter/voice/publish-set.mjs <private set dir, e.g. presenter/private/voice/fr-v2> <version, e.g. v2> [fr|en] [narration-takes.json]
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { measure, dist } from './measure.mjs';
const here = path.dirname(new URL(import.meta.url).pathname), P = path.join(here, '..'), [src, ver, lang = 'fr', takesFile] = process.argv.slice(2);
const report = JSON.parse(fs.readFileSync(path.join(src, 'report.json'), 'utf8')), takes = JSON.parse(fs.readFileSync(takesFile ? path.resolve(takesFile) : path.join(P, 'dist/narration-takes.json'), 'utf8')).takes;
const out = path.join(here, ver, lang); fs.mkdirSync(out, { recursive: true });
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; }, rows = [];
for (const t of takes) {
  const r = report.chapters[t.id], c = r.cands.find((x) => x.k === r.pick), wav = path.join(src, t.file[lang] + '.syn.t0.wav'), m = measure(wav);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-ac', '1', '-ar', '44100', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', '-map_metadata', '-1', path.join(out, t.file[lang] + '.synthetic.m4a')]);
  rows.push({ id: t.id, file: t.file[lang] + '.synthetic.m4a', sec: m.sec, wpm: Math.round(t.words[lang] / m.sec * 60), filled: c.filled, longpause: c.longpause, stretched: c.stretched, repeat: c.repeat, hesitations: c.hes, sustained: c.steady, wordMismatch: c.wer, candidates: r.cands.length, pick: c.k, timbreRedo: !!r.timbreRedo,
    f0Median: m.f0Median, pitchRangeSt: m.pitchRangeSt, pitchSdSt: m.pitchSdSt, energySdDb: m.energySdDb, lra: m.lra, lufs: m.lufs, peakDb: m.peakDb, mfcc: m.mfcc });
}
const med = rows[0].mfcc.map((_, i) => median(rows.map((r) => r.mfcc[i]))), f0 = median(rows.map((r) => r.f0Median));
for (const r of rows) { r.timbreDist = +dist(r.mfcc, med).toFixed(2); r.pitchVsMedianSt = +(12 * Math.log2(r.f0Median / f0)).toFixed(2); delete r.mfcc; }
const ds = rows.map((r) => r.timbreDist), m = median(ds), mad = median(ds.map((v) => Math.abs(v - m))), sum = (k) => rows.reduce((s, r) => s + r[k], 0), avg = (k) => +(sum(k) / rows.length).toFixed(2);
const total = { chapters: rows.length, sec: +sum('sec').toFixed(1), wpm: Math.round(takes.reduce((s, t) => s + t.words[lang], 0) / sum('sec') * 60), filled: sum('filled'), longpause: sum('longpause'), stretched: sum('stretched'), repeat: sum('repeat'), hesitations: sum('hesitations'), sustained: sum('sustained'), wordMismatch: avg('wordMismatch'), candidates: sum('candidates'),
  pitchRangeSt: avg('pitchRangeSt'), pitchSdSt: avg('pitchSdSt'), energySdDb: avg('energySdDb'), lra: avg('lra'), lufs: avg('lufs'), timbre: { median: m, mad, limit: +(m + 3.5 * mad).toFixed(2), max: Math.max(...ds), outliers: rows.filter((r) => r.timbreDist > m + 3.5 * mad).map((r) => r.id) } };
fs.writeFileSync(path.join(here, ver, lang === 'fr' ? 'measures.json' : 'measures.' + lang + '.json'), JSON.stringify({ version: ver, lang, settings: report.settings, total, chapters: rows }, null, 1));
console.log(JSON.stringify(total)); console.log('worst:', [...rows].sort((a, b) => b.hesitations + b.sustained - a.hesitations - a.sustained).slice(0, 5).map((r) => r.id + ' ' + r.hesitations + '+' + r.sustained).join(' | '));
console.log('timbre top:', [...rows].sort((a, b) => b.timbreDist - a.timbreDist).slice(0, 5).map((r) => r.id + ' ' + r.timbreDist).join(' | '), '| agenda', (rows.find((r) => r.id === 'journee/agenda') || {}).timbreDist);
