// The view `dry` of the delegation slide (tab « Swarm ») as a place of the same world, under the open shed:
// dozens of agents (the small humanoid robot of src/42-robots.js) work side by side on one shared belt, the conductor
// hands the work out from its podium, the developer stands at the control desk, and the board of the three gauges
// (tokens, compute, network) hangs over the line. As in the slide the agents come in from 12 to 40 while the gauges
// run dry; then the belt slows down and the agents the slide lets sink stand powered down, a small amber light over them.
// Texts, the number of agents and the levels of the gauges are the slide's own (DELEGATION, written by
// tools/extract-delegation.mjs); positions, cameras and narration words are in data/delegation.json.
// Many robots, few draw calls: the 40 agents are two instanced meshes (the full and the light mesh of the robot),
// their work cycle a blend of four poses taken once from the robot's own skeleton (hands ready, left hand in the
// work, right hand in the work, powered down), weighted per instance in the vertex shader. No skeleton at run time.
const DG = (typeof DELEGATION !== 'undefined' && DELEGATION) || null;
if (DG) LAYOUT.views[DG.view] = DG.layout;
function makeDelegation(K, B, M) {   // K: the factory kit, B: its builders, M: its surfaces and helpers
  if (!DG) return;
  PRESETS[DG.view] = DG.layout.stand;   // where the avatar stands, the third-person camera behind it
  const reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), lang = () => (K.lang === 'en' ? 'en' : 'fr');
  const LINE = { x0: -30, x1: 50, z: -6, n: DG.counts[DG.counts.length - 1], step: 4, off: 4.5 }, RAMP = 5.3, WAIT = 0.8;   // the slide adds four agents every 0.76 s
  const slot = (k) => { const side = k % 2, j = k >> 1; return { x: LINE.x0 + 2 + j * LINE.step, z: LINE.z + (side ? LINE.off : -LINE.off), r: side ? Math.PI : 0 }; };
  const sinks = (k) => k % 3 === 1 || k % 7 === 2;   // the agents the slide lets sink when the gauges are empty (slides/delegation/src/factory.js)
  // ---- the state of the view: how far the ramp is, the agents at work, the three levels ----
  const ST = { root: null, on: false, t0: 0, last: 0, dt: 0, u: 0, count: DG.counts[0], lev: DG.levels[0].slice(), dry: 0, near: 0, far: 0 };
  K.anim.push(function (t) {
    if (!ST.root || !ST.root.visible) { ST.on = false; ST.near = ST.far = 0; return; }
    if (!ST.on) { ST.on = true; ST.t0 = ST.last = t; }
    ST.dt = clamp(t - ST.last, 0, 0.1); ST.last = t;
    const n = DG.counts.length - 1, u = reduced ? 1 : clamp((t - ST.t0 - WAIT) / RAMP, 0, 1); ST.u = u; ST.count = DG.counts[Math.min(n, Math.floor(u * n + 1e-6))];
    for (let i = 0; i < 3; i++) ST.lev[i] = lerp(DG.levels[0][i], DG.levels[1][i], u); ST.dry = 1 - Math.min(ST.lev[0], ST.lev[1], ST.lev[2]);
  });
  if (K.robots) { const stats = K.robots.stats; K.robots.stats = function () { const s = stats(); s.near += ST.near; s.far += ST.far; s.swarm = ST.near + ST.far; return s; }; }

  // ---- the four poses, taken once from one robot that is never shown ----
  const SLUMP = { lean: 0.82, knee: 0.3, yaw: 0, arm: [-0.55, 0.05, 0, 0.05], wrist: 0, roll: 0 }, v = V3(0, 0, 0);
  let src = null;
  function bake(k) {
    if (!src) { const g = K.robots(0), fn = K.anim.pop(); g.userData.ps = 0.6; src = { g: g, fn: fn, st: K.robots.all[K.robots.all.length - 1] }; }   // the small robot; its own animation is called here only
    const g = src.g, c1 = Math.PI / 2 / 0.495; g.visible = true;   // robot 0: the working hand is fully in at these two times, with no glance aside
    const frames = [[0, null], [c1, null], [3 * c1, null], [0, SLUMP]].map(function (f) {
      src.st.pose = f[1]; src.fn(f[0]); g.updateMatrixWorld(true);
      const cur = src.st.cur, mesh = cur.lod(k), geo = mesh.geometry, P = geo.attributes.position, N = geo.attributes.normal, SI = geo.attributes.skinIndex, sk = mesh.skeleton, mb = sk.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[i]));
      const extra = []; cur.rig.traverse(function (o) { if (o.isMesh && !o.isSkinnedMesh) extra.push(o); });   // the face shield and its light
      const eg = extra.map((o) => (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone())), nb = P.count, ne = eg.reduce((a, e) => a + e.attributes.position.count, 0), pos = new Float32Array((nb + ne) * 3), nor = new Float32Array((nb + ne) * 3);
      for (let i = 0; i < nb; i++) { const m = mb[SI.getX(i)]; v.fromBufferAttribute(P, i).applyMatrix4(m).toArray(pos, i * 3); v.fromBufferAttribute(N, i).transformDirection(m).toArray(nor, i * 3); }
      let o = nb; extra.forEach(function (x, j) { const ga = eg[j], nm = new THREE.Matrix3().getNormalMatrix(x.matrixWorld); for (let i = 0; i < ga.attributes.position.count; i++, o++) { v.fromBufferAttribute(ga.attributes.position, i).applyMatrix4(x.matrixWorld).toArray(pos, o * 3); v.fromBufferAttribute(ga.attributes.normal, i).applyMatrix3(nm).normalize().toArray(nor, o * 3); } });
      const out = { pos: pos, nor: nor, nb: nb, groups: geo.groups, extra: eg.map((e) => e.attributes.position.count), mats: mesh.material.concat(extra.map((x) => x.material)) }; eg.forEach((e) => e.dispose()); return out;
    });
    src.st.pose = null; g.visible = false;
    const f0 = frames[0], G = new THREE.BufferGeometry(), diff = (a, b) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] - b[i]; return o; };
    G.setAttribute('position', new THREE.BufferAttribute(f0.pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(f0.nor, 3));
    ['L', 'R', 'S'].forEach(function (n, i) { G.setAttribute('a' + n, new THREE.BufferAttribute(diff(frames[i + 1].pos, f0.pos), 3)); G.setAttribute('n' + n, new THREE.BufferAttribute(diff(frames[i + 1].nor, f0.nor), 3)); });
    f0.groups.forEach((q) => G.addGroup(q.start, q.count, q.materialIndex)); let o = f0.nb; f0.extra.forEach(function (c, j) { G.addGroup(o, c, 2 + j); o += c; });
    const w = new THREE.InstancedBufferAttribute(new Float32Array(LINE.n * 3), 3); w.setUsage(THREE.DynamicDrawUsage); G.setAttribute('aW', w);
    const mesh = new THREE.InstancedMesh(G, f0.mats.map((m, i) => blend(m.clone(), false, i === 3)), LINE.n); mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.dyn = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.customDepthMaterial = blend(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), true);
    return mesh;
  }
  // aW: the weights of an instance (left hand in, right hand in, powered down) over the pose "hands ready"
  function blend(m, depth, light) {   // light: the light across the face goes out when the agent is powered down
    m.onBeforeCompile = function (sh) {
      sh.vertexShader = 'attribute vec3 aL; attribute vec3 aR; attribute vec3 aS; attribute vec3 aW;' + (depth ? '' : ' attribute vec3 nL; attribute vec3 nR; attribute vec3 nS;') + '\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += aL * aW.x + aR * aW.y + aS * aW.z;');
      if (!depth) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal += nL * aW.x + nR * aW.y + nS * aW.z;');
      if (light) { sh.vertexShader = 'varying float vOff;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOff = aW.z;'); sh.fragmentShader = 'varying float vOff;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 1.0 - 0.95 * vOff;'); }
    };
    m.customProgramCacheKey = function () { return 'dg-blend' + (depth ? '-depth' : light ? '-light' : ''); }; return m;
  }

  // ---- the line: one belt, the agents on both sides, the work that rides it ----
  B.dgline = function () {
    const g = new THREE.Group(), L = LINE.x1 - LINE.x0, cx = (LINE.x0 + LINE.x1) / 2, z = LINE.z; ST.root = g;
    box(g, M.paintW, cx, 2.9, z, L, 1.05, 5.2); [-2.7, 2.7].forEach((dz) => box(g, M.paintY, cx, 3.95, z + dz, L, 0.42, 0.22, { noShadow: true }));
    for (let x = LINE.x0 + 2; x <= LINE.x1 - 1; x += 9.5) [-2.2, 2.2].forEach((dz) => box(g, M.steelD, x, 0, z + dz, 0.45, 2.9, 0.45));
    const beltT = textTex(512, 64, function (x, w, h) { x.fillStyle = '#17181c'; x.fillRect(0, 0, w, h); x.strokeStyle = '#2b2d33'; x.lineWidth = 3; for (let i = 0; i < 32; i++) { x.beginPath(); x.moveTo(i * 16, 8); x.lineTo(i * 16 + 8, h / 2); x.lineTo(i * 16, h - 8); x.stroke(); } }); beltT.set(); beltT.tex.wrapS = THREE.RepeatWrapping; beltT.tex.repeat.set(L / 10, 1);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.5, 4.9), new THREE.MeshStandardMaterial({ map: beltT.tex, roughness: 0.8 })); top.rotation.x = -Math.PI / 2; top.position.set(cx, 3.98, z); top.receiveShadow = true; g.add(top);
    [[6, 0, 0, 5, 4, 5], [10.6, 0, 1.4, 3.4, 3, 3.4], [6.6, 4, 0, 3, 2.6, 3]].forEach((q) => box(g, M.cardboard, LINE.x1 + q[0], q[1], z + q[2], q[3], q[4], q[5]));   // what the line ships
    const NB = 14, boxes = new THREE.InstancedMesh(boxGeo(2, 2, 2), M.cardboard, NB); boxes.castShadow = true; boxes.receiveShadow = true; boxes.frustumCulled = false; boxes.userData.dyn = true; boxes.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(boxes);
    const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.22, 0.22), M.orangeGlow, LINE.n); lamps.frustumCulled = false; lamps.userData.dyn = true; lamps.count = 0; lamps.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(lamps);
    const slots = [], order = [], LOD = [null, null], m4 = new THREE.Matrix4(); let travel = 0, arms = null;
    for (let k = 0; k < LINE.n; k++) { const s = slot(k); slots.push({ x: s.x, z: s.z, r: s.r, a: 0, s: 0, ph: k * 1.7, sp: 0.9 + (k % 5) * 0.13, d: 0, hi: false, want: false }); }
    if (!K.robots) { arms = slots.map(function (q, k) { const a = B.r(200 + k); a.position.set(q.x, 0, q.z + (q.r ? -1.6 : 1.6)); a.rotation.y = q.r; a.userData.dyn = true; g.add(a); return a; }); }   // the comparison switch (#cine-arms)
    K.anim.push(function () {
      if (!g.visible) return; const dt = ST.dt;
      travel += dt * lerp(3.2, 0.55, ST.dry); beltT.tex.offset.x = -travel / 10;
      for (let i = 0; i < NB; i++) { const u = (i / NB + travel / (L - 3)) % 1, s = smooth(Math.min(u, 1 - u) / 0.025); m4.makeScale(s, s, s).setPosition(LINE.x0 + 1.5 + u * (L - 3), 4.0 + 1.0 * s, z + (i % 3 - 1) * 0.4); boxes.setMatrixAt(i, m4); } boxes.instanceMatrix.needsUpdate = true;
      const cp = K.camPos, near = K.robotNear != null ? K.robotNear : K.quality === 'low' ? 0 : 46, fk = (K.camFov || 36) / 36, cap = K.quality === 'high' ? 10 : 6, rate = 1 - 0.55 * ST.dry; let nlamp = 0; order.length = 0;
      slots.forEach(function (q, k) {
        const on = k < ST.count ? 1 : 0, sl = sinks(k) ? ST.dry : 0;
        if (reduced) { q.a = on; q.s = sl; } else { q.a = damp(q.a, on, 5, dt); q.s = damp(q.s, sl, 4, dt); q.ph += dt * q.sp * rate * (1 - q.s); }
        if (arms) { const a = arms[k]; a.visible = q.a > 0.01; a.scale.set(q.a, q.a * (1 - 0.42 * q.s), q.a); return; }
        if (q.a < 0.01) { q.hi = false; return; }
        q.d = cp ? Math.hypot(q.x - cp.x, 3 - cp.y, q.z - cp.z) * fk : 1e3; q.want = q.d < (q.hi ? near * 1.12 : near); order.push(q);
        if (q.s > 0.04) { const p = 0.75 + 0.25 * Math.sin(ST.last * 3 + k); m4.makeScale(q.s * q.a * p, q.s * q.a, q.s * q.a).setPosition(q.x, 5.5, q.z); lamps.setMatrixAt(nlamp++, m4); }
      });
      lamps.count = nlamp; lamps.visible = nlamp > 0; lamps.instanceMatrix.needsUpdate = true; if (arms) return;
      // levels of detail: the nearest agents carry the full mesh (never more than `cap`, none on the low quality level), every other one the light mesh
      order.sort((a, b) => a.d - b.d); let n0 = 0, n1 = 0; order.forEach(function (q, i) { q.hi = q.want && i < cap; if (q.hi) n0++; else n1++; });
      if (n0 && !LOD[0]) g.add(LOD[0] = bake(0)); if (n1 && !LOD[1]) g.add(LOD[1] = bake(1)); n0 = n1 = 0;
      order.forEach(function (q) {
        const mesh = LOD[q.hi ? 0 : 1], i = q.hi ? n0++ : n1++, c = q.ph * 0.55, kl = Math.pow(Math.max(0, Math.sin(c)), 1.4), kr = Math.pow(Math.max(0, -Math.sin(c)), 1.4), w = mesh.geometry.attributes.aW.array;
        m4.makeRotationY(q.r).scale(v.set(q.a, q.a, q.a)).setPosition(q.x, 0, q.z); mesh.setMatrixAt(i, m4); w[i * 3] = kl * (1 - q.s); w[i * 3 + 1] = kr * (1 - q.s); w[i * 3 + 2] = q.s;
      });
      [n0, n1].forEach(function (n, k) { const mesh = LOD[k]; if (!mesh) return; mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; mesh.geometry.attributes.aW.needsUpdate = true; });
      ST.near = n0; ST.far = n1;
    });
    return g;
  };

  // ---- the board of the gauges: the slide's counter and its three bars, in the language of the deck ----
  const FIT = (x, text, px, wt, max) => { x.font = wt + ' ' + px + 'px ' + FONT; const w = x.measureText(text).width; if (w > max) x.font = wt + ' ' + Math.floor(px * max / w) + 'px ' + FONT; };
  function bar(x, bx, by, bw, bh, lv, short) {
    const low = lv < 0.3, out = lv < 0.16;   // the slide's thresholds: low, then out
    x.fillStyle = low ? '#e87432' : '#7fe3ff'; x.fillRect(bx + 5, by + 5, (bw - 10) * lv, bh - 10); x.strokeStyle = low ? '#e87432' : '#cfd6e6'; x.lineWidth = Math.max(3, bh * 0.08); x.strokeRect(bx, by, bw, bh);
    if (out && short) { x.fillStyle = '#ff9d5c'; x.textAlign = 'right'; FIT(x, short, bh * 0.62, 750, bw * 0.6); x.fillText(short, bx + bw - bh * 0.3, by + bh / 2 + 2); x.textAlign = 'left'; }
  }
  B.dgboard = function () {
    const g = new THREE.Group(), W = 38, H = 15.2, y0 = 9.4, T = DG.board;
    box(g, M.steelD, 0, y0 - 0.4, -0.36, W + 1, H + 0.8, 0.5); [-14, 14].forEach((x) => box(g, M.steelD, x, 0, -0.36, 0.8, y0 - 0.4, 0.6)); box(g, M.orangeGlow, 0, y0 - 0.62, 0.02, W + 1, 0.12, 0.12, { noShadow: true });
    const mat = M.screenMat(1400, 560, function (x, w, h) {
      const L = lang(); x.fillStyle = '#0c0f1c'; x.fillRect(0, 0, w, h); x.textBaseline = 'middle'; x.textAlign = 'left';
      x.fillStyle = '#fff3e2'; FIT(x, T.title[L], 54, 650, w - 110); x.fillText(T.title[L], 54, 72); x.fillStyle = 'rgba(255,255,255,.28)'; x.fillRect(54, 122, w - 108, 3);
      x.fillStyle = '#fff'; x.font = '750 230px ' + FONT; const n = String(ST.count); x.fillText(n, 50, 322); const cw = x.measureText(n).width; x.font = '560 66px ' + FONT; x.fillText(T.agents[L], 50 + cw + 22, 372);
      T.gauges.forEach(function (gk, i) { const y = 210 + i * 104; x.fillStyle = '#fff3e2'; FIT(x, gk[L], 60, 620, 250); x.fillText(gk[L], 640, y + 2); bar(x, 910, y - 34, 436, 68, ST.lev[i], T.short[L].toUpperCase()); });
      x.fillStyle = 'rgba(255,255,255,.72)'; x.textAlign = 'right'; x.font = '500 32px ' + FONT; x.fillText(T.note[L], 1346, 512);
    }, 1.5);
    M.plane(g, mat, 0, y0 + H / 2, 0, W, H); let last = '';
    K.anim.push(function () { if (!g.visible) return; const key = lang() + ST.count + ST.lev.map((l) => Math.round(l * 260)).join(); if (key !== last) { last = key; mat.userData.t.set(); } });
    return g;
  };

  // ---- the conductor on its podium: it hands the work out to the line ----
  B.dgcond = function () {
    const g = new THREE.Group(); M.sh(cyl(g, M.steelD, 0, 0, 0, 3.4, 1.3, 28)); cyl(g, M.paintY, 0, 1.3, 0, 3.4, 0.07, 28); M.sh(box(g, M.paintW, 0, 1.3, 2.7, 3.4, 3.1, 0.8));
    const r = B.r(77); r.userData.ps = 1; r.userData.dyn = true; r.position.y = 1.3; g.add(r);   // the tall robot
    K.anim.push(function (t) { if (g.visible) r.rotation.y = Math.sin(t * 0.8) * 0.35; });
    return g;
  };

  // ---- the control desk of the developer: one screen per gauge ----
  B.dgdesk = function () {
    const g = new THREE.Group(), T = DG.board; M.sh(box(g, M.paintW, 0, 2.8, 0, 12, 0.5, 4)); [[-5.5, -1.7], [5.5, -1.7], [-5.5, 1.7], [5.5, 1.7]].forEach((q) => box(g, M.steelD, q[0], 0, q[1], 0.35, 2.8, 0.35));
    const mat = M.screenMat(768, 200, function (x, w, h) {
      const L = lang(); x.fillStyle = '#0c0f1c'; x.fillRect(0, 0, w, h); x.textBaseline = 'middle'; x.textAlign = 'left';
      T.gauges.forEach(function (gk, i) { const x0 = i * 256; x.fillStyle = '#fff3e2'; FIT(x, gk[L], 46, 620, 216); x.fillText(gk[L], x0 + 20, 56); bar(x, x0 + 20, 104, 216, 62, ST.lev[i], T.short[L].toUpperCase()); });
    }, 1.5);
    [-3.9, 0, 3.9].forEach(function (x, i) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.65), mat), uv = p.geometry.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / 3);
      p.position.set(x, 5.1, -1.2); p.rotation.x = -0.12; g.add(p); const b = box(g, M.steelD, x, 3.72, -1.32, 3.6, 2.8, 0.18); b.rotation.x = -0.12; box(g, M.steelD, x, 3.3, -1.3, 0.3, 0.6, 0.3, { noShadow: true });
    });
    let last = ''; K.anim.push(function () { if (!g.visible) return; const key = lang() + ST.lev.map((l) => Math.round(l * 130)).join(); if (key !== last) { last = key; mat.userData.t.set(); } });
    return g;
  };

  // where the avatar cannot walk while this view is on: the line and its agents, the podium, the desk
  K.blocked = function (parts, x, z) {
    const p = parts.dgline; if (!p || p.o < 0.5) return false;
    if (x > LINE.x0 - 2 && x < LINE.x1 + 14 && Math.abs(z - LINE.z) < LINE.off + 2.6) return true;
    const c = DG.layout.parts.dgcond.p, d = DG.layout.parts.dgdesk, cs = Math.cos(d.r), sn = Math.sin(d.r), dx = x - d.p[0], dz = z - d.p[2];
    return Math.hypot(x - c[0], z - c[2]) < 4.6 || (Math.abs(dx * cs - dz * sn) < 7.2 && Math.abs(dx * sn + dz * cs) < 3.2);
  };
}
