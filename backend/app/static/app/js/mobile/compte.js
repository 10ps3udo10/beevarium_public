// Mon compte : prenom, double authentification, tags favoris.
// Jamais de secret MFA, de code ni de jeton dans les journaux.
import { requete, requeteBlob } from "../noyau/http.js";
import { telecharger } from "../natif.js";
import { adopterSession } from "../noyau/session.js";
import { allCatalogTags } from "../noyau/tags.js";
import { TAG_CATALOG, state } from "../state.js";
import { qrcode } from "../vendor/qrcode.js";
import { champ } from "./formulaires.js";
import { el, notice, ouvrirPanneau } from "./ui.js";

const FAVORIS_MAX = 40;

const saisie = (attrs) => el("input", { class: "m-saisie", ...attrs });
const indice = () => el("p", { class: "m-hint", role: "alert" });

function ouvrirPrenom(utilisateur, surMiseAJour, ouverture) {
  const prenom = saisie({ type: "text", maxlength: "100", autocomplete: "given-name", value: utilisateur?.prenom || "" });
  const message = indice();
  const bouton = el("button", { type: "submit", class: "m-bouton" }, "Enregistrer");
  const formulaire = el("form", { class: "m-formulaire", novalidate: true },
    champ("Prenom", prenom), bouton, message);
  formulaire.addEventListener("submit", async (e) => {
    e.preventDefault();
    message.textContent = "";
    bouton.disabled = true;
    try {
      const maj = await requete("/users/me", { method: "PATCH", body: { prenom: prenom.value.trim() || null } });
      surMiseAJour(maj);
      notice("Profil mis a jour.");
    } catch (erreur) {
      message.textContent = `Enregistrement impossible : ${erreur.message}`;
    } finally {
      bouton.disabled = false;
    }
  });
  ouverture.append(formulaire);
}

// Identite facultative pour le registre d'elevage (nom, adresse, NAPI, SIRET).
function ouvrirExploitation(utilisateur, surMiseAJour, ouverture) {
  const champs = [
    ["nom_exploitation", "Nom ou raison sociale", 150, "organization"], ["adresse", "Adresse", 200, "street-address"],
    ["code_postal", "Code postal", 10, "postal-code"], ["commune", "Commune", 100, "address-level2"],
    ["telephone", "Telephone", 30, "tel"], ["napi", "NAPI", 30, "off"], ["siret", "SIRET", 20, "off"],
  ].map(([cle, libelle, max, auto]) => ({ cle, libelle, controle: saisie({ id: `m-exploit-${cle}`, type: "text", maxlength: String(max), autocomplete: auto, value: utilisateur?.[cle] || "" }) }));
  const message = indice();
  const bouton = el("button", { type: "submit", class: "m-bouton" }, "Valider l'exploitation");
  const formulaire = el("form", { class: "m-formulaire" },
    el("h3", { class: "m-intro" }, "Mon exploitation"),
    el("p", { class: "m-hint" }, "Facultatif. Ces informations figureront sur votre registre d'elevage. Le NAPI est le numero d'apiculteur obtenu lors de la premiere declaration de ruchers."),
    champs.map(({ libelle, controle }) => champ(libelle, controle)), bouton, message);
  formulaire.noValidate = true;
  formulaire.addEventListener("submit", async (e) => {
    e.preventDefault();
    message.textContent = "";
    const siret = champs.find((c) => c.cle === "siret").controle.value.replace(/[\s.]/g, "");
    if (siret && !/^\d{14}$/.test(siret)) { message.textContent = "SIRET invalide : il doit comporter 14 chiffres."; return; }
    bouton.disabled = true;
    try {
      const corps = Object.fromEntries(champs.map(({ cle, controle }) => [cle, controle.value.trim() || null]));
      const maj = await requete("/users/me", { method: "PATCH", body: corps });
      Object.assign(utilisateur, maj);
      surMiseAJour(maj);
      notice("Exploitation mise a jour.");
    } catch (erreur) {
      message.textContent = `Enregistrement impossible : ${erreur.message}`;
    } finally {
      bouton.disabled = false;
    }
  });
  ouverture.append(formulaire);
}

function ouvrirDoubleAuthentification(utilisateur, surMiseAJour) {
  const corps = el("div", { class: "m-liste" });
  const panneau = ouvrirPanneau({ titre: "Double authentification", contenu: corps });
  const message = indice();

  const aide = el("details", { class: "m-aide-mfa" },
    el("summary", {}, "Changer de telephone ou telephone perdu"),
    el("ul", {},
      el("li", {}, "Avant de changer de telephone : transferez les comptes de l'application (export de Google Authenticator, sauvegarde de 2FAS ou Aegis), ou desactivez ici la double authentification puis reactivez-la sur le nouveau telephone."),
      el("li", {}, "Telephone perdu : a la connexion, saisissez un code de secours a la place du code a 6 chiffres, puis desactivez et reactivez la double authentification sur le nouveau telephone. De nouveaux codes de secours sont alors fournis."),
      el("li", {}, "Plus aucun code de secours : ecrivez a contact@beevarium.fr depuis l'adresse du compte.")));

  const afficherEtat = () => {
    message.textContent = "";
    corps.replaceChildren(el("p", { class: "m-intro" },
      utilisateur.mfa_enabled ? "Double authentification active." : "Double authentification inactive."),
    utilisateur.mfa_enabled ? formulaireDesactivation() : formulaireMotDePasse(), message, aide);
  };

  // Le serveur renouvelle la session : adopter le nouveau jeton avant toute autre requete.
  const adopter = async (data) => {
    await adopterSession(data);
    Object.assign(utilisateur, data.user);
    surMiseAJour(data.user);
  };

  function formulaireMotDePasse() {
    const mdp = saisie({ type: "password", autocomplete: "current-password", "aria-label": "Mot de passe" });
    const bouton = el("button", { type: "submit", class: "m-bouton" }, "Activer");
    const form = el("form", { class: "m-formulaire" },
      el("p", { class: "m-intro" }, "Saisissez votre mot de passe pour commencer l'activation."), champ("Mot de passe", mdp), bouton);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      message.textContent = "";
      bouton.disabled = true;
      try {
        const data = await requete("/users/me/mfa/setup", { method: "POST", body: { password: mdp.value } });
        mdp.value = "";
        afficherActivation(data);
      } catch (erreur) {
        message.textContent = erreur.status === 403 ? "Mot de passe incorrect." : `Activation impossible : ${erreur.message}`;
        bouton.disabled = false;
      }
    });
    return form;
  }

  function afficherActivation(data) {
    // QR code genere dans le navigateur : la cle ne part chez aucun service tiers.
    const qr = qrcode(0, "M");
    qr.addData(data.otpauth_uri);
    qr.make();
    const image = el("img", { class: "m-qr", alt: "QR code a scanner avec l'application d'authentification", src: qr.createDataURL(4, 4) });
    const code = saisie({ type: "text", inputmode: "numeric", autocomplete: "one-time-code", maxlength: "6", "aria-label": "Code a 6 chiffres" });
    const bouton = el("button", { type: "submit", class: "m-bouton" }, "Activer la double authentification");
    const form = el("form", { class: "m-formulaire" },
      el("p", { class: "m-intro" }, `Scannez ce QR code avec une application d'authentification pour ${utilisateur.email || "votre compte"}, ou saisissez la cle a la main.`),
      image,
      el("p", { class: "m-intro" }, "Cle : ", el("code", { class: "m-cle-mfa" }, data.secret)),
      champ("Code a 6 chiffres", code), bouton);
    corps.replaceChildren(form, message, aide);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      message.textContent = "";
      bouton.disabled = true;
      try {
        const reponse = await requete("/users/me/mfa/enable", { method: "POST", body: { code: code.value.trim() } });
        await adopter(reponse);
        afficherCodesSecours(reponse.recovery_codes);
        notice("Double authentification activee.");
      } catch (erreur) {
        message.textContent = erreur.status === 403 ? "Code invalide." : `Activation impossible : ${erreur.message}`;
        bouton.disabled = false;
      }
    });
    code.focus();
  }

  // Codes de secours : affiches une seule fois.
  function afficherCodesSecours(codes) {
    const termine = el("button", { type: "button", class: "m-bouton" }, "J'ai note mes codes");
    termine.addEventListener("click", afficherEtat);
    corps.replaceChildren(
      el("p", { class: "m-intro" }, "Double authentification activee."),
      el("p", { class: "m-intro" }, "Notez ces codes de secours maintenant : ils ne seront plus affiches. Chacun ne sert qu'une fois si vous perdez votre telephone."),
      el("pre", { class: "m-codes-secours" }, codes.join("\n")), termine);
  }

  function formulaireDesactivation() {
    const mdp = saisie({ type: "password", autocomplete: "current-password", "aria-label": "Mot de passe" });
    const code = saisie({ type: "text", inputmode: "numeric", autocomplete: "one-time-code", maxlength: "32", "aria-label": "Code ou code de secours" });
    const bouton = el("button", { type: "submit", class: "m-bouton m-bouton-alerte" }, "Desactiver");
    const form = el("form", { class: "m-formulaire" },
      el("p", { class: "m-intro" }, "Pour desactiver, saisissez votre mot de passe et un code a 6 chiffres (ou un code de secours)."),
      champ("Mot de passe", mdp), champ("Code ou code de secours", code), bouton);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      message.textContent = "";
      bouton.disabled = true;
      try {
        const reponse = await requete("/users/me/mfa/disable", { method: "POST", body: { password: mdp.value, code: code.value.trim() } });
        await adopter(reponse);
        afficherEtat();
        notice("Double authentification desactivee.");
      } catch (erreur) {
        message.textContent = erreur.status === 403 ? "Mot de passe ou code incorrect." : `Desactivation impossible : ${erreur.message}`;
        bouton.disabled = false;
      }
    });
    return form;
  }

  afficherEtat();
  return panneau;
}

function ouvrirTagsFavoris(utilisateur, surMiseAJour) {
  const catalogue = new Set(allCatalogTags());
  let favoris = [];
  try { favoris = JSON.parse(localStorage.getItem("bee.tagFavorites") || "null"); } catch { favoris = null; }
  if (!Array.isArray(favoris) || !favoris.length) favoris = utilisateur?.tag_favorites || [];
  const actifs = new Set(favoris.filter((tag) => catalogue.has(tag)));
  const message = indice();
  const sections = TAG_CATALOG.map((groupe) => el("fieldset", { class: "m-tags-groupe" },
    el("legend", {}, groupe.category),
    groupe.tags.map((libelle) => {
      const case_ = el("input", { type: "checkbox", ...(actifs.has(libelle) ? { checked: true } : {}) });
      case_.addEventListener("change", async () => {
        if (case_.checked && actifs.size >= FAVORIS_MAX) {
          case_.checked = false;
          message.textContent = `${FAVORIS_MAX} tags favoris au maximum.`;
          return;
        }
        message.textContent = "";
        if (case_.checked) actifs.add(libelle); else actifs.delete(libelle);
        const liste = [...actifs];
        try { localStorage.setItem("bee.tagFavorites", JSON.stringify(liste)); } catch { /* stockage bloque : le serveur garde les favoris */ }
        try {
          surMiseAJour(await requete("/users/me", { method: "PATCH", body: { tag_favorites: liste } }));
        } catch (erreur) {
          message.textContent = `Favoris non synchronises : ${erreur.message}`;
        }
      });
      return el("label", { class: "m-tag-option" }, case_, el("span", {}, libelle));
    })));
  ouvrirPanneau({
    titre: "Tags favoris",
    contenu: el("div", { class: "m-liste" },
      el("p", { class: "m-intro" }, "Ces tags sont proposes en premier pendant une visite."), message, sections),
  });
}

const MENTION_REGISTRE = "Beevarium vous aide a produire votre registre d'elevage ; vous le produisez, le verifiez, le completez et en restez responsable. Beevarium ne garantit pas sa conformite.";

function ouvrirRegistreElevage() {
  const corps = el("div", { class: "m-liste" },
    el("p", { class: "m-intro" }, "Exportez votre registre d'elevage au format tableur (.xlsx), pour tout le cheptel sur la periode choisie."),
    el("p", { class: "m-hint" }, MENTION_REGISTRE));
  if (!state.isPremium) {
    corps.append(el("p", { class: "m-hint" }, "Fonction reservee aux comptes Premium"));
    return ouvrirPanneau({ titre: "Registre d'elevage", contenu: corps });
  }
  const manquants = indice();
  const du = saisie({ type: "date" });
  const au = saisie({ type: "date" });
  const message = indice();
  const bouton = el("button", { type: "button", class: "m-bouton" }, "Telecharger le tableur (.xlsx)");
  corps.append(manquants, champ("Du (facultatif)", du), champ("Au (facultatif)", au), bouton, message);
  requete("/registres/elevage/controle").then((controle) => {
    if (!controle?.champs_manquants?.length) return;
    manquants.textContent = `Informations manquantes dans votre fiche d'exploitation : ${controle.champs_manquants.join(", ")}`;
    bouton.textContent = "Exporter quand meme";
  }).catch((erreur) => { manquants.textContent = `Controle impossible : ${erreur.message}`; });
  bouton.addEventListener("click", async () => {
    message.textContent = "";
    bouton.disabled = true;
    try {
      const params = new URLSearchParams();
      if (du.value) params.set("du", du.value);
      if (au.value) params.set("au", au.value);
      const suffixe = params.toString() ? `?${params}` : "";
      const blob = await requeteBlob(`/registres/elevage${suffixe}`);
      await telecharger(`registre-elevage-${new Date().toISOString().slice(0, 10)}.xlsx`, blob);
      notice("Registre d'elevage telecharge.");
    } catch (erreur) {
      message.textContent = `Export impossible : ${erreur.message}`;
    } finally {
      bouton.disabled = false;
    }
  });
  return ouvrirPanneau({ titre: "Registre d'elevage", contenu: corps });
}

export function ouvrirCompte(utilisateur, surMiseAJour = () => {}) {
  const corps = el("div", { class: "m-liste" },
    el("p", { class: "m-intro" }, utilisateur?.email || ""));
  ouvrirPrenom(utilisateur, surMiseAJour, corps);
  ouvrirExploitation(utilisateur, surMiseAJour, corps);
  const securite = el("button", { type: "button", class: "m-ligne" }, "Double authentification");
  const favoris = el("button", { type: "button", class: "m-ligne" }, "Tags favoris");
  const registre = el("button", { type: "button", class: "m-ligne" }, "Registre d'elevage");
  registre.addEventListener("click", ouvrirRegistreElevage);
  securite.addEventListener("click", () => ouvrirDoubleAuthentification(utilisateur, surMiseAJour));
  favoris.addEventListener("click", () => ouvrirTagsFavoris(utilisateur, surMiseAJour));
  corps.append(securite, favoris, registre);
  return ouvrirPanneau({ titre: "Mon compte", contenu: corps });
}
