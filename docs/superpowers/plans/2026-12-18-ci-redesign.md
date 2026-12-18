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

Stand 18.12.2026, Detailplan. Spec: 5.2, 5.3, 5.7, 5.8, 5.11, 6.1 bis 6.3 und Abweichung 3 (Abschnitt 7).

**Ziel:** Ein geöffnetes Protokoll bekommt am Handy den Protokoll-Kopf (klebt oben), darunter die Abschnitts-Leiste (klebt, zeigt den aktuellen Abschnitt) und unten die Fussleiste (Speicherstatus und eine Aktion zum Abschnitt). Gewerke und Status-Wahl folgen 5.7. Der Inhalt der Abschnitte, die Daten und das PDF bleiben unverändert.

**Dateien:** neu `js/anzeige.js`, `js/form/rahmen.js`, `css/rahmen.css`, `tests/unit/anzeige.test.js`, `tests/unit/rahmen.test.js`, `tests/e2e/scenarios/redesign-b.cjs`. Geändert `index.html`, `js/app.js`, `js/schema.js` (nur `APP_TEXTE`), `js/liste.js`, `js/form/index.js`, `js/form/checkliste.js`, `js/form/maengel.js`, `js/form/versand.js`, `js/form/dom.js`, `css/form.css`, README und bestehende Tests, die den Kopf des Formulars bedienen.

### Entscheide und Annahmen (in der Phasenabgabe an Michi nennen)

1. **Arbeitsfläche grau, Abschnitte als weisse Karten** (Screens 02, 04, 05): Das weisse Blatt um das ganze Formular entfällt. Abschnitte 01, 02, 04, 05 und 07 stehen in einer weissen Karte (`section.mit-karte`), 03, 06, 08 und 09 bestehen aus eigenen Karten (Gewerk, Mangel, Wahlkarte, Unterschriftenfeld, weiss). Die Wahlkarten (Abnahme) und Unterschriftenfelder werden nur weiss und ohne grauen Rand gemalt, ihr Aufbau (drei Spalten, nebeneinander) bleibt Phase C.
2. **Titel und Untertitel bleiben** (`h1` mit `TEXTE.titel`, `TEXTE.untertitel`), weil es geschützte Texte sind. Sie stehen am Anfang des Inhalts und scrollen weg. Der Protokoll-Kopf zeigt Messe und Stand und ist kein `h1`.
3. **Der Kopf der Hülle entfällt im Protokoll** (`body:has(.protokoll-kopf) .kopf`), das Menü-Symbol im Protokoll-Kopf öffnet dasselbe `#menu`. Dort stehen zusätzlich «Jetzt speichern» (nur wenn bearbeitbar) und «Alles zuklappen» / «Alles aufklappen» (IDs und Beschriftungen bleiben). Das Menü schliesst nach einer Aktion, bei Tipp ausserhalb und mit Esc.
4. **Die Aktion der Fussleiste folgt dem aktuellen Abschnitt:** Abschnitt 06 «+ Mangel erfassen» (Hauptaktion, `TEXTE.knopfMangel`), Abschnitt 09 «Protokoll abschliessen» (Hauptaktion), sonst «Zum PDF» (Rahmen-Knopf). Abgeschlossen oder nur lesbar: immer «Zum PDF». Die bisherigen Knöpfe im Inhalt (`+ Mangel erfassen`, `#abschliessen`, `#pdf-erstellen`) bleiben.
5. **Ab 900 px** (bis Phase C die Seitenleiste bringt) gelten dieselben Leisten, der Inhalt steht in einer Spalte von höchstens 720 px.
6. **Handy im Querformat** (Höhe bis 520 px): Protokoll-Kopf, Abschnitts-Leiste und Fussleiste kleben nicht, damit der Inhalt Platz hat.
7. **Neue Texte** (Spec 8.1, Freigabe durch Michi): «Abschnitt {n} von {m}», `aria-label` «Alle Abschnitte anzeigen», `aria-label` «Abschnitte» (Leiste und Blatt) und `aria-label` «Menü» am Menü-Symbol. Die Beschriftung «Abbrechen» im Abschnitts-Blatt ist `knopfAbbrechen`.
8. **Tastatur:** Auf Geräten mit Touch (`pointer: coarse`) blendet sich die Fussleiste aus, solange ein Eingabefeld den Fokus hat. `scroll-padding` auf `html` hält den Platz der klebenden Leisten frei, damit weder Sprung noch Tabulator ein Feld unter einer Leiste verstecken.

### Task B1: Texte und gemeinsame Anzeige-Helfer

**Files:** neu `js/anzeige.js`, `tests/unit/anzeige.test.js`. Ändern `js/schema.js` (`APP_TEXTE`), `js/liste.js`.

**Interfaces:**
- Produces: `standZeile(f)`, `titelZeile(f)`, `kopfZeilen(f) -> { titel: string, stand: string }` in `js/anzeige.js`. `f` ist ein Objekt mit den Schlüsseln `messe`, `standnr`, `k_firma`, `standname` (Felder eines Protokolls oder ein Eintrag aus `db.uebersicht()`). Alle drei kürzen Leerraum, nehmen `k_firma` vor `standname`.
- `standZeile` und `titelZeile` sind die bisherigen `standZeile` und `titel` aus `js/liste.js` (gleiches Verhalten, `liste.js` importiert sie).
- `kopfZeilen`: `titel` ist `messe`, sonst die Standzeile, sonst `APP_TEXTE.listeOhneTitel`. `stand` ist die Standzeile, ausser sie ist schon der Titel (dann leer).
- Neue `APP_TEXTE`: `abschnittVon: "Abschnitt {n} von {m}"`, `knopfAbschnitte: "Alle Abschnitte anzeigen"`, `abschnitteLabel: "Abschnitte"`, `menuLabel: "Menü"`.

- [ ] **Step 1: Tests schreiben** (`anzeige.test.js`): leer ergibt `listeOhneTitel` und Stand `''`; `messe` mit `standnr 'C 117'` und `k_firma 'Muster AG'` ergibt Titel `Probemesse 2027`, Stand `Stand C 117, Muster AG`; `k_firma` leer fällt auf `standname`; nur Stand ohne Messe ergibt Titel `Stand C 117, Muster AG` und Stand `''`; Leerraum wird gekürzt; Nicht-Text (`null`, Zahl) bricht nicht.
- [ ] **Step 2: Test laufen lassen, muss scheitern** (`node --test tests/unit/anzeige.test.js`).
- [ ] **Step 3: `js/anzeige.js` schreiben, `liste.js` darauf umstellen, vier Texte in `APP_TEXTE` ergänzen.** `python3 tools/check_texte.py` muss sauber bleiben.
- [ ] **Step 4: Test, `node --test "tests/unit/*.test.js"` und `python3 -m pytest tests/py -q` laufen lassen**, danach Commit.

### Task B2: Rahmen-Bausteine (Kopf, Abschnitts-Leiste, Abschnitts-Blatt, Fussleiste)

**Files:** neu `js/form/rahmen.js`, `css/rahmen.css`, `tests/unit/rahmen.test.js`. Ändern `js/form/dom.js` (Hilfsfunktion `symbol(name)`: inline SVG mit `aria-hidden`, Namen `zurueck`, `menue`, `liste`, `haken`, `plus`; Strichstärke 2, `currentColor`), `index.html` (Stylesheet einbinden).

**Interfaces:**
- Produces: `fussAktion(abschnittId, { gesperrt, nurLesen }) -> 'pdf' | 'mangel' | 'abschliessen'` (rein, Regel aus Entscheid 4).
- Produces: `baueRahmen({ abschnitte, protokoll, status, fehler, gesperrt, nurLesen, aktionen, oeffne }) -> { oben, fuss, aktualisiere(), beobachte(sektionen), setzeBearbeitbar(an), zerstoere() }`.
  - `abschnitte`: `ABSCHNITTE`. `protokoll`: Funktion, die das aktuelle Protokoll liefert (es wird beim Leeren und bei abgebrochener Unterschriften-Rückfrage ersetzt). `status`: das Element `#speicherstatus`, `fehler`: das Element `#speicherfehler` (beide gehören dem Formular und stehen in der Fussleiste). `aktionen`: `{ pdf(), mangel(), abschliessen() }`. `oeffne(id)`: klappt den Abschnitt auf und springt hin (liefert das Formular, Task B3).
  - `oben`: Element `div.p-chrome` (klebt oben) mit `header.protokoll-kopf` und `nav.abschnitts-leiste`. `fuss`: `footer.fussleiste`.
  - `aktualisiere()`: Titel, Stand, Status-Marke («Entwurf» oder «Abgeschlossen» je `protokoll().status`) neu setzen.
  - `beobachte(sektionen)`: beobachtet die neun `section` mit `IntersectionObserver` (schmales Band direkt unter `oben`), setzt den aktuellen Abschnitt, die Leiste und die Aktion der Fussleiste. Wird nach jedem Neuzeichnen erneut aufgerufen.
  - `setzeBearbeitbar(an)`: sperrt die Aktionen «Mangel» und «Abschliessen» der Fussleiste, wenn `an` falsch ist. «Zum PDF» bleibt bedienbar.
  - `zerstoere()`: Beobachter und Listener lösen, die CSS-Variablen `--p-oben-h`, `--p-fuss-h` von `html` entfernen.
- Das Protokoll-Kopf-Markup: `a.zurueck[href="#protokolle"][aria-label=APP_TEXTE.zurListe]`, Titel und Stand (einzeilig, Auslassungspunkte), `span.status-marke.entwurf|zu.auf-dunkel`, `button.p-menue[data-menue-knopf][aria-label=menuLabel][aria-controls=menu][aria-expanded]`.
- Abschnitts-Leiste: `nav[aria-label=abschnitteLabel]` mit Nummer, Titel, «Abschnitt n von 9», `button.p-liste[aria-label=knopfAbschnitte]`, `div.p-balken[aria-hidden]` mit neun `span`, der aktuelle trägt `.aktiv`. Der Knopf öffnet `dialog.abschnitts-blatt[aria-label=abschnitteLabel]` mit neun Knöpfen (`aria-current="true"` am aktuellen) und «Abbrechen». Ein Tipp schliesst das Blatt und ruft `oeffne(id)`. Ohne `showModal` bleibt der Knopf weg.
- Fussleiste: `div.p-speicher` (Haken, `status`), `fehler`, Aktions-Knopf `button#fuss-aktion` mit Beschriftung nach `fussAktion` (`knopfZumPdf`, `TEXTE.knopfMangel`, `knopfAbschliessen`). Während eines Eingabefelds mit Fokus auf `pointer: coarse` bekommt `.fussleiste` die Klasse `p-tippt` (ausgeblendet per `transform`, Platz bleibt).
- Hilfswerte: Höhe von `oben` und `fuss` als `--p-oben-h` und `--p-fuss-h` auf `document.documentElement` (ResizeObserver), `html{scroll-padding-top:var(--p-oben-h); scroll-padding-bottom:var(--p-fuss-h)}` in `rahmen.css`.

- [ ] **Step 1: Unit-Test `rahmen.test.js`:** `fussAktion('maengel', {})` ist `'mangel'`, `('unterschriften', {})` ist `'abschliessen'`, alle anderen sieben Abschnitte ergeben `'pdf'`; mit `gesperrt: true` oder `nurLesen: true` ist es für jeden der neun Abschnitte `'pdf'`; unbekannte ID ergibt `'pdf'`.
- [ ] **Step 2: Test scheitert** (`node --test tests/unit/rahmen.test.js`).
- [ ] **Step 3: `js/form/rahmen.js`, `symbol()` in `dom.js` und `css/rahmen.css` schreiben.** Masse nach 5.2, 5.3, 5.11 (Kopf Höhe 64 plus oberer sicherer Rand, Innenabstand 10, Leiste weiss mit 1 px `--linie`, Fussleiste weiss mit 1 px `--linie` und `env(safe-area-inset-bottom)`). Alle Teile haben bis 900 px dieselbe Breite wie der Bildschirm, der Inhalt der Leisten steht in einer Spalte von höchstens 720 px. Querformat mit Höhe bis 520 px: `position: static`. `index.html` bindet `css/rahmen.css` nach `css/form.css` ein.
- [ ] **Step 4: Tests grün, Commit** (die Leisten sind noch nirgends eingebaut).

### Task B3: Einbau ins Formular, Menü der Hülle

**Files:** `js/form/index.js`, `js/form/maengel.js`, `js/form/versand.js`, `js/app.js`, `index.html`, `css/app.css`, `css/rahmen.css`.

**Interfaces:**
- Consumes: `baueRahmen`, `fussAktion` aus Task B2, `kopfZeilen` aus B1.
- Produces: `ctx.neuerMangel()` (in `baueMaengel` gesetzt, tut dasselbe wie der Knopf `+ Mangel erfassen` im Abschnitt 06, liefert nichts), `versand.schliesseAb()` (wie ein Klick auf `#abschliessen`), `ctx.oeffneAbschnitt(id)`.
- `app.js`: Jedes Element mit `[data-menue-knopf]` schaltet `#menu` um (Ereignis am Dokument, `aria-expanded` an allen solchen Knöpfen). Ein Klick auf `[data-route]` oder `[data-menue-schliessen]` schliesst es, ebenso ein Klick ausserhalb von `#menu` und der Knöpfe sowie Esc.

- [ ] **Step 1: Test `redesign-b.cjs` Teil (a) bis (d)** bei 390 × 844 mit Touch (`hasTouch`, `isMobile`):
  (a) Im Protokoll fehlt der Kopf der Hülle (`.kopf` nicht sichtbar), `header.protokoll-kopf` klebt oben (nach 1500 px Bildlauf liegt seine Oberkante bei 0, Höhe 64), Hintergrund `rgb(16, 16, 17)`. Der Zurück-Pfeil hat `href="#protokolle"`, `aria-label` «Zu «Meine Protokolle»», ist 44 × 44. Messe tippen: Titel zeigt sie sofort, Stand und Kunde erscheinen in der Zeile darunter. Die Status-Marke zeigt «Entwurf» mit weissem Rahmen, nach dem Abschliessen «Abgeschlossen». «Formular leeren» setzt Titel auf «Ohne Angaben».
  (b) Abschnitts-Leiste: zeigt `01`, «Standdaten», «Abschnitt 1 von 9», neun Segmente, das erste `.aktiv` (Hintergrund `rgb(80, 54, 137)`, die übrigen `rgb(188, 187, 187)`). Bildlauf zu jedem der neun Abschnitte (`scrollIntoView` auf die Überschrift): Nummer, Titel, Text, aktives Segment folgen. Ein Tipp auf den Knopf «Alle Abschnitte anzeigen» öffnet das Blatt mit neun Knöpfen, der aktuelle hat `aria-current`. Tipp auf «06 Mängelliste» schliesst das Blatt, springt hin (Überschrift sitzt unter der Leiste, nicht darunter versteckt), klappt einen zugeklappten Abschnitt auf, Leiste zeigt 06. «Abbrechen» und Esc schliessen ohne Sprung.
  (c) Fussleiste: Unterkante gleich Fensterunterkante, enthält `#speicherstatus` mit dem Text «Entwurf gespeichert um» nach einer Eingabe, `#fuss-aktion` zeigt in 01 «Zum PDF», in 06 «+ Mangel erfassen» (Tipp legt einen Mangel an), in 09 «Protokoll abschliessen» (Tipp öffnet die Rückfrage, `confirm` wird abgelehnt, das Protokoll bleibt Entwurf). Abgeschlossenes und nur lesbares Protokoll: überall «Zum PDF». «Zum PDF» springt zu «PDF und Versand» und fokussiert `#pdf-erstellen`. `speichereFehler` (Prüfhaken): `#speicherfehler` ist sichtbar und liegt in der Fussleiste.
  (d) Menü: Das Symbol im Kopf (44 × 44, `aria-expanded`) öffnet `#menu` direkt unter dem Protokoll-Kopf (fest, auch nach Bildlauf). Es enthält «Jetzt speichern» und «Alles zuklappen» (nach dem Klick «Alles aufklappen»), die vier Ansichten und die Version. Nach «Jetzt speichern» schliesst das Menü und `#speicherstatus` zeigt die Uhrzeit. Tipp ausserhalb und Esc schliessen es. Ein nur lesbares oder abgeschlossenes Protokoll zeigt kein «Jetzt speichern».
  (e) Sicherer Rand: mit `Emulation.setSafeAreaInsetsOverride` (oben 47, unten 34, links und rechts 44 im Querformat) reichen Kopf und Fussleiste bis an den Rand, ihr Inhalt bleibt innerhalb der sicheren Ränder.
  (f) Tastatur: Fokus in ein Eingabefeld versetzt `.fussleiste` in `p-tippt` (Oberkante liegt unter dem Fenster), Verlassen des Felds holt sie zurück. Mit Maus (`pointer: fine`, Desktop-Kontext) bleibt sie stehen.
  (g) Tabulator: Das Feld, das der Tabulator aus dem Blick laufen liesse, liegt nach dem Fokus unterhalb der Abschnitts-Leiste und oberhalb der Fussleiste.
  (h) Querformat 844 × 390: Kopf, Leiste und Fussleiste kleben nicht (`position: static`).
- [ ] **Step 2: Test läuft und scheitert.**
- [ ] **Step 3: `index.js` umbauen:** Wurzel besteht aus `oben`, dem Inhalt (`div.p-inhalt` mit `h1`, `.sub`, Sperrvermerk, `unterschriftenHinweis`, `sektionsHost`, `versand.element`, «Formular leeren») und `fuss`. Der Kasten `.kopfleiste` entfällt. `status` und `fehlerBox` wandern in die Fussleiste. `speichern` und `alleZu` werden Teil einer Gruppe `div#menue-protokoll.menue-gruppe`, die beim Aufbau als erstes Kind in `#menu` gesetzt und in `aufraeumen` entfernt wird (beide Knöpfe tragen `data-menue-schliessen`). `zumPdf` wird zur Aktion `pdf()`. `ctx.aenderung()`, `leereFormular` und der Abbruchzweig der Unterschriften-Rückfrage rufen `rahmen.aktualisiere()`, jedes `zeichneAlles()` danach `rahmen.beobachte(sektionen)`. `ctx.setzeBearbeitbar` ruft `rahmen.setzeBearbeitbar`. Die Sektionen bekommen `scroll-margin-top: 10px`, `fokusSichtbar` rechnet mit der Unterkante von `oben` und der Oberkante von `fuss` (sichtbar).
- [ ] **Step 4: `app.js` und `index.html`:** Das Menü schaltet über `[data-menue-knopf]` (der bisherige `#menuKnopf` bekommt das Attribut), `css/app.css`: `body:has(.protokoll-kopf) .kopf{display:none}`, dort `main{padding:0}` und `body{padding-bottom:0}`, `#menu` als feste Fläche unter dem Protokoll-Kopf (`position:fixed; top:var(--p-kopf-h)`, `z-index` über den Leisten, scrollbar bei wenig Höhe), `#menue-protokoll` nur dort sichtbar.
- [ ] **Step 5: Bestehende Tests nachziehen:** Wer «Alles zuklappen», «Alles aufklappen» oder `#jetzt-speichern` klickt, öffnet vorher das Menü (Hilfsfunktion in `tests/e2e/scenarios/_hilfen.cjs` hat es nicht, also je Szenario `await page.locator('.p-menue').click()`; die Szenarien laufen mit Desktop-Fenster, das Symbol ist dort auch sichtbar).
- [ ] **Step 6: Gesamtlauf der E2E-Tests, Commit.**

### Task B4: Gewerk, Status-Wahl, Marke, Arbeitsfläche, Felder

**Files:** `js/form/checkliste.js`, `js/form/index.js` (Klasse `mit-karte`), `css/form.css`, `css/rahmen.css` (nur Querformat).

- [ ] **Step 1: Test `redesign-b.cjs` Teil (i) bis (m)** (390 und 800 px):
  (i) Arbeitsfläche: `.formular` ohne Hintergrund und Schatten, Seitenabstand der Karten 10 px, Abschnitt 01 hat eine weisse Karte (`section.mit-karte > .inhalt` mit `rgb(255, 255, 255)`), `.gewerk` weiss und ohne Aussenrahmen, `.mangel` weiss ohne Rahmen, `.choice label` und `.sigbox` weiss.
  (ii) Gewerk-Kopf: Hintergrund Schwarz, mindestens 54 px, Buchstabe in 44 px breitem lila Feld, Zähler (`.cnt`) fett 12.8 px weiss.
  (iii) «Alle i.O.» und «Alle n.A.» (390 px): im geöffneten Gewerk eine eigene Zeile unter dem Kopf (Rahmen-Knopf, 44 hoch), im geschlossenen nicht sichtbar. Bei 800 px stehen sie im Kopf. Beide Sätze wirken gleich (Status wird gesetzt, Zähler ändert sich).
  (iv) Position: bei 390 px steht die Status-Wahl unter dem Text, bei 800 px rechts daneben (240 px). Je Knopf mindestens 44 hoch, Abstand 5. Zustände nach der Tabelle in 5.7: i.O. `rgb(80, 54, 137)` mit hellem Text, Mangel `rgb(16, 16, 17)`, n.A. mit Rahmen Schwarz und Text Schwarz, nicht gewählt Rahmen `rgba(16, 16, 17, 0.5)` und Text `rgb(85, 84, 84)`.
  (v) Position auf «Mangel» ohne erfassten Mangel: das Fenster zu schliessen, der Knopf darunter ist Hauptaktion (lila, 44 hoch) mit Plus-Symbol.
- [ ] **Step 2: Tests scheitern, dann CSS und Checkliste anpassen:** `.gewerk` weiss, Kopf nach 5.7, zwei Sätze «Alle»-Knöpfe (Kopf ab 720 px, Zeile unter 720 px, der nicht gültige Satz ist `display:none`), `.item` nach 5.7, `.seg` nach 5.7, `.mangelmarke` als kleine Hauptaktion mit Plus. `.formular` ohne Blatt, `section.mit-karte`, weisse `.mangel`, `.choice label`, `.sigbox`. Beschriftungen und Felder (5.8) sind seit Phase A gesetzt und werden nur geprüft.
- [ ] **Step 3: Gesamtlauf, Commit.**

### Task B5: Zusammenführen, Gegenprüfung, Ausrollen

- [ ] `python3 tools/build_sw.py --label 5`, danach `python3 tools/check_texte.py`, `node --test "tests/unit/*.test.js"`, `node tests/e2e/run.cjs`, `python3 -m pytest tests/py`.
- [ ] README (Absätze zu «Jetzt speichern» und «Alles zuklappen»: jetzt im Menü, Speicherstatus unten), Spec `2026-12-16` Abschnitt 8h Nachtrag, dieser Plan («Stand Phase B»).
- [ ] Sichtvergleich bei 390 × 844 mit den Screens 02 und 04 (Kopf, Leiste, Gewerk, Fussleiste), bei 768 × 1024 und 1180 × 820 (Zwischenstand bis Phase C), Abweichungen benennen.
- [ ] Unabhängige Gegenprüfung (Fable, Blickwinkel Geräteverhalten, Barrierefreiheit und Tests, Spezifikation), berechtigte Funde beheben, pushen, Pages abwarten, Dateien byte-gleich vergleichen, Live-Test (offline, keine fremden Anfragen).
- [ ] Testanleitung für Michi: Protokoll am Handy von 01 bis 09 durchgehen, Leiste zeigt den richtigen Abschnitt, Blatt «Alle Abschnitte anzeigen», Fussleiste je Abschnitt, Menü, Feld ganz unten antippen (Tastatur verdeckt nichts, Leiste blendet sich aus), iPad hoch, Querformat. Offene Entscheide (Entscheide 1 bis 8 oben) benennen.

### Review Focus Phase B

1. **Tastatur und klebende Leisten:** iOS legt die Tastatur über die Seite, Android verkleinert den Bildschirm. Erwartet: kein Feld liegt unter einer Leiste, die Fussleiste stört die Eingabe nicht.
2. **Sicherer Rand und Querformat:** Notch, Home-Indikator, Handy quer (Höhe 390 px). Erwartet: nichts liegt unter dem Rand, die Leisten fressen nicht den halben Bildschirm.
3. **Lange Namen und grosse Schrift:** Messe oder Kunde mit 60 Zeichen, Abschnittstitel mit zwei Zeilen. Erwartet: Kopf einzeilig mit Auslassungspunkten, Leiste wächst mit, Sprung und Fokus rechnen mit der echten Höhe.
4. **Sperre und zweites Fenster:** abgeschlossenes oder nur lesbares Protokoll. Erwartet: keine bearbeitenden Knöpfe in Menü und Fussleiste, Status-Marke stimmt.
5. **Neuzeichnen:** «Formular leeren», abgebrochene Rückfrage zu den Unterschriften, Wechsel zwischen Protokollen. Erwartet: Leisten, Beobachter und Menügruppe bleiben richtig (keine doppelte Gruppe im Menü, aktueller Abschnitt stimmt, Variablen auf `html` werden entfernt).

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
