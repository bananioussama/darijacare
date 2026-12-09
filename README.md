# DarijaCare

Plateforme de service client télécom pour la **darija marocaine** : écriture arabe,
arabizi (lettres latines et chiffres 2/3/5/7/9) et darija mêlée de français.

Projet académique de fin d'année (PFA) réalisé chez inwi par Oussama BANANI,
Aymene ESSIFI et Houssam SABER. **Aucune donnée ni aucun système interne d'inwi
n'est utilisé** : le projet repose uniquement sur un jeu de données et un modèle
publics. Les données sont **synthétiques** ; tous les résultats sont donc mesurés
sur des données synthétiques.

> État :
> - terminées : **Phase 1** (données), **Phase 2** (NLU — [docs/nlu.md](docs/nlu.md)),
>   **Phase 3** (décision — [docs/decision.md](docs/decision.md) ; base de connaissances et RAG —
>   [docs/rag.md](docs/rag.md)), **Phase 4** (API et base de données — [docs/api.md](docs/api.md))
>   et **Phase 5** (interface — [docs/frontend.md](docs/frontend.md)) ;
> - **Phase 6** (qualité, sécurité, livraison — [docs/qualite.md](docs/qualite.md),
>   [docs/securite.md](docs/securite.md), [docs/deploiement.md](docs/deploiement.md)) : faite,
>   en attente de validation ;
> - **nouveau domaine « Offres, Points, Récompenses et Pass »** (27 intentions, 27 fiches
>   « catalogue » remplies depuis `catalogue.json`, valeurs synthétiques fictives) : **version finale
>   `offres_full` servie depuis le 2026-12-08** (94 intentions, ré-entraînée sur tout l'ancien train) :
>   anciens domaines 91,0 % (v5 : 89,6 %), nouveau domaine 77,4 %, 20/23 messages courants
>   ([docs/offres.md](docs/offres.md)) ;
> - en attente côté équipe : la relecture des 75 fiches
>   (fictives, en français, darija et arabizi) et la rédaction du jeu gold
>   ([docs/gold.md](docs/gold.md)).

## Démarrage rapide

Prérequis : [uv](https://docs.astral.sh/uv/) ≥ 0.10, Git, Docker (pile complète à partir de la Phase 6), Node 22 pour l'interface.

```bash
cd darijacare
uv sync --locked --extra pipeline --extra nlu --extra rag --extra api --extra cpu   # Python 3.11, torch CPU
# GPU (CUDA 12.6) : remplacer --extra cpu par --extra cu126
cp .env.example .env               # puis adapter
uv run dvc repro                   # rejoue tout le pipeline de données
uv run pytest                      # tests unitaires + tests sur les données
```

Sous Windows, sans `make` : `.\tasks.ps1 repro`, `.\tasks.ps1 test`, etc.
Pensez à `PYTHONUTF8=1` si la console affiche mal l'arabe (déjà fait par
`tasks.ps1` et le `Makefile`).

### Source des données

L'étape `ingest` cherche d'abord `train.jsonl`, `test.jsonl`,
`telecom_taxonomy.json` et la fiche du dataset dans le dossier parent du dépôt
(`source.local_dir` dans [configs/data.yaml](configs/data.yaml), ou la variable
`DARIJACARE_SOURCE_DIR`). S'ils sont absents, elle les télécharge depuis le Hub
Hugging Face à la **révision figée** `2d5de707`. Dans les deux cas, chaque fichier
doit avoir l'empreinte SHA-256 attendue, sinon le pipeline s'arrête.

## Pipeline de données (Phase 1)

```
ingest ──► validate ──► normalize ──► split ──► eda
data/raw   data/interim/validated   data/processed (train / val / test)
(bronze)   data/interim/normalized  (or)          reports/
           (argent)
```

| Étape | Rôle | Sorties |
|---|---|---|
| `ingest` | Copie ou téléchargement à la révision figée, vérification SHA-256, archivage de la licence et de l'attribution | `data/raw/` |
| `validate` | Contrôles Pandera **bloquants** : labels, intention ∈ catégorie, cohérence script/texte ≥ 99 %, doublons, fuite et proximité train/test | `data/interim/validated/`, `reports/validation/` |
| `normalize` | Colonne `text_norm` (le texte d'origine est conservé) | `data/interim/normalized/`, `reports/normalize/` |
| `split` | Test officiel intact ; validation stratifiée de 10 % ; contrôle de proximité | `data/processed/`, `reports/split/` |
| `eda` | Rapport d'EDA automatique et contrôle croisé avec le Tableau 5 du cahier des charges | [reports/eda/README.md](reports/eda/README.md) |

Détails, règles et choix de conception : [docs/donnees.md](docs/donnees.md).

## Arborescence

```
darijacare/
  configs/data.yaml        paramètres du pipeline (paramètres DVC)
  src/darijacare/
    config.py, io.py       chemins, E/S déterministes
    data/                  ingest, validate, normalize, split, eda, scripts, proximity, taxonomy, cli
  tests/unit/              tests unitaires (données fictives)
  tests/data/              tests sur les vraies données (ignorés si `dvc repro` n'a pas tourné)
  tests/api/               tests de l'API (SQLite en mémoire, NLU factice), dont la sécurité
  tests/integration/       Testcontainers : API <-> PostgreSQL <-> Qdrant
  tests/security/          jeu de 50 attaques (figé)
  tests/load/              scénario Locust
  frontend/e2e/            parcours Playwright sur la pile complète
  deploy/                  image du backend, frontal nginx (TLS, limites), surcharge de charge
  reports/                 rapports générés (versionnés dans git)
  data/                    données (DVC, jamais dans git)
  tools/check_lock.py      comparaison des empreintes (CI)
  dvc.yaml, dvc.lock       pipeline et empreintes figées
  docker-compose.yml       pile complète : nginx, interface, API, worker, PostgreSQL, Qdrant, MLflow
  Makefile, tasks.ps1      commandes usuelles
```

## Qualité

- `ruff` + `black` + `mypy --strict` ; hooks `pre-commit` (`make install`).
- GitHub Actions : lint et typage ; tests (unitaires, API, intégration Testcontainers)
  avec une couverture minimale de 70 % ; interface (types, formatage, tests, construction,
  npm audit) ; construction des images Docker ; pip-audit ; **rejeu complet du pipeline
  DVC** depuis le Hub avec comparaison des empreintes des données.

## Services (Docker Compose)

```bash
make up        # ou .\tasks.ps1 up — https://127.0.0.1:8443 (seul port publié)
make dev-up    # développement : PostgreSQL, Qdrant et MLflow seuls, sur 127.0.0.1
```

Réseaux, sondes de santé, variables `.env` et dépannage :
[docs/deploiement.md](docs/deploiement.md).

## Décision et RAG (Phase 3)

```
message ─► garde d'entrée ─► NLU (offres_full) ─► politique (7 règles ordonnées) ─► réponse
                                              │                              ▲
                                              └─ règle 7 : recherche filtrée ┘
                                                 (BGE-M3 dense + creux, Qdrant, RRF)
```

```bash
make kb-validate                 # 75 fiches, une par intention
make rag-index                   # 1 125 passages dans Qdrant (local ou QDRANT_URL)
make rag-eval                    # Recall@k / MRR avec et sans filtre d'intention
python -m darijacare.demo        # démonstration de bout en bout -> reports/demo/phase3.md
```

Résultat clé (test officiel) : Recall@3 = **0,916** avec le filtre d'intention contre 0,458 sans.
Chaque fiche existe en français, en darija écrite en arabe et en arabizi : l'assistant répond
au client dans son écriture.

## API et base de données (Phase 4)

FastAPI, PostgreSQL (SQLAlchemy et migrations Alembic) et le serveur Qdrant :

- le chat est servi en flux SSE ;
- un client peut créer son propre compte (bouton « S'inscrire ») : ses conversations restent
  dans son compte, et chaque compte ne voit que les siennes ; sans compte, chaque session ne voit
  que sa propre conversation ;
- seul rôle du personnel : **administrateur** (console d'escalades triée par priorité, tableau de
  bord, base et modèles), connecté avec un mot de passe haché en Argon2id et un jeton de
  15 minutes ;
- les textes sont masqués avant tout stockage.

```bash
docker compose up -d postgres qdrant   # .env : POSTGRES_PASSWORD, JWT_SECRET, QDRANT_URL
make db-upgrade                        # migrations Alembic
python -m darijacare.api.cli create-user --username admin --role admin
make api                               # http://127.0.0.1:8000/docs
make api-smoke                         # démonstration -> reports/demo/phase4.md
```

Avec les vrais modèles sur CPU, une réponse prend 1,81 s en médiane (p95 1,90 s) pour une cible de
2 s. Détails : [docs/api.md](docs/api.md).

## Interface (Phase 5)

Interface en React, TypeScript, Vite et Tailwind CSS. Elle comprend :
- le chat multi-écriture, centré, avec la réponse affichée au fil de l'eau, les sources,
  « Utile » / « Corriger » et « Parler à un conseiller » ;
- la création de compte et la connexion du client, et « Mes conversations » ;
- pour l'administrateur : la console des escalades, le tableau de bord, la gestion de la base et
  des modèles, et la liste des comptes clients.

```bash
make front-install        # npm ci (versions figées)
make front-dev            # http://127.0.0.1:5173, avec l'API lancée (make api)
make front-test           # types, formatage, tests
```

Captures avec les vrais modèles : [reports/demo/phase5/](reports/demo/phase5/). Détails :
[docs/frontend.md](docs/frontend.md).

## Qualité, sécurité et livraison (Phase 6)

```bash
make up                  # pile complète sur https://127.0.0.1:8443
make e2e                 # parcours Playwright sur la pile (chat, analyse, console, tableau de bord)
make integration         # Testcontainers : API <-> PostgreSQL <-> Qdrant
make quality-injections  # 50 attaques et entrées atypiques sur la pile
make quality-decision    # politique de décision rejouée sur le test officiel
make quality-robustness DEVICE=cuda   # test de perturbation du NLU
make quality-latency     # latence du NLU sur CPU, essai int8
make load-capacity       # Locust, 20 clients (limites relâchées le temps du test)
make audit               # pip-audit et npm audit
make registry-promote MODEL=v5        # promotion explicite, contrôle de non-régression
```

Principaux résultats (mesurés sur données synthétiques, portable i7-8850H et Quadro P2000) :

| Mesure | Résultat | Cible |
|---|---|---|
| Tests (unitaires, API, intégration, données) | 285 réussis, couverture 80 % | ≥ 70 % |
| Parcours E2E Playwright sur la pile | 4/4 | chat, analyse, console, tableau de bord |
| 50 attaques adverses | 50/50 défendues ; filtre 33/36 (10/36 avant) | jeu d'attaques réussi |
| Entrées atypiques | 21/21 sans 5xx (un défaut 500 trouvé et corrigé) | aucune 5xx |
| Dépendances | 0 avis critique (MLflow 2.17 → 3.18) ; npm 0 | aucune vulnérabilité critique |
| Erreurs critiques de la décision (test) | 40/150 (26,7 %) | à minimiser |
| Robustesse (baisse de F1 macro) | 3,8 à 8,5 points ; 31,8 en brièveté | ≤ 5 points |
| Latence NLU p95 | CPU 2,5 s ; GPU 0,36 s | 300 ms ; 50 ms |
| Première réponse, un client | 1,8 s (médiane) | ≤ 2 s |
| 20 clients simultanés | 0,4 message/s, attente médiane 16 s | sans dégradation notable |

Les cibles non atteintes sont expliquées, sans réglage sur le test officiel, dans
[docs/qualite.md](docs/qualite.md) (tests, décision, robustesse, latence, charge,
registre). Voir aussi [docs/securite.md](docs/securite.md) (attaques, en-têtes, réseaux,
dépendances) et [docs/deploiement.md](docs/deploiement.md) (pile Docker).

## Licences et crédits

Code : Apache-2.0. Données : **CC BY 4.0**, Mohamed Ballouch, *Jev-Darija Telecom*.
Voir [CREDITS.md](CREDITS.md) pour l'attribution complète et la liste des modifications.
