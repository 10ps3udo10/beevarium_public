// Verifie les dictionnaires js/i18n : modules valides, exportant un objet dont les cles sont des chaines non vides,
// et aucune cle traduite differemment dans deux dictionnaires d'une meme langue (la derniere fusionnee l'emporterait sans bruit).
// fr.js ne peut qu'ajouter des accents : meme texte que la cle une fois les diacritiques retires, memes {parametres}.
import { readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const racine = resolve(process.argv[2] || "backend/app/static/app/js/i18n");
const fichiers = (dossier) => readdirSync(dossier).flatMap((nom) => {
  const chemin = join(dossier, nom);
  return statSync(chemin).isDirectory() ? fichiers(chemin) : nom.endsWith(".js") ? [chemin] : [];
});

const sansAccents = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/œ/g, "oe").replace(/Œ/g, "Oe");
const parametres = (s) => (s.match(/\{\w+\}/g) || []).sort().join();

let erreurs = 0;
const vues = new Map(); // dossier + cle -> [fichier, valeur]
for (const fichier of fichiers(racine)) {
  try {
    const dict = (await import(pathToFileURL(fichier).href)).default;
    if (!dict || typeof dict !== "object" || Array.isArray(dict)) throw new Error("export par defaut : objet attendu");
    for (const [cle, valeur] of Object.entries(dict)) {
      if (!cle.trim() || typeof valeur !== "string" || !valeur.trim()) throw new Error(`entree invalide : "${cle}"`);
      const francais = fichier === join(racine, "fr.js");
      if (francais && (sansAccents(valeur) !== sansAccents(cle) || parametres(valeur) !== parametres(cle))) {
        throw new Error(`cle "${cle}" : seuls les accents peuvent changer ("${valeur}")`);
      }
      const id = `${francais ? fichier : join(fichier, "..")}\u0000${cle}`;
      const deja = vues.get(id);
      if (deja && deja[1] !== valeur) throw new Error(`cle "${cle}" deja traduite autrement dans ${deja[0]}`);
      if (!deja) vues.set(id, [fichier, valeur]);
    }
  } catch (erreur) {
    console.error(`  ECHEC ${fichier} : ${erreur.message}`);
    erreurs += 1;
  }
}
if (erreurs) process.exit(1);
console.log("  ok   dictionnaires i18n");
