"""Wortgleichheit der geschützten Texte mit dem Legacy-Stand vom 07.10.2026."""
import copy
import importlib.util
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TOOL = ROOT / "tools" / "check_texte.py"
LEGACY = ROOT / "legacy" / "Standuebergabeprotokoll_EVENOMENT.html"

_spec = importlib.util.spec_from_file_location("check_texte", TOOL)
check_texte = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(check_texte)


def schema():
    return copy.deepcopy(check_texte.lade_schema())


def legacy():
    return LEGACY.read_text(encoding="utf-8")


def test_schema_ist_wortgleich_mit_legacy():
    r = subprocess.run([sys.executable, str(TOOL)], capture_output=True, text=True, cwd=ROOT)
    assert r.returncode == 0, r.stdout + r.stderr


def test_pruefung_ohne_aenderung_ist_leer():
    assert check_texte.pruefe(schema(), legacy(), []) == []


def test_pruefung_erkennt_geaenderten_gewerk_text():
    s = schema()
    s["GEWERKE"][2]["positionen"][0]["text"] = s["GEWERKE"][2]["positionen"][0]["text"].replace("Tische", "Tischli")
    abw = check_texte.pruefe(s, legacy(), [])
    assert len(abw) == 1 and "GEWERKE C" in abw[0], abw


def test_pruefung_erkennt_fehlenden_rechtstext_absatz():
    s = schema()
    s["RECHTSTEXT"].pop(1)
    abw = check_texte.pruefe(s, legacy(), [])
    assert any("RECHTSTEXT" in a for a in abw), abw


def test_pruefung_erkennt_geaenderte_feldbeschriftung_und_abschnittstitel():
    s = schema()
    s["FELDER"]["halle"]["label"] = "Hallenname"
    s["ABSCHNITTE"][5]["titel"] = "Maengel"
    abw = check_texte.pruefe(s, legacy(), [])
    assert any("FELDER halle" in a for a in abw) and any("ABSCHNITTE 06" in a for a in abw), abw


def test_pruefung_erkennt_geaenderten_entscheid_text():
    s = schema()
    s["ENTSCHEIDE"][1]["text"] += " Zusatz."
    abw = check_texte.pruefe(s, legacy(), [])
    assert any("ENTSCHEIDE vorbehalt" in a for a in abw), abw


def test_freigabe_unterdrueckt_abweichung():
    s = schema()
    s["FELDER"]["halle"]["label"] = "Hallenname"
    assert check_texte.pruefe(s, legacy(), ["FELDER halle"]) == []


def test_pruefung_erkennt_zusaetzlichen_abschnitt_und_falsche_reihenfolge():
    s = schema()
    s["ABSCHNITTE"].append({"nr": "10", "id": "extra", "titel": "Zusatz"})
    assert any("ABSCHNITTE" in a for a in check_texte.pruefe(s, legacy(), []))
    s = schema()
    s["ABSCHNITTE"][0], s["ABSCHNITTE"][1] = s["ABSCHNITTE"][1], s["ABSCHNITTE"][0]
    assert any("ABSCHNITTE" in a for a in check_texte.pruefe(s, legacy(), []))


def test_pruefung_erkennt_zusaetzliches_feld_und_zusaetzliche_abnahme():
    s = schema()
    s["FELDER"]["neues_feld"] = {"label": "Neu", "typ": "text"}
    assert any("FELDER neues_feld" in a for a in check_texte.pruefe(s, legacy(), []))
    s = schema()
    s["ENTSCHEIDE"].append({"wert": "x", "titel": "Zusatz", "text": "Zusatz"})
    assert any("ENTSCHEIDE" in a for a in check_texte.pruefe(s, legacy(), []))


def test_pruefung_erkennt_falsche_oder_doppelte_ids_und_reihenfolge_der_gewerke():
    s = schema()
    s["GEWERKE"][0]["positionen"][1]["id"] = "A09"
    assert any("IDs" in a for a in check_texte.pruefe(s, legacy(), [])), "falsche Positions-ID"
    s = schema()
    s["UNTERLAGEN"][2]["id"] = "U07"
    assert any("UNTERLAGEN IDs" in a for a in check_texte.pruefe(s, legacy(), [])), "falsche Unterlagen-ID"
    s = schema()
    s["GEWERKE"][0], s["GEWERKE"][1] = s["GEWERKE"][1], s["GEWERKE"][0]
    assert any("GEWERKE" in a for a in check_texte.pruefe(s, legacy(), [])), "Reihenfolge der Gewerke"
