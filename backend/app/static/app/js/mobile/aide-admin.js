// Panneaux du Profil : aide, retour testeur (POST /feedback), administration (/admin/*).
import { requete } from "../noyau/http.js";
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
  const retour = el("button", { type: "button", class: "m-ligne" }, "Envoyer un retour");
  retour.addEventListener("click", ouvrirRetour);
  ouvrirPanneau({
    titre: "Aide",
    contenu: el("div", { class: "m-liste" },
      el("p", { class: "m-intro" }, "Problemes frequents"),
      AIDE.map(([titre, texte]) => el("section", {}, el("h3", {}, titre), el("p", { class: "m-hint" }, texte))),
      el("p", { class: "m-intro" }, "Un autre souci ou une idee ?"), retour),
  });
}

export function ouvrirRetour() {
  const categorie = select("m-retour-categorie", [
    ["bug", "Probleme rencontre"], ["idee", "Idee d'amelioration"], ["question", "Question"], ["autre", "Autre"]]);
  const message = el("textarea", { id: "m-retour-message", minlength: "10", maxlength: "4000", rows: "7" });
  const contexte = el("input", { id: "m-retour-contexte", maxlength: "255", placeholder: "Ex. apres l'enregistrement d'une visite" });
  const indice = el("p", { class: "m-hint", role: "status" });
  const envoyer = el("button", { type: "submit", class: "m-bouton" }, "Envoyer");
  const formulaire = el("form", { class: "m-formulaire", novalidate: true },
    el("p", { class: "m-intro" }, "Decrivez ce qui vous a aide, bloque ou manque. N'indiquez ni mot de passe ni information sensible."),
    champ("Type de retour", categorie), champ("Votre message", message), champ("Contexte facultatif", contexte), envoyer, indice);
  const panneau = ouvrirPanneau({ titre: "Votre retour", contenu: formulaire });
  formulaire.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (message.value.trim().length < 10) { indice.textContent = "Le message doit contenir au moins 10 caracteres."; return; }
    envoyer.disabled = true;
    indice.textContent = "Envoi en cours...";
    try {
      await requete("/feedback", { method: "POST", body: {
        category: categorie.value, message: message.value.trim(), context: contexte.value.trim() || null } });
    } catch (erreur) {
      // Pas de statut HTTP : le reseau a echoue ; la saisie reste dans le formulaire.
      indice.textContent = erreur.status ? erreur.message : "Envoi impossible hors reseau. Votre texte est conserve.";
      envoyer.disabled = false;
      return;
    }
    panneau.fermer();
    notice("Merci, votre retour a bien ete envoye.");
  });
}

export function ouvrirAdministration() {
  const stats = el("p", { class: "m-intro" });
  const indice = el("p", { class: "m-hint", role: "status" });
  const liste = el("div", { class: "m-liste" });
  const tous = el("button", { type: "button", class: "m-ligne" }, "Tous");
  const atraiter = el("button", { type: "button", class: "m-ligne" }, "A traiter");
  ouvrirPanneau({ titre: "Administration", contenu: el("div", { class: "m-liste" }, stats, el("div", { class: "m-liste" }, atraiter, tous), liste, indice) });

  function ligne(item) {
    const boite = el("div", { class: "m-liste" });
    const note = el("input", { maxlength: "255", placeholder: "Note (facultative)", "aria-label": "Note" });
    const traiter = el("button", { type: "button", class: "m-bouton" }, "Traiter");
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
      stats.textContent = `${s.comptes} comptes, ${s.comptes_actifs_30j} actifs sur 30 jours, ${s.visites_30j} visites sur 30 jours.`;
      if (!retours.length) indice.textContent = toutes ? "Aucun retour." : "Aucun retour a traiter.";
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
