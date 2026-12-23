// Rappels locaux (app native seulement, plugin Capacitor LocalNotifications) : aucun serveur ni Firebase.
// Ids deterministes par type + cle : replanifier ne duplique jamais. Hors natif, tout est inerte.
import { estNatif, plugins } from "../natif.js";
import { requete } from "../noyau/http.js";
import { t } from "../noyau/i18n.js";

const DEFAUTS = { declaration: false, cellules_royales: false, fin_traitement: false, declaration_faite_annee: null };
const HEURE = 9;

const plugin = () => (estNatif() ? plugins().LocalNotifications : null);
// Id Android/iOS : entier 32 bits positif derive de "type:cle".
function idDe(cle) {
  let h = 0;
  for (const c of cle) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
  return (h & 0x7fffffff) || 1;
}
const a9h = (date, jours = 0) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + jours, HEURE, 0, 0);
const jourIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

async function preferences() {
  try {
    return { ...DEFAUTS, ...(await requete("/users/me/notifications")) };
  } catch {
    return DEFAUTS; // route absente ou hors ligne sans copie : defauts du contrat
  }
}

// `demander` : seul le premier rappel de cellules ouvre la boite de dialogue systeme, jamais le demarrage.
async function permissionAccordee(demander) {
  const p = plugin();
  try {
    let { display } = await p.checkPermissions();
    if (display !== "granted" && demander && display !== "denied") display = (await p.requestPermissions()).display;
    return display === "granted";
  } catch {
    return false;
  }
}

async function enAttente() {
  try { return (await plugin().getPending()).notifications || []; } catch { return []; }
}

async function annuler(ids) {
  if (ids.length) await plugin().cancel({ notifications: ids.map((id) => ({ id })) }).catch(() => {});
}

async function planifier({ type, cle, quand, title, body, rucheId }) {
  if (quand <= new Date()) return;
  await plugin().schedule({ notifications: [{ id: idDe(`${type}:${cle}`), title, body, schedule: { at: quand, allowWhileIdle: true }, extra: { type, rucheId: rucheId || null } }] });
}

// Visite enregistree sur ce telephone (en ligne ou en file hors ligne) : la derniere visite de la ruche fait foi.
export async function rappelCellules({ rucheId, cellules, identifiant, date = new Date() }) {
  if (!plugin() || !rucheId) return;
  await annuler([idDe(`cellules_royales:${rucheId}`)]);
  if (!cellules || !(await preferences()).cellules_royales) return;
  if (!(await permissionAccordee(true))) return;
  await planifier({ type: "cellules_royales", cle: rucheId, quand: a9h(date, 7), title: t("Controle des cellules royales"), body: t("Ruche {id}", { id: identifiant ?? "" }), rucheId });
}

// A chaque ouverture : aligne declaration et fin de traitement sur les preferences et les donnees connues.
export async function resynchroniserRappels() {
  if (!plugin()) return;
  const prefs = await preferences();
  const attente = await enAttente();
  const idsDuType = (type) => attente.filter((n) => n.extra?.type === type).map((n) => n.id);
  const accorde = await permissionAccordee(false);

  // Cellules : planifiees a la saisie de la visite ; ici seulement l'annulation si le type est desactive.
  if (!prefs.cellules_royales) await annuler(idsDuType("cellules_royales"));

  const an = new Date().getFullYear();
  const declarations = [[an, 8, 1], [an, 11, 1], [an, 11, 20], [an + 1, 8, 1]].map(([y, m, j]) => new Date(y, m, j, HEURE))
    .filter((d) => prefs.declaration && accorde && prefs.declaration_faite_annee !== d.getFullYear());
  const idsDecl = new Set(declarations.map((d) => idDe(`declaration:${jourIso(d)}`)));
  await annuler(idsDuType("declaration").filter((id) => !idsDecl.has(id)));
  for (const d of declarations) {
    await planifier({ type: "declaration", cle: jourIso(d), quand: d, title: t("Declaration annuelle des ruches"), body: t("A faire avant le 31 decembre sur MesDemarches.") });
  }

  let attendus = [];
  if (prefs.fin_traitement && accorde) {
    try {
      attendus = (await requete("/traitements")).filter((x) => x.date_fin && x.date_fin >= jourIso(new Date()));
    } catch {
      attendus = null; // donnees indisponibles : rappels existants gardes
    }
  }
  if (attendus) {
    const cleDe = (x) => x.traitement_id || x.intervention_id;
    const ids = new Set(attendus.map((x) => idDe(`fin_traitement:${cleDe(x)}`)));
    await annuler(idsDuType("fin_traitement").filter((id) => !ids.has(id)));
    for (const x of attendus) {
      const [y, m, j] = x.date_fin.split("-").map(Number);
      await planifier({ type: "fin_traitement", cle: cleDe(x), quand: new Date(y, m - 1, j, HEURE), title: t("Fin de traitement"), body: t("{produit} : retirer les lanieres", { produit: x.produit || "" }), rucheId: x.ruches?.length === 1 ? x.ruches[0].ruche_id : null });
    }
  }
}

export async function annulerTousRappels() {
  if (!plugin()) return;
  await annuler((await enAttente()).map((n) => n.id));
}

// Tap : ouvre la fiche de la ruche (meme chemin que le lien profond #ruche=).
export function ecouterRappels() {
  plugin()?.addListener?.("localNotificationActionPerformed", (action) => {
    const rucheId = action?.notification?.extra?.rucheId;
    if (rucheId) document.dispatchEvent(new CustomEvent("bee:ouvrir-ruche", { detail: { rucheId } }));
  });
}

document.addEventListener("bee:visite-enregistree", (e) => { if (e.detail?.rucheId) void rappelCellules(e.detail); });
