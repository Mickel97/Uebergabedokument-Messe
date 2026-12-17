// PDF-Dokument (Phase 2, Task 2): Textaufbereitung und Aufbau der Dokumentbeschreibung für pdfmake, ohne Browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { beispielProtokoll, extremProtokoll, leeresProtokoll, UNTERSCHRIFT_PNG } from '../fixtures/beispiel.js';
import { ABSCHNITTE, ENTSCHEIDE, FELDER, GEWERKE, PRIORITAETEN, RECHTSTEXT, STATUS, TEXTE, UNTERLAGEN } from '../../js/schema.js';
import { fuegeZeileHinzu, setzeZeile, zaehler } from '../../js/protokoll.js';
import { ersetzeUnbekannte, gross, normalisiere } from '../../js/pdf/text.js';
import { mm } from '../../js/pdf/masse.js';
import { buildDokument } from '../../js/pdf/dokument.js';
import { zaehleSeiten } from '../../js/pdf/erzeuge.js';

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
  const { definition } = bau(beispielProtokoll());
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
  const p = beispielProtokoll();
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

test('buildDokument: Entwurfshinweis nur bei Status «entwurf»', () => {
  const p = beispielProtokoll();
  assert.equal(p.status, 'entwurf');
  assert.ok(mitId(bau(p).definition, 'entwurf'));
  p.status = 'abgeschlossen';
  assert.equal(mitId(bau(p).definition, 'entwurf'), undefined);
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
