# Essai des modeles de transcription, bruit et licences (2026-12-27)

Suite de `resultats-essai-2026-12-22.md` (meme script, meme calcul du WER). 15 memos : les 10 du 22/12 (television et voix en fond) et 5 nouveaux du concepteur : 08, 09 et 10 au calme, 10 avec un son de rucher diffuse par la television, 10 avec une moto au ralenti dans un garage ferme.
Ecart voix/bruit mesure (90e et 10e centiles d'energie) : 31 a 33 dB au calme, 23 a 25 dB avec television, 23 dB rucher, 11 dB moto.
Les WER du 22/12 sont reproduits a l'identique sur les 10 anciens memos.

| Modele | 15 memos | 08-10 tele | 08-10 calme | 10 calme | 10 rucher | 10 moto | Taille | Licence |
|---|---|---|---|---|---|---|---|---|
| TinyASR fr-de + lexique | **10,1 %** | 8,7 % | 7,8 % | 9,1 % | 9,1 % | 10,2 % | 37 Mo | GPL-3.0 (code et modele) |
| TranscribePsy2-250M q4 | 11,4 % | 12,6 % | 9,5 % | 9,1 % | 11,4 % | 11,4 % | 188 Mo | Apache-2.0 sur la fiche, ambigue dans le blog |
| TranscribePsy2-250M q8 | 11,9 % | - | - | 9 % | 12 % | 12 % | 305 Mo | idem |
| TinyASR fr-de sans lexique | 12,0 % | 11,7 % | 10,0 % | 14,8 % | 10,2 % | 10,2 % | 37 Mo | GPL-3.0 |
| Kroko fr 2025 (integre au plugin Android) | 14,0 % | 16,0 % | 11,7 % | 13,6 % | 12,5 % | 13,6 % | 82 Mo | CC-BY-SA dans le README, fichier LICENSE vide |
| Fast Conformer en-de-es-fr int8 | 17,7 % | 18,2 % | 12,1 % | 11,4 % | 20,5 % | 15,9 % | 138 Mo | NVIDIA, non verifiee |
| Canary 180M flash int8 | 18,2 % | 20,8 % | 10,8 % | 14,8 % | 20,5 % | 20,5 % | 207 Mo | CC-BY-4.0 (attribution) |
| Fast Conformer 10 langues 20k int8 | 30,2 % | - | - | 30 % | 31 % | 27 % | 138 Mo | NVIDIA, non verifiee |
| Moonshine tiny fr int8 | 99 % (inutilisable) | | | | | | 28 Mo | MIT |

- Bruit continu (moto, rucher) : presque sans effet sur TinyASR, TranscribePsy2 et Kroko. Canary et Fast Conformer se degradent nettement.
- La television avec des voix degrade surtout Kroko et Canary sur la dictee 10 (22 % et 31 %).
- Correction apicole apres transcription (couvent > couvain, lock > loque...) : Kroko 14,0 % > 8,8 %, TranscribePsy2 q4 11,4 % > 8,1 %, TinyASR + lexique 10,1 % > 9,3 %, Canary 18,2 % > 16,5 %. Chiffres optimistes : regles ecrites d'apres ces memes memos, a confirmer sur des dictees nouvelles.
- Moonshine : boucle de decodage ecrite pour l'essai (extraits de 9 s), non comparee a une implementation de reference.
- RTF non compares (modeles lances en parallele). Aucune mesure sur telephone.
- Limite : une seule voix ; une seule prise par condition. Sur la dictee 10 (88 mots), un mot vaut 1,1 point.

## Licences (relevees le 2026-12-27)

- TranscribePsy2 : README et ATTRIBUTIONS « licensed by Tether Data, S.A. de C.V. under the Apache 2.0 license », usage prevu « on phones [...] including offline use ». Le blog ajoute « for research and educational purposes ». Aucune reponse aux deux questions ouvertes sur l'usage commercial (21 et 22/12).
- TinyASR : GPL-3.0 ou ulterieure, code et modeles ; usage commercial permis si le code source de l'application est publie.
- Kroko : modeles communautaires « CC-BY-SA » mais « perfect for hobby projects, research, or free tiers », gamme commerciale separee ; fiche `license: other`, LICENSE vide.
