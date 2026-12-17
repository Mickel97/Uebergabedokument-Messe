// Abschliessen eines Protokolls: Sperre, Zeitpunkt und Snapshot der Klartexte. Reine Funktionen ohne DOM.
import { formatDatum, formatZeit } from './format.js';
import { ABSCHNITTE, APP_TEXTE, ENTSCHEIDE, GEWERKE, RECHTSTEXT, SCHEMA_VERSION, TEXTE, UNTERLAGEN } from './schema.js';

export const istGesperrt = (p) => p?.status === 'abgeschlossen';

// Sieht ein Speicherinhalt wie ein PDF aus (ArrayBuffer, nicht leer, beginnt mit «%PDF-»)? Schützt vor leeren oder
// beschädigten Datensätzen und vor untergeschobenen Dateien beim Import.
export function istGueltigesPdf(daten) {
  if (!(daten instanceof ArrayBuffer) || daten.byteLength < 8) return false;
  return new TextDecoder('latin1').decode(new Uint8Array(daten, 0, 5)) === '%PDF-';
}

// Klartexte, wie sie beim Abschliessen galten. Ein altes Protokoll zeigt so, was damals unterschrieben wurde, auch wenn
// sich das Schema später ändert (Spec 5.2).
export function erzeugeSnapshot() {
  return structuredClone({
    schema: SCHEMA_VERSION,
    abschnitte: ABSCHNITTE.map((a) => ({ id: a.id, nr: a.nr, titel: a.titel })),
    gewerke: GEWERKE.map((g) => ({ code: g.code, titel: g.titel, positionen: g.positionen.map((p) => ({ id: p.id, text: p.text })) })),
    unterlagen: UNTERLAGEN.map((u) => ({ id: u.id, text: u.text })),
    entscheide: ENTSCHEIDE.map((e) => ({ wert: e.wert, titel: e.titel, text: e.text, ...(e.terminLabel ? { terminLabel: e.terminLabel } : {}) })),
    rechtstext: RECHTSTEXT,
    texte: { untertitel: TEXTE.untertitel, grundlage: TEXTE.grundlage },
  });
}

// Kopie mit Status «abgeschlossen», lockedAt aus jetzt und Snapshot. Ein abgeschlossenes Protokoll lässt sich nicht erneut abschliessen.
export function schliesseAb(p, jetzt = new Date()) {
  if (istGesperrt(p)) throw new Error('Das Protokoll ist bereits abgeschlossen.');
  const kopie = structuredClone(p);
  kopie.status = 'abgeschlossen';
  kopie.lockedAt = jetzt.toISOString();
  kopie.updatedAt = kopie.lockedAt;
  kopie.snapshot = erzeugeSnapshot();
  return kopie;
}

// Datum (tt.mm.jjjj) und Uhrzeit (HH:MM) in lokaler Zeit aus einem ISO-Zeitpunkt, oder null bei ungültigem Wert.
export function sperrzeit(lockedAt) {
  if (typeof lockedAt !== 'string' || !lockedAt) return null;
  const d = new Date(lockedAt);
  if (Number.isNaN(d.getTime())) return null;
  const zwei = (n) => String(n).padStart(2, '0');
  const lokal = `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
  return { datum: formatDatum(lokal), zeit: formatZeit(`${zwei(d.getHours())}:${zwei(d.getMinutes())}`) };
}

// Sperrvermerk. Ohne gültigen Zeitpunkt steht der Satz ohne «am … um …».
export function sperrText(lockedAt) {
  const z = sperrzeit(lockedAt);
  const satz = APP_TEXTE.sperrvermerk;
  return z ? satz.replace('{datum}', z.datum).replace('{zeit}', z.zeit) : satz.replace(' am {datum} um {zeit}', '');
}
