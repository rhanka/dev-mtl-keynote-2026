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
    - **FR (`five-options.fr.m4a`)**: original `d954f53` (`I = −31.2 LUFS`, speech `−35.0 dBFS`, inter-line noise `−49.3 dBFS` RMS / `−49.8 dBFS` med, SNR `+14.3 dB`) → previous `f004c51` (`I = −12.3 LUFS`, peak `−1.2 dBFS`, speech `−15.8 dBFS`, inter-line noise `−27.2 dBFS` RMS / `−27.2 dBFS` med, SNR `+11.3 dB`) → **installed** (`I = −14.1 LUFS`, peak `−1.2 dBFS`, speech `−17.3 dBFS`, inter-line noise **`−56.3 dBFS` RMS / `−57.0 dBFS` med**, SNR **`+39.0 dB`**, i.e. **−29.1 dB** quieter background noise than `f004c51`).
    - **EN (`five-options.mp4`)**: original `bc01887` (`I = −31.3 LUFS`, speech `−34.7 dBFS`, inter-line noise `−61.9 dBFS` RMS / `−62.2 dBFS` med, SNR `+27.1 dB`) → previous `f004c51` (`I = −13.7 LUFS`, peak `−1.1 dBFS`, speech `−16.8 dBFS`, inter-line noise `−40.5 dBFS` RMS / `−45.1 dBFS` med, SNR `+23.7 dB`) → **installed** (`I = −14.1 LUFS`, peak `−1.0 dBFS`, speech `−17.6 dBFS`, inter-line noise **`−49.8 dBFS` RMS / `−69.1 dBFS` med**, SNR **`+32.2 dB`**, i.e. **−24.0 dB** lower median floor than `f004c51`).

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
