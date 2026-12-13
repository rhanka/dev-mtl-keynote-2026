// The place: an invented industrial quay in the late-November rain, with a Montréal skyline across the river.
// The foreground bridge, silos, containers, crane and barge belong to the invented quay.
const QUAY_X = 124, RIVER_Y = -7;
function makeEnv(post, q) {
  const g = new THREE.Group(), R = rng(2026), upd = [], hideInMirror = [], lampMats = [];
  // ---- ground ----
  const quayMat = reflective(pbr('quay', { roughness: 1, normalScale: 0.55 }), post, 1, 1);
  const land = new THREE.Mesh(new THREE.PlaneGeometry(5200, 6400), new THREE.MeshStandardMaterial({ color: 0x4f5459, roughness: 0.8, envMapIntensity: 0.7 })); land.rotation.x = -Math.PI / 2; land.position.set(QUAY_X - 2600, -0.5, 0); land.receiveShadow = false; land.userData.dyn = true; g.add(land); hideInMirror.push(land);
  const quay = new THREE.Mesh(new THREE.PlaneGeometry(520, 760, 1, 1), quayMat); quay.rotation.x = -Math.PI / 2; quay.position.set(QUAY_X - 260, -0.12, 0); quay.receiveShadow = true;
  quay.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? 46 : 31); }); g.add(quay); hideInMirror.push(quay); quay.userData.dyn = true;
  box(g, pbr('wall', { color: 0x8a8d92, normalScale: 0.75 }), QUAY_X + 0.5, -22, 0, 1.2, 22, 760, { tile: 0.08, noShadow: true });
  box(g, pbr('wall', { color: 0xb9b6ae, normalScale: 0.65 }), QUAY_X - 1.2, -0.12, 0, 2.4, 0.5, 760, { tile: 0.08, noShadow: true });
  // rails set in the quay, bollards
  const steel = pbr('steel', { color: 0x8c9096 }), dark = flat(0x1b1d22, 0.55, 0.6);
  [-52, -46.5].forEach((z) => { box(g, steel, -60, -0.1, z, 360, 0.32, 0.5, { noShadow: true }); });
  [96, 101.5].forEach((x) => { box(g, steel, x, -0.1, 0, 0.5, 0.32, 700, { noShadow: true }); });
  const bol = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.9, 1.3, 2.6, 10), dark, 26), M = new THREE.Matrix4();
  for (let i = 0; i < 26; i++) { M.makeTranslation(QUAY_X - 3.4, 1.2, -330 + i * 27); bol.setMatrixAt(i, M); } bol.castShadow = true; g.add(bol);

  // ---- river ----
  const riverMat = new THREE.ShaderMaterial({ uniforms: Object.assign({ uCam: { value: V3(0, 0, 0) } }, ATM),
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: SKY_GLSL + `varying vec3 vW; uniform vec3 uCam; uniform float uCity;
      void main(){
        vec3 v = normalize(vW - uCam); float dist = length(vW - uCam);
        vec2 p = vW.xz * 0.045, fl = vec2(0.0, uTime * 0.05);
        float amp = 0.5 / (1.0 + dist * 0.0022);
        vec2 gr = vec2(sNoise(p * vec2(1.0, 2.6) + fl * 2.0) - sNoise(p * vec2(1.0, 2.6) + fl * 2.0 + vec2(0.35, 0.0)), sNoise(p.yx * 2.1 - fl) - sNoise(p.yx * 2.1 - fl + vec2(0.35, 0.0)))
                + 0.5 * vec2(sNoise(p * 5.0 + fl * 5.0) - sNoise(p * 5.0 + fl * 5.0 + vec2(0.3, 0.0)), sNoise(p.yx * 6.0 + fl * 3.0) - sNoise(p.yx * 6.0 + fl * 3.0 + vec2(0.3, 0.0)));
        vec3 n = normalize(vec3(gr.x * amp, 1.0, gr.y * amp));
        vec3 r = reflect(v, n); r.y = abs(r.y);
        float fr = 0.03 + 0.97 * pow(1.0 - max(dot(-v, n), 0.0), 5.0);
        vec3 deep = uZen * 0.10 + vec3(0.008, 0.012, 0.016);
        vec3 c = mix(deep, skyColor(r, 0.0), fr);
        c += uSunCol * pow(max(dot(r, uSunDir), 0.0), 180.0) * 5.0 * step(0.0, uSunDir.y + 0.02);       // glitter path
        float bank = smoothstep(330.0, 640.0, vW.x) * smoothstep(1500.0, 300.0, abs(vW.z));
        float st = pow(sNoise(vec2(vW.z * 0.06 + gr.x * 9.0, 3.0)), 5.0) * (0.55 + 0.45 * sNoise(vec2(vW.x * 0.03, vW.z * 0.2 + uTime)));
        c += mix(vec3(1.0, 0.72, 0.4), vec3(0.6, 0.8, 1.0), sNoise(vec2(vW.z * 0.021, 9.0))) * st * bank * uCity * 1.6;   // city lights on the water
        float rl = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(c, vec3(rl) * vec3(0.94, 1.0, 1.05), 0.5 * (1.0 - clamp(rl - 1.0, 0.0, 1.0)));   // grey water of a rainy day, highlights keep their colour
        gl_FragColor = vec4(c, 1.0);
      }` });
  const river = new THREE.Mesh(new THREE.PlaneGeometry(2600, 5200), riverMat); river.rotation.x = -Math.PI / 2; river.position.set(QUAY_X + 1300, RIVER_Y, 0); river.userData.dyn = true; g.add(river); hideInMirror.push(river);
  for (let i = (q === 'low' ? 90 : 260) * 6; i > 0; i--) R();   // keeps the random sequence of the layout below (city, containers) as it was
  const Q = new THREE.Quaternion();

  // ---- far bank: waterfront blocks with the Montréal silhouette behind them ----
  const NB = q === 'low' ? 150 : 330, cityMat = new THREE.ShaderMaterial({ uniforms: ATM,
    vertexShader: 'attribute float aSeed; varying vec3 vP, vN, vS; varying float vSeed; void main(){ vSeed = aSeed; vN = normalize(mat3(instanceMatrix) * normal); vS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vP = position * vS; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uSunDir, uSunCol, uZen, uHor; uniform float uCity; varying vec3 vP, vN, vS; varying float vSeed;
      float h(vec2 p){ p = fract(p * vec2(123.34, 456.21) + vSeed); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      void main(){
        float side = abs(vN.x) > 0.5 ? vP.z : vP.x; vec2 cell = vec2(floor(side / 5.0), floor(vP.y / 6.5)), f = vec2(fract(side / 5.0), fract(vP.y / 6.5));
        float win = step(0.3, f.x) * step(f.x, 0.7) * step(0.35, f.y) * step(f.y, 0.7) * step(abs(vN.y), 0.5);
        float lit = step(0.74 - 0.2 * fract(vSeed * 7.0), h(cell));
        vec3 base = mix(vec3(0.055, 0.06, 0.075), vec3(0.11, 0.105, 0.1), fract(vSeed * 13.0));
        vec3 c = base * (uHor * 0.5 + uZen * 0.6 + uSunCol * max(dot(vN, uSunDir), 0.0) * 1.4 * step(0.0, uSunDir.y));
        c += win * mix(vec3(0.05, 0.07, 0.1) * (uZen + uHor), mix(vec3(1.0, 0.74, 0.42), vec3(0.75, 0.9, 1.0), step(0.7, h(cell + 3.0))) * 1.1 * uCity, lit);
        c += vec3(1.0, 0.2, 0.1) * step(0.5, vN.y) * step(length(vP.xz), 1.2) * step(0.85, fract(vSeed * 3.0)) * 6.0 * uCity;   // roof beacons
        gl_FragColor = vec4(c, 1.0);
      }` });
  const cg = new THREE.BoxGeometry(1, 1, 1); cg.translate(0, 0.5, 0); const seeds = new Float32Array(NB);
  const city = new THREE.InstancedMesh(cg, cityMat, NB);
  for (let i = 0; i < NB; i++) {
    const z = (R() - 0.5) * 2300, core = Math.exp(-Math.pow((z + 120) / 330, 2)), x = 760 + R() * 330, w = 22 + R() * 46, d = 22 + R() * 46;
    const hh = 26 + R() * 60 + core * (70 + R() * 240) * (0.4 + 0.6 * R());
    // Keep the existing waterfront and leave a low foreground in front of the landmark outline.
    const height = lerp(Math.min(hh, 18), hh, smooth((Math.abs(z) - 1000) / 150));
    M.compose(V3(x, RIVER_Y + 6, z), Q.identity(), V3(w, height, d)); city.setMatrixAt(i, M); seeds[i] = R();
  }
  cg.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1)); city.frustumCulled = false; g.add(city);
  // the land side: low warehouses and blocks, far enough to stay a backdrop
  const NL = q === 'low' ? 70 : 150, cg2 = new THREE.BoxGeometry(1, 1, 1), seeds2 = new Float32Array(NL), town = new THREE.InstancedMesh(cg2, cityMat, NL); cg2.translate(0, 0.5, 0);
  for (let i = 0; i < NL; i++) { const side = i % 3, x = side === 0 ? -330 - R() * 900 : -280 + R() * 330, z = side === 0 ? (R() - 0.5) * 2400 : (side === 1 ? 1 : -1) * (470 + R() * 800); M.compose(V3(x, -0.5, z), Q.identity(), V3(40 + R() * 90, 14 + R() * 30 + (R() > 0.85 ? 60 * R() : 0), 40 + R() * 80)); town.setMatrixAt(i, M); seeds2[i] = R(); }
  cg2.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds2, 1)); town.frustumCulled = false; g.add(town);
  box(g, flat(0x15171c, 0.9), 1085, RIVER_Y, 0, 730, 6.5, 3100, { noShadow: true });      // far embankment reaches the skyline
  const skylineMap = new THREE.Texture(DECOR_IMAGES.skyline);
  skylineMap.needsUpdate = true;
  const skylineMat = new THREE.ShaderMaterial({ uniforms: { ...ATM, tSkyline: { value: skylineMap } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tSkyline; uniform vec3 uHor, uFogCol; uniform float uCity; varying vec2 vUv;
      void main() {
        // Alpha carries the silhouette. Red holds the façade windows and the cross.
        vec4 mask = texture2D(tSkyline, vUv);
        if (mask.a < 0.28) discard;
        vec3 body = uHor * 0.088 + uFogCol * 0.065;
        float lamps = smoothstep(0.35, 1.15, uCity);
        vec3 colour = body + vec3(1.0, 0.82, 0.62) * mask.r * lamps * 2.0;
        gl_FragColor = vec4(colour, 1.0);
      }` });
  skylineMat.map = skylineMap; // Released by disposeTree with the other scene textures.
  const skylineWidth = 3030, skylineHeight = skylineWidth * skylineMap.image.height / skylineMap.image.width;
  const skyline = new THREE.Mesh(new THREE.PlaneGeometry(skylineWidth, skylineHeight), skylineMat);
  skyline.rotation.y = -Math.PI / 2;
  skyline.position.set(1420, RIVER_Y - 1 + skylineHeight / 2, 0);
  g.add(skyline);

  // ---- a steel through-truss bridge upstream ----
  const br = new THREE.Group(), bz = -430, bm = flat(0x23303a, 0.6, 0.7); br.position.set(0, 0, bz); g.add(br);
  box(br, bm, 430, 58, 0, 1040, 3, 16, { noShadow: true });
  for (let x = 170; x <= 890; x += 240) box(br, pbr('concrete', { color: 0x6f7378 }), x, RIVER_Y - 4, 0, 14, 66, 22, { noShadow: true });
  [-8, 8].forEach((z) => { box(br, bm, 430, 96, z, 760, 2, 1.6, { noShadow: true }); for (let x = 50; x < 810; x += 40) { strut(br, bm, [x, 61, z], [x + 20, 96, z], 0.9, true); strut(br, bm, [x + 20, 96, z], [x + 40, 61, z], 0.9, true); strut(br, bm, [x + 20, 61, z], [x + 20, 96, z], 0.6, true); } });
  br.traverse((m) => { m.castShadow = false; });
  const beadG = new THREE.SphereGeometry(1.1, 6, 4), beadM = glow(0xffc58a, 3); lampMats.push([beadM, 3]);
  const beads = new THREE.InstancedMesh(beadG, beadM, 40); for (let i = 0; i < 40; i++) { M.makeTranslation(-80 + i * 26, 63.5, bz + (i % 2 ? 7.4 : -7.4)); beads.setMatrixAt(i, M); } g.add(beads);

  // ---- quay furniture ----
  const palette = [0x8c2f24, 0x24506e, 0x2f6b4f, 0x9a7a2c, 0x5a5f66, 0x7a3b1f, 0x1f3a5f], cmats = palette.map((c) => pbr('corrugated', { color: c, roughness: 0.75, metalness: 0.3 }));
  const cgeo = boxGeo(24, 9.6, 9.6, 0.08); // containers: 24 x 9.6 x 9.6 units = about 5.8 m long
  function stack(x, z, ry, n, hgt) { for (let i = 0; i < n; i++) for (let k = 0; k < hgt - (i * 7 % 3 === 0 ? 1 : 0); k++) { const m = new THREE.Mesh(cgeo, cmats[Math.floor(R() * cmats.length)]); const ox = Math.cos(ry) * 0, oz = i * 10.4; m.position.set(x + Math.sin(ry) * oz + ox, 4.8 + k * 9.6, z + Math.cos(ry) * oz); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; g.add(m); } }
  stack(-50, -86, 0, 4, 3); stack(-10, -92, 0, 3, 2); stack(40, -84, 0, 4, 3); stack(-150, -40, Math.PI / 2, 4, 2); stack(-130, 60, 0.2, 3, 2); stack(84, -140, 0.1, 4, 3);
  // silos
  const silo = pbr('concrete', { color: 0xa9a59b });
  for (let i = 0; i < 5; i++) { const sx = -200 + i * 27; cyl(g, silo, sx, 0, -150, 13, 96, 24); }
  box(g, silo, -146, 96, -150, 140, 14, 16);
  // gantry crane on the quay rails
  const cr = new THREE.Group(), cm = flat(0xc4692b, 0.55, 0.5); cr.position.set(98.7, 0, -150); g.add(cr);
  [[-12, -14], [12, -14], [-12, 14], [12, 14]].forEach((p) => { box(cr, cm, p[0], 0, p[1], 2.2, 78, 2.2); });
  box(cr, cm, 0, 78, -14, 28, 3, 3); box(cr, cm, 0, 78, 14, 28, 3, 3); box(cr, cm, 30, 82, 0, 150, 4, 5); box(cr, cm, 0, 86, 0, 10, 26, 8);
  strut(cr, cm, [0, 112, 0], [104, 86, 0], 0.5); strut(cr, cm, [0, 112, 0], [-44, 86, 0], 0.5); box(cr, dark, 60, 74, 0, 8, 8, 7);
  strut(cr, dark, [60, 74, 0], [60, 40, 0], 0.15);
  // moored barge with a few containers: where the deployment ramp sends its boxes
  const bg = new THREE.Group(); bg.userData.dyn = true; bg.position.set(QUAY_X + 15, RIVER_Y, -34); g.add(bg);
  box(bg, flat(0x20262d, 0.5, 0.6), 0, -3, 0, 24, 8.5, 116); box(bg, flat(0x8b2a1f, 0.6, 0.4), 0, 5.5, 0, 24.6, 0.9, 116.6); box(bg, flat(0xd9d6cf, 0.6), 0, 5.5, -48, 16, 13, 12); box(bg, glow(0xffd9a0, 2.2), 0, 13.5, -41.9, 12, 2.6, 0.2, { noShadow: true });
  [[0, 5.5, -22], [0, 5.5, -11], [0, 5.5, 0], [0, 15.1, -16], [0, 5.5, 30]].forEach((p, i) => { const m = new THREE.Mesh(cgeo, cmats[i % cmats.length]); m.position.set(p[0], p[1] + 5.7, p[2]); m.rotation.y = Math.PI / 2; m.scale.set(0.42, 1, 2.2); m.castShadow = m.receiveShadow = true; bg.add(m); });
  upd.push(function (t) { bg.position.y = RIVER_Y + Math.sin(t * 0.5) * 0.25; bg.rotation.z = Math.sin(t * 0.37) * 0.006; });
  // lamp posts along the quay and around the building
  const headM = glow(0xffd2a1, 3); lampMats.push([headM, 6]);
  const posts = [[112, -100], [112, -40], [112, 20], [112, 150], [112, 210], [-80, 40], [-24, 74], [52, 74], [-90, -40], [60, -44]], lights = [];
  posts.forEach(function (p, i) {
    cyl(g, dark, p[0], 0, p[1], 0.45, 30, 8, { rt: 0.3 }); const dx = p[0] > 100 ? -1 : 0, dz = p[0] > 100 ? 0 : (p[1] > 0 ? -1 : 1);
    strut(g, dark, [p[0], 29.6, p[1]], [p[0] + dx * 6, 30.6, p[1] + dz * 6], 0.28); const h = box(g, headM, p[0] + dx * 6, 29.9, p[1] + dz * 6, 2.6, 0.5, 1.2, { noShadow: true }); h.rotation.y = dz ? Math.PI / 2 : 0;
    if (i === 2 || i === 6 || i === 7 || (q !== 'low' && (i === 1 || i === 5))) { const s = new THREE.SpotLight(0xffc890, 0, 150, 1.05, 0.7, 1.4); s.position.set(p[0] + dx * 6, 29.5, p[1] + dz * 6); s.target.position.set(p[0] + dx * 9, 0, p[1] + dz * 9); g.add(s, s.target); lights.push(s); }
  });
  // Light rain: thin streaks in a volume wrapped around the camera, falling slightly aslant. One quad per drop,
  // stretched along the fall, two soft pixels wide at least. It does not rain under the factory roof: drops inside
  // the building volume are dropped, and so are the ones between a nearby camera and the open side of the hall;
  // seen from inside, the rain above the glass roof is kept faint. The volume is the building on screen: the
  // factory, or the open shed of the other views of the factory slide (update(..., shell)).
  const NR = QUALITY[q].rain, seed = new Float32Array(NR * 12), corner = new Float32Array(NR * 8), ridx = new Uint16Array(NR * 6);
  for (let i = 0; i < NR; i++) { const x = R(), y = R(), z = R(); for (let k = 0; k < 4; k++) { seed.set([x, y, z], i * 12 + k * 3); corner.set([k % 2 ? 1 : -1, k < 2 ? 0 : 1], i * 8 + k * 2); } ridx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6); }
  const rgeo = new THREE.BufferGeometry(); rgeo.setAttribute('position', new THREE.BufferAttribute(seed, 3)); rgeo.setAttribute('aC', new THREE.BufferAttribute(corner, 2)); rgeo.setIndex(new THREE.BufferAttribute(ridx, 1));
  const rainMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime: ATM.uTime, uCam: { value: V3(0, 0, 0) }, uCol: { value: col(1, 1, 1) }, uSunDir: ATM.uSunDir, uK: { value: 0.4 }, uH: { value: 1080 }, uShelter: { value: 0 }, uInside: { value: 0 }, uB0: { value: V3(-65.2, -2, -25.2) }, uB1: { value: V3(65.2, 29.6, 25.2) }, uH0: { value: V3(-22, -2, -25.2) }, uH1: { value: V3(65.2, 27, 25.2) }, uSaw: { value: 1 } },
    vertexShader: `uniform float uTime, uH, uK, uShelter, uInside, uSaw; uniform vec3 uCam, uSunDir, uB0, uB1, uH0, uH1; attribute vec2 aC; varying vec3 vA;
      const vec3 VOL = vec3(150.0, 90.0, 150.0), FALL = vec3(0.16, -1.0, 0.07);               // FALL: metres sideways per metre down
      // 1 when the box lies behind a drop at distance dd along the ray
      float behind(vec3 b0, vec3 b1, vec3 ro, vec3 rd, float dd){ vec3 t0 = (b0 - ro) / rd, t1 = (b1 - ro) / rd, tl = min(t0, t1), th = max(t0, t1); float tn = max(tl.x, max(tl.y, tl.z)), tf = min(th.x, min(th.y, th.z)); return step(tn, tf) * step(dd, tn); }
      void main(){
        vec3 s = position; float sp = 30.0 + 16.0 * fract(s.x * 91.7), len = 1.2 + 1.3 * fract(s.z * 57.3);
        vec3 c = uCam + vec3(0.0, 24.0, 0.0);                                                 // more of the volume above the eye than below the ground
        vec3 w = (fract(s + FALL * (uTime * sp) / VOL - c / VOL) - 0.5) * VOL + c;          // the head of the drop
        vec3 dir = normalize(FALL), pw = w - dir * len * aC.y;
        vec4 mv = viewMatrix * vec4(pw, 1.0); float d = max(-mv.z, 0.01);
        float px = 2.0 * d / (uH * projectionMatrix[1][1]), hw = max(0.006, px);             // never thinner than two pixels, soft across: no broken lines
        vec3 side = normalize(cross((viewMatrix * vec4(dir, 0.0)).xyz, mv.xyz)); mv.xyz += side * aC.x * hw;
        float roof = uSaw > 0.5 ? (w.x < uH0.x ? uB1.y - 7.0 * fract((w.x + 64.0) / 14.0) : uH1.y) : uB1.y;   // saw-tooth roof of the block and glass roof of the hall, or the flat roof of the shed
        float over = step(uB0.x, w.x) * step(w.x, uB1.x) * step(uB0.z, w.z) * step(w.z, uB1.z), indoors = over * step(w.y, roof);
        vec3 rd = w - uCam; float dd = length(rd); rd = rd / dd; rd += step(abs(rd), vec3(1e-4)) * 2e-4;
        float cover = max(behind(uH0, uH1, uCam, rd, dd) * uShelter, 0.8 * over * uInside);   // the hall seen from close by, the sky through its glass roof
        float a = step(fract(s.x * 37.3), uK) * (1.0 - indoors) * (1.0 - cover) * smoothstep(3.0, 12.0, d) * smoothstep(140.0, 60.0, d) * min(1.0, 0.045 / hw);
        float fwd = pow(max(dot(normalize(pw - uCam), uSunDir), 0.0), 8.0) * step(0.0, uSunDir.y);   // drops light up against the low sun
        vA = vec3(aC.x, aC.y, a * (1.0 + 2.2 * fwd));
        gl_Position = a > 0.003 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: 'uniform vec3 uCol; varying vec3 vA; void main(){ float a = vA.z * (1.0 - abs(vA.x)) * 4.0 * vA.y * (1.0 - vA.y); if (a < 0.004) discard; gl_FragColor = vec4(uCol * a, a); }' });
  const rain = new THREE.Mesh(rgeo, rainMat); rain.frustumCulled = false; rain.renderOrder = 5; rain.userData.dyn = true; g.add(rain); hideInMirror.push(rain);
  const HALL = new THREE.Box3(V3(-22, -2, -25.2), V3(65.2, 27, 25.2)), BUILDING = new THREE.Box3(V3(-65.2, -2, -25.2), V3(65.2, 29.6, 25.2));

  const FACTORY_SHELL = { b0: [-65.2, -2, -25.2], b1: [65.2, 29.6, 25.2], h0: [-22, -2, -25.2], h1: [65.2, 27, 25.2], saw: 1 }; let curShell = null;
  mergeStatic(bg); mergeStatic(g);
  return { group: g, hideInMirror: hideInMirror, river: river,
    update: function (t, camera, day, h, rainK, shell) {   // shell: { b0, b1 (whole roofed volume), h0, h1 (its open part), saw } or nothing: the factory
      if (shell !== curShell) { curShell = shell; const sh = shell || FACTORY_SHELL; rainMat.uniforms.uB0.value.fromArray(sh.b0); rainMat.uniforms.uB1.value.fromArray(sh.b1); rainMat.uniforms.uH0.value.fromArray(sh.h0); rainMat.uniforms.uH1.value.fromArray(sh.h1); rainMat.uniforms.uSaw.value = sh.saw ? 1 : 0; HALL.min.fromArray(sh.h0); HALL.max.fromArray(sh.h1); BUILDING.min.fromArray(sh.b0); BUILDING.max.fromArray(sh.b1); }
      upd.forEach((f) => f(t)); riverMat.uniforms.uCam.value.copy(camera.position); const u = rainMat.uniforms; u.uCam.value.copy(camera.position); u.uH.value = h;
      u.uK.value = day.rain * rainK; u.uShelter.value = 1 - smooth((HALL.distanceToPoint(camera.position) - 35) / 40);   // far away, rain in front of the building is right
      u.uInside.value = 1 - smooth(BUILDING.distanceToPoint(camera.position) / 6);
      u.uCol.value.setRGB(0.5 + day.sun[0] * day.sunK * 0.3 + day.lamps * 0.25, 0.5 + day.sun[1] * day.sunK * 0.3 + day.lamps * 0.22, 0.55 + day.sun[2] * day.sunK * 0.3 + day.lamps * 0.2).multiplyScalar(0.55);
      lampMats.forEach((l) => { l[0].emissiveIntensity = l[1] * day.lamps; }); lights.forEach((s) => { s.intensity = 2600 * Math.max(0, day.lamps - 0.25); });
    } };
}
