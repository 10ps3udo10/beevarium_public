# Deduction des consommables depuis les visites et traitements (A36, A42)

**Statut : a valider par le concepteur. Aucun code.**

## Deja decide (A36)

Sirop, candi et proteines se deduisent depuis la visite (quantites facultatives), les
lanieres depuis les traitements, les feuilles de cire jamais. Stock insuffisant : la
visite est enregistree, le stock passe en « a verifier ». Apres un recomptage, corriger
une visite anterieure ne change plus le stock. Gratuit.

## A valider

| # | Question | Proposition |
|---|---|---|
| D1 | Comment reconnaitre le consommable a deduire ? | Un usage choisi sur la fiche (sirop, candi, proteines, lanieres), un seul consommable par usage. Pas de reconnaissance par le nom. |
| D2 | Ou saisir dans la visite ? | Etape Materiel, « Nourrissement » : un champ par usage qui a un consommable actif. Rien si aucun. |
| D3 | Quelles unites ? | Sirop en l ou ml, candi et proteines en kg ou g, lanieres a l'unite ; conversion automatique. Autre unite : pas de champ. |
| D4 | Stock insuffisant | Stock a 0, mention « Stock a verifier » jusqu'a la prochaine saisie manuelle de la quantite. |
| D5 | Recomptage | Toute modification manuelle de la quantite en est un : les visites datees d'avant ne touchent plus le stock. |
| D6 | Correction ou suppression d'une visite | Seule la difference est appliquee, rien n'est deduit deux fois (sauf D5). |
| D7 | Traitements | Champ « Lanieres utilisees » (total) sur le traitement ; annuler le traitement les remet en stock. |
| D8 | Hors ligne | Les quantites voyagent avec la visite et sont deduites a la synchronisation, une seule fois. |
| D9 | Suggestions et tags | Les tags `candi pose` et `sirop donne` ne deduisent rien sans quantite saisie. |

## Impact technique

Une migration (usage et date de recomptage sur `consommables`, table des mouvements lies
aux visites et traitements), la route des visites et des traitements, la saisie, l'export
du compte et les tests.
