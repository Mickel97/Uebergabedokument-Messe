// Masse, Farben und Schriftgrössen des PDF, abgeleitet aus dem Druck-CSS des Altformulars
// (legacy/Standuebergabeprotokoll_EVENOMENT.html, @media print). Umrechnung: px mal 0.75 gleich pt.
// Grössen im Druck: --x 11px (Text), --s 10px (Hinweise), --xs 9.5px (Labels).

export const mm = (v) => (v * 72) / 25.4;
export const px = (v) => v * 0.75;

export const SEITE = { breite: mm(210), hoehe: mm(297) };

// Ränder wie der Briefbogen: links 29.2 mm, oben 24 mm (.kopfplatz), rechts 18 mm, unten 34 mm (.fussplatz)
export const RAND = { links: mm(29.2), oben: mm(24), rechts: mm(18), unten: mm(34) };
export const INHALT = SEITE.breite - RAND.links - RAND.rechts;

// CI-Farben. Abstufungen wie im Altformular aus Schwarz und Weiss gemischt, Beige nur für Hinweise.
export const FARBE = {
  schwarz: '#101011',
  violett: '#503689',
  beige: '#B39E89',
  weiss: '#FFFFFF',
  ciWeiss: '#E7E6E6',
  grau: '#555454', // --text-2
  linie: '#BCBBBB', // --linie
  linieFein: '#D2D1D1', // --linie-fein
  // rgba(16,16,17,.10) auf Weiss (.chip.na)
  naFlaeche: '#E7E7E7',
  // rgba(231,230,230,.7) auf Schwarz (.gewerk h3 .cnt)
  zaehler: '#A7A6A6',
};
// Deckkraft der hellen Flächen: --beige-hell rgba(179,158,137,.22), --lila-hell rgba(80,54,137,.08)
export const DECKKRAFT = { beigeHell: 0.22, violettHell: 0.08 };

export const PT = {
  titel: px(11 * 2.5), // header h1: calc(var(--x)*2.5)
  abschnitt: px(11 * 1.5), // section > h2: calc(var(--x)*1.5)
  zwischentitel: px(11), // section h3, .gewerk h3, .sigbox h3
  text: px(11),
  hinweis: px(10),
  label: px(9.5),
  fuss: 8, // .fusszeile .adresse 8pt
};

// Logo wie im Altformular: Kopfplatz 24 mm plus 9.1 mm Innenabstand (header padding-top), also 33.1 mm von der
// Seitenoberkante; darüber verläuft der obere Bogen des Briefpapiers. 1200 x 314 Pixel, 47.6 mm breit.
// Titel 14 mm unter dem Logo (header h1 margin-top).
export const LOGO = { breite: mm(47.6), hoehe: mm((47.6 * 314) / 1200), abstandOben: mm(9.1), abstandTitel: mm(14) };

// Fusszeile des Briefbogens: Adresse 13.4 mm unter der Oberkante der Fusszone, Zeilenabstand 3.3 mm;
// QR-Code 14.7 mm gross, 166 mm von links, 4.3 mm unter der Oberkante der Fusszone.
export const FUSS = { adresseOben: mm(13.4), zeile: mm(3.3), qrLinks: mm(166), qrOben: mm(4.3), qrGroesse: mm(14.7) };

// Adresszeile des Briefpapiers, wortgleich aus der Fusszeile des Altformulars (&ensp; als zwei Leerzeichen)
export const ADRESSE = [
  'EVENOMENT  |  Stückirain 10  |  3266 Wiler b. Seedorf  |  Switzerland',
  'Phone: +41 (0) 32 391 60 70 | Fax: +41 (0) 32 391 60 71 | info@evenoment.ch',
];

// Inter: (Ascender minus Descender) durch Einheiten pro Geviert. pdfmake multipliziert lineHeight mit diesem Wert.
export const INTER_ZEILE = 1.2109;

// Abstände aus dem Druck-CSS
export const ABSTAND = {
  abschnitt: px(16), // section margin-top
  abschnittInnen: px(8), // section padding-top
  abschnittLinie: px(2), // section border-top
  abschnittUnten: px(8), // section > h2 margin-bottom
  rasterSpalte: px(16), // .grid gap 12px 16px
  rasterZeile: px(12),
  feldLabel: px(5), // .f gap
  gewerk: px(6), // .gewerk margin-top
};

// Fotos im Mangel: höchstens 3 pro Zeile, gleiche Zellenbreite für alle Zeilen, Bild in die Zelle eingepasst und
// höchstens 55 mm hoch, Bildunterschrift 7.5 pt (wie --s 10 px) grau darunter.
export const FOTO = { proZeile: 3, abstand: px(10), maxHoehe: mm(55), bildtext: px(10), zeile: px(10), bildtextAbstand: px(3) };

// Zellenbreite aus der verfügbaren Breite: drei Zellen und zwei Abstände füllen sie genau
export const fotoZelle = (breite) => (breite - (FOTO.proZeile - 1) * FOTO.abstand) / FOTO.proZeile;

// Leere Druckvorlage: Schreibflächen für Handschrift. Felder, Listenzeilen und Schreiblinien 8 mm hoch (samt
// Innenabstand), Beschreibung des Mangels 20 mm, Bemerkung zum Gewerk mit Beschriftung 12 mm, Kästchen 3.5 mm.
export const VORLAGE = {
  feld: mm(8),
  zeile: mm(8),
  schreiblinie: mm(8),
  grosseFelder: 8,
  beschreibung: mm(20),
  bemerkung: mm(12),
  kaestchen: mm(3.5),
  statusSpalte: px(46),
  anwesende: 4,
  schluesselLeer: 2,
  eigenePositionen: 3,
  maengel: 6,
  nachbestellungen: 6,
};
