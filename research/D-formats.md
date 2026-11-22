# D — Keynote formats, stack, 3D, video, stage risk

Research note for the /dev/mtl 2026 opening keynote (Fri 2026-11-27, Concordia GM-400, 8:30 plenary).
Constraints: 30 min core + 10 min droppable, French speech / English slides, own Linux laptop over HDMI,
recorded for YouTube via Google Meet screen capture, Wi-Fi is not a dependency, video and 3D wanted.
Theme: from writing code to deciding and managing agents; metaphor: agent factory / swarm.

Researched 2026-11-21. Package versions come from the npm registry on that date. Statements marked
`unverified` were not confirmed against a primary source; test them in the dry-run.

Observed on the speaker's laptop during research (relevant for section 5):
- Session is **Wayland**; internal panel is **3072x1920 (16:10)**, so `devicePixelRatio` is above 1.
- Browser installed: **Chromium 157 as a snap** (no Google Chrome, no OBS found). `ffmpeg` is present.

---

## 1. Keynote formats worth borrowing (2024–2026)

| # | Format | Example (talk, speaker, date) | What to borrow | Fit for this keynote |
|---|---|---|---|---|
| 1 | **Cinematic cold open (pre-recorded film, then speaker walks in)** | WWDC25 keynote, opened by a ~2-min film of Craig Federighi driving an F1 car on the Apple Park roof, Tim Cook as pit crew (2025-06-09). [Apple video](https://developer.apple.com/videos/play/wwdc2025/101/), [MacRumors live coverage](https://www.macrumors.com/2025/06/09/wwdc-2025-live-coverage/). Jensen Huang at CES 2025 opened on stage alongside his digital avatar, then built the talk around Omniverse/Cosmos digital twins. [NVIDIA blog](https://blogs.nvidia.com/blog/ces-2025-jensen-huang/) | A 30–60 s film that states the tension before the first word; the film is fully controlled, so it carries zero live risk. | High. A 45 s "night shift in the agent factory" film (rendered from the same 3D scene used later) sets the metaphor and gives the speaker a clean entrance after ~20 min of organizer logistics. |
| 2 | **Live demo with an engineered fallback** | OpenAI DevDay 2025: Romain Huet had Codex CLI build a camera-control UI (VISCA over IP) and an MCP server for the stage lights, used live in the keynote. [OpenAI write-up](https://developers.openai.com/blog/codex-at-devday/), [Simon Willison live blog](https://simonwillison.net/2025/Oct/6/openai-devday-live-blog/). Google Cloud Next 2025 developer keynote ran as one continuous live multi-agent build. [Google recap](https://cloud.google.com/blog/topics/google-cloud-next/next25-developer-keynote-recap). Counter-example: Meta Connect 2025 smart-glasses demos failed; the CTO later explained the venue-wide wake word triggered every device in the building, a load never seen in rehearsal. [TechCrunch](https://techcrunch.com/2025/09/19/meta-cto-explains-why-the-smart-glasses-demos-failed-at-meta-connect-and-it-wasnt-the-wi-fi/), [UploadVR](https://www.uploadvr.com/meta-explains-why-connect-2025-keynote-live-demos-failed/) | Demo touches the physical room (lights, camera) = huge recall. Lesson from Meta: rehearsal conditions must match show conditions (network, crowd, devices). | Medium. Keep any live agent run local (no network), short, and paired with a pre-recorded clip of the same run cued on the next keypress. |
| 3 | **Running gag / recurring artifact as a benchmark** | Simon Willison, "The last six months in LLMs, illustrated by pelicans on bicycles", AI Engineer World's Fair, SF, June 2025: every model release shown through the same SVG prompt; ~30 notable releases in 6 months. [Annotated talk](https://simonwillison.net/2025/Jun/6/six-months-in-llms/), [AI Engineer page](https://www.ai.engineer/talks/YpY83-kA7Bo-llm-pelican-benchmark) | One visual repeated N times makes a year of releases legible and funny. Also: he publishes an **annotated version** (slide + paragraph) after the talk, which doubles the talk's reach. | High. Ingredient 6 (models released since Nov 2025) can be one repeated factory "station" or one repeated prompt rendered per model. Publish an annotated version next to the YouTube upload. |
| 4 | **One number per slide (and the closing count)** | Google I/O 2024: Sundar Pichai closed by revealing Gemini had counted "AI" being said 121 times in the keynote. [TechCrunch](https://techcrunch.com/2024/05/14/google-mentioned-ai-120-times-during-its-i-o-keynote) | A single number, full screen, read aloud, then silence. Self-referential counts land well at the end. | High. Bilingual audience: a number needs no translation. E.g. live counter of "decisions the human took" vs "actions agents took" during the keynote itself. |
| 5 | **Dense reference deck published as PDF, separate from the stage deck** | Benedict Evans, "AI eats the world" (Nov 2025, ~90 slides), updated as "AI Questions" in 2026. [ben-evans.com/presentations](https://ben-evans.com/presentations) | Data-heavy charts live in a downloadable deck; the stage version keeps only the punchlines. | High for plan B: the Drive PDF can be the "reader's cut" with sources, while the stage deck stays sparse. Put the link in the closing QR alongside feedback. |
| 6 | **Lessig / Takahashi method (rapid, one word or one image per slide)** | Lessig method: Lawrence Lessig; best-known applied example is Dick Hardt, "Identity 2.0", OSCON 2005 keynote. [Boing Boing](https://boingboing.net/2005/10/03/identity-20-thoughtp.html). Takahashi method: Masayoshi Takahashi (RubyConf origin), huge text only. [Wikipedia](https://en.wikipedia.org/wiki/Takahashi_method). Both pre-date 2024; no confirmed 2024–2026 headline keynote found using them (`source-gap`). | 100–200 slides in 30 min, each slide one English word synced to French speech. | Very high for a bilingual room: the French speech carries the argument, the English word on screen is the anchor (and the YouTube thumbnail-able frame). Use in 1–2 bursts (e.g. listing what developers already saw: `.env`, `bill x3`, `caught up in a month`, `invented architecture`), not the whole talk. |
| 7 | **One strong conceptual frame repeated as a diagram** | Andrej Karpathy, "Software Is Changing (Again)", YC AI Startup School, June 2025 (~40 min): Software 1.0/2.0/3.0, "LLMs as operating systems", and the **autonomy slider** / Iron Man suit (augmentation vs autonomous agent). [Latent Space annotated slides](https://www.latent.space/p/s3), [YouTube](https://www.youtube.com/watch?v=LCEmiRjPEtQ), [talk notes](https://ikyle.me/blog/2025/andrej-karpathy-software-is-changing-again) | A single reusable visual (slider) that comes back in every chapter. | Very high: "autonomy slider" maps directly to HITL vs agents-at-the-controls, with the setting depending on environment (regulated / industrial / startup). The 3D factory can expose that slider literally. Cite Karpathy as the source of the slider idea. |
| 8 | **Mission-control vocabulary + live-built artifact** | GitHub Universe 2025 (Oct 28–29): "Agent HQ" with a **Mission Control** view across agents (assign, watch, review, agent identity and policy). [GitHub blog](https://github.blog/news-insights/company-news/welcome-home-agents/) | The industry already names the human role "mission control"; a control tower in the factory is not a stretch metaphor for this audience. | High. Combine with a **live-built artifact**: a knowledge graph or swarm that starts at minute 0 and is "delivered" at minute 28 (see section 3). |

Audience participation without Wi-Fi: Poll Everywhere states it has no offline mode; web polling tools depend on the audience's own data plan. [Poll Everywhere](https://www.polleverywhere.com/use-cases/best-polling-tools-conferences-and-events). Options that do not depend on venue Wi-Fi:
- **Show of hands / stand up** ("stand up if an agent pushed code you did not read this week"), with the result typed live by the speaker into a slide counter (one keypress per bucket).
- Phone poll as a bonus only, with a **pre-captured results slide** if the poll stalls.
- Recorded-for-YouTube note: show-of-hands is invisible in a screen capture, so the speaker must say the result aloud and show it on the slide.

---

## 2. Technical stack options (offline, PDF, learning curve, version)

Versions: npm `latest` on 2026-11-21.

| Tool | Version (date) | Offline readiness | PDF export (plan B for Drive) | Learning curve | 3D / video notes |
|---|---|---|---|---|---|
| **reveal.js** | 6.0.2 (2026-09-10); React wrapper `@revealjs/react` 0.2.2 | Full, if installed from npm and built with Vite (6.0 switched build to Vite; needs Node >= 22.12 to build). Avoid CDN links in the HTML. [Releases](https://github.com/hakimel/reveal.js/releases) | Built-in `?print-pdf` + Chrome "Save as PDF", or `decktape` 3.17.0 (Node, headless Chromium). | Low (HTML/CSS/JS). | Plain `<video>` and a three.js canvas per slide or as a persistent background; events `slidechanged` drive the scene. Speaker view: `S` key, popup window. 6.0 breaking changes: plugin paths moved to `dist/plugin/`, `.esm.js` -> `.mjs`. |
| **Slidev** | 53.1.0 (2026-11-05) | Good after config: fonts default to Google Fonts; set `fonts.provider: none` and ship local font files. `slidev build` produces a static SPA; `presenter: build` keeps presenter mode in the build. [Fonts](https://sli.dev/custom/config-fonts) | `slidev export` via `playwright-chromium` (1.65.1); `--wait` and `--timeout` for heavy slides; PDF, PNG, PPTX. [Exporting](https://sli.dev/guide/exporting) | Low–medium (Markdown + Vue components). | 3D via TresJS (`@tresjs/core` 5.12.0, Vue renderer for three.js) or vanilla three.js inside a component. Presenter view at `/presenter`. Sync between presenter tab and audience tab in a static build: `unverified`, test in dry-run. |
| **Spectacle** | 10.2.4 (2026-10-27) | Full when bundled locally (React app). | Print/export mode exists, then browser print; quality with WebGL `partial`, `unverified`. | Medium (React + its layout primitives). | Natural host for react-three-fiber since it is React. Presenter mode in a second window. |
| **Motion Canvas** | 3.17.2 (2024-12-14); 3.18.0-alpha.0 (2025-02-16) | Runs locally (Vite editor). | No PDF; export image sequences / video, then assemble stills (e.g. ImageMagick or Chromium print of an HTML gallery; no Python). | Medium–high (generator-based TS animation API). | 2D vector animation, not 3D. Has a Presentation Mode with `beginSlide` stops. [Docs](https://motioncanvas.io/docs/presentation). Release cadence stalled since early 2025: use it to **render** explainer clips, not as the live deck engine. |
| **three.js** | 0.187.0 / r187 (2026-10-30) | Full (npm). | N/A (capture poster frames for the PDF). | Medium. | Prefer `WebGLRenderer` for stage stability on Linux; `WebGPURenderer` is available but adds a variable. |
| **react-three-fiber + drei** | `@react-three/fiber` 9.8.2, `@react-three/drei` 10.7.9, `@react-three/postprocessing` 3.2.2, `r3f-perf` 7.2.3 | Full. | N/A. | Medium (React + three.js concepts). | Best ergonomics for an interactive factory (instancing helpers, `frameloop="demand"`, `<Bvh>`, `<PerformanceMonitor>`). |
| **`<model-viewer>`** | `@google/model-viewer` 4.4.0 (2026-10-09) | Needs care: Draco decoder and KTX2 transcoder are loaded **on demand from a Google CDN by default**. Self-host them and set `ModelViewerElement.dracoDecoderLocation` / `ktx2TranscoderLocation` **before** the first element is created. [Loading docs](https://modelviewer.dev/examples/loading/) | N/A (poster attribute = the PDF frame). | Very low (one HTML tag). | Fastest path to show one GLB object from the speaker's catalogue (ingredient 9) with orbit + auto-rotate + `poster`. |
| **Spline (exports)** | `@splinetool/runtime` 2.0.211 (2026-11-20), `@splinetool/react-spline` 4.2.0 | Possible with the **self-hosted** export (ZIP with runtime and assets) or by downloading the `.splinecode` file and loading it locally. Default embeds load from `prod.spline.design`. [Self-hosted export](https://docs.spline.design/exporting-your-scene/web/exporting-as-self-hosted-project), [runtime](https://www.npmjs.com/package/@splinetool/runtime) | N/A. | Low (visual editor, SaaS). | Pretty fast; but the editor is a closed SaaS and plan limits (watermark on free plan) are `unverified`. Verify with DevTools "Offline" that no request leaves the laptop. |
| **Theatre.js** | `@theatre/core` / `@theatre/studio` 0.7.2 (2024-05-19) | Full (npm). | N/A. | Medium. | Visual timeline/keyframe editor for three.js camera moves. Public releases stalled since 2024; development announced as moved to a private repo; studio license reported as AGPL-3.0 (`unverified`). Use only at authoring time and bake the animation, or use **GSAP** 3.15.1 (no-charge standard license) for camera tweens instead. |
| **Remotion** | 4.0.545 (2026-11-18) | Renders locally with Node + headless Chrome (first run downloads a Chrome headless shell, do it before the trip). | N/A (it produces MP4/WebM). | Medium (React). | Ideal to pre-render the cold-open film, sped-up swarm runs with overlays, before/after splits, counters. License: free for individuals and small companies, paid company license above a headcount threshold, see remotion.dev/license (`unverified` for the speaker's company size). |
| **3d-force-graph** | 1.80.2 (2026-11-05); `three-forcegraph` 1.43.6 | Full (npm). | N/A. | Low. | See section 3.3. [Repo](https://github.com/vasturiano/3d-force-graph) |
| **decktape** | 3.17.0 (2026-10-19) | Full. | Generic HTML-deck to PDF (reveal.js, Slidev generic mode, others). | Low. | Node tool, fits the "no Python" rule. |
| **asciinema-player** | 3.18.1 (2026-11-15) | Full (JS + CSS, local `.cast` file). | N/A. | Low. | Terminal recordings that stay **sharp at any resolution**, with `speed` and `idleTimeLimit`; better than an MP4 of a terminal on a projector. |

Recommendation (one line): **reveal.js 6 or Slidev** as the deck shell, **vanilla three.js or r3f** for the factory/swarm, **`<model-viewer>`** for catalogue objects, **Remotion + ffmpeg** for pre-rendered video, **decktape/Playwright** for the Drive PDF. Avoid Theatre.js and Motion Canvas as live dependencies (stalled releases). Spline only via self-hosted export.

PDF plan B rule: every 3D or video slide gets an explicit **poster frame** (PNG rendered from the same scene at the key moment) that is what the PDF shows. Do not rely on headless capture of a WebGL canvas (frame timing and GPU in headless mode vary; `unverified` per stack).

---

## 3. Concrete 3D ideas for the theme

### 3.1 Isometric agent factory (backbone scene)
- **Scene:** orthographic camera at isometric angle; conveyor belts carrying "tickets" (tasks); **stations = agents** (architect, coder, tester, reviewer, security, FinOps); a **control tower = HITL** with gates the human opens or closes.
- **Autonomy slider (after Karpathy):** one key changes the environment preset: `regulated` (gates at every station, slow, zero incidents), `industrial` (gates at release and safety), `startup` (one gate before prod). On-screen overlays: throughput, cost, incidents. This turns "the balance depends on the environment" into a visible mechanic.
- **Handing threads to the day:** each station is labelled with a session of the day (context engineering, hypergraph, memory with graphs, 7 principles of agentic engineering, laptop as perimeter, latency/cost/quality, platform, CLI for LLMs, observability). Final camera pull-back shows the whole floor = the day's agenda.
- **Assets:** the speaker's own GLB catalogue (ingredient 9) first; otherwise CC0 low-poly packs (Kenney, Quaternius, Poly Pizza; exact pack names `unverified`). Compress with `@gltf-transform/cli` 4.5.1 (`gltf-transform optimize in.glb out.glb --compress meshopt --texture-compress webp`), Node only.
- **Building blocks:** `InstancedMesh` for tickets and workers, `drei` `<OrthographicCamera>`, `<Instances>`, `<Text>` (bundle the font file locally), GSAP or baked keyframes for camera moves per slide.

### 3.2 Swarm simulation: autonomous vs supervised
- **Mechanic:** boids (separation / alignment / cohesion) heading to a goal; red "risk zones" (leaked secret, triple API bill, invented architecture). Key `A` = autonomous: fast, some agents drift into risk zones and turn red. Key `S` = supervised: gates and a "shepherd" force from the control tower; slower, compliant. Overlay counter: "decisions taken by a human: N".
- **References:** three.js official GPGPU birds example (`webgl_gpgpu_birds` in threejs.org/examples) for thousands of agents; for 200–2000 agents a CPU boids loop with a uniform-grid spatial hash and one `InstancedMesh` is enough and easier to control.
- **Determinism:** seed the random generator so the rehearsed run equals the stage run; the pre-recorded fallback is then visually identical.

### 3.3 Knowledge graph growing with the talk (3d-force-graph)
- **Mechanic:** start with one node ("code"); each chapter adds nodes (decision, evidence, dissent, cost, risk, memory) and links; at the end the graph is the decision graph / llm-wiki picture (ingredient 4) and the session titles light up as leaves.
- **Library:** `3d-force-graph` 1.80.2 (`graphData()` updated incrementally, `nodeThreeObject` for custom meshes, `linkDirectionalParticles` to show flow). [Repo](https://github.com/vasturiano/3d-force-graph)
- **Stage tip:** force layouts are non-deterministic and "jiggle". Precompute positions offline (run the simulation, save `x,y,z` to JSON) and load nodes with fixed positions (`fx,fy,fz`) or `cooldownTicks(0)`, then animate only the camera.

### 3.4 Live-built artifact ("the swarm worked while I talked")
- Launch a local multi-agent run at minute 0 (e.g. an h2a run on a toy task, fully local, no network); show progress as a small corner widget; reveal the result at minute ~28. Fallback: a seeded pre-recorded run of the same task played from a local file, cued by a key. Present it as "recorded this morning" if the fallback is used; do not imply it is live.

### 3.5 Performance tips for a projector and a recorded screen
- **Resolution:** design at 1920x1080. The laptop panel is 16:10 at 3072x1920: mirroring will letterbox or rescale. Set the output to **1920x1080 on the HDMI display** and present on that output (extend mode, presenter view on the laptop).
- **Pixel ratio:** cap `renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))`, or 1.0 if the GPU is integrated. On a 2x panel this alone can divide fill cost by up to 4.
- **Frame budget:** target 60 fps at 1080p with headroom: one draw call per instanced group, no shadow maps (bake lighting or use simple hemisphere + one directional light), postprocessing limited to one pass (or none). Use r3f `frameloop="demand"` on static slides and **stop the render loop / dispose** when the slide is not visible.
- **Preload** all GLB, textures, fonts and videos at deck load (loading spinners on stage are visible).
- **Contrast:** projectors wash out darks. Dark background is fine, but use a near-black (`#0b0d12`) with elements at high luminance, contrast ratio >= 7:1 for text, line widths >= 3 px, no thin grey-on-black. Avoid relying on red vs green alone (colour vision deficiency, washed-out reds); pair colour with shape or icon. Bloom and subtle gradients often disappear on projectors.
- **Motion:** slow camera moves (2–4 s eases). The YouTube recording via Google Meet will drop frames and compress fast motion heavily; fast swarms will turn to mush in the video.
- **Power:** plug in the charger; set the power profile to Performance; check `chrome://gpu` in the snap Chromium for "Hardware accelerated" on WebGL; hybrid-GPU laptops may route HDMI through the discrete GPU (test with the actual cable).

---

## 4. Video ideas and rights

### 4.1 Cold open and sound
- **Copyright on a recorded talk:** YouTube Content ID matches audio fingerprints, including music under speech or music played in a venue; a match can monetise, track or **block** the video, or require muting the segment. [YouTube Help](https://support.google.com/youtube/answer/6013276). A commercial song or a third-party viral clip with a commercial soundtrack in the cold open is a direct risk for the organizers' upload.
- **Third-party viral video (ingredient 1, "look what I can do"):** rights holder and soundtrack `unknown`. Options, from safest: (a) show a still frame + caption + source link, describe it orally; (b) play it **muted** with captions; (c) agree with the organizers that this segment is cut or muted in the YouTube edit (ask them before the talk).
- **Safe audio sources:** YouTube Audio Library (download from YouTube Studio; check per-track attribution terms); a track the speaker commissions or composes; pure sound design (factory hum, conveyor clicks, a single synth note) generated locally. AI-generated music: ownership and Content ID collisions are `unverified`; treat as risk, not as safe by default.
- **Volume:** normalise all clips to the same loudness (`ffmpeg -af loudnorm=I=-16:TP=-1.5:LRA=11`) so the sound engineer does not have to ride the fader.

### 4.2 Recorded agent swarm run, sped up
- Record a real multi-agent run (e.g. tmux with one pane per agent, or the h2a coordination view) with GNOME's built-in screencast (Ctrl+Shift+Alt+R) or OBS; or record terminals as asciinema casts (crisp, adjustable speed).
- Speed up with ffmpeg: `ffmpeg -i run.mp4 -vf "setpts=PTS/20,fps=30" -an run-x20.mp4`. Add a visible "x20" badge and a wall clock in a corner (Remotion overlay) so viewers know time is compressed.
- Encode for the snap Chromium: **VP9 WebM** (`-c:v libvpx-vp9 -b:v 0 -crf 32`) is safe; H.264 MP4 playback in distro/snap Chromium builds depends on bundled codecs (`unverified` for this install): test the exact files in the exact browser.

### 4.3 Before / after
- Split-screen: left "2024: me writing code" (screen recording of hand-written code), right "2026: me deciding" (decision log, review queue, approval gates). Same duration, same music bed; built in Remotion or with ffmpeg `hstack`/`xfade`.
- "Same task, two settings of the autonomy slider": supervised run vs autonomous run side by side, with counters for cost and incidents.

### 4.4 Playback mechanics
- Autoplay with sound in a browser deck needs a prior user gesture; a keypress on the clicker counts, but the very first clip after a page reload may stay muted. Launch Chromium with `--autoplay-policy=no-user-gesture-required` for the show profile.
- Keep video files local (relative paths, served by a local static server, not `file://` and not a CDN).

---

## 5. Stage-risk checklist

**Display**
- [ ] Test HDMI with the venue cable and the provided USB-C adapter; bring your own USB-C to HDMI adapter as backup.
- [ ] Force 1920x1080 at 60 Hz on the external output (GNOME Settings > Displays, Wayland); extend mode; presenter view on the laptop panel.
- [ ] Check the projector's native ratio on arrival (16:9 vs 16:10); have a 16:10 safe-margin check slide.
- [ ] Disable screen lock, screensaver, sleep on lid close; enable GNOME Do Not Disturb (no notifications on the projected or recorded screen).
- [ ] Close or log out of every app that could pop up (chat, mail, password manager prompts, updates). Hide `.env` files and terminals with secrets.

**Audio**
- [ ] Select the HDMI sink in GNOME Sound / PipeWire before the talk; test a clip at show volume with the sound engineer; know where the mute is.
- [ ] Fallback if HDMI audio fails: 3.5 mm jack to the desk (ask whether the venue has a jack input).
- [ ] Recording: Chromium on Linux captures audio only when sharing a **tab** in Google Meet, not the whole screen (`unverified`, test). If whole-screen share is used, the YouTube video may have no clip audio except via the room mic. Decide with the organizers.

**Recording (Google Meet capture)**
- [ ] Meet capture needs network: the **recording** depends on Wi-Fi even if the talk does not. Ask organizers about their fallback; run a local recording too (OBS or GNOME screencast at 1080p) and hand over the file after the talk.
- [ ] Wayland screen sharing goes through the xdg-desktop-portal picker: rehearse the exact share flow (which window or tab, presenter view not shared).
- [ ] Assume low frame rate in the capture: avoid fast motion on key messages; repeat key numbers orally.

**Deck and presenter**
- [ ] Deck runs from a local static server on localhost (e.g. `vite preview` or `npx serve` installed beforehand) with **Wi-Fi turned off** during the full dry-run.
- [ ] DevTools > Network: zero external requests (fonts, CDNs, Spline, model-viewer decoders, analytics).
- [ ] Fonts bundled as local files (`@font-face` with `woff2`), including French accents in the speaker notes and English glyphs on slides.
- [ ] Presenter view tested: notes, timer, next slide; sync between windows verified in the built version, not only in dev mode.
- [ ] Clicker: test key mapping (most send PageUp/PageDown or arrows; some send `B`/`.` for black screen, `F5`/`Esc`); bring spare battery; keyboard fallback. Map one key to "play fallback video".
- [ ] Every live element (agent run, swarm, graph) has a fallback clip one keypress away, rehearsed at least once in the dry-run.
- [ ] Timing: chapter markers in the presenter notes with target clock times; droppable modules marked with a skip key (e.g. a hidden slide link jumping past the module).

**Browser and performance**
- [ ] Use a dedicated Chromium profile for the show (no extensions, no sync, no saved tabs). The installed Chromium is a snap: snap confinement can restrict access to files outside `$HOME`; keep the deck under `$HOME`.
- [ ] `chrome://gpu`: WebGL hardware accelerated; charger plugged in; performance power profile.
- [ ] Freeze software: no `apt`/`snap refresh` in the week of the talk (`snap refresh --hold` for Chromium until 2026-11-28).

**Plan B**
- [ ] PDF export with poster frames for every 3D and video slide, uploaded to Google Drive and on a USB stick; tested on another machine.
- [ ] Videos also uploaded to the same Drive folder (playable from any laptop if the speaker's laptop fails).
- [ ] Closing slide with the feedback QR code (required by the organizers) present in the PDF too; QR tested from the back of the room at projector size.

---

## Sources (accessed 2026-11-21)

- Apple WWDC25 keynote video: https://developer.apple.com/videos/play/wwdc2025/101/ ; MacRumors: https://www.macrumors.com/2025/06/09/wwdc-2025-live-coverage/
- NVIDIA CES 2025 keynote: https://blogs.nvidia.com/blog/ces-2025-jensen-huang/
- OpenAI, Codex at DevDay: https://developers.openai.com/blog/codex-at-devday/ ; Simon Willison DevDay live blog: https://simonwillison.net/2025/Oct/6/openai-devday-live-blog/
- Google Cloud Next 2025 developer keynote recap: https://cloud.google.com/blog/topics/google-cloud-next/next25-developer-keynote-recap
- Meta Connect 2025 demo failure: https://techcrunch.com/2025/09/19/meta-cto-explains-why-the-smart-glasses-demos-failed-at-meta-connect-and-it-wasnt-the-wi-fi/ ; https://www.uploadvr.com/meta-explains-why-connect-2025-keynote-live-demos-failed/
- Simon Willison, pelicans talk: https://simonwillison.net/2025/Jun/6/six-months-in-llms/ ; https://www.ai.engineer/talks/YpY83-kA7Bo-llm-pelican-benchmark
- Google I/O 2024 "AI" count: https://techcrunch.com/2024/05/14/google-mentioned-ai-120-times-during-its-i-o-keynote
- Benedict Evans presentations: https://ben-evans.com/presentations
- Lessig method / Identity 2.0: https://boingboing.net/2005/10/03/identity-20-thoughtp.html ; Takahashi method: https://en.wikipedia.org/wiki/Takahashi_method
- Karpathy, Software Is Changing (Again): https://www.latent.space/p/s3 ; https://www.youtube.com/watch?v=LCEmiRjPEtQ ; https://ikyle.me/blog/2025/andrej-karpathy-software-is-changing-again
- GitHub Agent HQ: https://github.blog/news-insights/company-news/welcome-home-agents/
- Poll Everywhere (no offline mode): https://www.polleverywhere.com/use-cases/best-polling-tools-conferences-and-events
- reveal.js releases: https://github.com/hakimel/reveal.js/releases
- Slidev exporting: https://sli.dev/guide/exporting ; fonts: https://sli.dev/custom/config-fonts
- Motion Canvas presentation mode: https://motioncanvas.io/docs/presentation
- model-viewer loading / decoders: https://modelviewer.dev/examples/loading/
- Spline self-hosted export: https://docs.spline.design/exporting-your-scene/web/exporting-as-self-hosted-project ; runtime: https://www.npmjs.com/package/@splinetool/runtime
- Theatre.js repo: https://github.com/theatre-js/theatre
- 3d-force-graph: https://github.com/vasturiano/3d-force-graph
- YouTube Content ID claims: https://support.google.com/youtube/answer/6013276
- npm registry (versions): https://registry.npmjs.org/
