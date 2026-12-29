// Ecran de connexion : e-mail + mot de passe, code MFA, creation de compte.
import { inscriptionOuverte, inscrire, seConnecter, validerMfa } from "../noyau/session.js";
import { requete, traduireServeur } from "../noyau/http.js";
import { pagePublique, t } from "../noyau/i18n.js";
import { el, ouvrirPanneau } from "./ui.js";

function ouvrirOubli(emailSaisi) {
  const email = el("input", { id: "m-oubli-email", type: "email", autocomplete: "email", inputmode: "email", placeholder: t("Adresse e-mail"), "aria-label": t("Adresse e-mail"), value: emailSaisi });
  const envoyer = el("button", { id: "m-oubli-envoyer", type: "submit", class: "m-bouton" }, t("Envoyer le lien"));
  const etat = el("p", { id: "m-oubli-etat", class: "m-hint", role: "status" });
  const formulaire = el("form", { class: "m-formulaire", novalidate: true }, email, envoyer, etat);
  formulaire.addEventListener("submit", async (e) => {
    e.preventDefault();
    const adresse = email.value.trim();
    if (!adresse) {
      etat.textContent = t("Indiquez votre adresse e-mail.");
      return;
    }
    envoyer.disabled = true;
    etat.textContent = t("Envoi en cours...");
    try {
      const resultat = await requete("/auth/forgot-password", { method: "POST", body: { email: adresse } });
      etat.textContent = traduireServeur(resultat.message);
    } catch (erreur) {
      if (erreur.status === 422) etat.textContent = t("Adresse e-mail invalide.");
      else etat.textContent = (erreur.status && erreur.message) || t("Envoi impossible pour le moment. Reessayez.");
    } finally {
      envoyer.disabled = false;
    }
  });
  ouvrirPanneau({ titre: t("Mot de passe oublie"), contenu: formulaire });
}

export function champMotDePasse(id, autocomplete, libelle = t("Mot de passe")) {
  const saisie = el("input", { id, type: "password", autocomplete, required: true, "aria-label": libelle, placeholder: libelle });
  const oeil = el("button", { type: "button", class: "m-oeil", "aria-label": t("Afficher le mot de passe"), "aria-pressed": "false" }, t("Voir"));
  oeil.addEventListener("click", () => {
    const visible = saisie.type === "password";
    saisie.type = visible ? "text" : "password";
    oeil.textContent = visible ? t("Masquer") : t("Voir");
    oeil.setAttribute("aria-pressed", String(visible));
  });
  return el("span", { class: "m-champ-mdp" }, saisie, oeil);
}

// Lien direct vers la creation de compte (site, invitations) : `/app/#inscription`.
export const estLienInscription = (hash) => hash === "#inscription";

// `surConnecte(user)` est appele une fois la session ouverte ; `inscription` ouvre d'abord la creation de compte.
export function montrerConnexion(zone, surConnecte, { inscription = false } = {}) {
  const marque = el("img", { class: "m-logo", src: "./assets/logo-sans-texte.jpg", alt: "" });
  const message = el("p", { class: "m-hint", role: "alert" });
  let complete = false;
  const erreur = (e) => { message.textContent = e.message || t("Action impossible."); };

  function afficher(...contenu) {
    message.textContent = "";
    zone.replaceChildren(el("div", { class: "m-connexion-corps" }, marque, ...contenu, message));
  }

  async function soumettre(bouton, action) {
    bouton.disabled = true;
    message.textContent = "";
    try {
      const resultat = await action();
      if (resultat) surConnecte(resultat.user);
    } catch (e) {
      erreur(e);
    } finally {
      bouton.disabled = false;
    }
  }

  function etapeCode(mfaToken) {
    const code = el("input", { id: "m-code", inputmode: "numeric", autocomplete: "one-time-code", required: true, placeholder: t("Code a 6 chiffres"), "aria-label": t("Code de verification") });
    const valider = el("button", { id: "m-valider-code", type: "submit", class: "m-bouton" }, t("Valider"));
    const formulaire = el("form", { class: "m-formulaire" }, el("p", { class: "m-intro" }, t("Saisissez le code de votre application d'authentification.")), code, valider);
    formulaire.addEventListener("submit", (e) => {
      e.preventDefault();
      void soumettre(valider, () => validerMfa(mfaToken, code.value.trim()));
    });
    afficher(el("h1", { class: "m-grand-titre" }, t("Verification")), formulaire);
    code.focus();
  }

  function etapeConnexion() {
    const email = el("input", { id: "m-email", type: "email", autocomplete: "username", required: true, placeholder: t("Adresse e-mail"), "aria-label": t("Adresse e-mail") });
    const mdp = champMotDePasse("m-mdp", "current-password");
    const bouton = el("button", { id: "m-se-connecter", type: "submit", class: "m-bouton" }, t("Se connecter"));
    const formulaire = el("form", { class: "m-formulaire" }, email, mdp, bouton);
    formulaire.addEventListener("submit", (e) => {
      e.preventDefault();
      void soumettre(bouton, async () => {
        const reponse = await seConnecter(email.value.trim(), mdp.querySelector("input").value);
        if (reponse.mfaRequis) {
          etapeCode(reponse.mfaToken);
          return null;
        }
        return reponse;
      });
    });
    const creer = el("button", { type: "button", class: "m-bouton m-bouton-second" }, t("Creer un compte"));
    creer.addEventListener("click", etapeInscription);
    const oubli = el("button", { type: "button", class: "m-lien" }, t("Mot de passe oublie"));
    oubli.addEventListener("click", () => ouvrirOubli(email.value.trim()));
    afficher(el("h1", { class: "m-grand-titre" }, "Beevarium"), formulaire,
      el("div", { class: "m-liens" }, oubli),
      el("div", { class: "m-nouveau" }, complete ? texteComplet() : [el("p", { class: "m-intro" }, t("Pas encore de compte ?")), creer]));
  }

  const texteComplet = () => el("p", { class: "m-intro" }, t("La beta est complete : les inscriptions sont fermees."));

  function etapeInscription() {
    const prenom = el("input", { id: "m-prenom", autocomplete: "given-name", placeholder: t("Prenom"), "aria-label": t("Prenom") });
    const email = el("input", { id: "m-email-inscription", type: "email", autocomplete: "username", required: true, placeholder: t("Adresse e-mail"), "aria-label": t("Adresse e-mail") });
    const mdp = champMotDePasse("m-mdp-inscription", "new-password");
    mdp.querySelector("input").minLength = 12;
    mdp.querySelector("input").placeholder = t("Mot de passe (12 caracteres minimum)");
    const conditions = el("input", { id: "m-conditions", type: "checkbox", required: true });
    const etiquette = el("label", { class: "m-case" }, conditions,
      el("span", {}, t("J'accepte les "), el("a", { href: pagePublique("terms"), target: "_blank", rel: "noopener" }, t("conditions de la beta"))));
    const bouton = el("button", { id: "m-creer-compte", type: "submit", class: "m-bouton" }, t("Creer mon compte"));
    const formulaire = el("form", { class: "m-formulaire" }, prenom, email, mdp, etiquette, bouton);
    formulaire.addEventListener("submit", (e) => {
      e.preventDefault();
      const motDePasse = mdp.querySelector("input").value;
      if (motDePasse.length < 12) {
        message.textContent = t("Le mot de passe doit contenir au moins 12 caracteres.");
        return;
      }
      void soumettre(bouton, () => inscrire({ email: email.value.trim(), motDePasse, prenom: prenom.value.trim() }));
    });
    const retourLien = el("button", { type: "button", class: "m-lien" }, t("J'ai deja un compte"));
    retourLien.addEventListener("click", etapeConnexion);
    afficher(el("h1", { class: "m-grand-titre" }, t("Creer un compte")), formulaire, el("div", { class: "m-liens" }, retourLien));
  }

  if (inscription) etapeInscription();
  else etapeConnexion();
  void inscriptionOuverte().then((ouverte) => {
    if (ouverte) return;
    complete = true;
    // Sans redessiner la connexion : une saisie en cours est gardee.
    if (zone.querySelector("#m-creer-compte")) etapeConnexion();
    else zone.querySelector(".m-nouveau")?.replaceChildren(texteComplet());
  });
}
