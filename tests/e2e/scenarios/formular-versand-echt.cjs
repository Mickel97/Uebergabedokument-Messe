// Formular mit dem echten PDF: ausgefülltes Beispiel, PDF erstellen, herunterladen, Inhalt mit poppler prüfen, offline wiederholen.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DATEI = '261217_Probemesse-2027_Muster-AG_Übergabeprotokoll.pdf';

function pdftotext(datei) {
  return execFileSync('pdftotext', ['-layout', datei, '-'], { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
}

async function seed(page, baseUrl) {
  await page.goto(baseUrl);
  await page.evaluate(async () => {
    const { createDb } = await import('./js/db.js');
    const fx = await import('./tests/fixtures/beispiel.js');
    const db = createDb();
    await db.speichere(fx.beispielProtokoll());
    db.schliesse();
  });
  await page.goto(`${baseUrl}#protokoll`);
  await page.locator('#standdaten').waitFor();
}

async function erstelleUndLade(page, ziel) {
  await page.locator('#pdf-erstellen').click();
  await page.locator('#pdf-karte').waitFor({ state: 'visible', timeout: 60000 });
  assert.equal(await page.locator('#pdf-fehler').isVisible(), false, `PDF-Fehler: ${await page.locator('#pdf-fehler').textContent()}`);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#pdf-laden').click()]);
  await download.saveAs(ziel);
  return download;
}

module.exports = {
  name: 'formular-versand-echt',
  async run({ browser, baseUrl }) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'versand-echt-'));
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    await page.addInitScript(() => {
      window.__uebergabeTest = { autosaveMs: 100 };
    });
    // Service Worker aktiv: danach läuft alles offline
    await page.goto(baseUrl);
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller);
    await seed(page, baseUrl);

    // ---- (a) Online: PDF erstellen und herunterladen
    const ziel1 = path.join(tmp, 'online.pdf');
    await erstelleUndLade(page, ziel1);
    const bytes = fs.readFileSync(ziel1);
    assert.equal(bytes.subarray(0, 5).toString('latin1'), '%PDF-', 'Keine PDF-Datei');
    const seiten = Number(await page.locator('#pdf-info').getAttribute('data-seiten'));
    assert.ok(seiten >= 4, `Zu wenige Seiten: ${seiten}`);
    assert.ok(Number(await page.locator('#pdf-info').getAttribute('data-bytes')) === bytes.length, 'Angezeigte Grösse stimmt nicht mit der Datei überein');
    const text = pdftotext(ziel1);
    for (const erwartet of ['Probemesse 2027', 'C 117', 'Muster AG', 'Kratzer im Lack', 'Regula Brändli', 'Łukasz Čolić', '2 zusätzliche Barhocker', 'Nachbesserung der Rückwand']) {
      assert.ok(text.includes(erwartet), `«${erwartet}» fehlt im PDF`);
    }
    assert.ok(/Seite 1 von \d+/.test(text), 'Seitenzahl fehlt');
    // Eingaben aus dem Formular landen im PDF: Feld ändern, neu erstellen
    await page.locator('#f-halle').fill('Halle Süd 4');
    await page.locator('#pdf-karte[data-veraltet="true"]').waitFor();
    const ziel2 = path.join(tmp, 'geaendert.pdf');
    await erstelleUndLade(page, ziel2);
    assert.ok(pdftotext(ziel2).includes('Halle Süd 4'), 'Geänderte Halle fehlt im neuen PDF');
    await context.close();

    // ---- (b) Offline: frischer Browserkontext, Service Worker aktiv, danach Netz weg. pdfmake, Schriften, Bilder und js/pdf
    //          wurden noch nie geladen, kommen also zum ersten Mal und nur aus dem Precache (kein HTTP-Cache, der das verdecken könnte).
    const kalt = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
    const kaltSeite = await kalt.newPage();
    kaltSeite.setDefaultTimeout(30000);
    await kaltSeite.addInitScript(() => {
      window.__uebergabeTest = { autosaveMs: 100 };
    });
    const fremd = [];
    kaltSeite.on('request', (r) => {
      if (!r.url().startsWith(baseUrl.slice(0, baseUrl.indexOf('/', 8)))) fremd.push(r.url());
    });
    await kaltSeite.goto(baseUrl);
    await kaltSeite.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller);
    await seed(kaltSeite, baseUrl); // Testdaten über die Testvorlage (nicht Teil der App, deshalb vor dem Offlinegehen)
    await kalt.setOffline(true);
    const ziel3 = path.join(tmp, 'offline.pdf');
    await erstelleUndLade(kaltSeite, ziel3);
    const offlineText = pdftotext(ziel3);
    assert.ok(offlineText.includes('Probemesse 2027') && offlineText.includes('Kratzer im Lack'), 'Offline erstelltes PDF unvollständig');
    assert.ok(/Seite 1 von \d+/.test(offlineText), 'Offline: Seitenzahl fehlt');
    assert.deepEqual(fremd, [], 'Anfragen an fremde Adressen');
    await kalt.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  },
};
