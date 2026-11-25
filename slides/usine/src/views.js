// Layout of every view: headline, status, and the labels around the drawing.
// A label is attached to a point of a part (part + at, in that part's own space) and sits at a
// fixed gap from it: d = [dx, dy] in stage px from the point to the nearest edge of the label.
// It follows the part while the scene morphs, so its leader stays short and crosses nothing else.
// kw: keyword id (opens the detail panel). cls: zone | kw | plain | accent | big | num | sign | tag.
(function () {
  'use strict';
  function lab(k, part, at, d, o) { var l = { k: k, part: part, at: at, d: d }; if (o) for (var q in o) l[q] = o[q]; return l; }
  var kw = function (id, k, part, at, d, o) { o = o || {}; o.kw = id; o.cls = o.cls || 'kw'; return lab(k, part, at, d, o); };
  var zone = function (k, part, at, d, o) { o = o || {}; o.cls = o.cls || 'zone'; return lab(k, part, at, d, o); };
  var plain = function (k, part, at, d, o) { o = o || {}; o.cls = o.cls || 'plain'; return lab(k, part, at, d, o); };
  var sign = function (k) { return lab(k, 'block', [-38, 16.7, 24.2], [0, 0], { cls: 'sign' }); };
  var num = function (n, part, at, d) { return lab(n, part, at, d, { cls: 'num', raw: true }); };
  var tag = function (k, at, d) { return lab(k, 'mpage', at, d || [0, 0], { cls: 'tag' }); };
  var G27 = ['y27', 'brk', 'seg'], GM = ['mfg27', 'mfg27b', 'mfg27c'];

  var V = {
    y22: { year: 22, title: 't.y22', sub: 's.y22', labels: [
      sign('sign.22'),
      plain('l.inputs', 'pipe', [-57, 13.8, 33.5], [-10, -70]),
      zone('l.design', 'table', [-5.4, 0, 2.3], [-200, 140]),
      zone('l.byhand', 'h2', [0, 7.4, 0], [30, -150]),
      plain('l.deploy', 'ramp', [80, 2, -6], [10, -90]),
      plain('l.ship', 'dock', [17, 2.4, 34.5], [70, 60])
    ] },
    y25: { year: 25, title: 't.y25', sub: 's.y25', labels: [
      sign('sign.25'),
      zone('l.copilot', 'r0', [0, 4.5, 0], [60, 110]),
      zone('l.review', 'b10', [0, 3, 0], [40, -190]),
      plain('l.tokens', 'meter', [0, 13.6, 0], [90, 40], { kw: 'finops' }),
      plain('l.design', 'table', [-5.4, 0, 2.3], [-200, 140]),
      plain('l.deploy', 'ramp', [80, 2, -6], [10, -90])
    ] },
    y26: { year: 26, title: 'factory', sub: 's.y26', labels: [
      sign('sign.26'),
      zone('l.govern', 'hl0', [0, 7.4, 0], [110, -80], { kw: 'decision', cls: 'zone accent' }),
      zone('l.intent', 'table', [-5.4, 0, 2.3], [-200, 140], { kw: 'context' }),
      zone('l.loop', 'conveyor', [6, 2.9, 9.8], [0, 250], { kw: 'swarm' }),
      kw('graphrag', 'k.graphrag', 'kgraph', [-13, 17, -23.6], [-30, -110]),
      kw('evals', 'k.evals', 'evalst', [0.8, 15.4, -10], [-130, -130]),
      kw('harness', 'k.harness', 'harness', [0, 19.5, -7.3], [90, -110]),
      kw('mcp', 'k.mcp', 'gateway', [-15, 8.5, 15], [0, -80]),
      kw('nhi', 'k.nhi', 'nhi', [-3.6, 0, 0], [-150, 235]),
      kw('finops', 'k.finops', 'meter', [3, 8, 0], [70, 90]),
      plain('l.deploy', 'ramp', [80, 1.9, -2], [50, 70]),
      plain('l.needs', 'pipe', [-60.3, 10.5, 33.5], [-70, -90])
    ] },
    y27: { year: 27, title: 't.y27', sub: 's.y27', group: G27, labels: [
      plain('factory', 'block', [-50, 29, 24], [-40, -70]),
      kw('d3', 'l.cat3d', 'catalog3d', [9.5, 13.4, 0], [60, -80]),
      kw('physical', 'k.physical', 'printer', [6, 14, 0], [110, -20]),
      kw('arvr', 'k.arvr', 'arworker', [0, 7.4, 0], [-90, 70]),
      plain('l.assembly', 'r8', [0, 6.4, 0], [70, 60])
    ] },
    brk: { year: 27, title: 't.brk', sub: 's.brk', group: G27, labels: [
      zone('l.sdlcline', 'laneA', [-64, 0, -15], [-10, -80]),
      zone('l.ux', 'laneB', [-64, 0, 15], [10, 90]),
      kw('a2ui', 'k.a2ui', 'ui1', [0, 4.6, 0], [-30, -90], { cls: 'kw big' }),
      kw('ui', 'k.ui', 'ui2', [3.4, 2.3, 0], [90, -70], { cls: 'kw big' }),
      zone('k.decision', 'h0', [0, 7.4, 0], [80, 80], { kw: 'decision', cls: 'zone accent' })
    ] },
    seg: { year: 27, title: 't.seg', sub: 's.seg', group: G27, labels: [
      zone('seg.it', 'laneA', [-64, 0, -15], [-10, -80], { sub: 'seg.it.d' }),
      zone('seg.biz', 'laneB', [-64, 0, 15], [10, 90], { sub: 'seg.biz.d' }),
      kw('a2ui', 'k.a2ui', 'ui0', [3.4, 4.6, 0], [60, -40]),
      kw('ui', 'k.ui', 'links', [35.4, 2.8, 5.5], [130, 30]),
      zone('seg.seam', 'h0', [0, 7.4, 0], [150, -60], { kw: 'decision', cls: 'zone accent' }),
      kw('legacy', 'k.legacy', 'monolith', [9, 12, 5.5], [110, -30]),
      kw('harness', 'k.harness', 'harness', [0, 19.5, -7.3], [20, -70]),
      kw('lowcode', 'k.lowcode', 'd1', [3, 2.6, 1.6], [50, 120])
    ] },

    small25: { year: 25, vision: 'small', title: 'v.small', sub: 's.small25', labels: [
      plain('l.accounting', 'ledger', [-3, 6, 0], [-60, -80]),
      plain('l.catalogue', 'catalog', [3, 9.6, 0], [50, -70]),
      plain('l.offers', 'offer', [-3.4, 8, 0], [-90, 20]),
      plain('l.delivery', 'mic', [8.2, 8, 0], [70, 20]),
      kw('lowcode', 'k.lowcode', 'r0', [0, 0.5, 0], [40, 100])
    ] },
    small26: { year: 26, vision: 'small', title: 'v.small', sub: 's.small26', labels: [
      plain('l.accounting', 'ledger', [-3, 6, 0], [-60, -80]),
      plain('l.catalogue', 'catalog', [3, 9.6, 0], [50, -70]),
      plain('l.offers', 'offer', [-3.4, 8, 0], [-90, 20]),
      plain('l.delivery', 'mic', [8.2, 8, 0], [70, 20]),
      zone('l.hub', 'hub', [0, 4.7, 0], [10, -170], { kw: 'mcp' }),
      zone('l.owner', 'h0', [0, 0.5, 0], [-60, 150], { kw: 'decision', cls: 'zone accent' })
    ] },
    small27: { year: 27, vision: 'small', title: 'v.small', sub: 's.small27', labels: [
      kw('d3', 'l.cat3d', 'catalog3d', [-9.5, 13.4, 0], [-40, -80], { cls: 'kw big' }),
      kw('physical', 'l.printer', 'printer', [5.5, 14, 0], [60, -80]),
      plain('l.assembly', 'r0', [0, 6.4, 0], [130, -60]),
      zone('l.newproduct', 'b0', [-1.2, 1, 1.2], [-190, 130]),
      zone('l.owner', 'h0', [0, 0.5, 0], [-80, 110], { kw: 'decision', cls: 'zone accent' })
    ] },

    startup25: { year: 25, vision: 'startup', title: 'v.startup', sub: 's.startup25', labels: [
      zone('l.devteam', 'h3', [0, 0.5, 0], [30, 150]),
      plain('l.copilot', 'r3', [0, 6.4, 0], [90, -70]),
      plain('l.po', 'hs0', [0, 6.6, 0], [-110, 60], { cls: 'plain accent' })
    ] },
    startup26: { year: 26, vision: 'startup', title: 'v.startup', sub: 's.startup26', labels: [
      zone('l.po', 'hs0', [0, 6.6, 0], [-120, 70], { kw: 'decision', cls: 'zone accent' }),
      zone('l.builder', 'hs2', [0, 6.6, 0], [-110, -70]),
      zone('l.autofactory', 'conveyor', [-6, 4, 9.6], [-40, 170], { kw: 'swarm' }),
      kw('harness', 'k.harness', 'harness', [19, 19.5, 0], [80, -50]),
      kw('evals', 'k.evals', 'evalst', [0.8, 15.4, -7], [-20, -100]),
      kw('value', 'k.value', 'b13', [1.2, 1.2, 1.2], [70, 80])
    ] },
    startup27: { year: 27, vision: 'startup', title: 'v.startup', sub: 's.startup27', labels: [
      zone('l.po', 'hs0', [0, 6.6, 0], [-120, 70], { kw: 'decision', cls: 'zone accent' }),
      kw('a2ui', 'k.a2ui', 'ui1', [3.4, 4.6, 0], [80, -70], { cls: 'kw big' }),
      kw('ui', 'k.ui', 'ui0', [-3.4, 0.5, 0], [-90, 120], { cls: 'kw big' }),
      plain('l.users', 'h4', [1, 6, 0], [80, -60]),
      zone('l.autofactory', 'harness', [0, 19.5, -7.3], [-20, -80], { kw: 'swarm' })
    ] },

    svc25: { year: 25, vision: 'svc', title: 'v.svc', sub: 's.svc25', labels: [
      kw('legacy', 'k.legacy', 'monolith', [-9, 17, 0], [-50, -60]),
      plain('l.internal', 'b3', [0, 2.6, 0], [60, -130]),
      zone('l.lob', 'hs2', [0, 0.5, 2], [-40, 120], { kw: 'lowcode' }),
      zone('l.it', 'conveyor', [22, 4, 0], [80, -90]),
      plain('l.copilot', 'r7', [0, 0.5, 0], [90, 80])
    ] },
    svc26: { year: 26, vision: 'svc', title: 'v.svc', sub: 's.svc26', labels: [
      kw('legacy', 'k.legacy', 'monolith', [-9, 17, 0], [-50, -60]),
      plain('l.internal', 'b0', [0, 2.6, 0], [-30, -120]),
      zone('l.lob', 'hs2', [0, 0.5, 2], [-40, 120], { kw: 'lowcode' }),
      kw('spec', 'k.spec', 'specdoc', [0, 13.6, 0], [0, -100], { cls: 'kw big' }),
      zone('l.it', 'harness', [19, 19.5, 0], [70, -70], { kw: 'swarm' }),
      kw('decision', 'k.decision', 'h0', [1, 0.5, 0], [60, 110], { cls: 'kw accent' })
    ] },
    svc27: { year: 27, vision: 'svc', title: 'v.svc', sub: 's.svc27', labels: [
      zone('l.screens', 'semgraph', [-33, 30, 0], [-40, 0]),
      zone('l.entities', 'semgraph', [-22.1, 17, 2], [-150, 0]),
      zone('l.data', 'semgraph', [-30, 2, 0], [-50, 0]),
      plain('l.customer', 'semgraph', [-19, 13.1, 2], [-10, 26], { cls: 'plain name' }),
      plain('l.marketing', 'semgraph', [0, 14.1, 3], [0, 26], { cls: 'plain name' }),
      plain('l.products', 'semgraph', [19, 13.1, 2], [10, 26], { cls: 'plain name' }),
      kw('a2ui', 'k.a2ui.ui', 'semgraph', [33, 31, 0], [50, -20]),
      kw('semantic', 'k.semantic', 'semgraph', [22.1, 17, 2], [120, 0], { cls: 'kw big' }),
      kw('legacy', 'k.legacy', 'monolith', [-9, 12, 0], [-80, -30])
    ] },

    mfg25: { year: 25, vision: 'mfg', title: 'v.mfg', sub: 's.mfg25', labels: [
      kw('legacy', 'k.legacy', 'monolith', [-9, 17, 0], [-50, -60]),
      plain('l.sdlc', 'conveyor', [-22, 4, 0], [-110, 30]),
      kw('shadow', 'k.shadow', 'b6', [0, 0, 1.3], [40, 140]),
      kw('decision', 'k.decision', 'h0', [0, 7.4, 0], [90, -60], { cls: 'kw accent' })
    ] },
    mfg26: { year: 26, vision: 'mfg', title: 'v.mfg', sub: 's.mfg26', labels: [
      kw('legacy', 'k.legacy', 'monolith', [-9, 17, 0], [-50, -60]),
      plain('l.sdlc', 'conveyor', [-22, 4, 0], [-110, 30]),
      kw('shadow', 'k.shadow', 'b6', [0, 0, 1.3], [40, 140]),
      kw('platform', 'k.platform', 'platform', [8, 13.4, -7], [50, -90], { cls: 'kw big' }),
      zone('l.selfservice', 'h11', [0.5, 0.5, 0], [80, 100]),
      kw('decision', 'l.it', 'h0', [0, 7.4, 0], [-60, -90], { cls: 'kw accent' })
    ] },
    mfg27: { year: 27, vision: 'mfg', title: 'v.mfg', sub: 's.mfg27', group: GM, labels: [
      zone('l.manual3d', 'mr0', [0, 5.4, -1], [-150, -50], { kw: 'd3' }),
      num('1', 'mp0', [13, 0.5, 0], [70, 30]), num('2', 'mp1', [12.5, 1, 6], [80, 0]), num('3', 'mr1', [0, 3, 10], [90, -20]),
      num('4', 'mp2', [1.3, 1, 0], [70, -40]), num('5', 'mb1', [0.7, 2, 0], [70, -40]),
      plain('l.aeropart', 'mp0', [-13, 0, 11], [-60, 120]),
      plain('l.fictional', 'mp0', [-13, 0, 11], [-60, 172], { cls: 'tag' }),
      plain('l.manual2d', 'mpage', [34, 0, 0], [50, -70])
    ] },
    mfg27b: { year: 27, vision: 'mfg', title: 'v.mfg', sub: 's.mfg27b', group: GM, labels: [
      num('1', 'mp0', [-13, 0, 9], [-70, 30]), num('2', 'mp1', [-12.5, 0, 0], [-70, 0]), num('3', 'mr0', [0.25, 0, -10], [60, -45]),
      num('4', 'mp2', [-1.3, 0, 0], [-70, -30]), num('5', 'mb1', [0.6, 0, 0.6], [70, 50]),
      tag('sh.plan', [-20, 0, -19.6]), tag('sh.section', [18, 0, -20.6]), tag('sh.parts', [18, 0, -6.6]),
      tag('sh.steps', [-12, 0, 10.6]), lab('sh.title', 'mpage', [20, 0, 15.5], [0, 0], { cls: 'tag title' }), tag('l.fictional', [20, 0, 18.4]),
      lab('A', 'mpage', [-27.5, 0, -17.2], [0, 0], { cls: 'tag', raw: true }), lab('A', 'mpage', [1.5, 0, -17.2], [0, 0], { cls: 'tag', raw: true })
    ] },
    mfg27c: { year: 27, vision: 'mfg', title: 'v.mfg', sub: 's.mfg27c', group: GM, labels: [
      kw('arvr', 'l.assisted', 'arworker', [0, 7.4, 0], [-140, -60], { cls: 'kw big' }),
      zone('l.step', 'mb1', [0.8, 2, 0], [210, -55], { cls: 'zone accent' }),
      plain('l.manual2d', 'mpage', [0, 0, 24], [30, 275]),
      kw('physical', 'k.physical', 'r0', [0, 6.4, -1.3], [-60, -90])
    ] }
  };
  window.USINE_VIEWS = V;
  window.USINE_GROUP_LABELS = { mfg27: 'ui.m3d', mfg27b: 'ui.m2d', mfg27c: 'ui.mar', y27: 'ui.conv', brk: 'ui.brk', seg: 'ui.seg' };
})();
