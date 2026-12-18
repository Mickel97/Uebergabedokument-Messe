# CI-Redesign der App-Oberfläche: Design-Spezifikation

Stand 18.12.2026. Grundlage: die App im Stand von Version 5 (`css/app.css`, `css/form.css`, `js/liste.js`, `js/form/`), das CI-Manual 230501 und sechs Referenz-Screens in `docs/design/ci-redesign/screens/`. Es wurde kein Produktcode geändert. Diese Datei ist die Vorlage für den Umsetzungsplan (`docs/superpowers/plans/`).

## 1. Kernaussage

Die App bekommt eine neue Oberfläche, ihr Inhalt bleibt gleich. Geändert werden nur Gestaltung und Navigation am Bildschirm:

- **Rahmen dunkel, Arbeitsfläche hell.** Kopf und Seitenleiste sind schwarz mit weissem Logo und einem lila Bogen. Formular, Karten und Felder bleiben hell (`color-scheme: only light` bleibt).
- **Navigation durch die neun Abschnitte.** Am Handy eine Leiste unter dem Kopf, ab 900 px eine Seitenleiste. Es bleibt eine Seite mit aufklappbaren Abschnitten, die Navigation springt nur dorthin.
- **Karten ohne farbigen Seitenrand,** Status als Marke, eine Hauptaktion pro Karte.

Nicht angefasst werden: Datenmodell, `js/schema.js` (Texte, IDs), PDF und Druckvorlage (`js/pdf/`), Speicherung, Service-Worker-Logik, Abschliessen und Sperren.

Konfidenz: hoch für Farben, Schriften und Bausteine (aus dem CI-Manual und gerendert geprüft), mittel für Abschnitts-Leiste und Fussleiste am Handy, weil das Verhalten mit Tastatur und sicheren Rändern nur auf echten Geräten zu prüfen ist.

## 2. Was ich von dir brauche, und was ich annehme

### 2.1 Entscheide vor dem Start

| # | Frage | Empfehlung | Konfidenz |
|---|---|---|---|
| 1 | **Mängelliste als Lesekarten** (Screen 04): Heute sind alle Felder direkt in der Karte. Im Entwurf zeigt die Karte nur den Inhalt, bearbeitet wird im Blatt «Mangel erfassen». Das betrifft auch «Erledigt am», «Sichtvermerk (Kürzel)», Bildunterschriften, «Foto wählen» und «Foto entfernen» und viele Browser-Tests (`.mangel` kommt 69 Mal vor). | Erst nach den Phasen A bis D entscheiden. Bis dahin Karten nur optisch auffrischen, Felder bleiben in der Karte. | mittel |
| 2 | **Aktionsmenü in der Liste** (Screens 01 und 06): «Öffnen» bleibt sichtbar, «Duplizieren», «Für anderen Kunden», «Als Datei sichern» und «Löschen» wandern in ein Menü. `tests/e2e/scenarios/liste.cjs` klickt diese Knöpfe heute direkt. | ja, in Phase E, mit angepassten Tests | hoch |
| 3 | **Dunkler Kopf und Statusleiste:** `theme-color` wird `#101011`, die Statusleiste auf iOS soll dazu passen. | ja, Verhalten auf iPhone und iPad prüfen (5.1) | mittel |
| 4 | **Feldrahmen dunkler:** Rahmen von Eingabefeldern und nicht gewählten Status-Knöpfen von `#BCBBBB` (1.9:1 auf Weiss) auf Schwarz mit 50 % Deckkraft (`#888888`, 3.5:1). | ja, bessere Lesbarkeit in hellen Hallen | hoch |
| 5 | **Neue und gekürzte Texte** (Abschnitt 8). | einzeln freigeben | hoch |

### 2.2 Annahmen (nur bei Einspruch melden)

1. Die Texte aus `js/schema.js` gelten. Wo ein Referenz-Screen kürzer beschriftet ist, ist das ein Platzproblem im Entwurf und keine Vorgabe (Abschnitt 8).
2. Bestehende IDs, Klassen und `data-`Attribute bleiben, neue Gestaltung kommt über zusätzliche Klassen. Tests werden nur dort angepasst, wo sich die Bedienung wirklich ändert.
3. Die Seite scrollt weiterhin als Ganzes. Die Referenz-Screens haben nur wegen ihres festen Rahmens einen inneren Rollbereich.
4. Beispieldaten in den Screens sind erfunden (wie `tests/fixtures/beispiel.js`).
5. Das PDF bleibt im Stil des Briefpapiers. Der dunkle Kopf gilt nur am Bildschirm.

## 3. Leitplanken aus dem Bestand

- **Geschützte Texte:** `python3 tools/check_texte.py` muss ohne Abweichung laufen. Gewerke, Positionen, Feldbeschriftungen, Abnahmevarianten, Rechtstext und Knopfbeschriftungen nicht umformulieren.
- **Keine fremden Quellen:** keine CDNs, keine Web-Schriften. Schriften aus `assets/fonts/`, alle Pfade relativ.
- **Service Worker:** nach jeder Änderung an App-Dateien `python3 tools/build_sw.py --label <Nummer>`. Die zwei neuen Bilder (Abschnitt 9) kommen damit in die Liste. `docs/` wird nicht vorab gespeichert.
- **Bedienung:** Eingabefelder mindestens 16 px Schrift, Tippflächen mindestens 44 px, nur relative Pfade, sichere Ränder (`env(safe-area-inset-*)`).
- **Tests nach jeder Phase:** `node --test "tests/unit/*.test.js"`, `node tests/e2e/run.cjs`, `python3 -m pytest tests/py`.
- **UI-Texte:** Schweizer Schreibweise, ohne Gedankenstriche und Mittelpunkte.

## 4. Gestaltungsgrundlagen

### 4.1 Farben

Die Variablen aus `css/app.css` bleiben. Neu sind `--papier` und `--linie-feld`.

| Variable | Wert | Verwendung |
|---|---|---|
| `--schwarz` | `#101011` | Kopf, Seitenleiste, Gewerk-Kopf, Schrift, Rahmen-Knopf, Status «Mangel» |
| `--weiss` | `#E7E6E6` | Grund der Seite, Schrift auf Schwarz und Lila |
| `--lila` | `#503689` | einzige Akzentfarbe: Hauptaktion, Abschnittsnummer, Status «i.O.», aktuelle Position, Bogen |
| `--beige` | `#B39E89` | nur über `--beige-hell` in Hinweisbox und Sperrvermerk |
| `--papier` (neu) | `#FFFFFF` | Karten, Leisten, Blatt «Mangel erfassen», Tabelle |
| `--feld` | `#F4F4F4` | Hintergrund von Eingabefeldern |
| `--linie` | `#BCBBBB` | Trennlinien zwischen Zeilen und an Leisten |
| `--linie-feld` (neu) | `rgba(16,16,17,.5)` | Rahmen von Feldern und nicht gewählten Status-Knöpfen (Entscheid 4) |
| `--text-2` | `#555454` | Nebentext, Feldbeschriftungen |
| `--beige-hell` | `rgba(179,158,137,.22)` | Hintergrund Hinweisbox |

Regeln aus dem Manual:

- Lila nie als Schrift auf Schwarz (2.0:1). Auf dunklem Grund ist alles Weiss.
- Beige nie als Schriftfarbe.
- Keine Rot- und Grüntöne. Status unterscheidet sich über Füllung und Beschriftung.
- Alle Ecken rechtwinklig (`border-radius: 0`). Einzige Rundung ist der lila Bogen.

In den Screens stehen die Farben als feste Werte. Es entsprechen sich: `#10101140` und `--linie`, `#10101180` und `--linie-feld`, `#e7e6e680` und `--feld`, `#b39e8938` und `--beige-hell`. Für Farben gelten die Variablen, für Masse der Screen.

Gemessene Kontraste: Weiss auf Schwarz 15.3:1, Weiss auf Lila 7.6:1, Lila auf Papier 9.4:1, `--text-2` auf Papier 7.5:1 und auf `--weiss` 6.1:1.

### 4.2 Schrift

| Stil | Schrift | Grösse / Zeilenhöhe | Zusatz |
|---|---|---|---|
| Headline | Reem Kufi 700 | 40 px / 1.1 ab 900 px, 24 px / 1.1 darunter | Grossbuchstaben, `letter-spacing: .02em` |
| Abschnittstitel | Reem Kufi 700 | 24 px / 1.2 ab 900 px, 16 px / 1.2 in der Abschnitts-Leiste | Grossbuchstaben, Nummer in Lila |
| Kartentitel, Gewerk | Reem Kufi 700 | 16 px / 1.2 | Grossbuchstaben, `letter-spacing: .02em` |
| Beschriftung | Reem Kufi 700 | 12.8 px / 1.2 | Grossbuchstaben, `letter-spacing: .06em`, `--text-2` (heute 11 px) |
| Text | Inter 400 | 16 px / 1.4 | |
| Hervorhebung, Knöpfe | Inter 700 | 16 px / 1.4, kleine Knöpfe 14 px | |
| Klein | Inter 400 | 12.8 px / 1.2 | Zeitangaben, Zähler, Speicherstatus |

### 4.3 Abstände

Grundmass aus dem Manual: 10, 20, 30, 40 px (als `--y-halb`, `--y`, `--y-15`, `--y-2` anlegen). Innerhalb von Bausteinen kommen 5, 8, 12 und 15 px vor, die genauen Werte stehen bei den Bausteinen.

### 4.4 Deko

- **Lila Bogen:** ein Kreis in `--lila`, vom Rand angeschnitten, nur auf Schwarz. Rein dekorativ (`aria-hidden`), nie hinter Fliesstext in Lila.
- **Kontur:** `konturen.png` (schwarze Linien mit 25 % Deckkraft auf transparent). Auf Schwarz mit `filter: invert(1)`. Nicht verzerren, nur proportional skalieren, nie durch Logo oder Text führen.
- **Logo:** Wort-Bildmarke, auf Schwarz `logo-weiss.png`, auf Hell das bestehende `assets/img/logo.png`. Freiraum: oben, links und rechts je eine Bildmarkenbreite, unten eineinhalb.

## 5. Bausteine

Masse in px. Massgebend ist das Markup der Referenz-Screens, die Tabellen fassen es zusammen.

### 5.1 Kopf dunkel (Start, Liste, Druckvorlage, unter 900 px)

Referenz: Screen 01.

- Fläche `--schwarz`, volle Breite, Innenabstand 20.
- Zeile 1: Logo weiss 140 breit links, rechts Knopf «Menü» (Rahmen 2 px `--weiss`, Schrift `--weiss`, Inter 700 16, Mindesthöhe 44, Innenabstand 8 / 15).
- 30 Abstand, dann Headline 24 px in `--weiss`.
- Bogen: Kreis mit Durchmesser 300, Mittelpunkt 40 rechts der rechten Kante und 20 unter der Oberkante. Der Knopf «Menü» liegt ganz auf dem Bogen, die Headline bleibt davor frei.
- Das Menü (`#menu`) klappt wie heute unter dem Kopf auf, auf `--schwarz` mit weisser Schrift.
- Sichere Ränder: heute sitzt `env(safe-area-inset-top)` auf `body`. Der Abstand muss in den Kopf wandern, damit das Schwarz bis an die Oberkante reicht. Dazu `theme-color` auf `#101011` (in `index.html` und `manifest.webmanifest`) und `apple-mobile-web-app-status-bar-style` prüfen (`black` oder `black-translucent`). Auf dem Gerät testen. Die Tests `huelle.cjs` und `formular-robust.cjs` erwarten heute `#E7E6E6` und müssen mitziehen. `background_color` im Manifest bleibt `#E7E6E6`.

### 5.2 Protokoll-Kopf (Protokoll, unter 900 px)

Referenz: Screens 02 und 04.

- Fläche `--schwarz`, Innenabstand 10, Höhe 64, eine Zeile mit Abstand 10.
- Links Zurück-Pfeil 44 × 44 (führt zu «Meine Protokolle», bestehender Text `zurListe` als `aria-label`).
- Mitte: Titel Inter 700 16 (Messe), darunter 12.8 px («Stand C 117, Muster AG»). Beide einzeilig mit Auslassungspunkten, Quelle wie `titel(e)` in `js/liste.js`.
- Rechts Status-Marke auf Dunkel (5.5) und Menü-Symbol 44 × 44 mit `aria-label` «Menü».
- Bleibt beim Scrollen oben stehen (`position: sticky`).

### 5.3 Abschnitts-Leiste (Protokoll, unter 900 px)

Referenz: Screens 02 und 04.

- Fläche `--papier`, unten 1 px `--linie`, Innenabstand 10 / 10 / 12 / 20, klebt unter dem Protokoll-Kopf.
- Nummer Reem Kufi 24 in `--lila`, daneben Titel Reem Kufi 16 in Grossbuchstaben und darunter «Abschnitt 3 von 9» in 12.8 px `--text-2`.
- Rechts Knopf 44 × 44 mit Rahmen 2 px `--schwarz` und Listen-Symbol. Er öffnet die Liste der neun Abschnitte (gleiches Blatt wie 5.9), ein Tipp springt zum Abschnitt und klappt ihn auf.
- Darunter Positionsbalken: 9 Segmente, 4 hoch, Abstand 4, aktueller Abschnitt `--lila`, übrige `--linie`. Rein dekorativ, zeigt nur die Position und keinen Erledigt-Stand.
- Der aktuelle Abschnitt folgt dem Scrollen (`IntersectionObserver` auf die neun `section`).

### 5.4 Seitenleiste (ab 900 px)

Referenz: Screens 05 und 06.

- Ersetzt Kopf, Protokoll-Kopf und Abschnitts-Leiste. Breite 240 (900 bis 1199 px) und 280 (ab 1200 px), Fläche `--schwarz`, volle Höhe, klebt beim Scrollen.
- Oben Logo weiss (150 bzw. 170 breit), Innenabstand 30 / 20 / 20 bzw. 40 / 30 / 30.
- Im Protokoll: Titel Inter 700 16, Zeile 12.8 px, Status-Marke auf Dunkel, danach die neun Abschnitte als Knöpfe: Mindesthöhe 44, Innenabstand 10 / 20, Schrift 14 px / 1.3, Nummer in Reem Kufi 700 in einer 22 breiten Spalte. Aktueller Abschnitt: Fläche `--lila`, Schrift fett, `aria-current="true"`.
- In Liste und Druckvorlage: die Einträge aus `#menu` als Knöpfe, Mindesthöhe 48, Innenabstand 10 / 30, aktueller Eintrag auf `--lila`.
- Unten Speicherstatus (12.8 px, Häkchen 16), Innenabstand 20.
- Deko unten: Kreis mit Durchmesser 460, 170 links über den Rand und 340 unter die Unterkante geschoben. Darüber die Kontur, 900 breit, 150 nach links versetzt, Oberkante 240 über der Unterkante der Leiste. Text unten steht in Weiss auf dem Bogen.

### 5.5 Knöpfe und Status-Marke

| Baustein | Aussehen | Zustände |
|---|---|---|
| Hauptaktion (`button.primary`) | Fläche und Rahmen 2 px `--lila`, Schrift `--weiss`, Inter 700 16, Mindesthöhe 44, Innenabstand 8 / 20. Volle Breite am Handy: Höhe 52. | Hover wie heute (wird `--schwarz`), Fokus 2 px Umriss `--lila` mit 2 Abstand, gesperrt 45 % Deckkraft |
| Rahmen-Knopf (Standard) | Rahmen 2 px `--schwarz`, ohne Füllung, Schrift `--schwarz`. Das ist der Call to Action aus dem Manual. | Hover Fläche `rgba(16,16,17,.06)` |
| Klein | wie oben, Schrift 14 px, Innenabstand 6 / 15, Höhe bleibt 44 | |
| Symbol-Knopf | 44 × 44, Rahmen 2 px `--schwarz`, Symbol 18 bis 22 mit Strichstärke 2, immer mit `aria-label` | |
| Text-Knopf | ohne Rahmen, Inter 700 14, unterstrichen, Tippfläche 44 hoch (z. B. «Unterschrift löschen») | |
| Auf Dunkel | Rahmen und Schrift `--weiss`, Fokus-Umriss `--weiss` statt Lila | |
| Status-Marke | Reem Kufi 700 12.8 in Grossbuchstaben, `letter-spacing: .06em`, Innenabstand 3 / 8. «Entwurf»: Rahmen 1 px und Schrift `--lila`. «Abgeschlossen»: Fläche `--schwarz`, Schrift `--weiss`. Auf Dunkel: Rahmen 1 px und Schrift `--weiss`. | |

`button.ghost` (grauer Rahmen, graue Schrift) entfällt zugunsten von Rahmen-Knopf und Text-Knopf.

### 5.6 Liste «Meine Protokolle»

Referenz: Screen 01 (unter 900 px) und Screen 06 (ab 900 px).

Unter 900 px:

- «Neues Protokoll» als Hauptaktion in voller Breite mit Plus-Symbol, darunter zweispaltig «Protokoll aus Datei laden» und «Leere Druckvorlage» als kleine Rahmen-Knöpfe (Abstand 10).
- Zwei Gruppen mit Titel in der Beschriftungs-Schrift: Entwürfe, dann Abgeschlossene. Abstand zwischen Gruppen 20, zwischen Karten 10. Leere Gruppen zeigen keinen Titel.
- Karte (`article.protokoll-karte`): Fläche `--papier`, Innenabstand 15, Zeilenabstand 5, **kein farbiger Seitenrand**. Zeile 1 Messe in Inter 700 16 und rechts die Status-Marke. Zeile 2 Stand und Kunde. Zeile 3 Zeitangabe in 12.8 px `--text-2`. Zeile 4 links «Mängel: 3, Fotos: 4», rechts Symbol-Knopf «Weitere Aktionen» und «Öffnen».
- Leere Liste: bestehender Text `listeLeer` als Hinweisbox (5.11).

Ab 900 px:

- Die Karten bleiben dieselben Elemente und werden per CSS-Raster zu Tabellenzeilen auf einer Fläche `--papier`. Spaltenanteile: 21 / 7 / 14 / 16 / 10 / 9 / 7 / 16 (Messe, Stand, Kunde, Status, Zuletzt, Mängel, Fotos, Aktionen).
- Kopfzeile in der Beschriftungs-Schrift, Innenabstand 14 / 12, unten 2 px `--schwarz`. Zeilen mit Innenabstand 12, unten 1 px `--linie`, letzte Zeile ohne Linie. Zahlen rechtsbündig.
- Unter schmaler Breite scrollt der Kasten waagrecht (`overflow-x: auto`).
- Die zweite Zeile mit Ort und Halle braucht `gelaende` und `halle` in `uebersicht()` (`js/db.js`). Ohne diese Felder entfällt sie.
- Darunter der Block «Leere Druckvorlage» wie heute: Abschnittstitel, Text `vorlageHinweis`, Rahmen-Knopf.

### 5.7 Gewerk und Status-Wahl

Referenz: Screen 02.

- Gewerk (`.gewerk`): Fläche `--papier`, ohne Aussenrahmen. Kopf `--schwarz`, Mindesthöhe 54. Buchstabe in einem 44 breiten Feld auf `--lila`, Reem Kufi 20. Titel Reem Kufi 16 in Grossbuchstaben, darunter Zähler (`.cnt`) in Inter 700 12.8, beides `--weiss`. Pfeil 18 rechts.
- Unter 720 px stehen «Alle i.O.» und «Alle n.A.» in einer eigenen Zeile unter dem Kopf (Innenabstand 10 / 15, kleine Rahmen-Knöpfe). Darüber bleiben sie im Kopf, dort als Knöpfe auf Dunkel.
- Position (`.item`): Innenabstand 8 / 15 / 10, oben 1 px `--linie`, Text 16 / 1.4. Unter 720 px steht die Status-Wahl unter dem Text (Abstand 8), darüber rechts daneben wie heute (240 breit).
- Status-Wahl (`.seg`): drei gleich breite Knöpfe, Abstand 5, Mindesthöhe 44, Inter 700 14.

| Zustand | Fläche | Rahmen | Schrift |
|---|---|---|---|
| nicht gewählt | keine | 1 px `--linie-feld` | `--text-2` |
| i.O. gewählt | `--lila` | `--lila` | `--weiss` |
| Mangel gewählt | `--schwarz` | `--schwarz` | `--weiss` |
| n.A. gewählt | `rgba(16,16,17,.10)` | `--schwarz` | `--schwarz` |

- Steht eine Position auf «Mangel» und ist noch kein Mangel erfasst, folgt darunter der Knopf aus `.mangelmarke` als kleine Hauptaktion mit Plus-Symbol.

### 5.8 Felder

- Beschriftung über dem Feld in der Beschriftungs-Schrift, Abstand 5.
- Feld: Mindesthöhe 44, Innenabstand 8 / 10, Rahmen 1 px `--linie-feld`, Fläche `--feld`, Schrift 16.
- Fokus: Rahmen 2 px `--lila`, Fläche `--papier`.
- Internes Feld (`.f.intern`) bleibt beige hinterlegt.
- Raster wie heute (12 Spalten, unter 720 px einspaltig). Kurze Feldpaare wie Frist und Verantwortlich dürfen am Handy zweispaltig bleiben.

### 5.9 Blatt «Mangel erfassen»

Referenz: Screen 03. Bestehendes Element `dialog.mangel-dialog`.

- Unter 600 px: am unteren Rand verankert, volle Breite, oben 2 px `--schwarz`, Fläche `--papier`, Hintergrund abgedunkelt wie heute.
- Ab 600 px: mittig wie heute, `min(94vw, 560px)`.
- Inhalt mit Innenabstand 20 / 20 / 15 und Abstand 12: Titel Reem Kufi 24, rechts Symbol-Knopf zum Schliessen (`aria-label` «Abbrechen»). Dann Gewerk und Position, dann die Felder.
- Priorität: drei Kacheln nebeneinander (Abstand 5, Höhe 44, Ziffer in Reem Kufi 20). Gewählt: Fläche `--schwarz`, Schrift `--weiss`. Darunter die Erklärung der gewählten Priorität aus `PRIORITAETEN` in 12.8 px. Ohne Wahl steht dort nichts (keine vorgewählte Priorität).
- Hinweis `mangelDialogHinweis` als Hinweisbox.
- Knopfbereich mit 1 px `--linie` oben, Innenabstand 12 / 20 / 20, klebt unten. Unter 600 px stehen «Mangel übernehmen» (Hauptaktion) und «Mit Foto übernehmen» (Rahmen-Knopf mit Kamera-Symbol) untereinander, je 50 hoch, Abstand 10. Darüber nebeneinander.
- Einblenden von unten in 180 ms `ease-out`, ohne Bewegung bei `prefers-reduced-motion: reduce`.

### 5.10 Abnahmeentscheid und Unterschriften

Referenz: Screen 05.

- Abnahme-Karten (`.choice label`): Fläche `--papier`, Innenabstand 15, Rahmen 2 px `--papier`. Gewählt: Rahmen 2 px `--lila`, Titel in `--lila`. Titel Reem Kufi 15 / 1.25 in Grossbuchstaben, Auswahlpunkt 24 oben rechts (`accent-color: var(--lila)`). Der Text bleibt vollständig sichtbar, bei allen drei Varianten.
- Ab 900 px drei Spalten mit Abstand 20 und Text 14 / 1.5. Darunter untereinander mit Abstand 10 und Text 16 / 1.4.
- «Neuer Übergabetermin:» mit Feld in der dritten Karte wie heute.
- Unterschriften (`.sigbox`): EVENOMENT links, Kunde rechts, unter 720 px untereinander. Fläche `--papier`, Innenabstand 15, Abstand 10. Titel Reem Kufi 16 in `--lila`, rechts «Unterschrift löschen» als Text-Knopf. Zeichenfläche mit Rahmen 1 px gestrichelt `--lila`, Höhe wie heute (150). Leer: Rahmen 2 px und der Hinweis «Hier unterschreiben» in `--text-2`, der beim ersten Strich verschwindet.
- Darunter Name, Ort, Datum in einer Zeile im Verhältnis 1.75 / 0.7 / 1.05, Abstand 10.
- «Protokoll abschliessen» als Hauptaktion rechts in der Titelzeile von Abschnitt 09, links daneben die Prüfhinweise in 12.8 px. Unter 900 px in der Fussleiste.

### 5.11 Fussleiste, Hinweisbox, Mängelkarte

- **Fussleiste** (Protokoll, unter 900 px, Screens 02 und 04): Fläche `--papier`, oben 1 px `--linie`, Innenabstand 10 / 15 plus `env(safe-area-inset-bottom)`, klebt unten. Links Häkchen 16 in `--lila` und der Speicherstatus (`#speicherstatus`) in 12.8 px, rechts die Aktion zum Abschnitt: «Zum PDF», in der Mängelliste der Knopf für einen neuen Mangel, bei den Unterschriften «Protokoll abschliessen». Bei offener Tastatur prüfen, ob die Leiste Felder verdeckt, sonst während der Eingabe ausblenden.
- **Hinweisbox** (`.hinweisbox`, `.legal`, `.liste-leer`, `.installhinweis`): Fläche `--beige-hell`, Innenabstand 10 / 12, Schrift `--schwarz`, **ohne Seitenrand**.
- **Mängelkarte** (Screen 04, nur nach Entscheid 1): Fläche `--papier`, Innenabstand 15, Abstand 10. Kopf mit Prioritäts-Feld 32 × 32 auf `--schwarz` (Ziffer Reem Kufi 18 in `--weiss`), Titel «Mangel 1» in Reem Kufi 16 `--lila`, rechts Symbol-Knopf zum Bearbeiten. Darunter Gewerk und Ort in 12.8 px, Beschreibung in 16, Frist und Verantwortlich in 12.8 px mit fettem Etikett. Fotos dreispaltig im Format 4:3 mit Abstand 10, letzte Kachel mit Rahmen 2 px gestrichelt `--lila` und Kamera-Symbol für ein neues Foto.

## 6. Verhalten

### 6.1 Breiten

| Breite | Aufbau |
|---|---|
| unter 600 px | Kopf dunkel bzw. Protokoll-Kopf, Abschnitts-Leiste, Fussleiste, Karten in einer Spalte, Blatt von unten |
| 600 bis 899 px | wie oben, Inhalt höchstens 720 breit und mittig, Dialog mittig |
| 900 bis 1199 px | Seitenleiste 240, Inhalt höchstens 880, Abnahme dreispaltig, Liste als Tabelle |
| ab 1200 px | Seitenleiste 280, Inhalt höchstens 1100 |

Die bestehenden Umbrüche bei 720 px und 560 px (Felderraster, Tabellen als Karten) bleiben.

### 6.2 Randfälle

- **Lange Namen:** Titel im Protokoll-Kopf einzeilig mit Auslassungspunkten, in Karten und Tabelle brechen sie um (`overflow-wrap: anywhere` bleibt).
- **Ohne Angaben:** Text `listeOhneTitel` wie heute.
- **Abgeschlossen:** Status-Marke «Abgeschlossen» im Kopf, Sperrvermerk als Hinweisbox, Felder wie heute gesperrt, Fussleiste zeigt «Zum PDF».
- **Anderes Fenster:** Hinweis `anderesFenster` als Hinweisbox.
- **Fehler:** `.speicherfehler` bleibt neutral (Rahmen 2 px `--schwarz`, Fläche `--feld`), kein Rot.
- **Grosse Systemschrift:** nur Mindesthöhen setzen, keine festen Höhen. Zeilen dürfen umbrechen.
- **Dunkelmodus des Geräts:** keine Wirkung, die App bleibt wie gezeichnet.

### 6.3 Barrierefreiheit

- Reihenfolge mit der Tabulatortaste: Kopf, Navigation, Inhalt, Fussleiste.
- Navigation als `nav` mit `aria-label` «Abschnitte» bzw. «Hauptmenü», aktueller Eintrag mit `aria-current`.
- Jeder Symbol-Knopf hat ein `aria-label`, das sein Ziel nennt (wie heute bei den Kartenknöpfen).
- Status-Wahl bleibt eine Gruppe von Radio-Feldern, Priorität ebenso.
- Deko mit `aria-hidden="true"` und `alt=""`.
- Fokus ist immer sichtbar, auf Dunkel in Weiss.

## 7. Abweichungen zwischen Entwurf und heutiger App

| # | Heute | Entwurf | Folge |
|---|---|---|---|
| 1 | Logo schwarz auf hellem Grund, Knopf «Menü» grau | Kopf schwarz, Logo weiss, lila Bogen | neues Bild, `theme-color`, sichere Ränder |
| 2 | Eine lange Seite, Abschnitte nur aufklappbar | zusätzlich Abschnitts-Leiste bzw. Seitenleiste mit Sprung | neue Bausteine, kein Eingriff ins Datenmodell |
| 3 | Kopfleiste im Formular mit Status, «Jetzt speichern», «Zum PDF», «Alles zuklappen» | Status und Aktion in der Fussleiste bzw. Seitenleiste | «Jetzt speichern» und «Alles zuklappen» wandern ins Menü. IDs `#speicherstatus`, `#jetzt-speichern`, `#zum-pdf` bleiben |
| 4 | Karten mit farbigem Seitenrand | Karten ohne Seitenrand, Status als Marke | nur CSS |
| 5 | Liste ohne Gruppen, fünf Knöpfe je Karte | Gruppen, «Öffnen» plus Aktionsmenü | Entscheid 2 |
| 6 | Mängel mit Feldern in der Karte | Lesekarten, Bearbeiten im Blatt | Entscheid 1 |
| 7 | Priorität als Radio-Knöpfe mit Legende darüber | Kacheln mit Erklärung der gewählten Priorität | Legende in der Mängelliste bleibt |
| 8 | Beschriftungen 11 px | 12.8 px («klein» aus dem Manual) | nur CSS |

## 8. Texte

### 8.1 Neue Texte (Vorschlag, bitte freigeben)

| Ort | Text |
|---|---|
| Gruppentitel in der Liste | «Entwürfe» («Abgeschlossen» gibt es schon) |
| Abschnitts-Leiste | «Abschnitt {n} von 9» |
| Knopf in der Abschnitts-Leiste (`aria-label`) | «Alle Abschnitte anzeigen» |
| Aktionsmenü (`aria-label`) | «Weitere Aktionen» |
| Tabellenkopf | «Stand», «Kunde», «Status», «Zuletzt», «Mängel», «Fotos», «Aktionen» |
| Leere Zeichenfläche | «Hier unterschreiben» |
| Mängelkarte (`aria-label`, nur nach Entscheid 1) | «Mangel {n} bearbeiten», «Priorität {n}» |

### 8.2 In den Screens gekürzt, in der App gilt der bestehende Text

| Screen | Im Screen | Bestehender Text |
|---|---|---|
| 01 | «Aus Datei laden» | «Protokoll aus Datei laden» |
| 03 | «Frist» | «Frist (Datum / Zeit)» (geschützt) |
| 04, 05 | «Gespeichert um» | «Entwurf gespeichert um» |
| 04 | «Foto» auf der Kachel | «Foto aufnehmen» |
| 02, 04 | «Mangel erfassen» mit Plus-Symbol | «Mangel erfassen» (Position) und «+ Mangel erfassen» (Liste, geschützt) |
| 06 | «PDF erstellen» unter «Leere Druckvorlage» | Knopf «Leere Druckvorlage» |

Reicht der Platz am Handy nicht, darf der Text umbrechen. Kürzen nur mit Freigabe.

## 9. Neue Dateien

| Datei im Paket | Ziel in der App | Hinweis |
|---|---|---|
| `docs/design/ci-redesign/assets/logo-weiss.png` (1500 × 417, 11 KB) | `assets/img/logo-weiss.png` | Wort-Bildmarke in `#E7E6E6` auf transparent |
| `docs/design/ci-redesign/assets/konturen.png` (2504 × 3531, 60 KB) | `assets/img/konturen.png` | für die Seitenleiste auf rund 1200 Breite verkleinern |

Beide Bilder stammen aus dem Design-System der Firma. Danach `tools/build_sw.py` ausführen. `tests/py/test_assets.py` prüft heute `logo.png` gegen die Legacy-Datei, die neuen Bilder dort mit ihrer Grösse ergänzen.

## 10. Vorgehen in Phasen

Eine Phase nach der anderen. Nach jeder Phase alle Tests, neue Versionsnummer, kurze Testanleitung, dann auf Michis Ergebnis warten.

| Phase | Inhalt | Test durch Michi |
|---|---|---|
| A Grundlagen und Liste | Variablen, Schriftgrössen, Knöpfe, Felder, Status-Marke, Hinweisbox und Karten ohne Seitenrand. Kopf dunkel mit Logo weiss und Bogen. Liste mit Gruppen. `theme-color` und sichere Ränder. | App auf iPhone, iPad und S23 aktualisieren. Statusleiste oben schwarz ohne hellen Streifen. Liste lesbar, alle Knöpfe wie bisher bedienbar. |
| B Protokoll am Handy | Protokoll-Kopf, Abschnitts-Leiste mit Liste der Abschnitte, Fussleiste. Gewerk und Status-Wahl nach 5.7. | Ein Protokoll am Handy von 01 bis 09 durchgehen. Leiste zeigt den richtigen Abschnitt. Feld ganz unten antippen: Tastatur verdeckt nichts. |
| C Breite Bildschirme | Seitenleiste ab 900 px, Liste als Tabelle, Abnahme dreispaltig, Unterschriften nebeneinander. | iPad quer und Laptop: Seitenleiste bleibt stehen, Sprung zu jedem Abschnitt, Unterschrift mit Finger und Stift. iPad hoch: Aufbau wie Handy. |
| D Mangel erfassen | Blatt von unten, Prioritäts-Kacheln, Knöpfe untereinander. | Am Handy aus der Checkliste drei Mängel erfassen, einen mit Foto. Blatt bleibt bei offener Tastatur bedienbar. |
| E nach Entscheid | Aktionsmenü in der Liste (Entscheid 2), Mängelliste als Lesekarten (Entscheid 1). | je nach Entscheid |

Fertig ist es, wenn die sechs Referenz-Screens und die App bei gleicher Breite nebeneinander gleich aussehen, alle Tests laufen und das PDF unverändert ist.

## 11. Referenz

| Screen | Datei in `docs/design/ci-redesign/screens/` | Zeigt |
|---|---|---|
| 01 | `01-handy-meine-protokolle` | Kopf dunkel, Liste mit Gruppen und Karten |
| 02 | `02-handy-checkliste` | Protokoll-Kopf, Abschnitts-Leiste, Gewerk, Status-Wahl, Fussleiste |
| 03 | `03-handy-mangel-erfassen` | Blatt «Mangel erfassen» |
| 04 | `04-handy-maengelliste` | Mängelkarten mit Fotos |
| 05 | `05-tablet-abnahme-unterschriften` | Seitenleiste, Abnahme-Karten, Unterschriften |
| 06 | `06-laptop-meine-protokolle` | Seitenleiste als Menü, Liste als Tabelle |

Jeder Screen liegt als `.html` (Markup mit allen Massen als Inline-Stil, Schriften aus `assets/fonts/`) und als `.png` vor. Die HTML-Dateien sind Vorlage für die Gestaltung und kein App-Code: Markup nicht übernehmen, sondern die bestehenden Bausteine in `js/` und `css/` anpassen.
