# Phase 4: Meine Protokolle, Duplizieren, Abschliessen und Sperren, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mehrere Protokolle lassen sich verwalten (Liste «Meine Protokolle», neu anlegen, fortsetzen, duplizieren, löschen, als Datei sichern und laden). Ein Protokoll lässt sich abschliessen: Es wird gesperrt, das PDF entsteht einmal mit Sperrvermerk und liegt mit dem Protokoll im Speicher, Versand und Download nutzen immer dieses PDF.

**Architecture:** Neue Routen `#protokolle`, `#protokoll/<id>`, `#neu`. Das Formular öffnet ein Protokoll nach ID und wird bei Status `abgeschlossen` schreibgeschützt (`<fieldset disabled>`, gesperrte Unterschriftenfelder). Abschliessen schreibt Protokoll und PDF in **einer** Transaktion (DB-Version 3, Store `pdfs`). Eine reine Logik-Schicht (`js/abschluss.js`, `js/austausch.js`, Funktionen in `js/protokoll.js`) trägt Duplizieren, Snapshot, Unterschriften-Regel, Export und Import. Web Locks verhindern, dass zwei Fenster dasselbe Protokoll gleichzeitig ändern.

**Tech Stack:** Vanilla JavaScript (ES-Module), IndexedDB, Web Locks API (wo vorhanden), pdfmake 0.3.16, Playwright, poppler.

**Spec:** `docs/superpowers/specs/2026-12-16-standuebergabe-pwa-design.md` (Abschnitte 2.2 Nr. 3 bis 6, 5.2, 5.4, 8d), `CLAUDE.md`. Vorgänger: `docs/superpowers/plans/2026-12-17-phase-3-fotos.md`.

## Global Constraints

- Alles aus den Plänen der Phasen 1a bis 3 gilt weiter (relative Pfade, keine externen Anfragen, Schweizer Hochdeutsch, «ss», keine Gedankenstriche und Mittelpunkte in UI-Texten, Rechtstexte unverändert, nur erfundene Testdaten).
- **Abgeschlossen heisst unveränderlich** (Spec 2.2 Nr. 3): kein Wiedereröffnen, kein Schreiben ins Protokoll, keine Fotoänderung. Korrekturen laufen über «Duplizieren».
- **Duplizieren übernimmt nur Stammdaten** (Spec 2.2 Nr. 4): `messe`, `gelaende`, `messestart`, `abbau`, `k_firma`, `k_name`, `k_funktion`, `k_tel`, `k_mail`, `e_pl`, `e_tel`, `e_notfall`, `e_bau`, `e_nachbest` und die Namen eigener Positionen (ohne Status). Nicht übernommen: Halle, Standnummer, Standname, Standgrösse, Standtyp, Projekt-Nr., Datum, Uhrzeit, Status, Häkchen, Bemerkungen, Anwesende, Schlüssel, Unterlagen, Mängel, Fotos, Nachbestellungen, Entscheid, Vereinbarungen, Unterschriften. Vorangekreuzte Häkchen oder Entscheide wären vorangekreuzte Rechtserklärungen.
- **Unterschriften-Regel** (Spec 2.2 Nr. 5, 5.4 Nr. 1): Sobald eine Unterschrift vorhanden ist, löscht jede Änderung an Inhalt oder Entscheid **beide** Unterschriften, mit Rückfrage. Änderungen an den Feldern der Unterschriftenbox (`sig_*`) und an den Unterschriften selbst zählen nicht.
- **Abschliessen** (Spec 5.4 Nr. 2): Prüfhinweise anzeigen, bestätigen lassen, `status = 'abgeschlossen'`, `lockedAt` einmalig setzen (nie überschreiben), `snapshot` der Klartexte (alle Positionen, Unterlagen, Entscheide, Rechtstext, Abschnittstitel) in den Datensatz, PDF aus dem eingefrorenen Stand erzeugen und in derselben Transaktion ablegen. Scheitert die PDF-Erzeugung oder das Schreiben, bleibt das Protokoll ein Entwurf.
- **Sperrzeitpunkt bleibt fest**: Beim erneuten Versand eines abgeschlossenen Protokolls wird das gespeicherte PDF verwendet, nie neu erzeugt.
- Sperrvermerk (Altformular, Statustext neu): «Gesperrt» und «Dieses Protokoll wurde am 17.12.2026 um 11:08 abgeschlossen und ist schreibgeschützt. Drucken und Versenden sind weiterhin möglich.» Beige Hinweisbox (CI), im Formular und im PDF anstelle des Entwurfsvermerks.
- Datenbankversion 3 mit Store `pdfs` (`protokollId` als Schlüssel, `data` als ArrayBuffer). Datenversion des Protokolls bleibt 2 (neue Felder `lockedAt`, `snapshot` sind optional, ältere Datensätze ohne sie bleiben gültig).
- Export als JSON-Datei (`.json`, Protokoll samt Fotos als Base64 und PDF als Base64), Import erzeugt immer ein **neues** Protokoll (neue IDs für Protokoll und Fotos, nie ein Überschreiben).
- Arbeitsbranch `claude/clever-bell-0p5pgt`, Commit-Footer nach Sitzungsvorgabe, `python3 tools/build_sw.py --label 4` nach jeder Änderung an App-Dateien (Tests und Hinweise auf Label `4` nachziehen).

## Review Focus

1. **Halb abgeschlossen:** Abschluss bricht ab (PDF-Fehler, Speicher voll, App beendet mitten im Abschliessen). Erwartet: entweder vollständig abgeschlossen mit PDF oder unverändert Entwurf, nie ein gesperrtes Protokoll ohne PDF (Task 1, 4).
2. **Gesperrt ist wirklich gesperrt:** jede Eingabeart (Tippen, Auswahl, Datum, Häkchen, «Alle i.O.», Positionen, Mängel, Fotos, Unterschrift zeichnen, Löschen) im abgeschlossenen Protokoll, auch über Tastatur, Neuzeichnen und Duplizieren. Erwartet: keine Änderung am gespeicherten Protokoll (Task 4).
3. **Unterschriften-Regel:** Änderung nach der Unterschrift, Abbruch der Rückfrage (Änderung wird zurückgenommen), Änderung nur an Namen, Ort oder Datum der Unterschriftenbox, schnelles Tippen (nur eine Rückfrage) (Task 4).
4. **Löschen und Datenschutz:** Löschen entfernt Protokoll, Fotos und PDF (auch bei Abbruch dazwischen), Export enthält Kundendaten und gehört in die Anleitung, Import fremder oder kaputter Dateien (kein JSON, falsche Version, fehlende Felder, riesige Datei, Skript-Inhalt in Texten) (Task 1, 3).
5. **Zwei Fenster und alte Daten:** dasselbe Protokoll in zwei Fenstern (zweites wird lesbar), Entwürfe der Datenversion 1 und 2 nach dem Update, Protokoll-ID in der Adresse fehlt oder ist unbekannt (Task 3, 4).

---

### Task 1: Speicher, Duplizieren, Snapshot, Unterschriften-Regel, Export und Import (Logik)

**Files:**
- Modify: `js/db.js`, `js/protokoll.js`, `js/schema.js` (`APP_TEXTE`), `tests/unit/protokoll.test.js`, `tests/e2e/scenarios/db.cjs`
- Create: `js/abschluss.js`, `js/austausch.js`, `tests/unit/abschluss.test.js`, `tests/unit/austausch.test.js`

**Interfaces:**
- Produces (`js/db.js`): `DB_VERSION = 3`, Store `pdfs`; `uebersicht(): Promise<Array<{id, status, createdAt, updatedAt, lockedAt, messe, standnr, standname, k_firma, datum, anzahlMaengel, anzahlFotos, pdfBytes}>>` (neueste zuerst; `pdfBytes` 0 ohne PDF); `speichereAbschluss(protokoll, pdf: {data: ArrayBuffer, name: string, bytes: number, erstellt: string}): Promise<void>` schreibt Protokoll und PDF in **einer** Transaktion und verweigert ein Protokoll, dessen `status !== 'abgeschlossen'` (`TypeError`) oder dessen gespeicherte Fassung bereits abgeschlossen ist (`Error` «bereits abgeschlossen»: kein Überschreiben); `ladePdf(protokollId): Promise<{data, name, bytes, erstellt} | null>`; `loesche(protokollId)` löscht zusätzlich das PDF; `speichere(p)` verweigert das Überschreiben eines gespeicherten Protokolls mit Status `abgeschlossen` (`Error`), ausser es ist `speichereAbschluss`.
- Produces (`js/protokoll.js`): `dupliziere(p, {jetzt?, erzeugeId?}): Protokoll` nach den Regeln oben (neues Protokoll Version 2, Status `entwurf`, leere Mängel, ein leeres Nachbestellungs- und zwei leere Anwesendenzeilen wie `neuesProtokoll`); `inhaltsAbdruck(p): string` (JSON ohne `updatedAt`, `sigK`, `sigE`, `status`, `lockedAt`, `snapshot` und ohne Felder `sig_*`); `loescheUnterschriften(p): p`; `hatUnterschrift(p): boolean`.
- Produces (`js/abschluss.js`): `erzeugeSnapshot(): object` (Datenversion, Abschnittstitel, Gewerke mit Positionen, Unterlagen, Entscheide, Rechtstext, Texte `untertitel`, `grundlage`), `schliesseAb(p, jetzt): Protokoll` (Kopie mit `status: 'abgeschlossen'`, `lockedAt = jetzt.toISOString()`, `snapshot`; wirft bei bereits abgeschlossenem Protokoll), `istGesperrt(p): boolean`, `sperrText(lockedAt): string` (Sperrvermerk mit Datum und Uhrzeit in lokaler Zeit).
- Produces (`js/austausch.js`): `exportiere(db, protokollId): Promise<{name: string, blob: Blob}>` (Dateiname `JJMMTT_Messe_Kunde_Protokoll.json` nach den Regeln von `dateiname()` in `js/versand.js`), `importiere(db, text: string): Promise<string>` gibt die neue Protokoll-ID zurück; wirft `Error` mit deutscher Meldung bei: kein JSON, fehlendes Protokoll, höhere Datenversion als die App kennt, mehr als 60 MB Text. Fotos werden mit neuen IDs gespeichert und in den Metadaten umgehängt, das PDF eines abgeschlossenen Protokolls wird mitgenommen.
- Produces (`js/schema.js`, `APP_TEXTE`): `sperrLabel` «Gesperrt», `sperrvermerk` «Dieses Protokoll wurde am {datum} um {zeit} abgeschlossen und ist schreibgeschützt. Drucken und Versenden sind weiterhin möglich.», `knopfAbschliessen` «Protokoll abschliessen», `abschliessenFrage` «Nach dem Abschliessen lässt sich das Protokoll nicht mehr ändern. Jetzt abschliessen?», `abschliessenHinweiseKopf` «Bitte beachten:», `abschliessenFehler` «Das Protokoll konnte nicht abgeschlossen werden. Es bleibt ein Entwurf. {grund}», `abgeschlossenStatus` «Das Protokoll ist abgeschlossen.», `listeTitel` «Meine Protokolle», `listeLeer` «Noch keine Protokolle. Mit «Neues Protokoll» beginnen Sie eine Übergabe.», `knopfNeuesProtokoll` «Neues Protokoll», `knopfOeffnen` «Öffnen», `knopfDuplizieren` «Duplizieren», `knopfLoeschen` «Löschen», `knopfSichern` «Als Datei sichern», `knopfLaden` «Protokoll aus Datei laden», `statusEntwurf` «Entwurf», `statusAbgeschlossen` «Abgeschlossen», `loeschenFrageEntwurf` «Entwurf endgültig löschen? Das lässt sich nicht rückgängig machen.», `loeschenFrageAbgeschlossen` «Abgeschlossenes Protokoll endgültig löschen? Bitte vorher das PDF verschicken und ablegen. Das lässt sich nicht rückgängig machen.», `duplikatHinweis` «Kopie erstellt. Übernommen sind nur die Stammdaten.», `importFehler` «Die Datei konnte nicht gelesen werden. {grund}», `importiert` «Protokoll geladen.», `unterschriftenFrage` «Eine Änderung löscht beide Unterschriften. Fortfahren?», `unterschriftenGeloescht` «Die Unterschriften wurden gelöscht, weil das Protokoll nach dem Unterschreiben geändert wurde. Bitte erneut unterschreiben.», `anderesFenster` «Dieses Protokoll ist in einem anderen Fenster geöffnet. Hier ist es nur lesbar.», `nichtGefunden` «Dieses Protokoll wurde nicht gefunden.», `zurListe` «Zu «Meine Protokolle»», `menuListe` «Meine Protokolle», `menuNeu` «Neues Protokoll».

- [ ] **Step 1: Tests schreiben (rot):** Unit: `dupliziere` übernimmt genau die Stammdaten (jeden nicht übernommenen Schlüssel einzeln prüfen, auch Unterschriften, Fotos, Mängel), eigene Positionen kommen ohne Status und mit neuer ID, das Original bleibt unverändert, zwei Duplikate haben verschiedene IDs; `inhaltsAbdruck` ändert sich bei Feld, Status einer Position, Mangel, Foto, Nachbestellung, Entscheid, **nicht** bei `sig_*`, Unterschriften, `updatedAt`; `loescheUnterschriften`, `hatUnterschrift`; `erzeugeSnapshot` enthält alle 71 Positionen und vier Rechtstext-Absätze wortgleich zum Schema; `schliesseAb` setzt Status und `lockedAt` aus `jetzt`, verändert das Original nicht, wirft bei bereits abgeschlossenem Protokoll und überschreibt `lockedAt` nie; `sperrText` nennt Datum und Uhrzeit in lokaler Zeit (Mitternachtsfall); `exportiere`/`importiere` mit einer Attrappen-Datenbank: Rundlauf ergibt ein gleiches Protokoll mit neuen IDs, Fotos hängen am neuen Protokoll, kaputtes JSON, fehlendes Protokoll, Datenversion 99, zu grosser Text, Skript-Zeichenketten in Feldern bleiben Text. E2E `db.cjs`: Upgrade von Datenbankversion 2 behält alles und legt `pdfs` an; `speichereAbschluss` schreibt beides atomar (bei erzwungenem Fehler im zweiten Schreibvorgang bleibt das Protokoll Entwurf und es gibt kein PDF), verweigert Entwurf und doppelten Abschluss; `speichere` überschreibt kein abgeschlossenes Protokoll; `loesche` entfernt Protokoll, Fotos und PDF; `uebersicht` liefert die Felder in der Reihenfolge neueste zuerst.
- [ ] **Step 2: Tests laufen lassen, müssen scheitern.**
- [ ] **Step 3: Implementieren** nach den Signaturen. Texte nur in `APP_TEXTE`, keine Texte im Code.
- [ ] **Step 4: Alle Tests grün, `python3 tools/check_texte.py` sauber, committen.**

---

### Task 2: PDF mit Sperrvermerk

*An Opus delegieren (Worktree). Besitzt nur: `js/pdf/**`, `tests/unit/pdf-dokument.test.js`, `tests/e2e/scenarios/pdf-protokoll.cjs`, `tests/py/test_pdf_inhalt.py`, `tests/fixtures/beispiel.js` (nur Erweiterung).*

**Files:**
- Modify: `js/pdf/dokument.js`, `js/pdf/bausteine.js` (falls ein Baustein nötig ist), Tests wie oben

**Interfaces:**
- Consumes: `protokoll.status`, `protokoll.lockedAt` (ISO-Text), `APP_TEXTE.sperrLabel`, `APP_TEXTE.sperrvermerk` (mit `{datum}` und `{zeit}`), `sperrText`-Logik: Datum `tt.mm.jjjj` und Uhrzeit `HH:MM` in lokaler Zeit des Geräts (`new Date(lockedAt)`).
- Produces: Bei `status === 'abgeschlossen'` steht unter dem Titel statt des Entwurfsvermerks ein beiger Sperrvermerk (Label «GESPERRT», darunter der Satz), bei `status !== 'abgeschlossen'` (auch fehlend) der Entwurfsvermerk wie bisher. Ein abgeschlossenes Protokoll ohne gültiges `lockedAt` zeigt den Vermerk ohne Datum (kein Absturz). `buildDokument` bleibt rein und liest keine Uhr (die Zeit stammt aus `lockedAt`, nicht aus `zeit`).

- [ ] **Step 1: Tests schreiben (rot):** Unit: Entwurf zeigt Entwurfsvermerk und keinen Sperrvermerk, abgeschlossen zeigt Sperrvermerk mit `17.12.2026` und `11:08` (Zeitzone des Prüflaufs, Erwartung aus derselben `Date`-Rechnung), keinen Entwurfsvermerk; kein `lockedAt` ergibt den Vermerk ohne Datum; derselbe Datensatz zu zwei verschiedenen `zeit`-Werten ergibt gleichen Sperrvermerk. E2E `pdf-protokoll`: abgeschlossenes Beispiel mit Fotos als PDF: `pdftotext` enthält «GESPERRT» und den Satz, kein «ENTWURF», Seite 1 gerendert und angesehen.
- [ ] **Step 2: Tests laufen lassen, müssen scheitern.**
- [ ] **Step 3: Implementieren.**
- [ ] **Step 4: Alle Tests grün, committen.**

---

### Task 3: Routen, Liste «Meine Protokolle», Neu, Duplizieren, Löschen, Sichern und Laden

**Files:**
- Create: `js/liste.js`, `tests/e2e/scenarios/liste.cjs`
- Modify: `js/app.js` (Routen `protokolle`, `protokoll/<id>`, `neu`; Startseite «Meine Protokolle» als Hauptknopf; Menü), `index.html` (Menüeinträge), `js/form/index.js` (`mountFormular(host, {id})`), `css/app.css`/`css/form.css`

**Interfaces:**
- Consumes: Task 1 (`uebersicht`, `dupliziere`, `exportiere`, `importiere`, `loesche`, `APP_TEXTE`).
- Produces: `mountListe(host): Promise<void>`; `mountFormular(host, {id?: string}): Promise<void>`: ohne `id` wie bisher (neuester Entwurf oder neues Protokoll), mit `id` genau dieses Protokoll (unbekannte ID zeigt `APP_TEXTE.nichtGefunden` mit Link `zurListe`). Routen: `#protokolle` (Liste), `#protokoll` (wie bisher), `#protokoll/<id>`, `#neu` (legt ein neues Protokoll an und ersetzt die Adresse durch `#protokoll/<id>`). Die Liste zeigt je Protokoll Messe, Stand, Kunde, Datum, Statusmarke (Entwurf, Abgeschlossen mit Zeitpunkt), Anzahl Mängel und Fotos und die Knöpfe Öffnen, Duplizieren, Als Datei sichern, Löschen. Duplizieren öffnet das neue Protokoll. Löschen fragt mit dem passenden Text, entfernt Protokoll, Fotos und PDF und zeichnet die Liste neu. «Protokoll aus Datei laden» öffnet einen Dateidialog (`.json`), bei Erfolg `APP_TEXTE.importiert` und das neue Protokoll in der Liste, bei Fehler `importFehler` mit der Meldung aus `importiere`.

- [ ] **Step 1: E2E `liste` schreiben (rot):** Leere Liste zeigt `listeLeer`; «Neues Protokoll» öffnet `#protokoll/<id>`; drei Protokolle (ein Entwurf, zwei weitere, eines abgeschlossen über die Datenbank angelegt) erscheinen neueste zuerst mit richtigen Angaben und Marken; Öffnen führt zum Formular des gewählten Protokolls (Messe stimmt); Duplizieren übernimmt nur Stammdaten (Halle leer, Messe gleich) und öffnet die Kopie, das Original bleibt; Löschen mit «Abbrechen» ändert nichts, mit «OK» entfernt Protokoll, Fotos und PDF (Datenbank geprüft); Fragetext unterscheidet Entwurf und Abgeschlossen; Sichern lädt eine Datei mit dem erwarteten Namen herunter, Laden derselben Datei erzeugt ein zweites Protokoll mit neuer ID, kaputte Datei zeigt die Meldung und ändert nichts; unbekannte ID in der Adresse zeigt `nichtGefunden`; Menü enthält «Meine Protokolle» und «Neues Protokoll»; alles funktioniert im Flugmodus.
- [ ] **Step 2: Test laufen lassen, muss scheitern.**
- [ ] **Step 3: Implementieren.** Die Liste lädt nur `uebersicht()` (keine Fotos), damit sie auch mit vielen Protokollen schnell bleibt.
- [ ] **Step 4: Alle E2E-Szenarien grün, committen.**

---

### Task 4: Abschliessen, Sperre, Unterschriften-Regel, Web Locks

**Files:**
- Create: `js/sperre.js`, `tests/e2e/scenarios/formular-abschliessen.cjs`
- Modify: `js/form/index.js`, `js/form/versand.js`, `js/form/unterschriften.js`, `css/form.css`

**Interfaces:**
- Consumes: Task 1 (`schliesseAb`, `sperrText`, `istGesperrt`, `speichereAbschluss`, `ladePdf`, `inhaltsAbdruck`, `loescheUnterschriften`, `hatUnterschrift`, `APP_TEXTE`), Task 2 (PDF mit Sperrvermerk), Task 3 (`mountFormular(host, {id})`).
- Produces (`js/sperre.js`): `erwerbeSperre(protokollId): Promise<{gehalten: boolean, freigeben(): void}>` über `navigator.locks` (exklusiv, `ifAvailable`); ohne Web Locks ist `gehalten` immer `true`.
- Verhalten im Formular: Nicht gehaltene Sperre oder Status `abgeschlossen` öffnet das Protokoll schreibgeschützt (`<fieldset disabled>` um die Abschnitte, Unterschriftenfelder mit `setzeSchreibschutz(true)`, kein Autosave, keine Knöpfe «Jetzt speichern» und «Formular leeren»), oben der Sperrvermerk (abgeschlossen) oder `anderesFenster` (nicht gehalten). «Protokoll abschliessen» steht im Versandblock nur bei Entwürfen: speichern, `pruefHinweise` und `abschliessenFrage` in **einer** Rückfrage anzeigen, `schliesseAb`, PDF mit `erzeugePdf` aus dem eingefrorenen Stand erzeugen, `speichereAbschluss` (Name nach `dateiname`), danach das Formular schreibgeschützt neu aufbauen und den Hinweis `abgeschlossenStatus` zeigen. Fehler zeigen `abschliessenFehler`, das Protokoll bleibt Entwurf. Bei abgeschlossenem Protokoll nutzt der Versandblock das gespeicherte PDF (`ladePdf`): «Teilen», «PDF herunterladen», «Mail mit Text öffnen» (Computer: «PDF laden und Mail öffnen»), «Betreff kopieren», «Adresse kopieren» wie bisher, ohne «PDF erstellen» und ohne «veraltet». Unterschriften-Regel: `ctx.aenderung()` vergleicht `inhaltsAbdruck` mit dem Stand davor; ändert sich der Inhalt und gibt es Unterschriften, fragt `unterschriftenFrage`: bei «OK» werden beide Unterschriften gelöscht (Pads leeren) und `unterschriftenGeloescht` erscheint, bei «Abbrechen» wird der Stand davor wiederhergestellt und das Formular neu gezeichnet.

- [ ] **Step 1: E2E `formular-abschliessen` schreiben (rot):** Entwurf mit Beispielinhalt abschliessen: Rückfrage enthält Prüfhinweise und `abschliessenFrage`; «Abbrechen» ändert nichts; «OK» ergibt Status `abgeschlossen`, `lockedAt` gesetzt, `snapshot` vorhanden, PDF in `pdfs` (beginnt mit `%PDF-`, `pdftotext` enthält Sperrvermerk, kein Entwurfsvermerk); das Formular ist schreibgeschützt (jedes Eingabeelement ist `disabled`, Pads gesperrt, Tastatureingabe und Klicks ändern nichts, gespeichertes Protokoll bleibt gleich); Neuladen öffnet weiterhin gesperrt mit demselben `lockedAt`; «Teilen» und «Herunterladen» liefern dasselbe gespeicherte PDF (Bytes gleich bei zweimaligem Herunterladen, Zeitstempel im PDF unverändert nach einer Stunde Uhrenvorstellung via Prüfhaken); Abschluss mit Fehler in der PDF-Erzeugung (Prüfhaken) lässt den Entwurf unverändert und zeigt `abschliessenFehler`; Abschluss mit Fehler beim Schreiben (Prüfhaken `QuotaExceededError`) lässt Entwurf und kein PDF; App-Abbruch (Seite schliessen) während der PDF-Erzeugung ergibt nach dem Öffnen einen unveränderten Entwurf; Unterschriften-Regel: nach beiden Unterschriften löscht eine Änderung beide (nach «OK»), «Abbrechen» stellt den alten Wert wieder her und behält die Unterschriften, Änderungen an Name, Ort und Datum der Unterschriftenbox lösen keine Rückfrage aus, schnelles Tippen fragt nur einmal; zweites Fenster mit derselben ID öffnet schreibgeschützt mit `anderesFenster`, das erste bleibt bedienbar, nach Schliessen des ersten lässt sich das Protokoll im zweiten neu öffnen; alles im Flugmodus.
- [ ] **Step 2: Test laufen lassen, muss scheitern.**
- [ ] **Step 3: Implementieren** nach den Interfaces. Die Schreibsperre gilt auch für Fotofelder und «+ Position»-Knöpfe (alles innerhalb der Abschnitte).
- [ ] **Step 4: Alle E2E-Szenarien grün, Gesamtlauf aller Prüfungen, committen.**

---

### Task 5: Zusammenführen, prüfen, ausrollen

**Files:**
- Modify: `sw.js`, `js/version.js` (Label `4`), `tests/py/test_build_sw.py` und `tools/build_sw.py` (Hinweise auf Label `4`), `docs/superpowers/specs/2026-12-16-standuebergabe-pwa-design.md` (Abschnitt «Stand Phase 4»)

- [ ] **Step 1: Worktree von Task 2 zusammenführen, Precache neu bauen** (`python3 tools/build_sw.py --label 4`).
- [ ] **Step 2: Gesamtlauf** `pytest tests/py`, `node --test "tests/unit/*.test.js"`, `node tests/e2e/run.cjs`, `python3 tools/check_texte.py`, `python3 tools/build_sw.py --label 4 --check`. Erwartet: alles grün.
- [ ] **Step 3: Unabhängige Gegenprüfung** (mehrere Fable-Prüfer mit Gegenbeweis), berechtigte Funde mit Test beheben.
- [ ] **Step 4: Pushen, Pages abwarten, Dateien byte-gleich vergleichen, Live-Browsertest** (Protokoll anlegen, abschliessen, Liste, offline).
