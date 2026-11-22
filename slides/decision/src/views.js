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
  var VIEWS = {
    blind: {
      title: 't.blind', sub: 's.blind', chip: 'view', chapter: 'blind',
      labels: [
        { k: 'gag.closed', cls: 'kw', part: 'gdesk', at: [0, 0, 3.8], d: [0, 62], kw: 'gag', gag: true },
        { k: 'l.dev', sub: 'l.devsub', cls: 'zone accent', part: 'devs', at: [0, 6.9, 0], d: [70, -120], kw: 'dev' },
        { k: 'l.claude', cls: 'name', part: 'claude', at: [0, 0, 0], d: [0, 44], lead: false },
        { k: 'l.options', cls: 'plain', part: 'shb', at: [-1.8, 2.2, 0], d: [0, -52] },
        { k: 'l.thrown', cls: 'plain', part: 'dbin', at: [0, 0, 1.9], d: [-40, 92] }
      ]
    },
    decide: {
      title: 't.decide', sub: 's.decide', chip: 'placeholder', chapter: 'decide',
      labels: [
        { html: 'jargon', cls: 'block jargon fix', part: 'board', at: [-18.1, 21.1, 0.2], d: [0, 0], ax: 0, ay: 0, w: 618, lead: false },
        { html: 'ok', cls: 'block ok fix', part: 'board', at: [0.3, 21.1, 0.2], d: [0, 0], ax: 0, ay: 0, w: 640, lead: false },
        { html: 'opt', o: 'a', cls: 'opt fix', part: 'board', at: [1.9, oy[0], 0.2], d: [0, 0], ax: 0, lead: false },
        { html: 'opt', o: 'b', cls: 'opt fix', part: 'board', at: [1.9, oy[1], 0.2], d: [0, 0], ax: 0, lead: false },
        { html: 'opt', o: 'c', cls: 'opt opt-on fix', part: 'board', at: [1.9, oy[2], 0.2], d: [0, 0], ax: 0, lead: false },
        { html: 'cell', c: 'time', cls: 'cell fix', part: 'board', at: [-17.9, 2.95, 0.2], d: [0, 0], ax: 0, lead: false, kw: 'posture' },
        { html: 'cell', c: 'focus', cls: 'cell fix', part: 'board', at: [-6.8, 2.95, 0.2], d: [0, 0], ax: 0, lead: false, kw: 'posture' },
        { html: 'cell', c: 'posture', cls: 'cell fix', part: 'board', at: [4.6, 2.95, 0.2], d: [0, 0], ax: 0, lead: false, kw: 'posture' },
        { k: 'l.dev', sub: 'l.decides', cls: 'name accent fix', part: 'dev', at: [0, 7.6, 0], d: [0, -40], lead: false },
        { k: 'l.claude', cls: 'name fix', part: 'claude', at: [0, 7.9, 0], d: [0, -30], lead: false }
      ].concat(cards(false))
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
        { k: 'l.validated', cls: 'plain accent', part: 'stamp0', at: [0.9, -0.9, 0], d: [150, 150] },
        { k: 'l.dev', cls: 'name accent fix', part: 'dev', at: [0, 0, 0], d: [-70, 42], lead: false },
        { k: 'l.claude', cls: 'name fix', part: 'claude', at: [0, 0, 0], d: [60, 40], lead: false },
        { k: 'l.conductor', cls: 'kw', part: 'cond', at: [0, 7.6, 0], d: [0, -64], kw: 'conductor' }
      ]
    },
    build: {
      title: 't.build', sub: 's.build', chip: 'illustration', chapter: 'build',
      labels: [
        { k: 'l.plan', cls: 'zone', part: 'plan', at: [0, 13.6, 0], d: [0, -40], lead: false },
        { k: 'l.conductor', sub: 'l.conductor.s', cls: 'kw', part: 'podium', at: [0, 0, 3.4], d: [-30, 120], kw: 'conductor' },
        { k: 'l.stalled', cls: 'plain accent', part: 'flag', at: [0, 3.9, 0], d: [0, -46], live: 'stall' },
        { k: 'l.agents', cls: 'zone', part: 'belt0', at: [-6, 0, 7.5], d: [0, 74] },
        { k: 'l.gate', cls: 'kw accent', part: 'hg', at: [0, 0, 1], d: [40, 110], kw: 'gate' },
        { k: 'l.software', cls: 'zone', part: 'ship', at: [1.5, 6.6, 0], d: [0, -70] }
      ]
    }
  };
  window.DECISION_VIEWS = VIEWS;
})();
