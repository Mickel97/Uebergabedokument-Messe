// Dokumentbeschreibung des Standübergabeprotokolls für pdfmake. Reine Funktion ohne DOM und ohne Netz.
// Aufbau und Gestaltung nach dem Druck des Altformulars, alle geschützten Texte aus js/schema.js.
import {
  ABSCHNITTE, APP_TEXTE, ENTSCHEIDE, FELDER, GEWERKE, MANGEL_FELDER, PRIORITAETEN, RECHTSTEXT, SCHLUESSEL_VORGABEN, STATUS, TEXTE, UNTERLAGEN,
} from '../schema.js';
import { istBrauchbaresBild } from '../bild.js';
import { gewerkImPdf, mangelHatInhalt, zaehler } from '../protokoll.js';
import {
  abschnittKopf, auswahlpunkt, beigeBlock, feld, fotoZeile, fusszeile, kaestchen, karte, kasten, label, liste, marke, MARKE_BREITE, mitKopf,
  ohneRahmenLayout, prioMarke, raster, schreibfeld, zeilenabstand, zwischentitel,
} from './bausteine.js';
import { ABSTAND, DECKKRAFT, FARBE, FOTO, INHALT, LOGO, PT, RAND, SEITE, VORLAGE, px } from './masse.js';
import { gewerkName } from '../anzeige.js';
import { formatDatum, formatZeit } from '../format.js';
import { gross, nummernZusammen, textSammler } from './text.js';

const TITEL = TEXTE.titel;
const ENTWURF = APP_TEXTE.entwurfHinweis;
const SPERR_LABEL = APP_TEXTE.sperrLabel;
const SPERRVERMERK = APP_TEXTE.sperrvermerk;
// Ohne gültigen Sperrzeitpunkt fällt nur die Zeitangabe weg, der Rest des Satzes bleibt wortgleich
const SPERRVERMERK_OHNE_DATUM = SPERRVERMERK.replace(' am {datum} um {zeit}', '');
const KEINE_MAENGEL = APP_TEXTE.keineMaengel;
const KEINE_NACHBESTELLUNGEN = TEXTE.keineNachbestellungen;
const MANGEL = STATUS.find((s) => s.wert === 'warn').label;
const FOTOS_TITEL = APP_TEXTE.fotosTitel;
const FOTO_FEHLT = APP_TEXTE.fotoFehlt;


const abschnitt = Object.fromEntries(ABSCHNITTE.map((a) => [a.id, a]));
const kopf = (id) => abschnittKopf(abschnitt[id].nr, abschnitt[id].titel);
const zwei = (n) => String(n).padStart(2, '0');

// Ein sehr langer Block, der nicht auf eine Seite passt, wird von pdfmake still umgebrochen. Grosse Mängel werden
// deshalb nicht zusammengehalten, damit sie normal über die Seite laufen.
const ZUSAMMENHALTEN_BIS = 1200;

// hoehe: nur in der Druckvorlage, Höhe der leeren Felder für Handschrift
function standdaten(f, t, hoehe) {
  const w = (k) => t(f[k]);
  const d = (k) => formatDatum(f[k]);
  const z = (titel, wert, spanne, opts = {}) => ({ titel: FELDER[titel].label, wert, spanne, hoehe, ...opts });
  return raster([
    [z('messe', w('messe'), 6), z('gelaende', w('gelaende'), 6)],
    [z('halle', w('halle'), 3), z('standnr', w('standnr'), 3), z('standname', w('standname'), 6)],
    [z('groesse', w('groesse'), 4), z('standtyp', w('standtyp'), 4), z('projekt', w('projekt'), 4, { intern: true })],
    [z('datum', d('datum'), 3), z('zeit', formatZeit(f.zeit), 3), z('messestart', d('messestart'), 3), z('abbau', d('abbau'), 3)],
  ]);
}

// hoehe: nur in der Druckvorlage, dann leere Felder dieser Höhe und VORLAGE.anwesende leere Zeilen
function kontakte(p, t, hoehe) {
  const f = p.fields;
  const z = (k, spanne) => ({ titel: FELDER[k].label, wert: t(f[k]), spanne, hoehe });
  const anwesende = hoehe
    ? Array.from({ length: VORLAGE.anwesende }, () => ['', '', ''])
    : p.anw.filter((a) => a.name || a.firma || a.funktion).map((a) => [t(a.name), t(a.firma), t(a.funktion)]);
  return [
    zwischentitel(TEXTE.kopfKunde),
    ...raster([[z('k_firma', 6), z('k_name', 6)], [z('k_funktion', 4), z('k_tel', 4), z('k_mail', 4)]]),
    zwischentitel(TEXTE.kopfEvenoment, [0, px(8), 0, px(6)]),
    ...raster([[z('e_pl', 4), z('e_tel', 4), z('e_notfall', 4)], [z('e_bau', 6), z('e_nachbest', 6)]]),
    {
      stack: [
        zwischentitel(TEXTE.anwesende, [0, px(14), 0, px(6)]),
        liste('anwesende', TEXTE.anwesendeSpalten, [35, 30], anwesende.length ? anwesende : [['', '', '']], hoehe ? { zeile: VORLAGE.zeile } : undefined),
      ],
      unbreakable: anwesende.length < 12,
    },
  ];
}

function legende() {
  return {
    stack: STATUS.map((s) => ({
      columns: [
        { width: MARKE_BREITE, stack: [marke(s.wert, s.label)] },
        { width: '*', text: s.beschreibung, fontSize: PT.hinweis, color: FARBE.grau, margin: [px(8), px(2.5), 0, 0] },
      ],
      columnGap: 0,
      margin: [0, 0, 0, px(4)],
    })),
    margin: [0, px(2), 0, px(4)],
  };
}

const STATUS_LABEL = Object.fromEntries(STATUS.map((s) => [s.wert, s.label]));

// Gewerke ohne Auswahl oder mit lauter n.A. fallen weg. Zwei Zeilen unter der Checkliste nennen sie, damit im PDF
// ablesbar bleibt, ob ein Gewerk nicht zum Auftrag gehörte oder ohne Eintrag blieb.
function checkliste(p, t) {
  const art = (a) => GEWERKE.filter((g) => gewerkImPdf(p, g.code) === a);
  const gedruckt = art('drucken');
  const zeilen = [['na', APP_TEXTE.pdfGewerkeNa], ['leer', APP_TEXTE.pdfGewerkeOhneAuswahl]]
    .map(([a, text]) => [art(a), text])
    .filter(([gewerke]) => gewerke.length)
    .map(([gewerke, text]) => ({ text: text.replace('{liste}', gewerke.map((g) => gewerkName(g.code)).join(', ')), fontSize: PT.hinweis, color: FARBE.grau, margin: [0, 0, 0, px(2)] }));
  const weggelassen = zeilen.length ? { id: 'gewerke-weggelassen', unbreakable: true, margin: [0, ABSTAND.gewerk, 0, 0], stack: zeilen } : null;
  return [
    mitKopf(kopf('checkliste'), legende(), ...(gedruckt.length ? [gewerk(p, gedruckt[0], t)] : weggelassen ? [weggelassen] : [])),
    ...gedruckt.slice(1).map((g) => gewerk(p, g, t)),
    ...(gedruckt.length && weggelassen ? [weggelassen] : []),
  ];
}

function gewerk(p, g, t) {
  const z = zaehler(p, g.code);
  const statusSpalte = MARKE_BREITE + px(10);
  const zeile = (text, wert) => [
    { text, margin: [px(10), px(2), px(6), px(2)] },
    { stack: [marke(wert, STATUS_LABEL[wert])], margin: [0, 0, px(10), 0] },
  ];
  const koerper = [
    ...g.positionen.map((pos) => zeile(pos.text, p.check[pos.id] || '')),
    ...(p.extra[g.code] ?? []).filter((e) => e.name || e.v).map((e) => zeile(t(e.name), e.v || '')),
  ];
  const bemerkung = t(p.notes[g.code]);
  if (bemerkung.trim()) {
    koerper.push([
      { colSpan: 2, stack: [label(`${TEXTE.platzhalterBemerkungZu} ${g.titel}`), { text: bemerkung }], margin: [px(10), px(4), px(10), px(4)] },
      {},
    ]);
  }
  const kopfzeile = [
    {
      colSpan: 2,
      fillColor: FARBE.schwarz,
      table: {
        widths: [px(26), INHALT - 2 * px(1) - px(26)],
        body: [[
          { text: g.code, font: 'ReemKufi', fontSize: PT.zwischentitel, color: FARBE.weiss, fillColor: FARBE.violett, alignment: 'center', margin: [0, px(5.5), 0, px(4.5)] },
          {
            text: [
              { text: gross(g.titel), font: 'ReemKufi', characterSpacing: 0.05 * PT.zwischentitel },
              { text: '   ' },
              { text: z.text, fontSize: PT.hinweis, color: z.hatMangel ? FARBE.weiss : FARBE.zaehler, bold: z.hatMangel },
            ],
            fontSize: PT.zwischentitel, color: FARBE.weiss, margin: [px(10), px(5.5), px(10), px(4.5)],
          },
        ]],
      },
      layout: ohneRahmenLayout,
    },
    {},
  ];
  return {
    id: `gewerk-${g.code}`,
    unbreakable: koerper.length < 40,
    margin: [0, ABSTAND.gewerk, 0, 0],
    stack: [{
      id: `gewerk-${g.code}-tabelle`,
      table: { headerRows: 1, dontBreakRows: true, widths: [INHALT - 2 * px(1) - statusSpalte, statusSpalte], body: [kopfzeile, ...koerper] },
      layout: {
        hLineWidth: () => px(1),
        vLineWidth: (i, node) => (i === 0 || i === node.table.widths.length ? px(1) : 0),
        hLineColor: (i, node) => (i <= 1 || i === node.table.body.length ? FARBE.schwarz : FARBE.linieFein),
        vLineColor: () => FARBE.schwarz,
        paddingLeft: () => 0, paddingRight: () => 0,
        paddingTop: (i) => (i === 0 ? 0 : px(3)), paddingBottom: (i) => (i === 0 ? 0 : px(3)),
      },
    }],
  };
}

function unterlagen(p, t) {
  return [
    {
      id: 'unterlagen',
      table: {
        dontBreakRows: true,
        widths: [px(16), INHALT - px(16) - px(2) - px(8) - 2 * px(2)],
        body: UNTERLAGEN.map((u) => [{ ...kaestchen(Boolean(p.unterlagen[u.id])), margin: [0, px(1), 0, 0] }, { text: u.text }]),
      },
      layout: {
        hLineWidth: () => px(1), vLineWidth: () => 0, hLineColor: () => FARBE.linieFein,
        paddingLeft: (i) => (i === 0 ? px(2) : px(8)), paddingRight: () => px(2), paddingTop: () => px(4), paddingBottom: () => px(4),
      },
    },
    { ...feld(FELDER.einweisung_bem.label, t(p.fields.einweisung_bem), INHALT), margin: [0, px(10), 0, 0] },
  ];
}

function prioLegende() {
  return {
    stack: [
      label(TEXTE.prioTitel, { margin: [0, 0, 0, px(2)] }),
      ...PRIORITAETEN.map((pr) => ({
        columns: [{ width: px(20), stack: [prioMarke(pr.nr)] }, { width: '*', text: pr.text, fontSize: PT.hinweis, color: FARBE.grau, margin: [px(10), px(2.5), 0, 0] }],
        columnGap: 0,
        margin: [0, 0, 0, px(5)],
      })),
    ],
    margin: [0, px(2), 0, px(4)],
  };
}

// Fotos des Mangels unter den Feldern, in Zeilen zu höchstens FOTO.proZeile. bild(id): Schlüssel in images oder null.
function mangelFotos(m, nummer, t, bild, innen) {
  const fotos = Array.isArray(m.fotos) ? m.fotos : [];
  if (!fotos.length) return [];
  const zellen = fotos.map((f) => ({ bild: bild(f.id), breite: f.breite, hoehe: f.hoehe, bildtext: t(f.bildtext).trim() }));
  const zeilen = [];
  for (let i = 0; i < zellen.length; i += FOTO.proZeile) {
    zeilen.push(fotoZeile(zellen.slice(i, i + FOTO.proZeile), {
      id: `mangel-${nummer}-fotos-${zeilen.length + 1}`, breite: innen, fehlt: FOTO_FEHLT, letzte: i + FOTO.proZeile >= zellen.length,
    }));
  }
  // Beschriftung bleibt bei der ersten Fotozeile
  // (mit Mangelnummer, damit die Fotos auch nach einem Seitenumbruch zum Mangel gehören)
  return [{ stack: [label(`${MANGEL} ${nummer} ${FOTOS_TITEL}`), zeilen[0]], unbreakable: true }, ...zeilen.slice(1)];
}

function mangelKarte(m, nummer, t, bild) {
  const innen = INHALT - px(4) - px(1) - 2 * px(14);
  const z = (k, wert, spanne, inhalt) => ({ titel: MANGEL_FELDER[k], wert, spanne, inhalt });
  const prio = PRIORITAETEN.some((pr) => pr.nr === m.prio) ? m.prio : '';
  const text = t(m.text);
  const fotos = mangelFotos(m, nummer, t, bild, innen);
  const titel = { text: gross(`${MANGEL} ${nummer}`), font: 'ReemKufi', fontSize: PT.zwischentitel, color: FARBE.violett, characterSpacing: 0.05 * PT.zwischentitel, margin: [0, 0, 0, px(10)] };
  const felder = raster([
    [z('gewerk', t(gewerkName(m.gewerk)), 4), z('ort', t(m.ort), 8)],
    [z('text', text, 12)],
    [z('prio', prio, 4, prio ? { stack: [prioMarke(prio)], margin: [0, px(3), 0, 0] } : undefined), z('frist', t(m.frist), 4), z('verantw', nummernZusammen(t(m.verantw)), 4)],
    [z('erledigt', t(m.erledigt), 4), z('visum', t(m.visum), 4)],
  ], innen);
  const kurz = text.length < ZUSAMMENHALTEN_BIS && text.split('\n').length < 25;
  // Läuft die Karte über die Seite, steht der Titel nie allein: bei kurzer Beschreibung bleiben Titel und alle Felder
  // zusammen, sonst Titel und erste Feldzeile
  const kopfteil = kurz ? [{ stack: [titel, ...felder], unbreakable: true }] : [{ stack: [titel, felder[0]], unbreakable: true }, ...felder.slice(1)];
  return karte([...kopfteil, ...fotos], {
    id: `mangel-${nummer}`, links: px(4), linksFarbe: FARBE.schwarz, margin: [0, px(12), 0, 0],
    // mit Fotos darf die Karte über die Seite laufen (sonst steht je Mangel mit Foto eine halbleere Seite), Kopfteil und jede
    // Fotozeile bleiben zusammen, die Fotos tragen die Mangelnummer
    unbreakable: kurz && fotos.length === 0,
  });
}

function maengel(p, t, bild) {
  const legende = prioLegende();
  const gefuellt = p.maengel.filter(mangelHatInhalt); // leere Mängel fallen weg wie leere Nachbestellungen
  if (!gefuellt.length) return [mitKopf(kopf('maengel'), legende, { id: 'keine-maengel', text: KEINE_MAENGEL, color: FARBE.grau, margin: [0, px(4), 0, 0] })];
  const karten = gefuellt.map((m, i) => mangelKarte(m, i + 1, t, bild));
  // Kopf, Legende und erste Karte zusammen; ist die erste Karte zu lang, bleibt nur die Legende beim Kopf
  return karten[0].unbreakable ? [mitKopf(kopf('maengel'), legende, karten[0]), ...karten.slice(1)] : [mitKopf(kopf('maengel'), legende), ...karten];
}

function nachbestellungen(p, t) {
  const zeilen = p.nachbest.filter((n) => n.was || n.menge || n.bis || n.durch).map((n) => [t(n.was), t(n.menge), t(n.bis), t(n.durch)]);
  const hinweis = { text: TEXTE.hinweisNachbestellungen, fontSize: PT.hinweis, color: FARBE.grau, margin: [0, px(4), 0, px(8)] };
  if (!zeilen.length) return [mitKopf(kopf('nachbestellungen'), hinweis, { id: 'keine-nachbestellungen', text: KEINE_NACHBESTELLUNGEN, color: FARBE.grau })];
  return [mitKopf(kopf('nachbestellungen'), hinweis, liste('nachbestellungen', TEXTE.nachbestSpalten, [38, 12, 20], zeilen))];
}

// leerTermin (nur Vorlage): eigener Knoten für den leeren neuen Termin, sonst die kurze Linie des ausgefüllten PDF
function entscheid(e, gewaehlt, termin, leerTermin) {
  const text = [{ text: e.text }];
  if (e.terminLabel) text.push({ text: ' ' }, { text: e.terminLabel }, { text: ' ' }, termin || !leerTermin ? { text: termin || LEER_TERMIN, bold: Boolean(termin) } : leerTermin);
  const rand = gewaehlt ? px(2) : px(1);
  return {
    id: `entscheid-${e.wert}`,
    gewaehlt,
    unbreakable: true,
    margin: [0, 0, 0, px(8)],
    table: {
      // innen: Inhaltsbreite minus Rand und Innenabstand (je 14 px), damit lange Termine umbrechen
      widths: [INHALT - 2 * px(14)],
      body: [[{
        fillColor: gewaehlt ? FARBE.violett : null,
        fillOpacity: gewaehlt ? DECKKRAFT.violettHell : 1,
        columns: [
          { ...auswahlpunkt(gewaehlt), margin: [0, px(1), 0, 0] },
          {
            width: INHALT - 2 * px(14) - auswahlpunkt(false).width - px(12),
            stack: [
              { text: gross(e.titel), font: 'ReemKufi', fontSize: PT.zwischentitel, color: gewaehlt ? FARBE.violett : FARBE.schwarz, characterSpacing: 0.05 * PT.zwischentitel, margin: [0, 0, 0, px(3)] },
              { text },
            ],
          },
        ],
        columnGap: px(12),
      }]],
    },
    layout: {
      hLineWidth: () => rand, vLineWidth: () => rand, hLineColor: () => (gewaehlt ? FARBE.violett : FARBE.linie), vLineColor: () => (gewaehlt ? FARBE.violett : FARBE.linie),
      paddingLeft: () => px(14) - rand, paddingRight: () => px(14) - rand, paddingTop: () => px(12) - rand, paddingBottom: () => px(12) - rand,
    },
  };
}
// Leerer neuer Termin: Platz zum Nachtragen von Hand, wie das leere Eingabefeld im Altformular
const LEER_TERMIN = '____________________';
// In der Vorlage: lange Linie in grösserer Schrift mit höherer Zeile, damit Datum und Uhrzeit von Hand Platz haben
const VORLAGE_LEER_TERMIN = { text: '_'.repeat(36), fontSize: PT.text * 1.3, lineHeight: 1.9 };

function rechtstext() {
  return beigeBlock(
    RECHTSTEXT.map((r, i) => ({
      text: r.titel ? [{ text: r.titel, bold: true, color: FARBE.schwarz }, { text: ` ${r.text}` }] : [{ text: r.text }],
      margin: [0, 0, 0, i === RECHTSTEXT.length - 1 ? 0 : px(7)],
    })),
    { id: 'rechtstext', unbreakable: true },
  );
}

function abnahme(p, t) {
  const wert = p.fields.entscheid;
  const varianten = ENTSCHEIDE.map((e) => entscheid(e, e.wert === wert, t(p.fields.neuer_termin)));
  const recht = rechtstext();
  recht.table.body[0][0].fontSize = PT.hinweis;
  recht.table.body[0][0].color = FARBE.grau;
  recht.table.body[0][0].lineHeight = zeilenabstand(1.55);
  return [
    mitKopf(kopf('abnahme'), varianten[0]),
    ...varianten.slice(1),
    { ...feld(FELDER.vereinbarungen.label, t(p.fields.vereinbarungen), INHALT), margin: [0, px(4), 0, 0] },
    recht,
  ];
}

function unterschriftBox(titel, art, f, bild, t, breite, hoehe) {
  const innen = breite - 2 * px(1) - 2 * px(14);
  const sigHoehe = px(150);
  const feldOrt = { titel: FELDER[`sig_${art}_ort`].label, wert: t(f[`sig_${art}_ort`]), spanne: 6, hoehe };
  const feldDatum = { titel: FELDER[`sig_${art}_datum`].label, wert: formatDatum(f[`sig_${art}_datum`]), spanne: 6, hoehe };
  const flaeche = bild
    ? { image: bild, fit: [innen - 2 * px(8), sigHoehe - 2 * px(6)], alignment: 'center' }
    : { text: '\u00A0' };
  return {
    width: breite,
    stack: [karte([
      { text: gross(titel), font: 'ReemKufi', fontSize: PT.zwischentitel, characterSpacing: 0.05 * PT.zwischentitel, margin: [0, 0, 0, px(10)] },
      feld(FELDER[`sig_${art}_name`].label, t(f[`sig_${art}_name`]), innen, { hoehe }),
      { stack: raster([[feldOrt, feldDatum]], innen), margin: [0, px(6), 0, 0] },
      {
        table: { widths: [innen - 2 * px(8) - 2 * px(1)], heights: [sigHoehe], body: [[flaeche]] },
        layout: { hLineWidth: () => px(1), vLineWidth: () => px(1), hLineColor: () => FARBE.linie, vLineColor: () => FARBE.linie, paddingLeft: () => px(8), paddingRight: () => px(8), paddingTop: () => px(4), paddingBottom: () => px(4) },
      },
    ], { breite, innen: [px(14), px(14)] })],
  };
}

function unterschriften(p, t, bilder, hoehe) {
  const abstand = px(20);
  const breite = (INHALT - abstand) / 2;
  return mitKopf(kopf('unterschriften'), {
    id: 'unterschriften',
    columns: [
      unterschriftBox(TEXTE.sigEvenoment, 'e', p.fields, bilder.E, t, breite, hoehe),
      unterschriftBox(TEXTE.sigKunde, 'k', p.fields, bilder.K, t, breite, hoehe),
    ],
    columnGap: abstand,
  });
}

function entwurfHinweis(zeit) {
  const stand = zeit instanceof Date && !Number.isNaN(zeit.getTime())
    ? `Stand ${zwei(zeit.getDate())}.${zwei(zeit.getMonth() + 1)}.${zeit.getFullYear()}, ${zwei(zeit.getHours())}:${zwei(zeit.getMinutes())} Uhr`
    : '';
  return beigeBlock([
    { text: gross(ENTWURF), font: 'ReemKufi', fontSize: PT.zwischentitel, characterSpacing: 0.07 * PT.zwischentitel },
    ...(stand ? [{ text: stand, fontSize: PT.hinweis, color: FARBE.grau, margin: [0, px(2), 0, 0] }] : []),
  ], { id: 'entwurf', margin: [0, px(12), 0, 0], unbreakable: true });
}

// Sperrvermerk abgeschlossener Protokolle anstelle des Entwurfsvermerks. Datum und Uhrzeit aus lockedAt (ISO-Text)
// in der lokalen Zeit des Geräts, nie aus der Uhr: ein erneut erzeugtes PDF zeigt denselben Zeitpunkt.
function sperrHinweis(lockedAt) {
  const d = typeof lockedAt === 'string' && lockedAt ? new Date(lockedAt) : null;
  const satz = d && !Number.isNaN(d.getTime())
    ? SPERRVERMERK
      .replace('{datum}', `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}.${d.getFullYear()}`)
      .replace('{zeit}', `${zwei(d.getHours())}:${zwei(d.getMinutes())}`)
    : SPERRVERMERK_OHNE_DATUM;
  return beigeBlock([
    { text: gross(SPERR_LABEL), font: 'ReemKufi', fontSize: PT.zwischentitel, characterSpacing: 0.07 * PT.zwischentitel },
    { text: satz, fontSize: PT.hinweis, margin: [0, px(2), 0, 0] },
  ], { id: 'sperrvermerk', margin: [0, px(12), 0, 0], unbreakable: true });
}

// Unterschriften: zuerst aus assets, sonst aus dem Protokoll. Nur gültige Bild-Daten-URLs.
function unterschriftBilder(protokoll, assets) {
  const aus = {};
  for (const art of ['E', 'K']) {
    const bild = assets.unterschriften?.[art] ?? protokoll[`sig${art}`]?.bild;
    if (istBrauchbaresBild(bild)) aus[art] = bild;
  }
  return aus;
}

// Seite, Schriften, Briefbogen und Fusszeile: gleich für das ausgefüllte PDF und die leere Druckvorlage
function seitenDefinition(content, images, assets, zeit) {
  return {
    pageSize: 'A4',
    pageMargins: [RAND.links, RAND.oben, RAND.rechts, RAND.unten],
    info: { title: 'Standübergabeprotokoll EVENOMENT AG', author: 'EVENOMENT AG', creator: 'Standübergabeprotokoll App', producer: 'pdfmake', creationDate: zeit },
    defaultStyle: { font: 'Inter', fontSize: PT.text, lineHeight: zeilenabstand(1.3), color: FARBE.schwarz },
    images,
    background: () => ({ image: 'briefbogen', width: SEITE.breite, height: SEITE.hoehe }),
    footer: fusszeile(assets.qr),
    content,
  };
}

// Kopf der ersten Seite: Logo, Titel in Versalien, Untertitel
function titelKopf() {
  return [
    { image: 'logo', width: LOGO.breite, margin: [0, LOGO.abstandOben, 0, 0] },
    { text: gross(TITEL), font: 'ReemKufi', fontSize: PT.titel, characterSpacing: 0.02 * PT.titel, lineHeight: 1.05, margin: [0, LOGO.abstandTitel, 0, 0] },
    { text: TEXTE.untertitel, fontSize: PT.text, color: FARBE.grau, margin: [0, px(6), 0, 0] },
  ];
}

// buildDokument({ protokoll, assets, zeit, vorlage }): bei vorlage === true die leere Druckvorlage (protokoll wird
// dann nicht gelesen), sonst das ausgefüllte Protokoll.
export function buildDokument({ protokoll, assets, zeit = new Date(), vorlage = false }) {
  if (vorlage === true) return buildVorlage({ assets, zeit });
  const { t, ersetzt } = textSammler();
  const p = protokoll;
  const sig = unterschriftBilder(p, assets);
  const images = { briefbogen: assets.briefbogen, logo: assets.logo };
  const bilder = {};
  if (sig.E) {
    images.sigE = sig.E;
    bilder.E = 'sigE';
  }
  if (sig.K) {
    images.sigK = sig.K;
    bilder.K = 'sigK';
  }
  // Fotos: nur brauchbare JPEG- oder PNG-Daten-URLs, jedes Foto einmal unter «foto:<id>»
  const fotoBild = (id) => {
    const url = assets.fotos?.[id];
    if (typeof id !== 'string' || !istBrauchbaresBild(url)) return null;
    images[`foto:${id}`] = url;
    return `foto:${id}`;
  };

  const teilKontakte = kontakte(p, t);
  const content = [
    ...titelKopf(),
    p.status === 'abgeschlossen' ? sperrHinweis(p.lockedAt) : entwurfHinweis(zeit),

    mitKopf(kopf('standdaten'), ...standdaten(p.fields, t)),

    mitKopf(kopf('kontakte'), ...teilKontakte.slice(0, 3)),
    ...teilKontakte.slice(3),

    ...checkliste(p, t),

    mitKopf(kopf('schluessel'), liste(
      'schluessel',
      TEXTE.schluesselSpalten,
      [45, 15],
      (() => {
        const z = p.keys.filter((k) => k.anz || k.bem || (k.bez && !SCHLUESSEL_VORGABEN.includes(k.bez))).map((k) => [t(k.bez), t(k.anz), t(k.bem)]);
        return z.length ? z : [['', '', '']];
      })(),
    )),

    mitKopf(kopf('unterlagen'), ...unterlagen(p, t)),

    ...maengel(p, t, fotoBild),
    ...nachbestellungen(p, t),
    ...abnahme(p, t),
    unterschriften(p, t, bilder),

    { text: TEXTE.grundlage, fontSize: PT.hinweis, color: FARBE.grau, margin: [0, px(28), 0, 0] },
  ];

  return { definition: seitenDefinition(content, images, assets, zeit), ersetzt };
}

// ---------- Leere Druckvorlage ----------
// Dieselben Abschnitte, Texte und Bausteine wie das ausgefüllte Protokoll, aber ohne Eingaben, ohne Entwurfs- und
// Sperrvermerk und mit Schreibflächen für Handschrift (Masse in VORLAGE). Das Protokoll wird nie gelesen.

const LEER_TEXT = '\u00A0';
// Protokoll ohne jede Eingabe: Grundlage der Abschnitte, die mit dem ausgefüllten PDF geteilt werden
const VORLAGE_PROTOKOLL = Object.freeze({ fields: Object.freeze({}), anw: Object.freeze([]) });
const ohneEingabe = (s) => (s == null ? '' : String(s));

// Statuskästchen der Vorlage: leerer Rahmen, mittig in seiner Spalte, oben: Abstand zur Oberkante der Zelle
function statusKaestchen(oben = px(1.5)) {
  const g = VORLAGE.kaestchen;
  return { ...kaestchen(false, g), margin: [(VORLAGE.statusSpalte - g - 1) / 2, oben, 0, 0] };
}

function legendeVorlage() {
  return {
    stack: STATUS.map((s) => ({
      columns: [
        { width: VORLAGE.kaestchen + px(2), stack: [kaestchen(false, VORLAGE.kaestchen)] },
        {
          width: '*',
          text: [{ text: s.label, bold: true, color: FARBE.schwarz }, { text: '   ' }, { text: s.beschreibung }],
          fontSize: PT.hinweis, color: FARBE.grau, margin: [px(8), px(1), 0, 0],
        },
      ],
      columnGap: 0,
      margin: [0, 0, 0, px(5)],
    })),
    margin: [0, px(2), 0, px(4)],
  };
}

function gewerkVorlage(g) {
  const s = VORLAGE.statusSpalte;
  const textSpalte = INHALT - 2 * px(1) - 3 * s;
  const innen = [px(10), px(1), px(6), px(1)];
  const kaestchenZellen = (oben) => STATUS.map(() => statusKaestchen(oben));
  const leerzeile = VORLAGE.zeile - 2 * px(2);
  const hoehen = [];
  const zeile = (zellen, hoehe = 'auto') => {
    hoehen.push(hoehe);
    return zellen;
  };
  // Kopfzeile: Code und Titel wie im ausgefüllten PDF, rechts die Spaltenköpfe der Statuskästchen aus dem Schema
  const kopfzeile = zeile([
    {
      fillColor: FARBE.schwarz,
      table: {
        widths: [px(26), textSpalte - px(26)],
        body: [[
          { text: g.code, font: 'ReemKufi', fontSize: PT.zwischentitel, color: FARBE.weiss, fillColor: FARBE.violett, alignment: 'center', margin: [0, px(5.5), 0, px(4.5)] },
          {
            text: gross(g.titel), font: 'ReemKufi', characterSpacing: 0.05 * PT.zwischentitel,
            fontSize: PT.zwischentitel, color: FARBE.weiss, margin: [px(10), px(5.5), px(10), px(4.5)],
          },
        ]],
      },
      layout: ohneRahmenLayout,
    },
    ...STATUS.map((st) => ({ text: st.label, bold: true, fontSize: PT.hinweis, color: FARBE.weiss, fillColor: FARBE.schwarz, alignment: 'center', margin: [0, px(7), 0, 0] })),
  ]);
  const koerper = [
    ...g.positionen.map((pos) => zeile([{ text: pos.text, margin: innen }, ...kaestchenZellen()])),
    ...Array.from({ length: VORLAGE.eigenePositionen }, (_, i) => zeile(
      [{ id: `gewerk-${g.code}-eigen-${i + 1}`, text: LEER_TEXT, margin: innen }, ...kaestchenZellen((leerzeile - VORLAGE.kaestchen) / 2)],
      leerzeile,
    )),
    zeile([
      { id: `gewerk-${g.code}-bemerkung`, colSpan: 4, stack: [label(`${TEXTE.platzhalterBemerkungZu} ${g.titel}`)], margin: [px(10), px(2), px(10), 0] },
      {}, {}, {},
    ], VORLAGE.bemerkung - 2 * px(2)),
  ];
  const body = [kopfzeile, ...koerper];
  // Das Gewerk darf über die Seite laufen (sonst bleibt unter jedem Gewerk eine halbe Seite leer): Kopf und
  // Spaltenköpfe wiederholen sich, bleiben bei mindestens drei Zeilen, keine Zeile wird geteilt
  return {
    id: `gewerk-${g.code}`,
    unbreakable: true,
    margin: [0, ABSTAND.gewerk, 0, 0],
    stack: [{
      id: `gewerk-${g.code}-tabelle`,
      table: { headerRows: 1, keepWithHeaderRows: 3, dontBreakRows: true, widths: [textSpalte, s, s, s], heights: (i) => hoehen[i], body },
      layout: {
        hLineWidth: () => px(1),
        vLineWidth: (i, node) => (i === 0 || i === node.table.widths.length ? px(1) : 0),
        hLineColor: (i, node) => (i <= 1 || i === node.table.body.length ? FARBE.schwarz : FARBE.linie),
        vLineColor: () => FARBE.schwarz,
        paddingLeft: () => 0, paddingRight: () => 0,
        paddingTop: (i) => (i === 0 ? 0 : px(2)), paddingBottom: (i) => (i === 0 ? 0 : px(2)),
      },
    }],
  };
}

function unterlagenVorlage() {
  return [
    {
      id: 'unterlagen',
      table: {
        dontBreakRows: true,
        widths: [px(16), INHALT - px(16) - px(2) - px(8) - 2 * px(2)],
        body: UNTERLAGEN.map((u) => [{ ...kaestchen(false), margin: [0, px(1), 0, 0] }, { text: u.text }]),
      },
      layout: {
        hLineWidth: () => px(1), vLineWidth: () => 0, hLineColor: () => FARBE.linie,
        paddingLeft: (i) => (i === 0 ? px(2) : px(8)), paddingRight: () => px(2), paddingTop: () => px(4), paddingBottom: () => px(4),
      },
    },
  ];
}
const einweisungVorlage = () => ({ ...schreibfeld('einweisung', FELDER.einweisung_bem.label, VORLAGE.grosseFelder, VORLAGE.schreiblinie), margin: [0, px(10), 0, 0] });

function mangelKarteVorlage(nummer) {
  const innen = INHALT - px(4) - px(1) - 2 * px(14);
  const z = (k, spanne, hoehe = VORLAGE.feld) => ({ titel: MANGEL_FELDER[k], wert: '', spanne, hoehe });
  const titel = { text: gross(`${MANGEL} ${nummer}`), font: 'ReemKufi', fontSize: PT.zwischentitel, color: FARBE.violett, characterSpacing: 0.05 * PT.zwischentitel, margin: [0, 0, 0, px(6)] };
  const felder = raster([
    [z('gewerk', 4), z('ort', 6), z('prio', 2)],
    [z('text', 12, VORLAGE.beschreibung)],
    [z('frist', 3), z('verantw', 3), z('erledigt', 3), z('visum', 3)],
  ], innen);
  // letzte Rasterzeile ohne Abstand nach unten, die Karte hat ihren eigenen Innenabstand
  felder[felder.length - 1] = { ...felder[felder.length - 1], margin: [0, 0, 0, 0] };
  return karte([titel, ...felder], { id: `mangel-${nummer}`, links: px(4), linksFarbe: FARBE.schwarz, innen: [px(14), px(10)], margin: [0, px(8), 0, 0], unbreakable: true });
}

function maengelVorlage() {
  const karten = Array.from({ length: VORLAGE.maengel }, (_, i) => mangelKarteVorlage(i + 1));
  return [mitKopf(kopf('maengel'), prioLegende(), karten[0]), ...karten.slice(1)];
}

function nachbestellungenVorlage() {
  const hinweis = { text: TEXTE.hinweisNachbestellungen, fontSize: PT.hinweis, color: FARBE.grau, margin: [0, px(4), 0, px(8)] };
  const zeilen = Array.from({ length: VORLAGE.nachbestellungen }, () => ['', '', '', '']);
  return mitKopf(kopf('nachbestellungen'), hinweis, liste('nachbestellungen', TEXTE.nachbestSpalten, [38, 12, 20], zeilen, { zeile: VORLAGE.zeile }));
}

function abnahmeVorlage() {
  const varianten = ENTSCHEIDE.map((e) => entscheid(e, false, '', VORLAGE_LEER_TERMIN));
  const recht = rechtstext();
  recht.table.body[0][0].fontSize = PT.hinweis;
  recht.table.body[0][0].color = FARBE.grau;
  recht.table.body[0][0].lineHeight = zeilenabstand(1.55);
  return [
    mitKopf(kopf('abnahme'), varianten[0]),
    ...varianten.slice(1),
    { ...schreibfeld('vereinbarungen', FELDER.vereinbarungen.label, VORLAGE.grosseFelder, VORLAGE.schreiblinie), margin: [0, px(4), 0, 0] },
    recht,
  ];
}

function buildVorlage({ assets, zeit }) {
  const p = VORLAGE_PROTOKOLL;
  const t = ohneEingabe;
  const teilKontakte = kontakte(p, t, VORLAGE.feld);
  const schluessel = [...SCHLUESSEL_VORGABEN.map((bez) => [bez, '', '']), ...Array.from({ length: VORLAGE.schluesselLeer }, () => ['', '', ''])];
  const content = [
    ...titelKopf(),

    mitKopf(kopf('standdaten'), ...standdaten(p.fields, t, VORLAGE.feld)),

    mitKopf(kopf('kontakte'), ...teilKontakte.slice(0, 3)),
    ...teilKontakte.slice(3),

    mitKopf(kopf('checkliste'), legendeVorlage(), gewerkVorlage(GEWERKE[0])),
    ...GEWERKE.slice(1).map((g) => gewerkVorlage(g)),

    mitKopf(kopf('schluessel'), liste('schluessel', TEXTE.schluesselSpalten, [45, 15], schluessel, { zeile: VORLAGE.zeile })),

    mitKopf(kopf('unterlagen'), ...unterlagenVorlage()),
    einweisungVorlage(),

    ...maengelVorlage(),
    nachbestellungenVorlage(),
    ...abnahmeVorlage(),
    unterschriften(p, t, {}, VORLAGE.feld),

    { text: TEXTE.grundlage, fontSize: PT.hinweis, color: FARBE.grau, margin: [0, px(28), 0, 0] },
  ];
  return { definition: seitenDefinition(content, { briefbogen: assets.briefbogen, logo: assets.logo }, assets, zeit), ersetzt: [] };
}
