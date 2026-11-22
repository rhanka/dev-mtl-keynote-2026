// Mode cinématique: optional bridge for a slide (file:// only, where the deck cannot listen inside the iframes).
// Inline these lines in a slide and Ctrl+Shift+X pressed while the focus is in that slide reaches the deck.
window.addEventListener('keydown', function (e) {
  if (e.code === 'KeyX' && e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && window.parent !== window) { e.preventDefault(); if (!e.repeat) window.parent.postMessage({ source: 'slide', type: 'cinematic-toggle' }, '*'); }
}, true);
