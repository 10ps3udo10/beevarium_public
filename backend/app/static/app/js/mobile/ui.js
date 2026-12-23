// Briques d'interface du client mobile, sans innerHTML sur des donnees.
import { t } from "../noyau/i18n.js";
import { empilerHistorique, retour } from "./routeur.js";

export function el(tag, attrs = {}, ...enfants) {
  const noeud = document.createElement(tag);
  for (const [cle, valeur] of Object.entries(attrs || {})) {
    if (valeur === false || valeur === null || valeur === undefined) continue;
    if (cle === "class") noeud.className = valeur;
    else if (cle.startsWith("on") && typeof valeur === "function") noeud.addEventListener(cle.slice(2), valeur);
    else noeud.setAttribute(cle, valeur === true ? "" : valeur);
  }
  for (const enfant of enfants.flat()) {
    if (enfant === null || enfant === undefined || enfant === false) continue;
    noeud.append(enfant);
  }
  return noeud;
}

export function grandTitre(texte) {
  return el("h1", { class: "m-grand-titre" }, texte);
}

export function boutonRetour() {
  return el("button", { type: "button", class: "m-rond m-retour", "aria-label": t("Retour"), onclick: () => retour() }, "\u2039");
}

export function notice(texte, type = "ok") {
  const zone = document.getElementById("m-notices");
  const boite = el("div", { class: `m-notice m-notice-${type} m-verre`, role: type === "erreur" ? "alert" : "status" }, texte);
  zone.append(boite);
  setTimeout(() => boite.remove(), 4000);
}

export function ouvrirPanneau({ titre, contenu }) {
  const fond = el("div", { class: "m-fond" });
  const poignee = el("div", { class: "m-poignee", "aria-hidden": "true" });
  const panneau = el("div", { class: "m-panneau m-verre", role: "dialog", "aria-modal": "true", "aria-label": titre },
    poignee, el("h2", { class: "m-panneau-titre" }, titre), contenu);
  // Tablette et ordinateur : fenetre centree, pas de glissement vers le bas (reserve au telephone).
  const grandEcran = window.matchMedia("(min-width: 768px)");
  let retirer = null;
  let ferme = false;
  const nettoyer = () => {
    if (ferme) return;
    ferme = true;
    document.removeEventListener("keydown", surTouche);
    fond.remove();
    panneau.remove();
  };
  const fermer = () => {
    if (ferme) return;
    nettoyer();
    retirer?.();
  };
  const surTouche = (evenement) => { if (evenement.key === "Escape") fermer(); };
  fond.addEventListener("click", fermer);
  document.addEventListener("keydown", surTouche);

  // Glissement vers le bas depuis la poignee ou le titre : ferme au-dela de 80 px.
  let depart = null;
  panneau.addEventListener("touchstart", (e) => {
    if (panneau.scrollTop <= 0 && !grandEcran.matches) depart = e.touches[0].clientY;
  }, { passive: true });
  panneau.addEventListener("touchmove", (e) => {
    if (depart === null) return;
    const dy = Math.max(0, e.touches[0].clientY - depart);
    panneau.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  panneau.addEventListener("touchend", (e) => {
    if (depart === null) return;
    const dy = e.changedTouches[0].clientY - depart;
    depart = null;
    panneau.style.transform = "";
    if (dy > 80) fermer();
  });

  document.body.append(fond, panneau);
  retirer = empilerHistorique(nettoyer);
  panneau.querySelector("button, input, a")?.focus();
  return { fermer };
}

// Infobulle : bouton "i" (zone tactile 44 px) qui ouvre/ferme une bulle de texte. Echap, clic exterieur et defilement la ferment.
let compteurInfobulle = 0;
export function infobulle(texte) {
  const id = `m-info-${++compteurInfobulle}`;
  const bulle = el("span", { class: "m-infobulle-texte", id, role: "note", hidden: true }, texte);
  const bouton = el("button", {
    type: "button", class: "m-infobulle-bouton", "aria-label": t("Aide : {texte}", { texte }), "aria-expanded": "false", "aria-controls": id,
  }, el("i", { "aria-hidden": "true" }, "i"));
  const racine = el("span", { class: "m-infobulle" }, bouton, bulle);
  const fermerBulle = () => regler(false);
  const dehors = (e) => { if (!racine.contains(e.target)) regler(false); };
  const touche = (e) => { if (e.key === "Escape") { regler(false); bouton.focus(); } };
  function regler(ouvert) {
    bulle.hidden = !ouvert;
    bouton.setAttribute("aria-expanded", String(ouvert));
    document.removeEventListener("click", dehors, true);
    document.removeEventListener("keydown", touche);
    window.removeEventListener("scroll", fermerBulle, true);
    if (!ouvert) return;
    // Position fixe : la bulle n'est pas rognee par un carrousel ou une carte qui defile.
    const r = bouton.getBoundingClientRect();
    const largeur = Math.min(280, window.innerWidth - 24);
    bulle.style.width = `${largeur}px`;
    bulle.style.left = `${Math.max(12, Math.min(r.left, window.innerWidth - largeur - 12))}px`;
    bulle.style.top = `${r.bottom + 4}px`;
    document.addEventListener("click", dehors, true);
    document.addEventListener("keydown", touche);
    window.addEventListener("scroll", fermerBulle, true);
  }
  bouton.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); regler(bulle.hidden); });
  return racine;
}
