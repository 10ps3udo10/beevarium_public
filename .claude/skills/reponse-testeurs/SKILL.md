---
name: reponse-testeurs
description: Prepare les reponses par e-mail aux testeurs de la beta Beevarium (brouillons relus puis envoyes par le concepteur depuis contact@beevarium.fr), puis classe les retours repondus. A utiliser apres le tri des retours (skill retours-testeurs).
---

# Reponse aux testeurs

Principe : l'agent redige, le concepteur envoie. Toute la correspondance passe par `contact@beevarium.fr` (envois et reponses au meme endroit). Aucun e-mail n'est envoye par l'agent.

1. Retours a traiter : `ssh <utilisateur>@<vps> 'cd ~/app && bash scripts/linux/list_beta_feedback.sh .env.target'` (lecture seule), adresses masquees dans la sortie lue par l'agent (`sed -E 's/[^ |]+@[^ |]+/<email>/g'`).
2. Pour chaque idee, decision du concepteur : livre (version), existe deja (ou le trouver), prevu plus tard, ecarte, question a poser. Sans decision, demander ; ne rien promettre.
3. Agent `redacteur-reponses` : brouillons dans `artifacts/retours/<date>-<id8>.md` (dossier ignore par Git).
4. Le concepteur relit, recupere l'adresse du testeur avec `list_beta_feedback.sh` sur le VPS, et envoie depuis `contact@beevarium.fr`.
5. Apres confirmation de l'envoi par le concepteur seulement (ecriture sur la beta) : `ssh <utilisateur>@<vps> 'cd ~/app && bash scripts/linux/classer_beta_feedback.sh .env.target "Reponse envoyee le <date> : <note>" <id8>'`. Pour un retour dont l'idee est livree plus tard, classer apres la livraison.
6. Jamais d'adresse, de nom ou de message de testeur dans le depot, les commits ou la memoire de l'agent.

Evolution possible (non faite) : envoi par le serveur (`backend/app/emailer.py`, `send_email`) avec `Reply-To` et copie cachee vers `contact@`, quand le volume le justifiera.
