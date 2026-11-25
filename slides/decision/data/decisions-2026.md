# Decisions 2026 — method note

Companion to `decisions-2026.json` (aggregates only). Generated 2026-11-24, period 2026-01-01 → 2026-11-24.

## What is counted

One decision = one question put to the owner by an AI coding agent. Four local sources:

| Source | Unit | Kind |
| --- | --- | --- |
| Native question dialogs in agent transcripts | each question of each dialog call | `simple-question` |
| Plain-text requests in agent transcripts | the agent's last message before an owner reply, when it closes on a question addressed to the owner | `simple-question` |
| Append-only decision logs in repositories | each unique structured decision (created / option selected / outcome) | `dossier` |
| Decision dossier files | each question of each dossier, revisions merged | `dossier` |

Record timestamps are used, not file mtimes (mtime only as fallback for dossier files without a date).

## Pipeline

1. Stream every transcript (two agent CLIs, about 52 GB) and keep only question calls, their results, and pairs (last agent message, owner reply). Owner messages are separated from machine-injected ones by the origin metadata of the transcript, or by session type and message prefix where that metadata is absent.
2. Plain-text detection: a question mark in the last 350 characters plus a decision pattern (French and English: "do you want", "shall I", "which option", "go?", "do you validate"…), or a closing question addressed to the owner. Status reminders without a question are excluded.
3. De-duplication: tool-call ids and message ids (resumed sessions, sub-agent copies), event ids (work-tree copies of logs), same question re-asked in a session, and token-overlap matching between a native question, a log entry and a dossier question (114 merges).
4. Nature: weighted keyword lexicons (operational: merge, push, deploy, release, secrets, access, cost, scheduling, clean-up… ; design: architecture, spec, schema, contract, scope, naming, layout, governance…). Highest score wins; a tie is `unclassified`, except in dossiers where a tie goes to `design`.
5. Answered: a native dialog returned an option or free text; a plain-text request was followed by a reply that starts as an answer; a log decision has an option selected or a go / no-go outcome. Rejected dialogs, replies that change subject and deferred decisions are `unanswered`. Dossier questions with no recorded answer are `answerUnknown`.
6. Working day = local day with at least one owner message. Minutes per decision = clock hours with at least one owner message × 60 / decisions.

## Measured reliability

| Check | Sample | Result |
| --- | --- | --- |
| Plain-text request is a real request to the owner | 38 hand-checked | 35 correct (92%) |
| Plain-text recall | 30 undetected messages ending on a question | about 60% were real requests → recall roughly 70% |
| Design vs operational | blind sample of 60 (34 native, 14 text, 6 log, 6 dossier); 7 ambiguous for the labeller, 5 unclassified by the heuristic | 39 / 48 agree (81%) |
| Answered vs superseded (plain text) | 14 hand-checked | 12 agree |

## Not covered

- January: no retained source. One CLI's transcripts start in February, the other's in May–June.
- Permission prompts (not logged), hosted artifacts, 157 late-format sessions of one CLI, plain text in three other agent CLIs (searched for native question calls: none found).
- Decisions the owner took without being asked.
- Growth across months mixes real growth with better instrumentation (native dialogs become the norm from August).

## Extra fields beyond the requested schema

`totals.answerUnknown`, `byMonth[].unclassified`, `highlights`, `reliability`.

## Build vs run inside operational (added 2026-11-24)

The 2 971 operational decisions are split by a second weighted keyword heuristic; nothing else changed.

- `build` — making the software: commit, branch, pull request, merge, CI, tests, package release or publication, work trees, agent routing and reviews for development work, scope of a lot.
- `run` — operating it: deployment to an environment, production, infrastructure, DNS, access, permissions and credentials, costs, monitoring, incidents, backups, scheduled services, workstation set-up.
- `unclassified` — equal scores.

Blind sample of 44 operational decisions: 31 scored (labeller gave build or run and the heuristic classified), 27 agree (87%). The labeller found 12 of 44 to be neither build nor run (administration, method, content); the heuristic left 4 of 44 unclassified, so both build and run are somewhat overstated. Whether a request contradicts an already granted scope: not measured.

New fields: `kindNature`, `operationalSplit`.

## Recommendation followed, per unique decision (added 2026-11-24)

The first figure (`recommendedFollowedSharePerDialog`, 0.59) counted every answered dialog question separately: a free-text reply such as a rephrase request counted as "not followed", and a re-asked question was not tied to its final answer.

`recommendedFollowedShareUnique` chains re-asked dialogs of a session into one decision (similar question or options; or the first attempt was closed, questioned or answered in free text and the next dialog comes within two hours on the same subject; different pull-request or version numbers are never chained). The outcome is the last recorded answer. Free-text answers are sorted by pattern into: rephrase or clarification request (not an outcome), agreement with the recommendation, option named in words, deferral, rejection, real alternative.

Share = followed / unique decisions that had a recommended option and a recorded outcome. Decisions left without a recorded outcome (dialog closed, skipped, last word a clarification request) are outside the denominator; `shareFollowedIncludingUnresolved` puts them back.

Blind check: 36 chains (12 multi-ask, 16 free-text, 8 option), 35 scored, 28 agree on chaining and outcome (80%); 9 of 12 multi-ask chains were correctly chained, after which the chaining rules were tightened. Free-text answers that endorse the recommendation with a nuance are mostly counted as alternatives, so the figure is a floor.

## Smoothed rate and time estimate (added 2026-11-24)

**Last three months.** `last3Months` = decisions dated 2026-09-01 → 2026-11-24 divided by worked days in that window (same definition: a local day with at least one owner message). The year average (`perWorkingDay`) is unchanged.

**Time estimate.** No time is logged per decision, so `timeEstimate` is a model from sizes:

`seconds = words / 200 wpm × 60 + 4 s × (diagram nodes + edges) + overhead (15 s simple, 60 s dossier)`

| Constant | Base | Low | High | Why |
| --- | --- | --- | --- | --- |
| Reading speed | 200 wpm | 250 | 150 | careful reading of technical prose in a second register (options, trade-offs); skim vs study |
| Per diagram item | 4 s | 3 | 5 | locate a node or follow an edge and read its label |
| Overhead, simple question | 15 s | 10 | 30 | pick an option or type a short reply |
| Overhead, dossier question | 60 s | 30 | 120 | weigh options against the recommendation |

What counts as words:

| Source | Words |
| --- | --- |
| Native dialog | question, option labels and descriptions, plus the agent text shown just before the dialog (shared between the questions of the call) |
| Plain-text request | the whole agent message |
| Logged decision | title, context, options, rationale |
| Dossier | main text of the latest revision, shared equally between its questions; annexes and evidence excluded |

Diagram items: nodes + edges parsed from the diagram sources of 157 dossier diagrams (mean 13.5 items). 57 diagrams of an older dossier format only reference a scene by name and are imputed at that mean. Decisions merged across sources add up their parts with a single overhead.

`minutesByKindNature` uses four natures: design, build, run, unclassified. `unclassified` groups decisions with no clear nature (395) and operational ones that are neither build nor run (223).

Sanity check against measured latency: the wall time between a native dialog and its answer has a median of about 10 minutes, against about 90 seconds in the model; 78% of dialogs were answered no faster than the model's reading time. The wall time includes waiting and context switching, so it bounds the estimate from above rather than validating it.

Limits: an estimate, not a measurement; a floor for dossiers (one revision counted, annexes excluded); writing free-text answers and thinking beyond the fixed overhead are not counted.

## Dossier-first time estimate V2 and removal of unclassified (added 2026-11-24)

### Why `timeEstimate` (V1) understated decision dossiers

Auditing V1 against the underlying corpus reveals five compounding biases on the `dossier` column (`867` decisions = `581` questions from `81` multi-question dossier files + `286` single-question logged decisions, i.e. `367` distinct dossier units):

1. **Per-question reporting vs whole-dossier reading.** The `81` dossier files contain a median of `5` questions (mean `7.26`), `2 456` main-body words (mean `3 028`, `79%` above `1 000` words) and `2` diagrams (mean `2.64`). Dividing body words and diagrams by the accumulated question count across revisions and pooling them with `286` compact logged decisions (mean `323` words, `0` parsed diagrams) produced an apparent median of `245` words and `145 s` (`2.4 min`, mean `190 s` = `3.2 min`) per dossier decision, and omitted any per-dossier framing cost.
2. **Iterative revisions ignored (`1.0×`).** Dossiers are revised across multiple passes (`876` dossier JSON files on disk and revision events in decision logs); counting only the largest single revision ignores re-reading of modified sections and options.
3. **Diagram comprehension understated and partially unparsed.** First, `46` scene-based diagrams in `12` newer-format dossiers were not Mermaid strings and scored `0` items (only `4` items across `46` diagrams), deflating the apparent mean from `19.0` items/diagram (`2 108` items across `111` parsed Mermaid diagrams) to `13.5` and under-imputing the `57` older-format diagrams (`4 064` corrected items across `214` diagrams vs `2 879` in V1). Second, `4 s` per node/edge with zero orientation overhead allotted only `3.2 h` (`192 min`) to all `214` architecture diagrams combined.
4. **Uniform `200 wpm` speed.** Appropriate for in-flow simple questions (`68 s` median, `79 s` mean, kept unchanged in V2), `200 wpm` is too fast for dense architectural prose, option matrices and contract trade-offs (`150 wpm` in V2).
5. **Annexes excluded (`0%` of `361 189` words).** `57` of `81` dossier files carry annexes or evidence (median `1 422` words when present). Full reading of raw evidence dumps is unrealistic, but selective verification is non-zero (modelled as `15%` of annex words, capped at `1 000` words per dossier).

### Revised model (`timeEstimateV2`)

Simple questions are unchanged (`words / 200 wpm × 60 + 15 s`). Each of the `367` dossiers is evaluated as a whole document first, then divided across its questions for the mosaic:

`dossier_seconds = (main_words × 1.35 + min(0.15 × annex_words, 1000)) / 150 wpm × 60 + diagrams × 25 s + diagram_items × 6 s + 90 s + questions × 60 s`

| Constant | Base | Low | High | Rationale |
| --- | --- | --- | --- | --- |
| Reading speed, simple | 200 wpm | 240 | 160 | conversational / in-context reading of prompt and options |
| Reading speed, dossier | 150 wpm | 180 | 125 | analytical reading of dense specifications and trade-offs |
| Revision factor (dossiers) | 1.35× | 1.15× | 1.60× | full first pass plus selective re-reading of revised sections |
| Annex reading (dossiers) | 15% (cap 1 000 w) | 5% (cap 400 w) | 25% (cap 2 000 w) | targeted evidence checks without counting full machine dumps |
| Diagram orientation + per item | 25 s + 6 s/item | 15 s + 4 s | 40 s + 8 s | ~2.3 min for a 19-item architecture diagram (~5–7 min for 2–3 diagrams) |
| Overhead, simple question | 15 s | 10 s | 25 s | choose an option or write a short reply (`~79 s` mean total) |
| Overhead, dossier + per question | 90 s + 60 s/q | 45 s + 35 s/q | 150 s + 90 s/q | context framing once per dossier plus arbitration per question |

Resulting totals (`5 060` decisions): **`176.3 h`** (low **`128.3 h`**, high **`246.9 h`**), with **`91.4 h`** on simple questions (`1.31 min` = `79 s` mean, `68 s` median) and **`84.8 h`** on dossiers (`48.1%` of total time vs `33.4%` in V1). Per dossier question (`867`), the mean rises from `3.17 min` (`190 s`) to **`5.87 min` (`352 s`, median `5.4 min`)**. Across the `367` distinct dossier units, the median is **`5.4 min`** and the mean **`13.9 min`** (`5.4 min` mean on the `286` single-question logged decisions; `39.4 min` median / `43.7 min` mean across all revisions of the `81` multi-question dossier series, i.e. `~6.0 min` per question).

### Removing `unclassified` (`countsByKindNatureNoUnclassified`)

The `618` unclassified items in the 4-nature table combine `395` simple questions with tied top-level `design` vs `operational` scores (`0` in dossiers) and `223` operational items (`195` simple, `28` dossier) with tied `build` vs `run` scores. Two options were evaluated:

- **Option A — Two-stage hierarchical proportional reallocation (recommended, written to `countsByKindNatureNoUnclassified` and `timeEstimateV2`):**
  1. Split the `395` top-level simple ties between `design` and `operational` according to observed simple shares (`1 049 : 2 749` → `+109` design = `1 158`, `+286` operational = `3 035`). Dossier `design` (`645`) and `operational` (`222`) have zero top-level ties and stay exact.
  2. Split total `operational` within each kind according to observed `build : run` shares (`1 374 : 1 180` in simple → `1 633` build, `1 402` run; `88 : 106` in dossier → `101` build, `121` run).
  - Preserves `4 193 + 867 = 5 060` decisions (required for mosaic column totals to match `totals`) and `176.3 h`, while preventing known-operational ties (especially all `28` in dossiers) from leaking into `design`.
- **Option B — Explicit exclusion (`timeEstimateV2.excludedUnclassifiedAlternative`):** drops the `618` unclassified decisions, leaving `4 442` classified decisions (`3 603` simple + `839` dossier) and `161.3 h` (`79.1 h` simple + `82.2 h` dossier). Rejected as primary display because it undercounts total attention time by `8.5%` and creates a discrepancy with the `5 060` headline count.

New fields: `countsByKindNatureNoUnclassified`, `timeEstimateV2` (all prior fields unchanged).

## Reclassifying logged decisions as simple questions (`focusOnly`, added 2026-11-24)

In the initial count and in `timeEstimateV2`, the `dossier` column (`867` items) pooled two distinct artefacts:

- **`581` questions from the `81` true decision dossiers** (`542` dossier-only, `35` merged with a native question dialog, `1` merged with a decision log entry, `3` merged across all three sources);
- **`286` single-question entries recorded only in append-only decision logs** (`240` log-only + `46` merged with a native question dialog), which are logged decisions rather than decision dossiers.

`focusOnly` reclassifies those `286` logged decisions into the `simple` column while leaving every prior field untouched:

1. **Deduplication check.** Cross-source matching had already merged `63` links between native question dialogs and decision-log entries into `46` `native+log` decisions (plus `3` `dossier+native+log` kept in the `581` dossier questions) and `0` remaining pairs meet the pipeline's `0.6` token-containment threshold (`18` same-project pairs sit in the `0.50–0.59` band within `7` days). Moving the `286` items to `simple` raises simple questions from `4 193` to **`4 479`** and sets dossier questions to **`581`**, keeping the **`5 060`** total unchanged.
2. **Nature and two-stage pro-rata reallocation.** Treated as `simple`, the `102` keyword-score ties among the `286` short log titles no longer default to `design` (a tie-breaker reserved for dossiers) and are reallocated pro rata in two stages with the other `395` simple nature ties:
   - `simple` (`4 479`): **`1 269` design**, **`1 737` build**, **`1 473` run**;
   - `dossier` (`581`): **`466` design**, **`36` build**, **`79` run**.
3. **Unchanged V2 time model.** Evaluating the `81` dossiers with the whole-dossier V2 formula and the `4 479` simple questions (including the `286` logged decisions, mean `294.5` words, `103 s` mean / `61 s` median) with `200 wpm + 15 s`:
   - **`81` dossiers (`581` questions):** **`43.7 min` mean**, **`39.4 min` median**, low **`28.8 min`**, high **`64.1 min`** (`6.1 min` mean per dossier question), totalling **`59.0 h`** (`2 822` min design, `208` min build, `513` min run);
   - **`4 479` simple questions:** **`80 s` (`1.33 min`) mean**, **`67 s` (`1.12 min`) median** (low `64 s`, high `106 s` mean), totalling **`99.7 h`** (`1 689` min design, `2 313` min build, `1 977` min run);
   - **Total attention time:** **`158.7 h`** (low **`118.8 h`**, high **`218.9 h`**); dossiers account for **`11.5%`** of decisions and **`37.2%`** of total attention time (low `32.7%`, high `39.6%`);
   - **Per worked day:** **`18.7` decisions** and **`0.59 h` (`35.3 min`)** over the `270` worked days of the year (low `0.44 h`, high `0.81 h`); **`44.5` decisions** and **`1.48 h` (`88.5 min`)** over the `84` worked days of the last three months (`2026-09-01 → 2026-11-24`, low `1.09 h`, high `2.05 h`).

New field: `focusOnly` (all prior fields unchanged).
