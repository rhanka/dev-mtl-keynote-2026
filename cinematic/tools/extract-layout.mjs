// Reads the factory slide's own sources (read-only) and writes data/usine-layout.json:
// per view the camera, where every part stands, the labels (FR/EN) with their anchor points, and the stops of the
// guided camera (one per label, in the slide's order) with the text of the slide's detail panel and, per keyword,
// the sessions of the day that echo it (speakers, title, small photos inlined), read from slides/journee/data.
// The sessions of a stop are the owner's list for its station (slides/usine/data/talks-y26.json), where the slide
// marks the label as a station; data/stations.json holds the line of the stations that have no keyword in the slide.
// The deck publishes one variant of the slide (deck/deck-data.js: slides/usine-<variant>.html): the same variant
// file is loaded here, so positions, replaced drawings and moved labels are the published ones.
// Nothing is retyped: titles come from terms.js, descriptions, quotes and statuses from content.js, the wire
// drawing of the knowledge graph from the variant's own drawing function, recorded stroke by stroke.
// Parts that have no hand-made model in src/40-factory.js (the stations of the other views: small structures,
// startups, services, manufacturers, the 2027 lanes) are recorded from their drawing functions as solids:
// prisms, bars, plates and strokes (`solid`), and the scene builds them from that.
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
  const drawn = {}, pools = {}, E = { parts: [], part(id, fn, o) { drawn[id] = { fn, o: o || {} }; E.parts.push(id); return {}; }, pool(name, n, fn, o) { pools[name] = n; for (let i = 0; i < n; i++) { drawn[name + i] = { fn, o: o || {} }; E.parts.push(name + i); } return []; } };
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

  // where the mirror puts a point of the floor: fitted on the (station, node) pairs of the hopping link, so the
  // scene can lay the same graph plumb over the stations (node = [ax + k x, y, az + k z])
  if (wire.links && wire.links.length > 2) {
    const fit = (i) => { const n = wire.links.length; let sx = 0, sy = 0, sxx = 0, sxy = 0; wire.links.forEach((l) => { sx += l[0][i]; sy += l[1][i]; sxx += l[0][i] * l[0][i]; sxy += l[0][i] * l[1][i]; }); const k = (n * sxy - sx * sy) / (n * sxx - sx * sx); return [k, (sy - k * sx) / n]; };
    const fx = fit(0), fz = fit(2); wire.mirror = { k: r3((fx[0] + fz[0]) / 2), ax: r3(fx[1]), az: r3(fz[1]), y: r3(wire.links[0][1][1]) };
  }

  // ---- solids: the high-level calls of a drawing function (boxes, cylinders, prisms, bars), its plates and its strokes ----
  const HAND = /^(floor|walls|block|pipe|gallery|ramp|dock|gateway|kgraph|meter|nhi|conveyor|evalst|harness|table|rack|printer|catalog3d|product|pad|h|hl|hw|hs|arworker|r|b|arview|man|manM|glink|gstill|gring|prod|cyber)\d*$/;
  function solidOf(id) {
    const ops = []; let w = 1, M = null;   // M: the local frame of p.at (translation, yaw, uniform scale)
    const tp = (p) => { if (!M) return p.map(r3); const c = Math.cos(M.r), s = Math.sin(M.r), x = p[0] * M.s, y = p[1] * M.s, z = p[2] * M.s; return [r3(M.x + x * c + z * s), r3(M.y + y), r3(M.z - x * s + z * c)]; };
    const ring = (cx, cz, rx, rz, n) => { const a = []; for (let i = 0; i < n; i++) { const t = i / n * TAU; a.push([cx + Math.cos(t) * rx, cz + Math.sin(t) * rz]); } return a; };
    const pen = { wob: 0, fc: [1, 1, 1], noFill: false,
      at(x, y, z, ry, s, fn) { if (typeof ry === 'function') { fn = ry; ry = 0; s = 1; } if (typeof s === 'function') { fn = s; s = 1; } const old = M; M = { x, y, z, r: ry || 0, s: typeof s === 'number' ? s : s[0] }; fn(pen); M = old; return pen; },
      width(v) { w = v; return pen; }, seg(a, b) { ops.push({ t: 'l', w, pts: [tp(a), tp(b)] }); return pen; },
      line(pts, closed) { ops.push(Object.assign({ t: 'l', w, pts: pts.map(tp) }, closed ? { c: 1 } : {})); return pen; },
      fill(pts) { if (!pen.noFill) ops.push({ t: 'f', pts: pts.map(tp) }); return pen; },
      poly(pts, o) { o = o || {}; if (o.fill !== false && !pen.noFill) ops.push({ t: 'f', pts: pts.map(tp), w, rim: 1 }); else pen.line(pts, true); return pen; },
      prism(xz, y0, h, o) { const q = xz.map((p) => { const v = tp([p[0], 0, p[1]]); return [v[0], v[2]]; }), sc = M ? M.s : 1; ops.push(Object.assign({ t: 'p', o: q, y: r3((M ? M.y : 0) + y0 * sc), h: r3(h * sc) }, pen.noFill ? { open: 1 } : {})); return pen; },
      box(cx, y0, cz, bw, h, d, o) { const x0 = cx - bw / 2, x1 = cx + bw / 2, z0 = cz - d / 2, z1 = cz + d / 2; return pen.prism([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y0, h, o); },
      ring, cyl(cx, y0, cz, r, h, n, o) { return pen.prism(ring(cx, cz, r, r, n || 12), y0, h, o); },
      circle(c, r, plane, n, fill) { const pts = []; n = n || 14; for (let i = 0; i < n; i++) { const t = i / n * TAU, u = Math.cos(t) * r, v = Math.sin(t) * r; pts.push(plane === 'xy' ? [c[0] + u, c[1] + v, c[2]] : plane === 'yz' ? [c[0], c[1] + v, c[2] + u] : [c[0] + u, c[1], c[2] + v]); } if (fill && !pen.noFill) ops.push({ t: 'f', pts: pts.map(tp), w, rim: 1 }); else ops.push({ t: 'l', w, pts: pts.map(tp), c: 1 }); return pen; },
      strut(a, b, sw, sh) { const sc = M ? M.s : 1; ops.push({ t: 's', a: tp(a), b: tp(b), w: r3(sw * sc), h: r3((sh || sw) * sc) }); return pen; } };
    drawn[id].fn(pen); return ops;
  }
  const solid = {};
  E.parts.forEach(function (id) { if (HAND.test(id)) return; const m = /^([a-z]+)(\d+)$/.exec(id), base = m && pools[m[1]] ? m[1] : id; if (!solid[base]) solid[base] = solidOf(id); });

  // a box (or a part) that moves by itself where there is no belt: a pulse along a straight line (it jumps back to
  // the start) or a swing between two points; recovered by sampling the slide's own position function
  function pathOf(pf) {
    const N = 3000, dt = 0.02, P = []; for (let i = 0; i <= N; i++) P.push(pf(i * dt));
    const d = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); let far = 0, A = P[0], B = P[0];
    for (let i = 1; i <= N; i++) { const q = d(P[0], P[i]); if (q > far) { far = q; B = P[i]; } } far = 0; for (let i = 0; i <= N; i++) { const q = d(B, P[i]); if (q > far) { far = q; A = P[i]; } }
    const L = d(A, B); if (L < 1e-6) return null; const u = (p) => ((p[0] - A[0]) * (B[0] - A[0]) + (p[1] - A[1]) * (B[1] - A[1]) + (p[2] - A[2]) * (B[2] - A[2])) / (L * L);
    let jumps = 0, turns = [], prev = 0; for (let i = 1; i <= N; i++) { const s = u(P[i]) - u(P[i - 1]); if (Math.abs(s) > 0.5) jumps++; else { if (prev && s * prev < 0) turns.push(i * dt); if (s) prev = s; } }
    if (jumps) { const v = (u(pf(0.01)) - u(pf(0))) / 0.01; return { saw: 1, a: (v < 0 ? B : A).map(r3), b: (v < 0 ? A : B).map(r3), f: r3(Math.abs(v)), u0: r3(v < 0 ? 1 - u(P[0]) : u(P[0])) }; }
    if (turns.length < 2) return null; const per = 2 * (turns[turns.length - 1] - turns[0]) / (turns.length - 1), u0 = clamp01(u(P[0])), rising = u(pf(0.01)) > u(P[0]);
    return { a: A.map(r3), b: B.map(r3), per: r3(per), ph: r3((rising ? -1 : 1) * Math.acos(2 * u0 - 1)) };   // u = 0.5 + 0.5 cos(TAU t / per + ph)
  }
  function clamp01(v) { return Math.min(1, Math.max(0, v)); }

  // ---- text of the slide's detail panel, per keyword ----
  const kws = {};
  for (const [id, k] of Object.entries(CONTENT.keywords)) {
    const from = T(k.origin === 'abstract' ? 'ui.fromAbstract' : k.origin === 'request' ? 'ui.fromRequest' : 'ui.fromDay'), st = k.status !== 'view' ? T('st.' + k.status) : null;
    kws[id] = { title: T(k.term), names: names(k.term), eyebrow: st ? { fr: from.fr + ' · ' + st.fr, en: from.en + ' · ' + st.en } : from, def: k.def, quote: k.quote || null };
  }

  // ---- the sessions of the day a keyword echoes (at most two per keyword) ----
  // Two ties, both written elsewhere and only read here: keyword -> concepts of the day (content.js, in the slide's
  // order) and session -> concepts (slides/journee/data/daymap.source.json). A session is kept only when its own
  // tie to the concept is EXTRACTED (the concept is in its title or abstract), never on an inferred one. Order: the
  // keyword's concepts as the slide lists them, then the weight of the session's tie, then the time of the session.
  // The keynote is not in daymap's sessions, and its speaker is never shown on his own stage.
  const day = path.join(root, 'slides/journee/data'), rj = (f) => JSON.parse(fs.readFileSync(path.join(day, f), 'utf8'));
  const daymap = rj('daymap.source.json'), own = rj('keynote.json').speakers, videos = rj('videos.json'), people = {};
  for (const p of rj('speakers-2026.json')) people[path.basename(p.image).replace(/\.[a-z]+$/i, '')] = p;
  const videoByTalkId = new Map(), videoBySpeaker = new Map();
  for (const [id, v] of Object.entries(videos.talks || {})) {
    const entry = { url: v.provisional ? videos.channel : (v.url || videos.channel), provisional: !!v.provisional };
    videoByTalkId.set(id, entry);
    for (const sp of (v.speakers || [])) videoBySpeaker.set(sp, entry);
  }
  const sessions = daymap.talks.filter((t) => !t.speakers.some((sp) => own.includes(sp)));
  for (const [id, k] of Object.entries(CONTENT.keywords)) {
    const found = [];
    (k.concepts || []).forEach(([c], ci) => { for (const t of sessions) for (const [tc, conf, w] of t.links) if (tc === c && conf === 'EXTRACTED') found.push({ t, ci, w }); });
    found.sort((a, b) => a.ci - b.ci || b.w - a.w || (a.t.time < b.t.time ? -1 : a.t.time > b.t.time ? 1 : 0) || a.t.track - b.t.track);
    const ids = []; for (const x of found) if (!ids.includes(x.t.id) && ids.length < 2) ids.push(x.t.id);
    if (ids.length) kws[id].talks = ids;
  }
  // ---- the owner's own list ("the last table") ----
  // slides/usine/data/talks-y26.json (owner-validated): per station of the 2026 factory, the sessions of the day, by
  // speaker. It replaces the automatic match everywhere, with the slide's own rule (USINE_STATIONS in the variant:
  // the labels it marks with a station, `st`, in the views of 2026 and later): a stop shows exactly its station's
  // sessions; a stop that is no station, or whose list is empty, shows none. No view of 2022 or 2025 shows any.
  const ST = JSON.parse(fs.readFileSync(path.join(here, '../data/stations.json'), 'utf8')), ownerFile = path.join(root, 'slides/usine/data/talks-y26.json'), OWN = fs.existsSync(ownerFile) ? JSON.parse(fs.readFileSync(ownerFile, 'utf8')) : null;
  const sessionOf = (slugs) => { const t = sessions.find((x) => x.speakers.includes(slugs[0])); if (!t) throw new Error('talks-y26.json: no session of the day for ' + slugs.join(' + ')); return t.id; };
  const owner = {}, ownerLabel = {}; if (OWN) for (const st of OWN.stations) { owner[st.id] = st.talks.map(sessionOf); ownerLabel[st.id] = st.label; }
  if (OWN) for (const id of Object.keys(kws)) delete kws[id].talks;
  const talkOf = (id) => { const t = sessions.find((x) => x.id === id), ps = t.speakers.map((sp) => { if (!people[sp]) throw new Error('unknown speaker ' + sp); return people[sp]; }), v = videoByTalkId.get(id) || videoBySpeaker.get(t.speakers[0]) || null;
    return { time: t.time, title: ps[0].title, who: t.speakers.map((sp, i) => ({ face: sp, name: ps[i].name })), video: v }; };
  const faceOf = (sp) => { const file = path.join(here, '../assets/faces', sp + '.jpg'); if (!fs.existsSync(file)) throw new Error('no small photo for ' + sp + ': run node cinematic/tools/make-faces.mjs'); return 'data:image/jpeg;base64,' + fs.readFileSync(file).toString('base64'); };

  const out = { generatedFrom: 'slides/usine/src (' + files.join(', ') + '), slides/usine/data/talks-y26.json, cinematic/data/stations.json, slides/journee/data (daymap.source.json, speakers-2026.json, keynote.json, videos.json)', variant, sequence: win.USINE_SEQUENCE, kw: {}, talksLabel: T('ui.talks'), videoChannel: videos.channel, talks: {}, faces: {}, wire, solid, views: {} };
  for (const id of Object.keys(win.USINE_VIEWS)) {
    const v = win.USINE_VIEWS[id], st = win.UsineScene.states(id), parts = {};
    const conv = st.parts.conveyor;
    for (const [k, s] of Object.entries(st.parts)) {
      const o = { r: r3(s.r || 0), s: s.s == null ? 1 : s.s, a: s.a || 0 };
      if (s.pf && !conv) { o.p = s.pf(0).map(r3); const path = pathOf(s.pf); if (path) o.path = path; }
      else if (s.pf) { // a box riding the belt: recover the phase and speed of its loop (the belt may be turned: the 2027 lanes)
        const p0 = s.pf(0), p1 = s.pf(1), sc = typeof o.s === 'number' ? o.s : 1, cx = conv.p[0], cz = conv.p[2], yaw = conv.r || 0, cy = Math.cos(yaw), sy = Math.sin(yaw);
        const ang = (p) => { const dx = p[0] - cx, dz = p[2] - cz; return Math.atan2((dx * sy + dz * cy) / (7.2 * sc), (dx * cy - dz * sy) / (19.2 * sc)); }, a0 = ang(p0), a1 = ang(p1);
        let d = a1 - a0; if (d < -Math.PI) d += TAU; if (d > Math.PI) d -= TAU;
        o.loop = [r3(cx), r3(cz), sc, r3(a0 / TAU), r3(d / TAU)].concat(yaw ? [r3(yaw)] : []); o.p = p0.map(r3);
      } else o.p = s.p.map(r3);
      parts[k] = o;
    }
    const labels = v.labels.map((l) => ({ text: T(l.k, l.raw), part: l.part, at: l.at.map(r3), kw: l.kw || null, cls: l.cls || 'plain' }));
    // stops of the guided camera: the labels a visitor can read, in the slide's order
    const focus = v.labels.filter((l) => !/^(sign|num|tag)\b/.test(l.cls || 'plain') && !l.raw).map((l) => {
      if (l.kw && kws[l.kw]) out.kw[l.kw] = kws[l.kw];
      return { id: l.kw || l.k, k: l.k, part: l.part, at: l.at.map(r3), label: T(l.k), names: names(l.k), kw: l.kw && kws[l.kw] ? l.kw : null, st: l.st || null };
    });
    if (OWN) for (const f of focus) f.talks = (f.st && owner[f.st]) || [];
    if (id === 'y26' && OWN) {
      // the forecourt pipe ("Inputs · needs") is background flow, not a guided-camera stop outside the hall
      for (let i = focus.length - 1; i >= 0; i--) if (focus[i].k === 'l.needs') focus.splice(i, 1);
      // the walk ends on the way out: the ramp, cyber gate on it, and production past it
      const rank = (f) => ['l.deploy', 'l.cyber', 'l.prod'].indexOf(f.id); focus.sort((x, y) => rank(x) - rank(y));   // stable: the slide's order, then these three
      // a station without a card in the slide gets its line from stations.json
      for (const f of focus) { const card = f.st && ST.cards[f.st];
        if (card) { if (!f.kw && card.def) f.def = card.def; if (card.at) f.at = card.at; if (card.names) f.names = { fr: f.names.fr.concat(card.names.fr), en: f.names.en.concat(card.names.en) }; } }
    }
    out.views[id] = { year: v.year, vision: v.vision || null, title: T(v.title), cam: st.cam, parts, labels, focus };
  }
  // only the sessions and the photos that a stop of some view shows
  const shown = [].concat.apply([], Object.values(out.kw).map((k) => k.talks || []).concat(Object.values(out.views).map((v) => [].concat.apply([], v.focus.map((f) => f.talks || [])))));
  for (const id of shown) if (!out.talks[id]) { out.talks[id] = talkOf(id); for (const w of out.talks[id].who) out.faces[w.face] = out.faces[w.face] || faceOf(w.face); }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const out = extractLayout(); fs.writeFileSync(path.join(here, '../data/usine-layout.json'), JSON.stringify(out));
  console.log('variant', out.variant, 'views', Object.keys(out.views).length, 'wire ops', (out.wire.kgraph || []).length, 'links', (out.wire.links || []).length, 'keywords', Object.keys(out.kw).length, 'sessions', Object.keys(out.talks).length, 'photos', Object.keys(out.faces).length, 'solids', Object.keys(out.solid).join(' '), 'bytes', JSON.stringify(out).length);
}
