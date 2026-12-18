const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { devices } = require('playwright');

function dateien(dir, endung) {
  const aus = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) aus.push(...dateien(p, endung));
    else if (e.name.endsWith(endung)) aus.push(p);
  }
  return aus;
}

module.exports = {
  name: 'huelle',
  async run({ browser, baseUrl, origin, root }) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const fremde = [];
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (!['data:', 'blob:'].includes(u.protocol) && u.origin !== origin) fremde.push(r.url());
    });
    await page.goto(baseUrl);
    await page.waitForSelector('h1');
    assert.equal((await page.textContent('h1')).trim(), 'Standübergabeprotokoll');

    // Manifest
    const href = await page.getAttribute('link[rel=manifest]', 'href');
    const manifest = await (await context.request.get(new URL(href, page.url()).href)).json();
    assert.equal(manifest.name, 'Standübergabeprotokoll');
    assert.equal(manifest.short_name, 'Übergabe');
    assert.equal(manifest.start_url, './');
    assert.equal(manifest.scope, './');
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.lang, 'de-CH');
    assert.equal(manifest.theme_color, '#101011'); // dunkler Kopf
    assert.equal(manifest.background_color, '#E7E6E6'); // Hintergrund beim Start bleibt hell
    const icon = (sizes, purpose) => manifest.icons.find((i) => i.sizes === sizes && (i.purpose || 'any') === purpose);
    for (const [s, p] of [['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']]) {
      const i = icon(s, p);
      assert.ok(i, `Manifest-Icon ${s} ${p} fehlt`);
      const r = await context.request.get(new URL(i.src, new URL(href, page.url())).href);
      assert.equal(r.status(), 200, `Icon ${i.src} nicht erreichbar`);
    }

    // Kopfbereich von index.html
    const html = await (await context.request.get(baseUrl)).text();
    assert.match(html, /<meta[^>]+name="robots"[^>]+content="noindex"/);
    assert.match(html, /<meta[^>]+name="viewport"[^>]+viewport-fit=cover/);
    assert.match(html, /<link[^>]+rel="apple-touch-icon"/);
    assert.match(html, /<meta[^>]+name="color-scheme"[^>]+content="only light"/);
    assert.match(html, /<meta[^>]+name="theme-color"[^>]+content="#101011"/);
    assert.match(html, /interactive-widget=resizes-content/);

    // Nur relative Pfade
    const pruefen = [path.join(root, 'index.html'), ...dateien(path.join(root, 'css'), '.css'), ...dateien(path.join(root, 'js'), '.js')];
    for (const f of pruefen) {
      const t = fs.readFileSync(f, 'utf8');
      assert.doesNotMatch(t, /(href|src)="\//, `Absoluter Pfad in ${f}`);
      assert.doesNotMatch(t, /url\(\s*["']?\//, `Absoluter Pfad in ${f}`);
    }

    // Schriften
    const schriften = await page.evaluate(async () => {
      await Promise.all([...document.fonts].map((f) => f.load()));
      return [...document.fonts].map((f) => `${f.family.replace(/"/g, '')} ${f.weight} ${f.status}`);
    });
    for (const soll of ['Inter 400 loaded', 'Inter 700 loaded', 'Reem Kufi 700 loaded']) {
      assert.ok(schriften.includes(soll), `Schrift fehlt: ${soll} (vorhanden: ${schriften.join(', ')})`);
    }

    // Eingabefelder mindestens 16 px, kein horizontales Scrollen, Menü
    const px = await page.evaluate(() => {
      const el = document.createElement('input');
      el.type = 'text';
      document.querySelector('#app').appendChild(el);
      const v = parseFloat(getComputedStyle(el).fontSize);
      el.remove();
      return v;
    });
    assert.ok(px >= 16, `Eingabefeld ${px}px`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Horizontales Scrollen');
    const titelZeilen = await page.evaluate(() => {
      const h = document.querySelector('h1');
      const s = getComputedStyle(h);
      return h.offsetHeight / parseFloat(s.lineHeight);
    });
    // «Standübergabeprotokoll» steht im dunklen Kopf auf zwei Zeilen (Umbruch vor «protokoll», nie mitten im Wort), damit der Titel vor dem Bogen frei bleibt
    assert.ok(titelZeilen > 1.5 && titelZeilen < 2.5, `Titel hat ${titelZeilen.toFixed(2)} Zeilen statt zwei`);
    assert.equal(await page.evaluate(() => document.querySelector('h1').textContent), 'Standübergabeprotokoll', 'Umbruch verändert den Text');
    assert.equal(await page.locator('#menu [data-route="vorlage"]').count(), 1, 'Menüeintrag Leere Druckvorlage fehlt');
    assert.equal(await page.getByRole('button', { name: /Technik-Probe/ }).count(), 0, 'Technik-Probe ist noch da');
    assert.deepEqual(fremde, [], `Fremde Netzanfragen: ${fremde.join(', ')}`);
    assert.equal(await page.getByText('Zum Home-Bildschirm').count(), 0, 'Installationshinweis im Desktop-Browser');
    await context.close();

    // Installationshinweis auf dem iPhone
    const iphone = await browser.newContext({ ...devices['iPhone 13'] });
    const p2 = await iphone.newPage();
    await p2.goto(baseUrl);
    await p2.getByText('Zum Home-Bildschirm').waitFor();
    await p2.getByRole('button', { name: 'Verstanden' }).click();
    assert.equal(await p2.getByText('Zum Home-Bildschirm').isVisible(), false, 'Hinweis bleibt sichtbar');
    await p2.reload();
    await p2.waitForSelector('h1');
    assert.equal(await p2.getByText('Zum Home-Bildschirm').count(), 0, 'Hinweis kam nach Ablehnung zurück');
    await iphone.close();
  },
};
