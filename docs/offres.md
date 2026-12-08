# Domaine « Offres, Points, Récompenses et Pass »

Extension de DarijaCare à un nouveau domaine, à partir du jeu inwi « Offres, Points, Récompenses
et Pass » (1 485 questions-réponses synthétiques, 27 intentions, 3 écritures : darija en lettres
arabes, arabizi, français). Toutes les mesures portent sur des données synthétiques.

> **Modèle servi depuis le 2026-12-08 : version finale `offres_full`** (taxonomie de C,
> ré-entraînée sur **tout** l'ancien train + le nouveau domaine, section 7). Anciens domaines 91,0 %
> (v5 : 89,6 %), nouveau domaine 77,4 % (92,5 % avec équivalences), 20/23 messages courants justes.
> Promotion sans régression dans le registre (`reports/nlu/registry.json`). Retour à C ou à la v5 :
> `NLU_MODEL=offres_c` (ou `v5`) dans `.env`, puis `docker compose up -d backend`.

## 1. Choix de conception

| Question | Choix | Raison |
|---|---|---|
| Fichier `qa` ou `chat` ? | `qa_*.jsonl` | Le NLU de DarijaCare est un **classifieur** (Laya) : la question devient le message, l'intention son étiquette ; la réponse va dans la base de connaissances. |
| RAG ou valeurs remplies ? | RAG : variables `{…}` gardées | Le projet a un RAG ; les fiches gardent `{PRIX_PASS_1}`, `{CODE_USSD_POINTS}`… et `catalogue.json` les remplit **au moment de la réponse**. `fill_catalogue.py` n'est pas utilisé. |
| Taxonomie | 13ᵉ catégorie `offres_points_pass`, 27 intentions | Choix de l'équipe. Les libellés anciens sont gardés mot pour mot (le modèle a été entraîné dessus). |
| Point de départ | **v5** (modèle servi), pas `jev-darija` | Avec 30 % d'anciennes lignes seulement, repartir du modèle de base ferait oublier les anciens domaines. |
| Hyperparamètres | identiques à `retrain` | 9 époques, AdamW 3e-5 / 1e-4, batch effectif 32, lissage 0,05, bruit 30 %, poids 2 sur needs_human. |
| Choix de l'époque | moyenne (anciens domaines, nouveau domaine) sur la validation | Une seule moyenne globale serait dominée par les 4 036 anciennes lignes. |

**Recouvrements.** Plusieurs intentions nouvelles recouvrent des anciennes : `acheter_pass_internet`
≈ `data_pass_buy`, `consommation_restante` ≈ `check_usage`, `pass_roaming` ≈ `roaming`,
`changer_offre` ≈ `change_plan`, les 9 intentions points/récompenses ≈ `loyalty_points`,
`hors_sujet` ≈ `non_telecom`… La table complète est dans `configs/offres.yaml` (`equivalent`). Les
scores sont donnés **strictement** et **avec équivalences** (une intention nouvelle compte juste
pour son équivalente ancienne, et inversement).

**Étiquettes annexes.** Le jeu ne donne ni produit, ni urgence, ni besoin d'un conseiller : ils sont
fixés par intention dans `configs/offres.yaml`, alignés sur la valeur majoritaire de l'intention
ancienne équivalente (aucune ligne n'exige un conseiller).

## 2. Données

```bash
python -m darijacare.data.offres        # conversion, découpage, mélange -> data/domains/offres_points_pass/
python -m darijacare.data.offres kb     # sources des 27 fiches + kb/offres_points_pass/catalogue.json
python -m darijacare.rag.cli generate-kb && python -m darijacare.rag.cli validate-kb
```

- Le **test fourni** (205 questions) est gardé tel quel, à part. Il ne couvre que **19 intentions
  sur 27** et ne contient **aucune** question `donnees_perso`.
- Depuis le train fourni, **par question de base** (les 5 variantes restent ensemble) :
  - validation : 1 question de base par intention (135 lignes) ;
  - test complémentaire : 1 question de base pour chacune des 8 intentions absentes du test, et
    une par écriture pour les deux intentions à données personnelles (60 lignes, dont 30
    `donnees_perso`).
- Entraînement (variante A, demandée) : 1 085 nouvelles lignes (70 %) + 465 anciennes (30 %,
  6 ou 7 par ancienne intention) = 1 550 lignes. Validation : les 4 036 anciennes + 135 nouvelles.

## 3. RAG : fiches « catalogue »

- 27 fiches `kb/offres_points_pass/<intention>.md`, statut `catalogue` : les étapes sont la réponse
  du jeu dans chaque écriture (darija → partie arabe, arabizi, français), variables comprises.
- `src/darijacare/rag/catalogue.py` remplit les variables au moment de la réponse. **Une valeur
  absente n'est jamais inventée** : `{NOM_APP}` et `{NOM_PROGRAMME_FIDELITE}` prennent une formulation
  neutre (« l'application officielle »), toute autre variable vide retire sa ligne, et la réponse se
  termine alors par un renvoi vers l'application ou le service client. `catalogue.json` contient
  aujourd'hui 73 valeurs **synthétiques et fictives** (2026-12-07) ; les valeurs officielles s'y
  mettent sans ré-entraîner.
- Décision : `hors_sujet` suit la règle 4 (hors périmètre), `clarification` la règle 6 (la fiche pose
  les questions : prépayé ou forfait, besoin, budget).
- L'index vectoriel (Qdrant) doit être reconstruit (`make rag-index`) pour inclure ces fiches ; tant que
  la v5 est servie, le filtre d'intention ne les propose jamais.

## 4. Résultats — variante A (70 % nouvelles / 30 % anciennes)

Entraînement sur GPU T4 (Kaggle), environ 10 minutes par époque. Validation (intention de bout en
bout, %) :

| Époque | 1 | 2 | **3** | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|
| Anciens domaines | 90,9 | 88,9 | **90,4** | 90,1 | 90,6 | 91,3 | 91,3 | 91,8 | 91,7 |
| Nouveau domaine | 69,6 | 74,8 | **74,8** | 73,3 | 70,4 | 70,4 | 69,6 | 71,1 | 71,9 |

Époque retenue : 3. Évaluation unique sur les tests (`python -m darijacare.nlu.eval_offres`,
rapport complet : `reports/nlu/offres/comparaison_v5_offres-seed42.md`).

### Anciens domaines (test officiel, 1 107 messages)

| Mesure (%) | v5 (avant) | A (après) | Écart |
|---|---|---|---|
| Intention de bout en bout | 89,6 | 81,8 | **−7,8** |
| Intention, équivalences comptées | 89,6 | 84,6 | −5,0 |
| F1 macro de l'intention | 89,5 | 62,7 | −26,8 |
| Catégorie | 92,7 | 85,7 | −7,0 |
| F1 macro produit / needs_human | 88,9 / 87,5 | 88,0 / 88,4 | −0,8 / +0,8 |
| Intention — arabe / arabizi / mixte | 89,7 / 88,7 / 90,5 | 84,0 / 77,8 / 81,5 | −5,8 / −10,9 / −9,0 |

McNemar exact : p ≈ 1e-15 (105 messages justes pour la seule v5, 19 pour le seul modèle A). La baisse
se concentre sur les intentions recouvertes — `loyalty_points` 93 → 7 %, `data_pass_buy` 87 → 20 %,
`promotions_bonus` 87 → 53 %, `non_telecom` 60 → 33 % : 74 anciens messages partent vers la nouvelle
catégorie — mais touche aussi le reste (2 à 10 points selon la catégorie) : 465 anciennes lignes ne
suffisent pas à tout retenir. **Le registre refuserait la promotion** (baisse > 1 point).

### Nouveau domaine (265 messages : test fourni + test complémentaire)

| Mesure (%) | v5 (avant) | A (après) |
|---|---|---|
| Intention de bout en bout | 0,0 | **74,0** |
| Intention, équivalences comptées | 71,3 | 89,8 |
| Catégorie | 0,0 | 93,2 |
| darija / arabizi / fr | 0 / 0 / 0 | 77,0 / 67,8 / 77,3 |
| Test fourni seul (205) / complémentaire seul (60) | 0 / 0 | 71,2 / 83,3 |

Intentions les plus faibles : `comparer_offres` et `prix_pass` (0/5), `gagner_points` (1/10),
`hors_sujet` et `renouvellement_auto` (1/5), `catalogue_recompenses` (11/25, souvent pris pour
`solde_points`). 15 intentions sur 27 sont à 100 %. Avec 5 à 25 messages par intention, ces chiffres
sont à lire avec prudence.

### Données personnelles (`donnees_perso = true`, 40 questions jamais vues)

Chaîne complète (garde → NLU → décision → fiche → catalogue), sans index vectoriel :

| Contrôle (%) | v5 | A, catalogue actuel (vide) | A, catalogue de test (tout rempli) |
|---|---|---|---|
| Intention à données personnelles reconnue | 0,0 | 82,5 | 82,5 |
| Renvoie vers l'application ou un code | 97,5 | **100** | 82,5 |
| Aucun chiffre hors catalogue | **100** | **100** | **100** |
| Clarification demandée (règle 5) | 2,5 | 0,0 | 0,0 |

Aucune réponse n'invente un chiffre (les numéros d'option d'une clarification, « Répondez 1 ou 2 »,
ne sont pas comptés). Les 17,5 % sans renvoi (catalogue rempli) sont des erreurs d'intention
(question de solde prise pour `gagner_points` ou `expiration_points`) : la fiche répond à une autre
question, sans chiffre inventé ; avec le catalogue vide, la note de fin renvoie toujours vers
l'application.

## 5. Variante B (30 % nouvelles / 70 % anciennes)

Lancée après le constat d'oubli de la variante A, avec le même protocole et la même validation :
1 085 nouvelles lignes + 2 532 anciennes (~34 par intention) = 3 617 lignes
(`python -m darijacare.data.offres --new-share 0.3 --out-dir data/domains/offres_points_pass_r70`,
section `retrain_offres_r70`). Environ 18 minutes par époque sur T4 ; époque retenue : 9.

| Époque | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | **9** |
|---|---|---|---|---|---|---|---|---|---|
| Anciens domaines (validation) | 88,7 | 95,1 | 94,9 | 94,9 | 94,6 | 94,8 | 95,4 | 95,5 | **95,6** |
| Nouveau domaine (validation) | 71,1 | 64,4 | 65,9 | 71,1 | 74,8 | 73,3 | 73,3 | 74,8 | **74,8** |

Tests (rapport : `reports/nlu/offres/comparaison_v5_offres-r70-seed42.md`) :

| Mesure (%) | v5 | A (70/30) | **B (30/70)** |
|---|---|---|---|
| Anciens domaines : intention de bout en bout | **89,6** | 81,8 | 85,9 |
| Anciens : avec équivalences | **89,6** | 84,6 | 86,6 |
| Anciens : F1 macro de l'intention | **89,5** | 62,7 | 76,8 |
| Anciens : catégorie | **92,7** | 85,7 | 90,7 |
| Anciens : arabe / arabizi / mixte | 89,7 / 88,7 / 90,5 | 84,0 / 77,8 / 81,5 | 86,5 / 84,6 / 86,0 |
| Anciens messages envoyés vers la nouvelle catégorie | 0 | 74 | 14 |
| `loyalty_points` / `data_pass_buy` (15 messages chacune) | 93 / 87 | 7 / 20 | 53 / 73 |
| Nouveau domaine : intention de bout en bout | 0,0 | **74,0** | 68,7 |
| Nouveau : avec équivalences | 71,3 | **89,8** | 88,7 |
| Nouveau : catégorie | 0,0 | **93,2** | 86,8 |
| Nouveau : darija / arabizi / fr | 0 / 0 / 0 | 77,0 / 67,8 / 77,3 | 69,0 / 57,8 / 81,3 |
| Données personnelles : intention reconnue | 0 | **82,5** | 72,5 |
| Données personnelles : renvoi app/code (catalogue actuel) | 97,5 | **100** | 87,5 |
| Données personnelles : aucun chiffre inventé | 100 | 100 | 100 |
| Données personnelles : clarification demandée | 2,5 | 0 | 12,5 |

B divise par deux l'oubli de A (−3,7 points au lieu de −7,8 ; McNemar p = 4e-5, la baisse reste
significative) et garde l'essentiel du nouveau domaine (68,7 % au lieu de 74,0 %). Les 12,5 % de
données personnelles non renvoyées vers l'application sont des clarifications (confiance < 0,80) :
l'assistant demande de préciser au lieu de répondre, sans chiffre inventé.

**Aucun des deux ne passe le registre** (tolérance : 1 point) ; ils n'ont pas été servis. Les deux modèles
sont déclarés dans `configs/train.yaml` (`offres_a`, `offres_b`, empreintes vérifiées au chargement) ;
`NLU_MODEL=offres_b` permet d'essayer B dans l'API. Pistes pour franchir le registre : plus
d'anciennes lignes encore (tout le train), ou fusionner les intentions qui se recouvrent
(`loyalty_points` ↔ intentions points, `data_pass_buy` ↔ `acheter_pass_internet`).

## 6. Variante C (doublons fusionnés) — servie du 2026-12-07 au 2026-12-08

Sur des messages courants en darija, A et B hésitaient entre intentions en double (« salam » →
`clarification`, « bghit nbdel l'offre » → `changer_offre` au lieu de `change_plan`). La variante C
fusionne les 8 intentions nouvelles qui doublent une ancienne (`configs/offres.yaml` → `variants.fusion`) :
`acheter_pass_internet → data_pass_buy`, `consommation_restante → check_usage`, `pass_roaming → roaming`,
`changer_offre → change_plan`, `lister_offres → plan_offers_info`, `promos_actuelles → promotions_bonus`,
`hors_sujet → non_telecom`, `clarification → plan_offers_info`. Restent **19 intentions nouvelles**
(94 au total). Même mélange que B (30 % / 70 %), mêmes découpages, même protocole ; 14 minutes par
époque, époque 6 retenue (validation : anciens 95,4 %, nouveau 85,2 %).

```bash
python -m darijacare.data.offres --variant fusion --new-share 0.3 --out-dir data/domains/offres_points_pass_fusion
python -m darijacare.nlu.eval_offres --model offres-fusion-seed42 --checkpoint models/retrain_offres_fusion/seed42/best     --data-dir data/domains/offres_points_pass_fusion --variant fusion
```

| Mesure (%) | v5 | A | B | **C** |
|---|---|---|---|---|
| Anciens domaines : intention de bout en bout | **89,6** | 81,8 | 85,9 | 85,2 |
| Anciens : arabe / arabizi / mixte | 89,7 / 88,7 / 90,5 | 84,0 / 77,8 / 81,5 | 86,5 / 84,6 / 86,0 | 87,2 / 82,2 / 83,8 |
| Nouveau domaine : intention de bout en bout | 0,0 | 74,0 | 68,7 | **79,6** |
| Nouveau : darija / arabizi / fr | 0 / 0 / 0 | 77,0 / 67,8 / 77,3 | 69,0 / 57,8 / 81,3 | **81,0 / 74,4 / 84,0** |
| Données personnelles : renvoi app/code (catalogue actuel) | 97,5 | 100 | 87,5 | 97,5 |
| Données personnelles : aucun chiffre inventé | 100 | 100 | 100 | 100 |
| **Messages courants (23, écrits à la main)** | 10/23 | — | 17/23 | **19/23** |
| — anciens domaines (12) / nouveau (11) | 10 / 0 | — | 10 / 7 | **12 / 7** |

Pour C, les scores du nouveau domaine portent sur les étiquettes après fusion (une question
« acheter un pass » est juste si elle donne `data_pass_buy`). Erreurs restantes sur les messages
courants : « bghit pass internet » → `prix_pass`, « ch7al 3andi men point » → `gagner_points`,
« ghadi nsafer l fransa bghit internet » → `solde_insuffisant` (avec clarification),
« 3andi 50dh achno n9der nchri » → `prix_pass`.

**Promotion.** Le registre signale la baisse (intention −4,43 points, F1 macro de l'intention −12,96,
catégorie −8,67 ; produit +2,11). L'équipe a choisi de servir C pour le nouveau domaine et la meilleure
compréhension des messages courants ; la justification est enregistrée sur la version MLflow et dans
`reports/nlu/registry.json`. Dans `.env` : `NLU_MODEL=offres_c` ; `serving_model: offres_c`.

**Retour à la v5** : `NLU_MODEL=v5` dans `.env` et `serving_model: v5`, puis
`docker compose build backend && docker compose up -d backend`.

La baisse est supprimée par la version finale (section 7).

## 7. Version finale `offres_full` (tout l'ancien train) — modèle servi

Même taxonomie que C (94 intentions, doublons fusionnés), mais **tout** l'ancien train (36 317 lignes)
plus le nouveau domaine répété 4 fois (1 085 × 4), soit 40 657 lignes ; mêmes hyperparamètres, départ
de la v5, sélection `domain_mean`. 9 époques de 2 h 05 à 2 h 10 sur Kaggle T4, en deux sessions
(`darijacare-retrain-offres-full` : époques 1 à 5, arrêt à 10,8 h ; `-s2` : reprise depuis
`state.pt`, époques 6 à 9). Époque 7 retenue (validation : anciens 96,2 %, nouveau 74,1 %).
Poids : `models/retrain_offres_full/seed42/best`, sha256 `cbd12f6f…`.

```bash
python -m darijacare.data.offres --variant fusion --all-old --repeat-new 4 --out-dir data/domains/offres_points_pass_full
python -m darijacare.nlu.eval_offres --model offres-full-seed42 --checkpoint models/retrain_offres_full/seed42/best     --data-dir data/domains/offres_points_pass_full --variant fusion
```

| Mesure (%) | v5 | C | **Finale** |
|---|---|---|---|
| Anciens domaines : intention de bout en bout | 89,6 | 85,2 | **91,0** |
| Anciens : F1 macro de l'intention | 89,5 | 76,5 | **90,9** |
| Anciens : arabe / arabizi / mixte | 89,7 / 88,7 / 90,5 | 87,2 / 82,2 / 83,8 | **91,7 / 89,4 / 91,0** |
| Anciens messages envoyés vers la nouvelle catégorie | 0 | 22 | **0** |
| Nouveau domaine : intention de bout en bout | 0,0 | **79,6** | 77,4 |
| Nouveau : avec équivalences | 71,3 | 89,1 | **92,5** |
| Nouveau : darija / arabizi / fr | 0 / 0 / 0 | **81,0** / 74,4 / **84,0** | 73,0 / **80,0** / 80,0 |
| Données personnelles : renvoi app/code (catalogue actuel) | 97,5 | **97,5** | 85,0 |
| Données personnelles : aucun chiffre inventé | 100 | 100 | 100 |
| **Messages courants (23)** | 10/23 | 19/23 | **20/23** |

McNemar (anciens domaines) : finale contre C p = 1,6e-10 (84 messages justes seulement avec la
finale, 20 seulement avec C) ; finale contre v5 +1,4 point. Nouveau domaine : −2,3 points contre C,
**non significatif** (p = 0,096). Rapports : `reports/nlu/offres/comparaison_offres-fusion-seed42_offres-full-seed42.md`
et `comparaison_v5_offres-full-seed42.md`.

Erreurs restantes : `solde_points` (33 %) souvent pris pour `expiration_points` ou `loyalty_points` ;
`recommander_budget` (0 %) répondu par les prix des pass ou hors sujet ; sur les messages courants,
« ch7al taman pass 10 giga » → `data_pass_buy`, « ch7al 3andi men point » → `loyalty_points`,
« 3andi 50dh achno n9der nchri » → `prix_pass` (réponses proches, sans chiffre inventé). Les 6 réponses
« données personnelles » sans renvoi vers l'application viennent d'un seul groupe de paraphrases
(`solde_points` en arabizi → `expiration_points`).

**Promotion** (2026-12-08) : aucune régression contre C au registre (tolérance 1 point) ; justification
enregistrée. Dans `.env` : `NLU_MODEL=offres_full` ; `serving_model: offres_full`.

## 8. Limites

- Les recouvrements d'intentions sont structurels : une même question (« bghit pass internet ») a une
  étiquette ancienne et une nouvelle. Tant que les deux taxonomies coexistent, une partie de l'oubli
  « strict » n'est qu'un changement d'étiquette (voir les scores avec équivalences).
- Données synthétiques, une seule graine, petits effectifs par intention dans le nouveau domaine.
- `catalogue.json` contient des valeurs **synthétiques et fictives** (prix, codes USSD, noms de pass),
  marquées par `_avertissement` : à remplacer par les valeurs officielles avant tout usage réel.
