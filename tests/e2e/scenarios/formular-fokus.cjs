// Fokus und Scrollen: Der verzögerte «Feld sichtbar halten»-Scroll darf nie zu einem Feld zurückspringen,
// das nicht mehr fokussiert ist (sonst reisst er die Seite mitten im Unterschreiben weg).
const assert = require('node:assert/strict');

module.exports = {
  name: 'formular-fokus',
  async run({ browser, baseUrl }) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(`${baseUrl}#protokoll`);
    await page.locator('#standdaten').waitFor();

    // Feld oben fokussieren (startet den verzögerten Scroll), sofort nach unten wechseln und dort bleiben
    await page.locator('#f-messe').focus();
    await page.evaluate(() => {
      document.querySelector('#pdf-erstellen').focus();
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    const y = await page.evaluate(() => Math.round(scrollY));
    assert.ok(y > 1000, `Seite nicht nach unten gescrollt (${y})`);
    await page.waitForTimeout(700); // länger als die Verzögerung von 350 ms
    const spaeter = await page.evaluate(() => Math.round(scrollY));
    assert.equal(spaeter, y, `Seite sprang von ${y} nach ${spaeter}: Scroll zu einem Feld ohne Fokus`);

    // Das fokussierte Feld bleibt über der Tastatur sichtbar (Verhalten bleibt erhalten)
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator('#f-messe').focus();
    await page.evaluate(() => {
      const el = document.querySelector('#f-messe');
      el.style.marginTop = '2000px'; // Feld liegt nach dem Fokus ausserhalb des Bildschirms
    });
    await page.waitForTimeout(700);
    const sichtbar = await page.locator('#f-messe').evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight;
    });
    assert.equal(sichtbar, true, 'Fokussiertes Feld wurde nicht sichtbar gemacht');
    await context.close();
  },
};
