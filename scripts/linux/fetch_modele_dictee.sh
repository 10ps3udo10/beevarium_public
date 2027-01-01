#!/usr/bin/env bash
# Prepare la dictee hors ligne des apps : compile libtinyasr (et la passerelle JNI d'Android), installe le modele francais.
# Usage : fetch_modele_dictee.sh [android|ios]   (defaut : android)
# TinyASR (code et modele) est sous GPL-3.0. Version figee par son commit Git. Idempotent, rien n'est versionne.
# Prerequis : git, curl ; Android : NDK (sdkmanager "ndk;28.2.13676358") ; iOS : Xcode. Rust est installe dans artifacts/dictee/ s'il manque.
set -euo pipefail

PLATEFORME="${1:-android}"
case "$PLATEFORME" in android|ios) ;; *) echo "Usage : $0 [android|ios]" >&2; exit 2 ;; esac

RACINE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
MAIN="$RACINE/mobile/android/app/src/main"
ASSETS="$MAIN/assets/dictee"
OUTILS="$RACINE/artifacts/dictee"
SOURCE="$OUTILS/tinyasr"

DEPOT="https://github.com/dkaraush/tinyasr"
COMMIT="39021c5372df3d311c9968583c60331e03ab097b"
RUST="1.101.0"
NDK_VERSION="28.2.13676358"
API=24 # minSdkVersion

sha() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$@"; else shasum -a 256 "$@"; fi; }

installer_modele() { # dossier
  mkdir -p "$1"
  gunzip -c "$SOURCE/models/fr-de.tzf.gz" > "$1/modele.tzf"
  gunzip -c "$SOURCE/models/silero_vad.onnx.gz" > "$1/vad.onnx"
  cp "$SOURCE/LICENSE" "$1/LICENSE-tinyasr.txt"
}

IOS="$RACINE/mobile/ios/dictee"
# Refait tout si le commit, la passerelle ou ce script changent.
MARQUE="$COMMIT $(cat "$MAIN/cpp/dictee_jni.c" "${BASH_SOURCE[0]}" | sha | cut -d' ' -f1)"
if [ "$PLATEFORME" = ios ]; then
  TEMOIN="$IOS/.version"
  FICHIERS=("$IOS/modele/modele.tzf" "$IOS/lib/iphoneos/libtinyasr.a" "$IOS/lib/iphonesimulator/libtinyasr.a")
  CIBLES=(-t aarch64-apple-ios -t aarch64-apple-ios-sim)
else
  TEMOIN="$ASSETS/.version"
  FICHIERS=("$ASSETS/modele.tzf" "$MAIN/jniLibs/arm64-v8a/libbeevarium_dictee.so" "$MAIN/jniLibs/armeabi-v7a/libbeevarium_dictee.so")
  CIBLES=(-t aarch64-linux-android -t armv7-linux-androideabi)
  SDK="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
  NDK="${ANDROID_NDK_HOME:-$SDK/ndk/$NDK_VERSION}"
  BIN="$(echo "$NDK"/toolchains/llvm/prebuilt/*/bin)"
fi
PRETE=1
[ -f "$TEMOIN" ] && [ "$(cat "$TEMOIN")" = "$MARQUE" ] || PRETE=0
for f in "${FICHIERS[@]}"; do [ -f "$f" ] || PRETE=0; done
if [ "$PRETE" = 1 ]; then echo "dictee deja prete ($PLATEFORME)"; exit 0; fi
if [ "$PLATEFORME" = android ] && [ ! -x "$BIN/clang" ]; then
  echo "NDK absent ($NDK) : sdkmanager \"ndk;$NDK_VERSION\"" >&2; exit 1
fi

mkdir -p "$OUTILS"
export RUSTUP_HOME="$OUTILS/rustup" CARGO_HOME="$OUTILS/cargo"
if [ ! -x "$CARGO_HOME/bin/rustup" ]; then
  curl -fsSL --retry 3 -o "$OUTILS/rustup-init.sh" https://sh.rustup.rs
  sh "$OUTILS/rustup-init.sh" -y -q --no-modify-path --profile minimal --default-toolchain "$RUST"
fi
"$CARGO_HOME/bin/rustup" toolchain install "$RUST" --profile minimal "${CIBLES[@]}" --no-self-update 2>/dev/null

# Seulement les sources et le modele francais : le depot complet pese 1,3 Go.
if [ "$(git -C "$SOURCE" rev-parse HEAD 2>/dev/null || true)" != "$COMMIT" ]; then
  rm -rf "$SOURCE"; git init -q "$SOURCE"
  git -C "$SOURCE" remote add origin "$DEPOT"
  git -C "$SOURCE" sparse-checkout set --no-cone /src/ /include/ /Cargo.toml /README.md /LICENSE /models/fr-de.tzf.gz /models/silero_vad.onnx.gz
  git -C "$SOURCE" fetch -q --depth 1 --filter=blob:none origin "$COMMIT"
  git -C "$SOURCE" checkout -q --detach "$COMMIT"
fi

if [ "$PLATEFORME" = ios ]; then
  rm -rf "$IOS"; mkdir -p "$IOS/include"
  for paire in iphoneos:aarch64-apple-ios iphonesimulator:aarch64-apple-ios-sim; do
    (cd "$SOURCE" && IPHONEOS_DEPLOYMENT_TARGET=15.0 "$CARGO_HOME/bin/cargo" "+$RUST" build -q --release --features c-api --target "${paire#*:}")
    mkdir -p "$IOS/lib/${paire%%:*}"
    cp "$SOURCE/target/${paire#*:}/release/libtinyasr.a" "$IOS/lib/${paire%%:*}/"
  done
  cp "$SOURCE/include/tinyasr.h" "$IOS/include/"
  printf 'module TinyASR {\n  header "tinyasr.h"\n  export *\n}\n' > "$IOS/include/module.modulemap"
  cat > "$IOS/dictee.xcconfig" <<'XC'
SWIFT_INCLUDE_PATHS = $(inherited) $(SRCROOT)/../dictee/include
LIBRARY_SEARCH_PATHS = $(inherited) $(SRCROOT)/../dictee/lib/$(PLATFORM_NAME)
OTHER_LDFLAGS = $(inherited) -ltinyasr
XC
  installer_modele "$IOS/modele"
  echo "$MARQUE" > "$TEMOIN"
  echo "dictee prete : $IOS"
  exit 0
fi

compiler() { # abi cible-rust cible-clang [options-rust]
  (cd "$SOURCE" && RUSTFLAGS="${4:-}" "$CARGO_HOME/bin/cargo" "+$RUST" build -q --release --features c-api --target "$2")
  mkdir -p "$MAIN/jniLibs/$1"
  "$BIN/clang" --target="$3$API" -O2 -Wall -Wextra -shared -fPIC -I"$SOURCE/include" "$MAIN/cpp/dictee_jni.c" \
    "$SOURCE/target/$2/release/libtinyasr.a" -landroid -llog -lm -ldl \
    -Wl,-soname,libbeevarium_dictee.so -Wl,--no-undefined -Wl,--gc-sections -Wl,--exclude-libs,ALL -Wl,-z,max-page-size=16384 -s \
    -o "$MAIN/jniLibs/$1/libbeevarium_dictee.so"
}
compiler arm64-v8a aarch64-linux-android aarch64-linux-android
compiler armeabi-v7a armv7-linux-androideabi armv7a-linux-androideabi "-C target-feature=+neon" # NEON : absent de la cible Rust par defaut

rm -rf "$ASSETS"
installer_modele "$ASSETS"
echo "$MARQUE" > "$TEMOIN"
echo "dictee prete : $ASSETS"
