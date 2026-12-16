# Standübergabeprotokoll EVENOMENT als Web-App (PWA)

Projektbriefing für Claude Code. Stand 16.12.2026, zusammengestellt aus den bisherigen Arbeitsrunden (18.09.2026 und 07.10.2026).

## Auftrag in einem Satz

Das bestehende HTML-Formular «Standübergabeprotokoll» der EVENOMENT AG wird zu einer installierbaren, offline-fähigen Web-App (PWA) umgebaut, die auf iPhone, iPad und Android gleich läuft, Fotos direkt mit der Kamera ins Protokoll holt und das fertige Protokoll als PDF über das Teilen-Menü per Mail verschickt. Kein Server, keine Datenbank im Netz, alle Daten bleiben auf dem Gerät.

## Arbeitsweise mit Michi

- Michi ist Stv. COO und Projektleiter bei EVENOMENT, kann Python und etwas Web, testet selbst auf den Geräten.
- Sprache: Schweizer Hochdeutsch, kein ß, Anführungszeichen « », Datum 8.12.2026, Beträge CHF 1'250.50. Gilt für Code-Kommentare, UI-Texte und Antworten.
- Kernaussage zuerst, danach Begründung. Bei Empfehlungen Konfidenz angeben (hoch, mittel, tief).
- **Eine Phase nach der anderen.** Nach jeder Phase sagen, wie Michi das Ergebnis prüft, und auf sein Testergebnis warten.
- Bei mehreren vernünftigen Wegen zwei bis vier Optionen mit Nutzen, Aufwand und Risiko zeigen und eine empfehlen.
- Rechtstexte, Gewerke und Feldbeschriftungen nicht eigenmächtig umformulieren. Änderungen daran vorschlagen, nicht einbauen.
- UI-Texte ohne Gedankenstriche und Mittelpunkte, lange Hinweise in kurze Absätze teilen.

## Was im Repo liegt (Michi legt es hin)

| Pfad | Inhalt |
|---|---|
| `legacy/Standuebergabeprotokoll_EVENOMENT.html` | Letzter Stand des Formulars vom 07.10.2026 (eine Datei, alles eingebettet). Referenz für Inhalt, Logik und Gestaltung. Nicht verändern. |
| `_referenz/` (in `.gitignore`) | Optional: CI-Manual, Briefpapier-Vorlage, AGB. Nur lokal, **nie committen**, weil das Repo öffentlich ist. |

Die alte leere Druck-PDF ist inhaltlich veraltet (enthält noch Auftrag/Offerte, Ausweise, Parkkarten, WLAN, alte Unterschriftsreihenfolge). Nicht als Vorlage verwenden.

## Ausgangslage: das bestehende Formular

### Technik (legacy)

- Eine eigenständige HTML-Datei, Vanilla JavaScript in einer IIFE, Hilfsfunktionen `$` und `$$`.
- Zustand im Objekt `S` (u. a. `fields`, `check`, `notes`, `extra`, `anw`, `keys`, `unterlagen`, `maengel`, `nachbest`, `sigK`, `sigE`, `locked`, `lockedAt`).
- Gespeicherter Zustand als JSON in `<script id="savedState" type="application/json">`, beim Start hydriert. `</` wird beim Schreiben zu `<\/` escaped.
- `buildFile()` erzeugt eine gesperrte Kopie und schreibt seit 07.10.2026 alle Werte, Häkchen, Status, Unterschriften und den Sperrvermerk **fest ins Markup**. Dadurch ist das gespeicherte Protokoll auch ohne JavaScript lesbar (iPhone-Vorschau aus Mail). Der ursprüngliche Sperrzeitpunkt bleibt bei erneutem Versand erhalten.
- Schriften (Inter, Reem Kufi Bold), Logo, Briefpapier-Hintergrund und QR-Code als Base64 eingebettet, keine externen Abhängigkeiten.
- Mailversand: Web Share API mit Datei, Rückfall auf `mailto:` (Empfänger Kunde, kein CC) plus Download.
- Dateiname: `JJMMTT_Messe_Kunde_Übergabeprotokoll` (Übergabedatum, sonst heute; Leerzeichen innerhalb eines Bausteins werden Bindestriche; leere Bausteine als Platzhalter «Messe» bzw. «Kunde»). Genaue Schreibweise aus dem Code übernehmen.

### Aufbau des Protokolls

1. **01 Standdaten:** Messe/Veranstaltung (Freitext), Veranstaltungsort als Freitext mit Vorschlagsliste (BERNEXPO, MCH Basel und Zürich, Olma, Messe Luzern, Palexpo, Beaulieu usw.), weil EVENOMENT auch kleine Ausstellungen ausserhalb von Messegeländen betreut. Halle, Standnummer, Standname/Aussteller, Standgrösse, Standtyp (Auswahl), Projekt-Nr. EVENOMENT, Datum und Uhrzeit der Übergabe, anwesende Personen (Name, Firma, Funktion). **Keine eingegrauten Beispiele**, Auswahllisten bleiben. Kein Feld «Auftrag/Offerte Nr.».
2. **02 Kontakte:** Kunde (Firma, Kontaktperson, Telefon, E-Mail) und EVENOMENT (Projektleitung, Telefon, Bauleitung/Monteur vor Ort, Notfallnummer während der Messe).
3. **03 Checkliste nach Gewerken:** 13 Gewerke A bis M (u. a. Messebau/Konstruktion, Grafik und Beschriftung, Mobiliar, Licht, Ton/Video/IT, Elektro, Wasser/Küche/Catering, Pflanzen und Dekoration, Reinigung und Abfall, Sicherheit und Brandschutz, Drittleistungen). Positionen **1:1 aus dem Array `GEWERKE`** im Code übernehmen. Pro Position Status i.O. / Mangel / n.A. (nicht Teil des Auftrags), pro Gewerk «Alle i.O.», Zähler, Bemerkung und Button «+ Position» für eigene Positionen (jeder Kunde und jeder Stand ist anders). Gewerke aufklappbar.
4. **04 Schlüssel:** Bezeichnung, Anzahl, Bemerkung (z. B. Reduit).
5. **05 Einweisung und übergebene Unterlagen:** Checkboxen in einer Spalte.
6. **06 Mängelliste:** Gewerk, Ort, Beschreibung, Priorität, Frist, Verantwortlich (Vorgabe EVENOMENT AG), erledigt am, Visum, Fotos.
7. **Nachbestellungen** (zwischen Mängelliste und Abnahmeentscheid): Beschreibung, Menge, Liefertermin, bestellt durch. **Keine Preise**, nur der Hinweis, dass nach effektivem Aufwand verrechnet wird (AGB Ziff. 2.5).
8. **07 Abnahmeentscheid:** drei Varianten «Abnahme ohne Mängel», «Abnahme mit Vorbehalt», «Abnahme zurückgestellt» (mit neuem Übergabetermin), Feld «Weitere Vereinbarungen / Vorbehalte», Rechtsblock zu Mängelrüge, Haftung ab Übergabe und Änderungen während der Messe. Bezüge: AGB EVENOMENT AG Ausgabe ab 03.04.2026, Ziff. 1.4, 2.1, 2.2, 2.5, 2.8, 5.3, 6.1 bis 6.3, 9 sowie Art. 367 und 370 OR. **Texte unverändert übernehmen.** Juristische Gegenlesung ist noch offen.
9. **08 Unterschriften:** EVENOMENT links, Kunde rechts. Je Name, Ort, Datum (Kalender und tippbar) und gezeichnete Unterschrift.

Nicht ins Protokoll gehören Ausstellerausweise, Parkkarten und WLAN. Das läuft direkt über die Messe, EVENOMENT hat damit nichts zu tun.

### Gestaltung (CI)

- Stil des EVENOMENT-Briefpapiers: weisses Blatt mit dem Standard-Hintergrund (feine Bögen), Logo oben links nur auf der ersten Seite, Fusszeile des Briefpapiers mit QR-Code. Alles aus dem Legacy-File extrahieren.
- Farben: Schwarz `#101011`, Weiss `#E7E6E6`, Violett `#503689`, Beige `#B39E89` nur für Hinweisboxen und den Sperrvermerk.
- Schriften: Reem Kufi Bold für Titel und Labels, Inter für Text, lokal als woff2 (fürs PDF als TTF).
- Wortmarke nie ohne Bildmarke, Logo nicht verzerren.
- Kundendokument in der Sie-Form.

## Ziel und Rahmen der App

- Statische Web-App auf GitHub Pages (HTTPS), installierbar über «Zum Home-Bildschirm» (iOS) bzw. «App installieren» (Android).
- Läuft komplett offline, sobald sie einmal geladen ist (Messehallen haben oft kein Netz).
- Keine Server-Komponente, kein Tracking, keine CDNs, keine externen Schriften. Alle Bibliotheken lokal im Repo.
- `<meta name="robots" content="noindex">` und `robots.txt`, damit die App nicht in Suchmaschinen auftaucht.
- Die Seite ist für alle mit dem Link erreichbar. Das ist in Ordnung, weil keine Daten auf dem Server liegen. Das Repo enthält **keine echten Kundendaten**, Testdaten sind erfunden.

## Neue Funktionen

1. **Fotos direkt aus der App.** Pro Mangel Button «Foto aufnehmen» (Kamera) und «Foto wählen» (Galerie). Vorschau, Löschen, optional Bildunterschrift. Allgemeine Fotodokumentation des Standes nur als Vorschlag, mit Michi klären.
2. **Entwürfe auf dem Gerät.** Automatisch speichern, Liste «Meine Protokolle» (Entwurf / abgeschlossen), fortsetzen, duplizieren als Vorlage für den nächsten Stand, löschen.
3. **PDF mit allem drin.** Alle Abschnitte, Status, Mängel mit Fotos, Nachbestellungen, Abnahmeentscheid, Rechtsblock, beide Unterschriften, Sperrvermerk mit Zeitstempel, Seitenzahlen, A4, Briefpapier-Gestaltung. Leere eigene Positionen und leere Nachbestellungen fallen weg.
4. **Versand über das Teilen-Menü.** PDF als Anhang an Mail, Outlook usw. Betreff und Mailtext aus dem bestehenden Code übernehmen (Sie-Form, Notfallnummer im Text).
5. **Abschliessen sperrt.** Nach dem Abschliessen ist das Protokoll schreibgeschützt, der Sperrzeitpunkt bleibt fest.
6. **Leere Druckvorlage aus derselben Quelle.** Die leere PDF für Arbeit mit Stift wird von der App selbst erzeugt, damit HTML und PDF nie mehr auseinanderlaufen.

## Technische Leitplanken

### Struktur und Hosting

- Bevorzugt ohne Build-Schritt: `index.html`, `css/`, `js/`, `vendor/`, `assets/`, `manifest.webmanifest`, `sw.js`. Falls Claude Code einen Build (z. B. Vite) für sinnvoll hält: als Option mit Begründung vorschlagen, nicht einfach einführen.
- GitHub Pages liegt unter einem Unterpfad (`https://<konto>.github.io/<repo>/`). Deshalb **nur relative Pfade**, im Manifest `start_url: "./"` und `scope: "./"`, Service Worker relativ registrieren.
- **Die URL ist ein Entscheid für immer.** Gespeicherte Entwürfe hängen am Origin. Wechselt die Adresse später (anderes Konto, eigene Domain), sind die Entwürfe auf allen Geräten weg und jede Person muss neu installieren. Deshalb vor dem ersten produktiven Einsatz klären (siehe offene Entscheide).

### Offline und Updates

- Service Worker mit Precache der App-Hülle, Cache-Name mit Versionsnummer, alte Caches beim Aktivieren löschen.
- Neue Version nie mitten in einer Übergabe aktivieren. Hinweis «Neue Version verfügbar» mit Button «Neu laden», Versionsnummer sichtbar im Menü.
- Offline-Test im Flugmodus ist Pflicht für jede Phase.

### Speicherung

- Entwürfe und Fotos in **IndexedDB** (Fotos als Blob), nicht in `localStorage` (zu klein, nur Strings).
- `navigator.storage.persist()` beim Start anfragen. Safari gewährt das nach eigenen Regeln, u. a. abhängig davon, ob die App vom Home-Bildschirm läuft. Persistenz ist nie garantiert.
- Auf iOS teilen Safari-Tab und installierte App den Speicher **nicht**. Kollegen sollen nur die installierte App benutzen.
- Weil Gerätespeicher flüchtig ist: abgeschlossene Protokolle immer als PDF verschicken und im SharePoint-Projektordner ablegen. Optional Export und Import eines Entwurfs als Datei (JSON), damit ein Gerätewechsel möglich ist.

### Fotos

- Kamera über `<input type="file" accept="image/*" capture="environment">`. Das ist auf iOS und Android am robustesten. `getUserMedia` nur, wenn es einen klaren Mehrwert bringt.
- Vor dem Speichern verkleinern: lange Kante ca. 1600 px, JPEG Qualität ca. 0.75, Ausrichtung beachten (`createImageBitmap(file, {imageOrientation: 'from-image'})`). Ziel deutlich unter 500 KB pro Foto.
- Gesamtgrösse anzeigen. Ein PDF mit 20 Handyfotos in Originalgrösse ist nicht mehr per Mail versendbar.

### Unterschrift

- Canvas mit Pointer Events, `touch-action: none`, damit die Seite beim Zeichnen nicht scrollt. Auflösung mit `devicePixelRatio` skalieren. Apple Pencil, Finger und Maus testen.
- Unterschrift als PNG speichern, im PDF als Bild.

### PDF

- PDF **im Code erzeugen**, nicht über `window.print()`. Drucken aus einer Home-Bildschirm-App auf iOS ist unzuverlässig (Konfidenz mittel).
- Textbasiertes PDF, kein Screenshot der Seite: durchsuchbar, scharf, kleiner, als Beweisdokument sauberer.
- Bibliothek lokal im Repo (z. B. pdfmake oder jsPDF). Claude Code schlägt in Phase 0 zwei Varianten mit Vor- und Nachteilen vor, Michi entscheidet.
- Schriften Inter und Reem Kufi einbetten, Umlaute und « » prüfen.

### Teilen und Mail

- `navigator.canShare({files: [pdf]})` prüfen, dann `navigator.share({files, title, text})`.
- `share()` braucht eine frische Nutzeraktion (Transient Activation). Wird das PDF erst nach dem Klick lange erzeugt, kann der Aufruf mit `NotAllowedError` scheitern. Deshalb zweistufig: «PDF erstellen», danach «Teilen» als eigener Tipp.
- Rückfall ohne Share-Unterstützung (z. B. Desktop): PDF herunterladen und `mailto:` mit Empfänger, Betreff und Text öffnen. Hinweis, dass der Anhang dann von Hand angefügt werden muss (`mailto:` kann keine Anhänge).

### iOS-Besonderheiten

- `apple-touch-icon` 180×180 PNG im HTML (überschreibt die Manifest-Icons), dazu Manifest-Icons 192 und 512 px sowie maskable.
- iOS zeigt keinen Installationsdialog. Beim ersten Öffnen in Safari eine kurze Anleitung zeigen: Teilen-Symbol, «Zum Home-Bildschirm».
- Im Standalone-Modus gibt es keinen Zurück-Button des Browsers. Navigation vollständig in der App.
- `viewport-fit=cover` und `env(safe-area-inset-*)` für Notch und Home-Indikator.
- Tastatur auf dem iPad darf Felder nicht verdecken, Eingabefelder mindestens 16 px Schrift (sonst zoomt iOS hinein).

### Datenschutz (DSG)

- Personendaten (Namen, Telefon, E-Mail der Kunden, Fotos) bleiben auf dem Gerät und im versendeten PDF. Nichts geht an GitHub oder Dritte.
- Keine Analyse- oder Fehlerdienste von Drittanbietern.
- Bei Fotos darauf achten, dass Personen nicht unnötig im Bild sind (Hinweis im UI genügt).

## Vorgehen in Phasen

Jede Phase endet mit einer kurzen Testanleitung für Michi. Erst nach seinem OK weiter.

| Phase | Inhalt | Test durch Michi |
|---|---|---|
| 0 Analyse | Legacy-Datei lesen, Funktionen und Abschnitte auflisten, Zielstruktur und zwei PDF-Varianten vorschlagen. **Kein Code.** | Plan lesen und entscheiden |
| 1 PWA-Hülle | Formular in Dateien aufteilen, gleiche Funktionen und Gestaltung wie legacy, Manifest, Service Worker, Icons, Deployment auf GitHub Pages | Installation auf iPhone, iPad und S23 Ultra, Flugmodus, ausfüllen, unterschreiben |
| 2 Entwürfe | IndexedDB, Autosave, Liste «Meine Protokolle», duplizieren, löschen, abschliessen und sperren | App beenden, neu öffnen, alles noch da |
| 3 Fotos | Kamera und Galerie pro Mangel, Verkleinerung, Vorschau, Grössenanzeige | 10 Fotos aufnehmen, Grösse prüfen |
| 4 PDF und Teilen | PDF-Erzeugung mit Fotos und Unterschriften, Teilen-Menü, Rückfall mailto | Mail mit PDF aus Apple Mail, Outlook (iOS) und Gmail/Outlook (Android), PDF am PC und am iPhone öffnen |
| 5 Feinschliff | Update-Hinweis, leere Druckvorlage aus der App, Anleitung für Kollegen im README | Probeübergabe an einem echten Stand |

## Fertig ist es, wenn

- die App auf iPhone, iPad und Android installiert ist und im Flugmodus vollständig funktioniert,
- ein Protokoll mit Mängeln, Fotos, Nachbestellung und beiden Unterschriften in unter einer Minute als PDF in einer Mail liegt,
- das PDF auf PC, iPhone und Android identisch aussieht, alle Eingaben, Fotos und Unterschriften zeigt und der Gestaltung des Briefpapiers folgt,
- Inhalte, Gewerke und Rechtstexte dem Legacy-Stand vom 07.10.2026 entsprechen,
- ein Update ausgerollt werden kann, ohne dass Entwürfe verloren gehen.

## Stolpersteine aus den bisherigen Runden

- **Ohne JavaScript leer:** Ein HTML-Protokoll, das seine Daten erst per JavaScript anzeigt, sieht in der iPhone-Vorschau leer aus. Für Kunden deshalb das PDF als Hauptdokument.
- **Sperrzeitpunkt:** Beim erneuten Versand eines gesperrten Protokolls darf der Zeitstempel nicht neu gesetzt werden.
- **Schriften offline:** Google Fonts fiel ohne Netz auf Systemschriften zurück. Alles lokal einbetten.
- **Grosse Anhänge:** Base64 bläht um rund ein Drittel auf. Fotos verkleinern, Grösse anzeigen.
- **Umlaute:** `btoa()` wirft bei Umlauten einen Fehler, `TextEncoder` verwenden.
- **Breite Tabellen:** Lange, nicht umbrechende Texte haben früher das ganze Blatt verbreitert. `table-layout: fixed` und `min-width: 0` verwenden.
- **Vorgaben im Feld:** Placeholder mit Beispielwerten wurden als Vorgabe gelesen und mussten wieder raus.
- **Zwei Fassungen:** HTML und leere Druck-PDF sind auseinandergelaufen. Eine einzige Quelle für beides.

## Offene Entscheide für Michi

1. **Hosting und URL** (vor dem produktiven Einsatz). Privates GitHub-Konto oder kostenlose GitHub-Organisation für EVENOMENT, Adresse `github.io` oder eigene Subdomain der Firma (DNS über die externe IT).
2. **Was der Kunde erhält:** nur PDF (Empfehlung) oder PDF plus HTML-Datei.
3. **Allgemeine Fotodokumentation** zusätzlich zu den Mängelfotos, ja oder nein.
4. **PDF-Bibliothek** nach dem Vorschlag aus Phase 0.
5. **Juristische Gegenlesung** der Abnahmetexte (unabhängig von der App, vor breitem Einsatz).

## Quellen der technischen Annahmen

- Maximiliano Firtman, iOS PWA Compatibility, Stand 13.10.2026: <https://firt.dev/notes/pwa-ios/> (Service Worker ab iOS 11.3, Web Share 2.0 ab iOS 15, Manifest-Icons ab 15.4, apple-touch-icon überschreibt Manifest, kein gemeinsamer Speicher mit Safari, kein Installationsdialog)
- WebKit, Updates to Storage Policy: <https://webkit.org/blog/14403/updates-to-storage-policy/> (Quoten, Persistenz nach Heuristik, u. a. Home-Bildschirm-App)
- MDN, Navigator.share(): <https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share> (Transient Activation, NotAllowedError, PDF teilbar)
- GitHub Docs, GitHub's plans: <https://docs.github.com/en/get-started/learning-about-github/githubs-plans> (Pages mit GitHub Free nur für öffentliche Repos)
- Drucken aus Home-Bildschirm-Apps auf iOS: keine verlässliche aktuelle Quelle gefunden, deshalb PDF im Code (Konfidenz mittel).
