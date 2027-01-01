# Cadrage Produit V1 - Beevarium

## Vision
Beevarium est une application mobile pour apiculteurs amateurs et professionnels.
Objectif V1: proposer un outil moderne, simple sur le terrain, et fiable hors ligne.

## Positionnement
- Freemium assume.
- Gratuit: usage complet de base pour petits ruchers.
- Premium: gain de temps et productivite (IA vocale + multi-ruchers illimites).

## Cibles
- Amateur: 1 a 2 ruchers.
- Pluriactif/pro: plusieurs ruchers, besoin de pilotage et trace sanitaire.

## Segmentation Free vs Premium
### Gratuit
- Max 2 ruchers.
- Max 40 ruches actives en tout (decide le 2026-12-31, pas encore developpe ; definition : `suivi-projet.md` A32).
- Saisie manuelle des visites.
- Historique des visites et recoltes.
- Suivi sanitaire et nourrissement.
- Gestion du materiel atelier (version de base).

### Premium
- Ruchers et ruches illimites.
- Suggestions pour la prochaine visite et import de tableur (`suivi-projet.md` A31).
- Saisie mains libres IA (audio -> extraction structuree).
- Mode validation differee pour les visites douteuses/incompletes.
- Statistiques avancees (a implementer en V1.1 ou V1.2 selon charge).

## Contraintes metier critiques
- Utilisation avec gants, en plein soleil, parfois sans reseau.
- Vocabulaire apicole varie et personnalise.
- Besoin de tracabilite sanitaire.
- Besoin de correction a posteriori des visites.

## Exigences produit non-fonctionnelles
- Hors ligne d abord (offline-first) pour la saisie terrain.
- Synchronisation robuste quand le reseau revient.
- UX simple: peu de taps, gros controles, contraste eleve.
- Performance: ouverture rapide et formulaires reactifs.
- Securite: donnees utilisateur isolees, auth securisee.

## V2 deja anticipee (hors scope V1)
- Integrations balances/stations meteo (BeeGuard et equivalents).
- Croisement automatique donnees capteurs + notes visites.

## Definition de succes V1
- Un apiculteur peut suivre son rucher sans papier.
- Les visites sont completes et exploitables pour decision.
- Le premium apporte un gain de temps reel sur le terrain.
