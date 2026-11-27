# "The day" — one dynamic 16:9 slide for the /dev/mtl 2026 keynote

One self-contained file: `dist/journee.html` (scripts, styles, font, photos and data inlined, about 1.5 MB).
It opens by double-click (`file://`), needs no network, and embeds in an `<iframe>`.
However much it holds, it is exactly one slide: it enters at its first state, runs five steps, and tells
its host when "next" is pressed past the last step or "prev" before the first.

## Open and drive

- Double-click `dist/journee.html`, or `<iframe src="journee.html">` in a deck (`dist/host-demo.html` is a tiny test host).
- Pre-wired sequence (5 steps): **Timeline** (dated key texts 1994 → 2026 on an axis, two measured series below)
  → **Concepts** (the paper cards tighten into the 16 concept cards) → **Graph** (cards fly into the unfolded graph)
  → **Talks** (navy cards with faces) → **Agenda**.
- Deck order: bio → usine → journee. The usine slide ends on a white stage with the same header and one ink
  line (x 70 → 1850, y 600, `#0b0d32`, 3.4 px): that line is the timeline axis of this slide's first step.
- Header: free access to eleven states: Timeline, Concepts, Graph, Founding articles, Field studies, People, Bios,
  LinkedIn, Companies, Talks, Agenda. `EN | FR` switch on the right (default EN).

| Input | Action |
|---|---|
| `→` `↓` `PageDown` `Space`, click on the empty background | next step |
| `←` `↑` `PageUp` `Backspace` | previous step |
| `Home` / `End` | first / last step |
| `1`…`9`, `0` | the first ten header states, in order (Agenda: `End`) |
| click on an object | detail panel with every link; in the graph it also folds / unfolds that node |
| `F` (graph) | fold all / unfold all |
| hover, keyboard focus (`Tab` on the stage, `Enter` to open) or tap on a face | navy overlay and dev/mtl bio next to the face |
| wheel, pinch, `+` `-` | zoom; drag the background to pan; drag a graph node to move it |
| double-click on the background, `Esc` | reset the view; `Esc` first closes the panel |
| `L` | language |
| `P` or `?fps=1` | fps overlay |

URL options: `#view=people`, `#step=2`, `#view=agenda&lang=fr`; `?renderer=2d` forces the non-WebGL
renderer; `?motion=reduce` forces reduced motion (the OS setting is honored anyway).

## Host API (postMessage)

Host → slide (`iframe.contentWindow.postMessage(msg, '*')`):

```js
{ slide: 'journee', type: 'next' }            // or 'prev'
{ slide: 'journee', type: 'goto', view: 'people' }   // or step: 0..4
{ slide: 'journee', type: 'enter', from: 'start' }   // reset to the first step ('end': last step), no animation
{ slide: 'journee', type: 'lang', lang: 'fr' }
{ slide: 'journee', type: 'pause' }           // or 'resume'; 'state' asks for a state message
```

Slide → host (`window.parent`), every message carries `source: 'slide', slide: 'journee'`:

```js
{ type: 'ready', views: [...], sequence: [...], view, step, steps }
{ type: 'state', view, step, steps }          // after every change; step is -1 outside the sequence
{ type: 'edge', direction: 'next' }           // next pressed on the last step: the host should go to its next slide
{ type: 'edge', direction: 'prev' }           // prev pressed on the first step
```

Inside the page: `window.JourneeSlide` (`go(view)`, `next()`, `prev()`, `setLang()`, `pause()`, `resume()`,
`dispose()`, `stats()`). Rendering stops when the document or the iframe is hidden and nothing is drawn while idle
(except a slow camera sway on a hardware GPU in the Concepts and Graph states).

## Layout of this folder

```
data/           plain JSON, edit and rebuild
  speakers-2026.json    copy of the dev-mtl.ca speaker data (one banned word replaced by "[…]")
  daymap.source.json    copy: 16 concepts, facts, talk → concept links
  timeline.json         31 dated key texts (1994 → 2026) with concept mapping, and the two measured series
                        (Epoch notable models per year; METR 50% time horizon) with source, cut-off and bias
  facts-en.json         English wording of the facts of daymap.source.json
  keynote.json          the keynote treated as a talk, with its concept links (quotes from the abstract)
  references.json       per concept: founding articles and field studies, with status
  orgs.json             companies / communities and who is tied to them, with the basis
  linkedin.json         LinkedIn layer, one entry per speaker (complete it here)
  end-links.json        footer band of the Agenda view (last chapter of both scenarios): link to dev-mtl.ca, and the link to the
                        GitHub repository behind `showRepoLink` (false while the repository is private)
assets/         faces (360 px JPEG), Inter Variable (latin), dev/mtl logo (SVG), three.module.min.js (r170)
src/shell/      slide-agnostic shell: stage, header, navigation, camera, renderers, panel, host API
src/journee/    this slide: skins (canvas drawings), layouts per view, panel content, wiring
tools/build.mjs builds dist/journee.html            →  node tools/build.mjs
tools/shots.mjs verification driver (screenshots, overlap check, fps); needs a playwright-core somewhere
tools/li-*.mjs  LinkedIn readers through an already running Chrome (see "LinkedIn" below)
shots/          screenshots taken during verification
dist/           journee.html (the deliverable), host-demo.html (iframe test)
```

A second slide reuses `src/shell/` unchanged and supplies its own `views`, `sequence`, sprites, skins and layouts
to `SlideShell.create({...})`.

## Timeline step: what is measured and what is not

- The cards are a selection of key texts; their density on the axis is not a measurement (the slide says so).
- The axis has two time scales with a visible break at 2022 (1994–2022 compressed, 2022–2026 expanded ×4.9).
- Bars: models listed as "notable" by Epoch AI per calendar year (CSV fetched 2026-11-21, latest entry 2026-11-10;
  2026 is an undercount). Twelve months to 21 Nov: 93, 110, 104, 110, 118: no acceleration in the number of releases.
- Line: METR 50% time horizon of the best public model at its release date, log scale (TH1.1 results file, latest
  model 2026-04-07). Doubling time per twelve-month window: 218, 150, 114 days, then 63 days over a partial window
  that lies above the 16 h limit METR treats as fragile (METR's combined-suite figure, 20 Nov 2026: about 3.6 months).
- Click the chart for the definition, source, cut-off and bias of each series.

## Sources and status labels

- Text from dev-mtl.ca (bios, abstracts) is shown in its original language as a quotation with its link.
- References: `verified` (page opened and read on the date in `references.json`), `secondary` (not readable
  directly, see the note on each entry), `not found`.
- LinkedIn: `read`, `secondary`, `not covered`. Summaries are written for the slide (not quotations) and dated.
  Photos shown are the dev/mtl speaker photos, labelled as such.
- Header look, colors and logo come from dev-mtl.ca (CSS `main-*.css` and the header component of its bundle):
  navy `#01055e`, dark `#0b0d32`, light `#2f338c`, orange `#ff9b62` / `#e87432`, text gray `#374151`,
  shadow `shadow-md`, `Inter Variable`.

## LinkedIn

`data/linkedin.json` is the only place to edit. Fields per speaker: `url`, `status`, `headline`, `role`,
`summary_en`, `summary_fr`, `readAt`, `source`, `photo`. Keep it to public professional information.
