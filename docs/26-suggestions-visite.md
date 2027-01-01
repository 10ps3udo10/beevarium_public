# Suggestions pour la prochaine visite (A35, Premium)

**Statut : tableau valide par le concepteur le 2027-01-01 : cas 1 a 15 et 17 a 20 (16 ecarte), tags T1 a T5 et T9 a T14 (T6 a T8 ecartes). Implemente le 2027-01-01 (`js/noyau/suggestions-visite.js`, etape Notes de la visite).**

## Principes

- Une suggestion est un texte propose apres la saisie d'une visite. L'apiculteur l'ajoute
  ou l'ignore, une a une. Rien n'est ajoute d'office.
- Ajoutee, elle coche la case indiquee et devient un point libre.
- Calcul sur le telephone a partir de la visite saisie : disponible hors ligne.
- Pas de suggestion pour un point deja present, ni pour une colonie morte.
- Au plus trois suggestions par visite, dans l'ordre du tableau (le plus urgent d'abord).
- Les tags et la regle « ruches a surveiller » (D1) ne changent pas.

## Tableau des cas

| # | Saisi pendant la visite | Case | Texte propose |
|---|---|---|---|
| 1 | Cellules royales presentes | cellules | Controler les cellules royales dans 7 jours |
| 2 | Pas de ponte et reine non vue | reine | Chercher oeufs et reine dans 7 jours ; envisager un cadre temoin |
| 3 | Reine non vue, ponte presente | reine | Ponte vue sans la reine : verifier que les oeufs sont toujours la |
| 4 | Reine vue, pas de ponte (mars a septembre) | reine | Reine sans ponte : verifier la reprise dans 10 jours |
| 5 | Reserves critiques | nourriture | Verifier les reserves et l'effet du nourrissement dans 7 jours |
| 6 | Couvain faible (avril a septembre) | couvain | Revoir la surface de couvain dans 2 semaines |
| 7 | Cadre temoin ajoute | cellules | Regarder le cadre temoin dans 4 jours : cellules royales ou non |
| 8 | Nouvelle reine ou cellule royale introduite | reine | Verifier la ponte de la nouvelle reine dans 3 semaines, sans deranger avant |
| 9 | Traitement varroa commence | comportement | Retirer le traitement a la date prevue par la notice, puis controler son efficacite par un comptage |
| 10 | Note de 2 sur 5 ou moins | comportement | Colonie faible : verifier qu'elle se redresse, envisager une reunion |
| 11 | Corps presque plein (8 cadres de couvain sur 10, avril a juin) sans hausse | couvain | Surveiller l'essaimage et poser une hausse |
| 12 | Hausse posee | nourriture | Verifier le remplissage de la hausse |

## Cas complementaires

| # | Saisi pendant la visite | Case | Texte propose |
|---|---|---|---|
| 13 | Visite en juillet ou aout, sans traitement en cours | comportement | Compter les varroas pour decider de la date du traitement |
| 14 | Reserves correctes ou critiques (septembre et octobre) | nourriture | Completer les reserves avant l'hiver : soupeser la ruche |
| 15 | Toutes les hausses retirees | nourriture | Verifier les reserves du corps et compter les varroas |
| 17 | Transvasement | comportement | Verifier dans 7 jours que la colonie occupe son nouveau contenant |
| 18 | Ruchette ou nucleus presque plein (5 cadres de couvain sur 6, avril a juillet) | couvain | Prevoir le passage en ruche |
| 19 | Tag `orpheline` pose | reine | Introduire une reine ou un cadre de jeune couvain sans tarder |
| 20 | Couvain faible et reserves critiques | nourriture | Colonie en difficulte : nourrir et reduire le volume avec une partition |

## Suggestions declenchees par un tag

Proposees quand le tag est pose pendant la visite. Si un cas ci-dessus dit deja la meme
chose, une seule suggestion est proposee.

| # | Tag pose | Case | Texte propose |
|---|---|---|---|
| T1 | `bourdonneuse` | reine | Reunir ou remerer sans tarder |
| T2 | `reine a remplacer`, `vieille reine` | reine | Prevoir le remplacement de la reine |
| T3 | `ponte faible`, `couvain irregulier` | couvain | Revoir la ponte et l'aspect du couvain dans 10 jours |
| T4 | `a nourrir`, `reserves faibles` | nourriture | Nourrir, puis verifier les reserves dans 7 jours |
| T5 | `candi pose`, `sirop donne` | nourriture | Verifier dans 7 jours ce qui a ete consomme |
| T9 | `suspicion maladie`, `quarantaine` | couvain | Revoir sous 7 jours sans echanger de cadres ; demander un avis sanitaire |
| T10 | `pillage` | comportement | Reduire l'entree et verifier que le pillage a cesse |
| T11 | `fausse teigne` | comportement | Retirer les cadres atteints et resserrer la colonie |
| T12 | `agressive`, `essaimeuse` | comportement | Suivre le comportement ; envisager de changer de reine |
| T13 | `division prevue`, `essaim recent` | cellules | Verifier cellules royales et ponte dans 3 semaines |
| T14 | `cadres a renouveler`, `manque cadres`, `plancher a nettoyer`, `toit a verifier` | comportement | Apporter le materiel a la prochaine visite |

Non proposes : frelon asiatique et couvain en mosaique. Ni la visite ni les tags ne les
saisissent ; ils restent des points libres.

## Lecture du tableau par le code

La visite ne saisit pas tout : voici comment les cas sont detectes.

- Cas 7 : mouvement « Ajout cadre temoin ».
- Cas 8 : tag `remereage en cours` ou `jeune reine` pose pendant la visite.
- Cas 9 : tag `traitement varroa` pose. Cas 13 : ce tag ni pose ni deja sur la ruche.
- Cas 12 : nombre de hausses saisi. Cas 15 : hausse presente avant, absente maintenant.
- Cas 11 : corps hors ruchette et nucleus, a partir de 8 cadres de couvain.
- Le cas 5 ou 20 remplace T4, le cas 5 remplace T5, le cas 6 remplace T3, le cas 1 remplace T13.
- Cas 18 : pas propose si un transvasement est saisi dans la meme visite.
- « Point deja present » : point libre de la visite en cours (ceux d'avant sont remplaces).
- Les suggestions ecartees par « Ignorer » ne le sont que pour la visite en cours, et
  la correction d'une visite n'en propose pas.

## Sur l'Accueil et la fiche rucher

« A surveiller » reprend les points notes et, en Premium, les suggestions recalculees de la
derniere visite si elle date de 30 jours au plus (`GET /statistiques/suivi`). Les ruches a
motif passent devant. Un tag retire ou expire ne propose plus rien. Un refus (« Ignorer »)
ou un point supprime ne sont pas memorises : la suggestion peut reapparaitre.
