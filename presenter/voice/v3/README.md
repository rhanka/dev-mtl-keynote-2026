# Narration v3 — speaker's cloned voice (French): more dynamics and intonation

52 chapters, same tools and text as v2 (`../v2/README.md`), other reference. Made at the owner's request to compare with
v2: "l'objectif de la v3 c'est de meilleurs dynamismes / intonations dans la voix". The owner chooses between v2 and v3
by ear. Synthetic voice: any public use shows the mention "voix de synthèse d'après la voix de l'orateur". Not published.

## Reference

Source: a public podcast interview of the speaker (video given by the owner, kept in `presenter/private/source-video/`,
git-ignored). Audio extracted locally. The full audio track (three voices) was sent once to Mistral transcription with
speaker diarization; nothing else of the two hosts was sent or reused. The speaker is `speaker_3` (1523 s of 2902 s):
the hosts address him by his first name, he speaks about his own career, and his segments are close to his studio
recording (mean cepstrum distance to his own centroid 3 to 8, to each host 17 to 35). Spot-check list for the owner:
`presenter/private/voice/v3src/speaker-check.txt`.

His passages were ranked by pitch range, energy variation and speaking rate. `private/voice/work/ref-fr-v3g.wav` (19.5 s)
= 04:16–04:28 and 23:22–23:36 of the recording, both in the middle of a monologue; `build-ref.mjs` keeps only the runs of
words (word timestamps), so every gap with an "euh", a false start or any other sound is dropped (8 runs, short fades,
level -18 LUFS). Pitch range of the reference: 9.4 semitones (v2 reference: 6.2).
Also tested: `ref-fr-v3h.wav` (40:00 area, pitch range 7.0, 4 hesitations on 5 chapters), `ref-fr-v3i.wav` (16 hesitations).

## Generation

`clone-v2.mjs --ref ref-fr-v3g.wav --tries 5 --timbre`, one request per chapter, one-off `ref_audio`, no tag (with
`[pace=slow]` this reference gave more hesitations). 267 candidates for 52 chapters; 14 chapters redone for voice consistency.

## Measures (same tools)

| | v1 | v2 | v3 |
|---|---|---|---|
| filled pauses | 136 | 3 | 7 |
| all hesitation events | 165 | 9 | 14 |
| sustained sounds | 119 | 6 | 1 |
| duration | 1146 s (149 wpm) | 1058 s (161 wpm) | 924 s (185 wpm) |
| pitch range, mean of chapters | 5.4 st | 7.4 st | 7.9 st |
| pitch standard deviation | 2.33 st | 2.94 st | 3.16 st |
| energy standard deviation | 5.56 dB | 5.41 dB | 5.55 dB |
| loudness range (LRA) | 3.5 LU | 3.0 LU | 5.3 LU |
| timbre distance to the set's median: median / max | 7.3 / 23.1 | 5.7 / 11.7 | 8.6 / 16.5 (bio/2022) |

v3 has more pitch range than v2 in 30 chapters of 52 (largest gains: connaissance/roles, decision/blind, journee/talks,
connaissance/y26). Limits: more hesitation events than v2 (14 against 9: bio/2022 3, decision/decide 2, decision/spec 2),
the voice varies more from one chapter to the next than in v2, the microphone is the podcast's (other colour than the
studio recording of v1 and v2), and the pace is faster. Per chapter: `measures.json`.

## Not verified

Nobody listened to v3 before the owner. A host's short reaction under the speaker's words cannot be excluded by the
measures; the two passages were taken inside monologues to avoid it.

## Update, 23 Nov 2026: four chapters regenerated after a text change

connaissance/scen, connaissance/robots, connaissance/field, connaissance/onto (script commit 4c8964c): same reference and
checks, text from a fresh build (`clone-v2.mjs --takes`). All four: no hesitation event, first and last words as in the new
script, timbre distance 6.4 / 7.6 / 11.2 / 13.2 (limit 15.0). Set totals after the change: 13 hesitation events (7 filled),
934 s (186 wpm), pitch range 7.8 st. `measures.json` holds the current values; the table above is the state before.
bio/2026 regenerated the same day after a second text change (script commit 8363c05): no hesitation event (7 candidates),
timbre distance 7.5; English: no hesitation event, timbre distance 15.1 (limit 17).
bio/2025 regenerated the same day after a text change (sentence 3: "Mon unité de mesure : une année de production avant
l'IA." / "My unit of measure: one year of output before AI."): French, no hesitation event (14 candidates), timbre distance
8.6 (limit 15.0); English, no hesitation event (6 candidates), timbre distance 18.6 for a limit of 18.4: the closest clean
candidate, at the upper edge of the set, to be checked by ear. A first wording ("Mon rythme avant l'IA, c'est mon unité :
une année de production.") was dropped: 11 French candidates of 11 had a hesitation.
connaissance/layers regenerated the same day after a text change (the product and its wing as the example: "Et c'est elle
qui relie le produit, les processus, les applications et les données. Prenez une aile : c'est un article dans le PLM, une
commande dans l'ERP et un ordre de fabrication dans le MES." / "And it is what ties together the product, the processes,
the applications, the data. Take a wing: an item in the PLM, a purchase order in the ERP, a work order in the MES.").
French: 10 candidates of the kept wording, pick with 1 hesitation event (a voiced gap after "ERP", possibly the letter
name itself), no sustained sound, 16.3 s (221 wpm, faster than the set's 187), timbre distance 8.3 (limit 14.5); the
transcription writes "le RP" for "l'ERP" (same sound), hence a word mismatch of 0.03. Two earlier French wordings were
dropped: 16 candidates of 16 ("Prenez une aile : un article…, une commande…, un ordre…") and 16 of 16 ("Prenez une aile.
Un article dans le PLM. …") had a hesitation event or a sustained sound. English: no hesitation event (2 candidates),
17.3 s (212 wpm), timbre distance 8.7 (limit 17.1). Both to be checked by ear: nobody listened to them.
usine/y26 regenerated the same day after a text change (five sentences added for three stations of the drawing: the
cyber guard post at the entrance, continuous integration and deployment with "ce sont les tests qui explosent", production
with "ce sont les vulnérabilités qui explosent : plus de deux par semaine pour un système en production"; 29 sentences
against 24). French: 14 candidates, pick with 1 hesitation event (filled) and 1 sustained sound, 111.6 s (205 wpm), timbre
distance 3.3 (limit 14.5); the 13 others had 2 to 18 events. English: 4 candidates, pick with no hesitation event, 144.1 s
(148 wpm, the set is at 151), timbre distance 17.7 for a limit of 17.3 and a pitch 1.8 semitones under the set's median: at
the edge of the set, to be checked by ear; the 3 others had 3 to 11 events. A first English wording of the guard-post
sentence ("... checks what comes in." followed by "In the centre ...") was dropped: the transcript read "in. In" as a
repeated word in 6 candidates of 6. Nobody listened to these two takes. In the presenter, the sentence windows of this
long chapter are estimated from the pauses: against the transcript, the French ones start up to about 2 s late (4 s on one sentence) and the English
ones 2 to 5 s early from the fifth sentence on, which also shifts the station cues sent to the slide.
