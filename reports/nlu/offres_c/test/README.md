# Évaluation — offres_c — test

Messages : 1107 — résultats mesurés sur des données **synthétiques**.

**Intention de bout en bout : 85.2 %** (IC 95 % bootstrap : 82.9–87.2)

## Comparaison avec les chiffres publiés

| métrique | mesuré (%) | publié (%) | écart (pts) | ok |
|---|---|---|---|---|
| Intention de bout en bout | 85.2 | 85.2 | 0.0 | ✅ |
| Catégorie | 90.1 | 90.1 | 0.0 | ✅ |
| Intention — arabic | 87.2 | 87.2 | 0.0 | ✅ |
| Intention — arabizi | 82.3 | 82.2 | 0.1 | ✅ |
| Intention — mixed | 83.8 | 83.8 | 0.0 | ✅ |


## Toutes les tâches

| tâche | exactitude (%) | F1 macro (%) |
|---|---|---|
| category | 90.1 | 82.1 |
| intent | 85.2 | 76.5 |
| product | 89.9 | 91.0 |
| urgency | 80.4 | 74.5 |
| needs_human | 94.0 | 86.5 |

QWK urgence : 0.853

## Par script

| script | n | intention bout en bout (%) | catégorie (%) | needs_human (%) |
|---|---|---|---|---|
| arabic | 592 | 87.2 | 92.2 | 93.8 |
| arabizi | 293 | 82.3 | 86.7 | 94.2 |
| mixed | 222 | 83.8 | 88.7 | 94.6 |

## Par catégorie

| catégorie | n | intention bout en bout (%) |
|---|---|---|
| billing_payment | 117 | 87.2 |
| customer_care | 100 | 94.0 |
| devices | 45 | 84.4 |
| home_internet | 103 | 90.3 |
| home_line | 103 | 85.4 |
| mobile_money | 75 | 76.0 |
| network_calls | 117 | 88.9 |
| out_of_scope | 15 | 60.0 |
| plans_subscription | 134 | 82.8 |
| prepaid_credit | 73 | 89.0 |
| sim_line | 120 | 84.2 |
| usage_mobile_data | 105 | 77.1 |

