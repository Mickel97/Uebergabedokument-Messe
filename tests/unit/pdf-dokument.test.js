// PDF-Dokument (Phase 2, Task 2): Textaufbereitung und Aufbau der Dokumentbeschreibung für pdfmake, ohne Browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { beispielMitAllenGewerken, beispielProtokoll, extremProtokoll, fotoProtokoll, leeresProtokoll, UNTERSCHRIFT_PNG } from '../fixtures/beispiel.js';
import { FOTO_JPEGS, fotoBytes, fotoDatenUrl, fotoNummer } from '../fixtures/fotos.js';
import { ABSCHNITTE, APP_TEXTE, ENTSCHEIDE, FELDER, GEWERKE, PERSONEN_EVENOMENT, PRIORITAETEN, RECHTSTEXT, STATUS, TEXTE, UNTERLAGEN, personAnzeige } from '../../js/schema.js';
import { fuegeExtraHinzu, fuegeMangelHinzu, fuegeZeileHinzu, mangelHatInhalt, setzeAlle, setzeBemerkung, setzeExtra, setzeStatus, setzeZeile, zaehler } from '../../js/protokoll.js';
import { ersetzeUnbekannte, gross, normalisiere } from '../../js/pdf/text.js';
import { FARBE, FOTO, mm } from '../../js/pdf/masse.js';
import { buildDokument } from '../../js/pdf/dokument.js';
import { ladeFotos, zaehleSeiten } from '../../js/pdf/erzeuge.js';

const ASSETS = {
  briefbogen: 'data:image/jpeg;base64,AAAA',
  logo: 'data:image/png;base64,AAAA',
  qr: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 25 25"><path d="M0 0h1v1h-1z"/></svg>',
};
const ZEIT = new Date(2026, 11, 17, 10, 15, 0);
const bau = (protokoll, assets = ASSETS) => buildDokument({ protokoll, assets, zeit: ZEIT });

// Alle Texte eines Knotens sammeln (Strings, verschachtelte text-Arrays, stack, columns, table)
function texte(knoten, aus = []) {
  if (knoten == null) return aus;
  if (typeof knoten === 'string') aus.push(knoten);
  else if (Array.isArray(knoten)) knoten.forEach((k) => texte(k, aus));
  else if (typeof knoten === 'object') {
    for (const schluessel of ['text', 'stack', 'columns', 'content', 'ul', 'ol']) texte(knoten[schluessel], aus);
    if (knoten.table) texte(knoten.table.body, aus);
  }
  return aus;
}

// Text eines Knotens als eine Zeichenkette, Textläufe ohne Trenner aneinander
function fliesstext(knoten) {
  if (knoten == null) return '';
  if (typeof knoten === 'string') return knoten;
  if (Array.isArray(knoten)) return knoten.map(fliesstext).join('');
  if (typeof knoten === 'object' && 'text' in knoten) return fliesstext(knoten.text);
  return '';
}

// Alle Knoten (Objekte) des Baums, auch in Tabellen
function knoten(wurzel, aus = []) {
  if (wurzel == null || typeof wurzel !== 'object') return aus;
  if (Array.isArray(wurzel)) {
    wurzel.forEach((k) => knoten(k, aus));
    return aus;
  }
  aus.push(wurzel);
  for (const wert of Object.values(wurzel)) if (wert && typeof wert === 'object') knoten(wert, aus);
  return aus;
}

const mitId = (def, id) => knoten(def.content).find((k) => k.id === id);
const alleTexte = (def) => texte(def.content).join('\n');

// ---------- text.js ----------

test('normalisiere setzt zerlegte Umlaute zusammen, Tabulator wird Leerzeichen, Zeilenumbrüche bleiben', () => {
  assert.equal(normalisiere('u\u0308'), 'ü');
  assert.equal(normalisiere('a\tb'), 'a b');
  assert.equal(normalisiere('a\r\nb\rc\nd'), 'a\nb\nc\nd');
  assert.equal(normalisiere(undefined), '');
  assert.equal(normalisiere(null), '');
  assert.equal(normalisiere(42), '42');
});

test('ersetzeUnbekannte ersetzt nur Zeichen ausserhalb von Inter und lässt Zeilenumbrüche stehen', () => {
  assert.deepEqual(ersetzeUnbekannte('Привет\nŁukasz'), { text: '??????\nŁukasz', ersetzt: ['П', 'р', 'и', 'в', 'е', 'т'] });
  assert.deepEqual(ersetzeUnbekannte('a😀b😀'), { text: 'a?b?', ersetzt: ['😀'] });
  assert.deepEqual(ersetzeUnbekannte('Čolić «48 m²» 1\u2019250 €'), { text: 'Čolić «48 m²» 1\u2019250 €', ersetzt: [] });
});

test('gross setzt Versalien nach de-CH', () => {
  assert.equal(gross('Standübergabeprotokoll'), 'STANDÜBERGABEPROTOKOLL');
  assert.equal(gross('Standgrösse (m²)'), 'STANDGRÖSSE (M²)');
});

// ---------- dokument.js: Seite ----------

test('buildDokument: A4, Ränder des Briefbogens, Hintergrund auf jeder Seite', () => {
  const { definition } = bau(beispielProtokoll());
  assert.equal(definition.pageSize, 'A4');
  assert.deepEqual(definition.pageMargins, [mm(29.2), mm(24), mm(18), mm(34)]);
  for (const seite of [1, 2, 7]) {
    const hg = definition.background(seite, { width: mm(210), height: mm(297) });
    assert.equal(hg.image, 'briefbogen');
    assert.ok(Math.abs(hg.width - mm(210)) < 0.01 && Math.abs(hg.height - mm(297)) < 0.01);
  }
  assert.equal(definition.images.briefbogen, ASSETS.briefbogen);
});

test('buildDokument: Logo nur auf Seite 1, 33.1 mm unter der Oberkante, Titel 14 mm darunter', () => {
  const { definition } = bau(beispielProtokoll());
  const logo = definition.content[0];
  assert.equal(logo.image, 'logo');
  assert.ok(Math.abs(logo.width - mm(47.6)) < 0.01);
  assert.ok(Math.abs(definition.pageMargins[1] + logo.margin[1] - mm(33.1)) < 0.01);
  assert.equal(logo.absolutePosition, undefined);
  const titel = definition.content[1];
  assert.equal(fliesstext(titel), 'STANDÜBERGABEPROTOKOLL');
  assert.ok(Math.abs(titel.margin[1] - mm(14)) < 0.01);
  // Logo kommt sonst nirgends vor, auch nicht in Kopf- oder Fusszeile
  const logos = knoten(definition.content).filter((k) => k.image === 'logo');
  assert.equal(logos.length, 1);
  assert.equal(definition.header, undefined);
  assert.ok(!JSON.stringify(definition.footer(2, 5)).includes('"logo"'));
});

test('buildDokument: Fusszeile mit Adresse und Seitenzahl im Fluss, nur der QR-Code ist absolut gesetzt', () => {
  const { definition } = bau(beispielProtokoll());
  const fuss = definition.footer(2, 5);
  const alle = texte(fuss).join('\n');
  assert.match(alle, /Seite 2 von 5/);
  assert.match(alle, /Stückirain 10/);
  assert.match(alle, /info@evenoment\.ch/);
  for (const k of knoten(fuss)) {
    if (k.absolutePosition) assert.ok(k.svg && !('text' in k), `absolutePosition nur für den QR-Code: ${JSON.stringify(k).slice(0, 80)}`);
  }
  assert.ok(knoten(fuss).some((k) => k.svg === ASSETS.qr));
});

// ---------- dokument.js: Inhalt ----------

test('buildDokument: Titel, Untertitel, alle Abschnittstitel aus dem Schema in Versalien mit Nummer', () => {
  const { definition } = bau(beispielProtokoll());
  const alle = alleTexte(definition);
  assert.ok(alle.includes(TEXTE.untertitel));
  for (const a of ABSCHNITTE) {
    const kopf = mitId(definition, `abschnitt-${a.nr}`);
    assert.ok(kopf, `Abschnitt ${a.nr} fehlt`);
    assert.equal(fliesstext(kopf).replace(/\s+/g, ' ').trim(), `${a.nr} ${gross(a.titel)}`);
  }
  assert.ok(alle.includes(TEXTE.grundlage));
});

test('buildDokument: Rechtstext, Entscheide und alle 71 Positionen wortgleich aus dem Schema', () => {
  const { definition } = bau(beispielMitAllenGewerken());
  const alle = alleTexte(definition);
  for (const r of RECHTSTEXT) {
    assert.ok(alle.includes(r.text), `Rechtstext fehlt: ${r.text.slice(0, 40)}`);
    if (r.titel) assert.ok(alle.includes(r.titel), r.titel);
  }
  for (const e of ENTSCHEIDE) {
    assert.ok(alle.includes(e.text), e.titel);
    assert.ok(alle.includes(gross(e.titel)), e.titel);
  }
  const positionen = GEWERKE.flatMap((g) => g.positionen);
  assert.equal(positionen.length, 71);
  for (const pos of positionen) assert.ok(texte(definition.content).includes(pos.text), pos.text);
  for (const u of UNTERLAGEN) assert.ok(texte(definition.content).includes(u.text), u.text);
  for (const s of STATUS) assert.ok(alle.includes(s.beschreibung), s.beschreibung);
  for (const p of PRIORITAETEN) assert.ok(alle.includes(p.text), p.text);
});

test('buildDokument: Gewerke mit Kopfzeile, Zähler, gewählter Statusmarke; leere eigene Position fällt weg', () => {
  const p = beispielMitAllenGewerken();
  const { definition } = bau(p);
  for (const g of GEWERKE) {
    const block = mitId(definition, `gewerk-${g.code}`);
    assert.ok(block, `Gewerk ${g.code} fehlt`);
    const t = texte(block);
    assert.ok(t.includes(g.code) && t.includes(gross(g.titel)), g.code);
    assert.ok(t.includes(zaehler(p, g.code).text), `Zähler ${g.code}`);
  }
  // A: 9 feste Positionen und eine ausgefüllte eigene Position, dazu Kopfzeile und Bemerkung
  const tabelleA = knoten(mitId(definition, 'gewerk-A')).find((k) => k.table && k.id === 'gewerk-A-tabelle');
  assert.equal(tabelleA.table.body.length, 1 + 9 + 1 + 1);
  const tA = texte(mitId(definition, 'gewerk-A'));
  assert.ok(tA.includes('Stützen für Exponat'));
  assert.ok(tA.some((s) => s.includes('Rückwand links: Kratzer im Lack, siehe Mangel 1.')));
  // B ohne Bemerkung: keine Bemerkungszeile
  const tabelleB = knoten(mitId(definition, 'gewerk-B')).find((k) => k.id === 'gewerk-B-tabelle');
  assert.equal(tabelleB.table.body.length, 1 + 5);
  // Statusmarken: A01 i.O., A04 Mangel, C04 n.A., A07 ohne Status
  const zeile = (code, posId) => {
    const g = GEWERKE.find((x) => x.code === code);
    const i = g.positionen.findIndex((x) => x.id === posId);
    return knoten(mitId(definition, `gewerk-${code}`)).find((k) => k.id === `gewerk-${code}-tabelle`).table.body[1 + i];
  };
  assert.deepEqual(texte(zeile('A', 'A01')[1]), ['i.O.']);
  assert.deepEqual(texte(zeile('A', 'A04')[1]), ['Mangel']);
  assert.deepEqual(texte(zeile('C', 'C04')[1]), ['n.A.']);
  assert.deepEqual(texte(zeile('A', 'A07')[1]).filter((s) => s.trim()), []);
});

// ---------- Gewerke ohne Auswahl oder mit lauter n.A. ----------

const gewerkListe = (codes) => codes.map((c) => `${c} ${GEWERKE.find((g) => g.code === c).titel}`).join(', ');
const sammelzeilen = (definition) => {
  const block = mitId(definition, 'gewerke-weggelassen');
  return block ? block.stack.map((z) => z.text) : null;
};
const gedruckteGewerke = (definition) => GEWERKE.filter((g) => mitId(definition, `gewerk-${g.code}`)).map((g) => g.code);

test('buildDokument: Gewerke ohne Auswahl fallen weg, eine Zeile unter der Checkliste nennt sie', () => {
  const { definition } = bau(beispielProtokoll()); // A bis E mit Auswahl, F bis M ohne
  assert.deepEqual(gedruckteGewerke(definition), ['A', 'B', 'C', 'D', 'E']);
  assert.deepEqual(sammelzeilen(definition), [APP_TEXTE.pdfGewerkeOhneAuswahl.replace('{liste}', gewerkListe(['F', 'G', 'H', 'I', 'J', 'K', 'L', 'M']))]);
  const ganz = texte(definition.content); // ganze Texte, nicht Teilstrings: «Catering» steckt auch im Titel von G
  for (const g of GEWERKE.slice(5)) for (const pos of g.positionen) assert.ok(!ganz.includes(pos.text), `Position ${pos.id} steht im PDF`);
  // Die Zeile steht nach dem letzten gedruckten Gewerk und vor dem Abschnitt «Schlüssel»
  const nachSchluessel = definition.content.findIndex((k) => texte(k).includes(gross(ABSCHNITTE.find((a) => a.id === 'schluessel').titel)));
  const zeileIndex = definition.content.findIndex((k) => knoten(k).some((n) => n.id === 'gewerke-weggelassen'));
  assert.ok(zeileIndex >= 0 && nachSchluessel > zeileIndex, 'die Zeile steht nicht vor dem Abschnitt «Schlüssel»');
  const reihe = definition.content.map((k) => knoten(k).find((n) => typeof n.id === 'string' && (n.id.startsWith('gewerk-') || n.id === 'gewerke-weggelassen'))?.id).filter(Boolean);
  assert.equal(reihe.at(-1), 'gewerke-weggelassen');
  assert.ok(reihe.indexOf('gewerk-E') < reihe.indexOf('gewerke-weggelassen'));
});

test('buildDokument: die Zeilen mit festem Wortlaut (Kennbuchstabe, Titel, Komma)', () => {
  const p = beispielProtokoll();
  setzeAlle(p, 'F', 'na');
  assert.deepEqual(sammelzeilen(bau(p).definition), [
    'Nicht Teil des Auftrags (n.A.): F Elektro',
    'Ohne Auswahl: G Wasser / Küche / Catering, H Pflanzen und Dekoration, I Reinigung und Abfall, J Sicherheit und Brandschutz, K Drittleistungen / Subunternehmer, L Kundenmaterial, M Bestellungen beim Messeplatz / Veranstaltungsort',
  ]);
});

test('buildDokument: ein Gewerk mit lauter n.A. steht in einer eigenen Zeile «Nicht Teil des Auftrags»', () => {
  const p = beispielProtokoll();
  setzeAlle(p, 'F', 'na');
  const { definition } = bau(p);
  assert.deepEqual(gedruckteGewerke(definition), ['A', 'B', 'C', 'D', 'E']);
  assert.deepEqual(sammelzeilen(definition), [
    APP_TEXTE.pdfGewerkeNa.replace('{liste}', gewerkListe(['F'])),
    APP_TEXTE.pdfGewerkeOhneAuswahl.replace('{liste}', gewerkListe(['G', 'H', 'I', 'J', 'K', 'L', 'M'])),
  ]);
});

test('buildDokument: bearbeitete Gewerke bleiben (i.O., Mangel, Bemerkung, eigene Position, teils n.A. und teils offen)', () => {
  const p = beispielProtokoll();
  setzeStatus(p, 'F01', 'ok'); // eine Auswahl genügt
  setzeStatus(p, 'G01', 'warn');
  setzeBemerkung(p, 'H', 'Anschluss liegt bei der Messe.'); // nur eine Bemerkung
  setzeExtra(p, 'I', fuegeExtraHinzu(p, 'I').id, { name: 'Eigene Position' }); // eigene Position ohne Status
  setzeStatus(p, 'J01', 'na'); // teils n.A., Rest offen: bleibt, die offenen Positionen sollen sichtbar sein
  const { definition } = bau(p);
  assert.deepEqual(gedruckteGewerke(definition), ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']);
  assert.deepEqual(sammelzeilen(definition), [APP_TEXTE.pdfGewerkeOhneAuswahl.replace('{liste}', gewerkListe(['K', 'L', 'M']))]);
  assert.ok(texte(mitId(definition, 'gewerk-H')).includes('Anschluss liegt bei der Messe.'), 'die Bemerkung geht nicht verloren');
});

test('buildDokument: ein Mangel der Mängelliste hält sein Gewerk im PDF und aus der Sammelzeile', () => {
  const p = beispielProtokoll(); // F bis M ohne Auswahl
  fuegeMangelHinzu(p, { gewerk: 'F', ort: 'Halle 3', text: 'Steckdose defekt' });
  setzeAlle(p, 'G', 'na');
  fuegeMangelHinzu(p, { gewerk: 'G', text: 'Spülbecken undicht' });
  const { definition } = bau(p);
  assert.deepEqual(gedruckteGewerke(definition), ['A', 'B', 'C', 'D', 'E', 'F', 'G']);
  assert.deepEqual(sammelzeilen(definition), [APP_TEXTE.pdfGewerkeOhneAuswahl.replace('{liste}', gewerkListe(['H', 'I', 'J', 'K', 'L', 'M']))]);
  // Der Mangel steht in der Mängelliste mit seinem Gewerk, das Gewerk in der Checkliste mit allen Positionen
  assert.ok(texte(mitId(definition, 'gewerk-F')).includes(GEWERKE.find((g) => g.code === 'F').positionen[0].text));
  assert.ok(alleTexte(definition).includes('Steckdose defekt'));
});

test('buildDokument: sind alle Gewerke bearbeitet, gibt es keine Sammelzeile', () => {
  const { definition } = bau(beispielMitAllenGewerken());
  assert.deepEqual(gedruckteGewerke(definition), GEWERKE.map((g) => g.code));
  assert.equal(mitId(definition, 'gewerke-weggelassen'), undefined);
  assert.ok(!alleTexte(definition).includes(APP_TEXTE.pdfGewerkeOhneAuswahl.split('{')[0]));
});

test('buildDokument: ohne jede Auswahl bleibt die Checkliste mit Legende und den Zeilen, der Titel steht beim Inhalt', () => {
  const { definition } = bau(leeresProtokoll());
  assert.deepEqual(gedruckteGewerke(definition), []);
  assert.deepEqual(sammelzeilen(definition), [APP_TEXTE.pdfGewerkeOhneAuswahl.replace('{liste}', gewerkListe(GEWERKE.map((g) => g.code)))]);
  // Titel, Legende und Zeile bilden einen zusammenhängenden Block (kein Titel allein am Seitenende)
  const titel = gross(ABSCHNITTE.find((a) => a.id === 'checkliste').titel);
  const kopfBlock = definition.content.find((k) => k.unbreakable && texte(k).some((t) => t.includes(titel)));
  assert.ok(kopfBlock && knoten(kopfBlock).some((n) => n.id === 'gewerke-weggelassen'));
  assert.ok(texte(kopfBlock).includes(STATUS[0].beschreibung));
});

test('buildDokument: alle Gewerke n.A.: nur die Zeile «Nicht Teil des Auftrags»', () => {
  const p = leeresProtokoll();
  for (const g of GEWERKE) setzeAlle(p, g.code, 'na');
  const { definition } = bau(p);
  assert.deepEqual(gedruckteGewerke(definition), []);
  assert.deepEqual(sammelzeilen(definition), [APP_TEXTE.pdfGewerkeNa.replace('{liste}', gewerkListe(GEWERKE.map((g) => g.code)))]);
});

test('buildDokument: die leere Druckvorlage zeigt weiterhin alle Gewerke', () => {
  const { definition } = buildDokument({ protokoll: leeresProtokoll(), assets: ASSETS, zeit: ZEIT, vorlage: true });
  for (const g of GEWERKE) assert.ok(mitId(definition, `gewerk-${g.code}`), `Gewerk ${g.code} fehlt in der Vorlage`);
  assert.equal(mitId(definition, 'gewerke-weggelassen'), undefined);
});

test('buildDokument: Standdaten und Kontakte mit Eingaben, Datum formatiert, Namen mit Sonderzeichen', () => {
  const { definition, ersetzt } = bau(beispielProtokoll());
  const alle = alleTexte(definition);
  for (const soll of ['Probemesse 2027', 'BERNEXPO Bern', 'C 117', 'Muster AG, Bäckerei Müller & Söhne', 'P-2027-0042', '17.12.2026', '09:30', '12.01.2027', '16.01.2027',
    'Regula Brändli', 'kundin@example.com', 'Łukasz Čolić', 'Anna Probst', '+41 79 000 00 03']) {
    assert.ok(alle.includes(soll), `fehlt: ${soll}`);
  }
  assert.ok(!alle.includes('2026-12-17'), 'ISO-Datum darf nicht erscheinen');
  for (const k of ['messe', 'gelaende', 'halle', 'standnr', 'standname', 'groesse', 'standtyp', 'projekt', 'datum', 'zeit', 'messestart', 'abbau',
    'k_firma', 'k_name', 'k_funktion', 'k_tel', 'k_mail', 'e_pl', 'e_tel', 'e_notfall', 'e_bau', 'e_nachbest']) {
    assert.ok(alle.includes(gross(FELDER[k].label)), `Beschriftung fehlt: ${FELDER[k].label}`);
  }
  assert.deepEqual(ersetzt, []);
});

test('buildDokument: leere Felder bleiben als leere Felder stehen', () => {
  const { definition } = bau(leeresProtokoll());
  const alle = alleTexte(definition);
  for (const k of ['messe', 'halle', 'k_mail', 'e_notfall', 'einweisung_bem', 'vereinbarungen', 'sig_k_name']) assert.ok(alle.includes(gross(FELDER[k].label)), k);
});

test('buildDokument: Anwesende ohne leere Zeilen, Schlüssel nur mit Anzahl, Bemerkung oder eigener Bezeichnung', () => {
  const p = beispielProtokoll();
  p.anw.push({ id: 'leer', name: '', firma: '', funktion: '' });
  p.keys.push({ id: 'eigen', bez: 'Tresor', anz: '', bem: '' });
  const { definition } = bau(p);
  const anw = mitId(definition, 'anwesende');
  assert.equal(anw.table.body.length, 1 + 2);
  const schluessel = mitId(definition, 'schluessel');
  const bez = schluessel.table.body.slice(1).map((z) => fliesstext(z[0]));
  assert.deepEqual(bez, ['Reduit / Kabine', 'Vitrine', 'Tresor']);
  assert.ok(texte(schluessel).includes('beide im Reduit abgelegt'));
});

test('buildDokument: Einweisung mit neun Kästchen, Zeilenumbrüche der Bemerkung bleiben', () => {
  const { definition } = bau(beispielProtokoll());
  const block = mitId(definition, 'unterlagen');
  assert.equal(block.table.body.length, 9);
  const angehakt = block.table.body.map((z) => JSON.stringify(z[0]).includes('"type":"polyline"'));
  assert.deepEqual(angehakt, UNTERLAGEN.map((u) => ['U01', 'U02', 'U03', 'U05', 'U06'].includes(u.id)));
  assert.ok(texte(definition.content).includes('Licht und Medientechnik erklärt.\nSchlüssel für das Reduit übergeben.'));
});

test('buildDokument: Mängelkarten zusammenhaltend mit Gewerk als «Code Titel» und allen Feldern', () => {
  const { definition } = bau(beispielProtokoll());
  for (const n of [1, 2, 3]) {
    const karte = mitId(definition, `mangel-${n}`);
    assert.ok(karte, `Mangel ${n}`);
    assert.equal(karte.unbreakable, true);
  }
  const t2 = texte(mitId(definition, 'mangel-2'));
  for (const soll of ['B Grafik und Beschriftung', 'Logo Theke', 'Logo sitzt 2 cm zu tief.\nBitte neu ausrichten.', '1', 'vor Messebeginn', 'Subunternehmer EVENOMENT', '10.1.2027', 'MB']) {
    assert.ok(t2.includes(soll), `Mangel 2: ${soll}`);
  }
  assert.ok(texte(mitId(definition, 'mangel-1')).includes('A Messebau / Konstruktion'));
  assert.equal(mitId(definition, 'keine-maengel'), undefined);
});

test('buildDokument: Nachbestellungen ohne leere Zeilen', () => {
  const { definition } = bau(beispielProtokoll());
  const tab = mitId(definition, 'nachbestellungen');
  assert.equal(tab.table.body.length, 1 + 1);
  assert.ok(texte(tab).includes('2 zusätzliche Barhocker, Farbe Schwarz'));
  assert.equal(mitId(definition, 'keine-nachbestellungen'), undefined);
  assert.ok(alleTexte(definition).includes(TEXTE.hinweisNachbestellungen));
});

test('buildDokument: Abnahme markiert die gewählte Variante, zeigt den neuen Termin und die Vereinbarungen', () => {
  const { definition } = bau(beispielProtokoll());
  const gewaehlt = ENTSCHEIDE.map((e) => mitId(definition, `entscheid-${e.wert}`).gewaehlt);
  assert.deepEqual(gewaehlt, [false, false, true]);
  const z = texte(mitId(definition, 'entscheid-zurueckgestellt')).join('');
  assert.ok(z.includes(ENTSCHEIDE[2].terminLabel) && z.includes('8.1.2027 09:00'));
  assert.ok(texte(definition.content).includes('Nachbesserung der Rückwand bis 8.1.2027.\nPflanzen werden am Montag geliefert.'));
  const recht = mitId(definition, 'rechtstext');
  assert.equal(recht.table.body.length, 1);
  const absaetze = recht.table.body[0][0].stack;
  assert.equal(absaetze.length, RECHTSTEXT.length);
  RECHTSTEXT.forEach((r, i) => assert.equal(fliesstext(absaetze[i]), r.titel ? `${r.titel} ${r.text}` : r.text));
});

test('buildDokument: Unterschriften EVENOMENT links, Kunde rechts, je mit Bild', () => {
  const { definition } = bau(beispielProtokoll());
  const sig = mitId(definition, 'unterschriften');
  assert.equal(sig.columns.length, 2);
  assert.ok(texte(sig.columns[0]).includes(gross(TEXTE.sigEvenoment)));
  assert.ok(texte(sig.columns[1]).includes(gross(TEXTE.sigKunde)));
  assert.ok(texte(sig.columns[0]).includes('MAX BEISPIEL'));
  assert.ok(texte(sig.columns[1]).includes('REGULA BRÄNDLI'));
  assert.ok(JSON.stringify(sig.columns[0]).includes('"image":"sigE"'));
  assert.ok(JSON.stringify(sig.columns[1]).includes('"image":"sigK"'));
  assert.equal(definition.images.sigE, UNTERSCHRIFT_PNG);
  assert.equal(definition.images.sigK, UNTERSCHRIFT_PNG);
});

test('buildDokument: nur eine Unterschrift ergibt ein leeres Feld für die andere', () => {
  const p = beispielProtokoll();
  p.sigK = null;
  const { definition } = bau(p);
  const sig = mitId(definition, 'unterschriften');
  assert.ok(!JSON.stringify(sig.columns[1]).includes('"image"'));
  assert.ok(JSON.stringify(sig.columns[0]).includes('"image":"sigE"'));
  assert.equal(definition.images.sigK, undefined);
});

test('buildDokument: Unterschriften aus assets haben Vorrang, ungültige Bilder werden nicht eingebettet', () => {
  const p = beispielProtokoll();
  p.sigE = { bild: 'javascript:alert(1)', zeit: '', zone: '' };
  const anderes = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';
  const { definition } = bau(p, { ...ASSETS, unterschriften: { K: anderes } });
  assert.equal(definition.images.sigK, anderes);
  assert.equal(definition.images.sigE, undefined);
});

// ---------- Entwurfs- und Sperrvermerk (Phase 4, Task 2) ----------

const SPERR_LABEL = gross(APP_TEXTE.sperrLabel);
const zwei = (n) => String(n).padStart(2, '0');
// Erwartung aus derselben Date-Rechnung wie im Code: lokale Zeit des Geräts
const sperrSatz = (iso) => {
  const d = new Date(iso);
  return APP_TEXTE.sperrvermerk
    .replace('{datum}', `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}.${d.getFullYear()}`)
    .replace('{zeit}', `${zwei(d.getHours())}:${zwei(d.getMinutes())}`);
};
const SATZ_OHNE_DATUM = APP_TEXTE.sperrvermerk.replace(' am {datum} um {zeit}', '');
const abgeschlossen = (lockedAt) => {
  const p = beispielProtokoll();
  p.status = 'abgeschlossen';
  if (lockedAt !== undefined) p.lockedAt = lockedAt;
  return p;
};
const vermerkText = (def, id) => texte(mitId(def, id)).join('\n');

test('buildDokument: Entwurf zeigt den Entwurfsvermerk mit Stand und keinen Sperrvermerk', () => {
  const p = beispielProtokoll();
  assert.equal(p.status, 'entwurf');
  const { definition } = bau(p);
  const text = vermerkText(definition, 'entwurf');
  assert.ok(text.includes(gross(APP_TEXTE.entwurfHinweis)));
  assert.ok(text.includes('Stand 17.12.2026, 10:15 Uhr'));
  assert.equal(mitId(definition, 'sperrvermerk'), undefined);
  assert.ok(!alleTexte(definition).includes(SPERR_LABEL));
});

test('buildDokument: abgeschlossen zeigt den Sperrvermerk mit Datum und Uhrzeit in lokaler Zeit, keinen Entwurfsvermerk', () => {
  const iso = new Date(2026, 11, 17, 11, 8, 42).toISOString();
  const { definition } = bau(abgeschlossen(iso));
  assert.equal(mitId(definition, 'entwurf'), undefined);
  assert.ok(!alleTexte(definition).includes(gross(APP_TEXTE.entwurfHinweis)));
  const vermerk = mitId(definition, 'sperrvermerk');
  assert.ok(vermerk);
  const text = vermerkText(definition, 'sperrvermerk');
  assert.ok(text.includes(SPERR_LABEL));
  assert.equal(sperrSatz(iso), 'Dieses Protokoll wurde am 17.12.2026 um 11:08 abgeschlossen und ist schreibgeschützt. Drucken und Versenden sind weiterhin möglich.');
  assert.ok(text.includes(sperrSatz(iso)), text);
  assert.ok(!text.includes('{'), 'keine Platzhalter übrig');
  // Gestaltung wie der Entwurfsvermerk: beige Box, Label in Reem Kufi, gleicher Abstand zum Untertitel
  const zelle = vermerk.table.body[0][0];
  assert.equal(zelle.fillColor, FARBE.beige);
  assert.equal(zelle.stack[0].font, 'ReemKufi');
  assert.equal(zelle.stack[0].text, SPERR_LABEL);
  const entwurf = mitId(bau(beispielProtokoll()).definition, 'entwurf');
  assert.deepEqual(vermerk.margin, entwurf.margin);
  assert.equal(vermerk.unbreakable, true);
  // steht an derselben Stelle wie der Entwurfsvermerk: direkt nach dem Untertitel
  assert.equal(definition.content[3], vermerk);
});

test('buildDokument: Sperrvermerk mit beliebigem lockedAt folgt derselben Date-Rechnung (jede Zeitzone)', () => {
  for (const iso of ['2026-12-17T11:08:00.000Z', '2027-03-01T23:59:59.999Z', '2026-06-30T00:00:00.000Z']) {
    assert.ok(vermerkText(bau(abgeschlossen(iso)).definition, 'sperrvermerk').includes(sperrSatz(iso)), iso);
  }
});

test('buildDokument: Sperrvermerk in Ortszeit Zürich, Winter und Sommer, auch wenn der Test in UTC läuft', () => {
  const alt = process.env.TZ;
  process.env.TZ = 'Europe/Zurich';
  try {
    const text = (iso) => vermerkText(bau(abgeschlossen(iso)).definition, 'sperrvermerk');
    assert.ok(text('2026-12-17T10:08:00.000Z').includes('am 17.12.2026 um 11:08 abgeschlossen'));
    assert.ok(text('2026-07-17T10:08:00.000Z').includes('am 17.07.2026 um 12:08 abgeschlossen'));
    assert.ok(text('2026-12-31T23:30:00.000Z').includes('am 01.01.2027 um 00:30 abgeschlossen'));
  } finally {
    if (alt === undefined) delete process.env.TZ;
    else process.env.TZ = alt;
  }
});

test('buildDokument: Sperrvermerk kurz nach Mitternacht lokal ergibt den neuen Tag und 00:03', () => {
  const iso = new Date(2026, 11, 18, 0, 3, 10).toISOString();
  const text = vermerkText(bau(abgeschlossen(iso)).definition, 'sperrvermerk');
  assert.ok(text.includes('am 18.12.2026 um 00:03 abgeschlossen'), text);
});

test('buildDokument: abgeschlossen ohne gültiges lockedAt zeigt den Vermerk ohne Datum', () => {
  assert.equal(SATZ_OHNE_DATUM, 'Dieses Protokoll wurde abgeschlossen und ist schreibgeschützt. Drucken und Versenden sind weiterhin möglich.');
  for (const lockedAt of [undefined, null, '', 'kein Datum', '2026-13-45T99:99', 12345, {}]) {
    const { definition } = bau(abgeschlossen(lockedAt));
    const text = vermerkText(definition, 'sperrvermerk');
    assert.ok(text.includes(SPERR_LABEL), String(lockedAt));
    assert.ok(text.includes(SATZ_OHNE_DATUM), `${String(lockedAt)}: ${text}`);
    assert.ok(!/\bam\b|\bum\b|NaN|undefined|\{/.test(text), `${String(lockedAt)}: ${text}`);
    assert.equal(mitId(definition, 'entwurf'), undefined);
  }
});

test('buildDokument: Sperrvermerk hängt nicht vom Parameter zeit ab', () => {
  const iso = new Date(2026, 11, 17, 11, 8).toISOString();
  const p = abgeschlossen(iso);
  const a = buildDokument({ protokoll: p, assets: ASSETS, zeit: new Date(2026, 11, 17, 10, 15) }).definition;
  const b = buildDokument({ protokoll: p, assets: ASSETS, zeit: new Date(2027, 4, 2, 23, 59) }).definition;
  assert.ok(mitId(a, 'sperrvermerk'));
  const ohneLayout = (k) => ({ ...k, layout: undefined });
  assert.deepEqual(ohneLayout(mitId(a, 'sperrvermerk')), ohneLayout(mitId(b, 'sperrvermerk')));
  assert.equal(vermerkText(a, 'sperrvermerk'), vermerkText(b, 'sperrvermerk'));
  assert.ok(!vermerkText(a, 'sperrvermerk').includes('10:15'));
});

test('buildDokument: unbekannter oder fehlender Status zeigt den Entwurfsvermerk', () => {
  for (const status of ['x', undefined, null, '']) {
    const p = beispielProtokoll();
    p.status = status;
    p.lockedAt = new Date(2026, 11, 17, 11, 8).toISOString();
    const { definition } = bau(p);
    assert.ok(mitId(definition, 'entwurf'), String(status));
    assert.equal(mitId(definition, 'sperrvermerk'), undefined, String(status));
  }
});

test('buildDokument: leeres Protokoll ergibt ein vollständiges Dokument ohne Mängel und Nachbestellungen', () => {
  const { definition, ersetzt } = bau(leeresProtokoll());
  for (const a of ABSCHNITTE) assert.ok(mitId(definition, `abschnitt-${a.nr}`), a.nr);
  assert.ok(mitId(definition, 'keine-maengel'));
  assert.ok(mitId(definition, 'keine-nachbestellungen'));
  assert.equal(mitId(definition, 'mangel-1'), undefined);
  assert.equal(mitId(definition, 'nachbestellungen'), undefined);
  assert.deepEqual(ENTSCHEIDE.map((e) => mitId(definition, `entscheid-${e.wert}`).gewaehlt), [false, false, false]);
  assert.deepEqual(Object.keys(definition.images).sort(), ['briefbogen', 'logo']);
  assert.deepEqual(ersetzt, []);
  assert.doesNotThrow(() => JSON.stringify(definition.content));
});

test('buildDokument: Extremprotokoll meldet Zeichen ausserhalb der Schrift, der Rest bleibt erhalten', () => {
  const p = extremProtokoll();
  const { definition, ersetzt } = bau(p);
  for (const z of ['П', 'р', 'и', 'в', 'е', 'т', '😀']) assert.ok(ersetzt.includes(z), z);
  assert.equal(new Set(ersetzt).size, ersetzt.length, 'jedes Zeichen nur einmal');
  const alle = alleTexte(definition);
  assert.ok(alle.includes(`?????? Łukasz Šimić ? ${'W'.repeat(80)}`));
  assert.ok(alle.includes('M'.repeat(120)));
  assert.ok(alle.includes('Zeile 30 mit längerem Text zur Vereinbarung.'));
  for (let n = 1; n <= 23; n++) assert.ok(mitId(definition, `mangel-${n}`), `Mangel ${n}`);
  for (const code of 'ABCDEFGHIJKLM') assert.ok(alle.includes(`Eigene Position ${code}3 ${'x'.repeat(40)}`), code);
});

test('buildDokument: zerlegte Umlaute in Eingaben werden zusammengesetzt und nicht ersetzt', () => {
  const p = beispielProtokoll();
  p.fields.k_name = 'Regula Bra\u0308ndli';
  p.maengel[0].text = 'Ru\u0308ckwand\tlinks';
  const { definition, ersetzt } = bau(p);
  assert.deepEqual(ersetzt, []);
  const t = texte(definition.content);
  assert.ok(t.includes('Regula Brändli'));
  assert.ok(t.includes('Rückwand links'));
});

test('buildDokument ist rein: das Protokoll bleibt unverändert', () => {
  const p = extremProtokoll();
  const vorher = JSON.stringify(p);
  bau(p);
  assert.equal(JSON.stringify(p), vorher);
});

test('zaehleSeiten zählt Seitenobjekte, nicht den Seitenbaum', () => {
  const pdf = new TextEncoder().encode('<< /Type /Pages /Count 2 >> << /Type /Page /Parent 1 0 R >> <</Type/Page>> << /Type /PageLabel >>');
  assert.equal(zaehleSeiten(pdf), 2);
});

test('buildDokument: leere Mängel fallen weg, die gedruckten werden fortlaufend nummeriert', () => {
  const p = beispielProtokoll();
  const leer1 = fuegeZeileHinzu(p, 'maengel');
  p.maengel.splice(1, 0, p.maengel.pop()); // leerer Mangel mitten in der Liste
  void leer1;
  const { definition } = bau(p);
  assert.ok(mitId(definition, 'mangel-3'), 'drei gefüllte Mängel');
  assert.equal(mitId(definition, 'mangel-4'), undefined, 'leerer Mangel wird nicht gedruckt');
  assert.ok(texte(mitId(definition, 'mangel-2')).includes('Logo Theke'), 'Nummerierung ohne Lücke');
});

test('buildDokument: nur leere Mängel ergeben «Keine Mängel erfasst»', () => {
  const p = leeresProtokoll();
  fuegeZeileHinzu(p, 'maengel');
  const { definition } = bau(p);
  assert.ok(mitId(definition, 'keine-maengel'));
  assert.equal(mitId(definition, 'mangel-1'), undefined);
});

test('buildDokument: ein Mangel nur mit «erledigt am» oder anderem Verantwortlichen wird gedruckt', () => {
  const p = leeresProtokoll();
  const a = fuegeZeileHinzu(p, 'maengel');
  setzeZeile(p, 'maengel', a.id, 'erledigt', '12.1.2027');
  const b = fuegeZeileHinzu(p, 'maengel');
  setzeZeile(p, 'maengel', b.id, 'verantw', 'Messeplatz');
  const { definition } = bau(p);
  assert.ok(mitId(definition, 'mangel-1') && mitId(definition, 'mangel-2'));
});

test('buildDokument: unbrauchbare Unterschrift bricht nicht ab, das Feld bleibt leer', () => {
  for (const bild of ['data:image/png;base64,AAAAAAAAAAAAAAAA', 'data:,', 'data:image/jpeg;base64,iVBORw0KGgoAAAAN']) {
    const p = beispielProtokoll();
    p.sigK = { bild, zeit: '', zone: '' };
    let ergebnis;
    assert.doesNotThrow(() => { ergebnis = bau(p); }, bild);
    assert.equal(ergebnis.definition.images.sigK, undefined, bild);
    assert.equal(ergebnis.definition.images.sigE, UNTERSCHRIFT_PNG);
  }
});

// ---------- Fotos (Phase 3, Task 3) ----------

const FOTO_FEHLT = APP_TEXTE.fotoFehlt;
// assets.fotos für alle Fotos eines Protokolls (oder nur für die angegebenen IDs)
const fotoAssets = (p, nur) => Object.fromEntries(p.maengel.flatMap((m) => m.fotos ?? [])
  .filter((f) => !nur || nur.includes(f.id)).map((f) => [f.id, fotoDatenUrl(fotoNummer(f.id))]));
const mitFotos = (p, fotos = fotoAssets(p)) => bau(p, { ...ASSETS, fotos });
const fotoZeilen = (def, nr) => knoten(mitId(def, `mangel-${nr}`)).filter((k) => typeof k.id === 'string' && k.id.startsWith(`mangel-${nr}-fotos-`));
const fotoBilder = (def) => Object.keys(def.images).filter((k) => k.startsWith('foto:'));

test('Fotos: 0, 1, 3, 4 und 10 Fotos stehen in Zeilen zu höchstens 3 mit gleicher Zellenbreite', () => {
  const anzahlen = [0, 1, 3, 4, 10];
  const p = fotoProtokoll(anzahlen);
  const { definition } = mitFotos(p);
  anzahlen.forEach((anzahl, i) => {
    const zeilen = fotoZeilen(definition, i + 1);
    assert.equal(zeilen.length, Math.ceil(anzahl / 3), `Mangel ${i + 1}: Zeilen`);
    assert.deepEqual(zeilen.map((z) => z.columns.length), Array.from({ length: Math.ceil(anzahl / 3) }, (_, z) => Math.min(3, anzahl - 3 * z)));
    for (const z of zeilen) {
      assert.equal(z.unbreakable, true, 'Fotozeile bleibt zusammen');
      assert.equal(z.columnGap, FOTO.abstand);
      const breiten = z.columns.map((c) => c.width);
      assert.ok(breiten.every((b) => typeof b === 'number' && Math.abs(b - breiten[0]) < 1e-9), 'gleiche Zellenbreite');
    }
  });
  // Zellenbreite für alle Mängel gleich, drei Zellen mit Abständen passen genau in die Karte
  const alle = anzahlen.flatMap((_, i) => fotoZeilen(definition, i + 1)).flatMap((z) => z.columns.map((c) => c.width));
  assert.ok(alle.every((b) => Math.abs(b - alle[0]) < 1e-9));
  const innen = mitId(definition, 'mangel-2').table.widths[0];
  assert.ok(3 * alle[0] + 2 * FOTO.abstand <= innen + 1e-6, `${3 * alle[0] + 2 * FOTO.abstand} > ${innen}`);
  assert.ok(3 * alle[0] + 2 * FOTO.abstand > innen - 1, 'Zellen nutzen die Breite');
  assert.equal(fotoBilder(definition).length, 18);
});

test('Fotos: jedes Bild einmal in definition.images unter seiner Foto-ID, eingepasst und nie verzerrt', () => {
  const p = fotoProtokoll([4, 2]);
  const fotos = fotoAssets(p);
  const { definition } = mitFotos(p, fotos);
  assert.deepEqual(fotoBilder(definition).sort(), Object.keys(fotos).map((id) => `foto:${id}`).sort());
  for (const [id, url] of Object.entries(fotos)) assert.equal(definition.images[`foto:${id}`], url);
  const bilder = knoten(definition.content).filter((k) => typeof k.image === 'string' && k.image.startsWith('foto:'));
  assert.equal(bilder.length, 6, 'jedes Foto genau einmal im Inhalt');
  for (const b of bilder) {
    assert.ok(Array.isArray(b.fit) && b.fit.length === 2, 'fit');
    assert.equal(b.width, undefined, 'keine feste Breite (sonst verzerrt)');
    assert.equal(b.height, undefined, 'keine feste Höhe (sonst verzerrt)');
    assert.ok(b.fit[1] <= FOTO.maxHoehe + 1e-9 && FOTO.maxHoehe <= mm(55) + 1e-9, 'höchstens 55 mm hoch');
  }
  // Querformat: volle Zellenbreite, Hochformat: begrenzt durch die Höhe
  const zelle = fotoZeilen(definition, 1)[0].columns[0].width;
  assert.ok(bilder.every((b) => Math.abs(b.fit[0] - zelle) < 1e-9));
});

test('Fotos: Bildunterschriften stehen klein und grau unter dem Bild, leere fallen weg', () => {
  const p = fotoProtokoll([3]);
  p.maengel[0].fotos[1].bildtext = '';
  p.maengel[0].fotos[2].bildtext = 'Sehr lange Bildunterschrift '.repeat(8) + 'X'.repeat(70);
  const { definition } = mitFotos(p);
  const zelle = fotoZeilen(definition, 1)[0].columns;
  const t0 = texte(zelle[0]);
  assert.ok(t0.includes('Bildtext 1'));
  const unterschrift = knoten(zelle[0]).find((k) => k.text === 'Bildtext 1');
  assert.equal(unterschrift.fontSize, FOTO.bildtext);
  assert.equal(FOTO.bildtext, 7.5);
  assert.equal(unterschrift.color, FARBE.grau);
  const stapel = zelle[0].stack;
  assert.ok(stapel.findIndex((k) => k.image) < stapel.findIndex((k) => k === unterschrift), 'unter dem Bild');
  assert.deepEqual(texte(zelle[1]).filter((s) => s.trim()), [], 'leere Bildunterschrift erscheint nicht');
  assert.ok(texte(zelle[2]).some((s) => s.includes('X'.repeat(70))), 'lange Bildunterschrift vollständig');
});

test('Fotos: fehlendes oder unbrauchbares Bild ergibt den Platzhalter, das PDF bricht nicht ab', () => {
  const p = fotoProtokoll([3]);
  const fotos = fotoAssets(p, ['foto-1']);
  fotos['foto-3'] = 'data:image/jpeg;base64,iVBORw0KGgoAAAANSUhEUgAA'; // PNG-Bytes als JPEG ausgegeben
  const { definition } = mitFotos(p, fotos);
  assert.deepEqual(fotoBilder(definition), ['foto:foto-1']);
  const zellen = fotoZeilen(definition, 1)[0].columns;
  assert.ok(!texte(zellen[0]).includes(FOTO_FEHLT));
  for (const z of [zellen[1], zellen[2]]) {
    assert.ok(texte(z).includes(FOTO_FEHLT), 'Platzhalter');
    assert.ok(!knoten(z).some((k) => k.image), 'kein Bild');
  }
  assert.ok(texte(zellen[1]).includes('Bildtext 2'), 'Bildunterschrift bleibt');
  // ohne assets.fotos: nur Platzhalter
  const ohne = bau(p).definition;
  assert.deepEqual(fotoBilder(ohne), []);
  assert.equal(texte(mitId(ohne, 'mangel-1')).filter((s) => s === FOTO_FEHLT).length, 3);
});

test('Fotos: ein Mangel nur mit einem Foto wird gedruckt, ohne Foto nicht', () => {
  const p = leeresProtokoll();
  const a = fuegeZeileHinzu(p, 'maengel');
  const b = fuegeZeileHinzu(p, 'maengel');
  a.fotos = [{ id: 'foto-1', bytes: fotoBytes(1).length, breite: 800, hoehe: 600, bildtext: '' }];
  b.fotos = [];
  assert.equal(mangelHatInhalt(a), true);
  assert.equal(mangelHatInhalt(b), false);
  assert.equal(mangelHatInhalt({ ...b, fotos: undefined }), false);
  const { definition } = mitFotos(p);
  assert.ok(mitId(definition, 'mangel-1'));
  assert.equal(mitId(definition, 'mangel-2'), undefined);
  assert.equal(mitId(definition, 'keine-maengel'), undefined);
  assert.deepEqual(fotoBilder(definition), ['foto:foto-1']);
});

test('Fotos: Mängelkarte ohne Fotos bleibt zusammen, mit Fotos darf sie über die Seite laufen (sonst halbleere Seiten)', () => {
  const { definition } = mitFotos(fotoProtokoll([0, 1, 3, 4]));
  assert.equal(mitId(definition, 'mangel-1').unbreakable, true);
  assert.equal(mitId(definition, 'mangel-2').unbreakable, false);
  assert.equal(mitId(definition, 'mangel-3').unbreakable, false);
  assert.equal(mitId(definition, 'mangel-4').unbreakable, false);
});

test('Fotos: Das Label über den Fotos trägt die Mangelnummer, damit sie nach einem Seitenumbruch zum Mangel gehören', () => {
  const { definition } = mitFotos(fotoProtokoll([0, 2, 4]));
  const t2 = texte(mitId(definition, 'mangel-2'));
  const t3 = texte(mitId(definition, 'mangel-3'));
  assert.ok(t2.some((x) => /MANGEL 2 FOTOS/.test(x)), 'Mangel 2');
  assert.ok(t3.some((x) => /MANGEL 3 FOTOS/.test(x)), 'Mangel 3');
});

test('Fotos: Zeichen ausserhalb der Schrift in Bildunterschriften werden gemeldet, Eingaben bleiben unverändert', () => {
  const p = fotoProtokoll([1]);
  p.maengel[0].fotos[0].bildtext = 'Riss 😀 links';
  const fotos = fotoAssets(p);
  const vorher = JSON.stringify(p);
  const vorherFotos = JSON.stringify(fotos);
  const { definition, ersetzt } = mitFotos(p, fotos);
  assert.deepEqual(ersetzt, ['😀']);
  assert.ok(texte(mitId(definition, 'mangel-1')).includes('Riss ? links'));
  assert.equal(JSON.stringify(p), vorher);
  assert.equal(JSON.stringify(fotos), vorherFotos);
});

test('Fotos: Mängel ohne Feld «fotos» (alte Datensätze) und gleiche Foto-ID zweimal brechen nicht ab', () => {
  const p = beispielProtokoll();
  for (const m of p.maengel) delete m.fotos;
  assert.doesNotThrow(() => bau(p));
  const q = fotoProtokoll([1]);
  q.maengel[1].fotos = [{ ...q.maengel[0].fotos[0] }];
  const { definition } = mitFotos(q);
  assert.deepEqual(fotoBilder(definition), ['foto:foto-1']);
});

// ---------- erzeuge.js: Fotos laden ----------

test('ladeFotos lädt jedes Foto der gedruckten Mängel einmal und liefert JPEG-Daten-URLs', async () => {
  const p = fotoProtokoll([2, 1]);
  p.maengel[1].fotos.push({ ...p.maengel[0].fotos[0] }); // gleiche ID zweimal
  const leer = fuegeZeileHinzu(p, 'maengel');
  leer.fotos = []; // leerer Mangel ohne Fotos
  const aufrufe = [];
  const { fotos, fehlend } = await ladeFotos(p, async (id) => {
    aufrufe.push(id);
    const n = fotoNummer(id);
    return n === 2 ? fotoBytes(n).buffer : fotoBytes(n); // ArrayBuffer und Uint8Array
  });
  assert.deepEqual(aufrufe.sort(), ['foto-1', 'foto-2', 'foto-3']);
  assert.deepEqual(fehlend, []);
  for (const id of ['foto-1', 'foto-2', 'foto-3']) assert.equal(fotos[id], fotoDatenUrl(fotoNummer(id)));
});

test('ladeFotos: fehlendes, fehlerhaftes oder fremdes Bild wird als fehlend gemeldet, ohne Rückruf keine Fotos', async () => {
  const p = fotoProtokoll([4]);
  const { fotos, fehlend } = await ladeFotos(p, async (id) => {
    if (id === 'foto-1') return null;
    if (id === 'foto-2') throw new Error('Speicher nicht lesbar');
    if (id === 'foto-3') return new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3]);
    return fotoBytes(4);
  });
  assert.deepEqual(Object.keys(fotos), ['foto-4']);
  assert.deepEqual(fehlend.sort(), ['foto-1', 'foto-2', 'foto-3']);
  assert.deepEqual(await ladeFotos(p, undefined), { fotos: {}, fehlend: [] });
  assert.equal(FOTO_JPEGS.length, 3);
});

test('Fotos: Platzhalter hat die Grösse des eingepassten Fotos', () => {
  const p = fotoProtokoll([3]);
  const { definition } = bau(p); // ohne Bilder: drei Platzhalter
  const [quer, hoch, quadrat] = fotoZeilen(definition, 1)[0].columns;
  const zelle = quer.width;
  const rahmen = (spalte) => knoten(spalte).find((k) => k.table && k.table.heights);
  const masse = (spalte) => ({ b: rahmen(spalte).table.widths[0] + 2 * 0.75, h: rahmen(spalte).table.heights[0] + 2 * 0.75 });
  assert.ok(Math.abs(masse(quer).b - zelle) < 1e-6 && Math.abs(masse(quer).h - zelle * 0.75) < 1e-6, 'Querformat 4:3 volle Breite');
  assert.ok(Math.abs(masse(hoch).h - FOTO.maxHoehe) < 1e-6 && Math.abs(masse(hoch).b - FOTO.maxHoehe * 0.75) < 1e-6, 'Hochformat durch die Höhe begrenzt');
  assert.ok(Math.abs(masse(quadrat).b - zelle) < 1e-6 && Math.abs(masse(quadrat).h - zelle) < 1e-6, 'Quadrat');
});

test('Verantwortlich mit Mobilnummer: Name und Nummer stehen im PDF, die Nummer bricht nie mitten durch', () => {
  const p = leeresProtokoll();
  for (const person of PERSONEN_EVENOMENT) {
    const m = fuegeZeileHinzu(p, 'maengel');
    setzeZeile(p, 'maengel', m.id, 'text', 'Test');
    setzeZeile(p, 'maengel', m.id, 'verantw', personAnzeige(person));
  }
  const { definition } = bau(p);
  const alle = texte(definition.content).join('\n');
  for (const person of PERSONEN_EVENOMENT) {
    assert.ok(alle.includes(person.name), person.name);
    if (!person.mobil) {
      assert.ok(!/079/.test(alle.slice(alle.indexOf(person.name), alle.indexOf(person.name) + person.name.length + 20)), `${person.name}: Nummer erfunden`);
      continue;
    }
    // feste Leerzeichen innerhalb der Nummer, gewöhnliches Leerzeichen nach dem Komma
    assert.ok(alle.includes(`${person.name}, ${person.mobil.replace(/ /g, '\u00A0')}`), person.mobil);
    assert.ok(!alle.includes(person.mobil), `${person.mobil} mit gewöhnlichen Leerzeichen (Umbruch möglich)`);
  }
});

test('nummernZusammen: nur Mobilnummern im Muster 079 333 21 16, anderer Text bleibt', async () => {
  const { nummernZusammen } = await import('../../js/pdf/text.js');
  assert.equal(nummernZusammen('Michael Leu, 079 333 21 16'), 'Michael Leu, 079\u00A0333\u00A021\u00A016');
  assert.equal(nummernZusammen('Kunde'), 'Kunde');
  assert.equal(nummernZusammen('Halle 5 Stand 12'), 'Halle 5 Stand 12');
  assert.equal(nummernZusammen(''), '');
});
