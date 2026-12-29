# ADR 0025 : Dictee par TinyASR, application mobile sous GPL-3.0

- Date : 2026-12-27
- Statut : Accepte

## Contexte

La dictee doit fonctionner hors ligne, avec un modele embarque et utilisable dans une application payante (A8). Le premier plugin Android utilisait sherpa-onnx et le modele Kroko, dont la licence commerciale n'est pas confirmee. QVAC n'a pas repondu sur TranscribePsy2.

## Decision

TinyASR (code et modele francais, GPL-3.0 ou ulterieure), compile pour Android par `scripts/linux/fetch_modele_dictee.sh` a un commit fige, appele par une passerelle C. Mode direct avec lexique : vocabulaire apicole et noms des ruchers du compte.

L'application mobile, c'est-a-dire `mobile/` et le client web qu'elle embarque (`backend/app/static/app/`), passe sous GPL-3.0 (`mobile/LICENSE`). Le serveur, execute a part et joint par le reseau, n'est pas concerne.

## Alternatives ecartees

TranscribePsy2 (11,4 % d'erreurs, 188 Mo, usage commercial ambigu) ; Kroko (14,0 %, licence non confirmee) ; Canary 180M (18,2 %, CC-BY-4.0) ; Parakeet (641 Mo). Mesures : `tests/ia-vocale/resultats-essai-2026-12-27.md`.

## Consequences

- Le code source correspondant a chaque version distribuee doit etre public : mettre a jour le depot public avant toute publication de l'application.
- Tiers autorises a reutiliser le client et l'application sous GPL.
- iOS : la GPL s'accorde mal avec les conditions de l'App Store ; a trancher avant d'y publier la dictee (autre moteur, ou accord des auteurs de TinyASR). En attendant, seule la configuration Debug d'iOS contient TinyASR.
- La licence des versions deja distribuees ne peut pas etre retiree.
