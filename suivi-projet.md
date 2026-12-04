# Suivi de projet Beevarium

Handoff et pilotage : etat courant, decisions, reste a faire. Les journaux de session detailles sont dans l'historique Git du depot prive.

**Derniere mise a jour : 2026-12-04** (beta et app-dev en `v1.44.0-lots-miel`, deployee le 2026-12-04)

**Reprise de la prochaine session** :
- `main` = `origin/main` : R-D export xlsx, R-E lots de miel (migration `20261204_lots_miel.sql`), icones Android, correctifs mobiles hors ligne, nouveaux sous-agents (`.claude/agents/` : `revue-code`, `testeur-local`, `reprise-contexte`, `verificateur-deploiement`, `mise-a-jour-deps`), dependances Dependabot fusionnees (pydantic 2.14.4, SQLAlchemy 2.1.9, psycopg 3.3.9, pydantic-settings 2.16.3, PyJWT 2.15.1, actions checkout, upload-artifact et setup-python v7). Version `1.44.0` dans `backend/app/config.py`.
- Gate complet local vert le 2026-12-04 apres `docker compose build --no-cache --pull api` (sans `--no-cache`, une couche en cache gardait OpenSSL 3.5.9 et Trivy echouait sur 8 CVE HIGH).
- PR Dependabot : #1 (setup-python v7) fusionnee ; #9 (Python 3.15) a fermer, stack epinglee en 3.12. `gh` est authentifie sur le poste (`~/bin/gh`).
- `v1.44.0-lots-miel` deployee le 2026-12-04 (app-dev puis beta, sauvegarde `beevarium-target-20261204-171847.sql`) : `/health` en `1.44.0` sur les deux, migration `20261204_lots_miel` appliquee, `recoltes.user_id IS NULL` = 0, aucune erreur 500. Duree totale environ 6 min. `deploy_release.sh` construit l image en `--pull --no-cache` (sinon la couche `apt-get upgrade` en cache garde un OpenSSL vulnerable). Le push de `main` et du tag est fait par l agent ; `BEEVARIUM_DEPLOY_YES=1` saute la saisie de `beta` (alias `bee-deploy` a adapter sur le poste).
- Ecart connu, non bloquant : les statistiques filtrent les recoltes par `ruche_id`, donc une recolte dont la ruche a ete supprimee (`ruche_id` NULL) sort des totaux, alors que l export registre la garde (`statistiques.py` lignes 311, 450, 531).
- Decisions du 2026-12-04 (A18 a A21) : micro-entreprise, `app.beevarium.fr` maintenant, bouton retour vers l'Accueil, image app-dev reutilisee pour la beta. Reste au concepteur : creer la micro-entreprise, puis ouvrir les comptes stores ; DNS OVH `app` ; appliquer le role Ansible `caddy` ; CORS dans `~/app/.env.target`.
- Sans decision : build iOS sur simulateur ; cause du decalage de 58 px en haut de l'Accueil sur l'emulateur.
- Fichiers non suivis laisses tels quels : `dossier-vae-beevarium.md`, `tests/ia-vocale/`.

# 1. Etat courant

| Element | Etat |
|---|---|
| Beta | `v1.44.0-lots-miel` sur https://beta.beevarium.fr (deploiement `deploy.sh` du 2026-12-04 ; `/health` en `1.44.0`, migration `20261204` appliquee, aucune erreur 500) |
| Test | `~/app-dev` (VPS, port 18001) : `v1.44.0-lots-miel`, gate vert |
| Accueil | https://beevarium.fr et `www` : page statique `site/`, Caddy |
| Depot public | `github.com/10ps3udo10/beevarium_public`, sans licence, un commit, synchronise avec la `v1.43.0` le 2026-12-01 |
| Hebergement | VPS Debian 12, Caddy + Docker Compose (acces dans `CLAUDE.local.md`) |
| Sauvegardes | locales 03h15 UTC (14 jours), hors site chiffrees 03h45 UTC, restauration de controle le dimanche |
| Supervision | alertes e-mail toutes les 5 min vers `contact@beevarium.fr` |
| Testeurs | inscription libre, Premium pendant la beta ; premier testeur le 2026-10-04 ; recrutement (groupes Facebook) lance le 2026-11-24 |

**Prochaine etape** : stores (decisions ci-dessus, `docs/07-roadmap.md` section 4) ; retours testeurs et IA vocale (memos vocaux du concepteur) plus tard.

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
| A6 | 2026-10-04 | Saisie en nombre | Creation rapide gratuite ; modeles et import tableur Premium ; pas de duplication de rucher ; numerotation automatique modifiable ; reines saisies ensuite. |
| A7 | 2026-10-28 | Industrialisation | Etapes R1 a R14 dans `docs/07-roadmap.md` section 7. |
| A8 | 2026-11-29 | IA vocale | sherpa-onnx sur le telephone, modele embarque (pas de telechargement), hors ligne ; Moshi ecarte. |
| A9 | 2026-11-30 | Tags colores | Rouge grave, jaune a surveiller, bleu elevage, vert neutre ou positif, gris format ou atelier. |
| A10 | 2026-11-29 | Suppression de visite | Pas de suppression (le serveur ne defait pas tags, cadres, hausses) ; archivage envisage pour l'historique du registre. |
| A11 | 2026-12-01 | Registres | export tableur xlsx seul, pas de PDF ni `reportlab` (2026-12-03) ; traitements cibles ; export et catalogue produit Premium ; saisie libre des produits avec aide ; commune et code postal obligatoires a la creation d'un rucher. Detail : `docs/22-cadrage-registres.md`. |
| A12 | 2026-10-05 | Journal `api_events` | Conserve 6 mois, purge nocturne avant le dump (`API_EVENTS_RETENTION_MONTHS`) ; premieres suppressions en fevrier 2027. |
| A13 | 2026-11-24 | Application mobile v1 | Spec `docs/superpowers/specs/2026-11-24-application-mobile-v1-design.md`. Capacitor avec client embarque ; parite complete avec le web ; sortie directe en v1 (pas de beta sur les stores). **Premium paye en v1 mais achete uniquement sur le web** : l'application lit le statut et n'affiche ni prix, ni bouton, ni lien d'achat (App Store 3.1.3(b)) ; achats in-app en v2. La beta devient la production (memes donnees), API sur `app.beevarium.fr`, `beta` reste un alias. |
| A14 | 2026-11-29 | Couleurs de visite | Note 4-5 vert, 3 jaune, 1-2 rouge ; reine vue et ponte vert, sinon jaune ; couvain faible jaune ; reserves critiques rouge. |
| A15 | 2026-10-05 | Occupation des cadres | Capacite d'un corps : 10 (Dadant, Langstroth), 8 (Warre), 6 (ruchette), hors Atelier. |
| A16 | 2026-10-28 | Materiel | Pas de suppression de ligne de materiel ; l'Atelier masque les lignes a 0 ; un ajout reutilise la ligne existante. |
| A17 | 2026-11-29 | Premium dans l'interface | Une fonction Premium reste visible et grisee (« Fonction Premium ») pour un compte gratuit. |
| A18 | 2026-12-04 | Statut juridique | Micro-entreprise (accord de principe) ; creation par le concepteur, puis comptes Google Play et Apple Developer ouverts des le SIRET obtenu. |
| A19 | 2026-12-04 | Domaine de production | `app.beevarium.fr` active des maintenant (meme stack, `beta` en alias) ; CORS ouvert aux origines Capacitor `https://localhost` et `capacitor://localhost`. Fin du Premium gratuit decidee plus tard. |
| A20 | 2026-12-04 | Bouton retour Android | Panneau, puis ecran precedent, puis Accueil, puis quitte. |
| A21 | 2026-12-04 | Deploiement | La beta reprend l image construite et testee sur app-dev ; `BEEVARIUM_DEPLOY_YES=1` (alias `bee-deploy`) enchaine la beta sans saisie si app-dev et le gate passent. L agent pousse `main` et les tags. |

# 3. Reste a faire

## Beta
- [ ] Recrutement de testeurs et un mois de retours actifs, a implementer s'ils sont pertinents.
- [ ] Suivi hebdomadaire des retours : `list_beta_feedback.sh`, puis `classer_beta_feedback.sh` une fois livres.

## IA vocale
- Livre : acces Premium, extraction structuree, brouillons et revue (`/ia-vocale`). Contrainte : aucun audio envoye au serveur, transcription sur le telephone (A8).
- [ ] Essai sur Mac des modeles francais (Whisper tiny, Whisper base, Zipformer fr) sur des memos vocaux fournis par le concepteur (attendus vers le 2026-12-02).
- [ ] Plugin Capacitor Android (AAR sherpa-onnx 2.0.3, permission micro) et bouton « Dicter » a cote de la note de visite ; puis iOS.
- [ ] Le texte transcrit alimente `/ia-vocale/analyser-visite` (Premium) pour pre-remplir la visite.
- [ ] Ecran de gestion du modele, mesures sur telephones, lexique apicole.

## Registres d'elevage, de production et sanitaire (`docs/22-cadrage-registres.md`)
- [x] R-A identite de l'apiculteur et commune du rucher.
- [x] R-B historique des mouvements de colonies (`mouvements_ruche`, pas de reprise du passe).
- [x] R-C traitements detailles (`/traitements`, migration `20261203_traitements.sql`).
- [x] R-D export xlsx (2026-12-03, non deploye) : `GET /registres/elevage` + `/controle` (Premium), bouton dans Mon compte, mention de non-garantie (fichier, ecran, `terms.html`, `legal.html`). Hors perimetre : nourrissement, production (R-E). `natif.js` `telecharger` ecrit maintenant en base64 (xlsx natif).
- [x] R-E production (2026-12-03, non deploye) : lots de miel (`/lots-miel`, migration `20261204_lots_miel.sql`), recoltes rattachables a un lot et conservees apres suppression de ruche, feuilles « Lots de miel » et « Recoltes » dans l'export, ecran Lots de miel dans le Journal. Recolte orpheline absente du Journal (contrat de l'historique), visible dans l'export.

## Industrialisation (`docs/07-roadmap.md` section 7)
- [ ] R1 Exercice de PRA sur VPS vierge (runbook `docs/17`, repetition locale 56 s faite ; cout a decider).
- [ ] R4 Audit de securite : actions A1 a A6 faites ; A7 (ZAP avant chaque release majeure) continu via `zap_scan.sh`.
- [ ] R12 Centralisation des logs et alertes securite.
- Faits : R2, R3, R5 a R11, R13, R14 (documents `docs/13` a `docs/21`, ADR 0001 a 0021, MFA, Ansible, CI).

## Stores (cible printemps 2027)
- [ ] Ajouter `capacitor://localhost` et `https://localhost` a `CORS_ALLOWED_ORIGINS` dans `.env.target` du VPS (configuration de production, accord requis).
- [ ] iOS : Xcode et simulateur en local ; compte Apple Developer (99 EUR/an) a ouvrir avec accord explicite.
- [ ] Encapsulation Capacitor, tests internes Google Play et TestFlight.
- [ ] Premium : v1 sans achat dans l'application (A13) ; achats in-app en v2. Connexion Apple et Google, documents RGPD des stores.
- Existant : projet `mobile/` Capacitor 8.6.2 (JDK 21), `js/natif.js` (jeton Bearer en Preferences, telechargement par partage, bouton retour Android, zones sures) ; build de dev en `androidScheme` http, HTTP en clair seulement si l'API est en `http:` ; emulateur leger `Beevarium_leger` (Android 13 `google_apis`, 1,5 Go).
- [x] Icones Android dans la zone sure du masque (`scripts/generer_icones_android.py`, 2026-12-03).
- [x] Teste sur emulateur Android le 2026-12-03 (non deploye) : connexion, zones sures et encoche, telechargement du registre par partage (xlsx intact), bouton retour, file hors ligne. Corrige : synchro sans evenement `online` (retour a l'affichage et toutes les 30 s), ligne « visites en attente d'envoi », bouton « + » et visite hors ligne sans copie de la fiche, « false » sur la fiche rucher, erreur d'injection des zones sures (SystemBars desactive).
- [ ] A verifier : decalage d'environ 58 px en haut de l'Accueil apres desactivation de l'encoche simulee (cause inconnue) ; bouton retour sur un onglet autre que l'Accueil (ferme l'app, a decider).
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
| Secret TOTP stocke en clair en base (ADR 0018) | fuite de la base = MFA contournable | P2 |
| Pas de changement de mot de passe une fois connecte (absent du serveur) | passer par « mot de passe oublie » | P3 |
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
