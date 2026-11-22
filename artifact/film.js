// "The software factory" — a 150 s timeline-driven 3D film for the /dev/mtl 2026 keynote.
// One factory, one continuous camera, four eras: before 2022, end 2025, Nov 2026, 2027+.
// Everything on screen is a pure function of film time t, so scrubbing is exact.
// Rendering: ink lines on paper (edges + hidden-line fills), one accent ink for the human decision.
// Colours come only from --st-* design tokens resolved at runtime.
import * as THREE from './three.module.min.js';

const DUR = 150;
const CHAPTERS = [
  { t: 0, title: 'Before 2022', sub: 'Hand-built line' },
  { t: 30, title: 'End 2025', sub: 'Copilots at the stations' },
  { t: 60, title: 'Now · Nov 2026', sub: 'Swarm + assembly manual' },
  { t: 90, title: 'Jidoka', sub: 'The line stops, a human decides' },
  { t: 114, title: '2027+', sub: 'The factory gets a body' },
];
// On-screen words, four at most per card.
const CARDS = [
  [0.5, 'Before 2022'], [6, 'Humans at every station'], [14, 'Code by hand'], [22, 'CI/CD · servers · network'],
  [30, 'End 2025'], [35, 'Copilots join stations'], [42, 'Humans review everything'], [48, 'Review time ×5'], [54, 'Token meter appears'],
  [60, 'Now · Nov 2026'], [64, 'Agent swarms'], [69, 'Harness = assembly manual'], [76, 'Supply chain under attack'], [84, 'Agents open >40% PRs'],
  [90, 'Jidoka'], [93.5, 'Line stops itself'], [97, 'Andon calls a human'], [101, 'Human decides'], [108, 'Dark factory?'], [111.4, 'Your dial, your environment'],
  [114, '2027+'], [118, 'Digital twin first'], [124, 'Then matter'], [130, 'Robots · 3D printing'], [136, '5M robots at work'], [142, 'Factory gets a body'], [146.5, 'Who writes the manual?'],
];
const STATIONS = ['SPEC', 'CODE', 'REVIEW', 'CI/CD', 'DEPLOY', 'RUN'];
const SX = [-9, -5.4, -1.8, 1.8, 5.4, 9];
const STEPS = ['SPEC — scope the intent', 'CODE — small diffs, tests', 'REVIEW — peer agents', 'CI/CD — gates, budgets', 'ANOMALY — stop, call human', 'SHIP — trace, report'];
const GX = 3.6; // jidoka gate, between CI/CD and DEPLOY
const X0 = -11, SPAN = 25, NITEM = 25;

const root = document.documentElement;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sat = (x) => clamp(x, 0, 1);
const lerp = (a, b, k) => a + (b - a) * k;
const sm = (a, b, x) => { const k = sat((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const win = (a, b, x, r = 0.6) => sm(a, a + r, x) - sm(b - r, b, x);
const mod = (x, m) => ((x % m) + m) % m;
// Piecewise-linear keyframes [[t, v], ...].
function kf(t, k) {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) return lerp(k[i - 1][1], k[i][1], (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]));
  return k[k.length - 1][1];
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }

// ---------- design tokens ----------
function tokenRGB(name) {
  const value = getComputedStyle(root).getPropertyValue(name).trim();
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = 'canvastext';
  if (value) x.fillStyle = value;
  x.fillRect(0, 0, 1, 1);
  const d = x.getImageData(0, 0, 1, 1).data;
  return [d[0] / 255, d[1] / 255, d[2] / 255];
}
const col = (name) => { const [r, g, b] = tokenRGB(name); return new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace); };
const css = (name) => { const [r, g, b] = tokenRGB(name); return `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`; };
const mixc = (a, b, k) => a.clone().lerp(b, k);
// Ink-on-paper palette: paper = the lighter surface token, ink = the darker text token (whatever
// the theme), and one accent ink reserved for the moment of human decision (jidoka stop).
function palette() {
  const s = '--st-semantic-';
  const lum = (n) => { const [r, g, b] = tokenRGB(n); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const pick = (a, b, light) => ((lum(a) > lum(b)) === light ? a : b);
  const bgN = pick(s + 'surface-default', s + 'surface-inverse', true);
  const inkN = pick(s + 'text-primary', s + 'text-inverse', false);
  const accN = s + 'feedback-error';
  const P = {
    bg: col(bgN), ink: col(inkN), accent: col(accN),
    c: { bg: css(bgN), ink: css(inkN), accent: css(accN) },
    font: getComputedStyle(root).getPropertyValue('--st-font-sans').trim() || 'sans-serif',
  };
  P.faint = mixc(P.bg, P.ink, 0.2); // pencil tone: unlit lamps and LEDs
  P.shade = mixc(P.bg, P.ink, 0.42); // paper with the lights off (dark factory)
  return P;
}

// ---------- small builders: everything is drawn as ink edges, paper fills only hide hidden lines ----------
const D = new THREE.Object3D();
function put(im, i, x, y, z, sx = 1, sy = sx, sz = sx, ry = 0) {
  D.position.set(x, y, z); D.rotation.set(0, ry, 0); D.scale.set(sx, sy, sz); D.updateMatrix(); im.setMatrixAt(i, D.matrix);
}
const EG = (geo, angle = 1) => new THREE.EdgesGeometry(geo, angle);
const BOX = new THREE.BoxGeometry(1, 1, 1), BOX_E = EG(BOX);
// Diagonal hatch on the unit square of the local x = 0 plane.
function hatchGeo(n) {
  const p = [];
  for (let i = 1; i < 2 * n; i++) { const c = i / n - 1; p.push(0, (c < 0 ? -c : 0) - 0.5, (c < 0 ? 0 : c) - 0.5, 0, (c < 0 ? 1 : 1 - c) - 0.5, (c < 0 ? 1 + c : 1) - 0.5); }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
}
const HATCH = hatchGeo(5), HATCH_F = hatchGeo(10);
// Both diagonals on the four sides and the top of the unit box: a crossed-out crate.
const CROSS = (() => {
  const p = [], h = 0.5;
  for (const [ax, s] of [[0, 1], [0, -1], [2, 1], [2, -1], [1, 1]]) for (const d of [1, -1]) for (const e of [-1, 1]) {
    const v = [0, 0, 0], o = [0, 1, 2].filter((k) => k !== ax); v[ax] = s * h; v[o[0]] = e * h; v[o[1]] = e * d * h; p.push(...v);
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
})();
const CIRCLE = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 48 }, (_, i) => new THREE.Vector3(Math.cos(i * Math.PI / 24), 0, Math.sin(i * Math.PI / 24))));
const lineM = (c, o = 1) => new THREE.LineBasicMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o >= 1 });
// The drawing kit: one paper fill (pushed back so edges win the depth test) and a few inks.
function kit(P) {
  const paper = new THREE.MeshBasicMaterial({ color: P.bg.clone(), polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, fog: false });
  const ink = lineM(P.ink), vink = new THREE.LineBasicMaterial({ color: new THREE.Color(1, 1, 1) }); // vink: tinted per instance
  return {
    paper, ink, vink,
    solid: { fill: paper, line: ink, vline: vink }, // opaque object, hidden lines removed
    ghost: { fill: null, line: lineM(P.ink, 0.5), vline: new THREE.LineBasicMaterial({ color: new THREE.Color(1, 1, 1), transparent: true, opacity: 0.5, depthWrite: false }) }, // digital twin: lighter, see-through
  };
}
// A drawn solid: optional paper fill + ink edges. Returns the object to move / scale / hide.
function solid(parent, geo, edges, st) {
  const e = new THREE.LineSegments(edges, st.line);
  if (!st.fill) { e.userData.e = e; parent.add(e); return e; }
  const m = new THREE.Mesh(geo, st.fill); m.add(e); m.userData.e = e; parent.add(m); return m;
}
function box(parent, st, w, h, d, x, y, z) { const m = solid(parent, BOX, BOX_E, st); m.scale.set(w, h, d); m.position.set(x, y, z); return m; }
function hatch(m, mat, geo = HATCH) { const h = new THREE.LineSegments(geo, mat); m.add(h); return h; }
function bar(parent, mat, a, b) { // single stroke from a to b
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), mat); parent.add(l); return l;
}
// Instanced edges. A LineSegments flagged as instanced shares its instance matrices with an
// optional instanced paper fill: two draw calls for the whole set, per-instance ink colour.
const IM = THREE.InstancedMesh.prototype;
function inst(parent, geo, edges, K, P, n, fill = true, mat = K.vink) {
  const e = new THREE.LineSegments(edges, mat); e.frustumCulled = false;
  e.isInstancedMesh = true; e.count = n; e.morphTexture = null; e.instanceColor = null;
  e.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16);
  e.setMatrixAt = IM.setMatrixAt; e.setColorAt = IM.setColorAt;
  for (let i = 0; i < n; i++) { put(e, i, 0, -50, 0, 0.001); e.setColorAt(i, P.ink); }
  if (fill) { const f = new THREE.InstancedMesh(geo, K.paper, n); f.instanceMatrix = e.instanceMatrix; f.frustumCulled = false; parent.add(f); }
  parent.add(e); return e;
}
// Static boxes are batched per parent group: one instanced fill + one instanced edge set each.
function boxBatch() {
  const jobs = new Map();
  return {
    add(parent, st, w, h, d, x, y, z) { let j = jobs.get(parent); if (!j) jobs.set(parent, j = { st, list: [] }); j.list.push([w, h, d, x, y, z]); },
    build(K, P) {
      for (const [parent, j] of jobs) {
        const e = inst(parent, BOX, BOX_E, K, P, j.list.length, !!j.st.fill, j.st.vline);
        j.list.forEach(([w, h, d, x, y, z], i) => put(e, i, x, y, z, w, h, d));
      }
      jobs.clear();
    },
  };
}
function label(parent, text, P, color, h, x, y, z) {
  const c = document.createElement('canvas'); const g = c.getContext('2d');
  const f = `700 46px ${P.font}`; g.font = f;
  const w = Math.ceil(g.measureText(text).width) + 36; c.width = w; c.height = 72;
  g.globalAlpha = 0.86; g.fillStyle = P.c.bg; g.beginPath(); g.roundRect(0, 0, w, 72, 14); g.fill(); g.globalAlpha = 1;
  g.font = f; g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 18, 38);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
  s.scale.set((w / 72) * h, h, 1); s.position.set(x, y, z); s.renderOrder = 10; parent.add(s); return s;
}
function grow(g, k) { g.visible = k > 0.002; g.scale.setScalar(Math.max(0.001, k)); }
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const pair = (geo, angle) => [geo, EG(geo, angle)];

// ---------- robot arm with 2-link IK ----------
const L1 = 1.45, L2 = 1.35, SH = 0.9;
const ARM_BASE = pair(new THREE.CylinderGeometry(0.34, 0.42, SH, 8), 20);
const ARM_J1 = pair(new THREE.IcosahedronGeometry(0.2, 0)), ARM_J2 = pair(new THREE.IcosahedronGeometry(0.17, 0));
function makeArm(parent, st, x, z) {
  const base = new THREE.Group(); base.position.set(x, 0, z); parent.add(base);
  solid(base, ARM_BASE[0], ARM_BASE[1], st).position.y = SH / 2;
  const yaw = new THREE.Group(); yaw.position.y = SH; base.add(yaw);
  const sh = new THREE.Group(); yaw.add(sh);
  box(sh, st, L1, 0.22, 0.26, L1 / 2, 0, 0);
  solid(sh, ARM_J1[0], ARM_J1[1], st);
  const el = new THREE.Group(); el.position.x = L1; sh.add(el);
  box(el, st, L2, 0.17, 0.2, L2 / 2, 0, 0);
  solid(el, ARM_J2[0], ARM_J2[1], st);
  box(el, st, 0.12, 0.3, 0.34, L2, 0, 0);
  return {
    x, z,
    aim(tx, ty, tz) { // target in cell-local coordinates
      const dx = tx - x, dz = tz - z, h = ty - SH, r = Math.hypot(dx, dz);
      const d = clamp(Math.hypot(r, h), 0.35, L1 + L2 - 0.02);
      yaw.rotation.y = Math.atan2(-dz, dx);
      sh.rotation.z = Math.atan2(h, r) + Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
      el.rotation.z = -(Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1)));
    },
  };
}

// A print-and-handle cell: printer, two arms, mobile carriers. Built twice (digital twin + physical).
const NOZZLE = pair(new THREE.ConeGeometry(0.11, 0.3, 6), 20);
const PARTS = [
  pair(new THREE.TorusKnotGeometry(0.27, 0.1, 32, 5).translate(0, 0.42, 0)),
  pair(new THREE.IcosahedronGeometry(0.42, 0).translate(0, 0.42, 0)),
  pair(new THREE.CylinderGeometry(0.42, 0.42, 0.5, 9).translate(0, 0.25, 0), 20),
  pair(new THREE.ConeGeometry(0.42, 0.85, 5).translate(0, 0.425, 0), 20),
];
function makeCell(K, wire, SB) {
  const g = new THREE.Group();
  const st = wire ? K.ghost : K.solid; // twin = see-through sketch, physical = hidden lines removed
  SB.add(g, st, 1.5, 0.5, 1.5, 0, 0.25, 0);
  for (const [px, pz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) SB.add(g, st, 0.09, 2.1, 0.09, px, 1.55, pz);
  SB.add(g, st, 1.6, 0.1, 1.6, 0, 2.6, 0);
  const nozzle = solid(g, NOZZLE[0], NOZZLE[1], st); nozzle.rotation.x = Math.PI;
  const arms = [makeArm(g, st, 1.95, -1.75), makeArm(g, st, 1.95, 1.75)];
  const slots = [0, 1, 2].map(() => {
    const o = solid(g, PARTS[0][0], PARTS[0][1], st);
    const a = box(g, st, 0.95, 0.3, 0.75, 0, -9, 0);
    return { o, a };
  });
  const T0 = 119, CY = 4;
  const obj = { x: 0, y: 0, z: 0, s: 0 };
  function state(n, age) { // object + carrier state for print cycle n
    const side = n % 2 ? 1 : -1, px = 3.75, pz = side * 1.75, p = age / CY;
    const drive = 2.6 * Math.max(0, age - 3.7);
    if (p < 0.62) { obj.x = 0; obj.y = 0.5; obj.z = 0; obj.s = sat(p / 0.5); }
    else if (p < 0.85) { const u = sm(0.62, 0.85, p); obj.x = lerp(0, px, u); obj.z = lerp(0, pz, u); obj.y = lerp(0.5, 0.36, u) + Math.sin(Math.PI * u) * 1.1; obj.s = 1; }
    else { obj.x = px + drive; obj.y = 0.36; obj.z = pz; obj.s = 1; }
    return { px, pz, drive, amr: sm(1.0, 1.8, age) };
  }
  return {
    g,
    update(tc) {
      const n = Math.floor((tc - T0) / CY);
      const rest = [1.0, 1.9, 0];
      for (let a = 0; a < 2; a++) arms[a].aim(arms[a].x + rest[0], rest[1] + Math.sin(tc * 0.9 + a) * 0.06, arms[a].z);
      nozzle.position.set(0, 2.4, 0);
      for (let j = 0; j < 3; j++) {
        const k = n - j, s = slots[j];
        if (k < 0 || tc < T0) { s.o.visible = false; s.a.visible = false; continue; }
        const age = tc - (T0 + k * CY), st2 = state(k, age);
        const gone = obj.x > 15 || st2.px + st2.drive > 15;
        s.o.visible = !gone; s.a.visible = !gone;
        s.o.geometry = PARTS[k % 4][0]; s.o.userData.e.geometry = PARTS[k % 4][1];
        s.o.position.set(obj.x, obj.y, obj.z); s.o.scale.set(1, Math.max(0.02, obj.s), 1); s.o.rotation.y = k * 1.3;
        s.a.position.set(st2.px + st2.drive, 0.2, st2.pz); s.a.scale.set(0.95 * st2.amr, 0.3, 0.75 * st2.amr);
        if (j === 0) {
          const p = age / CY, A = arms[k % 2], top = obj.y + 0.85 * obj.s + 0.05;
          const rx = A.x + rest[0], ry = rest[1], rz = A.z;
          if (p < 0.5) nozzle.position.set(Math.sin(tc * 9) * 0.35, 0.5 + 0.85 * obj.s + 0.2, Math.cos(tc * 7.3) * 0.35);
          else if (p < 0.62) { const u = sm(0.5, 0.62, p); A.aim(lerp(rx, 0, u), lerp(ry, top, u), lerp(rz, 0, u)); }
          else if (p < 0.85) A.aim(obj.x, top, obj.z);
          else { const u = sm(0.85, 1, p); A.aim(lerp(st2.px, rx, u), lerp(1.26, ry, u), lerp(st2.pz, rz, u)); }
        }
      }
    },
  };
}

// ---------- the world ----------
function buildWorld(P) {
  const K = kit(P), SB = boxBatch(), sbox = (parent, ...a) => SB.add(parent, K.solid, ...a);
  const scene = new THREE.Scene(); scene.background = P.bg.clone(); scene.fog = new THREE.Fog(P.bg.clone(), 30, 75);
  const R = rng(20261127);

  // Drawing sheet: a faint ruled grid, no floor surface.
  const grid = new THREE.GridHelper(90, 60, P.ink, P.ink); grid.position.set(3, 0, 0); grid.material.transparent = true; grid.material.opacity = 0.13; grid.material.depthWrite = false; scene.add(grid);

  // Main belt and stations
  sbox(scene, 22.4, 0.3, 1.0, 0, 0.35, 0);
  const stationL = [];
  SX.forEach((x, i) => {
    sbox(scene, 1.7, 1.0, 0.7, x, 0.5, -1.2);
    sbox(scene, 1.7, 0.08, 0.72, x, 1.04, -1.2);
    stationL.push(label(scene, STATIONS[i], P, P.c.ink, 0.5, x, 1.75, -1.3));
  });
  sbox(scene, 1.0, 1.1, 1.6, 11.5, 0.55, 0); // shipping bay

  // Work items on the belt
  const itemG = new THREE.BoxGeometry(0.5, 0.36, 0.5);
  const items = inst(scene, itemG, EG(itemG), K, P, NITEM);
  const itemThr = Array.from({ length: NITEM }, (_, i) => (i === 0 ? 0 : [0.1, 0.75, 0.45][i % 3] + R() * 0.1));

  // Belt phase: integral of line speed (stops during jidoka), sampled once.
  const speed = (t) => (0.5 + 0.35 * sm(30, 36, t) + 1.15 * sm(60, 70, t) + 0.3 * sm(114, 120, t)) * (1 - win(93, 104.8, t, 0.6)) * (1 + 0.6 * win(108.4, 112.6, t, 0.8));
  const BT = new Float32Array(DUR * 20 + 2);
  for (let i = 1; i < BT.length; i++) BT[i] = BT[i - 1] + speed((i - 0.5) / 20) / 20;
  const bph = (t) => { const f = clamp(t, 0, DUR) * 20, i = Math.floor(f); return lerp(BT[i], BT[Math.min(i + 1, BT.length - 1)], f - i); };
  const BSTOP = bph(93.7);

  // Humans (tapered body + head)
  const NH = 12;
  const bodyG = new THREE.CylinderGeometry(0.21, 0.13, 0.92, 6), headG = new THREE.IcosahedronGeometry(0.17, 0);
  const hBody = inst(scene, bodyG, EG(bodyG, 20), K, P, NH);
  const hHead = inst(scene, headG, EG(headG), K, P, NH);
  const crowd = { 3: [-2.6, 2.1], 7: [-1.6, 2.5], 9: [-0.7, 2.0], 11: [-2.0, 3.0] };
  function humanPos(h, t, out) {
    const s = h >> 1; let x = SX[s] + (h & 1 ? 0.5 : -0.5), z = 1.25, k;
    if (crowd[h]) { k = sm(40 + h * 0.3, 45 + h * 0.3, t); x = lerp(x, crowd[h][0], k); z = lerp(z, crowd[h][1], k); }
    k = sm(61 + h * 0.4, 66 + h * 0.4, t); x = lerp(x, -8.25 + h * 1.5, k); z = lerp(z, 3.8, k);
    if (h === 6) { k = sm(95, 98, t) - sm(104.8, 107.4, t); x = lerp(x, GX - 0.2, k); z = lerp(z, 1.15, k); }
    if (h >= 10) { k = sm(116 + (h - 10) * 2, 121 + (h - 10) * 2, t); x = lerp(x, h === 10 ? 13.4 : 15.2, k); z = lerp(z, h === 10 ? 3.0 : 3.6, k); }
    out.x = x; out.z = z;
  }

  // Review backlog pile (end 2025)
  const pileG = new THREE.BoxGeometry(0.46, 0.3, 0.46);
  const pile = inst(scene, pileG, EG(pileG), K, P, 30);
  // Agents
  const NA = 96;
  const agents = inst(scene, null, EG(new THREE.OctahedronGeometry(0.14, 0)), K, P, NA, false);
  const ag = Array.from({ length: NA }, (_, k) => ({
    s: k % 6, on: k < 6 ? 33 + k * 1.1 : 61 + R() * 15, r: 0.7 + R() * 1.3, w: (0.5 + R() * 0.9) * (R() < 0.5 ? -1 : 1),
    ph: R() * 6.283, y: 1.5 + R() * 1.5, tilt: R() * 0.9, size: 0.7 + R() * 0.7,
  }));
  const tmpC = new THREE.Color();

  // Servers: CPU racks, then GPU racks
  const racks = new THREE.Group(); scene.add(racks);
  const gpu = new THREE.Group(); scene.add(gpu);
  const leds = inst(scene, null, EG(new THREE.PlaneGeometry(0.5, 0.09)), K, P, 96, false);
  const ledH = Array.from({ length: 96 }, () => R());
  for (let i = 0; i < 8; i++) { sbox(racks, 0.9, 2.3, 0.9, -10.6 + i * 1.15, 1.15, -5.6); sbox(gpu, 0.9, 2.9, 0.9, -10.6 + i * 1.15, 1.45, -7.4); }
  label(scene, 'SERVERS · CPU', P, P.c.ink, 0.5, -6.6, 3.0, -5.6);
  const gpuL = label(scene, 'GPU', P, P.c.ink, 0.5, -1.2, 3.4, -7.4); gpuL.material.depthTest = true;

  // Model API node + token pulses + network pulses
  const model = new THREE.Group(); model.position.set(-12.2, 5.4, -3.2); scene.add(model);
  model.add(new THREE.LineSegments(EG(new THREE.IcosahedronGeometry(0.95, 1)), K.ink));
  model.add(new THREE.LineSegments(EG(new THREE.IcosahedronGeometry(0.5, 0)), K.ink));
  const modelL = label(scene, 'MODEL API · tokens', P, P.c.ink, 0.5, -12.2, 6.9, -3.2);
  const NT = 70, tokens = inst(scene, null, EG(new THREE.OctahedronGeometry(0.1, 0)), K, P, NT, false);
  const tk = Array.from({ length: NT }, (_, k) => ({ s: k % 7, ph: R(), w: 0.16 + R() * 0.12 }));
  const NN = 28, net = inst(scene, null, EG(new THREE.BoxGeometry(0.12, 0.12, 0.12)), K, P, NN, false);
  const nk = Array.from({ length: NN }, (_, k) => ({ s: 2 + (k % 4), r: k % 8, ph: R(), w: 0.2 + R() * 0.15 }));

  // Supply lane: registry -> scanner -> line
  const SXL = -19, SLEN = 7.8, SCAN = -14.6;
  sbox(scene, SLEN + 0.2, 0.3, 0.9, SXL + SLEN / 2, 0.35, 0);
  for (const z of [-0.9, 0.9]) sbox(scene, 0.25, 2.6, 0.25, SXL - 0.3, 1.3, z);
  sbox(scene, 0.25, 0.25, 2.05, SXL - 0.3, 2.6, 0);
  label(scene, 'REGISTRY · packages · skills', P, P.c.ink, 0.5, SXL + 1.4, 3.3, 0);
  const crateG = new THREE.BoxGeometry(0.62, 0.5, 0.62);
  const crates = inst(scene, crateG, EG(crateG), K, P, 9);
  const badX = new THREE.LineSegments(CROSS, K.ink); badX.scale.set(0.62, 0.5, 0.62); badX.visible = false; scene.add(badX); // crossed-out crate
  const scan = new THREE.Group(); scan.position.set(SCAN, 0, 0); scene.add(scan);
  for (const z of [-0.75, 0.75]) sbox(scan, 0.16, 1.9, 0.16, 0, 0.95, z);
  sbox(scan, 0.16, 0.16, 1.66, 0, 1.9, 0);
  const scanM = lineM(P.ink, 0.4); const scanBeam = box(scan, { fill: null, line: scanM }, 0.05, 1.3, 1.34, 0, 1.2, 0); hatch(scanBeam, scanM, HATCH_F);
  const padM = lineM(P.ink, 0.55); const pad = box(scene, { fill: null, line: padM }, 1.3, 0.04, 1.3, SCAN + 0.4, 0.03, 2.7); hatch(pad, padM).rotation.z = Math.PI / 2;
  const badL = label(scene, 'MALICIOUS SKILL', P, P.c.ink, 0.5, SCAN + 0.4, 1.6, 2.7);
  const scanL = label(scene, 'SCAN', P, P.c.ink, 0.42, SCAN, 2.9, 0);
  const SSTOP = 0.45 * bph(79);

  // Era 3: control console, jidoka gate, andon
  const consoleG = new THREE.Group(); scene.add(consoleG);
  sbox(consoleG, 18.6, 0.75, 0.45, 0, 0.375, 3.1);
  sbox(consoleG, 18.6, 0.05, 0.47, 0, 0.78, 3.1);
  const gate = new THREE.Group(); gate.position.set(GX, 0, 0); scene.add(gate);
  for (const z of [-0.7, 0.7]) sbox(gate, 0.16, 2.1, 0.16, 0, 1.05, z);
  sbox(gate, 0.16, 0.16, 1.56, 0, 2.1, 0);
  const gateM = lineM(P.ink); const gateBar = box(gate, { fill: K.paper, line: gateM }, 0.08, 0.9, 1.24, 0, 1.6, 0); hatch(gateBar, gateM);
  sbox(gate, 0.1, 2.6, 0.1, 0.55, 1.3, -0.95);
  // Andon lamps: only the two alarm lamps take the accent ink.
  const lampC = [P.ink, P.accent, P.accent], lampM = lampC.map(() => lineM(P.faint));
  const lampG = pair(new THREE.CylinderGeometry(0.17, 0.17, 0.26, 8), 20);
  lampM.forEach((m, i) => { solid(gate, lampG[0], lampG[1], { fill: K.paper, line: m }).position.set(0.55, 2.2 + i * 0.3, -0.95); });
  const rings = [0, 1, 2].map(() => { const r = new THREE.LineLoop(CIRCLE, lineM(P.accent, 0.8)); r.position.set(0.55, 2.6, -0.95); gate.add(r); return r; });
  const gateL = label(scene, 'JIDOKA GATE · ANDON', P, P.c.ink, 0.5, GX + 0.3, 3.75, -0.95);
  const stopL = label(scene, 'STOP — CALL A HUMAN', P, P.c.accent, 0.62, GX + 0.3, 3.9, -0.95);

  // Era 3: the harness as an assembly manual (two drawn pages)
  const manual = new THREE.Group(); manual.position.set(-1.4, 4.9, -3.4); scene.add(manual);
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, x: c.getContext('2d'), t }; };
  const pgL = mk(512, 640), pgR = mk(512, 640);
  const pageGeo = new THREE.PlaneGeometry(2.6, 3.25).translate(1.3, 0, 0);
  const left = new THREE.Mesh(pageGeo, new THREE.MeshBasicMaterial({ map: pgL.t, side: THREE.DoubleSide, fog: false })); left.scale.x = -1; left.rotation.y = -0.2; manual.add(left);
  const right = new THREE.Mesh(pageGeo, new THREE.MeshBasicMaterial({ map: pgR.t, side: THREE.DoubleSide, fog: false })); right.rotation.y = -0.2; manual.add(right);
  pgL.t.wrapS = THREE.RepeatWrapping; pgL.t.repeat.x = -1; pgL.t.offset.x = 1; // mirrored mesh, un-mirror the texture
  const haloM = lineM(P.ink, 0.3); const halo = box(manual, { fill: null, line: haloM }, 5.9, 3.75, 0.02, 0, 0, -0.25);
  const sheet = (x) => { x.fillStyle = P.c.bg; x.fillRect(0, 0, 512, 640); x.strokeStyle = P.c.ink; x.lineWidth = 6; x.strokeRect(5, 5, 502, 630); };
  (function drawLeft() {
    const { x } = pgL, f = P.font; sheet(x);
    x.fillStyle = P.c.ink; x.font = `800 76px ${f}`; x.fillText('HARNESS', 40, 120);
    x.font = `600 36px ${f}`; x.fillText('Assembly manual', 42, 172);
    x.fillRect(42, 196, 428, 4);
    x.lineWidth = 4;
    for (let i = 0; i < 6; i++) { const bx = 44 + (i % 3) * 150, by = 260 + Math.floor(i / 3) * 130; x.strokeRect(bx, by, 110, 76); x.fillRect(bx + 10, by + 14, 90, 4); x.fillRect(bx + 10, by + 30, 60, 4); if (i % 3 < 2) { x.beginPath(); x.moveTo(bx + 114, by + 38); x.lineTo(bx + 146, by + 38); x.stroke(); } }
    x.font = `600 30px ${f}`; x.fillText('scope · roles · gates', 42, 560); x.font = `500 24px ${f}`; x.fillText('written by humans, run by agents', 42, 600);
    pgL.t.needsUpdate = true;
  })();
  let drawnStep = -2;
  function drawRight(step, alarm) {
    const key = step + (alarm ? 10 : 0); if (key === drawnStep) return; drawnStep = key;
    const { x } = pgR, f = P.font; sheet(x);
    STEPS.forEach((s, i) => {
      const y = 44 + i * 98, on = i === step, hot = on && alarm;
      if (on) { x.strokeStyle = hot ? P.c.accent : P.c.ink; x.lineWidth = 7; x.beginPath(); x.roundRect(20, y - 8, 472, 84, 12); x.stroke(); }
      x.fillStyle = hot ? P.c.accent : P.c.ink; x.font = `800 40px ${f}`; x.fillText(String(i + 1), 34, y + 48);
      const [a, b] = s.split(' — ');
      x.font = `800 30px ${f}`; x.fillText(a, 84, y + 30); x.font = `500 25px ${f}`; x.fillText(b, 84, y + 62);
      if (i < step || (i === step && !alarm)) { x.font = `800 34px ${f}`; x.fillText('✓', 452, y + 46); }
    });
    pgR.t.needsUpdate = true;
  }
  const stepTarget = [0, 1, 2, 3, -1, 4].map((s) => (s < 0 ? V(GX, 2.2, 0) : V(SX[s], 1.2, -1.2)));
  const beamM = stepTarget.map(() => lineM(P.ink, 0.15));
  const beams = stepTarget.map((p, i) => bar(scene, beamM[i], V(-1.4 + (i - 2.5) * 0.6, 2.85, -3.3), p));
  const manualL = label(scene, 'HARNESS = ASSEMBLY MANUAL', P, P.c.ink, 0.6, -1.4, 7.55, -3.4);

  // Era 4: portal, digital twin, physical cell
  const era4 = new THREE.Group(); scene.add(era4);
  const PXW = 12.4;
  sbox(era4, 0.14, 0.14, 7, PXW, 0.07, 0); sbox(era4, 0.14, 0.14, 7, PXW, 4.6, 0);
  sbox(era4, 0.14, 4.6, 0.14, PXW, 2.3, -3.5); sbox(era4, 0.14, 4.6, 0.14, PXW, 2.3, 3.5);
  const veilM = lineM(P.ink, 0.2); const veil = new THREE.LineSegments(HATCH_F, veilM); veil.scale.set(1, 4.5, 6.9); veil.position.set(PXW, 2.3, 0); era4.add(veil);
  sbox(era4, 3.2, 0.3, 1.0, 12.9, 0.35, 0);
  sbox(era4, 13, 0.04, 9, 19.3, 0.03, 0);
  label(era4, 'SCREEN → MATTER', P, P.c.ink, 0.5, PXW, 5.2, 0);
  const CX = 15.9;
  const twin = makeCell(K, true, SB); twin.g.position.set(CX, 3.5, 0); scene.add(twin.g);
  const cell = makeCell(K, false, SB); cell.g.position.set(CX, 0, 0); scene.add(cell.g);
  const twinL = label(scene, 'DIGITAL TWIN', P, P.c.ink, 0.55, CX + 1.4, 6.75, 0);
  const cellL = label(scene, 'PHYSICAL CELL', P, P.c.ink, 0.45, CX + 2.4, 0.45, 4.3);
  const linkM = lineM(P.ink, 0.35);
  const links = new THREE.Group(); scene.add(links);
  for (const [lx, lz] of [[-0.7, -0.7], [0.7, 0.7], [1.95, -1.75], [1.95, 1.75]]) bar(links, linkM, V(CX + lx, 2.7, lz), V(CX + lx, 3.5, lz));
  const manBeamM = lineM(P.ink, 0.3); const manBeam = bar(scene, manBeamM, V(1.2, 4.9, -3.3), V(CX, 5.6, 0));
  SB.build(K, P);

  // Camera path
  const CAM = [
    [0, -6.5, 4.6, 11.5, -5.6, 1, 0], [9, -3, 5.6, 13.5, -3.5, 1, 0], [15, 0, 8, 19, 0, 1, -1], [21, -4, 8, 19, -4, 1, -1.5], [25, -8, 5.2, 9.5, -6.6, 1.5, -4],
    [29.5, -8, 5.2, 9.5, -6.6, 1.5, -4], [34, -2.2, 5.2, 10.5, -2.2, 1, 0.6], [46, -2.6, 4.6, 9.5, -2, 1, 0.8], [53, -9.5, 6.2, 12.5, -8.5, 2.6, -1.5],
    [59, -9.5, 6.2, 12.5, -8.5, 2.6, -1.5], [64, 0, 9.5, 20.5, 0, 1.3, -1], [69, -1.2, 5.6, 10.5, -1.3, 4.3, -3], [73.5, -1.2, 5.6, 10.5, -1.3, 4.3, -3],
    [78, -18, 5.2, 9.5, -14.4, 1.5, 0.6], [83.5, -17.5, 5.2, 9.5, -14.2, 1.5, 0.8], [88, 0, 9.5, 20.5, 0, 1.3, -1],
    [92, 6, 6, 12, 3.5, 2.5, 0.2], [106, 4.8, 5.6, 11.2, 3.5, 2.4, 0.4], [110, 1, 10, 21, 1, 1.1, -1], [113.5, 1, 10, 21, 1, 1.1, -1],
    [118, 22, 9, 17, 16.6, 3.3, 0], [128, 25.5, 7.5, 14, 17.4, 3.0, 0], [136, 26.5, 6, 12.5, 18, 2.2, 0], [143, 9.5, 9, 22.5, 9.5, 0.9, -1], [DUR, 9.5, 9.6, 23.5, 9.5, 0.9, -1],
  ];
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 300);
  const look = V(0, 0, 0);
  function cam(t) {
    let i = 1; while (i < CAM.length - 1 && CAM[i][0] < t) i++;
    const a = CAM[i - 1], b = CAM[i], k = sm(a[0], b[0], t), w = Math.sin(t * 0.21) * 0.25;
    camera.position.set(lerp(a[1], b[1], k) + w, lerp(a[2], b[2], k) + Math.cos(t * 0.17) * 0.12, lerp(a[3], b[3], k));
    look.set(lerp(a[4], b[4], k), lerp(a[5], b[5], k), lerp(a[6], b[6], k)); camera.lookAt(look);
  }

  const hp = { x: 0, z: 0 }, A = V(0, 0, 0);
  const q = (a, c, b, u) => (1 - u) * (1 - u) * a + 2 * (1 - u) * u * c + u * u * b;

  function update(t, M) {
    const B = bph(t), stopped = win(93, 104.8, t, 0.6), alarm = t > 93.4 && t < 104.6;
    // Dark factory: the lights go out, so the paper greys; the ink stays.
    const dark = win(108.3, 112.4, t, 0.9);
    tmpC.copy(P.bg).lerp(P.shade, dark); K.paper.color.copy(tmpC); scene.background.copy(tmpC); scene.fog.color.copy(tmpC);
    const e3 = sm(61, 67, t), e4 = sm(113.5, 117.5, t);

    // items
    const dens = kf(t, [[0, 0.25], [30, 0.3], [36, 0.6], [60, 0.62], [70, 1]]);
    const fix = sm(100, 103.5, t);
    for (let i = 0; i < NITEM; i++) {
      const x = X0 + mod(B - BSTOP + (GX - 0.5 - X0) + i, SPAN);
      let s = sat((dens - itemThr[i]) * 6) * sm(X0, X0 + 0.6, x) * (1 - sm(X0 + SPAN - 0.6, X0 + SPAN, x));
      if (x > 11.1) s *= e4;
      put(items, i, x, 0.68, 0, s, s, s, i === 0 && alarm ? Math.sin(t * 30) * 0.05 * (1 - fix) : 0);
    }
    // the one defective piece is the accent, until the human has decided
    tmpC.copy(P.ink); if (t > 89.5 && t < 107.5) tmpC.copy(P.accent).lerp(P.ink, fix);
    items.setColorAt(0, tmpC);
    items.instanceMatrix.needsUpdate = true; items.instanceColor.needsUpdate = true;

    // humans; the one who walks to the gate carries the accent while deciding
    for (let h = 0; h < NH; h++) {
      humanPos(h, t, hp);
      const bob = Math.abs(Math.sin(t * 2.2 + h * 1.7)) * 0.03;
      put(hBody, h, hp.x, 0.5 + bob, hp.z); put(hHead, h, hp.x, 1.12 + bob, hp.z);
    }
    tmpC.copy(P.ink).lerp(P.accent, sat(3 * (sm(95, 98, t) - sm(104.8, 107.4, t))));
    hBody.setColorAt(6, tmpC); hHead.setColorAt(6, tmpC);
    hBody.instanceMatrix.needsUpdate = true; hHead.instanceMatrix.needsUpdate = true;
    hBody.instanceColor.needsUpdate = true; hHead.instanceColor.needsUpdate = true;

    // review pile
    const pc = kf(t, [[30, 0], [36, 2], [58, 30], [62, 30], [74, 5], [80, 0]]);
    for (let j = 0; j < 30; j++) { const c = j % 10, s = sat(pc - j); put(pile, j, -4.1 + (c % 5) * 0.52, 0.16 + Math.floor(j / 10) * 0.31, 1.9 + Math.floor(c / 5) * 0.52, s); }
    pile.instanceMatrix.needsUpdate = true;

    // harness manual: the active step follows the line clock
    const step = alarm ? 4 : Math.floor(B * 0.42) % 6;
    grow(manual, 1.3 * sm(65.5, 69.5, t)); manual.position.y = 4.9 + Math.sin(t * 0.8) * 0.08;
    manualL.visible = t > 84.5 && t < 90;
    if (manual.visible) drawRight(step, alarm);
    haloM.opacity = 0.3 + 0.12 * Math.sin(t * 2.4);
    beams.forEach((b, i) => { b.visible = t > 69; beamM[i].opacity = i === step ? 0.95 : 0.12; beamM[i].color.copy(i === step && alarm ? P.accent : P.ink); });

    // agents
    for (let k = 0; k < NA; k++) {
      const a = ag[k], s = sat((t - a.on) / 1.5) * a.size, hot = t > 69 && stepTarget[step] && (step === 4 ? a.s === 3 || a.s === 4 : (step === 5 ? 4 : step) === a.s);
      let x, y, z;
      if (k < 6 && t < 61) { x = SX[a.s] + 0.05; y = 1.55 + Math.sin(t * 2 + k) * 0.08; z = 0.75; }
      else { const an = a.ph + a.w * B * 0.55; x = SX[a.s] + Math.cos(an) * a.r * 1.25; z = -0.3 + Math.sin(an) * a.r * 0.9; y = a.y + Math.sin(an * 1.7) * a.tilt * 0.6; }
      put(agents, k, x, y, z, s * (hot ? 1.35 : 1));
    }
    agents.instanceMatrix.needsUpdate = true;

    // racks + LEDs (lit = ink stroke, idle = pencil)
    grow(gpu, sm(62, 68, t)); gpuL.visible = t > 66;
    const load = M.cpu / 100;
    for (let i = 0; i < 96; i++) {
      const r = i % 16, row = Math.floor(i / 16), g2 = r >= 8, k = g2 ? gpu.scale.x : 1;
      const lit = ledH[i] < load * (0.85 + 0.3 * Math.sin(Math.floor(t * 3 + ledH[i] * 40) * 12.9898 + i));
      put(leds, i, -10.6 + (r % 8) * 1.15, (0.45 + row * 0.33) * (g2 ? 1.26 : 1) * k, (g2 ? -7.4 : -5.6) + 0.47, k);
      leds.setColorAt(i, lit ? P.ink : P.faint);
    }
    leds.instanceMatrix.needsUpdate = true; leds.instanceColor.needsUpdate = true;

    // model API + tokens
    const mo = sm(49, 53, t); grow(model, mo); model.rotation.y = t * 0.3; modelL.visible = mo > 0.5;
    const ntk = kf(t, [[50, 0], [56, 8], [60, 10], [70, 46], [80, 60], [118, 60], [122, NT]]);
    for (let k = 0; k < NT; k++) {
      const a = tk[k], twinB = a.s === 6;
      if (k >= ntk || (twinB && t < 118)) { put(tokens, k, 0, -50, 0, 0.001); continue; }
      const u = mod(a.ph + B * a.w, 1), tx = twinB ? CX : SX[a.s], ty = twinB ? 5.4 : 1.3, tz = twinB ? 0 : -0.6;
      const sx0 = twinB ? -1.4 : -12.2, sy0 = twinB ? 4.9 : 5.4, sz0 = twinB ? -3.3 : -3.2;
      put(tokens, k, lerp(sx0, tx, u), q(sy0, Math.max(sy0, ty) + 2.2, ty, u), lerp(sz0, tz, u), 0.6 + Math.sin(u * Math.PI) * 0.9);
    }
    tokens.instanceMatrix.needsUpdate = true;
    const nn = kf(t, [[0, 0], [20, 0], [24, 8], [60, 12], [70, NN]]);
    for (let k = 0; k < NN; k++) {
      const a = nk[k]; if (k >= nn) { put(net, k, 0, -50, 0, 0.001); continue; }
      const u = mod(a.ph + (t * 0.5 + B * 0.5) * a.w, 1), v = k % 2 ? 1 - u : u;
      put(net, k, lerp(SX[a.s], -10.6 + a.r * 1.15, v), 0.12, lerp(-1.6, -5.0, v), 1);
    }
    net.instanceMatrix.needsUpdate = true;

    // supply lane
    const S = 0.45 * B, caught = t >= 79;
    grow(scan, e3); scanL.visible = e3 > 0.5 && t < 112;
    scanBeam.position.x = Math.sin(t * 5) * 0.12;
    const flash = win(79, 82.5, t, 0.3);
    scanM.opacity = 0.35 + 0.6 * flash * (0.5 + 0.5 * Math.sin(t * 18));
    const sd = kf(t, [[0, 0.3], [30, 0.5], [60, 0.7], [70, 1]]);
    for (let i = 0; i < 9; i++) {
      let x = SXL + mod(S - SSTOP + (SCAN - SXL) + i * (SLEN / 9), SLEN), z = 0, s = sm(SXL, SXL + 0.5, x) * (1 - sm(SXL + SLEN - 0.5, SXL + SLEN, x));
      if (i === 0 && caught) { x = SCAN + 0.4 * sm(81, 83.5, t); z = 2.7 * sm(81, 83.5, t); s = 1; }
      else if (i > 0) s *= sat((sd - [0, 0.2, 0.8, 0.4, 0.9, 0.25, 0.6, 0.95, 0.45][i]) * 6);
      const y = 0.75 - (i === 0 ? 0.45 * sm(82.5, 83.5, t) : 0);
      put(crates, i, x, y, z, s);
      if (i === 0) { badX.visible = caught; badX.position.set(x, y, z); } // the malicious crate is crossed out, not coloured
    }
    crates.instanceMatrix.needsUpdate = true;
    pad.visible = e3 > 0.5; badL.visible = t >= 79.3 && t < 90;

    // console, gate, andon
    grow(consoleG, e3); grow(gate, e3);
    const closed = sm(93.2, 93.8, t) - sm(104.2, 104.9, t);
    gateBar.position.y = lerp(2.55, 0.95, closed); gateM.color.copy(P.ink).lerp(P.accent, closed * (1 - fix));
    const calling = t > 93.4 && t < 98.2, lamp = !alarm ? 0 : calling ? 2 : 1;
    lampM.forEach((m, i) => m.color.copy(i === lamp && (lamp !== 2 || Math.sin(t * 12) > -0.3) ? lampC[i] : P.faint));
    rings.forEach((r, i) => { const u = mod(t * 0.7 + i / 3, 1); r.visible = calling; r.scale.setScalar(0.2 + u * 2.6); r.material.opacity = 0.9 * (1 - u); });
    gateL.visible = e3 > 0.5 && t > 88 && t < 108 && !alarm; stopL.visible = alarm;
    stationL.forEach((l) => { l.visible = t < 63 || t > 86; });

    // era 4
    grow(era4, e4); veilM.opacity = 0.16 + 0.08 * Math.sin(t * 1.6);
    const tw = sm(115.5, 118.5, t), ph = sm(122, 125.5, t);
    grow(twin.g, tw); twin.g.position.y = 3.5 + Math.sin(t * 0.7) * 0.06; twinL.visible = tw > 0.5;
    cell.g.visible = ph > 0.002; cell.g.scale.set(1, Math.max(0.001, ph), 1); cellL.visible = ph > 0.5;
    links.visible = ph > 0.5; linkM.opacity = 0.3 + 0.3 * (0.5 + 0.5 * Math.sin(t * 4));
    manBeam.visible = t > 118; manBeamM.opacity = 0.3 + 0.18 * Math.sin(t * 3);
    if (tw > 0) twin.update(t + 1.2);
    if (ph > 0) cell.update(t);
    cam(t);
    return stopped;
  }
  return { scene, camera, update };
}

// ---------- meters (illustrative scale, except the $1,000 StrongDM bar) ----------
function metersAt(t) {
  const stop = win(93, 104.8, t, 0.6);
  return {
    tokens: kf(t, [[50, 0], [56, 12], [60, 20], [66, 90], [88, 1000], [DUR, 1000]]),
    cpu: kf(t, [[0, 28], [30, 34], [60, 46], [74, 86], [93, 90], [108, 90], [110, 97], [113, 90], [DUR, 94]]) * (1 - 0.72 * stop) + Math.sin(t * 1.9) * 2,
    ci: kf(t, [[0, 12], [30, 14], [60, 70], [90, 900], [114, 1000], [DUR, 1400]]) * (1 - stop),
    net: kf(t, [[0, 40], [30, 60], [60, 420], [90, 6000], [114, 6400], [DUR, 9000]]) * (1 - 0.8 * stop),
    alerts: t < 46 ? 0 : t < 66 ? 1 : t < 79 ? 3 : t < 93.4 ? 7 : 8,
    dial: kf(t, [[0, 0.04], [30, 0.06], [38, 0.25], [60, 0.28], [70, 0.7], [93, 0.7], [95, 0.18], [104, 0.18], [106, 0.7], [108.5, 0.7], [110, 1], [112, 1], [113.5, 0.7], [DUR, 0.78]]),
  };
}

function makeHud(P) {
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const cv = document.createElement('canvas'); const x = cv.getContext('2d');
  const mat = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  const f = P.font, n = (v) => Math.round(v).toLocaleString('en-US');
  function size(aspect) {
    cv.height = 720; cv.width = Math.round(720 * clamp(aspect, 1, 2.6));
    if (mat.map) mat.map.dispose();
    mat.map = new THREE.CanvasTexture(cv); mat.map.colorSpace = THREE.SRGBColorSpace; mat.needsUpdate = true;
  }
  // Paper label with a thin ink frame.
  function panel(px, py, w, h, a) {
    x.beginPath(); x.roundRect(px, py, w, h, 12);
    x.globalAlpha = 0.9 * a; x.fillStyle = P.c.bg; x.fill();
    x.globalAlpha = a; x.strokeStyle = P.c.ink; x.lineWidth = 1.5; x.stroke(); x.globalAlpha = 1;
  }
  // Gauge: thin outlined track, ink fill.
  function gauge(gx, gy, w, h, frac, a, colr) {
    x.globalAlpha = a; x.fillStyle = colr; x.fillRect(gx, gy, w * sat(frac), h);
    x.strokeStyle = P.c.ink; x.lineWidth = 1.5; x.strokeRect(gx, gy, w, h); x.globalAlpha = 1;
  }
  function draw(t, M, ch, card, cardA) {
    const W = cv.width, H = cv.height; x.clearRect(0, 0, W, H); x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    const alarm = t > 93.4 && t < 104.6;
    // era title
    const c = CHAPTERS[ch], ta = sm(c.t, c.t + 0.8, t + 0.3);
    panel(20, 18, 372, 92, ta);
    x.globalAlpha = ta; x.fillStyle = P.c.ink; x.font = `800 40px ${f}`; x.fillText(c.title, 36, 62);
    x.font = `500 20px ${f}`; x.fillText(c.sub, 36, 94); x.globalAlpha = 1;
    // meters
    const rows = [
      ['TOKENS · $ / engineer / day', '$' + n(M.tokens), Math.sqrt(M.tokens / 1000), sm(50, 54, t), t > 54 && t < 60],
      ['CPU / GPU LOAD', n(clamp(M.cpu, 0, 100)) + '%', M.cpu / 100, 1],
      ['CI/CD · pipeline runs / day', n(M.ci), Math.sqrt(M.ci / 1400), 1],
      ['NETWORK · calls / min', n(M.net), Math.sqrt(M.net / 9000), 1],
      ['SUPPLY CHAIN · alerts', String(M.alerts), M.alerts / 8, 1, (t > 79 && t < 83) || (t > 93.4 && t < 96)],
    ];
    const py = 126, rh = 62; panel(20, py, 372, rh * 5 + 38, 1);
    rows.forEach(([name, val, frac, a, hot], i) => {
      const y = py + 12 + i * rh; if (a <= 0.01) { x.globalAlpha = 0.4; x.fillStyle = P.c.ink; x.font = `600 17px ${f}`; x.fillText(name.split(' · ')[0] + ' · —', 36, y + 20); x.globalAlpha = 1; return; }
      x.globalAlpha = a;
      if (hot && Math.sin(t * 10) > 0) { x.strokeStyle = P.c.ink; x.lineWidth = 3; x.strokeRect(27, y - 2, 358, rh - 6); }
      x.fillStyle = P.c.ink; x.font = `600 17px ${f}`; x.fillText(name, 36, y + 20);
      x.font = `800 26px ${f}`; x.textAlign = 'right'; x.fillText(val, 376, y + 24); x.textAlign = 'left';
      gauge(36, y + 34, 340, 10, frac, a, P.c.ink);
    });
    x.globalAlpha = 0.75; x.fillStyle = P.c.ink; x.font = `500 14px ${f}`; x.fillText('illustrative scale · $1,000 = StrongDM bar', 36, py + rh * 5 + 26); x.globalAlpha = 1;
    // human / agent dial: the knob takes the accent ink while the human decides
    const dw = 340, dx = W - dw - 36, dy = 30; panel(dx - 16, 18, dw + 32, 92, 1);
    x.fillStyle = P.c.ink; x.font = `700 18px ${f}`; x.fillText('HUMAN', dx, dy + 14); x.textAlign = 'right'; x.fillText('AGENT', dx + dw, dy + 14); x.textAlign = 'center';
    x.font = `500 15px ${f}`; x.fillText('who is at the controls', dx + dw / 2, dy + 14); x.textAlign = 'left';
    gauge(dx, dy + 36, dw, 10, M.dial, 1, P.c.ink);
    const knob = alarm ? P.c.accent : P.c.ink;
    x.beginPath(); x.arc(dx + dw * M.dial, dy + 41, 12, 0, 6.3); x.fillStyle = P.c.bg; x.fill(); x.strokeStyle = knob; x.lineWidth = 4; x.stroke();
    x.beginPath(); x.arc(dx + dw * M.dial, dy + 41, 4, 0, 6.3); x.fillStyle = knob; x.fill();
    // card
    if (card && cardA > 0.01) {
      x.font = `800 54px ${f}`; x.textAlign = 'center';
      const w = x.measureText(card).width + 64, cy = H - 58 + (1 - cardA) * 14;
      panel(W / 2 - w / 2, cy - 56, w, 80, cardA);
      x.globalAlpha = cardA; x.fillStyle = P.c.ink; x.fillText(card, W / 2, cy); x.globalAlpha = 1; x.textAlign = 'left';
    }
    // chapter strip (the jidoka chapter runs in the accent ink)
    CHAPTERS.forEach((cc, i) => {
      const a = cc.t / DUR, b = (i + 1 < CHAPTERS.length ? CHAPTERS[i + 1].t : DUR) / DUR, g = 4;
      const k = sat((t / DUR - a) / (b - a)), sx = a * W + g, sw = (b - a) * W - 2 * g;
      x.fillStyle = i === 3 && ch === 3 ? P.c.accent : P.c.ink; if (k > 0) x.fillRect(sx, H - 10, sw * k, 5);
      x.strokeStyle = P.c.ink; x.lineWidth = 1; x.strokeRect(sx, H - 10, sw, 5);
    });
    mat.map.needsUpdate = true;
  }
  return { scene, camera, size, draw };
}

// ---------- mount ----------
async function mount() {
  const host = document.getElementById('film-host');
  const controls = document.getElementById('film-controls');
  const caption = document.getElementById('film-caption');
  if (!host) return;
  const say = (s) => { if (caption && caption.textContent !== s) caption.textContent = s; };

  let renderer;
  try {
    const probe = document.createElement('canvas');
    if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) throw new Error('no webgl');
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    say('Film 3D indisponible : WebGL n’est pas actif sur ce navigateur. Utiliser les images de secours du dossier.');
    return;
  }
  const P = palette();
  try { await Promise.race([document.fonts.load(`700 40px ${P.font}`), new Promise((r) => setTimeout(r, 1200))]); } catch (e) { /* fallback font */ }

  // Fallback sizing when the page stylesheet gives the host no box.
  if (host.clientHeight < 20 && getComputedStyle(host).aspectRatio === 'auto') { host.style.width = '100%'; host.style.aspectRatio = '16 / 9'; }
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  host.style.overflow = 'hidden'; host.style.background = P.c.bg;
  host.tabIndex = 0; host.setAttribute('role', 'img');
  host.setAttribute('aria-label', 'Film 3D : l’usine logicielle, avant 2022, fin 2025, novembre 2026, 2027 et après');
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.autoClear = false;
  const cv = renderer.domElement; cv.style.display = 'block'; cv.style.width = '100%'; cv.style.height = '100%';
  host.appendChild(cv);

  const world = buildWorld(P), hud = makeHud(P);
  const params = new URLSearchParams(window.location.search);
  const t0 = parseFloat(params.get('t'));
  const reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let t = Number.isFinite(t0) ? clamp(t0, 0, DUR) : 0;
  let playing = false, wantAuto = !reduced && !params.has('paused'), dirty = true, last, raf = 0, inView = true, chNow = -1;

  // controls
  const ui = { chapters: [] };
  function button(text, title, fn) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'st-button st-button--sm st-button--secondary';
    b.textContent = text; if (title) b.title = title; b.addEventListener('click', fn); controls.appendChild(b); return b;
  }
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function setPlaying(p) {
    if (p && t >= DUR - 0.05) t = 0;
    playing = p; wantAuto = false; last = undefined; dirty = true;
    if (ui.play) { ui.play.textContent = p ? 'Pause' : 'Lecture'; ui.play.setAttribute('aria-pressed', String(p)); }
  }
  function seek(v) { t = clamp(v, 0, DUR); dirty = true; }
  function fullscreen() {
    if (document.fullscreenElement) { if (document.exitFullscreen) document.exitFullscreen(); }
    else if (host.requestFullscreen) host.requestFullscreen().catch(() => {});
  }
  if (controls) {
    controls.style.display = 'flex'; controls.style.flexWrap = 'wrap'; controls.style.gap = '0.5rem'; controls.style.alignItems = 'center';
    ui.play = button('Lecture', 'Lecture / pause (Espace)', () => setPlaying(!playing));
    button('Début', 'Reprendre au début', () => { seek(0); setPlaying(true); });
    CHAPTERS.forEach((c, i) => ui.chapters.push(button(`${i + 1} · ${c.title}`, c.sub, () => { seek(c.t); setPlaying(true); })));
    const r = document.createElement('input'); r.type = 'range'; r.min = '0'; r.max = String(DUR); r.step = '0.1'; r.value = String(t);
    r.setAttribute('aria-label', 'Position dans le film'); r.style.flex = '1 1 12rem'; r.style.minWidth = '8rem';
    r.addEventListener('input', () => { wantAuto = false; seek(parseFloat(r.value)); });
    controls.appendChild(r); ui.range = r;
    ui.time = document.createElement('span'); ui.time.style.fontVariantNumeric = 'tabular-nums'; ui.time.style.minWidth = '6.5em'; controls.appendChild(ui.time);
    if (host.requestFullscreen) button('Plein écran', 'Plein écran (F)', fullscreen);
  }
  host.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); setPlaying(!playing); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); seek(t + 5); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); seek(t - 5); }
    else if (e.key === 'f' || e.key === 'F') fullscreen();
  });

  function resize() {
    const w = Math.max(2, host.clientWidth), h = Math.max(2, host.clientHeight);
    renderer.setSize(w, h, false); world.camera.aspect = w / h;
    world.camera.setViewOffset(w, h, -0.11 * w, 0.07 * h, w, h); // keep the subject clear of the meter panel world.camera.updateProjectionMatrix();
    hud.size(w / h); dirty = true;
  }
  if (window.ResizeObserver) new ResizeObserver(resize).observe(host); else window.addEventListener('resize', resize);
  resize();

  function syncUi() {
    let ch = 0; for (let i = 0; i < CHAPTERS.length; i++) if (t >= CHAPTERS[i].t) ch = i;
    let ci = -1; for (let i = 0; i < CARDS.length; i++) if (t >= CARDS[i][0]) ci = i;
    const card = ci >= 0 ? CARDS[ci][1] : '';
    const next = ci + 1 < CARDS.length ? CARDS[ci + 1][0] : DUR + 1;
    const cardA = ci >= 0 ? Math.min(sm(CARDS[ci][0], CARDS[ci][0] + 0.5, t), 1 - sm(next - 0.45, next - 0.05, t)) : 0;
    if (ch !== chNow) {
      chNow = ch;
      ui.chapters.forEach((b, i) => { b.classList.toggle('st-button--primary', i === ch); b.classList.toggle('st-button--secondary', i !== ch); if (i === ch) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    }
    say(`${CHAPTERS[ch].title} — ${CHAPTERS[ch].sub}${card && card !== CHAPTERS[ch].title ? ' · ' + card : ''}`);
    if (ui.range && document.activeElement !== ui.range) ui.range.value = t.toFixed(1);
    if (ui.time) { const s = `${fmt(t)} / ${fmt(DUR)}`; if (ui.time.textContent !== s) ui.time.textContent = s; }
    return { ch, card, cardA };
  }

  function frame(now) {
    raf = 0;
    const dt = last === undefined ? 0 : clamp((now - last) / 1000, 0, 0.1); // never negative
    last = now;
    if (wantAuto && inView) setPlaying(true);
    if (playing) { t += dt; if (t >= DUR) { t = DUR; setPlaying(false); } }
    if (playing || dirty) {
      dirty = false;
      const M = metersAt(t), u = syncUi();
      world.update(t, M); hud.draw(t, M, u.ch, u.card, u.cardA);
      renderer.clear(); renderer.render(world.scene, world.camera); renderer.clearDepth(); renderer.render(hud.scene, hud.camera);
    }
    schedule();
  }
  function schedule() { if (!raf && !document.hidden && inView) raf = requestAnimationFrame(frame); }
  document.addEventListener('visibilitychange', () => { last = undefined; if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; } else schedule(); });
  if (window.IntersectionObserver) new IntersectionObserver((es) => { inView = es[es.length - 1].isIntersecting; last = undefined; dirty = true; schedule(); }, { threshold: 0.05 }).observe(host);
  document.addEventListener('fullscreenchange', () => { dirty = true; });
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); say('Contexte WebGL perdu : recharger la page pour relancer le film.'); });
  syncUi();
  schedule();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
else mount();
