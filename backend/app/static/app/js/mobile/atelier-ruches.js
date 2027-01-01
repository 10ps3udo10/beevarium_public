// Ruches de l'Atelier : liste dans l'ecran Atelier et ajout d'une ruche (neuve ou prise sur le stock).
import { maxCadres } from "./creation.js";
import { requete } from "../noyau/http.js";
import { FORMAT_LABELS } from "../state.js";
import { champ, formulairePage, proposerNouveauMateriel, select } from "./formulaires.js";
import { enregistrerEcran, pousser } from "./routeur.js";
import { el, notice } from "./ui.js";
import { t } from "../noyau/i18n.js";

const formats = () => [["", t("Non renseigne")], ...["dadant", "langstroth", "warre", "ruchette", "nucleus", "autre"].map((f) => [f, t(FORMAT_LABELS[f] || f)])];
const ELEMENTS = [
  ["corps", "Corps", true], ["toit", "Toit", true], ["plancher", "Plancher", true],
  ["partition", "Partition", false], ["grille", "Grille a reine", false], ["nourrisseur", "Nourrisseur", false],
];

export async function sectionRuchesAtelier() {
  const ruches = await requete("/ruches?atelier_only=true");
  return el("section", { class: "m-formulaire" },
    el("h2", { class: "m-panneau-titre" }, t("Ruches a l'atelier")),
    ruches.length
      ? el("div", { class: "m-liste" }, ruches.map((r) => el("button", {
        type: "button", class: "m-ruche-ligne", onclick: () => pousser("fiche-ruche", { rucheId: r.id }),
      }, el("strong", {}, r.identifiant_personnalise), el("span", {}, r.format_ruche ? t(FORMAT_LABELS[r.format_ruche] || r.format_ruche) : t("Format non renseigne")))))
      : el("p", { class: "m-intro" }, t("Aucune ruche a l'atelier.")),
    el("button", { type: "button", class: "m-bouton m-pleine", onclick: () => pousser("ajouter-ruche-atelier") }, t("Ajouter une ruche a l'atelier")));
}

async function rendreAjouterRucheAtelier(conteneur) {
  const statuts = await requete("/references/statut-ruche");
  const statutActif = statuts.find((s) => s.libelle.toLowerCase() === "active")?.id || null;
  const identifiant = el("input", { id: "m-atelier-ruche-identifiant", type: "text", maxlength: "100", autocomplete: "off" });
  const format = select("m-atelier-ruche-format", formats());
  const cadres = el("input", { id: "m-atelier-ruche-cadres", type: "number", min: "0", max: "20", step: "1", inputmode: "numeric" });
  const origine = select("m-atelier-ruche-origine", [["achat", t("Nouveau materiel")], ["stock", t("Stock atelier (elements coches + cadres)")]]);
  const coches = ELEMENTS.map(([cle, libelle, defaut]) => {
    const boite = el("input", { type: "checkbox", id: `m-atelier-ruche-${cle}`, checked: defaut });
    return [cle, boite, el("label", { class: "m-champ" }, boite, el("span", {}, t(libelle)))];
  });
  const form = formulairePage(conteneur, t("Ruche a l'atelier"), [
    champ(t("Identifiant"), identifiant), champ(t("Format"), format), champ(t("Cadres"), cadres),
    el("fieldset", { class: "m-formulaire" }, el("legend", {}, t("Elements")), coches.map((c) => c[2])), champ(t("Origine"), origine),
  ], t("Ajouter la ruche"), async () => {
    if (!identifiant.value.trim()) throw new Error(t("l'identifiant est obligatoire."));
    const nombre = cadres.value.trim() === "" ? null : Number(cadres.value);
    if (nombre !== null && (!Number.isInteger(nombre) || nombre < 0 || nombre > maxCadres(format.value))) throw new Error(t("le nombre de cadres doit etre un entier de 0 a {max}.", { max: maxCadres(format.value) }));
    const present = (cle) => coches.find((c) => c[0] === cle)[1].checked;
    const body = {
      identifiant_personnalise: identifiant.value.trim(), rucher_id: null, is_at_atelier: true, ref_statut_ruche_id: statutActif,
      format_ruche: format.value || null, nombre_cadres: nombre,
      has_corps: present("corps"), has_toit: present("toit"), has_plancher: present("plancher"),
      has_partition: present("partition"), has_grille_a_reine: present("grille"), has_nourrisseur: present("nourrisseur"),
      origine_materiel: origine.value,
    };
    if (origine.value === "stock") {
      body.elements_stock = coches.filter((c) => c[1].checked).map((c) => c[0]);
      if (nombre !== 0) body.elements_stock.push("cadres");
    }
    try {
      await requete("/ruches", { method: "POST", body });
    } catch (erreur) {
      proposerNouveauMateriel(form, origine, erreur);
      throw erreur;
    }
    notice(t("Ruche ajoutee a l'atelier."));
  });
}

enregistrerEcran("ajouter-ruche-atelier", { rendre: rendreAjouterRucheAtelier });
