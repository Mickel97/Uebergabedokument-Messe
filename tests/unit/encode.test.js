import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeToTarget, qualitaetsStufen } from '../../js/probe/photos.js';

// Gefälschter Encoder: Dateigrösse hängt von der Qualität ab, so wie bei Safari (767 KB bei 0.75)
const kodierer = (groessen) => {
  const aufrufe = [];
  const encode = async (q) => {
    aufrufe.push(q);
    return { size: groessen[q] };
  };
  return { encode, aufrufe };
};

test('Qualitätsstufen: von der Startqualität in Zehnerschritten bis 0.45', () => {
  assert.deepEqual(qualitaetsStufen(0.75), [0.75, 0.65, 0.55, 0.45]);
});

test('Startqualität unter dem Minimum ergibt nur diese eine Stufe', () => {
  assert.deepEqual(qualitaetsStufen(0.4), [0.4]);
});

test('passt schon die erste Stufe: ein Versuch', async () => {
  const { encode, aufrufe } = kodierer({ 0.75: 300_000 });
  const r = await encodeToTarget(encode, { qualities: [0.75, 0.65], maxBytes: 350_000 });
  assert.deepEqual([r.qualitaet, r.versuche, r.zielErreicht, r.blob.size], [0.75, 1, true, 300_000]);
  assert.deepEqual(aufrufe, [0.75]);
});

test('passt erst die dritte Stufe: drei Versuche', async () => {
  const { encode, aufrufe } = kodierer({ 0.75: 767_000, 0.65: 600_000, 0.55: 340_000 });
  const r = await encodeToTarget(encode, { qualities: [0.75, 0.65, 0.55, 0.45], maxBytes: 350_000 });
  assert.deepEqual([r.qualitaet, r.versuche, r.zielErreicht], [0.55, 3, true]);
  assert.deepEqual(aufrufe, [0.75, 0.65, 0.55]);
});

test('keine Stufe passt: kleinste Datei, Ziel nicht erreicht', async () => {
  const { encode } = kodierer({ 0.75: 900_000, 0.65: 800_000 });
  const r = await encodeToTarget(encode, { qualities: [0.75, 0.65], maxBytes: 350_000 });
  assert.deepEqual([r.qualitaet, r.versuche, r.zielErreicht, r.blob.size], [0.65, 2, false, 800_000]);
});

test('ohne Zielgrösse genau ein Versuch mit der Startqualität', async () => {
  const { encode, aufrufe } = kodierer({ 0.75: 900_000 });
  const r = await encodeToTarget(encode, { qualities: [0.75, 0.65], maxBytes: undefined });
  assert.deepEqual([r.qualitaet, r.versuche, r.zielErreicht], [0.75, 1, true]);
  assert.deepEqual(aufrufe, [0.75]);
});
