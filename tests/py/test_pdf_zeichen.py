"""Die Zeichen, die js/probe/pdf.js als unterstützt ansieht, müssen in der eingebetteten Inter liegen (Phase 1a, Task 5)."""
import re
import sys
from pathlib import Path

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))
import make_assets  # noqa: E402

PDF_JS = ROOT / "js" / "probe" / "pdf.js"


def bereiche_aus_js() -> set[int]:
    quelle = PDF_JS.read_text(encoding="utf-8")
    treffer = re.search(r"export const UNTERSTUETZTE_BEREICHE = \[(.*?)\];", quelle, re.S)
    assert treffer, "UNTERSTUETZTE_BEREICHE nicht gefunden"
    paare = re.findall(r"\[\s*(0x[0-9A-Fa-f]+)\s*,\s*(0x[0-9A-Fa-f]+)\s*\]", treffer.group(1))
    assert paare
    punkte: set[int] = set()
    for von, bis in paare:
        assert int(von, 16) <= int(bis, 16)
        punkte.update(range(int(von, 16), int(bis, 16) + 1))
    return punkte


def cmap(name: str) -> set[int]:
    return set(TTFont(ROOT / "assets" / "fonts" / f"{name}.ttf").getBestCmap())


def test_bereiche_liegen_in_unicodes_der_teilmenge():
    assert bereiche_aus_js() <= set(make_assets.UNICODES)


def test_bereiche_entsprechen_unicodes_soweit_inter_sie_enthaelt():
    # Inter hat für zwei Codepunkte aus UNICODES keine Glyphe (U+00AD weiches Trennzeichen, U+0149 ŉ).
    # Diese würden im PDF als leere Kästchen erscheinen und gelten deshalb als nicht unterstützt.
    erwartet = set(make_assets.UNICODES) & cmap("Inter-400") & cmap("Inter-700")
    assert bereiche_aus_js() == erwartet


def test_nur_die_bekannten_luecken_fehlen():
    assert set(make_assets.UNICODES) - bereiche_aus_js() == {0x00AD, 0x0149}
