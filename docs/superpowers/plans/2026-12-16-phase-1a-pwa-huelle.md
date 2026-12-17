# Phase 1a: PWA-Hülle und Technik-Probe, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine installierbare, offline-fähige App-Hülle mit Update-Hinweis und Versionsanzeige, dazu eine Technik-Probe, die auf iPhone, iPad und S23 Ultra zeigt, ob Kamera, IndexedDB mit 20 Fotos, PDF-Erzeugung, Teilen und dauerhafter Speicher funktionieren.

**Architecture:** Statische Dateien ohne Build-Schritt (ES-Module). `tools/build_sw.py` schreibt Dateiliste und Inhalts-Hash in `sw.js` und `js/version.js`. Der Service Worker ist cache-first und aktiviert eine neue Version erst auf Tipp des Nutzers. Die Technik-Probe ist eine eigene Seite (`#probe`) mit vier Abschnitten, die einen kopierbaren Testbericht (JSON) erzeugen. Alles unter `js/probe/` ist Wegwerfcode und wird in Phase 5 entfernt.

**Tech Stack:** Vanilla JavaScript (ES-Module), IndexedDB, Service Worker, pdfmake 0.3.16 (lokal in `vendor/`), Python 3 mit fontTools, Pillow und pytest für `tools/` und Asset-Tests, `node --test` für Unit-Tests, Playwright (global installiert, `require('playwright')` in `.cjs`-Dateien) für End-to-End-Tests.

**Spec:** `docs/superpowers/specs/2026-12-16-standuebergabe-pwa-design.md` (Abschnitte 5.1, 5.3, 6.3, 7, 8 Phase 1a) und `CLAUDE.md`.

## Global Constraints

- Nur relative Pfade. Manifest: `start_url: "./"`, `scope: "./"`. Service Worker relativ registrieren (`./sw.js`). Auslieferung unter Unterpfad `/-bergabedokument-Messe/` muss funktionieren.
- Keine CDNs, keine externen Schriften, keine Analyse- oder Fehlerdienste. Jede Netzanfrage geht an den eigenen Origin.
- `<meta name="robots" content="noindex">`, keine `robots.txt`.
- `viewport-fit=cover`, `env(safe-area-inset-*)`. Eingabefelder mindestens 16 px Schrift.
- `apple-touch-icon` 180 × 180 PNG (deckend, ohne Transparenz), Manifest-Icons 192 und 512 px, dazu maskable 512 px.
- Farben: Schwarz `#101011`, Weiss `#E7E6E6`, Violett `#503689`, Beige `#B39E89` nur für Hinweisboxen. Reem Kufi Bold für Titel und Labels (Versalien), Inter für Text.
- UI-Texte: Schweizer Hochdeutsch, kein «ß», Anführungszeichen « », keine Gedankenstriche und keine Mittelpunkte, lange Hinweise in kurze Absätze.
- Fotos: lange Kante 1600 px, JPEG-Qualität 0.75, Ausrichtung beachten (`createImageBitmap(file, {imageOrientation: 'from-image'})`, Rückfall `Image` plus Canvas).
- Teilen zweistufig: «PDF erstellen», danach «Teilen» als eigener Tipp. `navigator.canShare({files})` vorher prüfen.
- Update: kein automatisches `skipWaiting`, kein automatisches Neuladen. Button «Neu laden» schickt `{type: 'SKIP_WAITING'}` und lädt bei `controllerchange` genau einmal neu.
- Seiten-Ränder PDF: links 29.2 mm, oben 24 mm, rechts 18 mm, unten 34 mm (pdfmake-Reihenfolge links, oben, rechts, unten). Kein `absolutePosition` für Fusszeilentext.
- `legacy/` nie ändern, `_referenz/` nie committen, Testdaten sind erfunden, keine echten Kundendaten, keine persönlichen Angaben des Auftraggebers im Repo.
- Mindestversionen: iOS und iPadOS 16.4, aktuelles Chrome auf Android.
- Commit-Footer nach Sitzungsvorgabe (Co-Authored-By und Claude-Session). Arbeitsbranch `claude/clever-bell-0p5pgt`.

## Review Focus

1. **Foto lässt sich nicht verkleinern** (zu grosses Bild, HEIC, kaputte Datei): Fehlermeldung in der Probe, die App bleibt bedienbar. Test: `describeError` und e2e mit kaputter Datei (Task 4).
2. **Speicher voll beim Ablegen von Fotos** (`QuotaExceededError`): verständliche Meldung statt Absturz. Test: `describeError` (Task 4).
3. **Teilen wird abgebrochen oder abgelehnt** (`AbortError`, `NotAllowedError`): Abbruch ist kein Fehler, Ablehnung führt zum Download-Rückfall. Test: `share.test.js` (Task 5).
4. **Name mit Zeichen ausserhalb der Schrift** (Kyrillisch, Arabisch): Ersatz durch «?» mit Hinweis im Bericht statt leerer Kästchen. Test: `pdf.test.js` (Task 5).
5. **Update-Hinweis erscheint, während jemand tippt**: kein automatisches Neuladen, Eingaben bleiben. Erster Start ohne vorherigen Service Worker zeigt keinen Hinweis. Test: `update.test.js` und e2e `update` (Task 3).

---

### Task 1: Schriften, Bilder und Icons aufbereiten

**Files:**
- Create: `tools/make_assets.py`, `tests/py/test_assets.py`, `css/fonts.css`, `assets/LICENSES.md`
- Create (Ausgabe): `assets/fonts/Inter-400.ttf`, `Inter-700.ttf`, `ReemKufi-700.ttf` und je `.woff2`; `assets/img/briefbogen.jpg`, `logo.png`, `qr.svg`; `assets/icons/apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`

**Interfaces:**
- Produces: die oben genannten Dateien. Pfade werden von Task 2 bis 5 relativ zum Repo-Wurzelverzeichnis verwendet. `css/fonts.css` definiert die Familien `"Inter"` (400, 700) und `"Reem Kufi"` (700) mit `src: url("../assets/fonts/….woff2")`.

- [ ] **Step 1: Tests schreiben** in `tests/py/test_assets.py` (Funktionen: `test_inter_hat_latin_extended`, `test_reemkufi_hat_versalien`, `test_bilder_identisch_mit_legacy`, `test_icons`, `test_fonts_css_nur_relative_pfade`):
  - Inter 400 und 700 enthalten jedes Zeichen aus `"ščćđžŠČŁłőűąęğşÄÖÜäöüéèàç«»²×"` (Prüfung über `TTFont(...).getBestCmap()`), und jede TTF ist kleiner als 150 KB.
  - Reem Kufi 700 enthält `"ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ0123456789"`.
  - `briefbogen.jpg` ist 1653 × 2338 px, `logo.png` 1200 × 314 px, beide Byte-identisch (SHA-256) mit den Base64-Bildern in `legacy/Standuebergabeprotokoll_EVENOMENT.html`.
  - Icons: `apple-touch-icon.png` 180 × 180, `icon-192.png` 192 × 192, `icon-512.png` und `icon-maskable-512.png` 512 × 512. Alle ohne Transparenz (Alpha überall 255). Im maskable-Icon liegen alle Pixel, die vom Hintergrund `#E7E6E6` abweichen, innerhalb des Kreises mit Radius 0.4 × 512 um die Mitte.
  - `css/fonts.css` enthält kein `http`, und jede `url(...)` zeigt auf eine vorhandene Datei.
- [ ] **Step 2: Test laufen lassen, muss scheitern** (`python3 -m pytest tests/py/test_assets.py -v`, erwartet: Dateien fehlen).
- [ ] **Step 3: `tools/make_assets.py` implementieren** mit `main(argv: list[str]) -> int`. Argument `--inter-zip PATH` (Inter-Release von `https://github.com/rsms/inter/releases/download/v4.1/Inter-4.1.zip`, Lizenz OFL; bei 404 die neueste 4.x-Version nehmen). Vorgehen: Inter-Regular und Inter-Bold als statische TTF aus dem ZIP holen und mit `fontTools.subset` auf U+0020 bis 007E, 00A0 bis 00FF, 0100 bis 017F, 2013, 2014, 2018 bis 201E, 2022, 2026, 20AC reduzieren (ohne Hinting), als TTF und woff2 speichern. Reem Kufi Bold: Schriftdatei aus `legacy/…html` (Base64-woff2 in `@font-face`) decodieren, als TTF und woff2 speichern. Briefbogen, Logo und `qr.svg` ebenfalls aus der Legacy-Datei extrahieren. Icons: Bildmarke aus den oberen 140 Pixelzeilen von `logo.png` ausschneiden, 4-fach hochskalieren, bei 50 % schwellen, mit LANCZOS auf Zielgrösse verkleinern, schwarz (`#101011`) auf `#E7E6E6`. Normale Icons: Marke füllt rund 60 % der Breite, maskable: rund 50 %. `css/fonts.css` und `assets/LICENSES.md` (Inter OFL 1.1 mit Copyright-Zeile aus der Namenstabelle, Reem Kufi OFL 1.1, pdfmake MIT, Hinweis «Icons vorläufig, Vektor-Bildmarke folgt») erzeugen.
- [ ] **Step 4: Tool ausführen, Tests grün** (`python3 tools/make_assets.py --inter-zip <pfad>`, dann pytest, erwartet: alle PASS).
- [ ] **Step 5: Commit** (`assets/`, `css/fonts.css`, `tools/make_assets.py`, `tests/py/test_assets.py`).

---

### Task 2: App-Hülle mit Startseite, Menü und Installationshinweis

**Files:**
- Create: `index.html`, `manifest.webmanifest`, `css/app.css`, `js/app.js`, `js/install-hint.js`, `package.json` (`{"private": true, "type": "module"}`), `tools/serve.py`
- Test: `tests/unit/install-hint.test.js`, `tests/e2e/run.cjs` (Szenario `huelle`)

**Interfaces:**
- Produces: `shouldShowInstallHint(env: {userAgent: string, maxTouchPoints: number, standalone: boolean, dismissed: boolean}): boolean`. `tools/serve.py PORT` liefert das Repo-Wurzelverzeichnis unter dem Präfix `/-bergabedokument-Messe/` (so wie GitHub Pages). `tests/e2e/run.cjs` führt Szenarien aus (`node tests/e2e/run.cjs [name]`), gibt je Szenario PASS oder FAIL aus und endet mit Exit-Code 1 bei einem FAIL. `js/app.js` exportiert `start(): void`, rendert Startseite und Menü (Einträge «Technik-Probe» und «Version») und schaltet per `location.hash` zwischen `#start` und `#probe` um. Für `#probe` ruft es `mountProbe(el)` aus `js/probe/index.js` (Task 4) per dynamischem `import()`.

- [ ] **Step 1: Unit-Test** `install-hint.test.js` mit diesen Fällen: iPhone-Safari, nicht installiert, nicht abgelehnt → `true`; gleiche Angaben mit `standalone: true` → `false`; mit `dismissed: true` → `false`; Android-Chrome → `false`; iPadOS mit Desktop-Kennung (`Macintosh` und `maxTouchPoints: 5`) → `true`; Desktop-Mac mit `maxTouchPoints: 0` → `false`.
- [ ] **Step 2: Test laufen lassen, muss scheitern** (`node --test tests/unit/install-hint.test.js`).
- [ ] **Step 3: `js/install-hint.js` implementieren.** Hinweistext (in `app.js`): «Zum Installieren auf das Teilen-Symbol tippen und «Zum Home-Bildschirm» wählen.» Schliessen-Button «Verstanden», Ablehnung in `localStorage` unter `uebergabe.installhinweis`.
- [ ] **Step 4: E2E-Szenario `huelle` schreiben.** Start von `tools/serve.py` auf freiem Port, Seite `http://127.0.0.1:PORT/-bergabedokument-Messe/` laden. Prüfungen: `<h1>` heisst «Standübergabeprotokoll»; Manifest hat `name` «Standübergabeprotokoll», `short_name` «Übergabe», `start_url` und `scope` je `"./"`, `display` `standalone`, `lang` `de-CH`, `theme_color` `#101011`, `background_color` `#E7E6E6`, Icons 192, 512 und maskable 512; `index.html` enthält `meta[name=robots][content=noindex]`, ein `viewport` mit `viewport-fit=cover` und `link[rel=apple-touch-icon]`; in `index.html`, `css/*.css` und `js/**/*.js` kommt weder `href="/`, `src="/` noch `url(/` vor; alle aufgezeichneten Netzanfragen gehen an `127.0.0.1:PORT`; `document.fonts.check('700 16px "Reem Kufi"')` und `'400 16px Inter'` sind `true`; Seite hat kein horizontales Scrollen bei 390 px Breite.
- [ ] **Step 5: Hülle implementieren.** `index.html` mit Kopf (Logo `assets/img/logo.png`, Titel Reem Kufi), Hauptbereich `#app`, Menü-Knopf, Installationshinweis. CSS-Variablen und Grundstile aus dem Legacy-CSS (`legacy/…html` Zeilen 7 bis 60), Schaltflächen eckig mit 2 px Kontur, Eingabefelder 16 px. `tools/serve.py` mit `http.server`, Präfix-Mapping, korrekten MIME-Typen für `.webmanifest`, `.js`, `.woff2`.
- [ ] **Step 6: Tests grün** (Unit-Test und `node tests/e2e/run.cjs huelle`, erwartet: PASS).
- [ ] **Step 7: Commit.**

---

### Task 3: Service Worker, Update-Ablauf, Versionsanzeige

*Schwere Aufgabe, an Opus delegieren. Besitzt nur diese Dateien: `sw.js`, `js/update.js`, `js/version.js`, `tools/build_sw.py`, die zugehörigen Tests und das Szenario `offline`, `update` in `tests/e2e/run.cjs`. Ruft in `js/app.js` nur `registerServiceWorker()` auf, eine Zeile in `start()`.*

**Files:**
- Create: `sw.js`, `js/update.js`, `js/version.js` (generiert), `tools/build_sw.py`
- Modify: `js/app.js` (Registrierung, Banner, Versionsanzeige im Menü), `index.html` (Banner-Element)
- Test: `tests/py/test_build_sw.py`, `tests/unit/update.test.js`, `tests/e2e/run.cjs` (Szenarien `offline`, `update`)

**Interfaces:**
- Produces (Python): `collect_files(root: Path) -> list[str]` (sortierte relative POSIX-Pfade; schliesst `legacy/`, `docs/`, `tools/`, `tests/`, `_referenz/`, `.git*`, `node_modules/`, `CLAUDE.md`, `package.json`, `README*` und `sw.js` aus), `content_hash(root: Path, files: list[str]) -> str` (8 Hexzeichen, SHA-256 über Pfad und Bytes jeder Datei ausser `js/version.js`), `build(root: Path, label: str) -> str` (schreibt den Block zwischen `/*PRECACHE-START*/` und `/*PRECACHE-END*/` in `sw.js` mit `CACHE = 'uebergabe-<hash>'` und `FILES = ['./', ...]`, schreibt `js/version.js` mit `export const VERSION = '<label>-<hash>';`, gibt die Version zurück). CLI: `python3 tools/build_sw.py --label 1a`.
- Produces (JS): `createUpdater({registration, serviceWorker, onUpdateAvailable, reload}): {checkNow(): Promise<void>, applyUpdate(): void}`. `registerServiceWorker(): Promise<ServiceWorkerRegistration>` in `js/app.js`.
- Verhalten `sw.js`: `install` lädt jede Datei einzeln mit `fetch(url, {cache: 'reload'})` in den Cache `CACHE`. `activate` löscht alle Caches mit Präfix `uebergabe-` ausser `CACHE` und ruft `clients.claim()`. `fetch`: gleiche Herkunft, GET, cache-first, Navigationsanfragen fallen auf `./index.html` zurück, alles andere geht ans Netz. Kein `skipWaiting` im `install`. `message` mit `{type: 'SKIP_WAITING'}` ruft `skipWaiting()`.

- [ ] **Step 1: Python-Tests** `test_build_sw.py`: `test_collect_files_schliesst_aus` (legacy, docs, tools, tests, CLAUDE.md fehlen; `index.html`, `js/version.js`, `assets/fonts/Inter-400.woff2` sind drin), `test_hash_stabil`, `test_hash_aendert_sich_bei_css_aenderung`, `test_hash_unabhaengig_von_legacy_und_version_js`, `test_build_ist_idempotent` (zweiter Lauf lässt `sw.js` und `js/version.js` Byte-identisch), `test_sw_enthaelt_wurzel_eintrag` (`'./'` steht in `FILES`).
- [ ] **Step 2: Unit-Tests** `update.test.js` mit Fakes aus `EventTarget`: (a) wartender Worker und vorhandener Controller beim Start → `onUpdateAvailable` genau einmal; (b) erster Start ohne Controller, Worker wird `installed` → kein Hinweis; (c) `updatefound` und Worker erreicht `installed` mit Controller → Hinweis; (d) `applyUpdate()` schickt `{type: 'SKIP_WAITING'}` an den wartenden Worker und ruft `reload` erst nach `controllerchange`, bei zwei `controllerchange` nur einmal; (e) `checkNow()` ruft `registration.update()` und schluckt dessen Fehler (offline).
- [ ] **Step 3: Tests laufen lassen, müssen scheitern.**
- [ ] **Step 4: `tools/build_sw.py`, `sw.js`, `js/update.js` implementieren**, `js/app.js` anschliessen: `checkNow()` beim Start und bei `visibilitychange` zu `visible`. Banner «Neue Version verfügbar» mit Button «Neu laden». Menü zeigt «Version» und den Wert aus `VERSION`.
- [ ] **Step 5: E2E `offline`:** online laden, warten bis `navigator.serviceWorker.controller` gesetzt ist, `context.setOffline(true)`, neu laden, Titel «Standübergabeprotokoll» sichtbar und `#probe` aufrufbar. **E2E `update`:** Version A laden; Stand der Seite merken (`window.__marker = 1`); in `css/app.css` einen Kommentar anhängen, `build_sw.py` laufen lassen (Version B), `visibilitychange` auslösen; Banner erscheint, `window.__marker` ist noch gesetzt, angezeigte Version ist noch A; Klick auf «Neu laden» → Seite lädt neu, Version ist B, `caches.keys()` enthält genau einen Namen mit Präfix `uebergabe-`; ein Wert in IndexedDB (vorher geschrieben) ist noch da. Test räumt `css/app.css` danach wieder auf.
- [ ] **Step 6: Alle Tests grün, committen.**

---

### Task 4: Technik-Probe, Teil 1: Gerät, Speicher, Fotos, Kamera

**Files:**
- Create: `js/probe/index.js`, `js/probe/device.js`, `js/probe/idb.js`, `js/probe/photos.js`, `js/probe/report.js`, `js/errors.js`, `tests/fixtures/make_fixtures.py`, `tests/fixtures/exif6_4000x3000.jpg`
- Test: `tests/unit/photos.test.js`, `tests/unit/errors.test.js`, `tests/e2e/run.cjs` (Szenarien `probe-fotos`, `probe-kamera`)

**Interfaces:**
- Produces:
  - `mountProbe(el: HTMLElement): void` in `js/probe/index.js`; erzeugt den `ProbeCtx` selbst und baut aus der Liste `sections` die Abschnitte nacheinander auf. `ProbeCtx = {report: {set(pfad: string, wert: unknown): void, get(): object}, db: ProbeDb, assetUrl(pfad: string): string}`. Abschnitt: `{id: string, titel: string, mount(el: HTMLElement, ctx: ProbeCtx): void}`.
  - `ProbeDb` (`js/probe/idb.js`, Datenbank `uebergabe-probe`, Store `fotos`, Schlüssel `id`): `putPhoto(rec: {id: string, data: ArrayBuffer, sha256: string, width: number, height: number, bytes: number}): Promise<void>`, `allPhotos(): Promise<Rec[]>`, `clearPhotos(): Promise<void>`.
  - `fitLongEdge(w: number, h: number, max: number): {w: number, h: number}` (nie vergrössern, gerundet), `shrinkImage(file: Blob, opts: {maxEdge: number, quality: number}): Promise<{blob: Blob, width: number, height: number, methode: 'bitmap' | 'image'}>`, `makeTestPhoto(index: number): Promise<Blob>` (1600 × 1200 Zufallsmuster, JPEG 0.75) in `js/probe/photos.js`.
  - `describeError(e: unknown): string` in `js/errors.js`: `QuotaExceededError` → «Speicher voll. Bitte Platz schaffen und erneut versuchen.», `NotAllowedError` → «Der Zugriff wurde nicht erlaubt.», `AbortError` → «Abgebrochen.», sonst `e.message` oder «Unbekannter Fehler».
  - Abschnitte `deviceSection`, `fotosSection`, `kameraSection`. «Gerät und Speicher» zeigt Version, ob die App installiert läuft (`navigator.standalone` oder `display-mode: standalone`, im Browser-Tab auf iOS Warnung «Sie sind im Browser. Für den Test bitte die installierte App öffnen.»), Online-Status, iOS-Version aus dem User-Agent, `navigator.storage.persist()` mit Ergebnis «gewährt» oder «nicht gewährt», `storage.estimate()`, `canShare({files})` mit einer Test-PDF-Datei. Knopf «Testbericht kopieren» schreibt `report.get()` als JSON in die Zwischenablage (Rückfall: Textfeld zum Markieren).

- [ ] **Step 1: Unit-Tests.** `photos.test.js`: `fitLongEdge(4000, 3000, 1600)` → `{w: 1600, h: 1200}`; `(3000, 4000, 1600)` → `{w: 1200, h: 1600}`; `(1000, 500, 1600)` → `{w: 1000, h: 500}`; `(4032, 3024, 1600)` → `{w: 1600, h: 1200}`. `errors.test.js`: die vier Zuordnungen aus der Schnittstelle, plus `describeError(new Error('x'))` → `'x'` und `describeError(null)` → «Unbekannter Fehler».
- [ ] **Step 2: Tests laufen lassen, müssen scheitern.**
- [ ] **Step 3: `photos.js` und `errors.js` implementieren.** `shrinkImage`: zuerst `createImageBitmap(file, {imageOrientation: 'from-image'})`, bei Fehler Rückfall `Image` über `URL.createObjectURL`; Zeichnen auf Canvas (`OffscreenCanvas` falls vorhanden), `toBlob('image/jpeg', quality)`. Bei Fehler beider Wege wirft die Funktion, die UI zeigt `describeError`.
- [ ] **Step 4: Fixture erzeugen.** `make_fixtures.py` (Pillow) schreibt `exif6_4000x3000.jpg`: rohe Pixel 4000 × 3000, EXIF-Orientierung 6, Zufallsmuster. Zudem im E2E-Test eine Textdatei `kaputt.jpg` als ungültiges Bild.
- [ ] **Step 5: Abschnitte, `idb.js`, `report.js`, `index.js` implementieren.** `fotosSection`: Knopf «20 Testbilder erzeugen und speichern» (zeigt Gesamtgrösse und Zeit), Knopf «Nach Neustart prüfen» (liest alles, berechnet SHA-256 neu mit `crypto.subtle`, Ergebnis «20 von 20 unverändert»), Knopf «Löschen». `kameraSection`: zwei Eingaben, «Foto aufnehmen» (`accept="image/*" capture="environment"`) und «Foto wählen» (ohne `capture`), zeigt Vorschau, Ausgangsgrösse, Ergebnisgrösse in Pixeln und KB, Dauer, benutzte Methode (`bitmap` oder `image`) und bei Fehler `describeError`. Vor dem Öffnen der Kamera wird der Bericht in `sessionStorage` gesichert (iOS kann die App beenden).
- [ ] **Step 6: E2E `probe-fotos`:** Probe öffnen, 20 Testbilder speichern, Seite neu laden, «Nach Neustart prüfen» → «20 von 20 unverändert». **E2E `probe-kamera`:** `setInputFiles` mit der EXIF-Fixture → Ergebnis hochkant (Höhe > Breite) mit langer Kante 1600 px und Dateigrösse unter 500 KB; mit `kaputt.jpg` → sichtbare Fehlermeldung und die Seite bleibt bedienbar (Knopf «Löschen» klickbar).
- [ ] **Step 7: Tests grün, committen.**

---

### Task 5: Technik-Probe, Teil 2: PDF und Teilen

*Schwere Aufgabe, an Opus delegieren (der Spike-Agent hat die pdfmake-Erfahrung). Besitzt nur: `vendor/`, `js/probe/pdf.js`, `js/probe/pdf-section.js`, `js/probe/share.js`, deren Tests und das Szenario `probe-pdf`. In `js/probe/index.js` wird nur `pdfSection` an `sections` angehängt.*

**Files:**
- Create: `vendor/pdfmake.min.js` (0.3.16, aus dem npm-Paket), `vendor/LICENSE-pdfmake.txt`, `js/probe/pdf.js`, `js/probe/pdf-section.js`, `js/probe/share.js`
- Modify: `js/probe/index.js` (eine Zeile)
- Test: `tests/unit/pdf.test.js`, `tests/unit/share.test.js`, `tests/e2e/run.cjs` (Szenario `probe-pdf`)

**Interfaces:**
- Consumes: `ProbeCtx`, `ProbeDb.allPhotos()` aus Task 4; Dateien aus Task 1.
- Produces:
  - `mm(v: number): number` (= `v * 72 / 25.4`), `ersetzeUnbekannte(text: string, unterstuetzt: (zeichen: string) => boolean): {text: string, ersetzt: string[]}`, `buildProbeDoc(eingabe: {fotos: {data: ArrayBuffer}[], assets: object, zeit: Date}): object` (reine Funktion, pdfmake-Dokumentbeschreibung), `createProbePdf(ctx): Promise<{blob: Blob, ms: number, bytes: number}>` in `js/probe/pdf.js`.
  - `shareOrDownload(deps: {file: File, title: string, text: string, nav: Navigator, download: (file: File) => void}): Promise<'shared' | 'cancelled' | 'downloaded'>` in `js/probe/share.js`.
  - `pdfSection` (Knöpfe «PDF erstellen», danach separat «Teilen», dazu «Mail mit Text öffnen» als `mailto:`-Rückfall mit Hinweis «Der Anhang muss von Hand angefügt werden.»).
- Inhalt der Muster-PDF: Briefbogen als Hintergrund auf jeder Seite, Logo (47.6 mm breit, 33.1 mm von der Seitenoberkante: 24 mm Abstandshalter plus 9.1 mm wie im Altformular) nur auf Seite 1, Titel «STANDÜBERGABEPROTOKOLL PROBE» in Reem Kufi Bold (rund 20.6 pt), Absatz in Inter mit Umlauten, « », m² und den Namen «Čolić», «Łukasz», «Brändli», zwei Gewerk-Zeilen mit Statusmarken (i.O. violett, Mangel schwarz, n.A. grau), alle gespeicherten Probefotos höchstens 3 pro Zeile, Unterschrifts-PNG aus Canvas, Sperrvermerk in Beige mit Zeitstempel, Fusszeile im Fluss (Adresszeilen 8 pt plus QR als Vektor aus `qr.svg`), «Seite x von y». Schriften und Bilder werden einmal per `fetch` aus dem Service-Worker-Cache gelesen und über `pdfMake.addVirtualFileSystem` übergeben, pdfmake ruft zur Laufzeit nichts ab.

- [ ] **Step 1: Unit-Tests.** `share.test.js` mit gefälschtem `navigator`: (a) `canShare` fehlt oder liefert `false` → `download` wird aufgerufen, Ergebnis `'downloaded'`; (b) `share` löst auf → `'shared'`; (c) `share` wirft `AbortError` → `'cancelled'` und `download` wird nicht aufgerufen; (d) `share` wirft `NotAllowedError` → `'downloaded'`. `pdf.test.js`: `mm(25.4) === 72`; `ersetzeUnbekannte('Čolić', alsLatin)` → `{text: 'Čolić', ersetzt: []}`; `ersetzeUnbekannte('Привет', alsLatin)` → `{text: '??????', ersetzt: ['П','р','и','в','е','т']}`; `buildProbeDoc(...)` hat `pageSize` `'A4'`, `pageMargins` gleich `[mm(29.2), mm(24), mm(18), mm(34)]`, und enthält die Texte `STANDÜBERGABEPROTOKOLL PROBE`, `Čolić` und `Łukasz`.
- [ ] **Step 2: Tests laufen lassen, müssen scheitern.**
- [ ] **Step 3: pdfmake einbinden.** Paket `pdfmake@0.3.16` aus npm laden, nur `build/pdfmake.min.js` und die Lizenz nach `vendor/` kopieren (Paketinhalt nicht ausführen). In `index.html` nicht global laden, sondern in `pdf-section.js` bei Bedarf per `<script>`-Element mit relativem Pfad nachladen.
- [ ] **Step 4: `share.js`, `pdf.js`, `pdf-section.js` implementieren.** Ein früher Wegwerf-Spike darf, falls vorhanden, als Vorlage dienen, nichts davon wird unverändert übernommen. Fusszeilentext im Fluss, nicht mit `absolutePosition`. Fotoraster selbst rechnen (Inhaltsbreite durch 3). Überschrift und Folgeblock in einen gemeinsamen `unbreakable`-Stack.
- [ ] **Step 5: E2E `probe-pdf`:** 20 Testfotos speichern, «PDF erstellen» klicken, Blob lesen. Prüfungen: Typ `application/pdf`, beginnt mit `%PDF-`, kleiner als 8 MB, mindestens 5 Seiten (Zählung `/Type /Page` ohne `/Pages`). Danach mit `pdftotext` den Text prüfen (enthält `STANDÜBERGABEPROTOKOLL`, `Čolić`, `Łukasz`, `Seite 1 von`) und mit `pdffonts`, dass Inter und ReemKufi eingebettet sind. Ersatz-Test: Eingabe «Привет» im Probe-Namensfeld erscheint als «??????» und im Bericht unter `pdf.ersetzt`.
- [ ] **Step 6: Tests grün, `pdfSection` anhängen, committen.**

---

### Task 6: Zusammenführen, prüfen, veröffentlichen

**Files:**
- Modify: `sw.js`, `js/version.js` (Neuaufbau), `docs/superpowers/specs/2026-12-16-standuebergabe-pwa-design.md` (Ergebnisse der Probe nachtragen, falls sich Annahmen ändern)

**Interfaces:**
- Consumes: alles aus Task 1 bis 5.

- [ ] **Step 1: Gesamtlauf.** `python3 tools/build_sw.py --label 1a`, dann `python3 -m pytest tests/py -q`, `node --test tests/unit`, `node tests/e2e/run.cjs`. Erwartet: alles PASS.
- [ ] **Step 2: Hygiene vor dem Öffentlichmachen.** `git ls-files | grep -E '^_referenz'` leer. `git grep -n -E '[A-Za-z0-9._-]+@[A-Za-z0-9-]+\.[a-z]{2,}' -- . ':!vendor' ':!legacy'` zeigt nur `info@evenoment.ch` (Firmenadresse), keine persönliche Adresse. Keine Datei grösser als 2 MB ausser `vendor/pdfmake.min.js`.
- [ ] **Step 3: Unabhängige Prüfung** des Branch-Diffs durch einen Fable-5.2-Agenten (Fehler, Unsicherheiten im Service Worker, Verstösse gegen Global Constraints). Befunde prüfen, berechtigte beheben, erneut `build_sw.py` und Gesamtlauf.
- [ ] **Step 4: Pushen** (`git push origin claude/clever-bell-0p5pgt`). Das Repo ist öffentlich zu stellen und Pages einzurichten (manuell, GitHub-API ist für mich gesperrt): Settings, General, Danger Zone, «Change visibility»; Settings, Pages, Source «Deploy from a branch», Branch `claude/clever-bell-0p5pgt`, Ordner `/ (root)`. Adresse: `https://mickel97.github.io/Uebergabedokument-Messe/`.
- [ ] **Step 5: Testanleitung für Michi** in der Antwort: (1) Adresse im Safari (iPhone und iPad) beziehungsweise Chrome (S23 Ultra) öffnen, installieren; (2) App vom Home-Bildschirm starten, «Technik-Probe»; (3) Flugmodus, App neu starten, Probe öffnen; (4) «20 Testbilder» speichern, Gerät neu starten, «Nach Neustart prüfen»; (5) «Foto aufnehmen» und «Foto wählen» mit einem echten Foto, wenn möglich Maximalauflösung; (6) «PDF erstellen», «Teilen», Mail an sich selbst, PDF am PC und iPhone öffnen; (7) «Testbericht kopieren» und mir einfügen; (8) Update: nach einem von mir eingespielten Update den Hinweis prüfen.
- [ ] **Step 6: Commit** der nachgetragenen Ergebnisse.
