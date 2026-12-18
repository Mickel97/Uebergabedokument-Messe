# CI-Redesign der Oberfläche, Umsetzungsplan

> **Für Umsetzende:** Eine Phase nach der anderen. Nach jeder Phase alle Tests, neue Versionsnummer, Testanleitung für Michi, dann auf sein Testergebnis warten (CLAUDE.md, Spec Abschnitt 10). Die Schritte nutzen Checkboxen.

**Ziel:** Die App bekommt die neue Oberfläche aus `docs/superpowers/specs/2026-12-18-ci-redesign-design.md` (dunkler Rahmen, helle Arbeitsfläche, Navigation durch die neun Abschnitte, Karten ohne farbigen Seitenrand). Inhalt, Daten, PDF und Abläufe bleiben unverändert.

**Architektur:** Nur CSS, Markup der Hülle (`index.html`), Routen-Titel in `js/app.js` und Darstellung von Liste und Formular (`js/liste.js`, `js/form/`). Neue Gestaltung kommt über Variablen und zusätzliche Klassen, bestehende IDs, Klassen und `data-`Attribute bleiben (Spec 2.2 Nr. 2). `js/schema.js`, `js/pdf/`, `js/db.js` (ausser `uebersicht()` in Phase C), Service-Worker-Logik und Datenmodell bleiben unberührt.

**Referenz:** sechs Screens in `docs/design/ci-redesign/screens/` (`.html` und `.png`), Masse aus dem Markup, Farben und Texte aus der Spec. Entscheide aus Spec 2.1: Nr. 1 erst nach Phase D, Nr. 2 in Phase E, Nr. 3 und 4 gelten ab Phase A, Nr. 5 (neue Texte) wird je Phase einzeln vorgelegt.

## Globale Leitplanken

- Alles aus den Plänen bis Phase 5 gilt weiter: relative Pfade, keine externen Anfragen, Schweizer Schreibweise, keine Gedankenstriche und Mittelpunkte in UI-Texten, geschützte Texte unverändert (`python3 tools/check_texte.py`), nur erfundene Testdaten, das Repository ist öffentlich.
- Nach jeder Änderung an App-Dateien `python3 tools/build_sw.py --label 5` (die Versionsnummer enthält den Hash der Dateien).
- Eingabefelder mindestens 16 px, Tippflächen mindestens 44 px, `border-radius: 0` (einzige Rundung ist der lila Bogen), keine Rot- und Grüntöne, Lila nie als Schrift auf Schwarz, Beige nie als Schriftfarbe.
- Sichere Ränder: `env(safe-area-inset-*)` wandert von `body` in die Elemente, die bis an den Rand reichen.
- Tests nach jeder Phase: `node --test "tests/unit/*.test.js"`, `node tests/e2e/run.cjs`, `python3 -m pytest tests/py`. Tests werden nur angepasst, wo sich die Bedienung oder ein festgeschriebener Wert (zum Beispiel `theme-color`) wirklich ändert.
- Sichtprüfung: Die App wird bei 390 × 844 px (und in Phase C bei 1180 × 820 und 1440 × 900) gerendert und mit dem Referenz-Screen verglichen. Abweichungen werden benannt, nicht übergangen.

## Phase A: Grundlagen und Liste

**Dateien:** `css/app.css`, `css/form.css`, `index.html`, `manifest.webmanifest`, `js/app.js`, `js/liste.js`, `js/vorlage.js`, `assets/img/logo-weiss.png` (neu), `docs/design/**` (neu), Tests.

### Task A1: Dokumente und Bild

- [ ] Spec und Design-Paket nach `docs/` (liegen schon dort), `logo-weiss.png` nach `assets/img/`. `tests/py/test_assets.py` prüft Format und Grösse (1500 × 417, RGBA, unter 20 KB) und dass die Datei im Precache steht.

### Task A2: Variablen, Schrift, Knöpfe, Felder, Marken, Hinweisbox, Karten (Spec 4, 5.5, 5.8, 5.11)

- [ ] Variablen `--papier`, `--linie-feld`, `--y-halb`, `--y`, `--y-15`, `--y-2` (Spec 4.1, 4.3). Beschriftungen 12.8 px (heute 11 px), Text 16 px.
- [ ] Knöpfe: Hauptaktion (`button.primary`), Rahmen-Knopf als Standard, kleiner Knopf, Symbol-Knopf, Text-Knopf, Knopf auf Dunkel, Status-Marke. `button.ghost` wird optisch zum Rahmen-Knopf, die Klasse bleibt vorerst im Markup.
- [ ] Felder: Rahmen `--linie-feld`, Fokus 2 px lila auf `--papier`. Hinweisbox ohne Seitenrand. Karten (`.protokoll-karte`, `.mangel`, `.pdfkarte`, `.sperrbox`) ohne farbigen Seitenrand.
- [ ] Prüfung: Kontrast der Feldrahmen (mindestens 3:1), Fokus sichtbar, alle Knöpfe mindestens 44 px hoch.

### Task A3: Kopf dunkel, Titel je Ansicht, Statusleiste, sichere Ränder (Spec 5.1)

- [ ] `index.html`: Kopf mit Logo weiss, Knopf «Menü», Titel (`h1#kopfTitel`) und Bogen (`aria-hidden`). `#menu` klappt unter dem Kopf auf, schwarz mit weisser Schrift.
- [ ] `js/app.js`: je Route Titel setzen (`start`: «Standübergabeprotokoll», `protokolle`: «Meine Protokolle», `vorlage`: «Leere Druckvorlage», `protokoll` und `neu`: kein Titel, der Titel steht im Formular bis Phase B). Der Kopf bleibt auf allen Ansichten.
- [ ] `theme-color` und `manifest.theme_color` auf `#101011`, `apple-mobile-web-app-status-bar-style` auf `black-translucent`, Abstand oben und seitlich im Kopf. `background_color` bleibt `#E7E6E6`.
- [ ] Tests nachziehen: `huelle.cjs`, `formular-robust.cjs` (theme-color), Titelzeilen-Prüfung bleibt (kein Umbruch bei 390 px).

### Task A4: Liste «Meine Protokolle» (Spec 5.6, unter 900 px)

- [ ] Oben «Neues Protokoll» als Hauptaktion in voller Breite mit Plus, darunter zweispaltig «Protokoll aus Datei laden» und «Leere Druckvorlage» (führt zur Ansicht `#vorlage`).
- [ ] Gruppen «Entwürfe» und «Abgeschlossen» mit Titel in der Beschriftungs-Schrift, leere Gruppe ohne Titel. Karten ohne Seitenrand: Zeile 1 Messe und Status-Marke, Zeile 2 Stand und Kunde, Zeile 3 Zeit, Zeile 4 Mängel und Fotos. Die bisherigen Knöpfe bleiben sichtbar (Menü erst in Phase E).
- [ ] Block «Leere Druckvorlage» unten nur ab 900 px sichtbar (Phase C baut ihn aus). Tests bleiben gültig (`vorlage-knopf` nutzt die Ansicht `#vorlage`, ein Test prüft den Block bei 1200 px).
- [ ] Neuer Text «Entwürfe» (Freigabe durch Michi in der Phasenabgabe).

### Task A5: Zusammenführen, Gegenprüfung, Ausrollen

- [ ] Gesamtlauf, Sichtvergleich mit Screen 01 (Liste) und Screen 02 (nur Kopf und Knöpfe), unabhängige Gegenprüfung (Fable, mit Gegenbeweis), berechtigte Funde beheben, pushen, Pages abwarten, Dateien byte-gleich vergleichen, Live-Test.
- [ ] Testanleitung für iPhone, iPad und S23 (Statusleiste oben schwarz ohne hellen Streifen, Liste lesbar, alle Knöpfe bedienbar).

### Stand Phase A (18.12.2026)

Umgesetzt wie oben. Abweichungen und Entscheide:

- **Statusleiste:** `apple-mobile-web-app-status-bar-style` ist `black` (nicht `black-translucent`). Mit `black-translucent` läuft heller Inhalt beim Scrollen unter die Statusleiste mit weisser Schrift, bevor der Protokoll-Kopf in Phase B klebt. Mit `black` bleibt die Leiste schwarz und der Kopf schliesst nahtlos an. Auf dem Gerät zu prüfen, Rückfall auf `black-translucent` möglich.
- **Titel im Kopf:** bleibt vor dem Bogen frei (Spec 5.1). «Standübergabeprotokoll» steht auf zwei Zeilen (Umbruch vor «protokoll», Text unverändert), «Leere Druckvorlage» bricht bei Bedarf an der Wortgrenze. Schrift 20 bis 24 px je Breite.
- **Bogen:** hängt an der Bildschirmkante und folgt dem oberen sicheren Rand. Ab 900 px entfällt er bis zur Seitenleiste (Phase C).
- **Banner** («Neue Version verfügbar», Installationshinweis) stehen unter dem Kopf, damit die Statusleiste sie nie verdeckt.
- **Liste:** «Öffnen» ist die Hauptaktion in 16 px, die vier weiteren Knöpfe bleiben bis Phase E sichtbar (zweispaltig). Ab 900 px steht der Block «Leere Druckvorlage» unten, darunter am Handy der Knopf zur Ansicht.
- **Neue Texte:** «Entwürfe» (Spec 8.1, noch freizugeben) und `aria-label` «Hauptmenü» für `nav` (Spec 6.3).
- **Gegenprüfung** (Fable, drei Blickwinkel mit Gegenbeweis, 19 Funde): behoben wurden Titel und Bogen, Bogen an der Kante und mit sicherem Rand, Zeilenhöhe der Marken und Zeitzeilen, Knopf «Öffnen», Höhe der Aktionszeile ab 900 px, Mindesthöhe «Mangel erfassen», Fokus im internen Feld und bei erzwungenen Farben, Umbruch bei 320 px, Querformat mit Notch, `aria-label` am Menü, doppelte Überschrift auf der Fehlerseite der Liste, Testlücken (Lage des Bogens, sichere Ränder, Fokus, Abstände). Nicht umgesetzt: Datum mit führender Null (Bestand, Referenz nur für Masse), Fehlerseiten für Protokoll und Neu ohne `h1` (Bestand), Knöpfe im Protokoll unter 44 px ohne Touch (mit Touch 44, Phase B).

## Phase B: Protokoll am Handy

Protokoll-Kopf (5.2), Abschnitts-Leiste mit Liste der Abschnitte (5.3), Fussleiste (5.11), Gewerk und Status-Wahl (5.7), Felder (5.8). «Jetzt speichern» und «Alles zuklappen» wandern ins Menü, IDs bleiben. Detailplan vor Beginn der Phase.

## Phase C: Breite Bildschirme

Seitenleiste ab 900 px (5.4), Liste als Tabelle mit `gelaende` und `halle` in `uebersicht()` (5.6), Abnahme dreispaltig und Unterschriften nebeneinander (5.10), `konturen.png` auf rund 1200 px Breite verkleinert. Detailplan vor Beginn der Phase.

## Phase D: Mangel erfassen

Blatt von unten, Prioritäts-Kacheln, Knöpfe untereinander (5.9). Detailplan vor Beginn der Phase.

## Phase E: nach Entscheid

Aktionsmenü in der Liste (Entscheid 2), Mängelliste als Lesekarten nur bei Ja zu Entscheid 1.

## Review Focus (alle Phasen)

1. Gleiche Breite, gleicher Anblick: Vergleich mit den Referenz-Screens, Abweichungen benannt.
2. Keine Regression in Bedienung und Daten: alle E2E-Szenarien, PDF und Druckvorlage unverändert (`pdf-protokoll`, `pdf-vorlage`).
3. Barrierefreiheit: Fokus sichtbar, Zielgrösse 44 px, Kontraste, `aria-label` bei Symbol-Knöpfen, Tab-Reihenfolge.
4. Geräteverhalten (nicht prüfbar in der Sandbox, in der Testanleitung benannt): Statusleiste und sichere Ränder auf iOS, Tastatur und klebende Leisten.
