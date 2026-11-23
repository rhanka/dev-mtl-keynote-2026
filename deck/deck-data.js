// The running order of the keynote. Edit by hand, or press "Organiser" in the player and export.
// `items`: 'auto' (every chapter, slides in `order`) or one line per chapter, in order. `on: false` keeps the chapter in the list but skips it.
// Per slide:
//   nav / short   the section name in the deck header (first level), full and short form, fr and en
//   section       the section of the menu the slide's chapters are listed under, when it is not the slide itself (the id of
//                 another slide); `sections: { view: id }` does it for single views. Consecutive chapters of one section
//                 make one menu entry, even across two slides: "Qui je suis" = the opening's last view + the years of the bio
//   api           the name of the slide's page API (window.BioSlide): while the deck is paused its step mode is on and its
//                 playback is the deck's play / pause; playTool: which of its header controls is its own play button (not shown twice)
//   explore       true = the stage stays clickable while the deck is paused (a slide made to be explored)
//   entry         the picture the slide starts from; `entryOwn: true` when the slide animates out of it by itself
//   exit, exitMs  the picture the slide ends on when "next" is pressed past its last step, and how long it takes to get there
// When a slide's `exit` is the next slide's `entry`, the deck lets the two slides hand over by themselves. In every other
// case (other order, going back, jumps) the deck plays its own transition: the ink line (x 70 → 1850, y 600).
window.DECK = {
  version: 1,
  lang: 'fr', // language at start: 'fr' or 'en'; the switch of the header changes every slide
  title: 'Du code à la décision · /dev/mtl 2026',
  order: ['ouverture', 'bio', 'usine', 'connaissance', 'decision', 'delegation', 'journee'],
  slides: {
    ouverture: { file: 'slides/ouverture.html', title: 'Ouverture', nav: { fr: 'Ouverture', en: 'Opening' }, short: { fr: 'Ouverture', en: 'Opening' }, sections: { qui: 'bio' }, exit: 'book', exitMs: 1050 },
    bio: { file: 'slides/bio.html', title: 'Ma bio', nav: { fr: 'Qui je suis', en: 'Who I am' }, short: { fr: 'Qui je suis', en: 'Who I am' }, api: 'BioSlide', playTool: 0, entry: 'book', entryOwn: true, exitMs: 0 },
    usine: { file: 'slides/usine-qa.html', title: 'Usine 2022 → 2027', nav: { fr: 'L’usine de code', en: 'The code factory' }, short: { fr: 'Usine', en: 'Factory' }, exit: 'line', exitMs: 1500 },
    connaissance: { file: 'slides/connaissance.html', title: 'Ingénierie de la connaissance', nav: { fr: 'Ingénierie de la connaissance', en: 'Knowledge engineering' }, short: { fr: 'Connaissance', en: 'Knowledge' }, entry: 'line', entryOwn: true, exit: 'lemniscate', exitMs: 900 },
    decision: { file: 'slides/decision.html', title: 'Savoir décider', nav: { fr: 'Savoir décider', en: 'Knowing how to decide' }, short: { fr: 'Décider', en: 'Decide' }, entry: 'lemniscate', entryOwn: true, exit: 'cards', exitMs: 1500 },
    delegation: { file: 'slides/delegation.html', title: 'Déléguer, gérer son usine', nav: { fr: 'Déléguer', en: 'Delegating' }, short: { fr: 'Déléguer', en: 'Delegate' }, entry: 'cards', entryOwn: true, exit: 'line', exitMs: 1500 },
    journee: { file: 'slides/journee.html', title: 'La journée', nav: { fr: 'La journée', en: 'The day' }, short: { fr: 'Journée', en: 'Day' }, explore: true, entry: 'line', exitMs: 0 }
  },
  items: 'auto'
};
