// Leere Druckvorlage (Phase 5, Task 1): erzeugeVorlagePdf im Browser, Prüfung mit poppler.
// A4, höchstens 12 Seiten, Schriften eingebettet, unter 600 KB, alle Schema-Texte wortgleich, kein Entwurfs- oder
// Sperrvermerk, kein Wort über dem rechten Rand, jede Seite mit «Seite x von y», keine leere Seite, unter 3 s bei
// CPU-Drosselung 4. Die Datei und die gerenderten Seiten bleiben in <tmp>/uebergabe-pdf-vorlage/ liegen.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const werkzeug = (name, ...args) => execFileSync(`/usr/bin/${name}`, args, { encoding: 'utf8' });
const AUSGABE = path.join(os.tmpdir(), 'uebergabe-pdf-vorlage');
const einheitlich = (s) => s.replace(/\s+/g, ' ').trim();
const RECHTS_MAX = 595.28 - (18 * 72) / 25.4;
const UNTEN_MAX = 841.89 - (34 * 72) / 25.4;
const gross = (s) => s.normalize('NFC').toLocaleUpperCase('de-CH');

// Geschützte Texte, wie sie gesetzt werden (Titel und Labels in Versalien), wie tests/py/test_pdf_inhalt.py
function geschuetzteTexte(schema) {
  const soll = schema.RECHTSTEXT.map((r) => (r.titel ? `${r.titel} ${r.text}` : r.text));
  for (const e of schema.ENTSCHEIDE) soll.push(gross(e.titel), e.text, ...(e.terminLabel ? [e.terminLabel] : []));
  for (const g of schema.GEWERKE) soll.push(gross(g.titel), ...g.positionen.map((p) => p.text));
  soll.push(...schema.UNTERLAGEN.map((u) => u.text));
  soll.push(...schema.STATUS.map((s) => s.beschreibung), ...schema.STATUS.map((s) => s.label));
  soll.push(...schema.PRIORITAETEN.map((p) => p.text));
  soll.push(...schema.ABSCHNITTE.map((a) => `${a.nr} ${gross(a.titel)}`));
  soll.push(...Object.values(schema.FELDER).map((f) => gross(f.label)));
  soll.push(...Object.values(schema.MANGEL_FELDER).map(gross));
  const t = schema.TEXTE;
  soll.push(gross(t.titel), t.untertitel, t.grundlage, t.hinweisNachbestellungen, gross(t.prioTitel), gross(t.anwesende),
    gross(t.kopfKunde), gross(t.kopfEvenoment), gross(t.sigKunde), gross(t.sigEvenoment));
  soll.push(...[...t.anwesendeSpalten, ...t.schluesselSpalten, ...t.nachbestSpalten].map(gross));
  soll.push(...schema.SCHLUESSEL_VORGABEN);
  for (const g of schema.GEWERKE) soll.push(gross(`${t.platzhalterBemerkungZu} ${g.titel}`));
  for (let n = 1; n <= 6; n++) soll.push(`MANGEL ${n}`);
  return soll;
}

async function erzeuge(page) {
  return page.evaluate(async () => {
    const { erzeugeVorlagePdf } = await import('./js/pdf/erzeuge.js');
    const r = await erzeugeVorlagePdf({ assetUrl: (pfad) => new URL(pfad, document.baseURI).href, jetzt: new Date(2026, 11, 17, 10, 15) });
    const daten = new Uint8Array(await r.blob.arrayBuffer());
    let binaer = '';
    for (let i = 0; i < daten.length; i += 0x8000) binaer += String.fromCharCode.apply(null, daten.subarray(i, i + 0x8000));
    return { b64: btoa(binaer), bytes: r.bytes, seiten: r.seiten, ms: r.ms, typ: r.blob.type, schluessel: Object.keys(r).sort() };
  });
}

module.exports = {
  name: 'pdf-vorlage',
  async run({ browser, baseUrl, origin, root }) {
    fs.rmSync(AUSGABE, { recursive: true, force: true });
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

      // Erzeugung bei CPU-Drosselung 4 (erster Aufruf: pdfmake, Schriften und Bilder laden inklusive)
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const r = await erzeuge(page);
      const r2 = await erzeuge(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      assert.deepEqual(r.schluessel, ['blob', 'bytes', 'ms', 'seiten']);
      assert.ok(r.ms < 3000, `Vorlage zu langsam: ${r.ms} ms`);
      assert.ok(r2.ms < 3000, `Vorlage zu langsam (zweiter Aufruf): ${r2.ms} ms`);
      assert.equal(r.typ, 'application/pdf');

      const datei = path.join(AUSGABE, 'vorlage.pdf');
      const daten = Buffer.from(r.b64, 'base64');
      fs.writeFileSync(datei, daten);
      assert.equal(daten.subarray(0, 5).toString('latin1'), '%PDF-');
      assert.equal(r.bytes, daten.length);
      assert.ok(daten.length < 600 * 1024, `Vorlage zu gross: ${daten.length}`);

      const info = werkzeug('pdfinfo', datei);
      const seiten = Number(/^Pages:\s+(\d+)/m.exec(info)[1]);
      assert.equal(r.seiten, seiten, 'Seitenzahl aus dem PDF');
      assert.match(info, /Page size:\s+595\.\d+ x 841\.\d+ pts \(A4\)/);
      assert.ok(seiten <= 12, `zu viele Seiten: ${seiten}`);
      assert.ok(seiten >= 6, `verdächtig wenige Seiten: ${seiten}`);

      const schriften = werkzeug('pdffonts', datei).split('\n').slice(2).filter(Boolean);
      for (const name of ['Inter', 'ReemKufi']) assert.ok(schriften.some((l) => l.includes(name)), `Schrift ${name} fehlt`);
      for (const l of schriften) assert.match(l, /\s+yes\s+(yes|no)\s+(yes|no)\s+\d+\s+\d+\s*$/, `nicht eingebettet: ${l}`);

      const text = werkzeug('pdftotext', '-enc', 'UTF-8', datei, '-');
      const roh = werkzeug('pdftotext', '-raw', '-enc', 'UTF-8', datei, '-');
      for (let s = 1; s <= seiten; s++) assert.ok(text.includes(`Seite ${s} von ${seiten}`), `Seite ${s} von ${seiten} fehlt`);
      const flach = einheitlich(roh);
      const fehlt = geschuetzteTexte(schema).filter((s) => !flach.includes(einheitlich(s)));
      assert.deepEqual(fehlt, [], 'Schema-Texte fehlen im PDF');
      for (const verboten of ['ENTWURF', 'GESPERRT', 'Entwurf', 'Gesperrt', schema.APP_TEXTE.keineMaengel, schema.TEXTE.keineNachbestellungen,
        schema.APP_TEXTE.fotoFehlt, 'FOTOS', 'MANGEL 7']) {
        assert.ok(!text.includes(verboten) && !roh.includes(verboten), `darf nicht in der Vorlage stehen: ${verboten}`);
      }
      assert.ok(!/Stand \d/.test(text), 'keine Stand-Zeile');

      // kein Wort über dem rechten Rand, kein Text in der Fusszone ausser der Fusszeile
      const bbox = werkzeug('pdftotext', '-bbox', datei, '-');
      for (const m of bbox.matchAll(/xMax="([\d.]+)"[^>]*>([^<]*)<\/word>/g)) {
        assert.ok(Number(m[1]) <= RECHTS_MAX + 0.5, `Wort ragt über den Rand: ${m[2].slice(0, 40)} (${m[1]})`);
      }
      // keine leere Seite: jede Seite hat Text im Inhaltsbereich (über der Fusszone)
      const proSeite = bbox.split('<page ').slice(1);
      assert.equal(proSeite.length, seiten);
      proSeite.forEach((s, i) => {
        const woerter = [...s.matchAll(/yMax="([\d.]+)"[^>]*>([^<]*)<\/word>/g)].filter((m) => Number(m[1]) < UNTEN_MAX && m[2].trim());
        assert.ok(woerter.length >= 5, `Seite ${i + 1} ist (fast) leer`);
      });

      // Bilder: Briefbogen auf jeder Seite (einmal eingebettet), Logo nur auf Seite 1, sonst keine
      const bilder = werkzeug('pdfimages', '-list', datei).split('\n').slice(2).filter(Boolean).map((l) => l.trim().split(/\s+/));
      const bogen = bilder.filter((c) => c[2] === 'image' && c[3] === '1653' && c[4] === '2338');
      assert.deepEqual(bogen.map((c) => Number(c[0])), Array.from({ length: seiten }, (_, i) => i + 1), 'Briefbogen auf jeder Seite');
      assert.deepEqual(bilder.filter((c) => c[2] === 'image' && c[3] === '1200' && c[4] === '314').map((c) => c[0]), ['1'], 'Logo nur auf Seite 1');
      assert.equal(bilder.filter((c) => c[2] === 'image').length, seiten + 1, `nur Briefbogen und Logo:\n${bilder.map((c) => c.join(' ')).join('\n')}`);

      // Seiten zur Sichtprüfung
      execFileSync('/usr/bin/pdftoppm', ['-r', '80', '-png', datei, path.join(AUSGABE, 'seite')]);
      console.log(`  Vorlage ${r.bytes} B, ${seiten} S., ${r.ms} ms und ${r2.ms} ms gedrosselt`);
      fs.writeFileSync(path.join(AUSGABE, 'messwerte.json'), JSON.stringify({ bytes: r.bytes, seiten, ms: r.ms, ms2: r2.ms }, null, 2));

      assert.deepEqual(fremd, [], `fremde Anfragen: ${fremd.join(', ')}`);
      assert.deepEqual(seitenFehler, []);
    } finally {
      await context.close();
    }
  },
};
