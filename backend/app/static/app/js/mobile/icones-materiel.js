// Pastille visuelle (icone + couleur) par type de materiel, pour reperer les cartes de l'Atelier d'un coup d'oeil.
// Les types personnalises ou inconnus recoivent une icone et une couleur neutres.
const SVG = "http://www.w3.org/2000/svg";

// Traces 24 x 24 en trait (stroke), vue de profil des elements de ruche.
const TYPES = {
  corps: { teinte: "sage", traces: ["M3 6h18v13H3z", "M9 11h6"] },
  hausse: { teinte: "miel", traces: ["M3 9h18v8H3z", "M9 13h6"] },
  cadre: { teinte: "miel", traces: ["M2 5h20", "M5 5v14h14V5", "M8 10h8", "M8 14h8"] },
  partition: { teinte: "bois", traces: ["M2 5h20", "M5 5v14h14V5", "M9.5 5v14", "M14.5 5v14"] },
  plancher: { teinte: "bleu", traces: ["M2 12h20v4H2z", "M5 16v3", "M19 16v3", "M9 12v2h6v-2"] },
  toit: { teinte: "bleu", traces: ["M5 10l2-4h10l2 4", "M2 10h20v4H2z"] },
  "couvre-cadre": { teinte: "bleu", traces: ["M2 10h20v4H2z", "M10 12h4"] },
  "grille a reine": { teinte: "bois", traces: ["M3 7h18v10H3z", "M7 7v10", "M11 7v10", "M15 7v10", "M19 7v10"] },
  nourrisseur: { teinte: "alerte", traces: ["M3 13h18v6H3z", "M12 3c2 3 3 4.5 3 6a3 3 0 0 1-6 0c0-1.5 1-3 3-6z"] },
};
const AUTRE = { teinte: "neutre", traces: ["M4 7l8-4 8 4v10l-8 4-8-4z", "M4 7l8 4 8-4", "M12 11v10"] };

const cle = (libelle) => String(libelle || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

export function pastilleMateriel(libelle) {
  const type = TYPES[cle(libelle)] || AUTRE;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  for (const d of type.traces) {
    const trait = document.createElementNS(SVG, "path");
    trait.setAttribute("d", d);
    svg.append(trait);
  }
  const pastille = document.createElement("span");
  pastille.className = `m-pastille-materiel m-teinte-${type.teinte}`;
  pastille.append(svg);
  return pastille;
}
