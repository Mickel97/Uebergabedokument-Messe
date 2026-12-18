// Typische Fehler von Formular-PWAs auf Handy und Tablet (Recherche 17.12.2026): Dunkelmodus, Tastatur, Zoom, Tippziele,
// schmale Bildschirme, Cursor, Datumsfelder, Drehen. Alles, was sich in Chromium emulieren lässt.
const assert = require('node:assert/strict');
// Aktionen des Protokolls (Jetzt speichern, Alles zuklappen) stehen im Menü des Protokoll-Kopfes
const imMenue = async (page, name) => {
  if (await page.locator('.p-menue-liste').isHidden()) await page.locator('.p-menue').click();
  await page.locator('.p-menue-liste').getByRole('button', { name, exact: true }).click();
};

async function oeffne(page, baseUrl) {
  await page.goto(`${baseUrl}#protokoll`);
  await page.locator('#standdaten').waitFor();
}

async function alleAufklappen(page) {
  await imMenue(page, 'Alles zuklappen');
  await imMenue(page, 'Alles aufklappen');
}

module.exports = {
  name: 'formular-robust',
  async run({ browser, baseUrl, root }) {
    const mobil = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 };

    // ---- Dunkelmodus: die App bleibt bewusst hell (color-scheme only light), alle Flächen haben explizite Farben
    let context = await browser.newContext({ ...mobil, colorScheme: 'dark' });
    let page = await context.newPage();
    page.setDefaultTimeout(15000);
    await oeffne(page, baseUrl);
    assert.equal(await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches), true, 'Dunkelmodus nicht emuliert');
    assert.equal(await page.locator('meta[name="color-scheme"]').getAttribute('content'), 'only light');
    assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'), '#101011'); // dunkler Kopf (CI-Redesign): die Statusleiste passt dazu
    assert.equal(await page.locator('meta[name="apple-mobile-web-app-status-bar-style"]').getAttribute('content'), 'black'); // schwarze Statusleiste: Inhalt läuft nie darunter
    const farben = await page.evaluate(() => {
      const s = (sel) => getComputedStyle(document.querySelector(sel));
      return {
        schema: s('html').colorScheme,
        body: s('body').backgroundColor,
        text: s('body').color,
        input: s('[data-k="messe"]').backgroundColor,
        inputText: s('[data-k="messe"]').color,
        select: s('[data-k="standtyp"]').backgroundColor,
        textarea: s('[data-k="vereinbarungen"]').backgroundColor,
        textareaText: s('[data-k="vereinbarungen"]').color,
      };
    });
    assert.match(farben.schema, /^(only light|light only)$/, `color-scheme ist ${farben.schema}`); // Chromium sortiert den berechneten Wert als «light only»
    assert.equal(farben.body, 'rgb(231, 230, 230)');
    assert.equal(farben.text, 'rgb(16, 16, 17)');
    for (const k of ['input', 'select', 'textarea']) assert.equal(farben[k], 'rgb(244, 244, 244)', `${k} im Dunkelmodus nicht hell`);
    assert.equal(farben.inputText, 'rgb(16, 16, 17)');
    assert.equal(farben.textareaText, 'rgb(16, 16, 17)');
    await context.close();

    // ---- Eingabefelder: Schrift mindestens 16 px, Tastatur-Attribute, kein Autofill von Kontaktdaten
    context = await browser.newContext(mobil);
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    await oeffne(page, baseUrl);
    await alleAufklappen(page);
    await page.getByRole('button', { name: '+ Mangel erfassen' }).click();
    const zuKlein = await page.evaluate(() =>
      [...document.querySelectorAll('#protokoll-formular input:not([type=radio]):not([type=checkbox]), #protokoll-formular select, #protokoll-formular textarea')]
        .filter((e) => e.offsetParent !== null)
        .map((e) => ({ k: e.dataset.k || e.dataset.feld || e.name, px: parseFloat(getComputedStyle(e).fontSize) }))
        .filter((e) => e.px < 16));
    assert.deepEqual(zuKlein, [], 'Eingabefelder unter 16 px (iOS zoomt hinein)');
    const attr = (k) => page.locator(`[data-k="${k}"]`);
    assert.equal(await attr('k_tel').getAttribute('type'), 'tel');
    assert.equal(await attr('k_tel').getAttribute('inputmode'), 'tel');
    assert.equal(await attr('k_mail').getAttribute('type'), 'email');
    assert.equal(await attr('k_mail').getAttribute('autocapitalize'), 'off');
    assert.equal(await attr('k_mail').getAttribute('spellcheck'), 'false');
    assert.equal(await attr('standnr').getAttribute('autocapitalize'), 'characters');
    assert.equal(await attr('standnr').getAttribute('autocorrect'), 'off');
    assert.equal(await attr('groesse').getAttribute('inputmode'), 'decimal');
    assert.equal(await attr('groesse').getAttribute('type'), 'text');
    assert.equal(await attr('sig_k_name').getAttribute('autocapitalize'), 'words');
    const ohneOff = await page.evaluate(() =>
      [...document.querySelectorAll('#protokoll-formular input[type=text], #protokoll-formular input[type=tel], #protokoll-formular input[type=email], #protokoll-formular textarea')]
        .filter((e) => e.getAttribute('autocomplete') !== 'off').map((e) => e.dataset.k || e.dataset.feld || e.placeholder));
    assert.deepEqual(ohneOff, [], 'Felder ohne autocomplete=off (Kontaktdaten des Geräts würden vorgeschlagen)');

    // ---- Tippziele mindestens 44 px auf Touch-Geräten, Doppeltipp-Zoom und Overscroll gesperrt
    await page.locator('.p-menue').click(); // das Menü des Protokolls gehört zu den Tippzielen
    const klein = await page.evaluate(() => {
      const sel = '#protokoll-formular button, #protokoll-formular a.zurueck, #protokoll-formular .seg label, #protokoll-formular .chk label, #protokoll-formular .choice label, #menuKnopf';
      return [...document.querySelectorAll(sel)].filter((e) => e.offsetParent !== null).map((e) => {
        const r = e.getBoundingClientRect();
        return { t: (e.textContent || '').trim().slice(0, 20), h: Math.round(r.height), b: Math.round(r.width) };
      }).filter((e) => e.h < 44 || e.b < 44);
    });
    assert.deepEqual(klein, [], 'Tippziele unter 44 px');
    await page.keyboard.press('Escape');
    const verhalten = await page.evaluate(() => ({
      knopf: getComputedStyle(document.querySelector('#protokoll-formular button')).touchAction,
      body: getComputedStyle(document.body).overscrollBehaviorY,
    }));
    assert.equal(verhalten.knopf, 'manipulation');
    assert.equal(verhalten.body, 'contain');
    const css = await (await context.request.get(`${baseUrl}css/app.css`)).text();
    assert.match(css, /safe-area-inset-bottom/);
    assert.match(css, /-webkit-text-size-adjust:\s*100%/);

    // ---- Cursor springt nicht, wenn gespeichert wird (kein Neuzeichnen fokussierter Felder)
    const feld = page.getByLabel('Standname / Aussteller');
    await feld.fill('abcdef');
    await feld.evaluate((el) => el.setSelectionRange(3, 3));
    await page.keyboard.type('X');
    await page.waitForTimeout(900); // Autosave (500 ms) ist durchgelaufen
    assert.equal(await feld.inputValue(), 'abcXdef');
    assert.equal(await feld.evaluate((el) => el.selectionStart), 4, 'Cursor ist nach dem Speichern gesprungen');
    assert.equal(await feld.evaluate((el) => el === document.activeElement), true, 'Feld hat den Fokus verloren');

    // ---- Datum löschen (iOS bietet im Datumsfeld oft keine Löschfunktion)
    const datum = page.getByLabel('Datum Übergabe', { exact: true });
    await datum.fill('2026-12-17');
    await page.getByRole('button', { name: 'Datum Übergabe löschen' }).click();
    assert.equal(await datum.inputValue(), '');
    await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
    await page.reload();
    await page.locator('#standdaten').waitFor();
    assert.equal(await page.getByLabel('Datum Übergabe', { exact: true }).inputValue(), '', 'gelöschtes Datum kam nach dem Neuladen zurück');

    // ---- Feld unten antippen: es bleibt sichtbar (Tastatur), auch bei kleinem Fenster
    await page.setViewportSize({ width: 390, height: 420 });
    const unten = page.locator('[data-k="sig_k_ort"]');
    await unten.scrollIntoViewIfNeeded();
    await unten.focus();
    await page.waitForTimeout(500);
    const lage = await unten.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { oben: r.top, unten: r.bottom, h: innerHeight };
    });
    assert.ok(lage.oben >= 0 && lage.unten <= lage.h, `Feld nicht sichtbar: ${JSON.stringify(lage)}`);
    await context.close();

    // ---- Schmale Bildschirme (320 px, 260 px als Näherung für stark vergrösserte Schrift) und Querformat: nichts läuft über
    for (const [breite, hoehe] of [[390, 844], [320, 640], [260, 640], [844, 390]]) {
      context = await browser.newContext({ ...mobil, viewport: { width: breite, height: hoehe } });
      page = await context.newPage();
      page.setDefaultTimeout(15000);
      await oeffne(page, baseUrl);
      await alleAufklappen(page);
      await page.getByRole('button', { name: '+ Mangel erfassen' }).click();
      await page.getByRole('button', { name: '+ Person' }).click();
      await page.locator('.mangel').first().locator('[data-feld="text"]').fill('W'.repeat(200));
      await page.locator('#kontakte tbody tr').first().locator('[data-feld="name"]').fill('M'.repeat(120));
      await page.locator('#nachbestellungen tbody tr').first().locator('[data-feld="was"]').fill('N'.repeat(150));
      await page.getByLabel('Messe / Veranstaltung').fill('H'.repeat(250));
      const ueber = await page.evaluate(() => {
        const breiter = [...document.querySelectorAll('#protokoll-formular *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && e.offsetParent !== null)
          .slice(0, 4).map((e) => `${e.tagName}.${e.className}`);
        return { scroll: document.documentElement.scrollWidth - innerWidth, breiter };
      });
      assert.ok(ueber.scroll <= 0, `Bei ${breite} px läuft die Seite ${ueber.scroll} px über: ${ueber.breiter.join(', ')}`);
      // Tabellenfelder müssen auch auf schmalen Bildschirmen nutzbar breit sein (Datum, Menge, Name lesbar eintippbar)
      if (breite < 600) {
        const schmal = await page.evaluate(() =>
          [...document.querySelectorAll('#kontakte tbody input, #schluessel tbody input, #nachbestellungen tbody input, #nachbestellungen tbody textarea')]
            .filter((e) => e.offsetParent !== null)
            .map((e) => ({ f: e.dataset.feld, w: Math.round(e.getBoundingClientRect().width) }))
            .filter((e) => e.w < 140));
        assert.deepEqual(schmal, [], `Bei ${breite} px sind Tabellenfelder zu schmal: ${JSON.stringify(schmal)}`);
      }
      await context.close();
    }

    // ---- Drehen mit gezeichneter Unterschrift: Unterschrift bleibt
    context = await browser.newContext(mobil);
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    await oeffne(page, baseUrl);
    const c = page.locator('canvas[data-sig="K"]');
    await c.scrollIntoViewIfNeeded();
    const bb = await c.boundingBox();
    await page.mouse.move(bb.x + 20, bb.y + 60);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(bb.x + 20 + i * 25, bb.y + 60 + (i % 2) * 40, { steps: 3 });
    await page.mouse.up();
    const dunkle = () => c.evaluate((el) => {
      const d = el.getContext('2d').getImageData(0, 0, el.width, el.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
      return n;
    });
    const vorher = await dunkle();
    assert.ok(vorher > 100, 'Unterschrift wurde nicht gezeichnet');
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(400);
    assert.ok((await dunkle()) > 100, 'Unterschrift ging beim Drehen verloren');
    await context.close();
  },
};
