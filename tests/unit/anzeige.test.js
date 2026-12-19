// Anzeige-Helfer: Titel und Standzeile aus den Feldern eines Protokolls oder einem Eintrag der Liste.
import test from 'node:test';
import assert from 'node:assert/strict';
import { kopfZeilen, standZeile, titelZeile } from '../../js/anzeige.js';
import { APP_TEXTE } from '../../js/schema.js';

const voll = { messe: 'Probemesse 2027', standnr: 'C 117', k_firma: 'Muster AG', standname: 'Ausweich AG' };

test('standZeile: Standnummer und Kunde, Firma vor Standname', () => {
  assert.equal(standZeile(voll), 'Stand C 117, Muster AG');
  assert.equal(standZeile({ ...voll, k_firma: '' }), 'Stand C 117, Ausweich AG');
  assert.equal(standZeile({ standnr: 'C 117' }), 'Stand C 117');
  assert.equal(standZeile({ k_firma: 'Muster AG' }), 'Muster AG');
});

test('standZeile: leer, Leerraum und Nicht-Text brechen nichts', () => {
  assert.equal(standZeile({}), '');
  assert.equal(standZeile({ standnr: '  ', k_firma: ' ' }), '');
  assert.equal(standZeile({ standnr: 117, k_firma: null }), 'Stand 117');
  assert.equal(standZeile({ standnr: '  C 117  ', k_firma: ' Muster AG ' }), 'Stand C 117, Muster AG');
});

test('titelZeile: Messe, Stand und Kunde in einer Zeile, sonst «Ohne Angaben»', () => {
  assert.equal(titelZeile(voll), 'Probemesse 2027, Stand C 117, Muster AG');
  assert.equal(titelZeile({}), APP_TEXTE.listeOhneTitel);
  assert.equal(titelZeile({ messe: '   ' }), APP_TEXTE.listeOhneTitel);
});

test('kopfZeilen: Messe als Titel, Stand darunter', () => {
  assert.deepEqual(kopfZeilen(voll), { titel: 'Probemesse 2027', stand: 'Stand C 117, Muster AG' });
  assert.deepEqual(kopfZeilen({ messe: ' Probemesse 2027 ' }), { titel: 'Probemesse 2027', stand: '' });
});

test('kopfZeilen: ohne Messe steht die Standzeile im Titel und darunter nichts', () => {
  assert.deepEqual(kopfZeilen({ standnr: 'C 117', k_firma: 'Muster AG' }), { titel: 'Stand C 117, Muster AG', stand: '' });
});

test('kopfZeilen: ohne Angaben «Ohne Angaben» und keine zweite Zeile', () => {
  assert.deepEqual(kopfZeilen({}), { titel: APP_TEXTE.listeOhneTitel, stand: '' });
  assert.deepEqual(kopfZeilen(undefined), { titel: APP_TEXTE.listeOhneTitel, stand: '' });
});

test('gewerkName: Kennbuchstabe und Titel, ein freier Text bleibt, leer bleibt leer', async () => {
  const { gewerkName } = await import('../../js/anzeige.js');
  assert.equal(gewerkName('B'), 'B Grafik und Beschriftung');
  assert.equal(gewerkName('Sonstiges (Teppich)'), 'Sonstiges (Teppich)');
  assert.equal(gewerkName(''), '');
  assert.equal(gewerkName(undefined), '');
});
