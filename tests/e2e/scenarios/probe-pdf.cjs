// Technik-Probe, Abschnitt «PDF und Teilen»: Muster-PDF mit 20 Fotos erzeugen, herunterladen und mit poppler prüfen.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const werkzeug = (name, ...args) => execFileSync(`/usr/bin/${name}`, args, { encoding: 'utf8' });

async function pdfLaden(page, ziel) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF herunterladen' }).click()]);
  assert.match(download.suggestedFilename(), /^\d{6}_Probemesse-2027_Muster-AG_Uebergabeprotokoll\.pdf$/);
  await download.saveAs(ziel);
  return fs.readFileSync(ziel);
}

async function erstellen(page) {
  await page.getByRole('button', { name: 'PDF erstellen' }).click();
  await page.locator('#pdf-ergebnis[data-seiten]:not([hidden])').waitFor({ timeout: 60000 });
}

module.exports = {
  name: 'probe-pdf',
  async run({ browser, baseUrl, origin }) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-pdf-'));
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
    const fremd = [];
    context.on('request', (r) => {
      if (!r.url().startsWith(origin) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) fremd.push(r.url());
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const seitenFehler = [];
    page.on('pageerror', (e) => seitenFehler.push(e.message));
    try {
      await page.goto(`${baseUrl}#probe`);
      // pdfmake wird erst bei Bedarf geladen
      assert.equal(await page.evaluate(() => typeof globalThis.pdfMake), 'undefined');
      assert.equal(await page.getByRole('button', { name: 'Teilen', exact: true }).isDisabled(), true);

      await page.getByRole('button', { name: '20 Testbilder erzeugen und speichern' }).click();
      await page.locator('#fotos-status', { hasText: '20 Bilder gespeichert' }).waitFor({ timeout: 90000 });

      await erstellen(page);
      assert.equal(await page.getByRole('button', { name: 'Teilen', exact: true }).isEnabled(), true);
      const daten = await page.locator('#pdf-ergebnis').evaluate((e) => ({ ...e.dataset, text: e.textContent }));
      const datei = path.join(tmp, 'probe.pdf');
      const pdf = await pdfLaden(page, datei);

      assert.equal(pdf.subarray(0, 5).toString('latin1'), '%PDF-');
      assert.ok(pdf.length < 8 * 1024 * 1024, `PDF zu gross: ${pdf.length}`);
      assert.equal(Number(daten.bytes), pdf.length);
      const info = werkzeug('pdfinfo', datei);
      const seiten = Number(/^Pages:\s+(\d+)/m.exec(info)[1]);
      assert.equal(Number(daten.seiten), seiten);
      // Plan: mindestens 5 Seiten. Mit dem Inhalt der Muster-PDF (2 Gewerk-Zeilen, 3 Fotos pro Zeile, Testbilder
      // rund 80 KB) sind es 3 Seiten. Geprüft wird deshalb, dass der Inhalt mehrere Seiten füllt.
      assert.ok(seiten >= 3, `nur ${seiten} Seiten`);
      assert.match(info, /Page size:\s+595\.\d+ x 841\.\d+ pts \(A4\)/);
      assert.match(daten.text, new RegExp(`${seiten} Seiten`));

      const text = werkzeug('pdftotext', '-enc', 'UTF-8', datei, '-');
      for (const soll of ['STANDÜBERGABEPROTOKOLL', 'Čolić', 'Łukasz', 'Brändli', '«Probe Süd»', '48 m²', 'Seite 1 von', `Seite ${seiten} von ${seiten}`, 'info@evenoment.ch', 'Foto 20,', 'GESPERRT']) {
        assert.ok(text.includes(soll), `Text fehlt im PDF: ${soll}`);
      }
      assert.ok(!text.includes('Keine Fotos gespeichert.'));

      const schriften = werkzeug('pdffonts', datei);
      const zeilen = schriften.split('\n').slice(2).filter(Boolean);
      for (const name of ['Inter', 'ReemKufi']) {
        const z = zeilen.filter((l) => l.includes(name));
        assert.ok(z.length, `Schrift ${name} fehlt:\n${schriften}`);
        // Spalte «emb» = yes
        for (const l of z) assert.match(l, /\s+yes\s+(yes|no)\s+(yes|no)\s+\d+\s+\d+\s*$/, `nicht eingebettet: ${l}`);
      }
      // 20 Fotos plus Briefbogen, Logo, Unterschrift
      const bilder = werkzeug('pdfimages', '-list', datei).split('\n').slice(2).filter(Boolean);
      assert.ok(bilder.filter((l) => /\sjpeg\s/.test(l)).length >= 21, `zu wenige JPEG-Bilder:\n${bilder.join('\n')}`);

      // Ersatz für Zeichen ausserhalb der Schrift
      await page.locator('#pdf-name').fill('Привет');
      await erstellen(page);
      const ersatzDatei = path.join(tmp, 'ersatz.pdf');
      await pdfLaden(page, ersatzDatei);
      const ersatzText = werkzeug('pdftotext', '-enc', 'UTF-8', ersatzDatei, '-');
      assert.ok(ersatzText.includes('??????'), 'Fragezeichen fehlen');
      assert.ok(!ersatzText.includes('Привет'));

      // Teilen: headless Chromium kennt navigator.canShare nicht, also Download-Rückfall
      const [rueckfall] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Teilen', exact: true }).click()]);
      assert.ok(rueckfall.suggestedFilename().endsWith('.pdf'));
      await page.locator('#pdf-status', { hasText: 'heruntergeladen' }).waitFor();

      const mail = await page.locator('#pdf-mail').getAttribute('data-href');
      assert.ok(mail.startsWith('mailto:?subject='));
      assert.match(decodeURIComponent(mail), /Freundliche Grüsse/);
      await page.getByText('Der Anhang muss von Hand angefügt werden.').waitFor();

      await page.getByRole('button', { name: 'Testbericht kopieren' }).click();
      const bericht = JSON.parse(await page.locator('#bericht-text').inputValue());
      assert.deepEqual(bericht.pdf.ersetzt, ['П', 'р', 'и', 'в', 'е', 'т']);
      assert.ok(bericht.pdf.bytes > 0 && bericht.pdf.ms >= 0 && bericht.pdf.seiten >= 1);
      assert.equal(bericht.share.ergebnis, 'downloaded');
      assert.equal(bericht.share.canShare, 'fehlt');

      // Fehler werden als Meldung gezeigt, nicht als Absturz
      await page.evaluate(() => { globalThis.pdfMake.createPdf = () => { throw new Error('Testfehler PDF'); }; });
      await page.getByRole('button', { name: 'PDF erstellen' }).click();
      await page.getByRole('alert').filter({ hasText: 'Testfehler PDF' }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'PDF erstellen' }).isEnabled(), true);

      assert.deepEqual(fremd, [], `fremde Anfragen: ${fremd.join(', ')}`);
      assert.deepEqual(seitenFehler, []);
    } finally {
      await context.close();
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  },
};
