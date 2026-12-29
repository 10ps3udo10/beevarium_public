# Visuels de communication

Visuels Facebook (`facebook/`, 1080 x 1350), image de partage du site (`site/assets/partage.png`,
1200 x 630) et icones de l'application installable. Les ecrans viennent d'une pile jetable (`pile/`) :
base en memoire, port 18100, horloge figee au 20 juin 2026, exploitation fictive de 24 ruches.
Jamais de compte reel ni de capture de la beta.

Regenerer depuis la racine, image `beevarium-api:latest` a jour :

```bash
pile="docker compose -f docs/design/visuels/pile/docker-compose.yml"
pw() { docker run --rm --network host -v "$PWD:/w" -w /w mcr.microsoft.com/playwright:v1.55.0-noble node "docs/design/visuels/$1.cjs"; }
$pile up -d --build --wait && sleep 5 && python3 docs/design/visuels/pile/donnees.py
pw captures && pw visuels
$pile down
pw icones   # seulement si le logo change
```

`node_modules/@playwright/test` est installe par `scripts/linux/e2e_test.sh`.
