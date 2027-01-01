// Point d'entree du client mobile.
import { ecouterRetourAndroid, estNatif, masquerDemarrage } from "../natif.js";
import { initialiserLangue, langue, t, traduireDocument } from "../noyau/i18n.js";
import { rappels, requete, resoudreApiBaseUrl } from "../noyau/http.js";
import { synchroniserVisites } from "../noyau/file-visites.js";
import { prolongerSession, sessionCourante } from "../noyau/session.js";
import { state } from "../state.js";
import "./accueil.js";
import "./ruchers.js";
import "./fiche-ruche.js";
import "./visite.js";
import "./correction-visite.js";
import "./journal.js";
import "./atelier.js";
import "./statistiques.js";
import "./import.js";
import "./traitements.js";
import { fixerUtilisateur, ouvrirChoixVisite } from "./tournee.js";
import { estLienInscription, montrerConnexion } from "./connexion.js";
import { ouvrirProfil } from "./profil.js";
import { allerOnglet, initialiser, ongletMemorise, ongletCourant, ouvrirDansOnglet, oublierOnglet, reinitialiser, retour } from "./routeur.js";
import { rucheDuHash } from "./qr-codes.js";
import { initialiserPush, rafraichirPush } from "../push.js";
import { afficherFileBloquee } from "./file-bloquee.js";
import { annulerTousRappels, ecouterRappels, resynchroniserRappels } from "./rappels.js";
import { el, notice } from "./ui.js";

const zoneEcran = document.getElementById("m-ecran");
const dock = document.getElementById("m-dock");
const connexion = document.getElementById("m-connexion");
const avatar = document.getElementById("m-profil");
let utilisateur = null;
// Lien profond (QR code) `#ruche=<uuid>` : garde jusqu'a la connexion, puis ouvre la fiche.
let cibleRuche = null;
// Lien direct `#inscription` : vaut pour le premier affichage, pas apres une deconnexion.
let versInscription = false;

// La ruche est cherchee dans la liste du compte (pas d'appel 404) : absente ou d'un autre compte -> message et Accueil.
async function ouvrirCible() {
  const id = cibleRuche;
  cibleRuche = null;
  if (!id) return;
  try {
    const ruches = await requete("/ruches");
    if (!ruches.some((r) => r.id === id)) {
      notice(t("Ruche introuvable : ce QR code ne correspond a aucune ruche de votre compte."), "erreur");
      return;
    }
    await ouvrirDansOnglet("accueil", "fiche-ruche", { rucheId: id });
  } catch (erreur) {
    notice(t("Ouverture de la ruche impossible : {message}", { message: erreur.message }), "erreur");
  }
}

function afficherConnexion() {
  utilisateur = null;
  oublierOnglet();
  // Panneaux fermes, piles et historique oublies : rien de la session precedente ne survit.
  reinitialiser();
  zoneEcran.hidden = true;
  dock.hidden = true;
  avatar.hidden = true;
  connexion.hidden = false;
  montrerConnexion(connexion, demarrer, { inscription: versInscription });
  versInscription = false;
}

function demarrer(user) {
  versInscription = false;
  utilisateur = user;
  state.isPremium = Boolean(user?.is_premium);
  // Favoris du compte : repris du serveur (autre appareil) comme le client complet.
  // Stockage bloque (navigation privee) : on garde les favoris par defaut, le demarrage ne doit pas echouer.
  try {
    if (Array.isArray(user?.tag_favorites) && user.tag_favorites.length) localStorage.setItem("bee.tagFavorites", JSON.stringify(user.tag_favorites));
  } catch { /* favoris par defaut */ }
  connexion.hidden = true;
  connexion.replaceChildren();
  zoneEcran.hidden = false;
  dock.hidden = false;
  avatar.hidden = false;
  avatar.textContent = (user?.prenom || user?.email || "?").trim().slice(0, 2).toUpperCase();
  reinitialiser();
  fixerUtilisateur(user);
  // Langue des e-mails : alignee sur celle de l'interface si elle differe (echec sans gravite).
  if ((user?.langue || "fr") !== langue()) requete("/users/me/langue", { method: "PUT", body: { langue: langue() } }).catch(() => {});
  void allerOnglet(ongletMemorise()).then(ouvrirCible);
  void synchroniserVisites(rappelsSynchro);
  void resynchroniserRappels();
  void rafraichirPush();
  // References de la visite gardees en copie : la premiere visite peut se faire hors reseau.
  for (const chemin of ["/references/type-ruche", "/references/action-cadre", "/ruchers", "/ruches"]) requete(chemin).catch(() => {});
}

const rappelsSynchro = {
  surEtat: () => { void afficherFileBloquee(); },
  surConflit: () => { void afficherFileBloquee(); },
  surMessage: (texte) => { notice(texte); void afficherFileBloquee(); },
};

// API injoignable : message et « Reessayer », qui ne relance que la session (ecouteurs deja poses).
function afficherErreurDemarrage() {
  connexion.hidden = true;
  dock.hidden = true;
  avatar.hidden = true;
  zoneEcran.hidden = false;
  const reessayer = el("button", { type: "button", class: "m-bouton" }, t("Reessayer"));
  reessayer.addEventListener("click", () => { reessayer.disabled = true; void ouvrirSession(); });
  zoneEcran.replaceChildren(el("div", { class: "m-erreur-demarrage" },
    el("p", { class: "m-intro" }, t("Connexion impossible pour le moment. Reessayez.")), reessayer));
}

async function charger() {
  await initialiserLangue();
  traduireDocument();
  let config = null;
  try {
    config = await (await fetch("./config.json", { cache: "no-cache" })).json();
  } catch (erreur) {
    console.warn("config.json illisible, API de meme origine", erreur);
  }
  state.config = config;
  initialiserPush(config, { ouvrirRuche: (id) => { cibleRuche = id; if (utilisateur) void ouvrirCible(); } });
  cibleRuche = rucheDuHash(location.hash);
  versInscription = estLienInscription(location.hash);
  if (cibleRuche || versInscription) history.replaceState(history.state, "", location.pathname + location.search);
  state.apiBaseUrl = resoudreApiBaseUrl({
    config, profil: config?.defaultProfile, override: "", natif: estNatif(), origin: location.origin, hote: location.hostname,
  });
  // Transparence reduite : classe sur <html>, suivie en direct (les navigateurs sans la media query ignorent).
  const sansVerre = window.matchMedia("(prefers-reduced-transparency: reduce)");
  const appliquerVerre = () => document.documentElement.classList.toggle("sans-verre", sansVerre.matches);
  appliquerVerre();
  sansVerre.addEventListener?.("change", appliquerVerre);
  // Plusieurs requetes refusees en parallele : la connexion ne s'affiche qu'une fois (saisie gardee).
  rappels.nonAutorise = () => { if (utilisateur) afficherConnexion(); };

  initialiser(zoneEcran);
  ecouterRappels();
  document.addEventListener("bee:ouvrir-ruche", (e) => { cibleRuche = e.detail.rucheId; if (utilisateur) void ouvrirCible(); });
  ecouterRetourAndroid(retour, () => {
    if (ongletCourant() === "accueil") return false;
    void allerOnglet("accueil");
    return true;
  });
  document.querySelectorAll("[data-onglet]").forEach((bouton) => {
    bouton.addEventListener("click", () => { void allerOnglet(bouton.dataset.onglet); });
  });
  document.getElementById("m-visiter").addEventListener("click", ouvrirChoixVisite);
  document.getElementById("m-marque").addEventListener("click", () => { void allerOnglet("accueil"); });
  avatar.addEventListener("click", () => ouvrirProfil(utilisateur, () => { void annulerTousRappels(); afficherConnexion(); }));
  window.addEventListener("online", () => { if (utilisateur) void synchroniserVisites(rappelsSynchro); });
  // L'evenement `online` n'arrive pas toujours dans le WebView Android : reprise a l'affichage et toutes les 30 s.
  document.addEventListener("visibilitychange", () => { if (!document.hidden && utilisateur) { void prolongerSession(); void synchroniserVisites(rappelsSynchro); } });
  setInterval(() => { if (utilisateur) void synchroniserVisites(rappelsSynchro); }, 30000);
  masquerDemarrage();

  await ouvrirSession();
}

async function ouvrirSession() {
  let user = null;
  try {
    user = await sessionCourante();
  } catch (erreur) {
    if (erreur.status !== 403) {
      afficherErreurDemarrage();
      return;
    }
  }
  if (user) demarrer(user);
  else afficherConnexion();
}

void charger();
