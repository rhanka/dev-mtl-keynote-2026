# /dev/mtl 2026 opening keynote

Static, offline-capable presentation. Every slide is one self-contained HTML file; the deck player chains them.

- `slides/<id>/` sources, build (`node tools/build.mjs`) and built file `dist/<id>.html` of each slide
- `deck/` the player: `deck-data.js` holds the running order
- `tools/build-site.mjs` builds `site/` (needs `playwright-core` and a Chromium, see the `PLAYWRIGHT_CORE` and `CHROMIUM` variables)
- `tools/harden-site.mjs` adds the noindex and Content-Security-Policy metas to every page of `site/`
- `tools/check-deck.mjs` end-to-end check of the player over http and file://, or of the published site with `--base <url>`
- `research/`, `engram/` sources and speaker data; `artifact/` earlier 3D film and factory

## Change the running order

Press `O` (or "Organiser", bottom right). Drag a chapter, or a whole slide by its title; untick to skip.
The order is kept in the browser. "Copier le lien" gives a link that carries it; "Exporter" downloads `deck-data.js`:
replace `deck/deck-data.js` with it and publish to make it the default for everyone.

## Publish

Live at https://dev-mtl-keynote-2026.sent-tech.ca (GitHub Pages of this private repository, custom domain, `CNAME -> rhanka.github.io`).
Only `site/` is published; sources, `research/`, `engram/`, `brief/` and `shots/` never leave the repository.

- **Deploy**: push to `main`. `.github/workflows/pages.yml` runs when `deck/`, a `slides/<id>/dist/` or the build tools change:
  `npm ci`, headless Chromium of the pinned `playwright-core`, `npm run build`, `npm run check`, then upload of `site/`.
  A failing check blocks the deployment. A slide joins the site as soon as its `slides/<id>/dist/<id>.html` is committed
  (its id must be in `order` of `deck/deck-data.js`); slides without a built file are skipped.
- **Redeploy without a commit**: `npm run deploy` (= `gh workflow run pages.yml --ref main`).
- **Check the published site**: `npm run check:live` (certificate, every file 200 with its content type and the same bytes
  as the local `site/`, robots, deck walk, no console error, no external request). Run `npm run build` on the same commit first.
- **Roll back**: `git revert <commit> && git push`, or re-run the last good run: `gh run list --workflow pages.yml` then `gh run rerun <id>`.
- **Take it offline**: tell the k8s/DNS operator BEFORE deleting the Pages site, so that the `CNAME` record is removed first and
  never left pointing at an unclaimed GitHub Pages name; then `gh api -X DELETE repos/rhanka/dev-mtl-keynote-2026/pages`.
- Several pushes in a row: the run in progress finishes, then only the newest waiting run is kept, so the latest commit
  always ends deployed (about 5 minutes per run, most of it the deck walk). A cancelled run in the list is expected;
  a failed one means the previous version stays live.
- **Local**: `npm ci && npx playwright-core install --only-shell chromium`, or point `PLAYWRIGHT_CORE` to an existing install.
- **Variant of a slide**: set `file: 'slides/usine-qa.html'` on the slide in `deck/deck-data.js`; the build then ships
  `slides/usine/dist/usine-qa.html` instead of `usine.html`.

GitHub Pages serves no custom response header, so the policy lives in the pages: `robots.txt` (`Disallow: /`), a
`noindex` meta and a CSP meta (inline scripts and same-origin iframes allowed, no external origin) in every HTML file.
Every file is cached 10 minutes (`max-age=600`, fixed by the host); `index.html` references `deck-data.js` by content hash.
The site is public: anyone with the link can read the deck and the slides, not the repository.
