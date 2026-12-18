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

    // ==== (c) Liste als Tabelle ab 900 px
    {
      const { context, page } = await neueSeite(browser, { breite: 1440, hoehe: 900 });
      const a = await legeAn(page, baseUrl, { id: 'liste-a', tag: 17, stunde: 9 }); // Beispiel: 3 Mängel, BERNEXPO Bern, Halle 5
      const b = await legeAn(page, baseUrl, { id: 'liste-b', leer: true, tag: 16, stunde: 16, felder: { messe: 'Probemesse 2027', standnr: 'B 204', k_firma: 'Beispiel GmbH' } });
      await legeAn(page, baseUrl, { id: 'liste-c', abgeschlossen: true, felder: { messe: 'Testmesse 2026', standnr: 'A 12', gelaende: 'Messe Luzern', halle: '2' } });
      const d = await legeAn(page, baseUrl, { id: 'liste-d', leer: true, tag: 15, stunde: 8, felder: { messe: 'Ohne Stand' } });
      void a; void b; void d;
      const uebersicht = await page.evaluate(async () => { const { createDb } = await import('./js/db.js'); const db = createDb(); try { return await db.uebersicht(); } finally { db.schliesse(); } });
      const ua = uebersicht.find((e) => e.id === 'liste-a');
      assert.deepEqual([ua.gelaende, ua.halle], ['BERNEXPO Bern', '5'], 'uebersicht() ohne gelaende und halle');
      await page.goto(`${baseUrl}#protokolle`);
      await page.locator('.protokoll-karte').nth(3).waitFor();
      // Kopfzeile
      const kopf = page.locator('.liste-kopfzeile > span');
      assert.deepEqual(await kopf.allTextContents(), ['Messe / Veranstaltung', 'Stand', 'Kunde', 'Status', 'Zuletzt', 'Mängel', 'Fotos', 'Aktionen']);
      assert.equal(await page.locator('.liste-kopfzeile').getAttribute('aria-hidden'), 'true');
      const k0 = await kopf.first().evaluate((e) => { const s = getComputedStyle(e); return { ff: s.fontFamily, fs: s.fontSize, tt: s.textTransform, ls: s.letterSpacing, farbe: s.color, rand: s.borderBottomWidth, randFarbe: s.borderBottomColor, pad: s.paddingTop + ' ' + s.paddingLeft }; });
      assert.match(k0.ff, /Reem Kufi/);
      assert.deepEqual([k0.fs, k0.tt, k0.ls, k0.farbe, k0.rand, k0.randFarbe, k0.pad], ['12.8px', 'uppercase', '0.768px', 'rgb(85, 84, 84)', '2px', SCHWARZ, '14px 12px']);
      assert.equal(await page.locator('.liste-gruppentitel').first().isVisible(), false, 'Gruppentitel ab 900 px');
      assert.equal(await stil(page, '.protokollliste', 'backgroundColor'), 'rgb(255, 255, 255)');
      // Spalten: Anteile der Spec (21, 7, 14, 16, 10, 9, 7, 16), die Aktionen dürfen breiter sein
      const spalten = await page.evaluate(() => { const l = document.querySelector('.protokollliste').getBoundingClientRect(); return { breite: l.width, zellen: [...document.querySelectorAll('.liste-kopfzeile > span')].map((e) => { const r = e.getBoundingClientRect(); return { links: r.left - l.left, breite: r.width }; }) }; });
      const soll = [21, 7, 14, 16, 10, 9, 7];
      soll.forEach((p, i) => assert.ok(Math.abs((spalten.zellen[i].breite / spalten.breite) * 100 - p) < 4, `Spalte ${i + 1}: ${((spalten.zellen[i].breite / spalten.breite) * 100).toFixed(1)} % statt ${p} %`));
      assert.ok(spalten.zellen[7].breite / spalten.breite * 100 >= 15, 'Spalte Aktionen zu schmal');
      assert.ok(Math.abs(spalten.zellen.reduce((s, z) => s + z.breite, 0) - spalten.breite) < 2, 'Spalten füllen die Tabelle nicht');
      // Zeilen: gleiche Spaltenlage in jeder Zeile, Zahlen rechts, Linien
      const zeilen = await page.evaluate(() => [...document.querySelectorAll('.protokoll-karte')].map((k) => {
        const r = (sel) => { const e = k.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom) }; };
        const s = (sel, p) => { const e = k.querySelector(sel); return e ? getComputedStyle(e)[p] : null; };
        return { id: k.dataset.id, messe: r('.k-messe'), nr: r('.s-nr'), kunde: r('.s-kunde'), status: r('.k-status'), zeit: r('.karten-zeit'), maengel: r('.n-maengel'), fotos: r('.n-fotos'), aktionen: r('.knopfzeile'),
          ort: k.querySelector('.karten-ort')?.textContent ?? null, datum: k.querySelector('.z-datum')?.textContent, uhr: k.querySelector('.z-zeit')?.textContent, uhrOben: k.querySelector('.z-zeit')?.getBoundingClientRect().top, datumOben: k.querySelector('.z-datum')?.getBoundingClientRect().top,
          ausrichtung: s('.n-maengel', 'textAlign'), linie: s('.k-messe', 'borderBottomWidth'), linieFarbe: s('.k-messe', 'borderBottomColor'), etikett: k.querySelector('.z-text') ? getComputedStyle(k.querySelector('.z-text')).display : null,
          nrText: k.querySelector('.s-nr')?.innerText, kundeText: k.querySelector('.s-kunde')?.textContent, maengelText: k.querySelector('.n-maengel')?.textContent, fotosText: k.querySelector('.n-fotos')?.textContent, statusText: k.querySelector('.status-marke')?.textContent, statusBg: s('.status-marke', 'backgroundColor') };
      }));
      assert.equal(zeilen.length, 4);
      const spalte = (n) => new Set(zeilen.map((z) => z[n].l));
      for (const n of ['messe', 'nr', 'kunde', 'status', 'zeit', 'maengel', 'fotos', 'aktionen']) assert.equal(spalte(n).size, 1, `Spalte ${n} nicht in jeder Zeile gleich: ${[...spalte(n)]}`);
      const reihenfolge = ['messe', 'nr', 'kunde', 'status', 'zeit', 'maengel', 'fotos', 'aktionen'].map((n) => zeilen[0][n].l);
      assert.deepEqual([...reihenfolge].sort((x, y) => x - y), reihenfolge, 'Spalten in falscher Reihenfolge');
      assert.deepEqual(zeilen.map((z) => z.id), ['liste-a', 'liste-b', 'liste-d', 'liste-c'], 'Reihenfolge: Entwürfe, dann Abgeschlossene');
      const za = zeilen[0];
      assert.deepEqual([za.nrText, za.kundeText, za.maengelText, za.fotosText, za.statusText, za.datum, za.uhr], ['C 117', 'Muster AG', '3', '0', 'Entwurf', '17.12.2026', '09:30'], JSON.stringify(za));
      assert.ok(za.uhrOben > za.datumOben, 'Uhrzeit steht nicht unter dem Datum');
      assert.equal(za.etikett, 'none', 'Text «Geändert am» ab 900 px sichtbar');
      assert.equal(za.ort, 'BERNEXPO Bern, Halle 5');
      assert.equal(zeilen[1].ort, null, 'zweite Zeile ohne Ort und Halle');
      assert.equal(zeilen[3].ort, 'Messe Luzern, Halle 2');
      assert.equal(zeilen[3].statusText, 'Abgeschlossen');
      assert.equal(zeilen[3].statusBg, SCHWARZ);
      assert.equal(zeilen[2].nrText, '', 'Zeile ohne Stand: leere Zelle bleibt');
      assert.equal(za.ausrichtung, 'right');
      assert.ok(za.maengel.r <= za.fotos.l + 1 && Math.abs(za.fotos.r - za.aktionen.l) < 40, 'Zahlen rechtsbündig in ihrer Spalte');
      assert.deepEqual([za.linie, za.linieFarbe], ['1px', 'rgb(188, 187, 187)'], 'Linie unter der Zeile');
      assert.equal(zeilen[3].linieFarbe, 'rgba(0, 0, 0, 0)', 'letzte Zeile mit Linie');
      assert.equal(await page.locator('.protokoll-karte').first().getByRole('button', { name: /^Öffnen/ }).isVisible(), true);
      assert.ok(za.aktionen.b - za.aktionen.t <= 100, `Zeile ${za.aktionen.b - za.aktionen.t} px hoch (Öffnen und Aktionsmenü nebeneinander erwartet)`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      // Aktionsmenü: öffnet unter dem Knopf, Pfeile, Esc, Tipp daneben tut nichts, Eintrag führt aus
      const ka = page.locator('.protokoll-karte[data-id="liste-a"]');
      const mehr = ka.locator('.aktionen-knopf');
      const kn = await mehr.boundingBox();
      assert.deepEqual([Math.round(kn.width), Math.round(kn.height)], [44, 44]);
      assert.equal(await mehr.getAttribute('aria-label'), 'Weitere Aktionen: Probemesse 2027, Stand C 117, Muster AG');
      assert.equal(await mehr.getAttribute('aria-haspopup'), 'menu');
      assert.equal(await mehr.getAttribute('aria-expanded'), 'false');
      await mehr.click();
      const menue = page.getByRole('menu');
      await menue.waitFor();
      assert.equal(await mehr.getAttribute('aria-expanded'), 'true');
      assert.deepEqual(await menue.getByRole('menuitem').evaluateAll((l) => l.map((b) => b.getAttribute('aria-label'))), ['Duplizieren: Probemesse 2027, Stand C 117, Muster AG', 'Für anderen Kunden: Probemesse 2027, Stand C 117, Muster AG', 'Als Datei sichern: Probemesse 2027, Stand C 117, Muster AG', 'Löschen: Probemesse 2027, Stand C 117, Muster AG']);
      const mb = await menue.boundingBox();
      assert.ok(Math.abs(mb.x + mb.width - (kn.x + kn.width)) <= 1 && mb.y >= kn.y + kn.height, `Menü nicht unter dem Knopf: ${JSON.stringify(mb)} gegen ${JSON.stringify(kn)}`);
      assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Duplizieren', 'Fokus nicht im Menü');
      await page.keyboard.press('ArrowDown');
      assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Für anderen Kunden');
      await page.keyboard.press('End');
      assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Löschen');
      await page.keyboard.press('ArrowDown');
      assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Duplizieren', 'Pfeil nach unten springt nicht um');
      await page.keyboard.press('Escape');
      assert.equal(await menue.count(), 0);
      assert.equal(await page.evaluate(() => document.activeElement.classList.contains('aktionen-knopf')), true, 'Fokus kehrt nicht zum Knopf zurück');
      await mehr.click();
      await menue.waitFor();
      await page.mouse.click(700, 800); // daneben: schliesst, löst unter der Fläche nichts aus
      assert.equal(await menue.count(), 0);
      assert.ok(page.url().endsWith('#protokolle'), 'der Tipp daneben hat etwas geöffnet');
      await mehr.click();
      const [download] = await Promise.all([page.waitForEvent('download'), menue.getByRole('menuitem', { name: /^Als Datei sichern/ }).click()]);
      assert.match(download.suggestedFilename(), /\.json$/);
      assert.equal(await menue.count(), 0, 'Menü nach dem Eintrag noch offen');
      // Zwischengrösse 900 px: die Tabelle scrollt in ihrem Kasten, die Seite nicht
      await page.setViewportSize({ width: 900, height: 800 });
      const eng = await page.evaluate(() => { const l = document.querySelector('.protokollliste'); return { innen: l.scrollWidth, aussen: l.clientWidth, ueberlauf: getComputedStyle(l).overflowX, seite: document.documentElement.scrollWidth <= innerWidth }; });
      assert.ok(eng.innen > eng.aussen && eng.ueberlauf === 'auto' && eng.seite, `Tabelle bei 900 px: ${JSON.stringify(eng)}`);
      await page.setViewportSize({ width: 1180, height: 820 });
      const mittel = await page.evaluate(() => { const l = document.querySelector('.protokollliste'); return { innen: l.scrollWidth, aussen: l.clientWidth }; });
      assert.ok(mittel.innen <= mittel.aussen + 1, `Tabelle bei 1180 px scrollt: ${JSON.stringify(mittel)}`);
      // Unter 900 px wieder Karten: Texte und Zeilen wie in Phase A
      await page.setViewportSize({ width: 390, height: 844 });
      assert.equal(await page.locator('.liste-kopfzeile').isVisible(), false);
      assert.deepEqual(await page.locator('.liste-gruppentitel').allTextContents(), ['Entwürfe', 'Abgeschlossen']);
      const karte = page.locator('.protokoll-karte[data-id="liste-a"]');
      assert.equal(await karte.locator('.karten-stand').textContent(), 'Stand C 117, Muster AG');
      assert.equal(await karte.locator('.karten-zeit').textContent(), 'Geändert am 17.12.2026 um 09:30');
      assert.equal(await karte.locator('.karten-zahlen').textContent(), 'Mängel: 3, Fotos: 0');
      assert.equal(await karte.locator('.karten-ort').isVisible(), false, 'Ort und Halle auf der Karte am Handy');
      // Zeile 4: links die Zahlen, rechts Aktionsmenü und «Öffnen» (Spec 5.6)
      const z4 = await page.evaluate(() => { const k = document.querySelector('.protokoll-karte[data-id="liste-a"]'); const r = (s) => k.querySelector(s).getBoundingClientRect(); return { zahlen: r('.karten-zahlen'), aktionen: r('.knopfzeile'), mehr: r('.aktionen-knopf'), oeffnen: r('.knopfzeile .primary'), karte: k.getBoundingClientRect() }; });
      assert.ok(Math.abs((z4.zahlen.top + z4.zahlen.height / 2) - (z4.aktionen.top + z4.aktionen.height / 2)) < 6, 'Zahlen und Aktionen nicht in einer Zeile');
      assert.ok(z4.zahlen.right <= z4.aktionen.left + 1 && z4.aktionen.right <= z4.karte.right - 14, 'Aktionen nicht rechts');
      assert.deepEqual([Math.round(z4.mehr.width), Math.round(z4.mehr.height)], [44, 44]);
      assert.ok(z4.oeffnen.height >= 44);
      await karte.locator('.aktionen-knopf').click();
      const mb2 = await page.getByRole('menu').boundingBox();
      assert.ok(mb2.x >= 8 && mb2.x + mb2.width <= 390 - 8 && mb2.y >= 0 && mb2.y + mb2.height <= 844, `Menü am Handy nicht im Fenster: ${JSON.stringify(mb2)}`);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('.protokoll-karte[data-id="liste-d"] .karten-stand').isVisible(), false, 'leere Standzeile nimmt Platz');
      const kb = await karte.boundingBox();
      assert.ok(kb.width <= 390 - 40 + 1, `Karte ${kb.width} px breit`);
      assert.equal(await stil(page, '.protokoll-karte', 'backgroundColor'), 'rgb(255, 255, 255)');
      await context.close();
    }
  },
};
