# "Knowing how to decide" — one dynamic 16:9 slide for the /dev/mtl 2026 keynote

One self-contained file: `dist/decision.html` (scripts, styles, font and data inlined, under 1 MB, no network).
It opens by double-click (`file://`), also works served over HTTP(S), and embeds in an `<iframe>`.
It is exactly one slide: it enters on its first step, walks 5 steps, and tells its host when "next" is pressed
past the last step or "prev" before the first.

Deck order: bio → usine → connaissance → **decision** → delegation → journee.

- Entry frame (agreed with `slides/connaissance`): white stage, header, one ink lemniscate (a = 620 px, centre
  960,600, 3.4 px) with an orange dot (r 9) at its crossing. The slide holds it for 450 ms (`introHoldMs`),
  then the two loops shrink onto the two options A and B.
- Exit frame (agreed with `slides/delegation`): white stage, header, five card outlines and four elbow arrows
  (numbers in `src/scene.js`, `SC.FRAME`): the architecture that becomes a graph on the next slide.

## Open and drive

- Double-click `dist/decision.html`, or `<iframe src="decision.html">` (`dist/host-demo.html` is a tiny test host).
- Walk: **Choosing blind** (in two sequences: first the clip centred nearly full-frame with its subtitles and audio — FR dub in French, original in English — or the drawn gag if it cannot be played; at the end of the clip, or on the first `next` in manual mode, it shrinks and exits and the decision drawing takes the stage: behind A or B, a hidden decision, stacked artefacts, then tossed to the bin)
  → **Decide** (revealed in sequence: first the agent's post-planning WET-2.1 prompt word for word, then the hidden
  product option in orange, then the plain presentation on the right with time / focus / posture below, then the speaker's
  answer B — configurable per environment, which alone makes the decision reversible, plus behavioural IP checks — and
  finally "Hidden, imposed decision" struck out in orange for "Explicit, reversible decision"; `state` carries `sub` 0..4)
  → **In 2026** (the decisions his agents asked him to make in 2026, counted: one big number and a mosaic on
  two axes (Marimekko) showing estimated time of reading and deciding: two columns, form (simple question / decision dossier),
  their width in proportion to estimated time; in each, the nature (design / build / run, unclassified reallocated pro rata),
  same colour in both columns, estimated hours and decision count written in each cell, an orange outline on the largest cell
  of each column; one line for the speaker’s remark on auto mode; the V2 model, range and full table are in the info panel;
  figures read at build time from `data/decisions-2026.json`, a labelled placeholder without it)
  → **Spec & plan** (decision → spec → plan, each validated by the human)
  → **Agents build** (agents appear along the line, a conductor relaunches the one that stalls, and the human
  decision gate stays off as boxes pass through — lighting up in orange only for an irreversible batch or, at the
  end of the line, to confirm in one go the logged reversible decisions). One more view outside the walk: `arch`, the diagram enlarged (key `M`).
- Header: one segment per chapter, clickable at any time. `EN | FR` on the right (default: French).

| Input | Action |
|---|---|
| `→` `↓` `PageDown` `Space`, click or tap on the drawing | next step |
| `←` `↑` `PageUp` `Backspace` | previous step |
| swipe left / right | next / previous |
| `Home` / `End` | first / last step |
| `1` `2` `3` `4` `5` | the five chapters |
| `S`, or the loudspeaker button of the header | first chapter: sound of the clip on / off (on: it restarts and plays once with sound) |
| `M` | Decide: zoom on the diagram and back |
| click a pill or an underlined label | detail panel: text, quote, sources with their status |
| `I`, or click the headline | "about this view": status and sources |
| `A` | the question of the keynote, quoted from the abstract |
| `L` | EN / FR |
| `Esc` | close the panel |
| `P` or `?fps=1` | fps and renderer |

URL options: `#view=build`, `#step=2`, `#view=decide&lang=en` (French is the default language); `?renderer=2d` forces the non-WebGL renderer;
`?motion=reduce` forces reduced motion (the OS setting is honored anyway); `?intro=0` skips the entry frame;
`?clip=media/file.webm&from=3&to=11` tries a clip without rebuilding.

View ids: `blind decide count arch spec build`.

## The clip (media slot)

The left half of the first chapter shows the clip set in `data/content.json` (`media/five-options.mp4`; provenance,
rights statement and encoding in `media/README.md`). Its subtitles are the two WebVTT files next to it
(`clip.vtt.en`, `clip.vtt.fr`: same cues, same times); the build inlines them and the slide shows the cue of the
current language under the picture (`<track>` is not used: it does not load on `file://`). To use another clip:

1. Put the file in `media/` (for example `media/clip.webm` or `media/clip.mp4`; a `.gif` also works).
2. In `data/content.json`, set one line: `"clip": { "src": "media/clip.webm", "start": 3, "end": 11, ... }`.
   `start` / `end` are seconds in the file, `loop: false` stops at the end, `captions` are bubbles with
   `from` / `to` in seconds counted from `start`, in English and French. For a GIF, `duration` is its length.
3. `node tools/build.mjs` (copies `media/` to `dist/media/`; the clip is never inlined).

The clip plays muted in a loop, only while the first chapter is on screen, and pauses when the slide is hidden, so
that its sound never covers the narration. `S`, the loudspeaker button of the header (mirrored in the deck header) or
the host message `{ slide: 'decision', type: 'clip', sound: true }` restart it once with sound; it is muted again at
its end and when the chapter is left. If the file is missing or cannot be decoded (a browser without H.264), the
drawn gag is shown. Rights: see `media/README.md` and `decisions-decision.md`.

## Host API (postMessage) — same contract as `slides/journee` and `slides/usine`, plus `sequence`

Host → slide (`iframe.contentWindow.postMessage(msg, '*')`):

```js
{ slide: 'decision', type: 'next' }                      // or 'prev'
{ slide: 'decision', type: 'goto', view: 'spec' }        // or step: 0..n-1 of the current walk
{ slide: 'decision', type: 'enter', from: 'start' }      // first step with the entry frame ('end': last step), no animation
{ slide: 'decision', type: 'sequence', views: ['build', 'decide'] }  // replaces the walk: any subset, any order;
                                                         // unknown ids are ignored; [] restores the default
{ slide: 'decision', type: 'lang', lang: 'en' }           // default is 'fr'
{ slide: 'decision', type: 'pause' }                     // or 'resume'; 'state' asks for a state message
```

Slide → host (`window.parent`), every message carries `source: 'slide', slide: 'decision'`:

```js
{ type: 'ready', views: [...], labels: { id: { en, fr } }, defaultSequence: [...], sequence: [...], view, step, steps, chapter, lang }
{ type: 'state', view, chapter, step, steps, sequence, lang, leaving }   // step is -1 outside the walk
{ type: 'edge', direction: 'next' }   // next on the last step: go to the next slide
{ type: 'edge', direction: 'prev' }   // prev on the first step
```

Leaving: on `next` past the last step the slide posts `edge` at once and plays a 1.4 s exit (labels fade, the
camera goes to the diagram of the board, the flat exit frame takes over). `prev` during the exit comes back.
The header keeps every chapter clickable whatever the walk; every view stays reachable by `goto`.

Inside the page: `window.DecisionSlide` (`go(view)`, `next()`, `prev()`, `setSequence([...])`, `enter(from)`,
`setLang()`, `openPanel()`, `pause()`, `resume()`, `state()`, `stats()`, `dispose()`).

## Rendering

WebGL through three.js r170 (inlined) with the line engine of `slides/usine` (`src/engine.js` is a copy; one
line differs, marked in the file: animations also run on a software WebGL renderer). Ink lines on white, white
hidden-surface fills (the stroke depth bias follows the camera, `setBias` in `src/main.js`), one accent ink
(#e87432). Humans are flat drawn characters on a 2D canvas above the WebGL canvas (`src/people.js`). Every part and the camera chase their
target from wherever they are, so any click during a transition is safe. Rendering stops when the page or the
iframe is hidden. Without WebGL (`?renderer=2d`) the same drawing is rendered on a 2D canvas, without idle
motion. `prefers-reduced-motion`: views switch without animation and nothing moves at rest.

## Layout of this folder

```
data/content.json   every word shown (EN / FR), the walk, the chapters, panel texts, sources with status, the clip
data/decisions-2026.json  the count of the decisions of 2026 (aggregates only; method note: decisions-2026.md)
data/speakers-2026.json   copy of slides/journee/data (the abstract quotes are checked against it at build time)
src/scene.js        the drawings (parts) and where each one stands in each view; entry / exit numbers
src/views.js        per view: headline, status chip, labels and what they point at
src/people.js       drawn characters as a flat layer over the line scene: the developer (bio character) and the gag
src/art.js, src/gfx.js   unmodified copies of slides/bio/src (character drawing and its 2D layer)
src/main.js         stage, header, labels, bubble, media slot, entry and exit frames, panel, keys, host API
src/engine.js       copy of slides/usine/src/engine.js (line renderer, tweening, camera, Canvas2D fallback)
src/decision.base.css   shell and label rules copied from slides/usine/src/usine.css; src/decision.css: this slide
assets/             dev/mtl logo, Inter Variable, three.module.min.js (copies of slides/usine/assets)
media/              the clip, its poster and subtitles, README.md (provenance); test-clip.* are generated test patterns
tools/build.mjs     node tools/build.mjs -> dist/decision.html, dist/host-demo.html, dist/media/
tools/shots.mjs     node tools/shots.mjs views|live|mid|sizes|iframe|stress|input|clip|fps  (Chrome over CDP)
tools/own-chrome.sh sh tools/own-chrome.sh gpu <modes>: same, in a throwaway headless Chrome with the hardware GPU
tools/sheet.mjs     contact sheet of screenshots
decisions-decision.md   wording alternatives, facts to confirm, storyboard, short version, rights (French)
shots/              screenshots taken during verification
```

The Graph and Manage chapters live in `slides/delegation`. In `data/content.json`, `"tick"` (`a`, `b` or `c`)
is the option the developer ticks in Decide.
