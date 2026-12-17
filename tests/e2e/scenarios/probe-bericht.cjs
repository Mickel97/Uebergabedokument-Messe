const assert = require('node:assert/strict');

async function bericht(page) {
  await page.getByRole('button', { name: 'Testbericht kopieren' }).click();
  return JSON.parse(await page.locator('#bericht-text').inputValue());
}

module.exports = {
  name: 'probe-bericht',
  async run({ browser, baseUrl }) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    let page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(`${baseUrl}#probe`);
    await page.getByRole('button', { name: '20 Testbilder erzeugen und speichern' }).click();
    await page.locator('#fotos-status', { hasText: '20 Bilder gespeichert' }).waitFor({ timeout: 90000 });
    await page.close();

    // App-Neustart: neuer Tab im selben Profil (Sitzungsspeicher leer, lokaler Speicher bleibt)
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(`${baseUrl}#probe`);
    await page.locator('#probe-fotos').waitFor();
    let b = await bericht(page);
    assert.equal(b.fotos.gespeichert.anzahl, 20, 'Bericht hat den Neustart nicht überlebt');
    assert.equal(typeof b.geraet.standalone, 'boolean');

    // Zurücksetzen leert den Bericht, das Gerät wird danach neu erfasst
    await page.getByRole('button', { name: 'Bericht zurücksetzen' }).click();
    b = await bericht(page);
    assert.equal(b.fotos, undefined, 'Fotoergebnis nach dem Zurücksetzen noch da');
    assert.equal(typeof b.geraet.standalone, 'boolean', 'Gerätedaten gingen verloren');
    await context.close();
  },
};
