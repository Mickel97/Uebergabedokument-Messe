// js/foto.js im echten Browser: erzeugte Testbilder (Canvas) und die EXIF-Datei aus tests/fixtures.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

// Grobe Messung: Arbeitsspeicher (RSS) aller Chromium-Prozesse in MB, nur unter Linux, sonst null
function chromiumRss() {
  try {
    const zeilen = execFileSync('ps', ['-eo', 'rss=,args='], { encoding: 'utf8' }).split('\n');
    return zeilen.filter((z) => /chrom|headless_shell/i.test(z) && !/ps -eo/.test(z)).reduce((s, z) => s + Number(z.trim().split(/\s+/)[0] || 0), 0) / 1024;
  } catch {
    return null;
  }
}
const mb = (x) => (x === null ? 'unbekannt' : `${Math.round(x)} MB`);

const ZIEL = 350 * 1024;

module.exports = {
  name: 'foto-verkleinern',
  async run({ browser, baseUrl }) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    await page.goto(`${baseUrl}robots.txt`);
    const cdp = await context.newCDPSession(page);
    const heap = async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      const { metrics } = await cdp.send('Performance.getMetrics');
      return metrics.find((m) => m.name === 'JSHeapUsedSize').value;
    };
    await cdp.send('Performance.enable');

    // Hilfen im Browser: Testbild mit Rauschen (wie Handyfotos), Ergebnis wieder dekodieren und Pixel lesen
    await page.evaluate(async () => {
      const m = await import('./js/foto.js');
      window.__foto = m;
      window.__testbild = async (breite, hoehe, { typ = 'image/jpeg', qualitaet = 0.92, transparent = false } = {}) => {
        const c = new OffscreenCanvas(breite, hoehe);
        const ctx = c.getContext('2d');
        if (!transparent) {
          ctx.fillStyle = '#7a8fa6';
          ctx.fillRect(0, 0, breite, hoehe);
        }
        let z = 12345;
        const zufall = () => ((z = (z * 1664525 + 1013904223) >>> 0) / 4294967296);
        for (let i = 0; i < 120; i++) {
          ctx.fillStyle = `hsla(${Math.round(zufall() * 360)}, 70%, 50%, 0.8)`;
          ctx.fillRect(breite * (0.15 + zufall() * 0.6), hoehe * (0.15 + zufall() * 0.6), breite * 0.08, hoehe * 0.08);
        }
        if (!transparent) {
          const k = new OffscreenCanvas(256, 256);
          const kc = k.getContext('2d');
          const d = kc.createImageData(256, 256);
          for (let i = 0; i < d.data.length; i += 4) {
            d.data[i] = d.data[i + 1] = d.data[i + 2] = zufall() * 255;
            d.data[i + 3] = 30;
          }
          kc.putImageData(d, 0, 0);
          ctx.fillStyle = ctx.createPattern(k, 'repeat');
          ctx.fillRect(0, 0, breite, hoehe);
        }
        const blob = await c.convertToBlob({ type: typ, quality: qualitaet });
        c.width = c.height = 0;
        return new File([blob], typ === 'image/png' ? 'bild.png' : 'bild.jpg', { type: typ });
      };
      window.__pixel = async (data, punkte) => {
        const bm = await createImageBitmap(new Blob([data], { type: 'image/jpeg' }));
        const c = new OffscreenCanvas(bm.width, bm.height);
        const ctx = c.getContext('2d');
        ctx.drawImage(bm, 0, 0);
        const r = punkte.map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data.slice(0, 3)]);
        const groesse = { breite: bm.width, hoehe: bm.height };
        bm.close();
        c.width = c.height = 0;
        return { ...groesse, pixel: r };
      };
      window.__ist = (data) => {
        const b = new Uint8Array(data);
        return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9;
      };
    });

    // 1. Querformat 4000 x 3000 mit Rauschen: 1600 x 1200, unter 350 KB oder an der kleinsten Stufe
    const quer = await page.evaluate(async () => {
      const datei = await window.__testbild(4000, 3000);
      const t0 = performance.now();
      const r = await window.__foto.bereiteFotoVor(datei);
      const pruef = await window.__pixel(r.data, [[800, 600]]);
      return { ...r, data: undefined, ms: performance.now() - t0, istArrayBuffer: r.data instanceof ArrayBuffer, istJpeg: window.__ist(r.data), echt: pruef, eingang: datei.size };
    });
    assert.ok(quer.istArrayBuffer, 'data ist kein ArrayBuffer');
    assert.ok(quer.istJpeg, 'kein vollständiges JPEG');
    assert.deepEqual([quer.breite, quer.hoehe, quer.typ], [1600, 1200, 'image/jpeg']);
    assert.deepEqual([quer.echt.breite, quer.echt.hoehe], [1600, 1200]);
    assert.deepEqual(quer.quelle, { breite: 4000, hoehe: 3000 });
    assert.ok(quer.bytes <= ZIEL || quer.qualitaet === 0.45, `${quer.bytes} Bytes bei Qualität ${quer.qualitaet}`);
    // 1b. Sehr detailreiches Bild: Qualitätsleiter läuft bis zur kleinsten Stufe, bytes ehrlich gemeldet
    const fein = await page.evaluate(async () => {
      const c = new OffscreenCanvas(1600, 1200);
      const ctx = c.getContext('2d');
      const d = ctx.createImageData(1600, 1200);
      let z = 99;
      for (let i = 0; i < d.data.length; i++) d.data[i] = (i & 3) === 3 ? 255 : ((z = (z * 1664525 + 1013904223) >>> 0) >>> 24);
      ctx.putImageData(d, 0, 0);
      const datei = await c.convertToBlob({ type: 'image/png' });
      const r = await window.__foto.bereiteFotoVor(datei);
      return { ...r, data: undefined, laenge: r.data.byteLength };
    });
    assert.equal(fein.qualitaet, 0.45);
    assert.equal(fein.zielErreicht, false);
    assert.ok(fein.bytes > ZIEL);
    assert.equal(fein.bytes, fein.laenge);
    console.log(`  Reines Rauschen 1600x1200: ${Math.round(fein.bytes / 1024)} KB an der kleinsten Stufe 0.45 (Ziel nicht erreicht)`);
    console.log(`  Querformat 4000x3000 (${Math.round(quer.eingang / 1024)} KB): ${Math.round(quer.bytes / 1024)} KB, Qualität ${quer.qualitaet}, ${Math.round(quer.ms)} ms`);

    // 2. EXIF-Drehung 6: rohe Pixel 4000 x 3000, aufrecht hochkant; die schwarze Markierung (roh oben links) liegt nun oben rechts
    const exif = await page.evaluate(async () => {
      const blob = await (await fetch('./tests/fixtures/exif6_4000x3000.jpg')).blob();
      const r = await window.__foto.bereiteFotoVor(new File([blob], 'exif6.jpg', { type: 'image/jpeg' }));
      const pruef = await window.__pixel(r.data, [[1190, 10], [10, 10]]);
      return { ...r, data: undefined, pruef };
    });
    assert.deepEqual([exif.breite, exif.hoehe], [1200, 1600], 'Hochformat nicht aufrecht');
    assert.ok(exif.breite < exif.hoehe);
    assert.deepEqual([exif.pruef.breite, exif.pruef.hoehe], [1200, 1600]);
    assert.deepEqual(exif.quelle, { breite: 3000, hoehe: 4000 });
    const [obenRechts, obenLinks] = exif.pruef.pixel;
    assert.ok(Math.max(...obenRechts) < 60, `Markierung nicht oben rechts: ${obenRechts}`);
    assert.ok(Math.max(...obenLinks) > 60, `oben links unerwartet dunkel: ${obenLinks}`);

    // 3. 48 Megapixel (8000 x 6000): 1600 x 1200, Zeit und Speicher grob messen
    const vorher = await heap();
    const rssVorher = chromiumRss();
    const gross = await page.evaluate(async () => {
      const t0 = performance.now();
      const datei = await window.__testbild(8000, 6000, { qualitaet: 0.85 });
      const t1 = performance.now();
      const r = await window.__foto.bereiteFotoVor(datei);
      return { ...r, data: undefined, istJpeg: window.__ist(r.data), msErzeugen: t1 - t0, ms: performance.now() - t1, eingang: datei.size };
    });
    const nachher = await heap();
    const rssNachher = chromiumRss();
    assert.ok(gross.istJpeg);
    assert.deepEqual([gross.breite, gross.hoehe], [1600, 1200]);
    assert.deepEqual(gross.quelle, { breite: 8000, hoehe: 6000 });
    assert.equal(gross.methode, 'bitmap-verkleinert', 'grosses Bild nicht direkt mit Zielgrösse dekodiert');
    console.log(`  48 MP (${(gross.eingang / 1048576).toFixed(1)} MB): ${Math.round(gross.bytes / 1024)} KB, ${Math.round(gross.ms)} ms, JS-Heap ${((nachher - vorher) / 1048576).toFixed(1)} MB Zuwachs, RSS Chromium ${mb(rssVorher)} auf ${mb(rssNachher)}`);

    // 4. Fehlerfälle mit deutscher Meldung
    const fehler = await page.evaluate(async () => {
      const versuch = async (datei) => {
        try {
          await window.__foto.bereiteFotoVor(datei);
          return 'kein Fehler';
        } catch (e) {
          return { name: e.name, message: e.message, istFotoFehler: e instanceof window.__foto.FotoFehler };
        }
      };
      const heic = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63, 0, 0, 0, 0, 0x6d, 0x69, 0x66, 0x31, 1, 2, 3, 4]);
      return {
        text: await versuch(new File(['Das ist eine Notiz.'], 'notiz.txt', { type: 'text/plain' })),
        textAlsJpg: await versuch(new File(['das ist kein Bild'], 'kaputt.jpg', { type: 'image/jpeg' })),
        leer: await versuch(new File([], 'leer.jpg', { type: 'image/jpeg' })),
        heic: await versuch(new File([heic], 'foto.heic', { type: 'image/heic' })),
      };
    });
    assert.deepEqual(fehler.text, { name: 'FotoFehler', message: 'Die Datei ist kein Bild.', istFotoFehler: true });
    assert.deepEqual(fehler.textAlsJpg, { name: 'FotoFehler', message: 'Die Datei ist kein Bild.', istFotoFehler: true });
    assert.deepEqual(fehler.leer, { name: 'FotoFehler', message: 'Die Datei ist leer.', istFotoFehler: true });
    assert.equal(fehler.heic.name, 'FotoFehler');
    assert.equal(fehler.heic.message, 'Dieses Bildformat kann das Gerät nicht lesen.');

    // 5. PNG mit Transparenz: JPEG mit weissen Ecken, nicht schwarz
    const png = await page.evaluate(async () => {
      const datei = await window.__testbild(2000, 1500, { typ: 'image/png', transparent: true });
      const r = await window.__foto.bereiteFotoVor(datei);
      return { ...r, data: undefined, istJpeg: window.__ist(r.data), pruef: await window.__pixel(r.data, [[2, 2], [1597, 2], [2, 1197], [1597, 1197]]) };
    });
    assert.ok(png.istJpeg);
    assert.deepEqual([png.breite, png.hoehe], [1600, 1200]);
    for (const p of png.pruef.pixel) assert.ok(Math.min(...p) > 240, `Ecke nicht hell: ${p}`);

    // 6. Zehn Fotos nacheinander füllen den Speicher nicht
    const basis = await heap();
    const rssBasis = chromiumRss();
    const zehn = await page.evaluate(async () => {
      const datei = await window.__testbild(4000, 3000);
      const t0 = performance.now();
      let summe = 0;
      for (let i = 0; i < 10; i++) summe += (await window.__foto.bereiteFotoVor(datei)).bytes;
      return { summe, ms: performance.now() - t0 };
    });
    const danach = await heap();
    const rssDanach = chromiumRss();
    const zuwachs = (danach - basis) / 1048576;
    console.log(`  10 Fotos nacheinander: ${Math.round(zehn.ms)} ms, zusammen ${(zehn.summe / 1048576).toFixed(1)} MB, JS-Heap ${zuwachs.toFixed(1)} MB Zuwachs, RSS Chromium ${mb(rssBasis)} auf ${mb(rssDanach)}`);
    if (rssBasis !== null) assert.ok(rssDanach - rssBasis < 300, `RSS wächst um ${mb(rssDanach - rssBasis)}`);
    assert.ok(zuwachs < 20, `JS-Heap wächst um ${zuwachs.toFixed(1)} MB`);

    // 7. Rückfall über das Image-Element ohne createImageBitmap, EXIF bleibt aufrecht
    const ohneBitmap = await page.evaluate(async () => {
      const blob = await (await fetch('./tests/fixtures/exif6_4000x3000.jpg')).blob();
      const r = await window.__foto.bereiteFotoVor(blob, { umgebung: { createImageBitmap: undefined } });
      return { ...r, data: undefined };
    });
    assert.deepEqual([ohneBitmap.breite, ohneBitmap.hoehe, ohneBitmap.methode], [1200, 1600, 'image']);

    // 7b. Volles Dekodieren scheitert (wie auf iOS bei grossen Bildern): Rückfall mit Zielgrösse, EXIF bleibt aufrecht und unverzerrt
    const rueckfall = await page.evaluate(async () => {
      const blob = await (await fetch('./tests/fixtures/exif6_4000x3000.jpg')).blob();
      const aufrufe = [];
      const nurMitZielgroesse = async (quelle, o = {}) => {
        aufrufe.push('resizeWidth' in o ? [o.resizeWidth, o.resizeHeight] : 'voll');
        if (!('resizeWidth' in o)) throw new DOMException('zu gross', 'InvalidStateError');
        return createImageBitmap(quelle, o);
      };
      const r = await window.__foto.bereiteFotoVor(blob, { umgebung: { createImageBitmap: nurMitZielgroesse, ladeImage: undefined } });
      return { ...r, data: undefined, aufrufe, pruef: await window.__pixel(r.data, [[1190, 10], [10, 10], [600, 800]]) };
    });
    assert.deepEqual(rueckfall.aufrufe, ['voll', [1200, 1600]]);
    assert.deepEqual([rueckfall.breite, rueckfall.hoehe, rueckfall.methode], [1200, 1600, 'bitmap-verkleinert']);
    assert.deepEqual(rueckfall.quelle, { breite: 3000, hoehe: 4000 });
    assert.ok(Math.max(...rueckfall.pruef.pixel[0]) < 60, `Markierung nicht oben rechts: ${rueckfall.pruef.pixel[0]}`);
    assert.ok(Math.max(...rueckfall.pruef.pixel[1]) > 60);

    // 7c. Alle Wege scheitern bei 48 MP: Meldung statt leerem Foto
    const alles = await page.evaluate(async () => {
      const datei = await window.__testbild(8000, 6000, { qualitaet: 0.5 });
      const nein = async () => { throw new DOMException('zu gross', 'InvalidStateError'); };
      try {
        await window.__foto.bereiteFotoVor(datei, { umgebung: { createImageBitmap: nein, ladeImage: nein } });
        return 'kein Fehler';
      } catch (e) {
        return `${e.name}: ${e.message}`;
      }
    });
    assert.equal(alles, 'FotoFehler: Das Bild ist zu gross für dieses Gerät.');

    // 8. Die Probe nutzt weiter dieselben Funktionen
    const probe = await page.evaluate(async () => {
      const p = await import('./js/probe/photos.js');
      return p.shrinkImage === window.__foto.shrinkImage && p.fitLongEdge === window.__foto.fitLongEdge;
    });
    assert.ok(probe, 'Probe importiert nicht aus js/foto.js');
    await context.close();
  },
};
