// Copied from slides/usine/src/engine.js and adapted for this slide (flat world in stage-like coordinates,
// y pointing down; z-rotation; camera zoom-out on long travels; parts fade in without the "rise" entry).
// Line-drawing 3D engine: thick ink strokes with white hidden-surface fills, on WebGL (three.js)
// with a Canvas2D fallback. Parts are named drawings; a view is a set of part states plus a camera.
// Every value chases its target from wherever it currently is, so a transition can be interrupted
// at any moment without leaving an inconsistent state.
(function () {
  'use strict';
  var THREE = window.THREE;
  if (THREE.ColorManagement) THREE.ColorManagement.enabled = false; // colours are written as given (one accent ink, same as the labels)
  var W = 1920, H = 1080;
  var clamp = function (x, a, b) { return Math.min(b, Math.max(a, x)); };
  var lerp = function (a, b, k) { return a + (b - a) * k; };
  var ease = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var DEG = Math.PI / 180;
  var sstep = function (a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  var bell = function (k) { return sstep(0.04, 0.24, k) * (1 - sstep(0.7, 0.98, k)); }; // seen on the way, absent at both ends

  // ---------- pen: builds segments (lines) and triangles (white fills) in part-local space ----------
  function Pen(seed) {
    this.segs = []; this.tris = []; this.w = 1; this.wob = 0.3; this.fc = [1, 1, 1]; this.noFill = false;
    this.m = new THREE.Matrix4().makeScale(1, -1, 1); this.stack = []; this.s = seed || 1; this.sub = 7;
  }
  Pen.prototype.rnd = function () { this.s = (this.s * 16807) % 2147483647; return this.s / 2147483647 - 0.5; };
  Pen.prototype.tp = function (p) { var v = new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(this.m); return [v.x, v.y, v.z]; };
  // Run fn with a local transform: translate (x,y,z), yaw ry (rad), scale s (number or [x,y,z]).
  Pen.prototype.at = function (x, y, z, ry, s, fn) {
    if (typeof ry === 'function') { fn = ry; ry = 0; s = 1; }
    if (typeof s === 'function') { fn = s; s = 1; }
    this.stack.push(this.m.clone());
    var sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(s[0], s[1], s[2]);
    var t = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry || 0), sc);
    this.m.multiply(t); fn(this); this.m = this.stack.pop(); return this;
  };
  // A hand-drawn stroke: long segments are subdivided and slightly displaced.
  Pen.prototype.seg = function (a, b) {
    a = this.tp(a); b = this.tp(b);
    var dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    var n = this.wob > 0 ? clamp(Math.round(L / this.sub), 1, 12) : 1, prev = a;
    for (var i = 1; i <= n; i++) {
      var k = i / n, p = [a[0] + dx * k, a[1] + dy * k, a[2] + dz * k];
      if (i < n) { p[0] += this.rnd() * this.wob; p[1] += this.rnd() * this.wob; p[2] += this.rnd() * this.wob; }
      this.segs.push(prev[0], prev[1], prev[2], p[0], p[1], p[2], this.w);
      prev = p;
    }
    return this;
  };
  Pen.prototype.line = function (pts, closed) {
    for (var i = 0; i + 1 < pts.length; i++) this.seg(pts[i], pts[i + 1]);
    if (closed) this.seg(pts[pts.length - 1], pts[0]);
    return this;
  };
  Pen.prototype.fill = function (pts) { // convex polygon
    if (this.noFill) return this;
    var q = pts.map(this.tp, this), c = this.fc;
    for (var i = 1; i + 1 < q.length; i++) this.tris.push(q[0][0], q[0][1], q[0][2], c[0], c[1], c[2], q[i][0], q[i][1], q[i][2], c[0], c[1], c[2], q[i + 1][0], q[i + 1][1], q[i + 1][2], c[0], c[1], c[2]);
    return this;
  };
  Pen.prototype.poly = function (pts, o) { o = o || {}; if (o.fill !== false) this.fill(pts); if (o.stroke !== false) this.line(pts, true); return this; };
  // Extruded convex outline given on the xz plane: [[x,z],...] from y0 to y0+h.
  Pen.prototype.prism = function (xz, y0, h, o) {
    o = o || {};
    var bot = xz.map(function (p) { return [p[0], y0, p[1]]; }), top = xz.map(function (p) { return [p[0], y0 + h, p[1]]; }), n = xz.length;
    this.fill(top); if (o.bottom) this.fill(bot.slice().reverse());
    for (var i = 0; i < n; i++) { var j = (i + 1) % n; this.fill([bot[i], bot[j], top[j], top[i]]); }
    this.line(top, true); if (o.base !== false) this.line(bot, true);
    if (o.verticals !== false) for (i = 0; i < n; i++) if (!o.every || i % o.every === 0) this.seg(bot[i], top[i]);
    return this;
  };
  Pen.prototype.box = function (cx, y0, cz, w, h, d, o) {
    var x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    return this.prism([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y0, h, o);
  };
  Pen.prototype.ring = function (cx, cz, rx, rz, n) { var a = []; for (var i = 0; i < n; i++) { var t = i / n * Math.PI * 2; a.push([cx + Math.cos(t) * rx, cz + Math.sin(t) * rz]); } return a; };
  Pen.prototype.cyl = function (cx, y0, cz, r, h, n, o) { o = o || {}; if (o.every == null) o.every = Math.max(1, Math.floor((n || 12) / 4)); return this.prism(this.ring(cx, cz, r, r, n || 12), y0, h, o); };
  // Circle in a plane: 'xy' (facing z), 'yz' (facing x) or 'xz' (flat).
  Pen.prototype.circle = function (c, r, plane, n, fill) {
    var pts = []; n = n || 14;
    for (var i = 0; i < n; i++) { var t = i / n * Math.PI * 2, u = Math.cos(t) * r, v = Math.sin(t) * r; pts.push(plane === 'xy' ? [c[0] + u, c[1] + v, c[2]] : plane === 'yz' ? [c[0], c[1] + v, c[2] + u] : [c[0] + u, c[1], c[2] + v]); }
    if (fill) this.fill(pts); return this.line(pts, true);
  };
  // 2D local frame: translate (x,y), rotate rot (rad, clockwise on screen), uniform scale s.
  Pen.prototype.at2 = function (x, y, rot, s, fn) {
    this.stack.push(this.m.clone());
    var t = new THREE.Matrix4().compose(new THREE.Vector3(x, y, 0), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rot || 0), new THREE.Vector3(s, s, 1));
    this.m.multiply(t); fn(this); this.m = this.stack.pop(); return this;
  };
  Pen.prototype.width = function (w) { this.w = w; return this; };
  // A bar of rectangular section between two points (limbs, arms, legs of furniture).
  Pen.prototype.strut = function (a, b, w, h) {
    h = h || w;
    var d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    var up = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    var u = new THREE.Vector3().crossVectors(d, up).normalize().multiplyScalar(w / 2), v = new THREE.Vector3().crossVectors(d, u).normalize().multiplyScalar(h / 2);
    function c(p, i, j) { return [p[0] + u.x * i + v.x * j, p[1] + u.y * i + v.y * j, p[2] + u.z * i + v.z * j]; }
    var A = [c(a, -1, -1), c(a, 1, -1), c(a, 1, 1), c(a, -1, 1)], B = [c(b, -1, -1), c(b, 1, -1), c(b, 1, 1), c(b, -1, 1)];
    this.fill(A); this.fill(B.slice().reverse());
    for (var i = 0; i < 4; i++) { var j = (i + 1) % 4; this.fill([A[i], A[j], B[j], B[i]]); this.seg(A[i], B[i]); this.seg(A[i], A[j]); this.seg(B[i], B[j]); }
    return this;
  };

  // ---------- shaders ----------
  var LINE_VS = [
    'attribute vec3 iA; attribute vec3 iB; attribute float iW;',
    'uniform vec2 uRes; uniform float uW; uniform float uBias;',
    'void main(){',
    ' vec4 a = projectionMatrix * modelViewMatrix * vec4(iA, 1.0);',
    ' vec4 b = projectionMatrix * modelViewMatrix * vec4(iB, 1.0);',
    ' vec2 sa = a.xy / max(a.w, 1e-4) * uRes * 0.5; vec2 sb = b.xy / max(b.w, 1e-4) * uRes * 0.5;',
    ' vec2 d = sb - sa; float L = length(d); d = L > 1e-4 ? d / L : vec2(1.0, 0.0); vec2 n = vec2(-d.y, d.x);',
    ' vec4 p = mix(a, b, position.x);',
    ' vec2 off = (n * position.y + d * (position.x * 2.0 - 1.0)) * uW * iW * 0.5;',
    ' p.xy += off / (uRes * 0.5) * p.w;',
    ' p.z -= uBias * p.w;',
    ' gl_Position = p;',
    '}'].join('\n');
  var LINE_FS = 'uniform vec3 uColor; void main(){ gl_FragColor = vec4(uColor, 1.0); }';

  function create(opts) {
    var E = { parts: [], byId: {}, W: W, H: H };
    var reduced = !!opts.reduced;
    var INK = new THREE.Color(opts.ink || '#0b0d32'), ACC = new THREE.Color(opts.accent || '#e87432'), PAPER = new THREE.Color('#ffffff');
    var LW = opts.lineWidth || 3.4; // stage px
    var canvas = opts.canvas, gl = null, renderer = null, ctx2d = null, software = false;
    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(30, W / H, 5, 4000);
    var res = new THREE.Vector2(W, H), scale = 1;

    // ---------- backend ----------
    function mkRenderer() {
      var r = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
      r.setClearColor(0xffffff, 1); r.outputColorSpace = THREE.LinearSRGBColorSpace; return r;
    }
    if (!opts.force2d) {
      try {
        renderer = mkRenderer();
        gl = renderer.getContext();
        var dbg = gl.getExtension('WEBGL_debug_renderer_info');
        E.rendererName = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'WebGL';
        software = /swiftshader|llvmpipe|software/i.test(E.rendererName);
      } catch (e) { renderer = null; }
    }
    if (!renderer) { ctx2d = canvas.getContext('2d'); E.rendererName = 'Canvas2D fallback'; }
    E.webgl = !!renderer; E.software = software;
    var useGl = !!renderer;   // the parts carry their meshes even while the context is released
    // Where the strokes are drawn. WebGL is the first choice; Canvas2D (draw2d below) draws the same parts and takes over
    //  - for the session, when no context can be had, when a lost context is not given back within HEAL_MS, or when the
    //    context draws nothing (the strokes read back white): the canvas was blank, only the DOM labels stayed;
    //  - while the host deck shows its 3D scene (Cinematic.instance.active, or body.cine-on): the scene keeps the GPU, the slide on its wall is flat
    //    line work and does not depend on a second context.
    // Each switch writes one console.info line with its reason. When the browser does give a lost context back,
    // three.js starts again from its defaults, so the white paper is set again.
    var HEAL_MS = 1000, lostAt = 0, healT = 0, heals = 0, sticky2d = false, glName = E.rendererName, infos = 0, needCheck = 2, blanks = 0;
    function info(why) { if (infos++ < 8) try { console.info('[slide ' + (opts.name || document.title || '') + '] line renderer: ' + why); } catch (e) { /* no console */ } E.why = why; }
    if (!useGl && !opts.force2d) info('no WebGL context at start, Canvas2D for the session');
    function hostIn3d() { try { var h = window.parent; if (h === window) return false; var ci = h.Cinematic && h.Cinematic.instance; return !!(ci && ci.active) || h.document.body.classList.contains('cine-on'); } catch (e) { return false; } }   // active: steady through the scene's own transitions
    function wantGl() { return useGl && !sticky2d && !hostIn3d(); }
    function onLost(ev) { ev.preventDefault(); E.lost = true; lostAt = performance.now(); clearTimeout(healT); healT = setTimeout(heal, HEAL_MS); }
    function onRestored() { clearTimeout(healT); E.lost = false; if (renderer) renderer.setClearColor(0xffffff, 1); info('WebGL context lost, then restored by the browser'); dirty = true; needCheck = 2; E.kick(); }
    function listen() { canvas.addEventListener('webglcontextlost', onLost); canvas.addEventListener('webglcontextrestored', onRestored); }
    function drop() {   // gives the context back to the browser
      canvas.removeEventListener('webglcontextlost', onLost); canvas.removeEventListener('webglcontextrestored', onRestored);
      if (renderer) { try { renderer.dispose(); renderer.forceContextLoss(); } catch (e) { /* its context is gone */ } } renderer = null;
    }
    function fresh(webgl) {   // a new canvas in place of the old one, with a new context, or Canvas2D
      var old = canvas, c = old.cloneNode(false); if (old.parentNode) old.parentNode.replaceChild(c, old); canvas = c; E.canvas = c; renderer = null; ctx2d = null;
      if (webgl) { try { renderer = mkRenderer(); renderer.setSize(res.x, res.y, false); listen(); } catch (e) { renderer = null; sticky2d = true; info('no WebGL context could be created, Canvas2D for the session'); } }
      if (!renderer) { canvas.width = res.x; canvas.height = res.y; ctx2d = canvas.getContext('2d'); }
      E.rendererName = renderer ? glName : 'Canvas2D' + (sticky2d ? ' fallback' : ''); E.webgl = !!renderer || !sticky2d; E.drawing = renderer ? 'webgl' : '2d';
      released = false; E.lost = false; dirty = true; needCheck = 2; blanks = 0;
    }
    function to2d(why) { sticky2d = true; info(why + ', Canvas2D for the session'); clearTimeout(healT); drop(); heals++; E.heals = heals; fresh(false); E.kick(); }
    function heal() { if (!E.lost || !renderer || paused) return; to2d('WebGL context lost and not restored after ' + HEAL_MS + ' ms'); }   // a paused slide is healed when it resumes
    function sync() {   // the renderer the moment asks for (see above)
      if (released || !useGl || E.lost) return; var w = wantGl();
      if (renderer && !w) { drop(); fresh(false); info('host in 3D, Canvas2D while it lasts'); } else if (!renderer && w) { fresh(true); if (renderer) info('host back in 2D, WebGL again'); }
    }
    // Did the context draw anything? Read back a few pixels where strokes of fully shown parts are.
    var bp = new THREE.Vector3(), bpx = new Uint8Array(36);
    function blank() {
      var g = renderer.getContext(), cw = res.x, ch = res.y, n = 0, ink = 0;
      renderer.render(scene, camera);   // same task: the drawing buffer still holds the picture
      for (var i = 0; i < E.parts.length && n < 40; i++) {
        var p = E.parts[i], S = p.geo.segs; if (!p.obj.visible || p.cur.o < 0.9 || !S.length) continue;
        var st = Math.max(1, Math.floor(S.length / 7 / 5)) * 7;
        for (var j = 0; j < S.length && n < 40; j += st) {
          bp.set((S[j] + S[j + 3]) / 2, (S[j + 1] + S[j + 4]) / 2, (S[j + 2] + S[j + 5]) / 2).applyMatrix4(p.obj.matrixWorld).project(camera);
          if (!(Math.abs(bp.x) < 0.9 && Math.abs(bp.y) < 0.9 && Math.abs(bp.z) < 1)) continue;
          g.readPixels(Math.round((bp.x + 1) / 2 * cw) - 1, Math.round((bp.y + 1) / 2 * ch) - 1, 3, 3, g.RGBA, g.UNSIGNED_BYTE, bpx); n++;
          for (var k = 0; k < 36; k += 4) if (bpx[k] < 235 || bpx[k + 1] < 235 || bpx[k + 2] < 235) { ink++; break; }
        }
      }
      return n >= 8 && ink === 0;
    }
    var watchN = 0;
    setInterval(function () {   // once a second while the slide runs
      if (paused || released) return; sync(); watchN++;
      if (!renderer || E.lost || E.busy()) return;
      if (needCheck > 0 || watchN % 10 === 0) { var b = false; try { b = blank(); } catch (e) { b = false; } if (needCheck > 0) needCheck--; blanks = b ? blanks + 1 : 0; if (b) needCheck = 1; if (blanks >= 2) to2d('WebGL context draws nothing (strokes read back white)'); }
    }, 1000);
    // A browser keeps a limited number of WebGL contexts per process (16 in Chrome, 8 on Android) and takes the oldest
    // away beyond it: in a deck, every loaded slide held one, and so did the 3D scene and any second window of the deck.
    // A slide the host does not show (its iframe at opacity 0, or a hidden tab) therefore gives its context back after
    // RELEASE_MS, and takes a new one when it is resumed. Opened alone, a slide keeps its context while its tab is seen.
    var RELEASE_MS = 2000, released = false, relT = 0;
    function hiddenInHost() { if (document.hidden) return true; try { var fe = window.frameElement; return !!fe && getComputedStyle(fe).opacity === '0'; } catch (e) { return false; } }
    function release() { if (!renderer || released) return; clearTimeout(healT); drop(); released = true; E.lost = false; E.releases = (E.releases || 0) + 1; }
    function arm() { clearTimeout(relT); relT = setTimeout(function () { if (hiddenInHost()) release(); }, RELEASE_MS); }
    E.released = function () { return released; };
    E.canvas = canvas; E.drawing = renderer ? 'webgl' : '2d'; listen(); arm();

    var quad = new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]);
    var quadIdx = [0, 1, 2, 0, 2, 3];
    var fillMat = renderer ? new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }) : null;

    function buildGeo(fn, seed) {
      var pen = new Pen(seed); fn(pen);
      var g = { segs: new Float32Array(pen.segs), tris: new Float32Array(pen.tris) };
      if (useGl) {
        var n = g.segs.length / 7;
        var ig = new THREE.InstancedBufferGeometry();
        ig.setAttribute('position', new THREE.BufferAttribute(quad, 3)); ig.setIndex(quadIdx);
        var ib = new THREE.InstancedInterleavedBuffer(g.segs, 7);
        ig.setAttribute('iA', new THREE.InterleavedBufferAttribute(ib, 3, 0));
        ig.setAttribute('iB', new THREE.InterleavedBufferAttribute(ib, 3, 3));
        ig.setAttribute('iW', new THREE.InterleavedBufferAttribute(ib, 1, 6));
        ig.instanceCount = n; g.line = ig;
        if (g.tris.length) {
          var fg = new THREE.BufferGeometry(), fb = new THREE.InterleavedBuffer(g.tris, 6);
          fg.setAttribute('position', new THREE.InterleavedBufferAttribute(fb, 3, 0));
          fg.setAttribute('color', new THREE.InterleavedBufferAttribute(fb, 3, 3));
          g.fill = fg;
        }
      }
      return g;
    }

    var HIDDEN = { o: 0 };
    function mkPart(id, geo, o) {
      o = o || {};
      var obj = new THREE.Object3D(); obj.visible = false; scene.add(obj);
      var p = { id: id, geo: geo, obj: obj, bg: !!o.bg, w: o.w || 1, anim: o.anim || null, grow: o.grow || 1, nolag: !!o.nolag, accentable: true,
        cur: { p: [0, 0, 0], r: 0, s: [1, 1, 1], o: 0, a: 0 }, from: null, to: null, t0: 0, dur: 0, i: E.parts.length };
      if (useGl) {
        if (geo.fill) { p.fillMesh = new THREE.Mesh(geo.fill, fillMat); p.fillMesh.frustumCulled = false; p.fillMesh.renderOrder = 0; obj.add(p.fillMesh); }
        p.mat = new THREE.ShaderMaterial({ vertexShader: LINE_VS, fragmentShader: LINE_FS, side: THREE.DoubleSide,
          uniforms: { uRes: { value: res }, uW: { value: LW }, uBias: { value: 0.00035 }, uColor: { value: new THREE.Color(INK) } } });
        p.lineMesh = new THREE.Mesh(geo.line, p.mat); p.lineMesh.frustumCulled = false; p.lineMesh.renderOrder = 1; obj.add(p.lineMesh);
      }
      E.parts.push(p); E.byId[id] = p; return p;
    }
    E.part = function (id, fn, o) { return mkPart(id, buildGeo(fn, 7 + E.parts.length * 131), o); };
    E.pool = function (name, n, fn, o) { var g = buildGeo(fn, 99 + E.parts.length * 17), out = []; for (var i = 0; i < n; i++) out.push(mkPart(name + i, g, o)); return out; };

    // ---------- state / tween ----------
    var cam = { t: [0, 8, 0], az: 28, el: 30, span: 110, fov: 30 };
    var camFrom = null, camTo = null, camT0 = 0, camDur = 0, camBump = 0, easing = ease;
    var clock = 0, running = false, raf = 0, paused = false, dirty = true, lastNow = 0;
    function norm(st) {
      var s = st.s == null ? 1 : st.s;
      return { p: st.p || null, pf: st.pf || null, r: st.r || 0, s: typeof s === 'number' ? [s, s, s] : s, o: st.o == null ? 1 : st.o, a: st.a || 0, via: st.via || null };
    }
    // Set the target of every part and of the camera. dur in ms (0 = instant).
    // soft: a slower middle (smoothstep), for a transition whose way matters as much as its ends.
    E.setTargets = function (states, camSpec, dur, now, soft) {
      if (reduced) dur = 0;
      easing = soft ? function (t) { return sstep(0, 1, t); } : ease;
      now = now == null ? performance.now() : now;
      E.parts.forEach(function (p) {
        var st = states[p.id], to = st ? norm(st) : { p: null, pf: null, r: p.cur.r, s: p.cur.s.slice(), o: 0, a: p.cur.a };
        if (!to.p && !to.pf) to.p = p.cur.p.slice();
        var c = p.cur;
        if (c.o < 0.01 && to.o > 0) { // entering: appear in place (optionally a little smaller), no travel
          var tp = to.pf ? to.pf(clock) : to.p, g = p.grow || 1;
          c.p = tp.slice(); c.r = to.r; c.s = [to.s[0] * g, to.s[1] * g, to.s[2] * g]; c.a = to.a;
        }
        // via: { s, o }: this transition starts from the scale s (if given, whatever the part was doing) and adds the opacity o on
        // the way, so that a part can be seen during a transition only. WebGL only: too many strokes for the 2D fallback.
        if (to.via && dur && (renderer || released)) { if (to.via.s != null) { c.p = to.p.slice(); c.r = to.r; c.s = [to.via.s, to.via.s, to.via.s]; c.o = 0; c.a = to.a; } } else to.via = null;
        p.from = { p: c.p.slice(), r: c.r, s: c.s.slice(), o: c.o, a: c.a }; p.to = to;
        p.t0 = now + (dur && !p.nolag ? (p.i * 37 % 9) * 22 : 0); p.dur = dur;
        if (!dur) { c.p = (to.pf ? to.pf(clock) : to.p).slice(); c.r = to.r; c.s = to.s.slice(); c.o = to.o; c.a = to.a; }
      });
      var ct = { t: camSpec.t.slice(), az: camSpec.az, el: camSpec.el, span: camSpec.span, fov: camSpec.fov || 30 };
      if (!dur) { cam = ct; camTo = null; } else { camFrom = { t: cam.t.slice(), az: cam.az, el: cam.el, span: cam.span, fov: cam.fov }; camTo = ct; camT0 = now; camDur = dur * 1.05;
        // long travel between two close-ups: pull back on the way so that both ends are seen (smooth jump)
        var D = Math.hypot(ct.t[0] - cam.t[0], ct.t[1] - cam.t[1]); camBump = Math.max(0, Math.max(cam.span, ct.span, D * 1.15) - (cam.span + ct.span) / 2); }
      dirty = true; E.kick();
    };
    E.busy = function () { return !!camTo || E.parts.some(function (p) { return p.to && p.dur && performance.now() < p.t0 + p.dur; }); };

    function applyCam() {
      var fov = cam.fov, dist = (cam.span / 2) / Math.tan(fov * DEG / 2);
      var az = cam.az * DEG, el = clamp(cam.el, -89.9, 89.9) * DEG;
      camera.fov = fov; camera.near = Math.max(2, dist - 400); camera.far = dist + 600;
      camera.position.set(cam.t[0] + Math.sin(az) * Math.cos(el) * dist, cam.t[1] + Math.sin(el) * dist, cam.t[2] + Math.cos(az) * Math.cos(el) * dist);
      // Near the vertical, keep "up" pointing away from the viewer so that the plan view does not spin.
      if (cam.el > 80) camera.up.set(-Math.sin(az), 0.02, -Math.cos(az)); else camera.up.set(0, 1, 0);
      camera.lookAt(cam.t[0], cam.t[1], cam.t[2]);
      camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    }
    function step(now) {
      var active = false, k, e;
      if (camTo) {
        k = clamp((now - camT0) / camDur, 0, 1); e = easing(k);
        cam.t = [lerp(camFrom.t[0], camTo.t[0], e), lerp(camFrom.t[1], camTo.t[1], e), lerp(camFrom.t[2], camTo.t[2], e)];
        cam.az = lerp(camFrom.az, camTo.az, e); cam.el = lerp(camFrom.el, camTo.el, e); cam.span = lerp(camFrom.span, camTo.span, e) + camBump * Math.sin(Math.PI * e); cam.fov = lerp(camFrom.fov, camTo.fov, e);
        if (k >= 1) camTo = null; else active = true;
      }
      for (var i = 0; i < E.parts.length; i++) {
        var p = E.parts[i], c = p.cur, to = p.to;
        if (!to) continue;
        k = p.dur ? clamp((now - p.t0) / p.dur, 0, 1) : 1; e = easing(k);
        if (k < 1) active = true;
        var tp = to.pf ? to.pf(clock) : to.p, f = p.from;
        if (k < 1 || to.pf) { c.p[0] = lerp(f.p[0], tp[0], e); c.p[1] = lerp(f.p[1], tp[1], e); c.p[2] = lerp(f.p[2], tp[2], e); }
        if (k < 1 || !p.settled) {
          c.r = lerp(f.r, to.r, e); c.o = Math.min(1, lerp(f.o, to.o, e) + (to.via ? to.via.o * bell(k) : 0)); c.a = lerp(f.a, to.a, e);
          c.s[0] = lerp(f.s[0], to.s[0], e); c.s[1] = lerp(f.s[1], to.s[1], e); c.s[2] = lerp(f.s[2], to.s[2], e);
          if (k >= 1 && !to.pf) { c.p = tp.slice(); }
        }
        p.settled = k >= 1;
        var o = p.obj; o.visible = c.o > 0.02;
        if (!o.visible) continue;
        o.position.set(c.p[0], c.p[1], c.p[2]); o.rotation.set(0, 0, c.r); o.scale.set(c.s[0], c.s[1], c.s[2]);
        if (p.anim && !reduced) p.anim(o, clock, p);
        o.updateMatrix(); o.updateMatrixWorld(true);
        if (p.mat) { var col = p.mat.uniforms.uColor.value; col.copy(INK).lerp(ACC, c.a); col.lerp(PAPER, 1 - c.o); p.mat.uniforms.uW.value = LW * scale * p.w * (1 + 0.25 * c.a) * (p.bg ? 1 : Math.pow(Math.min(1, Math.max(0.4, c.s[0])), 0.7)); }
      }
      return active;
    }

    // ---------- Canvas2D fallback: painter's algorithm per part ----------
    var v = new THREE.Vector3(), mvp = new THREE.Matrix4();
    function draw2d() {
      var g = ctx2d, cw = canvas.width, ch = canvas.height;
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch);
      g.lineCap = 'round'; g.lineJoin = 'round';
      var vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      var list = E.parts.filter(function (p) { return p.obj.visible; });
      list.forEach(function (p) { v.setFromMatrixPosition(p.obj.matrixWorld); p._d = v.distanceToSquared(camera.position) + (p.bg ? 1e9 : 0); });
      list.sort(function (a, b) { return b._d - a._d; });
      var col = new THREE.Color();
      list.forEach(function (p) {
        mvp.multiplyMatrices(vp, p.obj.matrixWorld);
        var e = mvp.elements, T = p.geo.tris, S = p.geo.segs, i, x, y, z, w, pts = [0, 0, 0, 0, 0, 0];
        function pr(a, off, out, oi) {
          x = a[off]; y = a[off + 1]; z = a[off + 2]; w = e[3] * x + e[7] * y + e[11] * z + e[15];
          if (w < 0.01) return false;
          out[oi] = ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w + 1) / 2 * cw; out[oi + 1] = (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w) / 2 * ch; return true;
        }
        g.fillStyle = '#fff'; g.beginPath();
        for (i = 0; i < T.length; i += 18) if (pr(T, i, pts, 0) && pr(T, i + 6, pts, 2) && pr(T, i + 12, pts, 4)) { g.moveTo(pts[0], pts[1]); g.lineTo(pts[2], pts[3]); g.lineTo(pts[4], pts[5]); g.closePath(); }
        g.fill();
        col.copy(INK).lerp(ACC, p.cur.a); col.lerp(PAPER, 1 - p.cur.o);
        g.strokeStyle = '#' + col.getHexString();
        var base = LW * scale * p.w * (1 + 0.25 * p.cur.a) * (p.bg ? 1 : Math.pow(Math.min(1, Math.max(0.4, p.cur.s[0])), 0.7)), cw0 = -1; // per-segment widths, as in the WebGL path
        for (i = 0; i < S.length; i += 7) {
          if (S[i + 6] !== cw0) { if (cw0 >= 0) g.stroke(); cw0 = S[i + 6]; g.lineWidth = Math.max(0.6, base * cw0 * 0.95); g.lineCap = cw0 > 2 ? 'butt' : 'round'; g.beginPath(); }
          if (pr(S, i, pts, 0) && pr(S, i + 3, pts, 2)) { g.moveTo(pts[0], pts[1]); g.lineTo(pts[2], pts[3]); }
        }
        if (cw0 >= 0) g.stroke();
      });
    }

    // ---------- loop ----------
    var frames = 0, fpsT = 0; E.fps = 0; E.drawn = 0;
    function frame(now) {
      raf = 0; if (paused || released) { running = false; return; }
      var dt = Math.min(100, now - (lastNow || now)); lastNow = now;
      if (!reduced) clock += dt / 1000;
      var active = step(now);
      applyCam();
      if (!E.lost) { if (renderer) renderer.render(scene, camera); else draw2d(); }
      E.drawn++;
      if (opts.onFrame) opts.onFrame(active);
      frames++; if (now - fpsT > 500) { E.fps = Math.round(frames * 1000 / (now - fpsT)); frames = 0; fpsT = now; }
      dirty = false;
      // Idle motion keeps the loop alive on a hardware GPU; otherwise render only while something moves.
      if (active || (E.idle && !reduced && (renderer || (useGl && !sticky2d)) && !software)) raf = requestAnimationFrame(frame); else running = false;
    }
    E.idle = true;
    E.kick = function () { if (released && !paused && !hiddenInHost()) { fresh(wantGl()); arm(); } if (!raf && !paused) { running = true; lastNow = 0; raf = requestAnimationFrame(frame); } };
    E.pause = function () { paused = true; if (raf) cancelAnimationFrame(raf); raf = 0; running = false; arm(); };
    E.resume = function () { var back = released; if (back) fresh(wantGl()); else if (paused) sync(); if (paused || back) { paused = false; if (E.lost && performance.now() - lostAt > HEAL_MS) heal(); E.kick(); } arm(); };
    E.isPaused = function () { return paused; };
    E.renderNow = function () { if (released) return; var n = performance.now(); step(n); applyCam(); if (renderer) renderer.render(scene, camera); else draw2d(); if (opts.onFrame) opts.onFrame(false); };
    E.resize = function (k) {
      var dpr = software || !useGl ? 1 : (window.devicePixelRatio || 1);
      scale = software ? Math.min(1, Math.max(0.5, k)) : clamp(k * dpr, 0.5, 2);
      var cw = Math.round(W * scale), ch = Math.round(H * scale);
      if (renderer) renderer.setSize(cw, ch, false); else if (!released) { canvas.width = cw; canvas.height = ch; }
      res.set(cw, ch); dirty = true; needCheck = 2; E.kick();
    };
    // World point -> stage px (returns null behind the camera).
    E.project = function (x, y, z) { v.set(x, y, z).project(camera); if (v.z > 1) return null; return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
    E.projectLocal = function (part, at) { var p = E.byId[part]; if (!p || !p.obj.visible) return null; v.set(at[0], at[1], at[2]).applyMatrix4(p.obj.matrixWorld); return E.project(v.x, v.y, v.z); };
    E.projectW = function (x, y) { return E.project(x, -y, 0); }; // world (y down) -> stage px
    E.clock = function () { return clock; };
    E.cam = function () { return cam; };
    E.dispose = function () { E.pause(); if (renderer) renderer.dispose(); };
    E.reduced = reduced;
    return E;
  }
  window.KnEngine = { create: create, Pen: Pen, ease: ease, lerp: lerp, clamp: clamp };
})();
