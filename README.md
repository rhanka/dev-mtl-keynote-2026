# /dev/mtl 2026 opening keynote

Static, offline-capable presentation. Every slide is one self-contained HTML file; the deck player chains them.

- `slides/<id>/` sources, build (`node tools/build.mjs`) and built file `dist/<id>.html` of each slide
- `deck/` the player: `deck-data.js` holds the running order
- `tools/build-site.mjs` builds `site/` (needs `playwright-core` and a Chromium, see the `PLAYWRIGHT_CORE` and `CHROMIUM` variables)
- `tools/harden-site.mjs` adds the noindex and Content-Security-Policy metas to every page of `site/`
- `tools/check-deck.mjs` end-to-end check of the player over http and file://, or of the published site with `--base <url>`
- `review/` local review server: comments anchored on slide elements, text editing (see "Review" below)
- `research/`, `engram/` sources and speaker data; `artifact/` earlier 3D film and factory

## Header, transitions, automatic run

- **One header for the whole deck**, drawn by the player (`deck/deck.js`, `deck/deck.css`): the sections in the current running
  order (names in `deck/deck-data.js`: `nav`, `short`, fr / en); the open one unfolds into the entries of its slide's own header
  (read at build time into `deck-catalog.js`); entries outside the running order sit in an "Explorer" menu. A menu section can span two slides
  (`section` on a slide or `sections: { view: id }` in `deck-data.js`): "Qui je suis" = the opening's last view + the bio years;
  a first entry named like its section is the section title itself. Right side: the
  controls of the slide on screen (bio: play, sound, papers, animation), previous / play-pause / next, FR / EN. The line under
  the header is the progress through the talk.
- `deck/bridge.js` is inlined by the build at the end of every published slide: when the deck asks, it hides the slide's own
  header (its 100 px stay reserved), reports the header entries and controls, clicks them on request, forwards the keys the
  deck owns (O, L, K, Space while playing, Ctrl+Shift+X) and presses made inside the slide. A slide opened alone is unchanged.
- **Transitions**: one format, the ink line (x 70 → 1850, y 600): the outgoing slide folds onto it, the section name is written
  on it, the incoming slide unfolds (1.04 s; pressing again skips; a cut with reduced motion). Neighbours that share a picture
  (`exit` of one = `entry` of the next in `deck-data.js`) hand over by themselves on "next". `#slow=4` plays transitions slower.
- **Automatic run**: `presenter/` is built into `site/presenter` without any audio (`PRESENTER=0 npm run build` leaves it out).
  The talk starts by itself (not with reduced motion, not on a phone, not with `#auto=0`); Space or the header button pauses;
  subtitles, text and avatar exist only while playing, the slide is at full size otherwise and the header never moves.
- **Pause without the presenter** (site built with `PRESENTER=0`): the orange button of the header, or Space. Nothing moves by
  itself any more, a click on the stage does nothing, previous / next (buttons, arrows, clicker) step one chapter at a time,
  and it lasts across slides until play is pressed. The bio then plays one period per "next" and stops (its step mode, set
  through `deck/bridge.js` on its page API, `api: 'BioSlide'` in `deck-data.js`); its own play button is the deck's.
- Page API for hosted modules: `Deck.state()`, `.items()`, `.next()`, `.prev()`, `.go(slide, view, step)`, `.on(fn)`
  (events `nav` with `by: 'user' | 'api' | 'slide'`, `transition`, `pointer`, `order`, `lang`), `.transitionMs(from, to)`.

## Change the running order

Press `O` (or "Organiser", bottom right). Drag a chapter, or a whole slide by its title; untick to skip.
The order is kept in the browser. "Copier le lien" gives a link that carries it; "Exporter" downloads `deck-data.js`:
replace `deck/deck-data.js` with it and publish to make it the default for everyone.

## Review: comment on a slide, edit a text (local)

`npm run review` (comments) or `npm run review:edit` (comments + text editing), then open http://127.0.0.1:8790/ .
The first run installs `review/`'s own dependencies and builds `site/` if it is missing. Loopback only; `PORT` changes the port.

- Two icon buttons in the deck header, left of the language switch (speech bubble, pencil): they take 46 px of the
  1920 px header, so the sections keep their density; the mode on shows its name in a bar at the bottom.
- **Commenter** (bubble, or `C`): the deck pauses; click any element of the slide, or drag a rectangle (a click on
  the picture itself, canvas or background, makes a small box around the point), write, `Ctrl+Enter`. Markers come back on
  that view at every visit; the panel on the right lists the threads of the view (reply, edit, delete, close / reopen),
  "Tous les commentaires" lists the threads of the whole deck and jumps to them. Arrows and the header still navigate.
- **Éditer** (pencil, or `E`; only with `EDIT=1`, never with the presenter): click a text; the panel shows the source string(s) it
  comes from (`slides/<id>/data/*.json` or a string literal of `slides/<id>/src/**/*.js`), or search one; change it, look
  at the exact source line before / after, confirm. Only then the file is written (that string only), the slide rebuilt
  (`tools/build.mjs`, plus `--variant <x>` when the deck ships a variant) and reloaded on the same view. A build that fails
  restores the file. The result is a plain `git diff` to review and commit. The labels of the deck header come from the site
  catalog: `npm run build` refreshes them.
- UI in French or English, following the deck's language switch. `Esc` or "Quitter" leaves the mode (the deck stays paused).
- Check: with `npm run review:edit` running, `PLAYWRIGHT_CORE=<path> node review/e2e.mjs` (headless; screenshots in `review/shots/`).

How it is made:

- `review/server.mjs` serves `site/` and injects the review script into `index.html` on the fly; slides are served from
  `slides/<id>/dist/`. Nothing in `deck/`, `tools/` or `site/` knows about it: the published site holds no byte of it.
- Contract: `@sentropic/comments` 0.3.3 (npm). A thread is a set of `Comment` rows anchored on
  `CommentTarget { kind: 'artifact', id: '<slide>:<view>', sectionKey }`, state `open | closed`. The HTTP API under
  `/__review/api` is the package's own `createArtifactCommentsRouter` (`@sentropic/comments/artifact-hono`).
- Storage: `review/file-store.mjs`, a `CommentStore` writing `review/comments/<slide>.json`:
  `{ version, contract, comments: Comment[], threads: [...] }`. `comments` is the data; `threads` is a readable digest
  (view, state, decoded anchor, messages) rewritten at every change and never read back. Files can be read, edited and committed.
- Anchor: `sectionKey` is the design system's `a1:` anchor (`@sentropic/design-system-review-core`): a `region`
  (rectangle in fractions of the 1920 x 1080 stage) or an `element` (`sel` + `aid`). The `aid` written by the deck is
  `<text> | <tag> | <x>,<y>,<w>,<h> | <selector>` (box in stage px; selector from ids, data attributes and classes): the
  element is found again by selector, then by path, then by text, else the marker goes back to the stored box (`review/src/anchors.js`).
- UI: the review kit of `@sentropic/design-system-svelte` 0.45.0 (`CommentLayer`, `ThreadPanel`, `CommentThread`,
  `CommentComposer`, `CommentPin`, `OrphanList`, `CommentAuthorship`), bundled by `review/build.mjs` (esbuild + Svelte)
  into `review/dist/review.js` at server start. Deck glue in `review/src/`: picking inside the slide frame (`picker.js`),
  the `CommentsAdapter` over HTTP (`http-adapter.js`), French labels (`i18n.js`), edit panel.
- Remote use (step 2, not done): replace `FileCommentStore` and the two local ports (`tenant`, `authz`) given to the
  router in `review/server.mjs`, and point `http-adapter.js` at the hosted API. The deck-wide list (`/deck/threads`) and
  the edit routes are local additions.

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
