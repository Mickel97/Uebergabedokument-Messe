// Abschliessen und Zurücksetzen an den Rändern: laufende Fotos, fehlende Bilder, Wechsel der Ansicht, hängendes Speichern,
// beschädigtes PDF, «Formular leeren» und der Abbruch der Unterschriften-Rückfrage.
const assert = require('node:assert/strict');
const path = require('node:path');
const { neuerMangel } = require('../lib/maengel.cjs');

const FOTO = path.resolve(__dirname, '../../fixtures/exif6_4000x3000.jpg');
const STUB_PDF = "new Blob([new TextEncoder().encode('%PDF-1.4\\nstub')], { type: 'application/pdf' })";

async function neueSeite(browser, test = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(60000); // echtes PDF und grosses Foto: auf einem ausgelasteten Rechner dauert das
  await page.addInitScript((t) => { window.__uebergabeTest = { autosaveMs: 150, flushMs: 1500, ...t }; }, test);
  return { context, page };
}

// Entwurf in die Datenbank legen. optionen.unterschrieben: Beispiel mit beiden Unterschriften (sonst ohne).
// optionen.foto: ein Foto am ersten Mangel (Bild im Speicher), optionen.fotoBild: false lässt das Bild weg.
async function seed(page, baseUrl, { unterschrieben = false, foto = false, fotoBild = true } = {}) {
  await page.goto(baseUrl);
  return page.evaluate(async ({ unterschrieben, foto, fotoBild }) => {
    const { createDb } = await import('./js/db.js');
    const fx = await import('./tests/fixtures/beispiel.js');
    const { fuegeFotoHinzu } = await import('./js/protokoll.js');
    const db = createDb();
    const p = fx.beispielProtokoll();
    if (!unterschrieben) { p.sigK = null; p.sigE = null; }
    if (foto) {
      const fo = await import('./tests/fixtures/fotos.js');
      const b = fo.fotoBytes(1);
      fuegeFotoHinzu(p, p.maengel[0].id, { id: 'foto-1', bytes: b.length, breite: 800, hoehe: 600 });
      if (fotoBild) await db.speichereFoto({ id: 'foto-1', protokollId: p.id, mangelId: p.maengel[0].id, data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), bytes: b.length, typ: 'image/jpeg' });
    }
    await db.speichere(p);
    db.schliesse();
    return p.id;
  }, { unterschrieben, foto, fotoBild });
}

const lade = (page, id) =>
  page.evaluate(async (pid) => {
    const { createDb } = await import('./js/db.js');
    const db = createDb();
    try {
      const p = await db.lade(pid);
      const pdf = await db.ladePdf(pid);
      return { p, pdf: pdf ? { name: pdf.name, bytes: pdf.bytes, fehlend: pdf.fehlend, ersetzt: pdf.ersetzt } : null, bilder: await db.fotoIds(pid) };
    } finally {
      db.schliesse();
    }
  }, id);

const oeffne = async (page, baseUrl, id) => {
  await page.goto(`${baseUrl}#protokoll/${id}`);
  await page.locator('#standdaten').waitFor();
};

const stubPdf = (verzoegerungMs = 0) =>
  `window.__uebergabeTest.erzeugePdf = async () => { await new Promise((r) => setTimeout(r, ${verzoegerungMs})); return { blob: ${STUB_PDF}, bytes: 13, seiten: 1, ms: 1, ersetzt: [] }; };`;

module.exports = {
  name: 'formular-abschliessen-grenzen',
  async run({ browser, baseUrl }) {
    // ---- (a) Ein Foto wird noch verarbeitet: Abschliessen wartet nicht heimlich, sondern sagt es und bleibt Entwurf
    let { context, page } = await neueSeite(browser, { fotoVerzoegerungMs: 1500 });
    let id = await seed(page, baseUrl);
    await oeffne(page, baseUrl, id);
    let dialoge = [];
    page.on('dialog', (d) => { dialoge.push(d.message()); d.accept(); });
    const karte = page.locator('.mangel').first();
    await karte.locator('input[type=file]:not([capture])').setInputFiles(FOTO);
    await page.locator('#abschliessen').click();
    await page.locator('#pdf-fehler').waitFor({ state: 'visible' });
    assert.match(await page.locator('#pdf-fehler').textContent(), /^Die Fotos werden noch verarbeitet\. Bitte warten Sie einen Moment/);
    assert.deepEqual(dialoge, [], 'Rückfrage trotz laufendem Foto');
    assert.equal(await page.locator('#abschliessen').isEnabled(), true);
    assert.equal(await page.locator('#f-messe').isEnabled(), true, 'Formular blieb gesperrt');
    assert.equal((await lade(page, id)).p.status, 'entwurf');
    await karte.locator('.fotoliste li').first().waitFor();
    await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
    // Danach lässt sich abschliessen, das Foto ist dabei
    await page.evaluate(stubPdf());
    await page.locator('#abschliessen').click();
    await page.locator('.sperrbox').waitFor();
    let r = await lade(page, id);
    assert.equal(r.p.status, 'abgeschlossen');
    assert.equal(r.p.maengel[0].fotos.length, 1, 'Foto fehlt im abgeschlossenen Protokoll');
    assert.equal(r.bilder.length, 1, 'Bild fehlt im Speicher');
    await context.close();

    // ---- (b) Ein Bild fehlt im Speicher: Rückfrage vor dem endgültigen PDF, Abbrechen lässt den Entwurf, OK hält es fest
    ({ context, page } = await neueSeite(browser));
    id = await seed(page, baseUrl, { foto: true, fotoBild: false });
    await oeffne(page, baseUrl, id);
    dialoge = [];
    let antworten = ['accept', 'dismiss'];
    page.on('dialog', (d) => { dialoge.push(d.message()); d[antworten.shift() ?? 'accept'](); });
    await page.locator('#abschliessen').click();
    await page.waitForFunction(() => document.querySelector('#abschliessen')?.disabled === false && document.querySelector('#f-messe')?.disabled === false && document.querySelector('#pdf-status')?.textContent === '', null, { timeout: 90000 });
    assert.equal(dialoge.length, 2, `Rückfragen: ${dialoge.length}`);
    assert.match(dialoge[1], /Bitte beachten:\n- Fehlende Fotos: 1\. Sie erscheinen im PDF als «Foto nicht verfügbar»\.\n\nTrotzdem abschliessen\? Das PDF lässt sich danach nicht mehr ändern\.$/);
    r = await lade(page, id);
    assert.equal(r.p.status, 'entwurf', 'Abbrechen hat abgeschlossen');
    assert.equal(r.pdf, null);
    antworten = ['accept', 'accept'];
    await page.locator('#abschliessen').click();
    await page.locator('.sperrbox').waitFor({ timeout: 90000 });
    r = await lade(page, id);
    assert.equal(r.p.status, 'abgeschlossen');
    assert.equal(r.pdf.fehlend, 1, 'fehlende Bilder nicht beim PDF vermerkt');
    assert.equal(r.p.pdf.fehlend, 1);
    await page.locator('#pdf-fotos-fehlen').waitFor({ state: 'visible' });
    assert.match(await page.locator('#pdf-fotos-fehlen').textContent(), /Fehlende Fotos: 1\./);
    await context.close();

    // ---- (c) Während das PDF entsteht: nichts mehr bedienbar, ein Wechsel der Ansicht wird nicht überschrieben
    ({ context, page } = await neueSeite(browser));
    id = await seed(page, baseUrl);
    await oeffne(page, baseUrl, id);
    await page.evaluate(stubPdf(2000));
    page.on('dialog', (d) => d.accept());
    await page.locator('#abschliessen').click();
    await page.locator('#pdf-status', { hasText: 'Protokoll wird abgeschlossen.' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Formular leeren' }).isDisabled(), true, '«Formular leeren» während des Abschliessens bedienbar');
    assert.equal(await page.locator('#jetzt-speichern').isDisabled(), true);
    assert.equal(await page.locator('#f-messe').isDisabled(), true);
    await page.evaluate(() => { location.hash = 'protokolle'; });
    await page.locator('.protokollliste').waitFor();
    await page.waitForTimeout(3000); // das PDF wird fertig, das Formular darf nicht mehr auftauchen
    assert.equal(await page.locator('#protokoll-formular').count(), 0, 'Formular erscheint nach dem Wechsel der Ansicht');
    assert.equal(await page.locator('.protokollliste').count(), 1);
    assert.equal(await page.evaluate(() => location.hash), '#protokolle');
    assert.equal((await lade(page, id)).p.status, 'abgeschlossen', 'Abschluss ging beim Wechsel verloren');
    await context.close();

    // ---- (d) Hängendes Speichern: kein Abschluss, eine Meldung, alles wieder bedienbar
    ({ context, page } = await neueSeite(browser));
    id = await seed(page, baseUrl);
    await oeffne(page, baseUrl, id);
    await page.evaluate(() => { window.__uebergabeTest.speichereHaengt = true; });
    await page.locator('#f-halle').fill('Halle 9');
    dialoge = [];
    page.on('dialog', (d) => { dialoge.push(d.message()); d.accept(); });
    await page.locator('#abschliessen').click();
    await page.locator('#pdf-fehler', { hasText: 'liess sich vor dem Abschliessen nicht speichern' }).waitFor({ timeout: 10000 });
    assert.deepEqual(dialoge, [], 'Rückfrage trotz hängendem Speichern');
    assert.equal(await page.locator('#abschliessen').isEnabled(), true);
    assert.equal(await page.locator('#pdf-erstellen').isEnabled(), true, '«PDF erstellen» blieb gesperrt (Rettungsweg)');
    assert.equal(await page.locator('#f-messe').isEnabled(), true);
    await context.close();

    // ---- (e) Beschädigtes PDF im Speicher: nicht anbieten, Hinweis statt Datei
    ({ context, page } = await neueSeite(browser));
    await page.goto(baseUrl);
    const ids = await page.evaluate(async () => {
      const { createDb } = await import('./js/db.js');
      const fx = await import('./tests/fixtures/beispiel.js');
      const { schliesseAb } = await import('./js/abschluss.js');
      const db = createDb();
      const erzeugt = {};
      for (const [name, daten] of Object.entries({ leer: new ArrayBuffer(0), text: new TextEncoder().encode('undefined, kein PDF, aber lang genug').buffer, gut: new TextEncoder().encode('%PDF-1.4\nstub').buffer })) {
        const p = schliesseAb(fx.beispielProtokoll());
        p.id = `pdf-${name}`;
        await db.speichereAbschluss(p, { data: daten, name: `${name}.pdf`, bytes: daten.byteLength, erstellt: p.lockedAt });
        erzeugt[name] = p.id;
      }
      db.schliesse();
      return erzeugt;
    });
    for (const name of ['leer', 'text']) {
      await oeffne(page, baseUrl, ids[name]);
      await page.locator('.sperrbox').waitFor();
      assert.equal(await page.locator('#pdf-karte').isVisible(), false, `${name}: kaputtes PDF wird angeboten`);
      assert.match(await page.locator('#versand .hint').textContent(), /^Das PDF dieses Protokolls fehlt im Speicher\.$/, name);
    }
    await oeffne(page, baseUrl, ids.gut);
    await page.locator('#pdf-karte').waitFor({ state: 'visible' });
    await context.close();

    // ---- (f) «Formular leeren» behält die Adresse: Neuladen findet das Protokoll, Abschliessen gelingt
    ({ context, page } = await neueSeite(browser));
    await page.goto(`${baseUrl}#neu`);
    await page.locator('#standdaten').waitFor();
    const adresse = await page.evaluate(() => location.hash);
    assert.match(adresse, /^#protokoll\/.+/);
    page.on('dialog', (d) => d.accept());
    await page.locator('#f-messe').fill('Vor dem Leeren');
    await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
    await page.getByRole('button', { name: 'Formular leeren' }).click();
    // Erst wenn das Formular neu gezeichnet ist (Feld leer), darf getippt werden: vorher gehörte das Feld noch zum alten Aufbau
    await page.waitForFunction(() => document.querySelector('#f-messe').value === '');
    await page.locator('#f-messe').fill('Nach dem Leeren');
    await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
    assert.equal(await page.evaluate(() => location.hash), adresse);
    await page.reload();
    await page.locator('#standdaten').waitFor();
    assert.equal(await page.locator('#f-messe').inputValue(), 'Nach dem Leeren', 'Protokoll nach dem Leeren nicht wiedergefunden');
    await page.evaluate(stubPdf());
    await page.locator('#abschliessen').click();
    await page.locator('.sperrbox').waitFor();
    assert.equal(await page.locator('#protokoll-formular').count(), 1);
    assert.equal(await page.getByText('Dieses Protokoll wurde nicht gefunden.').count(), 0);
    await context.close();

    // ---- (f2) Während «Formular leeren» arbeitet, lässt sich nicht abschliessen (und es bleibt danach bedienbar)
    ({ context, page } = await neueSeite(browser, { leerenVerzoegerungMs: 1000 }));
    id = await seed(page, baseUrl);
    await oeffne(page, baseUrl, id);
    await page.evaluate(stubPdf());
    dialoge = [];
    page.on('dialog', (d) => { dialoge.push(d.message()); d.accept(); });
    await page.getByRole('button', { name: 'Formular leeren' }).click();
    await page.locator('#f-messe').waitFor();
    assert.equal(await page.locator('#f-messe').isDisabled(), true, 'Formular beim Leeren nicht gesperrt');
    await page.evaluate(() => document.querySelector('#abschliessen').click());
    await page.waitForFunction(() => document.querySelector('#f-messe').value === '' && !document.querySelector('#f-messe').disabled);
    await page.waitForTimeout(500);
    assert.deepEqual(dialoge, ['Alle Eingaben in diesem Formular löschen?'], `Abschliessen während des Leerens: ${dialoge}`);
    assert.equal((await lade(page, id)).p.status, 'entwurf');
    assert.equal(await page.locator('#abschliessen').isEnabled(), true);
    await context.close();

    // ---- (g) Leeren eines unterschriebenen Protokolls: Unterschriften-Regel beginnt von vorn
    ({ context, page } = await neueSeite(browser));
    id = await seed(page, baseUrl, { unterschrieben: true });
    await oeffne(page, baseUrl, id);
    dialoge = [];
    page.on('dialog', (d) => { dialoge.push(d.message()); d.accept(); });
    await page.getByRole('button', { name: 'Formular leeren' }).click();
    await page.waitForFunction(() => document.querySelector('#f-messe')?.value === '');
    assert.deepEqual(dialoge, ['Alle Eingaben in diesem Formular löschen?']);
    const c = page.locator('canvas[data-sig="K"]');
    await c.scrollIntoViewIfNeeded();
    const box = await c.boundingBox();
    await page.mouse.move(box.x + 10, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + 120, box.y + 80, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(600);
    assert.equal(dialoge.length, 1, `unerwartete Rückfrage: ${dialoge[1]}`);
    r = await lade(page, id);
    assert.equal(r.p.fields.messe ?? '', '', 'das gelöschte Protokoll wurde wiederhergestellt');
    assert.ok(r.p.sigK?.bild, 'Unterschrift fehlt');
    await context.close();

    // ---- (h) Abbruch der Unterschriften-Rückfrage: Bildlauf, zugeklappte Abschnitte und Fokus bleiben
    ({ context, page } = await neueSeite(browser));
    id = await seed(page, baseUrl, { unterschrieben: true });
    await oeffne(page, baseUrl, id);
    await page.locator('#kontakte h2').click();
    await page.locator('#f-messe').scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 40));
    const y0 = await page.evaluate(() => window.scrollY);
    page.on('dialog', (d) => d.dismiss());
    await page.locator('#f-messe').fill('Andere Messe');
    await page.waitForFunction(() => document.querySelector('#f-messe').value === 'Probemesse 2027');
    await page.waitForTimeout(600);
    const nach = await page.evaluate(() => ({ y: window.scrollY, fokus: document.activeElement?.id, zu: document.querySelector('#kontakte').classList.contains('collapsed'), offen: document.querySelector('#standdaten').classList.contains('collapsed') }));
    assert.equal(nach.zu, true, 'zugeklappter Abschnitt wurde aufgeklappt');
    assert.equal(nach.offen, false);
    assert.ok(Math.abs(nach.y - y0) <= 3, `Bildlauf gesprungen: ${y0} -> ${nach.y}`);
    assert.equal(nach.fokus, 'f-messe', `Fokus verloren: ${nach.fokus}`);
    await context.close();

    // ---- (i) «+ Mangel erfassen» mit abgebrochener Rückfrage: nichts kommt dazu, Fotos funktionieren danach noch
    ({ context, page } = await neueSeite(browser));
    id = await seed(page, baseUrl, { unterschrieben: true });
    await oeffne(page, baseUrl, id);
    const vorher = await page.locator('.mangel').count();
    let modus = 'dismiss';
    page.on('dialog', (d) => d[modus]());
    await neuerMangel(page, null, { abgelehnt: true });
    await page.waitForTimeout(500);
    assert.equal(await page.locator('.mangel').count(), vorher, 'Mangel trotz Abbruch hinzugefügt');
    modus = 'accept';
    await page.locator('.mangel').first().locator('input[type=file]:not([capture])').setInputFiles(FOTO);
    await page.locator('.mangel').first().locator('.fotoliste li').first().waitFor();
    assert.equal(await page.locator('.mangel').first().locator('.fotoliste li').count(), 1, 'Foto nach abgebrochener Rückfrage nicht sichtbar');
    await context.close();
  },
};
