// Speicher der Protokolle in IndexedDB. Nur einfache Objekte, keine Blobs (WebKit).
// Unterschriften liegen als Daten-URL-Strings im Protokoll, Fotos als ArrayBuffer im eigenen Store «fotos»
// (das Protokoll trägt nur ihre Metadaten).
import { SCHEMA_VERSION } from './schema.js';

const DB_NAME = 'uebergabe';
const DB_VERSION = 2;
const STORE = 'protokolle';
const FOTOS = 'fotos';

// Schlüssel n hebt einen Datensatz von Version n auf n+1. Neue Schritte nur anhängen, nie ändern.
export const MIGRATIONEN = {
  // 1 auf 2 (Phase 3): jeder Mangel bekommt eine Fotoliste.
  1: (p) => ({
    ...p,
    schema: 2,
    ...(Array.isArray(p.maengel) ? { maengel: p.maengel.map((m) => ({ ...m, fotos: Array.isArray(m.fotos) ? m.fotos : [] })) } : {}),
  }),
};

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
      if (!db.objectStoreNames.contains(FOTOS)) {
        db.createObjectStore(FOTOS, { keyPath: 'id' }).createIndex('protokollId', 'protokollId');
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

  const transaktion = async (modus, stores) => {
    const db = await datenbank();
    try {
      return db.transaction(stores, modus, { durability: 'strict' });
    } catch (fehler) {
      // Verbindung still getrennt (InvalidStateError): einmal neu öffnen. Es wurde noch nichts geschrieben.
      if (fehler?.name !== 'InvalidStateError') throw fehler;
      vergiss(db);
      const neu = await datenbank();
      return neu.transaction(stores, modus, { durability: 'strict' });
    }
  };

  // Löst erst nach Abschluss der Transaktion auf (beim Schreiben: Daten sind festgeschrieben).
  // aktion(store, setze, t): store ist der erste genannte Store, t die Transaktion für weitere Stores.
  const lauf = async (modus, aktion, stores = [STORE]) => {
    const t = await transaktion(modus, stores);
    return new Promise((ok, fehl) => {
      let ergebnis;
      t.oncomplete = () => ok(ergebnis);
      // Ein Fehler einer Anfrage bricht die Transaktion ab (kein preventDefault), onabort meldet ihn.
      t.onabort = () => fehl(t.error ?? abbruchFehler());
      try {
        ergebnis = aktion(
          t.objectStore(stores[0]),
          (wert) => {
            ergebnis = wert;
          },
          t,
        );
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
    // Löscht das Protokoll und alle seine Fotos in einer Transaktion.
    async loesche(id) {
      await lauf(
        'readwrite',
        (store, _setze, t) => {
          store.delete(id);
          const fotos = t.objectStore(FOTOS);
          const schluessel = fotos.index('protokollId').getAllKeys(id);
          schluessel.onsuccess = () => schluessel.result.forEach((k) => fotos.delete(k));
        },
        [STORE, FOTOS],
      );
    },
    async speichereFoto(f) {
      if (!f || typeof f.id !== 'string' || !f.id || typeof f.protokollId !== 'string' || !f.protokollId || !(f.data instanceof ArrayBuffer)) {
        throw new TypeError('Foto ohne gültige id, protokollId oder ArrayBuffer kann nicht gespeichert werden');
      }
      await lauf(
        'readwrite',
        (store) => {
          store.put({ id: f.id, protokollId: f.protokollId, mangelId: f.mangelId ?? '', data: f.data, bytes: f.bytes ?? f.data.byteLength, typ: f.typ ?? 'image/jpeg' });
        },
        [FOTOS],
      );
    },
    async ladeFoto(id) {
      return lauf(
        'readonly',
        (store, setze) => {
          const anfrage = store.get(id);
          anfrage.onsuccess = () => setze(anfrage.result ?? null);
        },
        [FOTOS],
      );
    },
    async loescheFoto(id) {
      await lauf(
        'readwrite',
        (store) => {
          store.delete(id);
        },
        [FOTOS],
      );
    },
    async fotoIds(protokollId) {
      return lauf(
        'readonly',
        (store, setze) => {
          const anfrage = store.index('protokollId').getAllKeys(protokollId);
          anfrage.onsuccess = () => setze(anfrage.result);
        },
        [FOTOS],
      );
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
