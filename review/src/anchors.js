// Anchors of the deck: the design system's own anchor payloads (review-core `a1:` codec in CommentTarget.sectionKey),
// nothing else is stored. Two kinds are used:
//   region   { t: 'region', rect: { x, y, width, height } }   rect in [0..1] of the 1920 x 1080 stage (.ss-stage)
//   element  { t: 'element', sel, aid }                       sel: review-core's nth-of-type path from the stage;
//            aid: the value of `data-anchor-id`, which the review core resolves first. Slides carry no data-anchor-id,
//            so the deck stamps it at run time, and the aid itself says how to find the element again:
//              "<label> | <tag> | <x>,<y>,<w>,<h> | <selector>"
//            label: the element's text (40 chars) or its tag.class; x,y,w,h: its box in stage px (1920 x 1080);
//            selector: ids, data attributes and classes first, nth-of-type only where needed, relative to the stage.
// Finding an element again (ensureAnchors): the selector, then the nth-of-type path if tag and text still agree, then the
// one element with the same tag and text, and at last a ghost box at the stored rectangle (the layout moved: the marker
// stays where the comment was made).
import { createAnchorFromElement, createAnchorFromRegion, decodeAnchor, tryEncodeAnchor } from '@sentropic/design-system-review-core';
import { textOf } from './picker.js';

const SEP = ' | ', STATE = /^(is-|has-|on$|off$|active$|open$|cur$|current$|sel$|selected$|hover$|focus|show$|shown$|hidden$|visible$|in$|out$|play|pause|anim|enter|leave|fade)/;
const esc = (s) => (window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/[^\w-]/g, '\\$&'));
const round = (n) => Math.round(n);

/** Box of an element or viewport rect in stage px (1920 x 1080). */
export function stageBox(stage, r) { const s = stage.getBoundingClientRect(), k = s.width / 1920 || 1; return [round((r.left - s.left) / k), round((r.top - s.top) / k), round(r.width / k), round(r.height / k)]; }

function segment(el) {
  let s = el.localName;
  for (const a of el.attributes) if (a.name.startsWith('data-') && !/^data-(anchor-id|commentable|review|deck)/.test(a.name) && a.value.length < 40) s += '[' + a.name + '="' + a.value.replace(/["\\]/g, '\\$&') + '"]';
  const cls = (typeof el.className === 'string' ? el.className : (el.getAttribute('class') || '')).split(/\s+/).filter((c) => c && !STATE.test(c)).slice(0, 2);
  for (const c of cls) s += '.' + esc(c);
  const same = el.parentElement ? [...el.parentElement.children].filter((c) => { try { return c.matches(s); } catch (e) { return false; } }) : [el];
  if (same.length > 1) { let n = 1; for (let p = el.previousElementSibling; p; p = p.previousElementSibling) if (p.localName === el.localName) n++; s += ':nth-of-type(' + n + ')'; }
  return s;
}
/** A selector for `el` relative to the stage that prefers what survives a layout change; '' when none is unique. */
export function stableSelector(stage, el) {
  const parts = [];
  for (let cur = el; cur && cur !== stage; cur = cur.parentElement) {
    if (cur.id && stage.querySelectorAll('#' + esc(cur.id)).length === 1) { parts.unshift('#' + esc(cur.id)); break; }
    parts.unshift(segment(cur));
  }
  const sel = parts.join(' > ');
  try { const hit = sel[0] === '#' ? stage.querySelectorAll(sel) : stage.querySelectorAll(':scope > ' + sel); return hit.length === 1 && hit[0] === el ? sel : ''; } catch (e) { return ''; }
}
const find = (stage, sel) => { try { return sel[0] === '#' ? stage.querySelector(sel) : stage.querySelector(':scope > ' + sel); } catch (e) { return null; } };
const label = (el) => (textOf(el).slice(0, 40) || el.localName + (typeof el.className === 'string' && el.className ? '.' + el.className.split(/\s+/)[0] : '')).replace(/\s*\|\s*/g, ' / ');

export function parseAid(aid) {
  const p = String(aid || '').split(SEP); if (p.length < 4) return null;
  const box = p[2].split(',').map(Number); if (box.length !== 4 || box.some((n) => !Number.isFinite(n))) return null;
  return { label: p[0], tag: p[1], box, selector: p.slice(3).join(SEP) };
}

/** Anchor (+ encoded sectionKey) for a picked element: stamps data-anchor-id on it and lets the review core capture it. */
export function elementAnchor(stage, el, version) {
  const box = stageBox(stage, el.getBoundingClientRect());
  for (const selector of [stableSelector(stage, el), '']) {
    const aid = [label(el), el.localName, box.join(','), selector].join(SEP);
    el.setAttribute('data-anchor-id', aid);
    const anchor = createAnchorFromElement(stage, el, version), enc = anchor && tryEncodeAnchor(anchor);
    if (enc && enc.ok) return { anchor: enc.payload, sectionKey: enc.sectionKey };
    el.removeAttribute('data-anchor-id');
  }
  return null;
}
/** Anchor for a viewport rectangle over the stage. */
export function regionAnchor(stage, r, version) {
  const s = stage.getBoundingClientRect(), c = (v) => Math.max(0, Math.min(1, v));
  const x = c((r.left - s.left) / s.width), y = c((r.top - s.top) / s.height), x2 = c((r.left + r.width - s.left) / s.width), y2 = c((r.top + r.height - s.top) / s.height);
  if (x2 - x < 0.002 || y2 - y < 0.002) return null;
  const q = (v) => Math.round(v * 10000) / 10000;
  const anchor = createAnchorFromRegion({ x: q(x), y: q(y), width: q(x2 - x), height: q(y2 - y) }, version), enc = tryEncodeAnchor(anchor);
  return enc.ok ? { anchor: enc.payload, sectionKey: enc.sectionKey } : null;
}

/** Makes every element anchor of `sectionKeys` resolvable in the stage again; returns { [sectionKey]: how }. */
export function ensureAnchors(stage, sectionKeys) {
  const how = {}, wanted = new Set();
  for (const key of sectionKeys) {
    const a = decodeAnchor(key); if (!a || a.t !== 'element' || !a.aid) { how[key] = a ? a.t : 'unknown'; continue; }
    wanted.add(a.aid);
    const have = [...stage.querySelectorAll('[data-anchor-id]')].find((e) => e.getAttribute('data-anchor-id') === a.aid);
    if (have && !have.hasAttribute('data-review-ghost')) { how[key] = 'element'; continue; }
    const info = parseAid(a.aid); let el = null, by = '';
    const agrees = (e) => e && !e.hasAttribute('data-anchor-id') && (!info || (e.localName === info.tag && (!info.label || label(e) === info.label)));
    if (info && info.selector) { const e = find(stage, info.selector); if (e && !e.hasAttribute('data-anchor-id') && e.localName === info.tag) { el = e; by = 'selector'; } }
    if (!el) { const e = find(stage, a.sel); if (agrees(e)) { el = e; by = 'path'; } }
    if (!el && info && info.label) { const same = [...stage.getElementsByTagName(info.tag)].filter((e) => !e.hasAttribute('data-review-ghost') && label(e) === info.label); if (same.length === 1 && !same[0].hasAttribute('data-anchor-id')) { el = same[0]; by = 'text'; } }
    if (el) { if (have) have.remove(); el.setAttribute('data-anchor-id', a.aid); how[key] = by; continue; }
    if (have) { how[key] = 'rect'; continue; } // the ghost is already there
    if (info) { const g = stage.ownerDocument.createElement('div'); g.setAttribute('data-review-ghost', ''); g.setAttribute('data-anchor-id', a.aid); g.setAttribute('aria-hidden', 'true');
      g.style.cssText = 'position:absolute;left:' + info.box[0] + 'px;top:' + info.box[1] + 'px;width:' + info.box[2] + 'px;height:' + info.box[3] + 'px;margin:0;pointer-events:none;background:none;border:0;z-index:2147483000';
      stage.appendChild(g); how[key] = 'rect'; } else how[key] = 'orphan';
  }
  // Stamps and ghosts of threads that are not on this view any more.
  for (const e of [...stage.querySelectorAll('[data-anchor-id]')]) if (!wanted.has(e.getAttribute('data-anchor-id')) && parseAid(e.getAttribute('data-anchor-id'))) { if (e.hasAttribute('data-review-ghost')) e.remove(); else e.removeAttribute('data-anchor-id'); }
  return how;
}
/** Removes every stamp and ghost from a stage (leaving the comment mode). */
export function clearAnchors(stage) { for (const e of [...stage.querySelectorAll('[data-anchor-id]')]) if (parseAid(e.getAttribute('data-anchor-id'))) { if (e.hasAttribute('data-review-ghost')) e.remove(); else e.removeAttribute('data-anchor-id'); } }
