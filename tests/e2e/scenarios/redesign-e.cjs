// CI-Redesign Phase E (Auslieferung 1): Mängelliste als Lesekarten (Spec 5.11, Screen 04), Bearbeiten und Erfassen im Blatt.
// Gemessen wird am gerenderten Dokument. Alle Daten sind erfunden.
const assert = require('node:assert/strict');
const path = require('node:path');
const { blatt, karte, karten, klickeNeuerMangel, leseMangel, neuerMangel, oeffneBearbeiten, schildWeg, uebernehmen, verwirfBlatt } = require('../lib/maengel.cjs');

const LILA = 'rgb(80, 54, 137)';
const SCHWARZ = 'rgb(16, 16, 17)';
const WEISS = 'rgb(231, 230, 230)';
const TEXT2 = 'rgb(85, 84, 84)';
const FOTO = path.resolve(__dirname, '../../fixtures/exif6_4000x3000.jpg');

async function neueSeite(browser, { breite = 390, hoehe = 844, touch = true, test = {}, ohneDialog = false } = {}) {
  const context = await browser.newContext({ viewport: { width: breite, height: hoehe }, serviceWorkers: 'block', ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.addInitScript((t) => { window.__uebergabeTest = { autosaveMs: 150, flushMs: 1000, ...t }; }, test);
  if (ohneDialog) await page.addInitScript(() => { Object.defineProperty(window, 'HTMLDialogElement', { value: undefined, configurable: true }); });
  return { context, page };
}

// Legt ein Protokoll mit drei Mängeln an (alle Werte erfunden) und gibt die ID zurück
async function seed(page, baseUrl, { unterschrieben = false, abgeschlossen = false, fotos = false, unvollstaendig = false } = {}) {
  await page.goto(baseUrl);
  return page.evaluate(async (o) => {
    const { createDb } = await import('./js/db.js');
    const fx = await import('./tests/fixtures/beispiel.js');
    const { fuegeMangelHinzu, fuegeMangelZurPositionHinzu, setzeZeile, setzeStatus, loescheUnterschriften } = await import('./js/protokoll.js');
    const { schliesseAb } = await import('./js/abschluss.js');
    let p = fx.leeresProtokoll(new Date(2026, 11, 17, 9, 30));
    p.fields.messe = 'Probemesse 2027';
    setzeStatus(p, 'A04', 'warn');
    const m1 = fuegeMangelZurPositionHinzu(p, { gewerk: 'A', position: 'A04', ort: 'Rückwand links', text: 'Kratzer im Lack, ca. 20 cm.', prio: '2', frist: '8.1.2027', verantw: 'EVENOMENT AG' });
    fuegeMangelHinzu(p, { gewerk: 'Sonstiges (Teppich)', text: 'Teppichkante steht hoch.', verantw: 'Michael Leu, 079 333 21 16' });
    const m2 = p.maengel[1];
    setzeZeile(p, 'maengel', m2.id, 'erledigt', '12.1.2027');
    setzeZeile(p, 'maengel', m2.id, 'visum', 'ML');
    fuegeMangelHinzu(p, {});
    if (o.fotos) p.maengel[2].fotos = [{ id: 'foto-1', bytes: 3, breite: 400, hoehe: 300 }];
    // Ein Mangel aus einer fremden Datei: ohne die Schlüssel verantw, erledigt, visum, mit Leerzeichen im Gewerk
    if (o.unvollstaendig) {
      delete p.maengel[2].verantw;
      delete p.maengel[2].erledigt;
      delete p.maengel[2].visum;
      p.maengel[2].gewerk = '   ';
      p.maengel[2].ort = 'Halle 3';
    }
    if (!o.unterschrieben) loescheUnterschriften(p);
    else {
      const f2 = fx.beispielProtokoll(new Date(2026, 11, 17, 9, 30));
      p.sigE = f2.sigE;
      p.sigK = f2.sigK;
    }
    void m1;
    const db = createDb();
    if (o.abgeschlossen) {
      p = schliesseAb(p, new Date(2026, 11, 17, 10, 0));
      await db.speichereAbschluss(p, { data: new TextEncoder().encode('%PDF-1.4 x').buffer, name: 'x.pdf', bytes: 10, erstellt: p.lockedAt });
    } else {
      await db.speichere(p);
    }
    if (o.fotos) await db.speichereFoto({ id: 'foto-1', protokollId: p.id, mangelId: p.maengel[2].id, data: new Uint8Array([1, 2, 3]).buffer, bytes: 3, typ: 'image/jpeg' });
    db.schliesse();
    return p.id;
  }, { unterschrieben, abgeschlossen, fotos, unvollstaendig });
}

const oeffne = async (page, baseUrl, id) => {
  await page.goto(`${baseUrl}#protokoll/${id}`);
  await page.locator('#maengelliste .mangel').first().waitFor();
};
const gespeichert = (page) => page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
const stand = (page) =>
  page.evaluate(async () => {
    const { createDb } = await import('./js/db.js');
    const db = createDb();
    try {
      const p = await db.ladeAktuellenEntwurf();
      return { maengel: p.maengel.map((m) => ({ gewerk: m.gewerk, position: m.position, ort: m.ort, text: m.text, prio: m.prio, frist: m.frist, verantw: m.verantw, erledigt: m.erledigt, visum: m.visum, fotos: (m.fotos ?? []).length })), unterschriften: [Boolean(p.sigK?.bild), Boolean(p.sigE?.bild)], ids: p.maengel.map((m) => m.id) };
    } finally {
      db.schliesse();
    }
  });
const warteStand = async (page, fn, text) => {
  for (let i = 0; i < 40; i++) {
    const s = await stand(page);
    if (fn(s)) return s;
    await page.waitForTimeout(100);
  }
  assert.fail(text);
};
const stil = (page, sel, eig) => page.locator(sel).first().evaluate((e, p) => getComputedStyle(e)[p], eig);
const angaben = (page, nr) => karte(page, nr).locator('.m-angabe').evaluateAll((l) => l.map((e) => e.textContent));

// Der Stift mit Fokus liegt ganz im Bild und nicht unter Kopf- oder Fussleiste (am Handy)
const stiftImBlick = (page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    const r = a.getBoundingClientRect();
    const oben = document.querySelector('.p-chrome')?.getBoundingClientRect().bottom ?? 0;
    const unten = document.querySelector('.fussleiste')?.getBoundingClientRect().top ?? innerHeight;
    const mitte = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return a.classList.contains('m-bearbeiten') && r.top >= oben - 0.5 && r.bottom <= unten + 0.5 && (mitte === a || a.contains(mitte));
  });
const titelDesFokus = (page) => page.evaluate(() => document.activeElement?.closest('.mangel')?.querySelector('.m-titel')?.textContent ?? null);

module.exports = {
  name: 'redesign-e',
  async run({ browser, baseUrl, root }) {
    const { PRIORITAETEN } = await import(require('node:url').pathToFileURL(`${root}/js/schema.js`).href);
    // ==== (a) Lesekarten bei 390 × 844 (Screen 04)
    {
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl);
      await oeffne(page, baseUrl, id);
      assert.equal(await karten(page).count(), 3);
      const k1 = karte(page, 0);
      assert.equal(await k1.evaluate((e) => e.tagName), 'ARTICLE');
      const titelId = await k1.getAttribute('aria-labelledby');
      assert.equal(await page.locator(`#${titelId}`).textContent(), 'Mangel 1');
      assert.equal(await page.locator(`#${titelId}`).evaluate((e) => e.tagName), 'H3');
      // Prioritäts-Feld: 32 × 32, Schwarz, Ziffer Reem Kufi 18; ohne Priorität leer und für Screenreader nicht da
      const p1 = await k1.locator('.m-prio').evaluate((e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return { w: r.width, h: r.height, bg: s.backgroundColor, farbe: s.color, f: s.fontFamily, fs: s.fontSize, text: e.textContent, rolle: e.getAttribute('role'), name: e.getAttribute('aria-label') }; });
      assert.deepEqual([p1.w, p1.h, p1.bg, p1.farbe, p1.fs, p1.text, p1.rolle, p1.name], [32, 32, SCHWARZ, WEISS, '18px', '2', 'img', 'Priorität 2']);
      assert.match(p1.f, /Reem Kufi/);
      const leer = await karte(page, 1).locator('.m-prio').evaluate((e) => ({ klasse: e.className, text: e.textContent, versteckt: e.getAttribute('aria-hidden'), rand: getComputedStyle(e).borderTopStyle }));
      assert.deepEqual(leer, { klasse: 'm-prio leer', text: '', versteckt: 'true', rand: 'dashed' });
      // Titel Lila Reem Kufi 16, Stift 44 × 44 mit Rahmen 2 px und Namen
      const t = await k1.locator('.m-titel').evaluate((e) => { const s = getComputedStyle(e); return { farbe: s.color, f: s.fontFamily, fs: s.fontSize, gross: s.textTransform }; });
      assert.deepEqual([t.farbe, t.fs, t.gross], [LILA, '16px', 'uppercase']);
      assert.equal(await k1.locator('.m-titel').evaluate((e) => getComputedStyle(e).letterSpacing), '0.64px', 'Zeichenabstand des Titels (Screen 04: .04em)');
      // Gewerk/Ort und Beschreibung gehören zusammen (Abstand 4)
      const gruppe = await k1.evaluate((e) => { const o = e.querySelector('.m-ort').getBoundingClientRect(); const t2 = e.querySelector('.m-text').getBoundingClientRect(); return t2.top - o.bottom; });
      assert.ok(Math.abs(gruppe - 4) <= 1, `Abstand zwischen Ort und Beschreibung ${gruppe} px`);
      assert.match(t.f, /Reem Kufi/);
      const stift = await k1.locator('.m-bearbeiten').evaluate((e) => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, rand: getComputedStyle(e).borderTopWidth, name: e.getAttribute('aria-label'), symbol: e.querySelectorAll('svg').length }; });
      assert.deepEqual(stift, { w: 44, h: 44, rand: '2px', name: 'Mangel 1 bearbeiten', symbol: 1 });
      assert.equal(await karte(page, 2).locator('.m-bearbeiten').getAttribute('aria-label'), 'Mangel 3 bearbeiten');
      // Gewerk und Ort, Beschreibung, Angaben mit fettem Etikett, leere Angaben fehlen
      assert.equal(await k1.locator('.m-ort').textContent(), 'A Messebau / Konstruktion, Rückwand links');
      assert.equal(await stil(page, '#maengelliste .mangel .m-ort', 'fontSize'), '12.8px');
      assert.equal(await k1.locator('.m-text').textContent(), 'Kratzer im Lack, ca. 20 cm.');
      assert.equal(await stil(page, '#maengelliste .mangel .m-text', 'fontSize'), '16px');
      assert.deepEqual(await angaben(page, 0), ['Frist (Datum / Zeit): 8.1.2027', 'Verantwortlich: EVENOMENT AG']);
      assert.deepEqual(await angaben(page, 1), ['Verantwortlich: Michael Leu, 079 333 21 16', 'Erledigt am: 12.1.2027', 'Sichtvermerk (Kürzel): ML']);
      assert.deepEqual(await angaben(page, 2), ['Verantwortlich: EVENOMENT AG']);
      assert.equal(await karte(page, 1).locator('.m-ort').textContent(), 'Sonstiges (Teppich)', 'freier Text als Gewerk');
      assert.equal(await karte(page, 2).locator('.m-ort').count(), 0, 'leerer Ort und Gewerk');
      assert.equal(await karte(page, 2).locator('.m-text').count(), 0, 'leere Beschreibung');
      const etikett = await k1.locator('.m-angabe b').first().evaluate((e) => { const s = getComputedStyle(e); return [s.fontWeight, s.color, s.fontSize]; });
      assert.deepEqual(etikett, ['700', SCHWARZ, '12.8px']);
      assert.equal(await stil(page, '#maengelliste .mangel .m-angabe', 'color'), TEXT2);
      // Mehrzeilige Beschreibung bleibt mehrzeilig
      assert.equal(await stil(page, '#maengelliste .mangel .m-text', 'whiteSpace'), 'pre-wrap');
      // In der Karte steht kein Eingabefeld ausser den (unsichtbaren) Dateifeldern für Kamera und Galerie
      assert.equal(await karten(page).locator('input:not([type=file]), select, textarea').count(), 0, 'Eingabefelder in der Lesekarte');
      // Weisse Karte, Innenabstand 15
      const k = await k1.evaluate((e) => { const s = getComputedStyle(e); return [s.backgroundColor, s.paddingLeft, s.paddingTop]; });
      assert.deepEqual(k, ['rgb(255, 255, 255)', '15px', '15px']);
      // «+ Mangel erfassen» steht unter der Liste
      assert.equal((await page.locator('#knopf-neuer-mangel').textContent()).trim(), '+ Mangel erfassen');
      await context.close();
    }
    {
      // Erzwungene Farben: auch das gefüllte Prioritäts-Feld behält seinen Kasten
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', forcedColors: 'active', hasTouch: true, isMobile: true });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      const id = await seed(page, baseUrl);
      await oeffne(page, baseUrl, id);
      const rand = await karte(page, 0).locator('.m-prio').evaluate((e) => [getComputedStyle(e).borderTopStyle, getComputedStyle(e).borderTopWidth]);
      assert.deepEqual(rand, ['solid', '2px'], 'Prioritäts-Feld bei erzwungenen Farben ohne Kasten');
      await context.close();
    }

    // ==== (b) Bearbeiten im Blatt: Werte, Übernehmen schreibt, Schliessen verwirft, Esc fängt geänderte Werte ab
    {
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl);
      await oeffne(page, baseUrl, id);
      const b = await oeffneBearbeiten(page, 1); // «Mangel 2»: freies Gewerk, Erledigt, Sichtvermerk
      assert.equal(await page.locator('#dlg-titel').textContent(), 'Mangel 2');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'dlg-titel', 'Fokus beim Bearbeiten nicht auf dem Titel (die Tastatur soll zu bleiben)');
      assert.equal(await page.getByRole('dialog', { name: 'Mangel 2' }).count(), 1);
      // Werte aus dem Mangel, freies Gewerk als «Andere»
      assert.equal(await b.locator('#dlg-gewerk').inputValue(), '__andere__');
      assert.equal(await b.locator('#dlg-gewerk-text').inputValue(), 'Sonstiges (Teppich)');
      assert.equal(await b.locator('#dlg-text').inputValue(), 'Teppichkante steht hoch.');
      assert.equal(await b.locator('#dlg-verantw').inputValue(), 'Michael Leu, 079 333 21 16');
      assert.equal(await b.locator('#dlg-erledigt').inputValue(), '12.1.2027');
      assert.equal(await b.locator('#dlg-visum').inputValue(), 'ML');
      assert.equal(await b.locator('.prio-kachel input:checked').count(), 0);
      assert.equal(await b.locator('.dialog-hinweis').count(), 0, 'Hinweisbox beim Bearbeiten');
      assert.equal(await b.locator('#dlg-entfernen').count(), 1);
      // «Entfernen» steht links am Ende, mindestens 24 px über dem Knopfbereich (nicht neben «Mangel übernehmen» zu verwechseln)
      const entf = await page.evaluate(() => { const i = document.querySelector('.dialog-inhalt'); i.scrollTop = i.scrollHeight; const k = document.querySelector('.mangel-dialog .knopfzeile').getBoundingClientRect(); const e = document.querySelector('#dlg-entfernen').getBoundingClientRect(); const o = document.querySelector('#dlg-ort').getBoundingClientRect(); return { zu: k.top - e.bottom, links: e.left - o.left }; });
      assert.ok(entf.zu >= 24 && Math.abs(entf.links) <= 1, `«Entfernen»: ${JSON.stringify(entf)}`);
      await page.evaluate(() => { document.querySelector('.dialog-inhalt').scrollTop = 0; });
      // «Erledigt am» und «Sichtvermerk» nebeneinander
      const [e, v] = await page.evaluate(() => ['#dlg-erledigt', '#dlg-visum'].map((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width }; })); // in einem Zug: das Blatt fährt noch ein
      assert.ok(Math.abs(e.y - v.y) <= 1 && v.x > e.x + e.width, `Erledigt am und Sichtvermerk nicht nebeneinander: ${JSON.stringify([e, v])}`);
      // Verwerfen: Änderung, Schliessen-Symbol, nichts hat sich verändert
      await b.locator('#dlg-ort').fill('verworfen');
      await verwirfBlatt(page);
      assert.equal(await karte(page, 1).locator('.m-ort').textContent(), 'Sonstiges (Teppich)');
      // Esc ohne Änderung schliesst sofort, mit Änderung erst beim zweiten Mal
      await oeffneBearbeiten(page, 1);
      await page.keyboard.press('Escape');
      await blatt(page).waitFor({ state: 'detached' });
      await schildWeg(page);
      await oeffneBearbeiten(page, 1);
      await page.locator('#dlg-ort').fill('Eingang');
      await page.keyboard.press('Escape');
      assert.equal(await blatt(page).count(), 1, 'Esc verwirft geänderte Werte beim ersten Mal');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'dlg-uebernehmen');
      await page.keyboard.press('Escape');
      await blatt(page).waitFor({ state: 'detached' });
      await schildWeg(page);
      assert.equal(await karte(page, 1).locator('.m-ort').textContent(), 'Sonstiges (Teppich)', 'Esc hat Änderungen übernommen');
      // Übernehmen schreibt alle Felder, die Karte und die Datenbank folgen
      const b2 = await oeffneBearbeiten(page, 1);
      await b2.locator('#dlg-gewerk').selectOption('C');
      await b2.locator('#dlg-ort').fill('Eingang');
      await b2.locator('.prio-kachel input[value="3"]').check();
      await b2.locator('#dlg-frist').fill('vor Messebeginn');
      await b2.locator('#dlg-verantw').selectOption('Kunde');
      await b2.locator('#dlg-erledigt').fill('15.1.2027');
      await b2.locator('#dlg-visum').fill('MK');
      await uebernehmen(page);
      assert.equal(await karte(page, 1).locator('.m-ort').textContent(), 'C Mobiliar, Eingang');
      assert.equal(await karte(page, 1).locator('.m-prio').textContent(), '3');
      assert.deepEqual(await angaben(page, 1), ['Frist (Datum / Zeit): vor Messebeginn', 'Verantwortlich: Kunde', 'Erledigt am: 15.1.2027', 'Sichtvermerk (Kürzel): MK']);
      assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('m-bearbeiten') && document.activeElement.closest('.mangel').querySelector('.m-titel').textContent), 'Mangel 2', 'Fokus nicht am Stift der Karte');
      const s = await warteStand(page, (x) => x.maengel[1].ort === 'Eingang', 'Änderung nicht gespeichert');
      assert.deepEqual(s.maengel[1], { gewerk: 'C', position: undefined, ort: 'Eingang', text: 'Teppichkante steht hoch.', prio: '3', frist: 'vor Messebeginn', verantw: 'Kunde', erledigt: '15.1.2027', visum: 'MK', fotos: 0 });
      assert.deepEqual([s.maengel[0].ort, s.maengel[2].ort], ['Rückwand links', ''], 'andere Mängel verändert');
      // Der Wert im Blatt entspricht dem gespeicherten (leseMangel öffnet das Blatt und verwirft es)
      assert.deepEqual(await leseMangel(page, 1), { gewerk: 'C', ort: 'Eingang', text: 'Teppichkante steht hoch.', prio: '3', frist: 'vor Messebeginn', verantw: 'Kunde', erledigt: '15.1.2027', visum: 'MK' });
      await context.close();
    }

    // ==== (b2) Mangel mit Position: das Gewerk bleibt Text, die Marke der Checkliste bleibt «Mangel erfasst»
    {
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl);
      await oeffne(page, baseUrl, id);
      const b = await oeffneBearbeiten(page, 0);
      assert.equal(await b.locator('#dlg-gewerk').count(), 0, 'Gewerk mit Position ist änderbar');
      assert.deepEqual(await b.locator('.dialog-kontext').allTextContents(), ['Gewerk: A Messebau / Konstruktion', 'Position: Decke / Blenden / Abhängungen']);
      // Die Priorität des Mangels ist sichtbar vorgewählt: Kachel, Erklärung und Name des gewählten Radio-Knopfs
      assert.equal(await b.locator('.prio-kachel.gewaehlt').count(), 1);
      assert.equal(await b.locator('.prio-kachel.gewaehlt .nr').textContent(), '2');
      assert.equal(await b.locator('.prio-kachel.gewaehlt').evaluate((e) => getComputedStyle(e).backgroundColor), SCHWARZ);
      assert.equal(await b.locator('.prio-erklaerung').textContent(), PRIORITAETEN[1].text);
      assert.equal(await b.getByRole('radio', { checked: true }).getAttribute('aria-label'), `2, ${PRIORITAETEN[1].text}`);
      await b.locator('#dlg-text').fill('Kratzer im Lack, 30 cm.');
      await uebernehmen(page);
      assert.equal(await karte(page, 0).locator('.m-text').textContent(), 'Kratzer im Lack, 30 cm.');
      const gA = page.locator('.gewerk[data-code="A"]');
      if (!(await gA.evaluate((e) => e.classList.contains('open')))) await gA.locator('h3 .titel').click();
      assert.equal(await gA.locator('[data-id="A04"] .mangelmarke').textContent(), 'Mangel erfasst');
      await context.close();
    }

    // ==== (c) «+ Mangel erfassen» öffnet das Blatt ohne Position, erst «Mangel übernehmen» legt etwas an
    {
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl);
      await oeffne(page, baseUrl, id);
      await klickeNeuerMangel(page);
      const b = blatt(page);
      await b.waitFor();
      assert.equal(await page.locator('#dlg-titel').textContent(), 'Mangel erfassen');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'dlg-ort');
      assert.equal(await b.locator('#dlg-gewerk').inputValue(), '', 'Gewerk vorgewählt');
      assert.equal(await b.locator('#dlg-gewerk option').last().textContent(), 'Andere, von Hand eintragen');
      assert.equal(await b.locator('#dlg-erledigt').count(), 0, '«Erledigt am» beim Erfassen');
      assert.equal(await b.locator('#dlg-visum').count(), 0);
      assert.equal(await b.locator('#dlg-entfernen').count(), 0);
      assert.equal(await b.locator('.dialog-hinweis').count(), 0, 'Hinweisbox in der Mängelliste');
      assert.equal(await b.locator('.prio-kachel input:checked').count(), 0);
      assert.equal(await b.locator('#dlg-verantw').inputValue(), 'EVENOMENT AG');
      assert.equal(await karten(page).count(), 3, 'Mangel entsteht schon beim Öffnen');
      // Schliessen legt nichts an
      await verwirfBlatt(page);
      assert.equal(await karten(page).count(), 3);
      // Erfassen mit freiem Gewerk
      const nr = await neuerMangel(page, async (f) => {
        await f('gewerk').selectOption({ label: 'Andere, von Hand eintragen' });
        await f('gewerk-text').fill('Sonstiges (Vitrine)');
        await f('ort').fill('Eingang');
        await f('text').fill('Glas gesprungen');
        await f.prio('1').check();
        await f('frist').fill('vor Messebeginn');
      });
      assert.equal(nr, 3);
      assert.equal(await karten(page).count(), 4);
      assert.equal(await karte(page, 3).locator('.m-titel').textContent(), 'Mangel 4');
      assert.equal(await karte(page, 3).locator('.m-ort').textContent(), 'Sonstiges (Vitrine), Eingang');
      assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('m-bearbeiten') && document.activeElement.closest('.mangel').querySelector('.m-titel').textContent), 'Mangel 4', 'Fokus nicht am Stift der neuen Karte');
      assert.equal(await stiftImBlick(page), true, 'neue Karte nicht im Blick (unter Kopf- oder Fussleiste)');
      const s = await warteStand(page, (x) => x.maengel.length === 4, 'Mangel nicht gespeichert');
      assert.deepEqual(s.maengel[3], { gewerk: 'Sonstiges (Vitrine)', position: undefined, ort: 'Eingang', text: 'Glas gesprungen', prio: '1', frist: 'vor Messebeginn', verantw: 'EVENOMENT AG', erledigt: '', visum: '', fotos: 0 });
      // Ein Mangel ohne jede Eingabe lässt sich ebenfalls anlegen (wie bisher die leere Karte)
      await neuerMangel(page);
      assert.equal(await karten(page).count(), 5);
      // Zwei Klicks im selben Augenblick legen nur einen Mangel an
      await klickeNeuerMangel(page);
      await blatt(page).waitFor();
      await page.evaluate(() => { const k = document.querySelector('#dlg-uebernehmen'); k.click(); k.click(); });
      await blatt(page).waitFor({ state: 'detached' });
      await schildWeg(page);
      assert.equal(await karten(page).count(), 6, 'zwei Mängel durch zwei Klicks');
      await context.close();
    }

    // ==== (d) Entfernen im Blatt: mit und ohne Fotos, Rückfrage, Marke der Position, Fokus
    {
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl, { fotos: true });
      await oeffne(page, baseUrl, id);
      // Mangel 3 hat ein Foto: Rückfrage, «Abbrechen» lässt das Blatt offen und alles stehen
      let frage = null;
      page.once('dialog', (d) => { frage = d.message(); d.dismiss(); });
      await oeffneBearbeiten(page, 2);
      await blatt(page).locator('#dlg-entfernen').click();
      assert.equal(frage, 'Dieser Mangel hat Fotos. Mangel samt Fotos entfernen?');
      await page.waitForTimeout(300);
      assert.equal(await blatt(page).count(), 1, 'Blatt nach abgelehnter Rückfrage zu');
      assert.equal(await karten(page).count(), 3);
      await verwirfBlatt(page);
      // Mangel 1 (hat eine Position, kein Foto): ohne Rückfrage entfernen, die Marke der Position zeigt wieder «Mangel erfassen»
      let fragen = 0;
      page.on('dialog', (d) => { fragen += 1; d.accept(); });
      await oeffneBearbeiten(page, 0);
      await blatt(page).locator('#dlg-entfernen').click();
      await blatt(page).waitFor({ state: 'detached' });
      await schildWeg(page);
      assert.equal(fragen, 0, 'Rückfrage ohne Fotos');
      assert.equal(await karten(page).count(), 2);
      assert.equal(await karte(page, 0).locator('.m-titel').textContent(), 'Mangel 1', 'Nummern laufen nicht nach');
      assert.equal(await titelDesFokus(page), 'Mangel 1', 'Fokus nach dem Entfernen nicht am Stift der Karte an derselben Stelle');
      assert.equal(await stiftImBlick(page), true, 'Stift nach dem Entfernen nicht im Blick');
      const gA = page.locator('.gewerk[data-code="A"]');
      if (!(await gA.evaluate((e) => e.classList.contains('open')))) await gA.locator('h3 .titel').click();
      assert.equal(await gA.locator('[data-id="A04"] .mangelmarke button').textContent(), 'Mangel erfassen', 'Marke der Position nach dem Entfernen');
      // Mangel 2 (letzter, mit Foto): mit Rückfrage entfernen, der Fokus geht an den Stift der vorherigen Karte
      await oeffneBearbeiten(page, 1);
      await blatt(page).locator('#dlg-entfernen').click();
      await blatt(page).waitFor({ state: 'detached' });
      await schildWeg(page);
      assert.equal(fragen, 1, 'Rückfrage bei Mangel mit Foto');
      assert.equal(await karten(page).count(), 1);
      assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('m-bearbeiten') && document.activeElement.closest('.mangel').querySelector('.m-titel').textContent), 'Mangel 1');
      // Der letzte Mangel: der Fokus geht an «+ Mangel erfassen»
      await oeffneBearbeiten(page, 0);
      await blatt(page).locator('#dlg-entfernen').click();
      await blatt(page).waitFor({ state: 'detached' });
      await schildWeg(page);
      assert.equal(await karten(page).count(), 0);
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'knopf-neuer-mangel');
      const s = await warteStand(page, (x) => x.maengel.length === 0, 'Entfernen nicht gespeichert');
      assert.deepEqual(s.maengel, []);
      await context.close();
    }

    // ==== (e) Unterschriften-Regel: eine einzige Rückfrage beim Übernehmen, abgebrochen ändert sich nichts
    {
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl, { unterschrieben: true });
      await oeffne(page, baseUrl, id);
      assert.deepEqual((await stand(page)).unterschriften, [true, true]);
      const fragen = [];
      let antwort = 'dismiss';
      page.on('dialog', (d) => { fragen.push(d.message()); d[antwort](); });
      // Öffnen und Bearbeiten ohne Änderung fragt nichts
      await oeffneBearbeiten(page, 0);
      await uebernehmen(page);
      assert.deepEqual(fragen, [], 'Rückfrage ohne Änderung');
      // Mehrere Felder ändern: nur eine Rückfrage, abgebrochen
      const b = await oeffneBearbeiten(page, 0);
      await b.locator('#dlg-ort').fill('Seitenwand');
      await b.locator('#dlg-text').fill('Dellen');
      await b.locator('.prio-kachel input[value="3"]').check();
      await uebernehmen(page);
      assert.deepEqual(fragen, ['Eine Änderung löscht beide Unterschriften. Fortfahren?'], 'genau eine Rückfrage');
      assert.equal(await karte(page, 0).locator('.m-ort').textContent(), 'A Messebau / Konstruktion, Rückwand links', 'abgelehnte Änderung wurde übernommen');
      assert.equal(await titelDesFokus(page), 'Mangel 1', 'Fokus nach abgebrochener Rückfrage nicht am Stift der Karte');
      // «+ Mangel erfassen» (Liste) mit abgelehnter Rückfrage: nichts entsteht, der Fokus geht zum Knopf
      await klickeNeuerMangel(page);
      await blatt(page).locator('#dlg-ort').fill('x');
      await uebernehmen(page);
      assert.equal(await karten(page).count(), 3);
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'knopf-neuer-mangel', 'Fokus nach abgelehnter Rückfrage im Modus «neu»');
      assert.equal(await blatt(page).count(), 0);
      assert.deepEqual((await stand(page)).unterschriften, [true, true]);
      // Angenommen: Änderung gilt, Unterschriften sind gelöscht, der Hinweis steht da
      antwort = 'accept';
      const b2 = await oeffneBearbeiten(page, 0);
      await b2.locator('#dlg-ort').fill('Seitenwand');
      await uebernehmen(page);
      assert.deepEqual(fragen, Array(3).fill('Eine Änderung löscht beide Unterschriften. Fortfahren?'), 'eine Rückfrage je Versuch (Bearbeiten abgelehnt, Neu abgelehnt, Bearbeiten angenommen)');
      assert.equal(await karte(page, 0).locator('.m-ort').textContent(), 'A Messebau / Konstruktion, Seitenwand');
      assert.equal(await page.locator('#unterschriften-hinweis').isVisible(), true, 'Hinweis zu den gelöschten Unterschriften fehlt');
      const s = await warteStand(page, (x) => !x.unterschriften[0] && x.maengel[0].ort === 'Seitenwand', 'Stand nicht gesichert');
      assert.deepEqual(s.unterschriften, [false, false]);
      await context.close();
    }

    // ==== (f) Formular neu zeichnen schliesst ein offenes Blatt, das Blatt hält nur Kennungen
    {
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl);
      await oeffne(page, baseUrl, id);
      const b = await oeffneBearbeiten(page, 0);
      await b.locator('#dlg-ort').fill('wird nicht gespeichert');
      page.once('dialog', (d) => d.accept());
      await page.evaluate(() => document.querySelector('.danger button').click()); // «Formular leeren» (zeichnet alles neu)
      await page.locator('#maengelliste .mangel').first().waitFor({ state: 'detached' });
      assert.equal(await blatt(page).count(), 0, 'Blatt steht nach dem Leeren noch da');
      assert.equal(await karten(page).count(), 0);
      await context.close();
    }
    {
      // Ein Foto kommt an, während das Blatt offen ist: «Übernehmen» behält es (es schreibt nur die geänderten Felder)
      const { context, page } = await neueSeite(browser, { test: { fotoVerzoegerungMs: 800 } });
      const id = await seed(page, baseUrl);
      await oeffne(page, baseUrl, id);
      await karte(page, 0).locator('input[type=file]:not([capture])').setInputFiles(FOTO);
      const b = await oeffneBearbeiten(page, 0);
      await b.locator('#dlg-text').fill('Kratzer, 25 cm.');
      await page.waitForFunction(() => document.querySelector('#maengelliste .mangel .fotoliste li'), null, { timeout: 8000 });
      await uebernehmen(page);
      assert.equal(await karte(page, 0).locator('.m-text').textContent(), 'Kratzer, 25 cm.');
      const s = await warteStand(page, (x) => x.maengel[0].text === 'Kratzer, 25 cm.', 'Text nicht gespeichert');
      assert.equal(s.maengel[0].fotos, 1, 'das Foto ging beim Übernehmen verloren');
      assert.equal(await karte(page, 0).locator('.fotoliste li').count(), 1);
      await context.close();
    }

    // ==== (d2) Entfernen eines Mangels mit Foto, die Rückfrage zu den Unterschriften wird abgelehnt: alles bleibt, auch das Bild
    {
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl, { unterschrieben: true, fotos: true });
      await oeffne(page, baseUrl, id);
      const fragen = [];
      page.on('dialog', (d) => { fragen.push(d.message()); if (fragen.length === 1) d.accept(); else d.dismiss(); });
      await oeffneBearbeiten(page, 2);
      await blatt(page).locator('#dlg-entfernen').click();
      await blatt(page).waitFor({ state: 'detached' });
      await schildWeg(page);
      assert.deepEqual(fragen, ['Dieser Mangel hat Fotos. Mangel samt Fotos entfernen?', 'Eine Änderung löscht beide Unterschriften. Fortfahren?']);
      assert.equal(await karten(page).count(), 3, 'Mangel trotz abgelehnter Rückfrage entfernt');
      assert.equal(await titelDesFokus(page), 'Mangel 3', 'Fokus nach abgelehnter Rückfrage nicht am Stift des Mangels');
      assert.deepEqual((await stand(page)).unterschriften, [true, true]);
      await page.waitForTimeout(1500); // länger als die Sicherung (flushMs 1000): ein zu früh gelöschtes Bild wäre jetzt weg
      assert.equal(await page.evaluate(async () => { const { createDb } = await import('./js/db.js'); const db = createDb(); try { return Boolean(await db.ladeFoto('foto-1')); } finally { db.schliesse(); } }), true, 'das Bild wurde trotz abgelehnter Rückfrage gelöscht');
      await context.close();
    }

    // ==== (d3) Ein Mangel aus einer fremden Datei (Schlüssel fehlen, Leerzeichen im Gewerk): Karte, Blatt und Übernehmen laufen
    {
      const { context, page } = await neueSeite(browser);
      const fehler = [];
      page.on('pageerror', (e) => fehler.push(e.message));
      const id = await seed(page, baseUrl, { unterschrieben: true, unvollstaendig: true });
      await oeffne(page, baseUrl, id);
      assert.equal(await karte(page, 2).locator('.m-ort').textContent(), 'Halle 3', 'Gewerk aus Leerzeichen beginnt die Zeile mit einem Komma');
      assert.deepEqual(await angaben(page, 2), [], 'Angaben für fehlende Schlüssel');
      const fragen = [];
      page.on('dialog', (d) => { fragen.push(d.message()); d.accept(); });
      // Öffnen und Übernehmen ohne Änderung: keine Rückfrage, nichts wird geschrieben
      const b = await oeffneBearbeiten(page, 2);
      assert.equal(await b.locator('#dlg-verantw').inputValue(), '', 'fehlendes Verantwortlich wird mit der Vorgabe belegt');
      await uebernehmen(page);
      assert.deepEqual(fragen, [], 'Rückfrage ohne Änderung');
      assert.deepEqual((await stand(page)).unterschriften, [true, true]);
      // Ändern: «Erledigt am» wirft keinen Fehler, die Werte landen im Mangel, Leerzeichen am Rand fallen weg
      const b2 = await oeffneBearbeiten(page, 2);
      await b2.locator('#dlg-ort').fill('  Halle 4  ');
      await b2.locator('#dlg-erledigt').fill('12.1.2027');
      await uebernehmen(page);
      assert.deepEqual(fehler, [], `Fehler im Blatt: ${fehler.join('; ')}`);
      assert.equal(await karte(page, 2).locator('.m-ort').textContent(), 'Halle 4');
      assert.deepEqual(await angaben(page, 2), ['Erledigt am: 12.1.2027']);
      const s = await warteStand(page, (x) => x.maengel[2].erledigt === '12.1.2027', 'Änderung nicht gespeichert');
      assert.equal(s.maengel[2].ort, 'Halle 4');
      await context.close();
    }

    // ==== (d4) Doppeltipp auf «+ Mangel erfassen» in der Fussleiste: der zweite Tipp trifft im neuen Blatt keinen Knopf
    for (const abstand of [150, 250, 350]) {
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl, { unterschrieben: true });
      await oeffne(page, baseUrl, id);
      const dateiwahl = [];
      page.on('filechooser', () => dateiwahl.push(1));
      const fragen = [];
      page.on('dialog', (d) => { fragen.push(d.message()); d.dismiss(); });
      await page.evaluate(() => document.querySelector('section#maengel').scrollIntoView());
      await page.waitForFunction(() => !document.getElementById('fuss-mangel').hidden);
      const k = await page.locator('#fuss-mangel').boundingBox();
      const x = Math.round(k.x + k.width / 2);
      const y = Math.round(k.y + k.height / 2);
      await page.touchscreen.tap(x, y);
      await page.waitForTimeout(abstand);
      await page.touchscreen.tap(x, y);
      await page.waitForTimeout(600);
      assert.equal(await blatt(page).count(), 1, `Blatt nach dem Doppeltipp zu (${abstand} ms)`);
      assert.equal(await karten(page).count(), 3, 'Mangel durch den zweiten Tipp angelegt');
      assert.deepEqual([dateiwahl.length, fragen.length], [0, 0], 'Kamera oder Rückfrage durch den zweiten Tipp');
      // Nach 400 ms reagieren die Knöpfe wieder
      await blatt(page).locator('#dlg-uebernehmen').click();
      await blatt(page).waitFor({ state: 'detached' });
      await context.close();
    }

    // ==== (g) Nur lesen: abgeschlossen und zweites Fenster ohne Stift und ohne «+ Mangel erfassen»
    {
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl, { abgeschlossen: true });
      await oeffne(page, baseUrl, id);
      assert.equal(await karten(page).count(), 3);
      assert.equal(await page.locator('.m-bearbeiten').count(), 0, 'Stift im abgeschlossenen Protokoll');
      assert.equal(await page.locator('#knopf-neuer-mangel').count(), 0);
      assert.equal(await karte(page, 0).locator('.m-ort').textContent(), 'A Messebau / Konstruktion, Rückwand links', 'Inhalt fehlt im abgeschlossenen Protokoll');
      await context.close();
    }
    {
      const { context, page } = await neueSeite(browser);
      const id = await seed(page, baseUrl);
      await oeffne(page, baseUrl, id);
      assert.equal(await page.locator('.m-bearbeiten').count(), 3);
      const zweit = await context.newPage();
      zweit.setDefaultTimeout(15000);
      await zweit.goto(`${baseUrl}#protokoll/${id}`);
      await zweit.locator('#maengelliste .mangel').first().waitFor();
      assert.equal(await zweit.locator('.m-bearbeiten').count(), 0, 'Stift im zweiten Fenster');
      assert.equal(await zweit.locator('#knopf-neuer-mangel').count(), 0);
      assert.equal(await zweit.locator('#maengelliste .mangel').count(), 3);
      await context.close();
    }

    // ==== (h) Ohne <dialog> (sehr alte Geräte): Lesekarten ohne Stift, kein «+ Mangel erfassen»
    {
      const { context, page } = await neueSeite(browser, { ohneDialog: true });
      const id = await seed(page, baseUrl);
      await oeffne(page, baseUrl, id);
      assert.equal(await karten(page).count(), 3);
      assert.equal(await page.locator('.m-bearbeiten').count(), 0);
      assert.equal(await page.locator('#knopf-neuer-mangel').count(), 0);
      assert.equal(await karte(page, 1).locator('.m-ort').textContent(), 'Sonstiges (Teppich)');
      await context.close();
    }

    // ==== (i) Verantwortlich in eigener Zeile in allen Breiten und Modi, Sammelprüfungen über das Blatt
    for (const [breite, hoehe, touch] of [[390, 844, true], [700, 900, false], [1180, 820, false]]) {
      const { context, page } = await neueSeite(browser, { breite, hoehe, touch });
      const id = await seed(page, baseUrl);
      await oeffne(page, baseUrl, id);
      for (const modus of ['bearbeiten', 'neu']) {
        if (modus === 'bearbeiten') await oeffneBearbeiten(page, 1);
        else await klickeNeuerMangel(page);
        const b = blatt(page);
        await b.waitFor();
        await page.waitForTimeout(250);
        const [ve, fr] = await page.evaluate(() => ['#dlg-verantw', '#dlg-frist'].map((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }));
        assert.ok(ve.y >= fr.y + fr.height && Math.abs(ve.width - fr.width) <= 1 && Math.abs(ve.x - fr.x) <= 1, `Verantwortlich nicht in eigener Zeile (${modus}, ${breite} px)`);
        // Die längsten Namen passen in die Breite der Auswahl (Schrift 16 px)
        const breiteAuswahl = await b.locator('#dlg-verantw').evaluate((s) => { const c = document.createElement('canvas').getContext('2d'); c.font = '16px Inter, sans-serif'; return { feld: s.clientWidth - 20 - 24, laengste: Math.max(...[...s.options].filter((o) => /079/.test(o.text)).map((o) => c.measureText(o.text).width)) }; });
        assert.ok(breiteAuswahl.laengste <= breiteAuswahl.feld, `Name mit Mobilnummer passt nicht in die Auswahl (${modus}, ${breite} px): ${JSON.stringify(breiteAuswahl)}`);
        // Sammelprüfungen: Schrift 16 px, autocomplete aus, Tippflächen 44 px (mit Touch)
        const m = await page.evaluate(() => {
          const felder = [...document.querySelectorAll('.mangel-dialog input:not([type=radio]), .mangel-dialog select, .mangel-dialog textarea')].filter((e) => e.getClientRects().length);
          const knoepfe = [...document.querySelectorAll('.mangel-dialog button, .mangel-dialog .prio-kachel')].filter((e) => e.getClientRects().length);
          return {
            klein: felder.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.id),
            autocomplete: felder.filter((e) => e.tagName !== 'SELECT' && e.getAttribute('autocomplete') !== 'off').map((e) => e.id),
            tippflaechen: [...felder, ...knoepfe].filter((e) => e.getBoundingClientRect().height < 44 - 0.5).map((e) => e.id || e.className),
          };
        });
        assert.deepEqual(m, { klein: [], autocomplete: [], tippflaechen: [] }, `Sammelprüfung im Blatt (${modus}, ${breite} px)`);
        await verwirfBlatt(page);
      }
      await context.close();
    }
  },
};
