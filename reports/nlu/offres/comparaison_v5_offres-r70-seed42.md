# Domaine Offres, Points, Récompenses et Pass — avant (v5) / après (offres-r70-seed42)

## Anciens domaines (test officiel, 1 107 messages)

| Métrique (%) | avant | après | écart (pts) |
|---|---|---|---|
| intent_end_to_end | 89.6 | 85.9 | -3.7 |
| intent_f1_macro | 89.5 | 76.8 | -12.6 |
| category_acc | 92.7 | 90.7 | -2.0 |
| category_f1_macro | 90.7 | 82.5 | -8.2 |
| product_f1_macro | 88.9 | 88.9 | -0.0 |
| urgency_acc | 80.8 | 80.0 | -0.8 |
| needs_human_f1_macro | 87.5 | 87.5 | -0.0 |
| intention, équivalences comptées | 89.6 | 86.6 | -3.0 |
| intention — arabic | 89.7 | 86.5 | -3.2 |
| intention — arabizi | 88.7 | 84.6 | -4.1 |
| intention — mixed | 90.5 | 86.0 | -4.5 |

McNemar (intention de bout en bout, exact) : p = 3.8e-05 ; justes avant seulement 69, après seulement 28. Messages anciens envoyés vers la nouvelle catégorie : 14.

Baisses par catégorie (points) :

- billing_payment : 94.0 → 87.2 (-6.8)
- customer_care : 93.0 → 88.0 (-5.0)
- devices : 84.4 → 82.2 (-2.2)
- home_internet : 97.1 → 90.3 (-6.8)
- home_line : 89.3 → 88.3 (-1.0)
- mobile_money : 81.3 → 76.0 (-5.3)
- network_calls : 93.2 → 91.5 (-1.7)
- out_of_scope : 60.0 → 60.0 (+0.0)
- plans_subscription : 90.3 → 84.3 (-6.0)
- prepaid_credit : 94.5 → 84.9 (-9.6)
- sim_line : 81.7 → 85.8 (+4.2)
- usage_mobile_data : 87.6 → 84.8 (-2.9)

## Nouveau domaine (265 messages, 27 intentions : test fourni + test complémentaire)

| Métrique (%) | avant | après | écart (pts) |
|---|---|---|---|
| intention de bout en bout | 0.0 | 68.7 | +68.7 |
| intention, équivalences comptées | 71.3 | 88.7 | +17.4 |
| catégorie | 0.0 | 86.8 | +86.8 |
| intention — arabizi | 0.0 | 57.8 | +57.8 |
| intention — darija | 0.0 | 69.0 | +69.0 |
| intention — fr | 0.0 | 81.3 | +81.3 |
| test seul | 0.0 | 67.3 | +67.3 |
| test_complement seul | 0.0 | 73.3 | +73.3 |

Par intention (après) :

| intention | n | % |
|---|---|---|
| comparer_offres | 5 | 0.0 |
| gagner_points | 10 | 0.0 |
| hors_sujet | 5 | 0.0 |
| renouvellement_auto | 5 | 0.0 |
| prix_pass | 5 | 20.0 |
| points_non_credites | 10 | 40.0 |
| promos_actuelles | 20 | 40.0 |
| pass_roaming | 15 | 60.0 |
| solde_points | 15 | 60.0 |
| catalogue_recompenses | 25 | 68.0 |
| cumul_pass | 10 | 70.0 |
| acheter_pass_internet | 25 | 72.0 |
| expiration_points | 15 | 80.0 |
| recommander_budget | 10 | 80.0 |
| pass_non_active | 10 | 90.0 |
| changer_offre | 5 | 100.0 |
| clarification | 5 | 100.0 |
| consommation_restante | 15 | 100.0 |
| echanger_points | 10 | 100.0 |
| lister_offres | 5 | 100.0 |
| offre_box_fibre | 5 | 100.0 |
| parrainage | 5 | 100.0 |
| pass_appels | 10 | 100.0 |
| pass_reseaux_sociaux | 5 | 100.0 |
| recompense_non_recue | 5 | 100.0 |
| solde_insuffisant | 5 | 100.0 |
| transfert_points | 5 | 100.0 |

## Données personnelles (donnees_perso = true, questions jamais vues)

| Contrôle (%) | catalogue | avant | après |
|---|---|---|---|
| intent_personal_ok | catalogue_actuel | 0.0 | 72.5 |
| refers_app_or_code | catalogue_actuel | 97.5 | 87.5 |
| no_invented_number | catalogue_actuel | 100.0 | 100.0 |
| clarification | catalogue_actuel | 2.5 | 12.5 |
| ok | catalogue_actuel | 97.5 | 87.5 |
| intent_personal_ok | catalogue_test | 0.0 | 72.5 |
| refers_app_or_code | catalogue_test | 97.5 | 70.0 |
| no_invented_number | catalogue_test | 100.0 | 100.0 |
| clarification | catalogue_test | 2.5 | 12.5 |
| ok | catalogue_test | 97.5 | 70.0 |
