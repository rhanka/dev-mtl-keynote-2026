// Picking inside a slide. The slide runs in a same-origin iframe (the review server is http), so the deck page listens on
// the slide's own window, capture phase: while a mode is on, every pointer event stops there (the slide's own handlers,
// the deck bridge and the review layer's document-style picking never see it) and is turned into one of:
//   hover(hit)                      the element under the pointer, or null
//   pick({ kind: 'element', el })   a click on an element of the slide
//   pick({ kind: 'region', rect })  a click on the picture itself (canvas, background): a small box around the point,
//                                   or a dragged rectangle; rect is in viewport px
//   band(rect | null)               the rectangle being dragged
// Slides draw labels over a canvas with `pointer-events: none`; a style injected for the time of the mode makes every
// element of the stage hit-testable again (the slide cannot be clicked meanwhile anyway).
const INLINE = /^(b|i|em|strong|u|s|sup|sub|small|mark|br|tspan|wbr)$/;
const EVENTS = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerover', 'pointerout', 'pointerenter', 'pointerleave', 'mousedown', 'mousemove', 'mouseup', 'mouseover', 'mouseout', 'click', 'dblclick', 'auxclick', 'contextmenu', 'touchstart', 'touchmove', 'touchend', 'wheel', 'dragstart', 'selectstart'];

export function textOf(el) { return (el.textContent || '').replace(/\s+/g, ' ').trim(); }

/** The element of the stage under a viewport point: the first one of the stack that is a part of the slide rather than the whole picture. */
export function hitTest(stage, x, y, wantText) {
  const doc = stage.ownerDocument, sr = stage.getBoundingClientRect(), area = Math.max(1, sr.width * sr.height);
  for (let el of doc.elementsFromPoint(x, y)) {
    if (el === stage || !stage.contains(el) || el.closest('[data-review-ghost]')) continue;
    while (INLINE.test(el.localName) && el.parentElement && el.parentElement !== stage) el = el.parentElement;
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    if (/^(canvas|video)$/.test(el.localName) || (r.width * r.height) / area > 0.45) continue;
    if (wantText && !textOf(el)) continue;
    return { el, rect: r };
  }
  return null;
}

export function createPicker(win, opts) {
  const doc = win.document, stage = () => opts.stage();
  const st = doc.createElement('style'); st.setAttribute('data-review-pick', '');
  st.textContent = '.ss-stage,.ss-stage *:not([data-review-ghost]){pointer-events:auto!important;cursor:' + (opts.cursor || 'crosshair') + '!important;user-select:none!important}[data-review-ghost]{pointer-events:none!important}';
  (doc.head || doc.documentElement).appendChild(st);
  let down = null, dragging = false;
  const rectOf = (a, b) => ({ left: Math.min(a.x, b.x), top: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) });
  function on(e) {
    e.stopImmediatePropagation();
    if (e.type !== 'pointermove' && e.type !== 'mousemove' && e.type !== 'wheel' && e.type !== 'touchmove' && e.cancelable) e.preventDefault();
    const s = stage(); if (!s) return;
    const p = { x: e.clientX, y: e.clientY };
    if (e.type === 'pointerdown' && e.button === 0) { down = p; dragging = false; }
    else if (e.type === 'pointermove') {
      if (down && opts.region && (dragging || Math.hypot(p.x - down.x, p.y - down.y) > 8)) { dragging = true; opts.hover(null); opts.band(rectOf(down, p)); }
      else if (!down) opts.hover(hitTest(s, p.x, p.y, opts.textOnly));
    } else if (e.type === 'pointerup' && down) {
      const a = down; down = null; opts.band(null);
      if (dragging) { dragging = false; const r = rectOf(a, p); if (r.width > 6 && r.height > 6) opts.pick({ kind: 'region', rect: r }); return; }
      const hit = hitTest(s, p.x, p.y, opts.textOnly);
      if (hit) opts.pick({ kind: 'element', el: hit.el, rect: hit.rect });
      else if (opts.region) opts.pick({ kind: 'region', rect: { left: p.x - 22, top: p.y - 22, width: 44, height: 44 }, point: true });
      else opts.pick({ kind: 'none', point: p });
    } else if (e.type === 'pointercancel') { down = null; dragging = false; opts.band(null); }
    else if (e.type === 'pointerleave' || e.type === 'mouseout') { if (!e.relatedTarget) opts.hover(null); }
  }
  EVENTS.forEach((t) => win.addEventListener(t, on, { capture: true, passive: false }));
  return function destroy() { EVENTS.forEach((t) => win.removeEventListener(t, on, { capture: true })); st.remove(); opts.hover(null); opts.band(null); };
}
