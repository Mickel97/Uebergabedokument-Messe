"""PDF-Dokument (Phase 2, Task 2): Wortgleichheit der geschützten Texte im PDF gegen js/schema.js.

Die PDF werden mit derselben Dokumentbeschreibung (js/pdf/dokument.js) und pdfmake aus vendor/ in Node erzeugt,
damit der Test ohne Browser läuft. Liegen zusätzlich die Dateien des Browser-Szenarios
(node tests/e2e/run.cjs pdf-protokoll, Ordner <tmp>/uebergabe-pdf-protokoll/) vor, werden sie genauso geprüft.
"""
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import pytest
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))
import check_texte  # noqa: E402

E2E_ORDNER = Path(tempfile.gettempdir()) / "uebergabe-pdf-protokoll"
E2E_VORLAGE = Path(tempfile.gettempdir()) / "uebergabe-pdf-vorlage" / "vorlage.pdf"

ERZEUGER = r"""
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const [root, ziel] = process.argv.slice(2);
globalThis.window = globalThis;
new Function(fs.readFileSync(path.join(root, 'vendor/pdfmake.min.js'), 'utf8')).call(globalThis);
const pm = globalThis.pdfMake;
const imp = (p) => import(pathToFileURL(path.join(root, p)).href);
const { buildDokument } = await imp('js/pdf/dokument.js');
const fx = await imp('tests/fixtures/beispiel.js');
const datei = (p) => fs.readFileSync(path.join(root, 'assets', p));
const vfs = {};
for (const s of ['Inter-400.ttf', 'Inter-700.ttf', 'ReemKufi-700.ttf']) vfs[s] = { data: datei('fonts/' + s) };
pm.addVirtualFileSystem(vfs);
pm.setFonts({
  Inter: { normal: 'Inter-400.ttf', bold: 'Inter-700.ttf', italics: 'Inter-400.ttf', bolditalics: 'Inter-700.ttf' },
  ReemKufi: { normal: 'ReemKufi-700.ttf', bold: 'ReemKufi-700.ttf', italics: 'ReemKufi-700.ttf', bolditalics: 'ReemKufi-700.ttf' },
});
const assets = {
  briefbogen: 'data:image/jpeg;base64,' + datei('img/briefbogen.jpg').toString('base64'),
  logo: 'data:image/png;base64,' + datei('img/logo.png').toString('base64'),
  qr: datei('img/qr.svg').toString('utf8'),
};
// beispiel.pdf: alle 13 Gewerke bearbeitet; beispiel-teil.pdf: nur A bis E bearbeitet, F bis M fallen weg; leeres.pdf: kein Gewerk bearbeitet
const protokolle = { beispiel: fx.beispielMitAllenGewerken(), 'beispiel-teil': fx.beispielProtokoll(), leeres: fx.leeresProtokoll(), extrem: fx.extremProtokoll() };
for (const [name, protokoll] of Object.entries(protokolle)) {
  const { definition } = buildDokument({ protokoll, assets, zeit: new Date(2026, 11, 17, 10, 15) });
  fs.writeFileSync(path.join(ziel, name + '.pdf'), Buffer.from(await pm.createPdf(definition).getBuffer()));
}
// Fotos: Mängel mit 0, 1, 4 und 3 Fotos (Phase 3, Task 3)
const fo = await imp('tests/fixtures/fotos.js');
const p = fx.belegeAlleGewerke(fx.fotoProtokoll([0, 1, 4, 3]));
const fotos = Object.fromEntries(p.maengel.flatMap((m) => m.fotos ?? []).map((f) => [f.id, fo.fotoDatenUrl(fo.fotoNummer(f.id))]));
const { definition } = buildDokument({ protokoll: p, assets: { ...assets, fotos }, zeit: new Date(2026, 11, 17, 10, 15) });
fs.writeFileSync(path.join(ziel, 'fotos.pdf'), Buffer.from(await pm.createPdf(definition).getBuffer()));
// Abgeschlossen (Phase 4, Task 2): Sperrvermerk mit festem lockedAt, ohne lockedAt der Satz ohne Datum
const pa = fx.beispielMitAllenGewerken();
pa.status = 'abgeschlossen';
pa.lockedAt = new Date(2026, 11, 17, 11, 8).toISOString();
const da = buildDokument({ protokoll: pa, assets, zeit: new Date(2026, 11, 17, 10, 15) }).definition;
fs.writeFileSync(path.join(ziel, 'abgeschlossen.pdf'), Buffer.from(await pm.createPdf(da).getBuffer()));
delete pa.lockedAt;
const dn = buildDokument({ protokoll: pa, assets, zeit: new Date(2026, 11, 17, 10, 15) }).definition;
fs.writeFileSync(path.join(ziel, 'abgeschlossen-ohne-zeit.pdf'), Buffer.from(await pm.createPdf(dn).getBuffer()));
// Leere Druckvorlage (Phase 5, Task 1): aus demselben Schema, ein ausgefülltes Protokoll darf nichts beitragen
const dv = buildDokument({ protokoll: fx.beispielProtokoll(), assets, zeit: new Date(2026, 11, 17, 10, 15), vorlage: true }).definition;
fs.writeFileSync(path.join(ziel, 'vorlage.pdf'), Buffer.from(await pm.createPdf(dv).getBuffer()));
"""


def einheitlich(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


def pdftext(datei: Path) -> str:
    return subprocess.run(["pdftotext", "-raw", "-enc", "UTF-8", str(datei), "-"], capture_output=True, text=True, check=True).stdout


@pytest.fixture(scope="module")
def schema() -> dict:
    return check_texte.lade_schema()


@pytest.fixture(scope="module")
def node_pdf(tmp_path_factory) -> Path:
    if not shutil.which("node") or not shutil.which("pdftotext"):
        pytest.skip("node oder pdftotext fehlt")
    ordner = tmp_path_factory.mktemp("pdf")
    skript = ordner / "erzeuge.mjs"
    skript.write_text(ERZEUGER, encoding="utf-8")
    subprocess.run(["node", str(skript), str(ROOT), str(ordner)], check=True, capture_output=True, text=True)
    return ordner


ALLE_GEWERKE = "ABCDEFGHIJKLM"


def geschuetzte_texte(schema: dict, ausgefuellt: bool = True, gewerke: str = ALLE_GEWERKE) -> list[str]:
    """Alle geschützten Texte, die im PDF stehen müssen, so wie sie gesetzt werden (Titel und Labels in Versalien).

    Ohne Mängel und Nachbestellungen (ausgefuellt=False) fehlen deren Feldbeschriftungen und Spaltenköpfe.
    gewerke: Kennbuchstaben der Gewerke, die im PDF stehen (das PDF lässt Gewerke ohne Auswahl oder mit lauter n.A. weg)."""
    gross = str.upper
    soll = [r["titel"] + " " + r["text"] if r.get("titel") else r["text"] for r in schema["RECHTSTEXT"]]
    for e in schema["ENTSCHEIDE"]:
        soll += [gross(e["titel"]), e["text"]]
    for g in schema["GEWERKE"]:
        if g["code"] not in gewerke:
            continue
        soll.append(gross(g["titel"]))
        soll += [p["text"] for p in g["positionen"]]
    soll += [u["text"] for u in schema["UNTERLAGEN"]]
    soll += [s["beschreibung"] for s in schema["STATUS"]] + [s["label"] for s in schema["STATUS"]]
    soll += [p["text"] for p in schema["PRIORITAETEN"]]
    soll += [a["nr"] + " " + gross(a["titel"]) for a in schema["ABSCHNITTE"]]
    soll += [gross(f["label"]) for f in schema["FELDER"].values()]
    if ausgefuellt:
        soll += [gross(t) for t in schema["MANGEL_FELDER"].values()]
    t = schema["TEXTE"]
    soll += [t["untertitel"], t["grundlage"], t["hinweisNachbestellungen"], gross(t["prioTitel"]), gross(t["anwesende"]),
             gross(t["kopfKunde"]), gross(t["kopfEvenoment"]), gross(t["sigKunde"]), gross(t["sigEvenoment"])]
    soll += [gross(s) for s in t["anwesendeSpalten"] + t["schluesselSpalten"] + (t["nachbestSpalten"] if ausgefuellt else [])]
    return soll


def sammelzeile(schema: dict, weggelassen: str, schluessel: str = "pdfGewerkeOhneAuswahl") -> str:
    """Die Zeile unter der Checkliste, die die weggelassenen Gewerke nennt."""
    namen = ", ".join(f'{g["code"]} {g["titel"]}' for g in schema["GEWERKE"] if g["code"] in weggelassen)
    return schema["APP_TEXTE"][schluessel].replace("{liste}", namen)


def weggelassene_fehlen_nicht_im_pdf(text: str, schema: dict, gewerke: str) -> list[str]:
    """Titel und Positionen der Gewerke, die nicht im PDF stehen sollen, aber stehen (die Sammelzeile zählt nicht mit)."""
    weg = "".join(c for c in ALLE_GEWERKE if c not in gewerke)
    flach = einheitlich(text)
    if weg:
        zeile = einheitlich(sammelzeile(schema, weg))
        assert zeile in flach, f"Sammelzeile fehlt: {zeile}"
        flach = flach.replace(zeile, "")
    else:
        assert "Ohne Auswahl:" not in flach and "Nicht Teil des Auftrags (n.A.):" not in flach
    gefunden = []
    for g in schema["GEWERKE"]:
        if g["code"] in gewerke:
            continue
        gefunden += [s for s in [g["titel"].upper()] + [p["text"] for p in g["positionen"]] if einheitlich(s) in flach]
    return gefunden


def fehlende(text: str, soll: list[str]) -> list[str]:
    flach = einheitlich(text)
    return [s for s in soll if einheitlich(s) not in flach]


def test_beispiel_enthaelt_alle_geschuetzten_texte_wortgleich(node_pdf, schema):
    text = pdftext(node_pdf / "beispiel.pdf")
    assert fehlende(text, geschuetzte_texte(schema)) == []
    assert weggelassene_fehlen_nicht_im_pdf(text, schema, ALLE_GEWERKE) == []


def test_gewerke_ohne_auswahl_fehlen_im_pdf_und_eine_zeile_nennt_sie(node_pdf, schema):
    text = pdftext(node_pdf / "beispiel-teil.pdf")
    assert fehlende(text, geschuetzte_texte(schema, gewerke="ABCDE")) == []
    assert weggelassene_fehlen_nicht_im_pdf(text, schema, "ABCDE") == []


def test_leeres_protokoll_enthaelt_alle_geschuetzten_texte(node_pdf, schema):
    text = pdftext(node_pdf / "leeres.pdf")
    assert fehlende(text, geschuetzte_texte(schema, ausgefuellt=False, gewerke="")) == []
    assert weggelassene_fehlen_nicht_im_pdf(text, schema, "") == []
    # Bemerkung zum Gewerk erscheint nur, wenn sie ausgefüllt ist
    assert schema["TEXTE"]["platzhalterBemerkungZu"].upper() not in text


def test_extremprotokoll_verliert_keine_eingaben(node_pdf):
    flach = einheitlich(pdftext(node_pdf / "extrem.pdf"))
    for n in range(1, 31):
        assert f"Zeile {n} mit längerem Text zur Vereinbarung." in flach
    for n in range(1, 21):
        assert f"Mangel {n}:" in flach
    assert "W" * 80 in flach.replace(" ", "")
    assert "?????? Łukasz Šimić ?" in flach


def test_fotos_aendern_keine_geschuetzten_texte(node_pdf, schema):
    text = pdftext(node_pdf / "fotos.pdf")
    assert fehlende(text, geschuetzte_texte(schema)) == []
    for n in range(1, 9):
        assert f"Bildtext {n}" in text
    fotos = [z.split() for z in subprocess.run(["pdfimages", "-list", str(node_pdf / "fotos.pdf")], capture_output=True, text=True, check=True).stdout.splitlines()[2:]]
    fotos = [z for z in fotos if z[2] == "image" and (z[3], z[4]) in {("800", "600"), ("600", "800"), ("600", "600")}]
    assert len(fotos) == 8 and all(z[8] == "jpeg" for z in fotos)


def test_abgeschlossen_zeigt_sperrvermerk_statt_entwurf(node_pdf, schema):
    a = schema["APP_TEXTE"]
    satz = a["sperrvermerk"].replace("{datum}", "17.12.2026").replace("{zeit}", "11:08")
    text = pdftext(node_pdf / "abgeschlossen.pdf")
    assert fehlende(text, geschuetzte_texte(schema)) == []
    assert a["sperrLabel"].upper() in text
    # -raw trennt «17.12.2026» in zwei Textläufe (wie bei der Stand-Zeile), den Satz deshalb im Standardmodus prüfen
    standard = subprocess.run(["pdftotext", "-enc", "UTF-8", str(node_pdf / "abgeschlossen.pdf"), "-"], capture_output=True, text=True, check=True).stdout
    assert einheitlich(satz) in einheitlich(standard)
    assert a["entwurfHinweis"].upper() not in text and "ENTWURF" not in text
    entwurf = pdftext(node_pdf / "beispiel.pdf")
    assert a["entwurfHinweis"].upper() in entwurf and a["sperrLabel"].upper() not in entwurf
    ohne = einheitlich(pdftext(node_pdf / "abgeschlossen-ohne-zeit.pdf"))
    assert a["sperrLabel"].upper() in ohne
    assert einheitlich(a["sperrvermerk"].replace(" am {datum} um {zeit}", "")) in ohne


# Gewerke, die im PDF des Browser-Szenarios stehen (die übrigen fallen weg und werden in einer Zeile genannt)
BROWSER_GEWERKE = {
    "beispiel": "ABCDE", "beispiel-alle-gewerke": ALLE_GEWERKE, "leer": "", "extrem": ALLE_GEWERKE,
    "fotos-gemischt": "ABCDE", "fotos-10": "ABCDE", "abgeschlossen-fotos": "ABCDE",
}


@pytest.mark.parametrize("name", list(BROWSER_GEWERKE))
def test_pdf_aus_dem_browser_szenario(name, schema):
    datei = E2E_ORDNER / f"{name}.pdf"
    if not datei.exists():
        pytest.skip(f"{datei} fehlt: zuerst node tests/e2e/run.cjs pdf-protokoll ausführen")
    text = pdftext(datei)
    assert fehlende(text, geschuetzte_texte(schema, ausgefuellt=name != "leer", gewerke=BROWSER_GEWERKE[name])) == []
    assert weggelassene_fehlen_nicht_im_pdf(text, schema, BROWSER_GEWERKE[name]) == []


def pruefe_vorlage(datei: Path, schema: dict) -> None:
    text = pdftext(datei)
    soll = geschuetzte_texte(schema) + schema["SCHLUESSEL_VORGABEN"]
    soll += [(schema["TEXTE"]["platzhalterBemerkungZu"] + " " + g["titel"]).upper() for g in schema["GEWERKE"]]
    soll += [f"MANGEL {n}" for n in range(1, 7)]
    assert fehlende(text, soll) == []
    a, t = schema["APP_TEXTE"], schema["TEXTE"]
    for verboten in ["ENTWURF", "GESPERRT", a["entwurfHinweis"], a["keineMaengel"], t["keineNachbestellungen"], a["fotoFehlt"], "FOTOS", "MANGEL 7"]:
        assert verboten not in text, verboten
    assert not re.search(r"Stand \d", text)
    # nichts aus dem ausgefüllten Beispielprotokoll
    for daten in ["Probemesse", "Brändli", "Muster AG", "Stützen für Exponat", "Logo Theke", "kundin@example.com"]:
        assert daten not in text, daten
    seiten = int(re.search(r"^Pages:\s+(\d+)", subprocess.run(["pdfinfo", str(datei)], capture_output=True, text=True, check=True).stdout, re.M).group(1))
    assert seiten <= 12


def test_vorlage_enthaelt_alle_geschuetzten_texte_und_keine_daten(node_pdf, schema):
    pruefe_vorlage(node_pdf / "vorlage.pdf", schema)


def test_vorlage_aus_dem_browser_szenario(schema):
    if not E2E_VORLAGE.exists():
        pytest.skip(f"{E2E_VORLAGE} fehlt: zuerst node tests/e2e/run.cjs pdf-vorlage ausführen")
    pruefe_vorlage(E2E_VORLAGE, schema)


def test_bereiche_von_text_js_entsprechen_der_eingebetteten_inter():
    quelle = (ROOT / "js" / "pdf" / "text.js").read_text(encoding="utf-8")
    treffer = re.search(r"export const UNTERSTUETZTE_BEREICHE = \[(.*?)\];", quelle, re.S)
    assert treffer
    punkte = set()
    for von, bis in re.findall(r"\[\s*(0x[0-9A-Fa-f]+)\s*,\s*(0x[0-9A-Fa-f]+)\s*\]", treffer.group(1)):
        punkte.update(range(int(von, 16), int(bis, 16) + 1))
    for schnitt in ("Inter-400", "Inter-700"):
        cmap = set(TTFont(ROOT / "assets" / "fonts" / f"{schnitt}.ttf").getBestCmap())
        assert punkte <= cmap, f"{schnitt}: {sorted(hex(p) for p in punkte - cmap)[:10]}"


def test_texte_in_reem_kufi_haben_glyphen(schema):
    """Titel und Labels stehen in Reem Kufi (Versalien). Jedes Zeichen muss in der Schrift liegen."""
    cmap = set(TTFont(ROOT / "assets" / "fonts" / "ReemKufi-700.ttf").getBestCmap())
    texte = [a["titel"] for a in schema["ABSCHNITTE"]] + [g["titel"] for g in schema["GEWERKE"]] + [g["code"] for g in schema["GEWERKE"]]
    texte += [f["label"] for f in schema["FELDER"].values()] + list(schema["MANGEL_FELDER"].values())
    texte += [e["titel"] for e in schema["ENTSCHEIDE"]]
    t = schema["TEXTE"]
    texte += [t["prioTitel"], t["anwesende"], t["kopfKunde"], t["kopfEvenoment"], t["sigKunde"], t["sigEvenoment"], t["platzhalterBemerkungZu"]]
    texte += t["anwesendeSpalten"] + t["schluesselSpalten"] + t["nachbestSpalten"] + ["Standübergabeprotokoll", "Mangel 0123456789"]
    for k in ("entwurfHinweis", "sperrLabel"):
        if k in schema["APP_TEXTE"]:
            texte.append(schema["APP_TEXTE"][k])
    fehlt = sorted({z for s in texte for z in s.upper() if z != " " and ord(z) not in cmap})
    assert fehlt == []
