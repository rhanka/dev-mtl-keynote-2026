# Vue `layers` : ajouter le produit, la supply chain et l'usine — proposition

Brainstorm du 23 nov. 2026, à discuter. Rien n'est modifié dans la slide. Modèle associé : `model-v0.json` (154 nœuds, 327 liens), notice `model-v0.md`.

## 1. Avis

**Oui, l'idée est juste, et elle renforce l'argument plutôt qu'elle ne le décore.** Aujourd'hui `layers` affirme « l'ontologie relie processus, applications, données » avec trois colonnes abstraites. Or quatre des huit concepts de la vue `onto` (Avion · MSN, Sous-ensemble, Assemblage, Pièce) *sont* le produit, et deux autres (Fournisseur, Ordre de fabrication) *sont* la supply chain et l'usine. Montrer le produit et la ligne donne un référent à l'ontologie : le public voit la chose dont parlent le PLM, l'ERP et le MES.

Ce que ça ajoute, précisément : la preuve du mot « relie ». Un même sous-ensemble est un article d'eBOM dans le PLM (tel que conçu), une commande d'achat dans l'ERP (chez un fournisseur), un ordre de fabrication dans le MES (à un poste). Trois applications, trois identifiants, un seul objet : c'est l'ontologie qui dit que c'est le même. Sans le produit à l'écran, cette phrase reste une affirmation.

Deux continuités gratuites : la slide `usine` montre déjà un panneau de voilure et sa fiche d'assemblage, et les scénarios A/B comptent des avions. Le produit boucle donc avec ce qui précède.

**Risques**

| Risque | Constat | Parade |
|---|---|---|
| Densité | `layers` porte déjà 10 étiquettes ; un éclaté complet + une ligne complète en ajoute 20 à 25 | Un seul sous-ensemble étiqueté, le reste en silhouette muette |
| Temps | `layers` = 0:30 ; parcours complet = 8 min sur 30, parcours `short` recommandé | Pas de pas obligatoire en plus ; un second temps optionnel (`layers2`), hors `short` |
| Confidentialité | K1 retient « un grand industriel » et la mention « Illustration, pas le plan d'une entreprise ». Nommer A220, les fournisseurs ou les codes de postes de Mirabel dé-anonymise la vue | À l'écran : avion générique, noms génériques (pointe avant, voilure, empennage, fournisseur, poste). Le détail A220 reste dans le modèle, hors scène |
| Statut des sources | Les modules de formation portent une mention « proprietary confidential » de Bombardier (p. 2) et l'ASQR une mention « Confidential Information ». Ils circulent en ligne mais ne sont pas des publications officielles | Ne rien en reproduire : seuls des noms de sections et de chapitres ATA (vocabulaire courant) sont repris. Tout fait affiché doit avoir une source de presse ou Airbus |
| Droit d'auteur | L'écorché CS100 est une œuvre Flight International / Reed 2016 | Référence de lecture uniquement. Dessin original au trait, dans le style de la slide (silhouette de profil en 6 morceaux), aucun logo |

## 2. Options

**A — Trois bandes dans `layers`, tout étiqueté.** En haut l'avion éclaté (pointe avant, fuselage avant / central / arrière, cône de queue, voilure, empennage, moteurs, trains), au centre l'ontologie avec processus à gauche et applications / données à droite, en bas la ligne (fournisseurs → pré-assemblage → jonction fuselage → voilure → systèmes → cabine → moteurs → essais → livraison). Liens pointillés de chaque étage vers l'ontologie. *Pour* : tout est là. *Contre* : ~35 étiquettes en 30 s, illisible au fond de la salle ; l'ontologie devient un détail.

**B — Une vue `produit` dédiée, `layers` inchangée.** Nouveau pas entre `onto` et `layers` : l'avion éclaté en haut, la ligne dessous, les nœuds de l'ontologie accrochés aux morceaux. Puis `layers` comme aujourd'hui. *Pour* : chaque vue reste légère. *Contre* : +25 à 30 s, et surtout le lien produit ↔ PLM / ERP / MES n'apparaît dans aucune des deux vues : on montre le produit sans prouver le « relie ».

**C — Un sous-ensemble en fil rouge, dans `layers` (recommandée).** On garde la composition actuelle et on l'encadre de deux bandes fines et muettes :
- *en haut*, la silhouette de l'avion en 6 morceaux au trait, sans étiquette, sauf **la voilure en orange** (« Voilure · sous-ensemble ») ;
- *en bas*, une ligne de 5 postes dessinés comme dans `usine` (fournisseur → réception → jonction → essais → livraison), sans étiquette, sauf le poste de jonction ;
- trois liens pointillés partent de la voilure et traversent l'ontologie : `Sous-ensemble → eBOM → PLM` (tel que conçu), `Fournisseur → Commande → ERP` (tel qu'acheté), `Ordre de fabrication → mBOM → MES → poste` (tel qu'assemblé). Le BPMN « non-conformité » de gauche se raccroche au poste.

Cinq étiquettes ajoutées, pas plus. Si le temps le permet, un second temps `layers2` (comme `bpmn` / `bpmn2`) fait descendre la voilure de l'avion vers le poste pendant que les trois liens s'allument l'un après l'autre ; ce temps est hors du parcours `short`. Contrainte de dessin : la caméra de `layers` doit s'élargir (hauteur utile actuelle ≈ 416 unités) pour loger les deux bandes ; à vérifier avec `tools/shots.mjs views`.

**Recommandation : C.** Elle répond à la demande (produit en haut, supply + usine en dessous), ne coûte aucun pas obligatoire, reste générique à l'écran, et c'est la seule qui *montre* le lien au lieu de juxtaposer. La voilure est le bon fil rouge : elle vient d'un fournisseur, se joint à un poste, et la slide `usine` l'a déjà montrée. Le modèle détaillé sert alors de coulisses (réponses aux questions, seconde passe, démonstration), pas de contenu de slide.

## 3. Mode cinématique (optionnel, après la keynote)

Le hall 3D existe déjà et le graphe GraphRAG y est suspendu à l'aplomb des postes. Même principe ici : l'avion éclaté flotte au-dessus de la ligne, chaque sous-ensemble à l'aplomb du poste où il est posé (`installed_at` du modèle), les trois liens PLM / ERP / MES deviennent des faisceaux verticaux, et la voilure descend sur son poste. Le modèle fournit les paires (sous-ensemble, poste) ; rien d'autre à inventer. À ne pas engager avant le 27 nov.

## 4. Narration (proposition, à la place de la phrase actuelle du pas 11)

- **FR** — « Prenez une voilure. Pour le PLM c'est une nomenclature, pour l'ERP une commande chez un fournisseur, pour le MES un ordre de fabrication à un poste. Trois applications, trois identifiants, un seul objet : c'est l'ontologie qui dit que c'est le même. »
- **EN** — "Take a wing. To the PLM it is a bill of materials, to the ERP a purchase order with a supplier, to the MES a work order at a station. Three applications, three identifiers, one object: the ontology is what says they are the same."

Durée lue : environ 15 s en français, donc tenable dans les 30 s du pas.

## 5. Ce que la première passe de modélisation a donné

- **Produit** : avion → 7 grands ensembles → 15 sections → 27 sous-ensembles et pièces représentatives, 38 chapitres ATA (21 à 79).
- **Supply chain** : 22 fournisseurs par grand composant (voilure et fuselage central à Belfast ; pointe avant et fuselage arrière au Québec ; tronçons à Shenyang ; empennage à Foggia ; moteurs, trains, nacelles, avionique, etc.) et les 10 classes de fournisseurs.
- **Usine** : 2 sites (Mirabel, deux lignes ; Mobile, une ligne, cinq postes principaux), la pré-FAL de Mirabel (4 + 7 postes), 13 étapes de la réception à la livraison.
- **Statut** : 119 nœuds `verified`, 14 `secondary`, 8 `unverified`, 13 `illustrative`. Le trou principal : la séquence des postes entre la jonction du fuselage et la peinture (voilure, empennage, trains, systèmes, cabine, moteurs) n'a **aucune source** ; les codes LCS01 / 60 / 70 / 80 ne viennent que d'extraits de recherche (page en 403).

## 6. Questions pour l'orateur

1. À l'écran : avion générique (cohérent avec K1) ou A220 nommé ?
2. Les modules de formation et l'ASQR portent des mentions de confidentialité : d'accord pour les garder comme base de modélisation hors scène, sans rien en afficher ?
3. Fil rouge : la voilure (écho à `usine`) ou la pointe avant (fabriquée à Montréal / Mirabel, clin d'œil local) ?
4. Un temps `layers2` optionnel, ou tout dans les 30 s actuelles ?
5. Seconde passe : pour quel usage (slide, cinématique, démonstration avec `nc-fullstack`) ? La profondeur utile en dépend.
6. Faut-il une bande « en service / MRO » ? Avis : non pour la slide (quatrième étage, hors de l'argument) ; oui dans le modèle si la démonstration s'appuie sur les non-conformités.
