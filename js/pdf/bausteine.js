// Bausteine des PDF für pdfmake: Abschnittskopf, Feldraster, Listen, Statusmarken, Kästchen, Hinweisblock, Fusszeile.
// Reine Funktionen ohne DOM. Texte kommen bereits aufbereitet an (text.js), Beschriftungen aus js/schema.js.
import { ABSTAND, ADRESSE, DECKKRAFT, FARBE, FOTO, FUSS, INHALT, INTER_ZEILE, PT, RAND, SEITE, fotoZelle, px } from './masse.js';
import { gross } from './text.js';

const LEER = '\u00A0'; // geschütztes Leerzeichen: leeres Feld behält seine Höhe
const LINIE = px(1);

// Zeilenabstand in pdfmake-Einheiten aus einem CSS-Zeilenabstand (Vielfaches der Schriftgrösse)
export const zeilenabstand = (css) => css / INTER_ZEILE;

export function label(text, extra = {}) {
  return {
    text: gross(text), font: 'ReemKufi', fontSize: PT.label, color: FARBE.grau, characterSpacing: 0.07 * PT.label,
    lineHeight: 1.1, margin: [0, 0, 0, ABSTAND.feldLabel], ...extra,
  };
}

// Abschnittskopf «01 STANDDATEN»: Linie 2 px schwarz, Nummer violett, Titel Reem Kufi in Versalien
export function abschnittKopf(nr, titel) {
  return {
    stack: [
      { canvas: [{ type: 'line', x1: 0, y1: 0, x2: INHALT, y2: 0, lineWidth: ABSTAND.abschnittLinie, lineColor: FARBE.schwarz }] },
      {
        id: `abschnitt-${nr}`,
        text: [{ text: nr, color: FARBE.violett }, { text: '   ' }, { text: gross(titel) }],
        font: 'ReemKufi', fontSize: PT.abschnitt, characterSpacing: 0.02 * PT.abschnitt, lineHeight: 1.05,
        margin: [0, ABSTAND.abschnittInnen, 0, ABSTAND.abschnittUnten],
      },
    ],
    margin: [0, ABSTAND.abschnitt, 0, 0],
  };
}

// Überschrift und erster Folgeblock bleiben auf derselben Seite (unbreakable gilt nur pro Knoten)
export const mitKopf = (kopf, ...folge) => ({ stack: [kopf, ...folge], unbreakable: true });

// Zwischentitel wie «section h3»: Reem Kufi, violett
export function zwischentitel(text, margin = [0, 0, 0, px(6)]) {
  return { text: gross(text), font: 'ReemKufi', fontSize: PT.zwischentitel, color: FARBE.violett, characterSpacing: 0.05 * PT.zwischentitel, margin };
}

function rahmen(farbe = FARBE.linie, breite = LINIE) {
  return {
    hLineWidth: () => breite, vLineWidth: () => breite, hLineColor: () => farbe, vLineColor: () => farbe,
    paddingLeft: () => px(8), paddingRight: () => px(8), paddingTop: () => px(4), paddingBottom: () => px(4),
  };
}

const ohneRahmen = {
  hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0,
};

// Eingabefeld wie im Druck des Altformulars: weiss, Rand --linie, Innenabstand 4 px 8 px. Leer bleibt das Feld stehen.
// Die Breite wird fest gesetzt: eine Spalte '*' in verschachtelten Tabellen wächst mit dem längsten Wort und läuft
// dann aus dem Blatt, eine feste Breite lässt pdfmake lange Wörter umbrechen.
// hoehe (nur Druckvorlage): Gesamthöhe des leeren Feldes samt Innenabstand, Platz für Handschrift
export function kasten(inhalt, breite, { intern = false, hoehe } = {}) {
  const zelle = typeof inhalt === 'string' || inhalt == null ? { text: inhalt || LEER } : inhalt;
  const table = { widths: [breite - 2 * px(8) - 2 * LINIE], body: [[zelle]] };
  if (hoehe) table.heights = [hoehe - 2 * px(4)];
  return { table, layout: rahmen(intern ? FARBE.beige : FARBE.linie) };
}

export function feld(titel, wert, breite, opts = {}) {
  return { stack: [label(titel), kasten(wert, breite, opts)] };
}

// Raster wie .grid mit 12 Spalten und 16 px Abstand. zeile: [{titel, wert, spanne, intern}]
// Beschriftungen und Felder in getrennten Tabellenzeilen, damit die Felder auf einer Linie liegen.
export function rasterZeile(zellen, breite = INHALT) {
  const spalte = (breite - 11 * ABSTAND.rasterSpalte) / 12;
  const widths = [];
  const labels = [];
  const felder = [];
  zellen.forEach((z, i) => {
    if (i > 0) {
      widths.push(ABSTAND.rasterSpalte);
      labels.push('');
      felder.push('');
    }
    const w = z.spanne * spalte + (z.spanne - 1) * ABSTAND.rasterSpalte;
    widths.push(w);
    labels.push(label(z.titel));
    felder.push(z.inhalt ?? kasten(z.wert, w, { intern: z.intern, hoehe: z.hoehe }));
  });
  return { table: { widths, body: [labels, felder], dontBreakRows: true }, layout: ohneRahmen, unbreakable: true, margin: [0, 0, 0, ABSTAND.rasterZeile] };
}

export const raster = (zeilen, breite = INHALT) => zeilen.map((z) => rasterZeile(z, breite));

// Liste wie .liste: Kopf in Reem Kufi, Zeilen mit feiner Linie darunter. anteile: Breiten in Prozent, Rest '*'
// Druckvorlage (opts.zeile): jede Zeile so hoch wie zeile, Linien in --linie (kräftiger als --linie-fein, für den
// Schwarzweissdruck), damit von Hand geschrieben werden kann.
export function liste(id, spalten, anteile, zeilen, { zeile } = {}) {
  // feste Breiten (ohne Innenabstand 2 x 6 px), damit lange Wörter umbrechen statt die Tabelle zu verbreitern
  const fest = anteile.reduce((s, a) => s + a, 0);
  const widths = spalten.map((_, i) => (INHALT * (anteile[i] ?? (100 - fest) / (spalten.length - anteile.length))) / 100 - 2 * px(6));
  const table = {
    headerRows: 1,
    dontBreakRows: true,
    widths,
    body: [spalten.map((s) => label(s, { margin: [0, 0, 0, 0] })), ...zeilen.map((z) => z.map((w) => ({ text: w || LEER })))],
  };
  if (zeile) table.heights = (i) => (i === 0 ? 'auto' : zeile - 2 * px(6));
  return {
    id,
    table,
    layout: {
      hLineWidth: (i) => (i === 0 ? 0 : LINIE), vLineWidth: () => 0, hLineColor: () => (zeile ? FARBE.linie : FARBE.linieFein),
      paddingLeft: () => px(6), paddingRight: () => px(6), paddingTop: () => px(6), paddingBottom: () => px(6),
    },
  };
}

// Grosses Schreibfeld der Druckvorlage: Beschriftung, Kasten mit zeilen Schreiblinien zu je hoehe
export function schreibfeld(id, titel, zeilen, hoehe, breite = INHALT) {
  return {
    id,
    unbreakable: true,
    stack: [
      label(titel),
      {
        id: `${id}-zeilen`,
        table: {
          widths: [breite - 2 * px(8) - 2 * LINIE],
          heights: Array.from({ length: zeilen }, () => hoehe),
          body: Array.from({ length: zeilen }, () => [{ text: LEER }]),
        },
        layout: {
          hLineWidth: () => LINIE, vLineWidth: () => LINIE, hLineColor: () => FARBE.linie, vLineColor: () => FARBE.linie,
          paddingLeft: () => px(8), paddingRight: () => px(8), paddingTop: () => 0, paddingBottom: () => 0,
        },
      },
    ],
  };
}

// Statusmarke wie .chip im Druck: i.O. violett, Mangel schwarz, n.A. hell mit schwarzem Rand, leer nur Rahmen
const MARKE = {
  ok: { fill: FARBE.violett, rand: FARBE.violett, farbe: FARBE.weiss },
  warn: { fill: FARBE.schwarz, rand: FARBE.schwarz, farbe: FARBE.weiss },
  na: { fill: FARBE.naFlaeche, rand: FARBE.schwarz, farbe: FARBE.schwarz },
};
export const MARKE_BREITE = px(56);

export function marke(wert, text) {
  const m = MARKE[wert];
  const zelle = m
    ? { text, bold: true, fontSize: PT.hinweis, alignment: 'center', color: m.farbe, fillColor: m.fill, lineHeight: 1.05 }
    : { text: LEER, fontSize: PT.hinweis, lineHeight: 1.05 };
  const farbe = m ? m.rand : FARBE.linie;
  return {
    table: { widths: [MARKE_BREITE - 2 * px(6)], body: [[zelle]] },
    layout: {
      hLineWidth: () => LINIE, vLineWidth: () => LINIE, hLineColor: () => farbe, vLineColor: () => farbe,
      paddingLeft: () => px(6), paddingRight: () => px(6), paddingTop: () => px(2), paddingBottom: () => px(2),
    },
  };
}

// Nummer der Priorität wie .pnum: schwarzes Quadrat, Ziffer weiss in Reem Kufi
export function prioMarke(nr) {
  return {
    table: { widths: [px(20)], body: [[{ text: nr, font: 'ReemKufi', fontSize: PT.hinweis, color: FARBE.weiss, fillColor: FARBE.schwarz, alignment: 'center', margin: [0, px(2), 0, px(1)] }]] },
    layout: ohneRahmen,
  };
}

// Kästchen mit Haken, gezeichnet (Inter hat kein Häkchen)
export function kaestchen(an, g = px(13)) {
  if (!an) return { canvas: [{ type: 'rect', x: 0.4, y: 0.4, w: g, h: g, lineWidth: LINIE, lineColor: FARBE.grau }], width: g + 1 };
  return {
    canvas: [
      { type: 'rect', x: 0.4, y: 0.4, w: g, h: g, color: FARBE.violett, lineColor: FARBE.violett, lineWidth: LINIE },
      { type: 'polyline', lineWidth: 1.4, lineColor: FARBE.weiss, points: [{ x: g * 0.22, y: g * 0.52 }, { x: g * 0.42, y: g * 0.72 }, { x: g * 0.8, y: g * 0.3 }] },
    ],
    width: g + 1,
  };
}

// Auswahlpunkt für den Abnahmeentscheid
export function auswahlpunkt(an) {
  const r = px(6.5);
  const kreis = { type: 'ellipse', x: r + 0.5, y: r + 0.5, r1: r, r2: r, lineWidth: LINIE, lineColor: an ? FARBE.violett : FARBE.grau };
  return { canvas: an ? [kreis, { type: 'ellipse', x: r + 0.5, y: r + 0.5, r1: r * 0.5, r2: r * 0.5, color: FARBE.violett }] : [kreis], width: 2 * r + 2 };
}

// Hinweisblock in Beige wie .legal: helle Fläche, linker Rand 3 px
export function beigeBlock(stack, { id, margin = [0, px(14), 0, 0], unbreakable = false } = {}) {
  return {
    id,
    margin,
    unbreakable,
    table: { widths: [INHALT - px(3) - 2 * px(14)], body: [[{ stack, fillColor: FARBE.beige, fillOpacity: DECKKRAFT.beigeHell }]] },
    layout: {
      hLineWidth: () => 0, vLineWidth: (i) => (i === 0 ? px(3) : 0), vLineColor: () => FARBE.beige,
      paddingLeft: () => px(14), paddingRight: () => px(14), paddingTop: () => px(10), paddingBottom: () => px(10),
    },
  };
}

// Kasten mit Rand für Mängelkarte und Unterschrift: Rand --linie, optional dicker linker Rand
export function karte(stack, { id, breite = INHALT, links = LINIE, linksFarbe = FARBE.linie, innen = [px(14), px(12)], unbreakable = true, margin = [0, 0, 0, 0] } = {}) {
  return {
    id,
    unbreakable,
    margin,
    table: { widths: [breite - links - LINIE - 2 * innen[0]], body: [[{ stack }]] },
    layout: {
      hLineWidth: () => LINIE, vLineWidth: (i) => (i === 0 ? links : LINIE),
      hLineColor: () => FARBE.linie, vLineColor: (i) => (i === 0 ? linksFarbe : FARBE.linie),
      paddingLeft: () => innen[0], paddingRight: () => innen[0], paddingTop: () => innen[1], paddingBottom: () => innen[1],
    },
  };
}

export const ohneRahmenLayout = ohneRahmen;

// Grösse eines Fotos in der Zelle aus seinen Massen in Pixel, wie fit sie setzt: so breit wie die Zelle, höchstens
// FOTO.maxHoehe hoch, Seitenverhältnis bleibt. Ohne brauchbare Masse 4:3.
export function fotoGroesse(zelle, breite, hoehe) {
  const verhaeltnis = breite > 0 && hoehe > 0 ? hoehe / breite : 0.75;
  const h = Math.min(FOTO.maxHoehe, zelle * verhaeltnis);
  return { breite: h / verhaeltnis, hoehe: h };
}

// Platzhalter für ein Foto ohne Bild: heller Rahmen in der Grösse des Fotos, Hinweis klein in der Mitte
function fotoPlatzhalter({ breite, hoehe }, text) {
  return {
    table: {
      widths: [breite - 2 * LINIE],
      heights: [hoehe - 2 * LINIE],
      body: [[{ text, fontSize: FOTO.bildtext, color: FARBE.grau, alignment: 'center', margin: [px(4), Math.max(0, hoehe / 2 - FOTO.bildtext), px(4), 0] }]],
    },
    layout: { ...ohneRahmen, hLineWidth: () => LINIE, vLineWidth: () => LINIE, hLineColor: () => FARBE.linie, vLineColor: () => FARBE.linie },
  };
}

// Fotozeile im Mangel: bis zu drei Zellen gleicher Breite (fotoZelle), Bild mit fit eingepasst, nie verzerrt und
// nie breiter als die Zelle, linksbündig wie die Bildunterschrift (klein und grau darunter). Die Zeile bleibt auf einer Seite.
// zellen: [{ bild: Schlüssel in images oder null, breite, hoehe: Masse des Fotos in Pixel, bildtext }]
export function fotoZeile(zellen, { id, breite = INHALT, fehlt, letzte = false }) {
  const zelle = fotoZelle(breite);
  return {
    id,
    unbreakable: true,
    columnGap: FOTO.abstand,
    margin: [0, 0, 0, letzte ? 0 : FOTO.zeile],
    columns: zellen.map((z) => ({
      width: zelle,
      stack: [
        z.bild
          ? { image: z.bild, fit: [zelle, FOTO.maxHoehe] }
          : fotoPlatzhalter(fotoGroesse(zelle, z.breite, z.hoehe), fehlt),
        ...(z.bildtext ? [{ text: z.bildtext, fontSize: FOTO.bildtext, color: FARBE.grau, lineHeight: zeilenabstand(1.3), margin: [0, FOTO.bildtextAbstand, 0, 0] }] : []),
      ],
    })),
  };
}

// Fusszeile des Briefbogens auf jeder Seite. Der Text steht im Fluss (Text mit absolutePosition wird in der
// Fusszeile nicht gedruckt), nur der QR-Code als Vektor ist absolut gesetzt.
export function fusszeile(qr) {
  return (seite, seiten) => ({
    stack: [
      { svg: qr, width: FUSS.qrGroesse, height: FUSS.qrGroesse, absolutePosition: { x: FUSS.qrLinks, y: SEITE.hoehe - RAND.unten + FUSS.qrOben } },
      { text: ADRESSE.join('\n'), fontSize: PT.fuss, lineHeight: FUSS.zeile / (PT.fuss * INTER_ZEILE), color: FARBE.schwarz, margin: [RAND.links, FUSS.adresseOben, RAND.rechts, 0] },
      { text: `Seite ${seite} von ${seiten}`, fontSize: PT.hinweis, color: FARBE.grau, margin: [RAND.links, px(6), RAND.rechts, 0] },
    ],
  });
}
