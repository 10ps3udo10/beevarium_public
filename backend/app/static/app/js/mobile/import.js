// Import d'un tableur (Premium) : analyse, correspondance des colonnes, verification, import.
import { telecharger } from "../natif.js";
import { requete } from "../noyau/http.js";
import { enregistrerEcran, pousser, retour } from "./routeur.js";
import { boutonRetour, el, grandTitre, notice } from "./ui.js";
import { champ } from "./formulaires.js";

const MAX_OCTETS = 700 * 1024;
const CHAMPS = [["rucher", "Rucher"], ["identifiant", "Identifiant"], ["type_ruche", "Type de ruche"], ["format", "Format"], ["nombre_cadres", "Cadres"]];

export function ouvrirImport() {
  pousser("import");
}

async function telechargerModele() {
  const lignes = [
    "Rucher;Ruche;Type de ruche;Format;Cadres",
    "Les Tilleuls;R01;Production;Dadant;10",
    "Les Tilleuls;R02;Production;Dadant;10",
    "Coteau Sud;E01;Essaim;Ruchette;6",
  ];
  // BOM : Excel ouvre alors le fichier en UTF-8 avec les accents.
  await telecharger("beevarium-modele-import.csv", new Blob([`﻿${lignes.join("\r\n")}\r\n`], { type: "text/csv;charset=utf-8" }));
}

function enBase64(fichier) {
  return new Promise((resoudre, rejeter) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resoudre(String(lecteur.result).split(",", 2)[1] || "");
    lecteur.onerror = () => rejeter(new Error("lecture du fichier impossible"));
    lecteur.readAsDataURL(fichier);
  });
}

function rendreImport(conteneur) {
  let fichier = null;
  let lignes = [];
  const indice = el("p", { class: "m-hint", role: "alert" });
  const mapping = el("div", { class: "m-formulaire", id: "m-import-mapping", hidden: true });
  const resume = el("p", { class: "m-intro", id: "m-import-resume", role: "status" });
  const detail = el("div", { class: "m-liste", id: "m-import-lignes" });
  const importer = el("button", { type: "button", class: "m-bouton m-pleine", id: "m-import-valider", hidden: true }, "Importer");
  const choisir = el("input", { id: "m-import-fichier", type: "file", accept: ".csv,.xlsx,text/csv" });
  // Bouton en francais a la place du controle natif (« Choose File » selon la langue du navigateur).
  const nomChoisi = el("span", { class: "m-fichier-nom" }, "Aucun fichier choisi");
  const boutonFichier = el("label", { class: "m-bouton m-fichier" }, "Choisir un fichier", choisir);
  choisir.addEventListener("change", () => { nomChoisi.textContent = choisir.files[0]?.name || "Aucun fichier choisi"; });
  const modele = el("button", { type: "button", class: "m-lien", onclick: () => { void telechargerModele(); } }, "Telecharger le modele de tableur");

  const payload = () => lignes.map((l) => ({
    rucher: l.rucher || "", identifiant: l.identifiant || "", type_ruche: l.type_ruche || null,
    format_ruche: l.format_ruche || null, nombre_cadres: l.nombre_cadres || null,
  }));

  const afficherMapping = (colonnes, correspondance) => {
    const selects = CHAMPS.map(([cle, libelle]) => {
      const s = el("select", { id: `m-import-map-${cle}`, "data-field": cle },
        el("option", { value: "" }, "(aucune colonne)"), colonnes.filter(Boolean).map((c) => el("option", { value: c }, c)));
      s.value = correspondance[cle] || "";
      s.addEventListener("change", () => {
        const choix = {};
        for (const autre of mapping.querySelectorAll("select")) choix[autre.dataset.field] = autre.value || null;
        void analyser(choix);
      });
      return champ(libelle, s);
    });
    mapping.replaceChildren(el("p", { class: "m-intro" }, "Colonnes du fichier"), ...selects);
    mapping.hidden = false;
  };

  const afficherResultat = (res) => {
    lignes = res.lignes;
    const nouveaux = res.ruchers_a_creer.length ? ` Ruchers crees : ${res.ruchers_a_creer.join(", ")}.` : "";
    resume.textContent = res.nb_erreurs
      ? `${lignes.length} ligne(s), ${res.nb_erreurs} en erreur : corrige le fichier ou les colonnes, puis recommence.`
      : `${lignes.length} ruche(s) pretes a importer.${nouveaux}`;
    detail.replaceChildren(...lignes.map((l) => el("div", { class: "m-carte" },
      el("strong", {}, `Ligne ${l.numero} : ${l.rucher || "?"} / ${l.identifiant || "?"}`),
      l.erreurs.length ? el("p", { class: "m-hint" }, l.erreurs.join(" ; ")) : el("p", { class: "m-intro" }, `OK${l.rucher_existant ? "" : " (nouveau rucher)"}`))));
    importer.hidden = false;
    importer.disabled = res.nb_erreurs > 0;
    importer.textContent = `Importer ${lignes.length} ruche(s)`;
  };

  async function analyser(correspondance = null) {
    indice.textContent = "";
    try {
      const res = await requete("/import/ruches/analyse", { method: "POST", body: {
        nom_fichier: fichier.nom, contenu_base64: fichier.base64, ...(correspondance ? { correspondance } : {}) } });
      afficherMapping(res.colonnes, res.correspondance);
      afficherResultat(res);
    } catch (erreur) {
      mapping.hidden = true;
      importer.hidden = true;
      detail.replaceChildren();
      resume.textContent = "";
      indice.textContent = `Analyse impossible : ${erreur.message}`;
    }
  }

  choisir.addEventListener("change", async () => {
    const f = choisir.files?.[0];
    if (!f) return;
    if (f.size > MAX_OCTETS) {
      indice.textContent = "Fichier trop lourd (700 Ko au plus) : retire les colonnes inutiles ou decoupe le fichier.";
      return;
    }
    try {
      fichier = { nom: f.name, base64: await enBase64(f) };
    } catch (erreur) {
      indice.textContent = `Lecture impossible : ${erreur.message}`;
      return;
    }
    await analyser();
  });

  importer.addEventListener("click", async () => {
    importer.disabled = true;
    try {
      // Toujours reverifie avant de creer.
      const verif = await requete("/import/ruches/verifier", { method: "POST", body: { lignes: payload() } });
      if (verif.nb_erreurs) { afficherResultat(verif); return; }
      const res = await requete("/import/ruches", { method: "POST", body: { lignes: payload() } });
      retour();
      notice(`${res.ruches_creees} ruche(s) importee(s)${res.ruchers_crees ? `, ${res.ruchers_crees} rucher(s) cree(s)` : ""}.`);
    } catch (erreur) {
      indice.textContent = `Import impossible : ${erreur.message}`;
      importer.disabled = false;
    }
  });

  conteneur.append(boutonRetour(), grandTitre("Importer un tableur"),
    el("div", { class: "m-formulaire" },
      el("p", { class: "m-intro" }, "Fichier .xlsx ou .csv : une ligne par ruche (rucher, identifiant, type, format, cadres)."),
      modele, el("div", { class: "m-fichier-ligne" }, boutonFichier, nomChoisi), mapping, resume, detail, importer, indice));
}

enregistrerEcran("import", { rendre: rendreImport });
