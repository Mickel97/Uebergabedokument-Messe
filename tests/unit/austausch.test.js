import test from 'node:test';
import assert from 'node:assert/strict';
import { exportiere, importiere } from '../../js/austausch.js';
import { schliesseAb } from '../../js/abschluss.js';
import { fuegeFotoHinzu, fotoUebersicht } from '../../js/protokoll.js';
import { beispielProtokoll } from '../fixtures/beispiel.js';

// Datenbank im Arbeitsspeicher mit den Schnittstellen aus js/db.js
function attrappe() {
  const protokolle = new Map();
  const fotos = new Map();
  const pdfs = new Map();
  return {
    protokolle, fotos, pdfs,
    async speichere(p) { protokolle.set(p.id, structuredClone(p)); },
    async lade(id) { return protokolle.has(id) ? structuredClone(protokolle.get(id)) : null; },
    async speichereFoto(f) { fotos.set(f.id, { ...f, data: f.data.slice(0) }); },
    async ladeFoto(id) { return fotos.has(id) ? { ...fotos.get(id), data: fotos.get(id).data.slice(0) } : null; },
    async fotoIds(pid) { return [...fotos.values()].filter((f) => f.protokollId === pid).map((f) => f.id); },
    async speichereAbschluss(p, pdf) { protokolle.set(p.id, structuredClone(p)); pdfs.set(p.id, { ...pdf, protokollId: p.id, data: pdf.data.slice(0) }); },
    async ladePdf(id) { return pdfs.has(id) ? { ...pdfs.get(id), data: pdfs.get(id).data.slice(0) } : null; },
    async loesche(id) { protokolle.delete(id); pdfs.delete(id); for (const [k, f] of fotos) if (f.protokollId === id) fotos.delete(k); },
  };
}

const bytes = (n, start = 0) => Uint8Array.from({ length: n }, (_, i) => (i * 13 + start) % 256).buffer;

async function mitFotos(db, p) {
  for (const [i, id] of ['fa', 'fb'].entries()) {
    fuegeFotoHinzu(p, p.maengel[0].id, { id, bytes: 70000, breite: 800, hoehe: 600 });
    await db.speichereFoto({ id, protokollId: p.id, mangelId: p.maengel[0].id, data: bytes(70000, i), bytes: 70000, typ: 'image/jpeg' });
  }
  await db.speichere(p);
}

test('exportiere: Dateiname nach dem Muster JJMMTT_Messe_Kunde_Protokoll.json, JSON mit Protokoll und Fotos', async () => {
  const db = attrappe();
  const p = beispielProtokoll();
  await mitFotos(db, p);
  const { name, blob } = await exportiere(db, p.id);
  assert.equal(name, '261217_Probemesse-2027_Muster-AG_Protokoll.json');
  assert.equal(blob.type, 'application/json');
  const j = JSON.parse(await blob.text());
  assert.equal(j.protokoll.id, p.id);
  assert.equal(j.fotos.length, 2);
  assert.equal(j.pdf, null);
});

test('exportiere: unbekanntes Protokoll wirft', async () => {
  await assert.rejects(exportiere(attrappe(), 'gibt-es-nicht'), /nicht gefunden/);
});

test('Rundlauf Entwurf: neues Protokoll mit neuer ID, gleiche Inhalte, Fotos mit neuen IDs am neuen Protokoll', async () => {
  const db = attrappe();
  const p = beispielProtokoll();
  await mitFotos(db, p);
  const { blob } = await exportiere(db, p.id);
  const neueId = await importiere(db, await blob.text());
  assert.notEqual(neueId, p.id);
  const q = await db.lade(neueId);
  assert.equal(q.id, neueId);
  assert.equal(q.status, 'entwurf');
  assert.deepEqual(q.fields, p.fields);
  const alt = fotoUebersicht(p).ids;
  const neu = fotoUebersicht(q).ids;
  assert.equal(neu.length, 2);
  assert.ok(neu.every((id) => !alt.includes(id)), 'Foto-IDs müssen neu sein');
  const speicher = await db.fotoIds(neueId);
  assert.deepEqual(speicher.sort(), [...neu].sort());
  assert.equal(new Uint8Array((await db.ladeFoto(neu[1])).data)[5], new Uint8Array(bytes(70000, 1))[5]);
  // das Original bleibt unberührt
  assert.deepEqual((await db.fotoIds(p.id)).sort(), ['fa', 'fb']);
  // zweimal importieren ergibt zwei verschiedene Protokolle
  assert.notEqual(await importiere(db, await blob.text()), neueId);
});

test('Rundlauf abgeschlossenes Protokoll: Status, lockedAt und PDF kommen mit', async () => {
  const db = attrappe();
  const zu = schliesseAb(beispielProtokoll(), new Date(2026, 11, 17, 11, 8));
  const pdf = { data: bytes(2000), name: '261217_X_Y_Übergabeprotokoll.pdf', bytes: 2000, erstellt: zu.lockedAt };
  await db.speichereAbschluss(zu, pdf);
  const { blob } = await exportiere(db, zu.id);
  const neueId = await importiere(db, await blob.text());
  const q = await db.lade(neueId);
  assert.equal(q.status, 'abgeschlossen');
  assert.equal(q.lockedAt, zu.lockedAt);
  const neuesPdf = await db.ladePdf(neueId);
  assert.equal(neuesPdf.bytes, 2000);
  assert.equal(neuesPdf.name, pdf.name);
  assert.equal(new Uint8Array(neuesPdf.data)[7], new Uint8Array(bytes(2000))[7]);
});

test('importiere: kaputte Dateien werden mit deutscher Meldung abgelehnt, nichts wird gespeichert', async () => {
  const db = attrappe();
  const gut = JSON.parse(await (await (async () => { const p = beispielProtokoll(); await db.speichere(p); return exportiere(db, p.id); })()).blob.text());
  db.protokolle.clear();
  const faelle = {
    'kein JSON': 'das ist kein json',
    leer: '',
    'JSON ohne Protokoll': JSON.stringify({ format: 'uebergabe-protokoll', version: 1 }),
    'falsches Format': JSON.stringify({ ...gut, format: 'anderes' }),
    'Protokoll ohne id': JSON.stringify({ ...gut, protokoll: { ...gut.protokoll, id: '' } }),
    'Felder kein Objekt': JSON.stringify({ ...gut, protokoll: { ...gut.protokoll, fields: 'x' } }),
    'Mängel keine Liste': JSON.stringify({ ...gut, protokoll: { ...gut.protokoll, maengel: 5 } }),
    'Datenversion 99': JSON.stringify({ ...gut, protokoll: { ...gut.protokoll, schema: 99 } }),
    'Dateiversion 99': JSON.stringify({ ...gut, version: 99 }),
    'abgeschlossen ohne PDF': JSON.stringify({ ...gut, protokoll: { ...gut.protokoll, status: 'abgeschlossen', lockedAt: '2026-12-17T10:00:00.000Z' }, pdf: null }),
    'Foto ohne Daten': JSON.stringify({ ...gut, fotos: [{ id: 'x', daten: 5 }] }),
  };
  for (const [name, text] of Object.entries(faelle)) {
    await assert.rejects(importiere(db, text), (e) => e instanceof Error && /\S/.test(e.message) && !/undefined|\[object/.test(e.message), name);
    assert.equal(db.protokolle.size, 0, `${name}: es wurde etwas gespeichert`);
    assert.equal(db.fotos.size, 0, `${name}: Fotos wurden gespeichert`);
  }
  await assert.rejects(importiere(db, 'x'.repeat(61 * 1024 * 1024)), /zu gross/);
});

test('importiere: Zeichenketten mit Skript oder HTML bleiben Text und werden unverändert übernommen', async () => {
  const db = attrappe();
  const p = beispielProtokoll();
  p.fields.messe = '<img src=x onerror=alert(1)>';
  p.fields.vereinbarungen = '</script><script>alert(2)</script>';
  await db.speichere(p);
  const { blob } = await exportiere(db, p.id);
  const q = await db.lade(await importiere(db, await blob.text()));
  assert.equal(q.fields.messe, '<img src=x onerror=alert(1)>');
  assert.equal(q.fields.vereinbarungen, '</script><script>alert(2)</script>');
});

test('importiere: ältere Datenversion wird migriert (Mängel bekommen eine Fotoliste)', async () => {
  const db = attrappe();
  const p = beispielProtokoll();
  await db.speichere(p);
  const j = JSON.parse(await (await exportiere(db, p.id)).blob.text());
  j.protokoll.schema = 1;
  for (const m of j.protokoll.maengel) delete m.fotos;
  const q = await db.lade(await importiere(db, JSON.stringify(j)));
  assert.equal(q.schema, 2);
  assert.ok(q.maengel.every((m) => Array.isArray(m.fotos)));
});

test('importiere: scheitert das Speichern, bleiben keine Fotos zurück', async () => {
  const db = attrappe();
  const p = beispielProtokoll();
  await mitFotos(db, p);
  const text = await (await exportiere(db, p.id)).blob.text();
  const fotosVorher = db.fotos.size;
  db.speichere = async () => { throw new Error('Speicher voll'); };
  await assert.rejects(importiere(db, text), /Speicher voll|gespeichert/);
  assert.equal(db.fotos.size, fotosVorher, 'Fotos des gescheiterten Imports blieben liegen');
});
