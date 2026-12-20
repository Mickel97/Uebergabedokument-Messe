// Block «PDF und Versand» im Formular: erstellen, teilen, herunterladen, Mail, veraltetes PDF.
// Die PDF-Erzeugung ist hier durch einen Prüfhaken ersetzt (globalThis.__uebergabeTest.erzeugePdf), der Inhalt des echten PDF
// wird in pdf-protokoll geprüft. Das Szenario «formular-versand-echt» führt dieselbe Strecke mit dem echten PDF aus.
const assert = require('node:assert/strict');
// Aktionen des Protokolls (Jetzt speichern, Alles zuklappen) stehen im Menü des Protokoll-Kopfes
const imMenue = async (page, name) => {
  if (await page.locator('.p-menue-liste').isHidden()) await page.locator('.p-menue').click();
  await page.locator('.p-menue-liste').getByRole('button', { name, exact: true }).click();
};

const BETREFF = 'Standübergabeprotokoll Probemesse 2027, Stand C 117, Muster AG';
const DATEI = '261217_Probemesse-2027_Muster-AG_Übergabeprotokoll.pdf';

// Ersetzt PDF-Erzeugung und Teilen-Menü. Optionen steuern Verzögerung, Fehler und ersetzte Zeichen.
async function haken(page, opt = {}) {
  await page.addInitScript((o) => {
    window.__test = { erzeugt: 0, geteilt: [], downloads: [], letztesProtokoll: null, kopiert: [] };
    if (o.clipboard !== 'weg') {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (t) => {
            if (o.clipboard === 'fehler') throw Object.assign(new Error('abgelehnt'), { name: 'NotAllowedError' });
            window.__test.kopiert.push(t);
          },
        },
      });
    } else {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    }
    window.__uebergabeTest = {
      autosaveMs: 100,
      erzeugePdf: async (protokoll) => {
        window.__test.erzeugt += 1;
        window.__test.letztesProtokoll = protokoll;
        if (o.verzoegerungMs) await new Promise((ok) => setTimeout(ok, o.verzoegerungMs));
        if (o.fehler) throw new Error(o.fehler);
        const bytes = new TextEncoder().encode('%PDF-1.4\n%Stub\n');
        return { blob: new Blob([bytes], { type: 'application/pdf' }), bytes: o.pdfBytes ?? 312 * 1024, seiten: 5, ms: 12, ersetzt: o.ersetzt ?? [], fehlendeFotos: o.fehlendeFotos ?? [] };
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
      else if (this.href.startsWith('mailto:')) (window.__test.mailto ??= []).push(this.href);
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
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: true, ...(opt.userAgent ? { userAgent: opt.userAgent } : {}) });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  // Das Beispiel ist unterschrieben: Änderungen fragen nach den Unterschriften (Unterschriften-Regel), hier bestätigen
  page.on('dialog', (d) => d.accept());
  await haken(page, opt);
  return { context, page, seed: (baseUrl) => seed(page, baseUrl, art) };
}

module.exports = {
  name: 'formular-versand',
  async run({ browser, baseUrl }) {
    // ---- (a) Jetzt speichern, PDF erstellen, Karte
    const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Mobile/15E148 Safari/604.1';
    let s = await neueSeite(browser, { userAgent: IPHONE });
    let page = s.page;
    await s.seed(baseUrl);
    assert.equal(await page.locator('#pdf-karte').isVisible(), false, 'Karte vor dem Erstellen sichtbar');
    assert.equal(await page.locator('#pdf-erstellen').isEnabled(), true);
    await imMenue(page, 'Jetzt speichern');
    await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();

    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#pdf-info').getAttribute('data-seiten'), '5');
    assert.match(await page.locator('#pdf-info').textContent(), /PDF erstellt\. Grösse: 312 KB\. Seiten: 5\./);
    assert.equal(await page.locator('#pdf-name').textContent(), DATEI);
    assert.equal(await page.locator('#pdf-adresse').textContent(), 'kundin@example.com');
    // Das Beispiel hat nur zu den Gewerken A bis E eine Auswahl: das PDF lässt F bis M weg und die App sagt es vor dem Teilen
    assert.deepEqual(await page.locator('#pdf-hinweise li').allTextContents(), ['Ohne Auswahl, im PDF weggelassen: F, G, H, I, J, K, L, M.']);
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
    // Die Änderung hat die Unterschriften gelöscht (Unterschriften-Regel): ein neues PDF ist nötig. Danach gilt: Wert
    // ändern macht es veraltet, derselbe Wert wieder eingetragen macht es wieder aktuell.
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte[data-veraltet="false"]').waitFor();
    await halle.fill('5');
    await page.locator('#pdf-karte[data-veraltet="true"]').waitFor();
    await halle.fill('6');
    await page.locator('#pdf-karte[data-veraltet="false"]').waitFor();
    assert.equal(await page.locator('#pdf-teilen').isEnabled(), true, 'Wert zurückgesetzt, PDF wieder aktuell');
    // Status einer Position und eine Unterschrift zählen ebenfalls
    await halle.fill('7');
    await page.locator('#pdf-karte[data-veraltet="true"]').waitFor();
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte[data-veraltet="false"]').waitFor();
    assert.equal(await page.evaluate(() => window.__test.erzeugt), 3);
    assert.equal(await page.evaluate(() => window.__test.letztesProtokoll.fields.halle), '7');
    assert.equal(await page.locator('#pdf-teilen').isEnabled(), true);
    // Formular leeren verwirft das PDF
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
      'Ohne Auswahl, im PDF weggelassen: A, B, C, D, E, F, G, H, I, J, K, L, M.',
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
    await imMenue(page, 'Jetzt speichern');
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

    // ---- (m) Android: der Titel liefert den Betreff, im Text steht die Betreffzeile nicht noch einmal
    const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
    s = await neueSeite(browser, { userAgent: ANDROID });
    page = s.page;
    await s.seed(baseUrl);
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte').waitFor({ state: 'visible' });
    await page.locator('#pdf-teilen').click();
    await page.locator('#pdf-status', { hasText: 'PDF an das Teilen-Menü übergeben.' }).waitFor();
    const android = (await page.evaluate(() => window.__test.geteilt))[0];
    assert.equal(android.title, BETREFF, 'Titel ist der Betreff');
    assert.equal(android.text.split('\n')[0], 'Guten Tag Regula Brändli', 'Text beginnt mit der Anrede');
    assert.ok(!android.text.includes(BETREFF), 'Betreff steht doppelt im Text');
    assert.ok(android.text.endsWith('Freundliche Grüsse\nMax Beispiel\nEVENOMENT AG'));
    await s.context.close();

    // ---- (m2) Windows und Linux: der Teilen-Dialog nutzt die erste Zeile nicht, sie stünde nur doppelt im Text
    const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0';
    s = await neueSeite(browser, { userAgent: WINDOWS });
    page = s.page;
    await s.seed(baseUrl);
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte').waitFor({ state: 'visible' });
    await page.locator('#pdf-teilen').click();
    await page.locator('#pdf-status', { hasText: 'PDF an das Teilen-Menü übergeben.' }).waitFor();
    const windows = (await page.evaluate(() => window.__test.geteilt))[0];
    assert.equal(windows.title, BETREFF);
    assert.ok(!windows.text.includes(BETREFF), 'Betreff steht im Text, obwohl Windows die Zeile nicht nutzt');
    await s.context.close();

    // ---- (o) Computer: «Mail mit Text öffnen» lädt das PDF und öffnet die Mail (Text steht oben, Signatur darunter), Telefon öffnet nur die Mail
    s = await neueSeite(browser, { userAgent: WINDOWS });
    page = s.page;
    await s.seed(baseUrl);
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#pdf-karte').getAttribute('data-geraet'), 'computer');
    assert.equal(await page.locator('#pdf-mail').textContent(), 'PDF laden und Mail öffnen');
    assert.match(await page.locator('#pdf-karte').textContent(), /Das PDF wird heruntergeladen\. Bitte in der Mail von Hand anhängen\./);
    await page.locator('#pdf-mail').click();
    const computerMail = await page.evaluate(() => ({ downloads: window.__test.downloads, mailto: window.__test.mailto }));
    assert.deepEqual(computerMail.downloads, [{ name: DATEI, blob: true }], 'PDF wurde nicht heruntergeladen');
    assert.equal(computerMail.mailto.length, 1);
    assert.ok(computerMail.mailto[0].startsWith('mailto:kundin%40example.com?subject='));
    assert.equal(new URL(computerMail.mailto[0]).searchParams.get('subject'), BETREFF);
    assert.match(new URL(computerMail.mailto[0]).searchParams.get('body'), /^Guten Tag Regula Brändli\n/);
    await s.context.close();

    s = await neueSeite(browser, { userAgent: IPHONE });
    page = s.page;
    await s.seed(baseUrl);
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#pdf-karte').getAttribute('data-geraet'), 'telefon');
    assert.equal(await page.locator('#pdf-mail').textContent(), 'Mail mit Text öffnen');
    await page.locator('#pdf-mail').click();
    const telefonMail = await page.evaluate(() => ({ downloads: window.__test.downloads, mailto: window.__test.mailto }));
    assert.deepEqual(telefonMail.downloads, [], 'Telefon lädt nichts herunter');
    assert.equal(telefonMail.mailto.length, 1);
    await s.context.close();

    // ---- (p) Hinweise zum PDF: zu gross (über 15 MB) und fehlende Fotos, Hinweis zum Teilen am Computer
    s = await neueSeite(browser, { userAgent: WINDOWS, pdfBytes: 16 * 1024 * 1024, fehlendeFotos: ['a', 'b'] });
    page = s.page;
    await s.seed(baseUrl);
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#pdf-gross').isVisible(), true, 'Warnung bei PDF über 15 MB fehlt');
    assert.match(await page.locator('#pdf-fotos-fehlen').textContent(), /^Fehlende Fotos: 2\. Sie erscheinen im PDF als «Foto nicht verfügbar»\.$/);
    assert.equal(await page.locator('.pdfkarte', { hasText: 'Am Computer setzt das Teilen den Text oft unter die Signatur' }).count(), 1);
    assert.equal(await page.locator('.pdfkarte p', { hasText: 'Am Computer setzt das Teilen' }).isVisible(), true, 'Computer-Hinweis nicht sichtbar');
    await s.context.close();
    s = await neueSeite(browser, { userAgent: IPHONE });
    page = s.page;
    await s.seed(baseUrl);
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#pdf-gross').isVisible(), false, 'Warnung trotz kleinem PDF');
    assert.equal(await page.locator('#pdf-fotos-fehlen').isVisible(), false);
    assert.equal(await page.locator('.pdfkarte p', { hasText: 'Am Computer setzt das Teilen' }).isVisible(), false, 'Computer-Hinweis auf dem Telefon');
    await s.context.close();

    // ---- (n) Betreff und Adresse kopieren, auch wenn die Zwischenablage fehlt oder ablehnt
    s = await neueSeite(browser, {});
    page = s.page;
    await s.seed(baseUrl);
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#pdf-betreff').textContent(), BETREFF, 'Betreff wird angezeigt');
    await page.locator('#pdf-betreff-kopieren').click();
    await page.locator('#pdf-karte', { hasText: 'Betreff kopiert.' }).waitFor();
    await page.locator('#pdf-adresse-kopieren').click();
    await page.locator('#pdf-karte', { hasText: 'Adresse kopiert.' }).waitFor();
    assert.deepEqual(await page.evaluate(() => window.__test.kopiert), [BETREFF, 'kundin@example.com']);
    // Kopieren ändert nichts am PDF: Teilen bleibt aktiv
    assert.equal(await page.locator('#pdf-teilen').isEnabled(), true);
    // Veraltetes PDF: Betreff und Adresse sind überholt und lassen sich nicht mehr kopieren
    await page.locator('#f-messe').fill('Andere Messe 2028');
    await page.locator('#pdf-karte[data-veraltet="true"]').waitFor();
    for (const id of ['pdf-betreff-kopieren', 'pdf-adresse-kopieren']) assert.equal(await page.locator(`#${id}`).isDisabled(), true, `${id} bei veraltetem PDF aktiv`);
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte[data-veraltet="false"]').waitFor();
    assert.equal(await page.locator('#pdf-betreff').textContent(), 'Standübergabeprotokoll Andere Messe 2028, Stand C 117, Muster AG', 'Betreff nach neuem PDF');
    for (const id of ['pdf-betreff-kopieren', 'pdf-adresse-kopieren']) assert.equal(await page.locator(`#${id}`).isEnabled(), true, `${id} nach neuem PDF gesperrt`);
    await s.context.close();
    for (const clipboard of ['fehler', 'weg']) {
      s = await neueSeite(browser, { clipboard });
      page = s.page;
      await s.seed(baseUrl);
      await page.locator('#pdf-erstellen').click();
      await page.locator('#pdf-karte').waitFor({ state: 'visible' });
      await page.locator('#pdf-betreff-kopieren').click();
      await page.locator('#pdf-karte', { hasText: 'Kopieren ist hier nicht möglich.' }).waitFor();
      await s.context.close();
    }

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
    await imMenue(page, 'Jetzt speichern');
    await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
    await s.context.close();
  },
};
