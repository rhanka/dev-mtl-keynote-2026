// The running order of the keynote. Edit by hand, or press "Organiser" in the player and export.
// `items`: 'auto' (every chapter, slides in `order`) or one line per chapter, in order. `on: false` keeps the chapter in the list but skips it.
window.DECK = {
  version: 1,
  lang: 'fr', // language at start: 'fr' or 'en'; the button of the player switches every slide
  title: 'Du code à la décision · /dev/mtl 2026',
  order: ['bio', 'usine', 'connaissance', 'decision', 'delegation', 'journee'],
  slides: {
    bio: { file: 'slides/bio.html', title: 'Ma bio', exitMs: 0 },
    usine: { file: 'slides/usine.html', title: 'Usine 2022 → 2027', exitMs: 1500 },
    connaissance: { file: 'slides/connaissance.html', title: 'Ingénierie de la connaissance', exitMs: 900 },
    decision: { file: 'slides/decision.html', title: 'Savoir décider', exitMs: 1500 },
    delegation: { file: 'slides/delegation.html', title: 'Déléguer, gérer son usine', exitMs: 1500 },
    journee: { file: 'slides/journee.html', title: 'La journée', exitMs: 0 }
  },
  items: 'auto'
};
