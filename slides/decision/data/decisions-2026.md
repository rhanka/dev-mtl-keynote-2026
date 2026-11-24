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
