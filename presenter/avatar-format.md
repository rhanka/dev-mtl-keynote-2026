# Avatar asset and timing format

Shared by the drawn presenter (`presenter/`, default avatar of the deck) and the realistic avatar of the cinematic
mode (`cinematic/`, Ctrl+Shift+X). Agreed by the cinematic-mode agent and the presenter agent on 2026-11-22 (`cinematic/docs/avatar-contract.md`): this
file wins for the track and the runtime, the cinematic document for the `.glb`.

Speech is authored once (`presenter/script.json`, optional recordings); both avatars read the same track.

## 1. Timing track: one JSON per chapter and language

Written by `node presenter/tools/build.mjs` to `presenter/dist/tracks/<slide>.<view>.<lang>.json`; the same object is
available at runtime as `Presenter.state().track`.

```json
{
  "version": 1,
  "id": "usine.y26",
  "lang": "fr",
  "audio": "../audio/usine-y26.fr.m4a",
  "voice": "recorded",
  "duration": 17.42,
  "text": "2026 : l'usine agentique. …",
  "sentences": [ { "t": 0.4, "d": 1.9, "text": "2026 : l'usine agentique.", "i": 0 } ],
  "visemes":   [ { "t": 0.0, "d": 0.4, "v": "sil" }, { "t": 0.4, "d": 0.08, "v": "DD" } ],
  "visemeSource": "text",
  "mouth": { "fps": 25, "o": "0037985…", "w": "5542101…" },
  "cues": [ { "t": 6.1, "type": "gesture", "name": "point", "target": "slide" } ]
}
```

| Field | Meaning |
|---|---|
| `id` | `<slide>.<view>` of the deck catalog. A sentence is addressed as `id + "." + (i + 1)`. |
| `audio` | path relative to the track file (m4a/AAC today), or `null`: no recording, the host clock runs alone. |
| `voice` | `recorded` (the speaker), `synthetic` (cloned from the speaker), `test` (stock synthetic voice), or `null`. |
| `duration` | seconds the chapter lasts, silence at the end included. Times below are seconds from the audio start. |
| `sentences` | sentence windows; index `i` is the same in French and English (French audio can drive English subtitles). |
| `visemes` | contiguous list, the 15 Oculus/OVR ids: `sil PP FF TH DD kk CH SS nn RR aa E I O U`. |
| `visemeSource` | `text` (letters spread over each sentence window, no recording), `text+marks` (same, sentence windows taken from the pauses of the recording), `aligned` (phoneme alignment; not produced yet). |
| `mouth` | only with a recording: one digit 0–9 per frame, `o` = opening (energy), `w` = rounding (low zero-crossing rate). Optional for consumers. |
| `cues` | `gesture` (`name`, optional `target`), `gaze` (`target`), `emotion` (`name`). |

Gesture names: `idle`, `talk`, `point` (target `slide`, `left`, `right` or a slide-specific id), `open`, `nod`,
`shrug`, `wave`, `count1`…`count3`. Gaze targets: `audience`, `slide`. Emotions: `neutral`, `smile`, `surprise`.
An avatar ignores what it cannot do (the drawn character shows `count*` as a raised hand).

## 2. Runtime

The host page (`presenter.js`) owns the audio element and the clock; an avatar never plays audio.

- Same document: `Presenter.state()` → `{ id, t, playing, rate, voice, subs, track, … }`, `Presenter.on(fn)`.
- Window messages with `source: 'presenter'`, always posted to the deck page itself (the cinematic loader listens
  there) and to any window registered with `Presenter.pipe(targetWindow)`:
  `{ type: 'speak', track, t }` at each chapter start and after each seek, `{ type: 'clock', id, t, playing, rate }`
  about ten times per second, `{ type: 'stop' }` at the end of the run.
- One avatar at a time: a mode that shows its own avatar calls `Presenter.avatar(false)` and `Presenter.avatar(true)`
  when it leaves. The notice of `#pz-note` (avatar / synthetic voice) must stay visible in every mode.

## 3. Realistic avatar file (cinematic mode)

- One binary glTF 2.0 (`.glb`), Y up, +Z forward, metres, feet at the origin, one skin.
- Bones: VRM 1.0 humanoid names (`hips`, `spine`, `chest`, `neck`, `head`, `left/rightUpperArm`, `LowerArm`, `Hand`,
  `UpperLeg`, `LowerLeg`, `Foot`; fingers and eyes optional).
- Morph targets: `viseme_sil` … `viseme_U` (the 15 ids above), plus the 52 ARKit names when available; minimum
  `jawOpen`, `eyeBlinkLeft`, `eyeBlinkRight`, `mouthSmileLeft`, `mouthSmileRight`, `browInnerUp`.
- Optional clips: `Idle`, `Walk`, `Talk`.
- Budget: ≤ 60k triangles, ≤ 2 textures of 2048 px, ≤ 8 MB. No Draco, no meshopt, no KTX2 (decoders are not bundled).
  T- or A-pose; Mixamo bone names are mapped. Check with `cinematic/tools/check-avatar.mjs <file.glb>`.
- Today the cinematic mode reads `visemes`, `duration`, `text` and `point` gestures; `mouth`, `sentences`, gaze and
  emotion cues are ignored there.
- `asset.extras`: `{ "subject": "…", "consent": "owner-validated <date>" | "pending", "source": "…", "licence": "…", "synthetic": true }`.

## 4. Where files live, and what is public

| Material | Folder | In git | Published on the site |
|---|---|---|---|
| Raw voice takes, reference readings, source photos and videos, scans, voice-training data, any voice model | `presenter/private/` | no (ignored) | never |
| Realistic avatar `.glb` before the speaker has validated it | `presenter/private/avatar/` | no | no |
| Final narration audio, encoded (`audio/*.m4a`) | `presenter/dist/audio/` only after `--publish-voice` | his decision | yes, once validated by him |
| Realistic avatar `.glb` after validation | folder chosen by the cinematic mode | his decision | yes, once validated by him |
| Timing tracks, WebVTT, script text, drawn avatar code | `presenter/dist/`, `presenter/src/`, `presenter/script.json` | yes | yes (text of the narration becomes public) |
| Test audio (`*.test.m4a`, stock flite voice) | `presenter/preview/` only | no | no |
