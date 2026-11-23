// Sky, day parts and the shared atmosphere uniforms.
// Sun travels low over the river (+x). Three day parts; every value interpolates.
// rain: share of the streak budget shown (light rain of a late November day, never a storm).
const DAYPARTS = {
  golden: { sunEl: 7.5, sunAz: -14, sun: [1.0, 0.56, 0.26], sunK: 3.4, zen: [0.16, 0.30, 0.60], hor: [1.0, 0.60, 0.34], glow: [1.0, 0.45, 0.16], fog: [0.62, 0.44, 0.34], fogD: 0.0007, amb: 0.8, lamps: 0.45, city: 0.3, stars: 0, expo: 0.72, cloud: [1.0, 0.62, 0.45], tint: [1.04, 1.0, 0.94], rain: 0.5 },
  blue: { sunEl: -5, sunAz: -14, sun: [0.42, 0.52, 0.9], sunK: 0.9, zen: [0.02, 0.05, 0.17], hor: [0.13, 0.19, 0.42], glow: [0.75, 0.3, 0.16], fog: [0.07, 0.11, 0.25], fogD: 0.0011, amb: 0.6, lamps: 1.0, city: 1.0, stars: 0, expo: 1.05, cloud: [0.22, 0.22, 0.38], tint: [0.95, 1.0, 1.08], rain: 0.65 },
  night: { sunEl: -18, sunAz: -14, sun: [0.45, 0.55, 0.85], sunK: 0.55, zen: [0.002, 0.004, 0.014], hor: [0.014, 0.02, 0.05], glow: [0.06, 0.04, 0.04], fog: [0.012, 0.017, 0.04], fogD: 0.0013, amb: 0.45, lamps: 1.25, city: 1.25, stars: 0.05, expo: 1.2, cloud: [0.05, 0.055, 0.1], tint: [0.94, 1.0, 1.1], rain: 0.8 }
};
const DAY_KEYS = ['sunEl', 'sunAz', 'sunK', 'fogD', 'amb', 'lamps', 'city', 'stars', 'expo', 'rain'], DAY_VEC = ['sun', 'zen', 'hor', 'glow', 'fog', 'cloud', 'tint'];
function dayMix(a, b, t) { const o = {}; DAY_KEYS.forEach((k) => { o[k] = lerp(a[k], b[k], t); }); DAY_VEC.forEach((k) => { o[k] = a[k].map((v, i) => lerp(v, b[k][i], t)); }); return o; }

// Shared uniforms: the sky dome, the river and the post chain read the same objects.
const ATM = {
  uSunDir: { value: V3(1, 0.1, 0) }, uSunCol: { value: col(1, 0.6, 0.3) }, uZen: { value: col(0.2, 0.3, 0.6) }, uHor: { value: col(1, 0.6, 0.35) },
  uGlow: { value: col(1, 0.45, 0.16) }, uCloud: { value: col(1, 0.6, 0.45) }, uStars: { value: 0 }, uDisc: { value: 1 }, uTime: { value: 0 }, uFogCol: { value: col(0.8, 0.56, 0.42) }, uFogD: { value: 0.0013 },
  uCity: { value: 0.3 }, uLamps: { value: 0.45 }
};
const SKY_GLSL = `
uniform vec3 uSunDir, uSunCol, uZen, uHor, uGlow, uCloud; uniform float uStars, uTime, uDisc;
float sHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float sNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(sHash(i), sHash(i+vec2(1,0)), f.x), mix(sHash(i+vec2(0,1)), sHash(i+vec2(1,1)), f.x), f.y); }
float sFbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * sNoise(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }
// Sky radiance for a view direction. sun: 0 hides the disc (reflections on rough things).
vec3 skyColor(vec3 d, float sun){
  float y = max(d.y, 0.0), sd = max(dot(d, uSunDir), 0.0);
  vec3 c = mix(uHor, uZen, pow(y, 0.45));
  vec2 flatDir = normalize(d.xz + 1e-5), sunFlat = normalize(uSunDir.xz + 1e-5);
  float toward = pow(max(dot(flatDir, sunFlat), 0.0), 3.0);
  c += uGlow * toward * exp(-y * 7.0) * 0.9;                       // the warm band above the sunset
  c += uSunCol * (pow(sd, 24.0) * 0.5 + pow(sd, 400.0) * 3.0 * uDisc) * step(-0.12, uSunDir.y + 0.12);
  if (sun * uDisc > 0.5) c += uSunCol * smoothstep(0.99972, 0.99988, sd) * 40.0 * smoothstep(-0.02, 0.01, d.y);
  // a broken cloud deck (it rains), lit from below near the sun
  vec2 q = d.xz / (y + 0.12) * 0.9 + vec2(uTime * 0.004, 0.0);
  float cl = smoothstep(0.38, 0.74, sFbm(q * 1.3)) * smoothstep(0.0, 0.14, d.y) * 0.85;
  vec3 cc = uCloud * (0.55 + 1.3 * toward * exp(-y * 3.0)) + uHor * 0.15;
  c = mix(c, cc, cl);
  // stars
  vec2 sp = d.xz / (abs(d.y) + 0.35) * 190.0; float st = sHash(floor(sp));
  c += vec3(0.8, 0.85, 1.0) * step(0.9965, st) * uStars * (1.0 - cl) * smoothstep(0.02, 0.3, d.y) * (0.5 + 0.5 * sin(uTime * 2.0 + st * 90.0));
  // below the horizon: a dim mirror of the horizon, so reflections never show a hard black half
  if (d.y < 0.0) c = mix(uHor * 0.35 + uGlow * toward * 0.25, uHor * 0.12, smoothstep(0.0, -0.4, d.y));
  return c;
}`;
function makeSky() {
  const m = new THREE.ShaderMaterial({ uniforms: ATM, side: THREE.BackSide, depthWrite: false, depthTest: true,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: SKY_GLSL + 'varying vec3 vD; void main(){ gl_FragColor = vec4(skyColor(normalize(vD), 1.0), 1.0); }' });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), m); s.frustumCulled = false; s.renderOrder = -10; s.userData.sky = true; return s;
}
