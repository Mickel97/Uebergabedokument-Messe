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

Stand 18.12.2026, Detailplan nach der Gegenprüfung des Plans (19 Funde, 18 berechtigt, eingearbeitet). Spec: 5.2, 5.3, 5.7, 5.8, 5.11, 6.1 bis 6.3 und Abweichung 3 (Abschnitt 7).

**Ziel:** Ein geöffnetes Protokoll bekommt am Handy den Protokoll-Kopf (klebt oben), darunter die Abschnitts-Leiste (klebt, zeigt den aktuellen Abschnitt) und unten die Fussleiste (Speicherstatus und eine Aktion zum Abschnitt). Gewerke und Status-Wahl folgen 5.7. Der Inhalt der Abschnitte, die Daten und das PDF bleiben unverändert.

**Dateien:** neu `js/anzeige.js` (fertig), `js/form/rahmen-regeln.js` (reine Regeln), `js/form/rahmen.js`, `css/rahmen.css`, `tests/unit/anzeige.test.js`, `tests/unit/rahmen.test.js`, `tests/e2e/scenarios/redesign-b.cjs`. Geändert `index.html`, `js/schema.js` (nur `APP_TEXTE`), `js/liste.js`, `js/form/index.js`, `js/form/checkliste.js`, `js/form/maengel.js`, `js/form/dom.js`, `css/app.css`, `css/form.css`, README und die bestehenden Tests, die den Kopf des Formulars bedienen.

### Entscheide und Annahmen (in der Phasenabgabe an Michi nennen)

1. **Arbeitsfläche grau, Abschnitte als weisse Karten** (Screens 02, 04, 05): Das weisse Blatt um das ganze Formular entfällt. Abschnitte 01, 02, 04, 05 und 07 stehen in einer weissen Karte (`section.mit-karte`), 03, 06, 08 und 09 bestehen aus eigenen Karten (Gewerk, Mangel, Wahlkarte, Unterschriftenfeld, weiss). Die Wahlkarten (Abnahme) und Unterschriftenfelder werden nur weiss und ohne grauen Rand gemalt, ihr Aufbau (drei Spalten, nebeneinander) bleibt Phase C.
2. **Titel und Untertitel bleiben** (`h1` mit `TEXTE.titel`, `TEXTE.untertitel`), weil es geschützte Texte sind. Sie stehen am Anfang des Inhalts und scrollen weg. Der Protokoll-Kopf zeigt Messe und Stand und ist kein `h1`.
3. **Der Kopf der Hülle entfällt im Protokoll** (`body:has(.protokoll-kopf) .kopf`, deshalb bleibt er auf den Fehlerseiten «nicht gefunden» und «Laden fehlgeschlagen», die keinen Protokoll-Kopf haben). Das Protokoll bringt sein **eigenes Menü** mit (Fläche unter dem Protokoll-Kopf, innerhalb des klebenden Kopfes und deshalb unabhängig von Bannern und Bildlauf): «Jetzt speichern» (nur wenn bearbeitbar, `#jetzt-speichern`), «Alles zuklappen» / «Alles aufklappen», dazu Kopien der vier Einträge von `#menu` (aus dem DOM geklont, Texte nicht doppelt gepflegt) und die Version. `#menu` der Hülle bleibt unverändert und wird im Protokoll nicht gebraucht. Das Menü schliesst nach einer Aktion, mit Esc und bei Tipp auf eine durchsichtige Fläche dahinter (kein Tipp geht an darunterliegende Knöpfe).
4. **Die Aktion der Fussleiste folgt dem aktuellen Abschnitt.** Drei Knöpfe, genau einer sichtbar: `#zum-pdf` «Zum PDF» (Rahmen-Knopf, ID bleibt wie in Spec 7 Nr. 3), `#fuss-mangel` «+ Mangel erfassen» (Hauptaktion, `TEXTE.knopfMangel`) in Abschnitt 06, `#fuss-abschliessen` «Protokoll abschliessen» (Hauptaktion) in Abschnitt 09. Abgeschlossen oder nur lesbar: immer «Zum PDF». Die bisherigen Knöpfe im Inhalt (`+ Mangel erfassen`, `#abschliessen`, `#pdf-erstellen`) bleiben.
5. **Ab 900 px** (bis Phase C die Seitenleiste bringt) gelten dieselben Leisten, der Inhalt steht in einer Spalte von höchstens 720 px.
6. **Handy im Querformat** (`orientation: landscape` und Höhe bis 520 px): Protokoll-Kopf, Abschnitts-Leiste und Fussleiste kleben nicht und `scroll-padding` ist 0. Auf Android verkleinert die Tastatur im Hochformat die Höhe ebenfalls, dort bleibt die Regel wegen `orientation` aus.
7. **Neue Texte** (Spec 8.1, Freigabe durch Michi): «Abschnitt {n} von {m}», `aria-label` «Alle Abschnitte anzeigen», `aria-label` «Abschnitte» (Leiste und Blatt) und `aria-label` «Menü» am Menü-Symbol. «Abbrechen» im Abschnitts-Blatt ist `knopfAbbrechen`.
8. **Fussleiste und Tastatur:** Die Leiste blendet sich nur aus, wenn ein Textfeld (`textarea`, `input` vom Typ text, tel, email, number, search, url) den Fokus hat, das Gerät `pointer: coarse` meldet, die Tastatur die Fensterhöhe messbar verkleinert (Android, `window.innerHeight` unter der Höhe ohne Tastatur minus 120 px) und kein Speicherfehler sichtbar ist. Auf iOS liegt die Tastatur über der Seite, die Leiste liegt dort ohnehin dahinter. Auswahl, Radio, Checkbox und Datum blenden nie aus.
9. **Abschnitts-Leiste hat eine feste Höhe** (Titelblock reserviert zwei Zeilen, rund 93 px statt der 81 px im Screen). Grund: Wechselt die Höhe mit dem Titel («Einweisung und übergebene Unterlagen» hat zwei Zeilen), verschiebt sich der Inhalt an der Grenze zwischen zwei Abschnitten und die Leiste würde hin und her springen.
10. **Aktueller Abschnitt ohne `IntersectionObserver`** (Abweichung von Spec 5.3, Klammer): eine reine Funktion `aktuellerAbschnitt` wertet bei Bildlauf (mit `requestAnimationFrame` gedrosselt), Grössenänderung und Neuzeichnen die Oberkanten der neun Abschnitte aus. Grund: Regel und Randfälle (Seitenende, zugeklappte Abschnitte, wechselnde Leistenhöhe) sind prüfbar und exakt, ein Beobachter mit Band kann «Seitenende» nicht ausdrücken.
11. **«Alle i.O.» und «Alle n.A.»** stehen unter 720 px erst im geöffneten Gewerk (Spec 5.7 liest sich so: «unter dem Kopf»), bisher standen sie immer im Kopf. Wenn Michi sie auch im zugeklappten Gewerk will, ist das eine Zeile CSS. Ab 720 px bleiben sie im Kopf.
12. **Marke «Entwurf» und «Abgeschlossen» im Kopf entfällt unter 360 px** (der Titel bekäme sonst unter 80 px). Der Status steht dann in der Fussleiste.

### Task B1: Texte und gemeinsame Anzeige-Helfer (fertig, Commit 1f19947)

`js/anzeige.js` mit `standZeile(f)`, `titelZeile(f)`, `kopfZeilen(f) -> { titel, stand }`, `liste.js` darauf umgestellt, vier neue `APP_TEXTE` (`abschnittVon`, `knopfAbschnitte`, `abschnitteLabel`, `menuLabel`), `tests/unit/anzeige.test.js`.

### Task B2: Rahmen-Bausteine (Kopf, Abschnitts-Leiste, Blatt, Menü, Fussleiste)

**Files:** neu `js/form/rahmen-regeln.js`, `js/form/rahmen.js`, `css/rahmen.css`, `tests/unit/rahmen.test.js`. Ändern `js/form/dom.js` (`symbol(name)`, schon gebaut), `index.html` (Stylesheet nach `css/form.css`).

**Interfaces:**
- `rahmen-regeln.js` (ohne Seitenzugriff): `fussAktion(abschnittId, { gesperrt, nurLesen }) -> 'pdf' | 'mangel' | 'abschliessen'` (fertig, Entscheid 4). `aktuellerAbschnitt(tops, { linie, amEnde, hoehe }) -> index`: `tops` sind die Oberkanten der neun Abschnitte im Fenster, `linie` die Unterkante der klebenden Leisten plus 8 px. Gewählt wird der letzte Abschnitt mit `top <= linie`, ohne Treffer der erste. Ist `amEnde` wahr (Seitenende erreicht), der letzte Abschnitt mit `top < hoehe`. `tastaturVerdeckt({ coarse, textfeld, innenHoehe, grundHoehe, fehlerSichtbar }) -> boolean` (Entscheid 8).
- `baueRahmen({ abschnitte, protokoll, status, fehler, gesperrt, nurLesen, menue, aktionen, klappeAuf }) -> { oben, fuss, aktualisiere(), beobachte(sektionen), springe(id), setzeBearbeitbar(an), zerstoere() }`.
  - `protokoll`: Funktion, die das aktuelle Protokoll liefert. `status`, `fehler`: die Elemente `#speicherstatus` und `#speicherfehler` (gehören dem Formular und stehen in der Fussleiste). `menue`: Liste von Knöpfen, die im Menü oben stehen (`#jetzt-speichern`, «Alles zuklappen»). `aktionen`: `{ pdf(), mangel(), abschliessen() }`. `klappeAuf(sektion)`: klappt einen zugeklappten Abschnitt auf (liefert das Formular).
  - `oben`: `div.p-chrome` (klebt oben, `z-index` 30) mit `header.protokoll-kopf` (Menü-Fläche und durchsichtige Fläche dahinter hängen daran) und `nav.abschnitts-leiste`. `fuss`: `footer.fussleiste` (klebt unten, `z-index` 20).
  - `aktualisiere()`: Titel, Stand, Marke je `protokoll().status`. `beobachte(sektionen)`: speichert die neun Abschnitte und wertet neu aus. `springe(id)`: `klappeAuf`, aktuellen Abschnitt setzen, Höhe von `oben` sofort neu messen, `scrollIntoView({ block: 'start' })`, Überschrift fokussieren (`preventScroll`). `setzeBearbeitbar(an)`: sperrt `#fuss-mangel` und `#fuss-abschliessen`, `#zum-pdf` bleibt bedienbar. `zerstoere()`: Listener und `ResizeObserver` lösen, `--p-oben-h` und `--p-fuss-h` von `html` entfernen. Wird in `aufraeumen` des Formulars als Erstes und ohne Warten aufgerufen.
- Markup Protokoll-Kopf: `a.zurueck[href="#protokolle"][aria-label=zurListe]`, Titel und Stand einzeilig mit Auslassungspunkten, `span.status-marke.entwurf|zu.auf-dunkel`, `button.p-menue[aria-label=menuLabel][aria-expanded][aria-controls]`. Menü: `div.p-menue-liste[hidden]` mit `menue`, den geklonten Einträgen und der Version. Tipp auf `[data-route]` navigiert und schliesst, jeder Knopf im Menü schliesst nach seiner Aktion.
- Abschnitts-Leiste: `nav[aria-label=abschnitteLabel]`, Nummer, Titel (zwei Zeilen reserviert), «Abschnitt n von 9», `button.p-liste[aria-label=knopfAbschnitte]`, `div.p-balken[aria-hidden]` mit neun `span` (aktuell `.aktiv`). Der Knopf öffnet `dialog.abschnitts-blatt[aria-label=abschnitteLabel]` mit neun Knöpfen (`aria-current` am aktuellen) und «Abbrechen». Tipp auf einen Eintrag: Blatt schliessen, `springe(id)`. Ohne `showModal` bleibt der Knopf weg.
- Fussleiste: `div.p-speicher` (Haken, `status`), `fehler`, die drei Aktionsknöpfe (Entscheid 4). Klasse `p-tippt` blendet per `transform` aus (Platz bleibt). Breite Statustexte brechen um, Aktion darunter, wenn es nicht passt.
- CSS (`rahmen.css`): `.formular{max-width:none; padding:0; background:none; box-shadow:none; display:flex; flex-direction:column; min-height:100dvh}`, `.p-inhalt{flex:1 0 auto; max-width:720px; margin:0 auto; padding links und rechts max(10px, env(safe-area-inset-*))}`, Kopf 64 px plus `env(safe-area-inset-top)`, Fussleiste mit `env(safe-area-inset-bottom)`, `html{scroll-padding-top:var(--p-oben-h,0px); scroll-padding-bottom:var(--p-fuss-h,0px)}`. Querformat-Regel nach Entscheid 6. Im Protokoll `main{padding:0}` und `body{padding-bottom:0}` (per `:has(.protokoll-kopf)`).

- [ ] **Step 1: Unit-Tests** (`rahmen.test.js`, `fussAktion` ist schon da): `aktuellerAbschnitt` mit neun Oberkanten: ohne Treffer 0; genau auf der Linie zählt; letzter Treffer gewinnt; am Ende gewinnt der letzte Abschnitt mit `top < hoehe`, auch wenn kein `top` die Linie erreicht; leere Liste ergibt 0. `tastaturVerdeckt`: nur bei Textfeld, `coarse`, Höhenverlust über 120 px und ohne Speicherfehler wahr; je eine fehlende Bedingung macht es falsch.
- [ ] **Step 2: Tests scheitern, dann `rahmen-regeln.js` ergänzen, `rahmen.js` und `rahmen.css` schreiben.** Masse nach 5.2, 5.3, 5.11.
- [ ] **Step 3: Tests grün, Commit** (die Leisten sind noch nirgends eingebaut).

### Task B3: Einbau ins Formular

**Files:** `js/form/index.js`, `js/form/maengel.js`, `css/app.css`, bestehende Tests.

**Interfaces:**
- Consumes: `baueRahmen`, `kopfZeilen`. Produces: `ctx.neuerMangel()` (in `baueMaengel` gesetzt, tut dasselbe wie der Knopf `+ Mangel erfassen` im Abschnitt 06), `versand.schliesseAb()` (wie ein Klick auf `#abschliessen`).

- [ ] **Step 1: Test `redesign-b.cjs` Teile (a) bis (j)** bei 390 × 844 mit Touch (`hasTouch`, `isMobile`), wo nichts anderes steht:
  (a) Im Protokoll fehlt der Kopf der Hülle (`.kopf` nicht sichtbar), auf Fehlerseite (unbekannte ID) ist er da. Der Protokoll-Kopf klebt (nach 1500 px Bildlauf Oberkante 0, Höhe 64, Hintergrund `rgb(16, 16, 17)`), linke Kante 0 und Breite gleich Fensterbreite bei 390 und 820. Zurück-Pfeil: `href="#protokolle"`, `aria-label` «Zu «Meine Protokolle»», 44 × 44. Messe tippen: Titel sofort, Stand und Kunde darunter. Marke «Entwurf» mit weissem Rahmen, nach dem Abschliessen «Abgeschlossen». «Formular leeren» ergibt «Ohne Angaben». Bei 320 px bricht nichts über die Breite, Titel mindestens 80 px, Marke entfällt unter 360 px.
  (b) Abschnitts-Leiste: `01`, «Standdaten», «Abschnitt 1 von 9», neun Segmente, das aktuelle `rgb(80, 54, 137)`, die übrigen `rgb(188, 187, 187)`; Höhe von `.p-chrome` in 04, 05 und 06 gleich. Bildlauf zu jeder Überschrift: Nummer, Titel, Text, Segment, Fuss-Aktion folgen; am Seitenende (auch 820 × 1180 und nach «Alles zuklappen») zeigt sie 09 und «Protokoll abschliessen». In kleinen Schritten über die Grenzen 04/05 und 05/06 scrollen: die Nummer wechselt je Richtung genau einmal. Knopf «Alle Abschnitte anzeigen» öffnet das Blatt mit neun Knöpfen (`aria-current` am aktuellen). Tipp auf «05 Einweisung und übergebene Unterlagen» und «06 Mängelliste»: Blatt zu, Überschrift liegt vollständig unter der Leiste, ein zugeklappter Abschnitt ist aufgeklappt, Leiste und Fuss-Aktion stimmen. «Abbrechen» und Esc schliessen ohne Sprung.
  (c) Fussleiste: Unterkante gleich Fensterunterkante bei Bildlauf 0, in der Mitte, am Ende und bei zugeklappten Abschnitten (kurze Seite) bei 390 × 844 und 820 × 1180. `#speicherstatus` zeigt nach einer Eingabe «Entwurf gespeichert um». In 01 ist nur `#zum-pdf` sichtbar (springt zu «PDF und Versand», fokussiert `#pdf-erstellen`), in 06 nur `#fuss-mangel` (legt einen Mangel an, Fokus im Feld «Ort», `#maengel`-Knopf im Inhalt tut dasselbe), in 09 nur `#fuss-abschliessen` (öffnet die Rückfrage, abgelehnt bleibt es Entwurf). Abgeschlossenes und nur lesbares Protokoll: überall nur `#zum-pdf`, die beiden anderen Knöpfe sind `hidden`. Duplikat-Hinweis (sessionStorage) und `speichereFehler`: Fussleiste höchstens 120 px hoch, rechte Kanten innerhalb des Fensters bei 390 und 320 px, `#speicherfehler` liegt ganz zwischen Unterkante von `.p-chrome` und Fensterunterkante.
  (d) Menü: Symbol im Kopf (44 × 44, `aria-expanded`) öffnet die Fläche direkt unter dem Protokoll-Kopf, auch nach Bildlauf, mit sichtbarem Update-Banner und im Querformat. Inhalt: «Jetzt speichern», «Alles zuklappen» (danach «Alles aufklappen»), vier Ansichten, Version. Jede Aktion schliesst es, `#speicherstatus` zeigt nach «Jetzt speichern» die Uhrzeit. Esc und Tipp auf die Fläche dahinter schliessen es, der Tipp löst darunter nichts aus (Status-Wahl bleibt unverändert). Nur lesbares oder abgeschlossenes Protokoll: kein «Jetzt speichern».
  (e) Sicherer Rand (`Emulation.setSafeAreaInsetsOverride`, oben 47, unten 34, links und rechts 44): Kopf und Fussleiste reichen bis an den Rand, ihr Inhalt bleibt innerhalb; linke Kante von `section.mit-karte` und `.gewerk` mindestens 44, rechte höchstens Breite minus 44.
  (f) Tastatur: Fokus in ein Textfeld bei verkleinerter Fensterhöhe (390 × 520 nach Start mit 390 × 844, Touch) blendet die Fussleiste aus (Oberkante unter dem Fenster), Verlassen holt sie zurück. Radio-Feld, Auswahl und Datum, Maus-Kontext und sichtbarer Speicherfehler blenden nie aus.
  (g) Tabulator und Sprung: Der nächste Fokus liegt ganz zwischen Unterkante von `.p-chrome` und Oberkante der Fussleiste.
  (h) Querformat 844 × 390 (Touch): Kopf, Leiste und Fussleiste kleben nicht (`position: static`), `scroll-padding-top` ist 0, nach `springe('maengel')` liegt die Überschrift höchstens 20 px unter der Oberkante. Hochformat 390 × 480 (Tastatur auf Android) klebt weiter.
  (i) Aufräumen: Zur Liste über den Pfeil: `.kopf` sichtbar, kein `.protokoll-kopf`, `--p-oben-h` leer, `scroll-padding-top` 0. Protokoll B öffnen: ein Kopf, ein «Jetzt speichern», Titel von B. Abschliessen: nach dem Neuladen ein Kopf, Marke «Abgeschlossen». Unterschriftsrückfrage ablehnen (Neuzeichnen), danach scrollen: Leiste folgt weiter. Dasselbe mit `speichereHaengt`.
  (j) Tab-Reihenfolge: Pfeil, Menü, Liste der Abschnitte, Inhalt, Fussleiste.
- [ ] **Step 2: Tests laufen und scheitern.**
- [ ] **Step 3: `index.js` umbauen.** Wurzel besteht aus `oben`, `div.p-inhalt` (`h1`, `.sub`, Sperrvermerk, `unterschriftenHinweis`, `sektionsHost`, `versand.element`, «Formular leeren») und `fuss`. `.kopfleiste` entfällt. `status` und `fehlerBox` wandern in die Fussleiste, `speichern` und `alleZu` ins Menü (`menue`). `ctx.aenderung()`, `leereFormular` und der Abbruchzweig der Unterschriften-Rückfrage rufen `rahmen.aktualisiere()`, jedes `zeichneAlles()` danach `rahmen.beobachte(sektionen)`. `ctx.setzeBearbeitbar` ruft `rahmen.setzeBearbeitbar`. `aufraeumen` ruft als Erstes `rahmen.zerstoere()`. Sektionen bekommen `scroll-margin-top: 10px`. `fokusSichtbar` rechnet mit der Unterkante von `oben` und der Oberkante von `fuss` (nur wenn sichtbar).
- [ ] **Step 4: `app.css`:** `body:has(.protokoll-kopf) .kopf{display:none}`, dort `main{padding:0}` und `body{padding-bottom:0}`.
- [ ] **Step 5: Bestehende Tests nachziehen.** Jede Stelle, die «Alles zuklappen», «Alles aufklappen» oder `#jetzt-speichern` klickt, öffnet vorher das Menü mit einer lokalen Funktion `imMenue(page, name)` im jeweiligen Szenario (`formular.cjs` Zeilen 265 und 266, `formular-robust.cjs` Zeilen 11 und 12, `formular-versand.cjs` Zeilen 94, 230 und 379, `formular-abschliessen-grenzen.cjs` Zeile 125 prüft nur `isDisabled`). Kein gemeinsames Hilfsmodul im Ordner `scenarios` (`run.cjs` lädt jede `.cjs` dort als Szenario). `formular.cjs` Zeilen 66 bis 75 prüft das Menü auf der Startseite und bleibt. `formular-robust.cjs` Zeile 81 misst Tippziele: Auswahl um `a.zurueck`, `.p-menue` und die Knöpfe im Menü erweitern, Messung bei offenem Menü wiederholen. Der Knopf «+ Mangel erfassen» im Inhalt wird mit `page.locator('#maengel').getByRole('button', { name: '+ Mangel erfassen' })` angesprochen (Fussleiste trägt denselben Text).
- [ ] **Step 6: Gesamtlauf der E2E-Tests, Commit.**

### Task B4: Gewerk, Status-Wahl, Marke, Arbeitsfläche

**Files:** `js/form/checkliste.js`, `js/form/index.js` (Klasse `mit-karte`), `css/form.css`, `css/rahmen.css`.

- [ ] **Step 1: Test `redesign-b.cjs` Teile (k) bis (o)** (390 und 800 px):
  (k) Arbeitsfläche: `.formular` ohne Hintergrund und Schatten, Abstand der Karten zum Rand 10 px (ohne sichere Ränder), Abschnitt 01 hat eine weisse Karte (`section.mit-karte > .inhalt`), `.gewerk` weiss ohne Aussenrahmen, `.mangel` weiss ohne Rahmen, `.choice label` und `.sigbox` weiss.
  (l) Gewerk-Kopf: Hintergrund Schwarz, mindestens 54 px, Buchstabe in 44 px breitem lila Feld (20 px), Zähler (`.cnt`) fett 12.8 px weiss.
  (m) «Alle i.O.» und «Alle n.A.» bei 390 px: im geöffneten Gewerk eine Zeile unter dem Kopf (44 hoch), im geschlossenen nicht sichtbar; bei 800 px im Kopf. Der jeweils andere Satz ist `display: none` (je vier gleichnamige Knöpfe wären sonst in der Tab-Reihenfolge). Beide Sätze setzen den Status und aktualisieren den Zähler.
  (n) Position: bei 390 px steht die Status-Wahl unter dem Text, bei 800 px rechts (240 px). Knöpfe mindestens 44 hoch, Abstand 5. Zustände nach 5.7: i.O. `rgb(80, 54, 137)` mit hellem Text, Mangel `rgb(16, 16, 17)`, n.A. Rahmen und Text Schwarz, nicht gewählt Rahmen `rgba(16, 16, 17, 0.5)` und Text `rgb(85, 84, 84)`.
  (o) Position auf «Mangel» ohne erfassten Mangel (Fenster schliessen): Knopf darunter ist lila, 44 hoch, mit Plus-Symbol.
- [ ] **Step 2: Tests scheitern, dann CSS und Checkliste anpassen:** `.gewerk` weiss, Kopf nach 5.7, zwei Sätze «Alle»-Knöpfe (Entscheid 11), `.item` nach 5.7, `.seg` nach 5.7 (gap 5, Höhe 44), `.mangelmarke` als kleine Hauptaktion mit `symbol('plus')`, `section.mit-karte`, weisse `.mangel`, `.choice label`, `.sigbox`. Beschriftungen und Felder (5.8) sind seit Phase A gesetzt.
- [ ] **Step 3: Gesamtlauf, Commit.**

### Task B5: Zusammenführen, Gegenprüfung, Ausrollen

- [ ] `python3 tools/build_sw.py --label 5`, `python3 tools/check_texte.py`, `node --test "tests/unit/*.test.js"`, `node tests/e2e/run.cjs`, `python3 -m pytest tests/py`.
- [ ] README (Absätze zu «Jetzt speichern» und «Alles zuklappen»: jetzt im Menü, Speicherstatus unten), Spec `2026-12-16` Abschnitt 8h Nachtrag, dieser Plan («Stand Phase B»).
- [ ] Sichtvergleich bei 390 × 844 mit den Screens 02 und 04, bei 768 × 1024 und 1180 × 820 (Zwischenstand bis Phase C), Abweichungen benennen.
- [ ] Unabhängige Gegenprüfung (Fable: Geräteverhalten, Barrierefreiheit und Tests, Spezifikation), berechtigte Funde beheben, pushen, Pages abwarten, Dateien byte-gleich vergleichen, Live-Test (offline, keine fremden Anfragen).
- [ ] Testanleitung für Michi: Protokoll am Handy von 01 bis 09 durchgehen, Leiste zeigt den richtigen Abschnitt, Blatt «Alle Abschnitte anzeigen», Fussleiste je Abschnitt, Menü (auch Tipp ins Leere), Feld ganz unten antippen (Tastatur verdeckt nichts), S23 Ultra hoch mit Tastatur, iPad hoch, Querformat. Entscheide 1 bis 12 benennen.

### Review Focus Phase B

1. **Tastatur und klebende Leisten:** iOS legt die Tastatur über die Seite, Android verkleinert den Bildschirm. Erwartet: kein Feld liegt unter einer Leiste, die Fussleiste stört die Eingabe nicht, ein Speicherfehler bleibt sichtbar.
2. **Sicherer Rand und Querformat:** Notch, Home-Indikator, Handy quer (Höhe 390 px). Erwartet: nichts liegt unter dem Rand, die Leisten fressen nicht den halben Bildschirm.
3. **Lange Namen und grosse Schrift:** Messe oder Kunde mit 60 Zeichen, Abschnittstitel mit zwei Zeilen. Erwartet: Kopf einzeilig mit Auslassungspunkten, Leiste behält ihre Höhe, Sprung und Fokus rechnen mit der echten Höhe.
4. **Sperre und zweites Fenster:** abgeschlossenes oder nur lesbares Protokoll. Erwartet: keine bearbeitenden Knöpfe in Menü und Fussleiste, Marke stimmt.
5. **Neuzeichnen und Wechsel:** «Formular leeren», abgebrochene Rückfrage zu den Unterschriften, Wechsel zwischen Protokollen, Ladefehler. Erwartet: Leisten, Menü und Variablen auf `html` bleiben richtig und verschwinden beim Verlassen, der Kopf der Hülle ist auf Fehlerseiten da.

### Stand Phase B (18.12.2026)

Umgesetzt wie im Detailplan, mit diesen Abweichungen und Entscheiden (Entscheide 1 bis 12 oben gelten):

- **Gegenprüfung des Plans** (Fable, vier Blickwinkel, 19 plus 10 Funde, am Zwischenstand gemessen): eingearbeitet wurden das eigene Menü im Protokoll statt `#menu` (Fund: Menü hing an einer nie gesetzten Variable und lag bei Bannern falsch), `scroll-margin` an den Zielen statt `scroll-padding` auf `html` (Fund: Fokus auf Knöpfe der Leisten verschob die Seite), Sichtbarkeit des Hüllenkopfs über `data-ansicht` statt über das fertige Formular (Fund: Kopf blitzte beim Laden auf, ein dort geöffnetes Menü blieb stehen), neue Auswertung nach abgebrochener Rückfrage zu den Unterschriften (Fund: Leiste zeigte danach den falschen Abschnitt), Meldungen des Abschliessens aus der Fussleiste werden in den Blick geholt, `versand.abschliessen()` statt eines Namens, der mit `abschluss.js` kollidiert, Leiste fest 93 px hoch, Tastaturregel eng gefasst, Querformat an `orientation` gebunden, weisse Karten auch für «Weitere Vereinbarungen» und «PDF und Versand».
- **Aktueller Abschnitt:** `aktuellerAbschnitt` (rein, mit Unit-Tests) wertet bei Bildlauf, Grössenänderung und Auf- und Zuklappen aus. Linie = Unterkante der Leisten plus 24 px (grösser als `scroll-margin-top` 10 px). Nach einem Sprung über das Blatt gilt das Ziel, solange nicht gescrollt wird. Seitenende zählt nur bei scrollbarer Seite.
- **Menü des Protokolls** hängt im Protokoll-Kopf (Tabulator folgt ihm), Esc, Tipp daneben und Tabulator aus dem Menü schliessen es, der Fokus geht beim Öffnen auf den ersten Eintrag und kehrt zum Menü-Symbol zurück. Die vier Einträge der Hülle sind Kopien aus `#menu` in einem `nav` «Hauptmenü».
- **Fussleiste:** drei Aktionsknöpfe (`#zum-pdf`, `#fuss-mangel`, `#fuss-abschliessen`), genau einer sichtbar, rechts ausgerichtet. Mit der Uhrzeit («Entwurf gespeichert um …») ist die Leiste rund 65 px hoch. Der Starttext «Der Entwurf wird automatisch auf diesem Gerät gespeichert.» bricht neben dem Knopf um (bis rund 92 px). Lange Hinweise (über 60 Zeichen, etwa nach «Für anderen Kunden») bekommen die ganze Breite, der Knopf steht darunter: 121 px bei 360 und 390 px, 136 px bei 320 px, solange der Hinweis steht (bis zur ersten Eingabe). Der Haken steht nur bei gesichertem Stand.
- **Kleine Bestandsfehler behoben:** Der Umbruch der Abschnittsnummer («0 / 3») und der Legenden-Marke «Mangel» in schmaler Breite (Ursache `overflow-wrap: anywhere`), die doppelte ID `checkliste` (Abschnitt und inneres Element, das innere heisst jetzt `checkliste-gewerke`).
- **Gegenprüfung des gebauten Stands** (Fable, drei Blickwinkel mit Messung im Browser plus Gegenbeweis, 23 Funde, 22 berechtigt, einer widerlegt): behoben wurden das Flackern der Fussleisten-Aktion am Seitenende (Seitenende gilt, bis gescrollt wird), das Flackern an der Grenze 05/06 unter 360 px (Leistenhöhe wird mit allen neun Titeln gemessen und reserviert, Schrift 14 px unter 360 px), der leere Bildschirm bei hängendem Speichern (Aufräumen mit Zeitgrenze), weisser Fokusring auf Schwarz im Gewerk-Kopf, Fussleiste beim Drehen des Tablets, Platz der ausgeblendeten Fussleiste (`display: none`), Fokus im Blatt auf dem aktuellen Abschnitt, Fokus nach dem Abschliessen auf dem Sperrvermerk, Beschriftung von Wahlfeldern im Blick, Haken nur bei gesichertem Stand, erzwungene Farben, Abschnittstitel und eigene Positionen mindestens 44 px hoch, Zeichenabstand und Pfeil im Gewerk-Kopf nach Spec, Marke «Abgeschlossen» schmaler unter 400 px. Widerlegt: Textvergrösserung auf 200 Prozent (die App sperrt die Anpassung der Schriftgrösse, alle Grössen stehen in px).
- **Tests:** `redesign-b.cjs` neu (Teile a bis y, rund 800 Zeilen, 30 Mutationen an Code und CSS wurden von den Tests erkannt), `rahmen.test.js` und `anzeige.test.js` neu, `formular.cjs`, `formular-robust.cjs`, `formular-versand.cjs` öffnen das Menü vor «Alles zuklappen», «Alles aufklappen» und «Jetzt speichern».
- **Nicht prüfbar in der Sandbox** (Testanleitung für Michi): Tastatur auf iOS und Android, `position: sticky` in der installierten iOS-App, Notch und Home-Indikator auf echten Geräten, Verhalten der Fussleiste beim Wechsel der Adressleiste.

## Phase C: Breite Bildschirme

Stand 18.12.2026, Detailplan. Spec: 5.4, 5.6 (ab 900 px), 5.10, 6.1, 9. Referenz: Screens 05 und 06 (`docs/design/ci-redesign/screens/`).

**Ziel:** Ab 900 px steht links eine feste Seitenleiste (240 px, ab 1200 px 280 px) und ersetzt Kopf, Protokoll-Kopf, Abschnitts-Leiste und Fussleiste. «Meine Protokolle» wird eine Tabelle, die Abnahme hat drei Karten nebeneinander, die Unterschriftenfelder sind nach 5.10 gebaut. Unter 900 px bleibt alles wie in Phase B.

**Dateien:** neu `css/seitenleiste.css`, `assets/img/konturen.png` (1200 px breit), `js/aktionsmenue.js`, `tests/e2e/scenarios/redesign-c.cjs`, `tests/e2e/scenarios/redesign-c-nachtrag.cjs`. Geändert `index.html`, `js/app.js`, `js/liste.js`, `js/db.js` (nur `uebersicht()`), `js/schema.js` (nur `APP_TEXTE`), `js/signature.js` (nur Rückruf `onLaden`), `js/form/rahmen.js`, `js/form/index.js`, `js/form/dom.js` (Symbol «mehr»), `js/form/abnahme.js`, `js/form/unterschriften.js`, `css/app.css`, `css/rahmen.css`, `css/form.css`, `tests/py/test_assets.py`, bestehende Tests mit h1-Zählung (`redesign-a.cjs`, `offline.cjs`, `formular-fotos.cjs`), `liste.cjs` und `db.cjs`.

### Entscheide und Annahmen (in der Phasenabgabe an Michi nennen)

1. **Seitenleiste fest** (`position: fixed`), Inhalt rechts daneben (`margin-left`). Breiten 240 und 280 px. Inhalt höchstens 880 px (900 bis 1199) und 1100 px (ab 1200), linksbündig mit Innenabstand 30 bzw. 40 px (wie in den Screens). Zwischen 900 und 1199 px ist die Leiste 240 px breit, die Einträge haben 20 px Innenabstand (Spec 5.4), ab 1200 px 30 px.
2. **Hülle:** `index.html` bekommt `div.seitenleiste` um Kopf und `#menu` und `div.spalte` um Hinweise und `main`. Unter 900 px sind beide `display: contents`, die Hülle verhält sich wie in Phase A und B. Alle IDs und Klassen bleiben. Die Einträge von `#menu` stehen ab 900 px dauernd sichtbar (Knopf «Menü» entfällt), der Eintrag der aktuellen Ansicht trägt `aria-current="page"`.
3. **Titel ab 900 px:** Die Überschrift steht gross (40 px) in der Inhaltsspalte, nicht im Kopf. `app.js` setzt dafür ein zweites `h1` (`h1.seitentitel`, nur ab 900 px sichtbar), `#kopfTitel` im Kopf ist ab 900 px weg. Je Breite ist genau ein `h1` sichtbar. In der Liste steht darunter `TEXTE.untertitel` (Screen 06).
4. **Protokoll ab 900 px:** Die Seitenleiste des Protokolls baut `rahmen.js` (Logo, Link «Zu «Meine Protokolle»», Titel, Stand, Marke, die neun Abschnitte, dazu der Eintrag «PDF und Versand» für «Zum PDF», «Jetzt speichern», «Alles zuklappen», unten der Speicherstatus). Der Link, der Eintrag «PDF und Versand» und die zwei Knöpfe stehen nicht im Screen, ohne sie gäbe es ab 900 px keinen Weg zurück, zum PDF und zum Speichern. Speicherstatus, Speicherfehler, «Jetzt speichern» und «Alles zuklappen» sind je ein Element und wandern beim Wechsel der Breite zwischen Seitenleiste und Fussleiste bzw. Menü.
5. **Abschliessen ab 900 px** in der Titelzeile von Abschnitt 09 (`#abschliessen-titel`), davor die Prüfhinweise in 12.8 px (Screen 05). Der Knopf im Block «PDF und Versand» bleibt.
6. **Liste als Tabelle, wenn sie ganz sichtbar ist** (Raster, die Karten bleiben dieselben Elemente, die Gruppentitel «Entwürfe» und «Abgeschlossen» entfallen in der Tabelle, die Reihenfolge bleibt). Die Tabelle braucht 910 px Breite der Liste selbst (Container Query), das sind neben der Seitenleiste 1270 px Fensterbreite. Darunter bleiben es Karten. Das Aktionsmenü (Entscheid 2 der Gesamtliste) ist aus Phase E hierher vorgezogen: «Öffnen» und ein Menü «Weitere Aktionen» (Duplizieren, Für anderen Kunden, Als Datei sichern, Löschen) je Zeile, auch auf den Karten am Handy.
7. **Zweite Zeile «BERNEXPO Bern, Halle 5»** aus `gelaende` und `halle` (`uebersicht()` liefert beide Felder). «Halle» ist die Feldbeschriftung `FELDER.halle.label`.
8. **Neue Texte** (Spec 8.1, Freigabe durch Michi): «Hier unterschreiben» und die Tabellenköpfe «Stand», «Kunde», «Status», «Zuletzt», «Mängel», «Fotos», «Aktionen». Der erste Kopf ist die Feldbeschriftung «Messe / Veranstaltung».
9. **Namen, Ort, Datum in einer Zeile** (1.6 / 0.7 / 1.15) nur, wenn das Unterschriftenfeld mindestens 560 px breit ist (Container Query), sonst Name über Ort und Datum (1 : 1.3). Das Datumsfeld braucht mit dem Löschknopf rund 165 px, bei 380 oder 440 px war es abgeschnitten (Fund der Gegenprüfung). Zwischen 900 und 1019 px stehen die beiden Felder untereinander, damit sie breit genug sind.
10. **Abschnitte bleiben aufklappbar** (Pfeil im Titel), auch ab 900 px.

### Task C1: Hülle mit Seitenleiste, Titel, Bild

**Files:** `index.html`, `js/app.js`, `css/seitenleiste.css`, `assets/img/konturen.png`, `tests/py/test_assets.py`, `tests/e2e/scenarios/redesign-a.cjs` (h1 zählt nur sichtbare).

- [ ] **Step 1: Test `redesign-c.cjs` Teil (a)** (Fenster ohne Touch): bei 900, 1024, 1180 und 1440 px: `.seitenleiste` hat Breite 240 (900 bis 1199) bzw. 280, Höhe gleich Fensterhöhe, bleibt nach Bildlauf oben, Hintergrund Schwarz, Logo 150 bzw. 170 px breit; vier Einträge in `#menu` sichtbar, je mindestens 48 hoch, der aktuelle (`aria-current="page"`, Fläche Lila) wechselt mit der Ansicht (`#start`, `#protokolle`, `#vorlage`); `#menuKnopf` und `#kopfTitel` unsichtbar, `h1.seitentitel` sichtbar mit 40 px; Kreis (Durchmesser 460) und Kontur (900 px breit) vorhanden, Kontur-Bild geladen; Inhalt beginnt rechts der Leiste, kein waagrechtes Scrollen. Bei 899 und 390 px: wie Phase A (`#kopfTitel` sichtbar, `h1.seitentitel` unsichtbar, `#menuKnopf` sichtbar, Menü klappt auf), Bogen sichtbar. Genau ein `h1` sichtbar je Breite.
- [ ] **Step 2: Test läuft und scheitert.**
- [ ] **Step 3: Umsetzen.** `konturen.png` mit Pillow auf 1200 px Breite (Seitenverhältnis bleibt, PNG optimiert, unter 100 KB), `test_assets.py` prüft Format und Grösse. `index.html`: Wrapper, Deko (`span.deko-kreis`, `img.kontur` mit `alt=""`, `aria-hidden`, `loading="lazy"`). `app.js` `route()`: `h1.seitentitel` (und Untertitel für `protokolle`) als erstes Kind von `#app`, `aria-current` im Menü. `seitenleiste.css`: Breiten, Einträge, Deko, Inhaltsspalte, `h1` 40 px, Haupt-Innenabstand.
- [ ] **Step 4: Gesamtlauf, Commit.**

### Task C2: Seitenleiste im Protokoll, Abschliessen in der Titelzeile

**Files:** `js/form/rahmen.js`, `js/form/index.js`, `css/rahmen.css`, `css/seitenleiste.css`.

**Interfaces:** `baueRahmen` liefert zusätzlich `seitenleiste` (Element `aside.p-seitenleiste`, wird in die Wurzel gesetzt, vor `oben`). `index.js` setzt `h2`-Geschwister `div.titel-aktion` in Abschnitt 09 (`#abschliessen-titel`, `#titel-hinweise`).

- [ ] **Step 1: Test `redesign-c.cjs` Teil (b)** bei 1180 × 820 (ohne Touch) und beim Wechsel auf 820: `.protokoll-kopf`, `.abschnitts-leiste`, `.fussleiste` nicht sichtbar; `.p-seitenleiste` links 240 breit, enthält Logo, Link (`href="#protokolle"`), Titel und Stand, Marke, neun Abschnitts-Knöpfe, «PDF und Versand», `#jetzt-speichern`, «Alles zuklappen», `#speicherstatus`. Der aktuelle Abschnitt folgt dem Bildlauf (`aria-current`, Fläche Lila, Schrift fett), ein Tipp springt hin und klappt auf, die Überschrift liegt im Blick. `#speicherstatus` und `#speicherfehler` stehen ab 900 px in der Seitenleiste, bei 820 px in `.fussleiste` (je genau einmal im Dokument), `#jetzt-speichern` ab 900 px in der Seitenleiste, darunter im Menü. Abschnitt 09: `#abschliessen-titel` ab 900 px sichtbar, nach Unterschrift der Hinweis «Die Unterschrift des Kunden fehlt.» davor, Tipp öffnet die Rückfrage; unter 900 px unsichtbar; abgeschlossen und nur lesbar: nicht vorhanden. Inhalt links 240 + 30, Breite höchstens 880 (und 1100 ab 1200). Die Zeichen der Marke und des Titels folgen der Eingabe.
- [ ] **Step 2: Test scheitert, dann umsetzen.**
- [ ] **Step 3: Gesamtlauf, Commit.**

### Task C3: Liste als Tabelle

**Files:** `js/db.js`, `js/liste.js`, `js/schema.js`, `css/form.css`, `tests/e2e/scenarios/liste.cjs` (nur wenn nötig), `tests/unit/` (Test für `uebersicht()` in `db.cjs`).

- [ ] **Step 1: Tests:** `db.cjs`: `uebersicht()` enthält `gelaende` und `halle`. `redesign-c.cjs` Teil (c) bei 1280 × 900: Tabellenkopf mit den acht Beschriftungen in der Beschriftungs-Schrift und 2 px Schwarz darunter, Zeilen mit 1 px `--linie`, Spaltenanteile Messe, Stand, Kunde, Status, Zuletzt, Mängel, Fotos, Aktionen im Verhältnis der Spec (Abweichung höchstens 4 Punkte, Aktionen darf breiter sein), Zahlen rechtsbündig, Marke in der Statusspalte, Datum und Uhrzeit untereinander, zweite Zeile «BERNEXPO Bern, Halle 5»; Gruppentitel unsichtbar; Karten unter 900 px unverändert (Zeilen und Texte wie Phase A, auch `Mängel: 3, Fotos: 4` als Text der Karte).
- [ ] **Step 2: Umsetzen:** Karten-Markup zerlegt in Zellen (Stand-Vorsatz, Komma, Datum und Zeit, Zahlen und Etiketten als eigene `span`), `display: contents` für Gruppe und Kartenkopf, Raster auf `.protokollliste`, Kopfzeile `div.liste-kopfzeile` (`aria-hidden`), Text der Karte unter 900 px unverändert.
- [ ] **Step 3: Gesamtlauf, Commit.**

### Task C4: Abnahme und Unterschriften (5.10)

**Files:** `js/form/abnahme.js`, `js/form/unterschriften.js`, `js/schema.js`, `css/form.css`.

- [ ] **Step 1: Tests `redesign-c.cjs` Teile (d) und (e):** Abnahme: ab 900 px drei Spalten mit Abstand 20 und Text 14 / 1.5, darunter untereinander mit Abstand 10 und Text 16 / 1.4; Karte weiss mit 2 px weissem Rand, gewählte Karte 2 px Lila, Titel Reem Kufi 15 / 1.25 in Grossbuchstaben (gewählt Lila), Auswahlpunkt 24 px oben rechts, «Neuer Übergabetermin:» fett über dem Feld in der dritten Karte, alle drei Texte vollständig sichtbar (kein Abschneiden). Unterschriften: ab 720 px nebeneinander, darunter untereinander; Titel Lila 16 px, «Unterschrift löschen» als Text-Knopf rechts in der Titelzeile (44 hoch), Zeichenfläche 150 hoch mit Rahmen 1 px gestrichelt Lila (leer 2 px) und dem Hinweis «Hier unterschreiben» in `--text-2`, der beim ersten Strich verschwindet und nach «Unterschrift löschen» zurückkommt, mit vorhandener Unterschrift nicht erscheint; Name, Ort, Datum in einer Zeile 1.75 / 0.7 / 1.05, wenn das Feld mindestens 380 px breit ist, sonst Name über Ort und Datum. Die Zeichenfläche scrollt beim Zeichnen die Seite nicht (bestehende Tests in `signatur.cjs` laufen weiter).
- [ ] **Step 2: Umsetzen.** `unterschriften.js`: Aufbau Titelzeile, Zeichenfläche mit Hinweis (`pad.istLeer()` nach `load`, bei `pointerdown` und `onChange`), Felderzeile. `abnahme.js`: Karten-Markup für Spalten und Auswahlpunkt (Etikett «Neuer Übergabetermin:» in eigenem `span`, Text unverändert). Neuer Text `APP_TEXTE.sigHinweis`.
- [ ] **Step 3: Gesamtlauf, Commit.**

### Task C5: Zusammenführen, Gegenprüfung, Ausrollen

- [ ] `python3 tools/build_sw.py --label 5`, `check_texte.py`, Unit, E2E, pytest; README (Abschnitt Bedienung: ab 900 px Seitenleiste), Plan «Stand Phase C», Spec 2026-12-16 Nachtrag.
- [ ] Sichtvergleich bei 1180 × 820 (Screen 05) und 1440 × 900 (Screen 06), bei 900, 1024, 1366 und mit 390/820 (kein Rückschritt). Abweichungen benennen.
- [ ] Mutationsprüfung der neuen Tests, unabhängige Gegenprüfung (Fable, Blickwinkel Geräteverhalten und Tests, Barrierefreiheit, Spezifikation), berechtigte Funde beheben, pushen, Live-Test (offline, byte-gleich, keine fremden Anfragen).
- [ ] Testanleitung für Michi: iPad quer und hoch, Laptop in Chrome oder Edge (Fenster verkleinern und vergrössern: Wechsel bei 900 px), Sprung über die Seitenleiste, Liste als Tabelle, Abnahme dreispaltig, Unterschrift mit Finger und Stift, Abschliessen aus der Titelzeile.

### Review Focus Phase C

1. **Wechsel der Breite bei offenem Protokoll** (Drehen des iPad, Fenster ziehen): Speicherstatus, Speicherfehler und die zwei Knöpfe wandern ohne Verlust; Menü und Blatt offen beim Wechsel; Fokus bleibt sinnvoll.
2. **Zwischengrössen** 900 bis 1199 px: Leiste 240 px, Tabelle und Abnahme ohne Überlauf, Unterschriftenfelder nicht zu schmal.
3. **Feste Seitenleiste bei kleiner Höhe** (Fenster 900 × 500): Einträge scrollen in der Leiste, nichts liegt unter dem Rand.
4. **Tabelle mit langen Namen und leeren Feldern:** kein Überlauf, leere Zellen bleiben ausgerichtet, ohne Ort und Halle entfällt die zweite Zeile.
5. **Unterschrift:** Hinweis und Zeichnen (Finger, Stift, Maus), kein Verlust der Unterschrift beim Wechsel der Breite, Schreibschutz im abgeschlossenen Protokoll.

### Stand Phase C (18.12.2026)

Gebaut wie im Detailplan, mit diesen Abweichungen und Entscheiden:

- **Aktionsmenü** aus Phase E in Phase C vorgezogen (`js/aktionsmenue.js`): fünf Knöpfe je Zeile hätten die Tabelle auf 285 px hohe Zeilen gebracht. Das Menü hängt an `body`, ist fest positioniert (weder Kasten noch Karte schneiden es ab), Pfeile, Pos1, Ende, Esc und Tabulator, der Fokus bleibt am Knopf der Karte.
- **Tabelle erst ab 910 px Breite der Liste** (Fenster 1270 px, Container Query statt Fensterbreite). Die Gegenprüfung hat gemessen, dass acht Spalten in 600 bis 880 px nicht passen: «Öffnen» lag ausserhalb des Kastens. Mindestbreiten richten sich nach den Kopfzellen und der Marke «Abgeschlossen». Darunter Karten, bei denen «Öffnen» immer sichtbar ist. Etiketten der Zellen («Geändert am», «Stand», «Mängel:») sind in der Tabelle nur optisch weg (Screenreader hören sie).
- **Seitenleiste:** Einträge 44 px hoch (Touch) bzw. 40 px (feiner Zeiger), damit zehn Einträge, Aktionen und Status in 768 px passen. Dazu Link «Zu «Meine Protokolle»», Eintrag «PDF und Versand», «Jetzt speichern», «Alles zuklappen» (Entscheid 4). Speicherstatus und Speicherfehler stehen unten fest ausserhalb des Rollbereichs, mit dunkler Schrift auf hellem Grund. Knöpfe der Leiste sind deckend schwarz, damit die Kontur nie durch einen Knopf läuft. Sicherer Rand links und rechts (`env(safe-area-inset-*)`) ist beachtet.
- **Zwei `h1` im Dokument** (`#kopfTitel` unter 900 px, `h1.seitentitel` ab 900 px), je Breite ist eines sichtbar, die Tests verwenden `h1:visible`.
- **Unterschriften:** Name über Ort und Datum, einzeilig nur ab 560 px (Entscheid 9). Zwischen 900 und 1019 px stehen die Felder und die drei Wahlkarten der Abnahme untereinander. Hinweis «Hier unterschreiben» auch nach der Rückfrage zu den Unterschriften wieder da, nie in abgeschlossenen oder nur lesbaren Protokollen. Zeichenfläche hat `role="img"`.
- **Abschnitt 09:** Unter 1180 px stehen Prüfhinweise und «Protokoll abschliessen» in einer eigenen Zeile unter dem Titel (neben dem Titel zerbrach er bei 900 bis 1060 px zu einer senkrechten Buchstabenreihe).
- **Fokus beim Wechsel der Breite:** Ein Knopf, der mit der Leiste umzieht, behält den Fokus, sonst geht er an den aktuellen Eintrag der Seitenleiste bzw. den Titel des Abschnitts. Ein offenes Blatt «Alle Abschnitte» wird beim Verbreitern geschlossen (es blieb unsichtbar offen und blockierte die Seite).
- **Gegenprüfung des gebauten Stands** (Fable, drei Blickwinkel mit Messung im Browser plus Gegenbeweis, 33 Funde, alle berechtigt, viele doppelt): behoben wurden der unlesbare Speicherfehler in der Seitenleiste (helle Schrift auf hellem Grund, bei kleiner Höhe ausserhalb des Fensters), das Blatt beim Drehen, die Titelzeile 09, Tabelle und «Öffnen», Datumsfeld, Marke «Abgeschlossen» (umbrach mitten im Wort), sichere Ränder, Fokus im Aktionsmenü (Tabulator sprang an den Seitenanfang), Fokusrahmen der Wahlkarten, Kopfzellen für Screenreader, «Duplizieren» eines gelöschten Protokolls (englische Rohmeldung), Abstand 30 px zwischen Aktionszeile und Tabelle, Einrückung der Seitenleiste ab 1200 px, Schatten des Aktionsmenüs weggelassen (der 2-px-Rahmen trägt es). Nicht eingebaut, Vorschlag an Michi: Sprunglink «Zum Inhalt» (neuer Text) und eine Ansage der Prüfhinweise (`aria-live`), siehe Testanleitung.
- **Tests:** `redesign-c.cjs` (Teile a bis e, Mutationsprüfung 23 von 23 erkannt), `redesign-c-nachtrag.cjs` neu (Fenstergrössen von 900 × 500 bis 1920, Drehen mit offenem Blatt, Fokus, Tastatur im Aktionsmenü, sicherer Rand per Emulation, Kontrast des Speicherfehlers, Accessibility-Baum der Zeilen).
- **Nicht prüfbar in der Sandbox** (Testanleitung für Michi): Drehen auf dem iPad (Seitenleiste erscheint und verschwindet), Apple Pencil und Finger auf dem Unterschriftenfeld, Datumsfeld in iOS Safari (eigene Darstellung), Notch bei grossen iPhones quer, Fensterbreite in Edge auf dem Laptop (Bildlaufleiste verbraucht rund 15 px, die Tabelle erscheint dann erst ab etwa 1285 px).

## Phase D: Mangel erfassen

Stand 19.12.2026, Detailplan. Spec: 5.8, 5.9, 6.3. Referenz: Screen 03 (`docs/design/ci-redesign/screens/03-handy-mangel-erfassen.html`).

**Ziel:** Das Fenster «Mangel erfassen» (`dialog.mangel-dialog`, `js/form/mangel-dialog.js`) wird unter 600 px ein Blatt, das am unteren Rand verankert ist, ab 600 px bleibt es mittig. Die Priorität wählt man mit drei Kacheln, darunter steht die Erklärung der gewählten Priorität. Die zwei Knöpfe stehen am Handy untereinander. Das Blatt bleibt bei offener Tastatur bedienbar. Daten, Abläufe und Texte bleiben, das PDF ist unverändert.

**Dateien:** geändert `js/form/mangel-dialog.js`, `js/form/dom.js` (Symbole «schliessen» und «kamera»), `css/form.css`, `tests/e2e/scenarios/mangel-dialog.cjs` (nur wo sich die Bedienung ändert), `tests/e2e/scenarios/redesign-b.cjs` (nur falls ein Selektor bricht), `README.md`. Neu `tests/e2e/scenarios/redesign-d.cjs`. Keine neuen Texte.

### Entscheide und Annahmen (in der Phasenabgabe an Michi nennen)

1. **Echte Radio-Knöpfe in den Kacheln** (Label mit verstecktem `input[type=radio]`, gewählt: Klasse `gewaehlt`, vom Skript beim Wechsel gesetzt; der Fokusrahmen kommt aus `:has(input:focus-visible)`). Der Screen zeigt `aria-pressed`-Knöpfe, Radio-Knöpfe sind für Screenreader und Tastatur (Pfeiltasten in der Gruppe) besser und lassen die bestehenden Tests (`input[name="dlg_prio"]`) unverändert. Fokus: 2 px Lila um die Kachel.
2. **Erklärung unter den Kacheln** aus `PRIORITAETEN` (12.8 px, `--text-2`). Ohne Wahl leer, die Höhe von zwei Zeilen bleibt reserviert, damit nichts springt (die Erklärung zu Priorität 3 braucht am Handy zwei). Jeder Radio-Knopf hat als Namen «Ziffer, Text der Priorität» (`aria-label`, bestehender Wortlaut aus `PRIORITAETEN`, sichtbar bleibt nur die Ziffer, sie ist `aria-hidden`). Der Absatz hat keine Live-Region, sonst würde die Erklärung doppelt angesagt.
3. **Schliessen-Symbol** statt Text-Knopf «Abbrechen» (`#dlg-abbrechen` bleibt, `aria-label` «Abbrechen», 44 × 44, Rahmen 2 px). Neues Symbol «schliessen», dazu «kamera» für «Mit Foto übernehmen» (Spec 5.9).
4. **Aufbau:** `form` > `div.dialog-inhalt` (rollt, Innenabstand 20 / 20 / 15, Abstand 12) und `div.knopfzeile` (fest am unteren Rand des Blatts, nicht mehr `position: sticky`, so verschwindet sie nie). Der Titel ist schwarz, Reem Kufi 24 (heute Lila 21), wie im Screen.
5. **Frist und Verantwortlich** untereinander unter 600 px (Spec 5.8 erlaubt zweispaltig, der Screen zeigt es so, aber 11 von 15 Einträgen der Auswahl mit Mobilnummer passen nicht in die halbe Breite), ab 600 px nebeneinander. Die Hinweisbox gilt auch unter 600 px (heute ausgeblendet), bei grosser Tastatur (ab 100 px Unterschied) wird sie ausgeblendet.
6. **Tastatur:** Der Viewport-Meta hat `interactive-widget=resizes-content` (Android Chrome verkleinert das Fenster, ein unten verankertes Blatt steigt mit). iOS Safari verkleinert nur das sichtbare Fenster (`visualViewport`). Das Blatt liest deshalb `visualViewport` (Grösse und Versatz) und hält seinen Unterrand und seine Höchsthöhe darin (`--sicht-unten`, `--sicht-hoehe`, Klasse `tastatur` ab 20 px Unterschied, `tastatur-gross` ab 100 px), in beiden Breiten und auch beim Zoomen. Das Feld mit Fokus wird bei jeder Änderung der Höhe nachgerollt (auch bei `resize` des Fensters). Ohne `visualViewport` gilt `max-height: 92dvh`. Das lässt sich nur auf dem Gerät ganz prüfen (Testanleitung).
7. **Einblenden von unten** 180 ms `ease-out` nur unter 600 px und nur ohne `prefers-reduced-motion: reduce`. Kein Ausblenden mit Bewegung.
8. **Sicherer Rand:** Nur das Blatt unter 600 px sitzt an der Fensterkante: dort hat der Knopfbereich unten `env(safe-area-inset-bottom)` (nicht über der Tastatur), seitlich gilt `env(safe-area-inset-left/right)` im Innenabstand. Das mittige Fenster ab 600 px hat feste 20 px.
9. **Fokus beim Öffnen** bleibt im ersten Feld («Ort am Stand», bestehende Regel und Test). Am Handy öffnet das die Tastatur sofort, das Blatt passt sich an (Entscheid 6).
10. **Nicht in dieser Phase:** Priorität in den Karten der Mängelliste (Radio-Knöpfe, Legende bleibt), Lesekarten (Phase E, Entscheid 1).

### Task D1: Blatt, Kacheln, Knöpfe

**Files:** `js/form/mangel-dialog.js`, `js/form/dom.js`, `css/form.css`.

- [ ] **Step 1: Test `redesign-d.cjs` Teil (a)** bei 390 × 844 (Touch): Blatt reicht links und rechts bis an den Rand, Unterkante gleich Fensterunterkante, oben 2 px Schwarz, sonst kein Rand, Fläche Weiss; Titel Reem Kufi 24 in Grossbuchstaben, schwarz, rechts ein Knopf 44 × 44 mit Rahmen 2 px, `aria-label` «Abbrechen», `#dlg-abbrechen`; «Gewerk:» und «Position:» mit fettem Etikett; Felder mit Beschriftung 12.8 px; Beschreibung mindestens 64 hoch; Frist und Verantwortlich in einer Zeile; Hinweisbox sichtbar (Fläche `--beige-hell`, 12.8 px, ohne Seitenrand); Knopfbereich mit 1 px `--linie` oben, die zwei Knöpfe untereinander, je mindestens 50 hoch, Abstand 10, der zweite mit Kamera-Symbol; bei 390 × 500 rollt der Inhalt, der Knopfbereich bleibt sichtbar. Ab 600 px (700 × 900): mittig, Breite `min(94vw, 560px)`, Knöpfe nebeneinander, keine Verankerung am Rand.
- [ ] **Step 2: Umsetzen** nach den Entscheiden 3 bis 5, 7 und 8.
- [ ] **Step 3: Gesamtlauf, Commit.**

### Task D2: Prioritäts-Kacheln

**Files:** `js/form/mangel-dialog.js`, `css/form.css`.

- [ ] **Step 1: Test `redesign-d.cjs` Teil (b):** drei Kacheln nebeneinander mit Abstand 5, Höhe 44, Ziffer Reem Kufi 20; ohne Wahl keine gewählt und die Erklärung leer; Wahl per Tipp, per Tastatur (Pfeiltasten) und über die Ziffer: gewählte Kachel Fläche `--schwarz`, Schrift `--weiss`, die anderen ohne Fläche; Erklärung gleich dem Text aus `PRIORITAETEN` (alle drei Fälle); die Wahl landet im Mangel (`prio`) wie bisher; Fokusrahmen 2 px Lila um die Kachel; der Name des Radio-Knopfs enthält Ziffer und Text der Priorität.
- [ ] **Step 2: Umsetzen** nach den Entscheiden 1 und 2.
- [ ] **Step 3: Gesamtlauf, Commit.**

### Task D3: Tastatur und Bewegung

**Files:** `js/form/mangel-dialog.js`, `css/form.css`.

- [ ] **Step 1: Test `redesign-d.cjs` Teil (c):** Mit einem nachgebildeten `visualViewport` (Höhe 500 bei Fenster 844, später Versatz) liegt das Blatt ganz im sichtbaren Bereich, der Knopfbereich steht über der Tastatur, die Hinweisbox ist weg, der Inhalt rollt; ohne Tastatur wieder wie vorher; beim Schliessen werden die Beobachter gelöst (keine Meldungen nach dem Schliessen). Fensterverkleinerung (Android) ebenso. Bewegung: unter 600 px hat das Blatt beim Öffnen eine Animation von 180 ms, mit `prefers-reduced-motion: reduce` keine. Drehen auf Querformat: Blatt höchstens 92 Prozent der Höhe, Knöpfe sichtbar.
- [ ] **Step 2: Umsetzen** nach den Entscheiden 6 und 7.
- [ ] **Step 3: Gesamtlauf, Commit.**

### Task D4: Zusammenführen, Gegenprüfung, Ausrollen

- [ ] `python3 tools/build_sw.py --label 5`, `check_texte.py`, Unit, E2E, pytest. README (Abschnitt zum Mangel erfassen), Plan «Stand Phase D», Spec 2026-12-16 Nachtrag.
- [ ] Sichtvergleich bei 390 × 844 mit Screen 03 (Blatt, Kacheln, Knöpfe), bei 360 × 640, 700 × 900, 1180 × 820 und Querformat 844 × 390, Abweichungen benennen.
- [ ] Mutationsprüfung der neuen Tests, unabhängige Gegenprüfung (Fable: Geräteverhalten und Tastatur, Barrierefreiheit und Tests, Spezifikation und Optik), berechtigte Funde beheben, pushen, Live-Test (offline, byte-gleich, keine fremden Anfragen).
- [ ] Testanleitung für Michi: am Handy aus der Checkliste drei Mängel erfassen, einen mit Foto. Blatt bei offener Tastatur bedienbar (S23 Ultra und iPhone), Drehen mit offenem Blatt, Prioritäts-Kacheln, Schliessen-Symbol und Esc.

### Review Focus Phase D

1. **Tastatur auf iOS und Android:** Kein Feld und kein Knopf liegt unter der Tastatur, die Knöpfe bleiben erreichbar, das Blatt springt nicht.
2. **Drehen und Fenstergrösse bei offenem Blatt:** Wechsel unter und über 600 px, Querformat (Höhe 390 px), geteilter Bildschirm.
3. **Datenverlust:** Eingaben im Blatt bleiben bei Drehen und Tastatur erhalten, «Abbrechen», Esc und das Schliessen-Symbol legen nichts an, «Mangel übernehmen» genau einmal.
4. **Barrierefreiheit:** Radiogruppe mit Pfeiltasten, Namen der Kacheln, Ansage der Erklärung, Fokus beim Öffnen und nach dem Schliessen, Fokus bleibt im Blatt (modal).
5. **Rückfrage zu den Unterschriften** (`aenderung()` liefert `false`): Blatt schliesst, nichts wird angelegt (bestehender Test).

### Stand Phase D (19.12.2026)

Gebaut wie im Detailplan, mit diesen Abweichungen und Entscheiden:

- **Aufbau:** `form` > `div.dialog-inhalt` (rollt) und `div.knopfzeile` (fest unten). Titel schwarz, Reem Kufi 24 (heute war er Lila 21). Beschreibung zwei Zeilen hoch (vorher drei). Das Schliessen-Symbol hat den Namen «Abbrechen», `#dlg-abbrechen` bleibt.
- **Bewegung nur beim Öffnen:** Klasse `neu` (400 ms Rückfall), sonst würde das Blatt beim Drehen über 600 px erneut einfahren.
- **Modus für niedrige Fenster** (Höhe bis 480 px, z. B. Handy quer): Titel 20 px, engere Abstände, unter 600 px Breite stehen die Knöpfe nebeneinander.
- **Gegenprüfung des gebauten Stands** (Fable, drei Blickwinkel mit Messung im Browser plus Gegenbeweis, 21 Funde, 20 berechtigt, einer widerlegt): behoben wurden der Doppeltipp (der zweite Tipp traf die Checkliste unter dem Blatt: andere Position wurde «Mangel», ein zweites Blatt öffnete sich; jetzt sperrt `erledigt` die Aktion und ein Klick-Schild verschluckt 400 ms lang jeden Klick nach dem Schliessen), das Nachrollen des Felds bei jeder Höhe der Tastatur, leichter Zoom bei offener Tastatur (das Blatt fiel hinter die Tastatur), Leiste über der Tastatur unter 100 px, sicherer Rand nur am Blatt an der Fensterkante, offenes Blatt beim Verlassen des Protokolls, Handy quer mit Tastatur (Knöpfe ragten aus dem Blatt), langes Wort in der Position (Inhalt rollte seitwärts), Fokus nach «Mangel übernehmen» über den Knopf unter der Position (fiel auf body), doppelte Ansage der Erklärung, Reserve von zwei statt einer Zeile unter den Kacheln, Verantwortlich (Namen mit Mobilnummer waren in der halben Breite abgeschnitten, jetzt untereinander unter 600 px). Widerlegt: Rückfall für `:has()` (das Blatt gibt es nur mit `<dialog>`, das kam mit derselben Safari-Version). Testlücken geschlossen (alle drei Texte aus dem Schema, Schrift und Höhen der Felder, Name des Dialogs, erzwungene Farben, `scroll` des sichtbaren Bereichs, Tab-Reihenfolge, sicherer Rand).
- **Abweichungen vom Screen 03** (gemessen, vertretbar): Beschriftungen haben Zeilenhöhe 1.4 statt 1.2 (gilt app-weit, Blatt 9.5 px höher), Frist und Verantwortlich untereinander am Handy (siehe Entscheid 5), Reserve für zwei Zeilen Erklärung.
- **Nicht prüfbar in der Sandbox** (Testanleitung für Michi): echte Tastatur auf iPhone und S23 Ultra (Blatt bleibt bedienbar, Feld im Blick, Knöpfe über der Tastatur), Verhalten beim Drehen mit offenem Blatt, Doppeltipp auf dem Gerät, Kamera nach «Mit Foto übernehmen».

## Phase E: Mängelliste als Lesekarten

Stand 19.12.2026, Detailplan, nach der Planprüfung (Fable, drei Blickwinkel plus Gegenbeweis, 32 Funde, alle berechtigt, Verbesserungen eingearbeitet). Entscheid 1 der Spec ist gefallen: **Ja, volle Lesekarten wie Screen 04** (Michi, 19.12.2026). Spec: 5.11 (Mängelkarte), 5.9 (Blatt), 7 Nr. 6. Referenz: Screen 04 (`docs/design/ci-redesign/screens/04-handy-maengelliste.html`). Das Aktionsmenü in der Liste (Entscheid 2) ist schon in Phase C gebaut.

**Ziel:** Die Karten der Mängelliste (Abschnitt 06) zeigen nur noch den Inhalt. Bearbeitet wird in einem Blatt (dem Blatt «Mangel erfassen» aus Phase D, jetzt auch zum Bearbeiten). «+ Mangel erfassen» in der Liste und in der Fussleiste öffnet ebenfalls das Blatt. Die Fotos stehen dreispaltig als Kacheln (4:3), Bildunterschrift und «Foto entfernen» liegen in einem Foto-Blatt. Daten, PDF, Dateiformat und Abläufe (Autosave, Unterschriften-Regel, Sperre) bleiben, die Beschriftungen sind unverändert.

**Zwei Auslieferungen** (Aufwand rund das Dreifache von Phase D, Empfehlung der Planprüfung, passt zur Regel «eine Phase nach der anderen»):
- **Auslieferung 1 «Lesekarte und Blatt»:** Helfer für die Tests, Grundlage `blatt.js`, Lesekarte, Blatt in drei Modi, «Entfernen» im Blatt, «+ Mangel erfassen» über das Blatt. Der Foto-Block bleibt in der Karte unverändert (Knöpfe «Foto aufnehmen» und «Foto wählen», Liste mit Bildunterschrift und «Foto entfernen»).
- **Auslieferung 2 «Foto-Kacheln»:** Kacheln, Foto-Blatt, Schreibschutz der Fotos. Jede Auslieferung endet mit Gegenprüfung, Push und Testanleitung, Michi testet vor der nächsten.

**Dateien (Auslieferung 1):** neu `js/form/blatt.js`, `tests/e2e/lib/maengel.cjs`, `tests/e2e/scenarios/redesign-e.cjs`. Geändert `js/form/mangel-dialog.js`, `js/form/maengel.js`, `js/form/anzeige`-Funktionen in `js/anzeige.js` (`gewerkName`, auch für das PDF), `js/form/dom.js` (Symbol «stift»), `js/form/index.js`, `js/form/checkliste.js` (Aufruf), `js/protokoll.js` (`fuegeMangelHinzu`), `js/schema.js` (nur `APP_TEXTE`, zwei neue Texte), `css/form.css`, `README.md`. Die zehn Szenarien, die Felder der Karte bedienen: `formular-fotos`, `redesign-b`, `formular`, `handeingabe`, `mangel-dialog`, `verantwortliche`, `redesign-d`, `formular-robust`, `formular-abschliessen-grenzen`, `redesign-a`. Nicht betroffen: `db`, `pdf-protokoll` (prüfen Daten), `liste` (zählt `.mangel`, siehe Annahme). **Dateien (Auslieferung 2):** `js/form/fotos.js`, `js/form/dom.js` (Symbole «kamera» ist da, neu «galerie»), `css/form.css`, `js/schema.js` (ein neuer Text «Schliessen»), `formular-fotos`, `formular-abschliessen`, `redesign-e`.

### Entscheide und Annahmen (in der Phasenabgabe an Michi nennen)

1. **Bearbeiten im Blatt, Übernehmen schreibt.** Das Blatt arbeitet auf einer Kopie der Werte und **hält nur Kennungen** (Mangel-ID, Foto-ID), nie `m`, `f` oder Funktionen der Karte. «Mangel übernehmen» schreibt die acht Felder `gewerk`, `ort`, `text`, `prio`, `frist`, `verantw`, `erledigt`, `visum` mit `setzeZeile` auf den frisch gesuchten Mangel (nie `Object.assign` mit der Kopie, sonst gehen inzwischen angekommene Fotos verloren) und ruft **einmal** `ctx.aenderung()` (eine Rückfrage zu den Unterschriften). Ist der Mangel inzwischen weg, schliesst das Blatt ohne Wirkung. Das Schliessen-Symbol und Esc verwerfen, **aber**: sind Werte geändert, wird das erste Esc oder die Zurück-Geste von Android abgefangen (`cancel` mit `preventDefault`, der Fokus geht auf «Mangel übernehmen»), erst das zweite verwirft. Ohne Änderung schliesst Esc sofort. Das gilt für das Blatt in allen Modi (ändert die Zusicherung «Esc legt nichts an» in `mangel-dialog.cjs` auf «zwei Esc»). Keine Rückfrage mit Text, kein neuer Text.
2. **`zeichneAlles` schliesst jedes offene Blatt** (neue Funktion `schliesseOffenesBlatt()` in `blatt.js`, aufgerufen vor `zeichneAlles` bei abgebrochener Rückfrage und beim Leeren). Sonst blieben Blätter mit toten Verweisen auf Karten stehen (Planprüfung, Fund 0).
3. **Drei Modi des Blatts:** *aus der Checkliste* (wie Phase D, mit Hinweisbox), *neu aus der Mängelliste* (ohne Position: Gewerk als Auswahl mit «Andere, von Hand eintragen», keine Hinweisbox) und *bearbeiten* (Werte des Mangels, dazu «Erledigt am» und «Sichtvermerk (Kürzel)» nebeneinander, am Ende «Entfernen», keine Hinweisbox, **Fokus beim Öffnen auf den Titel** (`h2` mit `tabindex="-1"`), die Tastatur bleibt zu). Hat der Mangel eine Position, bleibt das Gewerk im Modus «bearbeiten» Text. **«Verantwortlich» steht in allen Modi und Breiten in eigener Zeile** (ab 600 px war die Auswahl im Blatt zu schmal, Namen mit Mobilnummer wurden abgeschnitten, Planprüfung Fund 12). Die Reihenfolge der Felder bleibt wie in `MANGEL_FELDER` und PDF. Titel: «Mangel erfassen» (neu), «Mangel {n}» (bearbeiten, wie die Karte, kein neuer Text). Die Knöpfe bleiben «Mangel übernehmen» und «Mit Foto übernehmen».
4. **Entfernen** als Textknopf links am Ende des Inhalts (kleiner Rahmen-Knopf wie heute, mindestens 24 px Abstand zum Knopfbereich), die Logik als Funktion `entferneMangel(ctx, id)` in `maengel.js`: Foto-Kennungen im Klick aus `ctx.protokoll` lesen, Rückfrage nur bei Fotos (bestehender Text), `entferneZeile`, `ctx.aenderung()`; bei `false` schliesst das Blatt und sonst geschieht nichts; sonst Blatt schliessen, neu zeichnen, Marken aktualisieren, sichern, Bilder erst nach erfolgreichem Sichern löschen. Das Schreiben steht in `try/finally`, damit `erledigt` bei einem Fehler zurückgesetzt wird.
5. **Karte (Screen 04):** `article.mangel[data-id]` mit `aria-labelledby` auf den Titel (`h3`), `div.mangel` bleibt Klasse. Kopf mit Prioritäts-Feld 32 × 32 (`role="img"`, Name «Priorität {n}», Schwarz, Ziffer Reem Kufi 18 in Weiss; ohne Priorität ein leeres Feld mit gestricheltem Rahmen, `aria-hidden`), Titel «Mangel {n}» in Reem Kufi 16 Lila, rechts Stift-Knopf 44 × 44 (Rahmen 2 px, Name «Mangel {n} bearbeiten»). Darunter «Gewerk, Ort» in 12.8 px `--text-2` (`gewerkName` aus `js/anzeige.js`, Code und Titel oder freier Text, auch im PDF verwendet), die Beschreibung in 16 px, Zeilen «Frist (Datum / Zeit): …», «Verantwortlich: …» (voller Wert, umbrechend, der Hinweis «Im PDF steht» entfällt), «Erledigt am: …», «Sichtvermerk (Kürzel): …» in 12.8 px mit fettem Etikett (Beschriftungen aus `MANGEL_FELDER`). **Leere Angaben entfallen** (ausser Verantwortlich, es hat eine Vorgabe). Die Legende der Prioritäten bleibt über der Liste, `#maengelliste`, `.mangel` und `data-id` behalten ihre Namen.
6. **Neue Texte** (Freigabe durch Michi): «Mangel {n} bearbeiten» und «Priorität {n}» (Spec 8.1), in Auslieferung 2 dazu «Schliessen» (Name des Schliessen-Symbols im Foto-Blatt, «Abbrechen» würde Verwerfen versprechen). Sonst nur bestehende Texte. Der Titel des Foto-Blatts ist «Fotos {n}» (bestehendes Muster der Bildbeschreibung).
7. **Hinweisbox «Der Mangel kommt in die Mängelliste (Abschnitt 06). …»** nur im Modus «aus der Checkliste» (sonst sachlich falsch). Michi darauf hinweisen: Der zweite Satz stimmt nach Phase E nur sinngemäss, Angaben ergänzt man jetzt über den Stift (Textänderung nur mit Freigabe).
8. **Kein Rückfall ohne `<dialog>`.** Ohne `<dialog>` zeigt die Liste die Lesekarten ohne Stift und blendet «+ Mangel erfassen» aus (wie die Marken der Checkliste). Die App braucht `structuredClone` und `:has()`, beides kam in Safari mit derselben Version 15.4 wie `<dialog>`, Chrome hat alle drei lange. Ein zweiter Weg durch `maengel.js`, `fotos.js` und CSS (130 Zeilen, nur im Test erreichbar) lohnt sich nicht. Michi vorlegen (Konfidenz mittel bis hoch, Versionsangaben aus Tabellen, nicht am Gerät geprüft).
9. **Fokus** (eine Regel): nach «Mangel übernehmen» (auch aus der Fussleiste) und nach abgebrochener Rückfrage auf den Stift der betroffenen Karte (über `data-id`, die Karte wird in den Blick gerollt); nach «Entfernen» auf den Stift der Karte an derselben Stelle, sonst der vorherigen, sonst «+ Mangel erfassen» in der Liste. Nach dem Schliessen eines Foto-Blatts auf die Kachel.
10. **`ctx.neuerMangel()`** braucht keine Rückgabe, `klappeAuf` für den Abschnitt 06 bleibt. Einstiege sind der Knopf in der Liste und der Knopf in der Fussleiste (in der Seitenleiste gibt es keinen).
11. **Klick-Schild aus Phase D** (400 ms nach jedem Schliessen eines Blatts) bleibt unverändert, ist aber von aussen sichtbar (`data-blatt-schild` am `html`-Element, solange es wirkt), die Test-Helfer warten darauf statt auf feste Zeiten.
12. **Fotos (Auslieferung 2):** Raster `div.foto-raster` mit `ul.fotoliste` (`display: contents`, `li.foto` wie bisher) und den zwei Aufnahme-Kacheln als Geschwister im selben Raster (so bleiben `zeichneListe` und die Zählungen `.fotoliste li` unverändert). Unter 600 px drei Spalten, darüber `repeat(auto-fill, minmax(150px, 1fr))`. Kacheln 4:3 mit Mindesthöhe (wachsen bei grosser Schrift), die Aufnahme-Kacheln sind gestrichelt (2 px Lila), mit Symbol und dem bestehenden Text «Foto aufnehmen» bzw. «Foto wählen» (zweizeilig erlaubt, der Screen kürzt auf «Foto», Kürzung nur mit Freigabe). «Foto wählen» ist im Screen nicht vorgesehen, ohne die Kachel gäbe es keinen Weg zur Galerie. **Der Hinweis «Bitte keine Personen fotografieren.» steht immer** als eigene Zeile unter dem Raster (Abweichung vom Screen: neben zwei Kacheln fehlt der Platz, DSG-Hinweis nicht nach dem ersten Foto verlieren). `.foto-status` (Fortschritt, Fehler) bleibt in der Karte direkt unter dem Raster, die Datei-Felder bleiben in der Karte (`input[type=file][capture]` und `[multiple]` sind die Schnittstelle der Tests). Eine Bildunterschrift steht unter der Kachel, auf zwei Zeilen begrenzt.
13. **Foto-Blatt (Auslieferung 2):** Tipp auf eine Kachel öffnet es: grosses Bild (eigene Blob-Adresse, wird beim Schliessen freigegeben), «Bildunterschrift» (Eingabe, speichert beim Tippen über die Kennung, bei abgebrochener Rückfrage ist der Stand zurück, das Foto-Blatt schliesst und der Fokus geht zur Kachel), «Foto entfernen», Schliessen-Symbol. Ist die Bildunterschrift leer, geht der Fokus beim Öffnen ins Feld, sonst auf den Titel. Enter im Feld schliesst das Blatt und setzt den Fokus auf die nächste Kachel (so braucht das Beschriften von zehn Fotos zwei Tipps je Foto). **Nur lesen und abgeschlossen:** die Kachel ist kein Knopf (volle Deckkraft, Bild vollständig mit `object-fit: contain`), die Bildunterschrift steht ungekürzt darunter, es gibt kein Foto-Blatt und keine Aufnahme-Kacheln. Option für Michi: Foto-Blatt zum Ansehen auch im Lesemodus (rund 30 Zeilen).
14. **Nicht in dieser Phase:** Änderung am PDF, am Dateiformat, an Beschriftungen, an den Rechtstexten, Vor- und Zurückblättern im Foto-Blatt (bräuchte neue Texte, Option nach dem Gerätetest).

### Auslieferung 1

**Task E1-a: Helfer und verhaltensneutrale Migration.** Neu `tests/e2e/lib/maengel.cjs` mit `mangelAnlegen(page, werte)`, `mangelFelderSetzen(page, nr, werte)`, `mangelLesen(page, nr)`, `mangelEntfernen(page, nr)`, `fotoEintrag(page, mangelNr, fotoNr)` und den Sammelprüfungen aus `formular-robust` (16 px, `autocomplete`, Tippflächen, Fokus unter den Leisten) als Funktionen, die über das Formular **und** über `dialog.mangel-dialog` laufen. Zuerst gegen die heutige Karte geschrieben, die zehn Szenarien darauf umgestellt, alles grün, eigener Commit. Danach tauschen E1-c und E2-a nur das Innere des Helfers.

**Task E1-b: Grundlage `blatt.js`.** `oeffneBlatt({ klasse, titelId, kopf, inhalt, fuss, geaendert, beimSchliessen })` gibt `{ dialog, schliesse }` oder `null` zurück (kein `<dialog>`, schon ein Blatt offen). Enthält `halteImSichtbaren`, Klasse `neu`, Klick-Schild samt Datenattribut, `showModal`, das Abfangen des ersten `cancel` bei `geaendert()`, `schliesseOffenesBlatt()`. `mangel-dialog.js` baut darauf. `redesign-d` läuft ohne Änderung der Zusicherungen (ausser Entscheid 1 «zwei Esc»). Eigener Commit.

**Task E1-c: Lesekarte, Blatt-Modi, Entfernen, Erfassen aus der Liste.**
- [ ] **Step 1: Tests `redesign-e.cjs` (a) bis (e)** bei 390 × 844: Karte (Prioritäts-Feld 32 × 32 mit Ziffer und Namen, Titel, Stift 44 × 44 mit Namen, Zeilen mit fettem Etikett, leere Angaben fehlen, nur die Datei-Felder und der Foto-Block der Karte sind Eingaben, `article` mit Titel als `h3`); Stift öffnet das Blatt mit den Werten und dem Fokus auf dem Titel, «Mangel übernehmen» schreibt (Karte, Datenbank, Marke der Position bleibt «Mangel erfasst»), ein Foto, das während des offenen Blatts ankommt, bleibt erhalten, Schliessen verwirft, bei geänderten Werten verwirft erst das zweite Esc; «Erledigt am» und «Sichtvermerk» nur im Modus «bearbeiten»; «+ Mangel erfassen» (Liste, Fussleiste, auch bei zugeklapptem Abschnitt 06) öffnet das Blatt ohne Position mit Gewerk-Auswahl, legt erst beim Übernehmen etwas an, Stift der neuen Karte im Blick und fokussiert; Entfernen (mit und ohne Fotos, Rückfrage, Marke der Position zeigt wieder «Mangel erfassen», Fokus nach Regel 9); Unterschriften-Regel: eine einzige Rückfrage beim Übernehmen, abgebrochen: Blatt zu, Karte und Datenbank unverändert, Leiste und zugeklappte Abschnitte wie in `redesign-b`, Fokus am Stift; `zeichneAlles` schliesst ein offenes Blatt; Handeingabe in Gewerk und Verantwortlich; Verantwortlich in eigener Zeile bei 390, 700 und 1180; Sammelprüfungen über das Blatt in allen drei Modi; ohne `<dialog>` (`HTMLDialogElement` per Init-Skript entfernt): Lesekarten ohne Stift, «+ Mangel erfassen» ausgeblendet; zweites Fenster und abgeschlossenes Protokoll: kein Stift, kein Entfernen, kein «+ Mangel erfassen».
- [ ] **Step 2: Umsetzen** nach den Entscheiden 1 bis 11. `fuegeMangelHinzu(p, werte)` in `protokoll.js` mit Unit-Test.
- [ ] **Step 3: Gesamtlauf, Commit.**

**Task E1-d: Zusammenführen, Gegenprüfung, Ausrollen.** `build_sw`, `check_texte`, Unit, E2E, pytest, README (Mängel erfassen und bearbeiten), Plan «Stand Phase E (1)», Spec 2026-12-16 Nachtrag; Sichtvergleich bei 390 × 844 mit Screen 04, 360 × 640, 820 × 1180, 1180 × 820, 1440 × 900; Mutationsprüfung von `redesign-e` und den Helfern; Gegenprüfung (Fable: Geräteverhalten und Datenfluss, Barrierefreiheit und Tests, Spezifikation und Optik); Push, Live-Test (offline, byte-gleich, keine fremden Anfragen); Testanleitung für Michi: drei Mängel erfassen, einen bearbeiten (Priorität, «Erledigt am», «Sichtvermerk»), Mangel entfernen, Unterschrift danach ändern (Rückfrage), PDF prüfen (alle Angaben unverändert), Entwurf neu öffnen, Zurück-Geste am S23 Ultra bei geändertem Blatt.

### Auslieferung 2

**Task E2-a: Foto-Kacheln und Foto-Blatt.**
- [ ] **Step 1: Tests `redesign-e.cjs` (f) bis (i):** Raster bei 390 (drei Spalten, Abstand 10, 4:3), 820 und 1440 (Kachelbreite höchstens rund 200 px), zwei gestrichelte Aufnahme-Kacheln am Ende mit Symbol und bestehendem Text bei 320, 360 und 390 px, Hinweis immer da; Tipp auf eine Kachel öffnet das Foto-Blatt (Bild, «Bildunterschrift», «Foto entfernen», Schliessen «Schliessen»), Bildunterschrift speichert und steht unter der Kachel, Fokus im Feld bei leerer Bildunterschrift, Enter schliesst und geht zur nächsten Kachel, Entfernen räumt Bild und Verweis auf, Rückfrage zu den Unterschriften (abgebrochen: das Foto-Blatt schliesst, Karte und Daten bleiben auf dem gesicherten Stand), Verarbeitung läuft weiter, wenn die Liste neu gezeichnet wird, Foto kommt bei offenem Foto-Blatt an; abgeschlossen und zweites Fenster: Kachel kein Knopf, volle Deckkraft, Bildunterschrift ungekürzt, kein Foto-Blatt (`formular-abschliessen` (b) bleibt grün); Sammelprüfungen über das Foto-Blatt; 20 Fotos (Leistung der Vorschau).
- [ ] **Step 2: Umsetzen** nach den Entscheiden 12 und 13, `formular-fotos` (alle Fälle aus (a) bis (r)) über die Helfer, Tabelle «alte Zusicherung → neue Stelle» im Commit.
- [ ] **Step 3: Gesamtlauf, Commit.**

**Task E2-b: Zusammenführen, Gegenprüfung, Ausrollen** wie E1-d, dazu Testanleitung: Foto aufnehmen, wählen (mehrere), Bildunterschrift (zehn Fotos beschriften), Foto entfernen, Hinweis, abgeschlossenes Protokoll öffnen.

### Review Focus Phase E

1. **Datenverlust und Datenfluss:** Schreiben beim Übernehmen (acht Felder, genau einmal, Fotos bleiben), Verwerfen erst beim zweiten Esc bei geänderten Werten, Blätter halten nur Kennungen, `zeichneAlles` schliesst offene Blätter, Mangel inzwischen entfernt, zwei Fenster, Autosave und Sperre.
2. **Fotos:** Verarbeitung bei offenem Blatt, Liste neu gezeichnet, Foto entfernt, Bild fehlt, Kacheln bei 5, 10 und 20 Fotos, Speicher voll, Schreibschutz.
3. **Bedienung am Gerät:** Tastatur im Blatt mit mehr Feldern, Fokus nach dem Schliessen (Regel 9), Doppeltipp auf Stift und Kachel, Klick-Schild und Folgeaktionen, Drehen mit offenem Blatt, lange Texte in Karte und Kachel, zehn Fotos beschriften.
4. **Vollständigkeit der Anzeige:** Jede Angabe des Mangels lässt sich in der Karte sehen oder im Blatt bearbeiten und steht im PDF, auch bei freien Eingaben (Handeingabe in Gewerk und Verantwortlich), Verantwortlich mit Mobilnummer vollständig lesbar.
5. **Tests:** Die Tabelle «alte Zusicherung → neue Stelle» liegt vor und ist vollständig (`formular-fotos` (a) bis (r), `verantwortliche`, `handeingabe`, `redesign-b` 300 bis 325 und 634 bis 648). Die Sammelprüfungen (16 px, `autocomplete`, Tippflächen, Fokus unter den Leisten) gelten auch im Blatt und im Foto-Blatt. Die Mutationsprüfung von `redesign-e` und der Helfer liegt vor.

### Stand Phase E, Auslieferung 1 (19.12.2026)

Gebaut wie im Detailplan, mit diesen Abweichungen und Entscheiden:

- **Aufbau:** `blatt.js` (Grundlage: Blatt, Tastatur, Klick-Schild, Abfangen des ersten Esc), `mangel-dialog.js` (drei Modi), `maengel.js` (Lesekarte, `ctx.neuerMangel`, `ctx.entferneMangel`, `ctx.fokusMangel`), `gewerkName` in `anzeige.js` (Karte und PDF), `fuegeMangelHinzu` in `protokoll.js`. Die Test-Helfer (`tests/e2e/lib/maengel.cjs`) kamen zuerst (verhaltensneutral), danach änderte sich nur ihr Inneres.
- **Foto-Block bleibt in der Karte** (Auslieferung 2): «Foto aufnehmen», «Foto wählen», Liste mit Bildunterschrift und «Foto entfernen», Hinweis, Statusmeldungen.
- **Esc fängt geänderte Werte ab:** Das erste Esc (und die Zurück-Geste von Android) schliesst das Blatt nicht, wenn Werte geändert sind. Der Fokus geht auf «Mangel übernehmen», erst das zweite Esc verwirft. Das Schliessen-Symbol verwirft sofort. Gilt für alle Modi, ändert die Zusicherung «Esc legt nichts an» in `redesign-d` und `mangel-dialog`. **Grenze:** Chromium lässt das dritte Esc in Folge immer schliessen, der Schutz hält also höchstens zweimal. Das Zurücksetzen der Sperre geschieht nur bei `input`, nicht bei `change` (das feuert beim Verlassen des Felds).
- **Verantwortlich in eigener Zeile** in allen Breiten und Modi (Phase D hatte es ab 600 px nebeneinander, die Auswahl war zu schmal), «Frist» steht allein in der Zeile. Der Hinweis «Im PDF steht: …» entfällt, die Karte zeigt den vollen Wert. Der Text `verantwortlichImPdf` in `schema.js` bleibt ungenutzt stehen.
- **Karte zeigt nur Gefülltes:** Frist, Verantwortlich, Erledigt am und Sichtvermerk erscheinen nur, wenn sie ausgefüllt sind (die Vorgabe «EVENOMENT AG» steht bei neuen Mängeln im Feld und damit auch auf der Karte). Gewerk und Ort werden zuerst bereinigt (`trim`), ein Gewerk aus Leerzeichen beginnt die Zeile nicht mit einem Komma.
- **Schutz vor Doppeltipp:** Wer «+ Mangel erfassen» (auch in der Fussleiste) doppelt tippt, trifft im neuen Blatt keinen Knopf. Das Klick-Schild (`data-blatt-schild`) fängt 400 ms lang Klicks neben dem Blatt ab, die Klasse `schutz` sperrt in derselben Zeit «Mangel übernehmen» und «Entfernen». Das Flag `fertig` verhindert zusätzlich doppelte Übernahme.
- **Übernehmen schreibt nur geänderte Felder:** `setzeMangelFelder` (Whitelist mit acht Schlüsseln) schreibt nur, was sich gegenüber dem Stand beim Öffnen geändert hat. So ändert sich bei einem Mangel aus einer fremden Datei (Schlüssel fehlen) nichts ungefragt, und «Öffnen und Übernehmen ohne Änderung» löst keine Rückfrage zu den Unterschriften aus. Beim Import wird nichts ergänzt: sonst würde «EVENOMENT AG» erfunden.
- **Entfernen:** «try/finally» gilt nur hier, das Flag `fertig` wird erst nach Erfolg gesetzt. Bilder werden erst gelöscht, wenn `flush` den Stand ohne den Mangel gesichert meldet (`fertig`); bei abgebrochener Unterschriften-Rückfrage bleibt alles, auch das Bild.
- **Hinweisbox** nur im Modus «aus der Checkliste». Der zweite Satz («Dort lassen sich Angaben später ergänzen.») stimmt nach Phase E sinngemäss (Stift), nicht mehr wörtlich: Textänderung nur mit Freigabe von Michi.
- **Kein Rückfall ohne `<dialog>`:** ohne `<dialog>` zeigt die Liste die Lesekarten ohne Stift und ohne «+ Mangel erfassen».
- **Fokus:** nach «Mangel übernehmen» auf den Stift der Karte, nach abgebrochener Rückfrage zum Knopf, der das Blatt geöffnet hat, sonst zum Stift, nach «Entfernen» auf die Karte an derselben Stelle, sonst die vorherige, sonst «+ Mangel erfassen».
- **Tests:** `redesign-e.cjs` neu (a bis i und d2 bis d4, 25 Mutationen an Code und CSS: 21 erkannt, 4 gleichwertig; nach der Gegenprüfung vier weitere Mutationen erkannt, zwei davon in `formular-fotos`). Zehn Szenarien über die Helfer, `redesign-b` (Fussleiste und abgebrochene Rückfrage) neu geschrieben, `verantwortliche` auf die Zeile der Karte.
- **Bekannte Grenzen (nicht gebaut):**
  - Die Rückfrage zu den Unterschriften nach «Foto wählen» kommt erst, wenn die Verarbeitung des ersten Fotos fertig ist, und schliesst dann ein offenes Blatt (Karte und Blatt hängen am Neuzeichnen). Im Blatt «Mangel bearbeiten» geht dabei ungespeicherter Text verloren. Auch Auslieferung 2 ändert das nicht (die Frage vorab zu stellen, würde die Unterschriften-Regel ändern: `ctx.aenderung()` entscheidet über den Vergleich mit dem Stand). Seltener Fall, Entscheid bei Michi.
  - Die Überschrift im Blatt ist ein `h2` mit `role=button` (Struktur aus Phase D, bekannt).
  - Auf dem Laptop sind die Karten breit (Lesebreite); Option für Michi: Spalte begrenzen.
  - Der längste Eintrag bei «Verantwortlich» («Vom Kunden bestimmter Lieferant (AGB 6.5)») ist bei 350 px im geschlossenen Feld gekürzt, der volle Wert steht auf der Karte und im PDF.
  - Ohne `<dialog>` (iOS vor 15.4) gibt es weder Stift noch «+ Mangel erfassen».
- **Nicht prüfbar in der Sandbox** (Testanleitung für Michi): Zurück-Geste und Tastatur am S23 Ultra und iPhone, Bedienung der Karten mit dem Finger, Foto aufnehmen und Kamera nach «Mit Foto übernehmen».

### Stand Phase E, Auslieferung 2 (20.12.2026)

Gebaut nach den Entscheiden 12 und 13, mit diesen Abweichungen und Ergänzungen:

- **Aufbau:** `foto-blatt.js` (neu: `oeffneFotoBlatt`), `fotos.js` (Kachel-Raster, `entfernen(fotoId)`, `fokus(fotoId)` je Karte über `ctx.fotoAnsichten`, `ctx.fokusFoto`), `blatt.js` (Option `klasse`), `dom.js` (Symbol «galerie»), `css/form.css` (Raster, Kacheln, Foto-Blatt), `js/schema.js` (neuer Text «Schliessen» als `knopfSchliessen`).
- **Raster:** `div.foto-raster` mit `ul.fotoliste` (`display: contents`, `role="list"`, weil `display: contents` manchen Browsern die Listenbedeutung nimmt) und den zwei Aufnahme-Kacheln als Geschwister. Der sichtbare Titel «Fotos» entfällt (wie im Screen), die Gruppe trägt ihn als `aria-label`. Der Hinweis steht als eigene Zeile unter dem Raster, die Statuszeile darunter.
- **Kachel:** Mit Foto-Blatt ein Knopf (Name: Bildunterschrift, sonst «Fotos n»; die Zeile darunter ist dann `aria-hidden`), sonst ein `div`. Bildunterschrift auf zwei Zeilen begrenzt, im Lesemodus ungekürzt, `object-fit: contain`.
- **Foto-Blatt:** Titel «Fotos n», Bild gross (eigene Blob-Adresse, wird beim Schliessen freigegeben), Bildunterschrift, «Foto entfernen», Schliessen-Symbol. Bildunterschrift leer: Fokus ins Feld, sonst auf den Titel. Enter schliesst und geht zur nächsten Kachel (beim letzten Foto zur Aufnahme-Kachel). Esc und Schliessen-Symbol schliessen sofort (es gibt nichts zu verwerfen, die Eingabe speichert beim Tippen).
- **Unterschriften-Regel:** Die Rückfrage kommt beim ersten Tippen oder beim Entfernen. Bei «Abbrechen» ist der Stand zurück und das Foto-Blatt schliesst, der Fokus geht zur Kachel. Das Feld ist selbst gebunden (nicht über `bindeEingabe`): Das schliessende Blatt meldet beim Verlassen des Felds noch «change» und hätte die abgebrochene Eingabe ein zweites Mal gefragt und gespeichert (vom Test `redesign-e-fotos` (4) gefunden). Ein Blatt mit `dialog.open === false` schreibt nichts mehr.
- **Schutz vor Doppeltipp:** wie beim Mangel-Blatt: 400 ms nach dem Öffnen reagiert «Foto entfernen» nicht, danach das Klick-Schild nach dem Schliessen.
- **Nur lesen und ohne `<dialog>`:** Lesemodus (abgeschlossen, zweites Fenster): keine Aufnahme-Kacheln, kein Hinweis, keine Dateifelder, Kachel ohne Knopf, volle Deckkraft; ein Mangel ohne Fotos zeigt den Block nicht. Ohne `<dialog>` bleiben die Aufnahme-Kacheln, die Fotos lassen sich dann nicht beschriften oder entfernen (Entscheid 8).
- **Tests:** `redesign-e-fotos.cjs` neu (acht Blöcke: Raster bei 320, 360, 390, 820, 1440, Foto-Blatt mit Fokus, Enter, Esc und Freigabe des Bilds, Entfernen mit Fokus, Unterschriften-Regel, Lesemodus, 20 Fotos, Doppeltipp, ohne `<dialog>`). `formular-fotos` über Helfer des Foto-Blatts (`lib/maengel.cjs`: `oeffneFotoBlatt`, `setzeBildtext`, `entferneFoto`, `schliesseFotoBlatt`). Tabelle «alte Zusicherung → neue Stelle»: Bildunterschrift tippen (d, l, p) → Foto-Blatt, Foto entfernen (f, k, l, r) → Foto-Blatt, «Foto nicht verfügbar» (k) → Kachel und Foto-Blatt, Fokus beim Tippen mit ankommenden Fotos (p) → Foto-Blatt bleibt offen, Text und Fokus bleiben.
- **Nach der Gegenprüfung (vier berechtigte Funde behoben):** `.foto-gross` mit `flex:none` (im niedrigen Blatt schrumpfte der Kasten unter das Bild), dazu Handy quer (Bild höchstens 40 vh); Aufnahme-Kacheln mit `min-height:auto` (wachsen mit grosser Schrift, Entscheid 12); Bildunterschrift nur aus Leerzeichen zählt als leer (Name, Alt-Text, Fokus); im Lesemodus ohne Knopf ist der Alt-Text leer, weil die Bildunterschrift sichtbar darunter steht (sonst doppelt vorgelesen).
- **Abweichungen vom Screen 04:** Der Screen nennt die Aufnahme-Kachel «Foto aufnehmen zu Mangel n» (`aria-label`) und kürzt auf «Foto»; die App nimmt die bestehenden Texte (ein längerer Name wäre neu, Freigabe nötig). Das Kamera-Symbol ist 20 px (Screen 22). Der Hinweis steht als eigene Zeile unter dem Raster (Entscheid 12).
- **Bekannte Feinheiten (keine Änderung, Gerätetest abwarten):** «Foto entfernen» löscht mit einem Tipp ohne Rückfrage (seit Phase 3 so; Option: Rückfrage oder zweiter Tipp, neuer Text); am iPhone liegt der Knopf 24 px über der Blattkante (Home-Indikator: prüfen); das grosse Bild lässt sich am iOS mit langem Druck sichern (Härtung `-webkit-touch-callout:none` möglich); mit der Maus zeigt die Foto-Kachel keinen Hover; der Schreibschutz hängt nur am Aufbau der Oberfläche (Kachel ohne Knopf), eine zweite Sperre in `oeffneFotoBlatt` und `entfernen` wäre möglich (gilt dann auch für das Mangel-Blatt).
- **Neuer Text, Freigabe durch Michi:** «Schliessen» (Name des Schliessen-Symbols im Foto-Blatt). Titel «Fotos n» ist bestehender Text.
- **Option für Michi:** Foto-Blatt zum Ansehen auch im Lesemodus (rund 30 Zeilen); Vor- und Zurückblättern im Foto-Blatt (braucht neue Texte).

## Review Focus (alle Phasen)

1. Gleiche Breite, gleicher Anblick: Vergleich mit den Referenz-Screens, Abweichungen benannt.
2. Keine Regression in Bedienung und Daten: alle E2E-Szenarien, PDF und Druckvorlage unverändert (`pdf-protokoll`, `pdf-vorlage`).
3. Barrierefreiheit: Fokus sichtbar, Zielgrösse 44 px, Kontraste, `aria-label` bei Symbol-Knöpfen, Tab-Reihenfolge.
4. Geräteverhalten (nicht prüfbar in der Sandbox, in der Testanleitung benannt): Statusleiste und sichere Ränder auf iOS, Tastatur und klebende Leisten.
