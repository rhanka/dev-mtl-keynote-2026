// The 3D scenes under the open shed for slides/delegation (`manage`, `dry`) and slides/decision (`blind`, `decide`,
// `count`, `build`): same shed, same materials, same humanoid robots (src/42-robots.js), same guided camera and dive
// transitions (src/80-main.js).
// Texts, counts, figures, subtitles and gauge levels come from the slides' own sources (DELEGATION, written at build
// time by tools/extract-delegation.mjs); positions, cameras and narration words are in data/delegation.json.
// Many robots, few draw calls: the agents of the belt are two instanced meshes (full and light LOD) blending four
// poses baked once from one robot skeleton in the vertex shader. No skeleton at run time.
const DG = (typeof DELEGATION !== 'undefined' && DELEGATION) || null;
if (DG) { LAYOUT.views[DG.view] = DG.layout; for (const k in DG.scenes) LAYOUT.views[k] = DG.scenes[k]; }

function makeDelegation(K, B, M) {   // K: the factory kit, B: its builders, M: its surfaces and helpers
  if (!DG) return;
  PRESETS[DG.view] = DG.layout.stand; for (const k in DG.scenes) PRESETS[k] = DG.scenes[k].stand;
  const reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), lang = () => (K.lang === 'en' ? 'en' : 'fr');
  const LINE = { x0: -30, x1: 50, z: -6, n: DG.counts[DG.counts.length - 1], step: 4, off: 4.5 }, RAMP = 5.3, WAIT = 0.8;
  const slot = (k) => { const side = k % 2, j = k >> 1; return { x: LINE.x0 + 2 + j * LINE.step, z: LINE.z + (side ? LINE.off : -LINE.off), r: side ? Math.PI : 0 }; };
  const sinks = (k) => k % 3 === 1 || k % 7 === 2;   // agents that sink when gauges run dry (slides/delegation/src/factory.js)
  // ---- shared state for the belt scenes & interactive sub-step of `decision/decide` ----
  const ST = { root: null, bRoot: null, on: false, isDry: false, mDry: null, mRun: null, t0: 0, last: 0, dt: 0, u: 0, count: DG.manage, lev: DG.levels[0].slice(), dry: 0, stall: -1, stallK: 0, near: 0, far: 0, decSub: 0 };
  const marker = (key) => function () { const g = new THREE.Group(); g.userData.dyn = true; ST[key] = g; return g; }; B.dgdry = marker('mDry'); B.dgrun = marker('mRun');
  K.setSub = function (n) { ST.decSub = +n || 0; };
  K.anim.push(function (t) {
    const lineVis = !!(ST.root && ST.root.visible), bVis = !!(ST.bRoot && ST.bRoot.visible);
    if (!lineVis && !bVis) { ST.on = ST.isDry = false; ST.near = ST.far = 0; return; }
    const dry = lineVis && !!(ST.mDry && ST.mDry.visible), run = !!(ST.mRun && ST.mRun.visible);
    if (!ST.on) { ST.on = true; ST.last = t; } if (dry && !ST.isDry) ST.t0 = t; ST.isDry = dry;
    ST.dt = clamp(t - ST.last, 0, 0.1); ST.last = t;
    const n = DG.counts.length - 1, u = !dry ? 0 : reduced ? 1 : clamp((t - ST.t0 - WAIT) / RAMP, 0, 1); ST.u = u; ST.count = dry ? DG.counts[Math.min(n, Math.floor(u * n + 1e-6))] : DG.manage;
    for (let i = 0; i < 3; i++) ST.lev[i] = lerp(DG.levels[0][i], DG.levels[1][i], u); ST.dry = dry ? 1 - Math.min(ST.lev[0], ST.lev[1], ST.lev[2]) : 0;
    const c = Math.floor(t / 6.5), su = t - c * 6.5; ST.stall = run && !reduced ? 3 + (c * 5) % 7 : -1; ST.stallK = su > 1.2 && su < 4.2 ? Math.min(1, (su - 1.2) / 0.5, (4.2 - su) / 0.4) : 0;
  });
  if (K.robots) { const stats = K.robots.stats; K.robots.stats = function () { const s = stats(); s.near += ST.near; s.far += ST.far; s.swarm = ST.near + ST.far; return s; }; }

  // ---- the four poses, baked once per LOD from one hidden robot ----
  const SLUMP = { lean: 0.82, knee: 0.3, yaw: 0, arm: [-0.55, 0.05, 0, 0.05], wrist: 0, roll: 0 }, v = V3(0, 0, 0);
  let src = null; const BAKED = [null, null];
  function bakeData(k) {
    if (BAKED[k]) return BAKED[k];
    if (!src) { const g = K.robots(0), fn = K.anim.pop(); g.userData.ps = 0.6; src = { g: g, fn: fn, st: K.robots.all[K.robots.all.length - 1] }; }
    const g = src.g, c1 = Math.PI / 2 / 0.495; g.visible = true;
    const frames = [[0, null], [c1, null], [3 * c1, null], [0, SLUMP]].map(function (f) {
      src.st.pose = f[1]; src.fn(f[0]); g.updateMatrixWorld(true);
      const cur = src.st.cur, mesh = cur.lod(k), geo = mesh.geometry, P = geo.attributes.position, N = geo.attributes.normal, SI = geo.attributes.skinIndex, sk = mesh.skeleton, mb = sk.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[i]));
      const extra = []; cur.rig.traverse(function (o) { if (o.isMesh && !o.isSkinnedMesh) extra.push(o); });
      const eg = extra.map((o) => (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone())), nb = P.count, ne = eg.reduce((a, e) => a + e.attributes.position.count, 0), pos = new Float32Array((nb + ne) * 3), nor = new Float32Array((nb + ne) * 3);
      for (let i = 0; i < nb; i++) { const m = mb[SI.getX(i)]; v.fromBufferAttribute(P, i).applyMatrix4(m).toArray(pos, i * 3); v.fromBufferAttribute(N, i).transformDirection(m).toArray(nor, i * 3); }
      let o = nb; extra.forEach(function (x, j) { const ga = eg[j], nm = new THREE.Matrix3().getNormalMatrix(x.matrixWorld); for (let i = 0; i < ga.attributes.position.count; i++, o++) { v.fromBufferAttribute(ga.attributes.position, i).applyMatrix4(x.matrixWorld).toArray(pos, o * 3); v.fromBufferAttribute(ga.attributes.normal, i).applyMatrix3(nm).normalize().toArray(nor, o * 3); } });
      const out = { pos: pos, nor: nor, nb: nb, groups: geo.groups, extra: eg.map((e) => e.attributes.position.count), mats: mesh.material.concat(extra.map((x) => x.material)) }; eg.forEach((e) => e.dispose()); return out;
    });
    src.st.pose = null; g.visible = false;
    return (BAKED[k] = frames);
  }
  function bake(k, cap) {
    const frames = bakeData(k), f0 = frames[0], G = new THREE.BufferGeometry(), diff = (a, b) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] - b[i]; return o; };
    G.setAttribute('position', new THREE.BufferAttribute(f0.pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(f0.nor, 3));
    ['L', 'R', 'S'].forEach(function (n, i) { G.setAttribute('a' + n, new THREE.BufferAttribute(diff(frames[i + 1].pos, f0.pos), 3)); G.setAttribute('n' + n, new THREE.BufferAttribute(diff(frames[i + 1].nor, f0.nor), 3)); });
    f0.groups.forEach((q) => G.addGroup(q.start, q.count, q.materialIndex)); let o = f0.nb; f0.extra.forEach(function (c, j) { G.addGroup(o, c, 2 + j); o += c; });
    const w = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); w.setUsage(THREE.DynamicDrawUsage); G.setAttribute('aW', w);
    const mesh = new THREE.InstancedMesh(G, f0.mats.map((m, i) => blend(m.clone(), false, i === 3)), cap); mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.dyn = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.customDepthMaterial = blend(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), true);
    return mesh;
  }
  function blend(m, depth, light) {
    m.onBeforeCompile = function (sh) {
      sh.vertexShader = 'attribute vec3 aL; attribute vec3 aR; attribute vec3 aS; attribute vec3 aW;' + (depth ? '' : ' attribute vec3 nL; attribute vec3 nR; attribute vec3 nS;') + '\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += aL * aW.x + aR * aW.y + aS * aW.z;');
      if (!depth) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal += nL * aW.x + nR * aW.y + nS * aW.z;');
      if (light) { sh.vertexShader = 'varying float vOff;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOff = aW.z;'); sh.fragmentShader = 'varying float vOff;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 1.0 - 0.95 * vOff;'); }
    };
    m.customProgramCacheKey = function () { return 'dg-blend' + (depth ? '-depth' : light ? '-light' : ''); }; return m;
  }

  // ---- shared helper: one conveyor belt with instanced humanoid agents ----
  function makeBeltLine(cfg) {
    const g = new THREE.Group(), L = cfg.x1 - cfg.x0, cx = (cfg.x0 + cfg.x1) / 2, z = cfg.z, N = cfg.slots.length;
    box(g, M.paintW, cx, 2.9, z, L, 1.05, 5.2); [-2.7, 2.7].forEach((dz) => box(g, M.paintY, cx, 3.95, z + dz, L, 0.42, 0.22, { noShadow: true }));
    for (let x = cfg.x0 + 2; x <= cfg.x1 - 1; x += cfg.legStep || 9.5) [-2.2, 2.2].forEach((dz) => box(g, M.steelD, x, 0, z + dz, 0.45, 2.9, 0.45));
    const beltT = textTex(512, 64, function (x, w, h) { x.fillStyle = '#17181c'; x.fillRect(0, 0, w, h); x.strokeStyle = '#2b2d33'; x.lineWidth = 3; for (let i = 0; i < 32; i++) { x.beginPath(); x.moveTo(i * 16, 8); x.lineTo(i * 16 + 8, h / 2); x.lineTo(i * 16, h - 8); x.stroke(); } }); beltT.set(); beltT.tex.wrapS = THREE.RepeatWrapping; beltT.tex.repeat.set(L / 10, 1);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.5, 4.9), new THREE.MeshStandardMaterial({ map: beltT.tex, roughness: 0.8 })); top.rotation.x = -Math.PI / 2; top.position.set(cx, 3.98, z); top.receiveShadow = true; g.add(top);
    if (cfg.ship) [[6, 0, 0, 5, 4, 5], [10.6, 0, 1.4, 3.4, 3, 3.4], [6.6, 4, 0, 3, 2.6, 3]].forEach((q) => box(g, M.cardboard, cfg.x1 + q[0], q[1], z + q[2], q[3], q[4], q[5]));
    const NB = cfg.nb, boxes = new THREE.InstancedMesh(boxGeo(2, 2, 2), M.cardboard, NB); boxes.castShadow = true; boxes.receiveShadow = true; boxes.frustumCulled = false; boxes.userData.dyn = true; boxes.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(boxes);
    const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.22, 0.22), M.orangeGlow, N); lamps.frustumCulled = false; lamps.userData.dyn = true; lamps.count = 0; lamps.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(lamps);
    const slots = cfg.slots.map((s, k) => ({ x: s.x, z: s.z, r: s.r, a: 0, s: 0, ph: k * 1.7, sp: 0.9 + (k % 5) * 0.13, d: 0, hi: false, want: false })), order = [], LOD = [null, null], m4 = new THREE.Matrix4();
    let travel = 0, arms = null;
    if (!K.robots) { arms = slots.map(function (q, k) { const a = B.r(200 + cfg.seed + k); a.position.set(q.x, 0, q.z + (q.r ? -1.6 : 1.6)); a.rotation.y = q.r; a.userData.dyn = true; g.add(a); return a; }); }
    K.anim.push(function () {
      if (!g.visible) return; const dt = ST.dt, dry = cfg.useDry ? ST.dry : 0, activeN = cfg.useDry ? ST.count : N;
      travel += dt * lerp(3.2, 0.55, dry); beltT.tex.offset.x = -travel / 10;
      for (let i = 0; i < NB; i++) { const u = (i / NB + travel / (L - 3)) % 1, s = smooth(Math.min(u, 1 - u) / 0.025); m4.makeScale(s, s, s).setPosition(cfg.x0 + 1.5 + u * (L - 3), 4.0 + 1.0 * s, z + (i % 3 - 1) * 0.4); boxes.setMatrixAt(i, m4); } boxes.instanceMatrix.needsUpdate = true;
      const cp = K.camPos, near = K.robotNear != null ? K.robotNear : K.quality === 'low' ? 0 : 46, fk = (K.camFov || 36) / 36, cap = K.quality === 'high' ? 10 : 6, rate = 1 - 0.55 * dry; let nlamp = 0; order.length = 0;
      slots.forEach(function (q, k) {
        const on = k < activeN ? 1 : 0, sl = k === ST.stall ? ST.stallK : (cfg.useDry && sinks(k)) ? dry : 0;
        if (reduced) { q.a = on; q.s = sl; } else { q.a = damp(q.a, on, 5, dt); q.s = damp(q.s, sl, 4, dt); q.ph += dt * q.sp * rate * (1 - q.s); }
        if (arms) { const a = arms[k]; a.visible = q.a > 0.01; a.scale.set(q.a, q.a * (1 - 0.42 * q.s), q.a); return; }
        if (q.a < 0.01) { q.hi = false; return; }
        q.d = cp ? Math.hypot(q.x - cp.x, 3 - cp.y, q.z - cp.z) * fk : 1e3; q.want = q.d < (q.hi ? near * 1.12 : near); order.push(q);
        if (q.s > 0.04) { const p = 0.75 + 0.25 * Math.sin(ST.last * 3 + k); m4.makeScale(q.s * q.a * p, q.s * q.a, q.s * q.a).setPosition(q.x, 5.5, q.z); lamps.setMatrixAt(nlamp++, m4); }
      });
      lamps.count = nlamp; lamps.visible = nlamp > 0; lamps.instanceMatrix.needsUpdate = true; if (arms) return;
      order.sort((a, b) => a.d - b.d); let n0 = 0, n1 = 0; order.forEach(function (q, i) { q.hi = q.want && i < cap; if (q.hi) n0++; else n1++; });
      if (n0 && !LOD[0]) g.add(LOD[0] = bake(0, N)); if (n1 && !LOD[1]) g.add(LOD[1] = bake(1, N)); n0 = n1 = 0;
      order.forEach(function (q) {
        const mesh = LOD[q.hi ? 0 : 1], i = q.hi ? n0++ : n1++, c = q.ph * 0.55, kl = Math.pow(Math.max(0, Math.sin(c)), 1.4), kr = Math.pow(Math.max(0, -Math.sin(c)), 1.4), w = mesh.geometry.attributes.aW.array;
        m4.makeRotationY(q.r).scale(v.set(q.a, q.a, q.a)).setPosition(q.x, 0, q.z); mesh.setMatrixAt(i, m4); w[i * 3] = kl * (1 - q.s); w[i * 3 + 1] = kr * (1 - q.s); w[i * 3 + 2] = q.s;
      });
      [n0, n1].forEach(function (n, k) { const mesh = LOD[k]; if (!mesh) return; mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; mesh.geometry.attributes.aW.needsUpdate = true; });
      ST.near = n0; ST.far = n1;
    });
    return g;
  }

  // ---- delegation line (`manage` & `dry`): 80 u belt, up to 40 agents ----
  B.dgline = function () {
    const sl = []; for (let k = 0; k < LINE.n; k++) sl.push(slot(k));
    const g = makeBeltLine({ x0: LINE.x0, x1: LINE.x1, z: LINE.z, nb: 14, ship: true, useDry: true, slots: sl, seed: 0 });
    ST.root = g; return g;
  };
  // ---- decision/build line: 49 u belt matching slides/decision/src/scene.js (dx = -95), 12 agents ----
  const BST = [-17, -10, -3, 4, 11, 22];
  B.dgbuildline = function () {
    const sl = []; for (let k = 0; k < 12; k++) { const side = k % 2; sl.push({ x: BST[k >> 1], z: -4 + (side ? 5.0 : -5.0), r: side ? Math.PI : 0 }); }
    const g = makeBeltLine({ x0: -22, x1: 27, z: -4, nb: 6, legStep: 9.2, ship: false, useDry: false, slots: sl, seed: 50 });
    ST.bRoot = g; return g;
  };

  // ---- canvas typography helpers ----
  const FIT = (x, text, px, wt, max) => { x.font = wt + ' ' + px + 'px ' + FONT; const w = x.measureText(text).width; if (w > max) x.font = wt + ' ' + Math.floor(px * max / w) + 'px ' + FONT; };
  function wrapLines(x, text, maxW, maxLines) {
    const out = [], paras = String(text || '').split('\n');
    for (let p = 0; p < paras.length; p++) {
      const words = paras[p].trim().split(/\s+/).filter(Boolean);
      if (!words.length) { out.push(''); continue; }
      let line = words[0];
      for (let i = 1; i < words.length; i++) {
        const test = line + ' ' + words[i];
        if (x.measureText(test).width <= maxW) line = test;
        else { out.push(line); line = words[i]; if (maxLines && out.length >= maxLines) return out; }
      }
      out.push(line); if (maxLines && out.length >= maxLines) return out;
    }
    return out;
  }
  function bar(x, bx, by, bw, bh, lv, short) {
    const low = lv < 0.3, out = lv < 0.16;
    x.fillStyle = low ? '#e87432' : '#7fe3ff'; x.fillRect(bx + 5, by + 5, (bw - 10) * lv, bh - 10); x.strokeStyle = low ? '#e87432' : '#cfd6e6'; x.lineWidth = Math.max(3, bh * 0.08); x.strokeRect(bx, by, bw, bh);
    if (out && short) { x.fillStyle = '#ff9d5c'; x.textAlign = 'right'; FIT(x, short, bh * 0.62, 750, bw * 0.6); x.fillText(short, bx + bw - bh * 0.3, by + bh / 2 + 2); x.textAlign = 'left'; }
  }

  // ---- the board of the gauges (`manage` & `dry`) ----
  B.dgboard = function () {
    const g = new THREE.Group(), W = 38, H = 15.2, y0 = 9.4, T = DG.board;
    box(g, M.steelD, 0, y0 - 0.4, -0.36, W + 1, H + 0.8, 0.5); [-14, 14].forEach((x) => box(g, M.steelD, x, 0, -0.36, 0.8, y0 - 0.4, 0.6)); box(g, M.orangeGlow, 0, y0 - 0.62, 0.02, W + 1, 0.12, 0.12, { noShadow: true });
    const mat = M.screenMat(1400, 560, function (x, w, h) {
      const L = lang(); x.fillStyle = '#0c0f1c'; x.fillRect(0, 0, w, h); x.textBaseline = 'middle'; x.textAlign = 'left';
      const tt = (ST.isDry ? T.title : T.title0)[L]; x.fillStyle = '#fff3e2'; FIT(x, tt, 54, 650, w - 110); x.fillText(tt, 54, 72); x.fillStyle = 'rgba(255,255,255,.28)'; x.fillRect(54, 122, w - 108, 3);
      x.fillStyle = '#fff'; x.font = '750 230px ' + FONT; const n = String(ST.count); x.fillText(n, 50, 322); const cw = x.measureText(n).width; x.font = '560 66px ' + FONT; x.fillText(T.agents[L], 50 + cw + 22, 372);
      T.gauges.forEach(function (gk, i) { const y = 210 + i * 104; x.fillStyle = '#fff3e2'; FIT(x, gk[L], 60, 620, 250); x.fillText(gk[L], 640, y + 2); bar(x, 910, y - 34, 436, 68, ST.lev[i], T.short[L].toUpperCase()); });
      x.fillStyle = 'rgba(255,255,255,.72)'; x.textAlign = 'right'; x.font = '500 32px ' + FONT; x.fillText(T.note[L], 1346, 512);
    }, 1.5);
    M.plane(g, mat, 0, y0 + H / 2, 0, W, H); let last = '';
    K.anim.push(function () { if (!g.visible) return; const key = lang() + ST.isDry + ST.count + ST.lev.map((l) => Math.round(l * 260)).join(); if (key !== last) { last = key; mat.userData.t.set(); } });
    return g;
  };

  // ---- conductor on its podium (`manage`, `dry`, `build`) ----
  B.dgcond = function () {
    const g = new THREE.Group(); M.sh(cyl(g, M.steelD, 0, 0, 0, 3.4, 1.3, 28)); cyl(g, M.paintY, 0, 1.3, 0, 3.4, 0.07, 28); M.sh(box(g, M.paintW, 0, 1.3, 2.7, 3.4, 3.1, 0.8));
    const r = B.r(77); r.userData.ps = 1; r.userData.dyn = true; r.position.y = 1.3; g.add(r);
    K.anim.push(function (t) { r.visible = g.visible; if (g.visible) r.rotation.y = Math.sin(t * 0.8) * 0.35; });
    return g;
  };

  // ---- control desk of the developer (`manage`, `dry`) ----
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

  // ---- behind the conductor (`manage`, `dry`, `build`): knowledge board, specification, plan ----
  B.dgknow = function () {
    const g = new THREE.Group(), W = 17, H = 9.6, y0 = 3; box(g, M.steelD, 0, y0 - 0.3, -0.3, W + 0.7, H + 0.6, 0.4); [-6, 6].forEach((x) => box(g, M.steelD, x, 0, -0.3, 0.6, y0 - 0.3, 0.6));
    const N = [[150, 120], [470, 150], [820, 110], [240, 400], [600, 420], [880, 330]], E = [[0, 1], [1, 2], [3, 1], [4, 3], [4, 5], [5, 2], [0, 3]];
    M.plane(g, M.screenMat(1024, 578, function (x, w, h) {
      x.fillStyle = '#0c0f1c'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(207,214,230,.8)'; x.lineWidth = 5; E.forEach(function (e) { x.beginPath(); x.moveTo(N[e[0]][0], N[e[0]][1]); x.lineTo(N[e[1]][0], N[e[1]][1]); x.stroke(); });
      N.forEach(function (n, i) { x.fillStyle = i === 4 ? '#e87432' : '#fff3e2'; x.beginPath(); x.roundRect(n[0] - 62, n[1] - 22, 124, 44, 22); x.fill(); });
    }, 1.2), 0, y0 + H / 2, 0, W, H);
    return g;
  };
  B.dgsheet = function (i) {
    const g = new THREE.Group(), W = 5.4, H = 7.4, y0 = 2.6; M.sh(box(g, M.paintW, 0, y0, 0, W, H, 0.25)); [-1.9, 1.9].forEach((x) => box(g, M.steelD, x, 0, -0.1, 0.3, y0, 0.3));
    box(g, M.steelD, -0.6, y0 + H - 1.2, 0.14, 2.8, 0.3, 0.04, { noShadow: true });
    for (let n = 0; n < 5; n++) { const y = y0 + H - 2.3 - n * 0.9; if (i) box(g, n < 2 ? M.orangeGlow : M.steelD, -1.95, y - 0.16, 0.14, 0.5, 0.5, 0.04, { noShadow: true }); box(g, M.steelD, i ? 0.5 : 0, y, 0.14, i ? 3.2 : 4.2 - (n % 2) * 0.9, 0.16, 0.04, { noShadow: true }); }
    box(g, M.orangeGlow, 1.6, y0 + 0.5, 0.16, 1.1, 1.1, 0.06, { noShadow: true });
    return g;
  };
  B.dggate = function () {
    const g = new THREE.Group(); [-3.7, 3.7].forEach((z) => M.sh(box(g, M.steelD, 0, 0, z, 0.6, 7.6, 0.6))); M.sh(box(g, M.steelD, 0, 7.6, 0, 0.8, 0.6, 8)); box(g, M.orangeGlow, 0, 7.42, 0, 0.3, 0.18, 6.8, { noShadow: true });
    return g;
  };
  B.dgship = function () { const g = new THREE.Group(); [[0, 0, 0, 5, 4, 5], [4.6, 0, 1.4, 3.4, 3, 3.4], [0.6, 4, 0, 3, 2.6, 3]].forEach((q) => M.sh(box(g, M.cardboard, q[0], q[1], q[2], q[3], q[4], q[5]))); return g; };

  // ========================================================================================================
  // Decision chapters 41-43 (`blind`, `decide`, `count`), under the same open shed (same light weight as `build`)
  // ========================================================================================================
  const DC = DG.decision || null;
  const dTerm = (k) => (DC && DC.terms[k] ? (DC.terms[k][lang()] || DC.terms[k].fr) : k);

  // ---- humanoid agent shared by `blind` and `decide` (glides between the two chapters) ----
  B.dcagent = function () {
    const g = new THREE.Group(); M.sh(cyl(g, M.steelD, 0, 0, 0, 1.5, 0.28, 22));
    const r = B.r(81); r.userData.ps = 1; r.userData.dyn = true; r.position.y = 0.28; g.add(r);
    K.anim.push(function () { r.visible = g.visible; });
    return g;
  };

  // ---- 41 `decision/blind`: cinema screen on the left (local muted clip + FR/EN subtitles, poster/folder fallback) ----
  B.dcclip = function () {
    const g = new THREE.Group(), W = 24.8, H = 10.1, y0 = 2.6;
    M.sh(box(g, M.steelD, 0, y0 - 0.4, -0.35, W + 1.0, H + 0.8, 0.52));
    [-9.5, 9.5].forEach((x) => M.sh(box(g, M.steelD, x, 0, -0.35, 0.7, y0 - 0.4, 0.6)));
    box(g, M.orangeGlow, 0, y0 - 0.62, 0.02, W + 1.0, 0.12, 0.12, { noShadow: true });
    const clip = DC && DC.clip, subs = (DC && DC.subs) || {};
    let vid = null, poster = null, booted = false, lastDraw = 0;
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 420;
    const cx = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const mat = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.28, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.25 });
    M.plane(g, mat, 0, y0 + H / 2, 0, W, H);
    function drawScreen() {
      const w = cv.width, h = cv.height, L = lang();
      cx.fillStyle = '#0c0f1c'; cx.fillRect(0, 0, w, h);
      const hasVid = vid && vid.readyState >= 2 && vid.videoWidth > 0;
      if (hasVid) { cx.drawImage(vid, 0, 0, w, h); }
      else if (poster && poster.complete && poster.naturalWidth > 0) { cx.drawImage(poster, 0, 0, w, h); }
      else { // fallback when media files are absent
        cx.fillStyle = '#141a2e'; cx.fillRect(0, 0, w, h);
        [360, 664].forEach(function (px, i) { cx.fillStyle = '#233252'; cx.fillRect(px - 80, 95, 160, 200); cx.strokeStyle = i === 0 ? '#e87432' : '#7fe3ff'; cx.lineWidth = 6; cx.strokeRect(px - 80, 95, 160, 200); cx.fillStyle = '#fff'; cx.font = '750 110px ' + FONT; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(i ? 'B' : 'A', px, 195); });
        cx.fillStyle = 'rgba(255,255,255,.85)'; cx.font = '600 32px ' + FONT; cx.textAlign = 'center'; cx.fillText(dTerm('gag.closed'), w / 2, 340);
      }
      // subtitles synchronized with the video clock
      const t = hasVid ? Math.max(0, vid.currentTime - (clip ? clip.start : 0)) : 7.0;
      const list = subs[L] || subs.fr || []; let line = '';
      for (let i = 0; i < list.length; i++) if (t >= list[i].a && t < list[i].b) { line = list[i].t; break; }
      if (line) {
        const ls = line.split('\n'); cx.font = '650 30px ' + FONT; cx.textAlign = 'center'; cx.textBaseline = 'middle';
        const mw = Math.max.apply(null, ls.map((s) => cx.measureText(s).width)) + 44, bh = ls.length * 38 + 20, by = h - bh - 16;
        cx.fillStyle = 'rgba(8,10,22,.82)'; cx.beginPath(); cx.roundRect((w - mw) / 2, by, mw, bh, 10); cx.fill();
        cx.fillStyle = '#fff'; ls.forEach((s, i) => cx.fillText(s, w / 2, by + 29 + i * 38));
      }
      cx.fillStyle = 'rgba(8,10,22,.62)'; cx.fillRect(0, 0, w, 34);
      cx.fillStyle = 'rgba(255,255,255,.72)'; cx.font = '500 18px ' + FONT; cx.textAlign = 'right'; cx.textBaseline = 'middle'; cx.fillText(dTerm('gag.clipcredit'), w - 16, 17);
      tex.needsUpdate = true;
    }
    drawScreen();
    K.anim.push(function (t) {
      if (!g.visible) { if (vid && !vid.paused) vid.pause(); return; }
      if (!booted && clip) {
        booted = true;
        if (clip.poster) { poster = new Image(); poster.onload = drawScreen; poster.src = clip.poster; }
        if (clip.src && !reduced) {
          vid = document.createElement('video'); vid.muted = true; vid.defaultMuted = true; vid.loop = true; vid.playsInline = true; vid.preload = 'auto';
          vid.addEventListener('loadeddata', function () { drawScreen(); });
          vid.src = clip.src;
        }
      }
      if (vid && !reduced && vid.paused && vid.readyState >= 2) { const p = vid.play(); if (p && p.catch) p.catch(function () {}); }
      if (t - lastDraw > 0.045) { lastDraw = t; drawScreen(); }
    });
    return g;
  };

  // ---- 41 `decision/blind`: A/B easels, orange tick, 3 produced boxes tossed into the bin (same 13.6 s cycle) ----
  B.dcblind = function () {
    const g = new THREE.Group();
    function easel(ch, x, z) {
      const eg = new THREE.Group(); eg.position.set(x, 6.0, z); eg.userData.dyn = true;
      strut(eg, M.steelD, [-0.9, -1.9, -0.15], [-1.5, -6.0, 0.55], 0.12); strut(eg, M.steelD, [0.9, -1.9, -0.15], [1.5, -6.0, 0.55], 0.12); strut(eg, M.steelD, [0, -1.9, -0.25], [0, -6.0, -1.2], 0.12);
      M.sh(box(eg, M.steelD, 0, -2.05, -0.14, 3.4, 4.1, 0.22));
      const m = M.screenMat(256, 320, function (x2, w, h) {
        x2.fillStyle = '#0f162b'; x2.fillRect(0, 0, w, h); x2.strokeStyle = ch === 'A' ? '#ff9d5c' : '#9fe6ff'; x2.lineWidth = 8; x2.strokeRect(10, 10, w - 20, h - 20);
        x2.fillStyle = '#ffffff'; x2.font = '750 185px ' + FONT; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText(ch, w / 2, h * 0.46);
        x2.fillStyle = 'rgba(207,214,230,.45)'; x2.fillRect(46, h * 0.78, w - 92, 10); x2.fillRect(66, h * 0.85, w - 132, 8);
      }, 1.3);
      M.plane(eg, m, 0, 0, 0.02, 3.1, 3.85);
      g.add(eg); return eg;
    }
    const ea = easel('A', 9.6, 2), eb = easel('B', 13.6, 2);
    // orange checkmark on easel A
    const tick = new THREE.Group(); tick.position.set(10.9, 8.1, 2.25); tick.userData.dyn = true;
    strut(tick, M.orangeGlow, [-0.65, 0.05, 0], [-0.15, -0.52, 0], 0.14); strut(tick, M.orangeGlow, [-0.15, -0.52, 0], [0.75, 0.65, 0], 0.14);
    g.add(tick);
    // 3 boxes stacked in front of A, then tossed into the bin
    const STACK = [[8.65, 0.9, 5.4], [10.55, 0.9, 5.4], [9.6, 2.7, 5.4]], BIN = [25.2, 2.4, 2], MADE = [4.2, 5.4, 6.6], GONE = [10.4, 9.7, 9.0], TP = 13.6, FLY = 1.5;
    const boxes = STACK.map(function () {
      const b = M.sh(new THREE.Mesh(boxGeo(1.8, 1.8, 1.8), M.cardboard)); b.userData.dyn = true; g.add(b); return b;
    });
    // industrial bin on the right + 2 discarded boxes beside it
    const bin = new THREE.Group(); bin.position.set(25.2, 0, 2);
    const body = M.sh(new THREE.Mesh(new THREE.CylinderGeometry(2.05, 1.65, 3.0, 16, 1, true), M.steelD)); body.position.y = 1.5; body.material = M.steelD.clone(); body.material.side = THREE.DoubleSide; bin.add(body);
    cyl(bin, M.steelD, 0, 0, 0, 1.65, 0.25, 16);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.12, 8, 22), M.orangeGlow); rim.rotation.x = Math.PI / 2; rim.position.y = 3.0; bin.add(rim);
    M.sh(box(bin, M.cardboard, -2.9, 0, 1.2, 1.5, 1.5, 1.5, { ry: 0.35 })); M.sh(box(bin, M.cardboard, 2.7, 0, 1.6, 1.3, 1.3, 1.3, { ry: -0.5 }));
    g.add(bin);
    const pulse = (u, a, d) => Math.sin(clamp((u - a) / d, 0, 1) * Math.PI);
    K.anim.push(function (t) {
      if (!g.visible) return;
      const u = reduced ? 8.4 : t % TP, sel = smooth((u - 2.7) / 0.4) * (1 - smooth((u - 12.2) / 0.6));
      const onA = Math.max(pulse(u, 0.2, 1) * 0.6, sel), onB = pulse(u, 1.2, 1) * 0.6;
      ea.scale.setScalar(1 + onA * 0.08); ea.rotation.z = onA * 0.05;
      eb.scale.setScalar(1 + onB * 0.08); eb.rotation.z = -onB * 0.05;
      tick.scale.setScalar(Math.max(0.001, sel)); tick.visible = sel > 0.01;
      for (let i = 0; i < 3; i++) {
        const m = smooth((u - MADE[i]) / 0.35), e = smooth((u - GONE[i]) / FLY), sc = m * Math.min(1, (1 - e) * 7);
        const b = boxes[i]; b.visible = sc > 0.01; if (!b.visible) continue;
        b.position.set(lerp(STACK[i][0], BIN[0], e), lerp(STACK[i][1], BIN[1], e) + Math.sin(e * Math.PI) * 4.2, lerp(STACK[i][2], BIN[2], e));
        b.rotation.z = -e * 5; b.scale.setScalar(sc);
      }
    });
    return g;
  };

  // ---- 42 `decision/decide`: full decision board (38 x 20.5 u), high-res FR/EN canvas, interactive B tick ----
  B.dcboard = function () {
    const g = new THREE.Group(), W = 38, H = 20.5, y0 = 1.2, tickOpt = (DC && DC.tick) || 'b';
    M.sh(box(g, M.steelD, 0, y0 - 0.4, -0.35, W + 0.9, H + 0.8, 0.55));
    [-15, 15].forEach((x) => { M.sh(box(g, M.steelD, x, 0, -0.35, 0.8, y0, 0.7)); box(g, M.steelD, x, 0, -0.35, 3.0, 0.25, 1.6); });
    box(g, M.orangeGlow, 0, y0 - 0.62, 0.04, W + 0.9, 0.14, 0.14, { noShadow: true });
    const mat = M.screenMat(1920, 1040, function (x, w, h) {
      x.fillStyle = '#0b1020'; x.fillRect(0, 0, w, h); x.textBaseline = 'top'; x.textAlign = 'left';
      // divider lines (same structure as slides/decision/src/scene.js)
      const splitX = 768, bandY = 852;
      x.strokeStyle = 'rgba(207,214,230,.28)'; x.lineWidth = 3;
      x.beginPath(); x.moveTo(splitX, 34); x.lineTo(splitX, bandY - 22); x.moveTo(36, bandY); x.lineTo(w - 36, bandY); x.stroke();
      // ---- left column: hidden decision ----
      const lx = 44, lw = splitX - 84;
      x.fillStyle = '#ff9d5c'; x.font = '700 22px ' + FONT; x.fillText(dTerm('b.hid.k').toUpperCase(), lx, 40);
      x.fillStyle = '#ffffff'; x.font = '700 32px ' + FONT;
      let y = 78; wrapLines(x, dTerm('b.hid.ctx'), lw, 2).forEach((l) => { x.fillText(l, lx, y); y += 40; });
      y += 14;
      x.fillStyle = 'rgba(255,255,255,.05)'; x.strokeStyle = 'rgba(207,214,230,.22)'; x.lineWidth = 2;
      x.beginPath(); x.roundRect(lx, y, lw, 415, 10); x.fill(); x.stroke();
      x.fillStyle = '#9fe6ff'; x.font = '650 19px ' + FONT; x.fillText(dTerm('b.ai.k').toUpperCase(), lx + 20, y + 18);
      x.fillStyle = 'rgba(226,232,246,.88)'; x.font = '480 23px ' + FONT;
      let ay = y + 54; wrapLines(x, dTerm('b.ai.text'), lw - 40, 11).forEach((l) => { x.fillText(l, lx + 20, ay); ay += 31; });
      const hy = 612;
      x.fillStyle = 'rgba(232,116,50,.15)'; x.strokeStyle = '#e87432'; x.lineWidth = 3;
      x.beginPath(); x.roundRect(lx, hy, lw, 200, 10); x.fill(); x.stroke();
      x.fillStyle = '#ffd9c2'; x.font = '700 27px ' + FONT;
      let wy = hy + 22; wrapLines(x, dTerm('b.hid.what'), lw - 40, 3).forEach((l) => { x.fillText(l, lx + 20, wy); wy += 36; });
      x.fillStyle = '#ff9d5c'; x.font = '600 24px ' + FONT;
      wrapLines(x, dTerm('b.hid.miss'), lw - 40, 2).forEach((l) => { x.fillText(l, lx + 20, wy + 10); wy += 32; });
      // ---- right column: visible decision + diagram + options ----
      const rx = splitX + 44, rw = w - rx - 44;
      x.fillStyle = '#7fe3ff'; x.font = '700 22px ' + FONT; x.fillText(dTerm('b.ok.k').toUpperCase(), rx, 40);
      x.fillStyle = '#ffffff'; x.font = '700 34px ' + FONT;
      let qy = 78; wrapLines(x, dTerm('b.q'), rw, 3).forEach((l) => { x.fillText(l, rx, qy); qy += 43; });
      // r7 diagram: Phone -> (2FA) -> Remote control -> Agent session + orange loop 8h
      const dy = 238, cw = 285, ch = 84, cg = 88, cxs = [rx + 10, rx + 10 + cw + cg, rx + 10 + (cw + cg) * 2];
      const dCards = ['q.phone', 'q.remote', 'q.session'];
      cxs.forEach(function (cx0, i) {
        x.fillStyle = '#121c34'; x.strokeStyle = '#9fe6ff'; x.lineWidth = 3; x.beginPath(); x.roundRect(cx0, dy, cw, ch, 8); x.fill(); x.stroke();
        x.fillStyle = '#7fe3ff'; x.fillRect(cx0, dy, 8, ch);
        x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle'; FIT(x, dTerm(dCards[i]), 26, 650, cw - 30); x.fillText(dTerm(dCards[i]), cx0 + cw / 2 + 4, dy + ch / 2);
      });
      // straight arrows
      x.strokeStyle = '#cfe8ff'; x.fillStyle = '#cfe8ff'; x.lineWidth = 3.5;
      [0, 1].forEach(function (i) { const x0 = cxs[i] + cw, x1 = cxs[i + 1], ym = dy + ch / 2; x.beginPath(); x.moveTo(x0 + 4, ym); x.lineTo(x1 - 6, ym); x.stroke(); x.beginPath(); x.moveTo(x1 - 16, ym - 9); x.lineTo(x1 - 4, ym); x.lineTo(x1 - 16, ym + 9); x.stroke(); });
      // 2FA badge
      const mid01 = (cxs[0] + cw + cxs[1]) / 2;
      x.fillStyle = '#0b1020'; x.strokeStyle = '#9fe6ff'; x.lineWidth = 2.5; x.beginPath(); x.roundRect(mid01 - 36, dy + 4, 72, 32, 16); x.fill(); x.stroke();
      x.fillStyle = '#9fe6ff'; x.font = '700 20px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(dTerm('q.2fa'), mid01, dy + 20);
      // orange loop back arrow + "again every 8 h"
      const ly = dy + ch + 46, lx0 = cxs[0] + cw / 2, lx1 = cxs[1] + cw / 2;
      x.strokeStyle = '#e87432'; x.lineWidth = 3.5;
      x.beginPath(); x.moveTo(lx1, dy + ch + 3); x.lineTo(lx1, ly); x.lineTo(lx0, ly); x.lineTo(lx0, dy + ch + 6); x.stroke();
      x.beginPath(); x.moveTo(lx0 - 9, dy + ch + 18); x.lineTo(lx0, dy + ch + 5); x.lineTo(lx0 + 9, dy + ch + 18); x.stroke();
      const ltxt = dTerm('q.8h'); x.font = '700 21px ' + FONT; const ltw = x.measureText(ltxt).width + 32;
      x.fillStyle = '#29150b'; x.strokeStyle = '#e87432'; x.lineWidth = 2.5; x.beginPath(); x.roundRect((lx0 + lx1 - ltw) / 2, ly - 18, ltw, 36, 18); x.fill(); x.stroke();
      x.fillStyle = '#ffb98a'; x.fillText(ltxt, (lx0 + lx1) / 2, ly + 1);
      // 3 options A / B / C
      x.textAlign = 'left'; x.textBaseline = 'top';
      const opts = ['a', 'b', 'c'], oys = [424, 558, 704];
      opts.forEach(function (o, i) {
        const oy = oys[i], chosen = o === tickOpt, ticked = chosen && (ST.decSub > 0 || reduced);
        x.fillStyle = ticked ? 'rgba(232,116,50,.18)' : 'rgba(255,255,255,.04)';
        x.strokeStyle = ticked ? '#e87432' : 'rgba(207,214,230,.24)'; x.lineWidth = ticked ? 3.5 : 2;
        x.beginPath(); x.roundRect(rx, oy, rw, chosen ? 124 : 108, 10); x.fill(); x.stroke();
        // checkbox
        x.strokeStyle = ticked ? '#e87432' : '#cfd6e6'; x.lineWidth = 3.5; x.strokeRect(rx + 22, oy + 24, 38, 38);
        if (ticked) { x.strokeStyle = '#ff9d5c'; x.lineWidth = 6; x.beginPath(); x.moveTo(rx + 29, oy + 43); x.lineTo(rx + 39, oy + 54); x.lineTo(rx + 56, oy + 29); x.stroke(); }
        x.fillStyle = '#ffffff'; x.font = '750 28px ' + FONT;
        const head = o.toUpperCase() + ' · ' + dTerm('b.o' + o); x.fillText(head, rx + 78, oy + 20);
        if (o === 'a') {
          const hw = x.measureText(head).width, tagT = dTerm('b.oa.tag'); x.font = '600 18px ' + FONT; const tw = x.measureText(tagT).width + 22;
          x.fillStyle = 'rgba(232,116,50,.22)'; x.strokeStyle = '#e87432'; x.lineWidth = 2; x.beginPath(); x.roundRect(rx + 92 + hw, oy + 21, tw, 30, 15); x.fill(); x.stroke();
          x.fillStyle = '#ffb98a'; x.fillText(tagT, rx + 103 + hw, oy + 27);
        }
        x.fillStyle = 'rgba(214,226,248,.82)'; x.font = '480 22px ' + FONT; x.fillText(dTerm('b.o' + o + '.s'), rx + 78, oy + 58);
        if (chosen) { x.fillStyle = '#ffb98a'; x.font = '600 21px ' + FONT; x.fillText(dTerm('b.cmt'), rx + 78, oy + 90); }
      });
      // ---- bottom band: Time | Focus | Posture ----
      const cells = [['time', 44], ['focus', 670], ['posture', 1296]];
      [636, 1262].forEach((bx) => { x.strokeStyle = 'rgba(207,214,230,.28)'; x.lineWidth = 3; x.beginPath(); x.moveTo(bx, bandY + 26); x.lineTo(bx, h - 26); x.stroke(); });
      cells.forEach(function (q) {
        x.fillStyle = '#ff9d5c'; x.font = '700 22px ' + FONT; x.fillText(dTerm('b.' + q[0] + '.k').toUpperCase(), q[1], bandY + 28);
        x.fillStyle = '#ffffff'; FIT(x, dTerm('b.' + q[0]), 32, 650, 560); x.fillText(dTerm('b.' + q[0]), q[1], bandY + 68);
      });
    }, 1.25);
    M.plane(g, mat, 0, y0 + H / 2, 0, W, H);
    let last = '';
    K.anim.push(function () { if (!g.visible) return; const key = lang() + '|' + ST.decSub; if (key !== last) { last = key; mat.userData.t.set(); } });
    return g;
  };

  // ---- 43 `decision/count`: 5,060 panel on the left + 3D extruded Marimekko mosaic blocks on the right ----
  B.dccount = function () {
    const g = new THREE.Group(), C = DC && DC.count; if (!C) return g;
    const fmtNum = (n, L) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, L === 'fr' ? '\u202f' : ',');
    const hrs = (m, L) => '≈\u00a0' + fmtNum(Math.max(1, Math.round(m / 60)), L) + '\u00a0h';
    // ---- left panel: 5,060 figures & paces ----
    const LW = 15.2, LH = 16.8, LY0 = 1.8, LX = -15.7;
    M.sh(box(g, M.steelD, LX, LY0 - 0.35, -0.32, LW + 0.7, LH + 0.7, 0.5));
    [LX - 5, LX + 5].forEach((x) => M.sh(box(g, M.steelD, x, 0, -0.32, 0.6, LY0 - 0.35, 0.6)));
    box(g, M.orangeGlow, LX, LY0 - 0.55, 0.04, LW + 0.7, 0.12, 0.12, { noShadow: true });
    const leftMat = M.screenMat(760, 840, function (x, w, h) {
      const L = lang(); x.fillStyle = '#0b1020'; x.fillRect(0, 0, w, h); x.textAlign = 'left'; x.textBaseline = 'top';
      x.fillStyle = '#ffffff'; x.font = '800 148px ' + FONT; x.fillText(fmtNum(C.all, L), 42, 34);
      x.fillStyle = '#e8eefc'; x.font = '650 32px ' + FONT;
      let y = 200; wrapLines(x, dTerm('n.all'), w - 84, 2).forEach((l) => { x.fillText(l, 42, y); y += 40; });
      const per = C.periodLabel ? (C.periodLabel[L] || C.periodLabel.fr) : dTerm('n.period');
      x.fillStyle = '#9fe6ff'; x.font = '550 25px ' + FONT; x.fillText(per, 42, y + 10);
      y += 66; x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(42, y, w - 84, 2); y += 26;
      const rows = [
        ['≈ ' + fmtNum(C.perWorkingDay, L), dTerm('n.perday'), '#ffffff'],
        C.recent ? ['≈ ' + fmtNum(C.recent.perWorkingDay, L), dTerm('n.recent'), '#ff9d5c'] : null,
        C.hours ? [hrs(C.hours * 60, L), dTerm('n.time'), '#7fe3ff'] : null
      ].filter(Boolean);
      rows.forEach(function (r) {
        x.fillStyle = r[2]; x.font = '750 40px ' + FONT; x.fillText(r[0], 42, y);
        const nw = x.measureText(r[0]).width;
        x.fillStyle = 'rgba(232,238,252,.88)'; x.font = '500 24px ' + FONT;
        wrapLines(x, r[1], w - 98 - nw, 2).forEach((l, j) => x.fillText(l, 56 + nw, y + 6 + j * 28));
        y += 72;
      });
      // observation box at bottom
      const oy = h - 186;
      x.fillStyle = 'rgba(255,255,255,.05)'; x.strokeStyle = 'rgba(159,230,255,.3)'; x.lineWidth = 2;
      x.beginPath(); x.roundRect(42, oy, w - 84, 146, 10); x.fill(); x.stroke();
      x.fillStyle = '#e8eefc'; x.font = '600 25px ' + FONT;
      wrapLines(x, dTerm('n.ops'), w - 120, 4).forEach((l, j) => x.fillText(l, 60, oy + 22 + j * 31));
    }, 1.3);
    M.plane(g, leftMat, LX, LY0 + LH / 2, 0, LW, LH);

    // ---- right side: Marimekko mosaic in extruded 3D blocks (same layout as slides/decision/src/scene.js) ----
    const Mx0 = -6.4, Mx1 = 23.4, gap = 0.55, base = 2.5, top = 16.7, MH = top - base, MW = Mx1 - Mx0, Mcx = (Mx0 + Mx1) / 2;
    const EMPH = { 'simple/build': 1, 'dossier/design': 1 };
    const COL_BODY = { design: flat(0xc96b2d, 0.48, 0.15), build: flat(0x2e5888, 0.48, 0.15), run: flat(0x1e355e, 0.5, 0.15), unclassified: flat(0x3b4254, 0.55, 0.15) };
    const COL_HEX = { design: '#3c1f0e', build: '#112540', run: '#0c1830', unclassified: '#1a1f2c' };
    const COL_HI = { design: '#ffb98a', build: '#8cd9ff', run: '#9ab6ef', unclassified: '#c8d0e0' };
    // steel back frame & legs
    M.sh(box(g, M.steelD, Mcx, base - 0.35, -0.4, MW + 1.0, MH + 0.8, 0.5));
    [Mx0 + 2, Mcx, Mx1 - 2].forEach((x) => M.sh(box(g, M.steelD, x, 0, -0.4, 0.65, base - 0.35, 0.65)));
    // compute Marimekko columns & cells
    const Mdata = C.mosaic, useT = Mdata.cols.every((c) => !!c.t), Wf = (c) => (useT ? c.t : c.v);
    const sum = (o) => Mdata.natures.reduce((a, n) => a + (+o[n] || 0), 0);
    const tots = Mdata.cols.map((c) => sum(Wf(c))), allT = tots.reduce((a, b) => a + b, 0) || 1;
    let cx0 = Mx0;
    const cols = Mdata.cols.map(function (q, i) {
      const w = (MW - gap * (Mdata.cols.length - 1)) * tots[i] / allT, col = { kind: q.kind, x0: cx0, x1: cx0 + w, n: sum(q.v), m: useT ? tots[i] : null, segs: [] };
      let y = top;
      Mdata.natures.forEach(function (n) {
        const val = +Wf(q)[n] || 0; if (!val) return;
        const h = MH * val / tots[i];
        col.segs.push({ nat: n, n: +q.v[n] || 0, m: useT ? val : null, y0: y - h, y1: y, emph: !!EMPH[q.kind + '/' + n] });
        y -= h;
      });
      cx0 += w + gap; return col;
    });
    // column headers bar above the mosaic
    const headMat = M.screenMat(1400, 96, function (x, w, h) {
      const L = lang(); x.fillStyle = '#0b1020'; x.fillRect(0, 0, w, h); x.textBaseline = 'middle';
      cols.forEach(function (c, i) {
        const txt = dTerm('n.' + c.kind) + '  ' + (c.m != null ? hrs(c.m, L) : fmtNum(c.n, L));
        x.fillStyle = i ? '#ffb98a' : '#9fe6ff'; x.font = '700 44px ' + FONT; x.textAlign = i ? 'right' : 'left';
        x.fillText(txt, i ? w - 24 : 24, h / 2 + 2);
      });
    }, 1.3);
    M.sh(box(g, M.steelD, Mcx, top + 0.4, -0.25, MW + 0.6, 1.9, 0.35));
    M.plane(g, headMat, Mcx, top + 1.35, 0, MW, 1.7);
    // one shared crisp face texture for all cells, UV-mapped per 3D block
    const faceMat = M.screenMat(1500, 720, function (x, w, h) {
      const L = lang(); x.fillStyle = '#0b1020'; x.fillRect(0, 0, w, h); x.textAlign = 'center'; x.textBaseline = 'middle';
      cols.forEach(function (c) {
        c.segs.forEach(function (s) {
          const px0 = (s.x0 != null ? s.x0 : c.x0 - Mx0) / MW * w, px1 = (c.x1 - Mx0) / MW * w;
          const py0 = (top - s.y1) / MH * h, py1 = (top - s.y0) / MH * h, bw = px1 - px0, bh = py1 - py0;
          x.fillStyle = COL_HEX[s.nat] || '#1a1f2c'; x.fillRect(px0 + 2, py0 + 2, bw - 4, bh - 4);
          x.strokeStyle = s.emph ? '#e87432' : 'rgba(207,214,230,.38)'; x.lineWidth = s.emph ? 7 : 2.5; x.strokeRect(px0 + 4, py0 + 4, bw - 8, bh - 8);
          if (bh < 26) return;
          const midX = (px0 + px1) / 2, midY = (py0 + py1) / 2, hTxt = s.m != null ? hrs(s.m, L) : fmtNum(s.n, L), natTxt = dTerm('n.' + s.nat), nTxt = fmtNum(s.n, L) + ' ' + dTerm('n.dec');
          if (bh >= 82 && bw >= 220) {
            x.fillStyle = '#ffffff'; FIT(x, hTxt, Math.min(54, bh * 0.34), 780, bw - 28); x.fillText(hTxt, midX, midY - bh * 0.17);
            x.fillStyle = COL_HI[s.nat] || '#fff'; FIT(x, natTxt, Math.min(34, bh * 0.22), 650, bw - 28); x.fillText(natTxt, midX, midY + bh * 0.13);
            x.fillStyle = 'rgba(232,238,252,.78)'; FIT(x, nTxt, Math.min(24, bh * 0.16), 500, bw - 28); x.fillText(nTxt, midX, midY + bh * 0.33);
          } else if (bh >= 44) {
            x.fillStyle = '#ffffff'; FIT(x, hTxt + ' · ' + natTxt, Math.min(30, bh * 0.5), 700, bw - 20); x.fillText(hTxt + ' · ' + natTxt, midX, midY);
          } else {
            x.fillStyle = '#ffffff'; FIT(x, hTxt, 22, 650, bw - 14); x.fillText(hTxt, midX, midY);
          }
        });
      });
    }, 1.3);
    cols.forEach(function (c) {
      c.segs.forEach(function (s) {
        const bw = c.x1 - c.x0 - 0.16, bh = s.y1 - s.y0 - 0.14, cxm = (c.x0 + c.x1) / 2, cym = (s.y0 + s.y1) / 2, dep = s.emph ? 1.15 : 0.45;
        if (bh < 0.08) return;
        M.sh(box(g, COL_BODY[s.nat] || M.steelD, cxm, s.y0 + 0.07, dep / 2 - 0.15, bw, bh, dep));
        const ge = new THREE.PlaneGeometry(bw, bh), uv = ge.attributes.uv;
        const u0 = (c.x0 - Mx0) / MW, u1 = (c.x1 - Mx0) / MW, v0 = (s.y0 - base) / MH, v1 = (s.y1 - base) / MH;
        for (let k = 0; k < uv.count; k++) { uv.setXY(k, lerp(u0, u1, uv.getX(k)), lerp(v0, v1, uv.getY(k))); }
        const fm = new THREE.Mesh(ge, faceMat); fm.position.set(cxm, cym, dep - 0.13); g.add(fm);
        if (s.emph) { // neon orange frame around the two emphasized cells (simple/build & dossier/design)
          const fz = dep - 0.10, t = 0.14;
          box(g, M.orangeGlow, cxm, s.y1 - 0.07 - t / 2, fz, bw + t, t, t, { noShadow: true });
          box(g, M.orangeGlow, cxm, s.y0 + 0.07 - t / 2, fz, bw + t, t, t, { noShadow: true });
          box(g, M.orangeGlow, c.x0 + 0.08, s.y0 + 0.07, fz, t, bh, t, { noShadow: true });
          box(g, M.orangeGlow, c.x1 - 0.08, s.y0 + 0.07, fz, t, bh, t, { noShadow: true });
        }
      });
    });
    let lastL = '';
    K.anim.push(function () { if (!g.visible) return; const L = lang(); if (L !== lastL) { lastL = L; leftMat.userData.t.set(); headMat.userData.t.set(); faceMat.userData.t.set(); } });
    return g;
  };

  // where the avatar cannot walk while any of these shed scenes is active
  K.blocked = function (parts, x, z) {
    if (parts.dgline && parts.dgline.o > 0.5) {
      if (x > LINE.x0 - 2 && x < LINE.x1 + 14 && Math.abs(z - LINE.z) < LINE.off + 2.6) return true;
      if (parts.dgdesk && parts.dgdesk.o > 0.5) { const d = DG.layout.parts.dgdesk, cs = Math.cos(d.r), sn = Math.sin(d.r), dx = x - d.p[0], dz = z - d.p[2]; if (Math.abs(dx * cs - dz * sn) < 7.2 && Math.abs(dx * sn + dz * cs) < 3.2) return true; }
    }
    if (parts.dgbuildline && parts.dgbuildline.o > 0.5) {
      if (x > -24 && x < 29 && Math.abs(z - (-4)) < 7.2) return true;
    }
    if (parts.dgcond && parts.dgcond.o > 0.5) { const cp = parts.dgcond.obj.position; if (Math.hypot(x - cp.x, z - cp.z) < 4.6) return true; }
    if ((parts.dcboard && parts.dcboard.o > 0.5) || (parts.dccount && parts.dccount.o > 0.5)) { if (Math.abs(x) < 25 && Math.abs(z - (-9)) < 2.4) return true; }
    if (parts.dcclip && parts.dcclip.o > 0.5) { if (x > -25.5 && x < 1.5 && Math.abs(z) < 2.2) return true; }
    return false;
  };
}
