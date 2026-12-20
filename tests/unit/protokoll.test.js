import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aktualisiereZeit, entferneExtra, gewerkImPdf, entferneZeile, fuegeExtraHinzu, fuegeMangelHinzu, fuegeZeileHinzu, neuerMangel, neuesProtokoll,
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

// ---------- Duplizieren, Unterschriften-Regel (Phase 4) ----------

test('dupliziere übernimmt genau die Stammdaten, alles andere bleibt leer', async () => {
  const { dupliziere, neuesProtokoll, setzeFeld, setzeStatus, fuegeFotoHinzu, fuegeZeileHinzu, setzeUnterschrift, setzeUnterlage, fuegeExtraHinzu, setzeExtra } = await import('../../js/protokoll.js');
  const { beispielProtokoll } = await import('../fixtures/beispiel.js');
  const p = beispielProtokoll();
  const m = fuegeZeileHinzu(p, 'maengel');
  fuegeFotoHinzu(p, m.id, { id: 'f1', bytes: 5, breite: 1, hoehe: 1 });
  const kopie = dupliziere(p);
  const STAMM = ['messe', 'gelaende', 'messestart', 'abbau', 'k_firma', 'k_name', 'k_funktion', 'k_tel', 'k_mail', 'e_pl', 'e_tel', 'e_notfall', 'e_bau', 'e_nachbest'];
  for (const k of STAMM) assert.equal(kopie.fields[k], p.fields[k], `Stammdatum ${k}`);
  // nicht übernommen
  for (const k of Object.keys(p.fields)) if (!STAMM.includes(k)) assert.equal(kopie.fields[k], undefined, `Nicht-Stammdatum ${k} wurde übernommen`);
  assert.equal(kopie.status, 'entwurf');
  assert.equal(kopie.schema, p.schema);
  assert.notEqual(kopie.id, p.id);
  assert.deepEqual(kopie.check, {});
  assert.deepEqual(kopie.notes, {});
  assert.deepEqual(kopie.unterlagen, {});
  assert.deepEqual(kopie.maengel, []);
  assert.equal(kopie.sigK, null);
  assert.equal(kopie.sigE, null);
  assert.equal(kopie.lockedAt ?? null, null);
  assert.equal(kopie.snapshot, undefined);
  assert.ok(kopie.anw.every((a) => !a.name && !a.firma && !a.funktion));
  assert.ok(kopie.keys.every((k) => !k.anz && !k.bem));
  assert.ok(kopie.nachbest.every((n) => !n.was));
  void setzeFeld; void setzeStatus; void setzeUnterschrift; void setzeUnterlage; void fuegeExtraHinzu; void setzeExtra; void neuesProtokoll;
});

test('dupliziere: eigene Positionen kommen ohne Status mit neuer ID, leere fallen weg, das Original bleibt unverändert', async () => {
  const { dupliziere } = await import('../../js/protokoll.js');
  const { beispielProtokoll } = await import('../fixtures/beispiel.js');
  const p = beispielProtokoll(); // Gewerk A: «Stützen für Exponat» (ok) und eine leere eigene Position
  const vorher = JSON.stringify(p);
  const k1 = dupliziere(p);
  const k2 = dupliziere(p);
  assert.equal(JSON.stringify(p), vorher, 'Original verändert');
  assert.equal(k1.extra.A.length, 1);
  assert.equal(k1.extra.A[0].name, 'Stützen für Exponat');
  assert.equal(k1.extra.A[0].v, '');
  assert.notEqual(k1.extra.A[0].id, p.extra.A.find((e) => e.name).id);
  assert.notEqual(k1.id, k2.id);
  assert.notEqual(k1.extra.A[0].id, k2.extra.A[0].id);
});

test('dupliziere für anderen Kunden: Messe, Ort, Termine und EVENOMENT-Kontakte bleiben, Kundendaten und eigene Positionen nicht', async () => {
  const { dupliziere } = await import('../../js/protokoll.js');
  const { beispielProtokoll } = await import('../fixtures/beispiel.js');
  const p = beispielProtokoll();
  const vorher = JSON.stringify(p);
  const k = dupliziere(p, { fuerAnderenKunden: true });
  assert.equal(JSON.stringify(p), vorher, 'Original verändert');
  const BLEIBT = ['messe', 'gelaende', 'messestart', 'abbau', 'e_pl', 'e_tel', 'e_notfall', 'e_bau', 'e_nachbest'];
  for (const f of BLEIBT) assert.equal(k.fields[f], p.fields[f], f);
  assert.ok(BLEIBT.filter((f) => p.fields[f]).length >= 4, 'Testdaten enthalten zu wenige Stammdaten');
  for (const f of Object.keys(k.fields)) assert.ok(BLEIBT.includes(f), `Feld ${f} wurde zusätzlich übernommen`);
  for (const f of ['k_firma', 'k_name', 'k_funktion', 'k_tel', 'k_mail']) assert.equal(k.fields[f], undefined, f);
  assert.deepEqual(k.extra, {});
  assert.deepEqual([k.status, k.sigK, k.sigE, k.maengel], ['entwurf', null, null, []]);
  assert.notEqual(k.id, p.id);
  // ohne die Angabe bleibt das bisherige Verhalten (gleicher Kunde)
  assert.equal(dupliziere(p).fields.k_firma, p.fields.k_firma);
});

test('inhaltsAbdruck ändert sich bei Inhalt, nicht bei Unterschriften, sig_*-Feldern, Zeitstempel und Status', async () => {
  const { inhaltsAbdruck, setzeFeld, setzeStatus, setzeZeile, fuegeFotoHinzu, setzeUnterschrift } = await import('../../js/protokoll.js');
  const { beispielProtokoll, UNTERSCHRIFT_PNG } = await import('../fixtures/beispiel.js');
  const aendert = [
    (p) => setzeFeld(p, 'messe', 'Andere'), (p) => setzeFeld(p, 'entscheid', 'ohne'), (p) => setzeFeld(p, 'vereinbarungen', 'x'),
    (p) => setzeStatus(p, 'A01', 'warn'), (p) => setzeZeile(p, 'maengel', p.maengel[0].id, 'text', 'neu'),
    (p) => setzeZeile(p, 'nachbest', p.nachbest[0].id, 'menge', '9'), (p) => fuegeFotoHinzu(p, p.maengel[0].id, { id: 'z', bytes: 1, breite: 1, hoehe: 1 }),
  ];
  // Jeder Fall vergleicht dasselbe Protokoll vor und nach der Änderung (die Beispiel-IDs sind je Aufruf verschieden)
  for (const [i, f] of aendert.entries()) {
    const p = beispielProtokoll();
    const basis = inhaltsAbdruck(p);
    f(p);
    assert.notEqual(inhaltsAbdruck(p), basis, `Änderung ${i} wurde nicht erkannt`);
  }
  const gleich = [
    (p) => setzeFeld(p, 'sig_k_name', 'ANDERS'), (p) => setzeFeld(p, 'sig_e_ort', 'Basel'), (p) => setzeFeld(p, 'sig_k_datum', '2027-01-01'),
    (p) => setzeUnterschrift(p, 'K', null), (p) => setzeUnterschrift(p, 'E', UNTERSCHRIFT_PNG, new Date(2030, 0, 1)),
    (p) => { p.updatedAt = '2030-01-01T00:00:00.000Z'; }, (p) => { p.status = 'abgeschlossen'; p.lockedAt = 'x'; p.snapshot = {}; },
  ];
  for (const [i, f] of gleich.entries()) {
    const p = beispielProtokoll();
    const basis = inhaltsAbdruck(p);
    f(p);
    assert.equal(inhaltsAbdruck(p), basis, `Änderung ${i} zählt nicht als Inhaltsänderung`);
  }
});

test('hatUnterschrift und loescheUnterschriften', async () => {
  const { hatUnterschrift, loescheUnterschriften, neuesProtokoll } = await import('../../js/protokoll.js');
  const { beispielProtokoll } = await import('../fixtures/beispiel.js');
  const p = beispielProtokoll();
  assert.equal(hatUnterschrift(p), true);
  assert.equal(hatUnterschrift(neuesProtokoll()), false);
  p.sigK = null;
  assert.equal(hatUnterschrift(p), true, 'eine Unterschrift genügt');
  loescheUnterschriften(p);
  assert.equal(p.sigK, null);
  assert.equal(p.sigE, null);
  assert.equal(hatUnterschrift(p), false);
});

test('fuegeMangelZurPositionHinzu: Mangel mit vorgewähltem Gewerk und Position, hatMangelZurPosition findet ihn', async () => {
  const { fuegeMangelZurPositionHinzu, hatMangelZurPosition, mangelHatInhalt, neuesProtokoll } = await import('../../js/protokoll.js');
  const p = neuesProtokoll();
  assert.equal(hatMangelZurPosition(p, 'B01'), false);
  const m = fuegeMangelZurPositionHinzu(p, { gewerk: 'B', position: 'B01', ort: 'Rückwand', text: 'Blasen', prio: '2', frist: '9.1.2027', verantw: 'Kunde' });
  assert.deepEqual({ gewerk: m.gewerk, position: m.position, ort: m.ort, text: m.text, prio: m.prio, frist: m.frist, verantw: m.verantw }, { gewerk: 'B', position: 'B01', ort: 'Rückwand', text: 'Blasen', prio: '2', frist: '9.1.2027', verantw: 'Kunde' });
  assert.equal(p.maengel.at(-1), m, 'Mangel steht in der Mängelliste');
  assert.deepEqual(m.fotos, []);
  assert.equal(hatMangelZurPosition(p, 'B01'), true);
  assert.equal(hatMangelZurPosition(p, 'B02'), false, 'andere Position');
  assert.equal(mangelHatInhalt(m), true);
  // ohne Angaben: Vorgabe «EVENOMENT AG» beim Verantwortlichen, das Gewerk allein zählt als Inhalt
  const leer = fuegeMangelZurPositionHinzu(p, { gewerk: 'C', position: 'C01' });
  assert.equal(leer.verantw, 'EVENOMENT AG');
  assert.equal(mangelHatInhalt(leer), true);
  assert.throws(() => fuegeMangelZurPositionHinzu(p, { gewerk: 'Z', position: 'Z01' }), /Unbekanntes Gewerk/);
  assert.throws(() => fuegeMangelZurPositionHinzu(p, { gewerk: 'B', position: '' }), /ohne Position/);
  assert.equal(p.maengel.length, 2, 'bei einem Fehler entsteht kein Mangel');
  // ein von Hand angelegter Mangel hat keine Position und gehört zu keiner
  p.maengel.push({ id: 'hand', gewerk: 'D', fotos: [] });
  assert.equal(hatMangelZurPosition(p, 'D01'), false);
});

test('fuegeMangelHinzu: Mangel ohne Position mit Code oder freiem Text als Gewerk', async () => {
  const { fuegeMangelHinzu, hatMangelZurPosition, neuesProtokoll } = await import('../../js/protokoll.js');
  const p = neuesProtokoll({ erzeugeId: () => 'p1' });
  const leer = fuegeMangelHinzu(p, {});
  assert.deepEqual([leer.gewerk, leer.ort, leer.text, leer.prio, leer.frist, leer.verantw, leer.position], ['', '', '', '', '', 'EVENOMENT AG', undefined]);
  const m = fuegeMangelHinzu(p, { gewerk: 'Sonstiges (Teppich)', ort: 'Eingang', text: 'Kante', prio: '3', frist: '9.1.2027', verantw: 'Kunde' });
  assert.equal(p.maengel.length, 2);
  assert.deepEqual([m.gewerk, m.ort, m.text, m.prio, m.frist, m.verantw], ['Sonstiges (Teppich)', 'Eingang', 'Kante', '3', '9.1.2027', 'Kunde']);
  assert.equal(hatMangelZurPosition(p, 'A01'), false, 'kein Bezug zu einer Position');
  assert.ok(m.id && m.id !== leer.id);
});

test('setzeMangelFelder: nur geänderte und bekannte Schlüssel, fehlende Schlüssel werden angelegt, Fotos bleiben', async () => {
  const { fuegeMangelHinzu, neuesProtokoll, setzeMangelFelder } = await import('../../js/protokoll.js');
  const p = neuesProtokoll({ erzeugeId: () => 'p1' });
  const m = fuegeMangelHinzu(p, { gewerk: 'A', ort: 'Wand', text: 'Kratzer' });
  m.fotos = [{ id: 'f1', bytes: 1, breite: 1, hoehe: 1 }];
  assert.equal(setzeMangelFelder(p, m.id, { ort: 'Wand' }), false, 'gleicher Wert ist keine Änderung');
  assert.equal(setzeMangelFelder(p, m.id, { ort: 'Eingang', prio: '2', unbekannt: 'x', id: 'neu' }), true);
  assert.deepEqual([m.ort, m.prio, m.id, 'unbekannt' in m], ['Eingang', '2', m.id, false]);
  assert.equal(m.fotos.length, 1, 'Fotos bleiben');
  // Ein Mangel aus einer fremden Datei ohne die Schlüssel verantw, erledigt, visum
  delete m.verantw;
  delete m.erledigt;
  delete m.visum;
  assert.equal(setzeMangelFelder(p, m.id, { verantw: '' }), false, 'fehlend gilt als leer');
  assert.equal(setzeMangelFelder(p, m.id, { erledigt: '12.1.2027', visum: 'ML' }), true);
  assert.deepEqual([m.erledigt, m.visum], ['12.1.2027', 'ML']);
  assert.equal(setzeMangelFelder(p, 'gibt-es-nicht', { ort: 'x' }), false);
});

test('gewerkImPdf: ohne Auswahl «leer», lauter n.A. «na», alles andere «drucken»', () => {
  const p = neu();
  assert.equal(gewerkImPdf(p, 'F'), 'leer');
  setzeAlle(p, 'F', 'na');
  assert.equal(gewerkImPdf(p, 'F'), 'na');
  setzeStatus(p, 'F01', 'ok'); // setzeStatus überschreibt den Status
  assert.equal(gewerkImPdf(p, 'F'), 'drucken');
  setzeStatus(p, 'F01', 'warn');
  assert.equal(gewerkImPdf(p, 'F'), 'drucken');
});

test('gewerkImPdf: teils n.A., teils ohne Auswahl bleibt im PDF (offene Positionen sichtbar)', () => {
  const p = neu();
  setzeStatus(p, 'G01', 'na');
  assert.equal(gewerkImPdf(p, 'G'), 'drucken');
});

test('gewerkImPdf: eine Bemerkung oder eine eigene Position mit Namen hält das Gewerk im PDF', () => {
  const p = neu();
  setzeBemerkung(p, 'H', '   ');
  assert.equal(gewerkImPdf(p, 'H'), 'leer', 'Bemerkung aus Leerzeichen zählt nicht');
  setzeBemerkung(p, 'H', 'Strom liegt bei der Messe.');
  assert.equal(gewerkImPdf(p, 'H'), 'drucken');

  const e = fuegeExtraHinzu(p, 'I');
  assert.equal(gewerkImPdf(p, 'I'), 'leer', 'leere eigene Position zählt nicht');
  setzeExtra(p, 'I', e.id, { name: 'Eigene Position' });
  assert.equal(gewerkImPdf(p, 'I'), 'drucken', 'Name ohne Status genügt');
});

test('gewerkImPdf: eigene Positionen ohne Namen zählen mit ihrem Status, alle n.A. bleibt «na»', () => {
  const p = neu();
  setzeAlle(p, 'J', 'na');
  const e = fuegeExtraHinzu(p, 'J');
  setzeExtra(p, 'J', e.id, { name: '', v: 'na' });
  assert.equal(gewerkImPdf(p, 'J'), 'na');
  setzeExtra(p, 'J', e.id, { name: '', v: 'ok' });
  assert.equal(gewerkImPdf(p, 'J'), 'drucken');
});

test('gewerkImPdf: ein unbekannter Statuswert aus einer fremden Datei zählt als Eintrag, ein unbekanntes Gewerk wirft', () => {
  const p = neu();
  p.check.K01 = 'vielleicht';
  assert.equal(gewerkImPdf(p, 'K'), 'drucken');
  assert.throws(() => gewerkImPdf(p, 'Z'), /Gewerk/);
});

test('gewerkImPdf: fehlende Teile in einer unvollständigen Datei werfen nicht', () => {
  const p = neu();
  delete p.extra;
  delete p.notes;
  assert.equal(gewerkImPdf(p, 'L'), 'leer');
  delete p.check;
  assert.equal(gewerkImPdf(p, 'L'), 'leer');
});

test('gewerkImPdf: eine eigene Position nur aus Leerzeichen und ohne Status ist keine Eingabe', () => {
  const p = neu();
  const e = fuegeExtraHinzu(p, 'M');
  setzeExtra(p, 'M', e.id, { name: '   ' });
  assert.equal(gewerkImPdf(p, 'M'), 'leer');

  const q = neu();
  setzeAlle(q, 'M', 'na'); // vor der Leerzeichen-Zeile: setzeAlle würde ihr selbst «n.A.» geben
  const z = fuegeExtraHinzu(q, 'M');
  setzeExtra(q, 'M', z.id, { name: '   ' });
  assert.equal(gewerkImPdf(q, 'M'), 'na', 'die Leerzeichen-Zeile verhindert «alle n.A.» nicht');
  setzeExtra(q, 'M', z.id, { name: '   ', v: 'ok' });
  assert.equal(gewerkImPdf(q, 'M'), 'drucken', 'mit Status ist sie ein Eintrag');
});

test('gewerkImPdf: ein Mangel der Mängelliste hält sein Gewerk im PDF, auch bei leerer Checkliste und bei lauter n.A.', () => {
  const p = neu();
  fuegeMangelHinzu(p, { gewerk: 'F', text: 'Steckdose defekt' });
  assert.equal(gewerkImPdf(p, 'F'), 'drucken');
  assert.equal(gewerkImPdf(p, 'G'), 'leer', 'ein anderes Gewerk bleibt unberührt');

  const q = neu();
  setzeAlle(q, 'F', 'na');
  assert.equal(gewerkImPdf(q, 'F'), 'na');
  fuegeMangelHinzu(q, { gewerk: 'F', ort: 'Halle 3' });
  assert.equal(gewerkImPdf(q, 'F'), 'drucken');
});

test('gewerkImPdf: ein leerer Mangel, ein Mangel ohne Gewerk und ein Gewerk von Hand halten kein Gewerk', () => {
  const p = neu();
  fuegeMangelHinzu(p, {}); // ganz leer
  fuegeMangelHinzu(p, { text: 'ohne Gewerk' });
  fuegeMangelHinzu(p, { gewerk: 'Fremdleistung', text: 'Gewerk von Hand eingetragen' });
  fuegeMangelHinzu(p, { gewerk: '   ', text: 'nur Leerzeichen' });
  for (const g of 'ABCDEFGHIJKLM') assert.equal(gewerkImPdf(p, g), 'leer', g);
  delete p.maengel;
  assert.equal(gewerkImPdf(p, 'F'), 'leer', 'ohne Mängelliste (unvollständige Datei) kein Fehler');
});
