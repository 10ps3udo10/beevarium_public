// Mon compte : prenom, double authentification, tags favoris.
// Jamais de secret MFA, de code ni de jeton dans les journaux.
import { requete, requeteBlob } from "../noyau/http.js";
import { telecharger } from "../natif.js";
import { choisirLangue, choixLangue, langue, t, variante } from "../noyau/i18n.js";
import { adopterSession } from "../noyau/session.js";
import { allCatalogTags } from "../noyau/tags.js";
import { TAG_CATALOG, state } from "../state.js";
import { qrcode } from "../vendor/qrcode.js";
import { champMotDePasse } from "./connexion.js";
import { champ } from "./formulaires.js";
import { ouvrirNotifications } from "./notifications.js";
import { el, notice, ouvrirPanneau } from "./ui.js";

const FAVORIS_MAX = 40;

const saisie = (attrs) => el("input", { class: "m-saisie", ...attrs });
const indice = () => el("p", { class: "m-hint", role: "alert" });

function ouvrirPrenom(utilisateur, surMiseAJour, ouverture) {
  const prenom = saisie({ type: "text", maxlength: "100", autocomplete: "given-name", value: utilisateur?.prenom || "" });
  const message = indice();
  const bouton = el("button", { type: "submit", class: "m-bouton" }, t("Enregistrer"));
  const formulaire = el("form", { class: "m-formulaire", novalidate: true },
    champ(t("Prenom"), prenom), bouton, message);
  formulaire.addEventListener("submit", async (e) => {
    e.preventDefault();
    message.textContent = "";
    bouton.disabled = true;
    try {
      const maj = await requete("/users/me", { method: "PATCH", body: { prenom: prenom.value.trim() || null } });
      surMiseAJour(maj);
      notice(t("Profil mis a jour."));
    } catch (erreur) {
      message.textContent = t("Enregistrement impossible : {message}", { message: erreur.message });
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
  const bouton = el("button", { type: "submit", class: "m-bouton" }, t("Valider l'exploitation"));
  const formulaire = el("form", { class: "m-formulaire" },
    el("h3", { class: "m-intro" }, t("Mon exploitation")),
    el("p", { class: "m-hint" }, t("Facultatif. Ces informations figureront sur votre registre d'elevage. Le NAPI est le numero d'apiculteur obtenu lors de la premiere declaration de ruchers.")),
    champs.map(({ libelle, controle }) => champ(t(libelle), controle)), bouton, message);
  formulaire.noValidate = true;
  formulaire.addEventListener("submit", async (e) => {
    e.preventDefault();
    message.textContent = "";
    const siret = champs.find((c) => c.cle === "siret").controle.value.replace(/[\s.]/g, "");
    if (siret && !/^\d{14}$/.test(siret)) { message.textContent = t("SIRET invalide : il doit comporter 14 chiffres."); return; }
    bouton.disabled = true;
    try {
      const corps = Object.fromEntries(champs.map(({ cle, controle }) => [cle, controle.value.trim() || null]));
      const maj = await requete("/users/me", { method: "PATCH", body: corps });
      Object.assign(utilisateur, maj);
      surMiseAJour(maj);
      notice(t("Exploitation mise a jour."));
    } catch (erreur) {
      message.textContent = t("Enregistrement impossible : {message}", { message: erreur.message });
    } finally {
      bouton.disabled = false;
    }
  });
  ouverture.append(formulaire);
}

function ouvrirDoubleAuthentification(utilisateur, surMiseAJour) {
  const corps = el("div", { class: "m-liste" });
  const panneau = ouvrirPanneau({ titre: t("Double authentification"), contenu: corps });
  const message = indice();

  const aide = el("details", { class: "m-aide-mfa" },
    el("summary", {}, t("Changer de telephone ou telephone perdu")),
    el("ul", {},
      el("li", {}, t("Avant de changer de telephone : transferez les comptes de l'application (export de Google Authenticator, sauvegarde de 2FAS ou Aegis), ou desactivez ici la double authentification puis reactivez-la sur le nouveau telephone.")),
      el("li", {}, t("Telephone perdu : a la connexion, saisissez un code de secours a la place du code a 6 chiffres, puis desactivez et reactivez la double authentification sur le nouveau telephone. De nouveaux codes de secours sont alors fournis.")),
      el("li", {}, t("Plus aucun code de secours : ecrivez a contact@beevarium.fr depuis l'adresse du compte."))));

  const afficherEtat = () => {
    message.textContent = "";
    corps.replaceChildren(el("p", { class: "m-intro" },
      utilisateur.mfa_enabled ? t("Double authentification active.") : t("Double authentification inactive.")),
    utilisateur.mfa_enabled ? formulaireDesactivation() : formulaireMotDePasse(), message, aide);
  };

  // Le serveur renouvelle la session : adopter le nouveau jeton avant toute autre requete.
  const adopter = async (data) => {
    await adopterSession(data);
    Object.assign(utilisateur, data.user);
    surMiseAJour(data.user);
  };

  function formulaireMotDePasse() {
    const mdp = saisie({ type: "password", autocomplete: "current-password", "aria-label": t("Mot de passe") });
    const bouton = el("button", { type: "submit", class: "m-bouton" }, t("Activer"));
    const form = el("form", { class: "m-formulaire" },
      el("p", { class: "m-intro" }, t("Saisissez votre mot de passe pour commencer l'activation.")), champ(t("Mot de passe"), mdp), bouton);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      message.textContent = "";
      bouton.disabled = true;
      try {
        const data = await requete("/users/me/mfa/setup", { method: "POST", body: { password: mdp.value } });
        mdp.value = "";
        afficherActivation(data);
      } catch (erreur) {
        message.textContent = erreur.status === 403 ? t("Mot de passe incorrect.") : t("Activation impossible : {message}", { message: erreur.message });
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
    const image = el("img", { class: "m-qr", alt: t("QR code a scanner avec l'application d'authentification"), src: qr.createDataURL(4, 4) });
    const code = saisie({ type: "text", inputmode: "numeric", autocomplete: "one-time-code", maxlength: "6", "aria-label": t("Code a 6 chiffres") });
    const bouton = el("button", { type: "submit", class: "m-bouton" }, t("Activer la double authentification"));
    const form = el("form", { class: "m-formulaire" },
      el("p", { class: "m-intro" }, t("Scannez ce QR code avec une application d'authentification pour {compte}, ou saisissez la cle a la main.", { compte: utilisateur.email || t("votre compte") })),
      image,
      el("p", { class: "m-intro" }, t("Cle : "), el("code", { class: "m-cle-mfa" }, data.secret)),
      champ(t("Code a 6 chiffres"), code), bouton);
    corps.replaceChildren(form, message, aide);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      message.textContent = "";
      bouton.disabled = true;
      try {
        const reponse = await requete("/users/me/mfa/enable", { method: "POST", body: { code: code.value.trim() } });
        await adopter(reponse);
        afficherCodesSecours(reponse.recovery_codes);
        notice(t("Double authentification activee."));
      } catch (erreur) {
        message.textContent = erreur.status === 403 ? t("Code invalide.") : t("Activation impossible : {message}", { message: erreur.message });
        bouton.disabled = false;
      }
    });
    code.focus();
  }

  // Codes de secours : affiches une seule fois.
  function afficherCodesSecours(codes) {
    const termine = el("button", { type: "button", class: "m-bouton" }, t("J'ai note mes codes"));
    termine.addEventListener("click", afficherEtat);
    corps.replaceChildren(
      el("p", { class: "m-intro" }, t("Double authentification activee.")),
      el("p", { class: "m-intro" }, t("Notez ces codes de secours maintenant : ils ne seront plus affiches. Chacun ne sert qu'une fois si vous perdez votre telephone.")),
      el("pre", { class: "m-codes-secours" }, codes.join("\n")), termine);
  }

  function formulaireDesactivation() {
    const mdp = saisie({ type: "password", autocomplete: "current-password", "aria-label": t("Mot de passe") });
    const code = saisie({ type: "text", inputmode: "numeric", autocomplete: "one-time-code", maxlength: "32", "aria-label": t("Code ou code de secours") });
    const bouton = el("button", { type: "submit", class: "m-bouton m-bouton-alerte" }, t("Desactiver"));
    const form = el("form", { class: "m-formulaire" },
      el("p", { class: "m-intro" }, t("Pour desactiver, saisissez votre mot de passe et un code a 6 chiffres (ou un code de secours).")),
      champ(t("Mot de passe"), mdp), champ(t("Code ou code de secours"), code), bouton);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      message.textContent = "";
      bouton.disabled = true;
      try {
        const reponse = await requete("/users/me/mfa/disable", { method: "POST", body: { password: mdp.value, code: code.value.trim() } });
        await adopter(reponse);
        afficherEtat();
        notice(t("Double authentification desactivee."));
      } catch (erreur) {
        message.textContent = erreur.status === 403 ? t("Mot de passe ou code incorrect.") : t("Desactivation impossible : {message}", { message: erreur.message });
        bouton.disabled = false;
      }
    });
    return form;
  }

  afficherEtat();
  return panneau;
}

function ouvrirChangementMotDePasse(utilisateur, surMiseAJour) {
  const actuel = champMotDePasse("m-mdp-actuel", "current-password", t("Mot de passe actuel"));
  const nouveau = champMotDePasse("m-mdp-nouveau", "new-password", t("Nouveau mot de passe"));
  const confirmation = champMotDePasse("m-mdp-confirmation", "new-password", t("Confirmer le nouveau mot de passe"));
  const message = indice();
  const bouton = el("button", { type: "submit", class: "m-bouton" }, t("Changer le mot de passe"));
  const form = el("form", { class: "m-formulaire" },
    el("p", { class: "m-intro" }, t("12 caracteres minimum. Vos autres appareils seront deconnectes.")),
    champ(t("Mot de passe actuel"), actuel), champ(t("Nouveau mot de passe"), nouveau),
    champ(t("Confirmer le nouveau mot de passe"), confirmation), bouton, message);
  const panneau = ouvrirPanneau({ titre: t("Changer le mot de passe"), contenu: form });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    message.textContent = "";
    const [ancien, neuf, confirme] = [actuel, nouveau, confirmation].map((c) => c.querySelector("input").value);
    if (neuf.length < 12) { message.textContent = t("Le nouveau mot de passe doit contenir au moins 12 caracteres."); return; }
    if (neuf !== confirme) { message.textContent = t("Les deux mots de passe ne correspondent pas."); return; }
    bouton.disabled = true;
    try {
      const data = await requete("/auth/change-password", { method: "POST", body: { mot_de_passe_actuel: ancien, nouveau_mot_de_passe: neuf } });
      await adopterSession(data);
      Object.assign(utilisateur, data.user);
      surMiseAJour(data.user);
      panneau.fermer();
      notice(t("Mot de passe modifie."));
    } catch (erreur) {
      message.textContent = erreur.status === 401 ? t("Mot de passe actuel incorrect.")
        : erreur.status === 429 ? t("Trop de tentatives. Reessayez plus tard.")
          : t("Changement impossible : {message}", { message: erreur.message });
      bouton.disabled = false;
    }
  });
}

function ouvrirTagsFavoris(utilisateur, surMiseAJour) {
  const catalogue = new Set(allCatalogTags());
  let favoris = [];
  try { favoris = JSON.parse(localStorage.getItem("bee.tagFavorites") || "null"); } catch { favoris = null; }
  if (!Array.isArray(favoris) || !favoris.length) favoris = utilisateur?.tag_favorites || [];
  const actifs = new Set(favoris.filter((tag) => catalogue.has(tag)));
  const message = indice();
  const sections = TAG_CATALOG.map((groupe) => el("fieldset", { class: "m-tags-groupe" },
    el("legend", {}, t(groupe.category)),
    groupe.tags.map((libelle) => {
      const case_ = el("input", { type: "checkbox", ...(actifs.has(libelle) ? { checked: true } : {}) });
      case_.addEventListener("change", async () => {
        if (case_.checked && actifs.size >= FAVORIS_MAX) {
          case_.checked = false;
          message.textContent = t("{max} tags favoris au maximum.", { max: FAVORIS_MAX });
          return;
        }
        message.textContent = "";
        if (case_.checked) actifs.add(libelle); else actifs.delete(libelle);
        const liste = [...actifs];
        try { localStorage.setItem("bee.tagFavorites", JSON.stringify(liste)); } catch { /* stockage bloque : le serveur garde les favoris */ }
        try {
          surMiseAJour(await requete("/users/me", { method: "PATCH", body: { tag_favorites: liste } }));
        } catch (erreur) {
          message.textContent = t("Favoris non synchronises : {message}", { message: erreur.message });
        }
      });
      return el("label", { class: "m-tag-option" }, case_, el("span", {}, t(libelle)));
    })));
  ouvrirPanneau({
    titre: t("Tags favoris"),
    contenu: el("div", { class: "m-liste" },
      el("p", { class: "m-intro" }, t("Ces tags sont proposes en premier pendant une visite.")), message, sections),
  });
}

const MENTION_REGISTRE = "Beevarium vous aide a produire votre registre d'elevage ; vous le produisez, le verifiez, le completez et en restez responsable. Beevarium ne garantit pas sa conformite.";

function ouvrirRegistreElevage() {
  const corps = el("div", { class: "m-liste" },
    el("p", { class: "m-intro" }, t("Exportez votre registre d'elevage en tableur (.xlsx) ou en PDF, pour tout le cheptel sur la periode choisie.")),
    el("p", { class: "m-hint" }, t(MENTION_REGISTRE)));
  const manquants = indice();
  const du = saisie({ type: "date" });
  const au = saisie({ type: "date" });
  const message = indice();
  const exports = [["xlsx", "Telecharger le tableur (.xlsx)", "Exporter quand meme (.xlsx)"], ["pdf", "Telecharger le PDF", "Exporter quand meme (PDF)"]]
    .map(([format, libelle, malgreTout]) => ({ format, malgreTout, bouton: el("button", { type: "button", class: "m-bouton" }, t(libelle)) }));
  corps.append(manquants, champ(t("Du (facultatif)"), du), champ(t("Au (facultatif)"), au), ...exports.map((e) => e.bouton), message);
  requete("/registres/elevage/controle").then((controle) => {
    if (!controle?.champs_manquants?.length) return;
    manquants.textContent = t("Informations manquantes dans votre fiche d'exploitation : {champs}", { champs: controle.champs_manquants.map((c) => t(c)).join(", ") });
    exports.forEach((e) => { e.bouton.textContent = t(e.malgreTout); });
  }).catch((erreur) => { manquants.textContent = t("Controle impossible : {message}", { message: erreur.message }); });
  exports.forEach(({ format, bouton }) => bouton.addEventListener("click", async () => {
    message.textContent = "";
    bouton.disabled = true;
    try {
      const params = new URLSearchParams({ format });
      if (du.value) params.set("du", du.value);
      if (au.value) params.set("au", au.value);
      const blob = await requeteBlob(`/registres/elevage?${params}`);
      await telecharger(`registre-elevage-${new Date().toISOString().slice(0, 10)}.${format}`, blob);
      notice(t("Registre d'elevage telecharge."));
    } catch (erreur) {
      message.textContent = t("Export impossible : {message}", { message: erreur.message });
    } finally {
      bouton.disabled = false;
    }
  }));
  return ouvrirPanneau({ titre: t("Registre d'elevage"), contenu: corps });
}

// Langue de l'interface : Automatique (langue du telephone), Francais ou English ; recharge la page.
function ouvrirLangue(ouverture) {
  const actif = choixLangue();
  const bouton = (code, libelle) => {
    const b = el("button", { type: "button", class: "m-ligne", "aria-pressed": String(actif === code) }, libelle);
    b.addEventListener("click", async () => {
      // Langue des e-mails : envoyee au serveur avant le rechargement (echec sans gravite).
      const effective = code === "auto" ? (/^fr/i.test(navigator.languages?.[0] || navigator.language || "fr") ? "fr" : "en") : code;
      try { await requete("/users/me/langue", { method: "PUT", body: { langue: effective } }); } catch { /* reessaye au prochain demarrage */ }
      choisirLangue(code);
    });
    return b;
  };
  const courante = langue() === "fr" ? "Français" : variante() === "en-GB" ? "English (UK)" : "English (US)";
  ouverture.append(el("section", { class: "m-liste", "aria-label": t("Langue") },
    el("h3", { class: "m-intro" }, t("Langue")),
    bouton("auto", t("Automatique")), bouton("fr", "Français"), bouton("en", "English"),
    el("p", { class: "m-hint", role: "status" }, courante)));
}

export function ouvrirCompte(utilisateur, surMiseAJour = () => {}) {
  const corps = el("div", { class: "m-liste" },
    el("p", { class: "m-intro" }, utilisateur?.email || ""));
  ouvrirPrenom(utilisateur, surMiseAJour, corps);
  ouvrirExploitation(utilisateur, surMiseAJour, corps);
  const securite = el("button", { type: "button", class: "m-ligne" }, t("Double authentification"));
  const motDePasse = el("button", { type: "button", class: "m-ligne" }, t("Changer le mot de passe"));
  motDePasse.addEventListener("click", () => ouvrirChangementMotDePasse(utilisateur, surMiseAJour));
  const favoris = el("button", { type: "button", class: "m-ligne" }, t("Tags favoris"));
  const registre = el("button", { type: "button", class: "m-ligne" }, t("Registre d'elevage"));
  const notifications = el("button", { type: "button", class: "m-ligne", id: "m-notifications" }, t("Notifications"));
  notifications.addEventListener("click", () => { void ouvrirNotifications(); });
  registre.addEventListener("click", ouvrirRegistreElevage);
  securite.addEventListener("click", () => ouvrirDoubleAuthentification(utilisateur, surMiseAJour));
  favoris.addEventListener("click", () => ouvrirTagsFavoris(utilisateur, surMiseAJour));
  corps.append(securite, motDePasse, favoris, registre, notifications);
  ouvrirLangue(corps);
  return ouvrirPanneau({ titre: t("Mon compte"), contenu: corps });
}
