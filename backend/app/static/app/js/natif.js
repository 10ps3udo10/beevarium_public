// Application mobile (Capacitor) : le client embarque detecte le natif a
// l'execution et passe par les plugins exposes sur window.Capacitor.Plugins
// (pas de bundler). Sur le web, chaque fonction garde le comportement actuel.

const CLE_JETON = "bee.token";

export function plugins() {
  return window.Capacitor?.Plugins || {};
}

export function estNatif() {
  return Boolean(window.Capacitor?.isNativePlatform?.());
}

// Le cookie de session SameSite=strict ne traverse pas l'origine de
// l'application : le mobile garde le jeton Bearer dans le stockage natif.
// Ecran de demarrage natif : masque des que l'interface est montee, sans attendre son delai par defaut.
export function masquerDemarrage() {
  void plugins().SplashScreen?.hide?.()?.catch?.(() => {});
}

export async function lireJetonNatif() {
  if (!estNatif()) return "";
  const { value } = await plugins().Preferences.get({ key: CLE_JETON });
  return value || "";
}

export async function garderJetonNatif(token) {
  if (!estNatif() || !token) return;
  await plugins().Preferences.set({ key: CLE_JETON, value: token });
}

export async function effacerJetonNatif() {
  if (!estNatif()) return;
  await plugins().Preferences.remove({ key: CLE_JETON });
}

// Une WebView ignore <a download> : sur mobile, le fichier est ecrit dans le
// cache de l'application puis propose par la feuille de partage du systeme.
export async function telecharger(nom, blob) {
  if (!estNatif()) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = nom;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    return;
  }
  const { Filesystem, Share } = plugins();
  // Sans `encoding`, le plugin attend du base64 : conserve les fichiers binaires (xlsx, pdf).
  const data = await new Promise((resolve, reject) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resolve(String(lecteur.result).split(",")[1] || "");
    lecteur.onerror = () => reject(lecteur.error);
    lecteur.readAsDataURL(blob);
  });
  const { uri } = await Filesystem.writeFile({ path: nom, data, directory: "CACHE" });
  await Share.share({ title: nom, files: [uri] });
}

// Bouton retour Android : `surRetour()` (client mobile) peut consommer l'appui en
// renvoyant true ; sinon ferme le dialogue ouvert, sinon `repli()` (retour a l'Accueil)
// peut consommer l'appui ; sinon quitte.
export function ecouterRetourAndroid(surRetour, repli) {
  if (!estNatif()) return;
  const { App } = plugins();
  App.addListener("backButton", () => {
    if (surRetour?.()) return;
    const dialogues = [...document.querySelectorAll("dialog[open]")];
    if (dialogues.length) {
      dialogues[dialogues.length - 1].close();
      return;
    }
    if (repli?.()) return;
    App.exitApp();
  });
}
