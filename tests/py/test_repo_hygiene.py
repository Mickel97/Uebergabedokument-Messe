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
