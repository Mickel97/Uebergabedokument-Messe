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
            const anfrage = indexedDB.open('uebergabe', 4);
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

    // 15. Upgrade von Datenbankversion 2: Protokolle und Fotos bleiben, der Store «pdfs» entsteht
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      await page.evaluate(
        () =>
          new Promise((ok, fehl) => {
            const anfrage = indexedDB.open('uebergabe', 2);
            anfrage.onupgradeneeded = () => {
              const a = anfrage.result.createObjectStore('protokolle', { keyPath: 'id' });
              a.createIndex('updatedAt', 'updatedAt');
              anfrage.result.createObjectStore('fotos', { keyPath: 'id' }).createIndex('protokollId', 'protokollId');
            };
            anfrage.onsuccess = () => {
              const t = anfrage.result.transaction(['protokolle', 'fotos'], 'readwrite');
              t.objectStore('protokolle').put({ id: 'v2', schema: 2, status: 'entwurf', updatedAt: '2026-12-16T09:00:00.000Z', fields: { messe: 'Alt' }, maengel: [] });
              t.objectStore('fotos').put({ id: 'f', protokollId: 'v2', mangelId: 'm', data: new Uint8Array([1]).buffer, bytes: 1, typ: 'image/jpeg' });
              t.oncomplete = () => { anfrage.result.close(); ok(); };
              t.onerror = () => fehl(t.error);
            };
            anfrage.onerror = () => fehl(anfrage.error);
          }),
      );
      const r = await imBrowser(page, async (db) => ({ messe: (await db.lade('v2')).fields.messe, foto: (await db.ladeFoto('f'))?.bytes, pdf: await db.ladePdf('v2') }));
      assert.deepEqual(r, { messe: 'Alt', foto: 1, pdf: null });
      await context.close();
    }

    // 16. Abschluss: Protokoll und PDF in einer Transaktion, Übersicht mit Angaben, ladePdf liefert die Bytes
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      const r = await imBrowser(page, async (db) => {
        const zu = { id: 'z1', schema: 2, status: 'abgeschlossen', createdAt: '2026-12-17T08:00:00.000Z', updatedAt: '2026-12-17T10:00:00.000Z', lockedAt: '2026-12-17T10:00:00.000Z',
          fields: { messe: 'Probemesse', standnr: 'C 1', k_firma: 'Muster AG', datum: '2026-12-17' }, maengel: [{ id: 'm', text: 'x', fotos: [{ id: 'f1', bytes: 5, breite: 1, hoehe: 1, bildtext: '' }] }, { id: 'leer', fotos: [] }] };
        const daten = new Uint8Array(5000).map((_, i) => (i * 3) % 256);
        await db.speichereAbschluss(zu, { data: daten.buffer.slice(0), name: 'x.pdf', bytes: 5000, erstellt: zu.lockedAt });
        const entwurf = { id: 'e1', schema: 2, status: 'entwurf', createdAt: '2026-12-17T08:30:00.000Z', updatedAt: '2026-12-17T11:00:00.000Z', fields: { messe: 'Zweite' }, maengel: [] };
        await db.speichere(entwurf);
        const pdf = await db.ladePdf('z1');
        const gleich = pdf.data instanceof ArrayBuffer && new Uint8Array(pdf.data).every((v, i) => v === daten[i]);
        return { liste: await db.uebersicht(), gleich, name: pdf.name, bytes: pdf.bytes, stored: (await db.lade('z1')).pdf };
      });
      assert.equal(r.gleich, true);
      assert.deepEqual([r.name, r.bytes], ['x.pdf', 5000]);
      assert.deepEqual(r.stored, { name: 'x.pdf', bytes: 5000, erstellt: '2026-12-17T10:00:00.000Z' }, 'PDF-Angaben stehen im Protokoll');
      assert.deepEqual(r.liste.map((x) => x.id), ['e1', 'z1'], 'neueste zuerst');
      assert.deepEqual(r.liste[1], { id: 'z1', status: 'abgeschlossen', createdAt: '2026-12-17T08:00:00.000Z', updatedAt: '2026-12-17T10:00:00.000Z', lockedAt: '2026-12-17T10:00:00.000Z',
        messe: 'Probemesse', standnr: 'C 1', standname: '', gelaende: '', halle: '', k_firma: 'Muster AG', datum: '2026-12-17', anzahlMaengel: 1, anzahlFotos: 1, pdfBytes: 5000 });
      assert.equal(r.liste[0].pdfBytes, 0);
      await context.close();
    }

    // 17. Abschluss wird verweigert: Entwurf, doppelter Abschluss; Fehler im zweiten Schreibvorgang lässt alles unverändert
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      const r = await imBrowser(page, async (db) => {
        const pdf = () => ({ data: new Uint8Array([1, 2, 3]).buffer, name: 'a.pdf', bytes: 3, erstellt: 'x' });
        const basis = { schema: 2, createdAt: '1', updatedAt: '2', fields: {}, maengel: [] };
        const namen = {};
        try { await db.speichereAbschluss({ id: 'a', status: 'entwurf', ...basis }, pdf()); namen.entwurf = 'gespeichert'; } catch (e) { namen.entwurf = e.name; }
        await db.speichere({ id: 'b', status: 'entwurf', ...basis });
        await db.speichereAbschluss({ id: 'b', status: 'abgeschlossen', lockedAt: '3', ...basis }, pdf());
        try { await db.speichereAbschluss({ id: 'b', status: 'abgeschlossen', lockedAt: '4', ...basis }, pdf()); namen.doppelt = 'gespeichert'; } catch (e) { namen.doppelt = e.message; }
        namen.lockedAt = (await db.lade('b')).lockedAt;
        // Fehler beim zweiten Schreibvorgang (PDF): das Protokoll bleibt Entwurf, es gibt kein PDF
        await db.speichere({ id: 'c', status: 'entwurf', ...basis });
        const original = IDBObjectStore.prototype.put;
        let n = 0;
        IDBObjectStore.prototype.put = function (...a) { n += 1; if (n === 2) throw new DOMException('Speicher voll', 'QuotaExceededError'); return original.apply(this, a); };
        try { await db.speichereAbschluss({ id: 'c', status: 'abgeschlossen', lockedAt: '5', ...basis }, pdf()); namen.fehler = 'gespeichert'; } catch (e) { namen.fehler = e.name; } finally { IDBObjectStore.prototype.put = original; }
        namen.cStatus = (await db.lade('c')).status;
        namen.cPdf = await db.ladePdf('c');
        return namen;
      });
      assert.deepEqual(r, { entwurf: 'TypeError', doppelt: 'Das Protokoll ist bereits abgeschlossen.', lockedAt: '3', fehler: 'QuotaExceededError', cStatus: 'entwurf', cPdf: null });
      await context.close();
    }

    // 18. Ein abgeschlossenes Protokoll lässt sich nicht mehr überschreiben, Entwürfe schon; Löschen entfernt Protokoll, Fotos und PDF
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      const r = await imBrowser(page, async (db) => {
        const basis = { schema: 2, createdAt: '1', updatedAt: '2', fields: { messe: 'A' }, maengel: [] };
        await db.speichere({ id: 'd', status: 'entwurf', ...basis });
        await db.speichere({ id: 'd', status: 'entwurf', ...basis, fields: { messe: 'B' } });
        await db.speichereAbschluss({ id: 'd', status: 'abgeschlossen', lockedAt: '3', ...basis, fields: { messe: 'B' } }, { data: new Uint8Array([9]).buffer, name: 'd.pdf', bytes: 1, erstellt: '3' });
        await db.speichereFoto({ id: 'fd', protokollId: 'd', mangelId: 'm', data: new Uint8Array([1]).buffer, bytes: 1, typ: 'image/jpeg' });
        let verweigert = null;
        try { await db.speichere({ id: 'd', status: 'entwurf', ...basis, fields: { messe: 'C' } }); } catch (e) { verweigert = e.message; }
        const messe = (await db.lade('d')).fields.messe;
        await db.loesche('d');
        return { verweigert, messe, danach: { p: await db.lade('d'), pdf: await db.ladePdf('d'), fotos: await db.fotoIds('d') } };
      });
      assert.deepEqual(r, { verweigert: 'Das Protokoll ist abgeschlossen und lässt sich nicht ändern.', messe: 'B', danach: { p: null, pdf: null, fotos: [] } });
      await context.close();
    }

    // 19. Abschluss und gleichzeitiges Speichern eines Entwurfs: der Abschluss bleibt in jeder Reihenfolge erhalten
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      const r = await imBrowser(page, async (db) => {
        const basis = { schema: 2, createdAt: '1', updatedAt: '2', fields: {}, maengel: [] };
        const pdf = () => ({ data: new Uint8Array([1, 2, 3]).buffer, name: 'a.pdf', bytes: 3, erstellt: 'x' });
        const ergebnisse = [];
        for (const abschlussZuerst of [true, false]) {
          const id = abschlussZuerst ? 'zuerst' : 'danach';
          await db.speichere({ id, status: 'entwurf', ...basis, fields: { halle: 'VORHER' } });
          const abschluss = () => db.speichereAbschluss({ id, status: 'abgeschlossen', lockedAt: '3', ...basis, fields: { halle: 'VORHER' } }, pdf());
          const entwurf = () => db.speichere({ id, status: 'entwurf', ...basis, fields: { halle: 'NACHHER' } });
          const [a, b] = await Promise.allSettled(abschlussZuerst ? [abschluss(), entwurf()] : [entwurf(), abschluss()]);
          const p = await db.lade(id);
          ergebnisse.push({ id, abschluss: (abschlussZuerst ? a : b).status, status: p.status, lockedAt: p.lockedAt, pdf: Boolean(await db.ladePdf(id)) });
        }
        return ergebnisse;
      });
      for (const e of r) {
        assert.equal(e.abschluss, 'fulfilled', `Abschluss ${e.id}`);
        assert.equal(e.status, 'abgeschlossen', `Status ${e.id}`);
        assert.equal(e.lockedAt, '3', `lockedAt ${e.id}`);
        assert.equal(e.pdf, true, `PDF ${e.id}`);
      }
      await context.close();
    }

    // 20. Entwurf zurücksetzen (Formular leeren): gleiche id, Fotos und PDF weg, ein Abschluss bleibt unangetastet
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      const r = await imBrowser(page, async (db) => {
        const basis = { schema: 2, createdAt: '1', updatedAt: '2', maengel: [] };
        const foto = (id, protokollId) => ({ id, protokollId, mangelId: 'm', data: new Uint8Array([1]).buffer, bytes: 1, typ: 'image/jpeg' });
        await db.speichere({ id: 'e', status: 'entwurf', ...basis, fields: { messe: 'alt' } });
        await db.speichereFoto(foto('e1', 'e'));
        await db.speichereFoto(foto('e2', 'e'));
        await db.speichereFoto(foto('x1', 'anderes'));
        await db.ersetzeEntwurf({ id: 'e', status: 'entwurf', ...basis, fields: { messe: 'neu' } });
        const e = { messe: (await db.lade('e')).fields.messe, fotos: await db.fotoIds('e'), fremd: await db.fotoIds('anderes') };
        await db.ersetzeEntwurf({ id: 'neu-id', status: 'entwurf', ...basis, fields: {} });
        e.neu = (await db.lade('neu-id')) !== null;
        await db.speichere({ id: 'f', status: 'entwurf', ...basis, fields: { messe: 'F' } });
        await db.speichereAbschluss({ id: 'f', status: 'abgeschlossen', lockedAt: '3', ...basis, fields: { messe: 'F' } }, { data: new Uint8Array([1]).buffer, name: 'f.pdf', bytes: 1, erstellt: '3' });
        try { await db.ersetzeEntwurf({ id: 'f', status: 'entwurf', ...basis, fields: { messe: 'X' } }); e.abgeschlossen = 'ersetzt'; } catch (x) { e.abgeschlossen = x.message; }
        e.fMesse = (await db.lade('f')).fields.messe;
        e.fPdf = Boolean(await db.ladePdf('f'));
        try { await db.ersetzeEntwurf({ id: 'g', status: 'abgeschlossen', ...basis }); e.typ = 'ersetzt'; } catch (x) { e.typ = x.name; }
        return e;
      });
      assert.deepEqual(r, { messe: 'neu', fotos: [], fremd: ['x1'], neu: true, abgeschlossen: 'Das Protokoll ist abgeschlossen und lässt sich nicht ändern.', fMesse: 'F', fPdf: true, typ: 'TypeError' });
      await context.close();
    }

    // 21. Hinweise zum PDF (fehlende Bilder, ersetzte Zeichen) bleiben beim PDF und beim Protokoll gespeichert
    {
      const { context, page } = await neueSeite(browser, baseUrl);
      const r = await imBrowser(page, async (db) => {
        const basis = { schema: 2, createdAt: '1', updatedAt: '2', fields: {}, maengel: [] };
        await db.speichere({ id: 'h', status: 'entwurf', ...basis });
        await db.speichereAbschluss({ id: 'h', status: 'abgeschlossen', lockedAt: '3', ...basis }, { data: new Uint8Array([1]).buffer, name: 'h.pdf', bytes: 1, erstellt: '3', fehlend: 2, ersetzt: ['★', '☺'] });
        await db.speichere({ id: 'i', status: 'entwurf', ...basis });
        await db.speichereAbschluss({ id: 'i', status: 'abgeschlossen', lockedAt: '3', ...basis }, { data: new Uint8Array([1]).buffer, name: 'i.pdf', bytes: 1, erstellt: '3', fehlend: 0, ersetzt: [] });
        const h = await db.ladePdf('h');
        const i = await db.ladePdf('i');
        return { h: { fehlend: h.fehlend, ersetzt: h.ersetzt }, hp: (await db.lade('h')).pdf, i: { fehlend: i.fehlend, ersetzt: i.ersetzt } };
      });
      assert.deepEqual(r.h, { fehlend: 2, ersetzt: ['★', '☺'] });
      assert.deepEqual({ fehlend: r.hp.fehlend, ersetzt: r.hp.ersetzt }, { fehlend: 2, ersetzt: ['★', '☺'] });
      assert.deepEqual(r.i, { fehlend: undefined, ersetzt: undefined });
      await context.close();
    }
  },
};
