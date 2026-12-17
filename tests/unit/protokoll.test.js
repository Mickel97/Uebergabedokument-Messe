import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aktualisiereZeit, entferneExtra, entferneZeile, fuegeExtraHinzu, fuegeZeileHinzu, neuerMangel, neuesProtokoll,
  setzeAlle, setzeBemerkung, setzeExtra, setzeFeld, setzeStatus, setzeUnterlage, setzeUnterschrift, setzeZeile, zaehler,
} from '../../js/protokoll.js';

const JETZT = new Date('2026-12-17T10:00:00.000Z');
const zaehlId = () => {
  let n = 0;
  return () => `id${++n}`;
};
const neu = () => neuesProtokoll({ jetzt: JETZT, erzeugeId: zaehlId() });

test('neues Protokoll: Entwurf mit Vorgaben aus dem Altformular', () => {
  const p = neu();
  assert.equal(p.status, 'entwurf');
  assert.equal(p.schema, 2);
  assert.equal(p.createdAt, JETZT.toISOString());
  assert.equal(p.updatedAt, JETZT.toISOString());
  assert.equal(p.anw.length, 2);
  assert.deepEqual(p.anw[0], { id: p.anw[0].id, name: '', firma: '', funktion: '' });
  assert.deepEqual(p.keys.map((k) => k.bez), ['Reduit / Kabine', 'Theke', 'Vitrine', 'Schrank']);
  assert.ok(p.keys.every((k) => k.anz === '' && k.bem === ''));
  assert.equal(p.nachbest.length, 1);
  assert.deepEqual(p.maengel, []);
  assert.equal(p.sigK, null);
  assert.equal(p.sigE, null);
});

test('Zähler: erledigte Positionen und Mängel wie im Altformular', () => {
  const p = neu();
  assert.deepEqual(zaehler(p, 'A'), { fertig: 0, gesamt: 9, maengel: 0, text: '0/9', hatMangel: false });
  setzeStatus(p, 'A01', 'ok');
  setzeStatus(p, 'A02', 'ok');
  setzeStatus(p, 'A03', 'na');
  assert.equal(zaehler(p, 'A').text, '3/9');
  setzeStatus(p, 'A04', 'warn');
  assert.deepEqual(zaehler(p, 'A'), { fertig: 4, gesamt: 9, maengel: 1, text: '4/9, 1 Mangel', hatMangel: true });
  setzeStatus(p, 'A05', 'warn');
  assert.equal(zaehler(p, 'A').text, '5/9, 2 Mängel');
});

test('Status zurücknehmen: leerer Wert zählt wieder als offen', () => {
  const p = neu();
  setzeStatus(p, 'B01', 'ok');
  setzeStatus(p, 'B01', '');
  assert.equal(zaehler(p, 'B').fertig, 0);
});

test('«Alle i.O.» lässt einen erfassten Mangel stehen und setzt die übrigen offenen Positionen', () => {
  const p = neu();
  setzeStatus(p, 'A02', 'warn');
  setzeAlle(p, 'A', 'ok');
  assert.equal(p.check.A02, 'warn');
  assert.equal(p.check.A01, 'ok');
  assert.equal(p.check.A09, 'ok');
  assert.equal(zaehler(p, 'A').text, '9/9, 1 Mangel');
});

test('«Alle n.A.» ändert bereits gesetzte Status nicht', () => {
  const p = neu();
  setzeStatus(p, 'C01', 'ok');
  setzeAlle(p, 'C', 'na');
  assert.equal(p.check.C01, 'ok');
  assert.equal(p.check.C02, 'na');
});

test('eigene Positionen: leere zählen nicht, benannte zählen zum Gesamt, mit Status zu fertig', () => {
  const p = neu();
  const zeile = fuegeExtraHinzu(p, 'A');
  assert.deepEqual(zeile, { id: zeile.id, name: '', v: '' });
  assert.equal(zaehler(p, 'A').gesamt, 9);
  setzeExtra(p, 'A', zeile.id, { name: 'Stützen' });
  assert.deepEqual([zaehler(p, 'A').fertig, zaehler(p, 'A').gesamt], [0, 10]);
  setzeExtra(p, 'A', zeile.id, { v: 'ok' });
  assert.deepEqual([zaehler(p, 'A').fertig, zaehler(p, 'A').gesamt], [1, 10]);
  entferneExtra(p, 'A', zeile.id);
  assert.deepEqual([zaehler(p, 'A').fertig, zaehler(p, 'A').gesamt], [0, 9]);
});

test('«Alle i.O.» setzt benannte eigene Positionen ohne Status, nie unbenannte', () => {
  const p = neu();
  const benannt = fuegeExtraHinzu(p, 'D');
  const leer = fuegeExtraHinzu(p, 'D');
  setzeExtra(p, 'D', benannt.id, { name: 'Spot Theke' });
  setzeAlle(p, 'D', 'ok');
  assert.equal(p.extra.D.find((e) => e.id === benannt.id).v, 'ok');
  assert.equal(p.extra.D.find((e) => e.id === leer.id).v, '');
});

test('neuer Mangel: keine vorgewählte Priorität, Verantwortlich EVENOMENT AG', () => {
  const m = neuerMangel(zaehlId());
  assert.equal(m.prio, '');
  assert.equal(m.verantw, 'EVENOMENT AG');
  assert.deepEqual(Object.keys(m).sort(), ['erledigt', 'fotos', 'frist', 'gewerk', 'id', 'ort', 'prio', 'text', 'verantw', 'visum']);
});

test('Zeilen: hinzufügen, ändern, nur die Zeile mit der ID entfernen', () => {
  const p = neu();
  const zeile = fuegeZeileHinzu(p, 'keys');
  setzeZeile(p, 'keys', zeile.id, 'bez', 'Büro');
  assert.equal(p.keys.at(-1).bez, 'Büro');
  const vorher = p.keys.length;
  entferneZeile(p, 'keys', p.keys[0].id);
  assert.equal(p.keys.length, vorher - 1);
  assert.equal(p.keys.at(-1).bez, 'Büro');
  const mangel = fuegeZeileHinzu(p, 'maengel');
  assert.equal(mangel.prio, '');
  assert.equal(p.maengel.length, 1);
});

test('IDs neu erzeugter Zeilen sind eindeutig', () => {
  const p = neuesProtokoll({ jetzt: JETZT });
  const ids = [];
  for (let i = 0; i < 5; i++) {
    ids.push(fuegeZeileHinzu(p, 'maengel').id, fuegeZeileHinzu(p, 'nachbest').id, fuegeExtraHinzu(p, 'B').id);
  }
  assert.equal(new Set([...ids, ...p.anw.map((a) => a.id), ...p.keys.map((k) => k.id)]).size, ids.length + p.anw.length + p.keys.length);
});

test('unbekannte Position, Liste, Feld oder Gewerk werfen einen Fehler (Tippfehler fallen auf)', () => {
  const p = neu();
  assert.throws(() => setzeStatus(p, 'Z99', 'ok'), /Position/);
  assert.throws(() => setzeStatus(p, 'A01', 'vielleicht'), /Status/);
  assert.throws(() => fuegeZeileHinzu(p, 'gewerke'), /Liste/);
  assert.throws(() => setzeFeld(p, 'halllle', 'x'), /Feld/);
  assert.throws(() => setzeAlle(p, 'Q', 'ok'), /Gewerk/);
  assert.throws(() => setzeUnterschrift(p, 'X', 'data:image/png;base64,AAAA'), /Unterschrift/);
});

test('Felder, Unterlagen, Bemerkungen, Unterschriften und Zeitstempel', () => {
  const p = neu();
  setzeFeld(p, 'messe', 'Probemesse 2027');
  setzeFeld(p, 'entscheid', 'vorbehalt');
  setzeFeld(p, 'neuer_termin', '8.1.2027 09:00');
  assert.deepEqual([p.fields.messe, p.fields.entscheid, p.fields.neuer_termin], ['Probemesse 2027', 'vorbehalt', '8.1.2027 09:00']);
  setzeUnterlage(p, 'U03', true);
  assert.equal(p.unterlagen.U03, true);
  assert.throws(() => setzeUnterlage(p, 'U99', true), /Unterlage/);
  setzeBemerkung(p, 'C', 'Stühle fehlen');
  assert.equal(p.notes.C, 'Stühle fehlen');
  setzeUnterschrift(p, 'K', 'data:image/png;base64,AAAA', JETZT);
  // Spec 5.2: jede Unterschrift hat ihren eigenen Zeitstempel samt Zeitzone
  assert.deepEqual(p.sigK, { bild: 'data:image/png;base64,AAAA', zeit: JETZT.toISOString(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  assert.equal(p.sigE, null);
  setzeUnterschrift(p, 'K', null);
  assert.equal(p.sigK, null);
  const spaeter = new Date('2026-12-17T10:05:00.000Z');
  aktualisiereZeit(p, spaeter);
  assert.equal(p.updatedAt, spaeter.toISOString());
  assert.equal(p.createdAt, JETZT.toISOString());
});

test('mangelHatInhalt: leerer Mangel mit Vorgabe-Verantwortlich zählt nicht, jede Eingabe zählt', async () => {
  const { mangelHatInhalt, neuerMangel } = await import('../../js/protokoll.js');
  const leer = neuerMangel(() => 'x');
  assert.equal(mangelHatInhalt(leer), false);
  for (const feld of ['gewerk', 'ort', 'text', 'prio', 'frist', 'erledigt', 'visum']) {
    assert.equal(mangelHatInhalt({ ...leer, [feld]: feld === 'prio' ? '2' : 'A' }), true, feld);
  }
  assert.equal(mangelHatInhalt({ ...leer, verantw: 'Messeplatz' }), true, 'anderer Verantwortlicher');
  assert.equal(mangelHatInhalt({ ...leer, verantw: '' }), false, 'leerer Verantwortlicher allein');
  assert.equal(mangelHatInhalt({ ...leer, text: '   \n ' }), false, 'nur Leerraum');
});

// ---------- Fotos (Phase 3) ----------

test('neuer Mangel hat eine leere Fotoliste', async () => {
  const { neuerMangel } = await import('../../js/protokoll.js');
  assert.deepEqual(neuerMangel(() => 'x').fotos, []);
});

test('fuegeFotoHinzu legt Metadaten mit leerer Bildunterschrift an, setzeFotoText ändert nur diese Zeile', async () => {
  const { fuegeFotoHinzu, setzeFotoText, fuegeZeileHinzu, neuesProtokoll } = await import('../../js/protokoll.js');
  const p = neuesProtokoll();
  const m = fuegeZeileHinzu(p, 'maengel');
  const a = fuegeFotoHinzu(p, m.id, { id: 'f1', bytes: 100, breite: 1600, hoehe: 1200 });
  const b = fuegeFotoHinzu(p, m.id, { id: 'f2', bytes: 200, breite: 900, hoehe: 1600 });
  assert.deepEqual(a, { id: 'f1', bytes: 100, breite: 1600, hoehe: 1200, bildtext: '' });
  assert.equal(m.fotos.length, 2);
  setzeFotoText(p, m.id, 'f2', 'Kante links');
  assert.equal(m.fotos[0].bildtext, '');
  assert.equal(m.fotos[1].bildtext, 'Kante links');
  assert.deepEqual(b.id, 'f2');
});

test('entferneFoto gibt die entfernte Zeile zurück, unbekannte Mängel, Fotos und doppelte IDs werfen', async () => {
  const { fuegeFotoHinzu, entferneFoto, setzeFotoText, fuegeZeileHinzu, neuesProtokoll } = await import('../../js/protokoll.js');
  const p = neuesProtokoll();
  const m = fuegeZeileHinzu(p, 'maengel');
  fuegeFotoHinzu(p, m.id, { id: 'f1', bytes: 100, breite: 10, hoehe: 10 });
  assert.throws(() => fuegeFotoHinzu(p, m.id, { id: 'f1', bytes: 1, breite: 1, hoehe: 1 }), /Foto/);
  assert.throws(() => fuegeFotoHinzu(p, 'nix', { id: 'f9', bytes: 1, breite: 1, hoehe: 1 }), /Mangel/);
  assert.throws(() => fuegeFotoHinzu(p, m.id, { id: '', bytes: 1, breite: 1, hoehe: 1 }), /Foto/);
  assert.throws(() => setzeFotoText(p, m.id, 'nix', 'x'), /Foto/);
  assert.throws(() => entferneFoto(p, m.id, 'nix'), /Foto/);
  assert.equal(entferneFoto(p, m.id, 'f1').id, 'f1');
  assert.deepEqual(m.fotos, []);
});

test('fotoUebersicht zählt Fotos und Bytes über alle Mängel, ältere Mängel ohne Liste stören nicht', async () => {
  const { fuegeFotoHinzu, fotoUebersicht, fuegeZeileHinzu, neuesProtokoll } = await import('../../js/protokoll.js');
  const p = neuesProtokoll();
  assert.deepEqual(fotoUebersicht(p), { anzahl: 0, bytes: 0, ids: [] });
  const m1 = fuegeZeileHinzu(p, 'maengel');
  const m2 = fuegeZeileHinzu(p, 'maengel');
  fuegeFotoHinzu(p, m1.id, { id: 'a', bytes: 100, breite: 1, hoehe: 1 });
  fuegeFotoHinzu(p, m2.id, { id: 'b', bytes: 250, breite: 1, hoehe: 1 });
  fuegeFotoHinzu(p, m2.id, { id: 'c', bytes: 50, breite: 1, hoehe: 1 });
  delete p.maengel[0].fotos; // ältere Daten ohne Liste
  assert.deepEqual(fotoUebersicht(p), { anzahl: 2, bytes: 300, ids: ['b', 'c'] });
});

test('mangelHatInhalt: ein Mangel nur mit Foto zählt als gefüllt', async () => {
  const { fuegeFotoHinzu, mangelHatInhalt, fuegeZeileHinzu, neuesProtokoll } = await import('../../js/protokoll.js');
  const p = neuesProtokoll();
  const m = fuegeZeileHinzu(p, 'maengel');
  assert.equal(mangelHatInhalt(m), false);
  fuegeFotoHinzu(p, m.id, { id: 'a', bytes: 1, breite: 1, hoehe: 1 });
  assert.equal(mangelHatInhalt(m), true);
});
