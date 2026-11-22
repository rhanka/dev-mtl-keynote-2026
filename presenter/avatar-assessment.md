# Presenter avatar: what "GTA6-like" means by 27 November, and the plan

Written 2026-11-22 for the /dev/mtl 2026 keynote (2026-11-27). Target machine: laptop with an AMD Radeon 8060S
(integrated, "Strix Halo"), Chrome, the avatar beside WebGL slides, 60 fps, offline.

Status words used below: `verified` = page read on 2026-11-22; `search` = seen in search results on 2026-11-22, the
primary page was not read; `memory` = from the author's prior knowledge, not re-checked; `estimate` = an estimate of
effort, not a measurement.

## 1. Assessment

A character at the level of a current AAA console game is not reachable in a browser by the 27th, and the renderer
is not the reason. What makes such a character is the asset and its animation: a scanned and hand-finished head,
several hundred facial shapes, strand hair, layered skin shading, performance capture, months of work by a team.
three.js on the Radeon 8060S can draw one 60k-triangle skinned character with 52 morph targets at 60 fps
(`estimate`, to be measured, see §5); it cannot produce the asset.

What is reachable, in decreasing order of certainty:

1. The drawn character of the bio slide, animated (mouth, blinks, gaze, gestures). Built, see `README.md`. It is
   non-realistic, so nobody can mistake it for a recording.
2. A recognisable 3D game-style character (previous console generation look) from his photos, in the hidden
   cinematic mode. Feasible in two to three working days if started now (`estimate`); likeness is the weak point.
3. A photoreal face: only as pre-rendered video or as a Gaussian-splat head. Both need local Python tools on a GPU
   they support, or an upload of his face and voice to a third party. Neither is certain by the 27th.

## 2. Options compared

Hours are `estimate`s for one person who has not done it before on this machine. "Leaves the machine" assumes the
tool named; every cloud product would receive his face and/or voice.

| Option | He supplies | Tools (licence) | Leaves the machine? | Cost | Hours | Result | Failure mode on stage |
|---|---|---|---|---|---|---|---|
| **A. Drawn character** (bio slide), Canvas2D, lip track from the recording | his voice, or nothing | this repo (`presenter/src/avatar.js`, copied from `slides/bio/src/art.js`) | no | 0 | done | cartoon, clearly synthetic, about 0.1 ms per frame in software rendering | none specific: no WebGL, no network, no asset to load |
| **B. Pre-rendered photoreal talking head** (video with alpha, played in a corner) | 2–3 min front video (kit §5.3) + final audio | local, Python: LivePortrait, MuseTalk, Hallo, EchoMimic (licences `memory`: code permissive for some, face-detection weights often non-commercial; to check per tool before use). Cloud: HeyGen, Synthesia, D-ID (paid, account) | local tools: no. Cloud: yes, face video + voice | local 0; cloud paid | 6–12, more if the AMD GPU is not supported by the tool (most assume CUDA) | photoreal head and shoulders, fixed framing, 25–30 fps video | lips slightly off, "uncanny" look; a re-timed chapter needs a re-render; video decode is cheap, low fps risk |
| **C. Real-time Gaussian-splat head** | 1 photo (LAM) or a multi-camera capture (GaussianAvatars) | LAM, aigc3d: one-shot animatable Gaussian head, code Apache-2.0, a WebGL renderer is announced, licence of the weights unresolved and FLAME dependency (`search`). GaussianAvatars: non-commercial, needs FLAME 2023 (`search`) | local: no | 0 | 10–20, uncertain | photoreal head, weak hair and shoulders, free viewpoint | splat sorting cost beside a WebGL slide; artefacts on teeth and hair; WebGPU paths not available everywhere |
| **D. MetaHuman-like character** | head scan or photos, Windows machine with Unreal Engine | MetaHuman Creator / Mesh to MetaHuman. Since UE 5.6 MetaHumans fall under the Unreal Engine EULA and Epic states they can be used with other engines and software (`search`; the licence pages returned a login redirect and a 403, not read). Hair grooms and skin shaders do not survive a glTF export | Mesh to MetaHuman historically ran in Epic's cloud (`memory`); 5.6 moved creation in-engine (`memory`) | 0 below Epic's revenue threshold | 15–30 | the best mesh-based face; in three.js it loses much of its look | export and re-shading not finished in time; licence wording to read before publishing on the web |
| **E. glTF body + ARKit blendshapes + viseme lip-sync in three.js** | 7–60 photos (kit §5.1, 5.4) | three.js (MIT, r170 already in the repo); TalkingHead by met4citizen as a reference (MIT per a third-party listing, `search`); character base from Blender + MPFB/MakeHuman (CC0 assets, `memory`), textures projected from his photos. Ready Player Me is closed since 2026-01-31 (`search`, several sources). Avaturn, MetaPerson: selfie upload to their cloud | Blender route: no. Selfie services: yes | 0 | 8–16 | recognisable game-style character, full body, gestures, real-time | likeness judged "not me"; needs WebGL beside the slide (shares the GPU) |
| **F. Photogrammetry / phone scan** | 60–90 photos or a phone scan | Meshroom (AliceVision, MPL-2.0, local; CUDA needed for dense steps, `memory`); RealityScan desktop (Windows, local, free under a revenue threshold, `memory`); Scaniverse (on-device, `memory`); Polycam, Luma, KIRI (cloud) | Meshroom, RealityScan, Scaniverse: no. Others: yes | 0 | 20+ (scan is static: retopology, rig, 52 shapes still to make) | accurate static bust; animation is the missing part | closed-mouth statue; not usable as a talking avatar without E on top |

"Resolution" in the sense of pixels is not the limit either: all of the above render at the canvas size (a corner
of a 1080p projector image, roughly 270 × 210 px in the default frame layout, 365 × 280 px at size L).

## 3. Recommendation

- **Plan B, the one that surely works: option A.** The drawn character with his recorded French voice. Already wired
  to the deck; without a recording it runs silent with subtitles while he speaks.
- **Plan A for the realistic rendering mode (Ctrl+Shift+X, folder `cinematic/`): option E**, a glTF character in the
  format of `avatar-format.md`, driven by the same timing tracks as the drawn one. If the likeness test fails by
  Tuesday evening, the cinematic mode uses a generic non-likeness character or none, and says so.
- **Photoreal (B or C) only after the 27th**, or earlier if he decides to (1) install a local Python tool outside the
  repository, or (2) send his face and voice to a paid service. Both are his decisions; nothing was installed and
  nothing was uploaded.

## 4. What the audience must be told

- The player shows a visible notice whenever an avatar is on screen or a voice is synthetic ("Avatar animé · voix
  enregistrée de l'orateur", "… voix de synthèse d'après la voix de l'orateur", "… voix de synthèse d'essai"). It is
  not part of the toolbar and does not auto-hide.
- YouTube (help page "Disclosing use of altered or synthetic content", `verified`): disclosure is required for
  AI-generated or altered content that seems realistic. Listed as not requiring disclosure: non-realistic content
  such as animation, and "Cloning one's own voice to create voice overs or dubs". Consequence: the drawn character
  with his recorded or cloned voice does not require the upload-time disclosure; a photoreal avatar of him saying
  things he did not record (options B, C, a realistic D/E) does, and the uploader (the organiser's channel) ticks it.
  https://support.google.com/youtube/answer/14328491
- Organiser: dev-mtl.ca is a client-rendered site; its pages returned no readable text to an automated fetch, and
  no code-of-conduct or recording policy text is in the repository's local copy of the site data. Status: `not
  covered`. To ask the organiser: is the keynote recorded and published, on which channel, and do they want a spoken
  mention of the synthetic avatar or voice.

## 5. What to test first (in this order)

1. On the stage laptop, real Chrome: run the deck with the drawn avatar and the fps overlay of the heaviest slide
   (`P` or `?fps=1` inside a slide). Expected: no visible change. The measurements made here ran in a headless
   Chrome; see `README.md` for which renderer.
2. Record the French narration of two chapters (kit §3), build with `--audio private` into a private folder, listen:
   this validates the microphone, the automatic sentence timing and the lip track before recording everything.
3. For plan A: a 60k-triangle glb with the morph targets of `avatar-format.md`, any free non-likeness character,
   loaded in the cinematic mode beside the heaviest slide on the Radeon 8060S: fps with and without it.
4. Only if he opts in: one local photoreal test from the seven photos of the minimal kit (LAM or LivePortrait) on a
   machine with a supported GPU, to judge likeness before spending more time.

## 6. Voice cloning tools (for options b and c of the recording kit)

All are local Python programs; none is in this repository and none was installed.

| Tool | Licence | French | Note |
|---|---|---|---|
| Chatterbox Multilingual (Resemble AI) | MIT for code and weights (`search`: model card and vendor page) | yes, 23 languages | zero-shot cloning from a few seconds of reference; vendor material mentions a built-in audio watermark (`memory`) |
| XTTS-v2 (Coqui) | Coqui Public Model Licence, non-commercial (`memory`) | yes | company closed in 2024, model still distributed (`memory`) |
| F5-TTS | code MIT, released weights CC-BY-NC (`memory`) | community fine-tunes | — |
| OpenVoice v2 (MyShell) | MIT (`memory`) | yes | tone-colour conversion on top of a base voice |

A cloned voice file is named `<chapter>.<lang>.syn.t<n>.wav`: the build then marks it `synthetic` and the notice
changes accordingly. Online cloning services (ElevenLabs and similar) would receive his voice samples: not used.

## Sources

- YouTube Help, disclosure of altered or synthetic content: https://support.google.com/youtube/answer/14328491 (`verified`)
- MetaHuman licence: https://www.metahuman.com/en-US/license , https://www.unrealengine.com/en-US/eula/mhc (not readable; summary from search results)
- TalkingHead: https://github.com/met4citizen/TalkingHead (`search`)
- LAM: https://github.com/aigc3d/LAM , weights question https://huggingface.co/3DAIGC/LAM-20K/discussions/2 (`search`)
- GaussianAvatars: https://arxiv.org/abs/2312.02069 ; FLAME licences https://flame.is.tue.mpg.de/modellicense.html (`search`)
- Gaussian splatting in browsers: https://arxiv.org/abs/2602.03207 (WebSplatter), https://arxiv.org/abs/2512.08478 (Visionary) (`search`)
- Ready Player Me closure: https://en.wikipedia.org/wiki/Ready_Player_Me , https://techcrunch.com/2025/12/19/netflix-acquires-gaming-avatar-maker-ready-player-me/ (`search`)
- Chatterbox: https://huggingface.co/ResembleAI/chatterbox , https://www.resemble.ai/chatterbox/ (`search`)
