// Szenario «offline»: Nach dem ersten Laden läuft die App ohne Netz (Flugmodus in der Messehalle).
const assert = require('node:assert/strict');

module.exports = {
  name: 'offline',
  async run({ browser, baseUrl }) {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.goto(baseUrl);
      await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller !== null, null, {
        timeout: 15000,
      });
      // Warten, bis der Worker aktiv ist und der Precache vollständig.
      await page.evaluate(() => navigator.serviceWorker.ready);

      await context.setOffline(true);
      const netzWeg = await page.evaluate(() => fetch('sw.js?netztest=' + Date.now(), { cache: 'no-store' }).then(
        () => false,
        () => true,
      ));
      assert.ok(netzWeg, 'Offline-Modus greift nicht, Test wäre ohne Aussage');

      await page.reload();
      await page.waitForSelector('h1:visible');
      assert.equal((await page.locator('h1:visible').textContent()).trim(), 'Standübergabeprotokoll');

      const logo = await page.evaluate(async () => {
        const r = await fetch('assets/img/logo.png');
        const b = await r.blob();
        return { ok: r.ok, type: b.type || r.headers.get('content-type'), bytes: b.size };
      });
      assert.ok(logo.ok, 'Logo offline nicht erreichbar');
      assert.match(logo.type, /^image\/png/);
      assert.ok(logo.bytes > 1000, `Logo zu klein (${logo.bytes} Bytes)`);

      const schriften = await page.evaluate(async () => {
        await Promise.all([...document.fonts].map((f) => f.load().catch(() => f)));
        return [...document.fonts].map((f) => `${f.family.replace(/"/g, '')} ${f.weight} ${f.status}`);
      });
      assert.ok(schriften.includes('Reem Kufi 700 loaded'), `Schrift offline nicht geladen: ${schriften.join(', ')}`);

      // Start vom Home-Bildschirm mit Zusatz in der Adresse: fällt auf index.html zurück.
      await page.goto(baseUrl + '?quelle=homescreen');
      await page.waitForSelector('h1:visible');
      assert.equal((await page.locator('h1:visible').textContent()).trim(), 'Standübergabeprotokoll');
    } finally {
      await context.close();
    }
  },
};
