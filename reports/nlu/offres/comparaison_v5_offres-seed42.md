# Domaine Offres, Points, Récompenses et Pass — avant (v5) / après (offres-seed42)

## Anciens domaines (test officiel, 1 107 messages)

| Métrique (%) | avant | après | écart (pts) |
|---|---|---|---|
| intent_end_to_end | 89.6 | 81.8 | -7.8 |
| intent_f1_macro | 89.5 | 62.7 | -26.8 |
| category_acc | 92.7 | 85.7 | -7.0 |
| category_f1_macro | 90.7 | 79.1 | -11.6 |
| product_f1_macro | 88.9 | 88.0 | -0.8 |
| urgency_acc | 80.8 | 80.6 | -0.2 |
| needs_human_f1_macro | 87.5 | 88.4 | +0.8 |
| intention, équivalences comptées | 89.6 | 84.6 | -5.0 |
| intention — arabic | 89.7 | 84.0 | -5.8 |
| intention — arabizi | 88.7 | 77.8 | -10.9 |
| intention — mixed | 90.5 | 81.5 | -9.0 |

McNemar (intention de bout en bout, exact) : p = 1.31e-15 ; justes avant seulement 105, après seulement 19. Messages anciens envoyés vers la nouvelle catégorie : 74.

Baisses par catégorie (points) :

- billing_payment : 94.0 → 88.9 (-5.1)
- customer_care : 93.0 → 85.0 (-8.0)
- devices : 84.4 → 82.2 (-2.2)
- home_internet : 97.1 → 87.4 (-9.7)
- home_line : 89.3 → 89.3 (+0.0)
- mobile_money : 81.3 → 77.3 (-4.0)
- network_calls : 93.2 → 90.6 (-2.6)
- out_of_scope : 60.0 → 33.3 (-26.7)
- plans_subscription : 90.3 → 70.2 (-20.2)
- prepaid_credit : 94.5 → 87.7 (-6.9)
- sim_line : 81.7 → 83.3 (+1.7)
- usage_mobile_data : 87.6 → 67.6 (-20.0)

## Nouveau domaine (265 messages, 27 intentions : test fourni + test complémentaire)

| Métrique (%) | avant | après | écart (pts) |
|---|---|---|---|
| intention de bout en bout | 0.0 | 74.0 | +74.0 |
| intention, équivalences comptées | 71.3 | 89.8 | +18.5 |
| catégorie | 0.0 | 93.2 | +93.2 |
| intention — arabizi | 0.0 | 67.8 | +67.8 |
| intention — darija | 0.0 | 77.0 | +77.0 |
| intention — fr | 0.0 | 77.3 | +77.3 |
| test seul | 0.0 | 71.2 | +71.2 |
| test_complement seul | 0.0 | 83.3 | +83.3 |

Par intention (après) :

| intention | n | % |
|---|---|---|
| comparer_offres | 5 | 0.0 |
| prix_pass | 5 | 0.0 |
| gagner_points | 10 | 10.0 |
| hors_sujet | 5 | 20.0 |
| renouvellement_auto | 5 | 20.0 |
| changer_offre | 5 | 40.0 |
| catalogue_recompenses | 25 | 44.0 |
| points_non_credites | 10 | 50.0 |
| promos_actuelles | 20 | 60.0 |
| acheter_pass_internet | 25 | 80.0 |
| pass_roaming | 15 | 80.0 |
| recommander_budget | 10 | 80.0 |
| solde_points | 15 | 86.7 |
| clarification | 5 | 100.0 |
| consommation_restante | 15 | 100.0 |
| cumul_pass | 10 | 100.0 |
| echanger_points | 10 | 100.0 |
| expiration_points | 15 | 100.0 |
| lister_offres | 5 | 100.0 |
| offre_box_fibre | 5 | 100.0 |
| parrainage | 5 | 100.0 |
| pass_appels | 10 | 100.0 |
| pass_non_active | 10 | 100.0 |
| pass_reseaux_sociaux | 5 | 100.0 |
| recompense_non_recue | 5 | 100.0 |
| solde_insuffisant | 5 | 100.0 |
| transfert_points | 5 | 100.0 |

## Données personnelles (donnees_perso = true, questions jamais vues)

| Contrôle (%) | catalogue | avant | après |
|---|---|---|---|
| intent_personal_ok | catalogue_actuel | 0.0 | 82.5 |
| refers_app_or_code | catalogue_actuel | 97.5 | 100.0 |
| no_invented_number | catalogue_actuel | 100.0 | 100.0 |
| clarification | catalogue_actuel | 2.5 | 0.0 |
| ok | catalogue_actuel | 97.5 | 100.0 |
| intent_personal_ok | catalogue_test | 0.0 | 82.5 |
| refers_app_or_code | catalogue_test | 97.5 | 82.5 |
| no_invented_number | catalogue_test | 100.0 | 100.0 |
| clarification | catalogue_test | 2.5 | 0.0 |
| ok | catalogue_test | 97.5 | 82.5 |
