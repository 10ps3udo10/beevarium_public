// QR codes des ruches : lien profond vers la fiche et planche imprimable (par rucher ou pour une ruche).
import { estNatif } from "../natif.js";
import { requete } from "../noyau/http.js";
import { qrcode } from "../vendor/qrcode.js";
import { enregistrerEcran } from "./routeur.js";
import { boutonRetour, el, grandTitre, notice } from "./ui.js";
import { comparer, t } from "../noyau/i18n.js";

// Origine publique de l'application, utilisee dans le QR quand l'app native (origine locale) l'imprime.
export const ORIGINE_PUBLIQUE = "https://app.beevarium.fr";

export const lienRuche = (rucheId) => `${estNatif() ? ORIGINE_PUBLIQUE : location.origin}/app/#ruche=${encodeURIComponent(rucheId)}`;

// Cible d'un hash `#ruche=<uuid>` (null sinon).
export function rucheDuHash(hash) {
  const m = /^#ruche=([0-9a-f-]{36})$/i.exec(hash || "");
  return m ? m[1].toLowerCase() : null;
}

function imageQr(texte) {
  const qr = qrcode(0, "M");
  qr.addData(texte);
  qr.make();
  return qr.createDataURL(8, 4);
}

async function rendreQr(conteneur, { rucherId, rucheId }) {
  const [ruchers, brutes] = await Promise.all([requete("/ruchers"),
    rucheId ? requete(`/ruches/${encodeURIComponent(rucheId)}`).then((r) => [r]) : requete(`/ruches?rucher_id=${encodeURIComponent(rucherId)}`)]);
  const nomRucher = (r) => ruchers.find((x) => x.id === r.rucher_id)?.nom || t("Atelier");
  const ruches = brutes.filter((r) => rucheId || !r.is_at_atelier)
    .sort((a, b) => comparer(a.identifiant_personnalise, b.identifiant_personnalise, { numeric: true }));
  const choisies = new Set(ruches.map((r) => r.id));
  const compteur = el("p", { class: "m-intro", role: "status" });
  const cartes = new Map(ruches.map((r) => [r.id, el("div", { class: "m-qr-carte" },
    el("label", { class: "m-qr-choix" },
      el("input", { type: "checkbox", checked: true, "aria-label": t("Imprimer la ruche {id}", { id: r.identifiant_personnalise }),
        onchange: (e) => { if (e.target.checked) choisies.add(r.id); else choisies.delete(r.id); majCarte(r.id); } })),
    el("img", { class: "m-qr-image", alt: t("QR code de la ruche {id}", { id: r.identifiant_personnalise }), src: imageQr(lienRuche(r.id)) }),
    el("strong", {}, r.identifiant_personnalise), el("span", {}, nomRucher(r)))]));
  function majCarte(id) {
    cartes.get(id).classList.toggle("m-qr-off", !choisies.has(id));
    cartes.get(id).querySelector("input").checked = choisies.has(id);
    compteur.textContent = t(ruches.length > 1 ? "{n} sur {total} ruches a imprimer" : "{n} sur {total} ruche a imprimer", { n: choisies.size, total: ruches.length });
  }
  const tout = (actif) => { ruches.forEach((r) => { if (actif) choisies.add(r.id); else choisies.delete(r.id); majCarte(r.id); }); };
  const imprimer = () => {
    if (!choisies.size) { notice(t("Selectionnez au moins une ruche."), "erreur"); return; }
    // WebView native : pas de dialogue d'impression ; la planche s'imprime depuis la version web.
    if (estNatif()) { notice(t("Impression indisponible dans l'application : ouvrez Beevarium dans un navigateur."), "erreur"); return; }
    window.print();
  };
  ruches.forEach((r) => majCarte(r.id));
  conteneur.append(el("div", { class: "m-qr-hors-print" }, el("div", { class: "m-fiche-tete" }, boutonRetour()),
      grandTitre(rucheId ? t("QR code de la ruche") : t("QR codes des ruches")),
      el("p", { class: "m-intro" }, t("Collez le QR code sur la ruche : le scanner ouvre sa fiche dans Beevarium (connexion requise).")),
      ruches.length > 1 && el("div", { class: "m-qr-boutons" },
        el("button", { type: "button", class: "m-bouton m-bouton-second", onclick: () => tout(true) }, t("Tout selectionner")),
        el("button", { type: "button", class: "m-bouton m-bouton-second", onclick: () => tout(false) }, t("Aucune"))),
      compteur,
      el("button", { type: "button", class: "m-bouton", onclick: imprimer }, t("Imprimer"))),
    ruches.length ? el("div", { class: "m-qr-planche" }, [...cartes.values()]) : el("p", { class: "m-intro" }, t("Aucune ruche dans ce rucher.")));
}

enregistrerEcran("qr-ruches", { rendre: rendreQr });
