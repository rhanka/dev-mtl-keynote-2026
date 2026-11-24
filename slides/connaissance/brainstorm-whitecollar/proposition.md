# View `collab`: white collars working together, each with an agent

Proposal for the `connaissance` slide, implemented locally on 24 Nov 2026 for the speaker's review.
Status: `draft`, not validated by the speaker.

Local URL: `http://127.0.0.1:8790/#at=connaissance/collab&lang=fr`

## The sequence it belongs to

A second request of the same day reshaped the views before it (see `../decisions-connaissance.md`, section 8): scenario A
is rarely chosen, scenario B (AI for growth) is generally preferred, and robotics is shown in B only.

| Step | View | Local URL |
|---|---|---|
| 1 | `scen`: A (rarely chosen) and B (generally preferred) side by side | `http://127.0.0.1:8790/#at=connaissance/scen&lang=fr` |
| 2 | `scenb` (new): A fades, B slides to the centre, no robot | `http://127.0.0.1:8790/#at=connaissance/scenb&lang=fr` |
| 3 | `robots`: the robots arrive in B only | `http://127.0.0.1:8790/#at=connaissance/robots&lang=fr` |
| 4 | `collab` (new, this note): back to B without robots, white collars in the right loop | `http://127.0.0.1:8790/#at=connaissance/collab&lang=fr` |
| 5 | `onto`: unchanged | `http://127.0.0.1:8790/#at=connaissance/onto&lang=fr` |

## The request (speaker, 24 Nov 2026, summarised)

Between `robots` ("Then: robots piloted by AI") and `onto` ("At the core: the ontology"): come back to the
version without robots and focus on collaborative work among white collars, placed inside the infinity sign,
under the processes, on the right loop only. Tie two people of two teams, each using an agent, to the process.
Three points to make:

1. The interaction between people who each use an agent is still an open subject (the speaker's motivation
   for creating h2a). Each person works in a defined role and is transparent about the use of agents inside
   the process (human in the loop).
2. As soon as an agent writes into an application (ERP, PLM, MES), a company-level frame is still missing:
   a policy, meaning a formally framed human in the loop, that states which risk is accepted when the agent
   writes back into the system of record: trust, security and sometimes law and compliance (important in
   aerospace).
3. Every decision, and the context taken for it, is traced, in particular to avoid hidden decisions.

## What is on screen

One framing of the right loop (`cam(1296, 592, 700)`), no robot, no blue collar. Ink for the process, orange
for the people, their link and what is asked of them. Fourteen words or short labels, one source tag.

| Element | Drawing (part) | Words |
|---|---|---|
| The process | the fictional non-conformity process of view `bpmn`, reduced to two lanes and four tasks (`cwPool`) | pool title, "Quality", "Engineering", "Draft concession", "Analyse", "Decide", "Update work order" (terms of K6, reused) |
| Tasks done by an agent | a star on three tasks, as in `bpmn2` (`cwPool`) | none |
| The decision stays human | orange frame and person mark on "Decide", as in `bpmn2` (`cwAcc`) | "Decide" in orange |
| Two people, two teams | two white collars in orange under the pool, each under the task of their lane, tied to it by a dashed line (`cwPpl`, `cwAcc`) | none (the lanes name the teams) |
| Each with an agent | a ringed star beside each person, the AI glyph of the slide (`cwPpl`) | "agent" twice |
| The interaction between them | an orange double arrow between the two people, the same ink and weight as the hand-over between the two lanes above (`cwAcc`) | "human ↔ human", "each with an agent, each in a role" |
| The application | the application pictogram of view `layers`, at the end of the flow (`cwPool`) | "MES" |
| The missing policy | a gateway in dashes on the arrow that writes into the MES; dashes mean an absence everywhere in this slide (`cwAcc`) | "Company policy: to be written", "formal HITL: trust · security · compliance" |
| The trace | a log sheet under the gateway (`cwPool`) | "Trace", "every decision, with its context" |
| Sources | one tag at the bottom right, same class as the note of view `y26` | "Landmarks: AI Act art. 12 & 14 · EASA · W3C PROV" |

Why the MES: the process is the one already drawn in `bpmn` (non-conformity handling), and its last task is
"Update work order". A work order lives in the MES; the view `layers` says so two steps later ("a work order
in the MES"). A PLM write would need an engineering-change process, which the slide does not show.

Why inside the `scen` chapter (header entry "Two scenarios") and not a chapter of its own: the slide's header
has eight entries bound to the keys 1 to 8, and the view continues the thread of the people ("to manage: the
change" in scenario B). In the deck header it has its own tab, "Collaboration" (`deck/deck-data.js`).

Not on screen, on purpose: h2a is named in the narration and in the "about this view" panel only; no A2A or
MCP logo or name on the drawing; no programme, manufacturer or supplier name.

## Concept → on-screen element → source

Status: `verified` = page opened and read on 24 Nov 2026; `secondary` = read through search summaries or a
third party, the primary text was not opened (paywall, login or refusal of automated access).

| Concept | On screen | Source | What the source says | Status |
|---|---|---|---|---|
| Human oversight (human in the loop) | orange "Decide" task held by a person | EU AI Act, Regulation (EU) 2024/1689, art. 14 "Human oversight" | high-risk systems "can be effectively overseen by natural persons during the period in which they are in use"; the overseer can "disregard, override or reverse the output" and must "remain aware of the possible tendency of automatically relying or over-relying on the output" (automation bias) | `verified` |
| Who oversees, with which authority | the two people, each under the task of their lane | EU AI Act, art. 26(2), obligations of deployers | deployers "assign human oversight to natural persons who have the necessary competence, training and authority" | `verified` |
| Defined roles in human-AI work | "each in a role"; the lanes | NIST AI RMF 1.0 (NIST AI 100-1, 26 Jan 2023), GOVERN 2.1 and GOVERN 3.2 | roles, responsibilities and lines of communication are documented; policies "define and differentiate roles and responsibilities for human-AI configurations and oversight of AI systems" | framework and date `verified`; subcategory wording `secondary` |
| Human-AI teaming in aviation | a person and an agent as a pair | EASA, Artificial Intelligence Concept Paper Issue 2, "Guidance for Level 1 & 2 machine-learning applications", 6 Mar 2024 | Level 1 applications enhance human capabilities; Level 2 introduces "human-AI teaming" (HAT), automatic decision-making under the oversight of a human end user | `verified` (news page; the paper itself was not read) |
| Agent to tools | not drawn | Model Context Protocol, introduction | "an open-source standard for connecting AI applications to external systems" | `verified` |
| Agent to agent | not drawn | A2A protocol (Linux Foundation) | "An open protocol enabling communication and interoperability between opaque agentic applications"; "MCP connects an agent to tools, APIs, and data. A2A connects it to other agents." Its actors are one user, a client agent and a remote agent | `verified` |
| Human with agent ↔ human with agent | the orange double arrow between the two people | no standard found | neither MCP nor A2A defines two people, each with an agent, each in a role, nor a duty to tell the other person that an agent did the work. This gap is the speaker's reading and his stated motivation for h2a | `not covered` by the two protocols read |
| Declared use of agents (transparency) | "a declared agent" (subtitle) | OWASP Top 10 for Agentic Applications, 9 Dec 2025: ASI09 "Human-Agent Trust Exploitation", ASI07 "Insecure Inter-Agent Communication" | an agent's persuasive explanation can lead a person to approve a harmful action | `verified` (announcement page) |
| Agent identity and rights when it writes | the gateway before the MES | same OWASP list: ASI03 "Identity & Privilege Abuse", ASI02 "Tool Misuse" | agents that inherit too much access or reuse credentials | list `verified`; descriptions `secondary` |
| Company policy, accepted risk | the gateway in dashes, "Company policy: to be written" | ISO/IEC 42001:2023 (AI management system); NIST AI RMF MAP 1.5 | a management system with an AI policy, roles and controls for the use of AI; "Organizational risk tolerances are determined and documented" | `secondary` (ISO page refused automated access; NIST wording from search) |
| Compliance in aerospace: who may accept a nonconformity | "compliance"; the "Decide" task in the engineering lane | EN 9100 / AS9100D, clause 8.7 "Control of nonconforming outputs" | acceptance under concession needs authorization by a relevant authority; the organization defines who may review and disposition nonconforming outputs | `secondary` |
| Records and traceability in production | the log sheet, "Trace" | EASA Part 21 (Regulation (EU) No 748/2012), point 21.A.5 "Record-keeping" and its AMC/GM | records are kept traceable and retrievable for the whole retention period; for production: conformity justification and attestation data | `secondary` |
| Logs of an AI system | "Trace" | EU AI Act, art. 12 "Record-keeping"; art. 26(6) | "High-risk AI systems shall technically allow for the automatic recording of events (logs) over the lifetime of the system"; deployers keep the logs "at least six months" | `verified` |
| A decision with its context (provenance) | "every decision, with its context" | W3C PROV-O, Recommendation, 30 Apr 2013 | an entity `wasGeneratedBy` an activity that `used` other entities and `wasAssociatedWith` an agent, who may have `actedOnBehalfOf` another agent. A decision is the entity, the context is what the activity used, the person and the agent are the PROV agents | `verified` |

Source links:

- https://artificialintelligenceact.eu/article/14/ · https://artificialintelligenceact.eu/article/12/ · https://artificialintelligenceact.eu/article/26/ (unofficial reading site of the Regulation; official text: https://eur-lex.europa.eu/eli/reg/2024/1689/oj)
- https://www.nist.gov/itl/ai-risk-management-framework · https://airc.nist.gov/airmf-resources/airmf/5-sec-core/
- https://www.easa.europa.eu/en/newsroom-and-events/news/easa-publishes-artificial-intelligence-concept-paper-issue-2-guidance-level-1-2-machine-learning · https://www.easa.europa.eu/en/document-library/general-publications/easa-artificial-intelligence-concept-paper-issue-2
- https://modelcontextprotocol.io/introduction · https://a2a-protocol.org/latest/ · https://a2a-protocol.org/latest/topics/key-concepts/
- https://genai.owasp.org/2025/12/09/owasp-top-10-for-agentic-applications-the-benchmark-for-agentic-security-in-the-age-of-autonomous-ai/
- https://www.iso.org/standard/42001
- https://ma.iaqg.org/wp-content/uploads/2019/10/9100-2016_clarification_table-1.pdf (IAQG clarification table for 9100:2016; the standard itself is sold)
- https://eur-lex.europa.eu/eli/reg/2012/748/oj
- https://www.w3.org/TR/prov-o/

## Limits of the sourcing

- The EU AI Act articles apply to high-risk AI systems as the Regulation defines them. Nothing here says that an
  agent writing a work order is such a system; the articles are used as the reference wording for oversight and logs.
- The NIST page read on 24 Nov 2026 says the AI RMF 1.0 "is being revised"; subcategory numbers may change.
- EASA Level 3 (more autonomous systems) is not covered by Issue 2 and was not read.
- "A company policy is still missing" is the speaker's reading, written as such in the "about this view" panel.
  No survey was looked for.
- Not looked for: a source that uses the words "hidden decision" for agents. The words are the speaker's.
- EN 9100, ISO/IEC 42001 and the AMC/GM of Part 21 were not opened in their primary text.

## Narration (`presenter/script.json`, chapter `connaissance/collab`)

French (primary):

1. Je reviens un instant à ce scénario sans les robots, du côté des cols blancs.
2. Deux personnes, de deux équipes, dans le même processus : chacune travaille avec son agent.
3. Entre agents, les protocoles existent. Entre humains qui utilisent chacun leur agent, tout reste à faire.
4. C'est ce qui m'a conduit à créer h2a.
5. Chacun tient un rôle défini, et dit quand son agent a travaillé : l'humain reste dans la boucle.
6. Et dès que l'agent écrit dans une application, ici le MES, il manque encore une politique d'entreprise.
7. Quel risque accepte-t-on ? Confiance, sécurité et, en aéronautique, conformité.
8. Enfin, chaque décision est tracée, avec le contexte qui l'a fondée : pas de décision cachée.

English: same eight sentences, in `script.json`. The 11-minute script has a two-sentence version and the
chapter is cut from the short walk (`short: false`).

Voice (selected set: `presenter/voice/selected.json`, v3, cloned voice). Four chapters have no sound in the local build
and run on the presenter's clock, with subtitles and timing from the text; the other chapters keep their sound:

| Chapter | Why | Sentences |
|---|---|---|
| `connaissance/scen` | text changed (sentences 4 and 5); the old take is left out by `retake: true` | 7 |
| `connaissance/scenb` | new | 2 |
| `connaissance/robots` | text rewritten; the old take is left out by `retake: true` | 4 |
| `connaissance/collab` | new | 8 |

To produce them, as for the other chapters of the set: `presenter/voice/clone-v2.mjs` with
`--only connaissance/scen,connaissance/scenb,connaissance/robots,connaissance/collab` (same reference and checks as
`presenter/voice/v3/README.md`), French and English, or recordings named as in `presenter/kit-enregistrement.md`; then
remove `retake` from `scen` and `robots` in `presenter/script.json`, run `node tools/publish-media.mjs --voice` and the
site build. The exact command line of the clone tool was not run here.

## 3D mode

`cinematic/src/45-connaissance.js` builds `scen`, `robots`, `layers` and `onto` as scenes. `scenb` and `collab` have no
scene: the cinematic mode shows the slide itself on the wall, as it does for every view without a scene (checked on
24 Nov 2026 in a headless browser with a GPU: 3D mode entered, `scen` → `scenb` → `robots` → `collab` → `onto`, no page
error). In the 3D `robots` scene only B is shown, at its place on the right; it is not moved to the centre.

## Open questions for the speaker

1. Title: "Collaborer, chacun avec son agent" (in use) or "Entre humains, avec leurs agents" (`t.collab`, option b).
2. h2a on the slide, as a small word on the orange arrow, or in the narration only (in use)?
3. MES (in use), or another application for another process (PLM with an engineering change, ERP with an order)?
4. "Company policy: to be written" states an absence. Softer wording available: "Company policy" alone (`w.policy`, option b).
5. The view sits in the header entry "Two scenarios" of the slide; a ninth entry is possible but shifts the keys 1 to 8.
6. Should the trace also be tied to the "Decide" task by a line? Today it hangs under the gateway only.
