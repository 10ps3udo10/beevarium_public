// Regles de tags sans DOM, partagees par le client web et le client mobile.
// Les familles exclusives (type, statut) sont appliquees par le serveur a la pose.
import { DEFAULT_TAG_FAVORITES, TAG_CATALOG } from "../state.js";

export function allCatalogTags() {
  return TAG_CATALOG.flatMap((group) => group.tags);
}

// Tags favoris du compte (cle `bee.tagFavorites`, comme le client complet), sinon ceux par defaut.
export function favorisTags() {
  try {
    const parsed = JSON.parse(localStorage.getItem("bee.tagFavorites") || "null");
    const catalogue = new Set(allCatalogTags());
    if (Array.isArray(parsed) && parsed.length) return parsed.filter((tag) => catalogue.has(tag));
  } catch { /* valeur illisible : defauts */ }
  return [...DEFAULT_TAG_FAVORITES];
}

// Tags proposes d'apres les observations de la visite en cours.
export function suggestionsVisite({ reineVue, couvain, reserves, cadresCouvain }) {
  const suggestions = [];
  if (reineVue === false) suggestions.push("reine non vue");
  if (couvain === "faible") suggestions.push("couvain faible");
  if (reserves === "critique") suggestions.push("reserves faibles", "a nourrir");
  if (cadresCouvain === 0) suggestions.push("absence couvain");
  return [...new Set(suggestions)];
}
