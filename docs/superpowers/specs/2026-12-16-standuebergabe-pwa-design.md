# Phase 0: Analyse und Plan, Standübergabeprotokoll als PWA

Stand 16.12.2026. Grundlage: `CLAUDE.md` (Briefing) und `legacy/Standuebergabeprotokoll_EVENOMENT.html` (Stand 07.10.2026, 781 Zeilen, 253 KB, davon rund 200 KB Base64). Es wurde kein Produktcode geschrieben. Zum Prüfen von Annahmen habe ich Schriften, Bilder und Texte aus der Legacy-Datei in einen Arbeitsordner extrahiert (nicht im Repo).

## 1. Kernaussage

Der Umbau ist wie im Briefing beschrieben machbar. Ich empfehle:

- **Vanilla JavaScript mit ES-Modulen, kein Build-Tool.** Dazu ein kleines Python-Skript, das die Precache-Liste des Service Workers samt Versions-Hash erzeugt (Konfidenz hoch).
- **Eine einzige Quelle für alle Texte und Strukturen** (`js/schema.js`): Formular, PDF und leere Druckvorlage lesen daraus. Damit läuft nichts mehr auseinander (Stolperstein «Zwei Fassungen»). Konfidenz hoch.
- **pdfmake** als PDF-Bibliothek (Konfidenz mittel, bis die Technik-Probe auf deinen Geräten bestanden ist).
- **Phase 1 in zwei Schritte teilen:** 1a Hülle mit Technik-Probe, 1b Formular. Installation, Kamera, PDF und Teilen aus der installierten iOS-App sind das grösste Risiko und sollen nicht erst in Phase 4 auffallen.
- **Abschliessen erzeugt das PDF einmal und legt es mit dem Datensatz ab.** Das Beweisdokument ändert sich danach nie mehr, auch nicht durch App-Updates.

## 2. Annahmen, die ich getroffen habe (bitte korrigieren)

1. Legacy-Datei ist inhaltlich massgebend. Wo Briefing und Code abweichen, gilt der Code (Tabelle in Abschnitt 3).
2. Die Nummerierung der Abschnitte bleibt wie im Code (01 bis 09).
3. Ein abgeschlossenes Protokoll wird nie wieder bearbeitbar. Korrekturen laufen über «Duplizieren».
4. Die App ist deutschsprachig, nur Hochformat-Layout muss auf Handy und Tablet sauber sein, Querformat darf einfach mitlaufen.
5. Mindestversionen: iOS und iPadOS 16.4 oder neuer, Android mit aktuellem Chrome. Das deckt Service Worker, Web Share mit Dateien und Manifest-Icons ab. Welche iOS-Version deine Geräte haben, kenne ich nicht.

## 3. Abweichungen zwischen Briefing und Legacy-Code

| # | Briefing | Legacy-Code | Vorschlag |
|---|---|---|---|
| 1 | Abschnitte 01 bis 08, Nachbestellungen ohne Nummer | 01 bis 09: 07 Nachbestellungen, 08 Abnahmeentscheid, 09 Unterschriften | Code übernehmen |
| 2 | Standdaten ohne Messe- und Abbaubeginn | Zusätzlich «Messebeginn (Datum)» und «Abbaubeginn (Info)» | übernehmen |
| 3 | Kontakte: Firma, Kontaktperson, Telefon, E-Mail | Zusätzlich Funktion (Kunde), «Mobile Projektleitung», «Ansprechperson Nachbestellungen» | übernehmen |
| 4 | 13 Gewerke A bis M («u. a.») | Bestätigt: 13 Gewerke, **71 feste Positionen**. K Drittleistungen / Subunternehmer, L Kundenmaterial und M Bestellungen beim Messeplatz stehen nicht im Briefing | alle übernehmen |
| 5 | Bemerkung pro Gewerk nicht erwähnt | Vorhanden, dazu «Bemerkungen zur Einweisung» | übernehmen |
| 6 | AGB-Bezüge: 1.4, 2.1, 2.2, 2.5, 2.8, 5.3, 6.1 bis 6.3, 9 | Zusätzlich Ziff. **2.10** (Leergut), **6.5** (Lieferant des Kunden) und **6.6** (Gebrauchsspuren, Priorität 3) | der Gegenlesung mitgeben |
| 7 | Keine eingegrauten Beispiele | Platzhalter «vor Messebeginn» im Feld Frist ist ein Beispielwert, der als Vorgabe gelesen werden kann. Weitere Platzhalter («Datum / Uhrzeit», «Eigene Position beschreiben», «Bemerkung zu …») sind Bedienhinweise | «vor Messebeginn» entfernen, Rest belassen. Dein Entscheid, ich ändere nichts eigenmächtig |
| 8 | Rechtsblock unverändert übernehmen | Satz «Das Protokoll wird in zwei Exemplaren erstellt.» passt nicht zu einem PDF | Text bleibt, Punkt kommt auf die Liste für die Gegenlesung |
| 9 | Sperrvermerk mit Zeitstempel | Text lautet «… gespeichert und ist schreibgeschützt. Drucken und Versenden sind weiterhin möglich.» Das beschreibt die HTML-Datei, nicht die App | neuer Text nötig, Vorschlag folgt in Phase 2, du entscheidest |
| 10 | `robots.txt` im Repo | Crawler lesen `robots.txt` nur im Wurzelverzeichnis der Domain. Unter `konto.github.io/repo/` wird sie ignoriert (Konfidenz hoch) | nur `<meta name="robots" content="noindex">`, das genügt |
| 11 | Schriften lokal einbetten | Die eingebetteten woff2 sind Latin-Teilmengen. Umlaute, « », ², × sind drin, **š ž č ć đ ő ł ą ę ğ ş fehlen**. Im Browser springt eine Systemschrift ein, im PDF entstehen sichtbare Lücken | Inter vollständig (Latin und Latin Extended-A) neu beschaffen, Lizenz OFL. Für Reem Kufi nicht nötig, die Schrift steht nur in festen Titeln |
| 12 | App-Icons aus dem Logo | Logo-PNG ist 1200 × 314 px, die Bildmarke darin nur rund 145 px breit. Für ein 512-px-Icon wird das unscharf | Vektor-Logo oder grössere Bildmarke aus dem CI-Manual (`_referenz/`, lokal) |
| 13 | Foto: Kamera und Galerie getrennt | Legacy nutzt ein Feld mit `capture` und `multiple`. Auf iOS öffnet `capture` direkt die Kamera, die Galerie fehlt (Konfidenz mittel) | zwei Buttons, wie im Briefing |
| 14 | Abschliessen sperrt | Im Legacy-Code sperrt nur die exportierte Kopie, das offene Formular bleibt bearbeitbar. Ausserdem werden Häkchen unter Schlüsseln wie `A0`, `A1` (Position in der Liste) und `unterlagen[3]` gespeichert | App: der Datensatz selbst sperrt. Positionen bekommen **feste IDs** (`A01`), sonst verschiebt eine spätere Ergänzung alte Protokolle |

## 4. Funktionsinventar der Legacy-Datei

| Funktion | Legacy | In der App | Phase |
|---|---|---|---|
| 31 Formularfelder (`data-k`), Datalist Veranstaltungsort | Vanilla JS, Objekt `S` | aus `schema.js` erzeugt | 1b |
| Checkliste 13 Gewerke, 71 Positionen, i.O. / Mangel / n.A., «Alle i.O.», «Alle n.A.», Zähler, eigene Positionen, Bemerkung | `renderCheckliste()` | wie Legacy, feste IDs | 1b |
| Anwesende, Schlüssel (4 Vorgaben), Unterlagen (9), Nachbestellungen | `renderAnw()` usw. | wie Legacy | 1b |
| Mängelliste mit Priorität 1 bis 3, Verantwortlich (5 Optionen), Fotos | Foto als Base64 im State, 1200 px, JPEG 0.72 | Fotos als Blob in IndexedDB, 1600 px | 1b ohne Fotos, 3 mit Fotos |
| Abnahmeentscheid (3 Varianten), Rechtsblock | Markup | Texte in `schema.js`, wortgleich | 1b |
| Unterschrift Kunde und EVENOMENT | Canvas, Maus und Touch | Pointer Events, PNG als Blob | 1b |
| Dateiname `JJMMTT_Messe_Kunde_Übergabeprotokoll` | `fileName()` | Logik 1:1 | 4 |
| Mailbetreff und Mailtext (Sie-Form, Notfallnummer) | `sendMail()` | Texte 1:1, Datum bleibt `08.12.2026` mit führender Null wie im Code | 4 |
| Sperre mit Zeitstempel, bleibt beim erneuten Versand | `buildFile()` | Datensatz wird gesperrt, `lockedAt` einmalig | 2 |
| Drucken / PDF | `window.print()` | PDF im Code | 4 |
| Speichern als HTML | Download | entfällt, ersetzt durch Entwürfe und PDF | 2 |
| Teilen | Web Share mit HTML-Datei | Web Share mit PDF, zweistufig | 4 |
| Auf- und Zuklappen | CSS-Klassen | wie Legacy | 1b |

## 5. Zielarchitektur

### 5.1 Dateien

```
index.html                  Einstieg, apple-touch-icon, meta noindex
manifest.webmanifest        start_url "./", scope "./"
sw.js                       Service Worker, relativer Pfad
sw-manifest.js              erzeugt von tools/build_precache.py (Dateiliste + Hash)
css/                        app.css (CI-Variablen aus Legacy), fonts.css
js/
  schema.js                 EINZIGE Quelle: Gewerke, Unterlagen, Felder, Rechtstexte, Mailtexte
  app.js                    Start, Navigation, Update-Hinweis
  db.js                     IndexedDB (Entwürfe, Fotos, PDFs), Migrationen
  form.js                   Formular aus schema.js erzeugen
  signature.js              Unterschriftenfeld
  photos.js                 Aufnehmen, verkleinern, Vorschau
  pdf.js                    PDF aus Datensatz (und leere Vorlage)
  share.js                  Teilen und mailto-Rückfall
vendor/                     pdfmake (min), Lizenzdateien
assets/                     Schriften (woff2 für die Oberfläche, TTF fürs PDF), Briefbogen JPEG, Logo, QR als SVG, Icons
tools/                      build_precache.py, check_texte.py
legacy/                     unverändert
```

### 5.2 Datenmodell (IndexedDB)

- Store `protokolle`: ein Datensatz je Protokoll, mit `id`, `schema` (Datenversion), `status` (`entwurf` oder `abgeschlossen`), `createdAt`, `updatedAt`, `lockedAt`, `fields`, `check` (nach ID), `notes`, `extra`, `anw`, `keys`, `unterlagen` (nach ID), `maengel`, `nachbest`, Unterschriften als PNG-Blob.
- Store `fotos`: `id`, `protokollId`, `mangelId`, `blob`, `bytes`, `caption`. Getrennt, damit die Liste «Meine Protokolle» schnell bleibt.
- Store `pdfs`: das beim Abschliessen erzeugte PDF.
- **Beim Abschliessen** werden die Klartexte aller Positionen und der Rechtstexte mit abgelegt (`snapshot`). Ein altes Protokoll zeigt dadurch immer, was damals unterschrieben wurde, auch wenn sich `schema.js` ändert.
- Datenbankversion und Migrationsfunktionen von Anfang an. `versionchange` schliesst offene Verbindungen, damit ein Update nicht blockiert.

### 5.3 Service Worker

- Precache der App-Hülle, Cache-Name = Hash der Dateiliste (von `tools/build_precache.py`). So kann man das Hochzählen der Version nicht vergessen.
- Kein automatisches `skipWaiting`. Neuer Service Worker bleibt «waiting», die App zeigt «Neue Version verfügbar» mit Button «Neu laden». Versionsnummer steht im Menü.
- Alte Caches werden beim Aktivieren gelöscht.

### 5.4 Hosting

| Option | Nutzen | Aufwand | Risiko |
|---|---|---|---|
| A. App im Repo-Wurzelverzeichnis, Pages von Branch `main` | einfach, wie im Briefing | gering | `legacy/`, `CLAUDE.md` und `docs/` sind dann öffentlich abrufbar |
| B. App in `app/`, Deployment per GitHub Actions (`deploy-pages`) | nur die App ist öffentlich, Prüfschritt für Precache-Liste möglich | mittel (eine Workflow-Datei) | Pages-Quelle muss auf «GitHub Actions» gestellt werden |

Ich würde **B** wählen (Konfidenz mittel). Beide Optionen setzen ein öffentliches Repo voraus, solange das Konto GitHub Free hat.

## 6. PDF

### 6.1 Varianten (Stand npm 16.12.2026)

| | pdfmake 0.3.16 | jsPDF 4.2.1 + autotable 5.0.9 |
|---|---|---|
| Prinzip | Dokument beschreiben, Bibliothek bricht um | alles von Hand positionieren |
| Eingebaut | Tabellenkopf wiederholen, Zeilen zusammenhalten, Hintergrund und Fusszeile pro Seite, Seitenzahl | Tabellen über autotable, sonst von Hand |
| Aufwand | tiefer | höher |
| Grösse min / gzip | 896 KB / 318 KB | 420 KB / 132 KB, dazu autotable |
| Pflege | 14 Releases 2026, letzter 4.12.2026 | letzter Release 17.3.2026 |
| Risiko | 0.3er-Linie jung | mehr eigener Layout-Code |

Empfehlung: **pdfmake.** `pdf-lib` fällt weg (letzter Release 2021).

### 6.2 Was das PDF aus dem Legacy-Druckstil übernehmen muss

- A4, Briefbogen als Vollseiten-JPEG (1653 × 2338 px, entspricht A4 bei 200 dpi, 66 KB) auf jeder Seite.
- Logo (1200 × 314 px PNG) nur auf Seite 1, 47.6 mm breit, 9.1 mm vom oberen Rand.
- Fusszeile auf jeder Seite: Adresszeile 8 pt, QR-Code als Vektor (25 × 25 Module, 14.7 mm) bei 166 mm von links.
- Ränder: links 29.2 mm, rechts 18 mm, oben 24 mm, unten 34 mm (Fusszeile).
- Titel in Reem Kufi Bold, Versalien. pdfmake kennt kein `text-transform`, die Versalien werden im Code gesetzt (das «Ü» ist in der Schrift enthalten).

### 6.3 Technik-Probe (Teil von Phase 1a)

Eine Testseite mit Muster-PDF: beide Schriften, Umlaute, « », Briefbogen, Logo, QR, eine Unterschrift, drei Testfotos. Messen: Erzeugungszeit, Dateigrösse, Teilen auf iPhone, iPad, S23 Ultra, Betreff und Text im Mailprogramm, Anzeige im Flugmodus.

## 7. Risiken

| Risiko | Wirkung | Gegenmassnahme | Konfidenz |
|---|---|---|---|
| `share()` mit PDF aus der installierten iOS-App verhält sich anders als erwartet (Betreff, Text, Empfänger) | Versand umständlicher | Technik-Probe in 1a. Empfänger lässt sich über Web Share nicht vorbelegen: Adresse in der App anzeigen und per Tipp kopieren | mittel |
| Fotos mit 48 MP (iPhone, S23 Ultra) sprengen die Canvas-Grenze von iOS | Foto leer oder App stürzt ab | `createImageBitmap` mit Zielgrösse, Test mit Maximalauflösung in Phase 3 | tief bis mittel |
| PDF mit 20 Fotos zu gross oder zu langsam | Ziel «unter einer Minute» verfehlt | 1600 px, JPEG 0.75, Gesamtgrösse anzeigen, Warnung ab 15 MB (meine Annahme, Mailserver oft 20 bis 25 MB) | mittel |
| PDF-Vorschau in der installierten iOS-App hat keinen Zurück-Button | Nutzer sitzt fest | Ansicht im Protokoll selbst, PDF nur über Teilen | mittel |
| Entwürfe gehen verloren (Adresse wechselt, Safari löscht Speicher) | Datenverlust | URL-Entscheid vor Einsatz, nur installierte App, Export als JSON | hoch |
| Update ändert Datenformat | alte Entwürfe unlesbar | Migrationen, Testdatensatz je Version | hoch |
| Alle Pages-Projekte eines Kontos teilen sich den Speicher-Origin | fremdes Projekt kann Daten lesen | eigene Organisation oder Subdomain | hoch |

## 8. Phasenplan mit Testanleitung

| Phase | Inhalt | Dein Test |
|---|---|---|
| 0 | dieses Dokument | lesen, Abschnitt 9 entscheiden |
| 1a | Repo-Gerüst, Pages, Manifest, Service Worker, Icons, Technik-Probe (PDF, Teilen, Kamera, IndexedDB, `persist()`) | App auf iPhone, iPad, S23 Ultra installieren, Flugmodus, Probe-PDF erzeugen und per Mail senden |
| 1b | Formular komplett nach Legacy (ohne Fotos, ohne Speichern) | ausfüllen, unterschreiben, Texte mit `tools/check_texte.py` gegen Legacy prüfen: 0 Abweichungen |
| 2 | IndexedDB, Autosave, Liste «Meine Protokolle», Duplizieren, Löschen, Abschliessen und Sperren | App beenden, neu öffnen, alles noch da. Abgeschlossenes Protokoll lässt sich nicht ändern |
| 3 | Kamera und Galerie pro Mangel, Verkleinerung, Gesamtgrösse | 10 Fotos aufnehmen, mindestens eines in voller Sensorauflösung |
| 4 | PDF mit allem, Teilen, mailto-Rückfall | Mail aus Apple Mail, Outlook iOS, Gmail und Outlook Android, PDF am PC und iPhone öffnen |
| 5 | Update-Hinweis, leere Druckvorlage, README für Kollegen | Probeübergabe an einem echten Stand |

## 9. Offene Entscheide für dich

| # | Frage | Meine Empfehlung | Konfidenz |
|---|---|---|---|
| 1 | Hosting, URL und Konto (vor produktivem Einsatz) | eigene GitHub-Organisation, später eigene Subdomain. Bis dahin nur Tests | hoch |
| 2 | Layout des Repos (5.4): A oder B | B | mittel |
| 3 | PDF-Bibliothek | pdfmake | mittel |
| 4 | Kunde erhält nur PDF | nur PDF | hoch |
| 5 | Allgemeine Fotodokumentation zusätzlich | erst nach Phase 3 entscheiden, Datenmodell lässt es offen | mittel |
| 6 | «Wiedereröffnen» eines abgeschlossenen Protokolls | nein, nur Duplizieren (ohne Unterschriften und Sperrzeit) | mittel |
| 7 | Abschliessen nur mit Prüfhinweis oder mit Pflichtfeldern | Hinweis (Abnahmeentscheid, beide Unterschriften, E-Mail Kunde), kein Zwang | mittel |
| 8 | Platzhalter «vor Messebeginn» entfernen | ja | hoch |
| 9 | Juristische Gegenlesung | Punkte aus Abschnitt 3 (Nr. 6, 8, 9) mitgeben | hoch |
| 10 | Vektor-Logo / Bildmarke für Icons | aus `_referenz/` liefern | hoch |

## 10. Quellen und Stand

- Legacy-Datei vom 07.10.2026, gelesen am 16.12.2026 (CSS, Markup, JavaScript vollständig).
- npm-Registry 16.12.2026: pdfmake 0.3.16 (4.12.2026), jsPDF 4.2.1 (17.3.2026), jspdf-autotable 5.0.9 (15.10.2026), pdf-lib 1.17.1 (6.11.2021), pdfkit 0.21.0 (20.11.2026).
- Funktionen im pdfmake-Bundle nachgeschlagen (Tabellenkopf wiederholen, Seitenhintergrund, `getBlob`, Schriften hinzufügen). Auf iOS noch nicht getestet.
- iOS- und Speicher-Verhalten: Quellen aus dem Briefing (Firtman 13.10.2026, WebKit Storage Policy). Nicht selbst auf Geräten geprüft.
