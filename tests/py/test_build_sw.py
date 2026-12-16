"""Tests für tools/build_sw.py (Phase 1a, Task 3): Dateiliste, Inhalts-Hash, sw.js und js/version.js."""
import importlib.util
import re
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
TOOL = ROOT / "tools" / "build_sw.py"

_spec = importlib.util.spec_from_file_location("build_sw", TOOL)
build_sw = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(build_sw)

SW_VORLAGE = """// Service Worker (Testvorlage)
/*PRECACHE-START*/
const CACHE = 'uebergabe-00000000';
const FILES = [];
/*PRECACHE-END*/
self.addEventListener('fetch', () => {});
"""


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    """Kleines Repo mit allen Arten von Dateien, die ein- oder ausgeschlossen werden."""
    dateien = {
        "index.html": "<!DOCTYPE html><title>T</title>",
        "manifest.webmanifest": "{}",
        "css/app.css": "body{}",
        "js/app.js": "export function start(){}",
        "js/version.js": "export const VERSION = 'alt';\n",
        "js/probe/index.js": "export function mountProbe(){}",
        "assets/fonts/Inter-400.woff2": "\x00\x01",
        "vendor/pdfmake.min.js": "/* pdfmake */",
        "legacy/Standuebergabeprotokoll_EVENOMENT.html": "<html>",
        "docs/plan.md": "# Plan",
        "tools/build_sw.py": "# tool",
        "tests/py/test_x.py": "",
        "_referenz/agb.pdf": "geheim",
        ".gitignore": "_referenz/",
        ".github/workflows/x.yml": "",
        ".claude/worktrees/w/index.html": "",
        "node_modules/x/index.js": "",
        "CLAUDE.md": "# Briefing",
        "package.json": "{}",
        "README.md": "# Lies mich",
        "sw.js": SW_VORLAGE,
    }
    for name, inhalt in dateien.items():
        p = tmp_path / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(inhalt, encoding="utf-8")
    return tmp_path


def test_collect_files_schliesst_aus(repo):
    files = build_sw.collect_files(repo)
    assert files == sorted(files)
    for drin in ["index.html", "manifest.webmanifest", "css/app.css", "js/app.js", "js/version.js",
                 "js/probe/index.js", "assets/fonts/Inter-400.woff2", "vendor/pdfmake.min.js"]:
        assert drin in files, drin
    for f in files:
        assert not f.startswith(("legacy/", "docs/", "tools/", "tests/", "_referenz/", "node_modules/", ".")), f
        assert "/." not in f, f
    for raus in ["CLAUDE.md", "package.json", "README.md", "sw.js"]:
        assert raus not in files, raus


def test_collect_files_im_echten_repo():
    files = build_sw.collect_files(ROOT)
    for drin in ["index.html", "js/version.js", "assets/fonts/Inter-400.woff2", "assets/img/logo.png"]:
        assert drin in files, drin
    assert not any(f.startswith(("legacy/", "docs/", "tools/", "tests/")) for f in files)


def test_hash_stabil(repo):
    files = build_sw.collect_files(repo)
    h1 = build_sw.content_hash(repo, files)
    h2 = build_sw.content_hash(repo, files)
    assert h1 == h2
    assert re.fullmatch(r"[0-9a-f]{8}", h1)


def test_hash_aendert_sich_bei_css_aenderung(repo):
    files = build_sw.collect_files(repo)
    vorher = build_sw.content_hash(repo, files)
    with open(repo / "css/app.css", "a", encoding="utf-8") as f:
        f.write("/* x */")
    assert build_sw.content_hash(repo, files) != vorher


def test_hash_aendert_sich_bei_umbenennung(repo):
    vorher = build_sw.content_hash(repo, build_sw.collect_files(repo))
    (repo / "css/app.css").rename(repo / "css/haupt.css")
    assert build_sw.content_hash(repo, build_sw.collect_files(repo)) != vorher


def test_hash_unabhaengig_von_legacy_und_version_js(repo):
    files = build_sw.collect_files(repo)
    vorher = build_sw.content_hash(repo, files)
    (repo / "legacy/Standuebergabeprotokoll_EVENOMENT.html").write_text("<html>neu", encoding="utf-8")
    (repo / "js/version.js").write_text("export const VERSION = 'anders';\n", encoding="utf-8")
    (repo / "docs/plan.md").write_text("# geändert", encoding="utf-8")
    assert build_sw.content_hash(repo, build_sw.collect_files(repo)) == vorher


def test_build_schreibt_cache_und_version(repo):
    version = build_sw.build(repo, "1a")
    m = re.fullmatch(r"1a-([0-9a-f]{8})", version)
    assert m
    sw = (repo / "sw.js").read_text(encoding="utf-8")
    assert f"const CACHE = 'uebergabe-{m.group(1)}';" in sw
    assert (repo / "js/version.js").read_text(encoding="utf-8").strip().endswith(
        f"export const VERSION = '{version}';")
    # Teile ausserhalb der Marker bleiben unverändert
    assert sw.startswith("// Service Worker (Testvorlage)\n/*PRECACHE-START*/")
    assert sw.endswith("/*PRECACHE-END*/\nself.addEventListener('fetch', () => {});\n")


def test_build_ist_idempotent(repo):
    v1 = build_sw.build(repo, "1a")
    sw1 = (repo / "sw.js").read_bytes()
    ver1 = (repo / "js/version.js").read_bytes()
    v2 = build_sw.build(repo, "1a")
    assert v1 == v2
    assert (repo / "sw.js").read_bytes() == sw1
    assert (repo / "js/version.js").read_bytes() == ver1


def test_sw_enthaelt_wurzel_eintrag(repo):
    build_sw.build(repo, "1a")
    sw = (repo / "sw.js").read_text(encoding="utf-8")
    block = sw.split("/*PRECACHE-START*/", 1)[1].split("/*PRECACHE-END*/", 1)[0]
    eintraege = re.findall(r"'([^']*)'", block.split("FILES", 1)[1])
    assert eintraege[0] == "./"
    assert "./index.html" in eintraege
    assert "./js/version.js" in eintraege
    assert all(e.startswith("./") for e in eintraege)
    assert not any("legacy" in e or "CLAUDE" in e for e in eintraege)


def test_sw_logik_aendert_hash(repo):
    """Eine Änderung an sw.js ausserhalb des Blocks ergibt eine neue Version (sonst gleiche Versionsanzeige)."""
    v1 = build_sw.build(repo, "1a")
    sw = (repo / "sw.js").read_text(encoding="utf-8")
    (repo / "sw.js").write_text(sw + "// neue Logik\n", encoding="utf-8")
    assert build_sw.build(repo, "1a") != v1


def test_is_current(repo):
    assert build_sw.is_current(repo, "1a") is False
    build_sw.build(repo, "1a")
    assert build_sw.is_current(repo, "1a") is True
    assert build_sw.is_current(repo, "1b") is False
    with open(repo / "css/app.css", "a", encoding="utf-8") as f:
        f.write("/* x */")
    assert build_sw.is_current(repo, "1a") is False


def test_check_cli_schreibt_nichts(repo):
    sw_vorher = (repo / "sw.js").read_bytes()
    ver_vorher = (repo / "js/version.js").read_bytes()
    r = subprocess.run([sys.executable, str(TOOL), "--root", str(repo), "--label", "1a", "--check"],
                       capture_output=True, text=True)
    assert r.returncode == 1
    assert "nicht aktuell" in (r.stdout + r.stderr)
    assert (repo / "sw.js").read_bytes() == sw_vorher
    assert (repo / "js/version.js").read_bytes() == ver_vorher
    r = subprocess.run([sys.executable, str(TOOL), "--root", str(repo), "--label", "1a"],
                       capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    r = subprocess.run([sys.executable, str(TOOL), "--root", str(repo), "--label", "1a", "--check"],
                       capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr


def test_ohne_marker_fehler(repo):
    (repo / "sw.js").write_text("// ohne Marker\n", encoding="utf-8")
    with pytest.raises(ValueError):
        build_sw.build(repo, "1a")


def test_echtes_repo_ist_aktuell():
    """Freigabeprüfung: sw.js und js/version.js passen zum Stand der Dateien."""
    assert build_sw.is_current(ROOT, "1a"), "python3 tools/build_sw.py --label 1a ausführen"


def _git(repo: Path, *args: str) -> None:
    subprocess.run(["git", "-C", str(repo), "-c", "user.name=t", "-c", "user.email=t@t.invalid", *args],
                   check=True, capture_output=True)


def test_nicht_committete_dateien_im_precache_werden_erkannt(repo):
    _git(repo, "init", "-q")
    (repo / "css/extra.css").write_text("x{}", encoding="utf-8")
    _git(repo, "add", "--", "index.html", "manifest.webmanifest", "css/app.css", "js", "assets", "vendor", "sw.js")
    _git(repo, "commit", "-q", "-m", "start")
    assert build_sw.untracked_in_precache(repo) == ["css/extra.css"]


def test_check_meldet_nicht_committete_dateien_trotz_aktuellem_stand(repo):
    _git(repo, "init", "-q")
    (repo / "css/extra.css").write_text("x{}", encoding="utf-8")
    build_sw.build(repo, "1a")
    _git(repo, "add", "--", "index.html", "manifest.webmanifest", "css/app.css", "js", "assets", "vendor", "sw.js")
    _git(repo, "commit", "-q", "-m", "start")
    assert build_sw.is_current(repo, "1a") is True
    r = subprocess.run([sys.executable, str(TOOL), "--root", str(repo), "--label", "1a", "--check"], capture_output=True, text=True)
    assert r.returncode == 1
    assert "nicht committet" in (r.stdout + r.stderr)
    assert "css/extra.css" in (r.stdout + r.stderr)


def test_ohne_git_gibt_es_keine_nicht_committeten_dateien(repo):
    assert build_sw.untracked_in_precache(repo) == []


def test_echtes_repo_hat_keine_nicht_committeten_dateien_im_precache():
    assert build_sw.untracked_in_precache(ROOT) == [], "Datei committen oder löschen, sonst scheitert der Precache auf GitHub Pages"
