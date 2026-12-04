# /dev/mtl 2026 opening keynote

> Version française : [README.fr.md](README.fr.md)

**« From code to decision: developers, the scouts of AI? »** — opening keynote of
[/dev/mtl 2026](https://www.dev-mtl.ca/) (Friday 27 November 2026, Montréal), by Fabien Antoine.

Live: **https://dev-mtl-keynote-2026.sent-tech.ca** — 2D / 3D, French / English, fast-track and full-track scenarios,
downloadable PDFs.

This repository holds the whole talk as code: the slides, the deck player, the narration, the 3D room, the local
authoring tools and the checks. The published site is static and works offline.

## Watch the talk

- [English](https://youtu.be/f4c7QDhpL-E)
- [French](https://youtu.be/hQyJZ6WUpL8)

## How it was made

- **Built by AI agents under one conductor session.** A Claude Code session orchestrated the work and delegated it
  to subagents: Claude models (**Fable 5.2**, **Opus 5.5**) through Claude Code subagents, and Gemini lanes named
  **« Carbon »**, **« Neon »** and **« Hydrogen »** run through the `agy` CLI (h2a tooling). The speaker gave the
  intent, reviewed on screen and decided; the agents wrote, built and checked.
- **Six days of commits**: 268 commits from 2026-11-22 to 2026-11-27 (40 / 57 / 52 / 47 / 52 / 20 per day), 40 in
  ISO week 47 and 228 in week 48. Source: `git log`, 2026-11-27.
- **Conventions the agents worked under**:
  - one shared build lock, so parallel agents never run two site builds or two checks at once;
  - conditional CI: the end-to-end check runs only the test groups touched by the diff since the last deployment;
  - no Python anywhere: Node 22 and native binaries only (supply-chain rule);
  - every slide is one self-contained HTML file; nothing is fetched from another origin at run time;
  - private material (voice recordings, photos, scans) stays out of the repository; only validated outputs are committed.

## How many tokens

Measured, not estimated. Source: the local Claude Code transcripts of this project (conductor session and its
subagents, 103 files), de-duplicated by message id. Period covered: 2026-11-21 13:14 UTC to 2026-11-27 20:11 UTC.
Measured on 2026-11-27.

| Model family | Messages | Input | Output | Cache write | Cache read |
|---|---:|---:|---:|---:|---:|
| Fable 5.2 | 5,236 | 11,056 | 7,896,411 | 42,919,212 | 1,145,564,544 |
| Opus 5.5 | 4,297 | 10,898 | 2,788,041 | 20,861,523 | 1,825,142,242 |
| Sonnet 5.5 | 6 | 12 | 18,790 | 98,115 | 376,937 |
| Haiku 5.5 | 13 | 28 | 13,114 | 97,130 | 146,824 |
| **Total** | **9,552** | **21,994** | **10,716,356** | **63,975,980** | **2,971,230,547** |

- All four columns together: about **3.05 billion tokens**, of which 97.5 % are cache reads (the same context read
  again at each step). Freshly generated text: **10.7 million output tokens**.
- Subagents produced 8.56 million of the output tokens, the conductor session 2.16 million.
- **Gemini lanes (Carbon, Neon, Hydrogen): not measured.** The `agy` runs did not keep a usage log, except two runs
  (171,330 tokens together). 108 briefs were sent to the Carbon lane alone (count of brief files, 2026-11-27).
- **Mistral Voxtral (voice): API usage not measured.** Counts available from the voice reports: 620 candidate takes
  across three narration sets (reports of 2026-11-23 to 2026-11-25), plus 79 entries in the per-scenario takes
  report (2026-11-27). Each candidate is one synthesis and one re-transcription.

## Features

- **Bilingual everywhere.** Slides, header, narration, subtitles, 3D labels, PDFs and tools exist in French and in
  English; the build fails if the two scripts do not have the same number of sentences per chapter.
- **The speaker's cloned voice.** The narration is synthesised with Mistral Voxtral TTS from a reference of the
  speaker's voice. Every take is verified: re-transcribed and compared with the script, scanned for fillers and
  hesitations, generated from a single reference voice, and normalised in loudness across chapters. A notice stays
  on screen whenever the voice is synthetic.
- **Narration synced to the slides.** Cues (`◆`) placed in the text fire the slide actions (a station lights up, a
  step, a clip) when the voice reaches them; sentence windows come from the word times of each take.
- **2D / 3D transition.** A Three.js cinematic room: the chapter on screen morphs into a 3D world (a factory on a
  quay in the November rain), the deck is shown on an in-world screen, and an avatar of the speaker walks and talks.
  3D is the default on desktop (hardware WebGL2 and a screen of 900 px or more); a cube icon and `?3d=0|1` switch.
- **Scenario editor (subtitles).** Local only, « Éditable » mode: the whole script as one text with three markers
  (`§` slide, `¶` sentence and subtitle, `◆` action); fork, rename and delete scenarios; hide slides per scenario;
  automatic translation of the other language; autosave. Two scenarios are published: **fast-track** and
  **full-track**, each with its own text and voice takes.
- **Multi-screen sync.** Three roles (speaker, remote, screen): a phone is the remote (next / previous, scenario,
  subtitles, 2D / 3D, poll mode), the speaker view is a teleprompter, the screen follows.
- **Live audience poll.** Questionnaire page, room view, results chapter in the deck, rehearsal and live modes, and
  a room simulator driving real browsers.
- **Online comments** on any element of a slide, moderated before publication.
- **Conditional CI.** The deck is walked end to end in a headless browser before every deployment; a failing check
  blocks the publication.
- **Offline and PDF.** The site runs from `file://`; the deck can be downloaded as a PDF per scenario and language.

## Challenges and lessons learned

- **A voice that sounds right.** The first sets had hesitations and timbre drift between chapters. What fixed it:
  one reference voice for every take, several candidates per chapter with automatic scoring, and re-doing takes
  sentence by sentence.
- **Keeping text, voice and picture in step.** Any change of a sentence moves the cues; the cues are recomputed
  from the markers, and the checks compare the planned click track with what the slide shows.
- **Two renderings of one talk.** The 3D scenes read their layout from the 2D slide sources at build time, so
  nothing is typed twice and both stay consistent.
- **Many agents, one repository.** Parallel work needed the shared build lock, a site built aside then swapped in,
  and a CI that queues runs instead of cancelling them.
- **Live poll, lesson learned.** Participation required a verified e-mail sign-in. The identity provider limits
  requests per IP address, and a conference room shares one address: the room simulator showed that 150 people
  signing in within a few minutes was not realistic. The infrastructure is kept in the repository as a record.

## Run it locally

Requires Node 22 or later.

```bash
npm ci
npx playwright-core install --only-shell chromium   # or set PLAYWRIGHT_CORE / CHROMIUM to an existing install
npm run build     # builds site/ (deck player + every built slide), then hardens it (noindex, CSP)
npm run local     # the one local server, with text and scenario editing: http://127.0.0.1:8790/
npm run check     # end-to-end check of the deck (all chapters, over http and file://)
```

- Conditional check, as in CI: `CHECK_SINCE=<git ref> npm run check` (or `CHECK_CHANGED=<paths>`) runs only the test
  groups touched by the diff; `CHECK_FULL=1` forces the full walk.
- `npm run review` is the local server without editing; `npm run check:live` checks the published site.
- The private voice material is not in the repository: `LOCAL_PRESENTER=0 npm run local` starts without the private
  narration build.
- Some files are not in the repository either (the film clip, the book cover, the speakers' photos, the LinkedIn layer,
  the published narration audio and the avatar, and the slides that inline them): [assets/manifest.json](assets/manifest.json)
  lists each one with its source and how to regenerate it. `node tools/assets-pull.mjs --derive` restores them from the
  private bucket (keys required) and rebuilds the slides that inline them.

## Repository map

| Folder | Content |
|---|---|
| `slides/` | one folder per slide (`ouverture`, `bio`, `usine`, `journee`, `connaissance`, `decision`, `delegation`, `sondage`): sources, data, build, built file in `dist/` |
| `deck/` | the deck player: header, transitions, running order (`deck-data.js`), 2D / 3D and PDF menus |
| `presenter/` | narration scripts and scenarios, subtitles, autopilot, multi-screen sync, voice tooling, published takes |
| `cinematic/` | the 3D mode (Three.js): room, factory, avatar, scenes per chapter |
| `review/` | the local server (comments, text and scenario editor) and the online comments and sync services |
| `polls/` | the audience poll: questionnaire, room view, analysis, server library |
| `tools/` | site build, hardening, end-to-end checks, media publication, room simulator |
| `assets/` | `manifest.json`: provenance, checksum and regeneration of the files kept out of the repository |
| `research/`, `engram/` | sources and speaker data behind the slides |
| `artifact/` | earlier 3D film and factory prototypes |
| `.github/` | the Pages workflow (build, check, deploy) |

More detail: [presenter/README.md](presenter/README.md), [cinematic/README.md](cinematic/README.md),
[review/REMOTE.md](review/REMOTE.md), [polls/README.md](polls/README.md) and the `README.md` of each slide.

## Acknowledgements

Thank you to the organisers and volunteers of **[/dev/mtl](https://www.dev-mtl.ca/)** for the invitation and the stage.

Third-party credits:

- [three.js](https://threejs.org/) r170 (MIT) — 3D mode.
- Unitree H1 and G1 robot models from MuJoCo Menagerie (BSD-3-Clause) — the agents of the 3D factory.
- [Inter](https://github.com/rsms/inter) typeface (SIL Open Font License 1.1).
- Svelte 5, Hono, jose, esbuild, playwright-core, and the `@sentropic` design system and comments packages.
- Mistral Voxtral — speech synthesis and transcription.
- Photos of the day's speakers: the public speaker photos of dev-mtl.ca; they belong to their owners.
- *The Simpsons Movie* (2007) — © 20th Century Studios, excerpt shown under quotation.

Full list for the 3D mode: [cinematic/LICENSES.md](cinematic/LICENSES.md).

## License

- Code: MIT ([LICENSE](LICENSE)).
- Narration, texts, visuals, voice and likeness: all rights reserved ([NOTICE](NOTICE)).
- Third-party media not included; see [assets/manifest.json](assets/manifest.json) for provenance. Third-party
  components that are included keep their own licences (see above).
