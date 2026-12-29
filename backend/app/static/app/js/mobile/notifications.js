// Mon compte > Notifications (e-mails de service) et carte « Declaration des ruches » de l'Accueil.
import { requete } from "../noyau/http.js";
import { t } from "../noyau/i18n.js";
import { champ, select } from "./formulaires.js";
import { el, notice, ouvrirPanneau } from "./ui.js";

export const MESDEMARCHES = "https://mesdemarches.agriculture.gouv.fr";

const TYPES = [
  ["declaration", "Declaration annuelle des ruches (1er septembre, 1er et 20 decembre)"],
  ["cellules_royales", "Controle des cellules royales, 7 jours apres la visite"],
  ["resume_surveillance", "Resume des ruches a surveiller"],
  ["fin_traitement", "Fin de traitement varroa"],
];
const JOURS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

export const chargerPreferences = () => requete("/users/me/notifications");

export async function ouvrirNotifications() {
  const corps = el("div", { class: "m-liste" }, el("p", { class: "m-hint" }, t("Chargement...")));
  ouvrirPanneau({ titre: t("Notifications"), contenu: corps });
  const message = el("p", { class: "m-hint", role: "alert" });
  let prefs;
  try {
    prefs = await chargerPreferences();
  } catch (erreur) {
    corps.replaceChildren(el("p", { class: "m-hint", role: "alert" }, `${t("Chargement impossible")} : ${erreur.message}`));
    return;
  }
  corps.replaceChildren();
  // Enregistre une cle ; en cas d'echec, la valeur precedente est remise dans le controle.
  const enregistrer = async (cle, valeur, annuler) => {
    message.textContent = "";
    try {
      prefs = await requete("/users/me/notifications", { method: "PUT", body: { [cle]: valeur } });
      notice(t("Notifications mises a jour."));
      // Un type vient d'etre active : l'app native peut demander la permission de notifier (js/push.js).
      if (valeur === true) document.dispatchEvent(new CustomEvent("bee:notifications-activees"));
    } catch (erreur) {
      annuler();
      message.textContent = `${t("Enregistrement impossible")} : ${erreur.message}`;
    }
  };

  const interrupteurs = TYPES.map(([cle, libelle]) => {
    const boite = el("input", { type: "checkbox", id: `m-notif-${cle}`, ...(prefs[cle] ? { checked: true } : {}) });
    boite.addEventListener("change", () => { void enregistrer(cle, boite.checked, () => { boite.checked = !boite.checked; }); });
    return el("label", { class: "m-tag-option" }, boite, el("span", {}, t(libelle)));
  });

  const frequence = select("m-notif-frequence", [["hebdo", t("Chaque semaine")], ["quotidien", t("Chaque jour, s'il y a un nouveau motif")]], prefs.resume_frequence);
  const jour = select("m-notif-jour", JOURS.map((nom, i) => [i + 1, t(nom)]), prefs.resume_jour);
  const majJour = () => { jour.disabled = frequence.value === "quotidien"; };
  majJour();
  frequence.addEventListener("change", () => {
    majJour();
    void enregistrer("resume_frequence", frequence.value, () => { frequence.value = prefs.resume_frequence; majJour(); });
  });
  jour.addEventListener("change", () => { void enregistrer("resume_jour", Number(jour.value), () => { jour.value = String(prefs.resume_jour); }); });

  const seuil = (cle, id, libelle) => {
    const saisie = el("input", { class: "m-saisie", id, type: "number", inputmode: "numeric", min: "7", max: "180", value: String(prefs[cle]) });
    saisie.addEventListener("change", () => {
      const valeur = Number(saisie.value);
      if (!Number.isInteger(valeur) || valeur < 7 || valeur > 180) {
        saisie.value = String(prefs[cle]);
        message.textContent = t("Choisissez un nombre de jours entre 7 et 180.");
        return;
      }
      void enregistrer(cle, valeur, () => { saisie.value = String(prefs[cle]); });
    });
    return champ(t(libelle), saisie);
  };

  corps.append(
    el("p", { class: "m-intro" }, t("Notifications de service. Choisissez les rappels que vous souhaitez recevoir.")),
    ...interrupteurs,
    el("h3", { class: "m-intro" }, t("Resume des ruches a surveiller")),
    champ(t("Frequence"), frequence), champ(t("Jour de la semaine"), jour),
    el("h3", { class: "m-intro" }, t("Seuils « pas de visite »")),
    seuil("jours_sans_visite_saison", "m-notif-seuil-saison", "Jours sans visite en saison (avril a septembre)"),
    seuil("jours_sans_visite_hors_saison", "m-notif-seuil-hors-saison", "Jours sans visite hors saison"),
    el("p", { class: "m-hint" }, t("Ces seuils s'appliquent aussi aux ruches a surveiller de l'Accueil.")),
    message);
}

// Carte de l'Accueil du 1er septembre au 31 decembre, tant que la declaration de l'annee n'est pas faite.
// `aDesRuches` : au moins une ruche en rucher (comme le serveur, qui n'envoie rien sans).
export function carteDeclaration(prefs, aDesRuches, maintenant = new Date()) {
  if (!prefs || !aDesRuches || maintenant.getMonth() < 8 || prefs.declaration_faite_annee === maintenant.getFullYear()) return null;
  const carte = el("div", { class: "m-carte", id: "m-carte-declaration" });
  const message = el("p", { class: "m-hint", role: "alert" });
  const fait = el("button", { type: "button", class: "m-bouton" }, t("J'ai declare mes ruches"));
  fait.addEventListener("click", async () => {
    fait.disabled = true;
    message.textContent = "";
    try {
      await requete("/users/me/notifications/declaration-faite", { method: "POST" });
      carte.remove();
      notice(t("Declaration notee : les rappels sont arretes pour cette annee."));
    } catch (erreur) {
      message.textContent = `${t("Enregistrement impossible")} : ${erreur.message}`;
      fait.disabled = false;
    }
  });
  carte.append(
    el("h2", {}, t("Declaration annuelle")),
    el("p", {}, t("La declaration annuelle des ruches est a faire avant le 31 decembre. Elle ne se rattrape pas ensuite.")),
    el("a", { class: "m-lien", href: MESDEMARCHES, target: "_blank", rel: "noopener noreferrer" }, t("Declarer sur MesDemarches")),
    fait, message);
  return carte;
}
