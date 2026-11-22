# "Knowledge engineering" — one dynamic 16:9 slide for the /dev/mtl 2026 keynote

One self-contained file: `dist/connaissance.html` (scripts, styles, font and data inlined, under 1 MB, no network).
It opens by double-click (`file://`) and embeds in an `<iframe>`. It is exactly one slide: it enters on the
exit frame of the "usine" slide (one ink line, x 70 → 1850, y 600), the line opens into an infinity sign, the
slide walks 13 steps inside one continuous scene and ends on the same sign, which is the first frame of the
"decision" slide.

Deck order: bio → usine → **connaissance** → decision → journee. Default language: French (`L` or the
`EN | FR` switch for English).

## The scene

One flat world drawn in ink lines (WebGL, three.js r170 inlined; engine copied from `slides/usine`):
the infinity sign is centred at (960,600), half-width 620. Knowledge lives in its left loop, processes in its
right loop, knowledge graphs at the crossing. The timeline of 2026 sits above the sign, the people below it.
Every view is a camera framing of that single world, so any view can be reached from any other; a long jump
pulls the camera back on the way.

| Chapter (header) | Views | What is shown |
|---|---|---|
| ∞ | `inf` | the sign: knowledge / processes, knowledge graphs at the crossing |
| 2026 | `y26` | seven dated events as a staircase of capabilities, a lagging curve of organizations (sketch) |
| Large company | `bpmn`, `bpmn2` | a fictional BPMN re-documented by an AI; then the tasks delegable to an agent |
| 3,000 BPMN | `field`, `zones` | 3,000 process sheets, the concept graph, links through the crossing; refactoring zones |
| Two scenarios | `people`, `scen`, `robots` | the people under the processes; scenarios A and B; robots piloted by AI |
| Ontology | `onto`, `layers` | eight concepts (public aerospace vocabulary); processes, applications, data |
| New roles | `roles` | enterprise architect · ontology, enterprise architect · AI |
| ∞ | `fin` | the question of the abstract, quoted from dev-mtl.ca |

The chapters `bpmn` to `robots` carry a permanent label: "Illustration, not a company's plan".

## Open and drive

- Double-click `dist/connaissance.html`, or `<iframe src="connaissance.html">` (`dist/host-demo.html` is a test host).

| Input | Action |
|---|---|
| `→` `↓` `PageDown` `Space`, click or tap on the drawing | next step |
| `←` `↑` `PageUp` `Backspace` | previous step |
| swipe left / right | next / previous |
| `Home` / `End` | first / last step |
| `1` … `8`, or a header segment | chapter (again: next view of that chapter) |
| click an event of 2026 | panel: what happened, market effect and its status, interpretations, sources |
| `I`, or click the headline | "about this view": status and text |
| `E` | all events of 2026, and what was looked for and not found |
| `A` | the last sentence of the abstract |
| `L` | FR / EN |
| `H` | key help |
| `Esc` | close the panel |
| `P` or `?fps=1` | fps and renderer |

URL options: `#view=scen`, `#step=3`, `#view=fin&lang=en`; `?seq=short` or `?seq=mini` (shorter walks, see
`KN_WALKS` in `src/terms.js`) or `?seq=inf,bpmn2,zones,scen,fin`; `?renderer=2d` forces the non-WebGL renderer;
`?motion=reduce` forces reduced motion (the OS setting is honored anyway).

## Host API (postMessage) — same contract as `slides/journee` and `slides/usine`, plus `sequence`

Host → slide (`iframe.contentWindow.postMessage(msg, '*')`):

```js
{ slide: 'connaissance', type: 'next' }                     // or 'prev'
{ slide: 'connaissance', type: 'goto', view: 'scen' }       // or step: 0..n-1 of the current walk
{ slide: 'connaissance', type: 'enter', from: 'start' }     // first step, the sign grows out of the line ('end': last step, no animation)
{ slide: 'connaissance', type: 'sequence', views: ['inf', 'bpmn2', 'scen', 'fin'] } // replaces the walk: any subset, any order;
                                                            // unknown ids ignored; [] restores the default
{ slide: 'connaissance', type: 'lang', lang: 'en' }
{ slide: 'connaissance', type: 'pause' }                    // or 'resume'; 'state' asks for a state message; 'ready' for the ready message
```

Slide → host (`window.parent`), every message carries `source: 'slide', slide: 'connaissance'`:

```js
{ type: 'ready', views: [...], sequence: [...], defaultSequence: [...], labels: { id: { en, fr } }, chapters: [...], view, step, steps, chapter, lang }
{ type: 'state', view, step, steps, chapter, lang, leaving }   // step is -1 outside the walk
{ type: 'edge', direction: 'next' }   // next on the last step: go to the next slide
{ type: 'edge', direction: 'prev' }   // prev on the first step
```

Leaving: on `next` past the last step the slide posts `edge` at once; every word fades and the scene returns to
the bare sign, which then stays perfectly still. That frame is the handover agreed with `slides/decision`:
lemniscate x = 960 + a·cos t/(1+sin²t), y = 600 + a·sin t·cos t/(1+sin²t), a = 620, ink `#0b0d32`, 3.4 px, plus
one orange dot `#e87432` of radius 9 px at (960,600). `prev` during the exit comes back to the last step.

Inside the page: `window.ConnaissanceSlide` (`go(view)`, `next()`, `prev()`, `goChapter(i)`, `setLang()`,
`setSequence([ids])`, `openPanel()`, `pause()`, `resume()`, `state()`, `stats()`, `sequence()`, `dispose()`).
Rendering stops when the page or the iframe is hidden. Without WebGL the same drawing is rendered on a 2D
canvas, on demand. `prefers-reduced-motion`: views switch without animation and nothing moves at rest.

## Layout of this folder

```
src/terms.js     every word shown: header, titles, labels, panels, the dated events with their sources and
                 status, the chapters, the default walk and the shorter walks (decisions K1..K10)
src/scene.js     the drawings (parts), where each stands in each view, the cameras, the labels of each view
src/engine.js    line renderer, tweening, camera, Canvas2D fallback (copied from slides/usine, adapted)
src/main.js      stage, header, labels, panel, keys, host API
src/connaissance.css   header rules copied from slides/journee/src/shell/shell.css + this slide
data/            speakers-2026.json (copy; the abstract sentence is read from it at build time)
assets/          dev/mtl logo, Inter Variable, three.module.min.js (copies of slides/usine/assets)
tools/build.mjs  node tools/build.mjs -> dist/connaissance.html, dist/host-demo.html (fails on a syntax error,
                 an unknown term, a source without status, a quote absent from the abstract, a banned word,
                 an external reference)
tools/shots.mjs  node tools/shots.mjs views|mid|sizes|iframe|leave|stress|fps|net  (drives a running Chrome over
                 CDP, own tab only; `views` and `sizes` report overlapping, clipped or out-of-stage labels)
tools/gpu-shell.sh  runs those modes in a throwaway headless Chrome with the hardware GPU
decisions-connaissance.md   wording, interpretations, facts to confirm, storyboard (French)
shots/           screenshots taken during verification
```

## Status labels

- Sources: `verified` (page opened and read on 2026-11-22), `verified · research file` (verified in
  `research/B-landscape-2026.md` on 2026-11-21), `secondary` (read through search summaries or a third party),
  `not found`.
- Market effect of an event: `documented` (a source reports it), `speaker's reading` (no source), `none found`.
- The staircase and the lagging curve of the 2026 view are a sketch of the idea of inertia: the dates are real,
  the heights are not data, and the slide says so on stage.
- The BPMN, the number 3,000, the workforce scenarios and the robots are an illustration. No company is named on
  the drawings; `org` in `src/terms.js` switches one subtitle to a bare mention.
