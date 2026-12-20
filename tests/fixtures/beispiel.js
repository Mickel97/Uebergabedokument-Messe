// Erfundene Beispielprotokolle für Tests (Unit und Browser). Keine echten Kundendaten.
import { GEWERKE } from '../../js/schema.js';
import {
  gewerkImPdf, fuegeExtraHinzu, fuegeZeileHinzu, neuesProtokoll, setzeBemerkung, setzeExtra, setzeFeld, setzeStatus, setzeUnterlage, setzeUnterschrift, setzeZeile,
} from '../../js/protokoll.js';
import { fotoBytes, fotoMasse } from './fotos.js';

export const UNTERSCHRIFT_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAASwAAACWCAYAAABkW7XSAAAErklEQVR42u3dTVIbMRAGUFBxAHP/Q+IbkBVVmALMOCOpf95bJYtULLfU82k0tp+eAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKCVZ29BPpfL6/vHn6/XNzWkjeEtADQspqer7/4OGhaAhjUndXRIV5/vXUlZaFjJFvHl8vpu4YKGRdB0JWWhYSXfClq4oGERLF2BhpU4XXXdHnUat/TMqDRxK6YP6er2QEXT0rBKpQwpy4JGw0qxFayWQqQrBysUTFhHt45SFmhY29NV9zRS+YLztaaa8u1D0xpWkbSUtZi2g/cvQJ2b1tdm1eW9GNUmcedFXmlb+N3rl5x/r22HpjUyFujoxM1WSOnq51p33xreG2/192N0muxSVu3tf8dm9dMjPVXfw5GtSI82oSwFlK7u19oN+Nv34Xp9e+7yLOLIsnilrB4pq9vhypkX7g5Na2RdiBUntXT191p3en+OzNvqTWtkKdL/TFCnSzXTVYet4SOnpZWb1rAoaqarzNtCF5jHm1X1pjUyFOrsBUydC0nVlHXGc2gVTxBHlYmbOWXNuneVMWWdMX4Pzd7+u0ppa3SYwFJW7W161W/omL3DyNi0RuRizZyIXZ7dyZSyzjxYyVjf2R9HqtC02t10j3Y17v4og6fa187V7E1rRJ24KxavxVJrcWZOWSvnf+amNSIWq0vKWpWuom4LOx6wRHmNWU8QQ24JVzYUKatWvbNtq3d+jU7GE8QRrWAri9UhXUVNWTNfQ5atYZTv/MrUtPyQqpTVJk1rVvmb1ohUtNUF2zVBdp0MRklZK/7vyCkr6repZmhao/KklbKkq2g1jv7Vz9Gb1ug6eSMsGs9d9dpuZvme+sgniCNC4SI+ZtAh1ewc767DlUg1jnzBinqC6Kb7wokjXflZrmz1j9a0hsJJWdWTxe6UlX1ORWpaQ+H6Jp7OtV/1eqr8vmKUpjU0iTWTOdp2cFfK6nK4UqlZRWpaY1fxspyOUCddrdwaVv3l6t0niG66L1hkfg2n19irNqvPY9mVtsaOAkY/zu3YQGZNtmj3rmanrOrNavcWcXrDynxCcsZrl67ij/2sOdqpWf00vtnjHSaulLUybXSqb5d59DHOFeOd2rCyPix31qKTruKO/eytYYW5nqHGbrpLWVNSVqen2n1wfp2xqoiZG8AjE1K6ij/2M1JWx/tW5RpWlSuOidev/kdeu2ZVKGFVK+KjEznjh1zPajiVD1g0qyINq9rNR5Owfro6ujXUrIonLIsx38L18/GaVfmGVfVo98g4Ot9sz9zQ/5KyNKtiDatD8aSsPvPg3vg1qwJbwpVPvUZLWdJV3Rp3fzC0bMPqUEwPCtat/XdbQ/Uu3rA6LsZK6erotrDbgpauNCwpy0JOMQ7NSsNKP5kr3rv6a8rq1Lg1Kw1LyrKYQ4+n6iFSVopwYrOqOKl/S48+4I2EhXQFGtbcReq5K9CwCNSYfTSF3V68BbZC0hVZuDrycJOSrrAlBNCwOHP7K12hYQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA08w/ecfKrz9ACEgAAAABJRU5ErkJggg==';
const JETZT = new Date('2026-12-17T08:30:00.000Z');
let zaehler = 0;
const id = () => `b${++zaehler}`;

export function leeresProtokoll(jetzt = JETZT) {
  return neuesProtokoll({ jetzt, erzeugeId: id });
}

// Vollständig ausgefülltes Protokoll mit Mängeln, eigenen Positionen, Nachbestellung, Abnahme und beiden Unterschriften
export function beispielProtokoll(jetzt = JETZT) {
  const p = leeresProtokoll(jetzt);
  const felder = {
    messe: 'Probemesse 2027', gelaende: 'BERNEXPO Bern', halle: '5', standnr: 'C 117', standname: 'Muster AG, Bäckerei Müller & Söhne',
    groesse: '48', standtyp: 'Eckstand', projekt: 'P-2027-0042', datum: '2026-12-17', zeit: '09:30', messestart: '2027-01-12', abbau: '2027-01-16',
    k_firma: 'Muster AG', k_name: 'Regula Brändli', k_funktion: 'Leiterin Marketing', k_tel: '+41 79 000 00 01', k_mail: 'kundin@example.com',
    e_pl: 'Max Beispiel', e_tel: '+41 79 000 00 02', e_notfall: '+41 79 000 00 03', e_bau: 'Łukasz Čolić', e_nachbest: 'Anna Probst',
    einweisung_bem: 'Licht und Medientechnik erklärt.\nSchlüssel für das Reduit übergeben.', entscheid: 'zurueckgestellt', neuer_termin: '8.1.2027 09:00',
    vereinbarungen: 'Nachbesserung der Rückwand bis 8.1.2027.\nPflanzen werden am Montag geliefert.',
    sig_e_name: 'MAX BEISPIEL', sig_e_ort: 'Bern', sig_e_datum: '2026-12-17', sig_k_name: 'REGULA BRÄNDLI', sig_k_ort: 'Bern', sig_k_datum: '2026-12-17',
  };
  for (const [k, v] of Object.entries(felder)) setzeFeld(p, k, v);
  for (const pos of ['A01', 'A02', 'A03', 'A05', 'A06', 'B01', 'B02', 'C01', 'C02', 'C03', 'D01', 'D02', 'D03', 'D04', 'D05', 'E01', 'E02']) setzeStatus(p, pos, 'ok');
  setzeStatus(p, 'A04', 'warn');
  setzeStatus(p, 'B03', 'warn');
  setzeStatus(p, 'C04', 'na');
  setzeStatus(p, 'E03', 'na');
  const extra = fuegeExtraHinzu(p, 'A');
  setzeExtra(p, 'A', extra.id, { name: 'Stützen für Exponat', v: 'ok' });
  const leer = fuegeExtraHinzu(p, 'A'); // leer, fällt im PDF weg
  void leer;
  setzeBemerkung(p, 'A', 'Rückwand links: Kratzer im Lack, siehe Mangel 1.');
  p.anw[0] = { ...p.anw[0], name: 'Regula Brändli', firma: 'Muster AG', funktion: 'Leiterin Marketing' };
  p.anw[1] = { ...p.anw[1], name: 'Max Beispiel', firma: 'EVENOMENT AG', funktion: 'Projektleitung' };
  setzeZeile(p, 'keys', p.keys[0].id, 'anz', '2');
  setzeZeile(p, 'keys', p.keys[0].id, 'bem', 'beide im Reduit abgelegt');
  setzeZeile(p, 'keys', p.keys[2].id, 'anz', '1');
  for (const u of ['U01', 'U02', 'U03', 'U05', 'U06']) setzeUnterlage(p, u, true);
  const m1 = fuegeZeileHinzu(p, 'maengel');
  for (const [k, v] of Object.entries({ gewerk: 'A', ort: 'Rückwand links', text: 'Kratzer im Lack, ca. 20 cm.', prio: '2', frist: '8.1.2027', verantw: 'EVENOMENT AG' })) setzeZeile(p, 'maengel', m1.id, k, v);
  const m2 = fuegeZeileHinzu(p, 'maengel');
  for (const [k, v] of Object.entries({ gewerk: 'B', ort: 'Logo Theke', text: 'Logo sitzt 2 cm zu tief.\nBitte neu ausrichten.', prio: '1', frist: 'vor Messebeginn', verantw: 'Subunternehmer EVENOMENT', erledigt: '10.1.2027', visum: 'MB' })) setzeZeile(p, 'maengel', m2.id, k, v);
  const m3 = fuegeZeileHinzu(p, 'maengel');
  for (const [k, v] of Object.entries({ gewerk: '', ort: 'Eingang', text: 'Teppichkante steht hoch.', prio: '3', verantw: 'Messeplatz' })) setzeZeile(p, 'maengel', m3.id, k, v);
  setzeZeile(p, 'nachbest', p.nachbest[0].id, 'was', '2 zusätzliche Barhocker, Farbe Schwarz');
  setzeZeile(p, 'nachbest', p.nachbest[0].id, 'menge', '2');
  setzeZeile(p, 'nachbest', p.nachbest[0].id, 'bis', '11.1.2027');
  setzeZeile(p, 'nachbest', p.nachbest[0].id, 'durch', 'Regula Brändli');
  fuegeZeileHinzu(p, 'nachbest'); // leer, fällt im PDF weg
  setzeUnterschrift(p, 'E', UNTERSCHRIFT_PNG, jetzt);
  setzeUnterschrift(p, 'K', UNTERSCHRIFT_PNG, jetzt);
  return p;
}

// Setzt in jedem Gewerk, das im PDF wegfiele, die erste Position auf i.O. (so zeigt das PDF alle 13 Gewerke, es gibt keinen Hinweis zu Gewerken)
export function belegeAlleGewerke(p) {
  for (const g of GEWERKE) if (gewerkImPdf(p, g.code) !== 'drucken') setzeStatus(p, g.positionen[0].id, 'ok');
  return p;
}

export function beispielMitAllenGewerken(jetzt = JETZT) {
  return belegeAlleGewerke(beispielProtokoll(jetzt));
}

// Extremfall: viele Mängel, viele eigene Positionen, sehr lange Wörter, Zeichen ausserhalb der Schrift
export function extremProtokoll(jetzt = JETZT) {
  const p = beispielProtokoll(jetzt);
  setzeFeld(p, 'messe', 'M'.repeat(120));
  setzeFeld(p, 'standname', 'Привет Łukasz Šimić 😀 ' + 'W'.repeat(80));
  setzeFeld(p, 'vereinbarungen', Array.from({ length: 30 }, (_, i) => `Zeile ${i + 1} mit längerem Text zur Vereinbarung.`).join('\n'));
  for (let i = 0; i < 20; i++) {
    const m = fuegeZeileHinzu(p, 'maengel');
    setzeZeile(p, 'maengel', m.id, 'ort', `Ort ${i + 1}`);
    setzeZeile(p, 'maengel', m.id, 'text', `Mangel ${i + 1}: ${'langerText'.repeat(12)}`);
    setzeZeile(p, 'maengel', m.id, 'prio', String((i % 3) + 1));
  }
  for (const code of 'ABCDEFGHIJKLM') {
    for (let i = 0; i < 3; i++) {
      const e = fuegeExtraHinzu(p, code);
      setzeExtra(p, code, e.id, { name: `Eigene Position ${code}${i + 1} ${'x'.repeat(40)}`, v: ['ok', 'warn', 'na'][i] });
    }
  }
  return p;
}

// Beispielprotokoll mit Foto-Metadaten: anzahlProMangel[i] Fotos im Mangel i (fehlende Mängel werden ergänzt).
// Fotos fortlaufend nummeriert, ID «foto-n», Masse und Bytes aus tests/fixtures/fotos.js, Bildunterschrift «Bildtext n».
// Die Bilder selbst liefert fotoDatenUrl(n) bzw. fotoBytes(n) aus fotos.js.
export function fotoProtokoll(anzahlProMangel, jetzt = JETZT) {
  const p = beispielProtokoll(jetzt);
  let n = 0;
  anzahlProMangel.forEach((anzahl, i) => {
    while (p.maengel.length <= i) {
      const m = fuegeZeileHinzu(p, 'maengel');
      setzeZeile(p, 'maengel', m.id, 'ort', `Fotoort ${p.maengel.length}`);
    }
    p.maengel[i].fotos = Array.from({ length: anzahl }, () => {
      n += 1;
      const { breite, hoehe } = fotoMasse(n);
      return { id: `foto-${n}`, bytes: fotoBytes(n).length, breite, hoehe, bildtext: `Bildtext ${n}` };
    });
  });
  return p;
}
