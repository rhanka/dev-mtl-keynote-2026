// The agents of the factory as humanoid robots: two existing robot descriptions (ROBOTS, written by
// tools/make-robots.mjs from MuJoCo Menagerie, BSD-3-Clause, see LICENSES.md), each one skinned mesh on its own
// kinematic tree (one bone per joint, rigid weights), so every joint of the description can be driven.
// Nothing is decoded until the first robot is shown. No texture, no marking: two surfaces of the scene (dark steel, white paint).
// A part of the slide scaled 0.85 or more gets the tall robot (1.80 m), a smaller one the small robot (1.32 m), both at
// their real size whatever the scale of the part. Around a conveyor the robot steps up to the belt (userData.gap, set by
// the controller); an arm the slide mounts behind a counter (a part above the floor) becomes a robot standing beside that counter; elsewhere it stands where the arm stood.
function makeRobots(K, mats) {
  if (typeof ROBOTS === 'undefined' || !ROBOTS || !ROBOTS.models) return null;
  const UNIT = 1 / 0.24, models = {}, all = [];   // scene units per metre
  const bytes = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  // the names the two descriptions give to the same joints (L / R are spelled out below)
  const NAMES = {
    tall: { hip: '_hip_pitch', knee: '_knee', ankle: '_ankle', shP: '_shoulder_pitch', shR: '_shoulder_roll', shY: '_shoulder_yaw', elbow: '_elbow', yaw: 'torso', face: [0.06, 0, 0.674, 0.058, 0.063, 0.072], eye: [0.1145, 0, 0.688, 0.09] },
    small: { hip: '_hip_pitch', knee: '_knee', ankle: '_ankle_pitch', shP: '_shoulder_pitch', shR: '_shoulder_roll', shY: '_shoulder_yaw', elbow: '_elbow', wrP: '_wrist_pitch', wrR: '_wrist_roll', yaw: 'waist_yaw', pitch: 'waist_pitch', face: [0.008, 0, 0.44, 0.06, 0.064, 0.082], eye: [0.064, 0, 0.455, 0.085] },
  };
  // arm angles (radians): at rest beside the body, hands ready over the work, and reaching into it
  const POSES = {
    tall: { rest: [0.25, 0.08, 0, 0.35], ready: [-0.5, 0.1, 0.0, 0.2], reach: [-1.0, 0.06, -0.1, 0.75], lean: 0.2, knee: 0.14, gap: 1.35 },
    small: { rest: [0.2, 0.15, 0, 0.9], ready: [-0.15, 0.12, 0.0, 0.25], reach: [-0.75, 0.1, -0.1, 0.55], lean: 0.26, knee: 0.16, gap: 1.6 },
  };
  function geometry(D, k) {
    if (D.geo[k]) return D.geo[k];
    // packing: see tools/make-robots.mjs
    const L = D.def.lods[k], n = L.n, nt = L.groups[0] + L.groups[1], pos = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), idx = n > 65535 ? new Uint32Array(nt) : new Uint16Array(nt);
    let u = bytes(L.p), o = 0; const leb = function () { let v = 0, sft = 0, c; do { c = u[o++]; v |= (c & 127) << sft; sft += 7; } while (c > 127); return v; };
    for (let i = 0, last = [0, 0, 0]; i < n * 3; i++) { const z = leb(), c = i % 3; last[c] += z & 1 ? -(z + 1) / 2 : z / 2; pos[i] = last[c] / D.def.q; }
    u = bytes(L.b); o = 0; for (let v = 0; v < n;) { const b = u[o++], e = v + leb(); for (; v < e; v++) { si[v * 4] = b; sw[v * 4] = 1; } }
    u = bytes(L.i); o = 0; for (let i = 0, next = 0; i < nt; i++) { const d = leb(); idx[i] = next - d; if (!d) next++; }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.addGroup(0, L.groups[0], 0); g.addGroup(L.groups[0], L.groups[1], 1);
    const c = BGU.toCreasedNormals(g, k ? 0.9 : 0.62); g.dispose(); c.boundingSphere = new THREE.Sphere(V3(0, 0, D.def.height / 2), D.def.height * 0.8); c.boundingBox = new THREE.Box3(V3(-0.8, -0.8, 0), V3(0.8, 0.8, D.def.height));
    return (D.geo[k] = c);
  }
  function model(id) {
    if (models[id]) return models[id];
    const def = ROBOTS.models[id], D = models[id] = { id: id, def: def, geo: [], N: NAMES[id], P: POSES[id] }, at = {}; def.bones.forEach((b, i) => { if (b.j) at[b.j] = i; });
    // rest positions of the bones in the model: where the hips are (the body leans about them), the lengths of thigh and shank
    const W = def.bones.map(() => null); def.bones.forEach(function (b, i) { const q = new THREE.Quaternion(b.q[1], b.q[2], b.q[3], b.q[0]), t = V3(b.t[0], b.t[1], b.t[2]); if (b.p < 0) W[i] = { q: q, t: t }; else W[i] = { q: W[b.p].q.clone().multiply(q), t: t.applyQuaternion(W[b.p].q).add(W[b.p].t) }; });
    const hip = W[at['left' + D.N.hip]].t, knee = W[at['left' + D.N.knee]].t, ank = W[at['left' + D.N.ankle]].t; D.hip = V3(hip.x - W[0].t.x, 0, hip.z - W[0].t.z); D.leg = hip.distanceTo(knee) + knee.distanceTo(ank); D.at = at;
    return D;
  }
  const faceGeo = new THREE.SphereGeometry(1, 14, 10), eyeGeo = new THREE.BoxGeometry(0.014, 1, 0.016);
  const AX = V3(0, 0, 0), Q1 = new THREE.Quaternion(), BASIS = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1));   // model x forward, y left, z up -> scene z, x, y
  function instance(id) {
    const D = model(id), rig = new THREE.Group(), bones = D.def.bones.map(function (b) { const o = new THREE.Bone(); o.position.set(b.t[0], b.t[1], b.t[2]); o.quaternion.set(b.q[1], b.q[2], b.q[3], b.q[0]); o.userData.q0 = o.quaternion.clone(); o.userData.p0 = o.position.clone(); return o; });
    D.def.bones.forEach(function (b, i) { if (b.p >= 0) bones[b.p].add(bones[i]); else rig.add(bones[i]); });
    rig.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(bones), lods = [null, null];
    function lod(k) { if (!lods[k]) { const m = new THREE.SkinnedMesh(geometry(D, k), [mats.dark, mats.light]); m.castShadow = true; m.receiveShadow = true; m.bind(skeleton, new THREE.Matrix4()); m.visible = false; rig.add(m); lods[k] = m; } return lods[k]; }
    // the head of both descriptions is an open shell: a dark face shield fills it, with the one sign of the agents of
    // this factory, a thin teal light across the face
    const hb = bones[D.at[D.N.pitch || D.N.yaw]], F = D.N.face, E = D.N.eye, face = new THREE.Mesh(faceGeo, mats.visor), eye = new THREE.Mesh(eyeGeo, mats.glow);
    face.position.set(F[0], F[1], F[2]); face.scale.set(F[3], F[4], F[5]); eye.position.set(E[0], E[1], E[2]); eye.scale.set(1, E[3], 1); hb.add(face); hb.add(eye);
    rig.quaternion.copy(BASIS);
    const R = { id: id, D: D, rig: rig, bones: bones, lods: lods, lod: lod, cur: -1 };
    R.set = function (joint, angle) { const i = D.at[joint]; if (i == null) return; const b = bones[i], d = D.def.bones[i]; AX.set(d.a[0], d.a[1], d.a[2]); if (d.r) angle = clamp(angle, d.r[0], d.r[1]); b.quaternion.copy(b.userData.q0).multiply(Q1.setFromAxisAngle(AX, angle)); };
    R.show = function (k) { if (R.cur === k) return; lod(k).visible = true; if (lods[1 - k]) lods[1 - k].visible = false; R.cur = k; };
    return R;
  }
  const ease = (x) => x * x * (3 - 2 * x), bump = (x, w) => { const d = Math.abs(x - 0.5) / w; return d >= 1 ? 0 : ease(1 - d); };
  const wP = V3(0, 0, 0), HP = V3(0, 0, 0);
  // i: index of the part; the pace and phase are those of the arm it replaces
  function robot(i) {
    const g = new THREE.Group(), inst = {}, ph = i * 1.7, sp = 0.9 + (i % 5) * 0.13; let cur = null;
    const st = { g: g, inst: inst, pose: null }; all.push(st);
    K.anim.push(function (t) {
      if (!g.visible) return;
      const s = g.userData.ps || g.scale.x || 1, id = s >= 0.85 ? 'tall' : 'small';
      if (!cur || cur.id !== id) { if (cur) cur.rig.visible = false; cur = inst[id] || (inst[id] = instance(id)); if (!cur.rig.parent) g.add(cur.rig); cur.rig.visible = true; st.cur = cur; }
      const D = cur.D, N = D.N, P = D.P, k = UNIT / (g.scale.x || 1), gap = g.userData.gap || 0, fwd = (gap < 0 ? 1.9 : Math.max(0, gap - P.gap)) / s, side = gap < 0 ? 2.9 / s : 0;   // up to the belt; beside the counter the arm was mounted behind; else where the arm stood
      // level of detail: the full mesh near the camera, the light one beyond (and always on the low quality level)
      g.getWorldPosition(wP); const d = K.camPos ? wP.distanceTo(K.camPos) * (K.camFov || 36) / 36 : 0, near = K.robotNear != null ? K.robotNear : K.quality === 'low' ? 0 : 46; cur.show(d < (cur.cur === 0 ? near * 1.12 : near) ? 0 : 1);
      // work cycle: one hand reaches into the work while the other waits, the body turns a little towards the working hand, a glance aside now and then
      const a = t * sp + ph, c = a * 0.55, kl = Math.pow(Math.max(0, Math.sin(c)), 1.4), kr = Math.pow(Math.max(0, -Math.sin(c)), 1.4), gl = (t * 0.07 + i * 0.37) % 1, look = bump(gl, 0.12) * (i % 2 ? 0.7 : -0.7);
      const q = st.pose, lean = q ? q.lean || 0 : P.lean * (0.35 + 0.65 * Math.max(kl, kr)) * (1 - 0.6 * Math.abs(look)), bend = (q && q.knee != null ? q.knee : P.knee) + 0.025 * Math.sin(t * 1.1 + ph), yaw = q ? q.yaw || 0 : (kr - kl) * 0.16 + look + Math.sin(a * 0.31) * 0.05;
      const arm = function (side, sg, kk) {
        const A = q ? q.arm || P.ready : null, w = (1 - Math.abs(look) * 0.8) * kk, m = (n) => A ? A[n] : lerp(P.ready[n], P.reach[n], w) + (n === 0 ? Math.sin(a * 1.3 + sg) * 0.03 : 0);
        cur.set(side + N.shP, m(0)); cur.set(side + N.shR, sg * m(1)); cur.set(side + N.shY, sg * m(2)); cur.set(side + N.elbow, m(3));
        if (N.wrP) { cur.set(side + N.wrP, q && q.wrist != null ? q.wrist : 0.25 * w); cur.set(side + N.wrR, sg * (q && q.roll != null ? q.roll : 0.3 * Math.sin(a * 1.1) * w)); }
      };
      arm('left', 1, kl); arm('right', -1, kr);
      cur.set(N.yaw, yaw); let hipLean = lean; if (N.pitch) { cur.set(N.pitch, lean * 0.6); hipLean = lean * 0.4; }
      ['left', 'right'].forEach(function (side) { cur.set(side + N.hip, -bend - hipLean); cur.set(side + N.knee, 2 * bend); cur.set(side + N.ankle, -bend); });
      // the pelvis leans about the hips and comes down by what the bent legs lose, so the feet stay where they are
      const pel = cur.bones[0]; pel.quaternion.copy(pel.userData.q0).multiply(Q1.setFromAxisAngle(AX.set(0, 1, 0), hipLean)); HP.copy(D.hip).applyQuaternion(Q1); pel.position.copy(pel.userData.p0); pel.position.x += D.hip.x - HP.x; pel.position.z += D.hip.z - HP.z - D.leg * (1 - Math.cos(bend));
      cur.rig.scale.setScalar(k); cur.rig.position.set(side, 0, fwd);
    });
    return g;
  }
  robot.all = all; robot.models = models;
  robot.stats = function () { let hi = 0, lo = 0; all.forEach(function (s) { if (s.g.visible && s.cur) { if (s.cur.cur === 0) hi++; else lo++; } }); return { near: hi, far: lo }; };
  return robot;
}
