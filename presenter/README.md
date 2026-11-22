# Presenter: autopilot, subtitles, avatar

A layer over the deck player (`deck/`) that plays the keynote by itself: it drives the deck chapter by chapter from a
bilingual script, shows subtitles, and animates the speaker's drawn character from the bio slide. It changes nothing
in `deck/`, `slides/` or `tools/`: it reads what the deck already exposes (`window.Deck.state()`, `.items()`,
`window.DECK`, `window.DECK_CATALOG`, the `#next` button, the slide iframes). Classic scripts only: it runs from
`file://` and from a static host, offline.

Defaults: French narration, French interface (it follows the deck's language button), English subtitles
(switchable FR / EN / off), avatar on, "frame" layout.

## Files

```
script.json              the narration: one entry per chapter (<slide>/<view>), fr and en sentences, cues. DRAFT.
src/timing.js            pure timing functions (browser + Node): durations, sentence windows, subtitle cues, WebVTT, visemes
src/presenter.js         the player layer: autopilot, toolbar, subtitles, timer, takeover rules, public API
src/avatar.js            the drawn character (copied from slides/bio/src/art.js), Canvas2D, mouth / blink / gaze / gestures
src/presenter.css        layouts (frame, overlay), subtitles, timer
tools/build.mjs          → dist/: presenter.js, presenter.css, script-data.js, vtt/, tracks/, timing.json, audio/ (if any)
tools/preview.mjs        → preview/: a private copy of the site with the presenter wired in (git-ignored)
tools/verify.mjs         end-to-end checks on the preview (full run, takeover, reorder, languages, keys)
tools/zones.mjs          overlay layout: which zones are free of slide content, per chapter
tools/fps.mjs            frame-rate cost of the avatar beside each slide; tools/gpu-shell.sh runs a tool on the hardware GPU
tools/cdp.mjs            small Chrome DevTools client (own window on a running Chrome)
kit-enregistrement.md    recording kit for the speaker (French)
avatar-assessment.md     realistic avatar: options, licences, plan A / plan B
avatar-format.md         timing track and .glb format shared with the cinematic mode
private/                 voice, photos, video, scans, voice models: git-ignored, never published
dist/                    build output without any recording (safe to publish)
```

## Use

| Control | Action |
|---|---|
| ▶ / ⏸, `Alt+P` | start / pause the autopilot from the chapter on screen |
| ⏮ ⏭, `Alt+,` `Alt+.` | previous / next sentence (also the way to stay in step when he speaks live) |
| − 1.00× +, `Alt+-` `Alt+=` | speed 0.6 to 1.6 (audio keeps its pitch) |
| Voix FR/EN, `Alt+V` | narration language: sets the recording used and the pace |
| 🔊 | sound on / off (off: same pace, silent: he speaks) |
| ST EN/FR/non, `Alt+S` | subtitle language, independent of the narration language |
| Avatar, `Alt+A` · S/M/L | avatar on / off, size |
| Cadre | layout: frame (nothing ever covers the slide) / overlay (full-size slide, positions per chapter) |
| Chrono, `Alt+T` | timer panel; double-click it or `Alt+W` to open it in its own window (second screen) |

The toolbar sits bottom-left and shows with the mouse, like the deck's. `Alt+` keys work on the page and, over http(s),
while the focus is inside a slide; from `file://` a browser does not let the page listen inside the slide frames, so
use the toolbar there. URL options (after `#`, joined with `&`): `auto=1`, `voice=fr|en`, `subs=fr|en|off`,
`sound=0|1`, `speed=1.2`, `avatar=0|1`, `size=s|m|l`, `layout=frame|overlay`, `takeover=pause|follow`.

**The human always takes over.** Any navigation that is not "one chapter forward" (previous, a jump, the organiser, a
header click) puts the narration on hold: sound and subtitles stop, the play button turns orange, and pressing it
restarts the narration of whatever chapter is on screen. One chapter forward (→, space, click) is a skip: the
narration jumps with it and keeps going. The running order is read from the deck every tick, so reordering or
unticking chapters in the organiser reorders the narration and the remaining time at once.

**Timer.** Remaining time at the current speed, elapsed time, total of the script against the 30-minute slot, projected
end, the sentence being said in both languages, the next sentence, the chapter list with durations.

**Subtitles.** At most two lines of 42 characters, white on navy, 2.35 % of the window width (about 45 px on a 1080p
projector). In the frame layout they sit in a band under the slide. In the overlay layout each chapter has a
position (`subs.pos` in `script.json`: `bottom` or `top`), proposed by `tools/zones.mjs` from screenshots; a chapter
with no free band is flagged `covers: true`.

**Notice.** Whenever the avatar is on screen or a voice is synthetic, a small notice stays visible next to the avatar
("Avatar animé · voix enregistrée de l'orateur" / "… voix de synthèse d'après la voix de l'orateur" / "… voix de
synthèse d'essai" / "… sans voix"). It is not part of the toolbar and does not hide.

## The script

`script.json` → `node presenter/tools/build.mjs`. Fields are described in its `_fields` line. Rules:

- `fr[i]` and `en[i]` say the same thing; the build fails if the two arrays differ in length.
- Without a recording a sentence lasts `words × 60 / 130` s in French (140 in English) plus pauses; with a recording
  the sentence windows come from the pauses found in the audio (≥ 0.24 s), snapped to the expected position.
- `advance: "slide"` + `hold`: for a slide that plays by itself (bio). The autopilot freezes it (`pause` message) on
  its settled frame while the narration of the period finishes, then releases it (`resume`).
- `check`: what the speaker must confirm; not shipped to the browser.

`build.mjs` prints the totals and writes `dist/timing.json` (full and short version, per slide, cut list, and
`shortDeckHash`: a `#deck=…` link fragment that disables the cut chapters in the organiser).

## Recordings

Layout and naming: `kit-enregistrement.md`. Build with the voice into a private folder, never into `dist/`:

```
node presenter/tools/build.mjs --audio private --out presenter/private/build
node presenter/tools/preview.mjs --audio private          # private copy of the whole site, to listen and check
```

`--audio private` into `presenter/dist` is refused unless `--publish-voice` is added: that flag is the moment his
voice becomes public. Each file is decoded with ffmpeg, analysed (25 frames per second: energy → mouth opening,
zero-crossing rate → rounding), cut into sentence windows, and encoded to AAC (m4a, 96 kb/s mono) without metadata.
`--audio test` generates a stock synthetic voice (ffmpeg `flite` filter, voice "slt") for three chapters, marked
`test`; it reads French text with English rules and is a timing signal, not French speech.

WebVTT: `dist/vtt/deck.voice-<fr|en>.subs-<fr|en>.vtt` for the default order (for a video of the run), and one file
per recorded chapter.

## Integration (three edits, none made here)

1. `tools/build-site.mjs`, after `deck-catalog.js` is written:
   `spawnSync(process.execPath, ['presenter/tools/build.mjs', '--out', path.join(out, 'presenter'), '--catalog', path.join(out, 'deck-catalog.js')], { stdio: 'inherit' })`
2. `deck/index.html`: `<link rel="stylesheet" href="presenter/presenter.css">` in the head, and after `deck.js`:
   `<script src="presenter/script-data.js"></script><script src="presenter/presenter.js"></script>`
3. `tools/harden-site.mjs`: its cache-busting regexp only matches root-level files (`[\w.-]+`); allow a folder
   (`[\w./-]+`) so that `presenter/*.js` gets a content hash too. The CSP already allows same-origin scripts and media.

Nothing else is required. Three optional improvements, each replacing a workaround:

- `Deck.next()` and `Deck.go(slide, view)` in `deck.js`: today the autopilot clicks `#next`.
- A `hold` / `release` message in the bio slide (or `play` accepting a period): today the autopilot uses the
  visibility messages `pause` / `resume` to freeze it, which also stops the line boil while frozen.
- The deck's own bar (bottom-right) shows over the avatar when the mouse moves; moving it up by the avatar height
  in the frame layout would avoid that (`body.pz-frame #bar { bottom: … }`).

What becomes public once integrated: the text of `script.json` (both languages), the timing tracks, the drawn avatar.
No recording is in `dist/`.

## Verification

`node presenter/tools/preview.mjs && node presenter/tools/verify.mjs tests file|http` and
`node presenter/tools/verify.mjs run file|http frame|overlay`. Results of the last runs: see the end of this file.

### Results, 2026-11-22

Run on `presenter/preview/` (the deck and the six built slides as they were that evening, 49 chapters), 1920 × 1080.

| Check | Where | Result |
|---|---|---|
| Full automatic run, frame layout, speed 1.6, test voice on 3 chapters | `file://`, throwaway headless Chrome on the Radeon 8060S | 49 / 49 chapters in deck order, stops by itself, a subtitle in every chapter, no console message, 425 s |
| Full automatic run, overlay layout | `http://127.0.0.1`, headless Chrome of the workstation (software rendering) | same checks pass |
| Reordered and reduced deck (`#deck=usine:y26,y22,-y25;journee:agenda`) | both | narration follows that order and stops |
| Manual next while playing | both | skip: narration jumps, keeps playing |
| Manual previous while playing | both | hold: clock, sound and subtitles stop; play restarts the chapter on screen |
| Pause, previous / next sentence, speed | both | pass |
| French pace + English subtitles, English pace + French subtitles, off | both | same sentence index, text in the chosen language |
| Toolbar language follows the deck's FR/EN button | both | pass |
| Untick a chapter / move a slide in the organiser | both | order and remaining time follow |
| `Alt+P` with the focus inside a slide | http: pass · `file://`: not received (expected, toolbar instead) |
| Avatar off | both | canvas hidden, no frame drawn |
| Frame layout geometry | both | avatar box, subtitle band and stage do not intersect |
| Avatar cost beside each slide (deck page frame rate, 12 s of autoplay per slide) | Radeon 8060S, headless | 60 fps with and without the avatar on all six slides, longest frame 17 ms, avatar draw 0.10–0.12 ms per frame |
| Overlay zones (`zones.mjs`, one screenshot per chapter) | — | a subtitle band free of slide content in 5 of 49 chapters, a free avatar corner in 24: the frame layout is the only one that never covers content |

Not verified: a real Chrome window on the projector (all runs are headless); sound through the room system; the timer
in its own window; a real recording of the speaker (only the stock test voice went through the audio path); Firefox
and Safari; the published site (nothing was integrated or published). The frame-rate figure is the deck page's
`requestAnimationFrame` rate, not a per-slide GPU profile.

Known limits: the bio slide plays by itself in 60 s while its drafted narration needs 2 min 14 s at 130 words per
minute, so the picture is frozen 7 to 15 s per period while the text finishes. A chapter that needs two "next"
presses inside the slide (decision / decide: tick, then next) advances after a 4.5 s retry.
