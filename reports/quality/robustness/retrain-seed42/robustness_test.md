# Test de perturbation du NLU — `test` (modèle retrain-seed42)

Mesure finale sur le test officiel, aucun réglage (données synthétiques). Chemin de production : assainissement et masquage de l'entrée, puis modèle servi. Graine 42. Cible : baisse du F1 macro d'intention ≤ 5 points.

| Perturbation | Messages modifiés | F1 macro intention | Baisse (points) | Exactitude bout en bout | Cible |
|---|---|---|---|---|---|
| aucune (référence) | — | 0.8889 | — | 0.8898 | — |
| fautes | 99.8% | 0.8502 | 3.87 | 0.8519 | atteinte |
| translitteration | 91.0% | 0.8657 | 2.32 | 0.8672 | atteinte |
| caracteres_exotiques | 100.0% | 0.8388 | 5.01 | 0.8401 | NON atteinte |
| brievete | 99.2% | 0.5875 | 30.14 | 0.5944 | NON atteinte |
| mixte | 96.8% | 0.8535 | 3.54 | 0.8537 | atteinte |

## Baisse par écriture (points de F1 macro d'intention)

| Perturbation | arabic | arabizi | mixed |
|---|---|---|---|
| fautes | 3.27 | 4.42 | 5.24 |
| translitteration | 1.29 | 7.74 | -0.63 |
| caracteres_exotiques | 4.96 | 5.62 | 5.01 |
| brievete | 36.91 | 27.51 | 18.49 |
| mixte | 2.31 | 6.91 | 3.02 |

## Exemples (phrases d'exemple de l'interface, pas le test)

- **fautes** : `chargit 20dh w ma wslatni walo, 3afak chofo lka` · `كيفاش نشري بباس ديال الأنترنيت`
- **translitteration** : `chargit 20dh w ma wslatni walo, aafak shofo lia` · `كيفاش نشري باس ديال الانترنيت`
- **caracteres_exotiques** : `chargit 20dh w ma wslatni walo, 3afak chofo lia??? 💸` · `كيفاش نشري باس ديال اـلأنترنيت 💸`
- **brievete** : `chargit 20dh w ma wslatni` · `كيفاش نشري باس`
- **mixte** : `chargit 20dh w ma wslatnii walo, 3afak chofo lia` · `كيفاش نشري باس ديال الانترنيت`
