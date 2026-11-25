// The realistic avatar of this mode. Any .glb that follows docs/avatar-contract.md works; the built-in one is a
// neutral procedural mannequin (assets/avatar-placeholder.glb, CC0, no likeness of anyone).
// Animation is procedural from the bone names unless the file brings clips named Idle / Walk / Talk.
const AV_BONES = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'leftShoulder', 'leftUpperArm', 'leftLowerArm', 'leftHand', 'rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand', 'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot'];
const AV_ALIAS = { hips: ['pelvis'], chest: ['spine1'], upperchest: ['spine2'], leftupperarm: ['leftarm'], leftlowerarm: ['leftforearm'], rightupperarm: ['rightarm'], rightlowerarm: ['rightforearm'], leftupperleg: ['leftupleg'], leftlowerleg: ['leftleg'], rightupperleg: ['rightupleg'], rightlowerleg: ['rightleg'] };
const VISEMES = ['sil', 'PP', 'FF', 'TH', 'DD', 'kk', 'CH', 'SS', 'nn', 'RR', 'aa', 'E', 'I', 'O', 'U'];
function b64buf(s) { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; }

// Text -> rough viseme track ("visemeSource": "text"): used for tests and when a track has no visemes.
function textVisemes(text, rate) {
  const map = { a: 'aa', à: 'aa', â: 'aa', e: 'E', é: 'E', è: 'E', ê: 'E', i: 'I', y: 'I', î: 'I', o: 'O', ô: 'O', u: 'U', ù: 'U', p: 'PP', b: 'PP', m: 'PP', f: 'FF', v: 'FF', t: 'DD', d: 'DD', k: 'kk', g: 'kk', q: 'kk', c: 'kk', s: 'SS', z: 'SS', j: 'CH', x: 'SS', n: 'nn', l: 'nn', r: 'RR', h: 'sil', w: 'U' };
  const out = [], d = 1 / (rate || 13); let t = 0;
  for (const ch of String(text).toLowerCase()) { const v = map[ch]; if (v) { out.push({ t: +t.toFixed(3), d: d, v: v }); t += d; } else if (/[\s,.;:!?]/.test(ch)) { out.push({ t: +t.toFixed(3), d: /[.;:!?]/.test(ch) ? 0.32 : 0.1, v: 'sil' }); t += /[.;:!?]/.test(ch) ? 0.32 : 0.1; } }
  return { visemes: out, duration: t };
}

function makeAvatar(onReady, src) {
  const A = { root: new THREE.Group(), ready: false, walk: 0, talk: 0, point: 0, pointDir: V3(0, 0, 1), look: V3(0, 0, 1), lookK: 0, info: null, track: null, trackT: 0, playing: false, speed: 0 };
  const bones = {}, rest = {}, morphs = [], vis = {}, extra = {}; let mixer = null, actions = null, phase = 0, blinkT = 2, order = [], wWalk = 0, wTalk = 0, lookY = 0, lookP = 0;
  const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), v1 = V3(0, 0, 0), v2 = V3(0, 0, 0), E = new THREE.Euler();
  function setup(gltf) {
    const model = gltf.scene; A.root.add(model); model.updateMatrixWorld(true);
    const box3 = new THREE.Box3().setFromObject(model), hgt = Math.max(0.5, box3.max.y - box3.min.y); model.scale.setScalar(7.4 / hgt); model.position.y = -box3.min.y * 7.4 / hgt; model.updateMatrixWorld(true);
    const inv = new THREE.Quaternion().copy(A.root.getWorldQuaternion(qA)).invert(), names = {};
    model.traverse(function (o) {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; if (o.morphTargetDictionary) morphs.push(o); }
      if (o.name) names[o.name.toLowerCase().replace(/^mixamorig:?|^j_bip_[clr]_|[\s_.-]/g, '')] = o;
    });
    AV_BONES.forEach(function (b) { const k = b.toLowerCase(), o = names[k] || (AV_ALIAS[k] || []).map((a) => names[a]).filter(Boolean)[0]; if (o) bones[b] = o; });
    order = AV_BONES.filter((b) => bones[b]);
    order.forEach(function (b) {
      const o = bones[b], r = rest[b] = { local: o.quaternion.clone(), world: o.getWorldQuaternion(new THREE.Quaternion()).premultiply(inv), pos: o.position.clone(), dir: null, parent: null };
      let p = o.parent; while (p && p !== model) { const pn = order.find((n) => bones[n] === p); if (pn) { r.parent = pn; break; } p = p.parent; }
      r.pworld = o.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(inv);
    });
    const child = { leftUpperArm: 'leftLowerArm', leftLowerArm: 'leftHand', rightUpperArm: 'rightLowerArm', rightLowerArm: 'rightHand', leftUpperLeg: 'leftLowerLeg', leftLowerLeg: 'leftFoot', rightUpperLeg: 'rightLowerLeg', rightLowerLeg: 'rightFoot' };
    Object.keys(child).forEach(function (b) { if (bones[b] && bones[child[b]]) rest[b].dir = bones[child[b]].getWorldPosition(V3(0, 0, 0)).sub(bones[b].getWorldPosition(v1)).applyQuaternion(inv).normalize(); });
    const clips = {}; (gltf.animations || []).forEach((c) => { clips[c.name.toLowerCase()] = c; });
    const pick = (list) => { for (let i = 0; i < list.length; i++) if (clips[list[i]]) return clips[list[i]]; return null; };
    const cIdle = pick(['idle', 'mocap.idle.1', 'mocap.idle.2', 'mocap.idle.3']), cWalk = pick(['walk', 'mocap.walk']), cJog = pick(['jog', 'mocap.jog']), cTalk = pick(['talk', 'mocap.talk.1', 'mocap.talk.2']);
    if (cIdle) {
      mixer = new THREE.AnimationMixer(model); actions = {};
      [['idle', cIdle], ['walk', cWalk], ['jog', cJog], ['talk', cTalk]].forEach(function (pair) {
        if (pair[1]) { const a = mixer.clipAction(pair[1]); a.play(); a.setEffectiveWeight(pair[0] === 'idle' ? 1 : 0); actions[pair[0]] = a; }
      });
      mixer.update(0);
    }
    const tn = {}; morphs.forEach((m) => Object.keys(m.morphTargetDictionary).forEach((k) => { tn[k] = 1; }));
    A.info = { bones: order.length, missingBones: ['hips', 'spine', 'head', 'leftUpperArm', 'leftLowerArm', 'rightUpperArm', 'rightLowerArm', 'leftUpperLeg', 'leftLowerLeg', 'rightUpperLeg', 'rightLowerLeg'].filter((b) => !bones[b]), morphTargets: Object.keys(tn).length, visemes: VISEMES.filter((v) => tn['viseme_' + v]).length, clips: Object.keys(clips), mocap: !!mixer, extras: (gltf.asset && gltf.asset.extras) || null, placeholder: !src };
    A.ready = true; if (onReady) onReady(A);
  }
  const loader = new GLTFLoader();
  function fallback() { if (AVATAR_B64) loader.parse(b64buf(AVATAR_B64), '', setup, function (e) { console.error('[cinematic] avatar', e); }); }
  if (src && src.buffer) loader.parse(src.buffer, '', setup, fallback); else if (src && src.url) loader.load(src.url, setup, undefined, fallback); else fallback();

  function morph(name, v) { for (let i = 0; i < morphs.length; i++) { const k = morphs[i].morphTargetDictionary[name]; if (k != null) morphs[i].morphTargetInfluences[k] = v; } }
  const world = {};
  function aim(b, x, y, z) { // point the bone (towards its child) along a direction given in the avatar's own space
    const r = rest[b]; if (!r || !r.dir) return; v1.set(x, y, z).normalize(); qA.setFromUnitVectors(r.dir, v1); (world[b] = world[b] || new THREE.Quaternion()).copy(qA).multiply(r.world);
  }
  function turn(b, rx, ry, rz) { extra[b] = extra[b] || new THREE.Quaternion(); extra[b].setFromEuler(E.set(rx, ry, rz)); }
  A.speak = function (track, t) { // track: docs/avatar-contract.md; a track without visemes gets them from its text
    if (track && (!track.visemes || !track.visemes.length) && track.text) { const g = textVisemes(track.text); track = Object.assign({}, track, { visemes: g.visemes, duration: track.duration || g.duration, visemeSource: 'text' }); }
    A.track = track || null; A.trackT = t || 0; A.playing = !!track; A.vi = 0;
  };
  A.clock = function (t, playing) { A.trackT = t; A.playing = playing !== false; A.external = true; };
  A.stop = function () { A.track = null; A.playing = false; A.external = false; };
  A.update = function (dt, t, still) {
    if (!A.ready) return;
    // speech
    let cur = 'sil', talking = false;
    if (A.track && A.playing) {
      if (!A.external) A.trackT += dt; const vs = A.track.visemes, tt = A.trackT; let i = A.vi || 0; if (i >= vs.length || vs[i].t > tt) i = 0; while (i + 1 < vs.length && vs[i + 1].t <= tt) i++; A.vi = i;
      if (vs[i] && tt >= vs[i].t && tt < vs[i].t + (vs[i].d || 0.1)) cur = vs[i].v; talking = tt < (A.track.duration || 1e9);
      const cues = A.track.cues || []; let pt = 0; for (let c = 0; c < cues.length; c++) { const q = cues[c]; if (q.type === 'gesture' && q.name === 'point' && tt >= q.t && tt < q.t + 1.8) { pt = 1; const sd = q.target === 'left' ? 1 : q.target === 'right' ? -1 : 0; if (sd) A.pointDir.set(sd, 0.15, 0.35).normalize().applyQuaternion(A.root.quaternion); else if (A.slideDir) A.pointDir.copy(A.slideDir); } }
      A.cuePoint = pt;
      if (!A.external && tt > (A.track.duration || 0) + 0.3) A.stop();
    }
    VISEMES.forEach(function (v) { vis[v] = damp(vis[v] || 0, v === cur && v !== 'sil' ? 1 : 0, 26, dt); morph('viseme_' + v, vis[v]); });
    blinkT -= dt; const bl = blinkT < 0.12 ? Math.sin(Math.max(0, blinkT) / 0.12 * Math.PI) : 0; if (blinkT < 0) blinkT = 2.5 + Math.random() * 3; morph('eyeBlinkLeft', still ? 0 : bl); morph('eyeBlinkRight', still ? 0 : bl);
    A.talk = damp(A.talk, talking ? 1 : 0, 5, dt); if (!(A.track && A.playing)) A.cuePoint = 0; A.point = damp(A.point, Math.max(A.cuePoint || 0, A.manualPoint || 0), 6, dt);
    const w = A.walk, g = A.talk, p = A.point; phase += dt * (5.2 + A.speed * 0.25) * (w > 0.02 ? 1 : 0);
    v1.copy(A.look).applyQuaternion(qB.copy(A.root.quaternion).invert());
    const yaT = clamp(Math.atan2(v1.x, v1.z), -0.55, 0.55) * A.lookK, paT = clamp(-Math.atan2(v1.y, Math.hypot(v1.x, v1.z)), -0.25, 0.25) * A.lookK;
    lookY = still ? yaT : damp(lookY, yaT, 5, dt); lookP = still ? paT : damp(lookP, paT, 5, dt);
    if (mixer) {
      wWalk = still ? 0 : damp(wWalk, w, 8, dt); wTalk = still ? 0 : damp(wTalk, g * (1 - wWalk), 6, dt);
      // Native foot-locked speeds for the 1.872 m avatar scaled to 7.4 u (1 u = 0.2530 m):
      // mocap.walk = 2.006 m/s (7.93 u/s), mocap.jog = 3.661 m/s (14.47 u/s).
      const sp = A.speed || 7.93;
      if (actions.walk && actions.jog) {
        const jK = sp > 9.8 ? smooth((sp - 9.8) / 2.2) : 0;
        actions.walk.setEffectiveWeight(wWalk * (1 - jK));
        actions.walk.timeScale = jK > 0 ? 1.24 : clamp(sp / 7.93, 0.70, 1.25);
        actions.jog.setEffectiveWeight(wWalk * jK);
        actions.jog.timeScale = clamp(sp / 14.47, 0.68, 1.20);
      } else if (actions.walk) {
        actions.walk.setEffectiveWeight(wWalk);
        actions.walk.timeScale = clamp(sp / 7.93, 0.70, 1.45);
      }
      if (actions.talk) actions.talk.setEffectiveWeight(wTalk * 0.78);
      actions.idle.setEffectiveWeight(Math.max(0.05, 1 - wWalk - (actions.talk ? wTalk * 0.65 : 0)));
      mixer.update(still ? 0 : dt);
      if (bones.neck) bones.neck.quaternion.multiply(qA.setFromEuler(E.set(lookP * 0.35, lookY * 0.35, 0)));
      if (bones.head) bones.head.quaternion.multiply(qA.setFromEuler(E.set(lookP * 0.55, lookY * 0.55, 0)));
      return;
    }
    const s = Math.sin(phase), c = Math.cos(phase), br = still ? 0 : Math.sin(t * 1.5), sway = still ? 0 : Math.sin(t * 0.6);
    for (const k in world) delete world[k];
    turn('hips', 0, sway * 0.02 * (1 - w) + s * 0.08 * w, sway * 0.012 * (1 - w)); turn('spine', 0.02 + 0.05 * w, -s * 0.06 * w, 0); turn('chest', br * 0.012 - 0.02, -s * 0.07 * w, 0);
    // head looks towards a point (camera or station), within natural limits
    turn('neck', lookP * 0.4 + g * Math.sin(t * 2.3) * 0.03, lookY * 0.4, 0); turn('head', lookP * 0.6 + g * Math.sin(t * 3.1) * 0.04, lookY * 0.6, g * Math.sin(t * 1.7) * 0.03);
    // legs
    const la = 0.52 * s * w, ra = -la, kb = (x) => Math.max(0, x) * 0.95 * w;
    aim('leftUpperLeg', 0.02, -Math.cos(la), Math.sin(la)); aim('leftLowerLeg', 0.02, -Math.cos(la - kb(-c) - 0.06 * w), Math.sin(la - kb(-c) - 0.06 * w));
    aim('rightUpperLeg', -0.02, -Math.cos(ra), Math.sin(ra)); aim('rightLowerLeg', -0.02, -Math.cos(ra - kb(c) - 0.06 * w), Math.sin(ra - kb(c) - 0.06 * w));
    // arms: rest, walking swing, talking hands, pointing (right arm)
    const g1 = g * (1 - w) * (0.75 + 0.25 * Math.sin(t * 2.1)), g2 = g * (1 - w) * (0.7 + 0.3 * Math.sin(t * 1.6 + 1.3)), sw = 0.45 * s * w;
    aim('leftUpperArm', 0.2 + 0.1 * g1, -1, -sw * 0.9 + 0.04 + 0.3 * g1); aim('leftLowerArm', 0.12 - 0.3 * g1, -1 + 0.75 * g1, 0.2 + 0.25 * w - sw + 1.0 * g1);
    v2.copy(A.pointDir).applyQuaternion(qB);
    aim('rightUpperArm', lerp(-0.2 - 0.1 * g2, v2.x, p), lerp(-1, v2.y + 0.05, p), lerp(sw * 0.9 + 0.04 + 0.3 * g2, v2.z, p));
    aim('rightLowerArm', lerp(-0.12 + 0.3 * g2, v2.x, p), lerp(-1 + 0.75 * g2, v2.y, p), lerp(0.2 + 0.25 * w + sw + 1.0 * g2, v2.z, p));
    // resolve the hierarchy: aimed bones are absolute, the others follow their parent
    for (let i = 0; i < order.length; i++) {
      const b = order[i], r = rest[b], o = bones[b], pw = r.parent ? world[r.parent] : r.pworld;
      if (world[b] && r.dir) { o.quaternion.copy(qA.copy(pw).invert()).multiply(world[b]); }
      else { o.quaternion.copy(r.local); if (extra[b]) o.quaternion.multiply(extra[b]); (world[b] = world[b] || new THREE.Quaternion()).copy(pw).multiply(o.quaternion); }
    }
    if (bones.hips) bones.hips.position.y = rest.hips.pos.y - Math.abs(c) * 0.012 * w / Math.max(1e-3, bones.hips.parent.scale.y || 1);
  };
  A.dispose = function () { disposeTree(A.root); };
  return A;
}
