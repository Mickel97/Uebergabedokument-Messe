// CI-Redesign Phase B: Protokoll-Kopf, Abschnitts-Leiste mit Blatt, Menü, Fussleiste, Gewerk und Status-Wahl, graue Arbeitsfläche.
// Gemessen wird am gerenderten Dokument (Handy mit Touch), nicht am Quelltext. Alle Daten sind erfunden.
const assert = require('node:assert/strict');
const { blatt: mangelBlatt, klickeNeuerMangel, neuerMangel, schildWeg, uebernehmen } = require('../lib/maengel.cjs');

const ABSCHNITTE = [
  ['01', 'standdaten', 'Standdaten'],
  ['02', 'kontakte', 'Kontakte'],
  ['03', 'checkliste', 'Checkliste nach Gewerken'],
  ['04', 'schluessel', 'Schlüssel'],
  ['05', 'unterlagen', 'Einweisung und übergebene Unterlagen'],
  ['06', 'maengel', 'Mängelliste'],
  ['07', 'nachbestellungen', 'Nachbestellungen'],
  ['08', 'abnahme', 'Abnahmeentscheid'],
  ['09', 'unterschriften', 'Unterschriften'],
];
const FUSS = ['zum-pdf', 'fuss-mangel', 'fuss-abschliessen'];
const WEISS = 'rgb(231, 230, 230)';
const LILA = 'rgb(80, 54, 137)';
const SCHWARZ = 'rgb(16, 16, 17)';

const stil = (page, sel, eig) => page.locator(sel).first().evaluate((e, p) => getComputedStyle(e)[p], eig);
const box = (page, sel) => page.locator(sel).first().boundingBox();

async function neueSeite(browser, { breite = 390, hoehe = 844, touch = true } = {}) {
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
    const jetzt = new Date(2026, 11, 17, 9, 30);
    let p = o.leer ? fx.leeresProtokoll(jetzt) : fx.beispielProtokoll(jetzt);
    Object.assign(p.fields, o.felder || {});
    if (o.id) p.id = o.id; // gleiche Fixture-IDs würden sich sonst im selben Browser überschreiben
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

async function oeffne(page, baseUrl, id) {
  await page.goto(`${baseUrl}#protokoll/${id}`);
  await page.locator('.protokoll-kopf').waitFor();
  await page.locator('#standdaten').waitFor();
}

const warte = (page, fn, arg) => page.waitForFunction(fn, arg);
const zuAbschnitt = (page, id) => page.evaluate((i) => document.querySelector(`section#${i}`).scrollIntoView(), id);
const imMenue = async (page, name) => {
  if (await page.locator('.p-menue-liste').isHidden()) await page.locator('.p-menue').click();
  await page.locator('.p-menue-liste').getByRole('button', { name, exact: true }).click();
};
// Zählt, wie oft die Nummer der Leiste wechselt, wenn man in 2-px-Schritten über die Grenze eines Abschnitts hin und her scrollt
const grenzWechsel = async (page, sid) => {
  const werte = await page.evaluate(async (s) => {
    const nr = document.querySelector('.p-nr');
    const y0 = window.scrollY + document.querySelector(`section#${s}`).getBoundingClientRect().top;
    const linieY = y0 - (document.querySelector('.p-chrome').getBoundingClientRect().bottom + 24);
    const frame = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    const w = [];
    for (let y = linieY - 60; y <= linieY + 60; y += 2) { window.scrollTo(0, y); await frame(); w.push(nr.textContent); }
    for (let y = linieY + 60; y >= linieY - 60; y -= 2) { window.scrollTo(0, y); await frame(); w.push(nr.textContent); }
    return w;
  }, sid);
  return { wechsel: werte.filter((x, i) => i && x !== werte[i - 1]).length, werte };
};
const sichtbareFussKnoepfe = (page) => page.evaluate((ids) => ids.filter((i) => !document.getElementById(i).hidden), FUSS);

module.exports = {
  name: 'redesign-b',
  async run({ browser, baseUrl }) {
    // ==== (a) Protokoll-Kopf
    let { context, page } = await neueSeite(browser);
    // ohne Unterschriften, sonst fragt jede Änderung nach (Spec 2.2 Nr. 5)
    const id = await legeAn(page, baseUrl, { leer: true, felder: { messe: 'Probemesse 2027', standnr: 'C 117', k_firma: 'Muster AG' } });
    await oeffne(page, baseUrl, id);
    assert.equal(await page.locator('.kopf').isVisible(), false, 'Kopf der Hülle steht im Protokoll');
    assert.equal(await stil(page, '.protokoll-kopf', 'backgroundColor'), SCHWARZ);
    await page.evaluate(() => window.scrollTo(0, 1500));
    await page.waitForTimeout(100);
    let k = await box(page, '.protokoll-kopf');
    assert.equal(Math.round(k.y), 0, 'Protokoll-Kopf klebt nicht oben');
    assert.equal(Math.round(k.height), 64);
    assert.equal(Math.round(k.x), 0);
    assert.equal(Math.round(k.width), 390);
    const pfeil = page.locator('.protokoll-kopf a.zurueck');
    assert.equal(await pfeil.getAttribute('href'), '#protokolle');
    assert.equal(await pfeil.getAttribute('aria-label'), 'Zu «Meine Protokolle»');
    const pb = await pfeil.boundingBox();
    assert.deepEqual([Math.round(pb.width), Math.round(pb.height)], [44, 44]);
    assert.equal((await page.locator('.p-titel').textContent()).trim(), 'Probemesse 2027');
    assert.equal((await page.locator('.p-stand').textContent()).trim(), 'Stand C 117, Muster AG');
    assert.equal((await page.locator('.protokoll-kopf .status-marke').textContent()).trim(), 'Entwurf');
    assert.equal(await stil(page, '.protokoll-kopf .status-marke', 'borderTopColor'), WEISS);
    assert.equal(await stil(page, '.protokoll-kopf .status-marke', 'color'), WEISS);
    assert.equal(await page.locator('h1:visible').count(), 1, 'genau eine sichtbare Überschrift erster Ebene (die des Inhalts)');
    // Titel folgt der Eingabe sofort, auch Stand und Kunde
    await page.getByLabel('Messe / Veranstaltung').fill('Neue Messe');
    await page.getByLabel('Standnummer').fill('D 5');
    await warte(page, () => document.querySelector('.p-titel').textContent === 'Neue Messe' && document.querySelector('.p-stand').textContent === 'Stand D 5, Muster AG');
    // Lange Namen: einzeilig mit Auslassungspunkten, die Höhe bleibt
    await page.getByLabel('Messe / Veranstaltung').fill('Internationale Fachmesse für Eventtechnik, Messebau und Ausstattung 2027 Bern');
    await warte(page, () => document.querySelector('.p-titel').textContent.startsWith('Internationale'));
    const lang = await page.evaluate(() => {
      const t = document.querySelector('.p-titel');
      return { ueberlauf: t.scrollWidth > t.clientWidth, hoehe: t.getBoundingClientRect().height, kopf: document.querySelector('.protokoll-kopf').getBoundingClientRect().height, breit: document.documentElement.scrollWidth <= innerWidth };
    });
    assert.equal(lang.ueberlauf, true, 'langer Titel wird nicht gekürzt');
    assert.ok(lang.hoehe < 24, 'Titel bricht um');
    assert.equal(Math.round(lang.kopf), 64);
    assert.equal(lang.breit, true);
    // Formular leeren: Titel «Ohne Angaben»
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Formular leeren' }).click();
    await warte(page, () => document.querySelector('.p-titel').textContent === 'Ohne Angaben');
    assert.equal(await page.locator('.p-stand').isVisible(), false, 'zweite Zeile ohne Angaben');
    // Breite 820 und 320
    await page.setViewportSize({ width: 820, height: 1180 });
    k = await box(page, '.protokoll-kopf');
    assert.deepEqual([Math.round(k.x), Math.round(k.width)], [0, 820]);
    await page.setViewportSize({ width: 320, height: 700 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'waagrechtes Scrollen bei 320 px');
    assert.equal(await stil(page, '.protokoll-kopf .status-marke', 'display'), 'none', 'Marke unter 360 px');
    assert.ok((await box(page, '.p-kopf-text')).width >= 80, 'Titel unter 80 px');
    await context.close();

    // Fehlerseite (unbekannte ID): der Kopf der Hülle bleibt, es gibt keinen Protokoll-Kopf
    ({ context, page } = await neueSeite(browser));
    await page.goto(`${baseUrl}#protokoll/gibtsnicht`);
    await page.getByText('Dieses Protokoll wurde nicht gefunden.').waitFor();
    assert.equal(await page.locator('.kopf').isVisible(), true, 'Fehlerseite ohne Kopf der Hülle');
    assert.equal(await page.locator('.protokoll-kopf').count(), 0);
    await context.close();

    // Abgeschlossenes Protokoll: Marke «Abgeschlossen»
    ({ context, page } = await neueSeite(browser));
    const zuId = await legeAn(page, baseUrl, { abgeschlossen: true });
    await oeffne(page, baseUrl, zuId);
    assert.equal((await page.locator('.protokoll-kopf .status-marke').textContent()).trim(), 'Abgeschlossen');
    await context.close();

    // ==== (b) Abschnitts-Leiste und Blatt
    ({ context, page } = await neueSeite(browser));
    const id2 = await legeAn(page, baseUrl);
    await oeffne(page, baseUrl, id2);
    const leiste = async () => page.evaluate(() => ({
      nr: document.querySelector('.p-nr').textContent,
      titel: document.querySelector('.p-abschnitt-titel').textContent,
      text: document.querySelector('.p-position').textContent,
      aktiv: [...document.querySelectorAll('.p-balken span')].map((s) => s.classList.contains('aktiv')),
      chrome: document.querySelector('.p-chrome').offsetHeight,
    }));
    let l = await leiste();
    assert.deepEqual([l.nr, l.titel, l.text], ['01', 'Standdaten', 'Abschnitt 1 von 9']);
    assert.equal(l.aktiv.length, 9);
    assert.deepEqual(l.aktiv, [true, false, false, false, false, false, false, false, false]);
    assert.equal(await page.locator('.p-balken').getAttribute('aria-hidden'), 'true');
    assert.equal(await page.locator('nav.abschnitts-leiste').getAttribute('aria-label'), 'Abschnitte');
    assert.equal(await stil(page, '.p-balken span.aktiv', 'backgroundColor'), LILA);
    assert.equal(await stil(page, '.p-balken span:not(.aktiv)', 'backgroundColor'), 'rgb(188, 187, 187)');
    assert.equal(await stil(page, '.p-nr', 'color'), LILA);
    const hoehen = new Set();
    for (const [i, [nr, sid, titel]] of ABSCHNITTE.entries()) {
      assert.equal((await page.locator(`section#${sid} > h2`).textContent()).trim(), `${nr}${titel}`, `Überschrift von ${sid}`);
      await zuAbschnitt(page, sid);
      await warte(page, (n) => document.querySelector('.p-nr').textContent === n, nr);
      l = await leiste();
      assert.deepEqual([l.nr, l.titel, l.text], [nr, titel, `Abschnitt ${i + 1} von 9`], sid);
      assert.deepEqual(l.aktiv, ABSCHNITTE.map((_, j) => j === i), sid);
      hoehen.add(l.chrome);
      const erwartet = sid === 'maengel' ? ['fuss-mangel'] : sid === 'unterschriften' ? ['fuss-abschliessen'] : ['zum-pdf'];
      assert.deepEqual(await sichtbareFussKnoepfe(page), erwartet, `Fussleiste in ${sid}`);
      // Die Überschrift liegt vollständig unter den klebenden Leisten
      const oben = await page.evaluate((s) => ({ h2: document.querySelector(`section#${s} > h2`).getBoundingClientRect().top, chrome: document.querySelector('.p-chrome').getBoundingClientRect().bottom }), sid);
      assert.ok(oben.h2 >= oben.chrome, `${sid}: Überschrift unter der Leiste versteckt`);
    }
    assert.equal(hoehen.size, 1, `Höhe der Leiste wechselt mit dem Titel: ${[...hoehen]}`);
    // Seitenende: 09 und «Protokoll abschliessen»
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await warte(page, () => document.querySelector('.p-nr').textContent === '09');
    assert.deepEqual(await sichtbareFussKnoepfe(page), ['fuss-abschliessen']);
    // An den Grenzen zwischen zwei Abschnitten wechselt die Nummer je Richtung genau einmal (kein Flackern)
    for (const sid of ['unterlagen', 'maengel']) {
      const werte = await page.evaluate(async (s) => {
        const nr = document.querySelector('.p-nr');
        const y0 = window.scrollY + document.querySelector(`section#${s}`).getBoundingClientRect().top;
        const linieY = y0 - (document.querySelector('.p-chrome').getBoundingClientRect().bottom + 24);
        const frame = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
        const w = [];
        for (let y = linieY - 60; y <= linieY + 60; y += 2) { window.scrollTo(0, y); await frame(); w.push(nr.textContent); }
        for (let y = linieY + 60; y >= linieY - 60; y -= 2) { window.scrollTo(0, y); await frame(); w.push(nr.textContent); }
        return w;
      }, sid);
      const wechsel = werte.filter((x, i) => i && x !== werte[i - 1]).length;
      assert.equal(wechsel, 2, `${sid}: Nummer wechselt ${wechsel} Mal statt 2 Mal: ${werte.join(' ')}`);
    }
    // Blatt «Alle Abschnitte anzeigen»
    await page.evaluate(() => window.scrollTo(0, 0));
    const listeKnopf = page.getByRole('button', { name: 'Alle Abschnitte anzeigen' });
    const lb = await listeKnopf.boundingBox();
    assert.deepEqual([Math.round(lb.width), Math.round(lb.height)], [44, 44]);
    await listeKnopf.click();
    const blatt = page.locator('dialog.abschnitts-blatt');
    await blatt.waitFor();
    assert.equal(await blatt.getAttribute('aria-label'), 'Abschnitte');
    assert.equal(await blatt.locator('.p-blatt-eintrag').count(), 9);
    assert.equal(await blatt.locator('.p-blatt-eintrag[aria-current="true"]').count(), 1);
    assert.match(await blatt.locator('.p-blatt-eintrag[aria-current="true"]').textContent(), /01\s*Standdaten/);
    let bb = await blatt.boundingBox();
    assert.equal(Math.round(bb.y + bb.height), 844, 'Blatt nicht unten verankert');
    assert.equal(Math.round(bb.width), 390);
    // «Abbrechen» und Esc schliessen ohne Sprung
    const y0 = await page.evaluate(() => scrollY);
    await blatt.getByRole('button', { name: 'Abbrechen' }).click();
    assert.equal(await blatt.count() && await blatt.isVisible(), false);
    assert.equal(await page.evaluate(() => scrollY), y0);
    await listeKnopf.click();
    await blatt.waitFor();
    await page.keyboard.press('Escape');
    await warte(page, () => !document.querySelector('dialog.abschnitts-blatt').open);
    assert.equal(await page.evaluate(() => scrollY), y0);
    // Sprung zu einem zugeklappten Abschnitt: er klappt auf, die Überschrift liegt unter der Leiste, Leiste und Aktion stimmen
    await page.locator('section#unterlagen > h2').click();
    assert.equal(await page.locator('section#unterlagen > h2').getAttribute('aria-expanded'), 'false');
    await listeKnopf.click();
    await blatt.getByRole('button', { name: /05\s*Einweisung und übergebene Unterlagen/ }).click();
    assert.equal(await blatt.isVisible(), false, 'Blatt bleibt offen');
    await warte(page, () => document.querySelector('.p-nr').textContent === '05');
    assert.equal(await page.locator('section#unterlagen > h2').getAttribute('aria-expanded'), 'true');
    assert.equal(await page.evaluate(() => document.querySelector('section#unterlagen').classList.contains('collapsed')), false);
    const sprung = await page.evaluate(() => ({ h2: document.querySelector('section#unterlagen > h2').getBoundingClientRect().top, chrome: document.querySelector('.p-chrome').getBoundingClientRect().bottom, fokus: document.activeElement === document.querySelector('section#unterlagen > h2') }));
    assert.ok(sprung.h2 >= sprung.chrome, 'Überschrift nach dem Sprung unter der Leiste');
    assert.equal(sprung.fokus, true, 'Fokus nicht auf der Überschrift');
    assert.deepEqual(await sichtbareFussKnoepfe(page), ['zum-pdf']);
    // Bis zum Ende scrollen (auch auf hohem Bildschirm und mit allem zugeklappt) zeigt 09
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await warte(page, () => document.querySelector('.p-nr').textContent === '09');
    await imMenue(page, 'Alles zuklappen');
    await page.evaluate(() => window.scrollTo(0, 0));
    await listeKnopf.click();
    await blatt.getByRole('button', { name: /06\s*Mängelliste/ }).click();
    await warte(page, () => document.querySelector('.p-nr').textContent === '06');
    await page.waitForTimeout(250);
    assert.equal((await leiste()).nr, '06', 'Sprung auf kurzer Seite springt zurück');
    assert.deepEqual(await sichtbareFussKnoepfe(page), ['fuss-mangel']);
    await listeKnopf.click();
    await blatt.getByRole('button', { name: /09\s*Unterschriften/ }).click();
    await page.waitForTimeout(250);
    assert.equal((await leiste()).nr, '09');
    assert.deepEqual(await sichtbareFussKnoepfe(page), ['fuss-abschliessen']);
    await context.close();

    // ==== (c) Fussleiste
    for (const [breite, hoehe] of [[390, 844], [820, 1180]]) {
      ({ context, page } = await neueSeite(browser, { breite, hoehe }));
      const idc = await legeAn(page, baseUrl);
      await oeffne(page, baseUrl, idc);
      const unten = async () => { const b = await box(page, '.fussleiste'); return Math.round(b.y + b.height); };
      assert.equal(await unten(), hoehe, `Fussleiste nicht unten bei Bildlauf 0 (${breite})`);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2));
      await page.waitForTimeout(100);
      assert.equal(await unten(), hoehe, 'Fussleiste in der Mitte');
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(100);
      assert.equal(await unten(), hoehe, 'Fussleiste am Ende');
      await imMenue(page, 'Alles zuklappen'); // kurze Seite: die Leiste steht trotzdem unten
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(100);
      assert.equal(await unten(), hoehe, `Fussleiste auf kurzer Seite (${breite})`);
      assert.equal(await page.locator('.fussleiste #speicherstatus').count(), 1, 'Speicherstatus nicht in der Fussleiste');
      await context.close();
    }

    ({ context, page } = await neueSeite(browser));
    const idd = await legeAn(page, baseUrl, { leer: true, felder: { messe: 'Probemesse 2027' } });
    await oeffne(page, baseUrl, idd);
    await page.getByLabel('Standnummer').fill('C 117');
    await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
    // 01: nur «Zum PDF», springt zu «PDF und Versand» und fokussiert #pdf-erstellen
    assert.deepEqual(await sichtbareFussKnoepfe(page), ['zum-pdf']);
    await page.locator('#zum-pdf').click();
    await warte(page, () => document.activeElement?.id === 'pdf-erstellen');
    const pdfOben = await page.evaluate(() => ({ v: document.querySelector('#versand').getBoundingClientRect().top, c: document.querySelector('.p-chrome').getBoundingClientRect().bottom }));
    assert.ok(pdfOben.v >= pdfOben.c - 1, 'Block «PDF und Versand» liegt unter der Leiste');
    // 06: «+ Mangel erfassen» öffnet das Blatt, erst «Mangel übernehmen» legt einen Mangel an (Fussleiste und Knopf im Inhalt tun dasselbe)
    await zuAbschnitt(page, 'maengel');
    await warte(page, () => !document.getElementById('fuss-mangel').hidden);
    assert.deepEqual(await sichtbareFussKnoepfe(page), ['fuss-mangel']);
    assert.equal((await page.locator('#fuss-mangel').textContent()).trim(), '+ Mangel erfassen');
    assert.equal(await page.locator('#maengelliste .mangel').count(), 0);
    await klickeNeuerMangel(page, 'fuss');
    await mangelBlatt(page).waitFor();
    assert.equal(await page.locator('#maengelliste .mangel').count(), 0, 'Mangel entsteht schon beim Öffnen des Blatts');
    await uebernehmen(page);
    assert.equal(await page.locator('#maengelliste .mangel').count(), 1);
    await warte(page, () => document.activeElement?.classList.contains('m-bearbeiten'));
    await neuerMangel(page);
    assert.equal(await page.locator('#maengelliste .mangel').count(), 2);
    // Zugeklappter Abschnitt 06: der neue Mangel erscheint trotzdem sichtbar
    await page.locator('section#maengel > h2').click();
    assert.equal(await page.evaluate(() => document.querySelector('section#maengel').classList.contains('collapsed')), true);
    await page.evaluate(() => document.getElementById('fuss-mangel').click()); // nach dem Zuklappen wechselt der aktuelle Abschnitt, der Knopf kann weg sein
    await mangelBlatt(page).waitFor();
    await uebernehmen(page);
    assert.equal(await page.locator('#maengelliste .mangel').count(), 3);
    assert.equal(await page.locator('#maengelliste .mangel').last().isVisible(), true, 'neuer Mangel unsichtbar im zugeklappten Abschnitt');
    // Nach «Formular leeren» arbeitet der Knopf mit der neuen Liste
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Formular leeren' }).click();
    await warte(page, () => document.querySelector('.p-titel').textContent === 'Ohne Angaben');
    await zuAbschnitt(page, 'maengel');
    await warte(page, () => !document.getElementById('fuss-mangel').hidden);
    await klickeNeuerMangel(page, 'fuss');
    await uebernehmen(page);
    assert.equal(await page.locator('#maengelliste .mangel').count(), 1);
    assert.equal(await page.locator('#maengelliste .mangel').first().isVisible(), true);
    // 09: «Protokoll abschliessen» öffnet die Rückfrage, abgelehnt bleibt es ein Entwurf
    await zuAbschnitt(page, 'unterschriften');
    await warte(page, () => !document.getElementById('fuss-abschliessen').hidden);
    assert.deepEqual(await sichtbareFussKnoepfe(page), ['fuss-abschliessen']);
    let frage = '';
    page.once('dialog', (d) => { frage = d.message(); d.dismiss(); });
    await page.locator('#fuss-abschliessen').click();
    await warte(page, () => !document.getElementById('fuss-abschliessen').disabled);
    assert.match(frage, /Nach dem Abschliessen lässt sich das Protokoll nicht mehr ändern/);
    assert.equal((await page.locator('.protokoll-kopf .status-marke').textContent()).trim(), 'Entwurf');
    assert.equal(await page.locator('#fuss-abschliessen').isEnabled(), true, 'Knopf bleibt gesperrt');
    // Speichern hängt: die Meldung steht im Block «PDF und Versand» und wird in den Blick geholt, der Knopf ist wieder bedienbar
    await page.evaluate(() => { window.__uebergabeTest.speichereHaengt = true; });
    await page.getByLabel('Name in Blockschrift').first().fill('x').catch(() => {});
    page.once('dialog', (d) => d.dismiss());
    await page.locator('#fuss-abschliessen').click();
    await page.locator('#pdf-fehler', { hasText: 'Der Entwurf liess sich vor dem Abschliessen nicht speichern' }).waitFor({ timeout: 8000 });
    const fehlerLage = await page.evaluate(() => ({ f: document.querySelector('#pdf-fehler').getBoundingClientRect(), c: document.querySelector('.p-chrome').getBoundingClientRect().bottom, u: document.querySelector('.fussleiste').getBoundingClientRect().top }));
    assert.ok(fehlerLage.f.top >= fehlerLage.c - 1 && fehlerLage.f.bottom <= fehlerLage.u + 1, `Meldung ausserhalb des Blicks: ${JSON.stringify(fehlerLage)}`);
    assert.equal(await page.locator('#fuss-abschliessen').isEnabled(), true, 'Knopf nach Fehler gesperrt');
    assert.equal((await page.locator('.protokoll-kopf .status-marke').textContent()).trim(), 'Entwurf');
    await context.close();

    // Abgeschlossen und nur lesbar: überall nur «Zum PDF», kein «Jetzt speichern» im Menü
    ({ context, page } = await neueSeite(browser));
    const zuId2 = await legeAn(page, baseUrl, { abgeschlossen: true });
    await oeffne(page, baseUrl, zuId2);
    for (const [, sid] of ABSCHNITTE) {
      await zuAbschnitt(page, sid);
      await page.waitForTimeout(80);
      assert.deepEqual(await sichtbareFussKnoepfe(page), ['zum-pdf'], `abgeschlossen: Fussleiste in ${sid}`);
    }
    await page.locator('.p-menue').click();
    assert.equal(await page.locator('#jetzt-speichern').count(), 0);
    assert.equal(await page.locator('.p-menue-liste').getByRole('button', { name: 'Alles zuklappen' }).isVisible(), true);
    await page.keyboard.press('Escape');
    const idl = await legeAn(page, baseUrl, { id: 'nur-lesen-1' });
    await oeffne(page, baseUrl, idl);
    const zweit = await context.newPage();
    zweit.setDefaultTimeout(15000);
    await zweit.goto(`${baseUrl}#protokoll/${idl}`);
    await zweit.locator('.protokoll-kopf').waitFor();
    await zweit.getByText('Dieses Protokoll ist in einem anderen Fenster geöffnet.').waitFor();
    for (const [, sid] of ABSCHNITTE) {
      await zweit.evaluate((i) => document.querySelector(`section#${i}`).scrollIntoView(), sid);
      await zweit.waitForTimeout(80);
      assert.deepEqual(await sichtbareFussKnoepfe(zweit), ['zum-pdf'], `nur lesbar: Fussleiste in ${sid}`);
    }
    await zweit.locator('.p-menue').click();
    assert.equal(await zweit.locator('#jetzt-speichern').count(), 0, 'nur lesbar: Jetzt speichern im Menü');
    await context.close();

    // Lange Hinweise und schmale Breiten: Fussleiste höchstens 120 px, nichts ragt über den Rand, Speicherfehler im Blick
    for (const breite of [390, 320]) {
      ({ context, page } = await neueSeite(browser, { breite, hoehe: 700 }));
      const idh = await legeAn(page, baseUrl, { leer: true, felder: { messe: 'Probemesse 2027' } });
      await page.evaluate((i) => sessionStorage.setItem('uebergabe.hinweis', `duplikat-kunde:${i}`), idh);
      await oeffne(page, baseUrl, idh);
      await page.locator('#speicherstatus', { hasText: 'Kopie für einen anderen Kunden erstellt' }).waitFor();
      const m = await page.evaluate(() => {
        const f = document.querySelector('.fussleiste').getBoundingClientRect();
        const rechts = [...document.querySelectorAll('.fussleiste *, .protokoll-kopf *')].filter((e) => e.offsetParent !== null || e.closest('.protokoll-kopf')).map((e) => e.getBoundingClientRect().right);
        return { hoehe: f.height, rechts: Math.max(...rechts), breit: innerWidth };
      });
      assert.ok(m.hoehe <= (breite < 360 ? 150 : 130), `Fussleiste ${m.hoehe} px hoch (${breite})`);
      assert.ok(m.rechts <= m.breit + 0.5, `Inhalt ragt über den Rand (${breite}): ${m.rechts}`);
      await page.evaluate(() => { window.__uebergabeTest.speichereFehler = true; });
      await page.getByLabel('Standnummer').fill('C 117');
      await page.locator('#speicherfehler').waitFor({ state: 'visible' });
      const lage = await page.evaluate(() => { const e = document.querySelector('#speicherfehler').getBoundingClientRect(); return { oben: e.top, unten: e.bottom, chrome: document.querySelector('.p-chrome').getBoundingClientRect().bottom, fenster: innerHeight }; });
      assert.ok(lage.oben >= lage.chrome && lage.unten <= lage.fenster + 0.5, `Speicherfehler nicht im Blick: ${JSON.stringify(lage)}`);
      assert.equal(await page.locator('.fussleiste #speicherfehler').count(), 1);
      await context.close();
    }
    await context.close();

    // ==== (d) Menü des Protokolls
    ({ context, page } = await neueSeite(browser));
    const idm = await legeAn(page, baseUrl, { leer: true, felder: { messe: 'Probemesse 2027' } });
    await oeffne(page, baseUrl, idm);
    const menueKnopf = page.locator('.p-menue');
    const mk = await menueKnopf.boundingBox();
    assert.deepEqual([Math.round(mk.width), Math.round(mk.height)], [44, 44]);
    assert.equal(await menueKnopf.getAttribute('aria-label'), 'Menü');
    assert.equal(await menueKnopf.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.locator('.p-menue-liste').isHidden(), true);
    // Direkt unter dem Kopf: bei Bildlauf 0, nach Bildlauf, mit Update-Banner darüber und im Querformat
    const unterKopf = () => page.evaluate(() => ({ menue: document.querySelector('.p-menue-liste').getBoundingClientRect().top, kopf: document.querySelector('.protokoll-kopf').getBoundingClientRect().bottom }));
    await menueKnopf.click();
    assert.equal(await menueKnopf.getAttribute('aria-expanded'), 'true');
    let u = await unterKopf();
    assert.ok(Math.abs(u.menue - u.kopf) < 1, `Menü nicht unter dem Kopf: ${JSON.stringify(u)}`);
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Jetzt speichern', 'Fokus geht nicht ins Menü');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.p-menue-liste').isHidden(), true);
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('p-menue')), true, 'Fokus kehrt nicht zum Menü-Knopf zurück');
    await page.evaluate(() => window.scrollTo(0, 1500));
    await menueKnopf.click();
    u = await unterKopf();
    assert.ok(Math.abs(u.menue - 64) < 1 && Math.abs(u.kopf - 64) < 1, `nach Bildlauf: ${JSON.stringify(u)}`);
    await menueKnopf.click();
    await page.evaluate(() => { document.querySelector('#updateHinweis').hidden = false; window.scrollTo(0, 0); });
    await menueKnopf.click();
    u = await unterKopf();
    assert.ok(Math.abs(u.menue - u.kopf) < 1 && u.kopf > 64, `mit Update-Banner: ${JSON.stringify(u)}`);
    await menueKnopf.click();
    await page.evaluate(() => { document.querySelector('#updateHinweis').hidden = true; });
    await page.setViewportSize({ width: 844, height: 390 });
    await menueKnopf.click();
    u = await unterKopf();
    assert.ok(Math.abs(u.menue - u.kopf) < 1, `Querformat: ${JSON.stringify(u)}`);
    await menueKnopf.click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.scrollTo(0, 0));
    // Inhalt: Aktionen des Protokolls, vier Ansichten in einem nav «Hauptmenü», Version (ohne doppelte id)
    await menueKnopf.click();
    const liste = page.locator('.p-menue-liste');
    for (const name of ['Jetzt speichern', 'Alles zuklappen', 'Startseite', 'Meine Protokolle', 'Neues Protokoll', 'Leere Druckvorlage']) assert.equal(await liste.getByRole('button', { name, exact: true }).isVisible(), true, `Menüeintrag ${name}`);
    assert.equal(await liste.locator('nav[aria-label="Hauptmenü"] button').count(), 4);
    assert.match(await liste.locator('.info').textContent(), /^Version 5-[0-9a-f]{8}$/);
    assert.equal(await page.locator('#version').count(), 1, 'Version doppelt im Dokument');
    await page.keyboard.press('Escape');
    // Tipp ins Leere schliesst das Menü, der Tipp löst darunter nichts aus
    await page.evaluate(() => {
      window.__probe = 0;
      const b = document.createElement('button');
      b.id = 'probe-unten';
      b.style.cssText = 'position:fixed; left:120px; top:700px; width:150px; height:80px; z-index:1';
      b.addEventListener('click', () => { window.__probe++; });
      document.body.append(b);
    });
    await menueKnopf.click();
    await page.touchscreen.tap(190, 740);
    await warte(page, () => document.querySelector('.p-menue-liste').hidden);
    assert.equal(await page.evaluate(() => window.__probe), 0, 'der Tipp ins Leere hat darunter etwas ausgelöst');
    await page.evaluate(() => document.querySelector('#probe-unten').remove());
    // Mit dem Tabulator aus dem Menü hinaus schliesst es
    await menueKnopf.click();
    for (let n = 0; n < 8 && (await page.locator('.p-menue-liste').isVisible()); n++) await page.keyboard.press('Tab');
    assert.equal(await page.locator('.p-menue-liste').isHidden(), true, 'Menü bleibt nach dem Tabulator offen');
    // Aktionen schliessen das Menü
    await imMenue(page, 'Alles zuklappen');
    assert.equal(await page.locator('.p-menue-liste').isHidden(), true);
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('.p-inhalt section > h2')].every((h) => h.getAttribute('aria-expanded') === 'false')), true);
    await menueKnopf.click();
    assert.equal(await liste.getByRole('button', { name: 'Alles aufklappen', exact: true }).isVisible(), true);
    await liste.getByRole('button', { name: 'Alles aufklappen', exact: true }).click();
    await page.getByLabel('Standnummer').fill('C 117');
    await imMenue(page, 'Jetzt speichern');
    assert.equal(await page.locator('.p-menue-liste').isHidden(), true);
    await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
    // Eine Ansicht der Hülle: Der Kopf der Hülle kommt zurück
    await imMenue(page, 'Meine Protokolle');
    await warte(page, () => location.hash === '#protokolle');
    await page.locator('.liste-seite').waitFor();
    assert.equal(await page.locator('.kopf').isVisible(), true);
    assert.equal(await page.locator('.protokoll-kopf').count(), 0);
    await context.close();

    // ==== (e) Sichere Ränder (iPhone mit Notch, hoch und quer)
    ({ context, page } = await neueSeite(browser));
    const ide = await legeAn(page, baseUrl);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34, left: 0, right: 0 } });
    await oeffne(page, baseUrl, ide);
    await page.waitForTimeout(150);
    let m = await page.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      return { kopfH: r('.protokoll-kopf').height, pfeilOben: r('.zurueck').top, fussUnten: r('.fussleiste').bottom, knopfUnten: r('#zum-pdf').bottom, fenster: innerHeight };
    });
    assert.equal(Math.round(m.kopfH), 64 + 47, 'Kopf wächst um den oberen Rand');
    assert.ok(m.pfeilOben >= 47, 'Pfeil unter dem oberen Rand');
    assert.equal(Math.round(m.fussUnten), m.fenster);
    assert.ok(m.knopfUnten <= m.fenster - 34, `Knopf im Home-Indikator: ${m.knopfUnten}`);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 21, left: 47, right: 47 } });
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(150);
    m = await page.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      return { pfeilLinks: r('.zurueck').left, menueRechts: r('.p-menue').right, aktionRechts: r('#zum-pdf').right, kartenLinks: r('section#standdaten').left, kartenRechts: r('section#standdaten').right, breite: innerWidth };
    });
    assert.ok(m.pfeilLinks >= 47 - 0.5, `Pfeil im sicheren Rand links: ${m.pfeilLinks}`);
    assert.ok(m.menueRechts <= m.breite - 47 + 0.5, `Menü im sicheren Rand rechts: ${m.menueRechts}`);
    assert.ok(m.aktionRechts <= m.breite - 47 + 0.5, `Fussleiste im sicheren Rand rechts: ${m.aktionRechts}`);
    assert.ok(m.kartenLinks >= 47 - 0.5 && m.kartenRechts <= m.breite - 47 + 0.5, `Inhalt im sicheren Rand: ${m.kartenLinks} bis ${m.kartenRechts}`);
    await context.close();

    // ==== (f) Tastatur: Auf Android schrumpft das Fenster, dann gibt die Fussleiste den Platz frei
    ({ context, page } = await neueSeite(browser));
    const idf = await legeAn(page, baseUrl, { leer: true, felder: { messe: 'Probemesse 2027' } });
    await oeffne(page, baseUrl, idf);
    const fussSichtbar = async () => { const b = await box(page, '.fussleiste'); return (await page.locator('.fussleiste').isVisible()) && b.y < (await page.evaluate(() => innerHeight)); };
    assert.equal(await fussSichtbar(), true);
    await page.locator('#f-standnr').focus();
    await page.waitForTimeout(80);
    assert.equal(await fussSichtbar(), true, 'ohne verkleinertes Fenster bleibt die Leiste (iOS)');
    await page.setViewportSize({ width: 390, height: 520 });
    await warte(page, () => document.querySelector('.fussleiste').classList.contains('p-tippt'));
    assert.equal(await fussSichtbar(), false, 'Fussleiste blendet sich bei offener Tastatur nicht aus');
    await page.evaluate(() => document.activeElement.blur());
    await warte(page, () => !document.querySelector('.fussleiste').classList.contains('p-tippt'));
    assert.equal(await fussSichtbar(), true);
    // Auswahl, Radio-Feld, Datum und Checkbox blenden nie aus
    for (const sel of ['#f-standtyp', '[name="c_A01"]', '#f-datum', '.chk input']) {
      await page.locator(sel).first().focus();
      await page.waitForTimeout(80);
      assert.equal(await page.locator('.fussleiste').evaluate((e) => e.classList.contains('p-tippt')), false, `${sel} blendet die Fussleiste aus`);
      await page.evaluate(() => document.activeElement.blur());
    }
    // Sichtbarer Speicherfehler bleibt stehen, auch mit Fokus im Textfeld
    await page.evaluate(() => { window.__uebergabeTest.speichereFehler = true; });
    await page.locator('#f-standnr').fill('C 117');
    await page.locator('#speicherfehler').waitFor({ state: 'visible' });
    await page.waitForTimeout(120);
    assert.equal(await page.locator('.fussleiste').evaluate((e) => e.classList.contains('p-tippt')), false, 'Speicherfehler wird mit ausgeblendet');
    await context.close();
    // Mit Maus (kein Touch) nie
    ({ context, page } = await neueSeite(browser, { touch: false }));
    const idg = await legeAn(page, baseUrl, { leer: true });
    await oeffne(page, baseUrl, idg);
    await page.locator('#f-standnr').focus();
    await page.setViewportSize({ width: 390, height: 520 });
    await page.waitForTimeout(150);
    assert.equal(await page.locator('.fussleiste').evaluate((e) => e.classList.contains('p-tippt')), false, 'ohne Touch blendet die Leiste aus');
    await context.close();

    // ==== (g)/(j) Tabulator: Reihenfolge Kopf, Leiste, Inhalt, Fussleiste; Fokus bleibt zwischen den Leisten; Leisten selbst lassen die Seite stehen
    ({ context, page } = await neueSeite(browser));
    const idt = await legeAn(page, baseUrl);
    await oeffne(page, baseUrl, idt);
    const ordnung = await page.evaluate(() => {
      const o = document.querySelector('.p-chrome'); const i = document.querySelector('.p-inhalt'); const fz = document.querySelector('.fussleiste');
      return { obenVorInhalt: Boolean(o.compareDocumentPosition(i) & Node.DOCUMENT_POSITION_FOLLOWING), inhaltVorFuss: Boolean(i.compareDocumentPosition(fz) & Node.DOCUMENT_POSITION_FOLLOWING) };
    });
    assert.deepEqual(ordnung, { obenVorInhalt: true, inhaltVorFuss: true });
    await page.evaluate(() => window.scrollTo(0, 3000));
    await page.waitForTimeout(100);
    await page.locator('.zurueck').focus();
    for (const klasse of ['p-menue', 'p-liste']) {
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate((k) => document.activeElement.classList.contains(k), klasse), true, `Tab: ${klasse}`);
    }
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => Boolean(document.activeElement.closest('.p-inhalt'))), true, 'Tab: danach der Inhalt');
    for (let n = 0; n < 3; n++) await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('zurueck')), true);
    await page.evaluate(() => window.scrollTo(0, 3000));
    await page.waitForTimeout(100);
    const y4 = await page.evaluate(() => scrollY);
    await page.locator('.p-menue').focus();
    await page.locator('.p-liste').focus();
    await page.locator('#zum-pdf').focus();
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => Math.round(scrollY)), Math.round(y4), 'Fokus auf einen Knopf der Leisten verschiebt die Seite');
    for (const sel of ['[data-k="sig_k_ort"]', '#maengelliste .m-bearbeiten', '[data-k="k_mail"]']) {
      assert.ok(await page.locator(sel).count(), `Feld ${sel} fehlt im Test`);
      await page.locator(sel).first().focus();
      await page.waitForTimeout(500);
      const lage = await page.evaluate((s) => { const e = document.querySelector(s).getBoundingClientRect(); return { oben: e.top, unten: e.bottom, chrome: document.querySelector('.p-chrome').getBoundingClientRect().bottom, fuss: document.querySelector('.fussleiste').getBoundingClientRect().top }; }, sel);
      assert.ok(lage.oben >= lage.chrome - 1 && lage.unten <= lage.fuss + 1, `Fokus liegt unter einer Leiste (${sel}): ${JSON.stringify(lage)}`);
    }
    await context.close();

    // ==== (h) Handy quer: nichts klebt, Hochformat mit Tastatur-Höhe klebt weiter
    ({ context, page } = await neueSeite(browser, { breite: 844, hoehe: 390 }));
    const idq = await legeAn(page, baseUrl);
    await oeffne(page, baseUrl, idq);
    assert.equal(await stil(page, '.p-chrome', 'position'), 'relative');
    assert.equal(await stil(page, '.fussleiste', 'position'), 'relative');
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--p-oben-h')), '0px');
    await page.locator('.p-liste').click();
    await page.locator('.p-blatt-eintrag', { hasText: 'Mängelliste' }).click();
    await warte(page, () => document.querySelector('.p-nr').textContent === '06');
    const quer = await page.evaluate(() => document.querySelector('section#maengel').getBoundingClientRect().top);
    assert.ok(quer >= 0 && quer <= 20, `Sprung im Querformat: Abschnitt bei ${quer}`);
    await page.setViewportSize({ width: 390, height: 480 });
    assert.equal(await stil(page, '.p-chrome', 'position'), 'sticky', 'Hochformat mit Tastatur-Höhe klebt nicht');
    assert.equal(await stil(page, '.fussleiste', 'position'), 'sticky');
    await context.close();

    // ==== (i) Aufräumen und Neuzeichnen
    ({ context, page } = await neueSeite(browser));
    const idA = await legeAn(page, baseUrl, { id: 'prot-a', felder: { messe: 'Messe A' } });
    const idB = await legeAn(page, baseUrl, { id: 'prot-b', leer: true, felder: { messe: 'Messe B' } });
    await oeffne(page, baseUrl, idA);
    assert.equal((await page.locator('.p-titel').textContent()).trim(), 'Messe A');
    await page.evaluate(() => window.scrollTo(0, 2000));
    await page.waitForTimeout(100);
    await page.locator('.zurueck').click();
    await page.locator('.liste-seite').waitFor();
    assert.equal(await page.locator('.kopf').isVisible(), true);
    assert.equal(await page.locator('.protokoll-kopf').count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--p-oben-h')), '', 'Höhe auf html bleibt stehen');
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--p-fuss-h')), '');
    await page.goto(`${baseUrl}#protokoll/${idB}`);
    await page.locator('.protokoll-kopf').waitFor();
    await warte(page, () => document.querySelector('.p-titel')?.textContent === 'Messe B');
    assert.equal(await page.locator('.protokoll-kopf').count(), 1);
    assert.equal(await page.locator('#jetzt-speichern').count(), 1, 'Menügruppe doppelt');
    // Wechsel zwischen zwei Protokollen ohne Umweg über die Liste
    await page.goto(`${baseUrl}#protokoll/${idA}`);
    await warte(page, () => document.querySelector('.p-titel')?.textContent === 'Messe A');
    assert.equal(await page.locator('.protokoll-kopf').count(), 1);
    assert.equal(await page.locator('.fussleiste').count(), 1);
    // Abgebrochene Rückfrage zu den Unterschriften (Protokoll A ist unterschrieben): Leiste und Aktion bleiben richtig, Fokus bleibt
    await page.locator('section#unterlagen > h2').click(); // zuklappen
    await zuAbschnitt(page, 'maengel');
    await warte(page, () => document.querySelector('.p-nr').textContent === '06');
    assert.deepEqual(await sichtbareFussKnoepfe(page), ['fuss-mangel']);
    const vorher = await page.locator('#maengelliste .mangel').count();
    page.once('dialog', (d) => d.dismiss());
    await klickeNeuerMangel(page, 'fuss');
    await uebernehmen(page); // die Rückfrage kommt beim Übernehmen, abgelehnt schliesst das neu gezeichnete Formular das Blatt
    assert.equal(await page.locator('#maengelliste .mangel').count(), vorher, 'abgelehnte Änderung wurde übernommen');
    assert.equal((await leiste()).nr, '06', 'Leiste nach abgebrochener Rückfrage');
    assert.deepEqual(await sichtbareFussKnoepfe(page), ['fuss-mangel']);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'fuss-mangel', 'Fokus nach abgebrochener Rückfrage verloren');
    assert.equal(await page.evaluate(() => document.querySelector('section#unterlagen').classList.contains('collapsed')), true, 'Zuklappen ging verloren');
    // Angenommene Rückfrage: Unterschriften sind gelöscht, der Mangel ist da und sichtbar
    page.once('dialog', (d) => d.accept());
    await klickeNeuerMangel(page, 'fuss');
    await uebernehmen(page);
    await warte(page, (n) => document.querySelectorAll('#maengelliste .mangel').length === n + 1, vorher);
    assert.equal(await page.locator('#maengelliste .mangel').last().isVisible(), true);
    assert.equal(await page.locator('#unterschriften-hinweis').isVisible(), true, 'Hinweis zu gelöschten Unterschriften fehlt');
    // Abschliessen über die Fussleiste: ein Kopf, Marke «Abgeschlossen», kein «Jetzt speichern», nur «Zum PDF»
    await zuAbschnitt(page, 'unterschriften');
    await warte(page, () => !document.getElementById('fuss-abschliessen').hidden);
    page.on('dialog', (d) => d.accept());
    await page.locator('#fuss-abschliessen').click();
    await warte(page, () => document.querySelector('.p-chrome .status-marke')?.textContent.trim() === 'Abgeschlossen');
    assert.equal(await page.locator('.protokoll-kopf').count(), 1);
    assert.equal(await page.locator('.fussleiste').count(), 1);
    assert.equal(await page.locator('#jetzt-speichern').count(), 0);
    await page.waitForTimeout(150);
    assert.deepEqual(await sichtbareFussKnoepfe(page), ['zum-pdf']);
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('sperrbox')), true, 'Fokus nach dem Abschliessen verloren');
    await context.close();
    await context.close();

    // ==== (k) Arbeitsfläche: grauer Grund, weisse Karten
    const WEISSKARTE = 'rgb(255, 255, 255)';
    ({ context, page } = await neueSeite(browser));
    const idk = await legeAn(page, baseUrl);
    page.on('dialog', (d) => d.accept()); // das Beispiel ist unterschrieben: jede Änderung fragt nach, hier wird bestätigt
    await oeffne(page, baseUrl, idk);
    assert.equal(await stil(page, 'body', 'backgroundColor'), WEISS);
    assert.equal(await stil(page, '.formular', 'backgroundColor'), 'rgba(0, 0, 0, 0)', 'weisses Blatt um das ganze Formular');
    assert.equal(await stil(page, '.formular', 'boxShadow'), 'none');
    assert.equal(Math.round((await box(page, 'section#standdaten')).x), 10, 'Seitenabstand der Karten');
    for (const sid of ['standdaten', 'kontakte', 'schluessel', 'unterlagen', 'nachbestellungen']) {
      assert.equal(await page.locator(`section#${sid}.mit-karte`).count(), 1, `${sid} ohne Karte`);
      assert.equal(await stil(page, `section#${sid} > .inhalt`, 'backgroundColor'), WEISSKARTE, sid);
      assert.equal(await stil(page, `section#${sid} > .inhalt`, 'paddingLeft'), '15px', sid);
    }
    for (const sid of ['checkliste', 'maengel', 'abnahme', 'unterschriften']) assert.equal(await page.locator(`section#${sid}.mit-karte`).count(), 0, `${sid} hat eine Karte um Karten`);
    assert.equal(await stil(page, 'section#standdaten', 'borderTopWidth'), '0px', 'alter Strich über dem Abschnitt');
    await page.locator('section#checkliste .gewerk .titel').first().click();
    for (const sel of ['section#checkliste .gewerk', '.mangel', '.choice label', '.sigbox', '.versand', '#abnahme .karte']) {
      assert.equal(await stil(page, sel, 'backgroundColor'), WEISSKARTE, `${sel} nicht weiss`);
      assert.equal(await stil(page, sel, 'borderTopWidth').then((w) => Number.parseFloat(w) <= 2), true, `${sel} mit dickem Rand`);
    }
    assert.equal(await stil(page, 'section#checkliste .gewerk', 'borderTopWidth'), '0px', 'Gewerk mit Aussenrahmen');
    assert.equal(await stil(page, '.mangel', 'borderTopWidth'), '0px');
    assert.equal(await stil(page, '.sigbox', 'borderTopWidth'), '0px');
    // Das Auswahlfeld der Abnahme: gewählte Karte lila umrandet, die anderen auf Papier
    assert.equal(await stil(page, '.choice label.sel', 'borderTopColor'), LILA);
    assert.equal(await stil(page, '.choice label:not(.sel)', 'borderTopColor'), WEISSKARTE);

    // ==== (l) Gewerk-Kopf
    const gA = page.locator('.gewerk[data-code="A"]');
    assert.equal(await gA.locator('h3').evaluate((e) => getComputedStyle(e).backgroundColor), SCHWARZ);
    assert.ok((await gA.locator('h3').boundingBox()).height >= 54, 'Gewerk-Kopf unter 54 px');
    assert.equal(Math.round((await gA.locator('.code').boundingBox()).width), 44);
    assert.equal(await gA.locator('.code').evaluate((e) => getComputedStyle(e).backgroundColor), LILA);
    assert.equal(await gA.locator('.code').evaluate((e) => getComputedStyle(e).fontSize), '20px');
    assert.equal(await gA.locator('.cnt').evaluate((e) => getComputedStyle(e).fontWeight), '700');
    assert.equal(await gA.locator('.cnt').evaluate((e) => getComputedStyle(e).fontSize), '12.8px');
    assert.equal(await gA.locator('.cnt').evaluate((e) => getComputedStyle(e).color), WEISS);

    // ==== (m) «Alle i.O.» und «Alle n.A.»: unter 720 px eine Zeile im geöffneten Gewerk, ab 720 px im Kopf
    const alleKnoepfe = (g) => g.evaluate((e) => [...e.querySelectorAll('button')].filter((b) => /^Alle (i\.O\.|n\.A\.)$/.test(b.textContent.trim())).map((b) => ({ t: b.textContent.trim(), sichtbar: b.offsetParent !== null, inKopf: Boolean(b.closest('h3')), h: b.getBoundingClientRect().height })));
    let alle = await alleKnoepfe(gA);
    assert.equal(alle.length, 4, 'zwei Sätze «Alle»-Knöpfe');
    assert.deepEqual(alle.filter((b) => b.sichtbar).map((b) => [b.t, b.inKopf]), [['Alle i.O.', false], ['Alle n.A.', false]], 'unter 720 px stehen sie in der Zeile unter dem Kopf');
    assert.ok(alle.filter((b) => b.sichtbar).every((b) => b.h >= 44), 'Alle-Knöpfe unter 44 px');
    assert.equal(await gA.getByRole('button', { name: 'Alle i.O.' }).count(), 1, 'Alle i.O. doppelt in der Tab-Reihenfolge');
    await gA.getByRole('button', { name: 'Alle i.O.' }).click();
    assert.equal(await gA.evaluate((e) => e.classList.contains('open')), true, 'Gewerk klappt beim Tipp auf «Alle i.O.» zu');
    await warte(page, () => /^(\d+)\/\1\b/.test(document.querySelector('.gewerk[data-code="A"] .cnt').textContent)); // alle Positionen gesetzt
    // Geschlossenes Gewerk: die Zeile ist weg
    await gA.locator('.titel').click();
    assert.equal((await alleKnoepfe(gA)).filter((b) => b.sichtbar).length, 0, 'Alle-Knöpfe im geschlossenen Gewerk');
    await gA.locator('.titel').click();
    await page.setViewportSize({ width: 800, height: 1000 });
    alle = await alleKnoepfe(gA);
    assert.deepEqual(alle.filter((b) => b.sichtbar).map((b) => [b.t, b.inKopf]), [['Alle i.O.', true], ['Alle n.A.', true]], 'ab 720 px stehen sie im Kopf');
    assert.equal(await gA.locator('h3 .actions button').first().evaluate((e) => getComputedStyle(e).borderTopColor), WEISS, 'Knöpfe auf Dunkel: Rahmen weiss');
    await gA.getByRole('button', { name: 'Alle n.A.' }).click();
    assert.equal(await gA.evaluate((e) => e.classList.contains('open')), true);
    await page.setViewportSize({ width: 390, height: 844 });

    // ==== (n) Position und Status-Wahl
    const item = gA.locator('.item').first();
    let nb = await item.locator('.name').boundingBox();
    let sb = await item.locator('.seg').boundingBox();
    assert.ok(sb.y >= nb.y + nb.height - 1, 'bei 390 px steht die Status-Wahl nicht unter dem Text');
    const labels = await item.locator('.seg label').evaluateAll((ls) => ls.map((l) => { const r = l.getBoundingClientRect(); return { l: r.left, r: r.right, h: r.height }; }));
    assert.equal(labels.length, 3);
    assert.ok(labels.every((x) => x.h >= 44), 'Status-Knopf unter 44 px');
    assert.ok(Math.abs(labels[1].l - labels[0].r - 5) < 0.6 && Math.abs(labels[2].l - labels[1].r - 5) < 0.6, 'Abstand der Status-Knöpfe nicht 5 px');
    assert.ok(Math.abs((labels[0].r - labels[0].l) - (labels[2].r - labels[2].l)) < 1, 'Status-Knöpfe nicht gleich breit');
    assert.equal(await item.locator('.name').evaluate((e) => getComputedStyle(e.parentElement).paddingLeft), '15px');
    await page.setViewportSize({ width: 800, height: 1000 });
    nb = await item.locator('.name').boundingBox();
    sb = await item.locator('.seg').boundingBox();
    assert.ok(sb.x > nb.x + nb.width - 1 && Math.abs(sb.width - 240) < 1, `bei 800 px rechts daneben (240 breit): ${Math.round(sb.width)}`);
    await page.setViewportSize({ width: 390, height: 844 });
    // Zustände nach 5.7 an leeren Positionen: nicht gewählt, i.O., Mangel (Pop-up abbrechen), n.A.
    const farben = (l) => l.evaluate((e) => { const s = getComputedStyle(e); return { bg: s.backgroundColor, rand: s.borderTopColor, text: s.color }; });
    const idn = await legeAn(page, baseUrl, { id: 'farben', leer: true });
    await oeffne(page, baseUrl, idn);
    const gl = page.locator('.gewerk[data-code="A"]');
    await gl.locator('.titel').click();
    const z = gl.locator('.item').first();
    const lab = (n) => z.locator('.seg label').nth(n);
    const f0 = [await farben(lab(0)), await farben(lab(1)), await farben(lab(2))];
    for (const x of f0) {
      assert.deepEqual([x.bg, x.rand, x.text], ['rgba(0, 0, 0, 0)', 'rgba(16, 16, 17, 0.5)', 'rgb(85, 84, 84)'], 'nicht gewählt');
    }
    await lab(0).click();
    assert.deepEqual(Object.values(await farben(lab(0))), [LILA, LILA, WEISS], 'i.O. gewählt');
    await lab(1).click();
    await page.locator('dialog.mangel-dialog').waitFor();
    assert.deepEqual(Object.values(await farben(lab(1))), [SCHWARZ, SCHWARZ, WEISS], 'Mangel gewählt');
    await page.locator('#dlg-abbrechen').click();
    await page.locator('dialog.mangel-dialog').waitFor({ state: 'detached' });
    await page.waitForTimeout(450); // 400 ms lang verschluckt die App einen zweiten Tipp (Doppeltipp)
    // (o) Marke unter der Position: kleine Hauptaktion mit Plus-Symbol
    const marke = z.locator('.mangelmarke button');
    assert.equal(await marke.count(), 1);
    assert.equal(await marke.evaluate((e) => getComputedStyle(e).backgroundColor), LILA);
    assert.ok((await marke.boundingBox()).height >= 44, 'Marke unter 44 px');
    assert.equal(await marke.locator('svg').count(), 1, 'Plus-Symbol fehlt');
    assert.equal((await marke.textContent()).trim(), 'Mangel erfassen');
    await lab(2).click();
    assert.deepEqual(Object.values(await farben(lab(2))), ['rgba(16, 16, 17, 0.1)', SCHWARZ, SCHWARZ], 'n.A. gewählt');
    await context.close();
    await context.close();

    // ==== (p) Seitenende: die Aktion der Fussleiste springt nicht hin und her (die Leiste ändert mit der Aktion ihre Höhe)
    for (const [breite, hoehe] of [[390, 844], [360, 740], [412, 915]]) {
      ({ context, page } = await neueSeite(browser, { breite, hoehe }));
      const idp = await legeAn(page, baseUrl, { leer: true, felder: { messe: 'Probemesse 2027' } });
      await oeffne(page, baseUrl, idp);
      await imMenue(page, 'Alles zuklappen');
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const folge = await page.evaluate(async () => {
        const frame = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
        const w = [];
        for (let n = 0; n < 40; n++) { await frame(); w.push(`${document.querySelector('.p-nr').textContent}|${[...document.querySelectorAll('.fussleiste button')].filter((b) => !b.hidden).map((b) => b.id).join()}`); }
        return w;
      });
      assert.equal(new Set(folge.slice(5)).size, 1, `Aktion am Seitenende flackert (${breite}): ${[...new Set(folge)].join(' / ')}`);
      assert.ok(folge[39].startsWith('09|fuss-abschliessen'), `am Ende nicht 09 (${breite}): ${folge[39]}`);
      await context.close();
    }

    // ==== (q) Schmale Breiten: die Leiste hat in allen Abschnitten dieselbe Höhe, an den Grenzen flackert nichts
    for (const breite of [320, 340, 356]) {
      ({ context, page } = await neueSeite(browser, { breite, hoehe: 640 }));
      const idq2 = await legeAn(page, baseUrl);
      await oeffne(page, baseUrl, idq2);
      const hoehen2 = new Set();
      for (const [, sid] of ABSCHNITTE) {
        await zuAbschnitt(page, sid);
        await page.waitForTimeout(60);
        hoehen2.add(await page.evaluate(() => document.querySelector('.p-chrome').offsetHeight));
      }
      assert.equal(hoehen2.size, 1, `Höhe der Leiste wechselt bei ${breite} px: ${[...hoehen2]}`);
      for (const sid of ['unterlagen', 'maengel']) {
        const g = await grenzWechsel(page, sid);
        assert.equal(g.wechsel, 2, `${breite} px, Grenze ${sid}: ${g.wechsel} Wechsel`);
      }
      await context.close();
    }

    // ==== (r) Hängt das Speichern, öffnet das nächste Protokoll trotzdem (kein leerer Bildschirm ohne Kopf)
    ({ context, page } = await neueSeite(browser));
    const idr1 = await legeAn(page, baseUrl, { id: 'haengt-1', leer: true, felder: { messe: 'Messe Eins' } });
    const idr2 = await legeAn(page, baseUrl, { id: 'haengt-2', leer: true, felder: { messe: 'Messe Zwei' } });
    await oeffne(page, baseUrl, idr1);
    await page.evaluate(() => { window.__uebergabeTest.speichereHaengt = true; });
    await page.getByLabel('Standnummer').fill('C 1');
    await page.locator('.zurueck').click();
    await page.locator('.liste-seite').waitFor();
    await page.goto(`${baseUrl}#protokoll/${idr2}`);
    await page.locator('.protokoll-kopf').waitFor({ timeout: 8000 });
    assert.equal((await page.locator('.p-titel').textContent()).trim(), 'Messe Zwei');
    await context.close();

    // ==== (s) Fokus, Beschriftungen und Masse im Gewerk, Abschnittstitel als Tippziel
    ({ context, page } = await neueSeite(browser));
    const ids = await legeAn(page, baseUrl, { leer: true });
    await oeffne(page, baseUrl, ids);
    assert.ok((await box(page, 'section#standdaten > h2')).height >= 44, 'Abschnittstitel unter 44 px');
    const titelA = page.locator('.gewerk[data-code="A"] h3 .titel');
    await page.keyboard.press('Shift');
    await titelA.focus();
    assert.equal(await titelA.evaluate((e) => getComputedStyle(e).outlineColor), WEISS, 'Fokusring auf Schwarz nicht weiss');
    assert.equal(await titelA.evaluate((e) => getComputedStyle(e).letterSpacing), '0.32px', 'Zeichenabstand des Gewerk-Titels');
    assert.equal(await page.locator('.gewerk[data-code="A"] h3 .chev').evaluate((e) => e.getBoundingClientRect().width > 11 && e.getBoundingClientRect().width < 20), true, 'Pfeil nicht gross genug');
    await context.close();

    // ==== (t) Fokus: ein Feld unter der Fussleiste wird in den Blick geholt, bei Wahlfeldern die Beschriftung
    ({ context, page } = await neueSeite(browser));
    const idt2 = await legeAn(page, baseUrl, { leer: true });
    await oeffne(page, baseUrl, idt2);
    const imBlick = (sel, ref) => page.evaluate(([s, r]) => { const e = document.querySelector(r || s).getBoundingClientRect(); return { oben: e.top, unten: e.bottom, chrome: document.querySelector('.p-chrome').getBoundingClientRect().bottom, fuss: document.querySelector('.fussleiste').getBoundingClientRect().top }; }, [sel, ref]);
    await page.evaluate(() => { const e = document.querySelector('#f-standnr'); window.scrollTo(0, window.scrollY + e.getBoundingClientRect().top - (innerHeight - 30)); });
    await page.locator('#f-standnr').focus({ timeout: 5000 }).catch(() => {});
    await page.evaluate(() => { const e = document.querySelector('#f-standnr'); window.scrollTo(0, window.scrollY + e.getBoundingClientRect().top - (innerHeight - 30)); document.activeElement.blur(); e.focus({ preventScroll: true }); });
    await page.waitForTimeout(700);
    let lage = await imBlick('#f-standnr');
    assert.ok(lage.oben >= lage.chrome - 1 && lage.unten <= lage.fuss + 1, `Feld unter der Fussleiste nicht in den Blick geholt: ${JSON.stringify(lage)}`);
    await page.locator('.gewerk[data-code="A"] .titel').click();
    await page.evaluate(() => {
      const l = document.querySelector('.gewerk[data-code="A"] .seg label');
      window.scrollTo(0, window.scrollY + l.getBoundingClientRect().top - (innerHeight - 25));
      document.querySelector('.gewerk[data-code="A"] .seg input').focus({ preventScroll: true });
    });
    await page.waitForTimeout(700);
    lage = await imBlick(null, '.gewerk[data-code="A"] .seg label');
    assert.ok(lage.oben >= lage.chrome - 1 && lage.unten <= lage.fuss + 1, `Beschriftung des Wahlfelds nicht in den Blick geholt: ${JSON.stringify(lage)}`);
    await context.close();

    // ==== (u) Blatt: Fokus auf dem aktuellen Abschnitt, Masse, aria
    ({ context, page } = await neueSeite(browser));
    const idu = await legeAn(page, baseUrl);
    await oeffne(page, baseUrl, idu);
    assert.equal(await page.locator('.p-menue').getAttribute('aria-controls'), 'p-menue-liste');
    assert.equal(await page.locator('#p-menue-liste').count(), 1);
    assert.equal(await page.locator('.p-liste').getAttribute('aria-haspopup'), 'dialog');
    await zuAbschnitt(page, 'maengel');
    await warte(page, () => document.querySelector('.p-nr').textContent === '06');
    await page.locator('.p-liste').click();
    assert.match(await page.evaluate(() => document.activeElement.textContent), /Mängelliste/, 'Fokus im Blatt nicht auf dem aktuellen Abschnitt');
    const klein2 = await page.locator('dialog.abschnitts-blatt button').evaluateAll((bs) => bs.map((b) => ({ t: b.textContent.trim().slice(0, 14), h: Math.round(b.getBoundingClientRect().height) })).filter((b) => b.h < 44));
    assert.deepEqual(klein2, [], 'Einträge im Blatt unter 44 px');
    await page.locator('.p-blatt-eintrag', { hasText: 'Einweisung' }).click();
    await warte(page, () => document.querySelector('.p-nr').textContent === '05');
    await page.locator('.p-liste').click();
    assert.match(await page.locator('.p-blatt-eintrag[aria-current="true"]').textContent(), /05\s*Einweisung/, 'aria-current nach dem Sprung');
    await page.keyboard.press('Escape');
    await context.close();

    // ==== (v) Haken in der Fussleiste nur bei gesichertem Stand; erzwungene Farben
    ({ context, page } = await neueSeite(browser));
    const idv = await legeAn(page, baseUrl, { leer: true });
    await oeffne(page, baseUrl, idv);
    assert.equal(await page.locator('.p-haken').isVisible(), true, 'Haken beim Start');
    await page.getByLabel('Standnummer').fill('C 117');
    await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
    assert.equal(await page.locator('.p-haken').isVisible(), true, 'Haken nach dem Speichern');
    await page.evaluate(() => { window.__uebergabeTest.speichereHaengt = true; });
    await page.getByLabel('Standnummer').fill('C 118');
    await page.locator('#speicherstatus', { hasText: 'Speichern …' }).waitFor();
    assert.equal(await page.locator('.p-haken').isVisible(), false, 'Haken während des Speicherns');
    await page.emulateMedia({ forcedColors: 'active' });
    await page.locator('.p-menue').click();
    assert.ok(Number.parseFloat(await stil(page, '.p-menue-liste', 'borderTopWidth')) >= 1, 'Menü ohne Abgrenzung bei erzwungenen Farben');
    await page.keyboard.press('Escape');
    const balken = await page.evaluate(() => { const a = getComputedStyle(document.querySelector('.p-balken span.aktiv')).backgroundColor; const n = getComputedStyle(document.querySelector('.p-balken span:not(.aktiv)')).backgroundColor; return { a, n }; });
    assert.notEqual(balken.a, balken.n, 'Fortschrittsbalken bei erzwungenen Farben nicht unterscheidbar');
    await context.close();

    // ==== (w) Fussleiste: Aktion rechts, kurzer Status, Leiste niedrig
    for (const breite of [360, 390]) {
      ({ context, page } = await neueSeite(browser, { breite, hoehe: 800 }));
      const idw = await legeAn(page, baseUrl, { leer: true });
      await oeffne(page, baseUrl, idw);
      await page.getByLabel('Standnummer').fill('C 117');
      await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
      for (const sid of ['unterschriften', 'maengel']) {
        await zuAbschnitt(page, sid);
        await page.waitForTimeout(100);
        const aktion = await page.evaluate(() => { const b = [...document.querySelectorAll('.fussleiste .p-fuss-zeile button')].find((x) => !x.hidden).getBoundingClientRect(); return { rechts: b.right, breite: innerWidth, hoehe: document.querySelector('.fussleiste').getBoundingClientRect().height }; });
        assert.ok(aktion.rechts >= aktion.breite - 18 && aktion.rechts <= aktion.breite - 12, `${sid} ${breite} px: Aktion nicht rechts (${aktion.rechts} von ${aktion.breite})`);
        assert.ok(aktion.hoehe <= 72, `${sid} ${breite} px: Fussleiste ${aktion.hoehe} px hoch`);
      }
      await context.close();
    }

    // ==== (x) Tablet drehen mit Fokus im Textfeld: die Fussleiste bleibt
    ({ context, page } = await neueSeite(browser, { breite: 768, hoehe: 1024 }));
    const idx = await legeAn(page, baseUrl, { leer: true });
    await oeffne(page, baseUrl, idx);
    await page.locator('#f-standnr').focus();
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.waitForTimeout(200);
    assert.equal(await page.locator('.fussleiste').evaluate((e) => e.classList.contains('p-tippt')), false, 'Fussleiste verschwindet beim Drehen');
    await context.close();

    // ==== (y) Marke «Abgeschlossen» lässt dem Titel genug Platz
    for (const [breite, mindest] of [[360, 85], [375, 95]]) {
      ({ context, page } = await neueSeite(browser, { breite }));
      const idy = await legeAn(page, baseUrl, { abgeschlossen: true });
      await oeffne(page, baseUrl, idy);
      assert.ok((await box(page, '.p-kopf-text')).width >= mindest, `Titel bei ${breite} px nur ${(await box(page, '.p-kopf-text')).width} px breit`);
      await context.close();
    }
    await context.close();
  },
};
