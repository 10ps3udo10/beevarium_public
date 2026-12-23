# Lot 7a : grands ecrans et couleurs de visite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adapter l'interface unique (`mobile.html`) aux tablettes et ordinateurs selon la maquette validee, et colorer les valeurs de visite (bon, a surveiller, critique).

**Architecture:** Client vanilla (`backend/app/static/app/js/mobile/`), CSS `mobile.css` (media queries), routeur `js/mobile/routeur.js`. Aucune route serveur modifiee. Tests Playwright avec `tests/e2e/aides-mobile.js`.

**Spec:** `docs/superpowers/specs/2026-11-28-interface-unique-design.md` section 7 ; maquette validee par le concepteur le 2026-11-29 : `docs/superpowers/specs/2026-11-29-grands-ecrans-maquettes.html`.

## Decisions du concepteur (2026-11-29)

- Maquette validee. Les carres de la maquette sont des emplacements : la navigation garde les vraies icones de la barre du bas (Accueil, Ruchers, Journal, Atelier).
- Le formulaire de visite garde exactement le fonctionnement de l'application (4 etapes), simplement centre sur 760 px.
- Couleurs de visite : note 4-5 vert, 3 jaune, 1-2 rouge ; reine vue vert ; reserves critiques rouge ; meme logique pour les autres valeurs qualitatives.

## Global Constraints

- Branche `feat/lot7-grands-ecrans`. Telephone (moins de 768 px) strictement inchange : les tests mobiles existants doivent passer sans modification.
- Seuils : `@media (min-width: 768px)` (tablette) et `@media (min-width: 1200px)` (ordinateur). Detection JS par `matchMedia("(min-width: 1200px)")` avec ecoute du changement.
- Pas d'`innerHTML`, pas d'attribut `style` dans le HTML (CSP `style-src 'self'`), styles par classes ; tailles posees par CSSOM seulement si indispensable.
- Couleurs : jetons existants de `mobile.css` (`--sage`/`--sage-p` vert, `--miel` jaune, `--alert`/`--alert-p` rouge), contraste AA en clair et en sombre ; la valeur reste ecrite (jamais l'information par la couleur seule).

## Review Focus

- 390 px : aucun changement visuel ni fonctionnel.
- 1024 px : rail d'icones a gauche avec libelles courts et bouton « + », contenu centre 760 px, panneaux en fenetre centree.
- 1440 px : barre laterale (icones + libelles, « Nouvelle visite », avatar « Mon compte » en bas), Ruchers et Journal en deux colonnes, retour navigateur coherent (le retour depuis la fiche ferme la colonne de droite).
- Redimensionnement de la fenetre : la mise en page suit sans rechargement.

---

### Task A : mise en page tablette et ordinateur (CSS, `mobile.html`, `ui.js`)

1. Navigation : la barre d'onglets existante (`#m-onglets`) et le bouton « + » deviennent, par CSS, un rail vertical (768-1199 : icones + libelle court sous l'icone, « + » rond en bas du rail) puis une barre laterale (1200+ : icone + libelle sur une ligne, marque Beevarium en haut, « + » devient le bouton « Nouvelle visite » sous les onglets, avatar en bas avec « Mon compte »). Ajouter seulement le balisage indispensable (marque, libelle du bouton) dans `mobile.html` ; le bouton garde son action actuelle.
2. Contenu : zone principale decalee de la largeur de la navigation, ecrans centres avec `max-width: 760px` ; Statistiques jusqu'a 1100 px ; ecrans plein ecran (visite) centres 760 px sans navigation comme aujourd'hui.
3. Grilles a 1200+ : Accueil (indicateurs sur une ligne, « A surveiller » et « Mes ruchers » en grille au lieu des carrousels), Statistiques (tuiles sur 5 colonnes, sections en 2 colonnes : Chiffres cles et Miel a gauche, Tendances et Visites par mois a droite ; adapter le balisage de `statistiques.js` par classes si necessaire).
4. Panneaux du bas (`ouvrirPanneau` de `ui.js`) : a partir de 768 px, fenetre centree de 460 px, fond assombri, fermeture par Echap et clic sur le fond (le glisser vers le bas reste reserve au telephone). L'effet verre reste reserve aux elements flottants.
5. Tests `tests/e2e/grands-ecrans.spec.js` a 1024x700 et 1440x900 : navigation visible a gauche avec ses 4 libelles et le bouton de nouvelle visite, aucune barre du bas, contenu sans defilement horizontal, panneau d'actions de la ruche affiche en fenetre centree et ferme par Echap, aucune erreur console. Relancer `tests/e2e/mobile*.spec.js` (telephone inchange).

### Task B : deux colonnes Ruchers et Journal (`routeur.js`)

1. A 1200+ : quand l'ecran courant est un « detail » empile sur son « maitre » (fiche ruche sur rucher ; detail de visite ou de recolte sur Journal, selon l'ecran ou le panneau qu'ouvre aujourd'hui le Journal), afficher le maitre a gauche (largeur telephone, 380 px) et le detail a droite. Declarer la relation dans `enregistrerEcran` (ex. `maitres: ["rucher"]`) plutot qu'en dur dans le routeur.
2. Ouvrir un autre detail depuis la colonne de gauche remplace la colonne de droite (pas de nouvelle entree d'historique) ; le retour (bouton, navigateur, Echap si deja gere) ferme la colonne de droite.
3. Ne pas re-rendre le maitre quand seul le detail change (garder son element si son entree de pile est la meme) : pas de requetes en double.
4. Dans la colonne de detail, masquer le bouton retour de l'ecran detail (la liste reste visible) ; element selectionne de la liste mis en evidence si simple (classe sur la ligne dont l'identifiant correspond).
5. Changement de largeur (matchMedia) : re-afficher sans perdre la pile.
6. Tests dans `tests/e2e/grands-ecrans.spec.js` (1440x900) : rucher + fiche cote a cote ; clic sur une autre ruche remplace la fiche ; retour navigateur ferme la fiche et garde le rucher ; Journal + detail cote a cote ; a 390 px le meme parcours reste en pile (aucun changement).

### Task C : couleurs de visite (nouveau `js/mobile/couleurs.js`)

1. Fonction pure `niveau(champ, valeur)` -> `"bon" | "attention" | "critique" | null` : note 4-5 bon, 3 attention, 1-2 critique ; reine vue bon, non vue attention ; reserves selon les valeurs du schema (ex. bonnes/suffisantes bon, faibles attention, critiques critique) ; autres champs qualitatifs de la visite (humeur, etat du couvain, maladie... selon `schemas.py` et `js/noyau/` payload) avec la meme logique, a lister dans le compte rendu. Valeurs inconnues ou vides -> null (aucune couleur).
2. Classes CSS `m-niveau-bon`, `m-niveau-attention`, `m-niveau-critique` (texte et pastille, clair et sombre).
3. Application : fiche ruche (cartes de la derniere visite et liste des visites), Journal (liste et detail), resume de la visite avant enregistrement ; dans le formulaire de visite, l'option choisie prend la couleur de son niveau (sans changer le fonctionnement).
4. Tests : `tests/e2e/mobile-couleurs.spec.js` (390 px) : visite note 2 + reserves critiques -> classes critique sur la fiche et le Journal ; visite note 5 + reine vue -> classes bon ; valeur vide sans classe.

### Task D (orchestrateur)

- [ ] Fusionner A, B, C (conflits attendus dans `mobile.css`), relire, `check_client_assets.sh`, specs ciblees aux 3 largeurs, gate complet, captures 390/1024/1440 en clair et sombre, suivi, PR.
