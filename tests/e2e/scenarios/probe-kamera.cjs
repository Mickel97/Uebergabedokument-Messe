const assert = require('node:assert/strict');
const path = require('node:path');

const KURZ = { timeout: 15000 };

async function waehle(page, quelle, datei) {
  await page.setInputFiles(`input[data-quelle="${quelle}"]`, datei);
}

async function ergebnis(page) {
  const el = page.locator('#kamera-ergebnis');
  await el.waitFor(KURZ);
  const a = (n) => el.getAttribute(n);
  return {
    breite: Number(await a('data-breite')),
    hoehe: Number(await a('data-hoehe')),
    bytes: Number(await a('data-bytes')),
    methode: await a('data-methode'),
    quelleBreite: Number(await a('data-quelle-breite')),
    quelleHoehe: Number(await a('data-quelle-hoehe')),
    qualitaet: Number(await a('data-qualitaet')),
    versuche: Number(await a('data-versuche')),
    zielErreicht: await a('data-ziel-erreicht'),
  };
}

module.exports = {
  name: 'probe-kamera',
  async run({ browser, baseUrl, root }) {
    const fixture = path.join(root, 'tests/fixtures/exif6_4000x3000.jpg');
    const kontext = () => browser.newContext({ viewport: { width: 390, height: 844 } });

    // Beide Eingänge: Kamera (mit capture) und Galerie (ohne capture)
    let context = await kontext();
    let page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(`${baseUrl}#probe`);
    await page.locator('#probe-kamera').waitFor();
    assert.equal(await page.locator('input[data-quelle="aufnehmen"][capture="environment"]').count(), 1);
    assert.equal(await page.locator('input[data-quelle="waehlen"]').count(), 1);
    assert.equal(await page.locator('input[data-quelle="waehlen"][capture]').count(), 0);

    // EXIF-Orientierung 6: gespeichert ist 4000 x 3000, angezeigt hochkant 3000 x 4000
    await waehle(page, 'waehlen', fixture);
    let r = await ergebnis(page);
    assert.equal(r.methode, 'bitmap');
    assert.deepEqual([r.quelleBreite, r.quelleHoehe], [3000, 4000]);
    assert.deepEqual([r.breite, r.hoehe], [1200, 1600]);
    assert.ok(r.bytes < 500 * 1024, `Foto ${r.bytes} Bytes, Ziel unter 500 KB`);
    assert.deepEqual([r.qualitaet, r.versuche, r.zielErreicht], [0.75, 1, 'true']);

    // Zielgrösse: ist die erste Stufe zu schwer, sinkt die Qualität stufenweise (Safari erzeugt bei 0.75 rund 767 KB je Foto)
    const stufen = await page.evaluate(async () => {
      const { makeTestPhoto, shrinkImage } = await import('./js/probe/photos.js');
      const foto = await makeTestPhoto(0);
      const ohne = await shrinkImage(foto, { maxEdge: 1600, quality: 0.75 });
      const mit = await shrinkImage(foto, { maxEdge: 1600, quality: 0.75, maxBytes: Math.round(ohne.blob.size * 0.6) });
      return { ohne: ohne.blob.size, mit: mit.blob.size, qualitaet: mit.qualitaet, versuche: mit.versuche, ziel: mit.zielErreicht };
    });
    assert.ok(stufen.versuche > 1, `Qualität wurde nicht gesenkt (${stufen.versuche} Versuch)`);
    assert.ok(stufen.qualitaet < 0.75);
    assert.ok(stufen.mit < stufen.ohne, `Datei nicht kleiner: ${stufen.mit} gegen ${stufen.ohne}`);
    await context.close();

    // Rückfall über das Image-Element, wenn createImageBitmap fehlt
    context = await kontext();
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.addInitScript(() => {
      window.createImageBitmap = undefined;
    });
    await page.goto(`${baseUrl}#probe`);
    await waehle(page, 'aufnehmen', fixture);
    r = await ergebnis(page);
    assert.equal(r.methode, 'image');
    assert.deepEqual([r.breite, r.hoehe], [1200, 1600]);
    await context.close();

    // Kaputte Datei: sichtbare Meldung, Seite bleibt bedienbar
    context = await kontext();
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(`${baseUrl}#probe`);
    await page.setInputFiles('input[data-quelle="waehlen"]', { name: 'kaputt.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('das ist kein Bild') });
    const meldung = page.locator('#kamera-fehler');
    await meldung.waitFor(KURZ);
    assert.equal(await meldung.getAttribute('role'), 'alert');
    assert.match(await meldung.textContent(), /Bild konnte nicht gelesen werden/);
    await page.getByRole('button', { name: 'Löschen' }).click();
    await context.close();
  },
};
