# /dev/mtl 2026 opening keynote

Static, offline-capable presentation. Every slide is one self-contained HTML file; the deck player chains them.

- `slides/<id>/` sources, build (`node tools/build.mjs`) and built file `dist/<id>.html` of each slide
- `deck/` the player: `deck-data.js` holds the running order
- `tools/build-site.mjs` builds `site/` (needs `playwright-core` and a Chromium, see the `PLAYWRIGHT_CORE` and `CHROMIUM` variables)
- `tools/check-deck.mjs` end-to-end check of the player over http and file://
- `research/`, `engram/` sources and speaker data; `artifact/` earlier 3D film and factory

## Change the running order

Press `O` (or "Organiser", bottom right). Drag a chapter, or a whole slide by its title; untick to skip.
The order is kept in the browser. "Copier le lien" gives a link that carries it; "Exporter" downloads `deck-data.js`:
replace `deck/deck-data.js` with it and publish to make it the default for everyone.
