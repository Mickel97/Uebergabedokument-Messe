// Abschliessen und Sperren, Unterschriften-Regel, zwei Fenster.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DATEI = '261217_Probemesse-2027_Muster-AG_Übergabeprotokoll.pdf';

async function neueSeite(browser, { context: bestehend } = {}) {
  const context = bestehend ?? (await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: true }));
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  await page.addInitScript(() => { window.__uebergabeTest = { autosaveMs: 150, flushMs: 1500 }; });
  return { context, page };
}

// Beispielentwurf mit beiden Unterschriften in die Datenbank legen
async function seed(page, baseUrl, mitFotos = false) {
  await page.goto(baseUrl);
  return page.evaluate(async (fotos) => {
    const { createDb } = await import('./js/db.js');
    const fx = await import('./tests/fixtures/beispiel.js');
    const { fuegeFotoHinzu } = await import('./js/protokoll.js');
    const db = createDb();
    const p = fx.beispielProtokoll();
    if (fotos) {
      const fo = await import('./tests/fixtures/fotos.js');
      const b = fo.fotoBytes(1);
      fuegeFotoHinzu(p, p.maengel[0].id, { id: 'foto-1', bytes: b.length, breite: 800, hoehe: 600 });
      await db.speichereFoto({ id: 'foto-1', protokollId: p.id, mangelId: p.maengel[0].id, data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), bytes: b.length, typ: 'image/jpeg' });
    }
    await db.speichere(p);
    db.schliesse();
    return p.id;
  }, mitFotos);
}

const lade = (page, id) =>
  page.evaluate(async (pid) => {
    const { createDb } = await import('./js/db.js');
    const db = createDb();
    try {
      const p = await db.lade(pid);
      const pdf = await db.ladePdf(pid);
      return { p, pdf: pdf ? { name: pdf.name, bytes: pdf.bytes, kopf: new TextDecoder().decode(new Uint8Array(pdf.data).slice(0, 5)), laenge: pdf.data.byteLength } : null };
    } finally {
      db.schliesse();
    }
  }, id);

const oeffne = async (page, baseUrl, id) => {
  await page.goto(`${baseUrl}#protokoll/${id}`);
  await page.locator('#standdaten').waitFor();
};

module.exports = {
  name: 'formular-abschliessen',
  async run({ browser, baseUrl }) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'abschluss-'));

    // ---- (a) Abschliessen: Rückfrage, Abbrechen ändert nichts, OK sperrt, PDF in derselben Transaktion abgelegt
    let { context, page } = await neueSeite(browser);
    const id = await seed(page, baseUrl, true);
    await oeffne(page, baseUrl, id);
    assert.equal(await page.locator('#abschliessen').isVisible(), true);
    const vorher = await lade(page, id);
    let frage = null;
    page.once('dialog', (d) => { frage = d.message(); d.dismiss(); });
    await page.locator('#abschliessen').click();
    await page.waitForTimeout(500);
    assert.match(frage, /Nach dem Abschliessen lässt sich das Protokoll nicht mehr ändern\. Jetzt abschliessen\?$/);
    // Das Beispiel hat nur zu A bis E eine Auswahl: die Rückfrage nennt vor dem Sperren, dass das PDF F bis M weglässt
    assert.match(frage, /^Bitte beachten:\n- Ohne Auswahl, im PDF weggelassen: F, G, H, I, J, K, L, M\.\n\nNach dem Abschliessen/);
    assert.equal((await lade(page, id)).p.status, 'entwurf', 'Abbrechen hat abgeschlossen');
    assert.equal(await page.locator('#f-messe').isEnabled(), true);
    page.once('dialog', (d) => d.accept());
    await page.locator('#abschliessen').click();
    await page.locator('.sperrbox').waitFor({ timeout: 60000 });
    const zu = await lade(page, id);
    assert.equal(zu.p.status, 'abgeschlossen');
    assert.match(zu.p.lockedAt, /^\d{4}-\d\d-\d\dT/);
    assert.equal(zu.p.snapshot.gewerke.length, 13);
    assert.equal(zu.pdf.kopf, '%PDF-');
    assert.equal(zu.pdf.name, DATEI);
    assert.deepEqual(zu.p.fields, vorher.p.fields, 'Felder beim Abschliessen verändert');
    // Das gespeicherte PDF stammt aus dem Moment des Abschliessens: die PDF-Karte zeigt den Hinweis zu weggelassenen Gewerken nicht mehr
    assert.deepEqual(await page.locator('#pdf-hinweise li').allTextContents(), [], 'Hinweis zu Gewerken bei gespeichertem PDF');
    assert.match(await page.locator('.sperrbox').textContent(), /^Gesperrt\s*Dieses Protokoll wurde am \d\d\.\d\d\.\d{4} um \d\d:\d\d abgeschlossen und ist schreibgeschützt\. Drucken und Versenden sind weiterhin möglich\./);

    // ---- (b) Schreibschutz: alles disabled, Unterschriftenfelder gesperrt, Eingaben ändern nichts
    const aktiv = await page.locator('fieldset.sektionen').evaluate((fs) => [...fs.querySelectorAll('input, select, textarea, button')].filter((x) => !x.matches(':disabled')).map((x) => x.id || x.className || x.tagName));
    assert.deepEqual(aktiv, [], `Bedienelemente nicht gesperrt: ${aktiv.slice(0, 5)}`);
    const c = page.locator('canvas[data-sig="K"]');
    await c.scrollIntoViewIfNeeded();
    const box = await c.boundingBox();
    const zeichnung = () => c.evaluate((cv) => cv.toDataURL());
    const unterschriftVorher = await zeichnung();
    await page.mouse.move(box.x + 10, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + 120, box.y + 80, { steps: 5 });
    await page.mouse.up();
    assert.equal(await zeichnung(), unterschriftVorher, 'Unterschriftenfeld liess sich im Schreibschutz bedienen');
    await page.locator('#f-messe').click({ force: true });
    await page.keyboard.type('X');
    await page.waitForTimeout(600);
    const nach = await lade(page, id);
    assert.deepEqual(nach.p, zu.p, 'gespeichertes Protokoll hat sich verändert');
    assert.equal(await page.locator('#abschliessen').count(), 0, 'Abschliessen-Knopf bei abgeschlossenem Protokoll');
    assert.equal(await page.locator('#pdf-erstellen').count(), 0, 'PDF erstellen bei abgeschlossenem Protokoll');
    assert.equal(await page.locator('#jetzt-speichern').count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Formular leeren' }).count(), 0);

    // ---- (c) Neuladen: weiter gesperrt, derselbe Zeitpunkt, immer dasselbe gespeicherte PDF
    await page.reload();
    await page.locator('.sperrbox').waitFor();
    assert.equal((await lade(page, id)).p.lockedAt, zu.p.lockedAt);
    await page.locator('#pdf-karte').waitFor({ state: 'visible' });
    const bytes = [];
    for (const n of [1, 2]) {
      const ziel = path.join(tmp, `abgeschlossen${n}.pdf`);
      const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#pdf-laden').click()]);
      await dl.saveAs(ziel);
      bytes.push(fs.readFileSync(ziel));
    }
    assert.ok(bytes[0].equals(bytes[1]), 'zwei Downloads liefern verschiedene Dateien');
    assert.equal(bytes[0].length, zu.pdf.bytes);
    const text = execFileSync('pdftotext', ['-layout', path.join(tmp, 'abgeschlossen1.pdf'), '-'], { encoding: 'utf8' });
    assert.ok(text.includes('GESPERRT') && text.includes('abgeschlossen und ist schreibgeschützt'), 'Sperrvermerk fehlt im PDF');
    assert.ok(!text.includes('ENTWURF'), 'Entwurfsvermerk im abgeschlossenen PDF');
    assert.ok(text.includes('Muster AG') && text.includes('Kratzer im Lack'), 'Inhalt fehlt im PDF');
    await context.close();

    // ---- (d) Fehler bei der PDF-Erzeugung: Entwurf bleibt, kein PDF, Formular wieder bedienbar
    ({ context, page } = await neueSeite(browser));
    const id2 = await seed(page, baseUrl);
    await page.addInitScript(() => {});
    await oeffne(page, baseUrl, id2);
    await page.evaluate(() => { window.__uebergabeTest.erzeugePdf = async () => { throw new Error('Kaputt'); }; });
    page.once('dialog', (d) => d.accept());
    await page.locator('#abschliessen').click();
    await page.locator('#pdf-fehler').waitFor({ state: 'visible' });
    assert.match(await page.locator('#pdf-fehler').textContent(), /^Das Protokoll konnte nicht abgeschlossen werden\. Es bleibt ein Entwurf\. Kaputt$/);
    let s = await lade(page, id2);
    assert.equal(s.p.status, 'entwurf');
    assert.equal(s.pdf, null);
    assert.equal(s.p.lockedAt ?? null, null);
    assert.equal(await page.locator('#f-messe').isEnabled(), true, 'Formular blieb gesperrt');
    assert.equal(await page.locator('#abschliessen').isEnabled(), true);

    // ---- (e) Fehler beim Schreiben (Speicher voll beim zweiten Schreibvorgang): Entwurf bleibt, kein PDF
    await page.evaluate(() => {
      window.__uebergabeTest.erzeugePdf = async () => ({ blob: new Blob([new TextEncoder().encode('%PDF-1.4\nstub')], { type: 'application/pdf' }), bytes: 13, seiten: 1, ms: 1, ersetzt: [] });
      const original = IDBObjectStore.prototype.put;
      let n = 0;
      window.__putOriginal = original;
      IDBObjectStore.prototype.put = function (...a) { n += 1; if (n === 2) throw new DOMException('Speicher voll', 'QuotaExceededError'); return original.apply(this, a); };
    });
    page.once('dialog', (d) => d.accept());
    await page.locator('#abschliessen').click();
    await page.locator('#pdf-fehler', { hasText: 'Speicher voll' }).waitFor({ state: 'visible' });
    await page.evaluate(() => { IDBObjectStore.prototype.put = window.__putOriginal; });
    s = await lade(page, id2);
    assert.equal(s.p.status, 'entwurf');
    assert.equal(s.pdf, null);
    await context.close();

    // ---- (f) Unterschriften-Regel
    ({ context, page } = await neueSeite(browser));
    const id3 = await seed(page, baseUrl);
    await oeffne(page, baseUrl, id3);
    const signaturen = async () => { const r = await lade(page, id3); return [Boolean(r.p.sigK?.bild), Boolean(r.p.sigE?.bild)]; };
    assert.deepEqual(await signaturen(), [true, true]);
    // Änderungen an der Unterschriftenbox lösen nichts aus
    let dialoge = 0;
    page.on('dialog', (d) => { dialoge += 1; d.dismiss(); });
    await page.locator('#f-sig_k_name').fill('GEÄNDERT');
    await page.locator('#f-sig_e_ort').fill('Zürich');
    await page.waitForTimeout(500);
    assert.equal(dialoge, 0, 'Rückfrage bei Änderung der Unterschriftenbox');
    assert.deepEqual(await signaturen(), [true, true]);
    // Änderung des Inhalts: Rückfrage, «Abbrechen» stellt den alten Wert wieder her
    await page.locator('#f-messe').fill('Andere Messe');
    await page.waitForFunction(() => document.querySelector('#f-messe').value === 'Probemesse 2027');
    assert.equal(dialoge, 1, `Rückfragen: ${dialoge}`);
    await page.waitForTimeout(500);
    assert.deepEqual(await signaturen(), [true, true], 'Abbrechen hat Unterschriften gelöscht');
    assert.equal((await lade(page, id3)).p.fields.messe, 'Probemesse 2027');
    assert.equal(await page.locator('#f-sig_k_name').inputValue(), 'GEÄNDERT', 'Unterschriftenbox nach dem Zurücksetzen verändert');
    // «OK»: beide Unterschriften werden gelöscht, danach keine weitere Rückfrage
    page.removeAllListeners('dialog');
    let frage2 = null;
    let anzahl = 0;
    page.on('dialog', (d) => { anzahl += 1; frage2 = d.message(); d.accept(); });
    await page.locator('#f-messe').pressSequentially('Neue Messe', { delay: 30 });
    await page.waitForTimeout(600);
    assert.equal(anzahl, 1, `eine Rückfrage erwartet, ${anzahl} erhalten`);
    assert.equal(frage2, 'Eine Änderung löscht beide Unterschriften. Fortfahren?');
    const sp = await lade(page, id3);
    assert.deepEqual([Boolean(sp.p.sigK), Boolean(sp.p.sigE)], [false, false], 'Unterschriften nicht gelöscht');
    assert.match(await page.locator('#unterschriften-hinweis').textContent(), /Die Unterschriften wurden gelöscht, weil das Protokoll nach dem Unterschreiben geändert wurde\. Bitte erneut unterschreiben\./);
    const leer = await page.locator('canvas[data-sig="K"]').evaluate((cv) => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return false; return true; });
    assert.equal(leer, true, 'Unterschriftenfeld zeigt noch eine Unterschrift');
    assert.ok(sp.p.fields.messe.includes('Neue Messe'), `getippter Text fehlt: ${sp.p.fields.messe}`);
    await context.close();

    // ---- (g) Zwei Fenster: das zweite öffnet dasselbe Protokoll nur lesbar
    ({ context, page } = await neueSeite(browser));
    const id4 = await seed(page, baseUrl);
    await oeffne(page, baseUrl, id4);
    const zweite = await neueSeite(browser, { context });
    await zweite.page.goto(`${baseUrl}#protokoll/${id4}`);
    await zweite.page.locator('#standdaten').waitFor();
    assert.match(await zweite.page.locator('.sperrbox').textContent(), /Dieses Protokoll ist in einem anderen Fenster geöffnet\. Hier ist es nur lesbar\./);
    assert.equal(await zweite.page.locator('#f-messe').isDisabled(), true);
    assert.equal(await zweite.page.locator('#abschliessen').count(), 0, 'Abschliessen im lesenden Fenster');
    assert.equal(await page.locator('#f-messe').isEnabled(), true, 'erstes Fenster ist nicht mehr bedienbar');
    page.on('dialog', (d) => d.accept()); // das Beispiel ist unterschrieben: die Änderung fragt nach den Unterschriften
    await page.locator('#f-messe').fill('Aus Fenster 1');
    await page.locator('#speicherstatus', { hasText: 'Entwurf gespeichert um' }).waitFor();
    // Erstes Fenster verlässt das Protokoll: danach lässt sich das Protokoll im zweiten Fenster bearbeiten
    await page.goto(`${baseUrl}#protokolle`);
    await page.waitForTimeout(400);
    await zweite.page.reload();
    await zweite.page.locator('#standdaten').waitFor();
    assert.equal(await zweite.page.locator('#f-messe').isEnabled(), true, 'Sperre wurde nicht freigegeben');
    assert.equal(await zweite.page.locator('#f-messe').inputValue(), 'Aus Fenster 1');
    await context.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  },
};
