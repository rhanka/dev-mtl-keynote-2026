// Slide shell: fixed 16:9 stage, header/navigation, camera, sprite scene (WebGL with a Canvas2D
// fallback), transitions, picking, detail panel, host API. It knows nothing about the slide's data:
// a slide supplies sprites, skins (canvas drawings), layouts per view and panel content.
(function () {
  'use strict';
  var W = 1920, H = 1080, FOV = 28;
  var D0 = (H / 2) / Math.tan(FOV * Math.PI / 360);
  var clamp = function (x, a, b) { return Math.min(b, Math.max(a, x)); };
  var lerp = function (a, b, k) { return a + (b - a) * k; };
  var ease = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var el = function (tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  var hex = function (h) { var n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

  function create(opts) {
    var THREE = window.THREE;
    var slide = opts.slide;
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var params = new URLSearchParams(location.search);
    if (params.get('motion') === 'reduce') reduced = true;
    var S = { lang: opts.lang || 'en', view: null, step: 0, paused: false, disposed: false, panelOpen: false };
    var t = function (o) { return o == null ? '' : (typeof o === 'string' ? o : (o[S.lang] != null ? o[S.lang] : o.en)); };

    // ---------- DOM ----------
    var root = opts.root;
    root.classList.add('ss-viewport');
    var stage = el('div', 'ss-stage');
    var surface = el('div', 'ss-surface');
    var canvas = el('canvas', 'ss-canvas');
    surface.appendChild(canvas);
    surface.setAttribute('tabindex', '0');
    surface.setAttribute('aria-label', 'Interactive scene');
    var overlay = el('div', 'ss-overlay');
    var ring = el('div', 'ss-ring', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>');
    var pop = el('div', 'ss-pop');
    overlay.appendChild(ring); overlay.appendChild(pop);
    var header = el('header', 'ss-header');
    var logo = el('button', 'ss-logo', opts.logoSvg); logo.setAttribute('aria-label', 'First step');
    var nav = el('nav', 'ss-nav');
    var langBtn = el('button', 'ss-lang');
    header.appendChild(logo); header.appendChild(nav); header.appendChild(langBtn);
    var panel = el('aside', 'ss-panel');
    var panelBody = el('div', 'ss-panel__body');
    var panelClose = el('button', 'ss-panel__close', '&times;'); panelClose.setAttribute('aria-label', 'Close');
    panel.appendChild(panelClose); panel.appendChild(panelBody);
    var steps = el('div', 'ss-steps');
    var hint = el('div', 'ss-hint');
    var fpsBox = el('div', 'ss-fps');
    [surface, overlay, header, panel, steps, hint, fpsBox].forEach(function (n) { stage.appendChild(n); });
    root.appendChild(stage);

    var navBtns = {};
    function buildNav() {
      nav.innerHTML = '';
      opts.views.forEach(function (v, i) {
        var b = el('button', 'ss-nav__item' + (v.aux ? ' ss-nav__item--aux' : ''));
        b.textContent = t(v.label);
        b.title = t(v.label) + (i < 10 ? ' (' + ((i + 1) % 10) + ')' : '');
        b.addEventListener('click', function () { go(v.id); });
        navBtns[v.id] = b; nav.appendChild(b);
      });
      langBtn.innerHTML = '<span class="' + (S.lang === 'en' ? 'on' : '') + '">EN</span><span class="' + (S.lang === 'fr' ? 'on' : '') + '">FR</span>';
      langBtn.title = S.lang === 'en' ? 'Passer en français (L)' : 'Switch to English (L)';
      markNav();
    }
    function markNav() {
      Object.keys(navBtns).forEach(function (id) { navBtns[id].classList.toggle('is-active', id === S.view); navBtns[id].setAttribute('aria-current', id === S.view ? 'true' : 'false'); });
      steps.innerHTML = '';
      opts.sequence.forEach(function (id, i) {
        var d = el('button', 'ss-steps__dot' + (id === S.view ? ' is-on' : ''));
        d.title = (i + 1) + ' / ' + opts.sequence.length;
        d.addEventListener('click', function () { go(id); });
        steps.appendChild(d);
      });
      var si = opts.sequence.indexOf(S.view);
      steps.appendChild(el('span', 'ss-steps__n', si >= 0 ? (si + 1) + ' / ' + opts.sequence.length : ''));
      hint.textContent = t(slide.hint ? slide.hint(S.view) : '');
    }

    function fit() {
      var k = Math.min(root.clientWidth / W, root.clientHeight / H) || 1;
      stage.style.transform = 'translate(-50%,-50%) scale(' + k + ')';
      S.k = k;
      if (backend) backend.resize(k);
      dirty = true; kick();
    }

    // ---------- camera ----------
    var cam = { cx: W / 2, cy: H / 2, zoom: 1, tx: 0, ty: 0 };
    var camTo = null; // {from, to, t0, dur}
    var userCam = false;
    var camera = new THREE.PerspectiveCamera(FOV, W / H, 20, 30000);
    var v3 = new THREE.Vector3(), ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    function applyCam(extraTiltX, extraTiltY, dip) {
      var d = D0 / (cam.zoom * (dip || 1));
      var ax = cam.tx + (extraTiltX || 0), ay = cam.ty + (extraTiltY || 0);
      // Orbit around the target (cx, cy, 0). World y is down; three y is up.
      var px = Math.sin(ay) * Math.cos(ax) * d, py = Math.sin(ax) * d, pz = Math.cos(ay) * Math.cos(ax) * d;
      camera.position.set(cam.cx + px, -cam.cy + py, pz);
      camera.up.set(0, 1, 0);
      camera.lookAt(cam.cx, -cam.cy, 0);
      camera.updateMatrixWorld(true);
      camera.updateProjectionMatrix();
    }
    // World (x, y-down, z) -> stage px.
    function project(x, y, z) { v3.set(x, -y, z || 0).project(camera); return [(v3.x + 1) / 2 * W, (1 - v3.y) / 2 * H]; }
    // Stage px -> world point on plane z.
    function unproject(sx, sy, z) {
      ndc.set(sx / W * 2 - 1, 1 - sy / H * 2);
      ray.setFromCamera(ndc, camera);
      var o = ray.ray.origin, d = ray.ray.direction, k = ((z || 0) - o.z) / d.z;
      return [o.x + d.x * k, -(o.y + d.y * k)];
    }
    function camTarget() {
      // When the panel is open, fit the whole stage into the area left of it.
      if (S.panelOpen) { var z = (W - PANEL_W) / W; return { cx: W / 2 / z, cy: 592 - (592 - H / 2) / z, zoom: z, tx: 0, ty: 0 }; }
      return { cx: W / 2, cy: H / 2, zoom: 1, tx: 0, ty: 0 };
    }
    var PANEL_W = opts.panelWidth || 620;
    function moveCam(to, dur) {
      if (reduced || !dur) { cam.cx = to.cx; cam.cy = to.cy; cam.zoom = to.zoom; camTo = null; dirty = true; kick(); return; }
      camTo = { from: { cx: cam.cx, cy: cam.cy, zoom: cam.zoom }, to: to, t0: now(), dur: dur }; kick();
    }
    function resetCam(dur) { userCam = false; moveCam(camTarget(), dur == null ? 700 : dur); }

    // ---------- sprites ----------
    var sprites = [], byId = {};
    var SS = 2;
    var skins = new Map(); // key -> {canvas, w, h, tex, used}
    function skinOf(id, key) {
      if (!key) return null;
      var k = id + '|' + key + '|' + S.lang;
      var sk = skins.get(k);
      if (!sk) {
        var def = slide.skin(id, key, S.lang);
        var c = document.createElement('canvas');
        c.width = Math.ceil(def.w * SS); c.height = Math.ceil(def.h * SS);
        var g = c.getContext('2d');
        g.scale(SS, SS);
        def.draw(g, def.w, def.h);
        sk = { key: k, canvas: c, w: def.w, h: def.h, tex: null };
        skins.set(k, sk);
      }
      sk.used = frameNo;
      return sk;
    }
    function purgeSkins(keep) {
      skins.forEach(function (sk, k) { if (!keep.has(k)) { if (backend) backend.dropSkin(sk); skins.delete(k); } });
    }
    function setSprites(list) {
      sprites = list.map(function (d, i) {
        return { id: d.id, i: i, shape: d.shape || 'rect', radius: d.radius || 0, shadow: d.shadow !== false, pick: d.pick !== false, drag: !!d.drag,
          cur: { x: W / 2, y: H / 2, z: 0, s: 1, rot: 0, a: 0, w: 10, h: 10 }, from: null, to: null, t0: 0, dur: 0, lift: 0,
          skinA: null, skinB: null, mix: 0, dim: 1, dimTo: 1, hover: 0, hoverTo: 0, visible: false };
      });
      byId = {}; sprites.forEach(function (s) { byId[s.id] = s; });
      if (backend) backend.setSprites(sprites);
    }

    // ---------- edges ----------
    var edges = new Map(); // id -> {a, b, color, alpha, width, dash, cur, to}
    function setEdges(list) {
      var seen = new Set();
      (list || []).forEach(function (e) {
        var id = e.id || (e.a + '>' + e.b);
        seen.add(id);
        var o = edges.get(id);
        if (!o) { o = { id: id, cur: 0 }; edges.set(id, o); }
        o.a = e.a; o.b = e.b; o.color = e.color || [0.004, 0.02, 0.37]; o.width = e.width || 2; o.dash = !!e.dash; o.to = e.alpha == null ? 0.5 : e.alpha;
      });
      edges.forEach(function (o, id) { if (!seen.has(id)) o.to = 0; });
    }

    // ---------- view transitions ----------
    var now = function () { return performance.now(); };
    var transEnd = 0, transStart = 0, transDur = 0, frameNo = 0, dirty = true, running = false, swayOn = false;
    function applyLayout(L, dur, stagger) {
      var t0 = now();
      var n = 0;
      var keep = new Set();
      sprites.forEach(function (sp) {
        var p = L.poses[sp.id];
        var c = sp.cur;
        var to;
        if (p && p.a !== 0) {
          var sk = skinOf(sp.id, p.skin);
          keep.add(sk.key);
          to = { x: p.x, y: p.y, z: p.z || 0, s: p.s == null ? 1 : p.s, rot: p.rot || 0, a: p.a == null ? 1 : p.a, w: sk.w, h: sk.h };
          if (c.a < 0.01) { // appearing: spawn from the given origin, else in place
            var sx = p.fromX != null ? p.fromX : p.x, sy = p.fromY != null ? p.fromY : p.y;
            c.x = sx; c.y = sy; c.z = to.z; c.s = to.s * (p.fromX != null ? 0.3 : 0.8); c.rot = to.rot; c.w = sk.w; c.h = sk.h;
            sp.skinA = sk; sp.skinB = null; sp.mix = 0;
          } else if (sp.skinA !== sk) { sp.skinB = sk; sp.mix = 0; }
          else { sp.skinB = null; sp.mix = 0; }
          sp.pickNow = p.pick !== false && sp.pick;
          sp.dragNow = !!p.drag;
          sp.shadowNow = p.shadow !== false && sp.shadow;
          sp.visible = true;
        } else {
          to = { x: p && p.x != null ? p.x : c.x, y: p && p.y != null ? p.y : c.y, z: c.z, s: c.s * (p && p.x != null ? 0.3 : 0.8), rot: c.rot, a: 0, w: c.w, h: c.h };
          sp.pickNow = false; sp.visible = false; sp.skinB = null;
          if (sp.skinA) keep.add(sp.skinA.key);
        }
        if (sp.skinA) keep.add(sp.skinA.key);
        var dist = Math.hypot(to.x - c.x, to.y - c.y);
        sp.from = { x: c.x, y: c.y, z: c.z, s: c.s, rot: c.rot, a: c.a, w: c.w, h: c.h };
        sp.to = to;
        var d = reduced ? 0 : dur;
        sp.t0 = t0 + (reduced ? 0 : (stagger ? (n++ % 40) * stagger : 0));
        sp.dur = d;
        sp.lift = (!reduced && stagger && dist > 60) ? 90 + ((sp.i * 53) % 160) : 0;
        if (!d) { finish(sp); }
      });
      setEdges(L.edges);
      transStart = t0; transDur = reduced ? 0 : dur + (stagger ? 40 * stagger : 0); transEnd = t0 + transDur;
      S.keep = keep; S.tilt = !reduced && stagger ? (L.tilt == null ? 0.16 : L.tilt) : 0;
      swayOn = !!L.sway && !reduced && !(backend && backend.software);
      dirty = true; kick();
      // One more frame after the transition, to release the skins the new view no longer uses.
      clearTimeout(S.purgeTimer); S.purgeTimer = setTimeout(function () { dirty = true; kick(); }, transDur + 80);
    }
    // Draw and upload the skins of the next step while idle, so that the next transition starts without a hitch.
    function prewarm() {
      var i = opts.sequence.indexOf(S.view), nextId = i >= 0 ? opts.sequence[i + 1] : null;
      if (!nextId) return;
      clearTimeout(S.warmTimer);
      S.warmTimer = setTimeout(function () {
        if (S.disposed || S.view !== opts.sequence[i]) return;
        var L = slide.layout(nextId), ids = Object.keys(L.poses), k = 0;
        (function step() {
          if (S.disposed || S.view !== opts.sequence[i] || S.keep) return;
          for (var n = 0; n < 6 && k < ids.length; k++) { var p = L.poses[ids[k]]; if (p && p.a !== 0 && p.skin) { backend.warm(skinOf(ids[k], p.skin)); n++; } }
          if (k < ids.length) setTimeout(step, 16);
        })();
      }, 250);
    }
    function finish(sp) {
      var c = sp.cur, to = sp.to;
      c.x = to.x; c.y = to.y; c.z = to.z; c.s = to.s; c.rot = to.rot; c.a = to.a; c.w = to.w; c.h = to.h;
      if (sp.skinB) { sp.skinA = sp.skinB; sp.skinB = null; sp.mix = 0; }
      sp.to = null;
    }
    function go(viewId, o) {
      o = o || {};
      if (!opts.views.some(function (v) { return v.id === viewId; })) return false;
      var prev = S.view;
      S.view = viewId;
      var si = opts.sequence.indexOf(viewId); if (si >= 0) S.step = si;
      hidePop(); setHover(null);
      if (slide.onView) slide.onView(viewId, prev);
      var L = slide.layout(viewId);
      applyLayout(L, o.instant || prev == null ? 0 : (L.dur || 1300), o.instant || prev == null ? 0 : 14);
      if (!S.panelOpen) resetCam(o.instant ? 0 : 900); else moveCam(camTarget(), 600);
      markNav();
      if (!o.silent) { setHash(); post({ type: 'state', view: S.view, step: opts.sequence.indexOf(S.view), steps: opts.sequence.length }); }
      return true;
    }
    function relayout(dur) { var L = slide.layout(S.view); applyLayout(L, dur == null ? 750 : dur, 0); }
    function next() {
      var i = opts.sequence.indexOf(S.view);
      if (i < 0) { go(opts.sequence[S.step]); return; }
      if (i >= opts.sequence.length - 1) { post({ type: 'edge', direction: 'next' }); flashEdge(); return; }
      go(opts.sequence[i + 1]);
    }
    function prev() {
      var i = opts.sequence.indexOf(S.view);
      if (i < 0) { go(opts.sequence[S.step]); return; }
      if (i <= 0) { post({ type: 'edge', direction: 'prev' }); flashEdge(); return; }
      go(opts.sequence[i - 1]);
    }
    function flashEdge() { steps.classList.remove('is-edge'); void steps.offsetWidth; steps.classList.add('is-edge'); }

    // ---------- frame loop ----------
    var backend = null, last = 0, fps = { n: 0, t: 0, v: 0, min: 1e9, frames: 0, start: 0 };
    function kick() { if (!running && !S.paused && !S.disposed) { running = true; last = 0; requestAnimationFrame(frame); } }
    function frame(ts) {
      if (S.paused || S.disposed) { running = false; return; }
      var T = now();
      frameNo++;
      var active = false, tweening = false;
      // camera tween
      if (camTo) {
        var k = clamp((T - camTo.t0) / camTo.dur, 0, 1), e = ease(k);
        cam.cx = lerp(camTo.from.cx, camTo.to.cx, e); cam.cy = lerp(camTo.from.cy, camTo.to.cy, e); cam.zoom = lerp(camTo.from.zoom, camTo.to.zoom, e);
        if (k >= 1) camTo = null; else active = true;
      }
      var tk = transDur ? clamp((T - transStart) / transDur, 0, 1) : 1;
      var bump = Math.sin(Math.PI * tk);
      var sway = swayOn && tk >= 1 && !userCam ? 1 : 0;
      applyCam(-S.tilt * bump + sway * 0.012 * Math.sin(T / 2300), S.tilt * 0.6 * bump * (S.tiltDir || 1) + sway * 0.02 * Math.sin(T / 3100), 1 - 0.05 * bump);
      if (tk < 1 || sway || S.keep && T <= transEnd) active = true;
      // sprites
      for (var i = 0; i < sprites.length; i++) {
        var sp = sprites[i], c = sp.cur;
        if (sp.to) {
          var q = sp.dur ? clamp((T - sp.t0) / sp.dur, 0, 1) : 1, e2 = ease(q), f = sp.from, to = sp.to;
          c.x = lerp(f.x, to.x, e2); c.y = lerp(f.y, to.y, e2); c.s = lerp(f.s, to.s, e2); c.rot = lerp(f.rot, to.rot, e2);
          c.z = lerp(f.z, to.z, e2) + Math.sin(Math.PI * q) * sp.lift;
          c.a = lerp(f.a, to.a, to.a > f.a ? Math.min(1, e2 * 1.6) : e2);
          c.w = lerp(f.w, to.w, e2); c.h = lerp(f.h, to.h, e2);
          if (sp.skinB) { var mq = clamp((q - 0.4) / 0.2, 0, 1); sp.mix = mq * mq * (3 - 2 * mq); }
          if (q >= 1) finish(sp); else { active = true; tweening = true; }
        }
        if (sp.dim !== sp.dimTo) { sp.dim = Math.abs(sp.dimTo - sp.dim) < 0.01 ? sp.dimTo : lerp(sp.dim, sp.dimTo, reduced ? 1 : 0.18); active = true; }
        if (sp.hover !== sp.hoverTo) { sp.hover = Math.abs(sp.hoverTo - sp.hover) < 0.01 ? sp.hoverTo : lerp(sp.hover, sp.hoverTo, reduced ? 1 : 0.25); active = true; }
      }
      edges.forEach(function (o, id) {
        if (o.cur !== o.to) { o.cur = Math.abs(o.to - o.cur) < 0.005 ? o.to : lerp(o.cur, o.to, reduced ? 1 : 0.12); active = true; }
        if (o.cur === 0 && o.to === 0) edges.delete(id);
      });
      backend.render(sprites, edges, camera, byId);
      placeOverlay();
      if (tk >= 1 && S.keep && !tweening) {
        // Release the skins of everything that is now hidden.
        var keep = new Set();
        sprites.forEach(function (sp) { if (sp.cur.a > 0.01 && sp.skinA) keep.add(sp.skinA.key); else if (!sp.to) sp.skinA = null; });
        purgeSkins(keep); S.keep = null; prewarm(); if (slide.onSettled) slide.onSettled(S.view); }
      // fps
      if (last) { var dt = ts - last; fps.n++; fps.t += dt; fps.frames++; if (dt > fps.worst) fps.worst = dt; if (fps.t >= 500) { fps.v = 1000 * fps.n / fps.t; fps.n = 0; fps.t = 0; if (fpsBox.classList.contains('is-on')) fpsBox.textContent = fps.v.toFixed(0) + ' fps · ' + backend.name; } }
      last = ts;
      dirty = false;
      if (active || dirty) requestAnimationFrame(frame); else { running = false; }
    }

    // ---------- picking ----------
    function stagePoint(ev) { var r = stage.getBoundingClientRect(); return [(ev.clientX - r.left) / r.width * W, (ev.clientY - r.top) / r.height * H]; }
    function pick(sx, sy) {
      var best = null, bz = -1e9;
      for (var i = 0; i < sprites.length; i++) {
        var sp = sprites[i], c = sp.cur;
        if (!sp.pickNow || c.a < 0.4 || sp.dim < 0.15) continue;
        var p = unproject(sx, sy, c.z), dx = p[0] - c.x, dy = p[1] - c.y;
        var cs = Math.cos(-c.rot), sn = Math.sin(-c.rot), lx = dx * cs - dy * sn, ly = dx * sn + dy * cs;
        var hw = c.w * c.s / 2, hh = c.h * c.s / 2;
        var inside = sp.shape === 'circle' ? (lx * lx + ly * ly <= hw * hw) : (Math.abs(lx) <= hw && Math.abs(ly) <= hh);
        if (inside && (c.z > bz || (c.z === bz && best && sp.i > best.i))) { best = sp; bz = c.z; }
      }
      return best;
    }

    // ---------- hover ring + popover ----------
    var hoverId = null, popId = null;
    function setHover(id) {
      if (hoverId === id) return;
      if (hoverId && byId[hoverId]) byId[hoverId].hoverTo = 0;
      hoverId = id;
      if (id && byId[id]) byId[id].hoverTo = 1;
      surface.style.cursor = id ? 'pointer' : '';
      if (slide.onHover) slide.onHover(id);
      kick();
    }
    function showPop(id, html) { popId = id; pop.innerHTML = html; pop.classList.add('is-on'); placeOverlay(); }
    function hidePop() { popId = null; pop.classList.remove('is-on'); }
    var ringId = null;
    function showRing(id) { ringId = id; ring.classList.toggle('is-on', !!id); placeOverlay(); }
    function spriteBox(sp) {
      var c = sp.cur, p = project(c.x, c.y, c.z), q = project(c.x + c.w * c.s / 2, c.y, c.z), r = project(c.x, c.y + c.h * c.s / 2, c.z);
      var hs = 1 + 0.07 * sp.hover; return { x: p[0], y: p[1], hw: Math.abs(q[0] - p[0]) * hs, hh: Math.abs(r[1] - p[1]) * hs };
    }
    function placeOverlay() {
      if (ringId && byId[ringId]) {
        var b = spriteBox(byId[ringId]);
        ring.style.cssText = 'left:' + (b.x - b.hw) + 'px;top:' + (b.y - b.hh) + 'px;width:' + (2 * b.hw) + 'px;height:' + (2 * b.hh) + 'px';
      }
      if (popId && byId[popId]) {
        var c = spriteBox(byId[popId]);
        var pw = pop.offsetWidth || 460, ph = pop.offsetHeight || 200;
        var x = c.x + c.hw + 18; if (x + pw > W - 16 - (S.panelOpen ? PANEL_W : 0)) x = c.x - c.hw - 18 - pw;
        var y = clamp(c.y - ph / 2, 116, H - ph - 16);
        pop.style.left = Math.max(12, x) + 'px'; pop.style.top = y + 'px';
      }
    }

    // ---------- dimming ----------
    function setDim(set) { sprites.forEach(function (sp) { sp.dimTo = !set || set.has(sp.id) ? 1 : 0.16; }); kick(); }

    // ---------- panel ----------
    function openPanel(html) {
      panelBody.innerHTML = html; panelBody.scrollTop = 0;
      if (!S.panelOpen) { S.panelOpen = true; panel.classList.add('is-open'); if (!userCam) moveCam(camTarget(), 600); }
    }
    function closePanel() {
      if (!S.panelOpen) return;
      S.panelOpen = false; panel.classList.remove('is-open');
      if (!userCam) moveCam(camTarget(), 600);
      if (slide.onPanelClose) slide.onPanelClose();
    }
    panelClose.addEventListener('click', closePanel);
    panelBody.addEventListener('click', function (ev) {
      var a = ev.target.closest('[data-act]');
      if (a && slide.onAction) { ev.preventDefault(); slide.onAction(a.getAttribute('data-act'), a.getAttribute('data-arg')); }
    });

    // ---------- pointer input ----------
    var ptrs = new Map(), drag = null, focusI = -1;
    surface.addEventListener('pointerdown', function (ev) {
      try { surface.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic event */ }
      var p = stagePoint(ev);
      ptrs.set(ev.pointerId, p);
      if (ptrs.size === 2) { var a = Array.from(ptrs.values()); drag = { pinch: Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]), zoom: cam.zoom }; return; }
      var sp = pick(p[0], p[1]);
      drag = { sx: p[0], sy: p[1], moved: false, sp: sp, cx: cam.cx, cy: cam.cy, w0: unproject(p[0], p[1], sp ? sp.cur.z : 0), ox: sp ? sp.cur.x : 0, oy: sp ? sp.cur.y : 0, touch: ev.pointerType === 'touch' };
    });
    surface.addEventListener('pointermove', function (ev) {
      var p = stagePoint(ev);
      if (ptrs.has(ev.pointerId)) ptrs.set(ev.pointerId, p);
      if (drag && drag.pinch && ptrs.size === 2) {
        var a = Array.from(ptrs.values()), d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]);
        cam.zoom = clamp(drag.zoom * d / drag.pinch, 0.4, 6); userCam = true; camTo = null; dirty = true; kick(); return;
      }
      if (drag && !drag.pinch) {
        if (!drag.moved && Math.hypot(p[0] - drag.sx, p[1] - drag.sy) > 6) { drag.moved = true; hidePop(); showRing(null); }
        if (drag.moved) {
          if (drag.sp && drag.sp.dragNow) {
            var w = unproject(p[0], p[1], drag.sp.cur.z);
            var nx = drag.ox + w[0] - drag.w0[0], ny = drag.oy + w[1] - drag.w0[1];
            drag.sp.cur.x = nx; drag.sp.cur.y = ny; if (drag.sp.to) { drag.sp.to.x = nx; drag.sp.to.y = ny; }
            if (slide.onDrag) slide.onDrag(drag.sp.id, nx, ny);
          } else {
            cam.cx = drag.cx - (p[0] - drag.sx) / cam.zoom; cam.cy = drag.cy - (p[1] - drag.sy) / cam.zoom; userCam = true; camTo = null;
          }
          dirty = true; kick();
        }
        return;
      }
      if (ev.pointerType !== 'touch') { var sp = pick(p[0], p[1]); setHover(sp ? sp.id : null); }
    });
    function up(ev) {
      ptrs.delete(ev.pointerId);
      if (!drag) return;
      var d = drag; if (ptrs.size === 0) drag = null;
      if (d.pinch || d.moved) return;
      if (d.sp) { if (d.touch) setHover(d.sp.id); if (slide.onClick) slide.onClick(d.sp.id, ev); }
      else if (slide.onBackground) slide.onBackground(ev);
    }
    surface.addEventListener('pointerup', up);
    surface.addEventListener('pointercancel', function (ev) { ptrs.delete(ev.pointerId); drag = null; });
    surface.addEventListener('pointerleave', function () { if (!drag) setHover(null); });
    surface.addEventListener('dblclick', function (ev) { var p = stagePoint(ev); if (!pick(p[0], p[1])) resetCam(); });
    surface.addEventListener('wheel', function (ev) {
      ev.preventDefault();
      var p = stagePoint(ev), w0 = unproject(p[0], p[1], 0);
      cam.zoom = clamp(cam.zoom * Math.exp(-ev.deltaY * 0.0015), 0.4, 6);
      applyCam(0, 0, 1);
      var w1 = unproject(p[0], p[1], 0);
      cam.cx += w0[0] - w1[0]; cam.cy += w0[1] - w1[1];
      userCam = true; camTo = null; hidePop(); dirty = true; kick();
    }, { passive: false });

    // ---------- keyboard ----------
    function onKey(ev) {
      if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var k = ev.key, inPanel = panel.contains(document.activeElement) && document.activeElement !== panelClose;
      if (k === 'Escape') { if (S.panelOpen) closePanel(); else if (userCam) resetCam(); else if (slide.onEscape) slide.onEscape(); ev.preventDefault(); return; }
      if (inPanel && (k === ' ' || k === 'Enter' || k === 'ArrowDown' || k === 'ArrowUp' || k === 'PageDown' || k === 'PageUp')) return;
      if (document.activeElement && document.activeElement.tagName === 'BUTTON' && (k === ' ' || k === 'Enter')) return;
      if (k === 'ArrowRight' || k === 'PageDown' || k === ' ' || k === 'ArrowDown') { next(); ev.preventDefault(); }
      else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'Backspace' || k === 'ArrowUp') { prev(); ev.preventDefault(); }
      else if (k === 'Home') { go(opts.sequence[0]); ev.preventDefault(); }
      else if (k === 'End') { go(opts.sequence[opts.sequence.length - 1]); ev.preventDefault(); }
      else if (k === 'l' || k === 'L') { setLang(S.lang === 'en' ? 'fr' : 'en'); }
      else if (k === '+' || k === '=') { cam.zoom = clamp(cam.zoom * 1.2, 0.4, 6); userCam = true; dirty = true; kick(); }
      else if (k === '-') { cam.zoom = clamp(cam.zoom / 1.2, 0.4, 6); userCam = true; dirty = true; kick(); }
      else if (k === '0' && ev.shiftKey) { resetCam(); }
      else if (/^[0-9]$/.test(k)) { var i = k === '0' ? 9 : Number(k) - 1; if (opts.views[i]) go(opts.views[i].id); }
      else if (k === 'Tab' && document.activeElement === surface) {
        var list = sprites.filter(function (s) { return s.pickNow && s.cur.a > 0.4; });
        if (!list.length) return;
        focusI = (focusI + (ev.shiftKey ? -1 : 1) + list.length) % list.length;
        setHover(list[focusI].id); ev.preventDefault();
      }
      else if (k === 'Enter' && hoverId) { if (slide.onClick) slide.onClick(hoverId, ev); ev.preventDefault(); }
      else if (k === 'p' || k === 'P') { fpsBox.classList.toggle('is-on'); }
      else if (slide.onKey) slide.onKey(k, ev);
    }
    window.addEventListener('keydown', onKey);

    // ---------- language ----------
    function setLang(l) {
      if (l !== 'en' && l !== 'fr') return;
      S.lang = l; document.documentElement.lang = l;
      buildNav();
      sprites.forEach(function (sp) { sp.skinA = sp.cur.a > 0.01 ? sp.skinA : null; });
      var L = slide.layout(S.view);
      // Redraw current skins in the new language (crossfade in place).
      applyLayout(L, 400, 0);
      if (slide.onLang) slide.onLang(l);
      setHash();
    }
    langBtn.addEventListener('click', function () { setLang(S.lang === 'en' ? 'fr' : 'en'); });
    logo.addEventListener('click', function () { go(opts.sequence[0]); });

    // ---------- host API ----------
    var NS = 'slide';
    function post(m) { m.source = NS; m.slide = opts.id; try { if (window.parent && window.parent !== window) window.parent.postMessage(m, '*'); } catch (e) { /* no host */ } if (opts.onMessage) opts.onMessage(m); }
    function onMsg(ev) {
      var m = ev.data; if (!m || typeof m !== 'object') return;
      if (m.slide && m.slide !== opts.id) return;
      var ty = m.type;
      if (ty === 'next') next(); else if (ty === 'prev') prev();
      else if (ty === 'goto') { if (m.view) go(m.view); else if (m.step != null && opts.sequence[m.step]) go(opts.sequence[m.step]); }
      else if (ty === 'enter') { closePanel(); go(opts.sequence[m.from === 'end' ? opts.sequence.length - 1 : 0], { instant: true }); resume(); }
      else if (ty === 'sequence') setSequence(m.views);
      else if (ty === 'lang') setLang(m.lang);
      else if (ty === 'pause') pause(); else if (ty === 'resume') resume();
      else if (ty === 'state') post({ type: 'state', view: S.view, step: opts.sequence.indexOf(S.view), steps: opts.sequence.length });
    }
    window.addEventListener('message', onMsg);
    // The host may replace the walk: a subset of the views, in any order (empty: the default walk).
    var defaultSequence = opts.sequence.slice();
    function setSequence(list) {
      var ok = (Array.isArray(list) ? list : []).filter(function (id, i, a) { return a.indexOf(id) === i && opts.views.some(function (v) { return v.id === id; }); });
      opts.sequence = ok.length ? ok : defaultSequence.slice();
      S.step = Math.max(0, opts.sequence.indexOf(S.view));
      markNav(); post({ type: 'state', view: S.view, step: opts.sequence.indexOf(S.view), steps: opts.sequence.length });
    }
    var hashLock = false;
    function setHash() {
      if (opts.hash === false) return;
      var h = '#view=' + S.view + (S.lang !== 'en' ? '&lang=' + S.lang : '');
      if (location.hash !== h) { hashLock = true; try { history.replaceState(null, '', h); } catch (e) { location.hash = h; } hashLock = false; }
    }
    function readHash() {
      var h = new URLSearchParams(location.hash.replace(/^#/, ''));
      return { view: h.get('view'), step: h.get('step'), lang: h.get('lang') };
    }
    window.addEventListener('hashchange', function () {
      if (hashLock) return; var h = readHash();
      if (h.lang && h.lang !== S.lang) setLang(h.lang);
      if (h.view && h.view !== S.view) go(h.view); else if (h.step && opts.sequence[h.step - 1]) go(opts.sequence[h.step - 1]);
    });

    // ---------- pause / dispose ----------
    function pause() { S.paused = true; }
    function resume() { if (S.disposed) return; S.paused = false; dirty = true; kick(); }
    document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); else resume(); });
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) resume(); else pause(); }); }).observe(root);
    function dispose() {
      S.disposed = true; window.removeEventListener('keydown', onKey); window.removeEventListener('message', onMsg);
      skins.forEach(function (sk) { backend.dropSkin(sk); }); skins.clear(); backend.dispose();
    }
    window.addEventListener('pagehide', function () { if (!S.disposed) dispose(); });
    window.addEventListener('resize', fit);

    // ---------- start ----------
    function makeBackend(force2d) {
      var b = null;
      if (!force2d) { try { b = window.SlideBackends.gl(canvas, THREE, { W: W, H: H, bg: opts.background || '#ffffff', onLost: function () { swap2d(); } }); } catch (e) { b = null; if (window.console) console.warn('WebGL unavailable, using the 2D renderer: ' + e.message); } }
      if (!b) b = window.SlideBackends.c2d(canvas, { W: W, H: H, bg: opts.background || '#ffffff', project: project });
      return b;
    }
    function swap2d() {
      // WebGL context lost: replace the canvas and continue with the 2D renderer.
      if (S.disposed || backend.name === '2d') return;
      var c2 = el('canvas', 'ss-canvas'); surface.replaceChild(c2, canvas); canvas = c2;
      skins.forEach(function (sk) { sk.tex = null; });
      backend = window.SlideBackends.c2d(canvas, { W: W, H: H, bg: opts.background || '#ffffff', project: project });
      backend.setSprites(sprites); backend.resize(S.k || 1);
      root.setAttribute('data-renderer', '2d'); dirty = true; kick();
    }
    backend = makeBackend(params.get('renderer') === '2d');
    root.setAttribute('data-renderer', backend.name);
    if (backend.software) SS = 1.5;
    if (params.get('fps')) fpsBox.classList.add('is-on');

    var api = {
      state: S, t: t, go: go, next: next, prev: prev, relayout: relayout, setLang: setLang, setSprites: setSprites,
      openPanel: openPanel, closePanel: closePanel, showPop: showPop, hidePop: hidePop, showRing: showRing, setDim: setDim, setHover: setHover,
      resetCam: resetCam, sprites: function () { return sprites; }, pause: pause, resume: resume, dispose: dispose, sprite: function (id) { return byId[id]; },
      stats: function () { return { fps: fps.v, renderer: backend.name, detail: backend.detail, software: !!backend.software, frames: fps.frames, running: running, sprites: sprites.length, skins: skins.size, view: S.view, lang: S.lang }; },
      resetStats: function () { fps.frames = 0; fps.worst = 0; }, worst: function () { return fps.worst; },
      start: function () {
        buildNav(); fit();
        var h = readHash();
        if (h.lang === 'fr' || h.lang === 'en') { S.lang = h.lang; buildNav(); }
        document.documentElement.lang = S.lang;
        var first = h.view && opts.views.some(function (v) { return v.id === h.view; }) ? h.view : (h.step && opts.sequence[h.step - 1]) || opts.sequence[0];
        go(first, { instant: true, silent: true });
        var labels = {}; opts.views.forEach(function (v) { labels[v.id] = v.label; });
        post({ type: 'ready', labels: labels, views: opts.views.map(function (v) { return v.id; }), sequence: opts.sequence, view: S.view, step: opts.sequence.indexOf(S.view), steps: opts.sequence.length });
      },
    };
    return api;
  }

  window.SlideShell = { create: create, W: W, H: H, hex: hex };
})();
