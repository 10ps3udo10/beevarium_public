---
name: alerte-images
description: Traite l'alerte e-mail « Failles dans les images Docker » du scan Trivy quotidien du VPS Beevarium (netdata, postgres, proxy, uptime-kuma, image API) jusqu'a la commande de mise a jour ou l'exception datee. A utiliser quand le concepteur colle cette alerte, ou quand une exception de security-ignore.txt arrive a sa date de reexamen.
---

# Alerte images Docker

L'agent diagnostique en lecture seule ; le concepteur lance toute mise a jour sur le VPS.

1. **Etat actuel** (l'alerte peut dater) : `ssh <utilisateur>@<vps> 'cd ~/app && bash scripts/linux/scan_images.sh .env.target --dry-run'`. Aucun e-mail ne part, l'etat n'est pas modifie. « retour a la normale » ou « rien a signaler » : termine.
2. **Image tierce : existe-t-il une version corrigee ?**
   - digest amont : `docker buildx imagetools inspect <image> --format '{{.Manifest.Digest}}'` ;
   - digest en service : sur le VPS, `docker inspect --format '{{.Image}}' <conteneur>`, puis `docker image inspect --format '{{.RepoDigests}}' <id>` ;
   - scan de l'image amont, en local, sans la telecharger dans Docker :
     `docker run --rm -v "$PWD/security-ignore.txt:/i:ro" -v beevarium_trivy_cache:/root/.cache/trivy aquasec/trivy:0.61.0 image --image-src remote --platform linux/amd64 --quiet --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed --ignorefile /i <image>`.
3. **Decider** :
   - amont corrige : donner au concepteur la commande. Netdata et proxy : `cd ~/app && docker compose -f docker-compose.monitoring.yml pull <service> && docker compose -f docker-compose.monitoring.yml up -d <service>`. Postgres : sauvegarde d'abord (`deploy_backup_db.sh .env.target artifacts/backups`), app-dev avant la beta, coupure courte a annoncer ;
   - image API : reconstruire en local (`gate_parallele.sh --rebuild-api`). Si les failles disparaissent, une release ou un redeploiement suffit ; sinon monter la version fautive ;
   - amont non corrige : evaluer l'exposition reelle (port lie a 127.0.0.1 ? code atteignable ?), puis proposer une ligne `CVE-... exp:AAAA-MM-JJ  # image, raison` dans `security-ignore.txt`, un mois au plus. Image entiere acceptee seulement dans `security-ignore-images.txt`, jamais l'API.
4. **Apres la mise a jour** : relancer l'etape 1, verifier `docker ps` et `/health`, retirer les exceptions devenues inutiles.

Ne jamais relever un seuil ni retirer une image du scan pour faire taire l'alerte.
