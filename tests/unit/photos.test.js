import test from 'node:test';
import assert from 'node:assert/strict';
import { fitLongEdge, formatBytes } from '../../js/probe/photos.js';

test('Querformat 4000 x 3000 wird auf lange Kante 1600 verkleinert', () => {
  assert.deepEqual(fitLongEdge(4000, 3000, 1600), { w: 1600, h: 1200 });
});

test('Hochformat 3000 x 4000 wird auf lange Kante 1600 verkleinert', () => {
  assert.deepEqual(fitLongEdge(3000, 4000, 1600), { w: 1200, h: 1600 });
});

test('kleine Bilder werden nie vergrössert', () => {
  assert.deepEqual(fitLongEdge(1000, 500, 1600), { w: 1000, h: 500 });
});

test('typisches Handyformat 4032 x 3024 wird auf 1600 x 1200 verkleinert', () => {
  assert.deepEqual(fitLongEdge(4032, 3024, 1600), { w: 1600, h: 1200 });
});

test('Grössenanzeige: Bytes, Kilobytes ohne Dezimalstelle, Megabytes mit einer', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1536), '2 KB');
  assert.equal(formatBytes(5898240), '5.6 MB');
});
