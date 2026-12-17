import test from 'node:test';
import assert from 'node:assert/strict';
import { formatBytes, formatDatum, formatZeit, heuteJJMMTT } from '../../js/format.js';

test('formatDatum: ISO wird zu tt.mm.jjjj, ohne Nullen vorne zu verlieren', () => {
  assert.equal(formatDatum('2026-12-17'), '17.12.2026');
  assert.equal(formatDatum('2027-01-05'), '05.01.2027');
});

test('formatDatum: leer, ungültig oder nicht übliches Format gibt einen leeren Text', () => {
  assert.equal(formatDatum(''), '');
  assert.equal(formatDatum(undefined), '');
  assert.equal(formatDatum('abc'), '');
  assert.equal(formatDatum('17.12.2026'), '');
  assert.equal(formatDatum('2026-13-45'), '');
});

test('formatDatum: kein Datumsparsing, also keine Zeitzonenverschiebung', () => {
  const alt = process.env.TZ;
  for (const tz of ['Pacific/Auckland', 'America/Los_Angeles', 'Europe/Zurich']) {
    process.env.TZ = tz;
    assert.equal(formatDatum('2026-12-17'), '17.12.2026', tz);
  }
  process.env.TZ = alt;
});

test('formatZeit: nur HH:MM bleibt, sonst leer', () => {
  assert.equal(formatZeit('09:30'), '09:30');
  assert.equal(formatZeit('9:30'), '');
  assert.equal(formatZeit(''), '');
  assert.equal(formatZeit('25:00'), '');
  assert.equal(formatZeit(undefined), '');
});

test('heuteJJMMTT: lokales Datum, auch kurz nach Mitternacht', () => {
  assert.equal(heuteJJMMTT(new Date(2026, 11, 18, 0, 30)), '261218');
  assert.equal(heuteJJMMTT(new Date(2026, 11, 17, 23, 59)), '261217');
  assert.equal(heuteJJMMTT(new Date(2027, 0, 5, 12, 0)), '270105');
});

test('formatBytes: B, KB gerundet, MB mit einer Nachkommastelle', async () => {
  const { formatBytes } = await import('../../js/format.js');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2 KB');
  assert.equal(formatBytes(312 * 1024 + 100), '312 KB');
  assert.equal(formatBytes(1.25 * 1024 * 1024), '1.3 MB');
});

test('formatDatum: Kalender wird geprüft, auch Schaltjahre und Monate mit 30 Tagen', () => {
  assert.equal(formatDatum('2028-02-29'), '29.02.2028');
  assert.equal(formatDatum('2026-02-29'), '');
  assert.equal(formatDatum('2026-02-30'), '');
  assert.equal(formatDatum('2026-04-31'), '');
  assert.equal(formatDatum('1900-02-29'), '');
  assert.equal(formatDatum('2000-02-29'), '29.02.2000');
  assert.equal(formatDatum(null), '');
});

test('formatBytes: Bytes, Kilobytes ohne Dezimalstelle, Megabytes mit einer', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1536), '2 KB');
  assert.equal(formatBytes(5898240), '5.6 MB');
});
