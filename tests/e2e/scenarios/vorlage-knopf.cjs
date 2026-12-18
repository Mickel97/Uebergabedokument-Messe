// «Leere Druckvorlage»: Knopf in der Liste und im Menü, zwei Schritte (erstellen, danach teilen oder laden),
// Fehler, Doppeltipp, alte Adresse der Technik-Probe, Aufräumen der alten Probe-Datenbank, robots.txt.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const NAME = 'Standuebergabeprotokoll_EVENOMENT_leer.pdf';

// breit: ab 900 Pixel steht der Block «Leere Druckvorlage» unten in der Liste, am Handy führt ein Knopf zur Ansicht
async function neueSeite(browser, { offline = false, stub = true, breit = false } = {}) {
  const context = await browser.newContext({ viewport: breit ? { width: 1200, height: 900 } : { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  await page.addInitScript((mitStub) => {
    window.__uebergabeTest = { autosaveMs: 150 };
    window.__aufrufe = 0;
    if (mitStub) {
      window.__uebergabeTest.erzeugeVorlagePdf = async () => {
        window.__aufrufe += 1;
        await new Promise((ok) => setTimeout(ok, 300));
        const daten = new TextEncoder().encode('%PDF-1.4\nVorlage-Stub');
        return { blob: new Blob([daten], { type: 'application/pdf' }), bytes: daten.length, seiten: 9, ms: 1 };
      };
    }
  }, stub);
  if (offline) await context.setOffline(true);
  return { context, page };
}

module.exports = {
  name: 'vorlage-knopf',
  async run({ browser, baseUrl, origin }) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vorlage-'));

    // ---- (a0) Handy: In der Liste führt ein Knopf zur Ansicht, der Block mit dem Erstellen-Knopf ist dort ausgeblendet
    let { context, page } = await neueSeite(browser);
    await page.goto(`${baseUrl}#protokolle`);
    await page.locator('#vorlage-oeffnen').waitFor();
    assert.equal(await page.locator('#vorlage').isVisible(), false, 'Block am Handy sichtbar');
    await page.locator('#vorlage-oeffnen').click();
    await page.getByRole('heading', { name: 'Leere Druckvorlage' }).waitFor();
    assert.equal(await page.evaluate(() => location.hash), '#vorlage');
    await page.locator('#vorlage').click();
    await page.locator('#vorlage-karte').waitFor({ state: 'visible' });
    await context.close();

    // ---- (a) Breiter Bildschirm: Block in der Liste, erstellen, danach laden unter dem festen Dateinamen; Doppeltipp erzeugt nur einmal
    ({ context, page } = await neueSeite(browser, { breit: true }));
    await page.goto(`${baseUrl}#protokolle`);
    assert.equal(await page.locator('#vorlage-oeffnen').isVisible(), false, 'Knopf zur Ansicht bei breitem Bildschirm sichtbar');
    await page.locator('#vorlage').waitFor();
    assert.equal(await page.locator('#vorlage-karte').isVisible(), false, 'Karte vor dem Erstellen sichtbar');
    await page.evaluate(() => { const b = document.querySelector('#vorlage'); b.click(); b.click(); });
    await page.locator('#vorlage-karte').waitFor({ state: 'visible' });
    assert.equal(await page.evaluate(() => window.__aufrufe), 1, 'Doppeltipp erzeugt mehrfach');
    assert.match(await page.locator('#vorlage-info').textContent(), /^PDF erstellt\. Grösse: 21 B\. Seiten: 9\./);
    assert.equal(await page.locator('#vorlage-status').textContent(), 'Die Druckvorlage wurde erstellt.');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#vorlage-laden').click()]);
    assert.equal(dl.suggestedFilename(), NAME);
    const ziel = path.join(tmp, NAME);
    await dl.saveAs(ziel);
    assert.ok(fs.readFileSync(ziel).toString('latin1').startsWith('%PDF-'));
    assert.equal(await page.locator('#neues-protokoll').isEnabled(), true, 'Liste nicht mehr bedienbar');
    await context.close();

    // ---- (b) Teilen: share() wird einmal mit der Datei aufgerufen, ohne Teilen-Menü gibt es einen Download
    ({ context, page } = await neueSeite(browser, { breit: true }));
    await page.addInitScript(() => {
      window.__geteilt = [];
      navigator.canShare = () => true;
      navigator.share = async (daten) => { window.__geteilt.push({ name: daten.files[0].name, typ: daten.files[0].type, groesse: daten.files[0].size, title: daten.title }); };
    });
    await page.goto(`${baseUrl}#protokolle`);
    await page.locator('#vorlage').click();
    await page.locator('#vorlage-teilen').waitFor({ state: 'visible' });
    await page.locator('#vorlage-teilen').click();
    await page.locator('#vorlage-status', { hasText: 'PDF an das Teilen-Menü übergeben.' }).waitFor();
    assert.deepEqual(await page.evaluate(() => window.__geteilt), [{ name: NAME, typ: 'application/pdf', groesse: 21, title: 'Leere Druckvorlage' }]);
    await context.close();

    // ---- (c) Fehler der Erzeugung: Meldung, App bleibt bedienbar, erneuter Versuch möglich
    ({ context, page } = await neueSeite(browser, { breit: true }));
    await page.goto(`${baseUrl}#protokolle`);
    await page.evaluate(() => { window.__uebergabeTest.erzeugeVorlagePdf = async () => { throw new Error('Kaputt'); }; });
    await page.locator('#vorlage').click();
    await page.locator('#vorlage-fehler').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#vorlage-fehler').textContent(), 'Die Druckvorlage konnte nicht erstellt werden. Kaputt');
    assert.equal(await page.locator('#vorlage').isEnabled(), true);
    assert.equal(await page.locator('#vorlage-karte').isVisible(), false);
    assert.equal(await page.locator('#neues-protokoll').isEnabled(), true);
    await page.evaluate(() => { window.__uebergabeTest.erzeugeVorlagePdf = async () => ({ blob: new Blob(['%PDF-1.4\nx']), bytes: 9, seiten: 1, ms: 1 }); });
    await page.locator('#vorlage').click();
    await page.locator('#vorlage-karte').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#vorlage-fehler').isVisible(), false, 'Fehler blieb stehen');
    await context.close();

    // ---- (d) Menü: eigene Ansicht #vorlage, gleicher Ablauf
    ({ context, page } = await neueSeite(browser));
    await page.goto(baseUrl);
    await page.getByRole('button', { name: 'Menü' }).click();
    await page.locator('#menu [data-route="vorlage"]').click();
    await page.getByRole('heading', { name: 'Leere Druckvorlage' }).waitFor();
    assert.match(await page.locator('.vorlage .hint').textContent(), /^Leeres Protokoll zum Ausdrucken und Ausfüllen von Hand\. Es entsteht auf diesem Gerät und braucht kein Netz\.$/);
    await page.locator('#vorlage').click();
    await page.locator('#vorlage-karte').waitFor({ state: 'visible' });
    // Knöpfe und Meldungen haben Abstand (kein Zusammenkleben wie ohne Stylesheet für diese Ansicht)
    const k = await page.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const a = r('#vorlage-teilen');
      const b = r('#vorlage-laden');
      const e = r('#vorlage');
      const s = r('#vorlage-status');
      return { zwischenTeilenLaden: Math.max(b.left - a.right, b.top - a.bottom), zwischenKnopfStatus: s.top - e.bottom };
    });
    assert.ok(k.zwischenTeilenLaden >= 6, `Teilen und PDF herunterladen kleben aneinander: ${k.zwischenTeilenLaden}`);
    assert.ok(k.zwischenKnopfStatus >= 4, `Status klebt am Knopf: ${k.zwischenKnopfStatus}`);
    await context.close();

    // ---- (e) Alte Adresse der Technik-Probe landet auf der Startseite, die alte Probe-Datenbank verschwindet
    ({ context, page } = await neueSeite(browser));
    await page.goto(baseUrl);
    await page.evaluate(() => new Promise((ok, fehl) => {
      const r = indexedDB.open('uebergabe-probe', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('fotos', { keyPath: 'id' });
      r.onsuccess = () => { r.result.close(); ok(); };
      r.onerror = () => fehl(r.error);
    }));
    assert.ok((await page.evaluate(() => indexedDB.databases())).some((d) => d.name === 'uebergabe-probe'), 'Probe-Datenbank wurde nicht angelegt');
    await page.goto(`${baseUrl}#probe`);
    await page.reload();
    await page.getByRole('button', { name: 'Meine Protokolle' }).waitFor();
    assert.equal(await page.getByRole('button', { name: /Technik-Probe/ }).count(), 0, 'Probe-Knopf auf der Startseite');
    let weg = false;
    for (let i = 0; i < 40 && !weg; i++) {
      weg = await page.evaluate(async () => !(await indexedDB.databases()).some((d) => d.name === 'uebergabe-probe'));
      if (!weg) await page.waitForTimeout(250);
    }
    assert.equal(weg, true, 'Datenbank der Technik-Probe wurde nicht gelöscht');
    await context.close();

    // ---- (g) Echtes PDF ohne Netz (Service Worker, Flugmodus): Menü, erstellen, laden, Inhalt prüfen
    context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
    page = await context.newPage();
    page.setDefaultTimeout(60000);
    await page.goto(baseUrl);
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.goto(`${baseUrl}#vorlage`);
    await page.reload();
    await page.locator('#vorlage').click();
    await page.locator('#vorlage-karte').waitFor({ state: 'visible' });
    const [dl2] = await Promise.all([page.waitForEvent('download'), page.locator('#vorlage-laden').click()]);
    assert.equal(dl2.suggestedFilename(), NAME);
    const echt = path.join(tmp, 'echt.pdf');
    await dl2.saveAs(echt);
    const { execFileSync } = require('node:child_process');
    const text = execFileSync('pdftotext', ['-layout', echt, '-'], { encoding: 'utf8' });
    assert.ok(text.includes('STANDÜBERGABEPROTOKOLL') || text.includes('Standübergabeprotokoll'), 'Titel fehlt');
    assert.ok(text.includes('Standdaten') || text.includes('STANDDATEN'), 'Abschnitt Standdaten fehlt');
    assert.ok(!/ENTWURF|GESPERRT/.test(text), 'Entwurfs- oder Sperrvermerk in der Vorlage');
    assert.match(await page.locator('#vorlage-info').textContent(), /^PDF erstellt\. Grösse: [\d.]+ (KB|MB)\. Seiten: (\d+)\./);
    const seiten = Number(execFileSync('pdfinfo', [echt], { encoding: 'utf8' }).match(/Pages:\s+(\d+)/)[1]);
    assert.ok(seiten >= 8 && seiten <= 12, `Seitenzahl ${seiten}`);
    assert.match(await page.locator('#vorlage-info').textContent(), new RegExp(`Seiten: ${seiten}\\.`));
    await context.close();

    // ---- (f) robots.txt wird ausgeliefert
    ({ context, page } = await neueSeite(browser));
    const r = await page.request.get(`${baseUrl}robots.txt`);
    assert.equal(r.status(), 200);
    assert.deepEqual((await r.text()).split(/\s+/).filter(Boolean), ['User-agent:', '*', 'Disallow:', '/']);
    await context.close();
    fs.rmSync(tmp, { recursive: true, force: true });
    void origin;
  },
};
