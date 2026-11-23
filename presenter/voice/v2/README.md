# Narration v2 — speaker's cloned voice (French): fewer hesitations, checked chapter by chapter

52 chapters, Mistral Voxtral TTS (`voxtral-mini-tts-3-0`), text = `presenter/dist/narration-takes.json` of 23 Nov 2026
(draft, not yet validated by the owner). Made at the owner's request after listening to v1: "diviser par 5 le nombre
d'hésitations", more contrast. v1 is untouched. Synthetic voice: any public use shows the mention
"voix de synthèse d'après la voix de l'orateur". Not published by the site build. Not committed by the tool run.

## Method

1. **Measure.** `stt.mjs` transcribes each file (Voxtral `voxtral-mini-latest`, word timestamps). The transcription drops
   "euh", so `hesit.mjs` counts hesitations from the sound: a *filled pause* is voiced sound inside a gap between two
   transcribed words; plus long silent pauses, stretched words, repeated words. A second count that does not use the
   transcription: *sustained* sounds (steady spectrum and pitch for 0.22 s or more, the shape of "euh" and of drawled syllables).
2. **Reference.** The hesitations came from the reference: the 24 s excerpt of v1 holds 7 filled pauses. v2 uses
   `private/voice/work/ref-fr-v2e.wav` (23 s): two fluent stretches of the same cleaned recording (`ref-fr-full.wav`
   44.95–58.20 s and 60.10–69.80 s, no filled pause, no false start, breaths kept, level -18 LUFS). Same recording and same
   cleaning as v1, so the timbre stays close to v1.
3. **Text for speech** (`speak-text.mjs`): wording unchanged; numbers written as spoken (2026 -> "deux mille vingt-six",
   3D -> "trois D", 30 % -> "trente pour cent"), " : " and " ; " -> ", ", no « », `/dev/mtl` -> "dev M T L" (as in the
   speaker's own word-list recording).
4. **Generation** (`clone-v2.mjs`): one request per chapter, one-off `ref_audio`, prefix `[pace=slow]` (about 160 words per
   minute; without it about 190). Each candidate is transcribed and checked: hesitations, sustained sounds, words against
   the script, first and last words (a long request sometimes stops before its last words). Up to 3 candidates per chapter
   (more for the chapters redone), the best one is kept.
5. **Voice consistency.** Mean cepstrum (12 coefficients) and median pitch of each chapter against the median of the 52
   chapters; a chapter further than median + 3.5 MAD, or more than 2 semitones away, is generated again (3 more candidates).
   Redone: ouverture/qui, bio/2022, decision/decide, journee/concepts, journee/graph.
6. **Level**: plain gain to -18 LUFS per chapter (limiter only as a safety net), then `ffmpeg -c:a aac -b:a 96k`.

## Tested and not kept

| Variant (5 chapters that were bad in v1) | hesitations | pitch range | note |
|---|---|---|---|
| v1 reference, v1 text (control) | 42 | 4.9 st | the reference is the cause |
| own cut of the raw recording (refs a, b, c) | 0 to 3 | 6.6 to 7.7 st | timbre further from v1 (other cleaning) |
| one request per sentence | 14 | 6.2 st | flatter, more hesitations |
| `[emotion=confident]`, `[emotion=determined]`, `[emotion=warm]` | 0 to 1 | 5.5 to 6.0 st | less pitch range than no tag |
| saved voice (same 23 s sample) | 2 to 6 | 6.7 to 7.8 st | not more consistent than the one-off reference |

## Measures (v1 -> v2, same tools)

| | v1 | v2 |
|---|---|---|
| filled pauses | 136 | 3 |
| all hesitation events (filled + long pauses + stretched + repeated) | 165 | 9 |
| sustained sounds (count without transcription) | 119 | 6 |
| duration | 1146 s (149 wpm) | 1058 s (161 wpm) |
| pitch range, 10th to 90th percentile, mean of chapters | 5.4 st | 7.4 st |
| pitch standard deviation | 2.33 st | 2.94 st |
| energy standard deviation (sounding frames) | 5.56 dB | 5.41 dB |
| loudness range (EBU R128 LRA) | 3.5 LU | 3.0 LU |
| loudness | -24.6 LUFS | -18.1 LUFS |
| timbre distance to the set's median: median / max | 7.3 / 23.1 (journee/agenda) | 5.7 / 11.7 (ouverture/qui) |

Worst chapters of v1: decision/decide 26, delegation/org 16, connaissance/layers 13, usine/svc27 11, usine/startup26 9.
Left in v2: connaissance/fin (1 filled), usine/y27 (1), bio/2008 (2 sustained), 5 stretched words, 1 long pause.
journee/agenda: timbre distance 23.1 in v1 (the furthest of the set), 6.4 in v2. Per chapter: `measures.json`.

## Saved voice (kept at Mistral at the owner's request)

`Fabien Antoine – keynote dev/mtl 2026`, id `01a206e6-1d9e-77fe-b1ce-4ed8b2b88ea8`, private, retention notice 365 days,
sample = `ref-fr-v2e.wav`; record in `presenter/private/voice/voxtral-voice.json`. v2 itself was generated with the one-off
reference (measured more consistent). To regenerate with the saved voice:
`node presenter/voice/clone-v2.mjs --out <dir> --voice-id 01a206e6-1d9e-77fe-b1ce-4ed8b2b88ea8 --tag "[pace=slow]" --timbre`
(or `voxtral.mjs --voice-id <id> <out.wav> "<text>"`, `clone-all.mjs fr --voice-id <id>`). Delete: `voxtral-voice.mjs delete <id>`.

## Not verified

Nobody listened to v2 before the owner: the counts are acoustic measures, not a judgment of naturalness. Pronunciations to
check by ear: "dev M T L", "WET deux point un" (read as a word), "A deux cent vingt", "ASD-STE cent", proper names
(Haykin, LeCun, HistoVec, JudiLibre, Karpathy). The pace tag is documented by Mistral as tested in English only.
