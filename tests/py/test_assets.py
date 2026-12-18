"""Tests für die aufbereiteten Schriften, Bilder und Icons (Phase 1a, Task 1)."""
import base64
import hashlib
import math
import re
from pathlib import Path

import pytest
from fontTools.ttLib import TTFont
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
FONTS = ROOT / "assets" / "fonts"
IMG = ROOT / "assets" / "img"
ICONS = ROOT / "assets" / "icons"
LEGACY = ROOT / "legacy" / "Standuebergabeprotokoll_EVENOMENT.html"

LATIN_EXT = "ščćđžŠČŁłőűąęğşÄÖÜäöüéèàç«»²×"


def cmap(path: Path) -> set[int]:
    return set(TTFont(path).getBestCmap().keys())


@pytest.mark.parametrize("name", ["Inter-400", "Inter-700"])
def test_inter_hat_latin_extended(name):
    abgedeckt = cmap(FONTS / f"{name}.ttf")
    fehlend = [c for c in LATIN_EXT if ord(c) not in abgedeckt]
    assert fehlend == []


@pytest.mark.parametrize("name", ["Inter-400", "Inter-700"])
def test_inter_ttf_kleiner_als_150_kb(name):
    assert (FONTS / f"{name}.ttf").stat().st_size < 150 * 1024


def test_reemkufi_hat_versalien():
    abgedeckt = cmap(FONTS / "ReemKufi-700.ttf")
    soll = "ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ0123456789"
    assert [c for c in soll if ord(c) not in abgedeckt] == []


@pytest.mark.parametrize("name", ["Inter-400", "Inter-700", "ReemKufi-700"])
def test_woff2_vorhanden_und_lesbar(name):
    font = TTFont(FONTS / f"{name}.woff2")
    assert font.flavor == "woff2"
    assert cmap(FONTS / f"{name}.woff2") == cmap(FONTS / f"{name}.ttf")


def legacy_bild(muster: str) -> bytes:
    html = LEGACY.read_text(encoding="utf-8")
    treffer = re.search(muster, html)
    assert treffer, "Bild in der Legacy-Datei nicht gefunden"
    return base64.b64decode(treffer.group(1))


def test_bilder_identisch_mit_legacy():
    jpg = legacy_bild(r'class="briefbogen"[^>]*><img src="data:image/jpeg;base64,([A-Za-z0-9+/=]+)"')
    png = legacy_bild(r'class="logo" src="data:image/png;base64,([A-Za-z0-9+/=]+)"')
    assert Image.open(IMG / "briefbogen.jpg").size == (1653, 2338)
    assert Image.open(IMG / "logo.png").size == (1200, 314)
    assert hashlib.sha256((IMG / "briefbogen.jpg").read_bytes()).hexdigest() == hashlib.sha256(jpg).hexdigest()
    assert hashlib.sha256((IMG / "logo.png").read_bytes()).hexdigest() == hashlib.sha256(png).hexdigest()
    assert (IMG / "qr.svg").read_text(encoding="utf-8").startswith("<svg")


def test_logo_weiss_fuer_den_dunklen_kopf():
    """CI-Redesign: Wort-Bildmarke in Weiss auf transparent (Spec 9), nur im Kopf der App, nicht im PDF."""
    bild = Image.open(IMG / "logo-weiss.png")
    assert bild.size == (1500, 417) and bild.mode == "RGBA"
    assert (IMG / "logo-weiss.png").stat().st_size < 20 * 1024
    alpha = bild.getchannel("A")
    assert alpha.getextrema()[0] == 0, "Hintergrund muss transparent sein"
    sichtbar = [px[:3] for px in bild.getdata() if px[3] > 200]
    assert sichtbar, "Logo ohne sichtbare Pixel"
    assert all(min(rgb) >= 220 for rgb in sichtbar), "sichtbare Pixel müssen hell (Weiss, #E7E6E6) sein"


@pytest.mark.parametrize(
    "datei,seite",
    [
        ("apple-touch-icon.png", 180),
        ("icon-192.png", 192),
        ("icon-512.png", 512),
        ("icon-maskable-512.png", 512),
    ],
)
def test_icons_grösse_und_deckend(datei, seite):
    bild = Image.open(ICONS / datei).convert("RGBA")
    assert bild.size == (seite, seite)
    assert bild.getchannel("A").getextrema() == (255, 255)


def test_icons_maskable_markierung_in_sicherheitszone():
    bild = Image.open(ICONS / "icon-maskable-512.png").convert("RGB")
    hintergrund = (0xE7, 0xE6, 0xE6)
    mitte = 256
    radius = 0.4 * 512
    ausserhalb = []
    farben = set()
    for y in range(512):
        for x in range(512):
            pixel = bild.getpixel((x, y))
            if pixel != hintergrund:
                farben.add(pixel)
                if math.hypot(x - mitte, y - mitte) > radius:
                    ausserhalb.append((x, y))
    assert farben, "Icon enthält keine Bildmarke"
    assert ausserhalb == []


def test_fonts_css_nur_relative_pfade():
    css = (ROOT / "css" / "fonts.css").read_text(encoding="utf-8")
    assert "http" not in css
    urls = re.findall(r'url\("?([^")]+)"?\)', css)
    assert len(urls) == 3
    for u in urls:
        assert (ROOT / "css" / u).resolve().exists(), u


def test_konturen_fuer_die_seitenleiste():
    """CI-Redesign Phase C: Kontur auf rund 1200 px Breite verkleinert (Spec 9), schwarze Linien mit 25 % Deckkraft auf transparent."""
    bild = Image.open(IMG / "konturen.png")
    assert bild.mode == "RGBA" and bild.width == 1200
    assert abs(bild.height / bild.width - 3531 / 2504) < 0.002, "Seitenverhältnis verzerrt"
    assert (IMG / "konturen.png").stat().st_size < 100 * 1024
    alpha_max = bild.getchannel("A").getextrema()[1]
    assert 60 <= alpha_max <= 100, f"Linien sollen rund 25 % Deckkraft haben, höchste Deckkraft {alpha_max}"
    dunkel = [px for px in bild.getdata() if px[3] > 20]
    assert dunkel and all(max(px[:3]) < 40 for px in dunkel), "Linien müssen schwarz sein"
