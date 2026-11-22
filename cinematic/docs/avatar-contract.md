# Avatar contract (cinematic side)

Status: **agreed with the presenter agent on 2026-11-22** (proposal from this folder, five amendments from
`presenter/`, all accepted). The shared text is `presenter/avatar-format.md`; this file says what the cinematic mode
implements of it, and what the future scan must deliver. If the two files disagree, `presenter/avatar-format.md` wins
for the track and the runtime, this file wins for the `.glb`.

Two avatars, one script: the drawn bio character of `presenter/` is the default avatar of the deck; the realistic one
exists only inside the mode cinématique. Both read the same timing track, authored once.

## 1. The `.glb` the mode accepts

| Item | Rule | What the loader does when it is missing |
|---|---|---|
| Container | glTF 2.0 binary, one file, no external resource | the placeholder is used |
| Axes, unit | Y up, +Z forward (the face looks at +Z), metres, feet on the origin | the model is rescaled to 1.78 m and put on the ground from its bounding box |
| Skeleton | one skin, VRM 1.0 humanoid bone names: `hips spine chest neck head`, `left/right` + `UpperArm LowerArm Hand UpperLeg LowerLeg Foot` (optional: `upperChest`, `Shoulder`, fingers, eyes). Mixamo names (`mixamorig:LeftArm` …) are mapped | a missing limb bone stays in its rest pose; `stats().avatar.missingBones` lists them |
| Rest pose | T-pose or A-pose, limbs straight (the animation aims each limb bone at its child, so either works) | — |
| Morph targets | `viseme_sil viseme_PP viseme_FF viseme_TH viseme_DD viseme_kk viseme_CH viseme_SS viseme_nn viseme_RR viseme_aa viseme_E viseme_I viseme_O viseme_U`; minimum also `jawOpen eyeBlinkLeft eyeBlinkRight mouthSmileLeft mouthSmileRight browInnerUp`; the 52 ARKit names when the scan has them | absent targets are skipped: the mouth does not move |
| Clips (optional) | `Idle`, `Walk`, `Talk` (loops, in place). With `Idle` present the clips replace the procedural animation | procedural animation from the bone names |
| Budget | ≤ 60 000 triangles, ≤ 2 textures of 2048 px (PNG/JPEG/WebP inside the file; no KTX2, no Draco, no meshopt: those decoders are not bundled), ≤ 8 MB | — |
| `asset.extras` | `{ "subject", "consent": "owner-validated <date>" \| "pending", "source", "licence", "synthetic": true }` | shown by `Cinematic.stats().avatar.extras` |

The built-in placeholder (`assets/avatar-placeholder.glb`, written by `tools/make-avatar.mjs`, CC0-1.0) is a faceless
mannequin: 17 bones, 21 morph targets, about 11 900 triangles, no texture. It follows every rule above, so the scan
goes through the code path that is already exercised.

### Delivering the scan

1. The file stays in `presenter/private/avatar/` (git-ignored) until the speaker has seen it rendered and validated it.
2. Check it: `node cinematic/tools/check-avatar.mjs <file.glb>` (names, counts, budget, extras; no rendering).
3. Publish it next to the mode: `node cinematic/tools/embed-avatar.mjs <file.glb>` writes `cinematic/dist/avatar-scan.js`
   (the same bytes as a script, so that it also loads on `file://`), then add `data-avatar="cinematic/dist/avatar-scan.js"`
   to the loader tag. It is fetched only when the mode is first requested.

## 2. Timing track

One JSON per chapter and language, `presenter/dist/tracks/<slide>.<view>.<lang>.json`. The mode uses `visemes`
(the 15 ids), `duration`, `text` (only when `visemes` is empty: visemes are then derived from the letters, as the
presenter does with `visemeSource: "text"`) and the `gesture` cues `point` (targets `slide`, `left`, `right`) and
`talk`. `mouth`, `sentences`, `gaze` and `emotion` are ignored for now; the other gestures fall back to the talking
hands.

## 3. Runtime

The host page owns the audio element and the clock; the realistic avatar never plays audio.

- Messages with `source: 'presenter'` received by the deck window are forwarded by `loader.js` to the mode:
  `{ type: 'speak', track, t }`, `{ type: 'clock', id, t, playing, rate }`, `{ type: 'stop' }`.
- On entering, the mode calls `Presenter.avatar(false)` when `window.Presenter` exists, and `Presenter.avatar(true)`
  after leaving. It does not draw over the presenter's notice: the mode's layer has `z-index: 3`, so `#pz-note` needs
  a `z-index` of 4 or more (the deck's own bar is at 5). The mode also prints "avatar de synthèse" in its own corner
  line whenever its avatar is on screen.
- Without a presenter: `Cinematic.instance.speak(track)` plays a track on the mode's own clock (tests).

## 4. What is not covered

- No photo, video or likeness of the speaker was looked up or used anywhere in this folder.
- Clips `Idle` / `Walk` / `Talk`, texture maps, ARKit expressions beyond the six listed: code path written, not
  exercised by any file yet.
- Lip sync has been checked on the placeholder with `visemeSource: "text"` tracks only (no recording exists yet).
