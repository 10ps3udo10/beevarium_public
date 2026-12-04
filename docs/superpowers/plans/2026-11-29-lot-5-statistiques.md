# Lot 5 : statistiques dans l'interface mobile Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ecran Statistiques complet dans l'interface mobile, ouvert depuis l'Accueil, a parite avec l'onglet Statistiques du client complet (portee globale).

**Architecture:** Client vanilla (`backend/app/static/app/js/mobile/`), briques `ui.js` (`el`, `grandTitre`, `boutonRetour`, `notice`), `formulaires.js` (`select`) et `routeur.js` (`enregistrerEcran`, `pousser`). Aucune route serveur modifiee. Tests Playwright avec `tests/e2e/aides-mobile.js`.

**Spec:** `docs/superpowers/specs/2026-11-28-interface-unique-design.md` (L66, L80, L88 : visites par mois ; syntheses par periode et avancee ; recoltes par ruche et par rucher ; dernieres visites ; acces depuis l'Accueil par « Voir les statistiques » et un appui sur un indicateur, sans 5e onglet ; statistiques d'un rucher ou d'une ruche dans leur fiche). Reference : client complet `js/statistiques.js` (`loadSynthese`, `loadAdvancedSynthesis`, `loadEnrichedStatistics` en portee globale, `applyPeriodSelection`, `renderCountBars`), `js/dashboard.js` (`/statistiques/visites-par-mois`), `js/recoltes.js` (`renderHoneyBreakdown`).

## Global Constraints

- Branche `feat/lot5-statistiques`. Ne pas toucher le client complet ni le serveur.
- Portee globale seulement (tous les ruchers) : les fiches rucher et ruche gardent leurs statistiques (lots 1 et 2).
- Periode : « Cette saison » (1er janvier a aujourd'hui, par defaut), « Saison derniere » (annee civile precedente, decision concepteur 2026-10-03), « 30 jours », « 90 jours », « 180 jours ». La synthese avancee utilise `window_days` 30/90/180 comme le web (30 pour les saisons).
- Requetes en parallele (`Promise.all`), une seule vague par changement de periode, pas de N+1.
- Style v1, pas d'`innerHTML` ; barres horizontales en `div` dont la largeur est posee par `element.style.width` (CSSOM, compatible CSP `style-src 'self'`), jamais d'attribut `style` dans le HTML. Graphique visites par mois en barres verticales (SVG `createElementNS` ou `div`), avec libelle accessible (`role="img"`, `aria-label`).
- Hors reseau : la lecture hors ligne (`js/lecture-cache.js`) sert la derniere copie ; en cas d'echec, message lisible dans l'ecran, sans casser la navigation.

## Review Focus

- Accueil : bouton « Voir les statistiques » et appui sur chaque indicateur ouvrent l'ecran ; retour arriere revient a l'Accueil.
- Changement de periode : toutes les sections suivent la meme fenetre (dates affichees).
- Compte sans donnees : chaque section affiche un texte vide clair, aucune erreur console.
- Mobile 390 px et desktop : pas de debordement horizontal.

---

### Task A : ecran Statistiques (nouveau `js/mobile/statistiques.js`)

**Produces:** ecran enregistre `enregistrerEcran("statistiques", { rendre })`, ouvert par `pousser("statistiques")`.

1. En-tete : `boutonRetour`, `grandTitre("Statistiques")`, selecteur de periode et libelle des dates.
2. Chiffres cles (`GET /statistiques/tableau-de-bord?start_date&end_date`) : miel (kg), recoltes, visites, mortalite (%), age moyen des reines, reines de 2 ans ou plus (`reines_agees_count`), age moyen des cadres (« A renseigner » si null), cadres anciens, nouvelles colonies possibles. Repartitions par type (`type_distribution`) et par rucher (`rucher_distribution`) en barres (effectif et part, comme `renderCountBars`).
3. Synthese de la periode (`GET /visites/synthese/periode?start_date&end_date`) : visites de ruche, visites de rucher, part IA vocale, taux de reine vue, notes moyennes ruche/rucher, brouillons IA.
4. Tendances (`GET /visites/synthese/avancee?window_days=`) : note moyenne, reine vue, cadres moyens, part de couvain, ecarts avec la periode precedente (memes formats que `renderAdvancedSynthesis`), liste des ruches sans visite recente (`uncovered_hives`, « jamais visitee » ou « N jours »).
5. Miel (`GET /recoltes/stats/par-rucher` et `/recoltes/stats/par-ruche` avec la periode) : par rucher, puis par ruche en incluant les ruches en rucher sans recolte (liste `GET /ruches`, `is_at_atelier` exclu), triees par poids decroissant puis nom, comme le web.
6. Visites par mois (`GET /statistiques/visites-par-mois`, annee civile courante, independant du selecteur ; le dire dans le titre de section).
7. Dernieres visites (`GET /statistiques/dernieres-visites`) : lire le schema de reponse dans `backend/app/routers/statistiques.py` et `schemas.py` ; liste des ruches, date et rucher ; appui sur une ligne -> `pousser("fiche-ruche", { rucheId })`.
8. CSS dans `mobile.css` (prefixe `m-stat-`), en reutilisant les classes existantes (`m-kpi`, `m-carte`, `m-section-tete`, `m-liste`) quand elles conviennent.
9. `accueil.js` : bouton « Voir les statistiques » (carte Saison ou section dediee) et les trois `kpi` deviennent des boutons qui ouvrent l'ecran (garder l'apparence actuelle, cible 44 px). Importer le module dans le point d'entree mobile comme les autres ecrans.
10. Tests `tests/e2e/mobile-statistiques.spec.js` : compte prepare (`preparerCompte`) avec une visite et une recolte ; ouverture par le bouton et par un indicateur ; valeurs affichees (miel, visites) ; changement de periode « Saison derniere » -> miel 0 ; ruche sans recolte listee a 0 kg ; derniere visite cliquable vers la fiche ; compte vide sans erreur ; aucune `pageerror` ni erreur console ; largeur 390 px sans defilement horizontal.

### Task B (orchestrateur)

- [ ] Relire le diff, `check_client_assets.sh`, spec ciblee, gate complet, captures mobile et desktop, suivi, PR.
