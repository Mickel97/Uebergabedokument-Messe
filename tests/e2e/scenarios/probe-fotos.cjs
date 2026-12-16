const assert = require('node:assert/strict');

module.exports = {
  name: 'probe-fotos',
  async run({ browser, baseUrl }) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(`${baseUrl}#probe`);

    await page.getByRole('button', { name: '20 Testbilder erzeugen und speichern' }).click();
    await page.locator('#fotos-status', { hasText: '20 Bilder gespeichert' }).waitFor({ timeout: 90000 });

    // «Neustart»: Seite neu laden, die Bilder müssen unverändert in IndexedDB liegen
    await page.reload();
    await page.getByRole('button', { name: 'Nach Neustart prüfen' }).click();
    await page.locator('#fotos-status', { hasText: '20 von 20 unverändert' }).waitFor();

    // Löschen leert den Speicher
    await page.getByRole('button', { name: 'Löschen' }).click();
    await page.getByRole('button', { name: 'Nach Neustart prüfen' }).click();
    await page.locator('#fotos-status', { hasText: 'Keine Testbilder gespeichert.' }).waitFor();

    // Gerätebericht kann kopiert werden (Rückfall: Textfeld) und enthält die Fotodaten
    await page.getByRole('button', { name: 'Testbericht kopieren' }).click();
    const bericht = await page.locator('#bericht-text').inputValue();
    const json = JSON.parse(bericht);
    assert.equal(typeof json.geraet.standalone, 'boolean');
    assert.equal(json.fotos.geprueft.unveraendert, 0);
    await context.close();
  },
};
