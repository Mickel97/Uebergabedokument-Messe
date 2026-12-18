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

    // ==== (b) Seitenleiste im Protokoll ab 900 px
    const ABSCHNITTE = [['01', 'standdaten'], ['02', 'kontakte'], ['03', 'checkliste'], ['04', 'schluessel'], ['05', 'unterlagen'], ['06', 'maengel'], ['07', 'nachbestellungen'], ['08', 'abnahme'], ['09', 'unterschriften']];
    for (const [breite, sb, raum, innen] of [[1180, 240, 30, 880], [1440, 280, 40, 1100]]) {
      const { context, page } = await neueSeite(browser, { breite, hoehe: 820 });
      const id = await legeAn(page, baseUrl, { leer: true, felder: { messe: 'Probemesse 2027', standnr: 'C 117', k_firma: 'Muster AG' } });
      await page.goto(`${baseUrl}#protokoll/${id}`);
      await page.locator('.p-seitenleiste').waitFor();
      for (const sel of ['.protokoll-kopf', '.abschnitts-leiste', '.fussleiste', '.kopf', '.seitenleiste']) assert.equal(await page.locator(sel).isVisible(), false, `${sel} ab 900 px sichtbar`);
      const s = await box(page, '.p-seitenleiste');
      assert.deepEqual([Math.round(s.x), Math.round(s.y), Math.round(s.width), Math.round(s.height)], [0, 0, sb, 820]);
      assert.equal(await stil(page, '.p-seitenleiste', 'backgroundColor'), SCHWARZ);
      assert.equal(await stil(page, '.p-seitenleiste', 'position'), 'fixed');
      assert.equal(Math.round((await box(page, '.p-seitenleiste img.s-logo')).width), breite >= 1200 ? 170 : 150);
      const zurueck = page.locator('.p-seitenleiste a.s-zurueck');
      assert.equal(await zurueck.getAttribute('href'), '#protokolle');
      assert.equal((await zurueck.textContent()).trim(), 'Zu «Meine Protokolle»');
      assert.deepEqual(await page.locator('.p-seitenleiste .s-titel > *').allTextContents(), ['Probemesse 2027', 'Stand C 117, Muster AG', 'Entwurf']);
      assert.equal(await stil(page, '.p-seitenleiste .status-marke', 'borderTopColor'), WEISS);
      const eintraege = await page.evaluate(() => [...document.querySelectorAll('.p-seitenleiste nav button')].map((b) => ({ t: b.textContent.trim(), h: Math.round(b.getBoundingClientRect().height), aktuell: b.getAttribute('aria-current'), bg: getComputedStyle(b).backgroundColor, fett: getComputedStyle(b).fontWeight, fs: getComputedStyle(b).fontSize, links: getComputedStyle(b).paddingLeft })));
      assert.equal(eintraege.length, 10, 'neun Abschnitte und «PDF und Versand»');
      assert.deepEqual(eintraege.slice(0, 9).map((e) => e.t.slice(0, 2)), ABSCHNITTE.map(([n]) => n));
      assert.equal(eintraege[8].t, '09Unterschriften');
      assert.equal(eintraege[9].t, 'PDF und Versand');
      assert.ok(eintraege.every((e) => e.h >= 44 && e.fs === '14px' && e.links === '20px'), `Einträge: ${JSON.stringify(eintraege)}`);
      assert.equal(eintraege[0].aktuell, 'true');
      assert.equal(eintraege[0].bg, LILA);
      assert.equal(eintraege[0].fett, '700');
      assert.equal(eintraege.filter((e) => e.aktuell).length, 1);
      // Der aktuelle Abschnitt folgt dem Bildlauf
      for (const [i, [nr, sid]] of ABSCHNITTE.entries()) {
        await page.evaluate((x) => document.querySelector(`section#${x}`).scrollIntoView(), sid);
        await warte(page, (n) => document.querySelector('.p-seitenleiste nav button[aria-current="true"]')?.textContent.startsWith(n), nr);
        assert.equal(await page.locator('.p-seitenleiste nav button[aria-current="true"]').count(), 1, sid);
        assert.equal(await page.locator('.p-seitenleiste nav button').nth(i).getAttribute('aria-current'), 'true', sid);
      }
      // Ein Tipp springt hin und klappt auf
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.locator('section#maengel > h2').click(); // zuklappen
      assert.equal(await page.locator('section#maengel > h2').getAttribute('aria-expanded'), 'false');
      await page.locator('.p-seitenleiste nav button', { hasText: 'Mängelliste' }).click();
      assert.equal(await page.locator('section#maengel > h2').getAttribute('aria-expanded'), 'true');
      const sprung = await page.evaluate(() => document.querySelector('section#maengel > h2').getBoundingClientRect().top);
      assert.ok(sprung >= 0 && sprung < 120, `Überschrift nach dem Sprung bei ${sprung}`);
      await page.locator('.p-seitenleiste nav button', { hasText: 'PDF und Versand' }).click();
      await warte(page, () => document.activeElement?.id === 'pdf-erstellen');
      // Der Inhalt steht neben der Leiste
      const spalte = await page.evaluate(() => { const r = document.querySelector('section#standdaten').getBoundingClientRect(); return { l: r.left, b: r.width }; });
      assert.ok(Math.abs(spalte.l - (sb + raum)) < 1, `Inhalt links bei ${spalte.l}, erwartet ${sb + raum}`);
      assert.ok(spalte.b <= innen + 0.5, `Inhalt ${spalte.b} px breit, höchstens ${innen}`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      // Status, Fehler und die zwei Knöpfe stehen in der Seitenleiste, je genau einmal im Dokument
      for (const sel of ['#speicherstatus', '#speicherfehler', '#jetzt-speichern']) {
        assert.equal(await page.locator(sel).count(), 1, `${sel} nicht genau einmal`);
        assert.equal(await page.locator(`.p-seitenleiste ${sel}`).count(), 1, `${sel} nicht in der Seitenleiste`);
      }
      assert.equal(await page.locator('.p-seitenleiste').getByRole('button', { name: 'Alles zuklappen', exact: true }).isVisible(), true);
      await page.getByLabel('Standnummer').fill('D 5');
      await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
      assert.equal(await page.locator('.p-seitenleiste .s-stand').textContent(), 'Stand D 5, Muster AG');
      await page.locator('.p-seitenleiste').getByRole('button', { name: 'Alles zuklappen', exact: true }).click();
      assert.equal(await page.evaluate(() => [...document.querySelectorAll('.p-inhalt section > h2')].every((h) => h.getAttribute('aria-expanded') === 'false')), true);
      await page.locator('.p-seitenleiste').getByRole('button', { name: 'Alles aufklappen', exact: true }).click();
      await page.locator('.p-seitenleiste #jetzt-speichern').click();
      await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
      // Wechsel der Breite: alles wandert, nichts geht verloren
      if (breite === 1180) {
        await page.setViewportSize({ width: 820, height: 820 });
        await warte(page, () => document.querySelector('#speicherstatus').closest('.fussleiste'));
        assert.equal(await page.locator('.p-seitenleiste').isVisible(), false);
        assert.equal(await page.locator('.protokoll-kopf').isVisible(), true);
        assert.equal(await page.locator('.fussleiste').isVisible(), true);
        for (const sel of ['#speicherstatus', '#speicherfehler', '#jetzt-speichern']) assert.equal(await page.locator(sel).count(), 1, `${sel} nach dem Verkleinern`);
        assert.equal(await page.locator('.fussleiste #speicherfehler').count(), 1);
        await page.locator('.p-menue').click();
        assert.equal(await page.locator('.p-menue-liste #jetzt-speichern').isVisible(), true);
        assert.equal(await page.locator('.p-menue-liste').getByRole('button', { name: 'Alles zuklappen', exact: true }).isVisible(), true);
        await page.keyboard.press('Escape');
        await page.setViewportSize({ width: 1180, height: 820 });
        await warte(page, () => document.querySelector('#speicherstatus').closest('.p-seitenleiste'));
        assert.equal(await page.locator('.protokoll-kopf').isVisible(), false);
        assert.equal(await page.locator('.p-seitenleiste #jetzt-speichern').isVisible(), true);
        assert.equal(await page.locator('#jetzt-speichern').count(), 1);
      }
      await context.close();
    }

    // Abschliessen in der Titelzeile von Abschnitt 09
    {
      const { context, page } = await neueSeite(browser, { breite: 1180, hoehe: 820 });
      const id = await legeAn(page, baseUrl, { leer: true, felder: { messe: 'Probemesse 2027' } });
      await page.goto(`${baseUrl}#protokoll/${id}`);
      await page.locator('.p-seitenleiste').waitFor();
      await page.evaluate(() => document.querySelector('section#unterschriften').scrollIntoView());
      const knopf = page.locator('#abschliessen-titel');
      assert.equal(await knopf.isVisible(), true, 'Knopf in der Titelzeile fehlt ab 900 px');
      assert.equal((await knopf.textContent()).trim(), 'Protokoll abschliessen');
      assert.equal(await knopf.evaluate((e) => getComputedStyle(e).backgroundColor), LILA);
      const lage = await page.evaluate(() => { const h = document.querySelector('section#unterschriften > h2').getBoundingClientRect(); const k = document.querySelector('#abschliessen-titel').getBoundingClientRect(); const t = document.querySelector('#titel-hinweise').getBoundingClientRect(); return { dy: Math.abs((h.top + h.height / 2) - (k.top + k.height / 2)), rechts: k.right, h: h.right, hinweis: t.right, kl: k.left, breite: innerWidth }; });
      assert.ok(lage.dy < 24, `Knopf nicht in der Titelzeile: ${JSON.stringify(lage)}`);
      assert.ok(lage.rechts > lage.breite - 60 && lage.hinweis <= lage.kl, `Knopf nicht rechts, Hinweise nicht links davon: ${JSON.stringify(lage)}`);
      const hinweise = await page.locator('#titel-hinweise').textContent();
      assert.match(hinweise, /Die Unterschrift des Kunden fehlt\./);
      assert.match(hinweise, /Die Unterschrift von EVENOMENT fehlt\./);
      assert.equal(await stil(page, '#titel-hinweise', 'fontSize'), '12.8px');
      let frage = '';
      page.once('dialog', (d) => { frage = d.message(); d.dismiss(); });
      await knopf.click();
      await warte(page, () => !document.querySelector('#abschliessen-titel').disabled);
      assert.match(frage, /Nach dem Abschliessen lässt sich das Protokoll nicht mehr ändern/);
      assert.equal((await page.locator('.p-seitenleiste .status-marke').textContent()).trim(), 'Entwurf');
      // Unter 900 px keine zweite Schaltfläche in der Titelzeile
      await page.setViewportSize({ width: 820, height: 820 });
      assert.equal(await knopf.isVisible(), false);
      assert.equal(await page.locator('#titel-hinweise').isVisible(), false);
      await context.close();
    }
    {
      const { context, page } = await neueSeite(browser, { breite: 1180, hoehe: 820 });
      const zuId = await legeAn(page, baseUrl, { abgeschlossen: true });
      await page.goto(`${baseUrl}#protokoll/${zuId}`);
      await page.locator('.p-seitenleiste').waitFor();
      assert.equal(await page.locator('#abschliessen-titel').count(), 0, 'abgeschlossen: Knopf in der Titelzeile');
      assert.equal(await page.locator('#jetzt-speichern').count(), 0, 'abgeschlossen: Jetzt speichern');
      assert.equal((await page.locator('.p-seitenleiste .status-marke').textContent()).trim(), 'Abgeschlossen');
      assert.equal(await page.locator('.p-seitenleiste .s-aktionen').getByRole('button', { name: 'Alles zuklappen' }).isVisible(), true);
      const idl = await legeAn(page, baseUrl, { id: 'nur-lesen-c' });
      await page.goto(`${baseUrl}#protokoll/${idl}`);
      await page.locator('.p-seitenleiste').waitFor();
      const zweit = await context.newPage();
      zweit.setDefaultTimeout(15000);
      await zweit.goto(`${baseUrl}#protokoll/${idl}`);
      await zweit.getByText('Dieses Protokoll ist in einem anderen Fenster geöffnet.').waitFor();
      assert.equal(await zweit.locator('#abschliessen-titel').count(), 0, 'nur lesbar: Knopf in der Titelzeile');
      assert.equal(await zweit.locator('#jetzt-speichern').count(), 0);
      await context.close();
    }
  },
};
