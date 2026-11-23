// The stage for every chapter that is not a factory view: a large LED wall mounted inside the factory, on the brick
// back wall of the hall (left of the gallery stairs and of the deployment ramp), under the glazing band. The wall shows
// the LIVE slide: the canvas has a transparent window where the wall is, and the deck's own stage element is
// transformed (CSS matrix3d) to sit exactly behind that window. Anything in front of the wall (the avatar, the end of
// the belt, haze) is drawn by the canvas and so stays in front of the slide. In the factory views the wall is off (dark).
const SCREEN = { x0: -14, x1: 16, y0: 3.1, y1: 19.975, z: -23.4 };   // 30 x 16.875 units (16:9), about 7.2 m wide
function makeStage() {
  const g = new THREE.Group(), steelD = flat(0x1c1f25, 0.45, 0.85), cx = (SCREEN.x0 + SCREEN.x1) / 2, cy = (SCREEN.y0 + SCREEN.y1) / 2, w = SCREEN.x1 - SCREEN.x0, h = SCREEN.y1 - SCREEN.y0, z = SCREEN.z;
  box(g, steelD, cx, SCREEN.y0 - 0.5, z - 0.3, w + 1, h + 1, 0.5);                                        // cabinet against the bricks
  [SCREEN.x0 + 3, cx, SCREEN.x1 - 3].forEach((x) => box(g, steelD, x, 0, z - 0.25, 0.7, SCREEN.y0 - 0.5, 0.5));   // feet down to the floor
  const edge = glow(0xffe1bd, 1.2); box(g, edge, cx, SCREEN.y0 - 0.72, z + 0.02, w + 1, 0.12, 0.12, { noShadow: true });
  // the window: writes alpha so the slide behind the canvas shows through, with a faint glass sheen
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ uniforms: { uDim: { value: 1 } }, blending: THREE.NoBlending,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uDim; varying vec2 vUv; void main(){ float px = 0.5 + 0.5 * sin(vUv.x * 2400.0) * sin(vUv.y * 1350.0); float a = mix(0.02 + 0.03 * px, 1.0, uDim); gl_FragColor = vec4(vec3(0.012, 0.014, 0.02) * a, a); }' }));
  hole.position.set(cx, cy, z); g.add(hole);
  const corners = [V3(SCREEN.x0, SCREEN.y1, z), V3(SCREEN.x1, SCREEN.y1, z), V3(SCREEN.x1, SCREEN.y0, z), V3(SCREEN.x0, SCREEN.y0, z)]; // TL TR BR BL
  const ST = { group: g, hole: hole, el: null, saved: null, shown: false, light: null };
  const spot = new THREE.SpotLight(0xdfe8ff, 0, 70, 1.2, 0.9, 1.3); spot.position.set(cx, cy + 4, z + 1); spot.target.position.set(cx, 0, z + 26); g.add(spot, spot.target); ST.light = spot;   // the glow of the wall on the floor in front of it
  // Solves the homography that sends the rectangle (x, y, w, h) to four screen points, as a CSS matrix3d.
  function matrix3d(x, y, w2, h2, d) {
    const s = [[x, y], [x + w2, y], [x + w2, y + h2], [x, y + h2]], Am = [], b = [];
    for (let i = 0; i < 4; i++) { const sx = s[i][0], sy = s[i][1], dx = d[i][0], dy = d[i][1]; Am.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy], [0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]); b.push(dx, dy); }
    for (let i = 0; i < 8; i++) { // Gauss-Jordan
      let p = i; for (let r = i + 1; r < 8; r++) if (Math.abs(Am[r][i]) > Math.abs(Am[p][i])) p = r; if (Math.abs(Am[p][i]) < 1e-12) return null;
      [Am[i], Am[p]] = [Am[p], Am[i]]; [b[i], b[p]] = [b[p], b[i]];
      for (let r = 0; r < 8; r++) if (r !== i) { const f = Am[r][i] / Am[i][i]; if (f) { for (let c = i; c < 8; c++) Am[r][c] -= f * Am[i][c]; b[r] -= f * b[i]; } }
    }
    const hh = b.map((v, i) => v / Am[i][i]);
    return 'matrix3d(' + [hh[0], hh[3], 0, hh[6], hh[1], hh[4], 0, hh[7], 0, 0, 1, 0, hh[2], hh[5], 0, 1].map((v) => +v.toFixed(10)).join(',') + ')';
  }
  const p = V3(0, 0, 0);
  ST.attach = function (el) { if (ST.el === el) return; ST.release(); ST.el = el; if (el) ST.saved = { transform: el.style.transform, origin: el.style.transformOrigin, filter: el.style.filter, will: el.style.willChange, vis: el.style.visibility }; };
  // on: the wall is the active chapter. Returns true when the slide is mapped onto the wall this frame.
  ST.update = function (camera, W, H, on, k, lamps) {
    const el = ST.el; let ok = false, m = null;
    if (on && el) {
      const d = []; ok = true;
      for (let i = 0; i < 4; i++) { p.copy(corners[i]).applyMatrix4(camera.matrixWorldInverse); if (p.z > -camera.near * 1.5) { ok = false; break; } p.applyMatrix4(camera.projectionMatrix); d.push([(p.x * 0.5 + 0.5) * W, (0.5 - p.y * 0.5) * H]); }
      if (ok) { const area = (d[1][0] - d[0][0]) * (d[3][1] - d[0][1]) - (d[3][0] - d[0][0]) * (d[1][1] - d[0][1]); if (area < 400) ok = false; }   // seen from behind, or tiny
      if (ok) { const sw = Math.min(W, H * 16 / 9), sh2 = sw * 9 / 16; m = matrix3d((W - sw) / 2, (H - sh2) / 2, sw, sh2, d); ok = !!m; }
    }
    if (el) {
      if (ok) { el.style.transformOrigin = '0 0'; el.style.transform = m; el.style.filter = k > 0.01 ? 'brightness(' + (1 - 0.14 * k).toFixed(3) + ')' : ST.saved.filter; el.style.visibility = ST.saved.vis; el.style.willChange = 'transform'; }
      else if (on) { el.style.transform = ST.saved.transform; el.style.visibility = 'hidden'; }
      else ST.restoreStyle();
    }
    if (ok !== ST.shown) document.body.classList.toggle('cine-wall', ok); // the projected slide at full size: no presenter frame margins on the wall (deck.css)
    hole.material.uniforms.uDim.value = ok ? 0 : 1; spot.intensity = on ? 260 * (0.4 + lamps) * k : 0; ST.shown = ok; return ok;
  };
  ST.restoreStyle = function () { const el = ST.el, s = ST.saved; if (!el || !s) return; el.style.transform = s.transform; el.style.transformOrigin = s.origin; el.style.filter = s.filter; el.style.willChange = s.will; el.style.visibility = s.vis; };
  ST.release = function () { document.body.classList.remove('cine-wall'); ST.shown = false; ST.restoreStyle(); ST.el = null; ST.saved = null; };
  // Where a camera must stand for the wall to fill the 16:9 stage exactly (the starting frame of the transition).
  ST.fillCam = function (fovDeg) { const dist = (h / 2) / Math.tan(fovDeg * DEG / 2); return { pos: V3(cx, cy, z + dist), target: V3(cx, cy, z), fov: fovDeg }; };
  return ST;
}

// Station labels: few, legible, DOM text (crisp at any size) anchored to points of the 3D scene.
function makeLabels(host) {
  const L = { el: document.createElement('div'), items: [], lang: 'fr' }; L.el.className = 'cine-labels'; host.appendChild(L.el);
  const p = V3(0, 0, 0), prio = { sign: 0, zone: 3, kw: 2, plain: 1 }; L.small = false;
  L.set = function (labels, anchorOf) { // labels: layout labels of the view; anchorOf(part) -> Object3D or null
    L.el.textContent = ''; L.items = [];
    labels.forEach(function (l) {
      const base = l.cls.split(' ')[0], small = base === 'num' || base === 'tag'; if (base === 'sign' || (small && !L.small)) return; const o = anchorOf(l.part); if (!o) return;   // callouts and sheet captions: on the assembly manual only
      const e = document.createElement('div'); e.className = 'cine-label' + (/accent/.test(l.cls) ? ' is-accent' : '') + (base === 'zone' ? ' is-zone' : '') + (base === 'num' ? ' is-num' : base === 'tag' ? ' is-tag' : ''); const s = document.createElement('span'); e.appendChild(s); L.el.appendChild(e);
      L.items.push({ l: l, o: o, e: e, s: s, pr: prio[base] || (small ? 0 : 1), small: small, a: 0, x: 0, y: 0, w: 0, h: 0 });
    });
    L.items.sort((a, b) => b.pr - a.pr); L.text();
  };
  L.text = function () { L.items.forEach((it) => { it.s.textContent = (it.l.text[L.lang] || it.l.text.fr).replace(/^[①②③]\s*/, ''); it.w = 0; }); };
  L.setLang = function (lang) { if (lang !== L.lang) { L.lang = lang; L.text(); } };
  L.update = function (camera, W, H, k, dt, max, avoid) { // avoid: a world point (the avatar) whose screen area stays free
    const placed = []; let n = 0;
    if (avoid) { p.copy(avoid); p.y += 4; const d = p.distanceTo(camera.position); p.project(camera); if (p.z < 1) { const hh = 5.2 / (d * Math.tan(camera.fov * DEG / 2)) * H / 2; placed.push({ x: (p.x * 0.5 + 0.5) * W, y: (0.5 - p.y * 0.5) * H, w: hh * 0.9, h: hh * 2 }); } }
    L.items.forEach(function (it) {
      p.set(it.l.at[0], it.l.at[1] + (it.small ? 0 : 1.6), it.l.at[2]); it.o.localToWorld(p); const dist = p.distanceTo(camera.position); p.project(camera);
      const x = (p.x * 0.5 + 0.5) * W, y = (0.5 - p.y * 0.5) * H - (it.small ? 0 : 26); let show = k > 0.02 && p.z < 1 && p.z > -1 && x > 70 && x < W - 70 && y > 40 && y < H - 60 && dist < 190 && n < max;
      if (!it.w) { it.w = it.e.offsetWidth; it.h = it.e.offsetHeight; }
      if (show) for (let i = 0; i < placed.length; i++) { const q = placed[i]; if (Math.abs(q.x - x) < (q.w + it.w) / 2 + 14 && Math.abs(q.y - y) < (q.h + it.h) / 2 + 10) { show = false; break; } }
      if (show) { placed.push({ x: x, y: y, w: it.w, h: it.h }); if (!it.small) n++; }
      it.a = dt ? damp(it.a, show ? 1 : 0, 9, dt) : (show ? 1 : 0); const a = it.a * k;
      if (a < 0.01) { if (it.e.style.display !== 'none') it.e.style.display = 'none'; return; }
      it.e.style.display = ''; it.e.style.opacity = a.toFixed(3); it.e.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,' + (it.small ? '-50%' : '-100%') + ')';
    });
  };
  L.dispose = function () { L.el.remove(); };
  return L;
}
