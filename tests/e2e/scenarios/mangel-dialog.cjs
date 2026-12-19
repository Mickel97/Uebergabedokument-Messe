// Pop-up «Mangel erfassen»: Wird bei einer Position der Checkliste «Mangel» gewählt, öffnet sich ein Fenster, das Gewerk ist
// vorgewählt, «Mangel übernehmen» legt einen Eintrag in der Mängelliste an.
const assert = require('node:assert/strict');

async function neueSeite(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  await page.addInitScript(() => { window.__uebergabeTest = { autosaveMs: 150, flushMs: 1500 }; });
  return { context, page };
}

const gewerkOeffnen = async (page, code) => {
  const g = page.locator(`.gewerk[data-code="${code}"]`);
  if (!(await g.evaluate((e) => e.classList.contains('open')))) await g.locator('h3 .titel').click();
  return g;
};
const setzeMangel = (g, id) => g.locator(`[data-id="${id}"] label`, { hasText: 'Mangel' }).click();
const dialog = (page) => page.locator('dialog.mangel-dialog');
const maengelStand = (page) =>
  page.evaluate(async () => {
    const { createDb } = await import('./js/db.js');
    const db = createDb();
    try { const p = await db.ladeAktuellenEntwurf(); return { maengel: p.maengel.map((m) => ({ gewerk: m.gewerk, position: m.position, ort: m.ort, text: m.text, prio: m.prio, frist: m.frist, verantw: m.verantw })), unterschriften: [Boolean(p.sigK), Boolean(p.sigE)] }; } finally { db.schliesse(); }
  });
const gespeichert = (page) => page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();

module.exports = {
  name: 'mangel-dialog',
  async run({ browser, baseUrl }) {
    // ---- (a) Mangel wählen: Fenster mit Gewerk und Position, erfassen, in der Mängelliste mit vorgewähltem Gewerk
    let { context, page } = await neueSeite(browser);
    await page.goto(`${baseUrl}#neu`);
    await page.locator('#standdaten').waitFor();
    const b = await gewerkOeffnen(page, 'B');
    assert.equal(await dialog(page).count(), 0);
    await setzeMangel(b, 'B01');
    await dialog(page).waitFor();
    assert.equal(await page.locator('#dlg-titel').textContent(), 'Mangel erfassen');
    const kontext = await dialog(page).locator('.dialog-kontext').allTextContents();
    assert.deepEqual(kontext, ['Gewerk: B Grafik und Beschriftung', 'Position: Wandgrafiken / Digitaldrucke (Motiv, Farbe, keine Blasen)']);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'dlg-ort', 'Fokus nicht im ersten Feld');
    await page.locator('#dlg-ort').fill('Rückwand');
    await page.locator('#dlg-text').fill('Blasen im Druck');
    await dialog(page).locator('input[name="dlg_prio"][value="2"]').check();
    await page.locator('#dlg-frist').fill('9.1.2027');
    await page.locator('#dlg-verantw').selectOption('Michael Leu, 079 333 21 16');
    await page.getByRole('button', { name: 'Mangel übernehmen' }).click();
    await dialog(page).waitFor({ state: 'detached' });
    await page.waitForTimeout(450); // 400 ms lang verschluckt die App einen zweiten Tipp (Doppeltipp), danach gilt wieder jeder Klick
    await gespeichert(page);
    assert.equal(await page.locator('.mangel').count(), 1);
    const karte = page.locator('.mangel').first();
    assert.equal(await karte.locator('select[data-feld="gewerk"]').inputValue(), 'B', 'Gewerk nicht vorgewählt');
    assert.equal(await karte.locator('[data-feld="ort"]').inputValue(), 'Rückwand');
    assert.equal(await karte.locator('[data-feld="text"]').inputValue(), 'Blasen im Druck');
    assert.equal(await karte.locator('input[type=radio][value="2"]').isChecked(), true);
    assert.equal(await karte.locator('[data-feld="frist"]').inputValue(), '9.1.2027');
    assert.equal(await karte.locator('select[data-feld="verantw"]').inputValue(), 'Michael Leu, 079 333 21 16');
    assert.deepEqual((await maengelStand(page)).maengel, [{ gewerk: 'B', position: 'B01', ort: 'Rückwand', text: 'Blasen im Druck', prio: '2', frist: '9.1.2027', verantw: 'Michael Leu, 079 333 21 16' }]);
    assert.equal(await b.locator('[data-id="B01"] .mangelmarke').textContent(), 'Mangel erfasst');
    assert.match(await b.locator('.cnt').textContent(), /1 Mangel/);

    // ---- (b) Abbrechen legt nichts an, die Position bietet «Mangel erfassen» an, Esc schliesst, später erfassen geht
    await setzeMangel(b, 'B02');
    await dialog(page).waitFor();
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await dialog(page).waitFor({ state: 'detached' });
    await page.waitForTimeout(450); // 400 ms lang verschluckt die App einen zweiten Tipp (Doppeltipp), danach gilt wieder jeder Klick
    assert.equal(await page.locator('.mangel').count(), 1, 'Abbrechen hat einen Mangel angelegt');
    assert.equal(await b.locator('[data-id="B02"] input[value="warn"]').isChecked(), true, 'Status ging verloren');
    const spaeter = b.locator('[data-id="B02"] .mangelmarke').getByRole('button', { name: 'Mangel erfassen' });
    await spaeter.click();
    await dialog(page).waitFor();
    await page.keyboard.press('Escape');
    await dialog(page).waitFor({ state: 'detached' });
    await page.waitForTimeout(450); // 400 ms lang verschluckt die App einen zweiten Tipp (Doppeltipp), danach gilt wieder jeder Klick
    assert.equal(await page.locator('.mangel').count(), 1, 'Esc hat einen Mangel angelegt');
    await spaeter.click();
    await dialog(page).waitFor();
    // Verantwortlich von Hand eintragen
    await page.locator('#dlg-verantw').selectOption({ label: 'Andere, von Hand eintragen' });
    await page.locator('#dlg-verantw-text').fill('Hallenmeister Messe');
    await page.locator('#dlg-text').fill('Logo schief');
    await page.getByRole('button', { name: 'Mangel übernehmen', exact: true }).click();
    await dialog(page).waitFor({ state: 'detached' });
    await page.waitForTimeout(450); // 400 ms lang verschluckt die App einen zweiten Tipp (Doppeltipp), danach gilt wieder jeder Klick
    await gespeichert(page);
    let stand = await maengelStand(page);
    assert.equal(stand.maengel.length, 2);
    assert.deepEqual(stand.maengel[1], { gewerk: 'B', position: 'B02', ort: '', text: 'Logo schief', prio: '', frist: '', verantw: 'Hallenmeister Messe' });
    assert.equal(await b.locator('[data-id="B02"] .mangelmarke').textContent(), 'Mangel erfasst');

    // ---- (c) Kein zweites Fenster, wenn zur Position schon ein Mangel besteht
    await b.locator('[data-id="B01"] label', { hasText: 'i.O.' }).click();
    assert.equal(await b.locator('[data-id="B01"] .mangelmarke').textContent(), '', 'Marke bei Status i.O.');
    await setzeMangel(b, 'B01');
    await page.waitForTimeout(300);
    assert.equal(await dialog(page).count(), 0, 'zweites Fenster für dieselbe Position');
    assert.equal(await page.locator('.mangel').count(), 2);

    // ---- (d) Eigene Position, Eingaben mit Enter übernehmen nichts
    const c = await gewerkOeffnen(page, 'C');
    await c.getByRole('button', { name: '+ Position' }).click();
    await c.getByPlaceholder('Eigene Position beschreiben').fill('Spezialvitrine');
    await c.locator('.item.extra label', { hasText: 'Mangel' }).click();
    await dialog(page).waitFor();
    assert.deepEqual(await dialog(page).locator('.dialog-kontext').allTextContents(), ['Gewerk: C Mobiliar', 'Position: Spezialvitrine']);
    await page.locator('#dlg-ort').fill('Eingang');
    await page.locator('#dlg-ort').press('Enter');
    await page.waitForTimeout(200);
    assert.equal(await dialog(page).count(), 1, 'Enter hat das Fenster geschlossen');
    assert.equal(await page.locator('.mangel').count(), 2, 'Enter hat einen Mangel angelegt');
    await page.getByRole('button', { name: 'Mangel übernehmen', exact: true }).click();
    await dialog(page).waitFor({ state: 'detached' });
    await page.waitForTimeout(450); // 400 ms lang verschluckt die App einen zweiten Tipp (Doppeltipp), danach gilt wieder jeder Klick
    await gespeichert(page);
    stand = await maengelStand(page);
    assert.equal(stand.maengel[2].gewerk, 'C');
    assert.equal(stand.maengel[2].ort, 'Eingang');
    assert.ok(stand.maengel[2].position && stand.maengel[2].position !== 'C01');

    // ---- (e) Übernehmen und Foto aufnehmen: Die Kamera (Dateiauswahl) öffnet sich aus dem Tipp
    const d = await gewerkOeffnen(page, 'D');
    await setzeMangel(d, 'D01');
    await dialog(page).waitFor();
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Mit Foto übernehmen' }).click()]);
    assert.equal(chooser.isMultiple(), false, 'Kamera statt Galerie erwartet');
    await dialog(page).waitFor({ state: 'detached' });
    await page.waitForTimeout(450); // 400 ms lang verschluckt die App einen zweiten Tipp (Doppeltipp), danach gilt wieder jeder Klick
    assert.equal(await page.locator('.mangel').count(), 4);

    // ---- (f) Mangel aus der Mängelliste entfernen: die Position bietet wieder «Mangel erfassen» an
    await page.locator('.mangel').nth(3).getByRole('button', { name: 'Entfernen' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.mangel').length === 3);
    assert.equal(await d.locator('[data-id="D01"] .mangelmarke').getByRole('button', { name: 'Mangel erfassen' }).count(), 1);
    await context.close();

    // ---- (g) Unterschriebenes Protokoll: Abbrechen der Rückfrage zeigt kein Fenster, OK führt zum Fenster und zu einer einzigen Rückfrage
    ({ context, page } = await neueSeite(browser));
    await page.goto(baseUrl);
    const id = await page.evaluate(async () => {
      const { createDb } = await import('./js/db.js');
      const fx = await import('./tests/fixtures/beispiel.js');
      const db = createDb();
      const p = fx.beispielProtokoll();
      p.maengel = [];
      delete p.check.D01;
      await db.speichere(p);
      db.schliesse();
      return p.id;
    });
    await page.goto(`${baseUrl}#protokoll/${id}`);
    await page.locator('#standdaten').waitFor();
    const dd = await gewerkOeffnen(page, 'D');
    const fragen = [];
    let antwort = 'dismiss';
    page.on('dialog', (x) => { fragen.push(x.message()); x[antwort](); });
    await setzeMangel(dd, 'D01');
    await page.waitForTimeout(500);
    assert.equal(await dialog(page).count(), 0, 'Fenster trotz abgebrochener Rückfrage');
    assert.equal(await dd.locator('[data-id="D01"] input[value="warn"]').isChecked(), false, 'Status trotz Abbruch gesetzt');
    assert.equal(await page.locator('.mangel').count(), 0);
    antwort = 'accept';
    const dd2 = await gewerkOeffnen(page, 'D');
    await setzeMangel(dd2, 'D01');
    await dialog(page).waitFor();
    await page.locator('#dlg-text').fill('Leuchtmittel defekt');
    await page.getByRole('button', { name: 'Mangel übernehmen', exact: true }).click();
    await dialog(page).waitFor({ state: 'detached' });
    await page.waitForTimeout(450); // 400 ms lang verschluckt die App einen zweiten Tipp (Doppeltipp), danach gilt wieder jeder Klick
    await gespeichert(page);
    assert.deepEqual(fragen, ['Eine Änderung löscht beide Unterschriften. Fortfahren?', 'Eine Änderung löscht beide Unterschriften. Fortfahren?'], `Rückfragen: ${fragen.length}`);
    stand = await maengelStand(page);
    assert.equal(stand.maengel.length, 1);
    assert.deepEqual(stand.unterschriften, [false, false]);
    await context.close();
  },
};
