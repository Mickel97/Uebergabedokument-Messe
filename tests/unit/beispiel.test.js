import test from 'node:test';
import assert from 'node:assert/strict';
import { beispielProtokoll, extremProtokoll, leeresProtokoll, UNTERSCHRIFT_PNG } from '../fixtures/beispiel.js';
import { zaehler } from '../../js/protokoll.js';

test('Beispielprotokoll ist vollständig und stimmig', () => {
  const p = beispielProtokoll();
  assert.equal(p.maengel.length, 3);
  assert.equal(zaehler(p, 'A').maengel, 1);
  assert.equal(zaehler(p, 'B').maengel, 1);
  assert.equal(p.fields.entscheid, 'zurueckgestellt');
  assert.ok(p.sigK.bild.startsWith('data:image/png;base64,') && p.sigE.bild === UNTERSCHRIFT_PNG);
  assert.equal(p.maengel[2].gewerk, '', 'Mangel ohne Gewerk als Randfall');
});

test('leeres Protokoll und Extremfall lassen sich bauen', () => {
  assert.equal(leeresProtokoll().maengel.length, 0);
  const x = extremProtokoll();
  assert.equal(x.maengel.length, 23);
  assert.ok(x.fields.standname.includes('😀'));
});
