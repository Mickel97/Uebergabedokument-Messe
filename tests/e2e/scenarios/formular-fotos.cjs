// Fotos pro Mangel im Formular: Kamera und Galerie, Verkleinern, Vorschau, Bildunterschrift, Entfernen, Fehlerfälle, Bereinigung.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bearbeiteMangel, entferneFoto, entferneMangel, fotoBlatt, karte: mangelKarte, neuerMangel, oeffneFotoBlatt, schliesseFotoBlatt, setzeBildtext } = require('../lib/maengel.cjs');

const EXIF = path.resolve(__dirname, '../../fixtures/exif6_4000x3000.jpg');

async function neueSeite(browser, { autosaveMs = 150 } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  await page.addInitScript((ms) => {
    window.__uebergabeTest = { autosaveMs: ms, flushMs: 1500 };
    // Testbilder im Browser erzeugen (JPEG als Base64), wie Handyfotos mit Rauschen
    window.__bild = async (breite, hoehe, name) => {
      const c = new OffscreenCanvas(breite, hoehe);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#7a8fa6';
      ctx.fillRect(0, 0, breite, hoehe);
      let z = breite * 31 + hoehe;
      const zufall = () => ((z = (z * 1664525 + 1013904223) >>> 0) / 4294967296);
      for (let i = 0; i < 150; i++) {
        ctx.fillStyle = `hsla(${Math.round(zufall() * 360)}, 70%, 50%, 0.8)`;
        ctx.fillRect(breite * zufall() * 0.9, hoehe * zufall() * 0.9, breite * 0.07, hoehe * 0.07);
      }
      const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return { name, mimeType: 'image/jpeg', base64: btoa(s) };
    };
  }, autosaveMs);
  await page.goto(`${process.env.BASE_URL_E2E}#protokoll`);
  await page.locator('#standdaten').waitFor();
  return { context, page };
}

const datei = async (page, breite, hoehe, name) => {
  const b = await page.evaluate(([w, h, n]) => window.__bild(w, h, n), [breite, hoehe, name]);
  return { name: b.name, mimeType: b.mimeType, buffer: Buffer.from(b.base64, 'base64') };
};

const mangelAnlegen = async (page) => {
  await neuerMangel(page);
  return mangelKarte(page, 0);
};

const speicher = (page) =>
  page.evaluate(async () => {
    const { createDb } = await import('./js/db.js');
    const db = createDb();
    try {
      const p = await db.ladeAktuellenEntwurf();
      return { fotos: (p?.maengel ?? []).flatMap((m) => m.fotos ?? []), ids: p ? await db.fotoIds(p.id) : [], protokollId: p?.id, maengel: p?.maengel?.length ?? 0, orte: (p?.maengel ?? []).map((m) => m.ort) };
    } finally {
      db.schliesse();
    }
  });

const warteSpeicher = async (page, bedingung, meldung) => {
  const ende = Date.now() + 15000;
  let s;
  while (Date.now() < ende) {
    s = await speicher(page);
    if (bedingung(s)) return s;
    await page.waitForTimeout(100);
  }
  throw new Error(`${meldung}: ${JSON.stringify({ fotos: s?.fotos?.length, ids: s?.ids?.length })}`);
};

module.exports = {
  name: 'formular-fotos',
  async run({ browser, baseUrl }) {
    process.env.BASE_URL_E2E = baseUrl;

    // ---- (a) Aufbau: zwei Knöpfe, Kamera mit capture, Galerie mit mehreren Dateien, Hinweis zu Personen
    let { context, page } = await neueSeite(browser, { autosaveMs: 20000 });
    let karte = await mangelAnlegen(page);
    assert.ok(await karte.locator('.foto-aufnehmen').isVisible());
    assert.ok(await karte.locator('.foto-waehlen').isVisible());
    assert.equal(await karte.locator('input[type=file][capture="environment"]').count(), 1, 'Kamera-Feld');
    assert.equal(await karte.locator('input[type=file]:not([capture])[multiple]').count(), 1, 'Galerie-Feld');
    assert.equal(await karte.locator('input[type=file]').evaluateAll((l) => l.every((i) => i.accept === 'image/*')), true);
    assert.match(await karte.locator('.fotos').textContent(), /Bitte keine Personen fotografieren\./);
    // Die Knöpfe öffnen den Dateidialog (Kamera einzeln, Galerie mehrfach)
    const [kameraDialog] = await Promise.all([page.waitForEvent('filechooser'), karte.locator('.foto-aufnehmen').click()]);
    assert.equal(kameraDialog.isMultiple(), false);
    const [galerieDialog] = await Promise.all([page.waitForEvent('filechooser'), karte.locator('.foto-waehlen').click()]);
    assert.equal(galerieDialog.isMultiple(), true);

    // ---- (b) Autosave läuft vor dem Öffnen des Dateidialogs (Entwurf steht im Speicher, bevor ein Foto gewählt ist)
    await bearbeiteMangel(page, 0, (f) => f('ort').fill('Rückwand links'));
    assert.notEqual((await speicher(page)).orte[0], 'Rückwand links', 'Testaufbau: die Eingabe darf vor dem Tipp noch nicht gespeichert sein');
    const [dialog3] = await Promise.all([page.waitForEvent('filechooser'), karte.locator('.foto-aufnehmen').click()]);
    void dialog3;
    const vorher = await warteSpeicher(page, (s) => s.orte[0] === 'Rückwand links', 'Eingabe wurde vor dem Dateidialog nicht gespeichert');
    assert.deepEqual(vorher.orte, ['Rückwand links']);
    await context.close();

    // ---- (c) Galerie: drei Fotos (Querformat, EXIF-Hochformat, sehr gross), verkleinert, Vorschau, Gesamtgrösse
    ({ context, page } = await neueSeite(browser));
    karte = await mangelAnlegen(page);
    const gross = await datei(page, 5000, 4000, 'gross.jpg');
    const quer = await datei(page, 4000, 3000, 'quer.jpg');
    await karte.locator('input[type=file]:not([capture])').setInputFiles([
      quer,
      { name: 'exif.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync(EXIF) },
      gross,
    ]);
    await page.locator('.mangel .fotoliste li').nth(2).waitFor();
    let s = await warteSpeicher(page, (x) => x.fotos.length === 3 && x.ids.length === 3, 'Fotos nicht gespeichert');
    for (const f of s.fotos) {
      assert.ok(Math.max(f.breite, f.hoehe) <= 1600, `Foto zu gross: ${f.breite}x${f.hoehe}`);
      assert.ok(f.bytes > 1000 && f.bytes < 700 * 1024, `Foto-Bytes ${f.bytes}`);
      assert.equal(f.bildtext, '');
    }
    assert.ok(s.fotos[1].hoehe > s.fotos[1].breite, 'EXIF-Foto steht nicht aufrecht');
    const summe = s.fotos.reduce((a, f) => a + f.bytes, 0);
    const gesamt = await page.locator('#fotos-gesamt').textContent();
    assert.match(gesamt, /^Fotos: 3, zusammen /);
    assert.equal(await page.locator('#fotos-warnung').isVisible(), false);
    const grössen = await page.locator('.mangel .fotoliste img').evaluateAll((l) => l.map((i) => [i.naturalWidth, i.naturalHeight]));
    assert.ok(grössen.every(([w, h]) => w > 0 && h > 0), 'Vorschau nicht geladen');
    assert.equal(summe > 0, true);

    // ---- (d) Bildunterschrift, Neuladen: alles wieder da, Vorschau lädt
    await setzeBildtext(page, 0, 1, 'Kante links «Ecke»');
    await warteSpeicher(page, (x) => x.fotos[1]?.bildtext === 'Kante links «Ecke»', 'Bildunterschrift nicht gespeichert');
    assert.equal(await page.locator('.mangel .fotoliste li').nth(1).locator('.foto-unterschrift').textContent(), 'Kante links «Ecke»', 'Bildunterschrift steht nicht unter der Kachel');
    await page.reload();
    await page.locator('#standdaten').waitFor();
    assert.equal(await page.locator('.mangel .fotoliste li').count(), 3);
    assert.equal(await page.locator('.mangel .fotoliste li').nth(1).locator('.foto-unterschrift').textContent(), 'Kante links «Ecke»');
    {
      const b = await oeffneFotoBlatt(page, 0, 1);
      assert.equal(await b.locator('#dlg-bildtext').inputValue(), 'Kante links «Ecke»', 'Bildunterschrift im Foto-Blatt');
      await schliesseFotoBlatt(page);
    }
    await page.waitForFunction(() => [...document.querySelectorAll('.mangel .fotoliste img')].every((i) => i.complete && i.naturalWidth > 0));

    // ---- (e) Kamera-Feld: ein weiteres Foto
    karte = page.locator('.mangel').first();
    await karte.locator('input[type=file][capture="environment"]').setInputFiles(await datei(page, 3000, 2000, 'kamera.jpg'));
    await page.locator('.mangel .fotoliste li').nth(3).waitFor();
    s = await warteSpeicher(page, (x) => x.fotos.length === 4 && x.ids.length === 4, 'Kamera-Foto nicht gespeichert');

    // ---- (f) Foto entfernen: Eintrag und Bild weg, die übrigen Bildunterschriften bleiben
    await entferneFoto(page, 0, 0);
    s = await warteSpeicher(page, (x) => x.fotos.length === 3 && x.ids.length === 3, 'Foto wurde nicht entfernt');
    assert.equal(await page.locator('.mangel .fotoliste li').count(), 3);
    assert.equal(s.fotos[0].bildtext, 'Kante links «Ecke»');

    // ---- (g) Mangel mit Fotos entfernen: erst fragen, bei «Abbrechen» bleibt alles, danach löschen samt Bildern
    let frage = null;
    page.once('dialog', (d) => { frage = d.message(); d.dismiss(); });
    await entferneMangel(page, 0, { bleibtOffen: true });
    assert.equal(frage, 'Dieser Mangel hat Fotos. Mangel samt Fotos entfernen?');
    assert.equal((await speicher(page)).ids.length, 3, 'Abbrechen hat Bilder gelöscht');
    page.once('dialog', (d) => d.accept());
    await entferneMangel(page, 0);
    s = await warteSpeicher(page, (x) => x.maengel === 0 && x.ids.length === 0, 'Bilder des entfernten Mangels bleiben liegen');
    await context.close();

    // ---- (h) Datei ohne Bild: verständliche Meldung, nichts gespeichert, App bedienbar
    ({ context, page } = await neueSeite(browser));
    karte = await mangelAnlegen(page);
    await karte.locator('input[type=file]:not([capture])').setInputFiles({ name: 'notiz.txt', mimeType: 'text/plain', buffer: Buffer.from('kein Bild') });
    await page.locator('.mangel .foto-status', { hasText: 'Das Foto konnte nicht gespeichert werden. Die Datei ist kein Bild.' }).waitFor();
    s = await speicher(page);
    assert.deepEqual([s.fotos.length, s.ids.length], [0, 0]);
    await bearbeiteMangel(page, 0, (f) => f('ort').fill('geht noch'));
    // danach funktioniert ein gültiges Foto
    await karte.locator('input[type=file]:not([capture])').setInputFiles(await datei(page, 1200, 800, 'ok.jpg'));
    await page.locator('.mangel .fotoliste li').first().waitFor();
    await context.close();

    // ---- (i) Speicher voll: Meldung, kein Verweis im Protokoll, kein Bild im Speicher
    ({ context, page } = await neueSeite(browser));
    karte = await mangelAnlegen(page);
    await page.evaluate(() => {
      window.__uebergabeTest.speichereFotoFehler = 'QuotaExceededError';
    });
    await karte.locator('input[type=file]:not([capture])').setInputFiles(await datei(page, 1600, 1200, 'voll.jpg'));
    await page.locator('.mangel .foto-status', { hasText: 'Speicher voll' }).waitFor();
    assert.equal(await page.locator('.mangel .fotoliste li').count(), 0);
    s = await speicher(page);
    assert.deepEqual([s.fotos.length, s.ids.length], [0, 0]);
    await context.close();

    // ---- (j) Verwaistes Bild (ohne Verweis) wird beim Öffnen gelöscht, Bilder anderer Protokolle bleiben
    ({ context, page } = await neueSeite(browser));
    karte = await mangelAnlegen(page);
    await bearbeiteMangel(page, 0, (f) => f('ort').fill('x'));
    const protokollId = (await warteSpeicher(page, (x) => x.maengel === 1, 'kein Entwurf')).protokollId;
    await page.evaluate(async (pid) => {
      const { createDb } = await import('./js/db.js');
      const db = createDb();
      await db.speichereFoto({ id: 'verwaist', protokollId: pid, mangelId: 'm', data: new Uint8Array([1, 2]).buffer, bytes: 2, typ: 'image/jpeg' });
      await db.speichereFoto({ id: 'fremd', protokollId: 'anderes', mangelId: 'm', data: new Uint8Array([1]).buffer, bytes: 1, typ: 'image/jpeg' });
      db.schliesse();
    }, protokollId);
    await page.reload();
    await page.locator('#standdaten').waitFor();
    await page.waitForTimeout(500);
    const ids = await page.evaluate(async (pid) => {
      const { createDb } = await import('./js/db.js');
      const db = createDb();
      const r = { eigen: await db.fotoIds(pid), fremd: await db.fotoIds('anderes') };
      db.schliesse();
      return r;
    }, protokollId);
    assert.deepEqual(ids, { eigen: [], fremd: ['fremd'] });
    await context.close();

    // ---- (k) Warnung ab 15 MB, fehlendes Bild zeigt «Foto nicht verfügbar», Entfernen räumt auf
    ({ context, page } = await neueSeite(browser));
    await page.evaluate(async () => {
      const { createDb } = await import('./js/db.js');
      const { neuesProtokoll, fuegeZeileHinzu, fuegeFotoHinzu } = await import('./js/protokoll.js');
      const p = neuesProtokoll();
      const m = fuegeZeileHinzu(p, 'maengel');
      fuegeFotoHinzu(p, m.id, { id: 'gross1', bytes: 16 * 1024 * 1024, breite: 1600, hoehe: 1200 });
      const db = createDb();
      await db.speichere(p);
      db.schliesse();
    });
    await page.reload();
    await page.locator('#standdaten').waitFor();
    await page.locator('#fotos-warnung').waitFor({ state: 'visible' });
    assert.match(await page.locator('#fotos-warnung').textContent(), /über 15 MB/);
    assert.match(await page.locator('#fotos-gesamt').textContent(), /^Fotos: 1, zusammen 16\.0 MB\.$/);
    assert.ok(await page.locator('.mangel .fotoliste li').first().getByText('Foto nicht verfügbar').isVisible());
    {
      // Auch im Foto-Blatt steht der Hinweis, und «Foto entfernen» räumt auf
      const b = await oeffneFotoBlatt(page, 0, 0);
      await b.getByText('Foto nicht verfügbar').waitFor();
      await b.locator('#dlg-foto-entfernen').click();
      await page.locator('dialog.foto-blatt').waitFor({ state: 'detached' });
    }
    await page.locator('#fotos-warnung').waitFor({ state: 'hidden' });
    await context.close();

    // ---- (m) Der Mangel wird entfernt, während das Foto gespeichert wird: kein Verweis, das Bild bleibt nicht liegen
    ({ context, page } = await neueSeite(browser));
    karte = await mangelAnlegen(page);
    await page.evaluate(() => {
      window.__uebergabeTest.nachFotoGespeichert = () => {
        window.__uebergabeTest.nachFotoGespeichert = null;
        document.querySelector('.mangel .m-bearbeiten').click(); // Blatt öffnen und «Entfernen» drücken (das Foto hat noch keinen Verweis: keine Rückfrage)
        document.querySelector('#dlg-entfernen').click();
      };
    });
    await karte.locator('input[type=file]:not([capture])').setInputFiles(await datei(page, 1600, 1200, 'weg.jpg'));
    s = await warteSpeicher(page, (x) => x.maengel === 0, 'Mangel nicht entfernt');
    await page.waitForTimeout(600);
    s = await speicher(page);
    assert.deepEqual([s.fotos.length, s.ids.length], [0, 0], 'Bild ohne Verweis blieb liegen');
    await context.close();

    // ---- (n) Ansicht wechseln mitten in einer Serie: nach der Rückkehr stimmen Anzeige, Verweise und Bilder überein
    ({ context, page } = await neueSeite(browser));
    karte = await mangelAnlegen(page);
    await bearbeiteMangel(page, 0, (f) => f('ort').fill('Wand A'));
    const serie = [];
    for (let i = 0; i < 6; i++) serie.push(await datei(page, 3000 + i * 100, 2000, `serie${i}.jpg`));
    await page.evaluate(() => { window.__uebergabeTest.fotoVerzoegerungMs = 500; }); // die Serie dauert, der Wechsel geschieht mittendrin
    await karte.locator('input[type=file]:not([capture])').setInputFiles(serie);
    await page.locator('.mangel .fotoliste li').nth(1).waitFor();
    assert.ok((await speicher(page)).fotos.length < 6, 'Testaufbau: die Serie muss beim Wechsel noch laufen');
    await page.evaluate(() => { location.hash = ''; });
    await page.locator('h1:visible', { hasText: 'Standübergabeprotokoll' }).waitFor();
    await page.evaluate(() => { location.hash = 'protokoll'; });
    await page.locator('#standdaten').waitFor();
    await page.waitForTimeout(1500);
    s = await speicher(page);
    const angezeigt = await page.locator('.mangel .fotoliste li').count();
    assert.equal(angezeigt, s.fotos.length, `Anzeige ${angezeigt} und Verweise ${s.fotos.length} weichen ab`);
    assert.equal(s.ids.length, s.fotos.length, 'Bilder und Verweise weichen ab (verwaist oder fehlend)');
    assert.ok(s.fotos.length >= 2 && s.fotos.length < 6, `erwartet: bis zum Wechsel gespeicherte Fotos, nicht alle (${s.fotos.length})`);
    assert.deepEqual(s.orte, ['Wand A']);
    // eine weitere Eingabe überschreibt nichts: Verweise bleiben, Bilder bleiben
    await bearbeiteMangel(page, 0, (f) => f('ort').fill('Wand B'));
    s = await warteSpeicher(page, (x) => x.orte[0] === 'Wand B', 'Eingabe nicht gespeichert');
    assert.equal(s.fotos.length, angezeigt);
    assert.equal(s.ids.length, angezeigt);
    await context.close();

    // ---- (o) «+ Mangel» während einer Serie: alle Fotos erscheinen in der Karte, der Fortschritt verschwindet
    ({ context, page } = await neueSeite(browser));
    karte = await mangelAnlegen(page);
    const serie2 = [];
    for (let i = 0; i < 5; i++) serie2.push(await datei(page, 3000, 2000 + i * 100, `mehr${i}.jpg`));
    await karte.locator('input[type=file]:not([capture])').setInputFiles(serie2);
    await page.locator('.mangel .fotoliste li').first().waitFor();
    await neuerMangel(page);
    await warteSpeicher(page, (x) => x.fotos.length === 5 && x.ids.length === 5, 'Serie nicht vollständig gespeichert');
    await page.waitForFunction(() => document.querySelectorAll('.mangel')[0].querySelectorAll('.fotoliste li').length === 5);
    assert.equal(await page.locator('.mangel').first().locator('.foto-status').innerText(), '', 'Fortschritt bleibt stehen');
    await context.close();

    // ---- (p) Bildunterschrift tippen, während weitere Fotos verarbeitet werden: Fokus und Text bleiben
    ({ context, page } = await neueSeite(browser));
    karte = await mangelAnlegen(page);
    await karte.locator('input[type=file]:not([capture])').setInputFiles(await datei(page, 1600, 1200, 'a.jpg'));
    await page.locator('.mangel .fotoliste li').first().waitFor();
    const mehr = [];
    for (let i = 0; i < 4; i++) mehr.push(await datei(page, 4000, 3000 + i * 50, `b${i}.jpg`));
    await page.evaluate(() => {
      window.__uebergabeTest.fotoVerzoegerungMs = 400; // die weiteren Fotos kommen erst nach und nach an
      document.querySelector('.mangel .fotoliste li').dataset.marke = 'erstes';
    });
    await karte.locator('input[type=file]:not([capture])').setInputFiles(mehr);
    // Foto-Blatt offen, während die weiteren Fotos ankommen: das Blatt bleibt, Text und Fokus bleiben
    const bl = await oeffneFotoBlatt(page, 0, 0);
    assert.ok((await page.locator('.mangel .fotoliste li').count()) < 5, 'Testaufbau: die weiteren Fotos müssen beim Öffnen des Blatts noch fehlen');
    const feld = bl.locator('#dlg-bildtext');
    await feld.click();
    await feld.pressSequentially('Kratzer an der Theke links', { delay: 120 });
    assert.equal(await feld.inputValue(), 'Kratzer an der Theke links', 'Text ging beim Eintreffen der Fotos verloren');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'dlg-bildtext', 'Fokus ging verloren');
    assert.equal(await fotoBlatt(page).count(), 1, 'das Foto-Blatt wurde geschlossen');
    await warteSpeicher(page, (x) => x.fotos.length === 5, 'Serie nicht vollständig');
    await schliesseFotoBlatt(page);
    assert.equal(await page.locator('.mangel .fotoliste li').count(), 5);
    assert.equal(await page.locator('.mangel .fotoliste li').first().getAttribute('data-marke'), 'erstes', 'die erste Kachel wurde beim Eintreffen weiterer Fotos neu gebaut');
    assert.equal(await page.locator('.mangel .fotoliste li').first().locator('.foto-unterschrift').textContent(), 'Kratzer an der Theke links');
    await context.close();

    // ---- (q) Fehler mitten in einer Mehrfachauswahl: Meldung bleibt lesbar, Fortschritt verschwindet, gültige Fotos bleiben
    ({ context, page } = await neueSeite(browser));
    karte = await mangelAnlegen(page);
    await karte.locator('input[type=file]:not([capture])').setInputFiles([
      await datei(page, 1600, 1200, 'eins.jpg'),
      { name: 'kaputt.txt', mimeType: 'text/plain', buffer: Buffer.from('kein Bild') },
      await datei(page, 1500, 1100, 'drei.jpg'),
    ]);
    await warteSpeicher(page, (x) => x.fotos.length === 2, 'zwei gültige Fotos erwartet');
    await page.waitForFunction(() => !/wird verarbeitet/.test(document.querySelector('.mangel .foto-status').textContent));
    assert.match(await page.locator('.mangel .foto-status').textContent(), /Das Foto konnte nicht gespeichert werden\. Die Datei ist kein Bild\./);
    await context.close();

    // ---- (r) Entfernen bei fehlgeschlagenem Speichern des Protokolls: das Bild bleibt, der gespeicherte Stand bleibt gültig
    ({ context, page } = await neueSeite(browser));
    karte = await mangelAnlegen(page);
    await karte.locator('input[type=file]:not([capture])').setInputFiles([await datei(page, 1600, 1200, 'x.jpg'), await datei(page, 1500, 1000, 'y.jpg')]);
    await warteSpeicher(page, (x) => x.fotos.length === 2 && x.ids.length === 2, 'Fotos fehlen');
    await page.evaluate(() => { window.__uebergabeTest.speichereFehler = true; });
    await entferneFoto(page, 0, 0);
    await page.waitForTimeout(800);
    s = await speicher(page);
    assert.equal(s.fotos.length, 2, 'Verweis im gespeicherten Stand muss bleiben, weil das Speichern scheiterte');
    assert.equal(s.ids.length, 2, 'Bild wurde gelöscht, obwohl das Protokoll nicht gespeichert ist');
    // Mangel entfernen: dasselbe
    page.once('dialog', (d) => d.accept());
    await entferneMangel(page, 0);
    await page.waitForTimeout(800);
    s = await speicher(page);
    assert.equal(s.ids.length, 2, 'Bilder des Mangels wurden gelöscht, obwohl das Protokoll nicht gespeichert ist');
    await context.close();

    // ---- (l) PDF: der Rückruf liefert die gespeicherten Bilder, Foto-Änderungen machen das PDF veraltet
    ({ context, page } = await neueSeite(browser));
    await page.evaluate(() => {
      window.__test = { geladen: null };
      window.__uebergabeTest.erzeugePdf = async (protokoll, opts) => {
        const ids = protokoll.maengel.flatMap((m) => m.fotos.map((f) => f.id));
        window.__test.geladen = await Promise.all(ids.map(async (id) => [id, (await opts.ladeFoto(id))?.byteLength ?? null]));
        return { blob: new Blob([new TextEncoder().encode('%PDF-1.4\n')], { type: 'application/pdf' }), bytes: 9, seiten: 1, ms: 1, ersetzt: [] };
      };
    });
    karte = await mangelAnlegen(page);
    await karte.locator('input[type=file]:not([capture])').setInputFiles(await datei(page, 2000, 1500, 'pdf.jpg'));
    await page.locator('.mangel .fotoliste li').first().waitFor();
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte[data-veraltet="false"]').waitFor();
    s = await speicher(page);
    const geladen = await page.evaluate(() => window.__test.geladen);
    assert.deepEqual(geladen, [[s.fotos[0].id, s.fotos[0].bytes]], 'ladeFoto liefert nicht die gespeicherten Bytes');
    await setzeBildtext(page, 0, 0, 'neu');
    await page.locator('#pdf-karte[data-veraltet="true"]').waitFor();
    await page.locator('#pdf-erstellen').click();
    await page.locator('#pdf-karte[data-veraltet="false"]').waitFor();
    await entferneFoto(page, 0, 0);
    await page.locator('#pdf-karte[data-veraltet="true"]').waitFor();
    await context.close();
  },
};
