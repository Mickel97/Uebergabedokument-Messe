// Liste «Meine Protokolle»: neu anlegen, öffnen, duplizieren, löschen, als Datei sichern und laden, Routen.
const assert = require('node:assert/strict');

// Die Aktionen einer Karte stehen im Menü «Weitere Aktionen»: öffnen, Eintrag wählen
const aktion = async (karte, name) => {
  await karte.getByRole('button', { name: /^Weitere Aktionen/ }).click();
  await karte.page().getByRole('menuitem', { name }).click();
};
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

async function neueSeite(browser, baseUrl) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  await page.addInitScript(() => { window.__uebergabeTest = { autosaveMs: 150 }; });
  await page.goto(baseUrl);
  return { context, page };
}

// Legt über die Datenbank an: Entwurf A (Messe «Alpha»), Entwurf B (Messe «Beta», mit Mangel und Foto), abgeschlossenes C («Gamma»)
async function seed(page) {
  return page.evaluate(async () => {
    const { createDb } = await import('./js/db.js');
    const fx = await import('./tests/fixtures/beispiel.js');
    const { schliesseAb } = await import('./js/abschluss.js');
    const { fuegeFotoHinzu } = await import('./js/protokoll.js');
    const db = createDb();
    const a = fx.beispielProtokoll(new Date(2026, 11, 17, 9, 0));
    a.fields.messe = 'Alpha';
    a.updatedAt = new Date(2026, 11, 17, 9, 0).toISOString();
    const b = fx.beispielProtokoll(new Date(2026, 11, 17, 10, 0));
    b.fields.messe = 'Beta';
    b.updatedAt = new Date(2026, 11, 17, 10, 0).toISOString();
    fuegeFotoHinzu(b, b.maengel[0].id, { id: 'foto-b', bytes: 1000, breite: 10, hoehe: 10 });
    await db.speichereFoto({ id: 'foto-b', protokollId: b.id, mangelId: b.maengel[0].id, data: new Uint8Array([1, 2, 3]).buffer, bytes: 3, typ: 'image/jpeg' });
    const c0 = fx.beispielProtokoll(new Date(2026, 11, 17, 8, 0));
    c0.fields.messe = 'Gamma';
    const c = schliesseAb(c0, new Date(2026, 11, 17, 11, 8));
    await db.speichere(a);
    await db.speichere(b);
    await db.speichereAbschluss(c, { data: new TextEncoder().encode('%PDF-1.4 Gamma').buffer, name: 'g.pdf', bytes: 14, erstellt: c.lockedAt });
    db.schliesse();
    return { a: a.id, b: b.id, c: c.id };
  });
}

const dbStand = (page) =>
  page.evaluate(async () => {
    const { createDb } = await import('./js/db.js');
    const db = createDb();
    try {
      const liste = await db.uebersicht();
      const r = { liste, fotos: {}, pdfs: {} };
      for (const p of liste) {
        r.fotos[p.id] = (await db.fotoIds(p.id)).length;
        r.pdfs[p.id] = Boolean(await db.ladePdf(p.id));
      }
      return r;
    } finally {
      db.schliesse();
    }
  });

module.exports = {
  name: 'liste',
  async run({ browser, baseUrl }) {
    // ---- (a) Leere Liste, Neues Protokoll legt einen Entwurf an und öffnet ihn unter #protokoll/<id>
    let { context, page } = await neueSeite(browser, baseUrl);
    await page.goto(`${baseUrl}#protokolle`);
    await page.getByRole('heading', { name: 'Meine Protokolle' }).waitFor();
    assert.match(await page.locator('.liste-leer').textContent(), /Noch keine Protokolle\. Mit «Neues Protokoll» beginnen Sie eine Übergabe\./);
    await page.locator('#neues-protokoll').click();
    await page.locator('#standdaten').waitFor();
    assert.match(page.url(), /#protokoll\/[\w-]+$/);
    await page.getByLabel('Messe / Veranstaltung').fill('Neu angelegt');
    await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
    await page.goto(`${baseUrl}#protokolle`);
    await page.locator('.protokoll-karte').first().waitFor();
    assert.equal(await page.locator('.protokoll-karte').count(), 1);
    assert.match(await page.locator('.protokoll-karte').first().textContent(), /Neu angelegt/);
    await context.close();

    // ---- (b) Drei Protokolle: neueste zuerst, Angaben und Marken, Öffnen führt zum richtigen Protokoll
    ({ context, page } = await neueSeite(browser, baseUrl));
    const id = await seed(page);
    await page.goto(`${baseUrl}#protokolle`);
    await page.locator('.protokoll-karte').nth(2).waitFor();
    const titel = await page.locator('.protokoll-karte .karten-titel').allTextContents();
    // Zwei Gruppen: erst die Entwürfe (neueste zuerst), dann die Abgeschlossenen
    assert.deepEqual(titel.map((t) => t.split(',')[0]), ['Beta', 'Alpha', 'Gamma'], `Reihenfolge nach «zuletzt geändert»: ${titel}`);
    assert.deepEqual(await page.locator('.liste-gruppentitel').allTextContents(), ['Entwürfe', 'Abgeschlossen']);
    const gamma = page.locator(`.protokoll-karte[data-id="${id.c}"]`);
    assert.match(await gamma.locator('.status-marke').textContent(), /Abgeschlossen/);
    assert.match(await gamma.textContent(), /Abgeschlossen am 17\.12\.2026 um 11:08/);
    assert.match(await page.locator(`.protokoll-karte[data-id="${id.b}"] .status-marke`).textContent(), /Entwurf/);
    assert.match(await page.locator(`.protokoll-karte[data-id="${id.b}"]`).textContent(), /Mängel: 3, Fotos: 1/);
    assert.match(await page.locator(`.protokoll-karte[data-id="${id.a}"]`).textContent(), /Stand C 117/);
    await page.locator(`.protokoll-karte[data-id="${id.b}"]`).getByRole('button', { name: 'Öffnen' }).click();
    await page.locator('#standdaten').waitFor();
    assert.equal(await page.getByLabel('Messe / Veranstaltung').inputValue(), 'Beta');
    assert.ok(page.url().endsWith(`#protokoll/${id.b}`));

    // ---- (c) Duplizieren: nur Stammdaten, Kopie wird geöffnet, Original bleibt
    await page.goto(`${baseUrl}#protokolle`);
    await aktion(page.locator(`.protokoll-karte[data-id="${id.a}"]`), 'Duplizieren');
    await page.locator('#standdaten').waitFor();
    assert.ok(!page.url().endsWith(`#protokoll/${id.a}`), 'Kopie hat die ID des Originals');
    assert.equal(await page.getByLabel('Messe / Veranstaltung').inputValue(), 'Alpha');
    assert.equal(await page.getByLabel('Halle', { exact: true }).inputValue(), '', 'Halle darf nicht übernommen werden');
    assert.equal(await page.getByLabel('Standnummer').inputValue(), '', 'Standnummer darf nicht übernommen werden');
    assert.equal(await page.locator('.mangel').count(), 0, 'Mängel dürfen nicht übernommen werden');
    assert.match(await page.locator('#speicherstatus').textContent(), /Kopie erstellt\. Übernommen sind nur die Stammdaten\./);
    let stand = await dbStand(page);
    assert.equal(stand.liste.length, 4);
    assert.equal(stand.liste.filter((p) => p.messe === 'Alpha').length, 2, 'Original und Kopie');

    // ---- (c2) Kopie für einen anderen Kunden: Messe und EVENOMENT-Kontakte bleiben, Kundendaten und Stand leer, Original unverändert
    const { context: ctxK, page: pageK } = await neueSeite(browser, baseUrl);
    const idk = await seed(pageK);
    await pageK.goto(`${baseUrl}#protokolle`);
    const vorherA = await pageK.evaluate(async (pid) => { const { createDb } = await import('./js/db.js'); const db = createDb(); const p = await db.lade(pid); db.schliesse(); return JSON.stringify(p); }, idk.a);
    await aktion(pageK.locator(`.protokoll-karte[data-id="${idk.a}"]`), /^Für anderen Kunden/);
    await pageK.locator('#standdaten').waitFor();
    assert.ok(!pageK.url().endsWith(`#protokoll/${idk.a}`), 'Kopie hat die ID des Originals');
    assert.equal(await pageK.locator('#f-messe').inputValue(), 'Alpha');
    const original = JSON.parse(vorherA);
    assert.ok(original.fields.k_firma && original.fields.e_pl && original.fields.gelaende, 'Testdaten haben keine Kundenfirma oder Projektleitung');
    assert.equal(await pageK.locator('#f-gelaende').inputValue(), original.fields.gelaende, 'Ort nicht übernommen');
    assert.equal(await pageK.locator('#f-e_pl').inputValue(), original.fields.e_pl, 'Projektleitung nicht übernommen');
    for (const k of ['k_firma', 'k_name', 'k_tel', 'k_mail', 'halle', 'standnr', 'standname']) {
      assert.equal(await pageK.locator(`#f-${k}`).inputValue(), '', `${k} darf nicht übernommen werden`);
    }
    assert.equal(await pageK.locator('.mangel').count(), 0);
    assert.match(await pageK.locator('#speicherstatus').textContent(), /^Kopie für einen anderen Kunden erstellt\. Übernommen sind Messe, Ort, Termine und die Kontakte von EVENOMENT\. Die Kundendaten sind leer\.$/);
    const kopieStand = await pageK.evaluate(async (hash) => { const { createDb } = await import('./js/db.js'); const db = createDb(); const p = await db.lade(hash.split('/')[1]); db.schliesse(); return { extra: p.extra, status: p.status }; }, await pageK.evaluate(() => location.hash.slice(1)));
    assert.deepEqual(kopieStand, { extra: {}, status: 'entwurf' }, 'eigene Positionen des anderen Stands wurden übernommen');
    const nachherA = await pageK.evaluate(async (pid) => { const { createDb } = await import('./js/db.js'); const db = createDb(); const p = await db.lade(pid); db.schliesse(); return JSON.stringify(p); }, idk.a);
    assert.equal(nachherA, vorherA, 'Original wurde verändert');
    // Die Kopie lässt sich weiterbearbeiten und bleibt neben dem Original in der Liste
    await pageK.locator('#f-k_firma').fill('Zweite Kundin AG');
    await pageK.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
    await pageK.goto(`${baseUrl}#protokolle`);
    await pageK.locator('.protokoll-karte').nth(3).waitFor();
    assert.equal(await pageK.locator('.protokoll-karte', { hasText: 'Zweite Kundin AG' }).count(), 1);
    await ctxK.close();

    // ---- (d) Löschen: Abbrechen ändert nichts, OK entfernt Protokoll, Fotos und PDF; die Fragetexte unterscheiden sich
    await page.goto(`${baseUrl}#protokolle`);
    await page.locator('.protokoll-karte').nth(3).waitFor();
    let frage = null;
    page.once('dialog', (d) => { frage = d.message(); d.dismiss(); });
    await aktion(page.locator(`.protokoll-karte[data-id="${id.b}"]`), 'Löschen');
    assert.equal(frage, 'Entwurf endgültig löschen? Das lässt sich nicht rückgängig machen.');
    assert.equal((await dbStand(page)).liste.length, 4, 'Abbrechen hat etwas gelöscht');
    page.once('dialog', (d) => d.accept());
    await aktion(page.locator(`.protokoll-karte[data-id="${id.b}"]`), 'Löschen');
    await page.locator(`.protokoll-karte[data-id="${id.b}"]`).waitFor({ state: 'detached' });
    stand = await dbStand(page);
    assert.equal(stand.liste.length, 3);
    assert.equal(stand.fotos[id.b], undefined);
    assert.equal((await page.evaluate(async (pid) => { const { createDb } = await import('./js/db.js'); const db = createDb(); const r = await db.fotoIds(pid); db.schliesse(); return r.length; }, id.b)), 0, 'Fotos blieben liegen');
    page.once('dialog', (d) => { frage = d.message(); d.accept(); });
    await aktion(page.locator(`.protokoll-karte[data-id="${id.c}"]`), 'Löschen');
    await page.locator(`.protokoll-karte[data-id="${id.c}"]`).waitFor({ state: 'detached' });
    assert.equal(frage, 'Abgeschlossenes Protokoll endgültig löschen? Bitte vorher das PDF verschicken und ablegen. Das lässt sich nicht rückgängig machen.');
    assert.equal(await page.evaluate(async (pid) => { const { createDb } = await import('./js/db.js'); const db = createDb(); const r = await db.ladePdf(pid); db.schliesse(); return r; }, id.c), null, 'PDF blieb liegen');

    // ---- (e) Als Datei sichern und wieder laden: neues Protokoll mit neuer ID, kaputte Datei ändert nichts
    await page.goto(`${baseUrl}#protokolle`);
    await page.locator('.protokoll-karte').first().waitFor();
    const vorher = (await dbStand(page)).liste.length;
    const ziel = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'liste-')), 'sicherung.json');
    const [download] = await Promise.all([page.waitForEvent('download'), aktion(page.locator(`.protokoll-karte[data-id="${id.a}"]`), 'Als Datei sichern')]);
    assert.equal(download.suggestedFilename(), '261217_Alpha_Muster-AG_Protokoll.json');
    await download.saveAs(ziel);
    await page.locator('input[type=file][accept*=json]').setInputFiles(ziel);
    await page.locator('#liste-status', { hasText: 'Protokoll geladen.' }).waitFor();
    assert.equal((await dbStand(page)).liste.length, vorher + 1);
    assert.equal(await page.locator('.protokoll-karte').count(), vorher + 1);
    await page.locator('input[type=file][accept*=json]').setInputFiles({ name: 'kaputt.json', mimeType: 'application/json', buffer: Buffer.from('das ist kein json') });
    await page.locator('#liste-status', { hasText: 'Die Datei konnte nicht gelesen werden. Die Datei ist kein gültiges Protokoll.' }).waitFor();
    assert.equal((await dbStand(page)).liste.length, vorher + 1, 'kaputte Datei hat etwas gespeichert');

    // ---- (f) Unbekannte ID, Menü, Startseite
    await page.goto(`${baseUrl}#protokoll/gibt-es-nicht`);
    await page.locator('text=Dieses Protokoll wurde nicht gefunden.').waitFor();
    await page.getByRole('button', { name: 'Zu «Meine Protokolle»' }).click();
    await page.getByRole('heading', { name: 'Meine Protokolle' }).waitFor();
    await page.getByRole('button', { name: 'Menü' }).click();
    assert.ok(await page.locator('#menu [data-route="protokolle"]').isVisible());
    assert.ok(await page.locator('#menu [data-route="neu"]').isVisible());
    await page.goto(baseUrl);
    assert.ok(await page.getByRole('button', { name: 'Meine Protokolle' }).isVisible());
    assert.ok(await page.getByRole('button', { name: 'Neues Protokoll' }).isVisible());
    await context.close();

    // ---- (f2) Löschen achtet auf die Fenstersperre, Knöpfe nennen ihr Protokoll, das Dateifeld bleibt unsichtbar
    ({ context, page } = await neueSeite(browser, baseUrl));
    const ids2 = await seed(page);
    const zweites = await context.newPage();
    await zweites.addInitScript(() => { window.__uebergabeTest = { autosaveMs: 150 }; });
    await zweites.goto(`${baseUrl}#protokoll/${ids2.a}`);
    await zweites.locator('#standdaten').waitFor();
    assert.equal(await zweites.locator('#f-messe').isEnabled(), true, 'zweites Fenster hat die Sperre nicht');
    await page.goto(`${baseUrl}#protokolle`);
    await page.locator('.protokoll-karte').first().waitFor();
    page.on('dialog', (d) => d.accept());
    const kartea = page.locator(`.protokoll-karte[data-id="${ids2.a}"]`);
    await aktion(kartea, 'Löschen');
    await page.locator('#liste-status', { hasText: 'in einem anderen Fenster geöffnet' }).waitFor();
    assert.equal(await kartea.count(), 1, 'Entwurf in anderem Fenster wurde gelöscht');
    assert.ok((await dbStand(page)).liste.some((e) => e.id === ids2.a));
    // Ein Protokoll, das nirgends offen ist, lässt sich löschen, danach steht der Fokus am Anfang der Liste
    await aktion(page.locator(`.protokoll-karte[data-id="${ids2.b}"]`), 'Löschen');
    await page.waitForFunction((id) => !document.querySelector(`.protokoll-karte[data-id="${id}"]`), ids2.b);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'neues-protokoll', 'Fokus nach dem Löschen verloren');
    // Knöpfe mit dem Namen ihres Protokolls
    const namen = await kartea.getByRole('button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label')));
    const kartenName = 'Alpha, Stand C 117, Muster AG';
    assert.deepEqual(namen, [`Weitere Aktionen: ${kartenName}`, `Öffnen: ${kartenName}`]);
    await kartea.getByRole('button', { name: /^Weitere Aktionen/ }).click();
    assert.deepEqual(await page.getByRole('menuitem').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label'))), [`Duplizieren: ${kartenName}`, `Für anderen Kunden: ${kartenName}`, `Als Datei sichern: ${kartenName}`, `Löschen: ${kartenName}`]);
    await page.keyboard.press('Escape');
    assert.equal(await kartea.getAttribute('aria-label'), kartenName);
    // Das Dateifeld zum Laden ist nicht zu sehen
    const feld = await page.locator('input[type=file]').boundingBox();
    assert.ok(feld === null || (feld.width <= 1 && feld.height <= 1), `Dateifeld sichtbar: ${JSON.stringify(feld)}`);
    await context.close();

    // ---- (f3) Schneller Wechsel der Ansicht: eine überholte Ansicht schreibt nichts mehr in die Seite
    ({ context, page } = await neueSeite(browser, baseUrl)); // frische Seite: die Module der Liste und des Formulars sind noch nicht geladen
    const ids3 = await seed(page);
    const wechsle = (...hashes) =>
      page.evaluate(async (liste) => {
        for (const h of liste) {
          location.hash = h;
          await new Promise((ok) => setTimeout(ok, 0)); // der Wechsel kommt an, bevor die nächste Adresse gesetzt wird
        }
      }, hashes);
    await page.goto(baseUrl);
    await wechsle('protokolle', 'start');
    await page.waitForTimeout(1500);
    assert.equal(await page.locator('.protokollliste').count(), 0, 'überholte Liste erscheint');
    assert.equal(await page.getByRole('button', { name: 'Meine Protokolle' }).count(), 1);
    // Das Formular lädt seine Daten noch (verlangsamt), die Adresse ist schon wieder eine andere
    await page.evaluate(() => { window.__uebergabeTest.ladeVerzoegerungMs = 600; window.__uebergabeTest.ladePausen = 0; });
    await page.evaluate((id) => { location.hash = `protokoll/${id}`; }, ids3.a);
    await page.waitForFunction(() => window.__uebergabeTest.ladePausen === 1); // das Formular wartet jetzt auf seine Daten
    await page.evaluate(() => { location.hash = 'protokolle'; });
    await page.locator('.protokollliste').waitFor();
    await page.waitForTimeout(1500);
    assert.equal(await page.locator('#protokoll-formular').count(), 0, 'überholtes Formular erscheint neben der Liste');
    assert.equal(await page.locator('.protokollliste').count(), 1);
    // Nach dem schnellen Wechsel ist der Entwurf nicht mehr gesperrt
    await page.evaluate(() => { window.__uebergabeTest.ladeVerzoegerungMs = 0; });
    await page.goto(`${baseUrl}#protokoll/${ids3.a}`);
    await page.locator('#standdaten').waitFor();
    assert.equal(await page.locator('#f-messe').isEnabled(), true, 'Sperre des überholten Formulars blieb hängen');
    await context.close();

    // ---- (g) Flugmodus: Liste, Anlegen und Öffnen ohne Netz
    ({ context, page } = await neueSeite(browser, baseUrl));
    const sw = await context.newPage();
    await sw.close();
    await context.close();
    context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    page = await context.newPage();
    page.setDefaultTimeout(20000);
    await page.goto(baseUrl);
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.goto(`${baseUrl}#protokolle`);
    await page.reload();
    await page.getByRole('heading', { name: 'Meine Protokolle' }).waitFor();
    await page.locator('#neues-protokoll').click();
    await page.locator('#standdaten').waitFor();
    await context.close();
  },
};
