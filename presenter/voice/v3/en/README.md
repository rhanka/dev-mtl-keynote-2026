# Narration v3, English — speaker's cloned voice

52 chapters, the `en` texts of `presenter/dist/narration-takes.json` (same file as the French set; identical to the texts
of `presenter/script.json` on 23 Nov 2026, draft). Same tools and checks as the French v3 (`../README.md`, `../../v2/README.md`).
Synthetic voice: any public use shows the mention "synthetic voice based on the speaker's voice". Not published by the site build.

## Reference

There is no English recording of the speaker. The voice is cloned from his French speech and asked to speak English.
Three French references were tested on 3 chapters (decision/spec, connaissance/layers, bio/2016), 4 to 5 candidates each:

| Reference | word mismatch (transcription) | hesitations per candidate | pitch range | distance to the French v3 voice |
|---|---|---|---|---|
| `ref-fr-v3g.wav` (podcast, the reference of the French v3) | 0.05 | 0.8 (no filled pause) | 6.4 st | 14.0 |
| `ref-fr-v2e.wav` (studio, the reference of v2) | 0.05 | 0 | 5.0 st | 23.7 |
| `ref-fr-v3h.wav` (podcast, other passage) | 0.04 | 0 | 3.9 st | 12.4 |

All three are understood by the transcription (the mismatches are proper names). Kept: `ref-fr-v3g.wav`, the liveliest and
the same voice as the chosen French set. The podcast holds no English passage of the speaker.

## Generation

`clone-v2.mjs --lang en --ref ref-fr-v3g.wav --tries 4 --timbre`, one request per chapter, one-off `ref_audio`, no tag.
Text for speech (`speak-text.mjs en`): wording unchanged; years and numbers written as spoken (2026 -> "twenty twenty-six",
2002 -> "two thousand two", 3,000 -> "three thousand", 30% -> "thirty percent", 3D -> "three D"), ":" and ";" -> ",",
no quotation marks, `/dev/mtl` -> "dev M T L". 162 candidates; 13 chapters redone for voice consistency, 11 for hesitations.

## Measures

| | English v3 | French v3 |
|---|---|---|
| filled pauses | 2 | 7 |
| all hesitation events | 6 | 14 |
| sustained sounds | 0 | 1 |
| duration | 1082 s (153 wpm) | 924 s (185 wpm) |
| pitch range, mean of chapters | 6.9 st | 7.9 st |
| pitch standard deviation | 2.70 st | 3.16 st |
| energy standard deviation | 5.62 dB | 5.55 dB |
| loudness range (LRA) | 3.5 LU | 5.3 LU |
| timbre distance to the set's median: median / max | 10.2 / 19.8 | 8.6 / 16.5 |

Left: ouverture/conf, usine/y25, connaissance/bpmn, decision/decide, delegation/manage (1 event each), usine/y27 (1).
Voice consistency: the two opening chapters stay the furthest from the median voice (ouverture/titre 19.8, ouverture/conf
19.4, limit 18.8) after 6 and 8 candidates; journee/agenda was redone (19.4 -> 6.7). Per chapter: `../measures.en.json`.

## Pronunciation list for the owner (written form sent to the voice -> what the transcription heard)

- `/dev/mtl` -> "dev M T L" -> heard "DevMTL" (ouverture/conf, usine/y25, journee/agenda)
- Years: "nineteen ninety-four", "two thousand two", "two thousand eight", "twenty sixteen", "twenty twenty-six"
- "A two twenty" (A220), "three D", "two D", "V four" (DeepSeek V4), "Gemini four", "Fable five point two"
- "WET two point one" (WET-2.1: said as a word or spelled, to check), "ASD-STE one hundred"
- Acronyms left as written: AI, IT, NLP, MCP, A2UI, BPMN, PLM, ERP, MES, LLM, HTML, METR
- Names the transcription spelled differently, to check by ear: Haykin ("Haken"), Yann LeCun ("Jan"), matchID, HistoVec,
  JudiLibre ("Judy Libran"), Faros ("Pharos"), Kimi ("Kimmy"), SaaSpocalypse, Andrej Karpathy ("Andre Carpathy"),
  Engram ("Ngram"), Sébastien ("Sebastian"), Montréal
- British spellings of the script heard as American words, no audible difference expected: programmes, centre, enrol

## Not verified

Nobody listened to this set before the owner. The strength of the French accent is not measured: the transcription
understands every chapter, which says the English is intelligible, not how it sounds. A cloned voice speaking a language
absent from its reference can drift from the speaker's timbre; the timbre measure compares chapters to each other, not
to a real English recording of him (there is none).

## Update, 23 Nov 2026: four chapters regenerated after a text change

connaissance/scen, connaissance/robots, connaissance/field, connaissance/onto (script commit 4c8964c): same reference and
checks, text from a fresh build (`clone-v2.mjs --lang en --takes`). All four: no hesitation event, first and last words as
in the new script, timbre distance 8.3 / 6.3 / 10.1 / 8.1 (limit 17.0). Set totals after the change: 6 hesitation events
(2 filled), 1105 s (152 wpm), pitch range 7.0 st. `../measures.en.json` holds the current values; the table above is the state before.
