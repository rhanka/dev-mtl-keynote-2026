# Slide « connaissance » — décisions, interprétations, faits à confirmer, déroulé

Fichier livré : `dist/connaissance.html`. Tous les mots affichés sont dans `src/terms.js` ; chaque décision
ci-dessous porte l'identifiant utilisé dans ce fichier (K1…K10). Changer une formulation = changer la valeur de
`use` sur une ligne, puis `node tools/build.mjs`. Langue par défaut : français.

## 1. Décisions de formulation (à trancher par l'orateur)

| Id | Sujet | Retenu par défaut | Alternatives prêtes |
|---|---|---|---|
| K1 | Nom de l'organisation | `generic` : « un grand industriel » | `named` : « Airbus », en mention nue dans UN sous-titre (vue `bpmn`), jamais sur le BPMN, le nombre, les scénarios ni les robots |
| K2 | Mention permanente (chapitres 3 à 5) | « Illustration, pas le plan d'une entreprise » | « Expérience de pensée · données fictives » ; « Esquisse inspirationnelle · aucune entreprise réelle décrite » |
| K3 | Frise (en-tête) | ∞ · 2026 · Grande entreprise · 3 000 BPMN · Deux scénarios · Ontologie · Nouveaux rôles · ∞ | Le cycle · Un processus · Le graphe · Les humains · Connaissance · Architectes |
| K4 | Titre d'ouverture | « Le refactoring infini » | « L'ingénierie de la connaissance » ; « La boucle qui ne se ferme jamais » |
| K4 | Titre 2026 | « 2026 : une marche par capacité » | « 2026 : des à-coups d'accélération » |
| K4 | Titre grande entreprise | « Grande entreprise : l'inertie par désorganisation » | « Grande entreprise : on tient des positions » |
| K5 | Les deux boucles | « Connaissance » / « Processus » (+ « refactoring ») | « Ce que l'on sait » / « Production » ou « Comment on produit » |
| K5 | Le croisement | « Graphes de connaissance » | « Ontologie » |
| K6 | Marque sur les tâches | « délégable à un agent » / « décision humaine » | « tâche d'agent » / « reste humain » |
| K7 | Zones | « Zones de refactoring » (+ « progressif », numérotées 1-2-3) | « Zones candidates » |
| K8 | Scénario A | « A · Même production, moins de postes » + « hypothèse : la rentabilité d'abord » (décision de l'orateur du 23 nov. 2026 : aucun pourcentage écrit, les réductions se lisent sur les silhouettes ; « ÷10 » puis « −50 % / −30 % » retirés partout) | « A · Réduire l'effectif » + « hypothèse de scénario, pas une prévision » |
| K8 | Scénario B | « B · Même effectif, plus d'avions » + « hypothèse : démultiplier la production · à gérer : le changement » (partie en orange) + pastille « Favorisé » (EN « Preferred ») au-dessus du titre | « B · Garder les gens, démultiplier » + « hypothèse de scénario, pas une prévision » |
| K10 | Rôle 1 | « Architecte d'entreprise · ontologie » | « Architecte ontologie » ; « Architecte de la connaissance » |
| K10 | Rôle 2 | « Architecte d'entreprise · IA » | « Architecte IA » ; « Architecte de l'usine agentique » |
| K10 | Rôle 3 (métier, depuis le 24 nov. 2026, section 10) | « Lead Transfo IA » (EN « AI Transformation Lead ») | « Responsable de la transformation IA » (EN « Head of AI Transformation ») |
| K10 | Titre de la vue | « Trois nouveaux rôles » | « Deux architectes, un lead métier » ; « Deux nouveaux rôles » |

Choix de dessin déjà faits, à valider :
- Le signe ∞ sort de la ligne de fin de la slide « usine » (la ligne s'ouvre en deux boucles). Boucle gauche =
  connaissance, boucle droite = processus de production, point orange au croisement = graphes de connaissance.
- Toute la slide est une seule scène : le BPMN et les 3 000 processus sont DANS la boucle droite, l'ontologie
  DANS la boucle gauche, la frise 2026 au-dessus, les humains au-dessous. Revenir à l'infini = dézoomer.
- Orange = l'humain qui décide (tâche « Décider », les deux architectes) et ce qui est à décider (zones, inertie).
- Deux étapes, montrées des deux côtés à la fois (pastille « Étape 1 / 2 », « Étape 2 / 2 »).
  Code visuel (décisions de l'orateur du 23 nov. 2026) : silhouette orange avec une petite étoile = personne
  augmentée par un agent IA ; silhouette à l'encre, sans étoile = personne sans agent (tout le monde n'en a pas) ;
  silhouette en pointillés avec l'étoile cerclée (le pictogramme IA), sans forme pleine en croix, volontairement =
  poste supprimé, repris par un agent (A seulement), dessiné avec le même soin, sans effet comique.
  Parts d'agents, identiques en A et en B : environ 3 cols blancs sur 4 dès l'étape 1 ; 1 col bleu sur 2 à partir
  de l'étape 2 (la phase robotique), aucun col bleu à l'étape 1. Les personnes sans agent sont réparties dans la
  rangée (positions 3 et 6 des cols blancs, une sur deux des cols bleus), pas groupées à un bout.
  Étape 1 (`scen`, sans robots). A : 3 postes de cols blancs sur 10 supprimés, aucun poste de col bleu ; 5 des 7
  cols blancs restants ont un agent ; même production (4 avions). B : les 20 personnes restent, 8 cols blancs sur
  10 ont un agent ; production doublée à l'écran (8 avions).
  Étape 2 (`robots`) : des robots pilotés par des IA dans LES DEUX scénarios, même dessin et même nombre (6) de
  chaque côté. A : 2 postes de cols bleus sur 10 supprimés à leur tour (les cols blancs restent comme à l'étape
  1) ; 4 des 8 cols bleus restants ont un agent ; même production (4 avions). B : 12 avions, tout le monde gardé,
  5 cols bleus sur 10 ont un agent.
  Lecture retenue de la demande « −30 % cols blancs, sans réduction cols bleus à la première étape sans robots, et
  −20 % en étape 2 » : les réductions sont celles du scénario A (B garde l'effectif) ; le −20 % de l'étape 2 porte
  sur les cols bleus, puisque c'est l'arrivée des robots qui touche la ligne. Variante non retenue : −20 % de cols
  blancs en plus à l'étape 2 (cumul −50 %).
  Ces nombres d'icônes ne sont pas des statistiques ; aucun pourcentage n'est écrit sur la slide.
- Vue `field` : « 3 000 processus, analysés et renforcés avec l'IA » (décision de l'orateur : ils ne sont pas
  « générés par l'IA »). Entre le BPMN détaillé (`bpmn`, `bpmn2`) et la ruche (`field`, `zones`), le zoom est
  continu, dans les deux sens (2,4 s) : le BPMN rétrécit, les fiches voisines apparaissent autour de lui sous forme
  de petits BPMN tous différents (couloirs, tâches, étoiles d'agent, tâche de décision en orange), puis se
  resserrent en cellules de la ruche. Le processus montré est une fiche parmi 3 000.
- Cols blancs : cravate. Cols bleus : casque, jean, clé dynamométrique en main.
- BPMN fictif : « Traitement d'une non-conformité », 3 couloirs (Atelier, Qualité, Bureau d'études), 7 tâches,
  2 passerelles exclusives, événements de début et de fin. 5 tâches marquées délégables, 2 humaines.
- Ontologie : Avion · MSN, Sous-ensemble (remplace « Tronçon », décision de l'orateur du 23 nov. 2026),
  Assemblage, Pièce, Ordre de fabrication, Non-conformité, Fournisseur, Commande d'achat ; le fournisseur est
  relié à la pièce ET au sous-ensemble (il livre aussi des sous-ensembles préassemblés) ; applications PLM / ERP / MES ; données eBOM / mBOM / Ordres. Vocabulaire public uniquement :
  aucun dépôt, document ou compte Airbus ou client n'a été ouvert (ACLP-AM non consulté).

## 2. Les événements de 2026 (vue « 2026 »)

Règle appliquée : une date exacte, une source, un statut ; « après » n'est jamais écrit « à cause de » ; quand une
source attribue une cause, c'est dit comme une attribution de la source.

| Date | Événement | Statut de la source | Effet de marché |
|---|---|---|---|
| 30 janv. → 3-4 févr. 2026 | 11 plugins open source pour Claude Cowork dont un juridique ; chute des valeurs logicielles et de données (Thomson Reuters −16 %, LegalZoom ≈ −20 %) ; « SaaSpocalypse » attribué à Jeffrey Favuzza (Jefferies) ; 24 févr. : plugins connectés à Docusign, Salesforce, Intuit, rebond partiel | `verified` : The Batch, 27 févr. 2026. `secondary` : Morningstar, Axios (pages en 403) | `documenté` : la presse attribue la baisse aux plugins ; Morningstar conteste la réaction |
| 31 mars 2026 | M&A logiciel : « The SaaSpocalypse is accelerating M&A rather than slowing it down » (analyste PitchBook) ; T4 2025 : 83,7 Md$, 245 opérations | `verified` : Fortune Term Sheet. `secondary` : PitchBook (rachats de plateformes au plus bas depuis dix ans) | « M&A drastique » comme tendance générale : lecture de l'orateur ; les deux sources vont en sens différents |
| 8 avr. 2026 | Muse Spark, premier modèle de Meta Superintelligence Labs, poids fermés | `secondary` : Bloomberg, Fortune (résumés de recherche) ; date recoupée par Epoch (dossier B) | `documenté` (secondaire) : Meta +6,5 % en clôture. « Retour en force » et restructuration : lecture de l'orateur |
| 24 avr. 2026 | DeepSeek V4 Pro / Flash (3,48 $ et 0,28 $ par million de jetons en sortie) | `verified` : Fortune | `documenté`, faible : SMIC ≈ +10 %, MiniMax et Knowledge Atlas −9 % ; Fortune : effet probablement moindre que janvier 2025 |
| 6 mai et 4 juin 2026 | « Dreaming » chez Anthropic puis OpenAI ; origine : « sleep-time compute » de Letta (21 avr. 2025) | `verified · dossier de recherche` (B, section 6) | aucun trouvé |
| 8 sept. 2026 | Agent Muse (Meta) : continue à travailler après la fermeture de l'application | `verified` : Meta Newsroom | aucun trouvé |
| 30 sept. 2026 | Gemini 4 Argon (accès restreint ; diffusion répertoriée le 13 oct.) ; Carbon annoncé le 28 oct., répertorié le 10 nov. ; n°1 Arena texte à 1527 (page du 20 nov.) contre 1501 pour Gemini 3 Pro un an plus tôt | `verified` : InfoWorld, 1er oct. `secondary` : Axios. Dossier B pour Arena et Epoch | aucun trouvé ; les scores de lancement sont ceux de Google. « Explosion de performance » : formule de l'orateur |
| ≈ 24 oct. 2026 | Kimi K3.1 Pro, poids ouverts (Hugging Face le 2 nov.) | `verified · dossier de recherche` (Caixin, Hugging Face) | lecture de l'orateur : aucune source de restructuration |

Autres sorties à poids ouverts citées dans le panneau DeepSeek : Qwen3.5 (15 févr.), Mistral Large 4 (6 oct.).
Non affiché, disponible dans le dossier B : NVIDIA → Hugging Face (accord annoncé le 3 sept. 2026, non clos).

### « Agents dormants » : interprétations
1. **La plus probable** (cité juste après Muse) : des agents qui attendent en arrière-plan et se réveillent sur
   une échéance ou un événement. Meta Muse, 8 sept. 2026 : « Muse keeps working after people close the app ».
2. Agents « sleep-time » : la mémoire est consolidée pendant que l'agent est au repos (Letta 2025 ; « Dreaming »
   d'Anthropic, 6 mai 2026, et d'OpenAI, 4 juin 2026 ; Active Memory de Meta, 12 oct. 2026).
3. « Sleeper agents » au sens sûreté (Anthropic, 14 janv. 2024) : comportement caché réveillé par un
   déclencheur. Peu probable dans ce contexte.
Aucune source n'emploie « agents dormants ». La frise affiche « Agent Muse · agents « dormants » » (8 sept.) et
« Des agents qui « rêvent » » (6 mai) ; le panneau liste les trois lectures. **À confirmer par l'orateur.**

### Cherché et non trouvé
- Une source employant « agents dormants ».
- Une restructuration de marché mesurée après chaque sortie à poids ouverts.
- Un chiffre de M&A logiciel sur l'année 2026 complète.
- Une source disant que le développement « s'est stabilisé ».

## 3. Faits à confirmer avant la keynote
- K1 : garder « un grand industriel » ou passer à la mention nue.
- Le sens d'« agents dormants » (ci-dessus) ; si c'est la lecture 2, déplacer l'étiquette sur le 6 mai.
- Les chiffres boursiers du 3 févr. et du 8 avr. viennent de sources secondaires : ils ne sont que dans les
  panneaux, pas sur la scène.
- Les dates Gemini 4 : annonce (30 sept., 28 oct.) et diffusion répertoriée par Epoch (13 oct., 10 nov.) diffèrent.
- « 3 000 » et les nombres de silhouettes (A : 3 cols blancs sur 10 puis 2 cols bleus sur 10 en moins ; agents : environ 3 cols blancs sur 4, 1 col bleu sur 2) : nombres de l'illustration. « ÷10 », « −50 % » et « −30 % » n'apparaissent plus nulle part.
- Les opinions (stabilisation vue des startups, inertie par désorganisation, refactoring de l'industrie du
  logiciel) portent la pastille « Lecture de l'orateur ».

## 4. Déroulé avec minutage (parcours complet : 13 pas avant l'ajout de la vue `collab`, environ 8 min)

| Pas | Vue | Durée | Ce que dit l'orateur |
|---|---|---|---|
| 1 | `inf` | 0:30 | La ligne de l'usine s'ouvre en infini. La connaissance et son refactoring vont de pair avec le refactoring des processus qui produisent les produits. Au cœur : les graphes de connaissance. |
| 2 | `y26` | 1:15 | Nous métamorphosons notre cycle de production à une vitesse vertigineuse ; le développeur en a vécu un épisode accéléré cette année. Certains disent que ça s'est stabilisé : probablement en startup, elles-mêmes dans le cycle. Chaque capacité ajoutée = une marche (le juridique en février, les modèles à poids ouverts, Muse, Gemini 4…) ; les organisations suivent avec inertie. Cliquer une étiquette si une question vient. |
| 3 | `bpmn` | 0:45 | En grande entreprise le cycle est différent : inertie par désorganisation, on tient des positions. Ce que le refactoring infini peut vouloir dire : une IA pour accélérer la redocumentation des processus en BPMN. |
| 4 | `bpmn2` | 0:30 | Un cran plus loin : dans le BPMN, on identifie chaque tâche à déléguer à un agent. La décision reste humaine. |
| 5 | `field` | 0:30 | On dézoome (les BPMN voisins apparaissent, puis se resserrent en ruche) : 3 000 processus, analysés et renforcés avec l'IA, et à côté un graphe des relations entre processus et concepts. |
| 6 | `zones` | 0:30 | Le graphe fait apparaître des zones de refactoring progressif. |
| 7 | `people` | 0:20 | Sous les processus humains, on met les humains : cols blancs, cols bleus. |
| 8 | `scen` | 0:55 | Étape 1, deux scénarios avec la même technologie. Soit on fait la même production avec moins de postes, pour la rentabilité (dans le dessin : trois postes de cols blancs sur dix disparaissent, les cols bleus ne bougent pas) ; soit, et c'est le scénario favorisé, on garde tout le monde et on démultiplie la production d'avions. En orange, les personnes qui travaillent avec un agent IA : ce changement est à gérer. C'est inspirationnel : ce n'est le plan de personne. |
| 9 | `robots` | 0:30 | Étape 2, dans les deux scénarios : on ajoute, en plus des IA, des robots pilotés par des IA. À gauche, même production, et cette fois deux postes de cols bleus sur dix disparaissent ; à droite, encore plus d'avions avec tout le monde. Des deux côtés, tout le monde n'a pas d'agent : environ trois cols blancs sur quatre, un col bleu sur deux. |
| 10 | `onto` | 0:30 | On recentre sur le cœur : l'ontologie, les concepts du métier (avion, MSN, sous-ensemble, pièce, ordre de fabrication…). |
| 11 | `layers` | 0:30 | Elle relie le produit, les processus, les applications et les données. Prenez une aile : c'est un article dans le PLM, une commande dans l'ERP et un ordre de fabrication dans le MES (fil orange, jusqu'à la ligne d'assemblage final). |
| 12 | `roles` | 0:40 | Trois nouveaux rôles en grande entreprise : l'architecte d'entreprise ontologie (il conçoit les solutions qui extraient l'ontologie des documents et la font vivre), l'architecte d'entreprise IA (il conçoit l'usine agentique qui refactore les processus en continu) et, entre les deux, côté métier, le Lead Transfo IA (il décide quoi déléguer, et à qui). Pont vers le développement : l'ontologie des processus et des logiciels de l'entreprise. |
| 13 | `fin` | 0:25 | Retour à l'infini et à la question du résumé : l'ingénierie de la connaissance et de la délégation. Suivant = slide « décision ». |

### Versions courtes
- `?seq=short` (9 pas, environ 5 min) : `inf, y26, bpmn2, zones, scen, robots, layers, roles, fin`. On saute le
  premier BPMN, le premier plan des 3 000, l'arrivée des humains et le premier plan de l'ontologie.
- `?seq=mini` (6 pas, environ 3 min) : `inf, bpmn2, zones, scen, roles, fin`. Sans la frise 2026, sans robots.
- Tout autre ordre : `?seq=inf,scen,roles,fin`, ou le message `sequence` depuis le deck. La frise de l'en-tête
  garde tous les chapitres cliquables ; `E` ouvre les événements de 2026 même si la vue 2026 est sautée.
- La keynote fait 30 min pour cinq slides : le parcours complet prend plus du quart du temps. Recommandation :
  `short` par défaut le jour J si les quatre autres slides gardent leur durée.

## 5. Trame d'enchaînement
- Entrée : fond blanc, en-tête, une ligne d'encre (x 70 → 1850, y 600) = fin de « usine ». La ligne s'ouvre.
- Sortie : le signe seul, immobile (lemniscate a = 620, centre (960,600), encre 3,4 px, point orange r = 9 px au
  croisement) = première image de « décision » (convenu avec son agent : le point devient le point de décision).

## 6. Vue `layers` : le produit et son fil rouge (option C, 23 nov. 2026)

Décision de l'orateur du 23 nov. 2026, après le brainstorm `brainstorm-produit/proposition.md` (options A, B, C) : « je préfère
cette vue […] attention, on est plutôt sur Produits Processus Applications Données ». Puis, sur la première maquette :
« ça manque de lien dans cette vue […] l'ontologie devrait être plus grande ; en bas moins de postes […] mets-en 3 : tu as la
Pré-FAL, la FAL » et « évite de faire trop compliqué ».

Ce qui est à l'écran :
- Titre : « Produits · Processus · Applications · Données » (EN « Products · Processes · Applications · Data ») ; sous-titre
  inchangé, « L'ontologie les relie ».
- En haut, un avion vu de dessus, dessiné au trait par le moteur de la slide à partir des points de
  `brainstorm-produit/silhouette.svg` (proportions tirées de dimensions publiées, voir `brainstorm-produit/model-simple.md`).
  Avion générique : aucun nom de programme, de constructeur ou de fournisseur, aucune livrée. L'aile est en orange, étiquette
  « Aile » (EN « Wing »).
- Au centre, l'ontologie, agrandie (échelle 1,05 contre 0,6 ; environ 1,35 fois plus grande à l'écran). Tous les
  liens d'avant sont gardés (processus → concepts, concepts → PLM / ERP, concepts → eBOM / mBOM). Deux liens ajoutés à
  l'encre : l'avion ↔ le concept « Avion · MSN », le concept « Fournisseur » ↔ le bloc fournisseur de la chaîne.
- Un seul fil orange en pointillés : l'aile → le concept « Sous-ensemble » (cerclé d'orange) → PLM (« article eBOM ») → ERP
  (« commande ») → MES (« ordre de fab. »), et du même concept vers le bloc d'assemblage final.
- En bas, la chaîne en trois blocs, précédée d'un bloc « Fournisseur » : « Pré-assemblage » (pré-FAL), « Assemblage final »
  (FAL · jonction de l'aile, en orange), « Essais et livraison ».
- Tout tient dans la boucle gauche du signe ∞ (retour de l'orateur du 23 nov. 2026 : « ça tient plus dans la boucle ») : dans
  cette vue le signe est étiré (`LSIGN` dans `src/scene.js`), son croisement sort de la scène à droite, aucun trait de la
  boucle ne croise un élément ou une étiquette, et la boucle reste à pleine encre. L'avion est plus petit (190 px d'envergure
  à 1920 px), les applications et les données sont rapprochées, la chaîne remontée.
- Les 110 px du bas de la scène (à 1920 × 1080) restent sans contenu : le bouton « ▶ Lancer la présentation » du deck ne
  couvre aucune étiquette.
- Quatre titres de section, comme les quatre mots du titre : « Produit » (EN « Product ») à côté de l'avion (demande de
  l'orateur du 23 nov. 2026 : « faut mettre Produit sur l'avion »), « Processus », « Applications », « Données ».
- Étiquettes ajoutées : 9 (Produit, Aile, trois sur le fil, Fournisseur, trois blocs). La proposition en prévoyait 5 ; les trois
  blocs nommés demandés ensuite en ajoutent trois.
- Les vues `onto` et `roles` ne changent pas ; la caméra de `layers` passe de 740 à 960 unités de large. Le fil orange fait un léger coude entre le concept et le PLM pour passer au large du concept voisin.

Sources de la chaîne en trois blocs (ouvertes le 23 nov. 2026 ; elles concernent un programme réel, qui n'est pas nommé à l'écran) :

| Bloc | Ce que dit la source | Source | Statut |
|---|---|---|---|
| Pré-assemblage (pré-FAL) | zone de pré-assemblage de 125 000 pi² ; « the preparation of aircraft fuselage sections will be concentrated in one location » | communiqué du constructeur (CNW Telbec), 29 mars 2022, newswire.ca ; Aviation Week, 14 nov. 2022 (ligne cadencée en U, tronçons équipés envoyés ensuite aux lignes d'assemblage final) | `verified` (communiqué) ; `secondary` (Aviation Week, lu par extraits de recherche) |
| Assemblage final (FAL) | « five primary assembly stations where major airframe component assemblies come together » | Made in Alabama (département du Commerce de l'Alabama), 19 mai 2020 | `verified` |
| Essais et livraison | « supporting flight testing, the final assembly line (FAL) and the customer line » ; « a new pre-final assembly line (Pre-FAL), a new Delivery Centre » | communiqué du constructeur, 28 oct. 2026 | `verified` |

Liens : https://www.newswire.ca/news-releases/airbus-canada-a220-site-in-mirabel-expands-with-the-addition-of-a-125-000-ft2-sub-assembly-area-824627965.html ·
https://aviationweek.com/special-topics/crossover-narrowbody-jets/airbus-prepares-much-higher-a220-rates-new-versions ·
https://www.madeinalabama.com/2020/05/airbus-launches-a220-production-on-new-alabama-assembly-line/ ·
https://www.airbus.com/en/newsroom/press-releases/2026-10-airbus-marks-mirabel-sites-25th-year-with-investments-in-expansion-and-future-talent

À confirmer par l'orateur :
- **La jonction de l'aile sur la ligne d'assemblage final.** Aucune source ouverte ne le dit mot pour mot. C'est déduit de
  deux sources : la pré-FAL prépare les tronçons de fuselage (2022) ; les grands ensembles de la cellule se rejoignent sur
  la ligne d'assemblage final (2020). Statut : `unverified` (déduction). Si l'aile est jointe ailleurs, changer `CJOIN`
  dans `src/scene.js` (0 = pré-assemblage, 1 = assemblage final, 2 = essais et livraison) et le terme `o.st2.s`.
- Peinture et vol d'essai de production : non affichés ; l'ordre exact des postes entre la jonction et la livraison n'a pas
  de source ouverte (voir `brainstorm-produit/model-simple.md`, « Limits »).
- « article eBOM » pour l'aile vue par le PLM, « commande » pour l'ERP, « ordre de fab. » pour le MES : vocabulaire générique.
- Le troisième bloc regroupe essais et livraison ; la source de 2026 cite aussi une « customer line ».

Narration (`presenter/script.json`, chapitre `connaissance/layers`) : « Et c'est elle qui relie le produit, les processus, les
applications et les données. Prenez une aile : c'est un article dans le PLM, une commande dans l'ERP et un ordre de
fabrication dans le MES. » ; la suite du chapitre ne change pas.

## 7. Vue `collab` : les cols blancs, chacun avec son agent (proposition, 24 nov. 2026)

Demande de l'orateur (24 nov. 2026) : entre `robots` et `onto`, revenir à la version sans robots et montrer le travail
collaboratif des cols blancs, dans la boucle droite, sous les processus. Statut : `draft`, à valider par l'orateur.
Le détail, la correspondance concept → élément affiché → source et les limites sont dans
`brainstorm-whitecollar/proposition.md`.

- **K11 · mots de la vue** (`t.collab`, `s.collab`, `w.*` dans `src/terms.js`). Titre retenu : « Collaborer, chacun avec son
  agent » ; option b : « Entre humains, avec leurs agents ». Politique : « Politique d'entreprise : à écrire » ; option b :
  « Politique d'entreprise ».
- Même processus fictif que K6, réduit à deux couloirs (Qualité, Bureau d'études) et quatre tâches ; les mots sont ceux de K6.
- Application retenue : le MES, parce que la dernière tâche du processus est « Mettre à jour l'OF ».
- h2a est dit par l'orateur (narration) et écrit dans le panneau « à propos de cette vue » ; il n'est pas sur le dessin.
- La vue est rangée dans l'entrée d'en-tête « Deux scénarios » de la slide (huit entrées, touches 1 à 8) ; dans le deck elle a
  son propre onglet, « Collaboration ».
- Narration : `presenter/script.json`, chapitre `connaissance/collab` (huit phrases, FR et EN) ; pas encore de prise de voix.
- Le parcours complet passe de 13 à 14 pas ; les parcours courts (`short`, `mini`) ne changent pas.

À confirmer par l'orateur : les six questions ouvertes à la fin de `brainstorm-whitecollar/proposition.md`.

## 8. Scénarios : A rarement retenu, B généralement favorisé, la robotique dans B seulement (24 nov. 2026)

Demande de l'orateur (24 nov. 2026, sur la vue `robots`) : « le scénario [A] sera rarement favorisé, mais on favorisera
généralement le scénario B (utiliser l'IA pour la croissance). Et ne focaliser sur la robotique que sur le scénario B,
c'est-à-dire qu'on focalise dessus (on met le scénario au centre) avant de passer à l'ère robotique. »

Séquence qui en résulte (cinq pas, une seule caméra pour les trois premiers) :

| Pas | Vue | Ce qui est montré |
|---|---|---|
| 1 | `scen` | A et B côte à côte ; A porte « Rarement retenu », B « Généralement favorisé » |
| 2 | `scenb` (nouvelle) | A s'efface, B glisse au centre, sans robots |
| 3 | `robots` | les robots pilotés par des IA arrivent dans B seulement ; un col bleu sur deux a un agent |
| 4 | `collab` (nouvelle, section 7) | retour à B sans robots, côté cols blancs, dans la boucle droite |
| 5 | `onto` | inchangée |

- Les mots disent « rarement » et « généralement », jamais que B est la seule voie (`p.rare`, `p.fav`, `t.scenb`, `s.scenb`).
  Option b de `p.fav` : « Favorisé » seul.
- L'étape 2 du scénario A (deux postes de cols bleus supprimés, robots dans A) n'est plus dessinée ni dite.
- Narration modifiée : `connaissance/scen` et `connaissance/robots` ; nouvelle : `connaissance/scenb`. Les prises de voix
  de `scen` et `robots` datent de l'ancien texte : le script porte `retake: true` sur ces deux chapitres et le build les
  laisse sans son jusqu'à une nouvelle prise.
- Mode 3D : `scen` et `robots` gardent leur scène (dans `robots`, seul B est montré, à sa place de droite) ; `scenb` et
  `collab` s'affichent sur le mur, comme les vues sans scène.

## 9. Vues `layers` et `roles`, marque humaine de « Décider » (24 nov. 2026)

Trois demandes de l'orateur (24 nov. 2026) :

- **`layers`** : « l'ontologie en orange devrait être plutôt probablement au milieu et en plus gros sur le graphe de
  l'ontologie elle-même ». Le mot « Ontologie » passe du haut de la vue au milieu du graphe, juste à droite du concept
  central, en 46 px, avec un halo de papier à la place d'un fond (les arêtes restent entières). Les autres titres ne changent pas.
- **`roles`** : « garder les applications produits [...] en laissant juste un diagramme pour chaque (un BPMN, une application,
  une donnée, un avion) sans mettre le titre produit etc. ». Autour du graphe, dans la boucle gauche : un pictogramme de
  processus, une fenêtre d'application, un cylindre de données et l'avion, chacun relié à un concept par un trait en
  pointillés, sans aucun mot. Pendant la transition depuis `layers`, ces quatre dessins glissent à leur place ; les autres
  pictogrammes, la chaîne, le fil orange et les titres s'effacent. La boucle droite et les deux architectes ne changent pas.
  Le mot « Ontologie » de `roles` reste au-dessus du graphe (décalé de 23 unités vers la gauche pour laisser l'avion à sa droite) :
  à cette échelle, posé sur le graphe, il couvrirait plus de la moitié de ses arêtes.
- **`collab`** : la marque humaine de « Décider » est dessinée devant le cadre orange, avec son fond de papier opaque. Même
  correction dans `bpmn2`, qui porte la même marque.

Narration inchangée.

## 10. Vue `roles` : deux architectes et un lead métier (24 nov. 2026)

Demande de l'orateur (24 nov. 2026) : « "ça tombe bien c'est mon métier". Retire, c'est pas mon genre. Ensuite, l'architecte
d'entreprise sur l'ontologie ne transforme pas les documents en ontologie, il conçoit les solutions permettant d'extraire
l'ontologie des documents et de gérer leur cycle de vie. [...] Il faudrait aussi mettre un rôle de lead business (IA, Data)
qui apparaissent en 2026 [...] un truc permettant de faire un lien avec le développement ». Deux scénarios lui ont été
proposés ; il a retenu le scénario A.

Décisions :

- **Trois rôles** : les deux architectes d'entreprise restent en orange dans la boucle droite, à leur place. Un troisième
  rôle, côté métier, est debout au-dessus du croisement de la boucle : « Lead Transfo IA », « décide quoi déléguer, et à
  qui ». Il est à l'encre (pas en orange) pour que « deux architectes » se lise d'un coup d'œil ; un losange de décision
  (le même signe que dans les BPMN) à sa main, une flèche en pointillés vers le point du croisement. Le croisement est
  l'endroit où la connaissance devient délégation : c'est la décision métier, reprise par la vue `fin` (« savoir décider »).
- **Titre** : « Trois nouveaux rôles » (variantes : « Deux architectes, un lead métier », « Deux nouveaux rôles »). L'entrée
  de la frise reste « Nouveaux rôles ».
- **Architecte d'entreprise · ontologie** : « conçoit l'extraction de l'ontologie et son cycle de vie » (à l'écran) ;
  narration : « il conçoit les solutions qui extraient l'ontologie des documents et la font vivre ». L'ancienne ligne
  (« transforme les documents non structurés en graphe ») est retirée de l'écran, de la notice et de la narration.
- **Architecte d'entreprise · IA** : « conçoit l'usine agentique qui refactore les processus en continu ».
- Les deux lignes longues passent sur deux lignes équilibrées dans leur cartouche (elles ne tenaient plus côte à côte), remontés à y = 902 pour dégager le bouton du présentateur en bas de scène.
- **Narration** (`connaissance/roles`, 25 min et 11 min) : « Ça tombe bien, c'est mon métier » est retiré. À la place, un
  pont vers le développement : « La même démarche arrive dans le développement : l'ontologie des processus et des
  logiciels de l'entreprise. » Le chapitre porte `retake: true` : la prise de voix date de l'ancien texte.
- Le graphe de l'ontologie, ses quatre pictogrammes, les deux architectes et l'usine ne bougent pas. Position du lead dans
  le monde de la slide : pieds en (960, 548), tête vers (960, 420) ; cartouche au centre de la scène (960, 272).

Veille du 24 nov. 2026 (ce qui appuie les intitulés ; « lu » = page ouverte, « résultat » = vu dans les résultats de
recherche seulement) :

| Rôle | Côté | Diffusion | Source |
|---|---|---|---|
| Chief AI Officer | métier | établi | IBM Institute for Business Value, communiqué du 4 mai 2026 : 76 % des organisations sondées en 2026, 26 % en 2025 (2 000 dirigeants ; chiffre déclaratif, non recoupé) — lu : https://www.aap.com.au/aapreleases/cision20260504ae49325/ |
| Chief Data & AI Officer | métier | établi | CDO Magazine, 5 août 2026 (nomination dans l'aéronautique) — lu : https://www.cdomagazine.tech/leadership-moves/ge-aerospace-appoints-anton-groom-chief-data-ai-officer |
| Head / Lead of AI Transformation | métier | émergent | offres d'emploi de 2026 (gestion d'actifs, banque, conseil) — résultat ; aucun comptage agrégé trouvé |
| Director / Manager of Ontology | tech | rare à émergent | billet du 29 oct. 2026 qui cite des offres et IT Jobs Watch (43 annonces au Royaume-Uni en six mois, 24 en 2025, 17 en 2024) — lu : https://amitkoth.com/director-of-ontology/ |
| Ontology engineer / architect | tech | émergent | offres de 2026 — résultat |
| Knowledge engineering | tech | discipline établie | KPMG, 2026 — lu : https://kpmg.com/us/en/articles/2026/knowledge-engineering.html |
| Agentic AI architect | tech | émergent | offres de 2026 — résultat |
| Architecte d'entreprise, rôle redéfini | tech | établi | Forrester, 25 août 2025 — lu : https://www.forrester.com/blogs/the-future-of-the-enterprise-architects-job/ ; CIO.com, 3 déc. 2025 — lu : https://www.cio.com/article/4096695/agentic-ais-rise-is-making-the-enterprise-architect-role-more-fluid.html |
| Ontologie du cycle de développement | tech | pratique émergente | arXiv 2610.32851, 26 oct. 2026 (ontologie au niveau des artefacts logiciels, 241 dépôts) — lu : https://chatpaper.com/paper/367017 |

À savoir avant de le dire sur scène :

- « Data & Ontology Officer » : aucune occurrence trouvée. Non retenu à l'écran.
- « Architecte SDLC ontologie » : la pratique est documentée, le titre de poste ne l'est pas (aucune offre trouvée). La
  phrase de pont parle donc d'une démarche, pas d'un titre.
- Le scénario B (quatre rôles, deux métier et deux tech) n'est pas retenu : une douzaine de blocs de texte autour de la boucle.
