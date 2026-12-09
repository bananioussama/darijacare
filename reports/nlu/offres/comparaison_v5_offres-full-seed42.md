# Domaine Offres, Points, Récompenses et Pass — avant (v5) / après (offres-full-seed42)

## Anciens domaines (test officiel, 1 107 messages)

| Métrique (%) | avant | après | écart (pts) |
|---|---|---|---|
| intent_end_to_end | 89.6 | 91.0 | +1.4 |
| intent_f1_macro | 89.5 | 90.9 | +1.4 |
| category_acc | 92.7 | 93.9 | +1.2 |
| category_f1_macro | 90.7 | 92.4 | +1.7 |
| product_f1_macro | 88.9 | 90.6 | +1.8 |
| urgency_acc | 80.8 | 81.7 | +0.9 |
| needs_human_f1_macro | 87.5 | 88.5 | +0.9 |
| intention, équivalences comptées | 89.6 | 91.0 | +1.4 |
| intention — arabic | 89.7 | 91.7 | +2.0 |
| intention — arabizi | 88.7 | 89.4 | +0.7 |
| intention — mixed | 90.5 | 91.0 | +0.5 |

McNemar (intention de bout en bout, exact) : p = 0.0959 ; justes avant seulement 28, après seulement 43. Messages anciens envoyés vers la nouvelle catégorie : 0.

Baisses par catégorie (points) :

- billing_payment : 94.0 → 93.2 (-0.9)
- customer_care : 93.0 → 91.0 (-2.0)
- devices : 84.4 → 84.4 (+0.0)
- home_internet : 97.1 → 98.1 (+1.0)
- home_line : 89.3 → 92.2 (+2.9)
- mobile_money : 81.3 → 82.7 (+1.3)
- network_calls : 93.2 → 93.2 (+0.0)
- out_of_scope : 60.0 → 66.7 (+6.7)
- plans_subscription : 90.3 → 94.0 (+3.7)
- prepaid_credit : 94.5 → 93.2 (-1.4)
- sim_line : 81.7 → 87.5 (+5.8)
- usage_mobile_data : 87.6 → 88.6 (+1.0)

## Nouveau domaine (265 messages, 26 intentions : test fourni + test complémentaire)

| Métrique (%) | avant | après | écart (pts) |
|---|---|---|---|
| intention de bout en bout | 0.0 | 77.4 | +77.4 |
| intention, équivalences comptées | 71.3 | 92.5 | +21.1 |
| catégorie | 0.0 | 80.4 | +80.4 |
| intention — arabizi | 0.0 | 80.0 | +80.0 |
| intention — darija | 0.0 | 73.0 | +73.0 |
| intention — fr | 0.0 | 80.0 | +80.0 |
| test seul | 0.0 | 76.6 | +76.6 |
| test_complement seul | 0.0 | 80.0 | +80.0 |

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
| intent_personal_ok | catalogue_actuel | 0.0 | 70.0 |
| refers_app_or_code | catalogue_actuel | 97.5 | 85.0 |
| no_invented_number | catalogue_actuel | 100.0 | 100.0 |
| clarification | catalogue_actuel | 2.5 | 5.0 |
| ok | catalogue_actuel | 97.5 | 85.0 |
| intent_personal_ok | catalogue_test | 0.0 | 70.0 |
| refers_app_or_code | catalogue_test | 97.5 | 85.0 |
| no_invented_number | catalogue_test | 100.0 | 100.0 |
| clarification | catalogue_test | 2.5 | 5.0 |
| ok | catalogue_test | 97.5 | 85.0 |
