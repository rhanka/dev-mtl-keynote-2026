// The 3D scenes under the open shed for slides/delegation (`manage`, `dry`) and slides/decision (`blind`, `decide`,
// `count`, `build`): same shed, same materials, same humanoid robots (src/42-robots.js), same guided camera and dive
// transitions (src/80-main.js).
// Texts, counts, figures, subtitles and gauge levels come from the slides' own sources (DELEGATION, written at build
// time by tools/extract-delegation.mjs); positions, cameras and narration words are in data/delegation.json.
// Many robots, few draw calls: the agents of the belt are two instanced meshes (full and light LOD) blending four
// poses baked once from one robot skeleton in the vertex shader. No skeleton at run time.
const DG = (typeof DELEGATION !== 'undefined' && DELEGATION) || null;
if (DG) { LAYOUT.views[DG.view] = DG.layout; for (const k in DG.scenes) LAYOUT.views[k] = DG.scenes[k]; if (DG.scenes.graph) LAYOUT.views.frame = DG.scenes.graph; }

function makeDelegation(K, B, M) {   // K: the factory kit, B: its builders, M: its surfaces and helpers
  if (!DG) return;
  PRESETS[DG.view] = DG.layout.stand;
  for (const k in DG.scenes) { PRESETS[k] = DG.scenes[k].stand; if (DG.scenes[k].stand2) PRESETS[k + '2'] = DG.scenes[k].stand2; }
  if (DG.scenes.graph) PRESETS.frame = DG.scenes.graph.stand;
  const reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), lang = () => (K.lang === 'en' ? 'en' : 'fr');
  const LINE = { x0: 50, x1: 118, z: -6, n: DG.counts[DG.counts.length - 1], step: 3.4, off: 4.6, gateX: 86 }, RAMP = 5.3, WAIT = 0.8;
  const ORG_LEV = DG.orgLevels || [0.58, 0.64, 0.7], ORG_COUNT = DG.orgCount || 24;
  const slot = (k) => { const side = k % 2, j = k >> 1; return { x: LINE.x0 + 1.7 + j * LINE.step, z: LINE.z + (side ? LINE.off : -LINE.off), side: side ? 1 : -1, r: side ? Math.PI : 0 }; };
  const sinks = (k) => k % 3 === 1 || k % 7 === 2;   // agents that sink when gauges run dry (slides/delegation/src/factory.js)
  const isOrgSlot = (k) => (k >> 1) % 5 !== 1 && (k >> 1) % 5 !== 3; // 12 evenly spaced pairs = 24 organized agents along the belt
  // ---- shared state for the persistent S:dev workshop (chapters 41-50) ----
  const ST = { root: null, on: false, beltMode: 'off', isDry: false, isOrg: false, t0: 0, last: 0, dt: 0, time: 0, u: 0, count: DG.manage, lev: DG.levels[0].slice(), dry: 0, stall: -1, stallK: 0, gateLit: 0, gateMode: 'off', near: 0, far: 0, decSub: 0, beat: null, blindPhase: 0, blindRefs: 0, blindT0: 0, blindQ: null, clipSound: false, clipSub: null, clipCtrl: null, trK: 1, ink: 0, trView: null };
  // Exact 2D-slide-aligned coordinates at trK = 0 (shifted to S:dev frame: build dx=-24.5 dz=-2, manage/dry/org dx=-20 dz=-6)
  // so the ink phase (tx 0..0.36) superimposes pixel-for-pixel on the 2D drawing before gliding smoothly into 3D (trK 0->1).
  const TR_HIDE_BUILD = ['mainBoard', 'specBoard', 'dgdesk', 'cineScreen', 'dcblind', 'dcagent', 'dgboard', 'mosaicBlocks', 'devGraph3D', 'slab', 'shed'];
  const TR_HIDE_FAR = ['cineScreen', 'dcblind', 'dcagent', 'dggate', 'dgboard', 'mosaicBlocks', 'devGraph3D', 'slab', 'shed'];
  const TR_MAP_BUILD = {
    planBoard: { p: [35.5, 0, -11], r: 0, s: 1.12 },
    dgcond: { p: [45.3, 0, 6], r: 0.45, s: 1.25 },
    dggate: { p: [87.0, 0, -6], r: 0, s: 1 }
  };
  const TR_MAP_FAR = {
    mainBoard: { p: [-4, 0, -15], r: 0, s: 1 },
    specBoard: { p: [26.5, 0, -15], r: 0, s: 1 },
    planBoard: { p: [40.0, 0, -15], r: 0, s: 1 },
    dgcond: { p: [49.5, 0, -5], r: 0.9, s: 1 },
    dgdesk: { p: [20.0, 0, 9], r: 0.3, s: 1 }
  };
  function lerpAngle(a, b, k) { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * k; }
  K.setTrans = function (trK, ink, view, parts, shell) {
    ST.trK = trK; ST.ink = ink; ST.trView = view;
    if (shell !== 'S:dev' || !parts) return;
    const isBuild = view === 'build', isFar = view === 'manage' || view === 'dry' || view === 'org';
    if (!isBuild && !isFar) return;
    const hideList = isBuild ? TR_HIDE_BUILD : TR_HIDE_FAR;
    if (ink > 0.5) {
      for (let i = 0; i < hideList.length; i++) { const p = parts[hideList[i]]; if (p && p.obj) p.obj.visible = false; }
    }
    if (trK < 0.999) {
      const map = isBuild ? TR_MAP_BUILD : TR_MAP_FAR;
      for (const pid in map) {
        const p = parts[pid], m = map[pid];
        if (!p || !p.to || !p.obj) continue;
        const tp = p.to.p, tr = p.to.r || 0, ts = p.to.s;
        p.obj.position.set(lerp(m.p[0], tp[0], trK), lerp(m.p[1], tp[1], trK), lerp(m.p[2], tp[2], trK));
        p.obj.rotation.y = lerpAngle(m.r, tr, trK);
        p.obj.scale.set(lerp(m.s, ts[0], trK), lerp(m.s, ts[1], trK), lerp(m.s, ts[2], trK));
      }
      // Smoothly bring dgboard in only once the camera begins leaving the 2D framing (never pop during ink)
      const db = parts.dgboard;
      if (db && db.obj && db.to) {
        if (trK <= 0.02 || ink > 0.5) {
          db.obj.visible = false;
        } else {
          const e = smooth((trK - 0.02) / 0.98);
          db.obj.visible = true;
          db.obj.position.y = lerp(db.to.p[1] - 4.0, db.to.p[1], e);
          db.obj.scale.set(db.to.s[0], db.to.s[1] * lerp(0.08, 1, e), db.to.s[2]);
        }
      }
    }
  };
  K.avatarTrans = function (trK, ink, view, root, av, shell) {
    if (shell !== 'S:dev' || trK >= 0.999) return;
    if (view === 'build') {
      root.position.set(lerp(89.3, av.x, trK), 0, lerp(0.6, av.z, trK));
      root.rotation.y = lerpAngle(0, av.yaw, trK);
    } else if (view === 'manage' || view === 'dry' || view === 'org') {
      root.position.set(lerp(18.0, av.x, trK), 0, lerp(16.0, av.z, trK));
      root.rotation.y = lerpAngle(0.25, av.yaw, trK);
    }
  };
  const marker = () => function () { const g = new THREE.Group(); g.userData.dyn = true; return g; }; B.dgdry = marker(); B.dgrun = marker();
  K.setSub = function (n, view, instant) {
    const v = +n || 0;
    if (view === 'blind') {
      ST.decSub = 0;
      if (v > 0) {
        if (!ST.blindPhase) ST.blindT0 = ST.time;
        ST.blindPhase = 1;
        if (ST.clipCtrl) { ST.clipCtrl.stopSound(); ST.clipCtrl.setDim(0.72); }
        if (K.setViewPreset) K.setViewPreset('blind2', instant);
      } else {
        ST.blindPhase = 0;
        if (!ST.beat) ST.blindRefs = 0;
        if (ST.clipCtrl) ST.clipCtrl.setDim(0);
        if (K.setViewPreset) K.setViewPreset('blind', instant);
      }
      return;
    }
    ST.decSub = v;
  };
  K.slideCamFor = function (view) {
    if (view === 'blind') {
      return ST.blindPhase > 0
        ? { t: [-43.5, 6.2, 2], az: 2, el: 7, span: 23, fov: 13 }
        : { t: [-74, 8.1, -4], az: 0, el: 0, span: 17.2, fov: 14 };
    }
    return null;
  };
  K.holdFocus = function () { return !!(ST.clipSound || (ST.beat && ST.beat.k === 'wait')); };
  K.onHide = function () { if (ST.clipCtrl) ST.clipCtrl.stop(); };
  K.onCue = function (m, onBlind) {
    if (!m) return;
    if (m.type === 'clip-sub') {
      ST.clipSub = (m.fr || m.en) ? { fr: m.fr || '', en: m.en || '' } : null;
      return;
    }
    if (m.type === 'clip-end') {
      ST.clipSub = null;
      if (onBlind) {
        if (!ST.blindPhase) ST.blindT0 = ST.time;
        ST.blindPhase = 1;
        if (ST.clipCtrl) { ST.clipCtrl.stopSound(); ST.clipCtrl.setDim(0.72); }
        if (K.setViewPreset) K.setViewPreset('blind2');
      }
      return;
    }
    if (m.type === 'clip') {
      if (m.action === 'stop') { if (ST.clipCtrl) ST.clipCtrl.stopSound(); }
      else if (m.action === 'pause') { if (ST.clipCtrl) ST.clipCtrl.pause(); else ST.clipSound = false; }
      else if (m.action === 'resume' && onBlind) { if (ST.clipCtrl) ST.clipCtrl.resume(m.sound !== false); else ST.clipSound = true; }
      else if (m.action === 'sound') { if (ST.clipCtrl) ST.clipCtrl.setSound(!!m.sound); else ST.clipSound = !!m.sound; }
      else if ((m.sound || m.hosted) && onBlind) {
        ST.blindPhase = 0; ST.blindRefs = 0;
        if (K.setViewPreset) K.setViewPreset('blind');
        if (ST.clipCtrl) ST.clipCtrl.playSound(m.sound !== false);
      } else if (ST.clipCtrl) ST.clipCtrl.stopSound();
    } else if (m.type === 'beat') {
      ST.blindRefs = m.beat === 'pick' ? 1 : (m.beat === 'hidden' || m.beat === 'toss') ? 2 : 0;
      if (m.beat === 'hidden') {
        if (!ST.beat || ST.beat.k !== 'pick') ST.beat = { k: 'pick', t0: ST.time - 3.2 };
      } else {
        ST.beat = m.beat ? { k: m.beat, t0: ST.time } : null;
      }
      if (m.beat === 'wait' && onBlind) {
        ST.blindPhase = 0;
        if (ST.clipCtrl) ST.clipCtrl.setDim(0);
        if (K.setViewPreset) K.setViewPreset('blind');
      } else if (onBlind && (m.beat === 'show' || m.beat === 'pick' || m.beat === 'hidden' || m.beat === 'toss')) {
        if (!ST.blindPhase) ST.blindT0 = ST.time;
        ST.blindPhase = 1;
        if (ST.clipCtrl) { ST.clipCtrl.stopSound(); ST.clipCtrl.setDim(0.72); }
        if (K.setViewPreset) K.setViewPreset('blind2');
      }
    }
  };
  K.anim.push(function (t) {
    ST.dt = clamp(t - ST.last, 0, 0.1); ST.last = t; ST.time = t;
    const lineVis = !!(ST.root && ST.root.visible);
    if (!lineVis) { ST.on = ST.isDry = ST.isOrg = false; ST.near = ST.far = 0; ST.gateLit = 0; return; }
    const bm = ST.beltMode, dry = bm === 'dry40', org = bm === 'org24', run = bm === 'build12' || bm === 'manage12';
    if (!ST.on) ST.on = true;
    if (dry && !ST.isDry) ST.t0 = t;
    ST.isDry = dry; ST.isOrg = org;
    const n = DG.counts.length - 1, u = !dry ? 0 : reduced ? 1 : clamp((t - ST.t0 - WAIT) / RAMP, 0, 1);
    ST.u = u;
    ST.count = dry ? DG.counts[Math.min(n, Math.floor(u * n + 1e-6))] : org ? ORG_COUNT : bm === 'bg6' ? 6 : (bm === 'off' ? 0 : DG.manage);
    const targetLev = dry ? [lerp(DG.levels[0][0], DG.levels[1][0], u), lerp(DG.levels[0][1], DG.levels[1][1], u), lerp(DG.levels[0][2], DG.levels[1][2], u)]
      : org ? ORG_LEV : DG.levels[0];
    for (let i = 0; i < 3; i++) ST.lev[i] = reduced ? targetLev[i] : damp(ST.lev[i], targetLev[i], dry ? 14 : 4.2, ST.dt);
    ST.dry = dry ? 1 - Math.min(ST.lev[0], ST.lev[1], ST.lev[2]) : 0;
    const c = Math.floor(t / 6.5), su = t - c * 6.5;
    ST.stall = run && !reduced ? 3 + (c * 5) % 7 : -1;
    ST.stallK = su > 1.2 && su < 4.2 ? Math.min(1, (su - 1.2) / 0.5, (4.2 - su) / 0.4) : 0;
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

  // ---- ONE unified persistent conveyor belt + 40-agent instanced pool for all of S:dev (41-50) ----
  // Agents are NEVER scaled to 0 or popped: inactive agents step calmly back 2.4 u into reserve at full scale 1.0.
  const ST_2D_BUILD = [53.5, 60.5, 67.5, 74.5, 81.5, 92.5];
  const ST_2D_FAR = [56, 63, 70, 77, 84, 91, 108];
  const BZ_2D_FAR = [-10.0, -27.0, -44.0];
  const ORG_2D_X = [59.5, 73.5, 87.5, 107.0];
  B.devBelt = B.dgline = B.dgbuildline = function () {
    const g = new THREE.Group(), x0 = LINE.x0, x1 = LINE.x1, L = x1 - x0, cx = (x0 + x1) / 2, z = LINE.z, N = LINE.n;
    const beltGrp = new THREE.Group(); beltGrp.userData.dyn = true; beltGrp.position.set(cx, 0, z); g.add(beltGrp);
    box(beltGrp, M.paintW, 0, 2.9, 0, L, 1.05, 5.2); [-2.7, 2.7].forEach((dz) => box(beltGrp, M.paintY, 0, 3.95, dz, L, 0.42, 0.22, { noShadow: true }));
    for (let lx = -L / 2 + 2; lx <= L / 2 - 1; lx += 9.5) [-2.2, 2.2].forEach((dz) => box(beltGrp, M.steelD, lx, 0, dz, 0.45, 2.9, 0.45));
    const beltT = textTex(512, 64, function (x, w, h) { x.fillStyle = '#17181c'; x.fillRect(0, 0, w, h); x.strokeStyle = '#2b2d33'; x.lineWidth = 3; for (let i = 0; i < 32; i++) { x.beginPath(); x.moveTo(i * 16, 8); x.lineTo(i * 16 + 8, h / 2); x.lineTo(i * 16, h - 8); x.stroke(); } }); beltT.set(); beltT.tex.wrapS = THREE.RepeatWrapping; beltT.tex.repeat.set(L / 10, 1);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.5, 4.9), new THREE.MeshStandardMaterial({ map: beltT.tex, roughness: 0.8 })); top.rotation.x = -Math.PI / 2; top.position.set(0, 3.98, 0); top.receiveShadow = true; beltGrp.add(top);
    // persistent software shipment pile at the east end of the belt (morphs cleanly with 2D<->3D transition)
    const shipGrp = new THREE.Group(); shipGrp.userData.dyn = true; shipGrp.position.set(x1 + 6, 0, z); g.add(shipGrp);
    [[0, 0, 0, 5, 4, 5], [4.6, 0, 1.4, 3.4, 3, 3.4], [0.6, 4, 0, 3, 2.6, 3]].forEach((q) => M.sh(box(shipGrp, M.cardboard, q[0], q[1], q[2], q[3], q[4], q[5])));
    // 2D floor outline shown ONLY during ink phase (ink > 0.5) so the ink drawing matches 2D slide floor pixel-for-pixel
    const inkFloor = new THREE.Mesh(new THREE.BoxGeometry(1, 0.8, 1), M.paintW);
    inkFloor.position.set(77.5, -0.4, -3.5); inkFloor.visible = false; inkFloor.userData.dyn = true; g.add(inkFloor);
    const NB = 14, boxes = new THREE.InstancedMesh(boxGeo(2, 2, 2), M.cardboard, NB); boxes.castShadow = true; boxes.receiveShadow = true; boxes.frustumCulled = false; boxes.userData.dyn = true; boxes.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(boxes);
    // orange accent cap for irreversible-decision batches (every 5th carton)
    const irrevMat = new THREE.MeshStandardMaterial({ color: ACCENT, roughness: 0.5, emissive: ACCENT, emissiveIntensity: 0.85 });
    const irrevCaps = new THREE.InstancedMesh(boxGeo(2.08, 0.32, 2.08), irrevMat, 4); irrevCaps.frustumCulled = false; irrevCaps.userData.dyn = true; irrevCaps.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(irrevCaps);
    const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.22, 0.22), M.orangeGlow, N); lamps.frustumCulled = false; lamps.userData.dyn = true; lamps.count = 0; lamps.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(lamps);
    const slots = []; for (let k = 0; k < N; k++) { const s = slot(k); slots.push({ x: s.x, z: s.z, side: s.side, r: s.r, zCur: s.z + s.side * 2.4, work: 0, s: 0, ph: k * 1.7, sp: 0.9 + (k % 5) * 0.13, d: 0, hi: false, want: false }); }
    const order = [], LOD = [null, null], m4 = new THREE.Matrix4();
    let travel = 0, arms = null;
    if (!K.robots) { arms = slots.map(function (q, k) { const a = B.r(200 + k); a.position.set(q.x, 0, q.z + (q.r ? -1.6 : 1.6)); a.rotation.y = q.r; a.userData.dyn = true; g.add(a); return a; }); }
    g.userData.setState = function (st, instant) {
      ST.beltMode = (st && !st.parked && !st.inactive && st.beltMode) ? st.beltMode : 'off';
      if (instant) {
        slots.forEach(function (q, k) {
          const act = slotActive(k, ST.beltMode, ST.beltMode === 'dry40' ? (reduced ? 40 : DG.manage) : ST.beltMode === 'org24' ? ORG_COUNT : ST.beltMode === 'bg6' ? 6 : ST.beltMode === 'off' ? 0 : DG.manage);
          q.work = act ? 1 : 0;
          q.zCur = q.z + (act ? 0 : q.side * 2.5);
          q.s = ST.beltMode === 'dry40' && reduced && sinks(k) ? 0.9 : 0;
        });
      }
    };
    function slotActive(k, bm, activeN) {
      if (bm === 'off') return false;
      if (bm === 'org24') return isOrgSlot(k);
      if (bm === 'bg6') return k < 6;
      if (bm === 'build12') return k < 12;
      return k < activeN;
    }
    K.anim.push(function () {
      if (!g.visible) return;
      const dt = ST.dt, bm = ST.beltMode, dry = bm === 'dry40' ? ST.dry : 0, activeN = ST.count;
      const trK = ST.trK, isBuild = ST.trView === 'build', isFar = ST.trView === 'manage' || ST.trView === 'dry' || ST.trView === 'org';
      const morph2D = trK < 0.999 && (isBuild || isFar);
      const ax0 = morph2D ? lerp(isBuild ? 48.5 : 52.0, x0, trK) : x0;
      const ax1 = morph2D ? lerp(isBuild ? 97.5 : 112.0, x1, trK) : x1;
      const aL = ax1 - ax0, acx = (ax0 + ax1) / 2;
      const az = morph2D ? lerp(isBuild ? -6.0 : -10.0, z, trK) : z;
      const aShipX = morph2D ? lerp(isBuild ? 104.0 : 119.0, x1 + 6, trK) : x1 + 6;
      const aShipZ = morph2D ? lerp(isBuild ? -5.0 : -10.0, z, trK) : z;
      beltGrp.position.set(acx, 0, az); beltGrp.scale.set(aL / L, 1, 1);
      shipGrp.position.set(aShipX, 0, aShipZ);
      const showInkFloor = ST.ink > 0.5 && (isBuild || isFar);
      inkFloor.visible = showInkFloor;
      if (showInkFloor) {
        if (isBuild) { inkFloor.position.set(77.5, -0.4, -3.5); inkFloor.scale.set(80, 1, 21); }
        else { inkFloor.position.set(78.0, -0.4, -25.0); inkFloor.scale.set(152, 1, 74); }
      }
      const beltSp = bm === 'off' ? 0 : bm === 'bg6' ? 0.8 : lerp(3.2, 0.55, dry);
      travel += dt * beltSp; beltT.tex.offset.x = -travel / 10;
      let irrevN = 0, gateWant = 0, gateMode = 'off';
      const gateXCur = morph2D && isBuild ? lerp(87.0, LINE.gateX, trK) : LINE.gateX;
      for (let i = 0; i < NB; i++) {
        const u = (i / NB + travel / (aL - 3)) % 1, s = bm === 'off' ? 0.001 : smooth(Math.min(u, 1 - u) / 0.025);
        const bx = ax0 + 1.5 + u * (aL - 3), bz = az + (i % 3 - 1) * 0.4;
        m4.makeScale(s, s, s).setPosition(bx, 4.0 + 1.0 * s, bz); boxes.setMatrixAt(i, m4);
        // Every 7th box is an irreversible-decision batch (orange cap); gate lights up ONLY for it OR end-of-chain grouped confirmation
        if (i % 7 === 0 && irrevN < 4) {
          m4.makeScale(s, s, s).setPosition(bx, 4.0 + 2.02 * s, bz); irrevCaps.setMatrixAt(irrevN++, m4);
          if (bm === 'build12' && Math.abs(bx - gateXCur) < 3.6) { gateWant = 1; gateMode = 'irr'; }
        }
        if (bm === 'build12' && u > 0.93 && i === 3) { gateWant = Math.max(gateWant, 0.9); if (gateMode === 'off') gateMode = 'end'; }
      }
      boxes.instanceMatrix.needsUpdate = true;
      irrevCaps.count = bm === 'build12' ? irrevN : 0; irrevCaps.visible = irrevCaps.count > 0; irrevCaps.instanceMatrix.needsUpdate = true;
      ST.gateLit = reduced ? (bm === 'build12' ? 1 : 0) : damp(ST.gateLit, bm === 'build12' ? gateWant : 0, 7, dt);
      ST.gateMode = bm === 'build12' ? (reduced ? 'irr' : gateMode) : 'off';
      const cp = K.camPos, near = K.robotNear != null ? K.robotNear : K.quality === 'low' ? 0 : 46, fk = (K.camFov || 36) / 36, cap = K.quality === 'high' ? 10 : 6, rate = 1 - 0.55 * dry;
      let nlamp = 0; order.length = 0;
      const hideReserve = ST.ink > 0.5;
      let orgIdx = 0;
      slots.forEach(function (q, k) {
        const act = slotActive(k, bm, activeN);
        const oi = act ? orgIdx++ : -1;
        const targetZ = q.z + (act ? 0 : q.side * 2.5);
        const sl = (act && k === ST.stall) ? ST.stallK : (bm === 'dry40' && act && sinks(k)) ? dry : 0;
        if (reduced) { q.work = act ? 1 : 0; q.zCur = targetZ; q.s = sl; }
        else { q.work = damp(q.work, act ? 1 : 0, 4.5, dt); q.zCur = damp(q.zCur, targetZ, 4.2, dt); q.s = damp(q.s, sl, 4, dt); q.ph += dt * q.sp * rate * q.work * (1 - q.s); }
        let rx = q.x, rz = q.zCur;
        if (morph2D && act) {
          if (isBuild && k < 12) {
            rx = lerp(ST_2D_BUILD[k >> 1], q.x, trK);
            rz = lerp(-6.0 + q.side * 5.4, q.zCur, trK);
          } else if (isFar) {
            let x2 = q.x, z2 = q.zCur;
            if (ST.trView === 'org' && oi >= 0 && oi < 24) {
              const b = oi % 3, j = Math.floor(oi / 3);
              x2 = ORG_2D_X[j >> 1]; z2 = BZ_2D_FAR[b] + ((j % 2) ? 5.6 : -5.6);
            } else {
              const b = k < 14 ? 0 : k < 28 ? 1 : 2, j = k - b * 14;
              x2 = ST_2D_FAR[j >> 1]; z2 = BZ_2D_FAR[b] + ((j % 2) ? 5.6 : -5.6);
            }
            rx = lerp(x2, q.x, trK); rz = lerp(z2, q.zCur, trK);
          }
        }
        q.rx = rx; q.rz = rz;
        if (hideReserve && !act) { if (arms) arms[k].visible = false; return; }
        if (arms) { const a = arms[k]; a.visible = true; a.position.set(rx, 0, rz + (q.r ? -1.6 : 1.6)); a.scale.set(1, 1 - 0.35 * q.s, 1); return; }
        q.d = cp ? Math.hypot(rx - cp.x, 3 - cp.y, rz - cp.z) * fk : 1e3; q.want = q.d < (q.hi ? near * 1.12 : near); order.push(q);
        if (q.s > 0.04) { const p = 0.75 + 0.25 * Math.sin(ST.last * 3 + k); m4.makeScale(q.s * p, q.s, q.s).setPosition(rx, 5.5, rz); lamps.setMatrixAt(nlamp++, m4); }
      });
      lamps.count = nlamp; lamps.visible = nlamp > 0; lamps.instanceMatrix.needsUpdate = true; if (arms) return;
      order.sort((a, b) => a.d - b.d); let n0 = 0, n1 = 0; order.forEach(function (q, i) { q.hi = q.want && i < cap; if (q.hi) n0++; else n1++; });
      if (n0 && !LOD[0]) g.add(LOD[0] = bake(0, N)); if (n1 && !LOD[1]) g.add(LOD[1] = bake(1, N)); n0 = n1 = 0;
      order.forEach(function (q) {
        const mesh = LOD[q.hi ? 0 : 1], i = q.hi ? n0++ : n1++, c = q.ph * 0.55, kl = Math.pow(Math.max(0, Math.sin(c)), 1.4) * q.work, kr = Math.pow(Math.max(0, -Math.sin(c)), 1.4) * q.work, w = mesh.geometry.attributes.aW.array;
        // ALWAYS scale = 1.0 (never shrink robots to zero!)
        m4.makeRotationY(q.r).setPosition(q.rx, 0, q.rz); mesh.setMatrixAt(i, m4); w[i * 3] = kl * (1 - q.s); w[i * 3 + 1] = kr * (1 - q.s); w[i * 3 + 2] = q.s;
      });
      [n0, n1].forEach(function (n, k) { const mesh = LOD[k]; if (!mesh) return; mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; mesh.geometry.attributes.aW.needsUpdate = true; });
      ST.near = n0; ST.far = n1;
    });
    ST.root = g; return g;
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
  function fitWrap(x, text, maxW, px, wt, maxLines) {
    let sz = px;
    const minSz = Math.max(14, Math.floor(px * 0.72));
    while (sz >= minSz) {
      x.font = wt + ' ' + sz + 'px ' + FONT;
      const all = wrapLines(x, text, maxW, 0);
      if (all.length <= maxLines) return { lines: all, px: sz };
      sz -= 2;
    }
    x.font = wt + ' ' + minSz + 'px ' + FONT;
    return { lines: wrapLines(x, text, maxW, maxLines), px: minSz };
  }
  function bar(x, bx, by, bw, bh, lv, short, isOrg, isMeasured) {
    const low = !isMeasured && !isOrg && lv < 0.3, out = !isMeasured && !isOrg && lv < 0.16;
    x.fillStyle = low ? '#e87432' : isOrg ? '#66e0c8' : '#7fe3ff'; x.fillRect(bx + 5, by + 5, (bw - 10) * lv, bh - 10); x.strokeStyle = low ? '#e87432' : isOrg ? '#8ef0dd' : '#cfd6e6'; x.lineWidth = Math.max(3, bh * 0.08); x.strokeRect(bx, by, bw, bh);
    if (isOrg && !isMeasured) { const tx = bx + 5 + (bw - 10) * 0.78; x.strokeStyle = '#ff9d5c'; x.lineWidth = 4; x.beginPath(); x.moveTo(tx, by - 5); x.lineTo(tx, by + bh + 5); x.stroke(); }
    if (out && short) { x.fillStyle = '#ff9d5c'; x.textAlign = 'right'; FIT(x, short, bh * 0.62, 750, bw * 0.6); x.fillText(short, bx + bw - bh * 0.3, by + bh / 2 + 2); x.textAlign = 'left'; }
  }

  // ---- persistent suspended gauge board (`manage`, `dry`, `org`, verification & Doctolib quotes on `decision/build`, dark standby elsewhere in S:dev) ----
  B.dgboard = function () {
    const g = new THREE.Group(), W = 38, H = 17.2, y0 = 8.4, T = DG.board;
    box(g, M.steelD, 0, y0 - 0.4, -0.36, W + 1, H + 0.8, 0.5); [-14, 14].forEach((x) => box(g, M.steelD, x, 0, -0.36, 0.8, y0 - 0.4, 0.6));
    const trim = box(g, M.orangeGlow, 0, y0 - 0.62, 0.02, W + 1, 0.12, 0.12, { noShadow: true }); trim.userData.dyn = true;
    let last = '', dim = 1, dimTo = 1, mode = 'gauges';
    const mat = M.screenMat(1920, 888, function (x, w, h) {
      x.fillStyle = '#090c16'; x.fillRect(0, 0, w, h);
      if (dimTo >= 0.9) {
        x.strokeStyle = 'rgba(127,227,255,.06)'; x.lineWidth = 2;
        for (let gx = 96; gx < w; gx += 96) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, h); x.stroke(); }
        for (let gy = 96; gy < h; gy += 96) { x.beginPath(); x.moveTo(0, gy); x.lineTo(w, gy); x.stroke(); }
        return;
      }
      const L = lang(), org = ST.isOrg;
      if (mode === 'build' || mode === 'quote') {
        const dt = (DG.decision && DG.decision.terms) || {};
        const trD = (k) => (dt[k] ? (dt[k][L] || dt[k].fr || '') : '');
        const lit = ST.gateLit > 0.25;
        x.fillStyle = '#0b1020'; x.fillRect(0, 0, w, h);
        x.strokeStyle = lit ? 'rgba(232,116,50,.6)' : 'rgba(159,230,255,.3)'; x.lineWidth = 4;
        x.strokeRect(18, 18, w - 36, h - 36);
        // Header: title + Illustration badge
        x.textAlign = 'left'; x.textBaseline = 'middle';
        x.fillStyle = '#ffffff'; FIT(x, trD('t.build'), 48, 800, w - 360); x.fillText(trD('t.build'), 42, 66);
        const chip = trD('st.illustration').toUpperCase();
        if (chip) {
          x.font = '750 24px ' + FONT; const cw = x.measureText(chip).width + 36;
          x.save(); x.setLineDash([9, 6]); x.strokeStyle = '#e87432'; x.lineWidth = 3;
          x.beginPath(); x.roundRect(w - cw - 42, 42, cw, 46, 23); x.stroke(); x.restore();
          x.fillStyle = '#ff9d5c'; x.textAlign = 'center'; x.fillText(chip, w - cw / 2 - 42, 66);
        }
        x.fillStyle = 'rgba(159,230,255,.24)'; x.fillRect(42, 108, w - 84, 3);
        // Middle row (y=128..624, height=496): left = 2-way routing rule, right = Doctolib spotlight
        x.textAlign = 'left'; x.textBaseline = 'top';
        const rowY = 128, rowH = 496;
        function drawWay(wx, ww, isIrr) {
          const hot = isIrr ? lit : !lit;
          x.fillStyle = isIrr ? (hot ? 'rgba(232,116,50,.22)' : 'rgba(232,116,50,.11)') : (hot ? 'rgba(127,227,255,.13)' : 'rgba(255,255,255,.045)');
          x.strokeStyle = isIrr ? (hot ? '#ff9d5c' : 'rgba(232,116,50,.55)') : (hot ? '#7fe3ff' : 'rgba(159,230,255,.35)');
          x.lineWidth = hot ? 4 : 2.8;
          x.beginPath(); x.roundRect(wx, rowY, ww, rowH, 16); x.fill(); x.stroke();
          x.fillStyle = isIrr ? '#e87432' : '#7fe3ff'; x.fillRect(wx, rowY, 12, rowH);
          const pre = isIrr ? 'r.irr.' : 'r.rev.';
          const kTxt = trD(pre + 'k').toUpperCase(), tagTxt = trD(pre + 'tag');
          let tw = 0;
          if (tagTxt) {
            x.font = '700 20px ' + FONT; tw = x.measureText(tagTxt).width + 24;
            x.fillStyle = 'rgba(11,16,32,.7)'; x.strokeStyle = isIrr ? 'rgba(255,157,92,.75)' : 'rgba(127,227,255,.68)'; x.lineWidth = 2.2;
            x.beginPath(); x.roundRect(wx + ww - tw - 18, rowY + 21, tw, 36, 18); x.fill(); x.stroke();
            x.fillStyle = isIrr ? '#ffd9c2' : '#cfe8ff'; x.fillText(tagTxt, wx + ww - tw - 6, rowY + 28);
          }
          x.fillStyle = isIrr ? '#ff9d5c' : '#7fe3ff'; FIT(x, kTxt, 26, 800, ww - tw - 58); x.fillText(kTxt, wx + 28, rowY + 27);
          x.fillStyle = '#ffffff'; x.font = '800 38px ' + FONT;
          let ty = rowY + 86;
          wrapLines(x, trD(pre + 't'), ww - 52, 3).forEach((ln) => { x.fillText(ln, wx + 28, ty); ty += 48; });
          x.fillStyle = isIrr ? '#ffe2cc' : '#d5e8ff'; x.font = '560 28px ' + FONT;
          let sy = Math.max(ty + 22, rowY + 240);
          wrapLines(x, trD(pre + 's'), ww - 52, 5).forEach((ln) => { x.fillText(ln, wx + 28, sy); sy += 38; });
        }
        drawWay(42, 504, false);
        drawWay(566, 504, true);
        // Right card: Doctolib orange spotlight (w=786, full text + split + full author/date, ZERO truncation)
        const dx = 1092, dw = w - dx - 42;
        x.fillStyle = 'rgba(232,116,50,.20)'; x.strokeStyle = '#e87432'; x.lineWidth = 4.5;
        x.beginPath(); x.roundRect(dx, rowY, dw, rowH, 16); x.fill(); x.stroke();
        x.fillStyle = '#e87432'; x.fillRect(dx, rowY, 13, rowH);
        x.fillStyle = '#ff9d5c'; x.font = '800 25px ' + FONT; x.fillText(trD('r.doc.k').toUpperCase(), dx + 32, rowY + 30);
        x.fillStyle = '#ffffff'; x.font = '850 50px ' + FONT; x.textAlign = 'right'; x.fillText(trD('r.doc.brand'), dx + dw - 28, rowY + 14);
        x.textAlign = 'left';
        x.fillStyle = '#ffffff';
        const dq = fitWrap(x, trD('r.doc.q'), dw - 60, 40, 750, 4);
        let qy = rowY + 96;
        dq.lines.forEach((ln) => { x.fillText(ln, dx + 32, qy); qy += Math.round(dq.px * 1.3); });
        const splitY = Math.max(qy + 22, rowY + 332);
        x.fillStyle = '#ffd9c2'; x.font = '740 30px ' + FONT;
        wrapLines(x, trD('r.doc.split'), dw - 60, 2).forEach((ln, j) => x.fillText(ln, dx + 32, splitY + j * 38));
        x.fillStyle = '#ffb98a'; FIT(x, trD('r.doc.cite'), 30, 650, dw - 60); x.fillText(trD('r.doc.cite'), dx + 32, rowY + rowH - 52);
        // Bottom full-width spotlight (y=644..852, height=208): Satya Nadella verification quote
        const ny = 644, nh = 208;
        x.fillStyle = 'rgba(127,227,255,.08)'; x.strokeStyle = lit ? '#ff9d5c' : 'rgba(159,230,255,.45)'; x.lineWidth = 3;
        x.beginPath(); x.roundRect(42, ny, w - 84, nh, 14); x.fill(); x.stroke();
        x.fillStyle = lit ? '#ff9d5c' : '#e87432'; x.fillRect(42, ny, 12, nh);
        x.fillStyle = '#ffffff';
        const nq = fitWrap(x, trD('l.nadella'), w - 150, 42, 720, 2);
        nq.lines.forEach((ln, j) => x.fillText(ln, 76, ny + (nq.lines.length > 1 ? 22 : 34) + j * Math.round(nq.px * 1.24)));
        const sig = '— ' + trD('l.nadella.cite');
        x.fillStyle = '#ffb98a'; FIT(x, sig, 34, 650, w - 150); x.fillText(sig, 76, ny + nh - 54);
        return;
      }
      x.fillStyle = '#0c0f1c'; x.fillRect(0, 0, w, h); x.textBaseline = 'middle'; x.textAlign = 'left';
      const tt = (org ? T.titleOrg : ST.isDry ? T.title : T.title0)[L]; x.fillStyle = '#fff3e2'; FIT(x, tt, org ? 58 : 64, 680, w - 140); x.fillText(tt, 70, org ? 56 : 70); x.fillStyle = 'rgba(255,255,255,.28)'; x.fillRect(70, org ? 102 : 122, w - 140, 4);
      x.fillStyle = '#fff'; x.font = '750 ' + (org ? 182 : 250) + 'px ' + FONT; const n = String(ST.count); x.fillText(n, 66, org ? 198 : 390); const cw = x.measureText(n).width; x.font = '560 ' + (org ? 58 : 72) + 'px ' + FONT; x.fillText(T.agents[L], 66 + cw + 20, org ? 240 : 444);
      const lx = org ? 760 : 720, bx = org ? 1200 : 1190, bw = w - 70 - bx, bh = org ? 48 : 64, lMax = bx - lx - 28;
      T.gauges.forEach(function (gk, i) { const y = (org ? 152 : 188) + i * (org ? 66 : 92); x.fillStyle = '#fff3e2'; FIT(x, gk[L], org ? 44 : 50, 620, lMax); x.fillText(gk[L], lx, y + 2); bar(x, bx, y - bh / 2, bw, bh, ST.lev[i], T.short[L].toUpperCase(), org, false); });
      if (T.measured && T.measured.length) {
        x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(lx, org ? 328 : 428, w - 70 - lx, 2);
        T.measured.forEach(function (mk, j) {
          const y = (org ? 372 : 482) + j * (org ? 114 : 144);
          x.fillStyle = '#fff3e2'; FIT(x, mk.label[L], org ? 44 : 50, 620, lMax); x.fillText(mk.label[L], lx, y + 2);
          bar(x, bx, y - bh / 2, bw, bh, mk.level, '', org, true);
          if (mk.sub && mk.sub[L]) {
            x.fillStyle = org ? '#c8f5eb' : '#cfe8ff'; FIT(x, mk.sub[L], org ? 28 : 32, 560, bw); x.fillText(mk.sub[L], bx, y + (org ? 46 : 58));
          }
        });
      }
      if (org && T.pills) {
        let px = 70; const py = 310;
        T.pills.forEach(function (pl) {
          const s = pl[L]; x.font = '700 30px ' + FONT; const pw = x.measureText(s).width + 36;
          x.fillStyle = 'rgba(102,224,200,.16)'; x.strokeStyle = '#66e0c8'; x.lineWidth = 3;
          x.beginPath(); x.roundRect(px, py - 24, pw, 48, 24); x.fill(); x.stroke();
          x.fillStyle = '#aef7e8'; x.fillText(s, px + 18, py + 1); px += pw + 14;
        });
        if (T.resK && T.resList) {
          const rx = 70, ry = 352, rw = lx - 100, rh = 190;
          x.fillStyle = 'rgba(102,224,200,.09)'; x.strokeStyle = 'rgba(102,224,200,.42)'; x.lineWidth = 2.6;
          x.beginPath(); x.roundRect(rx, ry, rw, rh, 14); x.fill(); x.stroke();
          x.fillStyle = '#e87432'; x.fillRect(rx, ry, 9, rh);
          x.fillStyle = '#aef7e8'; FIT(x, T.resK[L].toUpperCase(), 21, 750, rw - 38); x.fillText(T.resK[L].toUpperCase(), rx + 24, ry + 26);
          const listTxt = T.resList.map((r) => r[L]).join(' · ');
          x.fillStyle = '#ffffff'; FIT(x, listTxt, 28, 700, rw - 38); x.fillText(listTxt, rx + 24, ry + 64);
          if (T.measured && T.measured.length) {
            T.measured.forEach(function (mk, j) {
              const line = mk.label[L] + ' : ' + (mk.sub ? mk.sub[L] : '');
              x.fillStyle = '#ffd9c2'; FIT(x, line, 24, 620, rw - 38); x.fillText(line, rx + 24, ry + 104 + j * 34);
            });
          }
          if (T.resNote && T.resNote[L]) {
            x.fillStyle = 'rgba(255,255,255,.78)'; FIT(x, T.resNote[L], 20, 500, rw - 38); x.fillText(T.resNote[L], rx + 24, ry + 170);
          }
        }
        const gt = T.gain[L]; x.fillStyle = '#ffd9c2'; FIT(x, gt, 40, 740, lx - 96); x.fillText(gt, 70, 590);
        x.fillStyle = 'rgba(255,255,255,.76)'; x.textAlign = 'right'; FIT(x, T.note[L], 29, 500, w - 140); x.fillText(T.note[L], w - 70, 638); x.textAlign = 'left';
        // Prominent full-width quote strip for Stack Overflow 2026 / Chandrasekar (ZERO truncation, wrapped cleanly)
        if (T.src && T.src[L]) {
          const sy = 674, sh = 188, parts = String(T.src[L]).split(' — ');
          const qTxt = parts[0], cTxt = parts.length > 1 ? '— ' + parts.slice(1).join(' — ') : '';
          x.fillStyle = 'rgba(127,227,255,.09)'; x.strokeStyle = 'rgba(159,230,255,.42)'; x.lineWidth = 3;
          x.beginPath(); x.roundRect(70, sy, w - 140, sh, 14); x.fill(); x.stroke();
          x.fillStyle = '#e87432'; x.fillRect(70, sy, 12, sh);
          x.textBaseline = 'top';
          x.fillStyle = '#ffffff';
          const sq = fitWrap(x, qTxt, w - 210, 40, 700, 2);
          sq.lines.forEach((ln, j) => x.fillText(ln, 106, sy + (sq.lines.length > 1 ? 18 : 28) + j * Math.round(sq.px * 1.2)));
          if (cTxt) {
            x.fillStyle = '#9fe6ff'; FIT(x, cTxt, 34, 650, w - 210); x.fillText(cTxt, 106, sy + sh - 50);
          }
        }
      } else {
        x.fillStyle = 'rgba(255,255,255,.76)'; x.textAlign = 'right'; FIT(x, T.note[L], 34, 500, w - 140); x.fillText(T.note[L], w - 70, 822); x.textAlign = 'left';
      }
    }, 1.25);
    mat.roughness = 0.85; mat.metalness = 0.0;
    M.plane(g, mat, 0, y0 + H / 2, 0, W, H);
    g.userData.setState = function (st, instant) {
      dimTo = (st && (st.dim || st.parked || st.inactive)) ? 1 : 0;
      if (st && !st.parked && !st.inactive) mode = st.mode || 'gauges';
      if (instant) dim = dimTo;
    };
    K.anim.push(function () {
      if (!g.visible) return;
      dim = reduced ? dimTo : damp(dim, dimTo, 4.5, ST.dt);
      mat.emissiveIntensity = lerp(1.22, 0.02, dim); trim.visible = dim < 0.7;
      const off = dimTo >= 0.9 ? '1' : '0';
      const key = off + mode + (off === '1' ? '' : lang() + ((mode === 'build' || mode === 'quote') ? (ST.gateLit > 0.25 ? '1' : '0') : ST.isDry + ST.isOrg + ST.count + ST.lev.map((l) => Math.round(l * 260)).join()));
      if (key !== last) { last = key; mat.userData.t.set(); }
    });
    return g;
  };

  // ---- persistent conductor on its podium (`spec`, `build`, `manage`, `dry`, `org`, standby elsewhere) ----
  B.dgcond = function () {
    const g = new THREE.Group(); M.sh(cyl(g, M.steelD, 0, 0, 0, 3.4, 1.3, 28)); cyl(g, M.paintY, 0, 1.3, 0, 3.4, 0.07, 28); M.sh(box(g, M.paintW, 0, 1.3, 2.7, 3.4, 3.1, 0.8));
    const r = B.r(77); r.userData.ps = 1; r.userData.dyn = true; r.position.y = 1.3; g.add(r);
    let active = false;
    g.userData.setState = function (st) { active = !!(st && st.active && !st.parked && !st.inactive); };
    K.anim.push(function (t) { r.visible = g.visible; if (g.visible) r.rotation.y = active ? Math.sin(t * 0.8) * 0.35 : damp(r.rotation.y, 0, 4, ST.dt); });
    return g;
  };

  // ---- persistent control desk of the developer (`manage`, `dry`, `org`, standby elsewhere) ----
  B.dgdesk = function () {
    const g = new THREE.Group(), T = DG.board; M.sh(box(g, M.paintW, 0, 2.8, 0, 12, 0.5, 4)); [[-5.5, -1.7], [5.5, -1.7], [-5.5, 1.7], [5.5, 1.7]].forEach((q) => box(g, M.steelD, q[0], 0, q[1], 0.35, 2.8, 0.35));
    let last = '', dim = 1, dimTo = 1;
    const mat = M.screenMat(768, 200, function (x, w, h) {
      x.fillStyle = '#090c16'; x.fillRect(0, 0, w, h);
      if (dimTo >= 0.9) return;
      const L = lang(), org = ST.isOrg; x.fillStyle = '#0c0f1c'; x.fillRect(0, 0, w, h); x.textBaseline = 'middle'; x.textAlign = 'left';
      T.gauges.forEach(function (gk, i) { const x0 = i * 256; x.fillStyle = '#fff3e2'; FIT(x, gk[L], 46, 620, 216); x.fillText(gk[L], x0 + 20, 56); bar(x, x0 + 20, 104, 216, 62, ST.lev[i], T.short[L].toUpperCase(), org); });
    }, 1.3);
    mat.roughness = 0.84; mat.metalness = 0.0;
    [-3.9, 0, 3.9].forEach(function (x, i) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.65), mat), uv = p.geometry.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / 3);
      p.position.set(x, 5.1, -1.2); p.rotation.x = -0.12; g.add(p); const b = box(g, M.steelD, x, 3.72, -1.32, 3.6, 2.8, 0.18); b.rotation.x = -0.12; box(g, M.steelD, x, 3.3, -1.3, 0.3, 0.6, 0.3, { noShadow: true });
    });
    g.userData.setState = function (st, instant) { dimTo = (st && (st.dim || st.parked || st.inactive)) ? 1 : 0; if (instant) dim = dimTo; };
    K.anim.push(function () {
      if (!g.visible) return;
      dim = reduced ? dimTo : damp(dim, dimTo, 4.5, ST.dt);
      mat.emissiveIntensity = lerp(1.3, 0.02, dim);
      const off = dimTo >= 0.9 ? '1' : '0';
      const key = off + (off === '1' ? '' : lang() + ST.isOrg + ST.lev.map((l) => Math.round(l * 130)).join());
      if (key !== last) { last = key; mat.userData.t.set(); }
    });
    return g;
  };

  // ---- persistent Spec (②) & Plan (③) boards on the S:dev rail with luminous flow arrows & orange validation stamps ----
  function makeDocBoard(isPlan) {
    return function () {
      const g = new THREE.Group(), W = 8.4, H = 12.6, y0 = 1.2;
      M.sh(box(g, M.steelD, 0, y0 - 0.3, -0.28, W + 0.6, H + 0.6, 0.42));
      [-2.8, 2.8].forEach((x) => { M.sh(box(g, M.steelD, x, 0, -0.28, 0.45, y0, 0.5)); box(g, M.steelD, x, 0, -0.28, 1.8, 0.2, 1.1); });
      const mat = M.screenMat(560, 840, function (x, w, h) {
        x.fillStyle = '#0c1224'; x.fillRect(0, 0, w, h);
        x.strokeStyle = 'rgba(159,230,255,.35)'; x.lineWidth = 4; x.strokeRect(18, 18, w - 36, h - 36);
        x.fillStyle = '#ff9d5c'; x.textAlign = 'left'; x.textBaseline = 'top';
        FIT(x, dTerm(isPlan ? 'z.plan' : 'z.spec'), 48, 760, w - 76); x.fillText(dTerm(isPlan ? 'z.plan' : 'z.spec'), 40, 44);
        x.fillStyle = 'rgba(159,230,255,.3)'; x.fillRect(40, 114, w - 80, 3);
        if (!isPlan) {
          for (let i = 0; i < 8; i++) {
            const ly = 152 + i * 64, lw = (i % 3 === 0 ? 0.82 : i % 3 === 1 ? 0.64 : 0.74) * (w - 84);
            x.fillStyle = i === 0 || i === 4 ? '#9fe6ff' : 'rgba(218,228,248,.68)';
            x.beginPath(); x.roundRect(42, ly, lw, i === 0 || i === 4 ? 18 : 13, 6); x.fill();
          }
        } else {
          for (let i = 0; i < 5; i++) {
            const ly = 156 + i * 96, done = i < 2;
            x.strokeStyle = done ? '#e87432' : '#9fe6ff'; x.lineWidth = 5; x.strokeRect(44, ly, 42, 42);
            if (done) { x.strokeStyle = '#ff9d5c'; x.lineWidth = 7; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(52, ly + 21); x.lineTo(62, ly + 32); x.lineTo(79, ly + 10); x.stroke(); }
            x.fillStyle = '#e8eefc'; x.beginPath(); x.roundRect(106, ly + 6, (w - 160) * (i % 2 ? 0.72 : 0.92), 14, 6); x.fill();
            x.fillStyle = 'rgba(159,230,255,.5)'; x.beginPath(); x.roundRect(106, ly + 28, (w - 160) * 0.52, 10, 5); x.fill();
          }
        }
        // Orange human-validation stamp bottom right
        const sx = w - 108, sy = h - 108;
        x.fillStyle = 'rgba(232,116,50,.18)'; x.strokeStyle = '#e87432'; x.lineWidth = 6;
        x.beginPath(); x.arc(sx, sy, 52, 0, TAU); x.fill(); x.stroke();
        x.strokeStyle = '#ff9d5c'; x.lineWidth = 9; x.lineCap = 'round'; x.lineJoin = 'round';
        x.beginPath(); x.moveTo(sx - 22, sy + 2); x.lineTo(sx - 6, sy + 20); x.lineTo(sx + 24, sy - 18); x.stroke();
      }, 1.15);
      mat.roughness = 0.85; mat.metalness = 0.0;
      M.plane(g, mat, 0, y0 + H / 2, 0, W, H);
      // luminous flow arrow on the left edge (①->② or ②->③)
      const arr = new THREE.Group(); arr.userData.dyn = true;
      const am = new THREE.MeshStandardMaterial({ color: ACCENT, roughness: 0.4, emissive: ACCENT, emissiveIntensity: 1.8 });
      const ay = isPlan ? 7.5 : 10.2, ax = -W / 2 - 2.0;
      const shaft = box(arr, am, ax, ay, 0, 3.0, 0.24, 0.24, { noShadow: true }); shaft.userData.dyn = true;
      const h1 = strut(arr, am, [ax + 1.5, ay + 0.12, 0], [ax + 0.7, ay + 0.85, 0], 0.14); h1.userData.dyn = true;
      const h2 = strut(arr, am, [ax + 1.5, ay + 0.12, 0], [ax + 0.7, ay - 0.62, 0], 0.14); h2.userData.dyn = true;
      g.add(arr);
      let dim = 1, dimTo = 1, arrOn = false, lastL = '';
      g.userData.setState = function (st, instant) {
        dimTo = (st && (st.dim || st.parked || st.inactive)) ? 1 : 0;
        arrOn = !!(st && st.arrows && !dimTo);
        if (instant) { dim = dimTo; arr.visible = arrOn; }
      };
      K.anim.push(function () {
        if (!g.visible) return;
        const L = lang(); if (L !== lastL) { lastL = L; mat.userData.t.set(); }
        dim = reduced ? dimTo : damp(dim, dimTo, 4.5, ST.dt);
        mat.emissiveIntensity = lerp(1.15, 0.10, dim);
        arr.visible = arrOn && dim < 0.7;
      });
      return g;
    };
  }
  B.specBoard = makeDocBoard(false);
  B.planBoard = makeDocBoard(true);
  B.dgknow = B.specBoard; B.dgsheet = function (i) { return makeDocBoard(!!i)(); };

  // ---- persistent human decision gate on the belt (lights orange ONLY for irreversible batch or end-of-chain confirm) ----
  B.dggate = function () {
    const g = new THREE.Group();
    [-3.7, 3.7].forEach((z) => M.sh(box(g, M.steelD, 0, 0, z, 0.65, 8.2, 0.65)));
    M.sh(box(g, M.steelD, 0, 8.2, 0, 0.85, 0.65, 8.1));
    const barMat = new THREE.MeshStandardMaterial({ color: 0x2b2d34, roughness: 0.4, emissive: ACCENT, emissiveIntensity: 0.02 });
    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 6.9), barMat);
    lightBar.position.set(0, 7.98, 0); lightBar.userData.dyn = true; g.add(lightBar);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.6, 0.16), barMat); sideL.position.set(0.32, 5.2, 3.35); sideL.userData.dyn = true; g.add(sideL);
    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.6, 0.16), barMat); sideR.position.set(0.32, 5.2, -3.35); sideR.userData.dyn = true; g.add(sideR);
    // Two-line header plaque facing the south camera (only illuminated during 45 build)
    let showSign = false, lastKey = '';
    const signBox = M.sh(box(g, M.steelD, 0, 8.95, 3.85, 11.4, 2.3, 0.28)); signBox.userData.dyn = true;
    const signMat = M.screenMat(1024, 200, function (x, w, h) {
      const lit = ST.gateLit > 0.25;
      x.fillStyle = lit ? '#1d120c' : '#0c101d'; x.fillRect(0, 0, w, h);
      x.strokeStyle = lit ? '#e87432' : 'rgba(159,230,255,.35)'; x.lineWidth = lit ? 7 : 3;
      x.strokeRect(8, 8, w - 16, h - 16);
      x.textAlign = 'center'; x.textBaseline = 'middle';
      const t1 = dTerm('l.gate'), t2 = (DC && DC.terms['l.gate.s']) ? dTerm('l.gate.s') : '';
      x.fillStyle = lit ? '#ffb98a' : '#ffffff'; FIT(x, t1, 56, 750, w - 60); x.fillText(t1, w / 2, t2 ? 66 : h / 2);
      if (t2) { x.fillStyle = lit ? '#ffd9c2' : '#9fe6ff'; FIT(x, t2, 32, 560, w - 56); x.fillText(t2, w / 2, 140); }
    }, 1.15);
    signMat.roughness = 0.85; signMat.metalness = 0.0;
    const signFace = M.plane(g, signMat, 0, 10.1, 4.01, 11.1, 2.05); signFace.userData.dyn = true;
    g.userData.setState = function (st) { showSign = !!(st && st.sign && !st.parked && !st.inactive); };
    K.anim.push(function () {
      if (!g.visible) return;
      const k = ST.gateLit;
      barMat.emissiveIntensity = lerp(0.02, 2.4, k);
      barMat.color.setHex(k > 0.25 ? ACCENT : 0x2b2d34);
      const visSign = showSign && ST.ink <= 0.5;
      signBox.visible = signFace.visible = visSign;
      if (visSign) {
        signMat.emissiveIntensity = lerp(0.95, 1.35, k);
        const key = lang() + (k > 0.25 ? '1' : '0');
        if (key !== lastKey) { lastKey = key; signMat.userData.t.set(); }
      }
    });
    return g;
  };
  B.dgship = function () { const g = new THREE.Group(); g.userData.dyn = true; return g; }; // ship pile is part of persistent devBelt

  // ========================================================================================================
  // Persistent S:dev workshop objects (chapters 41-50): zero spawn, zero scale-to-0 on robots
  // ========================================================================================================
  const DC = DG.decision || null;
  const dTerm = (k) => (DC && DC.terms[k] ? (DC.terms[k][lang()] || DC.terms[k].fr) : k);
  const t2 = (k) => (DG.two && DG.two[k] ? (DG.two[k][lang()] || DG.two[k].fr) : k);
  const trG = (o) => (o == null ? '' : typeof o === 'string' ? o : (o[lang()] || o.fr || o.en || ''));
  const fmtNum = (n, L, dec) => {
    if (dec) {
      const r = Math.round(+n * 10) / 10, whole = Math.floor(r), frac = Math.round((r - whole) * 10);
      const s = String(whole).replace(/\B(?=(\d{3})+$)/g, L === 'fr' ? '\u202f' : ',');
      return frac ? s + (L === 'fr' ? ',' : '.') + frac : s;
    }
    return String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, L === 'fr' ? '\u202f' : ',');
  };
  const fmtHrs = (m, L) => '≈\u00a0' + fmtNum(Math.max(1, Math.round(m / 60)), L) + '\u00a0h';

  // ---- humanoid companion agent shared across S:dev (always scale 1.0, glides on floor) ----
  B.dcagent = function () {
    const g = new THREE.Group(); M.sh(cyl(g, M.steelD, 0, 0, 0, 1.5, 0.28, 22));
    const r = B.r(81); r.userData.ps = 1; r.userData.dyn = true; r.position.y = 0.28; g.add(r);
    let mode = 'idle';
    g.userData.setState = function (st) { mode = st && st.mode ? st.mode : 'idle'; };
    K.anim.push(function (t) {
      r.visible = g.visible;
      if (!g.visible) return;
      if (mode === 'blind' && ST.blindQ) {
        const q = ST.blindQ;
        r.rotation.y = lerp(-0.2, 0.85, q.turn) + (q.show[0] - q.show[1]) * 0.14 + Math.sin(t * 10) * 0.1 * q.work;
      } else {
        r.rotation.y = damp(r.rotation.y, 0, 5, ST.dt);
      }
    });
    return g;
  };

  // ---- 41 `decision/blind`: persistent cinema screen (video + FR dub audio + subtitles + standby dim) ----
  B.cineScreen = B.dcclip = function () {
    const g = new THREE.Group(), W = 24.8, H = 10.1, y0 = 2.6;
    M.sh(box(g, M.steelD, 0, y0 - 0.4, -0.35, W + 1.0, H + 0.8, 0.52));
    [-9.5, 9.5].forEach((x) => M.sh(box(g, M.steelD, x, 0, -0.35, 0.7, y0 - 0.4, 0.6)));
    const trim = box(g, M.orangeGlow, 0, y0 - 0.62, 0.02, W + 1.0, 0.12, 0.12, { noShadow: true }); trim.userData.dyn = true;
    const clip = DC && DC.clip, subs = (DC && DC.subs) || {};
    let vid = null, poster = null, booted = false, lastDraw = 0, dim = 0, dimTo = 0, clipAudio = true, clipPaused = false, fbSubKey = null;
    const dubs = {};
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 420;
    const cx = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const mat = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.78, metalness: 0.0, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.25 });
    M.plane(g, mat, 0, y0 + H / 2, 0, W, H);
    function activeDub() { const d = dubs[lang()]; return d && !d.__err ? d : null; }
    function stopDubs() { for (const k in dubs) { dubs[k].pause(); try { dubs[k].currentTime = 0; } catch (e) { /* ignore */ } } }
    function subLine(l, t) { const list = subs[l] || []; for (let i = 0; i < list.length; i++) if (t >= list[i].a && t < list[i].b) return list[i].t; return ''; }
    function clearFbSub() { if (fbSubKey !== null) { fbSubKey = null; ST.clipSub = null; try { window.postMessage({ source: 'slide', slide: 'decision', type: 'clip-sub', fr: '', en: '' }, '*'); } catch (e) { /* ignore */ } } }
    function finishFallbackClip() {
      stopSound(); dimTo = 0.72; if (!ST.blindPhase) ST.blindT0 = ST.time; ST.blindPhase = 1;
      if (K.setViewPreset) K.setViewPreset('blind2');
      try { window.postMessage({ source: 'slide', slide: 'decision', type: 'clip-end' }, '*'); } catch (e) { /* ignore */ }
    }
    function ensurePoster() {
      if (poster || !clip || !clip.poster) return;
      poster = new Image(); poster.onload = drawScreen; poster.src = clip.poster;
    }
    function bootMedia() {
      if (booted || !clip) return;
      booted = true;
      ensurePoster();
      if (clip.src && !reduced) {
        vid = document.createElement('video'); vid.muted = true; vid.defaultMuted = true; vid.loop = false; vid.playsInline = true; vid.preload = 'auto';
        vid.addEventListener('loadeddata', function () { drawScreen(); });
        vid.addEventListener('ended', function () {
          if (ST.clipSound) {
            finishFallbackClip();
          } else if (dimTo < 0.5 && g.visible) {
            try { vid.currentTime = clip.start || 0; } catch (e) { /* ignore */ }
            const p = vid.play(); if (p && p.catch) p.catch(function () {});
          }
        });
        vid.src = clip.src;
        if (clip.audio) Object.keys(clip.audio).forEach(function (l) {
          const a = document.createElement('audio'); a.preload = 'auto';
          a.addEventListener('error', function () { a.__err = true; });
          a.src = clip.audio[l]; dubs[l] = a;
        });
      }
    }
    function slideVideoEl() {
      try {
        const f = document.querySelector('#stage iframe.on');
        return (f && f.contentDocument && f.contentDocument.querySelector('.dc-clip video')) || null;
      } catch (e) { return null; }
    }
    function slideVideo() {
      const v = slideVideoEl();
      if (!v || v.readyState < 2 || v.videoWidth <= 0) return null;
      const start = (clip && clip.start) || 0;
      if (v.paused && v.currentTime <= start + 0.05 && !(v.parentElement && v.parentElement.classList.contains('is-playing'))) return null;
      return v;
    }
    function stopSound() {
      ST.clipSound = false; clipPaused = false;
      clearFbSub();
      if (vid) vid.muted = true;
      stopDubs();
    }
    function pauseClip() {
      clipPaused = true;
      if (!slideVideoEl()) {
        if (vid && !vid.paused) vid.pause();
        for (const k in dubs) dubs[k].pause();
      }
    }
    function resumeClip(withAudio) {
      clipPaused = false; clipAudio = withAudio !== false;
      if (slideVideoEl()) { ST.clipSound = true; return; }
      if (!vid || reduced) return;
      ST.clipSound = true;
      const d = clipAudio ? activeDub() : null;
      vid.muted = !clipAudio || !!d;
      const pv = vid.play(); if (pv && pv.catch) pv.catch(function () {});
      if (d) { const pd = d.play(); if (pd && pd.catch) pd.catch(function () {}); }
    }
    function setClipSound(on) {
      clipAudio = !!on;
      if (slideVideoEl() || !vid) return;
      const d = clipAudio ? activeDub() : null;
      vid.muted = !clipAudio || !!d;
      if (!d) stopDubs();
      else if (ST.clipSound && !clipPaused && !vid.paused) {
        const ct = Math.max(0, vid.currentTime - (clip ? clip.start : 0));
        try { d.currentTime = ct; } catch (e) { /* ignore */ }
        const pd = d.play(); if (pd && pd.catch) pd.catch(function () {});
      }
    }
    function playSound(withAudio) {
      clipAudio = withAudio !== false; clipPaused = false;
      // When the live 2D slide iframe is same-origin and unpaused, IT owns clip audio, presenter clip-sub and clip-end.
      if (slideVideoEl()) { dimTo = 0; ST.clipSound = true; return; }
      bootMedia();
      if (!vid || reduced) return;
      dimTo = 0; ST.clipSound = true;
      if (K.silenceSlideClip) K.silenceSlideClip();
      try { vid.currentTime = clip.start || 0; } catch (e) { /* ignore */ }
      const d = clipAudio ? activeDub() : null; vid.muted = !clipAudio || !!d;
      const pv = vid.play(); if (pv && pv.catch) pv.catch(function () { stopSound(); });
      if (d) {
        stopDubs();
        try { d.currentTime = 0; } catch (e) { /* ignore */ }
        const pd = d.play(); if (pd && pd.catch) pd.catch(function () { stopSound(); });
      }
    }
    function stopAll() {
      stopSound();
      if (vid && !vid.paused) vid.pause();
    }
    ST.clipCtrl = { playSound: playSound, stopSound: stopSound, pause: pauseClip, resume: resumeClip, setSound: setClipSound, stop: stopAll, setDim: function (v) { dimTo = clamp(+v || 0, 0, 1); } };
    g.userData.setState = function (st, instant) {
      if (!st || st.inactive) { stopAll(); dimTo = 1; if (instant) dim = 1; return; }
      if (st.dim || st.parked) { stopSound(); dimTo = typeof st.dim === 'number' ? clamp(st.dim, 0, 1) : 1; if (instant) dim = dimTo; return; }
      dimTo = 0; ST.blindPhase = 0; ST.blindRefs = 0; ST.beat = null;
      if (instant) dim = 0;
      ensurePoster();
      if (!slideVideoEl()) bootMedia();
    };
    function drawScreen() {
      const w = cv.width, h = cv.height, L = lang();
      cx.fillStyle = '#0c0f1c'; cx.fillRect(0, 0, w, h);
      if (g.visible && dimTo < 0.5) ensurePoster();
      const start = (clip && clip.start) || 0;
      const fbVid = vid && vid.readyState >= 2 && vid.videoWidth > 0 && !(vid.paused && vid.currentTime <= start + 0.05 && !ST.clipSound) ? vid : null;
      const sv = slideVideo(), srcVid = sv || fbVid;
      if (srcVid) { cx.drawImage(srcVid, 0, 0, w, h); }
      else if (poster && poster.complete && poster.naturalWidth > 0) { cx.drawImage(poster, 0, 0, w, h); }
      else {
        cx.fillStyle = '#141a2e'; cx.fillRect(0, 0, w, h);
        [360, 664].forEach(function (px, i) { cx.fillStyle = '#233252'; cx.fillRect(px - 80, 95, 160, 200); cx.strokeStyle = i === 0 ? '#e87432' : '#7fe3ff'; cx.lineWidth = 6; cx.strokeRect(px - 80, 95, 160, 200); cx.fillStyle = '#fff'; cx.font = '750 110px ' + FONT; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(i ? 'B' : 'A', px, 195); });
        cx.fillStyle = 'rgba(255,255,255,.85)'; cx.font = '600 32px ' + FONT; cx.textAlign = 'center'; cx.fillText(dTerm('gag.closed'), w / 2, 340);
      }
      const t = srcVid ? Math.max(0, srcVid.currentTime - start) : -1;
      const line = subLine(L, t) || subLine('fr', t);
      const presenterPlaying = !!(window.Presenter && window.Presenter.state && window.Presenter.state().playing);
      if (line && dim < 0.6 && !presenterPlaying) {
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
      if (!g.visible) { stopAll(); return; }
      dim = reduced ? dimTo : damp(dim, dimTo, 4.5, ST.dt);
      mat.emissiveIntensity = lerp(1.25, 0.10, dim);
      trim.visible = dim < 0.7;
      if (dimTo > 0.5) { if (vid && !vid.paused) vid.pause(); if (t - lastDraw > 0.25) { lastDraw = t; drawScreen(); } return; }
      const hasSv = !!slideVideoEl();
      if (hasSv) {
        if (vid && !vid.paused) vid.pause();
        stopDubs();
      } else {
        bootMedia();
        if (vid && ST.clipSound && !reduced && !clipPaused && vid.paused && vid.readyState >= 2) { const p = vid.play(); if (p && p.catch) p.catch(function () {}); }
        if (ST.clipSound && !clipPaused && vid && !vid.paused) {
          const d = clipAudio ? activeDub() : null;
          vid.muted = !clipAudio || !!d;
          const ct = Math.max(0, vid.currentTime - (clip ? clip.start : 0));
          const fr = subLine('fr', ct), en = subLine('en', ct), hk = fr + '|' + en;
          if (hk !== fbSubKey) { fbSubKey = hk; ST.clipSub = { fr: fr, en: en }; try { window.postMessage({ source: 'slide', slide: 'decision', type: 'clip-sub', fr: fr, en: en }, '*'); } catch (e) { /* ignore */ } }
          if (d && !d.paused && Math.abs(d.currentTime - ct) > 0.16) { try { d.currentTime = ct; } catch (e) { /* ignore */ } }
          if (clip && clip.end > clip.start && vid.currentTime >= clip.end) finishFallbackClip();
        }
      }
      if (t - lastDraw > 0.045) { lastDraw = t; drawScreen(); }
    });
    return g;
  };

  // ---- 41 `decision/blind` Plan 2: A/B easels, tick on A, 5 produced boxes tossed to bin + suspended Anthropic board ----
  const BLIND_BEAT = { wait: [0, 0], show: [0, 2.1], pick: [2.1, 7.5], toss: [7.5, 11.1] }, BLIND_TP = 12.4;
  const BLIND_MADE = [3.3, 3.85, 4.4, 4.95, 5.5], BLIND_GONE = [9.2, 8.9, 8.6, 8.3, 8.0], BLIND_FLY = 1.0;
  function blindState(t) {
    const b = ST.beat, r = b && BLIND_BEAT[b.k], dt0 = Math.max(0, t - (ST.blindT0 || 0));
    const u = reduced ? 8.65 : !r ? (dt0 % BLIND_TP) : Math.min(r[1], r[0] + Math.max(0, t - b.t0));
    const refs = ST.blindPhase <= 0 ? 0 : b ? (ST.blindRefs || 0) : 2;
    const pulse = (a, d) => Math.sin(clamp((u - a) / d, 0, 1) * Math.PI);
    const fade = 1 - smooth((u - 11.55) / 0.55);
    return {
      u: u, refs: refs, show: [pulse(0.15, 0.95), pulse(1.0, 0.95)],
      sel: smooth((u - 2.55) / 0.35) * fade,
      work: smooth((u - 3.1) / 0.35) * (1 - smooth((u - 6.3) / 0.4)),
      turn: smooth((u - 3.05) / 0.45) * (1 - smooth((u - 11.5) / 0.5)),
      made: BLIND_MADE.map((m) => smooth((u - m) / 0.48)),
      gone: BLIND_GONE.map((g0) => smooth((u - g0) / BLIND_FLY)),
      binned: smooth((u - 8.85) / 1.35) * fade
    };
  }
  B.dcblind = function () {
    const g = new THREE.Group();
    // Persistent suspended reference board (always mounted in S:dev, dark standby when parked or before `pick` — zero spawn)
    const bx = 14.8, by = 14.4, bz = -1.5, BW = 26.0, BH = 6.6;
    M.sh(box(g, M.steelD, bx, by - BH / 2 - 0.16, bz - 0.24, BW + 0.7, BH + 0.32, 0.38));
    [-8.5, 8.5].forEach((dx) => box(g, M.steelD, bx + dx, by + BH / 2 + 0.16, bz - 0.24, 0.42, 13.0, 0.42));
    const refTrim = box(g, M.orangeGlow, bx, by - BH / 2 - 0.28, bz + 0.02, BW + 0.7, 0.1, 0.1, { noShadow: true }); refTrim.userData.dyn = true;
    const rCv = document.createElement('canvas'); rCv.width = 1860; rCv.height = 472;
    const rCx = rCv.getContext('2d'), rTex = new THREE.CanvasTexture(rCv); rTex.colorSpace = THREE.SRGBColorSpace; rTex.anisotropy = 8;
    const rMat = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.85, metalness: 0.0, emissive: 0xffffff, emissiveMap: rTex, emissiveIntensity: 0.10 });
    M.plane(g, rMat, bx, by, bz, BW, BH);
    let rDim = 1, rA1 = 0, rA2 = 0, rKey = '';
    function drawRefBoard() {
      const w = rCv.width, h = rCv.height;
      rCx.fillStyle = '#090c16'; rCx.fillRect(0, 0, w, h);
      if (rDim >= 0.92 || (rA1 < 0.02 && rA2 < 0.02)) {
        rCx.strokeStyle = 'rgba(127,227,255,.06)'; rCx.lineWidth = 2;
        for (let gx = 80; gx < w; gx += 80) { rCx.beginPath(); rCx.moveTo(gx, 0); rCx.lineTo(gx, h); rCx.stroke(); }
        for (let gy = 60; gy < h; gy += 60) { rCx.beginPath(); rCx.moveTo(0, gy); rCx.lineTo(w, gy); rCx.stroke(); }
        rTex.needsUpdate = true; return;
      }
      rCx.fillStyle = '#0b1020'; rCx.fillRect(0, 0, w, h);
      rCx.strokeStyle = 'rgba(159,230,255,.28)'; rCx.lineWidth = 3; rCx.strokeRect(12, 12, w - 24, h - 24);
      function row(ry, rh, alpha, badge, kTxt, kCite, isAcc) {
        if (alpha < 0.02) return;
        rCx.save(); rCx.globalAlpha = clamp(alpha, 0, 1);
        rCx.fillStyle = isAcc ? 'rgba(232,116,50,.17)' : 'rgba(127,227,255,.10)';
        rCx.strokeStyle = isAcc ? 'rgba(255,157,92,.72)' : 'rgba(159,230,255,.42)'; rCx.lineWidth = 2.8;
        rCx.beginPath(); rCx.roundRect(26, ry, w - 52, rh, 14); rCx.fill(); rCx.stroke();
        rCx.fillStyle = isAcc ? '#e87432' : '#7fe3ff'; rCx.fillRect(26, ry, 11, rh);
        // Numeric pill on the left (93 % / 86 %)
        rCx.fillStyle = isAcc ? 'rgba(232,116,50,.30)' : 'rgba(127,227,255,.18)';
        rCx.beginPath(); rCx.roundRect(54, ry + 26, 174, rh - 52, 12); rCx.fill();
        rCx.fillStyle = isAcc ? '#ffb98a' : '#9fe6ff'; rCx.font = '850 56px ' + FONT; rCx.textAlign = 'center'; rCx.textBaseline = 'middle';
        rCx.fillText(badge, 141, ry + rh / 2 + 2);
        // Wrapped quote (up to 2 crisp lines, never crushed) + bold author/date line
        rCx.textAlign = 'left'; rCx.textBaseline = 'top';
        const tx = 252, maxW = w - tx - 48;
        const txt = dTerm(kTxt), cite = '— ' + dTerm(kCite);
        rCx.fillStyle = '#ffffff';
        const aq = fitWrap(rCx, txt, maxW, 40, 700, 2);
        const qy = ry + (aq.lines.length > 1 ? 22 : 36);
        aq.lines.forEach((ln, j) => rCx.fillText(ln, tx, qy + j * Math.round(aq.px * 1.2)));
        rCx.fillStyle = isAcc ? '#ffd9c2' : '#bfe2ff'; FIT(rCx, cite, 33, 620, maxW);
        rCx.fillText(cite, tx, ry + rh - 50);
        rCx.restore();
      }
      const L = lang();
      row(24, 204, rA1, L === 'fr' ? '93 %' : '93%', 'l.auto', 'l.auto.cite', false);
      row(244, 204, rA2, L === 'fr' ? '86 %' : '86%', 'l.lean', 'l.lean.cite', true);
      rTex.needsUpdate = true;
    }
    drawRefBoard();
    function easel(ch, x, z) {
      const eg = new THREE.Group(); eg.position.set(x, 6.0, z); eg.userData.dyn = true;
      strut(eg, M.steelD, [-0.9, -1.9, -0.15], [-1.5, -6.0, 0.55], 0.12); strut(eg, M.steelD, [0.9, -1.9, -0.15], [1.5, -6.0, 0.55], 0.12); strut(eg, M.steelD, [0, -1.9, -0.25], [0, -6.0, -1.2], 0.12);
      M.sh(box(eg, M.steelD, 0, -2.05, -0.14, 3.4, 4.1, 0.22));
      const m = M.screenMat(256, 320, function (x2, w, h) {
        x2.fillStyle = '#0f162b'; x2.fillRect(0, 0, w, h); x2.strokeStyle = ch === 'A' ? '#ff9d5c' : '#9fe6ff'; x2.lineWidth = 8; x2.strokeRect(10, 10, w - 20, h - 20);
        x2.fillStyle = '#ffffff'; x2.font = '750 185px ' + FONT; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText(ch, w / 2, h * 0.46);
        x2.fillStyle = 'rgba(207,214,230,.45)'; x2.fillRect(46, h * 0.78, w - 92, 10); x2.fillRect(66, h * 0.85, w - 132, 8);
      }, 1.2); m.roughness = 0.84;
      M.plane(eg, m, 0, 0, 0.02, 3.1, 3.85);
      g.add(eg); return eg;
    }
    const ea = easel('A', 6.0, 2.0), eb = easel('B', 10.0, 2.0);
    const tick = new THREE.Group(); tick.position.set(7.3, 8.1, 2.25); tick.userData.dyn = true;
    strut(tick, M.orangeGlow, [-0.65, 0.05, 0], [-0.15, -0.52, 0], 0.14); strut(tick, M.orangeGlow, [-0.15, -0.52, 0], [0.75, 0.65, 0], 0.14);
    g.add(tick);
    // pallet + 5 artefact boxes produced by the AI from A, then tossed into the bin
    M.sh(box(g, M.steelD, 15.5, 0, 3.0, 4.4, 0.35, 2.6));
    const FROM = [1.8, 3.2, 2.2];
    const STACK = [[14.55, 1.2, 3.0], [16.45, 1.2, 3.0], [14.65, 2.95, 3.0], [16.35, 2.95, 3.0], [15.5, 4.7, 3.0]];
    const BIN = [23.5, 2.4, 2.0];
    const boxes = STACK.map(function () {
      const b = M.sh(new THREE.Mesh(boxGeo(1.75, 1.65, 1.65), M.cardboard)); b.userData.dyn = true; g.add(b); return b;
    });
    const bin = new THREE.Group(); bin.position.set(BIN[0], 0, BIN[2]); bin.userData.dyn = true;
    const body = M.sh(new THREE.Mesh(new THREE.CylinderGeometry(2.05, 1.65, 3.0, 16, 1, true), M.steelD)); body.position.y = 1.5; body.material = M.steelD.clone(); body.material.side = THREE.DoubleSide; bin.add(body);
    cyl(bin, M.steelD, 0, 0, 0, 1.65, 0.25, 16);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.12, 8, 22), M.orangeGlow); rim.rotation.x = Math.PI / 2; rim.position.y = 3.0; bin.add(rim);
    const trash = new THREE.Group(); trash.userData.dyn = true;
    M.sh(box(trash, M.cardboard, -0.55, 2.2, 0.1, 1.35, 1.1, 1.2, { ry: 0.32 }));
    M.sh(box(trash, M.cardboard, 0.55, 2.35, -0.1, 1.3, 1.1, 1.2, { ry: -0.4 }));
    bin.add(trash);
    g.add(bin);
    let parked = false;
    g.userData.setState = function (st) { parked = !!(st && (st.parked || st.inactive)); };
    K.anim.push(function (t) {
      if (!g.visible) return;
      if (parked) {
        ST.blindQ = null;
        rDim = reduced ? 1 : damp(rDim, 1, 5, ST.dt); rA1 = rA2 = 0;
        rMat.emissiveIntensity = lerp(1.18, 0.10, rDim); refTrim.visible = rDim < 0.7;
        const pk = 'P|' + (rDim >= 0.92 ? 1 : 0); if (pk !== rKey) { rKey = pk; drawRefBoard(); }
        ea.scale.setScalar(1); ea.rotation.z = 0; eb.scale.setScalar(1); eb.rotation.z = 0;
        tick.visible = false; boxes.forEach((b) => { b.visible = false; }); trash.visible = true; trash.scale.setScalar(0.8);
        return;
      }
      const q = blindState(t); ST.blindQ = q;
      const wantDim = q.refs > 0 ? 0 : 1, w1 = q.refs >= 1 ? 1 : 0, w2 = q.refs >= 2 ? 1 : 0;
      rDim = reduced ? wantDim : damp(rDim, wantDim, 5.5, ST.dt);
      rA1 = reduced ? w1 : damp(rA1, w1, 6.0, ST.dt);
      rA2 = reduced ? w2 : damp(rA2, w2, 6.0, ST.dt);
      rMat.emissiveIntensity = lerp(1.18, 0.10, rDim); refTrim.visible = rDim < 0.7;
      const rk = lang() + '|' + (rDim >= 0.92 ? 'S' : Math.round(rA1 * 40) + ':' + Math.round(rA2 * 40));
      if (rk !== rKey) { rKey = rk; drawRefBoard(); }
      const onA = Math.max(q.show[0] * 0.78, q.sel * 0.5), onB = q.show[1] * 0.78;
      ea.scale.setScalar(1 + onA * 0.08); ea.rotation.z = onA * 0.05;
      eb.scale.setScalar(1 + onB * 0.08); eb.rotation.z = -onB * 0.05;
      tick.scale.setScalar(Math.max(0.001, q.sel)); tick.visible = q.sel > 0.02;
      let hit = 0;
      for (let i = 0; i < 5; i++) {
        const m = q.made[i], e = q.gone[i], sc = Math.min(1, m * 2.5) * Math.min(1, (1 - e) * 6);
        const b = boxes[i]; b.visible = sc > 0.02; if (!b.visible) continue;
        const sx = lerp(FROM[0], STACK[i][0], m), sy = lerp(FROM[1], STACK[i][1], m) + Math.sin(m * Math.PI) * 1.4, sz = lerp(FROM[2], STACK[i][2], m);
        b.position.set(lerp(sx, BIN[0], e), lerp(sy, BIN[1], e) + Math.sin(e * Math.PI) * 4.2, lerp(sz, BIN[2], e));
        b.rotation.z = (1 - m) * 0.3 - e * 4.8; b.scale.setScalar(sc);
        if (e > 0.82 && e < 0.99) hit = Math.max(hit, Math.sin((e - 0.82) / 0.17 * Math.PI));
      }
      bin.scale.set(1 + hit * 0.05, 1 - hit * 0.07, 1 + hit * 0.05);
      trash.visible = q.binned > 0.02; trash.scale.setScalar(Math.max(0.001, q.binned));
    });
    return g;
  };

  // ---- persistent mainBoard (38 x 20.5 u, matte finish, smooth surface cross-fade for 41-50) ----
  function computeMosaic(C) {
    if (!C || !C.mosaic) return null;
    const Mx0 = -3.2, Mx1 = 18.2, gap = 0.5, base = 2.2, top = 18.4, MH = top - base, MW = Mx1 - Mx0;
    const EMPH = { 'simple/build': 1, 'dossier/design': 1 };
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
    return { Mx0, Mx1, gap, base, top, MH, MW, cols };
  }

  B.mainBoard = B.dcboard = function () {
    const g = new THREE.Group(), W = 38, H = 20.5, y0 = 1.2, tickOpt = (DC && DC.tick) || 'd';
    M.sh(box(g, M.steelD, 0, y0 - 0.4, -0.35, W + 0.9, H + 0.8, 0.55));
    [-15, 15].forEach((x) => { M.sh(box(g, M.steelD, x, 0, -0.35, 0.8, y0, 0.7)); box(g, M.steelD, x, 0, -0.35, 3.0, 0.25, 1.6); });
    const trim = box(g, M.orangeGlow, 0, y0 - 0.62, 0.04, W + 0.9, 0.14, 0.14, { noShadow: true }); trim.userData.dyn = true;
    const CW = 1920, CH = 1040;
    const mkCv = () => { const c = document.createElement('canvas'); c.width = CW; c.height = CH; return c; };
    const cvFrom = mkCv(), cvTo = mkCv(), cvOut = mkCv(), xOut = cvOut.getContext('2d');
    const tex = new THREE.CanvasTexture(cvOut); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    // Matte screen material (roughness 0.85, metalness 0) eliminates lamp glare on board text
    const mat = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.85, metalness: 0.0, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.18 });
    M.plane(g, mat, 0, y0 + H / 2, 0, W, H);
    const mos = computeMosaic(DC && DC.count);

    function drawSurface(cv, mode, ds) {
      const x = cv.getContext('2d'), w = CW, h = CH, L = lang();
      ds = ds || { hid: 1, right: 1, tick: 0, reframe: 0 };
      x.clearRect(0, 0, w, h); x.fillStyle = '#0b1020'; x.fillRect(0, 0, w, h); x.textBaseline = 'top'; x.textAlign = 'left';
      if (mode === 'standby') {
        x.strokeStyle = 'rgba(127,227,255,.08)'; x.lineWidth = 2;
        for (let gx = 80; gx < w; gx += 80) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, h); x.stroke(); }
        for (let gy = 80; gy < h; gy += 80) { x.beginPath(); x.moveTo(0, gy); x.lineTo(w, gy); x.stroke(); }
        x.strokeStyle = 'rgba(232,116,50,.35)'; x.lineWidth = 4; x.strokeRect(44, 44, w - 88, h - 88);
        return;
      }
      if (mode === 'decide') {
        const splitX = 768, topOff = ds.reframe > 0.02 ? Math.round(108 * ds.reframe) : 0, bandY = 862;
        // Sub 4 reframing top bar: "Décision cachée, imposée" struck in orange -> "Décision explicite et réversible" + lesson
        if (ds.reframe > 0.02) {
          x.save(); x.globalAlpha = ds.reframe;
          x.fillStyle = '#131d36'; x.fillRect(0, 0, w, topOff);
          x.fillStyle = '#e87432'; x.fillRect(0, topOff - 3, w, 3);
          const oldT = dTerm('t.decide.old'), newT = dTerm('t.decide.new'), endT = dTerm('s.decide.end');
          x.font = '750 34px ' + FONT; x.fillStyle = 'rgba(220,228,245,.62)';
          x.fillText(oldT, 44, 14);
          const ow = x.measureText(oldT).width;
          x.strokeStyle = '#e87432'; x.lineWidth = 5; x.lineCap = 'round';
          x.beginPath(); x.moveTo(38, 36); x.lineTo(50 + ow, 26); x.moveTo(46, 42); x.lineTo(44 + ow, 33); x.stroke();
          x.fillStyle = '#7fe3ff'; x.font = '800 36px ' + FONT;
          x.fillText('→  ' + newT, 66 + ow, 13);
          x.fillStyle = '#ffd9c2'; FIT(x, endT, 24, 600, w - 88); x.fillText(endT, 44, 62);
          x.restore();
        }
        const lx = 44, lw = splitX - 84, yStart = 32 + topOff;
        // Step 0: agent's proposed decision (jargon WET-2.1 + "question posée après la planification")
        const propK = (DC && DC.terms['b.prop.k']) ? dTerm('b.prop.k') : dTerm('b.hid.k');
        x.fillStyle = '#ff9d5c'; x.font = '700 21px ' + FONT; x.fillText(propK.toUpperCase(), lx, yStart);
        x.fillStyle = '#ffffff'; x.font = '700 30px ' + FONT;
        let y = yStart + 34; wrapLines(x, dTerm('b.hid.ctx'), lw, 2).forEach((l) => { x.fillText(l, lx, y); y += 37; });
        y += 10;
        const boxH = Math.max(330, 390 - Math.round(topOff * 0.55));
        x.fillStyle = 'rgba(255,255,255,.05)'; x.strokeStyle = 'rgba(207,214,230,.22)'; x.lineWidth = 2;
        x.beginPath(); x.roundRect(lx, y, lw, boxH, 10); x.fill(); x.stroke();
        x.fillStyle = '#9fe6ff'; x.font = '650 17px ' + FONT; x.fillText(dTerm('b.ai.k').toUpperCase(), lx + 18, y + 14);
        let ay = y + 46;
        if (DC && DC.terms['b.ai.when']) {
          const wh = dTerm('b.ai.when'); x.font = '600 17px ' + FONT; const ww = x.measureText(wh).width + 20;
          x.fillStyle = 'rgba(232,116,50,.18)'; x.strokeStyle = 'rgba(232,116,50,.75)'; x.lineWidth = 1.5;
          x.beginPath(); x.roundRect(lx + 18, y + 40, ww, 26, 13); x.fill(); x.stroke();
          x.fillStyle = '#ffb98a'; x.fillText(wh, lx + 28, y + 44);
          ay = y + 76;
        }
        x.fillStyle = 'rgba(226,232,246,.88)'; x.font = '480 21px ' + FONT;
        wrapLines(x, dTerm('b.ai.text'), lw - 36, 10).forEach((l) => { x.fillText(l, lx + 18, ay); ay += 27; });
        // Step 1: orange hidden-option reveal box
        if (ds.hid > 0.02) {
          x.save(); x.globalAlpha = ds.hid;
          const hy = y + boxH + 18, hh = Math.max(175, bandY - hy - 18);
          x.fillStyle = 'rgba(232,116,50,.16)'; x.strokeStyle = '#e87432'; x.lineWidth = 3.5;
          x.beginPath(); x.roundRect(lx, hy, lw, hh, 10); x.fill(); x.stroke();
          x.fillStyle = '#ff9d5c'; x.font = '700 18px ' + FONT; x.fillText(dTerm('b.hid.k').toUpperCase(), lx + 18, hy + 14);
          x.fillStyle = '#ffd9c2'; x.font = '700 25px ' + FONT;
          let wy = hy + 42; wrapLines(x, dTerm('b.hid.what'), lw - 36, 3).forEach((l) => { x.fillText(l, lx + 18, wy); wy += 32; });
          x.fillStyle = '#ff9d5c'; x.font = '600 22px ' + FONT;
          wrapLines(x, dTerm('b.hid.miss'), lw - 36, 2).forEach((l) => { x.fillText(l, lx + 18, wy + 6); wy += 28; });
          x.restore();
        }
        // Step 2+: right column (clear question, r7 diagram, options A/B/C) + bottom band
        if (ds.right > 0.02) {
          x.save(); x.globalAlpha = ds.right;
          x.strokeStyle = 'rgba(207,214,230,.28)'; x.lineWidth = 3;
          x.beginPath(); x.moveTo(splitX, yStart); x.lineTo(splitX, bandY - 18); x.moveTo(36, bandY); x.lineTo(w - 36, bandY); x.stroke();
          const rx = splitX + 42, rw = w - rx - 42;
          x.fillStyle = '#7fe3ff'; x.font = '700 21px ' + FONT; x.fillText(dTerm('b.ok.k').toUpperCase(), rx, yStart);
          x.fillStyle = '#ffffff'; x.font = '700 31px ' + FONT;
          let qy = yStart + 34; wrapLines(x, dTerm('b.q'), rw, 3).forEach((l) => { x.fillText(l, rx, qy); qy += 38; });
          const dy = Math.max(qy + 12, 182 + Math.round(topOff * 0.72)), cw = 285, ch = 64, cg = 88, cxs = [rx + 10, rx + 10 + cw + cg, rx + 10 + (cw + cg) * 2];
          ['q.phone', 'q.remote', 'q.session'].forEach(function (dk, i) {
            const cx0 = cxs[i];
            x.fillStyle = '#121c34'; x.strokeStyle = '#9fe6ff'; x.lineWidth = 3; x.beginPath(); x.roundRect(cx0, dy, cw, ch, 8); x.fill(); x.stroke();
            x.fillStyle = '#7fe3ff'; x.fillRect(cx0, dy, 8, ch);
            x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle'; FIT(x, dTerm(dk), 24, 650, cw - 30); x.fillText(dTerm(dk), cx0 + cw / 2 + 4, dy + ch / 2);
          });
          x.strokeStyle = '#cfe8ff'; x.lineWidth = 3.5;
          [0, 1].forEach(function (i) { const x0 = cxs[i] + cw, x1 = cxs[i + 1], ym = dy + ch / 2; x.beginPath(); x.moveTo(x0 + 4, ym); x.lineTo(x1 - 6, ym); x.stroke(); x.beginPath(); x.moveTo(x1 - 16, ym - 9); x.lineTo(x1 - 4, ym); x.lineTo(x1 - 16, ym + 9); x.stroke(); });
          const mid01 = (cxs[0] + cw + cxs[1]) / 2;
          x.fillStyle = '#0b1020'; x.strokeStyle = '#9fe6ff'; x.lineWidth = 2.5; x.beginPath(); x.roundRect(mid01 - 34, dy + 2, 68, 26, 13); x.fill(); x.stroke();
          x.fillStyle = '#9fe6ff'; x.font = '700 18px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(dTerm('q.2fa'), mid01, dy + 15);
          const ly = dy + ch + 32, lx0 = cxs[0] + cw / 2, lx1 = cxs[1] + cw / 2;
          x.strokeStyle = '#e87432'; x.lineWidth = 3.5;
          x.beginPath(); x.moveTo(lx1, dy + ch + 3); x.lineTo(lx1, ly); x.lineTo(lx0, ly); x.lineTo(lx0, dy + ch + 6); x.stroke();
          x.beginPath(); x.moveTo(lx0 - 9, dy + ch + 18); x.lineTo(lx0, dy + ch + 5); x.lineTo(lx0 + 9, dy + ch + 18); x.stroke();
          const ltxt = dTerm('q.8h'); x.font = '700 19px ' + FONT; const ltw = x.measureText(ltxt).width + 28;
          x.fillStyle = '#29150b'; x.strokeStyle = '#e87432'; x.lineWidth = 2.5; x.beginPath(); x.roundRect((lx0 + lx1 - ltw) / 2, ly - 15, ltw, 30, 15); x.fill(); x.stroke();
          x.fillStyle = '#ffb98a'; x.fillText(ltxt, (lx0 + lx1) / 2, ly + 1);
          x.textAlign = 'left'; x.textBaseline = 'top';
          const optBase = ly + 26, opts = ['a', 'b', 'c', 'd'], wts = [1, 1.24, 0.96, 1.04], wSum = 4.24, optGap = 8;
          const avail = Math.max(300, bandY - optBase - 14), unit = Math.min(96, (avail - optGap * 3) / wSum);
          let curY = optBase;
          opts.forEach(function (o, i) {
            const boxOh = Math.floor(unit * wts[i]), oyAdj = curY;
            curY += boxOh + optGap;
            const chosen = o === tickOpt, tk = chosen ? ds.tick : 0;
            x.fillStyle = tk > 0.05 ? 'rgba(232,116,50,' + (0.04 + 0.16 * tk).toFixed(3) + ')' : 'rgba(255,255,255,.04)';
            x.strokeStyle = tk > 0.1 ? '#e87432' : 'rgba(207,214,230,.24)'; x.lineWidth = 2 + 1.8 * tk;
            x.beginPath(); x.roundRect(rx, oyAdj, rw, boxOh, 10); x.fill(); x.stroke();
            const cbY = oyAdj + Math.max(12, Math.round((boxOh - 32) / 2));
            x.strokeStyle = tk > 0.1 ? '#e87432' : '#cfd6e6'; x.lineWidth = 3.2; x.strokeRect(rx + 18, cbY, 32, 32);
            if (tk > 0.05) {
              x.strokeStyle = '#ff9d5c'; x.lineWidth = 5.5; x.lineCap = 'round'; x.lineJoin = 'round';
              const k1 = clamp(tk * 2, 0, 1), k2 = clamp(tk * 2 - 1, 0, 1);
              x.beginPath(); x.moveTo(rx + 23, cbY + 16); x.lineTo(lerp(rx + 23, rx + 32, k1), lerp(cbY + 16, cbY + 25, k1));
              if (k2 > 0) x.lineTo(lerp(rx + 32, rx + 46, k2), lerp(cbY + 25, cbY + 5, k2));
              x.stroke();
            }
            x.fillStyle = '#ffffff';
            const head = o.toUpperCase() + ' · ' + dTerm('b.o' + o);
            if (o === 'a') {
              x.font = '750 24px ' + FONT; x.fillText(head, rx + 68, oyAdj + 12);
              const hw = x.measureText(head).width, tagT = dTerm('b.oa.tag'); x.font = '600 16px ' + FONT; const tw = x.measureText(tagT).width + 18;
              x.fillStyle = 'rgba(232,116,50,.22)'; x.strokeStyle = '#e87432'; x.lineWidth = 2; x.beginPath(); x.roundRect(rx + 82 + hw, oyAdj + 12, tw, 26, 13); x.fill(); x.stroke();
              x.fillStyle = '#ffb98a'; x.fillText(tagT, rx + 91 + hw, oyAdj + 16);
            } else {
              FIT(x, head, 24, 750, rw - 86); x.fillText(head, rx + 68, oyAdj + 12);
            }
            const subLine = dTerm('b.o' + o + '.s');
            x.fillStyle = (chosen && tk > 0.35) ? '#ffb98a' : 'rgba(214,226,248,.82)';
            FIT(x, subLine, 19.5, (chosen && tk > 0.35) ? 620 : 480, rw - 86); x.fillText(subLine, rx + 68, oyAdj + 44);
            if (o === 'b' && DC && DC.terms['b.sec']) {
              x.fillStyle = '#9fe6ff'; FIT(x, dTerm('b.sec'), 18, 560, rw - 86); x.fillText(dTerm('b.sec'), rx + 68, oyAdj + 72);
            }
          });
          const cells = [['time', 44], ['focus', 670], ['posture', 1296]];
          [636, 1262].forEach((bx) => { x.strokeStyle = 'rgba(207,214,230,.28)'; x.lineWidth = 3; x.beginPath(); x.moveTo(bx, bandY + 20); x.lineTo(bx, h - 20); x.stroke(); });
          cells.forEach(function (q) {
            x.fillStyle = '#ff9d5c'; x.font = '700 21px ' + FONT; x.fillText(dTerm('b.' + q[0] + '.k').toUpperCase(), q[1], bandY + 22);
            x.fillStyle = '#ffffff'; FIT(x, dTerm('b.' + q[0]), 30, 650, 560); x.fillText(dTerm('b.' + q[0]), q[1], bandY + 58);
          });
          x.restore();
        }
        return;
      }
      if (mode === 'count' && DC && DC.count) {
        const C = DC.count, splitX = 768;
        const fmtPct = (v) => Math.round(+v * 100) + (L === 'fr' ? '\u00a0%' : '%');
        x.strokeStyle = 'rgba(207,214,230,.22)'; x.lineWidth = 3;
        x.beginPath(); x.moveTo(splitX, 34); x.lineTo(splitX, h - 34); x.stroke();
        // left panel: 5 060, ≈ 19/j, ≈ 44,5/j, ≈ 159 h, dossiers share summary, BCG box
        const lx = 44, lw = splitX - 88;
        x.fillStyle = '#ffffff'; x.font = '800 140px ' + FONT; x.fillText(fmtNum(C.all, L), lx, 40);
        x.fillStyle = '#e8eefc'; x.font = '650 30px ' + FONT;
        let y = 198; wrapLines(x, dTerm('n.all'), lw, 2).forEach((l) => { x.fillText(l, lx, y); y += 37; });
        const per = C.periodLabel ? (C.periodLabel[L] || C.periodLabel.fr) : dTerm('n.period');
        x.fillStyle = '#9fe6ff'; x.font = '550 24px ' + FONT; x.fillText(per, lx, y + 8);
        y += 56; x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(lx, y, lw, 2); y += 22;
        const rows = [
          ['≈ ' + fmtNum(C.perWorkingDay, L), dTerm('n.perday'), '#ffffff'],
          C.recent ? ['≈ ' + fmtNum(C.recent.perWorkingDay, L, true), dTerm('n.recent'), '#ff9d5c'] : null,
          C.hours ? [fmtHrs(C.hours * 60, L), dTerm('n.time'), '#7fe3ff'] : null
        ].filter(Boolean);
        rows.forEach(function (r) {
          x.fillStyle = r[2]; x.font = '750 37px ' + FONT; x.fillText(r[0], lx, y);
          const nw = x.measureText(r[0]).width;
          x.fillStyle = 'rgba(232,238,252,.88)'; x.font = '500 22.5px ' + FONT;
          wrapLines(x, r[1], lw - nw - 18, 2).forEach((l, j) => x.fillText(l, lx + nw + 16, y + 4 + j * 26));
          y += 64;
        });
        if (C.time && C.time.shareDecisions != null && DC.terms['n.key']) {
          const keyTxt = dTerm('n.key')
            .replace('{sd}', fmtPct(C.time.shareDecisions))
            .replace('{st}', fmtPct(C.time.shareTime))
            .replace('{half}', DC.terms['n.half'] ? dTerm('n.half') : '')
            .replace('{dm}', '≈\u00a0' + fmtNum(C.time.dossierMin, L) + '\u00a0min')
            .replace('{ss}', '≈\u00a0' + fmtNum(C.time.simpleSec, L) + '\u00a0s');
          y += 4;
          x.fillStyle = 'rgba(220,234,255,.88)'; x.font = '560 22px ' + FONT;
          wrapLines(x, keyTxt, lw, 3).forEach((l) => { x.fillText(l, lx, y); y += 29; });
        }
        const oy = h - 256, oh = 224;
        x.fillStyle = 'rgba(232,116,50,.08)'; x.strokeStyle = 'rgba(255,157,92,.48)'; x.lineWidth = 2.5;
        x.beginPath(); x.roundRect(lx, oy, lw, oh, 12); x.fill(); x.stroke();
        x.fillStyle = '#e87432'; x.fillRect(lx, oy, 9, oh);
        x.font = '640 24.5px ' + FONT;
        const oLines = wrapLines(x, dTerm('n.ops'), lw - 44, 5);
        oLines.forEach((l, j) => {
          const ly = oy + 16 + j * 31;
          let cx0 = lx + 24;
          l.split(/(47(?:\u00a0| )?%|41(?:\u00a0| )?%)/).forEach((seg) => {
            if (!seg) return;
            const hi = /^(47|41)/.test(seg);
            x.fillStyle = hi ? '#ffb98a' : '#f2f6ff';
            x.font = (hi ? '800' : '620') + ' 24.5px ' + FONT;
            x.fillText(seg, cx0, ly); cx0 += x.measureText(seg).width;
          });
        });
        if (DC && DC.terms['n.ops.cite']) {
          const cy = oy + oh - 38;
          x.fillStyle = '#9fe6ff'; FIT(x, '— ' + dTerm('n.ops.cite'), 23, 650, lw - 44);
          x.fillText('— ' + dTerm('n.ops.cite'), lx + 24, cy);
        }
        // right side: column headers (title + hours, then decisions / dossiers breakdown) above the extruded 3D mosaicBlocks
        if (mos) {
          const rx0 = Math.round(((mos.Mx0 + W / 2) / W) * w), rx1 = Math.round(((mos.Mx1 + W / 2) / W) * w);
          const rw = rx1 - rx0;
          x.textBaseline = 'middle';
          mos.cols.forEach(function (c, i) {
            const txt = dTerm('n.' + c.kind) + '  ' + (c.m != null ? fmtHrs(c.m, L) : fmtNum(c.n, L));
            x.fillStyle = i ? '#ffb98a' : '#9fe6ff'; FIT(x, txt, 32, 740, rw * 0.48);
            x.textAlign = i ? 'right' : 'left';
            x.fillText(txt, i ? rx1 : rx0, 66);
            const sub = c.kind === 'dossier' && C.dossiers && DC.terms['n.dossiers']
              ? dTerm('n.dossiers').replace('{d}', fmtNum(C.dossiers.count, L)).replace('{q}', fmtNum(C.dossiers.questions, L)).replace('{pq}', fmtNum(C.dossiers.perDossier, L))
              : (c.m != null ? fmtNum(c.n, L) + ' ' + dTerm('n.dec') : '');
            if (sub) {
              x.fillStyle = i ? 'rgba(255,217,194,.88)' : 'rgba(207,232,255,.85)';
              FIT(x, sub, 22, 560, i ? rw * 0.62 : rw * 0.36);
              x.fillText(sub, i ? rx1 : rx0, 112);
            }
          });
          x.fillStyle = '#070b16'; x.fillRect(rx0 - 6, 152, rw + 12, h - 196);
          x.strokeStyle = 'rgba(159,230,255,.22)'; x.lineWidth = 2; x.strokeRect(rx0 - 6, 152, rw + 12, h - 196);
        }
        return;
      }
      if (mode === 'decision-done') {
        x.fillStyle = '#ff9d5c'; x.font = '750 42px ' + FONT; x.fillText(dTerm('z.decision'), 56, 46);
        // orange validated badge top-right
        x.fillStyle = 'rgba(232,116,50,.18)'; x.strokeStyle = '#e87432'; x.lineWidth = 4;
        x.beginPath(); x.arc(w - 92, 80, 42, 0, TAU); x.fill(); x.stroke();
        x.strokeStyle = '#ff9d5c'; x.lineWidth = 7; x.lineCap = 'round'; x.lineJoin = 'round';
        x.beginPath(); x.moveTo(w - 112, 80); x.lineTo(w - 98, 96); x.lineTo(w - 72, 62); x.stroke();
        // 5-card architecture diagram (matches slides/decision FRAME)
        const cards = [
          [340, 296, 420, 154, 'c.step', 'c.step.s', false],
          [340, 586, 420, 154, 'c.shadow', 'c.shadow.s', false],
          [960, 441, 540, 218, 'c.graph', 'c.graph.s', true],
          [1580, 296, 420, 154, 'c.prompt', 'c.prompt.s', false],
          [1580, 586, 420, 154, 'c.session', 'c.session.s', false]
        ];
        const arrows = [[[550, 296], [620, 296], [620, 392], [690, 392]], [[550, 586], [620, 586], [620, 490], [690, 490]], [[1230, 392], [1300, 392], [1300, 296], [1370, 296]], [[1230, 490], [1300, 490], [1300, 586], [1370, 586]]];
        x.strokeStyle = '#9fe6ff'; x.lineWidth = 5;
        arrows.forEach(function (pts) {
          x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke();
          const b = pts[pts.length - 1]; x.beginPath(); x.moveTo(b[0] - 18, b[1] - 11); x.lineTo(b[0], b[1]); x.lineTo(b[0] - 18, b[1] + 11); x.stroke();
        });
        cards.forEach(function (c) {
          const cx0 = c[0] - c[2] / 2, cy0 = c[1] - c[3] / 2;
          x.fillStyle = c[6] ? '#1b2746' : '#121c34'; x.strokeStyle = c[6] ? '#e87432' : '#9fe6ff'; x.lineWidth = c[6] ? 5 : 3.5;
          x.beginPath(); x.roundRect(cx0, cy0, c[2], c[3], 12); x.fill(); x.stroke();
          x.fillStyle = c[6] ? '#e87432' : '#7fe3ff'; x.fillRect(cx0, cy0, 10, c[3]);
          x.textAlign = 'center'; x.textBaseline = 'middle';
          x.fillStyle = '#ffffff'; FIT(x, dTerm(c[4]), c[6] ? 42 : 34, 720, c[2] - 48); x.fillText(dTerm(c[4]), c[0] + 4, c[1] - 20);
          x.fillStyle = c[6] ? '#ffb98a' : '#9fe6ff'; FIT(x, dTerm(c[5]), c[6] ? 29 : 24, 550, c[2] - 48); x.fillText(dTerm(c[5]), c[0] + 4, c[1] + 26);
        });
        if (DC && DC.terms['sp.src.t']) {
          const sy = 736, sh = 266;
          x.textAlign = 'left'; x.textBaseline = 'top';
          x.fillStyle = 'rgba(127,227,255,.08)'; x.strokeStyle = 'rgba(159,230,255,.42)'; x.lineWidth = 3;
          x.beginPath(); x.roundRect(48, sy, w - 96, sh, 14); x.fill(); x.stroke();
          x.fillStyle = '#e87432'; x.fillRect(48, sy, 12, sh);
          x.fillStyle = '#ffffff'; FIT(x, dTerm('sp.src.t'), 42, 740, w - 150);
          x.fillText(dTerm('sp.src.t'), 84, sy + 24);
          if (DC.terms['sp.src.cites']) {
            x.fillStyle = '#9fe6ff'; x.font = '650 35px ' + FONT;
            wrapLines(x, '· ' + dTerm('sp.src.cites'), w - 150, 3).forEach((ln, j) => x.fillText(ln, 84, sy + 88 + j * 50));
          }
        }
        return;
      }
      if (mode === 'graph-bg') {
        x.fillStyle = '#070b18'; x.fillRect(0, 0, w, h);
        x.strokeStyle = 'rgba(127,227,255,.07)'; x.lineWidth = 1.5;
        for (let gx = 64; gx < w; gx += 64) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, h); x.stroke(); }
        for (let gy = 64; gy < h; gy += 64) { x.beginPath(); x.moveTo(0, gy); x.lineTo(w, gy); x.stroke(); }
        x.strokeStyle = 'rgba(159,230,255,.28)'; x.lineWidth = 3; x.strokeRect(24, 24, w - 48, h - 48);
        x.fillStyle = '#ffffff'; FIT(x, t2('g.title'), 42, 740, 1280); x.fillText(t2('g.title'), 46, 40);
        const tw = x.measureText(t2('g.title')).width;
        x.fillStyle = '#7fe3ff'; FIT(x, '·  ' + t2('g.sub'), 26, 560, w - 120 - tw); x.fillText('·  ' + t2('g.sub'), 66 + tw, 52);
        x.fillStyle = 'rgba(159,230,255,.22)'; x.fillRect(46, 100, w - 92, 2);
        return;
      }
      if (mode === 'two') {
        x.fillStyle = '#090e1d'; x.fillRect(0, 0, w, h);
        // subtle grid on left half behind the 7 folded 3D classes
        x.strokeStyle = 'rgba(127,227,255,.06)'; x.lineWidth = 1.5;
        for (let gx = 48; gx < 940; gx += 56) { x.beginPath(); x.moveTo(gx, 165); x.lineTo(gx, 800); x.stroke(); }
        for (let gy = 175; gy < 800; gy += 56) { x.beginPath(); x.moveTo(40, gy); x.lineTo(920, gy); x.stroke(); }
        // top kicker bar
        x.fillStyle = '#111a33'; x.fillRect(0, 0, w, 82);
        x.fillStyle = '#ff9d5c'; x.font = '740 32px ' + FONT; x.fillText(t2('two.kicker'), 44, 24);
        x.fillStyle = 'rgba(159,230,255,.32)'; x.fillRect(0, 82, w, 2);
        // central vertical divider
        const midX = 948;
        x.strokeStyle = 'rgba(207,214,230,.28)'; x.lineWidth = 3;
        x.beginPath(); x.moveTo(midX, 102); x.lineTo(midX, h - 28); x.stroke();
        // helper: column heading "Title = Eq"
        function colHead(cx0, tk, ek) {
          x.fillStyle = '#ffffff'; x.font = '780 42px ' + FONT; const s1 = t2(tk); x.fillText(s1, cx0, 104);
          const w1 = x.measureText(s1).width;
          x.fillStyle = '#e87432'; x.font = '700 40px ' + FONT; x.fillText(' = ', cx0 + w1 + 4, 104);
          const w2 = x.measureText(' = ').width;
          x.fillStyle = '#7fe3ff'; x.font = '760 42px ' + FONT; x.fillText(t2(ek), cx0 + w1 + w2 + 4, 104);
        }
        function libCard(cx0, cy0, cw, ch, name, url, note, hot) {
          x.fillStyle = hot ? 'rgba(232,116,50,.14)' : 'rgba(127,227,255,.08)';
          x.strokeStyle = hot ? '#e87432' : '#7fe3ff'; x.lineWidth = hot ? 3.5 : 2.5;
          x.beginPath(); x.roundRect(cx0, cy0, cw, ch, 12); x.fill(); x.stroke();
          const lb = t2('two.lib').toUpperCase(); x.font = '700 16px ' + FONT;
          x.fillStyle = hot ? '#ffb98a' : '#9fe6ff'; x.fillText(lb, cx0 + 18, cy0 + 14);
          x.fillStyle = '#ffffff'; FIT(x, name, 28, 760, cw - 36); x.fillText(name, cx0 + 18, cy0 + 38);
          if (note) {
            x.fillStyle = '#ffd9c2'; FIT(x, note, 20, 660, cw - 36); x.fillText(note, cx0 + 18, cy0 + 74);
            x.fillStyle = 'rgba(159,230,255,.78)'; FIT(x, url, 17, 500, cw - 36); x.fillText(url, cx0 + 18, cy0 + 104);
          } else {
            x.fillStyle = 'rgba(159,230,255,.82)'; FIT(x, url, 19, 500, cw - 36); x.fillText(url, cx0 + 18, cy0 + 82);
          }
        }
        // LEFT COLUMN: Ontologies = LLM Wiki (7 folded 3D classes float in y=180..780)
        colHead(44, 'two.l.title', 'two.l.eq');
        x.strokeStyle = 'rgba(127,227,255,.18)'; x.lineWidth = 2;
        x.beginPath(); x.roundRect(44, 170, 868, 616, 12); x.stroke();
        x.fillStyle = '#cfe8ff'; FIT(x, t2('two.l.src'), 26, 620, 868); x.fillText(t2('two.l.src'), 44, 808);
        libCard(44, 858, 560, 134, '@sentropic/engram', 'github.com/rhanka/engram', null, false);
        // RIGHT COLUMN: Decisions = ASD-STE100 + 4 formats + Karpathy Sequoia quote + Focus & Artifacts
        const rx = midX + 38, rw = w - rx - 40;
        colHead(rx, 'two.r.title', 'two.r.eq');
        const fKeys = ['f1', 'f2', 'f3', 'f4'];
        fKeys.forEach(function (fk, i) {
          const fy = 160 + i * 96, fh = 86;
          x.fillStyle = 'rgba(255,255,255,.045)'; x.strokeStyle = 'rgba(159,230,255,.26)'; x.lineWidth = 2;
          x.beginPath(); x.roundRect(rx, fy, rw, fh, 12); x.fill(); x.stroke();
          // icon badge
          const ix = rx + 12, iy = fy + 11, iw = 64, ih = 64;
          x.fillStyle = '#121d38'; x.strokeStyle = i === 0 ? '#e87432' : '#7fe3ff'; x.lineWidth = 2.5;
          x.beginPath(); x.roundRect(ix, iy, iw, ih, 10); x.fill(); x.stroke();
          x.save(); x.translate(ix, iy); x.scale(iw / 86, ih / 86);
          x.strokeStyle = i === 0 ? '#ff9d5c' : '#9fe6ff'; x.lineWidth = 3; x.lineCap = 'round'; x.lineJoin = 'round';
          if (i === 0) { // open book / controlled writing
            x.strokeRect(14, 18, 28, 50); x.strokeRect(44, 18, 28, 50);
            x.beginPath(); x.moveTo(50, 32); x.lineTo(66, 32); x.moveTo(50, 44); x.lineTo(68, 44); x.moveTo(50, 56); x.lineTo(62, 56); x.stroke();
          } else if (i === 1) { // diagram boxes
            x.strokeRect(12, 14, 26, 20); x.strokeRect(48, 14, 26, 20); x.strokeRect(30, 52, 26, 20);
            x.beginPath(); x.moveTo(38, 24); x.lineTo(48, 24); x.moveTo(25, 34); x.lineTo(25, 44); x.lineTo(43, 44); x.lineTo(43, 52); x.stroke();
          } else if (i === 2) { // web page HTML
            x.strokeRect(12, 16, 62, 54); x.beginPath(); x.moveTo(12, 30); x.lineTo(74, 30);
            x.moveTo(34, 42); x.lineTo(24, 50); x.lineTo(34, 58);
            x.moveTo(52, 42); x.lineTo(62, 50); x.lineTo(52, 58); x.stroke();
          } else { // explainer video play button
            x.strokeRect(12, 16, 62, 44);
            x.beginPath(); x.moveTo(36, 28); x.lineTo(54, 38); x.lineTo(36, 48); x.closePath(); x.stroke();
            x.beginPath(); x.moveTo(26, 70); x.lineTo(60, 70); x.moveTo(43, 60); x.lineTo(43, 70); x.stroke();
          }
          x.restore();
          const tx = rx + 94;
          x.fillStyle = '#ffffff'; FIT(x, (i + 1) + '. ' + t2('two.' + fk), 27, 740, rw - 110); x.fillText((i + 1) + '. ' + t2('two.' + fk), tx, fy + 10);
          x.fillStyle = 'rgba(214,228,248,.86)'; x.font = '500 19.5px ' + FONT;
          wrapLines(x, t2('two.' + fk + 's'), rw - 110, 2).forEach((l, j) => x.fillText(l, tx, fy + 43 + j * 21));
        });
        // Framed Karpathy Sequoia Ascent quote card (y=560..842, height=282, ZERO truncation in FR/EN)
        const qBoxY = 560, qBoxH = 282;
        x.fillStyle = 'rgba(127,227,255,.08)'; x.strokeStyle = 'rgba(159,230,255,.38)'; x.lineWidth = 2.5;
        x.beginPath(); x.roundRect(rx, qBoxY, rw, qBoxH, 12); x.fill(); x.stroke();
        x.fillStyle = '#7fe3ff'; x.fillRect(rx, qBoxY, 9, qBoxH);
        const kq = fitWrap(x, t2('two.r.src'), rw - 48, 27.5, 640, 6);
        x.fillStyle = '#ffffff';
        kq.lines.forEach((l, j) => x.fillText(l, rx + 26, qBoxY + 20 + j * Math.round(kq.px * 1.3)));
        if (DG.two && DG.two['two.r.cite']) {
          const citeTxt = '— ' + t2('two.r.cite');
          x.fillStyle = '#9fe6ff'; FIT(x, citeTxt, 25, 650, rw - 48); x.fillText(citeTxt, rx + 26, qBoxY + qBoxH - 42);
        }
        libCard(rx, 858, 476, 142, '@sentropic/focus', 'npmjs.com/package/@sentropic/focus', t2('two.focus'), true);
        libCard(rx + 494, 858, rw - 494, 142, '@sentropic/artifacts', 'npmjs.com/package/@sentropic/artifacts', null, false);
        return;
      }
      // fallback 'know': compact knowledge graph
      const N = [[280, 240], [880, 280], [1540, 220], [450, 740], [1120, 780], [1640, 620]], E = [[0, 1], [1, 2], [3, 1], [4, 3], [4, 5], [5, 2], [0, 3]];
      x.strokeStyle = 'rgba(207,214,230,.82)'; x.lineWidth = 8;
      E.forEach((e) => { x.beginPath(); x.moveTo(N[e[0]][0], N[e[0]][1]); x.lineTo(N[e[1]][0], N[e[1]][1]); x.stroke(); });
      N.forEach((n, i) => { x.fillStyle = i === 4 ? '#e87432' : '#fff3e2'; x.beginPath(); x.roundRect(n[0] - 110, n[1] - 40, 220, 80, 40); x.fill(); });
    }

    let curSurf = 'standby', toSurf = 'standby', mix = 1, dim = 0, dimTo = 0, lastLang = '', lastDsKey = '';
    const dsCur = { hid: 0, right: 0, tick: 0, reframe: 0 };
    const dsTargets = () => ({ hid: (ST.decSub >= 1 || reduced) ? 1 : 0, right: (ST.decSub >= 2 || reduced) ? 1 : 0, tick: (ST.decSub >= 3 || reduced) ? 1 : 0, reframe: (ST.decSub >= 4 || reduced) ? 1 : 0 });
    function composite() {
      xOut.globalAlpha = 1; xOut.drawImage(cvFrom, 0, 0);
      if (mix > 0.001) { xOut.globalAlpha = smooth(mix); xOut.drawImage(cvTo, 0, 0); }
      xOut.globalAlpha = 1; tex.needsUpdate = true;
    }
    drawSurface(cvFrom, 'standby', dsCur); drawSurface(cvTo, 'standby', dsCur); composite();
    g.userData.setState = function (st, instant) {
      if (!st) return;
      const next = st.surface || (st.parked ? curSurf : 'decide');
      dimTo = st.dim || st.inactive ? 1 : 0;
      if (next !== toSurf || instant) {
        if (instant || reduced) {
          curSurf = toSurf = next; mix = 1;
          const wt = dsTargets(); Object.assign(dsCur, next === 'decide' ? wt : { hid: 0, right: 0, tick: 0, reframe: 0 });
          drawSurface(cvFrom, next, dsCur); drawSurface(cvTo, next, dsCur); composite();
          if (instant) dim = dimTo;
        } else {
          xOut.globalAlpha = 1; cvFrom.getContext('2d').drawImage(cvOut, 0, 0);
          curSurf = toSurf; toSurf = next; mix = 0;
          if (toSurf === 'decide') Object.assign(dsCur, dsTargets());
          drawSurface(cvTo, toSurf, dsCur);
        }
      }
    };
    K.anim.push(function () {
      if (!g.visible) return;
      const L = lang(), dt = ST.dt;
      dim = reduced ? dimTo : damp(dim, dimTo, 4.5, dt);
      mat.emissiveIntensity = lerp(1.18, 0.24, dim);
      trim.visible = dim < 0.7;
      let dirty = false;
      if (L !== lastLang) {
        lastLang = L;
        drawSurface(cvFrom, curSurf, dsCur); drawSurface(cvTo, toSurf, dsCur); dirty = true;
      }
      if (toSurf === 'decide') {
        const wt = dsTargets();
        ['hid', 'right', 'tick', 'reframe'].forEach((k) => { dsCur[k] = reduced ? wt[k] : damp(dsCur[k], wt[k], 8, dt); });
        const key = Math.round(dsCur.hid * 40) + ',' + Math.round(dsCur.right * 40) + ',' + Math.round(dsCur.tick * 40) + ',' + Math.round(dsCur.reframe * 40);
        if (key !== lastDsKey) {
          lastDsKey = key;
          drawSurface(cvTo, 'decide', dsCur);
          if (mix >= 1) drawSurface(cvFrom, 'decide', dsCur);
          dirty = true;
        }
      }
      if (mix < 1) { mix = Math.min(1, mix + dt / 0.55); dirty = true; }
      if (dirty) composite();
    });
    return g;
  };

  // ---- persistent 3D extruded Marimekko mosaic blocks attached in front of mainBoard (43 `decision/count`) ----
  B.mosaicBlocks = B.dccount = function () {
    const g = new THREE.Group(), C = DC && DC.count, mos = computeMosaic(C);
    if (!mos) return g;
    const inner = new THREE.Group(); inner.userData.dyn = true; inner.position.set(0, 0, 0.06); g.add(inner);
    const { Mx0, base, top, MH, MW, cols } = mos;
    const COL_BODY = { design: flat(0xc96b2d, 0.55, 0.1), build: flat(0x2e5888, 0.55, 0.1), run: flat(0x1e355e, 0.58, 0.1) };
    const COL_HEX = { design: '#3c1f0e', build: '#112540', run: '#0c1830' };
    const COL_HI = { design: '#ffb98a', build: '#8cd9ff', run: '#9ab6ef' };
    const faceMat = M.screenMat(1500, 720, function (x, w, h) {
      const L = lang(); x.fillStyle = '#0b1020'; x.fillRect(0, 0, w, h); x.textAlign = 'center'; x.textBaseline = 'middle';
      cols.forEach(function (c) {
        c.segs.forEach(function (s) {
          const px0 = (c.x0 - Mx0) / MW * w, px1 = (c.x1 - Mx0) / MW * w;
          const py0 = (top - s.y1) / MH * h, py1 = (top - s.y0) / MH * h, bw = px1 - px0, bh = py1 - py0;
          x.fillStyle = COL_HEX[s.nat] || '#1a1f2c'; x.fillRect(px0 + 2, py0 + 2, bw - 4, bh - 4);
          x.strokeStyle = s.emph ? '#e87432' : 'rgba(207,214,230,.38)'; x.lineWidth = s.emph ? 7 : 2.5; x.strokeRect(px0 + 4, py0 + 4, bw - 8, bh - 8);
          if (bh < 26) return;
          const midX = (px0 + px1) / 2, midY = (py0 + py1) / 2, hTxt = s.m != null ? fmtHrs(s.m, L) : fmtNum(s.n, L), natTxt = dTerm('n.' + s.nat), nTxt = fmtNum(s.n, L) + ' ' + dTerm('n.dec');
          if (bh >= 82 && bw >= 200) {
            x.fillStyle = '#ffffff'; FIT(x, hTxt, Math.min(54, bh * 0.34), 780, bw - 26); x.fillText(hTxt, midX, midY - bh * 0.17);
            x.fillStyle = COL_HI[s.nat] || '#fff'; FIT(x, natTxt, Math.min(34, bh * 0.22), 650, bw - 26); x.fillText(natTxt, midX, midY + bh * 0.13);
            x.fillStyle = 'rgba(232,238,252,.78)'; FIT(x, nTxt, Math.min(24, bh * 0.16), 500, bw - 26); x.fillText(nTxt, midX, midY + bh * 0.33);
          } else if (bh >= 34) {
            x.fillStyle = '#ffffff'; FIT(x, hTxt + ' · ' + natTxt, Math.min(28, bh * 0.54), 700, bw - 18); x.fillText(hTxt + ' · ' + natTxt, midX, midY);
          } else {
            x.fillStyle = '#ffffff'; FIT(x, hTxt, 22, 650, bw - 14); x.fillText(hTxt, midX, midY);
          }
        });
      });
    }, 1.2);
    faceMat.roughness = 0.85; faceMat.metalness = 0.0;
    cols.forEach(function (c) {
      c.segs.forEach(function (s) {
        const bw = c.x1 - c.x0 - 0.14, bh = s.y1 - s.y0 - 0.12, cxm = (c.x0 + c.x1) / 2, cym = (s.y0 + s.y1) / 2, dep = s.emph ? 1.35 : 0.55;
        if (bh < 0.08) return;
        M.sh(box(inner, COL_BODY[s.nat] || M.steelD, cxm, s.y0 + 0.06, dep / 2, bw, bh, dep));
        const ge = new THREE.PlaneGeometry(bw, bh), uv = ge.attributes.uv;
        const u0 = (c.x0 - Mx0) / MW, u1 = (c.x1 - Mx0) / MW, v0 = (s.y0 - base) / MH, v1 = (s.y1 - base) / MH;
        for (let k = 0; k < uv.count; k++) uv.setXY(k, lerp(u0, u1, uv.getX(k)), lerp(v0, v1, uv.getY(k)));
        const fm = new THREE.Mesh(ge, faceMat); fm.position.set(cxm, cym, dep + 0.02); inner.add(fm);
        if (s.emph) {
          const fz = dep + 0.05, t = 0.13;
          box(inner, M.orangeGlow, cxm, s.y1 - 0.06 - t / 2, fz, bw + t, t, t, { noShadow: true });
          box(inner, M.orangeGlow, cxm, s.y0 + 0.06 - t / 2, fz, bw + t, t, t, { noShadow: true });
          box(inner, M.orangeGlow, c.x0 + 0.07, s.y0 + 0.06, fz, t, bh, t, { noShadow: true });
          box(inner, M.orangeGlow, c.x1 - 0.07, s.y0 + 0.06, fz, t, bh, t, { noShadow: true });
        }
      });
    });
    let morph = 0, morphTo = 0, lastL = '';
    inner.visible = false; inner.scale.set(1, 1, 0.005);
    g.userData.setState = function (st, instant) {
      morphTo = (st && st.morph && !st.parked && !st.inactive) ? 1 : 0;
      if (instant || reduced) { morph = morphTo; inner.scale.z = lerp(0.005, 1, morph); inner.visible = morph > 0.015; }
    };
    K.anim.push(function () {
      if (!g.visible) return;
      const L = lang(); if (L !== lastL) { lastL = L; faceMat.userData.t.set(); }
      if (!reduced && Math.abs(morph - morphTo) > 0.002) morph = damp(morph, morphTo, morphTo > morph ? 4.8 : 6.5, ST.dt);
      else morph = morphTo;
      inner.visible = morph > 0.015;
      if (inner.visible) inner.scale.z = lerp(0.005, 1, smooth(morph));
    });
    return g;
  };

  // ---- persistent 3D floating software-dev graph in front of mainBoard (46 `graph` full -> 47 `two` folded -> 48 retracted) ----
  B.devGraph3D = function () {
    const g = new THREE.Group(), G = DG.graph;
    if (!G || !G.classes || !G.classes.length) return g;
    const inner = new THREE.Group(); inner.userData.dyn = true; g.add(inner);
    const classes = G.classes.map(function (c, ci) {
      return { id: c.id, ci: ci, en: c.en, fr: c.fr, p: c.p, q: c.q, members: [], x: c.p[0], y: c.p[1], w: 180, h: 52, cur: V3(0, 0, 0) };
    });
    const cById = {}; classes.forEach((c) => { cById[c.id] = c; });
    const nodes = G.nodes.map(function (n) {
      const c = cById[n.c];
      const o = { id: n.id, cls: c, label: n.label, i: c.members.length, ox: 0, oy: 0, vx: 0, vy: 0, ph: c.ci * 2.1 + c.members.length * 1.3, w: 140, h: 36, cur: V3(0, 0, 0) };
      c.members.push(o); return o;
    });
    const nById = {}; nodes.forEach((n) => { nById[n.id] = n; });
    const cRel = G.classRelations.map((r) => ({ a: cById[r.a], b: cById[r.b], en: r.en, fr: r.fr }));
    const rels = G.relations.map((r) => ({ a: nById[r.a], b: nById[r.b] })).filter((r) => r.a && r.b);

    // Deterministic ring + gentle repulsion layout in 2D stage space (computed once so all 25 pills stay cleanly separated)
    classes.forEach(function (c, ci) {
      const n = c.members.length; c.ring = 112 + 12 * n;
      c.members.forEach(function (m, i) {
        const a = -1.2 + ci * 0.9 + (i / n) * TAU;
        m.ox = Math.cos(a) * c.ring; m.oy = Math.sin(a) * c.ring * 0.78;
      });
    });
    const allN = classes.concat(nodes);
    for (let it = 0; it < 140; it++) {
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i], c = n.cls, x = c.p[0] + n.ox, y = c.p[1] + n.oy;
        const d = Math.hypot(n.ox, n.oy) || 1, f = 0.055 * (d - c.ring);
        let fx = -n.ox / d * f, fy = -n.oy / d * f;
        for (let j = 0; j < allN.length; j++) {
          const o = allN[j]; if (o === n) continue;
          const ox = o.members ? o.p[0] : o.cls.p[0] + o.ox, oy = o.members ? o.p[1] : o.cls.p[1] + o.oy;
          const u = (x - ox) / ((n.w + o.w) / 2 + 28), v = (y - oy) / ((n.h + o.h) / 2 + 22), nd = Math.hypot(u, v) || 0.01;
          if (nd < 1.45) { const k = (1.45 - nd) * (o.members ? 8 : 5.5) / nd; fx += u * k; fy += v * k; }
        }
        if (x < 105) fx += (105 - x) * 0.25; if (x > 1815) fx -= (x - 1815) * 0.25;
        if (y < 230) fy += (230 - y) * 0.25; if (y > 960) fy -= (y - 960) * 0.25;
        n.vx = clamp((n.vx + fx) * 0.78, -12, 12); n.vy = clamp((n.vy + fy) * 0.78, -12, 12);
        n.ox += n.vx; n.oy += n.vy;
      }
    }

    // Coordinate mappers onto mainBoard local space (x in [-19..+19], y in [1.2..21.7])
    const mapFull = (sx, sy) => [(sx / 1920 - 0.5) * 35.6, 19.3 - ((sy - 190) / 790) * 16.5];
    const mapFold = (qx, qy) => [-14.8 + ((qx - 200) / 540) * 10.6, 15.8 - ((qy - 330) / 502) * 8.8];

    // Helper: crisp pill card mesh (3D backing plate + sharp canvas face)
    const pills = [];
    function makePill(isClass, getTxt, hWorld) {
      const grp = new THREE.Group(); grp.userData.dyn = true;
      const cv = document.createElement('canvas'); cv.width = isClass ? 440 : 360; cv.height = isClass ? 96 : 72;
      const cx = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, toneMapped: false });
      const backMat = new THREE.MeshStandardMaterial({ color: isClass ? 0x18274a : 0x0f1830, roughness: 0.65, metalness: 0.15, emissive: isClass ? 0x204070 : 0x0b1428, emissiveIntensity: 0.5 });
      const back = new THREE.Mesh(new THREE.BoxGeometry(1, 1, isClass ? 0.22 : 0.12), backMat); back.position.z = isClass ? -0.12 : -0.07; grp.add(back);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); grp.add(face);
      inner.add(grp);
      const entry = { grp, back, face, tex, cx, cv, getTxt, isClass, hWorld, wWorld: 2.5, draw: function () {
        const s = getTxt(), w = cv.width, h = cv.height;
        cx.clearRect(0, 0, w, h);
        cx.font = (isClass ? '720 42px ' : '580 31px ') + FONT;
        const tw = Math.min(w - 48, cx.measureText(s).width);
        const bw = Math.min(w - 8, Math.max(isClass ? 150 : 110, tw + (isClass ? 52 : 40))), bx = (w - bw) / 2;
        cx.fillStyle = isClass ? '#132240' : '#0e172c';
        cx.strokeStyle = isClass ? '#e87432' : '#7fe3ff'; cx.lineWidth = isClass ? 6 : 3.5;
        cx.beginPath(); cx.roundRect(bx, 6, bw, h - 12, (h - 12) / 2); cx.fill(); cx.stroke();
        cx.fillStyle = isClass ? '#ffffff' : '#e6f2ff'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
        FIT(cx, s, isClass ? 40 : 30, isClass ? 720 : 580, bw - 30);
        cx.fillText(s, w / 2, h / 2 + 1);
        tex.needsUpdate = true;
        const wFull = hWorld * (w / h);
        face.scale.set(wFull, hWorld, 1);
        back.scale.set(wFull * (bw / w) * 0.96, hWorld * 0.84, 1);
        entry.wWorld = wFull * (bw / w);
      } };
      entry.draw(); pills.push(entry); return entry;
    }

    const cCards = classes.map((c) => makePill(true, () => c[lang()] || c.fr, 1.32));
    const nCards = nodes.map((n) => makePill(false, () => trG(n.label), 0.82));

    // Dynamic line segments: class relations (orange/cyan bright), entity spokes & relations (soft cyan)
    const cEdgeNonLoop = cRel.filter((r) => r.a !== r.b);
    const cEdgePos = new Float32Array(cEdgeNonLoop.length * 6);
    const cEdgeGeo = new THREE.BufferGeometry(); cEdgeGeo.setAttribute('position', new THREE.BufferAttribute(cEdgePos, 3));
    const cEdgeMat = new THREE.LineBasicMaterial({ color: 0xffa66b, transparent: true, opacity: 0.9 });
    const cEdges = new THREE.LineSegments(cEdgeGeo, cEdgeMat); cEdges.frustumCulled = false; cEdges.userData.dyn = true; inner.add(cEdges);

    // Self-loop ring + label for lib -> lib ("dépend de") when folded
    const loopRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 6, 22), new THREE.MeshBasicMaterial({ color: 0xffa66b, toneMapped: false }));
    loopRing.userData.dyn = true; inner.add(loopRing);
    const libCls = cById.lib, loopRel = cRel.find((r) => r.a === r.b) || null;
    let loopTag = null;
    if (loopRel) {
      const lcv = document.createElement('canvas'); lcv.width = 256; lcv.height = 52;
      const lcx = lcv.getContext('2d'), ltex = new THREE.CanvasTexture(lcv); ltex.colorSpace = THREE.SRGBColorSpace;
      const lm = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.46), new THREE.MeshBasicMaterial({ map: ltex, transparent: true, alphaTest: 0.04, toneMapped: false }));
      lm.userData.dyn = true; inner.add(lm);
      loopTag = { m: lm, draw: function () {
        const s = loopRel[lang()] || loopRel.fr;
        lcx.clearRect(0, 0, 256, 52); lcx.font = '600 24px ' + FONT;
        const bw = Math.min(248, lcx.measureText(s).width + 26), bx = (256 - bw) / 2;
        lcx.fillStyle = 'rgba(10,16,34,.88)'; lcx.strokeStyle = 'rgba(255,166,107,.65)'; lcx.lineWidth = 2;
        lcx.beginPath(); lcx.roundRect(bx, 6, bw, 40, 12); lcx.fill(); lcx.stroke();
        lcx.fillStyle = '#ffd9c2'; lcx.textAlign = 'center'; lcx.textBaseline = 'middle';
        FIT(lcx, s, 23, 600, bw - 14); lcx.fillText(s, 128, 27);
        ltex.needsUpdate = true;
      } };
      loopTag.draw();
    }

    const spokePos = new Float32Array((nodes.length + rels.length) * 6);
    const spokeGeo = new THREE.BufferGeometry(); spokeGeo.setAttribute('position', new THREE.BufferAttribute(spokePos, 3));
    const spokeMat = new THREE.LineBasicMaterial({ color: 0x7fe3ff, transparent: true, opacity: 0.48 });
    const spokes = new THREE.LineSegments(spokeGeo, spokeMat); spokes.frustumCulled = false; spokes.userData.dyn = true; inner.add(spokes);

    // Relation verb chips at class-edge midpoints
    const relTags = cEdgeNonLoop.map(function (r) {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 52;
      const cx = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, toneMapped: false });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.54), mat); m.userData.dyn = true; inner.add(m);
      const o = { r, m, cx, cv, tex, draw: function () {
        const s = r[lang()] || r.fr;
        cx.clearRect(0, 0, 256, 52); cx.font = '600 24px ' + FONT;
        const bw = Math.min(248, cx.measureText(s).width + 26), bx = (256 - bw) / 2;
        cx.fillStyle = 'rgba(10,16,34,.88)'; cx.strokeStyle = 'rgba(255,166,107,.65)'; cx.lineWidth = 2;
        cx.beginPath(); cx.roundRect(bx, 6, bw, 40, 12); cx.fill(); cx.stroke();
        cx.fillStyle = '#ffd9c2'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
        FIT(cx, s, 23, 600, bw - 14); cx.fillText(s, 128, 27);
        tex.needsUpdate = true;
      } };
      o.draw(); return o;
    });

    let deploy = 0, deployTo = 0, fold = 0, foldTo = 0, lastL = '';
    inner.visible = false;
    g.userData.setState = function (st, instant) {
      const gm = (st && !st.parked && !st.inactive && st.graphMode) ? st.graphMode : 'hidden';
      deployTo = gm === 'hidden' ? 0 : 1;
      if (gm !== 'hidden') foldTo = gm === 'folded' ? 1 : 0;
      if (instant || reduced) { deploy = deployTo; fold = foldTo; inner.visible = deploy > 0.015; }
    };

    K.anim.push(function (t) {
      if (!g.visible) return;
      const L = lang(), dt = ST.dt;
      if (L !== lastL) { lastL = L; pills.forEach((p) => p.draw()); relTags.forEach((o) => o.draw()); if (loopTag) loopTag.draw(); }
      if (reduced) { deploy = deployTo; fold = foldTo; }
      else {
        deploy = damp(deploy, deployTo, deployTo > deploy ? 4.2 : 6.0, dt);
        fold = damp(fold, foldTo, 4.5, dt);
      }
      inner.visible = deploy > 0.015;
      if (!inner.visible) return;
      const dE = smooth(deploy), fE = smooth(fold), live = !reduced && fE < 0.85;
      // Update 7 class positions (lerp full <-> folded)
      classes.forEach(function (c, ci) {
        const pf = mapFull(c.p[0], c.p[1]), pq = mapFold(c.q[0], c.q[1]);
        const wx = live ? Math.sin(t * 0.42 + ci * 1.7) * 0.18 * (1 - fE) : 0;
        const wy = live ? Math.cos(t * 0.36 + ci * 2.1) * 0.14 * (1 - fE) : 0;
        const lx = lerp(pf[0], pq[0], fE) + wx, ly = lerp(pf[1], pq[1], fE) + wy;
        const lz = lerp(0.06, lerp(2.1 + (ci % 3) * 0.55, 1.15 + (ci % 2) * 0.22, fE), dE);
        c.cur.set(lx, ly, lz);
        const card = cCards[ci].grp;
        card.position.copy(c.cur);
        const sc = lerp(0.86, 1, dE) * lerp(1.0, 0.88, fE);
        card.scale.setScalar(sc);
      });
      // Update 25 entity positions (orbit around class in full, tuck cleanly inside class in folded)
      const entAlpha = (1 - fE) * dE;
      nodes.forEach(function (n, ni) {
        const c = n.cls, card = nCards[ni].grp;
        if (entAlpha < 0.03) { card.visible = false; n.cur.copy(c.cur); return; }
        card.visible = true;
        const pf = mapFull(c.p[0] + n.ox, c.p[1] + n.oy);
        const wx = live ? Math.sin(t * 0.55 + n.ph) * 0.12 : 0, wy = live ? Math.cos(t * 0.48 + n.ph * 1.3) * 0.10 : 0;
        const lx = lerp(c.cur.x, pf[0] + wx, 1 - fE), ly = lerp(c.cur.y, pf[1] + wy, 1 - fE);
        const lz = lerp(c.cur.z - 0.15, c.cur.z + 0.85 + ((n.i % 3) - 1) * 0.25, 1 - fE);
        n.cur.set(lx, ly, lz);
        card.position.copy(n.cur);
        card.scale.setScalar(lerp(0.25, 1.0, entAlpha));
      });
      // Class relation segments + verb chips
      cEdgeNonLoop.forEach(function (r, i) {
        const a = r.a.cur, b = r.b.cur, o = i * 6;
        cEdgePos[o] = a.x; cEdgePos[o + 1] = a.y; cEdgePos[o + 2] = a.z - 0.16;
        cEdgePos[o + 3] = b.x; cEdgePos[o + 4] = b.y; cEdgePos[o + 5] = b.z - 0.16;
        const rt = relTags[i].m;
        rt.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2 - 0.04);
        rt.scale.setScalar(lerp(1.0, 0.72, fE) * dE);
        rt.visible = dE > 0.35;
      });
      cEdgeGeo.attributes.position.needsUpdate = true;
      cEdgeMat.opacity = 0.88 * dE;
      if (libCls) {
        loopRing.visible = fE > 0.25 && dE > 0.35;
        loopRing.position.set(libCls.cur.x + 1.45, libCls.cur.y + 0.52, libCls.cur.z - 0.12);
        loopRing.scale.setScalar(smooth((fE - 0.2) / 0.8) * dE);
        if (loopTag) {
          loopTag.m.visible = loopRing.visible;
          loopTag.m.position.set(libCls.cur.x + 1.45, libCls.cur.y + 1.38, libCls.cur.z - 0.02);
          loopTag.m.scale.setScalar(smooth((fE - 0.2) / 0.8) * dE);
        }
      }
      // Entity spokes & instance links
      let si = 0;
      if (entAlpha > 0.04) {
        spokes.visible = true;
        nodes.forEach(function (n) {
          const a = n.cls.cur, b = n.cur;
          spokePos[si++] = a.x; spokePos[si++] = a.y; spokePos[si++] = a.z - 0.14;
          spokePos[si++] = b.x; spokePos[si++] = b.y; spokePos[si++] = b.z - 0.10;
        });
        rels.forEach(function (r) {
          const a = r.a.cur, b = r.b.cur;
          spokePos[si++] = a.x; spokePos[si++] = a.y; spokePos[si++] = a.z - 0.12;
          spokePos[si++] = b.x; spokePos[si++] = b.y; spokePos[si++] = b.z - 0.12;
        });
        spokeGeo.attributes.position.needsUpdate = true;
        spokeMat.opacity = 0.46 * entAlpha;
      } else {
        spokes.visible = false;
      }
    });
    return g;
  };

  // where the avatar cannot walk while any of these shed scenes is active
  K.blocked = function (parts, x, z) {
    if (parts.devBelt && parts.devBelt.o > 0.5) {
      if (x > LINE.x0 - 2 && x < LINE.x1 + 14 && Math.abs(z - LINE.z) < LINE.off + 3.2) return true;
    }
    if (parts.dgdesk && parts.dgdesk.o > 0.5) {
      const dp = parts.dgdesk.obj.position, dr = parts.dgdesk.obj.rotation.y, cs = Math.cos(dr), sn = Math.sin(dr), dx = x - dp.x, dz = z - dp.z;
      if (Math.abs(dx * cs - dz * sn) < 6.8 && Math.abs(dx * sn + dz * cs) < 2.8) return true;
    }
    if (parts.dgcond && parts.dgcond.o > 0.5) { const cp = parts.dgcond.obj.position; if (Math.hypot(x - cp.x, z - cp.z) < 4.4) return true; }
    if (parts.mainBoard && parts.mainBoard.o > 0.5) { const bp = parts.mainBoard.obj.position; if (Math.abs(x - bp.x) < 20.5 && Math.abs(z - bp.z) < 2.2) return true; }
    if (parts.specBoard && parts.specBoard.o > 0.5) { const bp = parts.specBoard.obj.position; if (Math.abs(x - bp.x) < 4.8 && Math.abs(z - bp.z) < 2.2) return true; }
    if (parts.planBoard && parts.planBoard.o > 0.5) { const bp = parts.planBoard.obj.position; if (Math.abs(x - bp.x) < 4.8 && Math.abs(z - bp.z) < 2.2) return true; }
    if (parts.cineScreen && parts.cineScreen.o > 0.5) { const cp = parts.cineScreen.obj.position; if (Math.abs(x - cp.x) < 13.5 && Math.abs(z - cp.z) < 2.2) return true; }
    if (parts.dcblind && parts.dcblind.o > 0.5) { const bp = parts.dcblind.obj.position; if (x > bp.x + 3 && x < bp.x + 26 && Math.abs(z - (bp.z + 2)) < 2.6) return true; }
    return false;
  };
}
