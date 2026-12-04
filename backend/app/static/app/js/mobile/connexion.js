// Ecran de connexion : e-mail + mot de passe, code MFA, creation de compte.
import { inscrire, seConnecter, validerMfa } from "../noyau/session.js";
import { requete } from "../noyau/http.js";
import { el, ouvrirPanneau } from "./ui.js";

function ouvrirOubli(emailSaisi) {
  const email = el("input", { id: "m-oubli-email", type: "email", autocomplete: "email", inputmode: "email", placeholder: "Adresse e-mail", "aria-label": "Adresse e-mail", value: emailSaisi });
  const envoyer = el("button", { id: "m-oubli-envoyer", type: "submit", class: "m-bouton" }, "Envoyer le lien");
  const etat = el("p", { id: "m-oubli-etat", class: "m-hint", role: "status" });
  const formulaire = el("form", { class: "m-formulaire", novalidate: true }, email, envoyer, etat);
  formulaire.addEventListener("submit", async (e) => {
    e.preventDefault();
    const adresse = email.value.trim();
    if (!adresse) {
      etat.textContent = "Indiquez votre adresse e-mail.";
      return;
    }
    envoyer.disabled = true;
    etat.textContent = "Envoi en cours...";
    try {
      const resultat = await requete("/auth/forgot-password", { method: "POST", body: { email: adresse } });
      etat.textContent = resultat.message;
    } catch (erreur) {
      if (erreur.status === 422) etat.textContent = "Adresse e-mail invalide.";
      else etat.textContent = (erreur.status && erreur.message) || "Envoi impossible pour le moment. Reessayez.";
    } finally {
      envoyer.disabled = false;
    }
  });
  ouvrirPanneau({ titre: "Mot de passe oublie", contenu: formulaire });
}

function champMotDePasse(id, autocomplete) {
  const saisie = el("input", { id, type: "password", autocomplete, required: true, "aria-label": "Mot de passe", placeholder: "Mot de passe" });
  const oeil = el("button", { type: "button", class: "m-oeil", "aria-label": "Afficher le mot de passe", "aria-pressed": "false" }, "Voir");
  oeil.addEventListener("click", () => {
    const visible = saisie.type === "password";
    saisie.type = visible ? "text" : "password";
    oeil.textContent = visible ? "Masquer" : "Voir";
    oeil.setAttribute("aria-pressed", String(visible));
  });
  return el("span", { class: "m-champ-mdp" }, saisie, oeil);
}

// `surConnecte(user)` est appele une fois la session ouverte.
export function montrerConnexion(zone, surConnecte) {
  const marque = el("img", { class: "m-logo", src: "./assets/logo-sans-texte.jpg", alt: "" });
  const message = el("p", { class: "m-hint", role: "alert" });
  const erreur = (e) => { message.textContent = e.message || "Action impossible."; };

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
    const code = el("input", { id: "m-code", inputmode: "numeric", autocomplete: "one-time-code", required: true, placeholder: "Code a 6 chiffres", "aria-label": "Code de verification" });
    const valider = el("button", { id: "m-valider-code", type: "submit", class: "m-bouton" }, "Valider");
    const formulaire = el("form", { class: "m-formulaire" }, el("p", { class: "m-intro" }, "Saisissez le code de votre application d'authentification."), code, valider);
    formulaire.addEventListener("submit", (e) => {
      e.preventDefault();
      void soumettre(valider, () => validerMfa(mfaToken, code.value.trim()));
    });
    afficher(el("h1", { class: "m-grand-titre" }, "Verification"), formulaire);
    code.focus();
  }

  function etapeConnexion() {
    const email = el("input", { id: "m-email", type: "email", autocomplete: "username", required: true, placeholder: "Adresse e-mail", "aria-label": "Adresse e-mail" });
    const mdp = champMotDePasse("m-mdp", "current-password");
    const bouton = el("button", { id: "m-se-connecter", type: "submit", class: "m-bouton" }, "Se connecter");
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
    const creer = el("button", { type: "button", class: "m-lien" }, "Creer un compte");
    creer.addEventListener("click", etapeInscription);
    const oubli = el("button", { type: "button", class: "m-lien" }, "Mot de passe oublie");
    oubli.addEventListener("click", () => ouvrirOubli(email.value.trim()));
    afficher(el("h1", { class: "m-grand-titre" }, "Beevarium"), formulaire,
      el("div", { class: "m-liens" }, creer, oubli));
  }

  function etapeInscription() {
    const prenom = el("input", { id: "m-prenom", autocomplete: "given-name", placeholder: "Prenom", "aria-label": "Prenom" });
    const email = el("input", { id: "m-email-inscription", type: "email", autocomplete: "username", required: true, placeholder: "Adresse e-mail", "aria-label": "Adresse e-mail" });
    const mdp = champMotDePasse("m-mdp-inscription", "new-password");
    mdp.querySelector("input").minLength = 12;
    mdp.querySelector("input").placeholder = "Mot de passe (12 caracteres minimum)";
    const conditions = el("input", { id: "m-conditions", type: "checkbox", required: true });
    const etiquette = el("label", { class: "m-case" }, conditions,
      el("span", {}, "J'accepte les ", el("a", { href: "./terms.html", target: "_blank", rel: "noopener" }, "conditions de la beta")));
    const bouton = el("button", { id: "m-creer-compte", type: "submit", class: "m-bouton" }, "Creer mon compte");
    const formulaire = el("form", { class: "m-formulaire" }, prenom, email, mdp, etiquette, bouton);
    formulaire.addEventListener("submit", (e) => {
      e.preventDefault();
      const motDePasse = mdp.querySelector("input").value;
      if (motDePasse.length < 12) {
        message.textContent = "Le mot de passe doit contenir au moins 12 caracteres.";
        return;
      }
      void soumettre(bouton, () => inscrire({ email: email.value.trim(), motDePasse, prenom: prenom.value.trim() }));
    });
    const retourLien = el("button", { type: "button", class: "m-lien" }, "J'ai deja un compte");
    retourLien.addEventListener("click", etapeConnexion);
    afficher(el("h1", { class: "m-grand-titre" }, "Creer un compte"), formulaire, el("div", { class: "m-liens" }, retourLien));
  }

  etapeConnexion();
}
