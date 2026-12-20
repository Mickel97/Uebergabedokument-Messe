// CI-Redesign Phase E (Auslieferung 2): Foto-Kacheln in der Mängelkarte und das Foto-Blatt (Spec 5.11, Screen 04).
// Gemessen wird am gerenderten Dokument. Alle Daten und Bilder sind erfunden (tests/fixtures/fotos.js).
const assert = require('node:assert/strict');
const { karte, oeffneFotoBlatt, schildWeg, fotoBlatt, schliesseFotoBlatt } = require('../lib/maengel.cjs');

const LILA = 'rgb(80, 54, 137)';
const FRAGE = 'Eine Änderung löscht beide Unterschriften. Fortfahren?';

async function neueSeite(browser, { breite = 390, hoehe = 844, touch = true, ohneDialog = false } = {}) {
  const context = await browser.newContext({ viewport: { width: breite, height: hoehe }, serviceWorkers: 'block', ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.addInitScript(() => { window.__uebergabeTest = { autosaveMs: 150, flushMs: 1000 }; });
  if (ohneDialog) await page.addInitScript(() => { Object.defineProperty(window, 'HTMLDialogElement', { value: undefined, configurable: true }); });
  return { context, page };
}

// Legt ein Protokoll mit Fotos an (anzahl: Fotos je Mangel, die Bilder liegen im Foto-Speicher) und gibt die ID zurück.
// bildtext: false leert alle Bildunterschriften. langerText: Bildunterschrift des ersten Fotos.
async function seed(page, baseUrl, { anzahl = [3], unterschrieben = true, abgeschlossen = false, bildtext = true, langerText = '', bildtexte = null } = {}) {
  await page.goto(baseUrl);
  return page.evaluate(async (o) => {
    const { createDb } = await import('./js/db.js');
    const fx = await import('./tests/fixtures/beispiel.js');
    const fo = await import('./tests/fixtures/fotos.js');
    const { loescheUnterschriften } = await import('./js/protokoll.js');
    const { schliesseAb } = await import('./js/abschluss.js');
    let p = fx.fotoProtokoll(o.anzahl, new Date(2026, 11, 17, 9, 30));
    for (const m of p.maengel) for (const f of m.fotos ?? []) if (!o.bildtext) f.bildtext = '';
    if (o.langerText) p.maengel[0].fotos[0].bildtext = o.langerText;
    if (o.bildtexte) o.bildtexte.forEach((t, i) => { p.maengel[0].fotos[i].bildtext = t; });
    if (!o.unterschrieben) loescheUnterschriften(p);
    const db = createDb();
    for (const m of p.maengel) {
      for (const f of m.fotos ?? []) {
        const b = fo.fotoBytes(fo.fotoNummer(f.id));
        await db.speichereFoto({ id: f.id, protokollId: p.id, mangelId: m.id, data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), bytes: b.length, typ: 'image/jpeg' });
      }
    }
    if (o.abgeschlossen) {
      p = schliesseAb(p, new Date(2026, 11, 17, 10, 0));
      await db.speichereAbschluss(p, { data: new TextEncoder().encode('%PDF-1.4 x').buffer, name: 'x.pdf', bytes: 10, erstellt: p.lockedAt });
    } else {
      await db.speichere(p);
    }
    db.schliesse();
    return p.id;
  }, { anzahl, unterschrieben, abgeschlossen, bildtext, langerText, bildtexte });
}

const oeffne = async (page, baseUrl, id, anzahlFotos) => {
  await page.goto(`${baseUrl}#protokoll/${id}`);
  await page.locator('#maengelliste .mangel').first().waitFor();
  if (anzahlFotos) {
    await page.waitForFunction((n) => document.querySelectorAll('#maengelliste .mangel')[0].querySelectorAll('.fotoliste li').length === n, anzahlFotos);
    await page.waitForFunction(() => [...document.querySelectorAll('#maengelliste .fotoliste img')].every((i) => i.complete && i.naturalWidth > 0));
  }
};

// Stand in der Datenbank: Fotos (mit Bildunterschrift), Bilder im Speicher, beide Unterschriften
const dbInfo = (page) =>
  page.evaluate(async () => {
    const { createDb } = await import('./js/db.js');
    const db = createDb();
    try {
      const p = await db.ladeAktuellenEntwurf();
      const fotos = p.maengel.flatMap((m) => (m.fotos ?? []).map((f) => ({ id: f.id, bildtext: f.bildtext })));
      return { fotos, ids: await db.fotoIds(p.id), unterschrieben: [Boolean(p.sigE?.bild), Boolean(p.sigK?.bild)] };
    } finally {
      db.schliesse();
    }
  });
const warteDb = async (page, fn, text) => {
  for (let i = 0; i < 40; i++) {
    const s = await dbInfo(page);
    if (fn(s)) return s;
    await page.waitForTimeout(100);
  }
  assert.fail(text);
};

// Wer hat den Fokus: Kachel eines Fotos (id), Aufnahme-Kachel oder etwas anderes
const fokus = (page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    return { kachel: a?.classList.contains('foto-kachel') ? a.closest('li')?.dataset.id : null, neu: a?.classList.contains('foto-aufnehmen') || false, id: a?.id ?? '', tag: a?.tagName ?? '' };
  });

module.exports = {
  name: 'redesign-e-fotos',
  async run({ browser, baseUrl }) {
    // ==== (1) Raster: drei Spalten am Handy, 4:3, zwei gestrichelte Aufnahme-Kacheln am Ende, Hinweis immer da
    for (const breite of [320, 360, 390]) {
      const { context, page } = await neueSeite(browser, { breite });
      const id = await seed(page, baseUrl, { anzahl: [2], unterschrieben: false });
      await oeffne(page, baseUrl, id, 2);
      const m = await page.locator('#maengelliste .mangel').first().evaluate((karteEl) => {
        const r = (e) => { const q = e.getBoundingClientRect(); return { l: q.left, r: q.right, t: q.top, b: q.bottom, w: q.width, h: q.height }; };
        const raster = karteEl.querySelector('.foto-raster');
        const spalten = getComputedStyle(raster).gridTemplateColumns.split(' ').length;
        const fotos = [...karteEl.querySelectorAll('.fotoliste li .foto-kachel')].map(r);
        const neu = [...karteEl.querySelectorAll('.foto-neu')].map((b) => ({ ...r(b), text: b.textContent.trim(), rand: getComputedStyle(b).borderTopStyle, breiteRand: getComputedStyle(b).borderTopWidth, farbe: getComputedStyle(b).borderTopColor, symbol: b.querySelectorAll('svg').length, abgeschnitten: b.scrollHeight > b.clientHeight + 1 || [...b.querySelectorAll('span')].some((s) => s.scrollWidth > s.clientWidth + 1) }));
        const hinweis = karteEl.querySelector('.foto-hinweis');
        return { spalten, fotos, neu, hinweis: hinweis ? { text: hinweis.textContent, sichtbar: hinweis.getBoundingClientRect().height > 0, oben: hinweis.getBoundingClientRect().top } : null, rasterUnten: r(raster).b, ueberlauf: document.documentElement.scrollWidth > innerWidth };
      });
      assert.equal(m.spalten, 3, `${breite}: Spalten`);
      assert.equal(m.fotos.length, 2);
      for (const k of m.fotos) assert.ok(Math.abs(k.w / k.h - 4 / 3) < 0.03, `${breite}: Kachel nicht 4:3 (${k.w} x ${k.h})`);
      // Die Aufnahme-Kacheln sind mindestens 4:3 (sie wachsen mit grosser Schrift, siehe unten) und folgen auf das letzte Foto
      for (const k of m.neu) assert.ok(k.h >= k.w * 0.75 - 1 && k.h <= k.w * 0.75 + 14, `${breite}: Aufnahme-Kachel ${k.w} x ${k.h}`);
      assert.ok(m.neu[0].l >= m.fotos[1].r - 1 && Math.abs(m.neu[0].t - m.fotos[1].t) <= 1, `${breite}: «Foto aufnehmen» steht nicht rechts neben dem letzten Foto`);
      assert.ok(m.neu[1].t >= m.fotos[0].b - 1, `${breite}: «Foto wählen» steht nicht nach den Fotos`);
      assert.ok(Math.abs(m.fotos[1].l - m.fotos[0].r - 10) <= 1, `${breite}: Abstand zwischen Kacheln ${m.fotos[1].l - m.fotos[0].r}`);
      assert.deepEqual(m.neu.map((k) => k.text), ['Foto aufnehmen', 'Foto wählen']);
      for (const k of m.neu) {
        assert.deepEqual([k.rand, k.breiteRand, k.farbe], ['dashed', '2px', LILA], `${breite}: Aufnahme-Kachel nicht gestrichelt lila`);
        assert.equal(k.symbol, 1, `${breite}: Symbol fehlt`);
        assert.equal(k.abgeschnitten, false, `${breite}: Text der Aufnahme-Kachel abgeschnitten: ${k.text}`);
      }
      assert.ok(m.hinweis?.sichtbar && /Bitte keine Personen fotografieren\./.test(m.hinweis.text), `${breite}: Hinweis fehlt`);
      assert.ok(m.hinweis.oben >= m.rasterUnten - 1, `${breite}: Hinweis steht nicht unter dem Raster`);
      assert.equal(m.ueberlauf, false, `${breite}: Seite läuft über`);
      await context.close();
    }
    {
      // Mit grosser Schrift wachsen die Aufnahme-Kacheln, nichts ragt über den gestrichelten Rahmen
      const { context, page } = await neueSeite(browser, { breite: 360 });
      const id = await seed(page, baseUrl, { anzahl: [1], unterschrieben: false });
      await oeffne(page, baseUrl, id, 1);
      await page.addStyleTag({ content: '.foto-neu{font-size:20px !important}' });
      const g = await karte(page, 0).locator('.foto-neu').evaluateAll((l) => l.map((b) => ({ w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height, rand: b.scrollHeight > b.clientHeight + 1 })));
      assert.ok(g.every((k) => !k.rand && k.h > k.w * 0.75 + 2), `Aufnahme-Kacheln wachsen nicht mit der Schrift: ${JSON.stringify(g)}`);
      await context.close();
    }
    {
      // Eine lange Bildunterschrift steht auf zwei Zeilen begrenzt unter der Kachel (im Entwurf), die Liste hat ihre Bedeutung als Liste behalten
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl, { anzahl: [2], unterschrieben: false, langerText: 'Kante links unten, ca. 20 cm lang, bitte vor Messebeginn nachbessern und danach mit dem Kunden gemeinsam abnehmen, Fotos der Behebung folgen.' });
      await oeffne(page, baseUrl, id, 2);
      const t = await karte(page, 0).locator('.fotoliste li').first().locator('.foto-unterschrift').evaluate((e) => ({ zeilen: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)), abgeschnitten: e.scrollHeight > e.clientHeight + 1 }));
      assert.deepEqual(t, { zeilen: 2, abgeschnitten: true }, 'lange Bildunterschrift nicht auf zwei Zeilen begrenzt');
      assert.equal(await karte(page, 0).locator('ul.fotoliste').getAttribute('role'), 'list');
      assert.equal(await karte(page, 0).locator('.fotos').getAttribute('aria-label'), 'Fotos');
      await context.close();
    }
    {
      // Der Hinweis steht auch ohne Fotos, und mit Fotos bleibt er
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl, { anzahl: [0], unterschrieben: false });
      await oeffne(page, baseUrl, id);
      assert.equal(await karte(page, 0).locator('.foto-hinweis').isVisible(), true, 'Hinweis ohne Fotos');
      assert.equal(await karte(page, 0).locator('.foto-neu').count(), 2);
      await context.close();
    }
    for (const [breite, hoehe] of [[820, 1180], [1440, 900]]) {
      const { context, page } = await neueSeite(browser, { breite, hoehe, touch: breite < 900 });
      const id = await seed(page, baseUrl, { anzahl: [5], unterschrieben: false });
      await oeffne(page, baseUrl, id, 5);
      const m = await karte(page, 0).evaluate((k) => [...k.querySelectorAll('.fotoliste li .foto-kachel, .foto-neu')].map((e) => e.getBoundingClientRect().width));
      assert.equal(m.length, 7);
      assert.ok(Math.max(...m) <= 210 && Math.min(...m) >= 140, `${breite}: Kachelbreiten ${m.map(Math.round)}`);
      assert.ok(Math.max(...m) - Math.min(...m) <= 1, `${breite}: ungleiche Kacheln`);
      await context.close();
    }

    // ==== (2) Foto-Blatt: Aufbau, Fokus, Bildunterschrift, Enter, Esc, Schliessen, Bild freigeben
    {
      const { context, page } = await neueSeite(browser);
      // foto-1 ohne Bildunterschrift, foto-2 mit, foto-3 ohne
      const id = await seed(page, baseUrl, { anzahl: [3], unterschrieben: false, bildtexte: ['', 'Kante links', '   '] });
      await oeffne(page, baseUrl, id, 3);
      await page.evaluate(() => {
        window.__freigegeben = [];
        const alt = URL.revokeObjectURL.bind(URL);
        URL.revokeObjectURL = (u) => { window.__freigegeben.push(u); alt(u); };
      });
      const kacheln = await karte(page, 0).locator('.fotoliste li .foto-kachel').evaluateAll((l) => l.map((e) => [e.tagName, e.getAttribute('aria-label')]));
      assert.deepEqual(kacheln, [['BUTTON', 'Fotos 1'], ['BUTTON', 'Kante links'], ['BUTTON', 'Fotos 3']], 'Kacheln sind Knöpfe mit Namen (eine Bildunterschrift aus Leerzeichen zählt als leer)');

      let b = await oeffneFotoBlatt(page, 0, 0);
      assert.equal((await b.locator('h2#dlg-foto-titel').textContent()).trim(), 'Fotos 1');
      assert.equal(await b.getAttribute('aria-labelledby'), 'dlg-foto-titel');
      assert.equal(await b.locator('label[for="dlg-bildtext"]').textContent(), 'Bildunterschrift');
      assert.equal((await b.locator('#dlg-foto-entfernen').textContent()).trim(), 'Foto entfernen');
      assert.equal(await b.locator('#dlg-foto-zu').getAttribute('aria-label'), 'Schliessen');
      await b.locator('.foto-gross img').waitFor();
      const bild = await b.evaluate((d) => { const i = d.querySelector('.foto-gross img'); const r = i.getBoundingClientRect(); const dr = d.getBoundingClientRect(); return { natuerlich: i.naturalWidth, w: r.width, h: r.height, dw: dr.width, hoch: innerHeight, url: i.src }; });
      assert.ok(bild.natuerlich > 0 && bild.w <= bild.dw && bild.h <= Math.min(0.55 * bild.hoch, 420) + 1, `Bild im Blatt: ${JSON.stringify(bild)}`);
      const mass = await b.evaluate((d) => ['#dlg-foto-zu', '#dlg-foto-entfernen', '#dlg-bildtext'].map((s) => { const r = d.querySelector(s).getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
      assert.ok(mass.every(([w, h]) => w >= 44 && h >= 44), `Tippflächen im Foto-Blatt: ${JSON.stringify(mass)}`);
      const feld = await b.locator('#dlg-bildtext').evaluate((e) => ({ fs: parseFloat(getComputedStyle(e).fontSize), ac: e.getAttribute('autocomplete'), max: e.maxLength }));
      assert.ok(feld.fs >= 16 && feld.ac === 'off' && feld.max === 200, `Feld der Bildunterschrift: ${JSON.stringify(feld)}`);
      assert.equal((await fokus(page)).id, 'dlg-bildtext', 'ohne Bildunterschrift geht der Fokus ins Feld');

      // Enter speichert und schliesst, der Fokus geht zur nächsten Kachel; Bildunterschrift steht unter der Kachel
      await page.keyboard.type('Rückwand');
      assert.equal(await karte(page, 0).locator('.fotoliste li').nth(0).locator('.foto-unterschrift').textContent(), 'Rückwand', 'Bildunterschrift steht beim Tippen schon unter der Kachel');
      await page.keyboard.press('Enter');
      await page.locator('dialog.foto-blatt').waitFor({ state: 'detached' });
      assert.deepEqual(await fokus(page), { kachel: 'foto-2', neu: false, id: '', tag: 'BUTTON' }, 'Fokus nach Enter nicht auf der nächsten Kachel');
      assert.ok((await page.evaluate(() => window.__freigegeben)).includes(bild.url), 'die Adresse des grossen Bildes wurde nicht freigegeben');
      await warteDb(page, (s) => s.fotos[0].bildtext === 'Rückwand', 'Bildunterschrift nicht gespeichert');

      // Mit Bildunterschrift geht der Fokus auf den Titel (die Tastatur bleibt zu), Esc schliesst sofort, der Fokus geht zur Kachel
      await schildWeg(page);
      b = await oeffneFotoBlatt(page, 0, 1);
      assert.equal((await b.locator('#dlg-bildtext').inputValue()), 'Kante links');
      assert.equal((await fokus(page)).id, 'dlg-foto-titel');
      // Das zweite Foto ist ein Hochformat: das Bild bleibt in seinem Kasten und unter der Höhengrenze, mit Tastatur noch kleiner
      await b.locator('.foto-gross img').waitFor();
      const hoch = () => b.evaluate((d) => { const i = d.querySelector('.foto-gross img').getBoundingClientRect(); const k = d.querySelector('.foto-gross').getBoundingClientRect(); return { h: i.height, imKasten: i.top >= k.top - 0.5 && i.bottom <= k.bottom + 0.5, vh: innerHeight }; });
      let hh = await hoch();
      assert.ok(hh.imKasten && hh.h <= Math.min(0.55 * hh.vh, 420) + 1 && hh.h > 300, `Hochformat im Foto-Blatt: ${JSON.stringify(hh)}`);
      await b.evaluate((d) => d.classList.add('tastatur-gross'));
      hh = await hoch();
      assert.ok(hh.imKasten && hh.h <= 0.24 * hh.vh + 1, `Hochformat bei offener Tastatur: ${JSON.stringify(hh)}`);
      await b.evaluate((d) => d.classList.remove('tastatur-gross'));
      await page.keyboard.press('Escape');
      await page.locator('dialog.foto-blatt').waitFor({ state: 'detached' });
      assert.equal((await fokus(page)).kachel, 'foto-2', 'Fokus nach Esc');
      await schildWeg(page);

      // Das letzte Foto: Enter führt zur Aufnahme-Kachel
      b = await oeffneFotoBlatt(page, 0, 2);
      assert.equal((await fokus(page)).id, 'dlg-bildtext', 'eine Bildunterschrift aus Leerzeichen zählt als leer: Fokus ins Feld');
      await page.keyboard.press('Control+A');
      await page.keyboard.type('Boden');
      await page.keyboard.press('Enter');
      await page.locator('dialog.foto-blatt').waitFor({ state: 'detached' });
      assert.equal((await fokus(page)).neu, true, 'Fokus nach Enter beim letzten Foto');
      await schildWeg(page);

      // Das Schliessen-Symbol: Fokus auf die Kachel
      b = await oeffneFotoBlatt(page, 0, 0);
      await schliesseFotoBlatt(page);
      assert.equal((await fokus(page)).kachel, 'foto-1', 'Fokus nach dem Schliessen-Symbol');
      assert.equal(await fotoBlatt(page).count(), 0);
      await context.close();
    }

    // ==== (3) Entfernen im Foto-Blatt: Kachel und Bild weg, Fokus zur nächsten Kachel, Summe aktuell
    {
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl, { anzahl: [3], unterschrieben: false });
      await oeffne(page, baseUrl, id, 3);
      assert.match(await page.locator('#fotos-gesamt').textContent(), /^Fotos: 3, zusammen /);
      let b = await oeffneFotoBlatt(page, 0, 1);
      await b.locator('#dlg-foto-entfernen').click();
      await page.locator('dialog.foto-blatt').waitFor({ state: 'detached' });
      assert.equal(await karte(page, 0).locator('.fotoliste li').count(), 2);
      assert.equal((await fokus(page)).kachel, 'foto-3', 'Fokus nach dem Entfernen nicht auf der nächsten Kachel');
      await warteDb(page, (s) => s.fotos.length === 2 && s.ids.length === 2 && !s.ids.includes('foto-2'), 'Foto oder Bild nicht entfernt');
      assert.match(await page.locator('#fotos-gesamt').textContent(), /^Fotos: 2, zusammen /);
      await schildWeg(page);
      // das letzte Foto der Reihe entfernen: der Fokus geht zur vorherigen Kachel
      b = await oeffneFotoBlatt(page, 0, 1);
      await b.locator('#dlg-foto-entfernen').click();
      await page.locator('dialog.foto-blatt').waitFor({ state: 'detached' });
      assert.equal((await fokus(page)).kachel, 'foto-1');
      await schildWeg(page);
      // das einzige Foto: der Fokus geht zur Aufnahme-Kachel
      b = await oeffneFotoBlatt(page, 0, 0);
      await b.locator('#dlg-foto-entfernen').click();
      await page.locator('dialog.foto-blatt').waitFor({ state: 'detached' });
      assert.equal((await fokus(page)).neu, true);
      await warteDb(page, (s) => s.fotos.length === 0 && s.ids.length === 0, 'Bilder nicht entfernt');
      assert.equal(await page.locator('#fotos-gesamt').isVisible(), false);
      await context.close();
    }

    // ==== (4) Unterschriften-Regel: eine Rückfrage, abgebrochen bleibt alles, angenommen löscht die Unterschriften
    {
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl, { anzahl: [2], unterschrieben: true });
      await oeffne(page, baseUrl, id, 2);
      const fragen = [];
      let antwort = 'dismiss';
      page.on('dialog', (d) => { fragen.push(d.message()); d[antwort](); });
      // Entfernen, Rückfrage abgebrochen: das Formular wird neu gezeichnet, das Blatt schliesst, Foto und Bild bleiben
      let b = await oeffneFotoBlatt(page, 0, 0);
      await b.locator('#dlg-foto-entfernen').click();
      await page.locator('dialog.foto-blatt').waitFor({ state: 'detached' });
      await schildWeg(page);
      assert.deepEqual(fragen, [FRAGE]);
      assert.equal(await karte(page, 0).locator('.fotoliste li').count(), 2, 'Foto trotz abgebrochener Rückfrage entfernt');
      assert.equal((await fokus(page)).kachel, 'foto-1', 'Fokus nach abgebrochener Rückfrage nicht auf der Kachel');
      await page.waitForTimeout(1500); // länger als die Sicherung: ein zu früh gelöschtes Bild wäre jetzt weg
      let s = await dbInfo(page);
      assert.deepEqual([s.fotos.length, s.ids.length, s.unterschrieben], [2, 2, [true, true]], 'abgebrochene Rückfrage hat Daten verändert');

      // Bildunterschrift tippen, Rückfrage abgebrochen: das Blatt schliesst, die Bildunterschrift bleibt wie sie war
      b = await oeffneFotoBlatt(page, 0, 0);
      const vorher = await b.locator('#dlg-bildtext').inputValue();
      await page.keyboard.press('Tab'); // aus dem Titel zum Feld
      await b.locator('#dlg-bildtext').click();
      await page.keyboard.type('x');
      await page.locator('dialog.foto-blatt').waitFor({ state: 'detached' });
      await schildWeg(page);
      assert.equal(fragen.length, 2);
      assert.equal(await karte(page, 0).locator('.fotoliste li').nth(0).locator('.foto-unterschrift').textContent(), vorher, 'Bildunterschrift trotz abgebrochener Rückfrage geändert');
      assert.equal((await fokus(page)).kachel, 'foto-1');
      s = await dbInfo(page);
      assert.deepEqual([s.fotos[0].bildtext, s.unterschrieben], [vorher, [true, true]]);

      // Angenommen: eine einzige Rückfrage für das ganze Beschriften, die Unterschriften sind weg, der Hinweis steht da
      antwort = 'accept';
      b = await oeffneFotoBlatt(page, 0, 0);
      await b.locator('#dlg-bildtext').click();
      await page.keyboard.type('Neu');
      assert.equal(fragen.length, 3, 'mehr als eine Rückfrage beim Beschriften');
      assert.equal(await fotoBlatt(page).count(), 1, 'das Blatt schliesst bei angenommener Rückfrage');
      await schliesseFotoBlatt(page);
      s = await warteDb(page, (x) => x.fotos[0].bildtext === `${vorher}Neu` && !x.unterschrieben[0], 'Bildunterschrift oder Löschen der Unterschriften nicht gespeichert');
      assert.deepEqual(s.unterschrieben, [false, false]);
      assert.equal(await page.locator('#unterschriften-hinweis').isVisible(), true, 'Hinweis zu den gelöschten Unterschriften fehlt');
      await context.close();
    }

    // ==== (5) Nur lesen (abgeschlossen und zweites Fenster): Kachel kein Knopf, volle Deckkraft, Bildunterschrift ungekürzt, kein Foto-Blatt
    const lang = 'Kante links unten, ca. 20 cm lang, bitte vor Messebeginn nachbessern und danach mit dem Kunden gemeinsam abnehmen, Fotos der Behebung folgen.';
    const pruefeLesen = async (page, name) => {
      await page.waitForFunction(() => [...document.querySelectorAll('#maengelliste .fotoliste img')].every((i) => i.complete && i.naturalWidth > 0));
      const m = await karte(page, 0).evaluate((k) => {
        const kachel = k.querySelector('.fotoliste li .foto-kachel');
        const wirksam = (e) => { let o = 1; for (let x = e; x; x = x.parentElement) o *= Number(getComputedStyle(x).opacity); return o; };
        const text = k.querySelector('.fotoliste li .foto-unterschrift');
        return {
          tag: kachel.tagName, neu: k.querySelectorAll('.foto-neu').length, hinweis: k.querySelectorAll('.foto-hinweis').length, felder: k.querySelectorAll('input[type=file]').length,
          deckkraft: [wirksam(kachel), wirksam(kachel.querySelector('img'))], einpassung: getComputedStyle(kachel.querySelector('img')).objectFit,
          alt: kachel.querySelector('img').alt, text: text.textContent, sichtbarGanz: text.scrollHeight <= text.clientHeight + 1, klammer: getComputedStyle(text).webkitLineClamp, zeilen: Math.round(text.getBoundingClientRect().height / parseFloat(getComputedStyle(text).lineHeight)),
        };
      });
      assert.equal(m.tag, 'DIV', `${name}: Kachel ist ein Knopf`);
      assert.deepEqual([m.neu, m.hinweis, m.felder], [0, 0, 0], `${name}: Aufnahme-Kacheln, Hinweis oder Dateifelder im Lesemodus`);
      assert.deepEqual(m.deckkraft, [1, 1], `${name}: Kachel nicht in voller Deckkraft`);
      assert.equal(m.einpassung, 'contain', `${name}: Bild wird beschnitten`);
      assert.equal(m.alt, '', `${name}: die Bildunterschrift wird als Bildbeschreibung noch einmal vorgelesen`);
      assert.equal(m.text, lang);
      assert.ok(m.sichtbarGanz && m.zeilen > 2, `${name}: Bildunterschrift gekürzt (${m.zeilen} Zeilen)`);
      await karte(page, 0).locator('.fotoliste li .foto-kachel').first().click();
      await page.waitForTimeout(300);
      assert.equal(await page.locator('dialog.foto-blatt').count(), 0, `${name}: Foto-Blatt im Lesemodus`);
      assert.equal(await karte(page, 2).locator('.fotos').isVisible(), false, `${name}: leerer Foto-Block im Lesemodus`);
    };
    {
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl, { anzahl: [2], abgeschlossen: true, langerText: lang });
      await oeffne(page, baseUrl, id, 2);
      await pruefeLesen(page, 'abgeschlossen');
      await context.close();
    }
    {
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl, { anzahl: [2], unterschrieben: false, langerText: lang });
      await oeffne(page, baseUrl, id, 2);
      assert.equal(await karte(page, 0).locator('.fotoliste li .foto-kachel').first().evaluate((e) => e.tagName), 'BUTTON', 'im Entwurf ist die Kachel ein Knopf');
      const zweit = await context.newPage();
      zweit.setDefaultTimeout(15000);
      await zweit.goto(`${baseUrl}#protokoll/${id}`);
      await zweit.locator('#maengelliste .mangel').first().waitFor();
      await zweit.waitForFunction(() => document.querySelectorAll('#maengelliste .mangel')[0].querySelectorAll('.fotoliste li').length === 2);
      await pruefeLesen(zweit, 'zweites Fenster');
      await context.close();
    }

    // ==== (6) Viele Fotos: 20 Kacheln laden, die Seite bleibt bedienbar, das letzte Foto lässt sich öffnen
    {
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl, { anzahl: [20], unterschrieben: false });
      const t0 = Date.now();
      await oeffne(page, baseUrl, id, 20);
      const dauer = Date.now() - t0;
      assert.ok(dauer < 12000, `20 Vorschauen brauchen ${dauer} ms`);
      assert.equal(await karte(page, 0).locator('.foto-neu').count(), 2);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await karte(page, 0).locator('.fotoliste li').nth(19).scrollIntoViewIfNeeded();
      const b = await oeffneFotoBlatt(page, 0, 19);
      assert.equal((await b.locator('h2').textContent()).trim(), 'Fotos 20');
      await b.locator('.foto-gross img').waitFor();
      await schliesseFotoBlatt(page);
      assert.equal((await fokus(page)).kachel, 'foto-20');
      await context.close();
    }

    // ==== (6b) Handy quer (844 × 390): das Hochformat-Foto im Blatt bleibt in seinem Kasten, Feld und «Foto entfernen» sind erreichbar
    {
      const { context, page } = await neueSeite(browser, { breite: 844, hoehe: 390 });
      const id = await seed(page, baseUrl, { anzahl: [2], unterschrieben: false });
      await oeffne(page, baseUrl, id, 2);
      const b = await oeffneFotoBlatt(page, 0, 1); // foto-2 steht im Hochformat
      await b.locator('.foto-gross img').waitFor();
      await page.waitForFunction(() => !document.querySelector('dialog.foto-blatt').classList.contains('neu'));
      const m = await b.evaluate((d) => { const i = d.querySelector('.foto-gross img').getBoundingClientRect(); const k = d.querySelector('.foto-gross').getBoundingClientRect(); const kopf = d.querySelector('.dialog-kopf').getBoundingClientRect(); return { h: i.height, imKasten: i.top >= k.top - 0.5 && i.bottom <= k.bottom + 0.5, unterKopf: k.top >= kopf.bottom - 0.5, vh: innerHeight }; });
      assert.ok(m.imKasten && m.unterKopf && m.h <= 0.4 * m.vh + 1, `Handy quer: ${JSON.stringify(m)}`);
      await b.locator('#dlg-foto-entfernen').scrollIntoViewIfNeeded();
      assert.equal(await b.locator('#dlg-foto-entfernen').isVisible(), true);
      await context.close();
    }

    // ==== (7) Doppeltipp auf «Foto entfernen»: in den ersten 400 ms nach dem Öffnen geschieht nichts, danach wirkt der Knopf
    {
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl, { anzahl: [2], unterschrieben: false });
      await oeffne(page, baseUrl, id, 2);
      await schildWeg(page);
      await karte(page, 0).locator('.fotoliste li .foto-kachel').first().click();
      const b = fotoBlatt(page);
      await b.waitFor();
      // Das Blatt fährt 180 ms lang ein: erst danach (noch innerhalb der 400 ms) die Stelle des Knopfs messen und antippen
      await page.waitForFunction(() => !document.querySelector('dialog.foto-blatt')?.classList.contains('neu'));
      const k = await b.locator('#dlg-foto-entfernen').boundingBox();
      assert.ok(await page.evaluate(() => Boolean(document.querySelector('dialog.foto-blatt.schutz'))), 'Testaufbau: der Schutz muss noch wirken');
      await page.touchscreen.tap(Math.round(k.x + k.width / 2), Math.round(k.y + k.height / 2)); // frühes Tippen auf die Stelle des Knopfs
      await page.waitForTimeout(150);
      assert.equal(await fotoBlatt(page).count(), 1, 'Blatt nach frühem Tippen geschlossen');
      assert.equal(await karte(page, 0).locator('.fotoliste li').count(), 2, 'Foto durch frühes Tippen entfernt');
      await page.waitForTimeout(600);
      await b.locator('#dlg-foto-entfernen').click();
      await page.locator('dialog.foto-blatt').waitFor({ state: 'detached' });
      assert.equal(await karte(page, 0).locator('.fotoliste li').count(), 1);
      await context.close();
    }

    // ==== (8) Ohne <dialog> (sehr alte Geräte): Kacheln ohne Knopf, Aufnahme-Kacheln bleiben
    {
      const { context, page } = await neueSeite(browser, { ohneDialog: true });
      const id = await seed(page, baseUrl, { anzahl: [2], unterschrieben: false });
      await oeffne(page, baseUrl, id, 2);
      assert.equal(await karte(page, 0).locator('.fotoliste li .foto-kachel').first().evaluate((e) => e.tagName), 'DIV');
      assert.equal(await karte(page, 0).locator('.foto-neu').count(), 2, 'Aufnahme-Kacheln brauchen kein <dialog>');
      await context.close();
    }
  },
};
