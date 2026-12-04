# ADR 0020 : Interface mobile a entree separee et noyau commun

- Date : 2026-11-26
- Statut : Accepte (conception validee par le concepteur le 2026-11-26) ; remplace en partie par l'ADR 0021 (2026-11-28, fin de la « Version complete »)

## Contexte

Le retour du 2026-11-24 est net : le client web, meme responsive, n'est pas ergonomique sur telephone (formulaires denses, onglets nombreux, saisie de visite longue). L'application Capacitor (ADR 0019) embarque ce meme client. Le design valide est dans `docs/superpowers/specs/2026-11-26-ui-mobile-design.md`.

## Decision

- Entree separee : `mobile.html` + `mobile.css` + modules `js/mobile/`, sans framework ni build (client vanilla inchange dans sa nature).
- Noyau sans DOM `js/noyau/` (http, session, file des visites, construction de visite, regles de tags), partage entre le web et le mobile.
- `aiguillage.js` (script classique, charge avant tout module) redirige vers `mobile.html` dans l'application Capacitor et dans un navigateur de telephone (pointeur tactile, petit cote <= 600 px).
- Preference « Version complete » par appareil (`localStorage` `bee.ui`), reversible depuis le profil mobile ; un stockage bloque vaut « pas de preference ».
- Le web (`index.html`, `app.js`, `js/*.js`) reste la « Version complete » et garde ses regles.

## Alternatives ecartees

- Couche CSS/JS par-dessus `index.html` : le DOM dense du web impose ses structures, regressions croisees web/mobile, saisie en 4 etapes impossible proprement.
- Framework mobile (React, Vue, Ionic...) : interdit par les regles du projet (vanilla, sans build).

## Consequences

- Deux rendus a maintenir ; toute regle metier doit vivre dans `js/noyau/` pour ne pas diverger.
- Web inchange pour les utilisateurs ordinateur.
- Noyau couvert par `tests/e2e/noyau.spec.js`, mobile par `tests/e2e/mobile.spec.js`.
- Perimetre offline inchange (visites de ruche seulement) ; le POST direct mobile envoie aussi `Idempotency-Key`.
- Une note de visite en texte libre (`note_texte`) est ajoutee a l'API dans la meme release.

## Sources

`docs/superpowers/specs/2026-11-26-ui-mobile-design.md`, `docs/12-refonte-visuelle.md`, `docs/03-architecture.md`, `docs/adr/0019-application-mobile-capacitor-client-embarque.md`.
