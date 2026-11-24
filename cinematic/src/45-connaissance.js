// Four chapters of the `connaissance` slide as real scenes instead of the LED wall (owner decision, 2026-11-23):
//   scen    two scenarios side by side, under the shed: white collars in front, blue collars behind, the aircraft they
//           build hanging in rows; the people who work with an AI agent wear orange and have their agent (the slide's
//           four-point star) beside them; a removed position is a pale outline with the agent's badge in it.
//   robots  step 2 of the same scene: humanoid robots (src/42-robots.js) at a line between the people and the aircraft,
//           in the numbers the slide draws; more blue collars in orange, two more outlines in A, a third row of aircraft in B.
//   onto    the ontology as a wire graph (the strokes of the GraphRAG mirror) standing over the roof of the factory,
//           beside the GraphRAG plate: the slide's concepts, positions and edges, each node with its name.
//   layers  the product: a simplified airliner (KN.product, dimensions in metres, generic names) over three stations
//           (pre-assembly, final assembly where the wing is joined, tests and delivery), the wing in orange, and the
//           dashed orange thread from the wing to three application panels (PLM, ERP, MES).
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
  // Three rows that rise towards the back, as in a group picture: white collars on the floor, blue collars on a step,
  // the robots at their line on a deck; the aircraft hang behind and above.
  const SPX = 3.4, ZW = 14, ZB = 7.2, RB = 2.6, RR = 6.4, slot = (i) => [(i % 10 - 4.5) * SPX, i < 10 ? ZW : ZB, i < 10 ? 0 : RB], isW = (i) => i < 10;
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
  // a row of small aircraft, nose to the right as the slide draws them, hanging at the height of the part
  let miniGeo = null;
  function fleet() {
    const g = grp(), n = KN.scen.perRow; if (!miniGeo) { miniGeo = airGeo(ALL.filter((k) => k !== 'cwb'), 12 / P.length, { seg: 12 }); miniGeo.rotateY(Math.PI); }
    const m = new THREE.InstancedMesh(miniGeo, paint, n), d = new THREE.Object3D(); for (let i = 0; i < n; i++) { d.position.set((i - (n - 1) / 2) * 13.4, 0, 0); d.rotation.y = 0.12; d.updateMatrix(); m.setMatrixAt(i, d.matrix); }
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; g.add(m); const ph = fleet.n = (fleet.n || 0) + 1; K.anim.push(function (t) { if (g.visible) m.position.y = Math.sin(t * 0.7 + ph * 1.3) * 0.22; });
    return g;
  }

  // ======================= scen / robots =======================
  const SC = KN.scen, every = []; for (let i = 0; i < 20; i++) every.push(i);
  const hot = (i) => SC.AIW.indexOf(i) >= 0 || SC.AIB.indexOf(i) >= 0, keep = every.filter((i) => SC.GONE1.indexOf(i) < 0 && SC.GONE2.indexOf(i) < 0);
  // the slide's own parts (same sets, see slides/connaissance/src/scene.js); a set drawn in ink or in accent is two parts here
  const SETS = { pBw: SC.AIW, pBb: SC.AIB, pBp: every.filter((i) => !hot(i)), pAw: keep.filter((i) => isW(i) && hot(i)), pAb: keep.filter((i) => !isW(i) && hot(i)), pAp: keep.filter((i) => !hot(i)), pAstep: SC.GONE2, pAghost: SC.GONE1, pAghost2: SC.GONE2 };
  Object.keys(SETS).forEach(function (k) { if (/ghost/.test(k)) B['kn' + k] = ghosts(SETS[k]); else { B['kn' + k + '0'] = people(SETS[k], false); B['kn' + k + '1'] = people(SETS[k], true); } });
  ['plA', 'plB1', 'plB2', 'plB3'].forEach((k) => { B['kn' + k] = fleet; });
  // the robots of step 2: at their line, on a deck behind the blue collars; tall and small ones in turn
  const robotsRow = function (side) { return function () {
    const g = grp(), n = SC.robots, sp = 4.4, bots = [], w = (n - 1) * sp + 5;
    sh(box(g, M.steelD, 0, 0, 0.3, w + 3, RR - 0.3, 7.4)); sh(box(g, M.paintW, 0, RR - 0.3, 0.3, w + 3.4, 0.3, 7.8)); box(g, M.paintY, 0, RR, 3.95, w + 3.4, 0.05, 0.3, { noShadow: true });
    sh(box(g, M.paintW, 0, RR, 2.7, w, 3.2, 2.2)); box(g, M.steelD, 0, RR + 3.2, 2.7, w + 0.3, 0.22, 2.5); box(g, M.teal, 0, RR + 0.5, 3.83, w, 0.1, 0.05, { noShadow: true });
    for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * sp; sh(box(g, i % 2 ? M.steelD : M.accent, x + 0.3, RR + 3.42, 2.7, 1.5, 0.7 + (i % 3) * 0.25, 1.1)); }
    K.anim.push(function () { const v = g.visible; for (let i = 0; i < bots.length; i++) bots[i].visible = v; });   // before the robots' own cycle: a robot of a hidden part does nothing
    for (let i = 0; i < n; i++) { const r = B.r(40 + side * 10 + i); r.position.set((i - (n - 1) / 2) * sp, RR, -0.4); r.userData.gap = 2.0; r.userData.ps = i % 3 === 1 ? 0.8 : 1; r.userData.dyn = true; r.visible = false; g.add(r); bots.push(r); }
    return g;
  }; };
  B.knrbA = robotsRow(0); B.knrbB = robotsRow(1);
  B.knRbTag = function () { const g = grp(); tag(g, g, 0, RR + 5.2, 2, [{ t: term('p.robots') }], { h: 1.45 }); return g; };   // one sign between the two lines (the slide writes it on each side)
  const TZ = -12, HZ = 11;   // the aircraft hang behind; the heads stand over the people, near the plane the camera focuses on
  B.knHeadA = function () { const g = grp(); tag(g, g, 0, 0, HZ, [{ t: term('p.A') }, { t: term('p.A.s'), s: 0.62, c: 'rgba(214,241,255,.9)', w: 480 }], { h: 1.9 }); return g; };
  B.knHeadB = function () { const g = grp(); tag(g, g, 0, 0, HZ, [{ t: term('p.B') }, { t: (L) => term('p.B.s')(L) + ' · ' + term('p.B.c')(L), s: 0.62, c: '#ffb98a', w: 480 }], { h: 1.9 }); tag(g, g, 0, 3.65, HZ, [{ t: (L) => term('p.fav')(L).toUpperCase(), s: 0.8, w: 700 }], { h: 1.9, pill: true, accent: true }); return g; };
  const stepTag = (k) => function () { const g = grp(); tag(g, g, 0, 3.65, HZ, [{ t: (L) => term(k)(L).toUpperCase(), s: 0.8, w: 700 }], { h: 1.9, pill: true }); return g; };
  B.knStep1 = stepTag('p.step1'); B.knStep2 = stepTag('p.step2');
  // the floor of the two scenarios: the dashed line between them, the step of the blue collars on each side, the
  // legend and the standing notice of the illustration chapters
  B.knDiv = function () {
    const g = grp(); for (let z = -24; z < 25; z += 2.6) box(g, M.paintW, 0, 0.03, z, 0.3, 0.05, 1.5, { noShadow: true });
    [GA, GB].forEach(function (x) { sh(box(g, M.steelD, x, 0, ZB, 10 * SPX + 2, RB - 0.25, 6)); sh(box(g, M.paintW, x, RB - 0.25, ZB, 10 * SPX + 2.4, 0.25, 6.4)); box(g, M.paintY, x, RB, ZB + 3.05, 10 * SPX + 2.4, 0.05, 0.3, { noShadow: true }); });
    tag(g, g, GA - 2, 1.5, 22.6, [{ t: lineOf('p.legend', 0), s: 0.8, c: '#ffb98a' }, { t: lineOf('p.legend', 1), s: 0.8, c: 'rgba(214,241,255,.92)', w: 480 }], { h: 1.25 });
    tag(g, g, GB, 1.3, 22.6, [{ t: term('badge'), s: 0.8, w: 640 }], { h: 1.3, pill: true, accent: true, dash: true });
    return g;
  };
  const GA = -28.5, GB = 28.5, st = (x, y, z, a) => ({ p: [x, y || 0, z || 0], r: 0, s: 1, a: a || 0 }), ROWY = (row) => 14.2 + row * 6;
  function scenView(id) {
    const V = SC.views[id], two = id === 'robots', hy = two ? 28.6 : 24.3, parts = { floor: st(0), knDiv: st(0), knHeadA: st(GA, hy), knHeadB: st(GB, hy) }; parts[two ? 'knStep2' : 'knStep1'] = st(0, hy);   // the heads clear the top row of aircraft
    Object.keys(V).forEach(function (k) {
      const gx = /^(p|ag|pl|rb)A/.test(k) ? GA : GB;
      if (SETS[k]) parts['kn' + k + (/ghost/.test(k) ? '' : V[k])] = st(gx);                                   // people: in ink or in accent, as the slide inks that part in this view
      else if (/^rb/.test(k)) { parts['kn' + k] = st(gx); parts.knRbTag = st(0); }
      else if (/^pl/.test(k)) parts['kn' + k] = st(gx, ROWY(k === 'plA' ? (two ? 1 : 0.5) : +k.slice(3) - 1), TZ);   // A's one row: level with the middle of B's rows, as drawn
    });
    return parts;
  }

  // ======================= onto =======================
  // The slide's drawing (stage px) on a plate of 60 x 26 units; the strokes are those of the GraphRAG mirror.
  const ON = KN.onto, OS = 0.115, OC = [602, 622], opt = (k) => [(ON.nodes[k][0] - OC[0]) * OS, -(ON.nodes[k][1] - OC[1]) * OS, 0], orad = (k) => ON.nodes[k][2] * OS;
  B.knOnto = function () {
    const g = grp(), inner = grp(), ops = [], W = 30, H = 13, circle = (c, r, n, fill, w) => { const pts = []; for (let i = 0; i < n; i++) { const a = i / n * TAU; pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, 0]); } ops.push({ w: w, pts: pts, closed: true, fill: fill }); };
    ops.push({ w: 0.55, pts: [[-W, -H, -0.25], [W, -H, -0.25], [W, H, -0.25], [-W, H, -0.25]], closed: true });
    ON.edges.forEach(function (e) { const a = opt(e[0]), b = opt(e[1]), L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, ra = orad(e[0]), rb = orad(e[1]); ops.push({ w: 0.6, pts: [[a[0] + ux * ra, a[1] + uy * ra, 0], [b[0] - ux * rb, b[1] - uy * rb, 0]] }); });
    Object.keys(ON.nodes).forEach(function (k) { circle(opt(k), orad(k), 22, true, 0.9); if (k === 'aircraft') circle(opt(k), orad(k) * 0.6, 16, false, 0.55); });
    const wires = grp(); wires.userData.dyn = true; X.wire(wires, ops, { plate: true }); mergeStatic(wires); inner.add(wires);
    // the name of each concept, where the slide writes it
    Object.keys(ON.nodes).forEach(function (k) { const c = opt(k), d = ON.d[k] || [0, -46], side = Math.abs(d[0]) > 30 ? Math.sign(d[0]) : 0, off = orad(k) + (side ? 0.8 : 1.75), l = Math.hypot(d[0], d[1]) || 1; tag(g, inner, c[0] + (side ? side * off : d[0] / l * off), c[1] - (side ? d[1] * OS * 0.5 : d[1] / l * off), 0.6, [{ t: term('o.' + k), w: 640 }], { h: 1.5, accent: k === 'aircraft', edge: side }); });
    // a ring that goes from concept to concept, as the link of the mirror goes from station to node
    const ring = dyn(new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 6, 28), ringMat)); inner.add(ring); let last = -1;
    K.anim.push(function (t) { if (!g.visible) return; const i = Math.floor(t / 1.6) % ON.order.length, k = ON.order[i], s = (orad(k) + 0.75) * (1 + 0.1 * Math.sin(t * 6)); ring.scale.set(s, s, s); if (i !== last) { last = i; const c = opt(k); ring.position.set(c[0], c[1], 0.1); } });
    inner.rotation.x = 0.16; inner.userData.dyn = true; g.add(inner); g.userData.anchor = inner;
    // the ontology is the vocabulary of the graph beside it: a dashed link down to the corner of the GraphRAG plate
    const a = V3(W, -H * 0.4, 0).applyEuler(inner.rotation), b = V3(-22 - ONTO_AT[0], 27.6 - ONTO_AT[1], 6 - ONTO_AT[2]), d = b.clone().sub(a), len = d.length(), link = grp(); d.normalize();
    for (let s = 0.4; s + 0.9 < len; s += 1.7) { const p = a.clone().addScaledVector(d, s), q = a.clone().addScaledVector(d, s + 0.9), m = strut(link, ringMat, [p.x, p.y, p.z], [q.x, q.y, q.z], 0.09, true); m.castShadow = false; }
    g.add(link);
    return g;
  };
  const ONTO_AT = [-46, 44, 9];

  // ======================= layers =======================
  // The airliner at scale AS (units per metre of the model: about a quarter of the scale of the people, so that three
  // stations hold under the shed), nose to the left as in the slide's plan view; the work goes from left to right.
  const AS = 0.92, LX = 41, LZ = -3, kOf = function (t, ph) { const u = ((t / 15 + ph) % 1 + 1) % 1; return u < 0.08 ? 0 : u < 0.42 ? smooth((u - 0.08) / 0.34) : u < 0.86 ? 1 : 1 - smooth((u - 0.86) / 0.14); };   // apart, coming together, held, apart again
  function pad(g, k, accent) {
    const a = 18.5, b = 19, m = accent ? M.accent : M.paintY; box(g, m, 0, 0.03, b, a * 2, 0.05, 0.3, { noShadow: true }); box(g, m, 0, 0.03, -b, a * 2, 0.05, 0.3, { noShadow: true }); box(g, m, -a, 0.03, 0, 0.3, 0.05, b * 2, { noShadow: true }); box(g, m, a, 0.03, 0, 0.3, 0.05, b * 2, { noShadow: true });
    tag(g, g, -17.5, 2.1, 21.2, [{ t: term(k) }].concat(T[k + '.s'] ? [{ t: term(k + '.s'), s: 0.66, c: accent ? '#ffb98a' : 'rgba(214,241,255,.9)', w: 480 }] : []), { h: 1.7, accent: accent, edge: 1 });   // a sign at the front corner of the station
  }
  const chevrons = (g) => { for (let i = 0; i < 3; i++) [-1, 1].forEach((sd) => { const m = box(g, M.paintW, -LX / 2 - 1.3 + i * 1.3, 0.03, sd * 0.78, 0.3, 0.05, 2.2, { noShadow: true }); m.rotation.y = sd * 0.75; }); };   // the way the work goes, painted on the floor before the station
  const wingUp = (t) => 9 * (1 - kOf(t, 0.02));   // how far above its seat the wing of the middle station hangs
  const meshOf = (ids, o) => dyn(sh(new THREE.Mesh(airGeo(ids, AS, o), paint)));
  // pre-assembly: the fuselage sections on their cradles close up into one fuselage
  B.knSt1 = function () {
    const g = grp(), secs = [], n = SECTIONS.length; pad(g, 'o.st1');
    SECTIONS.forEach(function (id, i) { const s = grp(); s.userData.dyn = true; s.add(meshOf([id], { caps: true, seg: 22 })); const r = P.asm[id].g.rings, xm = ((r[0][0] + r[r.length - 1][0]) / 2 - P.length / 2) * AS, zb = Math.max(r[0][2], r[r.length - 1][2]) * AS; sh(box(s, M.steelD, xm, 0, 0, 1.6, zb + 0.15, 2.6)); box(s, M.paintY, xm, 0, 0, 2.2, 0.25, 3.2); g.add(s); secs.push({ s: s, off: (i - (n - 1) / 2 + 0.25) * 1.9 }); });
    K.anim.push(function (t) { if (!g.visible) return; const k = 1 - kOf(t, 0); for (let i = 0; i < secs.length; i++) secs[i].s.position.x = secs[i].off * k; });
    return g;
  };
  // final assembly: the wing comes down onto the fuselage, then the stabilisers
  B.knSt2 = function () {
    const g = grp(); pad(g, 'o.st2', true); g.add(meshOf(SECTIONS.concat(['gear']), { seg: 22 }));
    const wing = meshOf(['wing'], { accent: true }), tail = meshOf(['hstab', 'vstab']); g.add(wing, tail);
    K.anim.push(function (t) { if (!g.visible) return; wing.position.y = wingUp(t); tail.position.y = 6.5 * (1 - kOf(t, 0.94)); });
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
  // the three applications over the line, and the thread: the wing is an item in the first, an order in the second,
  // a work order in the third
  const APPS = ['plm', 'erp', 'mes'], AX = 15.5, AY = 23.5, AZ = -1, AW = 11.5, AH = 6.6;
  B.knApps = function () {
    const g = grp(), scr = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.92, emissive: 0xffffff, emissiveIntensity: 1.35 }), t = textTex(1536, 288, function (x, w, h) {
      const cw = w / 3; x.fillStyle = '#07101b'; x.fillRect(0, 0, w, h); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '680 150px ' + FONT;
      APPS.forEach(function (k, i) { x.fillStyle = '#0f2233'; x.fillRect(cw * i, 0, cw, 52); x.fillStyle = '#9fe6ff'; x.beginPath(); x.arc(cw * i + 34, 26, 9, 0, TAU); x.arc(cw * i + 66, 26, 9, 0, TAU); x.fill(); x.fillStyle = '#e9f7ff'; x.fillText(T['o.' + k].fr, cw * (i + 0.5), 52 + (h - 52) / 2 + 6); });
    }); t.set(); scr.emissiveMap = t.tex;
    APPS.forEach(function (k, i) {
      const x = (i - 1) * AX, ge = new THREE.PlaneGeometry(AW, AH), uv = ge.attributes.uv; for (let q = 0; q < uv.count; q++) uv.setX(q, (i + uv.getX(q)) / 3);
      const m = new THREE.Mesh(ge, scr); m.position.set(x, AY, AZ + 0.2); g.add(m); sh(box(g, M.steelD, x, AY - AH / 2 - 0.2, AZ, AW + 0.5, AH + 0.4, 0.3)); [-4, 4].forEach((d) => strut(g, M.steelD, [x + d, AY + AH / 2, AZ], [x + d, 41.5, AZ], 0.06));
      tag(g, g, x, AY + AH / 2 + 1.9, AZ + 0.3, [{ t: term('o.th' + (i + 1)), w: 640 }], { h: 1.9, accent: true });
    });
    // the thread, in dashes: wing -> first application, then from one application to the next. Its first stretch
    // follows the wing while it comes down (a unit run of dashes, aimed and stretched, as the link of the mirror is).
    const w0 = [(17.3 - P.length / 2) * AS, 3.5 * AS + 0.3, LZ + 8.6 * AS], p1 = [-AX - AW / 2 - 0.4, AY - 1, AZ + 0.4], dash = function (a, b) { const A = V3(a[0], a[1], a[2]), d = V3(b[0], b[1], b[2]).sub(A), len = d.length(); d.normalize(); for (let q = 0.2; q + 1 < len; q += 1.75) { const p = A.clone().addScaledVector(d, q), e = A.clone().addScaledVector(d, q + 1), m = strut(g, thread, [p.x, p.y, p.z], [e.x, e.y, e.z], 0.11, true); m.castShadow = false; m.receiveShadow = false; } };
    dash([-AX + AW / 2 + 0.4, AY, AZ + 0.4], [-AW / 2 - 0.4, AY, AZ + 0.4]); dash([AW / 2 + 0.4, AY, AZ + 0.4], [AX - AW / 2 - 0.4, AY, AZ + 0.4]);
    const run = grp(), dashes = grp(), N = 17; run.userData.dyn = true; run.add(dashes); g.add(run); for (let i = 0; i < N; i++) { const m = box(dashes, thread, 0, (i + 0.2) / N, 0, 0.22, 0.58 / N, 0.22, { noShadow: true }); m.receiveShadow = false; } mergeStatic(dashes);
    const knot = dyn(new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.1, 6, 24), thread)); knot.rotation.x = Math.PI / 2; g.add(knot);
    const pulse = dyn(new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), thread)), p2 = [AX - AW / 2 - 0.4, AY, AZ + 0.4], up = V3(0, 1, 0), d = V3(0, 0, 0); g.add(pulse);
    const place = function (tt) { if (!g.visible) return; const y = w0[1] + wingUp(tt); knot.position.set(w0[0], y, w0[2]); d.set(p1[0] - w0[0], p1[1] - y, p1[2] - w0[2]); const len = d.length(); run.position.set(w0[0], y, w0[2]); run.quaternion.setFromUnitVectors(up, d.normalize()); run.scale.set(1, len, 1);
      const u = (tt / 5) % 1, k = u < 0.6 ? 0 : 1, f = k ? (u - 0.6) / 0.4 : u / 0.6; if (k) pulse.position.set(lerp(p1[0], p2[0], f), lerp(p1[1], p2[1], f), p1[2]); else pulse.position.set(lerp(w0[0], p1[0], f), lerp(y, p1[1], f), lerp(w0[2], p1[2], f)); };
    place(0); K.anim.push(place);
    return g;
  };

  // ======================= the four views =======================
  const cam = (x, y, z, tx, ty, tz, fov) => ({ p: [x, y, z], t: [tx, ty, tz], fov: fov || 40 });
  // per stop: the part it belongs to, the point its panel is tied to (in that part) and where the camera stands (world)
  const PLACE = {
    scen: { A: ['knpAp0', [-4, 9.5, ZW], cam(-42, 19, 60, -27, 9, 5, 42)], removed: ['knpAghost', [slot(SC.GONE1[1])[0], 8.4, ZW], cam(-12, 12.5, 44, -17, 7, 12, 36)], B: ['knpBp0', [-4, 9.5, ZW], cam(18, 19, 60, 33, 9, 5, 42)], agents: ['knpBw1', [slot(SC.AIW[4])[0] + 1.75, 8.6, ZW], cam(28, 11.5, 40, 31.5, 6.8, 12, 34)] },
    robots: { robots: ['knrbB', [0, RR + 7.6, 0.4], cam(15, 20, 36, 28, 10.5, 2, 40)], A: ['knpAghost2', [slot(SC.GONE2[0])[0], RB + 8.5, ZB], cam(-9, 15, 42, -18, 8.5, 6, 38)], B: ['knplB1', [13.4, 0, 0], cam(16, 19, 62, 36, 15.5, -4, 44)], blue: ['knpBb1', [slot(SC.AIB[1])[0] + 1.75, RB + 8.6, ZB], cam(13, 15, 46, 27, 8.5, 6, 38)] },
    layers: { product: ['knSt2', [0, 6.5, 0], cam(-8, 34, 86, 4, 9, -3, 46)], st1: ['knSt1', [0, 5, 0], cam(-50, 15, 44, -34, 4.5, -3, 40)], st2: ['knSt2', [0, 5, 0], cam(-9, 16, 46, 6, 5, -3, 40)], wing: ['knSt2', [(17.3 - P.length / 2) * AS, 3.6 * AS, 8.6 * AS], cam(-7, 11, 36, 5, 6, 0, 38)], apps: ['knApps', [AX + AW / 2, AY - AH / 2, AZ], cam(2, 19, 54, 14, 21.5, AZ, 40)], st3: ['knSt3', [0, 5, 0], cam(32, 15, 46, 47, 4.5, -3, 40)] },
    onto: { onto: ['knOnto', [30, -13, 0], cam(-4, 58, 112, -8, 36, 6, 44)] }
  };
  ON.order.forEach(function (k) { const c = opt(k); PLACE.onto[k] = ['knOnto', [c[0], c[1], 0.3], cam(ONTO_AT[0] + 9 + c[0] * 0.2, ONTO_AT[1] + 2, ONTO_AT[2] + 66, ONTO_AT[0] + 9 + c[0] * 0.2, ONTO_AT[1] - 1, ONTO_AT[2], 40)]; });
  const stops = (id) => KN.stops[id].map(function (s) { const pl = PLACE[id][s.id]; return Object.assign({}, s, { part: pl[0], at: pl[1], cam: pl[2] }); });
  const base = LAYOUT.views.y26, title = (k) => ({ fr: T[k].fr, en: T[k].en });
  function view(id, o) { LAYOUT.views[id] = Object.assign({ slide: 'connaissance', year: 2026, vision: false, title: title('t.' + id), labels: [], focus: stops(id) }, o); }
  const SHED_CAM = { t: [0, 9, 0], az: 0, el: 20, span: 76, fov: 24 };
  view('scen', { preset: 'scen', cam: SHED_CAM, parts: scenView('scen') });
  // OFF view('robots', { preset: 'scen', cam: SHED_CAM, parts: scenView('robots') });
  // OFF view('layers', { preset: 'layers', cam: { t: [0, 8, 0], az: 0, el: 24, span: 78, fov: 24 }, parts: { floor: st(0), knSt1: st(-LX, 0, LZ), knSt2: st(0, 0, LZ, 1), knSt3: st(LX, 0, LZ), knApps: st(0) } });
  // the ontology stands over the factory as it is in 2026 (same building, same stations, the wall dark)
  // OFF view('onto', { preset: 'onto', shell: 'B', cam: base.cam, parts: Object.assign({}, base.parts, { knOnto: st(ONTO_AT[0], ONTO_AT[1], ONTO_AT[2]) }) });
  // where the avatar stands and where the camera settles (see PRESETS in src/80-main.js)
  Object.assign(PRESETS, {
    scen: { avatar: [0, 14.5], yaw: 0.1, heading: 180, pitch: 12, dist: 57, shoulder: 0, lift: 11, fov: 50, day: 'blue' },
    layers: { avatar: [-20.5, 17.5], yaw: 0.25, heading: 180, pitch: 10, dist: 53, shoulder: 20.5, lift: 9, fov: 50, day: 'blue' },
    onto: { avatar: [-14, 46], yaw: -0.5, heading: 192, pitch: -27, dist: 30, shoulder: -11, lift: 15, fov: 54, day: 'blue' }
  });
}
