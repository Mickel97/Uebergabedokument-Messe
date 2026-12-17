import test from 'node:test';
import assert from 'node:assert/strict';
import { migriere, MIGRATIONEN } from '../../js/db.js';
import { SCHEMA_VERSION } from '../../js/schema.js';

const beispiel = {
  0: (p) => ({ ...p, schema: 1, fields: { ...p.fields, neu: 'ja' } }),
};

test('Datensatz mit schema 0 läuft durch eine Beispielmigration 0 nach 1', () => {
  const alt = { id: 'a', schema: 0, fields: { messe: 'Test' } };
  const neu = migriere(alt, beispiel, 1);
  assert.equal(neu.schema, 1);
  assert.deepEqual(neu.fields, { messe: 'Test', neu: 'ja' });
});

test('migriere verändert den übergebenen Datensatz nicht', () => {
  const alt = { id: 'a', schema: 0, fields: { messe: 'Test' } };
  const veraendernd = {
    0: (p) => {
      p.fields.neu = 'ja';
      p.schema = 1;
      return p;
    },
  };
  const kopie = structuredClone(alt);
  migriere(alt, veraendernd, 1);
  assert.deepEqual(alt, kopie);
});

test('mehrere Schritte laufen in Reihenfolge', () => {
  const schritte = {
    0: (p) => ({ ...p, schema: 1, weg: [...(p.weg ?? []), 0] }),
    1: (p) => ({ ...p, schema: 2, weg: [...p.weg, 1] }),
  };
  const neu = migriere({ id: 'a', schema: 0 }, schritte, 2);
  assert.equal(neu.schema, 2);
  assert.deepEqual(neu.weg, [0, 1]);
});

test('Datensatz mit höherer Version als das Ziel bleibt unverändert', () => {
  const zukunft = { id: 'z', schema: 99, fields: { messe: 'Zukunft' }, unbekannt: { x: 1 } };
  const kopie = structuredClone(zukunft);
  const ergebnis = migriere(zukunft, beispiel, 1);
  assert.deepEqual(ergebnis, kopie);
  assert.equal(ergebnis.schema, 99);
});

test('Datensatz auf Zielversion bleibt unverändert', () => {
  const p = { id: 'a', schema: SCHEMA_VERSION, fields: {} };
  assert.deepEqual(migriere(p), { id: 'a', schema: SCHEMA_VERSION, fields: {} });
});

test('fehlende Migration wirft einen Fehler statt Daten still zu verfälschen', () => {
  assert.throws(() => migriere({ id: 'a', schema: 0 }, {}, 1), /Migration/);
});

test('Migration, die die Version nicht erhöht, wirft einen Fehler', () => {
  assert.throws(() => migriere({ id: 'a', schema: 0 }, { 0: (p) => ({ ...p }) }, 1), /Migration/);
});

test('Standard: Migration 1 auf 2 ist eingetragen, Ziel ist SCHEMA_VERSION 2', () => {
  assert.deepEqual(Object.keys(MIGRATIONEN), ['1']);
  assert.equal(SCHEMA_VERSION, 2);
});

test('Migration 1 auf 2 ergänzt fotos: [] in jedem Mangel und lässt vorhandene Listen unberührt', () => {
  const alt = {
    id: 'a', schema: 1, fields: { messe: 'Test' },
    maengel: [{ id: 'm1', text: 'x' }, { id: 'm2', fotos: [{ id: 'f1', bytes: 10, breite: 1, hoehe: 1, bildtext: 'schon da' }] }, { id: 'm3', fotos: null }],
  };
  const kopie = structuredClone(alt);
  const neu = migriere(alt);
  assert.deepEqual(alt, kopie, 'Eingang wurde verändert');
  assert.equal(neu.schema, 2);
  assert.deepEqual(neu.maengel[0], { id: 'm1', text: 'x', fotos: [] });
  assert.equal(neu.maengel[1].fotos[0].bildtext, 'schon da');
  assert.deepEqual(neu.maengel[2].fotos, []);
  assert.deepEqual(neu.fields, { messe: 'Test' });
});

test('Migration 1 auf 2: ohne Mängelliste bleibt der Datensatz sonst gleich und wird nicht abgebrochen', () => {
  const neu = migriere({ id: 'a', schema: 1 });
  assert.equal(neu.schema, 2);
  assert.equal(neu.maengel, undefined);
});
