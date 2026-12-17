# Phase 5: Feinschliff, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Die App ist fertig für den Einsatz: Die leere Druckvorlage entsteht aus derselben Quelle wie das ausgefüllte PDF, die Technik-Probe ist entfernt, ein README erklärt Kolleginnen und Kollegen Installation, Ablauf und Datenschutz, und die letzten Gerätehinweise sind eingearbeitet.

**Architecture:** `buildDokument` bekommt einen Vorlagenmodus (`vorlage: true`): gleiche Abschnitte, Texte und Gestaltung, aber ohne Entwurfsvermerk, mit Schreiblinien und Leerzeilen zum Ausfüllen von Hand. Die Oberfläche bietet den Knopf «Leere Druckvorlage» in der Liste und im Menü. Die Technik-Probe (`js/probe/**`, ihre Tests, Route, Menüeintrag, Stylesheet) entfällt, `js/foto.js` und `js/format.js` tragen die Teile, die bleiben.

**Tech Stack:** Vanilla JavaScript (ES-Module), pdfmake 0.3.16, Playwright, poppler, Markdown.

**Spec:** `docs/superpowers/specs/2026-12-16-standuebergabe-pwa-design.md` (Abschnitte 2.2 Nr. 10 und 11, 3, 8, 8d), `CLAUDE.md` (Abschnitt Neue Funktionen Nr. 6, Fertig ist es, wenn). Vorgänger: `docs/superpowers/plans/2026-12-17-phase-4-protokolle-abschliessen.md`.

## Global Constraints

- Alles aus den Plänen der Phasen 1a bis 4 gilt weiter (relative Pfade, keine externen Anfragen, Schweizer Hochdeutsch, «ss», keine Gedankenstriche und Mittelpunkte in UI-Texten, Rechtstexte unverändert, nur erfundene Testdaten, das Repo ist öffentlich: **keine echten Kundendaten, keine persönlichen Angaben, kein Inhalt aus `_referenz/`**).
- **Leere Druckvorlage aus derselben Quelle** (CLAUDE.md Nr. 6): Texte, Abschnitte, Gewerke und Rechtstexte kommen aus `js/schema.js`, nicht aus einer zweiten Fassung. Kein Entwurfsvermerk, kein Sperrvermerk, keine «Stand»-Zeile.
- Die Vorlage hat Schreibflächen für Handschrift: leere Felder mit sichtbaren Linien oder Kästen (nicht dünner als im ausgefüllten PDF), Kästchen für Status je Position (i.O., Mangel, n.A. als leere Rahmen), Platz für 4 Anwesende, 4 Schlüssel plus 2 Leerzeilen, je Gewerk 3 Leerzeilen für eigene Positionen mit Statuskästchen und eine Bemerkungszeile, 6 leere Mängelkarten (ohne Fotofeld), 6 leere Nachbestellungszeilen, grosse Felder für Bemerkung zur Einweisung und «Weitere Vereinbarungen» (mindestens 8 Zeilen), leere Unterschriftenboxen. Alle Abnahmevarianten stehen unmarkiert da.
- Dateiname der Vorlage: `Standuebergabeprotokoll_EVENOMENT_leer.pdf` (ohne Umlaut, damit jeder Drucker und jedes System den Namen sicher annimmt).
- Die Technik-Probe entfällt vollständig, nichts anderes darf an ihr hängen (Precache, Menü, Startseite, Tests, Python-Tests). Was die App aus der Probe noch braucht (`fitLongEdge`, `qualitaetsStufen`, `encodeToTarget`, `shrinkImage`, `formatBytes`), steht in `js/foto.js` und `js/format.js`.
- README: Deutsch (Schweizer Hochdeutsch), Sie-Form für Anwender, **keine feste Adresse der App** (die Testadresse ist eine Wegwerfadresse, die endgültige gibt EVENOMENT intern bekannt), keine Namen von Personen, keine Telefonnummern, keine E-Mail-Adressen.
- `robots.txt` im Wurzelverzeichnis ergänzen (Briefing). Sie wirkt unter einem `github.io`-Unterpfad nicht, schadet aber nicht, das `noindex`-Meta bleibt der eigentliche Schutz.
- Arbeitsbranch `claude/clever-bell-0p5pgt`, Commit-Footer nach Sitzungsvorgabe, `python3 tools/build_sw.py --label 5` nach jeder Änderung an App-Dateien (Tests und Hinweise auf Label `5`).

## Review Focus

1. **Vorlage gegen Schema:** Jeder geschützte Text steht wortgleich in der Vorlage (Gewerke, Positionen, Unterlagen, Rechtstext, Beschriftungen) und es steht nichts darin, was nur ins ausgefüllte PDF gehört (Entwurfsvermerk, Stand, Sperrvermerk, «Keine Mängel erfasst», «Keine Nachbestellungen erfasst», Fotos) (Task 1).
2. **Druckbarkeit:** A4-Ausdruck mit Schwarzweiss-Drucker: Schriften eingebettet, Linien sichtbar, nichts über dem Rand, keine leeren Seiten, Seitenzahlen stimmen, Seitenzahl der Vorlage überschaubar (höchstens 12 Seiten) (Task 1).
3. **Probe weg, nichts bricht:** alte Adressen `#probe`, gespeicherte Daten der Probe (eigene Datenbank `uebergabe-probe`), Service-Worker-Cache mit alter Dateiliste, Update von Version 4 auf 5 mit offenem Protokoll (Task 2).
4. **Anleitung stimmt mit der App überein:** jede Aussage im README ist mit dem tatsächlichen Verhalten geprüft (Knopfnamen, Abläufe, Grenzen) (Task 3).

---

### Task 1: Leere Druckvorlage

*Schwere Aufgabe, an Opus delegieren (Worktree). Besitzt nur: `js/pdf/**`, `tests/unit/pdf-dokument.test.js`, `tests/unit/vorlage.test.js` (neu), `tests/e2e/scenarios/pdf-vorlage.cjs` (neu), `tests/py/test_pdf_inhalt.py`.*

**Files:**
- Modify: `js/pdf/dokument.js`, `js/pdf/bausteine.js`, `js/pdf/erzeuge.js`
- Create: `tests/unit/vorlage.test.js`, `tests/e2e/scenarios/pdf-vorlage.cjs`

**Interfaces:**
- Produces: `buildDokument({protokoll, assets, zeit, vorlage?: boolean})`: bei `vorlage === true` entsteht die Vorlage nach den Regeln oben (das Protokoll liefert nur die Vorgaben der Schlüssel, `neuesProtokoll()` genügt). `erzeugeVorlagePdf(opts: {assetUrl: (pfad) => string, jetzt?: Date}): Promise<{blob: Blob, bytes: number, seiten: number, ms: number}>` in `js/pdf/erzeuge.js` (nutzt die vorhandene Lade- und Fontlogik, kein Foto-Rückruf).
- Consumes: `js/schema.js` (alle Texte), `js/protokoll.js` (`neuesProtokoll`), bestehende Bausteine.

- [ ] **Step 1: Tests schreiben (rot):** Unit: `buildDokument({vorlage: true})` enthält jede Gewerkbezeichnung, alle 71 Positionstexte, neun Unterlagen, drei Entscheidvarianten und die vier Rechtstext-Absätze wortgleich (Vergleich gegen das Schema), enthält weder `APP_TEXTE.entwurfHinweis` noch `sperrLabel` noch «Stand », «Keine Mängel erfasst.», «Keine Nachbestellungen erfasst.», kein Fotolabel; zählt 6 Mängelkarten (`mangel-1` bis `mangel-6`) ohne Eingabetext, mindestens 4 Anwesendenzeilen, je Gewerk 3 Leerzeilen für eigene Positionen, den Titel in Versalien; bleibt rein (zweimal gebaut ergibt gleiche JSON). E2E `pdf-vorlage`: im Browser `erzeugeVorlagePdf` aufrufen, PDF speichern: A4, höchstens 12 Seiten, Schriften eingebettet (`pdffonts`), unter 600 KB, `pdftotext` enthält alle Schema-Texte wortgleich (wie `test_pdf_inhalt.py`), kein «ENTWURF», kein «GESPERRT», kein Wort rechts über den Rand (`-bbox`), jede Seite hat «Seite x von y», Seiten gerendert und angesehen (Seite 1, eine Checklistenseite, Mängelseite, Abnahme, Unterschriften). Erzeugung unter 3 s bei CPU-Drosselung 4.
- [ ] **Step 2: Tests laufen lassen, müssen scheitern.**
- [ ] **Step 3: Implementieren.** Die Seiten selbst ansehen und beschreiben (Schreibfläche gross genug für Handschrift, Linien sichtbar, Abstände).
- [ ] **Step 4: Alle Tests grün, committen.**

---

### Task 2: Knopf «Leere Druckvorlage», Technik-Probe entfernen, robots.txt

**Files:**
- Modify: `js/liste.js`, `js/app.js`, `index.html`, `js/schema.js` (`APP_TEXTE`), `tests/py/test_pdf_zeichen.py`, `tests/py/test_build_sw.py`, `tests/unit/schema.test.js`, `tests/e2e/scenarios/formular.cjs`, `tests/e2e/scenarios/liste.cjs`
- Create: `robots.txt`, `tests/e2e/scenarios/vorlage-knopf.cjs`
- Delete: `js/probe/**`, `css/probe.css`, `tests/e2e/scenarios/probe-*.cjs`, die Unit-Tests der Probe (`tests/unit/photos.test.js`, `tests/unit/encode.test.js`, `tests/unit/pdf.test.js`, `tests/unit/share.test.js`, `tests/unit/report.test.js`, `tests/unit/ua.test.js`), soweit ihre Abdeckung in `foto.test.js`, `versand.test.js`, `pdf-dokument.test.js` liegt (je Datei prüfen und im Ledger festhalten, was an Abdeckung fehlt und ergänzt wird)

**Interfaces:**
- Consumes: `erzeugeVorlagePdf` (Task 1), `shareOrDownload`, `herunterladen` aus der Versandlogik.
- Produces: `APP_TEXTE.knopfVorlage` «Leere Druckvorlage», `vorlageHinweis` «Leeres Protokoll zum Ausdrucken und Ausfüllen von Hand. Es entsteht auf diesem Gerät und braucht kein Netz.», `vorlageFehler` «Die Druckvorlage konnte nicht erstellt werden. {grund}», `vorlageBereit` «Die Druckvorlage wurde erstellt.». In der Liste und im Menü ein Knopf `#vorlage`: erzeugt das PDF und teilt es (Teilen-Menü, sonst Download) unter dem Namen `Standuebergabeprotokoll_EVENOMENT_leer.pdf`. Route `#probe` fällt auf die Startseite zurück (unbekannte Routen tun das bereits). `robots.txt`: `User-agent: *` und `Disallow: /`.

- [ ] **Step 1: Tests schreiben (rot):** E2E `vorlage-knopf`: In der Liste erzeugt `#vorlage` ein PDF (echt, nicht gestubbt), Download mit dem Namen, `pdftotext` enthält den Titel und «Standdaten» und den Rechtstext, kein «ENTWURF», funktioniert im Flugmodus; mit gestubbtem Teilen wird `share` einmal mit der Datei aufgerufen; Fehler der Erzeugung zeigt `vorlageFehler` und die App bleibt bedienbar; Doppeltipp erzeugt einmal. Test, dass `#probe` auf der Startseite landet, dass `index.html`, `sw.js` und der Precache keine Probe-Dateien mehr nennen (Python), dass die Startseite keinen Probe-Knopf zeigt, dass `robots.txt` existiert. Bestehende Tests, die die Probe nannten, werden angepasst.
- [ ] **Step 2: Tests laufen lassen, müssen scheitern.**
- [ ] **Step 3: Implementieren, Probe entfernen, `python3 tools/build_sw.py --label 5`.** Gespeicherte Daten der Probe (`uebergabe-probe`) werden beim Start einmal gelöscht (`indexedDB.deleteDatabase`, Fehler werden ignoriert).
- [ ] **Step 4: Alle Tests grün (Unit, pytest, alle E2E), `check_texte.py` sauber, committen.**

---

### Task 3: README für Kolleginnen und Kollegen

**Files:**
- Create: `README.md`
- Modify: `.gitignore` (nur falls nötig)

**Interfaces:**
- Produces: `README.md` mit den Abschnitten **Was die App kann**, **Installieren** (iPhone und iPad: Safari, Teilen, «Zum Home-Bildschirm», nur die installierte App benutzen; Android: Chrome, «App installieren»), **Eine Übergabe durchführen** (neues Protokoll, ausfüllen, Fotos, Unterschreiben, «PDF erstellen», «Teilen» an Outlook, am Computer «PDF laden und Mail öffnen», Abschliessen und Sperren, Duplizieren), **Was Sie wissen müssen** (alle Daten bleiben auf dem Gerät, Gerätespeicher ist flüchtig: abgeschlossene Protokolle immer sofort als PDF verschicken und im Projektordner ablegen, bei Bedarf «Als Datei sichern»; Beweiswert entsteht durch den sofortigen Versand, nicht durch die Geräteuhr; eine gezeichnete Unterschrift ist keine qualifizierte elektronische Signatur; keine Personen fotografieren; Export enthält Kundendaten, sicher aufbewahren; Unterschriften werden bei jeder Änderung nach dem Unterschreiben gelöscht), **Updates** (App ganz beenden und neu öffnen, «Neue Version verfügbar» mit «Neu laden», Version im Menü), **Wenn etwas nicht geht** (Speicher voll, App öffnet nicht, Foto wird nicht angezeigt, Teilen zeigt keinen Betreff: «Betreff kopieren»), **Für Entwickler** (Aufbau, Tests, `tools/build_sw.py`, `tools/check_texte.py`, keine echten Kundendaten, `_referenz/` nie committen, Hosting und Adresse als Entscheid für immer).

- [ ] **Step 1: README schreiben.** Jede Aussage über Knöpfe und Abläufe gegen die App prüfen: Knopfnamen aus `js/schema.js` übernehmen, Abläufe im Browser nachspielen und im Ledger festhalten, was geprüft wurde.
- [ ] **Step 2: Prüfung:** `git ls-files` enthält kein `_referenz/`, im README steht keine feste App-Adresse, keine Namen, Nummern oder E-Mail-Adressen (`grep`), alle genannten Knopfnamen kommen in `js/schema.js` oder `index.html` vor (Skript, Ausgabe im Ledger), Rechtschreibung und Schweizer Schreibweise (kein «ß») geprüft.
- [ ] **Step 3: Committen.**

---

### Task 4: Zusammenführen, prüfen, ausrollen

**Files:**
- Modify: `sw.js`, `js/version.js` (Label `5`), `docs/superpowers/specs/2026-12-16-standuebergabe-pwa-design.md` (Abschnitt «Stand Phase 5» und Schlusszustand)

- [ ] **Step 1: Worktree von Task 1 zusammenführen, Precache bauen** (`python3 tools/build_sw.py --label 5`).
- [ ] **Step 2: Gesamtlauf** `pytest tests/py`, `node --test "tests/unit/*.test.js"`, `node tests/e2e/run.cjs`, `python3 tools/check_texte.py`, `python3 tools/build_sw.py --label 5 --check`. Erwartet: alles grün.
- [ ] **Step 3: Unabhängige Gegenprüfung** (Fable-Prüfer mit Gegenbeweis) über Phase 5, berechtigte Funde mit Test beheben.
- [ ] **Step 4: Pushen, Pages abwarten, Dateien byte-gleich vergleichen, Live-Browsertest** (Protokoll anlegen, ausfüllen, abschliessen, Liste, Vorlage, offline).
- [ ] **Step 5: Abschlussbericht mit Testanleitung für Geräte und den offenen Entscheiden** (URL, juristische Gegenlesung, Nachtrag, allgemeine Fotodokumentation).
