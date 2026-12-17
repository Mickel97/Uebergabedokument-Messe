import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FOTO_MAX_KANTE,
  FOTO_QUALITAET,
  FOTO_ZIEL_BYTES,
  PDF_WARNUNG_BYTES,
  FOTO_MELDUNGEN,
  FotoFehler,
  bereiteFotoVor,
  encodeToTarget,
  fitLongEdge,
  leseKopf,
  qualitaetsStufen,
} from '../../js/foto.js';

const EXIF6 = new Uint8Array(readFileSync(new URL('../fixtures/exif6_4000x3000.jpg', import.meta.url)));

// Kleinster JPEG-Kopf mit SOF0, damit Breite und Höhe ohne Bilddaten bekannt sind
function jpegKopf(breite, hoehe) {
  return new Uint8Array([
    0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, hoehe >> 8, hoehe & 255, breite >> 8, breite & 255, 0x03,
    0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0xff, 0xd9,
  ]);
}

function pngKopf(breite, hoehe) {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, breite);
  new DataView(b.buffer).setUint32(20, hoehe);
  return b;
}

const HEIC = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63, 0, 0, 0, 0, 0x6d, 0x69, 0x66, 0x31]);

// Attrappe für Browser-Schnittstellen. createImageBitmap folgt den Vorgaben in «verhalten».
function umgebung({ voll = 'ok', verkleinert = 'ok', image = 'fehlt', breite = 4000, hoehe = 3000, groessen = {}, nachDrehung = false } = {}) {
  const log = [];
  const offen = new Set();
  const bitmap = (w, h) => {
    const bm = { width: w, height: h, close() { offen.delete(bm); log.push(['close', w, h]); } };
    offen.add(bm);
    return bm;
  };
  const flaechen = [];
  return {
    log,
    offen,
    flaechen,
    createImageBitmap: async (datei, optionen = {}) => {
      const mitGroesse = 'resizeWidth' in optionen;
      log.push(['bitmap', mitGroesse ? [optionen.resizeWidth, optionen.resizeHeight, optionen.resizeQuality] : 'voll', optionen.imageOrientation]);
      const art = mitGroesse ? verkleinert : voll;
      if (art !== 'ok' && art !== 'ignoriert') throw Object.assign(new Error(art), { name: art });
      if (!mitGroesse || art === 'ignoriert') return bitmap(breite, hoehe);
      // nachDrehung: Gerät dreht erst nach dem Skalieren, Breite und Höhe kommen vertauscht zurück
      return nachDrehung ? bitmap(optionen.resizeHeight, optionen.resizeWidth) : bitmap(optionen.resizeWidth, optionen.resizeHeight);
    },
    ladeImage: image === 'fehlt' ? undefined : async () => {
      log.push(['image']);
      if (image !== 'ok') throw Object.assign(new Error(image), { name: image });
      return { quelle: { art: 'img' }, breite, hoehe, frei: () => log.push(['image-frei']) };
    },
    neueFlaeche: (w, h) => {
      const ops = [];
      const f = {
        breite: w,
        hoehe: h,
        ops,
        ctx: {
          set fillStyle(v) { ops.push(['fillStyle', v]); },
          set imageSmoothingQuality(v) { ops.push(['smoothing', v]); },
          fillRect: (...a) => ops.push(['fillRect', ...a]),
          drawImage: (q, ...a) => ops.push(['drawImage', ...a]),
        },
        toBlob: async (q) => {
          ops.push(['encode', q]);
          const n = q in groessen ? groessen[q] : 100_000;
          return n === null ? null : new Blob([new Uint8Array(n)], { type: 'image/jpeg' });
        },
        frei: () => { f.breite = 0; f.hoehe = 0; ops.push(['frei']); },
      };
      flaechen.push(f);
      return f;
    },
  };
}

const datei = (bytes, type = 'image/jpeg') => new Blob([bytes], { type });

test('Konstanten wie in Plan und CLAUDE.md', () => {
  assert.equal(FOTO_MAX_KANTE, 1600);
  assert.equal(FOTO_QUALITAET, 0.75);
  assert.equal(FOTO_ZIEL_BYTES, 350 * 1024);
  assert.equal(PDF_WARNUNG_BYTES, 15 * 1024 * 1024);
});

test('fitLongEdge: Querformat, Hochformat, kleine Bilder bleiben', () => {
  assert.deepEqual(fitLongEdge(4000, 3000, 1600), { w: 1600, h: 1200 });
  assert.deepEqual(fitLongEdge(3000, 4000, 1600), { w: 1200, h: 1600 });
  assert.deepEqual(fitLongEdge(8000, 6000, 1600), { w: 1600, h: 1200 });
  assert.deepEqual(fitLongEdge(1000, 500, 1600), { w: 1000, h: 500 });
});

test('qualitaetsStufen: 0.75 abwärts in Zehnerschritten bis 0.45', () => {
  assert.deepEqual(qualitaetsStufen(0.75), [0.75, 0.65, 0.55, 0.45]);
  assert.deepEqual(qualitaetsStufen(0.4), [0.4]);
  assert.deepEqual(qualitaetsStufen(0.9, 0.7), [0.9, 0.8, 0.7]);
});

test('encodeToTarget: erste Stufe passt, keine passt, letzte bleibt', async () => {
  const enc = (g) => async (q) => ({ size: g[q] });
  let r = await encodeToTarget(enc({ 0.75: 300 }), { qualities: [0.75, 0.65], maxBytes: 350 });
  assert.deepEqual([r.qualitaet, r.versuche, r.zielErreicht], [0.75, 1, true]);
  r = await encodeToTarget(enc({ 0.75: 900, 0.65: 800 }), { qualities: [0.75, 0.65], maxBytes: 350 });
  assert.deepEqual([r.qualitaet, r.versuche, r.zielErreicht, r.blob.size], [0.65, 2, false, 800]);
});

test('Meldungen: kurze deutsche Sätze ohne ß, Gedankenstriche und Mittelpunkte', () => {
  for (const text of Object.values(FOTO_MELDUNGEN)) {
    assert.match(text, /^[A-ZÄÖÜ][^ß\u2013\u2014\u00b7\u2022]*\.$/, text);
    assert.ok(text.length <= 60, text);
  }
});

test('leseKopf: EXIF-Datei mit Drehung 6 ist hochkant 3000 x 4000', () => {
  assert.deepEqual(leseKopf(EXIF6), { format: 'jpeg', breite: 4000, hoehe: 3000, drehung: 6, angezeigt: { breite: 3000, hoehe: 4000 } });
});

test('leseKopf: PNG, HEIC, Text', () => {
  assert.deepEqual(leseKopf(pngKopf(800, 600)), { format: 'png', breite: 800, hoehe: 600, drehung: 1, angezeigt: { breite: 800, hoehe: 600 } });
  assert.equal(leseKopf(HEIC).format, 'heic');
  assert.equal(leseKopf(new TextEncoder().encode('Hallo, das ist Text')).format, null);
  assert.equal(leseKopf(new Uint8Array(0)).format, null);
});

test('bereiteFotoVor: normales Foto, ArrayBuffer, weisser Grund vor dem Bild, alles freigegeben', async () => {
  const u = umgebung();
  const r = await bereiteFotoVor(datei(jpegKopf(4000, 3000)), { umgebung: u });
  assert.ok(r.data instanceof ArrayBuffer);
  assert.equal(r.data.byteLength, 100_000);
  assert.deepEqual([r.bytes, r.breite, r.hoehe, r.typ, r.qualitaet], [100_000, 1600, 1200, 'image/jpeg', 0.75]);
  assert.deepEqual(r.quelle, { breite: 4000, hoehe: 3000 });
  assert.equal(r.methode, 'bitmap');
  assert.deepEqual(u.log[0], ['bitmap', 'voll', 'from-image']);
  const ops = u.flaechen[0].ops.map((o) => o[0]);
  assert.ok(ops.includes('fillRect') && ops.indexOf('fillRect') < ops.indexOf('drawImage'), ops.join());
  assert.deepEqual(u.flaechen[0].ops.find((o) => o[0] === 'fillRect'), ['fillRect', 0, 0, 1600, 1200]);
  assert.deepEqual(u.flaechen[0].ops.find((o) => o[0] === 'fillStyle'), ['fillStyle', '#ffffff']);
  assert.equal(u.offen.size, 0, 'ImageBitmap nicht geschlossen');
  assert.equal(u.flaechen[0].breite, 0, 'Zeichenfläche nicht freigegeben');
});

test('bereiteFotoVor: Qualitätsleiter bis Ziel, Ziel nicht erreicht meldet ehrlich', async () => {
  let u = umgebung({ groessen: { 0.75: 500_000, 0.65: 400_000, 0.55: 300_000 } });
  let r = await bereiteFotoVor(datei(jpegKopf(4000, 3000)), { umgebung: u });
  assert.deepEqual([r.qualitaet, r.bytes, r.zielErreicht], [0.55, 300_000, true]);
  u = umgebung({ groessen: { 0.75: 900_000, 0.65: 800_000, 0.55: 700_000, 0.45: 600_000 } });
  r = await bereiteFotoVor(datei(jpegKopf(4000, 3000)), { umgebung: u });
  assert.deepEqual([r.qualitaet, r.bytes, r.zielErreicht], [0.45, 600_000, false]);
});

test('bereiteFotoVor: leere Datei', async () => {
  const u = umgebung();
  await assert.rejects(bereiteFotoVor(datei(new Uint8Array(0)), { umgebung: u }), { name: 'FotoFehler', message: FOTO_MELDUNGEN.leer });
  assert.equal(u.log.length, 0);
});

test('bereiteFotoVor: Textdatei ist kein Bild', async () => {
  const u = umgebung({ voll: 'InvalidStateError', verkleinert: 'InvalidStateError', breite: 0 });
  const fehler = await bereiteFotoVor(datei(new TextEncoder().encode('kein Bild'), 'text/plain'), { umgebung: u }).catch((e) => e);
  assert.ok(fehler instanceof FotoFehler);
  assert.equal(fehler.message, FOTO_MELDUNGEN.keinBild);
  assert.equal(fehler.message, 'Die Datei ist kein Bild.');
  assert.ok(fehler.cause, 'Ursache fehlt');
});

test('bereiteFotoVor: HEIC, das das Gerät nicht lesen kann', async () => {
  const u = umgebung({ voll: 'InvalidStateError', verkleinert: 'InvalidStateError' });
  await assert.rejects(bereiteFotoVor(datei(HEIC, 'image/heic'), { umgebung: u }), { name: 'FotoFehler', message: FOTO_MELDUNGEN.format });
});

test('bereiteFotoVor: volles Dekodieren scheitert, Rückfall mit Zielgrösse', async () => {
  const u = umgebung({ voll: 'InvalidStateError' });
  const r = await bereiteFotoVor(datei(jpegKopf(4000, 3000)), { umgebung: u });
  assert.deepEqual(u.log.filter((l) => l[0] === 'bitmap').map((l) => l[1]), ['voll', [1600, 1200, 'high']]);
  assert.deepEqual([r.breite, r.hoehe, r.methode], [1600, 1200, 'bitmap-verkleinert']);
  assert.deepEqual(r.quelle, { breite: 4000, hoehe: 3000 });
  assert.equal(u.offen.size, 0);
});

test('bereiteFotoVor: 48 Megapixel werden gleich mit Zielgrösse dekodiert', async () => {
  const u = umgebung({ breite: 8000, hoehe: 6000 });
  const r = await bereiteFotoVor(datei(jpegKopf(8000, 6000)), { umgebung: u });
  assert.deepEqual(u.log.filter((l) => l[0] === 'bitmap').map((l) => l[1]), [[1600, 1200, 'high']]);
  assert.deepEqual([r.breite, r.hoehe], [1600, 1200]);
  assert.deepEqual(r.quelle, { breite: 8000, hoehe: 6000 });
});

test('bereiteFotoVor: 48 Megapixel, Gerät ignoriert die Zielgrösse, Bild wird trotzdem verkleinert', async () => {
  const u = umgebung({ breite: 8000, hoehe: 6000, verkleinert: 'ignoriert' });
  const r = await bereiteFotoVor(datei(jpegKopf(8000, 6000)), { umgebung: u });
  assert.deepEqual([r.breite, r.hoehe], [1600, 1200]);
  assert.deepEqual(u.flaechen[0].ops.find((o) => o[0] === 'drawImage'), ['drawImage', 0, 0, 1600, 1200]);
  assert.equal(u.offen.size, 0);
});

test('bereiteFotoVor: Gerät dreht erst nach dem Skalieren, zweiter Versuch mit vertauschter Grösse', async () => {
  const u = umgebung({ breite: 3000, hoehe: 4000, voll: 'InvalidStateError', nachDrehung: true });
  const r = await bereiteFotoVor(datei(EXIF6), { umgebung: u });
  const versuche = u.log.filter((l) => l[0] === 'bitmap').map((l) => l[1]);
  assert.deepEqual(versuche, ['voll', [1200, 1600, 'high'], [1600, 1200, 'high']]);
  assert.deepEqual([r.breite, r.hoehe], [1200, 1600]);
  assert.equal(u.offen.size, 0, 'verzerrtes Zwischenbild nicht geschlossen');
});

test('bereiteFotoVor: alles scheitert bei grossem Bild, verständliche Meldung', async () => {
  const u = umgebung({ breite: 8000, hoehe: 6000, voll: 'InvalidStateError', verkleinert: 'InvalidStateError', image: 'EncodingError' });
  await assert.rejects(bereiteFotoVor(datei(jpegKopf(8000, 6000)), { umgebung: u }), { name: 'FotoFehler', message: 'Das Bild ist zu gross für dieses Gerät.' });
  assert.deepEqual(u.log.map((l) => l[0]), ['bitmap', 'bitmap', 'image']);
});

test('bereiteFotoVor: ohne createImageBitmap über das Image-Element', async () => {
  const u = umgebung({ image: 'ok' });
  u.createImageBitmap = undefined;
  const r = await bereiteFotoVor(datei(jpegKopf(4000, 3000)), { umgebung: u });
  assert.deepEqual([r.breite, r.hoehe, r.methode], [1600, 1200, 'image']);
  assert.ok(u.log.some((l) => l[0] === 'image-frei'), 'Objekt-URL nicht freigegeben');
});

test('bereiteFotoVor: Kodieren scheitert, Fläche trotzdem freigegeben', async () => {
  const u = umgebung({ groessen: { 0.75: null } });
  await assert.rejects(bereiteFotoVor(datei(jpegKopf(4000, 3000)), { umgebung: u }), { name: 'FotoFehler', message: FOTO_MELDUNGEN.verarbeiten });
  assert.equal(u.flaechen[0].breite, 0);
  assert.equal(u.offen.size, 0);
});

test('bereiteFotoVor: Bild ohne Fläche (0 x 0) ergibt nie ein leeres Foto', async () => {
  const u = umgebung({ breite: 0, hoehe: 0 });
  await assert.rejects(bereiteFotoVor(datei(new Uint8Array([1, 2, 3]), 'image/svg+xml'), { umgebung: u }), { name: 'FotoFehler' });
  assert.equal(u.offen.size, 0);
});

test('bereiteFotoVor: eigene Optionen für Kante, Qualität und Zielgrösse', async () => {
  const u = umgebung({ groessen: { 0.9: 5000, 0.8: 2000 } });
  const r = await bereiteFotoVor(datei(jpegKopf(4000, 3000)), { umgebung: u, maxKante: 800, qualitaet: 0.9, maxBytes: 3000 });
  assert.deepEqual([r.breite, r.hoehe, r.qualitaet, r.bytes], [800, 600, 0.8, 2000]);
});
