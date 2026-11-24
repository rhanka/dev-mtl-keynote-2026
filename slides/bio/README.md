# "My bio": one animated 16:9 slide for the /dev/mtl 2026 keynote

One self-contained file: `dist/bio.html` (scripts, styles, font, book cover and data inlined, about 1.1 MB).
It opens by double-click (`file://`), needs no network, and embeds in an `<iframe>`. It is exactly one slide:
it enters paused on the book, and tells its host when "next" is pressed at the end or "prev" at the start.
Rendering is real-time WebGL (three.js, one dynamic triangle buffer, flat colors, hand-drawn strokes that "boil");
a Canvas2D fallback draws the same scene when WebGL is missing.

It holds three stagings of the same story (switch `1 2 3` in the header, or `V`). One file rather than three,
so that the deck has one slide to load, the header and the keys stay identical, and the choice can be changed
on stage:

| # | id | Duration | Idea |
|---|---|---|---|
| 1 | `tower` | 60 s | fixed stage; each period drops a box on the stack at the right; symbolic stacks of boxes, as wide as the crates, pile on top (2017–2021, 2022–2024, then 2025–2026); one box = one year of his production before AI |
| 2 | `walk` | 75 s | he walks from period to period pulling a cart; the stack rides on the cart |
| 3 | `ledger` | 45 s | one line per period on the left, a small theatre on the right; exact columns of the same boxes (one box = one year of his production before AI): one per year 2017–2025, then one per month of 2026 |

## Open and drive

| Input | Action |
|---|---|
| `Space`, play button | play / pause (at the end: restart) |
| `→` `↓` `PageDown` `Enter`, click or tap on the scene, swipe left | next: starts playing when paused; skips to the next period when playing; past the end tells the host |
| `←` `↑` `PageUp` `Backspace`, swipe right | start of the current period, then previous period; before the start tells the host |
| `1`…`7`, the years in the header | jump to 1994, 2002, 2008, 2016, 2022, 2025, 2026 (smooth fast scrub, can be interrupted) |
| `Home` / `End`, logo, "My bio" | first frame (the book) / last frame (hand-over to the factory slide) |
| bottom bar | click or drag to scrub |
| `H` | step mode: playback pauses by itself at the end of each period (he talks, then presses next) |
| `M`, speaker button | music on / off (off by default) |
| `K`, page button | key papers of the current era, with links (off by default); `Esc` closes |
| `V`, `1 2 3` switch | staging |
| `L` | language |
| `P` or `?fps=1` | fps overlay with the renderer name |

URL options: `#anim=walk&seg=2016&lang=fr&hold=1`, `#t=12.5`; `?renderer=2d` forces the Canvas2D renderer;
`?motion=reduce` forces reduced motion (the OS setting is honored anyway: no line boil, no idle motion, jumps cut).

## Host API (postMessage), same contract as `slides/journee`

Host → slide: `{ slide: 'bio', type }` with `next`, `prev`, `goto` (`view: '2016'` or `step: 0..6`),
`enter` (`from: 'start' | 'end'`, paused), `lang` (`lang`), `anim` (`anim`), `play`, `pause`, `resume`, `state`.
`sequence` (`views: ['2016', '1994', '2026']`) replaces the walk at runtime: any subset, any order, empty = default.
Playback then plays only these periods in this order (each one up to its settled frame, then a smooth cut to the
next); next / prev / `enter` / `edge` follow that order. Send `anim` before `enter` to choose the staging.
The picture stays a function of the timeline: the stack shows what is accumulated at that date, whatever the order.

Slide → host, every message carries `source: 'slide', slide: 'bio'`:
`ready { labels: { id: { en, fr } }, views, sequence, view, step, steps, anims, anim, renderer }`,
`state { view, step, steps, sequence, anim, t, playing }` (period change, play / pause, arrival of a jump; `step` is the
position in the current sequence, -1 outside it),
`edge { direction: 'next' | 'prev' }`.

Inside the page: `window.BioSlide` (`next`, `prev`, `seek(i)`, `scrubTo(t)`, `play`, `pause`, `setAnim`, `setLang`,
`setSound`, `setPapers`, `setHold`, `state()`, `stats()`). Rendering and audio stop when the page or iframe is hidden.

## Folder

```
data/terms.json        every word on screen, en + fr
data/story.json        periods, seconds per period for each staging, boxes per row
data/productivity.json the production index behind the stacks (per year, per month, fit, effort equivalent)
data/config.json       owner switches: spark (bulb | heart), cover image slot, audio slot, bpm, papers
data/achievements.json the four achievements: owner figure, measured figure, method
data/timeline.json     copy of slides/journee/data/timeline.json (re-copied at each build)
data/collect.mjs       recomputes the 2025–2026 figures (method in its header) → data/raw/*.json
data/raw/              commits.json, sloc.json, npm.json: aggregates and public names only
data/figures.json      what the slide shows, derived from data/raw at build
assets/                Inter Variable (latin), dev/mtl logo, three.module.min.js (r170), haykin-1994-cover.jpg, face reference
src/gfx.js             immediate-mode renderer (WebGL + Canvas2D)     src/art.js   character and props
src/scenes.js          the seven vignettes and the three stagings      src/main.js  shell, playhead, input, audio, host API
tools/build.mjs        → node tools/build.mjs        tools/shots.mjs, iframe-check.mjs, gpu-fps.mjs: verification
tools/productivity.mjs recomputes data/productivity.json (gh + git clones in a cache directory outside the repository)
```

## Things the owner can change without touching code

- **Spark**: `config.json` → `"spark": "bulb"` or `"heart"`.
- **Book image**: `config.json` → `"cover"`: path of any image in `assets/` (a photo of his own copy), or `null`
  for the drawn cover. The default is the Internet Archive scan of the 1994 first edition (1291×1918 px),
  https://archive.org/details/neuralnetworksco00hayk ; the cover belongs to its publisher, credited in the papers panel.
- **Colleague's face** (2002 scene): `config.json` → `"colleaguePhoto"`: a square portrait in `assets/` shown as a round
  head, or `null` for the drawn faceless figure. Default: Cédric L'Homme's public organizer photo from dev-mtl.ca.
- **Music**: the built-in score is original (WebAudio, 120 bpm, generated live, nothing sampled). To use his own
  file: put it in `assets/`, set `audio.file`; the file position is `animation time − startAt + beatOffset`.
  Only a file he has the rights to: the talk is recorded for YouTube.
- **Figures**: `node data/collect.mjs` (SLOC, npm), `node data/collect.mjs contrib` (the commit series: GitHub
  contributions, public repositories, per month since 2017 → `data/raw/contrib.json`), then `node tools/build.mjs`.
  These files feed the counters "lines of code", "npm packages", "npm downloads" and the "+N" packages of the ledger
  (public repositories and the npm registry). No commit count is shown any more: the first counter, the bars of the
  2025 view and the columns of the ledger are in units of the production index (next item).
- **Production index (the stacks of tower and road)**: `PROD_CACHE=/some/scratch/dir node tools/productivity.mjs`
  (steps `list`, `clone`, `scan`, `derive`; Node, git and an authenticated `gh`; about 1.6 GB of bare clones in the
  cache directory, a few minutes), then `node tools/build.mjs`. Method, in the header of the tool and in
  `decisions-bio.md` §4 bis:
  - index of a year = geometric mean of (commits ÷ baseline) and (surviving lines ÷ baseline), baseline = yearly mean
    2017–2024 (1,065 commits and 9,836 surviving lines a year). 1 = one year of his production before AI;
  - commits: default branches, de-duplicated by SHA; surviving lines: non-blank lines of today's default branch HEAD
    attributed by `git blame --line-porcelain -w -M -C` to the year they were written (code and Markdown; no
    dependencies, build outputs, vendored libraries, generated files, lockfiles, snapshots, data files);
  - author = him, or a coding agent identity in a repository he owns ("agents included"); plain automation is not counted;
  - repositories: 114 measured (106 public, 8 private non-client; names of private repositories are never stored).
    Client repositories are never opened. `scopeShown` in `data/productivity.json` picks `all` or `public`
    (2026: 127 or 125 boxes).
  The 2025 view speaks in the same unit (`v25.code`: "My pace before AI: 1 = one year of output"): one bar per year
  2017–2025, a dashed line at 1, "×5" on 2025; under it `v25.src`, "2017–2024 average · source: git, all my code outside
  client work" (the scope of the index: public and private non-client repositories; no private name anywhere).
  The first counter of the 2025 and 2026 views is the index of the year so far ("pre-AI years, in 2026"): in tower and
  road it follows the boxes of the stack, in the ledger the real months. The ledger draws the index in exact columns:
  the yearly index 2017–2025 (value under the column), then the months of 2026, where the index of the year is shared
  between the months in proportion to their monthly index (value above the column; the months add up to the year).
  The stacks show no number: one box = one unit of the index. 2017–2021 as one stack on the 2016 crate (6 boxes),
  2022–2024 as one stack on the 2022 crate (1 box), then 2025 (5 boxes) and 2026 (127 boxes) as one continuous stack on
  the 2025 crate, rows of `boxesPerRow` boxes (`data/story.json`). The boxes of 2026 do not follow the real monthly
  production: they are spread along the exponential fitted on the monthly index (log-linear least squares, complete
  months Dec 2025 → Oct 2026: doubling time 1.9 months, R² 0.78). Pace of the fall (owner, 23 Nov: the constant
  time per month was too abrupt, 46 boxes a second at the end): a month lasts half an equal share of the window and
  half a share in proportion to its boxes, so the fall goes from about 3 to 26 boxes a second, the peak of the first
  version; the last box lands 8.0 s into the period (`PACE` and `w6` in `src/scenes.js`); the zoom is continuous. The ledger uses the
  same pacing on its real monthly columns (132 boxes, 26 a second at most, last box 8.0 s into the period, before the end of the
  French narration at 8.4 s). Marks beside it: "2026" where its first box lands, then the month names. Legend:
  "▭ = 1 year of my pre-AI output · agents included" (`v26.legend.y`).
  One line of text gives the effort equivalent (`v26.cocomo`), for the real-estate app alone: its 414,675 code lines
  (the "415 kSLOC" of its achievement box) through COCOMO II (post-architecture, nominal: PM = 2.94 × KSLOC^1.0997)
  = 2,224 person-months, shown as "~2 200", an order of magnitude, next to the 30 billed hours (owner statement).
  Figure, source and cross-check (401,215 lines by the blame of the index tool → 2,144) are in
  `data/productivity.json` → `cocomo.realEstateApp`; without a billed-hours value the line drops the hours (`v26.cocomo.nh`).
- **Open-source project tags** (name only, no count, all the same size, smaller than a crate): the `pub.*` terms and
  `o.pubs` in `src/scenes.js`: Transcriber (2002), matchID, HistoVec, Judilibre (2016), Sentropic, Engram, h2a, Canevas
  (the design system) on the 2025 crate.

## Status of what is shown

Dates of his life are his own statements. Outside facts were checked on 2026-11-22 (table in `decisions-bio.md`).
The only other real person shown is Cédric L'Homme (drawn body, his public organizer photo as a round head, name tag). No banned word, no birth date,
no contact detail, nothing from any client repository: client repositories are never opened. Private repositories are excluded from every
count except the production index, which includes 8 private non-client repositories as counts only (no name).
