// The developer: the drawn character of slides/bio (src/art.js, function me, look 2025-2026: hoodie,
// stubble, grey temples), ported to a plain Canvas2D context so that any slide can draw it on a 2D layer.
// DevHero.draw(ctx, { x, y, s, aL, aR, eL, eR, bob, blink, mood, face }) : (x, y) is the point between the feet,
// the figure is about 410 * s px tall. Angles in radians (0 = arm down). Same proportions and colours as bio.
(function () {
  'use strict';
  var INK = '#01055e', ORD = '#e87432', SKIN = '#f3cdb0', HAIR = '#2b2422', GREY = '#9aa3b5', WH = '#ffffff', PANTS = '#1c2170';
  var HAIR0 = [-51, -322, -54, -352, -44, -380, -18, -394, 14, -396, 42, -384, 54, -356, 51, -322, 44, -344, 30, -356, 6, -352, -20, -358, -40, -348];
  var TORSO = [-60, -262, 60, -262, 66, -238, 52, -146, -52, -146, -66, -238];
  function path(c, pts, closed) { c.beginPath(); c.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); if (closed) c.closePath(); }
  function line(c, pts, col, lw) { path(c, pts, false); c.strokeStyle = col; c.lineWidth = lw; c.stroke(); }
  function poly(c, pts, fill, stroke, lw) { path(c, pts, true); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); } }
  function circle(c, x, y, r, fill, stroke, lw) { c.beginPath(); c.arc(x, y, r, 0, 6.2832); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); } }
  function limb(c, pts, lw, col) { line(c, pts, INK, lw + 8); line(c, pts, col, lw); }
  function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function draw(c, p) {
    var s = p.s || 1, bob = p.bob || 0, i;
    c.save(); c.translate(p.x, p.y); c.scale(s, s); c.lineCap = 'round'; c.lineJoin = 'round';
    for (i = 0; i < 2; i++) { var lx = i ? 22 : -22; limb(c, [lx, -150 - bob, lx, -12], 30, PANTS); c.beginPath(); c.ellipse(lx + 6, -8, 22, 10, 0, 0, 6.2832); c.fillStyle = INK; c.fill(); }
    c.translate(0, -bob);
    var hands = [];
    for (i = 0; i < 2; i++) {
      var side = i ? 1 : -1, a = i ? p.aR || 0 : p.aL || 0, e = a + (i ? p.eR || 0 : p.eL || 0), sx = side * 58, sy = -246;
      var ex = sx + Math.sin(a) * side * 60, ey = sy + Math.cos(a) * 60, hx = ex + Math.sin(e) * side * 58, hy = ey + Math.cos(e) * 58;
      limb(c, [sx, sy, ex, ey, hx, hy], 26, ORD); hands.push([hx, hy]);
    }
    poly(c, TORSO, ORD, INK, 4.5);
    line(c, [-30, -262, -16, -240, 16, -240, 30, -262], INK, 3); line(c, [-9, -240, -11, -206], WH, 3); line(c, [9, -240, 11, -206], WH, 3);
    rrect(c, -30, -196, 60, 30, 8); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
    c.fillStyle = SKIN; c.strokeStyle = INK; c.lineWidth = 3; c.fillRect(-13, -282, 26, 26); c.strokeRect(-13, -282, 26, 26);
    circle(c, -51, -322, 9, SKIN, INK, 3); circle(c, 51, -322, 9, SKIN, INK, 3);
    rrect(c, -50, -376, 100, 108, 40); c.fillStyle = SKIN; c.fill(); c.strokeStyle = INK; c.lineWidth = 4.5; c.stroke();
    c.globalAlpha *= 0.2; poly(c, [-46, -306, -30, -298, 0, -294, 30, -298, 46, -306, 44, -288, 30, -272, 0, -268, -30, -272, -44, -288], HAIR); c.globalAlpha /= 0.2;
    poly(c, HAIR0, HAIR, INK, 3);
    line(c, [-49, -330, -47, -346], GREY, 3); line(c, [49, -330, 47, -346], GREY, 3);
    var f = (p.face || 0) * 5, md = p.mood || 0;
    line(c, [-28 + f, -338, -10 + f, -335], HAIR, 5); line(c, [10 + f, -335, 28 + f, -338], HAIR, 5);
    if (p.blink) { line(c, [-24 + f, -322, -12 + f, -322], INK, 3); line(c, [12 + f, -322, 24 + f, -322], INK, 3); }
    else { circle(c, -18 + f, -322, 5.5, INK); circle(c, 18 + f, -322, 5.5, INK); }
    line(c, [1 + f, -318, 5 + f, -304, -3 + f, -303], INK, 2.5);
    line(c, [-14 + f, -288, -6 + f, -284 + md * 3, 6 + f, -284 + md * 3, 14 + f, -288 - md * 3], INK, 3.5);
    for (i = 0; i < 2; i++) circle(c, hands[i][0], hands[i][1], 14, SKIN, INK, 3);
    c.restore();
  }
  window.DevHero = { draw: draw, HEIGHT: 410 };
})();
