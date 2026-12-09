# Domaine Offres, Points, Récompenses et Pass — avant (offres-fusion-seed42) / après (offres-full-seed42)

## Anciens domaines (test officiel, 1 107 messages)

| Métrique (%) | avant | après | écart (pts) |
|---|---|---|---|
| intent_end_to_end | 85.2 | 91.0 | +5.8 |
| intent_f1_macro | 76.5 | 90.9 | +14.4 |
| category_acc | 90.1 | 93.9 | +3.8 |
| category_f1_macro | 82.1 | 92.4 | +10.3 |
| product_f1_macro | 91.0 | 90.6 | -0.3 |
| urgency_acc | 80.4 | 81.7 | +1.3 |
| needs_human_f1_macro | 86.5 | 88.5 | +2.0 |
| intention, équivalences comptées | 86.2 | 91.0 | +4.8 |
| intention — arabic | 87.2 | 91.7 | +4.6 |
| intention — arabizi | 82.2 | 89.4 | +7.2 |
| intention — mixed | 83.8 | 91.0 | +7.2 |

McNemar (intention de bout en bout, exact) : p = 1.64e-10 ; justes avant seulement 20, après seulement 84. Messages anciens envoyés vers la nouvelle catégorie : 0.

Baisses par catégorie (points) :

- billing_payment : 87.2 → 93.2 (+6.0)
- customer_care : 94.0 → 91.0 (-3.0)
- devices : 84.4 → 84.4 (+0.0)
- home_internet : 90.3 → 98.1 (+7.8)
- home_line : 85.4 → 92.2 (+6.8)
- mobile_money : 76.0 → 82.7 (+6.7)
- network_calls : 88.9 → 93.2 (+4.3)
- out_of_scope : 60.0 → 66.7 (+6.7)
- plans_subscription : 82.8 → 94.0 (+11.2)
- prepaid_credit : 89.0 → 93.2 (+4.1)
- sim_line : 84.2 → 87.5 (+3.3)
- usage_mobile_data : 77.1 → 88.6 (+11.4)

## Nouveau domaine (265 messages, 26 intentions : test fourni + test complémentaire)

| Métrique (%) | avant | après | écart (pts) |
|---|---|---|---|
| intention de bout en bout | 79.6 | 77.4 | -2.3 |
| intention, équivalences comptées | 89.1 | 92.5 | +3.4 |
| catégorie | 86.8 | 80.4 | -6.4 |
| intention — arabizi | 74.4 | 80.0 | +5.6 |
| intention — darija | 81.0 | 73.0 | -8.0 |
| intention — fr | 84.0 | 80.0 | -4.0 |
| test seul | 82.0 | 76.6 | -5.4 |
| test_complement seul | 71.7 | 80.0 | +8.3 |

Par intention (après) :

| intention | n | % |
|---|---|---|
| recommander_budget | 10 | 0.0 |
| solde_points | 15 | 33.3 |
| comparer_offres | 5 | 40.0 |
| pass_appels | 10 | 40.0 |
| catalogue_recompenses | 25 | 44.0 |
| cumul_pass | 10 | 70.0 |
| points_non_credites | 10 | 70.0 |
| promotions_bonus | 20 | 75.0 |
| gagner_points | 10 | 80.0 |
| non_telecom | 5 | 80.0 |
| echanger_points | 10 | 90.0 |
| pass_non_active | 10 | 90.0 |
| plan_offers_info | 10 | 90.0 |
| change_plan | 5 | 100.0 |
| check_usage | 15 | 100.0 |
| data_pass_buy | 25 | 100.0 |
| expiration_points | 15 | 100.0 |
| offre_box_fibre | 5 | 100.0 |
| parrainage | 5 | 100.0 |
| pass_reseaux_sociaux | 5 | 100.0 |
| prix_pass | 5 | 100.0 |
| recompense_non_recue | 5 | 100.0 |
| renouvellement_auto | 5 | 100.0 |
| roaming | 15 | 100.0 |
| solde_insuffisant | 5 | 100.0 |
| transfert_points | 5 | 100.0 |

## Données personnelles (donnees_perso = true, questions jamais vues)

| Contrôle (%) | catalogue | avant | après |
|---|---|---|---|
| intent_personal_ok | catalogue_actuel | 82.5 | 70.0 |
| refers_app_or_code | catalogue_actuel | 97.5 | 85.0 |
| no_invented_number | catalogue_actuel | 100.0 | 100.0 |
| clarification | catalogue_actuel | 2.5 | 5.0 |
| ok | catalogue_actuel | 97.5 | 85.0 |
| intent_personal_ok | catalogue_test | 82.5 | 70.0 |
| refers_app_or_code | catalogue_test | 82.5 | 85.0 |
| no_invented_number | catalogue_test | 100.0 | 100.0 |
| clarification | catalogue_test | 2.5 | 5.0 |
| ok | catalogue_test | 82.5 | 85.0 |
