// Visites non envoyees (refusees par le serveur ou en conflit) : bandeau de l'Accueil et panneau de choix.
import { requete } from "../noyau/http.js";
import { abandonnerOperation, garderSaisieLocale, operationsBloquees, operationsDuCompte } from "../noyau/file-visites.js";
import { confirmer } from "./formulaires.js";
import { el, notice, ouvrirPanneau } from "./ui.js";

export const ZONE_FILE_BLOQUEE = "m-file-bloquee";
const RAISON_CONFLIT = "Modifiee sur le serveur depuis votre saisie";

async function nomRuche(rucheId) {
  try {
    return (await requete(`/ruches/${rucheId}`)).identifiant_personnalise || `Ruche ${rucheId}`;
  } catch {
    return `Ruche ${rucheId}`;
  }
}

function dateCourte(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

// Remplit la zone de l'Accueil : celle donnee (l'ecran se rend hors du document avant d'etre
// attache), sinon celle qui est a l'ecran ; sans effet s'il n'y en a pas.
export async function afficherFileBloquee(zoneDonnee = null) {
  const zone = zoneDonnee || document.getElementById(ZONE_FILE_BLOQUEE);
  if (!zone) return;
  const operations = await operationsBloquees();
  if (!zoneDonnee && !zone.isConnected) return;
  const attente = (await operationsDuCompte()).filter((o) => o.status !== "rejet" && o.status !== "conflict").length;
  if (!zoneDonnee && !zone.isConnected) return;
  const ligneAttente = attente ? [el("p", { class: "m-hint-doux", id: "m-file-attente" }, `${attente} visite${attente > 1 ? "s" : ""} en attente d'envoi`)] : [];
  const n = operations.length;
  zone.replaceChildren(...(n ? [el("button", { type: "button", class: "m-carte m-file-bloquee", onclick: () => ouvrirFile() },
    el("strong", {}, `${n} visite${n > 1 ? "s" : ""} non envoyee${n > 1 ? "s" : ""}`),
    el("span", {}, "Appuyez pour voir pourquoi et choisir quoi faire."))] : []), ...ligneAttente);
}

async function ligne(operation, rafraichir) {
  const payload = operation.payload || {};
  const conflit = operation.status === "conflict";
  const actions = [];
  if (conflit) {
    actions.push(el("button", {
      type: "button", class: "m-bouton m-pleine",
      onclick: async () => {
        if (await garderSaisieLocale(operation.operation_id)) {
          notice("Saisie gardee, elle sera envoyee.");
          // La synchronisation du client ecoute le retour du reseau.
          window.dispatchEvent(new Event("online"));
        }
        await rafraichir();
      },
    }, "Garder ma saisie"));
  }
  actions.push(el("button", {
    type: "button", class: "m-bouton m-pleine m-abandon",
    onclick: async () => {
      const ok = await confirmer({ titre: "Abandonner cette visite ?", texte: "La saisie sera supprimee de ce telephone.", libelle: "Abandonner", danger: true });
      if (!ok) return;
      await abandonnerOperation(operation.operation_id);
      await rafraichir();
    },
  }, "Abandonner cette visite"));
  return el("div", { class: "m-carte m-file-ligne" },
    el("strong", {}, await nomRuche(payload.ruche_id)),
    el("span", {}, dateCourte(payload.date_visite || operation.created_at)),
    el("span", { class: "m-file-raison" }, conflit ? RAISON_CONFLIT : (operation.rejet_message || "Refusee par le serveur")),
    payload.note_texte && el("span", { class: "m-file-note" }, `Votre note : ${payload.note_texte}`),
    conflit && operation.server_visit?.note_texte && el("span", { class: "m-file-note" }, `Note sur le serveur : ${operation.server_visit.note_texte}`),
    ...actions);
}

async function ouvrirFile() {
  const contenu = el("div", { class: "m-file-liste" });
  const panneau = ouvrirPanneau({ titre: "Visites non envoyees", contenu });
  const rafraichir = async () => {
    const operations = await operationsBloquees();
    await afficherFileBloquee();
    if (!operations.length) {
      panneau.fermer();
      return;
    }
    contenu.replaceChildren(...await Promise.all(operations.map((operation) => ligne(operation, rafraichir))));
  };
  await rafraichir();
}
