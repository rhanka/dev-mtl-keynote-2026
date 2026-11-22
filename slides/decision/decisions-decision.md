# Diapositive « Savoir décider » — décisions, faits à confirmer, storyboard

Fichier livré : `dist/decision.html`. Tous les mots affichés sont dans `data/content.json` (EN / FR).
Périmètre après le découpage du 22/11 : cette diapositive porte « Choisir à l'aveugle », « Décider »,
« Spec et plan », « Les agents construisent ». Le graphe, les deux apports (LLM Wiki, ASD-STE100) et le
pilotage (ressources, pénuries, gain) sont dans `slides/delegation`.

## 1. Points à décider par l'owner (dans l'ordre)

| # | Point | Proposition | Autre choix |
|---|---|---|---|
| D1 | **Dossier r7 privé.** Le dossier retenu, « engram relais d'un contexte court » (`h2a/tmp/h-cond/mem7-dossier`, r7 du 15/11), est dans un dossier `tmp/` ignoré par git : il n'est publié nulle part. | Garder le schéma redessiné et générique (5 cartes, 4 flèches, 2 mots par carte), sans chiffre ni nom d'outil. | Publier le dossier, ou retirer l'exemple engram. |
| D2 | **Question de l'exemple « Décider ».** Les deux textes (jargon de l'IA à gauche, question présentée à droite) sont provisoires, écrits pour la diapositive, étiquetés « Exemple provisoire ». | Les remplacer par l'échange réel (capture de la question de l'IA et reformulation) dès que la transcription est disponible : 5 clés dans `content.json` (`b.ai.text`, `b.q`, `b.oa`, `b.ob`, `b.oc`). | Garder l'exemple engram et retirer l'étiquette. |
| D3 | **Extrait du film.** Par défaut : gag dessiné original. L'extrait est un emplacement à remplir par toi. | Garder le gag dessiné pour la captation YouTube. | Fournir l'extrait (voir § 5) et assumer le risque de réclamation. |
| D4 | **A/B ou cinq options.** La scène du film contient cinq options numérotées ; le personnage choisit le numéro 3 sans lire. Ta demande parlait de « dossier A et B ». | Gag dessiné en A/B (ton récit), et la fiche du gag dit ce que contient la scène. | Passer le gag à cinq dossiers numérotés. |
| D5 | **« 2 minutes »** dans le bandeau Temps. Vient du dossier privé (temps de lecture annoncé par question). | Le garder comme exemple. | Mettre ton propre chiffre, ou « temps annoncé ». |
| D6 | **Mot « Conductor ».** | Garder le terme de h2a, non traduit. | « Chef d'orchestre » / « Orchestrateur ». |
| D7 | **Entrée automatique.** Le signe infini reste 450 ms puis se transforme sans clic. | Automatique. | Une étape de plus (un clic pour quitter le signe) : à demander. |
| D8 | **Vue « arch » (zoom sur le schéma).** Hors parcours, accessible par `M`. | Hors parcours. | L'ajouter au parcours entre « Décider » et « Spec et plan » (message `sequence`). |

## 2. Alternatives de formulation

| Clé | Affiché (EN / FR) | Alternatives |
|---|---|---|
| Titre 1 | Deciding blind / Décider à l'aveugle | Choosing blind · A or B? / A ou B ? |
| Sous-titre 1 | Pick A or B. Throw the result away. / Choisir A ou B. Jeter le résultat. | We all played the game. / On s'est tous pris au jeu. |
| Bulle du gag | No time to read. · A! · Next! / Pas le temps de lire. · A ! · Suivant ! | I decide, I don't read. / Je décide, je ne lis pas. (plus proche du film : écarté) |
| Étiquette développeur | The developer, from coder to decider / Le développeur, de codeur à décideur | from writing code to deciding |
| Titre 2 | Same question, two ways / La même question, deux façons | Deciding with a dossier / Décider sur dossier |
| Sous-titre 2 | No decision in a vacuum. / Pas de décision dans le vide. | (ta phrase, gardée) |
| Colonnes | As the AI asks it · The same question, presented / Telle que l'IA la pose · La même question, présentée | AI jargon · Plain words / Jargon IA · Mots simples |
| Bandeau | Time · Focus · Posture : decide · defer · ask · delegate / décider · reporter · demander · déléguer | trancher · différer · questionner · déléguer |
| Titre 3 | Then a spec, then a plan / Puis une spec, puis un plan | From decision to plan |
| Titre 4 | Agents build for weeks / Des agents construisent pendant des semaines | The factory runs / L'usine tourne |
| Sous-titre 4 | A conductor runs the plan and relaunches. / Un conductor exécute le plan et relance. | |
| En-tête | Choosing blind · Decide · Spec & plan · Agents build / À l'aveugle · Décider · Spec et plan · Agents au travail | |

## 3. Interprétations faites

- « Le développeur et Claude » : un personnage orange (l'humain qui décide, même code couleur que l'usine) et une
  figure d'agent neutre, étiquetée « Claude » en texte, sans logo. Le personnage de la bio est un dessin 2D en
  aplats ; ici tout est en trait dans le moteur de l'usine, donc le développeur est redessiné en trait
  (capuche, poche), pas copié.
- « Jeter le résultat de la décision » : une boîte part du bureau et vole dans la corbeille, en boucle.
- « Décider » : suite au message du 22/11, l'exemple est un avant / après de la même question, avec le temps,
  le focus et la posture en bandeau. L'architecture engram reste le schéma de la question et la vue `arch`.
- « IA qui codent pendant des semaines » : les agents apparaissent deux par deux le long de la ligne ; toutes les
  6,5 s un agent se bloque (point d'exclamation orange), le conductor le relance. Le conductor est dessiné comme
  un programme (figure d'agent sur un pupitre), pas comme une personne. Aucun nombre n'est affiché ; la vue porte
  l'étiquette « Illustration ».
- « Points de décision humains » : marques orange sur la spec et le plan, et un humain orange à un portique
  sur la ligne.
- Sortie : le schéma du tableau devient l'image fixe convenue avec `slides/delegation` (l'architecture qui
  devient un graphe).

## 4. Faits et contenus à confirmer

| Élément | Statut | Détail |
|---|---|---|
| Scène du film | `secondary` | The Simpsons Movie (2007) : cinq options numérotées, choix du n° 3 sans lecture. Lu sur Wikiquote le 22/11/2026 ; film non visionné. |
| Page officielle | `secondary` | Page Disney+ du film trouvée par recherche (`disneyplus.com/movies/the-simpsons-movie/jfibFuFryQWc`), non ouverte ; disponibilité selon le pays. |
| Dossier r7 | `private` | `/home/antoinefa/src/h2a/tmp/h-cond/mem7-dossier/source/DOSSIER-CONTENU-r7.fr.md` et schéma n° 1 « Avant / après » (`diagrams.mjs`), dépôt h2a à `229573e3ab`, fichiers ignorés par git ; sha256 de `dossier.json` : `230f8993b921fe9c…`. |
| Ce qui est repris du dossier | à approuver | (1) la structure du schéma « après » : chaque étape → le graphe ← second modèle ; le graphe → le prompt ; le graphe → une autre session ; (2) le sens de la question 4 et de ses trois options, reformulés ; (3) « 2 minutes » ; (4) dans le texte « jargon » : crochet de compactage, adaptateurs, relance, étape de preuve. Aucun verbatim, aucun nom de personne, aucun chiffre de coût. |
| Specs publiques citées | `verified` | `rhanka/h2a` : `docs/specs/2026-07-25-h2a-agent-memory-merged-design.md` ; `rhanka/engram` : `spec/SPEC_CONDUCTOR_HARNESS.md` (présents dans l'arbre suivi, dépôts publics au 22/11). |
| Enquête « agents en production » | `verified · research` | arXiv 2512.04123, citation reprise de `research/C-graph-factory-people.md`. |
| Phrase du résumé | `verified` | Citée telle quelle depuis `speakers-2026.json` (touche `A`), vérifiée au build. |
| Productivité | non couvert ici | Aucun chiffre de gain sur cette diapositive (chapitre déplacé vers `slides/delegation`). |

## 5. Extrait du film : droits et mode d'emploi

- Le film appartient à 20th Century Studios (Disney). Rien du film n'est téléchargé, intégré, décalqué ni imité
  ici : le gag dessiné est original (dirigeant anonyme, sans visage ; dossiers A et B ; tampon).
- **Risque YouTube.** La captation part sur YouTube. Content ID reconnaît l'image même sans le son et même sur
  quelques secondes. Conséquences possibles pour la chaîne de l'organisateur : réclamation, monétisation au
  profit de l'ayant droit, blocage dans certains pays ou partout, coupure du passage. C'est l'organisateur qui
  reçoit la réclamation, pas toi : à lui en parler avant.
- **Utilisation équitable (Canada).** La Loi sur le droit d'auteur prévoit des exceptions (art. 29 : recherche,
  éducation, parodie, satire ; art. 29.1 : critique ou compte rendu, avec mention de la source). Savoir si un
  extrait de quelques secondes dans une keynote y entre est une question non tranchée ici, et YouTube applique
  son propre système quelle que soit la réponse. Ce n'est pas un avis juridique.
- **Pour l'utiliser quand même :** dépose le fichier dans `slides/decision/media/` (par exemple `clip.webm`
  ou `clip.mp4`, sans son de préférence), règle une ligne dans `data/content.json` :
  `"clip": { "src": "media/clip.webm", "start": 3, "end": 11, "loop": true, "captions": [...] }`, puis
  `node tools/build.mjs`. Essai sans reconstruire : copie dans `dist/media/` et ouvre
  `dist/decision.html?clip=media/clip.webm&from=3&to=11`. Les bulles sont synchronisées par secondes
  (`from` / `to` comptés depuis `start`), en français et en anglais. Les bulles par défaut décrivent la scène
  (« Cinq options. Il n'en lit aucune. ») ; elles ne citent pas le dialogue.
- Format : testé avec un `.webm` (VP9) et un `.gif` générés. Un `.mp4` (H.264) dépend du navigateur du
  portable : à essayer sur la machine de la présentation. Sans fichier lisible, le gag dessiné s'affiche.

## 6. Storyboard (ce que tu dis, quand)

Durée cible : 4 min pour cette diapositive (keynote de 30 min, cinq autres diapositives).

| Étape | Durée | À l'écran | Ce que tu dis |
|---|---|---|---|
| Entrée | 2 s | Le signe infini de la diapositive précédente ; ses deux boucles rejoignent les options A et B. | « Le frein des refactorings, c'est de savoir décider. » |
| 1. À l'aveugle | 50 s | À gauche le gag (ou l'extrait) : A, B, tampon, suivant. À droite le développeur et Claude : deux options non lues, le résultat part à la corbeille. | « On s'est tous pris au jeu : décider à l'aveugle, puis jeter le résultat. Le développeur est passé d'un rôle de codeur à un rôle de décideur. » |
| 2. Décider | 80 s | Le tableau : la question telle que l'IA la pose (jargon) et la même question présentée (mots simples, un schéma, trois options, une recommandation). En bas : temps, focus, posture. | « Pas de décision dans le vide. La même question, deux façons. Ce que j'apporte : du temps, une question à la fois, une posture. » |
| (2 bis. Zoom, `M`) | 20 s | Le schéma agrandi : chaque étape, le graphe, le second modèle, le prompt, une autre session. | « L'exemple : la mémoire d'agent avec engram. Les graphes de connaissance aident à mieux décider. » |
| 3. Spec et plan | 30 s | Décision → spec → plan, deux marques orange. | « On a restructuré ce qu'il faut pour déléguer : une orientation décidée, une spec, un plan. Je valide chacun. » |
| 4. Agents | 50 s | Les agents apparaissent sur la ligne, un agent se bloque, le conductor le relance, un humain reste au portique. | « Puis des IA codent pendant des semaines. Un conductor exécute le plan et relance. L'usine tourne. » |
| Sortie | 2 s | Le schéma seul, à plat : il devient un graphe sur la diapositive suivante. | « Reprenons cette architecture : c'est un graphe. » |

### Version courte (2 min)

Parcours `decide` → `build` : message hôte `{ slide: 'decision', type: 'sequence', views: ['decide', 'build'] }`.
L'entrée par le signe infini ne joue que si le parcours commence par `blind` ; version à 3 étapes :
`['blind', 'decide', 'build']` (2 min 45). Les chapitres retirés restent cliquables dans l'en-tête.

## 7. Vérifié / non vérifié

Voir le rapport de livraison ; les captures sont dans `shots/`.
