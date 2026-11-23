# "The factory" — one dynamic 16:9 slide for the /dev/mtl 2026 keynote

One self-contained file: `dist/usine.html` (scripts, styles, font and data inlined, about 1 MB, no network).
It opens by double-click (`file://`) and embeds in an `<iframe>`. It is exactly one slide: it enters at its
first step, walks 15 steps, and tells its host when "next" is pressed past the last step or "prev" before the first.

It echoes one paragraph of the keynote abstract (key `A` shows it, quoted from dev-mtl.ca): one factory, drawn
in ink lines, that morphs through 2022 → late 2025 → late 2026 → 2027, with four industry visions around it.

## Open and drive

- Double-click `dist/usine.html`, or `<iframe src="usine.html">` (`dist/host-demo.html` is a tiny test host).
- Header: the four years, clickable at any time. With a vision selected, a year shows that vision at that year.
- Four cards around the drawing (from late 2025 on): small businesses, startups, service companies,
  manufacturers. Click one to morph to it, click another to morph across, click the active one to go back.
- Default walk: 2022 → late 2025 → late 2026 → small businesses → startups → services 2026 → services 2027
  (semantic graph) → manufacturers 2026 → aero assembly manual 3D → 2D → assisted → 2027 → micro-businesses 2027
  → the line breaks (A2UI, ui://) → two segments. Change it in one line: `USINE_SEQUENCE` at the end of `src/terms.js`.

| Input | Action |
|---|---|
| `→` `↓` `PageDown` `Space`, click or tap on the drawing | next step |
| `←` `↑` `PageUp` `Backspace` | previous step |
| swipe left / right | next / previous |
| `Home` / `End` | first / last step |
| `1` `2` `3` `4` | 2022, late 2025, late 2026, 2027 |
| `5` `6` `7` `8` | small businesses, startups, services, manufacturers (again = back to the generic factory) |
| `9` | final image (two segments) |
| `M` | next sub-view of a group (3D / 2D / assisted; convergence / break / two segments) |
| click a keyword (pill or underlined label) | detail panel: definition, quote, talks of the day it echoes, sources |
| `I`, or click the headline | "about this view": status (speaker's view / sourced / projection) and sources |
| `A` | the abstract paragraph, keywords highlighted |
| `L` | EN / FR |
| `Esc` | close the panel |
| click a station label (variant qa, 2026 and later) | the window of its talks of the day; a second click goes on to the detail panel |
| `T` | replay the pass over the stations with talks, or stop it |
| `P` or `?fps=1` | fps and renderer |

URL options: `#view=svc27`, `#step=3`, `#view=seg&lang=fr`; `?renderer=2d` forces the non-WebGL renderer;
`?motion=reduce` forces reduced motion (the OS setting is honored anyway); `?talks=0` turns the self-running pass over the
stations off, `?talks=loop` repeats it.

View ids: `y22 y25 y26 y27 brk seg`, `small25 small26 small27`, `startup25 startup26 startup27`,
`svc25 svc26 svc27`, `mfg25 mfg26 mfg27 mfg27b mfg27c`.

## Host API (postMessage) — same contract as `slides/journee`

Host → slide (`iframe.contentWindow.postMessage(msg, '*')`):

```js
{ slide: 'usine', type: 'next' }                    // or 'prev'
{ slide: 'usine', type: 'goto', view: 'svc27' }     // or step: 0..14
{ slide: 'usine', type: 'enter', from: 'start' }    // reset to the first step ('end': last step), no animation
{ slide: 'usine', type: 'lang', lang: 'fr' }
{ slide: 'usine', type: 'pause' }                   // or 'resume'; 'state' asks for a state message
{ slide: 'usine', type: 'station', id: 'cicd', view: 'y26' }   // variant qa: light a station and show its talks ('' = none)
```

Slide → host (`window.parent`), every message carries `source: 'slide', slide: 'usine'`:

```js
{ type: 'ready', views: [...], sequence: [...], view, step, steps, year, vision, lang }
{ type: 'state', view, step, steps, year, vision, lang, leaving }   // step is -1 outside the walk
{ type: 'edge', direction: 'next' }   // next on the last step: go to the next slide
{ type: 'edge', direction: 'prev' }   // prev on the first step
```

Leaving: on `next` past the last step the slide posts `edge` at once and plays a 1.4 s exit (labels fade,
the camera pulls back, the drawing shrinks and fades to white; only the header stays), so that the cut to
the next file is white under the same header. `prev` during the exit comes back to the last step.

Inside the page: `window.UsineSlide` (`go(view)`, `next()`, `prev()`, `goYear(22|25|26|27)`, `goVision(id)`,
`setLang()`, `openPanel()`, `pause()`, `resume()`, `state()`, `stats()`, `dispose()`; in the variant also `station(id)`,
`stations()`, `talks()`, `playStations()`).

## Rendering

WebGL through three.js r170 (inlined). Everything is ink line on white: each stroke is a screen-space quad
(building outlines about 4.6 px at 1920 wide, machines and people 2.5 to 3 px, inner detail 1.5 to 2 px, slightly
irregular like a hand drawing), drawn over white faces that hide what is behind (no transparency, no shadows,
no textures). One accent ink (#e87432, the same in the drawing and in the labels) marks the human who decides.
Labels are attached to points of the drawing and follow them, so leader lines stay short.
Every part and the camera chase their target from wherever they are, so any click during a transition is safe.
Rendering stops when the page or the iframe is hidden. Without WebGL (`?renderer=2d` to test) the same
drawing is rendered on a 2D canvas, on demand, without idle motion. `prefers-reduced-motion`: views switch
without animation and nothing moves at rest.

## Layout of this folder

```
src/terms.js     every word shown on stage, with its alternatives (decisions D1..D12) and the walk
src/content.js   keywords -> concepts of the day (EXTRACTED / INFERRED), panel texts, source list with status
src/views.js     per view: headline, labels (stage px) and what they point at
src/scene.js     the drawings (parts) and where each one stands in each view
src/engine.js    line renderer, tweening, camera, Canvas2D fallback
src/main.js      stage, header, cards, labels, panel, keys, host API
src/usine.css    header rules copied from slides/journee/src/shell/shell.css + this slide
data/            copies: speakers-2026.json, daymap.source.json, keynote.json (talk -> concept links);
                 talks-y26.json: stations of the 2026 factory -> talks of the day (owner-validated, source of truth)
assets/          dev/mtl logo, Inter Variable, three.module.min.js (copies of slides/journee/assets);
                 faces/: 96 px copies of the mapped speakers' photos (ffmpeg -i ../journee/assets/faces/<slug>.jpg
                 -vf scale=96:96:flags=lanczos -q:v 6 -map_metadata -1 assets/faces/<slug>.jpg)
tools/build.mjs  node tools/build.mjs  -> dist/usine.html, dist/host-demo.html (fails on unknown concept,
                 concept without keyword, quote absent from the abstract, banned word, external reference)
tools/shots.mjs  node tools/shots.mjs views|mid|sizes|iframe|leave|stress|fps  (drives a running Chrome over CDP;
                 `views` also reports labels that overlap each other, the title or the cards)
tools/gpu-shell.sh  runs those modes in a throwaway headless Chrome with the hardware GPU (fps measurement)
decisions-vocabulaire.md   vocabulary decisions (French)
shots/           screenshots taken during verification
```

## Variant "qa" (proposed, not the default)

`node tools/build.mjs` builds the default slide (`dist/usine.html`), unchanged.
`node tools/build.mjs --variant qa` builds `dist/usine-qa.html`: same slide id, views and API, plus the code in
`src/variants/qa.js` and `src/variants/qa.css`. Nothing else differs.

What the variant changes: a readability pass on the late-2026 factory (lighter harness rail, server cabinet out of
the loop, agents on the visible side of the belt only, dial and identity board moved clear, dock without roof,
graph on the wall thinner and lighter, labels re-placed so that no leader crosses another), small fixes on the
semantic graph and the assembly sheet, and French as the starting language (the URL `#lang=en` or the host's
`lang` message still switch).

In the variant the harness is no longer a rail: it is the same open instruction manual (same ribbon) on a stand
beside each agent, with the master copy and a pen on the design table (from late 2025; none in 2022). GraphRAG is no
longer a drawing on the wall: it is a glass plate floating above the factory, with the outline of the floor, in which
every station is a node at its own place (square = human, circle = agent, diamond = gate, double circle = system;
plain edge = flow, dashed = context, feedback or escalation; the loop of the graph is the loop of the belt). One dashed
link at a time runs from a station to its node; with reduced motion one fixed link is drawn (design table). The plate
follows the factory in 2027; the two-segment view keeps the manuals and has no graph. Two more one-line settings at
the top of `qa.js`, with URL overrides for comparison: `manual` (`stations` | `big`, `?manual=big`) and `graph`
(`plate` | `wall` | `floor`, `?graph=wall`, `?graph=floor`).

One-line option inside the variant, off: `shipNextToRamp` at the top of `src/variants/qa.js` (the shipping dock
stands at the end of the CI/CD ramp). `?ship=1` turns it on for one page load, for comparison.

### Stations and the talks of the day (variant only)

`data/talks-y26.json` maps the stations of the late-2026 factory to the talks of the day (speaker slugs of dev-mtl.ca).
The variant draws two more stations for it: "In production" (a console and three supervision screens after the end of the
CI/CD ramp) and "Cyber" (a guard booth with a shield and a barrier across the entrance, beside the inputs pipe). The build
inlines the talks (`USINE_DATA.stations`) and one 96 px photo per speaker (`USINE_DATA.faces`), and fails on an unknown
speaker, on a missing photo or when two speakers of one row are not the same talk.

A station with talks lights up (its strokes, its label and its leader in the accent ink) and a small window lists its
talks: round photo, name, time, title as published, three rows at most. The window is placed by a search over the stage:
never over the station or its label, then as little as possible over the cards, the headline and the other labels, as
close to the label as that allows; an accent line ties it to the label. Three ways in:

- the narration: the presenter's cues send `{ type: 'station', id, view }` at the sentence that names the station
  (`presenter/script.json`, chapters usine/y26, startup26, svc26, seg); from the first message on a view the self-running
  pass is off there;
- a self-running pass otherwise: 1.3 s after the view is there (2.6 s after a transition), once through the stations in
  the order of the work, 3.9 to 5.7 s each (by number of rows), then nothing moves; `T` replays it. Not with reduced motion
  (a click and the narration still work, without fade), not while the slide is hidden or paused;
- a click on the label: the window stays until the next click; a second click on the same label opens the detail panel.

Where: the late-2026 factory (ten stations with talks: inputs, cyber, intent, harness, GraphRAG, agent evaluation, FinOps,
govern, CI/CD, in production) and a later view only where the same station is named on the drawing: startups 2026 (harness,
agent evaluation), services 2026 (human decision), two segments (harness). Nothing in 2022 and late 2025, nothing on the
view of the break (A2UI, ui://), nothing for the MCP gateway, the non-human identities and the production loop (no talk
mapped). The table is `USINE_STATIONS` at the end of `src/variants/qa.js`.

`node tools/qa-shots.mjs` writes the before / after images in `avant-apres/` and checks every view, French first:
label overlaps and crossing leaders at 1920 and 1280, random navigation.
