// Panneau Profil : compte, aide, administration, deconnexion.
import { telecharger } from "../natif.js";
import { requete } from "../noyau/http.js";
import { messageAbandonFile, operationsDuCompte } from "../noyau/file-visites.js";
import { seDeconnecter } from "../noyau/session.js";
import { ouvrirAdministration, ouvrirAide } from "./aide-admin.js";
import { ouvrirCompte } from "./compte.js";
import { terminerTournee } from "./tournee.js";
import { el, notice, ouvrirPanneau } from "./ui.js";

// Memes routes que Profil > Mes donnees du web : export JSON et suppression du compte.
function ouvrirMesDonnees(surDeconnexion) {
  const aide = el("p", { class: "m-hint", role: "status" });
  const exporter = el("button", { type: "button", class: "m-bouton" }, "Exporter mes donnees");
  const mdp = el("input", { type: "password", autocomplete: "current-password", "aria-label": "Mot de passe", placeholder: "Mot de passe" });
  const supprimer = el("button", { type: "submit", class: "m-bouton m-bouton-alerte" }, "Supprimer mon compte");
  const formulaire = el("form", { class: "m-formulaire m-danger" },
    el("p", { class: "m-intro" }, "Suppression definitive du compte et de toutes ses donnees. Saisissez votre mot de passe pour confirmer."),
    el("p", { class: "m-hint-doux" }, "Votre registre d'elevage (traitements, mouvements) sera aussi efface. La reglementation demande de le conserver 5 ans : gardez une copie (Mes donnees > exporter)."),
    mdp, supprimer);
  const panneau = ouvrirPanneau({
    titre: "Mes donnees",
    contenu: el("div", { class: "m-liste" },
      el("p", { class: "m-intro" }, "Recuperez toutes les donnees de votre compte dans un fichier JSON."), exporter, formulaire, aide),
  });
  exporter.addEventListener("click", async () => {
    exporter.disabled = true;
    try {
      const data = await requete("/users/me/export");
      await telecharger(`beevarium-export-${new Date().toISOString().slice(0, 10)}.json`,
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      aide.textContent = "";
      notice("Export des donnees telecharge.");
    } catch (erreur) {
      aide.textContent = `Export impossible : ${erreur.message}`;
    } finally {
      exporter.disabled = false;
    }
  });
  formulaire.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!window.confirm("Supprimer definitivement le compte et toutes ses donnees ? Cette action est irreversible.")) return;
    supprimer.disabled = true;
    try {
      await requete("/users/me", { method: "DELETE", body: { password: mdp.value } });
    } catch (erreur) {
      aide.textContent = erreur.status === 403 ? "Mot de passe incorrect." : `Suppression impossible : ${erreur.message}`;
      supprimer.disabled = false;
      return;
    }
    panneau.fermer();
    terminerTournee();
    await seDeconnecter({ revoquer: false });
    surDeconnexion();
  });
}

// `surDeconnexion()` : l'application revient a l'ecran de connexion.
export function ouvrirProfil(user, surDeconnexion) {
  const aide = el("button", { type: "button", class: "m-ligne" }, "Aide");
  const compte = el("button", { type: "button", class: "m-ligne" }, "Mon compte");
  const donnees = el("button", { type: "button", class: "m-ligne" }, "Mes donnees");
  const admin = user?.is_admin ? el("button", { type: "button", class: "m-ligne" }, "Administration") : null;
  const sortir = el("button", { type: "button", class: "m-ligne m-ligne-alerte" }, "Se deconnecter");
  const lien = (href, texte) => el("a", { class: "m-ligne", href, target: "_blank", rel: "noopener" }, texte);
  const infos = el("section", { class: "m-liste", "aria-label": "Informations" }, el("h2", { class: "m-intro" }, "Informations"),
    lien("./legal.html", "Mentions legales"), lien("./privacy.html", "Confidentialite"),
    lien("./terms.html", "Conditions d'utilisation"), lien("./accessibility.html", "Accessibilite"));
  const rejets = el("p", { class: "m-hint", role: "status", hidden: true });
  const panneau = ouvrirPanneau({
    titre: "Profil",
    contenu: el("div", { class: "m-liste" }, el("p", { class: "m-intro" }, user?.email || ""), rejets, compte, aide, donnees, admin, sortir, infos),
  });
  // Visites refusees par le serveur (ruche supprimee, saisie invalide) : gardees sur le telephone, signalees ici.
  void operationsDuCompte().then((operations) => {
    const n = operations.filter((operation) => operation.status === "rejet").length;
    rejets.textContent = n ? `${n} visite${n > 1 ? "s" : ""} refusee${n > 1 ? "s" : ""} par le serveur, gardee${n > 1 ? "s" : ""} sur ce telephone.` : "";
    rejets.hidden = !n;
  });
  compte.addEventListener("click", () => ouvrirCompte(user, (maj) => Object.assign(user, maj)));
  aide.addEventListener("click", ouvrirAide);
  donnees.addEventListener("click", () => ouvrirMesDonnees(() => { surDeconnexion(); }));
  admin?.addEventListener("click", ouvrirAdministration);
  sortir.addEventListener("click", async () => {
    const avertissement = await messageAbandonFile();
    if (avertissement && !window.confirm(avertissement)) return;
    panneau.fermer();
    terminerTournee();
    await seDeconnecter();
    surDeconnexion();
  });
}
