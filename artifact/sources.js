// Source registry rendered into #sources-body. status: fact | secondary | gap | no
(function () {
  'use strict';
  var GROUPS = [
    { title: 'Tes demandes précises (ingrédients 1 à 11)', rows: [
      ['« Look what I can do » (vidéo virale Fable 5.2)', 'Clip exact non identifié. Le plus proche : « Run It! (One More Prompt) — Claude Fable 5.2 », aditazzz, YouTube, 11 nov. 2026, 6 775 vues (pas virale). Démos réellement virales : Riley Brown « The Edge » (9 nov.), @imjustnewatai (876 K vues).', 'Recherche B, 21 nov. 2026', 'https://www.youtube.com/watch?v=Lq05czpkKKE', 'no', 'Donne le lien ou le compte : sans lui, ne cite aucun nombre de vues.'],
      ['Ton article sur le management et la CLI', '27 févr. 2026 (pas janvier). « CLIs de code et Chat : trace éphémère d\'une neurodivergence sociale numérique ». Citation : « L\'IA est neurodivergente, et renforce nos neurodivergences. »', 'sent-tech.ca', 'https://www.sent-tech.ca/blog/neurodivergent-society/', 'fact', 'Corriger la date et la formulation.'],
      ['Post « bot sitting » d\'Antoine Carrière', 'Non trouvé (LinkedIn bloque la lecture automatique ; plusieurs homonymes). Le terme vient de Glean.', '—', '', 'no', 'Donne l\'URL ou une capture, et son titre actuel.'],
      ['Botsitting', '6,4 h/semaine = 37 % du temps IA ; 69 % admettent livrer du travail IA non vérifié (« botshitting »). n = 6 000, déc. 2025 – janv. 2026.', 'Glean Work AI Index 2026 ; HBR, 5 août 2026', 'https://www.glean.com/work-ai-institute/reports/work-ai-index', 'fact', 'Glean vend un outil : le dire.'],
      ['Graphe et llm-wiki', 'Karpathy, « LLM Knowledge Bases » (2 avr. 2026) puis gist « LLM Wiki » (4 avr. 2026, plus de 5 000 étoiles) : « Obsidian is the IDE; the LLM is the programmer; the wiki is the codebase. »', 'X / GitHub gist', 'https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f', 'fact', ''],
      ['Mémoires « dormantes »', 'Le terme n\'existe dans aucune source : on parle de sleep-time compute (Letta, avr. 2025) et de « dreaming » (Anthropic, 6 mai 2026 ; OpenAI, 4 juin 2026). Meta Muse : Active Memory, 6 nov. 2026 (76 % → 90 %, mesure interne). Anthropic : 13 % → 48 % après 128 sessions (mesure interne).', 'Letta ; Anthropic ; OpenAI ; Meta', 'https://www.anthropic.com/engineering/components-of-agent-memory', 'fact', 'Chiffres d\'éditeurs, internes.'],
      ['Nombre de modèles sortis depuis la dernière édition', '118 modèles « notables » (Epoch AI) entre le 21 nov. 2025 et le 21 nov. 2026, contre 110 l\'année d\'avant. Hugging Face : 2 245 955 → 3 256 813 modèles publics (+45 %).', 'Epoch AI (CSV) ; compteur Hugging Face', 'https://epoch.ai/data/notable_ai_models.csv', 'fact', 'Les +1 M de Hugging Face sont surtout des variantes et des quantisations.'],
      ['« QI » des IA à un an', 'Test hors ligne non publié (TrackingAI) : meilleur 126,5 → 136, moyenne 97 → 124. Test public Mensa Norway : 143,5 → 148, plusieurs 151 (plafond de la formule).', 'TrackingAI.org, journaux bruts', 'https://www.trackingai.org/', 'secondary', 'Ce n\'est pas un QI humain ; le test public donne environ 14 points de plus (contamination probable).'],
      ['Capacités, indices rigoureux', 'METR : ~5 h (Opus 4.5) → ~40 h (GPT-6 Astra, Opus 5.5), doublement ~3,6 mois. ARC-AGI-2 : 45 % → 96 %. ARC-AGI-3 : < 0,4 % au lancement (mars 2026) → 81 % (Fable 5.2). HLE : 37,5 % → ~74 %. ECI : 153 → 173.', 'METR (20 nov. 2026) ; ARC Prize ; Epoch', 'https://metr.org/blog/2026-11-20-q4-2026-capability-update/', 'fact', 'METR : au-delà de 16 h, la mesure est fragile.'],
      ['Hugging Face racheté', 'NVIDIA a annoncé l\'acquisition le 3 sept. 2026 pour 12,93 G$. Pas conclue : clôture visée au 1er semestre 2027, examen antitrust en cours.', 'NVIDIA blog ; TechCrunch ; CNBC', 'https://blogs.nvidia.com/blog/nvidia-to-acquire-hugging-face/', 'fact', 'Écrire « a annoncé l\'acquisition », pas « a racheté ».'],
      ['Fable 5.2 et la 3D après Kimi', 'Kimi K3.1 Pro (~24 oct.) et Kimi 3D Make (30 oct. 2026), puis Claude Fable 5.2 (9 nov. 2026). Les deux font la 3D via du code d\'outils (Blender, CAO, three.js). Robotique simulée Fable : 27,6 % → 64,9 %.', 'Caixin ; Kimi ; Anthropic', 'https://www.anthropic.com/claude/fable', 'fact', 'Chronologie établie ; aucune source ne dit qu\'Anthropic a suivi Kimi.'],
      ['Objets 3D de ton catalogue', 'Aucun fichier .glb / .gltf ni dépendance three.js trouvé dans tes dépôts locaux.', 'Recherche locale', '', 'gap', 'Indique le catalogue et l\'objet.'],
      ['Usine virtuelle et matériel', 'IFR : 603 000 robots installés en 2025 (59 % en Chine), 5 millions en service. BMW : vérifications de collision 4 semaines → 3 jours. Figure : 1 robot/heure au BotQ. Tesla Optimus en « early ramp », aucun volume publié.', 'IFR World Robotics 2026 ; BMW ; Tesla Q3 2026', 'https://ifr.org/news/five-million-robots-now-operate-in-factories-globally/', 'fact', ''],
    ]},
    { title: 'Cabinets, laboratoires et grandes enquêtes', rows: [
      ['Ressenti contre mesure', 'METR 2025 : 19 % plus lents avec l\'IA (IC 95 % +2 à +39 %), en croyant être 20 % plus rapides. ECR, 16 devs, 246 tâches. Suivi févr. 2026 : effet probablement inversé, données jugées peu fiables par METR.', 'METR, 10 juill. 2025', 'https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/', 'fact', ''],
      ['Diriger des agents', 'Temps des ingénieurs à diriger des agents : 4 % → 23 % (34 % attendus) ; temps à coder 34 % → 16 %.', 'Bain Technology Report 2026, 29 sept. 2026 (n = 155)', 'https://www.bain.com/insights/the-half-finished-redesign-how-ai-reshapes-software-organizations-technology-report-2026/', 'fact', ''],
      ['Le goulot s\'est déplacé', '« The bottleneck has moved from writing code to trusting it. » 6 % seulement envisagent un développement entièrement autonome ; 41 % visent une supervision graduée par le risque.', 'Bain, 29 sept. 2026 (n = 293)', 'https://www.bain.com/insights/the-missing-architecture-for-agentic-software-development-technology-report-2026/', 'fact', ''],
      ['« Agent boss »', '47 % passent plus de temps à diriger l\'IA qu\'à faire le travail ; 30 % ont des agents intégrés (13 % un an avant).', 'BCG AI at Work 2026, 3 juin 2026 (n = 11 749)', 'https://www.bcg.com/publications/2026/ai-at-work-why-strategy-matters-more-than-tools', 'fact', ''],
      ['Déployer contre gouverner', '71 % comptent déployer des agents d\'ici 12 mois ; 21 % ont la gouvernance. Prédiction : 40 % des entreprises rétrograderont ou retireront leurs agents autonomes d\'ici 2027.', 'Gartner, 9 nov. 2026 (n > 2 000) et 26 mai 2026', 'https://www.gartner.com/en/newsroom/press-releases/2026-11-09-gartner-says-aligning-artificial-intelligence-value-risk-and-safety-is-now-the-top-challenge-for-chief-information-officers', 'fact', 'Lu sur un miroir Gartner (le site principal renvoie 403).'],
      ['Projets agentiques annulés', 'Plus de 40 % des projets d\'IA agentique annulés d\'ici fin 2027.', 'Gartner, juin 2025', 'https://www.gartner.com/en/newsroom', 'fact', 'Prédiction, pas mesure.'],
      ['Productivité contre résultat', '80 % se disent plus productifs ; 37 % voient un effet sur l\'EBIT ; 32 % ont renoncé à acheter un logiciel parce qu\'ils pouvaient le construire avec des agents.', 'McKinsey, State of AI 2026, août 2026 (n = 1 719)', 'https://www.mckinsey.com/capabilities/quantumblack/our-insights/the-state-of-ai', 'secondary', 'mckinsey.com ne s\'est pas chargé : ouvrir le PDF avant de l\'afficher.'],
      ['Usine d\'agents chez McKinsey', '2 à 5 humains pour superviser une « agent factory » de 50 à 100 agents.', 'McKinsey, The agentic organization, sept. 2025', 'https://www.mckinsey.com/capabilities/people-and-organization/our-insights/the-agentic-organization-contours-of-the-next-paradigm-for-the-ai-era', 'secondary', 'Affirmation de vision, pas de jeu de données.'],
      ['Agents dans GitHub', 'Les agents ont ouvert plus de 40 % des PR en sept. 2026, contre 17 % en mars.', 'GitHub Octoverse 2026, 28 oct. 2026', 'https://github.blog/news-insights/octoverse/octoverse-commits-pushes-reach-new-highs-in-2026-as-developers-build-with-agents/', 'fact', 'Télémétrie de l\'éditeur.'],
      ['Débit contre livraison', 'Tâches livrées +33,7 %, temps de revue ×5, incidents par PR +243 %, déploiements par semaine −11,7 %.', 'Faros AI Engineering Report 2026 (22 000 devs)', 'https://www.faros.ai/research/ai-acceleration-whiplash', 'fact', 'Faros vend un outil : le dire.'],
      ['Agents en laisse courte', '66 % des utilisateurs d\'IA passent par des agents de code ; 63 % ne les laissent presque jamais en pilote automatique.', 'Stack Overflow Developer Survey 2026 ; sondage avril 2026', 'https://survey.stackoverflow.co/', 'fact', ''],
      ['Agents en production', '68 % des agents font au plus 10 étapes avant une intervention humaine ; le jugement humain domine l\'évaluation (74 %).', 'Pan et al., Measuring Agents in Production, arXiv 2512.04123 (306 praticiens)', 'https://arxiv.org/abs/2512.04123', 'fact', ''],
      ['Autonomie observée', 'Auto-approbation complète : ~20 % des sessions (nouveaux) → plus de 40 % (après 750 sessions) ; « being in a position to intervene when it matters ».', 'Anthropic, Measuring AI agent autonomy in practice, 18 févr. 2026', 'https://www.anthropic.com/research/measuring-agent-autonomy', 'fact', ''],
      ['« 95 % des pilotes sans retour »', 'MIT NANDA, The GenAI Divide (2025).', 'MIT NANDA', '', 'secondary', 'Méthode critiquée, pas de suivi en 2026 : à éviter sur scène.'],
    ]},
    { title: 'Métaphore d\'usine, curseur humain / agents', rows: [
      ['Dark factory', 'Niveau 5 : « a place where humans are neither needed nor welcome. »', 'Dan Shapiro, The Five Levels, 23 janv. 2026', 'https://www.danshapiro.com/blog/2026/01/the-five-levels-from-spicy-autocomplete-to-the-software-factory/', 'fact', ''],
      ['Software factory StrongDM', '« Code must not be reviewed by humans » ; 1 000 $ de jetons par jour et par ingénieur.', 'Simon Willison, 7 févr. 2026', 'https://simonwillison.net/2026/Feb/7/software-factory/', 'fact', ''],
      ['Jidoka', '« Automation with a human touch » : la machine détecte l\'anomalie, s\'arrête et l\'andon appelle l\'humain.', 'Toyota, Toyota Production System', 'https://global.toyota/en/company/vision-and-philosophy/production-system/', 'fact', ''],
      ['Niveaux d\'autonomie', 'Cinq rôles de l\'humain : opérateur, collaborateur, consultant, approbateur, observateur ; « certificats d\'autonomie ».', 'Knight Institute / UW, 2025 (arXiv 2506.12469)', 'https://knightcolumbia.org/content/levels-of-autonomy-for-ai-agents-1', 'fact', ''],
      ['AI Act, article 14', 'Supervision humaine des systèmes à haut risque, dont un bouton « stop ». Obligations annexe III reportées au 2 déc. 2027.', 'Règlement (UE) 2024/1689 ; Omnibus 2026', 'https://artificialintelligenceact.eu/article/14/', 'fact', ''],
      ['Ironies de l\'automatisation', '« The more advanced a control system is, so the more crucial may be the contribution of the human operator. »', 'L. Bainbridge, Automatica 19(6), 1983', 'https://doi.org/10.1016/0005-1098(83)90046-8', 'fact', ''],
      ['Curseur d\'autonomie', 'Le « autonomy slider » comme cadre récurrent.', 'A. Karpathy, Software Is Changing (Again), YC, juin 2025', 'https://www.youtube.com/watch?v=LCEmiRjPEtQ', 'fact', 'Citer Karpathy comme origine du curseur.'],
      ['Essaims d\'agents', 'Kimi K2.5 : jusqu\'à 100 sous-agents, 1 500 étapes coordonnées, jusqu\'à 4,5× plus rapide.', 'Moonshot, blog Kimi K2.5', 'https://www.kimi.com/blog/kimi-k2-5.html', 'fact', ''],
      ['Quorum des abeilles', 'Les éclaireuses explorent ; la décision se prend par quorum sur un site.', 'T. Seeley, Honeybee Democracy, Princeton UP, 2010', '', 'gap', 'Seuil chiffré du quorum non vérifié : ne pas afficher de nombre.'],
    ]},
  ];
  var LABEL = { fact: ['FAIT', 'kd-status--fact'], secondary: ['secondaire', 'kd-status--gap'], gap: ['source-gap', 'kd-status--gap'], no: ['not found', 'kd-status--no'] };
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function render() {
    var host = document.getElementById('sources-body');
    if (!host) return;
    GROUPS.forEach(function (g, gi) {
      var d = el('details', 'kd-details');
      if (gi === 0) d.open = true;
      d.appendChild(el('summary', null, g.title + ' (' + g.rows.length + ')'));
      var wrap = el('div', 'kd-table-wrap');
      var t = el('table', 'kd-table');
      var th = el('thead'); var hr = el('tr');
      ['Sujet', 'Ce qu\'on peut dire', 'Source', 'Statut', 'Réserve'].forEach(function (h) { hr.appendChild(el('th', null, h)); });
      th.appendChild(hr); t.appendChild(th);
      var tb = el('tbody');
      g.rows.forEach(function (r) {
        var tr = el('tr');
        tr.appendChild(el('td', null, r[0]));
        tr.appendChild(el('td', null, r[1]));
        var sc = el('td');
        if (r[3]) { var a = el('a', null, r[2]); a.href = r[3]; a.rel = 'noopener noreferrer'; a.target = '_blank'; sc.appendChild(a); } else sc.textContent = r[2];
        tr.appendChild(sc);
        var st = el('td'); var lab = LABEL[r[4]]; st.appendChild(el('span', 'kd-status ' + lab[1], lab[0])); tr.appendChild(st);
        tr.appendChild(el('td', null, r[5] || '—'));
        tb.appendChild(tr);
      });
      t.appendChild(tb); wrap.appendChild(t); d.appendChild(wrap); host.appendChild(d);
    });
    host.appendChild(el('p', 'kd-muted', 'Dossiers de recherche complets (anglais) : research/A-stats-cabinets.md, B-landscape-2026.md, C-graph-factory-people.md, D-formats.md dans ~/src/dev-mtl. Les comptages Epoch, Hugging Face, TrackingAI et METR ont été recalculés depuis les fichiers de données primaires.'));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render); else render();
})();
