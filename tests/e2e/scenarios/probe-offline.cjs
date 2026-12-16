const assert = require('node:assert/strict');
const path = require('node:path');

module.exports = {
  name: 'probe-offline',
  async run({ browser, baseUrl, root }) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const fehlgeschlagen = [];
    page.on('requestfailed', (r) => fehlgeschlagen.push(r.url()));

    await page.goto(baseUrl);
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller);
    await context.setOffline(true);

    // Probe-Seite im Flugmodus: neu laden, alles kommt aus dem Cache
    await page.evaluate(() => {
      location.hash = 'probe';
    });
    await page.reload();
    await page.locator('#probe-fotos').waitFor();
    await page.locator('#probe-kamera').waitFor();

    // Speichern und Prüfen funktionieren ohne Netz
    await page.getByRole('button', { name: '20 Testbilder erzeugen und speichern' }).click();
    await page.locator('#fotos-status', { hasText: '20 Bilder gespeichert' }).waitFor({ timeout: 90000 });
    await page.getByRole('button', { name: 'Nach Neustart prüfen' }).click();
    await page.locator('#fotos-status', { hasText: '20 von 20 unverändert' }).waitFor();

    // PDF mit den gespeicherten Fotos ohne Netz: pdfmake, Schriften und Briefbogen kommen aus dem Cache
    await page.getByRole('button', { name: 'PDF erstellen' }).click();
    const pdf = page.locator('#pdf-ergebnis');
    await pdf.waitFor({ timeout: 60000 });
    assert.ok(Number(await pdf.getAttribute('data-bytes')) > 100000, 'PDF offline zu klein oder leer');
    assert.equal(await page.getByRole('button', { name: 'Teilen' }).isEnabled(), true, 'Teilen nach «PDF erstellen» nicht aktiv');

    // Verkleinern ohne Netz
    await page.setInputFiles('input[data-quelle="waehlen"]', path.join(root, 'tests/fixtures/exif6_4000x3000.jpg'));
    await page.locator('#kamera-ergebnis').waitFor();

    assert.deepEqual(fehlgeschlagen, [], `Fehlgeschlagene Anfragen offline: ${fehlgeschlagen.join(', ')}`);
    await context.close();
  },
};
