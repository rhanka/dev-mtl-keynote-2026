// Five chapters of the `connaissance` slide as real scenes instead of the LED wall (owner decision, 2026-11-23):
//   scen    two scenarios side by side, under the shed, laid out as drawn: white collars behind, blue collars in front, the aircraft they
//           build on the floor in rows; the people who work with an AI agent wear orange and have their agent (the slide's
//           four-point star) beside them; a removed position is a pale outline with the agent's badge in it.
//   scenb   the same place: scenario A goes, B slides to the middle (the same parts, at another place: they glide).
//   robots  step 2, still B alone in the middle: humanoid robots (src/42-robots.js) at a line between the people and
//           the aircraft, in the number the slide draws; more blue collars in orange, a third row of aircraft.
//   onto    the ontology of the aircraft world, in the hall where the aircraft are built (not over the software
//           factory, which has a graph of its own): a wire graph hanging over the line, the slide's concepts and
//           edges, each node with its name. `layers` is the same place with the layers added around that graph.
//   layers  the product: a simplified airliner (KN.product, dimensions in metres, generic names) over three stations
//           (pre-assembly, final assembly where the wing is joined, tests and delivery), the wing in orange. Over the
//           line hangs the slide's drawing: the ontology (the same concepts and edges as `onto`) in the middle, the
//           processes on its left, the applications (PLM, ERP, MES) over their data on its right, pale dashed links
//           from each layer to a concept, and the dashed orange thread wing -> sub-assembly -> PLM -> ERP -> MES.
// Everything counted or named here is read from the slide at build time (tools/extract-connaissance.mjs -> KN):
// words FR/EN, who has an agent, which positions go, how many robots and aircraft, the ontology, the stops.
// Each scene is a view of LAYOUT like the views of the factory slide (parts, camera, stops), with `slide` naming the
// chapter of the deck it replaces; src/80-main.js needs nothing more to show it, glide to it and guide its camera.
function makeConnaissance(K, X) {
  if (typeof KN === 'undefined' || !KN || !KN.product) return;
  const B = X.B, M = X.mats, T = KN.terms, grp = () => new THREE.Group(), ORANGE = [0.91, 0.455, 0.196];
  const lang = () => ((document.documentElement.lang || 'fr').slice(0, 2) === 'en' ? 'en' : 'fr');
  const term = (k) => (L) => T[k][L] || T[k].fr, lineOf = (k, n) => (L) => (T[k][L] || T[k].fr).split('\n')[n];
  const colored = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74 }), paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.12, side: THREE.DoubleSide }),
    ghostMat = new THREE.MeshStandardMaterial({ color: 0xb9c8e6, roughness: 0.6, transparent: true, opacity: 0.34, depthWrite: false, emissive: 0x6f8fd0, emissiveIntensity: 0.3 }),
    star = glow(ACCENT, 2.6), thread = glow(ACCENT, 2.4), ringMat = glow(0xcfefff, 1.4);
  const dyn = (m) => { m.userData.dyn = true; return m; }, sh = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
  function tint(ge, c) { const n = ge.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { a[k * 3] = c[0]; a[k * 3 + 1] = c[1]; a[k * 3 + 2] = c[2]; } ge.setAttribute('color', new THREE.BufferAttribute(a, 3)); return ge; }
  function merged(list) { const l2 = list.map((p) => { const n = p.index ? p.toNonIndexed() : p; if (n.attributes.uv) n.deleteAttribute('uv'); if (!n.attributes.normal) n.computeVertexNormals(); return n; }), ge = BGU.mergeGeometries(l2); list.forEach((p) => p.dispose()); l2.forEach((p) => p.dispose()); return ge; }

  // ---------- text in the scene: a small sign that faces the camera, in the language of the deck ----------
  // lines: [{ t: (lang) => text, s: size, c: colour }]; o: { h: height of a line of size 1 in units, pill, accent, dash, edge, fixed }
  const tags = [], tq = new THREE.Quaternion(), tm = new THREE.Matrix4(); let tagLang = '';
  function tag(root, parent, x, y, z, lines, o) {
    o = o || {}; const cv = document.createElement('canvas'), cx = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, toneMapped: false, side: THREE.DoubleSide })); m.position.set(x, y, z); m.renderOrder = 6;   // it writes its depth: the depth of field treats it as a thing of the scene, not as the sky behind it
    m.userData.dyn = true; parent.add(m);
    const tg = { root: root, m: m, fixed: !!o.fixed, draw: function (L) {
      const F = 60, padX = o.pill ? 34 : 26, padY = 14, txt = lines.map((l) => l.t(L)), font = (l) => (l.w || 620) + ' ' + Math.round(F * (l.s || 1)) + 'px ' + FONT; let w = 0, h = padY * 2;
      lines.forEach((l, i) => { cx.font = font(l); w = Math.max(w, cx.measureText(txt[i]).width); h += F * (l.s || 1) * 1.24; });
      cv.width = Math.ceil(w + padX * 2 + 8); cv.height = Math.ceil(h); const W = cv.width, H = cv.height, col = o.accent ? '#e87432' : 'rgba(255,255,255,.88)';
      cx.clearRect(0, 0, W, H); cx.fillStyle = 'rgba(8,10,22,.74)';
      if (o.pill) { const r = H / 2 - 3; cx.beginPath(); cx.roundRect(3, 3, W - 6, H - 6, r); cx.fill(); cx.lineWidth = 5; cx.strokeStyle = col; if (o.dash) cx.setLineDash([16, 10]); cx.stroke(); cx.setLineDash([]); }
      else { cx.fillRect(0, 0, W, H); cx.fillStyle = col; cx.fillRect(0, 0, 7, H); }
      let y0 = padY; cx.textBaseline = 'middle'; cx.textAlign = o.pill ? 'center' : 'left';
      lines.forEach((l, i) => { const lh = F * (l.s || 1) * 1.24; cx.font = font(l); cx.fillStyle = l.c || (o.accent ? '#ffd9c2' : '#ffffff'); cx.fillText(txt[i], o.pill ? W / 2 : padX, y0 + lh / 2 + 2); y0 += lh; });
      const k = (o.h || 1.6) / (F * 1.24); m.scale.set(W * k, H * k, 1); if (o.edge) m.position.x = x + o.edge * W * k / 2; tex.needsUpdate = true;   // edge: -1 / 1, the sign ends / starts at x
    } };
    tags.push(tg); return m;
  }
  K.anim.push(function () {
    const L = lang(), redraw = L !== tagLang; tagLang = L;
    for (let i = 0; i < tags.length; i++) { const tg = tags[i]; if (redraw || !tg.done) { tg.draw(L); tg.done = true; } if (!tg.root.visible || tg.fixed || !K.camQuat) continue; tg.m.parent.updateWorldMatrix(true, false); tg.m.quaternion.copy(K.camQuat).premultiply(tq.setFromRotationMatrix(tm.extractRotation(tg.m.parent.matrixWorld)).invert()); }   // parallel to the picture: no slant at the sides
  });

  // ---------- figures: plain people, white collars (suit, shirt, tie) and blue collars (overalls, helmet) ----------
  // The scene is laid out on the slide's drawing (KN.draw, read from scene.js: people sp px apart, the blue collars row2 px
  // under the white collars, the robots and the aircraft lower still; the slide's camera of these views), seen
  // from DRAW.el degrees above: what is lower in the drawing stands nearer. So the drawing and the scene can be laid
  // one over the other when the picture goes from one to the other (the dive, src/80-main.js).
  // White collars behind, on a step; blue collars in front of them; then the robots' line; then the aircraft, on the floor.
  const DRAW = { el: 38, px: 22.9 }, ZW = -14, RW = 3, fz = (dy) => ZW + (dy / DRAW.px - RW * Math.cos(DRAW.el * Math.PI / 180)) / Math.sin(DRAW.el * Math.PI / 180);   // fz: where on the floor a thing drawn dy px under the feet of the white collars stands
  const DW = KN.draw, Y0 = DW.ga[1], SPX = DW.sp / DRAW.px, ZB = fz(DW.row2), RB = 0, RR = 0.6, slot = (i) => [(i % 10 - 4.5) * SPX, i < 10 ? ZW : ZB, i < 10 ? RW : RB], isW = (i) => i < 10;
  function figure(list, at, blue, hot, seed) {
    const r = rng(101 + seed * 13), skins = [[0.78, 0.6, 0.48], [0.55, 0.4, 0.3], [0.9, 0.74, 0.62], [0.4, 0.28, 0.2]], sk = skins[Math.floor(r() * skins.length)];
    const body = hot ? ORANGE : blue ? [0.15, 0.27, 0.47] : [0.1, 0.115, 0.2], legs = hot ? [0.74, 0.35, 0.14] : blue ? [0.13, 0.22, 0.4] : [0.08, 0.09, 0.16], collar = blue ? [0.33, 0.6, 0.98] : [0.96, 0.96, 0.94];
    const put = (ge, c) => { ge.translate(at[0], at[2], at[1]); list.push(tint(ge, c)); };
    function cap(a, b, rad, c, sx) { const A = V3(a[0], a[1], a[2]), Bv = V3(b[0], b[1], b[2]), ge = new THREE.CapsuleGeometry(rad, A.distanceTo(Bv), 3, 8); if (sx) ge.scale(sx[0], 1, sx[1]); ge.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), Bv.clone().sub(A).normalize())); ge.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); put(ge, c); }
    const top = 5.6, headY = top + 1.05;
    cap([-0.5, 3.3, 0], [-0.5, 0.4, 0], 0.42, legs); cap([0.5, 3.3, 0], [0.5, 0.4, 0], 0.42, legs); cap([0, 3.7, 0], [0, top - 0.35, 0], 0.82, body, [1.15, 0.72]);
    [-1, 1].forEach(function (sd) { cap([sd * 1.2, top - 0.3, 0], [sd * 1.42, 3.3, 0.15], 0.3, body); const hg = new THREE.SphereGeometry(0.3, 8, 6); hg.translate(sd * 1.42, 3.3, 0.15); put(hg, sk); });
    cap([0, top, 0], [0, top + 0.5, 0], 0.26, sk);
    const cl = new THREE.TorusGeometry(0.36, 0.17, 6, 14); cl.rotateX(Math.PI / 2); cl.translate(0, top + 0.12, 0.02); put(cl, collar);
    if (!blue) { const shirt = new THREE.CylinderGeometry(0.62, 0.62, 0.12, 3); shirt.rotateX(Math.PI / 2); shirt.scale(1, 1.25, 1); shirt.translate(0, top - 0.55, 0.57); put(shirt, collar); const tie = new THREE.BoxGeometry(0.17, 0.95, 0.1); tie.translate(0, top - 0.72, 0.66); put(tie, hot ? [0.5, 0.2, 0.06] : [0.05, 0.06, 0.12]); }
    else { const bib = new THREE.BoxGeometry(1.2, 0.16, 0.12); bib.translate(0, top - 1.0, 0.58); put(bib, collar); }
    const head = new THREE.SphereGeometry(0.62, 14, 10); head.scale(0.9, 1.08, 1); head.translate(0, headY, 0.03); put(head, sk);
    if (blue) { const hat = hot ? [0.95, 0.95, 0.93] : [0.92, 0.72, 0.14], helm = new THREE.SphereGeometry(0.72, 14, 8, 0, TAU, 0, Math.PI * 0.5); helm.translate(0, headY + 0.12, 0); put(helm, hat); const brim = new THREE.CylinderGeometry(0.5, 0.5, 0.07, 10); brim.translate(0, headY + 0.16, 0.55); put(brim, hat); }
    else { const hair = new THREE.SphereGeometry(0.66, 12, 6, 0, TAU, 0, Math.PI * 0.42); hair.translate(0, headY + 0.1, -0.06); put(hair, [[0.1, 0.08, 0.07], [0.3, 0.2, 0.12], [0.45, 0.43, 0.4], [0.05, 0.05, 0.06]][Math.floor(r() * 4)]); }
  }
  // the agent of the slide: its four-point star, here two crossed blades so that it reads from any side
  function starGeo(rad) { const s = new THREE.Shape(), q = rad * 0.26; [[0, rad], [q, q], [rad, 0], [q, -q], [0, -rad], [-q, -q], [-rad, 0], [-q, q]].forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]))); const a = new THREE.ExtrudeGeometry(s, { depth: rad * 0.16, bevelEnabled: false }); a.translate(0, 0, -rad * 0.08); const b = a.clone(); b.rotateY(Math.PI / 2); return [a, b]; }
  // people(idx, hot): the people of those positions; with their agents when they have one
  function people(idx, hot) {
    return function () {
      const g = grp(), list = []; idx.forEach((i) => figure(list, slot(i), !isW(i), hot, i));
      if (list.length) g.add(dyn(sh(new THREE.Mesh(merged(list), colored))));
      if (hot && idx.length) { const sl = []; idx.forEach((i) => { const s = slot(i); starGeo(0.82).forEach((ge) => { ge.translate(s[0] + 1.75, s[2] + 8.5, s[1]); sl.push(ge); }); }); const m = dyn(new THREE.Mesh(merged(sl), star)); g.add(m); K.anim.push(function (t) { if (g.visible) m.position.y = Math.sin(t * 1.5 + idx[0]) * 0.16; }); }
      return g;
    };
  }
  // a removed position: the same figure as a pale outline, the agent's badge (ring and star) where the chest was
  function ghosts(idx) {
    return function () {
      const g = grp(), list = [], rl = [], sl = [];
      idx.forEach(function (i) { const s = slot(i); figure(list, s, !isW(i), false, i); const ring = new THREE.TorusGeometry(1.0, 0.09, 6, 22); ring.translate(s[0], s[2] + 4.7, s[1] + 0.75); rl.push(ring); const st = starGeo(0.66)[0]; st.translate(s[0], s[2] + 4.7, s[1] + 0.75); sl.push(st); });
      if (!list.length) return g; const body = merged(list); body.deleteAttribute('color'); const m = dyn(new THREE.Mesh(body, ghostMat)); m.renderOrder = 3; g.add(m);
      g.add(dyn(new THREE.Mesh(merged(rl), ringMat))); g.add(dyn(new THREE.Mesh(merged(sl), star)));
      return g;
    };
  }

  // ---------- the product: a simplified airliner from its published overall dimensions (KN.product, metres) ----------
  // Model axes: x aft from the nose, y to the right, z up. Scene: nose towards -x, y up, the right wing towards +z.
  const P = KN.product, AIRC = { fus: [0.93, 0.93, 0.9], wing: [0.72, 0.75, 0.79], eng: [0.5, 0.53, 0.58], dark: [0.07, 0.075, 0.09], box: [0.6, 0.62, 0.66] };
  function airGeo(ids, sc, o) {
    o = o || {}; const n = o.seg || 20, out = [];
    function soup(c) {
      const pos = [], tri = (a, b, cc, h) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = cc[0] - a[0], vy = cc[1] - a[1], vz = cc[2] - a[2], d = (uy * vz - uz * vy) * h[0] + (uz * vx - ux * vz) * h[1] + (ux * vy - uy * vx) * h[2]; (d < 0 ? [a, cc, b] : [a, b, cc]).forEach((p) => pos.push(p[0], p[1], p[2])); };
      const mid = (r) => { const m = [0, 0, 0]; r.forEach((p) => { m[0] += p[0] / r.length; m[1] += p[1] / r.length; m[2] += p[2] / r.length; }); return m; }, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
      return { loft: function (rings, capA, capB) { // skin between consecutive rings of points, facing away from the line of their centres
        const cs = rings.map(mid);
        for (let i = 0; i + 1 < rings.length; i++) { const r0 = rings[i], r1 = rings[i + 1], m = r0.length, cm = [(cs[i][0] + cs[i + 1][0]) / 2, (cs[i][1] + cs[i + 1][1]) / 2, (cs[i][2] + cs[i + 1][2]) / 2]; for (let j = 0; j < m; j++) { const a = r0[j], b = r0[(j + 1) % m], c2 = r1[(j + 1) % m], d = r1[j], h = sub(mid([a, b, c2, d]), cm); tri(a, b, c2, h); tri(a, c2, d, h); } }
        [[capA, 0, 1], [capB, rings.length - 1, rings.length - 2]].forEach(function (q) { if (!q[0]) return; const r0 = rings[q[1]], h = sub(cs[q[1]], cs[q[2]]); for (let j = 0; j < r0.length; j++) tri(cs[q[1]], r0[j], r0[(j + 1) % r0.length], h); });
      }, done: function (crease) {   // to the scene's axes (a mirror: the winding is turned back), then creased normals
        const p2 = new Float32Array(pos.length); for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) { const s = i + [0, 2, 1][k] * 3, d = i + k * 3; p2[d] = (pos[s] - P.length / 2) * sc; p2[d + 1] = pos[s + 2] * sc; p2[d + 2] = pos[s + 1] * sc; }
        let ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(p2, 3)); const cg = BGU.toCreasedNormals(ge, crease || 0.7); ge.dispose(); out.push(tint(cg, c));
      } };
    }
    // a lifting surface: sections of a six-point profile between the leading and the trailing edge of its planform
    function surface(S, poly, y0, z0, y1, z1, ratio, sign, flat) {
      const at = (y) => { let lo = 1e9, hi = -1e9; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if ((a[1] - y) * (b[1] - y) > 0) continue; const x = Math.abs(b[1] - a[1]) < 1e-9 ? [a[0], b[0]] : [a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])]; x.forEach((v) => { lo = Math.min(lo, v); hi = Math.max(hi, v); }); } return [lo, hi]; };
      const ys = poly.map((p) => p[1]).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b), rings = ys.map(function (y) { const e = at(y), ch = e[1] - e[0], t = Math.max(0.05, ch * ratio) / 2, z = z0 + (z1 - z0) * (y - y0) / (y1 - y0), q = (u, k) => (flat ? [e[0] + ch * u, k * t, y] : [e[0] + ch * u, sign * y, z + k * t]);
        return [q(0, 0), q(0.22, 1), q(0.62, 0.72), q(1, 0), q(0.62, -0.72), q(0.22, -1)]; });
      S.loft(rings, true, true);
    }
    ids.forEach(function (id) {
      const A = P.asm[id]; if (!A) return; const g = A.g, dx = o.dx && o.dx[id] ? o.dx[id] : 0, sx = (r) => r.map((p) => [p[0] + dx, p[1], p[2]]);
      if (g.primitive === 'loft') { const S = soup(AIRC.fus), rings = g.rings.map(function (q) { const zc = (q[2] + q[3]) / 2, rz = (q[3] - q[2]) / 2, r = []; for (let j = 0; j < n; j++) { const a = j / n * TAU; r.push([q[0] + dx, Math.cos(a) * q[1], zc + Math.sin(a) * rz]); } return r; }); S.loft(rings, o.caps, o.caps); S.done(1.0); }
      else if (g.primitive === 'extrudedPlanform') { const S = soup(id === P.thread && o.accent ? ORANGE : id === 'wing' ? AIRC.wing : AIRC.fus), ys = g.planform.map((p) => p[1]), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
        [1, -1].forEach(function (sg) { surface(S, g.planform, y0, g.zRoot, y1, g.zTip, g.thicknessRatio, sg); if (g.winglet) { const wy = g.winglet.map((p) => p[1]); surface(S, g.winglet, Math.min.apply(null, wy), g.zTip, Math.max.apply(null, wy), g.zWingletTop, 0.06, sg); } }); S.done(0.5); }
      else if (g.primitive === 'extrudedProfile') { const S = soup(AIRC.fus), zs = g.profile.map((p) => p[1]); surface(S, g.profile.map((p) => [p[0], p[1]]), 0, 0, 1, 0, g.thickness / 4, 1, true);
        S.done(0.5); }   // flat: the sections are levels of z, the thickness is along y
      else if (g.primitive === 'revolved') { [1, -1].forEach(function (sg) { const S = soup(AIRC.eng), ay = g.axis.y * sg, rings = g.profile.map(function (q) { const r = []; for (let j = 0; j < 14; j++) { const a = j / 14 * TAU; r.push([q[0] + dx, ay + Math.cos(a) * q[1], g.axis.z + Math.sin(a) * q[1]]); } return r; }); S.loft(rings, false, true); S.done(1.0);
          const F = soup(AIRC.dark), f = g.fanDiameter / 2, x0 = g.profile[0][0] + dx + 0.12, fr = []; for (let j = 0; j < 14; j++) { const a = j / 14 * TAU; fr.push([x0, ay + Math.cos(a) * f, g.axis.z + Math.sin(a) * f]); } F.loft([fr, fr.map((p) => [p[0] - 0.02, ay, g.axis.z])], false, false); F.done(1.0);
          if (g.pylon) { const Y = soup(AIRC.eng), top = g.axis.z + 1.55, x1 = g.pylon.x[0] + dx, x2 = g.pylon.x[1] + dx, sec = (x, zt) => [[x, ay - 0.14, g.axis.z + 0.6], [x, ay + 0.14, g.axis.z + 0.6], [x, ay + 0.14, zt], [x, ay - 0.14, zt]]; Y.loft([sec(x1, g.axis.z + 1.0), sec((x1 + x2) / 2, top), sec(x2, top)], true, true); Y.done(0.5); } }); }
      else if (g.primitive === 'wheels') { const W = soup(AIRC.dark), L = soup(AIRC.box), wheel = (x, y, r) => { const a = [], b = []; for (let j = 0; j < 12; j++) { const t = j / 12 * TAU; a.push([x + Math.cos(t) * r, y - 0.16, r + Math.sin(t) * r]); b.push([x + Math.cos(t) * r, y + 0.16, r + Math.sin(t) * r]); } W.loft([a, b], true, true); }, leg = (x, y, r, zt) => L.loft([[[x - 0.1, y - 0.1, r], [x + 0.1, y - 0.1, r], [x + 0.1, y + 0.1, r], [x - 0.1, y + 0.1, r]], [[x - 0.1, y - 0.1, zt], [x + 0.1, y - 0.1, zt], [x + 0.1, y + 0.1, zt], [x - 0.1, y + 0.1, zt]]], false, false);
        [-0.22, 0.22].forEach((d) => wheel(g.nose.x, d, g.nose.wheelRadius)); leg(g.nose.x, 0, g.nose.wheelRadius, 2.5);
        [1, -1].forEach((sg) => { [-0.5, 0.5].forEach((d) => wheel(g.main.x, sg * (g.main.y + d * g.main.wheelSpacing), g.main.wheelRadius)); leg(g.main.x, sg * g.main.y, g.main.wheelRadius, 3.0); }); W.done(0.9); L.done(0.5); }
      else if (g.primitive === 'box') { const S = soup(AIRC.box), sec = (x) => [[x, g.y[0], g.z[0]], [x, g.y[1], g.z[0]], [x, g.y[1], g.z[1]], [x, g.y[0], g.z[1]]]; S.loft([sec(g.x[0] + dx), sec(g.x[1] + dx)], true, true); S.done(0.5); }
    });
    return BGU.mergeGeometries(out.map((ge) => { const q = ge.index ? ge.toNonIndexed() : ge; Object.keys(q.attributes).forEach((k) => { if (k !== 'position' && k !== 'normal' && k !== 'color') q.deleteAttribute(k); }); return q; }));
  }
  const SECTIONS = Object.keys(P.asm).filter((k) => P.asm[k].g.primitive === 'loft'), ALL = Object.keys(P.asm);
  // a row of small aircraft on the floor, nose to the right as the slide draws them; hot: a row that the other scenario
  // does not have, or that has just come (orange, so that "more aircraft" is seen)
  let miniGeo = null; const paintHot = paint.clone(); paintHot.color.setRGB(1, 0.56, 0.3); paintHot.emissive = new THREE.Color(0xe87432); paintHot.emissiveIntensity = 0.28;
  function fleet(hot) { return function () {
    const g = grp(), n = KN.scen.perRow; if (!miniGeo) { miniGeo = airGeo(ALL.filter((k) => k !== 'cwb'), 6.2 / P.length, { seg: 12 }); miniGeo.rotateY(Math.PI); }
    const m = new THREE.InstancedMesh(miniGeo, hot ? paintHot : paint, n), d = new THREE.Object3D(); for (let i = 0; i < n; i++) { d.position.set((i - (n - 1) / 2) * 172 / DRAW.px, 0, 0); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; g.add(m);
    return g;
  }; }
  // how many aircraft a scenario builds: a sign at its rows (the slide draws the rows, it does not count them)
  const counter = (rows, hot) => function () { const g = grp(); tag(g, g, 0, 1.9, 0, [{ t: (L) => rows * KN.scen.perRow + (L === 'en' ? ' aircraft' : ' avions'), w: 700 }], { h: 2.3, pill: true, accent: hot }); return g; };

  // ======================= scen / robots =======================
  const SC = KN.scen, every = []; for (let i = 0; i < 20; i++) every.push(i);
  const hot = (i) => SC.AIW.indexOf(i) >= 0 || SC.AIB.indexOf(i) >= 0, keep = every.filter((i) => SC.GONE1.indexOf(i) < 0 && SC.GONE2.indexOf(i) < 0);
  // the slide's own parts (same sets, see slides/connaissance/src/scene.js); a set drawn in ink or in accent is two parts here
  const SETS = { pBw: SC.AIW, pBb: SC.AIB, pBp: every.filter((i) => !hot(i)), pAw: keep.filter((i) => isW(i) && hot(i)), pAb: keep.filter((i) => !isW(i) && hot(i)), pAp: keep.filter((i) => !hot(i)), pAstep: SC.GONE2, pAghost: SC.GONE1, pAghost2: SC.GONE2 };
  Object.keys(SETS).forEach(function (k) { if (/ghost/.test(k)) B['kn' + k] = ghosts(SETS[k]); else { B['kn' + k + '0'] = people(SETS[k], false); B['kn' + k + '1'] = people(SETS[k], true); } });
  B.knplA = B.knplB1 = fleet(false); B.knplB2 = B.knplB3 = fleet(true); B.knCntA = counter(1, false); B.knCntB = counter(2, true); B.knCntB3 = counter(3, true);
  // the robots of step 2: at their line, in front of the blue collars; tall and small ones in turn
  const robotsRow = function (side) { return function () {
    const g = grp(), n = SC.robots, sp = 4.4, bots = [], w = (n - 1) * sp + 5;
    sh(box(g, M.steelD, 0, 0, -0.4, w + 2, RR - 0.25, 3.4)); sh(box(g, M.paintW, 0, RR - 0.25, -0.4, w + 2.4, 0.25, 3.8)); box(g, M.teal, 0, RR, 1.35, w + 2.4, 0.05, 0.3, { noShadow: true });   // a low plinth and its line: the first row of aircraft stands just in front (38 px lower in the drawing)
    K.anim.push(function () { const v = g.visible; for (let i = 0; i < bots.length; i++) bots[i].visible = v; });   // before the robots' own cycle: a robot of a hidden part does nothing
    for (let i = 0; i < n; i++) { const r = B.r(40 + side * 10 + i); r.position.set((i - (n - 1) / 2) * sp, RR, -0.4); r.userData.gap = 2.0; r.userData.ps = i % 3 === 1 ? 0.8 : 1; r.userData.dyn = true; r.visible = false; g.add(r); bots.push(r); }
    return g;
  }; };
  B.knrbA = robotsRow(0); B.knrbB = robotsRow(1);
  B.knRbTag = function () { const g = grp(); tag(g, g, 16.6, RR + 5.2, 2, [{ t: term('p.robots') }], { h: 1.45, edge: 1 }); return g; };   // at the right end of the line, as the slide writes it
  const HZ = ZW - 2, HY = 15.5, FZ = 21;   // the heads stand over the white collars, behind them; the legend and the notice on the floor, in front of everything
  B.knHeadA = function () { const g = grp(); tag(g, g, 0, 0, HZ, [{ t: term('p.A') }, { t: term('p.A.s'), s: 0.62, c: 'rgba(214,241,255,.9)', w: 480 }], { h: 1.9 }); return g; };
  B.knHeadB = function () { const g = grp(); tag(g, g, 0, 0, HZ, [{ t: term('p.B') }, { t: (L) => term('p.B.s')(L) + ' · ' + term('p.B.c')(L), s: 0.62, c: '#ffb98a', w: 480 }], { h: 1.9 }); return g; };
  B.knFav = function () { const g = grp(); tag(g, g, 0, 3.65, HZ, [{ t: (L) => term('p.fav')(L).toUpperCase(), s: 0.8, w: 700 }], { h: 1.9, pill: true, accent: true }); return g; };   // a part of its own: over B, or beside the step when B is alone
  const stepTag = (k) => function () { const g = grp(); tag(g, g, 0, 3.65, HZ, [{ t: (L) => term(k)(L).toUpperCase(), s: 0.8, w: 700 }], { h: 1.9, pill: true }); return g; };
  B.knStep1 = stepTag('p.step1'); B.knStep2 = stepTag('p.step2');
  // the floor of the scenarios, each a part of its own so that B can stand alone in the middle: the dashed line between
  // the two, the step of the blue collars of one scenario, the legend (two lines, or its first line when no position
  // is removed) and the standing notice of the illustration chapters
  B.knDiv = function () { const g = grp(); for (let z = -24; z < 25; z += 2.6) box(g, M.paintW, 0, 0.03, z, 0.3, 0.05, 1.5, { noShadow: true }); return g; };
  B.knRiserA = B.knRiserB = function () { const g = grp(); sh(box(g, M.steelD, 0, 0, ZW, 10 * SPX + 2, RW - 0.25, 6)); sh(box(g, M.paintW, 0, RW - 0.25, ZW, 10 * SPX + 2.4, 0.25, 6.4)); box(g, M.paintY, 0, RW, ZW + 3.05, 10 * SPX + 2.4, 0.05, 0.3, { noShadow: true }); return g; };
  B.knLegend = function () { const g = grp(); tag(g, g, -2, 1.5, FZ, [{ t: lineOf('p.legend', 0), s: 0.8, c: '#ffb98a' }, { t: lineOf('p.legend', 1), s: 0.8, c: 'rgba(214,241,255,.92)', w: 480 }], { h: 1.25 }); return g; };
  B.knLegendB = function () { const g = grp(); tag(g, g, 0, 1.3, FZ, [{ t: lineOf('p.legend', 0), s: 0.8, c: '#ffb98a' }], { h: 1.25 }); return g; };
  B.knBadge = function () { const g = grp(); tag(g, g, 0, 1.3, FZ, [{ t: term('badge'), s: 0.8, w: 640 }], { h: 1.3, pill: true, accent: true, dash: true }); return g; };
  const GB = (DW.gb[0] - DW.cams.scen.x) / DRAW.px, GA = (DW.ga[0] - DW.cams.scen.x) / DRAW.px, st = (x, y, z, a) => ({ p: [x, y || 0, z || 0], r: 0, s: 1, a: a || 0 });
  // where the rows of aircraft and the robots stand, from where the slide draws them (px under the first row): step 1, then step 2
  const ZPL = { plA: fz(DW.ply[0] + DW.pup + 29 - Y0), plB1: fz(DW.ply[0] + DW.pup - Y0), plB2: fz(DW.ply[1] + DW.pup - Y0) }, ZPL2 = { plB1: fz(DW.ply[0] - Y0), plB2: fz(DW.ply[1] - Y0), plB3: fz(DW.ply[2] - Y0) }, ZRB = fz(DW.rby - Y0) + 0.4;
  function scenView(id) {
    const V = SC.views[id], rob = id === 'robots', two = id === 'scen', gb = two ? GB : 0, hy = HY, parts = { floor: st(0), knHeadB: st(gb, hy), knRiserB: st(gb) };
    if (two) Object.assign(parts, { knDiv: st(0), knHeadA: st(GA, hy), knRiserA: st(GA), knLegend: st(GA), knBadge: st(GB), knStep1: st(0, hy), knFav: st(GB, hy), knCntA: st(GA, 0, ZPL.plA + 4.6), knCntB: st(GB, 0, ZPL.plB2 + 4.6) });
    else { Object.assign(parts, { knLegendB: st(-21), knBadge: st(13), knFav: st(rob ? 9.5 : 0, hy) }); if (rob) { parts.knStep2 = st(-9.5, hy); parts.knCntB3 = st(22, 0, ZPL2.plB2); } else parts.knCntB = st(22, 0, (ZPL.plB1 + ZPL.plB2) / 2); }   // B alone: its signs come with it; the count at the right end of its rows
    Object.keys(V).forEach(function (k) {
      const gx = /^(p|ag|pl|rb)A/.test(k) ? GA : gb;
      if (SETS[k]) parts['kn' + k + (/ghost/.test(k) ? '' : V[k])] = st(gx);                                   // people: in ink or in accent, as the slide inks that part in this view
      else if (/^rb/.test(k)) { parts['kn' + k] = st(gx, 0, ZRB); parts.knRbTag = st(gx, 0, ZRB); }
      else if (/^pl/.test(k)) { const z = (rob ? ZPL2 : ZPL)[k]; parts['kn' + k] = st(gx, 0, z); if (k === 'plB3') parts['kn' + k].from = [gx + 80, 0, z]; }   // step 2: the rows move forward, and the new one rolls in from the side
    });
    return parts;
  }

  // ======================= onto =======================
  // The slide's drawing (stage px, centred on OC); it hangs in the hall of the product (see knGraph below).
  const ON = KN.onto, OC = [602, 622];

  // ======================= layers =======================
  // The airliner at scale AS (units per metre of the model: about a quarter of the scale of the people, so that three
  // stations hold under the shed), nose to the left as in the slide's plan view; the work goes from left to right.
  const AS = 0.92, LX = 41, LZ = -3, kOf = function (t, ph) { const u = ((t / 15 + ph) % 1 + 1) % 1; return u < 0.08 ? 0 : u < 0.42 ? smooth((u - 0.08) / 0.34) : u < 0.86 ? 1 : 1 - smooth((u - 0.86) / 0.14); };   // apart, coming together, held, apart again
  function pad(g, k, accent, sx) {
    const a = 18.5, b = 19, m = accent ? M.accent : M.paintY; box(g, m, 0, 0.03, b, a * 2, 0.05, 0.3, { noShadow: true }); box(g, m, 0, 0.03, -b, a * 2, 0.05, 0.3, { noShadow: true }); box(g, m, -a, 0.03, 0, 0.3, 0.05, b * 2, { noShadow: true }); box(g, m, a, 0.03, 0, 0.3, 0.05, b * 2, { noShadow: true });
    tag(g, g, sx == null ? -17.5 : sx, 2.1, 21.2, [{ t: term(k) }].concat(T[k + '.s'] ? [{ t: term(k + '.s'), s: 0.66, c: accent ? '#ffb98a' : 'rgba(214,241,255,.9)', w: 480 }] : []), { h: 1.7, accent: accent, edge: 1 });   // a sign at the front corner of the station
  }
  // the name of a layer of the slide (Product, Processes, Ontology, Applications, Data): a larger sign, in capitals
  const zone = (g, k, x, y, z, accent) => tag(g, g, x, y, z, [{ t: (L) => term(k)(L).toUpperCase(), w: 720 }], { h: 2.3, accent: accent });
  const chevrons = (g) => { for (let i = 0; i < 3; i++) [-1, 1].forEach((sd) => { const m = box(g, M.paintW, -LX / 2 - 1.3 + i * 1.3, 0.03, sd * 0.78, 0.3, 0.05, 2.2, { noShadow: true }); m.rotation.y = sd * 0.75; }); };   // the way the work goes, painted on the floor before the station
  const wingUp = (t) => 6.5 * (1 - kOf(t, 0.02));   // how far above its seat the wing of the middle station hangs
  const meshOf = (ids, o) => dyn(sh(new THREE.Mesh(airGeo(ids, AS, o), paint)));
  // pre-assembly: the fuselage sections on their cradles close up into one fuselage
  B.knSt1 = function () {
    const g = grp(), secs = [], n = SECTIONS.length; pad(g, 'o.st1', false, -5);
    SECTIONS.forEach(function (id, i) { const s = grp(); s.userData.dyn = true; s.add(meshOf([id], { caps: true, seg: 22 })); const r = P.asm[id].g.rings, xm = ((r[0][0] + r[r.length - 1][0]) / 2 - P.length / 2) * AS, zb = Math.max(r[0][2], r[r.length - 1][2]) * AS; sh(box(s, M.steelD, xm, 0, 0, 1.6, zb + 0.15, 2.6)); box(s, M.paintY, xm, 0, 0, 2.2, 0.25, 3.2); g.add(s); secs.push({ s: s, off: (i - (n - 1) / 2 + 0.25) * 1.9 }); });
    K.anim.push(function (t) { if (!g.visible) return; const k = 1 - kOf(t, 0); for (let i = 0; i < secs.length; i++) secs[i].s.position.x = secs[i].off * k; });
    return g;
  };
  // final assembly: the wing comes down onto the fuselage, then the stabilisers
  B.knSt2 = function () {
    const g = grp(); pad(g, 'o.st2', true); g.add(meshOf(SECTIONS.concat(['gear']), { seg: 22 }));
    const wing = meshOf(['wing'], { accent: true }), tail = meshOf(['hstab', 'vstab']); g.add(wing, tail);
    K.anim.push(function (t) { if (!g.visible) return; wing.position.y = wingUp(t); tail.position.y = 3.5 * (1 - kOf(t, 0.94)); });
    chevrons(g);
    return g;
  };
  // tests and delivery: the whole aircraft; the engines slide under the wing
  B.knSt3 = function () {
    const g = grp(); pad(g, 'o.st3'); g.add(meshOf(ALL.filter((k) => k !== 'powerplant' && k !== 'cwb'), { accent: true, seg: 22 })); const eng = meshOf(['powerplant']); g.add(eng);
    K.anim.push(function (t) { if (!g.visible) return; const k = 1 - kOf(t, 0.9); eng.position.x = -7 * k; eng.position.y = -0.0 * k; });
    chevrons(g);
    return g;
  };
  // What hangs over the line is the slide's own drawing (view `layers` of slides/connaissance/src/scene.js), in one
  // plane facing the open front of the shed: the ontology in the middle, the processes on its left, the applications
  // over their data on its right. The product and its line are the stations on the floor.
  const APPS = ['plm', 'erp', 'mes'], DATA = ['ebom', 'mbom', 'orders'], ACX = [19, 31.5, 44], AY = 29.5, AZ = -1, AW = 10, AH = 6, DY = 18.5, DR = 2.4, DH = 3.2, SX = 13.5, SY = 23.3;
  const GX = -14, GY = 21.5, GS = 0.095, gpt = (k) => [GX + (ON.nodes[k][0] - OC[0]) * GS, GY - (ON.nodes[k][1] - OC[1]) * GS, AZ], grad = (k) => ON.nodes[k][2] * GS;
  const HUB = 'subassembly', NR = grad(HUB) + 0.5, PROC = ['subassembly', 'assembly', 'part'], PX = -43, PW = 7.4, PH = 4.4;   // HUB: the concept the wing is (the slide's red thread goes through it)
  // a dashed link between two points, shortened by ra at its start and rb at its end
  function dashed(g, mat, a, b, ra, rb, r) {
    const A = V3(a[0], a[1], a[2]), d = V3(b[0], b[1], b[2]).sub(A), len = d.length() - (rb || 0); d.normalize();
    for (let q = (ra || 0) + 0.15; q + 0.5 < len; q += 1.75) { const p = A.clone().addScaledVector(d, q), e = A.clone().addScaledVector(d, Math.min(q + 1, len)), m = strut(g, mat, [p.x, p.y, p.z], [e.x, e.y, e.z], r || 0.11, true); m.castShadow = false; m.receiveShadow = false; }
  }
  // the ontology: pale wires, each concept with its name (the whole of `onto`, the middle of `layers`)
  B.knGraph = function () {
    const g = grp(), ops = [], circle = (c, r, n, fill, w) => { const pts = []; for (let i = 0; i < n; i++) { const a = i / n * TAU; pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2]]); } ops.push({ w: w, pts: pts, closed: true, fill: fill }); };
    ON.edges.forEach(function (e) { const a = gpt(e[0]), b = gpt(e[1]), L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, ra = grad(e[0]), rb = grad(e[1]); ops.push({ w: 0.6, pts: [[a[0] + ux * ra, a[1] + uy * ra, AZ], [b[0] - ux * rb, b[1] - uy * rb, AZ]] }); });
    Object.keys(ON.nodes).forEach(function (k) { circle(gpt(k), grad(k), 22, true, 0.9); if (k === 'aircraft') circle(gpt(k), grad(k) * 0.6, 16, false, 0.55); });
    const wires = grp(); wires.userData.dyn = true; X.wire(wires, ops, {}); mergeStatic(wires); g.add(wires);
    // the name of each concept, on the side its links leave free
    const NAME = { aircraft: [3.1, -1], subassembly: [-1.6, 1], assembly: [-1.2, -1], part: [-0.8, -1], supplier: [-3.2, -1], nc: [1.2, -1], wo: 1, po: 1 };
    Object.keys(ON.nodes).forEach(function (k) { const c = gpt(k), r = grad(k), n = NAME[k] || [0, -1], side = n === 1; tag(g, g, c[0] + (side ? r + 0.5 : n[0]), c[1] + (side ? 0 : n[1] * (r + 1.2)), AZ + 0.5, [{ t: term('o.' + k), w: 620 }], { h: 1.25, edge: side ? 1 : 0 }); });
    // a ring that goes from concept to concept, as in `onto`
    const ring = dyn(new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 6, 28), ringMat)); g.add(ring); let last = -1;
    K.anim.push(function (t) { if (!g.visible) return; const i = Math.floor(t / 1.6) % ON.order.length, k = ON.order[i], s = (grad(k) + 0.9) * (1 + 0.08 * Math.sin(t * 6)); ring.scale.set(s, s, s); if (i !== last) { last = i; const c = gpt(k); ring.position.set(c[0], c[1], AZ + 0.1); } });
    zone(g, 'o.onto', GX + 1.5, GY + 11.6, AZ + 0.4, true);
    return g;
  };
  // the processes (three panels: a start, a task, a gateway, each level with the concept it meets), the pale links
  // of the layers to the concepts, and the name of the product
  B.knProc = function () {
    const g = grp(), scr = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.92, emissive: 0xffffff, emissiveIntensity: 1.2 }), t = textTex(592, 352, function (x, w, h) {
      x.fillStyle = '#07101b'; x.fillRect(0, 0, w, h); x.fillStyle = '#0f2233'; x.fillRect(0, 0, 84, h); x.strokeStyle = '#e9f7ff'; x.lineWidth = 12; x.lineJoin = 'round'; const y = h / 2;
      x.beginPath(); x.arc(170, y, 34, 0, TAU); x.stroke(); x.strokeRect(266, y - 48, 112, 96); x.beginPath(); x.moveTo(498, y - 58); x.lineTo(556, y); x.lineTo(498, y + 58); x.lineTo(440, y); x.closePath(); x.stroke();
      x.lineWidth = 8; x.beginPath(); x.moveTo(204, y); x.lineTo(266, y); x.moveTo(378, y); x.lineTo(440, y); x.stroke();
    }); t.set(); scr.emissiveMap = t.tex;
    PROC.forEach(function (k, i) {
      const c = gpt(k), m = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), scr); m.position.set(PX, c[1], AZ + 0.2); g.add(m); sh(box(g, M.steelD, PX, c[1] - PH / 2 - 0.2, AZ, PW + 0.5, PH + 0.4, 0.3));
      const up = i ? gpt(PROC[i - 1])[1] - PH / 2 - 0.2 : 41.5; [-2.6, 2.6].forEach((d) => strut(g, M.steelD, [PX + d, c[1] + PH / 2, AZ], [PX + d, up, AZ], 0.06));
      dashed(g, ringMat, [PX + PW / 2 + 0.3, c[1], AZ + 0.3], [c[0], c[1], AZ + 0.3], 0.2, grad(k) + (k === HUB ? 0.9 : 0.4), 0.08);
    });
    // the applications and the data: two concepts meet the spine that joins each application to its data (src: knApps)
    ['wo', 'nc'].forEach(function (k) { const c = gpt(k); dashed(g, ringMat, [c[0], c[1], AZ + 0.3], [SX, SY, AZ + 0.3], grad(k) + 0.4, 0.1, 0.08); });
    zone(g, 'o.proc', PX, gpt(PROC[0])[1] + PH / 2 + 2.3, AZ + 0.4); zone(g, 'o.prod', -17.5, 8.8, LZ + 4);
    return g;
  };
  // the three applications, each over its data, and the thread: the wing is one concept of the ontology, an item in
  // the first application, an order in the second, a work order in the third
  B.knApps = function () {
    const g = grp(), scr = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.92, emissive: 0xffffff, emissiveIntensity: 1.35 }), t = textTex(1536, 288, function (x, w, h) {
      const cw = w / 3; x.fillStyle = '#07101b'; x.fillRect(0, 0, w, h); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '680 150px ' + FONT;
      APPS.forEach(function (k, i) { x.fillStyle = '#0f2233'; x.fillRect(cw * i, 0, cw, 52); x.fillStyle = '#9fe6ff'; x.beginPath(); x.arc(cw * i + 34, 26, 9, 0, TAU); x.arc(cw * i + 66, 26, 9, 0, TAU); x.fill(); x.fillStyle = '#e9f7ff'; x.fillText(T['o.' + k].fr, cw * (i + 0.5), 52 + (h - 52) / 2 + 6); });
    }); t.set(); scr.emissiveMap = t.tex;
    const store = new THREE.MeshStandardMaterial({ color: 0x16304a, roughness: 0.5, metalness: 0.2, emissive: 0x1b3d5e, emissiveIntensity: 0.9 }), rings = [];
    APPS.forEach(function (k, i) {
      const x = ACX[i], ge = new THREE.PlaneGeometry(AW, AH), uv = ge.attributes.uv; for (let q = 0; q < uv.count; q++) uv.setX(q, (i + uv.getX(q)) / 3);
      const m = new THREE.Mesh(ge, scr); m.position.set(x, AY, AZ + 0.2); g.add(m); sh(box(g, M.steelD, x, AY - AH / 2 - 0.2, AZ, AW + 0.5, AH + 0.4, 0.3)); [-3.6, 3.6].forEach((d) => strut(g, M.steelD, [x + d, AY + AH / 2, AZ], [x + d, 41.5, AZ], 0.06));
      tag(g, g, x, AY + AH / 2 + 1.75, AZ + 0.3, [{ t: term('o.th' + (i + 1)), w: 640 }], { h: 1.7, accent: true });
      // its data: a store hanging under the application, with its name
      sh(cyl(g, store, x, DY - DH / 2, AZ, DR, DH, 28)); [-1, 0, 1].forEach(function (q) { const r = new THREE.TorusGeometry(DR + 0.02, 0.085, 6, 36); r.rotateX(Math.PI / 2); r.translate(x, DY + q * DH / 2, AZ); rings.push(r); });
      [-1.7, 1.7].forEach((d) => strut(g, M.steelD, [x + d, AY - AH / 2 - 0.2, AZ - 1.2], [x + d, DY + DH / 2, AZ - 1.2], 0.05));
      tag(g, g, x, DY - DH / 2 - 1.45, AZ + 0.4, [{ t: term('o.' + DATA[i]), w: 620 }], { h: 1.4 });
      dashed(g, ringMat, [x, SY, AZ + 0.3], [x, AY - AH / 2 - 0.25, AZ + 0.3], 0, 0, 0.08); dashed(g, ringMat, [x, SY, AZ + 0.3], [x, DY + DH / 2 + 0.1, AZ + 0.3], 0, 0, 0.08);
    });
    g.add(dyn(new THREE.Mesh(merged(rings), ringMat))); dashed(g, ringMat, [SX, SY, AZ + 0.3], [ACX[2], SY, AZ + 0.3], 0, 0, 0.08);
    zone(g, 'o.apps', ACX[1], AY + AH / 2 + 4.7, AZ + 0.4); zone(g, 'o.data', ACX[1], DY - DH / 2 - 4.3, AZ + 0.4);
    // the thread, in dashes: wing -> its concept -> first application, then from one application to the next. Its
    // first stretch follows the wing while it comes down (a unit run of dashes, aimed and stretched).
    const w0 = [(17.3 - P.length / 2) * AS, 3.5 * AS + 0.3, LZ + 8.6 * AS], hb = gpt(HUB), h1 = [hb[0], hb[1], AZ + 0.4], p1 = [ACX[0] - AW / 2 - 0.4, AY + 1.6, AZ + 0.4], p2 = [ACX[2] - AW / 2 - 0.4, AY + 1.6, AZ + 0.4];
    dashed(g, thread, h1, p1, NR, 0); for (let i = 0; i < 2; i++) dashed(g, thread, [ACX[i] + AW / 2 + 0.35, AY + 1.6, AZ + 0.4], [ACX[i + 1] - AW / 2 - 0.35, AY + 1.6, AZ + 0.4], 0, 0);
    const hubRing = new THREE.Mesh(new THREE.TorusGeometry(NR, 0.12, 6, 32), thread); hubRing.position.set(h1[0], h1[1], h1[2]); hubRing.castShadow = false; g.add(dyn(hubRing));
    const run = grp(), dashes = grp(), N = 17; run.userData.dyn = true; run.add(dashes); g.add(run); for (let i = 0; i < N; i++) { const m = box(dashes, thread, 0, (i + 0.2) / N, 0, 0.22, 0.58 / N, 0.22, { noShadow: true }); m.receiveShadow = false; } mergeStatic(dashes);
    const knot = dyn(new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.1, 6, 24), thread)); knot.rotation.x = Math.PI / 2; g.add(knot);
    const pulse = dyn(new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), thread)), up = V3(0, 1, 0), d = V3(0, 0, 0); g.add(pulse);
    const place = function (tt) { if (!g.visible) return; const y = w0[1] + wingUp(tt); knot.position.set(w0[0], y, w0[2]); d.set(h1[0] - w0[0], h1[1] - y, h1[2] - w0[2]); const len = d.length() - NR; run.position.set(w0[0], y, w0[2]); run.quaternion.setFromUnitVectors(up, d.normalize()); run.scale.set(1, len, 1);
      const u = (tt / 6) % 1, k = u < 0.45 ? 0 : u < 0.75 ? 1 : 2, f = k === 0 ? u / 0.45 : k === 1 ? (u - 0.45) / 0.3 : (u - 0.75) / 0.25, a = k === 0 ? [w0[0], y, w0[2]] : k === 1 ? h1 : p1, b = k === 0 ? h1 : k === 1 ? p1 : p2; pulse.position.set(lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)); };
    place(0); K.anim.push(place);
    return g;
  };

  // ======================= roles (39 `connaissance/roles` in S:layers) =======================
  // One pictogram per layer kept around `knGraph` (without layer titles), matching 2D `oneP/oneA/oneD/acft`.
  B.knRoleLayers = function () {
    const g = grp();
    const pScr = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.88, emissive: 0xffffff, emissiveIntensity: 1.15 }), pTex = textTex(592, 352, function (x, w, h) {
      x.fillStyle = '#07101b'; x.fillRect(0, 0, w, h); x.fillStyle = '#0f2233'; x.fillRect(0, 0, 84, h); x.strokeStyle = '#e9f7ff'; x.lineWidth = 12; x.lineJoin = 'round'; const y = h / 2;
      x.beginPath(); x.arc(170, y, 34, 0, TAU); x.stroke(); x.strokeRect(266, y - 48, 112, 96); x.beginPath(); x.moveTo(498, y - 58); x.lineTo(556, y); x.lineTo(498, y + 58); x.lineTo(440, y); x.closePath(); x.stroke();
      x.lineWidth = 8; x.beginPath(); x.moveTo(204, y); x.lineTo(266, y); x.moveTo(378, y); x.lineTo(440, y); x.stroke();
    }); pTex.set(); pScr.emissiveMap = pTex.tex;
    const pc = gpt('assembly'), px = -34.5;
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), pScr); pm.position.set(px, pc[1], AZ + 0.2); g.add(pm);
    sh(box(g, M.steelD, px, pc[1] - PH / 2 - 0.2, AZ, PW + 0.5, PH + 0.4, 0.3));
    [-2.4, 2.4].forEach((d) => strut(g, M.steelD, [px + d, pc[1] + PH / 2, AZ], [px + d, 41.5, AZ], 0.06));
    dashed(g, ringMat, [px + PW / 2 + 0.3, pc[1], AZ + 0.3], [pc[0], pc[1], AZ + 0.3], 0.2, grad('assembly') + 0.4, 0.08);

    const aScr = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.88, emissive: 0xffffff, emissiveIntensity: 1.2 }), aTex = textTex(512, 288, function (x, w, h) {
      x.fillStyle = '#07101b'; x.fillRect(0, 0, w, h); x.fillStyle = '#0f2233'; x.fillRect(0, 0, w, 58);
      x.fillStyle = '#9fe6ff'; x.beginPath(); x.arc(36, 29, 9, 0, TAU); x.arc(68, 29, 9, 0, TAU); x.fill();
      x.strokeStyle = 'rgba(159,230,255,.55)'; x.lineWidth = 8; x.strokeRect(44, 96, w - 88, 42); x.strokeRect(44, 162, (w - 110) * 0.65, 36);
    }); aTex.set(); aScr.emissiveMap = aTex.tex;
    const ax = 9.2, ay = 28.8, aw = 8.4, ah = 5.0;
    const am = new THREE.Mesh(new THREE.PlaneGeometry(aw, ah), aScr); am.position.set(ax, ay, AZ + 0.2); g.add(am);
    sh(box(g, M.steelD, ax, ay - ah / 2 - 0.2, AZ, aw + 0.45, ah + 0.4, 0.3));
    [-2.8, 2.8].forEach((d) => strut(g, M.steelD, [ax + d, ay + ah / 2, AZ], [ax + d, 41.5, AZ], 0.06));
    const cwo = gpt('wo'); dashed(g, ringMat, [cwo[0], cwo[1], AZ + 0.3], [ax - aw / 2 - 0.2, ay - 0.4, AZ + 0.3], grad('wo') + 0.4, 0.1, 0.08);

    const store = new THREE.MeshStandardMaterial({ color: 0x16304a, roughness: 0.5, metalness: 0.2, emissive: 0x1b3d5e, emissiveIntensity: 0.9 });
    const dy = 17.5, dr = 2.2, dh = 3.0;
    sh(cyl(g, store, ax, dy - dh / 2, AZ, dr, dh, 26));
    const dRings = []; [-1, 0, 1].forEach((q) => { const r = new THREE.TorusGeometry(dr + 0.02, 0.08, 6, 32); r.rotateX(Math.PI / 2); r.translate(ax, dy + q * dh / 2, AZ); dRings.push(r); });
    g.add(dyn(new THREE.Mesh(merged(dRings), ringMat)));
    [-1.5, 1.5].forEach((d) => strut(g, M.steelD, [ax + d, ay - ah / 2 - 0.2, AZ - 1.0], [ax + d, dy + dh / 2, AZ - 1.0], 0.05));
    const cpo = gpt('po'); dashed(g, ringMat, [cpo[0], cpo[1], AZ + 0.3], [ax - dr - 0.2, dy, AZ + 0.3], grad('po') + 0.4, 0.1, 0.08);

    // One compact generic airliner silhouette floating above the ontology
    const ac = dyn(sh(new THREE.Mesh(airGeo(ALL.filter((k) => k !== 'cwb'), 10.5 / P.length, { seg: 14, accent: true }), paint)));
    ac.position.set(-4.5, 34.0, AZ + 1.2); ac.rotation.set(0.32, 0.2, 0); g.add(ac);
    const cair = gpt('aircraft'); dashed(g, ringMat, [-4.5, 32.8, AZ + 0.4], [cair[0], cair[1], AZ + 0.3], 0.2, grad('aircraft') + 0.5, 0.08);
    return g;
  };

  // Three new roles (Lead Transfo IA in dark suit + decision diamond at crossing, two orange enterprise architects + agentic miniFactory)
  B.knRoleFigures = function () {
    const g = grp(); g.userData.noScale = true;
    // Stage plinth & elevated crossing podium (keeps all 3 figures grounded at full human scale 1.0)
    sh(box(g, M.steelD, 31, 0, 0, 50, 0.45, 9.5));
    sh(box(g, M.paintW, 31, 0.45, 0, 50.4, 0.16, 9.9));
    box(g, M.teal, 31, 0.62, 4.75, 50.4, 0.06, 0.24, { noShadow: true });
    // Elevated crossing plinth for the Lead Transfo IA + glowing crossing dot
    sh(box(g, M.steelD, 12, 0.6, 0, 7.6, 0.85, 6.2));
    box(g, M.orangeGlow, 12, 1.46, 2.95, 7.6, 0.07, 0.18, { noShadow: true });
    const crossDot = dyn(new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.12, 24), thread)); crossDot.position.set(12, 0.68, 4.1); g.add(crossDot);

    // 3 human figures: Lead (dark suit at crossing x=12, y=1.45), Arch Ontology (orange x=25, y=0.61), Arch AI (orange x=38, y=0.61)
    const fList = [];
    figure(fList, [12, 0, 1.45], false, false, 71);
    figure(fList, [25, 0, 0.61], false, true, 72);
    figure(fList, [38, 0, 0.61], false, true, 73);
    g.add(dyn(sh(new THREE.Mesh(merged(fList), colored))));

    // Lead's decision diamond (rotating glowing octahedron beside hand)
    const diam = dyn(new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), new THREE.MeshStandardMaterial({ color: 0xe6f4ff, roughness: 0.25, metalness: 0.2, emissive: 0x7fe3ff, emissiveIntensity: 1.5 })));
    diam.position.set(14.3, 6.3, 0.4); g.add(diam);

    // Ontology architect's sheet/tablet beside left hand
    const sheetMat = new THREE.MeshStandardMaterial({ color: 0x0c1428, roughness: 0.85, emissive: 0xffffff, emissiveIntensity: 1.1 });
    const sheetTex = textTex(160, 200, function (x, w, h) {
      x.fillStyle = '#0f1a34'; x.fillRect(0, 0, w, h); x.strokeStyle = '#ff9d5c'; x.lineWidth = 8; x.strokeRect(6, 6, w - 12, h - 12);
      x.fillStyle = '#9fe6ff'; [42, 74, 106, 138].forEach((y) => x.fillRect(28, y, w - 56, 10));
    }); sheetTex.set(); sheetMat.emissiveMap = sheetTex.tex;
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.2, 0.12), sheetMat);
    sheet.position.set(22.6, 5.2, 0.5); sheet.rotation.z = 0.16; g.add(sheet);

    // AI architect's floating orange 4-point star
    const aiStar = dyn(new THREE.Mesh(merged(starGeo(0.95)), star));
    aiStar.position.set(40.5, 6.3, 0.5); g.add(aiStar);

    // Agentic miniFactory maquette (sawtooth roof + glowing door + windows + AI star) at x=50
    const fx = 50, fy = 0.61, mf = grp(); mf.position.set(fx, fy, -0.2);
    sh(box(mf, M.steelD, 0, 0, 0, 9.6, 4.6, 6.2));
    [-3.0, 0, 3.0].forEach(function (sx) {
      const bay = new THREE.Mesh(new THREE.ConeGeometry(2.1, 2.2, 3), M.steelD);
      bay.rotation.y = Math.PI / 6; bay.scale.set(1.0, 1.0, 2.6); bay.position.set(sx, 5.5, 0); mf.add(bay);
    });
    const winMat = glow(0x88e0ff, 1.6);
    box(mf, M.orangeGlow, -2.8, 0, 3.16, 1.6, 2.6, 0.08, { noShadow: true });
    [-0.4, 1.5, 3.4].forEach((wx) => box(mf, winMat, wx, 2.2, 3.16, 1.2, 1.0, 0.08, { noShadow: true }));
    const fStar = dyn(new THREE.Mesh(merged(starGeo(0.95)), star)); fStar.position.set(3.6, 7.6, 0.6); mf.add(fStar);
    g.add(mf);

    // Dashed role links: Lead -> crossing dot, ArchO -> ontology, ArchA -> miniFactory
    dashed(g, ringMat, [12, 1.45, 1.2], [12, 0.85, 3.7], 0, 0, 0.08);
    dashed(g, thread, [22.0, 5.5, 0], [-4.5, 14.8, -5.0], 0.2, 0.4, 0.09);
    dashed(g, thread, [40.8, 5.2, 0], [45.0, 4.2, -0.2], 0.2, 0.2, 0.09);

    // Signs: Lead clearly above crossing & link, ArchO & ArchA cleanly spaced in front of plinth, Factory above maquette
    tag(g, g, 12.5, 14.5, 0.4, [{ t: term('r.lead'), w: 720 }, { t: term('r.lead.s'), s: 0.62, c: 'rgba(214,241,255,.94)', w: 500 }], { h: 1.45 });
    tag(g, g, 17.0, 1.0, 8.8, [{ t: term('r.onto'), w: 720 }, { t: term('r.onto.s'), s: 0.6, c: '#ffd9c2', w: 500 }], { h: 1.25, accent: true });
    tag(g, g, 42.5, 1.0, 8.8, [{ t: term('r.ai'), w: 720 }, { t: term('r.ai.s'), s: 0.6, c: '#ffd9c2', w: 500 }], { h: 1.25, accent: true });
    tag(g, g, fx, 10.6, 0.2, [{ t: term('r.factory'), w: 680 }], { h: 1.35, pill: true });

    K.anim.push(function (t) {
      if (!g.visible) return;
      diam.rotation.y = t * 1.1; diam.position.y = 6.3 + Math.sin(t * 1.8) * 0.18;
      aiStar.position.y = 6.3 + Math.sin(t * 1.6 + 1.1) * 0.18;
      fStar.position.y = 7.6 + Math.sin(t * 1.6 + 2.2) * 0.18;
    });
    return g;
  };

  // ======================= the five views =======================
  const cam = (x, y, z, tx, ty, tz, fov) => ({ p: [x, y, z], t: [tx, ty, tz], fov: fov || 40 });
  // per stop: the part it belongs to, the point its panel is tied to (in that part) and where the camera stands (world)
  const PLACE = {
    scen: { A: ['knpAp0', [16.5, RW + 7, ZW], cam(GA + 13, 36, 44, GA + 13, 2, -6, 42)], removed: ['knpAghost', [slot(9)[0] + 1.6, RW + 6, ZW], cam(GA + 16, 17, 16, GA + 16, 8, ZW, 38)], B: ['knpBp0', [16.5, RW + 7, ZW], cam(GB + 13, 36, 44, GB + 13, 2, -6, 42)], agents: ['knpBw1', [slot(9)[0] + 1.75, RW + 8.6, ZW], cam(GB + 16, 17, 16, GB + 16, 8, ZW, 36)] },
    scenb: { B: ['knpBp0', [16.5, RW + 7, ZW], cam(13, 36, 44, 13, 2, -6, 42)], agents: ['knpBw1', [slot(9)[0] + 1.75, RW + 8.6, ZW], cam(16, 17, 16, 16, 8, ZW, 36)] },
    robots: { robots: ['knrbB', [15.5, RR + 6, 0], cam(15, 20, 30, 15, 3, 2, 40)], B: ['knplB3', [16.5, 2, 0], cam(13, 30, 46, 13, 0, 8, 42)], blue: ['knpBb1', [slot(18)[0] + 1.75, 8.6, ZB], cam(15, 15, 18, 15, 5, ZB, 38)] },
    layers: { product: ['knSt2', [-3, 0.2, 42], cam(1, 25, 90, 1, 16.5, AZ, 46)], onto: ['knGraph', [GX + 7, GY + 11.6, AZ], cam(GX + 8, 23.5, 47, GX + 8, 21.6, AZ, 40)], proc: ['knProc', [PX + 5.6, gpt(PROC[0])[1] + PH / 2 + 2.3, AZ], cam(-31, 23, 46, -33, 22, AZ, 40)], data: ['knApps', [ACX[2] + DR, DY, AZ], cam(42, 20, 58, 49, 19.5, AZ, 40)], st1: ['knSt1', [0, 5, 0], cam(-50, 15, 44, -34, 4.5, -3, 40)], st2: ['knSt2', [0, 5, 0], cam(-9, 16, 46, 6, 5, -3, 40)], wing: ['knSt2', [(17.3 - P.length / 2) * AS, 3.6 * AS, 8.6 * AS], cam(-7, 11, 36, 5, 6, 0, 38)], apps: ['knApps', [ACX[2] + AW / 2, AY, AZ], cam(44, 27, 61, 51, 28.5, AZ, 40)], st3: ['knSt3', [0, 5, 0], cam(32, 15, 46, 47, 4.5, -3, 40)] },
    onto: { onto: ['knGraph', [GX + 7, GY + 11.6, AZ], cam(GX + 7.5, 21, 36, GX + 7.5, 20.5, AZ, 50)] },
    roles: {
      ontoArch: ['knRoleFigures', [25, 6.5, 0], cam(16, 12.5, 52, 18, 10.5, 2, 44)],
      aiArch: ['knRoleFigures', [38, 6.5, 0], cam(32, 12.5, 52, 34, 10.5, 2, 44)],
      lead: ['knRoleFigures', [12, 8.0, 0], cam(8, 13.5, 50, 10, 11.0, 2, 44)]
    }
  };
  ON.order.forEach(function (k) { const c = gpt(k), x = GX + 4 + (c[0] - GX) * 0.25; PLACE.onto[k] = ['knGraph', [c[0], c[1], AZ + 0.3], cam(x, 23.5, 45, x, 21.6, AZ, 40)]; });
  const stops = (id) => (KN.stops[id] || []).map(function (s) { const pl = PLACE[id][s.id]; return Object.assign({}, s, { part: pl[0], at: pl[1], cam: pl[2] }, id === 'roles' ? { panel: false } : null); });
  const title = (k) => ({ fr: T[k].fr, en: T[k].en });
  function view(id, o) { LAYOUT.views[id] = Object.assign({ slide: 'connaissance', year: 2026, vision: false, title: title('t.' + id), labels: [], focus: stops(id) }, o); }
  // the slide's camera in the scene: the picture of the slide and the picture of the scene from there lie one over the other
  const SHED_CAM = { t: [0, 0, fz(DW.cams.scen.y - Y0)], az: 0, el: DRAW.el, span: 1.13 * DW.cams.scen.w * 9 / 16 / DRAW.px, fov: 24 }, flatCam = (cx, cy, w, k) => ({ t: [GX + (cx - OC[0]) * GS, GY - (cy - OC[1]) * GS, AZ], az: 0, el: 0, span: w * k * GS * 9 / 16, fov: 24 });   // flatCam: the ontology hangs in a plane, as drawn (centre and width in px of the slide's `onto` drawing)
  const DIVE = { dive: true };   // between this scene and a chapter on the wall: no dip to black (src/80-main.js)
  view('scen', Object.assign({ preset: 'scen', cam: SHED_CAM, parts: scenView('scen') }, DIVE));
  // B alone: the same shed (no dip to black), the avatar on the left of the group, the camera on the middle
  view('scenb', Object.assign({ preset: 'scenb', shell: 'S:scen', cam: SHED_CAM, parts: scenView('scenb') }, DIVE));
  view('robots', Object.assign({ preset: 'scenb', shell: 'S:scen', cam: SHED_CAM, parts: scenView('robots') }, DIVE));
  // the ontology hangs in the same hall, over the same line: from `onto` to `layers` nothing moves, the layers come in
  const HALL = { floor: st(0), knSt1: st(-LX, 0, LZ), knSt2: st(0, 0, LZ, 1), knSt3: st(LX, 0, LZ), knGraph: st(0) };
  // (in `layers` the slide draws the ontology os times larger, around go; `roles` draws it where `onto` does)
  const CO = DW.cams.onto, CL = DW.cams.layers, CR = DW.cams.roles;
  view('onto', Object.assign({ preset: 'onto', shell: 'S:layers', cam: flatCam(CO.x, CO.y, CO.w, 1), parts: HALL }, DIVE));   // close on the graph; the camera pulls back for `layers`
  view('layers', Object.assign({ preset: 'layers', shell: 'S:layers', cam: flatCam(DW.oo[0] + (CL.x - DW.go[0]) / DW.os, DW.oo[1] + (CL.y - DW.go[1]) / DW.os, CL.w, 1 / DW.os), parts: Object.assign({}, HALL, { knProc: st(0), knApps: st(0) }) }, DIVE));
  // `roles` stays in the same `S:layers` hall (continuous walk from `layers`), then dives to 40 `fin` via `diveCam.fin`
  view('roles', Object.assign({ preset: 'roles', shell: 'S:layers', cam: flatCam(CR.x, CR.y, CR.w, 1.08), diveCam: { fin: flatCam(960, 585, 1920, 1.05) }, parts: { floor: st(0), knGraph: st(0), knRoleLayers: st(0), knRoleFigures: Object.assign(st(0, 0, 4), { from: [82, 0, 4], exitTo: [82, 0, 4] }) } }, DIVE));
  // where the avatar stands and where the camera settles (see PRESETS in src/80-main.js)
  Object.assign(PRESETS, {
    scen: { avatar: [0, 2], yaw: 0.1, heading: 180, pitch: 34, dist: 50, shoulder: 0, lift: 3, fov: 50, day: 'blue', wide: true },   // wide: on a narrow window the camera steps back to keep the width (src/80-main.js)
    scenb: { avatar: [-23, 2], yaw: 0.35, heading: 180, pitch: 34, dist: 46, shoulder: 23, lift: 3, fov: 50, day: 'blue', wide: true },
    onto: { avatar: [-34, 9], yaw: 0.5, heading: 180, pitch: 1, dist: 27, shoulder: 21.5, lift: 19.5, fov: 50, day: 'blue', wide: true },
    layers: { avatar: [-20.5, 19], yaw: 0.25, heading: 180, pitch: 3, dist: 64, shoulder: 21.5, lift: 15.5, fov: 50, day: 'blue', wide: true },
    roles: { avatar: [-12, 22], yaw: 0.28, heading: 180, pitch: 4, dist: 58, shoulder: 26.0, lift: 13.5, fov: 48, day: 'blue', wide: true }
  });
}
