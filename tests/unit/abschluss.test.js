import test from 'node:test';
import assert from 'node:assert/strict';
import { erzeugeSnapshot, istGesperrt, schliesseAb, sperrText } from '../../js/abschluss.js';
import { ABSCHNITTE, APP_TEXTE, ENTSCHEIDE, GEWERKE, RECHTSTEXT, SCHEMA_VERSION, UNTERLAGEN } from '../../js/schema.js';
import { beispielProtokoll } from '../fixtures/beispiel.js';

test('erzeugeSnapshot: alle 71 Positionen, Unterlagen, Entscheide und der Rechtstext wortgleich zum Schema', () => {
  const s = erzeugeSnapshot();
  assert.equal(s.schema, SCHEMA_VERSION);
  assert.deepEqual(s.abschnitte, ABSCHNITTE.map((a) => ({ id: a.id, nr: a.nr, titel: a.titel })));
  assert.equal(s.gewerke.reduce((n, g) => n + g.positionen.length, 0), 71);
  assert.deepEqual(s.gewerke[0].positionen[0], GEWERKE[0].positionen[0]);
  assert.equal(s.unterlagen.length, UNTERLAGEN.length);
  assert.deepEqual(s.entscheide.map((e) => e.titel), ENTSCHEIDE.map((e) => e.titel));
  assert.equal(s.entscheide.find((e) => e.wert === 'zurueckgestellt').terminLabel, 'Neuer Übergabetermin:');
  assert.deepEqual(s.rechtstext, RECHTSTEXT);
  assert.ok(s.texte.untertitel && s.texte.grundlage);
});

test('erzeugeSnapshot: eine Kopie, spätere Änderungen am Schema-Objekt verändern ihn nicht', () => {
  const a = erzeugeSnapshot();
  a.gewerke[0].positionen[0].text = 'geändert';
  assert.notEqual(erzeugeSnapshot().gewerke[0].positionen[0].text, 'geändert');
});

test('schliesseAb: Status, lockedAt aus jetzt und Snapshot, das Original bleibt unverändert', () => {
  const p = beispielProtokoll();
  const vorher = JSON.stringify(p);
  const jetzt = new Date(2026, 11, 17, 11, 8, 30);
  const zu = schliesseAb(p, jetzt);
  assert.equal(JSON.stringify(p), vorher, 'Original verändert');
  assert.equal(zu.status, 'abgeschlossen');
  assert.equal(zu.lockedAt, jetzt.toISOString());
  assert.equal(zu.updatedAt, jetzt.toISOString());
  assert.equal(zu.snapshot.gewerke.length, 13);
  assert.deepEqual(zu.fields, p.fields);
  assert.equal(istGesperrt(zu), true);
  assert.equal(istGesperrt(p), false);
});

test('schliesseAb: ein bereits abgeschlossenes Protokoll wirft, lockedAt wird nie überschrieben', () => {
  const zu = schliesseAb(beispielProtokoll(), new Date(2026, 11, 17, 11, 8));
  assert.throws(() => schliesseAb(zu, new Date(2027, 0, 1)), /bereits abgeschlossen/);
  assert.equal(zu.lockedAt, new Date(2026, 11, 17, 11, 8).toISOString());
});

test('istGesperrt: nur der Status «abgeschlossen» sperrt, fehlende Angaben nicht', () => {
  assert.equal(istGesperrt({ status: 'abgeschlossen' }), true);
  assert.equal(istGesperrt({ status: 'entwurf' }), false);
  assert.equal(istGesperrt({}), false);
  assert.equal(istGesperrt(null), false);
});

test('sperrText: Datum und Uhrzeit in lokaler Zeit, auch kurz nach Mitternacht', () => {
  const t = sperrText(new Date(2026, 11, 17, 11, 8).toISOString());
  assert.equal(t, APP_TEXTE.sperrvermerk.replace('{datum}', '17.12.2026').replace('{zeit}', '11:08'));
  assert.match(sperrText(new Date(2027, 0, 5, 0, 7).toISOString()), /am 05\.01\.2027 um 00:07 abgeschlossen/);
});

test('sperrText: ohne gültiges Datum steht der Satz ohne Zeitangabe, nie «undefined» oder «NaN»', () => {
  for (const x of [undefined, null, '', 'gestern']) {
    const t = sperrText(x);
    assert.ok(t.startsWith('Dieses Protokoll wurde abgeschlossen und ist schreibgeschützt.'), String(x));
    assert.ok(!/undefined|NaN|\{/.test(t), String(x));
  }
});

// Die Tests laufen oft in UTC: dort fallen Fehler bei der Ortszeit nicht auf. Darum wird die Zeitzone ausdrücklich gesetzt.
function mitZeitzone(zone, fn) {
  const alt = process.env.TZ;
  process.env.TZ = zone;
  try {
    fn();
  } finally {
    if (alt === undefined) delete process.env.TZ;
    else process.env.TZ = alt;
  }
}

test('sperrText: Ortszeit Zürich im Winter (UTC+1), im Sommer (UTC+2) und beim Datumswechsel', () => {
  mitZeitzone('Europe/Zurich', () => {
    assert.match(sperrText('2026-12-17T10:08:00.000Z'), /am 17\.12\.2026 um 11:08 abgeschlossen/);
    assert.match(sperrText('2026-07-17T10:08:00.000Z'), /am 17\.07\.2026 um 12:08 abgeschlossen/);
    assert.match(sperrText('2026-12-31T23:30:00.000Z'), /am 01\.01\.2027 um 00:30 abgeschlossen/);
    assert.match(sperrText('2026-07-17T21:59:00.000Z'), /am 17\.07\.2026 um 23:59 abgeschlossen/);
  });
});
