# B — AI landscape, Nov 2025 → Nov 2026 (keynote research)

Research date: **2026-11-21**. Keynote: Montréal, 2026-11-27. Comparison window: previous edition (late Nov 2025) → now.
Status legend: `verified` = primary source fetched or primary data computed; `partial` = some figures primary, others secondary / conflicting / missing; `not found` = no source located.

Method notes:
- Counts in §1 and §2 were **computed by this agent from primary data files** (Epoch AI CSVs, the Hugging Face page source, a Wayback snapshot of Hugging Face, TrackingAI raw score logs, the METR YAML), not copied from articles.
- Many leaderboard "aggregator" sites (benchlm, llmlearner, modelgrep and others) conflict with each other. They are cited only when no primary source exists, and are marked as such.
- X/Twitter post dates were decoded from post IDs (snowflake timestamp, UTC) because x.com cannot be fetched.

---

## 1. Model releases, Nov 2025 → Nov 2026 — status: `partial`

### 1a. Counts

| Metric | Nov 2025 | Nov 2026 | Source |
|---|---|---|---|
| Hugging Face Hub, public models (live page counter `numTotalItems`) | **2,245,955** (Wayback snapshot 2025-11-21 20:55 UTC) | **3,256,813** (live, fetched 2026-11-21 13:28 UTC) | https://huggingface.co/models ; https://web.archive.org/web/20251121205533/https://huggingface.co/models |
| Hugging Face Hub, public datasets | 561,313 (Wayback 2025-11-21) | 1,141,535 (live 2026-11-21) | https://huggingface.co/datasets |
| Epoch AI "notable" models published in the window 2025-11-21 → 2026-11-21 | — | **118** (vs 110 in the previous 12 months) | https://epoch.ai/data/notable_ai_models.csv (latest entry 2026-11-10) |
| Epoch AI, all tracked models | — | 3,730 total in database; 284 dated in the window | https://epoch.ai/data/all_ai_models.csv (latest entry 2026-11-18) |
| Epoch AI "frontier" models (top-5 training compute at release) in the window | — | **1** listed so far (GPT-6 Astra, 2026-09-03). Compute estimates lag, so this undercounts | https://epoch.ai/data/frontier_ai_models.csv |
| Epoch AI "large-scale" models (>10^23 FLOP) in the window | — | 50 listed (estimates lag) | https://epoch.ai/data/large_scale_ai_models.csv |
| Stanford AI Index 2026 (calendar 2025, Epoch data, snapshot 2026-04-22) | — | **US 59, China 35, South Korea 8** notable models in 2025. "The number of new model releases declined year over year across all major geographic areas." Industry produced >90% of notable models | https://hai.stanford.edu/assets/files/ai_index_report_2026.pdf (April 2026) |
| Arena (ex-LMArena, rebranded 2026-01-28), Text leaderboard | Gemini 3 Pro #1 at **1501** Elo (Google, 2025-11-18) | **426 models, 9,213,799 votes**; #1 Gemini 4 Carbon (High) **1527** (page dated 2026-11-20) | https://arena.ai/leaderboard/text ; https://blog.google/products/gemini/gemini-3/ |

Gaps: the number of models *added* to Arena in the window is `not found` (the Nov 2025 total is in client-loaded data that the Wayback copy does not contain). Epoch's breakdown of the 118 notable models by organisation: OpenAI 23, Anthropic 12, Alibaba 11, Google DeepMind 7, Meta 5, Z.ai 5, DeepSeek 4, Xiaomi 4, Microsoft 4, Moonshot 3, xAI 3, and others.

Caveat on the Hugging Face jump: +1.01M models in 12 months (+45%). Most are fine-tunes, quantizations and personal repos, not new foundation models. The dataset count roughly doubled.

### 1b. Major frontier releases in the window (Epoch "notable" list, plus Kimi K3.1 Pro from press)

| Lab | Releases (date per Epoch publication date unless noted) |
|---|---|
| Anthropic | Claude Opus 4.5 (2025-11-24) · Claude Mythos Preview (2026-04-07, limited) · Opus 4.7 (04-16) · Opus 4.8 (05-28) · **Claude Fable 5 + Mythos 5 (06-09)** · Opus 5 (07-24) · Fable 5.1 (09-01) · Opus 5.5 (09-22) · Sonnet 5.5 (09-28) · **Fable 5.2 + Mythos 5.2 (11-09)** |
| OpenAI | GPT-5.2 / 5.2 Pro (2025-12-11) · GPT-5.2 Codex (12-18) · GPT-5.3 Codex (2026-02-05) · GPT-5.4 / Pro (03-05) · GPT-5.5 / Pro (04-23) · **GPT-6 Astra (09-03)** · GPT-6 Sol / Luna (09-22) · GPT-6.1 Sol (09-29) · GPT-6.2 Astra (11-17, seen on the ARC Prize board, not yet in Epoch) |
| Google DeepMind | (Gemini 3 Pro 2025-11-18, just before the window) · Gemini 3.1 Pro (2026-02-19, METR data) · Gemini 3.5 Flash (05-19) · Gemini 3.8 Flash (09-02) · **Gemini 4 Argon (10-13)** · **Gemini 4 Carbon (11-10)** |
| Meta | **Muse Spark (2026-04-08)** · Muse Spark 1.2 (08-05) · 1.3 (09-02) · **Muse Wonder / Wonder Full (10-12)** |
| xAI | Grok 4.20 (2026-02-17) · Grok 4.7 (09-21) · Grok Voice 3.0 (10-14) |
| DeepSeek | DeepSeekMath-V2 (2025-11-27) · **DeepSeek-V4-Pro / V4-Flash (2026-04-24, open weights)** · V4.1 Flash (09-09) |
| Moonshot (Kimi) | **Kimi K2.5 (2026-02-02, open; agent swarm)** · K2.6 (04-20) · **K3 (07-16)** · **K3.1 Pro (~2026-10-24; weights on HF repo created 2026-11-02, last modified 2026-11-05)** |
| Alibaba (Qwen) | Qwen3-Max-Thinking (2026-01-25) · Qwen3.5 397B-A17B (02-15, open) · Qwen 3.6 Plus (04-01) · Qwen3.7-Plus (06-03) · Qwen 3.8 Max (07-19) · Qwen3.8-2.4T-A95B (08-08, open) |
| Mistral | Mistral Medium 3.5 (2026-04-29) · **Mistral Large 4 (10-06, open weights)** |

Sources: https://epoch.ai/data/notable_ai_models.csv ; Kimi K3.1 Pro: https://www.caixinglobal.com/2026-10-26/moonshot-ai-launches-more-powerful-kimi-model-102497310.html and https://huggingface.co/moonshotai/Kimi-K3.1-Pro

> **Slide-ready numbers**
> - Hugging Face: **2.25M → 3.26M public models** in 12 months (**+1M, +45%**); datasets **561K → 1.14M**.
> - Epoch AI: **118 "notable" models** in the 12 months since the last edition, about **one every 3 days**. OpenAI alone: 23.
> - Stanford AI Index 2026: **59 US / 35 China / 8 South Korea** notable models in 2025, and fewer releases than in 2024. Fewer but bigger models.
> - Arena: **426 models ranked, 9.2M human votes**; top Elo **1501 → 1527**.
> - Anthropic alone shipped **about 10 frontier models/variants** in the window (Opus 4.5 → Fable 5.2).

---

## 2. "AI IQ" one year apart, plus rigorous capability indices — status: `partial`

### 2a. TrackingAI.org (Maxim Lott) — computed from raw logs
Data: https://www.trackingai.org/app/database/proj_IQ/score_logs/iq/daily_logs_iq.csv (page last updated "05:24AM EST on November 20, 2026"). Windows: 30 days to 2025-11-21 vs 30 days to 2026-11-20. "Top avg" = mean over that model's sittings in the window.

| Test | Nov 2025 top (avg) | Nov 2026 top (avg) | Mean of all sittings |
|---|---|---|---|
| Mensa Norway (public, could be in training data) | GPT-5-Pro **143.5** (n=4, max 148); Gemini Pro 137.0; GPT-5-Thinking 137.5 | Claude-5-Opus-Max-Vision **148** (n=1); GPT-Astra-Ultra-Vision **146.5** (n=4, max 148) | **106.6 → 136.8** |
| Offline test (private, written by a Mensa member, never published) | Grok-4 **126.5** (n=2, max 130); Claude-4-Opus 124.8 | GPT-Astra-Ultra-Vision **136.0** (n=4) | **97.0 → 123.9** |

Context: Habr (2025-11-24) reported Gemini 3 Pro preview at **130 offline**, #1 then (https://habr.com/en/news/969786). Over Sep–Nov 2026 the Mensa Norway log has several perfect sittings (**151**, which is the conversion ceiling), including Claude-Fable, GPT-Astra-Ultra-Vision and Claude-5-Opus-Max. iqmetrics counts 13 perfect scores in 1,931 sittings (https://iqmetrics.org/news/ai-mensa-norway-iq-scores-what-151-means-and-what-it-does-not/, read 2026-11-13).

**Caveats on "IQ" framing (put on the slide):**
- The scores are rescaled counts of right answers on matrix puzzles (IQ = 63.5 + 3 × (correct − 5.833)), not deviations from a human norm group. "148" does not mean the model has a human IQ of 148. Mensa Norway's human scale tops out at about 145, while the formula's ceiling is 151.
- The public test runs **about 14 points higher** than the offline test (iqmetrics: mean gap 14.1, median 15.6, for 20 models since Aug 2026). That gap points to contamination or familiarity.
- The set of models tested changed. Fewer weak models are tested in 2026, so the rise in the "mean of all sittings" partly reflects who gets tested.
- Small n (1–4 sittings per model per month), and the vision variants are tested on images.
- This measures puzzle pattern-matching only. It is not a measure of agentic or real-world work. Use it as a hook, then move to the indices below.

### 2b. Rigorous indices, both dates

| Index | ~Nov 2025 | ~Nov 2026 | Status / source |
|---|---|---|---|
| **Epoch Capabilities Index (ECI)** | Gemini 3 Pro **153** (153.06–153.99) | **Claude Fable 5.2: 173** (2026-11-09, pre-launch, Epoch's own benchmarks only, "may change"). Before that: GPT-6 Astra 169.1, Opus 5.5 168.4 (Epoch data 2026-10-31 via Manifold) | `verified` https://epoch.ai/benchmarks ; https://epoch.ai/models/gemini-3-pro |
| **METR 50% time horizon** | Claude Opus 4.5 **4 h 53 min** (293 min; p80 49 min); GPT-5.1-Codex-Max 3 h 44 min; Gemini 3 Pro 3 h 44 min | **GPT-6 Astra 40 h** (95% CI 13–2,645 h); **Opus 5.5 39 h** (CI 12–1,253 h). Pooled TH1.1+TH2; doubling time **≈3.6 months** (CI 2.1–4.9). Fable 5.2 not yet measured | `verified` https://metr.org/assets/benchmark_results_1_1.yaml ; https://metr.org/blog/2026-11-20-q4-2026-capability-update/ (2026-11-20). METR: "Measurements above 16 hrs are unreliable with our current task suite" (TH1.1) |
| **ARC-AGI-2** | Gemini 3 Deep Think **45.1%** (with code execution, Google 2025-11-18) | **GPT-6.2 Astra 95.8%** ($24.2K run); GPT-6 Astra 95.0%; Gemini 4 Carbon 94.2% | `verified` https://arcprize.org/leaderboard ; https://blog.google/products/gemini/gemini-3/ |
| **ARC-AGI-3** (interactive games, launched 2026-03-25) | did not exist | At launch frontier LLMs scored **<0.4%** (Gemini 3.1 Pro 0.37%), humans 100%. Now **Claude Fable 5.2 81.2%** (Standard), GPT-6.2 Astra 70.3%, Gemini 4 Carbon 65.1% | `verified` https://arcprize.org/leaderboard ; launch figures: https://officechai.com/ai/arc-agi-3/ |
| **Humanity's Last Exam** | Gemini 3 Pro **37.5%** no tools; Deep Think 41.0% | **Fable 5.2 74.3%** (Artificial Analysis); Anthropic reports **74.2% with tools** | `partial`: Anthropic page fetched; AA figure via search; tool settings differ across trackers. https://www.anthropic.com/claude/fable ; https://artificialanalysis.ai/evaluations/humanitys-last-exam |
| **FrontierMath Tier 4** | 19% record (before GPT-5.2 Pro's 31% in early 2026, per Epoch) | **Saturated**: Epoch says every Tier 4 problem has been solved by AI (GPT-6 Astra solved the last one); 98% top score by 2026-09-10. Epoch now tracks "FrontierMath Erdős": GPT-6.1 Sol **3/68 (4%)** | `partial`: Epoch X posts (https://x.com/EpochAIResearch/status/2098103831502708864) and https://epoch.ai/benchmarks |
| **SWE-bench Verified** | Claude Opus 4.5 **80.9%** (Anthropic launch chart, 2025-11-24); Gemini 3 Pro 76.2% | Stanford AI Index: "rose from about 60% to near 100% in one year". Labs have moved to harder suites (Anthropic now reports FrontierSWE v2: Fable 5.2 69.9%) | `partial`: Opus 4.5 figure from chart, not page text |
| **SWE-bench Pro** (Scale) | not re-verified | Standardized public set: Muse Spark 1.1 **61.5%** (±3.1, 2026-11-05, aggregator); vendor-reported Fable 5.2 93% (benchlm) | `partial`: aggregators conflict; check Scale SEAL |
| **Artificial Analysis Intelligence Index** | Gemini 3 Pro #1 on **v3** (scale not comparable) | **v5.0.1**: **Claude Fable 5.2 (max) 65**, Gemini 4 Carbon 60, Opus 5.5 58, Sonnet 5.5 56, Kimi K3.1 Pro 55 (best open-weight model) | `partial`: index versions changed, so do not compare the raw numbers year over year. https://artificialanalysis.ai/models/claude-fable-5-2 |

> **Slide-ready numbers**
> - "IQ" (TrackingAI, private offline test): top model **126 → 136** in a year; field mean **97 → 124**. Several perfect **151** scores on the public Mensa Norway test. Matrix puzzles only, not a human IQ.
> - METR: tasks an agent finishes half the time went from **~5 hours (Opus 4.5) to ~40 hours (GPT-6 Astra / Opus 5.5)**, about **8x in a year**. Doubling every **~3.6 months**.
> - ARC-AGI-2: **45% → 96%**. ARC-AGI-3: **<0.4% at launch (Mar 2026) → 81% (Fable 5.2, Nov 2026)**.
> - Humanity's Last Exam: **37.5% → ~74%**.
> - FrontierMath Tier 4: **19% → solved/saturated**.
> - ECI: **153 → 173**.
> - Takeaway: benchmarks saturate within months, so the scarce skill moves from writing the solution to deciding what to measure and what to accept.

---

## 3. "Hugging Face acquired" — status: `verified` (announced, **not closed**)

- **Acquirer:** NVIDIA. **Announced 2026-09-03** on the NVIDIA blog. Reports had circulated since 2026-08-24/26 (TechCrunch, The Information, CNBC).
- **Price:** **$12,930,300,000** (NVIDIA's exact figure). Reported structure: about $11.9B cash plus up to $1B in retention equity for staff (secondary sources, attributed to NVIDIA's SEC filing).
- **Status:** **pending.** Expected close **H1 2027**, subject to regulatory approvals. Hart-Scott-Rodino review applies; a DOJ antitrust inquiry has been reported; EU review status is unclear. No closing announced as of 2026-11-21.
- **Commitments:** Jensen Huang: "Hugging Face will remain an open platform for the entire AI ecosystem" and "NVIDIA compute will not be required to build on or deploy through Hugging Face."
- **Scale cited by NVIDIA:** 18M+ developers, 3M+ models, 500K datasets, 1M applications, 200K+ companies.
- **Background:** CEO Clément Delangue told CNBC that Hugging Face approached Jensen Huang over the summer. Hugging Face had earlier declined a $500M NVIDIA investment at a $7B valuation. This is NVIDIA's second-largest deal, after about $20B for Groq assets (Dec 2025).
- Sources: https://blogs.nvidia.com/blog/nvidia-to-acquire-hugging-face/ ; https://techcrunch.com/2026/09/03/nvidia-confirms-it-will-buy-hugging-face-for-12-9-billion/ ; https://www.cnbc.com/2026/09/03/nvidia-agrees-to-buy-hugging-face-for-almost-13-billion-ai-expansion.html ; https://techstrong.ai/features/doj-inquiries-target-nvidias-13b-hugging-face-deal-amid-deepening-antitrust-scrutiny-report/ ; https://finance.yahoo.com/technology/ai/articles/nvidia-12-93b-hugging-face-075456869.html

> **Slide-ready numbers**
> - **NVIDIA → Hugging Face, $12.93B, announced 3 Sep 2026**, closing expected H1 2027 (pending antitrust review).
> - Wording for the slide: "**agreed to acquire**", not "acquired".
> - The "GitHub of AI" (3.26M models) is about to be owned by the main AI chip vendor, with a written neutrality pledge.

---

## 4. Claude Fable 5.2 and 3D; Kimi's 3D release — status: `verified` (dates and capabilities) / `partial` ("followed Kimi")

**Claude Fable 5.2 (Anthropic)**
- **Released 2026-11-09**, alongside Claude Mythos 5.2. Mythos 5.2 is limited to vetted organisations through Anthropic's Life Sciences and Cyber Verification Programs. Fable is the generally available version with extra safeguards: flagged cyber and bio queries may be routed to less capable models.
- **Price:** $8 / $40 per M input/output tokens (−20% vs Fable 5.1 at $10/$50). Fast mode $16/$80. Output up to 30% faster.
- **Launch benchmarks (Anthropic):** HLE with tools **74.2%**; FrontierSWE v2 **69.9%**; FrontierCode 2.0 **49.1%**; OSWorld 2.1 **89.3%**; Chartography **73.4%**; **RoboDojo Sim 64.9%** (vs 27.6% for Fable 5.1 and 39.4% for Opus 5.5), the biggest jump.
- **3D:** Anthropic calls it its best model "for designing real-world objects and on-screen designs". Per the page, it builds interactive 3D worlds, designs hardware components and creates simulations. A Unity customer quote says it builds higher-quality 3D scenes from scratch. The page gives no dedicated 3D benchmark. In practice, the 3D comes from **code**: Blender Python, three.js, Unity and CAD scripts. It is not a native 3D-generation model.
- Context: launched before Anthropic's IPO roadshow and two months after Dario Amodei called for slowing frontier AI development ("We called for pacing, not pausing", Dianne Penn to CNBC). Independent results: ECI 173, ARC-AGI-3 81.2%, AA Index 65 (#1).
- Sources: https://www.anthropic.com/claude/fable ; https://www.cnbc.com/2026/11/09/anthropic-claude-fable-5-2-mythos-5-2.html ; https://x.com/claudeai/status/2119867114450268322 (2026-11-09 18:57 UTC)

**Kimi (Moonshot) on 3D**
- **Kimi K3.1 Pro**, launched around **2026-10-24** (Caixin article 2026-10-26, "early Saturday"; another source says Oct 23). About 2.8T-parameter MoE (104B active), 1M context, open weights on Hugging Face (repo created 2026-11-02, last modified 2026-11-05; custom licence). Strong gains in "3D creation"; supports Unity, Unreal, Godot, Blender, CAD and three.js. AA Index **55**, #1 open-weight model.
- **Kimi "3D Make"**, announced **2026-10-30** (Kimi X post, ID-decoded 2026-10-30 03:14 UTC; RLC dateline 30 Oct). Kimi drives Blender and CAD tools to build editable 3D models from text, sketches or images, assembles scenes, makes games and 3D websites, and exports for 3D printing. Available on kimi.com and Kimi Work.
- Sources: https://www.caixinglobal.com/2026-10-26/moonshot-ai-launches-more-powerful-kimi-model-102497310.html ; https://x.com/Kimi_Moonshot/status/2116005725814280570 ; https://www.rlc.capital/news/moonshot-ai-launches-kimi-3d-make ; https://alternativeto.net/news/2026/10/moonshot-launches-kimi-k3-1-pro-with-1m-token-and-3d-modeling/ ; https://huggingface.co/moonshotai/Kimi-K3.1-Pro

**Did Fable 5.2 "follow" Kimi on 3D?**
- **Chronology, yes:** Kimi K3.1 Pro (~Oct 24) and 3D Make (Oct 30) shipped **10–16 days before** Fable 5.2 (Nov 9).
- **Causality: no source found.** No article says Anthropic followed Moonshot. Anthropic's 3D and visual-coding thread predates Kimi: user-built CAD editors and three.js scenes were already circulating around **Fable 5** (2026-06-09). Fair framing: "both labs converged on 3D-through-tools within two weeks", not "Anthropic copied Kimi". One single-author test (Fable 5 vs Kimi K3, mid-2026) found Kimi ahead on 3D games (anecdotal). On BenchCAD, K3.1 Pro and Fable 5.1 were roughly tied (92.7 vs 92.6, aggregator).

> **Slide-ready numbers**
> - **Kimi 3D Make: 30 Oct 2026** → **Claude Fable 5.2: 9 Nov 2026**. Two labs, ten days apart, both doing 3D through Blender/CAD/three.js code.
> - Fable 5.2: **$8/$40 per M tokens**; robotics sim **27.6% → 64.9%**; ARC-AGI-3 **81%**.
> - Kimi K3.1 Pro: **open weights**, about 2.8T params, roughly **¼ of Fable's price**, AA Index 55 vs 65.
> - Message: "3D" here means the model writes and runs tool code (Blender, CAD), so the developer's job becomes specifying and judging the scene.

---

## 5. Viral "Look what I can do" video with Fable 5.2 — status: `not found` (exact match) / `partial` (closest candidates)

- **Exact phrase:** the closest match is a YouTube video by **aditazzz** (@adita_zzz), indexed by search engines as "**Run It - Look What I Can Do Part 2 - Claude Fable 5.2**". It is now titled "**Run It! (One More Prompt) - Claude Fable 5.2**". Uploaded **2026-11-11**, **6,775 views** (2026-11-21). It is an AI music video: "Every lyric in this song is a prompt. A pink dot becomes a city, the city gets a purple sports car..." with Claude building it on a workbench at night. **Not viral at this view count.** https://www.youtube.com/watch?v=Lq05czpkKKE
- **No Instagram or TikTok post** with that phrase was found. Without the creator or account name, the exact clip remains `not found`. **Action:** ask the person who mentioned it for the link or account.
- **Most-cited viral Fable 5.2 demos (closest real events):**
  - **Riley Brown (@rileybrown), "The Edge"**, X, **2026-11-09 21:17 UTC**, done live on stream. One prompt led Fable 5.2 to write Blender code for a whole desk scene (MacBook, lamp, the Clawd mascot), plan 13 shots (~59 s), rent 10 RunPod GPUs and render in 4K in **52 min for $5.75**, then add colour grading plus music and SFX via ElevenLabs. Views: an X snapshot of about **904K** (one search) vs about 40.7K (another), so the count is unverified. https://x.com/rileybrown/status/2119902109709537708 ; write-up: https://eu.36kr.com/en/p/4065250990167170 (2026-11-12). Note: the "5.8M in 24 h / 15M+" figure in 36kr refers to an **Opus 5.5** video by @IterIntellectus, not Fable 5.2.
  - **@imjustnewatai, "Gradient Descent" symphony**, X, 2026-11-11, **876K+ views** (read 2026-11-14). The most-viewed demo in the Pillitteri roundup. https://twitter.com/imjustnewatai/status/2120383964686729410
  - **Matt Shumer "Mirror Earth"** (2026-11-09); his post saying Fable 5.2 would build a GTA-scale game in seven days drew **3M views** (text post). https://pasqualepillitteri.it/en/news/33419/fable-5-2-what-people-built-symphony-50-cars
  - YouTube explainers: Riley Brown "Claude Fable 5.2 Feels Like AGI" (https://www.youtube.com/watch?v=XQfbNtp67OE); Dave Lee "Fable 5.2 is Scary Powerful" (https://www.youtube.com/watch?v=9ST4fnaEaaE).
  - Index of 201 live works and 145 video demos: https://github.com/fengyiqicoder/awesome-fable-5.2/

> **Slide-ready numbers**
> - "**One prompt → 13-shot 4K 3D film, 52 minutes, $5.75**" (Riley Brown, live, 9 Nov 2026).
> - "**876K views in 3 days**" for a symphony composed by Fable 5.2 (@imjustnewatai).
> - The "Look what I can do" clip itself is unidentified. Do not quote a view count for it.

---

## 6. "Dormant / sleep-time memories" — status: `verified` (Anthropic, OpenAI, Meta, Letta) / `partial` (Google)

The 2026 pattern: several labs now **consolidate memory offline, between sessions ("dreaming")**, instead of only storing facts during the chat. No source uses the term "dormant memories"; "sleep-time compute" (Letta) and "dreaming" (Anthropic, OpenAI) are the actual terms.

| Org | What / when | Figures | Source |
|---|---|---|---|
| **Letta** (originator) | "Sleep-time compute" paper and sleep-time agents, **2025-04-21** (Letta 0.7.0). A background agent rewrites the primary agent's memory blocks while it is idle (default every 5 steps; still marked experimental). In 2026 Letta Code became the flagship, framed as agents self-improving through sleep-time compute | — | https://letta.com/blog/sleep-time-compute ; https://docs.letta.com/guides/agents/architectures/sleeptime/ |
| **Anthropic** | **"Dreaming"** in Claude Managed Agents, **research preview, 2026-05-06** (Code with Claude, San Francisco; the claude.com page shows May 19). A scheduled job reviews past sessions and memory stores, extracts patterns, and curates memories; changes can apply automatically or after human review. No weight updates. Engineering post "**The components of agent memory**" (Lance Martin), **2026-11-06**: dreaming is "modeled on how the brain consolidates memories during sleep" | Wiki-building eval on a ~350K-file corpus: **13% → 48%** of graded criteria as dreaming scales from 2 to 128 sessions (Anthropic internal) | https://claude.com/blog/new-in-claude-managed-agents ; https://www.anthropic.com/engineering/components-of-agent-memory ; https://siliconangle.com/2026/05/06/anthropic-letting-claude-agents-dream-dont-sleep-job/ |
| **OpenAI** | "**Dreaming: Better memory for a more helpful ChatGPT**", **2026-06-04**. A rebuilt background process curates memories from chat history for "freshness, continuity and relevance". Memories are time-aware (a note about a July trip gets revised once the trip has passed). Adds a memory summary page and controls. Rolled out to Plus/Pro in the US first, then Free/Go. Dreaming itself dates to April 2025 | **~5x less compute** to serve Free users; 2x memory capacity for Plus/Pro. A recall figure of 67.9% → 82.8% appears only in secondary sources | https://openai.com/index/chatgpt-memory-dreaming |
| **Meta (Muse)** | **Muse Wonder / Wonder Full** (2026-10-12) introduced **Active Memory** and **Active Focus**. Rolled out to Muse and Meta AI on **2026-11-06**. Trained to tell temporary from permanent information and to reason over time. Meta does not describe offline or background consolidation | Active Memory eval **76% → 90%**; **2.4x** less forgetting of critical info; Personal Superintelligence Index **38% → 47%**; Active Focus **+67%** (all Meta internal) | https://research.meta.ai/blog/specialized-models-for-muse-and-metaai |
| **Google** | Gemini app: past-chat recall renamed "**Memory**" under Personal Intelligence (**March 2026**, per secondary sources), with import from other AI apps. "Gemini at Work 2026": an enterprise agent with session, semantic, procedural and episodic memory. No "sleep" or consolidation feature found | — | https://support.google.com/gemini/answer/13594961 ; https://cloud.google.com/blog/products/ai-machine-learning/welcome-to-gemini-at-work-2026 |

Caveats: all performance figures are vendor-internal. Critics point to drift (memory tilts toward recent behaviour), prompt-injection risk from transcripts fed to an automated memory writer, and missing audit trails or rollback.

> **Slide-ready numbers**
> - **2026 = the year agents started "sleeping"**: Anthropic Dreaming (**6 May**), OpenAI Dreaming V3 (**4 Jun**), Meta Active Memory (**6 Nov**); the idea came from Letta's sleep-time compute (**Apr 2025**).
> - Anthropic: **13% → 48%** after 128 dreaming sessions. Meta: **76% → 90%** correct use of past context.
> - For developers: memory is now an artefact you **review, approve and roll back**. That is a decision role, not a coding role.

---

## 7. Virtual factory meets hardware (physical AI), plus agent swarms — status: `partial`

**NVIDIA (GTC, 2026-03-16):** Cosmos 3 (world foundation model unifying world generation, vision reasoning and action simulation) · Isaac Lab 3.0 (Newton 1.0 physics) · **GR00T N1.7** (early access, commercial licence) · **GR00T N2 preview** (world-action model based on DreamZero; >2x success on new tasks vs leading VLAs; "by year-end"; public release unconfirmed as of 2026-11-21) · FANUC, ABB, YASKAWA and KUKA (installed base >2M robots) using Omniverse/Isaac for **virtual commissioning** · Foxconn plus Skild AI on Blackwell lines · Hugging Face LeRobot integration. https://nvidianews.nvidia.com/news/nvidia-and-global-robotics-leaders-take-physical-ai-to-the-real-world

**Foxconn Houston:** a "digitally born" AI-server plant, designed in a Siemens/Omniverse twin before construction; FANUC arms practise GB300 tray assembly in simulation. NVIDIA-powered humanoids were planned from Q1 2026; **actual start not confirmed**. https://www.nvidia.com/en-us/case-studies/foxconn-develops-physical-ai-enabled-smart-factories-with-digital-twins/

**BMW Virtual Factory (Omniverse):** 30+ sites; planning costs projected **−30%**; collision checks **4 weeks → 3 days**; 40+ models prepared virtually through 2027 (BMW's own figures). https://www.visit-bmwgroup.com/en/bmw-group-scales-virtual-factory/

**Figure AI:** Figure 02 at BMW Spartanburg logged ~**1,250 h** over ~11 months, moved 90K+ parts, and contributed to 30K+ X3s (one robot active at a time). **Figure 03 back at Spartanburg in June 2026** for logistics. Reported fleet of about 40 units at ~$25/robot-hour is unverified. **350+ Figure 03 built** by April 2026; BotQ went from 1 robot/day to **1 robot/hour** in under 120 days. https://www.industrialsage.com/bmw-figure-ai-humanoid-robots-spartanburg-2026/

**Tesla Optimus:** Q3 2026 update (**2026-10-21**): Fremont line in "**Early Ramp**", producing "the first production-quality bots"; line designed for **1M/yr**; second line at Giga Texas designed for 10M/yr. **No unit count published.** Musk's target of 20,000/week by end-2027 comes from the call, not a filing. https://assets-ir.tesla.com/tesla-contents/IR/TSLA-Q3-2026-Update.pdf

**Factory automation / "dark factories":** IFR World Robotics 2026 (**2026-09-24**): **603,000** industrial robots installed in 2025 (+11%), **China 354,000 (59%)**, US ~38,500 (now #2, ahead of Japan); **5 million** robots operating in factories worldwide. No official count of "dark factories" exists. Examples: Xiaomi Beijing (~10M phones/yr; "one per second" vs "one every 3 s" conflict), Zeekr. https://ifr.org/news/five-million-robots-now-operate-in-factories-globally/ ; https://thenextweb.com/news/industrial-robots-world-robotics-2026-china-59-eu-falls

**Agent swarms:**
- **Kimi K2.5 Agent Swarm** (2026-01/02): up to **100 sub-agents** in parallel, up to **1,500 coordinated steps**, up to **4.5x** faster than a single agent. Trained with Parallel-Agent RL (PARL), with a reward against "serial collapse". https://www.kimi.com/blog/kimi-k2-5.html ; https://arxiv.org/html/2602.02276v1
- **K2.6** (2026-04): up to **300 sub-agents**, **4,000+ tool calls** per task (KDnuggets; secondary). K3 and K3.1 Pro: no new primary capacity figure found.
- **Anthropic:** multi-agent orchestration in Managed Agents (public beta, 2026-05); Fable 5.2 is positioned for "coordinating subagents" and multi-day autonomous tasks.

> **Slide-ready numbers**
> - **5 million** factory robots worldwide; **603K installed in 2025, 59% in China** (IFR, Sep 2026).
> - BMW: collision checks **4 weeks → 3 days** in the virtual factory.
> - Figure: **1 humanoid per hour** off the BotQ line. Tesla: Optimus line in "early ramp", designed for **1M/yr**, **0 units disclosed**.
> - Fable 5.2 robotics sim: **28% → 65%** in one release.
> - Kimi swarm: **100 → 300 parallel sub-agents** within 3 months.
> - Message: the simulation (twin) is now the build environment for physical work, as code was for software. The developer's job moves to specifying and validating what the swarm and the robot do.

---

## Open items / to re-check before 2026-11-27
1. The exact "Look what I can do" clip (§5): get the account or URL from the requester.
2. Whether NVIDIA GR00T N2 ships before the talk; whether the NVIDIA–Hugging Face deal gets a regulatory decision.
3. Live Arena #1 and AA Index on the morning of the talk. GPT-6.2 Astra (2026-11-17) is not yet in Epoch or AA in this research.
4. SWE-bench Pro standardized figure: confirm on Scale SEAL.
