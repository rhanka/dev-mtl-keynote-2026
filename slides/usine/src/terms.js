// Every word shown on stage lives here.
// A term with alternatives is { use: '<option>', <option>: { en, fr }, ... }: switching wording is
// a one-line change of `use`. A term without alternatives is { en, fr }.
// The alternatives are discussed in ../decisions-vocabulaire.md (same ids: D1, D2, ...).
window.USINE_TERMS = {
  // ---- D1 · header: names of the four moments -------------------------------------------------
  'nav.22': { use: 'a', a: { en: '2022', fr: '2022' }, b: { en: 'Before ChatGPT', fr: 'Avant ChatGPT' }, c: { en: 'By hand', fr: 'À la main' } },
  'nav.25': { use: 'a', a: { en: 'Late 2025', fr: 'Fin 2025' }, b: { en: 'Copilots', fr: 'Copilotes' }, c: { en: 'Last edition', fr: 'Dernière édition' } },
  'nav.26': { use: 'a', a: { en: 'Late 2026', fr: 'Fin 2026' }, b: { en: 'Today', fr: 'Aujourd\'hui' }, c: { en: 'Agents', fr: 'Agents' } },
  'nav.27': { use: 'a', a: { en: '2027', fr: '2027' }, b: { en: 'Tomorrow', fr: 'Demain' }, c: { en: '2027+', fr: '2027+' } },

  // ---- D2 · the factory -----------------------------------------------------------------------
  'factory': { use: 'a', a: { en: 'The agentic factory', fr: 'L\'usine agentique' }, b: { en: 'The software factory', fr: 'L\'usine logicielle' }, c: { en: 'The agentic SDLC', fr: 'Le SDLC agentique' }, d: { en: 'The agent workshop', fr: 'L\'atelier d\'agents' } },

  // ---- D3 · the four visions ------------------------------------------------------------------
  'v.small': { use: 'a', a: { en: 'Small businesses', fr: 'Petites structures' }, b: { en: 'Micro-businesses', fr: 'Micro-entreprises' }, c: { en: 'The connected shop', fr: 'L\'atelier connecté' } },
  'v.startup': { use: 'a', a: { en: 'New startups', fr: 'Nouvelles startups' }, b: { en: 'AI-native startups', fr: 'Startups natives IA' }, c: { en: 'The lean factory', fr: 'L\'usine légère' } },
  'v.svc': { use: 'a', a: { en: 'Service companies', fr: 'Entreprises de services' }, b: { en: 'Banks & insurers', fr: 'Banques et assureurs' }, c: { en: 'Software-heavy services', fr: 'Services à forte part logicielle' } },
  'v.mfg': { use: 'a', a: { en: 'Manufacturers', fr: 'Manufacturiers' }, b: { en: 'Large industrials', fr: 'Grands industriels' }, c: { en: 'Makers of physical products', fr: 'Fabricants de produits physiques' } },
  // one line under each vision name on its card
  'vd.small': { en: 'One assistant, everything connected', fr: 'Un assistant, tout connecté' },
  'vd.startup': { en: 'Product owner + AI builders', fr: 'Product owner + AI builders' },
  'vd.svc': { en: 'Old core, AI in every business line', fr: 'Cœur ancien, IA dans chaque ligne d\'affaires' },
  'vd.mfg': { en: 'Old cores, shadow IT, agentic platforms', fr: 'Cœurs anciens, shadow IT, plateformes agentiques' },

  // ---- D4 · harness ---------------------------------------------------------------------------
  'k.harness': { use: 'a', a: { en: 'Harness', fr: 'Harnais' }, b: { en: 'Agent harness', fr: 'Harnais d\'agents' }, c: { en: 'Guardrails', fr: 'Garde-fous' }, d: { en: 'Assembly manual', fr: 'Manuel d\'assemblage' } },

  // ---- D5 · the two segments of the final image -----------------------------------------------
  'seg.it': { use: 'a', a: { en: 'IT · application cores', fr: 'IT · cœurs applicatifs' }, b: { en: 'Engineered cores', fr: 'Cœurs industrialisés' }, c: { en: 'Systems of record', fr: 'Systèmes de référence' } },
  'seg.biz': { use: 'a', a: { en: 'Business autonomy', fr: 'Autonomie métier' }, b: { en: 'Self-managed processes', fr: 'Processus auto-gérés' }, c: { en: 'Business self-service', fr: 'Libre-service métier' } },
  'seg.it.d': { en: 'Specified, engineered, governed', fr: 'Spécifié, industrialisé, gouverné' },
  'seg.biz.d': { en: 'Informal, dynamic, self-managed', fr: 'Informel, dynamique, auto-géré' },
  'seg.seam': { use: 'a', a: { en: 'Alignment', fr: 'Alignement' }, b: { en: 'The seam', fr: 'La couture' }, c: { en: 'The contract', fr: 'Le contrat' } },

  // ---- D6 · A2UI and ui:// on stage -----------------------------------------------------------
  'k.a2ui': { use: 'a', a: { en: 'A2UI', fr: 'A2UI' }, b: { en: 'Agent-drawn UI (A2UI)', fr: 'UI dessinée par l\'agent (A2UI)' }, c: { en: 'Generative UI', fr: 'UI générative' } },
  'k.ui': { use: 'a', a: { en: 'ui://', fr: 'ui://' }, b: { en: 'MCP Apps (ui://)', fr: 'MCP Apps (ui://)' }, c: { en: 'UI as a resource', fr: 'L\'UI comme ressource' } },
  'k.a2ui.ui': { use: 'a', a: { en: 'A2UI · ui://', fr: 'A2UI · ui://' }, b: { en: 'Interfaces on demand', fr: 'Interfaces à la demande' }, c: { en: 'Generated screens', fr: 'Écrans générés' } },

  // ---- D7 · govern ----------------------------------------------------------------------------
  'l.govern': { use: 'a', a: { en: '① Intent & governance', fr: '① Intention & gouvernance' }, b: { en: '① Intent · govern', fr: '① Intention · gouverner' }, c: { en: '① Steer', fr: '① Piloter' }, d: { en: '① Human validation', fr: '① Validation humaine' } },
  'k.decision': { use: 'a', a: { en: 'Human decision', fr: 'Décision humaine' }, b: { en: 'Human in the loop', fr: 'Humain dans la boucle' }, c: { en: 'The dial', fr: 'Le curseur' } },

  // ---- D8 · 2027 ------------------------------------------------------------------------------
  't.y27': { use: 'a', a: { en: 'The factory gets a body', fr: 'L\'usine prend un corps' }, b: { en: 'Convergence: 3D, AR/VR', fr: 'Convergence : 3D, AR/VR' }, c: { en: 'From screens to matter', fr: 'De l\'écran à la matière' } },
  'k.3d': { use: 'a', a: { en: '3D', fr: '3D' }, b: { en: 'Spatial', fr: 'Spatial' } },
  'k.arvr': { use: 'a', a: { en: 'AR / VR', fr: 'AR / VR' }, b: { en: 'XR', fr: 'XR' }, c: { en: 'Assisted assembly', fr: 'Assemblage assisté' } },

  // ---- D9 · eras: headline of each generic view -----------------------------------------------
  't.y22': { use: 'a', a: { en: 'Software built by hand', fr: 'Le logiciel fait main' }, b: { en: 'Humans at every station', fr: 'Des humains à chaque poste' } },
  't.y25': { use: 'a', a: { en: 'A copilot at every station', fr: 'Un copilote à chaque poste' }, b: { en: 'The assisted line', fr: 'La ligne assistée' } },
  't.seg': { use: 'a', a: { en: 'Two segments, aligned', fr: 'Deux segments, alignés' }, b: { en: 'Cores and autonomy', fr: 'Cœurs et autonomie' }, c: { en: 'One factory, two speeds', fr: 'Une usine, deux vitesses' } },

  // ---- D10 · the assistant of the small-business vision ---------------------------------------
  'l.hub': { use: 'b', a: { en: 'Claude + connectors', fr: 'Claude + connecteurs' }, b: { en: 'One AI assistant + connectors', fr: 'Un assistant IA + connecteurs' }, c: { en: 'The assistant as the hub', fr: 'L\'assistant comme pivot' } },

  // ---- D11 · legacy -----------------------------------------------------------------------------
  'k.legacy': { use: 'a', a: { en: 'Legacy core', fr: 'Cœur ancien' }, b: { en: 'COBOL-era core', fr: 'Cœur de l\'ère COBOL' }, c: { en: 'Obsolete core', fr: 'Cœur obsolète' } },
  'k.shadow': { use: 'a', a: { en: 'Shadow IT · vibe-coded micro-apps', fr: 'Shadow IT · micro-apps vibe-codées' }, b: { en: 'Satellites', fr: 'Satellites' }, c: { en: 'Citizen apps', fr: 'Apps citoyennes' } },

  // ---- headlines and subtitles (no alternatives) ----------------------------------------------
  's.y22': { en: 'Humans at every station', fr: 'Des humains à chaque poste' },
  's.y25': { en: 'Code gets faster. Review piles up.', fr: 'Le code accélère. La revue s\'empile.' },
  's.y26': { en: 'Humans set the intent and govern. Agents run the loop.', fr: 'L\'humain fixe l\'intention et gouverne. Les agents tiennent la boucle.' },
  's.y27': { en: '3D, AR/VR and robots join the line', fr: 'La 3D, l\'AR/VR et les robots entrent sur la ligne' },
  's.seg': { en: 'Interfaces drawn by agents stitch the two together', fr: 'Des interfaces dessinées par les agents cousent les deux' },
  's.small25': { en: 'Everyone has a chat assistant. Nothing is connected.', fr: 'Chacun a son assistant. Rien n\'est connecté.' },
  's.small26': { en: 'One assistant, wired into everything', fr: 'Un assistant, branché sur tout' },
  's.small27': { en: 'Generate parts with 3D models from Hugging Face, print, assemble', fr: 'Générer des pièces avec les modèles 3D de Hugging Face, imprimer, assembler' },
  's.startup25': { en: 'A dev team, a copilot each', fr: 'Une équipe de dev, un copilote chacun' },
  's.startup26': { en: 'A product owner, AI builders, a very autonomous factory', fr: 'Un product owner, des AI builders, une usine très autonome' },
  's.startup27': { en: 'The factory ships interfaces on demand', fr: 'L\'usine livre des interfaces à la demande' },
  's.svc25': { en: 'Business lines try AI. IT codes with copilots.', fr: 'Les lignes d\'affaires testent l\'IA. L\'IT code avec des copilotes.' },
  's.svc26': { en: 'Every business line runs on AI. IT goes spec-driven.', fr: 'Chaque ligne d\'affaires tourne à l\'IA. L\'IT passe au spec-driven.' },
  's.svc27': { en: 'Screens and data in one semantic graph', fr: 'Écrans et données dans un même graphe sémantique' },
  's.mfg25': { en: 'Old cores in SDLC. Low-code and shadow IT around.', fr: 'Cœurs anciens en SDLC. Low-code et shadow IT autour.' },
  's.mfg26': { en: 'IT builds agentic platforms. Business serves itself.', fr: 'L\'IT bâtit des plateformes agentiques. Le métier se sert.' },
  's.mfg27': { en: 'The aero assembly manual, in 3D', fr: 'Le manuel d\'assemblage aéro, en 3D' },
  's.mfg27b': { en: 'The same parts, flat: the 2D assembly sheet', fr: 'Les mêmes pièces, à plat : la fiche d\'assemblage 2D' },
  's.mfg27c': { en: 'The same manual guides the hands', fr: 'Le même manuel guide les mains' },

  // ---- status chips ----------------------------------------------------------------------------
  'st.view': { en: 'Speaker\'s view', fr: 'Lecture du conférencier' },
  'st.sourced': { en: 'Sourced', fr: 'Sourcé' },
  'st.projection': { en: 'Projection', fr: 'Projection' },

  // ---- zone labels ------------------------------------------------------------------------------
  'l.inputs': { en: 'Inputs · specs', fr: 'Entrées · specs' },
  'l.needs': { en: 'Inputs · needs', fr: 'Entrées · besoins' },
  'l.intent': { en: '② Specs & design', fr: '② Specs & conception' },
  'l.loop': { en: '③ Production loop · agents', fr: '③ Boucle de production · agents' },
  'l.deploy': { en: 'Deploy · CI/CD', fr: 'Déploiement · CI/CD' },
  'l.prod': { en: 'In production', fr: 'En production' },
  'l.cyber': { en: 'Cyber · shipping', fr: 'Cyber · livraison' },
  'l.ship': { en: 'Shipping · apps', fr: 'Expédition · apps' },
  'l.byhand': { en: 'Code by hand', fr: 'Code à la main' },
  'l.design': { en: 'Design', fr: 'Conception' },
  'l.copilot': { en: 'Copilots', fr: 'Copilotes' },
  'l.review': { en: 'Humans review everything', fr: 'L\'humain relit tout' },
  'l.tokens': { en: 'Token meter', fr: 'Compteur de tokens' },
  'l.accounting': { en: 'Accounting', fr: 'Comptabilité' },
  'l.catalogue': { en: 'Service catalogue', fr: 'Catalogue de services' },
  'l.offers': { en: 'Offers', fr: 'Offres' },
  'l.delivery': { en: 'Delivery · meeting notes', fr: 'Delivery · notes de réunion' },
  'l.owner': { en: 'The owner decides', fr: 'Le dirigeant décide' },
  'l.po': { en: 'Product owner', fr: 'Product owner' },
  'l.builder': { en: 'AI builder', fr: 'AI builder' },
  'l.devteam': { en: 'Dev team', fr: 'Équipe de dev' },
  'l.autofactory': { en: 'Autonomous factory', fr: 'Usine autonome' },
  'l.lob': { en: 'Lines of business', fr: 'Lignes d\'affaires' },
  'l.internal': { en: 'Internal & perimeter software', fr: 'Logiciels internes et périmétriques' },
  'l.it': { en: 'IT', fr: 'IT' },
  'l.screens': { en: 'Screens', fr: 'Écrans' },
  'l.customer': { en: 'Customer', fr: 'Client' },
  'l.marketing': { en: 'Marketing', fr: 'Marketing' },
  'l.products': { en: 'Financial products', fr: 'Produits financiers' },
  'l.sdlc': { en: 'SDLC', fr: 'SDLC' },
  'l.selfservice': { en: 'Business self-service', fr: 'Libre-service métier' },
  'l.manual3d': { en: 'Design tools · 3D', fr: 'Outils de conception · 3D' },
  'l.manual2d': { en: 'Assembly document · 2D', fr: 'Document d\'assemblage · 2D' },
  'l.assisted': { en: 'Assisted assembly', fr: 'Assemblage assisté' },
  'l.fictional': { en: 'Fictional part', fr: 'Pièce fictive' },
  'l.step': { en: 'Step 4 · second fastener', fr: 'Étape 4 · seconde fixation' },
  'l.printer': { en: '3D printing', fr: 'Impression 3D' },
  'l.cat3d': { en: 'Hugging Face · image-to-3D catalogue', fr: 'Hugging Face · catalogue image-to-3D' },
  'l.assembly': { en: 'Assembly', fr: 'Assemblage' },
  'l.newproduct': { en: 'A product, not an app', fr: 'Un produit, plus une app' },
  'l.users': { en: 'Users', fr: 'Utilisateurs' },

  // ---- second pass: sign, break view, graph rows, assembly sheet ------------------------------
  'sign.22': { en: 'SDLC factory', fr: 'Usine SDLC' },
  'sign.25': { en: 'SDLC + copilots', fr: 'SDLC + copilotes' },
  'sign.26': { en: 'Agentic SDLC factory', fr: 'Usine agentique SDLC' },
  't.brk': { en: 'The line breaks', fr: 'La ligne se rompt' },
  's.brk': { en: 'Agent-drawn interfaces cut the user experience from the SDLC', fr: 'Les interfaces dessinées par les agents coupent l\'expérience utilisateur du SDLC' },
  'l.sdlcline': { en: 'SDLC · application cores', fr: 'SDLC · cœurs applicatifs' },
  'l.ux': { en: 'User experience', fr: 'Expérience utilisateur' },
  'l.entities': { en: 'Business meaning', fr: 'Sens métier' },
  'l.data': { en: 'Data', fr: 'Données' },
  'l.aeropart': { en: 'Wing panel: skin, stringers, ribs', fr: 'Panneau de voilure : revêtement, lisses, nervures' },
  'sh.title': { en: 'Wing panel assembly', fr: 'Assemblage panneau voilure' },
  'sh.plan': { en: 'Plan view', fr: 'Vue en plan' },
  'sh.section': { en: 'Section A-A', fr: 'Coupe A-A' },
  'sh.parts': { en: 'Parts list', fr: 'Nomenclature' },
  'sh.steps': { en: 'Steps 1 to 4', fr: 'Étapes 1 à 4' },
  'ui.brk': { en: 'Break', fr: 'Rupture' },

  // ---- keywords without alternatives -----------------------------------------------------------
  'k.nhi': { en: 'Non-human identities', fr: 'Identités non humaines' },
  'k.mcp': { en: 'MCP gateway', fr: 'Gateway MCP' },
  'k.graphrag': { en: 'GraphRAG', fr: 'GraphRAG' },
  'k.evals': { en: 'Agent evaluation', fr: 'Évaluation d\'agents' },
  'k.finops': { en: 'FinOps', fr: 'FinOps' },
  'k.spec': { en: 'Spec-driven', fr: 'Spec-driven' },
  'k.lowcode': { en: 'Everyday AI · low-code', fr: 'IA du quotidien · low-code' },
  'k.swarm': { en: 'Agent swarm', fr: 'Essaim d\'agents' },
  'k.platform': { en: 'Agentic platform', fr: 'Plateforme agentique' },
  'k.semantic': { en: 'Semantic graph', fr: 'Graphe sémantique' },
  'k.physical': { en: 'Physical AI', fr: 'IA physique' },
  'k.context': { en: 'Context', fr: 'Contexte' },
  'k.value': { en: 'Product value', fr: 'Valeur produit' },

  // ---- interface --------------------------------------------------------------------------------
  'ui.abstract': { en: 'The paragraph this slide echoes', fr: 'Le paragraphe auquel ce slide fait écho' },
  'ui.talks': { en: 'Echoes in today\'s talks', fr: 'Échos dans les sessions du jour' },
  'ui.today': { en: 'Today\'s talks', fr: 'Sessions du jour' },
  'ui.video': { en: '▶ video', fr: '▶ vidéo' },
  'ui.videoSoon': { en: 'video coming soon', fr: 'vidéo à venir' },
  'ui.sources': { en: 'Sources', fr: 'Sources' },
  'ui.concept': { en: 'Concept of the day', fr: 'Concept de la journée' },
  'ui.extracted': { en: 'EXTRACTED', fr: 'EXTRAIT' },
  'ui.inferred': { en: 'INFERRED', fr: 'INFÉRÉ' },
  'ui.fromAbstract': { en: 'In the keynote abstract', fr: 'Dans le résumé de la keynote' },
  'ui.fromRequest': { en: 'Added by the speaker for this slide', fr: 'Ajouté par le conférencier pour ce slide' },
  'ui.fromDay': { en: 'Concept of the day', fr: 'Concept de la journée' },
  'ui.about': { en: 'About this view', fr: 'À propos de cette vue' },
  'ui.hint': { en: '→ next · click a year, a vision or a keyword · I: about · A: abstract', fr: '→ suite · cliquer une année, une vision, un mot-clé · I : à propos · A : résumé' },
  'ui.nowebgl': { en: 'Static rendering (no WebGL)', fr: 'Rendu statique (sans WebGL)' },
  'ui.m3d': { en: '3D', fr: '3D' }, 'ui.m2d': { en: '2D', fr: '2D' }, 'ui.mar': { en: 'Assisted', fr: 'Assisté' },
  'ui.conv': { en: 'Convergence', fr: 'Convergence' }, 'ui.seg': { en: 'Two segments', fr: 'Deux segments' }
};

// ---- D12 · the walk (next / previous). One line to change the story. --------------------------
// Each vision also has a late-2025 state (small25, startup25, svc25, mfg25), reachable from the
// header at any time. To walk through them, insert them before their 2026 state.
window.USINE_SEQUENCE = ['y22', 'y25', 'y26', 'small26', 'startup26', 'svc26', 'svc27', 'mfg26', 'mfg27', 'mfg27b', 'mfg27c', 'y27', 'small27', 'brk', 'seg'];
