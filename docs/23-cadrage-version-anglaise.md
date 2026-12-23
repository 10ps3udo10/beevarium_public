# Cadrage : version anglaise

Statut : decisions du concepteur du 2026-12-23 (section 7) ; L1 lancee le 2026-12-23.
Origine : idee du concepteur du 2026-12-23 (Epic O), priorite A24 (au plus tot, avant le lancement si possible).

## 1. Etat des lieux (inventaire du 2026-12-23)

- Client : 36 modules JS (environ 5 000 lignes), aucun systeme de traduction ; environ 700 textes francais
  en dur dans `js/mobile/` (estimation), plus `index.html` et les libelles de `js/state.js`
  (`FORMAT_LABELS`, `MATERIAL_SHEET_LABELS`, `QUEEN_ORIGIN_LABELS`, catalogue de tags).
- Dates : `toLocaleDateString("fr-FR")` en 17 endroits (9 fichiers) ; tris `localeCompare(..., "fr")`.
- Serveur : environ 125 messages `detail` en francais renvoyes au client et affiches tels quels ;
  e-mails sans gabarit dans `emailer.py` (inscription, reset, MFA, admin) ; export xlsx des registres
  (`registre_elevage.py`) et import (`creation_rapide.py`).
- Donnees de reference en base, affichees telles quelles : 6 tables de `002_seed_refs.sql`
  (types de materiel, de ruche, actions de cadre et de visite, statuts, interventions).
- Tags : stockes en francais (`colonie morte`, `cellules royales`...) et porteurs d'effets metier
  par leur nom (`visites.py`, `surveillance.py`).
- Pas de champ langue sur l'utilisateur. App native : nom `Beevarium`, `strings.xml` et `Info.plist`.

## 2. Principes

1. Le francais reste la langue source et la langue par defaut ; aucune valeur stockee ne change.
   Les tags, statuts et references gardent leur valeur francaise en base (effets metier, registres,
   historique) : seule leur presentation est traduite.
2. Pas de dependance ni de build : un petit module maison, dans l'esprit du client vanilla.
3. Toute traduction manquante retombe sur le francais (jamais de cle brute ni d'ecran vide).
4. Les e2e existants (environ 200, en francais) restent valides sans reecriture.

## 3. Architecture proposee

- `js/noyau/i18n.js` : `t(texteFrancais, valeurs)` ; le texte francais sert de cle
  (`t("Enregistrer")`, `t("Ruche {id}", { id })`). Avantages : conversion mecanique des appels
  existants, code lisible, repli naturel sur le francais. Les dictionnaires anglais sont decoupes
  par module (`js/i18n/en/visite.js`, `en/atelier.js`...) pour que plusieurs agents traduisent en
  parallele sans conflit.
- `langue()` : choix explicite (Mon compte) garde en `localStorage`, sinon langue du navigateur ou
  du telephone (`navigator.languages` : `fr*` -> francais, sinon anglais). `document.documentElement.lang`
  suit le choix. Fonctionne dans la WebView Capacitor.
- `formatDate`, `formatNombre` : `Intl` avec la langue courante ; tris avec la meme locale.
- Donnees de reference et tags systeme : traduits a l'affichage via le dictionnaire (cle = libelle
  francais). Les references et tags crees par l'utilisateur restent tels qu'ils ont ete saisis.
- Messages du serveur : les messages frequents (connexion, limites Free, conflits, validation)
  traduits cote client par le meme dictionnaire (cle = `detail` francais) ; les autres restent en
  francais. A terme : codes d'erreur stables cote API (hors v1).
- Tests : Playwright force `locale: "fr-FR"` (sinon le navigateur de test, en anglais, basculerait
  l'application et casserait les e2e) ; une spec anglaise dediee (bascule auto, choix manuel, ecrans
  principaux sans texte francais residuel) ; `check_client_assets.sh` verifie que les cles des
  dictionnaires existent dans le code (pas de traduction orpheline).

## 4 bis. Registres hors de France (etude du 2026-12-23)

Decision : registres xlsx en francais pour l'instant ; obligations etrangeres etudiees.

- **Royaume-Uni** : les abeilles sont une espece productrice de denrees ; l'apiculteur doit tenir un
  registre des medicaments veterinaires (achat, administration, elimination, numero de lot) et le
  garder 5 ans apres l'administration, meme sans abeilles ; presentable a l'inspecteur, papier ou
  electronique (Veterinary Medicines Regulations ; gov.uk « Bee medicines availability in the UK »,
  fiche NBU « Veterinary Medicine Administration Record »). Enregistrement sur BeeBase volontaire.
  Opportunite : l'onglet Traitements couvre deja l'essentiel ; un export anglais au format de la
  fiche NBU suffirait.
- **Canada (Ontario)** : enregistrement obligatoire aupres du Provincial Apiarist (Bees Act,
  Reg. 57), renouvele chaque annee a partir de 50 colonies, sinon tous les 3 ans ; registres
  obligatoires dont la periode de presence de chaque rucher a chaque emplacement (couvert par les
  mouvements de colonies) ; panneau d'identification dans chaque rucher. Autres provinces non etudiees.
- **Etats-Unis** : pas de registre federal ; enregistrement des ruchers fixe par chaque Etat
  (obligatoire par exemple en Californie, Delaware, New York, Dakota du Nord, Washington, New Jersey ;
  a partir de 5 colonies en Oregon ; facultatif au Texas et dans le New Hampshire). Pas de registre
  de traitements federal identifie.
- Suite proposee (apres le lancement) : export anglais « Veterinary medicine record » (UK) et
  « Apiary locations » (Ontario), a partir des donnees existantes, sans nouvelle saisie.

## 4. Hors perimetre v1 (proposition)

- Registres xlsx (obligations francaises) : restent en francais.
- Version anglaise du site `beevarium.fr`, des CGU et des mentions legales : lot 3.
- E-mails en anglais : lot 3, avec un champ `langue` sur l'utilisateur (migration) ; l'app envoie
  la langue choisie.
- IA vocale : modele et lexique francais uniquement.

## 5. Vocabulaire apicole

Releve le 2026-12-23 sur des catalogues de vendeurs de materiel : Royaume-Uni Thorne
(thorne.co.uk) et Abelo (abelo.co.uk), Etats-Unis Mann Lake (mannlakeltd.com) ; Betterbee et
Dadant ont refuse la lecture automatique. Les termes US sont aussi ceux du Canada anglophone
(ruches Langstroth). Le vocabulaire differe entre UK et US pour une partie du materiel :
proposition d'un anglais de base americain et d'une surcouche `en-GB` limitee a ces termes,
choisie selon la langue du telephone (`en-GB` contre `en-US`/`en-CA`/autres).

| Francais | Base (US, Canada) | Surcouche UK | Source |
|---|---|---|---|
| rucher | apiary | apiary | les trois |
| ruche / colonie | hive / colony | hive / colony | les trois |
| corps | hive body (deep) | brood box | Mann Lake « Hive Bodies & Supers » ; Abelo kit « brood box » |
| hausse | super | super | Mann Lake, Abelo |
| cadre | frame | frame | les trois |
| cadre de couvain | brood frame | brood frame | usage courant (non vu en categorie) |
| partition | follower board | dummy board | Thorne « Dummy Boards » ; US non vu, terme d'usage |
| plancher | bottom board | floor | Mann Lake « Bottom Boards » ; Abelo kit « varroa floor » |
| plancher grillage | screened bottom board | open mesh floor | Mann Lake ; UK terme d'usage |
| couvre-cadre | inner cover | crown board | Mann Lake « Inner Covers » ; Abelo kit « crown board » |
| toit | outer cover | roof | Mann Lake « Outer Covers » ; Abelo « Roof » |
| grille a reine | queen excluder | queen excluder | les trois |
| nourrisseur | feeder | feeder | les trois |
| ruchette | nuc | nuc | Mann Lake « Nucs », Thorne « Nucleus Hives » |
| reducteur d'entree | entrance reducer | entrance reducer | Mann Lake ; Abelo kit |
| couvain / ponte | brood / eggs | brood / eggs | usage courant |
| cellules royales | queen cells | queen cells | usage courant |
| essaimage | swarming | swarming | Thorne, Mann Lake (« Swarm ») |
| traitement varroa | varroa treatment | varroa treatment | Abelo, Mann Lake |
| marquage de la reine | queen marking | queen marking | Thorne, Mann Lake |
| colonie morte / orpheline | dead colony / queenless | idem | usage courant |
| Atelier / Journal | Workshop / Log | idem | choix produit |

Formats Dadant, Langstroth, Warre : inchanges (le format UK courant, National, n'existe pas encore
dans les formats de l'application : a ajouter si des testeurs britanniques arrivent). Couleurs de
marquage : blue, white, yellow, red, green. Les termes « usage courant » restent a confirmer par
un apiculteur anglophone (testeur).

## 6. Decoupage en livraisons

- **L1 (une release)** : `i18n.js`, detection et choix de langue (Mon compte), dates et nombres,
  Playwright en `fr-FR`, spec anglaise ; ecrans terrain traduits : navigation, connexion, Accueil,
  Ruchers, fiche ruche, visite et file hors ligne.
- **L2 (une release, agents en parallele par module)** : Atelier, Journal, statistiques, recoltes,
  lots de miel, traitements, QR codes, Mon compte, administration ; references et tags systeme ;
  messages serveur frequents.
- **L3** : e-mails (champ `langue`, migration), CGU et mentions legales, site, fiches des stores.

## 7. Decisions (2026-12-23)

1. Lancement : application entiere en anglais (L1 + L2) ; L3 (e-mails, CGU, site, stores) apres.
2. Approche « texte francais comme cle » validee.
3. Registres xlsx en francais pour l'instant ; obligations UK, US et Canada etudiees (section 4 bis).
4. Glossaire etabli d'apres des catalogues de vendeurs (section 5) : base americaine (US, Canada)
   avec surcouche britannique automatique pour `en-GB` (valide le 2026-12-23).
