# Application mobile Beevarium (Capacitor)

Projet Capacitor 8.6.2, Android et iOS. Le client embarque est copie depuis `backend/app/static/app/` par `scripts/linux/build_mobile_web.sh` vers `mobile/www/` (ignore par Git). L'API reste distante.

Design : `docs/superpowers/specs/2026-11-24-application-mobile-v1-design.md` ; decision : `docs/adr/0019-application-mobile-capacitor-client-embarque.md`.

## Prerequis

- Mac Apple Silicon (MacBook Air M5, macOS 27.2) : tous les outils en arm64 natif (Node, JDK, emulateur, images systeme). Un outil Intel recopie par la migration tourne sous Rosetta ou ne demarre pas (cas d'Android Studio, 2026-11-28).
- Android Studio 2026.2 (version Apple chip) et SDK dans `~/Library/Android/sdk`.
- JDK 21 obligatoire : le Java 25 d'Android Studio est refuse par Gradle (`Unsupported class file major version 69`). Temurin 21 arm64 est installe dans `~/.local/jdk/`.
- Xcode 27.2 et simulateurs iOS 27.2 pour iOS. Pas de CocoaPods : Capacitor 8 utilise Swift Package Manager.

## Commandes

```bash
cd mobile
npm ci
export JAVA_HOME="$HOME/.local/jdk/<dossier-du-jdk-21>/Contents/Home" ANDROID_HOME="$HOME/Library/Android/sdk"
BEEVARIUM_MOBILE_API=http://10.0.2.2:8000 npm run sync   # emulateur vers l'API locale
(cd android && ./gradlew assembleDebug)                  # app/build/outputs/apk/debug/app-debug.apk
```

API de production par defaut : `https://app.beevarium.fr` (pas encore en ligne, chantier 3). L'API doit autoriser les origines de l'application dans `CORS_ALLOWED_ORIGINS` : `https://localhost` (Android en production), `http://localhost` (Android en developpement) et `capacitor://localhost` (iOS). Sans l'origine iOS, le preflight repond 400 et l'application reste sur un ecran vide.

## Emulateur

Emulateur leger : `Beevarium_leger` (Android 17, `system-images;android-37.0;google_apis;arm64-v8a`, Pixel 4, 1,5 Go de RAM, sans Play Store), installe par `sdkmanager` (`$ANDROID_HOME/cmdline-tools/latest`) et cree par `avdmanager`. Demarrage en une vingtaine de secondes sur le M5.

```bash
$ANDROID_HOME/emulator/emulator -avd Beevarium_leger -no-snapshot-save -no-audio -no-boot-anim &
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n fr.beevarium.app/.MainActivity
```

Les builds de debug activent le debogage du WebView : `adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>` puis `chrome://inspect` ou le protocole DevTools, utile quand l'interface systeme de l'emulateur ne repond plus.

## Session

Jeton Bearer dans `@capacitor/preferences` : le cookie `SameSite=strict` ne traverse pas l'origine de l'application. Le web est inchange.

## iOS

Plateforme ajoutee le 2026-11-28 (`@capacitor/ios` 8.6.2, projet `ios/App/App.xcodeproj`). Le simulateur atteint l'API locale par `http://localhost:8000` (pas `10.0.2.2`). Build de simulateur sans signature ; un appareil reel, TestFlight et l'App Store demandent le compte Apple Developer.

```bash
cd mobile
BEEVARIUM_MOBILE_API=http://localhost:8000 npm run build:web && npx cap sync ios
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug \
  -destination "platform=iOS Simulator,name=iPhone 17" -derivedDataPath /tmp/bee-ios CODE_SIGNING_ALLOWED=NO build
xcrun simctl boot "iPhone 17"; open -a "/Applications/Xcode.app/Contents/Developer/Applications/Simulator.app"
xcrun simctl install booted /tmp/bee-ios/Build/Products/Debug-iphonesimulator/App.app
xcrun simctl launch --console-pty booted fr.beevarium.app.essai   # console JavaScript dans le terminal
```

Ou `npx cap open ios`, puis Lancer dans Xcode. Inspecteur web : Safari > Developpement > Simulateur.

## Dictee vocale (Android)

Plugin Capacitor local `Dictee` (`DicteePlugin.kt`, enregistre dans `MainActivity`), `TinyAsr.kt` et la passerelle C `android/app/src/main/cpp/dictee_jni.c` : TinyASR sur le telephone, aucun audio envoye au serveur (A8, ADR 0025). Methodes `disponible()` (bibliotheque, modele et micro presents), `demarrer({ lexique })` (demande `RECORD_AUDIO` au premier usage, capture 16 kHz mono, texte en direct), `arreter()` (texte final) ; evenements `partiel`, `silence` (`muet` vrai apres 4 s sans aucun son, puis faux au retour du son) et `erreur` (codes `PERMISSION_REFUSEE`, `MODELE_ABSENT`, `MICRO_INDISPONIBLE`, `INTERROMPU`, `ECHEC`). Micro et modele sont liberes a l'arret et en arriere-plan. Cote client : `js/natif-dictee.js`, bouton « Dicter la visite » du formulaire de visite, lecture par `js/noyau/visite-vocale.js` (app native, compte Premium, `disponible()` vrai).

Avant le premier build :

```bash
$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager "ndk;28.2.13676358"   # une fois, environ 1 Go telecharge
bash scripts/linux/fetch_modele_dictee.sh   # depuis la racine ; idempotent
```

Le script recupere TinyASR a un commit fige, installe Rust dans `artifacts/dictee/` s'il manque, compile la bibliotheque (ARM 64 et 32 bits) dans `jniLibs/` et depose le modele francais dans `assets/dictee/` (37 Mo). Rien de cela n'est versionne. L'APK de debug pese environ 48 Mo.

Permission `RECORD_AUDIO` declaree dans `AndroidManifest.xml` (a reporter dans la fiche Google Play, section permissions, et la fiche de confidentialite des stores). L'ecran reste allume pendant l'ecoute.

## Dictee vocale (iOS, version d'essai)

`ios/App/App/DicteePlugin.swift` reprend le contrat du plugin Android. TinyASR n'est lie qu'en configuration Debug, qui a son propre identifiant (`fr.beevarium.app.essai`) : la version Release, destinee a l'App Store, ne contient ni TinyASR ni son modele tant que la question de la GPL n'est pas tranchee (ADR 0025). Sans la bibliotheque, l'application compile et « Dicter » reste masque.

```bash
bash scripts/linux/fetch_modele_dictee.sh ios   # depuis la racine ; depose tout dans mobile/ios/dictee/ (non versionne)
```

Sur un iPhone avec un compte Apple gratuit : ajouter le compte dans Xcode (Settings > Accounts), brancher l'iPhone, activer le mode developpeur, choisir l'equipe dans Signing & Capabilities, puis Lancer. A reinstaller tous les 7 jours.

## Licence

L'application mobile est sous GPL-3.0 (`LICENSE`), car elle integre TinyASR (GPL-3.0 ou ulterieure). Cela couvre `mobile/` et le client web embarque, `backend/app/static/app/` ; le serveur n'est pas concerne. Les elements tiers gardent leur licence.
