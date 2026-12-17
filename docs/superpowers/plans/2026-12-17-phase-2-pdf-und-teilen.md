# Phase 2 (neu): PDF und Teilen aus dem Formular, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aus dem ausgefüllten Formular entsteht ein PDF im Stil des EVENOMENT-Briefpapiers mit allen Abschnitten und beiden Unterschriften, das über das Teilen-Menü als Mail-Anhang verschickt werden kann. Dazu die Knöpfe «Jetzt speichern», «PDF erstellen», «Teilen», «PDF herunterladen» und «Mail mit Text öffnen».

**Architecture:** Das PDF entsteht in zwei Stufen: eine reine Funktion `buildDokument(protokoll, assets)` beschreibt das Dokument für pdfmake, `erzeugePdf` lädt pdfmake, Schriften und Bilder und liefert ein Blob. Dateiname, Mailtext, Prüfhinweise und Teilen liegen in `js/versand.js` (rein und in Node testbar). Das Formular zeigt die Knöpfe oben, hält das erzeugte PDF im Arbeitsspeicher und sperrt «Teilen», sobald sich das Protokoll danach ändert.

**Tech Stack:** Vanilla JavaScript (ES-Module), pdfmake 0.3.16 (lokal in `vendor/`), Schriften Inter und Reem Kufi als TTF in `assets/fonts/`; `node --test`, pytest, Playwright; `pdftotext`, `pdffonts`, `pdfinfo`, `pdftoppm` (poppler) für die Prüfung der erzeugten PDF.

**Spec:** `docs/superpowers/specs/2026-12-16-standuebergabe-pwa-design.md` (Abschnitte 6, 8b, 8d) und `CLAUDE.md`. Vorgänger: `docs/superpowers/plans/2026-12-17-phase-1b-formular.md`.

## Global Constraints

- Alles aus Phase 1a und 1b gilt weiter (relative Pfade, keine externen Anfragen, Schweizer Hochdeutsch, «ss», keine Gedankenstriche und Mittelpunkte in selbst geschriebenen UI-Texten, Rechtstexte unverändert).
- **Alle geschützten Texte im PDF kommen aus `js/schema.js`**, nie hartcodiert: Rechtstext, Abschnittstitel, Beschriftungen, Gewerke, Unterlagen, Abnahmevarianten, Legenden. Titel und Labels in Reem Kufi Bold, Versalien im Code (`toLocaleUpperCase('de-CH')`), Fliesstext Inter.
- Layout nach dem Druck-CSS des Altformulars (`@media print`, `legacy/Standuebergabeprotokoll_EVENOMENT.html`): A4, Ränder links 29.2 mm, oben 24 mm, rechts 18 mm, unten 34 mm; Briefbogen (`assets/img/briefbogen.jpg`) als Hintergrund jeder Seite; Logo nur auf Seite 1, 47.6 mm breit, **33.1 mm von der Seitenoberkante**, Titel 14 mm darunter; Fusszeile mit Adresse (8 pt) und QR-Code als Vektor (`assets/img/qr.svg`) und «Seite x von y» auf jeder Seite; Schriftgrössen px mal 0.75 in pt aus dem Druck-CSS (`--x:11px`, `--s:10px`, `--xs:9.5px`: Titel 20.6 pt, Abschnittstitel 12.4 pt, Text 8.25 pt, Hinweise 7.5 pt, Labels 7.1 pt); Farben Schwarz `#101011`, Violett `#503689`, Beige `#B39E89` (nur Hinweisblöcke), Rand des Beige-Blocks 3 px. Fusszeilentext im Fluss, nie mit `absolutePosition`.
- Aus der Probe übernommene Regeln: Überschrift und Folgeblock in einem gemeinsamen `unbreakable`-Stack; Fotoraster höchstens 3 pro Zeile (Fotos folgen in Phase 3); Schriften und Bilder werden einmal per `fetch` gelesen und über `pdfMake.addVirtualFileSystem` übergeben, pdfmake ruft zur Laufzeit nichts ab.
- **Alle Texte werden vor dem Setzen in Normalform NFC gebracht** (sonst wird ein zerlegtes «ü» zu «u?»). Zeichen ausserhalb der Schrift werden durch «?» ersetzt und dem Aufrufer gemeldet, Zeilenumbrüche bleiben Zeilenumbrüche, Tabulatoren werden zu Leerzeichen.
- Daten werden nie mit `new Date('2026-12-17')` gelesen (UTC-Falle), sondern zerlegt. Anzeige Datum `17.12.2026`, Uhrzeit `09:30`.
- Leere eigene Positionen, leere Nachbestellungen, leere Anwesende und Schlüssel, die nur die Vorgabebezeichnung tragen, fallen im PDF weg.
- Das PDF trägt bis zum Abschliessen (Phase 4) einen beigen Hinweis «Entwurf, noch nicht abgeschlossen» unter dem Titel. Fotos und Sperrvermerk gehören nicht zu dieser Phase.
- Dateiname wie im Altformular: `JJMMTT_Messe_Kunde_Übergabeprotokoll.pdf` (lokales Datum, mit «Ü»).
- Mailtext und Betreff wie im Altformular (Sie-Form, Notfallnummer im Text). Beim Teilen steht der Betreff zusätzlich als erste Zeile des Textes (Outlook nimmt sie als Betreff).
- Arbeitsbranch `claude/clever-bell-0p5pgt`, Commit-Footer nach Sitzungsvorgabe, Versionskennung `2` (`python3 tools/build_sw.py --label 2`, Tests und Hinweise entsprechend nachziehen).

## Review Focus

1. **Das PDF enthält alles, was eingegeben wurde, nichts abgeschnitten:** lange Texte, Zeilenumbrüche in Textfeldern, 30 Zeilen Vereinbarungen, Zeichen ausserhalb der Schrift (Ersatz «?» mit Hinweis), zerlegte Umlaute (Test: Task 2).
2. **Ein veraltetes PDF wird nicht verschickt:** wird nach «PDF erstellen» etwas geändert, ist «Teilen» gesperrt und ein Hinweis verlangt ein neues PDF (Test: Task 3).
3. **Teilen wird abgebrochen, abgelehnt oder doppelt getippt:** Abbruch ist kein Fehler, Ablehnung führt zum Download, Doppeltipp teilt einmal (Test: Task 1 und 3).
4. **Rechtstext, Gewerke und Beschriftungen im PDF sind wortgleich mit dem Schema** (Test: `pdftotext` gegen das Schema, Task 2).
5. **Randfälle:** leeres Protokoll, Extremprotokoll (23 Mängel, 39 eigene Positionen, 80 Zeichen lange Wörter), nur eine Unterschrift: das PDF entsteht, bricht sauber um und bleibt unter 1 MB und 3 Sekunden bei gedrosselter CPU (Test: Task 2).

---

### Task 1: Dateiname, Mailtext, Prüfhinweise und Teilen

**Files:**
- Create: `js/format.js`, `js/versand.js`, `tests/unit/format.test.js`, `tests/unit/versand.test.js`
- Modify: `js/schema.js` (`TEXTE.keineNachbestellungen` wortgleich aus dem Altformular, `APP_TEXTE` für Hinweise), `tools/check_texte.py` (Einlesen von `keineNachbestellungen`)

**Interfaces:**
- Produces (`js/format.js`): `formatDatum(iso: string): string` (`'2026-12-17'` gibt `'17.12.2026'`, ungültig oder leer gibt `''`, ohne `Date`-Parsing), `formatZeit(zeit: string): string` (`'09:30'` bleibt, sonst `''`), `heuteJJMMTT(jetzt: Date): string` in lokaler Zeit.
- Produces (`js/versand.js`): `dateiname(fields: object, jetzt?: Date): string` (Regeln wie `fileName()` im Altformular: Datum der Übergabe als `JJMMTT`, sonst heute lokal; Messe, Kunde, Leerzeichen werden Bindestriche, `\/:*?"<>|` entfallen, Unterstriche werden Bindestriche, leere Bausteine `Messe` und `Kunde`, Kunde fällt auf den Standnamen zurück; Endung `.pdf`, «Übergabeprotokoll» mit «Ü»); `betreff(fields): string`; `mailText(fields): string` (Text wie `sendMail()` im Altformular, Datum `17.12.2026`); `teilenText(subject, body): string` (Betreff als erste Zeile, Leerzeile, Text); `mailtoUrl(an: string, subject: string, body: string): string`; `shareOrDownload({file, title, text, nav, download}): Promise<'shared'|'cancelled'|'downloaded'>` (wie in `js/probe/share.js`, `InvalidStateError` zählt als Abbruch); `pruefHinweise(p: Protokoll): string[]` mit deutschen Hinweisen aus `APP_TEXTE`: kein Abnahmeentscheid; Unterschrift Kunde fehlt; Unterschrift EVENOMENT fehlt; E-Mail des Kunden fehlt; «Abnahme ohne Mängel» gewählt, obwohl Mängel in Checkliste oder Mängelliste stehen; Mängel ohne Priorität (mit Anzahl); mehr Mängel in der Checkliste als in der Mängelliste (mit Zahlen).

- [ ] **Step 1: Unit-Tests** `format.test.js` und `versand.test.js`: `formatDatum('2026-12-17')` ist `17.12.2026`, `formatDatum('')` und `'abc'` sind `''`, Ergebnis unabhängig von der Zeitzone (Test mit `process.env.TZ` ist nicht nötig, weil kein `Date` verwendet wird); `dateiname`: Datum `2026-12-17`, Messe `Probemesse 2027`, Kunde `Muster AG` gibt `261217_Probemesse-2027_Muster-AG_Übergabeprotokoll.pdf`; leere Felder geben `JJMMTT_Messe_Kunde_Übergabeprotokoll.pdf` mit dem lokalen Datum von `jetzt`; Kunde leer und Standname `Bäckerei Müller` gibt `Bäckerei-Müller`; `a/b:c*d?` verliert die verbotenen Zeichen; `a_b` wird `a-b`; Mitternachtsfall: `jetzt` = lokal `2026-12-18 00:30` ergibt `261218`. `betreff`: `Standübergabeprotokoll Probemesse 2027, Stand C 117, Muster AG`, fehlende Teile entfallen. `mailText`: enthält `Guten Tag Regula Brändli`, `(Halle 5, Stand C 117)`, `vom 17.12.2026`, die Notfallnummer, schliesst mit `Freundliche Grüsse`, Projektleitung, `EVENOMENT AG`; ohne Notfallnummer die Telefonnummer, ohne beide `der bekannten Nummer`. `teilenText`: erste Zeile ist der Betreff. `mailtoUrl` kodiert Umlaute und Zeilenumbrüche. `shareOrDownload`: die vier Fälle aus `tests/unit/share.test.js` (kein `canShare`, `shared`, `AbortError`, `NotAllowedError`) plus `InvalidStateError` als Abbruch. `pruefHinweise`: leeres Protokoll nennt Entscheid, beide Unterschriften und E-Mail; `beispielProtokoll()` (Fixture) nennt nur «Mängel ohne Priorität» nicht (alle haben eine), dafür nichts Kritisches ausser fehlender Prüfung; ein Protokoll mit `entscheid: 'ohne'` und einem `warn` nennt den Widerspruch; ein neuer Mangel ohne Priorität wird gezählt; drei `warn` ohne Mängelliste nennt die Zahlen.
- [ ] **Step 2: Tests laufen lassen, müssen scheitern.**
- [ ] **Step 3: `js/format.js`, `js/versand.js`, Schema und Textprüfung ergänzen.** `TEXTE.keineNachbestellungen` wortgleich aus dem Altformular (`Keine Nachbestellungen erfasst.`), in `tools/check_texte.py` einlesen und prüfen. Neue Texte nur in `APP_TEXTE`.
- [ ] **Step 4: Alle Tests grün (inklusive `python3 tools/check_texte.py`), committen.**

---

### Task 2: PDF-Dokument

*Schwere Aufgabe, an Opus delegieren (Worktree). Besitzt nur: `js/pdf/**`, `tests/unit/pdf-dokument.test.js`, `tests/e2e/scenarios/pdf-protokoll.cjs`, `tests/py/test_pdf_inhalt.py`. Fasst `js/form/**`, `js/versand.js`, `js/schema.js` nicht an (`js/probe/**` darf als Vorlage gelesen werden).*

**Files:**
- Create: `js/pdf/masse.js`, `js/pdf/text.js`, `js/pdf/bausteine.js`, `js/pdf/dokument.js`, `js/pdf/erzeuge.js`, `tests/unit/pdf-dokument.test.js`, `tests/e2e/scenarios/pdf-protokoll.cjs`, `tests/py/test_pdf_inhalt.py`

**Interfaces:**
- Consumes: `js/schema.js` (alle Texte), `js/protokoll.js` (`zaehler`), `js/format.js` (`formatDatum`, `formatZeit`; bis Task 1 integriert ist, lokal gleichwertig nachbauen und später durch den Import ersetzen lassen), `tests/fixtures/beispiel.js` (`beispielProtokoll`, `leeresProtokoll`, `extremProtokoll`).
- Produces (`js/pdf/text.js`): `normalisiere(s: string): string` (NFC, Tabulator zu Leerzeichen, Zeilenumbrüche bleiben), `ersetzeUnbekannte(s: string): {text: string, ersetzt: string[]}` (Zeichen ausserhalb von Inter, ausser `\n`, werden «?»), `gross(s: string): string`.
- Produces (`js/pdf/dokument.js`): `buildDokument({protokoll, assets, zeit}): {definition: object, ersetzt: string[]}` als reine Funktion ohne DOM; `assets = {briefbogen: string, logo: string, qr: string, unterschriften?: {K?: string, E?: string}}` (Daten-URLs und SVG-Text), `zeit: Date` für den Zeitstempel. Aufbau des Dokuments in dieser Reihenfolge: Titel und Untertitel, bei `status === 'entwurf'` der beige Hinweis `APP_TEXTE.entwurfHinweis`; 01 Standdaten (Felder im Raster wie im Formular, leere Felder bleiben als leere Felder stehen); 02 Kontakte (Kunde, EVENOMENT, Anwesende ohne leere Zeilen); 03 Checkliste (Legende mit drei Marken, alle 13 Gewerke mit Kopfzeile Code, Titel und Zähler, jede Position mit Text und der gewählten Statusmarke, eigene Positionen nur mit Name oder Status, Bemerkung des Gewerks nur wenn gefüllt); 04 Schlüssel (Zeilen mit Anzahl oder Bemerkung, sonst weg); 05 Einweisung und Unterlagen (neun Zeilen mit gezeichnetem Kästchen und Haken statt Zeichen, dazu Bemerkung); 06 Mängelliste (Prioritätslegende, je Mangel eine zusammenhaltende Karte mit Gewerk als «Code Titel», Ort, Beschreibung mit Zeilenumbrüchen, Priorität, Frist, Verantwortlich, erledigt am, Sichtvermerk; ohne Mängel `APP_TEXTE.keineMaengel`); 07 Nachbestellungen (Hinweis, nicht leere Zeilen, sonst `TEXTE.keineNachbestellungen`); 08 Abnahmeentscheid (alle drei Varianten mit Markierung der gewählten, bei «zurückgestellt» der neue Termin, «Weitere Vereinbarungen» mit Zeilenumbrüchen, danach der Rechtsblock mit den vier Absätzen im Beige-Block); 09 Unterschriften (zwei Boxen nebeneinander: EVENOMENT links, Kunde rechts, je Name, Ort, Datum, Unterschriftsbild oder leeres Feld); die Zeile `TEXTE.grundlage`. Fusszeile und Seitenzahl auf jeder Seite.
- Produces (`js/pdf/erzeuge.js`): `erzeugePdf(protokoll: Protokoll, opts: {assetUrl: (pfad: string) => string, jetzt?: Date}): Promise<{blob: Blob, bytes: number, seiten: number, ms: number, ersetzt: string[]}>`. Lädt pdfmake bei Bedarf über ein `<script>`-Element (`vendor/pdfmake.min.js`), liest Schriften und Bilder per `fetch(opts.assetUrl(pfad))` einmal und übergibt sie per virtuellem Dateisystem. Die Seitenzahl kommt aus dem erzeugten PDF.

- [ ] **Step 1: Unit-Tests** `pdf-dokument.test.js` mit der Fixture: `normalisiere('u\u0308')` ist `ü`; `ersetzeUnbekannte('Привет\nŁukasz')` ersetzt nur die sechs kyrillischen Zeichen und lässt `\n`; `buildDokument` mit `beispielProtokoll()`: Seitenränder, Hintergrund auf jeder Seite, Logo nur auf Seite 1 bei 33.1 mm, kein `absolutePosition` in der Fusszeile, alle Abschnittstitel aus dem Schema in Versalien, die vier Rechtstext-Absätze wortgleich, alle 71 Positionstexte vorhanden, die leere eigene Position und die leere Nachbestellung fehlen, der leere Schlüssel (`Vitrine` ohne Anzahl) fehlt, `Brändli`, `Łukasz Čolić` und die zwei Zeilen der Vereinbarungen sind enthalten, Entwurfshinweis vorhanden; mit `status: 'abgeschlossen'` fehlt der Hinweis; mit `leeresProtokoll()` entsteht ein gültiges Dokument ohne Mängel (Text `keineMaengel`) und mit den Abschnitten 01 bis 09; mit `extremProtokoll()` meldet `ersetzt` die kyrillischen Zeichen und das Emoji.
- [ ] **Step 2: E2E `pdf-protokoll`:** im Browser `erzeugePdf` mit den drei Fixtures aufrufen (Import über `./tests/fixtures/beispiel.js`), PDF speichern und mit `pdftotext`, `pdfinfo`, `pdffonts`, `pdfimages` prüfen: beginnt mit `%PDF-`, A4, Inter und ReemKufi eingebettet, zwei Unterschriftsbilder (PNG) beim Beispiel, Beispiel kleiner als 1 MB und mindestens 4 Seiten, `pdftotext` enthält `Čolić`, `Łukasz`, `Brändli`, alle vier Rechtstext-Absätze und jede Abschnittstitel-Nummer, jede Seite «Seite x von y»; Wortgleichheit: jeder Absatz aus `RECHTSTEXT`, `ENTSCHEIDE` und jede Gewerk-Position erscheint im extrahierten Text (Leerraum vereinheitlicht); Extremprotokoll erzeugt ein PDF unter 1.5 MB, mit CPU-Drosselung 4 (CDP `Emulation.setCPUThrottlingRate`) unter 3 Sekunden Erzeugungszeit und ohne abgeschnittenen Text (letzter Satz der Vereinbarungen steht im Text); leeres Protokoll ergibt ein gültiges PDF mit mindestens 3 Seiten. Python-Test `test_pdf_inhalt.py` prüft mit `pdftotext` die Wortgleichheit gegen `tools/check_texte.lade_schema()` für eine mit dem E2E erzeugte Datei (Datei aus dem Szenario in `tmp` ablegen).
- [ ] **Step 3: Tests laufen lassen, müssen scheitern.**
- [ ] **Step 4: `js/pdf/*` implementieren.** Die Probe (`js/probe/pdf.js`) und der frühe Spike zeigen bewährte Muster (Maße, Fusszeile im Fluss, Unterschriftenboxen, Kopf und Logo), nichts davon wird unverändert übernommen. Darstellung selbst prüfen: Seiten mit `pdftoppm` rendern und ansehen, besonders Seite 1 (Logo unter dem Bogen), Checkliste, Mängelkarten, Abnahme, Unterschriften.
- [ ] **Step 5: Alle Tests grün, committen.**

---

### Task 3: Knöpfe im Formular

**Files:**
- Create: `js/form/versand.js`, `tests/e2e/scenarios/formular-versand.cjs`
- Modify: `js/form/index.js` (Kopfleiste), `js/schema.js` (`APP_TEXTE`), `css/form.css`

**Interfaces:**
- Consumes: `erzeugePdf` (Task 2), `dateiname`, `betreff`, `mailText`, `teilenText`, `mailtoUrl`, `shareOrDownload`, `pruefHinweise` (Task 1), `createAutosave` (`flush`), `describeError`.
- Produces: `baueVersand(ctx, {flush}): {kopf: HTMLElement[], karte: HTMLElement, protokollGeaendert(): void}`. Kopfleiste mit den Knöpfen «Jetzt speichern» (ruft `flush`, zeigt «Entwurf gespeichert um HH:MM») und «PDF erstellen». Nach dem Erstellen erscheint eine Karte `#pdf-karte` mit Grösse, Seitenzahl und Zeit, den Hinweisen aus `pruefHinweise` (nicht blockierend), der Adresse des Kunden mit Knopf «Adresse kopieren» und den Knöpfen «Teilen» (eigener Tipp, `canShare` vorher prüfen, Doppeltipp gesperrt), «PDF herunterladen» und «Mail mit Text öffnen» (mit Hinweis «Der Anhang muss von Hand angefügt werden.»). `protokollGeaendert()` wird bei jeder Änderung aufgerufen: ist ein PDF vorhanden, wird die Karte als veraltet markiert (`data-veraltet="true"`, Hinweis «Das PDF ist nicht mehr aktuell. Bitte neu erstellen.»), «Teilen», «Herunterladen» und «Mail» sind gesperrt, bis ein neues PDF erstellt ist. Meldungen mit `role="alert"` bei Fehlern (PDF kann nicht erstellt werden, Zeichen ersetzt mit Liste der Zeichen).

- [ ] **Step 1: E2E `formular-versand` schreiben (rot):** Formular mit der Fixture befüllen (Zustand über `import('./tests/fixtures/beispiel.js')` direkt in IndexedDB schreiben, dann `#protokoll` öffnen); «Jetzt speichern» zeigt die Uhrzeit; «PDF erstellen» ergibt die Karte mit Seitenzahl grösser 3; Hinweise nennen bei einem Protokoll ohne Unterschrift beide Unterschriften; mit gestubbtem `navigator.canShare` und `navigator.share` (aus `probe-teilen.cjs`): «Teilen» ruft `share` einmal mit Datei `261217_Probemesse-2027_Muster-AG_Übergabeprotokoll.pdf` vom Typ `application/pdf`, Titel gleich Betreff, Text beginnt mit dem Betreff; Doppeltipp teilt einmal und löst keinen Download aus; Änderung eines Feldes nach dem Erstellen sperrt «Teilen» und zeigt den Hinweis, nach erneutem «PDF erstellen» ist «Teilen» wieder aktiv; «PDF herunterladen» liefert die Datei; «Mail mit Text öffnen» baut `mailto:` mit der Adresse des Kunden, Betreff und Text; ohne Teilen-Unterstützung wird heruntergeladen; Zeichen ausserhalb der Schrift ergeben einen sichtbaren Hinweis mit den Zeichen; ein Fehler in `erzeugePdf` (gestubbt) zeigt eine Meldung und die App bleibt bedienbar; das erzeugte PDF enthält die Eingaben des Formulars (`pdftotext`: Messe, Standnummer, Mangeltext); Offline funktioniert alles.
- [ ] **Step 2: Test laufen lassen, muss scheitern.**
- [ ] **Step 3: `js/form/versand.js` und die Kopfleiste implementieren**, `ctx.aenderung()` ruft zusätzlich `protokollGeaendert()`.
- [ ] **Step 4: Alle E2E-Szenarien grün, committen.**

---

### Task 4: Zusammenführen, prüfen, ausrollen

**Files:**
- Modify: `sw.js`, `js/version.js` (Neuaufbau mit Label `2`), Tests, die das Label `1b` nennen, Dokumente

**Interfaces:**
- Consumes: alles aus Task 1 bis 3.

- [ ] **Step 1: Label** `1b` durch `2` ersetzen (`tests/py/test_build_sw.py`, Hinweise), `python3 tools/build_sw.py --label 2`.
- [ ] **Step 2: Gesamtlauf** `pytest tests/py`, `node --test "tests/unit/*.test.js"`, `node tests/e2e/run.cjs`, `python3 tools/check_texte.py`, `python3 tools/build_sw.py --label 2 --check`. Erwartet: alles grün.
- [ ] **Step 3: Unabhängige Prüfung** des Branch-Diffs durch einen Fable-5.2-Agenten (Datenverlust, Wortgleichheit im PDF, veraltetes PDF, Randfälle, Review Focus). Berechtigte Funde mit Test beheben.
- [ ] **Step 4: Pushen, Live-Prüfung** (Version, Dateien byte-gleich, Browser-Test gegen die Pages-Adresse: ausfüllen, PDF erstellen, offline).
- [ ] **Step 5: Testanleitung für Michi** (iPhone, S23, iPad): Update holen, Protokoll ausfüllen und unterschreiben, «PDF erstellen», PDF ansehen (Seite 1 Logo, Checkliste, Rechtstext), «Teilen» in Outlook (Betreff, Anhang, Dateiname), «PDF herunterladen», Änderung nach dem Erstellen sperrt «Teilen», Flugmodus.
