# Interface unique Beevarium : design

Statut : valide par le concepteur le 2026-11-28 (Statistiques accessibles depuis l'Accueil, sans 5e onglet).
Remplace en partie la decision D6 (2026-11-26) et l'ADR 0020 : la « Version complete » disparait.

## 1. Intention

Le 2026-11-28, le concepteur a parcouru l'interface mobile v1 (`feat/ui-mobile`, PR #10) sur le simulateur iOS avec le compte vitrine : « c'est super, ca repond bien », « le design est sublime ». Deux problemes :

- un bouton en bas de l'Atelier l'a renvoye vers la « Version complete » (`index.html`), et il a eu du mal a revenir a la version mobile ;
- il veut cette interface partout : dans l'application, dans le navigateur du telephone, et aussi sur ordinateur.

Ses mots : « c'est la version mobile que les utilisateurs vont voir, il faut qu'elle soit la plus complete possible », « je veux que ca avance et que tout soit coherent ».

Approche choisie par le concepteur : **A, une seule interface** (section 4).

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**

1. L'interface mobile (`mobile.html`, `mobile.css`, `js/mobile/`, moteur `js/noyau/`) couvre toutes les fonctions utilisateur de la version complete actuelle (inventaire section 5).
2. Elle s'adapte aux grands ecrans (tablette, ordinateur) sans ressembler a un telephone etire.
3. A la fin, une seule interface est servie a tous ; `index.html` et les modules du client complet sont retires. Plus aucun lien « Version complete ».
4. Chaque lot est livrable seul : a la fin d'un lot, l'application fonctionne, les tests passent, et les liens « Version complete » des fonctions couvertes sont retires.

**Non-objectifs**

- Pas de framework ni d'etape de build (ADR 0020 : modules ES natifs, sans build, reste vrai).
- Pas de nouvelle fonction metier : on reprend ce que fait la version complete, avec les memes routes API. Une route n'est modifiee que si l'ecran mobile en a besoin et que le contrat reste compatible.
- Pas d'extension de la file hors ligne : seules les visites manuelles restent saisissables hors ligne (CLAUDE.md, section API et donnees). Modifier ou supprimer une visite, une recolte, une ruche, etc. demande le reseau, avec un message clair hors ligne.
- Pas de changement de la palette ni des principes visuels de la spec v1 (`2026-11-26-ui-mobile-design.md`, section principes visuels).

**Anti-objectifs** (echec meme si « ca marche »)

- Une regression du parcours de visite terrain (4 etapes, hors ligne, une main, gants).
- Retirer `index.html` alors qu'une fonction n'existe nulle part ailleurs.
- Un ordinateur qui affiche une colonne de 400 px au milieu de l'ecran.
- Des ecrans ajoutes qui ne suivent pas le style v1 (cartes, grands titres, panneaux du bas, cibles 44/56 px).

## 3. Contraintes

- Client vanilla : un id HTML renomme ou supprime casse le demarrage (`js/dom.js`, `bindEvents`) ; `check_client_assets.sh` a chaque lot.
- Ownership verifie cote serveur, inchange ; les erreurs d'un autre compte restent des 404.
- Regles metier sensibles a respecter telles que le serveur les applique : tags (familles type/statut, `colonie morte`, tags evenementiels, hausses et mouvements), quantite « en service » auto-comptee jamais ecrasee par un formulaire, formats de materiel distincts, annees de cire et age moyen des cadres, demontage (decision D3), creation de ruche depuis le stock (D4), transvasement (F9).
- Premium : creation rapide, modeles, import et IA vocale restent reserves Premium (memes controles serveur ; l'interface affiche l'offre au lieu de l'action pour un compte gratuit).
- Role administrateur et MFA (v1.38.0) : l'administration n'est visible que pour un administrateur.
- Accessibilite : contraste >= 4,5:1, cibles 44 px (56 px pour les choix de visite), zones sures, `prefers-reduced-transparency`, mode sombre automatique.
- Application Capacitor (Android, iOS) : meme client embarque ; le retour Android et la pile d'ecrans par onglet (`js/mobile/routeur.js`) restent la reference de navigation.

## 4. Approches

- **A. Une seule interface (choisie).** On complete l'interface mobile par lots, puis on la rend adaptable aux grands ecrans, puis on retire `index.html`. Chaque fonction n'existe qu'une fois ; coherence par construction ; les deux demandes du concepteur (telephone complet, web au meme design) tiennent dans un seul chantier.
- B. Deux interfaces : completer la mobile, puis redessiner `index.html` dans le meme style. Ecartee : deux codes pour les memes fonctions, travail double, divergence inevitable.
- C. Mobile complete d'abord, ordinateur plus tard, sans decision sur l'ordinateur. Ecartee : c'est B en plus lent, l'ordinateur garde l'ancienne interface des mois.

## 5. Inventaire : ce qui manque a l'interface mobile

Releve du 2026-11-28 (client complet `index.html` + `js/*.js` contre `js/mobile/*.js`).

| Bloc | Absent ou partiel dans la mobile |
|---|---|
| Ruchers et ruches | modifier un rucher ; supprimer un rucher (avec transhumance des ruches) ; statistiques d'un rucher ; modifier une ruche ; demonter une ruche ; deplacer plusieurs ruches ; transvasement (y compris depuis la visite) ; modifier ou supprimer une reine ; retirer un tag |
| Creation en nombre | creation rapide (`/ruchers/creation-rapide`) ; modeles (`/modeles-ruche`) ; import tableur (`/import/ruches`) |
| Visites et recoltes | modifier, supprimer une visite ; filtres de l'historique ; choix en cas de conflit de synchronisation ; modifier, supprimer une recolte ; statistiques de recolte ; revue des brouillons IA vocale |
| Atelier | ajouter, supprimer du materiel ; ruches de l'atelier (ajouter, deplacer, modifier, demonter) ; types de materiel ; edition complete d'une ligne de stock |
| Statistiques | visites par mois ; syntheses par periode et avancee ; recoltes par ruche et par rucher ; dernieres visites |
| Compte | mot de passe oublie (le lien mobile ne fait rien) ; double authentification (activer, desactiver) ; modifier le profil ; reglages des tags (favoris) ; aide ; administration |

Retour terrain a integrer (2026-11-28) : dans une nouvelle visite, choisir un rucher selectionne une ruche d'office. Il faut choisir le rucher, puis la ruche, sans selection automatique.

## 6. Decoupage en lots

Ordre propose : d'abord ce qui sert au terrain, ensuite la gestion, enfin l'ordinateur.

0. **Stabiliser la v1 et fusionner la PR #10.** Mot de passe oublie fonctionnel ; choix rucher puis ruche dans la nouvelle visite ; ecran vide au demarrage quand l'API est injoignable (constate le 2026-11-28 sur iOS, le message « Connexion impossible » ne s'affiche pas). Gate complet, fusion dans `main`.
1. **Ruchers et ruches** : tout le bloc ci-dessus, statistiques de rucher comprises.
2. **Visites et recoltes** : modifier, supprimer, filtres, conflits de synchronisation, statistiques de recolte.
3. **Atelier** : tout le bloc.
4. **Compte** : mot de passe oublie (s'il n'est pas fait au lot 0), MFA, profil, reglages des tags, aide, administration.
5. **Statistiques** : ecran Statistiques complet.
6. **Creation en nombre et IA vocale** : creation rapide, modeles, import, revue des brouillons.
7. **Grands ecrans puis retrait de `index.html`.** Mise en page tablette et ordinateur (section 7), aiguillage de tous les appareils vers l'interface unique, retrait du client complet, des liens « Version complete » restants et de la preference `bee.ui`.

Pendant les lots 1 a 6, la « Version complete » reste accessible depuis le Profil pour les fonctions pas encore couvertes ; chaque lot retire les liens des fonctions qu'il couvre (Atelier, fiche ruche, visite).

## 7. Navigation et grands ecrans

**Navigation (validee par le concepteur le 2026-11-28)** : les 4 onglets et le bouton « + » restent (Accueil, Ruchers, Journal, Atelier). Les Statistiques ne deviennent pas un 5e onglet : on y accede depuis l'Accueil (« Voir les statistiques » et un appui sur un indicateur), et les statistiques d'un rucher ou d'une ruche restent dans leur fiche. Le Compte reste derriere l'avatar.

**Ecrans des nouvelles fonctions** : actions courtes en panneau du bas (supprimer, retirer un tag, deplacer) ; formulaires longs en page (modifier une ruche, un rucher, une visite, creation rapide, import). Les suppressions demandent une confirmation qui dit ce qui sera perdu.

**Grands ecrans (appel de l'agent)** :

- moins de 768 px : mise en page telephone actuelle ;
- de 768 a 1199 px : barre laterale d'icones a gauche a la place de la barre du bas, contenu plus large ;
- 1200 px et plus : barre laterale avec libelles et bouton « Nouvelle visite », listes et fiches en deux colonnes (liste a gauche, fiche a droite pour Ruchers et Journal), tableaux de statistiques sur plusieurs colonnes ;
- les panneaux du bas deviennent des fenetres centrees ; l'effet verre reste reserve aux elements flottants.

## 8. Tests et validation

- Chaque lot : `check_client_assets.sh`, tests Playwright des nouveaux ecrans a une largeur telephone (et ordinateur a partir du lot 7), erreurs console et API verifiees, gate complet avant fusion.
- Les tests du client complet (`tests/e2e/parcours.spec.js`, `simulation-apiculteur.spec.js`) ciblent `index.html` : au lot 7, chaque parcours encore utile est reecrit sur l'interface unique avant le retrait, sans perte de couverture (CLAUDE.md : ne jamais supprimer un test pour obtenir une suite verte).
- Regles metier sensibles (tags, stock, demontage, transvasement) : tests d'integration existants relances ; tests ajoutes si une route change.

## 9. Livraison

Chaque lot est developpe sur sa branche, puis fusionne dans `main` une fois le gate vert. Le deploiement reste la decision du concepteur ; par defaut, les lots sont regroupes dans une seule release (preference de releases groupees). Le correctif CORS `capacitor://localhost` et `https://localhost` sur `.env.target` est a faire avant la premiere publication de l'application sur les stores.

## 10. Documentation

- Decision D7 dans `suivi-projet.md` (interface unique, fin de la « Version complete »), D6 annotee « remplacee en partie par D7 ».
- ADR 0021 « Interface unique » : contexte, approches ecartees B et C, consequences (retrait de `index.html`, tests reecrits) ; ADR 0020 marque « remplace en partie ».
- `docs/03-architecture.md` et `README.md` mis a jour au lot 7.

## 11. Precisions (appels de l'agent, 2026-11-28)

- **Aiguillage pendant les lots 1 a 6** : inchange. Un ordinateur voit encore `index.html` ; telephones et application voient l'interface mobile.
- **Aiguillage au lot 7** : l'interface unique devient `index.html` (point d'entree de `/app/` et de Capacitor). `mobile.html` reste une simple redirection vers `index.html` pour les favoris existants. `aiguillage.js`, la preference `bee.ui` et le client complet sont retires.
- **Nouvelle visite, rucher puis ruche** : aucune ruche preselectionnee, meme quand le rucher n'en compte qu'une ; l'etape 1 reste bloquee tant qu'aucune ruche n'est choisie.
- **Aide** : reprise du contenu de l'aide actuelle dans un ecran du Profil, au style v1.
- **Administration** : reprise dans le Profil, visible seulement pour un administrateur, avec les memes actions qu'aujourd'hui.
- **Conflits de synchronisation** : la logique existe dans le moteur partage (`js/noyau/file-visites.js`), mais le rappel `surConflit` du client mobile est vide. Le lot 2 ajoute l'ecran de choix (garder ma version, garder celle du serveur) sur cette logique, avec ses tests.
- **Branches** : la PR #10 est fusionnee au lot 0. Ensuite, une branche par lot, partie de `main` et fusionnee avant le lot suivant.
- **Grands ecrans** : avant de coder le lot 7, une maquette cliquable est soumise au concepteur ; les seuils de la section 7 sont un point de depart.

## 12. Laisse au constructeur

Le detail de chaque ecran (ordre des champs, libelles, icones) en suivant la spec v1 et le style des ecrans existants ; le decoupage en modules sous `js/mobile/` ; la factorisation avec `js/noyau/` ; les noms de fonctions et de fichiers.
