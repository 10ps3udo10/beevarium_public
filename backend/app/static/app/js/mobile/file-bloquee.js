// Visites non envoyees (refusees par le serveur ou en conflit) : bandeau de l'Accueil et panneau de choix.
import { requete } from "../noyau/http.js";
import { abandonnerOperation, garderSaisieLocale, operationsBloquees, operationsDuCompte } from "../noyau/file-visites.js";
import { confirmer } from "./formulaires.js";
import { el, notice, ouvrirPanneau } from "./ui.js";
import { formatDate, t } from "../noyau/i18n.js";

export const ZONE_FILE_BLOQUEE = "m-file-bloquee";

async function nomRuche(rucheId) {
  try {
    return (await requete(`/ruches/${rucheId}`)).identifiant_personnalise || t("Ruche {id}", { id: rucheId });
  } catch {
    return t("Ruche {id}", { id: rucheId });
  }
}

function dateCourte(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : formatDate(date, { day: "numeric", month: "long", year: "numeric" });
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
  const ligneAttente = attente ? [el("p", { class: "m-hint-doux", id: "m-file-attente" }, attente > 1 ? t("{n} visites en attente d'envoi", { n: attente }) : t("{n} visite en attente d'envoi", { n: attente }))] : [];
  const n = operations.length;
  zone.replaceChildren(...(n ? [el("button", { type: "button", class: "m-carte m-file-bloquee", onclick: () => ouvrirFile() },
    el("strong", {}, n > 1 ? t("{n} visites non envoyees", { n }) : t("{n} visite non envoyee", { n })),
    el("span", {}, t("Appuyez pour voir pourquoi et choisir quoi faire.")))] : []), ...ligneAttente);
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
          notice(t("Saisie gardee, elle sera envoyee."));
          // La synchronisation du client ecoute le retour du reseau.
          window.dispatchEvent(new Event("online"));
        }
        await rafraichir();
      },
    }, t("Garder ma saisie")));
  }
  actions.push(el("button", {
    type: "button", class: "m-bouton m-pleine m-abandon",
    onclick: async () => {
      const ok = await confirmer({ titre: t("Abandonner cette visite ?"), texte: t("La saisie sera supprimee de ce telephone."), libelle: t("Abandonner"), danger: true });
      if (!ok) return;
      await abandonnerOperation(operation.operation_id);
      await rafraichir();
    },
  }, t("Abandonner cette visite")));
  return el("div", { class: "m-carte m-file-ligne" },
    el("strong", {}, await nomRuche(payload.ruche_id)),
    el("span", {}, dateCourte(payload.date_visite || operation.created_at)),
    el("span", { class: "m-file-raison" }, conflit ? t("Modifiee sur le serveur depuis votre saisie") : (operation.rejet_message ? t(operation.rejet_message) : t("Refusee par le serveur"))),
    payload.note_texte && el("span", { class: "m-file-note" }, t("Votre note : {note}", { note: payload.note_texte })),
    conflit && operation.server_visit?.note_texte && el("span", { class: "m-file-note" }, t("Note sur le serveur : {note}", { note: operation.server_visit.note_texte })),
    ...actions);
}

async function ouvrirFile() {
  const contenu = el("div", { class: "m-file-liste" });
  const panneau = ouvrirPanneau({ titre: t("Visites non envoyees"), contenu });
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
