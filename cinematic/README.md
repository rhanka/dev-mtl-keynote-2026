# Mode cinématique — hidden alternative rendering of the /dev/mtl 2026 keynote deck

`Ctrl+Shift+X` morphs the chapter on screen into a third-person 3D world and back (`Esc` also returns).
The world is original: an invented industrial quay on a wide river under the light rain of late November (the talk
is on 27 November in Montréal: no snow, wet ground, a grey river, and no rain under the factory roof), an invented
city and bridge on the far bank, and the subject of the keynote as a real building: the agentic factory, with the
same stations at the same places as the drawn slide.

- Factory views of the `usine` slide (`y22`, `y25`, `y26`, `y27`): the ink drawing becomes the building, same camera,
  then the camera glides down to the avatar standing on the shop floor. Parts, positions, camera and labels (FR/EN)
  are read from `slides/usine/src` at build time (`tools/extract-layout.mjs`), nothing is retyped.
- Every other chapter of the deck: the live slide (the deck's own iframe, still running) is shown on a large LED wall
  on the quay edge; the transition starts with the wall filling the window, then the camera pulls back.
- Nothing of this is loaded, parsed or allocated until the shortcut is first pressed.

This folder is self-contained. It does not edit `deck/`, `slides/`, `tools/` or `presenter/`.

## Integration (three steps)

1. **Loader tag** in `deck/index.html`, after `deck.js`:

   ```html
   <script src="cinematic/loader.js" defer></script>
   ```

   Options, all optional, as `data-` attributes of that tag: `data-src` (default `cinematic/dist/cinematic.js` next to
   the loader), `data-stage` (default `#stage`, the element that holds the slide iframes), `data-quality`
   (`high` | `medium` | `low`: fixes the starting level), `data-key` (default `KeyX`: the `KeyboardEvent.code` used with
   Ctrl+Shift), `data-avatar` (script written by `tools/embed-avatar.mjs`).
2. **Publish two files** with the site: `cinematic/loader.js` and `cinematic/dist/cinematic.js` (same relative place).
   In `tools/build-site.mjs` that is two `copyFileSync` into `site/cinematic/` and `site/cinematic/dist/`.
   `tools/harden-site.mjs` needs no change: its policy (`script-src 'self' 'unsafe-inline' blob:`, no external origin)
   is enough; checked with that exact `Content-Security-Policy` meta (`tools/make-demo.mjs --csp`).
   `tools/check-deck.mjs` keeps passing as long as it does not press the shortcut; the mode has its own checks below.
3. **Rebuild after a change of the factory slide**: `node cinematic/tools/extract-layout.mjs && node cinematic/tools/build.mjs`
   (Node only, no dependency, no network). `dist/cinematic.js` is the built file to commit, like the slides' `dist/`.

To try it without touching the deck: `node cinematic/tools/make-demo.mjs /tmp/cine-demo && node cinematic/tools/serve.mjs /tmp/cine-demo 8790`,
then open `http://[::1]:8790/` and press Ctrl+Shift+X.

### How the shortcut reaches the deck

| Where the keyboard focus is | https (slides same-origin) | `file://` (each slide is another origin) |
|---|---|---|
| deck page (bar, organiser, or the mode itself) | `keydown` on the deck window | same |
| inside a slide iframe (the usual case: the deck focuses the slide) | the loader adds a `keydown` listener to each iframe window, as `deck.js` does for `O` | not reachable from the deck. Two ways: (a) inline `cinematic/slide-bridge.js` (5 lines) in each slide: it posts `{ source: 'slide', type: 'cinematic-toggle' }` to the deck; (b) with no change to the slides: three quick clicks in the bottom-left corner of the window (24 px, invisible), or `Cinematic.toggle()` |

While the mode is on, the mode's layer holds the focus (it takes it back from the iframe every 200 ms), so the return
shortcut, `Esc` and the deck's own keys work in both cases.

Collisions: Chrome lists no shortcut on Ctrl+Shift+X (Google's shortcut page read on 2026-11-22: Ctrl+Shift+ N, T, W, O,
B, G, J, M, D, R are taken, X is not). Firefox uses Ctrl+Shift+X to switch the text direction, only while the caret is in
a text field (from memory: Mozilla's page did not load from here, and no Firefox was run). The loader calls
`preventDefault()`. Extensions can claim it (1Password uses Ctrl+Shift+X on Windows and Linux): on the presentation
machine, check once, or set `data-key`.

### Contract with the deck and the slides

Read only: `window.Deck.state()` (`slide`, `view`), `document.documentElement.lang`, `#stage iframe.on`, `#panel[hidden]`,
`#lang` (clicked for `L`), and the slides' `state` messages. Sent to the current slide: `pause` while an opaque factory
picture covers it, `resume` afterwards, `enter` for Home / End. While a non-factory chapter is shown the mode sets
`transform`, `transform-origin`, `filter`, `visibility` and `will-change` on the stage element and restores the
previous values on leaving. The mode's layer is `position: fixed; z-index: 3` (slides 1, deck bar 5, organiser 10).

## Keys while the mode is on

| Key | Action |
|---|---|
| `→` `←` `PageDown` `PageUp` `Space`, `O` | the deck's own keys, unchanged (handled by `deck.js`) |
| `Home` / `End` | first / last step of the current slide |
| `L` | language (clicks the deck's button) |
| `W` `A` `S` `D` (physical positions: `Z` `Q` `S` `D` on a French keyboard), `Shift` to run | move the avatar |
| drag, wheel | orbit, distance |
| `F` | free flight (`E` / `C` up and down) |
| `T` | tour of the stations of the view |
| `H` | time of day: golden hour, blue hour, night |
| `R` | back to the default framing |
| `Q` | quality level (and stops the automatic choice) |
| `P` | frame rate, renderer, level |
| `Esc`, `Ctrl+Shift+X` | back to the slide |

Labels: French by default, English when the deck is in English; at most seven on screen, the avatar is never covered.

## What it does on the machine

- Quality levels `high` (full resolution, MSAA 4, 4096 shadow map, planar reflections, depth of field, light shafts),
  `medium` (85 % resolution, MSAA 2, 2048 shadows, no depth of field), `low` (62 %, no MSAA, no reflection, no shafts).
  The frame rate is watched once the transition has settled: two windows of 90 frames under 42 fps step one level down,
  never up. Under 16 fps on `low` the mode leaves and says it is not available.
- No WebGL2, no float render target, or a software renderer (SwiftShader, llvmpipe): the mode is not created and the
  deck shows "Mode cinématique indisponible sur cette machine." (`#cine-force` in the URL overrides the software test).
- WebGL context lost: the mode leaves at once, restores the deck and says so; the next request builds a new context.
- `prefers-reduced-motion`: a 0.35 s cross-fade instead of the camera travel, no idle camera drift, belts, robots,
  water and rain stand still, and frames are drawn only on input.
- Two minutes after leaving, the instance is destroyed and the GPU memory released; the next request rebuilds it.
- The mode never requests another origin: every texture, model and shader is generated or inlined.

## Checks (all in `tools/`, Node 22, against a running Chrome over CDP)

```
node tools/make-demo.mjs <dir> [--bridge] [--csp]   copy of ../site with the loader wired in
node tools/serve.mjs <dir> 8790                     static server on [::1]
CDP=http://127.0.0.1:<port> node tools/verify.mjs perf toggles idle requests reduced lost
CDP=... node tools/nav.mjs shots/n                  real key events: enter, every chapter with →, Esc
CDP=... node tools/seq.mjs "deck=usine:y26" shots/t transition frames, in and out
CDP=... node tools/fly.mjs / try.mjs / speak.mjs    viewpoints, day parts, lip sync on a presenter track
node tools/check-avatar.mjs [file.glb]              the avatar contract, without rendering
```

Last run (2026-11-22, headless Chromium 153, `ANGLE (AMD, Radeon 8060S, radeonsi, OpenGL ES 3.2)`, 1920×1080, frame-rate limit off,
machine shared with other jobs at load average 9 to 12):

| Check | Result |
|---|---|
| fps, factory `y26` | high 115, medium 114, low 151 (492 / 489 / 333 draw calls) |
| fps, LED wall (`bio`) | high 170, medium 191, low 307 |
| 100 toggles at 60 to 460 ms, chapter changes in between | 0 wrong state; JS heap 19.4 MB after 50, 19.5 MB after 100; 668 geometries and 45 textures at both points |
| deck never toggled | one extra request (`loader.js`, 7.5 KB); no module, no canvas, no WebGL context in the deck page |
| requests of a session using the mode | 8, all same-origin; `dist/cinematic.js` 1.80 MB (0.37 MB gzipped) |
| first request of the mode | script loaded and world built in 0.3 to 0.4 s on a quiet machine (2 to 7 s were seen while other jobs held the CPU), first frame at 0.7 s |
| every chapter with `→` inside the mode (real key events) | 49 of 49 reached, focus kept, `Esc` restores the deck |
| `prefers-reduced-motion` | cut, no frame drawn at rest |
| context loss | deck restored, message shown, next request works |
| software renderer (SwiftShader, Chrome 9333) | message shown, deck unaffected |
| `file://` with the hardened CSP meta | bridge: shortcut works from inside a slide; without bridge: three corner clicks work, shortcut works once the mode is on |
| console | no error, no WebGL warning in the runs above |

Screenshots in `shots/`.

## Layout

```
loader.js            the only file the normal deck loads (shortcut, lazy load, deck bridge)
slide-bridge.js      optional 5 lines for slides opened from file://
src/00-util.js       helpers, procedural surfaces (albedo, normal, roughness from one height function)
src/10-sky.js        day parts, sky, shared atmosphere uniforms
src/20-post.js       render pipeline: HDR, planar reflection, haze, depth of field, bloom, shafts, grade, ink mix
src/30-env.js        quay, river, city, bridge, silos, containers, crane, barge, lamps, light rain (none under the factory roof)
src/40-factory.js    one builder per part id of the slide (building, stations, robots, people, 2027 cell)
src/50-avatar.js     glTF avatar, procedural animation from bone names, visemes, cues
src/60-stage.js      the LED wall showing the live slide (CSS matrix3d behind a transparent window), labels
src/80-main.js       controller: transition, cameras, chapters, quality, input, lifecycle
tools/               build, layout extraction, placeholder avatar, demo, checks
vendor/              three.js r170, GLTFLoader, BufferGeometryUtils (MIT) and their licence
data/, assets/       generated: factory layout, placeholder avatar
docs/avatar-contract.md   what the realistic avatar file must be; agreed with presenter/
LICENSES.md          every asset, its source and licence
```
