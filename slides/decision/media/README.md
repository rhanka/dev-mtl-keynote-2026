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
- Louder pass (2026-11-24, owner: « le volume de la vidéo Simpson n'est pas assez fort vs ma voix »): the clip mixes music and dialogue, so at the same integrated loudness its voices sounded lower than the continuous narration. Both tracks re-levelled to **−15 LUFS** (`loudnorm=I=-15:TP=-1.5`, then `alimiter=limit=0.84`), durations unchanged (`five-options.mp4`: −15.4 LUFS, peak −1.2 dBFS; `five-options.fr.m4a`: −14.9 LUFS, peak −1.4 dBFS).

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
