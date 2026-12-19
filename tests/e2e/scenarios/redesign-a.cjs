// CI-Redesign Phase A: dunkler Kopf mit weissem Logo und Bogen, Titel je Ansicht, Variablen, Knöpfe, Felder, Hinweisbox,
// Karten ohne Seitenrand, Liste mit Gruppen. Gemessen wird am gerenderten Dokument, nicht am Quelltext.
const assert = require('node:assert/strict');
const { karte: mangelKarte, neuerMangel } = require('../lib/maengel.cjs');

const stil = (page, sel, eig) => page.locator(sel).first().evaluate((e, p) => getComputedStyle(e)[p], eig);
// Kontrast nach WCAG aus zwei «rgb(r, g, b)»-Werten
const kontrast = (a, b) => {
  const lum = (c) => { const [r, g, bl] = c.match(/\d+(\.\d+)?/g).slice(0, 3).map((x) => { const s = Number(x) / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
  const [h, d] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (h + 0.05) / (d + 0.05);
};

async function neueSeite(browser, breite = 390, hoehe = 844) {
  const context = await browser.newContext({ viewport: { width: breite, height: hoehe }, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  await page.addInitScript(() => { window.__uebergabeTest = { autosaveMs: 150 }; });
  return { context, page };
}

module.exports = {
  name: 'redesign-a',
  async run({ browser, baseUrl }) {
    // ---- (a) Kopf: schwarz, Logo weiss, Bogen nur Dekoration, Titel je Ansicht, Menü
    let { context, page } = await neueSeite(browser);
    await page.goto(`${baseUrl}#start`);
    await page.locator('#kopfTitel').waitFor();
    assert.equal(await stil(page, '.kopf', 'backgroundColor'), 'rgb(16, 16, 17)');
    const logo = page.locator('.kopf img.logo');
    assert.match(await logo.getAttribute('src'), /assets\/img\/logo-weiss\.png$/);
    assert.equal(await logo.getAttribute('alt'), 'EVENOMENT');
    assert.ok(await logo.evaluate((i) => i.complete && i.naturalWidth === 1500), 'weisses Logo nicht geladen');
    assert.equal(await stil(page, '.kopf img.logo', 'width'), '140px');
    assert.equal(await page.locator('.bogen').getAttribute('aria-hidden'), 'true');
    assert.equal(await stil(page, '.bogen', 'backgroundColor'), 'rgb(80, 54, 137)');
    assert.equal(await stil(page, '.bogen', 'width'), '300px');
    assert.equal(await stil(page, '#menuKnopf', 'borderTopColor'), 'rgb(231, 230, 230)', 'Knopf Menü nicht weiss umrandet');
    assert.equal(await stil(page, '#menuKnopf', 'color'), 'rgb(231, 230, 230)');
    for (const [hash, titel] of [['start', 'Standübergabeprotokoll'], ['protokolle', 'Meine Protokolle'], ['vorlage', 'Leere Druckvorlage']]) {
      await page.goto(`${baseUrl}#${hash}`);
      await page.waitForFunction((t) => document.querySelector('#kopfTitel').textContent === t, titel);
      assert.equal(await page.locator('h1:visible').count(), 1, `${hash}: genau eine Überschrift erster Ebene`);
      assert.equal(await page.locator('#kopfTitel').isVisible(), true);
      assert.equal(await stil(page, '#kopfTitel', 'color'), 'rgb(231, 230, 230)');
      assert.ok(Number.parseFloat(await stil(page, '#kopfTitel', 'fontSize')) <= 24.01, `${hash}: Titel grösser als 24 px`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `${hash}: waagrechtes Scrollen`);
    }
    // Der Titel bleibt vor dem Bogen frei: rechte Textkante jeder Zeile links vom Kreis (Spec 5.1), auch bei 360 und 430 Pixel
    for (const breite of [360, 390, 430]) {
      await page.setViewportSize({ width: breite, height: 844 });
      for (const hash of ['start', 'protokolle', 'vorlage']) {
        await page.goto(`${baseUrl}#${hash}`);
        await page.locator('#kopfTitel').waitFor();
        const m = await page.evaluate(() => {
          const t = document.querySelector('#kopfTitel');
          const b = document.querySelector('.bogen').getBoundingClientRect();
          const mx = b.left + b.width / 2;
          const my = b.top + b.height / 2;
          const r = b.width / 2;
          const range = document.createRange();
          range.selectNodeContents(t);
          let eindringen = -Infinity;
          for (const z of range.getClientRects()) {
            // Punkt der Textzeile, der dem Kreismittelpunkt am nächsten liegt (rechte Kante, auf Höhe des Mittelpunkts begrenzt)
            const px = z.right;
            const py = Math.min(Math.max(my, z.top), z.bottom);
            eindringen = Math.max(eindringen, r - Math.hypot(px - mx, py - my));
          }
          return { eindringen, schrift: Number.parseFloat(getComputedStyle(t).fontSize), zeilen: new Set([...range.getClientRects()].map((z) => Math.round(z.top))).size, text: t.textContent };
        });
        assert.ok(m.eindringen <= 0.5, `${breite} px, ${hash}: Titel ragt ${m.eindringen.toFixed(1)} px in den Bogen`);
        assert.ok(m.schrift >= 20 && m.schrift <= 24.01, `${breite} px, ${hash}: Schrift ${m.schrift}`);
        if (hash === 'start') assert.equal(m.zeilen, 2, 'Startseite: zwei Zeilen');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `${breite} px, ${hash}: waagrechtes Scrollen`);
      }
    }
    // 320 Pixel: kein Umbruch mitten im Wort (jede Zeile ist ein ganzes Wort oder Teil davor und danach, nie «PROTOKO / LL»)
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`${baseUrl}#start`);
    const zeilenText = await page.evaluate(() => {
      const t = document.querySelector('#kopfTitel');
      const range = document.createRange();
      const zeilen = new Map();
      for (const k of t.childNodes) {
        if (k.nodeType !== 3) continue;
        for (let i = 0; i < k.length; i++) {
          range.setStart(k, i); range.setEnd(k, i + 1);
          const top = Math.round(range.getBoundingClientRect().top);
          zeilen.set(top, (zeilen.get(top) ?? '') + k.data[i]);
        }
      }
      return [...zeilen.values()];
    });
    assert.deepEqual(zeilenText, ['Standübergabe', 'protokoll'], `Umbruch bei 320 px: ${zeilenText}`);
    await page.setViewportSize({ width: 390, height: 844 });

    // Sichere Ränder (iPhone mit Notch): der Kopf wächst um den oberen Rand, der Knopf «Menü» liegt weiter ganz auf dem Bogen, seitlich passt alles
    const cdp = await context.newCDPSession(page);
    const ueberdeckt = (innen, aussen) => innen.left >= aussen.left - 0.5;
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34, left: 0, right: 0 } });
    await page.goto(`${baseUrl}#protokolle`);
    await page.locator('#kopfTitel').waitFor();
    const mitRand = await page.evaluate(() => {
      const k = document.querySelector('.kopf').getBoundingClientRect();
      const knopf = document.querySelector('#menuKnopf').getBoundingClientRect();
      const b = document.querySelector('.bogen').getBoundingClientRect();
      const mx = b.left + b.width / 2;
      const my = b.top + b.height / 2;
      const r = b.width / 2;
      const ecken = [[knopf.left, knopf.top], [knopf.right, knopf.top], [knopf.left, knopf.bottom], [knopf.right, knopf.bottom]];
      return { kopfHoehe: k.height, knopfOben: knopf.top, mittelpunktY: my, eckenAbstand: ecken.map(([x, y]) => Math.hypot(x - mx, y - my)), radius: r, schwarzBisOben: k.top === 0 };
    });
    assert.equal(mitRand.schwarzBisOben, true);
    assert.ok(mitRand.knopfOben >= 47, `Knopf «Menü» unter dem oberen Rand: ${mitRand.knopfOben}`);
    assert.ok(Math.abs(mitRand.mittelpunktY - (20 + 47)) < 1, `Bogen folgt dem Rand: Mittelpunkt y ${mitRand.mittelpunktY}`);
    assert.ok(mitRand.eckenAbstand.every((d) => d <= mitRand.radius + 0.5), `Knopf «Menü» liegt nicht ganz auf dem Bogen: ${mitRand.eckenAbstand.map((d) => d.toFixed(0))}`);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 21, left: 47, right: 47 } });
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto(`${baseUrl}#protokolle`);
    await page.locator('#kopfTitel').waitFor();
    await page.getByRole('button', { name: 'Menü' }).click();
    const quer = await page.evaluate(() => {
      const l = (s) => document.querySelector(s).getBoundingClientRect();
      return { logo: l('.kopf .logo').left, menu: l('#menu button').left, inhalt: l('#neues-protokoll').left, knopfRechts: window.innerWidth - l('#menuKnopf').right, quer: document.documentElement.scrollWidth <= window.innerWidth };
    });
    assert.ok(quer.logo >= 67 - 0.5, `Logo im sicheren Rand: ${quer.logo}`);
    assert.ok(quer.menu >= 67 - 0.5 && quer.inhalt >= 67 - 0.5, `Menü und Inhalt im sicheren Rand: ${quer.menu}, ${quer.inhalt}`);
    assert.ok(quer.knopfRechts >= 67 - 0.5, `Knopf «Menü» im sicheren Rand rechts: ${quer.knopfRechts}`);
    assert.equal(Math.round(quer.menu), Math.round(quer.inhalt), `Menü und Inhalt fluchten nicht: ${quer.menu} gegen ${quer.inhalt}`);
    assert.equal(quer.quer, true);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 0, left: 0, right: 0 } });
    await page.setViewportSize({ width: 390, height: 844 });
    void ueberdeckt;

    // Protokoll: der Titel steht im Formular, der Kopf zeigt keine leere Überschrift
    await page.goto(`${baseUrl}#neu`);
    await page.locator('#standdaten').waitFor();
    assert.equal(await page.locator('#kopfTitel').isVisible(), false);
    assert.equal(await page.locator('h1:visible').count(), 1);
    // Menü: schwarz, weisse Schrift, klappt beim Wechsel der Ansicht zu
    await page.goto(`${baseUrl}#start`);
    await page.getByRole('button', { name: 'Menü' }).click();
    assert.equal(await page.locator('#menu').isVisible(), true);
    assert.equal(await stil(page, '#menu', 'backgroundColor'), 'rgb(16, 16, 17)');
    assert.equal(await stil(page, '#menu button', 'color'), 'rgb(231, 230, 230)');
    assert.equal(await page.locator('#menuKnopf').getAttribute('aria-expanded'), 'true');
    assert.equal(await page.locator('#menu').getAttribute('aria-label'), 'Hauptmenü');
    assert.equal(await page.locator('#menuKnopf').evaluate((e) => getComputedStyle(e).padding), '8px 15px', 'Knopf Menü: Innenabstand 8 / 15');
    await page.locator('#menu [data-route="protokolle"]').click();
    await page.getByRole('heading', { name: 'Meine Protokolle' }).waitFor();
    assert.equal(await page.locator('#menu').isVisible(), false);
    await page.goto(`${baseUrl}#start`);
    await page.getByRole('button', { name: 'Menü' }).click();
    await page.evaluate(() => { location.hash = 'vorlage'; }); // Adresse statt Menü: das Menü schliesst trotzdem
    await page.getByRole('heading', { name: 'Leere Druckvorlage' }).waitFor();
    assert.equal(await page.locator('#menu').isVisible(), false, 'Menü blieb nach dem Wechsel der Ansicht offen');
    assert.equal(await page.locator('#menuKnopf').getAttribute('aria-expanded'), 'false');

    // ---- (b) Variablen, Knöpfe, Felder, Hinweisbox
    await page.goto(`${baseUrl}#start`);
    await page.locator('.hinweisbox').waitFor();
    const variablen = await page.evaluate(() => Object.fromEntries(['--papier', '--linie-feld', '--y-halb', '--y', '--y-15', '--y-2', '--schwarz', '--weiss', '--lila'].map((v) => [v, getComputedStyle(document.documentElement).getPropertyValue(v).trim()])));
    assert.deepEqual(variablen, { '--papier': '#FFFFFF', '--linie-feld': 'rgba(16,16,17,.5)', '--y-halb': '10px', '--y': '20px', '--y-15': '30px', '--y-2': '40px', '--schwarz': '#101011', '--weiss': '#E7E6E6', '--lila': '#503689' });
    assert.equal(await stil(page, '.hinweisbox', 'borderLeftWidth'), '0px', 'Hinweisbox mit Seitenrand');
    assert.equal(await stil(page, '.hinweisbox', 'color'), 'rgb(16, 16, 17)');
    const hauptaktion = page.locator('#app button.primary').first();
    assert.equal(await hauptaktion.evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(80, 54, 137)');
    assert.equal(await hauptaktion.evaluate((e) => getComputedStyle(e).color), 'rgb(231, 230, 230)');
    assert.ok(kontrast('rgb(231, 230, 230)', 'rgb(80, 54, 137)') >= 7, 'Weiss auf Lila unter 7:1');
    const rahmenKnopf = page.locator('#app button:not(.primary)').first();
    assert.equal(await rahmenKnopf.evaluate((e) => getComputedStyle(e).borderTopColor), 'rgb(16, 16, 17)');
    assert.equal(await rahmenKnopf.evaluate((e) => getComputedStyle(e).borderTopWidth), '2px');
    assert.equal(await rahmenKnopf.evaluate((e) => getComputedStyle(e).borderRadius), '0px');
    // Alle sichtbaren Knöpfe sind mindestens 44 px hoch
    const zuKlein = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.offsetParent !== null).map((b) => [b.textContent.trim(), b.getBoundingClientRect().height]).filter(([, h]) => h < 43.9));
    assert.deepEqual(zuKlein, [], `Knöpfe unter 44 px: ${JSON.stringify(zuKlein)}`);

    // ---- (c) Felder im Protokoll: Rahmen mit 50 % Schwarz (Kontrast mindestens 3:1), Fokus lila auf Papier, Beschriftung 12.8 px
    await page.goto(`${baseUrl}#neu`);
    await page.locator('#standdaten').waitFor();
    const feld = page.locator('#f-messe');
    const rahmen = await feld.evaluate((e) => getComputedStyle(e).borderTopColor);
    assert.equal(rahmen, 'rgba(16, 16, 17, 0.5)');
    assert.equal(await feld.evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(244, 244, 244)');
    // Rahmen auf Weiss gemischt: 50 % Schwarz ergibt rund #888
    assert.ok(kontrast('rgb(136, 136, 136)', 'rgb(255, 255, 255)') >= 3, 'Feldrahmen unter 3:1');
    await feld.focus();
    assert.equal(await feld.evaluate((e) => getComputedStyle(e).borderTopColor), 'rgb(80, 54, 137)');
    assert.equal(await feld.evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(255, 255, 255)');
    assert.match(await feld.evaluate((e) => getComputedStyle(e).boxShadow), /rgb\(80, 54, 137\) 0px 0px 0px 1px/, 'Fokus: zweiter Millimeter Lila fehlt (2 px gesamt)');
    // Internes Feld: im Fokus ebenfalls Lila auf Papier, nicht beige
    await page.locator('#f-projekt').focus();
    assert.equal(await page.locator('#f-projekt').evaluate((e) => getComputedStyle(e).borderTopColor), 'rgb(80, 54, 137)', 'Fokus im internen Feld bleibt beige');
    assert.equal(await page.locator('#f-projekt').evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(255, 255, 255)');
    assert.ok(Number.parseFloat(await feld.evaluate((e) => getComputedStyle(e).fontSize)) >= 16, 'Schrift im Feld unter 16 px');
    assert.equal(await stil(page, '.f > label', 'fontSize'), '12.8px');
    // Mängelkarte ohne farbigen Seitenrand: links dieselbe Farbe und Dicke wie oben
    await neuerMangel(page);
    const mangel = mangelKarte(page, 0);
    const seiten = await mangel.evaluate((e) => { const s = getComputedStyle(e); return { links: [s.borderLeftWidth, s.borderLeftColor], oben: [s.borderTopWidth, s.borderTopColor] }; });
    assert.deepEqual(seiten.links, seiten.oben, 'Mängelkarte mit farbigem Seitenrand');
    // Status-Wahl: nicht gewählte Knöpfe mit dunklerem Rahmen
    await page.locator('.gewerk[data-code="A"] h3 .titel').click();
    assert.equal(await stil(page, '.gewerk[data-code="A"] .seg label', 'borderTopColor'), 'rgba(16, 16, 17, 0.5)');
    await context.close();

    // ---- (d) Liste: Gruppen, Karten ohne Seitenrand, Zeilen der Karte
    ({ context, page } = await neueSeite(browser));
    await page.goto(baseUrl);
    await page.evaluate(async () => {
      const { createDb } = await import('./js/db.js');
      const fx = await import('./tests/fixtures/beispiel.js');
      const db = createDb();
      const p = fx.beispielProtokoll();
      p.fields.messe = 'Probemesse 2027'; p.fields.standnr = 'C 117'; p.fields.k_firma = 'Muster AG';
      await db.speichere(p);
      db.schliesse();
    });
    await page.goto(`${baseUrl}#protokolle`);
    await page.locator('.protokoll-karte').first().waitFor();
    assert.deepEqual(await page.locator('.liste-gruppentitel').allTextContents(), ['Entwürfe'], 'leere Gruppe zeigt einen Titel');
    const karte = page.locator('.protokoll-karte').first();
    assert.equal(await karte.evaluate((e) => getComputedStyle(e).borderLeftWidth), '0px', 'Karte mit Seitenrand');
    assert.equal(await karte.evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(255, 255, 255)');
    assert.equal(await karte.evaluate((e) => getComputedStyle(e).paddingLeft), '15px');
    assert.equal(await karte.locator('.karten-titel').textContent(), 'Probemesse 2027');
    assert.equal(await karte.locator('.karten-stand').textContent(), 'Stand C 117, Muster AG');
    assert.equal(await karte.getAttribute('aria-label'), 'Probemesse 2027, Stand C 117, Muster AG');
    assert.equal(await karte.locator('.status-marke').evaluate((e) => getComputedStyle(e).color), 'rgb(80, 54, 137)');
    assert.equal(await karte.evaluate((e) => getComputedStyle(e).rowGap), '5px', 'Zeilenabstand in der Karte');
    assert.equal(await karte.locator('.status-marke').evaluate((e) => getComputedStyle(e).lineHeight), '15.36px', 'Zeilenhöhe der Status-Marke 1.2');
    assert.equal(await karte.locator('.karten-zeit').evaluate((e) => getComputedStyle(e).lineHeight), '15.36px');
    assert.equal(await karte.getByRole('button', { name: /^Öffnen/ }).evaluate((e) => getComputedStyle(e).fontSize), '16px', '«Öffnen» ist die Hauptaktion in 16 px');
    assert.equal(await page.locator('#neues-protokoll').evaluate((e) => Math.round(e.getBoundingClientRect().width)), 350, '«Neues Protokoll» nicht in voller Breite');
    assert.ok((await page.locator('#neues-protokoll').evaluate((e) => e.getBoundingClientRect().height)) >= 52);
    assert.equal(await page.locator('#protokoll-laden').evaluate((e) => Math.round(e.getBoundingClientRect().width)), await page.locator('#vorlage-oeffnen').evaluate((e) => Math.round(e.getBoundingClientRect().width)), 'zwei Knöpfe nicht gleich breit');
    // Ein Abgeschlossenes macht eine zweite Gruppe auf
    await page.evaluate(async () => {
      const { createDb } = await import('./js/db.js');
      const fx = await import('./tests/fixtures/beispiel.js');
      const { schliesseAb } = await import('./js/abschluss.js');
      const db = createDb();
      const c = schliesseAb(fx.beispielProtokoll(), new Date(2026, 11, 4, 11, 45));
      await db.speichereAbschluss(c, { data: new TextEncoder().encode('%PDF-1.4 x').buffer, name: 'x.pdf', bytes: 10, erstellt: c.lockedAt });
      db.schliesse();
    });
    await page.reload();
    await page.locator('.liste-gruppe').nth(1).waitFor();
    assert.deepEqual(await page.locator('.liste-gruppentitel').allTextContents(), ['Entwürfe', 'Abgeschlossen']);
    assert.equal(await page.locator('.liste-gruppe').nth(1).locator('.status-marke').evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(16, 16, 17)');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'waagrechtes Scrollen');
    const abstaende = await page.evaluate(() => {
      const g = [...document.querySelectorAll('.liste-gruppe')];
      return { gruppen: g[1].getBoundingClientRect().top - g[0].getBoundingClientRect().bottom, karten: getComputedStyle(document.querySelector('.gruppe-karten')).rowGap };
    });
    assert.equal(abstaende.gruppen, 20, `Abstand zwischen den Gruppen: ${abstaende.gruppen}`);
    assert.equal(abstaende.karten, '10px');
    await context.close();

    // ---- (e) Breite 1200: Block «Leere Druckvorlage» in der Liste, Seitenleiste dunkel, kein waagrechtes Scrollen
    ({ context, page } = await neueSeite(browser, 1200, 900));
    await page.goto(`${baseUrl}#protokolle`);
    await page.getByRole('heading', { name: 'Meine Protokolle' }).waitFor();
    await page.locator('.liste-vorlage').waitFor();
    assert.equal(await page.locator('.liste-vorlage').isVisible(), true);
    assert.equal(await stil(page, '.seitenleiste', 'backgroundColor'), 'rgb(16, 16, 17)'); // ab 900 px trägt die Seitenleiste das Schwarz (Phase C)
    assert.equal(await page.locator('.bogen').isVisible(), false, 'Bogen schwebt im breiten Kopf (ab 900 px gibt es die Seitenleiste)');
    const hoehen = await page.evaluate(() => ['#neues-protokoll', '#protokoll-laden'].map((s) => document.querySelector(s).getBoundingClientRect().height));
    assert.deepEqual(hoehen, [44, 44], `Knöpfe der Aktionszeile gleich hoch: ${hoehen}`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await context.close();
  },
};
