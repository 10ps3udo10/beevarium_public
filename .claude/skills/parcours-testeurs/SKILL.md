---
name: parcours-testeurs
description: Analyse anonyme et en lecture seule du comportement des testeurs de la beta Beevarium (sessions, ecritures, erreurs, ecrans ouverts, donnees creees) pour trouver blocages et abandons. A utiliser avant une release, apres un e-mail aux testeurs ou une vague d'inscriptions, ou quand le concepteur demande ce que font les testeurs.
---

# Parcours des testeurs

Complete `retours-testeurs` : la plupart des testeurs n'ecrivent pas, leurs traces parlent.

1. Demander ou retrouver les numeros des comptes du concepteur a exclure (ordre d'inscription). Ils changent si un compte plus ancien est supprime : les reverifier.
2. Lancer, sortie dans un dossier ignore par Git :
   `bash .claude/skills/parcours-testeurs/parcours.sh <utilisateur>@<vps> <exclus> <jours> > artifacts/retours/<date>-parcours.txt`
3. Lire dans cet ordre :
   - **Comptes** : rucher sans ruche, ruches sans visite, compte jamais revenu ;
   - **Sessions** : session courte sans ecriture, session finissant sur une erreur ;
   - **Ecritures et erreurs** : 4xx repetes sur la meme action (formulaire incompris), 5xx (bug) ;
   - **Ecrans** : route jamais ouverte (fonction introuvable), p95 eleve.
4. Verifier chaque hypothese dans le code et en local avant de conclure. Avec aussi peu de comptes, donner des nombres (« 3 testeurs sur 12 »), jamais de pourcentage, et separer le constat de l'interpretation.
5. Rendre : blocages classes par nombre de testeurs touches, cause probable, correction proposee, ce qui reste inconnu. Le concepteur choisit.

Regles : lecture seule ; jamais d'e-mail, de nom ni de contenu saisi (notes, noms de rucher, messages) dans la sortie ; aucun detail individuel dans le depot, les commits ou la memoire. Pour une question non couverte, ecrire une requete a part qui commence par les deux memes `SET`.
