// The decision scene: every line drawing (part) and, for every view, where each part stands.
// One continuous world along x: the gag and the developer facing Claude (blind), the decision board,
// the spec and the plan, the production line with its conductor.
// Humans are not drawn here: they are flat drawn characters (people.js) that follow invisible anchor parts.
// Geometry of agents (arms), boxes and belts follows slides/usine/src/scene.js.
(function () {
  'use strict';
  var TAU = Math.PI * 2, PI = Math.PI;
  var NR = 12, NB = 6;
  var GX = -13;                       // the gag (anchor of its 2D drawing)
  var BD = [16, 0, -9];               // decision board
  var ST = [78, 85, 92, 99, 106, 117];   // stations along the belt (x); the gate stands at 111.5
  var BZ = -4, BX0 = 73, BX1 = 122, GATE = 111.5;
  var SC = { mode: 'blind', clip: false, sub: 0, beat: null, refs: 0, storyT0: 0,
    // the diagram of the board, defined in the stage px of the exit frame and mapped onto the board:
    // K px per world unit around DG (board-local)
    K: 92.9, DG: [8.95, 14.3], optY: [11.4, 9.5, 7.45, 5.7], optX: -1.5, split: -2.6, tick: 3, reduced: false,
    // the diagram of the question (Decide): three cards [cx, cy, w, h] in board-local units
    Q: { cards: [[0.9, 15.5, 5.6, 2.4], [8.15, 15.5, 5.6, 2.4], [15.4, 15.5, 5.6, 2.4]], loopY: 13.15 },
    // Exit frame towards slides/delegation, in stage px: cards [cx, cy, w, h], arrows as polylines.
    FRAME: {
      cards: [[330, 381, 440, 170], [330, 699, 440, 170], [960, 540, 591, 261], [1590, 381, 440, 170], [1590, 699, 440, 170]],
      arrows: [[[550, 381], [607, 381], [607, 483], [664, 483]], [[550, 699], [607, 699], [607, 597], [664, 597]], [[1256, 483], [1313, 483], [1313, 381], [1370, 381]], [[1256, 597], [1313, 597], [1313, 699], [1370, 699]]]
    } };
  // "My decisions in 2026" (view count): a mosaic (Marimekko) in its own place above the board. Local units around CT,
  // 36 stage px per unit (camera span 30). Two columns, their width = the share of each form (simple questions |
  // decision dossiers); inside a column, from the top: design, build, run, not classified, their height = their share
  // of the column. The shares are estimated TIME (minutes of reading and deciding, cols[].t) when the count gives it,
  // so that an area is time spent; otherwise the number of decisions. A cell keeps its number of decisions (n) and its
  // minutes (m). The cells come from the build (tools/build.mjs, decisions.mosaic), read from data/decisions-2026.json.
  var CT = [16, 46, -9], EMPH = { 'simple/build': 1, 'dossier/design': 1 };
  function countLayout(D) {
    var M = (D && D.mosaic) || { natures: [], cols: [] }, x0 = -6.4, x1 = 23.4, gap = 0.55, top = 5.3, base = -8.4, H = top - base, x = x0;
    var time = M.cols.length > 0 && M.cols.every(function (c) { return !!c.t; }), W = function (c) { return time ? c.t : c.v; };
    var sum = function (o) { return M.natures.reduce(function (a, n) { return a + (+o[n] || 0); }, 0); };
    var tot = M.cols.map(function (c) { return sum(W(c)); }), all = tot.reduce(function (a, b) { return a + b; }, 0) || 1;
    return { x0: x0, x1: x1, top: top, base: base, time: time, cols: M.cols.map(function (q, i) {
      var w = (x1 - x0 - gap * (M.cols.length - 1)) * tot[i] / all, c = { kind: q.kind, x0: x, x1: x + w, n: sum(q.v), m: time ? tot[i] : null, share: tot[i] / all, segs: [] }, y = top;
      M.natures.forEach(function (n) { var v = +W(q)[n] || 0; if (!v) return; var h = H * v / tot[i]; c.segs.push({ nat: n, n: +q.v[n] || 0, m: time ? v : null, pct: v / tot[i], y1: y, y0: y - h, emph: !!EMPH[q.kind + '/' + n] }); y -= h; });
      x += w + gap; return c;
    }) };
  }
  var clamp = function (x, a, b) { return Math.min(b, Math.max(a, x)); };
  var ez = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  var lerp = function (a, b, k) { return a + (b - a) * k; };

  // ---------- the gag: timing of one cycle (drawn in people.js) ----------
  var GP = 5.4;
  function gcyc(t) { var c = Math.floor(t / GP); return { c: c, u: t - c * GP, k: ((c * 7 + 3) % 5) < 3 ? 0 : 1 }; }
  // what the bubble says at clock t: 'think' | 'A' | 'B' | 'next'
  function gagPhase(t) { var g = gcyc(t); if (g.u < 1.7) return 'think'; if (g.u < 3.6) return g.k ? 'B' : 'A'; return 'next'; }

  // ---------- blind: one story in four moments ----------
  // 1) show: the agent presents A and B, with no stake shown on either card.
  // 2) pick: the developer picks A without reading (eyes shut).
  // 3) make (second half of pick): the AI turns and builds a stack of artefacts from that choice.
  // 4) toss: that produced result — and NOT the ticked choice — goes to the bin because the hidden decision did not suit us.
  // Loops by itself; when driven by narration cues (SC.beat = { k, t0 }), each beat plays once and holds its end state.
  var BEAT = { wait: [0, 0], show: [0, 2.1], pick: [2.1, 7.5], toss: [7.5, 11.1] }, TP = 12.4;
  var MADE = [3.3, 3.85, 4.4, 4.95, 5.5], GONE = [9.2, 8.9, 8.6, 8.3, 8.0], FLY = 1.0;
  var FROM = [18.1, 3.1, 2.1], STACK = [[20.15, 0.35, 2.15], [22.1, 0.35, 2.15], [20.25, 1.95, 2.15], [22.0, 1.95, 2.15], [21.12, 3.55, 2.15]], BIN = [25.7, 2.1, 2.0];
  function story(t) {   // seconds into the story
    var b = SC.beat, r = b && BEAT[b.k];
    if (SC.reduced) return 8.65;
    if (!r) return Math.max(0, t - (SC.storyT0 || 0)) % TP;
    return Math.min(r[1], r[0] + Math.max(0, t - b.t0));
  }
  function blindRefs(t) { // how many Anthropic reference lines (0, 1 or 2) are shown in Plan 2
    if (SC.clip && SC.sub <= 0) return 0;
    if (SC.beat) return SC.refs || 0;
    if (SC.reduced) return 2;
    var dt = Math.max(0, t - (SC.storyT0 || 0));
    return dt >= 4.0 ? 2 : dt >= 2.1 ? 1 : 0;
  }
  function blind(t) {   // what the drawing needs at clock t
    var u = story(t), pulse = function (a, d) { return Math.sin(clamp((u - a) / d, 0, 1) * PI); };
    var work = ez((u - 3.1) / 0.35) * (1 - ez((u - 6.3) / 0.4));
    var made = MADE.map(function (m) { return ez((u - m) / 0.48); });
    var gone = GONE.map(function (g) { return ez((u - g) / FLY); });
    var fade = 1 - ez((u - 11.55) / 0.55);
    return { u: u, show: [pulse(0.15, 0.95), pulse(1.0, 0.95)], point: pulse(2.15, 1.25), blindPick: u >= 2.1 && u < 3.45,
      sel: ez((u - 2.55) / 0.35) * fade, work: work, turn: ez((u - 3.05) / 0.45) * (1 - ez((u - 11.5) / 0.5)),
      made: made, gone: gone, binned: ez((u - 8.85) / 1.35) * fade,
      wave: pulse(7.75, 1.3), sad: ez((u - 7.65) / 0.5) * fade };
  }

  // ---------- build: one agent stalls and is relaunched; the human gate lights up only in two cases ----------
  // (a) a batch of irreversible decisions (`irr`); (b) at the end of the chain, grouped confirmation of logged
  // reversible decisions (`end`). The rest of the time, ordinary boxes pass through the unlit gate without stopping.
  var LP = 15, LRUN = 11.4, BLEN = BX1 - BX0 - 3, UG = (GATE - (BX0 + 1.5)) / BLEN;
  var BOFF = [0.824, 0.674, 0.384, 0.252], IOFF = UG - 3.2 / LRUN, ROFF = UG - 7.8 / LRUN;
  function gateAt(t) {
    var c = Math.floor(t / LP), w = t - c * LP, irr = 0, end = 0;
    if (w > 3.2 && w < 5.0) irr = Math.min(1, (w - 3.2) / 0.26, (5.0 - w) / 0.26);
    else if (w > 9.6 && w < 11.4) end = Math.min(1, (w - 9.6) / 0.26, (11.4 - w) / 0.26);
    var s = c + (w - clamp(w - 3.2, 0, 1.8) - clamp(w - 9.6, 0, 1.8)) / LRUN;
    return { s: s, lit: Math.max(irr, end), irr: irr, end: end, kind: irr > 0.22 ? 'irr' : end > 0.22 ? 'end' : null };
  }
  function beltX(s, off) { var u = (s + off) % 1; if (u < 0) u += 1; return BX0 + 1.5 + u * BLEN; }
  function stall(t) {
    var c = Math.floor(t / LP), w = t - c * LP;
    return { k: 2 + (c * 5) % 6, u: w, down: w > 5.5 && w < 8.6 ? Math.min(1, (w - 5.5) / 0.45, (8.6 - w) / 0.4) : 0 };
  }
  function slot(k) { var side = k % 2; return { x: ST[Math.floor(k / 2)], z: BZ + (side ? 5.4 : -5.4), r: side ? PI : 0 }; }

  function build(E) {
    var letter = function (p, ch, x, y, z, h) { // a capital drawn in the xy plane
      var w = h * 0.36;
      if (ch === 'A') { p.line([[x - w, y, z], [x, y + h, z], [x + w, y, z]]); p.seg([x - w * 0.55, y + h * 0.38, z], [x + w * 0.55, y + h * 0.38, z]); }
      else { p.line([[x - w * 0.8, y, z], [x - w * 0.8, y + h, z], [x + w * 0.35, y + h, z], [x + w * 0.8, y + h * 0.78, z], [x + w * 0.35, y + h * 0.54, z], [x - w * 0.8, y + h * 0.54, z]]); p.line([[x + w * 0.35, y + h * 0.54, z], [x + w, y + h * 0.28, z], [x + w * 0.4, y, z], [x - w * 0.8, y, z]]); }
    };
    var arrow = function (p, pts, hs) { // polyline with an arrow head at its end
      p.line(pts); var a = pts[pts.length - 2], b = pts[pts.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.sqrt(dx * dx + dy * dy) || 1; dx /= L; dy /= L; hs = hs || 0.55;
      p.line([[b[0] - dx * hs - dy * hs * 0.6, b[1] - dy * hs + dx * hs * 0.6, b[2]], b, [b[0] - dx * hs + dy * hs * 0.6, b[1] - dy * hs - dx * hs * 0.6, b[2]]]);
    };
    var rect = function (p, cx, cy, w, h, z, fill) { var q = [[cx - w / 2, cy - h / 2, z], [cx + w / 2, cy - h / 2, z], [cx + w / 2, cy + h / 2, z], [cx - w / 2, cy + h / 2, z]]; if (fill) p.fill(q); p.line(q, true); };
    var anchor = function (id) { E.part(id, function (p) { p.wob = 0; p.width(0.001); p.seg([0, 0, 0], [0, 0.01, 0]); }); };

    // ---------- grounds ----------
    E.part('pad', function (p) { p.fc = [0.955, 0.958, 0.972]; p.box(0, -0.8, 0, 58, 0.8, 13); }, { w: 1.2 });
    E.part('floor', function (p) { p.fc = [0.955, 0.958, 0.972]; p.box(0, -0.8, 0, 80, 0.8, 21); }, { w: 1.2 });

    // ---------- anchors of the drawn characters (people.js) ----------
    ['ganchor', 'dev', 'hg'].forEach(anchor);

    // ---------- the neutral agent figure (used for "Claude" and for the conductor): no logo ----------
    function agent(p) {
      p.cyl(0, 0, 0, 1.45, 0.5, 10, { bottom: true }); p.cyl(0, 0.5, 0, 0.5, 0.9, 6);
      p.prism(p.ring(0, 0, 1.25, 1.0, 8), 1.4, 3.0, { every: 4, bottom: true });
      p.cyl(0, 4.4, 0, 0.35, 0.5, 6);
      p.box(0, 4.9, 0, 2.5, 1.75, 1.5, { bottom: true });
      p.width(0.55); p.line([[-0.95, 5.3, 0.77], [0.95, 5.3, 0.77], [0.95, 6.25, 0.77], [-0.95, 6.25, 0.77]], true); // visor
      p.width(1.2); p.seg([-0.55, 5.62, 0.79], [0.15, 5.62, 0.79]);                                                    // a cursor
      p.width(0.7); p.seg([0, 6.65, 0], [0, 7.3, 0]); p.circle([0, 7.55, 0], 0.26, 'xy', 8, true);
      p.width(1); p.strut([-1.3, 3.9, 0.1], [-1.2, 3.0, 1.7], 0.42); p.strut([1.3, 3.9, 0.1], [1.2, 3.0, 1.7], 0.42);
    }
    E.part('claude', agent, { w: 0.9, anim: function (o, t, p) {
      if (SC.mode === 'blind') {
        var q = blind(t);
        o.rotation.y = lerp(-0.65, 0.58, q.turn) + (q.show[0] - q.show[1]) * 0.14 + Math.sin(t * 11) * 0.12 * q.work;
        o.position.y += Math.sin(t * 1.6 + p.i) * 0.08 + Math.abs(Math.sin(t * 11)) * 0.22 * q.work;
      } else o.position.y += Math.sin(t * 1.6 + p.i) * 0.1;
    } });
    E.part('cond', agent, { w: 0.95, anim: function (o, t) { o.rotation.y += Math.sin(t * 0.8) * 0.3; } });
    E.part('podium', function (p) { // the conductor's desk: a round base and a slanted console
      p.cyl(0, 0, 0, 3.2, 1.0, 12, { bottom: true });
      p.box(0, 1.0, 3.1, 4.6, 2.6, 0.8); p.poly([[-2.3, 3.6, 3.5], [2.3, 3.6, 3.5], [2.3, 4.5, 2.7], [-2.3, 4.5, 2.7]]);
      p.width(0.5); [-1.4, -0.5, 0.4, 1.3].forEach(function (x) { p.seg([x, 3.82, 3.32], [x + 0.5, 3.82, 3.32]); });
    }, { w: 0.9 });

    // ---------- blind: the two unread options on fixed stands, the produced stack of artefacts, the bin ----------
    E.part('dstand', function (p) {
      p.width(0.68);
      [9.75, 13.45].forEach(function (x) {
        p.seg([x - 1.5, 4.35, 0.05], [x + 1.5, 4.35, 0.05]);
        p.seg([x - 0.85, 4.35, -0.05], [x - 1.35, 0, 0.35]);
        p.seg([x + 0.85, 4.35, -0.05], [x + 1.35, 0, 0.35]);
        p.seg([x, 4.35, -0.15], [x, 0, -0.95]);
      });
    }, { w: 0.85 });
    function sheet(ch) { return function (p) {
      p.width(1); rect(p, 0, 0, 2.85, 3.55, 0, true);
      p.width(1.7); letter(p, ch, 0, -0.5, 0.1, 2.0);
      // muted dashes where the stake should be: nothing readable is shown
      p.width(0.45); p.seg([-0.92, -1.02, 0.1], [-0.22, -1.02, 0.1]); p.seg([0.1, -1.02, 0.1], [0.92, -1.02, 0.1]);
      p.seg([-0.92, -1.38, 0.1], [0.52, -1.38, 0.1]);
    }; }
    var pick = function (i) { return function (o, t) { var q = blind(t), on = Math.max(q.show[i] * 0.78, i ? 0 : q.sel * 0.42); o.position.y += q.show[i] * 0.4; o.scale.multiplyScalar(1 + on * 0.1); o.rotation.z = q.show[i] * (i ? -0.07 : 0.07); }; };
    E.part('sha', sheet('A'), { w: 0.9, anim: pick(0) });
    E.part('shb', sheet('B'), { w: 0.9, anim: pick(1) });
    E.part('dpad', function (p) { p.fc = [0.93, 0.94, 0.97]; p.box(0, 0, 0, 4.35, 0.35, 2.6, { bottom: true }); }, { w: 0.8 });
    // what the agent produces from the choice: five artefact boxes stacked on the pallet, then tossed to the bin (top first)
    [0, 1, 2, 3, 4].forEach(function (i) {
      E.part('dres' + i, function (p) {
        p.fc = (i === 1 || i === 4) ? [1, 0.92, 0.85] : [0.94, 0.96, 1];
        p.box(0, 0, 0, 1.75, 1.55, 1.65, { bottom: true });
        p.width(0.55); p.seg([-0.6, 1.1, 0.85], [0.55, 1.1, 0.85]); p.seg([-0.6, 0.72, 0.85], [0.25, 0.72, 0.85]);
        if (i % 2 === 0) p.seg([-0.6, 0.38, 0.85], [0.42, 0.38, 0.85]);
      }, { w: 0.82, anim: function (o, t) {
        var q = blind(t), m = q.made[i], e = q.gone[i], s = Math.min(1, m * 2.5) * Math.min(1, (1 - e) * 6);
        if (s < 0.02) { o.visible = false; return; }
        o.rotation.z = (1 - m) * 0.35 - e * 4.6;
        o.scale.multiplyScalar(s);
      } });
    });
    E.part('dsel', function (p) { p.width(1.7); p.circle([0, 0.04, 0.15], 0.78, 'xy', 14, true); p.line([[-0.4, 0.02, 0.22], [-0.09, -0.3, 0.22], [0.44, 0.38, 0.22]]); }, { w: 1, anim: function (o, t) { var s = blind(t).sel; if (s < 0.02) { o.visible = false; return; } o.scale.multiplyScalar(s); } });   // the developer's tick on A (stays while the result is thrown away)
    E.part('dbin', function (p) {
      p.prism(p.ring(0, 0, 1.75, 1.75, 10), 0, 3.1, { every: 2 });
      p.width(0.6); p.circle([0, 3.1, 0], 1.85, 'xz', 12, false);
    }, { w: 0.88, anim: function (o, t) {
      var q = blind(t), hit = 0;
      q.gone.forEach(function (e) { if (e > 0.82 && e < 0.99) hit = Math.max(hit, Math.sin((e - 0.82) / 0.17 * PI)); });
      o.scale.y *= 1 - hit * 0.07; o.scale.x *= 1 + hit * 0.05;
    } });
    E.part('dtrash', function (p) {
      p.fc = [0.95, 0.96, 1];
      p.at(-0.55, 0, 0.1, 0.3, 1, function () { p.box(0, 0, 0, 1.35, 1.1, 1.2); });
      p.at(0.55, 0.15, -0.1, -0.35, 1, function () { p.fc = [1, 0.93, 0.86]; p.box(0, 0, 0, 1.3, 1.1, 1.2); });
    }, { w: 0.78, anim: function (o, t) { var s = blind(t).binned; if (s < 0.02) { o.visible = false; return; } o.scale.multiplyScalar(s); } });

    // ---------- the decision board ----------
    // Local frame: x -19..19, y 1.2..21.7. Left third: the question as the AI asks it (dense text).
    // Right: the same question presented: plain words, one diagram, three options. Bottom band:
    // what the human brings (time, focus, posture).
    var K = SC.K, DG = SC.DG, fx = function (px) { return (px - 960) / K + DG[0]; }, fy = function (py) { return DG[1] - (py - 540) / K; };
    E.part('board', function (p) {
      p.poly([[-19, 1.2, 0], [19, 1.2, 0], [19, 21.7, 0], [-19, 21.7, 0]]);
      p.seg([-15, 0, 0], [-15, 1.2, 0]); p.seg([15, 0, 0], [15, 1.2, 0]); p.seg([-16.5, 0, 0], [-13.5, 0, 0]); p.seg([13.5, 0, 0], [16.5, 0, 0]);
    }, { w: 1.25 });
    E.part('bba', function (p) { // layout strokes: divider, bottom band with three cells, option squares
      var z = 0.15; p.width(0.6); p.seg([SC.split, 5.2, z], [SC.split, 21, z]); p.seg([-18.2, 4.6, z], [18.2, 4.6, z]);
      p.seg([-7.2, 1.8, z], [-7.2, 4, z]); p.seg([4.2, 1.8, z], [4.2, 4, z]);
      p.width(0.7); SC.optY.forEach(function (y) { rect(p, SC.optX, y, 0.92, 0.92, z); });
    }, { w: 1 });
    E.part('barch', function (p) { // the diagram (r7 style: cards with a thick left edge, elbow arrows)
      var z = 0.15;
      SC.FRAME.cards.forEach(function (c, i) { var x = fx(c[0]), y = fy(c[1]), w = c[2] / K, h = c[3] / K; p.width(i === 2 ? 0.95 : 0.8); rect(p, x, y, w, h, z); p.width(1.5); p.seg([x - w / 2 + 0.06, y - h / 2, z], [x - w / 2 + 0.06, y + h / 2, z]); });
      p.width(0.75); SC.FRAME.arrows.forEach(function (a) { arrow(p, a.map(function (q) { return [fx(q[0]), fy(q[1]), z]; }), 0.3); });
    }, { w: 1 });
    E.part('bq', function (p) { // the diagram of the question, same conventions: cards with a thick left edge, straight and elbow arrows
      var z = 0.15, c = SC.Q.cards, ly = SC.Q.loopY;
      c.forEach(function (q) { p.width(0.85); rect(p, q[0], q[1], q[2], q[3], z); p.width(1.5); p.seg([q[0] - q[2] / 2 + 0.06, q[1] - q[3] / 2, z], [q[0] - q[2] / 2 + 0.06, q[1] + q[3] / 2, z]); });
      p.width(0.8);
      arrow(p, [[c[0][0] + c[0][2] / 2, c[0][1], z], [c[1][0] - c[1][2] / 2, c[1][1], z]], 0.36);
      arrow(p, [[c[1][0] + c[1][2] / 2, c[1][1], z], [c[2][0] - c[2][2] / 2, c[2][1], z]], 0.36);
      arrow(p, [[c[1][0], c[1][1] - c[1][3] / 2, z], [c[1][0], ly, z], [c[0][0], ly, z], [c[0][0], c[0][1] - c[0][3] / 2, z]], 0.36);   // back to the phone: enrol again
    }, { w: 1 });
    E.part('btick', function (p) { var y = SC.optY[SC.tick], x = SC.optX; p.width(1.6); p.line([[x - 0.42, y, 0.2], [x - 0.04, y - 0.42, 0.2], [x + 0.78, y + 0.72, 0.2]]); }, { w: 1 }); // the human's tick (accent)
    E.part('blines', function (p) { // stand-in strokes for the texts, when the board is seen from far
      var z = 0.15, i; p.width(0.4);
      for (i = 0; i < 18; i++) p.seg([-17.8, 19.9 - i * 0.8, z], [SC.split - 1 - ((i * 7) % 5) * 0.6, 19.9 - i * 0.8, z]);   // the dense question
      p.width(0.9); p.seg([SC.split + 1, 20.2, z], [14, 20.2, z]); p.seg([SC.split + 1, 18.9, z], [10, 18.9, z]);                                                              // the plain question
      p.width(0.5); SC.optY.forEach(function (y, i) { p.seg([SC.optX + 1.3, y, z], [12 - i * 1.4, y, z]); });
      [-14.5, -3.4, 8.2].forEach(function (x, i) { p.seg([x, 2.9, z], [x + 5 + i, 2.9, z]); });
      SC.FRAME.cards.forEach(function (c) { p.seg([fx(c[0]) - 1.6, fy(c[1]), z], [fx(c[0]) + 1.4, fy(c[1]), z]); });
    }, { w: 1 });

    // ---------- spec and plan ----------
    E.part('spec', function (p) {
      p.poly([[-4.6, 1.2, 0], [4.6, 1.2, 0], [4.6, 13.6, 0], [-4.6, 13.6, 0]]);
      p.seg([-3, 0, 0], [-3, 1.2, 0]); p.seg([3, 0, 0], [3, 1.2, 0]);
      p.width(1.2); p.seg([-3.4, 12, 0.15], [1.4, 12, 0.15]);
      p.width(0.5); for (var i = 0; i < 6; i++) { var y = 10.3 - i * 1.25; p.seg([-3.4, y, 0.15], [3.4 - (i % 3) * 1.1, y, 0.15]); }
    });
    E.part('plan', function (p) { // the plan: numbered lots with check boxes
      p.poly([[-4.6, 1.2, 0], [4.6, 1.2, 0], [4.6, 13.6, 0], [-4.6, 13.6, 0]]);
      p.seg([-3, 0, 0], [-3, 1.2, 0]); p.seg([3, 0, 0], [3, 1.2, 0]);
      p.width(1.2); p.seg([-3.4, 12, 0.15], [0.4, 12, 0.15]);
      p.width(0.5);
      for (var i = 0; i < 5; i++) { var y = 10 - i * 1.7; p.line([[-3.4, y - 0.45, 0.15], [-2.5, y - 0.45, 0.15], [-2.5, y + 0.45, 0.15], [-3.4, y + 0.45, 0.15]], true); p.seg([-1.8, y, 0.15], [3.4 - (i % 2) * 1.3, y, 0.15]); if (i < 2) { p.width(1); p.line([[-3.25, y, 0.2], [-3, y - 0.3, 0.2], [-2.6, y + 0.35, 0.2]]); p.width(0.5); } }
    });
    // ---------- count: my decisions in 2026 (data/decisions-2026.json, inlined at build time) ----------
    // one fill per nature, the same in both columns; "not classified" is a light grey
    var CL = countLayout((window.DECISION_DATA || {}).decisions), FILL = { design: [1, 0.9, 0.8], build: [0.89, 0.91, 0.98], run: [0.76, 0.8, 0.94], operational: [0.84, 0.86, 0.96], unclassified: [0.93, 0.93, 0.935] };
    var seg = function (p, c, g, z) { p.fc = FILL[g.nat] || [1, 1, 1]; rect(p, (c.x0 + c.x1) / 2, (g.y0 + g.y1) / 2, c.x1 - c.x0, g.y1 - g.y0, z, true); };
    E.part('cbar', function (p) { // ink: every cell of the mosaic but the two emphasized ones
      p.wob = 0.05; p.width(0.9); CL.cols.forEach(function (c) { c.segs.forEach(function (g) { if (!g.emph) seg(p, c, g, 0); }); });
    }, { w: 1 });
    E.part('cacc', function (p) { // accent outline: the largest cell of each column (simple questions: build; dossiers: design)
      p.wob = 0.05; p.width(1.7); CL.cols.forEach(function (c) { c.segs.forEach(function (g) { if (g.emph) seg(p, c, g, 0.16); }); });
    }, { w: 1 });
    E.pool('arr', 2, function (p) { p.width(1.3); arrow(p, [[-2.4, 0, 0], [2.4, 0, 0]], 1); }, { w: 1 });
    E.pool('stamp', 2, function (p) { var pts = []; for (var i = 0; i < 12; i++) { var a = i / 12 * TAU; pts.push([Math.cos(a) * 1.25, Math.sin(a) * 1.25, 0.2]); } p.width(1.2); p.line(pts, true); p.line([[-0.6, 0, 0.2], [-0.15, -0.5, 0.2], [0.65, 0.6, 0.2]]); }, { w: 1 });

    // ---------- the production line ----------
    E.part('belt0', function (p) {
      var L = BX1 - BX0, n = 16, i; p.box(0, 2.9, 0, L, 1.1, 5);
      p.width(0.8); for (i = 0; i <= 5; i++) { var x = -L / 2 + 1 + i * (L - 2) / 5; p.seg([x, 0, 2.4], [x, 2.9, 2.4]); p.seg([x, 0, -2.4], [x, 2.9, -2.4]); }
      p.width(0.35); for (i = 1; i < n; i++) p.seg([-L / 2 + i * L / n, 4.02, -2.5], [-L / 2 + i * L / n, 4.02, 2.5]);
    }, { w: 1 });
    E.pool('r', NR, function (p) { // an agent of the line: a small articulated arm, facing +z (as in the factory slide)
      p.cyl(0, 0, 0, 1.6, 0.8, 10, { every: 5 }); p.cyl(0, 0.8, 0, 1, 1.3, 8, { every: 4 });
      p.strut([0, 2.1, 0], [0, 6.2, -1.3], 0.85); p.strut([0, 6.2, -1.3], [0, 5.1, 3.1], 0.65);
      p.width(0.6); p.circle([0.46, 2.3, 0], 0.7, 'yz', 8, true); p.circle([0.36, 6.2, -1.3], 0.6, 'yz', 8, true);
      p.strut([-0.45, 5.1, 3.1], [-0.6, 4.2, 3.9], 0.28); p.strut([0.45, 5.1, 3.1], [0.6, 4.2, 3.9], 0.28);
    }, { w: 0.78, anim: function (o, t, p) {
      var k = p.k, d = 0, s = stall(t); if (SC.mode === 'build' && s.k === k) d = s.down;
      if (d > 0) { o.scale.y *= 1 - 0.42 * d; o.rotation.x = 0.5 * d * (o.rotation.y ? -1 : 1); }
      o.rotation.y += Math.sin(t * (0.9 + (k % 5) * 0.13) + k * 1.7) * 0.3 * (1 - d);
    } });
    E.parts.forEach(function (q) { var m = /^r(\d+)$/.exec(q.id); if (m) q.k = +m[1]; });
    E.pool('b', NB, function (p) { p.box(0, 0, 0, 2.5, 2.5, 2.5, { bottom: true }); p.width(0.5); p.seg([0, 2.52, -1.25], [0, 2.52, 1.25]); }, { w: 0.8 });
    E.part('birr', function (p) { // (a) batch of irreversible decisions: two stacked dossiers with an attention mark
      p.fc = [1, 0.94, 0.88]; p.box(0, 0, 0, 2.9, 1.35, 2.6, { bottom: true }); p.box(-0.1, 1.35, 0, 2.5, 1.25, 2.3);
      p.width(1.35); p.seg([0, 3.5, 0], [0, 4.55, 0]); p.circle([0, 3.05, 0], 0.16, 'xy', 6);
    }, { w: 0.9, anim: function (o, t, p) { p.cur.a = SC.mode === 'build' ? 0.35 + 0.65 * gateAt(t).irr : 0; } });
    E.part('brev', function (p) { // (b) end of the chain: box carrying the log sheet of traced reversible decisions
      p.fc = [0.95, 0.96, 1]; p.box(0, 0, 0, 2.6, 2.1, 2.5, { bottom: true });
      p.fc = [1, 0.95, 0.9]; rect(p, 0, 3.45, 2.3, 2.5, 0, true);
      p.width(0.65); [4.15, 3.45, 2.75].forEach(function (y) { p.line([[-0.85, y, 0.08], [-0.62, y - 0.22, 0.08], [-0.32, y + 0.22, 0.08]]); p.seg([-0.1, y, 0.08], [0.82, y, 0.08]); });
    }, { w: 0.88, anim: function (o, t, p) { p.cur.a = SC.mode === 'build' ? gateAt(t).end : 0; } });
    E.part('flag', function (p) { // "stalled": an exclamation mark above the agent (accent)
      p.width(1.6); p.seg([0, 1.3, 0], [0, 3.1, 0]); p.circle([0, 0.5, 0], 0.22, 'xy', 6); p.width(0.9); p.circle([0, 1.75, 0], 2.1, 'xy', 14);
    }, { w: 1, anim: function (o, t) { if (stall(t).down <= 0.2) o.visible = false; } });
    E.part('gate', function (p) { // the human decision gate across the belt: unlit by default, orange only on `irr` or `end`
      p.box(0, 0, -3.6, 0.9, 10.2, 0.9); p.box(0, 0, 3.6, 0.9, 10.2, 0.9); p.box(0, 10.2, 0, 1.4, 1.4, 8.6);
      p.width(0.9); p.seg([0.5, 9.0, -3.1], [0.5, 9.0, 3.1]);
      p.cyl(0, 11.6, 0, 0.55, 0.35, 8); p.circle([0, 12.45, 0], 0.52, 'xy', 10, true);
    }, { w: 0.95, anim: function (o, t, p) { p.cur.a = SC.mode === 'build' ? gateAt(t).lit : 0; } });
    E.part('ship', function (p) { p.box(0, 0, 0, 5, 4, 5, { bottom: true }); p.box(4.6, 0, 1.5, 3.4, 3, 3.4, { bottom: true }); p.box(0.8, 4, 0, 3, 2.6, 3, { bottom: true }); p.width(0.5); p.seg([-2.5, 2, 2.52], [2.5, 2, 2.52]); }, { w: 0.9 });
  }

  // ---------- views ----------
  var CAMS = {
    blind: { t: [2.2, 6.6, 0], az: 3, el: 7, span: 31.5, fov: 14 },
    decide: { t: [16, 13.6, -9], az: 0, el: 4, span: 30, fov: 12 },
    arch: { t: [BD[0] + SC.DG[0], SC.DG[1], BD[2]], az: 0, el: 0, span: 1080 / SC.K, fov: 8 },
    count: { t: CT, az: 0, el: 0, span: 30, fov: 12 },
    spec: { t: [34.6, 8.6, -8], az: 4, el: 7, span: 49, fov: 13 },
    build: { t: [95.2, 2.9, -2], az: 11, el: 17, span: 52.5, fov: 14 }
  };
  // phases: how many agents are on the floor at each tick of the view's own timeline
  var PHASES = { build: [2, 4, 6, 8, 10, 12] };

  function states(id, phase) {
    var st = {}, k;
    function put(key, x, y, z, e) { var s = { p: [x, y, z] }; if (e) for (var q in e) s[q] = e[q]; st[key] = s; return s; }
    var ph = PHASES[id], n = ph ? ph[Math.min(ph.length - 1, phase == null ? ph.length - 1 : phase)] : 0;

    if (id === 'blind') {
      if (!SC.clip || SC.sub > 0) {
        if (SC.clip) put('pad', 15.4, 0, 1.9, { s: [0.52, 1, 1] });
        else { put('pad', 1.5, 0, 1.5); put('ganchor', GX, 0, 2); }
        put('dev', 5.1, 0, 2.2, { s: 1.15 });
        put('dstand', 0, 0, 1.85);
        put('sha', 9.75, 6.22, 1.85, { s: 1.04 }); put('shb', 13.45, 6.22, 1.85, { s: 1.04 });
        put('dsel', 10.78, 7.6, 2.05, { a: 1 });
        put('claude', 17.2, 0, 2.0, { r: -0.65, s: 1.18 });
        put('dpad', 21.12, 0, 2.15);
        STACK.forEach(function (S, i) {
          st['dres' + i] = { pf: function (t) {
            var q = blind(t), m = q.made[i], e = q.gone[i];
            var sx = lerp(FROM[0], S[0], m), sy = lerp(FROM[1], S[1], m) + Math.sin(m * PI) * 1.4, sz = lerp(FROM[2], S[2], m);
            return [lerp(sx, BIN[0], e), lerp(sy, BIN[1], e) + Math.sin(e * PI) * 3.9, lerp(sz, BIN[2], e)];
          } };
        });
        put('dbin', 25.7, 0, 2.0);
        put('dtrash', 25.7, 2.55, 2.0);
      }
    } else if (id === 'count') {
      put('cbar', CT[0], CT[1], CT[2]); put('cacc', CT[0], CT[1], CT[2], { a: 1 });
    } else if (id === 'arch') {
      put('barch', BD[0], BD[1], BD[2]);
    } else {
      put('board', BD[0], BD[1], BD[2]);
      if (id !== 'decide' || SC.sub >= 2) { put('bba', BD[0], BD[1], BD[2]); put(id === 'decide' ? 'bq' : 'barch', BD[0], BD[1], BD[2]); }
      if (id !== 'decide' || SC.sub >= 3) put('btick', BD[0], BD[1], BD[2], { a: 1 });
      if (id === 'spec' || id === 'build') put('blines', BD[0], BD[1], BD[2]);
    }
    if (id === 'decide') {
      put('dev', -6.4, 0, -8.6, { s: 1.12 });
      put('claude', 38.4, 0, -8.6, { r: -0.5, s: 1.1 });
    }
    if (id === 'spec' || id === 'build') { put('plan', 60, 0, -9, { s: 1.12 }); put('stamp1', 63.1, 4.6, -8.8, { a: 1 }); }
    if (id === 'spec') {
      put('spec', 46.5, 0, -9, { s: 1.12 });
      put('arr0', 38.4, 14.4, -9, { s: 1.1 }); put('arr1', 53.2, 9, -9, { s: 0.72 });
      put('stamp0', 49.6, 4.6, -8.8, { a: 1 });
    }
    if (id === 'spec') {
      put('dev', 36.6, 0, -3.4, { s: 1.2 });
      put('claude', 42.1, 0, -2.6, { r: -0.2, s: 1.08 });
      put('cond', 70.5, 1.0, 0, { r: -0.5, s: 1.3 }); put('podium', 70.5, 0, 0, { r: -0.5, s: 1.1 });
    }
    if (id === 'build') {
      put('floor', 102, 0, -1.5);
      put('cond', 69.8, 1.25, 8, { r: 0.45, s: 1.6 }); put('podium', 69.8, 0, 8, { r: 0.45, s: 1.25 });
      put('ship', 128.5, 0, -3);
      put('belt0', (BX0 + BX1) / 2, 0, BZ);
      put('gate', GATE, 0, BZ);
      for (k = 0; k < n; k++) { var s = slot(k); put('r' + k, s.x, 0, s.z, { r: s.r }); }
      for (k = 0; k < BOFF.length; k++) (function (k) { st['b' + k] = { pf: function (t) { return [beltX(gateAt(t).s, BOFF[k]), 4.05, BZ]; } }; })(k);
      st.birr = { pf: function (t) { return [beltX(gateAt(t).s, IOFF), 4.05, BZ]; } };
      st.brev = { pf: function (t) { return [beltX(gateAt(t).s, ROFF), 4.05, BZ]; } };
      st.flag = { pf: function (t) { var q = slot(stall(t).k); return [q.x, 8.4, q.z]; }, a: 1, s: 1.05 };
      put('hg', GATE + 2.3, 0, BZ + 6.6, { s: 1.4 });
    }
    return { parts: st, cam: CAMS[id] };
  }

  window.DecisionScene = { build: build, states: states, PHASES: PHASES, SC: SC, gcyc: gcyc, gagPhase: gagPhase, blind: blind, blindRefs: blindRefs, BEAT: BEAT, countLayout: countLayout, CT: CT, stall: stall, gateAt: gateAt, GX: GX, BD: BD, CAMS: CAMS };
})();
