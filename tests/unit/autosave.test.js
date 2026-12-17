import test from 'node:test';
import assert from 'node:assert/strict';
import { createAutosave } from '../../js/autosave.js';

// Gefälschte Uhr: Zeit läuft nur mit tick().
function fakeUhr() {
  let jetzt = 0;
  let naechsteId = 1;
  const timer = new Map();
  return {
    setTimeout(fn, ms) {
      const id = naechsteId++;
      timer.set(id, { fn, zeit: jetzt + ms });
      return id;
    },
    clearTimeout(id) {
      timer.delete(id);
    },
    tick(ms) {
      const ziel = jetzt + ms;
      for (;;) {
        const faellig = [...timer.entries()].filter(([, t]) => t.zeit <= ziel).sort((a, b) => a[1].zeit - b[1].zeit)[0];
        if (!faellig) break;
        timer.delete(faellig[0]);
        jetzt = faellig[1].zeit;
        faellig[1].fn();
      }
      jetzt = ziel;
    },
    offen: () => timer.size,
  };
}

// Speichern, das erst auf Befehl fertig wird, und Gleichzeitigkeit misst.
function fakeSpeicher() {
  const aufrufe = [];
  let laufend = 0;
  let maxGleichzeitig = 0;
  const speichere = (p) => {
    laufend++;
    maxGleichzeitig = Math.max(maxGleichzeitig, laufend);
    let ok;
    let fehl;
    const promise = new Promise((a, b) => {
      ok = a;
      fehl = b;
    });
    aufrufe.push({
      p: structuredClone(p),
      fertig: () => ok(),
      scheitert: (e) => fehl(e),
    });
    return promise.finally(() => {
      laufend--;
    });
  };
  return { speichere, aufrufe, max: () => maxGleichzeitig };
}

const warte = () => new Promise((r) => setImmediate(r));

test('drei Änderungen innerhalb 500 ms ergeben einen Speichervorgang mit dem letzten Stand', async () => {
  const uhr = fakeUhr();
  const s = fakeSpeicher();
  const a = createAutosave({ speichere: s.speichere, uhr });
  a.geaendert({ id: 'x', n: 1 });
  uhr.tick(200);
  a.geaendert({ id: 'x', n: 2 });
  uhr.tick(200);
  a.geaendert({ id: 'x', n: 3 });
  uhr.tick(499);
  await warte();
  assert.equal(s.aufrufe.length, 0, 'zu früh gespeichert');
  uhr.tick(1);
  await warte();
  assert.equal(s.aufrufe.length, 1);
  assert.equal(s.aufrufe[0].p.n, 3);
  s.aufrufe[0].fertig();
  await warte();
  uhr.tick(5000);
  await warte();
  assert.equal(s.aufrufe.length, 1, 'kein zweiter Vorgang ohne neue Änderung');
});

test('flush speichert sofort und löst erst nach dem Speichern auf', async () => {
  const uhr = fakeUhr();
  const s = fakeSpeicher();
  const erfolge = [];
  const a = createAutosave({ speichere: s.speichere, uhr, beiErfolg: (z) => erfolge.push(z) });
  a.geaendert({ id: 'x', n: 1 });
  let aufgeloest = false;
  const f = a.flush().then(() => {
    aufgeloest = true;
  });
  await warte();
  assert.equal(s.aufrufe.length, 1, 'flush hat nicht sofort gespeichert');
  assert.equal(aufgeloest, false, 'flush hat vor dem Speichern aufgelöst');
  s.aufrufe[0].fertig();
  await f;
  assert.equal(aufgeloest, true);
  assert.equal(erfolge.length, 1);
  assert.ok(erfolge[0] instanceof Date);
  assert.equal(uhr.offen(), 0, 'Timer nach flush noch offen');
  uhr.tick(1000);
  await warte();
  assert.equal(s.aufrufe.length, 1, 'nach flush doppelt gespeichert');
});

test('Änderung während des Speicherns: danach ein zweiter Vorgang mit dem neuesten Stand, nie zwei gleichzeitig', async () => {
  const uhr = fakeUhr();
  const s = fakeSpeicher();
  const a = createAutosave({ speichere: s.speichere, uhr });
  a.geaendert({ id: 'x', n: 1 });
  uhr.tick(500);
  await warte();
  assert.equal(s.aufrufe.length, 1);
  // Speichern läuft noch, neue Änderungen kommen
  a.geaendert({ id: 'x', n: 2 });
  uhr.tick(500);
  a.geaendert({ id: 'x', n: 3 });
  uhr.tick(500);
  await warte();
  assert.equal(s.aufrufe.length, 1, 'zweiter Vorgang gestartet, obwohl der erste noch läuft');
  s.aufrufe[0].fertig();
  await warte();
  await warte();
  assert.equal(s.aufrufe.length, 2, 'neuester Stand wurde nicht nachgeholt');
  assert.equal(s.aufrufe[1].p.n, 3);
  s.aufrufe[1].fertig();
  await warte();
  assert.equal(s.max(), 1);
});

test('flush während eines laufenden Vorgangs wartet auch auf den neuesten Stand', async () => {
  const uhr = fakeUhr();
  const s = fakeSpeicher();
  const a = createAutosave({ speichere: s.speichere, uhr });
  a.geaendert({ id: 'x', n: 1 });
  uhr.tick(500);
  await warte();
  a.geaendert({ id: 'x', n: 2 });
  let aufgeloest = false;
  const f = a.flush().then(() => {
    aufgeloest = true;
  });
  await warte();
  assert.equal(s.aufrufe.length, 1, 'flush startet parallel zum laufenden Vorgang');
  s.aufrufe[0].fertig();
  await warte();
  await warte();
  assert.equal(s.aufrufe.length, 2);
  assert.equal(s.aufrufe[1].p.n, 2);
  assert.equal(aufgeloest, false, 'flush löst vor dem neuesten Stand auf');
  s.aufrufe[1].fertig();
  await f;
  assert.equal(s.max(), 1);
});

test('gescheiterter Vorgang ruft beiFehler, der nächste Stand wird trotzdem gespeichert', async () => {
  const uhr = fakeUhr();
  const s = fakeSpeicher();
  const fehler = [];
  const a = createAutosave({ speichere: s.speichere, uhr, beiFehler: (e) => fehler.push(e) });
  a.geaendert({ id: 'x', n: 1 });
  uhr.tick(500);
  await warte();
  const voll = new Error('voll');
  voll.name = 'QuotaExceededError';
  s.aufrufe[0].scheitert(voll);
  await warte();
  assert.equal(fehler.length, 1);
  assert.equal(fehler[0].name, 'QuotaExceededError');
  a.geaendert({ id: 'x', n: 2 });
  uhr.tick(500);
  await warte();
  assert.equal(s.aufrufe.length, 2);
  assert.equal(s.aufrufe[1].p.n, 2);
});

test('nach einem Fehler holt flush den nicht gespeicherten Stand nach', async () => {
  const uhr = fakeUhr();
  const s = fakeSpeicher();
  const a = createAutosave({ speichere: s.speichere, uhr, beiFehler: () => {} });
  a.geaendert({ id: 'x', n: 1 });
  uhr.tick(500);
  await warte();
  s.aufrufe[0].scheitert(new Error('weg'));
  await warte();
  const f = a.flush();
  await warte();
  assert.equal(s.aufrufe.length, 2, 'gescheiterter Stand wurde verworfen');
  assert.equal(s.aufrufe[1].p.n, 1);
  s.aufrufe[1].fertig();
  await f;
});

test('flush bei dauerhaftem Fehler löst auf und meldet jeden Fehler', async () => {
  const uhr = fakeUhr();
  const fehler = [];
  let aufrufe = 0;
  const a = createAutosave({
    speichere: async () => {
      aufrufe++;
      throw new Error('IndexedDB gesperrt');
    },
    uhr,
    beiFehler: (e) => fehler.push(e),
  });
  a.geaendert({ id: 'x' });
  await a.flush();
  assert.equal(aufrufe, 1);
  assert.equal(fehler.length, 1);
});

test('synchroner Wurf in speichere und Fehler im Rückruf brechen den Autosave nicht', async () => {
  const uhr = fakeUhr();
  const gespeichert = [];
  let erster = true;
  const a = createAutosave({
    speichere: (p) => {
      if (erster) {
        erster = false;
        throw new Error('sofort');
      }
      gespeichert.push(p.n);
      return Promise.resolve();
    },
    uhr,
    beiFehler: () => {
      throw new Error('Rückruf kaputt');
    },
  });
  a.geaendert({ id: 'x', n: 1 });
  await a.flush();
  a.geaendert({ id: 'x', n: 2 });
  await a.flush();
  assert.deepEqual(gespeichert, [2]);
});

test('flush ohne offene Änderung löst sofort auf', async () => {
  const uhr = fakeUhr();
  const s = fakeSpeicher();
  const a = createAutosave({ speichere: s.speichere, uhr });
  await a.flush();
  assert.equal(s.aufrufe.length, 0);
});

test('Standardverzögerung ist 500 ms, eigene Verzögerung wird beachtet', async () => {
  const uhr = fakeUhr();
  const s = fakeSpeicher();
  const a = createAutosave({ speichere: s.speichere, uhr, verzoegerungMs: 2000 });
  a.geaendert({ id: 'x' });
  uhr.tick(1999);
  await warte();
  assert.equal(s.aufrufe.length, 0);
  uhr.tick(1);
  await warte();
  assert.equal(s.aufrufe.length, 1);
});

// Fund aus dem Review: «Formular leeren» darf einen vorgemerkten alten Stand nicht später wieder schreiben
function einfacheUhr() {
  const geplant = [];
  return {
    uhr: { setTimeout: (f) => geplant.push(f), clearTimeout: (id) => { geplant[id - 1] = null; } },
    ablaufen: () => geplant.filter(Boolean).forEach((f) => f()),
  };
}

test('verwerfe: ein vorgemerkter Stand wird weder vom Timer noch von flush gespeichert', async () => {
  const gespeichert = [];
  const { uhr, ablaufen } = einfacheUhr();
  const a = createAutosave({ speichere: async (p) => { gespeichert.push(p.id); }, uhr });
  a.geaendert({ id: 'alt' });
  a.verwerfe();
  ablaufen();
  await a.flush();
  assert.deepEqual(gespeichert, []);
});

test('verwerfe: ein gescheiterter, vorgemerkter Stand wird nicht noch einmal versucht', async () => {
  const versuche = [];
  const fehler = [];
  const { uhr } = einfacheUhr();
  const a = createAutosave({ speichere: async (p) => { versuche.push(p.id); throw new Error('voll'); }, uhr, beiFehler: (f) => fehler.push(f.message) });
  a.geaendert({ id: 'alt' });
  await a.flush();
  assert.deepEqual([versuche.length, fehler.length], [1, 1]);
  a.verwerfe();
  await a.flush();
  assert.equal(versuche.length, 1, 'verworfener Stand wurde erneut versucht');
});

test('flushMitZeitgrenze: fertig, wenn flush rechtzeitig zurückkommt', async () => {
  const { flushMitZeitgrenze } = await import('../../js/autosave.js');
  assert.equal(await flushMitZeitgrenze({ flush: async () => {} }, 200), 'fertig');
});

test('flushMitZeitgrenze: Zeitgrenze, wenn flush nie zurückkommt', async () => {
  const { flushMitZeitgrenze } = await import('../../js/autosave.js');
  const t0 = Date.now();
  assert.equal(await flushMitZeitgrenze({ flush: () => new Promise(() => {}) }, 60), 'zeitgrenze');
  assert.ok(Date.now() - t0 < 1000);
});

test('flushMitZeitgrenze: ein Fehler in flush wird nicht verschluckt', async () => {
  const { flushMitZeitgrenze } = await import('../../js/autosave.js');
  await assert.rejects(flushMitZeitgrenze({ flush: async () => { throw new Error('kaputt'); } }, 200), /kaputt/);
});

test('flush gibt true zurück, wenn alles gespeichert ist, und false, wenn das Speichern scheitert', async () => {
  const { createAutosave } = await import('../../js/autosave.js');
  let scheitert = false;
  const a = createAutosave({ speichere: async () => { if (scheitert) throw new Error('voll'); }, verzoegerungMs: 10000, beiFehler: () => {} });
  assert.equal(await a.flush(), true, 'nichts zu speichern');
  a.geaendert({ id: 'x' });
  assert.equal(await a.flush(), true, 'gespeichert');
  scheitert = true;
  a.geaendert({ id: 'x', v: 2 });
  assert.equal(await a.flush(), false, 'Fehler');
  scheitert = false;
  assert.equal(await a.flush(), true, 'der vorgemerkte Stand wird beim nächsten flush nachgeholt');
});

test('flushMitZeitgrenze: «fehler», wenn flush false liefert', async () => {
  const { flushMitZeitgrenze } = await import('../../js/autosave.js');
  assert.equal(await flushMitZeitgrenze({ flush: async () => false }, 200), 'fehler');
  assert.equal(await flushMitZeitgrenze({ flush: async () => true }, 200), 'fertig');
  assert.equal(await flushMitZeitgrenze({ flush: async () => undefined }, 200), 'fertig', 'ältere Attrappen ohne Rückgabewert');
});
