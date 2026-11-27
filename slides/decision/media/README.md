# media/ — the clip of the first chapter ("blind", left half)

| File | What |
|---|---|
| `five-options.mp4` | 18.7 s, 1920×784 (2.45:1, letterbox bars cropped), 30 fps, H.264 High + AAC stereo 128 kb/s (English original), `+faststart`, about 6.5 MB |
| `five-options.fr.m4a` | 18.70 s, AAC stereo 128 kb/s 44.1 kHz, `+faststart`, about 303 KB (French dub of France, aligned to `five-options.mp4`) |
| `five-options.jpg` | poster frame (the five numbered options) |
| `five-options.en.vtt` | English subtitles: transcript of the original audio |
| `five-options.fr.vtt` | French subtitles: transcript of the French dub (France, Dubbing Brothers, 2007) |
| `test-clip.webm`, `test-clip.gif` | generated test patterns (never published: `tools/build-site.mjs` skips `test-*`) |

## Provenance

- Work: *The Simpsons Movie* (2007), 20th Century Fox (now 20th Century Studios, The Walt Disney Company). Oval Office
  scene: "So here is our chance to kick some ass for Mother Earth" … "I was elected to lead, not to read. Number three!"
- Passage asked by the speaker (24 Nov 2026): the sequence that starts at 0:40 of
  `(designated upload: address in the private presenter/private/clip-sources.json)` ("simpsons schwarzenegger president decision making", channel
  (private config), uploaded 2017-01-13, 59 s). That upload exists in 576×240 at 15 fps only.
- File actually used, same passage in a better resolution: `(video upload: video.url in the private presenter/private/clip-sources.json)`
  ("The Simpsons - The President of USA (POTUS) - The decision making process in the White House", channel
  (private config), 1920×1080 at 30 fps, 141 s), from 53.80 s to 72.48 s. Neither upload is an official channel of
  the rights holder; no official upload of this scene was found on 2026-11-24.
- Downloaded once on 2026-11-24 with yt-dlp run in a throwaway container (nothing of it is in this repository), then:
  `ffmpeg -ss 53.80 -t 18.68 -i src.mp4 -vf "crop=1920:784:0:148,fade=t=in:st=0:d=0.25,fade=t=out:st=18.43:d=0.25"
  -af "afade=t=in:st=0:d=0.15,afade=t=out:st=18.38:d=0.3" -c:v libx264 -profile:v high -preset slow -crf 20
  -pix_fmt yuv420p -g 30 -c:a aac -b:a 128k -movflags +faststart -map_metadata -1 five-options.mp4`
- Subtitles: word times from an automatic transcript of the audio (Whisper small.en, run locally), grouped into eight
  cues and read against the picture. `five-options.fr.vtt` follows the French dub dialogue on the same eight cues.
- French dub (`five-options.fr.m4a`):
  - Version: French dub of France (VFF), studio **Dubbing Brothers** (2007, artistic direction Christian Dura; voices:
    Richard Darbois as Russ Cargill, Daniel Beretta as President Arnold Schwarzenegger).
  - Quebec dub (VFQ, studio Cinélume, Montréal): searched YouTube, Dailymotion, and Internet Archive on 2026-11-24;
    no public upload of this Oval Office scene in VQ was found (the ~85-minute YouTube uploads titled "Les Simpson,
    le film complet" contain cutscenes from *The Simpsons Game* rather than the 2007 film).
  - Source used: `(FR dub upload: frAudio.url in the private presenter/private/clip-sources.json)` ("Schwarzi simpsons", channel (private config), uploaded
    2014-09-14, 60 s, format 140 stereo AAC 44.1 kHz 130 kb/s). Not an official channel of the rights holder.
  - Downloaded once on 2026-11-24 with yt-dlp run in a throwaway container (`docker run --rm jauderho/yt-dlp`),
    audio-only. The source is a PAL 25 fps transfer running 4.27% faster than the 23.976 fps picture of
    `five-options.mp4` (`23.976024 / 25 = 0.959041`; optimal cut fit over the five internal camera cuts: `t0 = 41.016 s`,
    max residual `21 ms`, end cut at `18.709 s`). Started at `41.080 s` (+64 ms lead so the final « trois ! » finishes
    cleanly before `18.70 s`), rate-corrected with `asetrate` (restoring 24 fps theatrical pitch), gain-matched `+13.6 dB`
    (`-44.4 LUFS` → `-30.9 LUFS`, matching `five-options.mp4` at `-30.8 LUFS`), and faded cleanly:
    `ffmpeg -ss 41.080 -t 17.934 -i src.m4a -af "asetrate=44100*0.959041,aresample=44100,volume=+13.6dB,afade=t=in:st=0:d=0.12,afade=t=out:st=18.58:d=0.12" -t 18.70 -c:a aac -b:a 128k -ar 44100 -ac 2 -movflags +faststart -map_metadata -1 five-options.fr.m4a`
- Loudness levelling (2026-11-24): both `five-options.mp4` (original audio, video stream copied untouched) and `five-options.fr.m4a` (FR dub) were levelled to **−18 LUFS** with `alimiter=limit=0.82:level=false` (same target and peak ceiling as `presenter/voice/level.mjs`) so there is no level jump between the speaker's narration and the clip (`five-options.mp4`: −18.1 LUFS, peak −1.5 dBFS; `five-options.fr.m4a`: −18.0 LUFS, peak −1.8 dBFS).
- Louder and cleaner pass (2026-11-24, owner: « remonte encore et réduis le bruit blanc »): high-pass 70 Hz, FFT denoise (`afftdn=nr=14`), light compression, then `loudnorm=I=-12` and `alimiter=limit=0.84`; durations unchanged (`five-options.mp4`: −13.7 LUFS, peak −1.1 dBFS; `five-options.fr.m4a`: −12.3 LUFS, peak −1.2 dBFS), i.e. about 5 dB above the narration so the film dialogue reads as loud as the voice.
- Voice isolation pass (2026-11-25, owner: « le bruit est encore enorme derriere les voix tu arrives pas a isoler les voix ? pour les simpson »): restarted from the earliest, least-processed git revisions (`bc01887` for `five-options.mp4`, `d954f53` for `five-options.fr.m4a`) rather than the compressed `loudnorm` pass above, using `ffmpeg` / `ffprobe` only:
  - RNNoise models (kept unversioned in `presenter/private/models/`, from `https://github.com/richardpl/arnndn-models`):
    - `cb.rnnn` (installed): `https://raw.githubusercontent.com/richardpl/arnndn-models/master/cb.rnnn` (`299,741` bytes, `sha256: f1357c4e5be9dee8467bead486dfced2d75b640c26ad0b594fa7f102322371d9`)
    - `bd.rnnn` (compared): `https://raw.githubusercontent.com/richardpl/arnndn-models/master/bd.rnnn` (`299,693` bytes, `sha256: ae3f7411e1e6a884f839a4a145c394408398f09854dbc1216ee02faafc98a17b`)
  - Installed filter chain (selected over centre-only, `arnndn` alone, and centre + `bd.rnnn` + bandpass): Mid centre extraction `(L+R)/2`, 2-pole high-pass at `100 Hz`, input calibration gain (`+13 dB` FR / `+8.5 dB` EN so speech enters RNNoise at its nominal operating level without clipping), `aresample=48000,arnndn=m=presenter/private/models/cb.rnnn,aresample=44100`, gentle residual FFT cleanup + soft downward expander (`afftdn=nr=10:nf=-48:tn=1,agate=threshold=0.012:ratio=2.2:range=0.22:knee=6:attack=8:release=140` on FR; `afftdn=nr=8:nf=-52:tn=1,agate=threshold=0.008:ratio=2.0:range=0.25:knee=6:attack=8:release=140` on EN), 1-pole gentle low-pass at `7000 Hz`, clean end fades, then **static linear gain** to **−14.1 LUFS** + `alimiter=limit=0.84:level=false:attack=5:release=50` (no dynamic `loudnorm`, preserving the full voice-to-noise ratio). Video stream of `five-options.mp4` copied untouched (`-c:v copy -movflags +faststart`); exact duration `18.700 s` (`824,670` samples at `44.1 kHz`) on both files.
  - Before / after measurements (integrated loudness `I`, peak, active speech RMS, and pure inter-line non-speech RMS / median):
    - **FR (`five-options.fr.m4a`)**: original `d954f53` (`I = −31.2 LUFS`, speech `−35.0 dBFS`, inter-line noise `−49.3 dBFS` RMS / `−49.8 dBFS` med, SNR `+14.3 dB`) → previous `f004c51` (`I = −12.3 LUFS`, peak `−1.2 dBFS`, speech `−15.8 dBFS`, inter-line noise `−27.2 dBFS` RMS / `−27.2 dBFS` med, SNR `+11.3 dB`) → v4 (`I = −14.1 LUFS`, peak `−1.2 dBFS`, speech `−17.3 dBFS`, inter-line noise `−56.3 dBFS` RMS / `−57.0 dBFS` med, SNR `+39.0 dB`).
    - **EN (`five-options.mp4`)**: original `bc01887` (`I = −31.3 LUFS`, speech `−34.7 dBFS`, inter-line noise `−61.9 dBFS` RMS / `−62.2 dBFS` med, SNR `+27.1 dB`) → previous `f004c51` (`I = −13.7 LUFS`, peak `−1.1 dBFS`, speech `−16.8 dBFS`, inter-line noise `−40.5 dBFS` RMS / `−45.1 dBFS` med, SNR `+23.7 dB`) → v4 (`I = −14.1 LUFS`, peak `−1.0 dBFS`, speech `−17.6 dBFS`, inter-line noise `−49.8 dBFS` RMS / `−69.1 dBFS` med, SNR `+32.2 dB`).
- Pitch-preserved gentle denoise pass (2026-11-25, owner: « La voix des simpsons sonne caverneux »): superseded by the end-to-end neural pipeline below (previously `asetrate` inversion + `atempo=0.959041` + `cb.rnnn` at 45% wet).
- End-to-end neural voice-isolation pipeline from raw original audio (2026-11-25, owner: « plutôt que faire des fix successifs faudrait reprendre l'audio original pour appliquer un process e2e pour la vf […] utiliser potentiellement un autre algo genre ia qui garde le timbre de la voix au gout 2026 »):
  - **Reproducible script (pure Node.js + `ffmpeg`/`ffprobe` + `onnxruntime-node@1.31.1`, zero Python)**: `slides/decision/tools/vf-audio.mjs` (all parameters at the top in `CONFIG`).
  - **Untouched raw sources** (kept unversioned in `presenter/private/source-audio/`):
    - **FR**: re-downloaded audio-only from `(FR dub upload: frAudio.url in the private presenter/private/clip-sources.json)` (format `140` stereo AAC 44.1 kHz 130 kb/s, via `docker run --rm jauderho/yt-dlp`) → `presenter/private/source-audio/fr-dub.f140.m4a` (`sha256: f4da733f55376d04d05cace1148866793ab21d005fbcc5f66f2f3189322dedcf`). A source survey confirmed no cleaner isolated public VFF upload exists on YouTube/Dailymotion (only an official disc/stream rip would avoid the 2014 VHS-like capture noise).
    - **EN**: original untouched `five-options.mp4` extracted from `git show bc01887:slides/decision/media/five-options.mp4` → `presenter/private/source-audio/five-options.en.orig.mp4` (`sha256: 1661ae1a8fffcc89499a22cb9a7419d0e72a547110eeabb9cf556ba4d32f04ca`).
  - **ONNX AI model selected** (kept unversioned in `presenter/private/models/`, executed via pinned `onnxruntime-node@1.31.1` in `presenter/private/ort/`):
    - **Installed — `dpdfnet2_48khz_hr.onnx`** (Dual-Path DeepFilterNet 2, 48 kHz Full-Band High-Resolution, Ceva 2026, via `k2-fsa/sherpa-onnx`):
      - URL: `https://github.com/k2-fsa/sherpa-onnx/releases/download/speech-enhancement-models/dpdfnet2_48khz_hr.onnx`
      - Size / SHA-256: `10,591,731` bytes · `sha256: 0b399f8a58dc4d70d8cd97541f5c39869406145193b957d00a03b66070944928`
      - License: **Apache-2.0** (`Ceva-IP/DPDFNet` & `k2-fsa/sherpa-onnx`)
    - **Evaluated and discarded on this source**:
      - `melband_roformer_vocals.onnx` (`smank/mel-band-roformer-vocals-onnx`, MIT, 953 MB): >120 s per 8 s chunk on CPU under load (~15–20 min for FR+EN).
      - `Kim_Vocal_2.onnx` (`TRvlvr/model_repo`, MIT, 64 MB MDX-Net): because `fr-dub` is dual-mono (`corr = 1.0000`) with stationary broadband VHS/TV hiss and low rumble rather than stereo music, music vocal separation only raised FR SNR from `+13.5` to `+18.0 dB`, whereas 48 kHz full-band neural speech enhancement (`dpdfnet2_48khz_hr.onnx`) raised FR SNR to **`+33.4 dB`** (+20.0 dB) and EN SNR to **`+47.1 dB`** (+19.0 dB) in 2–5 s/track without any expander.
  - **Single end-to-end chain** (`node slides/decision/tools/vf-audio.mjs --install`):
    1. **Pitch-preserving time alignment (FR only; EN unchanged)**: `0.500 s` pre/post context pad around `ss = 41.080 s` (`dur = 17.934 s`), `rubberband=tempo=0.959041:pitch=1:formant=preserved:pitchq=quality:channels=together` resampled to `48 kHz`, automatic envelope-lag compensation vs `atempo` (`+7 ms`), exact `18.700 s` trim.
    2. **Pre-calibration + 48 kHz neural voice isolation**: linear input calibration to `−18 LUFS` (capped below `−1.5 dBFS` peak; `+27.01 dB` FR, `+8.25 dB` EN), 960-pt mixed-radix Vorbis STFT/iSTFT (`hop = 480`, round-trip error `1.44e-15`), `dpdfnet2_48khz_hr.onnx` (dual-mono on FR, independent stereo L/R on EN), exact 4-frame (`1920`-sample / `40 ms`) causal lookahead compensation (`ShiftWaveform`).
    3. **Light post-processing (no expander)**: 2-pole `highpass=f=80:p=2`, gentle presence lift `+2.0 dB` at `3000 Hz` (`Q = 0.9`), soft `deesser=i=0.12:m=0.45:f=0.5:s=o`, clean fades (`0.10 s` in, `0.12 s` out), exact `18.700 s` (`807` AAC frames @ 44.1 kHz stereo 128 kb/s `+faststart`).
    4. **Static linear loudness levelling**: target `−13.2 LUFS` (~5 dB above the `−18.0 LUFS` narration) + lookahead limiter (`alimiter=limit=0.84:level=false:attack=5:release=50`) ensuring true peak `≤ −1.0 dBTP`. For EN, video stream of `five-options.mp4` is copied untouched (`-c:v copy -movflags +faststart`).
  - **Measurements (raw source → `fr-e2e-brut` calage seul → final `e2e`)**:
    - **FR (`five-options.fr.m4a`)**:
      - Raw YouTube `fr-dub` (`41.080..59.014 s`): `I = −44.5 LUFS`, peak `−27.0 dBTP`, speech `−48.5 dBFS`, pause `−61.9 dBFS` (`med −62.3`), SNR `+13.5 dB`, `f0` med `141.2 Hz` (`220` voiced frames).
      - `fr-e2e-brut.m4a` (calage seul + gain statique): `18.700 s`, `I = −13.3 LUFS`, peak `−1.3 dBTP`, speech `−16.8 dBFS`, pause `−30.2 dBFS`, SNR `+13.4 dB`, paired `f0` ratio **`0.9999`** (`0.00` semitone, `183` pairs).
      - **`five-options.fr.m4a` (`fr-e2e.m4a`)**: **`18.700 s`** (`807` frames), **`I = −13.3 LUFS`**, true peak **`−1.4 dBTP`**, LRA `3.4 LU`, speech `−15.8 dBFS`, inter-line pause **`−49.2 dBFS` RMS / `−58.9 dBFS` med**, **SNR `+33.4 dB`** (+20.0 dB), paired `f0` ratio vs raw **`0.9997`** (**`0.00` semitone**, `162` pairs), sync lag vs brut **`0 ms`**, presence `2–4 kHz` `−1.7 dB` vs mid (raw `−1.4 dB`), centroid `1913 Hz`.
    - **EN (`five-options.mp4`)**:
      - Original `bc01887`: `I = −31.3 LUFS`, peak `−9.7 dBTP`, speech `−34.0 dBFS`, pause `−62.1 dBFS` (`med −62.2`), SNR `+28.1 dB`, `f0` med `125.1 Hz` (`658` voiced frames).
      - **`five-options.mp4` (`en-e2e.m4a` muxed `-c:v copy`)**: **`18.700 s`** (`807` audio frames, `561` H.264 video frames), **`I = −13.5 LUFS`**, true peak **`−1.1 dBTP`**, LRA `5.2 LU`, speech `−15.7 dBFS`, inter-line pause **`−62.8 dBFS` RMS / `−77.6 dBFS` med**, **SNR `+47.1 dB`** (+19.0 dB), paired `f0` ratio vs orig **`1.0004`** (**`+0.01` semitone**, `583` pairs, med `125.2 Hz`), sync lag `+5 ms`, centroid `2725 Hz`.

## Rights

- Speaker's statement (24 Nov 2026): « J'ai reçu l'autorisation de la conférence de réutiliser » — the conference
  (/dev/mtl) authorised him to reuse this sequence in his keynote.
- The film itself belongs to 20th Century Studios (Disney). The conference's authorisation covers the use on its stage;
  it is not a licence from the rights holder. See `../decisions-decision.md` § 5 (recording, online publication).
- The clip is 18.7 s of a 87-minute film, shown once, credited on the slide and in the sources panel.

## Playback

Muted autoplay in a loop while the first chapter is on screen, with the subtitles in the language of the deck
(EN / FR, switched live). The sound is off by default so that it never covers the narration; the speaker turns it on
with `S` or with the loudspeaker button of the header (the clip then restarts from its first frame, once, with sound).
In FR, `five-options.fr.m4a` plays in place of the video's original English track; in EN, the original track plays.
Switching language (`L`) while sound is on swaps the audio track live.
`data/content.json` → `clip` sets the file, the poster, the alternate audio track, the two subtitle files and the credit.

## Not in the public repository

The clip files (`five-options.*`, here and in `../dist/media/`) are third-party copyrighted media: they are kept out of
the repository and its history, stored in the private bucket and restored by the site build
(`tools/assets-pull.mjs`, entries of group `clip-five-options` in `assets/manifest.json`). The process stays here:
`node slides/decision/tools/clip-fetch.mjs [--download]` reads the source addresses from the private
`presenter/private/clip-sources.json` (template: `../tools/clip-sources.example.json`), cuts the passage, then runs
`tools/vf-audio.mjs`. The `.vtt` subtitles are hand-checked transcripts: the bucket holds the reference copy.
