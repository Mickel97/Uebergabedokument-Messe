import test from 'node:test';
import assert from 'node:assert/strict';
import { istBrauchbaresBild } from '../../js/bild.js';
import { UNTERSCHRIFT_PNG } from '../fixtures/beispiel.js';

test('istBrauchbaresBild: das PNG aus der Testvorlage ist brauchbar', () => {
  assert.equal(istBrauchbaresBild(UNTERSCHRIFT_PNG), true);
});

test('istBrauchbaresBild: JPEG mit passenden Anfangsbytes ist brauchbar', () => {
  // FF D8 FF E0 ... als Base64
  assert.equal(istBrauchbaresBild('data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/'), true);
});

test('istBrauchbaresBild: leeres Canvas, Text, falsche Typen und Müll sind unbrauchbar', () => {
  for (const x of [undefined, null, '', 42, {}, 'data:,', 'data:image/png;base64,', 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', 'hallo']) {
    assert.equal(istBrauchbaresBild(x), false, String(x));
  }
});

test('istBrauchbaresBild: gültiges Base64 ohne Bildinhalt wird erkannt (pdfmake würde sonst abbrechen)', () => {
  assert.equal(istBrauchbaresBild('data:image/png;base64,AAAAAAAAAAAAAAAA'), false);
  assert.equal(istBrauchbaresBild('data:image/jpeg;base64,AAAAAAAAAAAAAAAA'), false);
});

test('istBrauchbaresBild: Typ und Anfangsbytes müssen zusammenpassen', () => {
  const png = UNTERSCHRIFT_PNG.split(',')[1];
  assert.equal(istBrauchbaresBild(`data:image/jpeg;base64,${png}`), false);
  assert.equal(istBrauchbaresBild('data:image/png;base64,/9j/4AAQSkZJRgABAQEASABIAAD/'), false);
});
