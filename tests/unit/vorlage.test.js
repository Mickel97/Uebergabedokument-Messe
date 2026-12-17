// Leere Druckvorlage (Phase 5, Task 1): buildDokument({ vorlage: true }) aus derselben Quelle wie das ausgefüllte PDF.
// Alle Texte wortgleich aus js/schema.js, nichts, was nur ins ausgefüllte PDF gehört, Schreibflächen für Handschrift.
import test from 'node:test';
import assert from 'node:assert/strict';
import { beispielProtokoll, fotoProtokoll, leeresProtokoll } from '../fixtures/beispiel.js';
import {
  ABSCHNITTE, APP_TEXTE, ENTSCHEIDE, FELDER, GEWERKE, MANGEL_FELDER, PRIORITAETEN, RECHTSTEXT, SCHLUESSEL_VORGABEN, STATUS, TEXTE, UNTERLAGEN,
} from '../../js/schema.js';
import { gross } from '../../js/pdf/text.js';
import { FARBE, mm, px } from '../../js/pdf/masse.js';
import { buildDokument } from '../../js/pdf/dokument.js';

const ASSETS = {
  briefbogen: 'data:image/jpeg;base64,AAAA',
  logo: 'data:image/png;base64,AAAA',
  qr: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 25 25"><path d="M0 0h1v1h-1z"/></svg>',
};
const ZEIT = new Date(2026, 11, 17, 10, 15, 0);
const LEER = '\u00A0';
const vorlage = (protokoll = leeresProtokoll(), assets = ASSETS) => buildDokument({ protokoll, assets, zeit: ZEIT, vorlage: true }).definition;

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
function fliesstext(knoten) {
  if (knoten == null) return '';
  if (typeof knoten === 'string') return knoten;
  if (Array.isArray(knoten)) return knoten.map(fliesstext).join('');
  if (typeof knoten === 'object' && 'text' in knoten) return fliesstext(knoten.text);
  return '';
}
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
const leer = (s) => s.replace(/\u00A0/g, '').trim() === '';
// Leeres Kästchen: gezeichneter Rahmen ohne Füllung und ohne Haken
const leeresKaestchen = (k) => Array.isArray(k.canvas) && k.canvas.length === 1 && k.canvas[0].type === 'rect' && !k.canvas[0].color;
// Höhe einer Tabellenzeile samt Innenabstand
function zeilenHoehe(tabelle, i) {
  const h = typeof tabelle.table.heights === 'function' ? tabelle.table.heights(i) : tabelle.table.heights?.[i];
  if (typeof h !== 'number') return 0;
  return h + tabelle.layout.paddingTop(i, tabelle) + tabelle.layout.paddingBottom(i, tabelle);
}
// Hex-Farbe als Helligkeit 0..255 (je kleiner, desto dunkler)
const hell = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
};

// ---------- Texte aus dem Schema ----------

test('Vorlage: Titel in Versalien, Untertitel, Grundlage und alle Abschnittstitel mit Nummer', () => {
  const def = vorlage();
  assert.equal(fliesstext(def.content[1]), gross(TEXTE.titel));
  assert.equal(fliesstext(def.content[1]), 'STANDÜBERGABEPROTOKOLL');
  const alle = alleTexte(def);
  assert.ok(alle.includes(TEXTE.untertitel));
  assert.ok(alle.includes(TEXTE.grundlage));
  for (const a of ABSCHNITTE) {
    const kopf = mitId(def, `abschnitt-${a.nr}`);
    assert.ok(kopf, `Abschnitt ${a.nr} fehlt`);
    assert.equal(fliesstext(kopf).replace(/\s+/g, ' ').trim(), `${a.nr} ${gross(a.titel)}`);
  }
});

test('Vorlage: 13 Gewerke und alle 71 Positionen wortgleich aus dem Schema, je im eigenen Gewerk', () => {
  const def = vorlage();
  assert.equal(GEWERKE.length, 13);
  const positionen = GEWERKE.flatMap((g) => g.positionen);
  assert.equal(positionen.length, 71);
  for (const g of GEWERKE) {
    const block = mitId(def, `gewerk-${g.code}`);
    assert.ok(block, `Gewerk ${g.code} fehlt`);
    const t = texte(block);
    assert.ok(t.includes(g.code) && t.includes(gross(g.titel)), g.code);
    for (const pos of g.positionen) assert.ok(t.includes(pos.text), `${g.code}: ${pos.text}`);
  }
});

test('Vorlage: Unterlagen, Entscheide, Rechtstext, Status, Prioritäten und alle Beschriftungen wortgleich', () => {
  const def = vorlage();
  const alle = alleTexte(def);
  const liste = texte(def.content);
  const unterlagen = mitId(def, 'unterlagen');
  assert.equal(unterlagen.table.body.length, 9);
  for (const u of UNTERLAGEN) assert.ok(liste.includes(u.text), u.text);
  assert.ok(unterlagen.table.body.every((z) => leeresKaestchen(z[0])), 'Unterlagen ohne Haken');
  assert.equal(ENTSCHEIDE.length, 3);
  for (const e of ENTSCHEIDE) {
    const block = mitId(def, `entscheid-${e.wert}`);
    assert.ok(block, e.wert);
    assert.equal(block.gewaehlt, false, `${e.wert} ist unmarkiert`);
    assert.ok(texte(block).includes(e.text) && texte(block).includes(gross(e.titel)), e.titel);
    if (e.terminLabel) assert.ok(texte(block).includes(e.terminLabel));
  }
  assert.equal(RECHTSTEXT.length, 4);
  for (const r of RECHTSTEXT) {
    assert.ok(alle.includes(r.text), `Rechtstext fehlt: ${r.text.slice(0, 40)}`);
    if (r.titel) assert.ok(liste.includes(r.titel), r.titel);
  }
  for (const s of STATUS) assert.ok(liste.includes(s.label) && alle.includes(s.beschreibung), s.label);
  for (const p of PRIORITAETEN) assert.ok(alle.includes(p.text), p.text);
  for (const [k, f] of Object.entries(FELDER)) assert.ok(liste.includes(gross(f.label)), `Feld ${k}: ${f.label}`);
  for (const l of Object.values(MANGEL_FELDER)) assert.ok(liste.includes(gross(l)), `Mängelfeld ${l}`);
  for (const s of [...TEXTE.anwesendeSpalten, ...TEXTE.schluesselSpalten, ...TEXTE.nachbestSpalten]) assert.ok(liste.includes(gross(s)), `Spalte ${s}`);
  for (const s of [TEXTE.prioTitel, TEXTE.anwesende, TEXTE.kopfKunde, TEXTE.kopfEvenoment, TEXTE.sigKunde, TEXTE.sigEvenoment]) assert.ok(liste.includes(gross(s)), s);
  assert.ok(alle.includes(TEXTE.hinweisNachbestellungen));
});

// ---------- was nur ins ausgefüllte PDF gehört ----------

test('Vorlage: kein Entwurfs- oder Sperrvermerk, keine Stand-Zeile, keine «Keine … erfasst», keine Fotos', () => {
  const def = vorlage();
  const alle = alleTexte(def);
  for (const verboten of [APP_TEXTE.entwurfHinweis, gross(APP_TEXTE.entwurfHinweis), gross(APP_TEXTE.sperrLabel), APP_TEXTE.sperrLabel, 'ENTWURF', 'GESPERRT',
    APP_TEXTE.sperrvermerk.split(' am ')[0], APP_TEXTE.keineMaengel, TEXTE.keineNachbestellungen, APP_TEXTE.fotoFehlt, gross(APP_TEXTE.fotosTitel)]) {
    assert.ok(!alle.includes(verboten), `darf nicht in der Vorlage stehen: ${verboten}`);
  }
  assert.ok(!/Stand \d/.test(alle), 'keine Stand-Zeile');
  assert.ok(!/\d+\/\d+/.test(texte(mitId(def, 'gewerk-A')).join(' ')), 'kein Zähler im Gewerk');
  for (const id of ['entwurf', 'sperrvermerk', 'keine-maengel', 'keine-nachbestellungen']) assert.equal(mitId(def, id), undefined, id);
  assert.ok(!knoten(def.content).some((k) => typeof k.id === 'string' && k.id.includes('fotos')), 'kein Fotofeld');
  assert.deepEqual(Object.keys(def.images).sort(), ['briefbogen', 'logo']);
});

// ---------- Schreibflächen ----------

test('Vorlage: sechs leere Mängelkarten mangel-1 bis mangel-6 ohne Eingabetext und ohne Fotofeld', () => {
  const def = vorlage();
  const erlaubt = new Set(Object.values(MANGEL_FELDER).map(gross));
  for (let n = 1; n <= 6; n++) {
    const karte = mitId(def, `mangel-${n}`);
    assert.ok(karte, `Mangel ${n} fehlt`);
    assert.equal(karte.unbreakable, true, `Mangel ${n} bleibt auf einer Seite`);
    const t = texte(karte).filter((s) => !leer(s));
    assert.deepEqual(t.filter((s) => s !== `MANGEL ${n}` && !erlaubt.has(s)), [], `Mangel ${n} enthält Eingabetext`);
    for (const l of erlaubt) assert.ok(t.includes(l), `Mangel ${n}: ${l}`);
    assert.ok(!knoten(karte).some((k) => k.image), `Mangel ${n} ohne Bild`);
  }
  assert.equal(mitId(def, 'mangel-7'), undefined);
  assert.equal(mitId(def, 'mangel-0'), undefined);
});

test('Vorlage: alle leeren Felder sind mindestens 8 mm hoch und haben einen sichtbaren Rahmen', () => {
  const def = vorlage();
  const felder = knoten(def.content).filter((k) => k.table && k.table.body.length === 1 && k.table.body[0].length === 1 && k.table.body[0][0].text === LEER);
  assert.ok(felder.length >= 30, `nur ${felder.length} leere Felder`);
  for (const f of felder) {
    assert.ok(zeilenHoehe(f, 0) >= mm(8) - 0.01, `Feld zu niedrig: ${zeilenHoehe(f, 0)}`);
    assert.ok(f.layout.hLineWidth(0, f) >= px(1) && f.layout.vLineWidth(0, f) >= px(1), 'Rahmen');
    assert.ok(hell(f.layout.hLineColor(0, f)) <= hell(FARBE.linie) || f.layout.hLineColor(0, f) === FARBE.beige, 'Rahmen sichtbar');
  }
});

test('Vorlage: mindestens 4 leere Zeilen für Anwesende, mindestens 8 mm hoch', () => {
  const def = vorlage();
  const anw = mitId(def, 'anwesende');
  const zeilen = anw.table.body.slice(1);
  assert.ok(zeilen.length >= 4, `nur ${zeilen.length} Anwesende`);
  assert.ok(zeilen.every((z) => z.every((c) => leer(c.text))), 'Anwesende leer');
  for (let i = 1; i < anw.table.body.length; i++) assert.ok(zeilenHoehe(anw, i) >= mm(8) - 0.01, `Zeile ${i}`);
  assert.ok(hell(anw.layout.hLineColor(1, anw)) <= hell(FARBE.linie), 'Schreiblinie sichtbar');
  assert.ok(anw.layout.hLineWidth(1, anw) >= px(1));
});

test('Vorlage: Schlüssel mit den vier Vorgaben und zwei Leerzeilen, sonst leer', () => {
  const def = vorlage();
  const s = mitId(def, 'schluessel');
  const zeilen = s.table.body.slice(1);
  assert.deepEqual(zeilen.map((z) => fliesstext(z[0]).replace(/\u00A0/g, '')), [...SCHLUESSEL_VORGABEN, '', '']);
  assert.ok(zeilen.every((z) => leer(fliesstext(z[1])) && leer(fliesstext(z[2]))));
  for (let i = 1; i < s.table.body.length; i++) assert.ok(zeilenHoehe(s, i) >= mm(8) - 0.01, `Zeile ${i}`);
});

test('Vorlage: Statuskästchen i.O., Mangel, n.A. je Position, drei Leerzeilen und eine Bemerkungszeile je Gewerk', () => {
  const def = vorlage();
  for (const g of GEWERKE) {
    const tab = mitId(def, `gewerk-${g.code}-tabelle`);
    assert.ok(tab, g.code);
    // Spaltenköpfe der Statusspalten aus dem Schema in der Kopfzeile, die sich nach einem Seitenumbruch wiederholt
    assert.equal(tab.table.headerRows, 1);
    assert.deepEqual(tab.table.body[0].slice(1).map((c) => fliesstext(c)), STATUS.map((s) => s.label), `${g.code}: Spaltenköpfe`);
    for (const pos of g.positionen) {
      const zeile = tab.table.body.find((z) => fliesstext(z[0]) === pos.text);
      assert.ok(zeile, pos.id);
      assert.equal(zeile.slice(1).filter((c) => knoten(c).some(leeresKaestchen)).length, 3, `${pos.id}: drei leere Kästchen`);
    }
    for (let n = 1; n <= 3; n++) {
      const i = tab.table.body.findIndex((z) => z[0].id === `gewerk-${g.code}-eigen-${n}`);
      assert.ok(i > 0, `${g.code}: Leerzeile ${n}`);
      const zeile = tab.table.body[i];
      assert.ok(leer(fliesstext(zeile[0])), `${g.code}: Leerzeile ${n} ist leer`);
      assert.equal(zeile.slice(1).filter((c) => knoten(c).some(leeresKaestchen)).length, 3, `${g.code}: Leerzeile ${n} mit Kästchen`);
      assert.ok(zeilenHoehe(tab, i) >= mm(8) - 0.01, `${g.code}: Leerzeile ${n} zu niedrig`);
    }
    assert.equal(tab.table.body.filter((z) => typeof z[0].id === 'string' && z[0].id.startsWith(`gewerk-${g.code}-eigen-`)).length, 3, `${g.code}: genau drei Leerzeilen`);
    const b = tab.table.body.findIndex((z) => z[0].id === `gewerk-${g.code}-bemerkung`);
    assert.ok(b > 0, `${g.code}: Bemerkungszeile`);
    assert.ok(texte(tab.table.body[b]).includes(gross(`${TEXTE.platzhalterBemerkungZu} ${g.titel}`)));
    assert.ok(zeilenHoehe(tab, b) >= mm(8) - 0.01);
    assert.ok(hell(tab.layout.hLineColor(3, tab)) <= hell(FARBE.linie), `${g.code}: Linien sichtbar`);
  }
});

test('Vorlage: sechs leere Nachbestellungszeilen, grosse Felder für Einweisung und Vereinbarungen', () => {
  const def = vorlage();
  const n = mitId(def, 'nachbestellungen');
  assert.deepEqual(n.table.body[0].map((c) => fliesstext(c)), TEXTE.nachbestSpalten.map(gross));
  assert.equal(n.table.body.length - 1, 6);
  assert.ok(n.table.body.slice(1).every((z) => z.every((c) => leer(c.text))));
  for (let i = 1; i < n.table.body.length; i++) assert.ok(zeilenHoehe(n, i) >= mm(8) - 0.01);
  for (const [id, feld] of [['einweisung', 'einweisung_bem'], ['vereinbarungen', 'vereinbarungen']]) {
    const block = mitId(def, id);
    assert.ok(block, id);
    assert.ok(texte(block).includes(gross(FELDER[feld].label)), id);
    const tab = mitId(def, `${id}-zeilen`);
    assert.ok(tab.table.body.length >= 8, `${id}: nur ${tab.table.body.length} Zeilen`);
    for (let i = 0; i < tab.table.body.length; i++) assert.ok(zeilenHoehe(tab, i) >= mm(8) - 0.01, `${id}: Zeile ${i}`);
    assert.ok(tab.layout.hLineWidth(1, tab) >= px(1) && hell(tab.layout.hLineColor(1, tab)) <= hell(FARBE.linie), `${id}: Schreiblinien`);
  }
});

test('Vorlage: leere Unterschriftenboxen, EVENOMENT links und Kunde rechts, ohne Bild', () => {
  const def = vorlage(beispielProtokoll());
  const u = mitId(def, 'unterschriften');
  assert.equal(u.columns.length, 2);
  assert.ok(texte(u.columns[0]).includes(gross(TEXTE.sigEvenoment)));
  assert.ok(texte(u.columns[1]).includes(gross(TEXTE.sigKunde)));
  for (const spalte of u.columns) {
    for (const f of ['Name in Blockschrift', 'Ort', 'Datum']) assert.ok(texte(spalte).includes(gross(f)), f);
    assert.ok(!knoten(spalte).some((k) => k.image), 'kein Unterschriftsbild');
    assert.ok(texte(spalte).filter((s) => !leer(s)).every((s) => [gross(TEXTE.sigEvenoment), gross(TEXTE.sigKunde), gross('Name in Blockschrift'), 'ORT', 'DATUM'].includes(s)));
  }
});

test('Vorlage: Beige nur im Rechtstext', () => {
  const def = vorlage();
  const beige = knoten(def.content).filter((k) => k.id && JSON.stringify(k).includes(FARBE.beige) && k.table && k.table.body.length === 1 && k.table.body[0][0].fillColor === FARBE.beige);
  assert.deepEqual(beige.map((k) => k.id), ['rechtstext']);
});

// ---------- Sichtbarkeit im Schwarzweissdruck, Grösse, kein Fremdtext (Gegenprüfung Phase 5) ----------

test('Vorlage: Statuskästchen sind mindestens 3 mm gross, mit kräftiger dunkler Linie (Schwarzweissdruck)', () => {
  const def = vorlage();
  const kaestchen = knoten(def.content).filter(leeresKaestchen);
  // 71 Positionen und 39 Leerzeilen je drei, dazu die neun Unterlagen
  assert.ok(kaestchen.length >= (71 + 13 * 3) * 3 + 9, `nur ${kaestchen.length} Kästchen`);
  for (const k of kaestchen) {
    const r = k.canvas[0];
    assert.ok(r.w >= mm(3) - 0.01 && r.h >= mm(3) - 0.01, `Kästchen zu klein: ${r.w} x ${r.h}`);
    assert.ok(r.lineWidth >= px(1), `Kästchenlinie zu dünn: ${r.lineWidth}`);
    assert.ok(hell(r.lineColor) <= hell(FARBE.linie), `Kästchenlinie zu hell: ${r.lineColor}`);
  }
});

test('Vorlage: Rahmen der Mängelkarten und Unterschriftenboxen sind kräftig und dunkel genug', () => {
  const def = vorlage();
  const u = mitId(def, 'unterschriften');
  const unterschriftFlaechen = knoten(u).filter((k) => k.table && k.table.heights?.[0] >= px(100));
  const rahmen = [...Array.from({ length: 6 }, (_, i) => mitId(def, `mangel-${i + 1}`)), ...u.columns.map((c) => c.stack[0]), ...unterschriftFlaechen];
  assert.equal(unterschriftFlaechen.length, 2, 'zwei Unterschriftsflächen');
  assert.equal(rahmen.length, 10);
  for (const k of rahmen) {
    assert.ok(k, 'Rahmen fehlt');
    for (const fn of [k.layout.hLineColor, k.layout.vLineColor]) {
      for (const i of [0, 1]) assert.ok(hell(fn(i, k)) <= hell(FARBE.linie), `Rahmen von ${k.id} zu hell: ${fn(i, k)}`);
    }
    assert.ok(k.layout.hLineWidth(0, k) >= px(1) && k.layout.vLineWidth(1, k) >= px(1), `Rahmen von ${k.id} zu dünn`);
  }
});

test('Vorlage: das Beschreibungsfeld der Mängelkarten hat Platz für mehrere Zeilen Handschrift', () => {
  const def = vorlage();
  for (let n = 1; n <= 6; n++) {
    const felder = knoten(mitId(def, `mangel-${n}`)).filter((k) => k.table && k.table.body.length === 1 && k.table.body[0].length === 1 && k.table.body[0][0].text === LEER);
    const hoechstes = Math.max(...felder.map((f) => zeilenHoehe(f, 0)));
    assert.ok(hoechstes >= mm(16), `Mangel ${n}: Beschreibung nur ${(hoechstes / mm(1)).toFixed(1)} mm hoch`);
  }
});

test('Vorlage: «Neuer Übergabetermin» hat eine lange Linie (mindestens 30 Zeichen), das ausgefüllte PDF behält die kurze', () => {
  const linie = (def) => texte(mitId(def, 'entscheid-zurueckgestellt')).filter((t) => /^_+$/.test(t));
  const lang = linie(vorlage());
  assert.equal(lang.length, 1);
  assert.ok(lang[0].length >= 30, `Linie nur ${lang[0].length} Zeichen`);
  const offen = beispielProtokoll();
  offen.fields.entscheid = 'zurueckgestellt';
  offen.fields.neuer_termin = '';
  const ausgefuellt = buildDokument({ protokoll: offen, assets: ASSETS, zeit: ZEIT }).definition;
  assert.deepEqual(linie(ausgefuellt).map((t) => t.length), [20]);
});

// Positivliste: Jeder Text der Vorlage stammt aus dem Schema (oder ist eine Zusammensetzung daraus). Fremder fester Text würde
// sonst unbemerkt ins Dokument rutschen (Regel «eine Quelle», Plan Phase 5).
test('Vorlage: jeder Text stammt aus dem Schema oder ist daraus zusammengesetzt', () => {
  const sammle = (w, a = new Set()) => {
    if (typeof w === 'string') a.add(w);
    else if (Array.isArray(w)) w.forEach((x) => sammle(x, a));
    else if (w && typeof w === 'object') Object.values(w).forEach((x) => sammle(x, a));
    return a;
  };
  const erlaubt = sammle([TEXTE, ABSCHNITTE, GEWERKE, UNTERLAGEN, ENTSCHEIDE, RECHTSTEXT, FELDER, MANGEL_FELDER, STATUS, PRIORITAETEN, SCHLUESSEL_VORGABEN]);
  for (const g of GEWERKE) erlaubt.add(gross(`${TEXTE.platzhalterBemerkungZu} ${g.titel}`));
  for (let n = 1; n <= 6; n++) erlaubt.add(`MANGEL ${n}`);
  for (const s of [...erlaubt]) erlaubt.add(gross(s));
  const fremd = texte(vorlage().content).map((t) => t.replace(/\u00A0/g, ' ').trim()).filter((t) => t && !erlaubt.has(t) && !/^_+$/.test(t));
  assert.deepEqual(fremd, [], `Text in der Vorlage, der nicht aus dem Schema stammt: ${fremd.slice(0, 3).join(' | ')}`);
});

// ---------- Reinheit und Datenschutz ----------

test('Vorlage ist rein: zweimal gebaut ergibt dieselbe Beschreibung, das Protokoll bleibt unverändert', () => {
  const p = leeresProtokoll();
  const vorher = JSON.stringify(p);
  const a = JSON.stringify(vorlage(p));
  const b = JSON.stringify(vorlage(p));
  assert.equal(a, b);
  assert.equal(JSON.stringify(p), vorher);
  assert.equal(vorlage(p).footer(3, 9).stack.at(-1).text, 'Seite 3 von 9');
});

test('Vorlage zeigt nie Daten eines echten Protokolls: ausgefülltes und leeres Protokoll ergeben dieselbe Vorlage', () => {
  const leerJson = JSON.stringify(vorlage(leeresProtokoll()));
  const ausgefuellt = beispielProtokoll();
  ausgefuellt.status = 'abgeschlossen';
  ausgefuellt.lockedAt = new Date(2026, 11, 17, 11, 8).toISOString();
  assert.equal(JSON.stringify(vorlage(ausgefuellt)), leerJson);
  assert.equal(JSON.stringify(vorlage(fotoProtokoll([2, 1]), { ...ASSETS, fotos: { 'foto-1': ASSETS.logo } })), leerJson);
  for (const s of ['Probemesse 2027', 'Regula Brändli', 'Stützen für Exponat', 'Logo Theke']) assert.ok(!leerJson.includes(s), s);
  // ohne Protokoll ebenso
  assert.equal(JSON.stringify(buildDokument({ assets: ASSETS, zeit: ZEIT, vorlage: true }).definition), leerJson);
});

test('Vorlage: ausgefülltes PDF bleibt ohne vorlage unverändert (vorlage nur bei true)', () => {
  const p = beispielProtokoll();
  const ohne = JSON.stringify(buildDokument({ protokoll: p, assets: ASSETS, zeit: ZEIT }).definition);
  assert.equal(JSON.stringify(buildDokument({ protokoll: p, assets: ASSETS, zeit: ZEIT, vorlage: false }).definition), ohne);
  assert.equal(JSON.stringify(buildDokument({ protokoll: p, assets: ASSETS, zeit: ZEIT, vorlage: 'ja' }).definition), ohne);
  assert.ok(ohne.includes('Probemesse 2027'));
});
