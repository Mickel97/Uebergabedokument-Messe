// Block «PDF und Versand» im Formular: erstellen, teilen, herunterladen, Mail, veraltetes PDF.
// Die PDF-Erzeugung ist hier durch einen Prüfhaken ersetzt (globalThis.__uebergabeTest.erzeugePdf), der Inhalt des echten PDF
// wird in pdf-protokoll geprüft. Das Szenario «formular-versand-echt» führt dieselbe Strecke mit dem echten PDF aus.
const assert = require('node:assert/strict');

const BETREFF = 'Standübergabeprotokoll Probemesse 2027, Stand C 117, Muster AG';
const DATEI = '261217_Probemesse-2027_Muster-AG_Übergabeprotokoll.pdf';

// Ersetzt PDF-Erzeugung und Teilen-Menü. Optionen steuern Verzögerung, Fehler und ersetzte Zeichen.
async function haken(page, opt = {}) {
  await page.addInitScript((o) => {
    window.__test = { erzeugt: 0, geteilt: [], downloads: [], letztesProtokoll: null };
    window.__uebergabeTest = {
      autosaveMs: 100,
      erzeugePdf: async (protokoll) => {
        window.__test.erzeugt += 1;
        window.__test.letztesProtokoll = protokoll;
        if (o.verzoegerungMs) await new Promise((ok) => setTimeout(ok, o.verzoegerungMs));
        if (o.fehler) throw new Error(o.fehler);
        const bytes = new TextEncoder().encode('%PDF-1.4\n%Stub\n');
        return { blob: new Blob([bytes], { type: 'application/pdf' }), bytes: 312 * 1024, seiten: 5, ms: 12, ersetzt: o.ersetzt ?? [] };
      },
    };
    if (o.teilen !== false) {
      let offen = false;
      navigator.canShare = () => true;
      navigator.share = (daten) => {
        window.__test.geteilt.push({ name: daten.files[0].name, type: daten.files[0].type, title: daten.title, text: daten.text });
        if (offen) return Promise.reject(Object.assign(new Error('läuft'), { name: 'InvalidStateError' }));
        if (o.teilenHaengt) return new Promise(() => {});
        offen = true;
        return new Promise((ok) => setTimeout(() => { offen = false; ok(); }, 400));
      };
    } else {
      navigator.canShare = undefined;
      navigator.share = undefined;
    }
    // Downloads mitschreiben: Name mit Umlaut bleibt erhalten (headless Chromium würde ihn verwerfen)
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) window.__test.downloads.push({ name: this.download, blob: this.href.startsWith('blob:') });
      else click.call(this);
    };
  }, opt);
}

async function seed(page, baseUrl, art = 'beispiel') {
  await page.goto(baseUrl);
  await page.evaluate(async (a) => {
    const { createDb } = await import('./js/db.js');
    const fx = await import('./tests/fixtures/beispiel.js');
    const db = createDb();
    await db.speichere(a === 'beispiel' ? fx.beispielProtokoll() : fx.leeresProtokoll());
    db.schliesse();
  }, art);
  await page.goto(`${baseUrl}#protokoll`);
  await page.locator('#standdaten').waitFor();
}

async function neueSeite(browser, opt, art) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await haken(page, opt);
  return { context, page, seed: (baseUrl) => seed(page, baseUrl, art) };
}

module.exports = {
  name: 'formular-versand',
  async run({ browser, baseUrl }) {
    // ---- (a) Jetzt speichern, PDF erstellen, Karte
    let s = await neueSeite(browser, {});
    let page = s.page;
    await s.seed(baseUrl);
    assert.equal(await page.locator('#pdf-karte').isVisible(), false, 'Karte vor dem Erstellen sichtbar');
    assert.equal(await page.locator('#pdf-erstellen').isEnabled(), true);
    await page.locator('#jetzt-speichern').click();
    await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();

    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#pdf-info').getAttribute('data-seiten'), '5');
    assert.match(await page.locator('#pdf-info').textContent(), /PDF erstellt\. Grösse: 312 KB\. Seiten: 5\./);
    assert.equal(await page.locator('#pdf-name').textContent(), DATEI);
    assert.equal(await page.locator('#pdf-adresse').textContent(), 'kundin@example.com');
    assert.equal(await page.locator('#pdf-hinweise li').count(), 0, 'Beispiel hat keine Prüfhinweise');
    assert.equal(await page.locator('#pdf-karte').getAttribute('data-veraltet'), 'false');
    for (const id of ['pdf-teilen', 'pdf-laden', 'pdf-mail']) assert.equal(await page.locator(`#${id}`).isEnabled(), true, id);
    // Es wird mit einer Kopie des Protokolls gearbeitet, nicht mit dem lebenden Zustand
    assert.equal(await page.evaluate(() => window.__test.letztesProtokoll.fields.messe), 'Probemesse 2027');

    // ---- (b) Teilen: Doppeltipp teilt einmal, kein Download, Betreff als erste Zeile
    await page.locator('#pdf-teilen').dblclick();
    await page.locator('#pdf-status', { hasText: 'PDF an das Teilen-Menü übergeben.' }).waitFor();
    const geteilt = await page.evaluate(() => window.__test.geteilt);
    assert.equal(geteilt.length, 1, 'share mehrfach aufgerufen');
    assert.equal(geteilt[0].name, DATEI);
    assert.equal(geteilt[0].type, 'application/pdf');
    assert.equal(geteilt[0].title, BETREFF);
    assert.equal(geteilt[0].text.split('\n')[0], BETREFF);
    assert.match(geteilt[0].text, /\n\nGuten Tag Regula Brändli\n/);
    assert.equal((await page.evaluate(() => window.__test.downloads)).length, 0, 'Doppeltipp löste einen Download aus');
    assert.equal(await page.locator('#pdf-teilen').isEnabled(), true, 'Teilen nach dem Vorgang wieder aktiv');

    // ---- (c) Herunterladen: Name mit Ü, Blob
    await page.locator('#pdf-laden').click();
    await page.locator('#pdf-status', { hasText: 'PDF heruntergeladen.' }).waitFor();
    const dl = await page.evaluate(() => window.__test.downloads);
    assert.deepEqual(dl, [{ name: DATEI, blob: true }]);

    // ---- (d) Mail: Adresse, Betreff und Text kodiert, Hinweis zum Anhang
    const href = await page.locator('#pdf-mail').getAttribute('data-href');
    assert.ok(href.startsWith('mailto:kundin%40example.com?subject='), href);
    assert.equal(new URL(href).searchParams.get('subject'), BETREFF);
    assert.match(new URL(href).searchParams.get('body'), /Freundliche Grüsse\nMax Beispiel\nEVENOMENT AG$/);
    assert.ok(await page.getByText('Der Anhang muss von Hand angefügt werden.').isVisible());

    // ---- (e) Veraltet: jede Änderung sperrt Teilen, Herunterladen und Mail, Zurücksetzen hebt die Sperre auf
    const halle = page.locator('#f-halle');
    await halle.fill('6');
    await page.locator('#pdf-karte[data-veraltet="true"]').waitFor();
    assert.ok(await page.locator('#pdf-veraltet').isVisible(), 'Hinweis «nicht mehr aktuell» fehlt');
    for (const id of ['pdf-teilen', 'pdf-laden', 'pdf-mail']) assert.equal(await page.locator(`#${id}`).isDisabled(), true, `${id} bei veraltetem PDF aktiv`);
    // Gesperrte Knöpfe sehen gesperrt aus (nicht nur ohne Wirkung)
    assert.ok(Number(await page.locator('#pdf-teilen').evaluate((b) => getComputedStyle(b).opacity)) < 0.8, 'Gesperrter Knopf sieht aktiv aus');
    await halle.fill('5');
    await page.locator('#pdf-karte[data-veraltet="false"]').waitFor();
    assert.equal(await page.locator('#pdf-teilen').isEnabled(), true, 'Wert zurückgesetzt, PDF wieder aktuell');
    // Status einer Position und eine Unterschrift zählen ebenfalls
    await halle.fill('7');
    await page.locator('#pdf-karte[data-veraltet="true"]').waitFor();
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte[data-veraltet="false"]').waitFor();
    assert.equal(await page.evaluate(() => window.__test.erzeugt), 2);
    assert.equal(await page.evaluate(() => window.__test.letztesProtokoll.fields.halle), '7');
    assert.equal(await page.locator('#pdf-teilen').isEnabled(), true);
    // Formular leeren verwirft das PDF
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Formular leeren' }).click();
    await page.locator('#pdf-karte').waitFor({ state: 'hidden' });
    await s.context.close();

    // ---- (f) Ohne Teilen-Unterstützung: Download und Hinweis
    s = await neueSeite(browser, { teilen: false });
    page = s.page;
    await s.seed(baseUrl);
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte').waitFor({ state: 'visible' });
    await page.locator('#pdf-teilen').click();
    await page.locator('#pdf-status', { hasText: 'Teilen ist hier nicht möglich. Das PDF wurde heruntergeladen.' }).waitFor();
    assert.equal((await page.evaluate(() => window.__test.downloads)).length, 1);
    await s.context.close();

    // ---- (g) Weitergetippt während der Erstellung: das neue PDF erscheint schon veraltet
    s = await neueSeite(browser, { verzoegerungMs: 700 });
    page = s.page;
    await s.seed(baseUrl);
    await page.locator('#pdf-erstellen').click();
    assert.equal(await page.locator('#pdf-erstellen').isDisabled(), true, 'Erstellen während der Erzeugung gesperrt');
    await page.locator('#f-halle').fill('9');
    await page.locator('#pdf-karte[data-veraltet="true"]').waitFor();
    assert.equal(await page.locator('#pdf-teilen').isDisabled(), true);
    assert.equal(await page.evaluate(() => window.__test.erzeugt), 1, 'Doppelstart');
    await s.context.close();

    // ---- (h) Prüfhinweise im leeren Protokoll, nicht blockierend
    s = await neueSeite(browser, {}, 'leer');
    page = s.page;
    await s.seed(baseUrl);
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte').waitFor({ state: 'visible' });
    const hinweise = await page.locator('#pdf-hinweise li').allTextContents();
    assert.deepEqual(hinweise, [
      'Es ist noch kein Abnahmeentscheid gewählt.',
      'Die Unterschrift des Kunden fehlt.',
      'Die Unterschrift von EVENOMENT fehlt.',
      'Die E-Mail-Adresse des Kunden fehlt. Der Empfänger muss in der Mail-App von Hand gewählt werden.',
    ]);
    assert.equal(await page.locator('#pdf-adresse').isVisible(), false, 'Leere Adresse wird nicht angezeigt');
    assert.equal(await page.locator('#pdf-teilen').isEnabled(), true, 'Hinweise blockieren nicht');
    assert.equal(await page.evaluate(() => window.__test.letztesProtokoll.fields.messe ?? ''), '');
    await s.context.close();

    // ---- (i) Ersetzte Zeichen werden gemeldet
    s = await neueSeite(browser, { ersetzt: ['Ж', '😀'] });
    page = s.page;
    await s.seed(baseUrl);
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-ersetzt').waitFor({ state: 'visible' });
    assert.match(await page.locator('#pdf-ersetzt').textContent(), /«\?»: Ж 😀$/);
    await s.context.close();

    // ---- (k) Speichern hängt (Transaktion kommt nie zurück): PDF entsteht trotzdem, «Jetzt speichern» bleibt bedienbar
    s = await neueSeite(browser, {});
    page = s.page;
    await s.seed(baseUrl);
    await page.evaluate(() => {
      window.__uebergabeTest.flushMs = 300;
      window.__uebergabeTest.speichereHaengt = true;
    });
    await page.locator('#f-halle').fill('3');
    await page.waitForTimeout(300); // Autosave (100 ms) hat begonnen und hängt
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte').waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await page.evaluate(() => window.__test.letztesProtokoll.fields.halle), '3', 'PDF aus dem Stand auf dem Bildschirm');
    assert.match(await page.locator('#pdf-status').textContent(), /Das Speichern des Entwurfs dauert ungewöhnlich lange/);
    assert.equal(await page.locator('#pdf-erstellen').isEnabled(), true);
    await page.locator('#jetzt-speichern').click();
    await page.locator('#speicherstatus', { hasText: 'Das Speichern dauert ungewöhnlich lange' }).waitFor({ timeout: 5000 });
    assert.equal(await page.locator('#jetzt-speichern').isEnabled(), true, 'Jetzt speichern bleibt gesperrt');
    await s.context.close();

    // ---- (l) Teilen kommt nie zurück: Sperre löst sich bei Rückkehr in die App und bei neuem PDF
    s = await neueSeite(browser, { teilenHaengt: true });
    page = s.page;
    await s.seed(baseUrl);
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte').waitFor({ state: 'visible' });
    await page.locator('#pdf-teilen').click();
    await page.waitForFunction(() => document.querySelector('#pdf-teilen').disabled);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForFunction(() => !document.querySelector('#pdf-teilen').disabled);
    await page.locator('#pdf-teilen').click();
    await page.waitForFunction(() => document.querySelector('#pdf-teilen').disabled);
    await page.locator('#f-halle').fill('4');
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte[data-veraltet="false"]').waitFor();
    assert.equal(await page.locator('#pdf-teilen').isEnabled(), true, 'Teilen nach neuem PDF weiter gesperrt');
    await s.context.close();

    // ---- (j) Fehler bei der Erstellung: Meldung, App bleibt bedienbar
    s = await neueSeite(browser, { fehler: 'Kaputt' });
    page = s.page;
    await s.seed(baseUrl);
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-fehler').waitFor({ state: 'visible' });
    assert.match(await page.locator('#pdf-fehler').textContent(), /Das PDF konnte nicht erstellt werden\. Kaputt/);
    assert.equal(await page.locator('#pdf-karte').isVisible(), false);
    assert.equal(await page.locator('#pdf-erstellen').isEnabled(), true, 'Erstellen wieder möglich');
    await page.locator('#f-halle').fill('8');
    await page.locator('#jetzt-speichern').click();
    await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
    await s.context.close();
  },
};
