"""Usage : python3 scripts/generer_icones_android.py <racine du depot> (necessite Pillow, hors requirements).

Regenere les icones Android de Beevarium depuis docs/design/logos/logo.png.

Icone adaptative (Android 8+) : calque de 108 dp ; seul le disque central de
66 dp (rayon 0,61 du demi-cote) est garanti visible quel que soit le masque.
Le logo est place pour que son point le plus eloigne du centre reste a
RAYON_ADAPTATIF du demi-cote. Icones anciennes (carre et rond) : fond blanc,
logo a RAYON_ANCIEN du rayon.
"""
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(sys.argv[1])
RES = ROOT / "mobile/android/app/src/main/res"
LOGO = ROOT / "docs/design/logos/logo.png"
DENSITES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
RAYON_ADAPTATIF = 0.56
RAYON_ANCIEN = 0.78
SUR = 4  # sur-echantillonnage pour des bords nets


def logo_recadre() -> tuple[Image.Image, float]:
    """Logo recadre sur son contenu, et rayon max du contenu depuis le centre."""
    im = Image.open(LOGO).convert("RGBA")
    alpha = im.split()[3].point(lambda v: 255 if v > 40 else 0)
    im = im.crop(alpha.getbbox())
    a = im.split()[3].load()
    w, h = im.size
    cx, cy = w / 2, h / 2
    rayon = max(
        math.hypot(x + 0.5 - cx, y + 0.5 - cy)
        for y in range(0, h, 2)
        for x in range(0, w, 2)
        if a[x, y] > 40
    )
    return im, rayon


def poser(logo: Image.Image, rayon_logo: float, cote: int, rayon_cible: float) -> Image.Image:
    """Logo centre sur un calque transparent de `cote` px."""
    echelle = rayon_cible * (cote / 2) / rayon_logo
    w, h = round(logo.width * echelle), round(logo.height * echelle)
    calque = Image.new("RGBA", (cote, cote), (0, 0, 0, 0))
    calque.alpha_composite(logo.resize((w, h), Image.LANCZOS), ((cote - w) // 2, (cote - h) // 2))
    return calque


def fond(cote: int, rond: bool) -> Image.Image:
    grand = cote * SUR
    masque = Image.new("L", (grand, grand), 0)
    dessin = ImageDraw.Draw(masque)
    if rond:
        dessin.ellipse((0, 0, grand - 1, grand - 1), fill=255)
    else:
        dessin.rounded_rectangle((0, 0, grand - 1, grand - 1), radius=grand * 0.18, fill=255)
    masque = masque.resize((cote, cote), Image.LANCZOS)
    blanc = Image.new("RGBA", (cote, cote), (255, 255, 255, 255))
    resultat = Image.new("RGBA", (cote, cote), (255, 255, 255, 0))
    resultat.paste(blanc, (0, 0), masque)
    return resultat


def main() -> None:
    logo, rayon_logo = logo_recadre()
    for nom, facteur in DENSITES.items():
        dossier = RES / f"mipmap-{nom}"
        poser(logo, rayon_logo, round(108 * facteur), RAYON_ADAPTATIF).save(dossier / "ic_launcher_foreground.png", optimize=True)
        cote = round(48 * facteur)
        for fichier, rond in (("ic_launcher.png", False), ("ic_launcher_round.png", True)):
            icone = fond(cote, rond)
            icone.alpha_composite(poser(logo, rayon_logo, cote, RAYON_ANCIEN))
            icone.save(dossier / fichier, optimize=True)
        print(f"[icones] mipmap-{nom} ok")


if __name__ == "__main__":
    main()
