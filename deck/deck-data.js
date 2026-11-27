// The running order of the keynote. Edit by hand, or press "Organiser" in the player and export.
// `items`: 'auto' (every chapter, slides in `order`) or one line per chapter, in order. `on: false` keeps the chapter in the list but skips it.
// Per slide:
//   nav / short   the section name in the deck header (first level), full and short form, fr and en
//   tabs          the entries of the second level of the header: one short label per entry, the views it groups
//                 (the slide's own label of each view stays as the tooltip); without it, the slide's own header entries
//   wip           where the work-in-progress badge sits on the left (build flag WIP=1): 'top', 'mid', 'bottom', or 'corner'
//                 (small, bottom-left corner, for full-bleed slides); measured as the spot that hides the least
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
  // THE switch of the participant poll page every QR of the deck opens (title slide, corner and large QR of the screen, link of the
  // results page): 'a' = /sondage/ (current page), 'b' = /sondage/b/ (same app on design system 0.49.0). See polls/README.md, A/B.
  // qr: false = NO poll QR anywhere in the deck (title slide, corner and large QR of the screen, results slide) and no simulated feed.
  poll: { variant: 'a', qr: false },
  order: ['ouverture', 'bio', 'usine', 'connaissance', 'decision', 'delegation', 'sondage', 'journee'],
  slides: {
    ouverture: { file: 'slides/ouverture.html', title: 'Ouverture', nav: { fr: 'Ouverture', en: 'Opening' }, short: { fr: 'Ouverture', en: 'Opening' }, sections: { qui: 'bio' }, exit: 'book', exitMs: 1050, wip: 'top' },
    bio: { file: 'slides/bio.html', title: 'Ma bio', nav: { fr: 'Qui je suis', en: 'Who I am' }, short: { fr: 'Qui je suis', en: 'Who I am' }, api: 'BioSlide', playTool: 0, entry: 'book', entryOwn: true, exitMs: 0, wip: 'mid' },
    usine: { file: 'slides/usine-qa.html', title: 'Usine 2022 → 2027', nav: { fr: 'L’usine de code', en: 'The code factory' }, short: { fr: 'Usine', en: 'Factory' }, exit: 'line', exitMs: 1500, tabs: [{ fr: "2022", en: "2022", views: ["y22"] }, { fr: "2025", en: "2025", views: ["y25"] }, { fr: "2026", en: "2026", views: ["y26"] }, { fr: "PME", en: "SMB", views: ["small26"] }, { fr: "Startup", en: "Startup", views: ["startup26"] }, { fr: "Service", en: "Services", views: ["svc26"] }, { fr: "Graph Apps", en: "Graph Apps", views: ["svc27"] }, { fr: "Manuf", en: "Manuf", views: ["mfg26"] }, { fr: "3D", en: "3D", views: ["mfg27"] }, { fr: "2D", en: "2D", views: ["mfg27b"] }, { fr: "AR", en: "AR", views: ["mfg27c"] }, { fr: "Physique", en: "Physical", views: ["y27"] }, { fr: "PME", en: "SMB", views: ["small27"] }, { fr: "Disruption", en: "Disruption", views: ["brk"] }, { fr: "Alignement", en: "Alignment", views: ["seg"] }], wip: 'mid' },
    connaissance: { file: 'slides/connaissance.html', title: 'Ingénierie de la connaissance', nav: { fr: 'Ingénierie de la connaissance', en: 'Knowledge engineering' }, short: { fr: 'Connaissance', en: 'Knowledge' }, entry: 'line', entryOwn: true, exit: 'lemniscate', exitMs: 900, tabs: [{ fr: "Refactoring Infini", en: "Infinite refactoring", views: ["inf"] }, { fr: "Capacités IA", en: "AI capabilities", views: ["y26"] }, { fr: "Processus", en: "Processes", views: ["bpmn"] }, { fr: "Automatisation", en: "Automation", views: ["bpmn2"] }, { fr: "À l’échelle", en: "At scale", views: ["field","zones"] }, { fr: "Organisation", en: "Organization", views: ["people"] }, { fr: "Scénarios", en: "Scenarios", views: ["scen","scenb"] }, { fr: "Robots", en: "Robots", views: ["robots"] }, { fr: "Collaboration", en: "Collaboration", views: ["collab"] }, { fr: "Ontologie", en: "Ontology", views: ["onto"] }, { fr: "Architecture", en: "Architecture", views: ["layers"] }, { fr: "Rôles", en: "Roles", views: ["roles"] }, { fr: "Boucle", en: "Loop", views: ["fin"] }], wip: 'top' },
    decision: { file: 'slides/decision.html', title: 'Savoir décider', nav: { fr: 'Savoir décider', en: 'Knowing how to decide' }, short: { fr: 'Décider', en: 'Decide' }, entry: 'lemniscate', entryOwn: true, exit: 'cards', exitMs: 1500, tabs: [{ fr: "Choisir", en: "Choose", views: ["blind"] }, { fr: "Décider", en: "Decide", views: ["decide","arch"] }, { fr: "En 2026", en: "In 2026", views: ["count"] }, { fr: "Spec et plan", en: "Spec and plan", views: ["spec"] }, { fr: "Construire", en: "Build", views: ["build"] }], wip: 'top' },
    delegation: { file: 'slides/delegation.html', title: 'Déléguer, gérer son usine', nav: { fr: 'Déléguer', en: 'Delegating' }, short: { fr: 'Déléguer', en: 'Delegate' }, entry: 'cards', entryOwn: true, exit: 'line', exitMs: 1500, tabs: [{ fr: "Process Graph", en: "Process Graph", views: ["frame","graph"] }, { fr: "Patterns", en: "Patterns", views: ["two"] }, { fr: "Dév manager", en: "Dev manager", views: ["manage"] }, { fr: "Swarm", en: "Swarm", views: ["dry"] }, { fr: "Organiser", en: "Organize", views: ["org"] }], wip: 'mid' },
    sondage: { file: 'slides/sondage.html', title: 'Résultats du sondage', nav: { fr: 'Sondage', en: 'Poll' }, short: { fr: 'Sondage', en: 'Poll' }, exitMs: 0, wip: 'corner' }, // live poll results, fetched ahead (slides/sondage/src/main.js)
    journee: { file: 'slides/journee.html', title: 'La journée', nav: { fr: 'La journée', en: 'The day' }, short: { fr: 'Journée', en: 'Day' }, explore: true, entry: 'line', exitMs: 0, wip: 'corner' }
  },
  items: 'auto'
};
