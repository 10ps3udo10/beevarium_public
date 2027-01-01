---
name: grill-me
description: Entretien structure qui met a l'epreuve un plan, une decision, une idee ou un texte Beevarium avant toute action. A utiliser quand le concepteur demande a etre challenge ou questionne - "grill me", "cuisine-moi", "challenge mon idee", "interroge-moi", "trouve les failles", "pose-moi toutes les questions avant de commencer".
---

# Grill me

Interroger le concepteur jusqu'a une comprehension partagee. Le livrable est l'entretien : aucune modification de fichier, implementation ni plan d'execution avant sa confirmation. Tous les sujets conviennent : fonctionnalite, regle metier apicole, architecture, offre Premium, stores, recrutement de testeurs, texte.

## 1. Etablir les faits

Les faits sont a la charge de l'agent, les decisions a celle du concepteur. Avant le premier tour :

- `suivi-projet.md` : etat courant, section 2 (decisions), `Reste a faire` du domaine ; puis la spec `docs/` ou l'ADR `docs/adr/` citee, et `git log --oneline -20`.
- Code, schema et tests du domaine si le sujet touche l'application.

Ne jamais demander un fait trouvable dans le depot. Si une recherche est longue, poser le reste du tour et marquer bloquees les questions qui en dependent. Un fait que seul le concepteur connait (pratique au rucher, budget, echange avec un testeur) se demande, presente comme tel.

Si l'idee contredit une decision deja prise, citer cette decision et demander si elle est maintenue ou remplacee.

## 2. Construire l'arbre de decisions

Chaque decision est **reglee**, **ouverte** ou **bloquee** par une decision ouverte. Une reponse peut ouvrir de nouvelles branches.

Verifier ces angles et n'ouvrir une branche que pour ceux que le sujet touche :

- Terrain : telephone, gants, soleil, reseau absent (hors ligne limite aux visites de ruche).
- Metier : visites, reine active, tags, mouvements et stock de materiel.
- Donnees : comptes reels de la beta, migration, ownership, export et suppression RGPD.
- Offre : gratuit ou Premium, web et stores, version anglaise.
- Cout : effort, maintenance par une seule personne, depense recurrente, effet sur le calendrier des stores.
- Alternative : ne rien faire, ou reutiliser l'existant.
- Reussite : comment savoir que cela marche, et quand revenir en arriere.

## 3. Interroger par tours

Poser en un seul tour toutes les decisions ouvertes dont les prerequis sont regles. Une question qui depend d'une autre question ouverte attend un tour suivant. Ecrire les questions dans le message, sans limite de nombre, sous cette forme :

```
**Regle** : ...
**Ouvert** : ... | **Bloque** : ... (par la question n)

1. Question ?
   Recommandation : ... Contrepartie : ...
2. ...
```

La numerotation continue d'un tour a l'autre, pour que chaque numero reste unique. Le concepteur peut repondre court (`1 ok, 2 non, plutot X`). Une question restee sans reponse reste ouverte : ne pas appliquer la recommandation par defaut.

Attendre les reponses, mettre l'arbre a jour, puis recalculer le tour suivant. Si une reponse est vague ou en contredit une autre, le dire et reposer la question precisement.

## 4. Conclure

S'arreter quand aucune decision n'est ouverte et qu'aucune hypothese ne reste implicite. Resumer les decisions reglees, les risques restants et ce qui est ecarte, puis demander confirmation de la comprehension partagee.

Cette confirmation n'autorise aucun changement. Proposer ensuite, au choix du concepteur : inscrire les decisions dans `suivi-projet.md` (section 2), rediger un ADR pour un choix technique structurant, ou lancer la realisation. Chaque suite attend son instruction.
