import test from 'node:test';
import assert from 'node:assert/strict';
import { skaliere, einpassen } from '../../js/signature.js';

test('skaliere: CSS-Grösse mal devicePixelRatio', () => {
  assert.deepEqual(skaliere(300, 150, 2), { breite: 600, hoehe: 300 });
});

test('skaliere: rundet auf ganze Pixel', () => {
  // 300.4 * 2.625 = 788.55, 150.4 * 2.625 = 394.8
  assert.deepEqual(skaliere(300.4, 150.4, 2.625), { breite: 789, hoehe: 395 });
});

test('skaliere: mindestens 1 mal 1 Pixel', () => {
  assert.deepEqual(skaliere(0, 0, 3), { breite: 1, hoehe: 1 });
  assert.deepEqual(skaliere(0.1, 0.1, 1), { breite: 1, hoehe: 1 });
});

test('skaliere: fehlender oder ungültiger devicePixelRatio zählt als 1', () => {
  assert.deepEqual(skaliere(300, 150, 0), { breite: 300, hoehe: 150 });
  assert.deepEqual(skaliere(300, 150, undefined), { breite: 300, hoehe: 150 });
  assert.deepEqual(skaliere(300, 150, NaN), { breite: 300, hoehe: 150 });
});

test('einpassen: gleiches Seitenverhältnis füllt die ganze Fläche', () => {
  assert.deepEqual(einpassen(300, 150, 600, 300), { faktor: 2, x: 0, y: 0 });
});

test('einpassen: breiteres Ziel wird links und rechts zentriert, nicht verzerrt', () => {
  // 300 x 150 in 800 x 200: Faktor 200/150, Breite 400, Rand je 200
  const r = einpassen(300, 150, 800, 200);
  assert.ok(Math.abs(r.faktor - 4 / 3) < 1e-9);
  assert.ok(Math.abs(r.x - 200) < 1e-9);
  assert.equal(r.y, 0);
});

test('einpassen: höheres Ziel wird oben und unten zentriert', () => {
  const r = einpassen(300, 150, 300, 300);
  assert.deepEqual(r, { faktor: 1, x: 0, y: 75 });
});

test('einpassen: leere Quelle ergibt Faktor 1 ohne Versatz', () => {
  assert.deepEqual(einpassen(0, 0, 300, 150), { faktor: 1, x: 0, y: 0 });
});
