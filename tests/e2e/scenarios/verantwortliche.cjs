// Verantwortlich bei einem Mangel: Personen von EVENOMENT mit Mobilnummer in der Auswahl, im Protokoll und im PDF.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ERWARTET = [
  '', 'EVENOMENT AG',
  'Michael Leu, 079 333 21 16', 'Dominic Zajmalowski, 079 887 00 61', 'Joel Seidel, 079 922 70 54', 'Patric Walther, 079 881 08 91',
  'Thomas Graber, 079 920 06 80', 'Patrick Britt, 079 859 56 75', 'Stefan Rutishauser', 'Yannic Walther, 079 917 71 58', 'Benjamin Lauper, 079 608 54 53',
  'Subunternehmer EVENOMENT', 'Vom Kunden bestimmter Lieferant (AGB 6.5)', 'Kunde', 'Messeplatz',
  '__andere__', // «Andere, von Hand eintragen»: öffnet ein Textfeld, wird nie gespeichert
];

module.exports = {
  name: 'verantwortliche',
  async run({ browser, baseUrl }) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'verantw-'));
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: true });
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    await page.addInitScript(() => { window.__uebergabeTest = { autosaveMs: 150, flushMs: 1500 }; });
    await page.goto(`${baseUrl}#neu`);
    await page.locator('#standdaten').waitFor();

    // Auswahl: Altformular unverändert, die neun Personen direkt nach «EVENOMENT AG», Standard bleibt «EVENOMENT AG»
    await page.getByRole('button', { name: '+ Mangel erfassen' }).click();
    await page.getByRole('button', { name: '+ Mangel erfassen' }).click();
    const karten = page.locator('.mangel');
    const auswahl = karten.nth(0).locator('select[data-feld="verantw"]');
    assert.deepEqual(await auswahl.locator('option').evaluateAll((os) => os.map((o) => o.value)), ERWARTET);
    assert.equal(await auswahl.inputValue(), 'EVENOMENT AG');
    assert.equal(await karten.nth(0).locator('.verantw-pdf').isVisible(), false, 'Hinweis ohne Person sichtbar');

    // Wählen: Name und Nummer werden im Protokoll gespeichert
    await auswahl.selectOption('Dominic Zajmalowski, 079 887 00 61');
    assert.equal(await karten.nth(0).locator('.verantw-pdf').textContent(), 'Im PDF steht: Dominic Zajmalowski, 079 887 00 61');
    await karten.nth(0).locator('[data-feld="text"]').fill('Kante beschädigt');
    await karten.nth(1).locator('select[data-feld="verantw"]').selectOption('Stefan Rutishauser');
    await karten.nth(1).locator('[data-feld="text"]').fill('Kabel liegt offen');
    await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
    const gespeichert = await page.evaluate(async () => {
      const { createDb } = await import('./js/db.js');
      const db = createDb();
      try { return (await db.ladeAktuellenEntwurf()).maengel.map((m) => m.verantw); } finally { db.schliesse(); }
    });
    assert.deepEqual(gespeichert, ['Dominic Zajmalowski, 079 887 00 61', 'Stefan Rutishauser']);

    // Nach dem Neuladen steht die Auswahl noch da
    await page.reload();
    await page.locator('#standdaten').waitFor();
    assert.equal(await page.locator('.mangel').nth(0).locator('select[data-feld="verantw"]').inputValue(), 'Dominic Zajmalowski, 079 887 00 61');
    assert.equal(await page.locator('.mangel').nth(1).locator('select[data-feld="verantw"]').inputValue(), 'Stefan Rutishauser');
    assert.equal(await page.locator('.mangel').nth(0).locator('.verantw-pdf').textContent(), 'Im PDF steht: Dominic Zajmalowski, 079 887 00 61');
    assert.equal(await page.locator('.mangel').nth(1).locator('.verantw-pdf').textContent(), 'Im PDF steht: Stefan Rutishauser');
    // wieder «EVENOMENT AG»: der Hinweis verschwindet
    await page.locator('.mangel').nth(1).locator('select[data-feld="verantw"]').selectOption('EVENOMENT AG');
    assert.equal(await page.locator('.mangel').nth(1).locator('.verantw-pdf').isVisible(), false);
    await page.locator('.mangel').nth(1).locator('select[data-feld="verantw"]').selectOption('Stefan Rutishauser');

    // PDF: Name und Nummer, die Nummer bleibt zusammen, Stefan Rutishauser nur mit Namen
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte').waitFor({ state: 'visible' });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#pdf-laden').click()]);
    const pdf = path.join(tmp, 'v.pdf');
    await dl.saveAs(pdf);
    const text = execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8' });
    assert.match(text, /Dominic Zajmalowski,\s*\n\s*079 887 00 61\n/, 'Nummer bricht mitten durch oder fehlt');
    assert.match(text, /Stefan Rutishauser\n/, 'Name fehlt oder trägt eine Nummer');
    assert.ok(!text.includes('079 311 17 52'), 'private Nummer im PDF');
    await context.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  },
};
