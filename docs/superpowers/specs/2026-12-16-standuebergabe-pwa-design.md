# Phase 0: Analyse und Plan, Standübergabeprotokoll als PWA

Stand 16.12.2026, Fassung 2 (nach Gegenprüfung). Grundlage: `CLAUDE.md` (Briefing) und `legacy/Standuebergabeprotokoll_EVENOMENT.html` (Stand 07.10.2026, 781 Zeilen, 253 KB, davon rund 200 KB Base64). Es wurde kein Produktcode geschrieben. Zum Prüfen von Annahmen habe ich Schriften, Bilder und Texte aus der Legacy-Datei in einen Arbeitsordner extrahiert (nicht im Repo).

Zeilenangaben «L123» beziehen sich auf die Legacy-Datei.

## 1. Kernaussage

Der Umbau ist wie im Briefing beschrieben machbar. Ich empfehle:

- **Vanilla JavaScript mit ES-Modulen, kein Build-Tool.** Dazu ein kleines Python-Skript, das die Dateiliste mit Inhalts-Hashes direkt in `sw.js` schreibt (Konfidenz hoch).
- **`js/schema.js` als einzige Quelle für alle Texte, IDs und Auswahllisten.** Die Darstellung (Formular, PDF, leere Druckvorlage) schreibe ich je Abschnitt von Hand. Ein vollständig aus dem Schema erzeugtes Formular wäre zu starr: Der Abnahmeentscheid hat ein Eingabefeld mitten im Satz (L358), der Rechtsblock fette Zwischentitel, die Mängel sind Karten mit Fotos (Konfidenz mittel).
- **pdfmake** als PDF-Bibliothek (Konfidenz mittel, bis die Technik-Probe auf deinen Geräten bestanden ist).
- **Phase 1 in zwei Schritte teilen** und die Update-Mechanik sowie den Autosave nach vorne ziehen (Abschnitt 8).
- **Unterschreiben ist der letzte Schritt.** Jede Änderung nach einer Unterschrift löscht beide Unterschriften. Abschliessen erzeugt das PDF einmal und legt es mit dem Datensatz ab.

## 2. Was ich von dir brauche, und was ich annehme

### 2.1 Entscheide, bevor Phase 1a startet

| # | Frage | Meine Empfehlung | Konfidenz |
|---|---|---|---|
| 1 | **Testbetrieb:** Das Repo ist privat. Pages mit GitHub Free braucht ein öffentliches Repo. Darf es für die Tests öffentlich werden (nach deiner Durchsicht von `CLAUDE.md`, `legacy/`, `docs/`)? Die URL bleibt Wegwerf, Entwürfe aus dem Testbetrieb gehen beim späteren Wechsel verloren. | ja, nur Test | hoch |
| 2 | **«Erledigt am» und «Sichtvermerk» in der Mängelliste** (L573, L574) werden erst nach der Übergabe ausgefüllt, wenn der Mangel behoben ist. Ein gesperrtes Protokoll lässt das nicht zu. Wie läuft das heute? | A: «Nachtrag», der nur anfügt, mit eigenem Zeitstempel und neuer PDF-Fassung, das Original bleibt unverändert. Alternativen: B: Folgeprotokoll über «Duplizieren», C: auf Papier vermerken. Ich plane A nach Phase 5 ein, wenn du es brauchst | hoch, dass das Problem real ist, mittel bei A |
| 3 | **PDF-Bibliothek** | pdfmake. Die Machbarkeitsprobe (6.3) war in Chromium erfolgreich, iOS bestätigt erst die Technik-Probe in 1a | mittel bis hoch |
| 4 | **Kunde erhält nur das PDF** | ja | hoch |

### 2.2 Annahmen (nur bei Einspruch melden)

1. Legacy-Datei ist inhaltlich massgebend. Wo Briefing und Code abweichen, gilt der Code (Abschnitt 3). Feldbeschriftungen kommen aus dem Code, das Briefing fasst sie nur zusammen («Mobile», «Kontaktperson vor Ort», «Lieferung bis», «Name in Blockschrift» u. a.).
2. Nummerierung der Abschnitte wie im Code (01 bis 09).
3. **Abgeschlossen heisst unveränderlich.** Kein Wiedereröffnen. Korrekturen laufen über «Duplizieren» (neues Protokoll).
4. **Duplizieren übernimmt nur Stammdaten:** Messe, Veranstaltungsort, Messebeginn und Abbaubeginn, Kundenfirma und Kontakt, EVENOMENT-Kontakte, Namen eigener Positionen. Nicht übernommen werden Halle, Standnummer, Standname, Projekt-Nr., Datum und Uhrzeit, Status, Mängel, Fotos, Nachbestellungen, Entscheid, Vereinbarungen und Unterschriften. Übernommene Häkchen oder ein vorgewählter Entscheid wären vorangekreuzte Rechtserklärungen.
5. **Reihenfolge Unterschriften:** Sobald eine Unterschrift vorhanden ist, löscht jede Änderung an Inhalt oder Entscheid beide Unterschriften (mit Rückfrage).
6. **Prüfhinweis statt Zwang beim Abschliessen:** Hinweis, wenn Abnahmeentscheid fehlt, eine Unterschrift fehlt, die E-Mail des Kunden fehlt oder wenn «Abnahme ohne Mängel» gewählt ist, obwohl die Checkliste «Mangel» enthält oder die Mängelliste Einträge hat. Abschliessen bleibt möglich.
7. **«Alle i.O.» überschreibt nicht mehr stillschweigend** gesetzte «Mangel» (L495): Es setzt nur Positionen ohne Status. Das ist eine Verhaltensänderung gegenüber Legacy, die ich dir zur Bestätigung vorlege.
8. **Neuer Mangel hat keine vorgewählte Priorität** (Legacy: Priorität 1, L761). Eine Vorgabe widerspricht dem Grundsatz «keine Vorgaben im Feld».
9. Dateiname: Datum in lokaler Zeit statt UTC (Legacy L622 nimmt UTC, zwischen 0 und 1 Uhr entsteht das Datum des Vortags). Ablauf sonst wie Legacy, auch der Rückfall auf den Standnamen, wenn die Kundenfirma fehlt (L623).
10. Leere Vorgabezeilen bei Schlüsseln und Anwesenden (L649, L650) fallen im PDF weg, wenn nur die Vorgabebezeichnung ausgefüllt ist.
11. Mindestversionen: iOS und iPadOS 16.4 oder neuer, Android mit aktuellem Chrome (Konfidenz mittel bis hoch). Deine Geräteversionen kenne ich nicht.

## 3. Abweichungen zwischen Briefing und Legacy-Code

| # | Briefing | Legacy-Code | Vorschlag |
|---|---|---|---|
| 1 | Abschnitte 01 bis 08, Nachbestellungen ohne Nummer | 01 bis 09: 07 Nachbestellungen, 08 Abnahmeentscheid, 09 Unterschriften | Code übernehmen |
| 2 | Standdaten ohne Messe- und Abbaubeginn | Zusätzlich «Messebeginn (Datum)» und «Abbaubeginn (Info)» | übernehmen |
| 3 | Kunde: Firma, Kontaktperson, Telefon, E-Mail. EVENOMENT: Projektleitung, Telefon, Bauleitung, Notfallnummer | Zusätzlich «Funktion» (Kunde) und «Ansprechperson Nachbestellungen» (EVENOMENT). «Mobile Projektleitung» ist das «Telefon» des Briefings | übernehmen |
| 4 | 13 Gewerke A bis M, «Drittleistungen» genannt | Bestätigt: 13 Gewerke, **71 feste Positionen**. Im Briefing fehlen L Kundenmaterial und M Bestellungen beim Messeplatz | alle übernehmen |
| 5 | Bemerkung pro Gewerk genannt | Vorhanden. Zusätzlich «Bemerkungen zur Einweisung» (L335), im Briefing nicht erwähnt | übernehmen |
| 6 | AGB-Bezüge: 1.4, 2.1, 2.2, 2.5, 2.8, 5.3, 6.1 bis 6.3, 9, Art. 367 und 370 OR | Zusätzlich Ziff. **2.10** (Leergut), **6.5** (Lieferant des Kunden), **6.6** (Gebrauchsspuren) und die Zeile «OR Art. 363 ff.» (L390) | der Gegenlesung mitgeben |
| 7 | Checkliste: «Alle i.O.» | Zusätzlich «Alle n.A.» (L463), im Briefing nicht genannt | übernehmen |
| 8 | Keine eingegrauten Beispiele | Platzhalter «vor Messebeginn» im Feld Frist ist ein Beispielwert. «Datum / Uhrzeit», «Eigene Position beschreiben», «Bemerkung zu …» sind Bedienhinweise | «vor Messebeginn» entfernen, Rest belassen. Dein Entscheid |
| 9 | Rechtsblock unverändert | «Das Protokoll wird in zwei Exemplaren erstellt.» passt nicht zu einem PDF | Text bleibt, Punkt kommt in die Gegenlesung |
| 10 | Sperrvermerk mit Zeitstempel | Text lautet «… gespeichert und ist schreibgeschützt. Drucken und Versenden sind weiterhin möglich.» (L706) Ebenso passen L258, L339 und L716 nicht zur App | Bedien- und Statustexte schreibe ich neu, Rechtstexte bleiben. Vorschläge zur Freigabe |
| 11 | `robots.txt` im Repo | Crawler lesen `robots.txt` nur im Wurzelverzeichnis der Domain, unter `konto.github.io/repo/` wird sie ignoriert (Konfidenz hoch) | nur `<meta name="robots" content="noindex">` |
| 12 | Schriften lokal einbetten | Die eingebetteten woff2 sind Latin-Teilmengen. Umlaute, « », ², × sind drin, **š ž č ć đ ő ł ą ę ğ ş fehlen** (mit fontTools geprüft). Im Browser springt eine Systemschrift ein, im PDF entstehen Lücken bei Namen wie «Čolić» oder «Łukasz» | Inter vollständig (Latin und Latin Extended-A) beschaffen, Lizenz OFL. Reem Kufi nicht nötig, steht nur in festen Titeln |
| 13 | App-Icons aus dem Logo | Logo-PNG 1200 × 314 px, die Bildmarke darin nur rund 145 px breit. Für ein 512-px-Icon zu unscharf | Vektor-Logo oder grössere Bildmarke aus dem CI-Manual (`_referenz/`, lokal) |
| 14 | Foto: Kamera und Galerie getrennt | Ein Feld mit `capture` und `multiple` (L577). Auf iOS öffnet `capture` direkt die Kamera ohne Galerie (Konfidenz mittel) | zwei Buttons |
| 15 | Abschliessen sperrt | Nur die exportierte Kopie ist gesperrt, das offene Formular bleibt bearbeitbar: `S.locked` wird im offenen Formular nie gesetzt | Der Datensatz selbst sperrt (2.2 Nr. 3) |
| 16 | Häkchen speichern | Schlüssel wie `A0`, `A1` (Position in der Liste) und `unterlagen[3]`. Eine spätere Ergänzung verschiebt alte Protokolle | **feste IDs** (`A01`), nie wiederverwenden |
| 17 | Unterschriftsdatum «Kalender und tippbar» | `type="date"` (L375, L382). Ob das auf iOS tippbar ist, hängt vom Gerät ab | auf den Geräten prüfen, sonst Textfeld mit Datumswähler |
| 18 | `Abnahme zurückgestellt` | Interner Wert heisst `verweigert` (L358) | neuer interner Name, hat keine Auswirkung auf Texte |
| 19 | – | Keine Plausibilitätsprüfung Checkliste gegen Mängelliste gegen Entscheid | Prüfhinweis (2.2 Nr. 6) |

## 4. Funktionsinventar der Legacy-Datei

| Funktion | Legacy | In der App | Phase |
|---|---|---|---|
| 31 Formularfelder (`data-k`), Datalist Veranstaltungsort | Vanilla JS, Objekt `S` | Texte aus `schema.js`, Darstellung von Hand | 1b |
| Checkliste 13 Gewerke, 71 Positionen, i.O. / Mangel / n.A., «Alle i.O.», «Alle n.A.», Zähler, eigene Positionen, Bemerkung | `renderCheckliste()` | wie Legacy, feste IDs | 1b |
| Anwesende, Schlüssel (4 Vorgaben), Unterlagen (9), Nachbestellungen | `renderAnw()` usw. | wie Legacy | 1b |
| Mängelliste mit Priorität 1 bis 3, Verantwortlich (5 Optionen), Fotos | Foto als Base64 im State, 1200 px, JPEG 0.72 | Fotos als ArrayBuffer in IndexedDB, 1600 px | 1b ohne Fotos, 3 mit Fotos |
| Abnahmeentscheid (3 Varianten), Rechtsblock | Markup | Texte in `schema.js`, wortgleich | 1b |
| Unterschrift Kunde und EVENOMENT | Canvas, Maus und Touch | Pointer Events, PNG | 1b |
| Dateiname `JJMMTT_Messe_Kunde_Übergabeprotokoll` | `fileName()` | Logik wie Legacy, lokales Datum | 4 |
| Mailbetreff und Mailtext (Sie-Form, Notfallnummer) | `sendMail()` | Texte 1:1, Datum bleibt `08.12.2026` mit führender Null wie im Code | 4 |
| Sperre mit Zeitstempel | `buildFile()` | Datensatz gesperrt, `lockedAt` einmalig | 2 (Sperre), 4 (PDF) |
| Drucken / PDF | `window.print()` | PDF im Code | 4 |
| Speichern als HTML | Download | entfällt, ersetzt durch Entwürfe, PDF und JSON-Export | 1b, 2 |
| Teilen | Web Share mit HTML-Datei | Web Share mit PDF, zweistufig | 4 |
| Auf- und Zuklappen | CSS-Klassen | wie Legacy | 1b |

## 5. Zielarchitektur

### 5.1 Dateien

```
index.html                  Einstieg, apple-touch-icon, meta noindex
manifest.webmanifest        start_url "./", scope "./"
sw.js                       Service Worker mit eingetragener Dateiliste und Hash (von tools/build_sw.py)
css/                        app.css (CI-Variablen aus Legacy), fonts.css
js/
  schema.js                 EINZIGE Quelle für Texte, IDs, Auswahllisten, Rechtstexte, Mailtexte
  app.js                    Start, Navigation, Update-Hinweis, Versionsanzeige
  db.js                     IndexedDB (Entwürfe, Fotos, PDFs), Migrationen, Export und Import
  form.js                   Abschnitte des Formulars
  signature.js              Unterschriftenfeld
  photos.js                 Aufnehmen, verkleinern, Vorschau
  pdf.js                    PDF aus Datensatz (und leere Vorlage)
  share.js                  Teilen und mailto-Rückfall
vendor/                     pdfmake (min), Lizenzdateien
assets/                     Schriften (woff2 für die Oberfläche, TTF fürs PDF), Briefbogen JPEG, Logo, QR als SVG, Icons
tools/                      build_sw.py, check_texte.py
legacy/                     unverändert
```

### 5.2 Datenmodell (IndexedDB)

- Store `protokolle`: `id`, `schema` (Datenversion), `status` (`entwurf` oder `abgeschlossen`), `createdAt`, `updatedAt`, `lockedAt`, `fields`, `check` (nach ID), `notes`, `extra`, `anw`, `keys`, `unterlagen` (nach ID), `maengel`, `nachbest`, Unterschriften mit je eigenem Zeitstempel samt Zeitzone.
- Store `fotos`: `id`, `protokollId`, `mangelId`, `data` (**ArrayBuffer**, nicht Blob: Blobs in IndexedDB waren in WebKit wiederholt fehleranfällig, Konfidenz mittel), `bytes`, `caption`.
- Store `pdfs`: das beim Abschliessen erzeugte PDF.
- **Beim Abschliessen** werden die Klartexte aller Positionen und der Rechtstexte als `snapshot` mitgespeichert. Ein altes Protokoll zeigt dadurch, was damals unterschrieben wurde, auch wenn sich `schema.js` ändert.
- Datenbankversion und Migrationsfunktionen von Anfang an. Bei `versionchange` schliesst die alte Verbindung, damit ein Update nicht blockiert.
- **Autosave** schreibt bei jeder Eingabe verzögert (Entprellung) und zwingend **vor dem Öffnen der Kamera** und bei `visibilitychange`. Grund: iOS kann die App während der Kamera beenden, der Start danach ist ein Kaltstart (Konfidenz mittel).

### 5.3 Service Worker und Updates

- Dateiliste und Hash der **Dateiinhalte** stehen direkt in `sw.js` (generiert von `tools/build_sw.py`). Eine separate Manifest-Datei könnte aus dem HTTP-Cache kommen (Pages liefert mit `max-age=600`), und ein Hash über die reine Dateiliste würde Inhaltsänderungen nicht erkennen.
- Precache mit `cache: 'reload'`, Cache-Name enthält den Hash, alte Caches werden beim Aktivieren gelöscht.
- Kein automatisches `skipWaiting`. Der neue Worker bleibt «waiting». Die App zeigt «Neue Version verfügbar». Der Button **«Neu laden» schickt `skipWaiting` und lädt bei `controllerchange` neu**; ein blosser Reload aktiviert den wartenden Worker nicht.
- `registration.update()` beim Start und bei jeder Rückkehr in die App (`visibilitychange`), weil die installierte iOS-App selten von sich aus nach Updates sucht (Konfidenz mittel).
- Versionsnummer im Menü.

### 5.4 Unterschreiben, Abschliessen, Nachtrag

1. Unterschriften stehen am Ende. Sobald eine vorhanden ist, löscht jede Änderung an Inhalt oder Entscheid beide Unterschriften (mit Rückfrage).
2. Abschliessen: Prüfhinweis, dann Sperre, `lockedAt` setzen, PDF erzeugen und mit dem Datensatz ablegen. Der Zeitstempel kommt von der Geräteuhr.
3. Der **Beweiswert entsteht durch den sofortigen Versand** (Mail mit Zeitstempel des Mailservers), nicht durch die Geräteuhr. Das gehört ins README für Kollegen.
4. Eine gezeichnete Unterschrift ist keine qualifizierte elektronische Signatur im Sinn von Art. 14 Abs. 2bis OR. Ob das für Abnahmeprotokolle genügt, gehört in die juristische Gegenlesung (Formfreiheit nach Art. 11 OR: mein Verständnis, Konfidenz mittel, nicht geprüft).
5. Nachtrag (falls Entscheid 2.1 Nr. 2 = A): fügt nur an, eigener Zeitstempel, neue PDF-Fassung, Original bleibt.

### 5.5 Hosting und Datenschutz

| Option | Nutzen | Aufwand | Risiko |
|---|---|---|---|
| A. App im Repo-Wurzelverzeichnis, Pages von Branch `main` | einfach, wie im Briefing | gering | `legacy/`, `CLAUDE.md`, `docs/` werden mit ausgeliefert |
| B. App in `app/`, Deployment per GitHub Actions | Seite liefert nur die App, Prüfschritt für die Dateiliste möglich | mittel | Pages-Quelle auf «GitHub Actions» stellen |

Korrektur zur ersten Fassung: Bei **beiden** Optionen ist das Repo öffentlich, solange das Konto GitHub Free hat. `CLAUDE.md`, `legacy/` und `docs/` liegen dann so oder so offen. B versteckt sie nur auf der Website, nicht im Repo. Ich empfehle deshalb **A** (Konfidenz mittel) und Inhaltsdisziplin im öffentlichen Repo: keine Kundendaten, nichts aus `_referenz/`, Durchsicht von `CLAUDE.md` vor dem Öffentlichmachen.

Ein privates Repo mit Pages bräuchte einen bezahlten Plan. Die Seite wäre trotzdem für alle mit dem Link erreichbar (mein Stand, Konfidenz tief, in der GitHub-Dokumentation zu prüfen).

Datenschutz (DSG):

- Das Briefing sagt «Nichts geht an GitHub». Genauer: Personendaten verlassen das Gerät nicht, aber GitHub sieht beim Laden der App die IP-Adresse (keine Protokolldaten).
- Daten liegen auf teils privaten Geräten. Aufbewahrung ist ungeregelt (Art. 6 Abs. 4 und Art. 8 DSG). Vorschlag fürs README: Gerätecode Pflicht, nach dem Versand und der Ablage im SharePoint Protokoll löschen, keine geteilten iPads. Die Liste zeigt ab einem einstellbaren Alter einen Löschhinweis.
- Fotos: Hinweis im UI, dass keine Personen im Bild sein sollen. Fotos aus `capture` landen nicht in der Mediathek des Geräts.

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

`pdf-lib` fällt weg (letzter Release 2021).

### 6.2 Was das PDF aus dem Legacy-Druckstil übernehmen muss

- A4, Briefbogen als Vollseiten-JPEG (1653 × 2338 px, entspricht A4 bei 200 dpi, 66 KB) auf jeder Seite.
- Logo (1200 × 314 px PNG) nur auf Seite 1, 47.6 mm breit, **33.1 mm von der Seitenoberkante** (im Altformular 24 mm Abstandshalter plus 9.1 mm Innenabstand). Bei 9.1 mm von der Kante läuft der obere Bogen des Briefpapiers durch das Logo. Der Titel steht 14 mm unter dem Logo.
- Fusszeile auf jeder Seite: Adresszeile 8 pt, QR-Code als Vektor (25 × 25 Module, 14.7 mm) bei 166 mm von links.
- Ränder: links 29.2 mm, rechts 18 mm, oben 24 mm, unten 34 mm.
- Titel in Reem Kufi Bold, Versalien. pdfmake kennt kein `text-transform`, die Versalien setze ich im Code (das «Ü» ist in der Schrift enthalten). Schriftgrössen aus dem `@media print`-Block des Legacy-CSS (siehe 6.3).

### 6.3 Ergebnis der Machbarkeitsprobe (Opus, Wegwerfcode, nur Chromium)

pdfmake 0.3.16 baut den Druckstil gut nach: Briefbogen auf jeder Seite, Logo nur auf Seite 1, QR als Vektor, Gewerke-Tabellen mit Statusmarken, Mangelkarten mit Fotos, Unterschriften, Sperrvermerk. Konfidenz **hoch für Chromium, mittel für iOS** (dort nichts getestet).

| Fall | PDF-Erzeugung | Foto-Bytes | PDF-Grösse | Seiten |
|---|---|---|---|---|
| 6 Mängel, 20 Fotos à 1600 px, 13 Gewerke | 0.5 s | 5.9 MB | 6.05 MB | 8 |
| dasselbe, CPU 4-fach gedrosselt (grobe Handy-Annäherung) | 2.3 s | 5.9 MB | 6.05 MB | 8 |
| Fotos erzeugen (Canvas, 20 Stück) | 1.4 s, gedrosselt 7.2 s | | | |

Von mir nachgeprüft: 8 Seiten und 6'054'986 Bytes stimmen, die Schriften sind eingebettet, 20 verschiedene Fotos liegen als unveränderte JPEG-Datenströme im PDF (keine Neukomprimierung), der Briefbogen liegt nur einmal im PDF. Die Zeit bis zum PDF ist für das Ziel «unter einer Minute» unkritisch.

Einschränkungen und Workarounds:

1. **Kein Schrift-Fallback.** Fehlende Zeichen erscheinen als leere Kästchen, auch in der Textsuche, ohne Warnung. Das bestätigt Abweichung 12: Inter vollständig einbinden. Zusätzlich ein kleiner Splitter, der Zeichen ausserhalb der Schrift in einen eigenen Textlauf mit Ersatzschrift setzt (Opus hat das mit einer Systemschrift getestet).
2. **Kein `text-transform`.** Versalien mit `toLocaleUpperCase('de-CH')` im Code.
3. **Fusszeilentext mit `absolutePosition` wurde nicht gedruckt** (das SVG schon). Text mit Abständen im Fluss der Fusszeile setzen.
4. **Zusammenhalt:** `unbreakable` gilt nur pro Knoten. Überschrift und Folgeblock gehören in einen gemeinsamen `unbreakable`-Stack. Ein Block, der grösser als eine Seite ist, wird still umgebrochen, ohne Fehler.
5. **Fotoraster selbst rechnen**, höchstens 3 pro Zeile (bei 4 Fotos liefen sie rechts aus dem Rand, im Testdokument noch sichtbar).
6. **Breiten zentral berechnen**, Tabellen-Padding kommt zu fixen Breiten dazu.
7. **Schriften einbinden:** Relative Pfade gehen nicht. Entweder virtuelles Dateisystem oder absolute URL. Ich nehme das Dateisystem: die Dateien einmal aus dem Service-Worker-Cache lesen und übergeben, dann braucht pdfmake zur Laufzeit keinen Abruf. Offline aus dem Cache ist nicht getestet.
8. **Hauptthread** ist bei der Erzeugung 0.5 s blockiert, gedrosselt 2.3 s. Ein Web Worker ginge (getestet), ist aber für den Anfang nicht nötig: Anzeige «PDF wird erstellt» genügt (Konfidenz mittel).
9. **Teilen:** `getBlob()` liefert in 0.3.16 ein Promise mit `application/pdf`, `new File(...)` funktioniert. `navigator.canShare` gibt es in headless Chromium nicht, das Teilen bleibt also ungetestet.

Zwei Masse, die in meiner Vorgabe falsch waren, und die richtige Regel:

- Der **Titel** hat im Druck-CSS 2.5 × 11 px = 27.5 px, das sind rund 20.6 pt. Ich hatte «35 pt» vorgegeben, das war die Bildschirmgrösse in px. Deshalb brach der Titel im Test um.
- Der **Beige-Hinweisblock** hat im Legacy-CSS einen linken Rand von **3 px** (rund 0.8 mm), nicht 3 mm.
- **Regel für Phase 4:** alle Grössen aus dem `@media print`-Block des Legacy-CSS nehmen (`--x:11px`, `--s:10px`, `--xs:9.5px`) und mit px × 0.75 in pt umrechnen. Damit entscheidet kein Schätzwert, sondern die bestehende Vorlage.

Empfohlene Struktur von `pdf.js`: (1) reine Funktion `buildDocDefinition(datensatz, assets)`, testbar ohne Browser. (2) Ein zentrales Mass- und Stilmodul (mm in pt, Ränder, Inhaltsbreite, Farben, Bausteine wie `abschnitt`, `feld`, `chip`, `mangelBlock`). (3) Schriften und Bilder einmal laden und übergeben. (4) Fotos beim Erfassen verkleinern und im PDF per Schlüssel verwenden, Schrift-Fallback und Versalien zentral. (5) Erst danach `getBlob()` und `File` fürs Teilen.

## 7. Risiken

| Risiko | Wirkung | Gegenmassnahme | Konfidenz |
|---|---|---|---|
| `share()` mit PDF aus der installierten iOS-App verhält sich anders als erwartet (Betreff aus `title`, Text, Empfänger) | Versand umständlicher | Technik-Probe in 1a. Empfänger lässt sich über Web Share nicht vorbelegen: Adresse in der App anzeigen und per Tipp kopieren | tief bis mittel |
| Fotos mit 48 MP (iPhone, S23 Ultra) sprengen Speicher oder Canvas-Grenze von iOS | Foto leer oder App stürzt ab | `createImageBitmap` mit Zielgrösse, Rückfall `img` plus Canvas wie Legacy (L594 bis L601), Test mit Maximalauflösung in Phase 3 | tief bis mittel |
| PDF mit 20 Fotos zu gross oder zu langsam | Ziel «unter einer Minute» verfehlt | 1600 px, JPEG 0.75, Gesamtgrösse anzeigen, Warnung ab 15 MB (meine Annahme, Mailserver oft 20 bis 25 MB), Zeitmessung in 1a | mittel |
| iOS beendet die App während der Kamera | Eingaben seit dem letzten Speichern weg | Speichern vor Kamera, Wiederaufnahme nach Kaltstart | mittel |
| **App-Icon vom Home-Bildschirm löschen löscht alle Daten der App** | Datenverlust | README, JSON-Export, abgeschlossene Protokolle sofort per Mail senden | hoch |
| Entwürfe gehen verloren (Adresse wechselt, Safari-Tab statt App) | Datenverlust | URL-Entscheid vor Einsatz, nur installierte App | hoch |
| Update ändert Datenformat | alte Entwürfe unlesbar | Migrationen, Testdatensatz je Version, Test mit offenem Entwurf | hoch |
| PDF-Vorschau in der installierten iOS-App hat keinen Zurück-Button | Nutzer sitzt fest | Ansicht im Protokoll selbst, PDF nur über Teilen | mittel |
| Alle Pages-Projekte eines Kontos teilen sich den Speicher-Origin | fremdes Projekt kann Daten lesen | eigene Organisation oder Subdomain | hoch |
| Blobs in IndexedDB fehleranfällig in WebKit | Fotos defekt | ArrayBuffer, Probe in 1a mit 20 Bildern und Geräteneustart | mittel |
| pdfmake ersetzt fehlende Zeichen still durch Kästchen | Namen mit š, č, ł unlesbar im PDF | Inter vollständig, Splitter mit Ersatzschrift, Testnamen in jeder Phase | hoch |
| Fotoraster oder Mangelblock bricht schlecht um | Fotos laufen aus dem Rand, grosse Leerflächen | höchstens 3 Fotos pro Zeile, Breiten zentral berechnen, Layout in Phase 4 mit 0, 1, 4 und 10 Fotos testen | hoch |

## 8. Phasenplan mit Testanleitung

| Phase | Inhalt | Dein Test |
|---|---|---|
| 0 | dieses Dokument | lesen, Abschnitt 2.1 entscheiden |
| 1a | Repo-Gerüst, Pages, Manifest, Service Worker **mit Update-Hinweis und Versionsanzeige**, Icons, Technik-Probe (PDF, Teilen, Kamera, IndexedDB, `persist()`) | App auf iPhone, iPad und S23 Ultra installieren, Flugmodus, Probe-PDF mit 20 Bildern erzeugen und per Mail senden, Gerät neu starten und prüfen, ob die Testdaten noch da sind, Update einspielen |
| 1b | Formular komplett nach Legacy, **mit Autosave eines Entwurfs** (Grundgerüst `db.js`) | ausfüllen, App beenden, neu öffnen. Texte mit `tools/check_texte.py` gegen Legacy prüfen: 0 Abweichungen bei den geschützten Texten (Gewerke, Unterlagen, Entscheid, Rechtsblock, Feldbeschriftungen). Freigegebene Abweichungen stehen in einer Liste |
| 2 | Liste «Meine Protokolle», Duplizieren (2.2 Nr. 4), Löschen, **JSON-Export und -Import**, Abschliessen und Sperren (noch ohne PDF), Unterschriften-Regel | Duplikat prüfen, abgeschlossenes Protokoll lässt sich nicht ändern, Änderung nach Unterschrift löscht beide Unterschriften, Update mit offenem Entwurf |
| 3 | Kamera und Galerie pro Mangel, Verkleinerung, Gesamtgrösse | 10 Fotos aufnehmen, mindestens eines in voller Sensorauflösung, App während der Kamera beenden |
| 4 | PDF mit allem, Abschliessen erzeugt und speichert das PDF, Teilen, mailto-Rückfall | Mail aus Apple Mail, Outlook iOS, Gmail und Outlook Android, PDF am PC und iPhone öffnen, Zeit bis zur Mail unter einer Minute |
| 5 | leere Druckvorlage, README für Kollegen mit Datenschutzregeln, Nachtrag (falls gewünscht) | Probeübergabe an einem echten Stand, Apple Pencil und iPad-Tastatur |

## 8a. Stand Phase 1a (16.12.2026)

Gebaut und in Chromium geprüft, wartet auf den Gerätetest durch dich: App-Hülle, Service Worker mit Update-Hinweis und Versionsanzeige, Icons, Technik-Probe (Gerät und Speicher, 20 Testbilder in IndexedDB, Kamera und Galerie, PDF, Teilen). Unabhängige Prüfung durch Fable 5.2: kein kritischer Fehler, zwei Korrekturen eingearbeitet.

Entscheide, die sich beim Bauen ergeben haben:

- Der Standardbranch des Repos ist `claude/clever-bell-0p5pgt` (erster gepushter Branch). GitHub Pages deployt direkt davon, ein `main` braucht es für die Tests nicht. `.nojekyll` sorgt dafür, dass Pages die Dateien unverändert ausliefert.
- `python3 tools/build_sw.py --label 1a` muss nach jeder Änderung an App-Dateien laufen. `--check` meldet veraltete Dateilisten und Dateien im Precache, die nicht committet sind.
- Gerätetest auf dem iPhone 11 (Safari 27.2, installierte App, 17.12.2026): Installation, Offline-Start, dauerhafter Speicher und «Teilen» mit PDF-Anhang in Outlook funktionieren, die Foto-Vorschau steht aufrecht. Befunde: Outlook nimmt als Betreff die erste Textzeile (der Titel wird ignoriert), der JPEG-Encoder von Safari erzeugt bei Qualität 0.75 rund 767 KB je Testbild (Chrome 300 KB), das Logo stand zu hoch im Bogen des Briefpapiers. Dazu ein Update mit Betreff als erster Zeile, Fotoverkleinerung auf Zielgrösse 350 KB mit stufenweiser Qualität, Bericht im lokalen Speicher, Safari-Version statt der eingefrorenen iOS-Version und Logo bei 33.1 mm. Nicht getestet: Apple Mail (kein Gerät), Android, 48-Megapixel-Fotos.
- Offen für Phase 4: Zeichen-Ersatz im PDF braucht `normalize('NFC')`, der Dateiname des PDFs folgt dem Altformular mit «Ü».
- Offen für Phase 1b und später: Update-Hinweis fest am Bildschirmrand, mehrere Fenster auf Android, IndexedDB-Verbindung bei Fehlern neu öffnen.

**Phase 1a abgeschlossen am 17.12.2026.**

- Bestätigt auf dem iPhone 11 (Safari 27.2, installierte App): Installation, Offline-Start, dauerhafter Speicher, 20 von 20 Testbildern nach dem Neustart, Foto aufrecht, «Teilen» mit PDF-Anhang in Outlook, Update beim Kaltstart ohne «Neu laden».
- Bestätigt auf dem Galaxy S23 Ultra (Chrome 159, installierte App): Installation, Kamera (97 KB bei 1600 px), PDF in 0.5 s, «Teilen» mit richtigem Betreff, Logo unterhalb des Bogens.
- **Nicht bestätigt und mitgenommen:** iPad (nicht getestet), Apple Mail (kein Gerät), 48-Megapixel-Fotos (Phase 3), Android im Flugmodus mit Neustart-Prüfung, Fotogrösse echter Fotos auf Safari, Betreff in Outlook auf iOS nach dem Update.

## 8b. Robustheit des Formulars (Recherche vom 17.12.2026)

Auf Wunsch wurden typische Fehler von Formular-PWAs recherchiert (Dunkelmodus, Tastatur, Zoom, Datumsfelder, schmale Bildschirme, Drehen, Lebenszyklus). Quellen: Chrome for Developers (Auto Dark Theme, Viewport), web.dev und MDN (`color-scheme`), WebKit-Bugzilla und Apple-Foren, Can I use, Samsung-Entwicklerforum. Abruf nur über Suchauszüge, Primärseiten waren im Netz der Sitzung gesperrt. Nicht belegt sind gekennzeichnet.

**Entscheide:**

- **Das Formular bleibt bewusst hell** (`<meta name="color-scheme" content="only light">` und `color-scheme: only light`). Gründe: PDF, Briefpapier, Logo und Unterschrift sind hell, Chrome Android dunkelt helle Seiten sonst selbst ab (Chrome 141 invertierte im Oktober 2025 fälschlich Bilder und QR-Codes), ein eigenes Dunkel-Theme verdoppelt die Tests. Konfidenz hoch für Chrome und Safari, mittel für Samsung Internet (v24 ignorierte das Meta-Tag, ab v25 soll es wirken). Android deshalb über Chrome installieren.
- `theme-color` und Manifest `theme_color` sind das helle CI-Weiss `#E7E6E6`, alle Eingabefelder haben explizite Farben.
- **`autocomplete="off"` in allen Feldern.** Abweichend von der Empfehlung der Recherche (`name`, `tel`): Das Gerät gehört der Mitarbeiterin oder dem Mitarbeiter, nicht dem Kunden, Autofill würde die eigenen Kontaktdaten in Kundenfelder schreiben. Dazu `inputmode`, `autocapitalize`, `autocorrect`, `spellcheck` je Feld.
- Speichern bei `visibilitychange` (hidden), `pagehide` und entprellt nach 500 ms. Während einer Wortvorschlags-Komposition (Gboard) wird erst am Ende gespeichert, fokussierte Felder werden nie neu gezeichnet (Test auf Cursorsprung).
- Datums- und Zeitfelder erhalten einen Löschknopf (iOS bietet oft keinen). Werte werden nicht mit `new Date('2026-12-17')` gelesen (UTC-Falle).
- Tabellen werden unter 560 px zu Karten (vorher 32 px breite Felder bei 320 px). Tippziele auf Touch mindestens 44 px, `touch-action: manipulation`, `overscroll-behavior-y: contain`, `text-size-adjust: 100%`, Safe-Area, `interactive-widget=resizes-content`.

**Erst später:** `details/summary` für die Gewerke, `aria-live` für Meldungen, Scroll-Position und offene Gewerke je Entwurf, Hinweis auf PDF-Versand wenn `persist()` auf iOS `false` liefert.

**Nur auf echten Geräten prüfbar (Testanleitung):** Dunkelmodus auf iPhone und iPad, Chrome «Dunkles Design für Websites» und Samsung Internet auf dem S23, Statusleiste und Home-Indikator im Hoch- und Querformat, Tastatur (Feld unten antippen, Tastatur schliessen, iPad schwebend und angedockt, Hardware-Tastatur Tab-Reihenfolge), Tastaturtyp je Feld ohne Zoom, Unterschrift mit Finger, Apple Pencil und Handfläche, Systemschrift gross, App mitten im Tippen wegwischen, Autofill, Pull-to-Refresh und Doppeltipp.

## 8c. Stand Phase 1b (17.12.2026)

Gebaut und in Chromium geprüft (120 Unit-, 49 Python-, 14 E2E-Tests, 0 Textabweichungen), live unter der Pages-Adresse bestätigt, wartet auf den Gerätetest: Formular mit allen neun Abschnitten des Altformulars (13 Gewerke, 71 Positionen, Mängel, Nachbestellungen, Abnahme mit Rechtstext, Unterschriften), Autosave eines Entwurfs, Unterschriftenfeld, Schema mit allen Texten und fester IDs, Textprüfung `tools/check_texte.py`. Unabhängige Prüfung durch Fable 5.2: kein kritischer Fehler, sieben Funde behoben (Ladefehler, Komposition, Doppelaufruf, Leeren, Zeitstempel der Unterschrift, `persist()`, Textprüfung).

Zurückgestellt: zwei Instanzen derselben App auf Android (Web Locks, Phase 2), Zugänglichkeit (Beschriftungen der Auswahlgruppen, Statusmeldungen), Fehlertext nach Fehlerart, hartcodierte Texte ins Schema.

Nicht auf Geräten bestätigt: alles auf iPhone, iPad und Android (Tastatur, Unterschrift mit Finger und Pencil, Drehen, Dunkelmodus, Systemschrift), Verhalten des Speichers beim Beenden der App.

## 8d. Neue Phasenfolge (Entscheid vom 17.12.2026)

Nach dem Gerätetest der Phase 1b fehlten die Knöpfe «Speichern» und «Teilen». Auf Wunsch wird **PDF und Teilen vorgezogen**, damit eine erste echte Übergabe möglich ist:

| Phase | Inhalt |
|---|---|
| 2 (neu) | PDF aus dem Formular mit allen Abschnitten und beiden Unterschriften, Knöpfe «Jetzt speichern», «PDF erstellen», «Teilen», «PDF herunterladen», «Mail mit Text öffnen». Das PDF trägt bis zum Abschliessen den Vermerk «Entwurf». |
| 3 | Fotos pro Mangel (Kamera und Galerie, Verkleinerung), Fotos im PDF |
| 4 | Liste «Meine Protokolle», Duplizieren, Abschliessen und Sperren (das PDF wird beim Abschliessen einmal erzeugt und abgelegt) |
| 5 | Feinschliff, leere Druckvorlage, README für Kollegen, Nachtrag (falls gewünscht) |

## 8e. Stand Phase 2 (17.12.2026)

Gebaut: PDF aus dem Formular (pdfmake, Briefbogen, alle Abschnitte 01 bis 09, beide Unterschriften, Entwurfsvermerk mit Stand), Block «PDF und Versand» unter den Abschnitten und die Knöpfe «Jetzt speichern» und «Zum PDF» oben. Teilen läuft in zwei Schritten (erst «PDF erstellen», dann «Teilen» als eigener Tipp), dazu «PDF herunterladen» und «Mail mit Text öffnen» (Anhang von Hand).

Entscheide und Verhalten:

- Das PDF liegt nur im Arbeitsspeicher. Ändert sich das Protokoll danach, sind Teilen, Herunterladen und Mail gesperrt, bis ein neues PDF erstellt ist. Massgebend ist der Inhalt (Fingerabdruck), nicht jedes Änderungsereignis.
- Leere Mängel, leere Nachbestellungen, leere Anwesende und Schlüssel ohne Eingabe fallen im PDF weg. Eine unbrauchbare Unterschrift wird weggelassen und in den Prüfhinweisen als fehlend gemeldet.
- Prüfhinweise blockieren nichts: kein Abnahmeentscheid, fehlende Unterschriften, fehlende E-Mail des Kunden, Widerspruch «ohne Mängel», Mängel ohne Priorität, mehr Mängel in der Checkliste als in der Mängelliste.
- Hängt das Speichern, wartet «PDF erstellen» und «Jetzt speichern» höchstens 3 Sekunden. Das PDF entsteht dann aus dem Stand auf dem Bildschirm.
- Dateiname, Betreff und Mailtext wie im Altformular. Beim Teilen steht der Betreff zusätzlich als erste Textzeile (Outlook iOS).

Nachbesserung nach den ersten Gerätetests (17.12.2026): Die Testmails zeigten drei Verhalten beim Teilen. iPhone-Outlook nimmt die erste Textzeile als Betreff (Zeile nötig). Das S23 setzt den Betreff aus dem Titel (die Zeile stünde doppelt im Text). Das Windows-Teilen-Menü übernimmt weder Titel noch Zeile (Betreff leer). Deshalb steht die Betreffzeile nur noch auf Apple-Geräten im geteilten Text. Dazu zeigt die PDF-Karte den Betreff mit dem Knopf «Betreff kopieren», beide Kopierknöpfe sind bei veraltetem PDF gesperrt. Ungeprüft: Gmail und Samsung E-Mail auf Android, Apple Mail auf dem iPhone, iPad, Mac.

Computer (Meldung vom Laptop, neues Outlook): Das Teilen-Menü setzt den geteilten Text unter die Signatur und lässt den Betreff leer. Auf Windows, Linux und Mac ohne Touch heisst der Knopf deshalb «PDF laden und Mail öffnen»: Er lädt das PDF herunter und öffnet die Mail mit Empfänger, Betreff und Text (Ablauf wie im Altformular), das PDF wird von Hand angehängt. «Teilen» bleibt als zweiter Weg. Ob das neue Outlook den Mailtext dann oberhalb der Signatur setzt, ist ungeprüft (Konfidenz mittel).

Prüfung: 198 Unit-Tests, 57 pytest, 18 E2E-Szenarien (Chromium), `check_texte` ohne Abweichung. Unabhängige Prüfung durch Fable 5.2: keine kritischen Funde, vier wichtige behoben, elf geringe zurückgestellt (Ledger). Beim Gesamtlauf kam ein Fehler aus Phase 1b ans Licht: Der verzögerte Scroll zum fokussierten Feld sprang zu einem Feld ohne Fokus und riss die Seite mitten im Unterschreiben weg. Behoben.

Nicht geprüft: iOS und Android (Teilen in Outlook, Gmail, Apple Mail, Download in der installierten iOS-App, Dateiname mit «Ü»), Aussehen des PDF auf echten Geräten.

## 8f. Stand Phase 3 (17.12.2026)

Gebaut: Fotos pro Mangel mit zwei Knöpfen («Foto aufnehmen» mit `capture`, «Foto wählen» mit Mehrfachauswahl), Verkleinerung auf 1600 px und höchstens 350 KB (Qualitätsleiter 0.75 bis 0.45, Rückfall für sehr grosse Bilder über die Zielgrösse beim Dekodieren), Vorschau, Bildunterschrift, Entfernen, Gesamtgrösse mit Warnung ab 15 MB und Hinweis «Bitte keine Personen fotografieren». Datenmodell Version 2: `m.fotos` im Protokoll (Metadaten und Bildunterschrift), Bilddaten als ArrayBuffer im Store `fotos` (Datenbankversion 2, Migration ergänzt die Fotoliste). Im PDF stehen die Fotos unter dem Mangel (höchstens drei pro Zeile, unverändert als JPEG, Label «MANGEL n FOTOS»), fehlende oder beschädigte Bilder als Platzhalter «Foto nicht verfügbar» mit Hinweis in der PDF-Karte.

Entscheide: Die Bildunterschrift liegt im Protokoll, nicht im Foto-Store (Autosave, Fingerabdruck und Duplizieren erfassen sie dann ohne Sonderweg). Eine allgemeine Fotodokumentation neben den Mängelfotos ist nicht gebaut (Briefing: nur Vorschlag). Bilder werden nur gelöscht, wenn das Protokoll ohne den Verweis wirklich gesichert ist, verwaiste Bilder räumt das Öffnen auf. Beim Verlassen mitten in einer Serie wird das laufende Foto noch fertig gespeichert, die übrigen entfallen. Mangelkarten mit Fotos dürfen über die Seite laufen (sonst belegt jeder Mangel mit Foto fast eine Seite).

Gegenprüfung (Fable, vier Blickwinkel mit Gegenbeweis): keine kritischen Funde, vier Gruppen wichtiger Funde behoben (Serie beim Ansichtswechsel, Liste ohne Neuaufbau, Löschen bei fehlgeschlagenem Speichern, Fokus beim Tippen). Zurückgestellt (gering): «Foto entfernen» ohne Rückfrage, abgeschnittenes JPEG wird als halb weisses Foto gespeichert, 200-Megapixel-Fotos (nur auf dem Gerät prüfbar), Datenbank-Upgrade mit zweitem Tab der alten Version, Foto-Seitenumbruch bei mehr als drei Fotos am Seitenende, Titel «06 Mängelliste» allein auf einer Seite bei hoher erster Karte, schmaler Platzhalter bei extremem Hochformat, Android-Tablet in Desktop-Ansicht gilt als Computer.

Nicht geprüft: iOS und Android (Kamera, Galerie, HEIC, 48 und 200 Megapixel, Speicherverbrauch, Dateigrösse echter Fotos auf Safari).

## 8g. Stand Phase 4 (17.12.2026)

Gebaut: Liste «Meine Protokolle» (neueste zuerst, Status Entwurf oder Abgeschlossen, Anzahl Mängel und Fotos), Öffnen, Duplizieren (nur Stammdaten und eigene Positionen, mit Hinweis), Löschen mit Rückfrage, «Als Datei sichern» und «Protokoll aus Datei laden» (JSON, Import legt immer ein neues Protokoll an). «Protokoll abschliessen» mit Rückfrage und Prüfhinweisen: Das Protokoll wird eingefroren (Status, Sperrzeitpunkt, Snapshot der Klartexte), das PDF aus dem eingefrorenen Stand erzeugt und beides in einer Transaktion abgelegt. Ein abgeschlossenes Protokoll ist schreibgeschützt, zeigt den Sperrvermerk (auch im PDF) und bietet immer das beim Abschliessen erzeugte PDF an, nie ein neu erzeugtes. Datenbankversion 3 (Store «pdfs»). Unterschriften-Regel (Spec 2.2 Nr. 5): Nach der Unterschrift löscht jede Änderung des Inhalts beide Unterschriften, nach Rückfrage; «Abbrechen» stellt den früheren Stand wieder her. Zwei Fenster auf demselben Entwurf: Das erste bearbeitet, jedes weitere liest nur (Web Locks).

Entscheide: Abgeschlossene Protokolle lassen sich löschen (nach Rückfrage mit Hinweis, das PDF vorher zu verschicken und abzulegen). Der Import prüft Struktur, Unterschriften (nur eingebettete PNG), PDF (Kopf «%PDF-»), Dateiname und Sperrzeitpunkt. Eine Sicherung über 60 MB wird nicht erzeugt, weil sie sich nicht mehr laden liesse. «Formular leeren» behält die Kennung des Protokolls (Adresse und Fenstersperre bleiben), löscht Fotos und PDF in einer Transaktion. Beim Abschliessen wird nichts verändert, was der Nutzer nicht bestätigt hat: Das Formular ist von Beginn an gesperrt (auch «Formular leeren» und neue Fotos), laufende Foto-Verarbeitung verhindert das Abschliessen mit einer Meldung, fehlende Bilder und ersetzte Zeichen müssen vor dem endgültigen PDF bestätigt werden und bleiben beim PDF vermerkt. Das Speichern von Entwurf und Abschluss prüft «abgeschlossen» in derselben Transaktion wie das Schreiben.

Nachtrag auf Wunsch (17.12.2026): Neben «Duplizieren» (gleicher Kunde, nächste Messe: Messe, Ort, Termine, Kundendaten, EVENOMENT-Kontakte und Namen eigener Positionen bleiben) gibt es auf der Karte «Für anderen Kunden». Sie übernimmt Messe, Ort, Termine und die EVENOMENT-Kontakte, lässt Kundendaten, Stand und eigene Positionen leer. So lassen sich mehrere Kunden an einer Messe nacheinander vorbereiten, jeder Entwurf bleibt dank Autosave in der Liste. Annahme: Eigene Positionen gehören zum einzelnen Stand und werden darum nicht übernommen.

Gegenprüfung (Fable, vier Blickwinkel mit Gegenbeweis, 33 Funde): keine kritischen Funde. Behoben: Foto geht beim Abschliessen verloren (Nr. 0, 6), fehlende Bilder und ersetzte Zeichen unbemerkt im endgültigen PDF (1), Leeren und Ansichtswechsel während des Abschliessens (2), nicht atomare Prüfung in der Datenbank (3, 26), hängendes Speichern blockiert das Abschliessen (4), beschädigtes PDF wird als Datei angeboten (5), Abbruch der Rückfrage wirft an den Seitenanfang (7), «Leeren» mit stehengebliebener Adresse und Sperre (15, 25) und mit altem Unterschriftenstand (9), Abbruch bei «+ Mangel erfassen» (10), nicht freigegebene Sperre (12), Löschen eines in einem anderen Fenster geöffneten Entwurfs (13, 14), Import mit beliebigem PDF, Namen, Unterschrift und Struktur (16, 19, 20), sichtbares Dateifeld (18), Knöpfe ohne eindeutigen Namen und verlorener Fokus nach dem Löschen (23), Sicherung über der Ladegrenze (22), Wechsel der Ansicht ohne Laufprüfung (21), Testlücken bei Zeitzone, Import und Schreibschutz (27 bis 29), feste Texte im Code (32, ausser zwei Fehlermeldungen der Datenbank).

Zurückgestellt: Rückfrage zu den Unterschriften erscheint bei einem Foto, das nach dem Verlassen des Formulars fertig wird (11, gering). Verwaiste Bilder nach einem abgebrochenen Import räumt nur das Öffnen des jeweiligen Protokolls auf, ein globales Aufräumen fehlt (24, gering). Jeder Tipp auf «Neues Protokoll» legt sofort einen leeren Entwurf an (31, Unordnung in der Liste). Der Snapshot wird gespeichert, aber nirgends gelesen, sein Test prüft nur Stichproben (30). Ein Entwurf, der in einem anderen Fenster gelöscht wird, kann beim nächsten Tippen dort ohne Bilder wieder erscheinen, wenn das Fenster keine Web Locks kennt (13, ohne Web Locks nicht ausschliessbar).

Auf dem Gerät zu prüfen: Verhalten von `window.confirm` in der installierten iOS-App (Rückfragen zum Abschliessen, Löschen, zu den Unterschriften; wird eine Rückfrage unterdrückt, gilt sie als «Abbrechen», die sichere Richtung) (8). «Als Datei sichern» ist ein Download-Link; ob iPhone und iPad in der installierten App daraus eine Datei im Ordner «Dateien» machen, ist offen (17). Web Locks in der installierten App.

## 8h. Stand Phase 5 (17.12.2026)

Gebaut: Die leere Druckvorlage entsteht aus derselben Quelle wie das ausgefüllte PDF (`buildDokument` mit `vorlage: true`, `erzeugeVorlagePdf`), 12 Seiten A4, rund 180 KB, Schriften eingebettet, Dateiname `Standuebergabeprotokoll_EVENOMENT_leer.pdf`. Alle Texte, Gewerke, Positionen, Unterlagen, Abnahmevarianten und der Rechtstext stammen wortgleich aus `js/schema.js`. Schreibflächen für Handschrift (mindestens 8 mm hoch, Rahmen und Linien wie im ausgefüllten PDF), Statuskästchen je Position, je Gewerk drei Leerzeilen und eine Bemerkungszeile, sechs leere Mängelkarten, vier Anwesende, Schlüssel mit zwei Leerzeilen, sechs Nachbestellungszeilen, acht Zeilen für «Weitere Vereinbarungen / Vorbehalte», leere Unterschriftenboxen. Der Knopf «Leere Druckvorlage» steht in «Meine Protokolle» und im Menü (eigene Ansicht). Die Technik-Probe ist entfernt (Code, Stylesheet, Tests), ihre Datenbank wird beim Start gelöscht, `#probe` führt auf die Startseite. Neu sind `robots.txt` und das README für Anwenderinnen, Anwender und Entwickler (mit Prüfung gegen die App im Test).

Abweichungen vom Plan: Die Vorlage wird wie das PDF eines Protokolls in zwei Schritten erzeugt (erst «Leere Druckvorlage», dann «Teilen» oder «PDF herunterladen»), weil `share()` eine frische Nutzeraktion braucht und die Erzeugung eine Sekunde dauert. Die Mängelkarte der Vorlage ordnet ihre Felder anders an als die ausgefüllte (Priorität in der ersten Zeile), damit «Sichtvermerk» nicht mitten im Wort umbricht und sechs Karten in zwölf Seiten passen. Die Statuslegende zeigt leere Kästchen statt farbiger Marken. Der neue Übergabetermin hat eine lange Linie. Das Feld «Verantwortlich» bleibt leer (die Vorgabe «EVENOMENT AG» ist nicht vorgedruckt). Standtyp und Ortsvorschläge sind keine Ankreuzfelder.

Gegenprüfung (Fable, vier Blickwinkel mit Gegenbeweis, 13 Funde): keine kritischen Funde. Behoben: Das README liess das Entwurfs-PDF an den Kunden gehen statt des abgeschlossenen (wichtig), zu kurze Linie beim neuen Übergabetermin, fehlende Abstände in der Ansicht «Leere Druckvorlage», Wettlauf zwischen «Formular leeren» und «Protokoll abschliessen», zwei verlorene Testfälle zum Teilen, vier Testlücken der Vorlage (Sichtbarkeit von Kästchen und Rahmen, Beschreibungsfeld, Fremdtext), toter Code der Probe in `js/foto.js` (`shrinkImage`), ungenauer Satz im README zur Speicheranzeige. Hinweis ohne Handlung am Code: Bei zwei frühen Commits, die über die GitHub-Oberfläche entstanden, steht eine private E-Mail-Adresse als Autor. Das lässt sich nur durch Umschreiben des Verlaufs ändern und ist ein Entscheid der Kontoinhaberin oder des Kontoinhabers.

Auf dem Gerät zu prüfen: Ausdruck der Vorlage auf einem Schwarzweissdrucker (Linien sind hellgrau `#BCBBBB`, Kästchen dunkler), Teilen der Vorlage aus der installierten App (iPhone, iPad, Android), «Als Datei sichern» und die Rückfragen in der installierten iOS-App (siehe 8g).

Nachtrag auf Wunsch (18.12.2026): Die Auswahl «Verantwortlich» bei einem Mangel enthält direkt nach «EVENOMENT AG» neun Personen von EVENOMENT (`PERSONEN_EVENOMENT` in `js/schema.js`, Reihenfolge wie vorgegeben). Gespeichert wird «Name, Mobilnummer», im PDF steht dasselbe, die Nummer bricht nie mitten durch. Bei Stefan Rutishauser steht nur der Name, weil seine Nummer in der Quellliste als privat markiert (P) ist. Die Liste aus dem Altformular bleibt unverändert (check_texte). Das Feld «Verantwortlich» hat in der Mängelkarte eine eigene Zeile, darunter steht «Im PDF steht: …», weil die Auswahl auf dem Telefon die ganze Nummer nicht immer zeigt. Die Namen und Geschäftsmobilnummern liegen damit im öffentlichen Code und Git-Verlauf (Entscheid vom 18.12.2026); wechselt das Hosting auf eine nicht öffentliche Adresse, gehört die Liste in eine nicht eingecheckte Datei.

Nachtrag auf Wunsch (18.12.2026): Jede Auswahl (Standtyp, Gewerk und Verantwortlich bei einem Mangel) lässt sich von Hand ausfüllen. Die Liste hat als letzten Eintrag «Andere, von Hand eintragen», der ein Textfeld öffnet. Gespeichert wird immer der Text selbst, nie der interne Wert; ein gespeicherter Text ausserhalb der Liste erscheint beim Öffnen als «Andere» mit seinem Text. Gewählt wurde die Auswahl mit Textfeld statt `datalist`, weil die Vorschlagsliste eines Textfeldes auf iPhone, iPad und Android nach der ersten Eingabe nur noch passende Einträge zeigt und die übrigen so versteckt. Die Ortsvorschläge bei «Messegelände / Veranstaltungsort» sind schon ein Textfeld mit Vorschlägen.

Nachtrag auf Wunsch (18.12.2026): Wählt man in der Checkliste bei einer Position «Mangel», öffnet sich das Fenster «Mangel erfassen» (`js/form/mangel-dialog.js`). Das Gewerk ist vorgewählt (angezeigt mit der Position), erfasst werden Ort, Beschreibung, Priorität, Frist und Verantwortlich (mit Personen und Handeingabe). «Mangel übernehmen» legt einen Eintrag in der Mängelliste an und merkt sich die Position (`m.position`, optional), «Mit Foto übernehmen» öffnet danach gleich die Kamera (aus dem Tipp heraus), «Abbrechen» und Esc legen nichts an, der Status bleibt «Mangel». Zu einer Position mit bestehendem Eintrag öffnet sich kein zweites Fenster, unter der Position steht «Mangel erfasst» oder «Mangel erfassen» zum Nachholen. Gilt für Positionen und eigene Positionen. Die Unterschriften-Regel greift wie sonst (eine Rückfrage). Ohne `<dialog>` (sehr alte Geräte) bleibt es beim Status. Annahmen: Das Fenster kommt bei jeder Wahl von «Mangel» (nicht bei «Alle i.O.»), die Beschreibung bleibt leer (die Position steht als Kontext im Fenster), das PDF ist unverändert.

Schlusszustand: Alle fünf Phasen sind gebaut. Offen bleiben Entscheide und Prüfungen, die nicht im Code liegen: endgültige Adresse (Entscheid für immer), juristische Gegenlesung der Abnahmetexte, Nachtrag nach dem Abschliessen, allgemeine Fotodokumentation, Geräteprüfung auf iPhone, iPad, Android und Computer.

Nachtrag CI-Redesign (18.12.2026): Die Oberfläche wurde in Phasen auf den dunklen Rahmen mit heller Arbeitsfläche umgestellt (Spec `2026-12-18-ci-redesign-design.md`, Plan `plans/2026-12-18-ci-redesign.md`). Phase A: Kopf, Knöpfe, Felder, Liste. Phase B: Das Protokoll am Handy hat einen klebenden Protokoll-Kopf mit Menü, eine Abschnitts-Leiste mit Blatt «Alle Abschnitte» und eine Fussleiste mit Speicherstatus und einer Aktion zum Abschnitt. «Jetzt speichern» und «Alles zuklappen» stehen seither im Menü des Protokolls (IDs und Beschriftungen unverändert). Phase C: Ab 900 Pixel Breite steht links eine feste Seitenleiste (in der Hülle die Ansichten, im Protokoll die neun Abschnitte mit Speicherstatus), «Meine Protokolle» ist ab genügend Platz (Fenster ab 1270 Pixel) eine Tabelle, sonst Karten, je mit «Öffnen» und dem Menü «Weitere Aktionen», die Abnahme hat drei Karten nebeneinander, die Unterschriftenfelder zeigen «Hier unterschreiben», und «Protokoll abschliessen» steht in der Titelzeile von Abschnitt 09. Phase D: Das Fenster «Mangel erfassen» ist am Handy ein Blatt am unteren Rand (ab 600 Pixel mittig), die Priorität wählt man mit drei Kacheln und sieht die Erklärung darunter, das Schliessen-Symbol ersetzt den Knopf «Abbrechen», und das Blatt bleibt bei offener Tastatur im sichtbaren Bereich. Phase E (1): Die Mängelliste zeigt Lesekarten (Priorität, Titel, Gewerk, Ort, Beschreibung, Angaben). Bearbeitet und erfasst wird im Blatt «Mangel erfassen», auch «+ Mangel erfassen» öffnet es, «Entfernen» steht im Blatt, die Fotos bleiben vorerst in der Karte. Daten, PDF und Abläufe sind unverändert.

## 9. Quellen und Stand

- Legacy-Datei vom 07.10.2026, gelesen am 16.12.2026 (CSS, Markup, JavaScript vollständig). Befunde zu L495, L573, L574, L622, L623, L761 am Code nachgeprüft.
- npm-Registry 16.12.2026: pdfmake 0.3.16 (4.12.2026), jsPDF 4.2.1 (17.3.2026), jspdf-autotable 5.0.9 (15.10.2026), pdf-lib 1.17.1 (6.11.2021), pdfkit 0.21.0 (20.11.2026).
- Glyphen der Schriften mit fontTools geprüft.
- Machbarkeitsprobe pdfmake 0.3.16 in headless Chromium (Opus, 16.12.2026, Wegwerfcode im Arbeitsordner, nicht im Repo). Zahlen zu Seiten, Dateigrösse, Schriften und JPEG-Durchreichung von mir nachgemessen. Alles iOS-Spezifische ungetestet.
- Gegenprüfung des Plans durch einen zweiten Durchgang (Fable 5.2) am 16.12.2026, Befunde eingearbeitet.
- iOS- und Speicher-Verhalten: Quellen aus dem Briefing (Firtman 13.10.2026, WebKit Storage Policy). Nicht selbst auf Geräten geprüft.
- Rechtliche Hinweise (OR, DSG) sind meine Einschätzung und keine Rechtsberatung. Sie gehören in die juristische Gegenlesung.

Nachtrag auf Wunsch (20.12.2026): Das ausgefüllte PDF druckt nur die nötigen Gewerke. Es lässt ein Gewerk weg, wenn alle Positionen auf «n.A.» stehen (Zeile «Nicht Teil des Auftrags (n.A.): …») oder wenn keine Position einen Status hat (Zeile «Ohne Auswahl: …»). Die Zeilen stehen grau unter der Checkliste und nennen Kennbuchstabe und Titel, damit im PDF ablesbar bleibt, ob ein Gewerk nicht zum Auftrag gehörte oder ohne Eintrag blieb. Ein Gewerk bleibt, sobald eine Position «i.O.» oder «Mangel» hat, eine Bemerkung (nicht nur Leerzeichen) steht oder eine eigene Position einen Namen trägt. Teils «n.A.», teils ohne Auswahl gilt als bearbeitet und bleibt, damit die offenen Positionen sichtbar sind. Die Regel steht in `gewerkImPdf` (`js/protokoll.js`) und gilt nur für das ausgefüllte PDF: Bildschirm, gespeicherte Daten und die leere Druckvorlage zeigen weiter alle Gewerke. Die Prüfhinweise (Titelzeile, PDF-Karte, Rückfrage beim Abschliessen) nennen die Gewerke ohne Auswahl («Ohne Auswahl, im PDF weggelassen: …»). Das weicht von «PDF mit allem drin» ab und ist von Michi so gewünscht; Sammelzeilen und Hinweis sind neue Texte (`pdfGewerkeNa`, `pdfGewerkeOhneAuswahl`, `hinweisGewerkeOhneAuswahl`) und brauchen seine Freigabe. Die Mängelliste ist nicht betroffen und druckt immer alle Mängel mit Inhalt. Ein Gewerk mit Status «Mangel» in der Checkliste bleibt im PDF. Auch ein Mangel der Mängelliste hält sein Gewerk im PDF (Entscheid Michi, 20.12.2026): Wer «F Elektro» nur dort erfasst, bekommt F mit allen Positionen in der Checkliste und es steht nicht unter «Ohne Auswahl». Das gilt für jeden Mangel mit Inhalt, dessen Gewerk ein Kennbuchstabe ist (ein von Hand eingetragenes Gewerk hält keines), auch wenn alle Positionen des Gewerks auf «n.A.» stehen. Nach dem Duplizieren bleiben Gewerke mit benannten eigenen Positionen im PDF, auch wenn noch nichts gewählt ist. Der Hinweis nennt nur Kennbuchstaben und erscheint nicht bei einem beim Abschliessen gespeicherten PDF (es stammt aus der damaligen Version). Bekannte Kleinigkeit: Endet das letzte gedruckte Gewerk am Seitenende, steht die graue Zeile allein oben auf der nächsten Seite. Am Handy (unter 900 Pixel) gibt es die Titelzeile von Abschnitt 09 nicht, dort erscheint der Hinweis in der PDF-Karte und in der Rückfrage.

Nachtrag Phase E (2) (20.12.2026): Die Fotos eines Mangels stehen als Kacheln (4:3, am Handy drei Spalten) in der Karte, am Ende zwei gestrichelte Aufnahme-Kacheln «Foto aufnehmen» und «Foto wählen», darunter der Hinweis «Bitte keine Personen fotografieren.». Ein Tipp auf ein Foto öffnet das Foto-Blatt (`js/form/foto-blatt.js`): grosses Bild, Bildunterschrift (speichert beim Tippen), «Foto entfernen», Schliessen-Symbol. Die Bildunterschrift steht unter der Kachel (auf zwei Zeilen begrenzt). Im abgeschlossenen Protokoll und im zweiten Fenster sind die Kacheln keine Knöpfe, die Bildunterschrift steht ungekürzt da. Daten, PDF und Abläufe sind unverändert. Neuer Text: «Schliessen» (`knopfSchliessen`), Freigabe durch Michi offen.
