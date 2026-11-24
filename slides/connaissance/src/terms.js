// Every word shown by this slide lives in this file: header, titles, labels, panels, dated events.
// A term with alternatives is { use: '<option>', <option>: { en, fr }, ... }: switching wording is a
// one-line change of `use`. A term without alternatives is { en, fr }.
// The alternatives are discussed in ../decisions-connaissance.md (same ids: K1, K2, ...).
window.KN_TERMS = {
  // ---- K1 · the organisation the illustration is set in ---------------------------------------
  // 'generic' keeps every name off the drawing. 'named' is a bare mention in ONE subtitle (view bpmn),
  // never on the BPMN, the count, the workforce scenarios or the robots.
  'org': { use: 'generic', generic: { en: 'a large manufacturer', fr: 'un grand industriel' }, named: { en: 'Airbus', fr: 'Airbus' } },

  // ---- K2 · permanent label on the illustration chapters ---------------------------------------
  'badge': { use: 'a',
    a: { en: 'Illustration, not a company\'s plan', fr: 'Illustration, pas le plan d\'une entreprise' },
    b: { en: 'Thought experiment · fictional data', fr: 'Expérience de pensée · données fictives' },
    c: { en: 'Inspirational sketch · no real company described', fr: 'Esquisse inspirationnelle · aucune entreprise réelle décrite' } },

  // ---- K3 · header (one segment per chapter) ---------------------------------------------------
  'nav.inf': { en: '∞', fr: '∞' },
  'nav.y26': { use: 'a', a: { en: '2026', fr: '2026' }, b: { en: 'The cycle', fr: 'Le cycle' } },
  'nav.bpmn': { use: 'a', a: { en: 'Large company', fr: 'Grande entreprise' }, b: { en: 'One process', fr: 'Un processus' } },
  'nav.field': { use: 'a', a: { en: '3,000 BPMN', fr: '3 000 BPMN' }, b: { en: 'The graph', fr: 'Le graphe' } },
  'nav.scen': { use: 'a', a: { en: 'Two scenarios', fr: 'Deux scénarios' }, b: { en: 'People', fr: 'Les humains' } },
  'nav.onto': { use: 'a', a: { en: 'Ontology', fr: 'Ontologie' }, b: { en: 'Knowledge', fr: 'Connaissance' } },
  'nav.roles': { use: 'a', a: { en: 'New roles', fr: 'Nouveaux rôles' }, b: { en: 'Architects', fr: 'Architectes' } },
  'nav.fin': { en: '∞', fr: '∞' },

  // ---- human label of every view (sent to the host in `ready.labels`) ---------------------------
  'view.inf': { en: '∞ Infinite refactoring', fr: '∞ Le refactoring infini' },
  'view.y26': { en: 'The cycle of 2026', fr: 'Le cycle de 2026' },
  'view.bpmn': { en: 'Large company: one BPMN', fr: 'Grande entreprise : un BPMN' },
  'view.bpmn2': { en: 'Tasks delegable to agents', fr: 'Tâches délégables à des agents' },
  'view.field': { en: '3,000 processes and the graph', fr: '3 000 processus et le graphe' },
  'view.zones': { en: 'Refactoring zones', fr: 'Zones de refactoring' },
  'view.people': { en: 'The people under the processes', fr: 'Les humains sous les processus' },
  'view.scen': { en: 'Two scenarios', fr: 'Deux scénarios' },
  'view.scenb': { en: 'Scenario B: AI for growth', fr: 'Scénario B : l\'IA pour la croissance' },
  'view.robots': { en: 'Robots piloted by AI', fr: 'Robots pilotés par des IA' },
  'view.collab': { en: 'Working together, each with an agent', fr: 'Collaborer, chacun avec son agent' },
  'view.onto': { en: 'The ontology', fr: 'L\'ontologie' },
  'view.layers': { en: 'Products, processes, applications, data', fr: 'Produits, processus, applications, données' },
  'view.roles': { en: 'Three new roles', fr: 'Trois nouveaux rôles' },
  'view.fin': { en: '∞ The question for the day', fr: '∞ La question pour la journée' },

  // ---- K4 · titles and subtitles ---------------------------------------------------------------
  't.inf': { use: 'a', a: { en: 'Infinite refactoring', fr: 'Le refactoring infini' }, b: { en: 'Knowledge engineering', fr: 'L\'ingénierie de la connaissance' }, c: { en: 'The loop that never closes', fr: 'La boucle qui ne se ferme jamais' } },
  's.inf': { en: 'Knowledge and processes are refactored together', fr: 'La connaissance et les processus se refactorent ensemble' },
  't.y26': { use: 'a', a: { en: '2026: one step per new capability', fr: '2026 : une marche par capacité' }, b: { en: '2026: bursts of acceleration', fr: '2026 : des à-coups d\'accélération' } },
  's.y26': { en: 'Organizations follow, with inertia', fr: 'Les organisations suivent, avec inertie' },
  't.bpmn': { use: 'a', a: { en: 'Large company: inertia by disorganization', fr: 'Grande entreprise : l\'inertie par désorganisation' }, b: { en: 'Large company: positions are held', fr: 'Grande entreprise : on tient des positions' } },
  's.bpmn': { en: 'First step at {org}: an AI re-documents the processes (BPMN)', fr: 'Premier pas chez {org} : une IA redocumente les processus (BPMN)' },
  't.bpmn2': { en: 'One notch further: what goes to an agent?', fr: 'Un cran plus loin : que déléguer à un agent ?' },
  's.bpmn2': { en: 'Each task is marked; the decision stays human', fr: 'Chaque tâche est marquée ; la décision reste humaine' },
  't.field': { use: 'a', a: { en: '3,000 processes, analysed and strengthened with AI', fr: '3 000 processus, analysés et renforcés avec l\'IA' }, b: { en: 'Zoom out: thousands of processes', fr: 'Zoom arrière : des milliers de processus' } },
  's.field': { en: 'A graph links processes and concepts', fr: 'Un graphe relie processus et concepts' },
  't.zones': { en: 'Refactoring zones, one at a time', fr: 'Des zones de refactoring, une à une' },
  's.zones': { en: 'Where processes and concepts cluster', fr: 'Là où processus et concepts se regroupent' },
  't.people': { en: 'Under the processes: the people', fr: 'Sous les processus : les humains' },
  's.people': { en: 'The same question for every task: who does it tomorrow?', fr: 'La même question pour chaque tâche : qui la fait demain ?' },
  't.scen': { use: 'a', a: { en: 'Two scenarios', fr: 'Deux scénarios' }, b: { en: 'One technology, two choices', fr: 'Une technologie, deux choix' } },
  's.scen': { en: 'Step 1: same technology, two choices', fr: 'Étape 1 : même technologie, deux choix' },
  't.scenb': { use: 'a', a: { en: 'Most often: AI for growth', fr: 'Le plus souvent : l\'IA pour la croissance' }, b: { en: 'Scenario B, the one generally preferred', fr: 'Le scénario B, généralement favorisé' } },
  's.scenb': { en: 'Scenario A is rarely chosen: the focus moves to B', fr: 'Le scénario A est rarement retenu : on se concentre sur B' },
  't.robots': { en: 'Then: robots piloted by AI', fr: 'Ensuite : des robots pilotés par des IA' },
  's.robots': { en: 'Step 2, in scenario B', fr: 'Étape 2, dans le scénario B' },
  't.collab': { use: 'a', a: { en: 'Working together, each with an agent', fr: 'Collaborer, chacun avec son agent' }, b: { en: 'Between people, with their agents', fr: 'Entre humains, avec leurs agents' } },
  's.collab': { en: 'Among white collars: a defined role, a declared agent, a human in the loop', fr: 'Entre cols blancs : un rôle défini, un agent déclaré, l\'humain dans la boucle' },
  't.onto': { use: 'a', a: { en: 'At the core: the ontology', fr: 'Au cœur : l\'ontologie' }, b: { en: 'At the core: the knowledge graph', fr: 'Au cœur : le graphe de connaissance' } },
  's.onto': { en: 'The concepts of the business, shared by people and agents', fr: 'Les concepts du métier, partagés par les humains et les agents' },
  't.layers': { en: 'Products · Processes · Applications · Data', fr: 'Produits · Processus · Applications · Données' },
  's.layers': { en: 'The ontology ties them together', fr: 'L\'ontologie les relie' },
  't.roles': { use: 'a', a: { en: 'Three new roles', fr: 'Trois nouveaux rôles' }, b: { en: 'Two architects, one business lead', fr: 'Deux architectes, un lead métier' }, c: { en: 'Two new roles', fr: 'Deux nouveaux rôles' } },
  's.roles': { en: 'In large companies', fr: 'En grande entreprise' },
  's.fin.en': { en: 'What if the next great undertaking of software development were the engineering of knowledge and delegation? (translation)', fr: '' },

  // ---- status chips ----------------------------------------------------------------------------
  'st.view': { en: 'Speaker\'s view', fr: 'Lecture de l\'orateur' },
  'st.illus': { en: 'Illustration', fr: 'Illustration' },
  'st.dated': { en: 'Dated events · sketch', fr: 'Faits datés · croquis' },
  'st.quote': { en: 'Abstract · dev-mtl.ca', fr: 'Résumé · dev-mtl.ca' },

  // ---- K5 · the two loops and the crossing -----------------------------------------------------
  'l.know': { use: 'a', a: { en: 'Knowledge', fr: 'Connaissance' }, b: { en: 'What we know', fr: 'Ce que l\'on sait' } },
  'l.proc': { use: 'a', a: { en: 'Processes', fr: 'Processus' }, b: { en: 'Production', fr: 'Production' }, c: { en: 'How we build', fr: 'Comment on produit' } },
  'l.refac': { en: 'refactoring', fr: 'refactoring' },
  'l.kg': { use: 'a', a: { en: 'Knowledge graphs', fr: 'Graphes de connaissance' }, b: { en: 'Ontology', fr: 'Ontologie' } },
  'l.keng': { en: 'Knowledge engineering', fr: 'Ingénierie de la connaissance' },
  'l.deleg': { en: 'Delegation engineering', fr: 'Ingénierie de la délégation' },

  // ---- 2026 ------------------------------------------------------------------------------------
  'c.cap': { en: 'Capabilities', fr: 'Capacités' },
  'c.org': { en: 'Organizations', fr: 'Organisations' },
  'c.inertia': { use: 'a', a: { en: 'Inertia', fr: 'Inertie' }, b: { en: 'The gap', fr: 'L\'écart' } },
  'c.note': { en: 'Sketch: dates are real, heights are not data', fr: 'Croquis : dates réelles, hauteurs sans mesure' },
  'c.startup': { en: '“It has stabilized.”', fr: '« Ça s\'est stabilisé. »' },
  'c.startup.s': { en: 'say startups, themselves inside the cycle', fr: 'disent les startups, elles-mêmes dans le cycle' },
  'm.jan': { en: 'Jan', fr: 'janv.' }, 'm.apr': { en: 'Apr', fr: 'avr.' }, 'm.jul': { en: 'Jul', fr: 'juil.' }, 'm.oct': { en: 'Oct', fr: 'oct.' },

  // ---- K6 · the fictional BPMN -----------------------------------------------------------------
  'b.pool': { en: 'Non-conformity handling (fictional)', fr: 'Traitement d\'une non-conformité (fictif)' },
  'b.lane1': { en: 'Shop floor', fr: 'Atelier' },
  'b.lane2': { en: 'Quality', fr: 'Qualité' },
  'b.lane3': { en: 'Engineering', fr: 'Bureau d\'études' },
  'b.t1': { en: 'Record', fr: 'Saisir' },
  'b.t2': { en: 'Rework', fr: 'Retoucher' },
  'b.t3': { en: 'Triage', fr: 'Trier' },
  'b.t4': { en: 'Draft concession', fr: 'Rédiger dérogation' },
  'b.t5': { en: 'Analyse', fr: 'Analyser' },
  'b.t6': { en: 'Decide', fr: 'Décider' },
  'b.t7': { en: 'Update work order', fr: 'Mettre à jour l\'OF' },
  'b.ai': { en: 'AI', fr: 'IA' },
  'b.docs': { en: 'Unstructured documents', fr: 'Documents non structurés' },
  'b.del': { use: 'a', a: { en: 'delegable to an agent', fr: 'délégable à un agent' }, b: { en: 'agent task', fr: 'tâche d\'agent' } },
  'b.hum': { use: 'a', a: { en: 'human decision', fr: 'décision humaine' }, b: { en: 'stays human', fr: 'reste humain' } },

  // ---- K7 · the field ----------------------------------------------------------------------------
  'f.n': { en: '3,000 processes', fr: '3 000 processus' },
  'f.n.s': { en: 'analysed and strengthened with AI', fr: 'analysés et renforcés avec l\'IA' },
  'f.concepts': { en: 'Concepts', fr: 'Concepts' },
  'f.graph': { en: 'process ↔ concept graph', fr: 'graphe processus ↔ concepts' },
  'f.zone': { use: 'a', a: { en: 'Refactoring zones', fr: 'Zones de refactoring' }, b: { en: 'Candidate zones', fr: 'Zones candidates' } },
  'f.zone.s': { en: 'progressive', fr: 'progressif' },

  // ---- K8 · people and scenarios -----------------------------------------------------------------
  'p.white': { en: 'White collars', fr: 'Cols blancs' },
  'p.blue': { en: 'Blue collars', fr: 'Cols bleus' },
  'p.A': { use: 'a', a: { en: 'A · Same output, fewer positions', fr: 'A · Même production, moins de postes' }, b: { en: 'A · Shrink the workforce', fr: 'A · Réduire l\'effectif' } },
  'p.A.s': { use: 'a', a: { en: 'hypothesis: profitability first', fr: 'hypothèse : la rentabilité d\'abord' }, b: { en: 'scenario hypothesis, not a forecast', fr: 'hypothèse de scénario, pas une prévision' } },
  'p.B': { use: 'a', a: { en: 'B · Same workforce, more aircraft', fr: 'B · Même effectif, plus d\'avions' }, b: { en: 'B · Keep the people, multiply output', fr: 'B · Garder les gens, démultiplier' } },
  'p.B.s': { use: 'a', a: { en: 'hypothesis: multiply production', fr: 'hypothèse : démultiplier la production' }, b: { en: 'scenario hypothesis, not a forecast', fr: 'hypothèse de scénario, pas une prévision' } },
  'p.B.c': { en: 'to manage: the change', fr: 'à gérer : le changement' },
  'p.fav': { use: 'a', a: { en: 'Generally preferred', fr: 'Généralement favorisé' }, b: { en: 'Preferred', fr: 'Favorisé' } },
  'p.rare': { use: 'a', a: { en: 'Rarely chosen', fr: 'Rarement retenu' }, b: { en: 'Rarely preferred', fr: 'Rarement favorisé' } },
  'p.legendB': { en: '✧ in orange: person augmented by an AI agent', fr: '✧ en orange : personne augmentée par un agent IA' },
  'p.legend': { en: '✧ in orange: person augmented by an AI agent\n┄ (✦) position removed, taken over by an agent', fr: '✧ en orange : personne augmentée par un agent IA\n┄ (✦) poste supprimé, repris par un agent' },
  'p.step1': { en: 'Step 1 / 2', fr: 'Étape 1 / 2' },
  'p.step2': { en: 'Step 2 / 2', fr: 'Étape 2 / 2' },
  'p.robots': { en: 'Robots piloted by AI', fr: 'Robots pilotés par des IA' },

  // ---- K11 · collaboration between white collars (view collab; sources and mapping in ../brainstorm-whitecollar/proposition.md) ----
  // Same fictional process as K6 (lanes and tasks are the K6 terms), without the robots. Two people of two teams, each with an agent.
  'w.h2h': { use: 'a', a: { en: 'human ↔ human', fr: 'humain ↔ humain' }, b: { en: 'person + agent ↔ person + agent', fr: 'humain + agent ↔ humain + agent' } },
  'w.h2h.s': { en: 'each with an agent, each in a role', fr: 'chacun son agent, chacun son rôle' },
  'w.agent': { en: 'agent', fr: 'agent' },
  'w.policy': { use: 'a', a: { en: 'Company policy: to be written', fr: 'Politique d\'entreprise : à écrire' }, b: { en: 'Company policy', fr: 'Politique d\'entreprise' } },
  'w.policy.s': { en: 'formal HITL: trust · security · compliance', fr: 'HITL formel : confiance · sécurité · conformité' },
  'w.trace': { en: 'Trace', fr: 'Trace' },
  'w.trace.s': { en: 'every decision, with its context', fr: 'chaque décision, avec son contexte' },
  'w.src': { en: 'Landmarks: AI Act art. 12 & 14 · EASA · W3C PROV', fr: 'Repères : AI Act art. 12 et 14 · EASA · W3C PROV' },

  // ---- K9 · ontology (public aerospace vocabulary) -----------------------------------------------
  'o.aircraft': { en: 'Aircraft · MSN', fr: 'Avion · MSN' },
  'o.subassembly': { en: 'Sub-assembly', fr: 'Sous-ensemble' },
  'o.assembly': { en: 'Assembly', fr: 'Assemblage' },
  'o.part': { en: 'Part', fr: 'Pièce' },
  'o.wo': { en: 'Work order', fr: 'Ordre de fabrication' },
  'o.nc': { en: 'Non-conformity', fr: 'Non-conformité' },
  'o.supplier': { en: 'Supplier', fr: 'Fournisseur' },
  'o.po': { en: 'Purchase order', fr: 'Commande d\'achat' },
  'o.onto': { en: 'Ontology', fr: 'Ontologie' },
  'o.proc': { en: 'Processes', fr: 'Processus' },
  'o.apps': { en: 'Applications', fr: 'Applications' },
  'o.data': { en: 'Data', fr: 'Données' },
  'o.plm': { en: 'PLM', fr: 'PLM' }, 'o.erp': { en: 'ERP', fr: 'ERP' }, 'o.mes': { en: 'MES', fr: 'MES' },
  'o.ebom': { en: 'eBOM', fr: 'eBOM' }, 'o.mbom': { en: 'mBOM', fr: 'mBOM' }, 'o.orders': { en: 'Orders', fr: 'Ordres' },
  // the product and its red thread (view layers): one wing, seen by three applications, joined on the final assembly line.
  // Generic names only: no programme, manufacturer or supplier name on the slide.
  'o.prod': { en: 'Product', fr: 'Produit' },
  'o.wing': { en: 'Wing', fr: 'Aile' },
  'o.th1': { en: 'eBOM item', fr: 'article eBOM' }, 'o.th2': { en: 'purchase order', fr: 'commande' }, 'o.th3': { en: 'work order', fr: 'ordre de fab.' },
  'o.sup': { en: 'Supplier', fr: 'Fournisseur' },
  'o.st1': { en: 'Pre-assembly', fr: 'Pré-assemblage' }, 'o.st1.s': { en: 'pre-FAL', fr: 'pré-FAL' },
  'o.st2': { en: 'Final assembly', fr: 'Assemblage final' }, 'o.st2.s': { en: 'FAL · wing join', fr: 'FAL · jonction de l\'aile' },
  'o.st3': { en: 'Tests and delivery', fr: 'Essais et livraison' },

  // ---- K10 · the new roles: two enterprise architects and, at the crossing, a business lead -------------------------------------------------------------------
  'r.onto': { use: 'a', a: { en: 'Enterprise architect · ontology', fr: 'Architecte d\'entreprise · ontologie' }, b: { en: 'Ontology architect', fr: 'Architecte ontologie' }, c: { en: 'Knowledge architect', fr: 'Architecte de la connaissance' } },
  'r.onto.s': { en: 'designs how the ontology is extracted and its lifecycle', fr: 'conçoit l\'extraction de l\'ontologie et son cycle de vie' },
  'r.ai': { use: 'a', a: { en: 'Enterprise architect · AI', fr: 'Architecte d\'entreprise · IA' }, b: { en: 'AI architect', fr: 'Architecte IA' }, c: { en: 'Agentic factory architect', fr: 'Architecte de l\'usine agentique' } },
  'r.ai.s': { en: 'designs the agentic factory that keeps refactoring processes', fr: 'conçoit l\'usine agentique qui refactore les processus en continu' },
  'r.lead': { use: 'a', a: { en: 'AI Transformation Lead', fr: 'Lead Transfo IA' }, b: { en: 'Head of AI Transformation', fr: 'Responsable de la transformation IA' } },
  'r.lead.s': { en: 'decides what to delegate, and to whom', fr: 'décide quoi déléguer, et à qui' },
  'r.factory': { en: 'Agentic factory', fr: 'Usine agentique' },

  // ---- interface -------------------------------------------------------------------------------
  'ui.hint': { en: '→ next · ← previous · 1–8 chapters · I about · E events · A abstract · L language · H help', fr: '→ suivant · ← précédent · 1–8 chapitres · I à propos · E événements · A résumé · L langue · H aide' },
  'ui.nowebgl': { en: 'WebGL unavailable: 2D rendering', fr: 'WebGL indisponible : rendu 2D' },
  'ui.about': { en: 'About this view', fr: 'À propos de cette vue' },
  'ui.sources': { en: 'Sources', fr: 'Sources' },
  'ui.abstract': { en: 'The abstract', fr: 'Le résumé' },
  'ui.events': { en: 'The events of 2026', fr: 'Les événements de 2026' },
  'ui.what': { en: 'What happened', fr: 'Ce qui s\'est passé' },
  'ui.effect': { en: 'Market effect', fr: 'Effet de marché' },
  'ui.interp': { en: 'Interpretations', fr: 'Interprétations' },
  'ui.all': { en: 'All events', fr: 'Tous les événements' },
  'ui.notfound': { en: 'Looked for and not found', fr: 'Cherché et non trouvé' },
  'ef.documented': { en: 'documented', fr: 'documenté' },
  'ef.reading': { en: 'speaker\'s reading, no source', fr: 'lecture de l\'orateur, sans source' },
  'ef.none': { en: 'none found', fr: 'aucun trouvé' },
  'ss.verified': { en: 'verified', fr: 'vérifié' },
  'ss.research': { en: 'verified · research file', fr: 'vérifié · dossier de recherche' },
  'ss.secondary': { en: 'secondary', fr: 'secondaire' },
  'ss.notfound': { en: 'not found', fr: 'non trouvé' }
};

// ---- sources (status: verified = page opened and read on 2026-11-22; research = verified in
// research/B-landscape-2026.md on 2026-11-21; secondary = read through search summaries or a third party) ----
window.KN_SOURCES = {
  batch: { label: 'The Batch (DeepLearning.AI), 27 Feb 2026', url: 'https://www.deeplearning.ai/the-batch/claude-cowork-plugins-trigger-a-saas-stock-selloff-but-partnerships-lead-to-slight-rebound', status: 'verified' },
  fortuneMA: { label: 'Fortune Term Sheet, 31 Mar 2026 (PitchBook figures)', url: 'https://fortune.com/2026/03/31/death-of-saas-ma/', status: 'verified' },
  morningstar: { label: 'Morningstar, Feb 2026', url: 'https://www.morningstar.com/stocks/reuters-relx-wolters-stocks-crushed-after-anthropic-debuts-claude-legal-plug-in', status: 'secondary' },
  axiosSaas: { label: 'Axios, 3 Feb 2026', url: 'https://www.axios.com/2026/02/03/ai-software-anthropic-stock-market', status: 'secondary' },
  pitchbook: { label: 'PitchBook, 2026 (platform buyouts at a decade low)', url: 'https://pitchbook.com/news/articles/pe-pivots-as-platform-buyouts-in-software-fall-to-decade-low', status: 'secondary' },
  bloombergMuse: { label: 'Bloomberg, 8 Apr 2026', url: 'https://www.bloomberg.com/news/articles/2026-04-08/meta-debuts-first-ai-model-from-prized-superintelligence-group', status: 'secondary' },
  fortuneMuse: { label: 'Fortune, 8 Apr 2026', url: 'https://www.fortune.com/2026/04/08/meta-unveils-muse-spark-mark-zuckerberg-ai-push', status: 'secondary' },
  metaMuse: { label: 'Meta Newsroom, 8 Sep 2026', url: 'https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/', status: 'verified', quote: 'Muse keeps working after people close the app.' },
  metaWonder: { label: 'Meta research blog (Muse Wonder, Active Memory)', url: 'https://research.meta.ai/blog/specialized-models-for-muse-and-metaai', status: 'research' },
  fortuneDS: { label: 'Fortune, 24 Apr 2026', url: 'https://www.fortune.com/2026/04/24/deepseek-v4-ai-model-price-performance-china-open-source/', status: 'verified' },
  caixinKimi: { label: 'Caixin Global, 26 Oct 2026', url: 'https://www.caixinglobal.com/2026-10-26/moonshot-ai-launches-more-powerful-kimi-model-102497310.html', status: 'research' },
  hfKimi: { label: 'Hugging Face, moonshotai/Kimi-K3.1-Pro', url: 'https://huggingface.co/moonshotai/Kimi-K3.1-Pro', status: 'research' },
  epoch: { label: 'Epoch AI, notable models (release dates)', url: 'https://epoch.ai/data/notable_ai_models.csv', status: 'research' },
  anthDream: { label: 'Anthropic, “Dreaming” in Claude Managed Agents, 6 May 2026', url: 'https://claude.com/blog/new-in-claude-managed-agents', status: 'research' },
  oaiDream: { label: 'OpenAI, “Dreaming”, 4 Jun 2026', url: 'https://openai.com/index/chatgpt-memory-dreaming', status: 'research' },
  letta: { label: 'Letta, sleep-time compute, 21 Apr 2025', url: 'https://letta.com/blog/sleep-time-compute', status: 'research' },
  sleeper: { label: 'Anthropic, “Sleeper Agents”, 14 Jan 2024', url: 'https://www.anthropic.com/research/sleeper-agents-training-deceptive-llms-that-persist-through-safety-training', status: 'verified' },
  infoworld: { label: 'InfoWorld, 1 Oct 2026', url: 'https://www.infoworld.com/article/4229615/google-makes-gemini-4-ai-model-available-to-a-trusted-few.html', status: 'verified' },
  axiosGem: { label: 'Axios, 30 Sep 2026', url: 'https://axios.com/2026/09/30/google-gemini-4', status: 'secondary' },
  arena: { label: 'Arena text leaderboard (page dated 20 Nov 2026)', url: 'https://arena.ai/leaderboard/text', status: 'research' },
  // view collab: pages opened and read on 2026-11-24 (verified), or read through search summaries (secondary); details in ../brainstorm-whitecollar/proposition.md
  aiAct14: { label: 'EU AI Act, Regulation (EU) 2024/1689, art. 14: human oversight', url: 'https://artificialintelligenceact.eu/article/14/', status: 'verified', quote: 'to disregard, override or reverse the output of the high-risk AI system' },
  aiAct12: { label: 'EU AI Act, art. 12: record-keeping', url: 'https://artificialintelligenceact.eu/article/12/', status: 'verified', quote: 'automatic recording of events (logs) over the lifetime of the system' },
  easaAI: { label: 'EASA, AI Concept Paper Issue 2, 6 Mar 2024 (Level 2: human-AI teaming)', url: 'https://www.easa.europa.eu/en/newsroom-and-events/news/easa-publishes-artificial-intelligence-concept-paper-issue-2-guidance-level-1-2-machine-learning', status: 'verified' },
  nistRmf: { label: 'NIST AI RMF 1.0 (NIST AI 100-1), 26 Jan 2023: GOVERN 2.1, GOVERN 3.2, MAP 1.5', url: 'https://www.nist.gov/itl/ai-risk-management-framework', status: 'verified' },
  iso42001: { label: 'ISO/IEC 42001:2023, AI management system', url: 'https://www.iso.org/standard/42001', status: 'secondary' },
  prov: { label: 'W3C PROV-O, Recommendation, 30 Apr 2013 (entity, activity, agent)', url: 'https://www.w3.org/TR/prov-o/', status: 'verified' },
  owaspAgentic: { label: 'OWASP Top 10 for Agentic Applications, 9 Dec 2025 (ASI03, ASI09)', url: 'https://genai.owasp.org/2025/12/09/owasp-top-10-for-agentic-applications-the-benchmark-for-agentic-security-in-the-age-of-autonomous-ai/', status: 'verified' },
  a2a: { label: 'A2A protocol (Linux Foundation)', url: 'https://a2a-protocol.org/latest/', status: 'verified', quote: 'MCP connects an agent to tools, APIs, and data. A2A connects it to other agents.' },
  part21: { label: 'EASA Part 21 (Regulation (EU) No 748/2012), point 21.A.5: record-keeping', url: 'https://eur-lex.europa.eu/eli/reg/2012/748/oj', status: 'secondary' },
  en9100: { label: 'EN 9100 / AS9100D, 8.7: control of nonconforming outputs (concession)', url: 'https://ma.iaqg.org/wp-content/uploads/2019/10/9100-2016_clarification_table-1.pdf', status: 'secondary' },
  abstract: { label: 'dev-mtl.ca, keynote abstract', url: 'https://dev-mtl.ca/', status: 'verified' }
};

// ---- the dated events of 2026 shown on the staircase (order = order on the axis) ----------------
// effect.kind: 'documented' (a source reports the effect), 'reading' (the speaker's reading), 'none'.
// "After" is never written as "because": where a source attributes a cause, the attribution is quoted as such.
window.KN_EVENTS = [
  { id: 'legal', date: '2026-02-03', day: { en: '3 Feb', fr: '3 févr.' },
    label: { en: 'Legal plugin · “SaaSpocalypse”', fr: 'Plugin juridique · « SaaSpocalypse »' },
    what: { en: '30 Jan 2026: Anthropic releases 11 open-source plugins for Claude Cowork, one of them for legal work (contract review, NDA triage). 3–4 Feb: software and data stocks fall sharply; Thomson Reuters −16%, LegalZoom about −20%. The word “SaaSpocalypse” is credited to Jeffrey Favuzza (Jefferies). 24 Feb: Anthropic announces plugins that connect to Docusign, Salesforce, Intuit and others; partial rebound.',
      fr: '30 janv. 2026 : Anthropic publie 11 plugins open source pour Claude Cowork, dont un pour le juridique (revue de contrats, tri de NDA). 3–4 févr. : forte baisse des valeurs logicielles et de données ; Thomson Reuters −16 %, LegalZoom environ −20 %. Le mot « SaaSpocalypse » est attribué à Jeffrey Favuzza (Jefferies). 24 févr. : Anthropic annonce des plugins connectés à Docusign, Salesforce, Intuit et d\'autres ; rebond partiel.' },
    effect: { kind: 'documented', en: 'The press attributes the sell-off to the plugin release (The Batch: more than $285B of market value in the early-February drop; S&P Software & Services −25% between 12 Jan and 23 Feb). A Morningstar analysis disputes that the reaction is justified. On M&A: a PitchBook analyst quoted by Fortune says “The SaaSpocalypse is accelerating M&A rather than slowing it down”; PitchBook also reports private-equity platform buyouts in software at a decade low. “Drastic M&A” as a general trend is the speaker\'s reading.',
      fr: 'La presse attribue la baisse à la sortie des plugins (The Batch : plus de 285 Md$ de capitalisation dans la baisse de début février ; S&P Software & Services −25 % entre le 12 janv. et le 23 févr.). Une analyse de Morningstar conteste que la réaction soit justifiée. Sur les fusions-acquisitions : un analyste de PitchBook cité par Fortune dit que la « SaaSpocalypse » accélère les M&A ; PitchBook note aussi des rachats de plateformes logicielles par le capital-investissement au plus bas depuis dix ans. « M&A drastique » comme tendance générale est une lecture de l\'orateur.' },
    sources: ['batch', 'fortuneMA', 'morningstar', 'axiosSaas', 'pitchbook'] },
  { id: 'muse', date: '2026-04-08', day: { en: '8 Apr', fr: '8 avr.' },
    label: { en: 'Muse Spark · Meta', fr: 'Muse Spark · Meta' },
    what: { en: '8 Apr 2026: Meta releases Muse Spark, the first model of Meta Superintelligence Labs. Closed weights, a break with the Llama line. Later: Muse Spark 1.2 (5 Aug), 1.3 (2 Sep), Muse Wonder (12 Oct).',
      fr: '8 avr. 2026 : Meta publie Muse Spark, premier modèle de Meta Superintelligence Labs. Poids fermés, en rupture avec la lignée Llama. Ensuite : Muse Spark 1.2 (5 août), 1.3 (2 sept.), Muse Wonder (12 oct.).' },
    effect: { kind: 'documented', en: 'Same-day stock move reported (Meta +6.5% at the close, secondary sources). “Meta is back in force” and any restructuring of the market are the speaker\'s reading: no source found for a market restructuring.',
      fr: 'Mouvement boursier du jour rapporté (Meta +6,5 % en clôture, sources secondaires). « Le retour en force de Meta » et toute restructuration du marché sont une lecture de l\'orateur : aucune source trouvée pour une restructuration.' },
    sources: ['bloombergMuse', 'fortuneMuse', 'epoch'] },
  { id: 'deepseek', date: '2026-04-24', day: { en: '24 Apr', fr: '24 avr.' },
    label: { en: 'DeepSeek V4 · open weights', fr: 'DeepSeek V4 · poids ouverts' },
    what: { en: '24 Apr 2026: DeepSeek-V4-Pro and V4-Flash. Output prices of $3.48 and $0.28 per million tokens, against $25–30 for the US frontier models quoted by Fortune. Other open-weight releases of the year: Qwen3.5 (15 Feb), Mistral Large 4 (6 Oct), Kimi K3.1 Pro (about 24 Oct).',
      fr: '24 avr. 2026 : DeepSeek-V4-Pro et V4-Flash. Prix de sortie de 3,48 $ et 0,28 $ par million de jetons, contre 25–30 $ pour les modèles de pointe américains cités par Fortune. Autres sorties à poids ouverts de l\'année : Qwen3.5 (15 févr.), Mistral Large 4 (6 oct.), Kimi K3.1 Pro (vers le 24 oct.).' },
    effect: { kind: 'documented', en: 'Small and local: SMIC about +10% in Hong Kong, MiniMax and Knowledge Atlas down more than 9%; Fortune writes that V4 “may not have as large an effect on markets” as the January 2025 release. A market restructuring “after each open model” is the speaker\'s reading.',
      fr: 'Faible et local : SMIC environ +10 % à Hong Kong, MiniMax et Knowledge Atlas en baisse de plus de 9 % ; Fortune écrit que V4 pourrait peser moins sur les marchés que la sortie de janvier 2025. Une restructuration du marché « à chaque modèle libre » est une lecture de l\'orateur.' },
    sources: ['fortuneDS', 'epoch'] },
  { id: 'dream', date: '2026-05-06', day: { en: '6 May', fr: '6 mai' },
    label: { en: 'Agents that “dream”', fr: 'Des agents qui « rêvent »' },
    what: { en: '6 May 2026: Anthropic previews “Dreaming” in Claude Managed Agents (a scheduled job reviews past sessions and curates memory). 4 Jun 2026: OpenAI publishes “Dreaming” for ChatGPT memory. The idea comes from Letta\'s “sleep-time compute” (21 Apr 2025).',
      fr: '6 mai 2026 : Anthropic présente « Dreaming » dans Claude Managed Agents (une tâche planifiée relit les sessions passées et entretient la mémoire). 4 juin 2026 : OpenAI publie « Dreaming » pour la mémoire de ChatGPT. L\'idée vient du « sleep-time compute » de Letta (21 avr. 2025).' },
    effect: { kind: 'none', en: 'No market effect found in the sources.', fr: 'Aucun effet de marché trouvé dans les sources.' },
    sources: ['anthDream', 'oaiDream', 'letta'] },
  { id: 'museagent', date: '2026-09-08', day: { en: '8 Sep', fr: '8 sept.' },
    label: { en: 'Muse agent · “dormant” agents', fr: 'Agent Muse · agents « dormants »' },
    what: { en: '8 Sep 2026: Meta launches Muse, a personal agent on its own secure virtual machine. It keeps working after the app is closed and comes back when something changes.',
      fr: '8 sept. 2026 : Meta lance Muse, un agent personnel sur sa propre machine virtuelle sécurisée. Il continue à travailler après la fermeture de l\'application et revient quand quelque chose change.' },
    effect: { kind: 'none', en: 'No market effect found in the sources.', fr: 'Aucun effet de marché trouvé dans les sources.' },
    interp: [
      { en: '1 · Most likely: agents that wait in the background and wake on a schedule or an event (Meta Muse, 8 Sep 2026). No source uses the word “dormant”.', fr: '1 · Le plus probable : des agents qui attendent en arrière-plan et se réveillent sur une échéance ou un événement (Meta Muse, 8 sept. 2026). Aucune source n\'emploie le mot « dormant ».' },
      { en: '2 · Sleep-time agents: memory consolidated while the agent is idle (Letta 2025, Anthropic and OpenAI “Dreaming” 2026, Meta Active Memory, 12 Oct 2026).', fr: '2 · Agents « sleep-time » : la mémoire est consolidée pendant que l\'agent est au repos (Letta 2025, « Dreaming » d\'Anthropic et d\'OpenAI en 2026, Active Memory de Meta, 12 oct. 2026).' },
      { en: '3 · “Sleeper agents” in the safety sense: models with a hidden behaviour that a trigger wakes up (Anthropic paper, 14 Jan 2024). Unlikely here.', fr: '3 · « Sleeper agents » au sens sûreté : des modèles au comportement caché qu\'un déclencheur réveille (article d\'Anthropic, 14 janv. 2024). Peu probable ici.' }
    ],
    sources: ['metaMuse', 'metaWonder', 'letta', 'sleeper'] },
  { id: 'gemini', date: '2026-09-30', day: { en: '30 Sep', fr: '30 sept.' },
    label: { en: 'Gemini 4 · Google', fr: 'Gemini 4 · Google' },
    what: { en: '30 Sep 2026: Google announces Gemini 4 Argon, first to a restricted group (wider release listed on 13 Oct). Gemini 4 Carbon: announced 28 Oct, listed on 10 Nov; first on the Arena text leaderboard at 1527 (page dated 20 Nov 2026), where Gemini 3 Pro stood at 1501 a year earlier. Earlier in the year: Gemini 3.1 Pro (19 Feb).',
      fr: '30 sept. 2026 : Google annonce Gemini 4 Argon, d\'abord pour un groupe restreint (diffusion plus large répertoriée le 13 oct.). Gemini 4 Carbon : annoncé le 28 oct., répertorié le 10 nov. ; premier du classement texte d\'Arena à 1527 (page datée du 20 nov. 2026), où Gemini 3 Pro était à 1501 un an plus tôt. Plus tôt dans l\'année : Gemini 3.1 Pro (19 févr.).' },
    effect: { kind: 'none', en: 'No market effect found in the sources. The benchmark figures of the launch are Google\'s own; an analyst quoted by InfoWorld calls them “hints, not proof”. “Explosion of performance” is the speaker\'s wording.',
      fr: 'Aucun effet de marché trouvé dans les sources. Les scores du lancement sont ceux de Google ; un analyste cité par InfoWorld y voit des indices, pas des preuves. « Explosion de performance » est la formule de l\'orateur.' },
    sources: ['infoworld', 'axiosGem', 'arena', 'epoch'] },
  { id: 'kimi', date: '2026-10-24', day: { en: '24 Oct', fr: '24 oct.' },
    label: { en: 'Kimi K3.1 Pro · open weights', fr: 'Kimi K3.1 Pro · poids ouverts' },
    what: { en: 'About 24 Oct 2026 (Caixin, 26 Oct): Moonshot releases Kimi K3.1 Pro; weights on Hugging Face from 2 Nov. Best open-weight model of the Artificial Analysis index at the time of reading (55, against 65 for the first closed model).',
      fr: 'Vers le 24 oct. 2026 (Caixin, 26 oct.) : Moonshot publie Kimi K3.1 Pro ; poids sur Hugging Face à partir du 2 nov. Meilleur modèle à poids ouverts de l\'indice Artificial Analysis au moment de la lecture (55, contre 65 pour le premier modèle fermé).' },
    effect: { kind: 'reading', en: 'No source found for a market restructuring after this release: the speaker\'s reading.', fr: 'Aucune source trouvée pour une restructuration du marché après cette sortie : lecture de l\'orateur.' },
    sources: ['caixinKimi', 'hfKimi'] }
];
// Looked for and not found (shown at the end of the events panel).
window.KN_NOTFOUND = [
  { en: 'A source that uses the words “dormant agents”.', fr: 'Une source qui emploie les mots « agents dormants ».' },
  { en: 'A measured market restructuring after each open-weight release.', fr: 'Une restructuration de marché mesurée après chaque sortie à poids ouverts.' },
  { en: 'A full-year 2026 figure for software M&A.', fr: 'Un chiffre de fusions-acquisitions logicielles sur l\'année 2026 complète.' },
  { en: 'A source saying that software development “has stabilized”.', fr: 'Une source disant que le développement « s\'est stabilisé ».' }
];

// ---- "about this view" panels -------------------------------------------------------------------
window.KN_ABOUT = {
  inf: { kind: 'view', en: 'Two loops that feed each other: refactoring knowledge, and refactoring the processes that produce the products. At the crossing: knowledge graphs.', fr: 'Deux boucles qui se nourrissent : le refactoring de la connaissance, et celui des processus qui produisent les produits. Au croisement : les graphes de connaissance.', sources: [] },
  y26: { kind: 'dated', en: 'Speaker\'s view: some say software development has stabilized. They are probably in startups, which are themselves part of a refactoring cycle of the software industry; that cycle feeds on the inertia of clients and on mergers and acquisitions. Each added capability brings a burst of acceleration. The dates are sourced (click an event); the heights of the steps and the lagging curve are a sketch of the idea of inertia, not a measurement.', fr: 'Lecture de l\'orateur : certains disent que le développement logiciel s\'est stabilisé. Ils sont probablement en startup, elles-mêmes prises dans un cycle de refactoring de l\'industrie du logiciel ; ce cycle se nourrit de l\'inertie des clients et des fusions-acquisitions. Chaque capacité ajoutée amène un à-coup d\'accélération. Les dates sont sourcées (cliquer un événement) ; la hauteur des marches et la courbe en retard sont un croquis de l\'idée d\'inertie, pas une mesure.', sources: [] },
  bpmn: { kind: 'illus', en: 'Speaker\'s view: in a large company the cycle is different. Inertia comes from disorganization: people hold positions and moves are hard to predict. Starting point of the illustration: an AI that speeds up the re-documentation of processes in BPMN. The process drawn here is fictional.', fr: 'Lecture de l\'orateur : en grande entreprise le cycle est différent. L\'inertie vient de la désorganisation : on tient des positions et les mouvements sont difficiles à prévoir. Point de départ de l\'illustration : une IA qui accélère la redocumentation des processus en BPMN. Le processus dessiné ici est fictif.', sources: [] },
  bpmn2: { kind: 'illus', en: 'One notch further: in each BPMN, every task that could be delegated to an agent is marked. The decision task stays with a human (orange). Fictional process.', fr: 'Un cran plus loin : dans chaque BPMN, chaque tâche délégable à un agent est marquée. La tâche de décision reste à un humain (orange). Processus fictif.', sources: [] },
  field: { kind: 'illus', en: 'Zoom out: the process shown is one among 3,000, analysed and strengthened with AI (not generated by it), and next to them a graph of relations between processes and concepts. The number is part of the illustration.', fr: 'Zoom arrière : le processus montré est un parmi 3 000, analysés et renforcés avec l\'IA (et non générés par elle), et à côté un graphe des relations entre processus et concepts. Le nombre fait partie de l\'illustration.', sources: [] },
  zones: { kind: 'illus', en: 'The graph shows where processes and concepts cluster: candidate zones for a progressive refactoring, one zone at a time.', fr: 'Le graphe montre où processus et concepts se regroupent : des zones candidates à un refactoring progressif, une zone à la fois.', sources: [] },
  people: { kind: 'illus', en: 'Under the processes run by people, the people: white collars and blue collars.', fr: 'Sous les processus tenus par des humains, les humains : cols blancs et cols bleus.', sources: [] },
  scen: { kind: 'illus', en: 'Step 1. Two scenario hypotheses with the same technology. In orange, with a small star: a person augmented by an AI agent; in the drawing, about three in four white collars, in both scenarios, and no blue collar yet. A ringed star in a dashed outline: the position is removed and an agent takes over its work. A: the same output with fewer positions, for profitability; three in ten of the white-collar positions are removed, no blue-collar position. Speaker\'s view: this scenario will rarely be chosen. B, the one that will generally be preferred: everyone stays and AI is used for growth, production is multiplied; that change has to be managed. Neither is a forecast, and neither describes a real employer; the numbers of icons are not statistics.', fr: 'Étape 1. Deux hypothèses de scénario avec la même technologie. En orange, avec une petite étoile : une personne augmentée par un agent IA ; dans le dessin, environ trois cols blancs sur quatre, dans les deux scénarios, et aucun col bleu pour l\'instant. Une étoile cerclée dans un contour en pointillés : le poste est supprimé et un agent reprend son travail. A : la même production avec moins de postes, pour la rentabilité ; trois postes de cols blancs sur dix sont supprimés, aucun poste de col bleu. Lecture de l\'orateur : ce scénario sera rarement retenu. B, celui qu\'on favorisera généralement : tout le monde reste et l\'IA sert la croissance, la production est démultipliée ; ce changement est à gérer. Aucun n\'est une prévision, et aucun ne décrit un employeur réel ; les nombres d\'icônes ne sont pas des statistiques.', sources: [] },
  scenb: { kind: 'illus', en: 'Speaker\'s view: scenario A will rarely be chosen; scenario B, AI used for growth, will generally be preferred. The drawing keeps B alone, at the centre: the same workforce, more aircraft, and the people who work with an AI agent in orange. The robotic era that follows is shown in this scenario only. Illustration, not a forecast.', fr: 'Lecture de l\'orateur : le scénario A sera rarement retenu ; on favorisera généralement le scénario B, l\'IA au service de la croissance. Le dessin garde B seul, au centre : le même effectif, plus d\'avions, et en orange les personnes qui travaillent avec un agent IA. L\'ère robotique qui suit n\'est montrée que dans ce scénario. Illustration, pas une prévision.', sources: [] },
  robots: { kind: 'illus', en: 'Step 2, in scenario B, the one that is generally preferred: robots piloted by AI join the people on the line, and one blue collar in two now works with an AI agent (in orange), as about three white collars in four already do. More aircraft, with the robots and everyone kept; that change has to be managed. The number of robots is illustrative. Illustration only.', fr: 'Étape 2, dans le scénario B, celui qu\'on favorise généralement : des robots pilotés par des IA rejoignent les humains sur la ligne, et un col bleu sur deux travaille désormais avec un agent IA (en orange), comme déjà environ trois cols blancs sur quatre. Plus d\'avions, avec les robots et tout le monde ; ce changement est à gérer. Le nombre de robots est illustratif. Illustration seulement.', sources: [] },
  collab: { kind: 'illus', en: 'Back to scenario B without the robots, on the white-collar side and inside the loop of the processes. Same fictional process: quality drafts a concession, engineering analyses it and decides, and the work order is updated in the MES. Two people of two teams, each working with an AI agent (in orange). Protocols exist between an agent and its tools (MCP) and between agents (A2A); the interaction between two people who each use an agent is still an open subject, and it is the speaker\'s motivation for creating h2a. Each person acts in a defined role and says when an agent did the work: the decision stays with a person (human in the loop). Speaker\'s view: when the agent writes into an application, a company policy is still missing (the gateway in dashes): a formal human in the loop that states which risk is accepted, for trust, for security and, in aerospace, for compliance. And every decision is traced with the context it was taken on, so that no decision stays hidden. The landmarks below are public texts; none of them describes a real company.', fr: 'Retour au scénario B sans les robots, côté cols blancs et dans la boucle des processus. Même processus fictif : la qualité rédige une dérogation, le bureau d\'études l\'analyse et décide, et l\'ordre de fabrication est mis à jour dans le MES. Deux personnes de deux équipes, chacune avec un agent IA (en orange). Des protocoles existent entre un agent et ses outils (MCP) et entre agents (A2A) ; l\'interaction entre deux personnes qui utilisent chacune un agent reste un sujet ouvert, et c\'est la motivation de l\'orateur pour créer h2a. Chacun agit dans un rôle défini et dit quand un agent a fait le travail : la décision reste à une personne (humain dans la boucle). Lecture de l\'orateur : quand l\'agent écrit dans une application, il manque encore une politique d\'entreprise (la porte en pointillés) : un humain dans la boucle encadré formellement, qui dit quel risque est accepté, pour la confiance, pour la sécurité et, en aéronautique, pour la conformité. Et chaque décision est tracée avec le contexte sur lequel elle a été prise, pour qu\'aucune décision ne reste cachée. Les repères ci-dessous sont des textes publics ; aucun ne décrit une entreprise réelle.', sources: ['aiAct14', 'aiAct12', 'easaAI', 'nistRmf', 'iso42001', 'prov', 'owaspAgentic', 'a2a', 'part21', 'en9100'] },
  onto: { kind: 'view', en: 'Back to the core: the ontology, the shared concepts of the business. The concepts shown are public aerospace vocabulary (aircraft and its manufacturer serial number, sub-assembly, assembly, part, work order, non-conformity, supplier, purchase order).', fr: 'Retour au cœur : l\'ontologie, les concepts partagés du métier. Les concepts montrés relèvent du vocabulaire public de l\'aéronautique (avion et son numéro de série constructeur, sous-ensemble, assemblage, pièce, ordre de fabrication, non-conformité, fournisseur, commande d\'achat).', sources: [] },
  layers: { kind: 'view', en: 'The same concepts are found in the product, in the processes, in the applications (PLM, ERP, MES) and in the data (engineering and manufacturing bills of materials, orders). The ontology is what ties them together. In orange, one example: a wing is a single concept (a sub-assembly), an item of the engineering bill of materials in the PLM, a purchase order with a supplier in the ERP and a work order in the MES, carried out on the final assembly line (FAL), after the pre-assembly line (pre-FAL) and before tests and delivery. Generic aircraft and generic chain: no programme, manufacturer or supplier is described.', fr: 'Les mêmes concepts se retrouvent dans le produit, dans les processus, dans les applications (PLM, ERP, MES) et dans les données (nomenclatures d\'études et de fabrication, ordres). L\'ontologie est ce qui les relie. En orange, un exemple : une aile est un seul concept (un sous-ensemble), un article de la nomenclature d\'études dans le PLM, une commande chez un fournisseur dans l\'ERP et un ordre de fabrication dans le MES, exécuté sur la ligne d\'assemblage final (FAL), après la ligne de pré-assemblage (pré-FAL) et avant les essais et la livraison. Avion générique et chaîne générique : aucun programme, constructeur ou fournisseur n\'est décrit.', sources: [] },
  roles: { kind: 'view', en: 'Three new roles in large companies. The enterprise architect for ontology designs the solutions that extract the ontology from documents and keep it alive. The enterprise architect for AI designs the agentic factory that keeps refactoring processes. At the crossing of the loop, on the business side, the AI Transformation Lead decides what to delegate, and to whom. The same approach is reaching software development: the ontology of the company\'s processes and software.', fr: 'Trois nouveaux rôles en grande entreprise. L\'architecte d\'entreprise ontologie conçoit les solutions qui extraient l\'ontologie des documents et la font vivre. L\'architecte d\'entreprise IA conçoit l\'usine agentique qui refactore les processus en continu. Au croisement de la boucle, côté métier, le Lead Transfo IA décide quoi déléguer, et à qui. La même démarche arrive dans le développement : l\'ontologie des processus et des logiciels de l\'entreprise.', sources: [] },
  fin: { kind: 'quote', en: 'The last sentence of the keynote abstract, quoted from dev-mtl.ca.', fr: 'La dernière phrase du résumé de la keynote, citée depuis dev-mtl.ca.', sources: ['abstract'] }
};

// ---- chapters (header) and walks ------------------------------------------------------------------
window.KN_CHAPTERS = [
  { id: 'inf', views: ['inf'] }, { id: 'y26', views: ['y26'] }, { id: 'bpmn', views: ['bpmn', 'bpmn2'] },
  { id: 'field', views: ['field', 'zones'] }, { id: 'scen', views: ['people', 'scen', 'scenb', 'robots', 'collab'] },
  { id: 'onto', views: ['onto', 'layers'] }, { id: 'roles', views: ['roles'] }, { id: 'fin', views: ['fin'] }
];
// The default walk, and named shorter walks (URL: ?seq=short, or ?seq=inf,bpmn2,zones,scen,fin).
window.KN_SEQUENCE = ['inf', 'y26', 'bpmn', 'bpmn2', 'field', 'zones', 'people', 'scen', 'scenb', 'robots', 'collab', 'onto', 'layers', 'roles', 'fin'];
window.KN_WALKS = {
  short: ['inf', 'y26', 'bpmn2', 'zones', 'scen', 'robots', 'layers', 'roles', 'fin'],
  mini: ['inf', 'bpmn2', 'zones', 'scen', 'roles', 'fin']
};
