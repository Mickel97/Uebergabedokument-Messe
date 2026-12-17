// Unterschriftenfeld (js/signature.js): Maus, Touch, Stift, Grössenänderung, Schreibschutz.
// Die Testseite wird hier selbst gebaut: App laden, Inhalt ersetzen, Modul relativ importieren.
const assert = require('node:assert/strict');

// Baut auf der geladenen Seite ein Canvas auf und hängt das Unterschriftenfeld daran.
// Eine hohe Fläche darunter macht die Seite scrollbar, damit ein Scrollen beim Zeichnen auffällt.
async function aufbauen(page, baseUrl, { breite = '300px', hoehe = '150px' } = {}) {
  await page.goto(baseUrl);
  await page.waitForSelector('h1');
  await page.evaluate(
    async ({ breite, hoehe }) => {
      document.body.innerHTML = '';
      document.body.style.margin = '0';
      const c = document.createElement('canvas');
      c.id = 'sig';
      c.style.cssText = `display:block; box-sizing:border-box; width:${breite}; height:${hoehe}; margin:40px 20px; border:1px solid #999`;
      document.body.append(c);
      const lang = document.createElement('div');
      lang.style.height = '3000px';
      document.body.append(lang);
      window.scrollTo(0, 0);
      const { createSignaturePad } = await import('./js/signature.js');
      window.__aenderungen = [];
      window.__pad = createSignaturePad(c, { onChange: (d) => window.__aenderungen.push(d) });
    },
    { breite, hoehe },
  );
}

// Zählt dunkle Pixel und liefert ihren Umriss in Canvas-Pixeln.
function analyse(page) {
  return page.evaluate(() => {
    const c = document.getElementById('sig');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 128 && d[i] < 80 && d[i + 1] < 80 && d[i + 2] < 80) {
        n++;
        const p = i / 4, x = p % c.width, y = Math.floor(p / c.width);
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    return { n, x0, y0, x1, y1, breite: c.width, hoehe: c.height };
  });
}

// Zählt dunkle Pixel in einem Rechteck (CSS-Pixel relativ zum Canvas-Inhalt).
function dunkelIn(page, x, y, w, h) {
  return page.evaluate(
    ({ x, y, w, h }) => {
      const c = document.getElementById('sig');
      const s = c.width / c.clientWidth;
      const d = c.getContext('2d').getImageData(Math.round(x * s), Math.round(y * s), Math.round(w * s), Math.round(h * s)).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) n++;
      return n;
    },
    { x, y, w, h },
  );
}

// Ecke oben links des Zeichenbereichs (innerhalb des Rahmens) in Seitenkoordinaten
async function ursprung(page) {
  return page.evaluate(() => {
    const c = document.getElementById('sig');
    const r = c.getBoundingClientRect();
    return { x: r.left + c.clientLeft, y: r.top + c.clientTop };
  });
}

const aenderungen = (page) => page.evaluate(() => window.__aenderungen.map((d) => (d === null ? null : d.slice(0, 22))));

async function mausStrich(page, punkte) {
  const o = await ursprung(page);
  await page.mouse.move(o.x + punkte[0][0], o.y + punkte[0][1]);
  await page.mouse.down();
  for (const [x, y] of punkte.slice(1)) await page.mouse.move(o.x + x, o.y + y, { steps: 4 });
  await page.mouse.up();
}

const ZICKZACK = [[30, 100], [80, 40], [130, 110], [180, 40], [230, 110], [270, 60]];

async function mausTests(browser, baseUrl) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await aufbauen(page, baseUrl);

  // Auflösung: Pixelgrösse = CSS-Grösse (ohne Rahmen) mal devicePixelRatio
  let a = await analyse(page);
  const innen = await page.evaluate(() => [document.getElementById('sig').clientWidth, document.getElementById('sig').clientHeight]);
  assert.deepEqual([a.breite, a.hoehe], [innen[0] * 2, innen[1] * 2], 'Canvas nicht mit devicePixelRatio skaliert');
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('sig')).touchAction), 'none');
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('sig')).userSelect), 'none');
  assert.equal(await page.evaluate(() => window.__pad.istLeer()), true);
  assert.equal(await page.evaluate(() => window.__pad.toDataURL()), null);

  // Strich mit der Maus: onChange erst nach dem Loslassen, genau einmal
  const o = await ursprung(page);
  await page.mouse.move(o.x + 30, o.y + 100);
  await page.mouse.down();
  await page.mouse.move(o.x + 80, o.y + 40, { steps: 5 });
  assert.deepEqual(await aenderungen(page), [], 'onChange schon während des Strichs');
  for (const [x, y] of ZICKZACK.slice(2)) await page.mouse.move(o.x + x, o.y + y, { steps: 4 });
  await page.mouse.up();
  assert.deepEqual(await aenderungen(page), ['data:image/png;base64,']);
  assert.equal(await page.evaluate(() => window.__pad.istLeer()), false);
  a = await analyse(page);
  assert.ok(a.n > 300, `zu wenig gezeichnet: ${a.n} dunkle Pixel`);
  // Strichfarbe #101011
  const farbe = await page.evaluate(() => {
    const c = document.getElementById('sig');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 255) return [d[i], d[i + 1], d[i + 2]];
    return null;
  });
  // #101011 (Canvas rundet je nach Farbraum um 1 bis 2 Stufen)
  assert.ok(farbe && [0x10, 0x10, 0x11].every((soll, i) => Math.abs(farbe[i] - soll) <= 2), `Strichfarbe ${farbe}`);

  // toDataURL entspricht der Zeichnung, load stellt sie wieder her (nach dem Löschen)
  const gespeichert = await page.evaluate(() => window.__pad.toDataURL());
  assert.ok(gespeichert.startsWith('data:image/png'));
  const original = a.n;
  await page.evaluate(() => window.__pad.clear());
  assert.deepEqual((await aenderungen(page)).slice(-1), [null], 'clear meldet nicht null');
  assert.equal(await page.evaluate(() => window.__pad.istLeer()), true);
  assert.equal(await page.evaluate(() => window.__pad.toDataURL()), null);
  assert.equal((await analyse(page)).n, 0, 'clear lässt Pixel stehen');
  const vorLoad = (await aenderungen(page)).length;
  const lauf = await page.evaluate(async (d) => {
    const p = window.__pad.load(d);
    const istPromise = p instanceof Promise;
    await p;
    return istPromise;
  }, gespeichert);
  assert.equal(lauf, true, 'load liefert kein Promise');
  a = await analyse(page);
  assert.ok(Math.abs(a.n - original) / original <= 0.05, `nach load ${a.n} statt ${original} dunkle Pixel`);
  assert.equal(await page.evaluate(() => window.__pad.istLeer()), false);
  assert.equal((await aenderungen(page)).length, vorLoad, 'load löst onChange aus');
  // load(null) leert ohne Meldung, kaputte Daten werfen einen Fehler
  await page.evaluate(() => window.__pad.load(null));
  assert.equal(await page.evaluate(() => window.__pad.istLeer()), true);
  assert.equal((await analyse(page)).n, 0);
  const fehler = await page.evaluate(() => window.__pad.load('data:image/png;base64,kaputt').then(() => 'ok', (e) => e.message));
  assert.notEqual(fehler, 'ok', 'kaputte Unterschrift ohne Fehler geladen');
  assert.equal(await page.evaluate(() => window.__pad.istLeer()), true);
  await page.evaluate((d) => window.__pad.load(d), gespeichert);

  // Tippen ohne Bewegung ergibt einen Punkt
  await page.evaluate(() => window.__pad.clear());
  const vorPunkt = (await aenderungen(page)).length;
  await page.mouse.click(o.x + 150, o.y + 75);
  assert.equal((await aenderungen(page)).length, vorPunkt + 1);
  assert.equal(await page.evaluate(() => window.__pad.istLeer()), false);
  const punkt = await dunkelIn(page, 145, 70, 10, 10);
  assert.ok(punkt > 0, 'kein Punkt gezeichnet');
  // Rechte Maustaste zeichnet nicht
  await page.evaluate(() => window.__pad.clear());
  await page.mouse.move(o.x + 30, o.y + 30);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(o.x + 200, o.y + 100, { steps: 5 });
  await page.mouse.up({ button: 'right' });
  assert.equal((await analyse(page)).n, 0, 'rechte Maustaste zeichnet');

  // Schreibschutz: kein Zeichnen, Zeichnung bleibt sichtbar, danach wieder frei
  await page.evaluate((d) => window.__pad.load(d), gespeichert);
  const vorSchutz = (await analyse(page)).n;
  await page.evaluate(() => window.__pad.setzeSchreibschutz(true));
  const vorSchutzMeldungen = (await aenderungen(page)).length;
  await mausStrich(page, [[20, 20], [280, 20], [280, 130]]);
  await page.mouse.click(o.x + 10, o.y + 140);
  assert.equal((await analyse(page)).n, vorSchutz, 'trotz Schreibschutz gezeichnet');
  assert.equal((await aenderungen(page)).length, vorSchutzMeldungen, 'onChange trotz Schreibschutz');
  await page.evaluate(() => window.__pad.setzeSchreibschutz(false));
  await mausStrich(page, [[20, 20], [280, 20], [280, 130]]);
  assert.ok((await analyse(page)).n > vorSchutz, 'nach Aufheben des Schreibschutzes kein Zeichnen');

  // pointercancel beendet den Strich: Zeichnung bleibt, genau eine Meldung
  await page.evaluate(() => window.__pad.clear());
  const vorCancel = (await aenderungen(page)).length;
  await page.evaluate(() => {
    const c = document.getElementById('sig');
    const r = c.getBoundingClientRect();
    const ev = (typ, x, y) => new PointerEvent(typ, { pointerId: 77, pointerType: 'touch', isPrimary: true, bubbles: true, button: 0, buttons: 1, clientX: r.left + x, clientY: r.top + y });
    c.dispatchEvent(ev('pointerdown', 40, 40));
    c.dispatchEvent(ev('pointermove', 120, 90));
    c.dispatchEvent(ev('pointermove', 200, 50));
    c.dispatchEvent(ev('pointercancel', 200, 50));
  });
  assert.equal((await aenderungen(page)).length, vorCancel + 1, 'pointercancel ohne genau eine Meldung');
  assert.ok((await analyse(page)).n > 0, 'Strich nach pointercancel verloren');
  // Danach nimmt das Feld neue Striche an (kein hängender Zeiger)
  const vorNeu = (await analyse(page)).n;
  await mausStrich(page, [[40, 130], [260, 130]]);
  assert.ok((await analyse(page)).n > vorNeu, 'nach pointercancel blockiert');

  await context.close();
}

async function groessenTests(browser, baseUrl) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  // Breite folgt dem Fenster, Höhe fest: ein breiteres Fenster ändert das Seitenverhältnis
  await aufbauen(page, baseUrl, { breite: 'calc(100% - 40px)', hoehe: '150px' });
  await mausStrich(page, ZICKZACK);
  const vor = await analyse(page);
  const verhaeltnisVor = (vor.x1 - vor.x0) / (vor.y1 - vor.y0);

  await page.setViewportSize({ width: 780, height: 844 });
  await page.waitForFunction((b) => document.getElementById('sig').width !== b, vor.breite);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const nach = await analyse(page);
  const innen = await page.evaluate(() => document.getElementById('sig').clientWidth);
  assert.equal(nach.breite, innen * 2, 'Canvas nach Grössenänderung nicht neu skaliert');
  assert.ok(nach.n > 0, 'Zeichnung nach Grössenänderung verloren');
  assert.ok(Math.abs(nach.n - vor.n) / vor.n < 0.25, `Zeichnung verändert: ${nach.n} statt ${vor.n} dunkle Pixel`);
  const verhaeltnisNach = (nach.x1 - nach.x0) / (nach.y1 - nach.y0);
  assert.ok(Math.abs(verhaeltnisNach - verhaeltnisVor) / verhaeltnisVor < 0.08, `verzerrt: Seitenverhältnis ${verhaeltnisNach.toFixed(2)} statt ${verhaeltnisVor.toFixed(2)}`);
  // Zentriert eingepasst: Abstand links und rechts gleich (bis auf Strichbreite)
  const mitteVor = (vor.x0 + vor.x1) / 2 / vor.breite;
  const mitteNach = (nach.x0 + nach.x1) / 2 / nach.breite;
  assert.ok(Math.abs(mitteNach - 0.5) < Math.abs(mitteVor - 0.5) + 0.02, `nicht zentriert: Mitte bei ${mitteNach.toFixed(3)}`);
  assert.equal(await page.evaluate(() => window.__pad.istLeer()), false);

  // Ergänzen im grossen Feld, dann wieder klein (wie Drehen hin und zurück): beides bleibt
  const o = await ursprung(page);
  await page.mouse.move(o.x + innen / 2 - 60, o.y + 130);
  await page.mouse.down();
  await page.mouse.move(o.x + innen / 2 + 60, o.y + 130, { steps: 8 });
  await page.mouse.up();
  const ergaenzt = await analyse(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction((b) => document.getElementById('sig').width !== b, ergaenzt.breite);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const zurueck = await analyse(page);
  assert.equal(zurueck.breite, vor.breite);
  assert.ok(Math.abs(zurueck.n - ergaenzt.n) / ergaenzt.n < 0.3, `nach dem Zurückdrehen ${zurueck.n} statt rund ${ergaenzt.n} dunkle Pixel`);
  assert.ok(zurueck.n > vor.n, 'Ergänzung nach dem Zurückdrehen verloren');
  // Ursprünglicher Strich wieder an alter Stelle
  assert.ok(Math.abs(zurueck.x0 - vor.x0) <= 3 && Math.abs(zurueck.x1 - vor.x1) <= 3, `Strich verschoben: ${zurueck.x0}..${zurueck.x1} statt ${vor.x0}..${vor.x1}`);

  // Unsichtbares Feld (display none) und wieder sichtbar: Zeichnung bleibt
  await page.evaluate(() => (document.getElementById('sig').style.display = 'none'));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.evaluate(() => (document.getElementById('sig').style.display = 'block'));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const wieder = await analyse(page);
  assert.ok(Math.abs(wieder.n - zurueck.n) / zurueck.n < 0.1, `nach Ausblenden ${wieder.n} statt ${zurueck.n}`);
  await context.close();
}

async function touchTests(browser, baseUrl) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await aufbauen(page, baseUrl);
  const cdp = await context.newCDPSession(page);
  const o = await ursprung(page);
  const tp = (x, y, id = 0) => ({ x: o.x + x, y: o.y + y, id, radiusX: 2, radiusY: 2, force: 1 });
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });

  assert.equal((await analyse(page)).breite, 300 * 3 - 2 * 3, 'devicePixelRatio 3 nicht berücksichtigt');

  // Gezogener Strich mit dem Finger, senkrecht nach oben (würde sonst die Seite scrollen)
  await touch('touchStart', [tp(150, 140)]);
  for (let y = 135; y >= 10; y -= 5) await touch('touchMove', [tp(150 + (y % 20), y)]);
  assert.deepEqual(await aenderungen(page), [], 'onChange schon während des Strichs');
  await touch('touchEnd', []);
  assert.equal(await page.evaluate(() => window.scrollY), 0, 'Seite scrollt beim Zeichnen');
  assert.deepEqual(await aenderungen(page), ['data:image/png;base64,']);
  let a = await analyse(page);
  assert.ok(a.n > 300, `Touch-Strich fehlt: ${a.n} dunkle Pixel`);

  // Tippen mit dem Finger ergibt einen Punkt
  await page.evaluate(() => window.__pad.clear());
  await page.touchscreen.tap(o.x + 60, o.y + 75);
  assert.equal(await page.evaluate(() => window.__pad.istLeer()), false, 'Tippen zeichnet keinen Punkt');
  assert.ok((await dunkelIn(page, 55, 70, 10, 10)) > 0, 'Punkt nicht an der getippten Stelle');
  assert.equal((await aenderungen(page)).slice(-1)[0], 'data:image/png;base64,');

  // Zweiter Finger (oder Handballen) während des Strichs zeichnet nicht
  await page.evaluate(() => window.__pad.clear());
  const vorZwei = (await aenderungen(page)).length;
  await touch('touchStart', [tp(20, 30, 1)]);
  await touch('touchMove', [tp(40, 30, 1)]);
  await touch('touchStart', [tp(40, 30, 1), tp(200, 120, 2)]);
  for (let i = 1; i <= 10; i++) await touch('touchMove', [tp(40 + i * 5, 30, 1), tp(200 + i * 8, 120 - i * 2, 2)]);
  await touch('touchEnd', [tp(200 + 80, 100, 2)]);
  for (let i = 1; i <= 5; i++) await touch('touchMove', [tp(280 - i * 10, 100 + i * 4, 2)]);
  await touch('touchEnd', []);
  assert.equal(await dunkelIn(page, 180, 85, 115, 60), 0, 'zweiter Finger hat gezeichnet');
  assert.ok((await dunkelIn(page, 15, 20, 85, 20)) > 0, 'erster Finger hat nicht gezeichnet');
  assert.equal((await aenderungen(page)).length, vorZwei + 1, 'mehr als eine Meldung für einen Strich');
  assert.equal(await page.evaluate(() => window.scrollY), 0, 'Seite scrollt bei zwei Fingern');

  // Neuer Strich nach dem Zweifinger-Fall funktioniert (kein hängender Zeiger)
  const vorNeu = (await analyse(page)).n;
  await touch('touchStart', [tp(30, 120, 3)]);
  for (let x = 40; x <= 150; x += 10) await touch('touchMove', [tp(x, 120, 3)]);
  await touch('touchEnd', []);
  assert.ok((await analyse(page)).n > vorNeu, 'nach zwei Fingern kein neuer Strich möglich');

  // Ausserhalb des Feldes scrollt die Seite normal (das Feld stört nichts anderes)
  await touch('touchStart', [tp(150, 400, 9)]);
  for (let y = 390; y >= 150; y -= 10) await touch('touchMove', [tp(150, y, 9)]);
  await touch('touchEnd', []);
  await page.waitForFunction(() => window.scrollY > 0, null, { timeout: 3000 }).catch(() => {});
  assert.ok((await page.evaluate(() => window.scrollY)) > 0, 'Seite scrollt ausserhalb des Feldes nicht (Testaufbau prüft Scrollen nicht)');
  await page.evaluate(() => window.scrollTo(0, 0));

  // Schreibschutz: Finger zeichnet nicht, Zeichnung bleibt
  await page.evaluate(() => window.__pad.setzeSchreibschutz(true));
  const vorSchutz = await analyse(page);
  await touch('touchStart', [tp(200, 20, 4)]);
  for (let x = 210; x <= 290; x += 10) await touch('touchMove', [tp(x, 20 + (x - 200), 4)]);
  await touch('touchEnd', []);
  await page.evaluate(() => window.scrollTo(0, 0));
  a = await analyse(page);
  assert.equal(a.n, vorSchutz.n, 'Finger zeichnet trotz Schreibschutz');
  await page.evaluate(() => window.__pad.setzeSchreibschutz(false));
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('sig')).touchAction), 'none');
  await context.close();
}

async function stiftTests(browser, baseUrl) {
  // Stift (Apple Pencil) übernimmt, wenn der Handballen zuerst aufliegt: der Ballenstrich verschwindet
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await aufbauen(page, baseUrl);
  const vor = (await aenderungen(page)).length;
  await page.evaluate(() => {
    const c = document.getElementById('sig');
    const r = c.getBoundingClientRect();
    const ev = (typ, id, art, x, y) => new PointerEvent(typ, { pointerId: id, pointerType: art, isPrimary: true, bubbles: true, button: 0, buttons: 1, clientX: r.left + x, clientY: r.top + y });
    // Handballen unten rechts
    c.dispatchEvent(ev('pointerdown', 5, 'touch', 250, 120));
    c.dispatchEvent(ev('pointermove', 5, 'touch', 270, 130));
    // Stift setzt an und schreibt oben links
    c.dispatchEvent(ev('pointerdown', 6, 'pen', 20, 30));
    c.dispatchEvent(ev('pointermove', 6, 'pen', 60, 40));
    c.dispatchEvent(ev('pointermove', 6, 'pen', 100, 30));
    // Ballen bewegt sich weiter: ignoriert
    c.dispatchEvent(ev('pointermove', 5, 'touch', 280, 100));
    c.dispatchEvent(ev('pointerup', 5, 'touch', 280, 100));
    c.dispatchEvent(ev('pointerup', 6, 'pen', 100, 30));
  });
  assert.equal(await dunkelIn(page, 235, 85, 63, 63), 0, 'Handballen hat gezeichnet');
  assert.ok((await dunkelIn(page, 10, 20, 100, 30)) > 0, 'Stift hat nicht gezeichnet');
  assert.equal((await aenderungen(page)).length, vor + 1, 'nicht genau eine Meldung');
  await context.close();
}

module.exports = {
  name: 'signatur',
  async run({ browser, baseUrl }) {
    await mausTests(browser, baseUrl);
    await groessenTests(browser, baseUrl);
    await touchTests(browser, baseUrl);
    await stiftTests(browser, baseUrl);
  },
};
