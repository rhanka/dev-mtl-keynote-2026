// "Mode cinématique": controller. One instance per page, created by loader.js on the first request.
const STR = {
  fr: { help: 'ZQSD / WASD se déplacer · glisser : orbite · molette : distance · F vol libre · T visite · H heure · Échap retour', tag: 'mode cinématique', synth: 'avatar de synthèse', fly: 'vol libre', tour: 'visite guidée', narration: 'suit le discours', lost: 'Mode cinématique interrompu (contexte graphique perdu).', slow: 'Mode cinématique indisponible sur cette machine (GPU insuffisant).', golden: 'heure dorée', blue: 'heure bleue', night: 'nuit' },
  en: { help: 'WASD move · drag: orbit · wheel: distance · F free flight · T tour · H time of day · Esc back', tag: 'cinematic mode', synth: 'synthetic avatar', fly: 'free flight', tour: 'guided tour', narration: 'follows the talk', lost: 'Cinematic mode interrupted (graphics context lost).', slow: 'Cinematic mode is not available on this machine (not enough GPU).', golden: 'golden hour', blue: 'blue hour', night: 'night' }
};
const CSS = `
.cine-root{position:fixed;inset:0;z-index:3;display:none;outline:none;overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:none;cursor:grab;font-family:${FONT}}
.cine-root.is-drag{cursor:grabbing}
.cine-root canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.cine-labels{position:absolute;inset:0;pointer-events:none}
.cine-label{position:absolute;left:0;top:0;white-space:nowrap;color:#fff;font-size:clamp(13px,1.25vw,24px);font-weight:560;letter-spacing:.04em;padding:.28em .7em .3em;background:rgba(8,10,22,.56);border-left:3px solid rgba(255,255,255,.85);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);text-shadow:0 1px 2px rgba(0,0,0,.5);will-change:transform,opacity}
.cine-label::after{content:"";position:absolute;left:50%;top:100%;width:1px;height:22px;background:linear-gradient(rgba(255,255,255,.8),rgba(255,255,255,0))}
.cine-label.is-zone{font-size:clamp(14px,1.45vw,28px);font-weight:640}
.cine-label.is-accent{border-left-color:#e87432;color:#ffd9c2}
.cine-label.is-num{font-size:clamp(11px,.95vw,18px);font-weight:700;padding:0;width:1.7em;height:1.7em;line-height:1.7em;text-align:center;border:1.5px solid #fff;border-radius:50%;background:rgba(8,10,22,.7)}
.cine-label.is-tag{font-size:clamp(10px,.8vw,15px);font-weight:600;letter-spacing:.1em;text-transform:uppercase;padding:.1em .4em;border-left:0;background:rgba(244,241,230,.82);color:#12142c;text-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none}
.cine-label.is-num::after,.cine-label.is-tag::after{display:none}
.cine-hud{position:absolute;left:1.2vw;bottom:1.1vw;color:rgba(255,255,255,.82);font-size:clamp(11px,.85vw,15px);letter-spacing:.06em;text-shadow:0 1px 3px rgba(0,0,0,.8);pointer-events:none;line-height:1.5}
body.pz-play .cine-hud{opacity:0}.cine-hud b{font-weight:600;text-transform:uppercase;letter-spacing:.16em;color:#fff}
.cine-hud .cine-help{opacity:0;transition:opacity .6s}.cine-hud.is-help .cine-help{opacity:.9}
.cine-stats{position:absolute;right:1vw;top:1vw;color:#fff;font:12px/1.4 ui-monospace,Menlo,monospace;background:rgba(0,0,0,.55);padding:6px 9px;white-space:pre;display:none;pointer-events:none}
.cine-toast{position:fixed;left:50%;bottom:8vh;transform:translateX(-50%);z-index:20;background:rgba(11,13,50,.94);color:#fff;font:15px/1.4 ${FONT};padding:10px 18px;border-radius:8px;box-shadow:0 4px 18px rgba(0,0,0,.3);pointer-events:none;opacity:0;transition:opacity .3s}
.cine-toast.is-on{opacity:1}
body.cine-on.pz-frame #pz-subs span{background:rgba(11,13,50,.88);padding:.18em .7em .24em;border-radius:.3em}
@media (prefers-reduced-motion:reduce){.cine-hud .cine-help,.cine-toast{transition:none}}`;
const PRESETS = {
  factory: { avatar: [27, 13], yaw: -0.25, heading: 140, pitch: 6, dist: 23, shoulder: 7.5, lift: 7, fov: 46, day: 'golden' },
  y27: { avatar: [6, 46], yaw: -2.4, heading: 128, pitch: 8, dist: 26, shoulder: 8, lift: 6.8, fov: 42, day: 'blue' },
  // the LED wall on the back wall of the hall: the camera faces it, the avatar stands at its left edge
  stage: { avatar: [-12.5, -17], yaw: 0.5, heading: 180, pitch: 0, dist: 19.6, shoulder: 13.5, lift: 9.7, fov: 50, day: 'blue' },
  // the other views of the factory slide, under the shed: where the avatar stands, the camera behind its shoulder
  small: { avatar: [8, 23], yaw: -2.9, heading: 192, pitch: 9, dist: 25, shoulder: 6.5, lift: 6.8, fov: 46, day: 'golden' },
  startup: { avatar: [14, 23], yaw: -2.9, heading: 188, pitch: 9, dist: 30, shoulder: 7, lift: 7, fov: 48, day: 'golden' },
  svc: { avatar: [33, 13], yaw: -2.5, heading: 215, pitch: 9, dist: 28, shoulder: 8, lift: 7.2, fov: 48, day: 'golden' },
  svc27: { avatar: [12, 36], yaw: 3.0, heading: 184, pitch: -13, dist: 30, shoulder: 9, lift: 9, fov: 52, day: 'blue' },
  mfg: { avatar: [18, 33], yaw: 3.0, heading: 192, pitch: 9, dist: 30, shoulder: 7.5, lift: 7.2, fov: 48, day: 'golden' },
  mfg27: { avatar: [20, 30], yaw: -2.5, heading: 216, pitch: -2, dist: 27, shoulder: 8, lift: 10, fov: 48, day: 'blue' },
  mfg27b: { avatar: [-2, 31], yaw: 3.1, heading: 180, pitch: 40, dist: 44, shoulder: 9, lift: 4, fov: 50, day: 'blue' },
  mfg27c: { avatar: [12, 9.5], yaw: -2.4, heading: 207, pitch: 11, dist: 17, shoulder: 8, lift: 6.6, fov: 44, day: 'blue' },
  brk: { avatar: [22, 39], yaw: 3.0, heading: 188, pitch: 11, dist: 32, shoulder: 8, lift: 7.5, fov: 50, day: 'blue' },
  seg: { avatar: [16, 31], yaw: 3.0, heading: 186, pitch: 11, dist: 30, shoulder: 8, lift: 7.5, fov: 50, day: 'blue' }
};
// the roofed volume of the shed (no rain inside): the usual one, the deeper 2027 lanes, and the continuous developer workshop (S:dev)
const SHELLS = {
  S: { b0: [-66.4, -2, -26.4], b1: [66.4, 47, 26.4], h0: [-66.4, -2, -26.4], h1: [66.4, 47, 26.4], saw: 0 },
  S2: { b0: [-66.4, -2, -44.6], b1: [66.4, 47, 44.6], h0: [-66.4, -2, -44.6], h1: [66.4, 47, 44.6], saw: 0 },
  Sdev: { b0: [-98, -2, -30], b1: [130, 47, 30], h0: [-98, -2, -30], h1: [130, 47, 30], saw: 0 }
};
const STAGE_DAY = { bio: 'golden', connaissance: 'blue', decision: 'night', delegation: 'blue', journee: 'golden' };

function createCinematic(opts) {
  opts = opts || {};
  const reduced = opts.reduced != null ? opts.reduced : (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const C = { active: false, tx: 0, dir: 0, mode: null, slide: null, view: null, lang: opts.lang || 'fr', quality: null, lost: false, dead: false };
  // ---------- DOM ----------
  if (!document.getElementById('cine-style')) { const st = document.createElement('style'); st.id = 'cine-style'; st.textContent = CSS; document.head.appendChild(st); }
  const root = document.createElement('div'); root.className = 'cine-root'; root.tabIndex = -1; root.setAttribute('role', 'application'); root.setAttribute('aria-label', 'Mode cinématique');
  const canvas = document.createElement('canvas'); root.appendChild(canvas);
  const hud = document.createElement('div'); hud.className = 'cine-hud'; const stats = document.createElement('div'); stats.className = 'cine-stats';
  (opts.host || document.body).appendChild(root);
  // ---------- renderer ----------
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !opts.force }); }
  catch (e) { root.remove(); const er = new Error('no WebGL2 context'); er.unavailable = true; throw er; }
  const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info'), gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'unknown';
  const soft = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu), hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  if ((soft && !opts.force) || !hdr) { renderer.dispose(); root.remove(); const er = new Error(soft ? 'software renderer: ' + gpu : 'no float render target'); er.unavailable = true; throw er; }
  renderer.setPixelRatio(1); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false;
  const post = makePost(renderer), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.6, 6000);
  C.quality = opts.quality && QUALITY[opts.quality] ? opts.quality : (soft ? 'low' : 'high');
  // ---------- world ----------
  const sky = makeSky(); scene.add(sky); const envScene = new THREE.Scene(), sky2 = makeSky(); envScene.add(sky2);
  const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null;
  const env = makeEnv(post, C.quality); scene.add(env.group);
  const stage = makeStage(); scene.add(stage.group); stage.attach(opts.stageEl || null);
  const kit = makeFactoryKit(post, C.quality), factory = new THREE.Group(); scene.add(factory);
  const key = new THREE.DirectionalLight(0xffffff, 1); key.castShadow = true; key.shadow.bias = -0.0005; key.shadow.normalBias = 0.35; key.shadow.radius = 2.5;
  const sc = key.shadow.camera; sc.left = -120; sc.right = 130; sc.top = 100; sc.bottom = -80; sc.near = 20; sc.far = 800; scene.add(key, key.target);
  const hallLights = [[-4, 21, 6], [28, 21, 0], [52, 21, 6]].map((p) => { const l = new THREE.PointLight(0xffd6a6, 0, 110, 1.7); l.position.set(p[0], p[1], p[2]); scene.add(l); return l; });
  const hemi = new THREE.HemisphereLight(0xffffff, 0x555555, 0.0); scene.add(hemi);
  const avatar = makeAvatar(function () { dirty = true; }, opts.avatar || null); scene.add(avatar.root);
  const labels = makeLabels(root), focus = makeFocus(root, reduced); root.appendChild(hud); root.appendChild(stats);

  // ---------- factory parts driven by the slide's own layout ----------
  const parts = {}; let viewParts = null, signText = '';
  // The parts of a view as the scene builds them. A view without the building stands on a slab under the shed.
  // staged: the LED wall is on (another chapter of the deck): whatever stands between the wall and its audience steps aside.
  const FIXED = /^(floor|walls|block|pipe|gallery|ramp|dock|gateway|kgraph|conveyor|evalst|harness|table|manM|rack)$/;   // not the link of the mirror (glink, gring): it sweeps from station to station and would cross the picture in front of the wall
  function partsOf(id, staged) {
    const v = LAYOUT.views[id], out = {};
    if (v.parts.block) { for (const k in v.parts) { const st = v.parts[k]; if (staged && !FIXED.test(k) && !st.loop && st.p[0] > -17 && st.p[0] < 21 && st.p[2] < 8) continue; out[k] = st; } return out; }
    for (const k in v.parts) out[k === 'floor' ? 'slab' : k] = v.parts[k];
    if (v.shell === 'S:dev') {
      if (out.slab) out.slab = Object.assign({}, out.slab, { p: [16, 0, 0], s: [1.78, 1, 1.2] });
      out.shed = { p: [16, 0, 0], r: 0, s: [1.78, 1, 1.2], a: 0 };
    } else {
      out.shed = { p: [0, 0, 0], r: 0, s: id === 'brk' || id === 'seg' ? [1, 1, 1.7] : 1, a: 0 };
    }
    return out;
  }
  function setFactoryView(id, instant, staged) {
    const v = LAYOUT.views[id], vp = partsOf(id, staged), persist = !staged && !!v.persist; viewParts = vp;
    Object.keys(vp).forEach(function (pid) {
      const st = vp[pid]; let p = parts[pid];
      if (!p) { const b = kit.build(pid); if (!b) return; const obj = b.make(st.a > 0.5); obj.visible = false; factory.add(obj); p = parts[pid] = { obj: obj, o: 0, to: null, loopT: Math.random() * 100, s: [1, 1, 1], acc: st.a > 0.5, persistShell: persist ? v.shell : null }; obj.position.fromArray(st.p); obj.rotation.y = st.r; }
      if (persist) p.persistShell = v.shell;
      const s = typeof st.s === 'number' ? [st.s, st.s, st.s] : st.s;
      p.to = { p: st.p, r: st.r, s: s, loop: st.loop || null, path: st.path || null, exitTo: st.exitTo || null, o: 1, persist: persist };
      if (p.o < 0.01 && !instant && st.from) { p.obj.position.fromArray(st.from); p.obj.rotation.y = st.r; p.s = s.slice(); p.o = 0.6; }   // a part that comes in from somewhere (a row rolling in), not on the spot
      else if (p.o < 0.01 || instant) { p.obj.position.fromArray(st.p); p.obj.rotation.y = st.r; p.s = s.slice(); }
      if (instant || persist) { p.o = 1; p.obj.visible = true; }
      if (p.obj.userData.setState) p.obj.userData.setState(st, instant);
    });
    // an agent placed around a conveyor (the slide puts it on the ellipse 26 x 13.8 of the loop) is told how far the belt is: a humanoid steps up to it (-1: mounted above the floor, behind a counter)
    const cv = vp.conveyor; Object.keys(vp).forEach(function (pid) { if (!/^r\d+$/.test(pid) || !parts[pid]) return; const st = vp[pid], cs = cv ? (typeof cv.s === 'number' ? cv.s : cv.s[0]) : 0, e = cv ? Math.hypot((st.p[0] - cv.p[0]) / (26 * cs), (st.p[2] - cv.p[2]) / (13.8 * cs)) : 0; parts[pid].obj.userData.gap = e > 0.85 && e < 1.2 ? 4 * cs : st.p[1] > 0.5 ? -1 : 0; });
    Object.keys(parts).forEach(function (pid) {
      if (vp[pid] || !parts[pid].to) return;
      const p = parts[pid];
      // Persistent object belonging to the active shell: keep visible at full scale in parked state rather than shrinking to 35%
      if (persist && p.persistShell === v.shell) {
        p.to = Object.assign({}, p.to, { o: 1, persist: true });
        p.o = 1; p.obj.visible = true;
        if (p.obj.userData.setState) p.obj.userData.setState({ parked: true }, instant);
        return;
      }
      p.to = Object.assign({}, p.to, { o: 0, persist: false, p: p.to.exitTo || p.to.p });
      if (p.obj.userData.setState) p.obj.userData.setState({ inactive: true }, instant);
      if (instant) { p.o = 0; p.obj.visible = false; }
    });
    const sign = v.labels.filter((l) => l.cls === 'sign')[0] || { text: LAYOUT.views.y26.labels[0].text }; C.signLabel = sign.text; drawSign();
    labels.small = /^mfg27/.test(id); labels.set(staged ? [] : v.labels, function (pid) { return parts[pid] ? parts[pid].obj.userData.anchor || parts[pid].obj : null; }); focus.setView(staged ? null : id);
  }
  function drawSign() { const t = C.signLabel ? (C.signLabel[C.lang] || C.signLabel.fr) : ''; if (t !== signText && kit.texts.sign) { signText = t; kit.texts.sign.set(t); } }
  function stepParts(dt, t) {
    for (const pid in parts) {
      const p = parts[pid], to = p.to; if (!to) continue;
      if (to.persist) { p.o = 1; } else { p.o = damp(p.o, to.o, 5, dt); if (Math.abs(p.o - to.o) < 0.004) p.o = to.o; }
      const vis = p.o > 0.02; if (p.obj.visible !== vis) p.obj.visible = vis; if (!vis) continue;
      const k = 1 - Math.exp(-4.5 * dt), o = p.obj;
      if (to.loop) { const L = to.loop, a = (L[3] + t * L[4]) * TAU, lx = Math.cos(a) * 19.2 * L[2], lz = Math.sin(a) * 7.2 * L[2], yw = L[5] || 0, cy = Math.cos(yw), sy = Math.sin(yw); o.position.set(L[0] + lx * cy + lz * sy, 4.05 * L[2], L[1] - lx * sy + lz * cy); o.rotation.y = yw - a; }
      else if (to.path && p.o > 0.9) { const P = to.path, u = P.saw ? (P.u0 + t * P.f) % 1 : 0.5 + 0.5 * Math.cos(TAU * t / P.per + P.ph); o.position.set(lerp(P.a[0], P.b[0], u), lerp(P.a[1], P.b[1], u), lerp(P.a[2], P.b[2], u)); }   // a pulse along a link, a part held over its place
      else { o.position.x += (to.p[0] - o.position.x) * k; o.position.y += (to.p[1] - o.position.y) * k; o.position.z += (to.p[2] - o.position.z) * k; let dr = to.r - o.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); o.rotation.y += dr * k; }
      for (let i = 0; i < 3; i++) p.s[i] += (to.s[i] - p.s[i]) * k;
      const e = (to.persist || o.userData.noScale) ? 1 : 0.35 + 0.65 * smooth(p.o); o.scale.set(p.s[0] * e, p.s[1] * e, p.s[2] * e); o.userData.ps = p.s[0];
    }
  }

  // ---------- day parts ----------
  let day = dayMix(DAYPARTS.golden, DAYPARTS.golden, 0), dayFrom = day, dayTo = DAYPARTS.golden, dayK = 1, dayName = 'golden', envAge = 99, dayOverride = null;
  const sunDir = V3(1, 0, 0), keyDir = V3(0, 1, 0), moonDir = V3(-0.42, 0.78, 0.46).normalize();
  function setDay(name, instant) { if (name === dayName && !instant) return; dayName = name; dayFrom = day; dayTo = DAYPARTS[name]; dayK = instant || reduced ? 1 : 0; envAge = 99; hudText(); if (dayK === 1) { day = dayMix(dayTo, dayTo, 0); } }
  function applyDay(dt) {
    if (dayK < 1) { dayK = Math.min(1, dayK + dt / 4.5); day = dayMix(dayFrom, dayTo, smooth(dayK)); envAge += dt; } else if (envAge < 90) envAge = 98; // one last refresh below
    const el = day.sunEl * DEG, az = day.sunAz * DEG; sunDir.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
    const up = smooth((day.sunEl + 5) / 7); ATM.uSunDir.value.copy(sunDir); ATM.uSunCol.value.setRGB(1.0, 0.56, 0.26).multiplyScalar(3.2 * up);
    ATM.uZen.value.fromArray(day.zen); ATM.uHor.value.fromArray(day.hor); ATM.uGlow.value.fromArray(day.glow); ATM.uCloud.value.fromArray(day.cloud); ATM.uStars.value = day.stars; ATM.uFogCol.value.fromArray(day.fog); ATM.uFogD.value = day.fogD; ATM.uCity.value = day.city; ATM.uLamps.value = day.lamps;
    keyDir.copy(day.sunEl > 1 ? sunDir : moonDir); key.color.fromArray(day.sun); key.intensity = day.sunK * smooth(Math.abs(day.sunEl - 1) / 2.5);
    key.target.position.set(20, 0, 0); key.position.copy(keyDir).multiplyScalar(380).add(key.target.position);
    scene.environmentIntensity = day.amb; hallLights.forEach((l) => { l.intensity = 360 * Math.max(0.12, day.lamps); });
    kit.lampMats.forEach((m) => { m[0].emissiveIntensity = m[1] * (0.35 + day.lamps); });
    post.wet.value = 0.9;
    if (envAge > 0.6 && !C.lost) { envAge = dayK < 1 ? 0 : -1e9; const old = envRT; ATM.uDisc.value = 0; envRT = pmrem.fromScene(envScene, 0, 1, 50); ATM.uDisc.value = 1; scene.environment = envRT.texture; if (old) old.dispose(); }
  }

  // ---------- camera ----------
  const U = { pos: V3(0, 10, 40), target: V3(0, 6, 0), fov: 40 }, S0 = { pos: V3(0, 200, 400), target: V3(0, 0, 0), fov: 14 };
  const cam = { heading: 115 * DEG, pitch: 7 * DEG, dist: 24, shoulder: 7, lift: 6.6, fov: 40, mode: 'follow', flyPos: V3(0, 10, 40), idle: 0, back: 0 };
  const av = { x: 38, z: 17, yaw: -0.55, yawTo: -0.55, moving: 0 };
  let avWalk = null, camGoal = null; // floor locomotion and smooth camera glide between chapter marks in the same shell
  const keys = {}, tA = V3(0, 0, 0), tB = V3(0, 0, 0), tC = V3(0, 0, 0), tP = V3(0, 0, 0), L = V3(0, 0, 0), Rt = V3(0, 0, 0);
  function presetKey(mode, view) { if (mode === 'stage') { const k = 'stage:' + C.slide + '/' + view; return PRESETS[k] ? k : 'stage'; }   // a chapter on the wall may have its own mark and camera (src/46-delegation.js)
    const v = LAYOUT.views[view], fam = String(view).replace(/\d+[bc]?$/, ''); if (v.preset && PRESETS[v.preset]) return v.preset; if (v.parts.block) return view === 'y27' ? 'y27' : 'factory'; return PRESETS[view] ? view : PRESETS[fam] ? fam : 'small'; }
  function shellKey(mode, view) { const k = presetKey(mode, view), v = mode === 'stage' ? null : LAYOUT.views[view]; if (v && v.shell) return v.shell; return mode === 'stage' || k === 'factory' ? 'B' : k === 'y27' ? 'B27' : 'S:' + k; }   // what stands around: the factory, the factory of 2027, the shed of a view
  function preset() { return PRESETS[C.pkey] || PRESETS.factory; }
  function narrowK() { return clamp((16 / 9) / (W / H), 1, 1.5); }   // a window narrower than 16:9 (a tablet): a wide scene is looked at from further away, to keep its width in the picture
  function presetCam(p, outPos, outTarget) {
    const hd = p.heading * DEG, pt = p.pitch * DEG;
    const lx = Math.sin(hd) * Math.cos(pt), ly = -Math.sin(pt), lz = Math.cos(hd) * Math.cos(pt);
    const rx = -Math.cos(hd), rz = Math.sin(hd);
    outTarget.set(p.avatar[0] + rx * p.shoulder, p.lift, p.avatar[1] + rz * p.shoulder);
    const d = p.dist * (p.wide ? narrowK() : 1);
    outPos.set(outTarget.x - lx * d, Math.max(1.4, outTarget.y - ly * d), outTarget.z - lz * d);
  }
  function offScreen(x, z, m) {
    tP.set(x, 3.7, z).applyMatrix4(camera.matrixWorldInverse);
    if (tP.z > -0.5) return true;
    tP.set(x, 3.7, z).project(camera);
    return Math.abs(tP.x) > m || Math.abs(tP.y) > m + 0.12;
  }
  function applyPreset() { const p = preset(); avWalk = null; camGoal = null; av.x = p.avatar[0]; av.z = p.avatar[1]; av.yaw = av.yawTo = p.yaw; av.moving = 0; cam.heading = p.heading * DEG; cam.pitch = p.pitch * DEG; cam.dist = p.dist; cam.shoulder = p.shoulder; cam.lift = p.lift; cam.fov = p.fov; cam.mode = 'follow'; cam.idle = 0; avatar.root.position.set(av.x, 0, av.z); avatar.root.rotation.y = av.yaw; hudText(); }
  function pathClear(x0, z0, x1, z1) {
    const n = Math.max(8, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.5));
    for (let i = 1; i < n; i++) { const u = i / n; if (blocked(lerp(x0, x1, u), lerp(z0, z1, u))) return false; }
    return true;
  }
  function routeWalk(x0, z0, tx, tz) {
    let pts = [[tx, tz]];
    if (!pathClear(x0, z0, tx, tz)) {
      const zAisle = Math.max(z0, tz, 6);
      if (pathClear(x0, z0, x0, zAisle) && pathClear(x0, zAisle, tx, zAisle) && pathClear(tx, zAisle, tx, tz)) pts = [[x0, zAisle], [tx, zAisle], [tx, tz]];
      else { const zAlt = zAisle + 8; if (pathClear(x0, z0, x0, zAlt) && pathClear(x0, zAlt, tx, zAlt) && pathClear(tx, zAlt, tx, tz)) pts = [[x0, zAlt], [tx, zAlt], [tx, tz]]; }
    }
    let len = 0, px = x0, pz = z0; pts.forEach((q) => { len += Math.hypot(q[0] - px, q[1] - pz); px = q[0]; pz = q[1]; });
    return { pts: pts, len: len };
  }
  function walkSpeed(len) {
    // 1.872 m avatar = 7.4 u (1 u = 0.2530 m): calm walk <= 5 u (6.0 u/s), brisk walk <= 16 u (7.2-8.8 u/s), trot > 16 u (10.5-14.5 u/s, mocap.jog)
    if (len <= 5) return 6.0;
    if (len <= 16) return clamp(len / 1.8, 7.2, 8.8);
    return clamp(len / 2.2, 10.5, 14.5);
  }
  function walkRem() {
    if (!avWalk) return 0;
    if (avWalk.cut) return 99;
    let d = 0, px = av.x, pz = av.z;
    for (let i = avWalk.i; i < avWalk.pts.length; i++) { const q = avWalk.pts[i]; d += Math.hypot(q[0] - px, q[1] - pz); px = q[0]; pz = q[1]; }
    return d;
  }
  function startWalkTo(tx, tz, yawEnd, entry) {
    const d = Math.hypot(tx - av.x, tz - av.z);
    if (d <= 0.6) { avWalk = null; av.yawTo = yawEnd; return; }   // turn in place: never scale, never teleport
    if (entry && d > 25) {
      avWalk = { cut: true, entry: [entry[0], entry[1]], dest: [tx, tz], yawEnd: yawEnd, waitT: 0, pts: [[tx, tz]], i: 0, speed: 7.93 };
      return;
    }
    const r = routeWalk(av.x, av.z, tx, tz);
    avWalk = { pts: r.pts, i: 0, yawEnd: yawEnd, speed: walkSpeed(r.len) };
  }
  function glidePreset() {
    const p = preset(), gp = V3(0, 0, 0), gt = V3(0, 0, 0);
    presetCam(p, gp, gt);
    camGoal = { pos: gp, target: gt, heading: p.heading * DEG, pitch: p.pitch * DEG, dist: p.dist, shoulder: p.shoulder, lift: p.lift, fov: p.fov };
    cam.mode = 'follow'; cam.idle = 0; cam.back = 0;
    startWalkTo(p.avatar[0], p.avatar[1], p.yaw, p.entry || null);
    hudText();
  }
  function slideCam(out, W, H) {
    const k = Math.max(1, (16 / 9) / (W / H)); // the slide letterboxes a 16:9 stage: same framing when the window is taller
    if (C.mode === 'stage') { const f = stage.fillCam(40); out.pos.copy(f.pos); out.target.copy(f.target); out.fov = f.fov; }
    else { const vId = C.lastView || C.view, v = LAYOUT.views[vId] || LAYOUT.views.y26,
      ov = !(dive && dive.ph === 0) && kit.slideCamFor ? kit.slideCamFor(vId) : null,
      c = (dive && dive.ph === 0 && v.diveCam && v.diveCam[C.view]) || ov || v.cam,   // diveCam: on the way to that chapter of the wall, the scene is laid on that chapter's drawing
      dist = (c.span / 2) / Math.tan(c.fov * DEG / 2), az = c.az * DEG, el = c.el * DEG; out.target.fromArray(c.t); out.pos.set(c.t[0] + Math.sin(az) * Math.cos(el) * dist, c.t[1] + Math.sin(el) * dist, c.t[2] + Math.cos(az) * Math.cos(el) * dist); out.fov = c.fov; }
    out.fov = 2 * Math.atan(Math.tan(out.fov * DEG / 2) * k) / DEG;
  }
  const RECTS = [[-66, -21, -26, 25.5], [-66, 66, -27, -22.5], [63, 66, -25, -10], [-18.5, -11.5, 11, 19], [-1.5, 17.5, 25, 35]];
  const HALF = { monolith: [9, 5.5], platform: [15, 8], hub: [5, 5], ledger: [3.5, 2.2], catalog: [4.5, 1.3], offer: [3.4, 2], mic: [2, 2], bench: [15, 6], specdoc: [4.6, 0.6], printer: [6, 6], catalog3d: [9.5, 1.5], semgraph: [33, 3], d: [3.1, 1.6] };   // half sizes of the stations of the other views, in their own space
  const FOOT = { table: [-7, 7, -9, 5.5], rack: [-3.2, 3.2, -2.7, 2.7], meter: [-1.6, 1.6, -1.6, 1.6], nhi: [-5.6, 5.6, -1.3, 1.3] };   // furniture the slide moves from one view (or variant) to the next: around where it stands now
  function blocked(x, z) {
    if (x < -240 || x > 134 || z < -300 || z > 300) return true;
    if (kit.blocked && kit.blocked(parts, x, z)) return true;   // a scene of another slide (src/46-delegation.js)
    const building = C.shell === 'B' || C.shell === 'B27';
    if (building) for (let i = 0; i < RECTS.length; i++) { const r = RECTS[i]; if (x > r[0] - 1 && x < r[1] + 1 && z > r[2] - 1 && z < r[3] + 1) return true; }
    if (!building) for (const k in parts) { const h = HALF[k] || HALF[k.replace(/\d+$/, '')], p = parts[k]; if (!h || p.o < 0.5) continue; const o = p.obj, dx = x - o.position.x, dz = z - o.position.z, c = Math.cos(o.rotation.y), s = Math.sin(o.rotation.y), lx = (dx * c - dz * s) / p.s[0], lz = (dx * s + dz * c) / p.s[2]; if (Math.abs(lx) < h[0] + 1 / p.s[0] && Math.abs(lz) < h[1] + 1 / p.s[2]) return true; }
    for (const k in FOOT) { const p = parts[k]; if (!p || p.o < 0.5) continue; const f = FOOT[k], c = p.obj.position, s = p.s[0]; if (x > c.x + f[0] * s - 1 && x < c.x + f[1] * s + 1 && z > c.z + f[2] * s - 1 && z < c.z + f[3] * s + 1) return true; }
    if (parts.conveyor && parts.conveyor.o > 0.5) { const c = parts.conveyor.obj.position, s = parts.conveyor.s[0], dx = (x - c.x) / (23.6 * s), dz = (z - c.z) / (11.6 * s); if (dx * dx + dz * dz < 1) return true; }
    return false;
  }
  function userCam(dt, t) {
    const fx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), fz = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), run = keys.ShiftLeft || keys.ShiftRight;
    L.set(Math.sin(cam.heading) * Math.cos(cam.pitch), -Math.sin(cam.pitch), Math.cos(cam.heading) * Math.cos(cam.pitch)); Rt.set(-Math.cos(cam.heading), 0, Math.sin(cam.heading));
    if (cam.mode === 'fly') {
      const sp = (run ? 90 : 34) * dt, uy = (keys.KeyE ? 1 : 0) - (keys.KeyC ? 1 : 0); cam.flyPos.addScaledVector(L, fz * sp).addScaledVector(Rt, fx * sp); cam.flyPos.y = clamp(cam.flyPos.y + uy * sp, 1.2, 400);
      U.pos.copy(cam.flyPos); U.target.copy(cam.flyPos).addScaledVector(L, 40); U.fov = cam.fov; av.moving = 0; return;
    }
    // third person: the avatar moves relative to where the camera looks, or walks smoothly to its chapter mark
    const mv = Math.hypot(fx, fz);
    if (mv > 0) {
      avWalk = null; camGoal = null;
      const sp = (run ? 30 : 14) * dt / mv, dx = (Math.sin(cam.heading) * fz + Rt.x * fx) * sp, dz = (Math.cos(cam.heading) * fz + Rt.z * fx) * sp;
      if (!blocked(av.x + dx, av.z + dz)) { av.x += dx; av.z += dz; } else if (!blocked(av.x + dx, av.z)) av.x += dx; else if (!blocked(av.x, av.z + dz)) av.z += dz;
      av.yawTo = Math.atan2(dx, dz); cam.idle = 0; avatar.speed = run ? 30 : 14;
      cam.shoulder = damp(cam.shoulder, C.mode === 'stage' ? 5 : cam.shoulder, 1.5, dt); if (C.mode === 'stage') { cam.dist = damp(cam.dist, 22, 1.2, dt); cam.lift = damp(cam.lift, 8, 1.2, dt); cam.pitch = damp(cam.pitch, 4 * DEG, 1.2, dt); }
      av.moving = damp(av.moving, 1, 9, dt);
    } else if (avWalk) {
      if (avWalk.cut) {
        avWalk.waitT += dt;
        const oldOut = offScreen(av.x, av.z, 1.12), entOut = offScreen(avWalk.entry[0], avWalk.entry[1], 1.08);
        if ((oldOut && entOut) || avWalk.waitT > 1.8) {
          let ex = avWalk.entry[0], ez = avWalk.entry[1];
          if (!entOut) {
            const dx0 = ex - avWalk.dest[0], dz0 = ez - avWalk.dest[1], l0 = Math.hypot(dx0, dz0) || 1;
            for (let k = 1; k <= 4 && !offScreen(ex, ez, 1.06); k++) { ex += dx0 / l0 * 4; ez += dz0 / l0 * 4; }
          }
          av.x = ex; av.z = ez;
          av.yaw = av.yawTo = Math.atan2(avWalk.dest[0] - ex, avWalk.dest[1] - ez);
          const r = routeWalk(ex, ez, avWalk.dest[0], avWalk.dest[1]);
          avWalk = { pts: r.pts, i: 0, yawEnd: avWalk.yawEnd, speed: r.len <= 5 ? 6.0 : 7.93 };
          av.moving = 1; avatar.speed = avWalk.speed;
        } else {
          cam.idle = 0;
          av.moving = damp(av.moving, 0, 9, dt);
        }
      } else {
        const wp = avWalk.pts[avWalk.i], dx = wp[0] - av.x, dz = wp[1] - av.z, d = Math.hypot(dx, dz), step = avWalk.speed * dt;
        cam.idle = 0; avatar.speed = avWalk.speed;
        if (d <= step + 0.08) {
          av.x = wp[0]; av.z = wp[1]; avWalk.i++;
          if (avWalk.i >= avWalk.pts.length) { av.yawTo = avWalk.yawEnd; avWalk = null; }
        } else {
          av.x += dx / d * step; av.z += dz / d * step;
          if (d > 0.25) av.yawTo = Math.atan2(dx, dz);
        }
        av.moving = damp(av.moving, avWalk ? 1 : 0, 10, dt);
      }
    } else {
      cam.idle += dt;
      av.moving = damp(av.moving, 0, 9, dt);
    }
    if (camGoal && dt > 0) {
      let dh = camGoal.heading - cam.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const ck = reduced ? 1 : 1 - Math.exp(-3.4 * dt);
      cam.heading += dh * ck; cam.pitch = lerp(cam.pitch, camGoal.pitch, ck); cam.dist = lerp(cam.dist, camGoal.dist, ck);
      cam.shoulder = lerp(cam.shoulder, camGoal.shoulder, ck); cam.lift = lerp(cam.lift, camGoal.lift, ck); cam.fov = lerp(cam.fov, camGoal.fov, ck);
    }
    let dy = av.yawTo - av.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); av.yaw += dy * (1 - Math.exp(-8 * dt));
    const drift = reduced || cam.idle < 4 ? 0 : Math.sin((cam.idle - 4) * 0.11) * 0.05 * smooth((cam.idle - 4) / 5);
    const hd = cam.heading + drift; L.set(Math.sin(hd) * Math.cos(cam.pitch), -Math.sin(cam.pitch), Math.cos(hd) * Math.cos(cam.pitch)); Rt.set(-Math.cos(hd), 0, Math.sin(hd));
    tA.set(av.x, cam.lift, av.z).addScaledVector(Rt, cam.shoulder); tB.copy(tA).addScaledVector(L, -cam.dist * (preset().wide ? narrowK() : 1)); if (tB.y < 1.4) tB.y = 1.4;
    if (stopI >= 0 && focusPose(stopI)) { // guided: ease to the stop (a cut under reduced motion), the avatar looks at it
      camGoal = null;
      const k = reduced ? 1 : 1 - Math.exp(-3.3 * dt); U.pos.lerp(FP.pos, k); U.target.lerp(FP.target, k); U.fov = lerp(U.fov, FP.fov, k); cam.back = 1.4;
      FP.arrived = U.pos.distanceTo(FP.pos) < 0.05 * FP.dist + 0.4; avatar.look.copy(FP.target).sub(avatar.root.position); return;
    }
    FP.ok = false; if (cam.back > 0) cam.back -= dt;
    if (camGoal) {
      // Frame the destination scene directly instead of chasing the walking avatar
      const ck = reduced ? 1 : 1 - Math.exp(-3.4 * dt);
      U.pos.lerp(camGoal.pos, ck); U.target.lerp(camGoal.target, ck); U.fov = lerp(U.fov, camGoal.fov, ck);
      if (!avWalk && U.pos.distanceTo(camGoal.pos) < 0.08 && U.target.distanceTo(camGoal.target) < 0.08 && Math.abs(U.fov - camGoal.fov) < 0.05) {
        cam.heading = camGoal.heading; cam.pitch = camGoal.pitch; cam.dist = camGoal.dist; cam.shoulder = camGoal.shoulder; cam.lift = camGoal.lift; cam.fov = camGoal.fov;
        camGoal = null;
      }
      avatar.look.copy(U.pos).sub(avatar.root.position).setY(U.pos.y - 6.8); return;
    }
    const k = reduced ? 1 : 1 - Math.exp(-(cam.back > 0 ? 2.8 : 7) * dt); U.pos.lerp(tB, k); U.target.lerp(tA, k); U.fov = lerp(U.fov, cam.fov, k);
    avatar.look.copy(U.pos).sub(avatar.root.position).setY(U.pos.y - 6.8);
  }
  // ---------- guided camera: where to stand to look at a stop of the view (src/70-focus.js decides which stop) ----------
  const WIDE = /^(semgraph|mpage|links|slab)$/;
  let stopI = -1; const FP = { pos: V3(0, 0, 0), target: V3(0, 0, 0), anchor: V3(0, 0, 0), cw: V3(0, 0, 0), c: V3(0, 0, 0), r: 8, fov: 36, dist: 30, thin: 0, ok: false, arrived: false, obj: null, at: null }, fbox = new THREE.Box3(), fsz = V3(0, 0, 0);
  function focusPose(i) {
    const st = focus.stops[i], p = st && parts[st.part]; FP.ok = false; if (!p || !p.to || p.to.o < 0.5 || p.o < 0.97) return false; const o = p.obj, ao = o.userData.anchor || o, wide = WIDE.test(st.part); FP.fov = 36;
    if (st.cam) { // a stop that carries its own camera (world points: the scenes of other slides, src/46-delegation.js)
      o.updateMatrixWorld(true); FP.anchor.fromArray(st.at); ao.localToWorld(FP.anchor); FP.pos.fromArray(st.cam.p); FP.target.fromArray(st.cam.t); const nk = narrowK(); if (nk > 1) FP.pos.sub(FP.target).multiplyScalar(nk).add(FP.target);
      if (FP.at !== st) { FP.at = st; FP.obj = o; FP.arrived = false; } FP.cw.copy(FP.anchor); FP.dist = FP.pos.distanceTo(FP.target); FP.fov = st.cam.fov || 36; FP.ok = true; return true;
    }
    if (st.part === 'kgraph' && kit.mirror) { // the mirror on the roof: from above the forecourt, as the drawing shows it, so that the stations and their nodes are in one picture
      o.updateMatrixWorld(true); FP.anchor.fromArray(st.at); ao.localToWorld(FP.anchor); FP.pos.set(50, 62, 96); o.localToWorld(FP.pos); FP.target.set(30, 14, 0); o.localToWorld(FP.target);
      if (FP.at !== st) { FP.at = st; FP.obj = o; FP.arrived = false; } FP.cw.copy(FP.anchor); FP.dist = FP.pos.distanceTo(FP.target); FP.fov = 44; FP.ok = true; return true;
    }
    if (FP.obj !== o || FP.at !== st) { // the part's own size and centre, kept in its own space: it may ride the belt
      o.updateMatrixWorld(true); fbox.setFromObject(o); if (fbox.isEmpty()) return false; fbox.getCenter(FP.c); fbox.getSize(fsz); FP.r = clamp(fsz.length() / 2, 4.5, 30); FP.thin = fsz.x * 2.2 < fsz.z ? 1 : fsz.z * 2.2 < fsz.x ? 2 : 0; o.worldToLocal(FP.c); FP.obj = o; FP.at = st; FP.arrived = false;
    }
    o.updateMatrixWorld(true); FP.anchor.fromArray(st.at); ao.localToWorld(FP.anchor); tC.copy(FP.c); o.localToWorld(tC);
    const R = wide ? 13 : FP.r, thin = wide ? 0 : FP.thin, pr = preset(); if (wide) tC.copy(FP.anchor);
    if (/^lane/.test(st.part)) FP.anchor.lerp(tC, 0.85).setY(0.5);   // a lane is seen whole: its label points at the lane, not at its far end   // a stop on a large thing (the services graph, the sheet, the bridges): around the label's own point
    // from the open front of the hall, a little towards its middle; a flat thing (a board, a gantry) is looked at face on,
    // from the side nearer to that front; higher for large things, and from above for what floats over the roof
    const px = C.pkey === 'y27' ? 6 : C.pkey === 'factory' ? 26 : pr.avatar[0], pz = C.pkey === 'y27' ? 64 : C.pkey === 'factory' ? 46 : pr.avatar[1] + 14; let dx = px - tC.x, dz = pz - tC.z; const l = Math.hypot(dx, dz); if (l < 10) { dx = 0; dz = 1; } else { dx = dx / l * 0.6; dz = dz / l * 0.6 + 0.4; }
    if (thin === 1) { dx = dx * 0.25 + (px - tC.x < -6 ? -1 : 1); dz *= 0.25; } else if (thin === 2) { dz = dz * 0.25 + (pz - tC.z < -6 ? -1 : 1); dx *= 0.25; }
    const flatSheet = st.part === 'mpage' && p.s[0] > 0.5, n = Math.hypot(dx, dz), el = (flatSheet ? 52 : tC.y > 28 && !wide ? 31 : wide && tC.y > 20 ? -4 : clamp(8 + R * 0.7, 11, 24)) * DEG, d = C.shell && C.shell[0] === 'S' ? clamp(R * 2.2 + 8, 20, 70) : clamp(R * 2.6 + 10, 20, 86); dx /= n; dz /= n;   // under the shed the stations stand closer to one another: nearer
    FP.pos.set(tC.x + dx * Math.cos(el) * d, Math.max(3.2, tC.y + Math.sin(el) * d), tC.z + dz * Math.cos(el) * d);
    const sh = Math.min(d * 0.17, R * 0.5 + 3); FP.target.set(tC.x + dz * sh, tC.y, tC.z - dx * sh);   // the stop sits left of the middle: the panel unfolds on its right
    FP.cw.copy(tC); FP.dist = d; FP.ok = true; return true;
  }
  const oS = V3(0, 0, 0), oU = V3(0, 0, 0), qS = new THREE.Quaternion(), qU = new THREE.Quaternion(), zAx = V3(0, 0, 1);
  function blendCam(k, W, H) {
    slideCam(S0, W, H);
    oS.copy(S0.pos).sub(S0.target); oU.copy(U.pos).sub(U.target); const lS = oS.length(), lU = oU.length();
    qS.setFromUnitVectors(zAx, oS.normalize()); qU.setFromUnitVectors(zAx, oU.normalize()); qS.slerp(qU, k);
    const len = Math.exp(lerp(Math.log(lS), Math.log(lU), k)); tA.copy(S0.target).lerp(U.target, k);
    camera.position.copy(zAx).applyQuaternion(qS).multiplyScalar(len).add(tA); camera.up.set(0, 1, 0); camera.lookAt(tA);
    camera.fov = lerp(S0.fov, U.fov, k); camera.aspect = W / H; camera.near = clamp(len * 0.04, 0.6, 30); camera.far = 6000; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  }

  // ---------- chapter ----------
  let pendingMode = null, dip = 0, slidePaused = false;
  // Every view of the factory slide is a scene of its own; every other chapter is the LED wall inside the factory.
  function modeFor(slide, view) { const v = LAYOUT.views[view]; return v && (v.slide || 'usine') === slide ? 'factory' : 'stage'; }   // v.slide: a view of another slide built as a scene (src/46-delegation.js)
  let dive = null; const DIVE_T = { out: 1.3, hold: 1.1, holdOut: 0.35, in: 2.6 };   // seconds: to the slide alone; the slide plays (before a scene / before the wall); back into the picture
  function applyChapter(instant) {
    const m = modeFor(C.slide, C.view), key = presetKey(m, C.view), shell = shellKey(m, C.view), hard = instant || shell !== C.shell, moved = key !== C.pkey;
    C.mode = m; C.shell = shell; C.lastView = C.view;
    if (m === 'factory') { if (shell === 'B' && !LAYOUT.views[C.view].slide) C.base = C.view; setFactoryView(C.view, hard, false); } else setFactoryView(C.base || 'y26', hard, true);   // the wall hangs in the factory as it last was
    if (hard || reduced) { C.pkey = key; applyPreset(); } else if (moved) { C.pkey = key; glidePreset(); }
    if (kit.setSub) kit.setSub(C.sub || 0, C.view, instant);
    if (!dayOverride) setDay(m === 'stage' ? (STAGE_DAY[C.slide] || 'blue') : PRESETS[key].day, instant && C.tx === 0);
  }
  C.setChapter = function (slide, view, sub) {
    if (slide === C.slide && view === C.view) return; C.slide = slide; C.view = view; C.sub = sub || 0;
    // The dive (owner, 2026-11-24), between a chapter on the wall and a scene whose view says `dive`: no dip to black.
    // The picture goes to the slide alone, as when the mode is left (from the wall: the camera frames the screen while the
    // slide plays its own transition on it; from a scene: the scene becomes the drawing it is laid on), the place is
    // changed under the slide, and the picture comes back as when the mode is entered.
    if (dive) { if (dive.ph < 2) { kick(); return; } dive = null; }   // still on its way to the slide: the latest chapter is the one it will show
    else if (!reduced && C.active && C.tx === 1 && !C.dir && dip === 0 && cam.mode === 'follow' && modeFor(slide, view) !== C.mode) { const fv = LAYOUT.views[C.mode === 'factory' ? C.lastView : view]; if (fv && fv.dive) { dive = { ph: 0, t: 0, out: C.mode === 'factory' }; C.dir = -1; avWalk = null; camGoal = null; focus.reset(); kick(); return; } }
    if (!C.active && C.tx === 0) return;
    const m = modeFor(slide, view), hard = shellKey(m, view) !== C.shell;   // another building: through a short dip to black
    if ((hard && !reduced) || (pendingMode && dip > 0 && dip < 0.5)) { pendingMode = true; if (dip === 0) dip = 0.001; } else { pendingMode = null; applyChapter(false); }
    kick();
  };
  C.setSub = function (n) { C.sub = +n || 0; if (kit.setSub) kit.setSub(C.sub, C.view, false); dirty = true; kick(); };
  C.setLang = function (l) { if (l !== 'fr' && l !== 'en') return; C.lang = l; labels.setLang(l); focus.setLang(l); drawSign(); hudText(); kick(); };
  function hudText() { const s = STR[C.lang]; hud.innerHTML = '<b>' + s.tag + '</b> · ' + s[dayName] + (cam.mode !== 'follow' ? ' · ' + s[cam.mode] : focus.src ? ' · ' + s[focus.src] : '') + ' · ' + s.synth + '<br><span class="cine-help">' + s.help + '</span>'; }
  let helpT = 0; function showHelp() { hud.classList.add('is-help'); clearTimeout(helpT); helpT = setTimeout(function () { hud.classList.remove('is-help'); }, 6000); }

  // ---------- size, quality ----------
  let W = 2, H = 2;
  // The scene renders at the device pixel ratio, capped per quality level (high 2, medium 1.5, low 1): at a ratio of 1 a phone (ratio 2.5 to 3)
  // upscaled a CSS-size frame and the mode looked blurred. The frame-rate watch below still steps the quality, hence the ratio, down.
  function resize() { W = Math.max(2, root.clientWidth || window.innerWidth); H = Math.max(2, root.clientHeight || window.innerHeight); const q = QUALITY[C.quality], dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, q.dpr || 1)); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); post.resize(W * dpr, H * dpr, q); dirty = true; }
  C.setQuality = function (q) {
    if (!QUALITY[q]) return;
    C.quality = kit.quality = q;
    if (kit.setFloorQuality) kit.setFloorQuality(q);
    const s = QUALITY[q].shadow;
    if (key.shadow.mapSize.x !== s) {
      key.shadow.mapSize.set(s, s);
      if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; }
    }
    root.classList.toggle('cine-q-low', q === 'low');
    resize();
    fpsWin = [];
  };
  key.shadow.mapSize.set(QUALITY[C.quality].shadow, QUALITY[C.quality].shadow); root.classList.toggle('cine-q-low', C.quality === 'low');

  // ---------- loop ----------
  let raf = 0, last = 0, time = 0, dirty = true, fps = 60, fpsWin = [], slowWins = 0, frames = 0, statsOn = false, disposeT = 0;
  const ENTER = 3.6, EXIT = 2.0; let warm = 3; // first frames compile the shaders and upload the textures: the transition clock starts after them
  function kick() { if (!raf && !C.dead && !C.lost) { last = 0; raf = requestAnimationFrame(frame); } }
  function frame() {
    const now = performance.now(); raf = 0; if (C.dead || C.lost) return;
    const rawDt = last ? Math.min(0.1, (now - last) / 1000) : 0.016; last = now; const dt = rawDt; if (!reduced) time += dt; frames++;
    // transition scalar
    if (warm > 0) { warm--; } else if (C.dir) { C.tx = clamp(C.tx + C.dir * dt / (reduced ? 0.35 : dive ? (C.dir > 0 ? DIVE_T.in : DIVE_T.out) : (C.dir > 0 ? ENTER : EXIT)), 0, 1); if (C.tx === 1 && C.dir > 0) { C.dir = 0; dive = null; }
      if (C.tx === 0 && C.dir < 0) { if (!dive) { hide(); return; } C.dir = 0; dive.ph = 1; dive.t = 0; applyChapter(true); U.pos.set(0, 0, 0); userCam(0, time); userCam(1, time); } }   // the slide alone: the place is changed under it
    else if (dive && dive.ph === 1) { dive.t += dt; if (dive.t >= (dive.out ? DIVE_T.holdOut : DIVE_T.hold)) { dive.ph = 2; C.dir = 1; } }
    const tx = C.tx, fac = C.mode === 'factory', fade = warm > 0 ? 0 : reduced ? tx : smooth(tx / 0.1), ink = fac && !reduced ? 1 - smooth((tx - 0.1) / 0.32) : 0, camK = reduced ? 1 : smooth((tx - 0.36) / 0.64);
    // chapter switch through a short dip to black
    let dipK = 1; if (dip > 0) { dip += dt / 0.8; if (dip >= 0.5 && pendingMode) { pendingMode = null; applyChapter(false); U.pos.set(0, 0, 0); userCam(0, time); userCam(1, time); } if (dip >= 1) dip = 0; dipK = dip > 0 ? Math.abs(Math.cos(dip * Math.PI)) : 1; }
    applyDay(dt); ATM.uTime.value = time;
    stepParts(dt, time);
    const curV = LAYOUT.views[C.lastView || C.view], isDiveOutCustom = !!(dive && dive.ph === 0 && curV && curV.diveCam && curV.diveCam[C.view]);
    const trK = fac && !reduced && !isDiveOutCustom ? smooth((tx - 0.36) / 0.56) : 1;
    if (kit.setTrans) kit.setTrans(trK, ink, C.lastView || C.view, parts, C.shell);
    kit.camPos = camera.position; kit.camQuat = camera.quaternion; kit.camFov = camera.fov; kit.quality = C.quality; kit.lang = C.lang; for (let i = 0; i < kit.anim.length; i++) kit.anim[i](time);
    for (let i = 0; i < kit.halls.length; i++) kit.halls[i].visible = ink < 0.5;
    env.group.visible = !(C.shell === 'S:dev' && ink > 0.5);
    const me = fac && !reduced ? smooth((tx - 0.42) / 0.5) : 1; if (me !== kit.mirrorE) kit.setMirror(me);   // the mirror of the factory: as drawn while the picture is the drawing, on the roof afterwards
    // the stop the talk is on (the presenter's clock, stale after 2.5 s without a message), or the tour when nobody talks
    const talking = !!(avatar.track && avatar.playing && (!avatar.external || now - heard < 2500)), was = focus.src;
    document.body.classList.toggle('cine-on', tx > 0.02);
    stopI = focus.step(dt, fac && tx === 1 && dip === 0 && walkRem() <= 4.0 && !pendingMode && !dive && cam.mode === 'follow' && !(kit.holdFocus && kit.holdFocus()), avatar.track, avatar.trackT, talking); if (focus.src !== was) hudText();
    userCam(dt, time);
    avatar.root.position.set(av.x, 0, av.z); avatar.root.rotation.y = av.yaw;
    if (kit.avatarTrans) kit.avatarTrans(trK, ink, C.lastView || C.view, avatar.root, av, C.shell);
    avatar.walk = av.moving; avatar.lookK = damp(avatar.lookK, av.moving > 0.3 ? 0 : 1, 3, dt); avatar.update(dt, time, reduced);
    blendCam(camK, W, H);
    sky.scale.setScalar(1); sky.position.copy(camera.position);
    env.update(time, camera, day, post.h, 1, C.shell === 'S:dev' ? SHELLS.Sdev : (C.shell === 'S:brk' || C.shell === 'S:seg') ? SHELLS.S2 : C.shell && C.shell[0] === 'S' ? SHELLS.S : null);
    stage.group.visible = C.shell === 'B' && ink < 0.5;   // not in the drawing: it comes with the hall
    const mapped = stage.update(camera, W, H, !fac && tx > 0, camK, day.lamps);
    // the slide under an opaque factory picture does not need to draw (except decision/blind whose live clip drives audio, presenter subtitles & clip-end)
    const wantPause = fac && tx > 0.25 && !(C.slide === 'decision' && C.view === 'blind'); if (wantPause !== slidePaused && opts.send) { slidePaused = wantPause; opts.send(wantPause ? 'pause' : 'resume'); }
    labels.update(camera, W, H, fac ? smooth((tx - 0.8) / 0.2) * dipK : 0, dt, stopI >= 0 ? 0 : 7, avatar.root.position);
    if (stopI >= 0) { let vis = false, sx = 0, sy = 0; if (FP.ok) { tA.copy(FP.anchor).project(camera); sx = (tA.x * 0.5 + 0.5) * W; sy = (0.5 - tA.y * 0.5) * H; vis = tA.z < 1 && tA.z > -1 && sx > 8 && sx < W - 8 && sy > 8 && sy < H - 8;
      // the label's own point is out of the picture: the panel points at the middle of the part
      if (!vis && FP.arrived) { tA.copy(FP.cw).project(camera); sx = (tA.x * 0.5 + 0.5) * W; sy = (0.5 - tA.y * 0.5) * H; vis = tA.z < 1 && tA.z > -1 && sx > 8 && sx < W - 8 && sy > 8 && sy < H - 8; } } focus.draw(W, H, sx, sy, vis, FP.ok && FP.arrived); }
    post.ink = ink;
    if (post.inkBox) {
      const vId = C.lastView || C.view;
      if (C.shell === 'S:dev') {
        if (vId === 'manage' || vId === 'dry' || vId === 'org') post.inkBox.set(-100, 158, -66, 22);
        else if (vId === 'build') post.inkBox.set(-100, 122, -26, 20);
        else post.inkBox.set(-100, 140, -34, 34);
      } else post.inkBox.set(-70, 92, -30, 62);
    }
    post.focus = FP.ok ? camera.position.distanceTo(U.target) : cam.mode === 'follow' ? tA.set(av.x, 6, av.z).distanceTo(camera.position) : 400; post.aperture = (cam.mode === 'fly' ? 0.25 : fac ? (preset().aperture != null ? preset().aperture : 1) : 0.55) * camK;
    renderer.info.reset();
    post.render(scene, camera, env.hideInMirror.concat(kit.mirrorHide), { expo: day.expo * dipK, fade: fade, tint: day.tint, rays: 0.3 * (1 - ink), still: reduced, refl: ink < 0.9 });
    // frame rate watch: step the quality down, never up; give up below the lowest level
    if (tx === 1 && dip === 0 && document.visibilityState === 'visible') {
      fpsWin.push(rawDt); if (fpsWin.length >= 90) { const avg = fpsWin.reduce((a, b) => a + b, 0) / fpsWin.length; fps = 1 / avg; fpsWin = [];
        if (!opts.fixedQuality) { if (fps < 42) slowWins++; else slowWins = 0; if (slowWins >= 2) { slowWins = 0; if (C.quality === 'high') C.setQuality('medium'); else if (C.quality === 'medium') C.setQuality('low'); else if (fps < 16 && !opts.force) { toast(STR[C.lang].slow); C.exit(); C.unavailable = true; } } } }
    }
    if (statsOn) stats.textContent = fps.toFixed(0) + ' fps · ' + C.quality + ' · ' + post.w + '×' + post.h + '\n' + renderer.info.render.calls + ' calls · ' + (renderer.info.render.triangles / 1000).toFixed(0) + 'k tris\n' + gpu.slice(0, 70) + '\n' + C.mode + ' ' + (C.slide || '') + '/' + (C.view || '') + ' ' + dayName;
    dirty = false;
    const moving = C.dir || dip > 0 || !!avWalk || !!camGoal || dayK < 1 || av.moving > 0.01 || keysDown() || cam.mode !== 'follow' || stopI >= 0 || cam.back > 0;
    if ((C.dir > 0 && C.tx === 0) || dive) raf = requestAnimationFrame(frame); else if (C.tx > 0 && (!reduced || moving || frames < 4 || !avatar.ready || partsBusy() || (avatar.track && avatar.playing))) raf = requestAnimationFrame(frame); else if (C.tx > 0) idleWait();
  }
  function partsBusy() { for (const k in parts) { const p = parts[k]; if (p.to && Math.abs(p.o - p.to.o) > 0.004) return true; } return false; }
  function keysDown() { for (const k in keys) if (keys[k]) return true; return false; }
  let idleTimer = 0; function idleWait() { clearTimeout(idleTimer); idleTimer = setTimeout(function () { if (dirty) kick(); else idleWait(); }, 120); } // reduced motion: draw on demand only

  // ---------- enter / exit ----------
  function toast(text) { let t = document.querySelector('.cine-toast'); if (!t) { t = document.createElement('div'); t.className = 'cine-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.textContent = text; t.classList.add('is-on'); clearTimeout(t._t); t._t = setTimeout(function () { t.classList.remove('is-on'); }, 4200); }
  C.toast = toast;
  C.enter = function () {
    if (C.dead || C.lost) return false; clearTimeout(disposeT);
    if (C.tx === 0) { const ch = opts.chapter ? opts.chapter() : null; if (ch) { C.slide = ch.slide; C.view = ch.view; C.sub = ch.sub || 0; } if (opts.getLang) C.lang = opts.getLang(); labels.setLang(C.lang); focus.setLang(C.lang); C.mode = null; C.shell = null; C.pkey = null; avWalk = null; camGoal = null; root.style.display = 'block'; resize(); focus.reset(); focus.off = false; applyChapter(true); try { const ps = window.Presenter && window.Presenter.state && window.Presenter.state(); if (ps && ps.track) { if (ps.playing) { avatar.speak(ps.track, ps.t || 0); avatar.external = true; } else { avatar.track = ps.track; avatar.trackT = ps.t || 0; avatar.playing = false; avatar.external = true; } } } catch (e) { /* optional */ } userCam(0, time); U.pos.set(0, 0, 0); userCam(1, time); hudText(); showHelp(); try { if (window.Presenter && window.Presenter.avatar) window.Presenter.avatar(false); } catch (e) { /* optional */ } }
    C.active = true; C.dir = 1; try { root.focus({ preventScroll: true }); } catch (e) { root.focus(); } kick(); if (opts.onChange) opts.onChange(true); return true;
  };
  C.exit = function () { if (!C.active && C.dir <= 0) return; C.active = false; C.dir = -1; for (const k in keys) keys[k] = false; if (cam.mode !== 'follow') { cam.mode = 'follow'; } focus.reset(); kick(); if (opts.onChange) opts.onChange(false); };
  C.toggle = function () { if (C.active) C.exit(); else C.enter(); return C.active; };
  function hide() {
    C.tx = 0; C.dir = 0; root.style.display = 'none'; document.body.classList.remove('cine-on'); stage.restoreStyle(); if (slidePaused && opts.send) { slidePaused = false; opts.send('resume'); }
    if (kit.onHide) kit.onHide();
    try { if (window.Presenter && window.Presenter.avatar) window.Presenter.avatar(true); } catch (e) { /* optional */ }
    if (opts.onHidden) opts.onHidden();
    clearTimeout(disposeT); if (opts.releaseAfter !== 0) disposeT = setTimeout(function () { if (!C.active && C.tx === 0 && opts.onRelease) opts.onRelease(); }, (opts.releaseAfter || 120) * 1000);
  }

  // ---------- input ----------
  function onKey(e) {
    if (C.tx === 0) return; const down = e.type === 'keydown';
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^Key[WASDEC]$|^Shift/.test(e.code)) { keys[e.code] = down; if (down) { if (/^Key/.test(e.code)) focus.interrupt(); kick(); } e.stopPropagation(); if (/^Key/.test(e.code)) e.preventDefault(); return; }
    if (!down || e.repeat) return; let used = true;
    if (e.code === 'Escape') { const pn = document.getElementById('panel'); if (pn && !pn.hidden) return; C.exit(); }
    else if (e.code === 'KeyF') { avWalk = null; camGoal = null; if (cam.mode === 'fly') cam.mode = 'follow'; else { cam.mode = 'fly'; cam.flyPos.copy(camera.position); if (stopI >= 0) { cam.heading = Math.atan2(U.target.x - U.pos.x, U.target.z - U.pos.z); cam.pitch = Math.atan2(U.pos.y - U.target.y, Math.hypot(U.target.x - U.pos.x, U.target.z - U.pos.z)); } } focus.interrupt(); hudText(); }
    else if (e.code === 'KeyT') { if (cam.mode !== 'follow') cam.mode = 'follow'; focus.toggleTour(); hudText(); }
    else if (e.code === 'KeyH') { const o = ['golden', 'blue', 'night']; dayOverride = o[(o.indexOf(dayName) + 1) % 3]; setDay(dayOverride); hudText(); }
    else if (e.code === 'KeyQ') { const o = ['high', 'medium', 'low']; opts.fixedQuality = true; C.setQuality(o[(o.indexOf(C.quality) + 1) % 3]); }
    else if (e.code === 'KeyP') { statsOn = !statsOn; stats.style.display = statsOn ? 'block' : 'none'; }
    else if (e.code === 'KeyR') { applyPreset(); focus.interrupt(); }
    else if (e.key === '?' || e.code === 'F1') showHelp();
    else used = false;
    if (used) { e.preventDefault(); e.stopPropagation(); kick(); dirty = true; }
  }
  let drag = null;
  function onDown(e) { if (C.tx < 1) return; if (e.target && e.target.closest && e.target.closest('.cine-ar-box a')) return; camGoal = null; drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; root.classList.add('is-drag'); try { root.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } root.focus(); focus.interrupt(); kick(); }
  function onMove(e) { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; cam.heading -= dx * 0.0042; cam.pitch = clamp(cam.pitch + dy * 0.0035, cam.mode === 'fly' ? -1.3 : -0.5, 1.3); cam.idle = 0; dirty = true; kick(); }
  function onUp() { drag = null; root.classList.remove('is-drag'); }
  function onWheel(e) { if (C.tx < 1) return; e.preventDefault(); camGoal = null; if (cam.mode === 'follow') cam.dist = clamp(cam.dist * Math.exp(e.deltaY * 0.0012), 8, 160); else cam.fov = clamp(cam.fov * Math.exp(e.deltaY * 0.0008), 16, 70); cam.idle = 0; focus.interrupt(); dirty = true; kick(); }
  function onLost(e) { e.preventDefault(); C.lost = true; cancelAnimationFrame(raf); raf = 0; C.active = false; hide(); toast(STR[C.lang].lost); if (opts.onChange) opts.onChange(false); setTimeout(function () { if (opts.onRelease) opts.onRelease(); else C.destroy(); }, 0); } // a fresh instance (new context) is built at the next request
  function onVis() { if (document.visibilityState === 'visible' && C.tx > 0) kick(); }
  root.addEventListener('keydown', onKey); root.addEventListener('keyup', onKey); root.addEventListener('pointerdown', onDown); root.addEventListener('pointermove', onMove); root.addEventListener('pointerup', onUp); root.addEventListener('pointercancel', onUp);
  root.addEventListener('wheel', onWheel, { passive: false }); root.addEventListener('blur', function () { for (const k in keys) keys[k] = false; });
  canvas.addEventListener('webglcontextlost', onLost); window.addEventListener('resize', resize); document.addEventListener('visibilitychange', onVis);

  // ---------- presenter clock & cues (docs/avatar-contract.md) ----------
  let heard = 0;   // when the presenter last spoke to the mode: its clock drives the lips and the guided camera
  kit.setViewPreset = function (key, instant) {
    if (!key || !PRESETS[key] || C.pkey === key) return;
    C.pkey = key; focus.reset(); if (instant || reduced) applyPreset(); else glidePreset(); kick();
  };
  kit.silenceSlideClip = function () { if (opts.send) opts.send('clip', { sound: false, _fromCine: true }); };
  C.presenter = function (m) {
    if (!m) return;
    heard = performance.now();
    if (m.type === 'speak' && m.track) {
      const paused = !!(window.Presenter && window.Presenter.state && !window.Presenter.state().playing);
      if (paused) { avatar.track = m.track; avatar.trackT = m.t || 0; avatar.playing = false; avatar.external = true; }
      else { avatar.speak(m.track, m.t || 0); avatar.external = true; }
    }
    else if (m.type === 'clock') avatar.clock(m.t || 0, m.playing);
    else if (m.type === 'stop') avatar.stop();
    else if (m.type === 'clip' || m.type === 'beat' || m.type === 'clip-sub' || m.type === 'clip-end') { if (kit.onCue) kit.onCue(m, C.active && C.mode === 'factory' && C.view === 'blind'); }
    kick();
  };
  C.speak = function (track) { avatar.external = false; avatar.speak(track, 0); kick(); };
  C.point = function (on, dir) { avatar.manualPoint = on ? 1 : 0; if (dir) avatar.pointDir.fromArray(dir).normalize(); kick(); };
  C.stats = function () { return { active: C.active, tx: C.tx, mode: C.mode, slide: C.slide, view: C.view, lang: C.lang, quality: C.quality, fps: +fps.toFixed(1), renderer: gpu, software: soft, size: [post.w, post.h], calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, day: dayName, cam: focus.src === 'tour' ? 'tour' : cam.mode, focus: focus.info(), avatar: avatar.info, mapped: stage.shown, shell: C.shell, preset: C.pkey, mirror: +kit.mirrorE.toFixed(2), robots: kit.robots ? kit.robots.stats() : null, labels: labels.items.filter((i) => i.a > 0.5).map((i) => i.s.textContent), reduced: reduced, frames: frames, camPos: camera.position.toArray().map((v) => +v.toFixed(1)), av: [+av.x.toFixed(1), +av.z.toFixed(1)], avYaw: +av.yaw.toFixed(2), avScale: +avatar.root.scale.x.toFixed(3), avSpeed: +(avatar.speed || 0).toFixed(1), walking: !!avWalk, walkRem: +walkRem().toFixed(1) }; };
  C.debug = { avatar: avatar, cam: cam, av: av, keys: keys, focus: focus, pose: FP, parts: parts, kit: kit, setDay: function (d) { dayOverride = d; setDay(d, true); hudText(); kick(); }, renderer: renderer, kick: kick, camera: camera };
  C.destroy = function () {
    if (C.dead) return; C.dead = true; cancelAnimationFrame(raf); clearTimeout(disposeT); clearTimeout(idleTimer); clearTimeout(helpT); document.body.classList.remove('cine-on'); stage.release(); if (slidePaused && opts.send) opts.send('resume');
    window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVis);
    labels.dispose(); focus.dispose(); disposeTree(scene); disposeTree(envScene); if (envRT) envRT.dispose(); pmrem.dispose(); post.dispose(); for (const k in SURF) { const s = SURF[k]; s.map.dispose(); s.normalMap.dispose(); s.roughnessMap.dispose(); delete SURF[k]; }
    renderer.dispose(); try { renderer.forceContextLoss(); } catch (e) { /* ignore */ } root.remove();
  };
  resize(); applyDay(0);
  return C;
}
window.__CinematicModule = { create: createCinematic, prepareDecor: prepareDecor, version: 1, views: Object.keys(LAYOUT.views), textVisemes: textVisemes };
