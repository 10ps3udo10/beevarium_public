// Fusionne les dictionnaires par domaine (domaines L1 et L2 deja listes : un agent n'a pas a modifier ce fichier).
import commun from "./commun.js";
import connexion from "./connexion.js";
import accueil from "./accueil.js";
import ruchers from "./ruchers.js";
import ficheRuche from "./fiche-ruche.js";
import visite from "./visite.js";
import file from "./file.js";
import atelier from "./atelier.js";
import journal from "./journal.js";
import statistiques from "./statistiques.js";
import recoltes from "./recoltes.js";
import lotsMiel from "./lots-miel.js";
import traitements from "./traitements.js";
import qrCodes from "./qr-codes.js";
import compte from "./compte.js";
import admin from "./admin.js";
import references from "./references.js";
import rappels from "./rappels.js";
import consommables from "./consommables.js";
import serveur from "./serveur.js";

export default {
  ...commun, ...connexion, ...accueil, ...ruchers, ...ficheRuche, ...visite, ...file, ...atelier, ...journal,
  ...statistiques, ...recoltes, ...lotsMiel, ...traitements, ...qrCodes, ...compte, ...admin, ...references, ...rappels, ...consommables, ...serveur,
};
