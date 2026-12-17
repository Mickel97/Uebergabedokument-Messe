# Phase 3: Fotos pro Mangel, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pro Mangel lassen sich Fotos mit der Kamera aufnehmen oder aus der Galerie wählen, verkleinert auf dem Gerät speichern, mit Bildunterschrift versehen, entfernen und erscheinen im PDF unter dem Mangel.

**Architecture:** Die Foto-Binärdaten liegen als ArrayBuffer in einem eigenen IndexedDB-Store `fotos`, das Protokoll trägt nur Metadaten (`m.fotos`). Verkleinern ist ein eigenes Modul `js/foto.js` (aus der Technik-Probe übernommen). Das PDF lädt die Fotos über einen Rückruf `ladeFoto(id)` und setzt sie als JPEG-Daten-URL ein.

**Tech Stack:** Vanilla JavaScript (ES-Module), IndexedDB, Canvas/`createImageBitmap`, pdfmake 0.3.16, Playwright (`setInputFiles`), `pdfimages`/`pdftotext` zur PDF-Prüfung.

**Spec:** `docs/superpowers/specs/2026-12-16-standuebergabe-pwa-design.md` (Abschnitte 2.2, 5.2, 6.3, 7, 8d), `CLAUDE.md` (Abschnitt Fotos). Vorgänger: `docs/superpowers/plans/2026-12-17-phase-2-pdf-und-teilen.md`.

## Global Constraints

- Alles aus den Plänen der Phasen 1a bis 2 gilt weiter (relative Pfade, keine externen Anfragen, Schweizer Hochdeutsch, «ss», keine Gedankenstriche und Mittelpunkte in selbst geschriebenen UI-Texten, Rechtstexte unverändert, nur erfundene Testdaten, Fotos der Tests sind erzeugte Bilder).
- Kamera über `<input type="file" accept="image/*" capture="environment">`, Galerie über ein zweites Feld ohne `capture` (zwei Knöpfe, Spec 3 Nr. 14). Kein `getUserMedia`.
- Verkleinern vor dem Speichern: lange Kante höchstens 1600 px, JPEG-Startqualität 0.75, Zielgrösse 350 KB mit Qualitätsleiter abwärts bis 0.45 (Safari erzeugt bei gleicher Qualität grössere Dateien), Ausrichtung aus den Bilddaten (`createImageBitmap(datei, {imageOrientation: 'from-image'})`).
- Fotos als **ArrayBuffer** in IndexedDB, nicht als Blob (Spec 5.2). Das Protokoll selbst enthält nie Foto-Binärdaten, damit Autosave und Fingerabdruck klein bleiben.
- Autosave schreibt **vor dem Öffnen der Kamera** (Spec 5.2): Der Knopf startet `flush()` und öffnet den Dateidialog im selben Tipp.
- Gesamtgrösse der Fotos anzeigen, Warnung ab **15 MB** (Spec 7). Hinweis im UI: «Bitte keine Personen fotografieren.»
- Datenversion `SCHEMA_VERSION` wird **2**, Datenbankversion 2. Migration 1 auf 2 ergänzt `fotos: []` in jedem Mangel. Vorhandene Entwürfe bleiben erhalten.
- Foto-Metadaten im Protokoll: `m.fotos = [{ id, bytes, breite, hoehe, bildtext }]`. Die Bildunterschrift liegt im Protokoll (nicht im Foto-Store), damit Autosave, Fingerabdruck und Duplizieren sie erfassen (Abweichung von Spec 5.2, Ledger).
- PDF: höchstens 3 Fotos pro Zeile, Breiten zentral berechnet, Foto nie verzerrt, Bildunterschrift klein darunter. Ein Mangel mit nur einem Foto und sonst leer zählt als gefüllt.
- Arbeitsbranch `claude/clever-bell-0p5pgt`, Commit-Footer nach Sitzungsvorgabe, `python3 tools/build_sw.py --label 3` nach jeder Änderung an App-Dateien (Tests und Hinweise auf Label `3` nachziehen).

## Review Focus

1. **Foto geht verloren oder bleibt verwaist:** App-Ende zwischen Speichern des Bildes und Speichern des Protokolls, Foto entfernen, Mangel entfernen, Protokoll löschen, Formular leeren. Erwartet: nie ein Verweis ohne Bild, verwaiste Bilder werden beim Öffnen bereinigt (Task 1, 4).
2. **Grosse und seltsame Bilder:** 48-Megapixel-Foto, Hochformat mit EXIF-Drehung, Foto im falschen Format (HEIC, PNG, keine Bilddatei), 0-Byte-Datei, Auswahl von zehn Fotos auf einmal. Erwartet: aufrechtes, verkleinertes JPEG oder eine verständliche Meldung, nie ein leeres Foto, die App bleibt bedienbar (Task 2, 4).
3. **Speicher voll beim Foto:** `QuotaExceededError` beim Speichern. Erwartet: Meldung, kein Verweis im Protokoll (Task 4).
4. **PDF mit vielen Fotos:** 0, 1, 4 und 10 Fotos pro Mangel, mehrere Mängel mit Fotos, Foto ohne Bild im Speicher, lange Bildunterschrift. Erwartet: kein Foto läuft aus dem Rand, keine leere Seite, PDF bleibt unter 15 MB bei 10 Fotos à 350 KB (Task 3).
5. **Veraltetes PDF nach Foto-Änderung:** Foto hinzufügen, entfernen oder Bildunterschrift ändern sperrt «Teilen» (Task 4).

---

### Task 1: Datenmodell, Migration und Foto-Speicher

**Files:**
- Modify: `js/schema.js` (`SCHEMA_VERSION = 2`, `APP_TEXTE`), `js/protokoll.js`, `js/db.js`, `tests/unit/schema.test.js`, `tests/unit/migration.test.js`, `tests/unit/protokoll.test.js`, `tests/e2e/scenarios/db.cjs`
- Create: nichts

**Interfaces:**
- Produces (`js/db.js`): `MIGRATIONEN[1]`; `DB_VERSION = 2` mit Store `fotos` (keyPath `id`, Index `protokollId`); `speichereFoto({id, protokollId, mangelId, data: ArrayBuffer, bytes: number, typ: string}): Promise<void>`; `ladeFoto(id: string): Promise<{id, protokollId, mangelId, data, bytes, typ} | null>`; `loescheFoto(id): Promise<void>`; `fotoIds(protokollId): Promise<string[]>`; `loesche(protokollId)` löscht nun auch alle Fotos des Protokolls in einer Transaktion.
- Produces (`js/protokoll.js`): `neuerMangel()` mit `fotos: []`; `fuegeFotoHinzu(p, mangelId, {id, bytes, breite, hoehe}): {id, bytes, breite, hoehe, bildtext: ''}`; `setzeFotoText(p, mangelId, fotoId, text): p`; `entferneFoto(p, mangelId, fotoId): object | null` (die entfernte Metadatenzeile); `fotoUebersicht(p): {anzahl: number, bytes: number, ids: string[]}` über alle Mängel; `mangelHatInhalt(m)` zählt `m.fotos.length > 0` als Inhalt. Alle werfen bei unbekannter Mangel-ID oder Foto-ID.
- Produces (`js/schema.js`, `APP_TEXTE`): `fotosTitel` «Fotos», `knopfFotoAufnehmen` «Foto aufnehmen», `knopfFotoWaehlen` «Foto wählen», `knopfFotoEntfernen` «Foto entfernen», `labelBildtext` «Bildunterschrift», `fotoHinweisPersonen` «Bitte keine Personen fotografieren.», `fotoWirdVerarbeitet` «Foto wird verarbeitet.», `fotoFehler` «Das Foto konnte nicht gespeichert werden. {grund}», `fotosGesamt` «Fotos: {n}, zusammen {gr}.», `fotosZuGross` «Die Fotos sind zusammen sehr gross. Ein PDF über 15 MB lässt sich oft nicht per Mail verschicken. Bitte weniger oder kleinere Fotos verwenden.», `rueckfrageMangelMitFotos` «Dieser Mangel hat Fotos. Mangel samt Fotos entfernen?», `fotoFehlt` «Foto nicht verfügbar».

- [ ] **Step 1: Tests schreiben (rot):** `schema.test.js` erwartet `SCHEMA_VERSION === 2`; `migration.test.js`: Datensatz `{schema: 1, maengel: [{id: 'a'}, {id: 'b', fotos: [...]}]}` wird über `migriere` zu Version 2 mit `fotos: []` nur dort, wo keine Liste steht, ohne den Eingang zu verändern; `protokoll.test.js`: `fuegeFotoHinzu` legt Metadaten mit `bildtext: ''` an, `setzeFotoText` ändert nur diese Zeile, `entferneFoto` gibt die Zeile zurück und nimmt sie heraus, unbekannte IDs werfen, `fotoUebersicht` summiert über Mängel (`anzahl`, `bytes`, `ids`), `mangelHatInhalt` ist für einen Mangel nur mit Foto wahr; `db.cjs` (echter Browser): ein Datenbankstand der Version 1 mit einem Protokoll wird mit dem neuen Code geöffnet (Protokoll bleibt lesbar und wird beim Laden auf Version 2 migriert), Foto speichern, laden (Bytes gleich), löschen, `fotoIds`, `loesche(protokollId)` entfernt auch die Fotos, Fotos anderer Protokolle bleiben.
- [ ] **Step 2: Tests laufen lassen, müssen scheitern.**
- [ ] **Step 3: Implementieren** nach den Signaturen oben. Der Store-Wechsel läuft in `onupgradeneeded` (nur ergänzen, nie löschen). `lauf` in `db.js` arbeitet künftig mit einer Liste von Stores (Transaktion über `protokolle` und `fotos` beim Löschen).
- [ ] **Step 4: Alle Tests grün, `python3 tools/check_texte.py` sauber, committen.**

---

### Task 2: Fotos verkleinern (`js/foto.js`)

*An Opus delegieren (Worktree). Besitzt nur: `js/foto.js`, `js/probe/photos.js` (nur Umstellung auf Re-Exporte), `tests/unit/foto.test.js`, `tests/e2e/scenarios/foto-verkleinern.cjs`, `tests/fixtures/make_fixtures.py` und daraus erzeugte Bilddateien unter `tests/fixtures/`.*

**Files:**
- Create: `js/foto.js`, `tests/unit/foto.test.js`, `tests/e2e/scenarios/foto-verkleinern.cjs`
- Modify: `js/probe/photos.js` (die reinen Funktionen `fitLongEdge`, `qualitaetsStufen`, `encodeToTarget`, `shrinkImage` kommen aus `js/foto.js`, die Probe behält `makeTestPhoto`, `sha256Hex`, `formatBytes`), vorhandene Tests der Probe (`tests/unit/photos.test.js`, `tests/unit/encode.test.js`) laufen unverändert weiter

**Interfaces:**
- Produces: Konstanten `FOTO_MAX_KANTE = 1600`, `FOTO_QUALITAET = 0.75`, `FOTO_ZIEL_BYTES = 350 * 1024`, `PDF_WARNUNG_BYTES = 15 * 1024 * 1024`; `fitLongEdge(w, h, max)`, `qualitaetsStufen(start, minimum?, schritt?)`, `encodeToTarget(encode, {qualities, maxBytes})` wie bisher; `bereiteFotoVor(datei: File | Blob, opts?: {maxKante?, qualitaet?, maxBytes?}): Promise<{data: ArrayBuffer, bytes: number, breite: number, hoehe: number, typ: 'image/jpeg', qualitaet: number, quelle: {breite: number, hoehe: number}}>`. Bei Fehlern wirft es `FotoFehler` (`name === 'FotoFehler'`, `message` ein kurzer deutscher Satz ohne Fachwörter, zum Beispiel «Die Datei ist kein Bild.» oder «Das Bild ist zu gross für dieses Gerät.»). `bereiteFotoVor` rechnet auch Dateien ab 48 Megapixel: schlägt das Dekodieren in voller Grösse fehl, versucht es `createImageBitmap` mit Zielgrösse (`resizeWidth`, `resizeHeight`, `resizeQuality: 'high'`), danach die Meldung.

- [ ] **Step 1: Tests schreiben (rot):** Unit: Konstanten, `fitLongEdge` (Hochformat, kleiner als Maximum bleibt), `qualitaetsStufen`, `encodeToTarget` mit Attrappe (erste Stufe unter Ziel, keine Stufe erreicht das Ziel, letzte Stufe bleibt). E2E im Browser mit erzeugten Dateien (Canvas, per `page.evaluate`): Querformat 4000×3000 wird 1600×1200 und unter 350 KB bei typischem Rauschen (oder an der kleinsten Stufe), die EXIF-Datei aus `tests/fixtures/` (Drehung 6) kommt aufrecht heraus (Hochformat bleibt Hochformat), 8000×6000 (48 MP) liefert ein 1600×1200-JPEG, eine Textdatei und eine 0-Byte-Datei werfen `FotoFehler` mit der deutschen Meldung, ein PNG mit Transparenz wird zu einem JPEG ohne schwarzen Hintergrund (Ecken hell).
- [ ] **Step 2: Tests laufen lassen, müssen scheitern.**
- [ ] **Step 3: `js/foto.js` implementieren** (Code aus `js/probe/photos.js` übernehmen und um Fehlerbehandlung, Transparenz auf Weiss und den Rückfall für grosse Bilder ergänzen). Die Probe importiert danach aus `../foto.js`.
- [ ] **Step 4: Alle Tests grün (Unit, E2E `foto-verkleinern`, `probe-fotos`), committen.**

---

### Task 3: Fotos im PDF

*An Opus delegieren (Worktree). Besitzt nur: `js/pdf/**`, `tests/unit/pdf-dokument.test.js`, `tests/e2e/scenarios/pdf-protokoll.cjs`, `tests/py/test_pdf_inhalt.py`, `tests/fixtures/fotos.js` (neu) und `tests/fixtures/beispiel.js` (nur Erweiterung).*

**Files:**
- Modify: `js/pdf/dokument.js`, `js/pdf/bausteine.js`, `js/pdf/erzeuge.js`, Tests wie oben
- Create: `tests/fixtures/fotos.js` mit `FOTO_JPEGS`: drei deterministische kleine JPEG-Bilder (Querformat 800×600, Hochformat 600×800, Quadrat 600×600) als `Uint8Array`, erzeugt mit Pillow über `tests/fixtures/make_fixtures.py` und als Base64 in die Datei geschrieben; `fotoProtokoll(anzahlProMangel: number[])` in `tests/fixtures/beispiel.js` baut ein Beispielprotokoll mit so vielen Foto-Metadaten (`m.fotos`) je Mangel

**Interfaces:**
- Consumes (Metadaten, nicht der Code aus Task 1): `m.fotos = [{ id, bytes, breite, hoehe, bildtext }]`.
- Produces: `buildDokument({protokoll, assets, zeit})` akzeptiert `assets.fotos: { [id]: 'data:image/jpeg;base64,…' }`. Fehlt ein Bild, steht an seiner Stelle `APP_TEXTE.fotoFehlt` in kleiner Schrift. `erzeugePdf(protokoll, {assetUrl, jetzt, ladeFoto})` mit `ladeFoto(id: string): Promise<ArrayBuffer | Uint8Array | null>` lädt alle Fotos der gedruckten Mängel einmal, wandelt sie in JPEG-Daten-URLs (Base64 in Stücken) und reicht sie als `assets.fotos` weiter. Ohne `ladeFoto` erscheinen keine Fotos, aber `fotoFehlt`-Platzhalter für vorhandene Metadaten. Leere Mängel (ohne Inhalt) bleiben weg, ein Mangel nur mit Foto wird gedruckt.
- Layout: höchstens 3 Fotos pro Zeile unter den Feldern des Mangels innerhalb der Karte, gleiche Zellenbreite, Bild in die Zelle eingepasst (`fit`, nie verzerrt, höchste Höhe 55 mm), Bildunterschrift 7.5 pt grau darunter, jede Fotozeile bleibt zusammen. Die Mängelkarte wird bei mehr als einer Fotozeile nicht mehr als Ganzes zusammengehalten.

- [ ] **Step 1: Tests schreiben (rot):** Unit: Karte mit 0, 1, 3, 4, 10 Fotos enthält Zellen in Zeilen zu höchstens 3, die Bilder sind in `definition.images` (je Foto ein Eintrag, Schlüssel nach Foto-ID), Bildunterschriften stehen im Dokument, fehlendes Bild gibt den Platzhalter, `mangelHatInhalt`-Fall: leerer Mangel mit nur einem Foto wird gedruckt (Fixture ruft die Funktion aus `js/protokoll.js` nicht auf, sondern setzt `m.fotos` direkt; der Hauptagent führt die Zusammenführung durch). E2E `pdf-protokoll`: PDF mit 0, 1, 4 und 10 Fotos je Mangel in zwei Mängeln: `pdfimages -list` zeigt für jedes Foto genau ein JPEG-Bild (Datenstrom unverändert, `enc jpeg`), kein Wort und kein Bild reicht über den rechten Rand (`pdftotext -bbox` und Bildpositionen aus `pdfimages`-Seitenbreite), Bildunterschriften stehen im Text, 10 Fotos à ca. 100 KB ergeben ein PDF unter 2 MB, die Seiten rendern ohne leere Seite (`pdftoppm`, Sichtprüfung der Seiten mit Fotos), Erzeugungszeit mit 10 Fotos unter 3 s bei CPU-Drosselung 4.
- [ ] **Step 2: Tests laufen lassen, müssen scheitern.**
- [ ] **Step 3: Implementieren** (`erzeugePdf` lädt Fotos, `dokument.js` setzt Fotozeilen, `bausteine.js` liefert die Fotozeile als Baustein). Seiten mit Fotos selbst ansehen und im Bericht beschreiben.
- [ ] **Step 4: Alle Tests grün, committen.**

---

### Task 4: Fotos im Formular

**Files:**
- Create: `js/form/fotos.js`, `tests/e2e/scenarios/formular-fotos.cjs`
- Modify: `js/form/maengel.js`, `js/form/index.js` (`ctx.db`, `ctx.flush`, Bereinigung verwaister Fotos beim Öffnen), `js/form/versand.js` (`ladeFoto`, Gesamtgrösse und Warnung in der PDF-Karte), `css/form.css`

**Interfaces:**
- Consumes: Task 1 (`speichereFoto`, `ladeFoto`, `loescheFoto`, `fotoIds`, `fuegeFotoHinzu`, `setzeFotoText`, `entferneFoto`, `fotoUebersicht`, `APP_TEXTE`), Task 2 (`bereiteFotoVor`, `FotoFehler`, `PDF_WARNUNG_BYTES`, `formatBytes` aus `js/format.js`), Task 3 (`erzeugePdf(..., {ladeFoto})`).
- Produces: `baueFotos(ctx, mangel, neuZeichnenGesamt): HTMLElement` je Mangelkarte: Knöpfe `.foto-aufnehmen` und `.foto-waehlen` (verstecktes `input[type=file]` mit `accept="image/*"`, Kamera zusätzlich `capture="environment"`, Galerie `multiple`), Vorschauliste `.fotoliste` mit Bild (`img`, Objekt-URL aus dem Speicher), Feld «Bildunterschrift», Knopf «Foto entfernen»; Statuszeile `role="status"` während der Verarbeitung. Gesamtgrösse `#fotos-gesamt` unter der Mängelliste, Warnung `#fotos-warnung` ab 15 MB. `ctx.db` ist die Datenbank des Formulars, `ctx.flush()` ruft `autosave.flush()`.
- Ablauf je Foto: Datei verkleinern (`bereiteFotoVor`), mit neuer ID in den Store schreiben, dann Metadaten ins Protokoll, `ctx.aenderung()` und `flush()`. Scheitert das Speichern, wird das Bild wieder aus dem Store entfernt und `APP_TEXTE.fotoFehler` mit der Ursache angezeigt. Mehrere Dateien werden nacheinander verarbeitet. Entfernen: erst Metadaten aus dem Protokoll und speichern, dann das Bild aus dem Store löschen. Mangel entfernen mit Fotos fragt zuerst `APP_TEXTE.rueckfrageMangelMitFotos` und löscht danach die Bilder. Beim Öffnen werden Bilder des Protokolls ohne Verweis gelöscht. Objekt-URLs werden beim Neuzeichnen und beim Verlassen freigegeben.

- [ ] **Step 1: E2E `formular-fotos` schreiben (rot):** Mit `setInputFiles` über beide Knöpfe: Kamera-Feld hat `capture="environment"`, Galerie-Feld nicht und erlaubt mehrere Dateien; drei erzeugte Fotos (Querformat, Hochformat mit EXIF-Drehung, eines über 4000 px) werden verkleinert angezeigt und im Store gespeichert (Anzahl, Bytes unter 350 KB oder kleinste Stufe), Gesamtgrösse stimmt mit der Summe; Bildunterschrift tippen, App neu laden: alles da; Foto entfernen: Store leer, Vorschau weg; Mangel mit Fotos entfernen fragt zuerst und löscht die Bilder; Textdatei als Foto zeigt die deutsche Meldung ohne Verweis; Speicher voll (`speichereFoto` wirft `QuotaExceededError` über den Prüfhaken) zeigt die Meldung und lässt keinen Verweis zurück; verwaistes Bild im Store (ohne Verweis) ist nach dem Neuladen weg; PDF-Karte: nach Foto-Änderung ist das PDF veraltet, das neue PDF enthält die Fotos (`pdfimages -list` zählt sie) und die Bildunterschrift; zehn Fotos mit 1.2 MB Gesamtgrösse zeigen keine Warnung, ein Prüfhaken mit künstlich grossen `bytes` löst die Warnung ab 15 MB aus; Flugmodus: Foto aufnehmen und PDF erstellen funktionieren offline; Autosave läuft vor dem Öffnen des Dateidialogs (Entwurf liegt vor dem `change`-Ereignis im Speicher).
- [ ] **Step 2: Test laufen lassen, muss scheitern.**
- [ ] **Step 3: Implementieren** wie oben, `css/form.css` für Vorschau (Raster mit zwei Spalten auf Telefonen, Bild höchstens 100 px hoch auf 360 px Breite, Bedienfelder 44 px).
- [ ] **Step 4: Alle E2E-Szenarien grün, Gesamtlauf aller Prüfungen, committen.**

---

### Task 5: Zusammenführen, prüfen, ausrollen

**Files:**
- Modify: `sw.js`, `js/version.js` (Label `3`), `tests/py/test_build_sw.py` und `tools/build_sw.py` (Hinweise auf Label `3`), `docs/superpowers/specs/2026-12-16-standuebergabe-pwa-design.md` (Abschnitt «Stand Phase 3»)

- [ ] **Step 1: Worktrees von Task 2 und 3 zusammenführen, Übergangsteile ersetzen** (Konstanten, Import von `formatBytes`), `python3 tools/build_sw.py --label 3`.
- [ ] **Step 2: Gesamtlauf** `pytest tests/py`, `node --test "tests/unit/*.test.js"`, `node tests/e2e/run.cjs`, `python3 tools/check_texte.py`, `python3 tools/build_sw.py --label 3 --check`. Erwartet: alles grün.
- [ ] **Step 3: Unabhängige Gegenprüfung** (Fable-Agenten mit mehreren Blickwinkeln, danach Gegenbeweis), berechtigte Funde mit Test beheben.
- [ ] **Step 4: Pushen, Pages abwarten, alle Dateien byte-gleich vergleichen, Live-Browsertest** (Foto, PDF online und offline).
