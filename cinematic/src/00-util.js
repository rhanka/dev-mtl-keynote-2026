// Small helpers, procedural textures and inlined image maps.
const TAU = Math.PI * 2, DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
function rng(seed) { let s = seed >>> 0; return function () { s += 0x6D2B79F5; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const col = (r, g, b) => new THREE.Color(r, g, b);
const hex = (h) => new THREE.Color(h);

// Tileable value noise on a period P.
function makeNoise(seed, P) {
  const r = rng(seed), g = new Float32Array(P * P); for (let i = 0; i < g.length; i++) g[i] = r();
  return function (x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % P) + P) % P, y0 = ((yi % P) + P) % P, x1 = (x0 + 1) % P, y1 = (y0 + 1) % P;
    return lerp(lerp(g[y0 * P + x0], g[y0 * P + x1], u), lerp(g[y1 * P + x0], g[y1 * P + x1], u), v);
  };
}
function fbm(n, x, y, oct, P) { let a = 0.5, f = 1, s = 0, w = 0; for (let i = 0; i < oct; i++) { s += a * n(x * f, y * f); w += a; a *= 0.5; f *= 2; } return s / w; }

// One procedural surface: height(u,v) in 0..1 drives a normal map; color and roughness are functions of it.
// Returns { map, normalMap, roughnessMap } as tiling textures. u, v in 0..1 (the functions must tile).
function surface(size, o) {
  const N = size, h = new Float32Array(N * N), cv = (w) => { const c = document.createElement('canvas'); c.width = c.height = w; return c; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = o.height(x / N, y / N);
  const cm = cv(N), cn = cv(N), cr = cv(N), xm = cm.getContext('2d'), xn = cn.getContext('2d'), xr = cr.getContext('2d');
  const dm = xm.createImageData(N, N), dn = xn.createImageData(N, N), dr = xr.createImageData(N, N), k = o.bump == null ? 2 : o.bump;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, j = i * 4, hx = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N], hy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
    let nx = -hx * k * N / 64, ny = -hy * k * N / 64, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    dn.data[j] = (nx * 0.5 + 0.5) * 255; dn.data[j + 1] = (ny * 0.5 + 0.5) * 255; dn.data[j + 2] = (nz * 0.5 + 0.5) * 255; dn.data[j + 3] = 255;
    const c = o.color(h[i], x / N, y / N); dm.data[j] = c[0] * 255; dm.data[j + 1] = c[1] * 255; dm.data[j + 2] = c[2] * 255; dm.data[j + 3] = 255;
    const r = clamp(o.rough(h[i], x / N, y / N), 0, 1) * 255; dr.data[j] = 0; dr.data[j + 1] = r; dr.data[j + 2] = o.metal ? clamp(o.metal(h[i], x / N, y / N), 0, 1) * 255 : 0; dr.data[j + 3] = 255;
  }
  xm.putImageData(dm, 0, 0); xn.putImageData(dn, 0, 0); xr.putImageData(dr, 0, 0);
  const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: T(cm, true), normalMap: T(cn), roughnessMap: T(cr) };
}
const SURF = {};
const DECOR_IMAGES = {};
let decorReady;
function prepareDecor() {
  if (!decorReady) {
    const load = (uri) => {
      const img = new Image();
      img.src = uri;
      return img.decode().then(() => img);
    };
    const entries = Object.entries(DECOR).map(async ([kind, maps]) => {
      DECOR_IMAGES[kind] = kind === 'skyline' ? await load(maps) :
        Object.fromEntries(await Promise.all(Object.entries(maps).map(async ([key, uri]) => [key, await load(uri)])));
    });
    decorReady = Promise.all(entries);
  }
  return decorReady;
}
function photoSurface(kind, repeatX = 1, repeatY = 1) {
  const images = DECOR_IMAGES[kind];
  function map(key) {
    const texture = new THREE.Texture(images[key]);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
    texture.anisotropy = key === 'albedo' ? 8 : 2;
    if (key === 'albedo') texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  }
  return { map: map('albedo'), normalMap: map('normal'), roughnessMap: map('roughness') };
}
function surfaces() {
  if (SURF.concrete) return SURF;
  const n1 = makeNoise(11, 64), n2 = makeNoise(23, 64), n3 = makeNoise(37, 64);
  const f = (n, u, v, s, o) => fbm(n, u * s, v * s, o || 4);
  SURF.concrete = surface(512, { bump: 0.5,
    height: (u, v) => 0.55 * f(n1, u, v, 8, 5) + 0.3 * f(n2, u, v, 48, 2) + (Math.min(Math.abs(((u * 4) % 1) - 0.5), Math.abs(((v * 4) % 1) - 0.5)) < 0.006 ? -0.25 : 0),
    color: (h, u, v) => { const s = 0.36 + h * 0.3 + 0.08 * f(n3, u, v, 3, 3); return [s * 1.0, s * 0.99, s * 0.97]; },
    rough: (h, u, v) => 0.42 + 0.4 * f(n3, u, v, 6, 3) });
  SURF.quay = surface(512, { bump: 0.7,
    height: (u, v) => 0.5 * f(n2, u, v, 10, 5) + 0.5 * f(n1, u, v, 64, 2),
    color: (h, u, v) => { const s = 0.13 + h * 0.2 + 0.07 * f(n3, u, v, 4, 3); return [s * 0.97, s, s * 1.05]; },
    rough: (h, u, v) => 0.5 + 0.45 * f(n1, u, v, 5, 4) });
  SURF.brick = photoSurface('brick');
  SURF.wall = photoSurface('concrete');
  SURF.floor = photoSurface('floor', 10, 3.75); // 3 m per tile at the factory's world scale
  SURF.steel = surface(256, { bump: 0.6,
    height: (u, v) => 0.5 * n1(u * 3, v * 64) + 0.5 * f(n2, u, v, 6, 3),
    color: (h) => { const s = 0.5 + h * 0.18; return [s, s * 1.01, s * 1.03]; },
    rough: (h, u, v) => 0.28 + 0.3 * f(n3, u, v, 5, 3), metal: () => 1 });
  SURF.corrugated = surface(256, { bump: 5,
    height: (u, v) => 0.5 + 0.5 * Math.sin(u * TAU * 16) + 0.08 * f(n1, u, v, 12, 3),
    color: (h, u, v) => { const s = 0.8 + 0.25 * f(n2, u, v, 5, 4); return [s, s, s]; },
    rough: (h, u, v) => 0.5 + 0.3 * f(n3, u, v, 8, 3) });
  return SURF;
}
// A standard material on one of the surfaces. rep: texture repeats per world unit (triplanar is not needed:
// boxes get their UVs scaled by size in `uvBox`).
function pbr(kind, o) {
  o = o || {}; const s = surfaces()[kind], m = new THREE.MeshStandardMaterial({ color: o.color == null ? 0xffffff : o.color, roughness: o.roughness == null ? 1 : o.roughness, metalness: o.metalness == null ? (kind === 'steel' ? 1 : 0) : o.metalness });
  m.map = s.map; m.normalMap = s.normalMap; m.roughnessMap = s.roughnessMap; if (kind === 'steel') m.metalnessMap = s.roughnessMap;
  if (o.normalScale != null) m.normalScale.set(o.normalScale, o.normalScale); if (o.emissive) { m.emissive = hex(o.emissive); m.emissiveIntensity = o.emissiveIntensity || 1; }
  m.envMapIntensity = o.env == null ? 1 : o.env; return m;
}
const flat = (color, rough, metal, extra) => { const m = new THREE.MeshStandardMaterial({ color: color, roughness: rough == null ? 0.6 : rough, metalness: metal || 0 }); if (extra) Object.assign(m, extra); return m; };
const glow = (color, k) => new THREE.MeshStandardMaterial({ color: 0x050505, emissive: color, emissiveIntensity: k == null ? 2 : k, roughness: 0.4 });

// Box with base at y (like the slide's p.box: centre x/z, base y) and UVs proportional to its size.
function boxGeo(w, h, d, tile) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, t = tile || 0.06, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] * t, uv.getY(k) * dims[f][1] * t); }
  return g;
}
function box(parent, mat, x, y, z, w, h, d, o) {
  const m = new THREE.Mesh(boxGeo(w, h, d, o && o.tile), mat); m.position.set(x, y + h / 2, z); m.castShadow = !(o && o.noShadow); m.receiveShadow = true; if (o && o.ry) m.rotation.y = o.ry; parent.add(m); return m;
}
function cyl(parent, mat, x, y, z, r, h, seg, o) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(o && o.rt != null ? o.rt : r, r, h, seg || 20), mat); m.position.set(x, y + h / 2, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
// A bar between two points (round or square section).
function strut(parent, mat, a, b, r, square) {
  const A = V3(a[0], a[1], a[2]), B = V3(b[0], b[1], b[2]), L = A.distanceTo(B);
  const m = new THREE.Mesh(square ? new THREE.BoxGeometry(r * 2, L, r * 2) : new THREE.CylinderGeometry(r, r, L, 10), mat);
  m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(V3(0, 1, 0), B.clone().sub(A).normalize()); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
// Text on a canvas texture (signs, screens). Returns { tex, set(text) }.
function textTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { tex: t, set: function (a) { x.clearRect(0, 0, w, h); draw(x, w, h, a); t.needsUpdate = true; } };
}
const FONT = '"Inter Variable", Inter, "Helvetica Neue", Arial, sans-serif';
function disposeTree(o) {
  o.traverse(function (m) {
    if (m.geometry) m.geometry.dispose();
    const ms = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    ms.forEach(function (mt) { for (const k in mt) { const v = mt[k]; if (v && v.isTexture) v.dispose(); } mt.dispose(); });
    if (m.skeleton && m.skeleton.boneTexture) m.skeleton.boneTexture.dispose();
  });
}
// Fewer draw calls: merges the static meshes of a group, one mesh per material. Children flagged
// userData.dyn (animated, or referenced later) are left alone; groups flagged userData.sub are merged on their own.
function mergeStatic(root) {
  root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), m4 = new THREE.Matrix4(), buckets = new Map(), gone = [];
  (function walk(o) {
    o.children.slice().forEach(function (c) {
      if (c.userData.dyn) return; if (c.userData.sub) { mergeStatic(c); return; }
      if (c.isMesh && !c.isInstancedMesh && !c.isSkinnedMesh && !Array.isArray(c.material) && !c.children.length) {
        const g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone(); if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        Object.keys(g.attributes).forEach((k) => { if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k); }); g.morphAttributes = {};
        g.applyMatrix4(m4.multiplyMatrices(inv, c.matrixWorld));
        const key = c.material.uuid + (c.castShadow ? 's' : '') + (c.receiveShadow ? 'r' : ''); if (!buckets.has(key)) buckets.set(key, { mat: c.material, cast: c.castShadow, recv: c.receiveShadow, list: [] });
        buckets.get(key).list.push(g); gone.push(c);
      } else if (!c.isMesh) walk(c);
    });
  })(root);
  gone.forEach(function (c) { c.parent.remove(c); c.geometry.dispose(); });
  buckets.forEach(function (b) { const geo = b.list.length > 1 ? BGU.mergeGeometries(b.list) : b.list[0]; if (b.list.length > 1) b.list.forEach((g) => g.dispose()); const m = new THREE.Mesh(geo, b.mat); m.castShadow = b.cast; m.receiveShadow = b.recv; root.add(m); });
  return root;
}
