// The agentic factory as a real building. One builder per part id of the slide (slides/usine/src/scene.js):
// same ids, same coordinates, same units (a person is 7.4 units tall, so 1 unit is about 0.24 m).
// Building parts are modelled at their slide position; movable ones around their own origin.
const ACCENT = 0xe87432, TEAL = 0x58d6ff;
function makeFactoryKit(post, quality) {
  const S = surfaces(), K = { quality, anim: [], texts: {}, halls: [], mirrorHide: [], mirror: null, mirrorE: 1 };
  const concrete = pbr('concrete', { color: 0xbfbdb7 }), concreteD = pbr('concrete', { color: 0x8e8f92 }), brick = pbr('brick'), steel = pbr('steel', { color: 0x9aa0a8 }), steelD = flat(0x23262c, 0.45, 0.85),
    paintW = flat(0xe9e7e1, 0.42, 0.1), paintY = flat(0xd9a520, 0.5, 0.1), rubber = flat(0x15161a, 0.85), wood = flat(0x8a6a48, 0.7), white = flat(0xf2f1ec, 0.35), accent = flat(ACCENT, 0.5, 0.1),
    glass = new THREE.MeshStandardMaterial({ color: 0xa9c6d8, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.2, depthWrite: false, envMapIntensity: 1.6, side: THREE.DoubleSide }),
    warmWin = glow(0xffc27a, 1.1), teal = glow(TEAL, 2.4), warm = glow(0xffd9a8, 1.5), green = glow(0x6dffa0, 2.2), orangeGlow = glow(ACCENT, 2.2), cardboard = flat(0xb08a5a, 0.85), tote = flat(0x2c4a66, 0.55, 0.1);
  const wallConcrete = pbr('wall', { color: 0xbfbdb7, normalScale: 0.65 });
  brick.normalScale.setScalar(0.75);
  K.lampMats = [[warm, 1.5], [warmWin, 1.1]];
  const grp = () => new THREE.Group();
  function screenMat(w, h, draw, k) { const t = textTex(w, h, draw); t.set(); const m = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.3, emissive: 0xffffff, emissiveMap: t.tex, emissiveIntensity: k || 1.4 }); m.userData.t = t; return m; }
  function plane(parent, mat, x, y, z, w, h, ry, rx) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); if (ry) m.rotation.y = ry; if (rx) m.rotation.x = rx; parent.add(m); return m; }
  function ellipseCurve(rx, rz, y) { const c = new THREE.Curve(); c.getPoint = function (t, o) { const a = t * TAU; return (o || V3(0, 0, 0)).set(Math.cos(a) * rx, y, Math.sin(a) * rz); }; return c; }
  function ringBand(rx0, rz0, rx1, rz1, y0, y1, n, uRep) { // band between two ellipses (flat when y0 == y1 and radii differ, a wall when radii are equal)
    const pos = [], uv = [], idx = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a); pos.push(c * rx0, y0, s * rz0, c * rx1, y1, s * rz1); uv.push(i / n * uRep, 0, i / n * uRep, 1); if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const sh = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

  const B = {};
  // ---------- building ----------
  B.floor = function () {
    const g = grp(), marks = textTex(1024, 384, function (x, w, h) {
      x.strokeStyle = '#d6a31e'; x.lineWidth = 5; x.strokeRect(10, 10, w - 20, h - 20);
      x.setLineDash([22, 14]); x.lineWidth = 4; x.strokeStyle = '#e6e3da'; x.beginPath(); x.ellipse(w * (26 + 64) / 128, h * (24 - 3) / 48, w * 30 / 128, h * 17 / 48, 0, 0, TAU); x.stroke();
      x.setLineDash([]); x.strokeStyle = '#d6a31e'; x.strokeRect(w * (64 - 16) / 128, h * (24 + 4.5) / 48, w * 18 / 128, h * 15.5 / 48);
    }); marks.set();
    const m = reflective(pbr('floor', { roughness: 0.72, normalScale: 0.55 }), post, 1, 0);
    // Paint uses the full slab UVs. The concrete maps tile independently underneath it.
    m.floorMarks = marks.tex;
    const compileReflection = m.onBeforeCompile;
    const compilePaint = function (shader) {
      compileReflection(shader);
      shader.uniforms.tFloorMarks = { value: m.floorMarks };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFloorUv;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvFloorUv = uv;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D tFloorMarks; varying vec2 vFloorUv;')
        .replace('#include <map_fragment>', '#include <map_fragment>\nvec4 paint = texture2D(tFloorMarks, vFloorUv); diffuseColor.rgb = mix(diffuseColor.rgb, paint.rgb, 0.85 * paint.a);');
    };
    K.setFloorQuality = function (q) {
      const low = q === 'low';
      if (low && !m.floorLowMap) {
        // Composite the paint once at low quality to keep a single albedo sample per pixel.
        const albedo = S.floor.map, image = albedo.image, ink = marks.tex.image;
        const canvas = document.createElement('canvas');
        canvas.width = ink.width; canvas.height = ink.height;
        const ctx = canvas.getContext('2d');
        const tile = ctx.createPattern(image, 'repeat');
        const sx = canvas.width / (image.width * albedo.repeat.x);
        const sy = canvas.height / (image.height * albedo.repeat.y);
        tile.setTransform(new DOMMatrix().scale(sx, sy));
        ctx.fillStyle = tile;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 0.85;
        ctx.drawImage(ink, 0, 0);
        m.floorLowMap = new THREE.CanvasTexture(canvas);
        m.floorLowMap.colorSpace = THREE.SRGBColorSpace;
      }
      m.map = low ? m.floorLowMap : S.floor.map;
      m.onBeforeCompile = low ? (shader) => compileReflection(shader) : compilePaint;
      m.needsUpdate = true;
    };
    K.setFloorQuality(K.quality);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(128, 48), m); f.rotation.x = -Math.PI / 2; f.position.y = 0.02; f.receiveShadow = true; K.mirrorHide.push(f); f.userData.dyn = true; g.add(f);
    box(g, concreteD, 0, -1.6, 0, 128.6, 1.58, 48.6, { noShadow: true });
    // the hall above the open part: steel frames and a glass roof (not in the ink drawing, shown once the scene is real)
    const hall = grp(); hall.userData.sub = true; K.halls.push(hall); g.add(hall);
    [-22, 18, 64].forEach(function (x) {   // the middle frame stands clear of the LED wall on the back wall (src/60-stage.js)
      box(hall, steelD, x, 0, 24, 1.3, 22, 1.3); box(hall, steelD, x, 0, -23.2, 1.3, 22, 1.3); box(hall, steelD, x, 22, 0, 1, 1.6, 49.3);
      for (let z = -24; z < 24; z += 8) { strut(hall, steelD, [x, 22.2, z], [x, 25.6, z + 4], 0.28, true); strut(hall, steelD, [x, 25.6, z + 4], [x, 22.2, z + 8], 0.28, true); }
      box(hall, steelD, x, 25.4, 0, 0.7, 0.7, 49.3);
    });
    [-24, -12, 0, 12, 24].forEach((z) => box(hall, steelD, 21, 25.9, z, 86.6, 0.6, 0.6));
    const roof = plane(hall, glass, 21, 26.6, 0, 86, 48.6, 0, -Math.PI / 2); roof.userData.noMirror = true;
    box(hall, wallConcrete, 64.5, 11.5, -5.5, 1, 10.5, 9.4, { noShadow: true, tile: 0.08 });                                  // lintel over the ramp opening
    for (let x = -12; x <= 56; x += 17) { const l = box(hall, warm, x, 21.2, 4, 7, 0.35, 1.1, { noShadow: true }); strut(hall, steelD, [x, 21.5, 4], [x, 25.4, 4], 0.08); l.userData.noMirror = false; }
    return g;
  };
  B.walls = function () {
    const g = grp();
    sh(box(g, brick, 0, 0, -24.5, 129, 16, 1, { tile: 0.08 }));                                          // back wall, glazing band above
    box(g, steelD, 0, 16, -24.5, 129, 0.6, 1.1); box(g, steelD, 0, 21.6, -24.5, 129, 0.6, 1.1);
    for (let x = -21; x <= 64; x += 5.3) box(g, steelD, x, 16, -24.5, 0.3, 6, 0.5, { noShadow: true });
    plane(g, glass, 21, 19, -24.4, 86, 5.6);
    sh(box(g, wallConcrete, 64.5, 0, -17, 1, 22, 14, { tile: 0.08 }));                                      // right wall, up to the ramp opening
    box(g, paintY, 64.5, 0, -10.2, 1.2, 11.5, 0.5); box(g, paintY, 64.5, 0, -0.8, 1.2, 11.5, 0.5);
    return g;
  };
  B.block = function () {
    const g = grp(), xs = [-64, -50, -36, -22], H = 22, T = 29, s = new THREE.Shape();
    s.moveTo(-64, 0); for (let i = 0; i < 3; i++) { s.lineTo(xs[i], T); s.lineTo(xs[i + 1], H); } s.lineTo(-22, 0); s.lineTo(-64, 0);
    const hole = (x0, y0, x1, y1) => { const h = new THREE.Path(); h.moveTo(x0, y0); h.lineTo(x1, y0); h.lineTo(x1, y1); h.lineTo(x0, y1); h.lineTo(x0, y0); s.holes.push(h); };
    hole(-48, 0.01, -34, 11); hole(-62, 5, -57.5, 17); hole(-56.5, 5, -52, 17);
    const fg = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); fg.attributes.uv.array.forEach((v, i, a) => { a[i] = v * 0.05; });
    const fac = sh(new THREE.Mesh(fg, brick)); fac.position.z = 23.5; g.add(fac);
    const back = sh(new THREE.Mesh(fg.clone(), brick)); back.position.z = -25; g.add(back);
    sh(box(g, brick, -64.5, 0, 0, 1, 22, 49, { tile: 0.05 })); sh(box(g, wallConcrete, -22.4, 0, 0, 0.8, 22, 48, { tile: 0.08 }));
    const roofM = pbr('corrugated', { color: 0x30353b, roughness: 0.34, metalness: 0.6, env: 1.3 });   // wet sheet metal
    for (let i = 0; i < 3; i++) {
      const L = Math.hypot(14, T - H), a = Math.atan2(T - H, 14), r = new THREE.Mesh(boxGeo(L, 0.5, 49.4, 0.08), roofM); r.position.set((xs[i] + xs[i + 1]) / 2, (T + H) / 2, 0); r.rotation.z = -a; sh(r); g.add(r);
      if (i > 0) { plane(g, warmWin, xs[i] + 0.05, (T + H) / 2, 0, 48, T - H - 1, Math.PI / 2); for (let z = -24; z <= 24; z += 8) box(g, steelD, xs[i], H, z, 0.4, T - H, 0.4, { noShadow: true }); }
      else sh(box(g, brick, -64.5, 22, 0, 1, 7, 49, { tile: 0.11 }));
    }
    // entrance, windows, sign
    box(g, steelD, -48.3, 0, 24.3, 0.7, 11.4, 0.9); box(g, steelD, -33.7, 0, 24.3, 0.7, 11.4, 0.9); box(g, steelD, -41, 11, 24.3, 15.3, 0.7, 0.9);
    plane(g, glow(0xffb469, 1.6), -41, 5.5, 20, 14, 11); K.lampMats.push([g.children[g.children.length - 1].material, 1.6]);
    [-59.75, -54.25].forEach((x) => { plane(g, warmWin, x, 11, 24, 4.5, 12); box(g, steelD, x, 5, 24.4, 0.25, 12, 0.3, { noShadow: true }); [9, 13].forEach((y) => box(g, steelD, x, y, 24.4, 4.5, 0.25, 0.3, { noShadow: true })); });
    const sign = screenMat(1536, 480, function (x, w, h, text) {
      x.fillStyle = '#0c0f1c'; x.fillRect(0, 0, w, h); x.strokeStyle = '#e87432'; x.lineWidth = 10; x.strokeRect(14, 14, w - 28, h - 28);
      x.fillStyle = '#fff3e2'; x.textAlign = 'center'; x.textBaseline = 'middle'; let fs = 200; x.font = '650 ' + fs + 'px ' + FONT; const tw = x.measureText(text || '').width; if (tw > w - 150) { fs = Math.floor(fs * (w - 150) / tw); x.font = '650 ' + fs + 'px ' + FONT; }
      x.fillText(text || '', w / 2, h / 2 + 8);
    }, 2.2); K.texts.sign = sign.userData.t;
    box(g, steelD, -38, 12.8, 24.5, 24.8, 8, 0.5); plane(g, sign, -38, 16.7, 24.82, 24, 7.4);
    return g;
  };
  B.pipe = function () {
    const g = grp(), x = -57, y = 10.5, p = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.3, 9.6, 28, 1, true), steel); p.rotation.x = Math.PI / 2; p.position.set(x, y, 28.9); p.material = steel.clone(); p.material.side = THREE.DoubleSide; sh(p); g.add(p);
    [24.6, 29, 33.4].forEach((z) => { const f = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.32, 8, 28), steelD); f.position.set(x, y, z); sh(f); g.add(f); });
    const inner = new THREE.Mesh(new THREE.CircleGeometry(3.2, 24), glow(0xffe2b8, 0.9)); inner.position.set(x, y, 25.2); g.add(inner);
    const paper = new THREE.MeshStandardMaterial({ color: 0xf7f4ea, roughness: 0.7, side: THREE.DoubleSide, emissive: 0xfff2d8, emissiveIntensity: 0.12 });
    [[-60, 8.6, 39, 0.3], [-55, 6.4, 45, -0.2], [-62, 4.4, 51, 0.4], [-56, 2.2, 57, -0.3]].forEach(function (q, i) {
      const s = sh(new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.4), paper)); s.position.set(q[0], q[1] + 2.2, q[2]); s.rotation.set(-0.2, q[3], 0); s.userData.dyn = true; g.add(s);
      K.anim.push(function (t) { s.position.y = q[1] + 2.4 + Math.sin(t * 0.8 + i * 1.7) * 0.5; s.rotation.z = Math.sin(t * 0.5 + i) * 0.12; });
    });
    return g;
  };
  B.gallery = function () {
    const g = grp(); sh(box(g, steelD, 48, 12, -19.5, 28, 0.6, 9)); box(g, pbr('steel', { color: 0x6c7078 }), 48, 12.6, -19.5, 27.6, 0.12, 8.6, { noShadow: true });
    [36, 48, 60].forEach((x) => strut(g, steelD, [x, 12, -15.2], [x, 5.5, -23.8], 0.3, true));
    for (let x = 34; x <= 62; x += 4) box(g, steelD, x, 12.6, -15, 0.3, 4.4, 0.3); box(g, steelD, 48, 16.9, -15, 28.3, 0.35, 0.4);
    plane(g, glass, 48, 14.8, -15, 28, 4);
    for (let i = 0; i < 6; i++) { const x0 = 34 - i * 2.4, y0 = 12 - (i + 1) * 2; sh(box(g, steelD, x0 - 1.2, y0 - 0.25, -22, 2.4, 0.25, 4)); }
    strut(g, steelD, [34, 17, -20], [19.6, 5, -20], 0.18); strut(g, steelD, [19.6, 5, -20], [19.6, 0, -20], 0.18);
    box(g, orangeGlow, 48, 12.02, -15.05, 28, 0.16, 0.1, { noShadow: true });                                   // the accent line: where the human decides
    return g;
  };
  B.ramp = function () {
    const g = grp(), L = Math.hypot(30, 4.7), a = Math.atan2(4.7, 30);
    const belt = sh(new THREE.Mesh(boxGeo(L, 0.4, 7, 0.1), rubber)); belt.position.set(65, 2.45, -5.5); belt.rotation.z = -a; g.add(belt);
    [-9.1, -1.9].forEach((z) => { const r = new THREE.Mesh(new THREE.BoxGeometry(L, 1.7, 0.3), paintY); r.position.set(65, 3.6, z); r.rotation.z = -a; sh(r); g.add(r); });
    [[50, 6.6], [60, 5], [72, 3.1]].forEach((q) => { box(g, steelD, q[0], 0, -2, 0.5, q[1] - 1.6, 0.5); box(g, steelD, q[0], 0, -9, 0.5, q[1] - 1.6, 0.5); });
    return g;
  };
  B.dock = function () {
    const g = grp(); sh(box(g, concrete, 8, 0, 30, 18, 2.4, 9)); box(g, paintY, 8, 2.4, 34.3, 18, 0.06, 0.5, { noShadow: true });
    if (LAYOUT.variant === 'none') { // the default slide keeps a roof over the dock; the published variant removed it (it hid the table)
      [[0, 26.5], [16, 26.5], [0, 33.5], [16, 33.5]].forEach((q) => box(g, steelD, q[0], 2.4, q[1], 0.45, 7.8, 0.45));
      const c = sh(new THREE.Mesh(boxGeo(20.4, 0.35, 10.8, 0.08), pbr('corrugated', { color: 0x59606a, metalness: 0.5 }))); c.position.set(8, 10.75, 30.25); c.rotation.x = 0.13; g.add(c);
      box(g, warm, 8, 9.7, 30, 10, 0.25, 0.6, { noShadow: true });
    } else { // open dock: three bay lines on the slab, a bollard at each front corner
      [2, 8, 14].forEach((x) => box(g, paintW, x, 2.4, 30, 0.22, 0.05, 8.8, { noShadow: true }));
      [[-0.4, 34.9], [16.4, 34.9]].forEach((q) => { sh(box(g, paintY, q[0], 0, q[1], 0.9, 3.6, 0.9)); box(g, steelD, q[0], 3.6, q[1], 1.05, 0.18, 1.05, { noShadow: true }); });
    }
    return g;
  };
  B.gateway = function () {
    const g = grp(); sh(box(g, paintW, -15, 0, 15, 6, 8.5, 7)); box(g, steelD, -15, 8.5, 15, 6.4, 0.3, 7.4);
    [13, 15, 17].forEach((z, i) => { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.25, 18), i === 1 ? green : teal); l.rotation.z = Math.PI / 2; l.position.set(-11.9, 5.4, z); g.add(l); });
    plane(g, screenMat(256, 96, function (x, w, h) { x.fillStyle = '#06131c'; x.fillRect(0, 0, w, h); x.fillStyle = '#7fe3ff'; x.font = '600 50px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('MCP', w / 2, h / 2 + 3); }, 1.6), -11.97, 2.3, 15, 5.4, 1.8, Math.PI / 2);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 7.5, 18), steel); p.rotation.z = Math.PI / 2; p.position.set(-21.75, 5.6, 15); sh(p); g.add(p);
    [-25.5, -21.5].forEach((x) => { const f = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.2, 8, 18), steelD); f.rotation.y = Math.PI / 2; f.position.set(x, 5.6, 15); g.add(f); });
    if (LAYOUT.variant === 'none') { box(g, steelD, -15, 8.5, 18.4, 0.4, 3, 0.4); box(g, paintY, -11, 11.3, 18.4, 8, 0.4, 0.4); } // barrier arm: default slide only (it crossed the design table)
    return g;
  };
  // GraphRAG. Default slide: a constellation pinned on the back wall. Published variant: the factory mirrored as a
  // graph (typed nodes, plain and dashed edges), drawn from the slide's own strokes. In the drawing the mirror is a
  // plate floating above the factory, to scale 0.55; that is how it starts here too (same camera, same picture).
  // Once the scene is real the plate comes down onto the glass roof and grows to the size of the floor: every node
  // then hangs plumb over its station, every edge over the path the work takes, and the hopping link is a vertical
  // beam from a station to its node (K.setMirror(e): e = 0 the drawing, e = 1 the mirror on the roof).
  const MIRROR_Y = 27.5;
  const wireInk = glow(0xcfefff, 1.5), wireFill = new THREE.MeshStandardMaterial({ color: 0x0a1320, roughness: 0.5, emissive: TEAL, emissiveIntensity: 0.1, transparent: true, opacity: 0.86, side: THREE.DoubleSide }),
    wirePlate = new THREE.MeshStandardMaterial({ color: 0x9fd8ff, roughness: 0.08, metalness: 0.1, emissive: TEAL, emissiveIntensity: 0.07, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.4 });
  const wireR = (w) => 0.04 + w * 0.12;                                   // stroke width of the drawing -> radius of the bar
  function fan(pts) { const pos = [], idx = []; pts.forEach((p) => pos.push(p[0], p[1], p[2])); for (let i = 1; i + 1 < pts.length; i++) idx.push(0, i, i + 1); const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setIndex(idx); ge.computeVertexNormals(); return ge; }
  function wire(g, ops, o) { // strokes become thin emissive bars, filled outlines a dark pane behind their rim
    o = o || {}; let plate = false;
    ops.forEach(function (op) {
      const n = op.pts.length, r = wireR(op.w) * (o.k || 1);
      for (let i = 0; i + 1 < n + (op.closed ? 1 : 0); i++) { const a = op.pts[i], b = op.pts[(i + 1) % n]; if (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) < 1e-4) continue; const m = strut(g, o.ink || wireInk, a, b, r, true); m.castShadow = false; m.receiveShadow = false; }
      if (op.fill && !o.noFill) { const m = new THREE.Mesh(fan(op.pts), wireFill); m.renderOrder = 2; g.add(m); }
      else if (o.plate && !plate && op.closed && n === 4) { plate = true; const m = new THREE.Mesh(fan(op.pts), wirePlate); m.renderOrder = 1; m.userData.noMirror = true; g.add(m); }
    });
  }
  B.kgraph = function () {
    const g = grp();
    if (LAYOUT.wire && LAYOUT.wire.kgraph) { const inner = grp(); inner.userData.dyn = true; wire(inner, LAYOUT.wire.kgraph, { plate: true }); mergeStatic(inner); g.add(inner); g.userData.anchor = inner; K.mirror = inner; K.setMirror(K.mirrorE); return g; }
    const z = -23.6, n = [[-19, 12], [-13, 17], [-12, 7.5], [-6, 12], [0, 17], [1, 7.5], [7, 11.5], [-6, 3.8], [12, 16]], e = [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [4, 6], [5, 6], [2, 7], [5, 7], [4, 8], [6, 8]];
    box(g, flat(0x0d1117, 0.25, 0.3), -3.5, 1.6, -23.9, 37, 17.6, 0.3, { noShadow: true });
    const em = glow(TEAL, 0.9), nm = glow(0xbfefff, 2.6), core = glow(ACCENT, 3);
    e.forEach((q) => { const s = strut(g, em, [n[q[0]][0], n[q[0]][1], z], [n[q[1]][0], n[q[1]][1], z], 0.09); s.castShadow = false; });
    n.forEach(function (q, i) { const m = new THREE.Mesh(new THREE.SphereGeometry(i === 3 ? 1.25 : 0.8, 16, 10), i === 3 ? core : nm); m.position.set(q[0], q[1], z + 0.2); m.userData.dyn = true; g.add(m); K.anim.push(function (t) { const k = 1 + 0.1 * Math.sin(t * 1.4 + i * 1.3); m.scale.set(k, k, k); }); });
    return g;
  };
  const MS = { s: 1, x: 0, y: 0, z: 0 };   // where the mirror puts a point of the drawing's plate: p * s + (x, y, z)
  K.setMirror = function (e) {
    const m = LAYOUT.wire && LAYOUT.wire.mirror; K.mirrorE = e; if (!m) return; MS.s = lerp(1, 1 / m.k, e); MS.x = -m.ax / m.k * e; MS.y = (MIRROR_Y - m.y / m.k) * e; MS.z = -m.az / m.k * e;
    if (K.mirror) { K.mirror.scale.setScalar(MS.s); K.mirror.position.set(MS.x, MS.y, MS.z); } if (K.relink) K.relink();
  };
  // the dashed link that hops from a station to its node in the mirror, and the ring around that node
  // (steps and period read from the slide's own animation; at rest it shows the first one: the design table)
  B.glink = function () {
    const g = grp(), W = LAYOUT.wire || {}, links = W.links || []; if (!links.length) return g;
    const line = grp(), dashes = grp(); line.userData.dyn = true; line.add(dashes); g.add(line);
    for (let i = 0; i < 22; i++) { const m = box(dashes, wireInk, 0, i / 22, 0, 0.3, 0.55 / 22, 0.3, { noShadow: true }); m.receiveShadow = false; } mergeStatic(dashes);
    const ring = grp(); ring.userData.dyn = true; wire(ring, W.gring || [], { noFill: true }); mergeStatic(ring); g.add(ring);
    const up = V3(0, 1, 0), d = V3(0, 0, 0); let last = -1;
    function place(t) {
      const i = Math.floor(t / (W.linkPeriod || 1.3)) % links.length, a = links[i][0], b = links[i][1], k = MS.s * (1 + 0.12 * Math.sin(t * 6)); ring.scale.set(k, k, k); if (i === last) return; last = i;
      const bx = b[0] * MS.s + MS.x, by = b[1] * MS.s + MS.y, bz = b[2] * MS.s + MS.z;
      d.set(bx - a[0], by - a[1], bz - a[2]); const len = d.length(); line.position.set(a[0], a[1], a[2]); line.quaternion.setFromUnitVectors(up, d.normalize()); line.scale.set(1, len, 1); ring.position.set(bx, by, bz + 0.2 * MS.s);
    }
    place(0); K.anim.push(place); K.linkAt = function () { return last; }; K.relink = function () { last = -1; };
    return g;
  };
  B.gring = function () { return grp(); };   // drawn with the link above
  // Harness, published variant: no rail any more, the same instruction manual on a stand beside each agent of the loop
  let bookMat = null;
  function book(g, y, k) { // an open book: two pages rising to the back, a title bar and a checklist, a ribbon from the spine
    if (!bookMat) {
      const t = textTex(512, 220, function (x, w, h) {
        x.fillStyle = '#f4f1e6'; x.fillRect(0, 0, w, h); x.strokeStyle = '#0b0d32'; x.lineCap = 'round';
        const L = (x0, x1, f, lw) => { x.lineWidth = lw; x.beginPath(); x.moveTo(w / 2 + x0 * w / 4.6, h * (1 - f)); x.lineTo(w / 2 + x1 * w / 4.6, h * (1 - f)); x.stroke(); };
        L(-1.9, -0.5, 0.82, 16); L(-1.9, -0.4, 0.58, 6); L(-1.9, -0.8, 0.4, 6); L(-1.9, -0.4, 0.22, 6);
        [0.8, 0.55, 0.3].forEach((f) => { L(0.4, 0.75, f, 13); L(1, 1.9, f, 6); });
        x.fillStyle = 'rgba(11,13,50,.25)'; x.fillRect(w / 2 - 2, 0, 4, h);
      }); t.set();
      bookMat = new THREE.MeshStandardMaterial({ map: t.tex, roughness: 0.75, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: t.tex, emissiveIntensity: 0.3 });
    }
    const page = (sx, u0, u1) => { const ge = new THREE.BufferGeometry(), x1 = sx * 2.3 * k;
      ge.setAttribute('position', new THREE.Float32BufferAttribute([x1, y + 0.35 * k, k, 0, y, k, 0, y + 1.7 * k, -k, x1, y + 2.05 * k, -k], 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute([u0, 0, u1, 0, u1, 1, u0, 1], 2));
      ge.setIndex(sx < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]); ge.computeVertexNormals(); const m = new THREE.Mesh(ge, bookMat); m.castShadow = true; m.receiveShadow = true; g.add(m); };
    page(-1, 0, 0.5); page(1, 1, 0.5);
    const cover = new THREE.Mesh(boxGeo(4.9 * k, 0.12 * k, 2.75 * k), steelD); cover.position.set(0, y + 0.75 * k, 0); cover.rotation.x = Math.atan2(1.7, 2); cover.castShadow = true; g.add(cover);
    const rb = new THREE.Shape(); rb.moveTo(-0.3 * k, 0); rb.lineTo(0.3 * k, 0); rb.lineTo(0.3 * k, -1.15 * k); rb.lineTo(0, -0.8 * k); rb.lineTo(-0.3 * k, -1.15 * k); rb.lineTo(-0.3 * k, 0);
    const ribbon = new THREE.Mesh(new THREE.ShapeGeometry(rb), new THREE.MeshStandardMaterial({ color: 0x1c2a6b, roughness: 0.6, side: THREE.DoubleSide, emissive: TEAL, emissiveIntensity: 0.25 })); ribbon.position.set(0, y, 1.04 * k); g.add(ribbon);
  }
  B.man = function () { const g = grp(); sh(cyl(g, steelD, 0, 0, 0, 0.95, 0.3, 14)); sh(box(g, steelD, 0, 0.3, 0, 0.45, 3.5, 0.45)); book(g, 3.8, 1); box(g, teal, 0, 3.72, 1.02, 3.6, 0.07, 0.07, { noShadow: true }); return g; };
  B.manM = function () { const g = grp(); book(g, 0, 1.25); strut(g, accent, [3.4, 0.4, 0.6], [4.6, 1.5, -0.4], 0.11); return g; };   // master copy on the design table, with a pen
  B.meter = function () {
    const g = grp(); sh(box(g, steelD, 0, 0, 0, 1.2, 6.2, 1.2)); const c = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 3.9, 0.7, 30), steelD); c.rotation.x = Math.PI / 2; c.position.set(0, 9.8, 0); sh(c); g.add(c);
    const face = screenMat(256, 256, function (x, w, h) { x.fillStyle = '#0b0e16'; x.fillRect(0, 0, w, h); x.translate(w / 2, h / 2); for (let i = 0; i <= 12; i++) { const a = Math.PI * (1 + i / 12); x.strokeStyle = i > 9 ? '#ff7a3a' : '#cfe9ff'; x.lineWidth = 6; x.beginPath(); x.moveTo(Math.cos(a) * 84, Math.sin(a) * 84); x.lineTo(Math.cos(a) * 104, Math.sin(a) * 104); x.stroke(); } x.fillStyle = '#cfe9ff'; x.font = '600 36px ' + FONT; x.textAlign = 'center'; x.fillText('$ / token', 0, 62); x.setTransform(1, 0, 0, 1, 0, 0); }, 1.3);
    const f = new THREE.Mesh(new THREE.CircleGeometry(3.6, 30), face); f.position.set(0, 9.8, 0.37); g.add(f);
    const nd = grp(); nd.userData.dyn = true; nd.position.set(0, 9.8, 0.45); box(nd, orangeGlow, 0, 0, 0, 0.22, 3, 0.1, { noShadow: true }); g.add(nd); K.anim.push(function (t) { nd.rotation.z = -0.5 + Math.sin(t * 0.7) * 0.5 + Math.sin(t * 3.1) * 0.05; });
    return g;
  };
  B.nhi = function () {
    const g = grp(); box(g, steelD, -3.6, 0, 0, 0.3, 8.6, 0.3); box(g, steelD, 3.6, 0, 0, 0.3, 8.6, 0.3); sh(box(g, flat(0x10141c, 0.35, 0.4), 0, 4.2, 0, 10, 4.8, 0.35));
    const bm = screenMat(512, 240, function (x, w, h) { x.fillStyle = '#0a0d14'; x.fillRect(0, 0, w, h); for (let i = 0; i < 3; i++) { const cx = 96 + i * 160; x.fillStyle = '#132434'; x.fillRect(cx - 60, 24, 120, 192); x.strokeStyle = '#58d6ff'; x.lineWidth = 4; x.strokeRect(cx - 60, 24, 120, 192); x.beginPath(); x.arc(cx, 84, 26, 0, TAU); x.stroke(); x.fillStyle = '#58d6ff'; x.fillRect(cx - 38, 136, 76, 10); x.fillRect(cx - 38, 164, 52, 10); x.fillStyle = i === 2 ? '#ff8a4a' : '#6dffa0'; x.fillRect(cx - 38, 190, 22, 12); } }, 1.5);
    plane(g, bm, 0, 6.6, 0.2, 9.6, 4.5);
    return g;
  };

  // ---------- the two stations the 2026 factory gained (slides/usine/data/talks-y26.json) ----------
  // Modelled around their own origin, as the slide draws them (variants/qa.js), facing +z.
  // In production, past the foot of the deployment ramp, on the quay side: the slide's console and its three
  // supervision screens (a rising curve, a pulse, a count that climbs), on a low platform, with an operator beside the
  // console and an alert light that never quite goes out.
  B.prod = function () {
    const g = grp(), alarm = glow(ACCENT, 2.2);
    sh(box(g, concrete, 0, -0.2, 0.9, 13, 0.3, 8.2, { tile: 0.05 })); box(g, paintY, 0, 0.1, 4.8, 13, 0.04, 0.35, { noShadow: true });
    sh(box(g, steelD, 0, 0, 0, 8.6, 2.4, 2.6)); box(g, paintW, 0, 2.4, 0.35, 8.2, 0.12, 1.7, { noShadow: true }); box(g, teal, 0, 2.52, 0.75, 6.4, 0.04, 0.5, { noShadow: true });
    const scr = screenMat(768, 312, function (x, w, h) {
      const W = w / 3, line = (k, pts, col) => { x.strokeStyle = col; x.lineWidth = 9; x.beginPath(); pts.forEach((p, i) => { const px = W * (k + 0.5 + p[0] * 0.37), py = h * (0.9 - p[1] * 0.27); if (i) x.lineTo(px, py); else x.moveTo(px, py); }); x.stroke(); };
      x.fillStyle = '#060b13'; x.fillRect(0, 0, w, h); x.lineJoin = 'round'; x.lineCap = 'round'; x.textBaseline = 'alphabetic'; x.font = '650 40px ' + FONT;
      x.strokeStyle = 'rgba(159,230,255,.16)'; x.lineWidth = 2; for (let k = 0; k < 3; k++) for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(W * k + 18, h * (0.2 + i * 0.19)); x.lineTo(W * (k + 1) - 18, h * (0.2 + i * 0.19)); x.stroke(); }
      x.fillStyle = '#9fe6ff'; x.fillText('PROD', 22, 54); line(0, [[-1, 0.9], [-0.3, 1.9], [0.3, 1.3], [1, 2.5]], '#58d6ff');                                    // the three curves of the drawing
      x.fillStyle = '#6dffa0'; x.beginPath(); x.arc(W + 38, 40, 13, 0, TAU); x.fill(); line(1, [[-1, 1.6], [-0.4, 1.6], [-0.1, 2.6], [0.2, 0.7], [0.5, 1.6], [1, 1.6]], '#6dffa0');
      x.fillStyle = '#ff9d5c'; x.fillText('CVE', W * 2 + 22, 54); [0.14, 0.2, 0.3, 0.44, 0.64, 0.9].forEach((v, i) => x.fillRect(W * 2 + 26 + i * 36, h * 0.9 - v * h * 0.62, 26, v * h * 0.62));
      x.strokeStyle = '#ff9d5c'; x.lineWidth = 7; x.beginPath(); x.moveTo(W * 3 - 52, 18); x.lineTo(W * 3 - 22, 66); x.lineTo(W * 3 - 82, 66); x.closePath(); x.stroke(); x.fillRect(W * 3 - 55, 34, 6, 16); x.fillRect(W * 3 - 55, 54, 6, 6);
    }, 1.5);
    [[-3, 4], [0, 4.7], [3, 4]].forEach(function (q, k) {
      const ge = new THREE.PlaneGeometry(2.7, 3.3), uv = ge.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (k + uv.getX(i)) / 3);
      const m = new THREE.Mesh(ge, scr); m.position.set(q[0], q[1] + 1.65, 0.16); g.add(m); sh(box(g, steelD, q[0], q[1] - 0.1, 0.02, 2.95, 3.5, 0.22)); box(g, steelD, q[0], 2.4, -0.1, 0.3, q[1] - 2.4, 0.3);
    });
    const op = person('stand', 9); op.position.set(5.9, 0.1, 1.5); op.rotation.y = -1.9; op.userData.dyn = true; g.add(op);
    box(g, steelD, -5.7, 0.1, -0.9, 0.3, 9.4, 0.3); const lamp = cyl(g, alarm, -5.7, 9.5, -0.9, 0.42, 0.75, 12); lamp.castShadow = false;
    K.anim.push(function (t) { alarm.emissiveIntensity = 0.9 + 2.4 * Math.pow(0.5 + 0.5 * Math.sin(t * 3.4), 3); });
    return g;
  };
  // Cyber, the control gate straddling the CI/CD exit ramp: two posts and an overhead beam with a lit shield sign,
  // a scanning curtain over what ships out, a compact control booth on the front side, and a security operator.
  B.cyber = function () {
    const g = grp();
    sh(box(g, steelD, 0, 0, -4.2, 0.9, 7.6, 0.9)); sh(box(g, steelD, 0, 0, 4.2, 0.9, 7.6, 0.9));
    sh(box(g, paintW, 0, 7.6, 0, 1.3, 1.1, 9.4));
    box(g, teal, 0, 7.56, 0, 0.25, 0.12, 7.8, { noShadow: true });
    const badge = screenMat(128, 128, function (x, w, h) { x.fillStyle = '#07111a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#7fe3ff'; x.lineWidth = 9; x.lineJoin = 'round'; x.beginPath(); x.moveTo(64, 14); x.lineTo(106, 30); x.lineTo(106, 64); x.quadraticCurveTo(104, 98, 64, 116); x.quadraticCurveTo(24, 98, 22, 64); x.lineTo(22, 30); x.closePath(); x.stroke(); x.lineWidth = 10; x.lineCap = 'round'; x.beginPath(); x.moveTo(45, 64); x.lineTo(59, 79); x.lineTo(84, 49); x.stroke(); }, 1.7);
    sh(box(g, steelD, 0, 8.7, 0.45, 4.1, 3.85, 0.45));
    plane(g, badge, 0, 10.65, 0.72, 3.7, 3.45);
    plane(g, badge, 0, 10.65, 0.18, 3.7, 3.45, Math.PI);
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 5.2), new THREE.MeshBasicMaterial({ color: TEAL, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.rotation.y = Math.PI / 2; beam.position.set(0, 4.9, 0); beam.userData.dyn = true; g.add(beam);
    K.anim.push(function (t) { beam.position.x = Math.sin(t * 1.9) * 0.45; beam.material.opacity = 0.09 + 0.08 * (0.5 + 0.5 * Math.sin(t * 4.2)); });
    sh(box(g, paintW, 0, 0, 5.8, 2.8, 4.2, 2.2)); box(g, steelD, 0, 0, 5.8, 3.0, 0.7, 2.4, { noShadow: true }); sh(box(g, steelD, 0, 4.2, 5.8, 3.3, 0.35, 2.6));
    const scr = screenMat(192, 112, function (x, w, h) { x.fillStyle = '#06111a'; x.fillRect(0, 0, w, h); x.fillStyle = '#7fe3ff'; x.font = '650 24px ' + FONT; x.fillText('SAST · SBOM', 14, 34); x.fillStyle = '#6dffa0'; x.fillText('SECRETS  OK', 14, 68); x.fillStyle = '#ff9d5c'; x.fillText('SIGN · SLSA', 14, 100); }, 1.4);
    plane(g, scr, 0, 2.8, 6.94, 2.2, 1.35);
    const op = person('stand', 14); op.position.set(3.1, 0, 5.9); op.rotation.y = -1.1; op.userData.dyn = true; g.add(op);
    return g;
  };

  // ---------- movable equipment ----------
  B.conveyor = function () {
    const g = grp(), beltT = textTex(512, 64, function (x, w, h) { x.fillStyle = '#17181c'; x.fillRect(0, 0, w, h); x.strokeStyle = '#2b2d33'; x.lineWidth = 3; for (let i = 0; i < 32; i++) { x.beginPath(); x.moveTo(i * 16, 8); x.lineTo(i * 16 + 8, h / 2); x.lineTo(i * 16, h - 8); x.stroke(); } }); beltT.set(); beltT.tex.wrapS = THREE.RepeatWrapping;
    const bm = new THREE.MeshStandardMaterial({ map: beltT.tex, roughness: 0.8, side: THREE.DoubleSide }), belt = new THREE.Mesh(ringBand(16.5, 4.5, 22, 10, 4, 4, 96, 14), bm); belt.receiveShadow = true; g.add(belt); K.anim.push(function (t) { beltT.tex.offset.x = -t * 0.07; });
    const so = new THREE.Mesh(ringBand(22, 10, 22, 10, 2.9, 4.25, 96, 20), paintW.clone()); so.material.side = THREE.DoubleSide; sh(so); g.add(so);
    const si = new THREE.Mesh(ringBand(16.5, 4.5, 16.5, 4.5, 2.9, 4.25, 96, 14), paintW.clone()); si.material.side = THREE.DoubleSide; sh(si); g.add(si);
    const led = new THREE.Mesh(new THREE.TubeGeometry(ellipseCurve(22.08, 10.08, 3.1), 120, 0.09, 5, true), teal); g.add(led);
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; cyl(g, steelD, Math.cos(a) * 19.2, 0, Math.sin(a) * 7.2, 0.28, 3, 8); box(g, steelD, Math.cos(a) * 19.2, 2.7, Math.sin(a) * 7.2, 5.6, 0.3, 0.5, { ry: -a, noShadow: true }); }
    return g;
  };
  B.evalst = function () {
    const g = grp(); sh(box(g, paintY, 0, 0, -11.2, 0.9, 9.6, 0.9)); sh(box(g, paintY, 0, 0, -3.3, 0.9, 9.6, 0.9)); sh(box(g, paintY, 0, 9.6, -7.25, 1.4, 1.4, 9.4));
    const scr = screenMat(256, 176, function (x, w, h) { x.fillStyle = '#06140c'; x.fillRect(0, 0, w, h); x.strokeStyle = '#6dffa0'; x.lineWidth = 22; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(62, 92); x.lineTo(108, 136); x.lineTo(198, 44); x.stroke(); }, 1.8);
    box(g, steelD, 0.5, 11.4, -7.25, 0.5, 4.2, 5.9); plane(g, scr, 0.8, 13.5, -7.25, 5.5, 3.8, Math.PI / 2); plane(g, scr, 0.2, 13.5, -7.25, 5.5, 3.8, -Math.PI / 2);
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 5.4), new THREE.MeshBasicMaterial({ color: 0x3dff8a, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.rotation.y = Math.PI / 2; beam.position.set(0, 6.8, -7.25); beam.userData.dyn = true; g.add(beam);
    K.anim.push(function (t) { beam.position.x = Math.sin(t * 1.6) * 0.6; beam.material.opacity = 0.1 + 0.08 * (0.5 + 0.5 * Math.sin(t * 5)); });
    return g;
  };
  B.harness = function () {
    const g = grp(); [[20, 8.2], [18.2, 6.4]].forEach((r) => { const m = new THREE.Mesh(new THREE.TubeGeometry(ellipseCurve(r[0], r[1], 12.5), 120, 0.22, 6, true), steelD); sh(m); g.add(m); });
    g.add(new THREE.Mesh(new THREE.TubeGeometry(ellipseCurve(19.1, 7.3, 12.3), 120, 0.08, 5, true), warm));
    for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, c = Math.cos(a), s = Math.sin(a); if (i % 2 === 0) strut(g, steelD, [c * 20, 12.5, s * 8.2], [c * 18.2, 12.5, s * 6.4], 0.12); if (i % 3 === 1) { const x = c * 19.1, z = s * 7.3; strut(g, steelD, [x, 12.4, z], [x, 9.4, z], 0.05); const k = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.1, 6, 12), accent); k.position.set(x, 8.95, z); g.add(k); } }
    [[-19, 0], [19, 0], [0, -7.3], [0, 7.3]].forEach((q) => strut(g, steelD, [q[0], 12.5, q[1]], [q[0], 25.4, q[1]], 0.1));
    return g;
  };
  B.table = function () {
    const g = grp(); sh(box(g, wood, 0, 3, 0, 12, 0.5, 5.6)); [[-5.4, -2.3], [5.4, -2.3], [-5.4, 2.3], [5.4, 2.3]].forEach((q) => box(g, steelD, q[0], 0, q[1], 0.35, 3, 0.35));
    sh(box(g, white, 0, 5.4, -7.6, 11.2, 6.6, 0.3)); box(g, steelD, -4.4, 0, -7.6, 0.3, 5.4, 0.3); box(g, steelD, 4.4, 0, -7.6, 0.3, 5.4, 0.3);
    const wb = new THREE.MeshStandardMaterial({ roughness: 0.25, map: (function () { const t = textTex(512, 300, function (x, w, h) { x.fillStyle = '#f6f5f0'; x.fillRect(0, 0, w, h); x.strokeStyle = '#0b0d32'; x.lineWidth = 5; x.lineCap = 'round'; [[50, 60, 280], [50, 120, 400], [50, 180, 340]].forEach((l) => { x.beginPath(); x.moveTo(l[0], l[1]); x.lineTo(l[2], l[1]); x.stroke(); }); x.strokeStyle = '#e87432'; x.beginPath(); x.arc(410, 200, 42, 0, TAU); x.stroke(); }); t.set(); return t.tex; })() });
    plane(g, wb, 0, 8.7, -7.43, 10.6, 6.1);
    const lap = screenMat(128, 80, function (x, w, h) { x.fillStyle = '#0c1626'; x.fillRect(0, 0, w, h); x.fillStyle = '#9fd8ff'; for (let i = 0; i < 6; i++) x.fillRect(10, 10 + i * 11, 30 + (i * 37 % 70), 5); }, 1.5);
    [[-3.2, 1.3, 1], [3.2, 1.3, 1], [-3.2, -1.3, -1], [3.2, -1.3, -1]].forEach((q) => { box(g, steelD, q[0], 3.5, q[1], 2, 0.08, 1.4, { noShadow: true }); const s = plane(g, lap, q[0], 4.25, q[1] - 0.85 * q[2], 2, 1.35, q[2] > 0 ? 0 : Math.PI, 0); s.rotation.x = -0.25 * q[2]; });
    return g;
  };
  B.rack = function () {
    const g = grp(); sh(box(g, steelD, 0, 0, 0, 5.2, 11, 4.2));
    const t = textTex(64, 128, function (x, w, h, ph) { x.fillStyle = '#05070a'; x.fillRect(0, 0, w, h); const r = rng(7 + (ph || 0)); for (let y = 0; y < 14; y++) for (let i = 0; i < 6; i++) { x.fillStyle = r() > 0.45 ? (r() > 0.85 ? '#ff8a4a' : '#58d6ff') : '#0c1620'; x.fillRect(6 + i * 9, 6 + y * 8.6, 5, 3); } }); t.set(0);
    plane(g, new THREE.MeshStandardMaterial({ color: 0x050608, emissive: 0xffffff, emissiveMap: t.tex, emissiveIntensity: 1.6, roughness: 0.3 }), 0, 5.5, 2.13, 4.6, 10.2);
    let last = -1; K.anim.push(function (tt) { const k = Math.floor(tt * 2); if (k !== last) { last = k; t.set(k % 5); } });
    return g;
  };
  B.b = function (i) {
    const g = grp(), m = sh(box(g, i % 3 === 0 ? cardboard : tote, 0, 0, 0, 2.5, 2.5, 2.5)); box(g, i % 3 === 0 ? paintW : teal, 0, 1.0, 1.27, 1.2, 0.5, 0.04, { noShadow: true }); return g;
  };
  // an agent: a humanoid robot (src/42-robots.js) standing where the slide draws its arm, facing +z like it.
  // The six-axis arm drawn by the slide (base, turret, shoulder, elbow, wrist, gripper) stays as the fallback: a build
  // without assets/robots.json, or #cine-arms in the address (to compare the two).
  const robot = /cine-arms/.test(location.hash) ? null : makeRobots(K, { dark: steelD, light: paintW, glow: teal, visor: flat(0x0a0b0e, 0.16, 0.55) }); K.robots = robot;
  B.r = function (i) { return robot ? robot(i) : arm(i); };
  function arm(i) {
    const g = grp(); sh(cyl(g, steelD, 0, 0, 0, 1.6, 0.8, 20)); const j1 = grp(); g.add(j1); sh(cyl(j1, paintW, 0, 0.8, 0, 1.05, 1.3, 18));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.09, 6, 24), teal); ring.rotation.x = Math.PI / 2; ring.position.y = 1.0; j1.add(ring);
    const j2 = grp(); j2.position.set(0, 2.1, 0); j1.add(j2); const sj = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.5, 16), steelD); sj.rotation.z = Math.PI / 2; sh(sj); j2.add(sj);
    const ua = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 4.3, 4, 12), paintW); ua.position.y = 2.15; sh(ua); j2.add(ua);
    const j3 = grp(); j3.position.set(0, 4.3, 0); j2.add(j3); const ej = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.3, 16), steelD); ej.rotation.z = Math.PI / 2; sh(ej); j3.add(ej);
    const fa = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 4.5, 4, 12), paintW); fa.position.y = 2.25; sh(fa); j3.add(fa);
    const j4 = grp(); j4.position.set(0, 4.55, 0); j3.add(j4); sh(cyl(j4, steelD, 0, -0.2, 0, 0.42, 0.7, 12));
    [-0.45, 0.45].forEach((x) => { const f = sh(box(j4, steelD, x, 0.4, 0, 0.16, 1.1, 0.4)); f.rotation.z = x * 0.35; });
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), teal); tip.position.y = 0.55; j4.add(tip);
    const ph = i * 1.7, sp = 0.9 + (i % 5) * 0.13;
    K.anim.push(function (t) { const a = t * sp + ph, k = 0.5 + 0.5 * Math.sin(a * 0.5); j1.rotation.y = Math.sin(a) * 0.32; j2.rotation.x = -0.307 + Math.sin(a * 0.5 + 1) * 0.14; j3.rotation.x = 2.12 + k * 0.32 - 0.1; j4.rotation.x = -0.25 - k * 0.3; });
    j2.rotation.x = -0.307; j3.rotation.x = 2.12;
    return g;
  }
  // people of the factory: plain figures in work clothes and a helmet, no face
  const personMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  function person(pose, i, accentK) {
    const parts = [], r = rng(31 + i * 7 + pose.length), jackets = [[0.16, 0.22, 0.32], [0.3, 0.33, 0.36], [0.2, 0.28, 0.24], [0.36, 0.3, 0.24], [0.14, 0.16, 0.2]], jk = accentK ? [0.91, 0.455, 0.196] : jackets[Math.floor(r() * jackets.length)],
      tr = [0.09, 0.1, 0.13], skins = [[0.78, 0.6, 0.48], [0.55, 0.4, 0.3], [0.9, 0.74, 0.62], [0.4, 0.28, 0.2]], sk = skins[Math.floor(r() * skins.length)], hat = accentK ? [0.95, 0.95, 0.93] : (r() > 0.5 ? [0.92, 0.72, 0.14] : [0.93, 0.93, 0.9]);
    function cap(a, b, rad, c, sx) { const A = V3(a[0], a[1], a[2]), Bv = V3(b[0], b[1], b[2]), L = A.distanceTo(Bv), ge = new THREE.CapsuleGeometry(rad, L, 3, 8); if (sx) ge.scale(sx[0], 1, sx[1]); const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), Bv.clone().sub(A).normalize()); ge.applyQuaternion(q); ge.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); tint(ge, c); parts.push(ge); }
    function tint(ge, c) { const n = ge.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { a[k * 3] = c[0]; a[k * 3 + 1] = c[1]; a[k * 3 + 2] = c[2]; } ge.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
    const seat = pose === 'seat', hy = seat ? 2.6 : 3.4, top = hy + 2.2, headY = top + 1.05;
    if (seat) { cap([-0.5, 2.6, 0], [-0.5, 2.6, 1.7], 0.42, tr); cap([0.5, 2.6, 0], [0.5, 2.6, 1.7], 0.42, tr); cap([-0.5, 2.5, 1.75], [-0.5, 0.35, 1.8], 0.36, tr); cap([0.5, 2.5, 1.75], [0.5, 0.35, 1.8], 0.36, tr); const st = new THREE.CylinderGeometry(0.95, 0.8, 2.1, 10); st.translate(0, 1.05, -0.1); tint(st, [0.12, 0.12, 0.14]); parts.push(st); }
    else if (pose === 'walk') { cap([-0.5, 3.3, 0], [-0.5, 0.4, 1.2], 0.42, tr); cap([0.5, 3.3, 0], [0.5, 0.4, -1.1], 0.42, tr); }
    else { cap([-0.5, 3.3, 0], [-0.5, 0.4, 0], 0.42, tr); cap([0.5, 3.3, 0], [0.5, 0.4, 0], 0.42, tr); }
    cap([0, hy + 0.3, 0], [0, top - 0.35, 0], 0.82, jk, [1.15, 0.72]);
    const hands = pose === 'lean' ? [[-0.95, 4.0, 1.7], [0.95, 4.0, 1.7]] : pose === 'fwd' ? [[-1.1, 4.3, 1.9], [1.1, 4.3, 1.9]] : seat ? [[-0.9, 3.7, 1.9], [0.9, 3.7, 1.9]] : pose === 'walk' ? [[-1.4, 3.6, -1], [1.4, 3.6, 1]] : [[-1.42, 3.3, 0.15], [1.42, 3.3, 0.15]];
    [-1, 1].forEach((sd, k) => { cap([sd * 1.2, top - 0.3, 0], hands[k], 0.3, jk); const hg = new THREE.SphereGeometry(0.3, 8, 6); hg.translate(hands[k][0], hands[k][1], hands[k][2]); tint(hg, sk); parts.push(hg); });
    cap([0, top, 0], [0, top + 0.5, 0], 0.26, sk);
    const head = new THREE.SphereGeometry(0.62, 14, 10); head.scale(0.9, 1.08, 1); head.translate(0, headY, 0.03); tint(head, sk); parts.push(head);
    const helm = new THREE.SphereGeometry(0.72, 14, 8, 0, TAU, 0, Math.PI * 0.5); helm.translate(0, headY + 0.12, 0); tint(helm, hat); parts.push(helm);
    const brim = new THREE.CylinderGeometry(0.5, 0.5, 0.07, 10); brim.translate(0, headY + 0.16, 0.55); tint(brim, hat); parts.push(brim);
    const parts2 = parts.map((p) => { const n = p.toNonIndexed(); n.deleteAttribute('uv'); return n; });
    const m = sh(new THREE.Mesh(BGU.mergeGeometries(parts2), personMat)); parts.forEach((p) => p.dispose()); parts2.forEach((p) => p.dispose()); const g = grp(); g.add(m);
    if (pose === 'walk') K.anim.push(function (t) { m.position.y = Math.abs(Math.sin(t * 3 + i)) * 0.25; });
    else K.anim.push(function (t) { m.rotation.y = Math.sin(t * 0.4 + i * 2.1) * 0.12; });
    return g;
  }
  B.h = (i, a) => person('stand', i, a); B.hl = (i, a) => person('lean', i, a); B.hw = (i, a) => person('walk', i, a); B.hs = (i, a) => person('seat', i, a);

  // ---------- 2027: the factory gets a body ----------
  B.pad = function () { const g = grp(); sh(box(g, concrete, 0, -1.2, 0, 50, 1.2, 36, { tile: 0.05 })); box(g, paintY, 0, 0, 17.6, 50, 0.04, 0.5, { noShadow: true }); return g; };
  B.catalog3d = function () {
    const g = grp(); sh(box(g, steelD, 0, 0, -0.6, 19.4, 13.6, 0.4)); const shapes = [new THREE.IcosahedronGeometry(0.85), new THREE.TorusGeometry(0.62, 0.24, 8, 16), new THREE.BoxGeometry(1.2, 1.2, 1.2), new THREE.ConeGeometry(0.75, 1.4, 12), new THREE.CylinderGeometry(0.6, 0.6, 1.3, 12)];
    for (let c = 0; c < 6; c++) for (let r2 = 0; r2 < 4; r2++) { const x = -8 + c * 3.2, y = 1.2 + r2 * 3.2; box(g, steelD, x, y - 1.1, 0, 3.2, 0.15, 1.6, { noShadow: true }); const m = new THREE.Mesh(shapes[(c + r2 * 2) % 5], (c + r2) % 4 === 0 ? orangeGlow : glow(0xbfefff, 0.5)); m.position.set(x, y, 0); m.userData.dyn = true; g.add(m); K.anim.push(function (t) { m.rotation.y = t * 0.5 + c; }); }
    return g;
  };
  B.printer = function () {
    const g = grp(); [[-5.5, -4], [5.5, -4], [-5.5, 4], [5.5, 4]].forEach((q) => sh(box(g, steelD, q[0], 0, q[1], 0.6, 14, 0.6))); box(g, steelD, 0, 13.4, -4, 11.6, 0.6, 0.6); box(g, steelD, 0, 13.4, 4, 11.6, 0.6, 0.6); sh(box(g, steelD, 0, 0, 0, 11.6, 2.2, 8.6));
    const bar = box(g, steel, 0, 9, 0, 11.4, 0.5, 0.6), head = box(g, paintW, 0, 8, 0, 1.4, 1.4, 1.4), tip = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), glow(0xffa24a, 5)); tip.position.set(0, -0.8, 0); head.add(tip); head.userData.dyn = true; bar.userData.dyn = true;
    K.anim.push(function (t) { head.position.x = Math.sin(t * 1.3) * 3.4; head.position.z = Math.cos(t * 0.9) * 2.2; bar.position.z = head.position.z; });
    return g;
  };
  B.product = function () { const g = grp(); sh(cyl(g, white, 0, 1.4, 0, 2.2, 2.6, 20)); const d = new THREE.Mesh(new THREE.SphereGeometry(2.2, 20, 10, 0, TAU, 0, Math.PI / 2), accent); d.position.y = 4; sh(d); g.add(d); [0, 1, 2].forEach((k) => strut(g, steelD, [Math.cos(k * 2.09) * 1.6, 1.6, Math.sin(k * 2.09) * 1.6], [Math.cos(k * 2.09) * 2.6, 0, Math.sin(k * 2.09) * 2.6], 0.2)); return g; };
  B.arworker = function (i, a) { const g = person('fwd', 3, a); box(g, flat(0x0c0d10, 0.3, 0.5), 0, 6.42, 0.52, 1.5, 0.55, 0.5, { noShadow: true }); box(g, teal, 0, 6.52, 0.78, 1.3, 0.3, 0.03, { noShadow: true }); return g; };
  B.arview = function () { const g = grp(), m = new THREE.Mesh(new THREE.ConeGeometry(6, 14, 20, 1, true), new THREE.MeshBasicMaterial({ color: TEAL, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.z = 7; g.add(m); const r = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.08, 6, 30), teal); r.position.z = 14; g.add(r); return g; };

  // ---------- the stations of the other views: built from the slide's own drawing calls (LAYOUT.solid) ----------
  // prisms (boxes, cylinders) and bars are solids, filled outlines are plates, strokes are thin bars lying on them.
  function prismGeo(o, y, h, tile) {
    const pos = [], uv = [], n = o.length, t = tile || 0.06; let cx = 0, cz = 0; o.forEach((p) => { cx += p[0] / n; cz += p[1] / n; });
    const tri = (a, b, c, nx, ny, nz, ua, ub, uc) => { const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], fx = c[0] - a[0], fy = c[1] - a[1], fz = c[2] - a[2], d = (ey * fz - ez * fy) * nx + (ez * fx - ex * fz) * ny + (ex * fy - ey * fx) * nz; if (d < 0) { pos.push(a[0], a[1], a[2], c[0], c[1], c[2], b[0], b[1], b[2]); uv.push(ua[0], ua[1], uc[0], uc[1], ub[0], ub[1]); } else { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); uv.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]); } };
    let run = 0;
    for (let i = 0; i < n; i++) {
      const a = o[i], b = o[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (a[0] + b[0]) / 2 - cx, nz = (a[1] + b[1]) / 2 - cz, A0 = [a[0], y, a[1]], B0 = [b[0], y, b[1]], A1 = [a[0], y + h, a[1]], B1 = [b[0], y + h, b[1]];
      tri(A0, B0, B1, nx, 0, nz, [run * t, 0], [(run + L) * t, 0], [(run + L) * t, h * t]); tri(A0, B1, A1, nx, 0, nz, [run * t, 0], [(run + L) * t, h * t], [run * t, h * t]); run += L;
    }
    for (let i = 1; i + 1 < n; i++) { const a = o[0], b = o[i], c = o[i + 1]; tri([a[0], y + h, a[1]], [b[0], y + h, b[1]], [c[0], y + h, c[1]], 0, 1, 0, [a[0] * t, a[1] * t], [b[0] * t, b[1] * t], [c[0] * t, c[1] * t]); tri([a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], 0, -1, 0, [a[0] * t, a[1] * t], [b[0] * t, b[1] * t], [c[0] * t, c[1] * t]); }
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); ge.computeVertexNormals(); return ge;
  }
  const ink = flat(0x12142c, 0.6), paper = new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.75, side: THREE.DoubleSide, emissive: 0xfff6e0, emissiveIntensity: 0.1 }),
    pane = new THREE.MeshStandardMaterial({ color: 0x08121c, roughness: 0.25, metalness: 0.2, side: THREE.DoubleSide, emissive: TEAL, emissiveIntensity: 0.22 }),
    gem = new THREE.MeshStandardMaterial({ color: 0x2a1408, roughness: 0.3, side: THREE.DoubleSide, emissive: ACCENT, emissiveIntensity: 0.9, flatShading: true }),
    alu = flat(0xcfd4da, 0.5, 0.35), aluD = new THREE.MeshStandardMaterial({ color: 0xb4bcc6, roughness: 0.45, metalness: 0.45, side: THREE.DoubleSide }),
    mainframe = flat(0x2b303b, 0.5, 0.55), amber = glow(0xffb45e, 1.7), tealDim = glow(TEAL, 1.2), lineW = flat(0xe9e7e1, 0.5), black = flat(0x06070a, 0.9), deck = new THREE.MeshStandardMaterial({ color: 0xd9a520, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide });
  // per part: body (prisms, bars), plate (filled outlines with a rim), face (filled faces without one), line (strokes), lr (stroke radius factor), rim (draw the rim of plates)
  const STYLE = {
    monolith: { body: mainframe, line: amber, lr: 1.5 }, specdoc: { plate: paper, line: ink, rim: 1 }, platform: { body: paintW, plate: pane, line: teal, rim: 1 },
    hub: { body: paintW, line: teal, lr: 1.3 }, spokes: { line: tealDim, lr: 1.6 }, ledger: { body: wood, plate: paper, line: ink }, catalog: { body: paintW, line: ink, lr: 1.2 },
    offer: { plate: paper, line: steelD, lr: 1.6 }, mic: { body: steelD, plate: paper, line: ink, rim: 1 }, bench: { body: wood, line: steelD }, d: { body: wood, plate: pane, line: steelD, lr: 1.4 },
    semgraph: { body: steel, plate: pane, face: gem, line: teal, rim: 1, lr: 1.2 }, ui: { plate: pane, line: teal, rim: 1 },
    mp0: { body: alu, line: steelD }, mp1: { body: alu }, mr: { body: alu, plate: aluD, line: steelD, rim: 1 }, mp2: { body: accent, line: steelD }, mb: { body: steelD }, maxis: { line: tealDim, lr: 0.8 },
    mpage: { plate: paper, line: ink, lr: 0.9 }, laneA: { body: concrete, line: lineW, tile: 0.05 }, laneB: { body: concrete, line: lineW, tile: 0.05 }, crack: { line: black, lr: 3.2 }, links: { plate: deck, line: steelD, lr: 1.5 }
  };
  function solid(g, ops, st) {
    ops.forEach(function (op) {
      if (op.t === 'p') { if (!st.body) return; const m = new THREE.Mesh(prismGeo(op.o, op.y, op.h, st.tile), st.body); m.castShadow = !op.open; m.receiveShadow = true; if (op.open) { m.material = glass; m.userData.noMirror = true; } g.add(m); }
      else if (op.t === 's') { if (!st.body) return; const A = V3(op.a[0], op.a[1], op.a[2]), Bv = V3(op.b[0], op.b[1], op.b[2]), m = new THREE.Mesh(new THREE.BoxGeometry(op.w, A.distanceTo(Bv), op.h), st.body); m.position.copy(A).add(Bv).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(V3(0, 1, 0), Bv.sub(A).normalize()); m.castShadow = m.receiveShadow = true; g.add(m); }
      else {
        const mat = op.t === 'f' ? (op.rim ? st.plate : st.face || st.plate) : null;
        if (mat) { const m = new THREE.Mesh(fan(op.pts), mat); m.castShadow = true; m.receiveShadow = true; g.add(m); }
        if (st.line && (op.t === 'l' || (op.rim && st.rim) || (op.t === 'f' && !mat && op.rim))) { const n = op.pts.length, closed = op.t === 'f' || op.c, r = (0.035 + (op.w || 1) * 0.055) * (st.lr || 1);
          for (let i = 0; i + 1 < n + (closed ? 1 : 0); i++) { const a = op.pts[i], b = op.pts[(i + 1) % n]; if (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) < 1e-4) continue; const m = strut(g, st.line, a, b, r, true); m.castShadow = false; m.receiveShadow = false; } }
      }
    });
    return g;
  }
  Object.keys(LAYOUT.solid || {}).forEach(function (id) { if (!B[id] && STYLE[id]) B[id] = function () { return solid(grp(), LAYOUT.solid[id], STYLE[id]); }; });
  // a generated screen hovers and bobs, as in the drawing
  if (B.ui) { const ui0 = B.ui; B.ui = function (i) { const g = grp(), inner = mergeStatic(ui0()); inner.userData.dyn = true; g.add(inner); K.anim.push(function (t) { inner.position.y = Math.sin(t * 1.3 + i) * 0.35; }); return g; }; }
  if (B.product) { const pr0 = B.product; B.product = function () { const g = grp(), inner = mergeStatic(pr0()); inner.userData.dyn = true; g.add(inner); K.anim.push(function (t) { inner.rotation.y = t * 0.5; }); return g; }; }
  // The other views of the slide stand on a slab of their own (the slide scales the factory floor): the same polished
  // floor without the marks of the loop and of the dock...
  B.slab = function () {
    const g = grp(), t = textTex(1024, 384, function (x, w, h) { x.fillStyle = '#9a9a96'; x.fillRect(0, 0, w, h); const r = rng(9); for (let i = 0; i < 2600; i++) { x.fillStyle = 'rgba(' + (r() > 0.5 ? '255,255,255' : '0,0,0') + ',' + (0.02 + r() * 0.05) + ')'; x.fillRect(r() * w, r() * h, 1 + r() * 26, 1 + r() * 3); } x.strokeStyle = '#d6a31e'; x.lineWidth = 5; x.strokeRect(10, 10, w - 20, h - 20); }); t.set();
    const m = reflective(new THREE.MeshStandardMaterial({ map: t.tex, roughness: 0.5, roughnessMap: S.concrete.roughnessMap, normalMap: S.concrete.normalMap, normalScale: new THREE.Vector2(0.35, 0.35) }), post, 1, 0);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(128, 48), m); f.rotation.x = -Math.PI / 2; f.position.y = 0.02; f.receiveShadow = true; K.mirrorHide.push(f); f.userData.dyn = true; g.add(f);
    return g;
  };
  // ...under an open shed: the same steel frames and glass roof as the hall of the factory, over the whole footprint,
  // higher (the 2027 services graph is three storeys tall) and without walls, so the quay and the river stay in sight.
  const SHED = { x: 66, z: 26, y: 42 };
  B.shed = function () {
    const g = grp(), m = reflective(new THREE.MeshStandardMaterial({ color: 0x77787a, roughness: 0.55, roughnessMap: S.concrete.roughnessMap, map: S.concrete.map, normalMap: S.concrete.normalMap, normalScale: new THREE.Vector2(0.35, 0.35) }), post, 1, 0);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(SHED.x * 2, SHED.z * 2), m); f.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? 3 : 8); }); f.rotation.x = -Math.PI / 2; f.position.y = -0.02; f.receiveShadow = true; K.mirrorHide.push(f); f.userData.dyn = true; g.add(f);
    box(g, paintY, 0, -0.02, SHED.z - 0.2, SHED.x * 2, 0.05, 0.4, { noShadow: true }); box(g, paintY, 0, -0.02, -SHED.z + 0.2, SHED.x * 2, 0.05, 0.4, { noShadow: true });
    const hall = grp(); hall.userData.sub = true; K.halls.push(hall); g.add(hall); const Y = SHED.y;
    [-66, -22, 22, 66].forEach(function (x) {
      if (Math.abs(x) > 60) box(hall, steelD, x, 0, SHED.z, 1.4, Y, 1.4);   // the front is one clear span: the visitor looks in from there
      box(hall, steelD, x, 0, -SHED.z, 1.4, Y, 1.4); box(hall, steelD, x, Y, 0, 1.1, 1.7, SHED.z * 2 + 1.4);
      for (let z = -24; z < 24; z += 8) { strut(hall, steelD, [x, Y + 0.2, z], [x, Y + 3.8, z + 4], 0.3, true); strut(hall, steelD, [x, Y + 3.8, z + 4], [x, Y + 0.2, z + 8], 0.3, true); }
      box(hall, steelD, x, Y + 3.6, 0, 0.8, 0.8, SHED.z * 2 + 1.4);
    });
    [-26, -13, 0, 13, 26].forEach((z) => box(hall, steelD, 0, Y + 4.1, z, SHED.x * 2 + 1.4, 0.6, 0.6));
    const roof = plane(hall, glass, 0, Y + 4.8, 0, SHED.x * 2 + 1, SHED.z * 2 + 1, 0, -Math.PI / 2); roof.userData.noMirror = true;
    for (let x = -44; x <= 45; x += 44) [-10, 12].forEach(function (z) { box(hall, warm, x, Y - 5.2, z, 9, 0.4, 1.3, { noShadow: true }); strut(hall, steelD, [x, Y - 4.8, z], [x, Y + 0.2, z], 0.09); });
    return g;
  };
  K.shed = SHED;
  if (typeof makeConnaissance === 'function') makeConnaissance(K, { B: B, wire: wire, mats: { steelD: steelD, paintW: paintW, paintY: paintY, teal: teal, accent: accent } });   // four views of the connaissance slide (src/45-connaissance.js)
  if (typeof makeDelegation === 'function') makeDelegation(K, B, { steelD: steelD, paintW: paintW, paintY: paintY, cardboard: cardboard, orangeGlow: orangeGlow, screenMat: screenMat, plane: plane, sh: sh });   // the view `dry` of the delegation slide (src/46-delegation.js)

  K.build = function (id) { const m = /^([a-z0-9]+?)(\d*)$/.exec(id), base = B[id] ? id : (m && B[m[1]] ? m[1] : null); return base ? { base: base, make: (accentK) => { const o = B[base](+(m && m[2]) || 0, accentK); return /^(r|h|hl|hw|hs|b|arworker|arview)$/.test(base) ? o : mergeStatic(o); } } : null; };
  K.has = function (id) { return !!K.build(id); };
  return K;
}
