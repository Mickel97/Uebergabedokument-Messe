// Auswahlfelder zum Ausfüllen von Hand: Standtyp, Gewerk und Verantwortlich haben «Andere, von Hand eintragen».
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { karte, leseMangel, neuerMangel } = require('../lib/maengel.cjs');

const ANDERE = 'Andere, von Hand eintragen';

async function neueSeite(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  await page.addInitScript(() => { window.__uebergabeTest = { autosaveMs: 150, flushMs: 1500 }; });
  return { context, page };
}

const entwurf = (page) =>
  page.evaluate(async () => {
    const { createDb } = await import('./js/db.js');
    const db = createDb();
    try { const p = await db.ladeAktuellenEntwurf(); return { standtyp: p.fields.standtyp ?? '', gewerk: p.maengel[0]?.gewerk, verantw: p.maengel[0]?.verantw }; } finally { db.schliesse(); }
  });

module.exports = {
  name: 'handeingabe',
  async run({ browser, baseUrl }) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hand-'));

    // ---- (a) Von Hand eintragen, speichern, neu laden, im PDF
    let { context, page } = await neueSeite(browser);
    await page.goto(`${baseUrl}#neu`);
    await page.locator('#standdaten').waitFor();
    const standtyp = page.locator('#f-standtyp');
    assert.equal(await standtyp.locator('option').last().textContent(), ANDERE, 'letzte Option');
    assert.equal(await standtyp.locator('xpath=following-sibling::input').isVisible(), false, 'Textfeld vor der Wahl sichtbar');
    await standtyp.selectOption({ label: ANDERE });
    await page.locator('#f-standtyp-text').fill('Doppelstock');
    await neuerMangel(page, async (f, wurzel) => {
      for (const sel of [f('gewerk'), f('verantw')]) {
        assert.equal(await sel.locator('option').last().textContent(), ANDERE, 'letzte Option');
        assert.equal(await sel.locator('xpath=following-sibling::input').isVisible(), false, 'Textfeld vor der Wahl sichtbar');
      }
      await f('gewerk').selectOption({ label: ANDERE });
      await f('gewerk-text').fill('Sonstiges (Teppich)');
      await f('verantw').selectOption({ label: ANDERE });
      await f('verantw-text').fill('Hallenmeister Messe');
      await f('text').fill('Teppichkante');
      // Zugänglichkeit: das Textfeld nennt sein Feld
      assert.equal(await f('verantw-text').getAttribute('aria-label'), 'Verantwortlich, von Hand eintragen');
      void wurzel;
    });
    await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
    assert.deepEqual(await entwurf(page), { standtyp: 'Doppelstock', gewerk: 'Sonstiges (Teppich)', verantw: 'Hallenmeister Messe' });
    // Zugänglichkeit: das Textfeld nennt sein Feld
    assert.equal(await page.locator('#f-standtyp-text').getAttribute('aria-label'), 'Standtyp, von Hand eintragen');

    await page.reload();
    await page.locator('#standdaten').waitFor();
    assert.equal(await page.locator('#f-standtyp').inputValue(), '__andere__');
    assert.equal(await page.locator('#f-standtyp-text').inputValue(), 'Doppelstock');
    assert.equal(await page.locator('#f-standtyp-text').isVisible(), true);
    assert.equal(await karte(page, 0).locator('.m-angabe', { hasText: 'Verantwortlich' }).textContent(), 'Verantwortlich: Hallenmeister Messe', 'Handeingabe steht vollständig in der Karte');
    const m2 = await leseMangel(page, 0);
    assert.equal(m2.gewerk, 'Sonstiges (Teppich)');
    assert.equal(m2.verantw, 'Hallenmeister Messe');
    assert.deepEqual(await entwurf(page), { standtyp: 'Doppelstock', gewerk: 'Sonstiges (Teppich)', verantw: 'Hallenmeister Messe' }, 'Laden hat Werte verändert');

    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte').waitFor({ state: 'visible' });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#pdf-laden').click()]);
    const pdf = path.join(tmp, 'h.pdf');
    await dl.saveAs(pdf);
    const text = execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8' });
    for (const s of ['Doppelstock', 'Sonstiges (Teppich)', 'Hallenmeister Messe']) assert.ok(text.includes(s), `im PDF fehlt: ${s}`);
    assert.ok(!text.includes('__andere__'), 'interner Wert im PDF');

    // ---- (b) Zurück zu einem Wert der Liste, wieder auf «Andere»: der Text bleibt erhalten
    await page.locator('#f-standtyp').selectOption('Eckstand');
    assert.equal(await page.locator('#f-standtyp-text').isVisible(), false);
    await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
    assert.equal((await entwurf(page)).standtyp, 'Eckstand');
    await page.locator('#f-standtyp').selectOption({ label: ANDERE });
    assert.equal(await page.locator('#f-standtyp-text').inputValue(), 'Doppelstock');
    for (let i = 0; i < 20 && (await entwurf(page)).standtyp !== 'Doppelstock'; i++) await page.waitForTimeout(150);
    assert.equal((await entwurf(page)).standtyp, 'Doppelstock');
    await context.close();

    // ---- (c) Werte der Liste und eigene Werte aus dem Speicher werden richtig angezeigt, das Laden ändert nichts
    ({ context, page } = await neueSeite(browser));
    await page.goto(baseUrl);
    const ids = await page.evaluate(async () => {
      const { createDb } = await import('./js/db.js');
      const fx = await import('./tests/fixtures/beispiel.js');
      const { fuegeZeileHinzu, setzeFeld, setzeZeile } = await import('./js/protokoll.js');
      const db = createDb();
      const liste = fx.leeresProtokoll();
      setzeFeld(liste, 'standtyp', 'Reihenstand');
      const a = fuegeZeileHinzu(liste, 'maengel');
      setzeZeile(liste, 'maengel', a.id, 'gewerk', 'B');
      setzeZeile(liste, 'maengel', a.id, 'verantw', 'Messeplatz');
      const eigen = fx.leeresProtokoll(new Date(2026, 11, 17, 12, 0));
      setzeFeld(eigen, 'standtyp', 'Eigener Typ');
      const b = fuegeZeileHinzu(eigen, 'maengel');
      setzeZeile(eigen, 'maengel', b.id, 'gewerk', 'Sonstiges');
      setzeZeile(eigen, 'maengel', b.id, 'verantw', 'Messe Muster AG');
      await db.speichere(liste);
      await db.speichere(eigen);
      db.schliesse();
      return { liste: liste.id, eigen: eigen.id };
    });
    await page.goto(`${baseUrl}#protokoll/${ids.liste}`);
    await page.locator('#standdaten').waitFor();
    assert.equal(await page.locator('#f-standtyp').inputValue(), 'Reihenstand');
    const liste = await leseMangel(page, 0);
    assert.equal(liste.gewerk, 'B');
    assert.equal(liste.verantw, 'Messeplatz');
    assert.equal(await page.locator('#f-standtyp-text').isVisible(), false, 'Textfeld bei einem Wert der Liste sichtbar');
    await page.goto(`${baseUrl}#protokoll/${ids.eigen}`);
    await page.locator('#standdaten').waitFor();
    assert.equal(await page.locator('#f-standtyp').inputValue(), '__andere__');
    assert.equal(await page.locator('#f-standtyp-text').inputValue(), 'Eigener Typ');
    const eigenM = await leseMangel(page, 0);
    assert.equal(eigenM.gewerk, 'Sonstiges');
    assert.equal(eigenM.verantw, 'Messe Muster AG');
    await context.close();

    // ---- (d) Unterschriften-Regel: eine Änderung über «Andere» fragt nach, «Abbrechen» stellt den Wert wieder her
    ({ context, page } = await neueSeite(browser));
    await page.goto(baseUrl);
    const idSig = await page.evaluate(async () => {
      const { createDb } = await import('./js/db.js');
      const fx = await import('./tests/fixtures/beispiel.js');
      const db = createDb();
      const p = fx.beispielProtokoll();
      await db.speichere(p);
      db.schliesse();
      return p.id;
    });
    await page.goto(`${baseUrl}#protokoll/${idSig}`);
    await page.locator('#standdaten').waitFor();
    const fragen = [];
    page.on('dialog', (d) => { fragen.push(d.message()); d.dismiss(); });
    await page.locator('#f-standtyp').selectOption({ label: ANDERE });
    await page.waitForFunction(() => document.querySelector('#f-standtyp').value === 'Eckstand');
    assert.deepEqual(fragen, ['Eine Änderung löscht beide Unterschriften. Fortfahren?']);
    assert.equal(await page.locator('#f-standtyp-text').isVisible(), false);
    await context.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  },
};
