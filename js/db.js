// Speicher der Protokolle in IndexedDB. Nur einfache Objekte, keine Blobs (WebKit).
// Unterschriften liegen als Daten-URL-Strings im Protokoll.
import { SCHEMA_VERSION } from './schema.js';

const DB_NAME = 'uebergabe';
const DB_VERSION = 1;
const STORE = 'protokolle';

// Schlüssel n hebt einen Datensatz von Version n auf n+1. Neue Schritte nur anhängen, nie ändern.
export const MIGRATIONEN = {};

// Reine Funktion: verändert den übergebenen Datensatz nicht.
// Höhere Version als das Ziel: unverändert zurück, nie herabstufen.
export function migriere(p, migrationen = MIGRATIONEN, ziel = SCHEMA_VERSION) {
  const start = Number.isInteger(p?.schema) ? p.schema : 0;
  if (start >= ziel) return p;
  let aktuell = structuredClone(p);
  for (let v = start; v < ziel; v++) {
    const schritt = migrationen[v];
    if (typeof schritt !== 'function') {
      throw new Error(`Migration von Datenversion ${v} auf ${v + 1} fehlt`);
    }
    aktuell = schritt(aktuell);
    if (aktuell?.schema !== v + 1) {
      throw new Error(`Migration von Datenversion ${v} hat die Version nicht auf ${v + 1} gesetzt`);
    }
  }
  return aktuell;
}

function oeffnen(beiGeschlossen) {
  return new Promise((ok, fehl) => {
    const anfrage = indexedDB.open(DB_NAME, DB_VERSION);
    anfrage.onupgradeneeded = () => {
      const db = anfrage.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt');
      }
    };
    anfrage.onsuccess = () => {
      const db = anfrage.result;
      // Ein Update in einem anderen Tab darf nicht blockieren: sofort schliessen, später neu öffnen.
      db.onversionchange = () => {
        db.close();
        beiGeschlossen(db);
      };
      // iOS kann Verbindungen im Hintergrund trennen.
      db.onclose = () => beiGeschlossen(db);
      ok(db);
    };
    anfrage.onerror = () => fehl(anfrage.error);
    anfrage.onblocked = () => {
      // Wartet auf das Schliessen der alten Verbindung, onsuccess oder onerror folgt.
    };
  });
}

const abbruchFehler = () => new DOMException('Transaktion abgebrochen', 'AbortError');

const neuer = (a, b) => String(a?.updatedAt ?? '') > String(b?.updatedAt ?? '');

export function createDb() {
  let verbindung = null; // Promise<IDBDatabase>

  const vergiss = (db) => {
    // Nur vergessen, wenn es noch dieselbe Verbindung ist.
    if (verbindung && verbindung.db === db) verbindung = null;
  };

  const datenbank = () => {
    if (!verbindung) {
      const p = oeffnen(vergiss).then(
        (db) => {
          p.db = db;
          return db;
        },
        (fehler) => {
          // Gescheiterte Öffnung nicht merken, nächster Zugriff versucht es neu.
          if (verbindung === p) verbindung = null;
          throw fehler;
        },
      );
      verbindung = p;
    }
    return verbindung;
  };

  const transaktion = async (modus) => {
    const db = await datenbank();
    try {
      return db.transaction(STORE, modus, { durability: 'strict' });
    } catch (fehler) {
      // Verbindung still getrennt (InvalidStateError): einmal neu öffnen. Es wurde noch nichts geschrieben.
      if (fehler?.name !== 'InvalidStateError') throw fehler;
      vergiss(db);
      const neu = await datenbank();
      return neu.transaction(STORE, modus, { durability: 'strict' });
    }
  };

  // Löst erst nach Abschluss der Transaktion auf (beim Schreiben: Daten sind festgeschrieben).
  const lauf = async (modus, aktion) => {
    const t = await transaktion(modus);
    return new Promise((ok, fehl) => {
      let ergebnis;
      t.oncomplete = () => ok(ergebnis);
      // Ein Fehler einer Anfrage bricht die Transaktion ab (kein preventDefault), onabort meldet ihn.
      t.onabort = () => fehl(t.error ?? abbruchFehler());
      try {
        ergebnis = aktion(t.objectStore(STORE), (wert) => {
          ergebnis = wert;
        });
      } catch (fehler) {
        try {
          t.abort();
        } catch {
          // schon beendet
        }
        fehl(fehler);
      }
    });
  };

  const holeAlle = () =>
    lauf('readonly', (store, setze) => {
      const anfrage = store.getAll();
      anfrage.onsuccess = () => setze(anfrage.result);
    });

  return {
    async speichere(p) {
      if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !p.id) {
        throw new TypeError('Protokoll ohne gültige id kann nicht gespeichert werden');
      }
      await lauf('readwrite', (store) => {
        store.put(p);
      });
    },
    async lade(id) {
      const p = await lauf('readonly', (store, setze) => {
        const anfrage = store.get(id);
        anfrage.onsuccess = () => setze(anfrage.result ?? null);
      });
      return p ? migriere(p) : null;
    },
    async ladeAktuellenEntwurf() {
      // Alle lesen statt nur den Index: ein Datensatz ohne updatedAt fehlt im Index und wäre sonst unsichtbar.
      const liste = (await holeAlle()) ?? [];
      let bester = null;
      for (const p of liste) {
        if (p?.status === 'entwurf' && (bester === null || neuer(p, bester))) bester = p;
      }
      return bester ? migriere(bester) : null;
    },
    async loesche(id) {
      await lauf('readwrite', (store) => {
        store.delete(id);
      });
    },
    async alle() {
      const liste = (await holeAlle()) ?? [];
      return liste
        .map((p) => ({ id: p.id, status: p.status, updatedAt: p.updatedAt }))
        .sort((a, b) => (neuer(a, b) ? -1 : neuer(b, a) ? 1 : 0));
    },
    schliesse() {
      const p = verbindung;
      verbindung = null;
      p?.then((db) => db.close(), () => {});
    },
  };
}
