// Reads the factory slide's own sources (read-only) and writes data/usine-layout.json:
// per view the camera, where every part stands, the labels (FR/EN) with their anchor points, and the stops of the
// guided camera (one per label, in the slide's order) with the text of the slide's detail panel.
// The deck publishes one variant of the slide (deck/deck-data.js: slides/usine-<variant>.html): the same variant
// file is loaded here, so positions, replaced drawings and moved labels are the published ones.
// Nothing is retyped: titles come from terms.js, descriptions, quotes and statuses from content.js, the wire
// drawing of the knowledge graph from the variant's own drawing function, recorded stroke by stroke.
// node cinematic/tools/extract-layout.mjs        (VARIANT=none|<name> overrides the deck's choice)
import fs from 'node:fs'; import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '../..'), src = path.join(root, 'slides/usine/src');
const TAU = Math.PI * 2, r3 = (v) => Math.round(v * 1000) / 1000;

export function extractLayout() {
  let variant = process.env.VARIANT || '';
  if (!variant) { const m = /usine:\s*\{\s*file:\s*'slides\/usine(?:-([a-z0-9-]+))?\.html'/.exec(fs.readFileSync(path.join(root, 'deck/deck-data.js'), 'utf8')); variant = (m && m[1]) || 'none'; }
  const files = ['terms.js', 'content.js', 'views.js', 'scene.js'].concat(variant !== 'none' ? ['variants/' + variant + '.js'] : []);
  // the few browser objects the sources touch when loaded outside a page
  function Vec(x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; }
  Vec.prototype.set = function (x, y, z) { this.x = x; this.y = y; this.z = z; return this; };
  Vec.prototype.length = function () { return Math.hypot(this.x, this.y, this.z); };
  Vec.prototype.normalize = function () { const l = this.length() || 1; this.x /= l; this.y /= l; this.z /= l; return this; };
  const win = { THREE: { Vector3: Vec } }, loc = { search: '', hash: '#lang=fr' }, hist = { replaceState() {} };
  for (const f of files) new Function('window', 'location', 'history', fs.readFileSync(path.join(src, f), 'utf8'))(win, loc, hist);
  const TERMS = win.USINE_TERMS, CONTENT = win.USINE_CONTENT;
  const used = (k) => { const t = TERMS[k]; if (!t) return null; return t.use ? t[t.use] : t; };
  const T = (k, raw) => { const o = raw ? null : used(k); return o ? { fr: o.fr, en: o.en } : { fr: k, en: k }; };
  // every wording of a term (the one in use first, then its alternatives): the names the narration may use for it
  const names = (k) => { const t = TERMS[k], out = { fr: [], en: [] }; if (!t) return out; const list = t.use ? [t[t.use]].concat(Object.keys(t).filter((q) => q !== 'use' && q !== t.use).map((q) => t[q])) : [t]; list.forEach((o) => { out.fr.push(o.fr); out.en.push(o.en); }); return out; };

  // ---- drawings recorded from the slide's own drawing functions (strokes and filled outlines, in drawing order) ----
  const drawn = {}, E = { parts: [], part(id, fn, o) { drawn[id] = { fn, o: o || {} }; E.parts.push(id); return {}; }, pool(name, n, fn, o) { for (let i = 0; i < n; i++) { drawn[name + i] = { fn, o: o || {} }; E.parts.push(name + i); } return []; } };
  win.UsineScene.build(E);
  function record(id) {
    const d = drawn[id], ops = []; if (!d) return null; let w = 1;
    const P = (p) => p.map(r3), pen = { wob: 0,
      width(v) { w = v; return pen; }, seg(a, b) { ops.push({ w, pts: [P(a), P(b)] }); return pen; },
      line(pts, closed) { ops.push({ w, pts: pts.map(P), closed: !!closed }); return pen; },
      fill() { return pen; }, poly(pts) { ops.push({ w, pts: pts.map(P), closed: true, fill: true }); return pen; },
      circle(c, r, plane, n, fill) { const pts = []; n = n || 14; for (let i = 0; i < n; i++) { const t = i / n * TAU, u = Math.cos(t) * r, v = Math.sin(t) * r; pts.push(plane === 'xy' ? [c[0] + u, c[1] + v, c[2]] : plane === 'yz' ? [c[0], c[1] + v, c[2] + u] : [c[0] + u, c[1], c[2] + v]); } ops.push({ w, pts: pts.map(P), closed: true, fill: !!fill }); return pen; } };
    d.fn(pen); return ops;
  }
  const wire = {};
  // the knowledge graph is a wire drawing in the variant (typed nodes, plain and dashed edges on a plate): taken as drawn
  if (variant !== 'none' && drawn.kgraph && drawn.glink) {
    wire.kgraph = record('kgraph'); wire.gring = record('gring');
    // the link that hops from a station to its node: one (from, to) per step, read from the slide's own animation
    const o = { position: new Vec(), scale: new Vec(), quaternion: { setFromUnitVectors(up, d) { o.dir = [d.x, d.y, d.z]; } } }, cur = { cur: { p: [0, 0, 0], s: [1, 1, 1] } }, links = []; let last = '', period = 0;
    for (let t = 0.001; t < 120; t += 0.05) {
      drawn.glink.o.anim(o, t, cur); const a = [o.position.x, o.position.y, o.position.z], len = o.scale.y, b = a.map((v, i) => v + o.dir[i] * len), key = JSON.stringify([a, b].map((p) => p.map(r3)));
      if (key !== last) { if (links.length && key === links[0].key) break; if (links.length === 1 && !period) period = r3(t - 0.001); links.push({ key, a: a.map(r3), b: b.map(r3) }); last = key; }
    }
    wire.links = links.map((l) => [l.a, l.b]); wire.linkPeriod = period || 1.3;
  }

  // ---- text of the slide's detail panel, per keyword ----
  const cite = (/<cite>([^<]+)<\/cite>/.exec(fs.readFileSync(path.join(src, 'main.js'), 'utf8')) || [])[1] || '';
  const kws = {};
  for (const [id, k] of Object.entries(CONTENT.keywords)) {
    const from = T(k.origin === 'abstract' ? 'ui.fromAbstract' : k.origin === 'request' ? 'ui.fromRequest' : 'ui.fromDay'), st = T('st.' + k.status);
    kws[id] = { title: T(k.term), names: names(k.term), eyebrow: { fr: from.fr + ' · ' + st.fr, en: from.en + ' · ' + st.en }, def: k.def, quote: k.quote || null };
  }

  const out = { generatedFrom: 'slides/usine/src (' + files.join(', ') + ', main.js)', variant, sequence: win.USINE_SEQUENCE, cite, kw: {}, wire, views: {} };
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
    const labels = v.labels.map((l) => ({ text: T(l.k, l.raw), part: l.part, at: l.at.map(r3), kw: l.kw || null, cls: l.cls || 'plain' }));
    // stops of the guided camera: the labels a visitor can read, in the slide's order
    const focus = v.labels.filter((l) => !/^(sign|num|tag)\b/.test(l.cls || 'plain') && !l.raw).map((l) => {
      if (l.kw && kws[l.kw]) out.kw[l.kw] = kws[l.kw];
      return { id: l.kw || l.k, k: l.k, part: l.part, at: l.at.map(r3), label: T(l.k), names: names(l.k), kw: l.kw && kws[l.kw] ? l.kw : null };
    });
    out.views[id] = { year: v.year, vision: v.vision || null, title: T(v.title), cam: st.cam, parts, labels, focus };
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const out = extractLayout(); fs.writeFileSync(path.join(here, '../data/usine-layout.json'), JSON.stringify(out));
  console.log('variant', out.variant, 'views', Object.keys(out.views).length, 'wire ops', (out.wire.kgraph || []).length, 'links', (out.wire.links || []).length, 'keywords', Object.keys(out.kw).length, 'bytes', JSON.stringify(out).length);
}
