// PDF-Dokument (Phase 2, Task 2): erzeugePdf im Browser mit den drei Beispielprotokollen, Prüfung mit poppler.
// Phase 3, Task 3: Fotos pro Mangel (0, 1, 3, 4 und 10 Fotos), JPEG unverändert im PDF, nichts über dem Rand.
// Die erzeugten Dateien bleiben in <tmp>/uebergabe-pdf-protokoll/ für tests/py/test_pdf_inhalt.py liegen.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const werkzeug = (name, ...args) => execFileSync(`/usr/bin/${name}`, args, { encoding: 'utf8' });
const AUSGABE = path.join(os.tmpdir(), 'uebergabe-pdf-protokoll');
const einheitlich = (s) => s.replace(/\s+/g, ' ').trim();
// Inhaltsbreite: A4 595.28 pt minus rechter Rand 18 mm
const RECHTS_MAX = 595.28 - (18 * 72) / 25.4;
const LINKS_MIN = (29.2 * 72) / 25.4;
const UNTEN_MAX = 841.89 - (34 * 72) / 25.4;

// Im Browser: Fixture bauen, PDF erzeugen, Bytes als Base64 zurück.
// fotos: Argumente für fotoProtokoll; die Bilder liefert ladeFoto aus tests/fixtures/fotos.js, ohne die IDs in «fehlen».
async function erzeuge(page, fixture, anpassen = '', { fotos, fehlen = [], kaputt = [] } = {}) {
  return page.evaluate(async ({ fixture, anpassen, fotos, fehlen, kaputt }) => {
    const { erzeugePdf } = await import('./js/pdf/erzeuge.js');
    const fx = await import('./tests/fixtures/beispiel.js');
    const fo = await import('./tests/fixtures/fotos.js');
    const p = fotos ? fx[fixture](fotos) : fx[fixture]();
    if (anpassen) new Function('p', anpassen)(p);
    // kaputt: JPEG-Anfang, danach Müll (lässt sich nicht dekodieren)
    const muell = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Array.from({ length: 300 }, (_, i) => (i * 37) % 256)]).buffer;
    const ladeFoto = fotos ? async (id) => (fehlen.includes(id) ? null : kaputt.includes(id) ? muell() : fo.fotoBytes(fo.fotoNummer(id)).buffer) : undefined;
    const r = await erzeugePdf(p, { assetUrl: (pfad) => new URL(pfad, document.baseURI).href, jetzt: new Date(2026, 11, 17, 10, 15), ladeFoto });
    const daten = new Uint8Array(await r.blob.arrayBuffer());
    let binaer = '';
    for (let i = 0; i < daten.length; i += 0x8000) binaer += String.fromCharCode.apply(null, daten.subarray(i, i + 0x8000));
    return { b64: btoa(binaer), bytes: r.bytes, seiten: r.seiten, ms: r.ms, ersetzt: r.ersetzt, typ: r.blob.type, fehlendeFotos: r.fehlendeFotos };
  }, { fixture, anpassen, fotos, fehlen, kaputt });
}

// Fotos im PDF: pdfimages listet jedes Foto genau einmal als JPEG mit seinen Massen, die ausgelesenen JPEG-Daten
// sind byte-gleich mit den Eingaben (keine Neukomprimierung), kein Bild liegt ausserhalb der Inhaltsfläche,
// keine Seite ist leer. erwartet: Foto-Nummern (fotoBytes aus tests/fixtures/fotos.js).
function pruefeFotos(datei, seiten, erwartet, fo) {
  const zeilen = werkzeug('pdfimages', '-list', datei).split('\n').slice(2).filter(Boolean).map((l) => l.trim().split(/\s+/));
  const bilder = zeilen.filter((c) => c[2] === 'image' && !(c[3] === '1653' && c[4] === '2338')); // ohne Briefbogen
  // Fotos: ohne Logo (1200 x 314) und Unterschriften (300 x 150)
  const fotos = bilder.filter((c) => !(c[3] === '1200' && c[4] === '314') && !(c[3] === '300' && c[4] === '150'));
  assert.equal(fotos.length, erwartet.length, `Anzahl Fotos im PDF:\n${fotos.map((c) => c.join(' ')).join('\n')}`);
  assert.ok(fotos.every((c) => c[8] === 'jpeg'), 'alle Fotos als JPEG');
  assert.equal(new Set(fotos.map((c) => c[10])).size, erwartet.length, 'jedes Foto ein eigenes Objekt');
  const masse = fotos.map((c) => `${c[3]}x${c[4]}`).sort();
  assert.deepEqual(masse, erwartet.map((n) => `${fo.fotoMasse(n).breite}x${fo.fotoMasse(n).hoehe}`).sort());
  // JPEG-Durchreichung: ausgelesene Datenströme gleich den Eingaben
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'fotos-'));
  try {
    execFileSync('/usr/bin/pdfimages', ['-j', datei, path.join(ordner, 'b')]);
    const jpegs = fs.readdirSync(ordner).filter((f) => f.endsWith('.jpg')).map((f) => fs.readFileSync(path.join(ordner, f)));
    for (const n of erwartet) {
      const soll = Buffer.from(fo.fotoBytes(n));
      assert.equal(jpegs.filter((j) => j.equals(soll)).length, 1, `Foto ${n} nicht unverändert im PDF`);
    }
  } finally {
    fs.rmSync(ordner, { recursive: true, force: true });
  }
  // Bildpositionen (pdftohtml, Punkte): innerhalb der Inhaltsfläche, Briefbogen ausgenommen
  const html = fs.mkdtempSync(path.join(os.tmpdir(), 'pos-'));
  let mitBildern;
  try {
    execFileSync('/usr/bin/pdftohtml', ['-xml', '-zoom', '1', '-q', datei, path.join(html, 'p')]);
    mitBildern = fs.readFileSync(path.join(html, 'p.xml'), 'utf8');
  } finally {
    fs.rmSync(html, { recursive: true, force: true });
  }
  const seitenMitInhalt = new Set();
  let geprueft = 0;
  for (const seite of mitBildern.split('<page ').slice(1)) {
    const nr = Number(/number="(\d+)"/.exec(seite)[1]);
    for (const m of seite.matchAll(/<image top="(-?\d+)" left="(-?\d+)" width="(\d+)" height="(\d+)"/g)) {
      const [oben, links, breite, hoehe] = m.slice(1).map(Number);
      if (breite >= 590) continue; // Briefbogen
      geprueft += 1;
      seitenMitInhalt.add(nr);
      assert.ok(links >= LINKS_MIN - 1.5 && links + breite <= RECHTS_MAX + 1.5, `Bild auf Seite ${nr} ausserhalb der Breite: ${links} + ${breite}`);
      assert.ok(oben >= 0 && oben + hoehe <= UNTEN_MAX + 1.5, `Bild auf Seite ${nr} in der Fusszone: ${oben} + ${hoehe}`);
    }
    // Text im Inhaltsbereich (ohne Fusszeile)
    for (const m of seite.matchAll(/<text top="(\d+)"[^>]*>(.*?)<\/text>/g)) if (Number(m[1]) < UNTEN_MAX && m[2].replace(/<[^>]+>/g, '').trim()) seitenMitInhalt.add(nr);
  }
  assert.equal(geprueft, bilder.length, 'Fotos, Logo und Unterschriften in der Positionsprüfung');
  for (let s = 1; s <= seiten; s++) assert.ok(seitenMitInhalt.has(s), `Seite ${s} ist leer`);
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
      // Gewerke ohne Auswahl (F bis M) fehlen im PDF, eine Zeile nennt sie; A bis E stehen vollständig da
      const sammel = einheitlich(schema.APP_TEXTE.pdfGewerkeOhneAuswahl.replace('{liste}', schema.GEWERKE.slice(5).map((g) => `${g.code} ${g.titel}`).join(', ')));
      assert.ok(flach.includes(sammel), `Zeile zu den weggelassenen Gewerken fehlt: ${sammel}`);
      for (const g of schema.GEWERKE.slice(0, 5)) for (const pos of g.positionen) assert.ok(flach.includes(einheitlich(pos.text)), `Position ${pos.id}`);
      const ohneZeile = flach.replace(sammel, '');
      for (const g of schema.GEWERKE.slice(5)) {
        assert.ok(!ohneZeile.includes(einheitlich(g.titel.toUpperCase())), `Kopf von Gewerk ${g.code} steht im PDF`);
        for (const pos of g.positionen) assert.ok(!ohneZeile.includes(einheitlich(pos.text)), `Position ${pos.id} steht im PDF`);
      }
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

      // ---------- alle Gewerke bearbeitet: alle 71 Positionen, keine Zeile zu weggelassenen Gewerken ----------
      const rAlle = await erzeuge(page, 'beispielMitAllenGewerken');
      const al = speichere('beispiel-alle-gewerke', rAlle);
      const alle = pruefeGrundlagen(al.datei, al.daten, rAlle);
      const flachAlle = einheitlich(alle.text);
      for (const g of schema.GEWERKE) for (const pos of g.positionen) assert.ok(flachAlle.includes(einheitlich(pos.text)), `alle Gewerke: Position ${pos.id}`);
      assert.ok(!flachAlle.includes('Ohne Auswahl:') && !flachAlle.includes('Nicht Teil des Auftrags (n.A.):'), 'Zeile zu weggelassenen Gewerken ohne Anlass');
      for (const g of schema.GEWERKE) assert.ok(flachAlle.includes(einheitlich(g.titel.toUpperCase())), `alle Gewerke: Kopf von Gewerk ${g.code} (Gegenprobe zum Weglassen)`);
      assert.ok(alle.seiten > seiten, `ohne Weglassen wird das PDF nicht kürzer (${alle.seiten} gegen ${seiten} Seiten)`);

      // ---------- leer ----------
      const rl = await erzeuge(page, 'leeresProtokoll');
      const l = speichere('leer', rl);
      const leer = pruefeGrundlagen(l.datei, l.daten, rl);
      assert.ok(leer.seiten >= 3, `leer nur ${leer.seiten} Seiten`);
      for (const a of schema.ABSCHNITTE) assert.ok(leer.text.includes(a.nr), `leer: Abschnitt ${a.nr}`);
      assert.ok(einheitlich(leer.text).includes(einheitlich(schema.APP_TEXTE.pdfGewerkeOhneAuswahl.replace('{liste}', schema.GEWERKE.map((g) => `${g.code} ${g.titel}`).join(', ')))), 'leer: Zeile zu den Gewerken fehlt');
      assert.ok(!einheitlich(leer.text).includes(einheitlich(schema.GEWERKE[0].positionen[0].text)), 'leer: Gewerk A steht im PDF');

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

      // ---------- Fotos: Mängel mit 0, 1, 4 und 3 Fotos, lange Bildunterschrift ----------
      const fo = await import(pathToFileURL(path.join(root, 'tests/fixtures/fotos.js')).href);
      const lang = `${'Lange Bildunterschrift mit vielen Wörtern '.repeat(5)}${'Z'.repeat(60)}`;
      const rg = await erzeuge(page, 'fotoProtokoll', `p.maengel[2].fotos[1].bildtext = ${JSON.stringify(lang)};`, { fotos: [0, 1, 4, 3] });
      const g = speichere('fotos-gemischt', rg);
      const gemischt = pruefeGrundlagen(g.datei, g.daten, rg);
      assert.deepEqual(rg.fehlendeFotos, []);
      pruefeFotos(g.datei, gemischt.seiten, [1, 2, 3, 4, 5, 6, 7, 8], fo);
      for (const n of [1, 2, 4, 5, 6, 7, 8]) assert.ok(gemischt.text.includes(`Bildtext ${n}`), `Bildunterschrift ${n}`);
      assert.ok(einheitlich(gemischt.text).replace(/ /g, '').includes('Z'.repeat(60)), 'lange Bildunterschrift vollständig');
      for (let n = 1; n <= 4; n++) assert.ok(gemischt.text.includes(`MANGEL ${n}`), `Mangel ${n}`);

      // ---------- Fotos: ein Bild fehlt im Speicher ----------
      const rf = await erzeuge(page, 'fotoProtokoll', '', { fotos: [3], fehlen: ['foto-2'] });
      const f = speichere('fotos-fehlt', rf);
      const fehlt = pruefeGrundlagen(f.datei, f.daten, rf);
      assert.deepEqual(rf.fehlendeFotos, ['foto-2']);
      pruefeFotos(f.datei, fehlt.seiten, [1, 3], fo);
      assert.ok(fehlt.text.includes(schema.APP_TEXTE.fotoFehlt), 'Platzhalter');
      assert.ok(fehlt.text.includes('Bildtext 2'), 'Bildunterschrift des fehlenden Fotos');

      // ---------- Fotos: kaputte Bilddaten (JPEG-Anfang, sonst Müll) lassen die Erzeugung nicht scheitern ----------
      const rk = await erzeuge(page, 'fotoProtokoll', '', { fotos: [3], kaputt: ['foto-2'] });
      const k = speichere('fotos-kaputt', rk);
      const kaputt = pruefeGrundlagen(k.datei, k.daten, rk);
      assert.deepEqual(rk.fehlendeFotos, ['foto-2'], 'kaputtes Foto gilt als fehlend');
      pruefeFotos(k.datei, kaputt.seiten, [1, 3], fo);
      assert.ok(kaputt.text.includes(schema.APP_TEXTE.fotoFehlt), 'Platzhalter für das kaputte Foto');

      // ---------- Fotos: 10 Fotos in einem Mangel, CPU 4-fach gedrosselt ----------
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const rz = await erzeuge(page, 'fotoProtokoll', '', { fotos: [10] });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      const z = speichere('fotos-10', rz);
      const zehn = pruefeGrundlagen(z.datei, z.daten, rz);
      pruefeFotos(z.datei, zehn.seiten, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], fo);
      const fotoBytes = Array.from({ length: 10 }, (_, i) => fo.fotoBytes(i + 1).length).reduce((a, b) => a + b, 0);
      assert.ok(z.daten.length < 2 * 1024 * 1024, `10 Fotos: PDF zu gross: ${z.daten.length}`);
      assert.ok(rz.ms < 3000, `10 Fotos zu langsam: ${rz.ms} ms`);
      for (let n = 1; n <= 10; n++) assert.ok(zehn.text.includes(`Bildtext ${n}`), `Bildunterschrift ${n}`);
      // ---------- Abgeschlossen mit Fotos (Phase 4, Task 2): Sperrvermerk statt Entwurfsvermerk ----------
      const entwurfLabel = schema.APP_TEXTE.entwurfHinweis.toLocaleUpperCase('de-CH');
      assert.ok(gemischt.text.includes(entwurfLabel), 'Entwurf zeigt den Entwurfsvermerk');
      assert.ok(!gemischt.text.includes('GESPERRT'), 'Entwurf ohne Sperrvermerk');
      // lockedAt und erwarteter Satz in der lokalen Zeit des Browsers (dieselbe Date-Rechnung wie im Code)
      const sperre = await page.evaluate((vorlage) => {
        const iso = new Date(2026, 11, 17, 11, 8, 30).toISOString();
        const d = new Date(iso);
        const zwei = (n) => String(n).padStart(2, '0');
        const satz = vorlage.replace('{datum}', `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}.${d.getFullYear()}`)
          .replace('{zeit}', `${zwei(d.getHours())}:${zwei(d.getMinutes())}`);
        return { iso, satz };
      }, schema.APP_TEXTE.sperrvermerk);
      assert.ok(sperre.satz.includes('am 17.12.2026 um 11:08 abgeschlossen'), sperre.satz);
      const ra = await erzeuge(page, 'fotoProtokoll', `p.status = 'abgeschlossen'; p.lockedAt = ${JSON.stringify(sperre.iso)};`, { fotos: [0, 1, 4, 3] });
      const a = speichere('abgeschlossen-fotos', ra);
      const abg = pruefeGrundlagen(a.datei, a.daten, ra);
      pruefeFotos(a.datei, abg.seiten, [1, 2, 3, 4, 5, 6, 7, 8], fo);
      assert.ok(abg.text.includes('GESPERRT'), 'Label GESPERRT');
      assert.ok(einheitlich(abg.text).includes(einheitlich(sperre.satz)), `Sperrsatz fehlt:\n${abg.text.slice(0, 600)}`);
      assert.ok(!abg.text.includes('ENTWURF'), 'kein Entwurfsvermerk');
      assert.ok(!/Stand \d/.test(abg.text), 'keine Stand-Zeile');
      assert.equal(abg.seiten, gemischt.seiten, 'gleiche Seitenzahl wie der Entwurf');

      // Seiten zur Sichtprüfung
      for (const name of ['fotos-gemischt', 'fotos-fehlt', 'fotos-10', 'abgeschlossen-fotos']) {
        execFileSync('/usr/bin/pdftoppm', ['-r', '70', '-png', path.join(AUSGABE, `${name}.pdf`), path.join(AUSGABE, `${name}-seite`)]);
      }

      fs.writeFileSync(path.join(AUSGABE, 'messwerte.json'), JSON.stringify({
        beispiel: { bytes: rb.bytes, ms: rb.ms, seiten }, extrem: { bytes: rx.bytes, ms: rx.ms, seiten: extrem.seiten }, leer: { bytes: rl.bytes, seiten: leer.seiten },
        fotos10: { bytes: rz.bytes, fotoBytes, ms: rz.ms, seiten: zehn.seiten }, fotosGemischt: { bytes: rg.bytes, seiten: gemischt.seiten },
      }, null, 2));
      console.log(`  Beispiel ${rb.bytes} B, ${seiten} S., ${rb.ms} ms; Extrem ${rx.bytes} B, ${extrem.seiten} S., ${rx.ms} ms gedrosselt; leer ${leer.seiten} S.`);
      console.log(`  10 Fotos (${fotoBytes} B): PDF ${rz.bytes} B, ${zehn.seiten} S., ${rz.ms} ms gedrosselt; gemischt ${rg.bytes} B, ${gemischt.seiten} S.`);

      assert.deepEqual(fremd, [], `fremde Anfragen: ${fremd.join(', ')}`);
      assert.deepEqual(seitenFehler, []);
    } finally {
      await context.close();
    }
  },
};
