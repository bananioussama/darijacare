# Évaluation — retrain-seed42 — test

Messages : 1107 — résultats mesurés sur des données **synthétiques**.

**Intention de bout en bout : 89.0 %** (IC 95 % bootstrap : 87.1–90.8)

## Comparaison avec les chiffres publiés

| métrique | mesuré (%) | publié (%) | écart (pts) | ok |
|---|---|---|---|---|
| Intention de bout en bout | 89.0 | 89.6 | -0.6 | ✅ |
| Catégorie | 93.3 | 92.7 | 0.6 | ✅ |
| Intention sachant la catégorie (catégorie prédite juste) | 95.4 | 95.9 | -0.5 | ✅ |
| Intention avec la vraie catégorie (passe 2 forcée) | 94.7 | 95.9 | -1.2 | ✅ |
| Produit | 90.5 | 89.1 | 1.4 | ❌ |
| Urgence (niveau exact) | 82.4 | 80.8 | 1.6 | ❌ |
| needs_human | 95.2 | 94.7 | 0.5 | ✅ |
| Intention — arabic | 88.7 | 89.7 | -1.0 | ✅ |
| Intention — arabizi | 89.1 | 88.7 | 0.4 | ✅ |
| Intention — mixed | 89.6 | 90.5 | -0.9 | ✅ |


## Toutes les tâches

| tâche | exactitude (%) | F1 macro (%) |
|---|---|---|
| category | 93.3 | 91.5 |
| intent | 89.0 | 88.9 |
| product | 90.5 | 90.2 |
| urgency | 82.4 | 72.1 |
| needs_human | 95.2 | 88.9 |

QWK urgence : 0.870

## Par script

| script | n | intention bout en bout (%) | catégorie (%) | needs_human (%) |
|---|---|---|---|---|
| arabic | 592 | 88.7 | 93.4 | 95.4 |
| arabizi | 293 | 89.1 | 92.8 | 94.5 |
| mixed | 222 | 89.6 | 93.7 | 95.5 |

## Par catégorie

| catégorie | n | intention bout en bout (%) |
|---|---|---|
| billing_payment | 117 | 91.5 |
| customer_care | 100 | 92.0 |
| devices | 45 | 84.4 |
| home_internet | 103 | 94.2 |
| home_line | 103 | 89.3 |
| mobile_money | 75 | 73.3 |
| network_calls | 117 | 94.0 |
| out_of_scope | 15 | 60.0 |
| plans_subscription | 134 | 93.3 |
| prepaid_credit | 73 | 90.4 |
| sim_line | 120 | 82.5 |
| usage_mobile_data | 105 | 90.5 |

