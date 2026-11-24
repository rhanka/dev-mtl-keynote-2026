# media/ — the clip of the first chapter ("blind", left half)

| File | What |
|---|---|
| `five-options.mp4` | 18.7 s, 1920×784 (2.45:1, letterbox bars cropped), 30 fps, H.264 High + AAC stereo 128 kb/s, `+faststart`, about 6.5 MB |
| `five-options.jpg` | poster frame (the five numbered options) |
| `five-options.en.vtt` | English subtitles: transcript of the original audio |
| `five-options.fr.vtt` | French subtitles: translation made for this talk (not the text of the French dub) |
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
  cues and read against the picture. The French text is a translation.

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
`data/content.json` → `clip` sets the file, the poster, the two subtitle files and the credit.
