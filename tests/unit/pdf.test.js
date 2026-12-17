import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProbeDoc, ersetzeUnbekannte, istUnterstuetzt, mm } from '../../js/probe/pdf.js';

const alsLatin = (zeichen) => zeichen.codePointAt(0) < 0x250;

const ASSETS = {
  briefbogen: 'data:image/jpeg;base64,AAAA',
  logo: 'data:image/png;base64,AAAA',
  qr: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 25 25"><path d="M0 0h1v1h-1z"/></svg>',
  unterschrift: 'data:image/png;base64,AAAA',
};

function fotos(n) {
  return Array.from({ length: n }, (_, i) => ({ id: `test-${i}`, data: new Uint8Array([0xff, 0xd8, i, 0xff, 0xd9]).buffer, width: 1600, height: 1200 }));
}

const doc = (n = 2, name) => buildProbeDoc({ fotos: fotos(n), assets: ASSETS, zeit: new Date(2026, 11, 16, 14, 5, 7), name });

// Alle Texte eines Knotens sammeln (Strings, verschachtelte text-Arrays, stack, columns, table)
function texte(knoten, aus = []) {
  if (knoten == null) return aus;
  if (typeof knoten === 'string') aus.push(knoten);
  else if (Array.isArray(knoten)) knoten.forEach((k) => texte(k, aus));
  else if (typeof knoten === 'object') {
    for (const schluessel of ['text', 'stack', 'columns', 'content']) texte(knoten[schluessel], aus);
    if (knoten.table) texte(knoten.table.body, aus);
  }
  return aus;
}

// Alle columns-Knoten, die Fotos enthalten
function fotoZeilen(knoten, aus = []) {
  if (knoten == null || typeof knoten !== 'object') return aus;
  if (Array.isArray(knoten)) {
    knoten.forEach((k) => fotoZeilen(k, aus));
    return aus;
  }
  if (Array.isArray(knoten.columns) && knoten.columns.some((s) => JSON.stringify(s).includes('"image":"foto'))) aus.push(knoten);
  for (const wert of Object.values(knoten)) if (typeof wert === 'object') fotoZeilen(wert, aus);
  return aus;
}

test('mm rechnet Millimeter in Punkt um', () => {
  assert.equal(mm(25.4), 72);
  assert.equal(mm(0), 0);
});

test('ersetzeUnbekannte lässt Latin Extended unverändert', () => {
  assert.deepEqual(ersetzeUnbekannte('Čolić', alsLatin), { text: 'Čolić', ersetzt: [] });
});

test('ersetzeUnbekannte ersetzt Kyrillisch durch Fragezeichen und meldet die Zeichen', () => {
  assert.deepEqual(ersetzeUnbekannte('Привет', alsLatin), { text: '??????', ersetzt: ['П', 'р', 'и', 'в', 'е', 'т'] });
});

test('ersetzeUnbekannte zählt ein Zeichen ausserhalb der BMP als ein Zeichen und meldet Wiederholungen einmal', () => {
  assert.deepEqual(ersetzeUnbekannte('a😀b😀', alsLatin), { text: 'a?b?', ersetzt: ['😀'] });
});

test('istUnterstuetzt kennt die Zeichen der eingebetteten Inter', () => {
  for (const z of 'AzäöüÄÖÜéçČćŁłőš«»²€–') assert.equal(istUnterstuetzt(z), true, z);
  for (const z of ['П', 'ع', '😀', '\u00AD', '\u0149', '\u2002']) assert.equal(istUnterstuetzt(z), false, z);
});

test('buildProbeDoc: A4, Ränder des Briefbogens, Pflichttexte', () => {
  const d = doc();
  assert.equal(d.pageSize, 'A4');
  assert.deepEqual(d.pageMargins, [mm(29.2), mm(24), mm(18), mm(34)]);
  const alle = texte(d.content).join('\n');
  assert.match(alle, /STANDÜBERGABEPROTOKOLL PROBE/);
  assert.match(alle, /Čolić/);
  assert.match(alle, /Łukasz/);
  assert.match(alle, /Brändli/);
  assert.match(alle, /«/);
  assert.match(alle, /m²/);
  assert.match(alle, /16\.12\.2026/);
});

test('buildProbeDoc: Briefbogen auf jeder Seite, Logo nur auf Seite 1, Seitenzahl in der Fusszeile', () => {
  const d = doc();
  assert.equal(d.background(1).image, 'briefbogen');
  assert.equal(d.background(3).image, 'briefbogen');
  assert.equal(d.header(1).image, 'logo');
  assert.equal(d.header(2), null);
  const fuss = texte(d.footer(2, 7)).join('\n');
  assert.match(fuss, /Seite 2 von 7/);
  assert.match(fuss, /info@evenoment\.ch/);
  // Fusszeilentext im Fluss, nicht mit absolutePosition
  for (const teil of d.footer(1, 1).stack) if (teil.text) assert.equal(teil.absolutePosition, undefined);
});

test('buildProbeDoc: jedes Foto als eigenes Bild, Hinweis ohne Fotos', () => {
  const d = doc(5);
  assert.deepEqual(Object.keys(d.images).filter((k) => k.startsWith('foto')).length, 5);
  assert.ok(d.images.foto0.startsWith('data:image/jpeg;base64,'));
  const leer = doc(0);
  assert.match(texte(leer.content).join('\n'), /Keine Fotos gespeichert\./);
  assert.equal(fotoZeilen(leer.content).length, 0);
});

test('buildProbeDoc: höchstens 3 Fotos pro Zeile, Zeilen passen in die Inhaltsbreite', () => {
  const inhalt = mm(210 - 29.2 - 18);
  for (const n of [1, 3, 4, 7, 20]) {
    const zeilen = fotoZeilen(doc(n).content);
    assert.equal(zeilen.length, Math.ceil(n / 3), `Zeilen bei ${n} Fotos`);
    let anzahl = 0;
    for (const z of zeilen) {
      assert.ok(z.columns.length <= 3, `${z.columns.length} Fotos nebeneinander`);
      const breite = z.columns.reduce((s, c) => s + c.width, 0) + (z.columnGap || 0) * (z.columns.length - 1);
      assert.ok(breite <= inhalt + 0.01, `Zeile ${breite} breiter als ${inhalt}`);
      anzahl += z.columns.length;
    }
    assert.equal(anzahl, n);
  }
});

test('buildProbeDoc ist rein: gleiche Eingabe, gleiche Ausgabe, Eingabe unverändert', () => {
  const eingabe = { fotos: fotos(2), assets: { ...ASSETS }, zeit: new Date(2026, 11, 16, 14, 5, 7), name: 'Anna' };
  const vorher = JSON.stringify(eingabe.assets);
  const a = JSON.stringify(buildProbeDoc(eingabe));
  const b = JSON.stringify(buildProbeDoc(eingabe));
  assert.equal(a, b);
  assert.equal(JSON.stringify(eingabe.assets), vorher);
});

test('buildProbeDoc: Name mit Zeichen ausserhalb der Schrift erscheint als Fragezeichen', () => {
  const alle = texte(doc(0, 'Привет').content).join('\n');
  assert.match(alle, /\?\?\?\?\?\?/);
  assert.doesNotMatch(alle, /Привет/);
});

test('Logo und Titel liegen wie im Altformular: Logo 33.1 mm von der Seitenoberkante, Titel 14 mm darunter', () => {
  // Altformular: Abstandshalter 24 mm (.kopfplatz) plus 9.1 mm Innenabstand, Logo 47.6 mm breit (1200 x 314 Pixel),
  // Titel 14 mm unter dem Logo. Bei 9.1 mm von der Seitenkante läuft der obere Bogen des Briefpapiers durch das Logo.
  const nah = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} gegen ${b}`);
  const d = doc();
  nah(d.header(1).absolutePosition.x, mm(29.2));
  nah(d.header(1).absolutePosition.y, mm(33.1));
  nah(d.header(1).width, mm(47.6));
  const logoHoehe = (47.6 * 314) / 1200;
  nah(d.content[0].margin[1], mm(33.1 + logoHoehe + 14 - 24));
});
