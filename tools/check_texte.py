#!/usr/bin/env python3
"""Prüft, dass die geschützten Texte in js/schema.js wortgleich mit dem Legacy-Stand sind.

Geschützt sind: Gewerke und ihre Positionen, Unterlagen, Feldbeschriftungen, Auswahllisten, Abschnittstitel,
Abnahmevarianten, Rechtstext, Status- und Prioritätslegende, Hinweis- und Tabellentexte, Knopfbeschriftungen.

Aufruf:  python3 tools/check_texte.py        Exit-Code 1, wenn mindestens eine Abweichung besteht
Freigaben (bewusst geänderte Texte) stehen in tools/texte_freigaben.json als Liste von Präfixen der Meldungen.
"""
from __future__ import annotations

import ast
import html as html_modul
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LEGACY = ROOT / "legacy" / "Standuebergabeprotokoll_EVENOMENT.html"
FREIGABEN = ROOT / "tools" / "texte_freigaben.json"

# Interne Werte der Abnahmevarianten: Legacy 'verweigert' heisst im Schema 'zurueckgestellt'
ENTSCHEID_WERT = {"ohne": "ohne", "vorbehalt": "vorbehalt", "verweigert": "zurueckgestellt"}


def text(s: str) -> str:
    """HTML zu Text: Tags entfernen, Entitäten auflösen, Leerraum vereinheitlichen."""
    return re.sub(r"\s+", " ", html_modul.unescape(re.sub(r"<[^>]+>", "", s))).strip()


def _js_array(quelltext: str, name: str) -> list:
    treffer = re.search(rf"const {name} = (\[.*?\n?\]);", quelltext, re.S)
    if not treffer:
        raise ValueError(f"Array {name} nicht gefunden")
    return ast.literal_eval(treffer.group(1))


def _erster(muster: str, quelltext: str, flags: int = re.S) -> str:
    treffer = re.search(muster, quelltext, flags)
    if not treffer:
        raise ValueError(f"Nicht gefunden: {muster[:60]}")
    return text(treffer.group(1))


def _tabellenkopf(h: str, tbody_id: str) -> list[str]:
    """Spaltenüberschriften der Tabelle, deren Inhalt <tbody id=...> ist (leere Überschriften entfallen)."""
    davor = h[: h.index(f'<tbody id="{tbody_id}">')]
    kopf = davor[davor.rindex("<thead>"):]
    return [text(c) for c in re.findall(r"<th[^>]*>(.*?)</th>", kopf) if text(c)]


def lese_legacy(legacy_html: str) -> dict:
    """Liest die geschützten Texte aus dem Legacy-Formular. Rückgabe in der Form des Schemas (ohne IDs)."""
    h = legacy_html
    erwartet: dict = {}

    erwartet["ABSCHNITTE"] = [
        {"nr": nr, "titel": text(titel)} for nr, titel in re.findall(r'<h2><span class="num">(\d\d)</span>(.*?)<span class="chev">', h)
    ]

    gewerke = _js_array(h, "GEWERKE")
    erwartet["GEWERKE"] = [{"code": c, "titel": t, "positionen": list(p)} for c, t, p in gewerke]
    erwartet["UNTERLAGEN"] = _js_array(h, "UNTERLAGEN")
    erwartet["SCHLUESSEL_VORGABEN"] = _js_array(h, "KEY_DEFAULTS")

    felder: dict = {}
    for klassen, label, tag in re.findall(r'<div class="f([^"]*)"[^>]*><label>(.*?)</label>\s*(<(?:input|select|textarea)[^>]*>)', h):
        treffer = re.search(r'data-k="(\w+)"', tag)
        if not treffer:
            continue  # Felder der Mängelkarte (JavaScript-Vorlage) haben kein data-k
        schluessel = treffer.group(1)
        if tag.startswith("<select"):
            typ = "select"
        elif tag.startswith("<textarea"):
            typ = "textarea"
        else:
            typ = re.search(r'type="(\w+)"', tag).group(1)
        eintrag = {"label": text(label), "typ": typ}
        if "intern" in klassen.split():
            eintrag["intern"] = True
        felder[schluessel] = eintrag
    auswahl = re.search(r'<select data-k="standtyp">(.*?)</select>', h, re.S).group(1)
    felder["standtyp"]["optionen"] = [text(o) for o in re.findall(r"<option[^>]*>(.*?)</option>", auswahl) if text(o)]
    liste = re.search(r'<datalist id="gelaende-list">(.*?)</datalist>', h, re.S).group(1)
    felder["gelaende"]["vorschlaege"] = [text(o) for o in re.findall(r"<option[^>]*>(.*?)</option>", liste)]
    erwartet["FELDER"] = felder

    erwartet["STATUS"] = [
        {"wert": w, "label": text(l), "beschreibung": text(b)}
        for w, l, b in re.findall(r'<span><span class="chip (ok|warn|na)">(.*?)</span>(.*?)</span>', h)
    ]
    erwartet["PRIORITAETEN"] = [{"nr": n, "text": text(t)} for n, t in re.findall(r'<span class="pnum">(\d)</span><span>(.*?)</span>', h)]

    erwartet["ENTSCHEIDE"] = []
    for wert, titel, rest in re.findall(r'<label><input type="radio" name="entscheid" value="(\w+)"><span><b>(.*?)</b>(.*?)</span></label>', h, re.S):
        eintrag = {"wert": ENTSCHEID_WERT[wert], "titel": text(titel), "text": text(rest)}
        marke = " Neuer Übergabetermin:"
        if eintrag["text"].endswith(marke):
            eintrag["text"] = eintrag["text"][: -len(marke)].strip()
            eintrag["terminLabel"] = marke.strip()
        erwartet["ENTSCHEIDE"].append(eintrag)

    legal = re.search(r'<div class="legal">(.*?)</div>', h, re.S).group(1)
    erwartet["RECHTSTEXT"] = []
    for absatz in re.findall(r"<p>(.*?)</p>", legal, re.S):
        titel = re.match(r"<b>(.*?)</b>(.*)", absatz, re.S)
        erwartet["RECHTSTEXT"].append({"titel": text(titel.group(1)), "text": text(titel.group(2))} if titel else {"text": text(absatz)})

    # Mängelkarte (JavaScript-Vorlage): Beschriftungen und Auswahl «Verantwortlich»
    mangel = h[h.index("function renderMaengel"): h.index("function shrink")]
    etiketten = [text(l) for l in re.findall(r"<label>([^<]+)</label>", mangel)]
    schluessel = ["gewerk", "ort", "text", "prio", "frist", "verantw", "erledigt", "visum", "foto"]
    erwartet["MANGEL_FELDER"] = dict(zip(schluessel, etiketten))
    erwartet["VERANTWORTLICH"] = ast.literal_eval(re.search(r"\['','EVENOMENT AG',[^\]]*\]", mangel).group(0))

    sig = re.findall(r'<div class="sigbox">\s*<h3>(.*?)</h3>', h)
    kopf = re.findall(r'<div class="f c12"><h3[^>]*>(.*?)</h3></div>', h)
    erwartet["TEXTE"] = {
        "titel": _erster(r'<h1>(.*?)</h1>', h),
        "untertitel": _erster(r'<div class="sub">(.*?)</div>', h),
        "grundlage": _erster(r'<p class="grundlage">(.*?)</p>', h),
        "hinweisCheckliste": _erster(r'<p class="hint noprint">(Mit «Alle i\.O\.».*?)</p>', h),
        "hinweisNachbestellungen": _erster(r'<p class="hint">(Zusätzliche Bestellungen.*?)</p>', h),
        "prioTitel": _erster(r'<div class="prio-legende"><div class="t">(.*?)</div>', h),
        "kopfKunde": text(kopf[0]),
        "kopfEvenoment": text(kopf[1]),
        "anwesende": _erster(r'<h3 style="margin:14px 0 6px">(.*?)</h3>', h),
        "anwesendeSpalten": _tabellenkopf(h, "anwesende"),
        "schluesselSpalten": _tabellenkopf(h, "schluessel"),
        "nachbestSpalten": _tabellenkopf(h, "nachbest"),
        "knopfPerson": _erster(r'id="addAnw">(.*?)</button>', h),
        "knopfSchluessel": _erster(r'id="addKey">(.*?)</button>', h),
        "knopfMangel": _erster(r'id="addMangel">(.*?)</button>', h),
        "knopfNachbestellung": _erster(r'id="addNach">(.*?)</button>', h),
        "knopfPosition": _erster(r"add\.innerHTML = `<button class=\"small\">(.*?)</button>`", h),
        "knopfAlleOk": _erster(r'data-v="ok">(.*?)</button>', h),
        "knopfAlleNa": _erster(r'data-v="na">(.*?)</button>', h),
        "knopfEntfernen": _erster(r'<span class="noprint"><button class="small ghost">(.*?)</button>', h),
        "knopfUnterschriftLoeschen": _erster(r'data-clear="E">(.*?)</button>', h),
        "knopfFormularLeeren": _erster(r'id="btnReset">(.*?)</button>', h),
        "rueckfrageLeeren": _erster(r"confirm\('(Alle Eingaben in diesem Formular löschen\?)'\)", h),
        "platzhalterEigenePosition": _erster(r'placeholder="(Eigene Position beschreiben)"', h),
        "platzhalterBemerkungZu": _erster(r'placeholder="(Bemerkung zu) \$\{esc\(title\)\}"', h),
        "platzhalterTermin": _erster(r'placeholder="(Datum / Uhrzeit)"', h),
        "sigEvenoment": text(sig[0]),
        "sigKunde": text(sig[1]),
    }
    erwartet["TEXTE"]["knopfAllesZuklappen"] = "Alles zuklappen"
    erwartet["TEXTE"]["knopfAllesAufklappen"] = "Alles aufklappen"
    erwartet["TEXTE"]["keineNachbestellungen"] = _erster(r'<p class="leer" id="nachLeer">(.*?)</p>', h)
    return erwartet


def lade_schema() -> dict:
    """Lädt js/schema.js über Node und gibt alle Exporte als Wörterbuch zurück."""
    quelle = (ROOT / "js" / "schema.js").as_uri()
    ausgabe = subprocess.run(
        ["node", "--input-type=module", "-e", f"import * as s from '{quelle}'; console.log(JSON.stringify(s));"],
        capture_output=True, text=True, check=True,
    ).stdout
    return json.loads(ausgabe)


def _vergleiche(abw: list[str], kennung: str, ist, soll) -> None:
    if ist != soll:
        abw.append(f"{kennung}: Schema {ist!r} weicht vom Legacy-Stand ab, erwartet {soll!r}")


def pruefe(schema: dict, legacy_html: str, freigaben: list[str]) -> list[str]:
    """Liste der Abweichungen zwischen Schema und Legacy-Formular (ohne freigegebene). Leer heisst wortgleich."""
    soll = lese_legacy(legacy_html)
    abw: list[str] = []

    # Abschnitte (Nummern in Reihenfolge, keine zusätzlichen)
    ist_abschnitte = {a["nr"]: a["titel"] for a in schema.get("ABSCHNITTE", [])}
    _vergleiche(abw, "ABSCHNITTE Nummern und Reihenfolge", [a["nr"] for a in schema.get("ABSCHNITTE", [])], [a["nr"] for a in soll["ABSCHNITTE"]])
    for a in soll["ABSCHNITTE"]:
        _vergleiche(abw, f"ABSCHNITTE {a['nr']} Titel", ist_abschnitte.get(a["nr"]), a["titel"])

    # Gewerke
    ist_gewerke = {g["code"]: g for g in schema.get("GEWERKE", [])}
    if [g["code"] for g in schema.get("GEWERKE", [])] != [g["code"] for g in soll["GEWERKE"]]:
        abw.append(f"GEWERKE: Codes und Reihenfolge {[g['code'] for g in schema.get('GEWERKE', [])]} statt {[g['code'] for g in soll['GEWERKE']]}")
    for g in schema.get("GEWERKE", []):
        erwartete_ids = [f"{g['code']}{n:02d}" for n in range(1, len(g["positionen"]) + 1)]
        _vergleiche(abw, f"GEWERKE {g['code']} IDs", [p["id"] for p in g["positionen"]], erwartete_ids)
    for g in soll["GEWERKE"]:
        ist = ist_gewerke.get(g["code"])
        if not ist:
            continue
        _vergleiche(abw, f"GEWERKE {g['code']} Titel", ist["titel"], g["titel"])
        _vergleiche(abw, f"GEWERKE {g['code']} Positionen", [p["text"] for p in ist["positionen"]], g["positionen"])

    _vergleiche(abw, "UNTERLAGEN", [u["text"] for u in schema.get("UNTERLAGEN", [])], soll["UNTERLAGEN"])
    _vergleiche(abw, "UNTERLAGEN IDs", [u["id"] for u in schema.get("UNTERLAGEN", [])], [f"U{n:02d}" for n in range(1, len(soll["UNTERLAGEN"]) + 1)])
    _vergleiche(abw, "SCHLUESSEL_VORGABEN", schema.get("SCHLUESSEL_VORGABEN"), soll["SCHLUESSEL_VORGABEN"])
    _vergleiche(abw, "VERANTWORTLICH", schema.get("VERANTWORTLICH"), soll["VERANTWORTLICH"])

    # Felder
    ist_felder = schema.get("FELDER", {})
    for schluessel in ist_felder:
        if schluessel not in soll["FELDER"]:
            abw.append(f"FELDER {schluessel}: steht im Schema, aber nicht im Altformular")
    for schluessel, f in soll["FELDER"].items():
        ist = ist_felder.get(schluessel)
        if ist is None:
            abw.append(f"FELDER {schluessel}: fehlt im Schema")
            continue
        _vergleiche(abw, f"FELDER {schluessel} Beschriftung", ist.get("label"), f["label"])
        _vergleiche(abw, f"FELDER {schluessel} Typ", ist.get("typ"), f["typ"])
        for zusatz in ("optionen", "vorschlaege"):
            if zusatz in f:
                _vergleiche(abw, f"FELDER {schluessel} {zusatz}", ist.get(zusatz), f[zusatz])
        _vergleiche(abw, f"FELDER {schluessel} intern", bool(ist.get("intern")), bool(f.get("intern")))
    for schluessel, etikett in soll["MANGEL_FELDER"].items():
        if schluessel == "foto":
            continue  # Foto-Beschriftung folgt in Phase 3
        _vergleiche(abw, f"MANGEL_FELDER {schluessel}", schema.get("MANGEL_FELDER", {}).get(schluessel), etikett)

    # Legenden und Abnahme
    _vergleiche(abw, "STATUS", schema.get("STATUS"), soll["STATUS"])
    _vergleiche(abw, "PRIORITAETEN", schema.get("PRIORITAETEN"), soll["PRIORITAETEN"])
    _vergleiche(abw, "ENTSCHEIDE Varianten und Reihenfolge", [e["wert"] for e in schema.get("ENTSCHEIDE", [])], [e["wert"] for e in soll["ENTSCHEIDE"]])
    ist_entscheide = {e["wert"]: e for e in schema.get("ENTSCHEIDE", [])}
    for e in soll["ENTSCHEIDE"]:
        ist = ist_entscheide.get(e["wert"], {})
        for feld in ("titel", "text", "terminLabel"):
            if feld in e or feld in ist:
                _vergleiche(abw, f"ENTSCHEIDE {e['wert']} {feld}", ist.get(feld), e.get(feld))
    ist_recht = schema.get("RECHTSTEXT", [])
    if len(ist_recht) != len(soll["RECHTSTEXT"]):
        abw.append(f"RECHTSTEXT: {len(ist_recht)} Absätze statt {len(soll['RECHTSTEXT'])}")
    for i, absatz in enumerate(soll["RECHTSTEXT"]):
        if i < len(ist_recht):
            _vergleiche(abw, f"RECHTSTEXT {i + 1}", ist_recht[i], absatz)

    # Weitere Texte
    for schluessel, wert in soll["TEXTE"].items():
        _vergleiche(abw, f"TEXTE {schluessel}", schema.get("TEXTE", {}).get(schluessel), wert)

    return [a for a in abw if not any(a.startswith(f) for f in freigaben)]


def main() -> int:
    freigaben = json.loads(FREIGABEN.read_text(encoding="utf-8")) if FREIGABEN.exists() else []
    abweichungen = pruefe(lade_schema(), LEGACY.read_text(encoding="utf-8"), freigaben)
    if abweichungen:
        print(f"{len(abweichungen)} Abweichung(en) gegenüber dem Legacy-Stand:", file=sys.stderr)
        for a in abweichungen:
            print(" -", a, file=sys.stderr)
        return 1
    print("Alle geschützten Texte sind wortgleich mit dem Legacy-Stand vom 07.10.2026.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
