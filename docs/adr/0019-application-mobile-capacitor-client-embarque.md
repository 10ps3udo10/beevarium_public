# ADR 0019 : Application mobile Capacitor et client embarque

- Date : 2026-11-24
- Statut : Accepte (concepteur, 2026-11-24)

## Contexte

La v1 sur les stores est visee au printemps 2027, avec parite fonctionnelle avec le web. Le client est en JavaScript vanilla sans build et l'API est deja consommee a distance.

## Decision

- Capacitor enveloppe le client vanilla, embarque dans l'application : copie generee de `backend/app/static/app/` vers `mobile/www/` par `scripts/linux/build_mobile_web.sh`.
- L'API reste distante (`https://app.beevarium.fr` par defaut, surchargeable au build).
- Plugins natifs via `window.Capacitor.Plugins`, sans bundler (`js/natif.js`).
- Session native : jeton Bearer dans `@capacitor/preferences` ; le web garde le cookie HttpOnly.

## Alternatives ecartees

Capacitor chargeant le site distant (pas de demarrage hors ligne, risque de refus Apple 4.2) ; React Native ou Flutter (deux clients a maintenir) ; PWA seule (absente des stores).

## Consequences

Chaque mise a jour du client passe par les stores. L'API doit rester retrocompatible avec la derniere version publiee. Le cookie `SameSite=strict` ne traversant pas l'origine de l'application, le jeton Bearer est obligatoire en natif. La CSP est posee en balise meta dans le build mobile. iOS est bloque par le Mac Intel (macOS 26.6 requis par Xcode) : build dans le cloud a decider.

## Sources

`mobile/README.md`, `docs/superpowers/specs/2026-11-24-application-mobile-v1-design.md`, `scripts/linux/build_mobile_web.sh`, `docs/adr/0014-applications-mobiles-par-capacitor-ia-vocale-locale.md`.
