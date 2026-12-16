// Szenario «update»: Neue Version wird erkannt, aber erst auf Tipp aktiv. Eingaben und Daten bleiben.
// Verändert css/app.css, sw.js und js/version.js im Repo und stellt sie in jedem Fall wieder her.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const BANNER = 'Neue Version verfügbar';

function versionAusDatei(root) {
  const m = /VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(root, 'js/version.js'), 'utf8'));
  assert.ok(m, 'js/version.js ohne VERSION');
  return m[1];
}

module.exports = {
  name: 'update',
  async run({ browser, baseUrl, root }) {
    const dateien = ['css/app.css', 'sw.js', 'js/version.js'].map((f) => path.join(root, f));
    const original = new Map(dateien.map((f) => [f, fs.readFileSync(f)]));
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.goto(baseUrl);
      await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller !== null, null, {
        timeout: 15000,
      });
      await page.evaluate(() => navigator.serviceWorker.ready);

      await page.waitForFunction(() => document.querySelector('#version')?.textContent.trim().length > 0);
      const versionA = (await page.textContent('#version')).trim();
      assert.equal(versionA, versionAusDatei(root), 'Angezeigte Version passt nicht zu js/version.js');
      assert.equal(await page.getByText(BANNER).isVisible(), false, 'Hinweis beim ersten Start');

      // Daten und Zustand der laufenden Seite
      await page.evaluate(
        () =>
          new Promise((resolve, reject) => {
            const req = indexedDB.open('e2e-update', 1);
            req.onupgradeneeded = () => req.result.createObjectStore('kv');
            req.onerror = () => reject(req.error);
            req.onsuccess = () => {
              const tx = req.result.transaction('kv', 'readwrite');
              tx.objectStore('kv').put('bleibt', 'wert');
              tx.oncomplete = () => {
                req.result.close();
                resolve();
              };
              tx.onerror = () => reject(tx.error);
            };
          }),
      );
      await page.evaluate(() => {
        window.__marker = 1;
      });

      // Version B bauen
      const kommentar = `/* e2e-update ${Date.now()} */`;
      fs.appendFileSync(path.join(root, 'css/app.css'), `\n${kommentar}\n`);
      execFileSync('python3', [path.join(root, 'tools/build_sw.py'), '--label', '1a'], { cwd: root });
      const versionB = versionAusDatei(root);
      assert.notEqual(versionB, versionA, 'build_sw.py hat keine neue Version erzeugt');

      // Rückkehr in die App löst die Suche nach Updates aus
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await page.getByText(BANNER).waitFor({ state: 'visible', timeout: 15000 });
      assert.equal(await page.evaluate(() => window.__marker), 1, 'Seite wurde ohne Tipp neu geladen');
      assert.equal((await page.textContent('#version')).trim(), versionA, 'Version wechselte ohne Tipp');
      // Kurz warten: es darf nichts von selbst passieren
      await page.waitForTimeout(500);
      assert.equal(await page.evaluate(() => window.__marker), 1, 'Seite wurde ohne Tipp neu geladen');

      // «Neu laden»
      await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.getByRole('button', { name: 'Neu laden' }).click()]);
      await page.waitForFunction((v) => document.querySelector('#version')?.textContent.trim() === v, versionB, {
        timeout: 15000,
      });
      assert.equal(await page.evaluate(() => window.__marker), undefined, 'Seite wurde nicht neu geladen');
      assert.equal(await page.getByText(BANNER).isVisible(), false, 'Hinweis nach dem Neuladen noch sichtbar');

      // Genau ein Cache, und er enthält den neuen Stand (nicht aus dem HTTP-Cache)
      await page.waitForFunction(
        async () => (await caches.keys()).filter((k) => k.startsWith('uebergabe-')).length === 1,
        null,
        { timeout: 10000, polling: 200 },
      );
      const cache = await page.evaluate(async () => {
        const namen = (await caches.keys()).filter((k) => k.startsWith('uebergabe-'));
        const r = await (await caches.open(namen[0])).match('css/app.css');
        return { namen, css: r ? await r.text() : null };
      });
      assert.equal(cache.namen[0], 'uebergabe-' + versionB.split('-').pop());
      assert.ok(cache.css && cache.css.includes(kommentar), 'Neuer Cache enthält altes css/app.css (HTTP-Cache)');

      // Daten in IndexedDB sind noch da
      const wert = await page.evaluate(
        () =>
          new Promise((resolve, reject) => {
            const req = indexedDB.open('e2e-update', 1);
            req.onerror = () => reject(req.error);
            req.onsuccess = () => {
              const get = req.result.transaction('kv').objectStore('kv').get('wert');
              get.onsuccess = () => {
                req.result.close();
                resolve(get.result);
              };
              get.onerror = () => reject(get.error);
            };
          }),
      );
      assert.equal(wert, 'bleibt', 'Wert in IndexedDB ging beim Update verloren');
    } finally {
      await context.close();
      for (const [f, inhalt] of original) fs.writeFileSync(f, inhalt);
    }
  },
};
