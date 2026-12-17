"""Hygiene vor dem Öffentlichmachen: keine Arbeitspfade, keine persönlichen Adressen, Pages ohne Jekyll."""
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ERLAUBTE_ADRESSEN = {"info@evenoment.ch", "noreply@anthropic.com"}
PLATZHALTER_DOMAINS = ("example.com", "example.org", ".invalid")
# Generierte, fremde oder binäre Dateien werden nicht durchsucht
AUSNAHMEN = ("vendor/", "legacy/", "assets/", "tests/fixtures/")


def versionierte_textdateien():
    ausgabe = subprocess.run(["git", "-C", str(ROOT), "ls-files", "-z"], capture_output=True, check=True).stdout
    for name in ausgabe.decode("utf-8").split("\0"):
        if not name or name.startswith(AUSNAHMEN):
            continue
        try:
            yield name, (ROOT / name).read_text(encoding="utf-8")
        except (UnicodeDecodeError, FileNotFoundError):
            continue


def test_keine_arbeitspfade_im_repo():
    treffer = [n for n, text in versionierte_textdateien() if "/tmp/claude" in text and n != "tests/py/test_repo_hygiene.py"]
    assert treffer == [], f"Arbeitspfad in: {treffer}"


def test_keine_persoenlichen_adressen_im_repo():
    adresse = re.compile(r"[A-Za-z0-9._-]+@[A-Za-z0-9-]+\.[a-z]{2,}")
    gefunden = {(n, a) for n, text in versionierte_textdateien() for a in adresse.findall(text) if a not in ERLAUBTE_ADRESSEN and not a.endswith(PLATZHALTER_DOMAINS)}
    assert gefunden == set(), f"Unerwartete Adressen: {sorted(gefunden)}"


def test_nojekyll_vorhanden():
    assert (ROOT / ".nojekyll").is_file(), "GitHub Pages soll die Dateien unverändert ausliefern (Datei .nojekyll)"


def test_technik_probe_ist_entfernt():
    """Die Technik-Probe war Wegwerfcode (Phase 1a) und gehört nicht mehr zur App."""
    assert not (ROOT / "js" / "probe").exists()
    assert not (ROOT / "css" / "probe.css").exists()
    ausgabe = subprocess.run(["git", "-C", str(ROOT), "ls-files"], capture_output=True, text=True, check=True).stdout.splitlines()
    assert [n for n in ausgabe if "/probe" in n or n.startswith("tests/e2e/scenarios/probe-")] == []
    for datei in ("index.html", "sw.js", "js/app.js", "css/form.css", "css/app.css"):
        text = (ROOT / datei).read_text(encoding="utf-8")
        assert "probe/" not in text and "probe.css" not in text and "Technik-Probe" not in text, datei


def test_robots_txt_sperrt_alles():
    inhalt = (ROOT / "robots.txt").read_text(encoding="utf-8").split()
    assert inhalt == ["User-agent:", "*", "Disallow:", "/"]


# Namen von Systemfenstern und Browsern, die das README nennt, die aber nicht in der App stehen
SYSTEMNAMEN = {"Abbrechen", "OK", "App installieren", "Hinzufügen"}


def test_readme_nennt_nur_vorhandene_knoepfe_und_keine_adresse():
    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    quellen = "".join((ROOT / d).read_text(encoding="utf-8") for d in ("js/schema.js", "js/app.js", "index.html"))
    fehlen = sorted(n for n in set(re.findall(r"«([^»]+)»", readme)) if n not in quellen and n not in SYSTEMNAMEN)
    assert fehlen == [], f"Im README genannt, in der App nicht vorhanden: {fehlen}"
    assert not re.search(r"https?://|github\.io", readme), "Das README nennt keine feste Adresse der App"
    assert not re.search(r"[\w.-]+@[\w-]+\.\w+", readme), "Keine E-Mail-Adressen im README"
    assert "ß" not in readme and not re.search(r"[–—·•]", readme), "Schweizer Schreibweise, keine Gedankenstriche"
