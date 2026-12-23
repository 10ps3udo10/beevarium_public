// Panneaux du Profil : aide, retour testeur (POST /feedback), administration (/admin/*).
import { requete } from "../noyau/http.js";
import { t } from "../noyau/i18n.js";
import { champ, select } from "./formulaires.js";
import { el, notice, ouvrirPanneau } from "./ui.js";

const AIDE = [
  ["1. Mes actions echouent ou je suis renvoye a la connexion",
    "La session a expire. Reconnecte-toi : les visites saisies hors ligne restent en attente sur le telephone et partent a la reconnexion."],
  ["2. Une visite faite hors ligne n'apparait pas",
    "Ouvre Nouvelle visite : la ligne d'etat indique combien de visites attendent. Elles se synchronisent seules au retour du reseau. Si la visite a ete modifiee ailleurs entre-temps, l'application te demande quelle version garder."],
  ["3. Le stock de l'Atelier ne correspond pas",
    "Le stock additionne le materiel range (saisi) et le materiel en service (calcule depuis les ruches). Verifie le format de chaque ruche (Dadant, Ruchette...) : sans format, son materiel est classe en non renseigne."],
];

export function ouvrirAide() {
  const retour = el("button", { type: "button", class: "m-ligne" }, t("Envoyer un retour"));
  retour.addEventListener("click", ouvrirRetour);
  ouvrirPanneau({
    titre: t("Aide"),
    contenu: el("div", { class: "m-liste" },
      el("p", { class: "m-intro" }, t("Problemes frequents")),
      AIDE.map(([titre, texte]) => el("section", {}, el("h3", {}, t(titre)), el("p", { class: "m-hint" }, t(texte)))),
      el("p", { class: "m-intro" }, t("Un autre souci ou une idee ?")), retour),
  });
}

export function ouvrirRetour() {
  const categorie = select("m-retour-categorie", [
    ["bug", t("Probleme rencontre")], ["idee", t("Idee d'amelioration")], ["question", t("Question")], ["autre", t("Autre")]]);
  const message = el("textarea", { id: "m-retour-message", minlength: "10", maxlength: "4000", rows: "7" });
  const contexte = el("input", { id: "m-retour-contexte", maxlength: "255", placeholder: t("Ex. apres l'enregistrement d'une visite") });
  const indice = el("p", { class: "m-hint", role: "status" });
  const envoyer = el("button", { type: "submit", class: "m-bouton" }, t("Envoyer"));
  const formulaire = el("form", { class: "m-formulaire", novalidate: true },
    el("p", { class: "m-intro" }, t("Decrivez ce qui vous a aide, bloque ou manque. N'indiquez ni mot de passe ni information sensible.")),
    champ(t("Type de retour"), categorie), champ(t("Votre message"), message), champ(t("Contexte facultatif"), contexte), envoyer, indice);
  const panneau = ouvrirPanneau({ titre: t("Votre retour"), contenu: formulaire });
  formulaire.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (message.value.trim().length < 10) { indice.textContent = t("Le message doit contenir au moins 10 caracteres."); return; }
    envoyer.disabled = true;
    indice.textContent = t("Envoi en cours...");
    try {
      await requete("/feedback", { method: "POST", body: {
        category: categorie.value, message: message.value.trim(), context: contexte.value.trim() || null } });
    } catch (erreur) {
      // Pas de statut HTTP : le reseau a echoue ; la saisie reste dans le formulaire.
      indice.textContent = erreur.status ? erreur.message : t("Envoi impossible hors reseau. Votre texte est conserve.");
      envoyer.disabled = false;
      return;
    }
    panneau.fermer();
    notice(t("Merci, votre retour a bien ete envoye."));
  });
}

export function ouvrirAdministration() {
  const stats = el("p", { class: "m-intro" });
  const indice = el("p", { class: "m-hint", role: "status" });
  const liste = el("div", { class: "m-liste" });
  const tous = el("button", { type: "button", class: "m-ligne" }, t("Tous"));
  const atraiter = el("button", { type: "button", class: "m-ligne" }, t("A traiter"));
  ouvrirPanneau({ titre: t("Administration"), contenu: el("div", { class: "m-liste" }, stats, el("div", { class: "m-liste" }, atraiter, tous), liste, indice) });

  function ligne(item) {
    const boite = el("div", { class: "m-liste" });
    const note = el("input", { maxlength: "255", placeholder: t("Note (facultative)"), "aria-label": t("Note") });
    const traiter = el("button", { type: "button", class: "m-bouton" }, t("Traiter"));
    traiter.addEventListener("click", async () => {
      traiter.disabled = true;
      try {
        await requete(`/admin/feedback/${item.id}/traiter`, { method: "POST", body: { note: note.value.trim() || null } });
        boite.remove();
      } catch (erreur) {
        traiter.disabled = false;
        indice.textContent = erreur.message;
      }
    });
    boite.append(el("p", {}, `[${item.category}] ${item.email} (${item.created_at.slice(0, 10)}) : ${item.message}`), note, traiter);
    return boite;
  }

  async function charger(toutes) {
    indice.textContent = "";
    liste.replaceChildren();
    try {
      const [s, retours] = await Promise.all([requete("/admin/stats"), requete(`/admin/feedback?tous=${toutes}`)]);
      stats.textContent = t("{comptes} comptes, {actifs} actifs sur 30 jours, {visites} visites sur 30 jours.", { comptes: s.comptes, actifs: s.comptes_actifs_30j, visites: s.visites_30j });
      if (!retours.length) indice.textContent = toutes ? t("Aucun retour.") : t("Aucun retour a traiter.");
      retours.forEach((item) => liste.append(ligne(item)));
    } catch (erreur) {
      stats.textContent = "";
      indice.textContent = erreur.message;
    }
  }
  tous.addEventListener("click", () => charger(true));
  atraiter.addEventListener("click", () => charger(false));
  void charger(false);
}
