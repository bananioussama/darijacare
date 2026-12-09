# Domaine Offres, Points, Récompenses et Pass — avant (v5) / après (offres-fusion-seed42)

## Anciens domaines (test officiel, 1 107 messages)

| Métrique (%) | avant | après | écart (pts) |
|---|---|---|---|
| intent_end_to_end | 89.6 | 85.2 | -4.4 |
| intent_f1_macro | 89.5 | 76.5 | -13.0 |
| category_acc | 92.7 | 90.1 | -2.6 |
| category_f1_macro | 90.7 | 82.1 | -8.7 |
| product_f1_macro | 88.9 | 91.0 | +2.1 |
| urgency_acc | 80.8 | 80.4 | -0.4 |
| needs_human_f1_macro | 87.5 | 86.5 | -1.0 |
| intention, équivalences comptées | 89.6 | 86.2 | -3.4 |
| intention — arabic | 89.7 | 87.2 | -2.5 |
| intention — arabizi | 88.7 | 82.2 | -6.5 |
| intention — mixed | 90.5 | 83.8 | -6.8 |

McNemar (intention de bout en bout, exact) : p = 3.48e-07 ; justes avant seulement 71, après seulement 22. Messages anciens envoyés vers la nouvelle catégorie : 22.

Baisses par catégorie (points) :

- billing_payment : 94.0 → 87.2 (-6.8)
- customer_care : 93.0 → 94.0 (+1.0)
- devices : 84.4 → 84.4 (+0.0)
- home_internet : 97.1 → 90.3 (-6.8)
- home_line : 89.3 → 85.4 (-3.9)
- mobile_money : 81.3 → 76.0 (-5.3)
- network_calls : 93.2 → 88.9 (-4.3)
- out_of_scope : 60.0 → 60.0 (+0.0)
- plans_subscription : 90.3 → 82.8 (-7.5)
- prepaid_credit : 94.5 → 89.0 (-5.5)
- sim_line : 81.7 → 84.2 (+2.5)
- usage_mobile_data : 87.6 → 77.1 (-10.5)

## Nouveau domaine (265 messages, 26 intentions : test fourni + test complémentaire)

| Métrique (%) | avant | après | écart (pts) |
|---|---|---|---|
| intention de bout en bout | 0.0 | 79.6 | +79.6 |
| intention, équivalences comptées | 71.3 | 89.1 | +17.7 |
| catégorie | 0.0 | 86.8 | +86.8 |
| intention — arabizi | 0.0 | 74.4 | +74.4 |
| intention — darija | 0.0 | 81.0 | +81.0 |
| intention — fr | 0.0 | 84.0 | +84.0 |
| test seul | 0.0 | 82.0 | +82.0 |
| test_complement seul | 0.0 | 71.7 | +71.7 |

Par intention (après) :

| intention | n | % |
|---|---|---|
| non_telecom | 5 | 0.0 |
| renouvellement_auto | 5 | 0.0 |
| comparer_offres | 5 | 40.0 |
| gagner_points | 10 | 50.0 |
| plan_offers_info | 10 | 50.0 |
| catalogue_recompenses | 25 | 56.0 |
| roaming | 15 | 73.3 |
| promotions_bonus | 20 | 75.0 |
| data_pass_buy | 25 | 76.0 |
| pass_non_active | 10 | 90.0 |
| points_non_credites | 10 | 90.0 |
| recommander_budget | 10 | 90.0 |
| check_usage | 15 | 93.3 |
| solde_points | 15 | 93.3 |
| change_plan | 5 | 100.0 |
| cumul_pass | 10 | 100.0 |
| echanger_points | 10 | 100.0 |
| expiration_points | 15 | 100.0 |
| offre_box_fibre | 5 | 100.0 |
| parrainage | 5 | 100.0 |
| pass_appels | 10 | 100.0 |
| pass_reseaux_sociaux | 5 | 100.0 |
| prix_pass | 5 | 100.0 |
| recompense_non_recue | 5 | 100.0 |
| solde_insuffisant | 5 | 100.0 |
| transfert_points | 5 | 100.0 |

## Données personnelles (donnees_perso = true, questions jamais vues)

| Contrôle (%) | catalogue | avant | après |
|---|---|---|---|
| intent_personal_ok | catalogue_actuel | 0.0 | 82.5 |
| refers_app_or_code | catalogue_actuel | 97.5 | 97.5 |
| no_invented_number | catalogue_actuel | 100.0 | 100.0 |
| clarification | catalogue_actuel | 2.5 | 2.5 |
| ok | catalogue_actuel | 97.5 | 97.5 |
| intent_personal_ok | catalogue_test | 0.0 | 82.5 |
| refers_app_or_code | catalogue_test | 97.5 | 82.5 |
| no_invented_number | catalogue_test | 100.0 | 100.0 |
| clarification | catalogue_test | 2.5 | 2.5 |
| ok | catalogue_test | 97.5 | 82.5 |
