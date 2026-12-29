// Niveau de couleur d'une valeur qualitative de visite : "bon" (vert), "attention" (jaune), "critique" (rouge) ou null.
const NIVEAUX = {
  note_ruche: { 1: "critique", 2: "critique", 3: "attention", 4: "bon", 5: "bon" },
  reine_vue: { true: "bon", false: "attention" },
  presence_ponte: { true: "bon", false: "attention" },
  etat_couvain: { faible: "attention", normal: "bon", excellent: "bon" },
  reserves_nourriture: { critique: "critique", correct: "bon", abondant: "bon" },
};

export function niveau(champ, valeur) {
  if (valeur == null || valeur === "") return null;
  const table = NIVEAUX[champ];
  return (table && Object.hasOwn(table, String(valeur)) ? table[String(valeur)] : null);
}

// Classe CSS du niveau (chaine vide si aucune couleur) : `class: \`x${classeNiveau(...)}\``.
export function classeNiveau(champ, valeur) {
  const n = niveau(champ, valeur);
  return n ? ` m-niveau m-niveau-${n}` : "";
}
