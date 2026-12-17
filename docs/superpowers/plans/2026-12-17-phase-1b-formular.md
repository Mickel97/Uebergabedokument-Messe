# Phase 1b: Formular nach Legacy mit Autosave, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Das Formular «Standübergabeprotokoll» läuft in der App mit allen Abschnitten und Funktionen des Legacy-Stands vom 07.10.2026 (ohne Fotos, PDF und Abschliessen), und jeder Entwurf wird automatisch auf dem Gerät gespeichert und nach einem Neustart wiederhergestellt.

**Architecture:** Alle Texte, IDs und Auswahllisten stehen in `js/schema.js` (eine Quelle). Die Zustandslogik (`js/protokoll.js`) ist rein und in Node testbar. `js/db.js` und `js/autosave.js` speichern einen Entwurf in IndexedDB mit Migrationsgerüst. `js/signature.js` ist das Unterschriftenfeld. `js/form/*.js` baut die Abschnitte von Hand auf und liest Texte aus dem Schema. `tools/check_texte.py` beweist, dass geschützte Texte wortgleich mit dem Legacy-Stand sind.

**Tech Stack:** Vanilla JavaScript (ES-Module), IndexedDB, Pointer Events; Python 3 mit pytest für `tools/` und Textprüfung; `node --test` für Unit-Tests; Playwright (`.cjs`) für End-to-End-Tests.

**Spec:** `docs/superpowers/specs/2026-12-16-standuebergabe-pwa-design.md` (Abschnitte 2.2, 3, 4, 5.2, 8 Phase 1b) und `CLAUDE.md`. Vorgänger: `docs/superpowers/plans/2026-12-16-phase-1a-pwa-huelle.md`.

## Global Constraints

- Alles aus Phase 1a gilt weiter: nur relative Pfade, keine externen Anfragen, `viewport-fit=cover`, Eingabefelder mindestens 16 px, Texte ohne «ß», Gedankenstriche und Mittelpunkte in selbst geschriebenen UI-Texten, Schweizer Hochdeutsch, « ».
- **Rechtstexte, Gewerke, Feldbeschriftungen und Abschnittstitel unverändert aus `legacy/Standuebergabeprotokoll_EVENOMENT.html`** (Zeilen 273 bis 392 und das Array `GEWERKE`/`UNTERLAGEN`). Änderungen daran nie einbauen. `tools/check_texte.py` muss 0 Abweichungen melden.
- Abschnitte nummeriert 01 bis 09 wie im Legacy-Stand (07 Nachbestellungen, 08 Abnahmeentscheid, 09 Unterschriften).
- Positionen und Unterlagen haben **feste IDs** (`A01` bis `M06`, `U01` bis `U09`), nie wiederverwenden. Datenversion `SCHEMA_VERSION = 1`.
- Entscheidungen aus Spec 2.2: «Alle i.O.» und «Alle n.A.» überschreiben keine gesetzten Status; ein neuer Mangel hat keine vorgewählte Priorität; Verantwortlich steht auf «EVENOMENT AG»; der Platzhalter «vor Messebeginn» im Feld Frist entfällt. Interner Wert der dritten Abnahmevariante heisst `zurueckgestellt`.
- Der Entwurf wird nach jeder Eingabe verzögert (500 ms) und vor dem Verlassen der Seite (`visibilitychange` zu `hidden`, `pagehide`) sofort gespeichert. Scheitert das Speichern, erscheint eine sichtbare Meldung (`role="alert"`), nie ein stilles Verwerfen.
- Unterschriften als PNG-Daten-URL im Datensatz. Zeichnen mit Pointer Events (`touch-action: none`), Auflösung mit `devicePixelRatio`.
- Nicht Teil von Phase 1b: Fotos, PDF, Teilen, Abschliessen und Sperren, Liste «Meine Protokolle», Duplizieren, Regel «Änderung nach Unterschrift löscht beide Unterschriften» (Phase 2). Die Technik-Probe bleibt im Menü bis Phase 5.
- Versionskennung `1b` (`python3 tools/build_sw.py --label 1b`).
- Arbeitsbranch `claude/clever-bell-0p5pgt`, Commit-Footer nach Sitzungsvorgabe.

## Review Focus

1. **Letzte Eingabe geht beim Verlassen verloren:** Tippen und sofort die App wechseln oder beenden. Der Wert muss nach dem Neustart da sein (Test: Task 3 und Task 5).
2. **Speichern scheitert** (Speicher voll, IndexedDB gesperrt): sichtbare Meldung, die Eingaben bleiben im Formular (Test: Task 5).
3. **Sehr lange Texte ohne Leerzeichen und Zeichen ausserhalb der Schrift** in Feldern: das Blatt wird nicht breiter, nichts geht beim Speichern verloren (Test: Task 5).
4. **«Alle i.O.» nach einem erfassten Mangel:** der Mangel bleibt, der Zähler zeigt «n Mängel» (Test: Task 2 und Task 5).
5. **Drehen des Geräts oder Grössenänderung beim Unterschreiben:** die gezeichnete Unterschrift bleibt, die Seite scrollt beim Zeichnen nicht (Test: Task 4).

---

### Task 1: Schema und Textprüfung

**Files:**
- Create: `js/schema.js`, `tools/check_texte.py`, `tools/texte_freigaben.json` (Start: `[]`), `tests/unit/schema.test.js`, `tests/py/test_texte.py`

**Interfaces:**
- Produces (`js/schema.js`): `SCHEMA_VERSION: 1`; `ABSCHNITTE: {nr: string, id: string, titel: string}[]` (9 Einträge, `id` in `standdaten`, `kontakte`, `checkliste`, `schluessel`, `unterlagen`, `maengel`, `nachbestellungen`, `abnahme`, `unterschriften`); `FELDER: Record<string, {label: string, typ: 'text'|'date'|'time'|'tel'|'email'|'select'|'textarea', optionen?: string[], vorschlaege?: string[], intern?: boolean}>` für alle Felder ausser `neuer_termin`; `GEWERKE: {code: string, titel: string, positionen: {id: string, text: string}[]}[]`; `UNTERLAGEN: {id: string, text: string}[]`; `SCHLUESSEL_VORGABEN: string[]`; `VERANTWORTLICH: string[]`; `STATUS: {wert: 'ok'|'warn'|'na', label: string, beschreibung: string}[]`; `PRIORITAETEN: {nr: string, text: string}[]`; `ENTSCHEIDE: {wert: 'ohne'|'vorbehalt'|'zurueckgestellt', titel: string, text: string}[]`; `RECHTSTEXT: {titel?: string, text: string}[]` (vier Absätze, der letzte ohne Titel); `TEXTE: Record<string, string>` für Untertitel, «Grundlage»-Zeile, Hinweise und Legenden. Feldschlüssel wie im Legacy-Code (`messe`, `gelaende`, `halle`, `standnr`, `standname`, `groesse`, `standtyp`, `projekt`, `datum`, `zeit`, `messestart`, `abbau`, `k_firma`, `k_name`, `k_funktion`, `k_tel`, `k_mail`, `e_pl`, `e_tel`, `e_notfall`, `e_bau`, `e_nachbest`, `einweisung_bem`, `neuer_termin`, `vereinbarungen`, `sig_e_name`, `sig_e_ort`, `sig_e_datum`, `sig_k_name`, `sig_k_ort`, `sig_k_datum`).
- Produces (Python): `pruefe(schema: dict, legacy_html: str, freigaben: list[str]) -> list[str]` in `tools/check_texte.py` (Liste der Abweichungen, leer = alles wortgleich). CLI `python3 tools/check_texte.py` lädt das Schema über `node --input-type=module`, gibt Abweichungen aus, Exit-Code 1 bei mindestens einer.

- [ ] **Step 1: Unit-Test** `schema.test.js`: 13 Gewerke und 71 Positionen, alle IDs eindeutig und passend zu `^[A-M]\d{2}$`; 9 Unterlagen mit IDs `U01` bis `U09`; 3 Entscheide mit den Werten `ohne`, `vorbehalt`, `zurueckgestellt`; 4 Rechtstext-Absätze, nur der letzte ohne Titel; 9 Abschnitte mit den Nummern `01` bis `09`; jedes Feld aus der Schnittstelle kommt in `FELDER` vor (ausser `neuer_termin`).
- [ ] **Step 2: Python-Tests** `test_texte.py`: `test_schema_ist_wortgleich_mit_legacy` (CLI-Aufruf, Exit 0, keine Abweichungen); `test_pruefung_erkennt_geaenderten_text` (Schema aus der CLI laden, in einem Gewerk-Text ein Wort ändern, `pruefe` liefert genau eine Abweichung mit dem Gewerkcode); `test_pruefung_erkennt_fehlenden_rechtstext_absatz`; `test_freigabe_unterdrueckt_abweichung`.
- [ ] **Step 3: Tests laufen lassen, müssen scheitern.**
- [ ] **Step 4: `js/schema.js` und `tools/check_texte.py` implementieren.** Texte aus dem Legacy-Stand übernehmen, nichts umformulieren. `check_texte.py` vergleicht: Gewerk-Titel und Positionen mit dem Array `GEWERKE` (per `ast.literal_eval`), `UNTERLAGEN`, alle `<label>`-Texte der Felder, Abschnittstitel (`h2`), Entscheid-Titel und -Texte, die Rechtstext-Absätze (`.legal p` mit fettem Titel), Legende und Prioritäten. Text vergleichen mit gleichen Leerzeichen und aufgelösten HTML-Entitäten.
- [ ] **Step 5: Tests grün, committen.**

---

### Task 2: Zustandslogik

**Files:**
- Create: `js/protokoll.js`, `tests/unit/protokoll.test.js`

**Interfaces:**
- Consumes: `GEWERKE`, `SCHLUESSEL_VORGABEN`, `SCHEMA_VERSION` aus Task 1.
- Produces (`js/protokoll.js`, Funktionen verändern das übergebene Protokoll und geben es zurück): `neuesProtokoll(opts?: {jetzt?: Date, erzeugeId?: () => string}): Protokoll` mit `{id, schema, status: 'entwurf', createdAt, updatedAt, fields: {}, check: {}, notes: {}, extra: {}, anw, keys, unterlagen: {}, maengel: [], nachbest, sigK: null, sigE: null}` (zwei leere Anwesende, vier Schlüssel aus den Vorgaben mit leerem `anz` und `bem`, eine leere Nachbestellung); `setzeFeld(p, schluessel: string, wert: string)`; `setzeStatus(p, positionsId: string, wert: 'ok'|'warn'|'na'|'')`; `setzeAlle(p, code: string, wert: 'ok'|'na')` (ändert nur Positionen ohne Status und benannte eigene Positionen ohne Status); `fuegeExtraHinzu(p, code)`, `setzeExtra(p, code, id, {name?, v?})`, `entferneExtra(p, code, id)`; `zaehler(p, code): {fertig: number, gesamt: number, maengel: number, text: string, hatMangel: boolean}` (Text wie im Legacy-Stand: `3/9`, `3/9, 1 Mangel`, `3/9, 2 Mängel`; eigene Positionen zählen nur mit Name oder Status); `fuegeZeileHinzu(p, liste: 'anw'|'keys'|'nachbest'|'maengel'): object`, `setzeZeile(p, liste, id, feld, wert)`, `entferneZeile(p, liste, id)`; `neuerMangel()` mit `{id, gewerk: '', ort: '', text: '', prio: '', frist: '', verantw: 'EVENOMENT AG', erledigt: '', visum: ''}`; `setzeUnterschrift(p, 'K'|'E', dataUrl: string|null)`; `aktualisiereZeit(p, jetzt?: Date)` setzt `updatedAt`.

- [ ] **Step 1: Unit-Tests** `protokoll.test.js`: (a) `neuesProtokoll` liefert zwei Anwesende, vier Schlüssel mit den Namen `Reduit / Kabine`, `Theke`, `Vitrine`, `Schrank`, eine Nachbestellung, `status` `entwurf`; (b) Zähler: 9 feste Positionen in A, drei auf `ok` und eine auf `warn` gesetzt ergibt `{fertig: 4, gesamt: 9, maengel: 1, text: '4/9, 1 Mangel'}`; zwei Mängel ergeben «2 Mängel»; (c) `setzeAlle(p, 'A', 'ok')` nach einem `warn` auf `A02` lässt `A02` auf `warn`, setzt alle anderen unbesetzten Positionen auf `ok`; (d) `setzeAlle(p, 'A', 'na')` ändert gesetzte `ok` nicht; (e) eine eigene Position ohne Namen und ohne Status zählt nicht, mit Name zählt sie zu `gesamt`, mit Status zu `fertig`; (f) `neuerMangel().prio === ''` und `verantw === 'EVENOMENT AG'`; (g) `entferneZeile` entfernt nur die Zeile mit der ID; (h) IDs neu erzeugter Zeilen sind eindeutig; (i) `setzeStatus` mit unbekannter Position wirft einen Fehler.
- [ ] **Step 2: Tests laufen lassen, müssen scheitern.**
- [ ] **Step 3: `js/protokoll.js` implementieren.** Standard-`erzeugeId`: `crypto.randomUUID()` mit Rückfall auf Zeitstempel plus Zufallszahl.
- [ ] **Step 4: Tests grün, committen.**

---

### Task 3: Speicher und Autosave

*Schwere Aufgabe, an Opus delegieren (Worktree). Besitzt nur: `js/db.js`, `js/autosave.js` und deren Tests (`tests/unit/autosave.test.js`, `tests/unit/migration.test.js`, `tests/e2e/scenarios/db.cjs`).*

**Files:**
- Create: `js/db.js`, `js/autosave.js`, `tests/unit/autosave.test.js`, `tests/unit/migration.test.js`, `tests/e2e/scenarios/db.cjs`

**Interfaces:**
- Consumes: `SCHEMA_VERSION` aus `js/schema.js`.
- Produces (`js/db.js`): `createDb(): Db` mit `Db = {ladeAktuellenEntwurf(): Promise<Protokoll|null>, speichere(p: Protokoll): Promise<void>, lade(id: string): Promise<Protokoll|null>, loesche(id: string): Promise<void>, alle(): Promise<{id, status, updatedAt}[]>, schliesse(): void}`; Datenbank `uebergabe`, Version 1, Store `protokolle` (Schlüssel `id`, Index `updatedAt`); `ladeAktuellenEntwurf` liefert den zuletzt geänderten Datensatz mit `status === 'entwurf'`; jeder gelesene Datensatz läuft durch `migriere`. `migriere(p, migrationen?: Record<number, (p) => p>, ziel?: number): Protokoll` und `MIGRATIONEN: Record<number, (p) => p>` (Start leer, Schlüssel n hebt von Version n auf n+1). Bei `versionchange` schliesst die Verbindung sofort. Schreibt der Aufrufer ein Protokoll mit höherer `schema`-Version als `SCHEMA_VERSION`, bleibt es unverändert erhalten (nie herabstufen oder verwerfen). Eine gescheiterte Verbindung wird bei der nächsten Anfrage neu geöffnet. Fehler gelangen als Ablehnung an den Aufrufer (`QuotaExceededError` bleibt erkennbar).
- Produces (`js/autosave.js`): `createAutosave({speichere: (p) => Promise<void>, verzoegerungMs?: number = 500, uhr?: {setTimeout, clearTimeout}, beiFehler?: (fehler) => void, beiErfolg?: (zeit: Date) => void}): {geaendert(p: Protokoll): void, flush(): Promise<void>}`. Mehrere `geaendert` innerhalb der Verzögerung ergeben genau einen Speichervorgang mit dem letzten Stand. Läuft ein Speichervorgang, wird danach der neueste Stand gespeichert (nie zwei gleichzeitig). `flush` speichert sofort, falls etwas aussteht, und löst nach dem Speichern auf.

- [ ] **Step 1: Unit-Tests.** `autosave.test.js` (gefälschte Uhr): (a) drei `geaendert` innerhalb 500 ms ergeben einen Aufruf mit dem letzten Stand; (b) `flush` speichert sofort und löst nach dem Speichern auf; (c) ändert sich der Stand während eines laufenden Speichervorgangs, folgt danach ein zweiter Vorgang mit dem neuesten Stand und es laufen nie zwei gleichzeitig; (d) ein gescheiterter Vorgang ruft `beiFehler`, der nächste Stand wird trotzdem versucht; (e) `flush` ohne offene Änderung löst sofort auf. `migration.test.js`: (f) ein Datensatz mit `schema: 0` läuft durch eine Beispielmigration 0 nach 1 (nur im Test definiert); (g) ein Datensatz mit höherer Version als das Ziel bleibt unverändert.
- [ ] **Step 2: Tests laufen lassen, müssen scheitern.**
- [ ] **Step 3: `js/autosave.js`, `js/db.js` implementieren.**
- [ ] **Step 4: E2E `db`:** im Browser `import('./js/db.js')` über `page.evaluate`: speichern, Seite neu laden, `ladeAktuellenEntwurf` liefert denselben Datensatz; zwei Entwürfe, der neuere wird geliefert; `loesche` entfernt; Schreiben eines Protokolls mit `schema: 99` bleibt beim Lesen mit `schema: 99`; Datenbank bleibt nach `schliesse()` und erneutem Öffnen lesbar; ein gestubbtes `put`, das `QuotaExceededError` wirft, führt zur Ablehnung mit diesem Namen.
- [ ] **Step 5: Alle Tests grün, committen.**

---

### Task 4: Unterschriftenfeld

*Schwere Aufgabe, an Opus delegieren (Worktree). Besitzt nur: `js/signature.js`, `tests/e2e/scenarios/signatur.cjs`, `tests/unit/signature.test.js`.*

**Files:**
- Create: `js/signature.js`, `tests/unit/signature.test.js`, `tests/e2e/scenarios/signatur.cjs`

**Interfaces:**
- Produces: `createSignaturePad(canvas: HTMLCanvasElement, opts?: {onChange?: (dataUrl: string|null) => void}): {load(dataUrl: string|null): Promise<void>, clear(): void, toDataURL(): string|null, istLeer(): boolean, setzeSchreibschutz(an: boolean): void}`. `onChange` wird nach Strichende (`pointerup`) und nach `clear` aufgerufen (`null` bei leer). Das Canvas hat `touch-action: none`. Linie 2 px, Farbe `#101011`, runde Enden. Auflösung mit `devicePixelRatio`. Bei Grössenänderung (Fenster, Drehen) bleibt die Zeichnung erhalten. Die reine Hilfsfunktion `skaliere(cssBreite: number, cssHoehe: number, dpr: number): {breite: number, hoehe: number}` (Pixelgrösse des Canvas, gerundet, mindestens 1) liegt in demselben Modul.

- [ ] **Step 1: Unit-Test** `signature.test.js`: `skaliere(300, 150, 2)` ergibt `{breite: 600, hoehe: 300}`; `skaliere(300.4, 150.4, 2.625)` rundet; `skaliere(0, 0, 3)` ergibt mindestens `{breite: 1, hoehe: 1}`.
- [ ] **Step 2: E2E `signatur`:** Seite mit einem Canvas in 300 mal 150 px; mit der Maus zeichnen (`mouse.down/move/up`): `onChange` kommt genau einmal mit einer Daten-URL `data:image/png`, `istLeer()` ist `false`; `clear()` ergibt `onChange(null)` und `istLeer()`; `load(dataUrl)` stellt eine zuvor gezeichnete Unterschrift wieder her (Pixelvergleich: Anzahl dunkler Pixel nach `load` entspricht dem Original auf 5 Prozent); Fenstergrösse von 390 auf 780 px ändern erhält die Zeichnung (dunkle Pixel nicht null); mit Touch-Emulation (`hasTouch`, `touchscreen.tap` und gezogener Strich über CDP `Input.dispatchTouchEvent`) entsteht ebenfalls eine Zeichnung und die Seite scrollt dabei nicht (`scrollY` bleibt 0); `setzeSchreibschutz(true)` verhindert weiteres Zeichnen.
- [ ] **Step 3: Tests laufen lassen, müssen scheitern.**
- [ ] **Step 4: `js/signature.js` implementieren** mit Pointer Events (`pointerdown`, `pointermove`, `pointerup`, `pointercancel`, `setPointerCapture`).
- [ ] **Step 5: Alle Tests grün, committen.**

---

### Task 5: Formular

**Files:**
- Create: `js/form/index.js`, `js/form/dom.js`, `js/form/standdaten.js`, `js/form/kontakte.js`, `js/form/checkliste.js`, `js/form/listen.js`, `js/form/einweisung.js`, `js/form/maengel.js`, `js/form/abnahme.js`, `js/form/unterschriften.js`, `css/form.css`, `tests/e2e/scenarios/formular.cjs`
- Modify: `js/app.js` (Route `#protokoll`, Startseite mit «Protokoll öffnen»), `index.html` (Menüeintrag «Protokoll»), `css/app.css` nur falls nötig

**Interfaces:**
- Consumes: alles aus Task 1 bis 4.
- Produces: `mountFormular(el: HTMLElement): Promise<void>` in `js/form/index.js`: lädt `ladeAktuellenEntwurf()` oder legt `neuesProtokoll()` an, baut die neun Abschnitte in der Reihenfolge des Schemas, verbindet jede Eingabe mit `setzeFeld`/`setzeZeile` und `autosave.geaendert`, ruft `flush` bei `visibilitychange` zu `hidden` und bei `pagehide`. Statusanzeige «Entwurf gespeichert um HH:MM» oder «Speichern …», bei Fehler ein Element `role="alert"` mit «Der Entwurf konnte nicht gespeichert werden. Die Eingaben bleiben auf dem Bildschirm. Bitte Platz auf dem Gerät schaffen.» und `describeError` für die Ursache. Knopf «Alles zuklappen» und «Alles aufklappen» wie im Legacy-Stand, Knopf «Formular leeren» mit Rückfrage «Alle Eingaben in diesem Formular löschen?» (`confirm`), danach neues leeres Protokoll. Gewerke aufklappbar, der Aufklapp-Zustand wird nicht gespeichert. Jeder Abschnitt ist ein Element mit der `id` aus `ABSCHNITTE`, jede Eingabe hat `data-k` (Felder) oder `data-id` (Positionen und Zeilen) für die Tests. Darstellung und Verhalten nach dem Legacy-Stand (CSS Zeilen 1 bis 205, Markup 273 bis 392, JavaScript 409 bis 779): Raster mit 12 Spalten, dreistufige Statusauswahl, Zähler im Gewerk-Kopf, «Alle i.O.», «Alle n.A.», «+ Position», eigene Positionen mit Entfernen, Bemerkung je Gewerk, Tabellen mit `table-layout: fixed` und `min-width: 0` (lange Texte dürfen das Blatt nicht verbreitern).

- [ ] **Step 1: E2E `formular` schreiben** (alle Teile, rot): (a) Befüllen über die Beschriftungen, setzen von Status in A und B, Zähler `2/9` und `1/5, 1 Mangel` sichtbar; «Alle i.O.» in A lässt den Mangel stehen; eigene Position mit Name hinzufügen; Mangel erfassen (keine Priorität vorgewählt, Verantwortlich «EVENOMENT AG»); Nachbestellung ausfüllen; Abnahmevariante wählen; Unterschrift zeichnen; Seite neu laden: alle Werte, Status, Zähler, die Zeilen, die Unterschrift und die Abnahmevariante sind wieder da; neuer Tab im selben Profil: ebenfalls (Neustart). (b) Sofort-Speichern: Wert tippen, im selben Atemzug `visibilitychange` auf `hidden` auslösen und neue Seite öffnen: Wert da. (c) Speicherfehler: `IDBObjectStore.prototype.put` wirft `QuotaExceededError` (per `addInitScript`): Meldung `role="alert"` sichtbar, Eingaben bleiben im Feld. (d) Lange Texte: 300 Zeichen ohne Leerzeichen und «Привет Łukasz 😀» in Feldern, kein horizontales Scrollen bei 390 px Breite, nach Neuladen unverändert. (e) Offline: nach aktivem Service Worker Offline schalten, neu laden, ausfüllen, neu laden, Werte da. (f) Wortprobe: der sichtbare Text enthält je einen geschützten Satz aus Rechtstext, Entscheid und Gewerk wortgleich. (g) Navigation: `#start` zeigt «Protokoll öffnen», Menü enthält «Protokoll» und «Technik-Probe».
- [ ] **Step 2: Test laufen lassen, muss scheitern.**
- [ ] **Step 3: Formular implementieren.** Abschnitte einzeln als kleine Module. Gestaltung aus dem Legacy-CSS übernehmen (Bildschirmteil) und in `css/form.css` ablegen.
- [ ] **Step 4: E2E grün, alle bisherigen Szenarien (huelle, offline, update, probe-*) bleiben grün.**
- [ ] **Step 5: Committen.**

---

### Task 6: Zusammenführen, prüfen, ausrollen

**Files:**
- Modify: `sw.js`, `js/version.js` (Neuaufbau mit Label `1b`), Tests und Dokumente, die das Label `1a` nennen

**Interfaces:**
- Consumes: alles aus Task 1 bis 5.

- [ ] **Step 1: Label.** `1a` durch `1b` ersetzen in `tests/py/test_build_sw.py` (`test_echtes_repo_ist_aktuell`), im E2E-Szenario `update` und in den Hinweisen der Werkzeuge. `python3 tools/build_sw.py --label 1b`.
- [ ] **Step 2: Gesamtlauf.** `pytest tests/py`, `node --test "tests/unit/*.test.js"`, `node tests/e2e/run.cjs`, `python3 tools/check_texte.py`, `python3 tools/build_sw.py --label 1b --check`. Erwartet: alles grün.
- [ ] **Step 3: Unabhängige Prüfung** des Branch-Diffs durch einen Fable-5.2-Agenten (Datenverlust beim Speichern, Wortgleichheit der Texte, Verstösse gegen Global Constraints, Review Focus). Berechtigte Befunde mit Test beheben.
- [ ] **Step 4: Pushen, Live-Prüfung** (Version, Dateien byte-gleich, Browser-Test gegen die Pages-Adresse: Formular ausfüllen, offline neu laden, Werte da).
- [ ] **Step 5: Testanleitung für Michi** (iPhone, S23, iPad): installierte App öffnen (Update beim Kaltstart), Protokoll ausfüllen, App ganz beenden, neu öffnen, alles noch da, Unterschrift mit Finger und Pencil, Gerät drehen, Flugmodus, Layout und Texte gegen das Altformular vergleichen.
