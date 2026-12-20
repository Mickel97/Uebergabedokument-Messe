// Zustand des Protokolls: reine Funktionen ohne DOM. Sie verändern das übergebene Protokoll und geben es zurück
// (bei Hinzufügen einer Zeile die neue Zeile). Unbekannte Schlüssel werfen einen Fehler, damit Tippfehler auffallen.
import { FELDER, GEWERKE, SCHEMA_VERSION, SCHLUESSEL_VORGABEN, UNTERLAGEN } from './schema.js';

const STATUSWERTE = ['ok', 'warn', 'na', ''];
const FELDSCHLUESSEL = new Set([...Object.keys(FELDER), 'entscheid', 'neuer_termin']);
const POSITIONEN = new Set(GEWERKE.flatMap((g) => g.positionen.map((p) => p.id)));
const UNTERLAGEN_IDS = new Set(UNTERLAGEN.map((u) => u.id));

let laufnummer = 0;
function standardId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  laufnummer += 1;
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${laufnummer}`;
}

export function neuerMangel(erzeugeId = standardId) {
  return { id: erzeugeId(), gewerk: '', ort: '', text: '', prio: '', frist: '', verantw: 'EVENOMENT AG', erledigt: '', visum: '', fotos: [] };
}

// Hat der Mangel irgendeine Eingabe? Die Vorgabe beim Verantwortlichen allein zählt nicht.
// Leere Mängel erscheinen weder im PDF noch in den Prüfhinweisen.
export function mangelHatInhalt(m) {
  const vorgabe = neuerMangel(() => '').verantw;
  const hat = (s) => typeof s === 'string' && s.trim() !== '';
  return (
    [m.gewerk, m.ort, m.text, m.prio, m.frist, m.erledigt, m.visum].some(hat) ||
    (hat(m.verantw) && m.verantw.trim() !== vorgabe) ||
    (Array.isArray(m.fotos) && m.fotos.length > 0)
  );
}

const ZEILEN = {
  anw: (id) => ({ id, name: '', firma: '', funktion: '' }),
  keys: (id) => ({ id, bez: '', anz: '', bem: '' }),
  nachbest: (id) => ({ id, was: '', menge: '', bis: '', durch: '' }),
  maengel: (id) => neuerMangel(() => id),
};

function pruefeGewerk(code) {
  if (!GEWERKE.some((g) => g.code === code)) throw new Error(`Unbekanntes Gewerk: ${code}`);
}

export function neuesProtokoll({ jetzt = new Date(), erzeugeId = standardId } = {}) {
  const zeit = jetzt.toISOString();
  return {
    id: erzeugeId(),
    schema: SCHEMA_VERSION,
    status: 'entwurf',
    createdAt: zeit,
    updatedAt: zeit,
    fields: {},
    check: {},
    notes: {},
    extra: {},
    anw: [ZEILEN.anw(erzeugeId()), ZEILEN.anw(erzeugeId())],
    keys: SCHLUESSEL_VORGABEN.map((bez) => ({ ...ZEILEN.keys(erzeugeId()), bez })),
    unterlagen: {},
    maengel: [],
    nachbest: [ZEILEN.nachbest(erzeugeId())],
    sigK: null,
    sigE: null,
  };
}

export function aktualisiereZeit(p, jetzt = new Date()) {
  p.updatedAt = jetzt.toISOString();
  return p;
}

export function setzeFeld(p, schluessel, wert) {
  if (!FELDSCHLUESSEL.has(schluessel)) throw new Error(`Unbekanntes Feld: ${schluessel}`);
  p.fields[schluessel] = wert;
  return p;
}

export function setzeStatus(p, positionsId, wert) {
  if (!POSITIONEN.has(positionsId)) throw new Error(`Unbekannte Position: ${positionsId}`);
  if (!STATUSWERTE.includes(wert)) throw new Error(`Unbekannter Status: ${wert}`);
  if (wert === '') delete p.check[positionsId];
  else p.check[positionsId] = wert;
  return p;
}

// «Alle i.O.» und «Alle n.A.»: ändert nur Positionen ohne Status, gesetzte Status (auch Mängel) bleiben.
export function setzeAlle(p, code, wert) {
  pruefeGewerk(code);
  if (wert !== 'ok' && wert !== 'na') throw new Error(`Unbekannter Status: ${wert}`);
  for (const pos of GEWERKE.find((g) => g.code === code).positionen) {
    if (!p.check[pos.id]) p.check[pos.id] = wert;
  }
  for (const e of p.extra[code] ?? []) {
    if (e.name && !e.v) e.v = wert;
  }
  return p;
}

export function fuegeExtraHinzu(p, code) {
  pruefeGewerk(code);
  const zeile = { id: standardId(), name: '', v: '' };
  (p.extra[code] ??= []).push(zeile);
  return zeile;
}

export function setzeExtra(p, code, id, teil) {
  pruefeGewerk(code);
  const zeile = (p.extra[code] ?? []).find((e) => e.id === id);
  if (!zeile) throw new Error(`Unbekannte eigene Position: ${id}`);
  if ('v' in teil && !STATUSWERTE.includes(teil.v)) throw new Error(`Unbekannter Status: ${teil.v}`);
  if ('name' in teil) zeile.name = teil.name;
  if ('v' in teil) zeile.v = teil.v;
  return p;
}

export function entferneExtra(p, code, id) {
  pruefeGewerk(code);
  p.extra[code] = (p.extra[code] ?? []).filter((e) => e.id !== id);
  return p;
}

export function setzeBemerkung(p, code, text) {
  pruefeGewerk(code);
  p.notes[code] = text;
  return p;
}

// Zähler eines Gewerks wie im Altformular: «3/9», «3/9, 1 Mangel», «3/9, 2 Mängel». Eigene Positionen zählen nur mit Name oder Status.
export function zaehler(p, code) {
  pruefeGewerk(code);
  const gewerk = GEWERKE.find((g) => g.code === code);
  const werte = gewerk.positionen
    .map((pos) => p.check[pos.id] || '')
    .concat((p.extra[code] ?? []).filter((e) => e.name || e.v).map((e) => e.v || ''));
  const fertig = werte.filter(Boolean).length;
  const maengel = werte.filter((v) => v === 'warn').length;
  const text = `${fertig}/${werte.length}${maengel ? `, ${maengel} ${maengel === 1 ? 'Mangel' : 'Mängel'}` : ''}`;
  return { fertig, gesamt: werte.length, maengel, text, hatMangel: maengel > 0 };
}

// Wie ein Gewerk im PDF erscheint: 'drucken', 'na' (alle Positionen n.A., das Gewerk fällt weg) oder 'leer' (keine Auswahl, fällt weg).
// Ein Gewerk bleibt, sobald eine Position i.O. oder Mangel hat, eine Bemerkung steht, eine eigene Position einen Namen trägt
// oder ein Mangel der Mängelliste das Gewerk nennt.
// Teils n.A., teils ohne Auswahl gilt als bearbeitet und bleibt (die offenen Positionen sollen im PDF sichtbar sein).
export function gewerkImPdf(p, code) {
  pruefeGewerk(code);
  const gewerk = GEWERKE.find((g) => g.code === code);
  // Eine eigene Position nur aus Leerzeichen und ohne Status ist keine Eingabe (wie eine leere Zeile)
  const extras = (p.extra?.[code] ?? []).filter((e) => String(e.name ?? '').trim() || e.v);
  const werte = gewerk.positionen.map((pos) => p.check?.[pos.id] || '').concat(extras.map((e) => e.v || ''));
  const bemerkung = String(p.notes?.[code] ?? '').trim();
  const eigeneMitName = extras.some((e) => String(e.name ?? '').trim());
  const mangelDazu = (p.maengel ?? []).some((m) => String(m?.gewerk ?? '').trim() === code); // ein Mangel mit Gewerk hat immer Inhalt
  if (bemerkung || eigeneMitName || mangelDazu) return 'drucken';
  if (werte.every((v) => !v)) return 'leer';
  if (werte.every((v) => v === 'na')) return 'na';
  return 'drucken'; // mindestens ein Eintrag (i.O., Mangel, ein fremder Wert) oder teils n.A. und teils offen
}

export function setzeUnterlage(p, id, an) {
  if (!UNTERLAGEN_IDS.has(id)) throw new Error(`Unbekannte Unterlage: ${id}`);
  if (an) p.unterlagen[id] = true;
  else delete p.unterlagen[id];
  return p;
}

function pruefeListe(liste) {
  if (!Object.hasOwn(ZEILEN, liste)) throw new Error(`Unbekannte Liste: ${liste}`);
}

export function fuegeZeileHinzu(p, liste) {
  pruefeListe(liste);
  const zeile = ZEILEN[liste](standardId());
  p[liste].push(zeile);
  return zeile;
}

// Mangel aus der Checkliste: ein Eintrag der Mängelliste mit vorgewähltem Gewerk und der Position, aus der er stammt.
// Mit der Position lässt sich später erkennen, ob zu einer Position mit Status «Mangel» schon ein Eintrag besteht.
export function fuegeMangelZurPositionHinzu(p, { gewerk, position, ort = '', text = '', prio = '', frist = '', verantw }) {
  pruefeGewerk(gewerk);
  if (typeof position !== 'string' || !position) throw new Error('Mangel ohne Position');
  const m = fuegeZeileHinzu(p, 'maengel');
  Object.assign(m, { gewerk, position, ort, text, prio, frist });
  if (typeof verantw === 'string') m.verantw = verantw;
  return m;
}

// Mangel aus der Mängelliste (ohne Position): ein Eintrag mit den Werten aus dem Blatt «Mangel erfassen». Das Gewerk darf ein Code oder
// ein von Hand eingetragener Text sein, auch leer.
export function fuegeMangelHinzu(p, { gewerk = '', ort = '', text = '', prio = '', frist = '', verantw } = {}) {
  const m = fuegeZeileHinzu(p, 'maengel');
  Object.assign(m, { gewerk, ort, text, prio, frist });
  if (typeof verantw === 'string') m.verantw = verantw;
  return m;
}

// Schreibt die Felder eines Mangels aus dem Blatt «Mangel erfassen» (nur die geänderten, nur die bekannten Schlüssel). Ein Mangel aus einer
// fremden Datei kann Schlüssel nicht haben: sie werden angelegt. Gibt zurück, ob etwas geändert wurde (false auch ohne den Mangel).
const MANGEL_SCHLUESSEL = ['gewerk', 'ort', 'text', 'prio', 'frist', 'verantw', 'erledigt', 'visum'];
export function setzeMangelFelder(p, id, werte) {
  const m = (p.maengel ?? []).find((x) => x.id === id);
  if (!m) return false;
  let geaendert = false;
  for (const k of MANGEL_SCHLUESSEL) {
    if (!(k in werte) || (m[k] ?? '') === werte[k]) continue;
    m[k] = werte[k];
    geaendert = true;
  }
  return geaendert;
}

// Gibt es zu dieser Position (Kennung einer Position oder einer eigenen Position) schon einen Mangel?
export const hatMangelZurPosition = (p, positionsId) => (p.maengel ?? []).some((m) => m.position === positionsId);

export function setzeZeile(p, liste, id, feld, wert) {
  pruefeListe(liste);
  const zeile = p[liste].find((z) => z.id === id);
  if (!zeile) throw new Error(`Unbekannte Zeile: ${id}`);
  if (feld === 'id' || !(feld in zeile)) throw new Error(`Unbekanntes Feld: ${feld}`);
  zeile[feld] = wert;
  return p;
}

export function entferneZeile(p, liste, id) {
  pruefeListe(liste);
  p[liste] = p[liste].filter((z) => z.id !== id);
  return p;
}

// Jede Unterschrift hat ihren eigenen Zeitstempel samt Zeitzone (Spec 5.2). Leer (null) löscht sie.
export function setzeUnterschrift(p, art, dataUrl, jetzt = new Date()) {
  if (art !== 'K' && art !== 'E') throw new Error(`Unbekannte Unterschrift: ${art}`);
  p[`sig${art}`] = dataUrl ? { bild: dataUrl, zeit: jetzt.toISOString(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone } : null;
  return p;
}

// ---------- Fotos je Mangel ----------
// Das Protokoll trägt nur Metadaten, die Bilddaten liegen im Foto-Store der Datenbank (js/db.js).

function findeMangel(p, mangelId) {
  const m = p.maengel.find((x) => x.id === mangelId);
  if (!m) throw new Error(`Unbekannter Mangel: ${mangelId}`);
  return m;
}

function findeFoto(m, fotoId) {
  const i = (m.fotos ?? []).findIndex((f) => f.id === fotoId);
  if (i < 0) throw new Error(`Unbekanntes Foto: ${fotoId}`);
  return i;
}

export function fuegeFotoHinzu(p, mangelId, { id, bytes, breite, hoehe }) {
  const m = findeMangel(p, mangelId);
  if (typeof id !== 'string' || !id) throw new Error('Foto ohne gültige id');
  m.fotos ??= [];
  if (p.maengel.some((x) => (x.fotos ?? []).some((f) => f.id === id))) throw new Error(`Foto bereits vorhanden: ${id}`);
  const zeile = { id, bytes, breite, hoehe, bildtext: '' };
  m.fotos.push(zeile);
  return zeile;
}

export function setzeFotoText(p, mangelId, fotoId, text) {
  const m = findeMangel(p, mangelId);
  m.fotos[findeFoto(m, fotoId)].bildtext = text;
  return p;
}

export function entferneFoto(p, mangelId, fotoId) {
  const m = findeMangel(p, mangelId);
  return m.fotos.splice(findeFoto(m, fotoId), 1)[0];
}

// Anzahl, Bytes und IDs aller Fotos des Protokolls (ältere Mängel ohne Fotoliste zählen nicht).
export function fotoUebersicht(p) {
  const fotos = (p.maengel ?? []).flatMap((m) => m.fotos ?? []);
  return { anzahl: fotos.length, bytes: fotos.reduce((s, f) => s + (Number(f.bytes) || 0), 0), ids: fotos.map((f) => f.id) };
}

// ---------- Duplizieren und Unterschriften-Regel ----------

// Stammdaten, die ein Duplikat übernimmt (Spec 2.2 Nr. 4). Alles andere gehört zur einzelnen Übergabe.
const STAMMDATEN = ['messe', 'gelaende', 'messestart', 'abbau', 'k_firma', 'k_name', 'k_funktion', 'k_tel', 'k_mail', 'e_pl', 'e_tel', 'e_notfall', 'e_bau', 'e_nachbest'];

// Felder des Kunden: bei einer Kopie für einen anderen Kunden an derselben Messe bleiben sie leer.
const KUNDENFELDER = ['k_firma', 'k_name', 'k_funktion', 'k_tel', 'k_mail'];

// Neues Protokoll mit den Stammdaten und den Namen eigener Positionen (ohne Status). Nichts, was eine Erklärung wäre.
// fuerAnderenKunden: Messe, Ort, Termine und EVENOMENT-Kontakte bleiben, Kundendaten und eigene Positionen (gehören zum
// einzelnen Stand) bleiben leer. So lassen sich mehrere Kunden an einer Messe nacheinander vorbereiten.
export function dupliziere(p, { jetzt = new Date(), erzeugeId = standardId, fuerAnderenKunden = false } = {}) {
  const neu = neuesProtokoll({ jetzt, erzeugeId });
  for (const k of STAMMDATEN) {
    if (fuerAnderenKunden && KUNDENFELDER.includes(k)) continue;
    const wert = p.fields?.[k];
    if (typeof wert === 'string' && wert !== '') neu.fields[k] = wert;
  }
  if (fuerAnderenKunden) return neu;
  for (const g of GEWERKE) {
    const namen = (p.extra?.[g.code] ?? []).filter((e) => typeof e.name === 'string' && e.name.trim() !== '');
    if (namen.length) neu.extra[g.code] = namen.map((e) => ({ id: erzeugeId(), name: e.name, v: '' }));
  }
  return neu;
}

// Vergleichswert für «hat sich der Inhalt geändert?» ohne Unterschriften, Felder der Unterschriftenbox, Zeitstempel und Status.
export function inhaltsAbdruck(p) {
  // eslint-disable-next-line no-unused-vars
  const { updatedAt, sigK, sigE, status, lockedAt, snapshot, pdf, fields, ...rest } = p;
  const felder = Object.fromEntries(Object.entries(fields ?? {}).filter(([k]) => !k.startsWith('sig_')));
  return JSON.stringify({ ...rest, fields: felder });
}

export const hatUnterschrift = (p) => Boolean(p?.sigK?.bild || p?.sigE?.bild);

export function loescheUnterschriften(p) {
  p.sigK = null;
  p.sigE = null;
  return p;
}
