import test from 'node:test';
import assert from 'node:assert/strict';
import { mm } from '../../js/pdf/masse.js';
import { istUnterstuetzt } from '../../js/pdf/text.js';

test('mm rechnet Millimeter in Punkt um', () => {
  assert.equal(mm(25.4), 72);
  assert.equal(mm(0), 0);
});

test('istUnterstuetzt kennt die Zeichen der eingebetteten Inter', () => {
  for (const z of 'AzäöüÄÖÜéçČćŁłőš«»²€–') assert.equal(istUnterstuetzt(z), true, z);
  for (const z of ['П', 'ع', '😀', '\u00AD', '\u0149', '\u2002']) assert.equal(istUnterstuetzt(z), false, z);
});
