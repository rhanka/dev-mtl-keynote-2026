// Immediate-mode flat drawing on WebGL (three.js) with a Canvas2D fallback.
// Every frame the scene re-issues its shapes (polygons, hand-drawn strokes, text, one image); the WebGL
// backend packs them into one dynamic triangle buffer drawn in a single call, in painter's order.
// Strokes are subdivided and displaced by a seeded noise that changes a few times per second ("line boil").
(function () {
  'use strict';
  var THREE = window.THREE, W = 1920, H = 1080;
  var colCache = {};
  function rgb(c) {
    var v = colCache[c]; if (v) return v;
    var s = c.charAt(0) === '#' ? c.slice(1) : c; if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    v = [parseInt(s.slice(0, 2), 16) / 255, parseInt(s.slice(2, 4), 16) / 255, parseInt(s.slice(4, 6), 16) / 255];
    return (colCache[c] = v);
  }
  function hash(i, s) { var x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; }
  var FONT = '"Inter Variable", Inter, system-ui, sans-serif';
  var mctx = document.createElement('canvas').getContext('2d');
  var mcache = {};
  function fontOf(size, weight) { return (weight || 500) + ' ' + size + 'px ' + FONT; }
  function measure(str, size, weight) {
    var k = (weight || 500) + '|' + str, v = mcache[k];
    if (v == null) { mctx.font = fontOf(100, weight); v = mcache[k] = mctx.measureText(str).width / 100; }
    return v * size;
  }

  // ---------------- WebGL backend ----------------
  function GL(canvas) {
    var r = this.renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    r.setPixelRatio(1); r.setSize(W, H, false); r.setClearColor(0xffffff, 1); r.sortObjects = false;
    var gl = r.getContext(); var ext = gl.getExtension('WEBGL_debug_renderer_info');
    this.name = 'WebGL · ' + (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    this.cap = 60000; this.alloc();
    this.aw = 4096; this.ah = 4096; this.SS = 1.5;
    this.acv = document.createElement('canvas'); this.acv.width = this.aw; this.acv.height = this.ah;
    this.actx = this.acv.getContext('2d'); this.atlas = new THREE.CanvasTexture(this.acv);
    this.atlas.generateMipmaps = false; this.atlas.minFilter = this.atlas.magFilter = THREE.LinearFilter;
    this.glyphs = {}; this.shelves = []; this.ay = 2; this.adirty = false;
    this.imgTex = new THREE.Texture(); this.hasImg = false; this.faceTex = new THREE.Texture(); this.hasFace = false;
    this.mat = new THREE.RawShaderMaterial({
      uniforms: { atlas: { value: this.atlas }, img: { value: this.imgTex }, face: { value: this.faceTex } },
      vertexShader: 'attribute vec2 position; attribute vec4 color; attribute vec3 uvt; varying vec4 vC; varying vec3 vU;\nvoid main(){ vC=color; vU=uvt; gl_Position=vec4(position.x/960.0-1.0, 1.0-position.y/540.0, 0.0, 1.0); }',
      fragmentShader: 'precision mediump float; uniform sampler2D atlas; uniform sampler2D img; uniform sampler2D face; varying vec4 vC; varying vec3 vU;\nvoid main(){ vec4 c=vC; if(vU.z>2.5){ vec4 f=texture2D(face,vU.xy); c=vec4(f.rgb,c.a);} else if(vU.z>1.5){ vec4 t=texture2D(img,vU.xy); c=vec4(t.rgb,c.a);} else if(vU.z>0.5){ c.a*=texture2D(atlas,vU.xy).a; } gl_FragColor=c; }',
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    });
    this.scene = new THREE.Scene(); this.cam = new THREE.Camera();
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
    this.tri = new WeakMap(); this.n = 0; this.webgl = true;
  }
  GL.prototype.alloc = function () {
    var old = this.geo;
    this.pos = new Float32Array(this.cap * 2); this.col = new Float32Array(this.cap * 4); this.uv = new Float32Array(this.cap * 3);
    this.geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 2); this.aCol = new THREE.BufferAttribute(this.col, 4); this.aUv = new THREE.BufferAttribute(this.uv, 3);
    [this.aPos, this.aCol, this.aUv].forEach(function (a) { a.setUsage(THREE.DynamicDrawUsage); });
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.geo.setAttribute('position', this.aPos); this.geo.setAttribute('color', this.aCol); this.geo.setAttribute('uvt', this.aUv);
    if (this.mesh) this.mesh.geometry = this.geo; if (old) old.dispose();
  };
  GL.prototype.begin = function () { this.n = 0; };
  GL.prototype.v = function (x, y, c, a, u, w, t) {
    var n = this.n; if (n >= this.cap) { this.over = true; return; }
    this.pos[n * 2] = x; this.pos[n * 2 + 1] = y;
    var o = n * 4; this.col[o] = c[0]; this.col[o + 1] = c[1]; this.col[o + 2] = c[2]; this.col[o + 3] = a;
    o = n * 3; this.uv[o] = u || 0; this.uv[o + 1] = w || 0; this.uv[o + 2] = t || 0; this.n = n + 1;
  };
  GL.prototype.fill = function (P, n, c, a, convex, key) {
    var i;
    if (convex || n < 4) { for (i = 1; i < n - 1; i++) { this.v(P[0], P[1], c, a); this.v(P[i * 2], P[i * 2 + 1], c, a); this.v(P[i * 2 + 2], P[i * 2 + 3], c, a); } return; }
    var idx = key ? this.tri.get(key) : null;
    if (!idx) {
      var src = key || P, pts = []; for (i = 0; i < n; i++) pts.push(new THREE.Vector2(src[i * 2], src[i * 2 + 1])); // local coordinates: independent of the current scale
      var f = THREE.ShapeUtils.triangulateShape(pts, []); idx = [];
      for (i = 0; i < f.length; i++) idx.push(f[i][0], f[i][1], f[i][2]);
      if (key) this.tri.set(key, idx);
    }
    for (i = 0; i < idx.length; i++) { var k = idx[i]; if (k < n) this.v(P[k * 2], P[k * 2 + 1], c, a); else this.v(P[0], P[1], c, a); }
  };
  GL.prototype.stroke = function (P, n, c, a, lw, closed) {
    var h = lw / 2, m = closed ? n : n - 1, i, j;
    for (i = 0; i < m; i++) {
      var x0 = P[i * 2], y0 = P[i * 2 + 1], k = (i + 1) % n, x1 = P[k * 2], y1 = P[k * 2 + 1];
      var dx = x1 - x0, dy = y1 - y0, L = Math.sqrt(dx * dx + dy * dy); if (L < 1e-4) continue;
      var nx = -dy / L * h, ny = dx / L * h;
      this.v(x0 + nx, y0 + ny, c, a); this.v(x0 - nx, y0 - ny, c, a); this.v(x1 + nx, y1 + ny, c, a);
      this.v(x1 + nx, y1 + ny, c, a); this.v(x0 - nx, y0 - ny, c, a); this.v(x1 - nx, y1 - ny, c, a);
    }
    if (lw < 2.2) return;
    var seg = lw > 14 ? 10 : 6;
    for (i = 0; i < n; i++) { // round joins and caps
      var cx = P[i * 2], cy = P[i * 2 + 1];
      for (j = 0; j < seg; j++) { var a0 = j / seg * 6.2832, a1 = (j + 1) / seg * 6.2832; this.v(cx, cy, c, a); this.v(cx + Math.cos(a0) * h, cy + Math.sin(a0) * h, c, a); this.v(cx + Math.cos(a1) * h, cy + Math.sin(a1) * h, c, a); }
    }
  };
  GL.prototype.glyph = function (str, size, weight) {
    var px = Math.min(240, Math.max(18, Math.ceil(size * this.SS / 8) * 8)), k = px + '|' + (weight || 500) + '|' + str, g = this.glyphs[k];
    if (g) return g;
    var ctx = this.actx; ctx.font = fontOf(px, weight);
    var w = Math.ceil(ctx.measureText(str).width) + 6, h = Math.ceil(px * 1.32);
    // shelf packing: a glyph goes on a shelf of about its own height, so that big digits do not waste rows
    var sh = null, i;
    for (i = 0; i < this.shelves.length; i++) { var c = this.shelves[i]; if (c.h >= h && c.h <= h * 1.25 && c.x + w <= this.aw) { sh = c; break; } }
    if (!sh) {
      if (this.ay + h > this.ah) { ctx.clearRect(0, 0, this.aw, this.ah); this.glyphs = {}; this.shelves = []; this.ay = 2; this.resets = (this.resets || 0) + 1; }
      sh = { x: 2, y: this.ay, h: h }; this.shelves.push(sh); this.ay += h + 2;
    }
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'alphabetic'; ctx.fillText(str, sh.x + 3, sh.y + px);
    g = this.glyphs[k] = { u0: sh.x / this.aw, v0: 1 - sh.y / this.ah, u1: (sh.x + w) / this.aw, v1: 1 - (sh.y + h) / this.ah, w: w / px, h: h / px, base: 1, pad: 3 / px };
    sh.x += w + 2; this.adirty = true;
    return g;
  };
  // Text quad: (x, y) = left end of the baseline in local space, transformed by matrix m.
  GL.prototype.text = function (str, x, y, size, weight, c, a, m) {
    var g = this.glyph(str, size, weight);
    var x0 = x - g.pad * size, x1 = x0 + g.w * size, y0 = y - g.base * size, y1 = y0 + g.h * size;
    var q = [x0, y0, g.u0, g.v0, x1, y0, g.u1, g.v0, x1, y1, g.u1, g.v1, x0, y1, g.u0, g.v1], o = [0, 1, 2, 0, 2, 3];
    for (var i = 0; i < 6; i++) { var k = o[i] * 4, px = q[k], py = q[k + 1]; this.v(m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5], c, a, q[k + 2], q[k + 3], 1); }
  };
  GL.prototype.setImage = function (img) { this.imgTex.image = img; this.imgTex.colorSpace = THREE.NoColorSpace; this.imgTex.minFilter = THREE.LinearFilter; this.imgTex.generateMipmaps = false; this.imgTex.needsUpdate = true; this.hasImg = true; };
  GL.prototype.image = function (x, y, w, h, a, m) {
    var q = [x, y, 0, 1, x + w, y, 1, 1, x + w, y + h, 1, 0, x, y + h, 0, 0], o = [0, 1, 2, 0, 2, 3], c = [1, 1, 1];
    for (var i = 0; i < 6; i++) { var k = o[i] * 4, px = q[k], py = q[k + 1]; this.v(m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5], c, a, q[k + 2], q[k + 3], 2); }
  };
  // A second image: a portrait photo, drawn as a disc (no distortion: a square crop of the photo, cx/cy/cr in 0..1 of its width and height).
  GL.prototype.setFace = function (img) { this.faceTex.image = img; this.faceTex.colorSpace = THREE.NoColorSpace; this.faceTex.minFilter = THREE.LinearFilter; this.faceTex.generateMipmaps = false; this.faceTex.needsUpdate = true; this.hasFace = true; };
  GL.prototype.face = function (x, y, r, crop, a, m) {
    var N = 40, c = [1, 1, 1], self = this, put = function (k) { var an = k / N * Math.PI * 2, dx = Math.cos(an), dy = Math.sin(an), px = x + dx * r, py = y + dy * r;
      self.v(m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5], c, a, crop[0] + dx * crop[2], 1 - (crop[1] + dy * crop[2]), 3); };
    for (var i = 0; i < N; i++) { this.v(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5], c, a, crop[0], 1 - crop[1], 3); put(i); put(i + 1); }
  };
  GL.prototype.end = function (dry) {
    if (this.over) { this.over = false; this.cap *= 2; this.alloc(); return; } // next frame draws everything
    if (dry) return;
    if (this.adirty) { this.atlas.needsUpdate = true; this.adirty = false; }
    var n = this.n, as = [this.aPos, this.aCol, this.aUv];
    for (var i = 0; i < 3; i++) { as[i].clearUpdateRanges(); as[i].addUpdateRange(0, n * as[i].itemSize); as[i].needsUpdate = true; }
    this.geo.setDrawRange(0, n); this.renderer.render(this.scene, this.cam);
  };
  GL.prototype.dispose = function () { this.geo.dispose(); this.mat.dispose(); this.atlas.dispose(); this.imgTex.dispose(); this.faceTex.dispose(); this.renderer.dispose(); };

  // ---------------- Canvas2D backend (fallback) ----------------
  function C2(canvas) { canvas.width = W; canvas.height = H; this.ctx = canvas.getContext('2d'); this.name = 'Canvas2D (fallback)'; this.webgl = false; this.n = 0; }
  C2.prototype.begin = function () { var c = this.ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); this.n = 0; };
  function css(c) { return 'rgb(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ')'; }
  C2.prototype.path = function (P, n, closed) { var c = this.ctx; c.beginPath(); c.moveTo(P[0], P[1]); for (var i = 1; i < n; i++) c.lineTo(P[i * 2], P[i * 2 + 1]); if (closed) c.closePath(); this.n += n; };
  C2.prototype.fill = function (P, n, c, a) { var x = this.ctx; if (this.dry) return; x.globalAlpha = a; x.fillStyle = css(c); this.path(P, n, true); x.fill(); };
  C2.prototype.stroke = function (P, n, c, a, lw, closed) { var x = this.ctx; if (this.dry) return; x.globalAlpha = a; x.strokeStyle = css(c); x.lineWidth = lw; x.lineJoin = x.lineCap = 'round'; this.path(P, n, closed); x.stroke(); };
  C2.prototype.text = function (str, x, y, size, weight, c, a, m) { var t = this.ctx; if (this.dry) return; t.save(); t.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]); t.globalAlpha = a; t.fillStyle = css(c); t.font = fontOf(size, weight); t.textBaseline = 'alphabetic'; t.fillText(str, x, y); t.restore(); };
  C2.prototype.setImage = function (img) { this.img = img; this.hasImg = true; };
  C2.prototype.setFace = function (img) { this.faceImg = img; this.hasFace = true; };
  C2.prototype.face = function (x, y, r, crop, a, m) { var t = this.ctx, im = this.faceImg; if (this.dry || !im) return; var iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
    t.save(); t.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]); t.globalAlpha = a; t.beginPath(); t.arc(x, y, r, 0, Math.PI * 2); t.clip();
    t.drawImage(im, (crop[0] - crop[2]) * iw, (crop[1] - crop[2]) * ih, 2 * crop[2] * iw, 2 * crop[2] * ih, x - r, y - r, 2 * r, 2 * r); t.restore(); };
  C2.prototype.image = function (x, y, w, h, a, m) { var t = this.ctx; if (this.dry || !this.img) return; t.save(); t.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]); t.globalAlpha = a; t.drawImage(this.img, x, y, w, h); t.restore(); };
  C2.prototype.end = function () {};
  C2.prototype.dispose = function () {};

  // ---------------- front end ----------------
  function Gfx(canvas, opt) {
    opt = opt || {};
    this.B = null;
    if (!opt.force2d && THREE) { try { this.B = new GL(canvas); } catch (e) { this.B = null; } }
    if (!this.B) this.B = new C2(canvas);
    this.webgl = this.B.webgl; this.name = this.B.name;
    this.m = [1, 0, 0, 1, 0, 0]; this.a = 1; this.st = []; this.wob = 1.5; this.boil = 0; this.pid = 0; this.ink = '#01055e';
  }
  var G = Gfx.prototype;
  G.begin = function (boil, dry) { this.m = [1, 0, 0, 1, 0, 0]; this.a = 1; this.st.length = 0; this.pid = 0; this.boil = boil || 0; this.B.dry = !!dry; this.B.begin(); };
  G.end = function (dry) { this.B.end(dry); };
  G.save = function () { this.st.push(this.m.slice(), this.a); };
  G.restore = function () { this.a = this.st.pop(); this.m = this.st.pop(); };
  G.translate = function (x, y) { var m = this.m; m[4] += m[0] * x + m[2] * y; m[5] += m[1] * x + m[3] * y; return this; };
  G.scale = function (sx, sy) { var m = this.m; if (sy == null) sy = sx; m[0] *= sx; m[1] *= sx; m[2] *= sy; m[3] *= sy; return this; };
  G.rotate = function (r) { var m = this.m, c = Math.cos(r), s = Math.sin(r), a = m[0], b = m[1]; m[0] = a * c + m[2] * s; m[1] = b * c + m[3] * s; m[2] = m[2] * c - a * s; m[3] = m[3] * c - b * s; return this; };
  G.alpha = function (a) { this.a *= a; return this; };
  G.tp = function (x, y) { var m = this.m; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; };
  G.k = function () { var m = this.m; return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])); };
  // pts: flat [x,y,...]. o: { fill, stroke, lw, open, convex, a (opacity), wob }
  G.poly = function (pts, o) {
    var n = pts.length >> 1, m = this.m, T = new Float32Array(n * 2), i, al = this.a * (o.a == null ? 1 : o.a);
    if (al <= 0.003) return;
    for (i = 0; i < n; i++) { var x = pts[i * 2], y = pts[i * 2 + 1]; T[i * 2] = m[0] * x + m[2] * y + m[4]; T[i * 2 + 1] = m[1] * x + m[3] * y + m[5]; }
    if (o.fill && !o.open) this.B.fill(T, n, rgb(o.fill), al, o.convex, o.convex ? null : pts);
    if (o.stroke) {
      var lw = (o.lw || 4) * this.k(), wob = (o.wob == null ? this.wob : o.wob) * Math.min(1.4, Math.max(0.5, this.k())), seed = (++this.pid) * 7.13 + this.boil * 31.7;
      var closed = !o.open, cnt = closed ? n : n - 1, out = [], q = 0;
      for (i = 0; i < cnt; i++) {
        var x0 = T[i * 2], y0 = T[i * 2 + 1], j = (i + 1) % n, dx = T[j * 2] - x0, dy = T[j * 2 + 1] - y0, L = Math.sqrt(dx * dx + dy * dy);
        var sub = wob > 0 ? Math.min(12, Math.max(1, Math.round(L / 46))) : 1;
        for (var s = 0; s < sub; s++) { var f = s / sub; out.push(x0 + dx * f + (wob ? hash(q, seed) * wob : 0), y0 + dy * f + (wob ? hash(q + 0.5, seed) * wob : 0)); q++; }
      }
      if (!closed) out.push(T[n * 2 - 2], T[n * 2 - 1]);
      this.B.stroke(out, out.length >> 1, rgb(o.stroke), al, lw, closed);
    }
  };
  var rrCache = {};
  G.rr = function (w, h, r) { // rounded rectangle path at the origin (cached)
    var k = w + '|' + h + '|' + r, p = rrCache[k]; if (p) return p;
    p = []; r = Math.min(r, w / 2, h / 2);
    if (r < 1) p = [0, 0, w, 0, w, h, 0, h];
    else { var cs = [[w - r, r, -90], [w - r, h - r, 0], [r, h - r, 90], [r, r, 180]]; for (var c = 0; c < 4; c++) for (var i = 0; i <= 4; i++) { var a = (cs[c][2] + i * 22.5) * Math.PI / 180; p.push(cs[c][0] + Math.cos(a) * r, cs[c][1] + Math.sin(a) * r); } }
    return (rrCache[k] = p);
  };
  G.rect = function (x, y, w, h, o) { this.save(); this.translate(x, y); o.convex = true; this.poly(this.rr(Math.round(w), Math.round(h), o.r || 0), o); this.restore(); };
  var circ = {};
  G.circle = function (x, y, r, o, ry) {
    var n = r > 60 ? 40 : r > 9 ? 24 : 14, p = circ[n];
    if (!p) { p = circ[n] = []; for (var i = 0; i < n; i++) p.push(Math.cos(i / n * 6.2832), Math.sin(i / n * 6.2832)); }
    this.save(); this.translate(x, y); var m = this.m, lw = o.lw; this.scale(r, ry || r); o.convex = true;
    // keep the stroke width in outer units: undo the radius scale
    if (o.stroke) o.lw = (lw || 4) / Math.sqrt(r * (ry || r));
    var w0 = o.wob; if (o.wob == null) o.wob = r < 30 ? 0.35 : r < 80 ? 0.8 : 1.4;
    this.poly(p, o); o.lw = lw; o.wob = w0; this.restore();
  };
  G.line = function (pts, o) { o.open = true; this.poly(pts, o); o.open = false; };
  G.measure = measure;
  // o: { size, w (weight), c (color), al ('l'|'c'|'r'), a (opacity), tab (tabular digits) }
  G.text = function (str, x, y, o) {
    str = String(str); var size = o.size || 32, al = this.a * (o.a == null ? 1 : o.a); if (al <= 0.003 || !str) return 0;
    var c = rgb(o.c || this.ink), wt = o.w || 500, i;
    if (o.tab) {
      var adv = measure('0', size, wt), tw = 0, ws = [];
      for (i = 0; i < str.length; i++) { var ch = str.charAt(i), cw = ch >= '0' && ch <= '9' ? adv : measure(ch, size, wt); ws.push(cw); tw += cw; }
      var cx = o.al === 'c' ? x - tw / 2 : o.al === 'r' ? x - tw : x;
      for (i = 0; i < str.length; i++) { var ch2 = str.charAt(i); if (ch2 !== ' ' && ch2 !== ' ') this.B.text(ch2, cx + (ws[i] - measure(ch2, size, wt)) / 2, y, size, wt, c, al, this.m); cx += ws[i]; }
      return tw;
    }
    var w = measure(str, size, wt);
    this.B.text(str, o.al === 'c' ? x - w / 2 : o.al === 'r' ? x - w : x, y, size, wt, c, al, this.m);
    return w;
  };
  var wrapCache = {};
  G.wrap = function (str, maxW, size, wt) {
    var k = maxW + '|' + size + '|' + wt + '|' + str, v = wrapCache[k]; if (v) return v;
    var words = String(str).split(' '), lines = [], cur = '';
    for (var i = 0; i < words.length; i++) { var t = cur ? cur + ' ' + words[i] : words[i]; if (cur && measure(t, size, wt) > maxW) { lines.push(cur); cur = words[i]; } else cur = t; }
    if (cur) lines.push(cur);
    return (wrapCache[k] = lines);
  };
  // Multi-line text; returns the height used.
  G.para = function (str, x, y, maxW, o) {
    var lines = this.wrap(str, maxW, o.size, o.w || 500), lh = (o.lh || 1.2) * o.size;
    for (var i = 0; i < lines.length; i++) this.text(lines[i], x, y + i * lh, o);
    return lines.length * lh;
  };
  G.setImage = function (img) { this.B.setImage(img); };
  G.hasImage = function () { return !!this.B.hasImg; };
  G.setFace = function (img) { this.B.setFace(img); };
  G.hasFace = function () { return !!this.B.hasFace; };
  G.face = function (x, y, r, crop, a) { var al = this.a * (a == null ? 1 : a); if (al > 0.003) this.B.face(x, y, r, crop, al, this.m); };
  G.image = function (x, y, w, h, a) { var al = this.a * (a == null ? 1 : a); if (al > 0.003) this.B.image(x, y, w, h, al, this.m); };
  G.stats = function () { return { verts: this.B.n, renderer: this.name, atlasResets: this.B.resets || 0 }; };
  G.dispose = function () { this.B.dispose(); };
  window.BioGfx = Gfx;
})();
