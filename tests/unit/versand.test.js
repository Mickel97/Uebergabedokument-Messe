import test from 'node:test';
import assert from 'node:assert/strict';
import { betreff, betreffInTextZeile, dateiname, istComputer, mailText, mailtoUrl, pruefHinweise, shareOrDownload, teilenText } from '../../js/versand.js';
import { APP_TEXTE } from '../../js/schema.js';
import { fuegeExtraHinzu, fuegeMangelHinzu, setzeAlle, setzeBemerkung, setzeExtra, setzeFeld, setzeStatus, fuegeZeileHinzu, setzeZeile, setzeUnterschrift } from '../../js/protokoll.js';
import { belegeAlleGewerke, beispielMitAllenGewerken, beispielProtokoll, leeresProtokoll, UNTERSCHRIFT_PNG } from '../fixtures/beispiel.js';

const JETZT = new Date(2026, 11, 17, 10, 0);

// ---------- Dateiname ----------

test('dateiname: Datum der Übergabe, Messe und Kunde mit Bindestrichen, Ü im Namen', () => {
  const f = { datum: '2026-12-17', messe: 'Probemesse 2027', k_firma: 'Muster AG' };
  assert.equal(dateiname(f, JETZT), '261217_Probemesse-2027_Muster-AG_Übergabeprotokoll.pdf');
});

test('dateiname: leere Felder ergeben die Platzhalter und das lokale Datum von jetzt', () => {
  assert.equal(dateiname({}, JETZT), '261217_Messe_Kunde_Übergabeprotokoll.pdf');
  assert.equal(dateiname({}, new Date(2026, 11, 18, 0, 30)), '261218_Messe_Kunde_Übergabeprotokoll.pdf');
});

test('dateiname: ohne Firma gilt der Standname', () => {
  assert.equal(dateiname({ datum: '2026-12-17', messe: 'X', standname: 'Bäckerei Müller' }, JETZT), '261217_X_Bäckerei-Müller_Übergabeprotokoll.pdf');
});

test('dateiname: verbotene Zeichen entfallen, Unterstriche werden Bindestriche, Leerraum wird ein Bindestrich', () => {
  const f = { datum: '2026-12-17', messe: 'a/b:c*d?"e<f>g|h', k_firma: '  Muster_AG   Bern  ' };
  assert.equal(dateiname(f, JETZT), '261217_abcdefgh_Muster-AG-Bern_Übergabeprotokoll.pdf');
});

test('dateiname: Bausteine aus nur verbotenen Zeichen fallen auf den Platzhalter zurück', () => {
  assert.equal(dateiname({ datum: '2026-12-17', messe: '///', k_firma: '??' }, JETZT), '261217_Messe_Kunde_Übergabeprotokoll.pdf');
});

test('dateiname: ein ungültiges Datum wird ignoriert', () => {
  assert.equal(dateiname({ datum: 'gestern' }, JETZT), '261217_Messe_Kunde_Übergabeprotokoll.pdf');
});

// ---------- Betreff und Mailtext ----------

const FELDER = {
  messe: 'Probemesse 2027', halle: '5', standnr: 'C 117', k_firma: 'Muster AG', k_name: 'Regula Brändli', datum: '2026-12-17',
  e_pl: 'Max Beispiel', e_tel: '+41 79 000 00 02', e_notfall: '+41 79 000 00 03',
};

test('betreff: Messe, Stand und Firma, fehlende Teile entfallen', () => {
  assert.equal(betreff(FELDER), 'Standübergabeprotokoll Probemesse 2027, Stand C 117, Muster AG');
  assert.equal(betreff({}), 'Standübergabeprotokoll');
  assert.equal(betreff({ messe: 'X', k_firma: 'Y' }), 'Standübergabeprotokoll X, Y');
  assert.equal(betreff({ standnr: '12' }), 'Standübergabeprotokoll, Stand 12');
});

test('mailText: Text wie im Altformular, Sie-Form, Notfallnummer, Datum tt.mm.jjjj', () => {
  const t = mailText(FELDER);
  assert.equal(t.split('\n')[0], 'Guten Tag Regula Brändli');
  assert.ok(t.includes('Im Anhang finden Sie das Standübergabeprotokoll zur Probemesse 2027 (Halle 5, Stand C 117) vom 17.12.2026.'));
  assert.ok(t.includes('Bei Fragen zum Stand während der Messe erreichen Sie uns unter +41 79 000 00 03.'));
  assert.ok(t.endsWith('Freundliche Grüsse\nMax Beispiel\nEVENOMENT AG'));
});

test('mailText: ohne Notfallnummer die Telefonnummer, ohne beide «der bekannten Nummer»', () => {
  assert.ok(mailText({ ...FELDER, e_notfall: '' }).includes('unter +41 79 000 00 02.'));
  assert.ok(mailText({ ...FELDER, e_notfall: '', e_tel: '' }).includes('unter der bekannten Nummer.'));
});

test('mailText: leeres Protokoll bleibt ein gültiger Text ohne «undefined»', () => {
  const t = mailText({});
  assert.ok(t.startsWith('Guten Tag\n\nIm Anhang finden Sie das Standübergabeprotokoll.'));
  assert.ok(!t.includes('undefined'));
  assert.ok(!t.includes('null'));
  assert.ok(t.endsWith('EVENOMENT AG'));
});

test('mailText: nur Halle oder nur Stand in der Klammer', () => {
  assert.ok(mailText({ halle: '5' }).includes('Standübergabeprotokoll (Halle 5).'));
  assert.ok(mailText({ standnr: 'C 117' }).includes('Standübergabeprotokoll (Stand C 117).'));
});

test('teilenText: der Betreff steht als erste Zeile, dann eine Leerzeile', () => {
  const t = teilenText('Betreff X', 'Text Y');
  assert.equal(t, 'Betreff X\n\nText Y');
  assert.equal(t.split('\n')[0], 'Betreff X');
});

test('teilenText: ohne Betreffzeile steht nur der Text da (Android liefert den Betreff aus dem Titel)', () => {
  assert.equal(teilenText('Betreff X', 'Text Y', { betreffZeile: false }), 'Text Y');
  assert.equal(teilenText('Betreff X', 'Text Y', { betreffZeile: true }), 'Betreff X\n\nText Y');
  assert.equal(teilenText('Betreff X', 'Text Y', {}), 'Betreff X\n\nText Y', 'Standard bleibt die Betreffzeile (iPhone)');
});

test('betreffInTextZeile: nur auf Apple-Geräten steht der Betreff als erste Zeile (dort nutzt Outlook sie als Betreff)', () => {
  const ua = {
    iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Mobile/15E148 Safari/604.1',
    ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Safari/605.1.15',
    mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  };
  for (const [name, wert] of Object.entries(ua)) assert.equal(betreffInTextZeile({ userAgent: wert }), true, name);
});

test('betreffInTextZeile: auf Android, Windows, Linux und ohne Angabe steht keine Betreffzeile im Text', () => {
  const ua = {
    s23: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
    androidDesktopModus: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
    windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0',
  };
  for (const [name, wert] of Object.entries(ua)) assert.equal(betreffInTextZeile({ userAgent: wert }), false, name);
  assert.equal(betreffInTextZeile({}), false);
  assert.equal(betreffInTextZeile(undefined), false);
  assert.equal(betreffInTextZeile({ userAgent: 42 }), false);
});

test('istComputer: Windows, Linux und Mac ohne Touch sind Computer, Telefon, Tablet und iPad nicht', () => {
  const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0';
  const linux = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Safari/605.1.15';
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Mobile/15E148 Safari/604.1';
  const android = 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
  assert.equal(istComputer({ userAgent: windows, maxTouchPoints: 0 }), true, 'Windows');
  assert.equal(istComputer({ userAgent: windows, maxTouchPoints: 10 }), true, 'Windows mit Touchscreen bleibt Computer');
  assert.equal(istComputer({ userAgent: linux }), true, 'Linux');
  assert.equal(istComputer({ userAgent: mac, maxTouchPoints: 0 }), true, 'Mac ohne Touch');
  assert.equal(istComputer({ userAgent: mac, maxTouchPoints: 5 }), false, 'iPad meldet sich als Macintosh, hat aber Touch');
  assert.equal(istComputer({ userAgent: iphone, maxTouchPoints: 5 }), false, 'iPhone');
  assert.equal(istComputer({ userAgent: android, maxTouchPoints: 5 }), false, 'Android');
  assert.equal(istComputer({}), false);
  assert.equal(istComputer(undefined), false);
});

test('mailtoUrl: Adresse, Umlaute und Zeilenumbrüche sind kodiert', () => {
  const u = mailtoUrl('kundin@example.com', 'Übergabe, Stand C 117', 'Zeile 1\nGrüsse & Dank');
  assert.ok(u.startsWith('mailto:kundin%40example.com?subject='));
  assert.ok(u.includes('subject=%C3%9Cbergabe%2C%20Stand%20C%20117'));
  assert.ok(u.includes('&body=Zeile%201%0AGr%C3%BCsse%20%26%20Dank'));
  assert.ok(!u.includes('\n'));
});

// ---------- Teilen ----------

const datei = { name: 'x.pdf', type: 'application/pdf' };
const fehler = (name) => Object.assign(new Error(name), { name });
function aufbau(nav) {
  const heruntergeladen = [];
  return { deps: { file: datei, title: 'T', text: 'X', nav, download: (f) => heruntergeladen.push(f) }, heruntergeladen };
}

test('shareOrDownload: ohne canShare wird heruntergeladen', async () => {
  const { deps, heruntergeladen } = aufbau({});
  assert.equal(await shareOrDownload(deps), 'downloaded');
  assert.equal(heruntergeladen.length, 1);
});

test('shareOrDownload: geteilt mit Datei, Titel und Text', async () => {
  let daten;
  const { deps, heruntergeladen } = aufbau({ canShare: () => true, share: async (d) => { daten = d; } });
  assert.equal(await shareOrDownload(deps), 'shared');
  assert.deepEqual(daten, { files: [datei], title: 'T', text: 'X' });
  assert.equal(heruntergeladen.length, 0);
});

test('shareOrDownload: AbortError und InvalidStateError sind Abbrüche ohne Download', async () => {
  for (const name of ['AbortError', 'InvalidStateError']) {
    const { deps, heruntergeladen } = aufbau({ canShare: () => true, share: async () => { throw fehler(name); } });
    assert.equal(await shareOrDownload(deps), 'cancelled', name);
    assert.equal(heruntergeladen.length, 0, name);
  }
});

test('shareOrDownload: NotAllowedError führt zum Download', async () => {
  const { deps, heruntergeladen } = aufbau({ canShare: () => true, share: async () => { throw fehler('NotAllowedError'); } });
  assert.equal(await shareOrDownload(deps), 'downloaded');
  assert.equal(heruntergeladen.length, 1);
});

test('shareOrDownload: canShare liefert false (Computer): herunterladen, share wird nie aufgerufen', async () => {
  let aufrufe = 0;
  const { deps, heruntergeladen } = aufbau({ canShare: () => false, share: async () => { aufrufe += 1; } });
  assert.equal(await shareOrDownload(deps), 'downloaded');
  assert.equal(aufrufe, 0);
  assert.equal(heruntergeladen.length, 1);
  // nur der Wert true zählt, kein «truthy»
  const zweiter = aufbau({ canShare: () => 'ja', share: async () => { aufrufe += 1; } });
  assert.equal(await shareOrDownload(zweiter.deps), 'downloaded');
  assert.equal(aufrufe, 0);
});

test('shareOrDownload: wirft canShare, wird heruntergeladen statt abgestürzt', async () => {
  const { deps, heruntergeladen } = aufbau({ canShare: () => { throw fehler('TypeError'); }, share: async () => { throw new Error('darf nicht'); } });
  assert.equal(await shareOrDownload(deps), 'downloaded');
  assert.equal(heruntergeladen.length, 1);
});

// ---------- Prüfhinweise ----------

test('pruefHinweise: Gewerke ganz ohne Auswahl werden genannt, weil das PDF sie weglässt', () => {
  const p = beispielProtokoll(); // A bis E mit Auswahl, F bis M ohne
  assert.deepEqual(pruefHinweise(p), [APP_TEXTE.hinweisGewerkeOhneAuswahl.replace('{liste}', 'F, G, H, I, J, K, L, M')]);
  setzeStatus(p, 'G01', 'ok');
  assert.deepEqual(pruefHinweise(p), [APP_TEXTE.hinweisGewerkeOhneAuswahl.replace('{liste}', 'F, H, I, J, K, L, M')]);
});

test('pruefHinweise: ein Gewerk, das ein Mangel der Mängelliste nennt, wird nicht als weggelassen genannt', () => {
  const p = beispielProtokoll(); // F bis M ohne Auswahl
  fuegeMangelHinzu(p, { gewerk: 'G', text: 'Spülbecken undicht', prio: '2' });
  assert.deepEqual(pruefHinweise(p), [APP_TEXTE.hinweisGewerkeOhneAuswahl.replace('{liste}', 'F, H, I, J, K, L, M')]);
});

test('pruefHinweise: ein Gewerk mit lauter n.A., mit Bemerkung oder mit eigener Position wird nicht genannt', () => {
  const p = beispielMitAllenGewerken();
  const leere = (code) => { for (const id of Object.keys(p.check).filter((k) => k.startsWith(code))) delete p.check[id]; };
  leere('F');
  leere('G');
  leere('H');
  assert.deepEqual(pruefHinweise(p), [APP_TEXTE.hinweisGewerkeOhneAuswahl.replace('{liste}', 'F, G, H')]);
  setzeAlle(p, 'G', 'na');
  assert.deepEqual(pruefHinweise(p), [APP_TEXTE.hinweisGewerkeOhneAuswahl.replace('{liste}', 'F, H')]);
  setzeBemerkung(p, 'F', 'Strom kommt von der Messe.');
  assert.deepEqual(pruefHinweise(p), [APP_TEXTE.hinweisGewerkeOhneAuswahl.replace('{liste}', 'H')]);
  fuegeExtraHinzu(p, 'H');
  assert.deepEqual(pruefHinweise(p), [APP_TEXTE.hinweisGewerkeOhneAuswahl.replace('{liste}', 'H')], 'eine leere eigene Position zählt nicht');
  setzeExtra(p, 'H', p.extra.H[0].id, { name: 'Eigene Position' });
  assert.deepEqual(pruefHinweise(p), []);
});

test('pruefHinweise: leeres Protokoll nennt Entscheid, beide Unterschriften und die E-Mail', () => {
  assert.deepEqual(pruefHinweise(leeresProtokoll()), [
    APP_TEXTE.hinweisKeinEntscheid,
    APP_TEXTE.hinweisUnterschriftKunde,
    APP_TEXTE.hinweisUnterschriftEvenoment,
    APP_TEXTE.hinweisKeineMail,
    APP_TEXTE.hinweisGewerkeOhneAuswahl.replace('{liste}', 'A, B, C, D, E, F, G, H, I, J, K, L, M'),
  ]);
});

test('pruefHinweise: das vollständige Beispiel hat keine Hinweise', () => {
  assert.deepEqual(pruefHinweise(beispielMitAllenGewerken()), []);
});

test('pruefHinweise: nur eine Unterschrift fehlt', () => {
  const p = beispielMitAllenGewerken();
  setzeUnterschrift(p, 'K', null);
  assert.deepEqual(pruefHinweise(p), [APP_TEXTE.hinweisUnterschriftKunde]);
  setzeUnterschrift(p, 'K', UNTERSCHRIFT_PNG);
  setzeUnterschrift(p, 'E', null);
  assert.deepEqual(pruefHinweise(p), [APP_TEXTE.hinweisUnterschriftEvenoment]);
});

test('pruefHinweise: eine E-Mail aus Leerzeichen zählt als fehlend', () => {
  const p = beispielMitAllenGewerken();
  setzeFeld(p, 'k_mail', '   ');
  assert.deepEqual(pruefHinweise(p), [APP_TEXTE.hinweisKeineMail]);
});

test('pruefHinweise: «Abnahme ohne Mängel» trotz Mangel in der Checkliste oder Mängelliste', () => {
  const p = beispielMitAllenGewerken();
  setzeFeld(p, 'entscheid', 'ohne');
  assert.deepEqual(pruefHinweise(p), [APP_TEXTE.hinweisOhneMaengelWiderspruch]);

  const q = leeresProtokoll();
  setzeFeld(q, 'entscheid', 'ohne');
  setzeFeld(q, 'k_mail', 'a@example.com');
  setzeUnterschrift(q, 'K', UNTERSCHRIFT_PNG);
  setzeUnterschrift(q, 'E', UNTERSCHRIFT_PNG);
  belegeAlleGewerke(q);
  assert.deepEqual(pruefHinweise(q), []);
  setzeStatus(q, 'A01', 'warn');
  assert.ok(pruefHinweise(q).includes(APP_TEXTE.hinweisOhneMaengelWiderspruch));
});

test('pruefHinweise: Mängel ohne Priorität werden gezählt, ein leerer neuer Mangel nicht', () => {
  const p = beispielMitAllenGewerken();
  fuegeZeileHinzu(p, 'maengel'); // leer, zählt nicht
  assert.deepEqual(pruefHinweise(p), []);
  const m = fuegeZeileHinzu(p, 'maengel');
  setzeZeile(p, 'maengel', m.id, 'text', 'Griff lose');
  const m2 = fuegeZeileHinzu(p, 'maengel');
  setzeZeile(p, 'maengel', m2.id, 'ort', 'Theke');
  const h = pruefHinweise(p);
  assert.equal(h.length, 1);
  assert.equal(h[0], APP_TEXTE.hinweisPrioFehlt.replace('{n}', '2'));
});

test('pruefHinweise: mehr Mängel in der Checkliste als Einträge in der Mängelliste, mit Zahlen', () => {
  const p = beispielMitAllenGewerken(); // 2 Checklisten-Mängel, 3 Einträge
  for (const id of ['C01', 'C02', 'C03']) setzeStatus(p, id, 'warn');
  const h = pruefHinweise(p);
  assert.deepEqual(h, [APP_TEXTE.hinweisMaengelZuWenig.replace('{a}', '5').replace('{b}', '3')]);
});

test('pruefHinweise: eigene Positionen mit Status Mangel zählen als Checklisten-Mangel', () => {
  const q = leeresProtokoll();
  setzeFeld(q, 'entscheid', 'vorbehalt');
  setzeFeld(q, 'k_mail', 'a@example.com');
  setzeUnterschrift(q, 'K', UNTERSCHRIFT_PNG);
  setzeUnterschrift(q, 'E', UNTERSCHRIFT_PNG);
  q.extra.A = [{ id: 'x1', name: 'Eigene Position', v: 'warn' }];
  belegeAlleGewerke(q);
  assert.deepEqual(pruefHinweise(q), [APP_TEXTE.hinweisMaengelZuWenig.replace('{a}', '1').replace('{b}', '0')]);
});

test('pruefHinweise: für ein beim Abschliessen gespeichertes PDF entfällt der Hinweis zu den weggelassenen Gewerken', () => {
  const p = beispielProtokoll(); // F bis M ohne Auswahl
  assert.equal(pruefHinweise(p).length, 1);
  assert.deepEqual(pruefHinweise(p, { gewerke: false }), []);
  setzeUnterschrift(p, 'K', null);
  assert.deepEqual(pruefHinweise(p, { gewerke: false }), [APP_TEXTE.hinweisUnterschriftKunde], 'die übrigen Hinweise bleiben');
});

test('Texte der Hinweise und der PDF-Zeilen: keine Gedankenstriche, kein ß, Platzhalter vorhanden', () => {
  for (const [k, v] of Object.entries(APP_TEXTE)) {
    if (!k.startsWith('hinweis') && !k.startsWith('pdf')) continue;
    assert.ok(!/[–—·ß]/.test(v), k);
  }
  for (const k of ['hinweisGewerkeOhneAuswahl', 'pdfGewerkeNa', 'pdfGewerkeOhneAuswahl']) assert.equal(APP_TEXTE[k].split('{liste}').length, 2, `${k}: genau ein Platzhalter {liste}`);
  // feste Wortlaute, damit ein Tippfehler im Schema auffällt (die übrigen Tests bauen die Erwartung aus denselben Texten)
  assert.equal(APP_TEXTE.hinweisGewerkeOhneAuswahl.replace('{liste}', 'F, G'), 'Ohne Auswahl, im PDF weggelassen: F, G.');
  assert.equal(APP_TEXTE.pdfGewerkeNa.replace('{liste}', 'F Elektro'), 'Nicht Teil des Auftrags (n.A.): F Elektro');
  assert.equal(APP_TEXTE.pdfGewerkeOhneAuswahl.replace('{liste}', 'G Wasser / Küche / Catering'), 'Ohne Auswahl: G Wasser / Küche / Catering');
  assert.ok(APP_TEXTE.hinweisPrioFehlt.includes('{n}'));
  assert.ok(APP_TEXTE.hinweisMaengelZuWenig.includes('{a}') && APP_TEXTE.hinweisMaengelZuWenig.includes('{b}'));
});

// ---------- Fingerabdruck: erkennt, ob sich das Protokoll seit dem Erstellen des PDF geändert hat ----------

test('fingerabdruck: gleicher Inhalt, gleicher Wert, auch wenn nur updatedAt abweicht', async () => {
  const { fingerabdruck } = await import('../../js/versand.js');
  const p = beispielProtokoll();
  const q = structuredClone(p);
  q.updatedAt = '2030-01-01T00:00:00.000Z';
  assert.equal(fingerabdruck(p), fingerabdruck(q));
});

test('fingerabdruck: Feld, Status, Mangel, Nachbestellung und Unterschrift verändern ihn', async () => {
  const { fingerabdruck } = await import('../../js/versand.js');
  const basis = fingerabdruck(beispielProtokoll());
  const aenderungen = [
    (p) => setzeFeld(p, 'messe', 'Andere Messe'),
    (p) => setzeStatus(p, 'A01', 'warn'),
    (p) => setzeZeile(p, 'maengel', p.maengel[0].id, 'text', 'anderer Text'),
    (p) => setzeZeile(p, 'nachbest', p.nachbest[0].id, 'menge', '3'),
    (p) => setzeUnterschrift(p, 'K', null),
  ];
  for (const [i, aendere] of aenderungen.entries()) {
    const p = beispielProtokoll();
    aendere(p);
    assert.notEqual(fingerabdruck(p), basis, `Änderung ${i}`);
  }
});

// ---------- Korrekturrunde: Unterschrift und Mängel in den Prüfhinweisen ----------

test('pruefHinweise: unbrauchbares Unterschriftsbild zählt als fehlend', () => {
  const p = beispielMitAllenGewerken();
  p.sigK = { bild: 'data:image/png;base64,AAAAAAAAAAAAAAAA', zeit: p.sigK.zeit, zone: p.sigK.zone };
  assert.deepEqual(pruefHinweise(p), [APP_TEXTE.hinweisUnterschriftKunde]);
  p.sigK = { bild: 'data:,', zeit: p.sigK.zeit, zone: p.sigK.zone };
  assert.deepEqual(pruefHinweise(p), [APP_TEXTE.hinweisUnterschriftKunde]);
});

test('pruefHinweise: ein Mangel nur mit «erledigt» oder «Sichtvermerk» zählt als Eintrag', () => {
  const q = leeresProtokoll();
  setzeFeld(q, 'entscheid', 'ohne');
  setzeFeld(q, 'k_mail', 'a@example.com');
  setzeUnterschrift(q, 'K', UNTERSCHRIFT_PNG);
  setzeUnterschrift(q, 'E', UNTERSCHRIFT_PNG);
  const m = fuegeZeileHinzu(q, 'maengel');
  setzeZeile(q, 'maengel', m.id, 'visum', 'MB');
  const h = pruefHinweise(q);
  assert.ok(h.includes(APP_TEXTE.hinweisOhneMaengelWiderspruch), 'Widerspruch fehlt');
  assert.ok(h.includes(APP_TEXTE.hinweisPrioFehlt.replace('{n}', '1')), 'Priorität fehlt');
});

test('pruefHinweise: ein leerer Mangel löst keinen Widerspruch aus', () => {
  const q = leeresProtokoll();
  setzeFeld(q, 'entscheid', 'ohne');
  setzeFeld(q, 'k_mail', 'a@example.com');
  setzeUnterschrift(q, 'K', UNTERSCHRIFT_PNG);
  setzeUnterschrift(q, 'E', UNTERSCHRIFT_PNG);
  belegeAlleGewerke(q);
  fuegeZeileHinzu(q, 'maengel');
  assert.deepEqual(pruefHinweise(q), []);
});
