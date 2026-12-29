// Dictee vocale native (plugin Capacitor `Dictee`, TinyASR sur le telephone, A8) : aucun audio ne quitte l'appareil.
// Sur le web, ou sans le plugin, tout est inactif.
import { estNatif, plugins } from "./natif.js";
import { t } from "./noyau/i18n.js";

// Mots que la reconnaissance doit privilegier ; les noms des ruchers du compte s'y ajoutent (`ruchers`).
// Termes francais : non traduits, le modele embarque est francais.
const LEXIQUE_APICOLE = [
  "couvain", "hausse", "hausses", "miellée", "operculé", "reine vue", "ponte", "cadres", "cellules royales", "essaimage",
  "varroa", "loque", "frelon asiatique", "ruchette", "Dadant", "cire gaufrée", "nourrisseur", "grille à reine", "candi",
  "trou de vol", "plancher", "transvasement", "sucre glace", "Buckfast", "rucher",
];

const plugin = () => plugins().Dictee;

export async function dicteeDisponible() {
  if (!estNatif() || !plugin()) return false;
  try {
    return (await plugin().disponible())?.disponible === true;
  } catch {
    return false;
  }
}

// Messages lisibles selon le code d'erreur du plugin (erreur d'appel ou evenement `erreur`).
export function messageDictee(erreur) {
  const code = erreur?.code || erreur?.data?.code || "";
  if (code === "PERMISSION_REFUSEE") return t("Autorisez le micro dans les reglages du telephone pour dicter.");
  if (code === "MODELE_ABSENT") return t("Le modele de dictee est absent de l'application.");
  return t("La dictee a echoue.");
}

// Lance l'ecoute ; `surPartiel(texte)` recoit le texte en cours, `surSilence(muet)` signale un micro
// sans aucun son puis son retour, `surErreur(erreur)` les erreurs asynchrones.
// Renvoie `arreter()` qui rend le texte final.
export async function demarrerDictee({ surPartiel, surSilence, surErreur, ruchers = [] }) {
  const p = plugin();
  const ecouteurs = [
    await p.addListener("partiel", (e) => surPartiel?.(e?.texte || "")),
    await p.addListener("silence", (e) => surSilence?.(e?.muet === true)),
    await p.addListener("erreur", (e) => surErreur?.(e)),
  ];
  const retirer = () => ecouteurs.forEach((e) => e?.remove?.());
  try {
    await p.demarrer({ lexique: [...LEXIQUE_APICOLE, ...ruchers] });
  } catch (erreur) {
    retirer();
    throw erreur;
  }
  return async function arreter() {
    try {
      return ((await p.arreter())?.texte || "").trim();
    } finally {
      retirer();
    }
  };
}
