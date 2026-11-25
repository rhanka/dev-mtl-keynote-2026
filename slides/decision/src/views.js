// Per view: headline, status chip and the labels (term keys) with the point of the drawing they follow.
// Label fields: k (term), sub (term), cls, part + at (part-local point), d (offset in stage px),
// ax / ay (0 left/top, 0.5 centre, 1 right/bottom; default from d as in the factory slide),
// w (fixed width in px), kw (panel id), lead: false (no leader line), html (special content).
(function () {
  'use strict';
  var SC = window.DecisionScene.SC, K = SC.K, DG = SC.DG;
  var fx = function (px) { return (px - 960) / K + DG[0]; }, fy = function (py) { return DG[1] - (py - 540) / K; };
  var CARD_KEYS = ['c.step', 'c.shadow', 'c.graph', 'c.prompt', 'c.session'];
  function cards(big) {
    return SC.FRAME.cards.map(function (c, i) {
      return { k: CARD_KEYS[i], sub: big ? CARD_KEYS[i] + '.s' : null, cls: big ? 'card card-big fix' : 'card fix', part: 'barch', at: [fx(c[0]) + (big ? 0.03 : 0.05), fy(c[1]), 0.2], d: [0, 0], lead: false };
    });
  }
  var oy = SC.optY;
  var ox = SC.optX + 0.9, sx = SC.split + 0.5, QC = SC.Q.cards;
  // "My decisions in 2026": every label is placed from the same layout as the drawing (scene.js, countLayout)
  var DEC = (window.DECISION_DATA || {}).decisions || {}, CL = window.DecisionScene.countLayout(DEC), CNT = [];
  CNT.push({ html: 'big', cls: 'block big fix', part: 'cbar', at: [-23.3, 6.7, 0], d: [0, 0], ax: 0, ay: 0, w: 590, lead: false, kw: 'count' });
  CL.cols.forEach(function (c, i) {
    var narrow = c.x1 - c.x0 < 11;
    CNT.push({ html: 'split', k: 'n.' + c.kind, kind: c.kind, n: c.n, m: c.m, right: i > 0, cls: 'split fix' + (i ? ' split-r' : ''), part: 'cbar', at: [i ? c.x1 : c.x0, CL.top + 0.35, 0], d: [0, 0], ax: i ? 1 : 0, ay: 1, lead: false });
    c.segs.forEach(function (g) {
      var h = g.y1 - g.y0;
      // a cell too thin for its number: the label goes outside, under the column
      if (h < 0.75) { CNT.push({ html: 'seg', k: 'n.' + g.nat, n: g.n, m: g.m, pct: g.pct, cls: 'seg small out fix', part: 'cbar', at: [c.x1, CL.base - 0.62, 0.1], d: [0, 0], ax: 1, lead: false }); return; }
      CNT.push({ html: 'seg', k: 'n.' + g.nat, n: g.n, m: g.m, pct: g.pct, cls: 'seg fix' + (h < 1.25 ? ' tiny' : narrow ? (h < 3.2 ? ' compact' : ' narrow') : h < 2.3 ? ' small' : ''), part: 'cbar', at: [(c.x0 + c.x1) / 2, (g.y0 + g.y1) / 2, 0.2], d: [0, 0], lead: false });
    });
  });
  CNT.push({ html: 'ops', cls: 'ops fix', part: 'cbar', at: [-23.3, -10.15, 0], d: [0, 0], ax: 0, ay: 0.5, w: 1680, lead: false });
  if (!DEC.placeholder) CNT.push({ html: 'note', cls: 'note fix', part: 'cbar', at: [-23.3, -11.95, 0], d: [0, 0], ax: 0, lead: false, kw: 'count' });
  if (DEC.placeholder) CNT.push({ k: 'n.placeholder', cls: 'kw accent fix', part: 'cbar', at: [8.5, 7.1, 0], d: [0, 0], lead: false, kw: 'count' });
  var VIEWS = {
    blind: {
      title: 't.blind', sub: 's.blind', chip: 'view', chapter: 'blind', subs: 1,
      labels: [
        { k: 'gag.closed', cls: 'kw', part: 'ganchor', at: [0, 0, 0], d: [0, 40], kw: 'gag', lead: false },
        { html: 'bref', k: 'l.auto', sub: 'l.auto.cite', cls: 'bref fix', part: 'dstand', at: [0, 0, 0], d: [8, -530], ax: 0, ay: 0, w: 996, kw: 'blindRefs', lead: false, ref: 1 },
        { html: 'bref', k: 'l.lean', sub: 'l.lean.cite', cls: 'bref bref-2 fix', part: 'dstand', at: [0, 0, 0], d: [8, -468], ax: 0, ay: 0, w: 996, kw: 'blindRefs', lead: false, ref: 2 },
        { k: 'l.dev', sub: 'l.devsub', cls: 'zone accent', part: 'dstand', at: [5.1, 0, 0.35], d: [0, 34], ax: 0.5, ay: 0, kw: 'dev', lead: false },
        { k: 'l.options', sub: 'l.hidden', cls: 'plain two', part: 'dstand', at: [11.6, 8.05, 0], d: [0, -50] },
        { k: 'l.claude', cls: 'name', part: 'dstand', at: [17.2, 0, 0.15], d: [0, 38], lead: false },
        { k: 'l.thrown', cls: 'plain', part: 'dstand', at: [25.7, 0, 1.95], d: [24, 82], ax: 1, lead: false }
      ]
    },
    decide: {
      title: 't.decide', sub: 's.decide', chip: 'reading', chapter: 'decide', subs: 4,
      labels: [
        { html: 'jargon', cls: 'block jargon fix', part: 'board', at: [-18.3, 21.2, 0.2], d: [0, 0], ax: 0, ay: 0, w: 548, lead: false, kw: 'asked' },
        { html: 'ok', cls: 'block ok fix', part: 'board', at: [sx, 21.2, 0.2], d: [0, 0], ax: 0, ay: 0, w: 730, lead: false, kw: 'reading', minSub: 2 },
        { k: 'q.phone', cls: 'card fix', part: 'bq', at: [QC[0][0] + 0.05, QC[0][1], 0.2], d: [0, 0], lead: false, minSub: 2 },
        { k: 'q.remote', cls: 'card fix', part: 'bq', at: [QC[1][0] + 0.05, QC[1][1], 0.2], d: [0, 0], lead: false, minSub: 2 },
        { k: 'q.session', cls: 'card fix', part: 'bq', at: [QC[2][0] + 0.05, QC[2][1], 0.2], d: [0, 0], lead: false, minSub: 2 },
        { k: 'q.2fa', cls: 'pill fix', part: 'bq', at: [(QC[0][0] + QC[1][0]) / 2, QC[0][1] + 0.8, 0.2], d: [0, 0], lead: false, minSub: 2 },
        { k: 'q.8h', cls: 'pill accent fix', part: 'bq', at: [(QC[0][0] + QC[1][0]) / 2, SC.Q.loopY, 0.2], d: [0, 0], lead: false, minSub: 2 },
        { html: 'opt', o: 'a', cls: 'opt fix', part: 'board', at: [ox, oy[0], 0.2], d: [0, 0], ax: 0, lead: false, minSub: 2 },
        { html: 'opt', o: 'b', cls: 'opt fix', part: 'board', at: [ox, oy[1], 0.2], d: [0, 0], ax: 0, lead: false, minSub: 2 },
        { html: 'opt', o: 'c', cls: 'opt fix', part: 'board', at: [ox, oy[2], 0.2], d: [0, 0], ax: 0, lead: false, minSub: 2 },
        { html: 'opt', o: 'd', cls: 'opt fix', part: 'board', at: [ox, oy[3], 0.2], d: [0, 0], ax: 0, lead: false, minSub: 2 },
        { html: 'cell', c: 'time', cls: 'cell fix', part: 'board', at: [-17.9, 2.95, 0.2], d: [0, 0], ax: 0, lead: false, kw: 'posture', minSub: 2 },
        { html: 'cell', c: 'focus', cls: 'cell fix', part: 'board', at: [-6.8, 2.95, 0.2], d: [0, 0], ax: 0, lead: false, kw: 'posture', minSub: 2 },
        { html: 'cell', c: 'posture', cls: 'cell fix', part: 'board', at: [4.6, 2.95, 0.2], d: [0, 0], ax: 0, lead: false, kw: 'posture', minSub: 2 },
        { k: 'l.dev', sub: 'l.decides', cls: 'name accent fix', part: 'dev', at: [0, 7.6, 0], d: [0, -34], lead: false },
        { k: 'l.claude', cls: 'name fix', part: 'claude', at: [0, 7.9, 0], d: [0, -30], lead: false }
      ]
    },
    count: {
      title: 't.count', sub: 's.count', chip: DEC.placeholder ? 'placeholder' : 'counted', chapter: 'count',
      labels: CNT
    },
    arch: {
      title: 't.arch', sub: 's.arch', chip: 'redrawn', chapter: 'decide', compact: true,
      labels: cards(true)
    },
    spec: {
      title: 't.spec', sub: 's.spec', chip: 'view', chapter: 'spec',
      labels: [
        { k: 'z.decision', cls: 'zone', part: 'board', at: [0, 21.7, 0], d: [0, -40], lead: false },
        { k: 'z.spec', cls: 'zone', part: 'spec', at: [0, 13.6, 0], d: [0, -40], lead: false },
        { k: 'z.plan', cls: 'zone', part: 'plan', at: [0, 13.6, 0], d: [0, -40], lead: false },
        { k: 'l.validated', cls: 'plain accent', part: 'stamp0', at: [0.9, -0.9, 0], d: [130, 88] },
        { k: 'l.dev', cls: 'name accent fix', part: 'dev', at: [0, 0, 0], d: [-76, 20], lead: false },
        { k: 'l.claude', cls: 'name fix', part: 'claude', at: [0, 0, 0], d: [76, 18], lead: false },
        { k: 'l.conductor', cls: 'kw', part: 'cond', at: [0, 7.6, 0], d: [0, -64], kw: 'conductor' }
      ]
    },
    build: {
      title: 't.build', sub: 's.build', chip: 'illustration', chapter: 'build',
      labels: [
        { k: 'l.plan', cls: 'zone', part: 'plan', at: [0, 13.6, 0], d: [0, -34], lead: false },
        { k: 'l.conductor', sub: 'l.conductor.s', cls: 'kw', part: 'podium', at: [0, 0, 3.6], d: [0, 28], kw: 'conductor', lead: false },
        { k: 'l.stalled', cls: 'plain accent', part: 'flag', at: [0, 3.9, 0], d: [0, -38], live: 'stall' },
        { k: 'l.gate.irr', cls: 'plain accent', part: 'gate', at: [0, 13.0, 0], d: [-28, -32], live: 'gate-irr' },
        { k: 'l.gate.end', cls: 'plain accent', part: 'gate', at: [0, 13.0, 0], d: [-28, -32], live: 'gate-end' },
        { html: 'quote', k: 'l.nadella', sub: 'l.nadella.cite', cls: 'quote', part: 'gate', at: [0.7, 11.2, -3.9], d: [42, -22], ax: 0, ay: 1, w: 500, kw: 'gate' },
        { k: 'l.agents', cls: 'zone', part: 'belt0', at: [-4, 0, 7.4], d: [0, 40] },
        { k: 'l.gate', cls: 'kw gate', part: 'hg', at: [0, 0, 0], d: [-20, 26], ax: 0.5, ay: 0, kw: 'gate', lead: false },
        { k: 'l.software', cls: 'zone', part: 'ship', at: [1.5, 6.6, 0], d: [0, -64] }
      ]
    }
  };
  window.DECISION_VIEWS = VIEWS;
})();
