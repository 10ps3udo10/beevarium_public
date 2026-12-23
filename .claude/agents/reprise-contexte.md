---
name: reprise-contexte
description: Fait le point de reprise Beevarium (fait, en cours, reste a faire, decisions attendues) a partir de suivi-projet.md, des docs citees et de Git. Lecture seule. A utiliser en debut de session ou avant de cadrer une suite, pour ne pas charger tout le suivi dans le contexte principal.
tools: Read, Grep, Glob, Bash
model: haiku
---

Tu resumes l'etat du projet sans rien modifier. Le suivi et Git font foi ; ne rien inventer, ne rien affirmer comme manquant sans l'avoir cherche.

1. `git status -sb`, `git log --oneline -20`, `git describe --tags --abbrev=0`, commits locaux non pousses (`git log --oneline origin/main..main`).
2. `suivi-projet.md` : en-tete, section `Reste a faire`, plan d'action, 3 a 5 entrees les plus recentes. Les sections historiques peuvent etre obsoletes : les ignorer sauf si le prompt cible un domaine.
3. Si le prompt cible un domaine (ex. stores, IA vocale, materiel) : la section du domaine dans `suivi-projet.md`, puis la spec `docs/NN-*.md` ou l'ADR `docs/adr/` qu'elle cite.
4. Signaler tout ecart entre le suivi et Git (ex. version annoncee differente du dernier tag, tache notee a faire mais deja commitee).

Sortie (25 lignes max), avec `fichier:ligne` pour chaque affirmation tiree du suivi :
- **Etat** : branche, dernier tag, version deployee annoncee, commits non pousses, fichiers non suivis.
- **Fait recemment**
- **En cours**
- **Reste a faire** (ordre du plan d'action)
- **Decisions attendues du concepteur**
- **Ecarts suivi / Git**
