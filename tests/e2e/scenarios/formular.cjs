const assert = require('node:assert/strict');
// Aktionen des Protokolls (Jetzt speichern, Alles zuklappen) stehen im Menü des Protokoll-Kopfes
const imMenue = async (page, name) => {
  if (await page.locator('.p-menue-liste').isHidden()) await page.locator('.p-menue').click();
  await page.locator('.p-menue-liste').getByRole('button', { name, exact: true }).click();
};
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const lang = (n, z = 'x') => z.repeat(n);

async function schemaLaden(root) {
  return import(pathToFileURL(path.join(root, 'js/schema.js')).href);
}

async function warteGespeichert(page) {
  await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor({ timeout: 10000 });
}

// Wartet, bis die Unterschrift wirklich in der Datenbank liegt. Der Status «Entwurf gespeichert um» steht schon von früheren
// Änderungen da und sagt nichts darüber, ob die Unterschrift bereits geschrieben ist.
async function warteSignaturGespeichert(page, art) {
  // Eigene Schleife: waitForFunction wartet nicht auf ein Promise der Prüffunktion
  const ende = Date.now() + 10000;
  while (Date.now() < ende) {
    const da = await page.evaluate(async (a) => {
      const { createDb } = await import('./js/db.js');
      const db = createDb();
      try {
        const p = await db.ladeAktuellenEntwurf();
        return Boolean(p?.[`sig${a}`]?.bild);
      } finally {
        db.schliesse();
      }
    }, art);
    if (da) return;
    await page.waitForTimeout(100);
  }
  throw new Error(`Unterschrift ${art} wurde nicht gespeichert`);
}

async function oeffne(page, baseUrl) {
  await page.goto(`${baseUrl}#protokoll`);
  await page.locator('#standdaten').waitFor();
}

async function gewerkOeffnen(page, code) {
  const g = page.locator(`.gewerk[data-code="${code}"]`);
  if (!(await g.evaluate((el) => el.classList.contains('open')))) await g.locator('h3').click();
  return g;
}

async function zeichne(page, art) {
  const c = page.locator(`canvas[data-sig="${art}"]`);
  await c.scrollIntoViewIfNeeded();
  const b = await c.boundingBox();
  await page.mouse.move(b.x + 20, b.y + 60);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(b.x + 20 + i * 25, b.y + 60 + (i % 2) * 40, { steps: 3 });
  await page.mouse.up();
}

module.exports = {
  name: 'formular',
  async run({ browser, baseUrl, root }) {
    const schema = await schemaLaden(root);
    const kontext = () => browser.newContext({ viewport: { width: 390, height: 844 } });

    // ---- (g) Navigation: Startseite und Menü
    let context = await kontext();
    let page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(baseUrl);
    await page.getByRole('button', { name: 'Meine Protokolle' }).waitFor();
    await page.getByRole('button', { name: 'Menü' }).click();
    assert.ok(await page.locator('#menu [data-route="protokolle"]').isVisible(), 'Menüeintrag Meine Protokolle fehlt');
    assert.ok(await page.locator('#menu [data-route="neu"]').isVisible(), 'Menüeintrag Neues Protokoll fehlt');
    assert.ok(await page.locator('#menu [data-route="vorlage"]').isVisible(), 'Menüeintrag Leere Druckvorlage fehlt');
    assert.equal(await page.locator('#menu [data-route="probe"]').count(), 0, 'Menüeintrag Technik-Probe ist noch da');
    await page.getByRole('button', { name: 'Menü' }).click();
    await page.getByRole('button', { name: 'Neues Protokoll' }).first().click();
    await page.locator('#standdaten').waitFor();

    // ---- (a) Ausfüllen über die Beschriftungen, Status, Zähler, Zeilen, Unterschrift
    await page.getByLabel('Messe / Veranstaltung').fill('Probemesse 2027');
    await page.getByLabel('Halle', { exact: true }).fill('5');
    await page.getByLabel('Standnummer').fill('C 117');
    await page.getByLabel('Standtyp', { exact: true }).selectOption('Eckstand');
    await page.getByLabel('Datum Übergabe', { exact: true }).fill('2026-12-17');
    await page.getByLabel('Uhrzeit Übergabe', { exact: true }).fill('09:30');
    await page.getByLabel('Firma', { exact: true }).first().fill('Muster AG');
    await page.getByLabel('Notfallnummer während der Messe').fill('+41 79 000 00 00');

    const a = await gewerkOeffnen(page, 'A');
    await a.locator('[data-id="A01"] label', { hasText: 'i.O.' }).click();
    await a.locator('[data-id="A02"] label', { hasText: 'i.O.' }).click();
    assert.match(await a.locator('.cnt').textContent(), /2\/9/);
    const b = await gewerkOeffnen(page, 'B');
    await b.locator('[data-id="B01"] label', { hasText: 'Mangel' }).click();
    await page.locator('dialog.mangel-dialog').waitFor(); // Pop-up «Mangel erfassen»: hier nur wegklicken, getestet in mangel-dialog
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await page.waitForTimeout(450); // 400 ms lang verschluckt die App einen zweiten Tipp (Doppeltipp)
    assert.match(await b.locator('.cnt').textContent(), /1\/5, 1 Mangel/);

    // «Alle i.O.» lässt den erfassten Mangel stehen (Review Focus 4)
    await b.getByRole('button', { name: 'Alle i.O.' }).click();
    assert.equal(await b.locator('[data-id="B01"] input[value="warn"]').isChecked(), true, 'Mangel wurde überschrieben');
    assert.match(await b.locator('.cnt').textContent(), /5\/5, 1 Mangel/);

    // eigene Position
    await a.getByRole('button', { name: '+ Position' }).click();
    await a.getByPlaceholder('Eigene Position beschreiben').fill('Stützen');
    assert.match(await a.locator('.cnt').textContent(), /2\/10/);
    await a.getByPlaceholder(/Bemerkung zu/).fill('Wand links nachbessern');

    // Mangel erfassen: keine Priorität vorgewählt, Verantwortlich EVENOMENT AG
    await page.getByRole('button', { name: '+ Mangel erfassen' }).click();
    const mangel = page.locator('.mangel').first();
    assert.equal(await mangel.locator('input[type=radio]:checked').count(), 0, 'Priorität ist vorgewählt');
    assert.equal(await mangel.locator('select[data-feld="verantw"]').inputValue(), 'EVENOMENT AG');
    await mangel.locator('[data-feld="ort"]').fill('Rückwand links');
    await mangel.locator('[data-feld="text"]').fill('Kratzer im Lack');
    await mangel.locator('input[type=radio][value="2"]').check();
    await mangel.locator('[data-feld="frist"]').fill('9.1.2027');

    // Nachbestellung
    await page.locator('#nachbestellungen tbody tr').first().locator('[data-feld="was"]').fill('2 Stühle');
    await page.locator('#nachbestellungen tbody tr').first().locator('[data-feld="menge"]').fill('2');

    // Abnahme und Unterschrift
    await page.locator('input[name="entscheid"][value="zurueckgestellt"]').check();
    await page.locator('[data-k="neuer_termin"]').fill('8.1.2027 09:00');
    await page.locator('[data-k="vereinbarungen"]').fill('Nachbesserung bis 8.1.2027');
    await page.locator('[data-k="sig_k_name"]').fill('Regula Brändli');
    await zeichne(page, 'K');
    await warteGespeichert(page);
    await warteSignaturGespeichert(page, 'K');

    // Neuladen und Neustart (neuer Tab im selben Profil): alles wieder da
    for (const aktion of ['reload', 'neuerTab']) {
      if (aktion === 'reload') await page.reload();
      else {
        await page.close();
        page = await context.newPage();
        page.setDefaultTimeout(15000);
      }
      await oeffne(page, baseUrl);
      assert.equal(await page.getByLabel('Messe / Veranstaltung').inputValue(), 'Probemesse 2027');
      assert.equal(await page.getByLabel('Standtyp', { exact: true }).inputValue(), 'Eckstand');
      assert.equal(await page.getByLabel('Datum Übergabe', { exact: true }).inputValue(), '2026-12-17');
      assert.equal(await page.getByLabel('Notfallnummer während der Messe').inputValue(), '+41 79 000 00 00');
      const ga = await gewerkOeffnen(page, 'A');
      assert.match(await ga.locator('.cnt').textContent(), /2\/10/);
      assert.equal(await ga.getByPlaceholder('Eigene Position beschreiben').inputValue(), 'Stützen');
      assert.equal(await ga.getByPlaceholder(/Bemerkung zu/).inputValue(), 'Wand links nachbessern');
      const gb = await gewerkOeffnen(page, 'B');
      assert.match(await gb.locator('.cnt').textContent(), /5\/5, 1 Mangel/);
      const m = page.locator('.mangel').first();
      assert.equal(await m.locator('[data-feld="text"]').inputValue(), 'Kratzer im Lack');
      assert.equal(await m.locator('input[type=radio][value="2"]').isChecked(), true);
      assert.equal(await page.locator('#nachbestellungen tbody tr').first().locator('[data-feld="was"]').inputValue(), '2 Stühle');
      assert.equal(await page.locator('input[name="entscheid"][value="zurueckgestellt"]').isChecked(), true);
      assert.equal(await page.locator('[data-k="neuer_termin"]').inputValue(), '8.1.2027 09:00');
      assert.equal(await page.locator('[data-k="sig_k_name"]').inputValue(), 'Regula Brändli');
      // Das Bild wird asynchron dekodiert und gezeichnet: bis zu 5 s warten, nicht sofort lesen
      const zaehlePixel = (c) => {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
        return n;
      };
      await page.waitForFunction((fn) => new Function(`return (${fn})`)()(document.querySelector('canvas[data-sig="K"]')) > 100, zaehlePixel.toString(), { timeout: 5000 }).catch(() => {});
      const dunkel = await page.locator('canvas[data-sig="K"]').evaluate(zaehlePixel);
      assert.ok(dunkel > 100, `Unterschrift nach ${aktion} nicht wiederhergestellt (${dunkel} Pixel)`);
    }
    await context.close();

    // ---- (b) Letzte Eingabe geht beim Verlassen nicht verloren: Verzögerung künstlich lang, Speichern über pagehide
    context = await kontext();
    await context.addInitScript(() => {
      globalThis.__uebergabeTest = { autosaveMs: 60000 };
    });
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    await oeffne(page, baseUrl);
    await page.getByLabel('Standname / Aussteller').fill('Sofort gespeichert');
    const zweite = await context.newPage();
    await zweite.goto(`${baseUrl}#protokoll`);
    await zweite.locator('#standdaten').waitFor();
    assert.equal(await zweite.getByLabel('Standname / Aussteller').inputValue(), '', 'Wert war schon vor dem Verlassen gespeichert, Test sagt nichts');
    await zweite.close();
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    const dritte = await context.newPage();
    await dritte.goto(`${baseUrl}#protokoll`);
    await dritte.locator('#standdaten').waitFor();
    await dritte.waitForFunction(() => document.querySelector('[data-k="standname"]')?.value === 'Sofort gespeichert', null, { timeout: 5000 });
    await context.close();

    // ---- (c) Speichern scheitert: sichtbare Meldung, Eingabe bleibt im Feld
    context = await kontext();
    await context.addInitScript(() => {
      const echt = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (globalThis.__speicherVoll) throw new DOMException('voll', 'QuotaExceededError');
        return echt.apply(this, args);
      };
    });
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    await oeffne(page, baseUrl);
    await page.evaluate(() => {
      globalThis.__speicherVoll = true;
    });
    await page.getByLabel('Messe / Veranstaltung').fill('Nicht speicherbar');
    const meldung = page.locator('[role="alert"]', { hasText: 'Der Entwurf konnte nicht gespeichert werden' });
    await meldung.waitFor({ timeout: 10000 });
    assert.match(await meldung.textContent(), /Speicher voll/);
    assert.equal(await page.getByLabel('Messe / Veranstaltung').inputValue(), 'Nicht speicherbar');
    await page.evaluate(() => {
      globalThis.__speicherVoll = false;
    });
    await page.getByLabel('Messe / Veranstaltung').fill('Nicht speicherbar 2');
    await warteGespeichert(page);
    assert.equal(await meldung.isVisible(), false, 'Meldung bleibt nach erfolgreichem Speichern stehen');
    await context.close();

    // ---- (d) Lange Texte, fremde Zeichen: Blatt bleibt schmal, nichts geht verloren
    context = await kontext();
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    await oeffne(page, baseUrl);
    await page.getByLabel('Messe / Veranstaltung').fill(lang(300));
    await page.getByLabel('Standname / Aussteller').fill('Привет Łukasz 😀');
    await page.locator('[data-k="vereinbarungen"]').fill(lang(400, 'ä'));
    await page.getByRole('button', { name: '+ Mangel erfassen' }).click();
    await page.locator('.mangel').first().locator('[data-feld="text"]').fill(lang(500, 'M'));
    await page.getByRole('button', { name: '+ Person' }).click();
    await page.locator('#kontakte tbody tr').first().locator('[data-feld="name"]').fill(lang(200, 'W'));
    await warteGespeichert(page);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Seite wurde durch langen Text breiter');
    await page.reload();
    await oeffne(page, baseUrl);
    assert.equal(await page.getByLabel('Messe / Veranstaltung').inputValue(), lang(300));
    assert.equal(await page.getByLabel('Standname / Aussteller').inputValue(), 'Привет Łukasz 😀');
    assert.equal(await page.locator('[data-k="vereinbarungen"]').inputValue(), lang(400, 'ä'));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Seite nach Neuladen zu breit');
    await context.close();

    // ---- (e) Offline: nach aktivem Service Worker ausfüllen und neu laden
    context = await kontext();
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(baseUrl);
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller);
    await context.setOffline(true);
    await oeffne(page, baseUrl);
    await page.reload();
    await page.locator('#standdaten').waitFor();
    await page.getByLabel('Messe / Veranstaltung').fill('Offline erfasst');
    await warteGespeichert(page);
    await page.reload();
    await page.locator('#standdaten').waitFor();
    assert.equal(await page.getByLabel('Messe / Veranstaltung').inputValue(), 'Offline erfasst');
    await context.close();

    // ---- (f) Wortprobe: geschützte Sätze stehen wortgleich im sichtbaren Formular
    context = await kontext();
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    await oeffne(page, baseUrl);
    await imMenue(page, 'Alles zuklappen');
    await imMenue(page, 'Alles aufklappen');
    const sichtbar = (await page.locator('#protokoll-formular').innerText()).replace(/\s+/g, ' ');
    const normal = (s) => s.replace(/\s+/g, ' ');
    assert.ok(sichtbar.includes(normal(schema.RECHTSTEXT[1].text)), 'Rechtstext «Haftung ab Übergabe» fehlt');
    assert.ok(sichtbar.includes(normal(schema.ENTSCHEIDE[1].text)), 'Text der Abnahme mit Vorbehalt fehlt');
    assert.ok(sichtbar.includes(normal(schema.GEWERKE[2].positionen[4].text)), 'Gewerk-Position fehlt');
    assert.ok(sichtbar.includes(normal(schema.UNTERLAGEN[8].text)), 'Unterlage fehlt');
    assert.ok(sichtbar.includes(normal(schema.TEXTE.grundlage)), 'Grundlage-Zeile fehlt');
    for (const a of schema.ABSCHNITTE) assert.ok(sichtbar.toUpperCase().includes(`${a.nr}${a.titel.toUpperCase()}`.replace(/\s+/g, ' ')) || sichtbar.toUpperCase().includes(a.titel.toUpperCase()), `Abschnitt ${a.nr} fehlt`);

    // «Formular leeren» fragt nach und leert dann
    await page.getByLabel('Messe / Veranstaltung').fill('Wird geleert');
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Formular leeren' }).click();
    await page.waitForFunction(() => document.querySelector('[data-k="messe"]')?.value === '');
    await context.close();
  },
};
