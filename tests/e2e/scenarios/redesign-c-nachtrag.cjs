// CI-Redesign Phase C, Nachtrag nach der unabhängigen Gegenprüfung: Fehler, die erst bei bestimmten Fensterhöhen und -breiten,
// beim Drehen des Geräts, mit der Tastatur oder mit Screenreader sichtbar werden. Gemessen wird am gerenderten Dokument.
// Alle Daten sind erfunden.
const assert = require('node:assert/strict');

async function neueSeite(browser, { breite = 1280, hoehe = 800, touch = false } = {}) {
  const context = await browser.newContext({ viewport: { width: breite, height: hoehe }, serviceWorkers: 'block', ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.addInitScript(() => { window.__uebergabeTest = { autosaveMs: 150, flushMs: 600 }; });
  return { context, page };
}

async function legeAn(page, baseUrl, opt = {}) {
  await page.goto(baseUrl);
  return page.evaluate(async (o) => {
    const { createDb } = await import('./js/db.js');
    const fx = await import('./tests/fixtures/beispiel.js');
    const { schliesseAb } = await import('./js/abschluss.js');
    const jetzt = new Date(2026, 11, o.tag ?? 17, 9, 30);
    let p = o.leer ? fx.leeresProtokoll(jetzt) : fx.beispielProtokoll(jetzt);
    Object.assign(p.fields, o.felder || {});
    if (o.id) p.id = o.id;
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

const oeffne = async (page, baseUrl, id) => {
  await page.goto(`${baseUrl}#protokoll/${id}`);
  await page.locator('.p-seitenleiste').waitFor({ state: 'attached' });
  await page.locator('section#abnahme').waitFor({ state: 'attached' });
};

// Kontrast nach WCAG aus zwei rgb()-Zeichenketten
const kontrast = (a, b) => {
  const lum = (c) => {
    const [r, g, bl] = c.match(/\d+(\.\d+)?/g).slice(0, 3).map((x) => { const v = Number(x) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [h, d] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (h + 0.05) / (d + 0.05);
};

const LANG = 'Probemesse 2027 mit einem sehr langen Namen der Veranstaltung';

module.exports = {
  name: 'redesign-c-nachtrag',
  async run({ browser, baseUrl }) {
    // ==== (a) Speicherstatus und Speicherfehler bleiben bei jeder Fensterhöhe sichtbar und lesbar (Befunde 0, 5, 12, 20, 25)
    for (const [breite, hoehe, touch] of [[1366, 768, false], [1024, 768, true], [900, 500, false], [1440, 1000, false], [932, 430, true]]) {
      const { context, page } = await neueSeite(browser, { breite, hoehe, touch });
      const id = await legeAn(page, baseUrl, { leer: true, felder: { messe: LANG, standnr: 'C 117', standname: 'Muster AG Ausstellungsstand' } });
      await oeffne(page, baseUrl, id);
      const imBild = (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { oben: r.top, unten: r.bottom, h: innerHeight }; }, sel);
      let l = await imBild('.p-seitenleiste .p-speicher');
      assert.ok(l.oben >= 0 && l.unten <= l.h + 0.5, `Speicherstatus nicht im Bild bei ${breite} x ${hoehe}: ${JSON.stringify(l)}`);
      await page.evaluate(() => { window.__uebergabeTest.speichereFehler = true; });
      await page.getByLabel('Standnummer').fill('C 118');
      await page.locator('#speicherfehler').waitFor({ state: 'visible' });
      l = await imBild('#speicherfehler');
      assert.ok(l.oben >= 0 && l.unten <= l.h + 0.5, `Speicherfehler nicht im Bild bei ${breite} x ${hoehe}: ${JSON.stringify(l)}`);
      const f = await page.locator('#speicherfehler').evaluate((e) => ({ farbe: getComputedStyle(e).color, grund: getComputedStyle(e).backgroundColor }));
      assert.ok(kontrast(f.farbe, f.grund) >= 7, `Speicherfehler zu schwach (${f.farbe} auf ${f.grund})`);
      // Auch der Status darunter bleibt im Bild
      l = await imBild('.p-seitenleiste .p-speicher');
      assert.ok(l.oben >= 0 && l.unten <= l.h + 0.5, `Speicherstatus verdrängt bei ${breite} x ${hoehe}: ${JSON.stringify(l)}`);
      await context.close();
    }

    // ==== (b) Offenes Blatt «Alle Abschnitte» beim Drehen auf breit (Befunde 1, 11): die Seite bleibt bedienbar, der Fokus geht nicht verloren
    {
      const { context, page } = await neueSeite(browser, { breite: 820, hoehe: 1180, touch: true });
      const id = await legeAn(page, baseUrl, { leer: true, felder: { messe: 'Probemesse 2027' } });
      await oeffne(page, baseUrl, id);
      await page.locator('.p-liste').tap();
      await page.locator('dialog.abschnitts-blatt[open]').waitFor();
      await page.setViewportSize({ width: 1180, height: 820 });
      await page.waitForFunction(() => !document.querySelector('dialog.abschnitts-blatt').open);
      const ziel = await page.evaluate(() => { const r = document.querySelector('.s-eintrag[data-id="abnahme"]').getBoundingClientRect(); return document.elementFromPoint(r.left + 40, r.top + r.height / 2)?.closest('.s-eintrag')?.dataset.id; });
      assert.equal(ziel, 'abnahme', 'Eintrag der Seitenleiste nicht erreichbar, ein unsichtbares Blatt fängt die Eingaben ab');
      await page.locator('.s-eintrag[data-id="abnahme"]').tap();
      await page.waitForFunction(() => document.querySelector('.s-eintrag[data-id="abnahme"]').getAttribute('aria-current') === 'true');
      assert.equal(await page.evaluate(() => document.activeElement === document.body), false, 'Fokus nach dem Drehen auf body');
      await context.close();
    }

    // ==== (c) Fokus beim Wechsel der Breite (Befunde 9, 17): ein Knopf, der mit umzieht, behält den Fokus
    {
      const { context, page } = await neueSeite(browser, { breite: 820, hoehe: 1180, touch: true });
      const id = await legeAn(page, baseUrl, { leer: true, felder: { messe: 'Probemesse 2027' } });
      await oeffne(page, baseUrl, id);
      await page.locator('.p-menue').tap();
      await page.locator('#p-menue-liste #jetzt-speichern').focus();
      await page.setViewportSize({ width: 1180, height: 820 });
      await page.waitForFunction(() => document.querySelector('.p-seitenleiste #jetzt-speichern'));
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'jetzt-speichern', 'Fokus auf «Jetzt speichern» nach dem Verbreitern verloren');
      await page.setViewportSize({ width: 820, height: 1180 });
      // Schmal: «Jetzt speichern» steckt im geschlossenen Menü, der Fokus geht an den Titel des aktuellen Abschnitts
      await page.waitForFunction(() => document.querySelector('#p-menue-liste #jetzt-speichern'));
      const nach = await page.evaluate(() => ({ body: document.activeElement === document.body, tag: document.activeElement?.tagName, sichtbar: document.activeElement?.getClientRects().length > 0 }));
      assert.ok(!nach.body && nach.sichtbar, `Fokus nach dem Verschmälern verloren: ${JSON.stringify(nach)}`);
      // Fokus auf einem Eintrag der Seitenleiste, dann schmal
      await page.setViewportSize({ width: 1180, height: 820 });
      await page.locator('.s-eintrag[data-id="mitarbeiter"], .s-eintrag').nth(2).focus();
      await page.setViewportSize({ width: 820, height: 1180 });
      await page.waitForFunction(() => getComputedStyle(document.querySelector('.p-seitenleiste')).display === 'none');
      await page.waitForFunction(() => document.activeElement !== document.body, null, { timeout: 2000 }).catch(() => {});
      const n2 = await page.evaluate(() => ({ body: document.activeElement === document.body, sichtbar: document.activeElement?.getClientRects().length > 0 }));
      assert.ok(!n2.body && n2.sichtbar, `Fokus aus der Seitenleiste verloren: ${JSON.stringify(n2)}`);
      await context.close();
    }

    // ==== (d) Titelzeile von Abschnitt 09 und Unterschriftenfelder (Befunde 2, 23, 24, 29)
    for (const breite of [900, 940, 980, 1019, 1020, 1100, 1179, 1180, 1200, 1239, 1366, 1440]) {
      const { context, page } = await neueSeite(browser, { breite, hoehe: 900 });
      const id = await legeAn(page, baseUrl, { leer: true });
      await oeffne(page, baseUrl, id);
      await page.evaluate(() => document.querySelector('section#unterschriften').scrollIntoView());
      const m = await page.evaluate(() => {
        const r = (e) => { const q = e.getBoundingClientRect(); return { l: q.left, r: q.right, t: q.top, b: q.bottom, w: q.width, h: q.height }; };
        const sek = document.querySelector('section#unterschriften');
        const h2 = r(sek.querySelector('h2'));
        const aktion = r(sek.querySelector('.titel-aktion'));
        const hinweise = sek.querySelector('#titel-hinweise').textContent.trim();
        const boxen = [...sek.querySelectorAll('.sigbox')].map((b) => {
          const k = b.querySelector('.sig-kopf h3'); const kk = b.querySelector('.sig-kopf button');
          const d = b.querySelector('.sig-felder input[type=date], .sig-felder input[id$="datum"]');
          return { h3: r(k), loeschen: r(kk), datum: d ? r(d) : null, w: b.getBoundingClientRect().width, felder: [...b.querySelectorAll('.sig-felder > .f')].map(r) };
        });
        const wahl = [...document.querySelectorAll('#entscheid > label b')].map((b) => ({ h: b.getBoundingClientRect().height, bricht: b.scrollWidth > b.clientWidth + 1 }));
        return { h2, aktion, hinweise, boxen, wahl, ueberlauf: document.documentElement.scrollWidth > innerWidth };
      });
      assert.ok(m.hinweise.length > 0, 'Ein neues Protokoll zeigt Prüfhinweise');
      assert.ok(m.h2.h <= 50 && m.h2.w >= 200, `Titel «Unterschriften» zerbrochen bei ${breite} px: ${m.h2.w} x ${m.h2.h}`);
      const ueberlappt = m.aktion.l < m.h2.r - 1 && m.aktion.r > m.h2.l + 1 && m.aktion.t < m.h2.b - 1 && m.aktion.b > m.h2.t + 1;
      assert.ok(!ueberlappt, `Hinweise liegen über dem Titel bei ${breite} px`);
      m.boxen.forEach((b, i) => {
        // Bis 1019 px stehen die Felder untereinander und breit genug für eine Zeile (ab 560 px), danach nebeneinander und schmal: zwei Zeilen
        const eineZeile = b.felder.every((x) => Math.abs(x.t - b.felder[0].t) < 1);
        assert.equal(eineZeile, breite < 1020, `Name, Ort, Datum bei ${breite} px: ${eineZeile ? 'eine Zeile' : 'zwei Zeilen'}`);
        assert.ok(b.h3.h <= 24, `Titel des Unterschriftenfelds ${i} bricht um bei ${breite} px: ${b.h3.h} px hoch`);
        assert.ok(b.datum && b.datum.w >= 140, `Datumsfeld ${i} nur ${b.datum?.w} px breit bei ${breite} px`);
      });
      m.wahl.forEach((w, i) => assert.ok(w.h <= 40 && !w.bricht, `Titel der Wahlkarte ${i} bricht mitten im Wort bei ${breite} px: ${JSON.stringify(w)}`));
      assert.equal(m.ueberlauf, false, `Seite läuft bei ${breite} px waagrecht über`);
      await context.close();
    }

    // ==== (d2) Titel der Unterschriftenfelder bricht auch am Handy nicht mitten im Wort um (Befund 29): der Löschknopf rutscht notfalls in die nächste Zeile
    for (const breite of [320, 360, 390, 600]) {
      const { context, page } = await neueSeite(browser, { breite, hoehe: 800, touch: true });
      const id = await legeAn(page, baseUrl, { leer: true });
      await oeffne(page, baseUrl, id);
      await page.evaluate(() => document.querySelector('section#unterschriften').scrollIntoView());
      const h = await page.evaluate(() => [...document.querySelectorAll('.sig-kopf h3')].map((e) => ({ t: e.textContent, h: e.getBoundingClientRect().height, ueber: e.scrollWidth > e.clientWidth + 1 })));
      h.forEach((x) => assert.ok(x.h <= 24 && !x.ueber, `Titel «${x.t}» bricht bei ${breite} px um: ${x.h} px hoch`));
      await context.close();
    }

    // ==== (e) Liste «Meine Protokolle»: Tabelle nur, wenn sie ganz sichtbar ist (Befunde 3, 21, 22, 27)
    for (const breite of [900, 1024, 1100, 1179, 1200, 1239, 1269, 1270, 1280, 1366, 1440, 1920]) {
      const { context, page } = await neueSeite(browser, { breite, hoehe: 900 });
      await legeAn(page, baseUrl, { felder: { messe: 'Probemesse 2027', gelaende: 'BERNEXPO Bern', halle: '5' } });
      await legeAn(page, baseUrl, { id: 'zweites-protokoll', tag: 16, abgeschlossen: true, felder: { messe: 'Alpenmesse 2027' } });
      await page.goto(`${baseUrl}#protokolle`);
      await page.locator('.protokoll-karte').first().waitFor();
      const m = await page.evaluate(() => {
        const liste = document.querySelector('.protokollliste');
        const kasten = liste.getBoundingClientRect();
        const knoepfe = [...document.querySelectorAll('.protokoll-karte')].flatMap((k) => [k.querySelector('.knopfzeile .primary'), k.querySelector('.aktionen-knopf')]).map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, w: r.width }; });
        const marken = [...document.querySelectorAll('.k-status .status-marke')].map((e) => e.getBoundingClientRect().height);
        const tabelle = getComputedStyle(liste).display === 'grid';
        const oben = document.querySelector('.liste-oben').getBoundingClientRect();
        return { tabelle, kasten: { l: kasten.left, r: kasten.right, t: kasten.top }, scroll: liste.scrollWidth - liste.clientWidth, knoepfe, marken, abstand: kasten.top - oben.bottom, fenster: innerWidth };
      });
      m.knoepfe.forEach((k) => assert.ok(k.l >= m.kasten.l - 0.5 && k.r <= Math.min(m.kasten.r, m.fenster) + 0.5, `«Öffnen» oder Aktionsmenü ausserhalb des sichtbaren Bereichs bei ${breite} px: ${JSON.stringify(k)} Kasten ${JSON.stringify(m.kasten)}`));
      assert.ok(m.scroll <= 1, `Liste scrollt seitlich bei ${breite} px (${m.scroll} px)`);
      m.marken.forEach((h) => assert.ok(h < 28, `Marke bricht um bei ${breite} px: ${h} px hoch`));
      assert.equal(m.tabelle, breite >= 1270, `Anzeige bei ${breite} px: ${m.tabelle ? 'Tabelle' : 'Karten'}`); // Seitenleiste 280 + Ränder 80 + Tabelle 910
      if (m.tabelle) assert.ok(m.abstand >= 28 && m.abstand <= 40, `Abstand zwischen Aktionszeile und Tabelle ${m.abstand} px bei ${breite} px`);
      if (m.tabelle) {
        // Kopfzeile: keine Beschriftung ragt über ihre Spalte
        const koepfe = await page.evaluate(() => [...document.querySelectorAll('.liste-kopfzeile > span')].map((s) => ({ t: s.textContent, ueber: s.scrollWidth > s.clientWidth + 1 })));
        koepfe.forEach((k) => assert.equal(k.ueber, false, `Kopfzelle «${k.t}» läuft über bei ${breite} px`));
        // Screenreader: Etiketten bleiben lesbar, auch wenn sie nicht zu sehen sind
        const schnappschuss = await page.locator('.protokoll-karte').first().ariaSnapshot();
        assert.ok(/(Geändert|Abgeschlossen) am \d/.test(schnappschuss) && /Stand C 117/.test(schnappschuss) && /Mängel: \d/.test(schnappschuss) && /Fotos: \d/.test(schnappschuss), `Etiketten der Zeile fehlen im Accessibility-Baum:\n${schnappschuss}`);
      }
      await context.close();
    }

    // ==== (f) Aktionsmenü: Fokus und Tastatur (Befunde 8, 14)
    {
      const { context, page } = await neueSeite(browser, { breite: 1366, hoehe: 768 });
      await legeAn(page, baseUrl, { felder: { messe: 'Probemesse 2027' } });
      await legeAn(page, baseUrl, { id: 'zweites-protokoll', tag: 16, felder: { messe: 'Alpenmesse 2027' } });
      await page.goto(`${baseUrl}#protokolle`);
      await page.locator('.protokoll-karte').nth(1).waitFor();
      const knopf = page.locator('.protokoll-karte').first().locator('.aktionen-knopf');
      const oeffnen = page.locator('.protokoll-karte').first().locator('.knopfzeile .primary');
      const aktiv = () => page.evaluate(() => document.activeElement?.id || document.activeElement?.className || document.activeElement?.tagName);
      await knopf.focus();
      await page.keyboard.press('Enter');
      await page.locator('.aktionsmenue').waitFor();
      await page.keyboard.press('Tab');
      await page.locator('.aktionsmenue').waitFor({ state: 'detached' });
      assert.ok(await oeffnen.evaluate((e) => e === document.activeElement), `Tabulator im Menü führt nicht zum nächsten Element (aktiv: ${await aktiv()})`);
      await knopf.focus();
      await page.keyboard.press('Enter');
      await page.locator('.aktionsmenue').waitFor();
      await page.keyboard.press('Shift+Tab');
      await page.locator('.aktionsmenue').waitFor({ state: 'detached' });
      assert.ok(await page.evaluate(() => document.activeElement !== document.body && !document.activeElement.matches('.aktionen-knopf')), 'Umschalt+Tabulator im Menü landet auf body oder bleibt am Knopf');
      // Pfeile, Pos1, Ende
      await knopf.focus();
      await page.keyboard.press('Enter');
      await page.locator('.aktionsmenue').waitFor();
      const namen = () => page.evaluate(() => document.activeElement?.textContent);
      const erster = await namen();
      await page.keyboard.press('ArrowDown');
      const zweiter = await namen();
      assert.notEqual(erster, zweiter);
      await page.keyboard.press('ArrowUp');
      assert.equal(await namen(), erster, 'Pfeil nach oben');
      await page.keyboard.press('End');
      const letzter = await namen();
      assert.notEqual(letzter, erster);
      await page.keyboard.press('Home');
      assert.equal(await namen(), erster, 'Pos1');
      // Eine Aktion, die nichts ändert («Als Datei sichern»), lässt den Fokus am Knopf
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      const sichern = await namen();
      assert.match(sichern, /Datei|sichern/i);
      const [download] = await Promise.all([page.waitForEvent('download').catch(() => null), page.keyboard.press('Enter')]);
      void download;
      await page.locator('.aktionsmenue').waitFor({ state: 'detached' });
      assert.ok(await knopf.evaluate((e) => e === document.activeElement), `Fokus nach «Als Datei sichern» nicht am Knopf (aktiv: ${await aktiv()})`);
      // Abgebrochenes Löschen lässt den Fokus am Knopf
      await page.keyboard.press('Enter');
      await page.locator('.aktionsmenue').waitFor();
      await page.keyboard.press('End');
      page.once('dialog', (d) => d.dismiss());
      await page.keyboard.press('Enter');
      await page.locator('.aktionsmenue').waitFor({ state: 'detached' });
      assert.ok(await knopf.evaluate((e) => e === document.activeElement), `Fokus nach abgebrochenem Löschen nicht am Knopf (aktiv: ${await aktiv()})`);
      // Verkleinern des Fensters bei offenem Menü: der Fokus fällt nicht auf body
      await page.keyboard.press('Enter');
      await page.locator('.aktionsmenue').waitFor();
      await page.setViewportSize({ width: 1300, height: 700 });
      await page.locator('.aktionsmenue').waitFor({ state: 'detached' });
      assert.ok(await page.evaluate(() => document.activeElement !== document.body), 'Fokus fällt beim Verkleinern auf body');
      await context.close();
    }

    // ==== (g) «Duplizieren» eines inzwischen gelöschten Protokolls zeigt eine deutsche Meldung (Befund 10)
    {
      const { context, page } = await neueSeite(browser, { breite: 1366, hoehe: 768 });
      const id = await legeAn(page, baseUrl, { felder: { messe: 'Probemesse 2027' } });
      await page.goto(`${baseUrl}#protokolle`);
      await page.locator('.protokoll-karte').first().waitFor();
      await page.evaluate(async (i) => { const { createDb } = await import('./js/db.js'); const db = createDb(); await db.loesche(i); db.schliesse(); }, id);
      await page.locator('.protokoll-karte').first().locator('.aktionen-knopf').click();
      await page.getByRole('menuitem', { name: /^Duplizieren:/ }).click();
      await page.waitForFunction(() => document.querySelector('#liste-status').textContent.trim().length > 0);
      assert.equal((await page.locator('#liste-status').textContent()).trim(), 'Das Protokoll wurde nicht gefunden.');
      await context.close();
    }

    // ==== (h) Unterschriftenfeld: Hinweis, Rolle, Schreibschutz (Befunde 6, 7, 15, 16)
    {
      const { context, page } = await neueSeite(browser, { breite: 1280, hoehe: 800 });
      const id = await legeAn(page, baseUrl, {});
      await oeffne(page, baseUrl, id);
      await page.evaluate(() => document.querySelector('section#unterschriften').scrollIntoView());
      await page.waitForFunction(() => [...document.querySelectorAll('canvas.pad')].every((c) => c.width > 0));
      // Beide Unterschriften sind geladen: kein Hinweis. Eine inhaltliche Änderung löscht nach der Rückfrage beide, dann erscheint er wieder.
      await page.waitForFunction(() => [...document.querySelectorAll('.pad-hinweis')].every((e) => e.hidden));
      assert.equal(await page.locator('.pad-feld.leer').count(), 0);
      page.once('dialog', (d) => d.accept());
      await page.locator('#entscheid > label').nth(1).locator('b').click();
      await page.waitForFunction(() => [...document.querySelectorAll('.pad-hinweis')].every((e) => !e.hidden));
      assert.equal(await page.locator('.pad-feld.leer').count(), 2, 'Nach der Rückfrage fehlt der Hinweis «Hier unterschreiben»');
      // Rolle der Zeichenfläche und Beschreibung des Knopfes
      assert.equal(await page.getByRole('img', { name: /^Unterschrift/ }).count(), 2);
      assert.equal(await page.locator('#abschliessen-titel').getAttribute('aria-describedby'), 'titel-hinweise');
      await context.close();
    }
    {
      // Abgeschlossenes Protokoll ohne Unterschrift: kein Hinweis, kein betonter Rahmen, die Fläche blockiert das Scrollen nicht
      const { context, page } = await neueSeite(browser, { breite: 1280, hoehe: 800 });
      const id = await legeAn(page, baseUrl, { leer: true, abgeschlossen: true });
      await oeffne(page, baseUrl, id);
      await page.evaluate(() => document.querySelector('section#unterschriften').scrollIntoView());
      assert.equal(await page.locator('.pad-hinweis:visible').count(), 0, 'Hinweis «Hier unterschreiben» im abgeschlossenen Protokoll');
      assert.equal(await page.locator('.pad-feld.leer').count(), 0);
      assert.equal(await page.locator('canvas.pad').first().evaluate((c) => getComputedStyle(c).borderTopWidth), '1px');
      await context.close();
    }

    // ==== (i) Fokus der Wahlkarten der Abnahme (Befund 18): ein sichtbarer Rahmen um die Karte, nicht nur um den Punkt
    {
      const { context, page } = await neueSeite(browser, { breite: 1280, hoehe: 800 });
      const id = await legeAn(page, baseUrl, { leer: true });
      await oeffne(page, baseUrl, id);
      await page.evaluate(() => document.querySelector('section#abnahme').scrollIntoView());
      await page.locator('#entscheid input[type=radio]').first().focus();
      await page.keyboard.press('Shift'); // :focus-visible erst nach einer Tasteneingabe
      await page.keyboard.press('ArrowRight');
      const u = await page.evaluate(() => { const l = document.activeElement.closest('label'); const s = getComputedStyle(l); return { stil: s.outlineStyle, breite: s.outlineWidth, farbe: s.outlineColor }; });
      assert.deepEqual([u.stil, u.breite, u.farbe], ['solid', '2px', 'rgb(80, 54, 137)'], `Kein Fokusrahmen um die Wahlkarte: ${JSON.stringify(u)}`);
      await context.close();
    }

    // ==== (j) Seitenleiste in der Schriftflucht und mit sicherem Rand (Befunde 4, 28)
    {
      const { context, page } = await neueSeite(browser, { breite: 1440, hoehe: 900 });
      const id = await legeAn(page, baseUrl, { leer: true, felder: { messe: 'Probemesse 2027' } });
      await oeffne(page, baseUrl, id);
      const x = await page.evaluate(() => {
        const l = (s) => Math.round(document.querySelector(s).getBoundingClientRect().left);
        const num = document.querySelector('.s-eintrag .num').getBoundingClientRect().left;
        return { logo: l('.s-logo'), eintrag: Math.round(num), knopf: l('.s-aktionen button'), status: l('.s-status .p-speicher'), zurueck: l('.s-zurueck') };
      });
      assert.ok(Object.values(x).every((v) => v === x.logo), `Seitenleiste ab 1200 px nicht bündig: ${JSON.stringify(x)}`);
      await context.close();
    }
    {
      const { context, page } = await neueSeite(browser, { breite: 932, hoehe: 430, touch: true });
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 59, right: 59, top: 0, bottom: 21 } });
      const id = await legeAn(page, baseUrl, { leer: true, felder: { messe: 'Probemesse 2027' } });
      await oeffne(page, baseUrl, id);
      const m = await page.evaluate(() => {
        const r = (s) => document.querySelector(s).getBoundingClientRect();
        return { leiste: r('.p-seitenleiste'), logo: r('.s-logo'), eintrag: r('.s-eintrag .num'), status: r('.s-status .p-speicher'), inhalt: r('.p-inhalt'), fenster: innerWidth, links: getComputedStyle(document.documentElement).getPropertyValue('--li') };
      });
      assert.ok(m.logo.left >= 59 + 15, `Logo unter der Aussparung: x ${m.logo.left}`);
      assert.ok(m.eintrag.left >= 59 + 15, `Nummern unter der Aussparung: x ${m.eintrag.left}`);
      assert.ok(m.status.left >= 59 + 15, `Speicherstatus unter der Aussparung: x ${m.status.left}`);
      assert.ok(m.inhalt.right <= m.fenster - 59 + 0.5, `Inhalt rechts unter der Aussparung: ${m.inhalt.right} von ${m.fenster}`);
      assert.ok(m.leiste.left === 0 && m.leiste.width >= 240 + 59 - 0.5, `Leiste deckt den sicheren Rand nicht ab: ${JSON.stringify(m.leiste)}`);
      await context.close();
    }
  },
};
