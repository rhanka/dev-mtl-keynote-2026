# Mode cinématique — hidden alternative rendering of the /dev/mtl 2026 keynote deck

`Ctrl+Shift+X` morphs the chapter on screen into a third-person 3D world and back (`Esc` also returns). On a tablet, three quick taps at the same spot of the slide (or of the 3D view) do the same; taps on buttons, links and the header do not count.
The world is an invented industrial quay on a wide river under the light rain of late November (the talk
is on 27 November in Montréal: no snow, wet ground, a grey river, and no rain under the factory roof).
A Montréal silhouette sits behind the far-bank waterfront. The agentic factory has the
same stations in the same places as the drawn slide.

The factory and quay walls use inlined Poly Haven brick and concrete maps. The marked factory slab uses a worn
concrete map. Montréal skyline image created with Meshy under CC BY 4.0. [Asset credits and licences](LICENSES.md)

- Every view of the `usine` slide is a 3D scene: the ink drawing becomes the place, same camera, then the camera
  glides down to the avatar standing on the floor. Parts, positions, camera and labels (FR/EN) are read from
  `slides/usine/src` at build time (`tools/extract-layout.mjs`), nothing is retyped. The slide is read in the variant
  the deck publishes (`deck/deck-data.js`, today `usine-qa`).
  - `y22`, `y25`, `y26`, `y27`: the factory building. The harness is an instruction manual beside each agent.
  - GraphRAG is the mirror of the factory, from the slide's own strokes (typed nodes: circle, double circle, square,
    diamond; plain and dashed edges; the dashed link that hops from a station to its node). The transition starts on
    the drawing (a plate above the factory, to scale 0.55); once the scene is real the plate comes down onto the glass
    roof and grows to the size of the floor, so every node hangs plumb over its station, the edges run over the path
    of the work, and the hopping link is a vertical beam. The scale and offset of the drawing are fitted on the
    (station, node) pairs of the slide's link (`wire.mirror` in the layout).
  - `small26`, `startup26`, `svc26`, `svc27`, `mfg26`, `mfg27`, `mfg27b`, `mfg27c`, `small27`, `brk`, `seg` (and the
    2025 views the deck does not show): the same parts rearranged as the slide places them, on a slab under an open
    steel-and-glass shed (no walls: quay, river and city stay in sight; no rain under its roof). Stations that had no
    model (old application core, specification board, agentic platform, hub, ledger, catalogue, offer, microphone,
    bench, desks, the three-storey services graph, the wing panel and its assembly sheet, the two lanes, their crack
    and bridges, generated screens) are built from the slide's own drawing calls, recorded at build time as prisms,
    bars, plates and strokes (`solid` in the layout). Pulses along the links and the fastener held over its place
    move as in the slide (sampled from its position functions). On the assembly manual the callouts 1 to 5 and the
    captions of the sheet are shown too.
- The agents of the factory are humanoid robots, not drawn by hand: two existing robot descriptions (Unitree H1 and
  G1 from MuJoCo Menagerie, BSD-3-Clause, see `LICENSES.md`), each standing where the slide draws its articulated arm
  and facing the same way (see "Humanoid robots" below). The people of the factory and the avatar are unchanged.
- Guided camera on those views: the camera eases to the part the talk is about, a small panel unfolds beside it with
  the title, description and source of the slide's detail panel, then folds when the talk moves on (see below).
- Every other chapter of the deck: the live slide (the deck's own iframe, still running) is shown on a LED wall inside
  the factory, on the brick back wall of the hall, left of the gallery stairs and of the deployment ramp (30 by 16.9
  units, about 7.2 m wide). The transition starts with the wall filling the window, then the camera pulls back to the
  avatar standing at the left edge of the wall. The few things that stand between the wall and its audience step
  aside while it is on. Between the wall and a view of the factory building there is no cut: the camera glides across
  the hall, the avatar leaves its mark and comes back on the next one. Between two different places (the building,
  the 2027 building, the shed of a sector) the picture dips to black for 0.8 s. In the factory views the wall is off.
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
3. **Rebuild after a change of the factory slide**: `node cinematic/tools/build.mjs` (Node only, no dependency, no
   network). The build reads the slide again each time and refreshes `data/usine-layout.json`, so the mode cannot be
   built from a layout older than the slide. CI regenerates the ignored `dist/cinematic.js` from the source and assets.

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
| `T` | guided tour of the view on / off (it also starts by itself, see below) |
| `H` | time of day: golden hour, blue hour, night |
| `R` | back to the default framing |
| `Q` | quality level (and stops the automatic choice) |
| `P` | frame rate, renderer, level |
| `Esc`, `Ctrl+Shift+X` | back to the slide |

Labels: French by default, English when the deck is in English; at most seven on screen, the avatar is never covered.

## Guided camera and panel (factory views)

- **Stops**: one per label of the view, in the slide's order (`views.js`, as edited by the variant). Late 2026 has
  thirteen: human intent, production loop, govern, GraphRAG, agent evaluation, harness, MCP gateway, non-human
  identities, FinOps, then the way out and the way in: deploy, in production (the console and its three supervision
  screens past the foot of the ramp, on the quay side), inputs, cyber (the guard post at the entrance, between the
  inputs pipe and the door). Both new stations are parts of the slide (`prod`, `cyber`), modelled in
  `src/40-factory.js` around the slide's own drawing; they stand in the 2027 building too, where the slide keeps them. The GraphRAG stop is seen from above the forecourt, as the drawing shows it:
  the stations and their nodes in one picture. The other views have their own (3 to 9 each; `mfg27b`, the flat
  sheet, has none). A stop on a large part (the services graph, the sheet) frames the label's own point; a lane is seen whole.
- **With narration**: the presenter posts `speak` (the track, with its sentences and their start times) and `clock`
  messages; `loader.js` already forwards them. On `speak` the whole chapter is planned from the sentences
  (`focusPlan` in `src/70-focus.js`). A sentence that names a stop zooms on it; the names are every wording of the
  stop's label and keyword in `terms.js` (the one in use and its alternatives, FR and EN, split on the middle dot) and
  the quote of the abstract; a single word names a stop only when no other stop of the view uses it. A sentence that
  names nothing but shares two distinctive words with a stop's description (`content.js`) zooms on that stop. A zoom
  lasts at least 2.6 s, starts 0.45 s before its sentence, and lasts until the next sentence about something else.
  `node tools/focus-map.mjs` prints the map; `node tools/focus-map.mjs <track.json>` prints the plan of a track.
- **Without narration** (deck paused, no presenter): after 4 s of silence the tour starts by itself, 6.5 s per stop,
  in the slide's order. A click, the wheel, a movement key, `F` or `R` hands the camera back at once and the tour
  stays away for 12 s; `T` stops it for good (or starts it). Free flight never has a guided camera.
- **Panel**: DOM text over the canvas (thin frame, a leader line anchored on the label's own anchor point, about
  0.3 s to unfold). Title and description are the slide's (`terms.js`, `content.js`), copied into the layout at build
  time; the origin line is shown for concepts of the day only, and the speaker's own abstract is not quoted on his own
  stage. A label without a keyword shows its title only. The station labels step aside while a panel is up.
- **Sessions of the day in the panel**: under the description, the sessions of the day that echo the stop: round photo
  of each speaker, names, time, title as published.
  The list is the owner's (`slides/usine/data/talks-y26.json`, validated 2026-11-23), with the slide's own rule
  (`USINE_STATIONS` in the variant), so the 3D panels and the 2D slide show the same sessions per view: a stop
  whose label the slide marks as a station shows exactly that station's sessions (up to three); every other stop
  shows none. That is all of `y26` (none for the production loop, the MCP gateway and non-human identities),
  harness and agent evaluation in `startup26`, human decision in `svc26`, harness in `seg`, and nothing in any
  other view (never 2022 or 2025). The four stations of `y26` without a keyword in the slide (inputs, deploy, in
  production, cyber) get their one-line description, the extra words by which the narration names them and, where
  needed, the point the panel's leader lands on from `data/stations.json` (hand-written).
  Without that file the build falls back to the automatic match (at most two per keyword), made
  (`tools/extract-layout.mjs`) from two ties written elsewhere: keyword → concepts of the day (`content.js`, in the
  slide's order) and session → concepts (`slides/journee/data/daymap.source.json`). A session is kept only when its own
  tie to the concept is `EXTRACTED` (the concept is in its title or abstract), never on an inferred one; order: the
  keyword's concepts as listed, then the weight of the session's tie, then its time. No session, no block. The keynote
  and its speaker are never shown. The photos are 96 px copies of `slides/journee/assets/faces/` kept in
  `assets/faces/` (`node tools/make-faces.mjs`, needs ffmpeg, only when the speakers change) and inlined in the layout
  as data URIs, only those a panel shows (16 photos).
- `prefers-reduced-motion`: cuts instead of camera moves, the panel appears without animation, and the tour never
  starts by itself (`T` still works). Quality `low`: no backdrop blur behind the panel and the labels.
- `Cinematic.stats().focus` says which stop is on, why (`narration` or `tour`) and what the panel shows.

## Humanoid robots (the agents)

- **Which**: every `r` part of the slide (the agent: 63 placements over the 11 views of the deck that have agents, up
  to 10 at once). A part scaled 0.85 or more gets the tall robot (1.80 m), a smaller one the small robot (1.32 m,
  with hands); both keep their real size whatever the scale of the part. Around a conveyor the robot steps up to the
  belt; an arm the slide mounts behind a counter (the agentic platform) becomes a robot standing beside that counter;
  elsewhere (desk, hub, bench, printer) it stands where the arm stood.
- **Source**: `unitree_h1/` and `unitree_g1/` of `google-deepmind/mujoco_menagerie` at commit `370c4396` (MJCF and
  STL). `node tools/make-robots.mjs <menagerie checkout> <meshopt_simplifier.js>` writes `assets/robots.json`: the
  kinematic tree (20 and 30 bones, one per joint: position, orientation, axis, range) and two levels of detail per
  robot (about 10 000 and 3 000 triangles, from 283 500 and 624 472). Node only; the simplifier is the MIT
  `meshoptimizer` npm package (WebAssembly), used at conversion time and not shipped. `assets/robots.sources.json`
  holds the SHA-256 of the 72 files read. The build inlines `assets/robots.json` and needs nothing else.
- **No marking**: the `logo_link` meshes are left out, the name engraved in the chest and back plates of the tall
  robot is filled in by the converter, there is no texture. Surfaces are the dark steel and the white paint of the
  scene; the open head shells get a dark face shield and the thin teal light of the agents.
- **At run time** (`src/42-robots.js`): nothing is decoded before a robot is first shown. One skinned mesh per robot
  (rigid weights, two materials) on its own skeleton, so a robot is 2 draw calls plus 2 for the face (the arm it
  replaces was 11). The full mesh is used within 46 units of the camera (about 11 m, scaled with the field of view),
  the light one beyond, and always on quality `low`. Work cycle: one hand reaches into the work while the other
  waits, the body leans about the hips and turns towards the working hand, the knees give a little, and now and then
  the robot glances aside; pace and phase are those of the arm it replaces. Joint angles are clamped to the ranges
  of the description. `prefers-reduced-motion`: they stand still, like the rest.
- **Comparison switch**: `#cine-arms` in the address builds the six-axis arms instead (the fallback when
  `assets/robots.json` is absent). `Cinematic.stats().robots` counts the robots shown at each level of detail.

Measured on 2026-11-23 (headless Chromium, same GPU as below, 1920×1080, frame-rate limit off). The machine was busy
with other jobs (load average 4 to 15), so arms and robots were measured in the same session, same build, two tabs
taking turns (`#cine-arms` against the default), median of five windows of 3 s per tab; the absolute figures are lower
than in the table below for that reason and only the pairs compare:

| View | Six-axis arms (before) | Humanoid robots (after) |
|---|---|---|
| factory `y26`, 6 agents | high 132, medium 153, low 234 fps; 503 / 501 / 340 draw calls; 203 000 triangles | high 132, medium 144, low 223 fps; 412 / 410 / 271 draw calls; 278 000 triangles |
| LED wall in the hall (`bio`), 4 agents in sight | high 158, medium 157, low 251 fps; 287 draw calls | high 159, medium 183, low 290 fps; 260 draw calls |
| shed `svc26`, 10 agents | high 116, medium 146, low 166 fps (second run of seven windows: high 103, low 173); 510 draw calls | high 119, medium 124, low 132 fps (second run: high 115, low 162); 372 draw calls |

The differences are inside the spread between windows of one tab (up to ±25 % on that day): no change of frame rate
that this method can show. Draw calls go down, triangles go up by a third.
Size: `assets/robots.json` 193 KB (122 KB gzipped); `dist/cinematic.js` goes from 1.99 MB to 2.20 MB (441 KB to 568 KB
gzipped).
Other checks with the robots in (`tools/verify.mjs toggles reduced lost`): 100 toggles, 0 wrong state, JS heap 19.9 MB
before and 21.3 MB after, 229 geometries at both points; reduced motion: no frame drawn at rest; context loss: deck
restored, next request works. Every stop of the 11 views with agents opened in French by `tools/tour.mjs` (78 pictures,
no console error but the 404 the local deck already logged before); before / after contact sheet in
`shots/robots/robots-avant-apres-fr.jpg` (git-ignored).

## The continuous developer workshop `S:dev` (chapters 41–50) and `39 connaissance/roles`

Chapters **41 to 50** (`decision/blind`, `decide`, `count`, `spec`, `build`, `delegation/graph`, `two`, `manage`, `dry`, `org`) share one persistent open-shed workshop (`shell: 'S:dev'`, `persist: true`):
- **Continuous avatar**: `avWalk` walks the avatar across the floor (`mocap.walk` / `mocap.idle.1` / `mocap.talk.1`) or pivots in place (`d ≤ 0.6 u`), always at full scale `1.0` (no `hop` shrinking or teleporting).
- **Persistent objects**: one cinema screen `cineScreen` (41, two-phase clip + FR dub / decision drawing with `beat` cues), one matte multi-surface `mainBoard` (`standby`, `decide` with 5 sequential sub-steps, `count` with extruded 3D `mosaicBlocks`, `decision-done`, `graph-bg`, `two` Karpathy/Focus diptych, `know`), one 3D floating `devGraph3D` (7 classes + 25 entities in 46, folding to 7 classes on the left in 47, retracting flat onto `mainBoard` in 48), persistent `specBoard` and `planBoard`, one unified `devBelt` with a 40-robot instanced pool (every robot stays at scale `1.0`, inactive robots step back calmly into reserve), and `dggate` (lights up orange only for irreversible batches or end-of-line grouped confirmation, with its two-line header sign).
- **`39 connaissance/roles`**: stays in `S:layers` (continuous walk from `38 layers`, no dip), keeping `knGraph`, 1 pictogram per layer (`knRoleLayers`), and adding the 3 grounded figures (`knRoleFigures`, `noScale: true`: Lead Transfo IA with decision diamond at the crossing, two orange enterprise architects, agentic `miniFactory`), followed by aligned `dive` transitions only at place boundaries (`39 → 40`, `40 → 41`, `50 → 51`).

## The « Swarm » view of the delegation slide (`delegation/dry`)

Owner decision of 2026-11-23: this view is a place of the same world instead of a picture on the LED wall. It stands under
the open shed (no rain under its roof), and keeps what the slide shows:

- **One shared belt, dozens of agents**: 40 small humanoid robots, 20 on each side of one belt, work in parallel on the
  boxes that ride it. As in the slide they come in from 12 to 40 in about 5 s while the three gauges run dry; then the belt
  slows down and the agents the slide lets sink (its own rule) stand powered down: bowed, arms hanging, the light of the
  face off, a small amber light over them. The ramp starts again each time the view is entered; under
  `prefers-reduced-motion` the view shows its end state.
- **The human's role**: the avatar stands at the developer's control desk (one screen per gauge); the conductor (the tall
  robot, on its podium at the head of the line) is where the developer delegates. Labels: « le développeur », « délègue »,
  « 40 agents ».
- **The gauges**: a board over the line with the title of the view, the counter and the three bars (Tokens, Compute,
  Network), « shortage » in a bar under the slide's threshold, and the slide's note (illustration, not a measurement).
- **Texts** (FR/EN) are the slide's: `tools/extract-delegation.mjs` reads `slides/delegation/data/terms.json` (terms, and
  sentences of the "about" text of a view), the counts and levels from the slide's code, at every build
  (`data/delegation-layout.json`). `data/delegation.json` is hand-written: positions, cameras, which term goes where, and
  the extra words by which the narration names a stop.
- **Stops** (each carries its own camera; panel = title and one line): the developer, delegates, 40 agents, Tokens ·
  Compute · Network, shortage. With the narration of `delegation/dry`: FR 40 agents (0 s) → gauges (3.5 s) → shortage
  (9.6 s); EN 40 agents → the developer (2.6 s) → gauges (5.4 s) → shortage (12.9 s). `node tools/focus-map.mjs` lists the
  view too, and `tools/tour.mjs` takes `delegation:dry`.
- **Cheap robots**: no skeleton at run time for the 40 agents. Four poses (hands ready, left hand in the work, right hand
  in the work, powered down) are taken once from the robot's own skeleton and blended per instance in the vertex shader:
  two instanced meshes, the full mesh for the nearest agents within 46 units (at most 10 on `high`, 6 on `medium`, none on
  `low`) and the light mesh for the others. `Cinematic.stats().robots.swarm` counts them. `#cine-arms` builds 40 arms.
- **Transitions**: the existing ones. From and to the wall of the neighbouring views (`manage`, `org`) the picture dips
  to black (another place); entering the mode on this view starts from the ink picture, framed like the slide.
- **Not in the scene**: the knowledge board, the specification and the plan (steps 1 to 3 of the slide): they belong to
  the view before (`manage`), which stays on the wall.

Measured on 2026-11-23 (same GPU as below, 1920×1080, frame-rate limit off, load average 5 to 9, two tabs taking turns in
one session, median of five windows of 3 s, guided tour running in both):

| Quality | factory `y26` | `delegation/dry` |
|---|---|---|
| high | 111 fps (274 draw calls) | 128 fps (194 draw calls; 40 agents: 8 full mesh, 32 light) |
| medium | 113 fps | 141 fps (215 draw calls) |
| low | 164 fps | 206 fps (117 draw calls, all light) |

Every stop opened in French and in English (`tools/tour.mjs`), the narration tracks fed in both languages
(`tools/focus.mjs`): panel shown on each, no console error but the 404 the local deck already logged. 2D / 3D contact
sheet: `shots/sheets/delegation-dry-2d-3d.jpg` (git-ignored).

## Five chapters of the connaissance slide (`scen`, `scenb`, `robots`, `onto`, `layers`)

Owner decision of 2026-11-23: these chapters are scenes of the same world instead of the LED wall (`src/45-connaissance.js`);
the other views of that slide stay on the wall. Each is a view of the layout like the factory views (`slide: 'connaissance'`),
so transitions (glide inside the building, dip to black between places), rain outside only, the tour and the narration plan
are the existing ones. `tools/extract-connaissance.mjs` reads the slide at every build (`data/connaissance-layout.json`):
words FR/EN from `terms.js`; who has an agent, which positions are removed, how many robots and aircraft, and the ontology
(nodes, edges, label offsets) from `scene.js`; the airliner from `slides/connaissance/brainstorm-produit/model-simple.json`
(metres; `screen` names only, the `backstage` fields are never copied and the build fails on a banned name; when that
brainstorm file is absent the product block already in the data file is kept).

- **`scen`** (shed): scenarios A and B side by side, as drawn: 10 white collars on a step behind, 10 blue collars in
  front, the aircraft on the floor in rows in front of them (A 4, B 8, with a count sign). People with an agent are orange with the slide's four-point star beside
  them (A 5 of 7 white collars, B 8 of 10); the 3 removed positions of A are pale outlines with the ringed star. Signs in
  the scene: the two heads with their hypothesis, « Favorisé » over B, the step, the legend and the standing notice.
  Stops: A, removed positions, B, people with an agent.
- **`scenb`** (same shed, no dip): scenario A leaves, B glides to the middle with its head, « Favorisé », the first
  line of the legend and the standing notice; the avatar steps to the left of the group. Stops: B, people with an agent.
- **`robots`** (same place): B alone in the middle; 6 humanoids (`src/42-robots.js`, tall and small) at a line on a deck
  behind the blue collars; blue collars with an agent turn orange (5 of 10), a third row of aircraft (12), the step and
  « Favorisé » side by side. Stops: robots, B, blue collars.
- `collab` stays on the LED wall (a dip to black before and after: another place). On wall chapters the dashed link of
  the GraphRAG mirror is not shown: it swept in front of the wall.
- **`onto`** (shed, the hall of the aircraft line; owner, 2026-11-24: not over the software factory, which has a
  graph of its own): the ontology as a pale wire graph hanging over the three stations, the 8 concepts at the slide's
  positions with their names, 12 edges, the sign « ONTOLOGIE ». The camera stands close, on the graph (preset `onto`),
  and pulls back for `layers`. Stops: the whole, then one per concept (its line is the
  list of its neighbours in the drawing).
- **`layers`** (same place, nothing moves, the layers come in around the graph, as the 2D drawing lays them out):
  on the floor the product over three stations, the work going left to right: pre-assembly (six fuselage sections on
  cradles closing up), final assembly (the orange wing coming down, then the stabilisers), tests and delivery (engines
  sliding under the wing). Hanging: three process panels on the left, each tied to a concept (sub-assembly, assembly,
  part); on the right PLM, ERP, MES with « article eBOM », « commande », « ordre de fab. », each over its data store
  (eBOM, mBOM, Ordres) on a pale spine that two concepts meet (work order, non-conformity). Five signs name the layers:
  PRODUIT, PROCESSUS, ONTOLOGIE, APPLICATIONS, DONNÉES. The dashed orange thread goes wing -> concept « sub-assembly »
  (ringed in orange) -> PLM -> ERP -> MES; its first stretch follows the wing. Stops: the whole, ontology, processes,
  applications, data, pre-assembly, final assembly, wing, tests and delivery.
  Not shown in 3D: the supplier block of the 2D drawing, and its links aircraft -> concept and supplier -> concept.

The dive (owner, 2026-11-24), between a chapter on the wall and a scene whose view says `dive` (`scen`, `scenb`,
`robots`, `onto`, `layers`): no dip to black and no visible change of building. It is the mode's own way out and way
in, one after the other (`dive` in `src/80-main.js`). From the wall: the camera frames the screen exactly while the
slide plays its own transition on it (1.3 s, then 1.1 s more), the place is changed under the slide, and the picture
comes back as when the mode is entered: the scene as a drawing, faded over the slide, then the scene (2.6 s). From a
scene: the scene becomes the drawing, fades to the slide, and the camera pulls back from the wall.
For the two pictures to lie one over the other, the scenes are laid on the slide's drawings (`draw` in
`data/connaissance-layout.json`: spacings, rows and the slide's cameras, read from `scene.js`):
- scenarios: white collars behind on a step, blue collars in front, then the robots' line, then the aircraft on the
  floor in rows, seen from 38° above (what is lower in the drawing stands nearer); a count sign per scenario (4, 8, 12
  aircraft), the rows that A does not have in orange, and the third row rolls in from the side in `robots`;
- `onto` and `layers`: the graph hangs in a plane, the slide's camera looks straight at it, node on node (in `layers`
  only the ontology is laid on the drawing: the screens and stores of the scene are larger than drawn);
- `layers` -> `roles`: the camera pulls back until the graph lies on the ontology of `roles` (`diveCam`), then the fade.
Not under reduced motion (the dip is kept).

Narrow windows (a tablet, 4:3): the presets marked `wide` and the stops that carry their own camera step back by
(16/9) / aspect, at most 1.5, so that the width of the scene stays in the picture (`narrowK` in `src/80-main.js`).

Narration: the stops are named by their terms plus a few words of `presenter/script.json` listed in
`tools/extract-connaissance.mjs` (« à gauche », « à droite », « en orange », « aile », PLM…); `node tools/focus-map.mjs`
prints them and the plan of a `connaissance.*` track. `tools/tour.mjs` takes `connaissance:scen` etc.

Measured on 2026-11-23 (headless Chromium, Radeon 8060S, 1920×1080, frame-rate limit off, load average 5 to 7, five tabs
of one browser taking turns, median of three windows of 3 s, tour off):

| Quality | `y26` | `scen` | `robots` | `onto` | `layers` |
|---|---|---|---|---|---|
| high | 123 | 178 | 153 | 182 | 193 |
| medium | 151 | 249 | 205 | 214 | 289 |
| low | 205 | 396 | 349 | 304 | 445 |
| draw calls (high) | 437 | 196 | 354 | 389 | 242 |
| triangles (high) | 286 000 | 456 000 | 591 000 | 231 000 | 170 000 |

Contact sheets (2D beside 3D, every stop FR and EN): `shots/sheets/connaissance-<view>.jpg` (git-ignored).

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
CDP=... node tools/focus.mjs shots/f [track.json]   guided camera: a presenter track fed as the presenter does, or the tour
CDP=... node tools/tour.mjs shots/tour fr y26 svc27 every stop of the given views in pictures, panel open (fr | en)
CDP=pipe node tools/tour.mjs ...                    no running Chrome, no debugging port: the tool starts its own headless
                                                    Chrome with a GPU over a pipe and stops it (CHROME, CHROME_DIR)
node tools/make-faces.mjs                           96 px copies of the speakers' photos for the panel (ffmpeg)
CDP=... node tools/sheet.mjs out.jpg 4 a.jpg b.jpg  a contact sheet of pictures (laid out by the browser)
node tools/focus-map.mjs [track.json ...]           which words select which stop; the zoom plan of a track
node tools/check-avatar.mjs [file.glb]              the avatar contract, without rendering
node tools/make-robots.mjs <menagerie> <simplifier> the two humanoid robots, from their MJCF and STL (only when they change)
```

Last run (2026-11-23, headless Chromium 153, `ANGLE (AMD, Radeon 8060S, radeonsi, OpenGL ES 3.2)`, 1920×1080, frame-rate limit off,
load average 2 to 4, served by the local deck with the presenter and the real avatar; the factory figures are taken while the
guided tour moves the camera):

| Check | Result |
|---|---|
| fps, factory `y26` | high 159, medium 227, low 440 (485 / 611 / 245 draw calls). Build before the other views, same session (two runs each, averaged): 158 / 227 / 436 |
| fps, LED wall (`bio`) | high 202, medium 265, low 437. Before, with the wall on the quay: 231 / 345 / 516. The wall is now inside the hall: its lights, glass roof, stations and polished floor are in the picture |
| fps, a view under the shed (`svc26`) | high 210, medium 347, low 557 |
| 100 toggles at 60 to 460 ms, chapter changes in between | 0 wrong state; JS heap 23.4 MB after 50, 23.7 MB after 100 (deck with the presenter and the real avatar); 275 geometries at both points, 47 textures |
| deck never toggled | one extra request (`loader.js`, 7.6 KB); no module, no canvas, no WebGL context in the deck page |
| requests of a session using the mode | 10, all same-origin; `dist/cinematic.js` 1.87 MB (0.39 MB gzipped) |
| first request of the mode | script loaded and world built in 0.2 s, first frame at 0.4 s |
| every chapter with `→` inside the mode (real key events) | 52 of 52 reached, same chapter in the deck and in the mode, `Esc` restores the deck (the six chapters where the tool takes a shot report the focus outside the mode's layer just after the shot; the same six did before this change) |
| guided camera, narration (`tools/focus.mjs` with the `usine.y26` tracks, FR and EN) | camera on the stop the sentence names, panel in the language of the deck, folded when a movement key is pressed |
| guided camera, no narration | tour through the 13 stops of `y26` (11 before the stations "in production" and "cyber"; with the two stations shown or hidden in the same session, uncapped, the frame rate of `y26` is the same within the noise of the run: high 137 / 133, medium 180 / 186, low 303 / 304, for 26, 21 and 17 more draw calls and about 8 000 more triangles); `y22`, `y25`, `y27`: 5 stops each. Every stop of the 15 views of the deck opened by `tools/tour.mjs`, FR and EN: panel shown on each (84 stops per language) |
| `prefers-reduced-motion` | cut, no frame drawn at rest, no tour by itself; with narration the camera cuts to the stop and the panel is shown at once |
| context loss | deck restored, message shown, next request works |
| software renderer, `file://` with the hardened CSP meta | not run again (results of 2026-11-22: message shown and deck unaffected; bridge and corner clicks work) |
| console | no error, no WebGL warning in the runs above (the context-loss check logs three.js's own "WEBGL_lose_context extension not supported" warning) |

Screenshots in `shots/` (git-ignored): `shots/sheets/` holds one 2D / 3D contact sheet per view of the factory slide.

## Layout

```
loader.js            the only file the normal deck loads (shortcut, lazy load, deck bridge)
slide-bridge.js      optional 5 lines for slides opened from file://
src/00-util.js       helpers, procedural surfaces (albedo, normal, roughness from one height function)
src/10-sky.js        day parts, sky, shared atmosphere uniforms
src/20-post.js       render pipeline: HDR, planar reflection, haze, depth of field, bloom, shafts, grade, ink mix
src/30-env.js        quay, river, city, bridge, silos, containers, crane, barge, lamps, light rain (none under the roof
                     of the factory or of the shed)
src/40-factory.js    one builder per part id of the slide (building, stations, agents, people, 2027 cell), the mirror
                     of the factory (GraphRAG), the stations recorded from the slide, the slab and the shed
src/42-robots.js     the agents: two humanoid robots decoded from assets/robots.json, skeleton, levels of detail,
                     work cycle
src/45-connaissance.js four chapters of the connaissance slide as scenes: scenarios, robots, ontology, product line
src/46-delegation.js the view `dry` of the delegation slide as a scene: one belt, 40 instanced agents, conductor, desk, gauges
src/50-avatar.js     glTF avatar, procedural animation from bone names, visemes, cues
src/60-stage.js      the LED wall on the back wall of the hall, showing the live slide (CSS matrix3d behind a
                     transparent window), labels
src/70-focus.js      guided camera: which stop a sentence is about, the plan of a chapter, the panel
src/80-main.js       controller: transition, cameras, chapters, quality, input, lifecycle
tools/               build, layout extraction, placeholder avatar, robot conversion (make-robots.mjs), demo, checks
vendor/              three.js r170, GLTFLoader, BufferGeometryUtils (MIT) and their licence; the licence of the
                     two robot descriptions (BSD-3-Clause)
data/stations.json   hand-written: the line and the narration words of the stations of talks-y26.json that have no
                     keyword in the slide
data/delegation.json hand-written: the scene of `delegation/dry` (positions, cameras, term keys, narration words)
data/, assets/       generated: factory layout (with the sessions of the day per keyword), placeholder avatar,
                     small photos of the day's speakers, the two robots (robots.json) and the record of their sources
docs/avatar-contract.md   what the realistic avatar file must be; agreed with presenter/
LICENSES.md          every asset, its source and licence
```
