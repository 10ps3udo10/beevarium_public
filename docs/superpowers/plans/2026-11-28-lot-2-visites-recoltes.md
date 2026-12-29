# Lot 2 : visites et recoltes dans l'interface mobile Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corriger une visite et une recolte depuis l'interface mobile, filtrer le Journal, ne plus bloquer la file hors ligne sur une visite refusee, et corriger deux defauts serveur de la modification de visite.

**Architecture:** Client vanilla (`backend/app/static/app/js/mobile/`, moteur `js/noyau/`), briques `js/mobile/formulaires.js` et `ui.js`. Serveur FastAPI (`backend/app/routers/visites.py`). Tests Playwright par domaine avec `tests/e2e/aides-mobile.js` ; tests d'integration pytest dans `backend/tests/integration/`.

**Tech Stack:** JavaScript ES modules sans build, FastAPI, pytest, Playwright 1.55.0 dans Docker.

**Spec:** `docs/superpowers/specs/2026-11-28-interface-unique-design.md` (lot 2). Decisions du concepteur du 2026-11-28 : pas de suppression de visite (le serveur ne defait pas tags, cadres, hausses) ; correction de visite avec les memes champs que la version complete ; une visite refusee ne bloque plus la file ; statistiques de recolte reportees au lot 5.

## Global Constraints

- Branche `feat/lot2-visites`. Ne pas toucher `index.html` ni les modules du client complet, sauf `js/noyau/` (partage) quand la tache le dit.
- Correction de visite : en ligne seulement (message hors ligne : « Correction impossible hors reseau. Reessayez avec du reseau. ») ; `PATCH /visites/{id}` avec l'en-tete `X-Client-Base-Updated-At` = `updated_at` de la visite chargee ; 409 -> « La visite a ete modifiee entre-temps. Rechargez-la avant de la corriger. ». Date et transvasement non modifiables.
- Recolte : modification du poids seulement (`PUT /recoltes/{id}` avec `ruche_id`, `visite_ruche_id` et `poids_miel_kg`) ; suppression avec `confirmer` « Supprimer definitivement cette recolte ? Cette action est irreversible. », `danger`.
- Style v1, pas d'`innerHTML`, `formulairePage` pour les formulaires longs, `confirmer` pour les confirmations, cibles 44 px.
- Tests : `check_client_assets.sh`, specs Playwright du domaine, pytest pour le serveur ; jamais contre la beta ; aucun test supprime.

## Review Focus

- Correction d'une visite qui ne touche qu'un champ : les autres champs, les mouvements de cadres et de hausses existants restent identiques.
- Visite modifiee ailleurs entre l'ouverture et l'enregistrement : 409 lisible, rien n'est ecrase.
- File hors ligne avec une visite refusee (ruche demontee) suivie d'une visite valide : la seconde part, la premiere est listee comme refusee.
- Abandon d'une visite refusee : elle disparait de la file, les autres restent.
- Journal filtre sans resultat : message « Aucun evenement pour ces filtres. », pas d'erreur.

---

### Task A (serveur) : defauts de la modification de visite

**Files:** `backend/app/routers/visites.py`, nouveau `backend/tests/integration/test_visites_modification.py`.

1. PATCH `/visites/{id}` ignore `corps_present`, `hausse_presente`, `grille_a_reine_presente`, `nourrisseur_present`, `toit_present`, `plancher_present`, `partition_presente` (presents dans `VisiteRuchePatch`, absents des champs scalaires appliques) : les appliquer comme les autres champs scalaires.
2. PUT `/visites/{id}` accepte un `reine_id` sans verifier qu'il appartient a la ruche de la visite (POST le verifie : 422 « La reine ne correspond pas a la ruche ») : appliquer le meme controle, meme message.
3. Tests (TDD, rouges avant correction) : PATCH d'un champ materiel persiste ; PATCH sans champ materiel ne change pas les autres ; PUT avec la reine d'une autre ruche du meme compte -> 422 ; PUT avec la reine d'un autre compte -> 422 ou 404 sans fuite ; PUT avec la bonne reine -> 200.

### Task B (file hors ligne) : une visite refusee ne bloque plus la file

**Files:** `backend/app/static/app/js/noyau/file-visites.js`, `backend/app/static/app/js/mobile/app.js` (rappels de synchronisation), nouveau `backend/app/static/app/js/mobile/file-bloquee.js`, `mobile.css` si besoin, `tests/e2e/noyau.spec.js` (tests existants de la file a adapter, jamais supprimer) et nouveau `tests/e2e/mobile-file.spec.js`.

1. `synchroniserVisites` : un 409 sur une creation (POST, pas d'`entity_id`) n'est pas un conflit de version : statut `rejet` avec `rejet_message` = detail serveur, puis on continue avec l'operation suivante (comme 404/422). Un 409 sur une mise a jour (PATCH) reste un `conflict`. Les operations en `conflict` ne sont plus renvoyees automatiquement : elles attendent un choix explicite ; les suivantes continuent.
2. Export `operationsBloquees()` (operations `rejet` et `conflict` du compte) et `abandonnerOperation(operationId)` (supprime l'operation), `garderSaisieLocale(operationId)` (conflit : `status = "pending"`, `client_base_updated_at = server_visit.updated_at`, comme `keepLocalConflict` du client complet).
3. Mobile : `file-bloquee.js` exporte `afficherFileBloquee()` qui, s'il existe des operations bloquees, affiche sur l'Accueil un bandeau « N visite(s) non envoyee(s) » ; un appui ouvre un panneau listant pour chacune : ruche, date, raison (`rejet_message` ou « Modifiee sur le serveur depuis votre saisie »), note saisie, bouton « Abandonner cette visite » (`confirmer`, `danger`) et, pour un conflit, « Garder ma saisie ». Rappels dans `app.js` : `surConflit` et `surMessage` rafraichissent ce bandeau.
4. Tests : unite de file dans `noyau.spec.js` (POST 409 -> rejet et la suivante part ; conflit PATCH ne bloque pas les suivantes) ; parcours mobile (ruche demontee apres saisie hors ligne : bandeau, raison, abandon).

### Task C1 (correction de visite)

**Files:** nouveau `backend/app/static/app/js/mobile/correction-visite.js` (ecran `corriger-visite`, parametre `{ visiteId }`), `fiche-ruche.js` (lignes de l'onglet Visites appuyables -> `pousser("corriger-visite", { visiteId })`), `visite.js` (ecran « Visite enregistree » : remplacer le lien « Corriger une visite : version complete » par « Corriger cette visite » -> `remplacer("corriger-visite", { visiteId })` quand la visite a un id serveur ; rien si elle est en file hors ligne), `app.js` (import du module pour enregistrer l'ecran), `mobile.css` si besoin, nouveau `tests/e2e/mobile-correction-visite.spec.js`.

**Produces:** ecran `corriger-visite` utilise aussi par le Journal (tache C2).

1. Page `formulairePage` « Corriger la visite », contexte « <ruche> · visite du <date> ». `GET /visites/{id}` puis references `action-cadre`. Champs pre-remplis (reprendre `js/visites.js` `openVisitEditor` / `saveVisitEdit` du client complet) : Reine vue et Ponte (Oui / Non / Non renseigne), Couvain (faible, normal, excellent), Reserves (critique, correct, abondant), Note 1-5, Cadres de couvain, Cadres totaux, Statut (Complete / Brouillon), Note libre (2000), mouvement de cadres (action, quantite, annee de cire ; premier mouvement existant), materiel observe (corps, hausse + nombre de hausses, partition, grille a reine, nourrisseur, toit, plancher).
2. Envoi `PATCH /visites/{id}` (champs ci-dessus, `mouvements_cadres`, `mouvements_hausses` comme `saveVisitEdit`) avec `X-Client-Base-Updated-At`. Succes : retour, notice « Visite modifiee. ». Contraintes globales pour hors ligne et 409.
3. Tests : corriger la note et le couvain d'une visite creee par l'API, les autres champs restent ; acces depuis l'onglet Visites de la fiche ; acces depuis « Visite enregistree » ; 409 simule (visite modifiee par l'API entre ouverture et envoi) ; hors ligne (`page.context().setOffline(true)`) -> message.

### Task C2 (Journal et recoltes)

**Files:** `backend/app/static/app/js/mobile/journal.js`, `mobile.css` si besoin, nouveau `tests/e2e/mobile-journal.spec.js`.

1. Filtres du Journal (bouton « Filtrer » -> panneau) : recherche d'une ruche (`search`), Visites et recoltes / Visites / Recoltes (`type_evenement`), Tous / Completes / Brouillons (`statut_validation`), Toutes / Manuelles / IA (`source_saisie`), Du / au (`start_date`, `end_date`). `GET /visites/historique?limit=200&...`. Filtres actifs resumes sous le titre avec « Effacer les filtres ». Total : « N evenement(s) » et, si total > affiches, « · 200 plus recents affiches ». Sans resultat : « Aucun evenement pour ces filtres. ».
2. Appui sur une visite -> `pousser("corriger-visite", { visiteId: item.id })` (ecran de la tache C1). Appui sur une recolte -> page `modifier-recolte` (`{ recolteId }`) : `GET /recoltes/{id}`, contexte ruche, Poids de miel (kg, min 0, pas 0,01), enregistrer (`PUT`), bouton « Supprimer la recolte » (confirmation, `DELETE`, notices « Recolte modifiee. » / « Recolte supprimee. »).
3. Tests : filtres type et recherche ; filtre sans resultat ; modifier le poids d'une recolte ; supprimer une recolte (annuler puis confirmer) ; l'appui sur une visite ouvre « Corriger la visite » (si l'ecran n'existe pas encore dans ta branche, verifier seulement que `pousser` est appele avec le bon ecran via l'URL ou un titre : coordonner par le nom `corriger-visite`).

### Task D (orchestrateur) : integration

- [ ] Relire chaque diff (serveur et file hors ligne ligne a ligne), fusionner A, B, C1, C2.
- [ ] `grep -rn "ersion complete" backend/app/static/app/js/mobile/` : il ne reste que le Profil et l'Atelier.
- [ ] Gate complet, captures WebKit des nouveaux ecrans, `suivi-projet.md`, commit, push, PR.
