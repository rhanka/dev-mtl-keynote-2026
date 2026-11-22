// "Day map": live force graph of the /dev/mtl 2026 talks and the trends they carry.
// Rendered with the Sentropic design-system ForceGraph markup (st-forceGraph classes, category tones);
// adds a gentle continuous simulation, drag, faces, filters and a time replay.
(function () {
  'use strict';
  var D = window.KD_DAYMAP;
  var host = document.getElementById('daymap');
  if (!D || !host) return;
  var SVGNS = 'http://www.w3.org/2000/svg';
  var W = 1200, H = 840, CX = W / 2, CY = H / 2;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var lang = 'fr';

  function svg(tag, attrs, parent) {
    var n = document.createElementNS(SVGNS, tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (attrs[k] != null) n.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(n);
    return n;
  }
  function el(tag, cls, text, parent) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  function hexPath(r) {
    var R = Math.sqrt(Math.PI / ((3 * Math.sqrt(3)) / 2)) * r, p = [];
    for (var i = 0; i < 6; i++) { var a = (i * Math.PI) / 3 - Math.PI / 6; p.push((R * Math.cos(a)).toFixed(2) + ',' + (R * Math.sin(a)).toFixed(2)); }
    return 'M ' + p.join(' L ') + ' Z';
  }
  function starPath(r) {
    var o = 1.5953 * r, inn = o * 0.42, p = [];
    for (var i = 0; i < 10; i++) { var a = (i * Math.PI) / 5 - Math.PI / 2, rad = i % 2 === 0 ? o : inn; p.push((rad * Math.cos(a)).toFixed(2) + ',' + (rad * Math.sin(a)).toFixed(2)); }
    return 'M ' + p.join(' L ') + ' Z';
  }

  // ---------- model ----------
  var fam = {}; D.families.forEach(function (f, i) { fam[f.id] = f; f.angle = (i / D.families.length) * Math.PI * 2 - Math.PI / 2; });
  var trendById = {}; D.trends.forEach(function (t) { trendById[t.id] = t; });
  var nodes = [], byId = {}, links = [];
  function addNode(n) { nodes.push(n); byId[n.id] = n; return n; }

  addNode({ id: 'keynote', kind: 'keynote', r: 30, x: CX, y: CY, fx: CX, fy: CY, vx: 0, vy: 0, tone: 'category1', slot: 0 });
  // spread trends of a family around the family angle
  var famCount = {};
  D.trends.forEach(function (t) { famCount[t.family] = (famCount[t.family] || 0) + 1; });
  var famSeen = {};
  D.trends.forEach(function (t) {
    var f = fam[t.family], k = famSeen[t.family] = (famSeen[t.family] || 0) + 1;
    var a = f.angle + (k - (famCount[t.family] + 1) / 2) * 0.32;
    addNode({ id: 't:' + t.id, kind: 'trend', ref: t, family: t.family, tone: f.tone, r: 15, home: a, x: CX + Math.cos(a) * 200, y: CY + Math.sin(a) * 170, vx: 0, vy: 0, slot: 0, deg: 0 });
  });
  var SLOTS = ['08:30', '10:00', '11:00', '13:15', '14:15', '15:15', '16:15'];
  var talkIdx = 0;
  D.talks.forEach(function (t) {
    var ring = (talkIdx++ % 2) ? 390 : 315;
    var primary = t.links[0] ? byId['t:' + t.links[0].trend] : null;
    var a = primary ? primary.home : 0;
    var n = addNode({ id: 's:' + t.id, kind: 'talk', ref: t, tone: primary ? primary.tone : 'category1', family: primary ? primary.family : null,
      r: t.speakers.length > 1 ? 30 : 27, home: a, x: CX + Math.cos(a) * 360 + (Math.random() - 0.5) * 40, y: CY + Math.sin(a) * 300 + (Math.random() - 0.5) * 40, vx: 0, vy: 0, slot: SLOTS.indexOf(t.time), ring: ring });
    t.links.forEach(function (l) {
      var tn = byId['t:' + l.trend];
      tn.deg++;
      links.push({ s: n, t: tn, kind: 'addresses', score: l.score, conf: l.conf, why: l.why });
    });
  });
  D.similar.forEach(function (s) { links.push({ s: byId['s:' + s.a], t: byId['s:' + s.b], kind: 'similar', score: s.score, why: s.why }); });
  D.trends.forEach(function (t) { links.push({ s: byId.keynote, t: byId['t:' + t.id], kind: 'keynote', score: 0.3 }); });
  nodes.forEach(function (n) { if (n.kind === 'trend') n.r = 12 + n.deg * 2.2; });

  // ---------- DOM (design-system ForceGraph markup) ----------
  var wrap = el('div', 'st-forceGraph kd-daymap');
  wrap.setAttribute('role', 'img');
  wrap.setAttribute('aria-label', 'Carte dynamique de la journée /dev/mtl 2026 : ' + D.talks.length + ' sessions reliées à ' + D.trends.length + ' tendances, autour de la keynote.');
  host.appendChild(wrap);
  var root = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'xMidYMid meet', width: '100%', height: '100%', focusable: 'false' }, wrap);
  var defs = svg('defs', null, root);
  svg('circle', { cx: '0.5', cy: '0.5', r: '0.5' }, svg('clipPath', { id: 'kd-face', clipPathUnits: 'objectBoundingBox' }, defs));
  var clock = svg('text', { x: 24, y: 44, class: 'kd-daymap__clock' }, root);
  var gEdges = svg('g', { class: 'st-forceGraph__edges' }, root);
  var gNodes = svg('g', { class: 'st-forceGraph__nodes' }, root);

  links.forEach(function (l) {
    var cls = 'st-forceGraph__edge kd-daymap__edge--' + l.kind;
    if (l.kind === 'similar' || (l.kind === 'addresses' && l.conf !== 'EXTRACTED')) cls += ' st-forceGraph__edge--weak';
    if (l.kind === 'addresses' && l.conf === 'EXTRACTED') cls += ' st-forceGraph__edge--emphasis';
    l.elem = svg('path', { class: cls, fill: 'none', 'stroke-width': l.kind === 'addresses' ? (1 + l.score * 1.6).toFixed(2) : null, 'stroke-dasharray': l.kind === 'similar' ? '1 5' : (l.kind === 'keynote' ? '2 6' : null) }, gEdges);
  });

  function label(g, lines, dy, cls) {
    var t = svg('text', { class: 'st-forceGraph__label ' + (cls || ''), 'text-anchor': 'middle', y: dy }, g);
    lines.forEach(function (ln, i) { var sp = svg('tspan', { x: 0, dy: i === 0 ? 0 : '1.15em', class: i === 0 ? 'kd-daymap__l1' : 'kd-daymap__l2' }, t); sp.textContent = ln; });
    return t;
  }
  function wrap2(txt) {
    if (txt.length <= 20) return [txt];
    var words = txt.split(' '), a = '', i = 0;
    while (i < words.length && (a + ' ' + words[i]).trim().length <= Math.ceil(txt.length / 2) + 3) { a = (a + ' ' + words[i]).trim(); i++; }
    return [a, words.slice(i).join(' ')];
  }
  function face(g, href, r, ox, oy) {
    svg('image', { href: href, x: ox - r, y: oy - r, width: r * 2, height: r * 2, 'clip-path': 'url(#kd-face)', preserveAspectRatio: 'xMidYMid slice', class: 'kd-daymap__face' }, g);
  }
  nodes.forEach(function (n) {
    var g = svg('g', { class: 'st-forceGraph__node st-forceGraph__node--' + n.tone + ' kd-daymap__node kd-daymap__node--' + n.kind }, gNodes);
    n.g = g;
    var hit;
    if (n.kind === 'keynote') {
      hit = svg('path', { d: starPath(n.r * 0.95), class: 'st-forceGraph__shape st-forceGraph__dot' }, g);
      face(g, D.keynote.photo, n.r * 0.62, 0, 0);
      n.text = label(g, ['Keynote · 08:30', 'Du code à la décision'], n.r + 26, 'kd-daymap__label--key');
    } else if (n.kind === 'trend') {
      hit = svg('path', { d: hexPath(n.r), class: 'st-forceGraph__shape st-forceGraph__dot' }, g);
      n.text = label(g, wrap2(n.ref.fr), n.r + 16, 'kd-daymap__label--trend');
    } else {
      var t = n.ref;
      hit = svg('circle', { r: n.r + 3, class: 'st-forceGraph__dot' }, g);
      face(g, t.speakers[0].photo, n.r, t.speakers.length > 1 ? -9 : 0, 0);
      if (t.speakers.length > 1) { svg('circle', { r: 15, cx: n.r * 0.72, cy: n.r * 0.62, class: 'st-forceGraph__dot kd-daymap__duo' }, g); face(g, t.speakers[1].photo, 13, n.r * 0.72, n.r * 0.62); }
      n.text = label(g, [t.speakers.map(function (s) { return s.name.split(' ').slice(-1)[0]; }).join(' & ') + ' · ' + t.time, t.short_fr], n.r + 18, 'kd-daymap__label--talk');
    }
    hit.setAttribute('tabindex', '0');
    hit.setAttribute('role', 'button');
    hit.setAttribute('aria-label', nodeName(n));
    n.hit = hit;
    g.addEventListener('pointerenter', function () { hover(n); });
    g.addEventListener('pointerleave', function () { hover(null); });
    hit.addEventListener('focus', function () { hover(n); });
    hit.addEventListener('blur', function () { hover(null); });
    hit.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(n); } });
    g.addEventListener('pointerdown', function (e) { startDrag(n, e); });
  });

  function nodeName(n) {
    if (n.kind === 'keynote') return 'Keynote : ' + D.keynote.title;
    if (n.kind === 'trend') return 'Tendance : ' + (lang === 'fr' ? n.ref.fr : n.ref.en);
    return n.ref.time + ', ' + n.ref.speakers.map(function (s) { return s.name; }).join(' et ') + ' : ' + n.ref.title;
  }
  function relabel() {
    setTimeout(measure, 0);
    nodes.forEach(function (n) {
      var sp = n.text.querySelectorAll('tspan');
      if (n.kind === 'trend') { var w2 = wrap2(lang === 'fr' ? n.ref.fr : n.ref.en); sp[0].textContent = w2[0]; if (sp[1]) sp[1].textContent = w2[1] || ''; }
      else if (n.kind === 'talk') sp[1].textContent = lang === 'fr' ? n.ref.short_fr : n.ref.short_en;
      else { sp[1].textContent = lang === 'fr' ? 'Du code à la décision' : 'From code to decision'; }
      n.hit.setAttribute('aria-label', nodeName(n));
    });
    legendRender();
  }

  // Tooltip + legend (design-system overlay classes)
  var tip = el('div', 'st-forceGraph__tooltip', null, wrap); tip.hidden = true;
  function legendRender() { return;
    var legend;
    legend.textContent = '';
    D.families.forEach(function (f) {
      var row = el('div', 'st-forceGraph__legendEntry', null, legend);
      var s = svg('svg', { class: 'st-forceGraph__legendSwatch', viewBox: '-13 -13 26 26', width: 14, height: 14, 'aria-hidden': 'true' }, row);
      svg('path', { d: hexPath(7), class: 'st-forceGraph__legendShape st-forceGraph__legendShape--' + f.tone }, s);
      el('span', 'st-forceGraph__legendLabel', lang === 'fr' ? f.fr : f.en, row);
    });
  }
  legendRender();

  // label-aware boxes (half width, top, bottom) relative to the node centre
  function measure() {
    nodes.forEach(function (n) {
      var bb; try { bb = n.text.getBBox(); } catch (e) { bb = null; }
      var lw = bb && bb.width ? bb.width : 120, lh = bb && bb.height ? bb.height : 30;
      n.hw = Math.max(n.r + 4, lw / 2 + 4); n.top = -n.r - 4; n.bot = n.r + 10 + lh;
    });
  }
  measure();

  // ---------- interaction state ----------
  var hovered = null, selected = null, famFilter = null, showSimilar = true, showKeynote = false, visibleSlot = SLOTS.length - 1;
  function neighbours(n) {
    var set = {}; set[n.id] = true;
    links.forEach(function (l) { if (!linkVisible(l)) return; if (l.s === n) set[l.t.id] = true; if (l.t === n) set[l.s.id] = true; });
    return set;
  }
  function nodeVisible(n) {
    if (n.slot > visibleSlot) return false;
    if (!famFilter) return true;
    if (n.kind === 'keynote') return true;
    if (n.kind === 'trend') return n.family === famFilter;
    return n.ref.links.some(function (l) { return trendById[l.trend].family === famFilter; });
  }
  function linkVisible(l) {
    if (l.kind === 'similar' && !showSimilar) return false;
    if (l.kind === 'keynote' && !showKeynote) return false;
    if (!nodeVisible(l.s) || !nodeVisible(l.t)) return false;
    if (famFilter && l.kind === 'addresses' && l.t.family !== famFilter) return false;
    return true;
  }
  function paint() {
    var focus = hovered || selected, nb = focus ? neighbours(focus) : null;
    nodes.forEach(function (n) {
      var vis = nodeVisible(n);
      n.g.classList.toggle('kd-daymap__node--hidden', !vis);
      n.g.classList.toggle('st-forceGraph__node--dim', !!nb && !nb[n.id]);
      n.g.classList.toggle('st-forceGraph__node--selected', selected === n);
      n.g.classList.toggle('st-forceGraph__node--focus', hovered === n);
      n.hit.setAttribute('tabindex', vis ? '0' : '-1');
    });
    links.forEach(function (l) {
      var vis = linkVisible(l);
      l.elem.classList.toggle('kd-daymap__edge--hidden', !vis);
      l.elem.classList.toggle('st-forceGraph__edge--dim', !!focus && l.s !== focus && l.t !== focus);
      l.elem.classList.toggle('st-forceGraph__edge--hovered', !!focus && (l.s === focus || l.t === focus));
    });
  }
  function toSvgPoint(e) {
    var r = root.getBoundingClientRect(), s = Math.min(r.width / W, r.height / H);
    var ox = (r.width - W * s) / 2, oy = (r.height - H * s) / 2;
    return { x: (e.clientX - r.left - ox) / s, y: (e.clientY - r.top - oy) / s, s: s, ox: ox, oy: oy, r: r };
  }
  function hover(n) {
    hovered = n; paint();
    if (!n) { tip.hidden = true; return; }
    tip.textContent = '';
    var main = n.kind === 'talk' ? n.ref.title : n.kind === 'trend' ? (lang === 'fr' ? n.ref.fr : n.ref.en) : D.keynote.title;
    el('span', 'st-forceGraph__tooltipLabel', main, tip);
    if (n.kind === 'talk') el('span', 'st-forceGraph__tooltipMeta', n.ref.speakers.map(function (s) { return s.name; }).join(' & ') + ' · ' + n.ref.time + ' · ' + n.ref.trackLabel, tip);
    if (n.kind === 'trend') el('span', 'st-forceGraph__tooltipMeta', n.deg + ' session' + (n.deg > 1 ? 's' : '') + ' · ' + (lang === 'fr' ? fam[n.family].fr : fam[n.family].en), tip);
    var p = toSvgPoint({ clientX: 0, clientY: 0 });
    tip.style.left = ((p.ox + n.x * p.s) / p.r.width * 100) + '%';
    tip.style.top = ((p.oy + (n.y - n.r) * p.s) / p.r.height * 100) + '%';
    tip.hidden = false;
  }

  // ---------- detail panel ----------
  var panel = document.getElementById('daymap-panel');
  function factList(parent, facts) {
    var ul = el('ul', 'kd-daymap__facts', null, parent);
    facts.forEach(function (f) {
      var li = el('li', null, null, ul);
      li.appendChild(document.createTextNode(f.t + ' '));
      var src = el('span', 'kd-muted', null, li);
      if (f.url) { var a = el('a', null, f.src, src); a.href = f.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; } else src.textContent = f.src;
      el('span', 'kd-status ' + (f.status === 'fact' ? 'kd-status--fact' : 'kd-status--gap'), f.status === 'fact' ? 'FAIT' : 'secondaire', li);
    });
  }
  function select(n) {
    selected = selected === n ? null : n; paint();
    if (!panel) return;
    panel.textContent = '';
    if (!selected) { el('p', 'kd-muted', 'Clique un visage ou une tendance pour voir les liens, les chiffres et leurs sources.', panel); return; }
    n = selected;
    if (n.kind === 'talk') {
      var t = n.ref;
      el('p', 'kd-eyebrow', t.time + ' · ' + t.trackLabel, panel);
      el('h3', null, t.title, panel);
      var who = el('div', 'kd-daymap__who', null, panel);
      t.speakers.forEach(function (s) {
        var c = el('div', 'kd-daymap__person', null, who);
        var img = el('img', 'kd-daymap__avatar', null, c); img.src = s.photo; img.alt = '';
        var tx = el('div', null, null, c); el('strong', null, s.name, tx); if (s.position) el('div', 'kd-muted', s.position, tx);
      });
      if (t.description) el('p', 'kd-daymap__desc', t.description.length > 420 ? t.description.slice(0, 417) + '…' : t.description, panel);
      el('p', 'kd-eyebrow', 'Tendances portées', panel);
      t.links.forEach(function (l) {
        var tr = trendById[l.trend];
        var row = el('div', 'kd-daymap__link', null, panel);
        el('strong', null, tr.fr + ' ', row);
        el('span', 'kd-status ' + (l.conf === 'EXTRACTED' ? 'kd-status--fact' : 'kd-status--judgment'), l.conf === 'EXTRACTED' ? 'explicite' : 'inféré ' + Math.round(l.score * 100) + ' %', row);
        el('div', 'kd-muted', l.why, row);
      });
    } else if (n.kind === 'trend') {
      var tr = n.ref;
      el('p', 'kd-eyebrow', fam[tr.family].fr + ' · ' + n.deg + ' session' + (n.deg > 1 ? 's' : ''), panel);
      el('h3', null, tr.fr + ' / ' + tr.en, panel);
      factList(panel, tr.facts);
      el('p', 'kd-eyebrow', 'À voir aujourd\'hui', panel);
      var ul = el('ul', null, null, panel);
      D.talks.filter(function (t) { return t.links.some(function (l) { return l.trend === tr.id; }); }).forEach(function (t) {
        el('li', null, t.time + ' · ' + t.speakers.map(function (s) { return s.name; }).join(' & ') + ' — ' + t.title, ul);
      });
    } else {
      el('p', 'kd-eyebrow', '08:30 · Plénière', panel);
      el('h3', null, D.keynote.title, panel);
      el('p', null, 'La keynote ouvre la journée et tend un fil vers chacune des ' + D.trends.length + ' tendances. Active « Fils de la keynote » pour les voir.', panel);
    }
  }
  root.addEventListener('click', function (e) {
    var g = e.target.closest && e.target.closest('.kd-daymap__node');
    if (!g) { if (selected) select(selected); return; }
    var n = nodes.find(function (x) { return x.g === g; });
    if (n && !dragMoved) select(n);
  });

  // ---------- drag ----------
  var drag = null, dragMoved = false;
  function startDrag(n, e) {
    if (n.kind === 'keynote') return;
    drag = n; dragMoved = false; n.fx = n.x; n.fy = n.y; alpha = Math.max(alpha, 0.3);
    e.preventDefault();
  }
  window.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var p = toSvgPoint(e); drag.fx = p.x; drag.fy = p.y; dragMoved = true; alpha = Math.max(alpha, 0.2);
  });
  function endDrag() { if (!drag) return; drag.fx = null; drag.fy = null; drag = null; setTimeout(function () { dragMoved = false; }, 0); }
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  // ---------- simulation (d3-force style: charge, links, collide, radial homes) ----------
  var alpha = 1, ALPHA_MIN = reduce ? 0 : 0.02, t0 = 0;
  function tick() {
    var vis = nodes.filter(nodeVisible);
    var i, j, a, b, dx, dy, d2, d, f;
    for (i = 0; i < vis.length; i++) {
      a = vis[i];
      for (j = i + 1; j < vis.length; j++) {
        b = vis[j]; dx = a.x - b.x; dy = a.y - b.y; d2 = dx * dx + dy * dy || 0.01;
        f = 420 * alpha / d2; // d3-style many-body repulsion (1/d range)
        a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
        // label-aware box collision
        var ox = (a.hw + b.hw + 12) - Math.abs(dx);
        var oy = dy > 0 ? (b.bot - a.top + 8) - dy : (a.bot - b.top + 8) + dy;
        if (ox > 0 && oy > 0) {
          if (ox < oy) { var px = ox * 0.5 * (dx >= 0 ? 1 : -1); a.vx += px * 0.5; b.vx -= px * 0.5; }
          else { var py = oy * 0.5 * (dy >= 0 ? 1 : -1); a.vy += py * 0.5; b.vy -= py * 0.5; }
        }
      }
    }
    links.forEach(function (l) {
      if (!linkVisible(l) || l.kind === 'keynote') return;
      dx = l.t.x - l.s.x; dy = l.t.y - l.s.y; d = Math.sqrt(dx * dx + dy * dy) || 0.01;
      var rest = l.kind === 'similar' ? 220 : 170;
      f = (d - rest) / d * alpha * (l.kind === 'similar' ? 0.02 : 0.05) * l.score;
      l.s.vx += dx * f; l.s.vy += dy * f; l.t.vx -= dx * f; l.t.vy -= dy * f;
    });
    vis.forEach(function (n) {
      if (n.kind === 'trend' || n.kind === 'talk') {
        var rr = n.kind === 'trend' ? 200 : n.ring, ry = 0.72;
        var hx = CX + Math.cos(n.home) * rr * 1.25, hy = CY + Math.sin(n.home) * rr * ry;
        n.vx += (hx - n.x) * 0.02; n.vy += (hy - n.y) * 0.02;
      }
      if (!reduce) { // gentle life: a slow drift so the map never freezes on stage
        n.vx += Math.sin(t0 * 0.6 + n.home * 3) * 0.05; n.vy += Math.cos(t0 * 0.5 + n.home * 5) * 0.05;
      }
      if (n.fx != null) { n.x = n.fx; n.y = n.fy; n.vx = n.vy = 0; return; }
      n.vx *= 0.55; n.vy *= 0.55; n.x += n.vx; n.y += n.vy;
      n.x = Math.max(n.hw + 8, Math.min(W - n.hw - 8, n.x)); n.y = Math.max(-n.top + 8, Math.min(H - n.bot - 8, n.y));
    });
    alpha = Math.max(ALPHA_MIN, alpha * 0.99);
  }
  function draw() {
    nodes.forEach(function (n) { n.g.setAttribute('transform', 'translate(' + n.x.toFixed(1) + ' ' + n.y.toFixed(1) + ')'); });
    links.forEach(function (l) {
      var x1 = l.s.x, y1 = l.s.y, x2 = l.t.x, y2 = l.t.y, mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      var dx = x2 - x1, dy = y2 - y1, d = Math.sqrt(dx * dx + dy * dy) || 1, off = d * 0.08;
      l.elem.setAttribute('d', 'M ' + x1.toFixed(1) + ' ' + y1.toFixed(1) + ' Q ' + (mx - dy / d * off).toFixed(1) + ' ' + (my + dx / d * off).toFixed(1) + ' ' + x2.toFixed(1) + ' ' + y2.toFixed(1));
    });
    clock.textContent = visibleSlot < SLOTS.length - 1 ? SLOTS[visibleSlot] : '';
  }
  for (var k = 0; k < 400; k++) tick();
  draw(); paint(); select(null);
  var running = true;
  function frame(ts) { t0 = ts / 1000; if (running) { tick(); draw(); } requestAnimationFrame(frame); }
  if (!reduce) requestAnimationFrame(frame);
  else setInterval(function () { if (drag) { tick(); draw(); } }, 50);

  // ---------- controls ----------
  var famBox = document.getElementById('daymap-families');
  function famButtons() {
    famBox.textContent = '';
    var all = el('button', 'st-button st-button--sm ' + (famFilter ? 'st-button--secondary' : 'st-button--primary'), lang === 'fr' ? 'Toute la journée' : 'Whole day', famBox);
    all.type = 'button'; all.setAttribute('aria-pressed', String(!famFilter));
    all.addEventListener('click', function () { famFilter = null; alpha = 0.5; famButtons(); paint(); });
    D.families.forEach(function (f) {
      var b = el('button', 'st-button st-button--sm ' + (famFilter === f.id ? 'st-button--primary' : 'st-button--ghost') + ' kd-daymap__fam kd-daymap__fam--' + f.tone, lang === 'fr' ? f.fr : f.en, famBox);
      b.type = 'button'; b.setAttribute('aria-pressed', String(famFilter === f.id));
      b.addEventListener('click', function () { famFilter = famFilter === f.id ? null : f.id; alpha = 0.5; famButtons(); paint(); });
    });
  }
  famButtons();
  function on(id, ev, fn) { var x = document.getElementById(id); if (x) x.addEventListener(ev, fn); return x; }
  on('daymap-similar', 'change', function (e) { showSimilar = e.target.checked; alpha = 0.4; paint(); });
  on('daymap-keynote', 'change', function (e) { showKeynote = e.target.checked; paint(); });
  on('daymap-lang', 'click', function (e) { lang = lang === 'fr' ? 'en' : 'fr'; e.target.textContent = lang === 'fr' ? 'Labels in English' : 'Libellés en français'; relabel(); famButtons(); });
  on('daymap-full', 'click', function () { if (wrap.requestFullscreen) wrap.requestFullscreen().catch(function () {}); });
  var replayTimer = null;
  on('daymap-replay', 'click', function (e) {
    if (replayTimer) { clearInterval(replayTimer); replayTimer = null; visibleSlot = SLOTS.length - 1; e.target.textContent = 'Rejouer la journée'; paint(); return; }
    visibleSlot = 0; alpha = 0.8; paint(); e.target.textContent = 'Arrêter';
    replayTimer = setInterval(function () {
      if (visibleSlot >= SLOTS.length - 1) { clearInterval(replayTimer); replayTimer = null; e.target.textContent = 'Rejouer la journée'; return; }
      visibleSlot++; alpha = Math.max(alpha, 0.6); paint();
    }, 2600);
  });
  document.addEventListener('visibilitychange', function () { running = !document.hidden; });
})();
