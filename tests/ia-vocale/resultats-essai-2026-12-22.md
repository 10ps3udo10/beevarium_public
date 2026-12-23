# Essai des modeles de transcription sur Mac (2026-12-22)

Memos : 10 dictees du concepteur (`dictees-reference.md`), iPhone, interieur avec television et voix en fond, 7 a 35 s. Fichiers dans `memos/` (ignore par Git), convertis en WAV 16 kHz mono (`afconvert`).
Moteur : sherpa-onnx 2.0.4 (Python, Mac arm64, 2 threads). Script : `essai_modeles.py`.
WER : taux d'erreur par mot apres normalisation (minuscules, accents et ponctuation retires, chiffres ecrits en lettres), sans les mots « Enregistrement N » prononces en debut de memo. Deuxieme passe le meme jour : 6 modeles recents (sherpa-onnx `asr-models`) ; WER calcule de la meme facon.
RTF : temps de calcul / duree audio (sur Mac ; un telephone sera 3 a 10 fois plus lent).

| Modele | WER | RTF Mac | Taille | Licence |
|---|---|---|---|---|
| Whisper tiny int8 | 42,7 % | 0,042 | 108 Mo | MIT |
| Whisper base int8 | 27,9 % | 0,063 | 157 Mo | MIT |
| Whisper base fp32 | 27,9 % | 0,066 | 290 Mo | MIT |
| Zipformer fr 2023 int8 (streaming) | 23,3 % | 0,028 | 130 Mo | Apache-2.0 |
| NeMo Canary 180M flash int8 | 21,2 % | 0,070 | 209 Mo | CC-BY-4.0 (NVIDIA, a verifier) |
| NeMo Fast Conformer transducer en-de-es-fr int8 | 20,6 % | 0,011 | 136 Mo | NVIDIA, a verifier |
| NeMo Parakeet TDT 0.6B v3 int8 | **12,0 %** | 0,026 | 641 Mo | CC-BY-4.0 (attribution) |
| Omnilingual ASR 300M v2 int8 (Meta) | 37,0 % | 0,090 | 353 Mo | Apache-2.0 |
| Vosk small fr 0.22 int8 | 31,6 % | 0,063 | 54 Mo | Apache-2.0 |
| Vosk small fr pguyot 0.3 int8 | 40,0 % | 0,104 | 56 Mo | CC-BY-NC-SA (usage commercial interdit) |
| Zipformer fr Kroko 2025 (streaming, hors essai prevu) | 15,7 % | 0,013 | 82 Mo | non confirmee (CC-BY-SA communautaire ou licence commerciale, fichier LICENSE vide) |

Observations :
- Whisper invente des mots sur le vocabulaire apicole (« anoré », « pont trécente », « phreloat ») et coupe a 30 s (decoupage au silence le plus bas).
- Zipformer 2023 : sortie en majuscules sans ponctuation, chiffres en lettres, confusions sur les identifiants (« RZE » pour R11).
- Kroko 2025 : ponctuation, identifiants R3, V2, R11 corrects ; erreurs restantes : « couvent » pour couvain, « miellette », « Acassias ».
- Les identifiants de ruche et les termes apicoles sont la principale source d'erreur : un lexique apicole (hotwords sherpa-onnx, ou correction cote `/ia-vocale/analyser-visite`) est a prevoir.
- Parakeet v3 : meilleur resultat (0 % sur la dictee 02, 8 % sur la 10), mais encodeur de 624 Mo : incompatible avec un modele embarque dans l'APK (A8) sans Play Asset Delivery / ressources a la demande iOS, et memoire elevee sur telephone d'entree de gamme.

## Troisieme passe : modeles proposes par le concepteur (2026-12-22)

Parakeet ecarte (trop lourd). Exigence du concepteur : modele open source. Modeles ecartes sans essai : Qwen3-ASR 0.6B (837 Mo), TranscribePsy2-0.6B (431 Mo minimum), Cohere Transcribe 2.0 nano (492 Mo).
Moteurs compiles localement : `qvac-fabric-speech.cpp` (TranscribePsy2, GGUF) et `libtinyasr` (Rust, appele par `tinyasr_run.c`). Temps mesures chargement compris (un processus par memo).

| Modele | WER | RTF Mac | Taille | Licence | Lexique |
|---|---|---|---|---|---|
| TinyASR fr-de (Telegram, int4) + lexique | **11,5 %** | 0,016 | 31 Mo | GPL-3.0 (copyleft : l'application qui l'integre doit publier son code sous GPL) | oui, contexte « titre », poids par defaut |
| TranscribePsy2-250M-EU-sub q4_0 | 12,5 % | 0,031 | 188 Mo | Apache-2.0 sur la fiche, « recherche et enseignement » dans l'annonce : a clarifier | non (pas d'option) |
| TranscribePsy2-250M-EU-sub q8_0 | 12,9 % | 0,034 | 305 Mo | idem | non |
| TinyASR fr-de sans lexique | 13,9 % | 0,015 | 31 Mo | GPL-3.0 | - |
| Zipformer fr Kroko 2025, beam search | 14,8 % | 0,016 | 82 Mo | CC-BY-SA communautaire ou commerciale, non confirmee | sans effet (hotwords sherpa-onnx avec un `bpe.vocab` reconstitue) |

Lexique : `lexique-apicole.txt` (vocabulaire apicole et noms de ruchers ; dans l'application, il viendrait du vocabulaire fixe et des ruchers du compte). Poids 3 : 16,2 %, poids 6 : 66,3 % (le modele force les mots du lexique partout). Le lexique doit etre separe par « , » suivi d'une espace ; sans espace, il est ignore.
Limite : 10 memos d'une seule voix dans un seul environnement ; ecarts de 1 a 2 points non significatifs.
