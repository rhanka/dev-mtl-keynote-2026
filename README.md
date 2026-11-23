# /dev/mtl 2026 opening keynote

Static, offline-capable presentation. Every slide is one self-contained HTML file; the deck player chains them.

- `slides/<id>/` sources, build (`node tools/build.mjs`) and built file `dist/<id>.html` of each slide
- `deck/` the player: `deck-data.js` holds the running order
- `tools/build-site.mjs` builds `site/` (needs `playwright-core` and a Chromium, see the `PLAYWRIGHT_CORE` and `CHROMIUM` variables)
- `tools/harden-site.mjs` adds the noindex and Content-Security-Policy metas to every page of `site/`
- `tools/check-deck.mjs` end-to-end check of the player over http and file://, or of the published site with `--base <url>`
- `review/` the one local server: deck with narration and avatar, voices, comments, text editing (see "Local: one server")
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

## Local: one server

`npm run local` (same as `npm run review:edit`), then open **http://127.0.0.1:8790/** . It is the only local server to
run: one URL, one comment store. `npm run review` is the same without text editing. Loopback only.

What it serves, all at request time on top of `site/` (the same build as the online one, never modified by it):

| | |
|---|---|
| `/` | the full deck: slides from `slides/<id>/dist/`, the presenter with the chosen private narration, the cinematic mode, comments and text editing |
| `/?avatar=<name>` | avatar of the cinematic mode (`Ctrl+Shift+X`): `v1`, `real`, `real-v3`, `toon`, `toon-hoodie`, ... or `none`. The names are the files `presenter/private/avatar/web/avatar-<name>.js`, read at every request: a new file is available at once. Default: the latest realistic one (`real-v3` over `real`) |
| `/?set=v1\|v2\|v3` | the deck with another voice set of the comparator instead of the chosen one |
| `/#voice=en&subs=en` | the presenter's own options (narration language, subtitles, `auto=0`, ...), see `presenter/README.md` |
| `/voix/` (or `/voices/`) | the voice comparator (`presenter/preview-voices/`, built by `presenter/tools/preview-voices.mjs`): every chapter, one player per set |
| `/local/` | every switch above as links, and the comment files |

- **Narration**: `presenter/voice/selected.json` names the set per language (v3 today). The presenter is built with it by
  `presenter/tools/build.mjs --audio private` into `presenter/private/local/` (git-ignored) at start, and again only when
  the script, the presenter sources, the choice or the takes changed (about 40 s). `LOCAL_PRESENTER=0` leaves it out.
- **Single instance**: `review/.server.json` (git-ignored) holds the pid and the URL. A second launch prints the running
  URL and exits; a lock left by a process that is gone is removed. `PORT` moves the server; a port taken by another
  program is an error, never a second copy on the next port.
- **Comments** are stored in `review/comments/<slide>.json` and nowhere else.
- The first run installs `review/`'s own dependencies and builds `site/` if it is missing (`REVIEW_BUILD=1` rebuilds it).
- The recording studio (`presenter/recorder/recorder.mjs`, port 8765) writes takes and is not part of it: start it only to record.

### Comment on a slide, edit a text

One icon in the deck header, right of the language switch (a speech bubble, in the header's own margin: the sections keep
their density). It opens a menu: **Commenter** (`C`), **Modifier un texte** (`E`), the mode that is on ticked, and a
link to `/local/`. Choosing a mode pauses the talk; playing again leaves the mode.

- **Commenter** (bubble, or `C`): the deck pauses; click any element of the slide, or drag a rectangle (a click on
  the picture itself, canvas or background, makes a small box around the point), write, `Ctrl+Enter`. Markers come back on
  that view at every visit; the panel on the right lists the threads of the view (reply, edit, delete, close / reopen),
  "Tous les commentaires" lists the threads of the whole deck and jumps to them. Arrows and the header still navigate.
- **Modifier un texte** (`E`; only with `npm run local` / `EDIT=1`): click a text; the panel shows the source string(s) it
  comes from (`slides/<id>/data/*.json` or a string literal of `slides/<id>/src/**/*.js`), or search one; change it, look
  at the exact source line before / after, confirm. Only then the file is written (that string only), the slide rebuilt
  (`tools/build.mjs`, plus `--variant <x>` when the deck ships a variant) and reloaded on the same view. A build that fails
  restores the file. The result is a plain `git diff` to review and commit. The labels of the deck header come from the site
  catalog: `npm run build` refreshes them.
- UI in French or English, following the deck's language switch. `Esc` or "Quitter" leaves the mode (the deck stays paused).
- Check: with `npm run local` running, `PLAYWRIGHT_CORE=<path> node review/e2e.mjs` (headless; screenshots in `review/shots/`).

How it is made:

- `review/server.mjs` serves `site/` and injects the local modules (presenter, avatar, review script) into `index.html`
  on the fly. Nothing in `deck/`, `tools/` or `site/` knows about it: the published site holds no byte of it.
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
