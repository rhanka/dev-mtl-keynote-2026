# Research C — People, graph memory, factory metaphors, HITL calibration

Keynote: "Du code à la décision : les développeurs, éclaireurs de l'IA ?" — /dev/mtl, 2026-11-27.
Research date: 2026-11-21. Status labels: `verified` (primary source read), `secondary` (only secondary sources read), `unverified`, `not found`.

---

## 1. Antoine Carrière — "bot sitting" LinkedIn post

**Status: `not found`.** No indexed copy of the post was found. LinkedIn returns HTTP 999 to automated fetches, and no search engine snippet, repost or cache shows an Antoine Carrière post about bot-sitting. Searches run: "Antoine Carrière" + bot sitting / bot-sitting / botsitting / babysitting, `site:linkedin.com/posts`, French variants.

**Who is Antoine Carrière? `unverified` — several namesakes exist, none tied to the post:**
- Antoine Carriere, San Francisco: ~7 yrs BCG, ~14 yrs Google, founder of Firefly AI (2018) and TalimAI (2023, "Brio" AI coach); "Advisor, Product Strategy & Operations Leader"; joined the Umbrex consultant network on 2025-10-10. https://umbrex.com/news-articles/welcoming-new-member-antoine-carriere/
- Antoine Carrière, WSP in Canada / Concordia University (Montréal area). https://www.linkedin.com/in/acarriere/
- Antoine Carrière, Bisson Expert / Cégep André-Laurendeau (Québec). https://www.linkedin.com/in/antoine-carri%C3%A8re-57848b177/
- **Action:** ask the speaker for the post URL (or a screenshot) and Antoine's current title. Do not put a name or title on a slide until confirmed.

**Context the post almost certainly refers to (`verified`): the term "botsitting" (Glean Work AI Institute, 2026).**
- Glean Work AI Institute, *Work AI Index 2026* / report "Botsitting, botshitting, and the hidden human labor of AI at work". Survey of 6,000 full-time digital workers (3,000 US, 1,500 UK, 1,500 AU), fielded Dec 2025 – Jan 2026. https://www.glean.com/work-ai-institute/reports/work-ai-index
  - Botsitting = "the largely unrecognized, unbudgeted, and untracked labor of making AI usable" (feeding context, supervising output, debugging, cleaning up).
  - Botshitting = "the act of shipping AI-generated work that workers haven't verified".
  - Figures: 6.4 h/week botsitting = 37% of AI-related time (vs 36% actually using AI); AI said to save ~11 h/week; only 13% say their organization performs significantly better; 69% admit botshitting; 41% sometimes deliver AI work they could not explain; 36% of AI sessions "fail".
  - Quote: "AI has arrived in the workplace. The organizational impact has not."
- HBR, Rebecca Hinds & Paul Leonardi, "How Much Time Do Your Employees Spend Botsitting?", 2026-08-05. https://hbr.org/2026/08/how-much-time-do-your-employees-spend-botsitting — "What he got instead was a second job: managing the agent he'd hired to manage his calendar."
- French coverage: Next.ink (Jean-Marc Manach), 2026-06-18 — « le travail nécessaire pour rendre l'IA utilisable, notamment en lui fournissant le contexte manquant ». https://next.ink/242659/botsitting-botshitting-quand-lia-au-travail-cree-plus-de-travail-quelle-nen-supprime/
- Forbes (Aytekin Tank), "Is Botsitting Draining Your Team's Morale?", 2026-11-03 (title/date from search; page 403). https://www.forbes.com/sites/aytekintank/2026/11/03/is-botsitting-draining-your-teams-morale/

**Quote-ready:** « 6,4 heures par semaine à faire du *botsitting* : plus de temps à garder les bots qu'à s'en servir » — Glean Work AI Index 2026 (n = 6 000). *(Attribute the "bot sitting" framing to Antoine Carrière only once his post is confirmed.)*

---

## 2. Fabien Antoine — the "neurodivergence" article revealed by CLI usage

**Status: `verified` — found, but the date is 2026-02-27, not January 2026.**

- **Title (FR):** « CLIs de code et Chat : trace éphémère d'une neurodivergence sociale numérique »
- **Title (EN):** "Code CLIs and Chat: an ephemeral trace of digital social neurodivergence"
- **Date:** 2026-02-27 (front matter; first commit 2026-02-27, vocabulary note added 2026-02-28). 10 min read.
- **URLs:** FR https://www.sent-tech.ca/blog/neurodivergent-society/ — EN https://www.sent-tech.ca/en/blog/neurodivergent-society/ (HTTP 200 checked). Source: https://github.com/rhanka/sentech-forge/blob/main/src/content/blog/fr/neurodivergent-society.md
- The phrase "divergence neuronale masquée" does **not** appear in the article; the wording is "neurodivergence sociale numérique". If the speaker remembers a January LinkedIn post with the "masked" wording, it was not found (`not found`); the blog article is the citable source.
- Sibling posts in the same series (all Feb 2026): "Vibe coding vs software engineering assisté par l'IA" (02-18), "Progrès récents des capacités des modèles" (02-20), "Tests d'alternatives à Cursor" (02-21), "Autonomie IA dans le cycle de dev" (02-22, useful for §5: guardrails, environments, "staying involved on SPEC and UAT", UAT ≈ 50% of the work).

**Key quotes (FR original):**
- « L'IA est neurodivergente, et renforce nos neurodivergences, de là à contaminer tout un secteur (SaaSpocalypse), en accélérant le codage de façon inutilement biaisée […], mais tellement grisante (la dopamine, un autre biais). »
- « Est-ce que le mode CLI pour coder en subagentique est un biais socio-cognitif ? Probablement ! »
- « Avoir un conductor nécessite d'utiliser le "LLM" comme un "manager", alors qu'il n'en a pas les skills. Il délègue à de supers développeurs LLM, qui eux ont été entraînés pour. » — the management angle.
- « on en vient à abandonner l'idée de regarder (tout) le code, et de séparer le pilotage des agents de l'éditeur de code. »
- « Mon hypothèse est que nous passerons d'un software engineering "XaC" (everything as code) à "XaD" (everything as data […]) » — bridge to the graph/llm-wiki section.
- « La CLI est paradoxalement l'outil de productivité du software engineer de 2026 mais son outillage s'éloigne des tendances de l'UX. »
- Disclaimer to keep on stage: « Je suis moi-même neuro-atypique, et je déteste mettre des labels ou en avoir. »

**Quote-ready:** « L'IA est neurodivergente, et renforce nos neurodivergences. » — Fabien Antoine, sent-tech.ca, 27 février 2026.

---

## 3. Graph + LLM-wiki trend

### 3a. Karpathy — "LLM Knowledge Bases" → `llm-wiki.md` (`verified`)
- X post "LLM Knowledge Bases", 2026-04-02: "a large fraction of my recent token throughput is going less into manipulating code, and more into manipulating [knowledge]…" https://x.com/karpathy/status/2039805659525644595 — view count reported 16–22M (`secondary`).
- Follow-up "idea file" post, 2026-04-04 ("Wow, this tweet went very viral! … you just share the idea, then the [agent builds it]"). https://x.com/karpathy/status/2040470801506541998
- Gist "LLM Wiki" (`llm-wiki.md`), created 2026-04-04; 5,000+ stars and 5,000+ forks shown on page. https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f
  - "[The LLM] incrementally builds and maintains a persistent wiki" between you and the raw sources.
  - "the wiki is a persistent, compounding artifact."
  - "You never (or rarely) write the wiki yourself — the LLM writes and maintains all of it."
  - Memex lineage: "related in spirit to Vannevar Bush's Memex (1945)… The part he couldn't solve was who does the maintenance."
  - "Obsidian is the IDE; the LLM is the programmer; the wiki is the codebase."
- Adoption: VentureBeat coverage https://venturebeat.com/data/karpathy-shares-llm-knowledge-base-architecture-that-bypasses-rag-with-an ; many community implementations (Claude Code skill packs, Obsidian second-brain repos) (`secondary`). Pushback: "just RAG with extra steps" (`secondary`).

**Quote-ready:** "Obsidian is the IDE; the LLM is the programmer; the wiki is the codebase." — Andrej Karpathy, llm-wiki gist, 4 April 2026.

### 3b. GraphRAG (Microsoft) (`verified`)
- Paper "From Local to Global: A Graph RAG Approach to Query-Focused Summarization" (Edge et al., April 2024), arXiv 2404.16130.
- Microsoft Research retrospective "The evolution of GraphRAG" (undated, likely late 2026): paper "now has 3.9k citations since April 2024", repo 36k+ GitHub stars; successors LazyGraphRAG, GraphRAG Zero (in Foundry IQ / Azure AI Search); "featured in Gartner's Hype Cycle for Generative AI". https://www.microsoft.com/en-us/research/story/the-evolution-of-graphrag-advancing-systems-and-evaluation-together/

### 3c. Graph memory for agents
- **Zep / Graphiti** — "Zep: A Temporal Knowledge Graph Architecture for Agent Memory", Rasmussen et al., arXiv 2501.13956, 2025-01-20. Bi-temporal model (event time vs ingestion time); beats MemGPT on Deep Memory Retrieval and LongMemEval. https://arxiv.org/abs/2501.13956 — code https://github.com/getzep/graphiti (`verified`)
- **Cognee** (Berlin) — €/$7.5M seed, 2026-02-19, led by Pebblebed; "memory layer for AI agents" built on knowledge graphs. https://www.cognee.ai/cognee-raises-seven-million-five-hundred-thousand-dollars-seed (`secondary`)
- **Neo4j** — Neo4j Labs `neo4j-agent-memory` (short-term, long-term entity graph, reasoning traces in one graph; integrated in Microsoft Agent Framework); "Relate by Neo4j" embedded graph DB for agents announced at NODES 2026 (2026-11-12). https://neo4j.com/labs/agent-memory/ (`secondary`)

### 3d. Context engineering (`verified`)
- Tobi Lütke (Shopify), June 2025: "I really like the term 'context engineering' over prompt engineering. It describes the core skill better: the art of providing all the context for the task to be plausibly solvable by the LLM." https://twitter.com/tobi/status/1935533422589399127
- Andrej Karpathy, 2025-06-25: "+1 for 'context engineering' over 'prompt engineering'." — the widely quoted continuation "context engineering is the delicate art and science of filling the context window with just the right information for the next step" is from the same thread (`secondary`, check on X before quoting verbatim). https://twitter.com/karpathy/status/1937902205765607626 ; roundup: https://simonwillison.net/2025/Jun/27/context-engineering/
- Anthropic, "Effective context engineering for AI agents" (Sept 2025): "good context engineering means finding the smallest possible set of high-signal tokens that maximize the likelihood of some desired outcome"; "context rot". https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents

### 3e. 2026 analyst position of graphs (`secondary` — no Gartner primary text accessible)
- Atlan "Context & Chaos", 2026-08-13, reading ten 2026 Gartner Hype Cycles (incl. Agentic AI, Data Management, Emerging Tech): **knowledge graphs "climbing the slope"** (Slope of Enlightenment) next to metadata management; **context graphs at the Innovation Trigger**, entering six cycles at <1% penetration, "High" benefit. https://atlan.com/context-and-chaos/issue/gartner-hype-cycles-2026-nobody-owns-context/
- Gartner, "Top Trends in D&A for 2026: Handling Complex Use Cases With GraphRAG" (Feb 2026, paywalled). https://www.gartner.com/en/documents/7444326
- Exact 2026 phase of GraphRAG on the GenAI hype cycle: `unverified`.

**Quote-ready (section):** « Le graphe de connaissances grimpe la pente de l'éclaircissement ; le "context graph" vient à peine d'apparaître au déclencheur d'innovation » — lecture de dix Hype Cycles Gartner 2026 (Atlan, août 2026) — *flag as secondary on slide*.

---

## 4. Factory / swarm metaphors in agentic software development

- **Dan Shapiro, "The Five Levels: from Spicy Autocomplete to the Dark Factory"**, 2026-01-23 (`verified`). https://www.danshapiro.com/blog/2026/01/the-five-levels-from-spicy-autocomplete-to-the-software-factory/ — modeled on driving-automation levels (0–5). L0 spicy autocomplete; L1 coding intern; L2 junior developer; L3 developer = "full-time code reviewer"; L4 engineering team ("a robotaxi… you write specs… leave for 12 hours, and check to see if the tests pass"); L5 dark factory: "It's a black box that turns specs into software… It's dark, because it's a place where humans are neither needed nor welcome." He knows "a handful of people" at L5, in "small teams, less than five people". Summary: https://simonwillison.net/2026/Jan/28/the-five-levels/
- **StrongDM "Software Factory"** (`verified` via Simon Willison, 2026-02-07). https://simonwillison.net/2026/Feb/7/software-factory/ — charter: "Code must not be written by humans" / "Code must not be reviewed by humans"; "If you haven't spent at least $1,000 on tokens today per human engineer, your software factory has room for improvement"; "Digital Twin Universe" = "behavioral clones of the third-party services our software depends on"; agent "Attractor"; team of three. Willison's reservation: "If these patterns really do add $20,000/month per engineer to your budget they're far less interesting to me." Critical legal view: Stanford CodeX, "Built by Agents, Tested by Agents, Trusted by Whom?", 2026-02-08. https://law.stanford.edu/2026/02/08/built-by-agents-tested-by-agents-trusted-by-whom/
- **Steve Yegge, "Gas Town"**, open-sourced 2026-01-01 (`secondary`): orchestrator for 20–30 parallel Claude Code agents; roles Mayor (coordinator), Polecats (disposable workers), Refinery (merge queue), Witness, Deacon; state in git-backed "hooks" and Beads issue tracker; Yegge himself warns most people should stay away, and that "the mayor is dumb as rocks". https://github.com/steveyegge/gastown ; analysis: https://maggieappleton.com/gastown ; heise: https://heise.de/-11178824
- **Anthropic multi-agent research system**, 2025-06-13 (`verified`). Lead Opus 4 + Sonnet 4 subagents beat single-agent Opus 4 by 90.2% on internal research eval; multi-agent uses ~15× the tokens of chat; token usage explains ~80% of performance variance. https://www.anthropic.com/engineering/multi-agent-research-system
- **Rakuten × Claude Code, 7-hour autonomous run** (`verified`, vendor case study). Kenta Naruse had Claude Code implement activation-vector extraction in vLLM: 7 hours, single run, 99.9% numerical accuracy vs reference; "didn't write any code during those seven hours… just provided occasional guidance"; time-to-market 24 → 5 days (−79%). https://www.anthropic.com/customers/rakuten — caveat: "99.9%" is one method's numerical match, and the vLLM "12.5M lines" figure is disputed (`secondary`, https://wavect.io/blog/ai-coding-agents-context-not-intelligence/).
- **Agent fleets / manager surfaces:**
  - Google Antigravity (2025-11-18, with Gemini 3): "Manager Surface… where you can spawn, orchestrate, and observe multiple agents working asynchronously across different workspaces". https://developers.googleblog.com/en/build-with-google-antigravity-our-new-agentic-development-platform/ (`verified` via search snippet)
  - Claude Code "agent teams" (experimental, flag `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS`, ~Feb 2026): a lead session spawns teammates with their own context, shared task list, peer messaging. https://code.claude.com/docs/en/agent-teams
  - Cursor cloud/background agents: ">30% of merged PRs" at Cursor created by autonomous cloud agents (`secondary`, Cursor self-report).
  - "Agent manager" role: HBR, Suraj Srinivasan & Vivienne Wei, "To Thrive in the AI Era, Companies Need Agent Managers", 2026-02-12 — "leaders responsible for orchestrating how AI agents learn, collaborate, perform, and work safely alongside humans." https://hbr.org/2026/02/to-thrive-in-the-ai-era-companies-need-agent-managers . Diginomica (Sept 2026): not yet a universally adopted formal title (`secondary`).
- **Jidoka / Andon — the HITL metaphor (`verified` primary):**
  - Toyota (official): "Jidoka in the TPS is 'automation with a human touch,' where human wisdom is added to automation." "The machine or equipment can detect the abnormality and stop automatically." "When equipment stops, the andon (problem display board) lights up to notify workers of the abnormality." Origin: Sakichi Toyoda's automatic loom (stops when a thread breaks). Jidoka + Just-in-Time = the two pillars of TPS. https://global.toyota/en/company/vision-and-philosophy/production-system/ ; UK explainer https://mag.toyota.co.uk/jidoka-toyota-production-system/
  - Applied to agents (practitioner level, `secondary`): open-source "Jidoka" AI software factory (Define → Build → Check → Finish, dashboard "andon strip" of runs needing a human) https://github.com/TDSchreur/jidoka ; T3 Code issue proposing deterministic gates as "Andon cords" (schema checks, bounded retries, then halt) https://github.com/tannerpolley/t3code/issues/408 ; arXiv "Hard Stop" proposes an out-of-band "Epistemic Andon Cord" for agents (2026) https://arxiv.org/pdf/2609.29808 . Caveat (The New Stack): pulling an Andon cord when no human is on duty just builds a queue. https://thenewstack.io/silent-ai-agent-failures/
  - Note for the talk: the "dark factory" is the opposite pole of jidoka. Toyota did not turn the lights off: it made machines stop themselves and call a human. Shapiro's L5 removes the human. Jidoka keeps the human for the abnormality, which is the decision.

**Quote-ready:** « Le jidoka, c'est "l'automatisation avec une touche humaine" : la machine s'arrête d'elle-même dès qu'il y a une anomalie, et appelle l'humain. » — Toyota Production System. Contrast: "It's dark, because it's a place where humans are neither needed nor welcome." — Dan Shapiro, 23 Jan 2026.

---

## 5. Calibrating human-in-the-loop by environment

- **Knight First Amendment Institute / UW — "Levels of Autonomy for AI Agents"**, Kevin Feng, David McDonald, Amy Zhang; arXiv 2506.12469 (June 2025), Knight page 2025-07-28 (`verified`). https://knightcolumbia.org/content/levels-of-autonomy-for-ai-agents-1 — five levels defined by the **user's role**: L1 Operator ("the user is in charge at all times"), L2 Collaborator, L3 Consultant, L4 Approver ("only required to interact with the agent when the agent encounters a blocker it cannot resolve on its own"), L5 Observer ("does not require, and comes with no means for, user involvement"). Thesis: "autonomy can instead be a deliberate design decision made by agent developers" — separate from capability. Proposes "autonomy certificates": "a digital document that prescribes the maximum level of autonomy at which an agent can operate."
- **Anthropic — "Measuring AI agent autonomy in practice"**, 2026-02-18 (`verified`). https://www.anthropic.com/research/measuring-agent-autonomy — Claude Code 99.9th-percentile turn length went from <25 to >45 min (Oct 2025 → Jan 2026); full auto-approve ~20% of sessions for new users → >40% by 750 sessions; interrupts ~5% of turns (new) → ~9% (experienced); on complex tasks Claude stops to ask more often than humans interrupt; public API: ~50% of tool calls are software engineering, 80% have a safeguard, 73% appear to have a human in the loop, 0.8% appear irreversible. Key line: "effective oversight doesn't require approving every action but being in a position to intervene when it matters"; "too early to mandate specific interaction patterns".
- **"Measuring Agents in Production"** (Pan, Arabzadeh, Cogo et al., UC Berkeley / Stanford / IBM / Intesa Sanpaolo; arXiv 2512.04123, v3 2026-02-03; 306 practitioners, 20 case studies) (`verified`). https://arxiv.org/abs/2512.04123 — "68% execute at most 10 steps before human intervention"; 47% fewer than 5; "Human judgment dominates evaluation (74%), with LLM-as-a-judge (52%) as complement"; "Reliability remains the primary bottleneck."
- **EU AI Act, Article 14 — Human oversight** (`verified` text; timeline `secondary`). Art. 14(1): high-risk AI systems shall be designed "in such a way, including with appropriate human-machine interface tools, that they can be effectively overseen by natural persons during the period in which they are in use." Art. 14(4) asks that overseers can understand capacities/limits, stay aware of **automation bias**, correctly interpret output, decide not to use or override it, and "interrupt the system through a 'stop' button or a similar procedure" (an Andon cord in law). Text: https://artificialintelligenceact.eu/article/14/ . Timeline: the Digital Omnibus on AI (Regulation (EU) 2026/1744, adopted June 2026) moved Annex III high-risk obligations to **2027-12-02** and Annex I (products) to 2028-08-02. https://www.gibsondunn.com/eu-ai-act-omnibus-agreement-postponed-high-risk-deadlines-and-other-key-changes/ ; https://labs.cloudsecurityalliance.org/research/csa-research-note-eu-ai-act-omnibus-vii-deadline-delay-20260/
- **Lisanne Bainbridge, "Ironies of Automation"**, *Automatica* 19(6):775–779, 1983, DOI 10.1016/0005-1098(83)90046-8 (`verified` via scanned copy). https://gwern.net/doc/sociology/technology/1983-bainbridge.pdf — "the more advanced a control system is, so the more crucial may be the contribution of the human operator." Core ironies: automation leaves the human the hardest, rarest tasks; skills decay without practice; monitoring is something humans do badly. Directly maps to botsitting / review fatigue.
- **Speaker's own practice** (`verified`): "Autonomie IA dans le cycle de dev", 2026-02-22 — autonomy "depends on strict guardrails…, a controlled environment, and a disciplined single- or multi-branch workflow"; sessions "can be autonomous from specification through CI supervision; the important part is staying involved on SPEC and UAT". https://www.sent-tech.ca/en/blog/ai-dev-autonomy/
- **Suggested environment grid for the talk** (synthesis, not a source): regulated (EU AI Act high-risk, aviation, health) → Knight L1–L2, human approves, Art. 14 stop button; industrial / safety-critical → L3–L4 with jidoka (auto-stop + andon), Bainbridge drills; startup / internal tooling → L4, sometimes L5 "dark factory" on bounded scope with digital twins and scenario tests (StrongDM). The dial is set by **cost of an irreversible error × reversibility**, not by model capability (Knight thesis; Anthropic 0.8% irreversible metric).

**Quote-ready:** "The more advanced a control system is, so the more crucial may be the contribution of the human operator." — Lisanne Bainbridge, *Ironies of Automation*, 1983. Pair with: "effective oversight doesn't require approving every action but being in a position to intervene when it matters." — Anthropic, Feb 2026.

---

## Open items for the speaker
1. Antoine Carrière post: URL / screenshot / his current role needed (`not found`).
2. Own article: it is dated **27 Feb 2026** (not January) and says "neurodivergence sociale numérique", not "divergence neuronale masquée". Fix the date and wording in the deck.
3. Gartner positions for knowledge graphs / GraphRAG in 2026 are from secondary readings only; cite as "selon une lecture des Hype Cycles 2026".
