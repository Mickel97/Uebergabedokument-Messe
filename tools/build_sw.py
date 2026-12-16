#!/usr/bin/env python3
"""Schreibt Dateiliste und Inhalts-Hash in sw.js und die Versionsnummer in js/version.js.

Aufruf:
    python3 tools/build_sw.py --label 1a            sw.js und js/version.js neu schreiben
    python3 tools/build_sw.py --label 1a --check    nur prüfen, Exit-Code 1 wenn nicht aktuell

Die Liste steht direkt in sw.js zwischen /*PRECACHE-START*/ und /*PRECACHE-END*/.
Eine separate Listen-Datei könnte aus dem HTTP-Cache kommen (GitHub Pages: max-age=600).
Der Hash entsteht aus Pfad und Inhalt jeder Datei, nicht nur aus der Dateiliste.
"""
from __future__ import annotations

import argparse
import hashlib
import os
import subprocess
import sys
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
START = "/*PRECACHE-START*/"
ENDE = "/*PRECACHE-END*/"
VERSION_JS = "js/version.js"

AUSGESCHLOSSENE_ORDNER = {"legacy", "docs", "tools", "tests", "_referenz", "node_modules"}
AUSGESCHLOSSENE_DATEIEN = {"CLAUDE.md", "package.json", "package-lock.json", "sw.js"}


def _ausgeschlossen(rel: Path) -> bool:
    teile = rel.parts
    if teile[0] in AUSGESCHLOSSENE_ORDNER:
        return True
    # Versteckte Dateien und Ordner (.git, .gitignore, .github, .claude, .DS_Store)
    if any(t.startswith(".") for t in teile):
        return True
    if len(teile) == 1 and (teile[0] in AUSGESCHLOSSENE_DATEIEN or teile[0].startswith("README")):
        return True
    return False


def collect_files(root: Path) -> list[str]:
    """Alle Dateien, die der Service Worker vorab speichert, als sortierte relative POSIX-Pfade."""
    root = Path(root)
    aus = []
    for ordner, unterordner, dateien in os.walk(root):
        basis = Path(ordner).relative_to(root)
        # Ausgeschlossene Ordner gar nicht erst betreten (im Haupt-Checkout liegen Worktrees unter .claude/)
        unterordner[:] = [u for u in unterordner if not _ausgeschlossen(basis / u)]
        for d in dateien:
            rel = basis / d
            if not _ausgeschlossen(rel):
                aus.append(rel.as_posix())
    return sorted(aus)


def _split_sw(text: str) -> tuple[str, str]:
    """Teilt sw.js in den Teil vor dem Block (inklusive START) und nach dem Block (ab ENDE)."""
    if text.count(START) != 1 or text.count(ENDE) != 1 or text.index(START) > text.index(ENDE):
        raise ValueError(f"sw.js braucht genau einmal {START} und danach {ENDE}")
    vor, rest = text.split(START, 1)
    _, nach = rest.split(ENDE, 1)
    return vor + START, ENDE + nach


def content_hash(root: Path, files: list[str]) -> str:
    """8 Hexzeichen SHA-256 über Pfad und Inhalt jeder Datei (ohne js/version.js).

    Zusätzlich fliesst die Logik von sw.js ein (ohne den generierten Block), damit eine
    Änderung am Service Worker selbst ebenfalls eine neue Version ergibt.
    """
    root = Path(root)
    h = hashlib.sha256()

    def eintrag(name: str, daten: bytes) -> None:
        kopf = name.encode("utf-8")
        h.update(len(kopf).to_bytes(4, "big") + kopf)
        h.update(len(daten).to_bytes(8, "big") + daten)

    for name in sorted(files):
        if name == VERSION_JS:
            continue
        eintrag(name, (root / name).read_bytes())
    sw = root / "sw.js"
    if sw.exists():
        vor, nach = _split_sw(sw.read_text(encoding="utf-8"))
        eintrag("sw.js", (vor + nach).encode("utf-8"))
    return h.hexdigest()[:8]


def _js_string(s: str) -> str:
    return "'" + s.replace("\\", "\\\\").replace("'", "\\'") + "'"


def _render(root: Path, label: str) -> tuple[str, str, str]:
    """Berechnet Version, neuen Inhalt von sw.js und von js/version.js, ohne zu schreiben."""
    root = Path(root)
    files = collect_files(root)
    if VERSION_JS not in files:
        files = sorted(files + [VERSION_JS])
    hsh = content_hash(root, files)
    version = f"{label}-{hsh}"
    urls = ["./"] + ["./" + quote(f, safe="/") for f in files]
    block = "\n".join(
        [
            "",
            "// Generiert von tools/build_sw.py, nicht von Hand ändern.",
            f"const CACHE = {_js_string('uebergabe-' + hsh)};",
            "const FILES = [",
            *[f"  {_js_string(u)}," for u in urls],
            "];",
            "",
        ]
    )
    vor, nach = _split_sw((root / "sw.js").read_text(encoding="utf-8"))
    sw_neu = vor + block + nach
    version_js = (
        "// Generiert von tools/build_sw.py, nicht von Hand ändern.\n"
        f"export const VERSION = {_js_string(version)};\n"
    )
    return version, sw_neu, version_js


def build(root: Path, label: str) -> str:
    """Schreibt sw.js und js/version.js und gibt die Version zurück, z. B. «1a-3f2a9c01»."""
    root = Path(root)
    version, sw_neu, version_js = _render(root, label)
    ziel_version = root / VERSION_JS
    ziel_version.parent.mkdir(parents=True, exist_ok=True)
    # Zuerst version.js schreiben: ihr Inhalt fliesst nicht in den Hash ein.
    _schreiben(ziel_version, version_js)
    _schreiben(root / "sw.js", sw_neu)
    return version


def _schreiben(pfad: Path, text: str) -> None:
    daten = text.encode("utf-8")
    if not pfad.exists() or pfad.read_bytes() != daten:
        pfad.write_bytes(daten)


def is_current(root: Path, label: str) -> bool:
    """True, wenn sw.js und js/version.js genau dem entsprechen, was build() schreiben würde."""
    root = Path(root)
    try:
        _, sw_neu, version_js = _render(root, label)
    except (ValueError, FileNotFoundError):
        return False
    ver = root / VERSION_JS
    if not ver.exists():
        return False
    return (root / "sw.js").read_bytes() == sw_neu.encode("utf-8") and ver.read_bytes() == version_js.encode("utf-8")


def untracked_in_precache(root: Path) -> list[str]:
    """Dateien, die im Precache stehen würden, aber nicht von git versioniert sind.

    Auf GitHub Pages gibt es sie nicht (404), dann scheitert die Installation des Service Workers
    und die App läuft nirgends offline. Leere Liste, wenn root kein git-Arbeitsverzeichnis ist.
    """
    root = Path(root)
    try:
        ausgabe = subprocess.run(["git", "-C", str(root), "ls-files", "-z"], capture_output=True, check=True).stdout
    except (OSError, subprocess.CalledProcessError):
        return []
    versioniert = {n for n in ausgabe.decode("utf-8").split("\0") if n}
    return [f for f in collect_files(root) if f not in versioniert]


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--label", required=True, help="Kennung der Phase, z. B. 1a")
    parser.add_argument("--root", type=Path, default=ROOT, help="Wurzel des Repos (für Tests)")
    parser.add_argument("--check", action="store_true", help="nur prüfen, nichts schreiben")
    args = parser.parse_args(argv)
    if args.check:
        if not is_current(args.root, args.label):
            print(
                f"sw.js oder js/version.js ist nicht aktuell. Bitte «python3 tools/build_sw.py --label {args.label}» ausführen.",
                file=sys.stderr,
            )
            return 1
        lose = untracked_in_precache(args.root)
        if lose:
            print(
                "Diese Dateien stehen im Precache, sind aber nicht committet (auf GitHub Pages gäbe es 404 und der Precache scheitert): "
                + ", ".join(lose),
                file=sys.stderr,
            )
            return 1
        print("sw.js und js/version.js sind aktuell.")
        return 0
    print(build(args.root, args.label))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
