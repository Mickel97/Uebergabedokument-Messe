// Funde des Reviews zu Datenverlust: Ladefehler, Doppelaufruf, Gboard-Komposition, «Formular leeren» bei Speicherfehler, persist().
const assert = require('node:assert/strict');

const mobil = { viewport: { width: 390, height: 844 } };

async function warteGespeichert(page) {
  await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor({ timeout: 10000 });
}

module.exports = {
  name: 'formular-lebenszyklus',
  async run({ browser, baseUrl }) {
    // ---- 1: Lesefehler beim Start: kein neues, beschreibbares Formular über einen unlesbaren Speicher
    let context = await browser.newContext(mobil);
    await context.addInitScript(() => {
      const echt = IDBObjectStore.prototype.getAll;
      IDBObjectStore.prototype.getAll = function (...args) {
        if (globalThis.__lesenKaputt) throw new DOMException('Connection to Indexed Database server lost', 'UnknownError');
        return echt.apply(this, args);
      };
    });
    let page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(`${baseUrl}#protokoll`);
    await page.locator('#standdaten').waitFor();
    await page.getByLabel('Messe / Veranstaltung').fill('Alter Entwurf');
    await warteGespeichert(page);
    await page.close();

    page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.addInitScript(() => {
      globalThis.__lesenKaputt = true;
    });
    await page.goto(`${baseUrl}#protokoll`);
    const meldung = page.locator('[role="alert"]', { hasText: 'Der gespeicherte Entwurf konnte nicht gelesen werden' });
    await meldung.waitFor();
    assert.match(await meldung.textContent(), /nichts überschrieben/i);
    assert.equal(await page.locator('#standdaten').count(), 0, 'Formular wird trotz Lesefehler gezeigt');
    await page.getByRole('button', { name: 'Erneut versuchen' }).waitFor();
    await page.evaluate(() => {
      globalThis.__lesenKaputt = false;
    });
    await page.getByRole('button', { name: 'Erneut versuchen' }).click();
    await page.locator('#standdaten').waitFor();
    assert.equal(await page.getByLabel('Messe / Veranstaltung').inputValue(), 'Alter Entwurf', 'Entwurf nach erneutem Versuch nicht geladen');
    await context.close();

    // ---- 2: Zwei gleichzeitige Aufrufe (schnelles Wechseln der Ansicht) ergeben genau ein Formular
    context = await browser.newContext(mobil);
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(`${baseUrl}#protokoll`);
    await page.locator('#standdaten').waitFor();
    const anzahl = await page.evaluate(async () => {
      const { mountFormular } = await import('./js/form/index.js');
      const host = document.querySelector('#app');
      host.replaceChildren();
      await Promise.all([mountFormular(host), mountFormular(host)]);
      return { formulare: document.querySelectorAll('#protokoll-formular').length, abschnitte: document.querySelectorAll('[id="standdaten"]').length };
    });
    assert.deepEqual(anzahl, { formulare: 1, abschnitte: 1 }, 'doppeltes Formular');
    await context.close();

    // ---- 3: Gboard-Komposition: ein Wort mitten in der Eingabe, dann sofort weg (Verlassen speichert auch dann)
    context = await browser.newContext(mobil);
    await context.addInitScript(() => {
      globalThis.__uebergabeTest = { autosaveMs: 60000 };
    });
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(`${baseUrl}#protokoll`);
    await page.locator('#standdaten').waitFor();
    await page.evaluate(() => {
      const feld = document.querySelector('[data-k="standname"]');
      feld.focus();
      feld.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      feld.value = 'Brändl';
      feld.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, inputType: 'insertCompositionText', data: 'Brändl' }));
      window.dispatchEvent(new Event('pagehide'));
    });
    const zweite = await context.newPage();
    await zweite.goto(`${baseUrl}#protokoll`);
    await zweite.locator('#standdaten').waitFor();
    await zweite.waitForFunction(() => document.querySelector('[data-k="standname"]')?.value === 'Brändl', null, { timeout: 5000 });
    await context.close();

    // ---- 4: «Formular leeren» nach gescheitertem Speichern: der alte Stand darf nicht später wieder geschrieben werden
    context = await browser.newContext(mobil);
    await context.addInitScript(() => {
      const echt = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (globalThis.__speicherVoll) throw new DOMException('voll', 'QuotaExceededError');
        return echt.apply(this, args);
      };
    });
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(`${baseUrl}#protokoll`);
    await page.locator('#standdaten').waitFor();
    await page.evaluate(() => {
      globalThis.__speicherVoll = true;
    });
    await page.getByLabel('Messe / Veranstaltung').fill('Alt, nie gespeichert');
    await page.locator('[role="alert"]', { hasText: 'Der Entwurf konnte nicht gespeichert werden' }).waitFor();
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Formular leeren' }).click();
    await page.waitForFunction(() => document.querySelector('[data-k="messe"]')?.value === '');
    await page.evaluate(() => {
      globalThis.__speicherVoll = false;
      window.dispatchEvent(new Event('pagehide'));
    });
    await page.waitForTimeout(600);
    const neu = await context.newPage();
    await neu.goto(`${baseUrl}#protokoll`);
    await neu.locator('#standdaten').waitFor();
    assert.equal(await neu.getByLabel('Messe / Veranstaltung').inputValue(), '', 'gelöschter Entwurf kam wieder zurück');
    await context.close();

    // ---- 5: Dauerhafter Speicher wird beim Start angefragt (CLAUDE.md), nicht nur in der Probe
    context = await browser.newContext(mobil);
    await context.addInitScript(() => {
      navigator.storage.persist = async () => {
        globalThis.__persistAufrufe = (globalThis.__persistAufrufe ?? 0) + 1;
        return true;
      };
    });
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(baseUrl);
    await page.waitForFunction(() => (globalThis.__persistAufrufe ?? 0) >= 1, null, { timeout: 5000 });
    await context.close();
  },
};
