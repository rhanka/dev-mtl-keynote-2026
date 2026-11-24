# Script de la keynote : version 25 minutes, à valider

Brouillon du 22 novembre 2026, généré depuis `presenter/script.json` par `node presenter/tools/review.mjs`. Statut : non validé par l'orateur.

Durées calculées à 130 mots par minute en français (140 en anglais ; la colonne « FR à 140 » donne le même texte français dit à 140 mots par minute), avec 0.45 s de silence entre deux phrases, 0.4 s avant la première et 0.8 s après la dernière de chaque chapitre. Elles seront remplacées par les durées réelles dès qu'un enregistrement existe.

Pour corriger : modifier `fr` et `en` dans `presenter/script.json` (même nombre de phrases dans les deux langues), puis relancer `build.mjs` et `review.mjs`.

## Totaux

| Slide | Chapitres | Français (130) | FR à 140 | Mots | Anglais | Version 11 min (FR) |
|---|---|---|---|---|---|---|
| Ouverture | 3 | 0:30 | 0:29 | 52 | 0:29 | 0:30 |
| Ma bio | 7 | 2:10 | 2:02 | 223 | 1:55 | 1:49 |
| Usine 2022 → 2027 | 15 | 8:27 | 7:55 | 940 | 7:32 | 2:44 |
| Ingénierie de la connaissance | 15 | 8:03 | 7:33 | 903 | 7:28 | 2:40 |
| Savoir décider | 5 | 5:48 | 5:26 | 662 | 5:28 | 2:00 |
| Déléguer, gérer son usine | 5 | 3:01 | 2:50 | 336 | 2:42 | 1:31 |
| La journée | 5 | 2:06 | 1:58 | 224 | 1:59 | 0:58 |
| **Total** | 55 | **30:05** | **28:13** | 3340 | 27:33 | 12:13 |

À ajouter aux deux totaux français : environ 5 s de transitions entre slides (le total de `build.mjs` les inclut). 

Créneau : 30 min + 10 min de questions. Marge sur 30 min : -1:-5 (transitions entre slides, rires, respiration).

Chapitres marqués « coupe » : retirés si l'on veut gagner 4:16 sur la version longue.

Version 11 minutes : conservée telle quelle dans `presenter/script-11min.json` ; pour la jouer : `node presenter/tools/build.mjs --script presenter/script-11min.json`.

## Ouverture · 0:30

### ouverture/conf · 0:13 · 23 mots

- Bonjour à toutes et à tous, et bienvenue à /dev/mtl 2026.
- Trois tracks, et tous les visages de la journée : on y reviendra.

À confirmer (note en anglais du script) : Words of the slide: "Bienvenue à", three tracks, the faces of the day. No count is said (the slide computes them).

### ouverture/titre · 0:10 · 18 mots

- Ce matin : du code à la décision. Les développeurs, éclaireurs de l'IA ?
- Gardez le point d'interrogation en tête.

À confirmer (note en anglais du script) : Title of the keynote as published (speakers-2026.json).

### ouverture/qui · 0:07 · 11 mots

- D'abord, qui je suis.
- Pour moi, tout commence par un livre.

À confirmer (note en anglais du script) : The slide ends on the book cover, which is the first picture of the bio.

## Ma bio · 2:10

Le slide joue seul, et son texte est plus long que ses animations : l'autopilote fige l'image à la fin de chaque période, le temps que la phrase se termine, puis relâche. Le script lance l'animation 2 (« La route », 75 s). Durées mesurées des trois animations jouées seules (communiquées le 22 novembre) : 60,0 s, 76,8 s et 45,1 s.

Secondes nécessaires par période, pour dire le texte ci-dessous (à 130 mots par minute, et à 140), face à la durée de la période dans chacune des trois animations. La couverture du livre arrive du slide d'ouverture ; la bio démarre sur sa première phrase.

| Période | Texte à 130 | Texte à 140 | animation 1, « La tour » | animation 2, « La route » | animation 3, « Le registre » | Image figée (animation 2) |
|---|---|---|---|---|---|---|
| 1994 | 27.6 s | 25.8 s | 9 s | 11 s | 7.5 s | +16.6 s |
| 2002 | 15.9 s | 14.9 s | 9 s | 11.5 s | 5.5 s | +4.4 s |
| 2008 | 12.4 s | 11.6 s | 8 s | 10 s | 5 s | +2.4 s |
| 2016 | 25.2 s | 23.6 s | 10 s | 12.5 s | 6 s | +12.7 s |
| 2022 | 13.9 s | 13.0 s | 7 s | 9 s | 5 s | +4.9 s |
| 2025 | 10.7 s | 10.0 s | 6 s | 8 s | 5 s | +2.7 s |
| 2026 | 18.1 s | 17.0 s | 11 s | 13 s | 11 s | non : dernière image, le texte finit dessus |
| **Total** | **124 s** | **116 s** | 60 s | 75 s | 45 s | |

Pour que l'image ne se fige plus : donner à chaque période la durée de la colonne « Texte à 130 » (arrondie à la demi-seconde au-dessus) dans `slides/bio/data/story.json`, ou raccourcir le texte. Rien n'a été modifié dans `slides/`.

### bio/1994 · 0:29 · 53 mots

- 1994. J'ai dix-sept ans, et un livre inspirant entre les mains : Haykin, Neural Networks.
- Dedans, une machine apprend à lire des chiffres manuscrits : le travail de Yann LeCun.
- Un neurone, des poids, une erreur qu'on fait redescendre par le gradient : à dix-sept ans, ça se comprend très bien.
- C'est là que ça s'allume.

À confirmer (note en anglais du script) : Staging 2 ("La route", 75 s); the greeting and "tout commence par un livre" are said on the opening slide, which hands over on the book cover; the bio plays from its first sentence. Slide: "Un livre inspirant à 17 ans", "chiffres manuscrits · Yann LeCun, 1989" (never MNIST; the year 1989 is on the slide and not said). "C'est là que ça s'allume": the slide shows the bulb and "Une passion naît". Owner rule: nothing says or implies that he did not understand the book; the gradient sentence is his wording.

### bio/2002 · 0:17 · 29 mots

- 2002 : un master en IA, et me voilà ingénieur de l'armement.
- Dans un labo de traitement du langage, je rencontre Cédric.
- Vingt-quatre ans plus tard, on se retrouve ici.

À confirmer (note en anglais du script) : Not said (shown on the slide, unverified or to confirm): Transcriber and his exact role on it, "On finance les premiers ML sur la trad", F. J. Och (Aachen) → Google Translate (Franz Josef Och; no purchase of a lab). Cédric L'Homme is listed in the organising team on dev-mtl.ca: his agreement to be named, and "on se retrouve ici", to confirm.

### bio/2008 · 0:13 · 22 mots

- 2008 : je bascule dans l'IT. Avec une cravate.
- La prod, l'architecture, les programmes : pour les marins, les pompiers, la police aux frontières.

À confirmer (note en anglais du script) : 2008 as the year of the switch: to confirm. "Pendant les attentats" is on the slide and is not spoken.

### bio/2016 · 0:26 · 46 mots

- 2016 : la cravate s'envole. Le lab IA de l'Intérieur.
- Les transformeurs arrivent : pas assez mûrs pour rédiger nos notes de service.
- Du code ouvert dès 2017 : matchID, HistoVec.
- Puis la Justice : encore du NLP, et on libère en open data les décisions de justice, avec Judilibre.

À confirmer (note en anglais du script) : 2016 as the year: to confirm. Sentences 2 and 3: final wording given for the bio (2026-11-22). The transformers line: wording of the bio slide; TensorFlow and PyTorch are shown and not said. Judilibre opened on 30 Sept 2021; the year is not said.

### bio/2022 · 0:15 · 23 mots

- 2022 : je traverse l'Atlantique, direction Montréal.
- Architecture pour la séparation de l'A220, de Bombardier vers Airbus.
- Et je pivote, à nouveau, vers l'IA.

À confirmer (note en anglais du script) : Wording of the bio slide ("Architecture · séparation de l'A220, Bombardier → Airbus"): a separation with the transfer of the A220, never "M&A", "fusion" or "merger"; no detail on his work; the date is his own.

### bio/2025 · 0:11 · 18 mots

- Mi-2025, freelance.
- Archi d'entreprise, IA autour des avions.
- Mon unité de mesure : une année de production avant l'IA.

À confirmer (note en anglais du script) : Sentence 3 changed on 2026-11-23 (owner: "3 ok"): the slide no longer gives a commit count; it shows the production index ("Mon rythme avant l'IA : 1 = une année de production"), 1 = the yearly mean 2017-2024 of commits and surviving lines, git, all his code outside client work (public and private non-client repositories), slides/bio/data/productivity.json. No figure is said. Sentences 1 and 2: final wording given for the bio (2026-11-22).

### bio/2026 · 0:19 · 32 mots

- Et puis j'ai changé de méthode.
- Entre 2025 et 2026, ma production a été multipliée par plus de dix, agents inclus.
- Sur mon temps libre.
- Comment ? C'est le sujet de ce matin.

À confirmer (note en anglais du script) : Sentence 2 changed on 2026-11-24 (owner: the doubling every two months is wrong as a statement; keep the 2025 vs 2026 observation, "×10"). Measured on the slide's own data (slides/bio/data/figures.json, collected 2026-11-22/23): commits 3,541 in 2025 and 37,116 in 2026 to 22 Nov = ×10.5; production index (commits and surviving lines, agents included) 4.77 in 2025 and 127.12 in 2026 to 23 Nov = ×26.6. "Plus de dix" holds for both measures; the slide's first counter shows the index (5, then 127), which is not said. The earlier wording came from a log-linear fit (doubling time 1.9 months, 95 % interval 1.3 to 3.2, R² 0.78): no longer said. Airbus is on the slide ("À temps plein : framework et usine agentique, Airbus") and is not spoken here.

## Usine 2022 → 2027 · 8:27

### usine/y22 · 0:41 · 78 mots

- Ma réponse tient en un mot : une usine. L'humain décide, les agents construisent.
- Je vous propose de la visiter à quatre dates.
- 2022 : le logiciel est fait main.
- Des humains à chaque poste : la spec, le code, la revue, le déploiement.
- C'est lent. Mais c'est lisible : on sait qui a fait quoi, et on sait ce que ça coûte.
- Et ChatGPT n'est pas encore sorti : il arrive fin novembre, il y a presque quatre ans jour pour jour.

### usine/y25 · 0:29 · 53 mots

- Fin 2025. C'était la dernière édition de /dev/mtl.
- Un copilote à chaque poste.
- Le code accélère, tout le monde est content.
- Et puis regardez la revue : elle s'empile.
- La télémétrie d'un éditeur, Faros, mesure un temps de revue médian multiplié par cinq.
- On a produit plus vite. On n'a pas décidé plus vite.

À confirmer (note en anglais du script) : Faros: vendor telemetry, report labelled Q2 2026 (median review time about 5x); tying it to "late 2025" is an approximation (brief/film-scenarios.md). The usine slide projects no figure: this one is spoken only. "La dernière édition de /dev/mtl" in late 2025: to confirm. No "goulot" quotation is attributed to anyone.

### usine/y26 · 3:16 · 381 mots

- Et maintenant, 2026. On va passer un peu de temps ici, parce que c'est là que nous sommes.
- Le principe tient en une phrase : l'humain fixe l'intention et gouverne, les agents tiennent la boucle.
- Regardez à gauche : ce qui entre, ce sont des intentions, des specs.
- À l'entrée, un poste de garde : la cyber contrôle ce qui entre.
- Au centre, la boucle de production : des agents écrivent, testent, relisent, recommencent.
- Qu'est-ce qui les tient sur la ligne ? Le harnais.
- Le harnais, pour moi, c'est le manuel d'assemblage de l'usine.
- Pour chaque agent : ses outils, ses permissions, ses étapes, son budget, et le moment où il doit s'arrêter.
- Et autour, tout ce dont on ne parlait pas il y a deux ans.
- Une gateway MCP : une porte contrôlée entre les agents et leurs outils.
- Des identités non humaines : un badge par agent, qu'on peut lui retirer.
- Du GraphRAG : la mémoire de l'usine, affichée au mur.
- De l'évaluation d'agents : un portique de test sur la ligne, parce qu'un agent qui a l'air de marcher, ça ne suffit pas.
- Et du FinOps, parce que le token est devenu une matière première.
- À la sortie, la rampe : intégration et déploiement continus.
- Là, ce sont les tests qui explosent : les agents en écrivent bien plus que nous.
- Et au bout, la production.
- Là, ce sont les vulnérabilités qui explosent : plus de deux par semaine pour un système en production.
- Aucun de ces chantiers ne relève de la filière IA historique.
- Ils relèvent de ceux qui savent concevoir des systèmes et raisonner sur le risque. Vous, donc.
- Et là, en orange : c'est le seul accent de tout le dessin, et ce n'est pas un hasard.
- L'humain ne relit plus tout. Il décide là où ça compte.
- Je sais, le mot usine peut faire grincer des dents.
- Je le prends au sens de Toyota : quand ça ne va pas, la ligne s'arrête et appelle un humain.
- Selon GitHub, en septembre, les agents ouvraient plus de quarante pour cent des pull requests.
- Et selon Gartner, soixante et onze pour cent des organisations veulent déployer de l'agentique d'ici un an.
- Vingt et un pour cent ont une gouvernance en place.
- Cinquante points d'écart. C'est notre sujet.
- Maintenant, cette usine ne se ressemble pas d'une entreprise à l'autre. Quatre visites rapides.

À confirmer (note en anglais du script) : His words: "on va passer un peu de temps", "le harnais comme manuel d'assemblage" (brief/owner-verbatims.json), and the six undertakings of his abstract ("ces chantiers relèvent … de ceux qui savent concevoir des systèmes et raisonner sur le risque"). Definitions: those of the slide panels (content.js). GitHub Octoverse (>40 % of PRs opened by agents in Sept 2026) and Gartner (71 % / 21 %, press release of 9 Nov 2026): verified in research/A-stats-cabinets.md as platform telemetry and survey; spoken only, the slide projects no figure. "Le seul accent du dessin": panel text of the human decision; check against the final drawing. Stations and talks of the day: slides/usine/data/talks-y26.json (owner-validated, 23 Nov 2026); each `station` cue lights on the slide the station that the sentence names, with the window of its talks. Guard post "la cyber", ramp "intégration et déploiement continus" (the label says CI/CD) and "la production" are the three stations added to the drawing. "Les tests qui explosent, les agents en écrivent bien plus que nous": the speaker's own statement, no figure, no source. "Plus de deux [vulnérabilités] par semaine pour un système en production": the speaker's own figure; no public source gives a count per system in production. Public context for the trend, across all products and not per system: 48,185 CVE records published in 2025, a record, about 132 a day (count by Jerry Gamblin, reported by The Stack, 5 Jan 2026, https://www.thestack.technology/cves-in-2025-analysis/); 245 vulnerabilities added in 2025 to the CISA Known Exploited Vulnerabilities catalogue, about 4.7 a week, against 185 in 2024 (count by Cyble, reported by SecurityWeek, 5 Jan 2026, https://www.securityweek.com/cisa-kev-catalog-expanded-20-in-2025-topping-1480-entries/; the catalogue: https://www.cisa.gov/known-exploited-vulnerabilities-catalog). 2026 volumes: not checked.

### usine/small26 · 0:14 · 26 mots · coupe

- Première visite : les petites structures.
- Un assistant, branché sur tout.
- C'est simple, et ça marche. Jusqu'au jour où l'on se demande qui a donné quel accès.

### usine/startup26 · 0:16 · 29 mots · coupe

- Deuxième visite : les nouvelles startups.
- Un product owner, quelques AI builders, et une usine très autonome.
- Ce sont elles qui vous disent que tout s'est stabilisé.
- On y reviendra.

### usine/svc26 · 0:18 · 32 mots

- Troisième visite : les entreprises de services.
- Un cœur ancien, et de l'IA dans chaque ligne d'affaires.
- L'IT, elle, passe au spec-driven : on n'écrit plus le code d'abord, on écrit ce qu'on veut.

### usine/svc27 · 0:17 · 31 mots

- Et si je me projette en 2027, toujours chez elles :
- les écrans et les données dans un même graphe sémantique.
- C'est une projection : aucun standard publié ne relie encore les deux.

### usine/mfg26 · 0:28 · 54 mots

- Quatrième visite : les manufacturiers.
- Des cœurs anciens, et du shadow IT tout autour.
- L'IA du quotidien et le low-code se multiplient dans les équipes métier, en concurrence permanente avec le sur-mesure.
- Un cycle qui crée plus de besoins de gouvernance qu'il n'en règle.
- Alors l'IT bâtit des plateformes agentiques, et le métier se sert.

À confirmer (note en anglais du script) : Sentences 3 and 4: his abstract, word for word (dev-mtl.ca).

### usine/mfg27 · 0:19 · 33 mots

- Et en 2027 ? Le manuel d'assemblage aéronautique, en 3D.
- La pièce que vous voyez est fictive : un panneau de voilure générique.
- Mais l'idée est là : le manuel devient un objet que l'on manipule.

### usine/mfg27b · 0:10 · 15 mots · coupe

- Les mêmes pièces, à plat.
- C'est la fiche d'assemblage en 2D, celle que l'atelier connaît.

### usine/mfg27c · 0:08 · 14 mots · coupe

- Et le même manuel guide les mains de l'opérateur.
- Un seul manuel, trois lectures.

### usine/y27 · 0:32 · 54 mots

- 2027, donc : l'usine prend un corps.
- La 3D, la réalité augmentée et les robots entrent sur la ligne.
- Les modèles commencent à écrire de la 3D : Kimi 3D Make fin octobre, Fable 5.2 dix jours plus tard.
- Une usine virtuelle qui se rapproche du matériel.
- Tout cela porte une étiquette : projection, pas prévision.

À confirmer (note en anglais du script) : Kimi 3D Make (30 Oct 2026) then Fable 5.2 (9 Nov 2026): chronology verified in the research files, no causal link sourced; none is said. "Une usine virtuelle qui se rapproche du matériel": his words (brief/owner-verbatims.json).

### usine/small27 · 0:14 · 24 mots · coupe

- Même les petites structures : générer une pièce avec un modèle 3D trouvé sur Hugging Face, l'imprimer, l'assembler.
- Les modèles existent. L'usage, c'est ma projection.

### usine/brk · 0:29 · 53 mots

- Et c'est là que la ligne se rompt.
- Jusqu'ici, l'expérience utilisateur sortait de notre cycle de développement : on la concevait, on la codait, on la livrait.
- Avec A2UI et les MCP Apps, c'est l'agent qui dessine l'interface, à la demande.
- L'écran ne passe plus par notre chaîne.
- C'est ma lecture, pas une mesure.

À confirmer (note en anglais du script) : A2UI (Google, 15 Dec 2025) and ui:// / MCP Apps (spec of 26 Jan 2026): verified. That they break the continuity with the SDLC is the speaker's thesis. Pronunciation of "A2UI" to settle.

### usine/seg · 0:34 · 63 mots

- Il nous reste donc deux segments.
- D'un côté, l'IT et ses cœurs applicatifs.
- De l'autre, l'autonomie du métier.
- Entre les deux, ces interfaces dessinées par les agents : ce sont elles qui cousent.
- Et sur la couture, il y a quelqu'un : l'humain qui décide.
- Aligner ces deux segments, ce n'est pas fait. C'est le chantier.
- Et pour le mener, il faut parler de connaissance.

## Ingénierie de la connaissance · 8:03

### connaissance/inf · 0:42 · 80 mots

- Regardez la ligne : elle s'ouvre en deux boucles.
- Un infini.
- Pourquoi parler de connaissance devant des développeurs ?
- Parce qu'un agent ne sait que ce qu'on lui donne à lire.
- Et ce que sait une entreprise est rarement écrit quelque part.
- À gauche, la connaissance. À droite, les processus qui fabriquent nos produits.
- On ne refactore pas l'un sans l'autre.
- Et la boucle ne se ferme jamais : j'appelle ça le refactoring infini.
- Au croisement, le point orange : les graphes de connaissance.

### connaissance/y26 · 1:28 · 165 mots

- Revenons sur l'année.
- Nous métamorphosons notre cycle de production à une vitesse vertigineuse.
- Et nous, les développeurs, on en a vécu un épisode accéléré.
- Sur ce croquis, chaque capacité nouvelle, c'est une marche.
- Fin janvier, des plugins d'agent, dont un juridique.
- Dans les jours qui suivent, les valeurs du logiciel décrochent, et la presse parle de SaaSpocalypse.
- Et vous, vous en étiez où, en février ?
- En avril, Muse Spark chez Meta, puis DeepSeek V4 : le yoyo des prix continue.
- En mai et en juin, des agents qui, d'après leurs éditeurs, « rêvent ».
- En septembre, l'agent Muse, qui continue à travailler quand on ferme l'application.
- Fin septembre, Gemini 4. Fin octobre, Kimi, à poids ouverts.
- Je ne vous dis pas que l'un a causé l'autre. Je vous dis que ça n'arrête pas.
- Les dates sont réelles ; les hauteurs de ce croquis ne mesurent rien.
- Et les organisations ? Elles suivent. Avec inertie.
- Certains me disent : ça s'est stabilisé.
- Probablement, oui, en startup. Elles sont elles-mêmes dans le cycle.

À confirmer (note en anglais du script) : Dated events of decisions-connaissance.md §2 ("after" is never said as "because"; the press attributes the February drop to the plugins). "Agents dormants" (his term, on the frieze at 8 Sept): meaning not confirmed by him (three readings in that file); the narration does not use or define the term, it states the two dated facts ("Dreaming", 6 May and 4 June; the Muse agent, 8 Sept). "Yoyo des prix": word of his abstract. Owner rule: no product name for an AI agent in the narration ("agent IA", "assistant IA"); the January plugins are said without the product name, which stays on the slide as a dated public fact.

### connaissance/bpmn · 0:27 · 51 mots · coupe

- En grande entreprise, le cycle est différent.
- L'inertie y vient de la désorganisation : on tient des positions.
- Alors à quoi ressemble le refactoring infini, chez un grand industriel ?
- Premier pas : une IA redocumente les processus, en BPMN.
- Celui que vous voyez est fictif : le traitement d'une non-conformité, trois couloirs, sept tâches.

À confirmer (note en anglais du script) : The slide keeps the organisation generic ("un grand industriel"); so does the narration.

### connaissance/bpmn2 · 0:23 · 42 mots

- Un cran plus loin : dans ce BPMN, on marque chaque tâche.
- Celle-ci, délégable à un agent. Celle-là, non.
- Ici, cinq tâches sur sept passent à un agent.
- Les deux qui restent ? La retouche, à la main, et la décision.
- Elles restent humaines.

À confirmer (note en anglais du script) : On the drawing: tasks 1, 3, 4, 5, 7 are marked delegable; "Retoucher" and "Décider" stay human (scene.js).

### connaissance/field · 0:20 · 37 mots · coupe

- Maintenant, on dézoome.
- Trois mille processus, analysés et renforcés avec l'IA.
- Et à côté, un graphe qui relie les processus et les concepts.
- Trois mille, c'est le nombre de mon illustration : ce n'est le plan d'aucune entreprise.

### connaissance/zones · 0:21 · 41 mots

- Et ce graphe fait apparaître des zones de refactoring : là où processus et concepts se regroupent.
- On ne les traite pas toutes à la fois : on les prend une à une.
- C'est le graphe qui dit par où commencer, pas l'organigramme.

### connaissance/people · 0:20 · 38 mots · coupe

- Sous les processus, il y a les humains.
- Des cols blancs, des cols bleus.
- Et la même question pour chaque tâche : qui la fait demain ?
- Ce n'est pas une question technique. C'est pourtant à nous qu'on la pose.

### connaissance/scen · 0:43 · 81 mots

- Étape 1. Même technologie, deux choix.
- À gauche : la même production avec moins de postes, pour la rentabilité.
- Dans ce dessin, trois postes de cols blancs sur dix disparaissent ; les cols bleus ne bougent pas.
- Ce scénario-là sera rarement retenu.
- À droite, celui qu'on favorisera généralement : on garde tout le monde, et l'IA sert la croissance.
- En orange, celles et ceux qui travaillent avec un agent IA. Ce changement-là, il faut le gérer.
- C'est une illustration, pas le plan d'une entreprise.

À confirmer (note en anglais du script) : Owner request of 24 Nov 2026: A is rarely chosen, B (AI for growth) is generally preferred; said as 'rarely / generally', not as the only way. On the drawing (scene.js, view scen): A removes 3 of 10 white-collar positions and no blue-collar one, and is badged "Rarement retenu"; B is badged "Généralement favorisé" and carries "à gérer : le changement"; orange figures with a star = people with an AI agent (about 3 in 4 white collars, no blue collar yet). No percentage is written on the slide.

### connaissance/scenb · 0:13 · 23 mots · coupe

- Je me concentre donc sur ce scénario : le même effectif, plus d'avions.
- L'IA au service de la croissance, et tout le monde reste.

À confirmer (note en anglais du script) : Owner request of 24 Nov 2026: focus on B (B at the centre) before the robotic era. On the drawing (scene.js, view scenb): A is gone, B alone at the centre with its badge "Généralement favorisé", two rows of aircraft, no robot.

### connaissance/robots · 0:26 · 49 mots

- Étape 2 : c'est dans ce scénario qu'arrive l'ère robotique.
- En plus des IA, des robots pilotés par des IA rejoignent la ligne.
- Encore plus d'avions, avec les robots et tout le monde.
- Tout le monde n'a pas d'agent : environ trois cols blancs sur quatre, un col bleu sur deux.

À confirmer (note en anglais du script) : Owner request of 24 Nov 2026: robotics is shown in scenario B only. On the drawing (scene.js, view robots): B alone at the centre, six robots on the line, three rows of aircraft; orange figures with a star: 8 of 10 white collars and 5 of 10 blue collars. Scenario A is no longer drawn in this step.

### connaissance/collab · 0:58 · 111 mots · coupe

- Je reviens un instant à ce scénario sans les robots, du côté des cols blancs.
- Deux personnes, de deux équipes, dans le même processus : chacune travaille avec son agent.
- Entre agents, les protocoles existent. Entre humains qui utilisent chacun leur agent, tout reste à faire.
- C'est ce qui m'a conduit à créer h2a.
- Chacun tient un rôle défini, et dit quand son agent a travaillé : l'humain reste dans la boucle.
- Et dès que l'agent écrit dans une application, ici le MES, il manque encore une politique d'entreprise.
- Quel risque accepte-t-on ? Confiance, sécurité et, en aéronautique, conformité.
- Enfin, chaque décision est tracée, avec le contexte qui l'a fondée : pas de décision cachée.

À confirmer (note en anglais du script) : Owner request of 24 Nov 2026 (slides/connaissance/brainstorm-whitecollar/proposition.md). On the drawing (scene.js, view collab): right loop only, no robot; the fictional non-conformity process of view bpmn reduced to two lanes (quality, engineering); two white collars in orange, each with an agent badge, linked by an orange double arrow (same ink as the hand-over between the two lanes); the task Decide carries the human mark; the write to the MES goes through a gateway in dashes (the policy that is still to be written) and a log sheet (the trace). To confirm by the speaker: h2a is named in the narration only, not on the slide; 'the protocols exist' refers to MCP and A2A (sources in proposition.md).

### connaissance/onto · 0:22 · 40 mots · coupe

- Revenons au cœur : l'ontologie, les concepts du métier.
- L'avion, le sous-ensemble, la pièce, l'ordre de fabrication, la non-conformité, le fournisseur, qui livre des pièces et des sous-ensembles.
- Partagés par les humains et par les agents : le même vocabulaire pour tous.

### connaissance/layers · 0:31 · 60 mots

- Et c'est elle qui relie le produit, les processus, les applications et les données.
- Prenez une aile : c'est un article dans le PLM, une commande dans l'ERP et un ordre de fabrication dans le MES.
- Quand l'ontologie tient, un agent sait de quoi on parle.
- C'est moins spectaculaire qu'un nouveau modèle.
- C'est ce qui fait qu'il sert à quelque chose.

À confirmer (note en anglais du script) : Follows decisions-connaissance.md, step 11. On the drawing (scene.js, view layers): an aircraft in plan view with its wing in orange, one orange thread from the wing to one concept of the ontology (sub-assembly), then to the PLM (eBOM item), the ERP (purchase order), the MES (work order) and down to the final assembly block of a three-block chain (pre-assembly, final assembly, tests and delivery). To confirm: the wing is joined on the final assembly line; this is deduced from two public sources (the pre-assembly area prepares fuselage sections; the major components come together on the final line), no source says it in so many words. Generic aircraft: no programme, manufacturer or supplier is named.

### connaissance/roles · 0:21 · 39 mots

- D'où deux nouveaux rôles, en grande entreprise.
- L'architecte d'entreprise pour l'ontologie : il transforme les documents non structurés en graphe.
- Et l'architecte d'entreprise pour l'IA : il conçoit l'usine agentique du refactoring infini.
- Deux architectes. Ça tombe bien, c'est mon métier.

### connaissance/fin · 0:25 · 46 mots

- On revient à l'infini, et à la question que je vous laisse pour la journée.
- Et si le prochain grand chantier du développement, c'était l'ingénierie de la connaissance et de la délégation ?
- La connaissance, on vient d'en parler.
- La délégation, elle, suppose une chose : savoir décider.

À confirmer (note en anglais du script) : Second sentence: last sentence of the published abstract (French original; the English is a translation).

## Savoir décider · 5:48

### decision/blind · 1:23 · 160 mots

- Le frein de tous ces refactorings, c'est de savoir décider.
- Regardez la scène, à gauche.
- Cinq options impensables. Le président n'en lit aucune : « numéro trois ! »
- Élu pour diriger, pas pour lire.
- Et là, on s'est tous pris au jeu.
- L'agent propose A ou B. On n'a pas le temps de lire. On choisit A.
- Mais le vrai sujet, ce n'est pas de choisir vite.
- C'est la décision cachée : celle que l'agent a déjà prise, ou cadrée, pour nous, sans montrer l'enjeu.
- Derrière A ou B, il y a souvent une orientation produit, parfois une orientation technique.
- Si on ne la voit pas, on décide à l'aveugle.
- Et parfois, on finit par jeter : non pas la décision, mais le résultat de ce qu'on a décidé à l'aveugle, parce que la décision cachée ne nous convenait pas.
- Notre métier a changé : organiser, gérer la connaissance, évaluer les risques, décider.
- Et décider demande un temps de focus : comprendre notre intérêt dans chaque décision.

À confirmer (note en anglais du script) : Rewritten on 24 Nov 2026 from his request: the theme is the hidden decision and focus time; throwing the result away is one sentence, not the leitmotiv ("parfois on jette non pas la décision, mais le résultat de ce pour quoi on a pris la décision à l'aveugle, parce que la décision cachée ne nous convenait pas"). First sentence and "on s'est tous pris au jeu": his words. Sentences 2 and 3 quote the clip shown on the left (subtitles of the slide); the film is not named aloud. The clip plays muted under the narration; he turns its sound on himself (S) if he lets it play alone. "Organiser, gérer la connaissance, évaluer les risques, décider": his abstract.

### decision/decide · 1:39 · 186 mots

- Je vous montre une vraie décision cachée.
- Je développe un remote control pour ma propre CLI : c'est mon produit.
- En plein travail, un agent me demande de contresigner un contrat.
- Des identifiants, des révisions, deux empreintes recalculées.
- Et à la fin : « Acceptez-vous ce couple comme contrat WET-2.1 contresigné ? »
- Avec une option recommandée, bien sûr : oui, je contresigne.
- Ce que la question ne dit pas : cette option réactive une double authentification, toutes les huit heures.
- C'est une décision produit, et l'ergonomie de mon produit n'est nulle part dans la question.
- À droite, la même décision, rendue visible.
- Une question simple, un schéma, trois options.
- Là, je peux répondre.
- J'ai pris B, par défaut : une fois par appareil.
- Avec un commentaire : configurable selon l'environnement, et une contre-mesure de sécurité, un contrôle comportemental des adresses IP.
- Et en bas, ce que l'humain apporte.
- Du temps : deux minutes, annoncées.
- Du focus : une question à la fois, en comprenant mon intérêt dans la décision.
- Et une posture : décider, reporter, demander, ou déléguer.
- Il y a encore du progrès à faire sur la façon dont les IA nous posent les questions.

À confirmer (note en anglais du script) : Rewritten on 24 Nov 2026 from his request. Left = the hidden decision, a product decision: he is building a remote control for his own CLI, the proposed option turns a 2FA back on every 8 hours without weighing product ergonomics (his statement). The quoted question is on the slide word for word (content.json, `b.ai.text`). His answer is now said: B by default, with a comment (configurable per environment + a security counter-measure, behavioural IP protection): his statement of 24 Nov; "contrôle comportemental des adresses IP" renders his "sécurisation comportementale d'IP". The cue ticks B on the word "défaut" / "default". Link between the rule named in the question and the 8-hour re-enrolment: not found in public files (D2). "2 minutes": taken from his dossier (D6). Pronunciation of "WET-2.1" to settle.

### decision/count · 1:25 · 164 mots

- Alors j'ai compté, dans mes propres sessions de 2026.
- Cinq mille soixante décisions que mes agents m'ont demandées.
- En moyenne sur l'année : près de dix-neuf par jour travaillé.
- Et la tendance d'aujourd'hui, depuis octobre : cinquante-sept par jour travaillé.
- Quatre sur cinq sont des questions simples : quelques options, une réponse dans le fil.
- Et ces questions simples, c'est surtout du build et du run : fabriquer le logiciel, puis l'exploiter.
- Les autres passent par un dossier de décision : un document à lire avant de trancher.
- Là, c'est l'inverse : trois sur quatre sont des décisions de design, produit ou technique.
- Un constat, au passage : en opérationnel, les IA posent davantage de questions, parfois en contradiction avec le harnais : merger, passer en production, malgré un périmètre bien défini.
- Et quand l'agent me recommandait une option, je ne l'ai suivie que deux fois sur trois.
- C'est un comptage local, par heuristiques : un ordre de grandeur.
- Mais il dit une chose : décider est devenu une part réelle de mon travail.

À confirmer (note en anglais du script) : Rewritten on 24 Nov 2026 after his feedback on the view: the statistics are a mosaic, form (simple question / decision dossier) by nature (design / build / run / not classified); no monthly figure, no acceleration claim ("one decision every thirteen minutes since October" is no longer said: the view shows no month). Figures from slides/decision/data/decisions-2026.json: totals.all 5060; perWorkingDay 18.7 (average over the year, sentence 3); highlights.lastTwoMonths.perWorkingDay 57.4 (3157 decisions over 55 active days since 2026-10-01, sentence 4: his request of 24 Nov to give today's trend per worked day instead of minutes per decision); simple questions 4193 of 5060 (83 %, "quatre sur cinq"); simple questions: build 1374 + run 1180 = 2554 of 4193 (61 %, "surtout"), design 1049 (25 %); dossiers: design 645 of 867 (74 %, "trois sur quatre"); highlights.nativeQuestions.recommendedFollowedShareUnique 0.669 = 1176 followed of 1758 unique decisions that had a recommended option and a recorded outcome ("deux fois sur trois"; re-asked dialogs are chained into one decision; 67 % is a floor; the per-dialog figure was 0.588, formerly said "six fois sur dix"). Sentence 9 is his remark, said as an observation: operationally the AIs ask more questions, sometimes in contradiction with the harness (merge, production) although the scopes were well defined; it is not measured (operationalSplit.scopeContradiction: "not measured"). Build / run is a keyword heuristic (87 % agreement on a blind sample; both slightly over-estimated). A working day is a day with at least one message from him.

### decision/spec · 0:28 · 53 mots

- Une fois l'orientation décidée, on a restructuré ce qu'il faut pour déléguer.
- La décision devient une spec.
- La spec devient un plan, découpé en lots.
- Et je valide chaque étape : ce sont les marques orange.
- Certains appellent ça le spec-driven development.
- Moi, j'appelle ça savoir ce qu'on a décidé avant de le construire.

### decision/build · 0:52 · 99 mots

- Ensuite, les agents construisent. Pendant des semaines.
- Un conductor exécute le plan : c'est un programme, pas une personne.
- Il lance les agents lot après lot, il repère celui qui se bloque, il le relance.
- Et l'humain reste aux points de décision.
- Quand ça dérape, on revient à la décision, pas au code.
- Le nombre d'agents et la durée, ici, sont une illustration.
- Un repère, dans une enquête auprès d'équipes en production : soixante-huit pour cent des agents exécutent au plus dix étapes avant qu'un humain intervienne.
- L'usine tourne. Mais on la regarde tourner.
- Reprenons maintenant cette architecture, celle du tableau.

À confirmer (note en anglais du script) : Survey: Pan et al., "Measuring Agents in Production", arXiv 2512.04123 ("68% execute at most 10 steps before human intervention"), quoted in the slide panel.

## Déléguer, gérer son usine · 3:01

### delegation/graph · 0:27 · 49 mots

- Cette architecture, c'est un graphe.
- Des entités : des librairies, des dépôts, des commits, des specs, des user stories, des services cloud, des décisions.
- Et des relations typées : précise, implémente, dépend de, décidée par.
- Les noms que vous voyez sont publics : ce sont mes librairies, sur npm et sur GitHub.

### delegation/two · 1:19 · 149 mots

- Deux apports, cette année, d'Andrej Karpathy. Le rapprochement, c'est ma lecture, pas la sienne.
- En avril, le LLM Wiki : une base de connaissance que le modèle écrit et entretient.
- Il écrit : « the wiki is a persistent, compounding artifact ».
- Moi, j'y lis une ontologie. Et je publie une librairie pour ça : engram.
- Le 2 octobre, un message : « We'll be spending a lot more time trying to understand the outputs of language models. »
- Autrement dit : nous allons passer beaucoup plus de temps à comprendre ce que produisent les modèles.
- Et il nomme quatre formats : une écriture contrôlée, des diagrammes, des pages HTML, des vidéos explicatives.
- L'écriture contrôlée, c'est l'ASD-STE100 : l'anglais simplifié de l'aéronautique, né dans les années quatre-vingt.
- Le manuel d'assemblage, encore lui.
- Pour ça aussi, je publie une librairie : Focus.
- Elle sert à ça : donner un temps à chaque décision, deux minutes par question, et l'illustrer avec des diagrammes clairs.

À confirmer (note en anglais du script) : LLM Wiki gist (4 Apr 2026) and the X post of 2 Oct 2026 (00:37 UTC), whose primary text is read on the slide: both quotations exact per decisions-delegation.md. "Ontologies = LLM Wiki" and "Décisions = ASD-STE100" are the speaker's reading. "80%" in the post softens an instruction: it is not a figure and is not said. ASD-STE100 is a standard for English. Focus: the last two sentences (24 Nov 2026) say what the library is for, in his words: the time, and clear diagrams; "two minutes per question" is the reading budget shown on the decision slide.

### delegation/manage · 0:27 · 49 mots

- Reculons.
- Vu de loin, ce graphe n'est qu'un tableau dans l'usine.
- Le développeur structure sa connaissance.
- Il co-conçoit avec un modèle.
- Il décide les orientations.
- Puis il délègue à un conductor.
- Il ne code plus son usine : il la pilote.
- C'est un changement de métier, pas un changement d'outil.

### delegation/dry · 0:25 · 46 mots · coupe

- Et à force de déléguer à des dizaines d'agents, il découvre un métier de gestionnaire.
- Des tokens, du calcul, du réseau.
- Et ça s'épuise : la pénurie.
- Ces jauges sont une illustration, pas une mesure.
- Mais demandez autour de vous qui a touché un quota cette semaine.

### delegation/org · 0:23 · 43 mots

- Alors il s'organise : des budgets, des files d'attente, des priorités.
- Le développeur est le premier à affronter cette gestion-là.
- Et quand elle est organisée, le gain est réel : c'est mon point de vue, pas un chiffre.
- Voilà pour ma lecture. Maintenant, la journée.

À confirmer (note en anglais du script) : "Le gain est réel": the speaker's view, no figure on stage. Commit totals include agent-written commits (bio slide small print).

## La journée · 2:06

### journee/timeline · 0:53 · 92 mots

- Cette ligne, c'est le temps.
- De 1994, mon livre, à novembre 2026 : des textes clés, une sélection.
- Leur densité n'est pas une mesure : c'est mon choix.
- En dessous, deux séries mesurées.
- Les modèles notables recensés par Epoch AI : autour de cent dix par an depuis 2023.
- Pas d'accélération. Donc non, il n'en sort pas de plus en plus.
- Ce qui accélère, c'est leur autonomie : ce qu'un agent sait tenir tout seul.
- L'horizon de tâche mesuré par METR double en 218 jours, puis 150, puis 114.
- C'est cette courbe-là qui déplace nos métiers.

À confirmer (note en anglais du script) : Wording of the slide: "~110 par an depuis 2023, pas d'accélération" and "il double en 218, 150, puis 114 jours". Model releases do not accelerate; agent autonomy does. The 63-day partial window is not said. No "5 h → 40 h" comparison.

### journee/concepts · 0:08 · 13 mots · coupe

- De ces textes sortent seize concepts.
- Vous allez les entendre toute la journée.

### journee/graph · 0:11 · 19 mots

- Reliés entre eux, ils forment un graphe : celui de la journée.
- Encore un : vous aurez compris que j'aime ça.

### journee/talks · 0:32 · 61 mots

- Et chaque intervention d'aujourd'hui s'y accroche.
- À dix heures, le context engineering, avec Thomas Salmon.
- À treize heures quinze, les sept principes d'ingénierie agentique de Carl Lapierre, et la supply chain avec Dwayne McDaniel.
- Et à seize heures quinze, Sébastien Castiel pose la question qui fâche.
- Si un agent IA écrit le code, qu'est-ce qui fait encore de moi un développeur ?

À confirmer (note en anglais du script) : Times, names and titles from engram/speakers-2026.json (22 talks; five are named, the choice is the draft's). The last sentence paraphrases Sébastien Castiel's title, which names a product ("Si Claude écrit le code, qu'est-ce qui fait encore de moi un développeur?"): owner rule, the narration says "un agent IA"; the exact title is on the slide.

### journee/agenda · 0:23 · 39 mots

- Voici l'agenda complet.
- Je vous laisse avec deux questions.
- Qui écrit le manuel ?
- Et qui décide ?
- Posez-les à chaque intervenant.
- Vous êtes développeurs : vous l'avez vu venir avant les autres.
- Soyez les éclaireurs.
- Merci, et bonne journée à /dev/mtl.

## Trame de clics · 30:30 en français, 27:58 en anglais

Tout ce qui fait avancer les slides, dans l'ordre, accroché au texte. Le lecteur la recalcule à chaque changement d'ordre (`Presenter.clicks()`) ; la version de l'ordre par défaut est dans `dist/click-track.json` (français et anglais). Temps depuis le début, à vitesse 1, sans enregistrement ; un changement de slide compte la transition du deck (colonne « Avant »).

Le lecteur suit cette trame comme un plan : un chapitre qui démarre en retard rend le temps sur son silence de fin (au plus 0,65 s), un chapitre en avance attend (au plus 1 s).

| Temps FR | Temps EN | Chapitre | Action | Accrochée à | Durée du chapitre | Avant |
|---|---|---|---|---|---|---|
| 0:00 | 0:00 | ouverture/conf | le chapitre s'affiche | départ | 13.3 s |  |
| 0:13 | 0:13 | ouverture/titre | le chapitre s'affiche | après « suivant » | 10.2 s |  |
| 0:24 | 0:22 | ouverture/qui | le chapitre s'affiche | après « suivant » | 7.0 s |  |
| 0:33 | 0:31 | bio/1994 | le chapitre s'affiche | après « suivant » | 28.8 s | 2.3 s |
| 0:33 | 0:31 |  | message au slide : anim walk | avant la première phrase |  |  |
| 0:33 | 0:32 |  | message au slide : play | phrase 1 + 0.3 s (mot 1) : « 1994. J'ai dix-sept ans, et un livre inspirant… » |  |  |
| 0:43 | 0:41 |  | image figée (la phrase se termine) | phrase 2 + 1.5 s (mot 3) : « Dedans, une machine apprend à lire des chiffre… » |  |  |
| 1:02 | 0:57 |  | image relâchée | phrase 4 + 3.1 s (mot 5) : « C'est là que ça s'allume. » |  |  |
| 1:03 | 0:59 |  | le slide passe seul à la période suivante | phrase 4 + 4.9 s (mot 5) : « C'est là que ça s'allume. » |  |  |
| 1:03 | 0:59 | bio/2002 | le chapitre s'affiche | arrivée seule | 16.7 s |  |
| 1:13 | 1:09 |  | image figée (la phrase se termine) | phrase 2 + 3.1 s (mot 7) : « Dans un labo de traitement du langage, je renc… » |  |  |
| 1:20 | 1:14 |  | image relâchée | phrase 3 + 4.6 s (mot 8) : « Vingt-quatre ans plus tard, on se retrouve ici… » |  |  |
| 1:21 | 1:15 |  | le slide passe seul à la période suivante | phrase 3 + 6.1 s (mot 8) : « Vingt-quatre ans plus tard, on se retrouve ici… » |  |  |
| 1:21 | 1:15 | bio/2008 | le chapitre s'affiche | arrivée seule | 13.2 s |  |
| 1:30 | 1:24 |  | image figée (la phrase se termine) | phrase 2 + 3.1 s (mot 6) : « La prod, l'architecture, les programmes : pour… » |  |  |
| 1:35 | 1:27 |  | image relâchée | phrase 2 + 7.9 s (mot 14) : « La prod, l'architecture, les programmes : pour… » |  |  |
| 1:36 | 1:28 |  | le slide passe seul à la période suivante | phrase 2 + 9.4 s (mot 14) : « La prod, l'architecture, les programmes : pour… » |  |  |
| 1:36 | 1:28 | bio/2016 | le chapitre s'affiche | arrivée seule | 26.0 s |  |
| 1:47 | 1:39 |  | image figée (la phrase se termine) | phrase 2 + 5.2 s (mot 11) : « Les transformeurs arrivent : pas assez mûrs po… » |  |  |
| 2:02 | 1:50 |  | image relâchée | phrase 4 + 9.5 s (mot 18) : « Puis la Justice : encore du NLP, et on libère … » |  |  |
| 2:04 | 1:51 |  | le slide passe seul à la période suivante | phrase 4 + 11.0 s (mot 18) : « Puis la Justice : encore du NLP, et on libère … » |  |  |
| 2:04 | 1:51 | bio/2022 | le chapitre s'affiche | arrivée seule | 14.7 s |  |
| 2:11 | 1:59 |  | image figée (la phrase se termine) | phrase 2 + 3.0 s (mot 5) : « Architecture pour la séparation de l'A220, de … » |  |  |
| 2:18 | 2:05 |  | image relâchée | phrase 3 + 4.3 s (mot 7) : « Et je pivote, à nouveau, vers l'IA. » |  |  |
| 2:20 | 2:07 |  | le slide passe seul à la période suivante | phrase 3 + 5.8 s (mot 7) : « Et je pivote, à nouveau, vers l'IA. » |  |  |
| 2:20 | 2:07 | bio/2025 | le chapitre s'affiche | arrivée seule | 11.5 s |  |
| 2:26 | 2:13 |  | image figée (la phrase se termine) | phrase 3 + 0.6 s (mot 1) : « Mon unité de mesure : une année de production … » |  |  |
| 2:31 | 2:17 |  | image relâchée | phrase 3 + 5.5 s (mot 10) : « Mon unité de mesure : une année de production … » |  |  |
| 2:33 | 2:19 |  | le slide passe seul à la période suivante | phrase 3 + 7.0 s (mot 10) : « Mon unité de mesure : une année de production … » |  |  |
| 2:33 | 2:19 | bio/2026 | le chapitre s'affiche | arrivée seule | 18.9 s |  |
| 2:55 | 2:39 | usine/y22 | le chapitre s'affiche | après « suivant » | 41.5 s | 1.2 s |
| 3:36 | 3:14 | usine/y25 | le chapitre s'affiche | après « suivant » | 29.1 s |  |
| 4:06 | 3:40 | usine/y26 | le chapitre s'affiche | après « suivant » | 196.2 s |  |
| 4:06 | 3:40 |  | message au slide : station | avant la première phrase |  |  |
| 4:15 | 3:48 |  | message au slide : station | phrase 1 + 9.3 s (mot 18) : « Et maintenant, 2026. On va passer un peu de te… » |  |  |
| 4:24 | 3:57 |  | message au slide : station | phrase 3 + 0.6 s (mot 1) : « Regardez à gauche : ce qui entre, ce sont des … » |  |  |
| 4:31 | 4:02 |  | message au slide : station | phrase 4 + 0.8 s (mot 2) : « À l'entrée, un poste de garde : la cyber contr… » |  |  |
| 4:36 | 4:07 |  | message au slide : station | phrase 5 : « Au centre, la boucle de production : des agent… » |  |  |
| 4:46 | 4:15 |  | message au slide : station | phrase 6 + 3.0 s (mot 6) : « Qu'est-ce qui les tient sur la ligne ? Le harn… » |  |  |
| 5:02 | 4:31 |  | message au slide : station | phrase 9 : « Et autour, tout ce dont on ne parlait pas il y… » |  |  |
| 5:21 | 4:47 |  | message au slide : station | phrase 11 + 6.0 s (mot 12) : « Des identités non humaines : un badge par agen… » |  |  |
| 5:26 | 4:53 |  | message au slide : station | phrase 12 + 4.8 s (mot 9) : « Du GraphRAG : la mémoire de l'usine, affichée … » |  |  |
| 5:37 | 5:01 |  | message au slide : station | phrase 14 + 0.0 s (mot 0) : « Et du FinOps, parce que le token est devenu un… » |  |  |
| 5:44 | 5:06 |  | message au slide : station | phrase 15 + 0.6 s (mot 1) : « À la sortie, la rampe : intégration et déploie… » |  |  |
| 5:57 | 5:17 |  | message au slide : station | phrase 17 + 0.8 s (mot 2) : « Et au bout, la production. » |  |  |
| 6:07 | 5:25 |  | message au slide : station | phrase 19 : « Aucun de ces chantiers ne relève de la filière… » |  |  |
| 6:21 | 5:39 |  | message au slide : station | phrase 21 + 0.5 s (mot 1) : « Et là, en orange : c'est le seul accent de tou… » |  |  |
| 6:35 | 5:51 |  | message au slide : station | phrase 23 : « Je sais, le mot usine peut faire grincer des d… » |  |  |
| 7:22 | 6:32 | usine/small26 | le chapitre s'affiche | après « suivant » | 14.5 s |  |
| 7:36 | 6:45 | usine/startup26 | le chapitre s'affiche | après « suivant » | 16.3 s |  |
| 7:36 | 6:45 |  | message au slide : station | avant la première phrase |  |  |
| 7:39 | 6:48 |  | message au slide : station | phrase 1 + 2.5 s (mot 5) : « Deuxième visite : les nouvelles startups. » |  |  |
| 7:45 | 6:54 |  | message au slide : station | phrase 2 + 5.4 s (mot 11) : « Un product owner, quelques AI builders, et une… » |  |  |
| 7:50 | 6:58 |  | message au slide : station | phrase 4 : « On y reviendra. » |  |  |
| 7:53 | 7:02 | usine/svc26 | le chapitre s'affiche | après « suivant » | 17.6 s |  |
| 7:53 | 7:02 |  | message au slide : station | avant la première phrase |  |  |
| 8:01 | 7:08 |  | message au slide : station | phrase 2 + 4.8 s (mot 10) : « Un cœur ancien, et de l'IA dans chaque ligne d… » |  |  |
| 8:10 | 7:18 | usine/svc27 | le chapitre s'affiche | après « suivant » | 17.5 s |  |
| 8:28 | 7:32 | usine/mfg26 | le chapitre s'affiche | après « suivant » | 28.4 s |  |
| 8:56 | 7:55 | usine/mfg27 | le chapitre s'affiche | après « suivant » | 19.1 s |  |
| 9:15 | 8:12 | usine/mfg27b | le chapitre s'affiche | après « suivant » | 9.5 s |  |
| 9:25 | 8:22 | usine/mfg27c | le chapitre s'affiche | après « suivant » | 8.2 s |  |
| 9:33 | 8:29 | usine/y27 | le chapitre s'affiche | après « suivant » | 32.2 s |  |
| 10:05 | 8:57 | usine/small27 | le chapitre s'affiche | après « suivant » | 13.9 s |  |
| 10:19 | 9:11 | usine/brk | le chapitre s'affiche | après « suivant » | 29.0 s |  |
| 10:48 | 9:38 | usine/seg | le chapitre s'affiche | après « suivant » | 33.9 s |  |
| 10:48 | 9:38 |  | message au slide : station | avant la première phrase |  |  |
| 10:51 | 9:41 |  | message au slide : station | phrase 1 + 2.8 s (mot 6) : « Il nous reste donc deux segments. » |  |  |
| 10:55 | 9:46 |  | message au slide : station | phrase 3 : « De l'autre, l'autonomie du métier. » |  |  |
| 11:25 | 10:13 | connaissance/inf | le chapitre s'affiche | après « suivant » | 42.4 s | 2.7 s |
| 12:07 | 10:52 | connaissance/y26 | le chapitre s'affiche | après « suivant » | 88.5 s |  |
| 13:35 | 12:14 | connaissance/bpmn | le chapitre s'affiche | après « suivant » | 27.5 s |  |
| 14:03 | 12:39 | connaissance/bpmn2 | le chapitre s'affiche | après « suivant » | 23.2 s |  |
| 14:26 | 13:02 | connaissance/field | le chapitre s'affiche | après « suivant » | 20.2 s |  |
| 14:46 | 13:20 | connaissance/zones | le chapitre s'affiche | après « suivant » | 21.4 s |  |
| 15:08 | 13:37 | connaissance/people | le chapitre s'affiche | après « suivant » | 20.4 s |  |
| 15:28 | 13:55 | connaissance/scen | le chapitre s'affiche | après « suivant » | 43.3 s |  |
| 16:12 | 14:35 | connaissance/scenb | le chapitre s'affiche | après « suivant » | 12.6 s |  |
| 16:24 | 14:46 | connaissance/robots | le chapitre s'affiche | après « suivant » | 26.5 s |  |
| 16:51 | 15:09 | connaissance/collab | le chapitre s'affiche | après « suivant » | 58.2 s |  |
| 17:49 | 16:09 | connaissance/onto | le chapitre s'affiche | après « suivant » | 21.6 s |  |
| 18:10 | 16:29 | connaissance/layers | le chapitre s'affiche | après « suivant » | 31.3 s |  |
| 18:42 | 16:59 | connaissance/roles | le chapitre s'affiche | après « suivant » | 21.0 s |  |
| 19:03 | 17:18 | connaissance/fin | le chapitre s'affiche | après « suivant » | 24.5 s |  |
| 19:29 | 17:43 | decision/blind | le chapitre s'affiche | après « suivant » | 83.1 s | 2.1 s |
| 20:52 | 19:00 | decision/decide | le chapitre s'affiche | après « suivant » | 99.0 s |  |
| 21:52 | 19:58 |  | message au slide : next (coche) | phrase 12 + 1.4 s (mot 3) : « J'ai pris B, par défaut : une fois par apparei… » |  |  |
| 22:31 | 20:32 | decision/count | le chapitre s'affiche | après « suivant » | 85.4 s |  |
| 23:57 | 21:53 | decision/spec | le chapitre s'affiche | après « suivant » | 28.4 s |  |
| 24:25 | 22:18 | decision/build | le chapitre s'affiche | après « suivant » | 51.9 s |  |
| 25:20 | 23:13 | delegation/graph | le chapitre s'affiche | après « suivant » | 26.9 s | 2.7 s |
| 25:47 | 23:34 | delegation/two | le chapitre s'affiche | après « suivant » | 79.0 s |  |
| 27:06 | 24:46 | delegation/manage | le chapitre s'affiche | après « suivant » | 27.3 s |  |
| 27:33 | 25:14 | delegation/dry | le chapitre s'affiche | après « suivant » | 24.8 s |  |
| 27:58 | 25:34 | delegation/org | le chapitre s'affiche | après « suivant » | 23.2 s |  |
| 28:24 | 25:58 | journee/timeline | le chapitre s'affiche | après « suivant » | 53.0 s | 2.7 s |
| 29:17 | 26:48 | journee/concepts | le chapitre s'affiche | après « suivant » | 7.7 s |  |
| 29:24 | 26:56 | journee/graph | le chapitre s'affiche | après « suivant » | 10.8 s |  |
| 29:35 | 27:07 | journee/talks | le chapitre s'affiche | après « suivant » | 31.9 s |  |
| 30:07 | 27:35 | journee/agenda | le chapitre s'affiche | après « suivant » | 22.6 s |  |
| 30:30 | 27:58 |  | fin du fil | phrase 8 + 3.7 s (mot 6) : « Merci, et bonne journée à /dev/mtl. » |  |  |

Entre deux chapitres d'un même slide, l'action est toujours « suivant » pressé par l'autopilote à la fin du chapitre (non répété dans le tableau), sauf dans la bio, qui avance seule.

## Texte anglais correspondant

### ouverture/conf · 0:13

- Good morning, everyone, and welcome to /dev/mtl 2026.
- Three tracks, and all the faces of the day: we will come back to them.

### ouverture/titre · 0:09

- This morning: from code to decision. Developers, the scouts of AI?
- Keep the question mark in mind.

### ouverture/qui · 0:07

- First, who I am.
- For me, it all starts with a book.

### bio/1994 · 0:26

- 1994. I am seventeen, with an inspiring book in my hands: Haykin, Neural Networks.
- In it, a machine learns to read handwritten digits: the work of Yann LeCun.
- A neuron, weights, an error you send back down the gradient: at seventeen, that is perfectly understandable.
- That is where it lights up.

### bio/2002 · 0:14

- 2002: a master's in AI, and here I am, an armament engineer.
- In a language-processing lab, I meet Cédric.
- Twenty-four years later, here we both are.

### bio/2008 · 0:12

- 2008: I switch to IT. With a tie.
- Operations, architecture, programmes: for the Navy, the fire brigades, the border police.

### bio/2016 · 0:22

- 2016: the tie flies off. The AI lab of the Interior.
- Transformers arrive: not mature enough to write our memos.
- Open code from 2017: matchID, HistoVec.
- Then Justice: NLP again, and we release court decisions as open data, with Judilibre.

### bio/2022 · 0:14

- 2022: I cross the Atlantic, heading for Montréal.
- Architecture for the A220 carve-out, from Bombardier to Airbus.
- And I pivot to AI, again.

### bio/2025 · 0:10

- Mid-2025, freelance.
- Enterprise architecture, AI around aircraft.
- My unit of measure: one year of output before AI.

### bio/2026 · 0:17

- And then I changed my method.
- Between 2025 and 2026, my output was multiplied by more than ten, agents included.
- In my spare time.
- How? That is this morning's subject.

### usine/y22 · 0:36

- My answer fits in one word: a factory. Humans decide, agents build.
- Let me walk you through it at four dates.
- 2022: software is built by hand.
- Humans at every station: spec, code, review, deployment.
- It is slow. But it is readable: we know who did what, and we know what it costs.
- And ChatGPT is not out yet: it arrives in late November, almost four years ago to the day.

### usine/y25 · 0:26

- Late 2025. That was the last edition of /dev/mtl.
- A copilot at every station.
- Code gets faster, everyone is happy.
- And then look at review: it piles up.
- Telemetry from a vendor, Faros, measures a median review time multiplied by five.
- We produced faster. We did not decide faster.

### usine/y26 · 2:52

- And now, 2026. We will spend a little time here, because this is where we are.
- The principle fits in one sentence: humans set the intent and govern, agents run the loop.
- Look on the left: what comes in is intent, specs.
- At the entrance, a guard post: cyber checks everything that comes through.
- In the centre, the production loop: agents write, test, review, start again.
- What keeps them on the line? The harness.
- The harness, to me, is the assembly manual of the factory.
- For each agent: its tools, its permissions, its steps, its budget, and the moment it must stop.
- And around it, everything we did not talk about two years ago.
- An MCP gateway: a controlled door between the agents and their tools.
- Non-human identities: one badge per agent, which can be taken away.
- GraphRAG: the memory of the factory, up on the wall.
- Agent evaluation: a test gantry on the line, because an agent that seems to work is not enough.
- And FinOps, because the token has become a raw material.
- At the exit, the ramp: continuous integration and deployment.
- There, tests explode: agents write far more of them than we do.
- And at the end, production.
- There, vulnerabilities explode: more than two a week for a system in production.
- None of these undertakings belongs to the historical AI track.
- They belong to those who know how to design systems and reason about risk. You, that is.
- And there, in orange: the only accent in the whole drawing, and that is no accident.
- The human no longer reviews everything. The human decides where it counts.
- I know, the word factory can make people wince.
- I use it in Toyota's sense: when something is wrong, the line stops and calls a human.
- According to GitHub, in September, agents opened more than forty percent of pull requests.
- And according to Gartner, seventy-one percent of organizations want to deploy agentic systems within a year.
- Twenty-one percent have governance in place.
- A fifty-point gap. That is our subject.
- Now, this factory does not look the same from one company to the next. Four quick visits.

### usine/small26 · 0:13

- First visit: small businesses.
- One assistant, wired into everything.
- It is simple, and it works. Until the day someone asks who granted which access.

### usine/startup26 · 0:17

- Second visit: the new startups.
- A product owner, a few AI builders, and a very autonomous factory.
- They are the ones telling you everything has stabilized.
- We will come back to that.

### usine/svc26 · 0:16

- Third visit: service companies.
- A legacy core, and AI in every business line.
- IT, for its part, goes spec-driven: we no longer write the code first, we write what we want.

### usine/svc27 · 0:15

- And if I project to 2027, still with them:
- screens and data in one semantic graph.
- It is a projection: no published standard links the two yet.

### usine/mfg26 · 0:23

- Fourth visit: manufacturers.
- Legacy cores, and shadow IT all around them.
- Everyday AI and low-code multiply in business teams, in permanent competition with custom software.
- A cycle that creates more governance needs than it settles.
- So IT builds agentic platforms, and the business serves itself.

### usine/mfg27 · 0:17

- And in 2027? The aero assembly manual, in 3D.
- The part you see is fictional: a generic wing panel.
- But the idea is there: the manual becomes an object you handle.

### usine/mfg27b · 0:09

- The same parts, flat.
- This is the 2D assembly sheet, the one the shop floor knows.

### usine/mfg27c · 0:07

- And the same manual guides the operator's hands.
- One manual, three readings.

### usine/y27 · 0:28

- 2027, then: the factory gets a body.
- 3D, augmented reality and robots join the line.
- Models are starting to write 3D: Kimi 3D Make in late October, Fable 5.2 ten days later.
- A virtual factory that moves closer to hardware.
- All of this carries a label: projection, not forecast.

### usine/small27 · 0:14

- Even small businesses: generate a part with a 3D model found on Hugging Face, print it, assemble it.
- The models exist. The use is my projection.

### usine/brk · 0:27

- And this is where the line breaks.
- Until now, the user experience came out of our development life cycle: we designed it, coded it, shipped it.
- With A2UI and MCP Apps, the agent draws the interface, on demand.
- The screen no longer goes through our line.
- This is my reading, not a measurement.

### usine/seg · 0:32

- So we are left with two segments.
- On one side, IT and its application cores.
- On the other, business autonomy.
- Between the two, those agent-drawn interfaces: they do the stitching.
- And on the seam, there is someone: the human who decides.
- Aligning these two segments is not done. It is the work ahead.
- And to carry it out, we need to talk about knowledge.

### connaissance/inf · 0:39

- Look at the line: it opens into two loops.
- An infinity sign.
- Why talk about knowledge to developers?
- Because an agent only knows what it is given to read.
- And what a company knows is rarely written down anywhere.
- On the left, knowledge. On the right, the processes that make our products.
- You do not refactor one without the other.
- And the loop never closes: I call it infinite refactoring.
- At the crossing, the orange dot: knowledge graphs.

### connaissance/y26 · 1:22

- Let us go back over the year.
- We are transforming our production cycle at a dizzying speed.
- And we developers lived through an accelerated episode of it.
- On this sketch, each new capability is a step.
- Late January, agent plugins, one of them legal.
- In the days that follow, software stocks drop, and the press talks of a SaaSpocalypse.
- And you, where were you in February?
- In April, Muse Spark at Meta, then DeepSeek V4: the price yo-yo goes on.
- In May and June, agents that, in their vendors' word, "dream".
- In September, the Muse agent, which keeps working after you close the app.
- Late September, Gemini 4. Late October, Kimi, with open weights.
- I am not telling you one caused the other. I am telling you it does not stop.
- The dates are real; the heights of this sketch measure nothing.
- And organizations? They follow. With inertia.
- Some tell me: it has stabilized.
- Probably, yes, in a startup. They are themselves inside the cycle.

### connaissance/bpmn · 0:25

- In a large company, the cycle is different.
- Inertia there comes from disorganization: positions are held.
- So what does infinite refactoring look like at a large manufacturer?
- First step: an AI re-documents the processes, in BPMN.
- The one you see is fictional: handling a non-conformity, three lanes, seven tasks.

### connaissance/bpmn2 · 0:22

- One notch further: in this BPMN, we mark each task.
- This one can go to an agent. That one cannot.
- Here, five tasks out of seven go to an agent.
- The two that remain? The rework, by hand, and the decision.
- They stay human.

### connaissance/field · 0:18

- Now we zoom out.
- Three thousand processes, analysed and strengthened with AI.
- And beside them, a graph that links processes and concepts.
- Three thousand is the number of my illustration: it is no company's plan.

### connaissance/zones · 0:18

- And this graph reveals refactoring zones: where processes and concepts cluster.
- We do not tackle them all at once: we take them one at a time.
- The graph says where to start, not the org chart.

### connaissance/people · 0:18

- Under the processes, there are the people.
- White collars, blue collars.
- And the same question for every task: who does it tomorrow?
- It is not a technical question. Yet we are the ones being asked.

### connaissance/scen · 0:40

- Step 1. Same technology, two choices.
- On the left: the same output with fewer positions, for profitability.
- In this drawing, three white-collar positions out of ten disappear; the blue collars do not move.
- That scenario will rarely be chosen.
- On the right, the one that will generally be preferred: we keep everyone, and AI serves growth.
- In orange, the people who work with an AI agent. That change has to be managed.
- It is an illustration, not a company's plan.

### connaissance/scenb · 0:11

- So I focus on this scenario: the same workforce, more aircraft.
- AI in the service of growth, and everyone stays.

### connaissance/robots · 0:23

- Step 2: the robotic era arrives in this scenario.
- On top of the AIs, robots piloted by AIs join the line.
- Even more aircraft, with the robots and everyone.
- Not everyone has an agent: about three white collars in four, one blue collar in two.

### connaissance/collab · 1:00

- Let me go back for a moment to this scenario without the robots, on the white-collar side.
- Two people, from two teams, in the same process: each one works with an agent.
- Between agents, the protocols exist. Between people who each use an agent, everything is still to be done.
- That is what led me to create h2a.
- Each one holds a defined role, and says when the agent did the work: the human stays in the loop.
- And as soon as the agent writes into an application, here the MES, a company policy is still missing.
- Which risk do we accept? Trust, security and, in aerospace, compliance.
- Finally, every decision is traced, with the context it was based on: no hidden decision.

### connaissance/onto · 0:20

- Back to the core: the ontology, the concepts of the business.
- The aircraft, the sub-assembly, the part, the work order, the non-conformity, the supplier, who delivers parts and sub-assemblies.
- Shared by people and by agents: the same vocabulary for all.

### connaissance/layers · 0:30

- And it is what ties together the product, the processes, the applications, the data.
- Take a wing: an item in the PLM, a purchase order in the ERP, a work order in the MES.
- When the ontology holds, an agent knows what we are talking about.
- It is less spectacular than a new model.
- It is what makes the model useful.

### connaissance/roles · 0:19

- Hence two new roles, in large companies.
- The enterprise architect for ontology: turning unstructured documents into a graph.
- And the enterprise architect for AI: designing the agentic factory for infinite refactoring.
- Two architects. Conveniently, that is my trade.

### connaissance/fin · 0:22

- We come back to infinity, and to the question I leave you for the day.
- What if the next great undertaking of software development were the engineering of knowledge and delegation?
- Knowledge, we have just talked about.
- Delegation requires one thing: knowing how to decide.

### decision/blind · 1:17

- What slows down all this refactoring is knowing how to decide.
- Watch the scene on the left.
- Five unthinkable options. The president reads none of them: "number three!"
- Elected to lead, not to read.
- And here, we have all been caught up in the game.
- The agent proposes A or B. No time to read. We pick A.
- But the real subject is not choosing fast.
- It is the hidden decision: the one the agent has already taken, or framed, for us, without showing what is at stake.
- Behind A or B there is often a product direction, sometimes a technical one.
- If we do not see it, we decide blind.
- And sometimes we end up throwing something away: not the decision, but the result of what we decided blind, because the hidden decision did not suit us.
- Our trade has changed: organize, manage knowledge, weigh risks, decide.
- And deciding takes focus time: understanding our own interest in each decision.

### decision/decide · 1:32

- Let me show you a real hidden decision.
- I am building a remote control for my own CLI: it is my product.
- In the middle of its work, an agent asks me to countersign a contract.
- Identifiers, revisions, two recomputed hashes.
- And at the end: "Do you accept this pair as the countersigned WET-2.1 contract?"
- With a recommended option, of course: yes, I countersign.
- What the question does not say: that option turns two-factor authentication back on, every eight hours.
- It is a product decision, and the ergonomics of my product are nowhere in the question.
- On the right, the same decision, made visible.
- One plain question, one diagram, three options.
- Now I can answer.
- I took B, the default: once per device.
- With one comment: configurable per environment, and a security counter-measure, behavioural checks on IP addresses.
- And at the bottom, what the human brings.
- Time: two minutes, announced.
- Focus: one question at a time, understanding my own interest in the decision.
- And a posture: decide, postpone, ask, or delegate.
- There is still progress to make in the way AIs ask us questions.

### decision/count · 1:21

- So I counted, in my own sessions of 2026.
- Five thousand and sixty decisions that my agents asked me to make.
- On average over the year: almost nineteen per working day.
- And today's trend, since October: fifty-seven per working day.
- Four out of five are simple questions: a few options, an answer in the flow.
- And those simple questions are mostly build and run: making the software, then operating it.
- The others go through a decision dossier: a document to read before deciding.
- There, it is the reverse: three out of four are design decisions, product or technical.
- One observation, in passing: on operations, the AIs ask more questions, sometimes in contradiction with the harness: merging, going to production, although the scope was well defined.
- And when the agent recommended an option, I followed it only two times out of three.
- It is a local count, by heuristics: an order of magnitude.
- But it says one thing: deciding has become a real part of my work.

### decision/spec · 0:26

- Once the direction is decided, we have restructured what is needed to delegate.
- The decision becomes a spec.
- The spec becomes a plan, cut into lots.
- And I validate each step: those are the orange marks.
- Some call it spec-driven development.
- I call it knowing what we decided before building it.

### decision/build · 0:52

- Then the agents build. For weeks.
- A conductor runs the plan: it is a program, not a person.
- It launches the agents lot after lot, spots the one that stalls, relaunches it.
- And the human stays at the decision points.
- When it goes wrong, we go back to the decision, not to the code.
- The number of agents and the duration, here, are an illustration.
- One marker, from a survey of teams in production: sixty-eight percent of agents execute at most ten steps before a human steps in.
- The factory runs. But we watch it run.
- Now let us take that architecture again, the one on the board.

### delegation/graph · 0:21

- This architecture is a graph.
- Entities: libraries, repositories, commits, specs, user stories, cloud services, decisions.
- And typed relations: specifies, implements, depends on, decided by.
- The names you see are public: they are my libraries, on npm and on GitHub.

### delegation/two · 1:11

- Two contributions, this year, from Andrej Karpathy. Putting them together is my reading, not his.
- In April, the LLM Wiki: a knowledge base that the model writes and maintains.
- He writes: "the wiki is a persistent, compounding artifact".
- I read an ontology in it. And I publish a library for that: engram.
- On 2 October, a post: "We'll be spending a lot more time trying to understand the outputs of language models."
- In other words: understanding what models produce becomes a large part of the job.
- And he names four formats: controlled writing, diagrams, HTML pages, explainer videos.
- Controlled writing is ASD-STE100: the simplified English of aerospace, born in the nineteen-eighties.
- The assembly manual, once again.
- For that too, I publish a library: Focus.
- It is built for this: giving each decision its time, two minutes per question, and illustrating it with clear diagrams.

### delegation/manage · 0:28

- Let us step back.
- Seen from far, this graph is just one board in the factory.
- The developer structures knowledge.
- Co-designs with a model.
- Decides the directions.
- Then delegates to a conductor.
- The developer no longer codes the factory: the developer runs it.
- It is a change of trade, not a change of tool.

### delegation/dry · 0:20

- And by delegating to dozens of agents, the developer discovers a manager's job.
- Tokens, compute, network.
- And it runs dry: shortage.
- These gauges are an illustration, not a measurement.
- But ask around you who hit a quota this week.

### delegation/org · 0:22

- So the developer gets organized: budgets, queues, priorities.
- The developer is the first to face that kind of management.
- And when it is organized, the gain is real: that is my view, not a figure.
- So much for my reading. Now, the day.

### journee/timeline · 0:50

- This line is time.
- From 1994, my book, to November 2026: key texts, a selection.
- Their density is not a measurement: it is my choice.
- Below, two measured series.
- The notable models listed by Epoch AI: around a hundred and ten a year since 2023.
- No acceleration. So no, there are not more and more of them.
- What accelerates is their autonomy: what an agent can carry through on its own.
- The task horizon measured by METR doubles in 218 days, then 150, then 114.
- That is the curve that moves our jobs.

### journee/concepts · 0:07

- Out of these texts come sixteen concepts.
- You will hear them all day.

### journee/graph · 0:11

- Linked together, they form a graph: the graph of the day.
- Another one: you will have gathered that I like them.

### journee/talks · 0:29

- And every talk today hooks onto it.
- At ten, context engineering, with Thomas Salmon.
- At a quarter past one, Carl Lapierre's seven principles of agentic engineering, and the supply chain with Dwayne McDaniel.
- And at a quarter past four, Sébastien Castiel asks the awkward question.
- If an AI agent writes the code, what still makes me a developer?

### journee/agenda · 0:23

- Here is the full agenda.
- I leave you with two questions.
- Who writes the manual?
- And who decides?
- Ask every speaker.
- You are developers: you saw it coming before the others.
- Be the scouts.
- Thank you, and enjoy the day at /dev/mtl.
