import test from 'node:test';
import assert from 'node:assert/strict';
import { createReport } from '../../js/probe/report.js';

test('set legt verschachtelte Werte über einen Punktpfad an', () => {
  const r = createReport();
  r.set('geraet.standalone', true);
  r.set('geraet.ios', '17.5');
  assert.deepEqual(r.get(), { geraet: { standalone: true, ios: '17.5' } });
});

test('set überschreibt einen vorhandenen Wert', () => {
  const r = createReport();
  r.set('a.b', 1);
  r.set('a.b', 2);
  assert.equal(r.get().a.b, 2);
});

test('ein gesicherter Bericht wird beim Start wiederhergestellt', () => {
  const r = createReport({ kamera: { methode: 'bitmap' } });
  r.set('kamera.bytes', 1234);
  assert.deepEqual(r.get(), { kamera: { methode: 'bitmap', bytes: 1234 } });
});

test('der Anfangsbericht wird nicht verändert', () => {
  const start = { a: { b: 1 } };
  const r = createReport(start);
  r.set('a.b', 2);
  assert.equal(start.a.b, 1);
});

import { speichereBericht, ladeBericht } from '../../js/probe/report.js';

function fakeSpeicher() {
  const daten = new Map();
  return { getItem: (k) => (daten.has(k) ? daten.get(k) : null), setItem: (k, v) => daten.set(k, String(v)) };
}

test('gesicherter Bericht wird wieder geladen', () => {
  const speicher = fakeSpeicher();
  const r = createReport();
  r.set('kamera.aufnehmen.bytes', 4321);
  speichereBericht(r, speicher);
  assert.deepEqual(ladeBericht(speicher), { kamera: { aufnehmen: { bytes: 4321 } } });
});

test('ohne gesicherten Bericht entsteht ein leerer Bericht', () => {
  assert.deepEqual(ladeBericht(fakeSpeicher()), {});
});

test('beschädigter gesicherter Bericht wird ignoriert', () => {
  const speicher = fakeSpeicher();
  speicher.setItem('uebergabe.probe.bericht', '{kaputt');
  assert.deepEqual(ladeBericht(speicher), {});
});

test('fehlender oder gesperrter Speicher führt nicht zum Absturz', () => {
  const gesperrt = { getItem() { throw new Error('gesperrt'); }, setItem() { throw new Error('gesperrt'); } };
  speichereBericht(createReport(), gesperrt);
  assert.deepEqual(ladeBericht(gesperrt), {});
  assert.deepEqual(ladeBericht(undefined), {});
});

import { teilenText } from '../../js/probe/share.js';

test('reset leert den Bericht', () => {
  const r = createReport({ a: { b: 1 } });
  r.reset();
  assert.deepEqual(r.get(), {});
});

test('onChange wird nach jedem set aufgerufen, mit dem aktuellen Bericht', () => {
  const stand = [];
  const r = createReport({}, { onChange: (bericht) => stand.push(JSON.stringify(bericht.get())) });
  r.set('x.y', 1);
  r.set('x.z', 2);
  assert.deepEqual(stand, ['{"x":{"y":1}}', '{"x":{"y":1,"z":2}}']);
});

test('Betreff als erste Zeile des geteilten Textes, danach Leerzeile und Text', () => {
  const text = teilenText('Standübergabeprotokoll Probemesse 2027', 'Guten Tag\n\nIm Anhang');
  assert.equal(text.split('\n')[0], 'Standübergabeprotokoll Probemesse 2027');
  assert.equal(text, 'Standübergabeprotokoll Probemesse 2027\n\nGuten Tag\n\nIm Anhang');
});

test('reset behält die genannten obersten Schlüssel', () => {
  const r = createReport({ geraet: { online: false }, fotos: { anzahl: 20 } });
  r.reset(['geraet']);
  assert.deepEqual(r.get(), { geraet: { online: false } });
});
