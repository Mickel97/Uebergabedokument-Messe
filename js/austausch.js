// Protokolle als Datei sichern und laden (JSON). Der Export enthält alle Daten des Protokolls samt Kundendaten, Fotos
// und bei abgeschlossenen Protokollen das PDF. Der Import legt immer ein NEUES Protokoll an, nie ein Überschreiben.
import { dateiname } from './versand.js';
import { migriere } from './db.js';
import { fotoUebersicht } from './protokoll.js';
import { SCHEMA_VERSION } from './schema.js';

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
  if (typeof text !== 'string') throw new Error('Ein Bild in der Datei ist beschädigt.');
  let roh;
  try {
    roh = atob(text);
  } catch {
    throw new Error('Ein Bild in der Datei ist beschädigt.');
  }
  const bytes = new Uint8Array(roh.length);
  for (let i = 0; i < roh.length; i++) bytes[i] = roh.charCodeAt(i);
  return bytes.buffer;
}

const neueId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export async function exportiere(db, protokollId) {
  const p = await db.lade(protokollId);
  if (!p) throw new Error('Das Protokoll wurde nicht gefunden.');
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
    pdf: pdf ? { name: pdf.name, bytes: pdf.bytes, erstellt: pdf.erstellt, seiten: pdf.seiten, daten: nachBase64(pdf.data) } : null,
  };
  const name = dateiname(p.fields, new Date(p.createdAt || Date.now())).replace('_Übergabeprotokoll.pdf', '_Protokoll.json');
  return { name, blob: new Blob([JSON.stringify(inhalt)], { type: 'application/json' }) };
}

const istObjekt = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

function pruefe(inhalt) {
  if (!istObjekt(inhalt) || inhalt.format !== FORMAT || !istObjekt(inhalt.protokoll)) throw new Error('Die Datei ist kein Protokoll dieser App.');
  if (!Number.isInteger(inhalt.version) || inhalt.version > DATEI_VERSION) throw new Error('Die Datei stammt von einer neueren Version der App.');
  const p = inhalt.protokoll;
  if (typeof p.id !== 'string' || !p.id) throw new Error('Das Protokoll in der Datei ist unvollständig.');
  if (Number.isInteger(p.schema) && p.schema > SCHEMA_VERSION) throw new Error('Das Protokoll stammt von einer neueren Version der App.');
  if (!istObjekt(p.fields ?? {}) || !istObjekt(p.check ?? {}) || !istObjekt(p.notes ?? {}) || !istObjekt(p.extra ?? {}) || !istObjekt(p.unterlagen ?? {})) {
    throw new Error('Das Protokoll in der Datei ist unvollständig.');
  }
  for (const liste of ['anw', 'keys', 'maengel', 'nachbest']) if (p[liste] !== undefined && !Array.isArray(p[liste])) throw new Error('Das Protokoll in der Datei ist unvollständig.');
  if (inhalt.fotos !== undefined && !Array.isArray(inhalt.fotos)) throw new Error('Das Protokoll in der Datei ist unvollständig.');
  if (p.status === 'abgeschlossen' && !(istObjekt(inhalt.pdf) && typeof inhalt.pdf.daten === 'string')) throw new Error('Das abgeschlossene Protokoll enthält kein PDF.');
}

// Gibt die ID des neuen Protokolls zurück. Wirft Error mit einer verständlichen deutschen Meldung.
export async function importiere(db, text) {
  if (typeof text !== 'string' || text.length > MAX_ZEICHEN) throw new Error('Die Datei ist zu gross.');
  let inhalt;
  try {
    inhalt = JSON.parse(text);
  } catch {
    throw new Error('Die Datei ist kein gültiges Protokoll.');
  }
  pruefe(inhalt);

  // Alles im Arbeitsspeicher vorbereiten, bevor etwas gespeichert wird
  const p = migriere(structuredClone(inhalt.protokoll));
  const idNeu = neueId();
  const fotoIds = new Map();
  const bilder = [];
  for (const f of inhalt.fotos ?? []) {
    if (!istObjekt(f) || typeof f.id !== 'string') throw new Error('Ein Bild in der Datei ist beschädigt.');
    const neu = neueId();
    fotoIds.set(f.id, neu);
    bilder.push({ id: neu, mangelId: typeof f.mangelId === 'string' ? f.mangelId : '', typ: typeof f.typ === 'string' ? f.typ : 'image/jpeg', data: vonBase64(f.daten) });
  }
  for (const m of p.maengel ?? []) {
    m.fotos = (m.fotos ?? []).filter((f) => fotoIds.has(f?.id)).map((f) => ({ ...f, id: fotoIds.get(f.id) }));
  }
  const pdf = p.status === 'abgeschlossen' ? { data: vonBase64(inhalt.pdf.daten), name: String(inhalt.pdf.name ?? 'Protokoll.pdf'), bytes: Number(inhalt.pdf.bytes) || undefined, seiten: inhalt.pdf.seiten, erstellt: inhalt.pdf.erstellt ?? p.lockedAt } : null;
  p.id = idNeu;

  try {
    for (const b of bilder) await db.speichereFoto({ id: b.id, protokollId: idNeu, mangelId: b.mangelId, data: b.data, bytes: b.data.byteLength, typ: b.typ });
    if (pdf) await db.speichereAbschluss(p, pdf);
    else await db.speichere(p);
  } catch (fehler) {
    await db.loesche(idNeu).catch(() => {}); // keine Bilder eines gescheiterten Imports zurücklassen
    throw new Error(`Das Protokoll konnte nicht gespeichert werden. ${fehler?.message ?? ''}`.trim());
  }
  return idNeu;
}
