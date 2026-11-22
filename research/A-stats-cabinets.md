# A — Quantitative references from analyst firms & research labs (keynote "Du code à la décision", Montréal, 2026-11-27)

Compiled 2026-11-21. Scope: agents adoption, measured vs perceived productivity, human oversight / decision rights, managing agents, failure / governance / cost, trust.

## Confidence tags

- **verified-primary**: the figure was read on the publisher's own page (fetched) during this research session.
- **secondary-only**: the figure comes from press coverage or from a search-index summary of the primary page. The primary page could not be fetched (timeout / HTTP 403) or was not checked.
- **unverified**: sources conflict, or the method is weak or opaque. Do not put it on a slide without a caveat.

Caveat for the whole file: most items are self-reported surveys. Only METR (RCT), GitHub Octoverse, Faros and Anthropic Economic Index are telemetry or experiments. Several publishers are vendors or investors (Faros, New Relic, Qodo, Menlo = Anthropic investor, Microsoft, GitHub, Google). Say so on stage when you use them.

---

## Part 1 — Ranked items (best first)

### 1. METR RCT: experienced devs were 19% slower but believed they were 20% faster
- **Figure**: with AI allowed, tasks took **+19%** longer (95% CI +2% to +39%). Before the tasks, devs forecast a **24%** speedup. After, they still believed AI had sped them up by **20%**.
- **Source**: METR, "Measuring the Impact of Early-2025 AI on Experienced Open-Source Developer Productivity", 2025-07-10.
- **URL**: https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/ (paper: https://arxiv.org/abs/2507.09089)
- **Method**: RCT, 16 experienced open-source devs, 246 real issues (about 2 h each) on mature repos, each issue randomised to AI-allowed or AI-disallowed.
- **Topic**: (b) measured vs perceived.
- **Tag**: verified-primary. METR's page now says these results are out of date (see item 2).

### 2. METR 2026 follow-up: the effect has probably flipped positive, but METR calls its own data unreliable
- **Figure**: late-2025 cohort. Returning devs: estimated **−18%** time (that is, faster; CI −38% to +9%). New devs: **−4%** (CI −15% to +9%). Every CI includes zero. **30–50%** of devs said they held back some tasks because they did not want to do them without AI. METR treats this selection effect as making the estimate a lower bound.
- **Source**: METR, "We are Changing our Developer Productivity Experiment Design", 2026-02-24.
- **URL**: https://metr.org/blog/2026-02-24-uplift-update/
- **Method**: 57 devs (10 returning, 47 new), 143 repos, 800+ tasks, median 10 years of experience. Pay was cut from $150/h to $50/h.
- **Topic**: (b). The key point for the talk: developers now refuse to work without AI, and that breaks the controlled experiment.
- **Tag**: verified-primary.

### 3. METR time horizons: agent task length doubles about every 4 months (since 2024)
- **Figure**: the 50% time-horizon doubling time is **130.8 days** since 2023 and **88.6 days** since 2024 (TH1.1). The long-run figure is about 196 days, roughly 7 months. Claude Opus 4.5 = **320 min** (CI 170–729). GPT-5 = **214 min**.
- **Source**: METR, "Time Horizon 1.1", 2026-01-29.
- **URL**: https://metr.org/blog/2026-01-29-time-horizon-1-1/ ; tracker: https://metr.org/time-horizons/ (says it is "no longer actively updated", last update 2026-09-08)
- **Method**: model success on software and research tasks, calibrated against how long humans take.
- **Later figures (secondary-only)**: Claude Opus 4.6 about 12–14.5 h; Claude Mythos Preview at least 16 h (March 2026). These come from LessWrong and press with very wide CIs (one reported range is 5.3 h to 66 h). Not confirmed on metr.org.
- **Topic**: (a) capability trajectory.
- **Tag**: verified-primary for TH1.1 figures; secondary-only for the 2026 models.

### 4. GitHub Octoverse 2026: agents started over 40% of pull requests in September 2026
- **Figure**: agents started **>40%** of PRs in Sep 2026, up from **17%** in March, about **110M** agent-started PRs in the month. Agent-involved PRs merged within two weeks rose from **83%** to **90%** (comparison group about 86%). **55%** of Copilot MAU use agentic features (35% a year earlier). AI-assisted code review usage **+90%** YoY. Commits **34.3B** (3x 2024). Merged PRs **1.3B**.
- **Source**: GitHub, "Octoverse: Commits, pushes reach new highs in 2026 as developers build with agents", 2026-10-28 (updated 2026-11-06).
- **URL**: https://github.blog/news-insights/octoverse/octoverse-commits-pushes-reach-new-highs-in-2026-as-developers-build-with-agents/
- **Method**: platform telemetry, public and private repos, 2025-10-01 to 2026-09-30, 225M+ developers. Counts only the agent involvement GitHub can detect. The window changed, so older Octoverse figures are not directly comparable.
- **Topic**: (a). Also (c): review is now the gate.
- **Tag**: verified-primary.

### 5. Stack Overflow Developer Survey 2026: coding agents are mainstream, but trust is conditional
- **Figure**: **66%** of AI users work with coding agents. Claude Code is used by **66%** of agent users and GitHub Copilot by **59%**. **73%** of coding-assistant/agent users use them daily, and **31%** of daily users spend **4+ h/day**. Only **20%** use AI to deploy, operate or troubleshoot production. **48%** trust AI when they can easily validate it. Only **16%** extend trust to most tasks that are not important work decisions. **93%** say source attribution is required to trust AI output. Cost controls in place: usage limits **38%**, spending reviews **28%**.
- **Source**: Stack Overflow, 2026 Developer Survey, 2026-10-06.
- **URL**: https://stackoverflow.blog/2026/10/06/the-results-of-the-2026-developer-survey-are-here/ ; https://survey.stackoverflow.co/2026/ai
- **Method**: more than 30,000 respondents, 169 countries, 7-week fieldwork (dates not stated). Per-question n is about 10,900–16,700.
- **Related (secondary-only)**: **6.6%** "would trust AI with an important decision", reported by DevOps Digest and IT Brief. Not found on the primary page.
- **Topic**: (a), (f), (e).
- **Tag**: verified-primary, except the 6.6% figure.

### 6. Stack Overflow pulse, April 2026: agents are "on a leash"
- **Figure**: **59%** use agents at work (31% in 2025). **37%** use them daily (14% in 2025). **63%** rarely or never let agents run fully on autopilot. **60%** block agents from making unapproved system changes. **69%** run single-agent setups, versus **17%** with multiple specialised agents and **16%** with coordinated agents. **68%** prefer predictable single-agent setups. Accuracy is still a strong barrier for **47%** (down from 57%).
- **Source**: Stack Overflow blog, "Agents on a leash: agentic AI remains mostly monitored at work", 2026-05-27.
- **URL**: https://stackoverflow.blog/2026/05/27/agents-on-a-leash-agentic-ai-remains-mostly-monitored-at-work
- **Method**: pulse survey, about 1,100 developers and working professionals, late April 2026. Smaller panel than the annual survey.
- **Topic**: (a), (c) HITL in practice, and the swarm metaphor versus single-agent reality.
- **Tag**: verified-primary.

### 7. Faros AI Engineering Report 2026 ("Acceleration Whiplash"): throughput up, quality and flow down
- **Figure**: task throughput **+33.7%**, PR merge rate **+16.2%**, but deployments per week **−11.7%**. Median review time about **5x** baseline (+441% in secondary coverage). Bugs per developer **+54%**. Incidents per PR **+242.7%**. Code churn **+861%**. PR size **+51%**. Secondary coverage also reports **31%** more PRs merged with no review.
- **Source**: Faros AI, "AI Engineering Report 2026: The Acceleration Whiplash" (labelled Q2 2026).
- **URL**: https://www.faros.ai/research/ai-acceleration-whiplash
- **Method**: telemetry from 22,000 devs and 4,000 teams over two years, before/after AI adoption. Faros is a vendor.
- **Earlier edition (2025, secondary-only)**: high-AI teams complete **+21%** tasks and merge **+98%** PRs, while PR review time rises **+91%** (10,000+ devs, 1,255 teams). https://www.faros.ai/blog/ai-productivity-paradox-report-2025
- **Topic**: (b), (e).
- **Tag**: verified-primary for 2026; the "31% merged without review" figure is secondary-only.

### 8. Bain Technology Report 2026: "the bottleneck has moved from writing code to trusting it"
- **Figure**: organisations capture **20–27%** gains today. Devs complete about **21%** more tasks while review time rises about **91%** (Bain cites this). Devs manage **47%** more concurrent workstreams. **41%** of companies expect to deploy a risk-tiered oversight model; only **6%** envision fully autonomous development. Teams expect nearly **5x** more agents per team. Leaders expect a **95%** developer-productivity uplift within 1–2 years.
- **Source**: Bain & Company, "The Missing Architecture for Agentic Software Development" (Technology Report 2026), 2026-09-29.
- **URL**: https://www.bain.com/insights/the-missing-architecture-for-agentic-software-development-technology-report-2026/
- **Method**: Bain Tech & Engineering Survey, 293 senior technology leaders, April 2026.
- **Topic**: (b), (c), (d).
- **Tag**: verified-primary.

### 9. Bain: engineers' time spent directing agents rose from 4% to 23%
- **Figure**: the share of engineers' time spent **directing and supervising AI agents** went from **4%** two years ago to **23%** today, and is expected to reach **34%** in two years. Time on code development went **34% → 21% → 16%**. Engineering orgs with a traditional pyramid fell from **66%** to **29%**. Juniors went from about one-third of teams to less than one-fifth. **70%** of companies still make decisions centrally.
- **Source**: Bain & Company, "The Half-Finished Redesign: How AI Reshapes Software Organizations" (Technology Report 2026), 2026-09-29.
- **URL**: https://www.bain.com/insights/the-half-finished-redesign-how-ai-reshapes-software-organizations-technology-report-2026/
- **Method**: Bain AI Org Assessment Survey 2026, n=155.
- **Topic**: (d) "agent boss" made quantitative; (c) decision centralisation.
- **Tag**: verified-primary.

### 10. BCG AI at Work 2026: nearly half spend more time directing AI than doing the work
- **Figure**: **47%** spend more time managing and directing AI than doing the work itself. **30%** say agents are integrated into their workflows (13% a year earlier). **65%** of managers and leaders believe agents will take over at least half of their job within 3 years. **74%** of frontline employees are regular AI users (+23 pts). **42%** of regular frontline users save at least a full workday per week.
- **Source**: BCG, "AI at Work 2026: Why Strategy Matters More Than Tools", press release 2026-06-03.
- **URL**: https://www.bcg.com/press/3june2026-ai-reshaping-jobs-faster-than-companies-reshaping-work ; https://www.bcg.com/publications/2026/ai-at-work-why-strategy-matters-more-than-tools
- **Method**: survey, 11,749 workers, 14 markets.
- **Topic**: (d), (a).
- **Tag**: verified-primary.

### 11. BCG Applied AI Index 2026: 42% will hand agents autonomy, 5% have the controls
- **Figure**: **42%** of companies expect to grant AI agents genuine autonomy by 2030. Only **5%** have the full set of critical controls in place today (clear oversight, rollback gates, and security, audit and cost guardrails). Companies with all six controls get **3x** the agentic value of those with one. Agentic AI's share of total AI value is **17%** (2025), **22%** (2026), and a projected **39%** (2030). Future-built companies are **7.5%** (5% in 2025). **44%** of future-built companies realise agentic value, against **2%** of laggards. AI spend went from about **1.7%** to **3.3%** of revenue.
- **Source**: BCG, "The Formula for Agentic AI Value" (Applied AI Index 2026), 2026-09-30.
- **URL**: https://www.bcg.com/publications/2026/the-formula-for-agentic-ai-value ; https://www.bcg.com/press/30september2026-ai-starting-to-pay-off-companies-generate-value
- **Method**: survey, about 1,330 CxOs and senior leaders, 20+ sectors.
- **Topic**: (c), (e).
- **Tag**: verified-primary.

### 12. Gartner, November 2026: 71% will deploy agentic AI within 12 months, 21% have governance
- **Figure**: **71%** of organisations expect to deploy agentic AI within 12 months. Only **21%** have agentic-AI governance capabilities in place, a 50-point gap. Separately, **58%** of functional leaders report some positive value from AI (n>1,000, Q2 2026).
- **Source**: Gartner press release, "Gartner Says Aligning AI Value, Risk and Safety Is Now the Top Challenge for CIOs", 2026-11-09 (IT Symposium/Xpo Barcelona).
- **URL**: https://www.gartner.com/en/newsroom/press-releases/2026-11-09-gartner-says-aligning-artificial-intelligence-value-risk-and-safety-is-now-the-top-challenge-for-chief-information-officers
- **Method**: survey, more than 2,000 CIOs and technology executives, Q2 2026.
- **Topic**: (c), (e).
- **Tag**: verified-primary (read through Gartner's gcom.pdo.aws.gartner.com mirror; www returned 403).

### 13. Gartner, May 2026: 40% of enterprises will demote or decommission autonomous agents by 2027
- **Figure**: by 2027, **40%** of enterprises will demote or decommission autonomous AI agents because of governance gaps found only after production incidents. Gartner recommends governance proportional to the agent's autonomy level. Analyst Shiva Varma: organisations treat agent governance "as binary, either locked down or fully trusted".
- **Source**: Gartner press release, "Gartner Says Applying Uniform Governance Across AI Agents Will Lead to Enterprise AI Agent Failure", 2026-05-26.
- **URL**: https://www.gartner.com/en/newsroom/press-releases/2026-05-26-gartner-says-applying-uniform-governance-across-ai-agents-will-lead-to-enterprise-ai-agent-failure
- **Method**: analyst prediction, not a survey.
- **Topic**: (c), (e).
- **Tag**: verified-primary (mirror).

### 14. Gartner, June 2025: over 40% of agentic AI projects canceled by the end of 2027
- **Figure**: **>40%** of agentic AI projects will be canceled by end-2027, because of escalating costs, unclear business value or inadequate risk controls. Only about **130** of thousands of "agentic" vendors are genuine ("agent washing"). By 2028, at least **15%** of day-to-day work decisions will be made autonomously (0% in 2024), and **33%** of enterprise apps will include agentic AI (<1% in 2024).
- **Source**: Gartner press release, 2025-06-25.
- **URL**: https://www.gartner.com/en/newsroom/press-releases/2025-06-25-gartner-predicts-over-40-percent-of-agentic-ai-projects-will-be-canceled-by-end-of-2027
- **Method**: prediction. The supporting poll was 3,412 webinar attendees in January 2025: 19% significant investment, 42% conservative, 8% none, 31% wait-and-see. This is not a representative sample.
- **Topic**: (e).
- **Tag**: verified-primary (mirror).

### 15. Gartner Hype Cycle for Agentic AI 2026: agentic AI is at the Peak of Inflated Expectations
- **Figure**: agentic AI sits at the **Peak of Inflated Expectations**. Only **17%** of organisations have deployed AI agents, and **>60%** expect to within two years. Gartner calls this the most aggressive adoption curve in its survey. Fully autonomous agents are "not ready for the majority of enterprise use cases". FinOps for agentic AI and agentic governance are separate, still-maturing profiles.
- **Source**: Gartner, "What the 2026 Hype Cycle for Agentic AI Reveals" (R. Kandaswamy), 2026-04-15. Data from the 2026 Gartner CIO and Technology Executive Survey.
- **URL**: https://www.gartner.com/en/articles/hype-cycle-for-agentic-ai
- **Topic**: (a), (e).
- **Tag**: verified-primary (mirror). Exact curve positions of sub-profiles are only in the infographic (not read).

### 16. McKinsey State of AI 2026: 80% feel more productive, 37% see EBIT impact
- **Figure**: **80%** of AI users say AI improved their individual productivity. Only **37%** report any EBIT impact from AI, flat year on year. High performers (at least 5% of EBIT attributed to AI) are **6%**, also flat. **40%** of large organisations (>$1B revenue) are scaling AI agents (27% a year earlier), against **22%** of smaller ones. About **2 in 10** are scaling software coding agents (31% at large firms). **32%** decided against buying one or more software products because they could build them with agentic coding tools. About **20%** say AI operating costs, including tokens, have limited their AI use. **39%** expect AI-driven headcount cuts next year (32% last year), but only **14%** saw an AI-linked decline last year.
- **Source**: McKinsey / QuantumBlack, "The state of AI in 2026: On the road to ROI", August 2026 (about 2026-08-25).
- **URL**: https://www.mckinsey.com/capabilities/quantumblack/our-insights/the-state-of-ai ; PDF: https://www.mckinsey.com/~/media/mckinsey/business%20functions/quantumblack/our%20insights/the%20state%20of%20ai/the-state-of-ai-in-2026-on-the-road-to-roi-aug-2026.pdf
- **Method**: online survey, 1,719 participants, 2026-05-04 to 2026-06-08.
- **Topic**: (b), (a), (e).
- **Tag**: secondary-only. mckinsey.com timed out on every fetch. The figures come from McKinsey's own page as summarised by the search index and are confirmed by The Register (https://www.theregister.com/ai-and-ml/2026/08/25/mckinsey-says-enterprise-ai-is-finally-on-the-road-to-roi/5292388). Open the PDF before the talk.

### 17. McKinsey "agentic organization": 2–5 humans supervising an "agent factory" of 50–100 agents
- **Figure**: McKinsey says a human team of **2–5** people can already supervise an **"agent factory" of 50–100** specialised agents running an end-to-end process. In this model humans sit mostly "above the loop", with "final accountability".
- **Source**: McKinsey, "The agentic organization: Contours of the next paradigm for the AI era", September 2025.
- **URL**: https://www.mckinsey.com/capabilities/people-and-organization/our-insights/the-agentic-organization-contours-of-the-next-paradigm-for-the-ai-era
- **Method**: practitioner claim from McKinsey's own client experience. No dataset.
- **Topic**: (d) span of control; factory metaphor.
- **Tag**: secondary-only (search-index summary of the McKinsey page; fetch timed out). Present it as a vision claim, not a measurement.

### 18. Microsoft Work Trend Index 2026: 86% treat AI output as a starting point, not a final answer
- **Figure**: **86%** of AI users treat AI output as a starting point. **50%** rank quality control of AI output as the most important human skill. **16%** are "Frontier Professionals". Active agents in M365 rose **15x** YoY (18x in large enterprises). Organisational factors explain **67%** of the measured association with AI impact, against **32%** for individual factors. When managers model AI use, trust in agentic AI rises **+30 pts**. Among Frontier versus non-Frontier workers, **83% vs 57%** say their manager sets quality standards for AI work. **53% vs 33%** "pause to decide what AI versus humans should do".
- **Source**: Microsoft WorkLab, "2026 Work Trend Index: Agents, human agency, and the opportunity for every organization", 2026-05-05.
- **URL**: https://microsoft.com/en-us/worklab/work-trend-index/agents-human-agency-and-the-opportunity-for-every-organization
- **Method**: 20,000 AI-using knowledge workers in 10 markets (Edelman DxI, Feb–Apr 2026), plus M365 telemetry and a separate 1,800-worker manager study. The impact findings are associations, not causal effects.
- **Topic**: (c), (d), (f).
- **Tag**: verified-primary. No 2026 "agent boss" percentage was found.

### 19. Microsoft Work Trend Index 2025: the "agent boss" baseline
- **Figure**: **36%** of leaders and **21%** of employees expect managing agents to be part of their job within 5 years. **81%** of leaders expect agents to be moderately or extensively integrated into AI strategy within 12–18 months. **78%** of leaders versus **66%** of employees trust AI for high-stakes work. The "human-agent ratio" is proposed as a new metric, without a benchmark value.
- **Source**: Microsoft, "2025: The Year the Frontier Firm Is Born", 2025-04-23.
- **URL**: https://www.microsoft.com/en-us/worklab/work-trend-index/2025-the-year-the-frontier-firm-is-born
- **Method**: 31,000 workers in 31 markets (Edelman DxI, Feb–Mar 2025), plus LinkedIn data.
- **Topic**: (d), (f).
- **Tag**: verified-primary.

### 20. Anthropic Economic Index, January 2026: users delegate less in chat, much more through the API
- **Figure**: on Claude.ai, augmentation is **52%** and automation **45%** (Nov 2025). The 1P API is about three-quarters automation. "Directive" (full delegation) on Claude.ai went from **27%** (Jan 2025) to **39%** (Aug 2025) to **32%** (Nov 2025). Directive on the API is **64%**. Task success is **67%** on Claude.ai and **49%** on the API. API success falls from about 60% for sub-hour tasks to about **45%** for 5+ hour tasks.
- **Source**: Anthropic, "Anthropic Economic Index: January 2026 report", 2026-01-15.
- **URL**: https://www.anthropic.com/research/anthropic-economic-index-january-2026-report
- **Method**: 1M Claude.ai conversations plus 1M API transcripts, 2025-11-13 to 20, privacy-preserving classification.
- **Follow-up (June 2026 "Cadences", verified-primary)**: the **median Claude Code session has a single human prompt**, against 13 rounds for chat/Cowork. Survey (about 9,700 users): **86%** report speed gains, **69%** quality gains. https://anthropic.com/research/economic-index-june-2026-report
- **Topic**: (c) automation vs augmentation; (b).
- **Tag**: verified-primary. Anthropic is the vendor.

### 21. Deloitte State of AI in the Enterprise 2026: 21% have mature agent governance
- **Figure**: only **21%** of companies planning agentic deployment have a mature agent-governance model. About **74%** plan to deploy agentic AI within two years. **25%** have moved 40% or more of their pilots into production. **37%** use AI only at surface level, with no process change.
- **Source**: Deloitte AI Institute, "The State of AI in the Enterprise: The Untapped Edge", 2026-01-21. Follow-up insight: "AI agents are scaling faster than their guardrails", 2026-04-24.
- **URL**: https://www.deloitte.com/us/en/about/press-room/state-of-ai-report-2026.html ; https://www.deloitte.com/us/en/insights/topics/emerging-technologies/ai-agents-scaling-faster.html
- **Method**: 3,235 business and IT leaders, 24 countries, Aug–Sep 2025.
- **Topic**: (c), (e).
- **Tag**: verified-primary.

### 22. New Relic and Qodo, 2026: AI code looks better at review and breaks more in production
- **Figure (New Relic)**: **94%** of tech leaders rate AI-generated code higher quality at review. **78%** report more incidents after deployment. **82%** had at least one production failure tied to AI code in the last 6 months. **86%** say senior staff spend more time fixing code. **74%** say at least 25% of AI code needed significant rework.
  - Source: New Relic / Hanover Research, "2026 State of AI Coding", 2026-06-10. n=200 US tech decision-makers (manager level and above). https://newrelic.com/press-release/20260610
- **Figure (Qodo)**: **89%** of organisations had at least one AI-related production incident. **25%** had a full outage caused by AI code (**40%** at 10,001+ employee firms). **94%** of devs are confident in AI code. **79%** have automated merge gates for AI code.
  - Source: Qodo / Censuswide, "The AI Coding Paradox", 2026-04-30. n=500 US IT and engineering leaders and devs, 2026-03-03 to 06. https://qodo.ai/blog/ai-coding-paradox-report
- **Topic**: (f), (e), (c).
- **Tag**: verified-primary. Both are vendor-commissioned surveys with small samples.

### 23. Menlo Ventures 2026: enterprise AI spend reaches $177B, and coding is the largest application category
- **Figure**: enterprise AI deployment spend is **$176.8B** (5.4x YoY). Coding is **$34.0B** (7.7x). Claude Code and Codex together take **70%** (**$24B**) of AI-coding spend. Agents generate **80%** of tokens on OpenRouter (about 7x human-driven usage). **32%** of builders use multiple agents working together. The blended closed-model token price fell **24%**, to $0.70/M.
- **Source**: Menlo Ventures, "2026: The State of Enterprise AI", 2026-11-03.
- **URL**: https://menlovc.com/?p=22614 ; PDF: https://menlovc.com/wp-content/uploads/2026/11/menlo_ventures_enterprise_ai_report-2026-110326.pdf
- **Method**: about 400 US enterprise decision-makers (Morning Consult, 2026-09-08 to 26) plus market modelling. Menlo is an Anthropic investor.
- **Topic**: (e) cost and FinOps, (a).
- **Tag**: verified-primary.

### 24. Accenture Pulse of Change, July 2026: reportable AI value fell from 32% to 23%
- **Figure**: **49%** of companies are piloting or deploying AI agents. **23%** report "widespread, sustained business value from AI", down from **32%** earlier in 2026. **7 in 10** C-suite leaders say agentic AI's productivity impact was greater than expected. **82%** are increasing AI investment.
- **Source**: Accenture, "Pulse of Change: July 2026", 2026-07-26.
- **URL**: https://www.accenture.com/en/insights/pulse-of-change-july-2026
- **Method**: 3,000 C-suite plus 3,000 employees, companies with revenue above $500M, 20 countries, Apr–Jun 2026.
- **Topic**: (b) perceived vs reportable value, (e).
- **Tag**: verified-primary.

### 25. DORA 2025: 90% adoption, more than 80% feel more productive, 30% have little or no trust
- **Figure**: **90%** of respondents use AI at work. More than **80%** believe it increased their productivity. **30%** report little or no trust in AI-generated code. AI adoption now correlates positively with delivery throughput but **negatively with delivery stability**. Central thesis: AI is an amplifier of the existing system.
- **Source**: Google Cloud DORA, "2025 State of AI-assisted Software Development", 2025-09-23.
- **URL**: https://cloud.google.com/blog/products/ai-machine-learning/announcing-the-2025-dora-report ; PDF: https://services.google.com/fh/files/misc/2025_state_of_ai_assisted_software_development.pdf
- **Method**: about 5,000 tech professionals (2025-06-13 to 07-21) plus 100+ hours of qualitative data.
- **2026 follow-up (secondary-only)**: "The ROI of AI-Assisted Software Development (2026.01)". It introduces an "instability tax" and a J-curve driven by a "verification tax". Illustrative model: 39% first-year ROI, about 8-month payback. It cites a Stanford study: **35–40%** gains on simple greenfield work, **≤10%** on complex legacy code. https://infoq.com/news/2026/05/dora-roi-ai-assisted-dev-report
- **Topic**: (b), (f).
- **Tag**: verified-primary for 2025. No 2026 main DORA report was found.

### 26. Stack Overflow 2025: trust is falling while use rises
- **Figure**: **46%** distrust AI accuracy against **33%** who trust it, and only **3.1%** highly trust it. **66%** say their top frustration is answers that are "almost right, but not quite". Among agent users, **69%** say agents increased productivity but only **37.5%** say they improved code quality. **87%** worry about agent accuracy. Only **14.1%** used agents daily in 2025 (compare 37% in April 2026, item 6).
- **Source**: Stack Overflow, 2025 Developer Survey, AI section (July 2025).
- **URL**: https://survey.stackoverflow.co/2025/ai
- **Method**: about 31,000–33,700 respondents per question.
- **Topic**: (f), (b).
- **Tag**: verified-primary.

### 27. Stanford AI Index 2026: employment of developers aged 22–25 fell nearly 20% since 2024
- **Figure**: employment of software developers aged **22–25** fell nearly **20%** since 2024, while older cohorts grew. Agent success on Terminal-Bench went from **20%** (2025) to **77.3%**. Corporate AI investment reached **$581.7B** in 2025 (+130%).
- **Source**: Stanford HAI, "Inside the AI Index: 12 Takeaways from the 2026 Report", 2026-04-13.
- **URL**: https://hai.stanford.edu/news/inside-the-ai-index-12-takeaways-from-the-2026-report ; full report: https://hai.stanford.edu/ai-index/2026-ai-index-report
- **Topic**: (d) pipeline of future decision-makers; (a) capability.
- **Tag**: verified-primary. The business-adoption chapter was not read. A landing-page "88% organisational adoption" figure appeared in search but was not confirmed.

### 28. MIT NANDA, "The GenAI Divide" (2025): 95% of organisations get zero measurable return
- **Figure**: **95%** of organisations report zero measurable P&L return from GenAI, despite $30–40B of spend. Only about **5%** of custom enterprise tools reach production. Shadow AI use runs at more than twice official adoption.
- **Source**: MIT NANDA, "The GenAI Divide: State of AI in Business 2025", July/August 2025.
- **URL**: press coverage, e.g. https://fortune.com/2025/08/18/mit-report-95-percent-generative-ai-pilots-at-companies-failing-cfo/ (the primary PDF was not located)
- **Method**: 150 interviews, 350 employee survey, 300 public deployments, Jan–Jun 2025. Labelled "preliminary". Success definitions vary across organisations.
- **Topic**: (e).
- **Tag**: unverified. The method is widely criticised and no 2026 follow-up was found. Use it only as "the famous 95%" with a caveat, or replace it with items 16 or 24.

### 29. PwC AI Agent Survey (May 2025): executives trust agents with analysis, not money or people
- **Figure**: executives trust agents for data analysis (**38%**) and performance improvement (**35%**), but only **20%** for financial transactions and **22%** for employee-related decisions. **28%** rank lack of trust as a top-three barrier.
- **Source**: PwC, "AI Agent Survey", May 2025.
- **URL**: https://www.pwc.com/us/en/tech-effect/ai-analytics/ai-agent-survey.html
- **Method**: about 300–308 US senior executives, April 2025.
- **Topic**: (c) decision rights by domain; (f).
- **Tag**: secondary-only (page not fetched). No 2026 PwC agent survey was found.

### 30. McKinsey Enterprise AI FinOps (May 2026): 93% have exceeded their AI budgets
- **Figure**: **93%** have exceeded their AI budgets. Token usage can vary by up to **30x** for the same task. Only **20–25%** of companies have mature AI FinOps practices. A related figure from EY AI Pulse (via Flexera): **82%** of leaders are concerned about token costs.
- **Source**: McKinsey, "The cost of intelligence: How CIOs can manage AI demand at scale", 2026.
- **URL**: https://www.mckinsey.com/our-insights/the-cost-of-intelligence-how-cios-can-manage-ai-demand-at-scale
- **Method**: n=75, five industries. A very small sample.
- **Topic**: (e) FinOps.
- **Tag**: unverified (fetch timed out; secondary snippets only, and n=75).

### Lower-confidence annex (do not use on slides without checking)
- **a16z CIO survey (Jan 2026, 100 G2000 companies)**: average enterprise LLM spend went from $4.5M to $7M, with $11.6M expected. Innovation budgets fell from 25% to 7% of LLM spend. Tag: secondary-only. https://a16z.com/ (CIO survey 2026)
- **Undo / Coleman Parkes**: **81%** of engineering leaders report an AI-coding-linked production incident in the last 6 months, and **35%** of generated code reaches production before the team fully understands it. Tag: secondary-only.
- **Lightrun**: **43%** of AI-generated code changes need manual debugging in production after passing QA. Tag: secondary-only. https://venturebeat.com/technology/43-of-ai-generated-code-changes-need-debugging-in-production-survey-finds
- **Sequoia**: no quantitative 2026 enterprise report was checked (source gap).

---

## Part 2 — Five slide-ready tension pairs

### Pair 1 — "Felt faster, measured slower" (perception vs measurement)
- **Left**: developers believed AI made them **20% faster** (METR, 2025).
- **Right**: measured, they were **19% slower** (same RCT, n=16, 246 tasks).
- **2026 twist to say aloud**: METR's 2026 follow-up shows the sign probably flipped, but **30–50%** of developers refused to work without AI, so the experiment itself broke. "We can no longer measure the counterfactual."
- Sources: items 1 and 2. Tag: verified-primary.

### Pair 2 — "Everyone is more productive, almost nobody's P&L shows it"
- **Left**: **80%** say AI improved their individual productivity (McKinsey 2026).
- **Right**: **37%** report any EBIT impact, and only **6%** are high performers (both flat year on year).
- **Alternative right side, verified-primary**: Accenture, "widespread, sustained value" went from **32%** to **23%** in 2026.
- Sources: items 16 and 24. Tag: McKinsey secondary-only, Accenture verified-primary.

### Pair 3 — "The factory produces more, delivery slows down"
- **Left**: task throughput **+33.7%**, and agents start **>40%** of pull requests (Faros 2026; GitHub Octoverse 2026).
- **Right**: median review time **5x**, incidents per PR **+243%**, deployments per week **−11.7%** (Faros 2026).
- **Bain line for the voice-over**: "The bottleneck has moved from writing code to trusting it."
- Sources: items 4, 7 and 8. Tag: verified-primary.

### Pair 4 — "Everyone deploys agents, few can govern them" (decision rights)
- **Left**: **71%** will deploy agentic AI within 12 months (Gartner, Nov 2026), and **42%** will grant agents genuine autonomy by 2030 (BCG).
- **Right**: **21%** have agentic governance capabilities (Gartner, the same 21% as Deloitte), and only **5%** have the full set of controls (BCG).
- **Consequence line**: **40%** of enterprises will demote or decommission autonomous agents by 2027 after production incidents (Gartner, May 2026).
- Sources: items 11, 12, 13 and 21. Tag: verified-primary.

### Pair 5 — "From coder to agent boss, on a short leash"
- **Left**: engineers' time **directing and supervising agents** went from **4%** to **23%** (34% expected), and **47%** of workers already spend more time directing AI than doing the work (Bain 2026; BCG 2026).
- **Right**: **63%** of developers rarely or never let agents run on autopilot, **60%** block unapproved system changes, and only **16%** extend trust to most tasks that are not important decisions (Stack Overflow 2026).
- **Factory-metaphor variant**: McKinsey's vision is "**2–5 humans** supervising **50–100 agents**", while in practice **69%** of developers run a **single agent** and only 16–17% run multi-agent setups (Stack Overflow, April 2026).
- Sources: items 6, 9, 10 and 17. Tag: verified-primary, except McKinsey (secondary-only).

### Bonus pair — "Praised in review, broken in production" (trust)
- **Left**: **94%** of tech leaders rate AI-generated code higher quality at review (New Relic, 2026).
- **Right**: **78%** see more incidents after deploying it, and **82%** had at least one AI-linked production failure in 6 months.
- Source: item 22. Tag: verified-primary (vendor survey, n=200).

---

## Gaps / source-gap log
- McKinsey State of AI 2026 PDF, agentic organization page and FinOps page: every mckinsey.com fetch timed out. Figures are secondary-only. Read the PDF before the talk.
- Gartner www pages return 403. Content was read through Gartner's gcom.pdo.aws.gartner.com mirror.
- No 2026 main DORA report found. Only the 2026.01 ROI report, read via InfoQ.
- MIT NANDA: no 2026 follow-up and no primary PDF located.
- Microsoft: no 2026 "agent boss" percentage. The 2025 figure (36% of leaders) is the last one found.
- PwC: no 2026 agent survey. Sequoia: not checked.
- Stack Overflow 2026: the "6.6% important decisions" figure is seen only in press coverage. The primary page shows 16% / 48% instead.
- METR: the time-horizon tracker stopped updating on 2026-09-08. Post-Opus-4.5 values are secondary-only.
