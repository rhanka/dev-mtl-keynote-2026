// Converts the two humanoid robot descriptions of MuJoCo Menagerie (MJCF + STL, BSD-3-Clause, see LICENSES.md) into
// assets/robots.json, the compact form the mode inlines: the kinematic tree (one bone per body that has a joint, rest
// position and orientation, joint axis and range) and, per level of detail, one welded and decimated triangle soup
// with positions in the rest pose on a 0.25 mm grid, one bone index and one of two surface kinds per vertex.
// Packing (decoded by src/42-robots.js): vertices in order of first use; `i` is one LEB128 number per triangle corner,
// 0 for the next new vertex, else how far back the vertex is; `p` is the zigzag LEB128 difference of each coordinate
// with the previous vertex; `b` is runs of (bone, count).
// Only needed when the models change; the build reads the committed assets/robots.json and needs nothing else.
//
//   node tools/make-robots.mjs <mujoco_menagerie checkout> <meshoptimizer/meshopt_simplifier.js>
//
// Node only. The simplifier is the MIT `meshoptimizer` npm package (WebAssembly, used at conversion time only, not
// shipped): `npm i meshoptimizer` in any scratch folder and pass the path of its meshopt_simplifier.js.
// Left out on purpose: the `logo_link` meshes (a brand mark), collision geometry, textures (there are none). The maker's
// name engraved 3 mm deep in the chest and back plates of the tall robot is filled in (`flat` below): no marking is left.
// assets/robots.sources.json records the commit and the SHA-256 of every source file read, and is checked on later runs.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { pathToFileURL } from 'node:url';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const [srcDir, simp] = process.argv.slice(2);
if (!srcDir || !simp) { console.error('usage: node tools/make-robots.mjs <mujoco_menagerie checkout> <meshopt_simplifier.js>'); process.exit(1); }
const { MeshoptSimplifier: MS } = await import(pathToFileURL(path.resolve(simp)).href); await MS.ready;
const COMMIT = '370c43965323c0944b433b202aac5058b5f907a9';   // google-deepmind/mujoco_menagerie, main on 2026-11-10

// kind 0: dark structure (joints, feet), kind 1: painted shell. The fingers of the small robot are welded to its hands. `light` picks the shells by body name where the
// description paints everything alike; otherwise the description's own two materials are kept.
const MODELS = [
  { id: 'tall', dir: 'unitree_h1', xml: 'h1.xml', budget: [10000, 3000], light: /torso|hip_pitch|knee|shoulder_yaw|elbow/,
    // engraved lettering: in this box of the mesh (metres, |x| is the depth), every vertex is brought up to the plate
    flat: { torso_link: { y: [-0.11, 0.11], z: [0.32, 0.425], x: [0.0695, 0.0735], to: 0.073 } } },
  { id: 'small', dir: 'unitree_g1', xml: 'g1_with_hands.xml', budget: [11000, 3000], lightMat: 'metal', fuse: /_hand_/ },
];
const sources = { repository: 'https://github.com/google-deepmind/mujoco_menagerie', commit: COMMIT, files: {} };
const read = (rel) => { const b = fs.readFileSync(path.join(srcDir, rel)); sources.files[rel] = crypto.createHash('sha256').update(b).digest('hex'); return b; };

// ---- small maths (quaternions as [w, x, y, z], as in MJCF) ----
const qmul = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
const qrot = (q, v) => { const [w, x, y, z] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
const qnorm = (q) => { const l = Math.hypot(...q); return q.map((v) => v / l); };
const qinv = (q) => [q[0], -q[1], -q[2], -q[3]];
const nums = (s, d) => (s ? s.trim().split(/\s+/).map(Number) : d);

function parseXml(text) {
  const rootNode = { tag: '#', a: {}, kids: [] }, stack = [rootNode], re = /<(\/?)([\w]+)((?:\s+[\w:]+\s*=\s*"[^"]*")*)\s*(\/?)>/g; let m;
  text = text.replace(/<!--[\s\S]*?-->/g, '');
  while ((m = re.exec(text))) {
    if (m[1]) { stack.pop(); continue; }
    const a = {}; m[3].replace(/([\w:]+)\s*=\s*"([^"]*)"/g, (all, k, v) => { a[k] = v; return all; });
    const n = { tag: m[2], a, kids: [] }; stack[stack.length - 1].kids.push(n); if (!m[4]) stack.push(n);
  }
  return rootNode;
}
const find = (n, tag) => n.kids.filter((k) => k.tag === tag);
function findDeep(n, tag, out = []) { for (const k of n.kids) { if (k.tag === tag) out.push(k); findDeep(k, tag, out); } return out; }

function readStl(buf) {   // binary STL -> Float32Array of triangle corners
  const n = buf.readUInt32LE(80); if (84 + n * 50 !== buf.length) throw new Error('not a binary STL');
  const out = new Float32Array(n * 9); for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) out[i * 9 + k] = buf.readFloatLE(84 + i * 50 + 12 + k * 4);
  return out;
}
function weld(pos) {   // triangle corners -> { p: unique positions, idx }, degenerate triangles dropped
  const map = new Map(), p = [], idx = []; const key = (i) => Math.round(pos[i] * 2e5) + ',' + Math.round(pos[i + 1] * 2e5) + ',' + Math.round(pos[i + 2] * 2e5);
  for (let t = 0; t < pos.length; t += 9) {
    const v = [0, 3, 6].map((o) => { const k = key(t + o); let id = map.get(k); if (id === undefined) { id = p.length / 3; map.set(k, id); p.push(pos[t + o], pos[t + o + 1], pos[t + o + 2]); } return id; });
    if (v[0] !== v[1] && v[1] !== v[2] && v[0] !== v[2]) idx.push(v[0], v[1], v[2]);
  }
  return { p: new Float32Array(p), idx: new Uint32Array(idx) };
}

const out = { unit: 'metre, x forward, y left, z up (MJCF)', models: {} }, report = [];
for (const M of MODELS) {
  const xml = parseXml(read(M.dir + '/' + M.xml).toString('utf8')), mj = find(xml, 'mujoco')[0];
  read(M.dir + '/LICENSE');
  const meshFile = {}; findDeep(mj, 'mesh').forEach((m) => { if (m.a.file) meshFile[m.a.name || m.a.file.replace(/\.\w+$/, '')] = m.a.file; });
  let defMat = null; findDeep(find(mj, 'default')[0], 'default').forEach((d) => { if (d.a.class === 'visual') find(d, 'geom').forEach((g) => { if (g.a.material) defMat = g.a.material; }); });
  // bodies -> bones (a body without a joint, or a fused one, is welded to its parent bone)
  const bones = [], parts = [];   // parts: { bone, kind, mesh (in model space) }
  let source = 0;
  (function walk(node, parent, wq, wp, fused) {
    for (const b of find(node, 'body')) {
      const pos = nums(b.a.pos, [0, 0, 0]), quat = qnorm(nums(b.a.quat, [1, 0, 0, 0])), q = qmul(wq, quat), p = qrot(wq, pos).map((v, k) => v + wp[k]);
      const joint = find(b, 'joint')[0], fuse = fused || (M.fuse && M.fuse.test(b.a.name)) || (!joint && parent >= 0); let me = parent;
      if (!fuse) { me = bones.length; bones.push({ name: b.a.name.replace(/_link$/, ''), parent, wq: q, wp: p, joint: joint ? joint.a.name.replace(/_joint$/, '') : null, axis: joint ? nums(joint.a.axis, [0, 0, 1]) : null, range: joint && joint.a.range ? nums(joint.a.range) : null }); }
      for (const g of find(b, 'geom')) {
        if (g.a.class !== 'visual' || !g.a.mesh || /logo/.test(g.a.mesh)) continue;
        const tri = readStl(read(M.dir + '/assets/' + meshFile[g.a.mesh])), gp = nums(g.a.pos, [0, 0, 0]), gq = qnorm(nums(g.a.quat, [1, 0, 0, 0])); source += tri.length / 9;
        const fl = M.flat && M.flat[g.a.mesh]; if (fl) for (let i = 0; i < tri.length; i += 3) if (tri[i + 1] > fl.y[0] && tri[i + 1] < fl.y[1] && tri[i + 2] > fl.z[0] && tri[i + 2] < fl.z[1] && Math.abs(tri[i]) > fl.x[0] && Math.abs(tri[i]) < fl.x[1]) tri[i] = Math.sign(tri[i]) * fl.to;
        for (let i = 0; i < tri.length; i += 3) { const v = qrot(q, qrot(gq, [tri[i], tri[i + 1], tri[i + 2]]).map((c, k) => c + gp[k])); tri[i] = v[0] + p[0]; tri[i + 1] = v[1] + p[1]; tri[i + 2] = v[2] + p[2]; }
        const mat = g.a.material || defMat, kind = M.light ? (M.light.test(b.a.name) ? 1 : 0) : (mat === M.lightMat ? 1 : 0);
        parts.push({ bone: me, kind, mesh: weld(tri) });
      }
      walk(b, me, q, p, fused || !!(M.fuse && M.fuse.test(b.a.name)));
    }
  })(find(mj, 'worldbody')[0], -1, [1, 0, 0, 0], [0, 0, 0], false);
  // stand on z = 0, pelvis over the origin
  let minZ = 1e9; for (const pt of parts) for (let i = 2; i < pt.mesh.p.length; i += 3) minZ = Math.min(minZ, pt.mesh.p[i]);
  const off = [bones[0].wp[0], bones[0].wp[1], minZ]; bones.forEach((b) => { b.wp = b.wp.map((v, k) => v - off[k]); }); parts.forEach((pt) => { for (let i = 0; i < pt.mesh.p.length; i++) pt.mesh.p[i] -= off[i % 3]; });
  let maxZ = 0; for (const pt of parts) for (let i = 2; i < pt.mesh.p.length; i += 3) maxZ = Math.max(maxZ, pt.mesh.p[i]);
  const Q = 4000;   // 0.25 mm
  const lods = M.budget.map((budget) => {
    const run = (err) => parts.map((pt) => MS.simplify(pt.mesh.idx, pt.mesh.p, 3, 0, err, ['ErrorAbsolute', 'Prune'])[0]);
    let lo = 0, hi = 0.05, best = null; for (let it = 0; it < 22; it++) { const mid = (lo + hi) / 2, r = run(mid), n = r.reduce((s, x) => s + x.length / 3, 0); if (n > budget) lo = mid; else { hi = mid; best = { r, err: mid, n }; } }
    if (!best) { const r = run(hi); best = { r, err: hi, n: r.reduce((s, x) => s + x.length / 3, 0) }; }
    // one vertex list, ordered by kind (two draw groups); a vertex is shared only inside its bone and kind
    const P = [], Bn = [], I = [[], []], seen = new Map();
    parts.map((pt, k) => k).sort((a, b) => parts[a].kind - parts[b].kind || a - b).forEach((k) => { const pt = parts[k], ix = best.r[k]; for (let i = 0; i < ix.length; i += 3) { const tri = []; for (let c = 0; c < 3; c++) { const v = ix[i + c] * 3, x = Math.round(pt.mesh.p[v] * Q), y = Math.round(pt.mesh.p[v + 1] * Q), z = Math.round(pt.mesh.p[v + 2] * Q), key = pt.bone + '/' + pt.kind + '/' + x + ',' + y + ',' + z; let id = seen.get(key); if (id === undefined) { id = Bn.length; seen.set(key, id); P.push(x, y, z); Bn.push(pt.bone); } tri.push(id); } if (tri[0] !== tri[1] && tri[1] !== tri[2] && tri[0] !== tri[2]) I[pt.kind].push(...tri); } });
    const idx = I[0].concat(I[1]), b64 = (a) => Buffer.from(a).toString('base64'), leb = (o, v) => { while (v > 127) { o.push((v & 127) | 128); v >>>= 7; } o.push(v); };
    const bi = [], bp = [], bb = []; let next = 0;
    for (const v of idx) { if (v > next) throw new Error('vertex order'); leb(bi, next - v); if (v === next) next++; }
    for (let v = 0; v < Bn.length; v++) for (let c = 0; c < 3; c++) { const d = P[v * 3 + c] - (v ? P[v * 3 - 3 + c] : 0); leb(bp, d < 0 ? -2 * d - 1 : 2 * d); }
    for (let v = 0; v < Bn.length;) { let e = v; while (e < Bn.length && Bn[e] === Bn[v]) e++; bb.push(Bn[v]); leb(bb, e - v); v = e; }
    return { tris: idx.length / 3, verts: Bn.length, err: +(best.err * 1000).toFixed(2), groups: [I[0].length, I[1].length], n: Bn.length, p: b64(bp), b: b64(bb), i: b64(bi) };
  });
  const r5 = (v) => +v.toFixed(5);
  out.models[M.id] = { height: r5(maxZ), q: Q, bones: bones.map((b) => { const pq = b.parent < 0 ? [1, 0, 0, 0] : bones[b.parent].wq, pp = b.parent < 0 ? [0, 0, 0] : bones[b.parent].wp, lp = qrot(qinv(pq), b.wp.map((v, k) => v - pp[k])), lq = qmul(qinv(pq), b.wq); return { n: b.name, p: b.parent, t: lp.map(r5), q: lq.map(r5), j: b.joint, a: b.axis, r: b.range }; }), lods: lods.map((l) => ({ groups: l.groups, n: l.n, p: l.p, b: l.b, i: l.i })) };
  report.push(M.id + ' (' + M.dir + '): ' + bones.length + ' bones, height ' + maxZ.toFixed(3) + ' m, ' + source + ' source triangles; ' + lods.map((l) => l.tris + ' triangles / ' + l.verts + ' vertices (error ' + l.err + ' mm)').join('; '));
}
const file = path.join(root, 'assets/robots.json'), sfile = path.join(root, 'assets/robots.sources.json'), json = JSON.stringify(out);
if (fs.existsSync(sfile)) { const old = JSON.parse(fs.readFileSync(sfile, 'utf8')).files; for (const k in sources.files) if (old[k] && old[k] !== sources.files[k]) console.warn('CHANGED since the recorded run: ' + k); }
fs.writeFileSync(file, json); fs.writeFileSync(sfile, JSON.stringify(sources, null, 1) + '\n');
report.forEach((r) => console.log(r)); console.log('assets/robots.json', (json.length / 1024).toFixed(0) + ' KB;', Object.keys(sources.files).length, 'source files recorded in assets/robots.sources.json');
