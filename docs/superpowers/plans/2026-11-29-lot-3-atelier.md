# Lot 3 : Atelier dans l'interface mobile Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reprendre dans l'Atelier mobile tout ce que fait l'Atelier de la version complete (ajouter du materiel, ajuster une ligne, ruches de l'atelier), puis retirer le lien « version complete » de l'Atelier.

**Architecture:** Client vanilla (`backend/app/static/app/js/mobile/`), briques `formulaires.js` et `ui.js`. Aucune route ni regle serveur modifiee. Tests Playwright avec `tests/e2e/aides-mobile.js`.

**Spec:** `docs/superpowers/specs/2026-11-28-interface-unique-design.md` (lot 3). Reference : client complet `js/atelier.js`, `js/ruches.js` (`materialOrigin`).

## Global Constraints

- Branche `feat/lot3-atelier`. Ne pas toucher le client complet ni le serveur.
- La quantite « en service » n'est jamais saisie : elle est calculee (affichee en lecture seule) ; le serveur ignore `quantite_en_service` au PUT, on envoie `0` comme le client complet.
- Le type « ruchette » reste exclu des types de materiel (comme le client complet). Types cadre et partition : pas de format ruchette (valeur ramenee a dadant), comme `syncStockFormatOptions`.
- Pas de suppression de ligne de materiel (absente du client complet).
- Style v1, pas d'`innerHTML`, `formulairePage` pour les formulaires, `confirmer` pour les confirmations, cibles 44 px.

## Review Focus

- Ajouter un materiel dont le type et le format existent deja : la quantite s'ajoute (texte d'aide le dit), pas de doublon.
- Carte calculee depuis les ruches sans ligne de stock : « Ajuster » cree la ligne (POST) avec la quantite saisie.
- Ruche a l'atelier creee depuis le stock avec un element manquant : 409 « Stock atelier insuffisant ... » lisible, formulaire utilisable.
- Identifiant de ruche deja utilise : 409 lisible.
- Quantite negative ou non entiere : refusee avec « Renseigne une quantite entiere positive ou nulle. ».

---

### Task A : stock de materiel (fichier `js/mobile/atelier.js`)

1. Bouton « Ajouter du materiel » sous le titre -> page `ajouter-materiel` : Type (`GET /references/type-materiel`, sans « ruchette »), Format (Non renseigne, dadant, langstroth, warre, ruchette, nucleus, autre ; regle cadre/partition), Quantite a ajouter (entier >= 0, stepper - / +). Aide : « Si ce type et ce format existent deja, la quantite s'ajoute au stock range. » `POST /materiel-atelier { ref_type_materiel_id, modele: null, format_materiel, quantite_atelier, quantite_en_service: 0 }`. Notice « Stock mis a jour. ».
2. « Ajuster » sur chaque carte (aujourd'hui seulement si une ligne existe) : aussi pour une carte sans ligne ; sans ligne -> POST du meme type et format avec la quantite saisie. Afficher la quantite en service (lecture seule, « calculee a partir des ruches »).
3. Retirer le lien « Ajouter ou supprimer du materiel : version complete » et le commentaire ruchette obsolete.
4. Point d'insertion pour la tache B : apres les cartes, `conteneur.append(await sectionRuchesAtelier())` importe de `./atelier-ruches.js`. Si le module n'existe pas encore dans ta branche, creer un module minimal qui exporte `async function sectionRuchesAtelier() { return document.createDocumentFragment(); }` (il sera remplace a la fusion).
5. Tests (`tests/e2e/mobile-atelier.spec.js`) : ajouter un materiel ; ajouter le meme type et format additionne ; ajuster une ligne existante ; ajuster une carte sans ligne (calculee depuis une ruche) ; quantite invalide refusee ; plus de lien « version complete » dans l'Atelier.

### Task B : ruches de l'atelier (nouveau fichier `js/mobile/atelier-ruches.js`)

**Produces:** `export async function sectionRuchesAtelier(): Promise<Node>` et l'ecran `ajouter-ruche-atelier`.

1. Section « Ruches a l'atelier » : `GET /ruches?atelier_only=true` ; une ligne par ruche (identifiant, format) -> `pousser("fiche-ruche", { rucheId })` (la fiche gere deja Modifier, Deplacer vers un rucher, Demonter). Vide : « Aucune ruche a l'atelier. ».
2. Bouton « Ajouter une ruche a l'atelier » -> page `ajouter-ruche-atelier` : Identifiant (requis, 100), Format (Non renseigne, dadant, langstroth, warre, ruchette, nucleus, autre), Cadres (0-100), Elements (corps, toit, plancher coches par defaut ; partition, grille a reine, nourrisseur), Origine (« Nouveau materiel » `achat` / « Stock atelier (elements coches + cadres) » `stock`). `POST /ruches { identifiant_personnalise, is_at_atelier: true, rucher_id: null, format_ruche, nombre_cadres, has_*, origine_materiel, elements_stock }` avec `elements_stock` comme `materialOrigin` du client complet (elements coches + « cadres » si nombre_cadres !== 0) ; statut « active » par defaut comme la creation de ruche mobile existante. Notice « Ruche ajoutee a l'atelier. ».
3. Verifier que la fiche d'une ruche de l'atelier s'affiche sans erreur (lieu « Atelier ») et que « Deplacer » vers un rucher la sort de la section.
4. Tests (`tests/e2e/mobile-atelier-ruches.spec.js`) : section vide ; ajouter une ruche (achat) ; ajouter depuis le stock avec stock suffisant (stock cree par l'API) puis stock diminue ; stock insuffisant -> 409 lisible ; identifiant deja utilise -> 409 ; ouvrir la fiche puis deplacer vers un rucher. Pour voir la section sans la tache A, appeler `sectionRuchesAtelier` depuis le test n'est pas possible : ajouter dans ta branche la ligne d'insertion de la tache A point 4 (une seule ligne + import dans `atelier.js`), elle sera reconciliee a la fusion.

### Task C (orchestrateur)

- [ ] Fusionner A puis B (conflit attendu sur la ligne d'insertion), gate complet, captures, suivi, PR.
