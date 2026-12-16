#!/usr/bin/env python3
"""Bereitet Schriften, Bilder und Icons für die App auf (Phase 1a).

Aufruf:  python3 tools/make_assets.py --inter-zip PFAD/Inter-4.1.zip
Inter:   https://github.com/rsms/inter/releases/download/v4.1/Inter-4.1.zip (Lizenz OFL 1.1)
Quelle für Reem Kufi, Briefbogen, Logo und QR-Code ist die Legacy-Datei.
"""
import argparse
import base64
import io
import re
import sys
import zipfile
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
LEGACY = ROOT / "legacy" / "Standuebergabeprotokoll_EVENOMENT.html"
SCHWARZ = (0x10, 0x10, 0x11)
WEISS = (0xE7, 0xE6, 0xE6)

# Latin, Latin-1 und Latin Extended-A plus typografische Zeichen (Anführungszeichen, Striche, Euro)
UNICODES = (
    list(range(0x20, 0x7F))
    + list(range(0xA0, 0x180))
    + [0x2013, 0x2014, 0x2018, 0x2019, 0x201A, 0x201B, 0x201C, 0x201D, 0x201E, 0x2022, 0x2026, 0x20AC]
)


def legacy_text() -> str:
    return LEGACY.read_text(encoding="utf-8")


def subset_font(data: bytes) -> TTFont:
    optionen = subset.Options()
    optionen.hinting = False
    optionen.notdef_outline = True
    schrift = TTFont(io.BytesIO(data))
    werkzeug = subset.Subsetter(optionen)
    werkzeug.populate(unicodes=UNICODES)
    werkzeug.subset(schrift)
    return schrift


def speichere_schrift(schrift: TTFont, name: str) -> None:
    """Schreibt <name>.ttf und <name>.woff2 in assets/fonts."""
    ziel = ROOT / "assets" / "fonts"
    ziel.mkdir(parents=True, exist_ok=True)
    schrift.flavor = None
    puffer = io.BytesIO()
    schrift.save(puffer)
    (ziel / f"{name}.ttf").write_bytes(puffer.getvalue())
    woff = TTFont(io.BytesIO(puffer.getvalue()))
    woff.flavor = "woff2"
    woff.save(ziel / f"{name}.woff2")


def copyright_zeile(schrift: TTFont) -> str:
    eintrag = schrift["name"].getName(0, 3, 1, 0x409) or schrift["name"].getName(0, 1, 0, 0)
    return eintrag.toUnicode() if eintrag else ""


def inter_schriften(zip_pfad: Path) -> str:
    with zipfile.ZipFile(zip_pfad) as archiv:
        for gewicht, datei in (("400", "Regular"), ("700", "Bold")):
            daten = archiv.read(f"extras/ttf/Inter-{datei}.ttf")
            speichere_schrift(subset_font(daten), f"Inter-{gewicht}")
        return archiv.read("LICENSE.txt").decode("utf-8")


def reemkufi_schrift() -> str:
    treffer = re.search(r'font-family:"Reem Kufi";[^}]*?base64,([A-Za-z0-9+/=]+)', legacy_text())
    if not treffer:
        raise SystemExit("Reem Kufi in der Legacy-Datei nicht gefunden")
    schrift = TTFont(io.BytesIO(base64.b64decode(treffer.group(1))))
    zeile = copyright_zeile(schrift)
    speichere_schrift(schrift, "ReemKufi-700")
    return zeile


def bilder_aus_legacy() -> None:
    ziel = ROOT / "assets" / "img"
    ziel.mkdir(parents=True, exist_ok=True)
    html = legacy_text()
    jpg = re.search(r'class="briefbogen"[^>]*><img src="data:image/jpeg;base64,([A-Za-z0-9+/=]+)"', html)
    png = re.search(r'class="logo" src="data:image/png;base64,([A-Za-z0-9+/=]+)"', html)
    svg = re.search(r'<svg viewBox="0 0 25 25".*?</svg>', html, re.S)
    if not (jpg and png and svg):
        raise SystemExit("Briefbogen, Logo oder QR-Code in der Legacy-Datei nicht gefunden")
    (ziel / "briefbogen.jpg").write_bytes(base64.b64decode(jpg.group(1)))
    (ziel / "logo.png").write_bytes(base64.b64decode(png.group(1)))
    qr = svg.group(0).replace(
        "<svg ", '<svg xmlns="http://www.w3.org/2000/svg" fill="#101011" ', 1
    )
    (ziel / "qr.svg").write_text(qr, encoding="utf-8")


def bildmarke() -> Image.Image:
    """Schneidet die Bildmarke (obere Zeilen des Logos) als 8-Bit-Maske aus."""
    logo = Image.open(ROOT / "assets" / "img" / "logo.png").convert("RGBA")
    alpha = logo.getchannel("A").crop((0, 0, logo.width, 140))
    return alpha.crop(alpha.getbbox())


def icon(seite: int, anteil: float) -> Image.Image:
    """Bildmarke schwarz auf Weiss, Breite der Marke = anteil * seite. Randglättung über 4-fach Supersampling."""
    marke = bildmarke()
    breite = round(seite * anteil)
    hoehe = round(breite * marke.height / marke.width)
    gross = marke.resize((breite * 4, hoehe * 4), Image.BICUBIC).point(lambda v: 255 if v >= 128 else 0)
    maske = gross.resize((breite, hoehe), Image.LANCZOS)
    bild = Image.new("RGB", (seite, seite), WEISS)
    bild.paste(Image.new("RGB", (breite, hoehe), SCHWARZ), ((seite - breite) // 2, (seite - hoehe) // 2), maske)
    return bild


def icons() -> None:
    ziel = ROOT / "assets" / "icons"
    ziel.mkdir(parents=True, exist_ok=True)
    icon(180, 0.60).save(ziel / "apple-touch-icon.png")
    icon(192, 0.60).save(ziel / "icon-192.png")
    icon(512, 0.60).save(ziel / "icon-512.png")
    icon(512, 0.50).save(ziel / "icon-maskable-512.png")


def fonts_css() -> None:
    zeilen = []
    for familie, gewicht, datei in (
        ("Inter", 400, "Inter-400"),
        ("Inter", 700, "Inter-700"),
        ("Reem Kufi", 700, "ReemKufi-700"),
    ):
        zeilen.append(
            f'@font-face{{font-family:"{familie}";font-style:normal;font-weight:{gewicht};'
            f'font-display:swap;src:url("../assets/fonts/{datei}.woff2") format("woff2")}}'
        )
    (ROOT / "css").mkdir(exist_ok=True)
    (ROOT / "css" / "fonts.css").write_text("\n".join(zeilen) + "\n", encoding="utf-8")


def lizenzen(inter_lizenz: str, reemkufi_copyright: str) -> None:
    text = f"""# Lizenzen der eingebundenen Dateien

## Inter (Schrift)

Lizenz SIL Open Font License 1.1. Eingebunden ist eine Teilmenge (Latin, Latin-1, Latin Extended-A).
Quelle: https://github.com/rsms/inter (Version 4.1)

```
{inter_lizenz.strip()}
```

## Reem Kufi Bold (Schrift)

Lizenz SIL Open Font License 1.1 (Text wie oben, anderer Rechteinhaber).
{reemkufi_copyright}
Eingebunden ist die Teilmenge aus dem Formular vom 07.10.2026.

## pdfmake

Lizenz MIT, siehe `vendor/LICENSE-pdfmake.txt`.

## Briefbogen, Logo, QR-Code

Eigentum der EVENOMENT AG, aus dem Formular vom 07.10.2026 übernommen.

## App-Icons

Vorläufig. Die Bildmarke stammt aus dem Logo-PNG (rund 145 px breit) und wurde glättend hochgerechnet.
Vektor-Bildmarke aus dem CI-Manual folgt.
"""
    (ROOT / "assets" / "LICENSES.md").write_text(text, encoding="utf-8")


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--inter-zip", required=True, type=Path, help="Inter-Release als ZIP")
    args = parser.parse_args(argv)
    inter_lizenz = inter_schriften(args.inter_zip)
    reemkufi_copyright = reemkufi_schrift()
    bilder_aus_legacy()
    icons()
    fonts_css()
    lizenzen(inter_lizenz, reemkufi_copyright)
    print("Assets aufbereitet.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
