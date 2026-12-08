// Render pipeline: HDR scene (MSAA) -> planar reflection for wet ground -> atmosphere + depth of field
// -> bloom -> light shafts -> film grade (tone curve, split tone, vignette, grain) with an ink-line mix
// used by the transition. Written against three.js core only.
const QUALITY = {
  high: { scale: 1, dpr: 2, msaa: 4, shadow: 4096, refl: 0.5, dof: 22, bloom: 5, rays: 40, rain: 1300 },
  medium: { scale: 0.85, dpr: 1.5, msaa: 2, shadow: 2048, refl: 0.33, dof: 0, bloom: 4, rays: 24, rain: 700 },
  low: { scale: 0.62, dpr: 1, msaa: 0, shadow: 1024, refl: 0, dof: 0, bloom: 3, rays: 0, rain: 250 }
};
const FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH_GLSL = `
uniform sampler2D tDepth; uniform mat4 uInvVP; uniform vec3 uCam; uniform float uNear, uFar;
vec3 worldAt(vec2 uv, float d){ vec4 p = uInvVP * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
float viewDist(float d){ return uNear * uFar / (uFar - d * (uFar - uNear)); }`;

function makePost(renderer) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), fsScene = new THREE.Scene(); fsScene.add(tri); tri.frustumCulled = false;
  const P = { q: QUALITY.high, w: 2, h: 2, ink: 0, focus: 60, aperture: 1, reflMatrix: new THREE.Matrix4(), reflTex: { value: null }, reflOn: { value: 0 }, wet: { value: 0.6 } };
  let rtScene, rtA, rtRays, rtRefl, mips = [];
  const HF = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
  const mat = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms: uniforms, depthTest: false, depthWrite: false });
  const DU = () => ({ tDepth: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uCam: { value: V3(0, 0, 0) }, uNear: { value: 1 }, uFar: { value: 4000 } });

  // Atmosphere (distance + height haze, warmer towards the sun) and a gather depth of field.
  const mA = mat(`
    #define TAPS __TAPS__
    varying vec2 vUv; uniform sampler2D tColor; uniform vec2 uPx; uniform float uFocus, uAperture, uFogD; uniform vec3 uFogCol, uSunDir, uSunCol;
    ${DEPTH_GLSL}
    vec4 shade(vec2 uv, out float dist){
      vec4 c = texture2D(tColor, uv); float d = texture2D(tDepth, uv).r; dist = viewDist(d);
      if (d < 0.99999) {
        vec3 wp = worldAt(uv, d), ray = normalize(wp - uCam);
        float hf = exp(-max(0.5 * (wp.y + uCam.y), 0.0) * 0.012), f = 1.0 - exp(-dist * uFogD * (0.35 + 0.65 * hf));
        vec3 fc = uFogCol * (1.0 + 1.6 * pow(max(dot(ray, uSunDir), 0.0), 6.0) * step(0.0, uSunDir.y + 0.05));
        c.rgb = mix(c.rgb, fc, f);
      }
      return c;
    }
    void main(){
      float dist; vec4 c = shade(vUv, dist);
      #if TAPS > 0
      float coc = clamp((dist - uFocus) / max(dist, 1.0) * 0.62 + max(uFocus * 0.45 - dist, 0.0) / uFocus * 2.0, -1.0, 1.0) * uAperture;
      float rad = abs(coc) * 8.0;
      if (rad > 0.6) {
        vec3 acc = c.rgb; float w = 1.0, a = 0.0;
        for (int i = 1; i <= TAPS; i++) {
          float r = sqrt(float(i) / float(TAPS)) * rad; a += 2.39996;
          vec2 uv = vUv + vec2(cos(a), sin(a)) * r * uPx; float d2; vec4 s = shade(uv, d2);
          float c2 = abs(clamp((d2 - uFocus) / max(d2, 1.0) * 0.62, -1.0, 1.0)) * uAperture * 8.0;
          float k = d2 > dist ? 1.0 : smoothstep(r - 1.5, r + 1.5, c2 + 1.0);   // sharp things in front do not smear
          k *= 1.0 + 0.6 * smoothstep(1.5, 6.0, max(s.r, max(s.g, s.b)));        // highlights weigh more: round bokeh
          acc += s.rgb * k; w += k;
        }
        c.rgb = acc / w;
      }
      #endif
      gl_FragColor = c;
    }`, Object.assign({ tColor: { value: null }, uPx: { value: new THREE.Vector2() }, uFocus: { value: 60 }, uAperture: { value: 1 }, uFogD: ATM.uFogD, uFogCol: ATM.uFogCol, uSunDir: ATM.uSunDir, uSunCol: ATM.uSunCol }, DU()));

  // Bloom: soft threshold, 13-tap downsample chain, tent upsample.
  const mDown = mat(`varying vec2 vUv; uniform sampler2D tColor; uniform vec2 uPx; uniform float uFirst;
    vec3 S(vec2 o){ return texture2D(tColor, vUv + o * uPx).rgb; }
    void main(){
      vec3 a = S(vec2(-2,-2)), b = S(vec2(0,-2)), c = S(vec2(2,-2)), d = S(vec2(-2,0)), e = S(vec2(0,0)), f = S(vec2(2,0)), g = S(vec2(-2,2)), h = S(vec2(0,2)), i = S(vec2(2,2)),
           j = S(vec2(-1,-1)), k = S(vec2(1,-1)), l = S(vec2(-1,1)), m = S(vec2(1,1));
      vec3 o = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
      if (uFirst > 0.5) { float br = max(o.r, max(o.g, o.b)); o *= smoothstep(1.1, 3.0, br); o = min(o, vec3(30.0)); }
      gl_FragColor = vec4(o, 1.0);
    }`, { tColor: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
  const mUp = mat(`varying vec2 vUv; uniform sampler2D tColor; uniform vec2 uPx;
    void main(){ vec3 o = vec3(0.0); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { float w = (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0); o += texture2D(tColor, vUv + vec2(float(x), float(y)) * uPx).rgb * w; } gl_FragColor = vec4(o / 16.0, 1.0); }`,
  { tColor: { value: null }, uPx: { value: new THREE.Vector2() } });
  mUp.blending = THREE.AdditiveBlending; mUp.transparent = true;

  // Light shafts: sky brightness around the sun, smeared away from it.
  const mRays = mat(`
    #define RTAPS __RTAPS__
    varying vec2 vUv; uniform sampler2D tColor, tDepth; uniform vec2 uSun; uniform float uK;
    void main(){
      vec2 d = (uSun - vUv) / float(RTAPS) * 0.9; vec2 uv = vUv; vec3 acc = vec3(0.0); float w = 1.0;
      for (int i = 0; i < RTAPS; i++) { uv += d; float sky = step(0.99999, texture2D(tDepth, uv).r); vec3 c = texture2D(tColor, uv).rgb; acc += min(c, vec3(2.5)) * sky * w; w *= 0.965; }
      float fall = smoothstep(1.1, 0.1, distance(vUv, uSun));
      gl_FragColor = vec4(acc / float(RTAPS) * uK * fall, 1.0);
    }`, { tColor: { value: null }, tDepth: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uK: { value: 0 } });

  // Final: bloom + shafts, exposure, filmic curve, split tone, vignette, grain, slight fringe, ink mix, alpha kept.
  const mF = mat(`
    varying vec2 vUv; uniform sampler2D tColor, tBloom, tRays, tScene; uniform vec2 uPx; uniform float uExpo, uInk, uTime, uBloomK, uFade, uGrain; uniform vec3 uTint; uniform vec4 uInkBox;
    ${DEPTH_GLSL}
    vec3 curve(vec3 x){ x = max(x, 0.0); return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    float h21(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
    vec3 nrm(vec2 uv){ float d = texture2D(tDepth, uv).r; vec3 p = worldAt(uv, d); vec3 px = worldAt(uv + vec2(uPx.x, 0.0), texture2D(tDepth, uv + vec2(uPx.x, 0.0)).r), py = worldAt(uv + vec2(0.0, uPx.y), texture2D(tDepth, uv + vec2(0.0, uPx.y)).r); return normalize(cross(px - p, py - p)); }
    void main(){
      vec2 c2 = vUv - 0.5; float r2 = dot(c2, c2);
      vec2 fr = c2 * r2 * 0.006;
      vec3 col = vec3(texture2D(tColor, vUv + fr).r, texture2D(tColor, vUv).g, texture2D(tColor, vUv - fr).b);
      float alpha = texture2D(tScene, vUv).a;
      col += texture2D(tBloom, vUv).rgb * uBloomK + texture2D(tRays, vUv).rgb;
      col *= uExpo * uTint;
      col = curve(col);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, 1.08);
      col += (vec3(0.0, 0.012, 0.03) * (1.0 - l) + vec3(0.03, 0.012, -0.01) * l) * 0.9;     // cool shadows, warm highlights
      col *= mix(1.0, 0.62, smoothstep(0.18, 0.75, r2 * 1.5));
      col = pow(col, vec3(1.0 / 2.2));
      col += (h21(vUv * vec2(1921.0, 1081.0) + fract(uTime) * 61.0) - 0.5) * uGrain;
      if (uInk > 0.001) {
        float t = 1.3, d0 = texture2D(tDepth, vUv).r; vec3 wp = worldAt(vUv, d0);
        float inside = step(uInkBox.x, wp.x) * step(wp.x, uInkBox.y) * step(uInkBox.z, wp.z) * step(wp.z, uInkBox.w) * step(-3.0, wp.y) * step(d0, 0.99999);
        float z0 = viewDist(d0), e = 0.0; vec3 n0 = nrm(vUv);
        for (int i = 0; i < 4; i++) {
          vec2 o = (i == 0 ? vec2(t, 0.0) : i == 1 ? vec2(-t, 0.0) : i == 2 ? vec2(0.0, t) : vec2(0.0, -t)) * uPx;
          float z1 = viewDist(texture2D(tDepth, vUv + o).r);
          e = max(e, smoothstep(0.004, 0.012, abs(z1 - z0) / z0));
          e = max(e, smoothstep(0.35, 0.7, 1.0 - dot(n0, nrm(vUv + o))) * 0.85);
        }
        vec3 paper = vec3(1.0), inkc = vec3(0.043, 0.051, 0.196);
        vec3 drawn = mix(paper, inkc, e * inside);
        col = mix(col, drawn, uInk); alpha = mix(alpha, 1.0, uInk);
      }
      alpha *= uFade; gl_FragColor = vec4(col * alpha, alpha);
    }`, Object.assign({ tColor: { value: null }, tBloom: { value: null }, tRays: { value: null }, tScene: { value: null }, uPx: { value: new THREE.Vector2() }, uExpo: { value: 1 }, uInk: { value: 0 }, uTime: ATM.uTime, uBloomK: { value: 0.32 }, uFade: { value: 1 }, uGrain: { value: 0.035 }, uTint: { value: V3(1, 1, 1) }, uInkBox: { value: new THREE.Vector4(-70, 92, -30, 62) } }, DU()));
  P.inkBox = mF.uniforms.uInkBox.value;
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;

  function pass(material, target) { tri.material = material; renderer.setRenderTarget(target); renderer.render(fsScene, cam); }
  function free() { [rtScene, rtA, rtRays, rtRefl].concat(mips).forEach((t) => { if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); } }); rtScene = rtA = rtRays = rtRefl = null; mips = []; }
  P.resize = function (w, h, q) {
    free(); P.q = q; P.w = Math.max(2, Math.round(w * q.scale)); P.h = Math.max(2, Math.round(h * q.scale));
    const dt = new THREE.DepthTexture(P.w, P.h); dt.type = THREE.UnsignedIntType; dt.minFilter = dt.magFilter = THREE.NearestFilter;
    rtScene = new THREE.WebGLRenderTarget(P.w, P.h, Object.assign({}, HF, { depthBuffer: true, depthTexture: dt, samples: q.msaa }));
    rtA = new THREE.WebGLRenderTarget(P.w, P.h, HF);
    let mw = P.w >> 1, mh = P.h >> 1; for (let i = 0; i < q.bloom && mw > 8 && mh > 8; i++) { mips.push(new THREE.WebGLRenderTarget(mw, mh, HF)); mw >>= 1; mh >>= 1; }
    if (q.rays) rtRays = new THREE.WebGLRenderTarget(P.w >> 2, P.h >> 2, HF);
    if (q.refl) { rtRefl = new THREE.WebGLRenderTarget(Math.round(P.w * q.refl), Math.round(P.h * q.refl), Object.assign({}, HF, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })); }
    P.reflTex.value = rtRefl ? rtRefl.texture : black; P.reflOn.value = rtRefl ? 1 : 0;
    mA.fragmentShader = mA.fragmentShader.replace(/#define TAPS \S+/, '#define TAPS ' + q.dof); mA.needsUpdate = true;
    mRays.fragmentShader = mRays.fragmentShader.replace(/#define RTAPS \S+/, '#define RTAPS ' + Math.max(1, q.rays)); mRays.needsUpdate = true;
  };
  const clipUp = [new THREE.Plane(V3(0, 1, 0), -0.06)], noClip = [];
  const vc = new THREE.PerspectiveCamera(), tmpV = V3(0, 0, 0), tmpT = V3(0, 0, 0), tmpU = V3(0, 0, 0), bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), vp = new THREE.Matrix4(), sunP = V3(0, 0, 0);
  // hide: objects not drawn in the mirror image (the reflecting grounds, particles, things below ground level).
  P.render = function (scene, camera, hide, o) {
    const q = P.q;
    if (rtRefl && camera.position.y > 0.2 && o.refl !== false) {
      tmpV.copy(camera.position); tmpV.y = -tmpV.y; camera.getWorldDirection(tmpT).add(camera.position); tmpT.y = -tmpT.y;
      tmpU.set(0, 1, 0).applyQuaternion(camera.quaternion); tmpU.y = -tmpU.y;
      vc.position.copy(tmpV); vc.up.copy(tmpU); vc.lookAt(tmpT); vc.fov = camera.fov; vc.aspect = camera.aspect; vc.near = camera.near; vc.far = camera.far;
      if (camera.view && camera.view.enabled) vc.setViewOffset(camera.view.fullWidth, camera.view.fullHeight, camera.view.offsetX, camera.view.offsetY, camera.view.width, camera.view.height); else vc.clearViewOffset();
      vc.updateProjectionMatrix(); vc.updateMatrixWorld(true);
      P.reflMatrix.copy(bias).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
      const vis = hide.map((h) => h.visible); hide.forEach((h) => { h.visible = false; });
      renderer.shadowMap.autoUpdate = false; renderer.clippingPlanes = clipUp; renderer.setRenderTarget(rtRefl); renderer.clear(); renderer.render(scene, vc); renderer.clippingPlanes = noClip; renderer.shadowMap.autoUpdate = true;
      hide.forEach((h, i) => { h.visible = vis[i]; });
    }
    renderer.setRenderTarget(rtScene); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, camera);
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
    [mA, mF].forEach((m) => { m.uniforms.tDepth.value = rtScene.depthTexture; m.uniforms.uInvVP.value.copy(vp); m.uniforms.uCam.value.copy(camera.position); m.uniforms.uNear.value = camera.near; m.uniforms.uFar.value = camera.far; });
    mA.uniforms.tColor.value = rtScene.texture; mA.uniforms.uPx.value.set(1 / P.w, 1 / P.h); mA.uniforms.uFocus.value = P.focus; mA.uniforms.uAperture.value = P.aperture * (P.ink > 0.5 ? 0 : 1);
    pass(mA, rtA);
    // bloom
    let src = rtA; mDown.uniforms.uFirst.value = 1;
    for (let i = 0; i < mips.length; i++) { mDown.uniforms.tColor.value = src.texture; mDown.uniforms.uPx.value.set(1 / src.width, 1 / src.height); pass(mDown, mips[i]); mDown.uniforms.uFirst.value = 0; src = mips[i]; }
    renderer.autoClear = false;
    for (let i = mips.length - 1; i > 0; i--) { mUp.uniforms.tColor.value = mips[i].texture; mUp.uniforms.uPx.value.set(1 / mips[i].width, 1 / mips[i].height); pass(mUp, mips[i - 1]); }
    renderer.autoClear = true;
    // light shafts
    let rays = black;
    if (rtRays) {
      sunP.copy(ATM.uSunDir.value).multiplyScalar(1000).add(camera.position).project(camera);
      const front = sunP.z < 1 && ATM.uSunDir.value.y > -0.06;
      mRays.uniforms.uK.value = front ? o.rays * clamp(1.3 - Math.max(Math.abs(sunP.x), Math.abs(sunP.y)) * 0.7, 0, 1) : 0;
      if (mRays.uniforms.uK.value > 0.001) { mRays.uniforms.tColor.value = rtScene.texture; mRays.uniforms.tDepth.value = rtScene.depthTexture; mRays.uniforms.uSun.value.set(sunP.x * 0.5 + 0.5, sunP.y * 0.5 + 0.5); pass(mRays, rtRays); rays = rtRays.texture; }
    }
    const u = mF.uniforms; u.tColor.value = rtA.texture; u.tScene.value = rtScene.texture; u.tBloom.value = mips.length ? mips[0].texture : black; u.tRays.value = rays; u.uPx.value.set(1 / P.w, 1 / P.h);
    u.uExpo.value = o.expo; u.uInk.value = P.ink; u.uFade.value = o.fade; u.uTint.value.fromArray(o.tint); u.uGrain.value = o.still ? 0 : 0.035;
    pass(mF, null);
  };
  P.dispose = function () { free(); [mA, mDown, mUp, mRays, mF].forEach((m) => m.dispose()); tri.geometry.dispose(); black.dispose(); };
  return P;
}

// Makes a standard material mirror the planar reflection (wet quay, polished floor). k: strength, puddles: 0..1.
// puddles > 0 is ground left out in the rain: damp (darker, glossier) everywhere, standing water in the hollows.
// puddles = 0 is a dry floor under a roof.
function reflective(m, post, k, puddles) {
  m.onBeforeCompile = function (sh) {
    sh.uniforms.tRefl = post.reflTex; sh.uniforms.uReflM = { value: post.reflMatrix }; sh.uniforms.uReflOn = post.reflOn; sh.uniforms.uWet = post.wet;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uReflM; varying vec4 vRefl; varying vec3 vWp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wpR = modelMatrix * vec4(transformed, 1.0); vWp = wpR.xyz; vRefl = uReflM * wpR;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tRefl; uniform float uReflOn, uWet; varying vec4 vRefl; varying vec3 vWp;\nfloat pHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\nfloat pNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(pHash(i), pHash(i+vec2(1,0)), f.x), mix(pHash(i+vec2(0,1)), pHash(i+vec2(1,1)), f.x), f.y); }')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat pud = smoothstep(0.56, 0.7, pNoise(vWp.xz * 0.045) * 0.65 + pNoise(vWp.xz * 0.013) * 0.45) * uWet * ' + puddles.toFixed(2) + ';\nfloat damp = uWet * ' + (puddles > 0 ? 1 : 0).toFixed(1) + ';\nroughnessFactor = mix(roughnessFactor * mix(1.0, 0.86, damp), 0.03, pud); diffuseColor.rgb *= mix(1.0, 0.5, damp) * mix(1.0, 0.5, pud);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, pud));')   // standing water lies flat
      .replace('#include <opaque_fragment>', 'vec3 vdir = normalize(vViewPosition); float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(vdir, normal), 0.0, 1.0), 5.0);\nvec2 ruv = vRefl.xy / vRefl.w + (normal.xy - vec2(0.0, 0.0)) * 0.012 * (1.0 - pud);\nvec3 rc = textureLod(tRefl, ruv, roughnessFactor * 6.0).rgb;\nfloat rk = uReflOn * ' + k.toFixed(2) + ' * mix(fres * (1.0 - roughnessFactor) * 1.6, fres * 1.4 + 0.1, pud);\noutgoingLight = mix(outgoingLight, rc, clamp(rk, 0.0, 0.95));\n#include <opaque_fragment>');
  };
  return m;
}
