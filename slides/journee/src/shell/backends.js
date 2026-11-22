// Two renderers behind one interface: WebGL (three.js) and plain Canvas2D (fallback).
// Both draw the same sprite list: a textured quad per sprite (two skins crossfaded), a soft shadow
// projected on the wall, and edges as thin quads. Painter's order by z, no depth buffer.
(function () {
  'use strict';
  var SHADOW = [0.004, 0.02, 0.2];
  function order(sprites) {
    var list = [];
    for (var i = 0; i < sprites.length; i++) if (sprites[i].cur.a > 0.004 && sprites[i].skinA) list.push(sprites[i]);
    list.sort(function (a, b) { return (a.cur.z - b.cur.z) || (a.i - b.i); });
    return list;
  }
  // Shadow geometry from height z: offset, blur and strength.
  function shadowOf(c) { var z = Math.max(0, c.z); return { dx: 3 + 0.11 * z, dy: 6 + 0.17 * z, blur: 12 + 0.2 * z, k: 0.26 / (1 + z / 500) }; }

  function gl(canvas, THREE, o) {
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false });
    var g = renderer.getContext();
    var info = '';
    try { var ext = g.getExtension('WEBGL_debug_renderer_info'); info = ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); } catch (e) { info = 'unknown'; }
    var software = /swiftshader|llvmpipe|software|softpipe/i.test(info);
    renderer.setClearColor(new THREE.Color(o.bg), 1);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // shaders write display values directly
    var scene = new THREE.Scene();
    var plane = new THREE.PlaneGeometry(1, 1);
    var maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    var blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = true;

    var VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
    var FS_SPRITE = 'uniform sampler2D tA; uniform sampler2D tB; uniform float mixv; uniform float alpha; varying vec2 vUv;' +
      'void main(){ vec4 a = texture2D(tA, vUv); vec4 b = texture2D(tB, vUv); gl_FragColor = mix(a, b, mixv) * alpha; }';
    var FS_SHADOW = 'uniform vec2 size; uniform float radius; uniform float blur; uniform float alpha; uniform vec3 color; varying vec2 vUv;' +
      'void main(){ vec2 p = (vUv - 0.5) * (size + 4.0 * blur); vec2 q = abs(p) - size * 0.5 + radius; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;' +
      ' float m = 1.0 - smoothstep(-blur, blur, d); gl_FragColor = vec4(color, 1.0) * (alpha * m * m); }';
    var FS_EDGE = 'varying vec4 vColor; varying vec2 vDash; void main(){ if (vDash.y > 0.5 && mod(vDash.x, 18.0) > 10.0) discard; gl_FragColor = vec4(vColor.rgb, 1.0) * vColor.a; }';
    var VS_EDGE = 'attribute vec4 ecolor; attribute vec2 dash; varying vec4 vColor; varying vec2 vDash; void main(){ vColor = ecolor; vDash = dash; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
    function mat(fs, uniforms) {
      return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: uniforms, transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
    }
    var nodes = [];
    function setSprites(sprites) {
      nodes.forEach(function (n) { scene.remove(n.mesh); scene.remove(n.shadow); n.mesh.material.dispose(); n.shadow.material.dispose(); });
      nodes = sprites.map(function (sp) {
        var m = new THREE.Mesh(plane, mat(FS_SPRITE, { tA: { value: blank }, tB: { value: blank }, mixv: { value: 0 }, alpha: { value: 0 } }));
        var s = new THREE.Mesh(plane, mat(FS_SHADOW, { size: { value: new THREE.Vector2(1, 1) }, radius: { value: 0 }, blur: { value: 10 }, alpha: { value: 0 }, color: { value: new THREE.Vector3(SHADOW[0], SHADOW[1], SHADOW[2]) } }));
        m.visible = s.visible = false; m.frustumCulled = s.frustumCulled = false;
        scene.add(s); scene.add(m);
        return { mesh: m, shadow: s };
      });
    }
    // Edges: one dynamic geometry of quads.
    var MAXE = 600;
    var egeo = new THREE.BufferGeometry();
    var epos = new Float32Array(MAXE * 4 * 3), ecol = new Float32Array(MAXE * 4 * 4), edash = new Float32Array(MAXE * 4 * 2), eidx = new Uint16Array(MAXE * 6);
    for (var i = 0; i < MAXE; i++) { eidx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6); }
    egeo.setAttribute('position', new THREE.BufferAttribute(epos, 3).setUsage(THREE.DynamicDrawUsage));
    egeo.setAttribute('ecolor', new THREE.BufferAttribute(ecol, 4).setUsage(THREE.DynamicDrawUsage));
    egeo.setAttribute('dash', new THREE.BufferAttribute(edash, 2).setUsage(THREE.DynamicDrawUsage));
    egeo.setIndex(new THREE.BufferAttribute(eidx, 1));
    var emat = new THREE.ShaderMaterial({ vertexShader: VS_EDGE, fragmentShader: FS_EDGE, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    var emesh = new THREE.Mesh(egeo, emat); emesh.frustumCulled = false; emesh.renderOrder = 1; scene.add(emesh);

    function tex(sk) {
      if (!sk) return blank;
      if (!sk.tex) {
        var t = new THREE.CanvasTexture(sk.canvas);
        t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = true; t.generateMipmaps = true;
        t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = maxAniso;
        sk.tex = t;
      }
      return sk.tex;
    }
    canvas.addEventListener('webglcontextlost', function (ev) { ev.preventDefault(); if (o.onLost) o.onLost(); });

    return {
      name: 'webgl', detail: info, software: software,
      setSprites: setSprites,
      resize: function (k) { var pr = Math.min(2, Math.max(0.5, k * (window.devicePixelRatio || 1))); if (software) pr = Math.min(pr, 1); renderer.setPixelRatio(pr); renderer.setSize(o.W, o.H, false); },
      dropSkin: function (sk) { if (sk.tex) { sk.tex.dispose(); sk.tex = null; } },
      warm: function (sk) { renderer.initTexture(tex(sk)); },
      render: function (sprites, edges, camera, byId) {
        var list = order(sprites);
        for (var i = 0; i < nodes.length; i++) { nodes[i].mesh.visible = false; nodes[i].shadow.visible = false; }
        for (var r = 0; r < list.length; r++) {
          var sp = list[r], c = sp.cur, n = nodes[sp.i], a = c.a * sp.dim, hs = 1 + 0.07 * sp.hover;
          var w = c.w * c.s * hs, h = c.h * c.s * hs;
          n.mesh.visible = true; n.mesh.position.set(c.x, -c.y, c.z); n.mesh.rotation.z = -c.rot; n.mesh.scale.set(w, h, 1); n.mesh.renderOrder = 10 + r * 2 + 1;
          var u = n.mesh.material.uniforms; u.tA.value = tex(sp.skinA); u.tB.value = sp.skinB ? tex(sp.skinB) : blank; u.mixv.value = sp.skinB ? sp.mix : 0; u.alpha.value = a;
          if (sp.shadowNow && a > 0.02) {
            var sh = shadowOf(c), su = n.shadow.material.uniforms;
            n.shadow.visible = true; n.shadow.position.set(c.x + sh.dx, -(c.y + sh.dy), 0.5); n.shadow.rotation.z = -c.rot;
            n.shadow.scale.set(w + 4 * sh.blur, h + 4 * sh.blur, 1); n.shadow.renderOrder = 10 + r * 2;
            su.size.value.set(w, h); su.radius.value = sp.shape === 'circle' ? Math.min(w, h) / 2 : Math.min(sp.radius * c.s, Math.min(w, h) / 2); su.blur.value = sh.blur; su.alpha.value = sh.k * a;
          }
        }
        var ne = 0;
        edges.forEach(function (e) {
          var A = byId[e.a], B = byId[e.b]; if (!A || !B || ne >= MAXE) return;
          var al = e.cur * Math.min(A.cur.a * A.dim, B.cur.a * B.dim); if (al < 0.01) return;
          var ax = A.cur.x, ay = -A.cur.y, az = A.cur.z, bx = B.cur.x, by = -B.cur.y, bz = B.cur.z;
          var dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1, nx = -dy / len * e.width / 2, ny = dx / len * e.width / 2;
          var p = ne * 12, q = ne * 16, d = ne * 8;
          epos[p] = ax + nx; epos[p + 1] = ay + ny; epos[p + 2] = az; epos[p + 3] = ax - nx; epos[p + 4] = ay - ny; epos[p + 5] = az;
          epos[p + 6] = bx + nx; epos[p + 7] = by + ny; epos[p + 8] = bz; epos[p + 9] = bx - nx; epos[p + 10] = by - ny; epos[p + 11] = bz;
          for (var k = 0; k < 4; k++) { ecol[q + k * 4] = e.color[0]; ecol[q + k * 4 + 1] = e.color[1]; ecol[q + k * 4 + 2] = e.color[2]; ecol[q + k * 4 + 3] = al; edash[d + k * 2] = k < 2 ? 0 : len; edash[d + k * 2 + 1] = e.dash ? 1 : 0; }
          ne++;
        });
        egeo.setDrawRange(0, ne * 6);
        egeo.attributes.position.needsUpdate = true; egeo.attributes.ecolor.needsUpdate = true; egeo.attributes.dash.needsUpdate = true;
        renderer.render(scene, camera);
      },
      dispose: function () { nodes.forEach(function (n) { n.mesh.material.dispose(); n.shadow.material.dispose(); }); plane.dispose(); egeo.dispose(); emat.dispose(); renderer.dispose(); },
    };
  }

  // Plain 2D fallback: same poses, affine approximation of the perspective (exact when the camera is frontal).
  function c2d(canvas, o) {
    var ctx = canvas.getContext('2d');
    var pr = 1;
    function rr(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
    return {
      name: '2d', detail: 'Canvas2D fallback', software: true,
      setSprites: function () {},
      resize: function (k) { pr = Math.min(2, Math.max(0.5, k * (window.devicePixelRatio || 1))); canvas.width = Math.round(o.W * pr); canvas.height = Math.round(o.H * pr); },
      dropSkin: function () {},
      warm: function () {},
      render: function (sprites, edges, camera, byId) {
        ctx.setTransform(pr, 0, 0, pr, 0, 0);
        ctx.globalAlpha = 1; ctx.fillStyle = o.bg; ctx.fillRect(0, 0, o.W, o.H);
        var list = order(sprites), pos = {};
        function place(sp) { var c = sp.cur, p = o.project(c.x, c.y, c.z), q = o.project(c.x + 100, c.y, c.z); return { x: p[0], y: p[1], k: Math.hypot(q[0] - p[0], q[1] - p[1]) / 100 }; }
        list.forEach(function (sp) { pos[sp.id] = place(sp); });
        ctx.lineCap = 'round';
        edges.forEach(function (e) {
          var A = byId[e.a], B = byId[e.b]; if (!A || !B) return;
          var al = e.cur * Math.min(A.cur.a * A.dim, B.cur.a * B.dim); if (al < 0.01) return;
          var pa = pos[e.a] || place(A), pb = pos[e.b] || place(B);
          ctx.globalAlpha = al; ctx.strokeStyle = 'rgb(' + Math.round(e.color[0] * 255) + ',' + Math.round(e.color[1] * 255) + ',' + Math.round(e.color[2] * 255) + ')';
          ctx.lineWidth = e.width * pa.k; ctx.setLineDash(e.dash ? [10, 8] : []);
          ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
        });
        ctx.setLineDash([]);
        list.forEach(function (sp) {
          var c = sp.cur, p = pos[sp.id], a = c.a * sp.dim, hs = 1 + 0.07 * sp.hover, w = c.w * c.s * p.k * hs, h = c.h * c.s * p.k * hs;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(c.rot);
          if (sp.shadowNow && a > 0.02) {
            var sh = shadowOf(c);
            ctx.save(); ctx.globalAlpha = a; ctx.shadowColor = 'rgba(1,5,51,' + (sh.k * 1.5).toFixed(3) + ')'; ctx.shadowBlur = sh.blur * 1.6 * pr; ctx.shadowOffsetX = sh.dx * pr; ctx.shadowOffsetY = sh.dy * pr;
            ctx.fillStyle = '#fff';
            if (sp.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, Math.min(w, h) / 2 - 1, 0, 6.2832); } else rr(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2, Math.max(0, sp.radius * c.s * p.k - 1));
            ctx.fill(); ctx.restore();
          }
          var m = sp.skinB ? sp.mix : 0;
          ctx.globalAlpha = a * (sp.skinB ? 1 - m * m : 1); ctx.drawImage(sp.skinA.canvas, -w / 2, -h / 2, w, h);
          if (sp.skinB && m > 0) { ctx.globalAlpha = a * m; ctx.drawImage(sp.skinB.canvas, -w / 2, -h / 2, w, h); }
          ctx.restore();
        });
        ctx.globalAlpha = 1;
      },
      dispose: function () {},
    };
  }

  window.SlideBackends = { gl: gl, c2d: c2d };
})();
