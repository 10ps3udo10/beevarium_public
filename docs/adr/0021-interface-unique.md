# ADR 0021 : Interface unique pour tous les appareils

- Date : 2026-11-28
- Statut : Accepte (conception validee par le concepteur le 2026-11-28)
- Remplace en partie : ADR 0020 (la « Version complete » disparait ; l'entree separee et le noyau commun restent)

## Contexte

Le 2026-11-28, le concepteur parcourt l'interface mobile v1 (`feat/ui-mobile`) avec le compte vitrine sur le simulateur iOS : elle est jugee reactive et « sublime ». Un lien en bas de l'Atelier l'envoie vers la « Version complete » (`index.html`), d'ou il a du mal a revenir. Il demande cette interface partout (application, navigateur de telephone, ordinateur), la plus complete possible, avec un ensemble coherent. Design : `docs/superpowers/specs/2026-11-28-interface-unique-design.md`.

## Decision

- L'interface mobile (`mobile.html`, `mobile.css`, `js/mobile/`, noyau `js/noyau/`) devient l'interface unique de Beevarium.
- Elle est completee par lots (ruchers et ruches, visites et recoltes, atelier, compte, statistiques, creation en nombre et IA vocale) jusqu'a couvrir toutes les fonctions du client complet.
- Elle s'adapte aux grands ecrans : barre laterale a la place de la barre du bas, listes et fiches en deux colonnes, panneaux du bas en fenetres centrees. Maquette soumise au concepteur avant ce lot.
- Au dernier lot, l'interface unique devient `index.html` (point d'entree de `/app/` et de Capacitor) ; `mobile.html` redirige vers elle ; le client complet, `aiguillage.js` et la preference `bee.ui` sont retires.
- Statistiques accessibles depuis l'Accueil, sans cinquieme onglet.

## Alternatives ecartees

- Deux interfaces (completer la mobile, puis redessiner `index.html` dans le meme style) : deux codes pour les memes fonctions, travail double, divergence inevitable.
- Mobile complete d'abord, ordinateur plus tard sans decision : la meme chose en plus lent, l'ordinateur garde l'ancienne interface pendant des mois.

## Consequences

- Chaque lot retire les liens « Version complete » des fonctions qu'il couvre ; la « Version complete » reste accessible depuis le Profil jusqu'au dernier lot.
- Les tests Playwright du client complet (`tests/e2e/parcours.spec.js`, `simulation-apiculteur.spec.js`) sont reecrits sur l'interface unique avant le retrait de `index.html`, sans perte de couverture.
- `docs/03-architecture.md` et `README.md` sont mis a jour au dernier lot.
