// Protokolle als Datei sichern und laden (JSON). Der Export enthält alle Daten des Protokolls samt Kundendaten, Fotos
// und bei abgeschlossenen Protokollen das PDF. Der Import legt immer ein NEUES Protokoll an, nie ein Überschreiben.
import { istGueltigesPdf } from './abschluss.js';
import { dateiname } from './versand.js';
import { migriere } from './db.js';
import { fotoUebersicht } from './protokoll.js';
import { APP_TEXTE, SCHEMA_VERSION } from './schema.js';

const FORMAT = 'uebergabe-protokoll';
const DATEI_VERSION = 1;
const MAX_ZEICHEN = 60 * 1024 * 1024;

function nachBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function vonBase64(text) {
  if (typeof text !== 'string') throw new Error(APP_TEXTE.importBildDefekt);
  let roh;
  try {
    roh = atob(text);
  } catch {
    throw new Error(APP_TEXTE.importBildDefekt);
  }
  const bytes = new Uint8Array(roh.length);
  for (let i = 0; i < roh.length; i++) bytes[i] = roh.charCodeAt(i);
  return bytes.buffer;
}

const neueId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export async function exportiere(db, protokollId) {
  const p = await db.lade(protokollId);
  if (!p) throw new Error(APP_TEXTE.protokollNichtGefunden);
  const fotos = [];
  for (const id of fotoUebersicht(p).ids) {
    const f = await db.ladeFoto(id);
    if (f) fotos.push({ id, mangelId: f.mangelId, typ: f.typ, bytes: f.bytes, daten: nachBase64(f.data) });
  }
  const pdf = p.status === 'abgeschlossen' ? await db.ladePdf(p.id) : null;
  const inhalt = {
    format: FORMAT,
    version: DATEI_VERSION,
    exportiert: new Date().toISOString(),
    protokoll: p,
    fotos,
    pdf: pdf ? { name: pdf.name, bytes: pdf.bytes, erstellt: pdf.erstellt, seiten: pdf.seiten, fehlend: pdf.fehlend, ersetzt: pdf.ersetzt, daten: nachBase64(pdf.data) } : null,
  };
  const text = JSON.stringify(inhalt);
  // Eine Sicherung, die sich nicht mehr laden lässt, ist keine: lieber gleich sagen
  if (text.length > MAX_ZEICHEN) throw new Error(APP_TEXTE.sichernZuGross);
  const name = dateiname(p.fields, new Date(p.createdAt || Date.now())).replace('_Übergabeprotokoll.pdf', '_Protokoll.json');
  return { name, blob: new Blob([text], { type: 'application/json' }) };
}

const istObjekt = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const UNTERSCHRIFT = /^data:image\/png;base64,[A-Za-z0-9+/=]*$/;
const istDatum = (x) => typeof x === 'string' && x !== '' && !Number.isNaN(new Date(x).getTime());
const unvollstaendig = () => new Error(APP_TEXTE.importUnvollstaendig);

// Prüft die Struktur gründlich: Was hier durchgeht, lässt sich später öffnen, bearbeiten und als PDF ausgeben.
function pruefe(inhalt) {
  if (!istObjekt(inhalt) || inhalt.format !== FORMAT || !istObjekt(inhalt.protokoll)) throw new Error(APP_TEXTE.importKeinProtokoll);
  if (!Number.isInteger(inhalt.version) || inhalt.version > DATEI_VERSION) throw new Error(APP_TEXTE.importZuNeu);
  const p = inhalt.protokoll;
  if (typeof p.id !== 'string' || !p.id) throw unvollstaendig();
  if (!Number.isInteger(p.schema) || p.schema < 1) throw unvollstaendig();
  if (p.schema > SCHEMA_VERSION) throw new Error(APP_TEXTE.importProtokollZuNeu);
  if (p.status !== 'entwurf' && p.status !== 'abgeschlossen') throw unvollstaendig();
  for (const feld of ['fields', 'check', 'notes', 'extra', 'unterlagen']) if (!istObjekt(p[feld] ?? {})) throw unvollstaendig();
  for (const liste of ['anw', 'keys', 'maengel', 'nachbest']) {
    if (p[liste] !== undefined && (!Array.isArray(p[liste]) || !p[liste].every(istObjekt))) throw unvollstaendig();
  }
  for (const m of p.maengel ?? []) {
    if (typeof m.id !== 'string' || (m.fotos !== undefined && (!Array.isArray(m.fotos) || !m.fotos.every((f) => istObjekt(f) && typeof f.id === 'string')))) throw unvollstaendig();
  }
  for (const sig of [p.sigK, p.sigE]) {
    if (sig === undefined || sig === null) continue;
    // Eine Unterschrift ist ein eingebettetes PNG, nie eine Adresse (sonst löste das Öffnen eine Netzanfrage aus)
    if (!istObjekt(sig) || (sig.bild !== undefined && sig.bild !== null && !(typeof sig.bild === 'string' && UNTERSCHRIFT.test(sig.bild)))) throw new Error(APP_TEXTE.importUnterschriftDefekt);
  }
  if (inhalt.fotos !== undefined && !Array.isArray(inhalt.fotos)) throw unvollstaendig();
  if (p.status === 'abgeschlossen' && (!istDatum(p.lockedAt) || !(istObjekt(inhalt.pdf) && typeof inhalt.pdf.daten === 'string'))) throw new Error(APP_TEXTE.importOhnePdf);
}

// Dateiname des PDF: nur ein einfacher Name, nie ein Pfad oder Steuerzeichen
function pdfName(name) {
  const roh = typeof name === 'string' ? name : '';
  // eslint-disable-next-line no-control-regex
  const sauber = roh.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim();
  return /\.pdf$/i.test(sauber) && sauber.length <= 200 ? sauber : 'Protokoll.pdf';
}

// Gibt die ID des neuen Protokolls zurück. Wirft Error mit einer verständlichen deutschen Meldung.
export async function importiere(db, text) {
  if (typeof text !== 'string' || text.length > MAX_ZEICHEN) throw new Error(APP_TEXTE.dateiZuGross);
  let inhalt;
  try {
    inhalt = JSON.parse(text);
  } catch {
    throw new Error(APP_TEXTE.importUngueltig);
  }
  pruefe(inhalt);

  // Alles im Arbeitsspeicher vorbereiten, bevor etwas gespeichert wird
  let p;
  try {
    p = migriere(structuredClone(inhalt.protokoll));
  } catch {
    throw unvollstaendig();
  }
  const idNeu = neueId();
  const fotoIds = new Map();
  const bilder = [];
  for (const f of inhalt.fotos ?? []) {
    if (!istObjekt(f) || typeof f.id !== 'string') throw new Error(APP_TEXTE.importBildDefekt);
    const neu = neueId();
    fotoIds.set(f.id, neu);
    bilder.push({ id: neu, mangelId: typeof f.mangelId === 'string' ? f.mangelId : '', typ: typeof f.typ === 'string' ? f.typ : 'image/jpeg', data: vonBase64(f.daten) });
  }
  for (const m of p.maengel ?? []) {
    m.fotos = (m.fotos ?? []).filter((f) => fotoIds.has(f?.id)).map((f) => ({ ...f, id: fotoIds.get(f.id) }));
  }
  let pdf = null;
  if (p.status === 'abgeschlossen') {
    const daten = vonBase64(inhalt.pdf.daten);
    if (!istGueltigesPdf(daten)) throw new Error(APP_TEXTE.importOhnePdf);
    const i = inhalt.pdf;
    pdf = {
      data: daten,
      name: pdfName(i.name),
      bytes: daten.byteLength, // massgebend ist, was wirklich ankam, nicht die Angabe in der Datei
      seiten: Number.isInteger(i.seiten) && i.seiten > 0 ? i.seiten : undefined,
      erstellt: istDatum(i.erstellt) ? i.erstellt : p.lockedAt,
      fehlend: Number.isInteger(i.fehlend) && i.fehlend > 0 ? i.fehlend : undefined,
      ersetzt: Array.isArray(i.ersetzt) ? i.ersetzt.filter((z) => typeof z === 'string') : undefined,
    };
  }
  p.id = idNeu;

  try {
    for (const b of bilder) await db.speichereFoto({ id: b.id, protokollId: idNeu, mangelId: b.mangelId, data: b.data, bytes: b.data.byteLength, typ: b.typ });
    if (pdf) await db.speichereAbschluss(p, pdf);
    else await db.speichere(p);
  } catch (fehler) {
    await db.loesche(idNeu).catch(() => {}); // keine Bilder eines gescheiterten Imports zurücklassen
    throw new Error(`${APP_TEXTE.importSpeichernFehler} ${fehler?.message ?? ''}`.trim());
  }
  return idNeu;
}
