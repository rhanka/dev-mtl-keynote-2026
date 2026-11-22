// Reads the factory slide's own sources (read-only) and writes data/usine-layout.json:
// per view the camera, where every part stands, and the labels (FR/EN) with their anchor points.
// node cinematic/tools/extract-layout.mjs
import fs from 'node:fs'; import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname), src = path.join(here, '../../slides/usine/src');
const win = {};
for (const f of ['terms.js', 'views.js', 'scene.js']) new Function('window', fs.readFileSync(path.join(src, f), 'utf8'))(win);
const T = (k, raw) => { if (raw) return { fr: k, en: k }; const t = win.USINE_TERMS[k]; if (!t) return { fr: k, en: k }; const o = t.use ? t[t.use] : t; return { fr: o.fr, en: o.en }; };
const TAU = Math.PI * 2, r3 = (v) => Math.round(v * 1000) / 1000;
const out = { generatedFrom: 'slides/usine/src (terms.js, views.js, scene.js)', sequence: win.USINE_SEQUENCE, views: {} };
for (const id of Object.keys(win.USINE_VIEWS)) {
  const v = win.USINE_VIEWS[id], st = win.UsineScene.states(id), parts = {};
  const conv = st.parts.conveyor;
  for (const [k, s] of Object.entries(st.parts)) {
    const o = { r: r3(s.r || 0), s: s.s == null ? 1 : s.s, a: s.a || 0 };
    if (s.pf && !conv) o.p = s.pf(0).map(r3);
    else if (s.pf) { // a box riding the belt: recover the phase and speed of its loop
      const p0 = s.pf(0), p1 = s.pf(1), sc = typeof o.s === 'number' ? o.s : 1, cx = conv.p[0], cz = conv.p[2];
      const a0 = Math.atan2((p0[2] - cz) / (7.2 * sc), (p0[0] - cx) / (19.2 * sc)), a1 = Math.atan2((p1[2] - cz) / (7.2 * sc), (p1[0] - cx) / (19.2 * sc));
      let d = a1 - a0; if (d < -Math.PI) d += TAU; if (d > Math.PI) d -= TAU;
      o.loop = [r3(cx), r3(cz), sc, r3(a0 / TAU), r3(d / TAU)]; o.p = p0.map(r3);
    } else o.p = s.p.map(r3);
    parts[k] = o;
  }
  out.views[id] = { year: v.year, vision: v.vision || null, title: T(v.title), cam: st.cam, parts,
    labels: v.labels.map((l) => ({ text: T(l.k, l.raw), part: l.part, at: l.at, kw: l.kw || null, cls: l.cls || 'plain' })) };
}
fs.writeFileSync(path.join(here, '../data/usine-layout.json'), JSON.stringify(out));
console.log('views', Object.keys(out.views).length, 'bytes', JSON.stringify(out).length);
