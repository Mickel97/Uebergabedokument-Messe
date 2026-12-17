// PDF des Protokolls im Browser erzeugen: pdfmake bei Bedarf laden, Schriften und Bilder einmal lesen und über
// das virtuelle Dateisystem übergeben (pdfmake ruft zur Laufzeit nichts ab), Dokument bauen, Blob liefern.
import { mangelHatInhalt } from '../protokoll.js';
import { buildDokument } from './dokument.js';

const SCHRIFTEN = ['Inter-400.ttf', 'Inter-700.ttf', 'ReemKufi-700.ttf'];
const SCHRIFT_FAMILIEN = {
  Inter: { normal: 'Inter-400.ttf', bold: 'Inter-700.ttf', italics: 'Inter-400.ttf', bolditalics: 'Inter-700.ttf' },
  ReemKufi: { normal: 'ReemKufi-700.ttf', bold: 'ReemKufi-700.ttf', italics: 'ReemKufi-700.ttf', bolditalics: 'ReemKufi-700.ttf' },
};

let pdfmakeLaden = null;
let dateienLaden = null;

// pdfmake (rund 900 KB) erst bei Bedarf laden, nicht beim Start der App
export function ladePdfmake() {
  if (globalThis.pdfMake) return Promise.resolve(globalThis.pdfMake);
  pdfmakeLaden ??= new Promise((ok, fehl) => {
    const skript = document.createElement('script');
    skript.src = new URL('../../vendor/pdfmake.min.js', import.meta.url).href;
    skript.onload = () => (globalThis.pdfMake ? ok(globalThis.pdfMake) : fehl(new Error('pdfmake nicht verfügbar')));
    skript.onerror = () => {
      pdfmakeLaden = null;
      skript.remove();
      fehl(new Error('pdfmake konnte nicht geladen werden'));
    };
    document.head.append(skript);
  });
  return pdfmakeLaden;
}

async function bytes(url) {
  const antwort = await fetch(url);
  if (!antwort.ok) throw new Error(`Datei nicht geladen: ${url} (${antwort.status})`);
  return new Uint8Array(await antwort.arrayBuffer());
}

// Base64 in Stücken, ohne btoa auf Text (Umlaute), nur auf Binärdaten
function base64(daten) {
  let binaer = '';
  for (let i = 0; i < daten.length; i += 0x8000) binaer += String.fromCharCode.apply(null, daten.subarray(i, i + 0x8000));
  return btoa(binaer);
}

async function ladeDateien(pdfMake, assetUrl) {
  dateienLaden ??= (async () => {
    const vfs = {};
    for (const datei of SCHRIFTEN) vfs[datei] = { data: await bytes(assetUrl(`assets/fonts/${datei}`)) };
    const [briefbogen, logo, qr] = await Promise.all([
      bytes(assetUrl('assets/img/briefbogen.jpg')),
      bytes(assetUrl('assets/img/logo.png')),
      bytes(assetUrl('assets/img/qr.svg')),
    ]);
    pdfMake.addVirtualFileSystem(vfs);
    pdfMake.setFonts(SCHRIFT_FAMILIEN);
    return {
      briefbogen: `data:image/jpeg;base64,${base64(briefbogen)}`,
      logo: `data:image/png;base64,${base64(logo)}`,
      qr: new TextDecoder().decode(qr),
    };
  })().catch((fehler) => {
    dateienLaden = null;
    throw fehler;
  });
  return dateienLaden;
}

// Seitenzahl aus dem erzeugten PDF: Seitenobjekte «/Type /Page» (nicht «/Pages»)
export function zaehleSeiten(daten) {
  const text = new TextDecoder('latin1').decode(daten);
  return (text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
}

const istJpeg = (b) => b.length > 3 && b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF;

// Kann der Browser das Bild lesen? Ein JPEG-Anfang allein genügt nicht: Ein beschädigtes Bild würde in pdfmake die ganze
// Erzeugung abbrechen. Ohne createImageBitmap (alte Umgebungen) bleibt es bei der Prüfung des Anfangs.
async function laesstSichLesen(bytes) {
  if (typeof createImageBitmap !== 'function') return true;
  try {
    const bild = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
    bild.close?.();
    return true;
  } catch {
    return false;
  }
}

function alsBytes(daten) {
  if (Object.prototype.toString.call(daten) === '[object ArrayBuffer]') return new Uint8Array(daten);
  if (ArrayBuffer.isView(daten)) return new Uint8Array(daten.buffer, daten.byteOffset, daten.byteLength);
  return null;
}

// Fotos der gedruckten Mängel einmal laden (ladeFoto(id): ArrayBuffer, Uint8Array oder null) und als JPEG-Daten-URL
// liefern. Die JPEG-Bytes gehen unverändert ins PDF. Fehlt ein Bild, scheitert das Laden oder ist es kein JPEG,
// steht die ID in «fehlend» und das PDF zeigt an dieser Stelle den Platzhalter.
export async function ladeFotos(protokoll, ladeFoto) {
  const fotos = {};
  const fehlend = [];
  if (typeof ladeFoto !== 'function') return { fotos, fehlend };
  const ids = [...new Set(protokoll.maengel.filter(mangelHatInhalt).flatMap((m) => (m.fotos ?? []).map((f) => f.id)))];
  for (const id of ids) {
    let daten = null;
    try {
      daten = alsBytes(await ladeFoto(id));
    } catch {
      daten = null;
    }
    if (daten && istJpeg(daten) && (await laesstSichLesen(daten))) fotos[id] = `data:image/jpeg;base64,${base64(daten)}`;
    else fehlend.push(id);
  }
  return { fotos, fehlend };
}

// opts: { assetUrl, jetzt?, ladeFoto? }. Ohne ladeFoto erscheinen statt der Fotos Platzhalter.
export async function erzeugePdf(protokoll, opts) {
  const start = performance.now();
  const pdfMake = await ladePdfmake();
  const assets = await ladeDateien(pdfMake, opts.assetUrl);
  const { fotos, fehlend } = await ladeFotos(protokoll, opts.ladeFoto);
  const { definition, ersetzt } = buildDokument({ protokoll, assets: { ...assets, fotos }, zeit: opts.jetzt ?? new Date() });
  const blob = await pdfMake.createPdf(definition).getBlob();
  const seiten = zaehleSeiten(new Uint8Array(await blob.arrayBuffer()));
  return { blob, bytes: blob.size, seiten, ms: Math.round(performance.now() - start), ersetzt, fehlendeFotos: fehlend };
}

// Leere Druckvorlage zum Ausdrucken und Ausfüllen von Hand. opts: { assetUrl, jetzt? }. Gleiche Lade- und
// Schriftlogik wie erzeugePdf, ohne Protokoll und ohne Fotos.
export async function erzeugeVorlagePdf(opts) {
  const start = performance.now();
  const pdfMake = await ladePdfmake();
  const assets = await ladeDateien(pdfMake, opts.assetUrl);
  const { definition } = buildDokument({ assets, zeit: opts.jetzt ?? new Date(), vorlage: true });
  const blob = await pdfMake.createPdf(definition).getBlob();
  const seiten = zaehleSeiten(new Uint8Array(await blob.arrayBuffer()));
  return { blob, bytes: blob.size, seiten, ms: Math.round(performance.now() - start) };
}
