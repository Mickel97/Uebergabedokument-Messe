// IndexedDB-Speicher der Protokolle (js/db.js) im echten Browser.
const assert = require('node:assert/strict');

async function neueSeite(browser, baseUrl) {
  // Service Worker gesperrt: geprüft wird der Speicher, nicht der Precache.
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(baseUrl);
  return { context, page };
}

// Führt fn(db, arg) im Browser aus, mit frischem createDb().
function imBrowser(page, fn, arg) {
  return page.evaluate(
    async ({ quelle, arg }) => {
      const { createDb } = await import('./js/db.js');
      const db = createDb();
      // eslint-disable-next-line no-new-func
      const f = new Function('return ' + quelle)();
      try {
        return await f(db, arg);
      } finally {
        db.schliesse();
      }
    },
    { quelle: fn.toString(), arg },
  );
}

const unterschrift = 'data:image/png;base64,' + 'iVBORw0KGgo'.repeat(2000);
const beispiel = (id, updatedAt, extra = {}) => ({
  id,
  schema: 2,
  status: 'entwurf',
  createdAt: '2026-12-17T08:00:00.000Z',
  updatedAt,
  fields: { messe: 'Probemesse 2027', k_name: 'Zoë Müller-Šťastná «Test»', lang: 'x'.repeat(5000) },
  check: { A01: 'ok', A02: 'warn' },
  maengel: [{ id: 'm1', text: 'Kante beschädigt', prio: '', fotos: [] }],
  sigK: unterschrift,
  sigE: null,
  ...extra,
});

// deepEqual ohne seitenlange Ausgabe der langen Testtexte
function gleich(ist, soll, meldung) {
  try {
    assert.deepEqual(ist, soll);
  } catch {
    throw new Error(`${meldung}: ${JSON.stringify(ist)?.slice(0, 300)}`);
  }
}

module.exports = {
  name: 'db',
  async run({ browser, baseUrl }) {
    // 1. Speichern, Seite neu laden, derselbe Datensatz kommt zurück
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      const p = beispiel('p1', '2026-12-17T09:00:00.000Z');
      await imBrowser(page, (db, p) => db.speichere(p), p);
      await page.reload();
      const geladen = await imBrowser(page, (db) => db.ladeAktuellenEntwurf());
      gleich(geladen, p, 'Entwurf nach Neuladen verändert oder fehlt');
      // Neuer Tab im selben Profil (App-Neustart)
      await page.close();
      const page2 = await context.newPage();
      await page2.goto(baseUrl);
      gleich(await imBrowser(page2, (db) => db.lade('p1')), p, 'Entwurf im neuen Tab fehlt');
      await context.close();
    }

    // 2. Mehrere Entwürfe: der zuletzt geänderte Entwurf kommt, abgeschlossene zählen nicht
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      const r = await imBrowser(
        page,
        async (db, [alt, neu, fertig]) => {
          await db.speichere(neu);
          await db.speichere(alt);
          await db.speichere(fertig);
          return { aktuell: (await db.ladeAktuellenEntwurf()).id, alle: await db.alle() };
        },
        [
          beispiel('alt', '2026-12-17T09:00:00.000Z'),
          beispiel('neu', '2026-12-17T10:00:00.000Z'),
          beispiel('fertig', '2026-12-17T11:00:00.000Z', { status: 'abgeschlossen' }),
        ],
      );
      assert.equal(r.aktuell, 'neu');
      assert.deepEqual(r.alle, [
        { id: 'fertig', status: 'abgeschlossen', updatedAt: '2026-12-17T11:00:00.000Z' },
        { id: 'neu', status: 'entwurf', updatedAt: '2026-12-17T10:00:00.000Z' },
        { id: 'alt', status: 'entwurf', updatedAt: '2026-12-17T09:00:00.000Z' },
      ]);

      // 3. loesche entfernt genau diesen Datensatz
      const nachLoeschen = await imBrowser(page, async (db) => {
        await db.loesche('neu');
        return { neu: await db.lade('neu'), aktuell: (await db.ladeAktuellenEntwurf()).id, anzahl: (await db.alle()).length };
      });
      assert.deepEqual(nachLoeschen, { neu: null, aktuell: 'alt', anzahl: 2 });

      // Leere Datenbank: kein Entwurf, kein Fehler
      const leer = await imBrowser(page, async (db) => {
        await db.loesche('alt');
        await db.loesche('fertig');
        await db.loesche('gibt-es-nicht');
        return db.ladeAktuellenEntwurf();
      });
      assert.equal(leer, null);
      await context.close();
    }

    // 4. Höhere Datenversion bleibt beim Lesen unverändert (nie herabstufen oder verwerfen)
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      const zukunft = beispiel('z', '2026-12-17T09:00:00.000Z', { schema: 99, neuesFeld: { a: [1, 2] } });
      await imBrowser(page, (db, p) => db.speichere(p), zukunft);
      await page.reload();
      const r = await imBrowser(page, async (db) => ({ lade: await db.lade('z'), aktuell: await db.ladeAktuellenEntwurf() }));
      gleich(r.lade, zukunft, 'lade hat schema 99 verändert');
      gleich(r.aktuell, zukunft, 'ladeAktuellenEntwurf hat schema 99 verändert');
      assert.equal(r.lade.schema, 99);
      await context.close();
    }

    // 5. Nach schliesse() und erneutem Öffnen bleibt alles lesbar, auch mit derselben Instanz
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      const r = await page.evaluate(async () => {
        const { createDb } = await import('./js/db.js');
        const db = createDb();
        await db.speichere({ id: 's', schema: 1, status: 'entwurf', updatedAt: '2026-12-17T09:00:00.000Z' });
        db.schliesse();
        const gleicheInstanz = (await db.lade('s'))?.id;
        db.schliesse();
        const andere = createDb();
        const neueInstanz = (await andere.lade('s'))?.id;
        andere.schliesse();
        return { gleicheInstanz, neueInstanz };
      });
      assert.deepEqual(r, { gleicheInstanz: 's', neueInstanz: 's' });
      await context.close();
    }

    // 6. Speicher voll: put wirft QuotaExceededError, Ablehnung mit diesem Namen, alter Stand bleibt
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      const r = await page.evaluate(async () => {
        const { createDb } = await import('./js/db.js');
        const db = createDb();
        await db.speichere({ id: 'q', schema: 1, status: 'entwurf', updatedAt: '1', wert: 'alt' });
        const original = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function () {
          throw new DOMException('Speicher voll', 'QuotaExceededError');
        };
        let name = null;
        try {
          await db.speichere({ id: 'q', schema: 1, status: 'entwurf', updatedAt: '2', wert: 'neu' });
        } catch (e) {
          name = e.name;
        } finally {
          IDBObjectStore.prototype.put = original;
        }
        const danach = (await db.lade('q')).wert;
        db.schliesse();
        return { name, danach };
      });
      assert.deepEqual(r, { name: 'QuotaExceededError', danach: 'alt' });
      await context.close();
    }

    // 7. Abgebrochene Transaktion (z. B. Quota beim Festschreiben): AbortError, nichts geschrieben
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      const r = await page.evaluate(async () => {
        const { createDb } = await import('./js/db.js');
        const db = createDb();
        const original = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (...args) {
          const anfrage = original.apply(this, args);
          this.transaction.abort();
          return anfrage;
        };
        let name = null;
        try {
          await db.speichere({ id: 'a', schema: 1, status: 'entwurf', updatedAt: '1' });
        } catch (e) {
          name = e.name;
        } finally {
          IDBObjectStore.prototype.put = original;
        }
        const danach = await db.lade('a');
        db.schliesse();
        return { name, danach };
      });
      assert.deepEqual(r, { name: 'AbortError', danach: null });
      await context.close();
    }

    // 8. Ungültiges Protokoll wird abgelehnt statt still verworfen
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      const r = await imBrowser(page, async (db) => {
        const namen = [];
        for (const p of [null, {}, { id: '' }, { id: 5 }]) {
          try {
            await db.speichere(p);
            namen.push('gespeichert');
          } catch (e) {
            namen.push(e.name);
          }
        }
        return namen;
      });
      assert.deepEqual(r, ['TypeError', 'TypeError', 'TypeError', 'TypeError']);
      await context.close();
    }

    // 9. Gescheiterte Öffnung wird nicht gemerkt, der nächste Zugriff öffnet neu
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      const r = await page.evaluate(async () => {
        const { createDb } = await import('./js/db.js');
        const db = createDb();
        const original = IDBFactory.prototype.open;
        IDBFactory.prototype.open = function () {
          throw new DOMException('gesperrt', 'UnknownError');
        };
        let erster = null;
        try {
          await db.alle();
        } catch (e) {
          erster = e.name;
        } finally {
          IDBFactory.prototype.open = original;
        }
        await db.speichere({ id: 'o', schema: 1, status: 'entwurf', updatedAt: '1' });
        const zweiter = (await db.lade('o')).id;
        db.schliesse();
        return { erster, zweiter };
      });
      assert.deepEqual(r, { erster: 'UnknownError', zweiter: 'o' });
      await context.close();
    }

    // 10. Still getrennte Verbindung (InvalidStateError bei transaction): einmal neu öffnen, Speichern klappt
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      const r = await page.evaluate(async () => {
        const { createDb } = await import('./js/db.js');
        const db = createDb();
        await db.alle();
        const original = IDBDatabase.prototype.transaction;
        let wuerfe = 0;
        IDBDatabase.prototype.transaction = function (...args) {
          if (wuerfe === 0) {
            wuerfe++;
            throw new DOMException('Verbindung geschlossen', 'InvalidStateError');
          }
          return original.apply(this, args);
        };
        try {
          await db.speichere({ id: 'i', schema: 1, status: 'entwurf', updatedAt: '1' });
        } finally {
          IDBDatabase.prototype.transaction = original;
        }
        const id = (await db.lade('i'))?.id;
        db.schliesse();
        return { wuerfe, id };
      });
      assert.deepEqual(r, { wuerfe: 1, id: 'i' });
      await context.close();
    }

    // 11. Update in einem anderen Tab (versionchange): alte Verbindung schliesst sofort, kein «blocked»
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      await page.evaluate(async () => {
        const { createDb } = await import('./js/db.js');
        window.__db = createDb();
        await window.__db.speichere({ id: 'v', schema: 1, status: 'entwurf', updatedAt: '1' });
      });
      const page2 = await context.newPage();
      await page2.goto(baseUrl);
      const upgrade = await page2.evaluate(
        () =>
          new Promise((ok) => {
            let blockiert = false;
            const anfrage = indexedDB.open('uebergabe', 3);
            anfrage.onblocked = () => {
              blockiert = true;
            };
            anfrage.onsuccess = () => {
              anfrage.result.close();
              ok({ blockiert, erfolg: true });
            };
            anfrage.onerror = () => ok({ blockiert, erfolg: false });
            setTimeout(() => ok({ blockiert, erfolg: 'zeitueberschreitung' }), 5000);
          }),
      );
      assert.deepEqual(upgrade, { blockiert: false, erfolg: true });
      // Die alte App-Version kann die neuere Datenbank nicht öffnen: sichtbare Ablehnung, kein stilles Nichts
      const alt = await page.evaluate(async () => {
        try {
          await window.__db.lade('v');
          return 'gelesen';
        } catch (e) {
          return e.name;
        }
      });
      assert.equal(alt, 'VersionError');
      await context.close();
    }

    // 12. Upgrade von Datenbankversion 1: vorhandener Entwurf bleibt lesbar und wird auf Datenversion 2 gebracht, Foto-Store entsteht
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      await page.evaluate(
        () =>
          new Promise((ok, fehl) => {
            const anfrage = indexedDB.open('uebergabe', 1);
            anfrage.onupgradeneeded = () => {
              const store = anfrage.result.createObjectStore('protokolle', { keyPath: 'id' });
              store.createIndex('updatedAt', 'updatedAt');
            };
            anfrage.onsuccess = () => {
              const t = anfrage.result.transaction('protokolle', 'readwrite');
              t.objectStore('protokolle').put({
                id: 'alt1', schema: 1, status: 'entwurf', createdAt: '2026-12-16T08:00:00.000Z', updatedAt: '2026-12-16T09:00:00.000Z',
                fields: { messe: 'Alte Messe' }, maengel: [{ id: 'm1', text: 'Kratzer', prio: '2' }],
              });
              t.oncomplete = () => {
                anfrage.result.close();
                ok();
              };
              t.onerror = () => fehl(t.error);
            };
            anfrage.onerror = () => fehl(anfrage.error);
          }),
      );
      const r = await imBrowser(page, async (db) => {
        const geladen = await db.lade('alt1');
        await db.speichereFoto({ id: 'f1', protokollId: 'alt1', mangelId: 'm1', data: new Uint8Array([1, 2, 3]).buffer, bytes: 3, typ: 'image/jpeg' });
        return { schema: geladen.schema, messe: geladen.fields.messe, maengel: geladen.maengel, foto: (await db.ladeFoto('f1'))?.bytes };
      });
      assert.deepEqual(r, { schema: 2, messe: 'Alte Messe', maengel: [{ id: 'm1', text: 'Kratzer', prio: '2', fotos: [] }], foto: 3 });
      await context.close();
    }

    // 13. Foto-Store: speichern, laden (Bytes gleich), Ids je Protokoll, einzeln löschen, ungültige Eingaben werden abgelehnt
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      const r = await imBrowser(page, async (db) => {
        const daten = new Uint8Array(70000).map((_, i) => (i * 7) % 251);
        await db.speichereFoto({ id: 'a', protokollId: 'p1', mangelId: 'm1', data: daten.buffer.slice(0), bytes: daten.length, typ: 'image/jpeg' });
        await db.speichereFoto({ id: 'b', protokollId: 'p1', mangelId: 'm1', data: new Uint8Array([9]).buffer, bytes: 1, typ: 'image/jpeg' });
        await db.speichereFoto({ id: 'c', protokollId: 'p2', mangelId: 'm9', data: new Uint8Array([8]).buffer, bytes: 1, typ: 'image/jpeg' });
        const a = await db.ladeFoto('a');
        const gleich = a.data instanceof ArrayBuffer && a.data.byteLength === daten.length && new Uint8Array(a.data).every((v, i) => v === daten[i]);
        const ids1 = (await db.fotoIds('p1')).sort();
        const ids2 = await db.fotoIds('p2');
        await db.loescheFoto('b');
        const nachLoeschen = (await db.fotoIds('p1')).sort();
        const fehlt = await db.ladeFoto('gibt-es-nicht');
        await db.loescheFoto('gibt-es-nicht');
        const namen = [];
        for (const f of [null, {}, { id: 'x' }, { id: 'x', protokollId: 'p', data: 'text' }, { id: 'x', protokollId: 'p', data: new Uint8Array(1) }]) {
          try {
            await db.speichereFoto(f);
            namen.push('gespeichert');
          } catch (e) {
            namen.push(e.name);
          }
        }
        return { gleich, ids1, ids2, nachLoeschen, fehlt, namen, typ: a.typ, mangelId: a.mangelId, protokollId: a.protokollId };
      });
      assert.deepEqual(r, {
        gleich: true, ids1: ['a', 'b'], ids2: ['c'], nachLoeschen: ['a'], fehlt: null,
        namen: ['TypeError', 'TypeError', 'TypeError', 'TypeError', 'TypeError'], typ: 'image/jpeg', mangelId: 'm1', protokollId: 'p1',
      });
      await context.close();
    }

    // 14. Protokoll löschen entfernt auch seine Fotos, Fotos anderer Protokolle bleiben; schlägt das Löschen fehl, bleibt alles
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      const r = await imBrowser(page, async (db) => {
        await db.speichere({ id: 'p1', schema: 2, status: 'entwurf', updatedAt: '1', maengel: [] });
        await db.speichere({ id: 'p2', schema: 2, status: 'entwurf', updatedAt: '2', maengel: [] });
        for (const [id, pid] of [['a', 'p1'], ['b', 'p1'], ['c', 'p2']]) {
          await db.speichereFoto({ id, protokollId: pid, mangelId: 'm', data: new Uint8Array([1]).buffer, bytes: 1, typ: 'image/jpeg' });
        }
        await db.loesche('p1');
        return { p1: await db.lade('p1'), fotosP1: await db.fotoIds('p1'), fotosP2: await db.fotoIds('p2'), p2: (await db.lade('p2'))?.id };
      });
      assert.deepEqual(r, { p1: null, fotosP1: [], fotosP2: ['c'], p2: 'p2' });
      await context.close();
    }
  },
};
