import test from 'node:test';
import assert from 'node:assert/strict';
import * as schema from '../../js/schema.js';

const { GEWERKE, UNTERLAGEN, ENTSCHEIDE, RECHTSTEXT, ABSCHNITTE, FELDER, SCHEMA_VERSION } = schema;

test('Datenversion ist 1', () => {
  assert.equal(SCHEMA_VERSION, 1);
});

test('13 Gewerke A bis M mit zusammen 71 Positionen', () => {
  assert.deepEqual(GEWERKE.map((g) => g.code), 'ABCDEFGHIJKLM'.split(''));
  assert.equal(GEWERKE.reduce((s, g) => s + g.positionen.length, 0), 71);
});

test('alle Positions-IDs sind eindeutig und haben die Form A01', () => {
  const ids = GEWERKE.flatMap((g) => g.positionen.map((p) => p.id));
  assert.equal(new Set(ids).size, ids.length);
  for (const g of GEWERKE) g.positionen.forEach((p, i) => assert.equal(p.id, `${g.code}${String(i + 1).padStart(2, '0')}`));
  for (const id of ids) assert.match(id, /^[A-M]\d{2}$/);
});

test('9 Unterlagen mit den IDs U01 bis U09', () => {
  assert.deepEqual(UNTERLAGEN.map((u) => u.id), Array.from({ length: 9 }, (_, i) => `U0${i + 1}`));
  for (const u of UNTERLAGEN) assert.ok(u.text.length > 10);
});

test('drei Abnahmevarianten mit den internen Werten ohne, vorbehalt und zurueckgestellt', () => {
  assert.deepEqual(ENTSCHEIDE.map((e) => e.wert), ['ohne', 'vorbehalt', 'zurueckgestellt']);
  assert.deepEqual(ENTSCHEIDE.map((e) => e.titel), ['Abnahme ohne Mängel', 'Abnahme mit Vorbehalt', 'Abnahme zurückgestellt']);
});

test('vier Rechtstext-Absätze, nur der letzte ohne Titel', () => {
  assert.equal(RECHTSTEXT.length, 4);
  assert.deepEqual(RECHTSTEXT.map((a) => Boolean(a.titel)), [true, true, true, false]);
});

test('neun Abschnitte mit den Nummern 01 bis 09 und festen IDs', () => {
  assert.deepEqual(ABSCHNITTE.map((a) => a.nr), ['01', '02', '03', '04', '05', '06', '07', '08', '09']);
  assert.deepEqual(ABSCHNITTE.map((a) => a.id), ['standdaten', 'kontakte', 'checkliste', 'schluessel', 'unterlagen', 'maengel', 'nachbestellungen', 'abnahme', 'unterschriften']);
});

test('alle Felder des Legacy-Formulars sind im Schema (ausser neuer_termin)', () => {
  const soll = ['messe', 'gelaende', 'halle', 'standnr', 'standname', 'groesse', 'standtyp', 'projekt', 'datum', 'zeit', 'messestart', 'abbau',
    'k_firma', 'k_name', 'k_funktion', 'k_tel', 'k_mail', 'e_pl', 'e_tel', 'e_notfall', 'e_bau', 'e_nachbest', 'einweisung_bem', 'vereinbarungen',
    'sig_e_name', 'sig_e_ort', 'sig_e_datum', 'sig_k_name', 'sig_k_ort', 'sig_k_datum'];
  assert.deepEqual(Object.keys(FELDER).sort(), [...soll].sort());
  for (const [schluessel, f] of Object.entries(FELDER)) {
    assert.ok(f.label, `${schluessel} ohne Beschriftung`);
    assert.ok(['text', 'date', 'time', 'tel', 'email', 'select', 'textarea'].includes(f.typ), `${schluessel} Typ ${f.typ}`);
  }
});

test('Standtyp ist eine Auswahl mit vier Typen, Veranstaltungsort hat Vorschläge', () => {
  assert.deepEqual(FELDER.standtyp.optionen, ['Reihenstand', 'Eckstand', 'Kopfstand', 'Inselstand']);
  assert.ok(FELDER.gelaende.vorschlaege.includes('BERNEXPO Bern'));
});

// Stichproben, von Hand aus dem Altformular übernommen (unabhängig vom automatischen Vergleich in tools/check_texte.py)
test('Stichproben aus dem Altformular', () => {
  assert.equal(GEWERKE[0].titel, 'Messebau / Konstruktion');
  assert.equal(GEWERKE[2].positionen[0].text, 'Tische');
  assert.equal(GEWERKE[12].titel, 'Bestellungen beim Messeplatz / Veranstaltungsort');
  assert.equal(UNTERLAGEN[5].text, 'Notfall- und Kontaktliste EVENOMENT übergeben');
  assert.equal(FELDER.k_tel.label, 'Mobile');
  assert.equal(FELDER.e_notfall.label, 'Notfallnummer während der Messe');
  assert.equal(FELDER.projekt.intern, true);
  assert.equal(RECHTSTEXT[0].titel, 'Mängelrüge.');
  assert.equal(RECHTSTEXT[1].titel, 'Haftung ab Übergabe.');
  assert.equal(RECHTSTEXT[2].titel, 'Änderungen während der Messe.');
  assert.ok(RECHTSTEXT[3].text.endsWith('Das Protokoll wird in zwei Exemplaren erstellt.'));
  assert.ok(ENTSCHEIDE[1].text.startsWith('Der Kunde übernimmt den Stand betriebsbereit unter Vorbehalt'));
  assert.equal(ENTSCHEIDE[2].terminLabel, 'Neuer Übergabetermin:');
  assert.equal(schema.TEXTE.grundlage, 'Grundlage: AGB EVENOMENT AG, Ausgabe ab 03.04.2026, und OR Art. 363 ff.');
  assert.deepEqual(schema.VERANTWORTLICH, ['', 'EVENOMENT AG', 'Subunternehmer EVENOMENT', 'Vom Kunden bestimmter Lieferant (AGB 6.5)', 'Kunde', 'Messeplatz']);
});
