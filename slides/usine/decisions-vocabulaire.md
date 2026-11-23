# Slide « usine » — décisions de vocabulaire

Tous les mots affichés sont dans `src/terms.js`. Chaque terme discutable y porte ses options ; changer d'option = changer la valeur de `use` sur une ligne, puis `node tools/build.mjs`. Les identifiants D1…D12 sont les mêmes ici et dans le fichier.

Format de chaque décision : options (avec leur conséquence), recommandation, objection la plus forte, endroits où le terme apparaît.

## D1 — Nom des quatre moments (en-tête)

Clés : `nav.22`, `nav.25`, `nav.26`, `nav.27`.

| Option | Affichage | Conséquence |
|---|---|---|
| a (en place) | 2022 · Late 2025 · Late 2026 · 2027 | Reprend la demande mot pour mot ; neutre ; se lit comme une frise. |
| b | Before ChatGPT · Copilots · Today · Tomorrow | Raconte une histoire sans dates ; « Today » vieillit mal sur YouTube. |
| c | By hand · Last edition · Agents · 2027+ | Ancre 2025 dans la mémoire de la salle (/dev/mtl 2025) ; mélange dates et étiquettes. |

Recommandation : **a**. Objection : quatre dates n'annoncent pas ce qui change ; la réponse est le titre de chaque vue (D9), qui porte le sens.
Apparaît : en-tête, touches 1 à 4, message d'état envoyé à l'hôte.

## D2 — « Usine agentique »

Clé : `factory`.

| Option | Affichage | Conséquence |
|---|---|---|
| a (en place) | The agentic factory / L'usine agentique | Reprend le dessin de référence ; tient pour les quatre visions, y compris hors logiciel en 2027. |
| b | The software factory / L'usine logicielle | Terme déjà installé (film existant, StrongDM) ; devient faux quand l'usine imprime des objets. |
| c | The agentic SDLC / Le SDLC agentique | Parle aux développeurs ; perd l'image de l'usine et ferme la porte aux équipes métier. |
| d | The agent workshop / L'atelier d'agents | Plus modeste, plus juste pour une petite structure ; perd l'idée de ligne et de cadence. |

Recommandation : **a**. Objection : « usine » évoque le travail à la chaîne et peut heurter un public de développeurs ; à désamorcer à l'oral (jidoka : la ligne s'arrête et appelle l'humain).
Apparaît : titre de la vue 2026, étiquette de la vue 2027, panneau « à propos ».

## D3 — Nom des quatre visions

Clés : `v.small`, `v.startup`, `v.svc`, `v.mfg` (plus une ligne descriptive `vd.*` sous chaque nom).

| Vision | a (en place) | b | c |
|---|---|---|---|
| Petites structures | Small businesses | Micro-businesses | The connected shop |
| Startups | New startups | AI-native startups | The lean factory |
| Services | Service companies | Banks & insurers | Software-heavy services |
| Manufacturier | Manufacturers | Large industrials | Makers of physical products |

Conséquences : la série **a** nomme des types d'entreprise (lisible, parallèle) ; la série **b** est plus concrète mais « Banks & insurers » exclut télécoms et services publics, et « AI-native » est un terme de marketing ; la série **c** nomme des formes d'usine (cohérent avec la métaphore, moins immédiat).
Recommandation : **a**, avec **b** pour la seule vision 2027 des petites structures (« micro-entreprises », mot de la demande) si l'on veut marquer la refocalisation. Objection : « Service companies » est vague ; « orientée service » dans la demande vise surtout banque et assurance.
Apparaît : les quatre cartes autour de l'usine, titre de chaque vue de vision, touches 5 à 8.

## D4 — « Harnais »

Clé : `k.harness`.

| Option | Affichage | Conséquence |
|---|---|---|
| a (en place) | Harness / Harnais | Mot du résumé ; terme en usage chez les praticiens ; demande dix secondes d'explication. |
| b | Agent harness / Harnais d'agents | Lève l'ambiguïté avec « test harness » ; plus long. |
| c | Guardrails / Garde-fous | Compris de tous ; réduit le harnais à la sécurité, alors qu'il porte aussi outils, étapes et budget. |
| d | Assembly manual / Manuel d'assemblage | Relie au film existant et à la vision manufacturière 2027 ; entre en collision avec le vrai manuel d'assemblage de cette vision. |

Recommandation : **a**. Objection : le mot est du jargon de 2026 ; une partie de la salle ne l'a jamais entendu. Le dessin (un rail auquel chaque agent est accroché) fait l'explication.
Apparaît : vue 2026, vision startups 2026, image finale, panneau du mot-clé.

## D5 — Les deux segments de l'image finale

Clés : `seg.it`, `seg.biz`, `seg.seam`, sous-titres `seg.it.d`, `seg.biz.d`.

| Segment | a (en place) | b | c |
|---|---|---|---|
| IT | IT · application cores / IT · cœurs applicatifs | Engineered cores / Cœurs industrialisés | Systems of record / Systèmes de référence |
| Métier | Business autonomy / Autonomie métier | Self-managed processes / Processus auto-gérés | Business self-service / Libre-service métier |
| Ce qui les relie | Alignment / Alignement | The seam / La couture | The contract / Le contrat |

Conséquences : **a** reprend la demande ; **b** décrit la nature des choses plutôt que les organigrammes (évite « IT contre métier ») ; **c** emprunte un vocabulaire d'architecte d'entreprise, précis mais froid, et « self-service » suppose que l'IT fournit, ce qui contredit « auto-géré ».
Recommandation : **a** pour les deux segments, **a** pour le lien. Objection : « alignement IT-métier » est une expression usée depuis vingt ans ; « la couture » (b) dit mieux que la jonction est un objet technique (A2UI, ui://) et non une réunion.
Apparaît : image finale (deux bandes, étiquette en accent sur l'humain placé à la jonction), sélecteur « Convergence / Two segments ».

## D6 — A2UI et ui:// sur scène

Clés : `k.a2ui`, `k.ui`, `k.a2ui.ui`.

| Option | A2UI | ui:// | Les deux ensemble | Conséquence |
|---|---|---|---|---|
| a (en place) | A2UI | ui:// | A2UI · ui:// | Sigles bruts, comme dans la demande ; intriguent, n'expliquent rien sans la voix. |
| b | Agent-drawn UI (A2UI) | MCP Apps (ui://) | Interfaces on demand | Dit ce que c'est ; plus long ; « MCP Apps » est le nom officiel de l'extension. |
| c | Generative UI | UI as a resource | Generated screens | Sans sigle ; « generative UI » est plus large que A2UI et prête à confusion. |

Recommandation : **a** sur le dessin (court, lisible du fond), définition dans le panneau. Objection : deux sigles inconnus côte à côte sur l'image finale, sans explication à l'écran. Si un seul terme doit rester : **b** pour « les deux ensemble ».
Faits vérifiés : A2UI est un format déclaratif ouvert de Google (annonce du 15 déc. 2025) ; ui:// est le schéma d'URI de l'extension MCP Apps (spécification stable du 26 janv. 2026). Que ces deux standards « fracturent l'expérience utilisateur et la continuité avec le SDLC » est une thèse du conférencier, affichée comme projection.
Apparaît : vision startups 2027, services 2027, vue 2027, image finale.

## D7 — « Gouverner »

Clés : `l.govern` (zone ③), `k.decision` (mot-clé en accent).

| Option | Affichage | Conséquence |
|---|---|---|
| a (en place) | ③ Govern / ③ Gouverner | Mot du dessin de référence et du résumé (« gouvernance ») ; sonne « comité ». |
| b | ③ Decide / ③ Décider | Colle au titre de la keynote (« Du code à la décision ») ; perd la dimension de règle durable. |
| c | ③ Steer / ③ Piloter | Dit l'action continue ; faible en anglais. |
| d | ③ Human validation / ③ Validation humaine | Texte exact du dessin ; réduit l'humain à un tampon en bout de ligne. |

Pour le mot-clé : a « Human decision » (en place), b « Human in the loop », c « The dial ».
Recommandation : **b** pour la zone (« ③ Decide »), en gardant « gouvernance » pour le paragraphe cité. Objection : le résumé parle de gouvernance, et la salle peut attendre ce mot à l'écran ; il reste présent dans le panneau du résumé. L'option en place reste **a** tant que la décision n'est pas prise, pour rester fidèle au dessin.
Apparaît : vue 2026 (galerie, seul élément en couleur d'accent), panneaux.

## D8 — 2027

Clés : `t.y27`, `k.3d`, `k.arvr`.

| Option | Titre 2027 | Conséquence |
|---|---|---|
| a (en place) | The factory gets a body / L'usine prend un corps | Image forte, déjà utilisée dans le film ; ne dit pas « 3D » ni « AR/VR ». |
| b | Convergence: 3D, AR/VR | Reprend la demande ; liste de sigles. |
| c | From screens to matter / De l'écran à la matière | Dit le déplacement ; laisse de côté la réalité augmentée. |

`k.arvr` : a « AR / VR » (en place), b « XR », c « Assisted assembly ». `k.3d` : a « 3D », b « Spatial ».
Recommandation : **a** pour le titre, « AR / VR » et « 3D » en mots-clés. Objection : « prend un corps » peut faire penser aux humanoïdes, que le slide ne montre pas.
Tout ce qui est daté 2027 porte la pastille « Projection ».
Apparaît : vue 2027, visions 2027, sélecteur du bas.

## D9 — Titre des époques

Clés : `t.y22`, `t.y25`, `t.seg` (et `factory` pour 2026).

| Vue | a (en place) | b | c |
|---|---|---|---|
| 2022 | Software built by hand | Humans at every station | |
| Fin 2025 | A copilot at every station | The assisted line | |
| Image finale | Two segments, aligned | Cores and autonomy | One factory, two speeds |

Recommandation : **a** partout. Objection pour l'image finale : « aligned » affirme un résultat alors que l'alignement est le chantier ; « Two segments to align » serait plus exact (à ajouter si retenu).

## D10 — L'assistant de la vision « petites structures »

Clé : `l.hub`.

| Option | Affichage | Conséquence |
|---|---|---|
| a (en place) | Claude + connectors | Mot de la demande ; nomme un éditeur sur une scène communautaire. |
| b | One AI assistant + connectors | Générique ; le nom du produit se dit à l'oral. |
| c | The assistant as the hub | Dit le rôle ; ne dit pas « connecteurs ». |

Recommandation : **b**. Objection : la demande dit « adoptent Claude », et le concret parle plus qu'un générique. La règle « aucune entreprise réelle comme cas illustratif » vise les scènes banque et industrie ; un produit nommé comme outil reste un choix du conférencier.

## D11 — Cœur ancien, satellites

Clés : `k.legacy`, `k.shadow`.

| Terme | a (en place) | b | c |
|---|---|---|---|
| Cœur | Legacy core / Cœur ancien | COBOL-era core | Obsolete core / Cœur obsolète |
| Satellites | Shadow IT · vibe-coded micro-apps | Satellites | Citizen apps |

Recommandation : **a** pour les deux. Objections : « obsolète » (mot de la demande pour le manufacturier) juge des systèmes qui tournent ; « COBOL » ne vaut que pour une partie des banques ; « shadow IT » est péjoratif pour des équipes métier présentes dans la salle.

## D12 — Parcours (suivant / précédent)

Clé : `USINE_SEQUENCE` (dernière ligne de `src/terms.js`).

| Option | Parcours | Conséquence |
|---|---|---|
| a (en place) | 2022 → 2025 → 2026 → petites structures → startups → services 2026 → services 2027 → manufacturier 2026 → manuel 3D → 2D → assisté → 2027 → micro-entreprises 2027 → rupture (A2UI, ui://) → deux segments (15 pas) | Suit l'ordre de la demande ; long pour un seul slide. |
| b | Ajouter l'état fin 2025 de chaque vision avant son état 2026 (19 pas) | Montre l'avant / après par industrie ; allonge de 4 pas. |
| c | 2022 → 2025 → 2026 → 2027 → deux segments, les visions au clic seulement (5 pas) | Tient en deux minutes ; les visions deviennent optionnelles. |

Recommandation : **a**, avec **c** comme version de repli si le temps manque (une ligne à changer). Objection : 15 pas dans un seul slide, c'est quatre à six minutes ; à chronométrer en répétition.
Le pas « rupture » a été ajouté en seconde passe pour rendre visible la fracture entre expérience utilisateur et SDLC ; le retirer est une suppression de `'brk'` dans la ligne.

---

## Ce qui est sous-défini dans la demande, et ce que j'ai supposé

| Point | Hypothèse retenue | Statut |
|---|---|---|
| « partir de 2025 » pour les visions | Chaque vision a un état fin 2025, atteint en cliquant « Late 2025 » dans l'en-tête pendant qu'une vision est active ; les cartes sont visibles dès 2025 ; ces états ne sont pas dans le parcours par défaut (D12). | à confirmer |
| Les visions existent-elles en 2022 ? | Non : en 2022 les cartes sont masquées et l'on revient à l'usine générique. | hypothèse |
| Vision startups en 2027 | Non décrite dans la demande. J'y ai placé A2UI et ui:// : l'usine livre des interfaces à la demande. | hypothèse, projection |
| Vision petites structures en 2027 | Micro-entreprise qui choisit dans un catalogue 3D, imprime et assemble (« refocalisation sur 2027 »). | conforme à la demande, projection |
| « Catalogues Hugging Face 3D » | Affiché en toutes lettres : « Hugging Face · image-to-3D catalogue » (clé `l.cat3d`), sans logo. La source lue est la page de tâche image-to-3D de Hugging Face (990 modèles listés le 22 nov. 2026) : ce sont des modèles qui génèrent de la 3D, pas une bibliothèque de pièces prêtes à imprimer ; le libellé suit cette source. | vérifié pour l'existence ; l'usage par des micro-entreprises est une projection |
| Manuel d'assemblage aéronautique | Pièce inventée et générique : un panneau de voilure (revêtement riveté, trois lisses, deux nervures à trous d'allègement, une équerre, des fixations). Aucun nom, document ou forme d'un constructeur. Le sous-titre dit « The aero assembly manual » ; « Fictional part » reste en petit. La fiche 2D porte vue en plan, coupe A-A, nomenclature, quatre étapes et cartouche. | fait en seconde passe |
| « Sémantique des UI, des données » (services 2027) | Un seul graphe : six écrans, trois entités (client, marketing, produits financiers) et leurs attributs, avec des impulsions qui circulent des écrans vers les entités. | projection, `source-gap` : aucun standard publié ne relie les deux |
| « Convergence vers la 3D, l'AR/VR » | Vue 2027 : l'usine rétrécit et une cellule physique apparaît à côté (catalogue 3D, impression, bras, opérateur avec casque). | projection |
| « Alignement de deux segments » | Image finale : deux bandes parallèles, IT derrière, métier devant, trois passerelles (interfaces) entre elles, l'humain qui décide posé sur la jonction. | interprétation |
| « Fracturer l'expérience utilisateur et la continuité avec le SDLC » | Un pas dédié (« The line breaks ») : les deux bandes SDLC et expérience utilisateur se désalignent, une fissure s'ouvre, des écrans générés (A2UI, ui://) en sortent ; au pas suivant les bandes se réalignent et les écrans deviennent les passerelles. | fait en seconde passe, projection |
| Enseigne de la façade | Texte ajouté sur le panneau du bâtiment : « SDLC factory » (2022), « SDLC + copilots » (2025), « Agentic SDLC factory » (2026), clés `sign.*`. Reprend l'enseigne du dessin ; à accorder avec D2 si le nom de l'usine change. | hypothèse |
| Chiffres | Aucun chiffre n'est projeté. Les chiffres sourcés (METR, Octoverse, Faros, Gartner, StrongDM) sont dans les panneaux, avec leur statut. | — |
| Paragraphe cité | Repris de `engram/speakers-2026.json`. Deux écarts avec la version collée dans la demande : la source porte deux espaces avant « harnais » ; les deux versions disent « ces chantiers relèvent pas » (le « ne » manque dans le résumé publié). Le slide affiche le texte publié, sans correction. | à signaler à l'organisateur si correction voulue |
| Concepts de la journée | Les 16 concepts de `daymap.source.json` sont chacun rattachés à au moins un mot-clé (contrôle bloquant au build). Lien mot-clé → concept : EXTRACTED si le mot est dans le résumé, sinon INFERRED ; lien session → concept : statut d'origine du fichier. | — |
| Couleur d'accent | Une seule : l'orange dev/mtl (#e87432), réservé à l'humain qui décide et à l'étape d'assemblage en cours. | — |
| Sortie du slide | « Suivant » après le dernier pas : la caméra recule, le dessin se réduit puis s'efface vers le blanc, l'en-tête reste ; le message `edge` part aussitôt. | convenu avec l'agent « journee » (proposition envoyée) |

## Termes ajoutés en seconde passe (hors D1–D12, sans alternative proposée)

| Clé | Affichage | Où |
|---|---|---|
| `t.brk`, `s.brk` | The line breaks · Agent-drawn interfaces cut the user experience from the SDLC | pas « rupture » |
| `l.sdlcline`, `l.ux` | SDLC · application cores / User experience | les deux bandes du pas « rupture » |
| `l.entities`, `l.data` | Business meaning / Data | rangées du graphe sémantique (services 2027) |
| `l.aeropart`, `sh.*` | Wing panel: skin, stringers, ribs ; Plan view, Section A-A, Parts list, Steps 1 to 4 | manuel d'assemblage |
| `sign.22`, `sign.25`, `sign.26` | SDLC factory / SDLC + copilots / Agentic SDLC factory | enseigne de la façade |

« Business meaning » (rangée du milieu du graphe) est le terme le plus discutable de cette liste : alternatives possibles « Entities », « Ontology », « Business concepts ».

---

## Stations et sessions du jour (23 nov. 2026, variante qa)

Source : `data/talks-y26.json`, correspondance validée par le propriétaire le 23 nov. 2026 entre les postes de l'usine 2026 et les sessions de la journée. Elle remplace, pour ces fenêtres, le rapprochement automatique par concepts (qui reste dans le panneau de détail).

Demande : « quand on n'est pas en 3D, ce serait bien d'avoir une séquence aussi qui highlight les différents pitchs en 2D aussi : highlight du sujet + petite fenêtre bien placée avec les interventions associées », puis « sans oublier les cartes sur la version wire pour l'usine 2026 ou après quand c'est pertinent UNIQUEMENT ».

| Point | Décision | Statut |
|---|---|---|
| Deux postes ajoutés au dessin | « En production » / "In production" : un pupitre et trois écrans de supervision, posés après le bout de la rampe CI/CD. « Cyber » / "Cyber" : une guérite avec un écusson et une barrière en travers de l'entrée, entre le tuyau des entrées et la porte. Clés `l.prod`, `l.cyber`. | fait |
| Ce qui a bougé pour leur faire place | L'étiquette « Déploiement · CI/CD » monte de 14 px (vue 2026) pour laisser « En production » sous elle. Rien d'autre. | fait |
| Vue 2027 | La guérite suit l'usine réduite. Les écrans de supervision n'y sont pas : la cellule physique occupe cet endroit et ils dépassaient derrière le catalogue 3D. | hypothèse |
| Mise en avant d'un poste | Ses traits, son étiquette et son trait de rappel passent à l'encre d'accent (la même, #e87432) ; l'étiquette reçoit un cerne. Rien n'est estompé autour. | fait |
| Fenêtre | 430 px de large, trois lignes au plus : photo ronde (60 px à l'écran, 96 px embarqués), nom, heure, titre dans la langue de publication (deux lignes de titre s'il y a trois sessions, trois sinon). Deux intervenants d'une même session : deux photos qui se chevauchent, une seule ligne. Un petit en-tête « Sessions du jour » / "Today's talks". | fait |
| Placement | Recherché sur toute la scène : jamais sur le poste ni sur son étiquette ; ensuite le moins possible sur les cartes, le titre et les autres étiquettes ; le plus près possible de l'étiquette. Un trait d'accent relie la fenêtre à l'étiquette et ne traverse aucune autre étiquette. La fenêtre peut recouvrir d'autres parties du dessin : la vue 2026 n'a pas de zone vide de cette taille. | fait |
| Cadence sans narration | Un seul passage : 1,3 s après l'arrivée sur la vue (2,6 s après une transition), dix postes dans l'ordre du travail (entrées, cyber, intention, harnais, GraphRAG, évaluation, FinOps, gouverner, CI/CD, production), 3,9 à 5,7 s chacun selon le nombre de lignes, environ 46 s pour la vue 2026. Ensuite la vue reste au repos. Touche `T` : rejouer ou arrêter. `?talks=loop` : en boucle ; `?talks=0` : jamais. | à confirmer (un passage plutôt qu'une boucle : en conférence sans narration, une fenêtre qui revient sans fin sur le dessin gêne) |
| Avec la narration | Le présentateur envoie au slide le poste que nomme la phrase (repères `station` de `presenter/script.json`) ; dès le premier message, le passage automatique est coupé sur cette vue. | fait |
| Clic sur une étiquette | Premier clic : la fenêtre du poste, qui reste jusqu'au clic suivant. Second clic sur la même étiquette : le panneau de détail du mot-clé, comme avant (ou fermeture si l'étiquette n'a pas de panneau). | fait |
| Mouvement réduit | Pas de passage automatique ; le clic et la narration fonctionnent, sans fondu. | fait |
| Vues concernées | Usine 2026 (dix postes). Ensuite seulement là où le même poste est nommé sur le dessin : startups 2026 (harnais, évaluation d'agents), services 2026 (décision humaine), deux segments (harnais). | fait |
| Vues écartées | 2022 et fin 2025 (demande). Vue « rupture » (A2UI, ui://), bien qu'elle porte l'étiquette « Décision humaine ». Vue 2027 : aucun poste n'y est nommé, son sujet est la cellule physique. Étiquettes « Product owner », « Dirigeant », « IT », « Alignement » : elles ouvrent le mot-clé « décision » mais nomment autre chose que le poste « Gouverner ». « Spec-driven » (services 2026) : proche du poste « Entrées · specs », non retenu. | à confirmer |
| Postes sans session | Boucle de production, gateway MCP, identités non humaines : aucune fenêtre, hors séquence. | conforme à la correspondance |
| Intervenants non rattachés | Hugues Lamy, Arnaud Oltra, Margaret Gu, David Guida, Nurul Islam : dans aucune fenêtre (liste `uncovered` ; le build échoue si l'un d'eux est aussi rattaché). | conforme à la correspondance |
| Poids | La variante passe de 925 à 989 ko (16 photos de 96 px, 43 ko avant encodage). | — |
