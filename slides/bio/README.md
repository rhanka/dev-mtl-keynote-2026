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
| 1 | `tower` | 60 s | fixed stage; each period drops a box on the stack at the right; symbolic stacks of commit boxes, as wide as the crates, pile on top (2017–2021, 2022–2024, then 2025–2026) |
| 2 | `walk` | 75 s | he walks from period to period pulling a cart; the stack rides on the cart |
| 3 | `ledger` | 45 s | one line per period on the left, a small theatre on the right; one column per year 2017–2025, then one per month of 2026 |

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
data/story.json        periods, seconds per period for each staging, commits per box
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
  Tower and road show symbolic stacks, without any number: one box = `commitsPerBox` commits everywhere (200), a stack
  holds round(commits / 200) boxes and fills rows of `boxesPerRow` boxes (per staging in `data/story.json`), as wide as
  the crates. Three stacks: 2017–2021 as one stack on the 2016 crate (49 boxes), 2022–2024 as one stack on the 2022
  crate (15 boxes), both without intermediate dates; 2025 then 2026 as one continuous stack on the 2025 crate (18 + 186
  boxes), fed month by month at a constant time per month, so the boxes fall faster and faster. Marks beside it:
  "2026" where its first box lands, then the month names (no package count, no commit count). Years before 2026 come
  from `contrib.json` (GitHub), the months of 2026 from `data/raw/commits.json` (git); the two sources are rounded
  separately, never summed. The ledger keeps its exact columns and values (`ledgerCommitsPerBox`, one column per year
  and per month of 2026, "+N" packages). `GOOD` in `tools/build.mjs` lists the years behind the phrase
  "about 3,000 commits a year" (`v25.code` in `data/terms.json`); their mean is shown next to it.
- **Open-source project tags** (name only, no count, all the same size, smaller than a crate): the `pub.*` terms and
  `o.pubs` in `src/scenes.js`: Transcriber (2002), matchID, HistoVec, Judilibre (2016), Sentropic, Engram, h2a, Canevas
  (the design system) on the 2025 crate.

## Status of what is shown

Dates of his life are his own statements. Outside facts were checked on 2026-11-22 (table in `decisions-bio.md`).
The only other real person shown is Cédric L'Homme (drawn body, his public organizer photo as a round head, name tag). No banned word, no birth date,
no contact detail, nothing from any client repository (private repositories are excluded from every count).
