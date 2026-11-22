// Checks a .glb against docs/avatar-contract.md without rendering it: node cinematic/tools/check-avatar.mjs <file.glb>
import fs from 'node:fs';
const f = process.argv[2] || new URL('../assets/avatar-placeholder.glb', import.meta.url).pathname, b = fs.readFileSync(f);
if (b.readUInt32LE(0) !== 0x46546C67 || b.readUInt32LE(4) !== 2) { console.error('not a glTF 2.0 binary'); process.exit(1); }
const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')), names = (g.nodes || []).map((n) => (n.name || '').toLowerCase().replace(/^mixamorig:?|[\s_.-]/g, ''));
const need = ['hips', 'spine', 'chest', 'neck', 'head', 'leftUpperArm', 'leftLowerArm', 'leftHand', 'rightUpperArm', 'rightLowerArm', 'rightHand', 'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot'];
const targets = new Set(); (g.meshes || []).forEach((m) => ((m.extras && m.extras.targetNames) || []).forEach((t) => targets.add(t)));
const vis = ['sil', 'PP', 'FF', 'TH', 'DD', 'kk', 'CH', 'SS', 'nn', 'RR', 'aa', 'E', 'I', 'O', 'U'].map((v) => 'viseme_' + v), min = ['jawOpen', 'eyeBlinkLeft', 'eyeBlinkRight', 'mouthSmileLeft', 'mouthSmileRight', 'browInnerUp'];
let tris = 0; (g.meshes || []).forEach((m) => m.primitives.forEach((p) => { tris += (p.indices != null ? g.accessors[p.indices].count : g.accessors[p.attributes.POSITION].count) / 3; }));
const ext = g.extensionsRequired || [], problems = [];
const miss = need.filter((n) => !names.includes(n.toLowerCase())); if (miss.length) problems.push('missing bones: ' + miss.join(', '));
const mv = vis.concat(min).filter((t) => !targets.has(t)); if (mv.length) problems.push('missing morph targets: ' + mv.join(', '));
if ((g.skins || []).length !== 1) problems.push('skins: ' + (g.skins || []).length + ' (one expected)');
if (tris > 60000) problems.push('triangles: ' + tris + ' (> 60000)'); if (b.length > 8e6) problems.push('size: ' + (b.length / 1e6).toFixed(1) + ' MB (> 8)');
if ((g.images || []).length > 2) problems.push('textures: ' + g.images.length + ' images (> 2)'); if (ext.length) problems.push('required extensions not bundled: ' + ext.join(', '));
const ex = g.asset.extras || {}; ['subject', 'consent', 'source', 'licence', 'synthetic'].forEach((k) => { if (ex[k] == null) problems.push('asset.extras.' + k + ' missing'); });
console.log(JSON.stringify({ file: f, bytes: b.length, triangles: tris, bones: need.length - miss.length + '/' + need.length, morphTargets: targets.size, clips: (g.animations || []).map((a) => a.name), extras: ex, problems }, null, 1));
process.exit(problems.length ? 1 : 0);
