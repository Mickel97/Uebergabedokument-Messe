// Verantwortlich bei einem Mangel: Personen von EVENOMENT mit Mobilnummer in der Auswahl, im Protokoll und im PDF.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { bearbeiteMangel, karte, leseMangel, neuerMangel } = require('../lib/maengel.cjs');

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
    await neuerMangel(page, async (f, wurzel) => {
      const auswahl = f('verantw');
      assert.deepEqual(await auswahl.locator('option').evaluateAll((os) => os.map((o) => o.value)), ERWARTET);
      assert.equal(await auswahl.inputValue(), 'EVENOMENT AG');
      assert.equal(await wurzel.locator('.verantw-pdf').isVisible(), false, 'Hinweis ohne Person sichtbar');

      // Wählen: Name und Nummer werden im Protokoll gespeichert
      await auswahl.selectOption('Dominic Zajmalowski, 079 887 00 61');
      assert.equal(await wurzel.locator('.verantw-pdf').textContent(), 'Im PDF steht: Dominic Zajmalowski, 079 887 00 61');
      await f('text').fill('Kante beschädigt');
    });
    await neuerMangel(page, async (f) => {
      await f('verantw').selectOption('Stefan Rutishauser');
      await f('text').fill('Kabel liegt offen');
    });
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
    assert.equal((await leseMangel(page, 0)).verantw, 'Dominic Zajmalowski, 079 887 00 61');
    assert.equal((await leseMangel(page, 1)).verantw, 'Stefan Rutishauser');
    assert.equal(await karte(page, 0).locator('.verantw-pdf').textContent(), 'Im PDF steht: Dominic Zajmalowski, 079 887 00 61');
    assert.equal(await karte(page, 1).locator('.verantw-pdf').textContent(), 'Im PDF steht: Stefan Rutishauser');
    // wieder «EVENOMENT AG»: der Hinweis verschwindet
    await bearbeiteMangel(page, 1, async (f, wurzel) => {
      await f('verantw').selectOption('EVENOMENT AG');
      assert.equal(await wurzel.locator('.verantw-pdf').isVisible(), false);
    });
    await bearbeiteMangel(page, 1, (f) => f('verantw').selectOption('Stefan Rutishauser'));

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
