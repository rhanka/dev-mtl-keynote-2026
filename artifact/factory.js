// Agent factory + graph memory scenes for the /dev/mtl 2026 keynote dossier.
// Rendering: ink lines on paper (edges + hidden-line fills), one accent ink for the human decision.
// Colours come only from --st-* design tokens, resolved at runtime.
import * as THREE from './three.module.min.js';

const root = document.documentElement;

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
function tokenColor(name) {
  const [r, g, b] = tokenRGB(name);
  return new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
}
function tokenCss(name) {
  const [r, g, b] = tokenRGB(name);
  return `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`;
}

// Ink-on-paper palette: paper = the lighter surface token, ink = the darker text token (whatever
// the theme), and one accent ink reserved for the human decision (queue, gate, verdict beam).
function palette() {
  const s = '--st-semantic-';
  const lum = (n) => { const [r, g, b] = tokenRGB(n); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const pick = (a, b, light) => ((lum(a) > lum(b)) === light ? a : b);
  const bgN = pick(s + 'surface-default', s + 'surface-inverse', true);
  const inkN = pick(s + 'text-primary', s + 'text-inverse', false);
  const P = {
    bg: tokenColor(bgN), ink: tokenColor(inkN), accent: tokenColor(s + 'feedback-error'),
    bgCss: tokenCss(bgN), text: tokenCss(inkN),
  };
  P.faint = P.bg.clone().lerp(P.ink, 0.28); // pencil tone: dormant memories
  return P;
}

// ---------- drawing kit: ink edges, paper fills only hide hidden lines ----------
const EG = (geo, angle = 1) => new THREE.EdgesGeometry(geo, angle);
const lineM = (c, o = 1) => new THREE.LineBasicMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o >= 1 });
function kit(P) {
  return {
    paper: new THREE.MeshBasicMaterial({ color: P.bg, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    ink: lineM(P.ink),
    vink: new THREE.LineBasicMaterial({ color: new THREE.Color(1, 1, 1) }), // tinted per instance
  };
}
function solid(parent, geo, edges, K) {
  const m = new THREE.Mesh(geo, K.paper); m.add(new THREE.LineSegments(edges, K.ink)); parent.add(m); return m;
}
// Instanced edges: a LineSegments flagged as instanced shares its instance matrices with an
// instanced paper fill. Two draw calls for a whole set, per-instance ink colour.
const IM = THREE.InstancedMesh.prototype;
const D = new THREE.Object3D();
function inst(parent, geo, K, P, n, fill = true) {
  const e = new THREE.LineSegments(EG(geo), K.vink); e.frustumCulled = false;
  e.isInstancedMesh = true; e.count = n; e.morphTexture = null; e.instanceColor = null;
  e.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16);
  e.setMatrixAt = IM.setMatrixAt; e.setColorAt = IM.setColorAt;
  D.position.set(0, -50, 0); D.rotation.set(0, 0, 0); D.scale.setScalar(0.001); D.updateMatrix();
  for (let i = 0; i < n; i++) { e.setMatrixAt(i, D.matrix); e.setColorAt(i, P.ink); }
  if (fill) { e.fill = new THREE.InstancedMesh(geo, K.paper, n); e.fill.instanceMatrix = e.instanceMatrix; e.fill.frustumCulled = false; parent.add(e.fill); }
  parent.add(e);
  e.put = (i, p, s, ry, c) => {
    D.position.copy(p); D.rotation.set(0, ry, 0); D.scale.setScalar(s); D.updateMatrix(); e.setMatrixAt(i, D.matrix); if (c) e.setColorAt(i, c);
  };
  e.flush = (count) => {
    if (count !== undefined) { e.count = count; if (e.fill) e.fill.count = count; }
    e.instanceMatrix.needsUpdate = true; e.instanceColor.needsUpdate = true;
  };
  return e;
}

function labelSprite(text, P, scale = 1) {
  const c = document.createElement('canvas');
  const x = c.getContext('2d');
  const font = getComputedStyle(root).getPropertyValue('--st-font-sans').trim() || 'sans-serif';
  x.font = `600 44px ${font}`;
  const w = Math.ceil(x.measureText(text).width) + 24;
  c.width = w; c.height = 64;
  x.globalAlpha = 0.85; x.fillStyle = P.bgCss; x.beginPath(); x.roundRect(0, 0, w, 64, 12); x.fill(); x.globalAlpha = 1;
  x.font = `600 44px ${font}`;
  x.fillStyle = P.text;
  x.textBaseline = 'middle';
  x.fillText(text, 12, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set((w / 64) * 0.55 * scale, 0.55 * scale, 1);
  return s;
}

// Environment presets: default autonomy and cost of an escaped defect.
const ENV = {
  startup: { label: 'Startup', autonomy: 0.8, criticality: 1, humanRate: 1.4 },
  industriel: { label: 'Industriel', autonomy: 0.5, criticality: 5, humanRate: 1.1 },
  regule: { label: 'Régulé', autonomy: 0.2, criticality: 20, humanRate: 0.9 },
};
const STATIONS = ['Contexte', 'Harnais', 'Gateway MCP', 'Identités', 'Évaluation', 'FinOps'];

function makeStage(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.setAttribute('role', 'img');
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 200);
  const view = { az: 0.7, el: 0.62, dist: 17, auto: true };
  let drag = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; view.auto = false; renderer.domElement.setPointerCapture(e.pointerId); });
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (!drag) return;
    view.az -= (e.clientX - drag.x) * 0.006;
    view.el = Math.min(1.35, Math.max(0.15, view.el + (e.clientY - drag.y) * 0.004));
    drag = { x: e.clientX, y: e.clientY };
  });
  renderer.domElement.addEventListener('pointerup', () => { drag = null; });
  renderer.domElement.addEventListener('wheel', (e) => { e.preventDefault(); view.dist = Math.min(32, Math.max(8, view.dist + e.deltaY * 0.01)); }, { passive: false });
  function resize() {
    const w = container.clientWidth || 640;
    const h = Math.round((w * 9) / 16);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();
  function place(dt) {
    if (view.auto) view.az += dt * 0.06;
    camera.position.set(Math.cos(view.az) * Math.cos(view.el) * view.dist, Math.sin(view.el) * view.dist, Math.sin(view.az) * Math.cos(view.el) * view.dist);
    camera.lookAt(0, 0.6, 0);
  }
  return { renderer, scene, camera, place, view };
}

// ---------- Factory scene ----------
function buildFactory(stage, P, K, ui) {
  const { scene } = stage;
  const group = new THREE.Group();
  scene.add(group);

  // Drawing sheet: outline of the floor disc and a faint ruled grid, no surface.
  const ringPts = Array.from({ length: 96 }, (_, i) => new THREE.Vector3(Math.cos((i / 96) * Math.PI * 2) * 11, 0, Math.sin((i / 96) * Math.PI * 2) * 11));
  group.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ringPts), lineM(P.ink, 0.45)));
  const grid = new THREE.GridHelper(22, 22, P.ink, P.ink);
  grid.material.transparent = true; grid.material.opacity = 0.13; grid.material.depthWrite = false;
  group.add(grid);

  const pts = [];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * 7.2, 0.25, Math.sin(a) * 4.6)); }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  // Belt: two rails and cross ties, one line object.
  {
    const N = 180, W = 0.19, rail = [];
    const side = (i, s) => { const u = (i % N) / N, p = curve.getPointAt(u), tg = curve.getTangentAt(u); return new THREE.Vector3(p.x + tg.z * W * s, 0.25, p.z - tg.x * W * s); };
    for (let i = 0; i < N; i++) {
      rail.push(side(i, 1), side(i + 1, 1), side(i, -1), side(i + 1, -1));
      if (i % 3 === 0) rail.push(side(i, 1), side(i, -1));
    }
    group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(rail), K.ink));
  }

  const stationGeo = new THREE.BoxGeometry(1.5, 1.1, 1.5), stationEdges = EG(stationGeo);
  const stations = STATIONS.map((name, i) => {
    const t = (i + 0.5) / (STATIONS.length + 1);
    const p = curve.getPointAt(t);
    const m = solid(group, stationGeo, stationEdges, K);
    m.position.set(p.x * 1.18, 0.6, p.z * 1.22);
    const l = labelSprite(name, P, 1);
    l.position.set(m.position.x, 1.75, m.position.z);
    group.add(l);
    return { t, mesh: m, pos: m.position.clone() };
  });

  // Decision gate (production) at t = 0.94: a drawn arch, accent ink when humans are behind
  const GATE_T = (STATIONS.length + 0.55) / (STATIONS.length + 1);
  const gp = curve.getPointAt(GATE_T);
  const arch = [];
  for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; arch.push(new THREE.Vector3(Math.cos(a) * 0.99, Math.sin(a) * 0.99, 0)); }
  for (let i = 24; i >= 0; i--) { const a = (i / 24) * Math.PI; arch.push(new THREE.Vector3(Math.cos(a) * 0.81, Math.sin(a) * 0.81, 0)); }
  const gate = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(arch), lineM(P.ink));
  gate.position.set(gp.x, 0.25, gp.z);
  gate.lookAt(curve.getPointAt((GATE_T + 0.01) % 1).setY(0.25));
  group.add(gate);
  const gl = labelSprite('Décision : mise en prod', P, 0.9);
  gl.position.set(gp.x, 1.6, gp.z);
  group.add(gl);

  // Human control tower
  const towerGeo = new THREE.CylinderGeometry(0.45, 0.7, 3, 8);
  const tower = solid(group, towerGeo, EG(towerGeo, 20), K);
  tower.position.set(0, 1.5, 0);
  const cabGeo = new THREE.IcosahedronGeometry(0.6, 1);
  const cab = solid(group, cabGeo, EG(cabGeo), K);
  cab.position.set(0, 3.2, 0);
  const tl = labelSprite('Humain (HITL)', P, 1);
  tl.position.set(0, 4.25, 0);
  group.add(tl);
  const beamGeo = new THREE.BufferGeometry().setFromPoints([cab.position.clone(), gate.position.clone()]);
  const beam = new THREE.Line(beamGeo, new THREE.LineBasicMaterial({ color: P.accent, transparent: true, opacity: 0 }));
  group.add(beam);

  // Work items: one instanced set (paper fill + ink edges)
  const NI = 54;
  const itemSet = inst(group, new THREE.BoxGeometry(0.32, 0.32, 0.32), K, P, NI);
  const items = [];
  for (let i = 0; i < NI; i++) {
    items.push({ col: P.ink, scale: 1, t: (i / NI) * GATE_T, state: 'flow', risk: Math.random(), defect: Math.random() < 0.08, wait: 0 });
  }

  // Agent swarm: one instanced set of edges
  const NAG = 30;
  const agentSet = inst(group, new THREE.OctahedronGeometry(0.16), K, P, NAG, false);
  const agents = [];
  for (let i = 0; i < NAG; i++) {
    agents.push({ rot: 0, s: i % stations.length, ph: Math.random() * 6.28, r: 0.9 + Math.random() * 0.6, h: 1.4 + Math.random() * 0.9, hop: 2 + Math.random() * 6, pos: new THREE.Vector3() });
  }

  const st = { env: 'industriel', autonomy: ENV.industriel.autonomy, shipped: 0, decisions: 0, escaped: 0, caught: 0, actions: 0, queue: [], humanBusy: 0, clock: 0, shippedWindow: [] };

  function reset(item) {
    item.t = 0; item.state = 'flow'; item.risk = Math.random(); item.defect = Math.random() < 0.08; item.wait = 0;
    item.col = P.ink; item.scale = 1;
  }
  function setEnv(key) { st.env = key; st.autonomy = ENV[key].autonomy; ui.onAutonomy(st.autonomy); }
  function setAutonomy(a) { st.autonomy = a; }

  const speed = 0.045;
  function update(dt) {
    st.clock += dt;
    const env = ENV[st.env];
    // human processes the queue head
    st.humanBusy -= dt;
    if (st.humanBusy <= 0 && st.queue.length) {
      const it = st.queue.shift();
      st.decisions++;
      st.humanBusy = 1 / env.humanRate;
      // rejected by the human: stays in accent ink while it shrinks; approved: back to plain ink
      if (it.defect && Math.random() < 0.9) { st.caught++; it.state = 'rejected'; it.col = P.accent; it.wait = 1.2; }
      else { it.state = 'pass'; it.col = P.ink; }
      beam.material.opacity = 0.9;
    }
    beam.material.opacity = Math.max(0, beam.material.opacity - dt * 1.8);
    gate.material.color.copy(st.queue.length > 2 ? P.accent : P.ink);

    items.forEach((it, i) => {
      if (it.state === 'flow') {
        const nt = it.t + speed * dt;
        stations.forEach((s) => { if (it.t < s.t && nt >= s.t) st.actions++; });
        it.t = nt;
        if (it.t >= GATE_T) {
          it.t = GATE_T;
          // waiting for a human decision: accent ink
          if (it.risk > st.autonomy) { it.state = 'queued'; st.queue.push(it); it.col = P.accent; }
          // escaped defect (no human in the loop): plain ink, drawn oversized
          else { it.state = 'pass'; if (it.defect) { st.escaped += env.criticality; it.scale = 1.7; } }
        }
      } else if (it.state === 'pass') {
        it.t += speed * dt * 1.6;
        if (it.t >= 1) { st.shipped++; st.shippedWindow.push(st.clock); reset(it); }
      } else if (it.state === 'rejected') {
        it.wait -= dt; it.scale = Math.max(0.05, it.wait);
        if (it.wait <= 0) reset(it);
      }
      let p;
      if (it.state === 'queued') {
        const k = st.queue.indexOf(it);
        p = curve.getPointAt(Math.max(0, GATE_T - 0.012 * (k + 1)));
        p.y = 0.45 + Math.floor(k / 8) * 0.34;
      } else {
        p = curve.getPointAt(Math.min(0.9999, Math.max(0, it.t)));
        p.y = 0.45;
      }
      itemSet.put(i, p, it.scale, 0, it.col);
    });
    itemSet.flush();
    // a queue that is too long blocks the line upstream (back-pressure)
    if (st.queue.length > 14) items.forEach((it) => { if (it.state === 'flow' && it.t > GATE_T - 0.2) it.t -= speed * dt; });

    agents.forEach((a, i) => {
      a.hop -= dt;
      if (a.hop <= 0) { a.s = (a.s + 1 + Math.floor(Math.random() * 2)) % stations.length; a.hop = 3 + Math.random() * 6; }
      const s = stations[a.s].pos;
      const ang = st.clock * (0.8 + (i % 5) * 0.15) + a.ph;
      const target = new THREE.Vector3(s.x + Math.cos(ang) * a.r, a.h + Math.sin(ang * 1.7) * 0.25, s.z + Math.sin(ang) * a.r);
      a.pos.lerp(target, Math.min(1, dt * 2.2));
      a.rot += dt * 2;
      agentSet.put(i, a.pos, 1, a.rot);
    });
    agentSet.flush();

    st.shippedWindow = st.shippedWindow.filter((c) => st.clock - c < 30);
    ui.onStats({
      throughput: Math.round((st.shippedWindow.length / Math.min(30, Math.max(1, st.clock))) * 60),
      queue: st.queue.length,
      decisions: st.decisions,
      escaped: st.escaped,
      caught: st.caught,
      actions: st.actions,
    });
  }
  return { group, update, setEnv, setAutonomy };
}

// ---------- Graph memory scene ----------
function buildGraph(stage, P, K, ui) {
  const group = new THREE.Group();
  stage.scene.add(group);
  const nodes = [];
  const links = [];
  // One drawn shape per kind (no colour coding): each kind is one instanced set.
  const CAP = 200;
  const KINDS = {
    decision: { geo: new THREE.IcosahedronGeometry(1, 0), size: 0.34 },
    evidence: { geo: new THREE.OctahedronGeometry(1, 0), size: 0.2 },
    dissent: { geo: new THREE.BoxGeometry(1.3, 1.3, 1.3), size: 0.22 },
    synthesis: { geo: new THREE.IcosahedronGeometry(1, 1), size: 0.42 },
  };
  const lineGeo = new THREE.BufferGeometry();
  const MAXL = 600;
  const linePos = new Float32Array(MAXL * 6);
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  const lines = new THREE.LineSegments(lineGeo, lineM(P.ink, 0.55));
  lines.frustumCulled = false;
  group.add(lines);
  Object.values(KINDS).forEach((k) => { k.set = inst(group, k.geo, K, P, CAP); k.n = 0; });
  let clock = 0;
  let spawn = 0;
  let consolidations = 0;

  function addNode(kind, near) {
    const pos = near ? near.pos.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(1.2)) : new THREE.Vector3().randomDirection().multiplyScalar(3);
    const n = { kind, pos, vel: new THREE.Vector3(), last: clock, born: clock };
    nodes.push(n);
    return n;
  }
  function link(a, b) { if (links.length < MAXL) links.push([a, b]); }
  function touch(n) { n.last = clock; }

  // Write the node instances and link strokes; returns the dormant count.
  function paint() {
    let dormantCount = 0;
    Object.values(KINDS).forEach((k) => { k.n = 0; });
    nodes.forEach((n) => {
      const k = KINDS[n.kind];
      const age = clock - n.last;
      const dormant = age > 10 && n.kind !== 'synthesis';
      if (dormant) dormantCount++;
      // dormant = pencil tone; freshly consulted = drawn slightly larger
      if (k.n < CAP) k.set.put(k.n++, n.pos, k.size * (1 + 0.5 * Math.max(0, 0.6 - age * 0.3)), 0, dormant ? P.faint : P.ink);
    });
    Object.values(KINDS).forEach((k) => k.set.flush(k.n));
    links.forEach(([a, b], i) => {
      linePos.set([a.pos.x, a.pos.y, a.pos.z, b.pos.x, b.pos.y, b.pos.z], i * 6);
    });
    lineGeo.setDrawRange(0, links.length * 2);
    lineGeo.attributes.position.needsUpdate = true;
    return dormantCount;
  }

  function grow() {
    if (nodes.length > 110) return;
    const d = addNode('decision', nodes.length ? nodes[Math.floor(Math.random() * nodes.length)] : null);
    const parents = nodes.filter((n) => n.kind === 'decision' && n !== d);
    if (parents.length) link(d, parents[Math.floor(Math.random() * parents.length)]);
    const ne = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < ne; i++) link(d, addNode('evidence', d));
    if (Math.random() < 0.35) link(d, addNode('dissent', d));
  }
  for (let i = 0; i < 6; i++) grow();

  function consolidate() {
    // "sleep-time" pass: dormant evidence around a decision is folded into one synthesis node
    const dormant = nodes.filter((n) => n.kind === 'evidence' && clock - n.last > 10);
    if (dormant.length < 3) { ui.onGraph({ msg: 'Pas assez de souvenirs dormants pour consolider.' }); return; }
    const batch = dormant.slice(0, Math.min(8, dormant.length));
    const s = addNode('synthesis', batch[0]);
    batch.forEach((b) => {
      links.forEach((l) => { if (l[0] === b) l[0] = s; if (l[1] === b) l[1] = s; });
      nodes.splice(nodes.indexOf(b), 1);
    });
    consolidations++;
    paint();
    ui.onGraph({ msg: `Consolidation : ${batch.length} preuves dormantes repliées en 1 synthèse.` });
  }
  function replay() {
    const ds = nodes.filter((n) => n.kind === 'decision');
    if (!ds.length) return;
    const d = ds[Math.floor(Math.random() * ds.length)];
    touch(d);
    links.forEach((l) => { if (l[0] === d) touch(l[1]); if (l[1] === d) touch(l[0]); });
    paint();
    ui.onGraph({ msg: 'Rejeu : une décision et ses preuves et désaccords sont réveillés.' });
  }

  function update(dt) {
    clock += dt;
    spawn -= dt;
    if (spawn <= 0) { grow(); spawn = 1.6; }
    // force layout
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const d = a.pos.clone().sub(b.pos);
        const l2 = Math.max(0.25, d.lengthSq());
        d.multiplyScalar(0.9 / l2);
        a.vel.add(d); b.vel.sub(d);
      }
      a.vel.add(a.pos.clone().multiplyScalar(-0.012));
    }
    links.forEach(([a, b]) => {
      const d = b.pos.clone().sub(a.pos);
      const f = (d.length() - 1.1) * 0.04;
      d.normalize().multiplyScalar(f);
      a.vel.add(d); b.vel.sub(d);
    });
    nodes.forEach((n) => {
      n.vel.multiplyScalar(0.82);
      n.pos.add(n.vel.clone().multiplyScalar(Math.min(dt * 60, 2) * 0.05));
    });
    const dormantCount = paint();
    if (Math.random() < dt * 0.25) replay();
    group.position.y = 1;
    ui.onGraph({
      nodes: nodes.length,
      decisions: nodes.filter((n) => n.kind === 'decision').length,
      dissent: nodes.filter((n) => n.kind === 'dissent').length,
      dormant: dormantCount,
      consolidations,
    });
  }
  paint();
  return { group, update, consolidate, replay };
}

// ---------- Mount ----------
function $(id) { return document.getElementById(id); }

function mount() {
  const host = $('scene-host');
  if (!host) return;
  let P;
  try { P = palette(); } catch (e) { return; }
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) { $('scene-fallback').hidden = false; return; }

  const stage = makeStage(host);
  stage.scene.background = P.bg;
  host.style.background = P.bgCss;
  const K = kit(P);
  stage.renderer.domElement.setAttribute('aria-label', 'Scène 3D animée : usine d\'agents et mémoire en graphe');

  const fmt = (n) => String(n);
  const factory = buildFactory(stage, P, K, {
    onAutonomy(a) { $('autonomy').value = String(Math.round(a * 100)); $('autonomy-value').textContent = `${Math.round(a * 100)} %`; },
    onStats(s) {
      $('k-throughput').textContent = fmt(s.throughput);
      $('k-queue').textContent = fmt(s.queue);
      $('k-decisions').textContent = fmt(s.decisions);
      $('k-escaped').textContent = fmt(s.escaped);
      $('k-actions').textContent = fmt(s.actions);
    },
  });
  const graph = buildGraph(stage, P, K, {
    onGraph(g) {
      if (g.msg) { $('graph-status').textContent = g.msg; return; }
      $('g-nodes').textContent = fmt(g.nodes);
      $('g-decisions').textContent = fmt(g.decisions);
      $('g-dissent').textContent = fmt(g.dissent);
      $('g-dormant').textContent = fmt(g.dormant);
      $('g-consol').textContent = fmt(g.consolidations);
    },
  });

  let mode = 'factory';
  let paused = false;
  function setMode(m) {
    mode = m;
    factory.group.visible = m === 'factory';
    graph.group.visible = m === 'graph';
    $('panel-factory').hidden = m !== 'factory';
    $('panel-graph').hidden = m !== 'graph';
    document.querySelectorAll('[data-scene]').forEach((b) => {
      const on = b.getAttribute('data-scene') === m;
      b.classList.toggle('st-button--primary', on);
      b.classList.toggle('st-button--secondary', !on);
      b.setAttribute('aria-pressed', String(on));
    });
    stage.view.dist = m === 'graph' ? 14 : 17;
  }
  document.querySelectorAll('[data-scene]').forEach((b) => b.addEventListener('click', () => setMode(b.getAttribute('data-scene'))));
  document.querySelectorAll('[data-env]').forEach((b) => b.addEventListener('click', () => {
    factory.setEnv(b.getAttribute('data-env'));
    document.querySelectorAll('[data-env]').forEach((o) => {
      const on = o === b;
      o.classList.toggle('st-button--primary', on);
      o.classList.toggle('st-button--secondary', !on);
      o.setAttribute('aria-pressed', String(on));
    });
  }));
  $('autonomy').addEventListener('input', (e) => {
    const a = Number(e.target.value) / 100;
    factory.setAutonomy(a);
    $('autonomy-value').textContent = `${Math.round(a * 100)} %`;
  });
  $('scene-pause').addEventListener('click', () => {
    paused = !paused;
    $('scene-pause').textContent = paused ? 'Reprendre' : 'Pause';
  });
  $('scene-full').addEventListener('click', () => { if (host.requestFullscreen) host.requestFullscreen(); });
  $('graph-consolidate').addEventListener('click', () => graph.consolidate());
  $('graph-replay').addEventListener('click', () => graph.replay());

  // 10-second WebM capture of the canvas (for slides / fallback video)
  const rec = $('scene-record');
  if (!window.MediaRecorder || !stage.renderer.domElement.captureStream) { rec.disabled = true; rec.textContent = 'Capture vidéo indisponible'; }
  rec.addEventListener('click', () => {
    const stream = stage.renderer.domElement.captureStream(30);
    const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    const mr = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 8e6 } : undefined);
    const chunks = [];
    mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    mr.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `devmtl-${mode}-${Date.now()}.webm`;
      document.body.appendChild(a); a.click(); a.remove();
      rec.disabled = false; rec.textContent = 'Enregistrer 10 s (.webm)';
      $('scene-status').textContent = 'Vidéo enregistrée et téléchargée.';
    };
    rec.disabled = true; rec.textContent = 'Enregistrement…';
    $('scene-status').textContent = 'Enregistrement de 10 secondes en cours.';
    mr.start(500);
    setTimeout(() => mr.stop(), 10000);
  });

  setMode('factory');
  factory.setEnv('industriel');
  let last = performance.now();
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) stage.view.auto = false;
  function frame(now) {
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    if (!paused) {
      if (mode === 'factory') factory.update(dt); else graph.update(dt);
    }
    stage.place(paused ? 0 : dt);
    stage.renderer.render(stage.scene, stage.camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
