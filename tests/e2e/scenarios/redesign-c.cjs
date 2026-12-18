// CI-Redesign Phase C: Seitenleiste ab 900 px, Liste als Tabelle, Abnahme dreispaltig, Unterschriften nach 5.10.
// Gemessen wird am gerenderten Dokument. Alle Daten sind erfunden.
const assert = require('node:assert/strict');

const WEISS = 'rgb(231, 230, 230)';
const LILA = 'rgb(80, 54, 137)';
const SCHWARZ = 'rgb(16, 16, 17)';

const stil = (page, sel, eig) => page.locator(sel).first().evaluate((e, p) => getComputedStyle(e)[p], eig);
const box = (page, sel) => page.locator(sel).first().boundingBox();

async function neueSeite(browser, { breite = 1280, hoehe = 800, touch = false } = {}) {
  const context = await browser.newContext({ viewport: { width: breite, height: hoehe }, serviceWorkers: 'block', ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.addInitScript(() => { window.__uebergabeTest = { autosaveMs: 150, flushMs: 600 }; });
  return { context, page };
}

// Legt ein Protokoll mit erfundenen Daten an (Beispiel mit beiden Unterschriften, «leer» ohne alles) und gibt die ID zurück
async function legeAn(page, baseUrl, opt = {}) {
  await page.goto(baseUrl);
  return page.evaluate(async (o) => {
    const { createDb } = await import('./js/db.js');
    const fx = await import('./tests/fixtures/beispiel.js');
    const { schliesseAb } = await import('./js/abschluss.js');
    const jetzt = new Date(o.jahr ? o.jahr : 2026, 11, o.tag ?? 17, o.stunde ?? 9, 30);
    let p = o.leer ? fx.leeresProtokoll(jetzt) : fx.beispielProtokoll(jetzt);
    Object.assign(p.fields, o.felder || {});
    if (o.id) p.id = o.id;
    if (o.maengel !== undefined) p.maengel = p.maengel.slice(0, o.maengel);
    p.updatedAt = jetzt.toISOString();
    const db = createDb();
    if (o.abgeschlossen) {
      p = schliesseAb(p, new Date(2026, 11, 17, 10, 0));
      await db.speichereAbschluss(p, { data: new TextEncoder().encode('%PDF-1.4 x').buffer, name: 'x.pdf', bytes: 10, erstellt: p.lockedAt });
    } else {
      await db.speichere(p);
    }
    db.schliesse();
    return p.id;
  }, opt);
}

const warte = (page, fn, arg) => page.waitForFunction(fn, arg);

module.exports = {
  name: 'redesign-c',
  async run({ browser, baseUrl }) {
    // ==== (a) Seitenleiste der Hülle (Start, Liste, Druckvorlage)
    for (const [breite, sb, logo, eintragRand] of [[900, 240, 150, 20], [1024, 240, 150, 20], [1180, 240, 150, 20], [1199, 240, 150, 20], [1200, 280, 170, 30], [1440, 280, 170, 30]]) {
      const { context, page } = await neueSeite(browser, { breite, hoehe: 820 });
      await page.goto(`${baseUrl}#protokolle`);
      await page.locator('.liste-seite').waitFor();
      const s = await box(page, '.seitenleiste');
      assert.deepEqual([Math.round(s.x), Math.round(s.y), Math.round(s.width), Math.round(s.height)], [0, 0, sb, 820], `Seitenleiste bei ${breite} px`);
      assert.equal(await stil(page, '.seitenleiste', 'position'), 'fixed');
      assert.equal(await stil(page, '.seitenleiste', 'backgroundColor'), SCHWARZ);
      assert.equal(Math.round((await box(page, '.kopf img.logo')).width), logo, `Logo bei ${breite} px`);
      const eintraege = await page.evaluate(() => [...document.querySelectorAll('#menu [data-route]')].map((b) => { const r = b.getBoundingClientRect(); return { route: b.dataset.route, h: Math.round(r.height), breite: Math.round(r.width), aktuell: b.getAttribute('aria-current'), bg: getComputedStyle(b).backgroundColor, sichtbar: b.offsetParent !== null, links: getComputedStyle(b).paddingLeft }; }));
      assert.deepEqual(eintraege.map((e) => e.route), ['start', 'protokolle', 'neu', 'vorlage']);
      assert.ok(eintraege.every((e) => e.sichtbar && e.h >= 48 && e.breite === sb), `Einträge: ${JSON.stringify(eintraege)}`);
      assert.equal(eintraege.find((e) => e.route === 'protokolle').aktuell, 'page');
      assert.equal(eintraege.find((e) => e.route === 'protokolle').bg, LILA, 'aktueller Eintrag nicht lila');
      assert.equal(eintraege.filter((e) => e.aktuell).length, 1);
      assert.equal(eintraege[0].links, `${eintragRand}px`, `Innenabstand der Einträge bei ${breite} px`);
      assert.equal(await page.locator('#menuKnopf').isVisible(), false, 'Knopf «Menü» ab 900 px');
      assert.equal(await page.locator('#kopfTitel').isVisible(), false, '#kopfTitel ab 900 px');
      assert.equal(await page.locator('h1:visible').count(), 1);
      assert.equal((await page.locator('h1:visible').textContent()).trim(), 'Meine Protokolle');
      assert.equal(await stil(page, 'h1.seitentitel', 'fontSize'), '40px');
      assert.equal(await page.locator('.seitentitel-sub').textContent(), 'Abnahme des Messestandes durch den Kunden vor Messebeginn');
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.bogen')).display), 'none');
      const deko = await page.evaluate(() => { const k = document.querySelector('.deko-kreis').getBoundingClientRect(); const i = document.querySelector('img.kontur'); const r = i.getBoundingClientRect(); return { kreis: Math.round(k.width), kreisH: Math.round(k.height), kontur: Math.round(r.width), geladen: i.complete && i.naturalWidth === 1200, filter: getComputedStyle(i).filter }; });
      assert.deepEqual([deko.kreis, deko.kreisH, deko.kontur, deko.geladen], [460, 460, 900, true], `Deko bei ${breite} px: ${JSON.stringify(deko)}`);
      assert.match(deko.filter, /invert/, 'Kontur auf Schwarz nicht invertiert');
      const m = await box(page, '#app');
      assert.ok(m.x >= sb, `Inhalt beginnt links der Seitenleiste: ${m.x}`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `waagrechtes Scrollen bei ${breite} px`);
      // Bildlauf: die Seitenleiste bleibt stehen
      await page.evaluate(() => { document.querySelector('#app').style.minHeight = '3000px'; window.scrollTo(0, 800); });
      await page.waitForTimeout(80);
      assert.equal(Math.round((await box(page, '.seitenleiste')).y), 0, 'Seitenleiste scrollt mit');
      // Die Ansicht wechselt den aktuellen Eintrag
      for (const [hash, route, titel] of [['start', 'start', 'Standübergabeprotokoll'], ['vorlage', 'vorlage', 'Leere Druckvorlage'], ['protokolle', 'protokolle', 'Meine Protokolle']]) {
        await page.goto(`${baseUrl}#${hash}`);
        await warte(page, (t) => document.querySelector('h1.seitentitel')?.textContent.trim() === t, titel);
        assert.equal(await page.locator('#menu [aria-current="page"]').getAttribute('data-route'), route);
        assert.equal(await page.locator('h1:visible').count(), 1);
      }
      await context.close();
    }

    // Unter 900 px: wie in Phase A (Kopf mit Titel und Bogen, Menü klappt auf)
    for (const breite of [899, 390]) {
      const { context, page } = await neueSeite(browser, { breite, hoehe: 820, touch: breite < 600 });
      await page.goto(`${baseUrl}#protokolle`);
      await page.locator('.liste-seite').waitFor();
      assert.equal(await page.locator('#kopfTitel').isVisible(), true, `#kopfTitel bei ${breite} px`);
      assert.equal(await page.locator('h1.seitentitel').isVisible(), false);
      assert.equal(await page.locator('h1:visible').count(), 1);
      assert.equal(await page.locator('#menuKnopf').isVisible(), true);
      assert.equal(await page.locator('#menu').isVisible(), false);
      assert.equal(await stil(page, '.bogen', 'display'), 'block');
      assert.equal(await box(page, '.seitenleiste'), null, 'Seitenleiste unter 900 px sichtbar (display: contents erwartet)');
      assert.equal(await stil(page, '.kopf', 'backgroundColor'), SCHWARZ);
      await page.locator('#menuKnopf').click();
      assert.equal(await page.locator('#menu').isVisible(), true);
      assert.equal(await page.locator('#menu [data-route="protokolle"]').getAttribute('aria-current'), 'page');
      await context.close();
    }
  },
};
