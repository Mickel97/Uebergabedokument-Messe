// Muster-PDF der Technik-Probe mit pdfmake: Briefbogen, Schriften, Fotos, Unterschrift, Sperrvermerk.
// buildProbeDoc ist eine reine Funktion (ohne Browser testbar), createProbePdf lädt Dateien und erzeugt das PDF.
// Wegwerfcode, wird in Phase 5 entfernt. Grössen aus dem Druck-CSS des Altformulars: px mal 0.75 gleich pt.
import { formatBytes } from './photos.js';

export const mm = (v) => (v * 72) / 25.4;

// Zeichen der eingebetteten Inter-Teilmenge (tools/make_assets.py, UNICODES), ohne U+00AD und U+0149,
// für die Inter keine Glyphe hat. Prüfung: tests/py/test_pdf_zeichen.py
export const UNTERSTUETZTE_BEREICHE = [
  [0x20, 0x7E],
  [0xA0, 0xAC],
  [0xAE, 0x148],
  [0x14A, 0x17F],
  [0x2013, 0x2014],
  [0x2018, 0x201E],
  [0x2022, 0x2022],
  [0x2026, 0x2026],
  [0x20AC, 0x20AC],
];

export function istUnterstuetzt(zeichen) {
  const p = zeichen.codePointAt(0);
  return UNTERSTUETZTE_BEREICHE.some(([von, bis]) => p >= von && p <= bis);
}

// pdfmake setzt fehlende Glyphen still als leere Kästchen. Deshalb vorher durch «?» ersetzen und melden.
export function ersetzeUnbekannte(text, unterstuetzt = istUnterstuetzt) {
  let aus = '';
  const ersetzt = [];
  for (const zeichen of String(text)) {
    if (unterstuetzt(zeichen)) {
      aus += zeichen;
    } else {
      aus += '?';
      if (!ersetzt.includes(zeichen)) ersetzt.push(zeichen);
    }
  }
  return { text: aus, ersetzt };
}

const FARBE = { schwarz: '#101011', violett: '#503689', beige: '#B39E89', grau: '#555454', linie: '#BCBBBB', linieFein: '#D2D1D1', feld: '#F4F4F4', weiss: '#FFFFFF' };
const PT = { titel: 20.6, abschnitt: 10.3, text: 8.25, klein: 7.5, label: 7.1, fuss: 8 };
const SEITE = { breite: mm(210), hoehe: mm(297) };
const RAND = { links: mm(29.2), oben: mm(24), rechts: mm(18), unten: mm(34) };
// Logo wie im Altformular: Abstandshalter 24 mm plus 9.1 mm Innenabstand, also 33.1 mm von der Seitenoberkante
// (darüber verläuft der obere Bogen des Briefpapiers). Titel 14 mm unter dem Logo (1200 x 314 Pixel, 47.6 mm breit).
const LOGO = { breiteMm: 47.6, hoeheMm: (47.6 * 314) / 1200, obenMm: 24 + 9.1, abstandTitelMm: 14 };
const INHALT = SEITE.breite - RAND.links - RAND.rechts;
const FOTO = { proZeile: 3, abstand: 6 };

const gross = (s) => s.toLocaleUpperCase('de-CH');

function base64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binaer = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binaer += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(binaer);
}

const zwei = (n) => String(n).padStart(2, '0');
export const datumText = (d) => `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
const zeitText = (d) => `${zwei(d.getHours())}:${zwei(d.getMinutes())}:${zwei(d.getSeconds())}`;

function label(text) {
  return { text: gross(text), font: 'ReemKufi', fontSize: PT.label, color: FARBE.grau, characterSpacing: 0.3, margin: [0, 0, 0, 1.5] };
}

function abschnitt(nummer, titel) {
  return {
    stack: [
      { canvas: [{ type: 'line', x1: 0, y1: 0, x2: INHALT, y2: 0, lineWidth: 1.5, lineColor: FARBE.schwarz }] },
      { text: [{ text: `${nummer}  `, color: FARBE.violett }, { text: gross(titel) }], font: 'ReemKufi', fontSize: PT.abschnitt, margin: [0, 6, 0, 6] },
    ],
    margin: [0, 12, 0, 0],
  };
}

// Überschrift und erster Folgeblock bleiben auf derselben Seite (unbreakable gilt nur pro Knoten)
const mitUeberschrift = (nummer, titel, ...folge) => ({ stack: [abschnitt(nummer, titel), ...folge], unbreakable: true });

const feldRahmen = { hLineWidth: () => 0.6, vLineWidth: () => 0.6, hLineColor: () => FARBE.linie, vLineColor: () => FARBE.linie, paddingLeft: () => 5, paddingRight: () => 5, paddingTop: () => 3, paddingBottom: () => 3 };

function feld(titel, wert) {
  return { stack: [label(titel), { table: { widths: ['*'], body: [[{ text: wert, fillColor: FARBE.feld }]] }, layout: feldRahmen }] };
}

const STATUS = {
  ok: { text: 'i.O.', fill: FARBE.violett, farbe: FARBE.weiss, deckkraft: 1 },
  mangel: { text: 'Mangel', fill: FARBE.schwarz, farbe: FARBE.weiss, deckkraft: 1 },
  na: { text: 'n.A.', fill: FARBE.schwarz, farbe: FARBE.grau, deckkraft: 0.1 },
};

function marke(status) {
  const s = STATUS[status];
  return { text: s.text, bold: true, fontSize: PT.klein, alignment: 'center', color: s.farbe, fillColor: s.fill, fillOpacity: s.deckkraft, margin: [0, 1, 0, 1] };
}

function gewerkTabelle() {
  const zeilen = [
    ['A', 'Messebau und Konstruktion: Wände, Rückwand, Bodenbelag', 'ok'],
    ['B', 'Grafik und Beschriftung: Logo Rückwand', 'mangel'],
  ];
  return {
    table: {
      widths: [20, '*', 52],
      body: zeilen.map(([code, text, status]) => [
        { text: code, font: 'ReemKufi', color: FARBE.weiss, fillColor: FARBE.violett, alignment: 'center', margin: [0, 3, 0, 3] },
        { text, margin: [6, 3, 0, 3] },
        marke(status),
      ]),
      dontBreakRows: true,
    },
    layout: {
      hLineWidth: () => 0.6,
      vLineWidth: (i, node) => (i === 0 || i === node.table.widths.length ? 0.6 : 0),
      hLineColor: () => FARBE.linieFein,
      vLineColor: () => FARBE.linieFein,
      paddingLeft: () => 0,
      paddingRight: (i) => (i === 2 ? 4 : 0),
      paddingTop: () => 2,
      paddingBottom: () => 2,
    },
  };
}

function legende() {
  const eintrag = (status, text) => [
    { width: 40, table: { widths: ['*'], body: [[marke(status)]] }, layout: 'noBorders' },
    { text, width: 'auto', fontSize: PT.klein, color: FARBE.grau, margin: [0, 1.5, 8, 0] },
  ];
  return { columns: [...eintrag('ok', 'in Ordnung'), ...eintrag('mangel', 'Mangel'), ...eintrag('na', 'nicht Teil des Auftrags')], columnGap: 4, margin: [0, 0, 0, 4] };
}

// Fotoraster selbst gerechnet: höchstens 3 nebeneinander, Breite = (Inhaltsbreite minus Abstände) durch 3
export function fotoZeilen(fotos) {
  const breite = (INHALT - FOTO.abstand * (FOTO.proZeile - 1)) / FOTO.proZeile;
  const zeilen = [];
  for (let i = 0; i < fotos.length; i += FOTO.proZeile) {
    zeilen.push({
      columns: fotos.slice(i, i + FOTO.proZeile).map((foto, j) => ({
        width: breite,
        stack: [
          { image: `foto${i + j}`, fit: [breite, breite * 0.75] },
          { text: `Foto ${i + j + 1}, ${formatBytes(foto.data.byteLength)}`, fontSize: PT.klein, color: FARBE.grau, margin: [0, 2, 0, 0] },
        ],
      })),
      columnGap: FOTO.abstand,
      margin: [0, 0, 0, 8],
      unbreakable: true,
    });
  }
  return zeilen;
}

function hinweisBeige(text) {
  return {
    margin: [0, 10, 0, 0],
    table: { widths: ['*'], body: [[{ text, fontSize: PT.klein, fillColor: FARBE.beige, fillOpacity: 0.22, lineHeight: 1.3 }]] },
    // linker Rand 3 px wie im Altformular (3 px mal 0.75 gleich 2.25 pt)
    layout: { hLineWidth: () => 0, vLineWidth: (i) => (i === 0 ? 3 * 0.75 : 0), vLineColor: () => FARBE.beige, paddingLeft: () => 10, paddingRight: () => 10, paddingTop: () => 6, paddingBottom: () => 6 },
  };
}

function unterschrift(name, assets, zeit) {
  return {
    width: (INHALT - 14) / 2,
    table: {
      widths: ['*'],
      body: [[{
        stack: [
          { text: gross('Kunde'), font: 'ReemKufi', fontSize: 9, margin: [0, 0, 0, 6] },
          label('Name'),
          { text: name, margin: [0, 0, 0, 4] },
          { columns: [{ stack: [label('Ort'), { text: 'Wiler b. Seedorf' }] }, { stack: [label('Datum'), { text: datumText(zeit) }] }], margin: [0, 0, 0, 6] },
          { table: { widths: ['*'], body: [[{ image: 'unterschrift', fit: [180, 60], alignment: 'center', margin: [0, 4, 0, 4] }]] }, layout: feldRahmen },
        ],
      }]],
    },
    layout: { ...feldRahmen, paddingLeft: () => 9, paddingRight: () => 9, paddingTop: () => 8, paddingBottom: () => 8 },
  };
}

function sperrvermerk(zeit) {
  return {
    margin: [0, 14, 0, 0],
    unbreakable: true,
    table: {
      widths: ['*'],
      body: [[{
        fillColor: FARBE.beige,
        columns: [
          { text: gross('Gesperrt'), font: 'ReemKufi', fontSize: 9, width: 'auto' },
          { text: `Protokoll abgeschlossen und gesperrt am ${datumText(zeit)} um ${zeitText(zeit)}`, fontSize: PT.fuss },
        ],
        columnGap: 12,
      }]],
    },
    layout: { defaultBorder: false, paddingLeft: () => 10, paddingRight: () => 10, paddingTop: () => 6, paddingBottom: () => 6 },
  };
}

function fusszeile(qr) {
  return (seite, seiten) => ({
    stack: [
      // QR als Vektor an fester Stelle (Bild, kein Text: absolutePosition geht hier)
      { svg: qr, width: mm(14.7), height: mm(14.7), absolutePosition: { x: mm(166), y: SEITE.hoehe - RAND.unten + mm(4.3) } },
      // Text im Fluss mit Rand, denn Text mit absolutePosition wird in der Fusszeile nicht gedruckt
      { margin: [RAND.links, mm(13.4), RAND.rechts, 0], fontSize: PT.fuss, lineHeight: 1.18, text: 'EVENOMENT  |  Stückirain 10  |  3266 Wiler b. Seedorf  |  Switzerland\nPhone: +41 (0) 32 391 60 70 | Fax: +41 (0) 32 391 60 71 | info@evenoment.ch' },
      { margin: [RAND.links, mm(2), RAND.rechts, 0], fontSize: PT.klein, color: FARBE.grau, text: `Seite ${seite} von ${seiten}` },
    ],
  });
}

export const PROBE_NAME = 'Łukasz Čolić';

export function buildProbeDoc({ fotos, assets, zeit, name = PROBE_NAME }) {
  const sauber = ersetzeUnbekannte(name || PROBE_NAME).text;
  const images = { briefbogen: assets.briefbogen, logo: assets.logo, unterschrift: assets.unterschrift };
  fotos.forEach((foto, i) => {
    images[`foto${i}`] = `data:image/jpeg;base64,${base64(foto.data)}`;
  });
  const fotoBytes = fotos.reduce((s, f) => s + f.data.byteLength, 0);
  const zeilen = fotoZeilen(fotos);

  const content = [
    { text: gross('Standübergabeprotokoll Probe'), font: 'ReemKufi', fontSize: PT.titel, lineHeight: 1, margin: [0, mm(LOGO.obenMm + LOGO.hoeheMm + LOGO.abstandTitelMm - 24), 0, 0] },
    { text: 'Technik-Probe der App. Alle Angaben sind erfunden.', fontSize: PT.klein, color: FARBE.grau, margin: [0, 3, 0, 4] },

    mitUeberschrift('01', 'Schrift und Zeichen',
      { text: 'Die Übergabe des Standes «Probe Süd» mit 48 m² (8 × 6 m) fand mit Łukasz Čolić (Bauleitung EVENOMENT AG) und Regula Brändli (Kundin) statt. Umlaute ä ö ü Ä Ö Ü, Akzente é è à ç, dazu ş ğ ő ű ž š.', margin: [0, 0, 0, 6] },
      { columns: [feld('Name für die Probe', sauber), feld('Standgrösse', '48 m²')], columnGap: 7 },
    ),

    mitUeberschrift('02', 'Checkliste nach Gewerken', legende(), gewerkTabelle()),

    zeilen.length
      ? mitUeberschrift('03', 'Fotos', { text: `${fotos.length} Fotos, zusammen ${formatBytes(fotoBytes)}`, fontSize: PT.klein, color: FARBE.grau, margin: [0, 0, 0, 4] }, zeilen[0])
      : mitUeberschrift('03', 'Fotos', { text: 'Keine Fotos gespeichert.', fontSize: PT.klein, color: FARBE.grau }),
    ...zeilen.slice(1),

    mitUeberschrift('04', 'Unterschrift', { columns: [unterschrift(sauber, assets, zeit)], columnGap: 14 }),
    hinweisBeige('Hinweis. Dieses Dokument ist eine Probe ohne rechtliche Wirkung. Es prüft Schriften, Bilder, Seitenumbruch und Teilen auf dem Gerät.'),
    sperrvermerk(zeit),
  ];

  return {
    pageSize: 'A4',
    pageMargins: [RAND.links, RAND.oben, RAND.rechts, RAND.unten],
    info: { title: 'Standübergabeprotokoll Probe', author: 'EVENOMENT AG', creator: 'Standübergabeprotokoll App' },
    defaultStyle: { font: 'Inter', fontSize: PT.text, lineHeight: 1.2, color: FARBE.schwarz },
    images,
    background: () => ({ image: 'briefbogen', width: SEITE.breite, height: SEITE.hoehe }),
    header: (seite) => (seite === 1 ? { image: 'logo', width: mm(LOGO.breiteMm), absolutePosition: { x: RAND.links, y: mm(LOGO.obenMm) } } : null),
    footer: fusszeile(assets.qr),
    content,
  };
}

// ---------- Browser: Dateien laden und PDF erzeugen ----------

let geladen = null;

async function bytes(url) {
  const antwort = await fetch(url);
  if (!antwort.ok) throw new Error(`Datei nicht geladen: ${url} (${antwort.status})`);
  return new Uint8Array(await antwort.arrayBuffer());
}

function zeichneUnterschrift() {
  const cv = document.createElement('canvas');
  cv.width = 600;
  cv.height = 200;
  const g = cv.getContext('2d');
  g.strokeStyle = FARBE.schwarz;
  g.lineWidth = 4;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(30, 130);
  for (let x = 30, oben = true; x < 570; x += 36, oben = !oben) g.quadraticCurveTo(x + 18, oben ? 40 : 170, x + 36, 110);
  g.stroke();
  return cv.toDataURL('image/png');
}

// Schriften und Bilder einmal lesen (später aus dem Service-Worker-Cache) und pdfmake übergeben.
// Danach ruft pdfmake zur Laufzeit nichts mehr ab.
async function ladeDateien(pdfMake, assetUrl) {
  geladen ??= (async () => {
    const schriften = ['Inter-400.ttf', 'Inter-700.ttf', 'ReemKufi-700.ttf'];
    const vfs = {};
    for (const datei of schriften) vfs[datei] = { data: await bytes(assetUrl(`assets/fonts/${datei}`)) };
    pdfMake.addVirtualFileSystem(vfs);
    pdfMake.setFonts({
      Inter: { normal: 'Inter-400.ttf', bold: 'Inter-700.ttf', italics: 'Inter-400.ttf', bolditalics: 'Inter-700.ttf' },
      ReemKufi: { normal: 'ReemKufi-700.ttf', bold: 'ReemKufi-700.ttf', italics: 'ReemKufi-700.ttf', bolditalics: 'ReemKufi-700.ttf' },
    });
    const alsDataUrl = async (pfad, typ) => `data:${typ};base64,${base64(await bytes(assetUrl(pfad)))}`;
    return {
      briefbogen: await alsDataUrl('assets/img/briefbogen.jpg', 'image/jpeg'),
      logo: await alsDataUrl('assets/img/logo.png', 'image/png'),
      qr: new TextDecoder().decode(await bytes(assetUrl('assets/img/qr.svg'))),
      unterschrift: zeichneUnterschrift(),
    };
  })().catch((fehler) => {
    geladen = null;
    throw fehler;
  });
  return geladen;
}

// ctx: { pdfMake, assetUrl, db, name }. Liefert Blob, Dauer, Grösse, Seitenzahl und die ersetzten Zeichen.
export async function createProbePdf(ctx) {
  const start = performance.now();
  const assets = await ladeDateien(ctx.pdfMake, ctx.assetUrl);
  const fotos = (await ctx.db.allPhotos()).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const name = ctx.name || PROBE_NAME;
  const { ersetzt } = ersetzeUnbekannte(name);
  const doc = buildProbeDoc({ fotos, assets, zeit: ctx.zeit || new Date(), name });
  let seiten = 0;
  const fuss = doc.footer;
  doc.footer = (seite, gesamt) => {
    seiten = gesamt;
    return fuss(seite, gesamt);
  };
  const blob = await ctx.pdfMake.createPdf(doc).getBlob();
  return { blob, ms: Math.round(performance.now() - start), bytes: blob.size, seiten, ersetzt };
}
