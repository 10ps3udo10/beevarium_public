# Suivi de projet Beevarium

Handoff et pilotage : etat courant, decisions, reste a faire. Les journaux de session detailles sont dans l'historique Git du depot prive.

**Derniere mise a jour : 2027-01-01** (beta et app-dev en `v1.57.0-a-surveiller`, verifiees le 2027-01-01 : `/health` 1.57.0, aucune erreur dans les journaux, `beta: true` sur `/auth/inscription` ; app iPhone d'essai reconstruite, app Android a reconstruire ; depot public en retard d'une version)

**Reprise de la prochaine session** :
- 2026-12-22 : nouveau message de recrutement publie par le concepteur dans plusieurs groupes Facebook, retours attendus (relever avec le skill `retours-testeurs`). Memos vocaux enregistres par le concepteur : a deposer dans `tests/ia-vocale/memos/` (ignore par Git, jamais publie), noms `dictee-01.m4a` a `dictee-10.m4a` selon `tests/ia-vocale/dictees-reference.md`, puis essai sur Mac des modeles.
- Deploye le 2026-12-22 (soir) : `v1.45.2-reine` (bouton « Ajouter une reine », pip retire de l'image, scan d'images, proxy 3.4), image d'app-dev reutilisee par la beta, `/health` 1.45.2 partout, aucune 500. Images tierces du VPS mises a jour (Postgres 16, Netdata, proxy 3.4) avec sauvegarde `beevarium-target-20261222-211102.sql`.
- Deploye le 2026-12-22 : `v1.45.1-retour-android` (bouton retour Android A20, actions cadre temoin avec migration `20261222`, CORS mobile actif, SQLAlchemy 2.1.10, email-validator 2.4.0) sur app-dev (gate vert) puis beta, sauvegarde `beevarium-target-20261222-174915.sql`. Verifie en lecture seule : `/health` en `1.45.1` sur `beta`, `app` et app-dev, migration appliquee, actions presentes, aucune erreur 500, preflight CORS 200 pour `https://localhost` et `capacitor://localhost`, 400 pour une autre origine. `v1.45.0` taguee mais jamais deployee.
- Reprise d'image (A21) confirmee au deploiement de v1.50.0 (2026-12-23) : la beta reutilise l'image testee sur app-dev. `deploy.sh` termine maintenant par `main "$@"; exit` (bash relit le script remplace par `git pull`).
- `https://app.beevarium.fr` en service (DNS OVH, Caddy via Ansible, Let's Encrypt jusqu'au 2027-03-04), meme stack que `beta`, CORS mobile actif depuis le 2026-12-22. Au passage en production : `PUBLIC_BASE_URL` (liens de reset) et `WATCHDOG_HEALTH_URL` sur `app`.
- Deploiement : l'agent pousse `main` et les tags ; le concepteur lance `deploy.sh`. `deploy_release.sh` construit en `--pull --no-cache` (correctifs OpenSSL). `BEEVARIUM_DEPLOY_YES=1` saute la saisie de `beta` : l'alias `bee-deploy` du poste reste a adapter par le concepteur (refuse a l'agent). Duree d'un deploiement complet : environ 6 min.
- Decisions du 2026-12-04 : A18 a A21 (section 2). Micro-entreprise : creation en attente, sans date arretee (A38, remplace la date du 2026-12-24) ; puis comptes Google Play et Apple Developer ; mentions legales a passer de l'anonymat (A5) au nom et SIRET une fois le numero obtenu.
- Ecart connu, non bloquant : les statistiques filtrent les recoltes par `ruche_id`, donc une recolte dont la ruche a ete supprimee sort des totaux, alors que l'export registre la garde (`statistiques.py` lignes 311, 450, 531).
- Sans decision, possibles en attendant : build iOS sur simulateur ; retours testeurs (skill `retours-testeurs`) ; IA vocale des que les memos vocaux du concepteur sont prets.
- PR Dependabot : aucune ouverte (#1 fusionnee, #9 fermee). `gh` authentifie sur le poste (`~/bin/gh`).
- Fichiers non suivis laisses tels quels : `dossier-vae-beevarium.md`, `tests/ia-vocale/`.

# 1. Etat courant

| Element | Etat |
|---|---|
| Beta | `v1.57.0-a-surveiller` (2027-01-01, `/health` en `1.57.0`) sur https://beta.beevarium.fr et https://app.beevarium.fr |
| Test | `~/app-dev` (VPS, port 18001) : `v1.57.0-a-surveiller` |
| Accueil | https://beevarium.fr et `www` : page statique `site/`, Caddy |
| Depot public | `github.com/10ps3udo10/beevarium_public`, application mobile et client web sous GPL-3.0, reste sans licence libre, un commit, synchronise avec `main` (`v1.56.1-dependances`) le 2027-01-01 |
| Hebergement | VPS Debian 12, Caddy + Docker Compose (acces dans `CLAUDE.local.md`) |
| Sauvegardes | locales 03h15 UTC (14 jours), hors site chiffrees 03h45 UTC, restauration de controle le dimanche |
| Supervision | alertes e-mail toutes les 5 min vers `contact@beevarium.fr` |
| Testeurs | inscription libre, Premium pendant la beta ; premier testeur le 2026-10-04 ; recrutement (groupes Facebook) lance le 2026-11-24, relance le 2026-12-22 |

**Prochaine etape** : stores (micro-entreprise puis comptes, `docs/07-roadmap.md` section 4) ; en attendant, iOS simulateur, retours testeurs, IA vocale.

# 2. Decisions du concepteur

| # | Date | Sujet | Decision |
|---|---|---|---|
| D1 | 2026-10-03 | Ruches a surveiller | Reine >= 2 ans ; note <= 2 ; pas de ponte ou reine non vue ; couvain < 30 % en saison ; pas de visite depuis 21 j (avril-septembre) ou 60 j ; tag `orpheline`. Tag `a surveiller` pose et retire automatiquement, sans toucher un tag manuel. |
| D2 | 2026-10-03 | Saison | Annee civile ; `Saison derniere` = annee precedente. |
| D3 | 2026-10-03 | Demontage de ruche | Archivage : elements remis en stock, reine terminee, historique conserve dans les statistiques. |
| D4 | 2026-10-03 | Creation de ruche | Origine `Stock atelier` (refus si insuffisant) ou `Nouveau materiel`. |
| D5 | 2026-10-03 | Publication | Depot public a historique neuf, sans licence ; depot d'exploitation prive ; `export_public.sh` puis envoi force apres feu vert. |
| D6 | 2026-11-26 | Interface mobile | Interface dediee pour tout telephone : 4 onglets (Accueil, Ruchers, Journal, Atelier) + bouton « + » ; verre seulement sur les elements flottants ; visite en 4 etapes ; `note_texte`. ADR 0020, spec `docs/superpowers/specs/2026-11-26-ui-mobile-design.md`. Fin de la « Version complete » par D7. |
| D7 | 2026-11-28 | Interface unique | L'interface mobile devient celle de tous les appareils (grands ecrans adaptes), `index.html` ancien client retire ; Statistiques depuis l'Accueil. ADR 0021, spec `docs/superpowers/specs/2026-11-28-interface-unique-design.md`, plans `docs/superpowers/plans/2026-11-2*`. **Livree en v1.40 et v1.41 : l'interface ressemble a une application, ne pas la remettre en chantier.** |
| F9 | 2026-10-03 | Transvasement | La fiche suit la colonie (identifiant conserve, nouveau possible) ; ancien contenant en stock ; provenance stock, nouveau materiel ou ruche preparee a l'Atelier ; tag `production` suggere. |
| A1 | 2026-10-04 | Recolte d'un rucher | Parts egales ; la confirmation affiche le poids par ruche. |
| A2 | 2026-10-04 | Age de la reine | Compte depuis `reine_date_mise_en_place` ; sans date : jour de saisie (annee en cours) ou 1er juillet (annee passee). |
| A3 | 2026-10-04 | Couvre-cadres | Un par ruche, remis en stock au demontage. |
| A4 | 2026-10-04 | Suppression de rucher | Ruches vivantes uniquement vers un autre rucher (transhumance), jamais a l'Atelier. |
| A5 | 2026-10-04 | Ouverture beta | Editeur particulier anonyme (LCEN art. 6-III-2), contact `contact@beevarium.fr` ; testeurs Premium ; inscription libre sans code. |
| A6 | 2026-10-04 | Saisie en nombre | Creation rapide gratuite ; import tableur Premium (modeles gratuits, A31) ; pas de duplication de rucher ; numerotation automatique modifiable ; reines saisies ensuite. |
| A7 | 2026-10-28 | Industrialisation | Etapes R1 a R14 dans `docs/07-roadmap.md` section 7. |
| A8 | 2026-11-29 | IA vocale | sherpa-onnx sur le telephone, modele embarque (pas de telechargement), hors ligne ; Moshi ecarte. |
| A9 | 2026-11-30 | Tags colores | Rouge grave, jaune a surveiller, bleu elevage, vert neutre ou positif, gris format ou atelier. |
| A10 | 2026-11-29 | Suppression de visite | Pas de suppression (le serveur ne defait pas tags, cadres, hausses) ; archivage envisage pour l'historique du registre. |
| A11 | 2026-12-01 | Registres | Format et acces remplaces par A31 (Excel et PDF, gratuit, suggestions de produits gratuites). Historique : export tableur xlsx seul, pas de PDF ni `reportlab` (2026-12-03) ; traitements cibles ; export et catalogue produit Premium ; saisie libre des produits avec aide ; commune et code postal obligatoires a la creation d'un rucher. Detail : `docs/22-cadrage-registres.md`. |
| A12 | 2026-10-05 | Journal `api_events` | Conserve 6 mois, purge nocturne avant le dump (`API_EVENTS_RETENTION_MONTHS`) ; premieres suppressions en fevrier 2027. |
| A13 | 2026-11-24 | Application mobile v1 | Spec `docs/superpowers/specs/2026-11-24-application-mobile-v1-design.md`. Capacitor avec client embarque ; parite complete avec le web ; sortie directe en v1 (pas de beta sur les stores). Achat du Premium : voir A30 (remplace le 2026-12-31 l'achat sur le web seul). La beta devient la production (memes donnees), API sur `app.beevarium.fr`, `beta` reste un alias. |
| A14 | 2026-11-29 | Couleurs de visite | Note 4-5 vert, 3 jaune, 1-2 rouge ; reine vue et ponte vert, sinon jaune ; couvain faible jaune ; reserves critiques rouge. |
| A15 | 2026-10-05 | Occupation des cadres | Capacite d'un corps : 10 (Dadant, Langstroth), 8 (Warre), 6 (ruchette), hors Atelier. |
| A16 | 2026-10-28 | Materiel | Pas de suppression de ligne de materiel ; l'Atelier masque les lignes a 0 ; un ajout reutilise la ligne existante. |
| A17 | 2026-11-29 | Premium dans l'interface | Une fonction Premium reste visible et grisee (« Fonction Premium ») pour un compte gratuit. |
| A18 | 2026-12-04 | Statut juridique | Micro-entreprise (accord de principe) ; creation par le concepteur, puis comptes Google Play et Apple Developer ouverts des le SIRET obtenu. |
| A19 | 2026-12-04 | Domaine de production | `app.beevarium.fr` active des maintenant (meme stack, `beta` en alias) ; CORS ouvert aux origines Capacitor `https://localhost` et `capacitor://localhost`. Fin du Premium gratuit decidee plus tard. |
| A20 | 2026-12-04 | Bouton retour Android | Panneau, puis ecran precedent, puis Accueil, puis quitte. |
| A21 | 2026-12-04 | Deploiement | La beta reprend l image construite et testee sur app-dev ; `BEEVARIUM_DEPLOY_YES=1` (alias `bee-deploy`) enchaine la beta sans saisie si app-dev et le gate passent. L agent pousse `main` et les tags. |
| A22 | 2026-12-23 | Rythme de livraison | Une release par jour avec le maximum d avancees ; release separee pour une fonctionnalite significative. Lancement vise fin fevrier ou debut mars 2027. |
| A23 | 2026-12-23 | Couleur des reines | Code international par dernier chiffre de l annee (0/5 bleu, 1/6 blanc, 2/7 jaune, 3/8 rouge, 4/9 vert) ; annee de mise en place par defaut, modifiable par l apiculteur. |
| A24 | 2026-12-23 | Lancement | Version anglaise et notifications push voulues au plus tot (avant le lancement si possible) ; les push dependent des comptes stores. |
| A25 | 2026-12-27 | Moteur de dictee | TinyASR a la place de sherpa-onnx et Kroko ; application mobile et client web embarque sous GPL-3.0, serveur hors licence libre (ADR 0025). Remplace le moteur de A8 et, pour l'application, « pas de licence » de D5. |
| A26 | 2026-12-27 | But de l'IA vocale | Saisie complete d'une visite a la voix, puis assistant vocal (consulter et modifier ruches et ruchers). La dictee d'une note n'est qu'une etape. |
| A27 | 2026-12-29 | Premium des testeurs | Tout compte cree avant la fermeture des inscriptions a la beta garde Premium gratuitement, tant que le service existe (CGU). Contenu du Premium pas encore fige. |
| A28 | 2026-12-29 | Taille de la beta | Inscriptions fermees a 40 testeurs (`BETA_MAX_COMPTES`) ; le concepteur masque alors ses publications Facebook. |
| A29 | 2026-12-29 | Modeles vocaux | Aucun modele ni service vocal payant, Kroko ou autre. Kroko Community (CC-BY-SA) : usage commercial confirme par ecrit le 2026-12-28 avec attribution « speech-to-text by kroko.ai » ; candidat gratuit pour iOS, App Store a confirmer. |
| A30 | 2026-12-31 | Vente du Premium | Achat dans l'application iOS et Android des la sortie du Premium (remplace A13) ; sortie gratuite si le paiement n'est pas pret ; vente sur le site apres le lancement. Formules annuelle et mensuelle, pas d'achat a vie, un seul mois d'essai par utilisateur. |
| A31 | 2026-12-31 | Gratuit et Premium | Gratuit : 2 ruchers, 40 ruches actives en tout, registre (Excel et PDF, `reportlab`), modeles de ruche, suggestions de produits de traitement, points a surveiller, consommables, journal d'entretien. Premium : ruchers et ruches illimites, visite dictee, suggestions pour la prochaine visite, import de tableur. Remplace A11 (xlsx seul, export et produits Premium) et A6 (modeles Premium). Contenu encore susceptible d'evoluer. |
| A32 | 2026-12-31 | Ruche active | Placee dans un rucher, hors colonie morte, ruche archivee ou demontee et ruche a l'Atelier. Retrait de `colonie morte` toujours accepte ; seuls les nouveaux ajouts sont bloques a partir de 40. |
| A33 | 2026-12-31 | Fin d'abonnement ou d'essai | Lecture seule au-dela de 2 ruchers et 40 ruches, choix sous 30 jours, rien n'est supprime. Regles detaillees : `docs/11-paiements-et-abonnements.md`. |
| A34 | 2026-12-31 | Sortie gratuite eventuelle | Limites actives des la sortie, message « Premium bientot disponible », fonctions Premium masquees dans les applications tant qu'elles ne sont pas en vente (exception temporaire a A17). |
| A35 | 2026-12-31 | Points a surveiller et suggestions | Cases (reine, couvain, cellules, nourriture, comportement) et points libres saisis avec la visite, remplaces a la suivante ; hors visite, modification en ligne. Suggestions Premium proposees une a une, jamais ajoutees d'office ; tableau des cas redige avec nos mots et valide avant le code. Suggestions de tags et D1 restent gratuites. |
| A36 | 2026-12-31 | Consommables | Stock separe des elements de ruche, tenu a la main, gratuit, avec unites et decimales ; liste activable et completable (sirop, candi, proteines, lanieres, feuilles de cire, sucre, acide oxalique, pots, couvercles, etiquettes, fil a cadre, combustible d'enfumoir). Deduction depuis les visites (sirop, candi, proteines, champs de quantite facultatifs) et les traitements (lanieres) ; feuilles de cire sans deduction. Stock insuffisant : visite enregistree, « stock a verifier » ; apres recomptage, corriger une visite anterieure ne change plus le stock. |
| A37 | 2026-12-31 | Entretien du materiel | Journal par lot (date, action, materiel, nombre, note), gratuit, sans lien avec le stock ni le registre. |
| A38 | 2026-12-31 | Micro-entreprise | Creation en attente, sans date arretee (remplace la date du 2026-12-24). |
| A39 | 2026-12-31 | Dictee iPhone | Demander un accord ecrit aux auteurs de TinyASR ; a defaut Kroko si sa licence est compatible avec l'App Store, sinon iPhone sans dictee au lancement. Reconnaissance vocale d'Apple ecartee. |
| A40 | 2026-12-31 | Textes publics | Publies avec la livraison de la limite, en ne citant que les fonctions disponibles. Ne pas mettre en avant l'absence de publicite ; la phrase sur la mesure d'audience reste. « Une appli complete », pas « la plus complete ». |
| A41 | 2026-12-31 | Suppression de compte | Toujours possible et efface tout, ruches bloquees comprises ; avec la vente, avertir que l'abonnement store n'est pas resilie et donner le lien de gestion. |
| A42 | 2026-12-31 | Ordre des chantiers | Marquage des comptes beta ; limite de 40 ; registre, modeles et traitements gratuits puis PDF ; points a surveiller puis suggestions ; consommables, deduction, journal ; textes et essais sur telephones ; achats integres et fin d'abonnement. Deduction depuis les visites reportable apres la sortie. |

# 3. Reste a faire

## Beta
- [x] Plafond de cadres par format (2027-01-01, non deploye) : Dadant 12, Langstroth 10, Warre 8, ruchette et nucleus 6, autre 20. Formulaires refuses (422) ; visites ramenees au plafond. Les ruches deja au-dela sont a corriger a la main.
- [x] Suggestions de prochaine visite (A35, Premium) : implementees d'apres `docs/26-suggestions-visite.md` ; a essayer sur telephone.
- [x] Lot du 2026-12-29 (deploye en v1.55.0), d'apres le parcours reel des testeurs (15 externes : 12 avec un rucher, 9 avec une ruche, 6 avec une visite, 2 ont envoye un retour) : un rucher vide propose d'ajouter des ruches (avant : « Visiter une ruche », ajout cache dans « … ») ; l'Accueil guide vers l'ajout de ruches avant la visite ; stock insuffisant = bouton « Utiliser du nouveau materiel » (ruche d'atelier, transvasement) ; transvasement en « Nouveau materiel » par defaut ; fermeture des inscriptions ; CGU (A27).
  - Suite de l'analyse des parcours : « Creer des ruches en nombre » demande dans quel rucher (existant preselectionne, le rucher vide d'abord ; un testeur avait cree un rucher en double, un autre avait abandonne trois fois) et replie les options ; « Nouvelle ruche » demande format et cadres (les 4 testeurs passes seulement par ce formulaire n'avaient aucun format) ; import et modele de tableur avec la colonne facultative « Annee de la reine » (cree la reine active, sans migration).
- [x] `BETA_MAX_COMPTES=45` actif sur la beta (40 testeurs + 5 comptes internes non administrateurs), verifie dans le conteneur le 2026-12-29.
- [ ] Campagne d'e-mails aux testeurs, a envoyer apres deploiement : brouillon `artifacts/retours/2026-12-29-campagne-hiver.md` (non versionne), envoi par le concepteur.
- [x] Marquage des comptes de la beta (A27, 2027-01-01, non deploye) : `users.premium_beta`, migration `20270101_users_premium_beta.sql`, pose a l'inscription quand `BETA_NEW_USERS_PREMIUM` est vrai. Avant d'activer le paiement : rattraper les comptes crees entre la migration et la nouvelle image.
- [ ] Avant la sortie stores : livrer la limite de 40 ruches, puis lever `BETA_MAX_COMPTES` et desactiver `BETA_NEW_USERS_PREMIUM`.
- [ ] Activer le chiffrement du secret TOTP (concepteur, ADR 0024) : generer `TOTP_ENCRYPTION_KEY`, la sauvegarder hors du VPS, l'ajouter a `.env.target`, deployer, sauvegarder la base, `python -m app.chiffrer_totp`, verifier une connexion MFA (procedure : `docs/06-exploitation.md` section 12). Perdre la cle = MFA inutilisable.
- [ ] Recrutement de testeurs et un mois de retours actifs, a implementer s'ils sont pertinents.
- [ ] Lot recrutement (2026-12-24, deploye en v1.53.0) : 15 invitations, 3 comptes crees depuis le 22/12, aucune inscription en erreur. Lien direct `/app/#inscription`, bouton « Creer un compte » sur l'ecran de connexion, application web installable (`manifest.webmanifest`, icones, sans service worker : pas de demarrage hors ligne), site avec image de partage, capture et liens directs, visuels Facebook (`docs/design/visuels/`). Application deployee et site publie le 2026-12-24. Reste : essayer l'installation sur un vrai telephone, puis envoyer les messages prives et le nouveau post Facebook avec `https://beevarium.fr`.
- [x] Accents francais (2026-12-24, deploye en v1.53.0) : dictionnaire d'affichage `js/i18n/fr.js`, cles, API et tags en base inchanges ; `check_i18n` refuse toute reformulation ; saisie libre d'un tag systeme avec accents ramenee au tag systeme (`tagSaisi`). Pages annexes accentuees. Restent sans accents : messages serveur contenant un identifiant ou une liste. Visuels produits sur une pile jetable au 20 juin (`docs/design/visuels/pile/`).
- [ ] Suivi hebdomadaire des retours : `list_beta_feedback.sh`, puis `classer_beta_feedback.sh` une fois livres. Reponses aux testeurs : skill `reponse-testeurs` (agent `redacteur-reponses` redige dans `artifacts/retours/`, le concepteur envoie depuis `contact@beevarium.fr`).
- [x] Retours du 2026-12-22 (`40c5bba8`, `442edabe`, meme testeur) : reponse groupee envoyee le 2026-12-22, classes traites. Cadre temoin livre (v1.45.1) ; modeles de ruche deja disponibles ; bouton « Ajouter une reine » dans la prochaine release ; vue tableau des visites et questions de visite personnalisees au backlog (non decidees).
- [ ] Alerte « Failles dans les images Docker » : images tierces mises a jour le 2026-12-22 (sauvegarde prealable, Postgres 16 et Netdata re-telecharges, proxy 3.4). Uptime Kuma 1.x accepte en entier dans `security-ignore-images.txt` jusqu'au 2027-03-22 (decision concepteur : garde pour la mesure de disponibilite). Restent signales : Go stdlib de `gosu` (Postgres) et des plugins Netdata, conteneur API d'app-dev (image supprimee, recree a la prochaine release). Verification de restauration du 2026-12-13 en echec (« the database system is starting up » : `pg_isready` repondait pendant le serveur temporaire d'initialisation) : corrige le 2026-12-23, `backup_verify.sh` et `backup_offsite_verify.sh` attendent le serveur definitif en TCP (120 s max, erreur explicite), actif sur le VPS au prochain `deploy.sh`.
- [ ] Exceptions Trivy postgres/netdata a reexaminer le 2027-01-23 (security-ignore.txt).
- [ ] Option a garder (non decidee) : remplacer Uptime Kuma par une sonde `/health` du watchdog plus frequente que 6 min (journal des mesures, `uptime_report.py` adapte, maintenances declarees autrement), puis archiver la base Kuma avant retrait.
- [x] Atelier plus visuel (deploye en v1.51.0 le 2026-12-23) : pastille icone + couleur par type de materiel (`js/mobile/icones-materiel.js`), icone neutre pour les types personnalises.
- [x] Lot du 2026-12-23 (4 builders en parallele, fusionnes sur `main`, non deploye) :
  - R1 couleur de marquage des reines (A23) : `annee_couleur` et `couleur_marquage` en lecture sur les reines, sans migration (reutilise `ruches.reine_annee_marquage`) ; graphique de la fiche ruche « Cadres / Note / Les deux » (deux echelles) ; miel du tableau de bord : recoltes de ruches supprimees comptees en vue globale (`statistiques.py`, par `user_id`).
  - R3 QR codes : planche imprimable par rucher (A4, 12 cartes) et QR d'une ruche (`js/mobile/qr-codes.js`), lien profond `/app/#ruche=<uuid>` (apres connexion si besoin) ; dans l'app native, QR vers `https://app.beevarium.fr` ; impression indisponible dans Capacitor (pas de plugin).
  - R4 Journal : vues Liste, Calendrier (mois, pastilles visites/recoltes) et Tableau (grand ecran) ; choix memorise. Le tableau n'a pas cadres de couvain, reine vue ni tags (absents de `/visites/historique`).
  - [x] Retour concepteur du 2026-12-23 (deploye en v1.50.0 le 2026-12-23) : vue Tableau du Journal aux couleurs de la vue Liste (pastilles de type, note et reine vue teintees), pleine largeur sur grand ecran, colonnes cadres de couvain, reine vue et tags. Decision du concepteur : tags enregistres par visite (`tags_ajoutes`, `tags_retires`, migration `20261225_visites_tags.sql`, sans reprise du passe : les anciennes visites n'ont pas de tags). Remplacements de famille et colonie morte notes comme retraits ; effet net nul ecarte ; en PUT/PATCH d'une ancienne visite, retraits par regle et expirations non notes (`docs/08`).
- [x] Message 422 (deploye en v1.50.0 le 2026-12-23) : une visite refusee par la validation nomme les champs en cause (`champsInvalides`, `noyau/http.js`) ; noms techniques, non traduits.
- Retours testeurs : aucun retour non traite au 2026-12-23 (soir).
- [x] R2 cellules royales : livre en v1.47.0-cellules-royales (voir Livraisons).
- [x] Version anglaise L1 (v1.48.0, deployee le 2026-12-23) : anglais americain + surcouche en-GB, ecrans terrain (navigation, connexion, Accueil, ruchers, fiche ruche, creation, tournee, import, visite, file hors ligne), choix de la langue dans Mon compte, `check_i18n` refuse les conflits de cles.
- [x] L2 (v1.49.0, deployee le 2026-12-23) : Atelier, lots de miel, traitements, Journal et recoltes, statistiques, planche QR, motifs a surveiller, Mon compte, administration, tags systeme, messages serveur frequents (`js/i18n/en/serveur.js`) ; registres xlsx restent en francais.
- [x] Lot du 2026-12-23 (soir, deploye en v1.51.0) : section notifications push dans `privacy.html` (Google/Apple, DPF ; `docs/13` a jour) ; L3 partiel : `terms`, `privacy`, `legal`, `accessibility` en `.en.html` (la version francaise fait foi), liens de l'app selon la langue (`pagePublique`), `site/en/index.html` (a publier par `deploy_site.sh`) ; pastille de couleur de la reine active dans la liste des ruches ; ecran de demarrage natif masque des que l'interface est montee (plafond 3 s). Build iOS sur simulateur OK (iPhone 18 Pro, Xcode 27.3), ecran de connexion verifie ; parcours apres connexion non testes.
- [x] Changement de mot de passe une fois connecte (deploye en v1.51.0 le 2026-12-23) : `POST /auth/change-password` (mot de passe actuel exige, 5 echecs / 15 min, autres sessions deconnectees, session courante conservee, liens de reinitialisation en attente invalides), entree dans Mon compte. CGU, mentions legales et site passes en « beta ouverte » (bouton « Creer un compte »). Verification de restauration fiabilisee.
- [ ] Concepteur : relire les traductions juridiques anglaises (LCEN, CNIL, DPF). Ecart signale : `terms.html` mentionne une beta « sur invitation » alors que l'inscription est libre depuis le 2026-10-04.
- [ ] Relecture du vocabulaire par un apiculteur anglophone (batch pour lot, Entry pour saisie, rating pour note, follower/dummy board) ; L3 (e-mails, CGU, site, stores).
- [x] Notifications N1 a N3 (v1.48.0, deployee le 2026-12-23 ; `docs/24`, ADR 0022 et 0023). N1 : reglages dans Mon compte, carte de declaration annuelle sur l'Accueil, desabonnement en un clic, tache `python -m app.notifications` + timer systemd (`scripts/systemd`, `run_notifications.sh`), seuils de visite reglables. **E-mails coupes par defaut** (`NOTIFICATIONS_EMAIL_ACTIF=false`, decision du concepteur : aucun e-mail pendant la beta). N2 : notification locale native J+7 cellules royales (plugin Capacitor, active apres `cap sync` et rebuild). N3 : push FCM, inactif sans `FCM_CREDENTIALS_FILE` et `FCM_PROJECT_ID` ; routes `POST /users/me/appareils` et `/retrait` ; dependance `cryptography==51.0.1`.
- [ ] Concepteur : creer le projet Firebase (compte de service, `google-services.json`), puis `cap sync` et rebuild de l'app ; deposer le JSON du compte de service hors depot sur le VPS (ajouter un montage en lecture seule dans `docker-compose.target.yml`, aucun volume n'existe encore pour ce fichier) et renseigner `FCM_*` dans `.env.target`.
- [x] Timer des notifications installe sur le VPS (2026-12-23, premier passage le 2026-12-24 a 06h00) ; e-mails coupes, push inactif.
- [ ] Activer les e-mails plus tard (`NOTIFICATIONS_EMAIL_ACTIF=true`) seulement apres un message prealable aux testeurs.
- [ ] Mentionner le transfert de donnees a Google et Apple (push) dans la politique de confidentialite avant l'activation du push (`docs/13`).
- [ ] Decision : permission `SCHEDULE_EXACT_ALARM` (Android) pour la notification locale J+7, ou alarme inexacte.
- [x] Simulation apiculteur (`simulation_apiculteur.sh`) verte (2026-12-23) : S1 passe par « Mettre en service » de la fiche restreinte de G01 (ruche a l'atelier), comme `mobile-atelier-ruches.spec.js`.

## IA vocale
- Livre : acces Premium, extraction structuree, brouillons et revue (`/ia-vocale`). Contrainte : aucun audio envoye au serveur, transcription sur le telephone (A8).
- [x] Essai sur Mac le 2026-12-22 (`tests/ia-vocale/resultats-essai-2026-12-22.md`) : erreurs par mot Whisper tiny 43 %, Whisper base 28 %, Zipformer fr 2023 23 %, Zipformer fr Kroko 2025 16 % (licence a confirmer). Deuxieme passe : Parakeet TDT 0.6B v3 12 % (641 Mo), Fast Conformer NeMo 21 % (136 Mo), Canary 180M 21 %, Vosk small 32 %, Omnilingual 300M 37 %. Troisieme passe (open source exige, Parakeet ecarte car trop lourd) : TinyASR 31 Mo 13,9 %, 11,5 % avec lexique apicole (GPL-3.0) ; TranscribePsy2-250M q4 188 Mo 12,5 % (licence ambigue, pas de lexique) ; Kroko beam 14,8 %, lexique sans effet. 2026-12-22 : message envoye a Tether (discussion Hugging Face) pour confirmer l'usage commercial de TranscribePsy2 (Apache-2.0 sur la fiche, « recherche et enseignement » dans l'annonce) ; choix du modele selon la reponse, sinon autre option (TinyASR sous GPL ou modele Apache moins precis). Decision attendue : modele retenu. Ensuite : lexique apicole (hotwords), 3 memos en conditions differentes (vent, voiture, rucher).
- [x] Essai du 2026-12-27 (`tests/ia-vocale/resultats-essai-2026-12-27.md`), 5 memos de plus (calme, son de rucher, moto au ralenti) : TinyASR + lexique 10,1 % (37 Mo, GPL-3.0), TranscribePsy2 q4 11,4 % (188 Mo), Kroko 14,0 % ; ces trois modeles resistent au bruit continu. Modeles a licence permissive nettement moins bons (Canary 18 %, CC-BY-4.0). Pas de reponse de QVAC a cette date. La licence de Kroko, integre au plugin, n'est pas claire non plus. Decision : TinyASR (A25).
- [x] Plugin Capacitor Android `Dictee` (2026-12-23, non deploye) : AAR sherpa-onnx 2.0.4 (la 2.0.3 existe aussi, mais l'essai a tourne en 2.0.4), modele Kroko fr streaming par defaut, remplacable par `assets/dictee/config.json`, permission `RECORD_AUDIO`, bouton « Dicter » a cote de la note de visite (natif + Premium), `scripts/linux/fetch_modele_dictee.sh`, `tests/e2e/mobile-dictee.spec.js`. Verifie sur l'emulateur (`disponible()` vrai, demarrer/arreter sans plantage) ; reconnaissance reelle au micro non testee. Reste : fiche stores (permission micro, `docs/25` absent), licence du modele.
- [x] TinyASR dans le plugin Android (2026-12-27, non deploye) : passerelle C, lexique apicole et noms des ruchers, etat « Transcription... », APK debug 48 Mo au lieu de 126. Verifie sur l'emulateur : les 15 memos transcrits par le moteur Android, demarrages et arrets rapides, mise en arriere-plan.
- [x] Essai au micro par le concepteur sur l'emulateur (micro du Mac, 2026-12-27) : texte affiche au fil de la parole. Message « Aucun son capté, vérifiez le micro » apres 4 s de micro muet.
- [ ] Essai au micro sur un vrai telephone Android (dont un ARM 32 bits si possible : compile, jamais execute).
- [ ] Avant toute publication de l'application : depot public a jour (obligation GPL).
- [x] Plugin iOS `Dictee` (2026-12-27), configuration Debug seulement, identifiant `fr.beevarium.app.essai`. Verifie sur simulateur : memos transcrits par la bibliotheque iOS, demarrages et arrets rapides, arriere-plan ; version Release sans TinyASR.
- [x] Essai sur l'iPhone du concepteur (2026-12-27) : dictee en direct, visite enregistree sur la beta. Constat : la note disait « pas de reine vue » alors que le champ restait a « oui », repris de la visite precedente.
- [ ] iOS : moteur de la version App Store (GPL).
- **Objectif fixe par le concepteur le 2026-12-27** : saisir une visite complete en parlant, pas seulement une note ; puis un assistant qui repond a la voix (visiter, modifier ruches et ruchers, demander des informations).
- [x] Visite complete a la voix (2026-12-27, non deploye), choix A du concepteur : la voix remplit le formulaire, l'apiculteur relit et enregistre. Bouton « Dicter la visite » visible aux 4 etapes (remplace « Dicter » de la note). Lecture sur le telephone, hors ligne (`js/noyau/visite-vocale.js`), regles testees sur les transcriptions reelles (`tests/e2e/visite-vocale.spec.js`). Bilan affiche : compris, pas entendu et repris de la visite precedente, tags proposes. Le texte entier reste dans la note.
  - Regles : une intention (« je reviens poser une hausse ») n'est pas un fait ; autre ruche que celle ouverte = alerte ; plusieurs ruches = rien n'est rempli ; un tag nomme (« tag a nourrir ») est coche, un tag deduit, sensible, de type ou de statut est seulement propose ; « couvain compact » ou « regulier » = Normal.
  - A finir a la main, signale a l'ecran : transvasement, changement de reine, retrait d'une partie des hausses, deuxieme mouvement de cadres. Type de ruche : non lu.
- [x] Essai de la visite complete a la voix sur l'iPhone du concepteur (2026-12-27) : concluant.
- Relecture a voix haute essayee puis retiree le 2026-12-27, decision du concepteur : voix de synthese metallique et genante. On reste sur la dictee qui remplit le formulaire, l'utilisateur relit et enregistre. L'application ne parle pas.
- [x] Revue avant v1.54.0 : contresens corriges et testes (« pas beaucoup de reserves », fait passe, doute, tag refuse, phrase sans ponctuation), ecran garde allume pendant l'ecoute, texte deja reconnu garde si la dictee est interrompue.
- [ ] Avant les stores : politique de confidentialite a completer (micro, transcription sur le telephone) ; dictee en francais seulement, a dire ou masquer quand l'interface est en anglais.
- [ ] Suite possible : commandes et questions a la voix, avec reponse a l'ecran.
- [ ] Prototype serveur `/ia-vocale` (extraction par mots-cles, `/transcrire-audio` a texte fixe) : non utilise par le client, a retirer ou garder (decision du concepteur).
- [ ] Mesures sur telephones ; correction apicole apres transcription si utile.

## Registres d'elevage, de production et sanitaire (`docs/22-cadrage-registres.md`)
- [x] R-A identite de l'apiculteur et commune du rucher.
- [x] R-B historique des mouvements de colonies (`mouvements_ruche`, pas de reprise du passe).
- [x] R-C traitements detailles (`/traitements`, migration `20261203_traitements.sql`).
- [x] R-D export xlsx (2026-12-03, non deploye) : `GET /registres/elevage` + `/controle` (Premium), bouton dans Mon compte, mention de non-garantie (fichier, ecran, `terms.html`, `legal.html`). Hors perimetre : nourrissement, production (R-E). `natif.js` `telecharger` ecrit maintenant en base64 (xlsx natif).
- [x] R-E production (2026-12-03, non deploye) : lots de miel (`/lots-miel`, migration `20261204_lots_miel.sql`), recoltes rattachables a un lot et conservees apres suppression de ruche, feuilles « Lots de miel » et « Recoltes » dans l'export, ecran Lots de miel dans le Journal. Recolte orpheline absente du Journal (contrat de l'historique), visible dans l'export.

## Offre et fonctionnalites avant les stores (A30 a A42)
- [x] Limite de 40 ruches actives en gratuit (A31, A32, 2027-01-01, non deploye) : creation, creation rapide, sortie de l'Atelier ; visites et retrait de `colonie morte` jamais refuses. Playwright non lance.
- [x] Registre (xlsx et PDF), modeles et suggestions de traitement gratuits (A31, 2027-01-01, non deploye). `reportlab` ajoute ; `pillow` (sa dependance) signale par pip-audit (GHSA-rr9w-vmjp-9cg9, sans version corrigee) : exception dans `security-ignore.txt`, a reexaminer le 2027-01-23.
- [x] Points a surveiller (A35, 2027-01-01, non deploye), migration `20270102_points_surveiller.sql`. Une nouvelle visite sans point efface les precedents ; non modifiables depuis « Corriger la visite ».
- [x] Consommables et journal d'entretien (A36, A37, 2027-01-01, non deploye), migration `20270103_consommables_entretien.sql`.
- [ ] Deduction des consommables depuis les visites et traitements (reportable, A42) : regles `docs/27-deduction-consommables.md` a valider, aucun code.
- [ ] Accueil et fiche rucher « A surveiller » avec points notes et suggestions, bouton « Envoyer un retour » pendant la beta : prepare en `v1.57.0-a-surveiller` (`GET /statistiques/suivi`).
- [x] Playwright (2027-01-01) : tests du calendrier du Journal et du graphique de la fiche dependants de la date, corriges.
- [x] Textes publics (A40, 2027-01-01) : site FR/EN, CGU, confidentialite, README, `docs/25`. Publier le site (`deploy_site.sh`) seulement apres le deploiement de l'application.
- [ ] Achats integres, essai, fin d'abonnement (A30, A33, `docs/11`), avertissement a la suppression de compte (A41).
- [ ] Ecrire aux auteurs de TinyASR (A39) : brouillon `artifacts/message-tinyasr.md` (non versionne), envoi par le concepteur.

## Industrialisation (`docs/07-roadmap.md` section 7)
- [ ] R1 Exercice de PRA sur VPS vierge (runbook `docs/17`, repetition locale 56 s faite ; cout a decider).
- [ ] R4 Audit de securite : actions A1 a A6 faites ; A7 (ZAP avant chaque release majeure) continu via `zap_scan.sh`.
- [ ] R12 Centralisation des logs et alertes securite.
- Faits : R2, R3, R5 a R11, R13, R14 (documents `docs/13` a `docs/21`, ADR 0001 a 0021, MFA, Ansible, CI).

## Stores (lancement vise fin fevrier ou debut mars 2027, decision du 2026-12-23)
- [x] `capacitor://localhost` et `https://localhost` ajoutes a `CORS_ALLOWED_ORIGINS` dans `~/app/.env.target` (2026-12-04, A19) ; actifs au prochain `deploy.sh`.
- [ ] iOS : Xcode et simulateur en local ; compte Apple Developer (99 EUR/an) a ouvrir avec accord explicite.
- [ ] Encapsulation Capacitor, tests internes Google Play et TestFlight.
- [ ] Premium : achats integres des la sortie du Premium (A30). Connexion Apple et Google, documents RGPD des stores.
- Existant : projet `mobile/` Capacitor 8.6.2 (JDK 21), `js/natif.js` (jeton Bearer en Preferences, telechargement par partage, bouton retour Android, zones sures) ; build de dev en `androidScheme` http, HTTP en clair seulement si l'API est en `http:` ; emulateur leger `Beevarium_leger` (Android 13 `google_apis`, 1,5 Go).
- [x] Icones Android dans la zone sure du masque (`scripts/generer_icones_android.py`, 2026-12-03).
- [x] Teste sur emulateur Android le 2026-12-03 (non deploye) : connexion, zones sures et encoche, telechargement du registre par partage (xlsx intact), bouton retour, file hors ligne. Corrige : synchro sans evenement `online` (retour a l'affichage et toutes les 30 s), ligne « visites en attente d'envoi », bouton « + » et visite hors ligne sans copie de la fiche, « false » sur la fiche rucher, erreur d'injection des zones sures (SystemBars desactive).
- [x] Decalage en haut de l'Accueil (2026-12-22) : artefact de l'emulateur, pas de l'application. Apres activation puis retrait d'une encoche simulee (`cmd overlay`), Android garde une barre d'etat de 132 px au lieu de 66 (`dumpsys window`, `statusBars`) et la WebView suit `env(safe-area-inset-top)` (48 px CSS au lieu de 24). Redemarrer l'emulateur apres tout essai d'encoche. Aucun changement de code.
- [x] Bouton retour (A20) teste sur emulateur le 2026-12-22 avec un APK de `main` : onglet Ruchers vers Accueil, fermeture du panneau « + », puis sortie depuis l'Accueil. Non teste : retour depuis un ecran de detail (compte de test vide), couvert par le test e2e.
- [ ] Statut juridique a decider avant fevrier 2027 (beta devenant production sur `app.beevarium.fr`).

## Paiement web et suites
- [ ] Statut juridique, prix, conditions et comptes fournisseurs en mode test (architecture Stripe, PayPal, Apple Pay, Google Pay documentee).
- [ ] Contrat d'ingestion capteurs ; plan de rucher sur quadrillage (V2).
- [ ] Texte de la declaration d'accessibilite (`accessibility.html`) a relire par le concepteur.

# 4. Livre

- **Socle** : FastAPI, PostgreSQL 16, migrations, Docker Compose, sauvegardes locales et chiffrees hors site, supervision (Netdata, Uptime Kuma, alertes e-mail), deploiement versionne avec rollback.
- **Comptes** : inscription libre, cookie HttpOnly, revocation de session, reset de mot de passe, MFA TOTP, role administrateur, export et suppression RGPD, e-mails SPF/DKIM/DMARC.
- **Freemium** : Free limite a 2 ruchers ; Premium pour IA vocale, modeles, import, suggestions de traitements ; testeurs beta Premium.
- **Metier** : ruchers, ruches, creation rapide et import, Atelier, transhumance, demontage, transvasement, reines (changer, modifier), visites, tags colores a effets metier, ruches a surveiller, cadres et age de la cire, recoltes, materiel par type et format, statistiques et fiches, mouvements de colonies, traitements.
- **Terrain** : file offline IndexedDB (visites, tags, transvasement, type), idempotence, conflits explicites ; lecture hors ligne des donnees consultees.
- **Client** : interface unique HTML/CSS/JS vanilla en modules ES (telephone, tablette, ordinateur) ; projet Capacitor Android en debug.
- **Securite et exploitation** : CSP sans style en ligne, audit ZAP, `security_audit.sh` (pip-audit, Trivy) dans le gate, scan quotidien des images, Ansible, CI GitHub Actions, polices hebergees.

# 5. Livraisons recentes

## v1.57.0-a-surveiller (deployee et verifiee le 2027-01-01)

- « A surveiller » (Accueil et fiche rucher) : motifs, points notes et suggestions (Premium, visite de 30 jours au plus).
- Bouton « Envoyer un retour » sur l'Accueil pendant la beta.
- Aucune migration, aucune dependance ni variable nouvelle. Application mobile a reconstruire.
- A arbitrer : memoriser les refus et suppressions de suggestions.

## v1.56.1-dependances (deployee et verifiee le 2027-01-01)

- Depot public `beevarium_public` mis a jour le 2027-01-01 avec ce contenu (export de `main`, envoi force). L'application mobile reste a reconstruire.
- `deploy.sh` a refuse `v1.56.0-offre-suivi` : `backend/requirements.txt` a change ensuite sur `main` (PR #24 `pydantic-settings` 2.16.4, PR #25 `fastapi` 0.168.5). Meme contenu que v1.56.0 plus ces deux montees ; gate complet local vert. Rien n'avait ete deploye avec ce tag.

## v1.56.0-offre-suivi (taguee le 2027-01-01, jamais deployee)

- Offre : limite gratuite de 40 ruches actives, marquage des comptes de la beta, registre (Excel et PDF), modeles et suggestions de traitement gratuits.
- Suivi : points a surveiller, suggestions de suivi en fin de visite (Premium), consommables, journal d'entretien, plafond de cadres par format.
- Textes publics (site, CGU, confidentialite) alignes sur l'offre.
- Session glissante de 30 jours, web et application (`POST /auth/refresh`) ; administrateur laisse a 60 minutes. Decision du concepteur du 2027-01-01. Risque accepte : un appareil vole et non verrouille reste connecte tant qu'il sert au moins une fois par mois, jusqu'a un changement de mot de passe ou une deconnexion. Biometrie reportee.
- Migrations `20270101_users_premium_beta`, `20270102_points_surveiller`, `20270103_consommables_entretien` ; dependance `reportlab` ; aucune variable nouvelle dans `.env.target`.
- Gate complet local vert (202 integration, 256 Playwright, simulation, securite), lance avant le passage du numero de version a 1.56.0.
- Points de vigilance :
  - Un compte cree par l'ancienne image entre la migration `20270101` et la nouvelle image reste `premium_beta=FALSE` : UPDATE cible, a confirmer par le concepteur avant tout paiement.
  - En cas de rollback, l'ancienne image ignore les points a surveiller des visites hors ligne synchronisees, et son export du compte omet consommables et journal d'entretien.
  - Publier beevarium.fr (`deploy_site.sh`) seulement apres le deploiement de l'application.
  - Les ruches a plus de cadres que le plafond de leur format sont a corriger a la main.
  - Nouveaux ecrans non essayes sur telephone.

## Outillage de l'agent (2026-12-29, sans version applicative)

- Audit de `.claude/` d'apres l'usage reel des sessions. Retires, jamais utilises : agents `planificateur-lot` et `reprise-contexte`, skill `e2e-diagnostic` (fusionne dans `gate-local`, l'agent `diagnostic-e2e` reste).
- Hook `garde-commandes.sh` reecrit : l'ancien laissait passer la lecture de `.env.target` par `ssh`, l'environnement des conteneurs, le push force, `git checkout .` et le lancement de `deploy.sh`. Couvre aussi les outils Read et Grep. Cas : `bash .claude/hooks/test-garde-commandes.sh`.
- `scripts/linux/gate_parallele.sh` : gate complet local et simulation, etapes en parallele (2 min 41 mesurees). `deploy.sh` garde le gate sequentiel sur app-dev.
- Nouveaux skills : `parcours-testeurs` (analyse anonyme en lecture seule) et `alerte-images` (alerte Trivy du VPS). `release-beta`, `gate-local` et `retours-testeurs` corriges.

## v1.55.0-premiers-pas (deployee et verifiee le 2026-12-29)

- Premiers pas des testeurs : rucher vide et Accueil menent a l'ajout de ruches, creation en nombre dans un rucher existant, options repliees, format et cadres des la premiere ruche, « Utiliser du nouveau materiel » si le stock manque.
- Import : colonne facultative « Annee de la reine » (modele de tableur compris).
- Beta : inscriptions fermees a `BETA_MAX_COMPTES` comptes ; CGU avec Premium a vie pour les comptes de la beta (A27).
- Aucune migration. Nouvelle variable : `BETA_MAX_COMPTES` (0 = sans limite).

## v1.54.0-visite-vocale (taguee le 2026-12-27, deploiement par le concepteur)
- Aucune migration, aucune variable nouvelle, serveur inchange (numero de version seulement).
- Visite complete saisie a la voix : « Dicter la visite » remplit le formulaire, l'apiculteur relit et enregistre. Visible seulement dans l'application mobile avec le modele de dictee, en Premium ; rien ne change sur le web. L'application n'est pas encore distribuee : seul l'iPhone du concepteur l'a.
- Formulaire de visite reorganise dans le code pour etre rempli par la dictee, memes champs et memes regles.
- Dictee par TinyASR (Android, iOS en version d'essai), message si aucun son n'est capte, micro coupe en quittant la visite.
- Mentions legales : licence GPL-3.0 de l'application mobile et du client web (A25, ADR 0025).
- Apres le deploiement : mettre a jour le depot public (GPL) avant toute distribution de l'application.

## v1.53.0-inscription-accents (deployee le 2026-12-24)
- Deploiement verifie : `/health` 1.53.0 sur beta, `app` et app-dev, image du tag, 36 migrations sur 36, sauvegarde `beevarium-target-20261224-170215.sql`, gate app-dev vert, CI verte, aucune erreur dans les logs (beta relue une a deux minutes apres le demarrage seulement). Manifeste et icones servis. Site publie (`deploy_site.sh`) : pages, style, capture et image de partage identiques au depot.
- Aucune migration, aucune variable nouvelle.
- Inscription : lien direct `/app/#inscription`, bouton « Créer un compte » sur l'ecran de connexion.
- Application web installable : `manifest.webmanifest`, icones, plein ecran (pas de demarrage hors ligne, sans service worker). A essayer sur Android et iPhone apres deploiement.
- Accents francais a l'affichage (`js/i18n/fr.js`, pages annexes) ; cles, API et tags en base inchanges ; un tag systeme saisi avec accents reste le tag systeme.
- Accueil : marge du bouton « J'ai déclaré mes ruches ».
- Site (`deploy_site.sh`, apres l'application) : image de partage, capture, liens directs, aide a l'installation, accents, sans mention de prix hors « Gratuit ».
- Visuels Facebook et pile de capture jetable : `docs/design/visuels/`.

## v1.52.0-dictee-stores (deployee le 2026-12-24)
- Aucune migration. Nouvelle variable optionnelle `TOTP_ENCRYPTION_KEY` (vide = secrets TOTP en clair, comportement actuel) ; activation selon `docs/06` section 12, cle sauvegardee hors du VPS avant tout chiffrement.
- Securite : chiffrement optionnel des secrets TOTP (Fernet, ADR 0024), script `python -m app.chiffrer_totp` (`--a-blanc`), MFA en 503 si la cle manque ou est fausse.
- Stores : `docs/25-fiches-stores.md` (textes, donnees, permissions, captures, verification de l'APK) ; pages publiques `suppression-compte.html` et `.en.html` (demande de suppression du compte exigee par Google Play).
- Android : plugin de dictee hors ligne (sherpa-onnx 2.0.4, modele Kroko francais embarque, telecharge par `scripts/linux/fetch_modele_dictee.sh`, non versionne), bouton Dicter dans la note de visite (natif et Premium), permission `RECORD_AUDIO`, ABI ARM seulement (APK debug 126 Mo). Pas encore teste sur un vrai telephone ; iOS a faire.
- Gate de release candidate vert : 159 tests d'integration passes, 4 sautes, 238 e2e passes. Revue des garde-fous sans constat bloquant.

## v1.51.0-compte-pages (deployee le 2026-12-23)
- Deploiement verifie : `/health` 1.51.0 beta et app-dev, image du tag reutilisee, aucune migration nouvelle, sauvegarde `beevarium-target-20261223-210827.sql`, gate app-dev vert, aucune erreur 500. Site publie (`deploy_site.sh`) : « Beta ouverte » et `/en/` en ligne.
- Mon compte : changement de mot de passe une fois connecte (`POST /auth/change-password`) ; les autres sessions et les liens de reinitialisation en attente sont invalides.
- Liste des ruches : pastille de couleur de la reine active (code A23).
- Pages publiques en anglais (CGU, confidentialite, mentions legales, accessibilite ; la version francaise fait foi) ; politique de confidentialite : notifications push (Google, Apple, DPF).
- CGU, mentions legales et site : beta ouverte, bouton « Creer un compte ». Le site se publie a part avec `deploy_site.sh`.
- Application mobile : ecran de demarrage masque des que l'interface est montee (ecran blanc au premier lancement). Build iOS simulateur verifie.
- Sauvegardes : la verification de restauration attend le serveur PostgreSQL definitif (echec du 2026-12-13).
- Aucune migration.

## v1.50.0-journal-tableau (deployee le 2026-12-23)
- Deploiement verifie : `/health` 1.50.0 beta et app-dev, image du tag reutilisee (« Reuse image », A21 confirme), migration `20261225_visites_tags` appliquee sur les deux bases, sauvegarde `beevarium-target-20261223-200116.sql`, gate app-dev vert, aucune erreur 500.
- Journal, vue Tableau (retour du concepteur) : couleurs de la vue Liste, pleine largeur sur grand ecran, colonnes cadres de couvain, reine vue et tags.
- Tags par visite (decision du concepteur) : chaque visite enregistre les tags qu'elle pose et retire (`tags_ajoutes`, `tags_retires`, aussi dans `/visites/historique` et l'export RGPD). Pas de reprise du passe.
- Visite refusee pour donnee invalide (422) : le message nomme les champs en cause.
- Migration : `20261225_visites_tags.sql` (deux colonnes JSONB avec defaut, idempotente), appliquee par `deploy.sh` apres sauvegarde.

## v1.49.0-anglais-complet (deployee le 2026-12-23)
- Deploiement verifie : `/health` 1.49.0 beta et app-dev, conteneurs sur l'image du tag, aucune migration nouvelle, sauvegarde `beevarium-target-20261223-192523.sql`, health watch 6/6, aucune erreur 500, timer des notifications actif (premier passage le 2026-12-24 a 05h00 UTC).

- Anglais (L2) : le reste de l'application (Atelier, lots de miel, traitements, Journal et recoltes, statistiques, planche QR, Mon compte, administration, tags systeme, messages serveur frequents). Les messages serveur contenant un nom restent en francais.
- Notifications desactivees par defaut pour tous les comptes (decision du concepteur du 2026-12-23) : chacun les active dans Mon compte ; la permission push est demandee a l'activation d'un type ou apres une visite, jamais si rien n'est actif. Registre RGPD : consentement.
- Erreur de validation (422) : texte lisible au lieu du JSON brut, en francais aussi.
- CI : schema des URL FCM verifie avant `urlopen` (Bandit B310).
- Aucune migration.

## v1.48.0-anglais-notifications (deployee le 2026-12-23)

- Deploiement verifie : `/health` 1.48.0 beta et app-dev, image `beevarium-api:v1.48.0-anglais-notifications`, migrations `20261224_notifications` et `20261224_appareils_push`, sauvegarde `beevarium-target-20261223-174835.sql`, aucune erreur 500, `NOTIFICATIONS_EMAIL_ACTIF=false`.
- Anglais (L1) : americain avec surcouche britannique, ecrans terrain et file hors ligne ; langue choisie dans Mon compte ; `check_i18n` refuse les conflits de cles.
- Notifications : reglages dans Mon compte, carte de declaration annuelle sur l'Accueil, desabonnement en un clic, tache quotidienne + timer systemd, seuils de visite reglables. E-mails coupes par defaut (`NOTIFICATIONS_EMAIL_ACTIF=false`) : aucun e-mail pendant la beta.
- Notification locale native a J+7 des cellules royales (apres `cap sync` et rebuild de l'app). Push FCM inactif sans `FCM_CREDENTIALS_FILE` et `FCM_PROJECT_ID` ; routes `/users/me/appareils` et `/retrait`.
- Migrations `20261224_notifications.sql` et `20261224_appareils_push.sql` (idempotentes, reprises dans `001_schema.sql`, ordre alphabetique sans dependance) : sauvegarde avant via `deploy.sh`. Dependance `cryptography==51.0.1`. Version `1.48.0` dans `backend/app/config.py`.
- Docs : ADR 0022 et 0023, `docs/13` (push, Google et Apple), `docs/24`.

## v1.47.0-cellules-royales (deployee le 2026-12-23)
- Deploiement verifie (lecture seule) : `/health` 1.47.0 sur beta, app et app-dev ; image `beevarium-api:v1.47.0-cellules-royales` reutilisee par la beta ; sauvegarde `beevarium-target-20261223-112519.sql` puis migration `20261223_visite_cellules_royales` appliquee (colonnes presentes) ; gate app-dev OK ; aucune 500 ni Traceback depuis le deploiement de v1.46.0 (10:59 UTC).
- Cellules royales en visite : presence + action menee (destruction totale, partielle ou aucune). Tag `cellules royales` pose ou retire par la visite la plus recente seulement. Motif « Controle des cellules royales » a J+7 dans les ruches a surveiller.
- Champs presents dans la file hors ligne ; un PUT sans ces champs n'efface rien.
- Migration `20261223_visite_cellules_royales.sql` (idempotente, colonnes nullables + contrainte CHECK, reprise dans `001_schema.sql`) : sauvegarde avant via `deploy.sh`. Version `1.47.0` dans `backend/app/config.py`.
- Gate : option `--rebuild-api` (image API locale sans cache). Test mobile-compte corrige (selecteur ambigu du tag favori).

## v1.46.0-qr-codes (deployee le 2026-12-23)
- Deploiement verifie (lecture seule) : `/health` 1.46.0 sur beta, app et app-dev ; image `beevarium-api:v1.46.0-qr-codes` reutilisee par la beta (`Reuse image`, A21) ; migrations inchangees (`20261222_action_cadre_temoin` en tete) ; aucune 500 ni Traceback jusqu'au deploiement suivant.
- Aucune migration. Version `1.46.0` dans `backend/app/config.py`.
- Atelier : pastille icone et couleur par type de materiel (`js/mobile/icones-materiel.js`).
- R1 reines : couleur de marquage (A23) en lecture, sans migration ; graphique de la fiche ruche « Cadres / Note / Les deux » ; recoltes de ruches supprimees comptees dans le miel du tableau de bord.
- R3 QR codes : planche imprimable par rucher (A4, 12 cartes), QR d'une ruche, lien profond `/app/#ruche=<uuid>` ; QR vers `https://app.beevarium.fr` dans l'app native ; impression indisponible dans Capacitor.
- R4 Journal : vues Liste, Calendrier (mois) et Tableau (grand ecran), choix memorise.
- Simulation apiculteur corrigee et verte (S1 passe par « Mettre en service » de la fiche restreinte de G01).
- Securite : exceptions temporaires du scan des images (34 CVE postgres:16-alpine et netdata:stable sans correctif amont, services lies a 127.0.0.1), a reexaminer le 2027-01-23 (`security-ignore.txt`, 8a4c4b4).
- Hors lot : R2 cellules royales (migration `20261223_visite_cellules_royales.sql`), release separee.

## v1.45.2-reine (deployee le 2026-12-22)
- Deploiement verifie : `/health` 1.45.2 sur beta, app et app-dev ; la beta a reutilise l'image testee sur app-dev (`Reuse image`, premier usage reel d'A21) ; aucune 500 ; pip absent de l'image. Scan d'images : restent Postgres (`gosu`) et Netdata.
- Image API : pip desinstalle apres l'installation des dependances (`backend/Dockerfile`). Les copies anciennes embarquees par pip (setuptools, urllib3, msgpack) sortent de l'image ; une simple mise a jour de pip laissait setuptools 70.3.0 (CVE-2025-47273) et rendait `security_audit.sh` rouge. PR Dependabot #19 (Python 3.13) fermee : on reste en 3.12. Verifie : build sans cache, `/health`, audit securite vert, 113 tests d'integration. Gate complet et Playwright a passer avant le tag (changement `backend/`, nouveau tag requis).
- Fiche ruche sans reine : bouton « Ajouter une reine » (formulaire « Nouvelle reine », message « Reine ajoutee. ») au lieu de « Changer de reine », aide sous « Aucune reine active » (retour testeur `442edabe` du 2026-12-22 : reine introuvable). Meme route `POST /ruches/{id}/reines`. Test e2e `mobile-retours-fiche`.
- `scan_images.sh` : un conteneur dont l'image a ete supprimee (app-dev apres la reconstruction beta de v1.45.1 sous le meme tag) est signale par son nom, « conteneur a redeployer », au lieu d'un « scan en echec » Trivy illisible. Teste a blanc sur le VPS.

## v1.45.1-retour-android (deployee le 2026-12-22)
- `v1.45.0-retour-android` tague puis jamais deploye : email-validator 2.4.0 fusionne sur `main` apres le tag, `deploy.sh` refuse (backend/ change depuis le tag). `v1.45.1` = meme contenu + email-validator 2.4.0.
- Bouton retour Android : panneau, ecran precedent, puis Accueil avant de quitter (A20, test e2e Capacitor simule).
- `app.beevarium.fr` et `beta` servent la meme API (Caddy/Ansible) ; CORS mobile `https://localhost`, `capacitor://localhost` dans `.env.target`, actif au premier `deploy.sh` de cette version.
- Visite : actions de cadre « Ajout cadre temoin » et « Retrait cadre temoin » (retour testeur du 2026-12-22, migration `20261222_action_cadre_temoin.sql`, donnees de reference seulement).
- `deploy.sh` : la beta reprend l'image testee sur app-dev (`REUSE_IMAGE`, A21) seulement si son identifiant Docker est celui enregistre apres le gate d'app-dev (`artifacts/gate-ok/<tag>`), sinon reconstruction avec avertissement (revue garde-fous). Premier usage reel : verifier la ligne `Reuse image` du journal.
- Dependance : SQLAlchemy 2.1.10. Essais IA vocale (docs/tests seulement). Une migration (`20261222`).

## v1.43.0 : registre, saisie (2026-12-01)
Lots R-A, R-B, R-C. Migrations `20261201`, `20261202`, `20261203`. Deployee app-dev puis beta, verifiee en lecture seule. Export public bloque puis corrige (faux positif d'un chemin JDK ressemblant a une IP, `10.0.2.2` autorise).

## v1.42.0 : retours du concepteur (2026-12-01)
- Tags colores (`js/mobile/tags-couleurs.js`), tags sur la tuile de ruche, « + Tag » avec suggestions, « Visiter une ruche ».
- Reine : « Changer de reine » et « Modifier » (`PUT /ruches/{id}/reines/{reine_id}`) ; fiche restreinte pour une ruche a l'atelier.
- Atelier : « en stock », ajustement explicite ; Statistiques en tableau de bord sur grand ecran ; infobulles ; graphe de couvain gradue ; mode sombre lisible (`color-scheme`).
- Corrige : couvain moyen du rucher affiche a 0 ou 1 %.
- Profil : liens legaux et declaration d'accessibilite ; second audit axe-core : 0 violation (`docs/21`).
- Gate : 96 integration, 169 e2e.

## v1.41.0 et v1.40.0 : interface unique (2026-11-29)
- v1.40.0 : interface mobile v1 et lots 0 a 4 (ruchers, visites et recoltes, atelier, compte). Securite : un `PUT /visites` pouvait rattacher une reine d'un autre compte, corrige (reine controlee au PUT). Migration `20261126_visite_note_texte.sql`.
- v1.41.0 : lots 5 a 7b (statistiques, creation en nombre et import, grands ecrans, retrait de l'ancien client ; `mobile.html` redirige vers `/app/`). Gate : 95 integration, 158 e2e ; simulation verte.
- File offline rattachee au compte ; une operation rejetee (404/422) ne bloque plus la file ; confirmation avant une deconnexion qui perdrait des visites.

## v1.39.0 : lecture hors ligne et Capacitor (2026-11-24)
- Lecture hors ligne (`js/lecture-cache.js`) ; design `docs/superpowers/specs/2026-11-24-application-mobile-v1-design.md`.
- Securite : image `python:3.12-slim` perimee, `dnspython==2.9.2` epingle, `docker build --pull`.
- Limite web : sans service worker, recharger hors ligne reste impossible.
- Projet `mobile/` Capacitor 8.6.2 (JDK 21), `js/natif.js` ; valide sur emulateur Android leger. Xcode impossible sur le Mac Intel : iOS en local sur le nouveau Mac.

## v1.38.x : securite, MFA, industrialisation (2026-10-28 a 2026-11-01)
- v1.38.0 : MFA TOTP, role administrateur (`set_admin.sh`, ADR 0018), Ansible `vps.yml`, PRA, engagement de service, scan d'images, accessibilite, budget, inventaire.
- v1.38.1 : MFA guidee (QR code genere dans le navigateur, `reset_mfa.sh`), administration en popup, Atelier sans lignes a 0, suppression de compte qui ne journalise plus au nom du compte supprime.
- v1.38.2 : dialogues de ruche deplaces hors d'un conteneur masque (la fenetre disparaissait).
- v1.38.3 : CSP `style-src 'self'` (client et site) ; redemarrage du VPS (noyau 6.1.0-54).
- Ansible applique au VPS le 2026-10-29 : SSH par cle seule, fail2ban repare, en-tetes Caddy, Lynis indice 66.

## v1.37.0, v1.36.x : RGPD, audit, testeurs
- v1.37.0 : `GET /users/me/export` (23 sections), `DELETE /users/me` ; audit ZAP (IP client = derniere valeur de `X-Forwarded-For`, `/docs` limite a dev/test/local, en-tetes COOP/CORP) ; polices hebergees.
- v1.36.5 : coupure reseau apres l'enregistrement d'une visite ne la remet plus en file (doublon) ; rafraichissements dans leur propre `try`.
- v1.36.4 : PyJWT 2.15.0.
- v1.36.3 : purge `api_events` a 6 mois ; liste des ruches stable apres chargement des tags.
- v1.36.2 : stock sans doublon (index unique par type et format, migration `20261007`), cadres au format du cadre (Dadant, Langstroth, Warre ; la ruchette est un corps), occupation des cadres en %, zoom iOS (champs a 16 px), retours traites classes.
- v1.36.0 et v1.36.1 : creation rapide (200 ruches en une transaction), modeles et import CSV/Excel (Premium), type de ruche modifiable en visite.

## v1.35.x et v1.34.x (2026-10)
- v1.35 : pages legales, accueil `beevarium.fr`, alertes e-mail (`scripts/watchdog.py`), client en modules ES, inscription depuis l'ecran de connexion, badge `Beta`/`Test`/`Local` depuis `/health`.
- v1.34 : lots L1 a L8 (corrections, `ownership.py`, materiel et transvasement, `surveillance.py`, statistiques, simulation apiculteur, depot public) ; v1.34.1 : retours du tour concepteur.

## Chantiers transverses
- Deploiement : `scripts/linux/deploy.sh [latest|<tag>] [all|dev|beta]` (voir `CLAUDE.md`).
- CI GitHub Actions (jobs sautes sur le depot public) ; `export_public.sh` n'exporte que les fichiers suivis ; le montage de `demo-access.json` est retire de `docker-compose.yml` (bootstrap par `bootstrap_demo_data.sh`, a relancer apres un rebuild).
- Incidents (`docs/15`, 14 au registre) et risques (`docs/16`, risque residuel principal : SSH, ferme par A1). Objectif de remise en service de 4 h et revue annuelle a valider par le concepteur.
- Un agent a execute sur le poste un script prevu pour un conteneur : regle retenue, un dossier temporaire par agent.
- Depot deplace hors d'iCloud vers `~/dev/beevarium/beevarium` (2026-10-21).

# 6. Dette technique

| Sujet | Risque | Priorite |
|---|---|---|
| Fins de ligne CRLF | diffs bruyants | P2 |
| Test « compte gratuit » (menu au survol) | instabilite rare, cause non prouvee | P3 |
| Limiteur de debit en memoire, non partage entre processus (ADR 0011) | contournable si plusieurs workers | P3 |
| Copie hors site chez le meme fournisseur, sans copie hors ligne (ADR 0007) | perte en cas d'incident fournisseur | P2 |
| Simulation apiculteur hors gate (ADR 0010) | regression detectee tard | P3 |
| Secret TOTP stocke en clair en base (ADR 0018) | fuite de la base = MFA contournable | P2 (chiffrement prepare, ADR 0024 ; activation par le concepteur, voir Reste a faire) |
| Python 3.12 (image Docker, CI, venv) : passer en 3.15 (demande du concepteur, 2026-12-24) | aucun a court terme (correctifs de securite de la 3.12 jusqu'en octobre 2028) ; verifier d'abord que psycopg, pydantic-core et cryptography publient des paquets 3.15, puis gate complet, dans une release a part | P3 |
| Budget `docs/19` : montants OVH a relever sur facture | suivi incomplet | P3 |

Pieges d'exploitation :
- CSP `style-src 'self'` : aucun style via `innerHTML` ; largeurs en `data-width` appliquees par `applyBarWidths`.
- Site : appliquer le role Caddy avant `deploy_site.sh` (l'ancienne CSP bloque la nouvelle page et inversement).
- Ansible : `ansible_vps.sh --ask-become-pass` ; `ansible/vps.yml` ecrase `/etc/caddy/Caddyfile` (comparer avant) ; SSH par cle seule via `10-beevarium.conf`.
- Scan quotidien des images : timer `beevarium-image-scan.timer` actif sur le VPS ; exceptions motivees dans `security-ignore.txt`.
- Depot sorti d'iCloud (2026-10-21) : les fichiers evinces bloquaient Docker en `EIO`.

# 7. Regles de livraison

- Aucun secret committe (mots de passe, cles, `.env*`, tokens, acces VPS).
- Un tag Git par deploiement, aligne sur le tag de l'image Docker.
- Sauvegarde de la base avant toute migration sur la beta.
- Le VPS ne recoit que du code venant de `main`.
- Gate complet avant chaque deploiement ; jamais de smoke sur la beta.
- Circuit : local, tour concepteur, `~/app-dev`, beta apres accord explicite. Le concepteur lance les deploiements beta ; l'agent prepare les commandes et verifie en lecture seule.
- Depot public : `export_public.sh` puis envoi force, apres feu vert.

# 8. Historique des versions

| Periode | Versions | Apports |
|---|---|---|
| 2026-08 | v1.1 a v1.31 | Premier candidat beta, Atelier, stock, visites, statistiques, recoltes, renommage Beevarium, sauvegardes, environnement de test, tests navigateur (tags Git reconstitues depuis les images) |
| 2026-08/09 | v1.32 a v1.33 | Canal de retours, kit beta, Premium en beta, refonte visuelle, tags avances, durcissement auth et isolation |
| 2026-10 | v1.34 a v1.35 | Lots L1 a L8, depot public, pages legales, accueil, alertes, inscription libre |
| 2026-10 | v1.36 | Creation rapide, modeles, import ; retours testeurs ; PyJWT ; coupure reseau |
| 2026-10 | v1.37 a v1.38 | RGPD, audit de securite, MFA, administration, Ansible, CSP |
| 2026-11 | v1.39 a v1.41 | Lecture hors ligne, Capacitor, interface unique |
| 2026-12 | v1.42 a v1.43 | Retours du concepteur, tags colores, registres (identite, mouvements, traitements) |
