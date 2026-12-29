// Import d'un tableur (Premium) : analyse, correspondance des colonnes, verification, import.
import { telecharger } from "../natif.js";
import { requete } from "../noyau/http.js";
import { enregistrerEcran, pousser, retour } from "./routeur.js";
import { boutonRetour, el, grandTitre, notice } from "./ui.js";
import { champ } from "./formulaires.js";
import { t } from "../noyau/i18n.js";

const MAX_OCTETS = 700 * 1024;
const CHAMPS = [["rucher", "Rucher"], ["identifiant", "Identifiant"], ["type_ruche", "Type de ruche"], ["format", "Format"], ["nombre_cadres", "Cadres"], ["annee_reine", "Annee de la reine"]];

export function ouvrirImport() {
  pousser("import");
}

async function telechargerModele() {
  const annee = new Date().getFullYear();
  const lignes = [
    "Rucher;Ruche;Type de ruche;Format;Cadres;Année de la reine",
    `Les Tilleuls;R01;Production;Dadant;10;${annee - 1}`,
    `Les Tilleuls;R02;Production;Dadant;10;${annee}`,
    "Coteau Sud;E01;Essaim;Ruchette;6;",
  ];
  // BOM : Excel ouvre alors le fichier en UTF-8 avec les accents.
  await telecharger("beevarium-modele-import.csv", new Blob([`﻿${lignes.join("\r\n")}\r\n`], { type: "text/csv;charset=utf-8" }));
}

function enBase64(fichier) {
  return new Promise((resoudre, rejeter) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resoudre(String(lecteur.result).split(",", 2)[1] || "");
    lecteur.onerror = () => rejeter(new Error(t("lecture du fichier impossible")));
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
  const importer = el("button", { type: "button", class: "m-bouton m-pleine", id: "m-import-valider", hidden: true }, t("Importer"));
  const choisir = el("input", { id: "m-import-fichier", type: "file", accept: ".csv,.xlsx,text/csv" });
  // Bouton traduit a la place du controle natif (« Choose File » selon la langue du navigateur).
  const nomChoisi = el("span", { class: "m-fichier-nom" }, t("Aucun fichier choisi"));
  const boutonFichier = el("label", { class: "m-bouton m-fichier" }, t("Choisir un fichier"), choisir);
  choisir.addEventListener("change", () => { nomChoisi.textContent = choisir.files[0]?.name || t("Aucun fichier choisi"); });
  const modele = el("button", { type: "button", class: "m-lien", onclick: () => { void telechargerModele(); } }, t("Telecharger le modele de tableur"));

  const payload = () => lignes.map((l) => ({
    rucher: l.rucher || "", identifiant: l.identifiant || "", type_ruche: l.type_ruche || null,
    format_ruche: l.format_ruche || null, nombre_cadres: l.nombre_cadres || null, annee_reine: l.annee_reine || null,
  }));

  const afficherMapping = (colonnes, correspondance) => {
    const selects = CHAMPS.map(([cle, libelle]) => {
      const s = el("select", { id: `m-import-map-${cle}`, "data-field": cle },
        el("option", { value: "" }, t("(aucune colonne)")), colonnes.filter(Boolean).map((c) => el("option", { value: c }, c)));
      s.value = correspondance[cle] || "";
      s.addEventListener("change", () => {
        const choix = {};
        for (const autre of mapping.querySelectorAll("select")) choix[autre.dataset.field] = autre.value || null;
        void analyser(choix);
      });
      return champ(t(libelle), s);
    });
    mapping.replaceChildren(el("p", { class: "m-intro" }, t("Colonnes du fichier")), ...selects);
    mapping.hidden = false;
  };

  const afficherResultat = (res) => {
    lignes = res.lignes;
    const nouveaux = res.ruchers_a_creer.length ? ` ${t("Ruchers crees : {liste}.", { liste: res.ruchers_a_creer.join(", ") })}` : "";
    resume.textContent = res.nb_erreurs
      ? t("{n} ligne(s), {erreurs} en erreur : corrige le fichier ou les colonnes, puis recommence.", { n: lignes.length, erreurs: res.nb_erreurs })
      : `${t("{n} ruche(s) pretes a importer.", { n: lignes.length })}${nouveaux}`;
    detail.replaceChildren(...lignes.map((l) => el("div", { class: "m-carte" },
      el("strong", {}, t("Ligne {n} : {rucher} / {identifiant}", { n: l.numero, rucher: l.rucher || "?", identifiant: l.identifiant || "?" })),
      l.erreurs.length ? el("p", { class: "m-hint" }, l.erreurs.join(" ; ")) : el("p", { class: "m-intro" }, `${t("OK")}${l.rucher_existant ? "" : ` (${t("nouveau rucher")})`}`))));
    importer.hidden = false;
    importer.disabled = res.nb_erreurs > 0;
    importer.textContent = t("Importer {n} ruche(s)", { n: lignes.length });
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
      indice.textContent = t("Analyse impossible : {message}", { message: erreur.message });
    }
  }

  choisir.addEventListener("change", async () => {
    const f = choisir.files?.[0];
    if (!f) return;
    if (f.size > MAX_OCTETS) {
      indice.textContent = t("Fichier trop lourd (700 Ko au plus) : retire les colonnes inutiles ou decoupe le fichier.");
      return;
    }
    try {
      fichier = { nom: f.name, base64: await enBase64(f) };
    } catch (erreur) {
      indice.textContent = t("Lecture impossible : {message}", { message: erreur.message });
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
      notice(`${t("{n} ruche(s) importee(s)", { n: res.ruches_creees })}${res.ruchers_crees ? `, ${t("{n} rucher(s) cree(s)", { n: res.ruchers_crees })}` : ""}.`);
    } catch (erreur) {
      indice.textContent = t("Import impossible : {message}", { message: erreur.message });
      importer.disabled = false;
    }
  });

  conteneur.append(boutonRetour(), grandTitre(t("Importer un tableur")),
    el("div", { class: "m-formulaire" },
      el("p", { class: "m-intro" }, t("Fichier .xlsx ou .csv : une ligne par ruche (rucher, identifiant, type, format, cadres, annee de la reine).")),
      modele, el("div", { class: "m-fichier-ligne" }, boutonFichier, nomChoisi), mapping, resume, detail, importer, indice));
}

enregistrerEcran("import", { rendre: rendreImport });
