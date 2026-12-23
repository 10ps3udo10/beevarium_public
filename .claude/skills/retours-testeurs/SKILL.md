---
name: retours-testeurs
description: Releve et traite les retours testeurs de la beta Beevarium (liste des retours non traites, tri, classement apres livraison). A utiliser pour le suivi hebdomadaire.
---

# Retours testeurs

1. Lister les non traites : `bash scripts/linux/list_beta_feedback.sh` (`--tous` pour l'historique). Cible la beta en lecture ; ne creer aucune donnee.
2. Trier : bug reproductible, amelioration UX, hors perimetre, question. Pour un bug : reproduire en local, puis test de non-regression et correction groupee avec les retours voisins.
3. Prioriser selon `suivi-projet.md` (Reste a faire) ; proposer au concepteur les retours a implementer, sans nouvelle grande fonctionnalite non demandee.
4. Apres livraison seulement : `bash scripts/linux/classer_beta_feedback.sh` pour classer les retours traites, avec note de traitement.
5. Ne jamais recopier d'e-mail ni de donnee personnelle de testeur dans le depot ou les notes de commit.
