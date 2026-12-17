// PDF-Dokument (Phase 2, Task 2): erzeugePdf im Browser mit den drei Beispielprotokollen, Prüfung mit poppler.
// Die erzeugten Dateien bleiben in <tmp>/uebergabe-pdf-protokoll/ für tests/py/test_pdf_inhalt.py liegen.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const werkzeug = (name, ...args) => execFileSync(`/usr/bin/${name}`, args, { encoding: 'utf8' });
const AUSGABE = path.join(os.tmpdir(), 'uebergabe-pdf-protokoll');
const einheitlich = (s) => s.replace(/\s+/g, ' ').trim();
// Inhaltsbreite: A4 595.28 pt minus rechter Rand 18 mm
const RECHTS_MAX = 595.28 - (18 * 72) / 25.4;

// Im Browser: Fixture bauen, PDF erzeugen, Bytes als Base64 zurück
async function erzeuge(page, fixture, anpassen = '') {
  return page.evaluate(async ({ fixture, anpassen }) => {
    const { erzeugePdf } = await import('./js/pdf/erzeuge.js');
    const fx = await import('./tests/fixtures/beispiel.js');
    const p = fx[fixture]();
    if (anpassen) new Function('p', anpassen)(p);
    const r = await erzeugePdf(p, { assetUrl: (pfad) => new URL(pfad, document.baseURI).href, jetzt: new Date(2026, 11, 17, 10, 15) });
    const daten = new Uint8Array(await r.blob.arrayBuffer());
    let binaer = '';
    for (let i = 0; i < daten.length; i += 0x8000) binaer += String.fromCharCode.apply(null, daten.subarray(i, i + 0x8000));
    return { b64: btoa(binaer), bytes: r.bytes, seiten: r.seiten, ms: r.ms, ersetzt: r.ersetzt, typ: r.blob.type };
  }, { fixture, anpassen });
}

function speichere(name, r) {
  const datei = path.join(AUSGABE, `${name}.pdf`);
  const daten = Buffer.from(r.b64, 'base64');
  fs.writeFileSync(datei, daten);
  return { datei, daten };
}

function pruefeGrundlagen(datei, daten, r) {
  assert.equal(daten.subarray(0, 5).toString('latin1'), '%PDF-');
  assert.equal(r.bytes, daten.length);
  assert.equal(r.typ, 'application/pdf');
  const info = werkzeug('pdfinfo', datei);
  const seiten = Number(/^Pages:\s+(\d+)/m.exec(info)[1]);
  assert.equal(r.seiten, seiten, 'Seitenzahl aus dem PDF');
  assert.match(info, /Page size:\s+595\.\d+ x 841\.\d+ pts \(A4\)/);
  const text = werkzeug('pdftotext', '-enc', 'UTF-8', datei, '-');
  for (let s = 1; s <= seiten; s++) assert.ok(text.includes(`Seite ${s} von ${seiten}`), `Seite ${s} von ${seiten} fehlt`);
  // kein Wort ragt über den rechten Rand der Inhaltsfläche hinaus (lange Wörter brechen um)
  const bbox = werkzeug('pdftotext', '-bbox', datei, '-');
  for (const m of bbox.matchAll(/xMax="([\d.]+)"[^>]*>([^<]*)<\/word>/g)) {
    assert.ok(Number(m[1]) <= RECHTS_MAX + 0.5, `Wort ragt über den Rand: ${m[2].slice(0, 40)} (${m[1]})`);
  }
  return { seiten, text };
}

module.exports = {
  name: 'pdf-protokoll',
  async run({ browser, baseUrl, origin, root }) {
    fs.mkdirSync(AUSGABE, { recursive: true });
    const schema = JSON.parse(execFileSync('node', ['--input-type=module', '-e',
      `import * as s from '${path.join(root, 'js/schema.js')}'; console.log(JSON.stringify(s));`], { encoding: 'utf8' }));
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const fremd = [];
    context.on('request', (r) => {
      if (!r.url().startsWith(origin) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) fremd.push(r.url());
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    const seitenFehler = [];
    page.on('pageerror', (e) => seitenFehler.push(e.message));
    try {
      await page.goto(baseUrl);
      await page.waitForSelector('h1');
      assert.equal(await page.evaluate(() => typeof globalThis.pdfMake), 'undefined', 'pdfmake erst bei Bedarf');

      // ---------- Beispiel ----------
      const rb = await erzeuge(page, 'beispielProtokoll');
      const b = speichere('beispiel', rb);
      const { seiten, text } = pruefeGrundlagen(b.datei, b.daten, rb);
      assert.ok(b.daten.length < 1024 * 1024, `Beispiel zu gross: ${b.daten.length}`);
      assert.ok(seiten >= 4, `nur ${seiten} Seiten`);
      assert.deepEqual(rb.ersetzt, []);
      for (const soll of ['Čolić', 'Łukasz', 'Brändli', 'STANDÜBERGABEPROTOKOLL', 'Probemesse 2027', '17.12.2026', 'Stückirain 10']) {
        assert.ok(text.includes(soll), `Text fehlt: ${soll}`);
      }
      for (const a of schema.ABSCHNITTE) assert.ok(text.includes(a.nr), `Abschnittsnummer ${a.nr}`);
      const flach = einheitlich(text);
      for (const r of schema.RECHTSTEXT) assert.ok(flach.includes(einheitlich(r.titel ? `${r.titel} ${r.text}` : r.text)), `Rechtstext: ${r.text.slice(0, 40)}`);
      for (const e of schema.ENTSCHEIDE) assert.ok(flach.includes(einheitlich(e.text)), `Entscheid: ${e.titel}`);
      for (const g of schema.GEWERKE) for (const pos of g.positionen) assert.ok(flach.includes(einheitlich(pos.text)), `Position ${pos.id}`);
      for (const u of schema.UNTERLAGEN) assert.ok(flach.includes(einheitlich(u.text)), `Unterlage ${u.id}`);

      const schriften = werkzeug('pdffonts', b.datei).split('\n').slice(2).filter(Boolean);
      for (const name of ['Inter', 'ReemKufi']) {
        const z = schriften.filter((l) => l.includes(name));
        assert.ok(z.length, `Schrift ${name} fehlt`);
        for (const l of z) assert.match(l, /\s+yes\s+(yes|no)\s+(yes|no)\s+\d+\s+\d+\s*$/, `nicht eingebettet: ${l}`);
      }
      const bilder = werkzeug('pdfimages', '-list', b.datei).split('\n').slice(2).filter(Boolean);
      // Unterschriften: zwei PNG-Bilder 300 x 150 (dazu das Logo als PNG und der Briefbogen als JPEG)
      const unterschriften = bilder.filter((l) => /^\s*\d+\s+\d+\s+image\s+300\s+150\s/.test(l));
      assert.equal(unterschriften.length, 2, `Unterschriftsbilder:\n${bilder.join('\n')}`);
      // Briefbogen auf jeder Seite, als ein einziges Objekt eingebettet; Logo nur auf Seite 1
      const spalten = bilder.map((l) => l.trim().split(/\s+/));
      const bogen = spalten.filter((c) => c[2] === 'image' && c[3] === '1653' && c[4] === '2338');
      assert.deepEqual(bogen.map((c) => Number(c[0])), Array.from({ length: seiten }, (_, i) => i + 1), 'Briefbogen auf jeder Seite');
      assert.equal(new Set(bogen.map((c) => c[10])).size, 1, 'Briefbogen nur einmal eingebettet');
      assert.deepEqual(spalten.filter((c) => c[2] === 'image' && c[3] === '1200' && c[4] === '314').map((c) => c[0]), ['1'], 'Logo nur auf Seite 1');

      // ---------- nur eine Unterschrift ----------
      const re = await erzeuge(page, 'beispielProtokoll', 'p.sigK = null; p.status = "abgeschlossen";');
      const e = speichere('eine-unterschrift', re);
      pruefeGrundlagen(e.datei, e.daten, re);
      const bilderE = werkzeug('pdfimages', '-list', e.datei).split('\n').slice(2).filter((l) => /^\s*\d+\s+\d+\s+image\s+300\s+150\s/.test(l));
      assert.equal(bilderE.length, 1);

      // ---------- leer ----------
      const rl = await erzeuge(page, 'leeresProtokoll');
      const l = speichere('leer', rl);
      const leer = pruefeGrundlagen(l.datei, l.daten, rl);
      assert.ok(leer.seiten >= 3, `leer nur ${leer.seiten} Seiten`);
      for (const a of schema.ABSCHNITTE) assert.ok(leer.text.includes(a.nr), `leer: Abschnitt ${a.nr}`);

      // ---------- Extrem, CPU 4-fach gedrosselt ----------
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const rx = await erzeuge(page, 'extremProtokoll');
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      const x = speichere('extrem', rx);
      const extrem = pruefeGrundlagen(x.datei, x.daten, rx);
      assert.ok(x.daten.length < 1.5 * 1024 * 1024, `Extrem zu gross: ${x.daten.length}`);
      assert.ok(rx.ms < 3000, `Extrem zu langsam: ${rx.ms} ms`);
      for (const z of ['П', 'р', 'и', 'в', 'е', 'т', '😀']) assert.ok(rx.ersetzt.includes(z), `nicht gemeldet: ${z}`);
      assert.ok(!extrem.text.includes('Привет'));
      assert.ok(extrem.text.includes('Łukasz Šimić'));
      assert.ok(extrem.text.includes('Zeile 30 mit längerem Text zur Vereinbarung.'), 'letzte Zeile der Vereinbarungen');
      assert.ok(einheitlich(extrem.text).replace(/ /g, '').includes('W'.repeat(80)), '80 Zeichen langes Wort vollständig');
      for (let n = 1; n <= 23; n++) assert.ok(extrem.text.includes(`MANGEL ${n}\n`) || extrem.text.includes(`MANGEL ${n} `), `Mangel ${n}`);
      fs.writeFileSync(path.join(AUSGABE, 'messwerte.json'), JSON.stringify({ beispiel: { bytes: rb.bytes, ms: rb.ms, seiten }, extrem: { bytes: rx.bytes, ms: rx.ms, seiten: extrem.seiten }, leer: { bytes: rl.bytes, seiten: leer.seiten } }, null, 2));
      console.log(`  Beispiel ${rb.bytes} B, ${seiten} S., ${rb.ms} ms; Extrem ${rx.bytes} B, ${extrem.seiten} S., ${rx.ms} ms gedrosselt; leer ${leer.seiten} S.`);

      assert.deepEqual(fremd, [], `fremde Anfragen: ${fremd.join(', ')}`);
      assert.deepEqual(seitenFehler, []);
    } finally {
      await context.close();
    }
  },
};
