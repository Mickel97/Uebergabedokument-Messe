// Fotos verkleinern: Datei lesen, aufrecht dekodieren, auf höchstens 1600 px lange Kante zeichnen, als JPEG kodieren.
// Greift beim Laden weder auf DOM noch auf window zu, damit die reinen Funktionen in Node testbar bleiben.
// Browser-Schnittstellen werden erst beim Aufruf geholt und lassen sich für Tests über opts.umgebung ersetzen.

export const FOTO_MAX_KANTE = 1600;
export const FOTO_QUALITAET = 0.75;
export const FOTO_ZIEL_BYTES = 350 * 1024;
export const PDF_WARNUNG_BYTES = 15 * 1024 * 1024;

// Ab dieser Pixelzahl wird gleich mit Zielgrösse dekodiert. 4096 x 4096 ist die Grenze, ab der iOS beim
// Zeichnen und Dekodieren unzuverlässig wird; ein 48-Megapixel-Bild braucht dekodiert rund 190 MB.
const GROSS_PIXEL = 4096 * 4096;
// So viel vom Dateianfang reicht, um Format, Grösse und EXIF-Ausrichtung zu lesen.
const KOPF_BYTES = 256 * 1024;

// Kurze Sätze für das UI, erscheinen hinter «Das Foto konnte nicht gespeichert werden.»
export const FOTO_MELDUNGEN = {
  leer: 'Die Datei ist leer.',
  keinBild: 'Die Datei ist kein Bild.',
  format: 'Dieses Bildformat kann das Gerät nicht lesen.',
  zuGross: 'Das Bild ist zu gross für dieses Gerät.',
  unlesbar: 'Das Bild konnte nicht gelesen werden.',
  lesen: 'Die Datei konnte nicht gelesen werden.',
  verarbeiten: 'Das Bild konnte nicht verarbeitet werden.',
};

export class FotoFehler extends Error {
  constructor(grund, ursache) {
    super(FOTO_MELDUNGEN[grund], ursache === undefined ? undefined : { cause: ursache });
    this.name = 'FotoFehler';
    this.grund = grund;
  }
}

export function fitLongEdge(w, h, max) {
  const faktor = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * faktor), h: Math.round(h * faktor) };
}

// Qualitätsstufen von der Startqualität in Zehnerschritten abwärts bis mindestens 0.45.
export function qualitaetsStufen(start, minimum = 0.45, schritt = 0.1) {
  const stufen = [];
  for (let q = start; q >= minimum - 1e-9; q = Math.round((q - schritt) * 100) / 100) stufen.push(Math.round(q * 100) / 100);
  return stufen.length ? stufen : [start];
}

// Kodiert mit der ersten Stufe, die höchstens maxBytes ergibt. Passt keine, bleibt die kleinste Datei (letzte Stufe).
// Ohne maxBytes gibt es genau einen Versuch. Safari erzeugt bei gleicher Qualität deutlich grössere Dateien als Chrome.
export async function encodeToTarget(encode, { qualities, maxBytes }) {
  let letzter = null;
  let versuche = 0;
  for (const qualitaet of qualities) {
    const blob = await encode(qualitaet);
    versuche += 1;
    letzter = { blob, qualitaet };
    if (maxBytes === undefined || blob.size <= maxBytes) return { ...letzter, versuche, zielErreicht: true };
  }
  return { ...letzter, versuche, zielErreicht: false };
}

// ---------- Dateikopf lesen (rein, ohne Browser) ----------

const u16 = (b, i, le) => (le ? b[i] | (b[i + 1] << 8) : (b[i] << 8) | b[i + 1]);
const u32 = (b, i, le) => (le ? (u16(b, i + 2, true) * 65536) + u16(b, i, true) : (u16(b, i, false) * 65536) + u16(b, i + 2, false));
const ascii = (b, i, n) => String.fromCharCode(...b.subarray(i, i + n));

// EXIF-Ausrichtung aus einem APP1-Segment (Beginn bei «Exif\0\0»), 1 wenn nicht lesbar.
function exifDrehung(b, start, ende) {
  const t = start + 6;
  if (t + 8 > ende) return 1;
  const le = ascii(b, t, 2) === 'II';
  if (!le && ascii(b, t, 2) !== 'MM') return 1;
  const ifd = t + u32(b, t + 4, le);
  if (ifd + 2 > ende) return 1;
  const anzahl = u16(b, ifd, le);
  for (let k = 0; k < anzahl; k++) {
    const e = ifd + 2 + k * 12;
    if (e + 12 > ende) break;
    if (u16(b, e, le) === 0x0112) {
      const wert = u16(b, e + 8, le);
      return wert >= 1 && wert <= 8 ? wert : 1;
    }
  }
  return 1;
}

function jpegKopf(b) {
  let i = 2;
  let drehung = 1;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return { drehung };
    const marker = b[i + 1];
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) return { drehung };
    const laenge = u16(b, i + 2, false);
    const ende = Math.min(b.length, i + 2 + laenge);
    if (marker === 0xe1 && ascii(b, i + 4, 6) === 'Exif\0\0') drehung = exifDrehung(b, i + 4, ende);
    const istSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (istSof && i + 9 <= b.length) return { hoehe: u16(b, i + 5, false), breite: u16(b, i + 7, false), drehung };
    i += 2 + laenge;
  }
  return { drehung };
}

const HEIF_MARKEN = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1']);

// Format, Pixelgrösse und EXIF-Ausrichtung aus den ersten Bytes. «angezeigt» ist die aufrechte Grösse.
export function leseKopf(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let format = null;
  let werte = {};
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    format = 'jpeg';
    werte = jpegKopf(b);
  } else if (b.length >= 24 && ascii(b, 0, 8) === '\x89PNG\r\n\x1a\n') {
    format = 'png';
    werte = { breite: u32(b, 16, false), hoehe: u32(b, 20, false) };
  } else if (b.length >= 10 && ascii(b, 0, 4) === 'GIF8') {
    format = 'gif';
    werte = { breite: u16(b, 6, true), hoehe: u16(b, 8, true) };
  } else if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') {
    format = 'webp';
  } else if (b.length >= 12 && ascii(b, 4, 4) === 'ftyp') {
    const marke = ascii(b, 8, 4);
    if (HEIF_MARKEN.has(marke)) format = 'heic';
    else if (marke === 'avif' || marke === 'avis') format = 'avif';
  } else if (b.length >= 2 && ascii(b, 0, 2) === 'BM') {
    format = 'bmp';
  }
  const drehung = werte.drehung || 1;
  const { breite = null, hoehe = null } = werte;
  const bekannt = breite > 0 && hoehe > 0;
  const quer = drehung >= 5;
  return {
    format,
    breite: bekannt ? breite : null,
    hoehe: bekannt ? hoehe : null,
    drehung,
    angezeigt: bekannt ? { breite: quer ? hoehe : breite, hoehe: quer ? breite : hoehe } : null,
  };
}

// ---------- Browser-Teil ----------

// Zeichenfläche: OffscreenCanvas, wo vorhanden, sonst ein normales Canvas-Element. frei() setzt die Grösse auf 0,
// damit Safari den Speicher sofort zurückgibt (Safari begrenzt den gesamten Canvas-Speicher).
export function neueFlaeche(breite, hoehe) {
  if (typeof OffscreenCanvas === 'function') {
    const flaeche = new OffscreenCanvas(breite, hoehe);
    return {
      bild: flaeche,
      ctx: flaeche.getContext('2d'),
      toBlob: (q) => flaeche.convertToBlob({ type: 'image/jpeg', quality: q }),
      frei: () => {
        flaeche.width = 0;
        flaeche.height = 0;
      },
    };
  }
  const flaeche = document.createElement('canvas');
  flaeche.width = breite;
  flaeche.height = hoehe;
  return {
    bild: flaeche,
    ctx: flaeche.getContext('2d'),
    toBlob: (q) =>
      new Promise((ok, fehl) =>
        flaeche.toBlob((b) => (b ? ok(b) : fehl(new Error('Das Bild konnte nicht erzeugt werden.'))), 'image/jpeg', q),
      ),
    frei: () => {
      flaeche.width = 0;
      flaeche.height = 0;
    },
  };
}

async function ladeUeberImage(datei) {
  const url = URL.createObjectURL(datei);
  const bild = new Image();
  const frei = () => {
    bild.src = '';
    URL.revokeObjectURL(url);
  };
  try {
    bild.src = url;
    await bild.decode();
    return { quelle: bild, breite: bild.naturalWidth, hoehe: bild.naturalHeight, frei };
  } catch (fehler) {
    frei();
    throw fehler;
  }
}

function standardUmgebung() {
  return {
    createImageBitmap: typeof globalThis.createImageBitmap === 'function' ? (...a) => globalThis.createImageBitmap(...a) : undefined,
    ladeImage: typeof globalThis.Image === 'function' ? ladeUeberImage : undefined,
    neueFlaeche,
  };
}

const alsBild = (bitmap, methode, original) => ({
  quelle: bitmap,
  breite: bitmap.width,
  hoehe: bitmap.height,
  original: original || { breite: bitmap.width, hoehe: bitmap.height },
  methode,
  frei: () => bitmap.close?.(),
});

// Dekodiert direkt in Zielgrösse. Die Grösse gilt für das aufrechte Bild (so macht es Chromium). Dreht ein Gerät erst
// nach dem Skalieren, kommen Breite und Höhe vertauscht und verzerrt zurück: dann ein zweiter Versuch mit vertauschter Vorgabe.
// Ignoriert ein Gerät die Zielgrösse, kommt das volle Bild zurück und wird beim Zeichnen verkleinert.
async function bitmapInZielgroesse(cib, datei, ziel, original) {
  const optionen = (w, h) => ({ imageOrientation: 'from-image', resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
  const bm = await cib(datei, optionen(ziel.w, ziel.h));
  if (bm.width === ziel.w && bm.height === ziel.h) return alsBild(bm, 'bitmap-verkleinert', original);
  if (bm.width === ziel.h && bm.height === ziel.w && ziel.w !== ziel.h) {
    bm.close?.();
    const zweit = await cib(datei, optionen(ziel.h, ziel.w));
    if (zweit.width === ziel.w && zweit.height === ziel.h) return alsBild(zweit, 'bitmap-verkleinert', original);
    zweit.close?.();
    throw new Error('Ausrichtung nach dem Skalieren nicht eindeutig');
  }
  return alsBild(bm, 'bitmap');
}

// Versucht der Reihe nach: volles Bitmap, Bitmap in Zielgrösse (bei grossen Bildern zuerst), Image-Element.
async function dekodiere(datei, kopf, maxKante, umg) {
  const cib = umg.createImageBitmap;
  const gross = kopf.angezeigt ? kopf.angezeigt.breite * kopf.angezeigt.hoehe > GROSS_PIXEL : false;
  const wege = [];
  if (typeof cib === 'function') {
    const voll = async () => alsBild(await cib(datei, { imageOrientation: 'from-image' }), 'bitmap');
    const angezeigt = kopf.angezeigt;
    const klein = angezeigt
      ? () => bitmapInZielgroesse(cib, datei, fitLongEdge(angezeigt.breite, angezeigt.hoehe, maxKante), angezeigt)
      : null;
    wege.push(...(gross ? [klein, voll] : [voll, klein]));
  }
  if (typeof umg.ladeImage === 'function') {
    wege.push(async () => {
      const r = await umg.ladeImage(datei);
      return { ...r, original: { breite: r.breite, hoehe: r.hoehe }, methode: 'image' };
    });
  }
  let letzter;
  for (const weg of wege.filter(Boolean)) {
    try {
      const bild = await weg();
      if (bild.breite > 0 && bild.hoehe > 0) return bild;
      bild.frei();
      letzter = new Error('Bild ohne Fläche');
    } catch (fehler) {
      letzter = fehler;
    }
  }
  throw new FotoFehler(grundFuer(kopf, gross, letzter), letzter);
}

function grundFuer(kopf, gross, fehler) {
  if (!kopf.format) return 'keinBild';
  if (kopf.format === 'heic' || kopf.format === 'avif') return 'format';
  if (gross || fehler?.name === 'RangeError' || fehler?.name === 'QuotaExceededError') return 'zuGross';
  return 'unlesbar';
}

// Verkleinert ein Foto für die Ablage. Gibt die JPEG-Daten als ArrayBuffer zurück; bytes ist die echte Grösse,
// auch wenn die Zielgrösse an der kleinsten Stufe noch überschritten ist (zielErreicht: false). Fehler: FotoFehler.
export async function bereiteFotoVor(datei, opts = {}) {
  const { maxKante = FOTO_MAX_KANTE, qualitaet = FOTO_QUALITAET, maxBytes = FOTO_ZIEL_BYTES } = opts;
  const umg = { ...standardUmgebung(), ...opts.umgebung };
  if (!datei || typeof datei.slice !== 'function' || typeof datei.size !== 'number') throw new FotoFehler('keinBild');
  if (datei.size === 0) throw new FotoFehler('leer');

  let kopf;
  try {
    kopf = leseKopf(new Uint8Array(await datei.slice(0, KOPF_BYTES).arrayBuffer()));
  } catch (fehler) {
    throw new FotoFehler('lesen', fehler);
  }

  const bild = await dekodiere(datei, kopf, maxKante, umg);
  const { w, h } = fitLongEdge(bild.breite, bild.hoehe, maxKante);
  let flaeche;
  try {
    flaeche = umg.neueFlaeche(w, h);
    const { ctx } = flaeche;
    // JPEG kennt keine Transparenz: ohne weissen Grund würden durchsichtige Stellen schwarz
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bild.quelle, 0, 0, w, h);
  } catch (fehler) {
    flaeche?.frei();
    throw new FotoFehler('verarbeiten', fehler);
  } finally {
    // Das dekodierte Bild ist nach dem Zeichnen nicht mehr nötig
    bild.frei();
  }

  try {
    const kodiert = await encodeToTarget(
      async (q) => {
        const blob = await flaeche.toBlob(q);
        if (!blob || !blob.size) throw new Error('Leeres JPEG');
        return blob;
      },
      { qualities: qualitaetsStufen(qualitaet), maxBytes },
    );
    const data = await kodiert.blob.arrayBuffer();
    return {
      data,
      bytes: data.byteLength,
      breite: w,
      hoehe: h,
      typ: 'image/jpeg',
      qualitaet: kodiert.qualitaet,
      zielErreicht: kodiert.zielErreicht,
      methode: bild.methode,
      quelle: { ...bild.original },
    };
  } catch (fehler) {
    throw new FotoFehler('verarbeiten', fehler);
  } finally {
    flaeche.frei();
  }
}

// ---------- Hilfen zum Verkleinern (Bild laden, Zielgrösse, Qualitätsstufen) ----------

// Bild laden: zuerst createImageBitmap mit Ausrichtung aus den Bilddaten, sonst über ein Image-Element.
async function ladeBild(datei) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(datei, { imageOrientation: 'from-image' });
      return { quelle: bitmap, breite: bitmap.width, hoehe: bitmap.height, methode: 'bitmap', frei: () => bitmap.close?.() };
    } catch {
      /* weiter mit dem Image-Element */
    }
  }
  const url = URL.createObjectURL(datei);
  try {
    const bild = new Image();
    bild.src = url;
    await bild.decode();
    return { quelle: bild, breite: bild.naturalWidth, hoehe: bild.naturalHeight, methode: 'image', frei: () => URL.revokeObjectURL(url) };
  } catch (fehler) {
    URL.revokeObjectURL(url);
    throw fehler;
  }
}

// Einfaches Verkleinern ohne Prüfungen (Rückgabe als Blob, Fehler unverändert). Für die App gilt bereiteFotoVor.
export async function shrinkImage(datei, { maxEdge, quality, maxBytes }) {
  const bild = await ladeBild(datei);
  try {
    const { w, h } = fitLongEdge(bild.breite, bild.hoehe, maxEdge);
    const flaeche = neueFlaeche(w, h);
    flaeche.ctx.imageSmoothingQuality = 'high';
    flaeche.ctx.drawImage(bild.quelle, 0, 0, w, h);
    const stufen = maxBytes === undefined ? [quality] : qualitaetsStufen(quality);
    const kodiert = await encodeToTarget((q) => flaeche.toBlob(q), { qualities: stufen, maxBytes });
    return { ...kodiert, width: w, height: h, methode: bild.methode, quelle: { width: bild.breite, height: bild.hoehe } };
  } finally {
    bild.frei();
  }
}
