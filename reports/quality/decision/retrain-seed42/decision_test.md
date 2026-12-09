# Moteur de décision rejoué sur `test` (prédictions retrain-seed42)

1107 messages. Mesure seule, aucun réglage (données synthétiques).

| Mesure | Valeur |
|---|---|
| Messages à escalader (needs_human ou urgence 3) | 150 |
| **Erreurs critiques** (non escaladés) | **35** (0.2333) |
| Taux d'escalade / précision | 0.1355 / 0.7667 |
| Taux de clarification | 0.0325 |
| Réponses automatiques : taux / exactitude | 0.8229 / 0.9133 |
| Hors périmètre : repli approprié | 0.7333 |

Actions : {"clarification": 36, "escalade": 134, "gabarit_direct": 43, "hors_perimetre": 10, "reponse_ancree": 868, "securite_escalade": 16}

Erreurs critiques par écriture : {"arabic": 22, "arabizi": 7, "mixed": 6}

Intentions des erreurs critiques : {"file_complaint": 3, "data_not_working": 2, "excess_charges": 2, "sim_blocked_puk": 2, "refund_compensation": 2, "mm_transaction_issue": 2, "mm_account_access": 2, "invoice_dispute": 2, "device_repair_warranty": 2, "deactivate_line": 1}

## Exactitude de l'intention par `script`

| Strate | Exactitude | n |
|---|---|---|
| arabic | 0.887 | 592 |
| arabizi | 0.891 | 293 |
| mixed | 0.896 | 222 |

## Exactitude de l'intention par `ville`

| Strate | Exactitude | n |
|---|---|---|
| El Jadida | 0.928 | 167 |
| Errachidia | 0.880 | 159 |
| Laâyoune | 0.861 | 165 |
| Oujda | 0.903 | 216 |
| Safi | 0.860 | 207 |
| Tétouan | 0.907 | 193 |

## Exactitude de l'intention par `profession`

| Strate | Exactitude | n |
|---|---|---|
| café owner | 0.892 | 195 |
| construction foreman | 1.000 | 1 |
| construction site foreman | 1.000 | 1 |
| construction worker | 0.878 | 156 |
| delivery driver | 0.891 | 184 |
| elderly man helped by grandson | 1.000 | 5 |
| elderly man helped by his daughter | 0.875 | 8 |
| elderly man helped by his granddaughter | 0.929 | 14 |
| elderly man helped by his grandson | 0.926 | 27 |
| elderly man helped by his nephew | 1.000 | 1 |
| elderly man helped by his son | 0.857 | 14 |
| elderly man helped by son | 0.500 | 2 |
| elderly man's son | 1.000 | 1 |
| elderly woman helped by daughter | 1.000 | 4 |
| elderly woman helped by granddaughter | 1.000 | 1 |
| elderly woman helped by grandson | 1.000 | 1 |
| elderly woman helped by her daughter | 0.923 | 13 |
| elderly woman helped by her granddaughter | 1.000 | 16 |
| elderly woman helped by her grandson | 0.962 | 26 |
| elderly woman helped by her nephew | 0.667 | 3 |
| elderly woman helped by her niece | 1.000 | 2 |
| elderly woman helped by her son | 0.923 | 13 |
| elderly woman helped by niece | 1.000 | 1 |
| elderly woman helped by son | 1.000 | 3 |
| former café owner | 1.000 | 1 |
| high-school teacher | 0.856 | 188 |
| young graduate | 0.893 | 225 |
| young graduate paying his grandmother's line | 1.000 | 1 |

## Exactitude de l'intention par `generator`

| Strate | Exactitude | n |
|---|---|---|
| claude-opus-5.5 | 0.890 | 1107 |

## Exactitude de l'intention par `round`

| Strate | Exactitude | n |
|---|---|---|
| 1 | 0.890 | 1107 |
