const assert = require('node:assert/strict');

module.exports = {
  name: 'probe-teilen',
  async run({ browser, baseUrl }) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    // Teilen-Menü nachgebildet: canShare ja, share dauert, ein zweiter Aufruf währenddessen scheitert wie im Browser
    await page.addInitScript(() => {
      window.__shareAufrufe = 0;
      let offen = false;
      navigator.canShare = () => true;
      navigator.share = () => {
        window.__shareAufrufe += 1;
        if (offen) {
          const e = new Error('Ein Teilen-Vorgang läuft bereits.');
          e.name = 'InvalidStateError';
          return Promise.reject(e);
        }
        offen = true;
        return new Promise((ok) => setTimeout(() => { offen = false; ok(); }, 500));
      };
    });
    let downloads = 0;
    page.on('download', () => { downloads += 1; });
    await page.goto(`${baseUrl}#probe`);
    await page.getByRole('button', { name: 'PDF erstellen' }).click();
    await page.locator('#pdf-ergebnis').waitFor({ timeout: 60000 });

    // Doppeltipp auf «Teilen»: nur ein Aufruf, kein Download, Ergebnis «shared»
    await page.getByRole('button', { name: 'Teilen' }).dblclick();
    await page.getByText('PDF an das Teilen-Menü übergeben.').waitFor();
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__shareAufrufe), 1, 'share wurde mehrfach aufgerufen');
    assert.equal(downloads, 0, 'Doppeltipp löste einen Download aus');
    await page.getByRole('button', { name: 'Testbericht kopieren' }).click();
    const bericht = JSON.parse(await page.locator('#bericht-text').inputValue());
    assert.equal(bericht.share.ergebnis, 'shared');
    assert.equal(await page.getByRole('button', { name: 'Teilen' }).isEnabled(), true, 'Teilen nach dem Vorgang wieder aktiv');
    await context.close();
  },
};
